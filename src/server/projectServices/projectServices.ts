import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  Project,
  ProjectService,
  ProjectServiceList,
  ProjectServiceRestartResult,
  ProjectServiceStartResult,
  ProjectServiceStopResult
} from "../../shared/types.js";
import { commandAvailable } from "../core/commandAvailability.js";
import { displayPath, isPathInsideOrEqual, normalizeFsPath, relativeLabel } from "../core/pathUtils.js";
import { nowIso } from "../core/time.js";
import type { AppDatabase } from "../storage/database.js";

interface ProjectServiceTarget {
  targetRootPath: string;
  targetLabel: string;
}

interface PackageJson {
  name?: unknown;
  packageManager?: unknown;
  scripts?: unknown;
  workspaces?: unknown;
}

interface GitWorktreeIdentity {
  commonDirectory: string;
  primary: boolean;
}

interface RunningProjectService {
  serviceId: string;
  child: ChildProcess | null;
  pid: number | null;
  startedAt: string;
  stoppedAt: string | null;
  exitCode: number | null;
  stoppedByUser: boolean;
  commandText: string;
  cwd: string;
  exitStatusPath: string | null;
  pidFilePath: string | null;
  pidConfirmationDeadline: number | null;
}

interface PersistedProjectServiceProcess {
  serviceId: string;
  pid: number;
  startedAt: string;
  commandText: string;
  cwd: string;
}

interface ProjectServiceExitStatus {
  exitCode: number | null;
  stoppedAt: string | null;
}

interface SelfRestartLaunchSpec {
  command: string;
  args: string[];
  cwd: string;
  shell: boolean;
  windowsHide: boolean;
  detached: boolean;
}

export interface SelfRestartHandoffRequest {
  waitForPid: number;
  serviceId: string;
  launch: SelfRestartLaunchSpec;
}

export interface ProjectServiceRuntimeOptions {
  currentPid?: number;
  launchSelfRestartHandoff?: (request: SelfRestartHandoffRequest) => void;
  shutdownCurrentProcess?: () => void;
}

export class ProjectServiceError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly statusCode = 400
  ) {
    super(message);
  }
}

export class ProjectServiceRuntime {
  private readonly processes = new Map<string, RunningProjectService>();
  private readonly knownServices = new Map<string, ProjectService>();
  private readonly currentPid: number;
  private readonly launchSelfRestartHandoff: (request: SelfRestartHandoffRequest) => void;
  private readonly shutdownCurrentProcess: () => void;
  private selfRestartPending = false;

  constructor(options: ProjectServiceRuntimeOptions = {}) {
    this.currentPid = options.currentPid ?? process.pid;
    this.launchSelfRestartHandoff = options.launchSelfRestartHandoff ?? launchSelfRestartHandoff;
    this.shutdownCurrentProcess = options.shutdownCurrentProcess ?? shutdownCurrentProcess;
  }

  list(database: AppDatabase): ProjectServiceList {
    const services = discoverProjectServices(database);
    this.rememberServices(services);
    externalNodeProcessSnapshot = null;
    listeningPortSnapshot = null;
    this.hydrate(database, services);
    for (const service of services) this.adoptExternalService(database, service, true, services);
    this.writeRuntimeRegistry(database);
    return { services: services.map((service) => this.withRuntimeStatus(service)) };
  }

  start(database: AppDatabase, serviceId: string, options: { dryRun?: boolean } = {}): ProjectServiceStartResult {
    externalNodeProcessSnapshot = null;
    const service = this.findProjectService(database, serviceId);
    this.hydrate(database, [service]);
    const existing = this.processes.get(serviceId);
    if (existing) this.refreshExitState(existing);
    if (existing && this.isRunning(existing)) {
      return { service: this.withRuntimeStatus(service), alreadyRunning: true, startedAt: existing.startedAt };
    }
    const adopted = this.adoptExternalService(database, service, true, [...this.knownServices.values()]);
    if (adopted && this.isRunning(adopted)) {
      return { service: this.withRuntimeStatus(service), alreadyRunning: true, startedAt: adopted.startedAt };
    }

    const startedAt = nowIso();
    if (options.dryRun) {
      this.processes.set(serviceId, {
        serviceId,
        child: null,
        pid: null,
        startedAt,
        stoppedAt: null,
        exitCode: null,
        stoppedByUser: false,
        commandText: service.commandText,
        cwd: service.cwd,
        exitStatusPath: null,
        pidFilePath: null,
        pidConfirmationDeadline: null
      });
      return { service: this.withRuntimeStatus(service), alreadyRunning: false, startedAt };
    }

    const running = launchProjectServiceProcess(database, service, serviceId, startedAt);
    const child = running.child;
    const registryPath = runtimeRegistryPath(database);
    child?.once("exit", (code) => {
      running.exitCode = code ?? null;
      running.stoppedAt = running.stoppedAt ?? nowIso();
      writeRuntimeRegistryPath(registryPath, this.persistedRecords());
    });
    child?.once("error", () => {
      running.exitCode = 1;
      running.stoppedAt = running.stoppedAt ?? nowIso();
      writeRuntimeRegistryPath(registryPath, this.persistedRecords());
    });
    child?.unref();
    this.processes.set(serviceId, running);
    this.schedulePidConfirmation(database, running);
    this.writeRuntimeRegistry(database);

    return { service: this.withRuntimeStatus(service), alreadyRunning: false, startedAt };
  }

  stop(database: AppDatabase, serviceId: string): ProjectServiceStopResult {
    const service = this.findProjectService(database, serviceId);
    this.hydrate(database, [service]);
    const existing = this.processes.get(serviceId);
    const stoppedAt = nowIso();
    if (existing) this.refreshExitState(existing);
    if (!existing || !this.isRunning(existing)) {
      return { service: this.withRuntimeStatus(service), stoppedAt };
    }

    existing.stoppedByUser = true;
    existing.stoppedAt = stoppedAt;
    stopChildProcess(existing.child, existing.pid);
    this.writeRuntimeRegistry(database);
    return { service: this.withRuntimeStatus(service), stoppedAt };
  }

