Status: proposed (非权威输入)
Related: ./PRD.md, ./UIUX.md
Last-Updated: 2026-07-13 (v2: 第二轮讨论后更新 ISO-02-C04/C05, ISO-04-C01/C02/P01/P02, ISO-07-C05, 附录 A)

> **注意：** 本文档为 UI/UX 角色在讨论阶段提出的隔离约束提案，状态为 `proposed`。它不是权威输入合同，不替代 PRD.md 中的已接受决策。PRD.md 中的已接受决策（AD-01 至 AD-10）是权威基线。本文档中的内容仅在 PRD 明确引用或后续 accepted decision 确认后才成为合同。实现前必须与 PRD 交叉核对。

# Team 项目管理 UI/UX 隔离约束

## 文档目的

本文档将"Team 新功能与原项目内 Project Group 完全独立，入口也不同"这一用户批准决策，转化为可验证的 UI/UX 隔离规则。它是 TEAM-UIUX-ISO-01 至 07 的权威基线，用于后续 UI 设计、实现和验收测试。

本文档不修改 PRD 或 UIUX 既有内容，但在标记为 `accepted` 后，与 PRD/UIUX 冲突的条目以本文为准。

## 适用范围

- Team 项目管理的所有前端界面、交互和状态管理。
- AI 项目管理中不应受 Team 影响的既有界面和行为。
- 两个入口之间的隔离边界。

## 标记约定

- **事实**：有现有代码、测试或用户批准决策直接支持。
- **提案**：基于事实和独立前提推导的 UI/UX 建议，待确认后成为约束。
- **待确认**：需要用户、Leader 或其他角色决定后才能固化。

---

## TEAM-UIUX-ISO-01 入口与导航差异

### 事实

- 现有应用只有一个入口和品牌按钮"AI项目管理"，顶栏由 `topbar-nav`（brand-group + hub-links）、`topbar-context` 和 `topbar-actions` 组成（`src/client/main.tsx` L836-930）。
- 现有 `AppView` 类型是 `"home" | "project" | "skillhub" | "agenthub" | "clihub" | "mcphub" | "hookhub" | "pluginhub"`，没有 workspace mode 概念（`src/client/main.tsx` L242）。
- 用户已批准 Team 与 AI 项目管理"完全独立，入口不同"。
- `ui.test.tsx` L560 断言 topbar 链接顺序为 `["CliHub", "PluginHub", "SkillHub", "AgentHub", "McpHub", "HookHub"]`。

### 约束

#### ISO-01-C01 独立品牌与顶栏

AI 项目管理和 Team 项目管理各有独立的品牌标记和顶栏，不共享品牌按钮或导航链接列表。

- AI 顶栏品牌：`AI项目管理`，保留现有返回槽和 Hub 链接顺序。
- Team 顶栏品牌：`Team项目管理`，有独立的导航链接列表（`Team项目`、`RoleHub`）。
- 两个顶栏可共享 CSS 基础变量（字体、间距、圆角），但 DOM 结构和内容完全独立。

#### ISO-01-C02 World Selector

两个入口通过一个 World Selector（Landing Page）选择进入，不使用原 PRD 的模式选择器下拉菜单。

- World Selector 在应用启动或用户主动返回时显示。
- 提供两个等权重入口卡片：`AI项目管理` 和 `Team项目管理`，各带一句用途说明。
- 键盘可操作：Tab 在卡片间移动，Enter 进入，不依赖鼠标。
- World Selector 本身不是任一 world 的内部页面。

#### ISO-01-C03 导航栈独立

每个 world 维护独立的页面访问栈。

- AI world 返回操作只在 AI 页面栈内后退，不到达 Team 页面。
- Team world 返回操作只在 Team 页面栈内后退，不到达 AI 页面。
- World Selector 的"返回"从任一 world 回到 World Selector 选择页。

#### ISO-01-C04 顶栏返回目标

- AI world 的返回按钮：在 AI 页面栈内后退（项目详情 → 首页，Hub → 首页）。首页态使用 placeholder 占位，不显示返回按钮。这与现有行为一致（`main.tsx` L849-856）。
- Team world 的返回按钮：在 Team 页面栈内后退（TeamProject 工作台 → Team 项目列表，RoleHub → Team 项目列表）。Team 项目列表态使用 placeholder 占位。

### 提案

#### ISO-01-P01 World Selector 最近访问行

World Selector 底部可显示"最近"行，列出两个 world 各自的最近访问位置，帮助用户恢复上下文。

- 这不是跳转，只是启动辅助。
- 点击 AI 侧最近项目进入 AI world 并恢复到该项目详情。
- 点击 Team 侧最近团队进入 Team world 并恢复到该 TeamProject 工作台。

### 待确认

#### ISO-01-D01 World Selector 启动行为

World Selector 是否在每次应用启动时显示，还是记住上次 world 直接进入？

