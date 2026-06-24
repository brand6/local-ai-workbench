Status: ready-for-agent

# Convert AGENTS.md and CLAUDE.md to a hard link

## Parent

.scratch/rule-hardlink-sync/PRD.md

## What to build

Implement the `转为 link` action for current Project Group rules. The action should create a hard link only in no-conflict states: one file exists, or both files exist with identical content. It should block both-missing and different-content states with concise feedback and no decision UI.

## Acceptance criteria

- [ ] If only `AGENTS.md` exists, `CLAUDE.md` is created as a hard link to it.
- [ ] If only `CLAUDE.md` exists, `AGENTS.md` is created as a hard link to it.
- [ ] If both files exist with identical content, `AGENTS.md` is kept and `CLAUDE.md` is replaced with a hard link to `AGENTS.md`.
- [ ] If both files exist with different content, the action is blocked and tells the user to manually unify the rules first.
- [ ] If both files are missing, the action is rejected or disabled without creating empty files.
- [ ] The implementation uses hard links and does not silently fall back to symlink or copy.
- [ ] Hard-link creation failures are reported clearly.
- [ ] Rule status refreshes after a successful conversion.
- [ ] Tests verify file identity, preserved content, blocked conflict behavior, both-missing behavior, hard-link failure behavior, and UI feedback.

## Blocked by

- .scratch/rule-hardlink-sync/issues/01-detect-rule-link-state.md

