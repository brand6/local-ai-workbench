Status: needs-info
Last-Updated: 2026-07-13

# PRD: Team 项目管理与 Feature Delivery

## 当前成熟度

经过两轮跨角色讨论（TEAM-DSN-001~004 研读、TEAM-DISC-001~008 讨论、TEAM-DEC-001~003 决策），以及 GOV-001/QA 回传的技术合同与验收边界，以下事项已明确分为三层：**已批准**、**候选（待技术合同/QA 复核）**和**待决策**。

本文档保持 needs-info，因为候选技术合同（CG-01~CG-07）和待决策项（D-01/D-03~D-08/D-09/D-11、feature flag、RoleProfile 真源、Runtime Spike）仍会改变核心数据结构或运行时边界。在这些问题确认前，不拆 implementation issue，也不直接进入完整实现。

**已批准（用户/Leader 已确认，不可回退）：**

- 数据/入口独立：Team 与 AI 项目管理的数据模型和入口完全独立，TeamProject 不引用 Project/Project Group
- 同一物理目录可重叠：AI 项目与 Team 可指向同一目录，但展示内容不同
- 无跨入口跳转：禁止 AI world 和 Team world 之间的导航链接
- AI Session Index 零污染（目标）：Team session 不进入 AI 模式的 Session Index 和自动项目注册路径。具体实现方案（source 字段、全链路过滤、claim 时序、归属失败口径等）见候选技术合同
- 物理目录级跨域 writer 互斥（目标）：AI 和 Team 对同一目录的写操作必须互斥。具体互斥协议、锁粒度、identity 规范化等见 D-07 和 CG-07
- archive-first：删除 TeamProject 前必须先归档

**候选（技术合同已提出，需程序员/QA 复核后升级为已批准）：**
见下方"候选技术合同"章节。

**待决策（仍可改变核心数据结构或运行时边界的开放问题）：**
- D-01（重定义）：RoleProfile prompt 真源与复用层次。自包含方向是讨论收敛方向，但具体方案待 D-01 确认
- D-03：roster 预组建与缺员补充
- D-04：RoleType 与复数成员
- D-05：默认值、Team override 和版本升级
- D-06：首个 Tool runtime candidate 和 Runtime Spike 判定
- D-07（重定义）：跨 AI/Team 的规范化物理目录写入互斥（具体合同）
- D-08：六角色权限矩阵
- D-09：Team 工作台精确导航和标签（见 UIUX.md，proposed）
- D-11：自动切换策略（见 UIUX.md，proposed）
- feature flag 策略
- RoleProfile 真源（具体方案待 D-01 确认）
- Runtime candidate/Spike 判定

## Problem Statement

当前应用能够按 Project、Project Group 和 Tool 管理本机会话索引、启动或 Resume Session，并通过 SkillHub、AgentHub、McpHub、HookHub、PluginHub、CliHub 等 Hub 管理可复用资源及项目侧启用状态，但还不能模拟一支现实开发团队围绕多个 Feature 长期协作。

单纯增加多个聊天窗口、让成员自由认领任务，或者为每次任务临时创建一个全新会话，都不能形成真实的开发闭环。一个 PVP Feature 通常会经历需求讨论、策划案迭代、跨角色评审、用户决策、UI 设计拍板、资产制作、程序开发、QA 测试、缺陷修复、回归测试和多角色验收。每个阶段都有明确责任人、输入产物、依赖和完成门禁；聊天中的"完成了"不能代替正式任务、版本、缺陷和验收记录。

用户需要的是一个与现有 AI 项目管理**数据/入口完全独立**、但仍可共享 Tool/Hub 基础设施的 Team 项目管理工作模式。

## Product Direction

### 核心决策：完全独立

**已批准：Team 新功能与原有 Project Group 完全独立，入口不同。**

- TeamProject 是独立的顶层实体，不引用任何 Project 或 Project Group。
- Team 拥有自己的工作目录（workingDirectory），由应用管理。
- Team 数据存储在独立的 SQLite 表中，不重定义现有 Project、sessions 或 Hub Binding 表。
- AI 项目管理和 Team 项目管理通过 World Selector 进入，各自维护独立的页面栈、状态和反馈通道。

对原 PRD 的影响：
- 原 PRD 中所有"TeamProject 必须引用 Project Group"的假设已废弃。
- 原 D-02（TeamProject 与 Project Group 数量关系）已废弃。
- 原 D-10（两种模式的关联跳转）已废弃。
- 原架构约束"单一目录真源"已移除，改为"Team 自有 workingDirectory"。

### 同一物理目录可重叠

**已批准：AI 项目与 Team 可指向同一物理目录，但数据模型、入口、展示内容不同。**

- 用户可以在 AI 模式下登记一个 Project（目录 X），同时在 Team 模式下创建一个 Team（workingDirectory = X）。
- 两者在数据层面完全独立：AI 模式展示该目录的 Session Index、Hub 绑定和项目级操作；Team 模式展示 Task、Feature、MemberSession 和协作状态。
- 目录级跨域写互斥：当 Team 有 active write Attempt 时，AI 模式对该目录的写回操作必须等待或拒绝；反之亦然（见 D-07 重定义）。

### 信息架构

Team 模式首版包含两个一级入口：

- Team项目：查看、新建、进入、归档 TeamProject。
- RoleHub：管理可复用 RoleProfile（自包含配置，不引用 AI 模式的 Hub）。

TeamProject 使用全页工作台，不塞入现有项目侧 Hub 的右侧 side-panel。详情视图：

- 工作台：成员、当前长期会话、当前任务和 Attention。
- Feature：功能列表、阶段、依赖和进度。
- TaskBoard：中央任务池和 Task Graph。
- 产物与决策：Artifact Revision、Review Finding、Decision Request。
- 缺陷与验收：Test Campaign、Defect、回归和 Acceptance Gate。

