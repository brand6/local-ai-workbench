export const toolIds = [
  "codex",
  "claude",
  "cline",
  "opencode",
  "kilo",
  "qwen",
  "kimi",
  "grok",
  "qoder",
  "codebuddy",
  "copilot",
  "cursor",
  "antigravity",
  "trae",
  "deepcode",
  "reasonix"
] as const;
export type ToolId = (typeof toolIds)[number];

export const nonCliProjectConfigTargetIds = ["zcode", "workbuddy", "trae-solo"] as const;
export type NonCliProjectConfigTargetId = (typeof nonCliProjectConfigTargetIds)[number];
export const projectConfigTargetIds = [...toolIds, ...nonCliProjectConfigTargetIds] as const;
export type ProjectConfigTargetId = (typeof projectConfigTargetIds)[number];

export function isToolId(value: unknown): value is ToolId {
  return typeof value === "string" && (toolIds as readonly string[]).includes(value);
}

export function isProjectConfigTargetId(value: unknown): value is ProjectConfigTargetId {
  return typeof value === "string" && (projectConfigTargetIds as readonly string[]).includes(value);
}
export type RefreshMode = "incremental" | "full";
export const terminalModes = ["new-window", "per-tool", "per-project"] as const;
export type TerminalMode = (typeof terminalModes)[number];

export function isTerminalMode(value: unknown): value is TerminalMode {
  return terminalModes.includes(value as TerminalMode);
}

export const projectResourceDirectoryPreferences = ["private", "public"] as const;
export type ProjectResourceDirectoryPreference = (typeof projectResourceDirectoryPreferences)[number];

export function isProjectResourceDirectoryPreference(value: unknown): value is ProjectResourceDirectoryPreference {
  return projectResourceDirectoryPreferences.includes(value as ProjectResourceDirectoryPreference);
}

export type ResumeStatus =
  | "ready"
  | "missing_session_id"
  | "missing_cwd"
  | "cwd_missing"
  | "source_mismatch"
  | "tool_unavailable"
  | "unknown";

export interface BootstrapState {
  initialized: boolean;
  dataDir: string | null;
  defaultDataDir: string;
  overriddenByArg: boolean;
}

export interface AppConfig {
  version: 1;
  // Grok is optional only at legacy/un-normalized config boundaries; normalizeConfig always materializes it.
  tools: Record<Exclude<ToolId, "grok">, { command: string; sessionSources?: string[] }> &
    Partial<Record<"grok", { command: string; sessionSources?: string[] }>>;
  terminal: { mode: TerminalMode };
  skillhub: { rootDir: string };
  projectResources: { directoryPreference: ProjectResourceDirectoryPreference };
}

export interface Project {
  id: string;
  rootPath: string;
  normalizedRootPath: string;
  includeSubdirectories: boolean;
  serviceBackgroundStart: boolean;
  sessionOnly: boolean;
  createdAt: string;
  updatedAt: string;
  childGroupCount: number;
  sessionCount: number;
}

export interface SessionEntry {
  id: string;
  toolId: ToolId;
  nativeSessionId: string | null;
  title: string;
  summary: string | null;
  originalCwd: string | null;
  normalizedCwd: string | null;
  updatedAt: string;
  sourceFile: string;
  sourceFormat: string;
  parserVersion: string;
  resumeStatus: ResumeStatus;
  indexedAt: string;
}

export interface ToolStatus {
  toolId: ToolId;
  command: string;
  available: boolean;
  supported: boolean;
  visibleInProjectUi: boolean;
  capabilities: {
    launchNew: boolean;
    scanHistory: boolean;
    resume: boolean;
  };
  reason: string | null;
  sessionSources: string[];
}

export type CliHubCliKind = "project-tool" | "function" | "dependency" | "custom";
export type CliHubSourceType = "builtin" | "custom";
export type CliHubSourceState = "builtin" | "local-path" | "install-command";
export type CliHubProvider = "npm" | "github-release" | "winget" | "choco" | "scoop" | "installer-command" | "local-path";
export type CliHubProviderConfidence = "high" | "low";
export type CliHubAvailabilityState = "unknown" | "available" | "unavailable";
export type CliHubVersionState = "unknown" | "detected" | "failed";
export type CliHubUpdateStatus = "unknown" | "up-to-date" | "update-available";
export type CliHubOperationKind = "install" | "update-check" | "update" | "discovery";
export type CliHubOperationStatus = "success" | "failed";

export interface CliHubProviderRef {
  provider: CliHubProvider;
  packageId: string | null;
  confidence: CliHubProviderConfidence;
  reason: string;
}

export interface CliHubChannel {
  channelId: string;
  provider: Exclude<CliHubProvider, "local-path">;
  label: string;
  packageId: string | null;
  installCommand: string[] | null;
  updateCommand: string[] | null;
  checkCommand: string[] | null;
  appManaged: boolean;
  metadata: Record<string, string>;
  builtin: boolean;
}

export interface CliHubOperationResult {
  kind: CliHubOperationKind;
  status: CliHubOperationStatus;
  provider: CliHubProvider | null;
  startedAt: string;
  completedAt: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  message: string;
}