  async restart(
    database: AppDatabase,
    serviceId: string,
    options: { dryRun?: boolean } = {}
  ): Promise<ProjectServiceRestartResult> {
    externalNodeProcessSnapshot = null;
    const service = this.findProjectService(database, serviceId);
    this.hydrate(database, [service]);
    let existing = this.processes.get(serviceId);
    if (existing) this.refreshExitState(existing);
    if (!existing || !this.isRunning(existing)) {
      existing = this.adoptExternalService(database, service, true, [...this.knownServices.values()]) ?? undefined;
    }

    const previousPid = existing && this.isRunning(existing) ? existing.pid : null;
    if (previousPid === this.currentPid) {
      const restartedAt = nowIso();
      if (!options.dryRun) {
        this.launchSelfRestartHandoff({
          waitForPid: previousPid,
          serviceId,
          launch: selfRestartLaunchSpec(database, service, serviceId)
        });
        this.selfRestartPending = true;
      }
      return { service: this.withRuntimeStatus(service), previousPid, restartedAt };
    }
    if (existing && this.isRunning(existing)) {
      existing.stoppedByUser = true;
      existing.stoppedAt = nowIso();
      stopChildProcess(existing.child, existing.pid);
      if (existing.pid) await waitForProcessExit(existing.pid);
    }

    this.processes.delete(serviceId);
    const started = this.start(database, serviceId, options);
    return {
      service: started.service,
      previousPid,
      restartedAt: started.startedAt
    };
  }

  completePendingSelfRestart(): boolean {
    if (!this.selfRestartPending) return false;
    this.selfRestartPending = false;
    this.shutdownCurrentProcess();
    return true;
  }

  stopAll(database?: AppDatabase): void {
    for (const running of this.processes.values()) {
      this.refreshExitState(running);
      if (!this.isRunning(running)) continue;
      running.stoppedByUser = true;
      running.stoppedAt = nowIso();
      stopChildProcess(running.child, running.pid);
    }
    if (database) this.writeRuntimeRegistry(database);
  }

  private withRuntimeStatus(service: ProjectService): ProjectService {
    const running = this.processes.get(service.serviceId);
    if (!running) return service;
    this.refreshExitState(running);
    if (this.isRunning(running)) {
      return {
        ...service,
        status: "running",
        pid: running.pid,
        ports: listeningPortsForProcessTree(running.pid),
        startedAt: running.startedAt,
        stoppedAt: null,
        exitCode: null
      };
    }
    return {
      ...service,
      status: running.stoppedByUser ? "stopped" : "exited",
      pid: running.pid,
      ports: [],
      startedAt: running.startedAt,
      stoppedAt: running.stoppedAt,
      exitCode: running.exitCode
    };
  }

  private hydrate(database: AppDatabase, services: ProjectService[]): void {
    const records = readRuntimeRegistry(database).filter((record) => isProcessAlive(record.pid) && !this.processes.has(record.serviceId));
    if (records.length === 0) return;
    externalNodeProcessSnapshot = null;
    const serviceById = new Map(services.map((service) => [service.serviceId, service]));
    const externalProcesses = listExternalNodeProcesses();
    const externalProcessById = new Map(externalProcesses.map((processInfo) => [processInfo.pid, processInfo]));
    for (const record of records) {
      const service = serviceById.get(record.serviceId);
      const externalProcess = externalProcessById.get(record.pid);
      if (service && externalProcess && hasConflictingWorkspaceRunner(service, externalProcess, externalProcesses)) continue;
      this.processes.set(record.serviceId, {
        serviceId: record.serviceId,
        child: null,
        pid: record.pid,
        startedAt: record.startedAt,
        stoppedAt: null,
        exitCode: null,
        stoppedByUser: false,
        commandText: record.commandText,
        cwd: record.cwd,
        exitStatusPath: serviceExitStatusPath(database, record.serviceId),
        pidFilePath: null,
        pidConfirmationDeadline: null
      });
    }
  }

  private writeRuntimeRegistry(database: AppDatabase): void {
    writeRuntimeRegistryPath(runtimeRegistryPath(database), this.persistedRecords());
  }

  private adoptExternalService(
    database: AppDatabase,
    service: ProjectService,
    includeGeneric = false,
    peerServices: ProjectService[] = [service]
  ): RunningProjectService | null {
    const existing = this.processes.get(service.serviceId);
    if (existing) {
      this.refreshExitState(existing);
      if (this.isRunning(existing)) return existing;
    }

    const pid = findExternalServicePid(service, includeGeneric, peerServices);
    if (!pid) return null;
    const claimedByAnotherService = [...this.processes.values()].some(
      (running) => running.serviceId !== service.serviceId && running.pid === pid && this.isRunning(running)
    );
    if (claimedByAnotherService) return null;
    const running: RunningProjectService = {
      serviceId: service.serviceId,
      child: null,
      pid,
      startedAt: nowIso(),
      stoppedAt: null,
      exitCode: null,
      stoppedByUser: false,
      commandText: service.commandText,
      cwd: service.cwd,
      exitStatusPath: serviceExitStatusPath(database, service.serviceId),
      pidFilePath: null,
      pidConfirmationDeadline: null
    };
    this.processes.set(service.serviceId, running);
    return running;
  }

  private persistedRecords(): PersistedProjectServiceProcess[] {
    return [...this.processes.values()].flatMap((running) => {
      this.refreshExitState(running);
      if (!this.isRunning(running) || !running.pid || !isProcessAlive(running.pid)) return [];
      return [
        {
          serviceId: running.serviceId,
          pid: running.pid,
          startedAt: running.startedAt,
          commandText: running.commandText,
          cwd: running.cwd
        }
      ];
    });
  }

  private refreshExitState(service: RunningProjectService): void {
    if (service.stoppedByUser || service.stoppedAt !== null || service.child || service.pid === null) return;
    if (isProcessAlive(service.pid)) return;
    const status = service.exitStatusPath ? readExitStatus(service.exitStatusPath) : null;
    service.exitCode = status?.exitCode ?? service.exitCode;
    service.stoppedAt = status?.stoppedAt ?? service.stoppedAt ?? nowIso();
  }

