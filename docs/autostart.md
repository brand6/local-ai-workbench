# 开机（登录）自启与看门狗

本项目通过 Windows 任务计划程序实现「登录后后台启动服务并打开浏览器」，并额外注册一个看门狗任务，在服务进程消失后自动拉起：

- **登录任务** `Local AI Workbench Server`：当前用户登录时（`AtLogon`）触发，不需要管理员权限。
  - 执行：`wscript.exe scripts/start-server-hidden.vbs`，不出现任何控制台窗口。
  - 行为：用 `node` 启动 `dist/server/server/index.js`（即 `npm run build` 产物），轮询 `http://127.0.0.1:3987/` 直到就绪，然后用默认浏览器打开该地址。
  - 若端口上已有实例在跑（例如手动启动过），启动器不会重复拉起进程，只打开浏览器。
- **看门狗任务** `Local AI Workbench Watchdog`：每 5 分钟以 `quiet` 模式运行同一个启动器。
  - 探测 `127.0.0.1:3987`；端口在监听就直接退出。
  - 端口没监听就静默拉起服务，**不打开浏览器**。
  - 配置了 `StartWhenAvailable`，睡眠/关机错过的检查会在恢复后补跑。

## 日志

服务进程的 stdout/stderr 追加到：

```
%LOCALAPPDATA%\local-ai-workbench\logs\server.log
```

- 每次拉起会先写一行 `[日期 时间] starting server "<entry>"`，正常启动随后会看到 `Local AI project manager listening on ...`。
- 如果 Node 因未捕获异常退出，堆栈会留在该文件里；这是排查「后台自己停了」的主要证据。
- 日志超过 5 MB 时，下次拉起会轮转为 `server.log.1`（覆盖旧文件）。

## 使用

```bat
npm run autostart:install     :: 注册（或更新）登录任务和看门狗任务
npm run autostart:status      :: 查看两个任务、日志文件和端口状态
npm run autostart:uninstall   :: 移除两个任务
```

也可以直接调用 PowerShell 脚本：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/autostart.ps1 install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/autostart.ps1 status
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/autostart.ps1 install -StartNow  # 安装后立即跑一次
```

任务可在「任务计划程序」中查看或删除。

## 相关文件

- `scripts/start-server-hidden.vbs`：隐藏启动器（启动 dist 服务、写日志、等待端口、打开浏览器；`quiet` 模式跳过浏览器）。
- `scripts/autostart.ps1`：注册 / 卸载 / 状态查询。
- `package.json` 中的 `autostart:install`、`autostart:uninstall`、`autostart:status`。

## 注意事项

- 自启跑的是构建产物：修改源码后需执行 `npm run build`，否则自启仍是旧版本。安装脚本会在 `dist` 缺失时直接报错。
- 端口固定为 `3987`。若要改端口，需同步修改 `src/server/index.ts` 的默认端口、`scripts/start-server-hidden.vbs` 的 `DEFAULT_PORT`、`scripts/autostart.ps1` 的 `$Port`。
- 看门狗每 5 分钟检查一次，因此进程被杀后最多约 5 分钟恢复；它不会打开浏览器，需要时手动访问 `http://127.0.0.1:3987`。
- 任务只在该用户登录后启动；不登录 Windows 不会运行（这是「任务计划程序 + 登录触发」的语义，不是系统服务）。
- 仓库目录移动或重命名后，需重新执行 `npm run autostart:install` 更新任务中的路径。
- 卸载任务不会结束已经在跑的 node 进程，需要时手动结束。
- 若注册时提示拒绝访问，改用管理员身份打开 PowerShell 后再执行安装命令。