- 选项 A：每次启动都显示 World Selector，用户主动选择。
- 选项 B：记住上次 world，启动直接进入；提供显式"切换 world"入口回到 World Selector。
- 选项 C：记住上次 world 和页面，启动直接恢复到上次位置；提供显式入口回到 World Selector。

**UI/UX 建议**：选项 C，减少用户每次启动的额外点击，同时保留 World Selector 作为显式入口。

---

## TEAM-UIUX-ISO-02 工作台状态隔离

### 事实

- 现有应用使用单一 state tree：`view`、`selectedProjectId`、各 Hub 状态、侧面板开关等均在 `main.tsx` 顶层管理（L218-242）。
- 现有测试保护 toast 全局唯一（`ui.test.tsx` L578-588："renders global feedback as one floating toast"）。
- 原 PRD Q-06 场景测试模式切换后的草稿和导航恢复（PRD L360），该场景已因独立决策废弃。

### 约束

#### ISO-02-C01 状态包独立

每个 world 维护独立的 UI 状态包，world 切换时保存当前包、恢复目标包，不互相读取。

状态包包含以下维度：

| 维度 | AI 项目管理 | Team 项目管理 | 隔离规则 |
|---|---|---|---|
| **history** | AI world 页面访问栈 | Team world 页面访问栈 | 栈内容互不包含对方页面标识 |
| **selection** | `selectedProjectId`、当前 Project Group、Hub 资源选中 | `selectedTeamProjectId`、当前 Feature、当前 MemberSlot | 变量在不同 state tree 中 |
| **filter** | 项目列表搜索词、Hub 搜索词、状态筛选 | Team 项目列表搜索词、TaskBoard 筛选、Feature 筛选 | 搜索词互不覆盖 |
| **draft** | 待实现（当前 AI 模式无内嵌会话输入框） | 各成员会话输入框未发送文本（按 MemberSession 独立） | 切换 world 后 Team 草稿仍在原 world；AI 草稿维度待 AI 模式增加输入框后补充 |
| **modal** | 切换 world 时关闭当前 dialog，不冻结 | 切换 world 时关闭当前 dialog，不冻结 | 切换时关闭；返回后需重新触发操作；危险确认返回后必须重新校验（见 ISO-02-C05） |
| **pin** | 无（当前 AI 模式无 pin） | Smart Follow pin（固定查看某成员） | pin 状态只存在于 Team state tree |
| **expanded** | 项目详情中展开的 Hub 面板、details/summary 行 | TaskBoard 展开的任务行、产物版本链 | 展开状态各自独立 |

#### ISO-02-C02 草稿保护

切换 world 不丢失任何 world 中任何输入框的未发送文本。

- AI world 的项目会话输入框草稿在离开 AI world 时保存，返回时恢复。
- Team world 每个成员会话输入框的草稿独立保存；切换 world 不丢失任何成员草稿。
- 草稿按 MemberSession 粒度存储，不按 MemberSlot 粒度（同一成员不同 generation 的草稿独立）。

#### ISO-02-C03 Toast 与反馈隔离

每个 world 有自己的 toast 容器和反馈通道。

- AI world 使用现有 `GlobalNotice` 底部 toast。
- Team world 使用独立的 toast 容器，样式和位置与 AI world 一致，但 DOM 独立。
- 切换到 Team world 时，AI world 的未消失 toast 不显示在 Team world 中（保留在 AI world 的 toast 队列中，返回时恢复）。
- Attention 是 Team 专有的持久反馈通道，不在 AI world 出现。

#### ISO-02-C04 Dialog/弹窗隔离

- 切换到另一个 world 时，当前 world 的打开 dialog **关闭并丢弃**（不冻结、不保留状态）。
- 返回原 world 时不恢复 dialog。用户需要重新触发操作。
- 两个 world 的 dialog 不能同时可见（因为切换时已关闭）。

#### ISO-02-C05 危险确认过期规则

Preview/Impact/Conflict dialog 在 world 切换后关闭。返回后如果用户重新触发同一操作，系统必须重新获取最新状态和 Impact，不能使用切换前的缓存数据。

- 这防止用户离开期间底层状态变化（如另一成员的写回、文件变更、Tool 状态变化）导致过期确认。
- 具体场景：用户在 Team world 打开"删除 Team"的 Preview dialog → 切到 AI world → 切回 Team world → Preview dialog已关闭 → 用户再次点击"删除 Team" → 系统重新计算 Preview 内容（可能已有新的 Feature 或 Task）。

### 提案

#### ISO-02-P01 切换过渡

从 World Selector 进入某个 world 时，直接显示该 world 的上次保存页面状态（selection/filter/expanded），不恢复任何 dialog。

### 待确认

#### ISO-02-D01 后台任务通知

如果 Team world 有后台任务（成员正在执行 Task）产生完成或失败通知，而用户当前在 AI world，通知应如何传达？

- 选项 A：通知排队等待，用户切回 Team world 时集中展示。
- 选项 B：在 World Selector 入口（如果可达）或系统托盘显示角标提示。
- 选项 C：静默排队，不主动提醒，用户切回 Team world 后自行查看。