  private isRunning(service: RunningProjectService): boolean {
    if (service.stoppedByUser || service.stoppedAt !== null) return false;
    if (!service.child) return service.pid === null || isProcessAlive(service.pid);
    return service.child.exitCode === null && !service.child.killed;
  }

  private findProjectService(database: AppDatabase, serviceId: string): ProjectService {
    const knownService = this.knownServices.get(serviceId);
    if (knownService) {
      const project = database.getProject(knownService.projectId);
      const target = project
        ? listProjectServiceTargets(database, project).find(
            (candidate) => normalizeFsPath(candidate.targetRootPath) === normalizeFsPath(knownService.targetRootPath)
          )
        : null;
      const currentService = project && target
        ? servicesForTarget(project, target).find((candidate) => candidate.serviceId === serviceId)
        : null;
      if (currentService) {
        this.knownServices.set(serviceId, currentService);
        return currentService;
      }
      this.knownServices.delete(serviceId);
      throw new ProjectServiceError("可启动项目不存在或脚本已变化", "project-service-not-found", 404);
    }

    const services = discoverProjectServices(database);
    this.rememberServices(services);
    const service = this.knownServices.get(serviceId);
    if (!service) throw new ProjectServiceError("可启动项目不存在或脚本已变化", "project-service-not-found", 404);
    return service;
  }

  private rememberServices(services: ProjectService[]): void {
    this.knownServices.clear();
    for (const service of services) this.knownServices.set(service.serviceId, service);
  }

  private schedulePidConfirmation(database: AppDatabase, running: RunningProjectService): void {
    if (!running.pidFilePath || running.pidConfirmationDeadline === null) return;

    const check = () => {
      if (!running.pidFilePath || running.pidConfirmationDeadline === null) return;
      const pid = readPidFile(running.pidFilePath);
      if (pid) {
        running.pid = pid;
        running.pidFilePath = null;
        running.pidConfirmationDeadline = null;
        if (running.stoppedByUser) stopChildProcess(null, pid);
        this.writeRuntimeRegistry(database);
        return;
      }
      if (Date.now() >= running.pidConfirmationDeadline) {
        running.pidFilePath = null;
        running.pidConfirmationDeadline = null;
        if (!running.stoppedByUser && running.stoppedAt === null) {
          running.exitCode = 1;
          running.stoppedAt = nowIso();
        }
        this.writeRuntimeRegistry(database);
        return;
      }
      const timer = setTimeout(check, pidPollIntervalMs);
      timer.unref?.();
    };

    const timer = setTimeout(check, 0);
    timer.unref?.();
  }
}

const startScriptPriority = ["dev", "start", "serve", "preview"];
const maxWorkspaceTargetsPerProject = 120;

export function listProjectServices(database: AppDatabase): ProjectServiceList {
  return { services: discoverProjectServices(database) };
}

function discoverProjectServices(database: AppDatabase): ProjectService[] {
  const services: ProjectService[] = [];
  for (const project of serviceDiscoveryProjects(database.listProjects())) {
    for (const target of listProjectServiceTargets(database, project)) {
      services.push(...servicesForTarget(project, target));
    }
  }
  return services.sort(compareProjectServices);
}

function serviceDiscoveryProjects(projects: Project[]): Project[] {
  const identities = new Map<string, GitWorktreeIdentity>();
  for (const project of projects) {
    const identity = gitWorktreeIdentity(project.rootPath);
    if (identity) identities.set(project.id, identity);
  }

  const primaryRepositories = new Set(
    [...identities.values()].filter((identity) => identity.primary).map((identity) => identity.commonDirectory)
  );
  return projects.filter((project) => {
    const identity = identities.get(project.id);
    return !identity || identity.primary || !primaryRepositories.has(identity.commonDirectory);
  });
}

function gitWorktreeIdentity(rootPath: string): GitWorktreeIdentity | null {
  const dotGitPath = path.join(rootPath, ".git");
  try {
    const stat = fs.statSync(dotGitPath);
    if (stat.isDirectory()) {
      return { commonDirectory: normalizedExistingPath(dotGitPath), primary: true };
    }
    if (!stat.isFile()) return null;

    const gitDirectoryMatch = /^gitdir:\s*(.+)$/im.exec(fs.readFileSync(dotGitPath, "utf8"));
    if (!gitDirectoryMatch?.[1]) return null;
    const gitDirectory = path.resolve(rootPath, gitDirectoryMatch[1].trim());
    const commonDirectoryPath = path.join(gitDirectory, "commondir");
    if (!fs.existsSync(commonDirectoryPath)) return null;
    const commonDirectory = path.resolve(gitDirectory, fs.readFileSync(commonDirectoryPath, "utf8").trim());
    return { commonDirectory: normalizedExistingPath(commonDirectory), primary: false };
  } catch {
    return null;
  }
}

function normalizedExistingPath(inputPath: string): string {
  try {
    return normalizeFsPath(fs.realpathSync.native(inputPath));
  } catch {
    return normalizeFsPath(inputPath);
  }
}

function listProjectServiceTargets(database: AppDatabase, project: Project): ProjectServiceTarget[] {
  const targets = new Map<string, ProjectServiceTarget>();
  const addTarget = (targetRootPath: string, targetLabel: string) => {
    const display = displayPath(targetRootPath);
    const normalized = normalizeFsPath(display);
    if (!isPathInsideOrEqual(project.normalizedRootPath, normalized)) return;
    if (targets.has(normalized)) return;
    targets.set(normalized, { targetRootPath: display, targetLabel });
  };

  addTarget(project.rootPath, rootProjectLabel(project));
  for (const directory of database.listProjectSessionDirectories(project)) {
    const isRoot = directory.normalizedPath === project.normalizedRootPath;
    addTarget(directory.fullPath, isRoot ? rootProjectLabel(project) : relativeLabel(project.rootPath, directory.fullPath));
  }

  const workspaceTargets = [...targets.values()].flatMap((target) => workspacePackageTargets(project, target));
  for (const target of workspaceTargets) addTarget(target.targetRootPath, target.targetLabel);

  return [...targets.values()].sort((left, right) => left.targetRootPath.localeCompare(right.targetRootPath));
}

