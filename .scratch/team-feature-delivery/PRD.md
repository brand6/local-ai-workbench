Status: ready-for-agent

# PRD: Team Feature Delivery（团队功能交付工作流）

## Problem Statement

当前应用能够按 Project、Project Group 和 Tool 管理本机会话索引、启动或 Resume Session，并通过各 Hub 管理可复用资源及项目侧启用状态，但还不能模拟一支现实开发团队围绕一个功能持续协作。用户可以分别打开多个 AI CLI，也可以为它们准备 Agent、Skill 或 MCP，却缺少一个由 Leader 负责拆解、分配、推进和收口的中央工作流。

单纯增加多个聊天窗口或让成员自由认领任务不足以解决这个问题。真实开发中的一个功能会经历需求讨论、策划案版本迭代、跨角色评审、用户决策、UI 设计拍板、美术资产制作、程序开发、QA 测试、缺陷修复、回归测试和多角色验收。每个阶段都有明确责任人、输入产物、前后依赖和完成门禁；成员说“做完了”不等于产物已经被接受，聊天记录也不能替代正式的任务、决策、版本和验收记录。

以 PVP 功能为例，用户希望先向 Leader 描述目标，由 Leader 创建 Feature 和首个“需求讨论与定稿”任务并分配给系统策划。网页随后进入系统策划的长期 Session，用户和系统策划共同形成策划案。Leader 再让数值、UI、程序和 QA 从各自专业角度评审，系统策划整合意见并把需要取舍的问题交给用户决策。策划案形成 Baseline 后，Leader 创建 UI 设计、用户拍板、美术资产、程序开发和测试任务；QA 与程序围绕 Defect 反复修复和回归；最后通过 QA、系统策划以及条件性的数值和 UI 验收后，Feature 才能完成。

用户需要的不是一个新的通用文件管理器或聊天应用，而是当前 Project Group 内的一套本地、可追溯、可恢复、由中央事实源驱动的 Feature Delivery 工作流。

## Solution

在当前 Project Group 中增加 Team Feature Delivery 能力。用户从 Leader Session 提出一个功能目标后，Leader 创建一个 Feature，并为该 Feature 启动一个 Team Run。Team Run 持有固定的 Member Slot、成员长期 Session、中央 Task Graph、产物版本、评审、用户决策、验收门禁、Defect 和运行事件。

任务只由 Leader 创建、分配或转派。普通成员不能从公共池自行认领任务，也不能修改任务归属。中央 Task Graph 是唯一任务真源；每个成员看到的“我的任务”只是按 assignee 过滤的视图。任务在已经分配、前置依赖完成且成员空闲时，由后端 Dispatcher 自动发送到该成员的长期 Session。同一 Feature 内的相关任务默认 Resume 或继续同一成员 Session；无关上下文或明确要求新上下文时进行 Session Rotation，旧 Session 保留为历史引用而不是被清空。

每个成员的 CLI 可以在 Team Run 活跃期间保持运行。应用保留向成员发送指令的受控通道，并给成员注入临时 TaskBoard MCP。Leader 分配任务后，后端向正确成员发送一条任务触发指令；成员通过 MCP 读取被分配的任务，调用开始、提交、阻塞、评论、决策请求等工具更新中央状态，完成后回到 idle。MCP 负责结构化任务交互，成员原生 Session 历史仍由对应 Tool 拥有，应用只保存关联引用。

网页提供 Feature Run 工作台：中央区域显示当前成员 Session，侧边显示阶段化任务图、成员状态、当前任务、产物和需要用户处理的决策。首个需要用户参与的后继任务可以通过 Smart Follow 自动切换到对应成员；后台并行评审、普通进度和工具输出不抢占用户焦点。用户可以固定当前 Session、关闭自动跟随或从 Attention Inbox 主动进入等待处理的任务。

首版采用固定的 `game_feature_delivery_v1` 工作流，而不是先建设通用 DAG 编辑器。工作流覆盖需求、跨角色评审、用户决策、实现、QA/程序 Defect 往返和验收闭环，并按 Feature 是否涉及 UI 或数值体验条件化创建对应任务与门禁。

