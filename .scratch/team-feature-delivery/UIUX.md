---
Status: user-review
Related: ./PRD.md
Last-Updated: 2026-07-13
Review-Round: 1
---

# Team 项目管理 UI/UX 方案

> **评审说明**：本文档整合了 2026-07-13 的多轮讨论结论，供用户审阅。已确认决策标记为 ✓，待确认项标记为 ⏳。

## 1. 定位与目标

本文把 [PRD](./PRD.md) 的 Team 项目管理方向转成可实现的界面与交互方案。

核心体验目标：

1. ✓ **完全独立的双世界**：AI 项目管理和 Team 项目管理是两个独立的"世界"，入口不同、数据独立、互不感知。
2. 用户可以像面对现实团队一样与当前专业成员讨论；Leader 继续负责建任务、分派、改派和推进 Gate。
3. 聊天是协作入口，Task、Artifact、Review、Decision、Defect 和 Gate 才是流程真相。
4. 前置依赖、用户拍板、UI 资产、QA 回归和多角色验收都必须可见、可追溯。
5. 成员长期会话默认延续；Crash、重启和轮换会话不能让任务历史消失。
6. 延续现有导航、卡片、状态、确认和全局反馈语言，不另造一套炫光 AI 控制台。

## 2. 总体信息架构

### 2.1 ✓ 双世界独立入口

应用采用**完全独立的双世界架构**，而非单一模式选择器：

- **AI项目管理世界**：保留 Project、Project Group、Session Index 与现有 Hub 工作流。
- **Team项目管理世界**：独立的 Team 项目、角色、任务、成员会话和交付流程。

两个世界通过 **World Selector（世界选择器）** 进入，用户主动选择进入哪个世界。

#### World Selector 设计

```
┌─────────────────────────────────────────────┐
│           选择工作世界                         │
├─────────────────────────────────────────────┤
│  ┌──────────────────┐  ┌──────────────────┐ │
│  │  AI项目管理       │  │  Team项目管理     │ │
│  │                  │  │                  │ │
│  │  管理本地项目、   │  │  组建团队、分配   │ │
│  │  工具会话和Hub    │  │  角色、管理Feature│ │
│  │  资源             │  │  交付流程         │ │
│  │                  │  │                  │ │
│  │  [ 进入 ]        │  │  [ 进入 ]        │ │
│  └──────────────────┘  └──────────────────┘ │
│                                             │
│  最近访问：                                  │
│  • AI: E:\game-project                      │
│  • Team: game-feature-team                  │
└─────────────────────────────────────────────┘
```

- ✓ 两个入口卡片等权重，无默认选中。
- ✓ 底部显示两个世界的最近访问记录（仅信息展示，非跳转）。
- ✓ 键盘可操作（Tab 切换，Enter 进入）。
- ⏳ **启动行为**：应用启动时是否直接显示 World Selector，还是记忆上次选择？（建议：记忆上次选择，提供显式切换入口）

#### 隔离原则

- ✓ 两个世界**完全独立**：导航栈、草稿、弹窗、toast、状态互不共享。
- ✓ 同一物理目录**可被两个世界使用**，但 UI 层互不感知、不提示、不警告。
- ✓ **禁止跨世界跳转**：AI 项目详情不提供"打开关联 Team 项目"，TeamProject 不提供"查看本地项目"。
- ✓ **禁止跨世界弹窗**：Team 的 Attention、Preview/Impact 不在 AI 世界显示，反之亦然。

### 2.2 Team 模式一级导航

Team 模式只设置两个一级入口：

| 入口 | 用途 |
| --- | --- |
| `Team项目` | 查看、创建和进入 TeamProject；汇总 Attention 与最近活动 |
| `RoleHub` | 配置 RoleProfile（角色提示词、工具、模型） |

不把 RoleHub 追加到 AI 模式六个 Hub 后面，也不把 Attention 做成第三个一级页面。

Team 模式顶栏右侧持续显示 `Attention (n)`。位于 Team 项目列表时，它打开跨 Team 的待处理摘要；位于 TeamProject 内时，它切到该 Team 的工作台 Attention 区。

### 2.3 TeamProject 本地导航

