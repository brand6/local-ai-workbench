Status: ready-for-agent

# Polish result UI and cross-Hub regression behavior

## Parent

.scratch/project-one-click-tool-sync/PRD.md

## What to build

Finalize the one-click sync result experience across all implemented feature families. The UI should show only `已同步` and `需要选择`, omit skipped/unsupported/unselected/no-source items, support immediate row-level resolution, and preserve the empty state when nothing happened. Add regression coverage for cross-Hub ordering, Project Group scoping, and no rule-file participation.

## Acceptance criteria

- [ ] Result summary shows `已同步 N 项` and `需要选择 N 项` only.
- [ ] There is no visible `未同步` section or skipped-item detail list.
- [ ] If no item synced and no item needs choice, the UI shows `没有需要同步的内容`.
- [ ] `需要选择` rows default to `不处理`.
- [ ] Choosing a non-default row action executes that row immediately without a separate batch button.
- [ ] No bulk conflict action is shown.
- [ ] Closing the dialog or panel does not persist result history.
- [ ] Rerunning one-click sync creates a fresh snapshot and fresh result.
- [ ] Plugins execute before component features, and plugin-owned components remain excluded.
- [ ] The flow never reads user-level/global Tool config.
- [ ] The flow never includes `AGENTS.md` or `CLAUDE.md` rule sync behavior.
- [ ] UI and service tests cover the complete mixed scenario: Plugin, Skill, Agent, MCP, Hook, conflict row, drifted source row, no noisy skipped list, empty state, and current Project Group-only scope.

## Blocked by

- .scratch/project-one-click-tool-sync/issues/02-sync-complete-plugin-bindings.md
- .scratch/project-one-click-tool-sync/issues/03-sync-skills-and-agents-through-hubs.md
- .scratch/project-one-click-tool-sync/issues/04-sync-mcp-and-hooks-through-hubs.md