function workspacePackageTargets(project: Project, target: ProjectServiceTarget): ProjectServiceTarget[] {
  const packageJson = readPackageJson(path.join(target.targetRootPath, "package.json"));
  if (!packageJson) return [];
  const patterns = workspacePatterns(packageJson);
  if (patterns.length === 0) return [];

  const roots: ProjectServiceTarget[] = [];
  for (const workspaceRoot of expandWorkspacePatterns(target.targetRootPath, patterns)) {
    if (roots.length >= maxWorkspaceTargetsPerProject) break;
    if (!fs.existsSync(path.join(workspaceRoot, "package.json"))) continue;
    const label = relativeLabel(project.rootPath, workspaceRoot);
    roots.push({ targetRootPath: workspaceRoot, targetLabel: label || target.targetLabel });
  }
  return roots;
}

function servicesForTarget(project: Project, target: ProjectServiceTarget): ProjectService[] {
  const packageJsonPath = path.join(target.targetRootPath, "package.json");
  const packageJson = readPackageJson(packageJsonPath);
  const packageServices = packageJson ? packageServicesForTarget(project, target, packageJsonPath, packageJson) : [];
  return packageServices.length > 0 ? packageServices : launcherServicesForTarget(project, target);
}

function packageServicesForTarget(project: Project, target: ProjectServiceTarget, packageJsonPath: string, packageJson: PackageJson): ProjectService[] {
  const scripts = packageScripts(packageJson);
  const scriptNames = startScriptNames(scripts);
  if (scriptNames.length === 0) return [];

  const packageManager = packageManagerForTarget(target.targetRootPath, packageJson);
  return scriptNames.map((scriptName) => {
    const args = ["run", scriptName];
    const commandText = formatCommandLine([packageManager, ...args]);
    const packageName = typeof packageJson.name === "string" && packageJson.name.trim() ? packageJson.name.trim() : null;
    return projectService({
      serviceId: serviceId(project.id, target.targetRootPath, scriptName, packageJsonPath),
      project,
      target,
      packageName,
      packageJsonPath,
      scriptName,
      scriptCommand: scripts[scriptName] ?? "",
      packageManager,
      command: packageManager,
      args,
      commandText
    });
  });
}

function launcherServicesForTarget(project: Project, target: ProjectServiceTarget): ProjectService[] {
  return ["start.bat", "start.cmd"].flatMap((fileName) => {
    const launcherPath = path.join(target.targetRootPath, fileName);
    if (!fs.existsSync(launcherPath)) return [];
    const extension = path.extname(fileName).slice(1);
    const packageManager = extension === "cmd" ? "cmd" : "bat";
    return [
      projectService({
        serviceId: serviceId(project.id, target.targetRootPath, fileName, launcherPath),
        project,
        target,
        packageName: null,
        packageJsonPath: launcherPath,
        scriptName: fileName,
        scriptCommand: launcherCommandPreview(launcherPath),
        packageManager,
        command: "cmd.exe",
        args: ["/c", fileName],
        commandText: fileName
      })
    ];
  });
}

function projectService(input: {
  serviceId: string;
  project: Project;
  target: ProjectServiceTarget;
  packageName: string | null;
  packageJsonPath: string;
  scriptName: string;
  scriptCommand: string;
  packageManager: ProjectService["packageManager"];
  command: string;
  args: string[];
  commandText: string;
}): ProjectService {
  return {
    serviceId: input.serviceId,
    projectId: input.project.id,
    projectLabel: rootProjectLabel(input.project),
    projectRootPath: input.project.rootPath,
    targetRootPath: input.target.targetRootPath,
    targetLabel: input.target.targetLabel,
    packageName: input.packageName,
    packageJsonPath: input.packageJsonPath,
    scriptName: input.scriptName,
    scriptCommand: input.scriptCommand,
    packageManager: input.packageManager,
    command: input.command,
    args: input.args,
    commandText: input.commandText,
    cwd: input.target.targetRootPath,
    backgroundStart: input.project.serviceBackgroundStart,
    status: "stopped",
    pid: null,
    ports: [],
    startedAt: null,
    stoppedAt: null,
    exitCode: null
  };
}

function launcherCommandPreview(launcherPath: string): string {
  try {
    const lines = fs.readFileSync(launcherPath, "utf8").split(/\r?\n/);
    const command = lines.map((line) => line.trim()).find((line) => line && !line.startsWith("@echo") && !line.toLowerCase().startsWith("cd ") && line.toLowerCase() !== "pause");
    return command ?? path.basename(launcherPath);
  } catch {
    return path.basename(launcherPath);
  }
}

function readPackageJson(packageJsonPath: string): PackageJson | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as PackageJson;
  } catch {
    return null;
  }
}

function packageScripts(packageJson: PackageJson): Record<string, string> {
  if (!packageJson.scripts || typeof packageJson.scripts !== "object" || Array.isArray(packageJson.scripts)) return {};
  const scripts: Record<string, string> = {};
  for (const [key, value] of Object.entries(packageJson.scripts as Record<string, unknown>)) {
    if (typeof value === "string") scripts[key] = value;
  }
  return scripts;
}

function startScriptNames(scripts: Record<string, string>): string[] {
  const scriptNames = Object.keys(scripts).filter(isStartScriptName);
  return scriptNames.sort((left, right) => scriptRank(left) - scriptRank(right) || left.localeCompare(right));
}

function isStartScriptName(scriptName: string): boolean {
  return startScriptPriority.some((prefix) => scriptName === prefix || scriptName.startsWith(`${prefix}:`));
}

function scriptRank(scriptName: string): number {
  const exactIndex = startScriptPriority.indexOf(scriptName);
  if (exactIndex >= 0) return exactIndex * 100;
  const prefixIndex = startScriptPriority.findIndex((prefix) => scriptName.startsWith(`${prefix}:`));
  return prefixIndex >= 0 ? prefixIndex * 100 + 50 : 9999;
}