进入 TeamProject 后固定显示 Team 上下文头和五个页签：

1. `工作台`
2. `Feature`
3. `TaskBoard`
4. `产物与决策`
5. `缺陷与验收`

上下文头展示 breadcrumb、Team 名称、绑定的 Project Group、Team 状态、当前 Feature 及阶段。每页只保留一个主操作。

## 3. 一级页面

### 3.1 Team 项目列表

列表顶端复用现有紧凑 toolbar：搜索、状态筛选、`新建 Team 项目`。每个 Team 卡片展示名称与状态、Project Group 路径、成员/缺员、当前 Feature 和阶段、活跃任务、Attention 数、最近活动，以及主操作 `进入 Team`。

默认按“需要处理 → 最近活动”排序。草稿明确显示 `setup` 或 `缺少成员`，不能与可运行 Team 混成同一健康状态。空状态只提供一个主操作，并解释 Team 与普通 AI 项目的区别。

### 3.2 ✓ 创建 Team 向导

采用四步向导，不用塞满配置的长弹窗：

1. **基本信息与工作目录**：Team 名称 + 选择工作目录（通过系统文件夹选择器）。
   - 显示已选路径（只读文本框）。
   - 提供"更改"按钮可重新选择。
   - **不检查**路径是否与 AI Project 重叠（双世界独立，允许同一目录被两边使用）。
   - **不提示**"此路径已被使用"。
2. **选择成员**：从 RoleHub 选择 RoleProfile；必须且只能有一个 Leader。系统策划、程序员、QA 标记"Feature 启动前必需"，数值策划和 UI/UX 标记"按范围需要"。
3. **校验运行配置**：集中展示每名成员最终生效的 CLI、model、权限和 availability；错误贴近对应成员。
4. **确认与创建**：展示影响摘要；成员会话逐项显示 `等待 / 创建中 / 就绪 / 失败`，失败项可单独重试。

向导自动保存草稿并支持返回修改。创建失败不能销毁 Team 配置，也不能把部分成功包装成整体成功。

### 3.3 ✓ RoleHub（自包含配置）

RoleHub 是 Team 世界内的独立资源管理页面，**不引用 AI 模式的 AgentHub、CliHub 或模型配置**。

#### RoleProfile 数据结构

每个 RoleProfile 在 Team SQLite 中自包含存储：

| 字段 | 说明 |
| --- | --- |
| `name` | RoleProfile 显示名称 |
| `roleType` | canonical RoleType（六选一：Leader/系统策划/数值策划/UI-UX/程序员/QA） |
| `prompt.base` | **只读**。RoleType 通用角色提示词（系统提供，不可编辑） |
| `prompt.specialization` | **可编辑**。用户自定义专业扩展（追加到 base 之后） |
| `defaultCliTool` | 默认 CLI/Tool 标识（toolId + command path） |
| `defaultModel` | 默认模型（provider + modelId） |
| `sessionPolicy` | 会话轮换策略 |
| `description` | 角色说明 |
| `capabilities` | 可见能力摘要（由 RoleType 派生，只读） |

**提示词分层设计**：
- `base`：RoleType 通用身份描述（如"你是一个游戏系统策划，负责..."），由系统维护，用户不可编辑。
- `specialization`：用户自定义的专业扩展（如"你擅长 MOBA 类游戏，关注..."），用户可编辑。
- 运行时完整 prompt = `base` + `specialization` + `teamProtocolPrompt`（Team runtime 注入，不可见）。

#### RoleHub 列表页

列表按标准 RoleType 分组，每行展示 RoleProfile 名称、RoleType、CLI/Tool、model、被多少 Team 使用，以及 `编辑 / 复制 / 影响`。

#### RoleHub 编辑页

编辑使用独立页面而非小弹窗。页面双栏布局：

- **左侧**：
  - 结构化字段（名称、RoleType、CLI/Tool、Model、Session policy）。
  - 提示词编辑区：
    - `base` 预览（灰色只读，显示"来自 RoleType：XXX"）。
    - `specialization` 编辑区（白色可编辑文本框）。
- **右侧**：
  - 最终生效配置预览（`base` + `specialization` + `teamProtocol` 三层叠加）。
  - 变更影响（被多少 TeamProject 引用）。

