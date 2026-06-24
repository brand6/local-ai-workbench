Status: ready-for-agent

# PRD: 规则文件 Link 方式

## Problem Statement

当前项目规则同步只处理 `AGENTS.md` 和 `CLAUDE.md` 两个规则文件之间的复制式同步。用户希望在某些项目中不再维护两份可能分叉的规则内容，而是把两个规则文件变成同一个底层文件：编辑 `AGENTS.md` 本质上也是编辑 `CLAUDE.md`，反之亦然。

这个需求和跨工具一键同步是两件事。规则文件只有 `AGENTS.md` 和 `CLAUDE.md` 两份，不需要按照不同 AI Tool 做来源工具和目标工具选择。它应增强现有 Project Group 级规则面板，而不是进入一键同步弹窗。

Link 方式不能在两份规则内容不一致时猜测以哪份为准，也不能静默合并。若两个文件都存在且内容不同，系统应直接拦截，提示用户先手动统一内容。无冲突时才允许把两份规则文件转为 hard link。

## Solution

在现有 Project Group 规则面板的 `刷新规则` 旁新增一个规则 link 按钮。当前 `AGENTS.md` 和 `CLAUDE.md` 不是同一个 hard link 时，按钮显示 `转为 link`；当前二者已经是同一个 hard link 时，按钮显示 `解除 link`。

`转为 link` 使用 hard link，不使用 directory junction，也不静默降级到 symlink。规则文件位于同一 Project Group 目录下，hard link 更符合“两个路径指向同一底层文件”的语义，也能避免 Windows symlink 权限问题。创建 hard link 失败时返回明确失败信息，不假装成功。

`转为 link` 的无冲突规则：

- 只有 `AGENTS.md` 存在：保留 `AGENTS.md`，创建 `CLAUDE.md` hard link。
- 只有 `CLAUDE.md` 存在：保留 `CLAUDE.md`，创建 `AGENTS.md` hard link。
- 两个文件都存在且内容相同：保留 `AGENTS.md`，替换 `CLAUDE.md` 为指向 `AGENTS.md` 的 hard link。
- 两个文件都不存在：不可执行。
- 两个文件都存在、不是同一个 hard link、且内容不同：直接拦截，不进入决策界面，提示先手动统一两份内容。
- 两个文件已经是同一个 hard link：按钮应显示 `解除 link`，不再执行转为 link。

`解除 link` 时保留 `AGENTS.md` 作为原文件，把 `CLAUDE.md` 拆成独立文件。解除后两个文件内容相同，但后续编辑不再互相影响。解除 link 需要避免损坏文件，必要时复用现有规则同步的备份或受控替换保护。

该功能仍然作用于当前 Project Group `targetRootPath`。它不读取用户级规则，不同步其他 Project Group，不参与一键同步，不处理除 `AGENTS.md` 和 `CLAUDE.md` 之外的规则文件。

## User Stories

