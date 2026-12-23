import fs from "node:fs";
import { isToolId, type AppConfig, type RefreshResult, type ToolId } from "../../shared/types.js";
import { nowIso } from "../core/time.js";
import { normalizeFsPath } from "../core/pathUtils.js";
import type { AppEventHub } from "../events/appEvents.js";
import type { AppDatabase } from "../storage/database.js";
import { sessionSourcesForAdapter, toolAdapters } from "../tools/adapters.js";
import { yieldToEventLoop } from "./asyncYield.js";
import {
  listSessionSourceTargets,
  listSessionSourceTargetsAsync,
  refreshSessionFilesAsync,
  type SessionSourceTarget
} from "./sessionScanner.js";

interface FileFingerprint {
  mtimeMs: number;
  size: number;
}

interface TrackedSource extends SessionSourceTarget {
  fingerprint: FileFingerprint;
}

export interface SessionIndexRunOptions {
  toolIds?: ToolId[];
}

export interface SessionIndexRunResult {
  reason: string;
  changedSourceCount: number;
  removedSourceCount: number;
  removedSessionCount: number;
  addedProjectCount: number;
  refreshResult: RefreshResult | null;
}

export interface SessionIndexServiceOptions {
  database: () => AppDatabase;
  config: () => AppConfig;
  events: Pick<AppEventHub, "emit">;
  pollIntervalMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 10_000;
const fingerprintYieldIntervalTargets = 200;
const removedSourceYieldInterval = 50;
const TRACKED_SOURCES_SETTING_KEY = "session-index:tracked-sources";

export class SessionIndexService {
  private readonly database: () => AppDatabase;
  private readonly config: () => AppConfig;
  private readonly events: Pick<AppEventHub, "emit">;
  private readonly pollIntervalMs: number;
  private trackedSources = new Map<string, TrackedSource>();
  private timer: NodeJS.Timeout | null = null;
  private startupTimer: NodeJS.Timeout | null = null;
  private activeScan: Promise<SessionIndexRunResult | null> | null = null;
  private stopped = false;

  constructor(options: SessionIndexServiceOptions) {
    this.database = options.database;
    this.config = options.config;
    this.events = options.events;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  }

