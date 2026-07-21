Status: ready-for-human

# Add OpenSpec function CLI and project initialization

## Parent

.scratch/project-cli-actions/PRD.md

## What to build

把 OpenSpec 作为 CliHub 内置 `function` CLI 接入，并在 Project CLI 中提供当前 Project Group 的交互式初始化动作。安装和发现使用官方 npm 包 `@fission-ai/openspec` 与命令名 `openspec`；初始化使用 `openspec init`，不得把 OpenSpec 扩大为 `ToolId`、Session Tool、Session Index 或 Resume 能力。

## Acceptance criteria

- [x] CliHub 内置清单包含 `openspec` function CLI、命令名 `openspec` 和 npm 安装渠道 `npm install -g @fission-ai/openspec`。
- [x] Project CLI 为 OpenSpec 提供 `openspec:init` 动作，命令为 `openspec init`。
- [x] 初始化 cwd 固定为当前 `targetRootPath`，通过可见终端执行，并要求执行前确认。
- [x] 初始化动作标记会写项目，并把 `openspec/` 与当前 Project Group 根目录列为影响范围。
- [x] OpenSpec 的专用初始化动作不会混入通用 `help` / `version` 命令模板。
- [x] 聚焦测试覆盖内置清单、官方 npm 渠道、发现状态、动作列表和终端 dry-run。

## Blocked by

None - can start immediately

## Comments

- 2026-07-21：官方仓库与 CLI 文档确认当前包名为 `@fission-ai/openspec`、可执行名为 `openspec`、初始化命令为交互式 `openspec init`，要求 Node.js `>=20.19.0`。
- 2026-07-21：已完成内置 function CLI、npm 渠道、Project CLI 初始化动作和文档同步。验证通过：`tests/projectCliApi.test.ts` 4/4、CliHub 内置清单、项目 CLI UI 聚焦回归、`npm run check`、`npm run build`；完整 CliHub 回归中的一个既有发现用例曾因并行负载超时，单独重跑通过。
