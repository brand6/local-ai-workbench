# 项目治理基线报告（2026-07-13）

## 基本信息

- 检查时间：2026-07-13 18:24-19:11（Asia/Shanghai）。
- 项目及根目录：`E:\ai-tools\github-repo-manager`。
- 产品与技术形态：本地 AI 项目/会话管理器；Node.js、TypeScript、React、Electron、SQLite；当前仓库构建配置包含 Windows NSIS/portable 目标。
- 当前分支与基线：`master`；审计开始时工作区干净，HEAD `4a89360a100d85f92b023ae1bf1095487cce3da6`、比 `origin/master` ahead 24 commits。审计期间既有 auto-commit Hook 持续提交治理文档和并发产物；19:10 快照为 HEAD `88074e2ea22f879b10e2e0972872aa46a399b0ea`、ahead 32 commits。本次未手工 stage/commit，也未覆盖或回滚并发产物。
- 当前阶段与里程碑：全项目阶段和下一发布里程碑无法确认；当前可见的新功能合同 `.scratch/team-feature-delivery/PRD.md` 为 `needs-info`，明确禁止在 D-01 至 D-08 和 Runtime Spike 通过前进入完整实现。
- 检查范围：根/就近规则、`CONTEXT.md`、`docs/agents/`、`docs/adr/`、全部 `.scratch` Markdown、当前 Team roster/任务、AionUi 角色提示词与默认 Skill/权限的只读摘要、代码边界、测试、构建、Git 和本地 release 产物。
- 已读取材料：`AGENTS.md`、`CONTEXT.md`、`docs/agents/*.md`、`docs/ui-patterns.md`、92 个 `.scratch` Markdown 文件（78 个 issue）、当前 Team 任务板、`package.json`、构建脚本、测试目录、release generated config、最近 Git 历史、AionUi 7 个角色配置和规则。
- 未覆盖：远端分支保护与 GitHub PR/Actions 状态、实际安装包运行、真实用户验收、所有历史成员会话、外部发布审批、未提供的路线图/容量/日期承诺。
- 总体状态：红（治理与交付可信度）；未发现 P0，但存在 P1 合同同步、任务真源、全量测试门禁、评审/发布追溯和权限执行缺口。
- 总体结论可信度：高（本地可见范围）；当前里程碑、远端治理与实际发布结论为无法确认。

## 状态定义

- 通过：可见证据满足当前检查项。
- 有风险：已有基础，但缺口会降低可执行性或可信度。
- 不通过：当前证据无法满足必需门禁或合同。
- 无法确认：缺少可访问证据，不能外推。
- 不适用：本产品不是游戏运行时/内容项目，对应游戏专项生产项不适用。

## 最重要的结论