  start(): void {
    if (this.timer || this.startupTimer) return;
    this.stopped = false;
    this.startupTimer = setTimeout(() => {
      this.startupTimer = null;
      this.poll("startup");
    }, 0);
    this.startupTimer.unref?.();
    this.timer = setInterval(() => this.poll("poll"), this.pollIntervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    this.stopped = true;
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  runOnce(reason = "manual", options: SessionIndexRunOptions = {}): Promise<SessionIndexRunResult | null> {
    if (this.activeScan) return Promise.resolve(null);

    const scan = this.scanOnce(reason, options)
      .then((result) => {
        if (result && (result.changedSourceCount > 0 || result.removedSourceCount > 0 || result.removedSessionCount > 0)) {
          this.emitChanged(result);
        }
        return result;
      })
      .finally(() => {
        this.activeScan = null;
      });
    this.activeScan = scan;
    return scan;
  }

  /** Wait until any in-flight background or manual scan has completed (used by tests/shutdown). */
  async waitForIdle(): Promise<void> {
    while (this.activeScan) {
      try {
        await this.activeScan;
      } catch {
        // The caller that started the run observes the error; idle waiting only needs completion.
      }
    }
  }

  markSynced(toolIds: ToolId[] = []): void {
    const selectedTools = toolIds.length > 0 ? new Set<ToolId>(toolIds) : null;
    const nextSources = selectedTools ? this.currentTrackedSources() : new Map<string, TrackedSource>();

    if (selectedTools) {
      for (const [key, source] of nextSources) {
        if (selectedTools.has(source.toolId)) {
          nextSources.delete(key);
        }
      }
    }

    for (const target of listSessionSourceTargets(this.config(), toolIds)) {
      const fingerprint = readFingerprint(target.sourceFile);
      if (fingerprint) {
        nextSources.set(targetKey(target), { ...target, fingerprint });
      }
    }

    this.setTrackedSources(nextSources);
  }

  private poll(reason: string): void {
    void this.runOnce(reason).catch((error) => {
      if (!this.stopped) {
        console.error("Automatic session index refresh failed", error);
      }
    });
  }

  private async scanOnce(reason: string, options: SessionIndexRunOptions): Promise<SessionIndexRunResult | null> {
    const config = this.config();
    const selectedTools = options.toolIds?.length ? new Set<ToolId>(options.toolIds) : null;
    const previousSources = this.currentTrackedSources();
    let indexedSourceTimes: Map<string, number> | null = null;
    const targets = await listSessionSourceTargetsAsync(config, options.toolIds);
    if (this.stopped) return null;
    const nextSources = new Map(previousSources);
    const currentTargets = new Map<string, TrackedSource>();
    const changedTargets: SessionSourceTarget[] = [];
    let trackingChanged = false;
    let processedTargets = 0;

    for (const target of targets) {
      const fingerprint = await readFingerprintAsync(target.sourceFile);
      processedTargets += 1;
      if (processedTargets % fingerprintYieldIntervalTargets === 0) {
        if (this.stopped) return null;
        await yieldToEventLoop();
      }
      if (!fingerprint) continue;

      const tracked = { ...target, fingerprint };
      const key = targetKey(target);
      currentTargets.set(key, tracked);
      nextSources.set(key, tracked);

      const previous = previousSources.get(key);
      let indexedPrevious: TrackedSource | null = null;
      if (!previous) {
        indexedSourceTimes ??= indexedSourceTimesByKey(this.database());
        indexedPrevious = trackedFromIndexedState(target, fingerprint, indexedSourceTimes);
        if (indexedPrevious) trackingChanged = true;
      }
      if (!previous || !sameFingerprint(previous.fingerprint, fingerprint)) {
        if (!indexedPrevious || !sameFingerprint(indexedPrevious.fingerprint, fingerprint)) {
          changedTargets.push(target);
        }
      }
    }

    const removedSources: TrackedSource[] = [];
    for (const [key, previous] of previousSources) {
      if (selectedTools && !selectedTools.has(previous.toolId)) continue;
      if (currentTargets.has(key)) continue;
      if (!isStillConfigured(previous, config)) continue;

      const sourceRoot = await readStatAsync(previous.sourceRoot);
      if (!sourceRoot) {
        nextSources.set(key, previous);
        continue;
      }

      if (await readStatAsync(previous.sourceFile)) {
        nextSources.set(key, previous);
        continue;
      }

      removedSources.push(previous);
      nextSources.delete(key);
    }

    if (changedTargets.length === 0 && removedSources.length === 0) {
      if (trackingChanged) {
        this.setTrackedSources(nextSources);
      } else {
        this.trackedSources = nextSources;
      }
      return null;
    }

    const refreshResult = changedTargets.length > 0
      ? await refreshSessionFilesAsync(this.database(), changedTargets, {
          scope: "sessions-incremental",
          missingSourceMessage: "Session source file was missing during incremental index refresh",
          shouldStop: () => this.stopped
        })
      : null;
    if (this.stopped) return null;
    const removedSessionCount = await this.removeDeletedSources(removedSources);
    const changedTools = uniqueToolIds([...changedTargets, ...removedSources]);
    const addedProjectCount = changedTools.length > 0 ? this.database().addSessionProjectsForTools(changedTools) : 0;

    this.setTrackedSources(nextSources);
    return {
      reason,
      changedSourceCount: changedTargets.length,
      removedSourceCount: removedSources.length,
      removedSessionCount,
      addedProjectCount,
      refreshResult
    };
  }

  private currentTrackedSources(): Map<string, TrackedSource> {
    if (this.trackedSources.size > 0) return new Map(this.trackedSources);
    this.trackedSources = readPersistedTrackedSources(this.database());
    return new Map(this.trackedSources);
  }

  private setTrackedSources(sources: Map<string, TrackedSource>): void {
    this.trackedSources = new Map(sources);
    this.database().setSetting(TRACKED_SOURCES_SETTING_KEY, [...sources.values()]);
  }

  private async removeDeletedSources(sources: TrackedSource[]): Promise<number> {
    let removedSessionCount = 0;
    let processed = 0;
    for (const source of sources) {
      this.database().deleteParserWarningsBySourceFile(source.toolId, source.sourceFile);
      removedSessionCount += this.database().deleteSessionsBySourceFile(source.toolId, source.sourceFile);
      processed += 1;
      if (processed % removedSourceYieldInterval === 0) {
        await yieldToEventLoop();
      }
    }
    return removedSessionCount;
  }

  private emitChanged(result: SessionIndexRunResult): void {
    this.events.emit({
      type: "sessions:changed",
      at: nowIso(),
      reason: result.reason,
      changedSourceCount: result.changedSourceCount,
      removedSourceCount: result.removedSourceCount,
      removedSessionCount: result.removedSessionCount,
      addedProjectCount: result.addedProjectCount,
      scanRunId: result.refreshResult?.scanRun.id ?? null,
      indexedCount: result.refreshResult?.indexedCount ?? 0,
      skippedCount: result.refreshResult?.skippedCount ?? 0,
      warningCount: result.refreshResult?.warningCount ?? 0
    });
  }
}

function targetKey(target: Pick<SessionSourceTarget, "toolId" | "sourceFile">): string {
  return `${target.toolId}:${normalizeFsPath(target.sourceFile)}`;
}

function readFingerprint(sourceFile: string): FileFingerprint | null {
  const stat = readStat(sourceFile);
  if (!stat?.isFile()) return null;
  return { mtimeMs: stat.mtimeMs, size: stat.size };
}

async function readFingerprintAsync(sourceFile: string): Promise<FileFingerprint | null> {
  const stat = await readStatAsync(sourceFile);
  if (!stat?.isFile()) return null;
  return { mtimeMs: stat.mtimeMs, size: stat.size };
}

function readStat(sourceFile: string): fs.Stats | null {
  try {
    return fs.statSync(sourceFile);
  } catch {
    return null;
  }
}

async function readStatAsync(sourceFile: string): Promise<fs.Stats | null> {
  try {
    return await fs.promises.stat(sourceFile);
  } catch {
    return null;
  }
}

function sameFingerprint(left: FileFingerprint, right: FileFingerprint): boolean {
  return left.mtimeMs === right.mtimeMs && left.size === right.size;
}

function trackedFromIndexedState(
  target: SessionSourceTarget,
  fingerprint: FileFingerprint,
  indexedSourceTimes: Map<string, number>
): TrackedSource | null {
  const indexedAtMs = indexedSourceTimes.get(targetKey(target));
  if (indexedAtMs === undefined || indexedAtMs < fingerprint.mtimeMs) return null;
  return { ...target, fingerprint };
}

function indexedSourceTimesByKey(database: AppDatabase): Map<string, number> {
  const indexedTimes = new Map<string, number>();
  for (const session of database.listSessions()) {
    setMaxTime(indexedTimes, targetKey(session), Date.parse(session.indexedAt));
  }
  for (const warning of database.listParserWarnings()) {
    if (!warning.toolId || !warning.sourceFile) continue;
    setMaxTime(indexedTimes, targetKey({ toolId: warning.toolId, sourceFile: warning.sourceFile }), Date.parse(warning.createdAt));
  }
  return indexedTimes;
}

function setMaxTime(times: Map<string, number>, key: string, value: number): void {
  if (!Number.isFinite(value)) return;
  times.set(key, Math.max(times.get(key) ?? 0, value));
}

function readPersistedTrackedSources(database: AppDatabase): Map<string, TrackedSource> {
  const persisted = database.getSetting<unknown[]>(TRACKED_SOURCES_SETTING_KEY, []);
  const sources = new Map<string, TrackedSource>();
  if (!Array.isArray(persisted)) return sources;

  for (const item of persisted) {
    if (!isPersistedTrackedSource(item)) continue;
    sources.set(targetKey(item), item);
  }

  return sources;
}

function isPersistedTrackedSource(value: unknown): value is TrackedSource {
  if (!value || typeof value !== "object") return false;
  const source = value as Partial<TrackedSource>;
  return (
    isToolId(source.toolId) &&
    typeof source.sourceRoot === "string" &&
    typeof source.sourceFile === "string" &&
    typeof source.fingerprint?.mtimeMs === "number" &&
    typeof source.fingerprint.size === "number"
  );
}

function isStillConfigured(source: TrackedSource, config: AppConfig): boolean {
  const adapter = toolAdapters[source.toolId];
  const normalizedRoot = normalizeFsPath(source.sourceRoot);
  return sessionSourcesForAdapter(adapter, config).some((candidate) => normalizeFsPath(candidate) === normalizedRoot);
}

function uniqueToolIds(targets: Array<Pick<SessionSourceTarget, "toolId">>): ToolId[] {
  return [...new Set(targets.map((target) => target.toolId))];
}