详细的 UI 提案见 [UIUX.md](./UIUX.md)。UI/UX 隔离约束提案见 [UI-Isolation-Constraints.md](./UI-Isolation-Constraints.md)（状态：proposed，未批准草案，非权威输入）。

### Team 创建流程（已更新）

```text
进入 Team项目管理（via World Selector）
→ 新建 TeamProject
→ 输入 Team 名称
→ 指定工作目录（必填，默认 suggest 应用数据目录子目录）
→ 从 RoleHub 选择 RoleProfile（必须恰好一个 Leader）
→ 校验每个角色的 CLI/Tool、模型和本机可用性
→ 创建 Team roster、MemberSlot 和初始 MemberSession
→ 进入 TeamProject 工作台
```

### TeamProject 工作目录

**已批准：Team 自有 workingDirectory，由应用管理。**

- 默认路径：`<app-data>/teams/<team-id>/workspace/`
- 支持用户自定义路径（创建时可选）
- 删除 Team 时工作目录处置需用户确认（保留/删除/备份），默认备份
- 工作目录与 AI Project 重叠时：通过跨域写互斥（D-07）控制

### 跨域写互斥

**已批准目标：物理目录级跨 AI/Team 的 writer 互斥。** 同一物理目录在任一时刻最多有一个 world 持有 active write lock。具体互斥协议、锁粒度、超时、fallback、物理 writer identity 规范化（CG-07）待 D-07 确认。

### 入口隔离

**已批准：无跨入口跳转。** World Selector 是唯一的跨 world 导航节点。

- AI 项目详情中不存在"打开关联 Team 项目"链接或按钮。
- TeamProject 上下文头中不存在"查看本地项目与普通会话"链接或按钮。
- 两个 world 各自维护独立的顶栏、导航和页面栈。

### archive-first

**已批准：删除 TeamProject 前必须先归档。**

- 归档的 TeamProject 保留所有数据（Feature、Task、Artifact、MemberSession 历史），但不可 Dispatch 新 Task。
- 删除 TeamProject 需要 Preview/Impact 确认，展示将丢失的数据。
- 删除 TeamProject 不自动删除工作目录或 AI Project。

## 候选技术合同

以下合同由 GOV-001/QA 回传，需程序员技术复核和 QA 验收复核后才能升级为"已批准"。复核通过前，以下内容为**候选约束**，不是实现合同。

### CG-01: Team session 的稳定复合 identity

**问题：** 仅用 `nativeSessionId` 作 claim 不足以唯一标识 Team session。需要稳定复合 identity。

**候选约束：**
- 至少包含 `tool` + `sourceProfile` + `nativeSessionId` 的复合 identity
- 关联 `teamProjectId` / `memberSessionId` / `attemptId`
- 重复 ID 或 identity 冲突必须 fail closed（拒绝创建、不静默覆盖）
- 实现时需验证 composite key 的唯一性约束

**待程序员确认：** 复合 identity 的具体字段组合、唯一性约束的实现方式。
**待 QA 复核：** 重复 ID 和冲突场景的 fail closed 行为验证。

### CG-02: claim 竞态防护

**问题：** "先创建 session 再抢在 5s poll 前写 claim"存在竞态。Runtime Spike 必须证明 claim 在文件可被 scanner 观察前已建立。

**候选约束：**
- 需要 pre-claim 机制或隔离 source 或 ingestion quarantine
- 候选 Tool 必须在 Runtime Spike 中证明 claim 写入先于 session 文件可见
- 若 Spike 无法证明，候选 Tool 阻塞，直到技术方案补上

**待程序员确认：** pre-claim/隔离 source/quarantine 的具体实现方案。
**待 QA 复核：** Runtime Spike 中 claim 竞态场景的验证步骤。

### CG-03: 全链路域隔离

**问题：** 不能只过滤 `addSessionProjectsForTools` 一个路径。Session 的 ingestion/upsert、incremental/full/restart 扫描、AI list/count/detail/resume API、warning/repair/relocation 全链路都需要域隔离。

**候选约束：**
- 所有 session 读写路径（ingestion、upsert、增量扫描、全量扫描、重启扫描、列表、计数、详情、resume、warning、repair、relocation）必须检查 `source` 字段
- AI 模式的以上所有路径自动过滤 `source = 'team'`
- Team 模式的以上所有路径自动过滤 `source = 'ai-project'`

**待程序员确认：** 全链路受影响路径的完整清单，以及过滤注入点的实现方式。
**待 QA 复核：** 每个路径的正向和负向测试覆盖。

### CG-04: 归属失败口径

**问题：** 普通 legacy AI session 不能被全局误滤；但匹配 active/pending Team launch 的未决 session、重复映射或 registry 不可用时必须隔离并可观察，禁止默认为 AI。

**候选约束：**
- 归属判定失败的 session 进入隔离状态（quarantine），不自动归类为 AI 或 Team
- 隔离 session 在管理界面可见，附带原因（如"可能是 Team session 但 registry 不可用"）
- 禁止静默默认为 AI，也禁止静默默认为 Team
- 归属判定失败不阻塞其他 session 的索引

**待程序员确认：** 归属判定失败的判定逻辑、quarantine 存储和恢复机制。
**待 QA 复核：** 归属失败场景的隔离行为验证，以及 legacy AI session 不被误滤的正向对照。

### CG-05: 正向对照

**问题：** 需要正向对照验证：同 cwd 的 ordinary AI session 仍正常 index/count/resume；Team session 不进入 AI 路径。

