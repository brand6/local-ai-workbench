Status: ready-for-agent

# Sync complete Plugin bindings between project tools

## Parent

.scratch/project-one-click-tool-sync/PRD.md

## What to build

Implement the `Plugins` feature slice for one-click sync. When the source tool has complete PluginHub bindings in the current Project Group, sync them to the target tool as complete Plugin bindings where the target supports PluginHub install. Do not split Plugins into component resources, and make later component phases able to recognize plugin-owned content as excluded.

## Acceptance criteria

- [ ] `Plugins` is available only when the source tool has complete PluginHub bindings and the target tool supports complete Plugin install.
- [ ] Running with `Plugins` selected installs applicable complete Plugin bindings on the target tool through PluginHub ownership logic.
- [ ] Existing same-plugin target bindings are not duplicated.
- [ ] Plugin topology or target conflicts become `需要选择` only when `是否覆盖` permits a user decision.
- [ ] With `是否覆盖` off, target conflicts do not write and do not appear as visible result noise.
- [ ] Plugin-owned Skills, Agents, MCP, and Hooks are marked so component sync slices skip them.
- [ ] Targets that do not support complete Plugin install do not receive split component installs from this slice.
- [ ] Result UI lists successful plugin syncs under `已同步` and actionable plugin conflicts under `需要选择`.
- [ ] Row-level plugin resolution executes immediately and revalidates current binding and ownership state before writeback.
- [ ] Tests cover successful complete plugin sync, existing target binding skip, unsupported target behavior, conflict with overwrite off, conflict with overwrite on, and plugin-owned component exclusion.

## Blocked by

- .scratch/project-one-click-tool-sync/issues/01-add-one-click-sync-shell-and-api.md