1. **事实 / 通过**：项目目的、Hub/Project Group/Writeback 边界、领域术语和功能合同入口清晰；原 `.scratch/team-feature-delivery/PRD.md:7-11,391-404` 正确保持 `needs-info` 并列出实施前阻塞决定，没有拆 implementation issue。这是当前有效的范围保护。
2. **事实 / P1**：Team 任务板已把“Team 与既有 Project Group 完全独立、入口不同”记录为批准输入，但现行 `PRD.md:19,40-48,118-126,397-404` 仍规定 TeamProject 引用 Project Group、RoleHub 组合 AgentHub/CliHub；新 `UI-Isolation-Constraints.md:1,585-600` 仍为 `proposed`，且声明仅在 `accepted` 后覆盖旧条目。批准输入尚未同步为唯一权威合同，数据真源、RoleHub 和跨入口边界不能安全进入实现。
3. **事实 / P1**：`.scratch` 的任务状态与交付事实大面积漂移。78 个 issue 中 42 个验收框已全部勾选但仍为 `ready-for-agent` 或 `ready-for-human`；抽样 `rule-hardlink-sync` 的 3 个 issue 甚至全部未勾选，但实现、API、UI 和聚焦测试均已存在并通过。影响是重复分配、依赖错误解锁和完成统计失真。
4. **事实 / P1**：类型检查和构建可通过，但全量测试门禁当前不可接受。`npm run check` 14.9 秒通过；`npm run build` 5.1 秒通过；hard-link 聚焦的 service/API/UI 7 个测试 5.36 秒通过。相对地，`npm test` 在 122.7 秒超时并出现多组 `database is not open`；单独 `tests/skillhub.test.ts` 的 34 个测试虽全通过，仍因 Vitest worker `onTaskUpdate` unhandled timeout 退出 1。
5. **事实 / P1**：当前本地交付缺少独立评审与发布追溯。19:10 快照中 `master` 比远端 ahead 32 commits，涉及 69 个文件、约 `+8639/-379`；最近抽查 30 个 commit 均为 `chore: codex auto-commit`。本次既有 Hook 还把治理文档和并发 UI 约束写入连续自动提交，其中一次提交同时含两个任务的文件，证明快照无法表达任务边界。仓库未找到 CI、CODEOWNERS、Tag、CHANGELOG 或当前 PR 证据；不能据此确认这些变更已评审或可发布。
6. **事实 / P1**：7 个 AionUi 角色提示词均包含职责、边界、Skill、CodeGraph 和证据要求，且 Skill 映射与角色一致；但默认技术权限中 Leader/项目经理/QA 为 `agent-full-access`，系统/数值为 `bypassPermissions`。项目经理、QA、策划提示词又明确禁止生产实现，说明关键边界仍主要依赖 Prompt。`.scratch/team-feature-delivery/PRD.md:137,304,340,397-404` 自身也要求服务器权限强制，但 D-08 尚未确认。

## 检查域汇总

| 检查域 | 状态 | 核心证据 | 主要缺口 | 备注 |
| --- | --- | --- | --- | --- |
| 目标与范围 | 不通过 | `AGENTS.md`、`CONTEXT.md`、Team 任务板、Team PRD/UI 约束 | 已批准的 Team 独立边界尚未同步到权威 PRD；无统一当前里程碑、成功信号、平台支持矩阵 | 产品目的清楚，Team 实现合同当前冲突 |
| 需求与追溯 | 不通过 | 11 个 PRD、78 个 issue；依赖 121 条，0 缺失、0 循环 | 42 个已勾完 issue 状态未关闭；抽样合同更严重漂移 | 依赖结构完整，不等于状态可信 |
| 文档流转 | 有风险 | `docs/agents/`、`docs/ui-patterns.md`、`.scratch` | 无项目文档索引；草案/接受/实现/验证的统一流转此前缺失 | 本次新增工作规范入口 |
| 成员与 AI 助手 | 有风险 | Team roster、7 个 AionUi 角色规则 | 机械权限与职责边界不一致；备份/交接责任未登记 | 未修改 AionUi 配置 |
| 提示词、Skill 与规则 | 有风险 | 角色规则完整；14 个 `.agents` Skill 与 bundled Skill 哈希一致 | 技术权限过宽；角色配置版本未绑定任务 | D-05/D-08 仍待确认 |
| 计划、里程碑与 RAID | 不通过 | Team PRD Delivery Plan/Open Decisions | 无统一当前里程碑、容量、日期或项目级 RAID 台账 | 不得补造负责人和日期 |
| 决策与变更 | 不通过 | Team 任务板批准输入；Team PRD D-01 至 D-11；proposed UI 隔离约束 | `docs/adr/` 不存在；批准输入未回写 PRD/accepted decision，旧新合同并存 | 在同步前不得选择性引用任一方案进入实现 |
| 版本控制与评审 | 不通过 | 19:10 `master...origin/master [ahead 32]`；最近 30 个通用 auto-commit | 无 CI/CODEOWNERS/Tag/PR 或等价独立评审证据；Hook 不能隔离并发任务范围 | 远端保护未覆盖，标记无法确认 |
| 质量、测试与验收 | 不通过 | check/build 通过；聚焦 7 test 通过 | `npm test` 超时/DB 关闭错误；单文件存在 unhandled worker timeout | 聚焦通过不能替代全量门禁 |
| 游戏专项流程 | 不适用 | 本项目是本地开发工具，不是游戏运行时/内容仓库 | 不检查关卡、资产、存档、平衡、Playtest | Team 功能描述游戏协作，不改变产品类别 |
| 构建与发布 | 不通过 | 当前 `npm run build` 通过 | 本地 release 产物为 2026-06-03；无 commit/test/验收/回滚映射 | 旧 generated config 与当前 `package.json` 不一致 |
| 复盘与持续改进 | 有风险 | 本次 GOV-001、任务/提示词已有复发规则 | 此前无持续改进台账、复发率或复查记录 | 本报告只基于当前可见证据 |