**候选约束：**
- 自动化测试覆盖：同 cwd 创建 AI session → 验证 AI Index 中可见、可 count、可 resume
- 自动化测试覆盖：同 cwd 创建 Team session → 验证 AI Index 中不可见、不可 count、不可 resume
- 自动化测试覆盖：切换 world 后，Team Session Index 中 Team session 可见、AI session 不可见

**待 QA 复核：** 正向对照测试用例的具体步骤和判定标准。

### CG-06: backup/restore 拆分

**问题：** Team 元数据与共享工作树的 backup/restore 需要拆分。共享工作树在 restore 未单独授权前不可用。

**候选约束：**
- Team 元数据（SQLite 中的 TeamProject、Feature、Task、Artifact 等）可独立备份和恢复
- 共享工作树（workingDirectory 中的文件）的 restore 需要单独授权
- 反向不变量：AI 操作不改 Team 元数据（备份、恢复、迁移、修复等操作不触及 Team 表）
- 反向不变量：Team 操作不改 AI 元数据（备份、恢复、迁移、修复等操作不触及 AI 表）

**待程序员确认：** backup/restore 的拆分实现方案。
**待 QA 复核：** 反向不变量（AI 操作不改 Team 元数据，Team 操作不改 AI 元数据）的验证。

### CG-07: 物理 writer identity 规范化

**问题：** 物理 writer identity 的路径比较需要覆盖大小写、尾分隔符、`..`、junction/symlink。仅字符串 normalized path 不足以判定两个路径是否指向同一物理目录。

**候选约束：**
- 路径比较必须使用规范化后的物理路径（realpath）
- 覆盖：大小写不敏感（Windows）、尾分隔符标准化、`..` 解析、junction/symlink 解析
- 写锁的 key 使用规范化后的物理路径，不是字符串 normalized path

**待程序员确认：** Windows 平台 realpath 实现方案（junction/symlink 解析的 API 选择）。
**待 QA 复核：** 大小写变体、尾分隔符、`..`、junction 场景下的写锁互斥验证。

## Role Model

### 初始角色目录

首版游戏 Feature Delivery 使用六个互相独立的 canonical RoleType：

| RoleType | 核心职责 | 参与规则 |
| --- | --- | --- |
| Leader | 创建 Feature，拆解、分派、改派和推进任务；协调评审、决策、缺陷和验收；不替代专业角色拍板 | 每个 Team 恰好一个 |
| 系统策划 | 与用户讨论需求；拥有策划案/规则规格；整合跨角色评审；完成功能体验验收 | 交付型 Feature 必需 |
| 数值策划 | 专注单个系统与全局的数值体验、模型、公式、曲线、假设和验证 | 角色独立；只有涉及数值体验时才分配任务并启用数值门禁 |
| UI/UX | 完成交互与视觉设计、整合评审、提交用户拍板；设计获批后继续生成或制作对应 Asset Bundle；完成最终 UI 验收 | 涉及界面时参与 |
| 程序员 | 负责客户端、服务器、编辑器或工具链实现和 Debug；任务用 client、server、full-stack 等 scope 表达，不拆固定客户端/服务器角色 | 交付型 Feature 必需 |
| QA | 早期静态评审、测试策略、测试执行、Defect 报告、回归、关闭或重开 Defect、发布质量判断 | 每个交付型 Feature 必需 |

本轮明确不增加独立的"美术资产"角色。UI/UX 在设计经用户拍板后继续负责资产产出、版本关联、完整性检查和设计一致性验收。

数值策划也不与系统策划合并。即使某个 Feature 不需要数值任务，RoleType 和专业边界仍然存在，只是 Leader 不创建对应任务，也不启用数值验收门禁。

MVP 固定六角色。RoleType 在 schema 中为可扩展 enum，不在 UI 中锁死为"永远六种"。未来扩展 RoleType 时必须同时定义新角色的 workflow capability（Gate 参与、Task 类型、权限矩阵位置）。

### RoleHub 与 RoleProfile

**待决策（D-01 重定义）：RoleProfile prompt 真源与复用层次。** 当前方向为自包含，不引用 AI 模式的 AgentHub、CliHub 或模型配置。具体 prompt 分层方案（base + specialization）待 D-01 确认。

RoleProfile 在 Team world 内管理，预期包含以下字段：

| 字段 | 说明 |
|---|---|
| `name` | RoleProfile 显示名称 |
| `roleType` | canonical RoleType（六选一） |
| `prompt` | 专业角色提示词（真源方案待 D-01 确认） |
| `defaultCliTool` | 默认 CLI/Tool 标识 |
| `defaultModel` | 默认模型 |
| `sessionPolicy` | 会话轮换策略 |
| `description` | 角色说明 |
| `capabilities` | 可见能力摘要（由 RoleType 派生，只读） |

Team runtime 协作协议（Leader/Member 行为规则）由 Team runtime 统一注入，不在 RoleProfile 中编辑。

RoleHub 是 Team 模式的一级导航入口。

### 模型如何扮演不同角色

六个角色不要求六套基础模型权重。成员行为由四层上下文共同决定：

1. 专业角色提示词：系统策划、数值策划、UI/UX、程序员、QA 等专业身份、关注点和交付物。
2. Team runtime 协作协议：Leader/Member 的通用行为、任务读取、提交、等待和汇报规则。
3. TeamProject/Feature 上下文：项目目标、已接受决策、当前 Baseline、相关产物和其他成员。
4. 当前 Task Packet：任务 ID、责任人、依赖、输入版本、验收标准和允许的结构化动作。

Prompt 负责让模型理解角色，但不能单独承担权限和流程正确性。TaskBoard MCP 与后端 workflow policy 必须根据 RoleType、MemberSlot 和当前任务强制限制可执行动作。

## Task and Session Model

### Leader 指派制

