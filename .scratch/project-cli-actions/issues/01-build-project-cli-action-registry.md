Status: ready-for-human

# Build Project CLI action registry

## Parent

.scratch/project-cli-actions/PRD.md

## What to build

Add the backend registry and shared types for project-scoped CLI actions. The registry should return predefined actions grouped by CLI for a given `projectId` and `targetRootPath`, using CliHub availability to mark whether each action can currently run.

This slice should not add the project detail UI yet and should not execute commands yet.

## Acceptance criteria

- [x] A Project CLI action type exists with CLI identity, action id, label, command, args, cwd policy, execution mode, writeback metadata, and availability state.
- [x] The backend exposes a list operation for project CLI actions scoped by `projectId` and `targetRootPath`.
- [x] The list operation rejects `targetRootPath` values outside the Project.
- [x] CodeGraph actions are defined for `init`, `status`, `index --force`, and `sync`.
- [x] CodeGraph actions use the selected Project Group path as cwd.
- [x] CodeGraph writeback-like actions identify `<targetRootPath>/.codegraph/` as the affected path.
- [x] The registry reads CliHub availability for `codegraph` without creating or updating CliHub rows in this slice.
- [x] Tests cover root group and subproject group action listing.

## Blocked by

None - can start immediately

## Comments

- 2026-06-08：已实现 shared types、后端 registry 和 `/api/projects/:id/cli-actions`。CodeGraph 现在从 CliHub 内置 `function` CLI 行识别；若存在可用的自定义 CodeGraph 行，registry 仍可兼容使用。