删除、换 Tool 或升级版本复用 Preview / Impact / Conflict 保护。

**Tool availability 检测**：读取系统级（OS 层面）检测结果，不依赖 AI 模式的 CliHub 数据。

## 4. Team 工作台

### 4.1 桌面布局

工作台是全页三栏协作空间，不复用现有 560px 可关闭的项目 Hub side-panel：

| 区域 | 建议宽度 | 内容 |
| --- | ---: | --- |
| 成员栏 | 240px | Leader、专业成员、会话健康、当前任务、Attention 标记 |
| 会话区 | 自适应，最小 640px | 长期会话、Task Packet、消息、产物引用、输入框 |
| 上下文栏 | 320px | 当前任务、依赖、验收标准、Attention、Gate 与恢复操作 |

#### 成员栏

- Leader 固定首位，其他成员按 roster 排列。
- 每行显示成员名、角色、会话状态、当前任务和未处理数。
- 角色身份与任务状态分开表达，不使用六种整卡颜色。
- 选择成员只切换中央工作面，不创建新会话。
- 底部提供 `管理成员`，实际变更继续受 active Attempt 与缺员规则限制。

#### 会话区

顶部显示当前成员、RoleProfile、Tool/model、Session generation 和当前 Task。Task Context Strip 显示任务编号、目标、输入 revision、依赖与验收入口，让用户分清“聊天内容”和“正式任务”。

输入草稿按 MemberSession 独立保存。切换成员、打开 TaskBoard 或 Smart Follow 都不能丢草稿。工具调用和系统事件默认折叠，失败、权限请求和产物提交保持可见。

会话只使用明确动作：

- `恢复会话`：进程或 native session 中断后恢复同一逻辑会话；
- `轮换会话`：无关新任务或上下文污染时创建新 generation；
- `查看历史代次`：回看旧 generation，不改变当前写入目标。

界面不使用可能被理解为删除历史的 `clear`。

应用重启后，尚未完成 reconciliation 的成员显示 `恢复中` 或 `interrupted`，不能沿用旧的绿色运行状态；恢复成功后仍回到同一逻辑 MemberSession 和 generation。

#### 上下文栏

顶部在 `当前任务` 与 `Attention (n)` 间切换：

- 当前任务展示状态、负责人、依赖、输入版本、允许动作、验收标准和 `在 TaskBoard 查看`。
- Attention 说明“为什么需要你”“阻塞了什么”“下一步是什么”，每项只有一个主动作。

Decision Request、UI 拍板、权限请求、Crash、stale input、阻塞缺陷进入持久 Attention。普通成功反馈仍使用现有底部 toast。

### 4.2 Smart Follow

Smart Follow 是“软跟随”：

1. 仅当流程产生唯一且需要用户立即互动的目标成员时自动切换。
2. 输入框有草稿、用户 Pin 当前成员、正在处理弹窗/批准操作时不切换，只新增 Attention。
3. 后台任务开始、普通状态变化、Crash 或权限等待不抢焦点。
4. 自动切换后显示内联说明，如 `已切到系统策划 · 需要确认需求范围`，并提供 `返回 Leader`。
5. 自动切换不移动键盘焦点，也不清空任何成员草稿。

工作台提供 `智能 / 仅 Leader / 手动` 三种偏好。默认建议 `智能`，待 D-11 确认。

## 5. TeamProject 其余页面

### 5.1 Feature

Feature 列表展示范围标签（数值/UI）、阶段、完成度、阻塞缺陷、待决策数和 Gate。主操作命名为 `向 Leader 提功能`，而不是让用户绕过 Leader 直接创建正式 Feature。

该动作切到 Leader 会话，并附结构化需求卡：目标、玩家问题、范围、是否可能含数值/UI、期望结果。Leader 确认后创建正式 Feature 和首个“需求讨论与定稿”任务。

Feature 详情以 `需求 → 评审 → 设计 → 开发 → QA → 验收` 阶段条表达进度。阶段条只负责导航；阶段和完成状态是后端 Gate 计算结果，UI 不能直接改写，也不能通过点击绕过依赖。

