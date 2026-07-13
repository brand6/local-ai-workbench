---
Status: proposed (需同步更新)
Related: ./PRD.md, ./UI-Isolation-Constraints.md
Last-Updated: 2026-07-13

> **同步状态：** PRD.md 已更新为 accepted，以下 UIUX.md 条目因"完全独立"决策已废弃或需重写：
> - §2.1 D-10 关联对象直达路径（L35-40）：**已废弃**（无跨入口跳转）
> - UX-08（L295）：**已废弃**（无跨入口跳转）
> - §9 验收标准第 3 条（L269）：**已废弃**（无跨入口跳转）
> - §2.3 上下文头"绑定的 Project Group"（L65）：**已废弃**（Team 独立后不再绑定）
> - §3.1 Team 卡片"Project Group 路径"（L71）：**已废弃**
> - §3.2 创建向导步骤 1"绑定项目"（L79）：**已废弃**（改为指定工作目录）
> - §3.3 RoleHub 以 D-01 B 方案为前提（L82-92）：**已废弃**（改为 RoleProfile 自包含）
> 权威合同以 PRD.md 为准。本文档在同步更新前仅作建议参考。
---

# Team 项目管理 UI/UX 方案

## 1. 定位与目标

本文把 [PRD](./PRD.md) 的 Team 项目管理方向转成可讨论的界面与交互方案。当前状态为 `proposed`；PRD、accepted decision 和后续 issue 仍是实现合同。

核心体验目标：

1. 用户始终知道自己在 `AI项目管理` 还是 `Team项目管理`，不会把普通会话误当 Team 流程。
2. 用户可以像面对现实团队一样与当前专业成员讨论；Leader 继续负责建任务、分派、改派和推进 Gate。
3. 聊天是协作入口，Task、Artifact、Review、Decision、Defect 和 Gate 才是流程真相。
4. 前置依赖、用户拍板、UI 资产、QA 回归和多角色验收都必须可见、可追溯。
5. 成员长期会话默认延续；Crash、重启和轮换会话不能让任务历史消失。
6. 延续现有导航、卡片、状态、确认和全局反馈语言，不另造一套炫光 AI 控制台。

## 2. 总体信息架构

### 2.1 双工作模式

顶栏左侧品牌位改为显式的工作模式选择器：

- `AI项目管理`：保留 Project、Project Group、Session Index 与现有 Hub 工作流。
- `Team项目管理`：进入 Team 项目、角色、任务、成员会话和交付流程。

选择器使用图标、模式名和下拉箭头，菜单项同时显示一句用途说明。两个模式分别记住上次访问位置；切回后恢复页面、筛选和已选项目。

品牌旁的固定返回槽继续保留，避免导航跳动。AI 模式现有 Hub 顺序不变：`CliHub / PluginHub / SkillHub / AgentHub / McpHub / HookHub`。

除模式选择器外，还需要保留 D-10 的关联对象直达路径：

- AI 项目详情的 Project Group 操作区显示 `打开关联 Team 项目`；点击后切换到 Team 模式，并直接进入该 Project Group 唯一关联的 active TeamProject。
- TeamProject 上下文头在 Project Group 路径旁显示 `查看本地项目与普通会话`；点击后切换到 AI 模式，并定位到同一个 Project 与 Project Group。
- 这两个动作是关联导航，不创建 Project、Team 或 Binding，也不触发 Writeback。
- 没有关联 Team 或出现多个候选时不能静默猜测；空态入口与候选选择方式受 D-02 最终决定约束。

### 2.2 Team 模式一级导航

Team 模式只设置两个一级入口：

| 入口 | 用途 |
| --- | --- |
| `Team项目` | 查看、创建和进入 TeamProject；汇总 Attention 与最近活动 |
| `RoleHub` | 配置 RoleProfile，并查看 Agent、Tool、model、版本和使用影响 |

不把 RoleHub 追加到 AI 模式六个 Hub 后面，也不把 Attention 做成第三个一级页面。Attention 是 Team 模式的全局待处理入口，在 TeamProject 内落到右侧工作区。

Team 模式顶栏右侧持续显示 `Attention (n)`。位于 Team 项目列表时，它打开跨 Team 的待处理摘要；位于 TeamProject 内时，它切到该 Team 的工作台 Attention 区。是否在多 Team 场景升级为独立 Inbox 仍见 UX-07。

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

### 3.2 创建 Team 向导

采用四步向导，不用塞满配置的长弹窗：

