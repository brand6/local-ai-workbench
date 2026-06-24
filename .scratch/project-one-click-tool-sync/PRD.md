Status: ready-for-agent

# PRD: Project Group 一键工具同步

## Problem Statement

用户在同一个 Project Group 中启用多个 AI 工具时，经常需要把已经在来源工具上配置好的能力同步到另一个工具。例如已经在 Claude 项目配置里启用了 Plugin、Skill、Agent、MCP 或 Hooks，之后又启用 Codex、Qwen、ZCode、WorkBuddy、Trae Solo 等 Project Config Target，希望把已有能力增量投射到目标工具，而不是分别打开 PluginHub、SkillHub、AgentHub、McpHub、HookHub 逐项处理。

现有 Hub 已经有中心库、项目侧 Binding、本地 unmanaged 资源迁移、状态检测、冲突保护和备份边界。一键同步不能绕过这些边界，也不能把项目本地文件直接复制到目标工具。否则会破坏 Center Library、Binding、Managed File、Plugin ownership、Drift 和 Conflict 的语义。

用户想要的是一个低噪声的项目配置入口：选择一个来源工具和一个目标工具，勾选要同步的功能，安全项自动执行，有问题的项集中显示并让用户决定。未处理就等于不同步，不需要持久化任务历史。

## Solution

在当前 Project Group 的 `项目配置` 横条上新增 `一键同步` 按钮。点击后打开独立弹窗或面板，用户选择 `来源工具`、`目标工具`、功能勾选项和 `是否覆盖`。来源工具和目标工具都来自当前 Project Group 已启用的 Project Config Target，不能相同；Project Config Target 包含非会话型目标，不只包含 Session Tool。

功能项固定为 `Plugins`、`Skills`、`Agents`、`MCP`、`Hooks`，顺序同时也是执行优先级。来源工具没有对应内容或目标工具不支持对应功能时，该功能项置灰不可选，不显示原因。所有可选功能默认勾选。`是否覆盖` 默认不勾选。

点击 `开始同步` 后，后端统一编排这次同步。开始前只刷新当前 `targetRootPath` 下的项目侧状态，生成一次执行快照；不触发全局 Hub discovery、GitHub source 更新、CliHub discovery 或 Center Library 在线刷新。执行顺序为 `Plugins -> Skills -> Agents -> MCP -> Hooks`。

同步只做增量，不会因为来源工具缺少某项而删除目标工具已有内容。目标工具已经存在同一个 Hub resource Binding 时，不重复写入，只按现有状态决定跳过、同步或需要用户选择。目标工具已有不同内容时，未勾选 `是否覆盖` 则不处理；勾选后进入结果界面的 `需要选择`。

本地 unmanaged 内容必须先进入对应 Hub，再由 Hub apply 到目标工具。无冲突的本地导入复用各 Hub 现有默认迁移逻辑并自动执行；有命名、路径、解析或 ownership 冲突时进入 `需要选择`。Plugin-owned 的 skill、agent、MCP 或 hook 不在组件阶段重复迁移或同步，只跟随完整 Plugin binding。

结果界面不做执行前 Preview。安全项立即执行；有问题的项集中显示在结果界面的 `需要选择` 区。结果界面只显示 `已同步 N 项` 和 `需要选择 N 项`。不支持、未勾选、默认不覆盖而跳过、来源无可同步内容、用户选择不处理的项，不进入结果区；如果没有已同步项且没有需要选择项，显示 `没有需要同步的内容`。结果界面不持久化，关闭后重新运行会重新扫描。

`需要选择` 行默认是 `不处理`，不自动执行。用户在单行选择处理方式后立即执行该行，不提供统一的 `处理待处理项` 按钮，也不提供批量应用同一种选择。处理时后端必须重新校验当前状态，若文件、Binding、fingerprint 或 ownership 已变化，返回需要重新同步。

## User Stories

