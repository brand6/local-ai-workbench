import path from "node:path";
import type {
  AgentHubToolId,
  AppConfig,
  HookHubSupportedToolId,
  McpHubTargetToolId,
  OneClickSyncFeature,
  OneClickSyncItem,
  OneClickSyncResolutionAction,
  Project,
  ProjectAgentTargetState,
  ProjectConfigTargetId,
  ProjectHookToolState,
  ProjectLocalAgent,
  ProjectLocalMcpEntry,
  ProjectLocalSkill,
  ProjectMcpTarget,
  ProjectOneClickSyncOptions,
  ProjectOneClickSyncResolveInput,
  ProjectOneClickSyncResult,
  ProjectOneClickSyncRunInput,
  ProjectPluginBinding,
  ProjectSkillTarget,
  ProjectToolTarget,
  ToolId
} from "../../shared/types.js";
import { isAgentHubToolId, isMcpHubTargetToolId, isToolId, oneClickSyncFeatures } from "../../shared/types.js";
import { projectConfigTargetLabel } from "../projectTargets/projectConfigTargets.js";
import type { AppDatabase } from "../storage/database.js";
import { listProjectToolTargets, listProjectSkillTargetsState, setProjectSkillTargets } from "../skillhub/projectSkills.js";
import { findMatchingSkillHubSkillForLocalSkill, listProjectLocalSkillsState, migrateProjectLocalSkill } from "../skillhub/skillhub.js";
import { applyProjectAgentTarget, listProjectAgentState, listProjectLocalAgentState, migrateProjectLocalAgent } from "../agenthub/agenthub.js";
import { applyProjectMcpServer, listProjectMcpState, migrateProjectLocalMcp } from "../mcphub/mcphub.js";
import { applyHookHubSuiteToProject, hookSuitePayloadForTool, isHookHubSupportedToolId, listProjectHookState, shareProjectHooksToHookHub } from "../hookhub/hookhub.js";
import { installProjectPlugin, syncProjectPluginBinding } from "../pluginhub/pluginhub.js";
import { normalizeFsPath } from "../core/pathUtils.js";

const featureLabels: Record<OneClickSyncFeature, string> = { plugins: "Plugins", skills: "Skills", agents: "Agents", mcp: "MCP", hooks: "Hooks" };
const noneChoice = { action: "none" as const, label: "不处理" };

interface SyncSnapshot {
  tools: ProjectToolTarget[];
  pluginBindings: ProjectPluginBinding[];
  skillTargets: ProjectSkillTarget[];
  localSkills: ProjectLocalSkill[];
  agentTargets: ProjectAgentTargetState[];
  localAgents: ProjectLocalAgent[];
  mcpTargets: ProjectMcpTarget[];
  mcpBindings: ReturnType<AppDatabase["listProjectMcpBindings"]>;
  localMcpEntries: ProjectLocalMcpEntry[];
  hookTools: ProjectHookToolState[];
  pluginOwned: PluginOwnedComponents;
}

interface PluginOwnedComponents {
  skills: Set<string>;
  agents: Set<string>;
  mcp: Set<string>;
  hooks: Set<string>;
}

interface SyncContext {
  database: AppDatabase;
  dataDir: string;
  project: Project;
  config: AppConfig;
  sourceToolId: ProjectConfigTargetId;
  targetToolId: ProjectConfigTargetId;
  overwrite: boolean;
  result: ProjectOneClickSyncResult;
}

export function getProjectOneClickSyncOptions(
  database: AppDatabase,
  dataDir: string,
  project: Project,
  input: { sourceToolId?: ProjectConfigTargetId | null; targetToolId?: ProjectConfigTargetId | null } = {},
  config: AppConfig
): ProjectOneClickSyncOptions {
  const snapshot = createSnapshot(database, dataDir, project, config);
  const tools = enabledTools(snapshot).map((target) => ({ toolId: target.toolId, label: projectConfigTargetLabel(target.toolId) }));
  const sourceToolId = input.sourceToolId && tools.some((tool) => tool.toolId === input.sourceToolId) ? input.sourceToolId : tools[0]?.toolId ?? null;
  const targetToolId =
    input.targetToolId && tools.some((tool) => tool.toolId === input.targetToolId) && input.targetToolId !== sourceToolId
      ? input.targetToolId
      : tools.find((tool) => tool.toolId !== sourceToolId)?.toolId ?? null;
  const features = oneClickSyncFeatures.map((feature) => {
    const available = Boolean(sourceToolId && targetToolId && sourceToolId !== targetToolId && featureAvailable(snapshot, feature, sourceToolId, targetToolId));
    return { feature, label: featureLabels[feature], available, checked: available };
  });
  return { projectId: project.id, targetRootPath: project.rootPath, sourceToolId, targetToolId, tools, features };
}