**UI/UX 建议**：选项 A + 选项 B 组合。Team world 的通知排队等待，同时在 World Selector 的 Team 卡片上显示待处理数量角标（如果用户经过 World Selector）。不在 AI world 的 topbar 显示 Team 通知。

---

## TEAM-UIUX-ISO-03 深链规则

### 事实

- 原 PRD D-10 设计了双向关联跳转：AI 项目详情提供"打开关联 Team 项目"，TeamProject 提供"查看本地项目与普通会话"（UIUX.md L35-40）。
- 用户已批准"完全独立，入口不同"。

### 约束

#### ISO-03-C01 禁止跨入口深链

不允许在 AI world 的任何页面中出现导航到 Team world 内部页面的链接、按钮或快捷入口。反之亦然。

具体禁止：

- AI 项目详情中不存在"打开关联 Team 项目"链接或按钮。
- TeamProject 上下文头中不存在"查看本地项目与普通会话"链接或按钮。
- AI world 的 Hub 页面中不存在指向 Team RoleHub 的链接。
- Team RoleHub 中不存在指向 AI world AgentHub/CliHub 的链接。
- 没有任何 API 或 UI 操作可以在一个 world 内触发另一个 world 的页面导航。

#### ISO-03-C02 禁止跨入口上下文传递

从一个 world 不能向另一个 world 传递选中状态、筛选条件、搜索词或任何 UI 上下文。

- 在 AI world 选中某项目后切到 Team world，Team world 不会自动选中或筛选到关联的团队。
- 在 Team world 查看某 Feature 后切到 AI world，AI world 不会自动定位到关联项目的关联会话。

#### ISO-03-C03 World Selector 是唯一的跨 world 导航节点

用户只能通过 World Selector 在两个 world 间切换。World Selector 不传递任一 world 的内部上下文，只恢复目标 world 的上次保存状态。

### 提案

#### ISO-03-P01 废弃 UIUX.md D-10 和 UX-08

UIUX.md 中的以下内容应标记为废弃：

- §2.1 "D-10 的关联对象直达路径"（L35-40）：AI 项目详情的"打开关联 Team 项目"和 TeamProject 的"查看本地项目与普通会话"。
- UX-08 "AI Project Group 行提供打开关联 Team 项目，Team 上下文头提供反向链接"（L295）。
- §9 验收标准第 3 条 "AI 项目详情可直达该 Project Group 的关联 Team"（L269）。

### 待确认

#### ISO-03-D01 物理目录重叠的用户提示

当 AI Project 和 TeamProject 指向同一物理目录时，是否需要在一个 world 中提示用户"该目录也被另一个 world 使用"？

- 选项 A：不提示。两者完全独立，用户自行管理。
- 选项 B：在 Team 创建向导中，如果选择的目录已被 AI Project 登记，显示信息提示（非阻塞）。
- 选项 C：在两个 world 中都显示轻量提示。

**UI/UX 建议**：选项 B。仅在 Team 创建时一次性提示，不阻塞创建。AI 模式不需要感知 Team 的存在。这保持了"AI 模式不受 Team 影响"的核心隔离原则。

---

## TEAM-UIUX-ISO-04 RoleHub 自包含配置

### 事实

- 原 PRD D-01 假设 RoleHub 通过 `agentHubAgentId` 引用 AgentHub Truth File，通过 `toolId` 引用 CliHub（PRD L397）。
- 用户已批准"完全独立"。
- 首版固定六个 canonical RoleType（Leader、系统策划、数值策划、UI/UX、程序员、QA），不增加独立"美术资产"角色（PRD L102）。
- RoleHub 是 Team 模式的一级导航入口（UIUX.md §2.2）。

### 约束

#### ISO-04-C01 RoleProfile 自包含

RoleProfile 在 Team world 内完全自包含，不引用 AI 模式的 AgentHub、CliHub 或模型配置。

RoleProfile 包含以下字段：

| 字段 | 说明 | 存储位置 |
|---|---|---|
| `name` | RoleProfile 显示名称 | Team SQLite |
| `roleType` | canonical RoleType（六选一） | Team SQLite |
| `prompt.base` | RoleType 通用角色提示词（系统提供，不可编辑） | Team SQLite（由 RoleType 推导，不引用 AgentHub） |
| `prompt.specialization` | 用户自定义专业扩展（可编辑） | Team SQLite |
| `defaultCliTool` | 默认 CLI/Tool 标识（toolId + command path） | Team SQLite（不引用 CliHub） |
| `defaultModel` | 默认模型（provider + modelId） | Team SQLite（不引用 AI 模式模型配置） |
| `sessionPolicy` | 会话轮换策略 | Team SQLite |
| `description` | 角色说明 | Team SQLite |
| `capabilities` | 可见能力摘要（由 RoleType 派生，只读） | 计算字段 |