function packageManagerForTarget(targetRootPath: string, packageJson: PackageJson): ProjectService["packageManager"] {
  if (typeof packageJson.packageManager === "string") {
    const manager = packageJson.packageManager.split("@")[0] ?? "";
    if (isPackageManager(manager)) return manager;
  }
  if (fs.existsSync(path.join(targetRootPath, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(targetRootPath, "yarn.lock"))) return "yarn";
  if (fs.existsSync(path.join(targetRootPath, "bun.lockb")) || fs.existsSync(path.join(targetRootPath, "bun.lock"))) return "bun";
  return "npm";
}

function isPackageManager(value: string): value is ProjectService["packageManager"] {
  return value === "npm" || value === "pnpm" || value === "yarn" || value === "bun";
}

function workspacePatterns(packageJson: PackageJson): string[] {
  const workspaces = packageJson.workspaces;
  if (Array.isArray(workspaces)) return workspaces.filter((entry): entry is string => typeof entry === "string");
  if (workspaces && typeof workspaces === "object" && !Array.isArray(workspaces)) {
    const packages = (workspaces as { packages?: unknown }).packages;
    if (Array.isArray(packages)) return packages.filter((entry): entry is string => typeof entry === "string");
  }
  return [];
}

function expandWorkspacePatterns(rootPath: string, patterns: string[]): string[] {
  const roots = new Map<string, string>();
  for (const pattern of patterns) {
    if (!pattern || pattern.startsWith("!")) continue;
    for (const candidate of expandWorkspacePattern(rootPath, pattern)) {
      if (!isPathInsideOrEqual(rootPath, candidate)) continue;
      roots.set(normalizeFsPath(candidate), displayPath(candidate));
    }
  }
  return [...roots.values()].sort((left, right) => left.localeCompare(right));
}

function expandWorkspacePattern(rootPath: string, pattern: string): string[] {
  const normalizedPattern = pattern.replaceAll("\\", "/").replace(/^\.\//, "");
  const segments = normalizedPattern.split("/").filter(Boolean);
  let candidates = [displayPath(rootPath)];

  for (const segment of segments) {
    if (segment === "**") break;
    if (segment === "*") {
      candidates = candidates.flatMap(listChildDirectories).slice(0, maxWorkspaceTargetsPerProject);
      continue;
    }
    if (segment.includes("*")) return [];
    candidates = candidates.map((candidate) => path.join(candidate, segment));
  }

  return candidates.map(displayPath);
}

function listChildDirectories(directory: string): string[] {
  try {
    return fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !ignoredDirectoryName(entry.name))
      .map((entry) => path.join(directory, entry.name));
  } catch {
    return [];
  }
}

function ignoredDirectoryName(name: string): boolean {
  return name === "node_modules" || name === ".git" || name === "dist" || name === "build" || name === ".next";
}

function rootProjectLabel(project: Project): string {
  return path.basename(project.rootPath) || project.rootPath;
}

function serviceId(projectId: string, targetRootPath: string, scriptName: string, packageJsonPath: string): string {
  return `pkg:${shortHash([projectId, targetRootPath, scriptName, packageJsonPath].join("\n"))}`;
}

function shortHash(value: string): string {
  return crypto.createHash("sha1").update(value).digest("hex").slice(0, 16);
}

function compareProjectServices(left: ProjectService, right: ProjectService): number {
  return (
    left.projectLabel.localeCompare(right.projectLabel) ||
    left.targetRootPath.localeCompare(right.targetRootPath) ||
    scriptRank(left.scriptName) - scriptRank(right.scriptName) ||
    left.scriptName.localeCompare(right.scriptName)
  );
}

function formatCommandLine(parts: string[]): string {
  return parts.map((part) => (/\s/.test(part) ? `"${part.replaceAll("\"", "\\\"")}"` : part)).join(" ");
}

const pidPollIntervalMs = 100;
const pidPollTimeoutMs = 3000;

const selfRestartHandoffScript = `
const { spawn } = require("node:child_process");
const request = JSON.parse(Buffer.from(process.argv[1], "base64url").toString("utf8"));
const deadline = Date.now() + 30000;
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return Boolean(error && error.code === "EPERM");
  }
}
function launch() {
  const spec = request.launch;
  const child = spawn(spec.command, spec.args, {
    cwd: spec.cwd,
    shell: spec.shell,
    detached: spec.detached,
    stdio: "ignore",
    windowsHide: spec.windowsHide
  });
  child.unref();
}
function poll() {
  if (!isAlive(request.waitForPid)) {
    launch();
    return;
  }
  if (Date.now() >= deadline) process.exit(1);
  setTimeout(poll, 50);
}
poll();
`;

function launchSelfRestartHandoff(request: SelfRestartHandoffRequest): void {
  const payload = Buffer.from(JSON.stringify(request), "utf8").toString("base64url");
  const helper = spawn(process.execPath, ["-e", selfRestartHandoffScript, payload], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }
  });
  helper.unref();
}

function shutdownCurrentProcess(): void {
  if (process.listenerCount("SIGTERM") > 0) {
    process.emit("SIGTERM", "SIGTERM");
    return;
  }
  process.exit(0);
}

function selfRestartLaunchSpec(database: AppDatabase, service: ProjectService, serviceId: string): SelfRestartLaunchSpec {
  if (service.backgroundStart && process.platform === "win32") {
    return { ...backgroundServiceLaunch(service), shell: false };
  }
  if (!service.backgroundStart && process.platform === "win32" && commandAvailable("wt.exe")) {
    const pidFilePath = servicePidPath(database, serviceId);
    const exitStatusPath = serviceExitStatusPath(database, serviceId);
    removeFileIfExists(pidFilePath);
    removeFileIfExists(exitStatusPath);
    return { command: "wt.exe", args: windowsTerminalLaunchArgs(service, pidFilePath, exitStatusPath), cwd: service.cwd, shell: false, windowsHide: false, detached: true };
  }
  return { command: service.commandText, args: [], cwd: service.cwd, shell: true, windowsHide: true, detached: true };
}