## 真实工作项追溯

- 抽样事项：`.scratch/rule-hardlink-sync/`。
- 目标或需求来源：`PRD.md:1-20,33-56` 定义 Project Group 级规则 hard link、冲突阻断和 unlink 语义。
- 任务分配与负责人：3 个 issue 均为 `Status: ready-for-agent`；文件未记录唯一负责人、审核人、日期或任务板映射。
- 范围和验收标准：3 个 issue 均有明确 `What to build`、验收和依赖，但所有验收框仍未勾选。
- 实现证据：`src/server/skillhub/ruleSync.ts:103-128,217-249,290-357`；`src/server/http/api.ts:1713-1731`；`src/client/main.tsx:2641-2648`。
- 评审与测试：`tests/skillhub.test.ts:1009-1112`、`tests/skillhubApi.test.ts:243-258`、`tests/ui.test.tsx:3554-3624`；聚焦命令通过 7 tests / 3 files。
- 实际体验验证：本次未启动浏览器验证；UI 行为只有自动测试证据。
- 验收与发布记录：在本次检查范围内未找到该 Feature 的独立验收、Release 或当前安装包映射。
- 追溯断点：issue 状态、验收框、负责人/审核人、完成上报、独立验收和发布记录均未与已实现事实同步。

## 问题清单

| 编号 | 优先级 | 可信度 | 检查域 | 问题 | 影响 | 推荐方案 | 建议负责人 | 状态 | 关闭条件 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GOV-01 | P1 | 已确认 | 需求与追溯 | `.scratch` 分诊状态、验收框和实现事实漂移 | 重复开发、错误依赖、统计失真 | 采用本规范的三类状态；建立一次性状态核对任务，从 42 个样本开始逐项核验，不批量假定完成 | Leader 指派；各 Feature owner 核验；PM 复核 | 待处理 | 每个受影响 issue 有任务映射、证据和真实关闭/未完成结论；抽样无误报 |
| GOV-07 | P1 | 已确认 | 目标、范围与决策 | 已批准的 Team 独立边界与现行 PRD/领域合同冲突，新的隔离约束仍为 proposed | 不同角色会按不同数据真源、RoleHub 和导航边界实现，造成返工或双真源 | 由产品权限持有人把批准输入同步到 PRD，并形成 accepted decision；逐项重写受影响 D-01/D-02/D-09/D-10 等及验收，再由 QA 静态评审 | 用户 / Leader 组织；系统策划起草；QA 复核 | 待处理 | 只有一个 accepted 权威合同；旧条目明确废弃/迁移；受影响验收、任务和风险同步；PRD 状态经门禁决定 |
| GOV-02 | P1 | 已确认 | 质量 | 全量测试超时并产生数据库关闭/worker unhandled error | 无法形成可重复合并/发布门禁 | 程序员诊断测试生命周期与并发；QA 定义复现矩阵并独立复验 | 程序员 / QA | 待处理 | 干净环境连续 3 次 `npm test` exit 0、无 unhandled error，时长预算有记录 |
| GOV-03 | P1 | 已确认 | 版本控制与发布 | 19:10 已有 32 个本地 auto-commit、69 文件变更无独立评审/发布链；并发工作被通用 Hook 连续自动提交 | 回归、任务边界和发布范围不可审计 | Leader 先冻结发布判断；按 Feature/任务建立 commit 映射并组织独立 review，决定 push/PR/本地审查路径；另立开发任务评估 Hook 的任务隔离和冲突保护 | Leader；用户决定发布路径；程序员实现 Hook 改进 | 待决策 | 32 commits 均被归属或明确排除；并发写入不会混入同一交付；必需评审通过；当前 HEAD 有发布记录或明确“不发布”决定 |
| GOV-04 | P1 | 已确认 | 权限与角色 | 非实现角色具有宽技术权限，职责主要靠 Prompt 约束 | 误改生产代码或外部状态的后果高 | 先做权限矩阵；评估将治理/QA/策划默认降到最低可用权限，按任务临时授权；需要 AionUi 配置变更时另行批准 | 用户 / Leader；程序员实现机械门禁 | 待决策 | 权限矩阵获批；高风险动作有机械阻断和审计；读回验证配置 |
| GOV-05 | P2 | 已确认 | 计划与 RAID | 无统一当前里程碑、项目级 RAID 和验收窗口 | 优先级、关键路径和延期无法判断 | Leader 明确当前交付目标；只登记跨 Feature 的高风险 RAID，避免复制各 PRD | Leader；PM 维护获批台账 | 待确认 | 当前里程碑、范围、负责人、关键依赖和复查点可定位 |
| GOV-06 | P2 | 已确认 | 构建与发布 | 旧 release 产物及 generated config 与当前包配置不一致 | 用户可能误把旧安装包当当前版本 | 发布前重新生成候选并记录 commit/hash/test/验收；未批准前不要覆盖或分发旧包 | Leader / 发布负责人 | 待处理 | 候选产物与当前 commit/config 一致并有回滚记录，或旧产物明确标为历史 |