Team runtime 协作协议（Leader/Member 行为规则）由 Team runtime 统一注入，不在 RoleProfile 中编辑。

#### ISO-04-C02 RoleHub 编辑页自包含

RoleHub 编辑页在 Team world 内完成所有配置，不弹出或跳转到 AI world 的任何页面。

- 专业提示词在 RoleHub 编辑页内分两层编辑：`base`（灰色只读区，显示"来自 RoleType：XXX"）+ `specialization`（白色可编辑区），不是在 AgentHub 中编辑再引用。
- 最终生效 prompt 预览 = `base` + `specialization` + `teamProtocol`（Team runtime 注入，灰色只读），三层叠加展示。
- CLI/Tool 选择从本机已检测 CLI 列表选择或直接输入 command path，不从 CliHub 选择。
- Model 选择通过 provider 下拉 + modelId 输入，不从 AI 模式的模型配置选择。
- Tool availability 检测读取系统级（OS 层面）检测结果（`ToolAvailabilityStore`），这是 OS 事实而非 AI 模式数据，但不依赖 AI 模式的 CliHub 数据。

#### ISO-04-C03 MVP 固定六角色

MVP 阶段 RoleType 固定为六个 canonical 类型，RoleHub 不提供"新建 RoleType"入口。

- RoleHub 列表按 RoleType 分组，MVP 固定显示六组。
- 每组下可有多个 RoleProfile（如"高级系统策划"和"初级系统策划"同属系统策划 RoleType）。
- 创建 Team 时每个 Team 每类角色只选一个 Profile。
- `RoleType` 在 schema 中为可扩展 enum，不在 UI 中锁死为"永远六种"。

#### ISO-04-C04 RoleProfile 删除影响

删除或更新 RoleProfile 时，Preview/Impact 只展示 Team world 内受影响的 TeamProject 和 MemberSlot。不展示 AI 模式的任何资源。

### 提案

#### ISO-04-P01 RoleHub 编辑页双栏布局

- 左侧：结构化字段（名称、RoleType、CLI/Tool、Model、Session policy）+ prompt 编辑区（`base` 只读 + `specialization` 可编辑）。
- 右侧：最终生效配置预览（`base` + `specialization` + `teamProtocol` 三层叠加）、变更影响。
- 编辑使用独立页面而非小弹窗，因为内容量超出 dialog 合理面积。

#### ISO-04-P02 D-01 重新定义

原 PRD D-01（RoleHub/AgentHub/CliHub 真源边界）在独立前提下重新定义为：

> **D-01（重新定义）：RoleProfile prompt 真源与复用层次**
> - A. 完全自包含，全文编辑
> - B. 分层：RoleType base + RoleProfile specialization（系统策划推荐，UI/UX 赞同）
> - C. 基于模板，支持参数化

UI/UX 推荐选项 B。这不是引用外部 Hub，而是 Team 内部的分层复用。

### 待确认

#### ISO-04-D01 Tool availability 检测来源

Team RoleHub 的"校验运行配置"步骤需要知道 CLI 是否在本机可用。检测来源是：

- 选项 A：Team 自行实现 CLI 检测（扫描 PATH、检查已知安装路径）。
- 选项 B：读取系统级检测结果（OS 层面 CLI 检测 API，非 CliHub 数据）。
- 选项 C：读取 AI 模式的 CliHub 检测结果（只读）。

**UI/UX 建议**：选项 B。Team 读取系统级检测 API 的结果，这是 OS 层面的事实，不是引用 AI 模式的数据。如果系统级检测 API 尚不存在，可以先实现选项 A 作为 MVP，后续抽取为系统级服务。

---

## TEAM-UIUX-ISO-05 Session 与 MemberSession 界面区分

### 事实

- AI 模式的 Session 通过项目详情页的 Session Index 列表展示，支持 New/Resume Session（`main.tsx` 项目详情区域）。
- Team 的 MemberSession 在工作台会话区展示，绑定 MemberSlot、Session generation 和当前 Task。
- PRD 要求"成员长期会话默认延续；Crash、重启和轮换会话不能让任务历史消失"（UIUX.md 核心体验目标 #5）。

### 约束

#### ISO-05-C01 入口独立

- AI Session 入口：AI 项目详情页 → Project Group → New Session / Resume Session。
- MemberSession 入口：Team 工作台 → 成员栏 → 选择成员 → 会话区。
- 两个入口在各自 world 内，不交叉。

#### ISO-05-C02 列表与呈现独立

- AI Session Index 列表不显示 Team MemberSession。即使两者使用同一 Tool 并在同一物理目录产生会话文件，AI Session Index 应过滤掉 Team-owned 会话。
- Team 工作台会话区不显示 AI 模式的普通 Session。选择某成员后只显示该成员的 MemberSession generations。

#### ISO-05-C03 标识信息不同