## User Stories

1. As a local developer, I want to describe a feature goal to a Leader, so that I do not have to manually coordinate every AI member.
2. As a local developer, I want the Leader to create one Feature for my goal, so that all discussion, tasks, artifacts, defects, and acceptance records have one parent.
3. As a local developer, I want the Feature scoped to the current Project Group, so that all work uses the intended `targetRootPath`.
4. As a local developer, I want a Feature to remain distinct from a Project and Subproject Group, so that temporary team work does not create false projects.
5. As a local developer, I want the Leader to create the first requirements task and assign it to the system designer, so that the workflow begins with a clear owner.
6. As a local developer, I want the page to enter the system designer Session when requirements discussion starts, so that I can immediately participate in the task that needs me.
7. As a local developer, I want the current Feature, stage, task, and member shown above the conversation, so that I always know the context of my message.
8. As a local developer, I want unsent drafts preserved when switching members, so that automatic navigation never loses my input.
9. As a local developer, I want to pin the current member Session, so that background work cannot take over my screen.
10. As a local developer, I want Smart Follow, Leader-only follow, and manual navigation modes, so that I can choose how actively the application navigates for me.
11. As a local developer, I want background review tasks to produce notifications without changing my active Session, so that parallel work remains visible but not disruptive.
12. As a local developer, I want one Attention Inbox for decisions, approvals, permissions, crashes, and blockers, so that important actions do not disappear in transient toasts.
13. As a Leader, I want to create tasks in a central Task Graph, so that the entire Feature has one authoritative plan.
14. As a Leader, I want to assign every executable task to a concrete Member Slot, so that responsibility is unambiguous.
15. As a Leader, I want to record a required role separately from the assigned Member Slot, so that assignment can respect capability while remaining instance-specific.
16. As a Leader, I want to reassign a task after stopping its active Attempt, so that two members cannot unknowingly execute the same task.
17. As a Leader, I want to add dependencies between tasks, so that downstream work cannot start before required inputs are accepted.
18. As a Leader, I want independent reviews to run in parallel, so that system, numeric, UI, engineering, and QA feedback can be collected efficiently.
19. As a Leader, I want fan-in tasks to wait for every required review or explicit waiver, so that integration never silently ignores a discipline.
20. As a Leader, I want the workflow to expand progressively by stage, so that the board does not fill with speculative implementation tasks before requirements are baselined.
21. As a Leader, I want the backend to enforce required gates, so that a model prompt cannot accidentally skip a dependency, review, or acceptance rule.
22. As a Leader, I want to pause, resume, cancel, retry, and stop a Team Run, so that long-running work remains under user control.
23. As a Leader, I want only one active task per member in the first version, so that one Session does not receive overlapping instructions.
24. As a system designer, I want to own the specification artifact, so that other roles submit findings without creating competing specification copies.
25. As a system designer, I want to discuss requirements with the user in my persistent Session, so that related decisions retain conversational context.
26. As a system designer, I want to publish Specification Revision v1, v2, and later versions, so that every reviewer and implementer knows which version they consumed.
27. As a system designer, I want review findings grouped by source role and resolution, so that I can integrate feedback systematically.
28. As a system designer, I want to raise a structured Decision Request with options, recommendation, and impact, so that the user can resolve real trade-offs.
29. As a system designer, I want a new Baseline only after required findings and decisions are resolved, so that implementation begins from an agreed specification.
30. As a numeric designer, I want numeric review tasks only when the Feature includes numeric experience or balance work, so that irrelevant approval is not required.
31. As a numeric designer, I want calculations, tables, and assumptions attached as versioned artifacts, so that numeric acceptance is reproducible.
32. As a numeric designer, I want final numeric acceptance tied to a specific Build and configuration revision, so that an older approval cannot validate changed values.
33. As a UI member, I want to create a versioned UI Design from the baselined specification, so that visual work has an explicit input.
34. As a UI member, I want system design, engineering, and QA to review the UI Design from their own perspectives, so that functional, technical, and testability problems are found before production.
35. As a UI member, I want to integrate UI findings into a new design revision, so that the user approves one coherent proposal.
36. As a local developer, I want to approve the UI Design before art assets are generated, so that production work does not begin from an unapproved direction.
37. As an art-producing member, I want asset production created only after UI Design approval, so that generated or authored assets map to a stable design.
38. As an art-producing member, I want every asset bundle linked to its UI Design revision, so that stale assets can be detected after a design change.
39. As a UI member, I want art assets reviewed for completeness, specification, and design consistency, so that programmers receive an accepted Asset Bundle.
40. As a programmer, I want implementation tasks to reference exact specification, UI Design, Asset Bundle, and numeric revisions, so that I do not implement against ambiguous chat context.
41. As a programmer, I want non-UI feature logic to proceed when its dependencies are ready, so that UI asset production does not unnecessarily block independent work.
42. As a programmer, I want UI integration blocked until required assets are accepted, so that placeholders are not mistaken for final output.
43. As a programmer, I want to submit a Build, commit, patch, or other implementation artifact rather than merely marking a task done, so that downstream QA has a concrete target.
44. As a QA member, I want to review specifications and UI designs for testability before implementation, so that acceptance criteria are defined early.
45. As a QA member, I want one Test Campaign to remain active across multiple Builds, so that testing and regression history stay together.
46. As a QA member, I want to create a Defect with expected result, actual result, reproduction steps, evidence, severity, and affected Build, so that the problem is actionable.
47. As a QA member, I want the Leader to triage and assign each Defect, so that I report and verify defects without becoming the development dispatcher.
48. As a programmer, I want a Debug task linked to the originating Defect and failed evidence, so that I know exactly what must be fixed.
49. As a programmer, I want to mark a Defect ready for QA after submitting a new Build, so that I cannot close my own fix without independent verification.
50. As a QA member, I want regression work routed back to the same persistent QA Session, so that the original reproduction context is retained.
51. As a QA member, I want to close or reopen a Defect after regression, so that the fix history remains explicit.
52. As a local developer, I want blocking Defects to prevent Feature completion, so that a function cannot be declared done while known critical problems remain.
53. As an acceptance reviewer, I want my decision tied to an artifact or Build revision and explicit criteria, so that acceptance has evidence.
54. As a system designer, I want to accept final functional behavior against the baselined specification, so that implementation matches the intended rules and experience.
55. As a UI member, I want to accept the final UI implementation against the approved design and assets, so that visual delivery matches the agreed proposal.
56. As a numeric designer, I want numeric acceptance required only when the Feature has numeric scope, so that the gate is conditional and meaningful.
57. As a QA member, I want QA pass to be a mandatory completion gate for every Feature, so that discipline-specific acceptance does not replace testing.
58. As a local developer, I want the Feature complete only when required acceptance gates pass, all blocking Defects close, and all Decision Requests resolve, so that “done” has a deterministic meaning.
59. As a local developer, I want a failed acceptance to create a Defect and targeted Debug work rather than erasing previous completed tasks, so that delivery history remains auditable.
60. As a local developer, I want only affected acceptance gates reopened after a fix, so that unrelated disciplines do not repeat approval unnecessarily.
61. As a member, I want related tasks in the same Feature to continue my current Session, so that I retain role-specific context.
62. As a member, I want an unrelated task or explicit fresh-context request to rotate to a new Session, so that stale context does not contaminate new work.
63. As a member, I want old Sessions preserved after rotation, so that history is not destructively cleared.
64. As a member, I want task state and artifacts stored outside my Session context, so that work can recover even if my native Session cannot Resume.
65. As a member, I want task assignment delivered automatically to my open CLI, so that I do not poll the board or manually claim work.
66. As a member, I want TaskBoard MCP tools scoped by my Member Slot and role, so that I can update my work without modifying another member's assignment.
67. As a member, I want to submit comments, blockers, findings, artifacts, and Decision Requests through structured actions, so that important results are not buried in terminal output.
68. As a local developer, I want each member's runtime, task, approval, and crash state visible, so that an open CLI is not mistaken for an actively working member.
69. As a local developer, I want a stopped or crashed member to Resume from its native Session ID where supported, so that application restarts do not discard useful context.
70. As a local developer, I want workflow state persisted independently of Tool-native history, so that the manager remains the truth for Feature delivery without owning native Session files.
71. As a local developer, I want writing members isolated or serialized, so that concurrent AI work does not corrupt the same checkout.
72. As a local developer, I want failed and cancelled worktrees, artifacts, and logs preserved until explicit cleanup, so that recoverable work is not destroyed.
73. As a developer of the manager, I want a fake member runtime for deterministic workflow tests, so that Feature state machines can be verified without model calls.
74. As a developer of the manager, I want Team support computed from explicit runtime capability, project enablement, and local availability, so that ordinary Session Tool support is not mistaken for Team capability.
75. As a developer of the manager, I want the TaskBoard MCP to be a temporary runtime dependency rather than a project McpHub Binding, so that Team execution does not silently modify project configuration.
76. As a developer of the manager, I want Team Blueprints to reference AgentHub, SkillHub, and McpHub resource identities, so that composition does not copy or replace Hub truth.
77. As a developer of the manager, I want project writeback and Hub Apply actions to retain Preview, Impact, Backup, Conflict, Drift, and Unmanaged File protections, so that Team execution cannot bypass existing ownership contracts.
78. As a developer of the manager, I want tests to cover the complete PVP reference scenario, so that the workflow is proven through user-visible behavior rather than isolated table operations.