export function runProjectOneClickSync(
  database: AppDatabase,
  dataDir: string,
  project: Project,
  input: ProjectOneClickSyncRunInput,
  config: AppConfig
): ProjectOneClickSyncResult {
  validateTools(database, project, input.sourceToolId, input.targetToolId, config);
  const result = emptyResult(project);
  const ctx: SyncContext = { database, dataDir, project, config, sourceToolId: input.sourceToolId, targetToolId: input.targetToolId, overwrite: input.overwrite, result };
  const selected = new Set(input.features.filter((feature): feature is OneClickSyncFeature => oneClickSyncFeatures.includes(feature)));
  const snapshot = createSnapshot(database, dataDir, project, config);
  for (const feature of oneClickSyncFeatures) {
    if (!selected.has(feature) || !featureAvailable(snapshot, feature, input.sourceToolId, input.targetToolId)) continue;
    if (feature === "plugins") syncPlugins(ctx, snapshot);
    if (feature === "skills") syncSkills(ctx, snapshot);
    if (feature === "agents") syncAgents(ctx, snapshot);
    if (feature === "mcp") syncMcp(ctx, snapshot);
    if (feature === "hooks") syncHooks(ctx, snapshot);
  }
  return result;
}

export function resolveProjectOneClickSyncItem(
  database: AppDatabase,
  dataDir: string,
  project: Project,
  input: ProjectOneClickSyncResolveInput,
  config: AppConfig
): ProjectOneClickSyncResult {
  const item = input.item;
  if (input.action === "none") return emptyResult(project);
  validateTools(database, project, item.sourceToolId, item.targetToolId, config);
  const result = emptyResult(project);
  const ctx: SyncContext = { database, dataDir, project, config, sourceToolId: item.sourceToolId, targetToolId: item.targetToolId, overwrite: true, result };
  try {
    if (item.feature === "plugins") resolvePlugin(ctx, item, input.action);
    if (item.feature === "skills") resolveSkill(ctx, item, input.action);
    if (item.feature === "agents") resolveAgent(ctx, item, input.action);
    if (item.feature === "mcp") resolveMcp(ctx, item, input.action);
    if (item.feature === "hooks") resolveHook(ctx, item, input.action);
  } catch (error) {
    pushNeedsChoice(result, { ...item, message: `状态已变化，请重新同步：${errorMessage(error)}`, choices: [noneChoice] });
  }
  return result;
}
function syncPlugins(ctx: SyncContext, snapshot: SyncSnapshot): void {
  if (!isToolId(ctx.sourceToolId) || !isToolId(ctx.targetToolId)) return;
  for (const binding of snapshot.pluginBindings.filter((binding) => binding.toolId === ctx.sourceToolId && binding.plugin)) {
    const plugin = binding.plugin;
    if (!plugin || !pluginSupportsTool(plugin.harnessSupport, ctx.targetToolId)) continue;
    const existing = ctx.database.getProjectPluginBinding(ctx.project.id, ctx.project.rootPath, ctx.targetToolId, plugin.id);
    if (existing) {
      if (!snapshotPluginOutdated(existing)) continue;
      const synced = applyExistingPluginBinding(ctx, existing.id, plugin.displayName, ctx.overwrite);
      if (synced === "pending") pushNeedsChoice(ctx.result, pendingItem("plugins", "plugin", plugin.id, plugin.displayName, ctx, "目标 Plugin binding 需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
      continue;
    }
    const synced = applyPlugin(ctx, plugin.id, ctx.overwrite);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("plugins", "plugin", plugin.id, plugin.displayName, ctx, "Plugin 已同步"));
    if (synced === "pending") pushNeedsChoice(ctx.result, pendingItem("plugins", "plugin", plugin.id, plugin.displayName, ctx, "目标 Plugin 安装需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
  }
}

function syncSkills(ctx: SyncContext, snapshot: SyncSnapshot): void {
  const target = snapshot.tools.find((tool) => tool.toolId === ctx.targetToolId);
  if (!target?.enabled || !target.supported || !target.skillDirectory) return;
  const sourceSkillIds = uniqueStrings(snapshot.skillTargets.filter((target) => target.toolId === ctx.sourceToolId && !snapshot.pluginOwned.skills.has(componentKey(ctx.sourceToolId, target.skillId))).map((target) => target.skillId));
  for (const skillId of sourceSkillIds) {
    const skill = ctx.database.getSkillHubSkill(skillId);
    const label = skill?.skillName ?? skill?.folderName ?? skillId;
    const synced = applySkill(ctx, skillId, false);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("skills", "skill", skillId, label, ctx, "Skill 已同步"));
    if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("skills", "skill", skillId, label, ctx, "目标 Skill 路径需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
  }

  for (const localSkill of snapshot.localSkills.filter((skill) => skill.toolId === ctx.sourceToolId && skill.type === "local" && skill.migratable)) {
    const matchingSkill = findMatchingSkillHubSkillForLocalSkill(ctx.database, localSkill);
    if (matchingSkill) {
      const label = matchingSkill.skillName ?? matchingSkill.folderName;
      const synced = applySkill(ctx, matchingSkill.id, false);
      if (synced === "synced") pushSynced(ctx.result, syncedItem("skills", "skill", matchingSkill.id, label, ctx, "Skill 已同步"));
      if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("skills", "skill", matchingSkill.id, label, ctx, "目标 Skill 路径需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
      continue;
    }
    try {
      const migrated = migrateProjectLocalSkill(ctx.database, ctx.config, ctx.dataDir, ctx.project, ctx.sourceToolId, localSkill.folderName, null, null);
      if (migrated.requiresConfirmation || !migrated.skill) {
        pushNeedsChoice(ctx.result, pendingItem("skills", "local", localSkill.folderName, localSkill.skillName ?? localSkill.folderName, ctx, "本地 Skill 迁移到 SkillHub 需要选择", [noneChoice, { action: "link-existing", label: "关联现有 Skill" }, { action: "overwrite-center", label: "覆盖中心 Skill" }]));
        continue;
      }
      const synced = applySkill(ctx, migrated.skill.id, false);
      if (synced === "synced") pushSynced(ctx.result, syncedItem("skills", "local", localSkill.folderName, migrated.skill.skillName ?? migrated.skill.folderName, ctx, "本地 Skill 已迁移并同步"));
      if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("skills", "skill", migrated.skill.id, migrated.skill.skillName ?? migrated.skill.folderName, ctx, "目标 Skill 路径需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
    } catch (error) {
      pushNeedsChoice(ctx.result, pendingItem("skills", "local", localSkill.folderName, localSkill.skillName ?? localSkill.folderName, ctx, errorMessage(error), [noneChoice]));
    }
  }
}

function syncAgents(ctx: SyncContext, snapshot: SyncSnapshot): void {
  if (!isAgentHubToolId(ctx.targetToolId)) return;
  const sourceTargets = snapshot.agentTargets.filter((target) => target.toolId === ctx.sourceToolId && target.binding && !snapshot.pluginOwned.agents.has(componentKey(ctx.sourceToolId, target.agent.id)));
  for (const source of sourceTargets) {
    const label = source.agent.name || source.agent.slug;
    if (source.status === "drifted") {
      pushNeedsChoice(ctx.result, pendingItem("agents", "agent", source.agent.id, label, ctx, "来源 Agent 已 drifted，需要选择是否使用中心 AgentHub 内容", [noneChoice, { action: "use-hub-truth", label: "使用中心内容" }]));
      continue;
    }
    if (source.status !== "current" && source.status !== "outdated") continue;
    const synced = applyAgent(ctx, source.agent.id, false);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("agents", "agent", source.agent.id, label, ctx, "Agent 已同步"));
    if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("agents", "agent", source.agent.id, label, ctx, "目标 Agent 文件需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
  }

  for (const localAgent of snapshot.localAgents.filter((agent) => agent.toolId === ctx.sourceToolId && agent.type === "unmanaged" && agent.migratable)) {
    const synced = migrateAndApplyLocalAgent(ctx, localAgent, null);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("agents", "local", localAgent.outputPath, localAgent.name ?? localAgent.slug, ctx, "本地 Agent 已迁移并同步"));
    if (synced === "pending") pushNeedsChoice(ctx.result, pendingItem("agents", "local", localAgent.outputPath, localAgent.name ?? localAgent.slug, ctx, "本地 Agent 迁移到 AgentHub 需要选择", [noneChoice, { action: "overwrite-center", label: "覆盖中心 Agent" }]));
  }
}
function syncMcp(ctx: SyncContext, snapshot: SyncSnapshot): void {
  if (!isMcpHubTargetToolId(ctx.targetToolId)) return;
  const target = snapshot.mcpTargets.find((target) => target.toolId === ctx.targetToolId);
  if (!target?.enabled || !target.supported) return;
  for (const binding of snapshot.mcpBindings.filter((binding) => binding.toolId === ctx.sourceToolId && !snapshot.pluginOwned.mcp.has(componentKey(ctx.sourceToolId, binding.serverId)))) {
    const server = ctx.database.getMcpHubServer(binding.serverId);
    const label = server?.name ?? binding.serverId;
    if (ctx.database.getProjectMcpBinding(ctx.project.id, ctx.project.rootPath, ctx.targetToolId, binding.serverId)) continue;
    const synced = applyMcp(ctx, binding.serverId, false);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("mcp", "server", binding.serverId, label, ctx, "MCP 已同步"));
    if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("mcp", "server", binding.serverId, label, ctx, "目标 MCP entry 需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
  }

  for (const entry of snapshot.localMcpEntries.filter((entry) => entry.toolId === ctx.sourceToolId && entry.status === "unmanaged" && !snapshot.pluginOwned.mcp.has(componentKey(ctx.sourceToolId, entry.serverId)))) {
    const migrated = migrateProjectLocalMcp(ctx.database, ctx.project, entry.serverId, null, ctx.config);
    if (migrated.requiresConfirmation || migrated.action === "needs-confirmation" || !migrated.server) {
      pushNeedsChoice(ctx.result, pendingItem("mcp", "local", entry.serverId, entry.server?.name ?? entry.serverId, ctx, migrated.message ?? "本地 MCP 迁移到 McpHub 需要选择", [noneChoice, { action: "link-existing", label: "关联现有 MCP" }, { action: "overwrite-center", label: "覆盖中心 MCP" }]));
      continue;
    }
    const synced = applyMcp(ctx, migrated.server.serverId, false);
    if (synced === "synced") pushSynced(ctx.result, syncedItem("mcp", "local", entry.serverId, migrated.server.name ?? migrated.server.serverId, ctx, "本地 MCP 已迁移并同步"));
    if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("mcp", "server", migrated.server.serverId, migrated.server.name ?? migrated.server.serverId, ctx, "目标 MCP entry 需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
  }
}

function syncHooks(ctx: SyncContext, snapshot: SyncSnapshot): void {
  if (!isHookHubSupportedToolId(ctx.targetToolId)) return;
  const target = snapshot.hookTools.find((tool) => tool.toolId === ctx.targetToolId);
  const source = snapshot.hookTools.find((tool) => tool.toolId === ctx.sourceToolId);
  if (!target?.supported || !source || !isHookHubSupportedToolId(source.toolId)) return;
  if (source.binding && source.suite && !snapshot.pluginOwned.hooks.has(componentKey(source.toolId, source.suite.suiteId))) {
    const label = source.suite.name;
    if (source.status === "drifted") {
      pushNeedsChoice(ctx.result, pendingItem("hooks", "suite", source.suite.suiteId, label, ctx, "来源 Hooks 已 drifted，需要选择是否使用中心 HookHub suite", [noneChoice, { action: "use-hub-truth", label: "使用中心内容" }]));
      return;
    }
    if (source.status === "current" || source.status === "outdated") {
      const synced = applyHook(ctx, source.suite.suiteId, false);
      if (synced === "synced") pushSynced(ctx.result, syncedItem("hooks", "suite", source.suite.suiteId, label, ctx, "Hooks 已同步"));
      if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("hooks", "suite", source.suite.suiteId, label, ctx, "目标 Hooks 需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
    }
    return;
  }

  if (source.status === "unmanaged" && source.hooks) {
    try {
      const shared = shareProjectHooksToHookHub(ctx.database, ctx.project, source.toolId, { name: defaultHookSuiteName(ctx.project, source.toolId) });
      const synced = applyHook(ctx, shared.suite.suiteId, false);
      if (synced === "synced") pushSynced(ctx.result, syncedItem("hooks", "local", source.toolId, shared.suite.name, ctx, "本地 Hooks 已保存到 HookHub 并同步"));
      if (synced === "pending" && ctx.overwrite) pushNeedsChoice(ctx.result, pendingItem("hooks", "suite", shared.suite.suiteId, shared.suite.name, ctx, "目标 Hooks 需要选择覆盖方式", [noneChoice, { action: "overwrite-target", label: "覆盖目标" }]));
    } catch {
      pushNeedsChoice(ctx.result, pendingItem("hooks", "local", source.toolId, `${source.toolId} hooks`, ctx, "本地 Hooks 保存到 HookHub 需要选择", [noneChoice, { action: "save-source-as-suite", label: "另存为新 suite" }]));
    }
  }
}

function resolvePlugin(ctx: SyncContext, item: OneClickSyncItem, action: OneClickSyncResolutionAction): void {
  if (action !== "overwrite-target" || !isToolId(ctx.targetToolId)) return;
  const existing = ctx.database.getProjectPluginBinding(ctx.project.id, ctx.project.rootPath, ctx.targetToolId, item.resourceId);
  const result = existing
    ? syncProjectPluginBinding(ctx.database, ctx.project, existing.id, ctx.dataDir, { conflictMode: "overwrite", config: ctx.config })
    : installProjectPlugin(ctx.database, ctx.project, item.resourceId, ctx.targetToolId, ctx.dataDir, { conflictMode: "overwrite", config: ctx.config });
  if (result.binding && !result.requiresConfirmation && !result.blocked) pushSynced(ctx.result, { ...item, message: "Plugin 已同步" });
}

function resolveSkill(ctx: SyncContext, item: OneClickSyncItem, action: OneClickSyncResolutionAction): void {
  if (kindOf(item) === "local") {
    const mode = action === "link-existing" ? "link-existing" : action === "overwrite-center" ? "overwrite-skillhub" : null;
    if (!mode) return;
    const migrated = migrateProjectLocalSkill(ctx.database, ctx.config, ctx.dataDir, ctx.project, ctx.sourceToolId, item.resourceId, mode, null);
    if (migrated.skill && applySkill(ctx, migrated.skill.id, true) === "synced") pushSynced(ctx.result, { ...item, resourceId: migrated.skill.id, message: "本地 Skill 已迁移并同步" });
    return;
  }
  if ((action === "overwrite-target" || action === "use-hub-truth") && applySkill(ctx, item.resourceId, true) === "synced") pushSynced(ctx.result, { ...item, message: "Skill 已同步" });
}

function resolveAgent(ctx: SyncContext, item: OneClickSyncItem, action: OneClickSyncResolutionAction): void {
  if (!isAgentHubToolId(ctx.targetToolId)) return;
  if (kindOf(item) === "local") {
    const local = listProjectLocalAgentState(ctx.database, ctx.project, ctx.config).localAgents.find((agent) => normalizeFsPath(agent.outputPath) === normalizeFsPath(item.resourceId));
    if (!local) throw new Error("本地 Agent 已不存在");
    if (migrateAndApplyLocalAgent(ctx, local, action === "overwrite-center" ? "overwrite" : null) === "synced") pushSynced(ctx.result, { ...item, message: "本地 Agent 已迁移并同步" });
    return;
  }
  if ((action === "overwrite-target" || action === "use-hub-truth") && applyAgent(ctx, item.resourceId, action === "overwrite-target") === "synced") pushSynced(ctx.result, { ...item, message: "Agent 已同步" });
}
function resolveMcp(ctx: SyncContext, item: OneClickSyncItem, action: OneClickSyncResolutionAction): void {
  if (!isMcpHubTargetToolId(ctx.targetToolId)) return;
  if (kindOf(item) === "local") {
    const mode = action === "overwrite-center" ? "overwrite-mcphub" : action === "link-existing" ? "link-existing" : null;
    if (!mode) return;
    const migrated = migrateProjectLocalMcp(ctx.database, ctx.project, item.resourceId, mode, ctx.config);
    if (migrated.server && applyMcp(ctx, migrated.server.serverId, true) === "synced") pushSynced(ctx.result, { ...item, message: "本地 MCP 已迁移并同步" });
    return;
  }
  if (action === "overwrite-target" && applyMcp(ctx, item.resourceId, true) === "synced") pushSynced(ctx.result, { ...item, message: "MCP 已同步" });
}

function resolveHook(ctx: SyncContext, item: OneClickSyncItem, action: OneClickSyncResolutionAction): void {
  if (!isHookHubSupportedToolId(ctx.targetToolId)) return;
  if (kindOf(item) === "local") {
    if (!isHookHubSupportedToolId(ctx.sourceToolId) || action !== "save-source-as-suite") return;
    const shared = shareProjectHooksToHookHub(ctx.database, ctx.project, ctx.sourceToolId, { name: `${defaultHookSuiteName(ctx.project, ctx.sourceToolId)} ${Date.now()}` });
    if (applyHook(ctx, shared.suite.suiteId, true) === "synced") pushSynced(ctx.result, { ...item, resourceId: shared.suite.suiteId, resourceLabel: shared.suite.name, message: "本地 Hooks 已保存到 HookHub 并同步" });
    return;
  }
  if ((action === "overwrite-target" || action === "use-hub-truth") && applyHook(ctx, item.resourceId, true) === "synced") pushSynced(ctx.result, { ...item, message: "Hooks 已同步" });
}

function applyExistingPluginBinding(ctx: SyncContext, bindingId: string, _label: string, overwrite: boolean): "synced" | "pending" | "skipped" {
  try {
    const result = syncProjectPluginBinding(ctx.database, ctx.project, bindingId, ctx.dataDir, { conflictMode: overwrite ? null : "skip", config: ctx.config });
    if (result.requiresConfirmation) return overwrite ? "pending" : "skipped";
    if (result.blocked || !result.binding) return "skipped";
    pushSynced(ctx.result, syncedItem("plugins", "plugin", result.binding.pluginId, result.binding.plugin?.displayName ?? result.binding.pluginId, ctx, "Plugin 已同步"));
    return "synced";
  } catch {
    return overwrite ? "pending" : "skipped";
  }
}

function applyPlugin(ctx: SyncContext, pluginId: string, overwrite: boolean): "synced" | "pending" | "skipped" {
  if (!isToolId(ctx.targetToolId)) return "skipped";
  try {
    const result = installProjectPlugin(ctx.database, ctx.project, pluginId, ctx.targetToolId, ctx.dataDir, { conflictMode: overwrite ? null : "skip", config: ctx.config });
    if (result.requiresConfirmation) return overwrite ? "pending" : "skipped";
    if (result.blocked || !result.binding) return "skipped";
    return "synced";
  } catch {
    return overwrite ? "pending" : "skipped";
  }
}

function applySkill(ctx: SyncContext, skillId: string, replaceConflicts: boolean): "synced" | "pending" | "skipped" {
  const state = listProjectSkillTargetsState(ctx.database, ctx.project, ctx.config);
  if (state.skillTargets.some((target) => target.skillId === skillId && target.toolId === ctx.targetToolId)) return "skipped";
  const currentToolIds = uniqueStrings(state.skillTargets.filter((target) => target.skillId === skillId).map((target) => target.toolId));
  const result = setProjectSkillTargets(ctx.database, ctx.project, skillId, [...currentToolIds, ctx.targetToolId], { replaceConflicts }, ctx.config);
  if (result.requiresConfirmation || result.conflicts.length > 0) return replaceConflicts ? "skipped" : "pending";
  return result.targets.some((target) => target.skillId === skillId && target.toolId === ctx.targetToolId) ? "synced" : "skipped";
}

function applyAgent(ctx: SyncContext, agentId: string, overwrite: boolean): "synced" | "pending" | "skipped" {
  if (!isAgentHubToolId(ctx.targetToolId)) return "skipped";
  const state = listProjectAgentState(ctx.database, ctx.dataDir, ctx.project, "", ctx.config);
  const targetState = state.targets.find((target) => target.agent.id === agentId && target.toolId === ctx.targetToolId);
  if (targetState?.status === "current") return "skipped";
  if (targetState?.binding && targetState.binding.agentId !== agentId && !overwrite) return "pending";
  if ((targetState?.status === "unmanaged" || targetState?.status === "drifted") && !overwrite) return "pending";
  const result = applyProjectAgentTarget(ctx.database, ctx.dataDir, ctx.project, agentId, ctx.targetToolId, { conflictMode: overwrite ? "overwrite" : null, config: ctx.config });
  if (result.requiresConfirmation && overwrite && result.preview.action === "replace-managed") {
    const replaced = applyProjectAgentTarget(ctx.database, ctx.dataDir, ctx.project, agentId, ctx.targetToolId, { conflictMode: "replace-managed", config: ctx.config });
    return replaced.binding ? "synced" : "skipped";
  }
  if (result.requiresConfirmation) return overwrite ? "skipped" : "pending";
  return result.binding ? "synced" : "skipped";
}

function migrateAndApplyLocalAgent(ctx: SyncContext, localAgent: ProjectLocalAgent, conflictAction: "overwrite" | null): "synced" | "pending" | "skipped" {
  if (!isAgentHubToolId(ctx.sourceToolId)) return "skipped";
  const target = { type: "existing-source" as const, sourceId: "project-local-agents" };
  const first = migrateProjectLocalAgent(ctx.database, ctx.dataDir, ctx.project, ctx.sourceToolId, localAgent.outputPath, target);
  if (first.requiresConfirmation || !first.agent) {
    if (conflictAction !== "overwrite" || first.conflicts.length === 0) return "pending";
    const conflict = first.conflicts[0];
    if (!conflict) return "pending";
    const second = migrateProjectLocalAgent(ctx.database, ctx.dataDir, ctx.project, ctx.sourceToolId, localAgent.outputPath, target, { conflictResolution: { slug: conflict.slug, action: "overwrite" } });
    return second.agent ? applyAgent(ctx, second.agent.id, false) : "pending";
  }
  return applyAgent(ctx, first.agent.id, false);
}

function applyMcp(ctx: SyncContext, serverId: string, overwrite: boolean): "synced" | "pending" | "skipped" {
  if (!isMcpHubTargetToolId(ctx.targetToolId)) return "skipped";
  try {
    applyProjectMcpServer(ctx.database, ctx.project, ctx.targetToolId, serverId, ctx.config, { replaceTarget: overwrite });
    return "synced";
  } catch {
    return overwrite ? "skipped" : "pending";
  }
}

function applyHook(ctx: SyncContext, suiteId: string, overwrite: boolean): "synced" | "pending" | "skipped" {
  if (!isHookHubSupportedToolId(ctx.targetToolId)) return "skipped";
  const state = listProjectHookState(ctx.database, ctx.project, "", ctx.config);
  const target = state.tools.find((tool) => tool.toolId === ctx.targetToolId);
  if (!target?.supported) return "skipped";
  if (target.binding?.suiteId === suiteId && target.status === "current") return "skipped";
  if (target.binding && target.binding.suiteId !== suiteId && !overwrite) return "pending";
  if ((target.status === "unmanaged" || target.status === "drifted") && !overwrite) return "pending";
  try {
    applyHookHubSuiteToProject(ctx.database, ctx.project, ctx.targetToolId, suiteId, { mode: overwrite ? "overwrite" : null, config: ctx.config });
    return "synced";
  } catch {
    return overwrite ? "skipped" : "pending";
  }
}
function createSnapshot(database: AppDatabase, dataDir: string, project: Project, config: AppConfig): SyncSnapshot {
  const pluginBindings = database.listProjectPluginBindings(project.id).filter((binding) => normalizeFsPath(binding.targetRootPath) === normalizeFsPath(project.rootPath));
  const skillState = listProjectSkillTargetsState(database, project, config);
  const localSkillState = listProjectLocalSkillsState(database, project, config);
  const agentState = listProjectAgentState(database, dataDir, project, "", config);
  const localAgentState = listProjectLocalAgentState(database, project, config);
  const mcpState = listProjectMcpState(database, project, config);
  const hookState = listProjectHookState(database, project, "", config);
  return {
    tools: listProjectToolTargets(database, project, config),
    pluginBindings,
    skillTargets: skillState.skillTargets,
    localSkills: localSkillState.skills,
    agentTargets: agentState.targets,
    localAgents: localAgentState.localAgents,
    mcpTargets: mcpState.targets,
    mcpBindings: mcpState.bindings,
    localMcpEntries: mcpState.localEntries,
    hookTools: hookState.tools,
    pluginOwned: pluginOwnedComponents(pluginBindings)
  };
}

function featureAvailable(snapshot: SyncSnapshot, feature: OneClickSyncFeature, sourceToolId: ProjectConfigTargetId, targetToolId: ProjectConfigTargetId): boolean {
  if (sourceToolId === targetToolId) return false;
  if (feature === "plugins") {
    if (!isToolId(sourceToolId) || !isToolId(targetToolId)) return false;
    return snapshot.pluginBindings.some((binding) => binding.toolId === sourceToolId && binding.plugin && pluginSupportsTool(binding.plugin.harnessSupport, targetToolId));
  }
  if (feature === "skills") {
    const target = snapshot.tools.find((tool) => tool.toolId === targetToolId);
    if (!target?.enabled || !target.supported || !target.skillDirectory) return false;
    return snapshot.skillTargets.some((target) => target.toolId === sourceToolId && !snapshot.pluginOwned.skills.has(componentKey(sourceToolId, target.skillId))) || snapshot.localSkills.some((skill) => skill.toolId === sourceToolId && skill.type === "local" && skill.migratable);
  }
  if (feature === "agents") {
    if (!isAgentHubToolId(targetToolId)) return false;
    const target = snapshot.agentTargets.find((item) => item.toolId === targetToolId);
    if (target?.status === "unsupported") return false;
    return snapshot.agentTargets.some((target) => target.toolId === sourceToolId && target.binding && !snapshot.pluginOwned.agents.has(componentKey(sourceToolId, target.agent.id))) || snapshot.localAgents.some((agent) => agent.toolId === sourceToolId && agent.type === "unmanaged" && agent.migratable);
  }
  if (feature === "mcp") {
    if (!isMcpHubTargetToolId(targetToolId)) return false;
    const target = snapshot.mcpTargets.find((item) => item.toolId === targetToolId);
    if (!target?.enabled || !target.supported) return false;
    return snapshot.mcpBindings.some((binding) => binding.toolId === sourceToolId && !snapshot.pluginOwned.mcp.has(componentKey(sourceToolId, binding.serverId))) || snapshot.localMcpEntries.some((entry) => entry.toolId === sourceToolId && entry.status === "unmanaged");
  }
  if (!isHookHubSupportedToolId(sourceToolId) || !isHookHubSupportedToolId(targetToolId)) return false;
  const target = snapshot.hookTools.find((tool) => tool.toolId === targetToolId);
  const source = snapshot.hookTools.find((tool) => tool.toolId === sourceToolId);
  if (!target?.supported || !source?.supported) return false;
  if (source.binding?.suiteId && source.suite && hookSuitePayloadForTool(source.suite.payloads, targetToolId) !== null && !snapshot.pluginOwned.hooks.has(componentKey(sourceToolId, source.suite.suiteId))) return true;
  return source.status === "unmanaged" && Boolean(source.hooks);
}

function validateTools(database: AppDatabase, project: Project, sourceToolId: ProjectConfigTargetId, targetToolId: ProjectConfigTargetId, config: AppConfig): void {
  if (sourceToolId === targetToolId) throw new Error("来源工具和目标工具不能相同");
  const enabled = new Set(listProjectToolTargets(database, project, config).filter((target) => target.enabled).map((target) => target.toolId));
  if (!enabled.has(sourceToolId) || !enabled.has(targetToolId)) throw new Error("只支持当前 Project Group 已启用的工具");
}

function pluginOwnedComponents(bindings: ProjectPluginBinding[]): PluginOwnedComponents {
  const owned: PluginOwnedComponents = { skills: new Set(), agents: new Set(), mcp: new Set(), hooks: new Set() };
  for (const binding of bindings) {
    for (const component of binding.componentOwnership) {
      if (component.ownerState !== "managed") continue;
      if (component.type === "skill") owned.skills.add(componentKey(component.toolId, component.componentId));
      if (component.type === "agent") owned.agents.add(componentKey(component.toolId, component.componentId));
      if (component.type === "mcp") owned.mcp.add(componentKey(component.toolId, component.componentId));
      if (component.type === "hook") owned.hooks.add(componentKey(component.toolId, component.componentId));
    }
  }
  return owned;
}

function snapshotPluginOutdated(binding: ProjectPluginBinding): boolean {
  return Boolean(binding.plugin && binding.plugin.updatedAt > binding.updatedAt);
}

function pluginSupportsTool(support: Partial<Record<ProjectConfigTargetId, string>>, toolId: ToolId): boolean {
  return support[toolId] === "native" || support[toolId] === "component-only";
}

function enabledTools(snapshot: SyncSnapshot): ProjectToolTarget[] {
  return snapshot.tools.filter((target) => target.enabled);
}

function emptyResult(project: Project): ProjectOneClickSyncResult {
  return { projectId: project.id, targetRootPath: project.rootPath, synced: [], needsChoice: [] };
}

function syncedItem(feature: OneClickSyncFeature, kind: string, resourceId: string, resourceLabel: string, ctx: SyncContext, message: string): OneClickSyncItem {
  return baseItem(feature, kind, resourceId, resourceLabel, ctx, message);
}

function pendingItem(
  feature: OneClickSyncFeature,
  kind: string,
  resourceId: string,
  resourceLabel: string,
  ctx: SyncContext,
  message: string,
  choices: NonNullable<OneClickSyncItem["choices"]>
): OneClickSyncItem {
  return { ...baseItem(feature, kind, resourceId, resourceLabel, ctx, message), choices };
}

function baseItem(feature: OneClickSyncFeature, kind: string, resourceId: string, resourceLabel: string, ctx: SyncContext, message: string): OneClickSyncItem {
  return { id: `${feature}:${kind}:${encodeURIComponent(resourceId)}`, feature, resourceId, resourceLabel, sourceToolId: ctx.sourceToolId, targetToolId: ctx.targetToolId, message };
}

function pushSynced(result: ProjectOneClickSyncResult, item: OneClickSyncItem): void {
  if (!result.synced.some((existing) => existing.id === item.id)) result.synced.push(withoutChoices(item));
}

function pushNeedsChoice(result: ProjectOneClickSyncResult, item: OneClickSyncItem): void {
  if (!result.needsChoice.some((existing) => existing.id === item.id)) result.needsChoice.push(item);
}

function withoutChoices(item: OneClickSyncItem): OneClickSyncItem {
  const { choices: _choices, ...rest } = item;
  return rest;
}

function kindOf(item: OneClickSyncItem): string {
  return item.id.split(":")[1] ?? "";
}

function componentKey(toolId: ProjectConfigTargetId, resourceId: string): string {
  return `${toolId}:${resourceId}`;
}

function uniqueStrings<T extends string>(values: T[]): T[] {
  return [...new Set(values)];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "需要选择处理方式";
}

function defaultHookSuiteName(project: Project, toolId: HookHubSupportedToolId): string {
  return `${path.basename(project.rootPath) || project.id} ${toolId} hooks`;
}