| 维度 | AI Session | Team MemberSession |
|---|---|---|
| 标题 | 会话首条消息摘要或 Tool 生成标题 | 成员名 + 角色 |
| 元信息 | Tool 名 + 时间戳 + 消息数 | Session generation 编号 + 当前 Task 编号 |
| 上下文 | 无 Task 关联 | Task Context Strip（任务编号、目标、输入 revision、依赖、验收标准） |
| 状态 | idle / active | 见 ISO-06（ready / running / interrupted / crashed 等） |

#### ISO-05-C04 操作语义不同

| 操作 | AI Session | Team MemberSession |
|---|---|---|
| 开始 | New Session（创建新会话） | 由 Team runtime 自动管理，用户不手动创建 |
| 继续 | Resume（通过 nativeSessionId 继续） | 恢复会话（进程中断后恢复同一逻辑会话） |
| 轮换 | 无 | 轮换会话（创建新 generation，保留旧 generation 只读引用） |
| 查看历史 | 在 Session Index 中浏览 | 查看历史代次（回看旧 generation，不改变当前写入目标） |
| 终止 | 无显式操作 | 无显式操作（由 Team runtime 管理进程生命周期） |

#### ISO-05-C05 Task Context Strip

MemberSession 会话区顶部始终显示 Task Context Strip，包含：

- 任务编号和标题
- 当前 Task 状态
- 输入 revision（绑定的 Artifact/Specification revision）
- 依赖项（前置 Task）
- 验收标准摘要
- "在 TaskBoard 查看"入口

AI Session 没有此组件。这是两者在视觉上的主要区分标志。

### 提案

#### ISO-05-P01 视觉区分标准

即使截图给用户看，也能一眼分辨"这是 AI 会话"还是"这是 Team 成员会话"：

- AI Session 使用现有项目详情的 session row 样式（紧凑行，Tool 图标 + 标题 + 时间戳）。
- MemberSession 在工作台会话区使用独立卡片样式，顶部有 Task Context Strip，左侧有成员 avatar 和角色标识。

### 待确认

#### ISO-05-D01 物理目录重叠时的 Session Index 过滤

如果 AI Project 和 TeamProject 指向同一物理目录，且使用同一 Tool（如 Codex），Tool 原生 Session 文件在磁盘上共存。AI Session Index 如何识别并过滤 Team-owned 会话？

- 需要程序员确认：Team runtime 是否在创建 MemberSession 时标记 nativeSessionId，使 AI Session Index 可以过滤？
- 或者：Team 使用不同的工作目录（如 worktree），从物理上避免会话文件混合？

此问题同时关联程序员 D-07（写并发策略）和 QA 的负向测试。

---

## TEAM-UIUX-ISO-06 MemberSession 状态与错误表达

### 事实

- PRD 要求"进程退出或应用重启后，只要 Tool 支持 Resume，应用应使用 nativeSessionId 恢复同一逻辑 MemberSession"（PRD L163-167）。
- PRD Q-01 要求应用重启后 reconciliation 恢复 native Session 或标记 interrupted（PRD L353）。
- UIUX.md 规定"界面不使用可能被理解为删除历史的 clear"（UIUX.md §4.1 会话区）。
- 现有反馈层级：字段级 → 实体级 → Team 级（Attention）→ 瞬时结果（toast）（UIUX.md §7.1）。

### 约束

#### ISO-06-C01 MemberSession 状态集

MemberSession 在成员栏和会话区使用以下状态集，不使用 AI Session 的状态语义：

| 状态 | 含义 | 视觉表达 |
|---|---|---|
| `ready` | 逻辑会话就绪，可接收任务 | neutral 色 + 就绪图标 |
| `running` | 正在执行 Task | active 色 + 活动指示器 |
| `waiting-user` | 等待用户输入或决策 | attention 色 + 等待图标，产生 Attention |
| `waiting-dependency` | 等待前置 Task 或 Gate | neutral 色 + 等待图标 |
| `interrupted` | 进程或 native session 中断，尚未完成 reconciliation | danger 色 + 中断图标 |
| `crashed` | 进程崩溃，需要恢复 | danger 色 + 崩溃图标，产生 Attention |
| `recovering` | 正在恢复中（reconciliation 进行中） | info 色 + 进度指示器 |
| `stale` | 上游 Artifact/Specification 变更导致输入失效 | attention 色 + stale 图标，产生 Attention |

#### ISO-06-C02 状态不在两个 world 间共享

- MemberSession 状态只出现在 Team world 的成员栏和会话区。
- AI world 的 Session Index 不显示 MemberSession 状态（因为 MemberSession 不出现在 Session Index 中，见 ISO-05-C02）。
- Team world 的 Attention 不出现 AI world 的任何通知。

#### ISO-06-C03 重启后状态表达

应用重启后，尚未完成 reconciliation 的成员显示 `recovering` 或 `interrupted`，不沿用旧的 `running` 状态。

- reconciliation 成功后恢复到正确的 MemberSession 和 generation。
- reconciliation 失败后标记为 `interrupted`，提供"手动恢复"操作。
- 不能在没有 reconciliation 的情况下沿用绿色 running 状态假装一切正常。

