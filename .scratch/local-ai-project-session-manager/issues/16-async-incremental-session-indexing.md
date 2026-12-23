Status: ready-for-human

# 异步增量会话索引，避免扫描阻塞 HTTP 服务

## Parent

.scratch/local-ai-project-session-manager/PRD.md

## 问题

后台会话索引每 5 秒在 Node 主线程同步执行一次完整扫描：

- 递归遍历所有工具会话目录（本机约 2,400 个源文件）；
- 对每个文件同步 `stat` 计算指纹；
- 变更文件同步整读、`split` 并逐行 `JSON.parse`（单文件最大 85MB）。

实测空闲时 `/api/projects` 的 p50 803ms、p95 4.65s、峰值 5.69s；启动后的首次全量索引和活跃会话更新期间，接口可持续 10–30 秒无响应。

## 方案

- `sessionScanner` 新增 `listSessionSourceTargetsAsync()`、`refreshSessionFilesAsync()` 与异步解析分发；目录遍历改用 `fs.promises`，每 500 个目录项主动让出事件循环。
- `sessionParser` 新增 `parseSessionFileAsync()`：JSONL 使用 `readline` 流式逐行解析，每 2,000 行 `setImmediate` 让出；`.json` 使用异步读取。
- `SessionIndexService` 的 `runOnce()` 改为异步并保持单飞（`activeScan`）；指纹 `stat` 改为异步、每 200 个目标让出；变更文件逐个处理并逐个让出；`stop()` 后可在分片边界安全退出。
- 索引本身只重解析指纹变化的文件（原有逻辑），并仅在缺失历史指纹时才懒加载 `listSessions()` 构建索引时间表。
- 轮询间隔 5s → 10s；停止服务时不再输出无意义的数据库已关闭错误。
- 手动增量刷新路由改为 `await runOnce()`。

## 验证

- `npm run check` 通过。
- `npm test -- --testTimeout 120000`：318/324 通过；6 个失败均为无关 Hub 套件（AgentHub/PluginHub/SkillHub/CLI Hub）的 I/O 超时，发生在 Unity 占用 70–100% CPU 期间，与扫描改动无关。
- 相关套件单独通过：`sessionIndexService`、`sessionScanner`、`sessionParser`、`relocation`、`api -t refresh`。
- 新增用例：
  - 扫描 120 个源文件期间 `setTimeout(0)` 可以触发（证明事件循环未被独占）；
  - 异步流式解析与同步解析结果一致（忽略 `indexedAt`）；
  - 所有会话测试配置显式隔离未使用工具的会话目录，避免本机真实会话污染断言（修复后 relocation 套件从 400s/5失败降到 9s/5通过）。
- 真实服务重建对比（`GET /api/projects`，本机 Unity 占用高负载）：
  - 优化前：p50 803ms、p95 4.65s、max 5.69s；启动后 10–30s 无响应。
  - 优化后：启动扫描期间首个响应 1.0–1.4s；空闲 p50 696ms、p95 1.58s、max 2.4s。
- 触发 85MB 会话文件重新索引期间，80% 请求仍在 1.75s 内返回（p50 860ms）；最大 3.16s 发生在系统 CPU 满载时，未出现优化前的持续无响应。