function launchProjectServiceProcess(database: AppDatabase, service: ProjectService, serviceId: string, startedAt: string): RunningProjectService {
  if (service.backgroundStart && process.platform === "win32") {
    return launchProjectServiceInBackground(service, serviceId, startedAt);
  }
  if (!service.backgroundStart && process.platform === "win32" && commandAvailable("wt.exe")) {
    return launchProjectServiceInWindowsTerminal(database, service, serviceId, startedAt);
  }

  const child = spawn(service.commandText, {
    cwd: service.cwd,
    shell: true,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  return {
    serviceId,
    child,
    pid: child.pid ?? null,
    startedAt,
    stoppedAt: null,
    exitCode: null,
    stoppedByUser: false,
    commandText: service.commandText,
    cwd: service.cwd,
    exitStatusPath: null,
    pidFilePath: null,
    pidConfirmationDeadline: null
  };
}

export interface BackgroundServiceLaunch {
  command: string;
  args: string[];
  cwd: string;
  detached: boolean;
  windowsHide: boolean;
}

/**
 * Windows ignores CREATE_NO_WINDOW when DETACHED_PROCESS is set, so a detached console
 * service gets a console that the default terminal (Windows Terminal on Windows 11)
 * surfaces as a visible window. Spawning without `detached` keeps the console windowless;
 * the service still outlives this process because Windows does not terminate children
 * when their parent exits.
 */
export function backgroundServiceLaunch(service: Pick<ProjectService, "commandText" | "cwd">): BackgroundServiceLaunch {
  return {
    command: "cmd.exe",
    args: ["/d", "/s", "/c", service.commandText],
    cwd: service.cwd,
    detached: false,
    windowsHide: true
  };
}

function launchProjectServiceInBackground(service: ProjectService, serviceId: string, startedAt: string): RunningProjectService {
  const launch = backgroundServiceLaunch(service);
  const child = spawn(
    launch.command,
    launch.args,
    {
      cwd: launch.cwd,
      detached: launch.detached,
      stdio: "ignore",
      windowsHide: launch.windowsHide
    }
  );
  return {
    serviceId,
    child,
    pid: child.pid ?? null,
    startedAt,
    stoppedAt: null,
    exitCode: null,
    stoppedByUser: false,
    commandText: service.commandText,
    cwd: service.cwd,
    exitStatusPath: null,
    pidFilePath: null,
    pidConfirmationDeadline: null
  };
}

function projectServiceWindowTarget(): string {
  return process.env.WT_SESSION ? "0" : "last";
}

function launchProjectServiceInWindowsTerminal(database: AppDatabase, service: ProjectService, serviceId: string, startedAt: string): RunningProjectService {
  const pidFilePath = servicePidPath(database, serviceId);
  const exitStatusPath = serviceExitStatusPath(database, serviceId);
  removeFileIfExists(pidFilePath);
  removeFileIfExists(exitStatusPath);

  const launcher = spawn(
    "wt.exe",
    windowsTerminalLaunchArgs(service, pidFilePath, exitStatusPath),
    {
      cwd: service.cwd,
      detached: true,
      stdio: "ignore",
      windowsHide: false
    }
  );
  launcher.unref();

  return {
    serviceId,
    child: null,
    pid: null,
    startedAt,
    stoppedAt: null,
    exitCode: null,
    stoppedByUser: false,
    commandText: service.commandText,
    cwd: service.cwd,
    exitStatusPath,
    pidFilePath,
    pidConfirmationDeadline: Date.now() + pidPollTimeoutMs
  };
}

function windowsTerminalLaunchArgs(service: ProjectService, pidFilePath: string, exitStatusPath: string): string[] {
  return [
    "-w",
    projectServiceWindowTarget(),
    "new-tab",
    "--title",
    projectServiceTabTitle(service),
    "-d",
    service.cwd,
    "powershell.exe",
    "-NoExit",
    "-ExecutionPolicy",
    "Bypass",
    "-EncodedCommand",
    encodePowerShellCommand(projectServiceTerminalScript(service, pidFilePath, exitStatusPath))
  ];
}

function projectServiceTerminalScript(service: ProjectService, pidFilePath: string, exitStatusPath: string): string {
  const title = projectServiceTabTitle(service);
  return [
    "$ErrorActionPreference = 'Stop'",
    `try { $host.UI.RawUI.WindowTitle = ${quotePowerShell(title)} } catch { }`,
    `Set-Location -LiteralPath ${quotePowerShell(service.cwd)}`,
    `Remove-Item -LiteralPath ${quotePowerShell(pidFilePath)} -Force -ErrorAction SilentlyContinue`,
    `Remove-Item -LiteralPath ${quotePowerShell(exitStatusPath)} -Force -ErrorAction SilentlyContinue`,
    `Write-Host ${quotePowerShell(`[github-repo-manager] 启动 ${service.commandText}`)}`,
    "try {",
    `  $process = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/d','/s','/c',${quotePowerShell(service.commandText)}) -WorkingDirectory ${quotePowerShell(service.cwd)} -NoNewWindow -PassThru`,
    `  Set-Content -LiteralPath ${quotePowerShell(pidFilePath)} -Value $process.Id -Encoding ascii`,
    "  $process.WaitForExit()",
    "  $exitCode = $process.ExitCode",
    "} catch {",
    "  $exitCode = 1",
    "  Write-Host ('[github-repo-manager] 服务启动失败：' + $_.Exception.Message)",
    "}",
    "if ($null -eq $exitCode) { $exitCode = 0 }",
    "$payload = @{ exitCode = $exitCode; stoppedAt = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress",
    `Set-Content -LiteralPath ${quotePowerShell(exitStatusPath)} -Value $payload -Encoding utf8`,
    "Write-Host ('[github-repo-manager] 服务已退出，退出码 ' + $exitCode)"
  ].join("\r\n");
}

function projectServiceTabTitle(service: ProjectService): string {
  return `${service.projectLabel} ${service.scriptName}`.slice(0, 80);
}

function servicePidPath(database: AppDatabase, serviceId: string): string {
  return path.join(database.dataDirectory(), `project-service-${shortHash(serviceId)}.pid`);
}

function serviceExitStatusPath(database: AppDatabase, serviceId: string): string {
  return path.join(database.dataDirectory(), `project-service-${shortHash(serviceId)}.exit.json`);
}

function readPidFile(filePath: string): number | null {
  try {
    const pid = Number(fs.readFileSync(filePath, "utf8").trim());
    return Number.isFinite(pid) && pid > 0 ? Math.trunc(pid) : null;
  } catch {
    return null;
  }
}

function readExitStatus(filePath: string): ProjectServiceExitStatus | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const exitCode = typeof record.exitCode === "number" && Number.isFinite(record.exitCode) ? Math.trunc(record.exitCode) : null;
    const stoppedAt = typeof record.stoppedAt === "string" ? record.stoppedAt : null;
    return { exitCode, stoppedAt };
  } catch {
    return null;
  }
}