中央 TaskBoard 是唯一任务真源。成员自己的 taskBoard 只是按 assignee 过滤的"我的任务"视图，不是独立数据库。

- 只有 Leader 能创建可执行任务、设置或修改 assignee、改派、取消和建立依赖。
- 普通成员不能自行认领公共任务，也不能修改任务归属。
- 成员可以读取自己的任务，开始、阻塞、提交或请求变更，并提交 Review Finding、Decision Request、Artifact 或允许的 Defect 动作。
- QA 发现问题时创建 Defect；Leader 负责 triage，并创建、指派关联 Debug 任务。
- 程序员提交修复和新 Build 后只能标记 ready-for-QA，不能关闭自己修复的 Defect。
- 原 QA MemberSession 收到回归任务，决定关闭或重开 Defect。
- 如未来需要人工灾难恢复，应设计单独、带审计的 break-glass 机制，不能把日常分派权直接开放给所有成员。

任务只有在以下条件同时成立时才可 Dispatch：

- 已指定具体 MemberSlot。
- 所有前置 Task 或 Gate 已完成并接受。
- 分配成员满足 required RoleType/capability。
- 分配成员当前可接收任务。
- 没有 Feature 级 blocker 或写入锁冲突。

### 长期逻辑会话

MemberSlot 和 MemberSession 属于 TeamProject，不属于单个 Task，也不随每个 Feature 临时重建。

- Team 创建时为每个已选成员创建初始逻辑 MemberSession，并尽可能绑定对应 Tool-native Session ID。
- 同一 Feature 内的相关任务默认继续该成员当前 Session generation。
- 跨到无关 Feature、上下文明显污染或用户/Leader 明确要求 fresh context 时，创建新的 generation。
- Session Rotation 保留旧 Session 的只读引用和任务关联，不破坏性清空或重写 Tool-native 历史。
- Task、Artifact、Decision、Defect 和 Acceptance 等权威状态存放在应用 SQLite，不依赖模型上下文记忆。

### Team-session 隔离

**已批准目标：AI Session Index 零污染。** Team session 不进入 AI 模式的 Session Index 和自动项目注册路径。

**具体实现方案为候选（见 CG-01~CG-05），包括但不限于：** session source 字段设计、TeamRuntimeAdapter 写标记、全链路过滤注入点、claim 竞态防护、归属失败口径。在候选合同通过程序员/QA 复核前，以下仅为建议方向，不是实现合同。

### TaskBoard MCP

TaskBoard MCP 用于成员会话与中央工作流之间的结构化交互：

- Leader 创建、分派、改派和查看 Team 状态。
- 成员读取自己的 Task Packet，提交状态、产物、评审、决策请求和 Defect 动作。
- 后端使用 mailbox/event/scheduler 唤醒正确 MemberSession。
- MCP 权限按 TeamProject、MemberSlot、RoleType 和 Task 作用域过滤。
- 重要状态来自 MCP 动作和后端状态机，不从终端文本猜测。

用户与当前成员聊天可以走应用的会话 API；成员之间不需要首版自由 peer-to-peer chat。跨成员协作优先通过 Leader、Task、Review、Decision 和 Artifact 形成可追溯记录。

首版运行时主链路如下：

```mermaid
sequenceDiagram
    participant U as 用户
    participant L as Leader Session
    participant W as Workflow API
    participant D as Dispatcher
    participant R as TeamRuntimeAdapter
    participant M as Member Session
    participant S as SQLite / Event Store

    U->>L: 提出 Feature 或处理 Decision
    L->>W: 创建并指派 Task
    W->>S: 校验权限、依赖并持久化
    W->>D: 发布 dispatchable event
    D->>R: 唤醒指定 MemberSlot
    R->>M: Resume Session + Task trigger
    M->>W: 通过 TaskBoard MCP 读取和提交
    W->>S: 原子更新 Task / Artifact / Defect
    W-->>U: 会话事件、TaskBoard、Attention
```

## Feature Delivery Workflow

首版使用固定 game_feature_delivery_v1，不先建设通用 DAG 编辑器。

### PVP 参考流程

1. 用户在 Leader 会话提出"完成一个 PVP 功能"。
2. Leader 在当前 TeamProject 中创建 Feature，并创建首个"需求讨论和定稿"任务，指派给系统策划。
3. 网页 Smart Follow 到系统策划的长期会话；用户与系统策划共同形成 Specification Revision v1，其中包含必要的界面方向。
4. Leader 创建并行评审任务，分别指派给数值策划、UI/UX、程序员和 QA。没有数值范围时不创建数值任务。
5. 系统策划整合 Review Finding；需要取舍的内容形成结构化 Decision Request 交给用户决定；完成后发布新的 Revision 和 Baseline。
6. 涉及 UI 时，UI/UX 基于 Baseline 产出 UI Design。系统策划、程序员和 QA 分别从规则一致性、实现可行性和可测试性角度评审，UI/UX 整合后提交用户拍板。
7. 用户批准 UI Design 后，UI/UX 才生成或制作 Asset Bundle。每个 Asset Bundle 必须绑定批准它的 UI Design Revision。
8. Leader 创建程序开发任务。非 UI 逻辑可在 Baseline 后并行；UI 集成必须等待所需设计和资产被接受。
9. 程序员提交具体 Build、commit、patch 或其他实现产物，不能只把任务标记完成。
10. QA 对具体 Build 执行同一个 Test Campaign。发现问题后创建 Defect，由 Leader 创建并分配 Debug 任务。
11. 程序员提交修复 Build，任务回到原 QA MemberSession 回归；QA 关闭或重开 Defect，形成可重复的 QA ↔ 程序往返。
12. 所有阻塞 Defect 关闭后进入验收：QA pass 必需；系统策划完成功能验收；有数值范围时数值策划验收；有 UI 范围时 UI/UX 完成设计、资产和最终实现验收。
13. 任一验收失败时保留历史记录，由 Leader 创建关联 Defect 和新的 Debug 任务；只重新打开受影响的 Gate。
14. 所有必需 Gate 通过、没有阻塞 Defect、没有未决阻塞 Decision Request 后，Feature 才能完成。