## Implementation Decisions

- The feature is scoped to one current Project Group using `projectId + targetRootPath` and is not a new top-level Project or Subproject Group.
- A `Feature` is the user-visible aggregate for one deliverable such as PVP. It owns overall stage, completion rules, Task Graph, artifacts, decisions, reviews, acceptance records, Defects, and activity history.
- A `Team Run` is the runtime execution attached to a Feature. The first version uses one Team Run per Feature and preserves the separation so a stopped runtime does not erase Feature history.
- A reusable `Team Blueprint` may define the roster and reference AgentHub, SkillHub, and McpHub identities. The Feature copies neither Hub truth nor project-side generated files into a new source identity.
- A `Member Slot` is a concrete position in one Team Run. It stores role identity, selected Tool, optional AgentHub reference, runtime policy, and current Member Session.
- A `Member Session` is a logical continuation of one Tool-native Session. Related tasks within one Feature continue the current Session by default. Fresh context creates a new Session generation and preserves the old generation as history.
- A `Task Attempt` records each concrete execution, including assigned member, input artifact revisions, native Session link, start/end state, result, failure, cancellation, and retry lineage.
- The central Task Graph is the only task truth. Member boards are filtered views and never separate stores.
- Only the Leader or an explicit human override can create assignments, change `assignee`, reassign, cancel, or waive tasks. Ordinary members cannot claim unassigned work.
- Required role and concrete assignee are separate concepts. Required role constrains assignment; assignee identifies the actual Member Slot responsible for execution.
- Assignment alone does not start work. A task becomes dispatchable only when it has an assignee, all required predecessor tasks or gates are accepted, the assigned member is idle, and no Feature-level blocker prevents execution.
- The first version allows at most one active task per Member Slot. Additional assigned tasks stay queued in dependency and priority order.
- Feature stages include requirements, cross-role review, awaiting user decision, approved/baselined, implementing, validating, acceptance, completed, blocked, and cancelled.
- Task lifecycle distinguishes planned or assigned work, active execution, blocked work, submission, acceptance, requested changes, failure, cancellation, and supersession. “Submitted” never implies “accepted.”
- Review lifecycle and Defect lifecycle remain separate from Task lifecycle. A generic `waiting` or `debug` status must not carry several unrelated meanings.
- Specification, UI Design, Asset Bundle, numeric configuration, Build, test report, patch, commit, and other deliverables are `Artifact Revision` records. Downstream tasks bind to exact revisions rather than “latest” mutable content.
- When a new artifact revision invalidates an unfinished downstream input, the application marks the consumer stale and requires impact resolution before continuing.
- Review members submit structured findings against one artifact revision. The artifact owner integrates findings and publishes a new revision; reviewers do not concurrently edit the same truth artifact.
- A `Decision Request` contains the question, options, recommendation, impact, requesting member, blocking scope, user decision, and decision time. Blocking downstream work cannot start until the decision resolves or is explicitly waived.
- Requirements discussion is an interactive task owned by the system-design role. It may begin immediately after the Leader creates the Feature and is a valid Smart Follow target.
- After Specification Revision v1, required numeric, UI, engineering, and QA reviews may run in parallel. The integration task is a fan-in that waits for every required review or explicit waiver.
- The system-design role owns specification integration and produces the baselined specification after resolving findings and user decisions.
- UI Design is a versioned artifact and must receive system-design, engineering, and QA review before user approval. The UI owner integrates findings into the revision presented to the user.
- Art asset production is created only after the user approves a UI Design Baseline. Every Asset Bundle records the design revision that authorized it.
- Asset acceptance is distinct from final UI acceptance. Asset acceptance validates completeness and production specifications before program integration; final UI acceptance validates the behavior and appearance in a concrete Build.
- Feature logic that does not depend on UI assets may develop in parallel after the specification is baselined. UI integration remains blocked until required design and Asset Bundle revisions are accepted.
- QA uses a persistent Test Campaign across Builds. Finding a bug does not complete the QA task; it creates a Defect and moves the campaign into a fixes/regression loop.
- A Defect records expected behavior, actual behavior, reproduction steps, evidence, severity, affected Feature and Build, assignee, Debug task, fix Build, verification history, and reopen history.
- QA owns Defect reporting, regression verification, closure, and reopening. The Leader owns triage and assignment. A programmer may mark a fix ready for QA but cannot close the Defect that they fixed.
- A failed test or acceptance creates a linked Defect and targeted Debug task rather than rewriting an already accepted historical task. Fixes produce new artifacts or Builds.
- A fix invalidates only acceptance gates listed as affected. Unrelated accepted gates remain valid unless impact analysis says otherwise.
- Feature completion requires QA pass, system-design acceptance, conditional numeric acceptance, conditional UI Design approval and Asset Bundle/final UI acceptance, no open blocking Defects, and no unresolved blocking Decision Requests.
- Completion and gate rules are enforced by backend workflow policy. Leader prompts may propose actions but cannot bypass required server-side transitions.
- Member CLI processes may remain open while the Team Run is active. Process persistence itself is not the hard contract; the application must retain a controlled channel that can route a task trigger to the correct member.
- The first runtime path uses a managed terminal or a Tool-native structured protocol. The application does not use a detached, write-only external terminal as the Team control channel.
- Each member receives temporary TaskBoard MCP configuration scoped to its Team Run and Member Slot. The MCP exposes role-authorized task, review, decision, artifact, Defect, and status actions.
- Task assignment is push-driven. The Dispatcher sends a short instruction to the assigned member, and the member reads authoritative task data through MCP. Members do not poll or atomically claim a shared queue.
- Important workflow state comes from structured MCP actions and backend transitions rather than terminal-output heuristics. Terminal or Tool event streams remain useful for conversation display, runtime health, and permissions.
- Runtime states include starting, idle, running, waiting for approval, blocked, crashed, stopping, and stopped. Runtime state is separate from Task and Feature state.
- The application stores Feature workflow data in app-owned SQLite. Tool-native Session files remain owned by the Tool and are represented only by session links used for Resume and traceability.
- Project deliverables created by members are work products, not Hub Managed Files. Hub Apply, Sync, Disable, Migration, and writeback actions retain their existing ownership and Preview boundaries.
- The first vertical slice serializes project-writing work or permits only one writer. Parallel read-only review is allowed. Per-member worktree/branch isolation is introduced after the core workflow is proven.
- Smart Follow automatically navigates only when a user-triggered path has one clear interactive successor and the user has no protected draft, modal, selection, or pinned Session.
- Parallel task starts, background progress, normal completions, and tool output never cause repeated automatic navigation. They update the board, activity feed, badges, and notifications.
- Attention items are classified separately from task state. User decisions, permission approvals, destructive conflicts, crashes, deadlocks, and review blockers remain visible until resolved.
- The Feature Run workspace includes collaboration, task graph, acceptance matrix, activity, and artifact views. The collaboration view keeps the current member Session central and shows the active task context.
- The first version uses the fixed `game_feature_delivery_v1` workflow. A generic workflow editor, arbitrary custom state machine, and free-form DAG authoring are deferred.
- The initial role names in the reference flow are provisional workflow participants rather than a finalized role catalog. Role identity, prompt content, multiplicity, required capabilities, and whether UI design and art production are separate roles will be settled in the follow-up role design discussion.