## 建议行动

### 现在

1. 暂停基于 Team 数据真源、RoleHub 和跨入口边界的实现；先把已批准的“完全独立、入口不同”同步到唯一 accepted PRD/decision，并重做受影响决策和验收。
2. 使用 `docs/agents/project-workflow.md` 的 trial 规则处理后续任务，尤其分开分诊、执行和交付可信状态。
3. 在任何合并/推送/发布决定前处理 GOV-02 与 GOV-03；当前只可声明 check/build 和聚焦测试通过。

### 接下来

- Leader 组织产品权限持有人、系统策划和 QA 完成 Team PRD/accepted decision 同步；同步前保持 `needs-info`，不创建 implementation issue。
- Leader 创建状态核对任务，按 Feature 分批核验 42 个“验收已勾完但仍 ready”issue；不得机械批量关闭。
- 程序员诊断全量测试生命周期/并发问题，QA 独立复验并建立可重复门禁证据。
- 用户/Leader 决定本地 32 commits 的评审、远端同步和发布路径。
- 为 AionUi 角色权限矩阵形成单独提案；本次不改配置。

### 以后

- 试行 5-10 个任务或两个迭代后，用首次分配完整率、澄清轮数、首次验收通过率、重开率、无证据完成比例和重复纠正次数决定正式采用、调整或回滚规范。
- Team 权威 PRD 与 accepted decision 完成重基线后，把高影响决定写入 ADR，再重新运行全量巡检。

## 待用户决定

1. trial 窗口结束后，是否把 `docs/agents/project-workflow.md` 正式采用为长期基线；当前先按根 `AGENTS.md` 入口试行。
2. 32 个本地 commits 采用 GitHub PR、独立本地 review，还是继续只保留本地；未决定前不能声称已完成团队评审或发布准备。
3. 是否授权另建任务调整 AionUi 角色默认权限；本次只读检查，没有修改配置。
4. 由谁负责把已批准的 Team 独立边界写入权威 PRD/accepted decision，并裁决受影响的真源、RoleHub、目录绑定和跨入口条目；同步完成前保持 `needs-info`。

## 日常监督基线

### Leader 任务分配要求

- 使用 `docs/agents/project-workflow.md` 第 4、6.1 节字段。
- `.scratch` PRD/issue 是功能合同，Team 任务板是当前执行状态；两者必须通过任务编号或路径关联。
- 高风险任务附 Preview、Impact、Backup、Conflict/Drift、暂停、升级和回滚条件。

### 成员上报要求

- 接单复述目标、范围、非目标、交付物、验收、计划、检查点和风险。
- 进度只报告新增结果、证据、偏差、风险、下一步和更新预测。
- 阻塞包含原因、证据、已尝试方案、影响、决策人/最晚时间和替代方案。
- 完成逐项映射验收，附命令/环境/结果、未验证项、残余风险、回滚与交接。