### Artifact 与 Gate

Specification、UI Design、Asset Bundle、数值配置、Build、Test Report、Patch、Commit 等都使用 Artifact Revision：

- 下游任务绑定精确 Revision，不依赖可变的"最新版本"。
- 产物 owner 负责整合评审并发布新 Revision；评审者提交 Finding，不并发改写同一真源。
- 新 Revision 使下游输入失效时，系统标记 consumer stale，并要求 impact resolution。
- Submitted 与 Accepted 是不同状态。
- Feature、Task、Review、Decision Request、Defect、Test Campaign 和 Acceptance Gate 使用各自生命周期，不用一个通用 waiting/debug 状态承载所有含义。

## User-visible Requirements

1. 用户通过 World Selector 进入 AI项目管理 或 Team项目管理，两个 world 各自维护独立的页面栈和状态。
2. 用户创建 TeamProject 时指定工作目录，不需要预先登记 AI Project。
3. 用户可以在 RoleHub 一处看到并配置角色的提示词、默认 CLI/Tool 和模型。
4. Team 保存为 draft 前必须校验恰好一个 Leader，以及所选 Tool/模型的支持和本机 availability；Feature 离开 planning 前必须校验该 workflow 和 Feature scope 所需的全部角色。
5. Team 创建后，每个成员拥有可识别、可继续、可轮换的长期逻辑会话。
6. 用户向 Leader 提出 Feature 后，Leader 创建 Task Graph 并为每个可执行 Task 标记具体 assignee。
7. 普通成员不能 claim、assign 或 reassign 任务。
8. 前置 Task 或 Gate 未接受时，后置任务不能 Dispatch。
9. 首个需要用户参与的交互 Task 可以自动切换到对应成员；后台任务不能反复抢占焦点。
10. 自动切换不得丢失草稿、关闭 modal、破坏 selection 或覆盖用户 pin 的会话。
11. Attention Inbox 持久展示用户决策、权限、Crash、Blocker 和待拍板事项。
12. 数值任务和数值验收按 Feature 范围条件启用，但数值策划始终保持独立专业角色。
13. UI Design 必须经过专业评审和用户拍板，之后 UI/UX 才能生成或制作资产。
14. QA Defect 必须经过 Leader triage、程序 Debug 和原 QA 回归，程序员不能自关 Defect。
15. Feature 完成必须由后端门禁确定，Leader Prompt 不能绕过必需验收。
16. 应用重启后，TeamProject、Feature、Task、MemberSession 链接和等待中的 Attention 可以恢复，或显式进入 interrupted，不能假装仍在运行。
17. Team execution 不得静默 Apply Hub 资源、重写 Tool-native Session 历史或绕过项目写回的 Preview、Impact、Backup、Conflict、Drift 和 Unmanaged File 边界。
18. AI Session Index 不显示 Team-owned session；Team Session Index 不显示 AI session。
19. AI world 中不存在导航到 Team world 内部页面的链接或按钮，反之亦然。

## Domain Model

```mermaid
flowchart TD
    TP["TeamProject"] --> WD["workingDirectory"]
    RP["RoleProfile"] --> MS["MemberSlot"]
    TP --> MS
    MS --> SES["MemberSession (source: team)"]
    TP --> F["Feature"]
    F --> T["Task Graph"]
    T --> A["Task Attempt"]
    F --> AR["Artifact Revision"]
    F --> R["Review Finding"]
    F --> DQ["Decision Request"]
    F --> DF["Defect / Test Campaign"]
    F --> AG["Acceptance Gate"]
    MS --> A
```

核心实体：

- TeamProject：名称、workingDirectory、状态、roster、创建/归档信息。**不引用 Project 或 Project Group。**
- RoleType：六个 canonical 角色及稳定的 workflow capability。
- RoleProfile：RoleHub 中的可复用配置（真源方案待 D-01 确认）。
- MemberSlot：TeamProject 中一个具体成员实例，绑定 RoleProfile 和 effective runtime config。
- MemberSession：MemberSlot 的逻辑会话 generation、nativeSessionId、source='team'、runtime state 和恢复信息。
- Feature：一个交付目标及其阶段、完成规则、活动历史。
- Task / TaskAttempt：计划与每次具体执行，记录 assignee、输入版本、Session、结果和 retry lineage。
- ArtifactRevision、ReviewFinding、DecisionRequest、TestCampaign、Defect、AcceptanceGate：结构化交付与门禁记录。

## Architecture Direction

### 架构驱动与硬约束

- 本地优先：首版运行在本机 Windows、Node/TypeScript、SQLite 和本地 CLI/Tool 环境中，不依赖远程 SaaS。
- **数据独立**：Team 数据存储在独立的 SQLite 表中，不重定义现有 Project、sessions 或 Hub Binding 表。TeamProject 不引用任何 Project 或 Project Group。
- 所有权隔离：应用拥有 Team workflow 数据，但不拥有或改写 Tool-native Session 历史。
- 会话连续：成员身份和逻辑 Session 跨相关任务持续，进程退出或应用重启后仍需可恢复或显式 interrupted。
- 确定性治理：Leader 指派、依赖、角色权限和验收 Gate 必须由后端强制，而不是依赖 Prompt 自觉。
- 渐进式 Tool 支持：首版只验证一个受控 TeamRuntimeAdapter，不能把现有 launch/resume terminal 能力等同于 Team runtime 能力。
- **跨域写互斥**：物理目录级跨 AI/Team 的规范化 writer 互斥（D-07 重定义，待确认具体合同）。
- **Team-session 隔离**：Team session 标记 source='team'，全链路域隔离（CG-03）。
- **跨入口零耦合**：AI world 和 Team world 之间无跨入口深链。