#### ISO-06-C04 错误表达位置

MemberSession 错误按严重度分层表达：

| 严重度 | 表达方式 | 示例 |
|---|---|---|
| 需要用户立即处理 | Attention（持久） | 权限请求、UI 拍板、crash 恢复 |
| 需要用户知晓但不阻塞 | 成员栏内联状态 | interrupted、stale input |
| 瞬时结果 | Team world toast | 会话恢复成功、Task 提交成功 |
| 可恢复错误 | 会话区内联错误 + 恢复按钮 | native session 断开 → "恢复会话"按钮 |

不使用 AI world 的 toast 容器显示 Team 错误。不使用 Team 的 Attention 显示 AI world 通知。

### 提案

#### ISO-06-P01 成员栏状态指示器

成员栏每行在成员名右侧显示状态指示器（小圆点或图标），不依赖颜色区分。

- 所有状态同时使用文字标签和图标，满足 WCAG AA 无障碍要求。
- 不使用六种整卡颜色区分角色身份；角色身份用 avatar/chip 表达，状态用指示器表达。

#### ISO-06-P02 会话操作的命名

- 进程中断后恢复：`恢复会话`（Resume Session）。
- 无关新任务或上下文污染时创建新 generation：`轮换会话`（Rotate Session）。
- 查看旧 generation：`查看历史代次`（View History）。
- 不使用 `clear`、`reset`、`delete` 等可能被理解为删除历史的命名。

### 待确认

#### ISO-06-D01 stale input 的用户操作

当上游 Artifact/Specification 变更导致 MemberSession 的 Task 输入失效时，MemberSession 进入 `stale` 状态。用户应该看到什么操作？

- 选项 A：显示"输入已过期，等待 Leader 决定返工范围"，不提供用户操作。
- 选项 B：显示"查看变更影响"按钮，打开 impact 详情。
- 选项 C：自动产生 Attention，用户通过 Attention 了解详情。

**UI/UX 建议**：选项 C + B 组合。自动产生 Attention，Attention 详情中包含"查看变更影响"入口。

---

## TEAM-UIUX-ISO-07 错误与恢复入口及文案

### 事实

- 现有应用使用 Preview/Impact/Conflict 保护写回操作（`docs/ui-patterns.md` "Preview、Impact 与确认"章节）。
- 现有 toast 使用 `aria-live="polite"` + `role="status"`（`docs/ui-patterns.md` "反馈与长操作"章节）。
- UIUX.md 规定"不能用 toast 承载必须处理的决定，也不能用红色表示普通等待前置依赖"（UIUX.md §7.1）。
- PRD 要求"创建失败不能销毁 Team 配置，也不能把部分成功包装成整体成功"（UIUX.md §3.2 创建 Team 向导）。

### 约束

#### ISO-07-C01 反馈通道不跨 world

| 反馈通道 | 归属 | 跨 world 行为 |
|---|---|---|
| Toast | AI world 或 Team world 各自的 toast 容器 | 切换 world 时不带走 toast |
| Attention | Team world 专有 | AI world 不显示 Attention |
| 成员栏状态 | Team world 专有 | AI world 不显示成员栏 |
| 字段级错误 | 当前 world 的当前表单 | 不跨 world |
| 实体级状态 | 当前 world 的当前卡片/行 | 不跨 world |

#### ISO-07-C02 创建 Team 向导的错误处理

- 向导自动保存草稿，支持返回修改。
- 每个成员会话创建逐项显示状态（等待 / 创建中 / 就绪 / 失败）。
- 单个成员创建失败可单独重试，不丢已成功成员和 Team 配置。
- 部分成功不能包装成整体成功：如果有成员创建失败，向导不能显示"创建成功"并隐藏失败项。
- 创建失败不销毁 Team 配置：用户可以修改后重试，或显式放弃。

#### ISO-07-C03 Team 写回操作的保护

Team world 的写回操作（创建 TeamProject、删除 Team、归档、RoleProfile 变更、改派任务等）复用现有 Preview/Impact/Conflict 模式：

- 删除 TeamProject：Preview 展示将丢失的 Feature、Task、Artifact、MemberSession 和 Attention；Impact 展示受影响的成员和关联数据；不自动删除物理目录或 AI Project。
- 改派任务：Preview 展示现有 Attempt、草稿和会话上下文的处理方式。
- RoleProfile 升级：Preview 展示受影响的 TeamProject 和 MemberSlot，不静默改变生效配置。

这些 Preview/Impact dialog 只在 Team world 内显示，不影响 AI world。

#### ISO-07-C04 恢复入口

MemberSession 恢复操作的入口在 Team 工作台会话区：