1. As a local AI tool user, I want a `转为 link` button beside `刷新规则`, so that I can make `AGENTS.md` and `CLAUDE.md` share one underlying file.
2. As a local AI tool user, I want the button to become `解除 link` when the two rule paths are already linked, so that the current state is obvious.
3. As a local AI tool user, I want link management scoped to the current Project Group, so that root and subproject rules do not affect each other.
4. As a local AI tool user, I want hard links used for rule link mode, so that editing either path changes the same file without Windows symlink setup.
5. As a local AI tool user, I want no symlink fallback without explicit handling, so that the app does not create a different kind of link than expected.
6. As a local AI tool user, I want `转为 link` to work when only `AGENTS.md` exists, so that Claude can use the same rules.
7. As a local AI tool user, I want `转为 link` to work when only `CLAUDE.md` exists, so that AGENTS-compatible tools can use the same rules.
8. As a local AI tool user, I want `转为 link` to work when both files exist with identical content, so that duplicate rule files can be collapsed.
9. As a local AI tool user, I want `AGENTS.md` kept as the real file when both files have identical content, so that the default shared file favors the broader rule name.
10. As a local AI tool user, I want `转为 link` blocked when both files exist with different content, so that neither version is lost or guessed.
11. As a local AI tool user, I want no conflict decision UI for different contents, so that the app simply tells me to manually unify the rules first.
12. As a local AI tool user, I want the action disabled or rejected when neither rule file exists, so that the app does not create empty linked rules unexpectedly.
13. As a local AI tool user, I want `解除 link` to preserve `AGENTS.md`, so that existing AGENTS-compatible tooling keeps its original path.
14. As a local AI tool user, I want `解除 link` to turn `CLAUDE.md` into an independent copy, so that later edits to one file do not change the other.
15. As a local AI tool user, I want link and unlink operations to use the existing rule panel feedback, so that success and failure are visible in the same place.
16. As a local AI tool user, I want hard link failures reported clearly, so that I know the rules were not linked.
17. As a local AI tool user, I want normal rule refresh to show whether the files are linked, so that I do not have to inspect the filesystem manually.
18. As a local AI tool user, I want the existing default copy-based rule sync to remain available, so that link mode is optional.
19. As a local AI tool user, I do not want link mode included in one-click tool sync, so that rule management stays separate.
20. As a developer of the manager, I want status detection based on filesystem identity, so that same-content files are not mistaken for linked files.
21. As a developer of the manager, I want tests for missing, single-file, identical, different, linked, unlink, and hard-link failure states, so that the behavior is reliable on Windows and other filesystems.

## Implementation Decisions

- This is an enhancement to the existing Project Group rule panel.
- The button is placed beside `刷新规则`.
- Button label is stateful: `转为 link` when the two files are not linked, `解除 link` when they are the same hard link.
- Link state must be determined by filesystem identity, not by content equality.
- The implementation uses hard links for files.
- There is no silent fallback to symlink or copy.
- The action is scoped to current Project Group `targetRootPath`.
- Only `AGENTS.md` and `CLAUDE.md` participate.
- Both-missing state cannot create a link.
- Single-existing-file state keeps the existing file and creates the other hard link.
- Both-present same-content state keeps `AGENTS.md` and replaces `CLAUDE.md` with a hard link to `AGENTS.md`.
- Both-present different-content state blocks with a concise message and no decision UI.
- Already-linked state shows `解除 link`.
- Unlink keeps `AGENTS.md` and turns `CLAUDE.md` into an independent file with the same current content.
- Link/unlink operations should refresh rule status after completion.
- Link/unlink feedback should use existing Project Group rule panel feedback and global toast conventions.
- Existing copy-based rule sync remains unchanged.
- This feature is not part of Project one-click tool sync.

## Testing Decisions

- Tests should verify externally visible rule status, button labels, file identity, file content, and API results.
- Status tests should cover missing files, only `AGENTS.md`, only `CLAUDE.md`, both same content, both different content, and already hard-linked files.
- Action tests should cover creating the missing hard link from `AGENTS.md`, creating the missing hard link from `CLAUDE.md`, replacing same-content `CLAUDE.md` with a hard link to `AGENTS.md`, blocking different-content files, and rejecting both-missing state.
- Unlink tests should cover already-linked files becoming independent files while preserving content and keeping `AGENTS.md`.
- UI tests should cover button placement beside `刷新规则`, `转为 link` label, `解除 link` label, disabled or failed both-missing state, conflict message for different content, and refreshed status after actions.
- Platform-sensitive tests should use filesystem identity checks where available and isolate temporary Project Group directories.

## Out of Scope

- Any one-click tool sync behavior.
- Rule sync by source tool or target tool.
- Merging different `AGENTS.md` and `CLAUDE.md` contents.
- Prompting the user to choose which different-content file wins.
- Creating symlinks, junctions, or shortcuts as fallback.
- Managing user-level/global rules.
- Linking more than two rule files.
- Persisting a history of link/unlink operations.

## Further Notes

This feature should be treated as rule-file relationship management, not as a Hub resource flow. It should preserve the existing default rule sync behavior and add a separate hard-link action with strict conflict blocking.