### 5.2 TaskBoard

默认采用依赖感知的分组列表/表格，不采用 Kanban：

| 列 | 内容 |
| --- | --- |
| 任务 | ID、标题、TaskType、所属 Feature |
| 指派给 | Member / Role |
| 依赖 | 前置 Task 与阻塞原因 |
| 状态 | backlog、ready、running、review、blocked、done 等 |
| Gate | 是否阻塞下一阶段 |
| 更新 | Attempt、Artifact 和最近时间 |

任务按阶段分组，行可展开查看 Task Packet、输入 revision、验收标准和活动记录。Dependency Graph 可作为后续辅助视图，列表是 MVP 权威视图。

成员不能自行认领或通过拖拽改派。只有 Leader 权限显示 `创建任务 / 分派 / 改派`；改派前展示 Impact，说明现有 Attempt、草稿与会话上下文如何处理。

### 5.3 产物与决策

页面分为 `产物 / 评审 / 决策`：

- 产物：按 ArtifactType 和 Feature 展示版本链、作者、来源 Task、状态与引用关系。
- 评审：展示 reviewer、基于的 revision、结论和待整合意见。
- 决策：展示问题、推荐方案、备选项、影响和最终选择；作答后不可静默改写原请求。

UI Design 使用专门拍板卡。只有指定 UI Design Revision 获批后，UI/UX 才能开始对应 Asset Bundle；资产卡必须反向显示批准它的设计 revision。

### 5.4 缺陷与验收

页面分为 `缺陷 / 测试批次 / 验收矩阵`。缺陷详情直接显示往返链：

`QA 报告 → Leader 分诊并建 Debug Task → 程序员修复 → 原 QA 回归 → 关闭或重开`

Bug 说明与回归结论属于 QA；修复 Attempt 属于程序员；Leader 负责分派和优先级。界面不能把缺陷简单“退给 QA”而丢失修复责任。

验收矩阵固定展示 QA、系统策划、数值策划、UI/UX，并按 Feature scope 标记 `必需 / 条件必需 / 不适用`。每行记录结论、build/artifact revision、验收人和证据，不能只靠颜色。

## 6. 两条关键业务链

### 6.1 UI 设计到资产

1. UI/UX 提交 UI Design revision。
2. 系统策划、程序员、QA 的评审聚合到该 revision。
3. UI/UX 整合并提交用户拍板，产生持久 Attention。
4. 用户批准或要求修改；批准绑定精确 revision。
5. 批准后才解锁 Asset Bundle Task。
6. UI/UX 提交资产，程序员集成，最终由 UI/UX 做一致性验收。

上游设计变更必须显示 stale impact：受影响的 Asset Bundle、开发 Task 和验收由 Leader 决定返工范围。

### 6.2 QA 与程序员往返

1. QA 创建 Defect，附 build、步骤、预期、实际和证据。
2. Leader 分诊并创建/关联 Debug Task，指派程序员。
3. 程序员提交修复 Artifact/commit 与影响说明。
4. 原 QA 收到回归 Attention，在新 build 上给出 pass/fail。
5. fail 时重开原 Defect 并生成下一轮 Debug Attempt，保留完整链路。

## 7. 状态、视觉与反馈

### 7.1 反馈层级

| 层级 | 用途 | 表现 |
| --- | --- | --- |
| 字段级 | 表单缺失、RoleProfile 不可用 | 字段旁错误与恢复动作 |
| 实体级 | Task blocked、Session crashed、Artifact stale | 对应卡片/行内持久状态 |
| Team 级 | 需要决策、权限、拍板、恢复 | Attention |
| 瞬时结果 | 保存、复制、刷新成功 | 现有底部全局 toast |

不能用 toast 承载必须处理的决定，也不能用红色表示普通“等待前置依赖”。

状态语义：`neutral` 用于 draft/backlog/offline；`info` 用于 ready/queued；`active` 用于 running/当前会话；`review` 用于 reviewing/testing；`attention` 用于 needs user/waiting dependency；`danger` 用于 failed/blocking defect；`success` 用于 accepted/passed/done。所有状态同时使用文字和图标。

### 7.2 视觉系统

