import type { AppConfig, BootstrapState, DirectoryPickResponse } from "../shared/types.js";
import { ensureConfigFiles, normalizeConfig, resolveBootstrapState, writeAppConfig, writeBootstrap } from "./core/bootstrap.js";
import { pickDirectory } from "./core/localFilesystem.js";
import { AppEventHub } from "./events/appEvents.js";
import { ProjectServiceRuntime, type ProjectServiceRuntimeOptions } from "./projectServices/projectServices.js";
import { SessionIndexService } from "./scanning/sessionIndexService.js";
import { AppDatabase } from "./storage/database.js";
import type { CliHubRuntimeOptions } from "./clihub/clihub.js";

export interface AppContextOptions {
  pickDirectory?: () => DirectoryPickResponse | Promise<DirectoryPickResponse>;
  cliHub?: CliHubRuntimeOptions;
  projectServices?: ProjectServiceRuntimeOptions;
}

export class AppContext {
  private readonly events = new AppEventHub();
  private readonly pickDirectoryHandler: () => DirectoryPickResponse | Promise<DirectoryPickResponse>;
  private readonly cliHubRuntime: CliHubRuntimeOptions;
  private readonly projectServiceRuntime: ProjectServiceRuntime;
  private state: BootstrapState;
  private databaseInstance: AppDatabase | null = null;
  private configInstance: AppConfig | null = null;
  private sessionIndexService: SessionIndexService | null = null;
  private backgroundServicesEnabled = false;

  constructor(dataDirArg: string | null, options: AppContextOptions = {}) {
    this.pickDirectoryHandler = options.pickDirectory ?? pickDirectory;
    this.cliHubRuntime = options.cliHub ?? {};
    this.projectServiceRuntime = new ProjectServiceRuntime(options.projectServices);
    this.state = resolveBootstrapState(dataDirArg);
    if (this.state.dataDir) {
      this.initializeDataDir(this.state.dataDir, false);
    }
  }

  bootstrapState(): BootstrapState {
    return this.state;
  }

  setDataDir(dataDir: string): BootstrapState {
    this.initializeDataDir(dataDir, true);
    this.state = {
      ...this.state,
      initialized: true,
      dataDir
    };
    return this.state;
  }

  database(): AppDatabase {
    if (!this.databaseInstance) {
      throw new Error("Data directory is not initialized");
    }
    return this.databaseInstance;
  }

  config(): AppConfig {
    if (!this.configInstance) {
      throw new Error("Data directory is not initialized");
    }
    return this.configInstance;
  }

  setConfig(config: AppConfig): AppConfig {
    const dataDir = this.state.dataDir;
    if (!dataDir) {
      throw new Error("Data directory is not initialized");
    }
    const normalized = normalizeConfig(config, dataDir);
    writeAppConfig(dataDir, normalized);
    this.configInstance = normalized;
    return normalized;
  }

  eventHub(): AppEventHub {
    return this.events;
  }

  pickDirectory(): DirectoryPickResponse | Promise<DirectoryPickResponse> {
    return this.pickDirectoryHandler();
  }

  cliHubRuntimeOptions(): CliHubRuntimeOptions {
    return this.cliHubRuntime;
  }

  projectServices(): ProjectServiceRuntime {
    return this.projectServiceRuntime;
  }

  sessionIndexer(): SessionIndexService {

    if (!this.sessionIndexService) {
      throw new Error("Data directory is not initialized");
    }
    return this.sessionIndexService;
  }

  startBackgroundServices(): void {
    if (isTestEnvironment()) return;
    this.backgroundServicesEnabled = true;
    this.sessionIndexService?.start();
  }

  close(): void {
    this.sessionIndexService?.stop();
    this.databaseInstance?.close();
  }

  private initializeDataDir(dataDir: string, persistBootstrap: boolean): void {
    if (this.databaseInstance) this.projectServiceRuntime.stopAll(this.databaseInstance);
    this.sessionIndexService?.stop();
    this.databaseInstance?.close();
    this.configInstance = ensureConfigFiles(dataDir);
    this.databaseInstance = new AppDatabase(dataDir);
    this.sessionIndexService = new SessionIndexService({
      database: () => this.database(),
      config: () => this.config(),
      events: this.events
    });
    if (this.backgroundServicesEnabled) {
      this.sessionIndexService.start();
    }
    if (persistBootstrap && !this.state.overriddenByArg) {
      writeBootstrap(dataDir);
    }
  }
}

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV === "test" || process.env.VITEST === "true" || Boolean(process.env.VITEST_POOL_ID);
}
