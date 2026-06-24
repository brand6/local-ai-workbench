Status: ready-for-agent

# Sync Skills and Agents through their Hubs

## Parent

.scratch/project-one-click-tool-sync/PRD.md

## What to build

Implement one-click sync for `Skills` and `Agents`. Source tool Hub bindings should apply the corresponding SkillHub or AgentHub resource to the target tool. Source unmanaged local resources must first migrate through the owning Hub using that Hub's existing default migration logic, then apply to the target. Plugin-owned resources are skipped.

## Acceptance criteria

- [ ] `Skills` is available only when the source tool has syncable SkillHub bindings or unmanaged local skills and the target supports SkillHub project apply.
- [ ] `Agents` is available only when the source tool has syncable AgentHub bindings or unmanaged local agents and the target supports AgentHub conversion/apply.
- [ ] SkillHub and AgentHub bindings sync from Center Library truth, not by direct source-tool file copy.
- [ ] Unmanaged local skills migrate into SkillHub before target apply; no-conflict migrations happen automatically.
- [ ] Unmanaged local agents migrate into AgentHub before target apply; no-conflict migrations happen automatically.
- [ ] Migration conflicts become `需要选择`; default row choice is `不处理`.
- [ ] Source `drifted` bindings become `需要选择` rather than guessing Hub truth versus local edits.
- [ ] Existing same-resource target bindings are not duplicated.
- [ ] Target conflicts are ignored when `是否覆盖` is off and become row-level choices when it is on.
- [ ] Row-level choices revalidate current files, bindings, and fingerprints before writing.
- [ ] Tests cover SkillHub binding sync, AgentHub binding sync, unmanaged skill migration, unmanaged agent migration, plugin-owned skip, drifted source needs-choice, target conflict handling, and immediate row resolution.

## Blocked by

- .scratch/project-one-click-tool-sync/issues/01-add-one-click-sync-shell-and-api.md
- .scratch/project-one-click-tool-sync/issues/02-sync-complete-plugin-bindings.md