### 近期监控重点

- 高风险依赖：Team 独立边界的合同同步及重基线决策；Runtime Spike；全量测试门禁；32 commits 的评审/远端路径。
- 长期阻塞：无法确认；当前没有持久化阻塞台账。
- 待决策事项：Team 合同同步负责人和受影响条目、trial 结束后的正式采纳、Git/发布路径、AionUi 权限矩阵。
- 待验收完成项：`rule-hardlink-sync` 等状态漂移事项需逐项核验；不能从代码存在直接推断全部验收完成。

### 持续改进候选

| 模式编号 | 问题模式 | 证据次数 | 涉及范围 | 根因假设 | 推荐载体 | 状态 | 验证方式 |
| --- | --- | ---: | --- | --- | --- | --- | --- |
| PAT-001 | issue 状态/验收未随实现闭环 | 42 个 issue；抽样 1 个 Feature 证实 | 多个 Hub 与会话功能 | 分诊状态被当执行状态，完成上报未强制同步 | 本规范 + 一次性核对任务；后续评估检查器 | 试运行 | 新任务重复分配为 0；抽样状态与证据一致 |
| PAT-002 | auto-commit 无法表达或隔离任务范围 | 最近抽查 30 commits；本次并发产物进入连续自动提交 | 32 个 ahead commits | Hook 只保存工作区快照，没有任务映射或并发隔离层 | 完成交接模板；另提 Hook/CI 实现任务评估任务映射和冲突保护 | 待确认 | 每个交付可从任务定位到 commit/文件/测试；并发改动不混入同一交付 |
| PAT-003 | 全量测试无法作为稳定门禁 | 本次 2 种运行方式均非 exit 0 | 全仓测试 | 测试生命周期、并发或 worker 通信问题待诊断 | Bug/质量任务，不新增文字规则代替修复 | 观察 | 连续 3 次全量门禁成功且无 unhandled error |

## 下次全量巡检建议

- 触发条件：Leader/阶段变化；Team 权威合同完成重基线；任务状态核对完成；全量测试和发布链修复；核心规则/Skill/角色权限大改；发布候选形成；再次出现跨领域失控。
- 建议时间：上述任一触发发生时，或 trial 满 5-10 个任务/两个迭代时。
- 下次重点：Team 新合同的一致性、任务状态复发率、测试门禁稳定性、权限矩阵落地、32 commits 评审闭环、发布候选追溯。

## 附录：证据索引

- 规则与术语：`AGENTS.md`、`CONTEXT.md`、`docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`、`docs/agents/domain.md`、`docs/ui-patterns.md`。
- 当前规划：Team 任务板中的批准输入、`.scratch/team-feature-delivery/PRD.md`、`.scratch/team-feature-delivery/UIUX.md`、`.scratch/team-feature-delivery/UI-Isolation-Constraints.md`（proposed）。
- 抽样合同：`.scratch/rule-hardlink-sync/PRD.md` 与 `issues/01-03`。
- 抽样实现：`src/server/skillhub/ruleSync.ts`、`src/server/http/api.ts`、`src/client/main.tsx`。
- 抽样测试：`tests/skillhub.test.ts`、`tests/skillhubApi.test.ts`、`tests/ui.test.tsx`。
- 构建与发布：`package.json`、`build.bat`、`scripts/electron-builder.mjs`、`release/builder-effective-config.yaml` 和本地 0.1.0 安装包元数据。
- 当前验证：`npm run check` 通过；hard-link 聚焦 7 tests 通过；`npm run build` 通过；`npm test` 超时并产生数据库关闭错误；单文件测试有 unhandled worker timeout。
- AionUi：2026-07-13 通过 `aioncore config` 只读获取 7 个角色的 profile、rule、Skill 和权限摘要；未输出内部 ID、Provider key、MCP env/header，未写配置。
- Git 审计事件：既有 Hook 在本次检查期间从 `a78adc0dbfe949537fe7d847cc0962cf7ca8ece9` 连续自动提交到 `88074e2ea22f879b10e2e0972872aa46a399b0ea`；本次未手工 stage/commit，且未覆盖或回滚并发 UI 隔离约束。