## Testing Decisions

- Tests should verify user-visible workflow outcomes and allowed state transitions, not private database helper calls or model prompt wording.
- A deterministic fake member runtime should be the primary test double for task dispatch, member idle/running transitions, task submission, blocking, crashes, permissions, decisions, Defects, and retries.
- State-machine tests should cover Feature, Task, Review, Decision Request, Acceptance Gate, Test Campaign, and Defect lifecycles independently and in composition.
- Dependency tests should cover serial tasks, parallel fan-out reviews, fan-in integration, conditional branches, explicit waiver, stale artifact inputs, blocked predecessors, cancellation, and reassignment.
- Permission tests should prove that only the Leader or human override can assign or reassign tasks and that members cannot update another member's task, close their own Defect fix, or bypass required gates.
- Session tests should cover continuing related tasks in one Member Session, rotating for fresh context, preserving old Session links, crash recovery, Resume where supported, and explicit interrupted state where recovery is unavailable.
- Dispatch tests should prove that an assigned task reaches the correct idle member, never reaches an unassigned or busy member, and is not delivered twice after retry or application restart.
- Artifact tests should cover revision lineage, Baseline creation, consumer version binding, stale-input detection, superseded revisions, and preserving prior accepted artifacts.
- Review tests should cover independent findings, required-role fan-in, artifact-owner integration, changes requested, resolved findings, and explicit waiver.
- Decision tests should cover structured options, blocking scope, user choice, changed decision impact, unresolved decision completion blocking, and Smart Follow to user-facing work.
- UI workflow tests should cover design revision, required reviews, user approval before asset production, Asset Bundle linkage, asset acceptance, program integration dependency, and final UI acceptance against a Build.
- QA tests should cover Test Campaign persistence across Builds, Defect reporting, Leader triage, Debug assignment, programmer fix submission, routing back to the original QA member, closure, reopening, and repeated regression.
- Acceptance tests should cover system-design acceptance, mandatory QA pass, conditional numeric and UI gates, affected-gate reopening after a fix, waiver auditing, and deterministic Feature completion.
- Smart Follow UI tests should cover automatic navigation for the first interactive requirements task, protecting drafts and pinned Sessions, parallel-start suppression, Attention Inbox behavior, “return to previous” navigation, and accurate task/member headers.
- Persistence tests should cover application restart during requirements, review, implementation, QA, waiting for decision, waiting for permission, and active Defect repair. Runs must recover or become explicitly interrupted, never remain falsely running forever.
- Project Group tests should prove that every Feature and Team Run remains bound to the requested `targetRootPath` and that temporary workspaces are not surfaced as Projects or Subproject Groups.
- Ownership regression tests should prove that Team execution does not modify Tool-native Session history, silently Apply Hub resources, register ordinary work products as Hub Managed Files, or bypass writeback Preview and Conflict rules.
- The reference end-to-end scenario is a PVP Feature that covers requirements discussion, specification reviews, a user decision, implementation, a QA-found Defect, a Debug fix, QA regression, required acceptance, and Feature completion.
- A later end-to-end extension should enable UI and numeric conditions, verify UI Design approval before assets, verify Asset Bundle integration, and require conditional UI and numeric acceptance.
- Existing Project Group UI patterns, session launch and Resume tests, background event tests, process lifecycle tests, and Hub ownership/conflict tests should be reused as prior-art seams wherever their observable contracts match.
- At least one real Windows acceptance run with the first supported Tool is required after fake-runtime tests pass. The run must keep two member CLIs open, assign multiple tasks to the same sessions, route one user decision, and complete one QA/Debug loop.