1. **绑定项目**：Team 名称、已有 Project Group。
2. **选择成员**：从 RoleHub 选择 RoleProfile；必须且只能有一个 Leader。系统策划、程序员、QA 标记“Feature 启动前必需”，数值策划和 UI/UX 标记“按范围需要”。
3. **校验运行配置**：集中展示每名成员最终生效的 Agent、CLI、model、权限和 availability；错误贴近对应成员。
4. **确认与创建**：展示影响摘要；成员会话逐项显示 `等待 / 创建中 / 就绪 / 失败`，失败项可单独重试。

向导自动保存草稿并支持返回修改。创建失败不能销毁 Team 配置，也不能把部分成功包装成整体成功。

### 3.3 RoleHub

本节界面以 D-01 当前推荐的 B 方案为设计前提：RoleHub 延续 Hub 的中心库语义，RoleProfile 作为组合配置，不复制 AgentHub 和 Tool/CliHub 的真源内容。D-01 未接受前，这只是 proposed 布局假设，不能据此锁定 schema 或写回路径。

列表按标准 RoleType 分组，每行展示 RoleProfile 名称、RoleType、版本、availability、引用的 AgentHub Agent、Tool/CLI、model、被多少 Team 使用，以及 `编辑 / 复制 / 影响`。

编辑使用独立页面而非小弹窗。页面双栏布局：左侧是结构化字段与引用选择，右侧是提示词来源/预览、最终生效配置和变更影响。删除、换 Agent、换 Tool 或升级版本复用 Preview / Impact / Conflict 保护。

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

## 8. 响应式与可访问性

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

## 9. 可验证验收标准

- [ ] AI 模式原有 Hub 顺序、品牌旁返回槽与 Project/Project Group 操作顺序不变。
- [ ] 键盘可打开模式选择器，并恢复两个模式各自上次位置。
- [ ] AI 项目详情可直达该 Project Group 的关联 Team；TeamProject 可返回同一 Project Group 与普通会话，缺少或存在多个候选时不静默猜测。
- [ ] Team 模式一级导航只有 `Team项目`、`RoleHub`。
- [ ] 草稿 Team 可保存；Feature 启动前缺必需角色会阻塞并创建 Attention。
- [ ] 单个 MemberSession 创建失败可重试，不丢已成功成员和 Team 配置。
- [ ] 切换成员沿用当前逻辑会话；各成员输入草稿独立保留。
- [ ] Smart Follow 遇到草稿、Pin 或弹窗时不切换，只产生 Attention。
- [ ] 会话附近可见当前任务、输入 revision、依赖和验收标准。
- [ ] 普通成员看不到认领或改派入口；Leader 改派前显示 Impact。
- [ ] UI Design 未获批准时，Asset Bundle Task 不可 dispatch。
- [ ] QA Defect、Leader 分诊、程序员 Debug、原 QA 回归形成可追溯链。
- [ ] 验收矩阵区分必需、条件必需和不适用，并记录精确证据 revision。
- [ ] Crash 后可恢复；轮换创建新 generation 且旧历史仍可查看。
- [ ] 必须由用户行动的状态不会只显示一次 toast。
- [ ] 320px 至 1280px 及 200% zoom 下无关键内容重叠或整页横向滚动。

## 10. 需要确认的 UI 决策

| 编号 | 当前建议 | 需要确认 |
| --- | --- | --- |
| UX-01 | 显式模式选择器已经由 PRD 选定；建议在品牌位展开带用途说明的菜单 | 只确认菜单表现与状态恢复，不重开双模式方向 |
| UX-02 | Team 使用克制的紫色 mode accent，业务状态色不变 | 是否引入新模式强调色 |
| UX-03 | 工作台三栏；其余四页使用全宽内容 | 成员栏是否要在所有页面常驻 |
| UX-04 | TaskBoard MVP 使用依赖分组列表，不用 Kanban/拖拽 | 是否接受列表为默认权威视图 |
| UX-05 | Smart Follow 默认 `智能`，有草稿/Pin 时降级为 Attention | 默认是否应改成手动 |
| UX-06 | `向 Leader 提功能` 进入 Leader 会话，由 Leader 创建 Feature | 是否还需独立需求表单页 |
| UX-07 | Attention 是全局入口 + 工作台右栏，不新增一级页面 | 多 Team 场景是否需要独立 Inbox |
| UX-08 | AI Project Group 行提供 `打开关联 Team 项目`，Team 上下文头提供反向链接 | D-02 确认后补齐无关联/多候选表现 |