1. As a local AI tool user, I want a `一键同步` entry in the current Project Group `项目配置` bar, so that I can sync existing project-side capabilities without opening every Hub panel.
2. As a local AI tool user, I want to choose one source tool and one target tool, so that the sync direction is explicit.
3. As a local AI tool user, I want both tool pickers limited to enabled Project Config Targets in the current Project Group, so that sync stays inside the active targetRootPath.
4. As a local AI tool user, I want non-session Project Config Targets included, so that ZCode, WorkBuddy, Trae Solo, and similar project-only targets can participate where supported.
5. As a local AI tool user, I want the source and target tools to be different, so that one-click sync is not a no-op for the same target.
6. As a local AI tool user, I want feature checkboxes for Plugins, Skills, Agents, MCP, and Hooks, so that I can choose which capability families to sync.
7. As a local AI tool user, I want feature checkboxes ordered as Plugins, Skills, Agents, MCP, and Hooks, so that complete Plugin ownership is handled before component resources.
8. As a local AI tool user, I want unavailable feature checkboxes disabled without verbose reasons, so that the dialog stays low-noise.
9. As a local AI tool user, I want all available feature checkboxes selected by default, so that the action still feels like one-click sync.
10. As a local AI tool user, I want `是否覆盖` off by default, so that target tool content is protected unless I opt in.
11. As a local AI tool user, I want one-click sync to be incremental only, so that existing target content is not deleted because it is absent from the source tool.
12. As a local AI tool user, I want safe items to sync immediately after I click start, so that I do not have to confirm a long Preview.
13. As a local AI tool user, I want local unmanaged content to enter the corresponding Hub before it reaches the target tool, so that Center Library and Binding ownership remain consistent.
14. As a local AI tool user, I want unmanaged imports without conflicts to happen automatically, so that obvious local-to-Hub migration does not require extra confirmation.
15. As a local AI tool user, I want unmanaged imports with conflicts to require a row-level choice, so that same-name or same-path center resources are not overwritten silently.
16. As a local AI tool user, I want complete Plugin bindings synced as complete plugins, so that plugin-private files and ownership are preserved.
17. As a local AI tool user, I want Plugin-owned components skipped by component sync, so that plugin-owned Skills, Agents, MCP, and Hooks are not duplicated into component Hubs.
18. As a local AI tool user, I want targets that do not support complete Plugin install to skip Plugin sync, so that plugin packages are not incorrectly split into partial components.
19. As a local AI tool user, I want existing target bindings for the same resource to be detected, so that one-click sync does not write duplicates.
20. As a local AI tool user, I want outdated target bindings to sync where the Hub says this is safe, so that already-managed resources can roll forward.
21. As a local AI tool user, I want drifted source bindings to require a choice, so that the system does not guess whether the Hub version or local edit is the desired truth.
22. As a local AI tool user, I want source unmanaged Skills to migrate through SkillHub before applying to the target, so that SkillHub remains the source of reusable skills.
23. As a local AI tool user, I want source unmanaged Agents to migrate through AgentHub before applying to the target, so that native conversion and target paths stay adapter-owned.
24. As a local AI tool user, I want source unmanaged MCP entries to migrate through McpHub before applying to the target, so that normalized server definitions drive target config rendering.
25. As a local AI tool user, I want source unmanaged Hooks to become HookHub suites before applying to the target, so that hooks conversion and ownership are explicit.
26. As a local AI tool user, I want one-click sync to skip unsupported source-to-target conversions, so that invalid partial files are not created.
27. As a local AI tool user, I want target conflicts ignored when `是否覆盖` is off, so that normal sync never overwrites target content.
28. As a local AI tool user, I want target conflicts shown as `需要选择` when `是否覆盖` is on, so that I can decide row by row.
29. As a local AI tool user, I want a result area with only `已同步` and `需要选择`, so that the operation outcome is concise.
30. As a local AI tool user, I want skipped and unsupported items omitted from the result area, so that I am not forced to read low-value noise.
31. As a local AI tool user, I want an empty state of `没有需要同步的内容`, so that I understand nothing changed.
32. As a local AI tool user, I want each `需要选择` item to default to `不处理`, so that doing nothing is equivalent to not syncing that item.
33. As a local AI tool user, I want selecting a resolution on a `需要选择` row to execute immediately, so that I do not need a second batch-confirm button.
34. As a local AI tool user, I do not need bulk conflict handling, so that the UI can stay simple.
35. As a local AI tool user, I do not need one-click sync results persisted, so that the feature does not create a task history surface.
36. As a local AI tool user, I want one-click sync to rescan current Project Group state when started, so that it acts on the current files and bindings.
37. As a local AI tool user, I do not want one-click sync to refresh global Hub sources, so that a local project action does not unexpectedly pull external updates.
38. As a developer of the manager, I want one backend orchestration API for this flow, so that Hub rules, ownership, and snapshot semantics do not leak into frontend sequencing.
39. As a developer of the manager, I want pending row resolution to revalidate current state before writeback, so that stale UI cannot overwrite changed files.
40. As a developer of the manager, I want tests across Plugin, Skill, Agent, MCP, Hook, conflict, drift, and UI result seams, so that the feature is verified through user-visible behavior.

## Implementation Decisions