- 延续 `Inter, "Segoe UI", system-ui`、4px 基线间距、6/8px 圆角、轻边框与现有阴影。
- 路径、Task ID、Session ID 使用现有等宽字体。
- 桌面 toolbar 控件沿用 40px；成员行、主要动作和触摸命中区不小于 44px。
- 使用一致的 Lucide outline 图标，不使用 emoji 或混合风格图标。
- 每页只有一个明显主操作；危险或写回动作继续使用 Preview / Impact / Conflict。

建议 Team 模式使用克制的深紫色 mode accent 区分现有蓝色 AI 模式，只用于模式标记、Team 导航 active、选中/focus 和极浅背景提示。success、warning、danger 不随模式变化；角色色只用于 avatar 或小型 identity chip，不代替任务状态。若不希望引入新颜色，可回退现有 primary blue，见 UX-02。

动效延续现有短时长：普通交互约 120ms，菜单 140–160ms，drawer 180–220ms。Smart Follow 不闪烁、不循环；超过 300ms 的等待显示 progress。遵守 `prefers-reduced-motion`。

## 8. ✓ 双世界隔离规则

AI 项目管理与 Team 项目管理是两个完全独立的世界。以下隔离规则确保用户在两个世界间切换时不会混淆、不会丢失状态、不会看到跨世界的干扰。

### 8.1 状态隔离

每个世界维护独立的 UI 状态包：

| 状态类型 | AI 世界 | Team 世界 | 隔离规则 |
| --- | --- | --- | --- |
| 导航历史 | AI 页面访问栈 | Team 页面访问栈 | 返回操作只在各自栈内后退 |
| 选中项目 | `selectedProjectId` | `selectedTeamProjectId` | 独立状态，互不影响 |
| 搜索/筛选 | 项目列表、Hub 搜索词 | Team 列表、TaskBoard 筛选 | 独立保存，切换世界时恢复 |
| 草稿 | （当前 AI 模式无输入框） | 各成员会话输入框草稿 | Team 草稿按 MemberSession 独立保存 |
| 弹窗/Dialog | AI 世界的弹窗 | Team 世界的弹窗 | 切换世界时**关闭并丢弃**，不保留 |
| Toast 通知 | AI 世界底部 toast | Team 世界底部 toast | 独立显示，切换世界时清空当前 toast |
| 展开状态 | Hub 面板、details/summary | TaskBoard 行、产物版本链 | 独立保存 |

### 8.2 切换世界时的状态处理

**切换到另一个世界时：**
- ✓ 当前世界的弹窗（Preview/Impact/确认框）**关闭并丢弃**。
- ✓ 当前世界的 toast **清空**。
- ✓ 当前世界的草稿、选中项、展开状态**保存到状态包**。
- ✓ 目标世界的状态包**恢复**（包括草稿、选中项、展开状态）。

**关键规则：危险确认过期**
- Preview/Impact/Conflict 等危险确认弹窗在切换世界后关闭。
- 返回原世界后，如果用户重新触发同一操作，系统必须**重新获取最新状态和 Impact**，不能使用切换前的缓存数据。
- 这防止用户在切换世界期间，后台状态变化（如另一成员写回、文件变更）导致过期确认。

### 8.3 禁止跨世界交互

- ✓ **禁止跨世界跳转**：AI 项目详情不提供"打开关联 Team 项目"，TeamProject 不提供"查看本地项目"。
- ✓ **禁止跨世界弹窗**：Team 的 Attention、Preview/Impact 不在 AI 世界显示，反之亦然。
- ✓ **禁止跨世界通知**：Team 成员 crash、Task 完成、Feature 状态变化不在 AI 世界产生任何提示。
- ✓ **禁止跨世界引用**：RoleHub 不引用 AgentHub/CliHub，Team Session 不出现在 AI Session Index。

### 8.4 物理目录重叠

- ✓ 同一物理目录**可被两个世界使用**（AI Project 和 TeamProject 可指向同一目录）。
- ✓ UI 层**互不感知**：不提示"此目录已被另一世界使用"，不警告重叠风险。
- ✓ 两个世界对同一目录的操作**互不阻塞**，冲突由底层工具（如 Git）处理。

## 9. 响应式与可访问性