### 方案比较

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| Project Group 内增加 Team 按钮 | 已被用户否决——完全独立 | 不采用 |
| 同一应用增加 Team项目管理（共享 Project 真源） | 已被用户否决——完全独立 | 不采用 |
| 同一应用增加 Team项目管理（完全独立） | 独立数据、独立入口、独立工作目录，共享 Tool/Hub 基础设施 | **当前选定方向** |
| 独立第二个应用或第二套后端 | 边界最硬，但会复制 Tool、Hub、SQLite 和本地扫描逻辑 | 首版不采用 |

### 持久化、迁移与回滚

- Team 能力使用新增 SQLite 表和独立 API，不重定义现有 Project、sessions 或 Hub Binding 表。
- TeamProject 不保存 Project Group identity 引用（已废弃）。
- **feature flag 策略**（待决策）：首版可在 feature flag 后；关闭 Team 模式不应影响 AI项目管理。
- 数据迁移应为 additive。若 runtime POC 失败，可以隐藏 Team 入口并保留/导出 app-owned Team 数据，不改写 Tool-native 会话。
- 删除 TeamProject 前必须先归档。删除时需 Preview/Impact 确认，不自动删除工作目录或 AI Project。
- **backup/restore 拆分**（见 CG-06）：Team 元数据与共享工作树的 backup/restore 拆分；反向不变量：AI 操作不改 Team 元数据，Team 操作不改 AI 元数据。

## Quality and Testing Decisions

- 使用 deterministic fake member runtime 验证 Task Dispatch、Member 状态、提交、阻塞、Crash、权限、Decision、Defect 和 retry。
- 状态机测试分别覆盖 Feature、Task、Review、Decision Request、Test Campaign、Defect 和 Acceptance Gate，再覆盖组合流程。
- 权限测试必须证明普通成员无法 claim、assign、reassign、更新他人任务或绕过 Gate。
- 依赖测试覆盖串行、并行 fan-out、fan-in、条件分支、waiver、stale input、取消和改派。
- Session 测试覆盖初始创建、同 Session 第二次任务、fresh-context rotation、旧 generation 保留、Crash、Resume 和应用重启。
- 跨 world 隔离测试：跨 world 弹窗禁令、AI Session Index 不显示 Team session、Team Session Index 不显示 AI session。
- **Team-session 隔离测试**：创建 Team session 后等待 6 秒（超过后台轮询间隔），确认 `projects` 表未新增记录（CG-05 正向对照）。
- **全链路域隔离测试**（CG-03）：验证所有 session 读写路径（ingestion、upsert、增量/全量/重启扫描、列表、计数、详情、resume、warning、repair、relocation）的域过滤。
- **归属失败测试**（CG-04）：验证归属判定失败的 session 进入隔离状态，不自动归类，界面可见。
- **claim 竞态测试**（CG-02）：Runtime Spike 必须包含 claim 竞态场景验证。
- **物理 writer identity 测试**（CG-07）：验证大小写变体、尾分隔符、`..`、junction/symlink 场景下的写锁互斥。
- QA 测试覆盖 Test Campaign 跨 Build 保留、Defect 创建、Leader Debug 分派、程序修复、原 QA 回归、关闭、重开和再次修复。
- Ownership 回归必须证明 Team 不修改 Session Index 真源，不静默 Apply Hub，不把普通工作产物注册为 Hub Managed File，不绕过 Preview/Conflict。
- PVP 端到端场景覆盖需求讨论、并行评审、用户决策、UI 拍板和资产、程序实现、QA Defect、Debug、回归、条件验收和完成。
- Fake runtime 通过后，必须在 Windows 上对首个支持 Tool 做真实验收。

高优先级质量场景：

| 场景 | 触发与环境 | 系统响应 | 可判定结果 |
| --- | --- | --- | --- |
| Q-01 应用重启恢复 | 本地 Windows；一个 Attempt 运行、一个 Task 已排队时重启应用 | reconciliation 读取 SQLite 与 Tool runtime，恢复 native Session 或标记 interrupted | 每个 Task 最多产生一个有效 Attempt；重启前后 nativeSessionId 关联不丢失 |
| Q-02 并行评审与写入隔离 | 两个只读评审可执行，同时一个写 Task 等待同一工作目录 | 评审并行；写 Task 服从跨域写互斥（D-07） | 任一时刻该物理目录的 active write Attempt 数不超过 1 |
| Q-03 RoleProfile 升级 | 活跃 Team 使用旧版本时发布新 RoleProfile | 按 D-05 的版本策略保持 effective config 或请求显式升级 | 当前 MemberSession 的 prompt/tool/model 组合不静默改变 |
| Q-04 UI 设计变更 | 已有 UI Design、Asset Bundle 和实现输入后发布新 Design Revision | 计算 impact，并把受影响 consumer 标记 stale | 所有引用旧设计的未完成 Asset/Integration/Gate 都有明确 stale 或 unaffected 结果 |
| Q-05 Defect 权限闭环 | QA 对具体 Build 报告 Defect | Leader triage/创建 Debug，程序员提交修复，原 QA 回归 | QA 不获得 Debug assignee 修改权；程序员关闭 Defect 的请求被拒绝 |
| Q-06 Team-session 不污染 AI 项目 | 创建 Team session 且 cwd 在 Team 工作目录下 | 6 秒后 projects 表未新增记录；AI Session Index 不显示该 session | projects 表新增记录数为 0；AI Session Index 中该 session 不可见 |
| Q-07 正向对照 | 同 cwd 创建 ordinary AI session | AI Session Index 正常显示、可 count、可 resume | AI session 不受 Team session 过滤影响 |
| Q-08 跨 world 弹窗禁令 | 用户在 AI world，Team 产生需要用户决策的 Attention | Team Attention 进入 Team 内部队列，AI world 不弹出任何 dialog | AI world UI 中无任何 Team 相关弹窗、toast 或 badge |
| Q-09 目录重叠写互斥 | Team 有 active write Attempt，用户尝试在 AI 模式对该目录做写回 | AI 写回被拒绝或排队，提示"目录被 Team 锁定" | 重叠目录下同一时刻只有一个 world 持有写锁 |
| Q-10 归属失败隔离 | 归属判定失败的 session（如 registry 不可用） | session 进入隔离状态，界面可见原因，不自动归类 | 隔离 session 不进入 AI Index 也不进入 Team Index；legacy AI session 不误隔离 |