| 场景 | 入口 | 操作 |
|---|---|---|
| 进程中断 | 会话区内联"恢复会话"按钮 | Resume 同一 nativeSessionId |
| 应用重启后 | 成员栏显示 `recovering` 或 `interrupted` 状态 | 自动 reconciliation 或手动"恢复"按钮 |
| 上游变更导致 stale | Attention 详情 | "查看变更影响" → Leader 决定返工范围 |
| 会话轮换 | 会话区顶部"轮换会话"按钮 | 创建新 generation，旧 generation 转为只读 |

恢复操作不通过 AI world 的任何入口触发。

#### ISO-07-C05 跨 world 弹窗禁令

任何 world 不弹出属于另一个 world 的 dialog、提示或通知。每个 world 的错误、确认、状态和反馈只在自己的 UI 层内表达。

具体禁止场景：

| 编号 | 场景 | 不应发生 |
|---|---|---|
| NEG-CROSS-01 | 用户在 AI world 操作，Team 需要用户决策 | AI world 不弹出 Team Decision Request dialog |
| NEG-CROSS-02 | 用户在 Team world 操作，AI 有 Preview/Impact | Team world 不弹出 AI Preview/Impact dialog |
| NEG-CROSS-03 | Team 成员 crash | AI world 不弹出 crash 恢复 dialog |
| NEG-CROSS-04 | AI 模式有 Hub 更新 | Team world 不弹出更新提示 |
| NEG-CROSS-05 | Team 创建向导进行中 | AI world 不显示向导进度 |
| NEG-CROSS-06 | AI 有 Conflict/Drift | Team world 不显示 Conflict/Drift dialog |
| NEG-CROSS-07 | Team 有未处理 Attention | AI topbar 不显示 Attention badge |
| NEG-CROSS-08 | AI 扫描完成 | Team world 不显示扫描 toast |
| NEG-CROSS-09 | Team 成员完成 Task | AI world 不出现 toast |
| NEG-CROSS-10 | AI CliHub 安装完成 | Team world 不出现安装 toast |

当用户在 world A，而 world B 产生需要用户注意的事件时：world B 的事件进入 B 的内部队列，不跨 world 显示任何 UI 元素，用户切回 world B 时集中展示。

### 提案

#### ISO-07-P01 文案规范

Team world 的错误和恢复文案遵循以下规范：

| 场景 | 建议文案 | 避免文案 |
|---|---|---|
| MemberSession 进程中断 | "会话已中断" | "连接丢失"、"Session error" |
| 恢复会话 | "恢复会话" | "重新连接"、"Retry" |
| 轮换会话 | "轮换会话" | "新建会话"、"Clear" |
| 查看历史 | "查看历史代次" | "历史记录"、"Archive" |
| 上游变更 | "输入已更新" | "数据冲突"、"Version mismatch" |
| 创建成员失败 | "成员 XXX 创建失败" | "部分成功"、"Some errors occurred" |
| 删除 Team | "删除团队" | "清理"、"Remove" |
| 归档 Team | "归档团队" | "暂停"、"Disable" |

所有文案使用中文，技术标识（Session ID、Task ID、nativeSessionId 等）维持原文。

#### ISO-07-P02 Attention 文案结构

每条 Attention 包含三部分：

1. **为什么需要你**：一句话说明需要用户做什么（如"UI 设计等待拍板"、"成员会话崩溃需要恢复"）。
2. **阻塞了什么**：说明当前阻塞的下游（如"Asset Bundle Task 等待设计批准后启动"）。
3. **下一步**：一个主动作按钮（如"查看并拍板"、"恢复会话"）。

Attention 不使用纯颜色传达紧急度，始终配文字和图标。

### 待确认

#### ISO-07-D01 跨 world 系统级异常

如果出现系统级异常（如 SQLite 损坏、磁盘空间不足），两个 world 可能同时受影响。此类异常是否需要一个跨 world 的系统级通知通道？

- 选项 A：不需要。各 world 各自检测并显示自己的错误。
- 选项 B：需要。在 World Selector 或系统托盘显示系统级异常。
- 选项 C：需要。两个 world 各自显示相同的系统级错误提示。

**UI/UX 建议**：选项 C。两个 world 各自检测系统级异常并在自己的反馈通道中显示。不引入新的跨 world UI 层。

---

## 附录 A：PRD/UIUX 需要废弃或标记的条目

以下 PRD/UIUX 条目因"完全独立"决策需要废弃或重写，在标记为 `accepted` 后以本文为准：