export interface CliHubCli {
  cliId: string;
  displayName: string;
  kind: CliHubCliKind;
  sourceType: CliHubSourceType;
  sourceState: CliHubSourceState;
  commandNames: string[];
  localPath: string | null;
  channels: CliHubChannel[];
  availabilityState: CliHubAvailabilityState;
  resolvedPaths: string[];
  version: string | null;
  versionState: CliHubVersionState;
  versionError: string | null;
  discoveredAt: string | null;
  currentProvider: CliHubProviderRef | null;
  providerCandidates: CliHubProviderRef[];
  updateStatus: CliHubUpdateStatus;
  updateCheckedAt: string | null;
  updateError: string | null;
  recentOperation: CliHubOperationResult | null;
  createdAt: string;
  updatedAt: string;
}

export interface CliHubRunningOperation {
  kind: CliHubOperationKind;
  cliId: string;
  cliDisplayName: string;
  startedAt: string;
}

export interface CliHubList {
  clis: CliHubCli[];
  operation: CliHubRunningOperation | null;
}

export interface CliHubCustomLocalPathInput {
  displayName?: string | null;
  commandName?: string | null;
  executablePath: string;
}

export interface CliHubCustomInstallCommandInput {
  displayName?: string | null;
  commandName?: string | null;
  installCommand: string;
}

export type ProjectCliActionExecutionMode = "inline" | "terminal";
export type ProjectCliActionAvailabilityState = "available" | "unavailable" | "unknown";
export type ProjectCliActionRunStatus = "success" | "failed" | "launched";

export interface ProjectCliActionAvailability {
  state: ProjectCliActionAvailabilityState;
  reason: string | null;
  cliHubCliId: string;
  cliHubAvailabilityState: CliHubAvailabilityState | null;
}

export interface ProjectCliAction {
  actionId: string;
  cliId: string;
  cliDisplayName: string;
  label: string;
  command: string;
  args: string[];
  commandText: string;
  cwd: string;
  cwdPolicy: "target-root";
  executionMode: ProjectCliActionExecutionMode;
  writesProject: boolean;
  requiresConfirmation: boolean;
  affectedPaths: string[];
  localPath: string | null;
  resolvedPaths: string[];
  availability: ProjectCliActionAvailability;
}

export interface ProjectCliCommand {
  commandId: string;
  cliId: string;
  displayName: string;
  kind: Extract<CliHubCliKind, "function" | "dependency">;
  label: string;
  command: string;
  args: string[];
  commandText: string;
  description: string;
  argsPlaceholder: string | null;
  cwd: string;
  executionMode: ProjectCliActionExecutionMode;
  writesProject: boolean;
  requiresConfirmation: boolean;
  affectedPaths: string[];
  localPath: string | null;
  resolvedPaths: string[];
  version: string | null;
}

export interface ProjectCliActionGroup {
  cliId: string;
  displayName: string;
  availability: ProjectCliActionAvailability;
  commands?: ProjectCliCommand[];
  actions: ProjectCliAction[];
}

export interface ProjectCliActionState {
  projectId: string;
  targetRootPath: string;
  groups: ProjectCliActionGroup[];
}

export interface ProjectCliActionRunResult {
  projectId: string;
  targetRootPath: string;
  actionId: string;
  cliId: string;
  label: string;
  command: string;
  args: string[];
  commandText: string;
  cwd: string;
  executionMode: ProjectCliActionExecutionMode;
  status: ProjectCliActionRunStatus;
  startedAt: string;
  completedAt: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  launch: LaunchResponse | null;
}

export type ProjectServiceStatus = "stopped" | "running" | "exited";

export interface ProjectService {
  serviceId: string;
  projectId: string;
  projectLabel: string;
  projectRootPath: string;
  targetRootPath: string;
  targetLabel: string;
  packageName: string | null;
  packageJsonPath: string;
  scriptName: string;
  scriptCommand: string;
  packageManager: "npm" | "pnpm" | "yarn" | "bun" | "bat" | "cmd";
  command: string;
  args: string[];
  commandText: string;
  cwd: string;
  backgroundStart: boolean;
  status: ProjectServiceStatus;
  pid: number | null;
  ports: number[];
  startedAt: string | null;
  stoppedAt: string | null;
  exitCode: number | null;
}

export interface ProjectServiceList {
  services: ProjectService[];
}

export interface ProjectServiceStartResult {
  service: ProjectService;
  alreadyRunning: boolean;
  startedAt: string;
}

export interface ProjectServiceStopResult {
  service: ProjectService;
  stoppedAt: string;
}

export interface ProjectServiceRestartResult {
  service: ProjectService;
  previousPid: number | null;
  restartedAt: string;
}

export type SkillHubSourceType = "local" | "github" | "plugin";

export interface SkillHubConfig {
  rootDir: string;
  libraryDir: string;
}

