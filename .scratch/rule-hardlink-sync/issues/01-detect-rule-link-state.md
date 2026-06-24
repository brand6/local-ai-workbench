Status: ready-for-agent

# Detect rule hard link state in the Project Group rule panel

## Parent

.scratch/rule-hardlink-sync/PRD.md

## What to build

Extend Project Group rule status so it can report whether `AGENTS.md` and `CLAUDE.md` are the same hard-linked file, whether `转为 link` can run, and whether the current file state is blocked by different content or missing rules. Surface this in the existing rule panel with a stateful button beside `刷新规则`.

## Acceptance criteria

- [ ] Rule status distinguishes both missing, only `AGENTS.md`, only `CLAUDE.md`, both same content, both different content, and already linked states.
- [ ] Linked state is based on filesystem identity, not content equality.
- [ ] The existing rule panel shows a `转为 link` button beside `刷新规则` when files are not linked.
- [ ] The button shows `解除 link` when `AGENTS.md` and `CLAUDE.md` are already the same hard link.
- [ ] Both-missing state prevents the action from running.
- [ ] Both-present different-content state is identifiable as blocked without showing a decision UI.
- [ ] Existing copy-based rule sync status and actions continue to work.
- [ ] Tests cover status detection and button label rendering for all rule-file states.

## Blocked by

None - can start immediately