| 宽度 | 布局 |
| --- | --- |
| `>= 1280px` | 240px 成员栏 + 会话 + 320px 上下文栏，工作区最大约 1680px |
| `1024–1279px` | 成员栏约 208px；上下文改为可开关 inspector |
| `820–1023px` | 成员栏折叠为 icon rail；上下文用 drawer；部分页签收入 `更多` |
| `< 820px` | 单主内容；成员和 Attention 通过抽屉/选择器进入 |
| `< 640px` | 会话优先；TaskBoard 转纵向分组卡片，禁止整页横向滚动 |

可访问性要求：

1. 文字达到 WCAG AA；状态、角色和选中态都配文字/图标。
2. 保留明显 focus ring；使用原生 button、input、select、textarea 和自然 Tab 顺序。
3. 自动切换与 Attention 数量使用节制的 `aria-live="polite"`，不逐 token 播报聊天流。
4. Smart Follow 不抢焦点；dialog/drawer 支持 Esc、focus trap 和关闭后焦点返回。
5. 未来拖拽必须有按钮/键盘等价操作；MVP TaskBoard 不依赖拖拽。
6. 200% zoom 下任务名、角色、状态和主要动作不丢失。

## 10. 可验证验收标准

- [ ] AI 模式原有 Hub 顺序、品牌旁返回槽与 Project/Project Group 操作顺序不变。
- [ ] World Selector 提供两个等权重入口卡片，键盘可操作。
- [ ] ⏳ 应用启动时 World Selector 的行为（直接显示 vs 记忆上次选择）。
- [ ] 在 AI 世界连续返回不到达 Team 页面，反之亦然。
- [ ] 切换世界后所有 UI 状态（selection/filter/draft/expanded）完整恢复。
- [ ] Team 世界每个成员输入框草稿在切换后独立保留。
- [ ] 切换世界时打开的弹窗关闭，不保留；返回后需重新触发操作。
- [ ] Preview/Impact 弹窗切换后关闭，返回后重新触发时必须重新获取最新状态。
- [ ] 跨世界弹窗禁令：Team 的 Attention/Preview/Impact 不在 AI 世界显示，反之亦然。
- [ ] AI 世界 toast 不显示在 Team 世界中，反之亦然。
- [ ] AI 项目详情中不存在"打开关联 Team 项目"入口。
- [ ] TeamProject 上下文头中不存在"查看本地项目"入口。
- [ ] AI Session Index 不显示 Team MemberSession。
- [ ] Team 工作台会话区不显示 AI 普通 Session。
- [ ] MemberSession 始终有 Task Context Strip，AI Session 没有。
- [ ] 成员栏状态指示器同时使用文字和图标。
- [ ] 应用重启后未完成 reconciliation 的成员不显示 running 状态。
- [ ] 创建 Team 向导单个成员失败可重试，不丢已成功成员。
- [ ] 删除 TeamProject 前展示 Preview/Impact。
- [ ] Attention 只在 Team 世界出现，AI 世界不显示 Attention badge。
- [ ] RoleHub 编辑页不弹出或跳转到 AI 世界的任何页面。
- [ ] RoleProfile 提示词分为 base（只读）+ specialization（可编辑）两层。
- [ ] RoleHub 不引用 AgentHub、CliHub 或 AI 模式的模型配置。
- [ ] 创建 Team 向导不检查路径是否与 AI Project 重叠，不提示"路径已被使用"。
- [ ] 320px 至 1280px 及 200% zoom 下无关键内容重叠或整页横向滚动。
- [ ] Team 模式一级导航只有 `Team项目`、`RoleHub`。
- [ ] 草稿 Team 可保存；Feature 启动前缺必需角色会阻塞并创建 Attention。
- [ ] 切换成员沿用当前逻辑会话；各成员输入草稿独立保留。
- [ ] Smart Follow 遇到草稿、Pin 或弹窗时不切换，只产生 Attention。
- [ ] 会话附近可见当前任务、输入 revision、依赖和验收标准。
- [ ] 普通成员看不到认领或改派入口；Leader 改派前显示 Impact。
- [ ] UI Design 未获批准时，Asset Bundle Task 不可 dispatch。
- [ ] QA Defect、Leader 分诊、程序员 Debug、原 QA 回归形成可追溯链。
- [ ] 验收矩阵区分必需、条件必需和不适用，并记录精确证据 revision。
- [ ] Crash 后可恢复；轮换创建新 generation 且旧历史仍可查看。
- [ ] 必须由用户行动的状态不会只显示一次 toast。