## Out of Scope

- A generic visual workflow editor or arbitrary user-authored state-machine language.
- Multiple users collaborating remotely or authentication/authorization for a remote SaaS deployment.
- Cross-Project or cross-Project-Group Team Runs.
- Automatically turning temporary Team workspaces into Projects or Subproject Groups.
- Full feature parity with AionUi Team Mode, including unrestricted peer-to-peer chat, dynamic autonomous roster changes, or multi-backend equality in the first version.
- Member self-claim from a shared pending queue.
- Multiple simultaneous active tasks in one Member Session.
- Parallel writes by multiple members to one checkout in the first vertical slice.
- Complete per-member worktree creation, merge automation, and conflict resolution in the first vertical slice.
- Finalizing the complete member-role catalog, role prompts, role multiplicity, and role-specific Tool preferences in this PRD revision.
- Automatically generating every art asset through a built-in image-generation provider in the first vertical slice; the workflow still creates, versions, reviews, and accepts Asset Bundle deliverables.
- Treating workflow artifacts as a new Hub or Center Library.
- Replacing AgentHub, SkillHub, McpHub, HookHub, PluginHub, or CliHub ownership and adapter responsibilities.
- Writing, deleting, or rewriting Tool-native Session history beyond Tool-supported launch and Resume actions.
- Global cost accounting, token-budget optimization, billing, or organization-level capacity planning.
- Fully normalized structured chat rendering for every Tool before the first Team workflow is usable; a Tool-specific managed terminal or structured runtime may ship first.