function removeFileIfExists(filePath: string): void {
  try {
    fs.rmSync(filePath, { force: true });
  } catch {
    // Runtime marker cleanup is best-effort.
  }
}

function encodePowerShellCommand(script: string): string {
  return Buffer.from(script, "utf16le").toString("base64");
}

function quotePowerShell(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

interface ExternalNodeProcess {
  pid: number;
  parentPid: number;
  commandLine: string;
}

let externalNodeProcessSnapshot: { checkedAt: number; processes: ExternalNodeProcess[] } | null = null;
const externalNodeProcessSnapshotTtlMs = 2000;
let listeningPortSnapshot: { checkedAt: number; portsByPid: Map<number, number[]> } | null = null;
const listeningPortSnapshotTtlMs = 2000;

function listeningPortsForProcessTree(pid: number | null): number[] {
  if (!pid || process.platform !== "win32") return [];

  const processIds = new Set([pid]);
  const nodeProcesses = listExternalNodeProcesses();
  let changed = true;
  while (changed) {
    changed = false;
    for (const processInfo of nodeProcesses) {
      if (processIds.has(processInfo.pid) || !processIds.has(processInfo.parentPid)) continue;
      processIds.add(processInfo.pid);
      changed = true;
    }
  }

  const portsByPid = listWindowsListeningPorts();
  return [...new Set([...processIds].flatMap((processId) => portsByPid.get(processId) ?? []))].sort((left, right) => left - right);
}

function listWindowsListeningPorts(): Map<number, number[]> {
  const now = Date.now();
  if (listeningPortSnapshot && now - listeningPortSnapshot.checkedAt < listeningPortSnapshotTtlMs) {
    return listeningPortSnapshot.portsByPid;
  }

  const portsByPid = new Map<number, number[]>();
  const result = spawnSync("netstat.exe", ["-ano", "-p", "tcp"], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: 3000,
    windowsHide: true
  });
  if (result.status === 0) {
    for (const line of result.stdout.split(/\r?\n/u)) {
      const fields = line.trim().split(/\s+/u);
      if (fields.length < 5 || fields[0]?.toUpperCase() !== "TCP" || fields[3]?.toUpperCase() !== "LISTENING") continue;
      const localAddress = fields[1] ?? "";
      const port = Number.parseInt(localAddress.slice(localAddress.lastIndexOf(":") + 1), 10);
      const ownerPid = Number.parseInt(fields[4] ?? "", 10);
      if (!Number.isInteger(port) || port <= 0 || !Number.isInteger(ownerPid) || ownerPid <= 0) continue;
      const ports = portsByPid.get(ownerPid) ?? [];
      ports.push(port);
      portsByPid.set(ownerPid, ports);
    }
  }

  for (const ports of portsByPid.values()) ports.sort((left, right) => left - right);
  listeningPortSnapshot = { checkedAt: now, portsByPid };
  return portsByPid;
}

function findExternalServicePid(service: ProjectService, includeGeneric: boolean, peerServices: ProjectService[]): number | null {
  if (isNextDevService(service)) {
    const nextPackagePath = path.join(service.cwd, "node_modules", "next");
    if (fs.existsSync(nextPackagePath)) {
      const needle = processCommandText(nextPackagePath);
      for (const processInfo of listExternalNodeProcesses()) {
        if (!isProcessAlive(processInfo.pid)) continue;
        if (processCommandText(processInfo.commandLine).includes(needle)) return processInfo.pid;
      }
    }
  }

  if (!includeGeneric) return null;
  const entryPointNeedles = nodeScriptEntryPointNeedles(service.scriptCommand);
  if (entryPointNeedles.length === 0) return null;
  const cwdNeedle = `${processCommandText(path.resolve(service.cwd)).replace(/\\+$/u, "")}\\`;
  const externalProcesses = listExternalNodeProcesses();
  for (const processInfo of externalProcesses) {
    if (!isProcessAlive(processInfo.pid)) continue;
    const commandLine = processCommandText(processInfo.commandLine);
    if (!commandLine.includes(cwdNeedle)) continue;
    if (!entryPointNeedles.some((needle) => commandLine.includes(needle))) continue;
    if (hasConflictingWorkspaceRunner(service, processInfo, externalProcesses)) continue;
    return processInfo.pid;
  }

  const relativeEntryPoints = relativeNodeScriptEntryPoints(service.scriptCommand);
  if (relativeEntryPoints.length === 0) return null;
  const relativeMatches = externalProcesses.filter((processInfo) => {
    if (!isProcessAlive(processInfo.pid)) return false;
    if (!commandHasExactRelativeEntryPoint(processInfo.commandLine, relativeEntryPoints)) return false;
    return !hasConflictingWorkspaceRunner(service, processInfo, externalProcesses);
  });
  if (relativeMatches.length !== 1) return null;

  const matchedProcess = relativeMatches[0];
  if (!matchedProcess) return null;
  const competingService = peerServices.some((candidate) => {
    if (candidate.serviceId === service.serviceId) return false;
    const candidateEntryPoints = relativeNodeScriptEntryPoints(candidate.scriptCommand);
    return commandHasExactRelativeEntryPoint(matchedProcess.commandLine, candidateEntryPoints);
  });
  return competingService ? null : matchedProcess.pid;
}

function nodeScriptEntryPointNeedles(scriptCommand: string): string[] {
  return commandTokens(scriptCommand)
    .filter((token) => /\.[cm]?[jt]sx?$/iu.test(token))
    .map(processCommandText);
}

function relativeNodeScriptEntryPoints(scriptCommand: string): string[] {
  return nodeScriptEntryPointNeedles(scriptCommand)
    .filter((entryPoint) => !path.win32.isAbsolute(entryPoint))
    .map(relativeEntryPointIdentity);
}