## 11. 需要确认的 UI 决策

| 编号 | 当前建议 | 状态 | 需要确认 |
| --- | --- | --- | --- |
| UX-01 | ~~模式选择器~~ → **World Selector**（两个等权重卡片） | ✓ 已确认 | - |
| UX-02 | Team 使用克制的紫色 mode accent，业务状态色不变 | ⏳ 待确认 | 是否引入新模式强调色 |
| UX-03 | 工作台三栏；其余四页使用全宽内容 | ⏳ 待确认 | 成员栏是否要在所有页面常驻 |
| UX-04 | TaskBoard MVP 使用依赖分组列表，不用 Kanban/拖拽 | ✓ 已确认 | - |
| UX-05 | Smart Follow 默认 `智能`，有草稿/Pin 时降级为 Attention | ⏳ 待确认 | 默认是否应改成手动 |
| UX-06 | `向 Leader 提功能` 进入 Leader 会话，由 Leader 创建 Feature | ✓ 已确认 | - |
| UX-07 | Attention 是全局入口 + 工作台右栏，不新增一级页面 | ✓ 已确认 | - |
| ~~UX-08~~ | ~~AI Project Group 行提供 `打开关联 Team 项目`~~ | ✗ 已废弃 | 双世界完全独立，禁止跨世界跳转 |
| UX-09 | World Selector 启动行为（直接显示 vs 记忆上次选择） | ⏳ 待确认 | 建议记忆上次选择 |
| UX-10 | RoleProfile 提示词分层（base 只读 + specialization 可编辑） | ✓ 已确认 | - |
| UX-11 | RoleHub 自包含（不引用 AgentHub/CliHub） | ✓ 已确认 | - |
| UX-12 | 创建 Team 向导不检查目录重叠，不提示"路径已被使用" | ✓ 已确认 | - |
| UX-13 | 切换世界时弹窗关闭并丢弃，返回后需重新触发 | ✓ 已确认 | - |
| UX-14 | 危险确认过期规则（返回后重新获取最新状态） | ✓ 已确认 | - |
| UX-15 | 跨世界弹窗禁令（Attention/Preview/Impact 不跨世界显示） | ✓ 已确认 | - |

---

## 变更摘要

**本次更新（2026-07-13 评审稿）主要变更：**

1. **§2.1 双世界独立入口**：从"模式选择器"改为"World Selector"，明确完全独立架构。
2. **§2.1 隔离原则**：新增跨世界隔离规则（禁止跳转、禁止弹窗、禁止引用）。
3. **§3.2 创建 Team 向导**：从"绑定 Project Group"改为"选择工作目录"，不检查重叠。
4. **§3.3 RoleHub**：从"引用 AgentHub/CliHub"改为"自包含配置"，提示词分层（base + specialization）。
5. **§8 双世界隔离规则**：新增完整章节，定义状态隔离、切换行为、禁止交互、目录重叠处理。
6. **§10 验收标准**：新增 14 条隔离相关验收项。
7. **§11 UI 决策**：标记 8 项已确认、1 项已废弃、4 项待确认。

**已废弃的 PRD/UIUX 条目：**
- PRD §"同一应用中的两个工作模式"（L22-34）：品牌位模式选择器
- PRD "TeamProject 必须引用已登记的 Project Group identity"（L44-48）
- PRD User-visible Requirement #2（L248）：用既有 Project Group 创建 TeamProject
- PRD Q-06 工作模式切换（L360）
- PRD D-10（L401）：两种模式的关联跳转
- UIUX.md §2.1 D-10 关联对象直达路径（L35-40）
- UIUX.md UX-08（L295）：AI Project Group 行提供 `打开关联 Team 项目`
- UIUX.md §9 验收标准第 3 条（L269）：AI 项目详情可直达关联 Team