## Delivery Plan

这里是成熟度与纵向交付顺序，不是可直接领取的 issue 列表。

1. 产品与领域决策：确认 D-01（prompt 分层）、D-03、D-04、D-05、D-08；为 D-06 选择首个 POC candidate。
2. Runtime Spike：对首选 Tool 做有时间盒的受控 POC；Spike 中必须覆盖 CG-02（claim 竞态防护）和 CG-07（物理 writer identity 规范化）。通过判定阈值后接受 D-06，失败则记录证据并切换 fallback。
3. 第一条端到端切片：用 fake runtime 贯通 RoleProfile 选择、TeamProject 创建、workingDirectory、MemberSlot/初始 MemberSession、用户向 Leader 提 Feature、Leader 分派需求 Task、系统策划提交第一版 Artifact。
4. 评审与决策垂直切片：并行 Review、fan-in、Decision Request、用户选择和 Specification Baseline 全链路可观察。
5. 实现与 QA 垂直切片：程序提交 Build，QA 报告 Defect，Leader 分派 Debug，程序修复，原 QA 回归并通过必需 Gate。
6. 条件专业垂直切片：加入数值范围/验收，以及 UI Design 评审、用户拍板、UI/UX Asset Bundle、集成和最终 UI 验收。
7. 可靠性切片：重启 reconciliation、Attention、stale impact、取消、跨域写互斥、清理 Preview、Team-session 隔离测试、全链路域隔离测试、跨 world 隔离测试、正向对照测试、backup/restore 拆分测试、真实 Windows E2E。
8. 后续扩展：更多 Tool runtime、同角色多成员、worktree/merge queue、可复用 Team Blueprint、配置化 workflow 和全局观测。

### Runtime Spike 边界与判定

Runtime Spike 的成功标准不是"几个 CLI 窗口一直开着"，而是应用能识别每个 MemberSlot 的原生会话、向正确会话投递 Leader 指派任务、收到结构化结果，并在同一 Session 上重复一轮。

- 当前建议的 timebox 是每个 candidate 最多 2 个工程日；正式 issue 创建时可由维护者调整。
- 固定创建两个 MemberSlot A/B，并分别建立不同 nativeSessionId。
- 按 A1、B1、A2、B2 顺序执行四次 Leader-assigned dispatch；A2/B2 必须分别沿用 A/B 的 nativeSessionId。
- 错投到另一 MemberSlot 的次数必须为 0，重复创建有效 Attempt 的次数必须为 0。
- 在四次 dispatch 中至少覆盖一次成员进程退出后 Resume，以及一次应用重启后的 reconciliation。
- 至少一个 Tool approval/permission 事件必须由 runtime 结构化上报到网页。
- 普通 Member 尝试 claim、assign 或 reassign 时必须收到结构化 permission denied。
- 每次 Task submission 必须通过 TaskBoard MCP 形成结构化状态和产物引用。
- **CG-02 要求**：Spike 必须证明 claim 在文件可被 scanner 观察前已建立；若无法证明，候选 Tool 阻塞。
- **CG-07 要求**：Spike 必须验证物理 writer identity 的规范化路径比较。
- 任一关键阈值失败时，该 candidate 不得成为首版 TeamRuntimeAdapter；记录失败假设后切换 D-06 中的 fallback。

## Open Decisions

### 已废弃

| ID | 原内容 | 废弃原因 |
| --- | --- | --- |
| ~~D-02~~ | TeamProject 与 Project Group 的数量关系 | 用户批准完全独立，TeamProject 不再引用 Project Group |
| ~~D-10~~ | 两种模式的关联跳转 | 用户批准无跨入口跳转 |

### 已批准

| ID | 内容 | 来源 |
| --- | --- | --- |
| AD-01 | Team 与 Project Group 完全独立（数据/入口独立） | TEAM-DISC 第 1 轮用户批准 |
| AD-02 | World Selector 双入口 | TEAM-DISC 第 2 轮 |
| AD-03 | 无跨入口跳转 | TEAM-DISC 第 2 轮 |
| AD-04 | Team 自有 workingDirectory（默认 app-data 子目录，支持自定义路径） | TEAM-DISC 第 2 轮 |
| AD-05 | 同一物理目录可重叠（AI 展示原内容，Team 展示任务状态） | TEAM-DEC-001~003 |
| AD-06 | Team-session 隔离（source='team'，AI Session Index 不污染） | TEAM-DISC 第 2 轮 + QA 质询 |
| AD-07 | archive-first（删除前必须先归档） | TEAM-DISC 第 2 轮 |
| AD-08 | 跨域写互斥（物理目录级跨 AI/Team 的规范化 writer 互斥） | TEAM-DISC 第 2 轮，具体合同待 D-07 确认 |
| AD-09 | MVP 固定六角色（RoleType 可扩展） | TEAM-DISC 第 1 轮 |
| AD-10 | Team ownership 必须先于所有 scanner 路径生效 | GOV-001/QA 回传 |