function commandHasExactRelativeEntryPoint(commandLine: string, entryPoints: string[]): boolean {
  if (entryPoints.length === 0) return false;
  const commandEntries = new Set(
    commandTokens(commandLine)
      .filter((token) => !path.win32.isAbsolute(token))
      .map(relativeEntryPointIdentity)
  );
  return entryPoints.some((entryPoint) => commandEntries.has(entryPoint));
}

function commandTokens(commandLine: string): string[] {
  return (commandLine.match(/(?:"[^"]+"|'[^']+'|[^\s]+)/gu) ?? []).map((token) => token.replace(/^["']|["']$/gu, ""));
}

function relativeEntryPointIdentity(value: string): string {
  return processCommandText(value).replace(/^\.\\/u, "");
}

function hasConflictingWorkspaceRunner(
  service: ProjectService,
  processInfo: ExternalNodeProcess,
  externalProcesses: ExternalNodeProcess[]
): boolean {
  const entryPointNeedles = nodeScriptEntryPointNeedles(service.scriptCommand);
  if (entryPointNeedles.length === 0) return false;
  const processById = new Map(externalProcesses.map((candidate) => [candidate.pid, candidate]));
  const visited = new Set<number>();
  let current: ExternalNodeProcess | undefined = processInfo;
  while (current && !visited.has(current.pid)) {
    visited.add(current.pid);
    const commandLine = processCommandText(current.commandLine);
    if (entryPointNeedles.some((needle) => commandLine.includes(needle))) {
      const roots = nodeModulesWorkspaceRoots(commandLine);
      if (roots.some((root) => !isPathInsideOrEqual(root, service.cwd))) return true;
    }
    current = processById.get(current.parentPid);
  }
  return false;
}

function nodeModulesWorkspaceRoots(commandLine: string): string[] {
  const roots = new Set<string>();
  const pathPattern = /"([^"]*\\node_modules\\[^"]*)"|(?:^|\s)([a-z]:\\[^\s"]*\\node_modules\\[^\s"]*)/giu;
  for (const match of commandLine.matchAll(pathPattern)) {
    const candidate = match[1] ?? match[2] ?? "";
    const markerIndex = processCommandText(candidate).indexOf("\\node_modules\\");
    if (markerIndex <= 0) continue;
    roots.add(path.resolve(candidate.slice(0, markerIndex)));
  }
  return [...roots];
}

function isNextDevService(service: ProjectService): boolean {
  return /\bnext\s+dev\b/i.test(service.scriptCommand) || /\bnext\s+dev\b/i.test(service.commandText);
}

function listExternalNodeProcesses(): ExternalNodeProcess[] {
  const now = Date.now();
  if (externalNodeProcessSnapshot && now - externalNodeProcessSnapshot.checkedAt < externalNodeProcessSnapshotTtlMs) return externalNodeProcessSnapshot.processes;
  const processes = process.platform === "win32" ? listWindowsNodeProcesses() : [];
  externalNodeProcessSnapshot = { checkedAt: now, processes };
  return processes;
}

function listWindowsNodeProcesses(): ExternalNodeProcess[] {
  const script = "$ErrorActionPreference='SilentlyContinue'; Get-CimInstance Win32_Process -Filter \"Name = 'node.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress";
  const result = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: 3000,
    windowsHide: true
  });
  if (result.status !== 0 || !result.stdout.trim()) return [];
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    const entries = Array.isArray(parsed) ? parsed : [parsed];
    return entries.flatMap((entry): ExternalNodeProcess[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const record = entry as Record<string, unknown>;
      const pid = typeof record.ProcessId === "number" && Number.isFinite(record.ProcessId) ? Math.trunc(record.ProcessId) : 0;
      const parentPid =
        typeof record.ParentProcessId === "number" && Number.isFinite(record.ParentProcessId) ? Math.trunc(record.ParentProcessId) : 0;
      const commandLine = typeof record.CommandLine === "string" ? record.CommandLine : "";
      return pid > 0 && commandLine ? [{ pid, parentPid, commandLine }] : [];
    });
  } catch {
    return [];
  }
}

function processCommandText(value: string): string {
  return value.replaceAll("/", "\\").toLowerCase();
}
const runtimeRegistryFileName = "project-services-runtime.json";

function runtimeRegistryPath(database: AppDatabase): string {
  return path.join(database.dataDirectory(), runtimeRegistryFileName);
}

function readRuntimeRegistry(database: AppDatabase): PersistedProjectServiceProcess[] {
  const filePath = runtimeRegistryPath(database);
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    const services = (parsed as { services?: unknown }).services;
    if (!Array.isArray(services)) return [];
    return services.flatMap((entry): PersistedProjectServiceProcess[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const record = entry as Record<string, unknown>;
      const serviceId = typeof record.serviceId === "string" ? record.serviceId : "";
      const pid = typeof record.pid === "number" && Number.isFinite(record.pid) ? Math.trunc(record.pid) : 0;
      const startedAt = typeof record.startedAt === "string" ? record.startedAt : "";
      const commandText = typeof record.commandText === "string" ? record.commandText : "";
      const cwd = typeof record.cwd === "string" ? record.cwd : "";
      return serviceId && pid > 0 && startedAt && commandText && cwd ? [{ serviceId, pid, startedAt, commandText, cwd }] : [];
    });
  } catch {
    return [];
  }
}

function writeRuntimeRegistryPath(filePath: string, services: PersistedProjectServiceProcess[]): void {
  try {
    if (services.length === 0) {
      fs.rmSync(filePath, { force: true });
      return;
    }
    fs.writeFileSync(filePath, JSON.stringify({ services }, null, 2));
  } catch {
    // Best-effort runtime state only; the process can still be controlled in memory.
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return Boolean(error && typeof error === "object" && (error as NodeJS.ErrnoException).code === "EPERM");
  }
}
function stopChildProcess(child: ChildProcess | null, pid: number | null): void {
  if (!pid) {
    child?.kill();
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    child?.kill("SIGTERM");
  }
}

async function waitForProcessExit(pid: number, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (isProcessAlive(pid) && Date.now() < deadline) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 50);
      timer.unref?.();
    });
  }
  if (isProcessAlive(pid)) {
    throw new ProjectServiceError("服务进程未能及时退出，无法安全重启", "project-service-restart-timeout", 409);
  }
}