## Further Notes

### Delivery plan

1. **Contract and role design**: publish this PRD, settle the initial member-role catalog, define the responsibility/approval matrix, and split implementation into local issues.
2. **Member dispatch channel POC**: for one Tool, keep two member CLIs open, inject TaskBoard MCP, automatically route assigned tasks to the correct member, receive structured submission, and reuse each member Session for a second task.
3. **Backend foundation**: add app-owned persistence, workflow policy, Task Graph, Artifact Revision, Review, Decision Request, Acceptance Gate, Test Campaign, Defect, event publication, and a fake runtime adapter.
4. **First vertical slice**: run Leader, system-design, programmer, and QA through requirements, parallel review, user decision, implementation, QA Defect, Debug, regression, acceptance, and completion.
5. **Conditional disciplines**: add numeric review/acceptance and the UI Design review, user approval, Asset Bundle production/acceptance, integration, and final UI acceptance chain.
6. **Reliability and isolation**: add restart reconciliation, permission routing, stale-input impact handling, cancellation, worktree isolation, cleanup confirmation, and real Windows end-to-end coverage.
7. **Expansion**: add more Tool runtime adapters, reusable Team Blueprints, configurable workflow templates, dynamic roster changes where safe, and global Team Run observation.

The member dispatch POC is deliberately narrow. It does not need to solve all runtime normalization: success means the application can keep member CLIs open, retain an input channel, route a Leader-assigned task to the correct member, receive TaskBoard MCP state, and repeat the cycle in the same Session.

### Role design topics for the next discussion

- Which roles are mandatory in every game Feature and which are conditional.
- Whether `Leader` is only a dispatcher or also owns product/production decisions.
- Whether `系统策划` owns all requirements or whether product, combat, system, economy, and content design should become separate role families.
- Whether `UI` combines interaction design, visual design, and art asset production or should split into `UX/UI设计` and `美术资产`.
- Whether `程序` is one role in the first version or should split into client, server, tools, technical design, and code review roles.
- Whether `QA` owns only execution and regression or also test-plan review, release signoff, and quality-risk escalation.
- Whether a Feature can have several Member Slots for one role and, if so, whether the Leader must still assign a concrete slot.
- Which roles may submit a Decision Request, create a Defect, request a new task, waive a review, or accept an artifact.
- Which role combinations are required for specification, UI Design, Asset Bundle, numeric configuration, Build, and final Feature acceptance.
- What role prompt and Tool/AgentHub resources belong in the initial Team Blueprint.

The first role discussion should produce a responsibility matrix rather than only a list of names. For every stage and artifact, the matrix should identify the owner, required reviewers, final approver, optional advisors, and the user-interaction policy.
