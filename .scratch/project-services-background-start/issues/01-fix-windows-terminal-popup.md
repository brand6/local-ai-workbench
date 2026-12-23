Status: ready-for-human

# 修复「后台启动」仍弹出 Windows Terminal 窗口

## 背景

项目服务面板勾选「后台启动」后点击启动，服务在 Windows 11 上仍会打开一个可见的 Windows Terminal 窗口。用户报告的项目为 `E:\ai-work\角色技能分析`（`start.bat` → `python app.py`）。

## 根因

`launchProjectServiceInBackground` 原先以 `detached: true, windowsHide: true` 启动 `cmd.exe`。Windows 规定 `CREATE_NO_WINDOW` 与 `DETACHED_PROCESS` 同时使用时被忽略；libuv 在 `detached: true` 下设置 `DETACHED_PROCESS`，于是 `cmd.exe` 重新分配控制台，默认终端（Windows Terminal）通过 ConPTY 把它显示成可见窗口。

## 变更

- 新增 `backgroundServiceLaunch()`，后台服务统一使用 `detached: false + windowsHide: true` 启动；控制台保持无窗口，且 Windows 不会因父进程正常退出而终止子进程，服务仍可在应用退出后继续运行。
- 自重启 handoff 的启动 spec 复用同一函数，避免重启当前宿主时再次弹窗。
- 回归测试覆盖后台启动参数与自重启 spec。

## 验证证据

- 修复前：`detached: true` 启动 `cmd.exe /c ping ...` / `start.bat` 会在 Windows Terminal 中新增可见窗口。
- 修复后：通过真实 API 启动 `角色技能分析`（`backgroundStart=true`），Windows Terminal 窗口数不变，进程树仅剩不可见窗口；停止后无残留进程。
- `npm run check` 通过；`npx vitest run tests/projectServicesApi.test.ts --testTimeout 60000` 14/14 通过。
- 完整 `npm test` 在当前机器负载下出现与本变更无关的 10s 超时（McpHub 等），待空闲环境复跑确认。