export interface SkillHubSource {
  id: string;
  type: SkillHubSourceType;
  label: string;
  repoKey: string | null;
  owner: string | null;
  repo: string | null;
  branch: string | null;
  input: string;
  inputPath: string | null;
  resolvedPath: string | null;
  currentRevision: string | null;
  checkoutPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SkillHubSkill {
  id: string;
  sourceId: string;
  sourceType: SkillHubSourceType;
  folderName: string;
  skillName: string | null;
  description: string | null;
  libraryRelativePath: string;
  libraryPath: string;
  sourceRelativePath: string | null;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
  source: SkillHubSource | null;
}

export interface SkillHubList {
  config: SkillHubConfig;
  skills: SkillHubSkill[];
  sources: SkillHubSource[];
}

export type AgentHubToolId = Extract<ToolId, "claude" | "codex" | "opencode" | "codebuddy" | "cursor" | "qwen">;
export const agentHubToolIds = ["claude", "codex", "opencode", "codebuddy", "cursor", "qwen"] as const;

export function isAgentHubToolId(value: unknown): value is AgentHubToolId {
  return typeof value === "string" && (agentHubToolIds as readonly string[]).includes(value);
}

export type AgentHubSourceType = "builtin" | "local-import";
export type AgentHubSourceFormat = "markdown" | "toml" | "mdc";
export type AgentHubTruthRole = "subagent" | "custom-agent" | "rule";
export type AgentHubTargetStatus = "current" | "outdated" | "drifted" | "missing" | "unmanaged" | "invalid" | "unsupported";
export type AgentHubImportConflictAction = "overwrite" | "rename" | "skip";
export type AgentHubApplyConflictMode = "overwrite" | "migrate-then-overwrite" | "replace-managed";
export type AgentHubDisableMode = "keep-file" | "delete-with-backup";

export interface AgentHubConfig {
  rootDir: string;
  libraryDir: string;
}

export interface AgentHubProjection {
  name: string;
  description: string | null;
  body: string;
  slugCandidate: string;
  parseWarnings: string[];
}

export interface AgentHubSource {
  id: string;
  type: AgentHubSourceType;
  label: string;
  inputPath: string | null;
  resolvedPath: string | null;
  sourceTruthTool: AgentHubToolId;
  importedAt: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AgentHubAgent {
  id: string;
  sourceId: string;
  sourceType: AgentHubSourceType;
  sourceTruthTool: AgentHubToolId;
  truthRole: AgentHubTruthRole;
  sourceFormat: AgentHubSourceFormat;
  slug: string;
  name: string;
  description: string | null;
  nativePath: string;
  libraryRelativePath: string;
  sourceRelativePath: string | null;
  category: string | null;
  projection: AgentHubProjection;
  nativeMetadata: Record<string, unknown>;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
  source: AgentHubSource | null;
}

export interface AgentHubList {
  config: AgentHubConfig;
  sources: AgentHubSource[];
  agents: AgentHubAgent[];
}

export interface AgentHubImportSkipped {
  path: string;
  reason: string;
}

export interface AgentHubImportConflict {
  slug: string;
  incomingPath: string;
  existingAgent: AgentHubAgent;
  incomingHash: string;
}

export interface AgentHubImportConflictResolution {
  slug: string;
  action: AgentHubImportConflictAction;
  renameSlug?: string | null;
}

export interface AgentHubImportResult {
  source: AgentHubSource;
  imported: AgentHubAgent[];
  updated: AgentHubAgent[];
  skipped: AgentHubImportSkipped[];
  conflicts: AgentHubImportConflict[];
  requiresConfirmation: boolean;
}

export interface AgentHubConversionPreview {
  agentId: string;
  targetToolId: AgentHubToolId;
  targetPath: string;
  action: "create" | "overwrite" | "sync" | "replace-managed";
  sourceTruthTool: AgentHubToolId;
  truthRole: AgentHubTruthRole;
  renderedSummary: string;
  preservedNativeFields: string[];
  ignoredNativeFields: string[];
  outputHash: string;
}

export interface ProjectAgentTarget {
  id: string;
  projectId: string;
  targetRootPath: string;
  toolId: AgentHubToolId;
  agentId: string;
  outputPath: string;
  appliedSourceHash: string;
  appliedOutputHash: string;
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
  agent: AgentHubAgent | null;
}

export interface ProjectAgentTargetState {
  projectId: string;
  targetRootPath: string;
  toolId: ToolId;
  agent: AgentHubAgent;
  binding: ProjectAgentTarget | null;
  outputPath: string;
  status: AgentHubTargetStatus;
  preview: AgentHubConversionPreview | null;
  reason: string | null;
  error: string | null;
}

export interface ProjectLocalAgent {
  id: string;
  projectId: string;
  targetRootPath: string;
  toolId: AgentHubToolId;
  type: "managed" | "unmanaged" | "invalid";
  outputPath: string;
  slug: string;
  name: string | null;
  description: string | null;
  status: AgentHubTargetStatus;
  binding: ProjectAgentTarget | null;
  agent: AgentHubAgent | null;
  migratable: boolean;
  reason: string | null;
}

export type ProjectLocalAgentMigrationTarget =
  | { type: "existing-source"; sourceId: string }
  | { type: "new-source"; label: string; path?: string | null };

export interface ProjectAgentState {
  projectId: string;
  targetRootPath: string;
  toolTargets: ProjectToolTarget[];
  sources: AgentHubSource[];
  agents: AgentHubAgent[];
  targets: ProjectAgentTargetState[];
  localAgents: ProjectLocalAgent[];
}

export interface ProjectAgentApplyResult {
  projectId: string;
  targetRootPath: string;
  toolId: AgentHubToolId;
  agent: AgentHubAgent;
  binding: ProjectAgentTarget | null;
  state: ProjectAgentTargetState | null;
  preview: AgentHubConversionPreview;
  conflicts: ProjectLocalAgent[];
  replacedBindings: ProjectAgentTarget[];
  backups: ProjectLocalFileBackup[];
  requiresConfirmation: boolean;
  action: "preview" | "applied" | "needs-confirmation";
}

export interface ProjectAgentSyncSkipped {
  projectId: string;
  targetRootPath: string;
  toolId: AgentHubToolId;
  agentId: string;
  status: AgentHubTargetStatus;
  reason: string;
}

export interface ProjectAgentSyncResult {
  projectId: string;
  targetRootPath: string;
  updated: ProjectAgentApplyResult[];
  skipped: ProjectAgentSyncSkipped[];
}

export interface ProjectAgentDisableResult {
  projectId: string;
  targetRootPath: string;
  binding: ProjectAgentTarget;
  removed: boolean;
  deletedFile: boolean;
  backups: ProjectLocalFileBackup[];
  requiresConfirmation: boolean;
  status: AgentHubTargetStatus;
}

export interface ProjectLocalAgentMigrationResult {
  projectId: string;
  targetRootPath: string;
  localAgent: ProjectLocalAgent;
  source: AgentHubSource | null;
  agent: AgentHubAgent | null;
  binding: ProjectAgentTarget | null;
  conflicts: AgentHubImportConflict[];
  requiresConfirmation: boolean;
  action: "migrated" | "overwritten" | "renamed" | "needs-confirmation" | "cancelled";
}

export type PluginHubSourceType = "local" | "github";
export type PluginHubSourceKind = "library" | "single-plugin";
export type PluginHubPluginKind = "source" | "custom";
export type PluginHubComponentType = "skill" | "agent" | "mcp" | "hook";
export type PluginHubHarnessSupport = "native" | "component-only" | "unsupported" | "planned";
export type PluginHubSourceDeleteMode = "delete-custom-plugins" | "remove-custom-components";
export type PluginHubPrivateFileRole = "private-file" | "native-manifest" | "native-command" | "native-hook" | "native-support";

export interface PluginHubSource {
  id: string;
  type: PluginHubSourceType;
  kind: PluginHubSourceKind;
  label: string;
  repoKey: string | null;
  owner: string | null;
  repo: string | null;
  branch: string | null;
  input: string;
  inputPath: string;
  sourcePath: string | null;
  resolvedPath: string;
  currentRevision: string | null;
  checkoutPath: string | null;
  pluginCount: number;
  componentCount: number;
  privateFileCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PluginHubComponentRef {
  type: PluginHubComponentType;
  componentId: string;
  required: boolean;
}

export interface PluginHubPrivateFile {
  id: string;
  pluginId: string;
  sourceRelativePath: string;
  targetRelativePath: string;
  contentPath: string;
  contentHash: string;
  required: boolean;
  role?: PluginHubPrivateFileRole;
}

export interface PluginHubPlugin {
  id: string;
  kind: PluginHubPluginKind;
  sourceId: string | null;
  name: string;
  displayName: string;
  description: string | null;
  componentRefs: PluginHubComponentRef[];
  privateFiles: PluginHubPrivateFile[];
  harnessSupport: Partial<Record<ProjectConfigTargetId, PluginHubHarnessSupport>>;
  createdAt: string;
  updatedAt: string;
  source: PluginHubSource | null;
}

export interface PluginHubList {
  sources: PluginHubSource[];
  plugins: PluginHubPlugin[];
  sourcePlugins: PluginHubPlugin[];
  customPlugins: PluginHubPlugin[];
  skills: SkillHubSkill[];
  agents: AgentHubAgent[];
  mcpServers: McpHubServer[];
  hookSuites: HookHubSuite[];
}

export interface PluginHubImportSkipped {
  path: string;
  reason: string;
}

export interface PluginHubImportResult {
  source: PluginHubSource;
  plugins: PluginHubPlugin[];
  importedSkills: SkillHubSkill[];
  skipped: PluginHubImportSkipped[];
}

export interface PluginHubCustomPluginInput {
  name: string;
  displayName?: string | null;
  description?: string | null;
  componentRefs?: PluginHubComponentRef[];
  privateFiles?: Array<{
    sourceRelativePath: string;
    targetRelativePath?: string | null;
    content: string;
    required?: boolean;
  }>;
}

export interface PluginHubDeleteFailure {
  path: string;
  reason: string;
}

export interface PluginHubSourceDeletePreview {
  source: PluginHubSource;
  sourcePlugins: PluginHubPlugin[];
  sourceComponents: SkillHubSkill[];
  customPlugins: PluginHubPlugin[];
  projectBindings: ProjectPluginBinding[];
  failures: PluginHubDeleteFailure[];
}

export interface PluginHubPluginDeletePreview {
  plugin: PluginHubPlugin;
  projectBindings: ProjectPluginBinding[];
  failures: PluginHubDeleteFailure[];
}

export interface ProjectPluginComponentOwnership {
  type: PluginHubComponentType;
  componentId: string;
  toolId: ToolId;
  targetPath: string;
  linkPath?: string | null;
  ownerState: "managed" | "existing";
  required: boolean;
  reason: string | null;
}

export interface ProjectPluginPrivateFileOwnership {
  privateFileId: string;
  toolId: ToolId;
  targetPath: string;
  kind?: "private-file" | "hook" | "native-plugin";
  ownerState: "managed" | "blocked";
  reason: string | null;
}

export interface ProjectPluginBinding {
  id: string;
  projectId: string;
  targetRootPath: string;
  toolId: ToolId;
  pluginId: string;
  managedComponentCount: number;
  existingComponentCount: number;
  privateFileCount: number;
  topologyHash: string;
  componentOwnership: ProjectPluginComponentOwnership[];
  privateFileOwnership: ProjectPluginPrivateFileOwnership[];
  installedAt: string;
  createdAt: string;
  updatedAt: string;
  plugin: PluginHubPlugin | null;
}

export interface ProjectPluginPreflightItem {
  targetPath: string;
  targetResourceType: "skill" | "private-file" | "hook" | "agent" | "mcp" | "native-plugin";
  existingOwnerType: "none" | "same-component" | "different-component" | "plugin-private" | "local";
  overwriteReason: string;
  backupRequired: boolean;
  required: boolean;
  componentId: string | null;
  privateFileId: string | null;
}

export interface ProjectLocalFileBackup {
  originalPath: string;
  backupPath: string;
  metadataPath: string;
  hub: string;
  targetResourceType: "skill" | "private-file" | "agent" | "hook" | "mcp" | "native-plugin";
  createdAt: string;
}

export interface ProjectPluginApplyResult {
  projectId: string;
  binding: ProjectPluginBinding | null;
  preflight: ProjectPluginPreflightItem[];
  backups: ProjectLocalFileBackup[];
  blocked: boolean;
  requiresConfirmation: boolean;
  message: string;
}

export interface ProjectPluginState {
  projectId: string;
  targetRootPath: string;
  toolTargets: ProjectToolTarget[];
  plugins: PluginHubPlugin[];
  bindings: ProjectPluginBinding[];
  syncRequiredPluginIds: string[];
}

export interface SkillHubImportSkipped {
  path: string;
  reason: string;
}

export interface SkillHubImportConflict {
  existingSkill: SkillHubSkill;
  incoming: {
    folderName: string;
    libraryRelativePath: string;
    sourceRelativePath: string | null;
    path: string;
  };
}

export interface SkillHubImportResult {
  source: SkillHubSource;
  imported: SkillHubSkill[];
  updated: SkillHubSkill[];
  skipped: SkillHubImportSkipped[];
  conflicts: SkillHubImportConflict[];
  requiresConfirmation: boolean;
}

export interface ProjectToolTarget {
  projectId: string;
  toolId: ProjectConfigTargetId;
  enabled: boolean;
  inferred: boolean;
  supported: boolean;
  skillDirectory: string | null;
  reason: string | null;
  updatedAt: string;
}

export const oneClickSyncFeatures = ["plugins", "skills", "agents", "mcp", "hooks"] as const;
export type OneClickSyncFeature = (typeof oneClickSyncFeatures)[number];
export type OneClickSyncResolutionAction =
  | "none"
  | "overwrite-target"
  | "use-hub-truth"
  | "link-existing"
  | "overwrite-center"
  | "save-source-as-suite";

export interface OneClickSyncToolOption {
  toolId: ProjectConfigTargetId;
  label: string;
}

export interface OneClickSyncFeatureOption {
  feature: OneClickSyncFeature;
  label: string;
  available: boolean;
  checked: boolean;
}

export interface ProjectOneClickSyncOptions {
  projectId: string;
  targetRootPath: string;
  sourceToolId: ProjectConfigTargetId | null;
  targetToolId: ProjectConfigTargetId | null;
  tools: OneClickSyncToolOption[];
  features: OneClickSyncFeatureOption[];
}

export interface OneClickSyncChoice {
  action: OneClickSyncResolutionAction;
  label: string;
}

export interface OneClickSyncItem {
  id: string;
  feature: OneClickSyncFeature;
  resourceId: string;
  resourceLabel: string;
  sourceToolId: ProjectConfigTargetId;
  targetToolId: ProjectConfigTargetId;
  message: string;
  choices?: OneClickSyncChoice[];
}

export interface ProjectOneClickSyncResult {
  projectId: string;
  targetRootPath: string;
  synced: OneClickSyncItem[];
  needsChoice: OneClickSyncItem[];
}

export interface ProjectOneClickSyncRunInput {
  sourceToolId: ProjectConfigTargetId;
  targetToolId: ProjectConfigTargetId;
  features: OneClickSyncFeature[];
  overwrite: boolean;
}

export interface ProjectOneClickSyncResolveInput {
  item: OneClickSyncItem;
  action: OneClickSyncResolutionAction;
}

export interface ProjectSkillTarget {
  projectId: string;
  toolId: ProjectConfigTargetId;
  skillId: string;
  linkPath: string;
  targetPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSkillConflict {
  toolId: ProjectConfigTargetId;
  linkPath: string;
  existingSkill: SkillHubSkill | null;
  requestedSkill: SkillHubSkill;
}

export interface ProjectSkillLinkFailure {
  projectId: string;
  toolId: ProjectConfigTargetId;
  skillId: string;
  linkPath: string;
  targetPath: string;
  reason: string;
}

export interface ProjectSkillTargetsState {
  projectId: string;
  toolTargets: ProjectToolTarget[];
  skillTargets: ProjectSkillTarget[];
  skills: SkillHubSkill[];
}

export interface ProjectSkillUpdateResult {
  projectId: string;
  skillId: string;
  targets: ProjectSkillTarget[];
  removed: ProjectSkillTarget[];
  conflicts: ProjectSkillConflict[];
  failures: ProjectSkillLinkFailure[];
  requiresConfirmation: boolean;
}

export type ProjectLocalSkillType = "skillhub" | "local" | "plugin";
export type ProjectLocalSkillMigrationMode = "overwrite-skillhub" | "link-existing";
export type ProjectLocalSkillMigrationAction = "migrated" | "overwrote-skillhub" | "linked-existing" | "needs-confirmation";
export type ProjectLocalSkillMigrationTarget =
  | { type: "existing-source"; sourceId: string }
  | { type: "new-source"; path: string; label?: string | null };

export interface ProjectLocalSkill {
  projectId: string;
  toolId: ProjectConfigTargetId;
  type: ProjectLocalSkillType;
  folderName: string;
  skillName: string | null;
  description: string | null;
  skillPath: string;
  skillHubSkill: SkillHubSkill | null;
  pluginBinding: ProjectPluginBinding | null;
  plugin: PluginHubPlugin | null;
  migratable: boolean;
  reason: string | null;
}

export interface ProjectLocalSkillsState {
  projectId: string;
  toolTargets: ProjectToolTarget[];
  migrationSources: SkillHubSource[];
  skills: ProjectLocalSkill[];
}

export interface ProjectLocalSkillMigrationResult {
  projectId: string;
  localSkill: ProjectLocalSkill;
  skill: SkillHubSkill | null;
  linkedTarget: ProjectSkillTarget | null;
  conflictSkills: SkillHubSkill[];
  requiresConfirmation: boolean;
  action: ProjectLocalSkillMigrationAction;
}

export type McpHubTransport = "stdio" | "http";
export const mcpHubTargetToolIds = [
  "claude",
  "codex",
  "qwen",
  "opencode",
  "codebuddy",
  "cursor",
  "antigravity",
  "trae",
  "kimi",
  "zcode",
  "workbuddy",
  "trae-solo"
] as const;
export type McpHubTargetToolId = (typeof mcpHubTargetToolIds)[number];

export function isMcpHubTargetToolId(value: unknown): value is McpHubTargetToolId {
  return typeof value === "string" && (mcpHubTargetToolIds as readonly string[]).includes(value);
}

export interface McpHubServer {
  serverId: string;
  name: string | null;
  description: string | null;
  transport: McpHubTransport;
  command: string | null;
  args: string[];
  url: string | null;
  headers: Record<string, string>;
  env: Record<string, string>;
  requiredEnv: string[];
  builtin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface McpHubList {
  servers: McpHubServer[];
}

export interface McpHubImportFailure {
  serverId: string | null;
  reason: string;
}

export interface McpHubImportResult {
  added: McpHubServer[];
  updated: McpHubServer[];
  patched: McpHubServer[];
  failed: McpHubImportFailure[];
}

export interface ProjectMcpBinding {
  projectId: string;
  targetRootPath: string;
  toolId: McpHubTargetToolId;
  serverId: string;
  appliedServerId: string;
  appliedFingerprint: string;
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectLocalMcpStatus = "managed" | "unmanaged" | "invalid";

export interface ProjectLocalMcpEntry {
  projectId: string;
  targetRootPath: string;
  toolId: McpHubTargetToolId;
  serverId: string;
  filePath: string;
  status: ProjectLocalMcpStatus;
  server: McpHubServer | null;
  reason: string | null;
}

export interface ProjectMcpTarget {
  toolId: ProjectConfigTargetId;
  label: string;
  enabled: boolean;
  inferred: boolean;
  supported: boolean;
  configPath: string;
  reason: string | null;
  updatedAt: string;
}

export interface ProjectMcpState {
  projectId: string;
  targetRootPath: string;
  targets: ProjectMcpTarget[];
  servers: McpHubServer[];
  bindings: ProjectMcpBinding[];
  localEntries: ProjectLocalMcpEntry[];
}

export interface ProjectMcpApplyResult {
  projectId: string;
  targetRootPath: string;
  toolId: McpHubTargetToolId;
  server: McpHubServer;
  binding: ProjectMcpBinding;
  configPath: string;
  backup: ProjectLocalFileBackup | null;
  warnings: string[];
}

export interface ProjectMcpDisableResult {
  projectId: string;
  targetRootPath: string;
  toolId: McpHubTargetToolId;
  serverId: string;
  removedBinding: boolean;
  modified: boolean;
  configPath: string;
  backup: ProjectLocalFileBackup | null;
  reason: string | null;
}

export interface McpHubCleanupReport {
  serverId: string;
  deleted: boolean;
  bindingsRemoved: ProjectMcpBinding[];
  modifiedFiles: string[];
  skippedMissingFiles: string[];
  backups: ProjectLocalFileBackup[];
  failures: Array<{ path: string; reason: string }>;
}

export type ProjectLocalMcpMigrationMode = "link-existing" | "overwrite-mcphub";
export type ProjectLocalMcpMigrationAction = "migrated" | "linked-existing" | "overwrote-mcphub" | "needs-confirmation";

export interface ProjectLocalMcpMigrationResult {
  projectId: string;
  targetRootPath: string;
  serverId: string;
  action: ProjectLocalMcpMigrationAction;
  server: McpHubServer | null;
  bindings: ProjectMcpBinding[];
  conflictTargets: McpHubTargetToolId[];
  requiresConfirmation: boolean;
  message: string | null;
}

export type HookHubSupportedToolId = Extract<ToolId, "claude" | "codex" | "qwen" | "qoder" | "kimi" | "codebuddy">;
export type HookHubDiscoveryToolId = Extract<ToolId, "claude" | "codex" | "qwen" | "qoder" | "kimi" | "opencode" | "copilot">;
export type HookHubProjectStatus = "current" | "outdated" | "drifted" | "missing" | "unmanaged" | "invalid" | "unsupported";
export type HookHubScope = "project";
export type HookHubApplyMode = "overwrite" | "upload-then-overwrite" | "update-bound-suite-then-overwrite" | "save-as-new-suite-then-overwrite";
export type HookHubImportConflictMode = "overwrite" | "rename" | "cancel";

export interface HookHubSuite {
  suiteId: string;
  name: string;
  description: string | null;
  riskNotes: string | null;
  requiredEnv: string[];
  payloads: Partial<Record<HookHubSupportedToolId, unknown>>;
  toolIds: HookHubSupportedToolId[];
  createdAt: string;
  updatedAt: string;
}

export interface HookHubList {
  suites: HookHubSuite[];
}

export interface HookHubSuiteInput {
  name: string;
  description?: string | null;
  riskNotes?: string | null;
  requiredEnv?: string[];
  payloads?: Partial<Record<HookHubSupportedToolId, unknown>>;
}

export interface ProjectHookBinding {
  projectId: string;
  targetRootPath: string;
  toolId: HookHubSupportedToolId;
  suiteId: string;
  configPath: string;
  scope: HookHubScope;
  appliedFingerprint: string;
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectHookToolState {
  projectId: string;
  targetRootPath: string;
  toolId: ToolId;
  label: string;
  supported: boolean;
  configPath: string | null;
  scope: HookHubScope | null;
  status: HookHubProjectStatus;
  hooks: unknown | null;
  hooksSummary: string;
  reason: string | null;
  error: string | null;
  binding: ProjectHookBinding | null;
  suite: HookHubSuite | null;
  discovery: string[];
}

export interface ProjectHookState {
  projectId: string;
  targetRootPath: string;
  tools: ProjectHookToolState[];
  suites: HookHubSuite[];
}

export interface ProjectHookBindingRemovalResult {
  projectId: string;
  targetRootPath: string;
  toolId: HookHubSupportedToolId;
  removed: boolean;
  state: ProjectHookToolState;
}

export interface HookHubBackupResult {
  mode: "git-clean" | "git-commit" | "local-backup" | "missing";
  backupPath: string | null;
  metadataPath: string | null;
  commit: string | null;
  message: string;
}

export interface HookHubApplyResult {
  projectId: string;
  targetRootPath: string;
  toolId: HookHubSupportedToolId;
  suite: HookHubSuite;
  binding: ProjectHookBinding;
  configPath: string;
  status: HookHubProjectStatus;
  backup: HookHubBackupResult;
  warnings: string[];
}

export interface HookHubShareResult {
  suite: HookHubSuite;
  sourceToolId: HookHubSupportedToolId;
  sourceConfigPath: string;
}

export interface HookHubSyncSkipped {
  projectId: string;
  targetRootPath: string;
  toolId: HookHubSupportedToolId;
  status: HookHubProjectStatus;
  reason: string;
}

export interface HookHubSyncResult {
  suiteId: string | null;
  projectId: string | null;
  updated: HookHubApplyResult[];
  skipped: HookHubSyncSkipped[];
}

export interface HookHubExportDocument {
  format: "hookhub-suite-v1";
  suite: HookHubSuite;
}

export interface HookHubImportResult {
  action: "created" | "overwritten" | "renamed" | "needs-confirmation" | "cancelled";
  suite: HookHubSuite | null;
  conflict: HookHubSuite | null;
}

export type SkillHubUpdateKind = "added" | "changed" | "deleted" | "moved";

export interface SkillHubUpdateItem {
  kind: SkillHubUpdateKind;
  skillId: string | null;
  folderName: string;
  skillName: string | null;
  libraryRelativePath: string;
  previousSourceRelativePath: string | null;
  nextSourceRelativePath: string | null;
  destructive: boolean;
  affectedTargets: ProjectSkillTarget[];
}

export interface SkillHubSourceUpdatePreview {
  source: SkillHubSource;
  items: SkillHubUpdateItem[];
  hasUpdates: boolean;
  destructive: boolean;
  checkedAt: string;
}

export interface SkillHubUpdateCheckResult {
  previews: SkillHubSourceUpdatePreview[];
}

export interface SkillHubDeletePreview {
  skill: SkillHubSkill;
  affectedTargets: ProjectSkillTarget[];
  brokenTargets: ProjectSkillTarget[];
  failures: ProjectSkillLinkFailure[];
}

export interface SkillHubSourceDeleteResult {
  source: SkillHubSource;
  skills: SkillHubSkill[];
  affectedTargets: ProjectSkillTarget[];
  failures: ProjectSkillLinkFailure[];
}

export type SkillHubOpenTarget = "document" | "folder";

export interface LocalOpenResponse {
  opened: boolean;
  path: string;
}

export type RuleFileName = "AGENTS.md" | "CLAUDE.md";
export type RuleSyncDirection = "agents-to-claude" | "claude-to-agents";
export type RuleCreateSource = "sync" | "template";
export type RuleLinkState = "both-missing" | "only-agents" | "only-claude" | "same-content" | "different-content" | "linked";

export interface RuleFileStatus {
  file: RuleFileName;
  path: string;
  exists: boolean;
  mtime: string | null;
  gitManaged: boolean | null;
  dirty: boolean | null;
}

export interface RuleSyncStatus {
  projectId: string;
  projectRoot: string;
  gitAvailable: boolean;
  gitRoot: string | null;
  files: Record<RuleFileName, RuleFileStatus>;
  directions: Record<RuleSyncDirection, { enabled: boolean; reason: string | null }>;
  link: RuleLinkStatus;
}

export interface RuleLinkStatus {
  state: RuleLinkState;
  linked: boolean;
  canLink: boolean;
  canUnlink: boolean;
  reason: string | null;
  message: string;
}

export interface RuleSyncResult {
  projectId: string;
  projectRoot: string;
  direction: RuleSyncDirection;
  sourceFile: RuleFileName;
  targetFile: RuleFileName;
  action: "written" | "overwritten" | "noop" | "needs-confirmation";
  backupCommit: string | null;
  message: string;
  status: RuleSyncStatus;
}

export interface RuleSyncCommitResult {
  projectId: string;
  projectRoot: string;
  direction: RuleSyncDirection;
  targetFile: RuleFileName;
  action: "committed" | "noop";
  backupCommit: string | null;
  message: string;
  status: RuleSyncStatus;
}

export interface RuleLinkResult {
  projectId: string;
  projectRoot: string;
  action: "linked" | "unlinked";
  message: string;
  status: RuleSyncStatus;
}

export interface RuleCreatePreview {
  projectId: string;
  projectRoot: string;
  file: RuleFileName;
  path: string;
  source: RuleCreateSource;
  sourceFile: RuleFileName | null;
  content: string;
  message: string;
}

export interface RuleCreateResult {
  projectId: string;
  projectRoot: string;
  file: RuleFileName;
  path: string;
  action: "created";
  message: string;
  status: RuleSyncStatus;
}

export type RuleTemplateResult = RuleCreateResult;

export interface ParserWarning {
  id: string;
  scanRunId: string | null;
  toolId: ToolId | null;
  sourceFile: string | null;
  errorType: string;
  message: string;
  line: number | null;
  createdAt: string;
}

export interface ScanRun {
  id: string;
  scope: string;
  roots: string[];
  status: "running" | "completed" | "failed";
  indexedCount: number;
  skippedCount: number;
  warningCount: number;
  startedAt: string;
  finishedAt: string | null;
}

export interface ScanCandidate {
  id: string;
  scanRunId: string;
  path: string;
  normalizedPath: string;
  detectedTools: ToolId[];
  sessionCounts: Partial<Record<ToolId, number>>;
  childCandidates: string[];
  createdAt: string;
}

export interface ScanDrive {
  root: string;
  label: string;
}

export interface DirectoryPickResponse {
  path: string | null;
  cancelled: boolean;
}

export interface DirectoryCreateResponse {
  path: string;
}

export interface ProjectDetailGroup {
  key: string;
  label: string;
  fullPath: string;
  isRoot: boolean;
  latestActivity: string | null;
  sessionCount: number;
  tools: ProjectDetailToolGroup[];
}

export interface ProjectDetailToolGroup {
  toolId: ToolId;
  sessionCount: number;
  latestActivity: string | null;
  sessions: SessionEntry[];
}

export interface ProjectDetail {
  project: Project;
  groups: ProjectDetailGroup[];
}

export interface LaunchCommand {
  command: string;
  args: string[];
  cwd: string;
}

export interface LaunchRequest {
  toolId: ToolId;
  cwd: string;
  projectRootPath?: string;
}

export interface ResumeRequest {
  sessionId: string;
}

export interface LaunchResponse {
  launched: boolean;
  command: LaunchCommand;
  host: "windows-terminal" | "powershell" | "direct";
  reason: string | null;
}

export interface RefreshResult {
  scanRun: ScanRun;
  indexedCount: number;
  skippedCount: number;
  warningCount: number;
  addedProjectCount?: number;
  removedSessionCount?: number;
}

export interface RelocationChange {
  sessionId: string;
  toolId: ToolId;
  nativeSessionId: string | null;
  title: string;
  sourceFile: string;
  oldCwd: string;
  newCwd: string;
}

export interface RelocationProjectChange {
  projectId: string;
  oldRootPath: string;
  newRootPath: string;
}

export interface RelocationProjectMerge {
  sourceProjectId: string;
  targetProjectId: string;
  targetRootPath: string;
}

export interface RelocationBackup {
  originalFile: string;
  backupFile: string;
}

export interface RelocationPreview {
  oldRoot: string;
  newRoot: string;
  affectedSessionCount: number;
  affectedFileCount: number;
  changes: RelocationChange[];
  sourceFiles: string[];
  projectChanges: RelocationProjectChange[];
  warnings: string[];
}

export interface RelocationResult extends RelocationPreview {
  changedFileCount: number;
  changedFieldCount: number;
  backups: RelocationBackup[];
  refreshResult: RefreshResult;
  projectMerges: RelocationProjectMerge[];
}

export interface ProjectRepairCandidate {
  projectId: string;
  rootPath: string;
  targetRootPath?: string;
  score: number;
  reasons: string[];
  sessionCount: number;
}

export interface ProjectRepairResult {
  sourceProjectId: string;
  targetProjectId: string;
  targetRootPath: string;
  relocation: RelocationResult;
}
