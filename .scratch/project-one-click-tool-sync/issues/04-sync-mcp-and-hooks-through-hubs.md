Status: ready-for-agent

# Sync MCP and Hooks through their Hubs

## Parent

.scratch/project-one-click-tool-sync/PRD.md

## What to build

Implement one-click sync for `MCP` and `Hooks`. Source McpHub bindings and HookHub bindings should apply through the owning Hub to the target tool. Source unmanaged local MCP entries must migrate into McpHub before apply. Source unmanaged hooks must become HookHub suites before apply. Unsupported conversions are skipped silently from the visible result.

## Acceptance criteria

- [ ] `MCP` is available only when the source tool has syncable McpHub bindings or unmanaged local MCP and the target supports McpHub apply.
- [ ] `Hooks` is available only when the source tool has syncable HookHub bindings or unmanaged hooks and the target supports HookHub apply/conversion.
- [ ] McpHub bindings apply to the target from normalized Center Library server definitions.
- [ ] Unmanaged local MCP migrates into McpHub before target apply; no-conflict migrations happen automatically.
- [ ] HookHub bindings apply target-tool payloads using existing HookHub conversion logic.
- [ ] Unmanaged hooks are saved to HookHub before target apply; no-conflict suite creation happens automatically.
- [ ] Plugin-owned MCP and hooks are skipped in component phases.
- [ ] Unsupported source or target conversions do not create partial config and do not appear in visible result noise.
- [ ] Source drifted HookHub or McpHub-managed state becomes `需要选择` where the owning Hub supports a meaningful resolution.
- [ ] Target conflicts follow `是否覆盖`: off means no write, on means row-level choice with Hub backup/ownership protections.
- [ ] Tests cover McpHub binding sync, local MCP migration, HookHub suite sync, unmanaged hooks-to-suite flow, unsupported target skip, plugin-owned skip, target conflicts, and stale row-resolution revalidation.

## Blocked by

- .scratch/project-one-click-tool-sync/issues/01-add-one-click-sync-shell-and-api.md
- .scratch/project-one-click-tool-sync/issues/02-sync-complete-plugin-bindings.md

