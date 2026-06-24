Status: ready-for-human

# Wire CodeGraph CliHub and McpHub boundaries

## Parent

.scratch/project-cli-actions/PRD.md

## What to build

Treat CodeGraph as a built-in function CLI in CliHub, and document the later McpHub application boundary. CodeGraph must not be added to `ToolId` or project session tools. Project CLI actions should appear from the built-in CodeGraph CliHub row whose `commandNames` includes `codegraph`; those actions initialize and inspect `.codegraph/`. Applying `codegraph serve --mcp` to tools remains a McpHub concern.

This slice should not implement the McpHub `codegraph` server unless a separate McpHub issue is opened.

## Acceptance criteria

- [x] CliHub adds a built-in `codegraph` function CLI row with npm and official Windows PowerShell install channels.
- [x] CliHub still supports custom install-command registration for `npm install -g @colbymchenry/codegraph` and parses `commandNames: ["codegraph"]`.
- [x] The built-in `codegraph` row can be refreshed through CliHub discovery and can report PATH availability without requiring CodeGraph to be installed in tests.
- [x] Project CLI registry discovers CodeGraph actions from the built-in CliHub CLI record whose `commandNames` includes `codegraph`.
- [x] CodeGraph is not added to `ToolId`.
- [x] CodeGraph does not appear as a project session tool.
- [x] Tests cover built-in CodeGraph inventory, discovery, Project Group action listing, terminal launch dry-run, and target-root boundary behavior.

## Blocked by

- .scratch/clihub-cli-management/issues/03-model-install-channels-and-provider-parsing.md

## Comments

- 2026-06-24: 根据反馈调整范围：CodeGraph 是内置 function CLI；Project CLI 面板消费 CliHub 内置 CodeGraph 行，同时保留自定义可用 CodeGraph 记录的兼容路径。
- 2026-06-24: 已通过后端和 UI 测试覆盖内置 `codegraph` inventory、发现、Project Group 目标目录、可见终端动作和越界 targetRootPath 拒绝。