- The feature is scoped to one current Project Group `targetRootPath`.
- The entry lives in the Project Group `项目配置` bar, not inside any single Hub and not in a top-level Hub page.
- The dialog or panel owns both configuration and result display.
- Tool choices are enabled Project Config Targets for the current Project Group.
- The source and target tool cannot be the same.
- The supported feature families are `Plugins`, `Skills`, `Agents`, `MCP`, and `Hooks`; `规则` is a separate feature and is not part of one-click sync.
- Feature availability is computed from source content plus target adapter support; unavailable features are disabled without explanatory copy.
- All available features are checked by default.
- `是否覆盖` is unchecked by default and only affects target-conflict behavior; it never enables deletion of target-only content.
- The backend owns orchestration, snapshot creation, execution ordering, ownership filtering, and result generation.
- Start execution refreshes only current Project Group project-side state. It does not run global Hub discovery, GitHub source refresh, CliHub discovery, or online update checks.
- Execution order is `Plugins -> Skills -> Agents -> MCP -> Hooks`.
- Complete Plugin binding sync is preferred over component sync. Plugin-owned components are excluded from later component phases.
- Local unmanaged resources are always migrated into the matching Hub before target apply.
- Local-to-Hub migration uses each Hub's existing default behavior. The one-click feature does not invent a new source naming policy.
- Unmanaged import with no conflict can be automatic. Import or apply conflicts become `需要选择` only when user decision is actually needed.
- Existing same-resource target bindings are not duplicated.
- Source `current` and `outdated` Hub bindings sync from the Hub Center Library current truth.
- Source `drifted` bindings are not auto-resolved. They become `需要选择` with options such as using Hub truth or first saving/migrating source local content where the owning Hub supports it.
- Target conflicts are not processed when `是否覆盖` is off.
- When `是否覆盖` is on, conflicts become row-level `需要选择`; destructive choices still go through the owning Hub's backup and ownership protections.
- The result object includes synchronized items and needs-choice items. Skipped, unsupported, unselected, and no-source items are intentionally omitted from the visible result.
- `需要选择` rows default to `不处理`. Choosing `不处理` removes the row from actionable work and performs no writeback.
- Row-level resolution executes immediately after the user chooses an action.
- Result state is not persisted. Reopening or rerunning rescans and produces a fresh result.
- Row resolution must re-check current Binding, file, fingerprint, and ownership state before performing writeback.
- Stale resolution attempts should return a visible “state changed; rerun sync” style result instead of forcing the action.
- The UI should use existing side-panel/dialog, segmented controls, checkbox, row, toast, and compact result patterns.
- The final result uses short Chinese labels: `已同步`, `需要选择`, and `没有需要同步的内容`.

## Testing Decisions

- Tests should verify user-visible behavior and service outcomes, not internal iteration order beyond the documented Plugin-first ownership rule.
- API/service tests should cover current Project Group scoping, source/target validation, feature availability, snapshot refresh, and no global discovery side effects.
- Plugin tests should cover complete Plugin binding sync, skipping component-owned resources, unsupported target behavior, and topology conflicts.
- Skill tests should cover Hub binding apply, unmanaged local migration before target apply, same-resource target skip, target conflict with overwrite off, and target conflict with overwrite on.
- Agent tests should cover Hub binding apply, unmanaged local migration, source drifted needs-choice, and adapter unsupported skip.
- MCP tests should cover McpHub binding apply, unmanaged local MCP migration, target server conflict behavior, and non-session Project Config Target participation.
- Hook tests should cover bound suite apply, unmanaged hooks saved to HookHub suite before target apply, unsupported conversion skip, and drifted source needs-choice.
- UI tests should cover the `项目配置` bar button, tool pickers, disabled feature checkboxes without reasons, default checked features, `是否覆盖` default off, start action, `已同步` result, `需要选择` rows, immediate row resolution, and empty state.
- Regression tests should assert that skipped and unsupported items are not displayed as a noisy `未同步` list.
- Tests should assert no rule file behavior is included in one-click sync.

## Out of Scope

- Synchronizing `AGENTS.md` and `CLAUDE.md` rule files.
- Cross-Project or all-Subproject synchronization.
- Reading user-level or global Tool configuration.
- Deleting target-only content that is absent from the source tool.
- Persisting one-click sync task history.
- Global undo or transaction rollback across Hubs.
- Global Hub discovery, GitHub source refresh, CliHub discovery, install, update, or online checks.
- Automatically splitting complete Plugins into component sync when the target does not support complete Plugin install.
- Bulk conflict resolution controls.
- Long diff previews before execution.

## Further Notes

This feature is a cross-Hub orchestration layer over existing Hub ownership contracts. It should reuse each Hub's adapter, migration, apply, sync, disable, backup, drift, and conflict semantics rather than reimplementing file writes in the orchestration layer.

Rule-file hard link management is a separate PRD because it has different scope, UI location, writeback behavior, and tests.