| 来源 | 条目 | 处理方式 |
|---|---|---|
| PRD §"同一应用中的两个工作模式"（L22-34） | 品牌位改为模式选择器下拉菜单 | **废弃**。改为 World Selector + 独立顶栏（ISO-01-C01/C02） |
| PRD "TeamProject 必须引用已登记的 Project Group identity"（L44-48） | Team 创建时调用既有 Project 登记能力 | **废弃**。Team 自行管理目录绑定 |
| PRD User-visible Requirement #2（L248） | 用既有 Project Group 创建 TeamProject | **重写**。Team 创建向导选择本地目录 |
| PRD Q-06 工作模式切换（L360） | 切换模式后草稿和导航恢复 | **废弃**。替换为 World Selector 进出后状态恢复 |
| PRD D-01（L397） | RoleHub/AgentHub/CliHub 真源边界 | **重新定义**为 RoleProfile prompt 真源与复用层次（ISO-04-P02）。推荐选项 B（base + specialization 分层） |
| PRD D-10（L401） | 两种模式的关联跳转 | **废弃**。禁止跨入口深链（ISO-03-C01） |
| UIUX.md §2.1 D-10 关联对象直达路径（L35-40） | AI 项目详情提供"打开关联 Team 项目" | **废弃** |
| UIUX.md UX-08（L295） | AI Project Group 行提供打开关联 Team 项目 | **废弃** |
| UIUX.md §9 验收标准第 3 条（L269） | AI 项目详情可直达关联 Team | **废弃** |
| UIUX.md §3.3 RoleHub（L82-92） | 以 D-01 B 方案为设计前提 | **重写**。RoleProfile 自包含（ISO-04） |

## 附录 B：与其他角色的关联点

| 关联角色 | 关联点 | 状态 |
|---|---|---|
| 程序员 | ISO-05-D01：物理目录重叠时 Session Index 过滤方案 | 待程序员确认 |
| 程序员 | 前端状态管理隔离方案（state tree 分离或命名空间） | 待程序员提案 |
| 程序员 | OS 级 ToolAvailabilityStore 抽取（ISO-04-D01） | UI/UX 推荐选项 B（OS 级共享），待程序员确认 |
| 程序员 | RoleProfile 不引用 AgentHub/CliHub 的后端实现 | UI/UX 坚持不引用（ISO-04-C01），待程序员确认 |
| 系统策划 | MVP 固定六角色 + schema 可扩展（ISO-04-C03） | 系统策划赞同 |
| 系统策划 | RoleProfile prompt 分层 base + specialization（ISO-04-C01/P01） | 系统策划推荐，UI/UX 赞同 |
| 系统策划 | D-01 重新定义为 prompt 分层决策（ISO-04-P02） | 系统策划推荐选项 B，UI/UX 赞同，待 Leader 确认 |
| 系统策划 | "向 Leader 提功能"在独立入口下的用户可见性 | 待系统策划确认 |
| 系统策划 | 可选手动关联（跨入口） | UI/UX 拒绝（与 ISO-03 冲突），待 Leader 裁定 |
| QA | UIUX-ISO-01~07 作为验收不变量 | ISO-02 A/B/C 已确认更新；其余待 QA 细化 |
| QA | Session/MemberSession 负向测试场景 | 已初步对齐，待 QA 细化 |
| QA | 跨 world 弹窗禁令 NEG-CROSS-01~10 | 新增（ISO-07-C05），待 QA 纳入测试 |

## 附录 C：验收标准清单

以下为可直接转化为用户可见行为测试的验收标准：

- [ ] AI 顶栏品牌为"AI项目管理"，Hub 链接顺序不变，不含 Team 相关入口。
- [ ] Team 顶栏品牌为"Team项目管理"，导航链接为 `Team项目`、`RoleHub`，不含 AI 相关入口。
- [ ] World Selector 提供两个等权重入口卡片，键盘可操作。
- [ ] 在 AI world 连续返回不到达 Team 页面，反之亦然。
- [ ] 切换 world 后 selection/filter/pin/expanded 完整恢复；draft（Team 侧）独立保留。
- [ ] Team world 每个成员输入框草稿在切换后独立保留。
- [ ] 切换 world 时打开的 dialog 关闭，不冻结；返回后需重新触发操作。
- [ ] Preview/Impact dialog 切换后关闭，返回后重新触发时必须重新获取最新状态（ISO-02-C05）。
- [ ] 跨 world 弹窗禁令（ISO-07-C05）：NEG-CROSS-01 至 10 场景全部不出现跨 world 弹窗或提示。
- [ ] AI world toast 不显示在 Team world 中，反之亦然。
- [ ] AI 项目详情中不存在"打开关联 Team 项目"入口。
- [ ] TeamProject 上下文头中不存在"查看本地项目"入口。
- [ ] AI Session Index 不显示 Team MemberSession。
- [ ] Team 工作台会话区不显示 AI 普通 Session。
- [ ] MemberSession 始终有 Task Context Strip，AI Session 没有。
- [ ] 成员栏状态指示器同时使用文字和图标。
- [ ] 应用重启后未完成 reconciliation 的成员不显示 running 状态。
- [ ] 创建 Team 向导单个成员失败可重试，不丢已成功成员。
- [ ] 删除 TeamProject 前展示 Preview/Impact。
- [ ] Attention 只在 Team world 出现，AI world 不显示 Attention badge。
- [ ] RoleHub 编辑页不弹出或跳转到 AI world 的任何页面。
- [ ] 320px 至 1280px 及 200% zoom 下无关键内容重叠或整页横向滚动。
