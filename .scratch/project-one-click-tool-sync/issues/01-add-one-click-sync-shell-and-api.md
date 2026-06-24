Status: ready-for-agent

# Add one-click sync shell and backend orchestration API

## Parent

.scratch/project-one-click-tool-sync/PRD.md

## What to build

Add the Project Group-scoped `一键同步` entry on the `项目配置` bar and a backend orchestration API that can validate source/target tools, compute feature availability, refresh only current Project Group project-side state, and return an empty/no-op result without touching any Hub resources yet.

This slice establishes the dialog, validation, result shape, and no-global-discovery contract that later feature slices will plug into.

## Acceptance criteria

- [ ] Current Project Group `项目配置` bar shows a `一键同步` button.
- [ ] Clicking `一键同步` opens a dialog or panel with source tool, target tool, feature checkboxes, `是否覆盖`, and `开始同步`.
- [ ] Source and target tool pickers include enabled Project Config Targets for the current `targetRootPath`, including non-session targets.
- [ ] The same target cannot be selected as both source and target.
- [ ] Feature checkboxes render in order: `Plugins`, `Skills`, `Agents`, `MCP`, `Hooks`.
- [ ] All available feature checkboxes are checked by default; unavailable checkboxes are disabled without reason text.
- [ ] `是否覆盖` is unchecked by default.
- [ ] Starting sync calls a backend orchestration API scoped to the selected project and current `targetRootPath`.
- [ ] The backend refreshes only current Project Group project-side state and does not trigger global Hub discovery or online refresh.
- [ ] A run with no applicable implementation returns an empty result that the UI displays as `没有需要同步的内容`.
- [ ] Tests cover button placement, picker contents, same-tool rejection, checkbox defaults, no-op result rendering, and no global discovery side effects.

## Blocked by

None - can start immediately