### 候选（待技术合同/QA 复核）

| ID | 内容 | 来源 |
| --- | --- | --- |
| CG-01 | Team session 的稳定复合 identity（tool + sourceProfile + nativeSessionId） | GOV-001/QA 回传 |
| CG-02 | claim 竞态防护（pre-claim/隔离 source/ingestion quarantine） | GOV-001/QA 回传 |
| CG-03 | 全链路域隔离（ingestion/upsert/scan/list/count/detail/resume/repair/relocation） | GOV-001/QA 回传 |
| CG-04 | 归属失败口径（隔离不自动归类，禁止默认为 AI） | GOV-001/QA 回传 |
| CG-05 | 正向对照（同 cwd AI session 正常，Team session 不进入 AI） | GOV-001/QA 回传 |
| CG-06 | backup/restore 拆分（Team 元数据与共享工作树分离；反向不变量） | GOV-001/QA 回传 |
| CG-07 | 物理 writer identity 规范化（覆盖大小写/尾分隔/../junction/symlink） | GOV-001/QA 回传 |

### 待决策

| ID | 需要确认 | 选项与当前推荐 | 影响 |
| --- | --- | --- | --- |
| D-01（重定义） | RoleProfile prompt 真源与复用层次 | A. 完全自包含；B. 分层 base+specialization（推荐）；C. 基于模板 | RoleProfile schema、编辑体验、多 Profile 间复用 |
| D-03 | roster 预组建与缺员补充 | A. 预组建六角色；B. 用户选择，缺员时补充或缩小范围（推荐）；C. Leader 经批准创建新成员 | 条件数值/UI 流程、会话创建、Feature 可启动性 |
| D-04 | RoleType 与复数成员 | A. 每类永远一个；B. schema 支持多个，MVP UI 每类一个（推荐）；C. 首版动态多成员 | assignee identity、权限、会话归属 |
| D-05 | 默认值、Team override 和版本升级 | A. 实时影响；B. 绑定版本/effective snapshot（推荐）；C. 完整复制独立编辑 | 可复现性、审计、Session 一致性 |
| D-06 | 首个 Tool runtime candidate 和 Runtime Spike 判定 | A. Codex app-server POC（推荐）；B. Claude structured runtime；C. 通用 PTY | 指令注入、MCP、流式事件、approval、恢复和 Windows 稳定性 |
| D-07（重定义） | 跨 AI/Team 的规范化物理目录写入互斥 | 已批准方向（跨域互斥）；待确认：互斥协议、锁粒度、超时、fallback | 实现细节见 CG-07 物理 writer identity 规范化 |
| D-08 | 六角色权限矩阵 | Prompt 说明 + server policy enforcement；逐项确认各角色对 DecisionRequest、Defect、Review、Artifact、Gate、waiver、request-task 权限 | Role prompt、MCP tool exposure、后端 policy |
| D-09 | Team 工作台精确导航和标签 | 工作台、Feature、TaskBoard、产物与决策、缺陷与验收 | 见 UIUX.md（proposed） |
| D-11 | 自动切换策略 | 默认 Smart Follow，只跟随需要用户交互的唯一后继；允许 pin、关闭自动跟随 | 见 UIUX.md（proposed） |
| - | feature flag 策略 | 待决策 | 首版可放在 feature flag 后 |
| - | RoleProfile 真源 | 自包含方向已定，具体方案待 D-01 确认 | RoleProfile schema |

### 可延后

- 多 Tool 平权和所有 CLI 的统一会话渲染。
- 通用 DAG 编辑器、任意 workflow 和动态自治 roster。
- 同一 MemberSlot 同时执行多个 active Task。
- 每成员 worktree、自动 merge 和冲突解决。
- 远程多用户、鉴权、组织级资源和费用预算。
- 自由 peer-to-peer 聊天。
- 内置统一美术生成 provider；首版只要求 UI/UX 能提交、版本化、评审和验收 Asset Bundle。
- 完整 Team Blueprint 市场、导入和更新。

## Reference Project Lessons

### AionUi

[AionUi](https://github.com/iOfficeAI/AionUi) 的可借鉴点是"两层角色"：

- 专业 Assistant Profile 保存 rules、模型、Skill、MCP 等专业配置。
- Team runtime 再叠加通用 lead/teammate 协作规则。
- 每个成员拥有独立 slot 和 conversation。
- Team 内任务和消息通过 Team MCP、mailbox 和 scheduler 传递。

本项目可以复用"专业 Profile + 通用 Team 协议 + 独立会话 + MCP"的结构，但不照搬普通成员可创建任务或修改 owner 的权限。本项目坚持 Leader 指派制。

### SpectrAI

[SpectrAI](https://github.com/wei9966/SpectrAI) 的公开实现说明了另一种相同方向：角色由 Prompt、provider/model、独立 Session 和 MCP 权限过滤共同形成。其公开代码中的自认领式任务模型不符合本项目的 Leader 分派规则；较新的 Teams 描述也不能替代本项目自己的后端权限与状态机合同。

### 综合结论

"让模型扮演六个角色"本身是低到中等难度；真正需要工程验证的是：

- 如何在不同 Tool 中稳定注入角色与 Team 协议。
- 如何创建、识别、Resume 和轮换各成员原生 Session。
- 如何从 Leader 分派自动唤醒正确成员。
- 如何用后端权限、依赖和 Gate 防止 Prompt 越权。
- 如何在应用重启和进程退出后恢复，不重复执行或丢失责任链。

因此，首个 Runtime POC 应早于完整 UI 和通用多 Tool 抽象。