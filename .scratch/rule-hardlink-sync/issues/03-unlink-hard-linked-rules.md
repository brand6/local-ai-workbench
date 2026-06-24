Status: ready-for-agent

# Unlink hard-linked rule files

## Parent

.scratch/rule-hardlink-sync/PRD.md

## What to build

Implement the `解除 link` action for current Project Group rules. When `AGENTS.md` and `CLAUDE.md` are the same hard-linked file, keep `AGENTS.md` as the original file and make `CLAUDE.md` an independent file containing the same current content. Refresh the rule panel afterward.

## Acceptance criteria

- [ ] `解除 link` is available only when the two rule files are the same hard link.
- [ ] Running `解除 link` preserves `AGENTS.md`.
- [ ] Running `解除 link` makes `CLAUDE.md` an independent file with the same content.
- [ ] After unlinking, edits to one file no longer affect the other.
- [ ] Rule status refreshes and the button changes back to `转为 link`.
- [ ] The action reports failures clearly and does not leave a missing or empty `CLAUDE.md`.
- [ ] Existing copy-based rule sync still works after unlinking.
- [ ] Tests cover file identity before and after unlink, content preservation, button label refresh, and failure handling.

## Blocked by

- .scratch/rule-hardlink-sync/issues/01-detect-rule-link-state.md
- .scratch/rule-hardlink-sync/issues/02-convert-rules-to-hard-link.md

