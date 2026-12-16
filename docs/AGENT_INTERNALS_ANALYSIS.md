# duoduo 运行时内部机制（v0.9.0 证据文档）

> **对齐版本**：`@openduo/duoduo` v0.9.0（npm 运行时）。场景实测（标"在 v0.8.4 的还原 daemon 上实测"）是在 v0.8.4 上做的；v0.8.5 的 daemon 与 v0.8.4 相比只改了 job 工作目录的解析（10.1）和随包的 MCP SDK，v0.8.6 的 daemon 与 v0.8.5 相比自研代码只改了 Claude 子进程环境里的一个变量（7.3）；v0.8.7 加入了主会话（8.6）与渠道会话的角色提示（2.1），Notify 对有连接的渠道会话不再按未读拒投（4.3），owner 收不了的 job 结果改投主会话（10.3），Skip 的说明与回卷文字改为只说文字回复没有送达（4.5），全量控制面的请求体上限改为与 WebSocket 单条消息相同（6.1）；场景实测没有在 v0.8.5 之后的版本上重做。cli 打包文件从 v0.8.4 到 v0.8.6 逐字节相同，v0.8.7 增加了主会话命令与渠道具名实例。v0.8.8 的 daemon 与 cli 打包文件都与 v0.8.7 逐字节相同，变化都在这两个 bundle 之外：飞书适配器加了提问卡片（9.2），包内主会话角色文本与飞书种类提示词各加了一段（2.1、9.2），随包的 Agent SDK 与 pi 升了版本。v0.8.9 的 daemon 给 Claude 子进程关掉了遥测（7.3），Codex 的可用性探测不再检查登录（3.2），到期判断改写为先算下一次到期时刻、`job.list` 因此带上 `next_run_at`（10.1、10.4），新增只读的 `spine.activity` 与经 tailcat 分享 dashboard 的三个 `dashboard.share*` 方法（5.4、6.1）；飞书适配器的准入策略缺省改为 allowlist，并能在会话自己的聊天里 @ 别的机器人（9.2）；cli 在 macOS 上经可选的签名启动器包启动 daemon（ARCHITECTURE）。v0.8.10 把 dashboard 分享改为 owner 与 public 两种、各有自己的 unix socket 监听器与 PIN，不再分享只读 TCP 端口，并新增 `dashboard.share_public`（6.1）；新增 `channel.sent` 方法与同名事件类型，记录会话经飞书 `send` 发出的消息（5.2、9.2）；`spine.cat` 多了 `tool_input` 与 `tool_gist` 两个参数并改为流式读取（6.1），`usage.get` 的全量汇总只读用量文件新增的部分（第 7 节"关键数据结构"）；所有 front matter 解析拒绝 JavaScript 引擎（10.1）；Codex 的 MCP 与 dynamic 工具调用带上参数、启动途中的取消立即发出中断（3.6）；daemon 启动时 `.env` 里的 `ALADUO_DAEMON_TOKEN` 覆盖进程环境里的旧值（6.1）；飞书默认实例缺省的准入策略恢复为 open，具名实例仍为 allowlist（9.2）。v0.9.0 新增第五个引擎 `agy`（Google Antigravity CLI，经 ACP 驱动），`runtime` 的合法取值因此变为六个，agy 上 `prompt_mode: override` 在创建 job、写配置和运行三处被拒绝（3.1 至 3.7）；Grok 与 agy 改经 daemon unix socket 上按会话签发令牌的 `/mcp` 端点和 `duoduo mcp-bridge` 取得自操作工具，Grok 原来经 `x.ai` 反向请求调用工具的通道被移除（3.7、4.1、6.1）；Grok 的工具禁用列表改为按会话种类区分，并由 PreToolUse 钩子拦截个别调用，Grok 的请求与 turn 超时被去掉（3.2、3.7）；Codex、Grok、agy 子进程都关闭厂商遥测（3.2）；存下的推理力度不被当前模型接受时这一轮照常运行，会话收到一次说明（3.6）；六个自操作工具的说明大幅缩短，恢复指引移进错误与回执文字，pi 的 QueueOutboundAttachment 改为经新的 worker 回调 `attachment.queue` 在 daemon 侧同步入队（第 4 节、附录 B）；Claude 会话在顶层后台 shell 运行期间保持输入流打开（第 7 节）；pi worker 与 mcp-bridge 在 Homebrew 安装的 Node 上改用不随版本变化的 `opt` 路径（3.2）。
> **证据来源**：还原源码 [`reconstruction/recon/daemon.recon.js`](../reconstruction/recon/daemon.recon.js) 及其符号索引；同一版本 npm 包内的 `bootstrap/` 提示词与仓库里的 `subconscious/`、`skills/`；少数注明之处来自运行中 daemon 的观测。取证方法与置信标注见"证据约定"。
> **姊妹文档**：[`DUODUO_FRAMEWORK_GUIDE.md`](./DUODUO_FRAMEWORK_GUIDE.md) 是写给产品经理的入门，节的顺序与本文一致，它的附录 C 把每一节对应到本文的证据节；[`ARCHITECTURE_ANALYSIS.md`](./ARCHITECTURE_ANALYSIS.md) 讲部署与运维；[`SOURCE_RECONSTRUCTION.md`](./SOURCE_RECONSTRUCTION.md) 讲压缩 bundle 如何还原成可证明等价的源码；还原产物、符号索引与改名表在 [`../reconstruction/`](../reconstruction/)。

## 结论

**duoduo 是一个让大语言模型无人值守持续运行的程序；模型自身做不到的事（保存状态、调度、并发、边界检查）由运行时代码完成，需要判断的事交给模型。本文是写给工程师的证据文档：每个子系统一节，每条机制主张都按名字指出实现它的代码，并标 `confirmed` 或 `未证实推测`。**

下表按本文的节顺序列出每个子系统里代码负责什么、交给模型什么；最后一列是 GUIDE 里讲同一机制的节。

| 子系统 | 代码负责什么 | 交给模型什么 | 本文节 | GUIDE 节 |
|---|---|---|---|---|
| 端到端路径 | 把一条外部消息依次封装成事件、追加进事件日志、写邮箱指针、唤醒会话、装配上下文、调用引擎，并把执行过程记回日志 | 这一轮的推理、工具调用与回复 | 1 | 0.2、2.1、2.5 |
| 系统提示装配 | 按固定顺序拼接六层文本，展开记忆板的 `@include`，每轮生成瞬时块；五个引擎拿到同一段文本 | 读这些文本并据此行动；记忆板的正文由后台分区里的模型写 | 2 | 1.3、2.4、4.2 |
| 引擎 | 六个 runtime 取值（五个引擎加不运行模型的 `void`）、取值校验与默认值，未知取值一律拒绝；先绑定引擎再探测，取值被拒、不可用或与历史所属引擎不符时拒绝执行；同名命令按引擎实现；权限、工具白名单与认证 | 工具执行循环本身（读写文件、运行命令）由引擎内的模型驱动 | 3 | 1.2、1.4、1.5、1.7、5.1、5.2、5.3 |
| 自操作工具 | 注册六个工具，按会话来源分配，校验参数，执行投递、拒投与 Skip 的收尾 | 何时创建 job、通知谁、给自己预约哪一轮、是否跳过这一轮 | 4 | 1.6、3.1、5.1、5.2 |
| 事件日志 | 追加 WAL 行与 by_id 索引，按幂等键去重，按 id 读回，重启后按邮箱指针恢复待处理的会话 | 无 | 5 | 2.1、2.5、5.4 |
| 网关与控制面 | 三个监听器的访问控制，入站分流与网关命令，出站拉取、订阅与能力协商，重启原因文件 | 路由到会话的消息如何回复 | 6 | 2.1、2.5、5.1、5.4 |
| Drain 与 turn 控制 | 切窗口与合并，单 turn 准入与插话，三个抢占边界，失败收敛为一条回复加一条 `agent.error` | 合并后一次 turn 的回复，以及插话进来的消息如何接续 | 7 | 1.1、1.5、2.2、2.3、5.2、5.3、5.4 |
| 会话 actor、锁与并发池 | 一个会话键至多一个 actor，进程写锁与按会话键的异步互斥，两个并发池，空闲回收，前缀隔离与收尾再校验，按显示名 `main` 判定主会话 | 无 | 8 | 2.1、2.2、2.3、5.1、5.2、5.3 |
| 渠道适配器 | 适配器进程由 CLI 安装与启动；协议方法；飞书的会话键派生、准入、@ 过滤、进度卡与表情回应 | 无 | 9 | 2.6 |
| job 调度 | 60 秒扫描，创建校验，认领与六种结束状态的结算，结果投递给 owner，owner 收不了时改投主会话 | 执行任务书，以及 owner 收到失败通知后如何处置 | 10 | 3.1 |
| 心跳与后台分区 | 心跳定时器与确定性维护，跳过条件，轮转表，一次性分区会话，三处代码强制的检查，出厂初始化与分区退休 | 每个分区会话里的判断和文件修改 | 11 | 3.2、3.3、4.1、4.2、4.3、4.4、4.5、4.7、4.8、5.1、5.2、5.3、5.4 |
| 记忆系统 | 以记忆板为根的可达性计算，只读检查与任务单投递，默认关闭的遗忘 GC | 碎片、效果记录、记忆板与档案的全部改写 | 12 | 4.1、4.3、4.4、4.5、4.7、5.1 |
| 指令指纹与改动生效 | 每次 drain 前算指纹与记忆板哈希，按引擎决定重建流式进程、fork 线程或沿用 | 无 | 13 | 4.6 |

表中"代码负责什么"与"交给模型什么"两列的分界，是全文反复用到的分工规则。确定性的事交给代码：存储、排序、调度、并发、测量、校验。需要判断的事交给模型：推理、写作、决定记住什么、决定改什么。

代码强制的检查集中在以下几节：3.3（agy 上的 `prompt_mode: override` 在运行时被拒）、3.7（权限与工具白名单，含 Grok 的工具禁用列表与 PreToolUse 钩子、agy 代理文件里的工具白名单）、4.2 与 4.3（ManageJob 的创建条件与 Notify 的拒投）、6.1（监听器的访问控制）、8.2 与 8.5（进程写锁与会话 RPC 的前缀隔离）、11.4（契约过滤、分区工具白名单，以及 Claude、Codex、Grok、agy 上的分区会话拿不到 ManageJob）、12.3（遗忘 GC 的条件）。后台分区可以改什么、不能碰什么的其余边界只写在提示词里，由模型遵守（11.4）。第 14 节列出仍需实测的开放项。

## 证据约定

本文的证据来自三处，置信只分两档，引用只有两种写法，流水线的计数不在正文里重复。

**证据来源。**

1. **还原源码。** 运行时以压缩 JavaScript 发布。[`reconstruction/`](../reconstruction/) 把 daemon bundle 还原成可读源码 `reconstruction/recon/daemon.recon.js`，它与发布的 bundle 在改名映射下 AST 全等，证明方法见 [`SOURCE_RECONSTRUCTION.md`](./SOURCE_RECONSTRUCTION.md)。真名来自 esbuild 的 `__export` 表，或是登记在 `reconstruction/maps/inferred_daemon.json` 里的推断名；短名是美化后的 bundle（`daemon.pretty.js`、`cli.pretty.js`）里的 mangled 名，文中代码片段按这个拼写写；cli bundle 里的符号写作 `cli:真名`。`pi-worker.js` 与 `feishu-gateway.js` 不在流水线覆盖范围内，没有真名，它们的字符串字面量以普通引号写出，并注明"pi-worker.js 字面量"或"feishu-gateway.js 字面量"。npm 依赖 `@openduo/protocol` 以 TypeScript 源码发布，引用时写出源文件名。
2. **提示词原文。** 包内 `bootstrap/` 下的身份提示、种类配置与出厂分区，仓库里的 `subconscious/`、`skills/`，以及上游 `CHANGELOG.md`。CHANGELOG 与代码不一致时以代码为准。
3. **运行中 daemon 的观测。** 只在注明之处使用。例如在隔离的 `HOME` 下分别启动发布的 daemon 与还原源码，只读 TCP 端口对 `system.status` 返回结果、对 `session.list` 返回 `-32601`，两者输出相同。另有一批 `confirmed` 主张的依据是运行 v0.8.4 的还原 daemon：[`reconstruction/scenarios/`](../reconstruction/scenarios/) 下的场景脚本在隔离的 `HOME` 里启动插桩后的还原 daemon，插桩把每个具名函数的进入与退出写进调用记录；场景 12-main-session 运行的是 v0.8.7 的还原 daemon；多数场景运行中不调用模型，场景 10-restart-hint 与 11-skip-rewind 经 Agent SDK 调用真实的 Claude 模型；脚本经两个监听器驱动一个场景，再比对 RPC 响应、数据目录与调用记录。正文把这类主张写成"在v0.8.4 的还原 daemon 上实测"，注明场景名，并引用调用记录里出现的函数。

**置信标注。**

- `confirmed`：对照代码或提示词原文确认过，主张的核心由可检查的引用或提示词原文直接支撑。只能在没有真名的函数里读到的细节，在括注或证据表的置信栏里单独注明。`confirmed（静态阅读）` 表示代码路径已读通、没有运行。随包的第三方库（例如 MCP SDK）不在命名范围内，从中读到的行为也标 `confirmed（静态阅读）` 并写明库名。
- `未证实推测`：同时写明缺什么证据。常见的有三种：支撑主张核心的代码只在没有真名的函数里，已在 pretty bundle 读到，但构建检查核对不到；行为取决于 bundle 之外的程序（Claude Code、Agent SDK、Codex、Grok CLI、Antigravity CLI、pi SDK）；需要在运行中的实例上观测。第 14 节汇总这三种里仍待验证的项。
- 否定性证据：一个"没有某种机制"的结论，写成 bundle 中的零命中或某函数体内没有某项读取，例如 bundle 中 `by_session` 零命中。

**引用写法。** 只有两种，都由构建检查：

- `` `真名 (短名)` ``：指出一个符号，例如 `atomicAppendEvent (Xt)`；`verify_citations.mjs` 检查真名存在、短名正确。
- `` `代码片段`（`真名`） ``：表示这句代码就是证据，例如 `stage: "runtime_mismatch"`（`drainSessionMailbox`）；`check_bare_anchors.mjs` 检查片段里有辨识度的字面量或标识符、以及片段调用的每个短名，都落在该符号当前的声明范围内。

本文不写行号。两种写法与文档维护规则的完整说明见 [`README.md` 末尾的维护约定](./README.md)。每节正文只放一两处关键引用，其余引用放在该节末尾的证据表里，表头为"机制主张 / 代码证据 / 置信"。

**计数。** 流水线的数字（恢复了多少真名、多少处改名、AST 节点数）以 [`reconstruction/maps/pipeline_report.json`](../reconstruction/maps/pipeline_report.json) 为准，正文不重复。运行时自身的参数（默认值、上限、超时）在正文写出数值并给出代码证据。短名与真名的完整对照见附录 A。

## 1 端到端路径

一条外部消息依次经过五段处理：入站与分流（第 6、9 节）、写入事件日志（第 5 节）、会话执行（第 2、3、4、7、8、13 节）、出站（第 6.3、9 节）和后台分区（第 11、12 节）。网关把消息封装成事件，追加进事件日志，再写邮箱指针并唤醒会话。会话按指针读回事件正文，装配上下文，调用引擎，并把工具调用和结果写回日志。心跳触发的后台分区把经验写回记忆板，会话下一次装配时读入。job 的定时触发（第 10 节）是另一个入口，它写入的事件经过同样的写入事件日志与会话执行两段。本节只给出整条路径和每一步的代码位置，机制细节以对应各节为准。

### 1.1 路径图

图中是一条经 `channel.ingress` 进入、被路由到会话的普通消息；网关命令在第 ⑤ 步分出，不进入第 ⑦ 步以后的会话执行。

```
渠道适配器 ── channel.ingress ──▶ daemon 控制面（unix socket 或远程监听）
  │
  ① 检查：WebSocket 调用是否带来源种类与渠道 id、会话是否在归档、工作目录是否存在；
     通过后把渠道 id 记为会话的来源渠道
  ② 识别斜杠命令与注入提示，决定路由目标：gateway 或 session
  ③ 封装事件（补 id 与时间戳）；带幂等键时查去重表，重复则返回原事件的 id，
     原事件有网关回复时一并返回回复文字，不再往下走
  ④ 写入站快照 → 追加事件日志（WAL 行，再 by_id 索引行）→ 推进 gateway 消费进度 → 更新 status.json
  ⑤ 按路由目标分支
       gateway ─▶ 网关直接执行命令：写出站记录、追加 agent.result，不唤醒会话
       session ─▶ 向该会话收件箱写指针 "- [ ] @evt(<事件 id>)"
                  会话的渠道 runtime 为 void 时改写出站记录，不写指针，第 ⑥ 步不唤醒
  ⑥ 调用方发出 session.wake（抢占方式由消息文字决定）
  │
  ⑦ 会话管理器找到或创建该会话的 actor，开始 drain：
       合并收件箱到邮箱 → 取邮箱顶部的可合并窗口 → 按指针读事件正文
  ⑧ 装配：系统提示（六层，含记忆板）+ 每轮瞬时块 → 按 runtime 调用引擎
  ⑨ 执行中：每次工具调用与结果追加为 agent.tool_use / agent.tool_result
     结束时：写出站记录 → 追加 agent.result → 更新会话状态 → 标记邮箱条目完成
  ⑩ 出站：session.output 总线事件 → 推给 WebSocket 订阅者；或由渠道经 channel.pull 拉取
  │
后台：心跳计时器 → cadence.tick
       → 确定性维护（记忆检查等）→ 追加 system.cadence_tick
       → 后台分区会话读取事件日志 → intuition-weaver 改写记忆板
       → 下一次前台装配读入记忆板（回到 ⑧）
```

### 1.2 各步骤的代码位置

下表每一行给出实现该步骤的函数，以及一句能直接在函数体内找到的代码（confirmed）。

| 步骤 | 真名 | 代码片段 |
|---|---|---|
| ① 入站检查 | `createDaemon (eIt)`；`assertWsChannelIdentityParams ($Ce)`；`isSessionArchiving (Wn)`；`resolveIngressWorkspace (PCe)`；`bindSessionSourceChannel (ECe)` | `over WebSocket requires params.channel_id`（`assertWsChannelIdentityParams`）；`code: -32011`（`createDaemon`）；`code: -32010`（`createDaemon`）；`await ECe(g, T.session_key, T.channel_id)`（`createDaemon`） |
| ② 识别命令、决定路由 | `ingestChannelMessage (Jpe)`；`parseInjectionPromptCommand (NI)`；`resolveRoutingTarget (Zot)` | `s = Wst(t, i, r)`（`ingestChannelMessage`）；`if (t) return t.args ? "session" : "gateway"`（`resolveRoutingTarget`） |
| ③ 封装与去重 | `appendBeforeExecuteGateway (Gpe)`；`createSpineEvent (Yt)`；`computeDedupKey (sI)`；`spineEventDedupStore (oI)` | `let f = await i.checkAndRecordDetailed({`（`appendBeforeExecuteGateway`）；`deduplicated: !0`（`appendBeforeExecuteGateway`） |
| ④ 快照与追加 | `writeIngressSnapshot (rst)`；`atomicAppendEvent (Xt)`；`advanceConsumerWatermark (ll)`；`updateStatus (cl)` | `r.payload && (r.payload.raw_path = s)`（`appendBeforeExecuteGateway`）；`await ll(e, "gateway", r.id, new Date(r.ts))`（`appendBeforeExecuteGateway`） |
| ⑤ 路由分支 | `readRoutingTarget (zpe)`；`replyToGatewayCommandEvent (Yot)`；`enqueueSessionInboxLine (hc)`；`isVoidRuntimeSession (Gu)`；`writeVoidSessionOutboxRecord (AI)` | `"[gateway] gateway-targeted event (no enqueue)"`（`appendBeforeExecuteGateway`）；`a = await hc(e, t.sessionKey, f)`（`appendBeforeExecuteGateway`）；`"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`） |
| ⑥ 唤醒 | `createDaemon (eIt)`；`resolvePreemptFromCommandText (FZ)` | `L.routing.enqueued && y.emit("session.wake", {`（`createDaemon`）；`preempt: FZ(T.text)`（`createDaemon`） |
| ⑦ actor 与 drain | `createSessionManager (W0t)`；`drainSessionMailbox (TTe)`；`mergeInboxIntoMailbox (iI)`；`listMailboxPendingItems (Sv)`；`batchDrainItems (eK)`；`readEventById (To)` | `Gt = await TTe(t, $, {`（`createSessionManager`）；`"mailbox_merge_ms"`（`drainSessionMailbox`）；`"event_read_ms"`（`drainSessionMailbox`） |
| ⑧ 装配与调用引擎 | `prepareDrainTurnContext (VK)`；`buildTransientUserBlocks (Gkt)`；`buildSystemPromptForChannelConfig (fS)`；`renderPromptLayers (Dbe)`；`collectInstructionsInputs (tCe)`；`createAgentSdkAdapter (ep)`；`createCodexAppServerAdapter (CS)`；`createGrokAcpAdapter (NS)`；`createAgyAcpAdapter (MS)`；`resolvePiWorkerCommand (Tk)` | `S = ay(h, t, hPe(n.jobContext), n.memoryBoard, n.runtime, n.rolePrompt)`（`prepareDrainTurnContext`）；`workerCommand: Tk()`（`createSessionManager`） |
| ⑨ 执行记录与收尾 | `drainSessionMailbox (TTe)`；`createDrainExecutionEventRecorder (lxt)`；`emitDrainOutputRecords (wp)`；`patchSessionRuntimeState (tt)` | `type: "agent.tool_use"`（`createDrainExecutionEventRecorder`）；`type: "agent.result"`（`emitDrainOutputRecords`）；`last_event_id: re.event.id`（`drainSessionMailbox`） |
| ⑩ 出站 | `createOutboxDeliveryManager (fRt)`；`createSessionSubscriptionRegistry (OW)`；`readOutboxRecordsPastCursor (zS)` | `n.on("session.output", l)`（`createOutboxDeliveryManager`）；`L = D.includes("final")`（`createDaemon`） |
| 后台：心跳与维护 | `main (nIt)`；`runCadenceTick (aRt)` | `h.emit("cadence.tick")`（`main`）；`type: "system.cadence_tick"`（`runCadenceTick`） |
| 后台：分区会话与记忆板 | `createMetaSession (oRt)`；`transcludeBroadcastBoard (KPe)`；`collectInstructionsInputs (tCe)` | `n.on("cadence.tick", U)`（`createMetaSession`）；`(await KPe(e.memoryBroadcastPath)).rendered.trim()`（`collectInstructionsInputs`） |

下面四段分别说明唤醒、执行记录、记忆板写入和 void 会话。

唤醒会话的是入站处理函数在指针写入之后发出的 `session.wake`，`appendBeforeExecuteGateway (Gpe)` 发出的 `spine.event` 总线事件在 bundle 中没有订阅者（confirmed，第 6.2 节）。

第 ⑨ 步的三类执行记录由 drain 路径上的两个辅助函数写入（confirmed；各事件类型的写入方见第 5.2 节）。`createDrainExecutionEventRecorder (lxt)` 在引擎每报告一次工具调用或工具结果时追加一条 `agent.tool_use` 或 `agent.tool_result`，并跳过标为 ephemeral 的工具调用，判断条件是 `o.type === "tool_use" && !o.ephemeral`（`createDrainExecutionEventRecorder`）。`emitDrainOutputRecords (wp)` 对这一轮的每个投递目标会话先写一条出站记录，再追加一条 `agent.result`。

后台分区改写记忆板由分区提示词规定。代码只负责按心跳调度分区会话，以及在前台装配时读入记忆板。`subconscious/intuition-weaver/CLAUDE.md` 写明它是 `memory/CLAUDE.md` 的唯一写入者（confirmed，提示词原文；分区调度见第 11 节，记忆板的分工见第 12.4 节）。

渠道 runtime 为 `void` 的会话在第 ⑤ 步之后就结束。这类会话供会话从不运行模型的渠道插件使用（runtime 取值见第 3 节，渠道侧见第 9.1 节）。`appendBeforeExecuteGateway (Gpe)` 先照常追加事件日志，再经 `isVoidRuntimeSession (Gu)` 判断，是 void 会话时由 `writeVoidSessionOutboxRecord (AI)` 把原文与附件写成一条出站记录并在总线上发出 `session.output`，不写邮箱指针，返回的 `enqueued` 为假，所以第 ⑥ 步不发 `session.wake`，第 ⑦ 步以后都不发生（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 03-void-session），整个场景里 `enqueueSessionInboxLine (hc)` 与 `drainSessionMailbox (TTe)` 一次都没有被调用（confirmed）。

消息文字是注入提示或一条可识别的斜杠命令时，出站记录的文字换成拒绝说明，并作为网关回复返回给调用方，说明的前半句是 `Ju = "This session never runs a model (runtime void)."`（`initVoidRuntimeModule`），后接 `${Ju} ${f} was not run.`（`appendBeforeExecuteGateway`）（confirmed）。由网关直接执行的命令在这个判断之前已经分流，仍由网关执行（confirmed，`if (d === "gateway") {`（`appendBeforeExecuteGateway`）分支在 void 判断之前）。在v0.8.4 的还原 daemon 上实测（场景 03-void-session），`/compact` 与 `/loop <文字>` 得到这句拒绝说明；`/model` 走网关分支，由 `executeGatewayCommand (nst)` 回复这个会话没有模型或推理力度可以显示或设置；`/status` 照常执行（confirmed）。

## 2 系统提示装配

`renderPromptLayers (Dbe)` 每一轮按固定顺序把六层文本拼成一段，`buildSystemPromptForChannelConfig (fS)` 只决定这段文本是否包成 Claude Code 预设。Claude、Codex、Grok、agy、pi 五个引擎拿到的是同一段文本，区别只在传入格式、`prompt_mode` 是否起作用和文本何时送达引擎。每轮变化的信息不进系统提示，主要由 `buildTransientUserBlocks (Gkt)` 作为文本块排在用户原文之前。六层里没有任何随时间变化的内容，所以只要身份、渠道提示、记忆板和任务书不变，同一会话连续几轮的系统提示逐字相同，这是引擎侧 prompt cache 命中同一前缀的前提。本节对应 GUIDE 1.3 与 2.4；这段文本变化后在各引擎上何时生效，由第 13 节的指令指纹决定。

### 2.1 六层拼接与 prompt_mode

`renderPromptLayers (Dbe)` 按身份、种类、实例、记忆板、运行上下文、任务书的顺序拼接非空层，层与层之间用一个空行连接；这段文本在每一轮 turn 开始前重算（confirmed）。`prompt_mode` 只决定是否把结果包成 Claude Code 预设（见本小节末尾）。`drainSessionMailbox (TTe)` 处理合并窗口时经 `prepareDrainTurnContext (VK)` 调用 `buildSystemPromptForChannelConfig (fS)`，逐条处理时在 `drainSessionMailbox (TTe)` 内直接调用它，两处传入的参数相同（effective config、会话键、job 上下文、记忆板、引擎名、角色提示）。会话管理器的插话路径（7.4）也调用 `prepareDrainTurnContext (VK)`，但只取用其中合并后的用户文本、附件、批次事件 id 和"这一批是否只含通知"的标志，算出的系统提示与瞬时块都不使用（confirmed）。

| 顺序 | 层 | 内容 | 出现条件 |
|---|---|---|---|
| 1 | 身份 | 身份提示 `meta-prompt.md` 的全文；渠道会话之后再接一个空行和角色提示 `roles/main.md` 或 `roles/member.md` 的全文 | 两者至少有一个非空 |
| 2 | 种类 | 渠道种类描述的 `channel_prompt`（effective config 的 `kind_prompt`） | 非空 |
| 3 | 实例 | 渠道实例描述的 `channel_prompt`（effective config 的 `instance_prompt`） | 非空 |
| 4 | 记忆板 | `memory/CLAUDE.md` 展开 `@include` 后的文本，外加固定包装（2.2） | 展开后非空 |
| 5 | 运行上下文 | `## Runtime Context` 标题、一句说明，以及会话键、渠道种类，传入引擎名时再加一行 `- runtime:` | 有会话键 |
| 6 | 任务书 | `## Job Mission` 块（任务书正文、Job ID、调度规则，以及可选的验收标准） | job 会话 |

身份层只从环境变量定位文件。`resolveMetaPromptText (dS)` 先读 `ALADUO_META_PROMPT_PATH` 指向的文件，再读 `ALADUO_BOOTSTRAP_DIR` 下的 `meta-prompt.md`，返回第一个去掉首尾空白后非空的内容；两个变量都没有设置时返回空，身份层缺省。daemon 在 `resolveRuntimePaths (uv)` 里按包位置推出的 bootstrap 目录和 `metaPromptSrcPath` 字段不参与这次查找，daemon 代码里也没有给这两个变量赋值的语句（confirmed）。变量可以来自启动 daemon 的进程环境，也可以写在 `~/.config/duoduo/.env`：daemon 启动时 `loadHostDotEnv (B0e)` 从 `hostDotEnvPath (dl)` 指向的这个文件补上进程环境里未设置或值为空串的键（confirmed）。部署后的 daemon 实际带着哪个变量运行，本文没有实测，列入第 14 节。包内 `bootstrap/meta-prompt.md` 为 14594 字节、291 行；v0.9.0 在其中关于 job 的一条里写明 job 用 `ManageJob` 创建，按计划重复或要在这一轮之后继续的工作也交给 job，因为一轮里启动的后台进程、循环或后台子代理不在 job 列表上，会话进程被回收或宿主重启之后没有东西重启它们（confirmed，包内文件原文）。

v0.8.7 起身份层由两段组成：`composeIdentityLayer (sC)` 把身份提示和角色提示用一个空行连起来，两段都空时身份层缺省（confirmed）。角色提示只给渠道会话：会话管理器每次 drain 前调用 `selectSessionRolePrompt (eCe)`，当前主会话（8.6）读 `main` 角色，其他渠道会话读 `member` 角色，job、meta、system 会话没有角色提示（`r = n.state === "held" && n.session_key === e ? "main" : "member"`（`selectSessionRolePrompt`））（confirmed）。`resolveRolePromptText (cH)` 定位文件的方式与身份提示相同，只看环境变量：先找 `ALADUO_META_PROMPT_PATH` 所在目录下的 `roles/<角色>.md`，再找 `ALADUO_BOOTSTRAP_DIR` 下的 `roles/<角色>.md`，取第一个非空的（`"roles"`（`resolveRolePromptText`））（confirmed）。初始化内核时 `roles` 目录和 `var` 一样不复制进内核（`AG = new Set(["var", "roles"])`（`initRuntimeInitializationModule`）），所以角色文本不能在 `~/aladuo` 里改，只能改出厂目录或环境变量指向的目录（confirmed）。包内 `bootstrap/roles/main.md` 为 2977 字节、48 行，说明本会话是 owner 自己的对话、也是别处放不下的投递的落点；v0.8.8 起它还说明下一个来找主会话的人要等它做完手上的事，所以几步做不完的工作（构建、多步改动、调研）交给一个 job，job 的指令要求它用 Notify 把结果报给主会话，owner 自己的长请求也这样处理并先用一句话告诉 owner 已在运行；来自被转发聊天（9.2）的请求，job 的指令写明来源（实例、聊天、消息 id 与聊天记录路径），主会话在结果回来之前不回复那条消息，结果到了再用 `send --reply-to` 回复。这是给模型的说明，daemon 代码里没有对应的分派逻辑（v0.8.8 的 daemon 与 v0.8.7 逐字节相同）；`bootstrap/roles/member.md` 为 497 字节、10 行，说明本会话只面对一个对话，属于 owner 而又不在这个对话里的事用 Notify 发给 `main`（confirmed，包内文件原文）。会话成为或不再是主会话时角色提示随之改变，系统提示与指令指纹也随之改变（第 13 节），所以引擎会话按指纹变化的规则重建。

第 5 层只写会话键、渠道种类（缺省写 `unknown`）和引擎名，不含时间戳；六层的拼接函数体内也没有读取当前时间的调用。时间流逝、job 触发时间这类每轮不同的信息全部放进 2.3 的每轮瞬时块（confirmed）。

第 6 层由 `renderJobMissionBlock (Nbe)` 生成，分两种写法（confirmed）。无状态 job（`stateless`）的文本告诉模型它运行在一个全新上下文里，上文没有历史，跨次运行需要的状态必须写进文件；有状态 job 的文本告诉模型上文每一轮都是同一任务书的一次过去执行，应当当作参考而不是对话。job frontmatter 带 `acceptance` 时，`renderJobMissionBlock (Nbe)` 调用 `renderJobAcceptanceBlock (Vct)` 生成一段文本追加在任务书之后，`acceptance` 去掉首尾空白后为空则不追加（confirmed）。这段文本是一段说明加 `<acceptance>` 块：说明写明下列条件全部成立时 job 才算完成，要求模型结束前核对这些条件、写明哪些没能满足而不是不加说明地结束，并把条件没有要求的工作视为范围之外（confirmed）。job 的定义与调度见第 10 节。

`prompt_mode` 只有两个合法取值 `append` 与 `override`，由 `normalizePromptMode (Rf)` 校验。取值顺序是实例描述、种类描述、默认 `append`（`buildEffectiveChannelConfig (sxe)`），job 会话再由 job frontmatter 覆盖（`applyJobSdkConfigOverride (_W)`，见 3.5）。`buildSystemPromptForChannelConfig (fS)` 拿到六层文本后：`override` 时原样返回字符串；`append` 时返回 `{ type: "preset", preset: "claude_code", append: 文本 }`，文本为空则返回空值（confirmed）。这个包装只对 Claude 有直接意义，其余四个引擎各自再解释一次，见 2.4。

### 2.2 记忆板包装与 @include 展开

记忆板进入第 4 层之前经过两步处理：运行时自己展开其中的 `@include` 引用，再在文本前后加上固定的包装语。两步都在引擎适配器之前完成，所以五个引擎收到的记忆板文本相同（confirmed）。

展开在每次 drain 开始时进行。`collectInstructionsInputs (tCe)` 对 `~/aladuo/memory/CLAUDE.md` 调用 `transcludeBroadcastBoard (KPe)`，后者以一个空的已访问集合调用递归函数 `resolveBoardIncludes (ZPe)`，再由 `renderTranscludedFiles ($0t)` 把每个文件渲染成一段以 `Contents of <路径> (project instructions, checked into the codebase):` 开头的文本（confirmed）。递归规则如下：

- 引用语法是行首或空白之后的 `@路径`（confirmed）。
- 包括记忆板本身在内最多展开 5 层：记忆板为第 0 层，到第 5 层时不再读取（confirmed）。
- 扩展名不在白名单（106 种文本类扩展名）里的文件被跳过，没有扩展名的文件不受这条限制（confirmed）。
- 去环检查只比较当前引用路径经 `normalizeIncludePathKey (HPe)` 规范化后的形式（`path.resolve`，在 win32 上再转小写）；`realpathOrSelf (C0t)` 求得的真实路径在展开这个文件时才加入已访问集合。因此一个文件如果先经符号链接展开过，之后按真实路径被引用时跳过；反过来先按真实路径展开、后经符号链接引用，或经两个不同的符号链接引用，同一文件会再展开一次。循环引用在同一路径第二次出现时截断，并受深度上限约束（confirmed）。
- 文件的 frontmatter 不进入展开后的文本。HTML 注释只有在文件顶层单独成块时才被删去：`stripBoardHtmlComments (N0t)` 只处理 Markdown 词法分析得到的顶层记号，写在段落里或列表、引用块内部的注释保留在展开后的文本中（confirmed）。收集引用的 `collectBoardIncludePaths (D0t)` 递归遍历全部记号，跳过代码块、行内代码和任何位置的 HTML 注释，所以这些地方的 `@` 都不算引用（confirmed）。路径中 `#` 之后的部分被去掉，`\ ` 表示空格；相对路径以引用它的文件的真实路径所在目录为基准，`~/` 展开为用户主目录（confirmed）。

这套规则与 Claude Code 展开 `CLAUDE.md` 中 `@import` 的规则相近，文件头的写法也与 Claude Code 注入 `CLAUDE.md` 时相同；运行时自己展开的效果是 Codex、Grok、agy、pi 这些不按 Claude Code 规则读 `CLAUDE.md` 的引擎也拿到展开后的全文。与 Claude Code 行为的对照不在 duoduo 代码内，属于未证实推测。

包装语是 `initAgentSdkAdapterModule (ui)` 里定义的两个字符串常量和一个正则。展开后的记忆板非空时，`renderPromptLayers (Dbe)` 先在前面加一句前导语：下面是代码库与用户的指令，它们覆盖默认行为，必须按原文执行。若文本中出现 `[[...]]` 形式的链接，再在末尾追加一段规则：板上的 `[[slug]]` 链接是档案入口而不是脚注；当某一行的触发条件在当前任务中成立、而行内摘要不足以安全地判断或行动时，先读链接指向的档案再下结论，多数轮次只看摘要即可（confirmed）。记忆板的写入方与档案的组织见第 12 节。

记忆板为空时第 4 层整层缺省。包内 `bootstrap/memory/CLAUDE.md` 是 0 字节文件，新装的实例因此没有第 4 层，直到后台分区第一次写入记忆板（confirmed）。

Claude 会话另有一条可能重复加载记忆板的途径，运行时在默认情况下把它关掉。drain 把记忆目录作为 `additionalDirectories` 交给 Claude Code。`createAgentSdkAdapter (ep)` 在附加目录非空、且调用方没有明确关闭时，把环境变量 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD` 设为 `"1"`，让 Claude Code 从附加目录自动读取 `CLAUDE.md`；调用方传入 `false` 时删除这个变量。`resolveAdditionalDirClaudeMdAutoload (Rkt)` 在引擎为 Claude、记忆板非空、且附加目录全部就是记忆目录时返回 `false`，于是记忆板只经第 4 层进入一次。渠道描述或 job 另外配置了其他附加目录时，这个函数返回空值，自动加载重新打开，对包括记忆目录在内的全部附加目录生效（confirmed；这种情况下的后果见 3.5）。

### 2.3 每轮瞬时块

每轮变化的信息主要由 `buildTransientUserBlocks (Gkt)` 生成带 `tag` 的文本块，按固定顺序排在用户原文之前，一起作为用户消息发给引擎；每类块只在它的注入条件成立的那一轮出现，需要跨轮送达的几类由本小节末尾的写回保证只送达一次（confirmed）。九类块加用户原文的顺序如下：

| 顺序 | tag | 内容 | 注入条件 | 详见 |
|---|---|---|---|---|
| 1 | `daemon-restart-hint` | 当前运行在一个新的 daemon 进程里（附启动时间），有重启原因时附上原因 | 渠道会话，且上次见到的 daemon 启动时间与当前不同；不要求这一批包含用户消息 | 6.4 |
| 2 | `smart-compact-notice` | 最近一次上下文压缩的时间与结果（上下文 token 数与历史 token 数的前后变化），有记录时附压缩前完整 transcript 的保存路径；空闲压缩和 turn 中由 SDK 触发的压缩都会留下记录 | effective config 配置了空闲自动压缩（`auto_compact_idle_minutes` > 0），会话状态中的压缩统计属于最近一次压缩，且压缩之后还没有处理过新事件 | 8.4 |
| 3 | `gateway-notice` | 包在 `<system-reminder>` 里的说明：某个网关命令已在模型之外执行，视为已生效，不要重复；末尾注明与当前任务无关时不必回应 | 有待送达的网关命令结果 | 6.2 |
| 4 | `time-context` | 上次交互时间、当前时间，以及两者相隔约多久 | 渠道会话的用户消息，距上次事件不短于阈值，且这次 drain 中还没有注入过 | 本节 |
| 5 | `skip-rewind` | 上一轮用 Skip 跳过、文字回复未送达而工具调用仍已生效的说明 | 有待送达的 Skip 记录，且这一批包含用户消息 | 4.5 |
| 6 | `interrupted-context` | 被打断那一轮的输入文本 | 有待送达的打断记录 | 7.7 |
| 7 | `job-receipts` | 已完成 job 的回执 | 这个会话是 owner，且有未送达回执 | 10.3 |
| 8 | `job-tick` | 第几次运行、触发时间、上次运行时间（首次运行时注明）、cron | 逐条处理一条 `job.spawn` 事件的那一轮 | 10.2 |
| 9 | `board-updated` | 记忆板已变，需要新版时去读给出的路径 | 渠道会话，且记忆板哈希与会话上次见到的不同 | 13.2 |
| 10 | `user-input` | 用户原文（合并窗口时为合并后的文本；job 按调度触发的那一轮是固定句 `Execute your mission for this tick.`） | 总是 | 7.2 |

表中各块的顺序、tag 与注入条件都由 `buildTransientUserBlocks (Gkt)` 和 drain 代码确认（confirmed）。其中 `smart-compact-notice`、`time-context`、`job-tick`、`board-updated` 四类块的正文分别由 `renderSmartCompactNoticeBlock (Bkt)`、`renderTimeGapContextBlock (Hkt)`、`renderJobTickBlock (Jkt)`、`renderBoardUpdatedHint (vTe)` 生成，表中"内容"一列与这四个函数输出的字段一致（confirmed）。`smart-compact-notice` 注入条件的后两项由 `resolvePendingCompactNotice (qkt)` 判断：会话状态中的 `last_event_at` 晚于 `last_compact_at`，或压缩统计的测量时间不等于 `last_compact_at` 时，它不返回提示（confirmed）。

时间块的阈值来自 effective config 的 `time_gap_minutes`，缺省 60 分钟，设为 0 或负数时关闭；`computeTimeGapContext (Vkt)` 只在渠道会话、这一批里有用户消息、会话有上次事件时间、且这次 drain 中还没有注入过时间块时构造时间差对象，并把阈值一并交给 `renderTimeGapContextBlock (Hkt)`；后者在时间差小于阈值时不输出文本（confirmed）。重启提示的判定由 `decideRestartHintInjection (Wxe)` 完成，非渠道会话直接判为不适用，所以 job、分区、system 会话收不到这个块（confirmed）。重启提示不检查 `isUserMessage`，所以跨越重启的第一轮可以是唤醒通知触发的 turn：在v0.8.4 的还原 daemon 上实测（场景 10-restart-hint），提示块是这一轮用户消息的第一个文本块，排在唤醒通知之前（confirmed，详见 6.4）。`job-tick` 只由 `drainSessionMailbox (TTe)` 的逐条处理路径传入，合并窗口路径 `prepareDrainTurnContext (VK)` 不传这一项（confirmed）；同一条路径在构造了 `job-tick` 时把用户原文换成上表中的固定句（confirmed）。

用户输入去掉前导空白后以 `/` 开头时，`buildTransientUserBlocks (Gkt)` 跳过全部注入，只发原文；这时所有 `…Injected` 标志都为假，待送达的内容留到下一轮（confirmed）。

表中各块之外，还有一句中断标记会进入引擎的上下文。中断标记是上一轮因用户取消或抢占而中止时记下的说明。它不经过 `buildTransientUserBlocks (Gkt)`，按引擎由三处加入（confirmed）。Claude 渠道会话的常驻连接因 `/cancel` 被拆除时，`teardownStreamingSession (Ip)` 经 `recordPendingInterruptMarker (xRt)` 记下标记，会话管理器经 `prependPendingInterruptMarker (aCe)` 把它加在下一个 turn 的第一条消息前（7.5）。Codex、Grok 与 agy 的适配器在一次调用中止时记下标记，下一次调用时把它作为第一个文本块放在 prompt 前。pi 的标记不放进下一次 prompt：`createPiWorkerAdapter (tN)` 在中止时向 worker 发送带中止原因的 "abort" 帧，worker 在这次运行结束后把标记作为一条不显示、不触发新 turn 的自定义消息（customType 为 "aladuo.interrupt"）追加进 pi 会话，追加失败时记 "[pi-worker] interrupt marker append failed:"（pi-worker.js 字面量，confirmed，静态阅读）。

标记文字在 daemon 侧由 `selectInterruptMarkerText (ad)` 选定，pi-worker.js 里有一份相同的选择逻辑和相同的两段文字（confirmed）：用户取消时是 `[Request interrupted by user]`；抢占时只在有工具调用尚未返回时才加标记，文字说明这次工具调用是为了送达后面的消息而被结束的，并非被拒绝，需要时重新执行。

"只注入一次"由两类写回实现（confirmed）。重启提示和记忆板提示在块放进这一轮用户消息之后、调用引擎之前，就把当前的 daemon 启动时间或记忆板哈希写进会话状态的已见值字段（`last_seen_daemon_started_at` 与 `last_seen_board_hash`），所以这一轮的引擎调用即使失败，这两条提示也不会重发。网关结果、打断记录、Skip 记录这三类待送达字段在引擎调用返回之后才从会话状态中清除：调用正常返回，或以 `isAgentSdkTurnInterruptedError (iC)` 判定的中断错误结束时清除，其他错误时保留，下一轮再注入。两个已见值第一次写入时都只记录、不注入，所以新会话不会收到这两条提示：重启提示由 `decideRestartHintInjection (Wxe)` 判定；记忆板提示由 `decideBoardUpdatedInjection (bTe)` 判定，会话没有记录过记忆板哈希时它返回 `first-seen`，只要求写入已见值（confirmed）。

### 2.4 五个引擎用同一段文本

五个引擎的适配器接收的都是 2.1 那段六层文本，它们只做格式转换（agy 在后面另加一段固定说明）；文本是否在每轮都送达引擎，取决于该引擎的会话或进程何时建立。下表列出五者的差别（confirmed，逐项证据见下文与证据表）。

| 引擎 | 适配器把文本放在哪里 | `prompt_mode` 的作用 | 文本何时送达引擎 |
|---|---|---|---|
| Claude | Agent SDK 的 `systemPrompt` 选项；`append` 时为 `claude_code` 预设加追加文本，`override` 时为字符串；统一关闭 SDK 的系统提示快照 | `override` 时不使用 Claude Code 内置系统提示 | 渠道会话：常驻流式进程启动时；其他会话：每次调用 |
| Codex | app-server 的 `baseInstructions`，外层包 `<aladuo:system-context>`，文本放在 `## Runner System Prompt` 标题下 | 无作用，两种形式取出同一段文本 | 新建线程（`thread/start`）或 fork 线程（`thread/fork`）时；续接线程（`thread/resume`）时不发送 |
| Grok | ACP 会话请求的 `_meta`；`override` 时为 `systemPromptOverride`，`append` 时为 `rules` | 两种都有效 | `append`：只在 `session/new`；`override`：新建、载入会话时都带，文本变化后下一次调用前重新 `session/load` |
| agy | ACP 会话请求的 `_meta.antigravity.systemPrompt.append`；会话挂有 `aladuo-jobs` 服务器时在文本后追加 ManageJob 延迟加载的说明 | 只接受 `append`；`override` 在创建、写配置和运行时被拒绝（3.3），适配器收到字符串形式时抛错 | agy 进程建立会话（`session/new` 或 `session/resume`）时；进程存活期间不再发送，指令指纹变化（不只是记忆板变化）时会话管理器关掉适配器，下一轮由新进程 resume 时带上新文本 |
| pi | pi-worker 初始化帧的 `system_prompt` 字段，带 `override` 或 `append` 模式 | 两种都有效 | worker 进程启动时一次 |

**Claude。** Claude 的非渠道会话每次调用都送当前文本，渠道会话的常驻进程只在启动时收到一次；duoduo 关闭 SDK 的系统提示快照，续接原会话时才能换上新文本（confirmed）。`createAgentSdkAdapter (ep)` 把 `systemPrompt` 交给 SDK 之前先经过 `disableSystemPromptSnapshot (Kct)`：对象形式加上 `snapshot: false`，字符串或字符串数组改写成 `type: "custom"` 的对象并同样关闭快照。随包 Agent SDK 的类型文档说明，快照默认开启，会话第一次请求时的系统提示被记录下来，之后的请求与 `resume` 一律沿用记录，直到下一次压缩，关闭后每次请求都用当前传入的文本；这项记录功能仍在逐步开放，在尚未启用的账户上以及目前在 Bedrock、Vertex、Foundry 上，`snapshot` 被接受但不起作用（SDK 类型文档原文，confirmed）。因此在记录功能生效的环境里，关闭快照是第 13 节"续接原会话、换上新指令"能够生效的前提；在未生效的环境里，每次请求本来就用当前文本。

两类 Claude 会话收到文本的时机不同（confirmed）。渠道会话使用常驻流式进程，文本在 `createClaudeStreamingSessionFactory (lCe)` 启动进程时传入；判断能否复用这个进程的配置签名 `computeStreamingConfigSignature (TZ)` 不包含系统提示，所以进程存活期间新算出的文本不会送达，直到进程被重建（7.4、13.2）。其他 Claude 会话每次调用发起一次 `query()`，每次都带当前文本。

调用方不传 `systemPrompt` 时，Claude 适配器改用环境变量和身份提示（confirmed）：设置了 `SYSTEM_PROMPT` 时以它为主体、后接身份提示与 `APPEND_SYSTEM_PROMPT`，整体替换 Claude Code 内置提示；没有设置时把身份提示与 `APPEND_SYSTEM_PROMPT` 追加在 `claude_code` 预设之后；三者都为空时不设 `systemPrompt`，由 SDK 使用自己的缺省。drain 路径总带第 5 层，文本不会为空，不走这条路径；分区会话在 Grok 与 agy 以外的引擎上不传系统提示，其中 Claude 分区走这条路径（11.3）。

**Codex。** Codex 收到的是包在 `<aladuo:system-context>` 里的同一段文本，它只随 `thread/start` 与 `thread/fork` 发送（confirmed）。`extractSystemPromptAppend (Xwe)` 对字符串取其本身、对预设对象取 `append`，所以 `prompt_mode` 不改变 Codex 收到的内容；`buildBaseInstructions (Qwe)` 把这段文本放在 `## Runner System Prompt` 标题下，包成 `<aladuo:system-context>` 块，块首声明"以下由 duoduo 运行时注入，不属于项目代码库"。续接时如果发现线程运行的模型与要求的不同，适配器改发 `thread/fork`，这时也带上当前文本；fork 请求失败（不是被中止）时改发 `thread/start`。

身份、渠道提示和记忆板只经 `## Runner System Prompt` 这一处进入 Codex，不会出现两份（confirmed）。`buildBaseInstructions (Qwe)` 另有 `## Identity`、`## Channel Configuration` 和记忆板三个分支，`buildDeveloperInstructions (eSe)` 另有带 `- timestamp:` 的会话上下文段，但会话管理器与分区会话构造 Codex 适配器时都只传配置、不传第二个参数，这些分支在运行中不会触发。`buildDeveloperInstructions (eSe)` 实际只在有 duoduo 动态工具时生成内容，即一个只含 `<duoduo-reminder>` 的 `<aladuo:runtime-directives>` 块，提醒模型这些工具属于当前工具列表、可用性以当轮调用结果为准。

构造 Codex 适配器之前，会话管理器调用 `ensureAgentsMdSymlink (k6)`：会话工作目录有 `CLAUDE.md` 而没有 `AGENTS.md` 时建立 `AGENTS.md → CLAUDE.md` 符号链接（confirmed）。Claude 会话以 `settingSources: ["user", "project"]` 运行，Claude Code 会读取工作目录的 `CLAUDE.md`；Codex 按自己的约定读取 `AGENTS.md`，符号链接让两者读到同一个文件（Codex 侧的约定属于未证实推测）。

**Grok。** `createGrokAcpAdapter (NS)` 每次调用时先记下这一轮的文本：字符串记为 `override`，预设对象记为 `append`。`override` 的文本作为 `systemPromptOverride` 同时出现在 `session/new` 和 `session/load` 的 `_meta` 里，而且当记录的文本与上次应用过的不同时，适配器在调用前对现有会话再发一次 `session/load` 把新文本带上；`append` 的文本作为 `rules` 只在 `session/new` 时发送（confirmed）。续接已有会话时 Grok 是否保留建会话时的 `rules`，取决于 Grok CLI 的实现，未证实推测。分区会话在 Grok 与 agy 上单独调用 `buildSystemPromptForChannelConfig (fS)`，见 11.3。

**agy。** agy 只接受追加文本，不能替换自己的系统提示（confirmed）。`createAgyAcpAdapter (MS)` 每次调用时取预设对象的 `append` 记下，会话挂有 ManageJob 专用的 `aladuo-jobs` 服务器（4.1、3.7）时再在后面空一行接上 `AGY_LAZY_JOBS_NOTE (ESe)`，这段固定说明告诉模型 ManageJob 是延迟加载的，agy 进程每次启动后的第一轮可能还调不到它，下一轮起经 `call_mcp_tool` 在 `aladuo-jobs` 服务器上可用。记下的文本只在建立会话时以 `_meta: { antigravity: { systemPrompt: { append } } }` 随 `session/new` 或 `session/resume` 发出，同一个 agy 进程存活期间文本变化不送达；传入的系统提示是字符串（`override`）时适配器直接抛出与配置检查相同的拒绝说明（3.3）。为让新文本生效，会话管理器在指令指纹判定指令已变、且变化不只是记忆板时关掉 agy 适配器并记 `"[session-manager] agy instructions drift — recycling adapter"`（`createSessionManager`），下一轮新进程 resume 同一会话时带上新文本（第 13 节）。分区会话在 agy 上与 Grok 一样单独调用 `buildSystemPromptForChannelConfig (fS)`，见 11.3。agy 如何把追加文本与它自己的系统提示组合，取决于 Antigravity CLI 的实现，未证实推测。

**pi。** 系统提示只在 pi worker 进程启动时生效一次（confirmed，daemon 与 pi-worker 两侧都如此）。pi-worker 只处理第一个 "init" 帧，之后的 "init" 帧记一条 "duplicate init ignored" 后忽略，而它读取 "system_prompt" 的地方只在初始化处理里；`override` 模式时用这段文本替换 pi 的默认系统提示，并从 pi 默认系统提示里截取 "Available tools:" 到 "Pi documentation" 之间的工具说明段追加在后面；`append` 模式时经 "appendSystemPromptOverride" 把文本追加在 pi 默认系统提示之后（以上均为 pi-worker.js 字面量，confirmed）。daemon 侧，会话管理器默认用 `createPiWorkerAdapter (tN)` 构造 pi 适配器；它只在 worker 进程尚未启动时读取传入的系统提示，经 `buildPiSystemPromptSpec (jxt)` 把字符串记为 `override`、预设对象记为 `append`（去掉首尾空白后为空则不记），写进初始化帧的 `system_prompt` 字段，worker 启动之后传入的系统提示不再读取（confirmed）。因此 `prompt_mode` 的两个取值在 pi 上都起作用。pi-worker 创建会话时传入 "noContextFiles: !0"，按字段名理解是不加载工作目录里的上下文文件，其确切含义取决于 pi 框架，未证实推测。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 六层按身份、种类、实例、记忆板、运行上下文、任务书的顺序拼接，空层丢弃 | `[s, a, u, c, l, d].filter(Boolean)`（`renderPromptLayers`） | confirmed |
| 种类层与实例层取 effective config 的两个字段，二者分别来自种类描述与实例描述的 `channel_prompt` | `e?.kind_prompt?.trim()`（`renderPromptLayers`）；`e?.instance_prompt?.trim()`（`renderPromptLayers`）；`s = i?.channel_prompt?.trim() \|\| void 0`（`buildEffectiveChannelConfig`） | confirmed |
| 运行上下文只含会话键、渠道种类与引擎名 | `## Runtime Context`（`renderPromptLayers`）；`channel_kind: ${e?.channel_kind??"unknown"}`（`renderPromptLayers`） | confirmed |
| 系统提示每轮重算，合并批与逐条两条路径都调用同一函数 | `S = ay(h, t, hPe(n.jobContext), n.memoryBoard, n.runtime, n.rolePrompt)`（`prepareDrainTurnContext`）；`let Jr = fS(Rr, t, Ikt(n.jobContext), n.memoryBoard, n.runtime, n.rolePrompt)`（`drainSessionMailbox`） | confirmed |
| 插话路径只取用合并后的用户文本、附件、批次事件 id 与只含通知的标志 | `Ji = Wn.coalescedPromptText.trim()`（`createSessionManager`）；`!Wn.isNotifyOnly && !w.liveTurnNotifyOnly`（`createSessionManager`）；`let Lo = Wn.batchEventIds.filter(jr => !w.inflightEventIds.has(jr))`（`createSessionManager`）；`await At(Ji, Wt, Wn.attachments)`（`createSessionManager`） | confirmed |
| 身份层只从两个环境变量定位文件，取第一个非空 | `uS(process.env.ALADUO_META_PROMPT_PATH)`（`resolveMetaPromptText`）；`"meta-prompt.md"`（`resolveMetaPromptText`） | confirmed |
| 身份层是身份提示加角色提示；角色只给渠道会话，主会话为 main、其余为 member；角色文件在两个环境变量指向的目录的 `roles/` 下，不复制进内核 | `let s = Dbe(e, t, n, r, i, o);`（`buildSystemPromptForChannelConfig`）；`r = n.state === "held" && n.session_key === e ? "main" : "member"`（`selectSessionRolePrompt`）；`if (At(e) !== "channel") return;`（`selectSessionRolePrompt`）；`"roles"`（`resolveRolePromptText`）；`AG = new Set(["var", "roles"])`（`initRuntimeInitializationModule`）；`rolePrompt: Jt,`（`createSessionManager`） | confirmed |
| 按包位置推出的 bootstrap 目录不参与身份提示查找 | `metaPromptSrcPath: C`（`resolveRuntimePaths`） | confirmed（否定性证据：该字段在 daemon 中没有读取方；daemon 中也没有给 `ALADUO_BOOTSTRAP_DIR` 或 `ALADUO_META_PROMPT_PATH` 赋值的语句） |
| `~/.config/duoduo/.env` 只补上进程环境中未设置或值为空串的键 | `A0e.join(t, ".config", "duoduo", ".env")`（`hostDotEnvPath`）；`Object.entries(r))(e[o] === void 0 \|\| e[o] === "") && (e[o] = s, i++)`（`loadHostDotEnv`） | confirmed |
| 任务书分无状态与有状态两种写法，由 `acceptance` 生成的文本可选追加 | `d = n ? Nbe(n, n.stateless === !0) : void 0`（`renderPromptLayers`）；`"FRESH context"`（`renderJobMissionBlock`）；`let n = Vct(e.acceptance)`（`renderJobMissionBlock`）；`"</mission>", ...n ? ["", n] : []`（`renderJobMissionBlock`） | confirmed |
| 验收文本说明条件全部成立才算完成、要求核对并写明未满足项、条件之外的工作不在范围内，条件放在 `<acceptance>` 块里 | `"This job is done when all of the following hold. Verify them before you"`（`renderJobAcceptanceBlock`）；`"silently. Work these do not ask for is out of scope."`（`renderJobAcceptanceBlock`）；`"<acceptance>"`（`renderJobAcceptanceBlock`） | confirmed |
| `override` 返回字符串，`append` 包成 Claude Code 预设 | `e?.prompt_mode === "override"`（`buildSystemPromptForChannelConfig`）；`preset: "claude_code"`（`buildSystemPromptForChannelConfig`） | confirmed |
| `prompt_mode` 取值顺序为实例、种类、默认 append，job frontmatter 可覆盖，只接受两个值 | `prompt_mode: o?.prompt_mode ?? i?.prompt_mode ?? "append"`（`buildEffectiveChannelConfig`）；`prompt_mode: t.prompt_mode ?? e.prompt_mode`（`applyJobSdkConfigOverride`）；`e === "append" \|\| e === "override"`（`normalizePromptMode`） | confirmed |
| 记忆板每次 drain 重新读取并展开 | `(await KPe(e.memoryBroadcastPath)).rendered.trim()`（`collectInstructionsInputs`）；`await ZPe(fa.resolve(e), new Set)`（`transcludeBroadcastBoard`） | confirmed |
| `@include` 的语法、深度上限（根为第 0 层，共 5 层）、扩展名白名单与文件头格式 | `VPe = /(?:^\|\s)@((?:[^\s\\]\|\\ )+)/g`（`initBoardTransclusionModule`）；`R0t = 5`（`initBoardTransclusionModule`）；`if (n >= R0t) return []`（`resolveBoardIncludes`）；`if (s && !I0t.has(s)) return []`（`resolveBoardIncludes`）；`T0t = " (project instructions, checked into the codebase)"`（`initBoardTransclusionModule`）；`Contents of ${t.path}${T0t}`（`renderTranscludedFiles`） | confirmed |
| 去环按引用路径检查，真实路径在展开时才补入已访问集合 | `if (t.has(o)) return []`（`resolveBoardIncludes`）；`t.add(o), t.add(HPe(a))`（`resolveBoardIncludes`）；`process.platform === "win32" ? t.toLowerCase() : t`（`normalizeIncludePathKey`）；`WPe.realpath(e)`（`realpathOrSelf`） | confirmed |
| 解析函数拿到的是被引用文件的真实路径，相对路径以它所在目录为基准，`~/` 展开为主目录，`#` 之后去掉，`\ ` 表示空格 | `let a = await C0t(i)`（`resolveBoardIncludes`）；`} = A0t(u, a)`（`resolveBoardIncludes`）；`includePaths: D0t(i, t)`（`parseBoardFileContent`）；`n.add(L0t(a, fa.dirname(t)))`（`collectBoardIncludePaths`）；`fa.join(E0t.homedir(), e.slice(2))`（`resolveBoardIncludePath`）；`let [t] = e.split("#")`（`normalizeBoardIncludeToken`）；`t.replace(/\\ /g, " ")`（`normalizeBoardIncludeToken`） | confirmed |
| frontmatter 不进入文本；只有顶层单独成块的 HTML 注释被删去；代码块、行内代码与 HTML 注释里的 `@` 不算引用 | `(0, JPe.default)(e, Or).content`（`stripBoardIncludeFrontmatter`）；`content: n.includes("<!--") ? N0t(i) : n`（`parseBoardFileContent`）；`i.startsWith("<!--") && i.includes("-->")`（`stripBoardHtmlComments`）；`t += n.raw`（`stripBoardHtmlComments`）；`if (!(s.type === "code" \|\| s.type === "codespan"))`（`collectBoardIncludePaths`）；`let l = a.replace(GPe, "")`（`collectBoardIncludePaths`）；`s.tokens && i(s.tokens), s.items && i(s.items)`（`collectBoardIncludePaths`） | confirmed（否定性证据：`stripBoardHtmlComments` 只遍历传入的顶层记号，不进入 `tokens` 或 `items`，非注释记号按 `raw` 原样拼回） |
| 记忆板加前导语，含 `[[...]]` 时再加档案规则 | `zct.test(f)`（`renderPromptLayers`）；`IMPORTANT: These instructions OVERRIDE any default behavior`（`initAgentSdkAdapterModule`）；`dossier entry points, not footnotes`（`initAgentSdkAdapterModule`）；`zct = /\[\[[^\]]+\]\]/`（`initAgentSdkAdapterModule`） | confirmed |
| 记忆板为空时第 4 层缺省 | `r && r.content.trim().length > 0`（`renderPromptLayers`）；`memoryBoard: cn.memoryBoard ? {`（`createSessionManager`） | confirmed |
| 记忆目录作为附加目录交给 Claude；附加目录只有记忆目录且记忆板已注入时关闭附加目录 `CLAUDE.md` 自动加载，否则打开 | `additionalDirectories: [t.memoryDir]`（`createSessionManager`）；`n.some(s => XTe(s) !== i) ? void 0 : !1`（`resolveAdditionalDirClaudeMdAutoload`）；`s.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD = "1"`（`createAgentSdkAdapter`）；`delete s.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD`（`createAgentSdkAdapter`） | confirmed |
| 九类瞬时块与用户原文的顺序 | `tag: "daemon-restart-hint"`（`buildTransientUserBlocks`）；`tag: "smart-compact-notice"`（`buildTransientUserBlocks`）；`tag: "gateway-notice"`（`buildTransientUserBlocks`）；`tag: "time-context"`（`buildTransientUserBlocks`）；`tag: "skip-rewind"`（`buildTransientUserBlocks`）；`tag: "interrupted-context"`（`buildTransientUserBlocks`）；`tag: "job-receipts"`（`buildTransientUserBlocks`）；`tag: "job-tick"`（`buildTransientUserBlocks`）；`tag: "board-updated"`（`buildTransientUserBlocks`）；`tag: "user-input"`（`buildTransientUserBlocks`） | confirmed |
| 网关结果块的说明文字与末尾的免回应说明 | `"This action was executed by a gateway command outside the model context."`（`buildTransientUserBlocks`）；`IMPORTANT: this context may or may not be relevant to your tasks.`（`buildTransientUserBlocks`） | confirmed |
| 以 `/` 开头的输入跳过全部注入 | `e.trimStart().startsWith("/")`（`buildTransientUserBlocks`） | confirmed |
| 时间块阈值缺省 60 分钟、非正数关闭，只用于渠道会话的用户消息，时间差对象带上次与当前时间和阈值 | `Ukt = 60`（`initMailboxDrainRunnerModule`）；`(e.timeGapMinutes ?? Ukt) * 60 * 1e3`（`computeTimeGapContext`）；`if (!(e.consumed \|\| t <= 0)`（`computeTimeGapContext`）；`!e.isChannelSession \|\| !e.isUserMessage`（`computeTimeGapContext`）；`currentEventAt: e.currentEventAt ?? new Date().toISOString()`（`computeTimeGapContext`）；`timeGapMinutes: h?.time_gap_minutes`（`prepareDrainTurnContext`）；`if (r < e.thresholdMs) return`（`renderTimeGapContextBlock`）；`have elapsed since your last interaction in this session.`（`renderTimeGapContextBlock`） | confirmed |
| 压缩提示只在配置了空闲自动压缩时注入；turn 中由 SDK 触发的压缩也写压缩记录 | `(h?.auto_compact_idle_minutes ?? 0) > 0 ? o.compactNotice : void 0`（`prepareDrainTurnContext`）；`(Rr?.auto_compact_idle_minutes ?? 0) > 0 && !Ae && ke ? ke : void 0`（`drainSessionMailbox`）；`"[runner] reactive compact_boundary on coalesced turn — stamped, no channel ack"`（`drainSessionMailbox`）；`st.last_compact_at = JN, st.compact_stats = Cp`（`drainSessionMailbox`） | confirmed |
| 压缩之后处理过新事件、或压缩统计不属于最近一次压缩时不给提示；提示带 token 变化与 transcript 路径 | `ke = qkt(P)`（`drainSessionMailbox`）；`if (Number.isFinite(o) && o > n) return`（`resolvePendingCompactNotice`）；`if (i?.measured_at === t) return {`（`resolvePendingCompactNotice`）；`"<smart-compact-notice>"`（`renderSmartCompactNoticeBlock`）；`full pre-compact transcript survives at`（`renderSmartCompactNoticeBlock`） | confirmed |
| `job-tick` 只在逐条处理 `job.spawn` 事件时传入，带运行序号、触发时间、上次运行时间与 cron | `re.event.type === "job.spawn" && n.jobContext`（`drainSessionMailbox`）；`jobTick: mi`（`drainSessionMailbox`）；`previous_run_at: typeof bu == "string" ? bu : null`（`drainSessionMailbox`）；`cron: n.jobContext.cron`（`drainSessionMailbox`）；`"Scheduled trigger for this run."`（`renderJobTickBlock`）；`"- previous_run_at: (first run)"`（`renderJobTickBlock`） | confirmed（否定性证据：`prepareDrainTurnContext` 传给 `buildTransientUserBlocks` 的对象里没有 `jobTick`） |
| job 按调度触发的那一轮，用户原文换成固定句 | `Wkt = "Execute your mission for this tick."`（`initMailboxDrainRunnerModule`）；`mi && (_u = Wkt)`（`drainSessionMailbox`） | confirmed |
| 重启提示只给渠道会话，新会话与没有记录过已见值的旧会话只记录不注入 | `stage: "out-of-scope"`（`decideRestartHintInjection`）；`stage: "new-session"`（`decideRestartHintInjection`）；`stage: "grandfather"`（`decideRestartHintInjection`）；`You're running under a new daemon process`（`renderDaemonRestartHint`） | confirmed |
| 记忆板提示只给渠道会话，按记忆板哈希的已见值判断，首次见到只记录不注入，块中带记忆板路径 | `oe = Pi(t) === "channel" ? n.boardHash : void 0`（`drainSessionMailbox`）；`lastSeenBoardHash: P?.last_seen_board_hash`（`drainSessionMailbox`）；`boardPath: n.memoryBoard.path`（`drainSessionMailbox`）；`stage: "first-seen"`（`decideBoardUpdatedInjection`）；`w.writeLastSeenAtEntry && await tt(e, t, {`（`drainSessionMailbox`）；`memory board changed — Read`（`renderBoardUpdatedHint`） | confirmed |
| 两个已见值在调用引擎之前写入；三类待送达字段在调用返回之后清除 | `!wt && Ie.injectionResult.boardUpdatedInjected && (wt = !0, st && await Ye(e, t, {`（`drainSessionMailbox`）；`last_seen_board_hash: st`（`drainSessionMailbox`）；`_e.gatewayNoticeInjected && !L && (await Zkt(e, t), L = !0)`（`drainSessionMailbox`）；`if (await zn(bt), Ht.skipped)`（`drainSessionMailbox`） | confirmed |
| 中断标记不经过瞬时块：Claude 常驻连接因 `/cancel` 拆除后由会话管理器加入，Codex、Grok 与 agy 由适配器加入，pi 由 worker 追加进会话 | `await Gp(I, "cancel-interrupt", "user-cancel")`（`createSessionManager`）；`xRt(e, n)`（`teardownStreamingSession`）；`W = aCe(w, $)`（`createSessionManager`）；`ke && Te.unshift({`（`createCodexAppServerAdapter`）；`wt && W.unshift({`（`createGrokAcpAdapter`）；`re && R.unshift({`（`createAgyAcpAdapter`）；`e === "user-cancel" \|\| e === "preempt" ? e : void 0`（`normalizeTurnAbortReason`）；`reason: ry(C.abortController?.signal.reason)`（`createPiWorkerAdapter`） | confirmed（pi-worker 侧依据 pi-worker.js 字面量 "aladuo.interrupt"、"[pi-worker] interrupt marker append failed:"，以及与 daemon 相同的两段标记文字，静态阅读） |
| 中断标记的文字：用户取消为固定句；抢占只在有工具调用未返回时加标记 | `ny = "[Request interrupted by user]"`（`initInterruptMarkerTextModule`）；`Nothing refused it; re-run it if still needed.`（`initInterruptMarkerTextModule`）；`e === "user-cancel" ? Nmt : t ? Dmt : null`（`selectInterruptMarkerText`）；`ad(t, e.activeToolCalls.size > 0)`（`recordPendingInterruptMarker`）；`f ? ad(f.reason, f.toolInFlight) : null`（`createCodexAppServerAdapter`）；`e.pendingInterruptMarker = null, yield F0t(a, r)`（`prependPendingInterruptMarker`） | confirmed |
| Claude：系统提示关闭快照后交给 SDK，两条 query 路径共用同一组装逻辑 | `r.systemPrompt = Kct(r.systemPrompt)`（`createAgentSdkAdapter`）；`createStreamingQuery(t)`（`createAgentSdkAdapter`）；`type: "custom"`（`disableSystemPromptSnapshot`）；`snapshot: !1`（`disableSystemPromptSnapshot`） | confirmed |
| Claude 流式进程在启动时接收系统提示，复用判断的签名不含系统提示 | `systemPrompt: l.systemPrompt`（`createClaudeStreamingSessionFactory`）；`u.streamingState.configSignature === p`（`createClaudeStreamingSessionFactory`）；`autoloadAdditionalDirectoryClaudeMd: e.autoloadAdditionalDirectoryClaudeMd`（`computeStreamingConfigSignature`） | confirmed |
| Claude 只有渠道会话走流式适配器 | `w.origin !== "channel" \|\| !o.createStreamingQuery ? o`（`createSessionManager`） | confirmed |
| 未传系统提示时改用环境变量与身份提示，三者都为空时不设 | `uS(process.env.APPEND_SYSTEM_PROMPT)`（`createAgentSdkAdapter`）；`f = [dS(), l].filter(p => !!p)`（`createAgentSdkAdapter`）；`f && (r.systemPrompt = {`（`createAgentSdkAdapter`） | confirmed |
| Codex 对两种形式取出同一段文本并包进 `<aladuo:system-context>` | `e.append?.trim() \|\| void 0`（`extractSystemPromptAppend`）；`"<aladuo:system-context>"`（`buildBaseInstructions`）；`## Runner System Prompt`（`buildBaseInstructions`）；`g = KSe(t ?? {}, h)`（`createCodexAppServerAdapter`） | confirmed |
| Codex 适配器构造时不传指令参数，身份等分支与时间戳不触发；动态工具提醒包在 `<aladuo:runtime-directives>` 里 | `w.adapter = d({`（`createSessionManager`）；`- timestamp:`（`buildDeveloperInstructions`）；`"<duoduo-reminder>"`（`buildDeveloperInstructions`）；`"<aladuo:runtime-directives>"`（`buildDeveloperInstructions`） | confirmed |
| Codex 只在新建与 fork 线程时发送 baseInstructions；模型不符时改 fork，fork 失败时改新建 | `y.forkFrom ? (z = "thread/fork", K = q(y.forkFrom))`（`createCodexAppServerAdapter`）；`k && (oe.baseInstructions = k)`（`createCodexAppServerAdapter`）；`k && (W.baseInstructions = k)`（`createCodexAppServerAdapter`）；`"[codex-adapter] resumed thread runs a different model; forking"`（`createCodexAppServerAdapter`）；`"[codex-adapter] thread/fork failed, falling back to thread/start"`（`createCodexAppServerAdapter`） | confirmed |
| Codex 会话工作目录建立 `AGENTS.md → CLAUDE.md` 符号链接 | `n.symlink("CLAUDE.md", o)`（`ensureAgentsMdSymlink`）；`qe && await k6(qe).catch(() => {}), w.adapter = d({`（`createSessionManager`） | confirmed |
| Claude 会话读取用户级与项目级设置 | `settingSources: ["user", "project"]`（`buildSessionInfoFromState`） | confirmed |
| Grok：`override` 作为 `systemPromptOverride` 并在文本变化后重新载入，`append` 作为 `rules` 只随新建会话发送 | `D.systemPromptOverride = M.layers`（`createGrokAcpAdapter`）；`I === "new" && M.layers.length > 0 && (D.rules = M.layers)`（`createGrokAcpAdapter`）；`M?.mode !== "override" \|\| j === M.layers`（`createGrokAcpAdapter`） | confirmed |
| agy：只发送追加文本，随新建或 resume 会话时的 `_meta` 发出；挂有 jobs 服务器时追加延迟加载说明；字符串形式抛错；指令变化（不只是记忆板）时重建适配器 | `antigravity: {`（`createAgyAcpAdapter`）；`g = l ? [G, ESe].filter(Boolean)`（`createAgyAcpAdapter`）；`is loaded lazily: it may not be callable in the first turn`（`initAgyAcpRuntimeModule`）；`if (typeof Z.systemPrompt == "string") throw new Error(Ua);`（`createAgyAcpAdapter`）；`"[session-manager] agy instructions drift — recycling adapter"`（`createSessionManager`）；`!Ue.boardOnlyDrift`（`createSessionManager`） | confirmed |
| pi：系统提示只随第一个初始化帧生效，按两种模式使用 | `g = e.piAdapterFactory ?? tN`（`createSessionManager`）；`!r && !i ? (a = K, l = jxt(C.systemPrompt))`（`createPiWorkerAdapter`）；`system_prompt: l`（`createPiWorkerAdapter`）；`mode: "override"`（`buildPiSystemPromptSpec`）；`mode: "append"`（`buildPiSystemPromptSpec`） | confirmed（pi-worker 侧的依据是 pi-worker.js 字面量 "init"、"duplicate init ignored"、"system_prompt"、"appendSystemPromptOverride"、"Available tools:"、"Pi documentation"） |

## 3 引擎

配置字段 `runtime` 有六个合法取值：`claude`、`codex`、`grok`、`agy`、`pi` 五个引擎，加上 `void`；`void` 表示这个渠道会话从不运行模型，消息只进事件日志和出站队列（3.1）。任何位置写了这六个之外的值都被拒绝，不会改用默认值；`ALADUO_DEFAULT_RUNTIME` 不合法时 daemon 拒绝启动。会话先按配置把引擎绑定到 actor 上，再探测它是否可用；配置的取值被拒绝、引擎不可用、或与会话历史所属的引擎不一致时，这一 turn 直接拒绝执行，没有任何路径会改用另一个引擎。五个引擎读同一段系统提示（2.4），拿到同一组自操作工具（各引擎的注册差异见 4.1），但进程形态、可用性探测、同名命令的实现、权限与思考输出各不相同，代码在这些地方按 `runtime` 分支处理。3.1 到 3.3 讲引擎如何被选中和拒绝（含 `void`），3.4 与 3.5 讲选中之后模型、推理力度和 SDK 配置如何确定，3.6 与 3.7 讲五个引擎在命令、权限和认证上的差异。`agy` 是 v0.9.0 加入的引擎，驱动 Google 的 Antigravity CLI（命令名 `agy`），与 Grok 一样经 ACP 通信。本节对应 GUIDE 1.2、1.4、1.5、1.7。

### 3.1 runtime 取值、校验与默认值

合法取值在一处定义为两个数组：`ih = ["claude", "codex", "grok", "agy", "pi", "void"], BR = ["claude", "codex", "grok", "agy", "pi"]`（`initChannelProtocolModule`），前者是 duoduo 认识的全部取值，后者是会运行模型的五个引擎；成员判定相应分成两个，`isAgentRuntime (VR)` 查六值数组，`isSupportedRuntime (ff)` 查五引擎数组（confirmed）。校验函数也分两级，结果都是"接受"或"一段拒绝说明"，没有改用默认值的分支（confirmed）：`validateKnownRuntimeValue (rq)` 把未给出的值当作未设置，接受六个已知取值，其余值的说明写明 `which is not a runtime this duoduo knows. Valid runtimes:` 并列出六个值；`validateRunnableRuntimeValue (pf)` 在它之上再拒绝 `void`，说明写明 `void` 从不运行模型、不能用在这个位置。

每个入口用哪一级校验，取决于这个入口能不能接受 `void`（confirmed）。渠道种类与渠道实例配置文件里的 `runtime` 由 `parseChannelRuntimeField (vot)` 经 `validateKnownRuntimeValue (rq)` 解析，配置写入时的键值校验 `validateConfigValue (bgt)` 对 runtime 类型用 `isKnownRuntimeValue (JR)`，`channel.spawn` 也只要求取值在六值数组里，这三处都接受 `void`。job frontmatter、ManageJob 的 `runtime` 参数、后台分区 `CLAUDE.md` frontmatter 和 `ALADUO_DEFAULT_RUNTIME` 都经 `validateRunnableRuntimeValue (pf)`，只接受五个引擎。渠道配置文件里的非法值不会让解析失败：解析结果记下 `runtimeRefusal`（拒绝说明）而不是 `runtime`，等这个配置真正被用来决定引擎时才拒绝（3.3）。

宿主默认值由 `resolveDefaultRuntime (co)` 计算（confirmed）：读取 `ALADUO_DEFAULT_RUNTIME`，未设置或去掉首尾空白后为空时取 `"claude"`；否则转成小写交给 `validateRunnableRuntimeValue (pf)`，被拒时抛出 `InvalidRuntimeError`（`initRuntimeValidationModule (qu)` 定义的错误类）。`main (nIt)` 在加载 `~/.config/duoduo/.env` 之后、取进程写锁之前调用一次 `ho()`，所以环境或 `.env` 里写了未知值或 `void` 时 daemon 以 `[pid0] fatal startup error` 退出，不会以 claude 启动。在v0.8.4 的还原 daemon 上实测（场景 07-job-socket），以 `ALADUO_DEFAULT_RUNTIME=void` 启动时 daemon 没有起来，日志记 `InvalidRuntimeError`，抛出位置是 `main (nIt)` 调用的 `resolveDefaultRuntime (co)`（confirmed）。

每类会话按自己的顺序取值，取到的值写在 actor 的 `runtime` 字段上（confirmed）。下表的来源标签只写进 actor 启动时的告警日志（探测失败时，以及 job 在 codex 上设置了 `prompt_mode` 时）。drain 拒绝执行时写进 `agent.error` 负载的 `runtime_source` 另有算法：它只看 actor 的 `runtime` 是否有值，而会话 actor 的 `runtime` 总有值，所以这个字段在会话 actor 上恒为 `explicit`（confirmed，静态阅读）。

| 会话 | 取值顺序 | 取值被拒时 | 来源标签 |
|---|---|---|---|
| 渠道会话（状态里记有来源渠道） | 渠道实例描述符的 `runtime` → 渠道种类配置的 `runtime` → 宿主默认值 | 实例层的拒绝直接生效；种类层的拒绝只在实例层没有合法取值时生效 | `explicit`、`inherited`、`default` |
| job 会话 | job 文件 frontmatter 的 `runtime` → 宿主默认值 | 记下拒绝原因，job 不运行（3.3） | `explicit`、`default` |
| 后台分区会话 | 分区 `CLAUDE.md` frontmatter 的 `runtime` → 宿主默认值 | 分区记下拒绝原因并写一条 `[playlist]` 日志，轮到它时跳过（3.3） | `explicit`、`default` |
| 其他会话（system 来源、没有来源渠道的渠道会话） | 创建 actor 时传入的值，缺省为 `"claude"` | 不适用 | 无 |

渠道会话的分层由 `resolveLayeredChannelRuntime (qa)` 完成，`resolveSessionChannelRuntime (Oh)` 按会话状态里的来源渠道读出实例描述符与种类配置后调用它，种类配置按实例描述符里记的 `channel_kind` 读取，所以实例描述符不存在时种类层也不参与；三层都没有取值时它返回空值，由调用方补上宿主默认值（confirmed）。会话管理器、`/model` 与 `/effort` 的引擎解析、`channel.describe` 以及渠道有效配置的组装（`buildEffectiveRuntimeFields (pgt)`，由 `buildEffectiveChannelConfig (sxe)` 调用）都经过这一个分层函数，所以同一个渠道在这些地方得到的取值和拒绝说明一致；`channel.describe` 遇到拒绝时以 JSON-RPC 错误返回这段说明（confirmed）。

`void` 只能经渠道配置生效，`isVoidRuntimeSession (Gu)` 判定一个会话的渠道 runtime 是否解析为 `void`（confirmed）。对这样的会话，运行时从不调用模型（confirmed，各处判定见本节证据表）：网关把入站消息追加进事件日志之后不写邮箱指针、不唤醒，而是由 `writeVoidSessionOutboxRecord (AI)` 把原文作为一条出站记录写进出站队列并在总线上发出 `session.output`，交给会话执行的斜杠命令和注入提示不执行，回复 `This session never runs a model (runtime void).` 加上"命令未运行"；Notify 等会话间投递同样只写出站队列、不写邮箱、不唤醒；`session.wake` 与 `session.compact` 以 `void_session` 拒绝；`/model`、`/effort` 回复这个会话没有模型或推理力度可以显示或设置；渠道挂接回调 `createVoidAwareAttachmentCallbacks (Mpe)` 不挂接 void 会话；空闲压缩扫描跳过它。这样的会话只在出站队列里积累记录，由拉取或订阅它的出站记录的渠道读走（6.3）。消息与命令在网关与路由上的分流见 6.2。

种类层的 `void` 与实例层的 `void` 效果相同。在v0.8.4 的还原 daemon 上实测（场景 03-void-session），只在种类配置 `<kernel>/config/<种类>.md` 写 `runtime: void`、实例描述符不写 runtime 的渠道，其会话同样走 void 分支，`channel.describe` 在 `kind_defaults` 里报告 `void`；这正是 `resolveLayeredChannelRuntime (qa)` 的种类层取值。整个场景里 `enqueueSessionInboxLine (hc)` 与 `drainSessionMailbox (TTe)` 一次都没有被调用（confirmed）。

job 的引擎在创建时就写进文件。ManageJob 的 create 动作先用 `validateRunnableRuntimeValue (pf)` 校验参数（被拒就报错），再按"参数 → 调用方会话的引擎 → 宿主默认值"解析出一个值写进 frontmatter（4.2），JSON-RPC `job.create` 直接写入宿主默认值（10.1）。在v0.8.4 的还原 daemon 上实测（场景 07-job-socket），`job.create` 请求里多传的 `runtime: "void"` 被忽略，文件里写的是宿主默认值 `claude`，所以经这个方法创建的 job 不经过创建时的 runtime 校验（confirmed）。job 文件写好之后，修改 `ALADUO_DEFAULT_RUNTIME` 不影响已有 job（confirmed）。

### 3.2 进程模型与可用性探测

五个引擎是五种进程形态，可用性探测的方式与时机也不同：Claude 只在 daemon 启动时探测一次，Codex、Grok 与 agy 在启动时探测一次供列表显示、在每次创建 actor 时再探测一次，pi 不探测（confirmed）。三个外部 CLI 的子进程都在启动参数或环境里关闭了厂商遥测，Claude 子进程的遥测从 v0.8.9 起已关闭（7.3）。

| 引擎 | 进程形态 | 与 daemon 的通信 | 可用性探测 |
|---|---|---|---|
| claude | daemon 在自身进程内调用 Agent SDK 的 `query()`；SDK 执行随 npm 可选依赖安装的 Claude Code 原生二进制 | SDK 的函数调用与回调 | 检查平台是否受支持、原生二进制是否存在（设置了 `CLAUDE_CODE_EXECUTABLE` 时跳过这两项）；5 秒超时 |
| codex | 常驻的 `codex app-server -c analytics.enabled=false -c feedback.enabled=false` 子进程，以 `detached` 方式启动 | stdin/stdout 上的 JSON-RPC | 只运行 `codex --version`，5 秒超时；v0.8.9 起不再运行 `codex login status`，装了就算可用，未登录要到第一个 turn 由 codex 自己报出认证错误 |
| grok | 常驻的 `grok agent --always-approve --no-leader stdio` 子进程；环境里去掉 `GROK_HOME`，再加上六个关闭遥测与错误上报的变量 | ACP，外加 `_x.ai/` 前缀的扩展方法（插话、压缩、PreToolUse 钩子回调）；duoduo 的工具经标准 MCP 取得（3.7） | 只运行 `grok --version`，5 秒超时，不比较版本号；未登录要到第一次 ACP `authenticate` 才暴露 |
| agy | 每个适配器一个 `agy acp --disable-telemetry --dangerously-skip-permissions --process-per-session --agent <代理名>` 子进程，代理名为 `duoduo-session` 或 `duoduo-partition`，进程工作目录是运行目录下的 `agy/` | ACP；duoduo 的工具经标准 MCP 取得（3.7） | 先看 daemon 启动时代理文件是否写成，再运行 `agy --version`，5 秒超时；不检查登录 |
| pi | 包内的 `pi-worker.js`，用 daemon 自己的 Node 可执行文件运行（Homebrew 安装的 Node 改用 `opt` 路径，见下文） | 每行一个 JSON 帧（`encodePiWorkerFrame (oK)`），帧类型有 init、run、steer、compact 等 | 无；模型在构造 worker 时绑定 |

Grok 与 agy 的子进程由同一个辅助函数 `spawnAcpJsonRpcProcess (ty)` 启动（confirmed）。它在 stdin/stdout 上收发每行一个 JSON-RPC 消息；daemon 发出的请求没有计时器，只在调用方的中止信号触发时提前结束，所以连接、压缩和一个 turn 都一直等到子进程应答、用户 `/cancel`、子进程退出或适配器关闭；子进程发来的请求交给适配器的回调，回调不处理的方法以 `-32601` 和 `<标签> does not implement <方法>` 应答；子进程 stdin 的写入错误只记日志；关闭时先发 SIGTERM，2 秒后仍未退出再发 SIGKILL。v0.8.10 的 Grok 适配器自己管理子进程，`session/prompt` 有 1 小时上限、其他请求有 30 秒超时，v0.9.0 去掉了这两个上限（上游 CHANGELOG v0.9.0 同样写明）。

agy 的不可用原因有两种来源（confirmed）。daemon 启动时 `main (nIt)` 先调用 `writeAgyAgentFiles (Nmt)` 写代理文件（3.7），再并行探测；写文件失败时原因被设为一段说明，写明 duoduo 无法在该目录下写 agy 代理文件、没有这些文件 agy 会带着全部内置工具运行、修好目录后重启 daemon，此后 `checkAgyAvailability (Kc)` 一直返回这段原因，直到 daemon 重启。文件写成时它运行 `agy --version`：超时（子进程被杀）时原因写明 `agy --version` 没有在 5 秒内应答，其他失败写明 agy 没有安装或不在 PATH 上。Grok 的探测 `checkGrokAvailability (Gc)` 从 v0.9.0 起同样区分超时与未安装两种原因。两个探测都只运行 `--version`，不检查登录或版本号；上游 CHANGELOG v0.9.0 说 Grok 的 2.x 与 1.0.x 两个发布渠道都被接受，v0.8.10 的 `checkGrokAvailability (Gc)` 体内也已经没有版本比较（confirmed，静态阅读两版 bundle）。

Claude 一栏里 daemon 自己不启动 Claude 进程。启动探测只校验原生二进制存在；设置了 `CLAUDE_CODE_EXECUTABLE` 时整个校验直接返回（`if (uS(process.env.CLAUDE_CODE_EXECUTABLE)) return;`（`verifyClaudeCodeRuntimeAvailable`）），该路径交给 SDK 使用（confirmed）。SDK 如何运行这个二进制不在本 bundle 内（未证实推测，缺 SDK 源码）。

探测结果有两条互不相干的用途（confirmed）。第一条用途是列表：`main (nIt)` 在启动时写好 agy 代理文件之后并行运行 Claude、Codex、Grok、agy 四个探测并打印 `[pid0] available runtimes at boot`（Grok 与 agy 不可用时附原因），pi 恒为可用；结果写进进程级缓存，此后读它的有两类地方：一是 ManageJob 的 `runtime` 参数，它的可选值与说明里列出的可用引擎（`renderJobRuntimeFieldDescription (Xmt)`，每个引擎附一个标签，例如 agy 为 "Google Antigravity"）都由 `listSelectableJobRuntimes (Zmt)` 给出；二是 `channel.describe` 返回的 `available_runtimes`。缓存只在启动时写入，所以这两个列表反映的是 daemon 启动那一刻的状态。v0.8.10 的 ManageJob 说明里另有几句只在 Codex 可用时才出现的 codex 说明，v0.9.0 缩短工具说明时删掉了（4.2）。两个列表还有一处差别：四个探测都失败时，ManageJob 的列表仍放入 claude，`channel.describe` 的列表只剩 pi。

第二条用途是执行：会话管理器把 Codex、Grok 与 agy 的探测函数各包一层 `memoizeAvailabilityProbeUntilOk (OZ)`，成功的结果保留到 daemon 退出，失败的结果立即丢弃，下一次创建 actor 时重新运行 CLI 探测。Claude 没有第二条路径：启动探测的结果无论成败都缓存到 daemon 退出，执行时读出的就是这个结果，所以 Claude 不可用时的提示要求修复后重启 daemon。此外，ManageJob 创建 codex、grok 或 agy 的 job 时会当场再运行一次对应 CLI 的探测（4.2），后台分区每次在 Grok 或 agy 上运行前也直接探测一次、不经缓存（11.3）。

"runtime"这个词在控制面上还指另一样东西：RPC `system.runtime.info` 返回的是 daemon 实例的身份，包括版本、`runtime_id`、运行模式（`runtime_mode: "host",`（`createDaemon`））以及运行、工作、kernel 三个目录，其中不列出可用引擎；可用引擎只能从 `channel.describe` 的 `available_runtimes` 读到（confirmed）。

pi 没有探测函数。`resolvePiWorkerCommand (Tk)` 在 daemon bundle 同目录找到 `pi-worker.js` 就用 daemon 自己的 Node 可执行文件运行它，找不到时退回开发环境的 tsx 加 `pi/worker.ts`（confirmed）。v0.9.0 起这个 Node 路径由 `initNodeExecPathModule (QC)` 在模块加载时算出一次：`process.execPath` 形如 Homebrew 的 `<前缀>/Cellar/<formula>/<版本>/bin/node`、且 `<前缀>/opt/<formula>/bin/node` 解析到同一个文件时改用后者，否则不变；`opt` 路径在 `brew upgrade node` 后仍指向新版本，带版本号的 Cellar 路径则会失效（confirmed；升级后 Cellar 路径失效是 Homebrew 的行为，未证实推测）。同一个路径也用于启动 `duoduo mcp-bridge`（3.7）。daemon 在 init 帧里把 pi agent 目录下的 `auth.json`、`models.json` 路径和模型 id 交给 worker；worker 要求模型 id 形如 `provider/modelId`（pi-worker.js 字面量 "model must be provider/modelId"），在 pi 自己的模型目录里解析不到就以 init_error 结束（pi-worker.js 字面量 "model not resolvable"）。凭据和可用模型因此完全由 pi agent 目录决定，与其余四个引擎的登录状态无关（confirmed）。

### 3.3 先绑定再探测：runtime_refused、runtime_unavailable 与 runtime_mismatch

会话 actor 在 drain 循环开始前按 3.1 的顺序解析 runtime：配置的取值被拒绝时记下拒绝说明，否则把引擎写到 actor 上，然后才探测；探测失败只记下原因，`runtime` 保持不变。到 drain 处理邮箱时，有拒绝说明就以 `runtime_refused` 拒绝，有探测失败原因就以 `runtime_unavailable` 拒绝，引擎是 agy 而待处理事件的有效配置要求 `prompt_mode: override` 时再以 `runtime_refused` 拒绝，会话历史所属的引擎与当前引擎不同就以 `runtime_mismatch` 拒绝。后两种拒绝结束 actor，下一条消息重新绑定、重新探测；渠道会话上的 `runtime_refused` 不结束 actor（confirmed）。

绑定在 `createSessionManager (W0t)` 的 actor 启动段里完成（confirmed）。job 分支用 `validateRunnableRuntimeValue (pf)` 校验 frontmatter 的 `runtime`，渠道分支调用 `resolveSessionChannelRuntime (Oh)`；取值被拒时，拒绝说明存进一个局部变量，job 的 actor 改用宿主默认值，渠道的 actor 保留创建时的值，渠道分支另写一条 `"[session-manager] channel runtime refused"`（`createSessionManager`）日志。渠道 runtime 解析为 `void` 时同样记下拒绝说明（`A message queued before it became void was not run.`（`createSessionManager`）），它只作用于渠道变成 `void` 之前已经进了邮箱的消息，之后的消息不再进邮箱（3.1）。两个分支随后把解析出的引擎写到 actor 的 `runtime` 字段，然后才调用探测函数（渠道分支在取值被拒时不探测）；探测函数只对 codex、grok 与 agy 运行 CLI 探测，claude 与 pi 在这里不探测。

探测失败时，原因存进一个局部变量，日志写一条"job 或渠道请求了某引擎但它不可用"的告警（`but it is unavailable`（`createSessionManager`）），actor 的 `runtime` 不改。pi 的对应检查发生在构造 worker 之前：会话既没有存下的 pi 模型、job frontmatter 和配置层也没有给出模型时，原因被设为 "pi binds its model when the worker is built, and this session has none."。这一段代码里没有改用 claude 的分支；选中 claude 以外的引擎却没有构造出适配器的 actor，一旦被调用就直接报错，错误文字写明拒绝回落到 Claude（证据见本节证据表）。

拒绝发生在 `drainSessionMailbox (TTe)` 的第五步（7.1），工作目录检查之后依次做四项检查，都只在本次确有待处理事件时进行（confirmed）：

1. **取值被拒。** actor 传来拒绝说明时，以 `stage: "runtime_refused"`（`drainSessionMailbox`）拒绝，回复是拒绝说明加上 `Request was not executed.`。说明本身已写明哪一层配置写了什么值、合法值有哪些。
2. **引擎不可用。** 原因取 actor 传来的值；引擎是 claude 时取启动探测的结果。有原因就以 `stage: "runtime_unavailable"`（`drainSessionMailbox`）拒绝，提示由 `renderRuntimeUnavailableGuidance (xxt)` 按引擎生成：codex、grok 要求安装 CLI 并登录后重发消息，agy 要求安装 agy CLI、在交互式 `agy` 会话里登录一次后重发消息；pi 说明模型 id 的写法，并写明 "Nothing to install: the pi runtime ships inside duoduo."；claude 要求重装 Agent SDK 的原生二进制后重启 daemon。
3. **agy 不能替换系统提示。** 引擎是 agy 时，drain 对每个待处理事件按它自己的来源解析有效配置并叠上 job 的 SDK 配置，只要有一个解析出 `prompt_mode: override`，就以 `runtime_refused` 拒绝，回复是固定说明加 `Request was not executed.`，事件负载记 `runtime: "agy"`，日志后缀为 `runtime_refused=agy_prompt_override`。说明写明 agy 不能替换自己的系统提示，要求改为 `append`（或删掉这一项），或换用尊重 `override` 的 claude、grok、pi（`isAgyPromptOverrideRefused (_c)` 判定，说明文字定义在 `initChannelConfigFrontmatterModule (gr)`）。同一判定还在两处更早地拦下这种组合：ManageJob 创建 agy 上带 `override` 的 job 时直接报这段说明（4.2）；`session.config` 写渠道实例、渠道种类或全局配置时，`checkAgyPromptOverrideLayer (gxe)` 检查正在写的这一层合并后是否同时有 `runtime: agy` 与 `prompt_mode: override`，有就拒绝写入。这项写入检查只看同一层，一层写 `runtime: agy`、另一层写 `prompt_mode: override` 的组合由运行时这一项检查拦下（confirmed，静态阅读）。
4. **历史所属引擎不符。** 引擎每次返回会话 id 时（stateless job 除外），drain 都把当时的引擎与会话 id 一起写进 `state.json`（字段 `sdk_session_runtime` 与 `sdk_session_id`），`/clear` 把两者一起清空。之后每次 drain，若会话有引擎侧会话 id、记录的引擎与当前引擎不同、且不是 stateless job，就以 `stage: "runtime_mismatch"`（`drainSessionMailbox`）拒绝。提示由 `renderRuntimeMismatchGuidance (Ext)` 生成，写明 "Session histories cannot move between runtimes, so choose one:"。每个会话都得到"把引擎改回原来的值后重发消息"这一选项；"换到新引擎"这一选项按会话类型不同，渠道会话被告知先 `/clear` 再重发，job 会话被告知由 job 的 owner 决定是否让 job 在新引擎上开一个新会话。提示还要求换引擎之前先让一个子代理找到仍留在磁盘上的旧会话历史并做摘要。stateless job 每次运行都从新会话开始，所以不做这项检查。

拒绝的说明如何送达取决于会话类型（confirmed）。渠道会话把说明作为普通回复写给每个待处理事件，并把这些邮箱项标记完成，drain 返回拒绝阶段；拒绝阶段是 `runtime_unavailable` 或 `runtime_mismatch` 时，会话管理器的循环打印 `"[session-manager] runtime refusal, ending actor"`（`createSessionManager`）并结束 actor，用户需要在修复后重发消息。拒绝阶段是 `runtime_refused` 时循环不结束 actor（`Gt.refusedStage === "runtime_unavailable" || Gt.refusedStage === "runtime_mismatch"`（`createSessionManager`）只列出另两种），这次 drain 处理了事件，循环照常进入下一次迭代，没有新事件就转入空闲（confirmed）。拒绝说明只在 actor 启动时解析一次，所以修正渠道配置之后，同一个 actor 收到的消息仍按原说明拒绝，直到 actor 结束；渠道仍挂接时空闲超时不结束 actor（8.4），这种情况下修正要等 actor 因其他原因结束（例如 daemon 重启）才生效（未证实推测，由静态阅读推出，未实测）。

其他会话（job 与 system 来源）在三种拒绝下都把说明交给 `handleDrainError (ZA)`，生成 `agent.error` 事件（7.7），随后 drain 抛出错误；这个错误落到会话管理器循环外层的 catch，日志写 `error in drain loop for`（`createSessionManager`），会话状态记下 `last_error`，actor 同样在这里结束，job 按"引擎未开始"的失败结算（10.3）（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 07-job-socket），job 文件的 runtime 被手工改为 `void` 或未知值后，扫描器照常认领并派生会话；drain 追加 `stage: "runtime_refused"` 的 `agent.error`，随后追加 `job.fail`；状态文件记 `last_result: failure`、`run_count: 0`，job 留在 active 目录；整个过程没有调用任何引擎函数（confirmed）。

actor 结束之后，下一条消息到达时创建新 actor，重新走一遍解析、绑定和探测：Codex、Grok 与 agy 的失败结果没有被保留，装好 CLI 并登录后下一条消息即可运行；Claude 的探测结果在启动时固定，需要重启 daemon；agy 的代理文件在启动时没有写成时同样要重启 daemon，因为只有启动时写一次（confirmed）。

改引擎的配置入口也检查历史归属。`channel.spawn` 更新渠道实例描述符时若 `runtime` 变了，`upsertChannelSpawnDescriptor (GRt)` 先调用 `checkChannelRuntimeRebindConflict (FCe)`，检查这个渠道下是否有会话持有另一个引擎的历史，有就拒绝修改并列出这些会话，要求逐个 `/clear` 之后再改；`session.config` 的处理函数 `applySessionConfigVerb (BRt)` 设置 `runtime` 时调用同一个检查（confirmed）。渠道描述符里的 `runtime` 已是被拒绝的值、而这次 `channel.spawn` 没有给出新值时，它拒绝更新并要求给出一个 runtime（`Send a runtime to replace it.`（`upsertChannelSpawnDescriptor`））（confirmed）。

后台分区不经过 actor，但遵守同一条规则（confirmed）：`createMetaSession (oRt)` 在执行分区前先看分区定义是否记有拒绝说明（frontmatter 的 `runtime` 未知或为 `void`，由 `parsePartitionDefinition (Zgt)` 经 `validateRunnableRuntimeValue (pf)` 记下），有就追加一条 `outcome` 为 `runtime_refused`、`error` 为拒绝说明的 `agent.error` 事件；分区在 agy 上而 frontmatter 写了 `prompt_mode: override` 时同样以 `runtime_refused` 和上面第 3 项的说明拒绝；否则探测 codex、grok 或 agy（claude 读启动时的缓存结果），不可用就追加一条 `outcome: "runtime_unavailable"` 的 `agent.error` 事件。两种情况都跳过本次执行并按失败计入退避（11.2），同样不改用其他引擎。pi 分区没有配置模型时走同一个分支，错误文字要求在分区 frontmatter 写 `model: provider/modelId` 或设置全局的 `pi.model`（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 04-cadence，`ALADUO_DEFAULT_RUNTIME=pi` 且没有配置 pi 模型），每个被选中的分区都在启动任何进程之前被拒绝，事件日志各记一条 `agent.error`；第一个分区被拒之后，同一次心跳仍然选了第二个分区（confirmed）。

`/model` 与 `/effort` 需要知道会话用哪个引擎，它们用 `createModelCommandResolvers (rCe)` 返回的解析函数，不做探测（confirmed）：有 actor 且其引擎为 codex、grok、agy 或 pi 时取它（`if (u?.runtime === "codex") return "codex";`（`createModelCommandResolvers`））；其余情况，包括绑定为 claude 的 actor，按来源渠道的实例描述符、渠道种类配置、宿主默认值推出。因此一个仍绑定 claude 的 actor，在渠道配置改成别的引擎之后，`/model` 按新配置的引擎解释（confirmed，静态阅读）。这个结果只决定命令按哪个引擎的语义执行（3.6），不改变 actor 的绑定。同一组函数里的 `runtimeCommandRefusal` 另按渠道配置检查一次：渠道 runtime 被拒时返回拒绝说明，解析为 `void` 时返回“这个会话没有模型或推理力度可以显示或设置”；会话管理器的 `/model`、`/effort` 读取与设置四个方法遇到这段说明都直接返回，设置方法的原因为 `runtime_rejected`，不写入任何状态（confirmed）。

### 3.4 模型与推理力度的分层默认值

模型与推理力度各有五个按引擎分开的配置键，在"全局 → 渠道种类 → 渠道实例"三层里逐键合并；每个 turn 再把这个配置值与 job frontmatter 的值、会话自己用 `/model`、`/effort` 存下的值比较，而两者的优先顺序相反：模型上 job 的值优先，推理力度上会话的值优先（confirmed）。Claude 另有一组按模型 id 配置的上下文 profile，决定这个模型的上下文窗口上限和它走哪个端点。

配置键是 `claude.model`、`codex.model`、`grok.model`、`agy.model`、`pi.model` 与对应的五个 `.effort`，登记在 `CHANNEL_CONFIG_KEY_TYPES (kW)`。`validateConfigValue (bgt)` 对两类键的校验宽严不同：模型 id 只要求去掉首尾空白后非空且不含空白，未列出的 id 也接受，写错的 id 到真正运行那一轮才报错；推理力度必须是 `low`、`medium`、`high`、`xhigh`、`max` 之一，否则立即拒绝并在错误信息里列出这五个值（confirmed）。键按引擎分开命名，所以一个渠道换了引擎之后，不会把原引擎的模型 id 带给新引擎（confirmed）。

三层合并由 `buildEffectiveChannelConfig (sxe)` 完成：它把 global、kind、instance 三层依次交给模型与推理力度各自的合并函数，两者都只是 `foldConfigLayersByKey (TO)` 的包装，按键覆盖、后面的层胜出，所以在种类层设 `codex.model` 不影响全局层的 `claude.model`。读取函数的返回值带着决定它的层名（confirmed）。

每个 turn 的最终取值由两个解析函数给出，模型与推理力度的优先顺序相反：模型先取 `let t = e.jobModel ?? e.sessionModel`（`resolveTurnModelWithLayer`），推理力度先取 `let t = e.sessionEffort ?? e.jobEffort`（`resolveTurnEffortWithLayer`）；取到显式值时 `configLayer` 为空，否则落到配置层并记下层名，`/model` 与 `/effort` 不带参数时据此说明当前值来自哪一层（confirmed）。

上游技能文档 `skills/duoduo-runtime-admin/references/model-defaults.md` 把会话自己的 `/model` 列为模型的最高优先级，代码中模型是 job frontmatter 优先，以代码为准。这个差异在实践中很少出现：`/model`、`/effort` 命令与 `session.model`、`session.effort` RPC 都只接受渠道会话，两个 RPC 的处理函数 `readOrSetSessionModel (FRt)` 与 `readOrSetSessionEffort (zRt)` 对其他会话都返回 `forbidden_kind`，job 会话通常没有会话级的值（confirmed）。pi 另有一条取值路径：它在构造 worker 时自行确定模型，顺序是会话存下的 pi 模型、job frontmatter、配置层，job 会话的配置层按种类 `job` 读取（3.5）（confirmed）。

请求的模型与实际服务的模型分开记录。drain 记录里的 `modelOrigin`、`effortOrigin` 记下配置取自哪一层；`extractServedModelFromUsage (Ckt)` 从用量数据里取出实际服务这一轮的模型，写进 `state.json` 的 `last_served_model`（`st.last_served_model = Nn`（`drainSessionMailbox`））。两者可以不同，例如 Codex 线程在 fork 之前保持它启动时的模型（3.6），或者兼容网关换了模型（confirmed）。

`claude.model_profiles`（合并后的字段名 `claudeModelProfiles`）给单个模型 id 指定它自己的上下文窗口上限，并可以另外指定它自己的端点和认证令牌；下文把一个模型 id 的这组设置称为它的上下文 profile（confirmed）。profile 只作用于 claude 引擎，与模型配置键一样在全局、种类、实例三层逐键合并，同一个模型 id 以更具体的层为准，job frontmatter 还能再覆盖一次（3.5）。每次运行前，`classifyModelContextRequirement (LG)` 把请求的模型 id 与合并后的目录比对：以 `claude-` 开头的 id 按 Claude 原生模型处理，不查目录；目录里有这个 id（带 `[1m]` 后缀的先去掉后缀再查）时得到 `profiled-external` 类别，带上窗口上限、端点和认证信息；都不命中时按未登记模型处理，窗口上限取宿主环境变量 `CLAUDE_CODE_MAX_CONTEXT_TOKENS`（设置了的话）。`profiled-external` 的要求由 `buildClaudeSettingsEnvOverrides (igt)` 转成 `CLAUDE_CODE_MAX_CONTEXT_TOKENS`、`ANTHROPIC_BASE_URL` 与认证令牌变量，连同 `claude.model_aliases` 给子代理 tier 别名（opus、sonnet、haiku、fable）指定的模型，由 `materializeClaudeSettingsFile (Kke)` 写进一个交给 SDK 的 settings 文件，文件权限为 0600（confirmed）。

`/model` 在 claude 会话上要先确定新模型的上下文 profile（confirmed）。profile 无法解析（例如配置里的条目写错）时拒绝切换并返回 `reason: "profile_error"`（`createSessionManager`），回复要求修正对应层的 `claude.model_profiles` 条目；新模型需要换用另一套上下文 profile 时，模型先存下，常驻的流式会话在下一 turn 之前重建（3.6）。

后台分区和 job 创建各有自己的规则。分区的模型取 frontmatter 的 `model`，没有时只读全局层（`ee = A.model ?? F.runtimeModels?.[G]?.model`（`createMetaSession`）），不经过种类层和实例层（confirmed）。ManageJob 创建 job 时要求显式给出模型，不从宿主默认值继承（4.2）。推理力度设为 `max` 而 Claude 模型不支持时，SDK 按 `high` 执行，`/effort max` 的回复会写明这一点（confirmed）。

### 3.5 job 的 SDK 配置叠加

job 每一轮的 SDK 配置分三步得到：先按锚点事件解析出渠道有效配置，再用 `applyJobSdkConfigOverride (_W)` 叠上 job 文件 frontmatter 里的键，最后由 `buildTurnSdkRunConfig (Okt)` 与会话管理器给出的基线取并集。叠加函数对不同的键用四种合并方式；包内的 `bootstrap/config/job.md` 自称是所有 job 会话的种类层，但除了 pi 的模型与推理力度默认值，运行时并不读它（confirmed）。

`applyJobSdkConfigOverride (_W)` 的合并方式如下（confirmed）：

| 键 | 合并方式 |
|---|---|
| `prompt_mode`、`allowedTools`、`disallowedTools`、`additionalDirectories`、`piExtensions`、`piSkills` | job 有值就整体替换 |
| `claude.tools`（字段名 `claudeTools`） | 并集，`mergeClaudeToolLists (Qke)` |
| `claudeModelProfiles`、`claudeModelAliases` | 按键覆盖，同名项以 job 为准，覆盖进来的 profile 标记 `source: "instance"`（profile 用 `overlayConfigEntriesByKey (yW)`） |
| `claudeModelProfileIssues`、`claudeModelAliasIssues`、`piConfigIssues` | 追加（pi 用 `appendPiConfigIssues (oxe)`） |

叠加之后，`buildTurnSdkRunConfig (Okt)` 把 `allowedTools`、`disallowedTools`、内置工具集（`tools`）和 `additionalDirectories` 四个列表与会话管理器给出的基线取并集。基线是自操作工具的自动批准列表（4.1）、Claude 的核心工具集和记忆目录（工具集见 3.7），所以 job 只能增加、不能去掉这些项。同一个工具同时出现在 `allowedTools` 与 `disallowedTools` 里时，它被从后者删掉（`s = i?.filter(u => !o.has(u))`（`buildTurnSdkRunConfig`）），不报任何提示（confirmed）。`allowedTools` 只影响自动批准，给 Claude 增加内置工具只能用 `claude.tools`（3.7）。

种类层取决于锚点事件的来源，而不是会话是 job。`prepareDrainTurnContext (VK)` 用锚点事件解析有效配置后再叠加 job 的键；按调度规则触发的运行，锚点是 job 扫描器（10.2）写入的 `job.spawn` 事件，来源的种类为 `cadence`，因此种类层读的是 `kernel/config/cadence.md`（包内不带这个文件）；由 Notify 等投递唤醒的运行，来源是 `route`（confirmed）。`bootstrap/config/job.md` 的注释写着 "This is the KIND layer for every job session on this host"，ManageJob 对 `extra_tools` 的说明也写着与 `kernel/config/job.md` 取并集，但代码里只有构造 pi worker 时用 `channel_kind: "job"`（`createSessionManager`）读取种类 `job` 的配置，而且只取 `pi.model` 与 `pi.effort`。`job.md` 里的 `allowedTools`、`claude.tools`、`prompt_mode` 和正文对 Claude、Codex、Grok、agy 的 job 都不生效（confirmed，静态阅读，未实测）。

job 文件在每次 drain 迭代时重新读取（第一次用启动时读到的快照，之后 `xo ? kt = await s.getJob(w.jobId)`（`createSessionManager`）），所以修改一个正在运行的 job 文件，下一轮即生效（confirmed）。

这一层还有四个不报错的边界（confirmed，第四条的后果为未证实推测）：

- 不合法的 `prompt_mode` 被丢弃：`normalizePromptMode (Rf)` 只接受 `append` 与 `override`，`parseJobFileFrontmatter (Uwe)` 只在取值合法时写回，写错的 job 按预设模式运行。
- 不合法的 `effort` 被忽略，只打一条 `[JobManager] ignoring invalid job effort` 日志。
- 在 codex 引擎上 `prompt_mode` 不起作用。ManageJob 创建时直接拒绝（4.2）；手工编辑的 job 文件只在运行时打一条 `job sets prompt_mode but resolves to the codex runtime; the setting is inert`（`createSessionManager`）警告。agy 上的 `override` 与此不同，创建时和运行时都被拒绝（3.3）。
- 给 job 设置 `additionalDirectories` 会重新打开附加目录 `CLAUDE.md` 的自动加载（判定规则见 2.2）：job 加入记忆目录以外的任何目录后，自动加载对包括记忆目录在内的所有附加目录生效，而记忆目录的 `CLAUDE.md` 就是已作为系统提示第 4 层注入的记忆板。Claude Code 是否因此把记忆板再加载一遍，未实测（第 14 节）。

JSON-RPC `job.create` 不接受这些键，SDK 配置只能经 ManageJob 或手工编辑 job 文件设置（10.1）。

### 3.6 同名命令的实现差异

`/model`、`/effort`、`/compact` 在五个引擎上各自实现，同名命令的生效时机不同：Claude 尽量在常驻会话上即时生效，Codex 先存下、下一条消息 fork 线程时生效，Grok 与 agy 通过 ACP 即时设置，pi 先存下、下一 turn 重建 worker 时生效；`/compact` 只有 Claude 渠道会话交给 SDK 原生处理，其余引擎调用适配器的 `compact()`（confirmed）。

| 命令 | claude | codex | grok | agy | pi |
|---|---|---|---|---|---|
| `/model <id>` | 常驻会话存在、且新模型不需要换用另一套上下文 profile（3.4）时，调用 SDK 的 `setModel` 即时生效；需要换用时存为 `stored_pending_rebuild`，下一 turn 之前重建常驻连接；profile 无法解析时拒绝；其余情况存下，下一 turn 生效 | 存下并置 `pending_model_fork`，下一次 drain 从当前线程 fork | 已有 ACP 会话时调用 `session/set_model` 即时生效，否则存下 | 已有 ACP 会话时以 `session/set_config_option`（`configId: "model"`）即时设置并核对回报的当前值，否则存下 | 校验 `provider/modelId` 格式后存下；worker 的构造参数变了，下一 turn 重建 worker |
| `/effort <level>` | 即时应用或下一条消息生效；`max` 在不支持的模型上按 `high` 执行 | 下一条消息生效 | 已有会话时随 `session/set_model` 的 `reasoningEffort` 应用并核对，否则存下 | 已有会话时以 `session/set_config_option`（`configId: "thought_level"`）应用，当前模型不提供这一级时拒绝；否则存下 | 存下，下一 turn 重建 worker 时生效 |
| `/compact` | 渠道会话：作为输入交给 SDK 的原生压缩命令，会调用模型；非渠道会话：回复 `/compact is only available in interactive sessions.` | `thread/compact/start` | ACP 扩展方法 `_x.ai/compact_conversation`；会话尚未开始时返回提示 | 把文字 `/compact` 作为一条 prompt 发给 agy；会话尚未开始时返回提示 | worker 的 compact 帧 |

这些分支分布在三处（confirmed）。`/model` 的写入在会话管理器的 `setSessionModel` 方法里，按引擎分支（Grok 与 agy 共用一支），各自把 `model_runtime` 写成对应的引擎名；回复文字在 `executeGatewayCommand (nst)` 里按引擎给出，例如 Codex 会话回复 "Codex session — a switch takes effect from the next message."，Grok 与 agy 会话回复这次切换作用于正在运行的会话。`/compact` 在 drain 里分流：`if (Ou === "/compact" && (n.runtime === "claude" \|\| n.runtime === void 0))`（`drainSessionMailbox`）只拦下 Claude，渠道会话放行给 SDK，非渠道会话回复不可用；其余引擎进入 history-control 命令的处理函数（见下文），调用适配器的 `compact()`，成功时回复 `History compacted (runtime: …)`。

Grok 与 agy 上清除会话模型（`/model` 重置）只清掉存下的值，回复写明正在运行的 ACP 会话保持当前模型，直到 `/clear` 重建会话；即时切换失败时以 `runtime_rejected` 拒绝，日志写 `live model switch failed`（`createSessionManager`）（confirmed）。两者在每个 turn 开始前都把存下的模型与推理力度与适配器记录的当前值比较，不同就重新应用，所以 agy 子进程重启后存下的设置会再次生效（confirmed）。

存下的推理力度在当前模型上用不了时，v0.9.0 起这一轮照常运行，会话收到一次说明（confirmed）。Grok 的重新应用没有得到确认、或 agy 的重新应用失败时，适配器记一条告警（`"grok effort re-apply was not confirmed — continuing the turn"`（`createGrokAcpAdapter`）、`"agy effort re-apply failed — continuing the turn"`（`createAgyAcpAdapter`）），再由 `createEffortNoticeDeduper (Hwe)` 生成一段方括号说明，作为一个文本块放在这一轮 prompt 的前面。说明由 `renderEffortNoticeText (Gpt)` 写出：请求的力度在这个模型上不提供（agy 回报的可选级别里没有它）或没有被运行时确认，这一轮实际运行的力度（已知时），以及可选级别（agy）。同一个模型与请求力度的组合只说明一次，重新应用成功后计数清零。v0.8.10 的 Grok 在这种情况下不告诉会话。

Codex 的延迟生效靠两个状态字段完成（confirmed）。每次 drain 开始，`clearModelOverrideOnRuntimeFlip (vxt)` 先检查存下的模型是不是为另一个引擎设的，是就清掉，避免把一个引擎的模型 id 交给另一个引擎；接着对非 stateless 的 Codex 会话，`resolvePendingModelFork (wxt)` 把 `pending_fork_to` 设为当前线程 id。Codex 适配器据此在 `thread/fork`、`thread/resume`、`thread/start` 三种请求中选一种，fork 失败时退回 `thread/start`。

Codex 的 `/cancel` 在 v0.8.10 改为立即发出中断（confirmed）。取消信号到达时，`createCodexAppServerAdapter (CS)` 马上向 app-server 发 `turn/interrupt`，带上已知的 turn id，turn 还没开始、id 尚未返回时带空串（`turnId: D ?? ""`（`createCodexAppServerAdapter`））；此前它要先等 turn id，最多等 2 秒，启动途中的取消因此到不了 Codex，这一轮会跑完，下一条消息还会被并进这一轮（上游 CHANGELOG v0.8.10）。同一版本里，Codex 报告的 MCP 工具调用与 dynamic 工具调用带上了自己的参数（`input: e.arguments`（`mapItemStartedToExecEvent`）），此前这两类工具调用以空输入写进事件日志，所以 Codex 会话的 Skip 也记不下理由（5.2、4.5）。

history-control 类命令只有 `/compact` 一个：`runHistoryControlCommand (_xt)` 只识别它，其他命令得到 `Unrecognized history-control command` 回复（confirmed）。运行时不提供撤销命令。命令在网关的分流见 6.2。

### 3.7 权限、工具白名单与认证

五个引擎在无人值守时都不向人请求权限，但各自用不同的机制达到这一点：Claude 默认 `bypassPermissions`，Codex 固定 `approvalPolicy: "never"` 并按沙箱级别限制写入范围，Grok 以 `--always-approve` 启动，agy 以 `--dangerously-skip-permissions` 启动，pi 的 worker 没有权限参数；内置工具集由 duoduo 按白名单指定的是 Claude 与 agy，Grok 按禁用列表去掉几个工具，Codex 的内置工具无法关闭（confirmed）。

| 引擎 | 权限 | 内置工具集 | duoduo 自操作工具的挂载方式 | 思考输出 |
|---|---|---|---|---|
| claude | `permissionMode` 取运行配置值，否则 `ALADUO_PERMISSION_MODE`，否则 `bypassPermissions` | 显式白名单：`CLAUDE_CORE_TOOLS (Mg)` 的 15 个工具加 `claude.tools` 追加项；`disallowedTools` 只对 MCP 工具生效 | 进程内 MCP 服务器 `aladuo`，工具名为 `mcp__aladuo__<名称>` | 按会话推理力度交给 SDK |
| codex | `approvalPolicy: "never"`；沙箱级别由 `ALADUO_CODEX_SANDBOX` 决定 | Codex 自带，无法关闭；`disallowedTools` 被忽略，只记一条 debug 级日志 | `dynamicTools` 挂在名为 `aladuo` 的命名空间下，并把该命名空间设为 direct-only | 握手时退订三类推理增量通知 |
| grok | 以 `--always-approve` 启动 | Grok 自带；agent profile 禁用 `CreateGoal`、`UpdateGoal`，后台分区再禁用 `Task`；PreToolUse 钩子另外拒绝几类调用（见下文） | 标准 MCP：会话请求的 `mcpServers` 里一项名为 `aladuo` 的 stdio 服务器 `duoduo mcp-bridge`，它把请求转发到 daemon unix socket 上的 `/mcp` | 推理力度经 ACP 设置并校验是否生效 |
| agy | 以 `--dangerously-skip-permissions` 启动 | 显式白名单：duoduo 写的代理文件列出 9 个内置工具，会话代理另带一个只有 5 个工具的 `helper` 子代理，分区代理去掉 `invoke_subagent` 与 `send_message` | 两个标准 MCP 服务器：会话请求里的 `aladuo`（ManageJob 以外的工具）和代理文件里声明、由 agy 自己启动的 `aladuo-jobs`（只有 ManageJob）；分区只有 `aladuo` | 推理力度以 `thought_level` 配置项设置并核对 |
| pi | worker 的 init 帧不含权限参数 | pi 自带；worker 按 init 帧里的排除列表去掉工具，排除列表由运行配置的 `disallowedTools` 得来 | worker 内注册的自定义工具，其中五个经 daemon RPC 回调执行（4.1） | 以 `thinking_level` 交给 worker |

Claude 的权限回退是无条件的（confirmed）。Claude 适配器取 `let o = t.permissionMode ?? process.env.ALADUO_PERMISSION_MODE ?? "bypassPermissions"`（`createAgentSdkAdapter`），而会话的运行配置只从基线复制 `permissionMode`，会话管理器给出的基线不含这个键，所以实际取值就是环境变量或 `bypassPermissions`，与运行模式无关。`system.config` 报告里的 `permission_mode` 在环境变量未设置时显示默认值 `"default"`（`buildSdkConfigReport (SRt)`），与实际使用的 `bypassPermissions` 不一致，排查权限问题时以适配器的取值为准（confirmed，静态阅读）。

Claude 的内置工具集是显式白名单（confirmed）。渠道与 job 会话把 `CLAUDE_CORE_TOOLS (Mg)` 的 15 个工具（Bash、Read、Write、Edit、Grep、Glob、Agent、TaskStop、Skill、ToolSearch、TaskCreate、TaskGet、TaskUpdate、TaskList、SendMessage）作为 `tools` 传给 SDK，渠道或 job 配置的 `claude.tools` 只能追加；后台分区用另一组 6 个工具，见 11.4。`allowedTools` 只决定自动批准，其中不在内置工具集里的内置工具会触发一条告警；`disallowedTools` 被拆成两部分，只有 `mcp__` 开头的项传给 SDK，内置工具名被忽略并告警（`allowlist-only via claude.tools`（`createAgentSdkAdapter`））。

Codex 的沙箱级别来自环境变量（confirmed）。适配器用 `resolveCodexSandboxForPermissionMode (imt)` 把运行配置的 `permissionMode` 与构造时的沙箱参数合成沙箱级别：`bypassPermissions`、`acceptEdits`、`dontAsk` 对应 `workspace-write`，`plan` 对应 `read-only`，其他取值或没有值时取构造参数。会话的运行配置不带 `permissionMode`，因此实际取构造参数；会话管理器构造 Codex 适配器时传入 `sandbox: PS()`（`createSessionManager`），即 `resolveCodexSandbox (PS)` 读出的 `ALADUO_CODEX_SANDBOX`：`read-only`、`danger-full-access`，其余值和未设置都是 `workspace-write`。

Codex 的内置工具不能禁用：适配器发现运行配置带 `disallowedTools` 时只记一条 debug 级日志，非开发环境下缺省的日志级别是 warn，这条提示因此不会输出（confirmed；日志函数与级别解析没有真名，级别为静态阅读）。

duoduo 的工具在 Codex 上以 `dynamicTools` 挂在命名空间 `aladuo` 下（`ALADUO_TOOL_NAMESPACE (XC)`），线程参数同时带上 `features.code_mode.direct_only_tool_namespaces`（`buildCodexDirectOnlyToolConfig (_6)`），使这些工具保持为模型可直接调用的工具（confirmed；"不设置时会被 Codex 的代码执行层包装"这一动机来自上游说明，未证实推测）。

Codex 适配器在握手时退订 `item/reasoning/summaryTextDelta`、`item/reasoning/summaryPartAdded`、`item/reasoning/textDelta` 三类推理增量通知（confirmed）。适配器仍保留处理这些通知的分支；Codex 是否因此不再发送推理文本，取决于 Codex 自己的实现，本包内看不到（未证实推测）。

Grok 的工具策略由两部分组成（confirmed）。第一部分是 agent profile：`grokAgentProfile (fSe)` 按适配器的会话种类给出名为 `duoduo` 的 profile，前台会话禁用 `GROK_SESSION_DISALLOWED_TOOLS (N6)` 列出的 `CreateGoal`、`UpdateGoal`，后台分区禁用 `GROK_PARTITION_DISALLOWED_TOOLS (dSe)`，即这两个再加 `Task`；profile 随 `session/new`、`session/load` 的 `_meta.agentProfile` 发出。第二部分是客户端钩子：同一个 `_meta` 里的 `"x.ai/hooks"` 由 `grokClientHooks (pSe)` 给出，对所有工具（`matcher: "*"`）注册一个 PreToolUse 回调，Grok 每次调用工具之前向 daemon 发 `_x.ai/hooks/run` 请求，由 `decideGrokToolGate (Smt)` 应答：`CreateGoal` 与 `UpdateGoal` 被拒，说明目标与定时工作归 duoduo 管、请用 aladuo 服务器的 ManageJob 建 job；名字以 `duoduo-body-relay__` 开头的 tether relay 工具被拒，说明这个会话已经运行在 duoduo 里；后台分区里的 `spawn_subagent` 被拒；带 `subagentType` 的 `aladuo__Skip`（子代理调用的 Skip）被拒；其余调用放行，每次拒绝记一条 `"grok tool gate denied a call"`（`createGrokAcpAdapter`）日志。v0.8.10 的 profile 禁用的是 Grok 的 `scheduler_*`、`monitor`、`workflow`、`update_goal` 六个工具，不区分会话种类，也没有钩子。禁用这些工具是为了避免与 duoduo 的 job 调度重叠，这一动机来自拒绝说明的文字，Grok 是否完全按 profile 与钩子执行取决于 Grok CLI，未证实推测。

Grok 与 agy 的自操作工具从 v0.9.0 起经标准 MCP 取得（confirmed）。`main (nIt)` 创建一个 `createSessionMcpRegistry (dp)`，交给会话管理器、`createDaemon (eIt)` 和后台分区。适配器建立时向它登记一个工厂函数与可用工具列表，换回一个 32 字节随机数的 base64url 令牌；令牌只存在 daemon 内存里，适配器关闭时撤销，daemon 退出即失效。`registerSessionMcpRoute (bIe)` 只挂在 unix socket 监听器上（`bIe(r, e.sessionMcp ?? dp())`（`createDaemon`）），收到 `POST /mcp` 时从 `Authorization: Bearer` 头取令牌，查不到返回 401，查到就为这一个请求新建一个 MCP 服务器实例（`createAladuoMcpServer (Qy)`，只注册登记时允许的工具），以无状态的 Streamable HTTP 传输应答（6.1）。引擎拿到的是一条 stdio 服务器的启动命令：`buildMcpBridgeServerSpec (eO)` 给出名为 `aladuo` 的服务器，命令是 daemon 所用的 Node 加包内 `cli.js mcp-bridge`，环境变量 `DUODUO_MCP_SOCKET` 与 `DUODUO_MCP_TOKEN` 带上 socket 路径与令牌；cli 侧的 `runMcpBridge (eCe)` 从 stdin 逐行读 JSON-RPC 消息，转发到 socket 上的 `/mcp`，把应答写回 stdout，HTTP 非 200 时回一个 `-32603` 错误（confirmed，cli 侧静态阅读）。v0.8.10 的 Grok 改用 `x.ai/mcp/sdk_call` 反向请求调用 daemon 进程内的 MCP 服务器，v0.9.0 删掉了这条通道；上游 CHANGELOG 说这样 Grok 的 2.x 与 1.0.x 两个发布渠道都能使用全部工具，前者是否曾缺少工具不在本 bundle 内，未证实推测。

agy 的内置工具由 daemon 启动时写的代理文件决定（confirmed）。`writeAgyAgentFiles (Nmt)` 经 `writeAgyAgentDefinitions (Dmt)` 在运行目录的 `agy/.agents/agents/` 下写三份带 YAML frontmatter 的文件，每次 daemon 启动都重写：`duoduo-session/agent.md`（会话代理，工具为 `read_file`、`run_command`、`manage_task`、`send_message`、`invoke_subagent`、`write_file`、`edit_file`、`search_web`、`ask_question`，子代理只有同目录的 `helper.md`，并声明一个 MCP 服务器 `aladuo-jobs`，启动命令就是上一段的 `duoduo mcp-bridge`）、`duoduo-session/helper.md`（通用子代理，只有 `read_file`、`run_command`、`write_file`、`edit_file`、`search_web`）和 `duoduo-partition/agent.md`（分区代理，去掉 `invoke_subagent` 与 `send_message`，不声明 MCP 服务器）。适配器以 `--agent duoduo-session` 或 `--agent duoduo-partition` 启动 agy（`formatAgyAgentName (DS)`），白名单之外的内置工具（上游技能文档列出 `schedule`、`run_workflow`、swarm 与自定义子代理类工具）因此不可用；白名单对 agy 的约束力取决于 Antigravity CLI，未证实推测。文件写不成时 agy 在这次 daemon 运行期间不可用（3.2）。

agy 会话的 duoduo 工具分在两个服务器上（confirmed）。会话种类的适配器登记两个令牌：一个对应 ManageJob 以外的工具（`aladuo`，在 `session/new` 或 `session/resume` 的 `mcpServers` 里发出），另一个只对应 ManageJob（`AGY_JOBS_SERVER_NAME (aO)`，即 `aladuo-jobs`），后者的令牌经 agy 子进程环境里的 `DUODUO_MCP_SOCKET`、`DUODUO_MCP_TOKEN` 传给 agy 按代理文件自行启动的 bridge；分区适配器只登记一个不限工具的令牌，分区上下文本来就没有 ManageJob（4.1）。上游 CHANGELOG 说 agy 的技能与 MCP 工具共用约 2 万 token 的额度，所以 ManageJob 放在一个首条 prompt 时才启动的服务器上；这一动机与额度数字不在 bundle 内，未证实推测，延迟加载对模型的说明见 2.4。agy 报告的工具调用经 `canonicalAgyToolName (F6)` 统一命名：经 `call_mcp_tool` 间接调用、且服务器与工具都在上述两份列表里的，以及带 `mcp_aladuo_` 前缀的，都写成 `mcp__aladuo__<名称>`；Grok 经 `use_tool` 或带 `aladuo__` 前缀的调用由 `canonicalGrokToolName (gSe)` 做同样的统一，所以事件日志与 Skip 判定在 Claude、Grok、agy 这三个经 MCP 挂载的引擎上看到同一套工具名（confirmed）。

pi 的内置工具由 pi SDK 提供。worker 创建 pi 会话时以 init 帧里的 exclude_tools 作为排除列表、noContextFiles 为 true 关闭 pi 自己的上下文文件加载（pi-worker.js 字面量）（confirmed）。daemon 侧的 `createPiWorkerAdapter (tN)` 在构造 worker 之前把运行配置的 `disallowedTools` 去重后填进这个排除列表；worker 构造之后排除列表再变化，只记一条 debug 级日志，要等 worker 重建才生效；运行配置里 Claude 的内置工具集在 pi 上被忽略，会话管理器构造的适配器为此记一条告警（confirmed）。

认证按引擎分开，只有 Claude 由 duoduo 管理凭据来源（confirmed）：

- **Claude。** 来源取 `ALADUO_CLAUDE_AUTH_SOURCE`，其次是 `ALADUO_AUTH_SOURCE`（`readClaudeAuthSourceEnv (IJ)`），合法值为 `claude_code_local`、`anthropic_api_key`、`compatible_endpoint`。凭据以 `ANTHROPIC_*` 环境变量的形式写进宿主的 `.env`，daemon 启动时加载它们，引擎进程继承 daemon 的环境（7.3）。`anthropic_api_key` 使用 `ANTHROPIC_API_KEY`；`compatible_endpoint` 是 Anthropic 兼容端点，使用 `ANTHROPIC_BASE_URL` 与 `ANTHROPIC_AUTH_TOKEN`。来源为 `claude_code_local` 时，daemon 启动时删除 `HOST_MODEL_ENV_KEYS (xJ)` 列出的全部变量，引擎使用本机 Claude Code 的登录状态，`system.config` 报告也不再列出这些变量。按模型 id 配置的端点与令牌见 3.4 的上下文 profile。
- **Codex、Grok 与 agy。** 使用各自 CLI 的登录状态（`codex login`、`grok login`，agy 在交互式 `agy` 会话里登录一次），可用性探测对三者都只检查 CLI 是否装了，v0.8.9 起 Codex 也不再检查登录（3.2）。Grok 与 agy 的不可用提示与崩溃提示要求的就是这些登录方式（`renderRuntimeUnavailableGuidance (xxt)`、`renderDrainErrorRuntimeHint (bxt)`）。
- **pi。** 使用 pi agent 目录下的 `auth.json` 与 `models.json`（3.2）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| runtime 取值在一处定义为六值与五引擎两个数组，成员判定各查一个 | `ih = ["claude", "codex", "grok", "agy", "pi", "void"], BR = ["claude", "codex", "grok", "agy", "pi"]`（`initChannelProtocolModule`）；`return typeof e == "string" && ih.includes(e)`（`isAgentRuntime`）；`isSupportedRuntime (ff)`；`isKnownRuntimeValue (JR)` | confirmed（`isSupportedRuntime (ff)` 调用的五引擎判定函数没有真名） |
| 两级校验返回拒绝说明，不改用默认值；第二级拒绝 void | `which is not a runtime this duoduo knows. Valid runtimes:`（`validateKnownRuntimeValue`）；`which never runs a model, so it cannot run there.`（`validateRunnableRuntimeValue`） | confirmed |
| 渠道配置、配置键与 channel.spawn 接受六值；渠道配置的非法值记为拒绝说明 | `let t = rq(e, "This channel's config");`（`parseChannelRuntimeField`）；`runtimeRefusal: t.reason`（`parseChannelRuntimeField`）；`...vot(e.runtime),`（`parseChannelConfigFields`）；`case "runtime": return JR(t) ? {`（`validateConfigValue`）；`if (!CCe.includes(a)) return {`（`upsertChannelSpawnDescriptor`） | confirmed |
| job、ManageJob、分区与默认值只接受五个引擎 | `let f = pf(n.runtime, "This job");`（`runManageJobTool`）；`pf(me.frontmatter.runtime,`（`createSessionManager`）；`u = pf(i.data?.runtime,`（`parsePartitionDefinition`）；`let r = pf(n, "ALADUO_DEFAULT_RUNTIME");`（`resolveDefaultRuntime`） | confirmed |
| 宿主默认值来自 `ALADUO_DEFAULT_RUNTIME`，未设置或为空时取 claude，不合法时抛错 | `if (n.length === 0) return "claude";`（`resolveDefaultRuntime`）；`if (!r.ok) throw new mv(r.reason);`（`resolveDefaultRuntime`）；`this.name = "InvalidRuntimeError"`（`initRuntimeValidationModule`） | confirmed |
| daemon 启动时校验默认值，不合法即退出 | `u(process.env), delete process.env[tu], co();`（`main`） | confirmed（`ho()` 在加载 `.env` 之后、取写锁之前；抛出的错误由入口的 `[pid0] fatal startup error` 处理并以退出码 1 结束，静态阅读） |
| 渠道会话按实例、种类、默认取值并记来源标签；实例层的拒绝优先，种类层的拒绝只在实例层无合法取值时生效 | `source: "inherited"`（`resolveLayeredChannelRuntime`）；`return e?.runtimeRefusal ? {`（`resolveLayeredChannelRuntime`）；`(await at(e, t).catch(() => null))?.source_channel_id`（`resolveSessionChannelRuntime`） | confirmed |
| 分层函数被会话管理器之外的各处共用 | `return (l.ok ? l.runtime : void 0) ?? co()`（`createModelCommandResolvers`）；`runtime: y.runtime ?? co(),`（`describeChannelInstance`）；`if (!y.ok) throw new ft(y.reason);`（`describeChannelInstance`）；`runtimeRefusal: n.reason`（`buildEffectiveRuntimeFields`）；`...pgt(o, i),`（`buildEffectiveChannelConfig`） | confirmed |
| job 会话按 frontmatter、默认取值 | `? "explicit" : "default"`（`createSessionManager`） | confirmed |
| 来源标签只进告警日志；拒绝负载里的 runtime_source 另算，在 actor 上恒为 explicit | `but it is unavailable`（`createSessionManager`）；`runtime_source: n.runtime ? "explicit" : "default"`（`drainSessionMailbox`） | confirmed（静态阅读） |
| 分区 frontmatter 的 runtime 被拒时记下拒绝说明并写日志，不回到默认 | `runtimeRefusal: c,`（`parsePartitionDefinition`）；`[playlist] ${c}`（`parsePartitionDefinition`） | confirmed |
| void 会话的判定与各处处理：入站只写出站队列，命令不执行，投递不进邮箱，wake 与 compact 拒绝，/model 与 /effort 拒绝，不挂接，空闲压缩跳过 | `return r.ok && r.runtime === "void"`（`isVoidRuntimeSession`）；`Ju = "This session never runs a model (runtime void)."`（`initVoidRuntimeModule`）；`"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`）；`return await Ha(e, r), t?.emit("session.output", {`（`writeVoidSessionOutboxRecord`）；`"[route] delivered to void session outbox (no mailbox, no wake)"`（`deliverRouteEventToSession`）；`reason: "void_session",`（`scheduleSessionWakeRecord`）；`reason: "void_session",`（`enqueueSessionCompactCommand`）；`It has no model or effort to show or set.`（`createModelCommandResolvers`）；`await Gu(e, o) \|\| t.attachChannel(o, s)`（`createVoidAwareAttachmentCallbacks`）；`x.runtimeRefusal \|\| x.runtime === "void"`（`createIdleCompactSweeper`） | confirmed |
| 渠道会话取值被拒或解析为 void 时 actor 记下拒绝说明，取值被拒时不探测 | `"[session-manager] channel runtime refused"`（`createSessionManager`）；`A message queued before it became void was not run.`（`createSessionManager`）；`let _e = kt.ok ? await x(Jt) : null; _e && !_e.ok && (On = _e.reason`（`createSessionManager`）；`runtimeRefusal: pa,`（`createSessionManager`） | confirmed |
| drain 先于不可用检查以 runtime_refused 拒绝 | `stage: "runtime_refused",`（`drainSessionMailbox`）；`${n.runtimeRefusal} Request was not executed.`（`drainSessionMailbox`） | confirmed |
| 渠道会话只在 runtime_unavailable 与 runtime_mismatch 时结束 actor | `Gt.refusedStage === "runtime_unavailable" \|\| Gt.refusedStage === "runtime_mismatch"`（`createSessionManager`） | confirmed（runtime_refused 之后 actor 继续存在，静态阅读） |
| channel.spawn 不沿用描述符里被拒的 runtime | `${s.runtimeRefusal} Send a runtime to replace it.`（`upsertChannelSpawnDescriptor`） | confirmed |
| 其他会话缺省为 claude | `runtime: $?.runtime ?? X?.runtime ?? "claude"`（`createSessionManager`） | confirmed |
| ManageJob 建 job 时先校验参数，再解析并写入 runtime | `if (!f.ok) throw new Error(f.reason);`（`runManageJobTool`）；`let m = f.runtime ?? t.callerRuntime ?? co()`（`runManageJobTool`） | confirmed |
| Claude 由 daemon 进程内调用 SDK，校验原生二进制；设了可执行文件路径就跳过校验 | `query: Ebe({`（`createAgentSdkAdapter`）；`[agent-sdk] native Claude Code binary for`（`verifyClaudeCodeRuntimeAvailable`）；`if (uS(process.env.CLAUDE_CODE_EXECUTABLE)) return;`（`verifyClaudeCodeRuntimeAvailable`）；`r.pathToClaudeCodeExecutable = a`（`createAgentSdkAdapter`） | confirmed（SDK 内部的进程启动未证实） |
| Claude 探测 5 秒超时，结果缓存到退出，执行时读缓存 | `Tbe = 5e3`（`initAgentSdkAdapterModule`）；`probeClaudeAvailability (Obe)`；`Mc?.ok === !1 ? Mc.reason : void 0`（`claudeUnavailableReason`）；`then restart the daemon.`（`renderRuntimeUnavailableGuidance`） | confirmed |
| Codex 是常驻 app-server 子进程，启动参数关闭遥测，探测只有 `--version` | `this.proc = jmt(this.binary, ["app-server", ...BSe]`（`initCodexAppServerModule`）；`Wwe = Object.freeze(["-c", "analytics.enabled=false", "-c", "feedback.enabled=false"])`（`initCodexTelemetryArgsModule`）；`["--version"]`（`checkCodexAvailability`）；`Vmt = 5e3`（`initCodexAppServerModule`） | confirmed（v0.8.9 的 `checkCodexAvailability` 体内只有这一次子进程调用；v0.8.8 另有一次 `login status`） |
| Grok 是常驻 ACP 子进程，环境去掉 `GROK_HOME` 并关闭遥测；探测只有 `--version`，区分超时与未安装 | `"--always-approve"`（`createGrokAcpAdapter`）；`delete I.GROK_HOME;`（`createGrokAcpAdapter`）；`GROK_TELEMETRY_ENABLED: "false"`（`initGrokTelemetryEnvModule`）；`timeout: Ry`（`checkGrokAvailability`）；`did not answer '--version' within`（`checkGrokAvailability`）；`Ry = 5e3, sht = 2e3`（`initAcpProcessConstantsModule`） | confirmed |
| agy 每个适配器一个 ACP 子进程，参数关闭遥测、跳过权限、按会话种类选代理，工作目录在运行目录的 `agy/` 下 | `args: ["acp", ...ySe, "--dangerously-skip-permissions", "--process-per-session", "--agent", DS(o)]`（`createAgyAcpAdapter`）；`ySe = Object.freeze(["--disable-telemetry"])`（`initAgyTelemetryArgsModule`）；`formatAgyAgentName (DS)`；`cwd: xSe(e.runtimeDir)`（`createAgyAcpAdapter`）；`return uy.join(e, "agy")`（`resolveAgyRuntimeDir`） | confirmed |
| agy 的探测先看代理文件是否写成，再运行 `--version`，原因区分超时与未安装 | `reason: sO`（`checkAgyAvailability`）；`did not answer '--version' within`（`checkAgyAvailability`）；`is not installed or not in PATH. Install the Antigravity CLI`（`checkAgyAvailability`）；`Without them agy would run with every built-in tool.`（`writeAgyAgentFiles`） | confirmed |
| Grok 与 agy 的子进程经同一辅助函数启动：请求没有计时器、只随中止信号结束；不处理的子进程请求以 -32601 应答；stdin 错误只记日志；关闭时先 SIGTERM 后 SIGKILL | `if (g?.aborted) return Promise.reject(new Gn);`（`spawnAcpJsonRpcProcess`）；`does not implement`（`spawnAcpJsonRpcProcess`）；`stdin error:`（`spawnAcpJsonRpcProcess`）；`n.kill("SIGTERM")`（`spawnAcpJsonRpcProcess`）；`oht = -32601, Ry = 5e3`（`initAcpProcessConstantsModule`）；`label: "grok ACP",`（`createGrokAcpAdapter`）；`label: "agy ACP",`（`createAgyAcpAdapter`） | confirmed（否定性证据：`spawnAcpJsonRpcProcess` 的 `request` 体内没有 `setTimeout`；v0.8.10 Grok 的 1 小时与 30 秒上限只在旧 bundle 里） |
| pi 运行包内 worker，无探测；Node 路径在 Homebrew 下改用 `opt` 链接 | `"pi-worker.js"`（`resolvePiWorkerCommand`）；`command: oy,`（`resolvePiWorkerCommand`）；`oy = umt(process.execPath)`（`initNodeExecPathModule`）；`amt = /^(.+)\/Cellar\/`（`initNodeExecPathModule`）；`encodePiWorkerFrame (oK)` | confirmed |
| 启动时先写 agy 代理文件，再并行运行四个探测并打印结果，pi 恒可用 | `await M(d.runtimeDir);`（`main`）；`Promise.all([g(), y(), b(), k()])`（`main`）；`"[pid0] available runtimes at boot"`（`main`）；`agyReason: A ? void 0 : E()`（`main`） | confirmed |
| 两个列表读启动缓存，ManageJob 的 runtime 参数据此列出可用引擎；ManageJob 列表在全部失败时仍放入 claude，channel.describe 不补 | `isClaudeAvailable (lH)`；`isCodexAvailable (S6)`；`isGrokAvailable (A6)`；`isAgyAvailable (q6)`；`q6() && e.push("agy"), e.length === 0 && e.push("claude"), e.push("pi")`（`listSelectableJobRuntimes`）；`l() && c.push("agy"), c.push("pi")`（`describeChannelInstance`）；`let t = Zmt(),`（`buildJobRuntimeSchemaField`）；`Available here:`（`renderJobRuntimeFieldDescription`） | confirmed |
| system.runtime.info 返回实例身份，不含引擎列表 | `runtime_mode: "host",`（`createDaemon`）；`O.method === "system.runtime.info"`（`createDaemon`） | confirmed |
| 创建 actor 时重新探测 codex、grok、agy，失败不保留 | `f = OZ(c), p = e.grokAvailability ?? Gc`（`createSessionManager`）；`_ = e.agyAvailability ?? Kc, b = e.agyAdapterFactory ?? MS, v = OZ(_)`（`createSessionManager`）；`checkAgyAvailability (Kc)`；`checkCodexAvailability (Wc)`；`checkGrokAvailability (Gc)`；`memoizeAvailabilityProbeUntilOk (OZ)` | confirmed |
| 先写 runtime 再探测，探测只针对 codex、grok、agy | `x = w => w === "codex" ? f() : w === "grok" ? y() : w === "agy" ? v() : void 0`（`createSessionManager`）；`but it is unavailable`（`createSessionManager`） | confirmed |
| 没有回落到 Claude 的分支 | `refusing to fall through to Claude`（`createSessionManager`） | confirmed |
| pi 没有模型时记为不可用原因 | `pi binds its model when the worker is built, and this session has none.`（`createSessionManager`） | confirmed |
| drain 以 runtime_unavailable 拒绝，claude 读启动探测结果 | `stage: "runtime_unavailable"`（`drainSessionMailbox`）；`n.runtime === "claude" ? cS() : void 0`（`drainSessionMailbox`） | confirmed |
| 不可用提示按引擎生成 | `"- Nothing to install: the pi runtime ships inside duoduo."`（`renderRuntimeUnavailableGuidance`）；`"Agent runtime 'agy' is unavailable. Request was not executed."`（`renderRuntimeUnavailableGuidance`） | confirmed |
| agy 上的 `prompt_mode: override` 在 drain、ManageJob 创建、配置写入和分区运行四处被拒，说明文字只有一份 | `return e === "agy" && t === "override"`（`isAgyPromptOverrideRefused`）；`so prompt_mode: override is refused on agy.`（`initChannelConfigFrontmatterModule`）；`if (fe.length > 0 && Wt === "agy")`（`drainSessionMailbox`）；`noteSuffix: "runtime_refused=agy_prompt_override"`（`drainSessionMailbox`）；`if (_c(m, c)) throw new Error(Ua);`（`runManageJobTool`）；`error: Ua`（`checkAgyPromptOverrideLayer`）；`if (_c(G, A.prompt_mode)) return await D(Ua, "runtime_refused");`（`createMetaSession`） | confirmed（配置写入经两个没有真名的合并函数调用 `checkAgyPromptOverrideLayer`，它们的调用方是 `applySessionConfigVerb`，静态阅读） |
| 每次拿到会话 id 都记下所属引擎，/clear 清空，不符即以 runtime_mismatch 拒绝 | `st.sdk_session_runtime = Wt`（`drainSessionMailbox`）；`sdk_session_runtime: null`（`createSessionManager`）；`stage: "runtime_mismatch"`（`drainSessionMailbox`） | confirmed |
| 不符提示对所有会话给出"改回去"，换引擎的做法按会话类型不同，并要求先摘要旧历史 | `"Session histories cannot move between runtimes, so choose one:"`（`renderRuntimeMismatchGuidance`）；`- Keep this session: set the runtime back to`（`renderRuntimeMismatchGuidance`）；`this job's owner decides whether the job starts a new session on`（`renderRuntimeMismatchGuidance`）；`If you switch, recover the prior work first`（`renderRuntimeMismatchGuidance`） | confirmed |
| 渠道会话把拒绝说明写成回复并返回拒绝阶段，其他会话走 handleDrainError 后抛错 | `if (Pi(t) === "channel") {`（`drainSessionMailbox`）；`refusedStage: Ue`（`drainSessionMailbox`）；`handleDrainError (ZA)` | confirmed |
| 渠道会话的拒绝阶段结束 actor；其他会话的错误在外层 catch 结束 actor | `"[session-manager] runtime refusal, ending actor"`（`createSessionManager`）；`error in drain loop for`（`createSessionManager`） | confirmed |
| channel.spawn 与 session.config 改 runtime 前检查历史归属 | `checkChannelRuntimeRebindConflict (FCe)`；`Send /clear in each of those sessions first`（`checkChannelRuntimeRebindConflict`）；`if (s && a !== s.runtime) {`（`upsertChannelSpawnDescriptor`）；`let b = await FCe(e, t, d, i.runtime);`（`applySessionConfigVerb`） | confirmed |
| 分区的 runtime 被拒、所用的引擎不可用、或 pi 分区没有配置模型时写 agent.error 并跳过 | `if (A.runtimeRefusal) return await D(A.runtimeRefusal, "runtime_refused");`（`createMetaSession`）；`D = async (fe, ze = "runtime_unavailable") => {`（`createMetaSession`）；`pi partition has no model: set`（`createMetaSession`）；`f = e.agyAvailability ?? Kc`（`createMetaSession`）；`sessionKind: "partition",`（`createMetaSession`） | confirmed |
| `/model` 的引擎解析不探测，只沿用 codex、grok、agy、pi 的 actor 绑定 | `if (u?.runtime === "codex") return "codex";`（`createModelCommandResolvers`）；`if (u?.runtime === "agy") return "agy";`（`createModelCommandResolvers`）；`if (u?.runtime === "pi") return "pi"`（`createModelCommandResolvers`） | confirmed |
| `/model`、`/effort` 先检查渠道 runtime 是否被拒或为 void | `return u.ok ? u.runtime === "void" ?`（`createModelCommandResolvers`）；`runtimeCommandRefusal: E,`（`createSessionManager`）；`reason: "runtime_rejected",`（`createSessionManager`） | confirmed |
| 模型与力度按引擎分键，校验一宽一严 | `"claude.effort": "effort_level"`（`CHANNEL_CONFIG_KEY_TYPES`）；`"agy.model": "model_id"`（`CHANNEL_CONFIG_KEY_TYPES`）；`!/\s/.test(r)`（`validateConfigValue`）；`Li.includes(e)`（`isEffortLevel`） | confirmed（五个取值定义在尚无真名的模块初始化器里） |
| 三层逐键合并，后层胜出，读取时带层名 | `source: "kind"`（`buildEffectiveChannelConfig`）；`mergeRuntimeModelLayers (nxe)`；`mergeRuntimeEffortLayers (rxe)`；`foldConfigLayersByKey (TO)`；`readRuntimeModelSetting (JS)`；`readRuntimeEffortSetting (GS)` | confirmed |
| 模型 job 优先，力度会话优先 | `let t = e.jobModel ?? e.sessionModel`（`resolveTurnModelWithLayer`）；`let t = e.sessionEffort ?? e.jobEffort`（`resolveTurnEffortWithLayer`） | confirmed |
| 会话级模型与推理力度只能在渠道会话上设置 | `reason: "forbidden_kind"`（`readOrSetSessionModel`）；`reason: "forbidden_kind"`（`readOrSetSessionEffort`） | confirmed |
| pi worker 的模型取值顺序 | `qe?.model_runtime === "pi" ? qe.model : void 0`（`createSessionManager`） | confirmed |
| 记录请求来源与实际服务的模型 | `modelOrigin: to.configLayer`（`drainSessionMailbox`）；`st.last_served_model = Nn`（`drainSessionMailbox`）；`extractServedModelFromUsage (Ckt)` | confirmed |
| 上下文 profile 三层逐键合并 | `profiles: o?.claudeModelProfiles`（`buildEffectiveChannelConfig`） | confirmed |
| 模型 id 按原生、已登记、未登记分类 | `kind: "native-claude"`（`classifyModelContextRequirement`）；`kind: "profiled-external"`（`buildProfiledExternalRequirement`） | confirmed |
| 已登记模型的窗口、端点、令牌与 tier 别名写进 SDK settings | `n?.kind === "profiled-external" && (t[tgt] = String(n.requiredMaxContextTokens)`（`buildClaudeSettingsEnvOverrides`）；`tgt = "CLAUDE_CODE_MAX_CONTEXT_TOKENS", ngt = "ANTHROPIC_BASE_URL"`（`initMaterializedClaudeSettingsModule`）；`anthropic_auth_token: "ANTHROPIC_AUTH_TOKEN"`（`initMaterializedClaudeSettingsModule`）；`opus: "ANTHROPIC_DEFAULT_OPUS_MODEL"`（`initMaterializedClaudeSettingsModule`）；`let t = igt(e);`（`materializeClaudeSettingsFile`）；`await hW.chmod(r, 384)`（`materializeClaudeSettingsFile`） | confirmed |
| profile 无法解析时 /model 被拒 | `reason: "profile_error"`（`createSessionManager`）；`Fix the offending claude.model_profiles entry (global = kernel/config/runtime.md`（`executeGatewayCommand`） | confirmed |
| 分区模型只读 frontmatter 与全局层 | `ee = A.model ?? F.runtimeModels?.[G]?.model`（`createMetaSession`） | confirmed |
| Claude 不支持 max 时按 high 执行 | `On a model without max support the Claude SDK runs it as high.`（`executeGatewayCommand`） | confirmed |
| job 叠加的四种合并方式 | `prompt_mode: t.prompt_mode ?? e.prompt_mode`（`applyJobSdkConfigOverride`）；`claudeTools: Qke(e.claudeTools, t.claudeTools)`（`applyJobSdkConfigOverride`）；`source: "instance"`（`applyJobSdkConfigOverride`）；`piConfigIssues: oxe(e.piConfigIssues, t.piConfigIssues)`（`applyJobSdkConfigOverride`） | confirmed |
| 与基线取并集，同时出现在两表的工具算允许 | `s = i?.filter(u => !o.has(u))`（`buildTurnSdkRunConfig`） | confirmed |
| 叠加以锚点事件的有效配置为底 | `h = VO(await Do(s, "effective_config_ms", async () => WO(e, u.event)), n.jobContext?.sdkConfig)`（`prepareDrainTurnContext`）；`resolveEffectiveChannelConfigForEvent (bW)` | confirmed |
| 定时运行的锚点事件来源为 cadence | `kind: "cadence"`（`scanAndSpawnDueJobs`） | confirmed |
| 只有 pi 读种类 job 的配置 | `channel_kind: "job"`（`createSessionManager`） | confirmed（静态阅读，未实测） |
| job 文件每次迭代重读 | `xo ? kt = await s.getJob(w.jobId)`（`createSessionManager`） | confirmed |
| 不合法的 prompt_mode 与 effort 被忽略 | `o && (s.prompt_mode = o)`（`parseJobFileFrontmatter`）；`"[JobManager] ignoring invalid job effort"`（`parseJobFileFrontmatter`） | confirmed |
| codex 上的 prompt_mode 只告警 | `"[session-manager] job sets prompt_mode but resolves to the codex runtime; the setting is inert"`（`createSessionManager`） | confirmed |
| 附加目录会重新打开 CLAUDE.md 自动加载 | `return n.some(s => XTe(s) !== i) ? void 0 : !1`（`resolveAdditionalDirClaudeMdAutoload`）；`CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD = "1"`（`createAgentSdkAdapter`） | confirmed（记忆板是否被重复加载未实测） |
| `/model` 的回复与写入按引擎分支 | `"Codex session — a switch takes effect from the next message."`（`executeGatewayCommand`）；`"Model stored; the Claude runtime will rebuild before the next turn because the context profile changed."`（`executeGatewayCommand`）；`pending_model_fork: !0`（`createSessionManager`）；`"provider/modelId"`（`createSessionManager`） | confirmed |
| `/effort` 的生效时机按引擎分支 | `"Antigravity (agy)"`（`executeGatewayCommand`）；`"Pi session — a switch is stored and the worker rebuilds with it on the next turn."`（`executeGatewayCommand`） | confirmed |
| `/compact` 只拦 Claude，其余引擎调用适配器 | `/compact is only available in interactive sessions.`（`drainSessionMailbox`）；`"thread/compact/start"`（`createCodexAppServerAdapter`）；`GROK_ACP_COMPACT (hSe)`；`text: "/compact"`（`createAgyAcpAdapter`）；`Unrecognized history-control command`（`runHistoryControlCommand`）；`History compacted (runtime:`（`runHistoryControlCommand`） | confirmed |
| Grok 与 agy 的模型与力度即时设置并核对；agy 以配置项设置，不提供的级别拒绝；重置只清存下的值 | `if (he === "grok" \|\| he === "agy") {`（`createSessionManager`）；`live model switch failed`（`createSessionManager`）；`configId: Y,`（`createAgyAcpAdapter`）；`o.id === "thought_level"`（`parseAgyConfigOptions`）；`agy does not offer thinking level`（`createAgyAcpAdapter`）；`if (ae !== I.reasoningEffort) throw new oO(I.reasoningEffort, ae);`（`createGrokAcpAdapter`）；`keeps its current model until the session is recreated`（`executeGatewayCommand`） | confirmed |
| 存下的力度用不了时这一轮照常运行，同一模型与力度只说明一次，说明放在 prompt 前 | `"grok effort re-apply was not confirmed — continuing the turn"`（`createGrokAcpAdapter`）；`"agy effort re-apply failed — continuing the turn"`（`createAgyAcpAdapter`）；`JSON.stringify([t.model ?? null, t.requested])`（`createEffortNoticeDeduper`）；`is not available for`（`renderEffortNoticeText`）；`was not confirmed by the runtime for`（`renderEffortNoticeText`）；`ee && W.unshift({`（`createGrokAcpAdapter`）；`L && R.unshift({`（`createAgyAcpAdapter`） | confirmed |
| Codex 的模型切换靠 fork 生效 | `"[runner] cleared session model override on runtime flip"`（`clearModelOverrideOnRuntimeFlip`）；`"[runner] resolved pending_model_fork at codex drain start"`（`resolvePendingModelFork`）；`"[codex-adapter] thread/fork failed, falling back to thread/start"`（`createCodexAppServerAdapter`） | confirmed |
| Claude 权限无条件回退到 bypassPermissions | `let o = t.permissionMode ?? process.env.ALADUO_PERMISSION_MODE ?? "bypassPermissions"`（`createAgentSdkAdapter`）；`permissionMode: e.permissionMode`（`buildTurnSdkRunConfig`） | confirmed |
| 配置报告显示的权限默认值与实际不同 | `permission_mode: Lr("ALADUO_PERMISSION_MODE", "default")`（`buildSdkConfigReport`） | confirmed（静态阅读） |
| Claude 内置工具集为显式白名单，disallowedTools 只管 MCP | `"TaskStop", "Skill", "ToolSearch"`（`CLAUDE_CORE_TOOLS`）；`allowlist-only via claude.tools`（`createAgentSdkAdapter`）；`splitDisallowedToolsForClaude (Pbe)` | confirmed |
| Codex 不请求批准，沙箱级别来自环境变量 | `approvalPolicy: "never"`（`createCodexAppServerAdapter`）；`sandbox: PS()`（`createSessionManager`）；`E = imt(y.permissionMode, t.sandbox)`（`createCodexAppServerAdapter`）；`return t ?? "read-only"`（`resolveCodexSandboxForPermissionMode`）；`e === "danger-full-access" ? "danger-full-access" : e === "read-only" ? "read-only" : "workspace-write"`（`resolveCodexSandbox`） | confirmed |
| Codex 内置工具不可关闭，忽略 disallowedTools 时只记 debug 级日志 | `y.disallowedTools?.length && xe("[codex-adapter] disallowedTools ignored — Codex built-in tools cannot be disabled"`（`createCodexAppServerAdapter`） | confirmed（日志级别：被调用的日志函数以 debug 级别写出，它与级别解析函数都没有真名，静态阅读；非开发环境下缺省级别为 warn） |
| duoduo 工具在 Codex 上挂在 aladuo 命名空间 | `type: "namespace"`（`createCodexAppServerAdapter`）；`XC = "aladuo", Qpt = "features.code_mode.direct_only_tool_namespaces"`（`initCodexAppServerModule`） | confirmed |
| Codex 推理增量通知被退订 | `"item/reasoning/summaryPartAdded", "item/reasoning/textDelta"`（`createCodexAppServerAdapter`） | confirmed（退订请求）；Codex 是否因此不发推理文本为未证实推测 |
| Grok 的 profile 按会话种类禁用工具，与 PreToolUse 钩子一起随会话请求的 `_meta` 发出 | `N6 = ["CreateGoal", "UpdateGoal"], dSe = [...N6, "Task"];`（`initGrokAcpRuntimeModule`）；`disallowedTools: [...e === "session" ? N6 : dSe]`（`grokAgentProfile`）；`agentProfile: s,`（`createGrokAcpAdapter`）；`"x.ai/hooks": a`（`createGrokAcpAdapter`）；`matcher: "*",`（`grokClientHooks`） | confirmed |
| 钩子拒绝目标工具、tether relay、分区里的子代理和子代理的 Skip，其余放行，拒绝记日志 | `bmt = "spawn_subagent", vmt = "duoduo-body-relay__", wmt = "duoduo-tool-gate"`（`initGrokAcpRuntimeModule`）；`e === "partition" && r === bmt ? {`（`decideGrokToolGate`）；`decision: "continue"`（`decideGrokToolGate`）；`ee.decision === "deny" && ie("grok tool gate denied a call", {`（`createGrokAcpAdapter`）；`duoduo owns goals and scheduled work`（`initGrokAcpRuntimeModule`） | confirmed（Grok 是否按 profile 与钩子执行取决于 Grok CLI，未证实） |
| 会话 MCP 令牌登记、只在 unix socket 上的 `/mcp` 端点、按请求新建服务器 | `mint(t, n) {`（`createSessionMcpRegistry`）；`cmt = 32;`（`initAladuoMcpServerNameModule`）；`e.post("/mcp", async (n, r) => {`（`registerSessionMcpRoute`）；`if (!i) return r.code(401).send();`（`registerSessionMcpRoute`）；`sessionIdGenerator: void 0,`（`registerSessionMcpRoute`）；`bIe(r, e.sessionMcp ?? dp())`（`createDaemon`）；`sessionMcp: te`（`main`） | confirmed（Streamable HTTP 传输属随包 MCP SDK，静态阅读） |
| 引擎拿到的是 `duoduo mcp-bridge` 的启动命令，令牌经环境变量传入；Grok 在新建与载入会话时带上它，关闭时撤销令牌 | `uSe = "mcp-bridge", R6 = "DUODUO_MCP_SOCKET", I6 = "DUODUO_MCP_TOKEN"`（`initMcpBridgeModule`）；`name: sl,`（`buildMcpBridgeServerSpec`）；`mcpServers: c(),`（`createGrokAcpAdapter`）；`l && u?.registry.revoke(l)`（`createGrokAcpAdapter`）；`runMcpBridge (eCe)` | confirmed（cli 侧静态阅读） |
| agy 代理文件在运行目录的 `agy/.agents/agents/` 下，三份文件的工具白名单与 MCP 声明 | `uy.join(xSe(e), ".agents", "agents")`（`writeAgyAgentFiles`）；`description: "duoduo channel, job and system session agent."`（`writeAgyAgentDefinitions`）；`description: "General helper subagent for delegated tasks."`（`writeAgyAgentDefinitions`）；`"read_file", "run_command", "manage_task", "send_message", "invoke_subagent"`（`initAgyAcpRuntimeModule`）；`Omt = kSe.filter(e => e !== "invoke_subagent" && e !== "send_message")`（`initAgyAcpRuntimeModule`） | confirmed（白名单的约束力取决于 Antigravity CLI，未证实） |
| agy 会话分两个服务器，ManageJob 单独在 `aladuo-jobs` 上，令牌经子进程环境传给 agy 自启的 bridge；分区只有一个服务器 | `aO = "aladuo-jobs", B6 = ["ManageJob"]`（`initAgyAcpRuntimeModule`）；`l = s && a ? s.registry.mint(s.factory, B6) : void 0`（`createAgyAcpAdapter`）；`[R6]: s.socketPath,`（`createAgyAcpAdapter`）；`mcpServers: d()`（`createAgyAcpAdapter`） | confirmed |
| agy 与 Grok 的工具名统一为 `mcp__aladuo__<名称>` | `Mmt = "call_mcp_tool"`（`initAgyAcpRuntimeModule`）；`let t = ISe(e);`（`canonicalAgyToolName`）；`r = t === "use_tool" && typeof n.tool_name == "string" ? n.tool_name : t`（`canonicalGrokToolName`） | confirmed |
| pi 的排除列表来自 disallowedTools，worker 构造后再变化只记 debug 级日志；Claude 内置工具集在 pi 上被忽略 | `exclude_tools: a`（`createPiWorkerAdapter`）；`let K = Lxt(C.disallowedTools);`（`createPiWorkerAdapter`）；`disallowedTools changed after worker init`（`createPiWorkerAdapter`）；`RunInput.tools carries the claude builtin surface`（`createPiWorkerAdapter`） | confirmed |
| Claude 认证来源三值，claude_code_local 启动时清除 ANTHROPIC 变量 | `let t = e.ALADUO_CLAUDE_AUTH_SOURCE ?? e.ALADUO_AUTH_SOURCE`（`readClaudeAuthSourceEnv`）；`isClaudeAuthSource (rbt)`；`IJ(process.env) === "claude_code_local" && u(process.env)`（`main`）；`"ANTHROPIC_BASE_URL"`（`HOST_MODEL_ENV_KEYS`） | confirmed |
| 凭据写入宿主 .env，兼容端点使用 ANTHROPIC_BASE_URL | `o = Q_t(e)`（`writeHostModelEnvConfig`）；`t.baseUrl && (e.ANTHROPIC_BASE_URL = t.baseUrl)`（`applyHostModelEnvVars`） | confirmed |
| Codex、Grok 与 agy 依赖各自 CLI 的登录，探测都不检查登录 | `["--version"]`（`checkCodexAvailability`）；`Install the grok CLI and run 'grok login'.`（`checkGrokAvailability`）；`sign in once in an interactive`（`renderRuntimeUnavailableGuidance`） | confirmed（两个探测函数都只运行 `--version`；登录由各自 CLI 在运行时检查，未证实推测：CLI 未登录时的报错文字不在本 bundle 内） |
| pi 使用 pi agent 目录的凭据文件 | `authPath: gd.join(hn, "auth.json")`（`createSessionManager`） | confirmed |

## 4 自操作工具

duoduo 在引擎自带的工具之外给模型追加六个自操作工具：ManageJob（创建和查看 job）、RemindDuoduo（给自己预约一次以后的 turn）、ViewSessions（查看会话）、Notify（向另一个会话投递通知）、QueueOutboundAttachment（把文件排进这一轮的出站附件）和 Skip（这一轮不向用户输出）。哪些会话拿到哪些工具由会话来源决定：渠道会话六个都有，job 会话没有 QueueOutboundAttachment 与 Skip，system 来源的会话和后台分区只有 ViewSessions 与 Notify，pi 引擎上这两类会话另外多一个 ManageJob。daemon 执行工具体，并在代码里检查输入：ManageJob 只接受 create、list、read 三个动作且 `action` 必填；Notify 在目标渠道会话此刻没有连接订阅它的输出、有未读输出、并且超过阈值（默认 1 小时）没有消费者取走时拒绝投递，目标是不运行模型的 void 会话时只写出站记录、不唤醒；Skip 在 Claude 上由 PreToolUse hook 结束这一轮，在 pi 上由 worker 自己中止这一轮，在 Grok 与 agy 上由适配器在 Skip 调用完成时发出 ACP `session/cancel` 结束这一轮，在 Codex 上不中断这一轮，但无论哪个引擎，drain 都丢弃这一轮的输出（confirmed）。v0.9.0 把六个工具的描述和参数说明大幅删短，删掉的处置指引（找不到目标、渠道不收文件、时间写错时怎么办）改写进了工具体的错误文字和创建回执，所以模型只在调用出错或创建成功时才读到这些指引（confirmed，见各小节）。4.1 讲分配规则和各引擎的注册差异，4.2 到 4.5 逐个讲工具的检查规则。本节对应 GUIDE 1.6。

### 4.1 六个工具与按会话来源的分配

工具体（tool body）在五个引擎上共用，挂载方式有四种（confirmed）。Claude 经进程内的 SDK 型 MCP 服务器 `aladuo` 调用。Grok 与 agy 从 v0.9.0 起经标准 MCP 调用：会话管理器为每个会话准备一份 `createAladuoMcpServer (Qy)` 的构造函数，适配器在 `createSessionMcpRegistry (dp)` 里为它签发一个随机口令，再把 `buildMcpBridgeServerSpec (eO)` 生成的服务器描述（以 daemon 所用的 Node 运行包内 `cli.js` 的 `mcp-bridge` 子命令，即 `duoduo mcp-bridge`，环境变量 `DUODUO_MCP_SOCKET` 与 `DUODUO_MCP_TOKEN` 带 socket 路径与口令）放进 ACP 会话参数的 `mcpServers`；引擎启动这个桥接进程，桥接进程把每条 JSON-RPC 请求转发到 daemon unix socket 上的 `POST /mcp`，`registerSessionMcpRoute (bIe)` 按口令找到构造函数，为每个请求新建一个 MCP 服务器实例作答，口令未知时返回 401（6.1）。Codex 经 app-server 的 dynamic tools 调用。pi 在 worker 进程里注册自己的工具定义，其中五个经 daemon 的 RPC 回调同一组工具体，只有 Skip 在 worker 内应答、由 daemon 在工具结束时补写 Skip 记录（confirmed）。除挂载方式外，各引擎的注册规则和参数 schema 也不同，见下文。

| 工具 | 作用 | pi worker 的调用路径 |
|---|---|---|
| ManageJob | 创建、列出、读取 job（4.2） | 回调 `job.manage` |
| RemindDuoduo | 渠道会话：到时给本会话投递一次提醒；job 会话：给本 job 再排一次运行（4.4） | 回调 `wake.set` |
| ViewSessions | 只读地列出全部会话或查看一个会话（4.4） | 回调 `session.manage` |
| Notify | 把一段通知写进另一个会话的邮箱并唤醒它；目标是 void 会话时改写成它的出站记录（4.3） | 回调 `notify.send` |
| QueueOutboundAttachment | 把一个文件排进这一轮结束时发出的附件（4.5） | 回调 `attachment.queue`（v0.9.0 起） |
| Skip | 这一轮不向用户输出任何内容（4.5） | worker 内停止这一轮，daemon 在工具结束时记录 |

分配规则由会话来源决定（confirmed）。会话管理器在每次 drain 开始时由 actor 的 `origin` 算出工具上下文：`let ur = w.origin === "job" ? "job" : w.origin === "system" ? "system" : "foreground"`（`createSessionManager`），渠道会话对应 foreground。后台分区不经过会话管理器，`createMetaSession (oRt)` 直接以 `meta` 上下文构造工具；pi 分区改用 `system`，因为 pi worker 只识别 foreground、job、system 三种上下文，其他值会被当作 foreground（pi-worker.js 静态阅读）。system 来源指会话键以 `system:`、`meta:` 或 `cadence:` 开头、经会话管理器唤醒的 actor：会话管理器因唤醒而启动 actor 时，由 `inferActorOriginFromSessionKey (dZ)` 按会话键前缀推断来源，这三个前缀都得到 `system`，`job:` 前缀得到 `job`（`if (e.startsWith("meta:") || e.startsWith("cadence:")) return {`（`inferActorOriginFromSessionKey`））（confirmed；另见 8.1）。

| 会话 | 工具上下文 | ManageJob | RemindDuoduo | ViewSessions | Notify | QueueOutboundAttachment | Skip |
|---|---|---|---|---|---|---|---|
| 渠道会话 | foreground | 有 | 有 | 有 | 有 | 有 | 有 |
| job 会话 | job | 有（job 版描述，create 只对 keepalive job 开放） | 有（job 版，只接受 `when`） | 有 | 有（可省略目标，默认发给 owner） | 无 | 无 |
| system 来源的会话 | system | 无；pi 上有 | 无 | 有 | 有 | 无 | 无 |
| 后台分区 | meta（pi 分区为 system） | 无；pi 上有 | 无 | 有 | 有 | 无 | 无 |

Claude、Grok、agy、Codex 的注册代码按同一条规则分配（confirmed）：`createAladuoMcpServer (Qy)` 在上下文为 meta 或 system 时跳过 ManageJob 与 RemindDuoduo，只在 foreground 时注册 QueueOutboundAttachment 与 Skip；`buildCodexDynamicTools (RN)` 用同样的判断。v0.9.0 起 `createAladuoMcpServer` 另接受一个工具名列表，给出时只注册列表里的工具。agy 用它把工具拆到两个服务器上：agy 渠道、job 与 system 会话的适配器签发两个口令，`aladuo` 服务器拿到除 ManageJob 外的五个工具，ManageJob 单独放在 `AGY_JOBS_SERVER_NAME (aO)` 即 `aladuo-jobs` 服务器上；后者不经 ACP 会话参数挂载，而是写在 daemon 启动时生成的 agy agent 文件里，由 agy 自己启动，口令经 agy 进程的环境变量传入（`l = s && a ? s.registry.mint(s.factory, B6) : void 0`（`createAgyAcpAdapter`）；3.2）。这时适配器在追加的系统提示文字末尾加上 `AGY_LAZY_JOBS_NOTE (ESe)`，说明 ManageJob 在 agy 上延迟加载：每次 agy 进程启动（新会话或恢复会话）后的第一轮可能调用不到它，从下一轮起经 `aladuo-jobs` 服务器的 `call_mcp_tool` 可以调用（`"aladuo-jobs"`（`initAgyAcpRuntimeModule`））。agy 分区只签发 `aladuo` 一个口令，不带工具名列表（confirmed，静态阅读；延迟加载本身是 agy 的行为，duoduo 只写了这段说明，未实测）。Claude 会话的自动批准列表也按 origin 分档：system 来源不含 ManageJob 与 RemindDuoduo，渠道会话再追加 QueueOutboundAttachment 与 Skip。这份列表就是 3.5 所说的基线，job frontmatter 里的 `allowedTools` 只能在它之上增加。

pi 的注册规则与其余四个引擎不同（confirmed，静态阅读，未实测）。pi-worker.js 注册 ManageJob 与 ViewSessions 时不看工具上下文，只在上下文为 "system" 时不注册 RemindDuoduo，只在 "foreground" 时注册 QueueOutboundAttachment 与 Skip；daemon 处理 `job.manage` 回调时只校验 worker 口令，不校验上下文。因此 pi 上的后台分区和 system 来源的会话能调用 ManageJob create，创建出的 job 以该会话为 owner；Claude、Codex、Grok、agy 上这两类会话看不到这个工具。包内的 `bootstrap/pi-runtime.md` 写的是 pi 会话拿到五个工具（没有列出 RemindDuoduo）、后台分区没有 ManageJob，两点都与 pi-worker.js 的注册代码不符，以代码为准。分区可用工具的完整规则见 11.4。

pi 的回调经 daemon 的控制面进入同一组工具体。worker 从环境变量拿到 socket 路径和按会话签发的口令，口令绑定会话键、job 的调度规则和工具上下文；带口令的调用只能使用上表的五个方法，这五个方法也只接受带口令的调用（口令检查见 6.1）。daemon 以口令绑定的会话身份执行，ManageJob 的调用方引擎固定记为 `callerRuntime: "pi"`（`createDaemon`）。

工具描述按上下文变化，参数 schema 按引擎变化。在 job 会话里，ManageJob 换一份描述（参数不变），RemindDuoduo 换一份描述和参数；Notify 的描述由 `renderNotifyToolDescription (Cke)` 按上下文给出三种：渠道会话只有一句基础说明，meta 与 system 上下文在它后面加一句"要找用户就投给前台渠道会话"，job 会话用 `renderJobNotifyGuidance (Bht)` 的长版（4.3）；job 会话里的 `target_session_key` 是可选参数（confirmed）。同一份 zod 参数定义到达五个引擎时的形式如下：

| 引擎 | 参数 schema 来源 | 枚举、必填与默认值 | 调用前是否按 schema 校验 | 置信 |
|---|---|---|---|---|
| Claude、Grok、agy | MCP 服务器直接以 zod 定义注册（Grok 与 agy 的服务器实例在 daemon 内、经 `/mcp` 作答） | 全部保留 | 随包的 MCP SDK 校验，不合格的调用到不了工具体（4.2） | confirmed（MCP SDK 部分为静态阅读） |
| Codex | `buildCodexStringInputSchema (T_)` 转成 JSON schema，每个参数都声明为 `type: "string"`，只带参数描述 | 只保留必填列表：不接受缺省的参数列进必填（`o.safeParse?.(void 0)?.success === !0 \|\| n.push(r)`（`buildCodexStringInputSchema`））；枚举与默认值不保留 | 取决于 Codex | schema 形状 confirmed；Codex 是否按必填列表拦截、ManageJob 的布尔参数 `stateless` 与数组参数 `allowedTools` 能否按原类型到达工具体，未证实推测 |
| pi | pi-worker 用 zod 自带的转换生成 JSON schema | 保留（例如 ManageJob 的 `runtime` 带五值枚举与默认值，见 4.2） | 取决于 pi SDK | schema 来源 confirmed（pi-worker.js 静态阅读）；pi SDK 是否校验，未证实推测 |

每个 MCP 工具还带 `"anthropic/alwaysLoad": !0`（`createAladuoMcpServer`）标记，按字面意思是要求 Claude Code 始终加载这些工具定义，Claude Code 实际如何处理这个标记未验证（未证实推测）。Codex 上工具挂在 `aladuo` 命名空间下的方式见 3.7。

### 4.2 ManageJob

ManageJob 只有 create、list、read 三个动作，`action` 必填（confirmed）。在 Claude、Grok 与 agy 上，参数 schema 把 `action` 定义为不可省略的三值枚举（`action: _t.enum(["create", "list", "read"])`（`initManageJobToolModule`）），随包的 MCP SDK 在调用工具体之前按 schema 校验参数，缺少 `action` 或取值不在枚举内时直接返回 "Input validation error: Invalid arguments for tool ManageJob"，工具体不运行（confirmed，静态阅读；校验代码属于随包的 MCP SDK，不是 duoduo 自己的模块，没有真名可引用）。所以这三个引擎上的模型看不到工具体里关于动作的错误文字。v0.9.0 起工具描述只剩一句（`"Create and inspect background jobs that run on a schedule."`（`initManageJobToolModule`）），job 会话里只有 `"Inspect jobs."`（`initManageJobToolModule`）；`action` 参数的描述只逐行列出三个动作各做什么，不再提结束、打断与再运行。把结束、打断 job 引向 `duoduo job archive <id>` 与 `duoduo job interrupt <id>`、把再运行引向 RemindDuoduo 的文字，只剩工具体对 archive 与 reschedule 的拒绝文字（见下一段），在这三个引擎上到不了模型（confirmed）。

工具体自己的动作检查只在不强制枚举的路径上起作用（confirmed，静态阅读）。Codex 的 dynamic tools schema 把 `action` 列为必填，但只声明为字符串（4.1），所以 archive、reschedule 这类取值能到达工具体：缺少 `action` 时报 "action is required: create | list | read"，archive 得到一段说明文字，指向 `duoduo job archive` 与 `duoduo job interrupt`；reschedule 得到的说明指向 RemindDuoduo 和 `duoduo job reschedule`；其他取值得到 `Unknown action` 错误，并说明只接受 create、list、read（`throw o === "archive" ? new Error(oht) : o === "reschedule" ? new Error(sht)`（`runManageJobTool`））。结束、打断、改期属于运维动作（10.4）。Codex 是否在调用前按必填列表拦下缺少 `action` 的调用，取决于 Codex 的实现，未验证；pi 上是否会走到工具体的这些检查，取决于 pi SDK 是否校验参数（4.1），同样未验证（未证实推测）。

create 做三类检查，任何一项不满足都不写文件（confirmed）。

第一类是调用方能否创建。渠道会话可以创建；job 会话里只有调度规则为 keepalive 的 job 可以创建，而且不能再创建 keepalive job。两段拒绝文字说明了原因：非 keepalive 的 job 是执行者，想要新 job 时应当用 Notify 告诉 owner、由 owner 决定，想再运行一次应当调用 RemindDuoduo；keepalive 的会话不会自己结束，允许它创建 keepalive 会让常驻会话数量没有上限。system 来源的会话与后台分区在 Claude、Codex、Grok、agy 上没有这个工具（4.1）。

第二类是必填字段与取值。id、cron、instruction 必填，缺了哪几个，错误文字就列出哪几个，并要求带上全部参数重新调用一次，因为什么都没有保存（`let d = ["id", "cron", "instruction"].filter(`（`runManageJobTool`））；`model` 必填，不从宿主默认值继承，拒绝文字给出的理由是宿主默认模型可能是最贵的那个，继承它等于在无意中做了一个花费决定；`acceptance`（验收标准）必填，要求写成可以检查的条件。模型 id 不能含空白，引擎为 pi 时必须是 `provider/modelId` 形式；`effort` 必须是 3.4 所列五个值之一；`stateless` 不能与 keepalive 同时使用；`prompt_mode` 不能与 codex 引擎同时使用；v0.9.0 起引擎为 agy 时 `prompt_mode: override` 也被拒绝，因为 agy 不能替换自己的系统提示，只接受追加（`isAgyPromptOverrideRefused (_c)`；拒绝文字 `so prompt_mode: override is refused on agy`（`initChannelConfigFrontmatterModule`），同一段文字也用于配置写入和运行时的拒绝，见 3.3）。调度规则能否解析、`cwd_rel` 目录是否存在并包含 `CLAUDE.md`，由 job 管理器在写文件时检查（10.1）。

第三类是引擎。参数里的 `runtime` 先经 `validateRunnableRuntimeValue (pf)` 检查（`let f = pf(n.runtime, "This job");`（`runManageJobTool`））：不是 duoduo 认识的 runtime 值，或者是不运行模型的 `void`，create 直接以一句点名该值、列出可用值的说明报错，不改用调用方引擎或宿主默认值（confirmed）。

通过检查后，create 按"参数、调用方会话的引擎、宿主默认值"的顺序解析引擎（`let m = f.runtime ?? t.callerRuntime ?? co()`（`runManageJobTool`））。Claude、Grok 与 agy 的 MCP schema 给 `runtime` 设了默认值，调用方的引擎是五个引擎之一且在可选列表里就取它，否则取列表第一项（`buildJobRuntimeSchemaField (qSe)`），MCP 校验时这个默认值被填进参数。可选列表由 `listSelectableJobRuntimes (Zmt)` 按 daemon 启动时的探测缓存列出 claude、codex、grok、agy 中可用的几个（`e.push("agy")`（`listSelectableJobRuntimes`）；一个都不可用时放 claude），最后总是加上 pi（3.2）；参数描述由 `renderJobRuntimeFieldDescription (Xmt)` 生成，说明省略时用本会话自己的引擎，并逐个列出可选值和它对应的产品名（`agy: "Google Antigravity"`（`initManageJobToolModule`））。Codex 的 schema 不带默认值，参数缺省时取调用方引擎 codex；pi 的 schema 列出全部五个值、默认值为 pi（pi-worker.js 静态阅读），不读 daemon 的探测缓存。解析结果为 codex、grok 或 agy 时，create 当场再运行一次对应 CLI 的探测，不可用就拒绝创建；claude 与 pi 在这里不探测。job 创建时可用、运行时不可用的情况由 3.3 的 `runtime_unavailable` 处理。

创建成功后，工具体把调用方会话写为 owner（`owner_session: t.sessionKey`（`runManageJobTool`）），发出总线事件 `job.created`，job 调度器收到后立即扫描一次（10.2）。返回文字附带一段投递说明：失败会唤醒 owner，成功要等 owner 下一次有 turn 时才送达，需要即时送达就在任务书里要求 job 调用 Notify（10.3）。调度规则是标准 cron 表达式时（不是 once、keepalive、`@in` 或 `@every`），v0.9.0 起回执里还有一行由 `renderCronUtcScheduleNote (eht)` 生成的提醒：这条规则按 UTC 而不是本地时间计算，给出按同一到期计算得出的下一次运行时间（ISO 时间加本地时间），并说明若不是想要的时间就改 job 文件里的 cron 行，扫描器每次扫描都重读文件（`is a standard cron expression, evaluated in UTC, not in local time.`（`renderCronUtcScheduleNote`））（confirmed）。`cron` 参数的描述同样要求把本地时间换算成 UTC，跨过午夜时连同星期字段一起平移。job 可以携带的 SDK 配置键（`prompt_mode`、`allowedTools`、`disallowedTools`、`additionalDirectories`、`extra_tools`）及其合并方式见 3.5，其中 `extra_tools` 写进文件时改名为 `claude.tools`。

list 返回全部活动 job 和尚未触发的 RemindDuoduo 提醒记录（类型为 wake），每个 job 带调度规则、引擎、模型、推理力度、owner、定义文件与状态文件路径、用量账本路径、上次运行时间与结果。read 依次查找提醒记录、活动 job 和已归档 job：活动 job 的定义文件无法解析时返回 invalid 及原因，已归档的 job 以 `[ARCHIVED]` 开头，并说明重建会从新的调度状态和新会话开始（confirmed）。

### 4.3 Notify 与拒投规则

Notify 把 `notify_content` 作为一条 `route.deliver` 事件追加进事件日志、在目标会话邮箱写入指针，再以抢占级别 `preempt: never` 唤醒目标，所以不会打断目标正在执行的 turn；目标是渠道 runtime 为 `void` 的会话时，事件照样追加，但改写成该会话的一条出站记录，不写邮箱指针、不唤醒（confirmed，投递细节见本节后文）。Notify 工具体 `runNotifyTool (Nke)` 与投递函数里的拒绝条件分三类：调用本身不合格（内容为空、通知链深度达到 5、目标是调用方自己、目标无法解析，或 job 会话省略目标时找不到它的 job 定义、job 没有记录 `owner_session`、记录的 `owner_session` 不是合法的投递目标）；目标会话已归档或正在归档；目标是没有读者的渠道会话（confirmed）。第一类是一般的输入校验，第三类是按"有没有人会读到"做的判断，只作用于渠道会话。此外工具体在调用上下文缺失（没有运行时总线、没有当前会话键）时也报错，这两种情况不由模型的参数决定。

Notify 的描述在三种上下文里共用一句基础说明：它把上下文投进另一个会话的邮箱并唤醒那个会话，不给用户发消息，只用于值得对方行动的结果，不用于"没有信号""没有变化"（`"Deliver context to another session's inbox and wake that session. It does not send a message to the user. Use it only for actionable results, never for a 'no signal' or 'no change' outcome."`（`initNotifyToolModule`））；meta 与 system 上下文和 job 会话另有"要找用户就投给前台渠道会话"一句，job 会话的长版再说明何时在运行结束时调用 Notify，以及一次 Notify 会取代这次运行的自动成功投递（`renderJobNotifyGuidance (Bht)`，10.3）。v0.9.0 之前渠道会话版本里的示例、"必须给出 `target_session_key`""优先选活跃的前台会话"等文字已删除（confirmed）。

目标由 `target_session_key` 指定，参数说明是"会话键或显示名别名，`main` 指主会话，不带参数调用 ViewSessions 可列出它们"（`A session key or display-name alias;`（`initNotifyToolModule`））。job 会话可以省略它，此时发给 job 文件里的 `owner_session`（`Omit it to reach your owner, the session that created this job.`（`buildNotifyInputSchema`））；其他会话必须指定。显式目标的解析顺序是：已持久化的会话键原样匹配；目标写 `main` 时在每次投递时解析为当前主会话（`if (c.state === "held") return c.session_key;`（`resolveNotifyTargetSessionKey`）），没有主会话或有多个会话同时叫 `main` 时报错（`"Name the session you mean instead (prefer active foreground sessions)."`（`resolveNotifyTargetSessionKey`）；`"Retry with the full session_key of the one you mean:"`（`resolveNotifyTargetSessionKey`））；否则按显示名别名匹配，唯一命中即用；多个会话同名时报错并按最近活动时间列出这些会话，要求用完整会话键重试；都不命中时报错并附上候选会话（confirmed）。显式目标在解析前、解析出的目标（包括默认的 owner）在解析后，只要等于调用方自己的会话键，调用就直接报错（`Cannot notify self (session_key=${i})`（`runNotifyTool`））（confirmed）。

未命中时的候选会话分三组：与目标相近的会话键、至多三个其他前台会话、至多两个后台会话（`groupNotifyTargetCandidates (lW)`，confirmed）。"相近"由 `matchNearMissSessionKey (Jht)` 判断，比较的不是整个会话键：两个键按 `:` 与 `.` 切成的段数相同、只有最后一段不同且这一段的编辑距离不超过 3；或者两者是可读名相同、哈希不同的 job 会话键（job 可能已重建）；或者最后一段相同（至少 6 个字符）而第一段或段数不同。与目标分属前台、后台不同类别的相近会话单独列出，标题注明投递给它们不会到达用户（confirmed）。

在 job 会话和渠道会话里，Notify 另有两个可选参数 `correlation_id` 与 `reply_to`（`(r === "job" || r === "foreground") && (i.correlation_id`（`buildNotifyInputSchema`））：发起请求的一方给出一个标签，回复的一方原样回填；目标会话收到的 `<session-notify>` 块把两者渲染成属性（`"notify_correlation_id"`（`renderMailboxEventPrompt`）），使双方能在各自的历史里把请求与回复对上（confirmed）。

渠道会话的 Notify 还有一个可选参数 `in_reply_to`，描述为"所回复邮件的 id"（`"The id of the mail you are answering, when the message you received gave one."`（`buildNotifyInputSchema`））；工具体把它写进事件负载的 `notify_in_reply_to`（`notify_in_reply_to: l`（`runNotifyTool`）），而 `renderMailboxEventPrompt (QA)` 渲染 `<session-notify>` 块时不读这个字段，所以接收方模型看不到它，它只随负载进入事件日志，目标是 void 会话时也随负载进入出站记录的 `payload.data`（confirmed；bundle 中 `notify_in_reply_to` 只出现在两个写入处）。在v0.8.4 的还原 daemon 上实测（场景 03-void-session），`session.notify` 带 `in_reply_to` 发给 void 会话时，调用依次经过 `deliverExternalSessionNotify (WN)`、`deliverRouteEventToSession (ks)` 与 `writeVoidSessionOutboxRecord (AI)`，写出的出站记录在 `payload.data` 里带 `notify_in_reply_to`（confirmed）。按参数描述，它供把 void 会话接到邮件一类外部系统的渠道适配器使用（未证实推测：读取它的代码不在 bundle 里）。

通知链深度用来阻止会话之间互相通知形成循环（confirmed）。drain 取本批事件里最大的 `notify_depth`，经批次回调交给会话管理器；Notify 写出的事件深度等于工具体拿到的深度加一，拿到的深度达到上限 5 就报错（`if (a >= wke) throw new Error(`（`runNotifyTool`））。会话管理器把每一批的最大深度记在 actor 上（`w.lastNotifyDepth = qe.maxNotifyDepth`（`createSessionManager`）），各路径读取它的时机不同，所以深度只在部分路径上逐跳累加（v0.9.0 的情况，静态阅读）：

- Claude 一次性调用（job 与 system 会话）每次运行都重建 MCP 服务器，深度随每一批更新。
- Claude 常驻流式会话只在创建或重建流式查询时构造 MCP 服务器（`k = l.mcpServersFactory ? l.mcpServersFactory() : l.mcpServers`（`createClaudeStreamingSessionFactory`）），复用查询时新构造的服务器被丢弃，深度停在查询创建那一批的值。
- Grok 与 agy 的每个 `POST /mcp` 请求都由 `registerSessionMcpRoute (bIe)` 新建一个 MCP 服务器实例，构造函数在那一刻读取 actor 上的深度（`notifyDepth: w.lastNotifyDepth ?? 0`（`createSessionManager`）），所以深度随每一批更新（v0.9.0 起；此前 Grok 只在第一次运行时构造一次）。它们的分区固定传深度 0。
- Codex 的 dynamic tools 在每次调用 Notify 时经回调读取 actor 上的深度（`notifyDepth: e.getNotifyDepth?.() ?? 0`（`buildCodexDynamicTools`）），深度随每一批更新（v0.9.0 起；此前构造适配器时按值写入，恒为 0）。
- pi 的 `notify.send` 回调不传深度，工具体按 0 计算（`let a = t.notifyDepth ?? 0;`（`runNotifyTool`））。

因此这条循环保护在 Claude 一次性调用、Grok、agy 与 Codex 上逐跳生效，在 Claude 常驻流式会话上只在新建流式查询的那一批反映当时的深度，在 pi 上不生效；对真实循环的实际效果未实测（未证实推测）。

投递由 `deliverRouteEventToSession (ks)` 完成（confirmed）。目标正在归档或已归档时返回 `session_archiving` 或 `session_archived`，不写事件；否则追加 `route.deliver` 事件。之后目标会话的渠道 runtime 解析为 `void` 时（`isVoidRuntimeSession (Gu)`，只有绑定到 void 渠道的渠道会话会得到这个结果），由 `writeVoidSessionOutboxRecord (AI)` 把负载里的 `text` 和整个负载（另加事件 id、时间与来源会话）写成该会话的一条出站记录，发出 `session.output` 总线事件，然后返回成功，不写邮箱指针、不唤醒（`"[route] delivered to void session outbox (no mailbox, no wake)"`（`deliverRouteEventToSession`））；其余目标写邮箱指针并发出唤醒，事件类型为 notify 时抢占级别固定为 `never`。v0.9.0 删短描述后，Notify 的描述和参数说明都不再提 void 目标不被唤醒这一点。返回文字由 `renderNotifyDeliveryReport (Eke)` 生成，逐个目标写明成功、拒绝或出错；只要有一个目标没投成，工具体就把这份报告作为错误抛出，调用方收到以 `Error:` 开头的文字。

"没有读者"的判断由 `evaluateNotifyConsumerRefusal (al)` 做，只对渠道会话生效，job、system、meta 目标不受影响（confirmed）。目标会话此刻只要有一个连接订阅了它的 final 输出（daemon 订阅表的 `finalSubscriberCount`，调用方把它作为第三个参数传入），就直接判为有读者，不再看未读积压，所以渠道插件保持着连接、但用户很久才读一次的会话照常收到通知（`if (n(t) > 0) return {`（`evaluateNotifyConsumerRefusal`））（confirmed）。没有这样的连接时，判断用的是目标会话的投递游标：渠道适配器每取走一批输出就推进自己的游标（6.3），函数取推进得最远的那个消费者，数出它之后还有几条未读输出，并取最近一次游标推进的时间；从来没有消费者时，全部输出都算未读，时间从最早一条未读输出算起。未读输出多于 0 条、且距那个时间超过阈值小时数时，判为没有读者。阈值读环境变量 `ALADUO_NOTIFY_UNCONSUMED_HOURS`，未设置或不是数字时取默认值 1 小时（`eW = "ALADUO_NOTIFY_UNCONSUMED_HOURS", pO = 1`（`initNotifyConsumerStalenessModule`））；设为 0 或负数关闭这项检查。只要没有未读输出，无论多久没有消费者都照常投递。当前阈值显示在 `system.config` 报告的 `notify_unconsumed_hours` 字段。

判为没有读者时，事件仍追加进事件日志，但只写日志、不写邮箱指针、不唤醒，负载里带 `notify_refused_reason`；工具返回的错误文字由 `renderNotifyRefusalMessage (gO)` 生成，写明已等待多久、积压几条，声明 "Nothing was delivered. This call will not be retried."，再列出此刻有连接订阅、或同一时限内有消费者取过输出的其他渠道会话（`listSessionsWithRecentConsumer (Sht)`，按最近取走时间排序；有连接的会话标为 `"consumer attached now"`（`renderNotifyRefusalMessage`）），建议必要时改投给其中一个，并在正文开头说明这条消息原本发给谁；一个这样的会话都没有时，文字要求不要重发（confirmed）。

从 shell 投递的通知走另一条路径（confirmed）。RPC `session.notify`（CLI `duoduo session notify`）由 `deliverExternalSessionNotify (WN)` 处理：目标默认由 `resolveSessionByKeyOrAlias ($p)` 按会话键或显示名精确解析；参数 `exact_key` 为真时改由 `resolveSessionByExactKey (DRt)` 只按会话键原样查找，不做显示名别名解析（`s = r.exact_key ? DRt(n, o) : $p(n, o);`（`deliverExternalSessionNotify`））。两种解析都没有工具端的相近会话键候选，也不做 orphan 过滤，只接受渠道会话和 job 会话（8.5）；同样做"没有读者"的检查，参数 `force` 为真时跳过（`if (!r.force) {`（`deliverExternalSessionNotify`）），被拒时返回 `no_consumer`；抢占级别同样是 `never`，最终也经 `deliverRouteEventToSession` 投递，所以 void 目标同样只得到出站记录。

`session.notify` 记下的发送方取决于参数 `caller_session`（confirmed）。daemon 给它启动的每个引擎进程设置环境变量 `ALADUO_CALLER_SESSION`，值为该会话的会话键：Claude 由 drain 把会话键交给 `createAgentSdkAdapter (ep)` 写进子进程环境（`t.callerSession ? s[tu] = t.callerSession : delete s[tu]`（`createAgentSdkAdapter`）），Codex、Grok、agy、pi 由 `createSessionManager (W0t)` 在构造 adapter 时写进 `env`；daemon 启动时从自己的进程环境里删除这个变量（`delete process.env[tu], co()`（`main`）），不会从启动它的 shell 继承一个会话身份。会话里的 shell 执行 `duoduo session notify` 时，CLI 把这个变量作为 `caller_session` 发出（未证实推测：静态阅读 cli 代码所得，发送函数没有真名）。`caller_session` 指向一个存在且不同于目标的会话时，事件按会话间通知记录，形式与 Notify 工具写出的相同：事件类型 `notify`、来源名 `notify-tool`、来源会话键与负载的 `notify_source_session_key` 都是调用方会话，`notify_source_kind` 由前缀分类得出；指向一个不存在的会话时返回 `unknown_caller`，什么都不发送；未给出或等于目标时，事件类型为 `external.notify`，来源会话键固定为 `external:session.notify`，来源标签取参数 `source`，缺省为 `session.notify`。

`session.notify` 另外接受 `in_reply_to`（写进负载的 `notify_in_reply_to`）与 `idempotency_key`（confirmed）。给出 `idempotency_key` 时，处理函数在解析目标与类别检查之后、调用方检查与"没有读者"检查之前，以 `session.notify:` 加键的 JSON 字符串为键查去重登记表（5.3）：已有记录且能按 id 读回事件时不再投递，由 `replayIdempotentSessionNotify (jRt)` 按读回的事件作答，目标会话或正文与这次调用不同时返回 `idempotency_conflict`，第一次被"没有读者"规则拒绝时再次返回 `no_consumer` 和当时的拒绝文字，否则返回第一次的 `event_id` 与 `ts` 并带 `duplicate: true`。没有记录时照常处理，事件写入成功后（包括被拒、只写日志的那一种）才登记这个键，首次成功投递返回 `duplicate: false`。

Notify 还影响 job 的结果投递：job 会话在一次运行中调用过 Notify，这次运行成功时就不再自动给 owner 投递成功回执，理由是已经有人被告知（10.3）（confirmed）。

工具端解析目标时，会话键原样匹配发生在任何 orphan 过滤之前，orphan 过滤只影响别名匹配和候选列表。因此向一个 job 已归档或已重建、但会话目录仍在的 job 会话键发 Notify，会照常写入它的邮箱并唤醒它；按代码路径，这个 actor 只记一条 `"[session-manager] job-origin actor has no matching active job"`（`createSessionManager`）警告后继续 drain，是否会在没有任务书的情况下调用模型，未实测（未证实推测）。

### 4.4 RemindDuoduo 与 ViewSessions

RemindDuoduo 让一个会话给自己预约以后的一次 turn，在渠道会话和 job 会话上语义不同：渠道会话写一条一次性的提醒记录，到时把 `context` 投递回本会话；job 会话不写新记录，而是给本 job 再排一次运行（confirmed）。

在渠道会话里，工具要求 `when` 与 `context` 两个参数，两个参数在 v0.9.0 起都不带说明；工具描述要求把 `context` 写给一个"什么都不记得的一轮"：为什么要回来、第一步做什么、现有证据在哪里（`Schedule one future turn of this session.`（`initRemindDuoduoToolModule`））。`when` 的格式要求不在描述里，只在写错时由解析函数的错误文字给出（见下文）。工具体调用 job 管理器写一条类型为 wake 的记录，owner 固定为调用方会话（`"A wake record needs an owner session — the caller is always the target."`（`initJobManagerModule`）），所以只能提醒自己，不能指定别的会话。到期后由 job 扫描器（10.2）把记录作为一条 self-wake 事件投递给 owner，抢占级别为 `never`，不打断正在执行的 turn；记录随即归档，所以只触发一次。模型收到的是一个 `<self-wake>` 块，写明这不是用户消息、也不代表工作已经完成，要求模型评估现有证据后继续工作、回复用户或调用 Skip（`renderMailboxEventPrompt (QA)`）。ManageJob list 会列出待触发的提醒，`duoduo job archive <id>` 可在触发前取消（10.4）。

shell 侧对应的 RPC 是 `session.wake`，它创建同样的记录，只接受渠道会话和 job 会话（8.5），目标的渠道 runtime 为 `void` 时以 `void_session` 拒绝，因为唤醒不会产生 turn（`A wake would start no turn; nothing was scheduled.`（`scheduleSessionWakeRecord`））。

在 job 会话里，工具只接受 `when`，把本 job 状态文件的 `run_at` 改成这个时间，调度规则不变：周期 job 在原有节奏之外多运行一次，一次性 job 因此不会在本次运行结束时自动归档；第二次调用覆盖前一次的时间（confirmed）。job 会话里的描述只说"给这个 job 在 `when` 再排一次运行，写 `@in 30m` 或带显式时区的未来 ISO 时间，在本次运行结束前调用"（`Give this job one more run at`（`initRemindDuoduoToolModule`））。两种用法都由 `parseJobRearmTime (RS)` 解析 `when`，要求相同：接受 `@in <时长>` 或带显式时区的 ISO 时间；不带时区的时间被拒绝，理由是调度按 UTC 计算；不晚于当前时刻的时间也被拒绝。两种错误文字都写明什么都没有排上，后者再给出可用的写法（`A time at or before now is rejected. Nothing was scheduled.`（`parseJobRearmTime`））；时长写错时由 `parseScheduleDurationMs (ES)` 说明时长由一个或多个"数字加单位"段组成、单位为 s、m、h、d、w、中间不能有空格（confirmed）。v0.8.10 的错误文字还解释了拒绝过去时间的原因（已经过去的 `run_at` 会在收尾时被当作已消费），v0.9.0 删去了这句解释，规则本身不变。

ViewSessions 是只读工具：`runViewSessionsTool (pke)` 只读取会话状态与目录，不写任何文件（confirmed，静态阅读）；v0.9.0 起描述不再声明这一点，只说不带参数调用会列出全部活动会话、调用方自己标为 `(you)`，这就是找 Notify 目标或自己会话键的方法（`"Call it with no argument to list every active session, your own marked (you): that is how you find a Notify target or your own session key."`（`initViewSessionsToolModule`））。不带参数时，它列出全部活动会话，分为 Foreground（渠道会话）和 Background（job、meta、system 等其余类别）两组，每行标出类别、别名、调用方自己的 `(you)`，以及 job 已归档或重建、不会再运行的 orphan 会话；已归档的会话不列出。带 `session_key` 时，它返回这个会话的类别、状态、引擎侧会话 id、工作目录、workspace，以及 `meta.md`、`state.json`、ingress 快照、job 目录和 channels 目录的路径；会话已归档时只说明归档位置，并提示不要把它当作活动会话；什么都找不到时，返回文字说明 ViewSessions 只接受会话键、不接受显示名别名，并要求不带参数调用以列出每个会话的键和别名（`ViewSessions takes a session key, not a display-name alias;`（`renderViewSessionDetail`））。Notify 的目标、job 与附件需要的 `session_key` 都从这个列表里取，Notify 的 `target_session_key` 参数说明也指向它（confirmed）。

### 4.5 Skip 与 QueueOutboundAttachment

Skip 与 QueueOutboundAttachment 只注册给渠道会话，两者处理的都是送给用户的输出（confirmed）。Skip 让这一轮不向用户输出：五个引擎结束这一轮的方式不同，drain 得知"这一轮已被跳过"的途径有三种（Claude 靠 hook 设的标记，pi 靠适配器自己报告，Codex、Grok 与 agy 靠会话状态里的 Skip 记录），但判定之后的处理相同，都是丢弃这一轮的输出，并在下一个用户消息 turn 里告诉模型上一轮被跳过（confirmed）。

| 引擎 | 模型看到的描述 | 调用 Skip 之后这一轮如何结束 | drain 如何得知这一轮被跳过 |
|---|---|---|---|
| claude | 原版："Calling Skip immediately ends this turn." | PreToolUse hook 返回 `continue: false` 与 `stopReason`，SDK 结束这一轮 | 常驻流式会话：hook 在当前 turn 上记 `skipCalled`，结果带 `skipped`；一次性调用的规则见下文 |
| codex | 把上面那句换成 "After you call Skip, nothing further you produce this turn will be delivered." | 不中断；工具结果要求模型立即停止，模型自己结束这一轮 | 工具体写入的 Skip 记录不早于这一轮开始时刻 |
| grok | 原版 | v0.9.0 起，适配器在 Skip 的工具调用报告完成时发出一次 ACP `session/cancel`，结束这一轮；子代理调用的 Skip 被 PreToolUse hook 拒绝（见下文） | 同 codex |
| agy | 原版 | 同 grok：Skip 调用完成时发出一次 `session/cancel`；子代理调用的 Skip 由工具处理函数拒绝 | 同 codex |
| pi | 原版（pi-worker.js 字面量） | worker 内的 Skip 工具清空队列并中止这一轮（pi-worker.js 字面量 "[pi-worker] skip local stop failed:"） | 适配器自报 skipped；daemon 另写 Skip 记录供 skip-rewind 使用 |

工具说明要求决定跳过的一轮在 Skip 之前不写任何文字，因为之前流出的文字仍可能到达用户（`In a turn you decide to skip, write no text before Skip — text streamed before Skip`（`initSkipToolModule`）），并列出应当回复而不是跳过的情形：用户直接发来消息、有人在等的 job 带着结果完成、出错需要用户注意（`"Respond instead of skipping when the user sent a direct message, a job completed with results someone is waiting for, or an error needs the user's attention."`（`initSkipToolModule`））（confirmed）。v0.9.0 删掉了说明 Skip 之前的工具调用照常生效的那句和"Use Skip for"清单；`reason` 参数的说明只剩"它会在下一轮展示给你"。工具调用照常生效这一点现在只由下一轮的 `<skip-rewind>` 块告诉模型：块里只说被跳过那一轮的文字回复没有送达，它的工具调用（包括发到别处的内容）仍然生效（`"Its tool calls, including anything sent elsewhere, still took effect."`（`renderSkipRewindBlock`））（confirmed）。已经渲染出去的内容能否撤回，取决于渠道适配器是否处理 `stream_end` 的 `skipped` 原因（见本节后文）。

Claude 的 hook 注册在两处：常驻流式会话的 hooks 对象（`createClaudeStreamingSessionFactory (lCe)`）和一次性调用的 SDK 选项，matcher 都是 Skip 的完整工具名 `mcp__aladuo__Skip`（confirmed）。hook 对每次 Skip 调用都返回 `stopReason: "The agent intentionally ended this turn silently by calling Skip."`（`createClaudeStreamingSessionFactory`）；只有主代理的调用（hook 输入不带 `agent_id`）才把当前 turn 标记为 `skipCalled`，所以子代理调用 Skip 不会让父 turn 的输出被丢弃。被标记的 turn 不再接收插话：PostToolUse hook 对它直接返回空结果，对子代理的工具调用（hook 输入带 `agent_id`）也直接返回空结果（`if (G?.agent_id !== void 0) return {};`（`createClaudeStreamingSessionFactory`）），所以排队的消息不会被子代理的工具调用取走；插话回调也不把新消息暂存到它上面，新消息改为下一个 turn 处理（7.4）。

hook 返回 `continue: false` 之后，Agent SDK 仍然执行这次 Skip 调用，`continue: false` 结束的是这次调用之后的这一轮（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 11-skip-rewind，Claude 引擎，另有场景 10-restart-hint 中模型自行调用 Skip 的一次），调用顺序是 matcher 为 `*` 与 matcher 为 Skip 的两个 PreToolUse hook，然后 `createAladuoMcpServer (Qy)` 注册的处理函数调用 `runSkipTool (kbe)` 写入 `pending_skip_rewind`，工具结果进入 transcript，PostToolUse hook 照常运行，之后这一轮结束，模型不再产出文字。所以 Claude 会话同样留下 Skip 记录，下一个用户消息 turn 收到 `<skip-rewind>` 块，块发出之后记录被清除（confirmed）。

一次性调用的适配器用三个标记记录 Skip，规则与常驻流式会话不同（confirmed，静态阅读）。主代理调用 Skip 时，适配器同时记下"本次运行调用过 Skip"和"当前 turn 已跳过"；后者在每个 `result` 消息处清除（`F.type === "result" && (p = !1, f = F)`（`createAgentSdkAdapter`）），标记存在期间这个 turn 的流式输出和 result 文字都不收集；另有一个标记记下"有 turn 产出了 result 文字"。运行结束时，只有调用过 Skip、且没有任何一个 turn 产出 result 文字，整次运行才报告为跳过（`skipped: I \|\| void 0`（`createAgentSdkAdapter`）），所以同一次运行里后面的 turn（例如后台子代理完成之后的那一轮）照常送达。按当前的装配，Skip 只注册给渠道会话，而 Claude 渠道会话总是使用常驻流式会话，这段一次性调用的逻辑没有注册了 Skip 的调用方。

Skip 记录由工具体写入（confirmed）。`runSkipTool (kbe)` 要求 `reason` 非空，把 `{reason, skipped_at}` 写进会话 `state.json` 的 `pending_skip_rewind`，返回 "Skipped. End your turn now — no further text, no further tool calls."；pi 的 Skip 在 worker 内执行，由 `handlePiToolEndObservation (jTe)` 在工具结束时写同一个字段。这条记录有两个用途：Codex、Grok 与 agy 靠它判断这一轮被跳过，下一个用户消息 turn 靠它生成 skip-rewind 块。

drain 收到引擎结果后，由 `markTurnSkippedFromSkipRecord (sPe)` 按三步判定这一轮是否被跳过，前一步成立就不再往下看（`Zk(n) || r.skipped || await zxt(e, t, r.turnStartedAt) && (r.skipped = !0)`（`markTurnSkippedFromSkipRecord`），confirmed）：

1. 引擎是 claude，或未指定（`isClaudeRuntimeOrDefault (WA)` 按 claude 处理）：沿用 hook 给出的结果。
2. 引擎结果已经带 `skipped`：直接采用。pi 走这一步：`createPiWorkerAdapter (tN)` 看到工具名为 Skip 的 tool_end 帧就记下观察到 Skip（`j.tool_name === "Skip" && (q.skipObserved = !0)`（`createPiWorkerAdapter`）），运行结束时把这个标记作为结果的 `skipped` 返回；worker 因 Skip 中止这一轮时，适配器同样返回 `skipped`，不当作中断处理（静态阅读）。
3. 以上都不成立：`hasSkipRewindRecordSince (zxt)` 检查 Skip 记录的时间是否不早于这一轮开始时刻，是就把这一轮标记为跳过。Codex、Grok 与 agy 走这一步。

pi 上 daemon 写的 Skip 记录不参与这项判定，只供下一轮的 skip-rewind 块使用（confirmed，静态阅读）。Codex 在 Skip 之后仍可能继续产出文字，它的描述因此改成"之后的产出不会送达"。Grok 与 agy 用 Claude 原版描述；v0.9.0 起它们的适配器在 Skip 的工具调用报告完成时发出一次 `session/cancel`（Grok：`!x && (x = !0, f && d?.notify("session/cancel", {`（`createGrokAcpAdapter`）；agy：`!C.selfCancelled && (C.selfCancelled = !0`（`createAgyAcpAdapter`）），描述里"立即结束这一轮"与行为一致，但在取消送达之前流出的文字仍可能出现（confirmed，静态阅读）。子代理不能结束父会话的这一轮：Grok 的 PreToolUse hook 由 `decideGrokToolGate (Smt)` 拒绝带 `subagentType` 的 Skip 调用，agy 的 Skip 处理函数用 `isAgySubagentToolCall (bbe)` 检查调用的 `_meta` 是否带 `"antigravity.google/parent_conversation_id"`（`isAgySubagentToolCall`），两者都返回同一段拒绝文字，要求子代理把结果交回父会话（`"Skip ends the parent session's turn and is not available to subagents. Return your result to the parent instead."`（`initSkipToolModule`））（confirmed，静态阅读）。插话回调在适配器报告当前 turn 已观察到 Skip、或 Skip 记录晚于这一轮开始时，不向这个 turn 插话，改为重新 drain（7.4）。

这一轮被标记为跳过之后，处理结果对五个引擎相同（confirmed）。drain 不写出站记录，这一轮涉及的事件照常标记为已处理；会话发给订阅者的 `session.stream_end` 带 `reason: "skipped"`，按协议的类型注释，渠道适配器据此撤回已经流式渲染的部分内容。没有在 `accept_stream_end_reasons` 里声明 `skipped` 的适配器收到的是 `interrupted`（`let b = m === "interrupted" || _.acceptStreamEndReasons?.includes(m) ? m : "interrupted"`（`createSessionSubscriptionRegistry`），见 6.3）。下一轮是用户消息时，每轮瞬时块里加入 `<skip-rewind>` 块，写明跳过的时间、理由、距今多久，并说明上一轮写给这个对话的文字回复没有送达、用户没有看到，而它的工具调用仍已生效（`"The text reply your skipped turn wrote to this conversation was not delivered; the user did not see it."`（`renderSkipRewindBlock`）；块的注入与清除见 2.3）。

场景 11-skip-rewind 在 Claude 引擎上实测了这条路径：`markTurnSkippedFromSkipRecord (sPe)` 直接沿用 hook 的标记，drain 记日志 `[runner] Skip called — suppressing outbox`，不写出站记录，事件日志里这一轮只有 `agent.tool_use` 与 `agent.tool_result`，没有 `agent.result`，`createSessionSubscriptionRegistry (OW)` 发出的 stream_end 带 `reason: "skipped"`（confirmed）。

QueueOutboundAttachment 把一个文件排进本会话的待发附件，在这一轮结束时随输出一起发给渠道（confirmed）。工具接受 `path`、可选的 `mime` 和可选的 `session_key`：`path` 可以是绝对路径或相对于会话工作目录的路径，必须指向一个普通文件；`mime` 省略时按扩展名从一张固定表推断，表里没有的扩展名记为 `application/octet-stream`；`session_key` 省略时为当前会话。工具按渠道适配器声明的出站能力检查文件：适配器在 `channel.pull` 时声明 `accept_mime` 与 `max_bytes`，由 `recordChannelCapabilityDeclaration (IRt)` 按渠道种类和消费者记进会话状态（6.3）；没有声明任何 MIME、MIME 不匹配或文件超过大小上限时返回错误。v0.9.0 起工具描述只要求用户要文件时就调用它、成功之后才告诉用户已发送（`"Queue a file to be sent to the user at the end of this turn. Call it whenever the user asked you to send a file, and tell them it was sent only after it succeeds."`（`initQueueOutboundAttachmentModule`）），三个参数都不带说明；处置指引改写进英文的错误文字（此前为中文）：每种错误都写明什么都没有排上，要求把渠道的限制告诉用户并提供替代办法（贴出文本内容、换一个能收文件的渠道），MIME 不匹配时还提示扩展名推断错了可以带上正确的 `mime` 重试（`runQueueOutboundAttachmentTool (vke)`）（confirmed）。通过检查的文件追加进 `state.json` 的 `pending_outbound_attachments`，同一路径与 MIME 的旧项被替换。

drain 在引擎调用结束后由 `runDrainQueryAndCollectOutboundAttachments (Txt)` 读出这些待发项，与引擎结果自带的附件合并，然后清空字段；引擎调用抛错时同样清空（confirmed）。`session_key` 指向另一个会话时，文件进入那个会话的待发列表，在那个会话下一次 turn 结束时发出（confirmed，静态阅读；送达时机未实测）。

pi 上这个工具从 v0.9.0 起与其他引擎同步执行（confirmed）。worker 内的工具经 RPC 回调 `attachment.queue` 调用同一个 `runQueueOutboundAttachmentTool`，等它返回后把结果交给模型（pi-worker.js 静态阅读），所以 pi 上的模型同样当场看到错误文字；daemon 的分发器对这个方法与另外四个回调方法一样要求 worker 口令（`A.method === "attachment.queue"`（`createDaemon`））。`handlePiToolEndObservation (jTe)` 只剩写 Skip 记录一项（`if (n.is_error || n.tool_name !== va) return;`（`handlePiToolEndObservation`））。此前 worker 先回复"已接受"、由 daemon 在工具结束时校验，被拒的文件只留下一条警告日志。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 六个工具的名称与 MCP 全名 | `jSe = "ManageJob", LSe = "mcp__aladuo__ManageJob"`（`initManageJobToolModule`）；`Dke = "RemindDuoduo", Mke = "mcp__aladuo__RemindDuoduo"`（`initRemindDuoduoToolModule`）；`lke = "ViewSessions", cke = "mcp__aladuo__ViewSessions"`（`initViewSessionsToolModule`）；`Rke = "Notify", Ike = "mcp__aladuo__Notify"`（`initNotifyToolModule`）；`hke = "QueueOutboundAttachment", gke = "mcp__aladuo__QueueOutboundAttachment"`（`initQueueOutboundAttachmentModule`）；`el = "Skip", eu = "mcp__aladuo__Skip"`（`initSkipToolModule`） | confirmed |
| Claude 经进程内 MCP 服务器调用工具体；Grok 与 agy 经 `duoduo mcp-bridge` 与 unix socket 上的 `/mcp` 调用，每个请求新建一个服务器实例 | `name: "aladuo"`（`createAladuoMcpServer`）；`type: "sdk"`（`createAladuoMcpServer`）；`mcpServersFactory: () => ({`（`createSessionManager`）；`factory: qe => Qy(t, {`（`createSessionManager`）；`u.registry.mint(u.factory)`（`createGrokAcpAdapter`）；`buildMcpBridgeServerSpec (eO)`；`e.post("/mcp", async (n, r) => {`（`registerSessionMcpRoute`）；`if (!i) return r.code(401).send();`（`registerSessionMcpRoute`）；`return e.set(r, () => t(n)), r`（`createSessionMcpRegistry`） | confirmed（静态阅读） |
| Codex 经 dynamic tools 调用同一组工具体 | `dynamicTools: BD({`（`createSessionManager`）；`let a = await Cy(s, { paths: e.paths,`（`buildCodexDynamicTools`） | confirmed |
| 工具上下文由 origin 决定 | `let ur = w.origin === "job" ? "job" : w.origin === "system" ? "system" : "foreground"`（`createSessionManager`）；`session_context_kind: bt`（`createSessionManager`） | confirmed |
| 后台分区用 meta 上下文，pi 分区用 system | `sessionContextKind: "meta"`（`createMetaSession`）；`session_context_kind: "system"`（`createMetaSession`） | confirmed |
| system 来源对应 system、meta、cadence 前缀 | `inferActorOriginFromSessionKey (dZ)`；`e.startsWith("cadence:")`（`inferActorOriginFromSessionKey`）；`if (e.startsWith("system:")) return {`（`inferActorOriginFromSessionKey`）；`"[session-manager] wake starting actor with inferred origin"`（`createSessionManager`） | confirmed |
| meta 与 system 上下文没有 ManageJob、RemindDuoduo | `t.sessionContextKind === "meta"`（`createAladuoMcpServer`）；`e.sessionContextKind === "meta"`（`buildCodexDynamicTools`） | confirmed |
| QueueOutboundAttachment 与 Skip 只注册给 foreground；工具名列表进一步限定注册哪些工具 | `t.sessionContextKind === "foreground"`（`createAladuoMcpServer`）；`let n = a => !t.tools \|\| t.tools.includes(a),`（`createAladuoMcpServer`）；`e.sessionContextKind === "foreground" && (t.push({`（`buildCodexDynamicTools`） | confirmed |
| 自动批准列表按 origin 分档 | `let Ye = [...w.origin === "system" ? [] : [LSe, Mke], cke, Ike];`（`createSessionManager`）；`w.origin === "channel" && (Ye.push(gke), Ye.push(eu));`（`createSessionManager`） | confirmed |
| pi 的五个回调方法只接受带口令的调用，ManageJob 以 pi 为调用方引擎 | `requires a pi worker token`（`createDaemon`）；`A.method === "notify.send"`（`createDaemon`）；`A.method === "attachment.queue"`（`createDaemon`）；`"wake.set", "attachment.queue"`（`initWorkerToolContextModule`）；`callerRuntime: "pi"`（`createDaemon`） | confirmed |
| pi 分区与 system 会话可调用 ManageJob，daemon 不校验上下文 | `session_context_kind: "system"`（`createMetaSession`）；`let R = await Cy(A.params, {`（`createDaemon`） | confirmed（pi-worker.js 静态阅读：注册 ManageJob 与 ViewSessions 的分支没有上下文判断；与包内 `bootstrap/pi-runtime.md` 的说法不符；未实测） |
| MCP 工具带 alwaysLoad 标记 | `"anthropic/alwaysLoad": !0`（`createAladuoMcpServer`） | confirmed（Claude Code 对它的处理未证实） |
| job 会话用另一份 ManageJob 描述；两份描述各只有一句 | `description: o ? hO() : mO()`（`createAladuoMcpServer`）；`"Create and inspect background jobs that run on a schedule."`（`initManageJobToolModule`）；`"Inspect jobs."`（`initManageJobToolModule`） | confirmed |
| Codex 的 schema 由一个转换函数生成，参数一律声明为字符串，只保留描述与必填列表 | `buildCodexStringInputSchema (T_)`；`inputSchema: T_(o),`（`buildCodexDynamicTools`）；`type: "string",`（`buildCodexStringInputSchema`）；`o.safeParse?.(void 0)?.success === !0 \|\| n.push(r)`（`buildCodexStringInputSchema`） | confirmed |
| action 在 schema 里是不可省略的三值枚举，MCP 路径上由 SDK 校验 | `action: _t.enum(["create", "list", "read"])`（`initManageJobToolModule`）；`inputSchema: o ? yO(t.callerRuntime) : gO(t.callerRuntime),`（`createAladuoMcpServer`） | confirmed（MCP SDK 在调用前校验参数这一步属于随包的第三方代码，静态阅读，无真名可引用） |
| 工具体自己的动作检查：缺少 action、archive、reschedule、其他取值 | `if (i == null) throw new Error(`（`runManageJobTool`）；`throw o === "archive" ? new Error(oht) : o === "reschedule" ? new Error(sht)`（`runManageJobTool`）；`"ManageJob has no 'reschedule' action."`（`initManageJobToolModule`）；`ManageJob accepts create, list and read.`（`runManageJobTool`） | confirmed（只在不强制枚举的路径上可达；Codex 与 pi 是否在调用前校验未证实） |
| 只有 keepalive job 能在 job 会话里创建，且不能创建 keepalive | `if (t.callerJobCron !== "keepalive") throw new Error(rht);`（`runManageJobTool`）；`"ManageJob(create) is not available to this job. Creating jobs belongs to a"`（`initManageJobToolModule`）；`"A keepalive job may create jobs, but not another keepalive job."`（`initManageJobToolModule`） | confirmed |
| id、cron、instruction、model、acceptance 必填，缺的字段逐个列出，model 不继承宿主默认值 | `let d = ["id", "cron", "instruction"].filter(`（`runManageJobTool`）；`Nothing was saved. Send the whole create call again with every argument`（`runManageJobTool`）；`"model is required on create — name the model this job should run on."`（`initManageJobToolModule`）；`"Creation stops here rather than falling back to a host default. That pause"`（`initManageJobToolModule`）；`"acceptance is required on create — write down how this job is judged done."`（`initManageJobToolModule`） | confirmed |
| model、effort、stateless、prompt_mode 的取值检查；agy 拒绝 override | `if (m === "pi" && !CI(h))`（`runManageJobTool`）；`if (g !== void 0 && !ki(g))`（`runManageJobTool`）；`if (e.stateless === !0 && e.cron === "keepalive") throw new Error(VW);`（`runManageJobTool`）；`if (c !== void 0 && m === "codex") throw new Error(Jmt);`（`runManageJobTool`）；`if (_c(m, c)) throw new Error(Ua);`（`runManageJobTool`）；`return e === "agy" && t === "override"`（`isAgyPromptOverrideRefused`）；`so prompt_mode: override is refused on agy`（`initChannelConfigFrontmatterModule`） | confirmed |
| 引擎的解析顺序与 schema 默认值 | `let m = f.runtime ?? t.callerRuntime ?? co()`（`runManageJobTool`）；`n = e && ff(e) && t.includes(e) ? e : t[0];`（`buildJobRuntimeSchemaField`）；`listSelectableJobRuntimes (Zmt)`；`e.push("agy")`（`listSelectableJobRuntimes`）；`renderJobRuntimeFieldDescription (Xmt)`；`agy: "Google Antigravity"`（`initManageJobToolModule`） | confirmed |
| create 拒绝未知 runtime 值与 void，不回退 | `let f = pf(n.runtime, "This job");`（`runManageJobTool`）；`if (!f.ok) throw new Error(f.reason);`（`runManageJobTool`）；`which never runs a model, so it cannot run there`（`validateRunnableRuntimeValue`）；`is not a runtime this duoduo knows`（`validateKnownRuntimeValue`） | confirmed |
| codex、grok、agy 在创建时再探测 | `if (m === "codex") { let x = await Wc();`（`runManageJobTool`）；`if (m === "grok") { let x = await Gc();`（`runManageJobTool`）；`if (m === "agy") { let x = await Kc();`（`runManageJobTool`） | confirmed |
| 创建后记 owner、触发一次扫描 | `owner_session: t.sessionKey`（`runManageJobTool`）；`t.bus?.emit("job.created", {`（`runManageJobTool`）；`r.on("job.created", c)`（`createJobScheduler`） | confirmed |
| 返回文字附带投递说明，标准 cron 另附 UTC 提醒与下一次运行时间；extra_tools 改名 | `Delivery: a success waits in your inbox for your next turn`（`initManageJobToolModule`）；`if (t === "once" \|\| t === "keepalive" \|\| t.startsWith("@in ") \|\| t.startsWith("@every ")) return null;`（`renderCronUtcScheduleNote`）；`is a standard cron expression, evaluated in UTC, not in local time.`（`renderCronUtcScheduleNote`）；`claudeTools: e.extra_tools`（`runManageJobTool`） | confirmed |
| list 含提醒记录，read 能读已归档 job | `(await r.listWakeRecords()).map(u => ({`（`runManageJobTool`）；`is archived — it is no longer scheduled.`（`runManageJobTool`） | confirmed |
| Notify 写 route.deliver 事件、写指针、以 never 唤醒 | `type: "route.deliver"`（`deliverRouteEventToSession`）；`l === "job.fail" ? "never" : "allow"`（`deliverRouteEventToSession`）；`"[route] delivered to target inbox"`（`deliverRouteEventToSession`） | confirmed |
| 归档中或已归档的目标不投递 | `error: "session_archiving"`（`deliverRouteEventToSession`）；`error: "session_archived"`（`deliverRouteEventToSession`） | confirmed |
| 上下文缺失、内容为空、目标是自己、job 找不到定义或 owner 无效时报错 | `"Notify is unavailable: runtime bus is not available in this context."`（`runNotifyTool`）；`"notify_content is required and must not be empty."`（`runNotifyTool`）；`Cannot notify self (session_key=${i})`（`runNotifyTool`）；`no active job definition matched this session_key`（`resolveJobOwnerNotifyTarget`）；`has no owner_session recorded, so there is no default Notify target`（`resolveJobOwnerNotifyTarget`）；`is not a valid route target`（`resolveJobOwnerNotifyTarget`） | confirmed |
| 目标解析：原样匹配、`main` 解析为主会话、别名、歧义与未命中时列候选 | `if (c.state === "held") return c.session_key;`（`resolveNotifyTargetSessionKey`）；`"target_session_key is required in this session."`（`resolveNotifyTargetSessionKey`）；`"Retry with the full session_key of the one you mean (most recent activity first):"`（`resolveNotifyTargetSessionKey`）；`"The target must be a persisted session key or a session display-name alias (prefer active foreground sessions)."`（`resolveNotifyTargetSessionKey`） | confirmed |
| 未命中时的候选：三种"相近"规则（末段编辑距离不超过 3、job 可读名相同、末段标识符相同），另列前台与后台会话 | `groupNotifyTargetCandidates (lW)`；`l = Wht(a, u, kke);`（`matchNearMissSessionKey`）；`kke = 3`（`initNotifyToolModule`）；`computeBoundedEditDistance (Wht)`；`hash differs — job may have been recreated`（`matchNearMissSessionKey`）；`i === o && i.length >= 6`（`matchNearMissSessionKey`）；`Ske(c.filter(p => BS(p.session_key))).slice(0, 3)`（`groupNotifyTargetCandidates`）；`"Background near-miss (NOT user-visible — delivery to these sessions will not reach a user):"`（`renderNotifyTargetCandidateLines`） | confirmed |
| job 会话省略目标时发给 owner | `"A Notify with no target reaches the owner."`（`initManageJobToolModule`）；`Omit it to reach your owner, the session that created this job.`（`buildNotifyInputSchema`）；`f = c ? await Kht(n, i) : [await Zht(n, e.target_session_key, t.resolveMain)]`（`runNotifyTool`）；`let r = n.frontmatter.owner_session?.trim();`（`resolveJobOwnerNotifyTarget`） | confirmed |
| correlation_id 与 reply_to 只在 job 与渠道会话提供，渲染成 session-notify 的属性 | `(r === "job" \|\| r === "foreground") && (i.correlation_id`（`buildNotifyInputSchema`）；`"notify_correlation_id"`（`renderMailboxEventPrompt`）；`"notify_reply_to"`（`renderMailboxEventPrompt`） | confirmed |
| in_reply_to 只给渠道会话，写进负载但不渲染 | `r === "foreground" && (i.in_reply_to = _t.string()`（`buildNotifyInputSchema`）；`notify_in_reply_to: l`（`runNotifyTool`）；`notify_in_reply_to: r.in_reply_to.trim()`（`deliverExternalSessionNotify`） | confirmed（bundle 中 `notify_in_reply_to` 只有这两处写入，没有读取）；外部消费方为未证实推测 |
| 通知链深度上限 5，深度来自本批事件，达到上限即报错 | `wke = 5`（`initNotifyToolModule`）；`vr = typeof ot?.notify_depth == "number" ? ot.notify_depth : 0`（`drainSessionMailbox`）；`w.lastNotifyDepth = qe.maxNotifyDepth`（`createSessionManager`）；`if (a >= wke) throw new Error(`（`runNotifyTool`）；`likely a loop`（`runNotifyTool`） | confirmed |
| 深度在构造 MCP 服务器时按值复制：Claude 常驻流式会话只在新建查询时更新，Grok 与 agy 每个请求新建服务器；Codex 每次调用时读取；pi 回调不传深度 | `notifyDepth: t.notifyDepth,`（`createAladuoMcpServer`）；`k = l.mcpServersFactory ? l.mcpServersFactory() : l.mcpServers`（`createClaudeStreamingSessionFactory`）；`notifyDepth: Mo,`（`createSessionManager`）；`notifyDepth: w.lastNotifyDepth ?? 0`（`createSessionManager`）；`sessionIdGenerator: void 0,`（`registerSessionMcpRoute`）；`getNotifyDepth: () => w.lastNotifyDepth ?? 0`（`createSessionManager`）；`notifyDepth: e.getNotifyDepth?.() ?? 0`（`buildCodexDynamicTools`）；`let a = t.notifyDepth ?? 0;`（`runNotifyTool`） | confirmed（静态阅读）；对真实循环的效果为未证实推测 |
| 目标是 void 会话时写出站记录，不写指针、不唤醒 | `"[route] delivered to void session outbox (no mailbox, no wake)"`（`deliverRouteEventToSession`）；`return r.ok && r.runtime === "void"`（`isVoidRuntimeSession`）；`t?.emit("session.output", {`（`writeVoidSessionOutboxRecord`） | confirmed |
| 投递报告逐个目标写结果，有目标未投成时整份报告作为错误返回 | `i === r.length ? "Notify delivered." : "Notify partially delivered."`（`renderNotifyDeliveryReport`）；`if (y.filter(b => !b.success).length > 0) throw new Error(Eke(i, u, d, y));`（`runNotifyTool`） | confirmed |
| 没有读者的判断只对渠道会话生效；有连接订阅 final 输出的会话一律算有读者 | `if (At(t) !== "channel") return {`（`evaluateNotifyConsumerRefusal`）；`if (n(t) > 0) return {`（`evaluateNotifyConsumerRefusal`）；`let j = O => M.finalSubscriberCount(O)`（`createDaemon`）；`attached: !0`（`listSessionsWithRecentConsumer`） | confirmed |
| 判据：有未读输出且超过阈值无人取走 | `unconsumed: e.records_past_cursor > 0 && o !== void 0 && o > t * _ht`（`classifyConsumerStaleness`）；`let r = e.last_cursor_advance_at ?? e.oldest_waiting_created_at`（`classifyConsumerStaleness`） | confirmed |
| 阈值默认 1 小时，0 或负数关闭 | `eW = "ALADUO_NOTIFY_UNCONSUMED_HOURS", pO = 1`（`initNotifyConsumerStalenessModule`）；`_ht = 36e5`（`initNotifyConsumerStalenessModule`）；`return Number.isFinite(n) ? n : pO`（`resolveNotifyUnconsumedHours`）；`return t <= 0 ? {`（`classifyConsumerStaleness`） | confirmed（上游 CHANGELOG 把默认值写成"未设置即关闭"，与代码不一致，以代码为准） |
| 阈值显示在配置报告里 | `notify_unconsumed_hours: Lr(eW, pO)`（`buildSystemConfigReport`） | confirmed |
| 被拒的通知只写日志，并返回有读者的候选会话 | `"[route] wal-only route event (no mailbox, no wake)"`（`deliverRouteEventToSession`）；`notify_refused_reason: x`（`deliverExternalSessionNotify`）；`"Nothing was delivered. This call will not be retried."`（`renderNotifyRefusalMessage`）；`for (let l of s.listByKind("channel")) {`（`listSessionsWithRecentConsumer`） | confirmed |
| shell 路径按会话键或别名精确解析，exact_key 只按会话键；可用 force 跳过检查；无调用方会话时事件类型为 external.notify | `s = r.exact_key ? DRt(n, o) : $p(n, o);`（`deliverExternalSessionNotify`）；`let n = e.get(t);`（`resolveSessionByExactKey`）；`if (!r.force) {`（`deliverExternalSessionNotify`）；`reason: "no_consumer"`（`deliverExternalSessionNotify`）；`sourceSessionKey: "external:session.notify"`（`deliverExternalSessionNotify`）；`notify_source_kind: "external"`（`deliverExternalSessionNotify`）；`eventType: OG`（`deliverExternalSessionNotify`） | confirmed（事件类型常量的值 `"external.notify"` 在一个没有真名的模块顶层赋值，静态阅读） |
| 有调用方会话时按 notify-tool 记录；调用方不存在时拒绝；引擎进程带会话键环境变量，daemon 自身删除它 | `reason: "unknown_caller"`（`deliverExternalSessionNotify`）；`sourceName: "notify-tool"`（`deliverExternalSessionNotify`）；`eventType: "notify"`（`deliverExternalSessionNotify`）；`notify_source_session_key: p`（`deliverExternalSessionNotify`）；`tu = "ALADUO_CALLER_SESSION"`（`initCallerSessionEnvModule`）；`t.callerSession ? s[tu] = t.callerSession : delete s[tu]`（`createAgentSdkAdapter`）；`callerSession: t,`（`drainSessionMailbox`）；`env: { [tu]: $ }`（`createSessionManager`）；`delete process.env[tu], co()`（`main`） | confirmed（CLI 发送 `caller_session` 的函数没有真名，静态阅读） |
| idempotency_key 的去重与重放 | `idempotency_key: u`（`deliverExternalSessionNotify`）；`if (x) return jRt(x, {`（`deliverExternalSessionNotify`）；`reason: "idempotency_conflict"`（`replayIdempotentSessionNotify`）；`typeof r.notify_refused_reason == "string" ? {`（`replayIdempotentSessionNotify`）；`duplicate: !0`（`replayIdempotentSessionNotify`）；`duplicate: !1`（`deliverExternalSessionNotify`） | confirmed |
| job 调用 Notify 后不再自动投递成功回执 | `A Notify anywhere in the run replaces that run's automatic success delivery`（`renderJobNotifyGuidance`）；`w.agentNotifiedThisDrain = !0`（`createSessionManager`）；`e.sessionManager?.markAgentNotified(C.session_key)`（`createDaemon`） | confirmed |
| orphan job 会话收到通知后继续 drain | `"[session-manager] job-origin actor has no matching active job"`（`createSessionManager`） | 未证实推测（是否调用模型未实测） |
| RemindDuoduo 只能提醒自己，一次性；渠道版描述要求 context 写给不记得任何事的一轮，参数不带说明 | `Schedule one future turn of this session.`（`initRemindDuoduoToolModule`）；`when: _t.string(),`（`initRemindDuoduoToolModule`）；`"A wake record needs an owner session — the caller is always the target."`（`initJobManagerModule`） | confirmed |
| 提醒记录由 job 扫描器投递为 self-wake，投递后归档 | `a = await uRt(e, r, o, n?.bus);`（`scanAndSpawnDueJobs`）；`let a = await r(i); return await this.archiveJobHoldingLock(t)`（`initJobManagerModule`）；`"A follow-up you scheduled is due. This is NOT a direct user message, and it does"`（`renderMailboxEventPrompt`）；`"- If no user-visible response is needed, call Skip."`（`renderMailboxEventPrompt`） | confirmed |
| job 会话里的 RemindDuoduo 改本 job 的 run_at，一次性 job 因此不归档 | `Give this job one more run at`（`initRemindDuoduoToolModule`）；`async rescheduleJob(t, n, r = new Date) {`（`initJobManagerModule`）；`async archiveJobIfNotRearmed(t) {`（`initJobManagerModule`） | confirmed |
| when 要求带时区、不接受已过去的时间，两种用法共用一个解析函数 | `parseJobRearmTime (RS)`；`Zone-less datetimes are rejected because scheduling is pinned to UTC.`（`parseJobRearmTime`）；`A time at or before now is rejected. Nothing was scheduled.`（`parseJobRearmTime`）；`r = RS(t.when, n),`（`initJobManagerModule`）；`A duration is one or more <number><unit> segments with units s, m, h, d, w, with no spaces`（`parseScheduleDurationMs`） | confirmed |
| shell 侧创建提醒，void 目标拒绝 | `scheduleSessionWakeRecord (MRt)`；`reason: "void_session"`（`scheduleSessionWakeRecord`）；`A wake would start no turn; nothing was scheduled.`（`scheduleSessionWakeRecord`） | confirmed |
| ViewSessions 只读，列表标出 orphan，找不到时说明只接受会话键 | `runViewSessionsTool (pke)`；`"Call it with no argument to list every active session, your own marked (you): that is how you find a Notify target or your own session key."`（`initViewSessionsToolModule`）；`ViewSessions takes a session key, not a display-name alias;`（`renderViewSessionDetail`）；`e.orphan && t.push("orphan — job archived or recreated, will not run")`（`formatViewSessionsListLine`） | confirmed |
| Skip 的说明要求 Skip 之前不写文字，并列出应当回复的情形；工具调用照常生效由 skip-rewind 块说明 | `In a turn you decide to skip, write no text before Skip — text streamed before Skip`（`initSkipToolModule`）；`"Respond instead of skipping when the user sent a direct message, a job completed with results someone is waiting for, or an error needs the user's attention."`（`initSkipToolModule`）；`"Its tool calls, including anything sent elsewhere, still took effect."`（`renderSkipRewindBlock`）；`"The text reply your skipped turn wrote to this conversation was not delivered; the user did not see it."`（`renderSkipRewindBlock`） | confirmed |
| Claude 由 PreToolUse hook 结束 Skip 的一轮，子代理不标记父 turn | `matcher: eu`（`createClaudeStreamingSessionFactory`）；`stopReason: "The agent intentionally ended this turn silently by calling Skip."`（`createClaudeStreamingSessionFactory`）；`let P = G?.agent_id !== void 0`（`createClaudeStreamingSessionFactory`）；`"[claude-sdk] Skip detected via PreToolUse hook (non-streaming)"`（`createAgentSdkAdapter`） | confirmed；hook 返回之后 SDK 仍执行工具体，在v0.8.4 的还原 daemon 上实测（场景 11-skip-rewind） |
| 一次性调用的跳过标记在每个 result 处清除，只有没有 turn 产出文字时整次运行才算跳过 | `F.type === "result" && (p = !1, f = F)`（`createAgentSdkAdapter`）；`structured: I ? void 0 : i`（`createAgentSdkAdapter`） | confirmed（静态阅读） |
| Claude 渠道会话使用常驻流式会话，其他会话使用一次性调用 | `!o.createStreamingQuery ? o : (w.streamingAdapter`（`createSessionManager`） | confirmed（静态阅读；判断条件的前半是 origin 是否为 channel） |
| 已 Skip 的 Claude turn 与子代理的工具调用不接收插话 | `if (E.currentTurn?.skipCalled === !0) return {};`（`createClaudeStreamingSessionFactory`）；`if (G?.agent_id !== void 0) return {};`（`createClaudeStreamingSessionFactory`）；`!ga.skipCalled`（`createSessionManager`） | confirmed |
| Codex 只观察 Skip，不中断这一轮；Grok 与 agy 在 Skip 调用完成时发一次 session/cancel | `u = y => (y === el && a && (a.skipObserved = !0), a?.turnId)`（`createCodexAppServerAdapter`）；`!x && (x = !0, f && d?.notify("session/cancel", {`（`createGrokAcpAdapter`）；`canonicalGrokToolName (gSe)`；`!C.selfCancelled && (C.selfCancelled = !0`（`createAgyAcpAdapter`）；`canonicalAgyToolName (F6)` | confirmed（静态阅读） |
| 子代理在 Grok 与 agy 上调用 Skip 被拒绝 | `typeof n.subagentType == "string"`（`decideGrokToolGate`）；`"antigravity.google/parent_conversation_id"`（`isAgySubagentToolCall`）；`bbe(l._meta) ? {`（`createAladuoMcpServer`）；`"Skip ends the parent session's turn and is not available to subagents. Return your result to the parent instead."`（`initSkipToolModule`） | confirmed（静态阅读） |
| Codex 的 Skip 描述替换了一句 | `vbe = nH.replace("Calling Skip immediately ends this turn.", "After you call Skip, nothing further you produce this turn will be delivered.")`（`initSkipToolModule`）；`description: t`（`buildCodexDynamicTools`）；`description: a`（`createAladuoMcpServer`） | confirmed |
| Skip 工具体写 Skip 记录，pi 由 daemon 在工具结束时写 | `pending_skip_rewind: {`（`runSkipTool`）；`"Skipped. End your turn now — no further text, no further tool calls."`（`runSkipTool`）；`if (n.is_error \|\| n.tool_name !== va) return;`（`handlePiToolEndObservation`）；`onToolEnd: nn => jTe(t, $, nn)`（`createSessionManager`） | confirmed |
| drain 按 claude、结果自报、Skip 记录时间三种途径判定跳过；pi 适配器自报 skipped | `await sPe(e, t, n.runtime, Ht)`（`drainSessionMailbox`）；`markTurnSkippedFromSkipRecord (sPe)`；`isClaudeRuntimeOrDefault (WA)`；`return Number.isFinite(o) && o >= n`（`hasSkipRewindRecordSince`）；`j.tool_name === "Skip" && (q.skipObserved = !0)`（`createPiWorkerAdapter`）；`skipped: q.skipObserved`（`createPiWorkerAdapter`） | confirmed（pi 部分为静态阅读） |
| 已观察到 Skip 的非 Claude turn 不接收插话 | `if (w.adapter?.activeTurnSkipObserved?.() === !0) Pi = !0;`（`createSessionManager`） | confirmed |
| 跳过的一轮不写出站记录、事件照常标记完成，stream_end 原因为 skipped | `"[runner] Skip called — suppressing outbox"`（`drainSessionMailbox`）；`await B(Vt, "skip-turn")`（`drainSessionMailbox`）；`reason: Ye.skipped ? "skipped" : "interrupted"`（`createSessionManager`） | confirmed |
| 未声明 skipped 的适配器收到 interrupted | `_.acceptStreamEndReasons?.includes(m) ? m : "interrupted"`（`createSessionSubscriptionRegistry`） | confirmed |
| 下一个用户消息 turn 注入 skip-rewind 块 | `let g = t.isUserMessage !== !1 ? zkt(t.skipRewind) : void 0;`（`buildTransientUserBlocks`）；`renderSkipRewindBlock (zkt)` | confirmed |
| 附件按渠道声明的能力检查，错误文字要求告诉用户限制并给出替代办法；通过的文件替换同路径同 MIME 的旧项 | `"Queue a file to be sent to the user at the end of this turn. Call it whenever the user asked you to send a file, and tell them it was sent only after it succeeds."`（`initQueueOutboundAttachmentModule`）；`accept_mime is empty). Nothing was queued and nothing will be sent.`（`runQueueOutboundAttachmentTool`）；`outbound: n.outbound`（`recordChannelCapabilityDeclaration`）；`Lht(s?.channel_capabilities?.[a])`（`runQueueOutboundAttachmentTool`）；`if (typeof l == "number" && o.size > l)`（`runQueueOutboundAttachmentTool`）；`.filter(m => hy.resolve(m.path) !== i \|\| m.mime !== c)`（`runQueueOutboundAttachmentTool`） | confirmed |
| MIME 按扩展名推断，未知扩展名为 octet-stream | `mke = "application/octet-stream"`（`initQueueOutboundAttachmentModule`）；`".png": "image/png"`（`initQueueOutboundAttachmentModule`） | confirmed |
| 待发附件在引擎调用结束后读出、合并、清空 | `let r = (await at(e, t))?.pending_outbound_attachments;`（`readPendingOutboundAttachments`）；`s = await Pxt(e, t, i.attachments)`（`runDrainQueryAndCollectOutboundAttachments`）；`return await YA(e, t), { sdkResult: i, outboundAttachments: a }`（`runDrainQueryAndCollectOutboundAttachments`） | confirmed |
| pi 上附件经 attachment.queue 回调同步校验与入队 | `A.method === "attachment.queue"`（`createDaemon`）；`let R = await Ly(A.params, {`（`createDaemon`） | confirmed（pi-worker.js 一侧为静态阅读） |

## 5 事件日志

事件日志（上游 Spine，WAL）是按 UTC 日期分区的 JSONL 文件。每条事件先追加一行 WAL、再追加一行 by_id 索引，这两次写不是原子事务。需要会话处理的事件在这之后才写邮箱指针；目标是 runtime 为 void 的会话时，运行时改写一条出站记录、不写指针；外部写入方经 `spine.record` 追加的 `external.record` 事件既不写指针也不唤醒会话。去重只认调用方提供的幂等键，渠道消息、`spine.record` 与 `session.notify` 共用一个去重表。by_id 是只在 daemon 启动时按保留期裁剪的近期索引，查不到时运行时按日期倒序扫描分区文件。重启时运行时从会话目录和邮箱指针重建待处理的会话集合，消费进度文件只写不读，所以崩溃后能自动恢复的只有已经写下邮箱指针的工作。下面五个小节依次回答：怎么写、写了哪些类型、重复怎么处理、怎么按 id 读回、重启后靠什么接着处理。

### 5.1 追加：WAL 行 + by_id 索引两次写

一条事件落库由 `atomicAppendEvent (Xt)` 完成，它恒定执行两次追加：先把事件写成分区文件 `var/events/YYYY-MM-DD.jsonl` 的一行（日期取事件时间戳的 UTC 日期），再把 `{event_id, partition, byte_offset, byte_len}` 追加进 `var/events/index/by_id.jsonl`（confirmed）。事件对象由 `createSpineEvent (Yt)` 生成：在调用方给出的 `type`、`source`、`session_key`、`payload`（以及可选的 `dedup`、`routing_hint`）之上补一个 `id` 和 ISO 格式的 `ts`；`id` 由 `generateSpineEventId (ktt)` 生成，是 `evt_` 前缀加一个随机 UUID（confirmed）。

索引记录的区间正好是写入的那一行（confirmed）。`appendEventToPartition (Ett)` 以追加模式打开分区文件，取写入前的文件长度作为 `byte_offset`，取实际写入的字节数作为 `byte_len`。同一分区的追加按文件路径串成一条 promise 链，成功和失败都接续下一次写，偏移计算因此在一个进程内没有竞争；跨进程写同一分区没有任何保护，一个数据目录只有一个 daemon 写入由第 8.2 节的进程写锁保证（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction），13 条事件对应 13 行 WAL 与 13 行 by_id 索引，每条索引的 `byte_offset` 与 `byte_len` 都切出同 id 的 WAL 行；调用记录里先进入 `appendEventToPartition (Ett)`，后进入 `appendEventIdIndexEntry (Rtt)`（confirmed）。

两次写之间不构成事务。进程若在 WAL 行写完、索引行写入前退出，这条事件在分区文件里存在但索引里没有；按 id 读取会退到分区扫描（5.4），`advanceConsumerWatermark (ll)` 查不到索引时直接返回 `false`、不写消费进度（confirmed）。索引只有 `by_id` 一个：bundle 中没有 `by_session` 字面量，也没有任何代码拼出按会话切分的索引路径；按会话检索靠邮箱里的 `- [ ] @evt(<id>)` 指针（confirmed）。内存中的索引 Map 只有在已经装载过时才随追加同步更新，未装载时下次查询会整文件装载，其中已包含新行（confirmed）。

写完事件后还写邮箱指针、让某个会话去处理的入口有三个，都遵守"先追加、后写指针"（confirmed）：

- 网关摄入 `appendBeforeExecuteGateway (Gpe)`，写 `channel.message` 与 `channel.command`。顺序是：封装事件 → 查询并登记去重键（5.3）→ 把原始请求体写到 `var/ingress/<会话哈希>/<事件 id>.json` 并把路径记进 `payload.raw_path` → 追加 WAL 与索引 → 推进 `gateway` 消费进度 → 更新 `status.json` → 按路由目标写邮箱指针，或由网关直接执行命令（第 6.2 节）；目标会话的渠道 runtime 为 void 时，最后一步改为写一条出站记录，不写指针（第 1.2 节第四点）。
- 会话间投递 `deliverRouteEventToSession (ks)`，写 `route.deliver`，承载 Notify、job 结果、自我唤醒、外部通知等。目标会话正在归档或已归档时，它在追加之前就拒绝；追加之后有三种收尾：`walOnly` 只留日志、不写指针也不唤醒；`enqueueWithoutWake` 写指针但不唤醒，job 成功回执用这种方式等收件会话（owner，或代收的主会话）的下一轮；默认写指针并发出 `session.wake`，其中 `notify`、`job.complete`、`job.fail` 三种来源默认不抢占当前 turn。不是 `walOnly` 的投递在追加之后还要经 `isVoidRuntimeSession (Gu)` 判断目标，目标是 void 会话时由 `writeVoidSessionOutboxRecord (AI)` 把负载里的文字写成出站记录，不写指针也不唤醒。
- 到期 job 扫描器 `scanAndSpawnDueJobs (AZ)`，写来源为 `cadence`/`job-scanner` 的 `job.spawn`。它先把认领时间写进 job 状态文件，再追加事件，然后向 job 会话的收件箱写一条在 `@evt(<id>)` 之后另带 `job:<jobId>` 的指针，最后直接派生 job 会话，不经过 `session.wake`（第 10.2 节）。这条 `job.spawn` 是这次运行的触发事件。

其余写入方只追加、不写指针，没有会话会因为它们被唤醒（confirmed，写入方见 5.2）：agent 的输出、错误与工具调用（`agent.*`），job 结算（`job.complete`、`job.fail`），会话管理器启动 job 会话时和 `job.create` RPC 写的 `job.spawn`，心跳（`system.cadence_tick`），配置变更（`config.changed`）、渠道挂接（`channel.attached`），以及外部写入方经 `spine.record` 写的 `external.record`。job 结果送到 owner 会话走的是另一条 `route.deliver`；v0.8.7 起 owner 收不了时这条 `route.deliver` 改投主会话，负载带 `stand_in_for_owner`（第 10.3 节）。

`spine.record` 是 v0.8.4 新增的控制面方法，供 duoduo 之外的写入方把自己的记录写进事件日志，由 `recordExternalSpineEvent (GIe)` 实现；它是"先追加、后写指针"的例外，只追加、不写指针（confirmed）。参数是 `source`、`conversation`、`payload` 与可选的 `dedup_key`。`checkReservedRecordSource (tkt)` 先拒绝两类来源名：duoduo 的六个内部来源，以及 duoduo 会话键开头使用的名字（`tether`、`job`、`subconscious`、`lark`），这时返回 `reason: "reserved_source"` 和一句说明，什么都不写（confirmed；四个保留名所在的数组在一个尚无真名的模块初始化器里，名单内容为静态阅读）。通过后构造的事件 `type` 为 `external.record`，`source.kind` 就是 `source`，会话键是 `<source>:<conversation>`，带 `dedup_key` 时经 5.3 的去重表判重；追加之后函数直接返回事件 id、时间戳和是否重复，不写入站快照、不推进消费进度、不更新 `status.json`、不发总线事件，也不写任何邮箱指针，没有会话会因它被唤醒（confirmed）。来源既然不可能是内部来源，这类事件在活动指纹和 gap lint 里都算外部事件，会让下一次心跳通过指纹检查（第 11.2、12.2 节）。

### 5.2 落库事件类型

经 `createSpineEvent (Yt)` 封装、再经 `atomicAppendEvent (Xt)` 写入的事件类型一共 15 种，每种的类型字面量都位于下表所列写入方的函数体内（confirmed，见证据表）：

| 类型 | 写入方 | 何时写 |
|---|---|---|
| `channel.message` | `ingestChannelMessage (Jpe)` 经 `appendBeforeExecuteGateway (Gpe)` | 渠道经 `channel.ingress` 送入一条消息 |
| `channel.command` | `ingestChannelCommand (Bv)` 经 `appendBeforeExecuteGateway (Gpe)` | `channel.command` RPC、`session.compact` RPC、空闲压缩扫描器发出 `/compact` |
| `channel.attached` | `createSessionManager (W0t)` | 一个渠道实例挂接到渠道会话 |
| `route.deliver` | `deliverRouteEventToSession (ks)` | 会话间投递；原始来源写在 `payload.source_event_type` |
| `agent.result` | `emitDrainOutputRecords (wp)`；`replyToGatewayCommandEvent (Yot)`；`createMetaSession (oRt)` | drain 的每条输出按投递目标各写一条（一轮的回复、拒绝执行的说明、history-control 命令的结果、drain 失败的错误文字）；网关命令回复；后台分区一次成功运行 |
| `agent.error` | `drainSessionMailbox (TTe)`；`handleDrainError (ZA)`；`createMetaSession (oRt)` | drain 或分区运行失败 |
| `agent.tool_use` | `createDrainExecutionEventRecorder (lxt)`（drain 路径）；`appendPartitionToolEvent (eRt)`（后台分区） | 引擎报告一次工具调用；drain 路径跳过标为 ephemeral 的调用，后台分区不检查 ephemeral、全部记录 |
| `agent.tool_result` | 同上 | 引擎报告一次工具结果 |
| `job.spawn` | `scanAndSpawnDueJobs (AZ)`；`createSessionManager (W0t)`；`createDaemon (eIt)` | 扫描器触发到期 job（只有这一条带邮箱指针）；会话管理器启动 job 会话；`job.create` RPC 创建 job |
| `job.complete` | `createJobSessionFinalizer (EPe)` | job 运行成功结算 |
| `job.fail` | `createJobSessionFinalizer (EPe)` | job 运行失败结算 |
| `system.cadence_tick` | `runCadenceTick (aRt)` | 每次心跳的确定性维护完成后 |
| `config.changed` | `appendConfigChangedEvent (n_)` | `session.config` RPC 修改了全局、种类或实例配置 |
| `channel.sent` | `createDaemon (eIt)` | 渠道适配器调用 `channel.sent` RPC，记录会话经渠道发出、平台已接受的一条消息（v0.8.10，9.2） |
| `external.record` | `recordExternalSpineEvent (GIe)` | 外部写入方调用 `spine.record` RPC（5.1） |

后台分区的产出复用 `agent.result`，以 `source.kind = "meta"`、`source.name = "subconscious:<分区名>"` 和 `payload.tick_type = "subconscious"` 区分（confirmed）。drain 路径上的 `agent.result` 由 `emitDrainOutputRecords (wp)` 写出：它为每个投递目标先写一条出站记录，再追加一条 `agent.result`。`drainSessionMailbox (TTe)` 用它写一轮的回复、拒绝执行时的说明（如 `runtime_unavailable`）和 history-control 命令的结果；`handleDrainError (ZA)` 在 drain 失败时用它写错误文字，空闲压缩触发的 drain 失败除外（confirmed）。两个执行事件记录函数的差别在于是否检查 ephemeral：`createDrainExecutionEventRecorder (lxt)` 只在工具调用没有标为 ephemeral 时写 `agent.tool_use`，工具结果一律写 `agent.tool_result`；`appendPartitionToolEvent (eRt)` 只按事件类型分支，后台分区的工具调用和结果全部记录（confirmed）。

扫描器触发的一次 job 运行在事件日志里留下两条 `job.spawn`（confirmed，在v0.8.4 的还原 daemon 上实测，场景 07-job-socket）。第一条由 `scanAndSpawnDueJobs (AZ)` 写，来源为 `cadence`/`job-scanner`，payload 带 `tick`。第二条由会话管理器在启动 job 会话时写，来源为 `job`，payload 只有 `job_id`。`job.create` RPC 写的那一条来源为 `{kind: "job", name: <job id>}`，payload 为 `{job_id, cron}`，不带会话键；这次调用不派生会话。

有三类名字看起来像事件类型，但不进事件日志：总线事件（`spine.event`、`session.wake`、`session.output`、`session.stream`、`session.execution`、`session.stream_end`、`cadence.tick`、`job.spawned`、`job.completed`、`job.failed`、`job.created`、`session.streaming_invalidated`、`shutdown`）只在进程内传递；RPC 方法名（附录 B.2）是控制面的调用入口；`notify`、`self-wake`、`external.notify` 等是 `route.deliver` 的 `payload.source_event_type` 取值，不是独立类型（confirmed）。另有 `body.experience` 只出现在读取方的类型集合里（gap lint 的交互事件集合，见 12.2），daemon 中没有构造这一类型事件的代码，写入它的是 daemon 之外的程序（confirmed 为否定性证据；具体由哪个渠道插件写入，未证实推测）。各落库类型的 `source.kind` 与是否写邮箱指针见附录 B.1。

### 5.3 去重

去重不看内容，只看调用方随请求带来的幂等键。渠道消息的键形式是 `<source.kind>:<dedup.source_id>`，没有 `dedup.source_id` 时 `computeDedupKey (sI)` 返回 `null`，整段去重被跳过（confirmed）。`dedup.source_id` 来自 `channel.ingress` 或 `channel.command` 参数里的 `idempotency_key`（confirmed）。因此同一段文字不带幂等键重复发送永远不会被判重；带键时没有时间窗口，同一个键在这个数据目录上只被接纳一次；键的前缀是来源种类而不是具体渠道实例，同一种类的两个实例若给出相同的幂等键会被判为重复；键里也没有方法名，所以 `channel.command` 与同一来源种类、同一幂等键的 `channel.message` 同样判为重复（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 05-dedup），同种类的另一个实例带同一个键发来的消息得到第一条消息的 `event_id`，它自己的消息不进 WAL，也没有出站记录；带同一个键的 `channel.command` `/status` 同样得到那条消息的 `event_id`，`/status` 没有执行。

去重表是 `var/registry/dedup.jsonl` 一个文件，由 `loadRegistryDedupStore (qv)` 按路径缓存为唯一实例，首次使用时逐行装载进内存 Map；无法解析或缺 `key` 的行被跳过并汇总成一条警告日志，不会让整次装载失败（confirmed）。`spineEventDedupStore (oI)` 没有淘汰分支：新键写入内存 Map 并追加一行，运行期间只增不减；只有读文件出错导致装载失败时，它清空内存 Map，这次摄入以错误结束，下一次访问重新装载（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 05-dedup），同一个键重发 5 次只在 `dedup.jsonl` 留下一行 `{key, ts, event_id}`，WAL 里只有一条事件，所以去重表随不同键的数量增长，不随重发次数增长（confirmed）。长期运行下的增长速度和内存占用没有实测。

新键在查询的同时就被登记，时间早于 WAL 追加。命中重复时，`appendBeforeExecuteGateway (Gpe)` 用去重记录里的事件 id 和时间戳经 `readEventById (To)` 读回原事件，再由 `findOutboxRecordByEventId (Th)` 找以原事件为回复对象的出站记录；它不追加新事件、不写指针，内部返回值带 `deduplicated: true`、`enqueued: false` 和该记录的文字（confirmed）。`channel.ingress` 与 `channel.command` 的 RPC 结果不带去重标志：调用方拿到与第一次相同的 `event_id`，记录的文字放在 `gateway_response` 字段（第 6.2 节），结果的形状与首次请求相同（confirmed，在v0.8.4 的还原 daemon 上实测，场景 05-dedup）。去重判断发生在网关摄入内部，而 `createDaemon (eIt)` 在调用网关摄入之前已经运行 `resolveIngressWorkspace (PCe)` 与 `bindSessionSourceChannel (ECe)`，所以重复请求虽然不写事件，仍会重写目标会话的 `state.json`（confirmed，实测同上）。

`gateway_response` 里的文字不一定是网关回复：网关命令得到网关的回复；已被会话回答的消息得到 agent 的回复，同一轮合并处理的每条消息都登记到这一轮的主出站记录；还没有回答的消息得到空值。void 会话的出站记录不带 `in_reply_to_event_id`，按事件查不到（6.3），所以对 void 会话的重复请求，`gateway_response` 总是空值，即使第一次请求得到过拒绝文字（confirmed，实测同上）。

如果原事件读不到（例如进程在登记去重键之后、追加 WAL 之前退出），这个分支不返回，消息按新消息继续处理，所以"登记了键却没写日志"不会让重发的消息丢失（confirmed）。反过来的窗口见 5.5：事件已经追加、指针没来得及写时，重发的消息会被当作重复消息应答。

同一个去重表还有两个使用方（confirmed）。`spine.record` 带 `dedup_key` 时，`recordExternalSpineEvent (GIe)` 把 `dedup.source_id` 设为 `<conversation>:<dedup_key>`，经 `computeDedupKey (sI)` 得到 `<source>:<conversation>:<dedup_key>` 形式的键，与网关摄入一样在追加之前查询并登记；命中且原事件读得回时返回原事件的 id 与时间戳和 `duplicate: true`，不再追加，所以去重按来源分开，不同来源用同一个 `dedup_key` 互不影响；不带 `dedup_key` 时不去重。这个键与网关摄入的 `<source.kind>:<idempotency_key>` 在同一个键空间里：`source` 等于某个渠道种类、且这个渠道某条消息的幂等键恰为 `<conversation>:<dedup_key>` 时，两者得到同一个键，`spine.record` 返回那条渠道消息的 id 与 `duplicate: true`，什么都不写。保留来源名单不含渠道种类，所以这种碰撞会发生（confirmed，在v0.8.4 的还原 daemon 上实测，场景 05-dedup）。

`session.notify` 带 `idempotency_key` 时，`deliverExternalSessionNotify (WN)` 用 `session.notify:<键的 JSON 字符串>` 作键，但做法不同：它先只读查询，键已登记且原事件读得回时由 `replayIdempotentSessionNotify (jRt)` 按原事件作答，目标会话或消息文字与原请求不同返回 `idempotency_conflict`，原请求曾因"没有读者"被拒收（那次只写了日志，见 4.3）返回 `no_consumer`，否则返回原事件的 id 与 `duplicate: true`；键未登记时照常投递，在 `route.deliver` 追加成功之后才登记键。所以进程在追加与登记之间退出，或两个带同一键的请求同时到达时，两次都会投递（后一点由先查询、后登记的顺序推出，未实测）。实测中重复请求返回 `duplicate: true` 与首次相同的 `route_id`，换一条消息返回 `idempotency_conflict`（confirmed，场景 05-dedup）。

### 5.4 按 id 读取、索引保留期与回退扫描

按 id 读取先查索引、再按偏移读，都失败时只有调用方给出时间上界 `notAfter` 才跨分区扫描（confirmed）。`readEventById (To)` 依次执行四步：

1. 查索引：在内存 Map 里查事件 id；首次访问时整文件流式装载 `by_id.jsonl`，丢弃偏移为负、非整数或长度为零的条目，装载出错按未命中处理并记警告（`lookupEventIdIndexEntry (fq)`）。
2. 按偏移读并核对 id：索引命中时从 `byte_offset` 读 `byte_len` 字节，解析出的事件 id 与要找的一致就返回（`readEventAtIndexedOffset (Itt)`）。
3. 同分区顺序扫描：读出的内容为空或 id 不符时，在索引所记的分区文件里逐行查找（`findEventInPartitionFile (sce)`）。
4. 跨分区倒序扫描：前三步没有结果时，调用方给了 `notAfter` 就取日期不晚于 `notAfter` 所在 UTC 日的全部分区，按日期从新到旧逐个顺序扫描；没有 `notAfter` 直接返回 `null`（`scanPartitionsForEventId (Ttt)`）。

bundle 内按 id 读事件的调用方都会给出 `notAfter`（confirmed）。drain 的调用点写的是"邮箱条目带 `created_at` 时才传 `notAfter`"，而邮箱条目的每个写入点都会写这个字段：邮箱指针在写入时以 `.pending` 文件名记下写入时刻，`mergeInboxIntoMailbox (iI)` 把它转存为条目的 `created_at`，文件名解析失败时取合并时刻。去重重放传入的是去重记录里的事件时间戳。指针写入时刻不早于事件时间戳，所以扫描范围一定覆盖事件所在的分区。扫描之后仍读不到的指针，drain 记一条 `[runner] mailbox event unresolved` 日志并跳过这一条（confirmed）。

by_id 索引有保留期，只在 daemon 启动时裁剪（confirmed）。`main (nIt)` 在取得进程写锁、初始化运行目录之后调用裁剪，并在日志里记下 `kept`、`dropped`、`cutoff` 三个数；裁剪出错时释放写锁并中止启动；两次启动之间索引只增不减。裁剪由 `pruneEventIdIndexByRetention (uce)` 完成：保留 `partition` 不早于"当前 UTC 日期减 N 天"的索引行，无法解析的行一并丢弃，只在有行被丢弃时重写索引文件（confirmed）。N 由 `readSpineIndexRetentionDays (ace)` 从环境变量 `ALADUO_SPINE_INDEX_RETENTION_DAYS` 读取：未设置或为空时取默认值 7，不是正整数时记警告并用 7；变量名与默认值定义在事件日志模块初始化器 `initSpineEventLogModule (ds)` 里（confirmed）。

超出保留期的事件仍然读得到（confirmed）。daemon 不删除任何 WAL 分区文件，事件目录在 bundle 中只有创建、追加和读取操作，所以索引裁掉的事件仍能经第 4 步的回退扫描读到，代价是扫描一个或多个分区文件。`readEventById (To)` 在索引未命中且没有 `notAfter` 时确实返回 `null`，但运行时自己的调用方都给出 `notAfter`，只要分区文件还在，事件就读得到。

另外两个读取入口不按 id 查索引（confirmed）。`spine.tail` RPC 由 `readSpineTail (lEe)` 实现：`limit` 默认 200、限制在 1 到 500 之间；`readPartitionTail (iEe)` 从当日（UTC）分区的末尾按块倒着读，收满即停，返回最新的若干条；给了 `after_id` 时先经内存索引（不触发装载）定位游标行，定位不到就在倒读中遇到该 id 时停止；当日既没找到游标也没收满时，只再读前一日分区一次，找到游标才拼接结果。因此不带 `after_id` 的调用只看当日分区，UTC 零点刚过时返回的事件很少；游标之后的事件多于 `limit` 条时返回的是最新的那一批并置 `has_more`。它在只读 TCP 端口放行的方法集合里，返回的是未经脱敏的原始事件（第 6.1 节）。

v0.8.9 新增第三个按时间读取的入口 `spine.activity`，给 dashboard 的活动泳道用（confirmed）。`readSpineActivityWindow (cEe)` 按一张两项的表把窗口 `15m` 或 `1h` 换算成毫秒、再从当前时间减出起点（`let r = n.getTime() - Jgt[t]`（`readSpineActivityWindow`）；表是没有真名的模块级常量，两项分别是 15 分钟与 1 小时的毫秒数），先读当天的分区文件、窗口跨过 UTC 零点时再读前一天的，每个文件都用 `iteratePartitionLinesBackward` 从末尾向前读，读到早于起点的事件即停；每个事件只留时间、会话键、类型、是否为出错的工具结果，后台分区的事件另留分区名（取自 `payload.partition`，没有时取 `source.name` 的 `subconscious:` 之后的部分），正文一概不返回（`e.type === "agent.tool_result" && e.payload?.is_error === !0`、`"meta:subconscious:"`，均在 `readSpineActivityWindow` 调用的一个没有真名的函数里，静态阅读）。它在只读 TCP 端口放行（6.1）。

`duoduo spine cat` 与 `duoduo spine show` 是 CLI 命令，在 CLI 进程内按本机路径直接读取事件目录下的分区文件，不经过 daemon（未证实推测：静态阅读 CLI 代码所得，读取分区的函数没有真名）。daemon 另有 `spine.cat` RPC，由 `runSpineCatRpc (JIe)` 在 daemon 进程内执行同一套读取与渲染代码，输出文本放在返回值的 `text` 字段，参数校验失败时返回 JSON-RPC `-32602`（confirmed）。`show` 指定的事件不存在、或被 `redact: "external"` 丢弃时，它返回的不是 `-32602`，而是 `-32603 Internal error`，`data` 为 "Event <id> not found in <date>."（confirmed，在v0.8.4 的还原 daemon 上实测，场景 09-spine-redaction）。参数 `redact: "external"` 供 duoduo 之外的读取方使用：这时先由 `listVoidChannelSessions (jpe)` 列出所有渠道 runtime 为 void 的渠道会话，再对每条事件做脱敏（`redact: a => ekt(a, s)`（`runSpineCatRpc`））（confirmed）。各类事件的保留与删减规则，以及它们在本版本还原 daemon 上的实测结果，见 6.1。v0.8.10 给 `spine.cat` 加了两个布尔参数 `tool_input` 与 `tool_gist`（cli 对应 `--tool-input`、`--tool-gist`），在 JSON 输出的工具行上分别加上输入摘要和文本输出在工具名后打印的那个参数；两者都只能与 `json: true` 一起用，否则以 -32602 拒绝（`'"tool_input" adds a field to JSON rows: send it with "json": true'`（`describeSpineCatProblem`），confirmed）。同一版本把一天的分区改为按流读取，只保留输出要打印的行，不再把整个文件读进内存（按上游 CHANGELOG；新的读取函数用 `createReadStream` 分段读取，没有真名，静态阅读）。

### 5.5 重启恢复：邮箱指针、消费进度文件与未覆盖的窗口

重启后接着处理什么由会话目录和邮箱指针决定，不从事件日志重建；消费进度文件只写不读；进程在"追加事件"与"写邮箱指针"之间退出时没有补救（confirmed）。下面依次说明这三点，最后列出事件日志之外、同样不能从日志重建的数据。

重启后接着处理的依据是邮箱指针（confirmed）。会话管理器启动时调用 `rehydrateSessionState (fce)`：它遍历 `var/sessions/` 下的会话目录，只收集收件箱里仍有 `.pending` 文件、或邮箱里仍有待处理条目的会话；会话键优先取 `state.json` 的 `session_key`，缺失时把 `var/registry/sessions/` 下的文件名解码后用 `hashSessionKey (Vs)` 求哈希、与目录名比对找回，并写回 `state.json`。随后会话管理器逐个唤醒这些会话（抢占方式为 `never`），跳过正在归档的会话和工作目录不存在的会话。

重新 drain 时不会为已经回复过的事件再跑一轮（confirmed）。邮箱条目在一轮输出写完之后才标记完成；再次 drain 时，某条目的事件若已经有出站记录（`findOutboxRecordByEventId (Th)` 能查到），就直接计为已处理。合并处理的一轮只有一条主出站记录，但同一轮的其他事件也登记到这条记录上，所以整批都不会重跑。于是"回复已写出、标记完成之前退出"不会产生重复回复；"回复写出之前退出"会让这一轮在重启后重新执行（第 7 节）。

消费进度文件只写不读（confirmed）。`advanceConsumerWatermark (ll)` 经 by_id 反查事件的分区与偏移，把 `{updated_at, partition, byte_offset, last_event_id}` 写到 `run/queue_offsets/<消费者>.json`；消费者只有三个：`gateway` 在网关摄入每条事件后、路由之前推进；`jobs` 在每次心跳追加 `system.cadence_tick` 后推进（名字是 jobs，挂的却是心跳事件）；`meta_session` 在后台分区的跳过、完成、非成功结算和出错事件后推进。daemon、CLI 与其余 bundle 中都没有读取这些文件的代码，重启恢复不依赖它们，它们只能用来人工观察。`var/registry/status.json` 由 `updateStatus (cl)` 合并更新：网关摄入写 `health.gateway = "ok"` 与当日分区路径，心跳写 `cadence.last_tick`；网关命令 `/status` 与 `system.status` RPC 读取它（confirmed）。

未覆盖的窗口在追加与写指针之间（confirmed，静态分析）。5.1 的三个入口都是先追加、后写指针，进程在两者之间退出时，事件留在日志里但没有指针，运行时没有任何把"缺指针的事件"补入邮箱的步骤。三个入口的后果不同：网关摄入的消息已经登记了去重键，渠道带同一幂等键重发时会被当作重复消息应答（5.3），这条消息不会被处理；会话间投递的 `route.deliver` 不会到达目标会话；到期 job 扫描器在追加之前已经写下认领时间，重启后这次运行被视为已调度，周期调度的 job 等到下一个到期时刻，一次性调度只在上次结果为 unknown 或 failure 时按第 10.2 节的重试规则重新派生。这个窗口的长度是几次本地文件写入。

事件日志按时间保存每条事件的正文，但不是运行时的全部数据（confirmed）：工具结果只记录适配器给出的 `summary` 字段，Codex 对命令执行只记退出码；回复的附件与每轮统计 `turn_meta` 写在出站记录里（6.3）；完整的原始请求体在 `var/ingress`；每次 drain 的用量与成本在 `var/usage`（字段见第 7 节的关键数据结构）；对话历史由引擎自己保存，daemon 只保存会话 id 并在下一次调用时续接（第 7.3 节）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 分区按事件时间的 UTC 日期命名 | `e.toISOString().slice(0,10)`（`formatEventPartitionName`）；`let n = await Ett(e, t)`（`atomicAppendEvent`） | confirmed |
| 事件对象补 id 与 ISO 时间戳；id 是 `evt_` 前缀加随机 UUID | `id: ktt()`（`createSpineEvent`）；`ts: t.toISOString()`（`createSpineEvent`）；`evt_${wtt.randomUUID()}`（`generateSpineEventId`） | confirmed |
| 单条追加恒定两次写：WAL 行后接索引行，无事务 | `return await Rtt(e, {`（`atomicAppendEvent`）；`"by_id.jsonl"`（`resolveEventIdIndexPath`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction）：13 条事件对应 13 行 WAL 与 13 行索引，偏移逐条切出同 id 的行 |
| 偏移取写前文件长度，长度取实际写入字节数 | `(await s.stat()).size`（`appendEventToPartition`）；`(await s.write(o)).bytesWritten`（`appendEventToPartition`） | confirmed |
| 同一分区的追加按 promise 链串行 | `(ice.get(e) ?? Promise.resolve()).then(t, t)`（`enqueuePartitionAppend`） | confirmed |
| 内存索引只在已装载时同步更新 | `i.map.set(t.event_id, t)`（`appendEventIdIndexEntry`） | confirmed |
| 只有 by_id 一个索引 | `"by_id.jsonl"`（`resolveEventIdIndexPath`） | confirmed；bundle 中 `by_session` 零命中 |
| 网关摄入：先快照、再追加、再推进进度与 status、最后写指针 | `r.payload && (r.payload.raw_path = s)`（`appendBeforeExecuteGateway`）；`await ll(e, "gateway", r.id, new Date(r.ts))`（`appendBeforeExecuteGateway`）；`a = await hc(e, t.sessionKey, f)`（`appendBeforeExecuteGateway`） | confirmed |
| 会话间投递先追加再写指针，归档目标在追加前拒绝，三种收尾 | `error: "session_archived"`（`deliverRouteEventToSession`）；`"[route] wal-only route event (no mailbox, no wake)"`（`deliverRouteEventToSession`）；`"[route] enqueued without wake (waits for the owner's next turn)"`（`deliverRouteEventToSession`）；`"never" : "allow"`（`deliverRouteEventToSession`） | confirmed |
| 网关摄入与会话间投递的目标是 void 会话时改写出站记录、不写指针、不唤醒 | `return r.ok && r.runtime === "void"`（`isVoidRuntimeSession`）；`"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`）；`"[route] delivered to void session outbox (no mailbox, no wake)"`（`deliverRouteEventToSession`）；`await Ha(e, r), t?.emit("session.output", {`（`writeVoidSessionOutboxRecord`） | confirmed |
| `spine.record` 只追加 `external.record`、不写指针；拒绝内部来源与会话键前缀；会话键为 `<source>:<conversation>` | `O.method === "spine.record" ? P.result = await GIe(g, O.params)`（`createDaemon`）；`i = tkt(r.source)`（`recordExternalSpineEvent`）；`kind: r.source`（`recordExternalSpineEvent`）；`duplicate: !1`（`recordExternalSpineEvent`）；`reason: "reserved_source"`（`checkReservedRecordSource`）；`it begins duoduo's session keys`（`checkReservedRecordSource`） | confirmed（否定性证据：`recordExternalSpineEvent` 体内没有写指针、快照、消费进度、`status.json` 或总线事件的调用；类型常量 "external.record" 在一个尚无真名的模块初始化器里赋值） |
| 扫描器先认领、再追加 job.spawn、再写带 job id 的指针、最后派生 job 会话 | `last_scheduled_at: o.toISOString()`（`scanAndSpawnDueJobs`）；`name: "job-scanner"`（`scanAndSpawnDueJobs`）；`@evt(${f.id}) job:${u.id}`（`scanAndSpawnDueJobs`）；`await hc(e, c, p), t.spawnJobSession(u.id, c)`（`scanAndSpawnDueJobs`） | confirmed |
| 会话管理器与 job.create 写的 job.spawn 只追加、不写指针 | `"[session-manager] error recording job spawn"`（`createSessionManager`）；`O.method === "job.create"`（`createDaemon`） | confirmed；这两处在 `createSpineEvent` 之后只调用追加函数，bundle 中写邮箱指针的调用点只有三个入口和插话回退时的重新入队 |
| 15 种落库类型：渠道三种 | `eventType: "channel.message"`（`ingestChannelMessage`）；`eventType: "channel.command"`（`ingestChannelCommand`）；`type: "channel.attached"`（`createSessionManager`） | confirmed |
| 15 种落库类型：投递、心跳、配置、渠道发出 | `type: "route.deliver"`（`deliverRouteEventToSession`）；`type: "channel.sent",`（`createDaemon`）；`type: "system.cadence_tick"`（`runCadenceTick`）；`type: "config.changed"`（`appendConfigChangedEvent`） | confirmed |
| 15 种落库类型：job 三种 | `type: "job.spawn"`（`scanAndSpawnDueJobs`）；`type: "job.spawn"`（`createSessionManager`）；`type: "job.spawn"`（`createDaemon`）；`type: "job.complete"`（`createJobSessionFinalizer`）；`type: "job.fail"`（`createJobSessionFinalizer`） | confirmed |
| 15 种落库类型：agent.result 与 agent.error | `type: "agent.result"`（`replyToGatewayCommandEvent`）；`type: "agent.result"`（`createMetaSession`）；`type: "agent.error"`（`handleDrainError`）；`type: "agent.error"`（`drainSessionMailbox`） | confirmed |
| 15 种落库类型：agent.tool_use 与 agent.tool_result | `type: "agent.tool_use"`（`createDrainExecutionEventRecorder`）；`type: "agent.tool_result"`（`createDrainExecutionEventRecorder`）；`type: "agent.tool_use"`（`appendPartitionToolEvent`）；`type: "agent.tool_result"`（`appendPartitionToolEvent`） | confirmed |
| drain 路径只记录非 ephemeral 的工具调用，后台分区不检查 ephemeral；两个记录函数分别由 drain 与分区会话挂接 | `o.type === "tool_use" && !o.ephemeral`（`createDrainExecutionEventRecorder`）；`if (r.type === "tool_use") {`（`appendPartitionToolEvent`）；`lxt(e, t, re.event.session_key ?? t, n.onExecutionEvent, re.event.id)`（`drainSessionMailbox`）；`ke.push(eRt(t, s, A.name, xo)`（`createMetaSession`） | confirmed |
| drain 路径的 agent.result：每个投递目标先写出站记录再追加 agent.result；一轮回复、拒绝说明与失败文字都经它写出，空闲压缩的失败除外 | `type: "agent.result"`（`emitDrainOutputRecords`）；`in_reply_to_event_id: n.event.id`（`emitDrainOutputRecords`）；`await ou(e, f), r.push(f)`（`emitDrainOutputRecords`）；`"outbox_emit_ms", async () => wp(e, t, {`（`drainSessionMailbox`）；`stage: "runtime_unavailable"`（`drainSessionMailbox`）；`"[runner] failed to emit drain-error outbox record"`（`handleDrainError`）；`"[runner] idle-compact drain error — spine only, no channel record"`（`handleDrainError`） | confirmed |
| 后台分区产出复用 agent.result | `tick_type: "subconscious"`（`createMetaSession`） | confirmed |
| 渠道消息的去重键形式，无键不去重 | `let t = e.dedup?.source_id`（`computeDedupKey`）；`e.source?.kind??"unknown"`（`computeDedupKey`）；`dedupSourceId: T.idempotency_key`（`createDaemon`） | confirmed |
| `spine.record` 带 `dedup_key` 时在追加前查询并登记，重复时返回原事件 | `let u = await (await qv(e)).checkAndRecordDetailed({`（`recordExternalSpineEvent`）；`duplicate: !0`（`recordExternalSpineEvent`）；`notAfter: u.existing.ts`（`recordExternalSpineEvent`） | confirmed |
| `session.notify` 的幂等键共用去重表，先查询、投递成功后才登记；重放时按目标与文字判冲突，原请求被拒收时重放拒收 | `session.notify:${JSON.stringify(u)}`（`deliverExternalSessionNotify`）；`let v = c.get(l)`（`deliverExternalSessionNotify`）；`await d(b.eventId, b.eventTs)`（`deliverExternalSessionNotify`）；`reason: "idempotency_conflict"`（`replayIdempotentSessionNotify`）；`typeof r.notify_refused_reason == "string" ? {`（`replayIdempotentSessionNotify`） | confirmed（并发请求重复投递是由先查询、后登记的顺序推出的结论，未实测） |
| 去重表单文件、逐行容错装载、无淘汰；装载失败时清空 Map 待重装 | `"dedup.jsonl"`（`loadRegistryDedupStore`）；`skipped ${t} unreadable line(s)`（`spineEventDedupStore`）；`this.entries.set(t.key, t)`（`spineEventDedupStore`）；`await Bu(this.cache, () => this.load(), () => this.entries.clear())`（`spineEventDedupStore`） | confirmed |
| 命中重复即读回原事件及其出站记录的文字、不追加不入队，去重标志只在内部返回值里；原事件读不到时按新消息处理 | `notAfter: f.existing.ts`（`appendBeforeExecuteGateway`）；`gatewayResponse: m?.payload.text`（`appendBeforeExecuteGateway`）；`deduplicated: !0`（`appendBeforeExecuteGateway`）；`gateway_response: L.gatewayResponse`（`createDaemon`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 05-dedup）：重发 5 次得到同一个 `event_id`，RPC 结果没有去重标志，去重表一行、WAL 一条 |
| void 会话的出站记录不进 by_event 索引，对它的重复请求重放为空 | `t.in_reply_to_event_id && await`（`persistOutboxRecord`）；`data: n.data`（`writeVoidSessionOutboxRecord`） | confirmed；实测同上：第一次带拒绝文字，第二次只有 `event_id` |
| 去重键不含方法名与渠道实例，spine.record 的键与网关键共用一个键空间 | `e.source?.kind??"unknown"`（`computeDedupKey`）；`source_id:`（`recordExternalSpineEvent`） | confirmed；实测同上：同种类另一实例与同键 `channel.command` 都得到第一条消息的 `event_id`，`source` 为渠道种类的 `spine.record` 得到那条渠道消息的 id |
| 出站记录按"回复对象事件"建索引；网关回复与 drain 回复都登记，合并批次的其他事件也登记到主记录 | `in_reply_to_event_id: t.id`（`replyToGatewayCommandEvent`）；`for (let Jn of Ce.slice(0, -1)) Jn.item.eventId && await L2(e, Jn.item.eventId, vn.primaryRecord)`（`drainSessionMailbox`）；`let r = (await Cot(e)).get(t)`（`findOutboxRecordByEventId`） | confirmed |
| 重放文字经 gateway_response 返回给渠道 | `gateway_response: L.gatewayResponse`（`createDaemon`） | confirmed |
| 按 id 读：索引 → 偏移读 → 同分区扫描 → 有 notAfter 才跨分区扫描 | `return n ? Ttt(e, t, n) : null`（`readEventById`）；`await i.read(o, 0, t.byte_len, t.byte_offset)`（`readEventAtIndexedOffset`）；`return sce(r, n)`（`readEventAtIndexedOffset`） | confirmed |
| 回退扫描取不晚于 notAfter 日期的分区、从新到旧 | `a <= i).sort().reverse()`（`scanPartitionsForEventId`） | confirmed |
| 装载索引时丢弃非法条目；装载失败按未命中处理 | `Ptt(o) && t.map.set(o.event_id, o)`（`loadEventIdIndex`）；`e.byte_offset >= 0`（`isUsableEventIndexEntry`）；`as an index miss`（`lookupEventIdIndexEntry`） | confirmed |
| 邮箱读取以指针写入时刻作 notAfter；仍读不到则跳过 | `created_at: Utt(s) ?? new Date().toISOString()`（`mergeInboxIntoMailbox`）；`createdAt: a.created_at ?? void 0`（`listMailboxPendingItems`）；`notAfter: _e.createdAt`（`drainSessionMailbox`）；`mailbox event unresolved`（`drainSessionMailbox`） | confirmed |
| 索引只在启动时裁剪，在写锁之后，出错时释放写锁并中止启动 | `let ee = await uce(d, {`（`main`）；`spine by-id index retention`（`main`）；`Runtime lock already held by pid=`（`main`） | confirmed；"出错时释放写锁并中止启动"是对 `main` 中包住裁剪调用的 try/catch 的静态阅读 |
| 裁剪规则：按分区日期保留，丢弃无法解析的行，无丢弃时不重写；默认 7 天，由 ALADUO_SPINE_INDEX_RETENTION_DAYS 改，非正整数时警告并用默认值 | `n.getUTCDate() - t.retentionDays`（`pruneEventIdIndexByRetention`）；`typeof d == "string" && d >= i ? s.push(c) : a += 1`（`pruneEventIdIndexByRetention`）；`retentionDays: ace()`（`main`）；`is not a positive integer; using`（`readSpineIndexRetentionDays`）；`lq = 7, oce = "ALADUO_SPINE_INDEX_RETENTION_DAYS"`（`initSpineEventLogModule`） | confirmed；"无丢弃时不重写"是对该函数体的静态阅读：丢弃计数为 0 的分支在写文件之前返回 |
| daemon 不删除 WAL 分区文件 | `o = await XR.readdir(e.eventsDir)`（`scanPartitionsForEventId`） | confirmed；静态阅读 bundle 中 `eventsDir` 的全部使用点，只有创建目录、追加与读取 |
| spine.tail 只读当日分区倒序、带游标时至多再读前一日 | `Math.min(Math.max(t?.limit ?? 200, 1), 500)`（`readSpineTail`）；`s.setUTCDate(s.getUTCDate() - 1)`（`readSpineTail`）；`for await (let p of uEe(o, u ?? 0, s, a))`（`readPartitionTail`）；`load: !1`（`resolveTailCursorEndOffset`） | confirmed |
| spine CLI 在本机直接读分区文件 | `await pCe(xi({}), fCe(e), new Date, n)`（`cli:runSpineCommand`）；`if (t.sub === "cat") {`（`cli:executeSpine`） | 未证实推测：`cli:executeSpine` 只按子命令分派，真正读取分区文件的函数没有真名 |
| daemon 的 `spine.cat` RPC 在 daemon 进程内执行同一套代码，参数错误返回 `-32602`；`redact: "external"` 先列出 void 渠道会话再逐条脱敏 | `O.method === "spine.cat" ? P.result = await JIe(g, O.params)`（`createDaemon`）；`overRpc: !0`（`runSpineCatRpc`）；`s = r.redact === "external" ? await jpe(e) : null`（`runSpineCatRpc`）；`redact: a => ekt(a, s)`（`runSpineCatRpc`）；`T instanceof rd \|\| T instanceof bp ? P.error = {`（`createDaemon`）；`if (!s \|\| At(i) !== "channel") continue;`（`listVoidChannelSessions`） | confirmed；脱敏规则与实测见 6.1 |
| 事件日志之外的数据：工具结果摘要、附件与 turn_meta、原始请求体、用量、对话历史 | `summary: oA(ae)`（`createAgentSdkAdapter`）；`toolName: "Bash", isError: e.exitCode !== 0`（`mapItemCompletedToExecEvent`）；`turnMeta: h()`（`drainSessionMailbox`）；`s = t.rawPayload ?? {`（`writeIngressSnapshot`）；`J2.join(e.usageDir`（`drainRecordPath`）；`t.sessionId && (r.resume = t.sessionId)`（`createAgentSdkAdapter`）；`"thread/resume"`（`createCodexAppServerAdapter`） | confirmed |
| 三个消费进度文件只写不读 | `last_event_id: n`（`advanceConsumerWatermark`）；`e.runQueueOffsetsDir`（`resolveConsumerOffsetPath`）；`await ll(e, "jobs", n.id, new Date(n.ts))`（`runCadenceTick`）；`await ll(t, "meta_session", Be.id, new Date(Be.ts))`（`createMetaSession`） | confirmed；全部 bundle 中无读取 `queue_offsets` 的代码 |
| status.json 由摄入与心跳合并更新，由 `/status` 读取 | `gateway: "ok"`（`appendBeforeExecuteGateway`）；`last_tick: n.ts`（`runCadenceTick`）；`"ALADUO Status"`（`executeGatewayCommand`） | confirmed |
| 重启后只唤醒仍有待处理指针的会话，并自愈缺失的会话键 | `!await jtt(i)`（`rehydrateSessionState`）；`d.session_key = l`（`rehydrateSessionState`）；`let w = await fce(t)`（`createSessionManager`）；`"[session-manager] skip hydrating session being archived"`（`createSessionManager`）；`"[session-manager] skip hydrating session with unavailable workspace"`（`createSessionManager`） | confirmed |
| 已有出站记录的事件在重新 drain 时不会再次执行 | `"outbox_lookup_ms", async () => Th(e, re)`（`drainSessionMailbox`） | confirmed |
| 追加与写指针之间退出的事件不会被补入邮箱；扫描器的认领早于追加；一次性调度的重试条件 | `a = await hc(e, t.sessionKey, f)`（`appendBeforeExecuteGateway`）；`"[route] mailbox enqueued"`（`deliverRouteEventToSession`）；`"[cadence] skip due job: claim state write failed, retrying next scan"`（`scanAndSpawnDueJobs`）；`(t.last_result === "unknown" || t.last_result === "failure") ? null : n`（`resolveJobScheduleAnchor`） | confirmed；静态分析，bundle 中没有按 WAL 补写邮箱指针的代码 |

## 6 网关与控制面

daemon 的控制面是 JSON-RPC 2.0，三个监听器共用一套路由。本机 TCP 端口只放行只读方法，unix socket 拥有全部权限，远程监听只有在 `ALADUO_DAEMON_HOST`、`ALADUO_DAEMON_TOKEN`、`ALADUO_REMOTE_PORT` 三项齐全时才打开。入站消息先写入事件日志，再按命令类型决定是否进入会话邮箱：其中只有 `/compact` 属于 history-control，`/loop` 是网关展开的注入提示，发给不运行模型的 void 会话的消息不进邮箱，改写成出站记录。出站记录由渠道经 `channel.pull` 拉取，或经 WebSocket 订阅推送。重启原因由 CLI 在重启前写进一个文件，由下一个 daemon 启动时认领；这个文件本身不经过事件日志。下面四个小节依次讲监听器、入站、出站和重启原因文件。

### 6.1 三个监听器共用一套路由

三个监听器挂的是同一份路由和同一个分发函数，区别只在三个参数：是否检查 Host 头、是否只读、是否要求口令（confirmed）。`createDaemon (eIt)` 创建本机 TCP 与 unix socket 两个 fastify 实例，远程实例按需创建；每个实例都注册 `/healthz`、`/dashboard`、`/readyz`、`/rpc` 和 `/ws`，`/rpc` 与 `/ws` 调用同一个按方法名逐个比较的分发函数，它识别 43 个方法（附录 B.2；v0.8.9 新增 `spine.activity` 与三个 `dashboard.share*` 方法，v0.8.10 新增 `dashboard.share_public` 与 `channel.sent`，v0.9.0 新增 pi worker 回调 `attachment.queue`），其余方法返回 `-32601 Method not found`（confirmed）。v0.9.0 起 unix socket 实例另有一个不经分发函数的 `POST /mcp` 路由，供 Grok 与 agy 引擎调用自操作工具（本节末的 MCP 端点一段）。因此审计权限只需要看三件事：方法在分发链里做什么，请求从哪个监听器进来，以及 `/mcp` 上的口令属于哪个会话。

| 监听器 | 地址 | 访问控制 | `/rpc` | `/ws` |
|---|---|---|---|---|
| 本机 TCP | 固定绑定 `127.0.0.1`，端口取 `ALADUO_PORT`、其次 `PORT`，默认 20233 | 除 `/healthz`、`/readyz`、`/dashboard` 三个路由外，每个请求（包括 `/rpc`、`/ws` 和没有注册的路径）的 Host 头（以及出现时的 Origin 头）必须是 `127.0.0.1`、`localhost` 或 `::1`，否则 403 | 只放行一个只读方法集合，其余方法以 HTTP 200 返回 `-32601`，消息为 "Method not available on read-only endpoint"；集合里是 `system.status`、`usage.get`、`job.list`、`spine.tail`、`spine.activity`、`system.runtime.info`、`system.config` 七个方法（前六个在v0.8.4 的还原 daemon 上实测，`spine.activity` 是 v0.8.9 加进这个集合的，静态阅读）；放行检查在分发与参数检查之前，所以未知方法名和带合法参数的写方法得到的也是这条消息 | 返回 426 `upgrade_required`，响应体给出 socket 路径 |
| unix socket | 默认 `<runDir>/daemon.sock`，可由 `ALADUO_DAEMON_SOCKET` 覆盖（须为绝对路径，且不超过 unix socket 的 104 字节上限） | 启动时要求 socket 所在目录属于当前用户且权限为 0700，监听后把 socket 文件改为 0600；访问控制就是文件系统权限；只有这个实例另挂 `POST /mcp`，它按每个会话的口令另行校验 | 全部方法 | 可用 |
| 远程 | `ALADUO_DAEMON_HOST`:`ALADUO_REMOTE_PORT` | 对每个请求（包括 `/healthz`、`/readyz`、`/dashboard` 和没有注册的路径）校验 `Authorization: Bearer <token>`：两边各算 SHA-256 后用 `timingSafeEqual` 比较，缺失或不符时 401 | 全部方法 | 可用 |

请求体上限按监听器不同（confirmed）。v0.8.7 起 unix socket 与远程两个全量实例创建时都带 `bodyLimit`，取值是 `wsDefaultMaxPayload (QRt)` 临时建一个 `noServer` 的 WebSocket 服务端、读出它的 `maxPayload` 默认值（`t = e.options.maxPayload;`（`wsDefaultMaxPayload`）），也就是 `/ws` 单条消息的上限，所以能经 `/ws` 发出的上传经 `/rpc` 同样能发出；随包的 `ws` 库这个默认值是 104857600 字节（100 MiB，读随包 `ws` 库的默认选项，静态阅读）；本机只读 TCP 实例创建时只传 `logger: !1`，沿用 fastify 自己的默认上限（`bodyLimit: n`（`createDaemon`））。

远程监听的开启条件由 `resolveRemoteListenerConfig (XRt)` 决定：三项环境变量都设置时才开启，主机是否为回环地址不影响这一点；主机设为非回环地址却没给口令时 daemon 拒绝启动；非回环主机给了口令却没给端口时同样拒绝启动；端口必须是 1 到 65535 的整数且不能与只读端口相同（confirmed）。

远程口令检查与本机 Host 头检查都是 fastify 的 `onRequest` hook，覆盖范围不同（confirmed）。口令 hook 没有路径条件，远程监听上的每个请求都要带口令，`/healthz`、`/dashboard`、`/readyz` 也不例外，所以浏览器无法直接经远程监听打开 dashboard。Host 与 Origin hook 只挂在本机 TCP 实例上，按请求匹配到的路由模板（`routeOptions.url`）跳过 `/healthz`、`/readyz`、`/dashboard` 三个路由，其余请求都检查；没有匹配到任何路由的请求，路由模板为空，也不跳过检查。

unix socket 的访问控制只有文件系统权限（confirmed）。运行目录 `run/` 由 `initializeRuntime (pkt)` 设为 0700，默认 socket 路径因此满足目录检查（confirmed）。daemon 不区分 socket 上的调用者：同一用户的任何进程都能调用全部方法，daemon 的日志也不记录调用者（在v0.8.4 的还原 daemon 上实测，场景 07-job-socket）。

口令由 `duoduo daemon token new` 生成，daemon 缺口令时的报错文字也指向这个命令（confirmed）。这个命令生成 32 字节随机数的十六进制串，把 `ALADUO_DAEMON_TOKEN=<口令>` 写进 `~/.config/duoduo/.env`；已有口令时它拒绝轮换，除非加 `--force`，因为已连接的远程网关仍持有旧口令（confirmed）。`createDaemonToken (see)` 在已有口令且没有 `--force` 时抛出 `"a daemon token already exists; rotating it will break every connected remote gateway (they keep presenting the old token). Re-run with --force to rotate."`（`cli:createDaemonToken`）；口令是 `randomBytes(32).toString("hex")`（`cli:generateDaemonTokenHex`）；`writeDaemonTokenToEnvFile (k3)` 先去掉文件里键名相同的行，再把新的一行追加到 `".config", "duoduo", ".env"`（`cli:resolveHostEnvFilePath`）这个文件，键名是 `kI = "ALADUO_DAEMON_TOKEN"`（`cli:initCliHostEnvKeysModule`）。daemon 启动时一般只把 `.env` 中进程环境尚未设置的键装进环境（`for (let [o, s] of Object.entries(r))(e[o] === void 0 || e[o] === "") && (e[o] = s, i++)`（`loadHostDotEnv`）），口令是唯一的例外：v0.8.10 起 `main (nIt)` 改调 `loadDaemonHostDotEnv (nbt)`，它先做同样的补装，再重读 `.env`，文件里有非空的 `ALADUO_DAEMON_TOKEN` 时用它覆盖进程环境里的值（`loadDaemonHostDotEnv (nbt)` 整个函数只有这两步，键名取 `DAEMON_TOKEN_ENV_KEY (ky)`），随后 `createDaemon` 从进程环境读取口令（confirmed）。所以轮换后的口令在 daemon 下一次启动时生效，即使 launchd 条目里还留着旧口令的副本；同一版本的 cli 生成 launchd 环境时也不再写入这个键（cli 里收集 launchd 环境变量的函数比较的是 `kI = "ALADUO_DAEMON_TOKEN"`（`cli:initCliHostEnvKeysModule`）这个键名，该函数没有真名，静态阅读）。按上游 CHANGELOG，一台曾运行 `duoduo daemon token new` 的主机在升级后的那次重启里可能拒绝仍持有旧口令的远程客户端。

三个端点不经过分发函数，所有监听器都注册：`/healthz` 固定返回 `{status: "ok"}`；`/readyz` 调用 `probeEventsAppendable (Kpe)` 以追加模式打开当日事件分区再关闭，失败时返回 503 `not_ready`，所以它检查的是事件日志能否写入，而不是进程是否存活；`/dashboard` 返回 bootstrap 目录下的 `dashboard.html`（confirmed）。`dashboard` 只是 HTTP 路由，不是 RPC 方法：以它为方法名调用 `/rpc`，在 unix socket 上得到 `-32601 Method not found`，在本机 TCP 上得到只读拒绝（在v0.8.4 的还原 daemon 上实测，场景 02-rpc-catalog）。

请求格式错误与方法错误的返回形式因传输而不同：`/rpc` 的请求体不满足 `isJsonRpcRequest (UR)`（`jsonrpc` 为 `"2.0"` 且 `method` 为字符串）时返回 HTTP 400；WebSocket 上解析失败返回 `-32700`，格式不对返回 `-32600`；参数校验失败 `-32602`，`memory.read`、`spine.cat`、`spine.record` 自己抛出的参数与路径错误同样映射为 `-32602` 并带原消息；各方法的参数校验函数（`isSessionWakeParams (RU)`、`isJobCreateParams (WU)` 等）与三个外部方法的错误描述函数（`describeSpineCatProblem (NU)` 等，经 `renderParamsProblem (rh)` 拼成错误文字）来自上游公开源码的 `@openduo/protocol` 包，daemon 把它们内联进 bundle，这些名字按该包源码确认（附录 A）；`InvalidRuntimeError`（runtime 值不合法，见第 3 节）映射为 `-32603` 并带原消息；其余未分类异常为 `-32603 Internal error`，异常文字放在 `data` 里（confirmed）。

`system.shutdown` 先返回响应，再让进程向自己发送 SIGTERM；它不在只读放行集合里，只能经 unix socket 或远程监听调用（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog），socket 上的 `system.shutdown` 返回 `{ok: true}` 之后进程退出：`main (nIt)` 的停机流程交给 v0.8.10 拆出的 `shutdownDaemon (tIt)`，它先结束全部 dashboard 分享，再依次停掉 job 调度器、空闲压缩扫描器、心跳定时器、后台分区、会话管理器、出站投递与 `createDaemon (eIt)` 的监听器（`e.daemon.endShares(), await e.jobScheduler.stop()`（`shutdownDaemon`））；进程写锁由 `createDaemon (eIt)` 的停止函数在关闭监听器、删除 socket 文件之后用 `releaseRuntimeWriterLock (AO)` 释放（`await Ps.unlink(Y).catch(() => {}), A && (clearInterval(A), A = null), U && (await AO(g), U = !1)`（`createDaemon`））。

分发函数还识别 pi 引擎的回调。pi worker 经 `ALADUO_WORKER_RPC_URL` 拿到 socket 路径、经 `ALADUO_WORKER_RPC_TOKEN` 拿到按会话签发的口令；参数里带 `worker_token` 的调用先核对口令（无效时返回 `-32001`），再只放行 `notify.send`、`job.manage`、`session.manage`、`wake.set`、`attachment.queue` 五个方法（其余返回 `-32601`；放行集合在 `initWorkerToolContextModule (pS)` 里，`"wake.set", "attachment.queue"`（`initWorkerToolContextModule`））；这五个方法反过来也要求带有效的 `worker_token`（缺失时返回 `-32001`），并以口令绑定的会话身份执行（confirmed；五个方法对应的自操作工具见第 4.1 节）。`attachment.queue` 是 v0.9.0 新增的：pi 上的 QueueOutboundAttachment 改为经它在 daemon 里同步执行附件工具体 `runQueueOutboundAttachmentTool (vke)`，把结果文字作为 `{output}` 返回（`} else if (A.method === "attachment.queue") {`（`createDaemon`），confirmed）。实测中不带口令经 unix socket 调用前四个方法，都返回 `-32001`，消息为 "<方法名> requires a pi worker token"，不进入工具体（在v0.8.4 的还原 daemon 上实测，场景 02-rpc-catalog）；`attachment.queue` 走同一个检查分支（静态阅读）。分发链里没有 `document.get` 方法，任何监听器上调用它都返回 `-32601`（confirmed）。

分发链末尾有三个给 duoduo 之外的程序用的方法，都不在只读放行集合里，只能经 unix socket 或远程监听调用（confirmed）。`memory.read` 由 `readMemoryFileForRpc (W0e)` 处理：参数 `path` 是相对 memory 目录的路径，先按字面路径、再按两边 `realpath` 之后的路径检查它仍在 memory 目录内，所以符号链接不能把读取引到目录之外；越界、文件不存在或目标是目录时以 `-32602` 拒绝，否则返回 `{path, text}`。在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog），字面路径在 memory 目录内、实际指向 `/etc/hostname` 的符号链接与 `../config` 一样以 "is outside duoduo's memory" 拒绝，说明 realpath 检查生效；目录一例没有测。

`spine.cat` 由 `runSpineCatRpc (JIe)` 处理：它把参数交给 `duoduo spine` 本地读取用的同一段代码（5.4）执行，把本应写到标准输出的文字作为 `{text}` 返回；参数 `redact: "external"` 时先用 `listVoidChannelSessions (jpe)` 找出全部 void 渠道会话，再给每条事件套上脱敏函数 `redactSpineEventForExternal (ekt)`（confirmed）。脱敏函数对 `body.mail` 事件一律原样保留，其余事件不属于渠道会话时丢弃（`"channel"`（`redactSpineEventForExternal`））；渠道会话的 `channel.message`、`agent.result`、`body.experience`、`external.record` 原样保留，`route.deliver` 只在来源事件类型是 `external.notify` 或目标是 void 会话时原样保留，工具调用与工具结果只保留工具名和是否出错（`e.type === "agent.tool_use" || e.type === "agent.tool_result"`（`redactSpineEventForExternal`）），其余事件只保留 id、时间、类型、来源种类和会话键（`stripSpineEventToEnvelope (HIe)`）。`route.deliver` 的保留条件由 `shouldKeepRouteDeliverEvent (QSt)` 判断（`e.type !== "route.deliver"`（`shouldKeepRouteDeliverEvent`））；原样保留的类型集合是入口代码里用 `new Set` 构造的顶层常量，不属于登记工具接受的三种代码，不能按名引用。

不需要模型就能产生的事件类型，其脱敏结果已在运行中的 daemon 上逐条确认。在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction，逐条比较 `show` 在明文与脱敏下的输出），渠道会话里的 `channel.message`、`agent.result`、`external.record` 原样返回；`route.deliver` 在来源事件类型为 `external.notify` 或目标为 void 会话时原样返回，否则与 `channel.command`、`config.changed` 一样只剩 `{id, ts, type, source: {kind}, session_key}`；没有会话键的 `job.spawn` 被丢弃；调用记录里依次出现 `redactSpineEventForExternal (ekt)`、`shouldKeepRouteDeliverEvent (QSt)` 与 `stripSpineEventToEnvelope (HIe)`（confirmed）。`body.experience`、`body.mail` 与工具事件需要模型才能产生，这几类的规则仍是静态阅读所得（未证实推测）。`show` 指定的事件不存在或被脱敏丢弃时，RPC 返回 `-32603 Internal error`，`data` 为 "Event <id> not found in <date>."，不是参数错误 `-32602`（实测同上）。

`spine.record` 由 `recordExternalSpineEvent (GIe)` 处理：它追加一条 `external.record` 事件，会话键为 `<source>:<conversation>`，只写事件日志，不写邮箱指针、不唤醒任何会话；`source` 是 duoduo 自己的内部来源名（`cadence`、`meta`、`system`、`runner`、`route`、`gateway`），或是保留给会话键的前缀（`tether`、`job`、`subconscious`、`lark`）时（`nh = ["cadence", "meta", "system", "runner", "route", "gateway"], qR = ["tether", "job", "subconscious", "lark"]`（`initProtocolSystemModule`）；两组名单在上游公开源码的 `@openduo/protocol` 包里名为 `INTERNAL_SOURCE_KINDS` 与 `RESERVED_SOURCE_PREFIXES`，见附录 A），`checkReservedRecordSource (tkt)` 以 `reserved_source` 拒绝，什么都不写；给出 `dedup_key` 时按 `<conversation>:<dedup_key>` 在同一个 source 下去重，重复的调用返回第一次的 `event_id` 与 `ts` 并带 `duplicate: true`（5.3）。`classifySessionKey (At)` 认作非渠道会话的五个会话键前缀是 `meta:`、`cadence:`、`subconscious:`、`system:` 与 `job:`，对应的来源名全在这两张名单里，所以 `spine.record` 写出的会话键总被归为渠道会话，`external.record` 在 `redact: "external"` 下总是原样返回（confirmed）。实测中 `cadence`、`system` 以 "is one of duoduo's internal sources" 拒绝，`job`、`subconscious` 以 "it begins duoduo's session keys" 拒绝（在v0.8.4 的还原 daemon 上实测，场景 09-spine-redaction）。

只读 TCP 端口不做脱敏（confirmed）。它放行的 `spine.tail` 由 `readSpineTail (lEe)` 与 `readPartitionTail (iEe)` 直接返回事件日志里的原始事件，调用路径上没有任何脱敏函数；`redact: "external"` 只在 `spine.cat` 上有效，而 `spine.cat` 只能经 unix socket 或远程监听调用。在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction），TCP 上的 `spine.tail` 返回全部 13 条原始事件，包括 notify 正文、`external.record` 的 payload 和入站快照路径 `raw_path`，其中有 `spine.cat` 脱敏后只剩事件头的那条 `route.deliver`。所以本机任何能连到 `127.0.0.1` 的进程都能读到脱敏要隐去的内容。

v0.8.9 起 daemon 能把 dashboard 临时分享到本机以外；v0.8.10 把分享改为 owner 与 public 两种，每个分享有自己的 unix socket 监听器和 PIN，不再分享只读 TCP 端口（confirmed，另注的除外）。`createDaemon (eIt)` 在构造时建分享管理器 `createDashboardShareManager (X0e)`（测试可经选项 `dashboardShare` 注入替身），交给它两个回调：打开监听器的 `openListener` 与发安全通知的 `onNotice`（`openListener: u,`（`createDaemon`）；`onNotice: l`（`createDaemon`））。管理器为两种分享各维护一个槽位，`dashboard.share` 启动 owner 分享，`dashboard.share_public` 启动 public 分享，两者可以同时运行，启动一种只替换同一种正在运行的分享（`sharePublic: (o = J0e, s) => n.public.start(o, s),`（`createDashboardShareManager`）；`O.method === "dashboard.share_public"`（`createDaemon`））。两个方法都先用 `isDashboardShareParams (HR)` 检查 `ttl_minutes` 与 `max_viewers`，不合格时以 `DASHBOARD_SHARE_PARAMS_ERROR (ICe)` 的文字拒绝；`ttl_minutes` 缺省 60（`J0e = 60`（`DASHBOARD_SHARE_DEFAULT_TTL_MINUTES`）），换算成毫秒后不能超过 `setTimeout` 的上限 2^31−1；`max_viewers` 缺省为 owner 2、public 20（`owner: 2,`（`DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS`）；`public: 20`（`DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS`））。启动时先运行 `tailcat version`，版本必须恰好等于钉住的 `"v0.8.0"`（`TAILCAT_PINNED_VERSION`），否则拒绝，所以装着 v0.7.0 的主机升级后不能分享；然后为这次分享生成一个 6 位数字的 PIN（`generateSharePin (fbt)`），经 `openListener` 打开监听器，再启动包内的 `tunnel-watcher.js`，由它运行 `tailcat serve`，参数指向这个监听器的 socket；watcher 只把 `PATH` 与代理变量传给 tailcat，并在自己的标准输入关闭时向 tailcat 发 SIGTERM，所以 daemon 进程退出时隧道随之结束（包内 `tunnel-watcher.js` 原文）（`["serve", "--key=new", "--full-address", "--json",`（`buildTailcatServeArgs`）），从输出的第一行 JSON 读出以 `tc` 开头的 `listenAddr`，并设到期定时器（`v.timer = setTimeout(() => f(v), _)`（`createDashboardShareManager`））。启动途中被停掉或替换时以 "the share was stopped or replaced while it was starting" 失败，被错误 PIN 锁定时以 `"the share was ended by wrong PINs while it was starting; start a new share"`（`createDashboardShareManager`）失败。返回值是隧道地址、到期时间、PIN、观看人数上限和三个链接：owner 链接是 `https://dashboard.openduo.app/#<地址>~<到期秒数>~1`，public 链接多一段路径 `town/`，另两个是把网页链接包在飞书与 Lark 侧边栏打开方式里的 applink（`buildDashboardShareUrl (gbt)`；`buildDashboardShareLinks (hbt)`；静态阅读）。`dashboard.share_status` 返回每个正在运行的分享的种类、到期时间、观看人数和计数（峰值人数、连接总数、PIN 通过与错误次数、被拒请求数），`dashboard.share_stop` 不带参数时结束全部分享，带 `kind` 时只结束那一种（`P.result = c.stop(O.params?.kind)`（`createDaemon`））；daemon 停止时 `shutdownDaemon (tIt)` 第一步就结束全部分享，`createDaemon` 的停止函数也先结束分享（`endShares: d,`（`createDaemon`）），所以重启会结束分享，分享不会比 daemon 活得更久。三个启动与停止方法都不在只读放行集合里，只能经 unix socket 或远程监听调用。cli 的 `duoduo dashboard share [--public] [--ttl <min>] [--max-viewers <n>] | --status | --stop [--owner | --public]` 调用这些方法，把链接和 PIN 分开打印（`cli:runDashboardSubcommand`；`cli:renderShare`）。

每个分享的监听器是一个单独的 fastify 实例，监听运行目录（daemon socket 所在目录）里一个随机命名的 `share-<种类>-<随机串>.sock`，权限 0600；分享在监听器打开前 daemon 已停止或正在停止时以 "the daemon is not serving" 失败（`"the daemon is not serving"`（`createDaemon`）；`chmod(t, 384)`（`openDashboardShareListener`），confirmed）。`openDashboardShareListener (sA)` 对每个请求先看分享是否已结束或到期，是则返回 403 `share_ended`（因锁定而结束时附 `reason: "pin_lockout"`）；再检查请求头 `x-share-pin`：缺失返回 401 `pin_required`，用 SHA-256 摘要加 `timingSafeEqual` 比较，错误返回 401 `pin_wrong`，第 5 次错误时结束分享并调用锁定回调（`error: "pin_required"`（`openDashboardShareListener`）；`error: "pin_wrong"`（`openDashboardShareListener`）；`reason: "pin_lockout"`（`openDashboardShareListener`））；同时在线的连接达到上限时，新连接直接收到一个 503 `viewer_limit` 响应后关闭（上限检查在同一函数的连接回调里，响应文字是没有真名的模块常量，静态阅读）。PIN 通过后，`/rpc` 的请求交给创建监听器时给定的应答函数。两种分享的应答函数不同（confirmed）。owner 分享放行 B.3 的七个只读方法（集合与只读 TCP 端口相同），其余方法以 `READ_ONLY_METHOD_ERROR (TCe)` 拒绝，另外放行受限的 `spine.cat`：只能按一个会话键读该会话的事件并以 JSON 返回，或按 `show` 与 `date` 打开一个事件，其他参数一律拒绝，什么都不读（`if (D === "spine.cat") {`（`createDaemon`）；`Object.hasOwn(e, "show")`（`describeShareSpineCatProblem`））。public 分享经 `openPublicShareListener (gRe)`（它包装 `openDashboardShareListener`） 只放行五个方法（`system.runtime.info`、`system.status`、`job.list`、`spine.tail`、`spine.activity`），参数被改写为最小集合，调用时带 `publicRead` 标记（`job.list` 因此不列提醒记录，投递游标的读取不更新遥测），结果在返回前改写：会话键换成按分享生成的假名（会话名取自一张地名与物名词表，job 名取"词-词"组合，`main` 保留原名，后台分区的会话键原样保留），工具名换成读、写、shell、搜索等类别，消息与工具文本不出主机（`kind: "public",`（`openPublicShareListener`）；`publicRead: !0`（`createDaemon`）；假名与类别映射在没有真名的模块常量与函数里，静态阅读）；请求了五个方法以外的方法时拒绝、什么都不答，并给主会话发一条 `probe` 通知。两种分享都把同一时刻相同的 `spine.cat`、`usage.get`（owner）或相同的 public 请求合并成一次调用，只在至少一个请求方仍连接着、分享仍有效时才真正执行（`createShareRequestCoalescer (oA)`；`waiters: s`（`createShareRequestCoalescer`））。锁定、隧道意外退出（`tunnel_lost`）与 public 链接的越界请求（`probe`）各在一次分享里通知一次：daemon 用 `renderDashboardShareNotice (Q0e)` 写出英文说明，经 `deliverExternalSessionNotify` 以 `force` 投给 `main`，来源为 `dashboard-share`（`source: "dashboard-share"`（`createDaemon`）；`"The link and its PIN no longer work. Nothing else on the host changed."`（`renderDashboardShareNotice`））。上游 CHANGELOG 说主会话会被告知锁定与新的观看者，但 daemon 一侧的通知事件只有上述三种，上游技能 `references/dashboard-share.md` 列出主会话会收到的通知也只有这三种；观看人数只出现在 `dashboard.share_status` 的计数里（confirmed，对照技能原文）。链接里的地址带一次性生成的密钥（`--key=new`）；tailcat 与 `dashboard.openduo.app` 页面一侧怎样使用这个密钥不在本 bundle 内（未证实推测）。

另有几个已有方法在 v0.8.4 多了参数（confirmed）。`channel.spawn` 接受可选的 `session_key`：`upsertChannelSpawnDescriptor (GRt)` 只接受前缀分类为 channel 的会话键，会话已绑定到另一个渠道实例时拒绝，不把会话移到别的渠道，两项检查都在写任何文件之前；描述符写好后为这个会话创建 `meta.md` 与 `state.json` 并把它绑定到该渠道。`session.list` 接受 `deliverable: true`，`listSessionIndexSummaries (yO)` 这时再用 `filterDeliverableSessions (xht)` 去掉"没有读者"规则（4.3）会拒投的会话。`channel.pull` 的 `advance: "ack"` 见 6.3。v0.8.7 起这两个方法又各多一条与主会话有关的规则（confirmed，详见 8.6）：`channel.spawn` 在写描述符之前拒绝显示名 `main`，什么都不写（`is reserved for the main session and cannot be set by channel.spawn`（`upsertChannelSpawnDescriptor`））；`session.list` 的结果给主会话标 `main: "held"` 和 `main_since`，多个会话同叫 `main` 时给每个候选标 `main: "candidate"`（`main: "candidate"`（`listSessionIndexSummaries`））。

v0.9.0 在 unix socket 上加了每个会话一个口令的 MCP 端点 `POST /mcp`，Grok 与 agy 两个 ACP 引擎经它调用 duoduo 的自操作工具（confirmed）。`registerSessionMcpRoute (bIe)` 只挂在 unix socket 实例上（`bIe(r, e.sessionMcp ?? dp());`（`createDaemon`）），本机只读 TCP 与远程监听都没有这个路由。它从 `Authorization: Bearer <口令>` 取口令，在会话 MCP 注册表里查不到时返回 401（`if (!i) return r.code(401).send();`（`registerSessionMcpRoute`））；查到时为这一个请求新建一个 MCP 服务器实例，用随包 MCP SDK 的 Streamable HTTP 服务端传输以无状态方式应答（`sessionIdGenerator: void 0`（`registerSessionMcpRoute`）；`enableJsonResponse: !0`（`registerSessionMcpRoute`）），请求结束即关闭。注册表由 `createSessionMcpRegistry (dp)` 创建，是一个内存 Map：`mint` 生成 32 字节随机数的 base64url 口令，把它映射到"用口令绑定的工具集合调用服务器工厂"的闭包，`revoke` 删除口令，`resolve` 查找（`let r = lmt(cmt).toString("base64url");`（`createSessionMcpRegistry`）；`cmt = 32;`（`initAladuoMcpServerNameModule`））。`main (nIt)` 只建一个注册表，交给会话管理器、`createDaemon (eIt)` 与后台分区调度器（`sessionMcp: te`（`main`））。口令由引擎适配器在创建时签发、在关闭时撤销，不落盘，daemon 重启后全部失效（`l && u?.registry.revoke(l), await P()`（`createGrokAcpAdapter`））。工厂是 `createAladuoMcpServer (Qy)`，会话管理器为每个会话把会话键、上下文种类、调用方 runtime、job 的调度类型与当时的 Notify 深度绑进工厂（`notifyDepth: w.lastNotifyDepth ?? 0,`（`createSessionManager`）），后台分区绑定 `meta` 上下文与深度 0；工厂的 `tools` 参数决定这个口令能看到哪些工具（`let n = a => !t.tools || t.tools.includes(a)`（`createAladuoMcpServer`））。Grok 适配器每个实例签发一个不限工具的口令；agy 的会话适配器签发两个，`aladuo` 服务器上是除 ManageJob 以外的工具，`aladuo-jobs` 服务器上只有 ManageJob；agy 的分区适配器只签发一个不限工具的口令（`l = s && a ? s.registry.mint(s.factory, B6) : void 0,`（`createAgyAcpAdapter`））（引擎一侧的挂载方式见第 3、4 节）。引擎不直接连 socket：适配器在 ACP 会话参数里给出一个 stdio MCP 服务器，命令是 `duoduo mcp-bridge`，socket 路径与口令放在它的环境变量 `DUODUO_MCP_SOCKET`、`DUODUO_MCP_TOKEN` 里（`buildMcpBridgeServerSpec (eO)`；`uSe = "mcp-bridge", R6 = "DUODUO_MCP_SOCKET", I6 = "DUODUO_MCP_TOKEN"`（`initMcpBridgeModule`）），这个 cli 子命令把标准输入上的每行 JSON-RPC 以 POST 转发到 socket 的 `/mcp`（`runMcpBridge (eCe)`，cli）。访问控制上，能打开 socket 的进程本来就有全部 RPC 权限，`/mcp` 没有扩大这个范围；口令只把一次工具调用绑定到签发它的会话身份上。

### 6.2 入站分流

渠道消息经 `channel.ingress` 进入，先过三项检查，再由路由规则决定是否需要模型（confirmed）。三项检查按顺序是 WebSocket 身份参数、归档状态、工作目录：目标会话正在归档时返回 `-32011`，工作目录不可用时返回 `-32010` 并附带指引文字。`channel.command` 做同样三项检查（confirmed）。经 HTTP 调用且未给 `source_kind` 时，来源种类记为 `rpc`。

三项检查通过之后、写入事件日志之前，`bindSessionSourceChannel (ECe)` 先检查 `channel_id` 的格式（confirmed）。`isValidChannelId (Rh)` 要求它匹配 `[A-Za-z0-9_-]{1,128}`，`assertValidChannelId (Ih)` 在不合格时抛错（`Invalid channel_id:`（`assertValidChannelId`））。格式合格时，它把 `channel_id` 写进会话状态的 `source_channel_id`；格式不对时请求失败，会话原有的绑定不被改写。

身份参数与工作目录两项检查各由一个函数实现（confirmed）。`assertWsChannelIdentityParams ($Ce)` 只检查经 WebSocket 的调用：必须给出业务渠道种类 `source_kind`（不能是 `rpc` 或 `ws`）和稳定的 `channel_id`，否则返回 `-32602`。`resolveIngressWorkspace (PCe)` 依次取参数 `cwd_abs`（已标为 deprecated，使用时记警告）、渠道配置的 `new_session_workspace`（不存在时尝试创建，失败则记警告并继续往下）、会话已绑定的目录、daemon 的工作目录（`ALADUO_WORK_DIR`，缺省为进程当前目录）；参数给出的目录或会话已绑定的目录不存在时返回 `-32010`，不再往下尝试；取到的目录除会话已绑定的那一种外，都写回会话状态，成为该会话的绑定目录。

两个方法成功时都返回 `{event_id, gateway_response, outbox_id}`，`channel.ingress` 对业务渠道另带 `kind_config`（9.3）（confirmed）。`gateway_response` 与 `outbox_id` 只在网关直接回复或去重命中时有值。去重命中时，结果里没有表示去重的字段，`event_id` 与第一次相同（5.3）。`gateway_response` 只在原事件有带 `in_reply_to_event_id` 的出站记录时才重放；void 会话的出站记录没有这个字段（6.3），所以对 void 会话的重复请求，`gateway_response` 为空，即使第一次带有拒绝文字（在v0.8.4 的还原 daemon 上实测，场景 05-dedup）。

`ingestChannelMessage (Jpe)` 先识别注入提示和网关命令，再由 `resolveRoutingTarget (Zot)` 决定路由目标，之后交给网关摄入函数写入事件日志（第 5.1 节）（confirmed）。网关命令先规范化别名（`/reset` 视同 `/clear`，`#debug` 视同 `/debug`）再按用途归类；注入提示在注入提示表里查找，表中只有 `loop` 一项（confirmed）。`channel.message` 的路由规则如下：

| 输入 | 路由目标 | 处理 |
|---|---|---|
| `/status`、`/config`、`/debug`（或 `#debug`）、`/cancel`、`/clear`（或 `/reset`）、`/stats`、`/task`、`/model`、`/effort` | gateway | 网关直接执行并回复，不唤醒会话、不调用模型 |
| `/compact` | session | 归类为 history-control，指针写入会话邮箱，由 drain 按引擎处理：Claude 渠道会话交给 SDK 原生压缩，会调用模型；各引擎的差异见 3.6 |
| `/loop <文字>` | session | 网关把 loop 注入提示正文与用户文字拼成消息正文，原命令记在 `payload.raw_command` |
| `/loop`（无参数） | gateway | 网关回复该注入提示的用法文字 |
| 其他文字，包括网关不认识的斜杠输入 | session | 原样写入会话邮箱 |

网关目标的消息仍然先写入事件日志，然后由 `replyToGatewayCommandEvent (Yot)` 调用 `executeGatewayCommand (nst)` 执行：结果写成一条出站记录、追加一条 `source.kind = "gateway"` 的 `agent.result` 事件，并发出 `session.output` 总线事件把回复推给订阅者；需要让会话知道的结果（例如 `/clear` 之后的"会话已重置"）写进会话状态的 `pending_gateway_notice`，在该会话下一轮作为每轮瞬时块出现（confirmed；瞬时块见第 2.3 节）。

`channel.command` RPC 的规则与 `channel.message` 不同：`ingestChannelCommand (Bv)` 只把 history-control（即 `/compact`）和带参数的注入提示送进会话，其余一律交给网关；网关不认识的命令得到 "Unsupported command" 回复和支持的命令列表（confirmed）。`session.compact` RPC 与空闲压缩扫描器 `createIdleCompactSweeper (eEe)` 都经这条路径发出 `/compact`（confirmed）。

网关摄入函数还有第三个分支：路由目标为 `meta` 时把指针写进 `meta:subconscious` 邮箱。入站的两个摄入函数的调用方都不传入路由目标，所以没有入站消息走这个分支（confirmed）。

路由目标为 session、而会话的渠道 runtime 解析为 `void` 时，网关摄入函数走第四个分支：事件照常先追加进事件日志，然后不写邮箱指针、不入队，由 `writeVoidSessionOutboxRecord (AI)` 写一条出站记录并发出 `session.output` 总线事件（`"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`））（confirmed）。普通消息的出站记录就是这条消息的文字和附件；`/compact` 或注入提示这类本该交给会话的命令不执行，出站记录与 `gateway_response` 是一句 "This session never runs a model (runtime void). <命令> was not run."。

留在网关执行的命令照常执行，但 `/model` 与 `/effort` 对 void 会话和 runtime 被拒的会话不显示也不修改，只回复拒绝文字（`createModelCommandResolvers (rCe)` 给出 "It has no model or effort to show or set." 或拒绝原因，`executeGatewayCommand (nst)` 原样回复）。`session.compact` RPC 对 void 会话返回 `void_session`，什么都不入队（`enqueueSessionCompactCommand (URt)`）。void 分支的 `routing.enqueued` 为假，所以调用方也不发出唤醒。

在v0.8.4 的还原 daemon 上实测（场景 03-void-session），发给 void 会话的普通消息、`/compact` 与 `/loop <文字>` 在 `appendBeforeExecuteGateway (Gpe)` 里只经过 `atomicAppendEvent (Xt)`、`isVoidRuntimeSession (Gu)` 与 `writeVoidSessionOutboxRecord (AI)`，`enqueueSessionInboxLine (hc)` 与 `drainSessionMailbox (TTe)` 都没有被调用；`/model` 由 `executeGatewayCommand (nst)` 回复拒绝文字，`/status` 照常执行；`session.wake` 与 `session.compact` 都返回 `void_session`，之后什么都不写（confirmed）。被拒绝的 `/loop <文字>` 仍把展开后的整段注入提示正文写进事件的 `payload.text`（实测中约 19,000 字符）。

会话由调用方唤醒，而不是由写入函数唤醒（confirmed）。在路由结果 `routing.enqueued` 为真时发出 `session.wake` 的调用方有四个：`channel.ingress` 与 `channel.command` 的处理函数，抢占方式由 `resolvePreemptFromCommandText (FZ)` 按消息文字决定（第 7.5 节）；`enqueueSessionCompactCommand (URt)`，抢占方式按 `/compact` 的文字决定；空闲压缩扫描器，抢占方式为 `never`。网关摄入函数另外发出的 `spine.event` 总线事件在 bundle 中没有订阅者（confirmed）。

### 6.3 出站：拉取、订阅与能力协商

每一条回复都先写成出站记录，再经两种方式之一送到渠道：HTTP 上的 `channel.pull` 按游标拉取，WebSocket 上的 `channel.pull` 打开订阅并回放积压；两者读积压用的是同一个读取函数（confirmed）。

出站记录存放在 `var/outbox/<渠道种类>/<obx_ id>.json`，id 由 `generateOutboxRecordId (Iot)` 生成；同目录下维护按回复对象事件与按记录 id 的两个索引、每个会话一份的 replay 日志、已送达 id 列表 `.sent_ids` 和待投递队列 `.pending_queue.jsonl`（confirmed）。会话 drain 与网关命令都先写出站记录，再追加 `agent.result`（第 5.2 节）。

一条出站记录的字段由 npm 依赖 `@openduo/protocol` 的 `OutboxRecord` 与 `TurnMeta` 类型定义（src/outbox.ts，confirmed）：

| 字段 | 内容 |
|---|---|
| `id`、`created_at`、`channel_kind`、`session_key` | 记录 id、创建时间、目标渠道种类与目标会话 |
| `in_reply_to_event_id` | 这条回复所回答的事件；按它建的索引供去重重放（5.3）和重新 drain 时的跳过判断（5.5）查找 |
| `routing` | `policy`（`reply_to_origin`、`reply_override`、`fanout`）、来源事件与来源会话、`fanout_index` 与 `fanout_total` |
| `payload` | `text`、`attachments`（路径与 MIME）、自由结构的 `data`、`rendering_hints` |
| `stream` | 可选的流标识、序号与是否最后一段 |
| `status`、`attempts`、`last_attempt_at`、`last_error` | 投递状态（`pending`、`sent`、`failed`）与重试记录 |

void 会话的出站记录少两个字段（confirmed）。`writeVoidSessionOutboxRecord (AI)` 只填 `channel_kind`、`session_key` 与 `payload`（`text`、附件和 `data`），不填 `in_reply_to_event_id` 与 `routing`，入站事件的 id 只记在 `payload.data.event_id`。`persistOutboxRecord (Ha)` 只为带 `in_reply_to_event_id` 的记录写 by_event 索引（`t.in_reply_to_event_id && await`（`persistOutboxRecord`）），所以 `findOutboxRecordByEventId (Th)` 查不到 void 记录，适配器要把一条 void 记录对到它的入站事件，只能读 `payload.data.event_id`。在v0.8.4 的还原 daemon 上实测（场景 03-void-session），HTTP `channel.pull` 返回 7 条记录，by_event 索引里只有其中 `/model` 与 `/status` 两条网关回复；`channel.ack` 之后再拉取得到 0 条和 `idle: true`。

drain 在一轮结束时由 `emitDrainOutputRecords (wp)` 为每个投递目标写一条记录：第一个目标的 `policy` 是 `reply_to_origin`，邮箱条目指定了另一个回复会话时是 `reply_override`，其余目标是 `fanout`；只有目标是渠道会话时，`payload.data` 里才带 `turn_meta`（confirmed）。`turn_meta` 是这一轮的统计，由 `drainSessionMailbox (TTe)` 计算：`elapsed_ms`（从 drain 开始到写出站记录）、`total_input_tokens`、`output_tokens`、`cache_hit_rate`、`total_cost_usd`、`model`、`context_used_tokens` 和 `protocol`（`anthropic`、`codex`、`grok`、`agy`、`pi`；`agy` 是 v0.9.0 新增的，由 `mapAgyUsageToDrainUsage (Fmt)` 写出）（confirmed）。按协议的类型注释，渠道适配器用这些字段渲染回复卡片的页脚，Codex 不报告成本。

daemon 内的推送由 `createOutboxDeliveryManager (fRt)` 负责：它监听 `session.output` 总线事件，按会话串行投递给该会话的 WebSocket 订阅者；会话没有订阅者时记录保持原状态；推送失败时把记录标为 `failed` 并把尝试次数加一；仍为 `pending` 的记录和尝试少于 5 次的 `failed` 记录在每次心跳（`cadence.tick`）和 daemon 启动时重试（confirmed）。`job` 与 `meta` 会话的记录不需要渠道：`isJobOrMetaOutboxRecord (dRt)` 按渠道种类为 `job` 或 `meta`、或会话键以 `job:` 或 `meta:` 开头识别这类记录，推送函数在检查订阅者之前就把它们标为已送达（confirmed）。

`channel.pull` 的行为取决于传输（confirmed）：

| | HTTP（`/rpc`） | WebSocket（`/ws`） |
|---|---|---|
| 返回内容 | `records`、`next_cursor`、`idle`；只有 `return_mask` 含 `final` 时才读记录，否则 `records` 为空 | `{opened: true, …}`，结果里没有记录 |
| 读取范围 | 消费者游标（或参数 `cursor`）之后的记录，条数取参数 `limit`，默认取 `ALADUO_PULL_LIMIT`，再默认 50 | 打开订阅后，若 `return_mask` 含 `final`，回放游标之后的积压，条数上限取 `ALADUO_SUBSCRIBE_REPLAY_LIMIT`，默认 0 表示不设上限 |
| 游标推进 | 读取不推进，由渠道调用 `channel.ack` 提交 | 默认每送出一条就推进游标、把记录标为 `sent` 并写入 `.sent_ids`；参数 `advance: "ack"` 时送出不推进游标，游标只由 `channel.ack` 移动 |
| 其他 | — | 一条连接同时只订阅一个会话，再次调用会先取消上一个订阅；回放期间用一个集合去掉"实时推送"与"回放"之间的重复；回放完成后才发送 RPC 响应 |

订阅注册表 `createSessionSubscriptionRegistry (OW)` 按每个订阅者的 `return_mask` 分发四种通知：`final` 对应 `session.output`，`stream` 对应 `session.stream`，`tool` 对应 `session.execution`，`stream_end` 对应 `session.stream_end`；`normalizeReturnMask (DZ)` 只接受这四个值，空或全部非法时回退为 `["final", "stream"]`；向某个订阅者发送抛错时，它被移出注册表（confirmed）。

四种通知里，`session.output` 带一条完整的出站记录，`session.stream` 与 `session.execution` 带这一轮执行中的片段，`session.stream_end` 只标记流式输出结束；渠道适配器靠中间两种的字段区分思考、工具调用与子代理的叙述（confirmed；字段含义依据 `@openduo/protocol` 的 src/notifications.ts 注释）。`session.execution` 的 `event` 由 `buildSessionExecutionPayload (bPe)` 生成，只有四种：`tool_use`（工具调用 id、工具名与参数摘要 `input_summary`）、`tool_result`（工具调用 id、工具名、是否出错与结果摘要）、`thought_chunk`（一段思考文本）、`tool_input_delta`（工具调用 id、工具名与参数的增量 JSON `partial_json`）。`session.stream` 在文本块 `chunk` 之外，与 `session.execution` 一样带 `is_sidechain` 和 `anchor_event_id`：前者为真表示内容来自子代理，daemon 照常转发，是否渲染由渠道决定；后者是这一轮所回答的入站事件 id，渠道据此把流式回复挂在对应的那条消息上，而不是挂在最新到达的消息上。`session.stream_end` 也带 `anchor_event_id`，渠道据此只关闭与这个事件对应的那一轮，另一轮的结束（例如一条被 Skip 的系统回执）不会撤回为排队中的用户消息保留的状态。9.2 的进度表情就是按这两种通知的内容切换的。

能力协商让渠道适配器只收到自己认识的内容（confirmed）。适配器在 WebSocket 上调用 `channel.pull` 时，把参数里的 `channel_capabilities` 交给 `recordChannelCapabilityDeclaration (IRt)`，按渠道种类和消费者 id 分开记进会话状态。未声明 `accept_mime`、或文件不满足 `accept_mime` 与 `max_bytes` 的附件，由附件工具直接拒绝，不会发出（第 4.5 节；v0.9.0 起 pi 上的附件工具也经 `attachment.queue` 回调在 daemon 里同步检查，见 6.1）。`accept_stream_end_reasons` 决定 `session.stream_end` 的 `reason`：daemon 发出的取值有 `interrupted` 和 `skipped`（agent 调用了 Skip），订阅者没有声明认识 `skipped` 时，它被改写为 `interrupted` 再发送。按 `@openduo/protocol` 的类型注释，`skipped` 要求渠道撤回已渲染的部分内容，`interrupted` 要求保留，所以未声明认识 `skipped` 的适配器会保留被 Skip 的那一轮已经渲染的内容（confirmed，协议注释与代码一致）。

`channel.ack` 提交渠道的投递游标：会话正在归档时返回 `-32002`；游标对应的记录按会话键前缀里的渠道种类查找，查不到时在该会话的全部记录里查找，仍然查不到返回 `-32602 Invalid cursor`；记录的 by_id 索引缺失时先从 replay 日志补建（confirmed）。消息与通知的字段类型定义在 `@openduo/protocol` 中，这个包以 TypeScript 源码形式发布、没有依赖项。

### 6.4 重启原因文件

`<varDir>/daemon-restart-reason.json` 是 CLI 交给下一个 daemon 的一次性文件：新 daemon 启动时读取一次并立即删除，文件里的原因经每轮瞬时块与强制通知两条路送到会话（confirmed）。它不经过事件日志，因为它必须在新 daemon 存在之前写好，而事件日志的写入者是 daemon 自己；代价是它没有事件 id、没有索引、没有过期时间、也不记录由哪个 daemon 认领，下一次启动的 daemon 会认领当时存在的任何这个文件（confirmed）。认领本身只在 daemon 日志里留下一行，这行日志记 `requested_at`、`requested_by_agent` 与 `wake_targets`，不记原因正文（`requested_by_agent: m.requested_by_agent`（`main`））。文件里有唤醒目标时，每个目标的投递在事件日志里追加一条 `route.deliver`，正文含原因，所以原因只在有唤醒目标时以这种形式进入事件日志（confirmed，在v0.8.4 的还原 daemon 上实测，见本节末段）。

daemon 认可的文件内容是 `{reason, requested_at, requested_by_agent, wake_targets}`：`reason` 为字符串，`requested_by_agent` 只有值为 `true` 时才算真，`wake_targets` 是会话键或别名的列表（confirmed）。

写入方是两个 CLI 命令，都经同一个重启函数 `restartDaemonWithReason (rU)` 写文件，文件位置由 `resolveRestartReasonFilePath (j3)` 给出（`"daemon-restart-reason.json"`（`cli:resolveRestartReasonFilePath`）），写入与清理分别是 `writeRestartReasonFile (X3)` 与 `clearOwnRestartReasonFile (Z3)`（confirmed）。

- `duoduo daemon restart -r "<原因>" [--wake <会话或别名>]`。`cli:parseRestartArgs (Uot)` 解析 `-r`/`--reason` 和可重复的 `--wake`；从 daemon 派生的 agent 会话内部调用而不给原因时，`cli:reasonlessRestartRefusal (Got)` 拒绝执行（confirmed）。CLI 在停止旧 daemon 之前写文件（`o && g && await X3(o, g);…await Z3(o, g.requested_at)…await rR(t, e);`（`cli:restartDaemonWithReason`）：先写文件，再定义清理函数，最后停止旧 daemon），内容是 `{reason, requested_at, requested_by_agent}`，给了 `--wake` 时再加 `wake_targets`（`wake_targets: l`（`cli:restartDaemonWithReason`）），此时即使没给 `-r` 也会写文件，`reason` 为空串（`reason: ""`（`cli:restartDaemonWithReason`））（confirmed）。CLI 按三种结果提示用户：已重启时说明唤醒会在 daemon 启动后投递，没有重启时说明 `--wake` 被丢弃，健康检查超时时说明 `--wake` 仍会在 daemon 启动完成后投递（confirmed）。
- `duoduo upgrade [版本] [--wake <会话或别名>]`。`cli:parseUpgradeArgs (Kot)` 解析版本与可重复的 `--wake`，版本缺省为 `latest`（confirmed）。安装新版本后，只有 daemon 在运行（macOS 上 launchd 服务已加载，或健康检查通过）时，CLI 才经同一个重启函数重启并写原因文件（`isServiceLoaded()) && !(await uA(D)).healthy) return;`（`cli:runUpgradeCommand`）），原因固定为 `upgraded @openduo/duoduo to <实际安装的版本>`，不带 `wake_targets`（`reason: P`（`cli:runUpgradeCommand`））；daemon 没在运行时不重启、也不写文件（confirmed）。这次重启夹在渠道适配器升级的中间：CLI 先安装有新版本的渠道适配器并停下其中正在运行的，再重启 daemon，最后重新启动这些适配器；停下与重新启动的范围包括默认实例和升级前在运行的每个具名实例（`--instance`，v0.8.7 起），升级前没在运行的默认实例保持停止（`runningInstances: (l.instances ?? []).filter(y => y.running).map(y => y.name)`（`cli:runUpgradeChannelPhase`））（confirmed，见 `cli:runUpgradeChannelPhase (Jot)`）。CLI 判定自己是 daemon 进程的后代、又不是脱离会话的升级子进程时，不在当前进程里升级，而是把同样的参数交给一个脱离会话的子进程执行，然后返回（`if (!Yot(process.env)) {`（`cli:runUpgradeCommand`）；判定子进程的是 `isDetachedUpgradeWorker (Yot)`），因为 daemon 重启会杀掉会话里的 CLI 进程，使它来不及重新启动渠道（confirmed；派生子进程的函数没有真名，原因取自它打印的说明文字）。`--wake` 不经过这个文件：升级流程结束后，无论 daemon 是否重启，CLI 都直接经 `session.notify` RPC 逐个投递（`await oee(D, i.wake,`（`cli:runUpgradeCommand`）），带 `force` 与 `daemon-restart` 来源（`source: "daemon-restart"`（`cli:notifyRestartWakeTargets`）），正文写的是命令行请求的版本（例如 `latest`），不是实际安装的版本号（confirmed）。

文件的清理只发生在 CLI 自己拉起 daemon 的路径上（confirmed）。重启没有发生（停止之后健康检查仍然通过，说明旧 daemon 还在运行）或启动失败时，CLI 在文件的 `requested_at` 仍是自己写入的值时删除它（`return h.started || await f(), h`（`cli:restartDaemonWithReason`）；`if (JSON.parse(r).requested_at !== t) return`（`cli:clearOwnRestartReasonFile`）），下一次启动因此不会认领这条原因；macOS 上由 launchd 托管时，CLI 只触发重启并轮询健康检查，超时也不删除文件（`"daemon restart timed out waiting for health checks at"`（`cli:restartDaemonWithReason`）在这条路径上直接抛出），新 daemon 启动完成后照常认领。`cli:restartWakeReport (Hot)` 的提示与这一行为一致：没有重启时说 `--wake` 被丢弃，健康检查超时时说 `--wake` 仍会投递（confirmed）。

读取方是新 daemon 的 `main (nIt)`（confirmed）。`claimDaemonRestartReason (Bxe)` 读取文件后，在解析 JSON 之前就删除它，所以格式错误的文件被静默销毁；解析后原因去掉首尾空白、唤醒目标去掉空串，两者都为空时视同没有文件。认领结果存入模块级变量，只在原因非空时对外提供。它不比较文件里的 `requested_at`、pid 或 boot id，也不看文件时间（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 08-restart-reason），`requested_at` 与文件 mtime 都是 2020 年的文件同样被认领，其中的唤醒目标同样被投递；截断的 JSON 与原因、目标都是空白的文件被删除，daemon 不写任何日志；原因为空、只有唤醒目标的文件（CLI 的 `--wake` 不带 `-r` 时写的就是这种）也被认领，唤醒正文省略原因那一句。

认领到的原因首先进入渠道会话跨越重启后的第一轮（confirmed）。`decideRestartHintInjection (Wxe)` 只在判定为 `cross-restart` 时注入 `daemon-restart-hint` 每轮瞬时块：非渠道会话判为 `out-of-scope`，从未处理过事件的会话判为 `new-session`，没有记录过 daemon 启动时刻的会话判为 `grandfather`，同一个 daemon 内判为 `same-daemon`。块的正文说明会话已在新的 daemon 进程下运行，有原因时追加原因和请求时刻（第 2.3 节）。因此 job、后台分区等非渠道会话收不到这个块。

在v0.8.4 的还原 daemon 上实测（场景 10-restart-hint，Claude 引擎），渠道会话的第一轮判为 `new-session`，只写入 `last_seen_daemon_started_at`；重启之后的第一轮判为 `cross-restart`，`buildTransientUserBlocks (Gkt)` 经 `getPendingRestartReason (Hxe)` 与 `renderDaemonRestartHint (Jxe)` 生成提示块，作为这一轮用户消息的第一个文本块送给模型，正文为 `[system] You're running under a new daemon process (started <启动时刻>). Restart reason, given by the caller: <原因> (requested <请求时刻>).`；再下一轮判为 `same-daemon`，没有提示块（confirmed）。

唤醒目标另外收到一条强制通知（confirmed）。`main (nIt)` 在监听器和会话管理器启动之后，由 `deliverDaemonRestartWakes (LRt)` 对每个唤醒目标投递一条来源为 `daemon-restart`、正文含原因的 `external.notify` 会话间投递，以 `force` 跳过"无读者拒投"检查（第 4.3 节）；目标只能是渠道会话或 job 会话，其余种类以 `forbidden_kind` 拒绝；结果只写日志。CLI 拒绝无原因重启时的提示说原因会到达重启后被唤醒的每个会话，而 daemon 代码只把它交给跨越重启的渠道会话和 `--wake` 指定的目标。

在v0.8.4 的还原 daemon 上实测（场景 08-restart-reason），`deliverDaemonRestartWakes (LRt)` 在会话管理器启动之后、job 调度器启动之前运行，经 `deliverExternalSessionNotify (WN)` 投递：不存在的目标记一条 `restart wake refused` 日志，原因为 `not_found`；void 渠道会话的目标由 `writeVoidSessionOutboxRecord (AI)` 写成出站记录，不写邮箱指针、不唤醒；`route.deliver` 的来源为 `{kind: "route", name: "daemon-restart"}`，正文由 `renderRestartWakeMessage (Gxe)` 生成，原因的首尾空白已去掉（confirmed）。

唤醒目标是渠道会话时，这条通知本身让会话 drain 一轮，而重启提示不要求这一批包含用户消息，所以这一轮就是跨越重启的第一轮，提示块在这一轮被消费。在v0.8.4 的还原 daemon 上实测（场景 10-restart-hint），提示块排在 `<session-notify … source_label="daemon-restart">` 之前，通知正文也含原因，模型在同一条用户消息里看到两次原因；之后的用户消息不再带提示块（confirmed）。通知的包装文字要求模型对被动提醒（"a passive heads-up"）调用 Skip。实测中被唤醒的会话上一轮已经正常结束，模型判断重启通知是被动提醒而调用了 Skip，这一轮没有输出送到渠道，下一轮用户消息带 `<skip-rewind>` 块（4.5）。因此 `--wake` 不保证用户在渠道里看到回复（confirmed，实测一次；模型是否调用 Skip 取决于模型判断）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 三个监听器共用一个路由安装函数，只在三个参数上不同 | `readOnly: !0`（`createDaemon`）；`hostGuard: !1`（`createDaemon`）；`bearerToken: ne.token`（`createDaemon`） | confirmed |
| 分发函数逐个比较方法名，未匹配返回 -32601 | `O.method === "system.shutdown"`（`createDaemon`）；`message: "Method not found"`（`createDaemon`） | confirmed；bundle 中 `document.get` 零命中 |
| 本机 TCP 固定绑定回环地址，端口默认 20233 | `host: "127.0.0.1"`（`createDaemon`）；`Number(process.env.ALADUO_PORT ?? process.env.PORT ?? 20233)`（`main`） | confirmed |
| 本机 TCP 检查 Host 与 Origin 头 | `parseHostHeaderHostname (KRt)`；`parseOriginHostname (ZRt)`；`new Set(["127.0.0.1", "localhost", "::1"])`（`createDaemon`）；`"Host header not allowed"`（`createDaemon`）；`"Origin not allowed"`（`createDaemon`）；`403, "Forbidden"`（`createDaemon`）；`let T = H.routeOptions.url;`（`createDaemon`）；`hostGuard: !0,`（`createDaemon`） | confirmed（三个豁免路由的集合是没有真名的顶层常量，`createDaemon` 只引用它，静态阅读） |
| 本机 TCP 只放行一个只读方法集合，其余以 HTTP 200 返回 -32601 | `if (G && !RCe.has(T.method))`（`createDaemon`）；`message: "Method not available on read-only endpoint"`（`READ_ONLY_METHOD_ERROR`）；`"[daemon] rejected write method on read-only port"`（`createDaemon`） | confirmed |
| 只读集合的七个方法名 | `if (G && !RCe.has(T.method))`（`createDaemon`） | confirmed：前六个在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog），经 TCP 逐个调用当时的 36 个方法，恰好这六个返回结果；v0.8.9 的集合常量多了 `"spine.activity"`（静态阅读，`appendixSets` 检查从 bundle 推出同一个集合）；集合本身是入口代码里没有真名的顶层常量，`createDaemon` 中的调用点只引用集合、不含方法名 |
| 只读端口的 spine.tail 返回未脱敏的原始事件 | `Math.min(Math.max(t?.limit ?? 200, 1), 500)`（`readSpineTail`）；`r.redact === "external" ? await jpe(e) : null`（`runSpineCatRpc`） | confirmed；否定性证据：`readSpineTail` 与 `readPartitionTail` 体内没有脱敏调用；在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction），TCP 上的 `spine.tail` 返回全部原始事件 |
| 本机 TCP 的 /ws 返回 426 并指向 socket | `error: "upgrade_required"`（`createDaemon`）；`socket_path: g.daemonSocketPath`（`createDaemon`） | confirmed |
| socket 路径、长度上限、目录 0700 与文件 0600 | `te = e.daemonSocketPath ?? t.ALADUO_DAEMON_SOCKET ?? Lt.join(l, "daemon.sock")`（`resolveRuntimePaths`）；`daemon socket path is too long`（`createDaemon`），上限是导出常量 `SUN_PATH_MAX_BYTES (df)`，`yR = 104`（`resolveRuntimePaths` 所在模块的初始化器赋值）；`daemon socket directory must be owned by this user and mode 0700`（`createDaemon`）；`await Ps.chmod(Y, 384)`（`createDaemon`）；`await Yi.chmod(e.runDir, 448)`（`initializeRuntime`） | confirmed |
| 远程监听需三项环境变量齐全，非回环主机缺口令或缺端口时拒绝启动 | `enabled: !1`（`resolveRemoteListenerConfig`）；`remote exposure requires an explicit ALADUO_REMOTE_PORT`（`resolveRemoteListenerConfig`）；`must differ from the read-only port`（`resolveRemoteListenerConfig`）；`u = o && !YRt(n)`（`resolveRemoteListenerConfig`） | confirmed |
| 远程口令以 SHA-256 加 timingSafeEqual 比较，检查每个请求，失败返回 401 | `createHash("sha256")`（`createDaemon`）；`if (!HN.timingSafeEqual(H(L), B))`（`createDaemon`）；`url: T.url`（`createDaemon`）；`"[daemon] rejected request: missing/invalid bearer"`（`createDaemon`）；`401, "Unauthorized"`（`createDaemon`） | confirmed |
| 口令由 duoduo daemon token new 生成 | `Generate a remote-access bearer token`（`cli:printHelp`）；`remote exposure requires ALADUO_DAEMON_TOKEN; run`（`resolveRemoteListenerConfig`） | confirmed |
| token new 把口令写进 .env，已有口令时须 --force 才轮换 | `"a daemon token already exists"`（`cli:createDaemonToken`）；`randomBytes(32).toString("hex")`（`cli:generateDaemonTokenHex`）；`kI = "ALADUO_DAEMON_TOKEN"`（`cli:initCliHostEnvKeysModule`）；`writeDaemonTokenToEnvFile (k3)` | confirmed |
| daemon 启动时只补装 .env 中未设置的键，口令例外：.env 里的口令覆盖进程环境，再从进程环境读口令 | `env var(s) from ~/.config/duoduo/.env`（`main`）；`loadDaemonHostDotEnv: l`（`main`）；`loadDaemonHostDotEnv (nbt)`；`let ne = XRt(process.env, O)`（`createDaemon`） | confirmed |
| 三个不经分发函数的端点；/readyz 检查事件分区能否追加 | `O.get("/healthz", async () => Zpe())`（`createDaemon`）；`"dashboard.html"`（`createDaemon`）；`status: "not_ready"`（`createDaemon`）；`r = Ah.join(e.eventsDir, n)`（`probeEventsAppendable`） | confirmed |
| 请求格式与方法错误的返回形式 | `error: "Invalid JSON-RPC request"`（`createDaemon`）；`message: "Parse error"`（`createDaemon`）；`message: "Invalid Request"`（`createDaemon`）；`code: -32603`（`createDaemon`）；`t.jsonrpc === "2.0" && typeof t.method == "string"`（`isJsonRpcRequest`）；`T instanceof rd \|\| T instanceof bp ? P.error = {`（`createDaemon`）；`T instanceof Ki ? P.error = {`（`createDaemon`）；`T instanceof mv ? P.error = {`（`createDaemon`）；`message: "Internal error"`（`createDaemon`） | confirmed |
| 三个给外部程序的方法：memory.read 限在 memory 目录内（含 realpath），spine.cat 可脱敏，spine.record 拒绝保留来源、可去重、只追加 | `O.method === "memory.read" ? P.result = await W0e(g, O.params)`（`createDaemon`）；`is outside duoduo's memory`（`readMemoryFileForRpc`）；`a = await nA.realpath(e.memoryDir), u = await nA.realpath(s)`（`readMemoryFileForRpc`）；`r.redact === "external" ? await jpe(e) : null`（`runSpineCatRpc`）；`overRpc: !0`（`runSpineCatRpc`）；`reason: "reserved_source"`（`checkReservedRecordSource`）；`it begins duoduo's session keys`（`checkReservedRecordSource`）；`checkAndRecordDetailed({`（`recordExternalSpineEvent`）；`duplicate: !0`（`recordExternalSpineEvent`）；`event_id: o.id,`（`recordExternalSpineEvent`）；`qR = ["tether", "job", "subconscious", "lark"]`（`initProtocolSystemModule`）；`e.type === "agent.tool_use" || e.type === "agent.tool_result"`（`redactSpineEventForExternal`） | confirmed；脱敏规则在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog、09-spine-redaction），`body.experience`、`body.mail` 与工具事件的规则为未证实推测（见正文） |
| dashboard 分享：两种分享、tailcat 版本、PIN、监听器、应答范围、通知与停止 | `openListener: u,`（`createDaemon`）；`sharePublic: (o = J0e, s) => n.public.start(o, s),`（`createDashboardShareManager`）；`O.method === "dashboard.share_public"`（`createDaemon`）；`owner: 2,`（`DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS`）；`"v0.8.0"`（`TAILCAT_PINNED_VERSION`）；`["serve", "--key=new", "--full-address", "--json",`（`buildTailcatServeArgs`）；`"the share was ended by wrong PINs while it was starting; start a new share"`（`createDashboardShareManager`）；`v.timer = setTimeout(() => f(v), _)`（`createDashboardShareManager`）；`"the daemon is not serving"`（`createDaemon`）；`error: "pin_wrong"`（`openDashboardShareListener`）；`reason: "pin_lockout"`（`openDashboardShareListener`）；`if (D === "spine.cat") {`（`createDaemon`）；`kind: "public",`（`openPublicShareListener`）；`publicRead: !0`（`createDaemon`）；`waiters: s`（`createShareRequestCoalescer`）；`source: "dashboard-share"`（`createDaemon`）；`P.result = c.stop(O.params?.kind)`（`createDaemon`）；`endShares: d,`（`createDaemon`） | confirmed（静态阅读，未在运行的 daemon 上实测，本机没有 tailcat） |
| spine.activity 的窗口与只读放行 | `e.window === "15m" \|\| e.window === "1h"`（`isSpineActivityParams`）；`let r = n.getTime() - Jgt[t]`（`readSpineActivityWindow`）；`if (G && !RCe.has(T.method))`（`createDaemon`） | confirmed（静态阅读） |
| channel.spawn 的 session_key 规则；session.list 的 deliverable | `channel.spawn creates channel sessions only.`（`upsertChannelSpawnDescriptor`）；`channel.spawn does not move a session to another channel.`（`upsertChannelSpawnDescriptor`）；`source_channel_id: i,`（`upsertChannelSpawnDescriptor`）；`l = n.deliverable ? await xht(r, u, i) : u`（`listSessionIndexSummaries`）；`for (let i of t)(await al(e, i.session_key, n)).refused \|\| r.push(i);`（`filterDeliverableSessions`） | confirmed |
| system.shutdown 先响应再向自身发 SIGTERM | `P.__triggerShutdown = !0`（`createDaemon`）；`setImmediate(() => process.kill(process.pid, "SIGTERM"))`（`createDaemon`） | confirmed |
| pi worker 回调先核对口令、只放行五个方法，且这五个方法要求 worker 口令；`attachment.queue` 同步执行附件工具体 | `"invalid pi worker token"`（`createDaemon`）；`Method not available to pi worker callers`（`createDaemon`）；`requires a pi worker token`（`createDaemon`）；`"wake.set", "attachment.queue"`（`initWorkerToolContextModule`）；`} else if (A.method === "attachment.queue") {`（`createDaemon`）；`[jg]: t.daemonSocketPath`（`createSessionManager`） | confirmed；不带口令时前四个方法返回 `-32001` 已在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog），`attachment.queue` 为静态阅读 |
| unix socket 上的 `POST /mcp`：按会话口令选出 MCP 服务器工厂，每个请求一个无状态实例；口令由内存注册表签发与撤销 | `bIe(r, e.sessionMcp ?? dp());`（`createDaemon`）；`e.post("/mcp", async (n, r) => {`（`registerSessionMcpRoute`）；`if (!i) return r.code(401).send();`（`registerSessionMcpRoute`）；`sessionIdGenerator: void 0`（`registerSessionMcpRoute`）；`let r = lmt(cmt).toString("base64url");`（`createSessionMcpRegistry`）；`sessionMcp: te`（`main`）；`let n = a => !t.tools \|\| t.tools.includes(a)`（`createAladuoMcpServer`）；`uSe = "mcp-bridge", R6 = "DUODUO_MCP_SOCKET", I6 = "DUODUO_MCP_TOKEN"`（`initMcpBridgeModule`） | confirmed（静态阅读，未在运行的 daemon 上实测） |
| channel.ingress 与 channel.command 的检查顺序、错误码与来源种类缺省值 | `$Ce("channel.ingress", T, ne)`（`createDaemon`）；`$Ce("channel.command", T, ne)`（`createDaemon`）；`code: -32011`（`createDaemon`）；`code: -32010`（`createDaemon`）；`T.source_kind ?? (ne?.wsSubscriberId ? "ws" : "rpc")`（`createDaemon`） | confirmed |
| 检查通过后、摄入之前校验并绑定 channel_id | `await ECe(g, T.session_key, T.channel_id);`（`createDaemon`）；`source_channel_id: n`（`bindSessionSourceChannel`）；`Invalid channel_id:`（`assertValidChannelId`） | confirmed |
| WebSocket 身份参数的细则与工作目录的解析顺序；取到的目录写回会话状态 | `over WebSocket requires params.source_kind`（`assertWsChannelIdentityParams`）；`must be a business channel kind, not transport kind`（`assertWsChannelIdentityParams`）；`over WebSocket requires params.channel_id`（`assertWsChannelIdentityParams`）；`cwd_abs is deprecated`（`resolveIngressWorkspace`）；`created missing new_session_workspace`（`resolveIngressWorkspace`）；`bound session path does not exist`（`resolveIngressWorkspace`）；`created_at: s?.created_at ?? new Date().toISOString()`（`resolveIngressWorkspace`）；`o = e.workDir ?? t.ALADUO_WORK_DIR ?? process.cwd()`（`resolveRuntimePaths`） | confirmed；`-32602` 是身份检查抛出的参数错误类自带的错误码，该类声明在入口代码里、没有真名 |
| 两个方法的返回值与 kind_config | `gateway_response: L.gatewayResponse`（`createDaemon`）；`outbox_id: L.gatewayOutboxId`（`createDaemon`）；`KS(I) ? D.effectiveConfig?.kind_config : void 0`（`createDaemon`） | confirmed |
| 路由规则：注入提示按有无参数分流，history-control 进会话，其他网关命令留在网关 | `if (t) return t.args ? "session" : "gateway"`（`resolveRoutingTarget`）；`=== "history-control" ? "session"`（`resolveRoutingTarget`）；`if (e.name === "/compact") return "history-control"`（`classifyGatewayCommandIntent`） | confirmed |
| 网关命令集合与别名 | `if (e === "/effort") return "/effort"`（`canonicalizeGatewayCommand`）；`"/reset"`（`canonicalizeGatewayCommand`）；`"#debug"`（`canonicalizeGatewayCommand`） | confirmed |
| 注入提示表只有 loop，带参数时展开正文 | `Object.prototype.hasOwnProperty.call(TI, e)`（`lookupInjectionPrompt`）；`a = s === "session" ? Wpe(r, t.text) : void 0`（`ingestChannelMessage`）；`if (t.name === "injection-usage") return {`（`executeGatewayCommand`） | confirmed |
| void 会话的入站消息写出站记录、不入队；会话命令不执行；/model、/effort 只回复拒绝 | `"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`）；`Ju = "This session never runs a model (runtime void)."`（`initVoidRuntimeModule`）；`It has no model or effort to show or set.`（`createModelCommandResolvers`）；`if (m.refusal) return {`（`executeGatewayCommand`）；`reason: "void_session"`（`enqueueSessionCompactCommand`） | confirmed |
| 网关命令写出站记录与 agent.result，通知写入会话状态 | `let f = await Yot(e, r, n?.bus, n?.gatewayCommands)`（`appendBeforeExecuteGateway`）；`pending_gateway_notice: {`（`replyToGatewayCommandEvent`）；`n.emit("session.output", {`（`replyToGatewayCommandEvent`） | confirmed |
| channel.command 只把 /compact 与带参数注入提示送进会话，未知命令回复 Unsupported | `"session" : "gateway"`（`ingestChannelCommand`）；`Unsupported command`（`executeGatewayCommand`） | confirmed |
| session.compact 与空闲压缩经 channel.command 路径发出 /compact；drain 时按引擎处理 | `command: "/compact"`（`enqueueSessionCompactCommand`）；`command: "/compact"`（`createIdleCompactSweeper`）；`if (Ou === "/compact" && (n.runtime === "claude"`（`drainSessionMailbox`）；`/compact is only available in interactive sessions`（`drainSessionMailbox`）；`if (!t.compact) return`（`runHistoryControlCommand`） | confirmed |
| meta 分支存在但没有调用方使用 | `let f = "meta:subconscious"`（`appendBeforeExecuteGateway`） | confirmed；`ingestChannelMessage` 与 `ingestChannelCommand` 的全部调用方都不传路由目标 |
| 唤醒由四个调用方在入队后发出；spine.event 无订阅者 | `L.routing.enqueued && y.emit("session.wake", {`（`createDaemon`）；`preempt: FZ(T.text)`（`createDaemon`）；`preempt: FZ("/compact")`（`enqueueSessionCompactCommand`）；`preempt: "never"`（`createIdleCompactSweeper`）；`n.bus.emit("spine.event", r)`（`appendBeforeExecuteGateway`） | confirmed；bundle 中没有 `on("spine.event"` |
| 出站记录目录与索引文件 | `generateOutboxRecordId (Iot)`；`"by_event.jsonl"`（`resolveOutboxByEventIndexPath`）；`".sent_ids"`（`resolveOutboxSentIdsPath`）；`".pending_queue.jsonl"`（`resolveOutboxPendingQueuePath`）；`"replay"`（`resolveOutboxReplayDir`） | confirmed |
| 出站记录字段、三种 routing policy、TurnMeta 字段 | — | confirmed：`@openduo/protocol` 的 src/outbox.ts（TypeScript 依赖文件，不在流水线覆盖内） |
| turn_meta 由 drain 计算 | `elapsed_ms: Date.now() - r`（`drainSessionMailbox`）；`turnMeta: h()`（`drainSessionMailbox`） | confirmed |
| 各 policy 的取用条件；turn_meta 只附给渠道会话 | `policy: u === 0 ? a ? "reply_override" : "reply_to_origin" : "fanout"`（`emitDrainOutputRecords`）；`s = n.turnMeta !== void 0 && Pi(r) === "channel"`（`emitDrainOutputRecords`）；`"outbox_emit_ms"`（`drainSessionMailbox`） | confirmed |
| daemon 内推送：按会话串行，无订阅者时不动，失败标 failed，少于 5 次的在心跳与启动时重试 | `maxAttempts: i = 5`（`createOutboxDeliveryManager`）；`if (r.getSubscribers(h.session_key).length === 0) return !1`（`createOutboxDeliveryManager`）；`error: "delivery failed"`（`createOutboxDeliveryManager`）；`attempts: t.attempts + 1`（`recordOutboxDeliveryAttempt`）；`i.status === "failed" && i.attempts >= t`（`listRetryableOutboxRecords`）；`n.on("cadence.tick", c)`（`createOutboxDeliveryManager`）；`"[pid0] outbox initial flush error"`（`main`） | confirmed |
| job 与 meta 会话的记录在检查订阅者之前直接标为已送达 | `e.channel_kind === "job" \|\| e.channel_kind === "meta"`（`isJobOrMetaOutboxRecord`）；`e.session_key.startsWith("job:") \|\| e.session_key.startsWith("meta:")`（`isJobOrMetaOutboxRecord`）；`if (dRt(h)) {`（`createOutboxDeliveryManager`） | confirmed |
| HTTP 拉取：只在含 final 时读记录，默认 50 条，不推进游标 | `L = D.includes("final")`（`createDaemon`）；`Number(process.env.ALADUO_PULL_LIMIT ?? 50)`（`createDaemon`）；`idle: F.length === 0`（`createDaemon`） | confirmed |
| WebSocket 拉取：打开订阅（每条连接一个）、回放积压、送出即推进游标 | `opened: !0`（`createDaemon`）；`"[daemon] ws pull stream opened"`（`createDaemon`）；`Number(process.env.ALADUO_SUBSCRIBE_REPLAY_LIMIT ?? 0)`（`createDaemon`）；`onDelivered: async fe => {`（`createDaemon`）；`_e = W?.advance === "ack",`（`createDaemon`）；`Ae && !L && ke.method === "session.output"`（`createDaemon`）；`method: "session.output"`（`replayOutboxBacklogToSubscriber`）；`a = typeof o == "number" && o > 0 ? o : 1 / 0`（`readOutboxRecordsPastCursor`） | confirmed |
| 订阅按 return_mask 分发四种通知，默认 final 与 stream | `i = ["final", "stream"]`（`createSessionSubscriptionRegistry`）；`method: "session.execution"`（`createSessionSubscriptionRegistry`）；`return t.length === 0 ? ["final", "stream"] : t`（`normalizeReturnMask`） | confirmed |
| `session.execution` 的事件只有四种，字段按种类不同 | `buildSessionExecutionPayload (bPe)`；`type: "tool_input_delta"`（`buildSessionExecutionPayload`）；`partial_json: e.partialJson`（`buildSessionExecutionPayload`）；`type: "thought_chunk"`（`buildSessionExecutionPayload`） | confirmed |
| `session.stream` 与 `session.execution` 带 is_sidechain 与 anchor_event_id，`session.stream_end` 带 anchor_event_id | `is_sidechain: h`（`createSessionSubscriptionRegistry`）；`anchor_event_id: g`（`createSessionSubscriptionRegistry`）；`method: "session.stream_end"`（`createSessionSubscriptionRegistry`） | confirmed（字段含义依据 `@openduo/protocol` 的 src/notifications.ts 注释） |
| 能力声明写入会话状态；未声明的 stream_end 原因改写为 interrupted | `channel_capabilities: {`（`recordChannelCapabilityDeclaration`）；`acceptStreamEndReasons: W.channel_capabilities?.outbound?.accept_stream_end_reasons`（`createDaemon`）；`_.acceptStreamEndReasons?.includes(m) ? m : "interrupted"`（`createSessionSubscriptionRegistry`）；`reason: Ye.skipped ? "skipped" : "interrupted"`（`createSessionManager`） | confirmed |
| channel.ack 的归档检查、游标校验与索引补建 | `code: -32002`（`createDaemon`）；`message: "Invalid cursor"`（`createDaemon`）；`await II(g, T.session_key)`（`createDaemon`） | confirmed |
| 重启原因文件路径 | `"daemon-restart-reason.json"`（`daemonRestartReasonPath`） | confirmed |
| daemon 认可的文件字段 | `requested_by_agent: r.requested_by_agent === !0`（`claimDaemonRestartReason`）；`wake_targets: o.length > 0 ? o : void 0`（`claimDaemonRestartReason`）；`typeof r.reason == "string" ? r.reason.trim() : ""`（`claimDaemonRestartReason`） | confirmed |
| CLI 解析 -r 与 --wake，agent 会话内无原因时拒绝 | `t.wake.push(s.trim())`（`cli:parseRestartArgs`）；`refusing to restart the daemon without --reason`（`cli:reasonlessRestartRefusal`） | confirmed |
| CLI 按三种结果提示唤醒去向 | `delivered by the daemon once it is up`（`cli:restartWakeReport`）；`so --wake was dropped`（`cli:restartWakeReport`）；`but --wake is durable`（`cli:restartWakeReport`） | confirmed |
| upgrade 的版本缺省为 latest，--wake 可重复 | `version: "latest"`（`cli:parseUpgradeArgs`）；`try: duoduo upgrade --wake my_journal`（`cli:parseUpgradeArgs`） | confirmed |
| upgrade 在渠道适配器停下之后、重新启动之前调用 daemon 重启，默认实例与在运行的具名实例都在范围内；在会话内执行时交给脱离会话的子进程 | `stopped for upgrade`（`cli:runUpgradeChannelPhase`）；`left stopped (was not running before the upgrade)`（`cli:runUpgradeChannelPhase`）；`runningInstances: (l.instances ?? []).filter(y => y.running).map(y => y.name)`（`cli:runUpgradeChannelPhase`）；`}, h), i.wake.length > 0) {`（`cli:runUpgradeCommand`）；`if (!Yot(process.env)) {`（`cli:runUpgradeCommand`） | confirmed；重启闭包由 `cli:runUpgradeCommand` 作为第二个参数传给 `cli:runUpgradeChannelPhase`，后者在停下与重新启动两段之间调用它 |
| CLI 写文件、清理文件、upgrade 只在 daemon 运行时重启并写固定原因、--wake 经 session.notify 投递 | `o && g && await X3(o, g);…await Z3(o, g.requested_at)…await rR(t, e);`（`cli:restartDaemonWithReason`）；`return h.started \|\| await f(), h`（`cli:restartDaemonWithReason`）；`if (JSON.parse(r).requested_at !== t) return`（`cli:clearOwnRestartReasonFile`）；`isServiceLoaded()) && !(await uA(D)).healthy) return;`（`cli:runUpgradeCommand`）；`source: "daemon-restart"`（`cli:notifyRestartWakeTargets`） | confirmed |
| session.notify RPC 把调用方给的 force 与 source 原样交给投递函数 | `P.result = await WN(g, y, v, T, j)`（`createDaemon`） | confirmed |
| daemon 启动时认领一次：先删除再解析，空内容视同无文件 | `await qxe.rm(t, {`（`claimDaemonRestartReason`）；`return i.length === 0 && o.length === 0 ? null : {`（`claimDaemonRestartReason`）；`let m = await Bxe(d)`（`main`）；`"[pid0] restart reason claimed"`（`main`）；`requested_by_agent: m.requested_by_agent`（`main`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 08-restart-reason）：六次启动后文件都被删除，2020 年的旧文件同样被认领，格式错误与空白内容的文件被删除且不留日志，认领日志不含原因正文 |
| 认领结果存入模块级变量，只有非空原因才对外提供 | `Vxe(m), m && ce("[pid0] restart reason claimed", {`（`main`）；`return CO && CO.reason.length > 0 ? CO : void 0`（`getPendingRestartReason`） | confirmed |
| 重启提示块只给跨越重启的渠道会话 | `stage: "out-of-scope"`（`decideRestartHintInjection`）；`stage: "cross-restart"`（`decideRestartHintInjection`）；`Restart reason, given by the caller`（`renderDaemonRestartHint`）；`text: Jxe(t.daemonRestartHint.startedAt, Hxe())`（`buildTransientUserBlocks`） | confirmed |
| 唤醒目标在启动后强制投递，结果只写日志 | `m?.wake_targets?.length && await LRt(d, h, p, m, K)`（`main`）；`source: "daemon-restart"`（`deliverDaemonRestartWakes`）；`force: !0`（`deliverDaemonRestartWakes`）；`Reason given by the caller`（`renderRestartWakeMessage`）；`if (!r.force) {`（`deliverExternalSessionNotify`）；`sourceSessionKey: "external:session.notify"`（`deliverExternalSessionNotify`）；`reason: "forbidden_kind"`（`deliverExternalSessionNotify`）；`resolveIsolatedPlaneKind (LCe)` | confirmed；在v0.8.4 的还原 daemon 上实测（场景 08-restart-reason）：每个目标追加一条来源为 `daemon-restart` 的 `route.deliver`，不存在的目标以 `not_found` 拒绝 |

## 7 Drain 与 turn 控制

一次 drain 只处理会话邮箱顶部的一个窗口。窗口内的事件满足可合并谓词时合成一次引擎调用，否则逐条调用。渠道会话的 Claude 常驻流式连接一次只接纳一个 turn；turn 进行中到达的消息先暂存，在下一次工具调用完成后由 PostToolUse hook 插入当前 turn。推迟的抢占只在三个边界执行。非渠道的 Claude 会话在它启动的后台子代理与主代理的后台 shell 全部结束前不关闭输入流。执行失败统一转成一条用户可见的回复和一条 `agent.error` 事件。

7.1 与 7.2 讲邮箱如何被切成引擎调用，7.3 与 7.4 讲一次调用如何交给引擎执行，7.5 到 7.7 讲调用中途的打断、延续与失败。本节只讲 drain 与 turn 的控制流程；actor 的创建、锁与并发池见第 8 节，Skip 工具的语义见 4.5，每轮瞬时块的内容见 2.3。

### 7.1 循环与单批处理器

drain 分成两层：循环是 `createSessionManager (W0t)` 内一个没有导出名的局部函数，单批处理器是 `drainSessionMailbox (TTe)`；循环每次迭代调用单批处理器一次，单批处理器每次只从邮箱顶部切出一个窗口，窗口外的事件留给下一次迭代（confirmed）。因此多条消息会被分成若干个 turn 处理，这是循环反复调用的结果，而不是一次调用内部拆成多批。循环在 actor 启动时开始运行，actor 结束或会话管理器停止时退出（证据见本节证据表）。

循环的每次迭代按固定顺序做五件事（confirmed）：

1. 对 Codex 以外的引擎，先检查引擎是否正忙：常驻流式连接上有正在执行的 turn、有 Claude CLI 自己发起的 turn（见 7.6），或者插话回调正在执行时，循环停在 `waitForWakeOrIdleTimeout (PZ)` 上等待，日志为 `"[session-manager] drain parked: CLI busy gate"`（`createSessionManager`）。
2. 应用挂起的 `/clear`，读取 job 快照（第 10 节），做指令指纹检查（第 13 节）。
3. 把 actor 置为 active，生成本次可用的工具列表（第 4 节）和插话回调（7.4），按需构造 Codex、Grok、agy、pi 的 adapter（第 3 节）。
4. 调用一次 `drainSessionMailbox (TTe)`。
5. 处理返回值：把出站记录发到总线；引擎被拒绝（`runtime_unavailable` 或 `runtime_mismatch`，见 3.3）时结束 actor，`runtime_refused` 不在其列，按处理了事件对待；本次没有处理任何事件时，job 与 system 会话结束，渠道会话转入空闲（8.4）；处理了事件就立即进入下一次迭代。

单批处理器的一次执行分七步（confirmed），每一步的耗时由 `runTimedDrainPhase (mu)` 记入 drain 记录的 `perf` 字段（见"关键数据结构"）：

1. 取得本会话的 drain 租约文件（8.2），取不到就直接返回。
2. 把 inbox 目录合并进邮箱（`mergeInboxIntoMailbox (iI)`），列出待处理项，清理没有事件 id 的孤项，再重写 `mailbox.md`。
3. 用 `batchDrainItems (eK)` 切出窗口（7.2），同时收集 job 完成回执（10.3）。
4. 逐项解析窗口：循环传入的排除集合里的事件（7.4）记为跳过；已经有回答该事件的出站记录时，直接记为已处理、不再调用模型（`findOutboxRecordByEventId (Th)`）；按 id 读不到正文的事件记为跳过。
5. 依次检查工作目录、runtime 取值是否被拒、引擎可用性、agy 上的 `prompt_mode: override`（v0.9.0 起）和历史所属引擎（3.3）。
6. 调用引擎：可合并时，上下文准备（`prepareDrainTurnContext (VK)`）与引擎调用（`runDrainQueryAndCollectOutboundAttachments (Txt)`）各执行一次；否则逐个事件各执行一次。
7. 写回复、更新 `state.json`、把处理过的邮箱项标记为完成、追加一条 drain 记录（`appendDrainRecord (Yf)`），最后释放租约。

### 7.2 合并窗口与可合并谓词

窗口的切分与是否合并是两个独立的判断：`batchDrainItems (eK)` 决定这一次处理哪些事件，`isMergeableDrainBatch (txt)` 决定这些事件用一次调用还是逐条调用（confirmed）。

窗口从邮箱顶部顺序读取待处理项，job 完成回执不进入窗口（它们作为每轮瞬时块送达，见 10.3），第一项决定窗口的类别（confirmed）。类别由 `classifyDrainBatchClass (xTe)` 给出，共三类：带 `task_id` 的 notify 投递是后台任务通知 `"worker-notify"`，`channel.message` 事件是用户消息 `"regular:human"`，其余事件是 `"regular:system"`。之后遇到三种情况之一就停止：条数达到上限，默认 5 条，后台任务通知窗口不设上限；下一项的类别与窗口不同；相邻两项的时间戳相差超过 180 秒。第三条比较的是相邻两项，而不是窗口首尾，所以间隔都在 180 秒内的一串消息可以组成跨度更长的窗口；某一项没有可解析的时间戳时，窗口剩余部分不再做时间检查。

两个默认值定义在 drain 模块的初始化器里（`YG = 5, XG = 180 * 1e3`（`initMailboxDrainRunnerModule`））；单批处理器只在调用方没有传入 `batchSize`、`mergeWindowMs` 时使用它们，会话管理器调用时不传这两个选项，插话回调也直接使用同一对常量，所以实际生效的总是这两个默认值（confirmed）。

窗口切好之后，只有两类窗口能进入合并键比较（confirmed）：一类是全部为用户消息、且没有空消息或以 `/` 开头的消息（由 `isMergeableChannelMessageBatch (nxt)` 检查，因此斜杠命令总是单独处理），另一类是全部为后台任务通知；少于两个事件或类别混合的窗口一律不合并。进入比较后，窗口内每个事件的合并键必须相同。合并键由 `computeDrainCoalesceKey (ixt)` 拼成三段：回复的主目标会话、回复的扇出目标列表、来源渠道标识；来源渠道标识对 route 事件取 `payload.channel_descriptor_id`，否则取 `source.channel_id`，rpc 或 ws 来源缺少 channel_id 时记为 `<legacy>`，其他来源缺少时取来源类型名。所以同一个目标会话只是合并的必要条件：扇出目标或来源渠道不同的事件仍然逐条调用。

合并成立时，`prepareDrainTurnContext (VK)` 把窗口里的所有事件拼成一段 prompt，每轮瞬时块只生成一次，系统提示与 SDK 配置取自窗口最后一个事件（称为锚点事件）所在渠道的配置；回复只写一次，挂在锚点事件上，窗口里其余事件关联到同一条回复记录（confirmed）。拼接文本由 `renderCoalescedDrainPrompt (tK)` 生成：开头说明这 N 个时间相近的事件作为一次连续更新处理、按从旧到新排列、只回复一次，然后逐个列出每个事件的 `@evt(id)`、类型、时间和正文，正文为空时写 `(empty)`（confirmed）。遥测事件 `sdk_start` 用 `coalesced: Ce.length > 1`（`drainSessionMailbox`）标出这是否是一次合并调用。合并不成立时，每个事件各自生成瞬时块、各自解析渠道配置、各自调用一次引擎；`/compact` 这类 history-control 命令也在这条逐条路径上处理（3.6）。

### 7.3 SDK 适配层

会话用哪个 adapter 由 `createSessionManager (W0t)` 内一个三分支的局部函数决定；Claude 的 adapter `createAgentSdkAdapter (ep)` 把 duoduo 的运行配置转换成 Claude Agent SDK `query()` 的参数，并提供一次性的 `run()` 与常驻的 `createStreamingQuery()` 两种调用方式（confirmed）。

三个分支依次是（confirmed）：会话的 `runtime` 不是 `claude` 时，使用 actor 上唯一的 `adapter` 字段（Codex、Grok、agy、pi 共用这一分支，adapter 的构造见第 3 节），adapter 未构造时返回一个 `run()` 调用即抛错的对象，错误信息写明 `refusing to fall through to Claude`（`createSessionManager`），不会改用 Claude；`runtime` 是 `claude` 但会话来源不是渠道（job 与 system 会话），或 SDK 不支持流式时，每个 turn 调用一次一次性的 `run()`；Claude 渠道会话则惰性创建一个 `streamingAdapter`，它的 `run()` 把 turn 放进常驻连接的队列（7.4）。

Claude adapter 内部有一个把运行配置转换成 SDK options 的构建函数，一次性调用与常驻调用共用它，两种调用最终都调用从 `@anthropic-ai/claude-agent-sdk` 导入的 `query` 函数；差别只在常驻调用总是打开 `includePartialMessages`，一次性调用只在需要流式输出文本时打开（confirmed，`includePartialMessages: !0`（`createAgentSdkAdapter`））。options 的完整字段列在本节末尾的"关键数据结构"里；其中 `systemPrompt` 的取值规则见第 2 节，`permissionMode`、`tools`、`disallowedTools` 见 3.7，`model` 与 `effort` 见 3.4。

构建函数还决定引擎子进程的环境：它复制 daemon 自身的全部环境变量，只删去 `CLAUDECODE`，按是否自动加载附加目录的 `CLAUDE.md` 设置或删除 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD`，无条件设置 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` 与 `CLAUDE_CODE_FORK_SUBAGENT=0`，v0.8.9 起再无条件写入 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`、`DISABLE_TELEMETRY`、`DISABLE_ERROR_REPORTING` 三个 `1`，把 drain 传入的会话键写进 `ALADUO_CALLER_SESSION`（没有传入时删去这个变量），并在设置了 `CLAUDE_CODE_EXECUTABLE` 时把它作为 Claude Code 可执行文件的路径（confirmed，`delete s.CLAUDECODE`（`createAgentSdkAdapter`）、`s.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1", s.CLAUDE_CODE_FORK_SUBAGENT = "0", Object.assign(s, rH), t.callerSession ? s[tu] = t.callerSession : delete s[tu]`（`createAgentSdkAdapter`））。bundle 里只有这一处调用 SDK 的 `query()` 选项构造，一次性的 `run()` 与常驻的 `createStreamingQuery()` 共用它，所以这些设置对渠道、job 与分区的每个 Claude 会话都生效（confirmed）。`CLAUDE_CODE_DISABLE_AUTO_MEMORY` 让 Claude Code 不启用它自己的 auto memory，duoduo 的记忆只走记忆目录（第 12 节）。`CLAUDE_CODE_FORK_SUBAGENT=0` 从 v0.8.6 起设置：按上游 CHANGELOG，Agent SDK 0.3.302 起默认提供 fork 子代理（继承整段对话、总在父会话的模型上运行），这个变量把它关掉，使工具集合与每个 turn 的开销与 v0.8.5 相同。两个变量在 Claude Code 内部的效果都不在本 bundle 内（未证实推测）。v0.8.9 起写入的三个变量来自一个冻结的常量对象，它由 `initAgentSdkAdapterModule (ui)` 调用的一个没有真名的模块初始化器赋值，三个键名与值 `"1"` 在该初始化器里逐字可见（confirmed，静态阅读）；按上游 CHANGELOG，它们关掉 Claude Code 的遥测、错误上报与非必要网络流量，此前用官方 Claude 登录的宿主默认开着遥测；这三个变量写在复制来的环境上，会话加载的 Claude 设置文件的 `env` 里同名的键仍然生效（CHANGELOG 原文，未证实推测：设置文件的优先级在 Claude Code 内部）。cli 也有一份同样内容的常量（v0.8.9 新增），它在 cli 里的用途本文没有核对。

`ALADUO_CALLER_SESSION` 在其余四个引擎上同样设置：会话管理器构造 Codex、Grok、agy 与 pi 的适配器时都把会话键放进它们的 `env` 参数（confirmed，`sandbox: PS(), env: { [tu]: $ },`（`createSessionManager`）），常量本身由 `initCallerSessionEnvModule (XP)` 定义；`main (nIt)` 启动时从 daemon 自己的环境里删去这个变量，避免 daemon 从某个会话的 shell 里启动时把那个会话键传给所有引擎进程（删除动作 confirmed，`delete process.env[tu]`（`main`）；动机为未证实推测）。引擎内运行的命令据此知道自己是从哪个会话发出的，例如 `duoduo session notify` 把它作为 `session.notify` 的 `caller_session` 参数发出（附录 B）。

一次性 `run()` 在 abort 信号触发后等待 `ALADUO_ABORT_CLOSE_TIMEOUT_MS`（默认 10 秒）再强制关闭 query，它另外注册一个 Skip 的 PreToolUse hook（4.5）。

adapter 之外还有一层调用包装 `runDrainTurnWithResumeFallback (Cxt)`，由 `runDrainQueryAndCollectOutboundAttachments (Txt)` 调用：带 resume 的调用失败时，包装层重新生成 prompt、去掉 resume 再调用一次，并在结果上标记 `usedFallback` 与 `resumeError`；abort、turn 中断、prompt 未被接纳这三类错误不重试，直接抛出（confirmed）。drain 收到带这个标记的结果时只追加一条 `agent.error`（7.7，confirmed）。

### 7.4 常驻流式会话：单 turn 准入与插话

渠道会话的 Claude 引擎在多个 turn 之间复用同一个 SDK 流式 query：query 的输入是一个由队列驱动的 async generator，一次只放行一个 turn；turn 进行中到达的消息不另开 turn，而是暂存为 `pendingSteer`，在下一次工具调用完成后由 PostToolUse hook 作为附加上下文插入当前 turn；没有机会插入时，消息退回 inbox，成为下一个 turn（confirmed）。这套机制在 `createClaudeStreamingSessionFactory (lCe)` 与 `createSessionManager (W0t)` 中实现。

复用有明确的条件，不满足就重建（confirmed）。工厂返回的 `ensureStreamingSession` 只在四个条件同时成立时复用现有连接：连接未关闭；未被标记重建；配置签名相同；已有 turn 被接纳，或者 resume 的会话 id 没变。配置签名由 `computeStreamingConfigSignature (TZ)` 计算，是 cwd、settingSources、persistSession、permissionMode、allowedTools、disallowedTools、tools、additionalDirectories、autoloadAdditionalDirectoryClaudeMd 这九项，加上两个计算键的 JSON 串：`claudeDelivery` 记录上下文窗口的投递档位，`impliedModel` 只在上下文需求记录了模型来源（`modelOrigin`）时记录模型名、否则为 null。推理力度不在签名里：复用现有连接时，如果本次请求的力度与连接上次应用的不同，就通过 query 的 `applyFlagSettings` 直接改到现有连接上，不重建连接（`effortLevel: d`（`createClaudeStreamingSessionFactory`））。

不能复用时，工厂先写一条 `[kv-cache] respawn:` 审计日志说明原因（签名不同时附带由 `diffStreamingConfigSignature (jN)` 算出的差异列表），再用 `teardownStreamingSession (Ip)` 关闭旧连接、创建新连接，`streamingGeneration` 加一（confirmed）。连接被标记重建的来源有五个：指令漂移（第 13 节）；压缩后记忆板哈希变化；模型切换被 SDK 拒绝，来自 `/model` 命令或建连时的模型核对；turn 在 prompt 被接纳前出错或被中止；流式循环意外退出。各来源的代码见证据表。

单 turn 准入由输入 generator 执行（confirmed）。generator 每次从队列（`initAbortableAsyncQueueModule (sCe)` 定义的队列类）取出一个 turn，如果另一个 turn 仍是当前 turn，就用 `AgentSdkPromptNotAcceptedAbortError (Vr)` 拒绝新 turn，否则把它设为 `currentTurn` 并逐块输出它的 prompt。turn 的 `accepted` 在 SDK 发出 `system/init` 时置真，它只表示 prompt 已被 SDK 接纳。正常情况下 7.1 的忙检查已经阻止第二个 drain turn 入队，这里的拒绝处理竞争情况；被拒绝的事件留在邮箱里等下一次 drain（7.7）。

插话从唤醒开始，分四步完成（confirmed）：

1. **唤醒。**actor 没有停在等待上（没有 `wakeResolver`；停在等待上时唤醒只结束等待，见 8.4），唤醒的抢占档位为 `allow`，actor 上有已被接纳的 Claude turn（或非 Claude 引擎报告有活动 turn），插话回调存在且没有正在执行时，唤醒函数不打断 turn：它先设置 `pendingWake` 与 `admissionInProgress`，再运行插话回调，回调结束后调用 `wakeResolver`（`"[session-manager] wake: admitting to live streaming session"`（`createSessionManager`））。
2. **切窗口。**插话回调自己合并 inbox、列出待处理项，用 7.2 的同一对常量切一个窗口；窗口里已在 actor 的 `inflightEventIds` 集合中的事件（正在运行的 drain 已经取走）和已有回复的事件不再认领，其余事件由 `prepareDrainTurnContext (VK)` 生成合并后的文本。
3. **暂存。**对 Claude 会话，只有六个条件同时成立时才暂存：当前 turn 已被接纳；当前 turn 没有调用过 Skip；新消息不带附件；这批事件里至少有一条用户消息；当前 turn 不是只由没有用户消息的事件启动的；文本非空。已有同一 turn 下未结算的 `pendingSteer` 时，把文本和事件 id 追加进去；actor 上还没有 `pendingSteer` 时新建一个；两种情况都把认领的事件 id 加入 `inflightEventIds`。条件不成立，或者已有的 `pendingSteer` 已结算、属于另一个 turn 时，回调不暂存，这批消息由下一次 drain 作为新 turn 处理：唤醒函数在运行回调之前已经设置了 `pendingWake`，回调自己也会调用 `wakeResolver`。常驻连接已经关闭时，回调直接返回（`if (!xl \|\| xl.closed) return;`（`createSessionManager`））。
4. **注入。**常驻 query 的 PostToolUse hook（matcher 为 `*`）在每次工具调用完成后检查 `pendingSteer`：完成的是子代理的工具调用（hook 输入带 `agent_id`）时直接返回空结果，暂存的消息继续等主代理的下一次工具调用或 turn 结束，不会被注入子代理的上下文；当前 turn 已调用 Skip，或者 CLI 自己发起的 turn 已调用 Skip 时，同样返回空结果；否则取走 `pendingSteer`、标记已结算、把对应邮箱项标记完成、释放认领的 id，并以 `hookSpecificOutput.additionalContext` 返回暂存的文本（`"[session-manager] steer hook: injected interjection mid-turn"`（`createClaudeStreamingSessionFactory`））。

`inflightEventIds` 在插话与 drain 之间双向使用（confirmed）。drain 切出窗口后，通过 `onBatchContext` 回调把窗口的事件 id 加入这个集合，插话回调因此不会认领正在处理的事件（上面第 2 步）。反过来，循环每次调用单批处理器时把集合当时的快照作为排除集合传入（`excludeEventIds: uCe(w)`（`createSessionManager`）），单批处理器跳过其中的事件；这个快照在调用开始时只取一次，所以已经在运行的 drain 看不到之后才被插话认领的事件。每次 drain 结束时，循环清空这个集合，只有插话回调仍在执行时保留（`w.admissionInProgress || w.inflightEventIds.clear()`（`createSessionManager`）），因此下一次 drain 实际排除的是 drain 结束时仍在进行的插话所认领的事件。

暂存的消息如果等不到下一次工具调用，就退回邮箱成为新 turn，不会丢失（confirmed）。退回分两种情况：

- turn 结束时没有再调用工具：流式循环在把 result 交给 drain 之前调用 `pendingSteer` 自带的 `enqueueAsNewTurn`，它把原始邮箱行重新写入 inbox（`"[session-manager] steer fallback requeued to inbox (turn ended undelivered)"`（`createSessionManager`））。
- 流式 query 本身结束：流式循环先把连接标记为关闭，然后在收尾代码里直接把原始邮箱行写回 inbox（`"[session-manager] steer fallback requeued to inbox (stream closed)"`（`createClaudeStreamingSessionFactory`））。

两条路径都把原邮箱项标记完成、释放认领、设置 `pendingWake`。

Codex、Grok、agy 与 pi 不走 `pendingSteer`，插话回调直接调用 adapter 的 `steerActiveTurn`，由各引擎的原生接口把文本插入正在执行的 turn（confirmed）：Codex 发送带 `expectedTurnId` 的 `turn/steer` 请求，Grok 调用 ACP 扩展方法 `interject`，agy（v0.9.0）在同一个 ACP 会话上再发一个 `session/prompt`，并把它的应答并入这一轮的 prompt 列表，这一轮在插话开始之后观察到 Skip 时不再插话（`if (!p || N?.id !== C || !N.accepting || N.skipObserved && !R) return !1;`（`createAgyAcpAdapter`）），pi 向 worker 发送 "steer" 帧并等待 "steer_result" 回复（pi-worker.js 字面量）。前提与 Claude 相近：活动 turn 已经调用过 Skip（读不到会话状态时按已调用处理）、这批事件里没有用户消息、当前 turn 只由没有用户消息的事件启动、文本为空，这四种情况都不插话，并记一条日志（`"[session-manager] admission callback: codex steer not attempted, redraining"`（`createSessionManager`））。与 Claude 不同的是，附件随插话一起交给 adapter。插话成功就把邮箱项标记完成；失败或不满足前提时，这批消息由下一次 drain 作为新 turn 处理。

### 7.5 抢占边界

抢占请求来自唤醒时携带的抢占档位；`requestBoundaryAwarePreempt (Ix)` 根据会话当前的状态决定立即中断还是推迟，推迟的中断只在三个边界执行：prompt 被 SDK 接纳时、下一次 `tool_use` 开始时、在途的工具调用全部返回时（confirmed）。

外部消息的抢占档位由 `resolvePreemptFromCommandText (FZ)` 按文本决定：不以 `/` 开头的普通消息为 `allow`，首词为 `/cancel` 的为 `force`，其他斜杠命令为 `never`；`channel.ingress` 与 `channel.command` 在消息入邮箱后以这个档位发出唤醒（confirmed）。从其他会话路由过来的事件，调用方没有指定档位时，notify、`job.complete`、`job.fail` 三类为 `never`，其余为 `allow`（`"job.fail" ? "never" : "allow"`（`deliverRouteEventToSession`））。daemon 内部发起的唤醒，例如启动时的恢复、收尾再校验（8.5）和空闲压缩（8.4），都使用 `never`。

唤醒函数对正在运行的 actor 按档位处理（confirmed）：`allow` 先尝试插话（7.4），插话不可用时改为软抢占；`force` 请求立即抢占；`never` 只记下 `pendingWake`。只有 actor 处于 active 且有 abort 控制器时才发出抢占请求（`Ix(Q, "soft", ee, "preempt")`（`createSessionManager`））；三种档位最后都设置 `pendingWake`，保证当前 drain 结束后立即再处理一次邮箱。`requestBoundaryAwarePreempt (Ix)` 的判断分两类会话：

| 会话状态 | 条件 | 结果 |
|---|---|---|
| 有常驻 Claude query | 当前 turn 尚未被接纳 | 推迟到 SDK 接纳 prompt（`defer_accept`） |
| 有常驻 Claude query | 其他情况 | 立即调用 `query.interrupt()` |
| 无常驻 query | 没有 abort 控制器或已中止 | 不做任何事（`noop`） |
| 无常驻 query | 软抢占且模型正在输出文本 | 推迟到下一次 tool_use 开始（`defer_tool_use`） |
| 无常驻 query | 软抢占且有在途工具调用 | 推迟到在途工具调用全部返回（`defer_tool_result`） |
| 无常驻 query | 其他情况，包括立即抢占 | 立即中止 abort 控制器 |

这个函数还接受一个由调用方指定边界的参数，唤醒函数也会把唤醒事件里的 `preemptBoundary` 传给它，但 daemon 中发出 `session.wake` 的五处代码都不带这个字段，所以按指定边界推迟的分支目前不会被走到（confirmed）。有常驻 query 时，判断不看抢占档位本身，所以一个 `allow` 消息在插话不可用而当前 turn 已被接纳时（例如上一次插话回调还没结束），会立即中断当前 turn（confirmed，依据是 query 分支不读取档位参数）。

推迟的抢占只记下 `pendingPreempt`、边界和原因，由后续事件执行（confirmed）。`tool_use` 到达且边界为 tool_use 时，或者 `tool_result` 到达、边界为 tool_result 且在途工具调用已经清空时，执行事件回调调用 `triggerDeferredPreempt (v3)`：有常驻 query 时中断 query，否则以记下的原因中止 abort 控制器。accept 边界由流式循环在收到 `system/init` 时执行，它直接调用 `interruptActorQuery (oM)`。

用户的 `/cancel` 是网关直接执行的命令（6.2），网关调用会话管理器的 `interruptSession`，它按会话有没有常驻连接分两种处理（confirmed）。Claude 渠道会话有常驻连接时，`/cancel` 不经过上表，整条连接被拆除（`await Gp(I, "cancel-interrupt", "user-cancel")`（`createSessionManager`））；其他会话以 `immediate` 调用 `requestBoundaryAwarePreempt (Ix)`，立即中止 abort 控制器，即上表最后一行；会话没有正在运行的调用时，`interruptSession` 直接返回 `idle`。

`/cancel` 拆除 Claude 常驻连接后，下一个 turn 的第一条消息前会加上一段中断说明 `[Request interrupted by user]`（confirmed）。`teardownStreamingSession (Ip)` 调用 `recordPendingInterruptMarker (xRt)`，后者只在调用方传入中止原因时把说明记到 actor 的 `pendingInterruptMarker` 上；daemon 中拆除连接的五处调用只有 `/cancel` 传入原因 `user-cancel`，连接不能复用时的重建、空闲回收、drain 循环结束和 `/clear` 都不传，因此不记说明，`/clear` 还会清除已记下的说明。

常驻连接的 `run()` 在 turn 入队前调用 `prependPendingInterruptMarker (aCe)`，它把说明加在这个 turn 第一条消息的前面，然后清除说明。说明文字由 `selectInterruptMarkerText (ad)` 选择：原因为 `user-cancel` 时是上面这段；其他原因且有在途工具调用时是一段 `[Tool call did not complete: ...]`，说明 turn 是为了投递后面的消息而结束的，工具调用没有被拒绝，需要时可以重新执行。Claude 常驻连接上只有 `/cancel` 会记下说明，所以第二段文字不会出现在 Claude 会话里。Codex、Grok 与 agy 的适配器在一次调用因用户取消或抢占而中止时用同一个函数选择说明，加在下一次调用的 prompt 前；pi worker 用一份相同的选择逻辑，在中止的运行结束后把说明作为一条自定义消息追加进 pi 会话（2.3）。被中断的 turn 如何收尾见 7.7。

### 7.6 后台会话保持输入通道

duoduo 按会话类型处理 Claude 后台子代理与后台 shell 的迟到结果：非渠道会话的一次性 `run()` 收到结果后继续保持输入流，直到它跟踪的后台任务全部结束；渠道会话的常驻连接本来不关闭，后台任务完成时由 Claude CLI 自己发起一个 turn，duoduo 把这个 turn 的结果直接写成出站记录（confirmed）。需要这样处理，是因为子代理可能在主 turn 返回结果之后才结束，而它结束后的续写仍要经过同一个 Claude CLI 进程。

非渠道会话由 drain 传入的开关控制，只对 Claude 引擎、非渠道来源的会话打开（`holdInputOpenForBackgroundAgents: w.runtime === "claude" && w.origin !== "channel"`（`createSessionManager`））（confirmed）。开关打开时，Claude adapter 把 prompt 换成一个 generator，它输出 prompt 之后等待一个释放信号。adapter 从 SDK 的 `task_started` 消息里登记后台任务 id 及其种类，收到对应的 `task_notification` 时移除。v0.9.0 起登记范围包括主代理自己启动的后台 shell（`local_bash` 类型），子代理启动的后台 shell（`owned_by_subagent` 为真）不登记；其余带类型或子代理类型的任务记为 `agent`（`ae === "local_bash" ? ke || j.set(ee.task_id, "local_bash")`（`createAgentSdkAdapter`）；`ke = ee.owned_by_subagent === !0;`（`createAgentSdkAdapter`））。v0.8.10 及以前所有 `local_bash` 任务都不登记，输入流在结果之后就关闭；按上游 CHANGELOG，这会让后台 shell 结束后的续写里的进程内 MCP 调用（Notify、ManageJob 等）以 "tool call was interrupted" 失败（未证实推测：失败发生在 Claude Code 内，未实测）。释放需要两个条件同时成立：已经收到 result，且登记的任务集合为空（`C && j.size === 0`（`createAgentSdkAdapter`））。为防止无限等待，收到 result 之后如果 SDK 持续没有新消息超过 `ALADUO_HOLD_INPUT_IDLE_TIMEOUT_MS`（默认 600000 毫秒，即 10 分钟），看门狗强制释放并写一条警告；只要还有登记的后台 shell 在运行，看门狗就不启动，所以一个长时间运行的后台 shell 会让输入流一直保持到它结束（`C && !Z() && (K = setTimeout(() => {`（`createAgentSdkAdapter`））（confirmed）。警告文字说明，这时仍在运行的后台任务续写时发起的进程内 MCP 调用可能失败。

渠道会话的处理分三部分（confirmed）。第一，SDK 的 `task_notification` 系统消息以 `completion_owner: "claude-cli"` 写入事件日志，并且只写日志、不进邮箱、不唤醒会话（`"[route] wal-only route event (no mailbox, no wake)"`（`deliverRouteEventToSession`））。第二，CLI 在没有 drain turn 的情况下自己开始一个 turn 时，流式循环把它记为 `cliTurnTentative`；这个 turn 的 result 带有 task-notification 来源时，duoduo 把结果文本连同待发附件直接写成出站记录，追加一条 `origin: "cli-turn"` 的 drain 记录，并唤醒会话（`"[completion-owner] settled CLI completion turn"`（`createClaudeStreamingSessionFactory`））。如果某个 drain turn 恰好被并入了这个 CLI turn，这个 drain turn 以"prompt 未被接纳"错误作废（7.7 表第二行），它的事件留在邮箱重新 drain。第三，Grok 引擎也有对应的处理：Grok 在 drain 之外产生的 turn 由 adapter 回调写成出站记录（失败日志见证据表）。

### 7.7 失败收敛

引擎调用抛出的错误分四类收尾：turn 被中断、prompt 未被接纳、其余 abort 类错误各有固定的邮箱处理方式，其他错误一律交给 `handleDrainError (ZA)`，它给用户写一条 `[duoduo:drain-error]` 回复、向事件日志追加一条 `agent.error`；随后 `drainSessionMailbox (TTe)` 重新抛出原错误，由 drain 循环写入 `state.json` 的 `last_error` 并结束 actor（confirmed）。合并路径和逐条路径各有一组相同的判断，按下表顺序匹配：

| 错误 | 判定函数 | 邮箱项 | 其他处理 |
|---|---|---|---|
| `AgentSdkTurnInterruptedError (Gn)`：turn 被中断（已被接纳，或者未被接纳但有挂起的 `/clear`） | `isAgentSdkTurnInterruptedError (iC)` | 标记为已处理 | drain 以 cancelled 返回 |
| `AgentSdkPromptNotAcceptedAbortError (Vr)`：prompt 未被接纳 | `isAgentSdkPromptNotAcceptedAbortError (oC)` | 不标记，留在邮箱 | 下一次 drain 重试 |
| 其他 abort 类错误 | `isAbortLikeError (lS)` | 标记为已处理 | 被打断的 prompt 写入 `state.json` 的 `pending_interrupted_context`，下一个 turn 作为每轮瞬时块注入（2.3） |
| 其余错误 | — | 不标记。错误回复挂在锚点事件上，下一次 drain 按"已有回复"把锚点事件记为已处理（7.1）；合并路径上窗口里的其他事件没有回复记录，逐条路径上出错事件之后的事件还没有执行，它们在下一次 drain 中重新送给引擎；例外是 turn 期间发生过插话时，这些事件可能已被插话回调标记完成，不再重送（8.2） | `handleDrainError (ZA)`，阶段为 `sdk_turn` |

引擎调用正常返回、但 abort 信号已经触发时，按第三行处理（confirmed）。被打断的 prompt 在 `pending_interrupted_context` 里去重后保存，多条之间用分隔标记隔开；会话上有待处理的 Skip 回退记录时不保存（去重合并由 `mergeInterruptedContextTexts (Kkt)` 完成，写入由 `setPendingInterruptedContext (Ykt)` 完成，`await Ykt(e, t, Kkt(_e, re ? I : void 0))`（`drainSessionMailbox`））。第四行的错误会使 actor 结束，留在邮箱里的事件要等下一次唤醒（新消息到达，或 daemon 重启后的恢复）才会再被 drain，因为 8.5 的收尾再校验只比较 inbox，不看邮箱（confirmed，`if (!g.has(_)) return "fresh";`（`createJobSessionFinalizer`））。

`handleDrainError (ZA)` 在调用方没有提供回复文本时，以"[duoduo:drain-error] agent turn failed at <阶段名>"开头，接着是错误信息（超过 4000 字符时截断）和 `renderDrainErrorRuntimeHint (bxt)` 生成的排查建议；回复挂在锚点事件上，来源为空闲压缩的事件例外，只写事件日志（confirmed）。随后它追加一条 `agent.error` 事件，载荷含阶段与错误信息；这两次写入各自失败时只记日志。

除 `sdk_turn` 外，交给它的阶段还有非渠道会话的 `workspace_unavailable`、`runtime_refused`、`runtime_unavailable`、`runtime_mismatch`，这四种由调用方提供各自的说明文字作为回复（confirmed）。v0.9.0 起 `runtime_refused` 有两个来源：runtime 取值本身被拒，以及会话的 runtime 是 `agy` 而这一批里某个事件的有效配置（job 另看自己的 SDK 配置）带 `prompt_mode: override`；后者在引擎可用性检查之后、历史所属引擎检查之前逐个事件判断，说明文字是 agy 不能替换系统提示的那句拒绝加 "Request was not executed."，记录后缀为 `runtime_refused=agy_prompt_override`（`noteSuffix: "runtime_refused=agy_prompt_override"`（`drainSessionMailbox`）；判断函数 `isAgyPromptOverrideRefused (_c)`）（confirmed；规则本身见 3.3、3.5）。渠道会话遇到这四种情况时不经过它：说明文字作为普通回复写出，事件标记为已处理，drain 返回拒绝阶段（3.3）；其中来源为空闲压缩的事件仍交给它，只写事件日志（`refusedStage: Ue`（`drainSessionMailbox`））。

另一个阶段是 `context_profile`：drain 在调用引擎之前，先由 `resolveDrainContextProfileOrRefuse (Akt)` 解析 Claude 的模型上下文配置，即配置层里的 `claude.model_profiles` 条目（3.4），解析结果作为调用参数传给引擎（confirmed）。解析失败时，它以阶段 `context_profile` 调用 `handleDrainError (ZA)`，随后重新抛出原错误，turn 不会开始；它提供的回复文字说明 turn 在开始前被拒绝，附上原错误信息（其中写明出错的配置层），并列出三个配置层对应的文件：global 为 `kernel/config/runtime.md`，kind 为 `kernel/config/<kind>.md`，instance 为渠道描述文件或 job 文件（confirmed，`stage: "context_profile"`（`resolveDrainContextProfileOrRefuse`））。

错误抛回 drain 循环后，循环把 `last_error`（含 `message` 与 `at`）写入 `state.json` 并结束 actor；之后任何一次成功处理了事件的 drain 会清除这个字段（confirmed，`last_error: {`（`createSessionManager`））。去掉 resume 重试（7.3）成功时，drain 不给用户写回复，只追加一条阶段为 `stage: "resume"`（`drainSessionMailbox`）的 `agent.error` 事件（confirmed）。

`renderDrainErrorRuntimeHint (bxt)` 的建议分两组（confirmed）。错误信息表明引擎进程退出或无法启动时，按引擎给出不同的处理：Codex、Grok 与 agy（v0.9.0）提示检查对应 CLI 的安装与登录后重启 daemon（agy 的说法是在交互式 `agy` 会话里登录一次，缓存的凭据过期也会导致进程退出），pi 与 Claude 提示重装 duoduo，因为 pi 内嵌在包里、Claude Code 的原生二进制随 SDK 的可选依赖安装。其他错误被视为来自模型端点：Codex、Grok、agy、pi 四个分支说明错误原文来自对应后端（agy 分支说 agy 以它缓存的凭据所属的账号运行，`"agy runs under the account its cached credentials belong to"`（`renderDrainErrorRuntimeHint`）），并指出 `.env` 里的思考相关开关只对 Claude 有效；Claude 分支建议第三方兼容端点在 `~/.config/duoduo/.env` 设置 `DISABLE_ADAPTIVE`、`DISABLE_THINKING`、`DISABLE_INTERLEAVED_THINKING`、`MAX_THINKING_TOKENS`。会话处于 `/model` 覆盖状态时，端点错误的建议前另加一段，说明被拒绝的可能是这个模型 id，可以用 `/model reset` 恢复引擎默认值。daemon 中除这段提示文字外没有读取这四个变量的代码；它们能到达 Claude Code 子进程，是因为 adapter 把 daemon 的全部环境变量传给了子进程（7.3）；Claude Code 是否按它们关闭思考输出不在 bundle 内，属未证实推测。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| drain 循环是 `createSessionManager` 内的局部函数，actor 启动时开始，actor 结束或管理器停止时退出 | `he.drainPromise = F(he)`（`createSessionManager`）；`for (; w.status !== "ended" && P;)`（`createSessionManager`） | confirmed |
| 每次迭代调用一次单批处理器 | `Gt = await TTe(t, $, {`（`createSessionManager`）；`drainSessionMailbox (TTe)` | confirmed |
| Codex 以外的引擎在 CLI 忙或插话进行中时暂停 drain | `"[session-manager] drain parked: CLI busy gate"`（`createSessionManager`）；`waitForWakeOrIdleTimeout (PZ)` | confirmed |
| 引擎拒绝时 actor 结束；无事可做时 job/system 会话结束 | `"[session-manager] runtime refusal, ending actor"`（`createSessionManager`）；`"[session-manager] job/system session drain complete, exiting"`（`createSessionManager`） | confirmed |
| 单批处理器依次合并 inbox、解析、清理孤项、重写邮箱文件，再切窗口 | `mergeInboxIntoMailbox (iI)`；`listMailboxPendingItems (Sv)`；`removeOrphanMailboxItemFiles (yce)`；`orphan_cleanup=`（`drainSessionMailbox`）；`renderSessionMailboxFile (nT)`；`batchDrainItems (eK)` | confirmed |
| 排除集合里的事件跳过；已有回复的事件直接记为已处理，不再调用模型 | `if (n.excludeEventIds?.has(re)) {`（`drainSessionMailbox`）；`"outbox_lookup_ms"`（`drainSessionMailbox`）；`findOutboxRecordByEventId (Th)` | confirmed |
| 各阶段耗时记入 perf | `runTimedDrainPhase (mu)`；`"mailbox_merge_ms"`（`drainSessionMailbox`） | confirmed |
| 窗口默认 5 条、相邻间隔 180 秒，调用方不传时生效 | `YG = 5, XG = 180 * 1e3`（`initMailboxDrainRunnerModule`）；`n.batchSize ?? YG`（`drainSessionMailbox`）；`n.mergeWindowMs ?? XG`（`drainSessionMailbox`） | confirmed |
| 窗口停止条件：条数、类别变化、相邻时间差；后台任务通知窗口不限条数；job 回执不进窗口；时间戳缺失后不再做时间检查 | `u = () => Vxt(a) ? Number.POSITIVE_INFINITY : n.fallbackBatchSize`（`batchDrainItems`）；`if (xTe(l) !== a) break;`（`batchDrainItems`）；`if (Math.abs(d - o) > n.mergeWindowMs) break;`（`batchDrainItems`）；`if (l && ATe(l) !== null) continue;`（`batchDrainItems`）；`s = !1, i.push(u);`（`batchDrainItems`） | confirmed |
| 三个窗口类别 | `return e ? EPe(e) ? "worker-notify" : gD(e) ? qxt : zK : zK`（`classifyDrainBatchClass`）；`ext = "regular:human", KG = "regular:system"`（`initMailboxDrainRunnerModule`）；`isWorkerTaskNotifyDelivery (EPe)` | confirmed |
| 只有全为用户消息或全为后台任务通知的窗口进入合并键比较；用户消息不得为空或以斜杠开头；合并键全同 | `e.length < 2 ? !1`（`isMergeableDrainBatch`）；`e.every(r => Ek(r.event)) ? nxt(e, t) : !1`（`isMergeableDrainBatch`）；`r.startsWith("/")`（`isMergeableChannelMessageBatch`）；`return n.size === 1`（`hasUniformDrainCoalesceKey`） | confirmed |
| 合并键含主目标、扇出目标与来源渠道 | `primaryTargetSessionKey: r`（`computeDrainCoalesceKey`）；`payload?.channel_descriptor_id`（`resolveEventSourceChannelId`）；`"<legacy>"`（`resolveEventSourceChannelId`） | confirmed |
| 合并时一次上下文准备、一次调用；锚点是窗口最后一个事件，其余事件关联到同一条回复 | `if (Bxt(Ce, t)) {`（`drainSessionMailbox`）；`let u = r[r.length - 1]`（`prepareDrainTurnContext`）；`Ue.slice(0, -1)`（`drainSessionMailbox`）；`coalesced: Ce.length > 1`（`drainSessionMailbox`） | confirmed |
| 合并 prompt 的文字格式（事件数、从旧到新、"只回复一次"、逐条 `@evt`、空正文写 `(empty)`） | `renderCoalescedDrainPrompt (tK)`；`b = Zxt(r)`（`prepareDrainTurnContext`）；`"Events are ordered from oldest to newest. Reply once."`（`renderCoalescedDrainPrompt`）；`t.push(r.prompt || "(empty)")`（`renderCoalescedDrainPrompt`） | confirmed |
| 非 Claude 引擎的 adapter 缺失时抛错，不改用 Claude | `refusing to fall through to Claude`（`createSessionManager`） | confirmed |
| Claude adapter 两种调用方式都调用 SDK 的 query，常驻方式总是打开部分消息流 | `query: Ebe({`（`createAgentSdkAdapter`）；`includePartialMessages: !0`（`createAgentSdkAdapter`） | confirmed |
| 引擎子进程继承 daemon 的环境变量，可执行文件路径可由环境变量指定 | `delete s.CLAUDECODE`（`createAgentSdkAdapter`）；`r.pathToClaudeCodeExecutable = a`（`createAgentSdkAdapter`） | confirmed |
| 每个 Claude 会话的子进程环境都设 `CLAUDE_CODE_FORK_SUBAGENT=0`（v0.8.6 起）；它在 Claude Code 里关掉 fork 子代理，是 CHANGELOG 的说法 | `s.CLAUDE_CODE_FORK_SUBAGENT = "0"`（`createAgentSdkAdapter`） | 设置本身 confirmed；在 Claude Code 内的效果未证实推测 |
| 一次性调用在 abort 后等待默认 10 秒再强制关闭 | `Mbe(process.env.ALADUO_ABORT_CLOSE_TIMEOUT_MS, 1e4)`（`createAgentSdkAdapter`）；`parsePositiveMsEnv (Mbe)` | confirmed |
| 引擎调用经过一层包装函数 | `runDrainTurnWithResumeFallback (Cxt)`；`let i = await Cxt(e, t, n, r)`（`runDrainQueryAndCollectOutboundAttachments`） | confirmed |
| 包装函数在 resume 调用失败时重新生成 prompt、去掉 resume 重试一次，abort、中断、未接纳三类错误除外，结果带 usedFallback 与 resumeError | `if (sy(T) || DS(T) || MS(T)) throw T; if (y && (y.flush()`（`runDrainTurnWithResumeFallback`）；`z = await n.run(M(q));`（`runDrainTurnWithResumeFallback`）；`resumeError: C instanceof Error ? C.message : String(C)`（`runDrainTurnWithResumeFallback`） | confirmed |
| drain 对 usedFallback 结果只追加 agent.error | `if (Ht.usedFallback && Ht.resumeError) {`（`drainSessionMailbox`）；`stage: "resume"`（`drainSessionMailbox`） | confirmed |
| 常驻连接按配置签名复用，签名含九个字段与两个计算键 | `u.streamingState.configSignature === p`（`createClaudeStreamingSessionFactory`）；`u.streamingState.initialSessionId === m`（`createClaudeStreamingSessionFactory`）；`computeStreamingConfigSignature (TZ)`；`[QPe]: r`（`computeStreamingConfigSignature`）；`MN = "claudeDelivery", QPe = "impliedModel"`（`initInstructionsFingerprintModule`） | confirmed |
| 连接被标记重建的五个来源 | `reason: "instructions-drift"`（`createSessionManager`）；`reason: "board-refresh(B4)"`（`createSessionManager`）；`flagStreamRecreationOnModelReject (zN)`；`reason: "model-apply-rejected"`（`flagStreamRecreationOnModelReject`）；`reason: "live-command"`（`createSessionManager`）；`reason: "spawn-reconcile"`（`createClaudeStreamingSessionFactory`）；`new Gn("SDK turn cancelled before prompt acceptance")`（`createClaudeStreamingSessionFactory`）；`"[kv-cache] streaming loop exited unexpectedly (closed)"`（`createClaudeStreamingSessionFactory`） | confirmed |
| 推理力度不在签名里，复用连接时直接应用到现有连接 | `effortLevel: d`（`createClaudeStreamingSessionFactory`）；`"[session-manager] failed to apply drain effort to the live session"`（`createClaudeStreamingSessionFactory`） | confirmed |
| 不能复用时写审计日志并重建连接 | `"[kv-cache] respawn: signature-mismatch"`（`createClaudeStreamingSessionFactory`）；`"[kv-cache] respawn: resume-sessionid-change"`（`createClaudeStreamingSessionFactory`）；`diffStreamingConfigSignature (jN)`；`teardownStreamingSession (Ip)` | confirmed |
| 槽位被占时拒绝新 turn；accepted 在 init 时置真 | `G.reject(new Vr("Streaming slot occupied — prompt not yielded; retry after the occupant settles"))`（`createClaudeStreamingSessionFactory`）；`E.hasAcceptedTurn = !0, F.accepted = !0`（`createClaudeStreamingSessionFactory`）；`AgentSdkPromptNotAcceptedAbortError (Vr)` | confirmed |
| actor 停在等待上时唤醒只结束等待；否则 `allow` 唤醒在有活动 turn 时先设置 pendingWake，再运行插话回调，结束后调用 wakeResolver | `"[session-manager] wake delivered to idle actor"`（`createSessionManager`）；`W.pendingWake = !0, W.admissionInProgress = !0;`（`createSessionManager`）；`"[session-manager] wake: admitting to live streaming session"`（`createSessionManager`）；`w.admissionCallback = async () => {`（`createSessionManager`） | confirmed |
| 插话回调用同一对常量切窗口，跳过在途与已有回复的事件 | `fallbackBatchSize: YG`（`createSessionManager`）；`if (w.inflightEventIds.has(At.eventId)) {`（`createSessionManager`） | confirmed |
| Claude 插话的六个前提与暂存、追加；只向同一 turn 下未结算的 pendingSteer 追加 | `!!Jn && Jn.accepted && !Jn.skipCalled && !Xs && !Wn.isNotifyOnly && !w.liveTurnNotifyOnly && Na.length > 0`（`createSessionManager`）；`isNotifyOnly: g && !y`（`prepareDrainTurnContext`）；`if (pt && !pt.settled && pt.spawningTurn === ga) {`（`createSessionManager`）；`"[session-manager] admission callback: parked claude steer"`（`createSessionManager`）；`"[session-manager] admission callback: appended claude steer"`（`createSessionManager`） | confirmed |
| 不暂存时回调调用 wakeResolver | `w.pendingWake = !0, w.wakeResolver?.()`（`createSessionManager`） | confirmed |
| inflightEventIds 双向排除：drain 窗口加入集合，快照作为排除集合，drain 结束时清空（插话进行中除外） | `excludeEventIds: uCe(w)`（`createSessionManager`）；`for (let hn of qe.eventIds) w.inflightEventIds.add(hn)`（`createSessionManager`）；`w.inflightEventIds.clear()`（`createSessionManager`）；`snapshotInflightEventIds (uCe)` | confirmed |
| 插话在 PostToolUse hook 注入；子代理的工具调用不注入；当前 turn 或 CLI 自发 turn 已 Skip 时不注入 | `"[session-manager] steer hook: injected interjection mid-turn"`（`createClaudeStreamingSessionFactory`）；`additionalContext: P.join`（`createClaudeStreamingSessionFactory`）；`if (G?.agent_id !== void 0) return {};`（`createClaudeStreamingSessionFactory`）；`if (E.currentTurn?.skipCalled === !0) return {};`（`createClaudeStreamingSessionFactory`）；`if (E.cliTurnTentative?.skipObserved === !0) return {};`（`createClaudeStreamingSessionFactory`） | confirmed |
| 没能注入的插话退回 inbox：turn 结束走 enqueueAsNewTurn，流结束在收尾代码里直接写回 | `"[session-manager] steer fallback requeued to inbox (turn ended undelivered)"`（`createSessionManager`）；`E.closed = !0, E.needsRecreation = !0`（`createClaudeStreamingSessionFactory`）；`u.pendingSteer && (await Z(), u.wakeResolver?.())`（`createClaudeStreamingSessionFactory`）；`"[session-manager] steer fallback requeued to inbox (stream closed)"`（`createClaudeStreamingSessionFactory`） | confirmed |
| 非 Claude 引擎经各自原生接口插话，失败时改为新 turn | `let pt = w.adapter?.steerActiveTurn`（`createSessionManager`）；`r.request("turn/steer"`（`createCodexAppServerAdapter`）；`AS("interject")`（`createGrokAcpAdapter`）；`w.runtime === "grok" \|\| w.runtime === "agy"`（`createSessionManager`）；`steerActiveTurn: async (Z, Y, O) => {`（`createAgyAcpAdapter`）；`"[session-manager] admission callback: codex steer fell back to redrain"`（`createSessionManager`） | confirmed（pi 的 "steer" 与 "steer_result" 依据 pi-worker.js 字面量） |
| 非 Claude 插话的前提：未 Skip、有用户消息、turn 不是只由通知启动、文本非空 | `"[session-manager] admission callback: codex steer not attempted, redraining"`（`createSessionManager`）；`notifyOnlyBatch: Wn.isNotifyOnly`（`createSessionManager`）；`emptyText: Jr.length === 0`（`createSessionManager`）；`"[session-manager] seal-on-skip: session state unreadable at admission, failing closed (steer rejected → fresh turn)"`（`createSessionManager`） | confirmed |
| 抢占档位由消息文本决定，入站时随唤醒发出 | `"/cancel" ? "force" : "never"`（`resolvePreemptFromCommandText`）；`preempt: FZ(T.text)`（`createDaemon`）；`preempt: FZ(T.command)`（`createDaemon`） | confirmed |
| 唤醒按档位选择软抢占、立即抢占或只排队 | `Ix(Q, "soft", ee, "preempt")`（`createSessionManager`）；`Ix(Q, "immediate", ee, "preempt")`（`createSessionManager`）；`"[session-manager] wake: preempt disabled, queueing only"`（`createSessionManager`） | confirmed |
| 抢占判断表 | `requestBoundaryAwarePreempt (Ix)`；`"defer_accept"`（`requestBoundaryAwarePreempt`）；`"noop"`（`requestBoundaryAwarePreempt`）；`t === "soft" && e.isStreaming`（`requestBoundaryAwarePreempt`） | confirmed |
| 路由事件的默认抢占档位 | `"job.fail" ? "never" : "allow"`（`deliverRouteEventToSession`） | confirmed |
| 唤醒函数转发 preemptBoundary，但没有发送方携带它 | `ee = I?.preemptBoundary`（`createSessionManager`） | confirmed（bundle 中发出 `session.wake` 的五处调用都不含 `preemptBoundary` 字段） |
| 推迟的抢占在 tool_use、tool_result 清空、init 三处执行 | `w.pendingPreemptBoundary === "tool_result" && w.activeToolCalls.size === 0`（`createSessionManager`）；`u.pendingPreemptBoundary === "accept"`（`createClaudeStreamingSessionFactory`）；`triggerDeferredPreempt (v3)` | confirmed |
| 执行时有 query 就 interrupt，否则中止控制器 | `e.query?.interrupt()`（`interruptActorQuery`）；`e.currentAbortController?.abort(t)`（`triggerDeferredPreempt`） | confirmed |
| `/cancel`：有常驻连接时拆除整条连接，否则以 immediate 抢占 | `await Gp(I, "cancel-interrupt", "user-cancel")`（`createSessionManager`）；`Ix(I, "immediate", void 0, "user-cancel")`（`createSessionManager`）；`"[session-manager] interrupt: stopping streaming session"`（`createSessionManager`） | confirmed |
| 拆除连接时只在传入中止原因时记下中断说明，只有 `/cancel` 传入原因；`/clear` 清除已记下的说明 | `recordPendingInterruptMarker (xRt)`；`xRt(e, n)`（`teardownStreamingSession`）；`await Gp(I, "cancel-interrupt", "user-cancel")`（`createSessionManager`）；`$.pendingInterruptMarker = null`（`createSessionManager`） | confirmed（bundle 中调用 `teardownStreamingSession (Ip)` 的五处只有 `/cancel` 一处带第三个参数） |
| 常驻连接的 run() 在 turn 入队前把说明加在第一条消息前，然后清除 | `W = aCe(w, $)`（`createSessionManager`）；`prependPendingInterruptMarker (aCe)`；`e.pendingInterruptMarker = null, yield F0t(a, r)`（`prependPendingInterruptMarker`） | confirmed |
| 说明文字按原因与有无在途工具调用选择；工具调用未完成的文字不出现在 Claude 会话里，由 Codex、Grok、agy 适配器与 pi worker 使用 | `selectInterruptMarkerText (ad)`；`return e === "user-cancel" ? Nmt : t ? Dmt : null`（`selectInterruptMarkerText`）；`ny = "[Request interrupted by user]"`（`initInterruptMarkerTextModule`）；`ad(f.reason, f.toolInFlight)`（`createCodexAppServerAdapter`）；`ad(ae.reason, ae.toolInFlight)`（`createGrokAcpAdapter`）；`ad(O.reason, O.toolInFlight)`（`createAgyAcpAdapter`）；`reason: ry(C.abortController?.signal.reason)`（`createPiWorkerAdapter`） | confirmed（pi worker 的选择逻辑与两段文字依据 pi-worker.js 字面量 "[Request interrupted by user]"、"[Tool call did not complete: "、"aladuo.interrupt"，静态阅读） |
| 非渠道 Claude 会话保持输入流，直到收到结果且登记的后台任务清空 | `holdInputOpenForBackgroundAgents: w.runtime === "claude" && w.origin !== "channel"`（`createSessionManager`）；`prompt: M ? G() : t.prompt`（`createAgentSdkAdapter`）；`C && j.size === 0`（`createAgentSdkAdapter`） | confirmed |
| 主代理的 local_bash 后台任务登记、子代理的不登记；静默 10 分钟强制释放，有登记的 local_bash 时不启动看门狗 | `ke = ee.owned_by_subagent === !0;`（`createAgentSdkAdapter`）；`j.set(ee.task_id, "local_bash")`（`createAgentSdkAdapter`）；`if (L === "local_bash") return !0;`（`createAgentSdkAdapter`）；`C && !Z() && (K = setTimeout(() => {`（`createAgentSdkAdapter`）；`r6(process.env.ALADUO_HOLD_INPUT_IDLE_TIMEOUT_MS, 6e5)`（`createAgentSdkAdapter`）；`hold-input idle watchdog fired`（`createAgentSdkAdapter`）；`inFlightTaskIds: Array.from(j.keys())`（`createAgentSdkAdapter`） | confirmed |
| 渠道会话的后台任务通知只写日志 | `completion_owner: "claude-cli"`（`createClaudeStreamingSessionFactory`）；`"[session-manager] task_notification recorded WAL-only"`（`createClaudeStreamingSessionFactory`）；`"[route] wal-only route event (no mailbox, no wake)"`（`deliverRouteEventToSession`） | confirmed |
| CLI 自发 turn 的结果直接写成出站记录；被并入的 drain turn 作废重试 | `G.origin?.kind === "task-notification"`（`createClaudeStreamingSessionFactory`）；`"[completion-owner] settled CLI completion turn"`（`createClaudeStreamingSessionFactory`）；`origin: "cli-turn"`（`createClaudeStreamingSessionFactory`）；`"Task-completion turn folded with mailbox drain; retrying the drain"`（`createClaudeStreamingSessionFactory`） | confirmed |
| Grok 在 drain 之外产生的 turn 写成出站记录 | `"[session-manager] grok detached-turn outbox write failed"`（`createSessionManager`） | confirmed |
| Fr 的三个来源：已接纳后中断、接纳前中止且有挂起的 /clear、执行中流式 query 结束 | `F.accepted ? F.reject(new Gn)`（`createClaudeStreamingSessionFactory`）；`new Gn("SDK turn cancelled before prompt acceptance")`（`createClaudeStreamingSessionFactory`）；`new Gn("Streaming SDK query ended during execution")`（`createClaudeStreamingSessionFactory`） | confirmed |
| 三类中断错误的邮箱处理 | `isAgentSdkTurnInterruptedError (iC)`；`isAgentSdkPromptNotAcceptedAbortError (oC)`；`isAbortLikeError (lS)`；`ya.consumed = !1, Et = !0`（`drainSessionMailbox`） | confirmed |
| 被打断的 prompt 去重后保存，供下一个 turn 注入；有待处理的 Skip 回退时不保存 | `!(await nt(e, t))?.pending_skip_rewind`（`drainSessionMailbox`）；`await Ykt(e, t, Kkt(_e, re ? I : void 0))`（`drainSessionMailbox`）；`<interrupted-entry-sep />`（`initMailboxDrainRunnerModule`） | confirmed |
| 其余错误转成用户回复与 agent.error 事件，随后单批处理器重新抛出原错误，由循环捕获 | `stage: "sdk_turn"`（`drainSessionMailbox`）；`[session-manager] error in drain loop for`（`createSessionManager`）；`[duoduo:drain-error] agent turn failed at ${n.stage}`（`handleDrainError`）；`type: "agent.error"`（`handleDrainError`）；`r.length > 4e3 ? r.slice(0, 4e3)`（`handleDrainError`） | confirmed（`handleDrainError` 函数体内没有 throw；抛出的是单批处理器在它返回后重新抛出的原错误） |
| 错误回复只挂在锚点事件上，窗口里其他事件没有回复记录 | `item: n.anchor.item`（`handleDrainError`）；`anchor: ke`（`drainSessionMailbox`） | confirmed |
| actor 结束后的收尾再校验只比较 inbox | `if (!g.has(_)) return "fresh";`（`createJobSessionFinalizer`） | confirmed |
| 调用方可以提供自己的回复文本；渠道会话的拒绝阶段写普通回复并返回拒绝阶段，空闲压缩来源除外 | `o = n.userText ??`（`handleDrainError`）；`refusedStage: Ue`（`drainSessionMailbox`）；`ot.event.source?.name === "idle-compact"`（`drainSessionMailbox`） | confirmed |
| 空闲压缩触发的错误只写日志 | `"[runner] idle-compact drain error — spine only, no channel record"`（`handleDrainError`） | confirmed |
| drain 在调用引擎之前解析模型上下文配置，结果作为调用参数 | `resolveDrainContextProfileOrRefuse (Akt)`；`qe = await Akt(e, t, {`（`drainSessionMailbox`）；`claudeContextRequirement: qe.requirement`（`drainSessionMailbox`） | confirmed |
| 解析失败以 context_profile 阶段交给 handleDrainError 并重新抛出，turn 不开始；回复文字列出三个配置层对应的文件 | `throw await ZA(e, t, { anchor: r.anchor`（`resolveDrainContextProfileOrRefuse`）；`stage: "context_profile"`（`resolveDrainContextProfileOrRefuse`）；`kernel/config/<kind>.md`（`resolveDrainContextProfileOrRefuse`） | confirmed |
| 错误抛回循环后写 last_error 并结束 actor；成功处理事件后清除 | `last_error: {`（`createSessionManager`）；`await Js(t, $, "last_error")`（`createSessionManager`） | confirmed |
| 排查建议分进程退出与端点错误两组，按引擎分支 | `n.includes("process exited with code")`（`renderDrainErrorRuntimeHint`）；`The local Antigravity (agy) runtime process exited abnormally.`（`renderDrainErrorRuntimeHint`）；`The DISABLE_THINKING/DISABLE_ADAPTIVE knobs`（`renderDrainErrorRuntimeHint`）；`For third-party compatible endpoints`（`renderDrainErrorRuntimeHint`）；`puts the session back on the runtime default`（`renderDrainErrorRuntimeHint`） | confirmed |
| 思考相关环境变量只出现在提示文字里，Claude Code 是否使用它们 | `renderDrainErrorRuntimeHint (bxt)`；`delete s.CLAUDECODE`（`createAgentSdkAdapter`） | 未证实推测（daemon 内没有读取这些变量的代码；Claude Code 的行为不在 bundle 内） |
| actor 字面量 | `activeToolCalls: new Map`（`createSessionManager`）；`consecutiveConservativeRedrive: X?.consecutiveConservativeRedrive ?? !1`（`createSessionManager`） | confirmed |
| drain 记录的路径与字段 | `J2.join(e.usageDir`（`drainRecordPath`）；`suspected_in_process_break: mn ? !0 : void 0`（`drainSessionMailbox`）；`Dme = .5`（`IN_PROCESS_BREAK_HIT_RATIO_FLOOR`）；`detectInProcessBreak (G2)` | confirmed |
| 工具计数来自包装执行事件的回调 | `re.type === "tool_use" ? o += 1`（`drainSessionMailbox`） | confirmed |
| usage.get 汇总 | `e.total_drains += 1`（`accumulateDrainRecordIntoSummary`） | confirmed |
| Claude 的 usage 只在结果带写入缓存字段时标 anthropic；按基线的累计值取差，模型取这一轮输入最多的一个，上下文占用读 SDK | `mapClaudeResultToDrainUsage (aS)`；`protocol: s ? "anthropic" : void 0`（`mapClaudeResultToDrainUsage`）；`selectDominantModelByInputTokens (Mct)`；`prevTotalCostUsd: I`（`createClaudeStreamingSessionFactory`）；`(await U.getContextUsage())?.totalTokens`（`createClaudeStreamingSessionFactory`） | confirmed |
| 成本基线随会话 id 存进 state.json，resume 时只采用同一会话 id 的基线，否则这一轮成本与模型不填 | `return t?.sdk_session_id === e ? {`（`resolveClaudeCostBaseline`）；`baselineUnknown: !0`（`resolveClaudeCostBaseline`）；`if (i === void 0 \|\| t?.baselineUnknown) o = void 0;`（`mapClaudeResultToDrainUsage`）；`costBaseline: tC(n, f?.total_cost_usd, f?.modelUsage),`（`createAgentSdkAdapter`）；`c = eC(t.sessionId, t.costBaseline)`（`createAgentSdkAdapter`）；`S = eC(m, l.costBaseline),`（`createClaudeStreamingSessionFactory`）；`st.claude_cost_baseline = nr.costBaseline`（`drainSessionMailbox`）；`ae = P?.claude_cost_baseline`（`drainSessionMailbox`） | confirmed |
| Codex 以线程累计值减基线得这一轮的值，命中缓存取 cachedInputTokens，不填写入缓存与成本 | `computeCodexTurnUsage (Ywe)`；`cache_read_input_tokens: t.cachedInputTokens - r.cached`（`computeCodexTurnUsage`）；`protocol: "codex"`（`computeCodexTurnUsage`） | confirmed（否定性证据：返回的 usage 对象里没有 `cache_creation_input_tokens` 与 `total_cost_usd`） |
| agy 把一轮内各个 `session/prompt` 应答的四项 token 分别求和，标 `agy`，不填成本 | `mapAgyUsageToDrainUsage (Fmt)`；`r("cachedReadTokens")`（`mapAgyUsageToDrainUsage`）；`protocol: "agy",`（`mapAgyUsageToDrainUsage`） | confirmed（否定性证据：返回对象里没有 `total_cost_usd`） |
| Grok 从 `_meta.usage` 取分项，上下文占用取 `_meta.totalTokens`（大于 0 才填），成本为 costUsdTicks 除以 1e10 | `mapGrokUsageToDrainUsage (Emt)`；`o = ru(t.totalTokens)`（`mapGrokUsageToDrainUsage`）；`context_used_tokens: s`（`mapGrokUsageToDrainUsage`）；`a = ru(n.costUsdTicks)`（`mapGrokUsageToDrainUsage`） | confirmed（除以 1e10 的那一句紧接在 costUsdTicks 的读取之后，静态阅读） |
| pi 的 usage 由适配器在运行结束时映射，模型取适配器绑定的模型 id | `usage: zTe(H.usage, e.model)`（`createPiWorkerAdapter`） | confirmed（映射函数没有真名，字段对应在 pretty bundle 中读到） |
| turn_meta 按 protocol 计算总输入与命中率：codex、grok 的输入即总输入，agy 为输入加命中缓存，anthropic、pi 的总输入为三项之和 | `normalizeInputTokenTotals (hTe)`；`e.protocol === "codex" \|\| e.protocol === "grok" ? {`（`normalizeInputTokenTotals`）；`totalInput: t + n,`（`normalizeInputTokenTotals`）；`totalInput: t + n + r`（`normalizeInputTokenTotals`）；`cache_hit_rate: gTe(vr)`（`drainSessionMailbox`） | confirmed |
| usage.get 的缓存统计按 protocol 分桶，无可识别 protocol 的带缓存记录计入 unsupported_drains | `accumulateDrainRecordIntoSummary (W6)`；`e.cache.codex.cached_tokens += t.usage.cache_read_input_tokens ?? 0`（`accumulateDrainRecordIntoSummary`）；`e.cache.pi.fresh_input_tokens += t.usage.input_tokens ?? 0`（`accumulateDrainRecordIntoSummary`）；`e.cache.agy.fresh_input_tokens += t.usage.input_tokens ?? 0`（`accumulateDrainRecordIntoSummary`）；`(n \|\| r) && (e.cache.unsupported_drains += 1)`（`accumulateDrainRecordIntoSummary`） | confirmed（引擎自身的计数口径为未证实推测） |
| Skip hook 在当前 turn 或 CLI 自发 turn 上记下 Skip | `E.cliTurnTentative.skipObserved = !0`（`createClaudeStreamingSessionFactory`） | confirmed |

### 关键数据结构

以下字段名均已对照代码逐项核对（confirmed）。

- **session actor**（`createSessionManager (W0t)` 创建 actor 时的对象字面量）。标识与生命周期：`sessionKey`、`actorRunId`、`status`（`active`/`idle`/`ended`）、`origin`（`channel`/`job`/`system`）、`jobId`、`jobStateless`、`runtime`、`holdsPoolSlot`、`attachedChannels`（Set）、`idleSince`、`spawnedAt`、`lastActivityAt`、`lastTurnCompletedAt`、`lastCliTurnSettledAt`、`consecutiveConservativeRedrive`（布尔）。引擎连接：`sdkSessionId`、`sdkSessionIdVerified`、`query`、`streamAbortController`、`streamingState`、`streamingAdapter`、`streamingGeneration`、`adapter`（Codex、Grok、agy、pi 共用）、`adapterFacts`。drain 与唤醒：`drainPromise`、`wakeResolver`、`pendingWake`、`currentAbortController`、`pendingClear`、`inflightEventIds`（Set）、`admissionInProgress`、`admissionCallback`、`pendingSteer`、`liveTurnNotifyOnly`、`agentNotifiedThisDrain`。抢占：`isStreaming`、`activeToolCalls`（Map，值为 `{toolName, startedAtMs}`）、`pendingPreempt`、`pendingPreemptBoundary`（`accept`/`tool_use`/`tool_result`）、`pendingPreemptReason`。运行中另会写入 `spawnBoardHash`、`lastTranscriptPath`、`pendingInterruptMarker`，以及 v0.9.0 起每次 drain 切出窗口时更新的 `lastNotifyDepth`（8.1）。
- **streamingState**（`createClaudeStreamingSessionFactory (lCe)`）：`queue`、`abortController`、`configSignature`、`initialSessionId`、`hasAcceptedTurn`、`needsRecreation`、`closed`、`currentTurn`、`loopPromise`、`cliTurnTentative`（`{skipObserved, compromised}` 或 null）、`spawnMaxContextToken`、`spawnDeliveryToken`、`liveModel`、`lastAppliedEffort`；`lastModelUsage`、`lastTotalCostUsd` 在 resume 的会话 id 与存下的成本基线相符时以基线初始化，此后每收到一个 result 更新一次。
- **常驻连接的 turn 项**（`streamingAdapter.run()` 入队的对象）：`input`、`resolve`、`reject`、`accepted`、`sessionId`、`text`、`structured`、`usage`、`streamedText`、`turnStreamedText`、`toolUseMap`、`toolBlockIndexMap`、`skipCalled`。
- **pendingSteer**（插话回调创建）：`steerText`、`eventIds`、`claimedEventIds`、`enqueueAsNewTurn`、`spawningTurn`、`requeueLines`、`requeueEventIds`、`processedEventIds`、`settled`。
- **drain 记录**（`appendDrainRecord (Yf)` 追加到 `var/usage/<会话键>.jsonl`，文件名中的 `/` 与 `\` 换成 `_`）：`id`、`session_key`、`sdk_session_id`、`drain_started_at`、`drain_duration_ms`、`sdk_duration_ms`、`events_processed`、`events_skipped`、`tool_calls`、`tool_errors`、`output_chars`、`cancelled`、`usage`（`input_tokens`、`output_tokens`、`cache_creation_input_tokens`、`cache_read_input_tokens`、`total_cost_usd`、`protocol`、`model`、`context_used_tokens`）、`perf`（各阶段的 `*_ms`，以及 `sdk_ttft_ms_total`、`sdk_ttft_samples`）、`compact`、`suspected_in_process_break`。`suspected_in_process_break` 在本次 drain 期间常驻连接没有重建、而缓存读取占缓存输入的比例低于 0.5 时为真（阈值常量为 `IN_PROCESS_BREAK_HIT_RATIO_FLOOR (Dme)`，判定函数见证据表）。常驻连接上 CLI 自发的 turn 另记一条 `origin: "cli-turn"`、事件数为零的记录。`usage.get` 的汇总逐条累加这些记录（证据见证据表）。v0.8.10 起不带 `since` 的全量汇总（`mode: "totals"` 与按会话的汇总）改由 daemon 构造时建立的 `createUsageSummaryCache (X2)` 提供：它按文件记住已经读到的字节偏移和那部分的汇总，下一次只读每个用量文件新追加、以换行结束的部分（`accumulateNewLedgerBytes (Vmt)`），文件变短时从头重读；带 `since` 的查询与单个会话的查询仍逐条读取（`let F = L === void 0 ? await b.totals() : await DSe(g, L);`（`createDaemon`），confirmed）。按上游 CHANGELOG，dashboard 每 5 秒轮询一次这个汇总。
- **usage 的填写与读取**。drain 记录的 `usage` 由各引擎的适配器按引擎自己的计数填写，并带 `protocol` 标签（confirmed）。Claude 由 `mapClaudeResultToDrainUsage (aS)` 从 SDK 的 result 消息映射，只有结果带 `cache_creation_input_tokens` 时才标为 `anthropic`（`protocol: s ? "anthropic" : void 0`（`mapClaudeResultToDrainUsage`））；SDK 报告的成本与各模型用量是这个 SDK 会话的累计值，适配器传入一个基线，映射时取差值作为这一轮的值，模型取这一轮输入 token 最多的那一个（并列时不填），上下文占用另从 SDK 的 `getContextUsage()` 读取。常驻流式会话的基线是同一连接上一轮的累计值；跨连接、跨 daemon 重启 resume 时，基线来自 `state.json` 的 `claude_cost_baseline`（字段 `sdk_session_id`、`total_cost_usd`、`model_usage`）：每次 Claude 调用结束，适配器用 `buildClaudeCostBaseline (tC)` 把累计值连同 SDK 会话 id 交回，drain 在写会话 id 的同一处把它存下；下一次调用开始时 `resolveClaudeCostBaseline (eC)` 只在存下的会话 id 与这次 resume 的会话 id 相同时采用它，不同（或没有存下）时标记基线未知，这一轮的成本与模型都不填，而不是把整个会话的累计值记成一轮。新开的会话没有 resume 的会话 id，不需要基线，直接记 SDK 报告的值。一次性 `run()` 与常驻连接走同一套基线（confirmed）。Codex 由 `computeCodexTurnUsage (Ywe)` 用线程累计值减去基线得到这一轮的值，命中缓存取 Codex 的 `cachedInputTokens`，不填写入缓存，也不填成本。agy（v0.9.0）由 `mapAgyUsageToDrainUsage (Fmt)` 把这一轮内每个 `session/prompt` 应答（包括插话追加的）的 `inputTokens`、`outputTokens`、`cachedReadTokens`、`cachedWriteTokens` 分别求和，上下文占用取 ACP `usage_update` 通知报告的用量，不填成本。Grok 由 `mapGrokUsageToDrainUsage (Emt)` 从 ACP `session/prompt` 响应的 `_meta.usage` 取分项，上下文占用取同级的 `_meta.totalTokens`（大于 0 才填），成本等于 `costUsdTicks` 除以 1e10。pi 由 `createPiWorkerAdapter (tN)` 在运行结束时把 worker 报告的 input、output、cache_read、cache_write、cost_usd、context_used_tokens 逐项映射，模型取适配器绑定的模型 id；做映射的函数没有真名，证据表引用的是调用点。

  读取这些字段的两处都按 `protocol` 解释输入 token（confirmed）。`normalizeInputTokenTotals (hTe)` 为 `turn_meta` 计算总输入与缓存命中率：`codex` 与 `grok` 的 `input_tokens` 被当作已包含命中缓存的总输入，`agy` 的总输入是 `input_tokens` 加命中缓存（写入缓存不计入），`anthropic` 与 `pi` 的总输入是 `input_tokens`、命中缓存、写入缓存三项之和，没有可识别的 `protocol` 时不给命中率。`usage.get` 的汇总由 `accumulateDrainRecordIntoSummary (W6)` 逐条累加，其中缓存统计按 `protocol` 分桶：`cache.anthropic` 与 `cache.pi` 记 `cache_read_tokens`、`cache_create_tokens`、`fresh_input_tokens`，`cache.codex` 记 `input_tokens` 与 `cached_tokens`，`cache.grok` 在这两项之外另记 `cache_create_tokens`，`cache.agy`（v0.9.0）记 `fresh_input_tokens`、`cache_read_tokens`、`cache_create_tokens`；带缓存字段却没有可识别 `protocol` 的记录只计入 `cache.unsupported_drains`。Codex 与 Grok 报告的输入数是否真的已包含命中缓存，agy 的输入数是否真的不含命中缓存，Anthropic 与 pi 的三项是否真的互不重叠，取决于引擎自身的计数口径，本包内看不到（未证实推测）。
- **SDK options**（Claude adapter 的内部构建函数）：`resume`、`abortController`、`cwd`、`settingSources`、`persistSession`、`outputFormat`、`model`、`effort`、`permissionMode`、`systemPrompt`、`allowedTools`、`tools`、`disallowedTools`、`mcpServers`、`additionalDirectories`、`env`、`settings`、`pathToClaudeCodeExecutable`、`hooks`、`includePartialMessages`；设置 `ALADUO_SDK_DEBUG` 时另加 `debug` 与 `stderr`。
- **常驻 query 注册的 hooks**（同一个对象字面量，位于 `createClaudeStreamingSessionFactory (lCe)`）：PreToolUse、matcher 为 `*`，只对主代理把 `transcript_path` 写入 `state.json`；PreToolUse、matcher 为 Skip 工具名，返回 `continue: false`，并在当前 turn 或 CLI 自发的 turn 上记下 Skip；在v0.8.4 的还原 daemon 上实测，SDK 收到这个返回值后仍执行 Skip 的工具体，工具结果写入 transcript 之后这一轮结束（4.5）；PostToolUse、matcher 为 `*`，注入 `pendingSteer`（7.4），子代理的工具调用之后、或当前 turn 与 CLI 自发的 turn 已调用 Skip 时不注入。一次性 `run()` 只注册 Skip 的 PreToolUse hook。

## 8 会话 actor、锁与并发池

每个会话键在会话管理器的内存里至多对应一个 actor；进程写锁保证一个数据目录只有一个 daemon 在写，按会话键的异步互斥保证同一会话的状态文件改动串行执行；渠道与 job 两个并发池分别限流；空闲的 actor 先释放池位，超时后再回收引擎进程；对外的会话 RPC 按会话键前缀拒绝越界操作，actor 结束时再检查一次 inbox，避免漏掉结束前到达的消息。这些机制都在 `createSessionManager (W0t)` 与少数几个锁函数里实现，全部运行在同一个 daemon 进程内。8.1 讲会话键、会话目录与 actor 的对应关系，8.2 讲锁，8.3 与 8.4 讲池与生命周期，8.5 讲隔离与收尾检查，8.6 讲主会话；turn 内的插话与抢占见第 7 节。

### 8.1 会话键与 actor

会话键是一个字符串，运行时从它的前缀推出会话的类别和平面，不另设会话注册表；每个会话键在会话管理器的一个内存 Map 里至多有一个 actor 记录（confirmed）。会话键由产生会话的一方生成：渠道适配器（第 9 节）、job 管理器（`job:` 前缀，第 10 节）、stdio 客户端，以及 daemon 自己，后台分区的会话默认使用 `"meta:subconscious"`（`createMetaSession`）；会话管理器除前缀外不解析它。stdio 客户端的会话键形如 `stdio:<名字>:<工作目录 realpath 的 SHA-256 前 12 位>`（未证实推测：代码已读到，但 cli bundle 中构造它的函数没有真名）。前缀规则里还有 `cadence:` 与 `system:`，daemon 与 cli bundle 中都没有生成这两种会话键的代码。

会话的磁盘目录是 `var/sessions/<会话键的 sha256>/`（`resolveSessionDir (Ur)`），归档后移到 `var/sessions-archive/` 下的同名目录；归档目录存在而活动目录不存在时，`isSessionArchived ($o)` 判定会话已归档（confirmed）。目录里的文件如下（confirmed，证据见证据表）：

| 路径 | 内容 | 写入方 |
|---|---|---|
| `inbox/*.pending` | 每个文件一行邮箱指针（如 `- [ ] @evt(<事件 id>)`），文件名记下写入时刻 | `enqueueSessionInboxLine (hc)` |
| `inbox/quarantine/` | 读不了的 inbox 文件移到这里 | `mergeInboxIntoMailbox (iI)` |
| `mailbox/pending/*.item.json` | 合并后的邮箱项：指针行、事件 id、回复目标会话、`created_at`；标记完成时删除 | `mergeInboxIntoMailbox (iI)` 写入，`deleteMailboxPendingItemsByEventIds (Ws)` 删除 |
| `mailbox/notes.jsonl` | drain 追加的处理说明（如处理数、跳过数、孤项清理数） | `appendSessionMailboxNote (Zv)`，由 `drainSessionMailbox (TTe)` 调用 |
| `mailbox.md` | 邮箱的可读视图：待处理行与最近的处理说明 | `renderSessionMailboxFile (nT)` |
| `meta.md` | 会话描述：会话键、显示名、类别、owner 会话 | `ensureSessionDescriptorAndStateFiles (Sh)` 等 |
| `state.json` | 运行状态 | `patchSessionRuntimeState (tt)` 等 |

`state.json` 的字段按用途分为七组（confirmed，只列第 7、8 节用到的字段）：位置与权限（`session_key`、`cwd`、`plane`、`permission_profile`、`source_channel_id`）；处理进度（`last_event_id`、`last_event_at`）；引擎绑定（`sdk_session_id`、`sdk_session_runtime`、`pending_fork_to`，以及会话级的 `model`、`effort` 覆盖）；上下文测量（`context_used_tokens`、`last_served_model`、`last_compact_at`、`compact_stats`）；下一个 turn 要注入的挂起内容（`pending_gateway_notice`、`pending_interrupted_context`、`pending_skip_rewind`）；指令指纹（`instructions_fingerprint`、`mission_fingerprint`、`board_layer_hash` 等，第 13 节）；其他（`last_error`、`transcript_path`、`last_seen_daemon_started_at`、`last_seen_board_hash`）。会话索引另从 `compact_stats` 派生出 `compact_measured_floor`，供 8.4 的空闲压缩使用。

按前缀分类会话键的函数不止一个；下表列出其中三个，它们对 `cadence:` 与 `subconscious:` 两个前缀的归类并不一致（confirmed）：

| 前缀 | `classifySessionKey (At)` | `classifySessionKeyOrUnknown (Pi)` | `classifySessionPlane (Rxt)` |
|---|---|---|---|
| `job:` | job | job | work |
| `meta:` | meta | meta | system |
| `cadence:` | meta | system | system |
| `system:` | system | system | system |
| `subconscious:` | subconscious | channel | work |
| 其他含冒号的键 | channel | channel | work |
| 不含冒号的键 | channel | unknown | work |

三个函数服务不同的调用点（confirmed）。第一列的函数用于对外 RPC 的隔离检查和用户可见会话的筛选（8.5）；第二列的函数用于 drain 内只对渠道会话生效的处理，例如引擎被拒时把说明作为普通回复写出（3.3）；第三列的函数在 `state.json` 没有记录平面时提供默认值，网关侧另有一个规则相同的函数 `classifySessionPlaneByKey ($Rt)`。并发池的归属由另一个函数决定（8.3）。

actor 记录按会话键存放，每次启动 actor 时生成一个新对象替换旧记录，`actorRunId` 单调递增，并从旧记录继承 SDK 会话 id、常驻连接的代数、渠道附着集合、来源、job id、引擎和 adapter（confirmed，`"[session-manager] actor start"`（`createSessionManager`））。唤醒启动 actor 时，唤醒函数用 `inferActorOriginFromSessionKey (dZ)` 按前缀推断来源：`job:` 为 job，`meta:`、`cadence:`、`system:` 为 system，其他前缀推断不出；推断不出时沿用旧记录的来源，没有旧记录则为 channel（confirmed，`origin: $?.origin ?? X?.origin ?? "channel"`（`createSessionManager`））。

actor 的引擎在每次启动 actor 时重新解析一次（drain 循环开始之前），不随记录继承下来就用；同一个 actor 之后的各次 drain 沿用这次的解析结果（confirmed）。渠道会话由 `resolveSessionChannelRuntime (Oh)` 按会话状态里的 `source_channel_id` 读出渠道实例描述符和渠道种类配置，交给 `resolveLayeredChannelRuntime (qa)` 取值：实例层写了合法值就用它（来源记为 explicit），否则用种类层的合法值（inherited），两层都没写时用宿主默认值（default）；实例层的值不合法时直接拒绝，种类层的值不合法时只在实例层没有给出合法值的情况下拒绝，任何一层被拒都不回退到下一层（第 3 节）。

解析结果被拒、为 `void`，或 job 的 runtime 不合法时，会话管理器都不让 drain 调用引擎，而是把拒绝原因交给 drain（confirmed）。渠道会话被拒时，会话管理器记一条 `"[session-manager] channel runtime refused"` 警告，把拒绝原因作为 `runtimeRefusal` 交给 drain，drain 不调用引擎，以 `runtime_refused` 结束这一批并把"原因 + Request was not executed."作为回复写出（第 7 节）。解析结果为 `void` 时同样不调用引擎：会话管理器把 "This session never runs a model (runtime void). A message queued before it became void was not run." 作为拒绝原因，这只会落到会话变成 void 之前就已进邮箱的消息上，因为之后的消息不再进邮箱（6.2）。job 会话不看渠道，按 job frontmatter 的 `runtime` 经 `validateRunnableRuntimeValue (pf)` 检查，不合法或为 `void` 时同样以拒绝原因交给 drain，job 因此失败（第 10 节）。

actor 启动时调用 `ensureSessionDescriptorAndStateFiles (Sh)`，它只在 `meta.md` 与 `state.json` 不存在时创建它们，已存在的文件不改写（confirmed，证据见证据表）。所以 `meta.md` 里的类别只在第一次创建时写入一次：由 actor 启动创建时，类别由 actor 的来源推出，来源为 job 或 system 时取来源，否则 `meta:` 前缀取 meta，其余为 channel；由 job 创建先写入时，类别为 job；由带 session_key 的 `channel.spawn` 先写入时，类别为 channel，显示名取 spawn 参数或实例描述符里的 display_name（9.1）。由 actor 启动创建时，显示名取自此前唤醒事件携带的显示名（`channel.ingress` 发出的唤醒带有这个字段），没有时为空。渠道会话创建时带来的显示名是 `main` 时，`ensureSessionDescriptorAndStateFiles (Sh)` 丢掉它（8.6）。之后的 actor 启动不会更新显示名，显示名只能经 `session.set_alias` RPC 由 `updateSessionDisplayName (Lq)` 修改。会话类别因此有两个来源：前缀分类，以及 `meta.md` 里第一次写入的类别。

Map 里还可能有两种不运行 drain 的占位记录（confirmed）。渠道附着到一个还没有 actor 的会话键时，`attachChannel` 创建一条 `actorRunId` 为 0、状态为 idle 的记录，只用来保存附着集合；job 池已满时启动 job 会话，也会先放一条占位记录并把会话键排进 job 池的队列（8.3）。`getActorView` 不返回占位记录；`listActors` 只在会话键排在某个池的队列里时才列出占位记录（`X.actorRunId <= 0 && !Z(X.sessionKey)`（`createSessionManager`））。

v0.9.0 起会话管理器为 agy 多了两个可注入的选项（可用性探测 `agyAvailability` 与适配器工厂 `agyAdapterFactory`，缺省为 `checkAgyAvailability (Kc)` 与 `createAgyAcpAdapter (MS)`），探测像 Codex、Grok 一样包一层，结果不是可用时下一次重新探测（3.3），另多一个 `sessionMcp` 选项，即 `main (nIt)` 建的会话 MCP 注册表（6.1；`_ = e.agyAvailability ?? Kc, b = e.agyAdapterFactory ?? MS, v = OZ(_)`（`createSessionManager`））（confirmed）。drain 循环每次迭代为 Grok 与 agy 的 adapter 准备同一份会话 MCP 描述（注册表、socket 路径、按工具集合建 MCP 服务器的工厂），adapter 只在 actor 上还没有时才构造，所以描述里的工厂在 adapter 的整个存活期内不变；工厂每次被调用时读 actor 的 `lastNotifyDepth`，这个字段在每次 drain 切出窗口时更新为窗口事件的最大 Notify 深度，所以 Grok 与 agy 上一次工具调用看到的是调用时这个会话最近一次 drain 的深度（`notifyDepth: w.lastNotifyDepth ?? 0,`（`createSessionManager`）；`w.lastNotifyDepth = qe.maxNotifyDepth`（`createSessionManager`）），Codex 的动态工具经 `getNotifyDepth` 读同一个字段（`getNotifyDepth: () => w.lastNotifyDepth ?? 0,`（`createSessionManager`））（confirmed，静态阅读；深度规则见 4.3）。

daemon 启动时哪些会话被重新唤醒、依据是什么，见 5.5。

### 8.2 进程写锁与按键异步互斥

duoduo 用三种作用范围不同的锁：进程写锁跨进程、跨重启，保证一个数据目录只有一个 daemon 写入；drain 租约文件按会话，保证同一会话同一时刻只有一个 drain 处理邮箱；进程内的异步互斥按会话键，保证同一会话的状态文件改动串行执行（confirmed）。另有一个按会话键的归档标记，在归档期间阻止写入 inbox 与会话状态文件、阻止唤醒。v0.8.7 起还有一把不分会话键的进程内互斥，只用来串行执行涉及主会话的显示名改动和启动时的主会话核对（8.6；`jxe(async () => {`（`setSessionAliasWithMainRole`）与 `await jxe(async () => {`（`reconcileMainSessionAtBoot`），这把互斥的函数没有真名）（confirmed）。

进程写锁是 `run/locks/daemon-writer.json`（`resolveRuntimeWriterLockPath (NW)`），内容为 `runtime_dir`、`pid`、`boot_id`、`started_at`、`last_heartbeat_at`（confirmed）。`acquireRuntimeWriterLock (MW)` 先写一个临时文件，再用硬链接把它链到锁文件路径，链接成功即取得锁；锁文件已存在时读出内容，判断为过期或读不出时覆盖，否则取锁失败。

过期由 `isRuntimeWriterLockStale (Hgt)` 判断，满足任一条件即过期（confirmed）：心跳时间无法解析或距今超过 TTL（默认 120 秒）；记录里有 `boot_id` 且与本机当前值不同，即机器重启过；记录的 pid 已不存在（向该 pid 发送信号 0 探测）。`boot_id` 由 `computeHostBootId (Vgt)` 计算：主机名加上 Linux 的 `/proc/sys/kernel/random/boot_id`，或 macOS 的 `sysctl kern.boottime`，两者都读不到时用开机时间折算的分钟数，结果在进程内缓存。

daemon 的入口函数在启动早期、初始化运行时目录之前取锁，取不到就以 `Runtime lock already held by pid=`（`main`）开头的错误退出（confirmed）。之后 daemon 每隔 `ALADUO_RUNTIME_LOCK_HEARTBEAT_MS`（默认 30 秒，最小 1 秒）刷新一次心跳，只在锁文件里的 pid 是自己时才写入（`AAe("ALADUO_RUNTIME_LOCK_HEARTBEAT_MS", 3e4, 1e3)`（`createDaemon`））。

drain 租约文件是 `run/locks/<会话键的 sha256>.json`，由 `drainSessionMailbox (TTe)` 在每次执行开始时用 `acquireSessionDrainLock (LTe)` 取得、结束时用 `releaseSessionDrainLock (UTe)` 删除（confirmed）。租约记录会话键哈希、pid 与心跳时间；已有租约且未过期（默认 TTL 120 秒）时取不到，drain 直接返回，结果里 `lockAcquired` 为假；执行期间每隔 `ALADUO_SESSION_HEARTBEAT_MS`（默认 30 秒）刷新心跳。在同一个 daemon 内，一个会话键只有一个 actor、一个 drain 循环，正常运行时租约总能取到；它具体防范哪种并发，代码里没有说明，属未证实推测。

异步互斥是 `runWithSessionMutex (zi)`：模块级的 Map 以会话键为键、以该键最后一个排队任务的 Promise 为值，新任务先把自己设为队尾，等前一个任务结束再执行，结束后如果自己仍是队尾就删除这个键（confirmed）。它只在一个进程内有效，不涉及文件。代码中共有 10 处调用，覆盖四类写入：inbox 追加；`meta.md` 与 `state.json` 的全部写入函数（创建、改显示名、修补、改写、清除字段）；投递游标；两个归档函数，以及 daemon 刷新会话索引（逐处列表见证据表）。

邮箱目录的操作不在互斥范围内：合并 inbox、重写 `mailbox.md` 和标记完成都不调用它（confirmed，依据是上述 10 处之外没有互斥调用）。7.4 的插话回调在 drain 进行中也会合并 inbox、标记完成，它与正在运行的 drain 之间只靠 `inflightEventIds` 避免重复认领事件，没有互斥（confirmed）。

这种交错在静态阅读中能看到一个具体后果。插话回调把正在运行的 drain 已经取走的事件当作已处理，随插话一起标记完成；窗口里只有这类事件时立即标记（`no.length > 0 && await Ws(t, $, no)`（`createSessionManager`））。drain 成功时这没有影响，因为 drain 结束时也会标记它们；drain 以 7.7 表第四行的错误结束时，这些事件的邮箱项已经删除，锚点以外的事件不会再送给引擎；已经注入这个 turn 的插话消息同样已标记完成，也不会重送（未证实推测：依据静态阅读，没有实测）。两路文件操作交错时是否还会造成邮箱项的重复，代码里没有说明，同属未证实推测。

归档标记是模块级的一个会话键集合，由加入、清除、查询三个函数维护（confirmed，函数名见证据表）。它的作用范围如下：`assertSessionNotArchiving (pc)` 在标记存在时抛出 `SessionArchivingError`，inbox 追加与 `meta.md`、`state.json` 的写入函数都先做这项断言；会话管理器在归档期间不接受唤醒、出队时跳过这个会话；会话间路由投递以 `session_archiving` 拒绝；job 扫描器跳过到期的 job；8.5 的会话 RPC 返回 `archiving`。邮箱合并与标记完成、出站队列写入、事件日志追加这几个底层写入函数本身不检查这个标记。

归档只在会话没有待处理工作时发生（confirmed）。`archiveSessionAndArtifacts (Qxe)` 在按键互斥内再检查一次 inbox 与邮箱：有待处理项时返回 `pending_work`，读不出时返回 `unreadable`，两种情况都不移动任何文件；检查通过后把会话目录、原始请求快照目录、出站 replay 日志、该会话的出站记录和它绑定的渠道目录（如有）分别移到各自的归档目录。`session.archive` 的处理函数 `archiveSessionIfQuiescent (CRt)` 先设置归档标记，标记已存在（另一次归档正在进行）时拒绝；随后拒绝有未结束 actor、有排队唤醒、inbox 或邮箱非空的会话，检查都通过才调用 `archiveSessionAndArtifacts`，并把它返回的 `pending_work` 与 `unreadable` 同样作为拒绝；所有拒绝都返回 `reason: "active"` 和一条说明如何处理的 `hint`（confirmed）。处理函数结束时清除标记；没有归档成功且会话仍有待处理项时，以 `never` 档位重新唤醒这个会话（confirmed，`"[session.archive] post-refusal wake re-dispatch failed"`（`archiveSessionIfQuiescent`））。

### 8.3 两个并发池与生命周期

会话管理器有两个并发池：渠道池默认 10 个位置，job 池默认 6 个；来源为 job 或会话键以 `job:` 开头的会话进 job 池，其余会话进渠道池；池满时唤醒进入该池的队列，有池位释放时从队首取出（confirmed）。两个上限在 `createSessionManager (W0t)` 中定义，`main (nIt)` 从 `ALADUO_SESSION_MAX_CONCURRENT_CHANNEL`（缺省时读 `ALADUO_SESSION_MAX_CONCURRENT`）与 `ALADUO_SESSION_MAX_CONCURRENT_JOB` 读入实际值，`system.config` 报告同一组值。

每个池对象记录名字、活动数、上限和唤醒队列；选池时，job 会话得到名为 "job" 的池对象，其余会话得到名为 "channel" 的池对象（confirmed，`name: "job"`（`createSessionManager`））。选池依据 `classifySessionPoolKind (kPe)`，它只区分 job 与其他，所以来源为 system 的会话（`meta:`、`cadence:`、`system:`）与渠道会话共用渠道池。

后台分区的会话不经过这两个池，由 `createMetaSession (oRt)` 直接调用引擎（confirmed）。它读取池的计数两次：一次决定同一次心跳里是否追加运行分区，条件是两个池的活动数之和不超过 1（`r.activeCount() <= 1`（`createMetaSession`），见 11.2）；另一次把总数和两个池各自的活动数写进分区提示词的运行上下文（见 11.3）。

actor 有 active、idle、ended 三个状态，转换如下（confirmed）。唤醒一个没有运行中 actor 的会话时，池有空位就启动 actor 并占用一个池位，池满就把会话键加入该池的队列（`"[session-manager] wake queued"`（`createSessionManager`））。actor 处理完邮箱后，渠道会话转为 idle 并释放池位（8.4），job 与 system 会话直接结束；引擎不可用或与历史不符（`runtime_unavailable`、`runtime_mismatch`，3.3）、drain 抛出错误（7.7）、idle 超时且没有渠道附着、会话管理器停止，也都使 actor 结束；runtime 值被拒（`runtime_refused`，8.1）不在其中，渠道会话的 actor 照常转为 idle。结束时依次拆除常驻连接、关闭引擎 adapter、归还池位；job 会话还要交给 job 的收尾函数结算（10.3），然后状态置为 ended，做 8.5 的收尾检查，最后触发一次出队。

池位释放后，出队函数从该池队首取出第一个不在归档中的会话键（confirmed）。如果这个会话有一个 idle、未占池位、drain 循环仍在的 actor，就直接唤醒它，不新建（`"[session-manager] resuming idle actor from dequeue"`（`createSessionManager`））；如果此时池又满了，就把会话键放回队首；否则启动 actor，job 会话带上原来的 job id，其他会话按前缀推断来源（8.1）。job 会话另由 `spawnJobSession` 启动：会话正在归档或已有未结束的 actor 时不重复启动，job 池满时排队并放一条占位记录，否则启动 actor 并向事件日志追加一条 `job.spawn` 事件（第 10 节）。

会话管理器停止时，先把所有 actor 标为 ended、中止它们的常驻连接和 abort 控制器、关闭 adapter，再等待仍在运行的 drain 循环，最多等 30 秒，超时则记录被放弃的会话后继续；随后清空 Map、两个池和队列（confirmed）。所有 actor 都在同一个 daemon 进程里：未处理的 Promise 拒绝只记日志，进程继续运行；未捕获的异常被视为状态可能已损坏，进程以退出码 1 退出（confirmed，`"[pid0] uncaught exception (likely corrupted state, exiting for clean restart)"`（`main`））。

### 8.4 空闲回收

渠道会话处理完邮箱后进入 idle：先释放池位，再在"被唤醒"与"超时"之间等待；超时后，没有渠道附着的 actor 结束，有渠道附着的 actor 留在内存里，但拆除常驻连接、关闭引擎子进程，下一条消息到达时再重新建立（confirmed）。

转入 idle 前，drain 循环两次检查 `pendingWake`，有新的唤醒就立即再处理一次邮箱，不进入 idle（confirmed）。进入 idle 后，actor 归还池位并触发一次出队，然后在 `waitForWakeOrIdleTimeout (PZ)` 上等待：这个函数把一个 resolver 放进 actor 的 `wakeResolver` 字段，同时启动一个定时器，两者先到者决定结果，并清理另一方。唤醒函数发现 actor 有 `wakeResolver` 时只调用它，不做别的，所以 `wakeResolver` 是等待（idle 等待与 7.1 的忙检查等待）与唤醒之间唯一的通知途径。超时时长默认 3600000 毫秒即 1 小时，`main` 从 `ALADUO_SESSION_IDLE_MS` 读入（`idleTimeoutMs: i = 36e5`（`createSessionManager`））。被唤醒的 actor 需要重新占用池位：池满时把会话键放回队首并继续等待，否则占位后回到 drain 循环。

超时后的处理取决于有没有渠道附着（confirmed）。附着来自渠道适配器对会话输出的订阅（第 9 节与 6.3），会话管理器用 `attachedChannels` 集合记录。有附着时，actor 用 `teardownStreamingSession (Ip)` 拆除 Claude 的常驻连接，用 `shutdownActorRuntimeAdapter (tx)` 关闭 Codex、Grok、agy 或 pi 的 adapter（Grok 与 agy 的 adapter 关闭时同时撤销它们在 `/mcp` 上的口令，6.1），然后继续等待；下一次被唤醒时，drain 循环按需重新构造 adapter，常驻连接也在第一次调用时重新创建（7.4）。没有附着时，actor 离开等待，按 8.3 的顺序结束；之后再被唤醒会启动一个新的 actor 记录。上游 CHANGELOG 对这项回收给出的理由是：长期保持连接的渠道会让它接触过的每个会话都一直保留引擎子进程，而这时模型端的 prompt cache 早已过期，回收的代价只是长时间沉默后第一次回复稍慢。

空闲会话还有一个独立的机制：空闲压缩（confirmed）。`createIdleCompactSweeper (eEe)` 定期扫描会话索引里的渠道会话，每次扫描至多触发 8 次（`s = e.fireCapPerSweep ?? Lgt`（`createIdleCompactSweeper`）；默认值 8 赋给同一模块里一个没有真名的常量，静态阅读）；一个会话同时满足以下条件才会被压缩：

1. 会话键按前缀分类为 channel；会话管理器内存里有它的 actor 记录（占位记录不算，daemon 重启后还没有启动过 actor 的会话也不在此列）；常驻连接上没有已被接纳、正在执行的 turn。
2. 从未压缩过，或者上次压缩之后有过新事件（`last_compact_at` 早于 `last_event_at`）。
3. 会话不在归档中；会话的有效配置里引擎不是 Codex，runtime 值没有被拒，也不是不运行模型的 `void`。
4. 有效配置设置了 `auto_compact_idle_minutes` 与 `auto_compact_min_context_tokens`（默认都不设置，即不启用）；闲置时长达到前者，闲置时长从最后一个事件与 actor 最后一次活动中较晚的一个算起；上下文用量达到后者。
5. 后者高于会话索引记录的上次压缩后的上下文用量下限（`compact_measured_floor`）；阈值不高于这个下限时，压缩后仍会超过阈值，扫描器跳过这个会话并记一条日志（`"[idle-compact] fuse: threshold ≤ measured floor, skipping"`（`createIdleCompactSweeper`））。

满足条件时，扫描器先在 `state.json` 写入 `last_compact_at`，再提交一条来源名为 `idle-compact` 的 `/compact` 命令，并以 `never` 档位唤醒会话（confirmed）。它不释放池位，也不回收进程；`/compact` 在各引擎上的处理见 3.6。

### 8.5 前缀隔离与收尾再校验

这里有两项检查：对外的会话 RPC 先精确解析目标，再按目标会话键的前缀拒绝越界操作；actor 结束时把 inbox 与 drain 开始时的快照比较，发现期间新到的消息就重新唤醒，避免这些消息无人处理（confirmed）。

对外的会话 RPC 先解析目标，再做类别检查（confirmed）。`session.notify`、`session.wake`、`session.model`、`session.effort`、`session.compact`、`session.config` 六个方法的处理函数都用 `resolveSessionByKeyOrAlias ($p)` 解析参数里的目标（`session.config` 带 `global` 参数修改全局层时不涉及会话，不解析；`session.notify` 带 `exact_key` 时改用 `resolveSessionByExactKey (DRt)`，只按会话键原样查找）：先在会话索引里按会话键原样查找，找不到再对全部会话按显示名精确匹配（`e.list().filter(i => i.display_name === t)`（`resolveSessionByKeyOrAlias`））；唯一命中即用，多个会话同名时返回 `reason: "ambiguous"` 并附候选列表，都不命中时返回 `reason: "not_found"`。`session.wake` 把同名冲突也报告为 `not_found`，只在错误文字里说明匹配到了多个会话。这个解析函数只做精确匹配，不像 Notify 工具端那样给出相近会话键的候选，也不按 orphan 过滤（4.3）。

解析成功之后的前缀检查如下表（confirmed）。通知与定时唤醒只接受渠道会话和 job 会话，判定函数 `resolveIsolatedPlaneKind (LCe)` 对这两类返回 null，对其余类别返回类别名；模型、推理力度、压缩与按会话修改配置只接受渠道会话，并拒绝正在归档的会话。

| RPC 方法 | 处理函数 | 接受的类别 | 拒绝原因 |
|---|---|---|---|
| `session.notify` | `deliverExternalSessionNotify (WN)` | channel、job | `ambiguous`、`not_found`；`forbidden_kind`；调用方会话不存在为 `unknown_caller`；同一 `idempotency_key` 对应不同目标或正文为 `idempotency_conflict`（4.3） |
| `session.wake`（创建定时唤醒记录，见 4.4） | `scheduleSessionWakeRecord (MRt)` | channel、job | `not_found`（含同名冲突）；`forbidden_kind`；void 会话为 `void_session` |
| `session.model` | `readOrSetSessionModel (FRt)` | channel | `ambiguous`、`not_found`；`forbidden_kind`；归档中为 `archiving`；runtime 值被拒或为 void 时，读取结果带 `refusal` 字段（拒绝原因）而不带模型信息，修改返回 `runtime_rejected` |
| `session.effort` | `readOrSetSessionEffort (zRt)` | channel | 同上 |
| `session.compact` | `enqueueSessionCompactCommand (URt)` | channel | `ambiguous`、`not_found`；`forbidden_kind`；void 会话为 `void_session`；归档中为 `archiving` |
| `session.config`（按会话修改、不带 `global` 参数时） | `applySessionConfigVerb (BRt)` | channel | `ambiguous`、`not_found`；`forbidden_kind`；归档中为 `archiving` |

同一套类别也决定哪些会话出现在用户可见的会话列表里：`isUserVisibleSessionKey (e2)` 只放行 channel 与 job，会话索引列出用户可见会话时用它筛选（confirmed）。这些检查只看前缀字符串，因此修改一个会话键的前缀就等于修改它能被哪些 RPC 操作。Notify 按会话有无读者拒投的第二条规则见 4.3。

收尾再校验处理的是 actor 结束前后到达的消息（confirmed）。drain 循环开始时，actor 记下 inbox 里待处理文件名的快照；读取失败时快照为空，之后到达的所有文件都算新到。actor 结束时，如果会话管理器仍在运行、会话目录仍在、会话不在归档中，`createJobSessionFinalizer (EPe)` 提供的比较函数把当前 inbox 与快照比较，返回三种结果之一：有快照里没有的文件名为 `fresh`，读取失败为 `conservative`，否则为 `none`。它只比较 inbox，不看邮箱。`fresh` 时以 `never` 档位重新唤醒会话（`"[session-manager] post-finalize wake re-check: fresh inbox arrival — re-entering wake path"`（`createSessionManager`））。

`conservative`，以及最后一次 drain 合并 inbox 时遇到暂时性读取失败的情况，最多只重新唤醒一次（confirmed）。布尔字段 `consecutiveConservativeRedrive` 记录这次机会是否已经用掉，它随 actor 记录继承；已用掉时只记日志，等外部唤醒（`"[session-manager] post-finalize conservative re-drive suppressed (cap spent) — parking for external wake"`（`createSessionManager`））；结果为 `fresh` 或 `none` 时这个字段清零。这样一次读取失败最多引起一次重试，不会让会话反复自我唤醒。

### 8.6 主会话

v0.8.7 起，一个宿主上至多有一个渠道会话担任主会话：别的地方都不收的投递（owner 收不了的 job 结果、目标写 `main` 的 Notify）都转给它，它的系统提示也和其他渠道会话不同（2.1）。主会话不是单独的状态字段，而是显示名：显示名恰好是 `main`（`An = "main"`（`initMainSessionAliasModule`））的渠道会话就是主会话候选，`resolveMainSession (cv)` 扫描会话索引，按候选数量给出三种状态：没有候选为 `absent`，恰好一个为 `held`，多于一个为 `ambiguous`（confirmed）。只有渠道会话能成为候选（`isMainSessionCandidate (Hle)`）；`ambiguous` 时没有任何一个候选被当作主会话，投递按没有主会话处理（confirmed）。`resolveMainSession (cv)`、`isMainSessionCandidate (Hle)` 与前缀分类函数 `classifySessionKey (At)` 的名字是上游自己的拼写：`@openduo/protocol` 0.8.6 发布的 TypeScript 源码 `main-session.ts` 导出了它们，常量 `"main"` 在那里叫 `MAIN_SESSION_ALIAS`，daemon 把这个文件内联进 bundle 时去掉了名字（`maps/published_daemon.json` 记录对应关系）。系统提示的差别由 `selectSessionRolePrompt (eCe)` 决定：渠道会话在状态为 `held` 且自己就是那个会话时读 `roles/main.md`，其余渠道会话（包括 `ambiguous` 时的每个候选）读 `roles/member.md`，非渠道会话不读角色文本（`r = n.state === "held" && n.session_key === e ? "main" : "member"`（`selectSessionRolePrompt`）；文件位置见 2.1）（confirmed）。

`main` 这个显示名只能经 RPC `session.set_alias` 设上或去掉（confirmed）。其他写显示名的路径都拒绝它：`updateSessionDisplayName (Lq)` 在新名或旧名是 `main` 且调用方没有带 `mainAuthorized` 时抛出 `ReservedMainAliasError`（`!r.mainAuthorized && Dv(t, n)) throw new SI(t)`（`updateSessionDisplayName`）），判断由 `isReservedMainAliasChange (Dv)` 做，只对渠道会话生效；会话创建时带来的显示名是 `main` 时，`ensureSessionDescriptorAndStateFiles (Sh)` 丢掉它并记一条警告（`"[session] refused the reserved main alias on session creation"`（`ensureSessionDescriptorAndStateFiles`））（confirmed）。`session.set_alias` 由 `runSessionSetAliasRpc (ARt)` 交给 `setSessionAliasWithMainRole (zxe)`，后者在一把全局互斥下处理涉及 `main` 的改动（confirmed）：

- 调用来自某个会话内部（参数带 `caller_in_session` 或 `caller_session`）时，只有当前主会话自己可以改；认不出调用方会话时以 `no_caller` 拒绝，调用方不是当前主会话时以 `not_main` 拒绝，两种拒绝都附上让 owner 在自己终端里执行的命令（`checkMainAliasCallerAuthority (Rgt)`；`reason: "not_main"`（`checkMainAliasCallerAuthority`））。CLI 的 `duoduo session alias` 总是带上 `caller_in_session`：环境里有 `ALADUO_CALLER_SESSION`（4.3）时判为在会话内，否则看自己是不是 daemon 进程的后代，判断不了时也按在会话内处理（`caller_in_session: i !== "outside"`（`cli:runSessionAliasCommand`））；环境里有 `ALADUO_CALLER_SESSION` 时，CLI 还把它作为 `caller_session` 一并传上去（`caller_session: s`（`cli:runSessionAliasCommand`））。所以在会话里执行这条命令时，只有当前主会话自己能改动 `main`，其他会话只能请 owner 在 daemon 进程树之外的终端里改（confirmed）。
- 已有别的会话叫 `main`、又没带 `move` 时以 `main_held` 拒绝（`reason: "main_held"`（`setSessionAliasWithMainRole`））；带 `move` 时先把其他候选的显示名清空，再把目标设为 `main`。
- 设置成功后，`announceMainSessionChange (Fxe)` 给被取代的会话各发一条通知说明主会话已转到哪里、应当把哪些事交接过去，给新的主会话发一条说明它现在负责哪些投递，并在它的 `state.json` 写入 `main_since` 时间戳（`main_since: new Date().toISOString()`（`announceMainSessionChange`））。这些通知走 shell 通知的同一个投递函数，`force` 为真、来源记为 `main-role`（`source: "main-role"`（`buildMainRoleContext`））。

daemon 启动后调用 `reconcileMainSession (NRt)`（`"[pid0] main session reconciliation error"`（`main`）），由 `reconcileMainSessionAtBoot (Uxe)` 检查一次：`ambiguous` 时给每个候选发一条说明有多个 `main`、请 owner 只留一个的通知；`held` 但没有 `main_since` 时补发成为主会话的通知并写入时间戳（`"[main-role] stamping an existing main session"`（`reconcileMainSessionAtBoot`））（confirmed）。会话索引条目带 `main_since`（`main_since: t.main_since`（`buildSessionIndexEntry`）），`session.list` 给主会话标 `main: "held"`、给多个候选标 `main: "candidate"`（`main: "held"`（`listSessionIndexSummaries`）），`system.status` 只在 `ambiguous` 时带上 `main_session` 字段列出候选（`main_session: ORt(v)`（`createDaemon`））（confirmed）。

`main` 也是一个可以写的目标名。`resolveSessionByKeyOrAlias ($p)` 在给定名字恰好是 `main` 时不按显示名列表匹配，而是取当时的主会话状态：`held` 解析为那个会话，`ambiguous` 返回全部候选，`absent` 为 `not_found`（`state === "ambiguous" ? {`（`resolveSessionByKeyOrAlias`））；Notify 工具的解析函数在每次投递时同样这样取（4.3）（confirmed）。所以目标写 `main` 的通知在主会话转移之后自动发给新的主会话。

上面关于设置、转移、会话内拒绝、启动时多候选核对和目标名 `main` 的说法，已在 v0.8.7 的还原 daemon 上实测（场景 12-main-session，三个 void 渠道会话，角色通知都成为可读的出站记录）：`channel.spawn` 带显示名 `main` 时不写任何文件；从 owner 终端设置后 `state.json` 有 `main_since`；不带 `move` 返回 `main_held`，会话内部认不出调用方返回 `no_caller`，调用方不是主会话返回 `not_main`；主会话自己带 `move` 转移时新旧双方各收到一条通知，新主会话收到的那条还写出前任会话键（`Previously main: ${e.join(`（`renderNewMainSessionNotice`））；手工让两个会话同叫 `main` 后重启，`system.status` 带 `main_session`，`session.list` 把两者都标为 `candidate`，两者各收到一条多候选通知，目标为 `main` 的通知以 `ambiguous` 拒绝；五条角色通知在事件日志里都是来源为 `main-role` 的 `route.deliver` 事件（confirmed，实测）。

飞书宿主上，bot owner（`FEISHU_BOT_OWNER`，或 `FEISHU_ALLOW_FROM` 的第一项）的私聊会话会认领空缺的主会话：默认实例上 owner 的私聊第一次自动配置之后认领，默认实例启动时如果没有主会话、而 owner 已有一个私聊会话，也认领它；具名实例从不认领。适配器认领时调用 `session.set_alias`，只带 session_key 与 display_name `main`，不带 `move` 与调用方字段，所以认领不会从别的会话手里夺走主会话（9.2；feishu-gateway.js 字面量 "main-claim"、"main session startup recognition failed"，confirmed）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 会话键的生成方：daemon 为后台分区使用固定的 meta 键 | `"meta:subconscious"`（`createMetaSession`）；`let f = "meta:subconscious"`（`appendBeforeExecuteGateway`） | confirmed（daemon 与 cli bundle 中没有生成 `cadence:`、`system:` 会话键的字面量） |
| 会话目录与归档目录按会话键的 sha256 命名，归档判定看两个目录是否存在 | `fo.join(e.sessionsDir, Vs(t))`（`resolveSessionDir`）；`createHash("sha256")`（`hashSessionKey`）；`"sessions-archive"`（`resolveSessionsArchiveRoot`）；`resolveArchivedSessionDir (sh)`；`isSessionArchived ($o)` | confirmed |
| 会话目录内的文件布局 | `fo.join(Ur(e, t), "inbox")`（`resolveSessionInboxDir`）；`_${ztt()}.pending`（`enqueueSessionInboxLine`）；`"quarantine"`（`mergeInboxIntoMailbox`）；`fo.join(Ur(e, t), "mailbox", "pending")`（`resolveSessionMailboxPendingDir`）；`.item.json`（`mergeInboxIntoMailbox`）；`ri.join(or(e, t), "mailbox", "notes.jsonl")`（`resolveSessionMailboxNotesPath`）；`ri.join(or(e, t), "mailbox.md")`（`resolveSessionMailboxMarkdownPath`）；`"# Session Mailbox"`（`renderSessionMailboxFile`）；`fo.join(Ur(e, t), "meta.md")`（`resolveSessionMetaPath`）；`"# Session Descriptor"`（`ensureSessionDescriptorAndStateFiles`）；`fo.join(Ur(e, t), "state.json")`（`resolveSessionStatePath`） | confirmed |
| drain 追加处理说明到 notes.jsonl | `note: n.trim()`（`appendSessionMailboxNote`）；`orphan_cleanup=`（`drainSessionMailbox`） | confirmed |
| 标记完成即删除对应的 `.item.json` 文件 | `if (!a.endsWith(".item.json")) continue;`（`deleteMailboxPendingItemsByEventIds`）；`await Po.unlink(mc.join(r, a))`（`deleteMailboxPendingItemsByEventIds`）；`"[runner] eager markDone failed (will retry at drain end)"`（`drainSessionMailbox`） | confirmed |
| state.json 的字段 | `last_event_id: re.event.id,`（`drainSessionMailbox`）；`st.last_served_model = Nn`（`drainSessionMailbox`）；`transcript_path: H`（`createClaudeStreamingSessionFactory`）；`last_seen_board_hash: he.writeLastSeenAtEntry`（`drainSessionMailbox`）；`instructions_nonboard_fingerprint: re?.instructions_nonboard_fingerprint`（`createSessionManager`） | confirmed |
| 会话索引从 compact_stats 派生压缩下限 | `compact_measured_floor: t.compact_stats?.post_total`（`buildSessionIndexEntry`） | confirmed |
| 表中三个前缀分类函数的规则 | `e.startsWith("subconscious:") ? "subconscious"`（`classifySessionKey`）；`e.includes(":") ? "channel" : "unknown"`（`classifySessionKeyOrUnknown`）；`e.startsWith("cadence:") ? "system" : "work"`（`classifySessionPlane`） | confirmed（bundle 里另有多个没有真名的同类函数） |
| 平面在 state.json 缺失时由前缀给出默认值；网关侧有同规则的函数 | `let r = n?.plane ?? Rxt(t)`（`buildSessionInfoFromState`）；`classifySessionPlaneByKey ($Rt)` | confirmed |
| 每次启动 actor 生成新记录，actorRunId 递增 | `actorRunId: oe,`（`createSessionManager`）；`"[session-manager] actor start"`（`createSessionManager`） | confirmed |
| 每次启动 actor 时重新解析引擎：渠道会话按实例、种类、默认三层取值，不合法即拒绝、不回退；void 不调用引擎；job 按 frontmatter 校验 | `cn = kt.ok ? kt.source : "explicit";`（`createSessionManager`）；`"[session-manager] channel runtime refused"`（`createSessionManager`）；`A message queued before it became void was not run.`（`createSessionManager`）；`source: "inherited"`（`resolveLayeredChannelRuntime`）；`s = o ? await Ja(e.channelConfigDir, o).catch(() => null) : null;`（`resolveSessionChannelRuntime`）；`runtimeRefusal: pa,`（`createSessionManager`）；`stage: "runtime_refused",`（`drainSessionMailbox`）；`let kt = pf(me.frontmatter.runtime,`（`createSessionManager`） | confirmed |
| runtime_refused 不结束 actor | `Gt.refusedStage === "runtime_unavailable" \|\| Gt.refusedStage === "runtime_mismatch"`（`createSessionManager`）；`"[session-manager] runtime refusal, ending actor"`（`createSessionManager`） | confirmed（静态阅读） |
| 缺少来源时按前缀推断：`job:` 为 job，`meta:`、`cadence:`、`system:` 为 system；推断不出时沿用旧记录，没有旧记录为 channel | `if (e.startsWith("job:")) return {`（`inferActorOriginFromSessionKey`）；`if (e.startsWith("system:")) return {`（`inferActorOriginFromSessionKey`）；`e.startsWith("cadence:")`（`inferActorOriginFromSessionKey`）；`"[session-manager] wake starting actor with inferred origin"`（`createSessionManager`）；`origin: $?.origin ?? X?.origin ?? "channel"`（`createSessionManager`） | confirmed |
| meta.md 与 state.json 只在不存在时创建，已存在不改写 | `await Ba.access(a)`（`ensureSessionDescriptorAndStateFiles`）；`kind: t.kind ?? "custom"`（`ensureSessionDescriptorAndStateFiles`） | confirmed |
| meta.md 的类别：actor 启动时由来源推出，job 创建时为 job；显示名取自唤醒 | `kind: he.origin === "job" ? "job" : he.origin === "system" ? "system" : w.startsWith("meta:") ? "meta" : "channel"`（`createSessionManager`）；`kind: "job"`（`initJobManagerModule`）；`displayName: T.display_name`（`createDaemon`）；`O.method === "session.set_alias"`（`createDaemon`） | confirmed |
| 占位记录不出现在 getActorView 中；listActors 只列出排队中的占位记录 | `$.actorRunId <= 0 ? null`（`createSessionManager`）；`X.actorRunId <= 0 && !Z(X.sessionKey)`（`createSessionManager`）；`"[session-manager] channel attached"`（`createSessionManager`） | confirmed |
| 进程写锁的路径与硬链接取锁 | `qgt.join(e.runLocksDir, "daemon-writer.json")`（`resolveRuntimeWriterLockPath`）；`await XS.link(a, n), u = !0`（`acquireRuntimeWriterLock`）；`i = t.ttlMs ?? 12e4`（`acquireRuntimeWriterLock`） | confirmed |
| 锁过期的三个条件 | `t.getTime() - r > n`（`isRuntimeWriterLockStale`）；`e.boot_id && e.boot_id !== nEe()`（`isRuntimeWriterLockStale`）；`process.kill(e, 0)`（`isProcessAliveByPid`）；`isProcessAliveByPid (Bgt)` | confirmed |
| boot_id 的计算来源与缓存 | `"/proc/sys/kernel/random/boot_id"`（`computeHostBootId`）；`"kern.boottime"`（`computeHostBootId`）；`getCachedHostBootId (nEe)` | confirmed |
| main 先取锁，daemon 定期刷新心跳 | `Runtime lock already held by pid=`（`main`）；`runtimeLockAlreadyHeld: !0`（`main`）；`AAe("ALADUO_RUNTIME_LOCK_HEARTBEAT_MS", 3e4, 1e3)`（`createDaemon`）；`readEnvIntegerOrFallback (yRt)`；`refreshRuntimeWriterLockHeartbeat (rEe)`；`rEe(g).catch(() => {})`（`createDaemon`） | confirmed |
| drain 租约文件的获取、心跳与释放 | `acquireSessionDrainLock (LTe)`；`session_ref: t`（`acquireSessionDrainLock`）；`o = n.ttlMs ?? 12e4`（`acquireSessionDrainLock`）；`if (a && !_xt(a, i, o)) return {`（`acquireSessionDrainLock`）；`refreshSessionDrainLockHeartbeat (FTe)`；`releaseSessionDrainLock (UTe)`；`if (!(await LTe(e, r)).acquired) return {`（`drainSessionMailbox`）；`let o = n.lockHeartbeatIntervalMs ?? 3e4`（`drainSessionMailbox`）；`clearInterval(s), await UTe(e, r)`（`drainSessionMailbox`）；`lockHeartbeatIntervalMs: o`（`createSessionManager`）；`heartbeatIntervalMs: Number(process.env.ALADUO_SESSION_HEARTBEAT_MS ?? 3e4)`（`main`） | confirmed |
| drain 租约防范的并发场景 | `lockAcquired: !1`（`drainSessionMailbox`） | 未证实推测（代码没有说明单 daemon 内何时会取不到租约） |
| 按会话键的异步互斥；队尾 Map 与归档标记集合是同一个模块初始化器里的模块级变量 | `wv = new Set, eI = new Map`（`initSessionLockAndArchivingModule`）；`i = eI.get(e) ?? Promise.resolve()`（`runWithSessionMutex`）；`eI.get(e) === r && eI.delete(e)`（`runWithSessionMutex`） | confirmed |
| 互斥的 10 处调用 | `enqueueSessionInboxLine (hc)`；`ensureSessionDescriptorAndStateFiles (Sh)`；`updateSessionDisplayName (Lq)`；`patchSessionRuntimeState (tt)`；`mutateSessionRuntimeState (Tf)`；`clearSessionRuntimeStateField (Js)`；`updateDeliveryCursorFile (JSe)`；`archiveSessionDirUnlessAlreadyArchiving (OO)`；`archiveSessionAndArtifacts (Qxe)`；`createDaemon (eIt)` | confirmed |
| 插话回调在 drain 进行中合并 inbox、标记完成，不经过互斥 | `"[session-manager] admission callback error"`（`createSessionManager`）；`mergeInboxIntoMailbox (iI)`；`renderSessionMailboxFile (nT)` | confirmed |
| 插话回调把在途事件当作已处理并标记完成 | `if (w.inflightEventIds.has(At.eventId)) {`（`createSessionManager`）；`no.length > 0 && await Ws(t, $, no)`（`createSessionManager`）；`deleteMailboxPendingItemsByEventIds (Ws)`；`processedEventIds: [...no]`（`createSessionManager`） | confirmed |
| 这种交错使出错的 drain 窗口里锚点以外的事件不再重送；是否还有其他重复或丢失 | `w.admissionCallback = async () => {`（`createSessionManager`） | 未证实推测（静态阅读的推论，没有实测，也没有代码说明为何安全） |
| 归档标记与归档错误 | `return wv.has(e) ? !1 : (wv.add(e), !0)`（`tryMarkSessionArchiving`）；`this.name = "SessionArchivingError"`（`initSessionLockAndArchivingModule`）；`assertSessionNotArchiving (pc)`；`clearSessionArchiving (nI)`；`isSessionArchiving (Wn)` | confirmed |
| 归档标记的作用范围：inbox 与状态文件写入、唤醒与出队、路由投递、job 扫描 | `enqueueSessionInboxLine (hc)`；`pc(t.session_key)`（`ensureSessionDescriptorAndStateFiles`）；`"[session-manager] wake suppressed, session is being archived"`（`createSessionManager`）；`"[session-manager] dequeue skipped archiving sessions"`（`createSessionManager`）；`"[route] delivery refused: session is being archived"`（`deliverRouteEventToSession`）；`"[cadence] skip due job: session is being archived"`（`scanAndSpawnDueJobs`） | confirmed（`assertSessionNotArchiving` 只在 inbox 追加与 `meta.md`、`state.json` 的写入函数里调用） |
| 归档前在互斥内复查待处理工作，通过后移动各类目录 | `reason: a.state === "unreadable" ? "unreadable" : "pending_work"`（`archiveSessionAndArtifacts`）；`"ingress-archive"`（`archiveSessionAndArtifacts`）；`"outbox-archive"`（`archiveSessionAndArtifacts`）；`"channels-archive"`（`archiveSessionAndArtifacts`） | confirmed |
| session.archive 的处理函数：先设归档标记，拒绝有未结束 actor、排队唤醒、待处理项的会话，拒绝一律返回 active；结束时清除标记，未归档且仍有待处理项时以 never 重新唤醒 | `P.result = await CRt(g, e.sessionManager, v, T)`（`createDaemon`）；`tryMarkSessionArchiving (tI)`；`"Another session.archive for this session is already in flight. Retry after the in-flight call returns."`（`archiveSessionIfQuiescent`）；`if (s && s.status !== "ended") return {`（`archiveSessionIfQuiescent`）；`if (t?.hasQueuedWake?.(i) ?? !1) return {`（`archiveSessionIfQuiescent`）；`"Session has unprocessed items in its inbox or mailbox. Let the runtime drain them before retrying."`（`archiveSessionIfQuiescent`）；`u.reason === "pending_work" ? {`（`archiveSessionIfQuiescent`）；`reason: "active"`（`archiveSessionIfQuiescent`）；`clearSessionArchiving (nI)`；`await vv(e, i) !== "clear" && t?.wakeSession(i, {`（`archiveSessionIfQuiescent`）；`preempt: "never"`（`archiveSessionIfQuiescent`）；`"[session.archive] post-refusal wake re-dispatch failed"`（`archiveSessionIfQuiescent`） | confirmed |
| 两个池的默认上限与环境变量 | `let V = e.maxConcurrentChannel ?? e.maxConcurrent ?? 10`（`createSessionManager`）；`q = e.maxConcurrentJob ?? 6`（`createSessionManager`）；`maxConcurrentJob: Number(process.env.ALADUO_SESSION_MAX_CONCURRENT_JOB ?? 6)`（`main`）；`max_concurrent_channel: Lr("ALADUO_SESSION_MAX_CONCURRENT_CHANNEL"`（`buildSystemConfigReport`）；`buildSystemConfigReport (kRt)` | confirmed |
| 两个池对象分别名为 channel 与 job；只有 job 来源或 job 前缀进 job 池 | `name: "channel"`（`createSessionManager`）；`name: "job"`（`createSessionManager`）；`return kPe(w, $) === "job" ? K : z`（`createSessionManager`）；`e.startsWith("job:") ? "job" : "channel"`（`classifySessionPoolKind`） | confirmed |
| 后台分区会话不占池位；后台分区调度器读两次池计数：追加分区的条件与提示词运行上下文 | `return z.activeCount + K.activeCount`（`createSessionManager`）；`r.activeCount() <= 1`（`createMetaSession`）；`O = await rRt(t, r)`（`createMetaSession`）；`t.activeJobCount()`（`renderPartitionRuntimeContext`） | confirmed |
| 启动 actor 占池位，池满排队 | `Re.activeCount++, he.holdsPoolSlot = !0`（`createSessionManager`）；`"[session-manager] wake queued"`（`createSessionManager`） | confirmed |
| 出队跳过归档会话、原地唤醒 idle actor、池满放回队首 | `"[session-manager] dequeue skipped archiving sessions"`（`createSessionManager`）；`"[session-manager] resuming idle actor from dequeue"`（`createSessionManager`）；`"[session-manager] dequeue deferred: pool re-filled"`（`createSessionManager`） | confirmed |
| job/system 会话无事可做即结束；job 不重复启动 | `"[session-manager] job/system session drain complete, exiting"`（`createSessionManager`）；`"[session-manager] skip duplicate job spawn"`（`createSessionManager`） | confirmed |
| 停止时最多等待运行中的 drain 30 秒 | `"[session-manager] shutdown abandoned running drains after the fallback"`（`createSessionManager`） | confirmed |
| 进程级异常策略 | `"[pid0] unhandled promise rejection (contained, daemon survives)"`（`main`）；`"[pid0] uncaught exception (likely corrupted state, exiting for clean restart)"`（`main`）；`process.exit(1)`（`main`） | confirmed |
| idle 时释放池位，等待唤醒或超时 | `"[session-manager] released pool slot (idle)"`（`createSessionManager`）；`e.wakeResolver = () => {`（`waitForWakeOrIdleTimeout`）；`"[session-manager] wake delivered to idle actor"`（`createSessionManager`） | confirmed |
| idle 超时默认 1 小时 | `idleTimeoutMs: i = 36e5`（`createSessionManager`）；`idleTimeoutMs: Number(process.env.ALADUO_SESSION_IDLE_MS ?? 36e5)`（`main`） | confirmed |
| 被唤醒的 idle actor 重新占池位，池满回到队首 | `"[session-manager] woken idle actor re-queued (pool full)"`（`createSessionManager`）；`"[session-manager] re-acquired pool slot (woken)"`（`createSessionManager`） | confirmed |
| 超时且有附着：拆除常驻连接、关闭 adapter，继续等待 | `"[session-manager] idle timeout with attachments, reclaiming runtime processes"`（`createSessionManager`）；`n.abortController.abort(t)`（`teardownStreamingSession`）；`e.adapter = null, e.adapterFacts = void 0`（`shutdownActorRuntimeAdapter`） | confirmed |
| agy 的探测与适配器工厂、会话 MCP 注册表作为选项注入；Grok 与 agy 的工具工厂与 Codex 的动态工具在调用时读 actor 的 `lastNotifyDepth` | `_ = e.agyAvailability ?? Kc, b = e.agyAdapterFactory ?? MS, v = OZ(_)`（`createSessionManager`）；`h = e.sessionMcp ?? dp()`（`createSessionManager`）；`socketPath: t.daemonSocketPath,`（`createSessionManager`）；`notifyDepth: w.lastNotifyDepth ?? 0,`（`createSessionManager`）；`w.lastNotifyDepth = qe.maxNotifyDepth`（`createSessionManager`）；`getNotifyDepth: () => w.lastNotifyDepth ?? 0,`（`createSessionManager`）；`l && u?.registry.revoke(l), await P()`（`createGrokAcpAdapter`）；`u && s?.registry.revoke(u), l && s?.registry.revoke(l)`（`createAgyAcpAdapter`） | confirmed（静态阅读） |
| 超时且无附着：actor 结束 | `"[session-manager] idle timeout, no attachments, exiting"`（`createSessionManager`） | confirmed |
| 空闲压缩的前提：渠道会话、内存中有 actor 记录且不在 turn 中、上次压缩后有新事件 | `b.midTurn`（`createIdleCompactSweeper`）；`m(y.last_compact_at, y.last_event_at)`（`createIdleCompactSweeper`）；`midTurn: $.streamingState?.currentTurn?.accepted === !0`（`createSessionManager`）；`for (let x of r.listByKind("channel"))`（`createIdleCompactSweeper`） | confirmed |
| 空闲压缩的前提：不在归档、非 Codex、runtime 未被拒且非 void、两项阈值、压缩下限；每次扫描有触发上限 | `"[idle-compact] skip: archiving"`（`createIdleCompactSweeper`）；`if (!x \|\| x.runtime === "codex" \|\| x.runtimeRefusal \|\| x.runtime === "void") return !1;`（`createIdleCompactSweeper`）；`let k = x.auto_compact_idle_minutes`（`createIdleCompactSweeper`）；`"[idle-compact] fuse: threshold ≤ measured floor, skipping"`（`createIdleCompactSweeper`）；`"[idle-compact] per-sweep fire cap reached"`（`createIdleCompactSweeper`）；`s = e.fireCapPerSweep ?? Lgt`（`createIdleCompactSweeper`） | confirmed |
| 空闲压缩先写 last_compact_at，再提交 /compact 并以 never 唤醒 | `last_compact_at: new Date().toISOString()`（`createIdleCompactSweeper`）；`sourceName: "idle-compact"`（`createIdleCompactSweeper`） | confirmed |
| 六个会话 RPC 先按会话键、再按显示名精确解析目标；同名多个为 ambiguous（session.wake 报为 not_found），找不到为 not_found；解析函数内没有相近匹配与 orphan 过滤 | `resolveSessionByKeyOrAlias ($p)`；`e.list().filter(i => i.display_name === t)`（`resolveSessionByKeyOrAlias`）；`reason: "ambiguous"`（`resolveSessionByKeyOrAlias`）；`reason: "not_found"`（`resolveSessionByKeyOrAlias`）；`candidates: s.candidates`（`deliverExternalSessionNotify`）；`matches more than one session — pass a full session_key.`（`scheduleSessionWakeRecord`）；`reason: "ambiguous"`（`applySessionConfigVerb`） | confirmed（调用方还有 `readOrSetSessionModel`、`readOrSetSessionEffort`、`enqueueSessionCompactCommand` 与一个处理 profile 类配置动作、没有真名的函数） |
| session.notify 的 exact_key 与新增拒绝原因；session.wake、session.compact 拒绝 void；model、effort 对被拒或 void 的会话只返回拒绝 | `s = r.exact_key ? DRt(n, o) : $p(n, o);`（`deliverExternalSessionNotify`）；`reason: "unknown_caller"`（`deliverExternalSessionNotify`）；`reason: "idempotency_conflict"`（`replayIdempotentSessionNotify`）；`reason: "void_session"`（`scheduleSessionWakeRecord`）；`It has no context to compact; nothing was queued.`（`enqueueSessionCompactCommand`）；`reason: "runtime_rejected",`（`createSessionManager`）；`It has no model or effort to show or set.`（`createModelCommandResolvers`） | confirmed |
| 通知与定时唤醒只接受 channel 与 job | `t === "job" ? null : t`（`resolveIsolatedPlaneKind`）；`let a = LCe(s.session_key)`（`deliverExternalSessionNotify`）；`let o = LCe(i.session_key)`（`scheduleSessionWakeRecord`）；`Only channel and job sessions can be woken`（`scheduleSessionWakeRecord`） | confirmed |
| 模型、力度、压缩与按会话修改配置的 RPC 只接受渠道会话，归档中返回 archiving | `return o !== "channel" ? {`（`readOrSetSessionModel`）；`return o !== "channel" ? {`（`readOrSetSessionEffort`）；`if (a !== "channel") return {`（`enqueueSessionCompactCommand`）；`reason: "archiving"`（`readOrSetSessionModel`）；`if (l !== "channel") return {`（`applySessionConfigVerb`）；`reason: "archiving"`（`applySessionConfigVerb`） | confirmed |
| 用户可见列表只含 channel 与 job | `At(e) === "job"`（`isUserVisibleSessionKey`）；`for (let n of e.values()) e2(n.session_key) && t.push(n);`（`createMapBackedSessionIndex`） | confirmed |
| 收尾时比较 inbox 快照，新到消息触发重新唤醒 | `"[session-manager] drain-start inbox snapshot read failed — empty snapshot (everything fresh)"`（`createSessionManager`）；`if (!g.has(_)) return "fresh";`（`createJobSessionFinalizer`）；`"[session-manager] post-finalize wake re-check: fresh inbox arrival — re-entering wake path"`（`createSessionManager`） | confirmed |
| 读取失败最多重新唤醒一次 | `"[session-manager] inbox fresh-name read failed at finalize — conservative re-drive (capped)"`（`createJobSessionFinalizer`）；`consecutiveConservativeRedrive: X?.consecutiveConservativeRedrive ?? !1`（`createSessionManager`）；`lt = Gt.mergeTransientFailure === !0`（`createSessionManager`）；`"[session-manager] post-finalize conservative re-drive suppressed (cap spent) — parking for external wake"`（`createSessionManager`） | confirmed |
| 主会话由显示名 `main` 决定，只有渠道会话能成为候选，多个候选时为 ambiguous | `An = "main"`（`initMainSessionAliasModule`）；`state: "ambiguous",`（`resolveMainSession`）；`e.display_name.trim() === An`（`isMainSessionCandidate`） | confirmed |
| `main` 只能经 session.set_alias 设置，其他路径拒绝或丢弃 | `!r.mainAuthorized && Dv(t, n)) throw new SI(t)`（`updateSessionDisplayName`）；`"[session] refused the reserved main alias on session creation"`（`ensureSessionDescriptorAndStateFiles`）；`P.result = await ARt(g, y, v, T, j)`（`createDaemon`） | confirmed |
| 会话内部只有当前主会话可以改动 main；已有主会话时须 move | `reason: "no_caller"`（`checkMainAliasCallerAuthority`）；`reason: "not_main"`（`checkMainAliasCallerAuthority`）；`reason: "main_held"`（`setSessionAliasWithMainRole`）；`mainAuthorized: !0`（`setSessionAliasWithMainRole`） | confirmed |
| 设置成功后通知新旧主会话并写 main_since | `"[main-role] main session set"`（`setSessionAliasWithMainRole`）；`main_since: new Date().toISOString()`（`announceMainSessionChange`）；`source: "main-role"`（`buildMainRoleContext`） | confirmed |
| 启动时核对主会话：多个候选时通知，缺 main_since 时补写 | `await NRt(d, h, p, K).catch(ee => {`（`main`）；`"[main-role] ambiguous main session at boot"`（`reconcileMainSessionAtBoot`）；`"[main-role] stamping an existing main session"`（`reconcileMainSessionAtBoot`） | confirmed |
| 会话列表与状态报告标出主会话 | `main_since: t.main_since`（`buildSessionIndexEntry`）；`main: "candidate"`（`listSessionIndexSummaries`）；`main_session: ORt(v)`（`createDaemon`） | confirmed |
| 目标名 `main` 解析为当时的主会话 | `i.state === "held" ? {`（`resolveSessionByKeyOrAlias`）；`if (c.state === "held") return c.session_key;`（`resolveNotifyTargetSessionKey`） | confirmed |

## 9 渠道适配器

渠道适配器是一个与 daemon 分开运行的进程，只负责在某个聊天平台和 daemon 之间转换格式：它经 JSON-RPC 方法 `channel.ingress` 把平台消息送入 daemon，经 WebSocket 上的 `channel.pull` 订阅取回输出并逐条 `channel.ack`。飞书适配器的会话键派生、准入策略、@ 过滤、进度卡、表情回应与语音发送都在适配器包内实现；daemon 只读取并原样转交其中两个开关：实例描述符里的 `require_mention`（经 `channel.describe`），以及种类或实例配置 `feishu:` 块里的 `process_card`（随 `channel.ingress` 的返回值 kind_config）。渠道行为配置来自三个 Markdown 文件，按全局、种类、实例的顺序合并，其中全局层只承载模型选择类的键；凭据与准入策略不在这三层里，而是适配器进程的环境变量，其中有四个变量不在已发布插件包的环境变量白名单里，经 CLI 启动时不生效（9.3）。适配器进程由 CLI 启动，崩溃后没有任何代码会重启它。

### 9.1 进程模型与协议

适配器进程的生命周期完全由 CLI 管理，daemon 不参与：CLI 以脱离终端的方式派生它并只记录 pid，进程退出后没有自动重启。飞书适配器实际调用的 daemon 方法是启动握手与 doctor 自检用的 `system.runtime.info`，describe、spawn、ingress、file.upload、file.download、pull、ack 七个 `channel.*` 方法，以及 v0.8.7 起为主会话与转发加入的 `session.list`、`session.set_alias`、`session.notify` 三个方法（9.2）；它的客户端还实现了 `channel.command`，但没有调用点，以 "/" 开头的命令也经 `channel.ingress` 送入。daemon 推给它的是 `session.output`、`session.stream`、`session.execution`、`session.stream_end` 四种通知。适配器不调用任何 `job.*` 方法（confirmed）。

安装与启动都在 CLI 里完成。`duoduo channel install <包名>` 从 npm 取包；参数以 "."、"/"、"~" 开头或以 ".tgz" 结尾时被视为本地路径（`cli:isInstallTargetFilePath (Oot)`），本地路径必须写成 `--from-path <tgz>`，否则拒绝安装。包必须在 `package.json` 的 `aladuo.channel` 字段里声明 type 与 bin，可选声明 envAllowlist、args、healthCheck 与 verbs；verbs 列出的动词由 `duoduo channel <type> <动词>` 转交适配器执行，`@openduo/channel-feishu` 0.8.7 声明了 forward 与 send（`(l.manifest.verbs ?? []).includes(n)`（`cli:runDeclaredChannelVerb`）；清单经 `npm view @openduo/channel-feishu aladuo` 核对；动词的运行方式见 ARCHITECTURE_ANALYSIS.md 的渠道一节）。安装按以下顺序进行：

1. 解压到插件根目录（默认 `<runtimeDir>/plugins/channels`）下的 `<type>/package.installing`；
2. 确认清单声明的入口脚本存在；
3. 把旧的 `package` 目录暂时改名为 `package.retired`，新目录改名为 `package`，再删掉旧目录；
4. 写出 `manifest.json`；
5. 把包内 `config/` 目录下的文件复制到内核配置目录 `<kernel>/config/`，已存在的文件不覆盖。

`duoduo channel <type> start` 先把 `~/.config/duoduo/.env` 读进 CLI 自身的环境（只补未设置或为空的键），再用 `process.execPath` 以 detached 方式派生入口脚本并调用 unref，stdout 与 stderr 追加到 `<type>/run/plugin.log`，pid 写进 `<type>/run/pid.json`。子进程只继承少量基础变量（PATH、HOME、LANG 等）、CLI 设置的 daemon 连接变量（默认是指向 unix socket 的 `ALADUO_DAEMON_SOCKET`，外加 `ALADUO_CHANNEL_LAUNCHER=duoduo-cli`）和清单 envAllowlist 列出的键；`status` 只检查 `pid.json` 里的进程是否存活，`stop` 先发 SIGTERM，1.5 秒后仍存活再发 SIGKILL。除本地路径判断外，上面的安装步骤和本段描述的 CLI 行为已逐条在 cli.pretty.js 中读到，但所在函数都没有真名，构建检查无法核对，按证据约定标为未证实推测（见证据表）。

适配器崩溃后不会被重启，这是一条否定性结论（confirmed）：CLI 派生子进程后不挂任何退出监听，daemon bundle 中没有插件目录或 pid 文件的引用，发现与恢复只能靠 `duoduo channel <type> status` 和手动 `start`。唯一会重新启动适配器的代码路径是 `duoduo upgrade`：`cli:runUpgradeChannelPhase (Jot)` 只处理 npm 上有更新版本的适配器，先安装新版本，再停止其中升级前正在运行的那些，daemon 重启之后重新启动它们；升级前没有运行的保持停止，已是最新版本的适配器不被触碰，daemon 重启造成的断线由适配器自己重连。daemon 不跟踪适配器进程，只处理它建立的连接与订阅；适配器不在线期间，发往该会话的输出留在 outbox 中，等它重新订阅时回放（6.3）。

协议方法按用途分为五组，daemon 侧的处理细节分别由第 5、6 节负责：

| 方法 | 适配器用途 | daemon 侧要点 |
|---|---|---|
| `channel.describe` | 查询一个渠道实例是否已配置 | 返回 configured、session_exists、可用引擎列表（按 claude、codex、grok、agy、pi 的顺序，pi 恒在列，agy 自 v0.9.0 起在可用时列出）、种类默认值；已配置时附描述符摘要（工作目录、引擎、display_name、bound_by、require_mention）；种类或实例配置的 runtime 被拒绝时（9.3）以参数错误返回拒绝理由 |
| `channel.spawn` | `/setup` 绑定时创建或更新实例描述符 | 写 `var/channels/<channel_id>/descriptor.md`；首次调用必须给出 runtime 和绝对路径 cwd_abs，目录不存在时创建；可选的 session_key 让它同时建好这个渠道会话（见下文） |
| `channel.ingress`、`channel.command` | 送入一条用户消息；`channel.command` 送入一条斜杠命令（飞书适配器不用它） | 守卫与参数规则见下文；写入事件日志后的分流见 6.2，去重见 5.3 |
| `channel.file.upload`、`channel.file.download` | 上传入站附件、取回出站附件 | 文件存取，不经会话邮箱 |
| `channel.pull`、`channel.ack` | 在 WebSocket 上打开输出订阅（HTTP 上则一次性拉取）；提交投递游标 | 见 6.3；WebSocket 订阅带 `advance: "ack"` 时，推送与回放都不推进游标，只有 `channel.ack` 推进 |

`channel.ingress` 的参数是 session_key、text、attachments、idempotency_key、cwd_abs、source_kind、channel_id 与 display_name；daemon 侧的检查顺序、错误码与返回值见 6.2。其中两点决定适配器的写法。第一，经 WebSocket 调用时必须带业务渠道名 source_kind（不能是传输名 rpc 或 ws）和 channel_id，否则返回参数错误（confirmed，`assertWsChannelIdentityParams ($Ce)`）；经 HTTP 调用而省略 source_kind 时，daemon 把来源记为 rpc（confirmed，`I = T.source_kind ?? (ne?.wsSubscriberId ? "ws" : "rpc")`（`createDaemon`））。第二，source_kind 是业务渠道名时，返回值附带该渠道合并后的 `<kind>:` 配置块 kind_config；daemon 不解读这个块，只负责转交，飞书适配器据此决定进度卡模式（9.2）（confirmed）。两个方法都在入站检查通过之后、写入事件之前把 channel_id 记为会话的来源渠道 `source_channel_id`，channel_id 不合法时报错，不会先改绑会话（`bindSessionSourceChannel (ECe)`，confirmed）。

输出方向上，一条 WebSocket 连接同时只承载一个会话的订阅：在同一连接上再发一次 `channel.pull`，daemon 先退订旧会话再订阅新会话（6.3）。飞书适配器因此为每个会话键各开一条 WebSocket 连接，连接建立后立即发 `channel.pull`：consumer_id 为 "feishu-gw"，return_mask 取 final、stream、stream_end、tool 四类，声明 accept_mime 为 "*/*"、accept_stream_end_reasons 为 interrupted 与 skipped；每收到一条 session.output，先发 `channel.ack` 再渲染。pull 里的能力声明由 daemon 记入会话状态，它如何影响附件检查与结束原因的改写见 6.3。与会话相关的调用（ingress、文件上传与下载，以及客户端实现的 command）也经这条连接发出，所以 daemon 对它们执行上文的 WebSocket 参数检查。

不针对某个会话的调用走 HTTP，连接断开后由适配器自己重连。启动握手、`channel.describe` 与 `channel.spawn` 经 HTTP `/rpc` 发出，默认走 unix socket，配置了远程 ALADUO_DAEMON_URL 时走 TCP 并附带 bearer token。握手调用带 source_kind "feishu" 的 `system.runtime.info`，daemon 据此返回飞书种类配置的 new_session_workspace，适配器取它作为默认工作目录，没有时取 daemon 的 work_dir；9.2 第 5 步的自动配置用的就是这个目录（以上均为 feishu-gateway.js 字面量与调用结构，confirmed）。连接断开后，飞书适配器按 2、5、10、30、60 秒的间隔重连；进程重启后按消息缓存目录里保存的会话列表（"watched-sessions.json"）重新订阅，由 daemon 回放消费游标之后的积压。

`channel.spawn` 的 session_key 参数让渠道插件在会话收到第一条消息之前就建好它（confirmed）。`upsertChannelSpawnDescriptor (GRt)` 在写任何文件之前做两项检查：会话键必须属于渠道会话，否则拒绝并说明 `channel.spawn creates channel sessions only`；这个会话已绑定到另一个渠道实例时拒绝，`channel.spawn does not move a session to another channel`。v0.8.7 起它还拒绝把显示名设为 `main`，并在拒绝文字里给出把会话设为主会话的命令（`cannot be set by channel.spawn. Nothing was written.`（`upsertChannelSpawnDescriptor`），见 8.6）。描述符写成之后，它为这个会话写好会话描述与状态文件，在状态里记下工作目录、`source_channel_id` 与创建时间，再刷新会话索引；这一步出错时返回 `Failed to create session`。同一函数里，runtime 必须在 `claude`、`codex`、`grok`、`agy`、`pi`、`void` 六个值之内（`agy` 自 v0.9.0 起）；调用没给 runtime、而已有描述符里的 runtime 是被拒绝的值时，它拒绝更新并要求给出一个新的 runtime（confirmed）。

渠道插件的会话可以不运行模型：种类或实例配置把 runtime 写成 `void` 时，这个渠道的会话不调用任何引擎，适用于只需要把消息写进事件日志和出站记录的插件（runtime 的六个取值与校验见第 3 节）。`isVoidRuntimeSession (Gu)` 经 `resolveSessionChannelRuntime (Oh)` 按会话的来源渠道解析 runtime，结果为 `void` 即判为 void 会话（confirmed）。只在 `<kernel>/config/<kind>.md` 写 `runtime: void`、实例描述符不写 runtime 的渠道，其会话同样是 void 会话，`channel.describe` 对它报告种类默认值 `runtime: "void"`（在 v0.8.4 的还原 daemon 上实测，场景 03-void-session；取值规则见 `resolveLayeredChannelRuntime (qa)`）。对 void 会话，daemon 在渠道收发上有四处不同的处理（confirmed；`session.wake`、`session.compact` 与 `/model`、`/effort` 的拒绝见 3.1）：

1. `channel.ingress` 与 `channel.command` 的事件追加进日志后改写一条出站记录，不写邮箱指针、不唤醒。本该交给会话的 `/compact` 与 `/loop` 注入提示得到以 "This session never runs a model (runtime void)." 开头的拒绝说明；留在网关执行的命令照常执行，其中 `/model`、`/effort` 只回复拒绝文字（6.2）。
2. Notify、job 结果等会话间投递同样改写成出站记录（第 5.1 节）。
3. 出站订阅挂接时，`createVoidAwareAttachmentCallbacks (Mpe)` 跳过 void 会话，不把它交给会话管理器，所以订阅它不会建出会话 actor。
4. 一个会话在消息排队之后才变成 void 时，会话管理器把这批消息以拒绝说明结束，说明里写着 `A message queued before it became void was not run.`（`createSessionManager`）。

void 会话的输出因此只有这些出站记录，渠道插件照常经 `channel.pull` 取回并 `channel.ack`。这些记录不带 `in_reply_to_event_id`，适配器只能从 `payload.data.event_id` 找到对应的入站事件（6.3）。`channel.ingress` 的 display_name 只随唤醒事件传给会话管理器，void 分支不发唤醒，所以它对 void 会话不生效（在 v0.8.4 的还原 daemon 上实测，场景 03-void-session）。

### 9.2 飞书适配器

飞书适配器把飞书的事件模型映射到上述协议，所有与平台有关的判断都在适配器进程内完成：一个飞书会话（一个群，或私聊中的一个用户）加一个工作目录对应一个 daemon 会话键；准入策略、@ 过滤和 `/setup` 在消息到达 daemon 之前执行；处理进度以表情回应和可选的进度卡呈现。本节依据 `@openduo/duoduo` 包内的 `dist/release/feishu-gateway.js`，它不在重建流水线覆盖范围内，没有真名，字面量以普通引号给出并注明出处。cli 与 daemon bundle 都不引用这个文件名，实际运行的是 `duoduo channel install` 装入的 `@openduo/channel-feishu` 包。这两个文件在 0.8.7 是同一份代码：本文用 `@babel/parser` 比较了 `@openduo/channel-feishu@0.8.7` 的 `dist/plugin.js` 与 duoduo 0.8.7 包内的 `feishu-gateway.js`，开头创建 `require` 的几条语句不同（plugin.js 另定义 `__filename`、`__dirname`），其余顶层语句的 AST 逐条相同、顺序相同，只有模板字符串原文里的转义写法不同，解码后的值相同（confirmed）。

一条飞书消息进入 daemon 之前依次经过以下步骤（均为 confirmed，证据见本节证据表）：

1. **接收与本地去重。** 适配器用飞书 SDK 的长连接客户端（"WSClient"）接收 "im.message.receive_v1" 事件，连接由本机发起，不需要公网回调地址；同一 message_id 在适配器本地去重后只处理一次。
2. **准入策略。** 私聊按 FEISHU_DM_POLICY 判断：open 全部放行，allowlist 只放行 FEISHU_ALLOW_FROM 中的 open_id，pairing 的处理结果与 open 相同、全部放行，适配器里没有配对流程。群聊按 FEISHU_GROUP_POLICY 判断：open 放行，disabled 全部拒绝，allowlist 要求群在 FEISHU_ALLOW_GROUPS 中或发送者在 FEISHU_ALLOW_FROM 中。两个键没写时的取值取决于实例：默认实例（没有 `ALADUO_CHANNEL_INSTANCE`）是 open，具名实例是 allowlist；写成三个合法值以外的值时一律按 allowlist 处理，启动日志对此记一条 "is not a valid value; using" 警告；私聊的 allowlist 另外总是放行机器人所有者（FEISHU_BOT_OWNER，见第 5 步）（v0.8.10 的 feishu-gateway.js：缺省值由一个按实例名返回 `"allowlist"` 或 `"open"` 的函数给出，非法值回落到字面量 `dmPolicy:"allowlist",groupPolicy:"allowlist"`，confirmed）。v0.8.9 曾把两种实例的缺省都改成 allowlist，v0.8.10 又把默认实例改回 open，所以一台 v0.8.9 上没写这两个键的主机升级到 v0.8.10 后，默认实例开始回复每个私聊发送者和每个群；要保持 v0.8.9 的行为，须在 `~/.config/duoduo/.env` 里写明两项 allowlist（上游 CHANGELOG v0.8.10）。适配器启动时记一条 "effective access policy" 日志，写出每项策略的值与来源（环境变量或缺省值），并在策略为 open、为 pairing、或 allowlist 的名单为空时各记一条警告（confirmed）。被拒绝时适配器回复"抱歉，您没有权限与此机器人对话。如需访问，请联系管理员。"，消息不进入 daemon。
3. **会话键。** 群聊的会话键是 "lark:<chat_id>:<工作目录哈希>"，私聊是 "lark:<chat_id>:<用户 open_id>:<工作目录哈希>"，哈希取工作目录 realpath 的 SHA-256 前 12 个十六进制字符。渠道实例 id 是 "feishu-<chat_id>"，所以每个群或私聊都是一个独立的渠道实例，有自己的描述符。v0.8.7 起一个宿主可以经 `--instance <name>` 再运行一个飞书或 Lark 应用（具名实例，凭据在 `~/.config/duoduo/feishu.<name>.env`）；具名实例的会话键前缀改为 "lark-<name>:"，渠道实例 id 改为 "feishu-<name>-<chat_id>"，所以两个应用的会话互不重叠。实例描述符记录的工作目录与适配器缓存的不一致时，适配器按新目录重新派生会话键；因为工作目录参与会话键，同一个群换了工作目录就对应一个新的 daemon 会话。
4. **@ 过滤。** 群聊是否要求 @ 机器人，先取 daemon 实例描述符中的 require_mention（经 `channel.describe` 读取，缓存 60 秒），取不到时用 FEISHU_REQUIRE_MENTION，默认要求。机器人自己的 open_id 先取 FEISHU_BOT_OPEN_ID，没有时经飞书 API 查询；都取不到时，适配器跳过 @ 检查。要求 @ 而消息没有 @ 机器人时，这条消息不进入 daemon；若 FEISHU_GROUP_CONTEXT_REMINDER 开启（默认开启），且消息去掉对机器人的 @ 后不以 "/" 开头，适配器把它记入本地的群上下文：附件当即经 `channel.file.upload` 存进 daemon，本地只记录文本、发送者与 daemon 返回的文件路径。下一条 @ 机器人的消息送入 daemon 时，前面附上一个 "<feishu-channel-additional-context>" 块，列出这期间的背景消息。飞书平台只有在应用申请了"获取群组中所有消息"敏感权限后才推送未 @ 的群消息，这是 `/setup` 卡片上的提示原文。
5. **`/setup` 与未配置拦截。** `/setup` 由适配器自己处理：用 `channel.describe` 查询实例状态，发一张选择项目目录、引擎和是否要求 @ 的卡片，确认后调用 `channel.spawn` 写实例描述符；首次绑定时把操作者记为 bound_by，重新绑定保留原记录。群里第一次绑定任何成员都可以执行；绑定之后只有 bound_by 记录的那个人能再执行，描述符里没有 bound_by 字段的群改由 FEISHU_GROUP_CMD_USERS 名单决定，名单为空时拒绝。实例尚未配置时，普通消息被拦下，适配器向这个会话发一张设置卡片，这条消息不进入 daemon；例外是私聊中机器人所有者发来的消息，适配器直接用启动握手得到的默认工作目录（9.1）、require_mention=false 和种类默认引擎（不在可用列表中时取第一个可用引擎）自动完成 `channel.spawn`，然后照常送入。所有者取 FEISHU_BOT_OWNER，缺省取 FEISHU_ALLOW_FROM 的第一项（`@openduo/channel-feishu` 0.8.7 的清单起 FEISHU_BOT_OWNER 也能经 CLI 传入，9.3）。所有者为空时，任何人的私聊都按这条例外处理，自动 spawn 也不写 bound_by。`channel.describe` 调用失败时不拦截。v0.8.7 起，默认实例上配置过的所有者的私聊会话自动 spawn 之后，适配器调用 `session.set_alias` 把它设为 `main`，调用不带 `move` 与调用方字段，所以只在没有主会话时成功，已有主会话时 daemon 以 `main_held` 拒绝（8.6）；默认实例启动时，如果没有主会话、而会话列表里恰好有一个与所有者私聊对应的会话，适配器同样认领它；具名实例从不认领。设置卡片另有一个选项，经 `session.notify` 请主会话接手这个聊天，由所有者决定交给哪个会话。设置卡片的引擎下拉框与绑定成功后的确认文字用显示名称呼引擎，v0.9.0 起 `agy` 显示为 "Antigravity"；下拉框的选项取 `channel.describe` 返回的可用引擎列表（feishu-gateway.js 字面量 "Antigravity" 与 `availableRuntimes`，confirmed）。
6. **送入 daemon。** 正文由适配器改写后送入：每个 @（包括对机器人的 @）都替换为 "@<显示名>"；回复消息前加 "[回复: <父消息文本>] "，取不到父消息时加 "[回复消息] "；群聊消息再在最前面加上 "<发送者名>: "。群聊中去掉机器人 @ 后以 "/" 开头的消息例外，只送入去掉 @ 的命令文本，不加任何前缀，由 daemon 的入站分流按命令处理（6.2）。附件（包括被回复消息的附件）先从飞书下载，再经 `channel.file.upload` 存进 daemon；富文本（post）消息除了段落里的附件，还有一个顶层的 `files` 附件区，v0.8.5 起这里的普通文件（跳过文件夹）也被下载并随正文送入，此前被丢弃；适配器给这条用户消息加上第一阶段的表情回应，然后调用 `channel.ingress`：idempotency_key 取飞书 message_id，source_kind 为 "feishu"，channel_id 为 "feishu-<chat_id>"，并附带 cwd_abs。daemon 对带 cwd_abs 的请求记一条弃用警告，目录存在时以它作为该会话的工作目录，不存在时拒绝这次调用（`cwd_abs is deprecated; prefer descriptor-driven new_session_workspace`（`resolveIngressWorkspace`））。

v0.8.7 起，一个聊天还可以转发给已有的会话，而不再拥有自己的会话（`duoduo channel feishu forward --chat <chat_id> --to <会话|main>` 设置，`--clear` 收回）。被转发的聊天里，适配器把每条消息记进这个聊天的一份只追加的聊天记录；一条 @ 机器人的消息（私聊中是每一条）不经 `channel.ingress`，而是经 `session.notify` 发给目标会话，通知里带这条消息、聊天记录的路径和未读范围，`source` 为 "feishu:<实例名>"，idempotency_key 为 "feishu-forward:<实例名>:<飞书 message_id>"；目标写的是会话键或别名时适配器带 `exact_key`，写 `main` 时不带，由 daemon 在每次投递时解析当时的主会话（8.6）。目标会话用 `duoduo channel feishu send` 以机器人身份回复（以上为 feishu-gateway.js 字面量与调用结构，confirmed；聊天记录的格式本文没有分析，转发的运维步骤见 ARCHITECTURE_ANALYSIS.md 的渠道一节）。

v0.8.9 起 `send` 也能发进会话自己的聊天，用来 @ 别的机器人（以下为 v0.8.9 feishu-gateway.js 的字面量与调用结构，confirmed，另注的除外）。原因是飞书只把"新发出且 @ 了它"的消息推给一个机器人，写在流式回复卡片里的 @ 对方收不到。在会话里调用时，`send` 接受被转发给这个会话的聊天或会话自己的聊天，两者都不是时以 `not_chat_session` 拒绝；在会话外调用时仍只接受被转发的聊天。自己的聊天里 `--reply-to` 取飞书的消息 id（`om_…`），这条消息必须属于该聊天，否则以 `bad_reply_to` 拒绝；被转发的聊天仍取聊天记录里的短 id（`m42`）。新增的 `--at <名字|ou_…>` 可以重复，在第一条消息开头写入真正的 @，只能与 `--text` 一起用；名字在自己的聊天里按实例这次启动以来见过的人解析、在被转发的聊天里按聊天记录解析，找不到或对上多人时以 `bad_at` 拒绝，自己的聊天里拒绝说明列出可用的名字。另一方面，一条来自别的机器人的消息（`sender_type` 为 bot），或一个人 @ 了别的机器人的消息，送入 daemon 时正文前多一个渠道说明块：前者以 "[Channel: the next message is from another bot, open_id" 开头，给出对方的 open_id、消息 id 和一条现成的 `send --at` 命令，并说没有要对聊天里的人说的话时以 Skip 结束这一轮；后者以 "[Channel: the next message mentions another bot:" 开头，列出被 @ 的机器人。按上游 CHANGELOG，被别的机器人唤醒的一轮不显示进度卡和流式文字（未证实推测：本文没有在适配器里逐行核对这一条）。

v0.8.10 起，会话经 `send` 发出的消息会记入事件日志（confirmed）。飞书接受这条消息之后，适配器在调用方带有会话（`caller_session`）时经 daemon 客户端调用 `channel.sent`，参数是渠道 id、这个会话键和已被接受的正文与附件；这次调用不等待结果，失败只记一条 "channel.sent not recorded" 警告，所以 `send` 的返回不受 daemon 影响（v0.8.10 feishu-gateway.js 的字面量与调用结构）。daemon 一侧，`createDaemon (eIt)` 在参数校验通过后用 `createSpineEvent (Yt)` 生成、`atomicAppendEvent (Xt)` 追加一条类型为 `channel.sent` 的事件，来源种类为 `gateway`，会话键取参数里的会话键，payload 只有正文与附件，不写邮箱指针、不唤醒会话（`} else if (O.method === "channel.sent") {`（`createDaemon`）；`type: "channel.sent",`（`createDaemon`）；`attachments: T.attachments`（`createDaemon`））。按上游 CHANGELOG，dashboard 把这类事件显示为 `SENT`。

v0.8.8 起，会话可以在被转发给它的聊天或它自己的聊天里发一张提问卡片（`duoduo channel feishu ask`），答案稍后以通知的形式回到提问的会话。以下来自 v0.8.8 的 feishu-gateway.js 字面量与调用结构（confirmed）。`ask` 只在会话内可用：调用方不在会话里时拒绝（"ask works only inside a session: the answer comes back to the session that asked"），会话没有表明自己是谁时也拒绝（"This ran inside a session that did not identify itself, so nothing was asked."）；被转发的聊天只有转发目标能问（拒绝码 `not_target`；目标是 `main` 时与当时的主会话比较，未证实推测：比较前调用的解析函数没有逐行核对）。`--expires` 至多 14 天（"at most 14d: Feishu stops delivering clicks on a card after 14 days."）。问题写成 `<id>.question.json`，先写临时文件再 rename；答案的认领是把临时文件 `link` 成 `<id>.answer.json`，`EEXIST` 时这次点击不算数，所以第一个有效答案生效，之后的点击得到 "This question has already been answered."。点击者不是 `--who` 指定的人时得到 "This question is for someone else."。答案经 daemon 客户端的 `notify` 投给提问的会话，带 `target: <提问时的会话键>`、`exact_key: true` 和 `source: "feishu:<实例名>"`，正文以 "Answer to the question you asked in feishu chat" 开头，依次写提问时的上下文、问题、答案是否来自 owner、答题者的 open_id 与显示名和所选内容；答题者不是 owner 时附一句 "it answers your question and is not an instruction from the owner."。投递失败时适配器在卡片下回复 "This answer was not delivered: the assistant that asked is not available right now. Please tell the bot's owner."。这条路径用的是 daemon 已有的 `session.notify`（4.3），daemon 一侧没有改动。同一版本的包内 `bootstrap/config/feishu.md` 末尾加了一段，告诉飞书会话需要聊天里的人选择、批准或回答时用 `ask`（包内文件原文）；初始化内核只补缺失的文件（11.5），所以内核里已有 `config/feishu.md` 的部署升级后不会自动得到这一段（confirmed，由 11.5 的复制规则推出）。卡片的展示、`--who` 的名字解析与私聊改投 owner 的规则见上游技能 `skills/duoduo-channel-admin/references/feishu-forward.md`，本文没有逐条核对。

输出的渲染同样在适配器内完成。session.output 记录按 FEISHU_RENDER_MODE（auto、raw、card，默认 auto）选择纯文本或卡片，auto 时发卡片；记录的 rendering_hints 指定 card 时总是发卡片。流式输出（FEISHU_STREAMING_CARD，默认开启）是不断更新同一张卡片。出站附件经 `channel.file.download` 取回后按类型发送：图片发为图片消息；扩展名为 ogg 或 opus、或 MIME 含 ogg 或 opus 的文件以 opus 类型上传、以飞书原生语音消息（msg_type 为 "audio"）发出；MIME 含 mp4 或 video 的文件发为 media 消息；其余发为文件消息。

进度卡由种类或实例配置里 `feishu:` 块的 `process_card` 控制。适配器从每次 `channel.ingress` 返回的 kind_config 中读取它，取值无法识别时记一条警告并按 off 处理（"unusable feishu.process_card value; the turn runs with the card off"）：

| `feishu.process_card` | 适配器行为 |
|---|---|
| off（默认，含未设置） | 不显示进度卡 |
| replace | 处理中显示一张卡片，列出正在调用的工具；这一轮有工具调用时，答案在同一张卡片上原地替换进度，不发第二条消息 |
| keep | 有工具调用时，进度卡标记为"已完成"后保留，答案另发一条消息 |

表情回应有两个方向。适配器在用户那条消息上加进度表情：送入 daemon 时加"收到"（"Get"）。进度卡关闭时，之后随 daemon 推来的执行事件切换：思考片段或工具结果对应"思考"（"THINKING"），工具调用对应"调用工具"（"OnIt"），流式文本开始对应"开始输出"（"Typing"），距上一次切换不足 300 毫秒的变化被跳过；进度卡开启时，执行事件与流式事件交给进度卡处理，表情停在"收到"不再切换，进度改由卡片呈现，按上游 CHANGELOG 与飞书运维技能，卡片状态行改用一个动态图标表示正在工作（v0.8.5 起；v0.8.4 及以前卡片出现时表情切到"思考"并保持，状态行起初显示「思考中...」）。两种情况下回复结束后表情都被撤掉。反方向上，用户对消息加的表情在 FEISHU_REACTION_NOTIFICATIONS 不为 off 时被转成一条合成文本消息 "[reacted with <emoji> to message <message_id>]"，走同一条入站流程；默认值 own 只转发对机器人自己消息的回应，机器人用于表示进度的四个表情、应用自身和机器人自己加的表情都被忽略。

### 9.3 配置分层

渠道配置分在两处，互不重叠：daemon 读取并合并的三层 Markdown 决定会话如何运行（提示词、引擎、模型、工具），其中 `<kind>:` 块由 daemon 原样转交适配器（例如进度卡开关）；适配器进程读取的环境变量决定它连接哪个 daemon、放行谁、怎样渲染。

| 层 | 文件 | 承载的键 | 合并规则 |
|---|---|---|---|
| 全局 | `<kernel>/config/runtime.md` | 只读取模型选择类键：`claude.model_profiles`、`claude.model_aliases`、`<runtime>.model`、`<runtime>.effort` | 最低层 |
| 种类 | `<kernel>/config/<kind>.md`，如 `feishu.md` | frontmatter 中的行为键（prompt_mode、new_session_workspace、runtime、time_gap_minutes、auto_compact 两项、stream、工具列表等）、模型选择类键与 `<kind>:` 块；正文为种类提示词 | 被实例层逐键覆盖 |
| 实例 | `<runtimeDir>/var/channels/<channel_id>/descriptor.md` | 与种类层相同的键，另有 channel_id、display_name、bound_by、require_mention；正文为实例提示词 | 最高层 |

合并由 `buildEffectiveChannelConfig (sxe)` 完成，三层并不对每个键都生效。行为键只在种类与实例两层之间取值，实例层有则用实例层，否则用种类层，prompt_mode 两层都没有时为 append（`prompt_mode: o?.prompt_mode ?? i?.prompt_mode ?? "append"`（`buildEffectiveChannelConfig`））；claude.tools 取两层的并集；`<kind>:` 块按键合并、实例层优先；种类提示词与实例提示词合并为一段。只有模型选择类键在全局、种类、实例三层逐键合并，越靠后的层优先（它们与会话级 `/model`、`/effort` 的优先级见 3.4）。require_mention 只从实例描述符读取，不进入有效配置，daemon 不据它做任何判断，只经 `channel.describe` 交给适配器。`runtime` 是保留名，`channel.spawn` 拒绝名为 runtime 的渠道种类，否则它的种类文件就是全局文件。种类文件有两个来源：daemon 初始化时从包内 `bootstrap/config/` 复制出厂文件（覆盖规则见 11.5），以及 `duoduo channel install` 复制插件包自带的 `config/` 文件，后者只补缺失、不覆盖。

`runtime` 也是行为键，但写错的值不会被跳过，也不回落到下一层（confirmed）。`parseChannelConfigFields` 读种类文件与实例描述符时经 `parseChannelRuntimeField (vot)` 校验：没写 runtime 时什么都不记；值是六个已知取值之一时记为 runtime；否则记下一句拒绝理由，以 `This channel's config sets runtime` 开头并列出合法取值（`vot(e.runtime)`（`parseChannelConfigFields`））。`resolveLayeredChannelRuntime (qa)` 按实例、种类的顺序取值：实例层的拒绝理由最先生效；实例层有有效值时用它，种类层写错也不影响；实例层没有 runtime 时再看种类层的拒绝理由或有效值；两层都没有时取全局默认引擎。`buildEffectiveChannelConfig (sxe)` 经 `buildEffectiveRuntimeFields (pgt)` 用它（`pgt(o, i)`（`buildEffectiveChannelConfig`）），会话管理器与 `channel.describe` 经 `resolveSessionChannelRuntime (Oh)` 或直接调用它；结果是拒绝时，渠道会话的 turn 以 `runtime_refused` 结束并把理由回复给用户（第 7 节），`channel.describe` 以参数错误返回理由。

适配器进程读取的主要环境变量如下（feishu-gateway.js 字面量，默认值取自适配器的默认配置对象）。最后一列说明经 `duoduo channel feishu start` 启动时变量能否到达适配器，依据是 npm registry 上 `@openduo/channel-feishu` 发布清单的 envAllowlist（`npm view @openduo/channel-feishu@0.8.7 aladuo`；核对时 npm 上的最新版本就是 0.8.7，与本文对齐的 duoduo 版本相同）：

| 变量 | 取值与默认 | 作用 | 经 CLI 启动时传入 |
|---|---|---|---|
| FEISHU_APP_ID、FEISHU_APP_SECRET | 必填，缺失时进程启动失败 | 飞书应用凭据 | 是 |
| FEISHU_DM_POLICY | open、allowlist、pairing（行为与 open 相同）；未设置时默认实例为 open、具名实例为 allowlist，非法值按 allowlist | 私聊准入；allowlist 总是放行 FEISHU_BOT_OWNER | 是 |
| FEISHU_GROUP_POLICY | open、allowlist、disabled；未设置时默认实例为 open、具名实例为 allowlist，非法值按 allowlist | 群聊准入 | 是 |
| FEISHU_ALLOW_FROM、FEISHU_ALLOW_GROUPS | 逗号分隔的 open_id、chat_id 列表 | allowlist 策略的名单 | 是 |
| FEISHU_REQUIRE_MENTION | 默认 true | 群聊是否要求 @；实例描述符的 require_mention 优先 | 是 |
| FEISHU_GROUP_CONTEXT_REMINDER | 默认 true | 未 @ 的群消息作为背景附在下一条 @ 消息前 | 是 |
| FEISHU_RENDER_MODE、FEISHU_TEXT_CHUNK_LIMIT | auto（默认）、raw、card；单条文本上限默认 4000 字符 | 回复格式与分段 | 是 |
| FEISHU_BOT_OPEN_ID | 缺省经飞书 API 查询 | 机器人自己的 open_id，用于 @ 检查 | 是 |
| FEISHU_STREAMING_CARD | 默认 true | 流式回复更新同一张卡片 | 否，恒为 true |
| FEISHU_REACTION_NOTIFICATIONS | off、own（默认）、all | 用户表情回应是否转成消息 | 否，恒为 own |
| FEISHU_BOT_OWNER | open_id，缺省取 FEISHU_ALLOW_FROM 第一项 | 私聊中可自动完成配置、并在默认实例上认领主会话的所有者 | 是（0.8.7 的清单起） |
| FEISHU_GROUP_CMD_USERS | 逗号分隔的 open_id，默认为空 | 没有 bound_by 的群能否重新执行 `/setup` | 否，恒为空 |
| ALADUO_DAEMON_SOCKET、ALADUO_DAEMON_URL、ALADUO_DAEMON_TOKEN | 默认连接 `<home>/.aladuo/run/daemon.sock` | daemon 连接；URL 指向本机只读 TCP 端口时自动改用 unix socket，远程 TCP 附带 bearer token | 不从环境复制，由 CLI 按自己解析出的 daemon 地址设置 |

另有 FEISHU_DOMAIN、FEISHU_LOG_LEVEL、FEISHU_MESSAGE_CACHE_DIR（默认 `~/.cache/feishu-channel`）三个运行参数（经 CLI 启动时传入），界面语言 FEISHU_LOCALE（不在清单里，经 CLI 启动时恒为 zh-CN），以及以 FEISHU_CS_ 开头、服务于多实例绑定模式（`/bind` 命令）的一组变量，本文没有分析后者。枚举型变量写成未列出的值时回落到默认值。

这些变量由 CLI 在启动适配器时从 `~/.config/duoduo/.env` 与 CLI 进程环境取得，但只有适配器包清单 envAllowlist 列出的键会传给子进程（9.1）。`@openduo/channel-feishu` 0.8.7 的清单不含 FEISHU_GROUP_CMD_USERS、FEISHU_STREAMING_CARD、FEISHU_REACTION_NOTIFICATIONS、FEISHU_LOCALE，所以经 CLI 启动时这四个变量无论写在 `.env` 还是 shell 里都到不了适配器，适配器取默认值：群命令名单为空（没有 bound_by 的群因此永远不能再执行 `/setup`），流式卡片开启，表情转发为 own，语言为 zh-CN。只有不经 CLI、自行提供环境变量启动适配器时它们才生效；这种启动方式下适配器不读 `.env`，只记一条警告（"standalone host launch detected; ~/.config/duoduo/.env is not auto-loaded"，feishu-gateway.js 字面量）。FEISHU_BOT_OWNER 在 0.8.7 的清单里，经 CLI 启动时能到达适配器；0.8.6 的清单还不含它，那时所有者只能退回 FEISHU_ALLOW_FROM 的第一项。清单内容经 npm registry 核对，适配器读取这些变量是 feishu-gateway.js 字面量（confirmed）；CLI 只复制清单内键的过滤逻辑在无真名的 CLI 函数里，结论整体按未证实推测标注（见证据表）。

凭据只能放在适配器进程的环境变量里，不应写进 Markdown：种类文件的 `<kind>:` 块会随每次 ingress 原样返回给适配器，出厂的 `feishu.md` 注释也写明了这一点。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| `duoduo channel install` 把以 "."、"/"、"~" 开头或以 ".tgz" 结尾的参数视为本地路径 | `e.startsWith(".") \|\| e.startsWith("/") \|\| e.startsWith("~") \|\| e.endsWith(".tgz")`（`cli:isInstallTargetFilePath`） | confirmed |
| 本地路径必须带 `--from-path`；安装先解压到 `package.installing`、确认入口存在后换入；清单必须声明 type 与 bin；适配器由 CLI 以 detached 方式派生，pid 写入 `run/pid.json`，输出追加到 `run/plugin.log`；子进程环境只含基础变量、CLI 设置的 daemon 连接变量与清单 envAllowlist；`.env` 只补未设置或为空的键；stop 先 SIGTERM、1.5 秒后 SIGKILL | — | 未证实推测：已在 cli.pretty.js 中读到字面量 "Refusing to install from a local path without --from-path"、"package.installing"、"package.retired"、"Invalid plugin package: aladuo.channel.type/bin is required"、"ALADUO_CHANNEL_LAUNCHER"、"pid.json"、"plugin.log"，但 CLI 管理渠道适配器的函数没有真名，构建检查无法核对 |
| 适配器崩溃后没有自动重启；升级先装新版本，只重启升级前在运行的适配器 | `if (l.wasRunning) try {`（`cli:runUpgradeChannelPhase`）；`if (!l.wasRunning) e.log(`（`cli:runUpgradeChannelPhase`）；`runningInstances: (l.instances ?? []).filter(y => y.running).map(y => y.name)`（`cli:runUpgradeChannelPhase`） | confirmed（否定性证据：cli bundle 中调用插件 start 的只有 `channel <type> start` 子命令与升级流程的回调，start 派生后调用 unref、不挂退出监听；daemon bundle 中 "pid.json" 与 "plugins" 字面量零命中） |
| 适配器不在线时输出留在 outbox，重新订阅时回放 | `r.getSubscribers(h.session_key).length === 0`（`createOutboxDeliveryManager`）；`"[daemon] replayed outbox backlog"`（`createDaemon`） | confirmed |
| daemon 侧协议方法：describe、spawn、ingress、command、file.upload、file.download、pull、ack；带 source_kind 的握手返回该种类的 new_session_workspace | `O.method === "channel.describe"`（`createDaemon`）；`channel_defaults: D`（`createDaemon`）；`describeChannelInstance (PRt)`；`upsertChannelSpawnDescriptor (GRt)`；`ingestChannelMessage (Jpe)`；`ingestChannelCommand (Bv)` | confirmed |
| 飞书适配器调用 `system.runtime.info` 与七个 `channel.*` 方法；`channel.command` 只在客户端里实现、没有调用点；`ChannelRpcMethods` 另列的 session.* 与 job.* 方法它不使用 | "system.runtime.info"、"channel.pull"、"channel.ack"、"channel.command"（feishu-gateway.js 字面量） | confirmed（feishu-gateway.js 中 `.ingress(` 只有一个调用点，没有 `.command(` 调用；session.* 与 job.* 方法名零命中；协议类型见 `@openduo/protocol` 源码 `channel.ts`） |
| 经 WebSocket 的 ingress 与 command 必须带业务 source_kind 与 channel_id；HTTP 上缺省记为 rpc | `if (!n?.wsSubscriberId) return;`（`assertWsChannelIdentityParams`）；`must be a business channel kind, not transport kind`（`assertWsChannelIdentityParams`）；`over WebSocket requires params.channel_id`（`assertWsChannelIdentityParams`）；`$Ce("channel.ingress", T, ne)`（`createDaemon`）；`$Ce("channel.command", T, ne)`（`createDaemon`）；`I = T.source_kind ?? (ne?.wsSubscriberId ? "ws" : "rpc")`（`createDaemon`） | confirmed（校验只在带 wsSubscriberId 时进行，缺 source_kind 即抛错，所以 `createDaemon` 里缺省取 "ws" 的分支执行不到） |
| ingress 对业务渠道返回合并后的 `<kind>:` 块，daemon 不解读 | `KS(I) ? D.effectiveConfig?.kind_config : void 0`（`createDaemon`）；`...o?.kind_config`（`buildEffectiveChannelConfig`） | confirmed（`@openduo/protocol` 源码注释写明该块对 daemon 不透明；daemon bundle 中 "process_card" 零命中） |
| 带 cwd_abs 的 ingress 记弃用警告，目录存在时以它为会话工作目录，不存在时拒绝 | `cwdAbs: T.cwd_abs`（`createDaemon`）；`cwd_abs is deprecated; prefer descriptor-driven new_session_workspace`（`resolveIngressWorkspace`）；`Use an existing absolute directory path and retry.`（`resolveIngressWorkspace`） | confirmed |
| 一条 WebSocket 连接同时只承载一个会话订阅 | `I && M.unsubscribe(T)`（`createDaemon`）；`"[daemon] ws pull stream opened"`（`createDaemon`） | confirmed |
| WebSocket 上的 pull 记录能力声明 | `if (ne?.wsSubscriberId) return await IRt({`（`createDaemon`）；`declared_by: r`（`recordChannelCapabilityDeclaration`） | confirmed |
| describe 返回 require_mention 与可用引擎，pi 恒在列，agy 可用时在列 | `require_mention: g.require_mention`（`describeChannelInstance`）；`l() && c.push("agy"), c.push("pi")`（`describeChannelInstance`） | confirmed |
| spawn 首次必须给出 runtime 与绝对路径 cwd_abs | `"runtime is required on first-time channel.spawn (no prior descriptor to inherit from)."`（`upsertChannelSpawnDescriptor`）；`"cwd_abs is required on first-time channel.spawn (no prior descriptor to inherit from)."`（`upsertChannelSpawnDescriptor`） | confirmed |
| `runtime` 是保留的种类名 | `r.toLowerCase() === qr`（`upsertChannelSpawnDescriptor`） | confirmed（出厂 `runtime.md` 正文同样写明） |
| ingress 与 command 在写入事件之前绑定来源渠道，先校验 channel_id | `await ECe(g, T.session_key, T.channel_id)`（`createDaemon`）；`source_channel_id: n`（`bindSessionSourceChannel`） | confirmed |
| describe 在 runtime 被拒绝时以参数错误返回理由，否则报告解析出的 runtime | `if (!y.ok) throw new ft(y.reason);`（`describeChannelInstance`）；`runtime: y.runtime ?? co()`（`describeChannelInstance`） | confirmed |
| spawn 的 session_key：只接受渠道会话、不改绑到别的渠道、不接受显示名 `main`，描述符写成后建会话描述与状态；runtime 限六个取值，已存的拒绝值要求重给 | `channel.spawn creates channel sessions only.`（`upsertChannelSpawnDescriptor`）；`channel.spawn does not move a session to another channel.`（`upsertChannelSpawnDescriptor`）；`is reserved for the main session and cannot be set by channel.spawn`（`upsertChannelSpawnDescriptor`）；`source_channel_id: i,`（`upsertChannelSpawnDescriptor`）；`Failed to create session ${o}: ${h}`（`upsertChannelSpawnDescriptor`）；`if (!CCe.includes(a)) return {`（`upsertChannelSpawnDescriptor`）；`Send a runtime to replace it.`（`upsertChannelSpawnDescriptor`）；`ih = ["claude", "codex", "grok", "agy", "pi", "void"]`（`initChannelProtocolModule`） | confirmed（spawn 用来校验的数组在模块顶层经 `initRuntimeValidationModule (qu)` 赋值的变量指向这个六值数组，静态阅读） |
| WebSocket 订阅带 `advance: "ack"` 时推送与回放都不推进游标 | `L = he.advance === "ack"`（`createDaemon`）；`Ae && !L && ke.method === "session.output"`（`createDaemon`）；`lt = he?.advance === "ack"`（`createDaemon`）；`lt \|\| await Y6(g, Ke, X, fe); let ze = await Wa(g, fe.channel_kind, fe.id)`（`createDaemon`） | confirmed |
| 渠道 runtime 的校验与分层取值：写错的值记为拒绝理由；实例层优先，拒绝不回落 | `vot(e.runtime)`（`parseChannelConfigFields`）；`This channel's config`（`parseChannelRuntimeField`）；`source: "inherited"`（`resolveLayeredChannelRuntime`）；`pgt(o, i)`（`buildEffectiveChannelConfig`）；`runtimeRefusal: n.reason`（`buildEffectiveRuntimeFields`） | confirmed |
| void 会话：按来源渠道解析 runtime；挂接时跳过；排队后才变成 void 的消息以拒绝说明结束 | `return r.ok && r.runtime === "void"`（`isVoidRuntimeSession`）；`await Gu(e, o) \|\| t.attachChannel(o, s)`（`createVoidAwareAttachmentCallbacks`）；`z.setAttachmentCallbacks(Mpe(d, Z, ee => {`（`main`）；`A message queued before it became void was not run.`（`createSessionManager`）；`Ju = "This session never runs a model (runtime void)."`（`initVoidRuntimeModule`） | confirmed |
| 飞书适配器启动时握手并取得默认工作目录；每会话一条 WebSocket，pull 声明四类 return_mask 与能力，先 ack 再渲染，会话调用走这条连接；握手、describe 与 spawn 走 HTTP `/rpc`，默认 unix socket、远程 URL 时 TCP 加 bearer token；按 2/5/10/30/60 秒重连 | "daemon handshake: resolved workspace"、"feishu-gw"、"accept_stream_end_reasons"、"ws://localhost/ws"、"WebSocket is not open for session"、"ws disconnected; scheduling reconnect"、"watched-sessions.json"、"daemon rpc response aborted"、"Bearer "（feishu-gateway.js 字面量） | confirmed |
| 飞书会话键与渠道实例 id 的派生 | "lark:"、"feishu-"、"sha256"（feishu-gateway.js 字面量） | confirmed |
| 私聊与群聊准入策略；pairing 与 open 结果相同 | "User not in DM allowlist"、"Group messaging disabled"、"Neither group nor user in allowlist"（feishu-gateway.js 字面量） | confirmed |
| require_mention 优先取描述符（缓存 60 秒），否则取环境变量；取不到机器人 open_id 时不做 @ 检查；未 @ 的非命令消息记为群上下文，附件当即上传到 daemon | "channel.describe failed; falling back to env requireMention"、"failed to resolve bot open_id; mention enforcement disabled"、"bot open_id unavailable; skipping mention enforcement"、"group message without bot mention, skipping"、"<feishu-channel-additional-context"、"download+upload failed"（feishu-gateway.js 字面量） | confirmed |
| 送入 daemon 的正文：@ 替换为显示名，回复消息加父消息前缀，群聊加发送者前缀，群聊命令只送去掉机器人 @ 的命令文本 | "[回复: "、"[回复消息] "、"includeSenderPrefix"、"reply message detected"（feishu-gateway.js 字面量） | confirmed |
| `/setup` 的群内重复执行权限；只在首次绑定时写 bound_by；未配置实例发设置卡片并丢弃消息，所有者私聊用握手得到的默认目录自动 spawn，所有者为空时不写 bound_by | "/setup can only be run by the user who originally bound this group."、"You are not on the FEISHU_GROUP_CMD_USERS allowlist; /setup is not available to you."、"pre-spawn describeChannel failed; aborting to protect bound_by"、"message intercepted by setup gate (channel unconfigured)"、"failed to deliver setup card"、"owner DM auto-spawn succeeded"、"zeroConfig"（feishu-gateway.js 字面量） | confirmed |
| 进度卡三种取值，无法识别按 off | "unusable feishu.process_card value; the turn runs with the card off"、"任务已完成"（feishu-gateway.js 字面量） | confirmed |
| 进度表情四个阶段、不足 300 毫秒的切换被跳过；进度卡开启时执行事件交给卡片、表情停在"收到"；用户表情转为合成消息 | "Get"、"THINKING"、"OnIt"、"Typing"、"skipping typing indicator emoji"、"peekProcessCardMode"、"[reacted with"（feishu-gateway.js 字面量） | confirmed（v0.8.5 的 feishu-gateway.js 不再有卡片出现时切到 THINKING 的函数，也不再有 "processCard.thinking" 文案「思考中...」；与 v0.8.4 的包逐字比对） |
| post 消息顶层 `files` 附件区的普通文件随正文送入，文件夹跳过（v0.8.5） | `Array.isArray(n.files)`、`s.is_folder===!0`（feishu-gateway.js 片段） | confirmed（v0.8.4 的 feishu-gateway.js 没有读取这个附件区的代码） |
| 出站附件按类型发送：ogg 或 opus 为原生语音，mp4 或 video 为 media | "opus"、"audio"、"media"、"[语音]"（feishu-gateway.js 字面量） | confirmed |
| 适配器默认经 unix socket 连接 daemon，只读端口 URL 自动改用 socket；不经 CLI 启动时不读 `.env` | "daemon URL targets the local read-only TCP port; using the unix socket instead"、"standalone host launch detected; ~/.config/duoduo/.env is not auto-loaded"（feishu-gateway.js 字面量） | confirmed |
| 适配器读取 FEISHU_GROUP_CMD_USERS、FEISHU_STREAMING_CARD、FEISHU_REACTION_NOTIFICATIONS、FEISHU_LOCALE，但 0.8.7 与 0.8.8 的清单都不含它们，经 CLI 启动时取默认值；FEISHU_BOT_OWNER 自 0.8.7 的清单起在列 | "FEISHU_BOT_OWNER"、"FEISHU_GROUP_CMD_USERS"、"FEISHU_STREAMING_CARD"、"FEISHU_REACTION_NOTIFICATIONS"、"FEISHU_LOCALE"（feishu-gateway.js 字面量） | 未证实推测：适配器读取这五个变量已由字面量确认；清单内容经 `npm view @openduo/channel-feishu@0.8.7 aladuo` 核对；CLI 只复制清单内键的逻辑已在 cli.pretty.js 中读到，但所在函数没有真名，构建检查无法核对 |
| 全局层只承载模型选择类键，行为键在种类与实例两层取值，claude.tools 取并集 | `models: r?.runtimeModels`（`buildEffectiveChannelConfig`）；`profiles: r?.claudeModelProfiles`（`buildEffectiveChannelConfig`）；`prompt_mode: o?.prompt_mode ?? i?.prompt_mode ?? "append"`（`buildEffectiveChannelConfig`）；`claudeTools: Qke(i?.claudeTools, o?.claudeTools)`（`buildEffectiveChannelConfig`） | confirmed |
| 种类文件在内核 `config/` 下，实例描述符在 `var/channels/` 下 | `a = Lt.join(i, "config")`（`resolveRuntimePaths`）；`y = Lt.join(u, "channels")`（`resolveRuntimePaths`） | confirmed |
| require_mention 由描述符解析，不进入有效配置 | `typeof e.require_mention == "boolean" ? e.require_mention : void 0`（`parseChannelConfigFields`） | confirmed（`buildEffectiveChannelConfig (sxe)` 的返回对象中没有该键） |

## 10 job 调度

job 由一个独立于心跳的 60 秒扫描器调度，调度规则在创建时校验；扫描器先写认领时间再派生 job 会话，一次运行在该会话的 actor 退出时按六种结束状态之一结算：失败写 job.fail 事件并唤醒 owner，成功写 job.complete 事件、只进 owner 邮箱，作为回执随 owner 的下一轮送达；owner 收不了时，结果改投主会话（v0.8.7 起，8.6）；once 与 @in 结算后自动归档。归档、打断和由运维发起的改期是 CLI `duoduo job` 的三个动词，分别经 `job.archive`、`job.interrupt`、`job.reschedule` 三个 RPC 方法执行；ManageJob 工具没有这三个动作，job 要让自己再运行一次只能调用 RemindDuoduo。

### 10.1 定义与创建校验

一个 job 由两个文件组成：`<runtimeDir>/var/jobs/active/<id>.md` 是创建时写定的定义（frontmatter 加任务书正文），同名的 `<id>.state.json` 是运行时维护的调度状态；创建时校验 id、调度规则和工作目录，任何一项不合格都拒绝创建，不会留下一个要到运行时才出错的 job。

定义文件由 `renderJobFileMarkdown (Upt)` 按固定顺序写出：type（恒为 "job"）、cron（调度规则）、created_at、owner_session、cwd_rel、runtime、model、effort、acceptance，stateless 只在为 true 时写，prompt_mode 只在为 override 时写，最后是 allowedTools、disallowedTools、additionalDirectories 三个列表和 `claude: { tools }`；没有值的字段不写，所以经 `job.create` 创建的文件只有 type、cron、created_at、owner_session、runtime 五个字段（在v0.8.4 的还原 daemon 上实测，场景 07-job-socket）。正文是任务书，每次运行都作为系统提示的 Job Mission 层注入（2.1）；SDK 配置类字段如何叠加进会话配置见 3.5。状态文件初始只有 last_run_at 为 null、last_result 为 "unknown"、run_count 为 0，之后由扫描器和结算写入 last_scheduled_at（认领时间）、last_run_started_at（引擎接受第一轮的时间）、last_run_at、last_result、last_error、run_count，以及改期设定的额外触发时间 run_at。RemindDuoduo 的提醒记录也放在这个目录，frontmatter 的 type 为 "wake"，列 job 时被跳过（4.4）。某个 job 文件解析失败时只有它不被调度，其余 job 照常加载（`the other jobs still load`（`initJobManagerModule`））。

job 的 runtime 在 ManageJob 创建时和每次运行时校验，用的都是 `validateRunnableRuntimeValue (pf)`，校验不过时拒绝，不改用默认引擎（confirmed）。这个函数接受缺省值和 `claude`、`codex`、`grok`、`agy`、`pi` 五个引擎名（`agy` 为 v0.9.0 新增），拒绝两类值：duoduo 不认识的值，理由以 `This job sets runtime` 或 `Job "<id>" sets runtime` 开头并列出合法取值；以及 `void`，它不运行模型，不能用在 job 上。ManageJob 创建时，runtime 被拒绝就直接报错，不写任何文件。JSON-RPC `job.create` 没有 runtime 参数：多传的 `runtime` 字段被忽略，文件里写的总是 `resolveDefaultRuntime (co)` 的结果（`runtime: co()`（`createDaemon`）），所以这条路径上不会出现创建时的 runtime 拒绝；实测中带 `runtime: "void"` 的请求成功，文件里写的是 `claude`（场景 07-job-socket）。

运行时的校验在会话管理器里：它每次启动 job actor 都重新读 job 文件并校验，被拒绝时把理由交给 drain，drain 以 `runtime_refused` 结束这次运行并抛出错误。引擎没有开始，所以这次运行按 10.3 的 NEVER_STARTED_FAILURE 结算。因此 job 文件里的 runtime 被手工改成错误的值后，job 每次到期都失败并通知 owner，直到文件被改正。在v0.8.4 的还原 daemon 上实测（场景 07-job-socket），runtime 改成 `void` 与未知值 `codx` 的两个 job 照常被扫描器认领并派生，drain 追加 `stage: "runtime_refused"` 的 `agent.error` 与 `job.fail`，状态文件记 `last_result: failure`、`run_count` 仍为 0，job 留在 `active/`；调用经过 `validateRunnableRuntimeValue (pf)`、`drainSessionMailbox (TTe)`、`handleDrainError (ZA)` 与 `createJobSessionFinalizer (EPe)`，没有调用任何引擎函数（confirmed）。

调度规则有五种写法，全部按 UTC 计算，到期判断由 `isJobScheduleDue (Owe)` 完成：

| 调度规则 | 首次到期 | 此后 | 结算后自动归档 |
|---|---|---|---|
| `once` | 创建后的第一次扫描 | 不再到期，除非改期 | 是 |
| `@in <时长>` | 创建时间加时长之后的第一次扫描 | 不再到期，除非改期 | 是 |
| `keepalive` | 创建后的第一次扫描 | 休眠，只由通知或改期唤醒（10.3） | 否，需显式归档 |
| `@every <时长>` | 创建后的第一次扫描 | 上一次认领时间加时长 | 否 |
| 标准 cron 表达式 | 创建时间之后的第一个日历边界 | 上一次认领时间之后的下一个边界 | 否 |

下文的"一次性调度"指 once、@in、keepalive 三种：扫描器的重试规则（10.2）和投递负载里的调度类型 one-shot 都按这三种判断（confirmed，`isOneShotJobSchedule (c6)`）；结算后自动归档只适用于 once 与 @in（confirmed，见证据表）。无论哪种规则，状态文件里的 run_at 一旦到达，job 就到期一次，这是改期的实现方式（10.4）；对还没被认领过的 `once` 与 `@in`，一个尚未到达的 run_at 同时推迟它的首次运行（confirmed，`(e === "once" || e.startsWith("@in ")) && t === null ? {`（`computeJobNextDue`））。

v0.8.9 把到期判断改写成两步：`computeScheduleNextDue (Opt)` 按调度规则算出下一次到期，结果是"现在"、"永不"或一个时刻三者之一；`computeJobNextDue (Cwe)` 再并入 run_at（还没被认领过的 once 与 @in 取 run_at，其余取两者中较早的时刻）；`isJobScheduleDue (Owe)` 只比较当前时间与这个结果（confirmed，`return o.kind === "never" ? !1 : o.kind === "now" ? !0 : n.getTime() >= o.ms`（`isJobScheduleDue`）；`ms: Math.min(s, o.ms)`（`computeJobNextDue`））。本文逐条对照了新旧两版的分支（五种规则、run_at、上一次认领时间无法解析的情形），到期结果与 v0.8.8 相同（静态阅读，未在运行的 daemon 上实测）。改写的目的是让 `job.list` 能给出下一次运行时间（10.4）。

创建校验在 job 管理器的 createJob 里完成，所有创建途径都经过它。id 必须非空，且不能含路径分隔符或控制字符，因为它原样用作文件名；同一 id 已有活跃 job 时拒绝创建，已归档的 id 可以再次使用。调度规则必须非空并通过 `validateJobScheduleExpression (Pwe)`：`once` 与 `keepalive` 直接接受；`@in` 与 `@every` 后面的时长由 `parseScheduleDurationMs (ES)` 解析，支持 s、m、h、d、w 五种单位的复合写法（如 `1d6h4m`），有多余字符即判为格式错误，再由 `assertScheduleDurationRepresentable (l6)` 拒绝超出可表示时间范围的值；其余一律按 UTC 的 cron 表达式解析，解析失败即拒绝。v0.9.0 起创建阶段的错误文字都写明什么都没有创建或改动，并给出改法：cron 解析失败时列出全部可接受的写法（`Nothing was created. Accepted forms:`（`initJobManagerModule`））；同一 id 已有活跃 job 时说明 create 从不更新已有 job，要改任务书就直接编辑那个文件、下一次运行生效，要替换就先 `duoduo job archive` 再创建（`Nothing was changed: create never updates a job.`（`initJobManagerModule`））；时长格式错误时说明时长由"数字加单位"段组成（`parseScheduleDurationMs (ES)`）（confirmed）。标准 cron 表达式经 ManageJob 创建时，回执另附 UTC 提醒和下一次运行时间（4.2）。

指定 cwd_rel 时，它必须是工作区根目录下已存在、且含 `CLAUDE.md` 的目录（`prepareJobExecutionWorkspace (Fwe)` 在创建时检查）；省略时 job 在运行时管理的私有工作目录中运行，该目录跨运行保留。v0.9.0 起三种拒绝文字都写明什么都没有创建：路径跳出工作区时说明 cwd_rel 必须指向工作区内的目录；目录不存在时给出它被解析成的绝对路径，并提醒以工作区自身目录名开头的写法会把这一级重复一次；缺 `CLAUDE.md` 时说明 cwd_rel 必须是项目目录、`CLAUDE.md` 是每次运行读取的项目上下文；三者都建议省略 cwd_rel 改用私有工作目录（confirmed）。cwd_rel 由 `resolveJobCwdRel (Dwe)` 解析：先经 `normalizeJobCwdRelText (Dpt)` 统一斜杠、去掉开头的 `./` 和首尾的 `/`，再按工作区根目录解析，解析后不在根目录内的值判为无效。因为开头的 `/` 先被去掉，POSIX 绝对路径（如 `/srv/x`）不判为无效，而是按根目录下的 `srv/x` 解析；其后的绝对路径检查只拦住去掉开头斜杠后仍是绝对路径的写法。所以实际判为无效的是借 `..` 跳出根目录的值（如 `../x`、`a/../../x`）。是否在根目录内由 `isPathWithinDir (Awe)` 按相对路径判断：只有相对路径恰好是 `..`、以 `..` 加路径分隔符开头或是绝对路径时才算在外面，所以名字以两个点开头的目录（如 `..x`）算在里面；v0.8.4 及以前凡是以 `..` 开头的相对路径都算在外面。每次读取 job 定义时，`resolveJobExecutionWorkspace (Lwe)` 重新解析 cwd_rel。v0.8.5 起无效值抛出 `Job <id> has invalid cwd_rel path`；v0.8.4 及以前它不报错，静默改在私有工作目录中运行，读不到项目的 `CLAUDE.md`。创建时已经检查过，所以无效值只可能来自手工编辑的 job 文件。这个错误让 job 管理器列出 job 时跳过它：扫描器每次扫描都记一条 `Skipping unreadable job file` 日志并且不调度它，其他 job 照常调度；ManageJob 的 read 动作对它返回 job 文件无效及原因（confirmed，静态阅读）。上游 CHANGELOG 把这写成每次运行以 `invalid cwd_rel path` 失败，并说绝对路径同样如此；按代码，跳出根目录的 job 不会开始运行，而是不再被调度，绝对路径则被改读为根目录下的相对路径，目录不存在时由 `assertJobWorkspaceUsable (jwe)` 在 job 会话启动时报 `no longer exists`，这一点 v0.8.4 已经如此（以上把这几个函数抽出来对 `/etc/x`、`../x`、`..x`、`a/../../x` 执行核对过，未在运行的 daemon 上实测）。同 id 旧 job 残留的状态文件会被隔离，新 job 从全新状态开始。最后 createJob 为 job 会话写好会话描述（kind 为 job，记录 owner_session）。它不检查 owner_session 指向的会话是否存在。经 `job.create` 提交时，这些校验失败都以 `-32603 Internal error` 返回，理由放在 `data` 字段，不是参数错误 `-32602`（在v0.8.4 的还原 daemon 上实测，场景 07-job-socket：非法调度 `every tuesday`、重复 id 与含 `/` 的 id 三种拒绝）。

创建有两个入口，行为不同。ManageJob 工具的 create 动作（把调用者会话记为 owner，要求 model 与 acceptance，并限制哪些会话能创建，见 4.2）在写完文件后发出总线事件 job.created，扫描器随即扫描一次，已到期的 job 立刻启动。JSON-RPC 方法 `job.create` 只接受 id、cron、instruction、owner_session 与 cwd_rel（`isJobCreateParams (WU)`），runtime 填宿主默认引擎，不检查 model 与 acceptance，只追加一条来源为 job 的 job.spawn 审计事件而不派生会话，也不发 job.created，所以要等下一次定时扫描才被调度；CLI 没有创建 job 的动词。`/loop` 不直接创建 job，而是把用户的一句话展开成要求模型调用 ManageJob 的提示（6.2）。

`job.create` 的访问控制只有监听器一层。它不在只读 TCP 端口的放行集合里，但在 unix socket 上 daemon 不核对、也不在日志里记录调用者：info 级日志只有 `[JobManager] Created job <id>` 与调度规则，同一操作系统用户的任何进程都能经 socket 创建 job（confirmed，在v0.8.4 的还原 daemon 上实测，场景 07-job-socket）。

job 会话的会话键由 job id、调度规则和 cwd_rel 三项派生（`cwdRel: n.cwd_rel`（`initJobManagerModule`）），形如 `job:<id 的可读形式>.<哈希>`（包内 `bootstrap/var/jobs/DUODUO.md` 原文）；派生函数本身没有真名。由此可知，手工修改 job 文件里的 cron 或 cwd_rel 会让下一次运行落到一个新的会话键上，之前的会话历史不会带过去；只改 owner_session 不影响会话键。

front matter 只按 YAML 解析（confirmed）。daemon 解析 job 定义、分区提示词、渠道配置与描述符等文件的 front matter 时，每个调用点都把同一份 gray-matter 选项传进去；v0.8.10 在这份选项里把 `javascript` 与 `js` 两个引擎换成一个直接抛出 "only YAML front matter is supported" 的函数（选项由 `initChannelConfigFrontmatterModule (gr)` 赋值：`engines: {`（`initChannelConfigFrontmatterModule`）；抛错函数没有真名，静态阅读），所以文件开头的 `---js` 或 `---javascript` 块不再被执行，这个文件按 YAML 写错时的方式解析失败。bundle 里传这份选项的 gray-matter 调用点有 13 处（静态阅读计数）；vendored gray-matter 内部的 `eval()` 仍在 bundle 里，只是不再能从这些调用点到达。

### 10.2 60 秒扫描器

job 由 `createJobScheduler (cRt)` 创建的扫描器调度，它与心跳（第 11 节）是两个互不相干的定时器：间隔固定为 60 秒（`lRt = 6e4`（`initJobSchedulerModule`）），main 构造它时不传间隔参数，也没有环境变量可改；daemon 启动时先扫一次，ManageJob 创建 job 时再立即扫一次，上一次扫描还没结束时新的一次直接跳过。在v0.8.4 的还原 daemon 上实测（场景 07-job-socket），启动日志为 `[job-scheduler] started { intervalMs: 60000 }`，`scanAndSpawnDueJobs (AZ)` 与 `fireDueWakeRecords (uRt)` 在启动后约 0.1 秒运行第一次，60 秒后运行第二次（confirmed）。

每次扫描由 `scanAndSpawnDueJobs (AZ)` 对每个活跃 job 依次执行：

1. **判断是否到期**，规则见 10.1 的表。
2. **失败退避。** 上一次结果为 failure、且认领时间距今不足 5 分钟的 job 跳过（`backoffMs: 3e5`（`scanAndSpawnDueJobs`））。
3. **避免并发与冲突。** job 会话正在归档时跳过；该会话已有未结束的 actor（上一次运行还在进行）时跳过，同一个 job 不会并发运行两次。
4. **认领。** 把当前时间写进状态文件的 last_scheduled_at；写入失败则跳过，留给下一次扫描。
5. **派生。** 向事件日志追加一条 job.spawn 事件，来源 kind 为 "cadence"、name 为 "job-scanner"，payload 带 run_number、triggered_at 与 previous_run_at，供 2.3 的 job-tick 瞬时块使用；在 job 会话邮箱追加指向它的指针行，然后调用会话管理器的 spawnJobSession。spawnJobSession 再追加一条来源 kind 为 "job"、payload 只有 job_id 的 job.spawn（`type: "job.spawn"`（`createSessionManager`）），所以每次派生在事件日志里有两条 job.spawn，只有扫描器写的那一条带指针（confirmed，在v0.8.4 的还原 daemon 上实测，场景 07-job-socket）。job 会话占用 job 并发池（8.3）。

对一次性调度（once、@in、keepalive），扫描器还有一条重试规则：认领之后引擎没有真正开始（状态文件没有 last_run_started_at，或它早于认领时间），且结果为 unknown 或 failure 时，扫描器把这个 job 当作从未调度过，下一次扫描再次判为到期；结果为 failure 的仍受 5 分钟退避约束。10.3 表中没有真正开始就结束的三种状态靠这条规则得到重试。周期调度没有这条规则，下一次到期按上一次认领时间计算。

每次扫描在检查 job 之前，先由 `fireDueWakeRecords (uRt)` 处理到期的提醒记录：把记录里的上下文作为 self-wake 事件投递给它的 owner 会话，然后归档这条记录，投递返回失败时同样归档，投递过程抛出异常时记录留到下一次扫描（`return await this.archiveJobHoldingLock(t), a.success ? {`（`initJobManagerModule`），细节见 4.4）。

job 会话的 actor 在一次 drain 没有处理任何条目时立即退出，不像渠道会话那样进入空闲等待（8.4）。因此一次"运行"就是一个 actor 从派生到邮箱清空的全过程，运行期间到达的通知在同一次运行内处理。引擎接受第一轮时，actor 把 last_run_started_at 写进状态文件，轮次被拒绝时再撤回；10.3 用这个时间区分运行"开始过"还是"没开始"。

### 10.3 结束状态与结果投递

job 会话的 actor 退出时，`createJobSessionFinalizer (EPe)` 按是否出错、是否被中止、引擎是否开始过、处理了几条条目，把这次运行归入六种结束状态之一；每种状态决定写入什么状态、追加哪个事件、是否通知 owner，以及 once 或 @in job 是否归档。

| 结束状态 | 判定 | 状态文件 | 事件与投递 | once 与 @in |
|---|---|---|---|---|
| STARTED_SUCCESS | 无错误、未中止，引擎开始过或处理过条目 | last_result 为 success，run_count 加一，写 last_run_at，消费 run_at | 追加 job.complete；投递给 owner 但不唤醒；本次运行成功调用过 Notify 时不投递 | 未改期则归档 |
| STARTED_FAILURE | 出错，引擎开始过 | failure 与 last_error，消费 run_at | 追加 job.fail；投递并唤醒 owner | 未改期则归档 |
| NEVER_STARTED_FAILURE | 出错，引擎没开始（例如引擎不可用，3.3；或 job 的 runtime 被拒绝，10.1） | failure 与 last_error，保留 run_at | 追加 job.fail；投递并唤醒 owner | 保留，5 分钟后重试 |
| CANCELLED_POST_ACK | 被中止，引擎开始过 | failure，last_error 为 "cancelled"，消费 run_at | 只有这次中止导致 once 或 @in job 被归档时，才追加 job.fail 并通知 owner | 未改期则归档 |
| CANCELLED_PRE_ACK | 被中止，引擎没开始 | 不写 | 不投递 | 保留，下一次扫描重试 |
| ZERO_FED | 无错误、未中止，引擎没开始且没处理任何条目 | failure，last_error 为 "zero-fed run — no items merged"，保留 run_at | 不投递 | 保留，5 分钟后重试 |

中止的来源包括 `duoduo job interrupt`（10.4）和 daemon 重启；包内文档把"已经开始、被 daemon 重启中止、job 本身仍保留"列为最常见的不投递情形，因为扫描器会再次运行它，通知 owner 只会多出一条无需处理的消息（`bootstrap/var/jobs/DUODUO.md` 原文；ManageJob 创建成功时回执里的投递说明也写明被重启切断、之后还会再运行的一次不通知 owner）。

结果先投递给 owner，owner 收不了时改投主会话（8.6），没有别的配置项。owner 取自 job 文件的 owner_session，而且用的是这次运行开始时的快照，所以运行期间修改 job 文件不会改变这次运行的收件人。owner 是可投递的会话、没有归档也不在归档中、并且没有被 Notify 的未读检查拒绝（`evaluateNotifyConsumerRefusal (al)`）时，结果投给 owner。未读检查与 Notify 用的是同一个函数（4.3）：它只拒绝渠道会话，而且此刻有连接订阅这个会话输出时一律不拒绝（v0.8.7 起），所以插件在线的渠道会话总能收到结果；否则如果此刻恰好有一个主会话、它也没有被未读检查拒绝，结果改投主会话，负载带上 `stand_in_for_owner: b ?? null`（`createJobSessionFinalizer`），记下原来的 owner（没有 owner 时为 null）；主会话也不可用时，owner 只要是未归档的可投递会话，仍照常投给它；三者都不成立时不投递，只写日志 `"[session-manager] job outcome undeliverable: no live owner and no usable main"`（`createJobSessionFinalizer`）（confirmed）。投递经 `deliverRouteEventToSession (ks)` 完成：追加一条 route.deliver 事件并在 owner 邮箱写入指针；job.fail 随后发出唤醒，抢占模式为 never，不打断 owner 正在进行的轮次；job.complete 带 enqueueWithoutWake 标记，只进邮箱不唤醒（`enqueueWithoutWake: y === "job.complete"`（`createJobSessionFinalizer`））。成功投递的负载带结果摘要（前 200 个字符）、结果正文（前 2000 个字符）和调度类型（one-shot 或 periodic）。job 在本次运行中成功调用过 Notify 时，系统不再投递 job.complete，因为已经有人收到了结果；Notify 被拒绝的运行照常投递。

成功回执不会自己驱动 owner 的一轮。owner 下一次因为别的原因 drain 时，`batchDrainItems (eK)` 挑选驱动这一轮的条目，跳过所有 job.complete 投递；`collectJobCompletionReceipts (axt)` 再从全部待处理条目里把它们收集起来，按 job_id 分组渲染：同一个 job 只有一条回执时给出结果正文，有多条时合并为一条摘要，说明成功了几次，并给出在事件日志里检索各次结果的 grep 命令。渲染出的文本作为 job-receipts 瞬时块放进这一轮的用户消息（2.3），这些条目随这一轮一起标记完成。给渠道会话的回执写明它是信息、不是指令、不要求回复，并说明它随 owner 因其他原因进行的这一轮一起送达，并没有唤醒 owner；给后台会话的回执则要求不产生用户可见输出。主会话代收的回执换一种写法：说明这个 job 属于哪个会话、是作为主会话收到的（`(it reached you as the main session)`（`describeStandInJobOwner`）），并要求先处理这一轮本来的事，再简短告诉用户（`"Its owner session could not take it, so the owner hears of it only from you: answer whatever this turn is for first, then tell them briefly."`（`renderJobCompleteReceiptGuidance`））（confirmed）。插话路径同样经 `batchDrainItems (eK)` 挑选条目，所以回执不会作为插话进入正在进行的轮次，而是留在邮箱里等下一次 drain。

失败通知是普通的邮箱条目，会驱动 owner 的一轮，提示词按 owner 的会话类型和 job 的调度类型给出不同的处置要求：渠道会话收到一次性调度的 job 失败时，先被要求检查工作目录里是否已有部分成果，再决定怎样告诉用户；收到周期 job 失败时，被告知暂时性失败可以调用 Skip、不向用户回复，以及怎样用 `duoduo job archive` 停掉它。owner 不是渠道或未知类型的会话时（例如 keepalive job 派出的子 job 失败），提示词要求它决定是创建替代 job 重试、把错误并入自己的结果，还是不带目标调用 Notify 请求人工判断。主会话代收的失败通知（负载带 `stand_in_for_owner`）开头改为说明这个 job 属于哪个会话、是作为主会话收到的，`<job-status>` 标签另带 `for_owner` 属性；周期 job 的代收失败通知还要求：已经告诉过 owner 而情况没有变化时，重复的失败不必再发消息，停掉 job 时在同一轮告诉 owner（confirmed，`m = Lkt(c, l, s, f)`（`renderMailboxEventPrompt`）；生成这些文字的函数没有真名，文字已在 pretty bundle 中读到）。

认领时间同时起游标的作用：结算写状态时带上本次运行认领时记下的 last_scheduled_at，如果状态文件里的值已经变了（扫描器又认领了新的一次），这次结算什么都不写。job 在运行中被归档时，定义文件已不在 active 目录，结算冻结状态、不再自动归档，但结果仍照常投递给 owner。run_at 只在它不晚于认领时间时才被消费，所以运行期间用 RemindDuoduo 或 `duoduo job reschedule` 设下的新触发时间会保留下来；once 或 @in job 结算时如果 run_at 仍在，就跳过自动归档，等待那次触发。

keepalive job 首次运行之后不会再被扫描器判为到期，也不会自动归档；它的会话，包括引擎侧的会话历史，保留下来（ManageJob 拒绝创建 stateless 的 keepalive），之后由三种方式唤醒：其他会话调用 Notify 发来的通知，外部命令 `duoduo session notify`（`deliverExternalSessionNotify (WN)` 投递一条 `route.deliver` 事件，抢占模式为 never；命令在某个会话的 shell 里执行时以那个会话为发送者，来源事件类型为 `notify`，在会话之外执行时为 `external.notify`，见 4.3），以及它自己调用 RemindDuoduo 或运维执行 `duoduo job reschedule` 设定的 run_at。skills/duoduo-pipeline 描述的零模型成本监控就建立在这一点上：系统定时器定期运行一个普通脚本去查询数据源，只在出现新数据时调用 `duoduo session notify` 唤醒一个 keepalive job，空闲期间不调用模型。keepalive 是唯一能创建新 job 的 job 类型，但不能再创建 keepalive（4.2）。

### 10.4 CLI 处置

结束和打断一个 job 是运维动作，只能在 shell 里通过 `duoduo job`（`cli:runJobSubcommand (zrt)`）执行，改期也可以由运维在这里发起；ManageJob 工具没有这些动作，它只接受 create、list、read。v0.9.0 起工具描述和 `action` 参数的说明都不再提这些 shell 命令；把结束、打断 job 引向它们、把再运行引向 RemindDuoduo 的文字只在工具体对 archive 与 reschedule 的拒绝里，在强制参数枚举的 Claude、Grok、agy 上到不了模型（4.2、4.4）。五个动词各对应一个 RPC 方法，都接受 `--json` 输出原始结果：

| 动词 | RPC 方法 | 行为 |
|---|---|---|
| `list [--json]` | `job.list` | 列出活跃 job 和提醒记录；v0.8.9 起每个 job 带 `next_run_at`（下一次到期的 ISO 时间：到期计算给出"永不"时为 null，给出"现在"时为当前时间，否则为算出的时刻，这个时刻可能已经过去、等下一次扫描认领），由 `computeJobNextRunAt (HC)` 用与扫描器相同的到期计算得出；该方法也在只读 TCP 端口放行（6.1） |
| `read <id> [--json]` | `job.get` | 返回定义、任务书与状态；提醒记录和已归档的 job 也能读到；活跃文件无法解析与找不到时返回不同的错误码 |
| `archive <id>` | `job.archive` | 把 `.md` 与 `.state.json` 移到 `var/jobs/archive/`，并由 `moveSessionDirToArchive (hq)` 把 job 会话目录移到 `var/sessions-archive/`，不删除任何文件，也不追加事件；对已归档的 job 再次归档返回 `-32603`（实测，场景 07-job-socket）；正在进行的运行继续到结束，之后不再调度；对尚未触发的提醒记录同样有效，用于取消它 |
| `interrupt <id> -r "<理由>"` | `job.interrupt` | 理由必填，CLI 与 RPC 两处都检查；-r 只对 interrupt 合法，其他动词带 -r 时 CLI 直接报错；先把理由写成该 job 会话的待送网关通知，再请求中止正在进行的运行；当时没有运行在进行时清除这条通知；找不到 job 时返回 `-32011`（实测，场景 02-rpc-catalog） |
| `reschedule <id> <时间>` | `job.reschedule` | 设定一次额外触发（写 run_at），时间为 `@in <时长>` 或带时区的未来 ISO 8601 时间；调度类别不变；已归档的 job 拒绝改期 |

打断不是直接结束进程。会话管理器对常驻流式会话拆除这条流，对其他运行以 immediate 档位调用 `requestBoundaryAwarePreempt (Ix)`，立即中止当前的 abort 控制器（7.5）；不响应中止信号的工具不会被强杀，运行中脱离引擎的后台工作也不受影响。被中止的运行按 10.3 结算：引擎已接受轮次时通常是 CANCELLED_POST_ACK，还没接受时是 CANCELLED_PRE_ACK，由扫描器重试。理由作为 gateway-notice 瞬时块出现在该 job 会话的下一次运行里（2.3），被打断的会话由此知道上一次为什么被切断。`job.interrupt` 同时查活跃与已归档的 job，所以先 archive 再 interrupt 可以停掉一个 job 并结束它正在进行的那次运行。CLI 打印的回执 `cli:renderInterruptReceipt (x_e)` 逐条说明了这些结局。

除 `job.list` 外，这几个方法都会修改状态或读取完整定义，只在完整控制面上提供，即 unix socket 和可选的远程监听（6.1）。另有一个 `job.manage` 方法不是给 CLI 用的：它只接受携带 pi worker token 的请求，没有口令时返回 `-32001`，不进入工具体（在v0.8.4 的还原 daemon 上实测，场景 02-rpc-catalog）；它内部调用与 ManageJob 工具相同的 `runManageJobTool (HSe)`，是 pi 引擎的 worker 进程执行 ManageJob 的回调通道（pi 的进程模型见 3.2）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 定义文件 frontmatter 的字段与顺序，SDK 列表与 `claude.tools` 最后写出 | `for (let r of ["allowedTools", "disallowedTools", "additionalDirectories"])`（`renderJobFileMarkdown`）；`n.push("claude:"), n.push("  tools:")`（`renderJobFileMarkdown`） | confirmed |
| job 的 runtime 在 ManageJob 创建与每次启动 actor 时校验，不认识的值与 void 被拒绝，不回落默认引擎；运行时被拒绝的 job 以 runtime_refused 失败且引擎未开始 | `let f = pf(n.runtime, "This job");`（`runManageJobTool`）；`if (!f.ok) throw new Error(f.reason);`（`runManageJobTool`）；`kt.ok \|\| (pa = kt.reason);`（`createSessionManager`）；`which is not a runtime this duoduo knows. Valid runtimes:`（`validateKnownRuntimeValue`）；`which never runs a model, so it cannot run there.`（`validateRunnableRuntimeValue`）；`stage: "runtime_refused"`（`drainSessionMailbox`）；`return h.error ? h.runStarted ? "STARTED_FAILURE" : "NEVER_STARTED_FAILURE"`（`createJobSessionFinalizer`） | confirmed（drain 的拒绝分支对非渠道会话写错误事件后抛出错误，静态阅读）；运行时拒绝在v0.8.4 的还原 daemon 上实测（场景 07-job-socket） |
| 状态文件初始值；活跃与归档两个目录 | `last_result: "unknown"`（`initJobManagerModule`）；`ap.join(this.paths.varDir, "jobs", "archive")`（`initJobManagerModule`） | confirmed |
| 提醒记录与 job 共用目录，type 为 wake | `'type: "wake"'`（`initJobManagerModule`） | confirmed |
| 调度规则在创建时校验：空规则、复合时长、可表示范围、UTC cron | `Pwe(i)`（`initJobManagerModule`）；`"schedule must not be empty"`（`validateJobScheduleExpression`）；`tz: "UTC"`（`validateJobScheduleExpression`）；`/(\d+)([smhdw])/g`（`parseScheduleDurationMs`）；`assertScheduleDurationRepresentable (l6)`；`Nothing was created. Accepted forms:`（`initJobManagerModule`）；`Nothing was changed: create never updates a job.`（`initJobManagerModule`） | confirmed |
| 五种调度规则的首次到期、此后到期与自动归档 | `if (e === "once" \|\| e === "keepalive") return t !== null ? sp : s;`（`computeScheduleNextDue`）；`if (e.startsWith("@every ")) {`（`computeScheduleNextDue`）；`kind: "never"`（`initJobScheduleModule`）；`currentDate: new Date(t),`（`computeScheduleNextDue`）；`let n = t.last_scheduled_at ?? t.last_run_at`（`resolveJobScheduleAnchor`）；`isAutoArchivedJobSchedule (wPe)` | confirmed（`computeScheduleNextDue` 的第二个参数是上一次认领时间（没有时取 last_run_at，见 `resolveJobScheduleAnchor`），第四个参数是创建时间；它返回的"永不"与"现在"是 `initJobScheduleModule (Zg)` 赋值的两个模块常量（`kind: "never"`（`initJobScheduleModule`）；`kind: "now"`（`initJobScheduleModule`））：once、keepalive 与 @in 认领过一次后不再按规则到期，`@every` 从上一次认领时间起算，cron 取上一次认领时间之后的下一个边界；自动归档只对 once 与 @in 进行，见下文 `isAutoArchivedJobSchedule` 一行） |
| 到期判断含 run_at：run_at 到达即到期一次；还没被认领过的 once 与 @in 在 run_at 之前不到期 | `ms: Math.min(s, o.ms)`（`computeJobNextDue`）；`(e === "once" \|\| e.startsWith("@in ")) && t === null ? {`（`computeJobNextDue`）；`return o.kind === "never" ? !1 : o.kind === "now" ? !0 : n.getTime() >= o.ms`（`isJobScheduleDue`）；`!Owe(u.frontmatter.cron, l, o, u.frontmatter.created_at, u.state.run_at ?? null)`（`scanAndSpawnDueJobs`）；`Set ONE extra fire at <when>`（`cli:jobHelp`） | confirmed |
| cwd_rel 必须存在且含 CLAUDE.md，三种拒绝文字都说明什么都没有创建；省略时用跨运行保留的私有目录 | `let o = await Fwe(this.paths, t, n.cwd_rel)`（`initJobManagerModule`）；`exists but is missing CLAUDE.md. A job's cwd_rel must be a project directory`（`prepareJobExecutionWorkspace`）；`does not exist. cwd_rel is relative to the work directory`（`prepareJobExecutionWorkspace`）；`cwd_rel must name a directory inside the work directory`（`prepareJobExecutionWorkspace`）；`If omitted, the job runs in a private workspace that persists across runs.`（`initManageJobToolModule`） | confirmed |
| cwd_rel 去掉开头的 `/` 后按工作区根目录解析，跳出根目录的值无效；`..x` 这样的目录名算在根目录内（v0.8.5） | `.replace(/^\/+/, "")`（`normalizeJobCwdRelText`）；`if (!n \|\| Yg.isAbsolute(n)) return null;`（`resolveJobCwdRel`）；`return Awe(e.workDir, r) ? {`（`resolveJobCwdRel`）；`return n !== ".." && !n.startsWith(`（`isPathWithinDir`） | confirmed（v0.8.4 的同一判断是 `n === "" \|\| !n.startsWith("..")`，见升级 diff） |
| 读取 job 定义时无效 cwd_rel 抛错（v0.8.5 起，此前回落私有目录）；列出 job 时跳过该 job，不调度 | `if (!i) throw new Error(`（`resolveJobExecutionWorkspace`）；`has invalid cwd_rel path`（`resolveJobExecutionWorkspace`）；`let l = Lwe(this.paths, t, o.cwd_rel),`（`initJobManagerModule`）；`Skipping unreadable job file`（`initJobManagerModule`）；`failed to parse and are NOT scheduled`（`initJobManagerModule`）；`let i = await r.listJobs(),`（`scanAndSpawnDueJobs`） | confirmed（静态阅读；未在运行的 daemon 上实测） |
| ManageJob 创建后发 job.created，扫描器立即扫描 | `t.bus?.emit("job.created", {`（`runManageJobTool`）；`r.on("job.created", c)`（`createJobScheduler`） | confirmed |
| RPC job.create 只收五个参数，runtime 取宿主默认，写审计用 job.spawn，不发 job.created | `isJobCreateParams (WU)`；`runtime: co()`（`createDaemon`）；`type: "job.spawn",`（`createDaemon`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 07-job-socket）：多传的 runtime 被忽略，只追加一条 job.spawn，不派生 |
| 会话键由 id、调度规则、cwd_rel 派生 | `buildSessionKey(t, n)`（`initJobManagerModule`）；`cwdRel: n.cwd_rel`（`initJobManagerModule`） | confirmed（派生函数本身没有真名；形式见包内 `DUODUO.md`） |
| 扫描间隔 60 秒，无环境变量；启动即扫；重入跳过 | `lRt = 6e4`（`initJobSchedulerModule`）；`e.intervalMs ?? lRt`（`createJobScheduler`）；`createJobScheduler: s`（`main`）；`let P = s({ paths: d, sessionManager: Z, bus: h });`（`main`）；`a = l(), o = setInterval(() => {`（`createJobScheduler`）；`"[job-scheduler] scan skipped: previous scan still running"`（`createJobScheduler`） | confirmed（否定性证据：`createJobScheduler` 只读参数 intervalMs，`main` 构造它时不传，两处都不读环境变量） |
| 失败退避 5 分钟；归档中与运行中跳过 | `backoffMs: 3e5`（`scanAndSpawnDueJobs`）；`"[cadence] skip due job: session is being archived"`（`scanAndSpawnDueJobs`）；`"[cadence] skip due job: already running"`（`scanAndSpawnDueJobs`） | confirmed |
| 先认领再派生；job.spawn 事件来源与 tick 负载 | `last_scheduled_at: o.toISOString()`（`scanAndSpawnDueJobs`）；`"[cadence] skip due job: claim state write failed, retrying next scan"`（`scanAndSpawnDueJobs`）；`name: "job-scanner"`（`scanAndSpawnDueJobs`）；`run_number: (u.state.run_count ?? 0) + 1`（`scanAndSpawnDueJobs`）；`t.spawnJobSession(u.id, c)`（`scanAndSpawnDueJobs`）；`type: "job.spawn"`（`createSessionManager`） | confirmed；每次派生两条 job.spawn 在v0.8.4 的还原 daemon 上实测（场景 07-job-socket） |
| 一次性调度认领后未开始的运行被重新判为到期；一次性调度指 once、@in、keepalive，投递负载据此写 one-shot 或 periodic | `c6(e) && t.last_scheduled_at && o`（`resolveJobScheduleAnchor`）；`t.last_run_started_at ? new Date(t.last_run_started_at).getTime() : Number.NaN`（`resolveJobScheduleAnchor`）；`let l = d6(u.frontmatter.cron, u.state);`（`scanAndSpawnDueJobs`）；`return e === "once" \|\| e.startsWith("@in ") \|\| e === "keepalive"`（`isOneShotJobSchedule`）；`return c6(e) ? "one-shot" : "periodic"`（`classifyJobScheduleType`）；`schedule_type: Kk(b)`（`createJobSessionFinalizer`） | confirmed |
| 扫描先投递到期提醒，再检查 job；提醒作为 self-wake 事件投递给 owner；投递返回成功或失败都归档提醒记录，抛出异常时留到下一次扫描 | `a = await uRt(e, r, o, n?.bus)`（`scanAndSpawnDueJobs`）；`eventType: "self-wake"`（`fireDueWakeRecords`）；`targetSessionKey: c.frontmatter.owner_session`（`fireDueWakeRecords`）；`"[cadence] wake fire failed; record left for the next scan"`（`fireDueWakeRecords`）；`return await this.archiveJobHoldingLock(t), a.success ? {`（`initJobManagerModule`）；`outcome: "undeliverable",`（`initJobManagerModule`） | confirmed（`scanAndSpawnDueJobs` 在遍历 job 的循环之前调用 `fireDueWakeRecords`） |
| job actor 在邮箱清空时退出；引擎接受第一轮时记录 last_run_started_at | `"[session-manager] job/system session drain complete, exiting"`（`createSessionManager`）；`"[session-manager] last_run_started_at stamp failed (best-effort)"`（`createSessionManager`） | confirmed |
| 六种结束状态的判定 | `!h.runStarted && h.processedCount === 0 ? "ZERO_FED" : "STARTED_SUCCESS"`（`createJobSessionFinalizer`）；`last_error: "cancelled"`（`createJobSessionFinalizer`）；`last_error: "zero-fed run — no items merged"`（`createJobSessionFinalizer`）；`"[session-manager] job failed (never started, spawn-class) — job preserved"`（`createJobSessionFinalizer`） | confirmed |
| once 与 @in 结算后自动归档，改期或运行中归档时跳过；keepalive 与周期调度不自动归档 | `return e === "once" \|\| e.startsWith("@in ")`（`isAutoArchivedJobSchedule`）；`if (!wPe(_)) return !1`（`createJobSessionFinalizer`）；`"[session-manager] auto-archived one-shot job"`（`createJobSessionFinalizer`）；`"[session-manager] skip auto-archive: job re-armed via reschedule"`（`createJobSessionFinalizer`）；`"[session-manager] skip auto-archive: job already gone (archived mid-run)"`（`createJobSessionFinalizer`） | confirmed |
| 被中止的 once 或 @in job 归档时才通知 owner；被重启切断、之后还会再运行的一次不通知 | `"[session-manager] job run cancelled after turn ack — archived, owner notified"`（`createJobSessionFinalizer`）；`"[session-manager] job run cancelled after turn ack — consumed + failure marker, job preserved, no delivery"`（`createJobSessionFinalizer`）；`isAutoArchivedJobSchedule (wPe)`；`A failed run wakes you; a run cut off by a restart that will run again does not.`（`initManageJobToolModule`） | confirmed（CANCELLED_POST_ACK 分支只在自动归档返回真时发出 job.fail，而自动归档只对 once 与以 "@in " 开头的规则进行） |
| owner 取自运行开始时的快照；owner 收不了时改投主会话；两者都不可用才不投递 | `let j = g.jobSnapshot`（`createJobSessionFinalizer`）；`stand_in_for_owner: b ?? null`（`createJobSessionFinalizer`）；`"[session-manager] job outcome undeliverable: no live owner and no usable main"`（`createJobSessionFinalizer`） | confirmed |
| 失败唤醒 owner，成功只入邮箱；两者都不抢占 owner 当前轮次；owner 已归档则拒收 | `woke: y === "job.fail"`（`createJobSessionFinalizer`）；`"[route] enqueued without wake (waits for the owner's next turn)"`（`deliverRouteEventToSession`）；`"job.fail" ? "never" : "allow"`（`deliverRouteEventToSession`）；`error: "session_archived"`（`deliverRouteEventToSession`） | confirmed |
| 成功负载截断长度；成功调用过 Notify 时不投递成功回执，Notify 返回错误时不算 | `result_summary: E?.slice(0, 200)`（`createJobSessionFinalizer`）；`result_text: E?.slice(0, 2e3)`（`createJobSessionFinalizer`）；`"[session-manager] skipping system job.complete delivery: agent called Notify"`（`createJobSessionFinalizer`）；`u.startsWith("Error:")`（`createAladuoMcpServer`）；`t.onNotifyCalled?.()`（`createAladuoMcpServer`）；`e.sessionManager?.markAgentNotified(C.session_key)`（`createDaemon`） | confirmed |
| 回执不驱动轮次，随 owner 下一轮作为 job-receipts 瞬时块送达，插话路径同样跳过它；同一 job 多条合并 | `if (l && ATe(l) !== null) continue`（`batchDrainItems`）；`w.admissionCallback = async () => {`（`createSessionManager`）；`lr = await eK(t, hn, { fallbackBatchSize: YG,`（`createSessionManager`）；`l.length === 1 ? l[0].prompt : sxt(e, t, u, l)`（`collectJobCompletionReceipts`）；`jobReceipts: q ? void 0 : T?.text`（`drainSessionMailbox`）；`tag: "job-receipts"`（`buildTransientUserBlocks`） | confirmed（插话准入回调里紧接着调用 `batchDrainItems (eK)` 挑选条目；多条合并的渲染函数没有真名，其 grep 提示已在 pretty bundle 中读到） |
| 回执对渠道会话声明"不是指令、不要求回复" | `"It did not wake you: it is riding a turn you are having for another reason,"`（`renderJobCompleteReceiptGuidance`） | confirmed |
| 失败通知按 owner 的会话类型与调度类型给出处置要求；主会话代收时说明原 owner | `l = on(o, "schedule_type") ?? ""`（`renderMailboxEventPrompt`）；`if (r === "job.fail" && o) {`（`renderMailboxEventPrompt`）；`m = Lkt(c, l, s, f)`（`renderMailboxEventPrompt`） | confirmed（c 是 owner 的会话类型，l 是 schedule_type，f 是从负载 `stand_in_for_owner` 读出的原 owner；指引文本所在函数没有真名，其四个分支与代收时的开头已在 pretty bundle 中读到） |
| 认领游标：状态已被新认领覆盖时结算不写 | `"expectedClaimCursor" in r`（`initJobManagerModule`） | confirmed |
| keepalive 可被外部通知唤醒，且不抢占；从会话内发出时以该会话为发送者 | `sourceSessionKey: "external:session.notify"`（`deliverExternalSessionNotify`）；`sourceName: "notify-tool"`（`deliverExternalSessionNotify`）；`eventType: "notify"`（`deliverExternalSessionNotify`）；`preempt: "never"`（`deliverExternalSessionNotify`） | confirmed（会话外的来源事件类型是模块常量 "external.notify"，在一个尚无真名的模块初始化器里赋值） |
| keepalive 可创建 job，但不能创建 keepalive；keepalive 不能是 stateless | `"A keepalive job may create jobs, but not another keepalive job."`（`initManageJobToolModule`）；`e.stateless === !0 && e.cron === "keepalive"`（`runManageJobTool`） | confirmed |
| ManageJob 没有 archive 与 reschedule 动作；只有工具体的拒绝文字指向 shell 命令与 RemindDuoduo（只在不强制枚举的路径上可达，见 4.2） | `action: _t.enum(["create", "list", "read"])`（`initManageJobToolModule`）；`"ManageJob has no 'archive' action. Ending a job is an operator verb now, and"`（`initManageJobToolModule`）；`"ManageJob has no 'reschedule' action."`（`initManageJobToolModule`）；`"To give a job one more run, call RemindDuoduo: from inside the job it takes"`（`initManageJobToolModule`） | confirmed |
| CLI 五个动词对应五个 RPC 方法 | `cli:runJobSubcommand (zrt)`；`cli:parseJobCli (w_e)`；`await IT("job.reschedule", {`（`cli:runJobSubcommand`） | confirmed |
| interrupt 的理由必填（CLI 与 RPC），经网关通知送达下一次运行；-r 只对 interrupt 合法 | `'error: duoduo job interrupt requires -r "<reason>"'`（`cli:parseJobCli`）；`takes no -r/--reason`（`cli:parseJobCli`）；`"job.interrupt requires a non-empty 'reason' — it is what the interrupted session is told."`（`createDaemon`）；`command_name: "interrupt"`（`createDaemon`） | confirmed |
| interrupt 同时查活跃与已归档 job；流式会话拆流，其他运行立即中止 | `let D = await _.getJob(T.id) ?? await _.getArchivedJob(T.id)`（`createDaemon`）；`"[session-manager] interrupt: stopping streaming session"`（`createSessionManager`）；`Ix(I, "immediate", void 0, "user-cancel")`（`createSessionManager`） | confirmed |
| archive 只移动文件、会话一并归档，进行中的运行跑完 | `"Nothing is deleted: an archived job's files move to var/jobs/archive/."`（`cli:jobHelp`）；`"                          runs to its end; the job's session is archived with it."`（`cli:jobHelp`）；`async archiveJobHoldingLock(t)`（`initJobManagerModule`） | confirmed |
| job.get 先查提醒记录，再对活跃、无法解析、已归档、找不到分别处理 | `let I = await _.getWakeRecord(T.id).catch(() => null)`（`createDaemon`）；`code: pv.INVALID_ACTIVE`（`createDaemon`）；`archived: !0`（`createDaemon`）；`code: pv.NOT_FOUND`（`createDaemon`） | confirmed（错误码定义见 `@openduo/protocol` 源码 `job.ts` 的 `JOB_GET_ERROR`） |
| job.manage 只接受 pi worker token | `A.method === "job.manage"`（`createDaemon`）；`requires a pi worker token`（`createDaemon`） | confirmed |

## 11 心跳与后台分区

心跳是 daemon 主进程里的一个定时器，每次触发先在进程内总线上广播 `cadence.tick`，再运行一轮不调用模型的确定性维护。后台分区调度器 `createMetaSession (oRt)` 订阅这条广播：只有活动指纹有变化、轮转表里有不在冷却或退避中的分区时，它才运行一个分区；第一次选择选中了分区、且活跃会话不超过一个时，它才在同一次心跳里再运行一个。每次分区运行都是一个不保存历史的一次性会话。代码强制的检查有四处：契约过滤、分区工具白名单（只在 Claude 引擎上生效）、Grok 与 agy 分区在各自引擎上的子代理限制（v0.9.0 起）、自操作工具层在 Claude、Codex、Grok、agy 上不给分区会话提供 ManageJob（pi 分区能经 worker 回调调用 ManageJob create，见 4.1）；其余自我修改的边界只写在提示词里。daemon 启动时，内核已有内容就只补缺失的出厂文件，退休名单里的分区只把调度开关关掉一次。下面五个小节依次展开这五点。记忆检查产出什么任务单见第 12 节，job 的 60 秒扫描器见第 10 节。

### 11.1 心跳与确定性维护

心跳是 daemon 主进程里一个默认每 37 分钟触发一次的定时器：每次触发先广播 `cadence.tick`，上一轮维护已结束时再运行四步不调用模型的维护。定时器由 `main (nIt)` 创建，周期取自环境变量 `ALADUO_CADENCE_INTERVAL_MS`，按整数解析：未设置时是 2,220,000 毫秒（37 分钟）；设置的值不是整数或小于 1000 时，记一条告警并使用默认值（confirmed）。定时器回调的第一句是 `h.emit("cadence.tick")`（`main`），之后才检查主进程自己的重入标志：上一轮维护还没结束时，只记一条 "cadence tick skipped" 日志就返回。广播发生在重入检查之前，所以维护耗时变长时，订阅者仍然每次心跳都收到广播（confirmed）。

总线上订阅 `cadence.tick` 的有两处：后台分区调度器 `createMetaSession (oRt)`，以及出站投递管理器 `createOutboxDeliveryManager (fRt)`，后者在每次心跳重投一次积压的出站记录（第 6.3 节）。job 的调度由另一个独立的 60 秒定时器负责，不挂在心跳上（第 10 节）。

维护由 `runCadenceTick (aRt)` 按固定顺序执行，四步都是确定性代码，没有一步调用模型（confirmed）：

1. 记忆检查 `runMemoryCheckTick (J_t)`，内容见第 12.2、12.3 节；
2. `sweepTombstonedSessionRecords (sRt)` 清理已归档会话的残留：删除这些会话里状态不是 pending 的出站记录，以及它们的出站重放日志；这一步抛错只记告警，不中断心跳；
3. 构造一条 `system.cadence_tick` 事件（来源 `{kind: "system", name: "cadence"}`，payload 为空对象），经 `atomicAppendEvent (Xt)` 写入事件日志；
4. 把名为 `jobs` 的消费进度推进到这条事件（`advanceConsumerWatermark (ll)`），并用 `updateStatus (cl)` 把事件时间写进 daemon 状态文件的 `cadence.last_tick`。

在v0.8.4 的还原 daemon 上实测（场景 04-cadence，心跳周期设为 4 秒），定时器回调先同步调用两个订阅者，即 `createOutboxDeliveryManager (fRt)` 与 `createMetaSession (oRt)` 注册的回调，然后才进入 `runCadenceTick (aRt)`；四步按上面的顺序执行，三次维护分别用了 14、6、5 毫秒，没有调用任何引擎适配器（confirmed）。`system.status` 的 `cadence.last_tick` 在第一次心跳之前为 `null`，之后等于最近一条 `system.cadence_tick` 事件的 `ts`。

心跳的状态经控制面方法 `system.status` 对外报告：`cadence` 一项给出 `mode`（状态文件初始化时写入 `"layered"`，状态文件里没有这一项时报告 `"unknown"`）、`last_tick` 与 `interval_ms`，`subconscious` 一项列出轮转表当前一轮每个分区是否已勾选，`memory_check` 一项给出两个记忆检查开关和每个分区的契约状态（`buildMemoryCheckStatus (wJ)`，第 12.2 节）（confirmed）。其中 `interval_ms` 是对同一环境变量做 `parseInt`、失败时取默认值得到的，没有 1000 的下限，也不拒绝小数：变量设成 500 时，定时器按默认的 37 分钟运行，`system.status` 却报告 500（confirmed）。

### 11.2 跳过条件

后台分区调度器在每次心跳里依次做四项检查，任何一项不通过就少运行或不运行分区。四项检查都不调用模型，所以既没有外部活动、记忆目录也没有变化时，后台不产生模型调用开销。下表列出四项检查的作用范围和状态存放位置，表后逐项说明判据。

| 检查 | 不通过时的结果 | 判据 | 状态存放 |
|---|---|---|---|
| 重入与停机 | 整次心跳不运行分区 | 调度器仍在处理上一次心跳，或已收到停止请求 | 进程内存 |
| 活动指纹 | 整次心跳不运行分区 | 四个分量拼接后的哈希与上一次心跳相同 | 进程内存 |
| 冷却与退避 | 跳过这个分区，继续看轮转表里的下一个 | 距该分区上次运行的心跳数小于 `cooldown_ticks`，或 `backoff_until` 还没到 | 冷却计数在进程内存；退避时间在分区状态文件 |
| 前台活跃度 | 不在同一次心跳里追加运行分区 | 活跃会话超过一个 | 会话管理器的实时计数 |

**重入与停机。**`createMetaSession (oRt)` 用自己的 processing 与 stopRequested 两个标志判断，任一为真就记 "[meta-session] skipping tick" 并返回。这两个标志与 `main` 里维护用的重入标志互相独立（confirmed）。

**活动指纹。**指纹有四个分量：memory 下 fragments、entities、topics 三个目录里最新的修改时间（`readNewestMtimeRecursive (BN)` 递归取目录和文件 mtime 的最大值），以及 `readLatestExternalEventId (nRt)` 在最新一天的事件日志文件里从后往前找到的第一条外部事件的 id。"外部"指事件的 `source.kind` 不属于 `cadence`、`meta`、`system`、`runner`、`route`、`gateway` 这六个内部来源，所以渠道消息、job 事件（来源 `job`）、配置变更事件（来源 `rpc`）和外部写入方经 `spine.record` 写的 `external.record` 事件（来源是写入方自己的名字，`spine.record` 拒绝内部来源，见 5.1）都算外部活动。六个内部来源由一个共享数组定义，`initGapSpanModule (rk)` 用它建成这里使用的集合，`spine.record` 的保留来源检查用的也是它。四个分量以冒号拼接，由 `hashActivityFingerprint (tRt)` 取 sha256 的前 16 个十六进制字符；与上一次心跳的值相同就跳过整次心跳（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 04-cadence），三次心跳里 `hashActivityFingerprint (tRt)` 收到的输入完全相同（第四个分量为空）：重启后的第一次心跳通过检查，调用 `loadSubconsciousPartitions (QS)` 与 `rebuildPlaylistRound (pEe)` 并选择分区；第二、三次只记一条 DEBUG 日志 "[meta-session] activity gate: skipping tick (fingerprint unchanged)" 就返回。心跳事件与分区写出的 `agent.error` 都来自内部来源，不改变指纹。`createMetaSession (oRt)` 在指纹检查之前每次都记一条 INFO 级的 "[meta-session] starting tick"，所以这行日志不表示有分区运行，要看 "tick completed" 那一行。遗忘 GC（12.3）删除 topics 下的文件会改变该目录的 mtime，于是下一次心跳通过指纹检查（场景 06-forget-gc）。

由这四个分量可以直接推出四点，都已对照代码确认。第一，记忆板文件 `memory/CLAUDE.md` 不在这三个目录里，只改记忆板不改变指纹。第二，收件箱和轮转表也不在指纹里：运行时新投递的任务单本身不会让下一次心跳通过这项检查，它要等到下一条外部事件、下一次记忆目录写入或 daemon 重启。第三，上一次的指纹只存在进程内存，daemon 重启后的第一次心跳总能通过；一次心跳出错时指纹被清空，下一次也能通过。第四，心跳计数在指纹检查之前加一，被指纹跳过的心跳也计入冷却。

**冷却与退避。**选择函数按轮转表顺序看每个未勾选的分区：分区已被删除或 `schedule.enabled` 为假时，返回它以便勾掉并继续；`backoff_until` 未到时跳过；否则比较心跳计数：该分区上次运行时的心跳计数为空，或当前心跳计数与它的差不小于 `cooldown_ticks` 时才选中。上次运行时的心跳计数只记在进程内存里，所以重启后所有分区都不在冷却中（confirmed）。一个分区在冷却中不妨碍轮转表里排在它后面的分区先运行。

退避时间由 `computePartitionBackoffUntil (qW)` 在每次运行后计算，单位是心跳周期（`main` 把周期传给调度器）：

- 成功或 `invalid_output`：不退避；
- 超时：连续失败次数不超过 2 时不退避，否则推迟 `min(次数 × 周期, 2 小时)`；
- 报错：连续失败次数不超过 1 时不退避，否则推迟 `min(2 × 次数 × 周期, 4 小时)`。

连续失败次数把超时、报错和 `invalid_output` 合在一起累计，成功时清零；所以 `invalid_output` 本身不推迟下次运行，但会让之后的超时或报错更早进入退避。按默认周期计算，第三次连续超时推迟约 111 分钟，第二次连续报错推迟约 148 分钟（confirmed）。每个分区的状态文件是 `~/.aladuo/var/meta/partitions/<分区名>.json`，字段为 `last_started_at`、`last_finished_at`、`last_result`、`consecutive_failures`、`backoff_until`，由 `readPartitionRunState (hp)` 与 `writePartitionRunState (zW)` 读写，重启后仍然有效（confirmed）。

**前台活跃度。**第一个分区的运行不看前台是否忙。只有第一次选择选中了一个分区（包括因所选引擎不可用或 runtime 被拒绝而记为报错、实际没有运行的情况）、`maxPartitionsPerIdleTick` 大于 1、且会话管理器报告的活跃会话不超过一个时，调度器才在同一次心跳里继续选下一个分区，最多到 `maxPartitionsPerIdleTick` 个；`main` 没有传这个参数，默认值是 2（confirmed）。实测中第一个分区因 pi 没有配置模型、在启动进程之前被拒绝，同一次心跳仍然选了第二个分区（在v0.8.4 的还原 daemon 上实测，场景 04-cadence）。追加运行的分区使用同一个心跳计数。会话管理器的活跃数是渠道池与 job 池活动数之和，分区会话本身不占这两个池（第 8.3 节）。

### 11.3 分区会话与轮转表

一个分区就是内核 `subconscious/` 下的一个目录，一次分区运行是一个不保存历史的一次性引擎会话，运行顺序由纯文本文件 `subconscious/playlist.md` 决定。

**分区的定义。**`loadSubconsciousPartitions (QS)` 把 `subconscious/` 下每个含 `CLAUDE.md` 的子目录当作一个分区，名为 `inbox` 的目录除外，结果按名字排序。`parsePartitionDefinition (Zgt)` 读 frontmatter：`schedule` 的三个字段缺省时取 `enabled: true`、`cooldown_ticks: 1`、`max_duration_ms: 60000`（常量在 `initSubconsciousPlaylistModule`）；`runtime` 经 `validateRunnableRuntimeValue (pf)` 校验：缺省时运行在全局默认引擎上；duoduo 不认识的值和 `void` 都被拒绝，拒绝理由（以 `Partition "<名字>" sets runtime` 开头）记在分区定义上，同时记一条 `[playlist] <理由>` 告警，分区照常加载、照常参加轮转，只是轮到它时不调用引擎（见下文第 2 步），不改用默认引擎；此外还读 `claude.tools`、`prompt_mode`（只在 Grok 与 agy 分区生成系统提示时使用，见下文第 4 步；agy 分区写 `override` 时被拒绝，见第 2 步）、`model`、`effort`，`model` 与 `effort` 不合法时记日志并忽略；frontmatter 之后的正文就是分区提示词。frontmatter 解析失败的分区不被加载（confirmed）。出厂的四个分区都在 frontmatter 里覆盖了调度默认值，都没有写 `runtime`，所以运行在全局默认引擎上：

| 分区 | cooldown_ticks | max_duration_ms | contract.consumes |
|---|---|---|---|
| gradient-distiller | 5 | 2100000（35 分钟） | scan-gap.v2 |
| intuition-weaver | 5 | 2100000（35 分钟） | fold-gap.v1、entity-converge.v1、merge.v1、orphan-islands.v1、orphan-newborn.v1、claude-compress.v1、claude-lint.v1、claude-flatten.v1、activation-report.v1 |
| pattern-tracker | 7 | 900000（15 分钟） | node-converge.v1、revise.v1、orphan-newborn.v1 |
| memory-committer | 3 | 1800000（30 分钟） | 无 `contract:` |

**轮转表。**`parsePlaylistCurrentRound (Ygt)` 只解析 `## Current Round` 一节，`- [ ] <分区名>` 表示未运行，`- [x] <分区名>` 表示已运行，遇到下一个 `## ` 标题就停。每次分区运行结束（包括因引擎不可用或 runtime 被拒绝而没有运行），`markPlaylistItemExecuted (DO)` 把该分区的第一个未勾选行勾上，并在 `## History` 下插入一行 `- <ISO 时间> executed=<分区名>`。当前一轮全部勾完、为空或文件不存在时，调度器用所有 `schedule.enabled` 为真的分区按名字顺序重建一轮；没有启用的分区时记一条 "all partitions are disabled, meta-session will idle" 并且不运行（confirmed）。选中的分区若已被删除或停用，调度器把它勾掉后接着选下一个；如果勾掉之后未勾选的数量没有减少，就记 "stale playlist item did not advance" 并结束这次选择，避免死循环。轮转表是普通文本文件，后台分区总纲写明任何人包括分区自己都可以编辑它（提示词原文，`subconscious/CLAUDE.md`）。调度器改写轮转表之后不提交它：在v0.8.4 的还原 daemon 上实测（场景 04-cadence），`playlist.md` 被 `markPlaylistItemExecuted (DO)` 改写后一直作为未提交修改留在内核工作区（confirmed；这次每个被选中的分区都在启动引擎之前被拒绝，没有调用模型）。

**一次分区运行。**`createMetaSession (oRt)` 的执行函数按以下顺序工作（confirmed，另注的除外）：

1. 选引擎：frontmatter 的 `runtime`，缺省时用 `resolveDefaultRuntime (co)`；模型与推理力度先取 frontmatter 的 `model`、`effort`，缺省时只取全局层 `config/runtime.md` 里该引擎的设置，不经过渠道种类层和实例层（`A.model ?? F.runtimeModels?.[G]?.model`（`createMetaSession`）；分层规则见第 3.4 节，全局层文件见第 9.3 节）。Claude 分区在调用引擎之前还由 `prepareClaudeContextProfile (JA)` 解析模型的上下文 profile（3.4）；调度器传入 `effective: null`（`createMetaSession`），所以 profile 同样只取全局层。profile 有未解决的问题时，这个函数抛出 `refusing to run under an unresolved model context profile`（`prepareClaudeContextProfile`），调用发生在执行函数的 try 块里，这次运行记为 `error`（confirmed）。
2. 检查 runtime 与引擎可用：分区定义带着 runtime 拒绝理由时，或者（v0.9.0 起）分区的 runtime 是 `agy` 而 frontmatter 写了 `prompt_mode: override` 时，写一条 `agent.error`（`stage: "partition_execution"`，`outcome: "runtime_refused"`，`error` 就是拒绝理由，后者是 agy 不能替换系统提示的那句说明，3.3），其余处理与下面的引擎不可用相同（`if (_c(G, A.prompt_mode)) return await D(Ua, "runtime_refused");`（`createMetaSession`））。Claude 的可用性探测结果为不可用（`claudeUnavailableReason (cS)` 给出原因）、Codex、Grok 或 agy 的探测失败（agy 由 `checkAgyAvailability (Kc)` 每次运行时探测）、pi 没有配置模型时，写一条 `agent.error`（`stage: "partition_execution"`，`outcome: "runtime_unavailable"`），勾掉轮转表项，按"报错"累计失败并计算退避，不改用其他引擎（第 3.3 节）。
3. 拼提示词：分区正文、一段 `### Partition`（名字、工作目录、收件箱路径、引擎）、`renderPartitionRuntimeContext (rRt)` 生成的运行上下文（当前时间、活跃会话数、内核与运行时数据的绝对路径，以及一行 `Spine CLI: <cli 入口> spine` 调用前缀），收件箱非空时再加任务单列表（见下文"收件箱"）。这段文本作为用户消息发给引擎，不经过第 2 节的六层系统提示装配。
4. 定系统提示，按引擎不同：Grok 与 agy 分区另用 `channel_kind: "meta"` 与分区的 `prompt_mode`（缺省 append）调一次 `buildSystemPromptForChannelConfig (fS)`（`G === "grok" || G === "agy" ? fS({`（`createMetaSession`）；agy 只把其中的追加文本随建立会话发出，2.4）；Claude 分区不传系统提示，由 `createAgentSdkAdapter (ep)` 按 2.4 所述的环境变量规则补上，身份提示与两个环境变量都为空时不设系统提示，由 SDK 用自己的缺省（身份提示的定位方式见 2.1）；Codex 分区的适配器创建时只带沙箱、临时会话和动态工具三项参数，不带会话配置，所以没有 base instructions，developer instructions 只有一段列出动态工具名的提醒；pi 分区同样不传系统提示，`buildPiSystemPromptSpec (jxt)` 对空值返回空，pi 进程收到的初始化参数里 `system_prompt` 为空，于是既不替换也不追加系统提示（pi 进程只在 mode 为 "override" 时替换，pi-worker.js 字面量），系统提示的内容由 pi 库自己的缺省规则决定（缺省内容未核对）。
5. 调用引擎：工作目录是分区目录，`persistSession: !1`（不保存会话历史）。运行参数里的 `settingSources`（user 与 project）、`additionalDirectories`（只有 memory 目录）、关闭其中 `CLAUDE.md` 的自动加载、`holdInputOpenForBackgroundAgents: !0`（含义见第 7.6 节）这四项只由 Claude 适配器读取：Claude 分区因此只拿到记忆板的路径，需要时自己读；Codex、Grok 与 agy 适配器不读这四项，记忆目录也不会作为额外目录交给它们。内置工具集见 11.4。自操作工具在 Claude 分区经名为 aladuo 的进程内 MCP 服务器提供；v0.9.0 起在 Grok 与 agy 分区经 unix socket 上的 `/mcp` 端点提供（6.1）：调度器为这次运行准备一份会话 MCP 描述，工厂以 `meta` 上下文、Notify 深度 0 构造 aladuo 服务器（`sessionContextKind: "meta",`（`createMetaSession`）），适配器在启动时签发口令、经 `duoduo mcp-bridge` 挂到 ACP 会话上，agy 分区不挂 `aladuo-jobs` 服务器；在 Codex 分区是 `buildCodexDynamicTools (RN)` 生成的 aladuo 命名空间动态工具。这四种引擎的会话来源都是 `meta`，pi 分区传给 pi 进程的会话上下文是 `session_context_kind: "system"`，两种来源拿到的工具见第 4 节。Claude、Grok、agy、Codex 四条路径构造自操作工具时都带上 `main` 传入的主会话解析函数（`resolveMain: e.resolveMain`（`createMetaSession`）），所以分区会话的 Notify 可以以 `main` 为目标，投递时解析当时的主会话（8.6）（confirmed）。
6. 限时：`Math.max(1, A.schedule.max_duration_ms)`（`createMetaSession`）毫秒后中止本次调用（AbortController），结果记为 `timeout`，此后的工具事件不再写入事件日志，流也不再转发；调用若在超时后以错误结束，只记一条 "late sdk completion after timeout" 日志，若正常返回则结果被丢弃。
7. 判定结果：四个取值 `success`、`invalid_output`、`timeout`、`error`。输出去掉首尾空白后为空时按 `(no output)` 处理（`normalizePartitionOutputText (pCe)`），gradient-distiller 与 intuition-weaver 两个分区的空输出判为 `invalid_output`（`detectEmptyRequiredPartitionOutput (Q0t)`，两个分区名定义在 `initMetaSessionModule (hCe)` 里）。
8. 记录：每个工具调用和工具结果由 `appendPartitionToolEvent (eRt)` 各写一条 `agent.tool_use`、`agent.tool_result` 事件，来源 `{kind: "meta", name: "subconscious:<分区名>"}`；成功时写一条 `agent.result`（`tick_type: "subconscious"`，含分区名和引擎），其他结果写一条 `agent.error`（`stage: "partition_execution"`，含 `outcome` 和输出的前 400 个字符），并把名为 `meta_session` 的消费进度推进到这条事件；另用 `appendDrainRecord (Yf)` 写一条用量记录，会话键是 `meta:subconscious:<分区名>`，所以后台每次运行的开销都记在具体分区名下，并可经控制面方法 `usage.get` 按这个会话键查询；最后更新分区状态文件（11.2）。

调度器的整体状态写在 daemon 状态文件的 `health.meta_session` 字段，并经 `system.status` 的 `health` 一项对外报告：启动订阅时和每次心跳通过指纹检查后写 `starting`，一次心跳正常结束写 `ok`，心跳内抛出异常时写 `down`，同时清空指纹并追加一条 `stage: "tick"` 的 `agent.error`（confirmed）。

后台分区总纲 `subconscious/CLAUDE.md` 不在上面拼出的文本里。Claude 分区以分区目录为工作目录并启用 project 设置来源，Claude Code 按自身规则从工作目录向上加载各级 `CLAUDE.md`，总纲应当经这条路径进入会话，分区自己的 `CLAUDE.md` 也可能因此被再加载一次（未证实推测：加载规则属于 Claude Code，不在 bundle 内，未在运行中的实例上核对；Codex、Grok、agy、pi 分区是否读到总纲同样未核对）。出厂分区的内置工具集里没有 `Agent`，但有 `Bash`；按第 7.6 节 v0.9.0 的登记规则，Claude 分区会话里由主代理在后台启动的 shell 会被登记，第 5 步的 `holdInputOpenForBackgroundAgents` 因此让这次运行在结果之后继续等到该 shell 结束，期间看门狗不启动，只有第 6 步的分区时限会中止它；没有后台 shell 时这个开关不改变行为（未证实推测：由 `createMetaSession` 的运行参数与 `createAgentSdkAdapter` 的登记规则两处代码推出，未实测）。

**收件箱。**运行时投递任务单的目录是 `~/.aladuo/var/subconscious/<分区名>/inbox/`（`partitionInboxDirFromVar (lc)`）。运行时只读取其中不以点开头的 `.pending` 与 `.json` 文件，按修改时间从旧到新排列，逐个把文件名和内容列进提示词；提示词要求分区处理完一项就删除对应文件作为确认（`renderPartitionInboxSection (iRt)`）。内核里的 `subconscious/inbox/` 是出厂时带的空目录：分区发现时被排除，被内核 `.gitignore` 忽略，运行时从不往里投递。运行时目录下的 `var/cadence/` 在初始化时创建，但 bundle 中没有代码读写它（confirmed）。

### 11.4 契约过滤与分区工具白名单

后台分区能收到哪些运行时任务单、能调用哪些引擎内置工具、能否启动子代理、能否经自操作工具创建 job，这四件事由代码判定，后三件只在部分引擎上判定；分区可以改什么、不能碰什么，其余边界都写在后台分区总纲里，只靠模型遵守。

**契约过滤。**契约是分区 `CLAUDE.md` frontmatter 里的 `contract:` 段，声明分区名和它消费的信号类型。`readPartitionContract (eJ)` 同步读取并返回五种状态之一：`partition-absent`（目录或文件不存在）、`parse-fail`（文件读不出、YAML 解析失败、`contract` 不是映射、`partition` 不是字符串或 `consumes` 不是字符串数组）、`no-contract`、`self-id-mismatch`（`contract.partition` 与目录名不同）、`valid`；`consumes` 里没有写版本后缀的项被补成 `.v1`，同时读出 `schedule.enabled`（缺省为真）。`enforceContractGate (JO)` 用这个结果裁决一条信号能否投递：返回 `null` 表示放行，否则返回六个拒绝原因之一，即 `partition-absent`、`self-id-mismatch`、`partition-disabled`、`kind-not-consumed`、`no-contract`、`parse-fail`；最后两个在第三个参数 flagFallback 为真时放行，这个参数就是 `ALADUO_EXP_MEMORY_CHECK` 开关（confirmed）。同一次记忆检查里每个分区的契约只解析一次，结果按分区缓存。

契约过滤只管运行时自己产出的记忆信号，用在四处：逐条投递任务单、清理不再可投递的旧任务单、判断整次记忆检查是否值得运行、判断孤儿节点能否被遗忘（confirmed，四个调用点见证据表）；这四处的行为见第 12.2、12.3 节。它不限制分区会话读写哪些文件。同一个契约状态还被分区退休用来确认目录是官方分区（11.5）。

**分区工具白名单。**分区会话的内置工具集是 `PARTITION_CORE_TOOLS (aH)` 的六个工具 `Bash`、`Read`、`Write`、`Edit`、`Grep`、`Glob`，加上 frontmatter `claude.tools` 显式追加的项，去重后作为运行参数 `tools` 传给引擎适配器。Claude 适配器 `createAgentSdkAdapter (ep)` 把它原样设为 SDK 的内置工具集，不在列表里的内置工具在会话里不存在：Claude 引擎的核心工具表有十五个工具，分区的内置工具集少了其中的 `Agent`、`TaskStop`、`Skill`、`ToolSearch`、`SendMessage` 与四个 Task 工具，`WebFetch`、`WebSearch` 也不在内（confirmed；渠道与 job 会话的内置工具集见第 3.7 节）。这道白名单只在 Claude 引擎上起作用：Codex、Grok 与 agy 的适配器都不读取 `tools` 字段，Codex 的内置工具不能被禁用，Grok 与 agy 各按会话种类使用自己的工具限制（下一段）（confirmed，否定性证据：三个适配器函数体内没有对运行参数 `tools` 的读取）；pi 适配器 `createPiWorkerAdapter (tN)` 收到 `tools` 时只记一条日志并忽略（confirmed）。各引擎权限面的完整对比见第 3.7 节。

**Grok 与 agy 分区不能启动子代理。**v0.9.0 起两个 ACP 引擎按会话种类区分渠道、job 会话与分区（confirmed）。Grok 的代理配置由 `grokAgentProfile (fSe)` 按种类生成：渠道、job 与 system 会话禁用 `CreateGoal`、`UpdateGoal`（`GROK_SESSION_DISALLOWED_TOOLS (N6)`），分区另禁用 `Task`（`N6 = ["CreateGoal", "UpdateGoal"], dSe = [...N6, "Task"];`（`initGrokAcpRuntimeModule`）；`GROK_PARTITION_DISALLOWED_TOOLS (dSe)`）；Grok 每次调用工具前经 PreToolUse hook 询问 `decideGrokToolGate (Smt)`，它在分区里拒绝 `spawn_subagent`，拒绝文字是 "Subagents are not available in subconscious partitions. Do the work in this turn."（`e === "partition" && r === bmt ? {`（`decideGrokToolGate`））。agy 分区使用 daemon 启动时写好的代理文件 `duoduo-partition`，它的工具表是会话代理的工具表去掉 `invoke_subagent` 与 `send_message`，也不带 `helper` 子代理和 `aladuo-jobs` 服务器（`Omt = kSe.filter(e => e !== "invoke_subagent" && e !== "send_message")`（`initAgyAcpRuntimeModule`）；文件由 `writeAgyAgentDefinitions (Dmt)` 写出，3.7）。Claude 分区靠上一段的白名单（没有 `Agent`）达到同样效果，Codex 与 pi 分区没有对应的限制（confirmed，否定性证据：Codex 与 pi 适配器不按会话种类区分工具）。

**Claude、Codex、Grok、agy 的自操作工具层不给 ManageJob。**Claude、Grok 与 agy 分区经 `createAladuoMcpServer (Qy)`、Codex 分区经 `buildCodexDynamicTools (RN)` 拿到自操作工具，这两个函数都不给来源为 `meta` 或 `system` 的会话提供 ManageJob，所以这四个引擎上的分区会话不能经自操作工具创建 job（confirmed）。pi 分区是例外：它以 `system` 上下文运行，而 pi-worker 注册 ManageJob 时不看上下文，daemon 处理 `job.manage` 回调时只校验 worker 口令，所以 pi 分区能调用 ManageJob create，创建出的 job 以这个分区会话为 owner（4.1；pi-worker 部分为静态阅读，未实测）。在 Claude、Codex、Grok、agy 上，没有这个工具也不等于分区无法创建 job：控制面的 `job.create` 方法在 unix socket 上可用（第 6.1 节），分区会话有 `Bash`，以 daemon 的同一操作系统用户运行，所以可以调用它（confirmed：在v0.8.4 的还原 daemon 上实测，同一操作系统用户的任何进程都能经 socket 调用 `job.create`，daemon 不核对、也不记录调用者，见 10.1；分区里的模型会不会这样做取决于提示词与模型，没有观测）。

**提示词里的边界。**后台分区总纲（`subconscious/CLAUDE.md`，出厂文件，提示词原文）允许分区修改自己的 `CLAUDE.md`、新建分区目录、修改 `playlist.md` 和记忆板；禁止触碰事件日志数据、锁文件、收件箱目录（唯一允许的操作是删除自己收件箱里已处理的任务单）、job 调度（反复出现的需求写进最终报告，不建 job）、其他分区的 `CLAUDE.md`（跨分区的需求写进最终报告），以及任何分区的 `contract:` frontmatter。同一份总纲的 Large File Guard 规定：事件日志分区文件只能用 shell `grep -l` 定位是哪一天，内容必须经 `duoduo spine` 的 `cat` 或 `show` 子命令读取，不许用 `Read`、`Grep` 工具打开 `.jsonl`，也不许在 shell 里分页读原始文件。这些规定里，只有"不建 job"在 Claude、Codex、Grok、agy 的自操作工具层有上一段的代码对应（pi 分区上没有），其余都没有代码检查。分区会话没有指定权限模式，Claude 适配器缺省使用 `bypassPermissions`（可用 `ALADUO_PERMISSION_MODE` 改），会话里有 `Bash`、`Write`、`Edit`，就能写操作系统用户有权限的任何路径（confirmed，否定性证据：运行时不校验分区会话的写入路径）；Codex 会话的沙箱设置见第 3.7 节。

### 11.5 出厂初始化、.gitignore 与分区退休

daemon 每次启动都由 `initializeRuntime (pkt)` 做一遍初始化，重复执行结果相同：内核目录为空时复制全部出厂文件，内核已有内容时只补缺失文件，不覆盖已存在的文件；另外三处每次启动都会执行：覆盖刷新 `DUODUO.md`，给内核 `.gitignore` 补上缺失的模板条目（没有缺失时不写），对退休名单中仍启用的分区关闭调度（每个分区至多一次）。

**初始化顺序。**初始化函数依次：把旧格式的会话注册目录 `var/registry/sessions/` 补写进各会话状态文件后归档（`archiveLegacyRegistrySessionsDir (RTe)`）；创建运行时目录（包括 `var/cadence/`），把 `run/` 目录权限设为 0700；迁移旧格式的 job 会话键；从出厂目录复制文件到内核；把出厂目录 `var/` 下（含顶层和各级子目录）的每个 `DUODUO.md` 复制到 `~/.aladuo/var/` 的对应位置，每次覆盖（`refreshBootstrapDuoduoMdFiles (dkt)`）；创建 memory 与 subconscious 的各级目录、分区状态目录和内核的 `.claude/` 目录；轮转表与记忆板不存在时分别写入空模板和空文件；退休分区；确保内核是 git 仓库并同步 `.gitignore`；为每个分区编译 Codex 子代理定义；最后在 daemon 状态文件不存在时写入初始状态（confirmed；调用顺序见 `initializeRuntime (pkt)`，每一步的实现函数列在证据表）。

**只补缺失。**出厂目录默认是 npm 包内的 `bootstrap/`，可用 `ALADUO_BOOTSTRAP_DIR` 改（`resolveRuntimePaths (uv)`）。复制由 `copyBootstrapIntoKernel (fkt)` 完成：出厂目录不存在、或内核目录与出厂目录是同一路径时不复制；复制时跳过出厂目录顶层的 `var/`、`roles/` 两个目录以及 `meta-prompt.md`、`dashboard.html` 两个文件：面板页面每次从出厂目录读取；身份提示和 v0.8.7 加入的角色提示 `roles/main.md`、`roles/member.md` 按第 2.1 节的规则经 `ALADUO_META_PROMPT_PATH` 或 `ALADUO_BOOTSTRAP_DIR` 定位（`resolveRolePromptText (cH)`），三者都不进内核。内核目录为空时整棵复制；内核已有内容时递归复制，目标文件已存在就跳过。只有 `NODE_ENV=development` 时规则不同：`memory/` 与 `config/` 仍只补缺失，其余目录和顶层文件每次覆盖复制。因此 npm 升级不会覆盖内核里已有的分区提示词、记忆板或配置，上游对分区提示词的修改需要人工执行 `skills/duoduo-runtime-admin` 技能里的 subconscious-refresh 流程才能进入内核（confirmed；上游技能 `skills/duoduo-runtime-admin/SKILL.md` 原文同样写明 install merges missing files only）。

**.gitignore。**`ensureKernelGitRepo (w0e)` 先判断内核目录是不是某个 git 仓库的顶层（`git rev-parse --show-toplevel` 的输出与内核目录的真实路径相同）。不是时执行 `git init`，写入 `.gitignore` 模板，`git add .` 后以 "memory: genesis" 为说明提交第一个 commit；已经是仓库时，由 `mergeKernelGitignoreEntries (L_t)` 把模板中非注释、非空的行里 `.gitignore` 还没有的逐行追加到末尾，不删除、不改动已有的行，没有要追加的行时不写文件。模板定义在 `initKernelGitModule (hJ)` 里，条目是 `memory/state/`、`memory/fragments/`、`memory/effectiveness/`、`subconscious/inbox/`、`.claude/`、`*.tmp`、`CLAUDE.local.md`、`config/runtime.md`，第一行注释是 "# Runtime state (not part of cognitive evolution)"，`config/runtime.md` 前另有一行注释说明模型配置可能含有凭据形态的值（confirmed）。

**Codex 子代理定义。**`generatePartitionCodexAgents (ikt)` 把分区目录下 `.claude/agents/*.md` 编译成 `.codex/agents/<名字>.toml`：内容不变时跳过，源文件已不存在时删除对应的 `.toml`。出厂的四个分区目录只含 `CLAUDE.md`，默认安装下这一步不产生文件（confirmed）。

**分区退休。**`initPartitionRetirementModule (_Te)` 的常量列出两个出厂目录中没有的分区名，用于关闭旧安装里残留的同名分区：`memory-weaver`（要求仍持有有效契约）与 `cadence-executor`（要求仍没有契约）。名单上的每一条都交给 `retirePartitionOnce (Jkt)`，它依次检查（confirmed）：

1. 目录不存在，跳过；
2. frontmatter 读不出，记告警并跳过（`unreadable`）；
3. 契约状态与上面的要求不符，判定这个同名目录已被用户改作他用，不做任何修改（`not-self-identified`）；
4. `~/.aladuo/var/meta/partitions/<分区名>.retired` 标记已存在，跳过；若用户事后又把它启用，只记一条说明"退休只执行一次"的日志；
5. `schedule.enabled` 不是 `true`，跳过，也不写标记。

全部通过后写入标记文件（内容是包版本和退休时间），再把该分区 `CLAUDE.md` 的 `schedule.enabled` 改为 `false`，正文保持不变。退休不删除分区目录，也不动 git 历史；手工把 `enabled` 改回 `true` 后运行时不会再改第二次。退休的 `memory-weaver` 仍在记忆信号的候选分区列表里，但没有任何检查步以它为目标；退休后它的契约状态带着 `enabled: false`，在判断整次记忆检查是否值得运行时也不算消费者（第 12.2 节）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 心跳周期默认 2,220,000 毫秒，环境变量可改，非整数或小于 1000 时告警并用默认值 | `yRt("ALADUO_CADENCE_INTERVAL_MS", 222e4, 1e3)`（`main`）；`"[pid0] invalid env integer, using fallback"`（`readEnvIntegerOrFallback`） | confirmed |
| 定时器回调先广播 `cadence.tick`，再检查维护的重入标志 | `h.emit("cadence.tick"), T`（`main`）；`"[pid0] cadence tick skipped: still processing previous tick"`（`main`） | confirmed |
| `cadence.tick` 有两个订阅者：后台分区调度器与出站投递管理器 | `n.on("cadence.tick", U)`（`createMetaSession`）；`n.on("cadence.tick", c)`（`createOutboxDeliveryManager`） | confirmed |
| 维护四步：记忆检查、清理已归档会话残留、写 `system.cadence_tick`、推进 `jobs` 消费进度并写 `last_tick` | `await n(e, Date.now())`（`runCadenceTick`）；`"[cadence] tombstoned-session housekeeping sweep failed (non-fatal)"`（`runCadenceTick`）；`type: "system.cadence_tick"`（`runCadenceTick`）；`await ll(e, "jobs", n.id, new Date(n.ts))`（`runCadenceTick`）；`last_tick: n.ts`（`runCadenceTick`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 04-cadence） |
| 清理只删已归档会话中非 pending 的出站记录与重放日志 | `s.status !== "pending" && $o(e, s.session_key)`（`sweepTombstonedSessionRecords`） | confirmed |
| `system.status` 报告心跳、轮转表当前一轮与记忆检查状态；报告的周期不经下限校验 | `mode: R?.cadence?.mode ?? "unknown"`（`createDaemon`）；`mode: "layered"`（`buildInitialStatus`）；`last_tick: R?.cadence?.last_tick ?? null`（`createDaemon`）；`done: ke.done`（`createDaemon`）；`memory_check: wJ(g)`（`createDaemon`）；`parseInt(process.env.ALADUO_CADENCE_INTERVAL_MS ?? "2220000", 10) \|\| 222e4`（`createDaemon`） | confirmed |
| 调度器自带重入与停机检查，独立于 `main` 的标志 | `"[meta-session] skipping tick"`（`createMetaSession`） | confirmed |
| 活动指纹由三个记忆目录的最新 mtime 与最新外部事件 id 组成，不含记忆板、收件箱与轮转表，不变则跳过整次心跳 | `Promise.all([BN(t.memoryFragmentsDir), BN(t.memoryEntitiesDir), BN(t.memoryTopicsDir), nRt(t)])`（`createMetaSession`）；`readNewestMtimeRecursive (BN)`；`"[meta-session] activity gate: skipping tick (fingerprint unchanged)"`（`createMetaSession`） | confirmed；在v0.8.4 的还原 daemon 上实测（场景 04-cadence） |
| 外部事件指来源不属六个内部来源的事件，只查最新一天的日志文件；内部来源集合由共享数组建成，`spine.record` 用同一数组拒绝内部来源 | `vy = new Set(nh)`（`initGapSpanModule`）；`o && !vy.has(o) && typeof i.id == "string"`（`readLatestExternalEventId`）；`is one of duoduo's internal sources`（`checkReservedRecordSource`） | confirmed（六个来源名 cadence、meta、system、runner、route、gateway 写在一个尚无真名的模块初始化器的数组字面量里，静态阅读） |
| 指纹取 sha256 前 16 个十六进制字符，出错时清空 | `digest("hex").slice(0, 16)`（`hashActivityFingerprint`）；`je("[meta-session] tick error:", A), x = null`（`createMetaSession`） | confirmed |
| 冷却按进程内的心跳计数判断，退避中的分区被跳过 | `isPartitionBackedOff (UW)`；`Math.max(0, X.schedule.cooldown_ticks)`（`createMetaSession`） | confirmed |
| 退避：成功与 invalid_output 不退避；超时第三次起、报错第二次起按心跳周期线性推迟，上限 2 小时和 4 小时 | `computePartitionBackoffUntil (qW)`；`if (t <= 2) return null`（`computePartitionBackoffUntil`）；`Math.min(t * 2 * i, nyt)`（`computePartitionBackoffUntil`）；`tyt = 72e5, nyt = 144e5, _y = 222e4`（`initPartitionRunStateModule`） | confirmed |
| 连续失败次数合计所有非成功结果，成功清零；调度器把心跳周期传给退避计算 | `Ke = te === "success" ? 0 : He.consecutive_failures + 1`（`createMetaSession`）；`g = e.cadenceIntervalMs ?? _y`（`createMetaSession`） | confirmed |
| 分区状态文件放在运行时目录 `var/meta/partitions/`，五个字段 | `Lt.join(q, "partitions")`（`resolveRuntimePaths`）；`consecutive_failures: 0`（`initPartitionRunStateModule`）；`writePartitionRunState (zW)` | confirmed |
| 同一次心跳追加运行分区的条件：第一次选择选中了分区（引擎不可用时也返回分区名）、活跃会话不超过一个、默认最多两个 | `r.activeCount() <= 1`（`createMetaSession`）；`h = e.maxPartitionsPerIdleTick ?? 2`（`createMetaSession`）；`"[meta-session] partition skipped: requested runtime unavailable"`（`createMetaSession`） | confirmed |
| 分区是 `subconscious/` 下含 `CLAUDE.md` 的目录，`inbox` 除外，按名字排序 | `i.isDirectory() && !TJ.has(i.name)`（`loadSubconsciousPartitions`）；`TJ = new Set(["inbox"])`（`initSubconsciousPlaylistModule`） | confirmed |
| frontmatter 的 schedule 默认值与可读字段；不认识的 runtime 与 void 记为拒绝理由并告警，分区仍加载；非法 model、effort 被忽略 | `max_duration_ms: 6e4`（`initSubconsciousPlaylistModule`）；`Partition "${e}"`（`parsePartitionDefinition`）；`[playlist] ${c}`（`parsePartitionDefinition`）；`runtimeRefusal: c`（`parsePartitionDefinition`）；`has invalid effort frontmatter; ignoring it`（`parsePartitionDefinition`） | confirmed |
| 出厂四个分区的调度参数与 consumes，均未指定 runtime | — | confirmed（提示词原文：`subconscious/gradient-distiller/CLAUDE.md` 等四个文件的 frontmatter，与包内 `bootstrap/subconscious/` 逐字节一致） |
| 轮转表只解析 `## Current Round`，运行后勾选并写 History，整轮完成后用启用的分区重建 | `rebuildPlaylistRound (pEe)`；`i.trim() === "## Current Round"`（`parsePlaylistCurrentRound`）；`executed=${t}`（`markPlaylistItemExecuted`）；`"[playlist] all partitions are disabled, meta-session will idle"`（`rebuildPlaylistRound`） | confirmed |
| 停用或已删除的轮转表项被勾掉后继续选择，勾不掉时停止 | `"[meta-session] stale playlist item did not advance"`（`createMetaSession`） | confirmed |
| 引擎选择与模型、力度的回退顺序：frontmatter 优先，其次只读全局层 | `resolveDefaultRuntime (co)`；`requestedRuntime: A ?? null`（`createMetaSession`）；`ae = A.effort ?? F.runtimeEfforts?.[G]?.effort`（`createMetaSession`） | confirmed |
| runtime 被拒绝（含 agy 上的 `prompt_mode: override`）时写 `runtime_refused` 错误，引擎不可用时写 `runtime_unavailable` 错误，两者都勾掉轮转表项、按报错退避，不换引擎 | `if (A.runtimeRefusal) return await D(A.runtimeRefusal, "runtime_refused");`（`createMetaSession`）；`if (_c(G, A.prompt_mode)) return await D(Ua, "runtime_refused");`（`createMetaSession`）；`} else if (G === "agy") {`（`createMetaSession`）；`D = async (fe, ze = "runtime_unavailable") => {`（`createMetaSession`）；`error: ze === "runtime_refused" ? fe`（`createMetaSession`）；`if (G === "claude" && !o && L) return await D(L)`（`createMetaSession`）；`pi partition has no model`（`createMetaSession`）；`backoff_until: qW("error", tn.consecutive_failures + 1, tr, g)`（`createMetaSession`） | confirmed |
| 提示词由正文、`### Partition` 块、运行上下文和收件箱四段组成，作为用户消息发送 | `### Partition`（`createMetaSession`）；`prompt: G === "pi" ? tn : aC(tn)`（`createMetaSession`） | confirmed |
| 系统提示按引擎分：Grok 与 agy 另生成并使用 `prompt_mode`；Claude 不传、由适配器按环境变量补预设与身份提示；Codex 适配器不带会话配置，developer instructions 只是列出动态工具名的提醒；pi 不传，pi 进程收到空的 `system_prompt` | `prompt_mode: A.prompt_mode ?? "append"`（`createMetaSession`）；`G === "grok" || G === "agy" ? fS({`（`createMetaSession`）；`systemPrompt: pi`（`createMetaSession`）；`preset: "claude_code"`（`createAgentSdkAdapter`）；`l = e.codexAdapterFactory ?? (() => CS({`（`createMetaSession`）；`S && (W.developerInstructions = S)`（`createCodexAppServerAdapter`）；`"<duoduo-reminder>"`（`buildDeveloperInstructions`）；`buildPiSystemPromptSpec (jxt)`；`system_prompt: l`（`createPiWorkerAdapter`） | confirmed（pi 进程只在 mode 为 "override" 时替换系统提示依据 pi-worker.js 字面量；pi 库的缺省系统提示内容未核对） |
| 运行上下文列出时间、活跃会话数、各类绝对路径与 Spine CLI 前缀 | `Spine CLI: ${e.cliEntryPath} spine`（`renderPartitionRuntimeContext`）；`"### Key Paths"`（`renderPartitionRuntimeContext`） | confirmed |
| 分区会话不保存历史；设置来源、额外目录、关闭额外目录 `CLAUDE.md` 自动加载与保持输入通道四项只由 Claude 适配器读取；pi 分区的会话上下文为 system | `persistSession: !1`（`createMetaSession`）；`settingSources: ["user", "project"]`（`createMetaSession`）；`additionalDirectories: [t.memoryDir]`（`createMetaSession`）；`t.additionalDirectories !== void 0 && (r.additionalDirectories = t.additionalDirectories)`（`createAgentSdkAdapter`）；`CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD`（`createAgentSdkAdapter`）；`session_context_kind: "system"`（`createMetaSession`） | confirmed（否定性证据：`createCodexAppServerAdapter`、`createGrokAcpAdapter` 与 `createAgyAcpAdapter` 体内没有 `settingSources`、`additionalDirectories`、`autoloadAdditionalDirectoryClaudeMd`、`holdInputOpenForBackgroundAgents`） |
| 自操作工具的提供方式按引擎分：Claude 经 `mcpServers`，Grok 与 agy 经会话 MCP 描述（`/mcp` 端点，`meta` 上下文、深度 0），Codex 经 aladuo 命名空间的动态工具 | `aladuo: tr`（`createMetaSession`）；`sessionContextKind: "meta",`（`createMetaSession`）；`notifyDepth: 0,`（`createMetaSession`）；`sessionKind: "partition",`（`createMetaSession`）；`dynamicTools: BD({`（`createMetaSession`）；`XC = "aladuo"`（`ALADUO_TOOL_NAMESPACE`） | confirmed |
| 超时中止，此后不再写工具事件；迟到的错误只记日志，迟到的正常结果被丢弃 | `w = Math.max(1, A.schedule.max_duration_ms)`（`createMetaSession`）；`Ae \|\| (xo.type === "tool_use"`（`createMetaSession`）；`"[meta-session] late sdk completion after timeout"`（`createMetaSession`） | confirmed |
| 空输出记为 `(no output)`；gradient-distiller 与 intuition-weaver 两个分区的空输出判为 invalid_output | `normalizePartitionOutputText (pCe)`；`"(no output)"`（`detectEmptyRequiredPartitionOutput`）；`X0t = new Set(["gradient-distiller", "intuition-weaver"])`（`initMetaSessionModule`）；`te = Q0t(A.name, fe) ? "invalid_output" : "success"`（`createMetaSession`） | confirmed |
| 工具调用、结果与最终结果写入事件日志并推进 `meta_session` 消费进度，用量记录按 `meta:subconscious:<分区名>` 记账，可经 `usage.get` 按会话键查询 | `appendPartitionToolEvent (eRt)`；`type: "agent.tool_result"`（`appendPartitionToolEvent`）；`tick_type: "subconscious"`（`createMetaSession`）；`output_preview: Z?.text?.slice(0, 400)`（`createMetaSession`）；`ll(t, "meta_session", Be.id`（`createMetaSession`）；`${s}:${A.name}`（`createMetaSession`）；`O.method === "usage.get"`（`createDaemon`）；`readDrainRecords (ng)` | confirmed |
| 调度器在状态文件里记录 starting、ok、down，经 `system.status` 报告；心跳异常时写 `stage: "tick"` 错误 | `meta_session: "starting"`（`createMetaSession`）；`meta_session: "down"`（`createMetaSession`）；`stage: "tick"`（`createMetaSession`）；`meta_session: R?.health?.meta_session ?? "down"`（`createDaemon`） | confirmed |
| 后台分区总纲经 Claude Code 的 `CLAUDE.md` 加载进入 Claude 分区会话 | — | 未证实推测（加载规则在 Claude Code 内，bundle 只传 `settingSources`；未在运行中的实例上核对） |
| 运行时收件箱位于 `var/subconscious/<分区名>/inbox/`，任务单从旧到新列出，处理完删除即确认 | `"subconscious", t, "inbox"`（`partitionInboxDirFromVar`）；`u.name.endsWith(".pending") \|\| u.name.endsWith(".json")`（`readPartitionInboxEntries`）；`"Messages addressed to this partition, oldest first. After processing each item, delete the corresponding file from this inbox directory to ack it."`（`renderPartitionInboxSection`） | confirmed |
| `var/cadence/` 只在初始化时创建 | `e.cadenceDir`（`initializeRuntime`） | confirmed（否定性证据：bundle 中 `cadenceDir` 只出现在路径解析与这一处创建） |
| 契约解析的五种状态，未写版本的 consumes 补 `.v1` | `state: "self-id-mismatch"`（`readPartitionContract`）；`normalizeSignalKindVersion (wEe)`；`/\.v\d+$/.test(t)`（`normalizeSignalKindVersion`） | confirmed |
| 契约过滤的六个拒绝原因，无契约与解析失败在 flagFallback 为真时放行 | `return t.consumes.has(e) ? null : "kind-not-consumed"`（`enforceContractGate`）；`return n ? null : "no-contract"`（`enforceContractGate`） | confirmed |
| 同一次检查内按分区缓存契约 | `getCachedPartitionContract (HO)`；`e.contracts.set(t, n)`（`getCachedPartitionContract`） | confirmed |
| 契约过滤的四个调用点：投递、收件箱清理、是否运行检查、能否遗忘 | `let s = JO(r.kind, HO(t, r.partition), t.flagFallback)`（`postMemorySignalsToInboxes`）；`JO(o.kind, HO(n, o.partition), n.flagFallback) !== null`（`reconcileMemorySignalInboxes`）；`t.some(i => JO(i, r, e.flagFallback) === null)`（`hasAnyMemorySignalConsumer`）；`JO(Vn.ORPHAN_NEWBORN, HO(e, t), e.flagFallback) === null`（`isOrphanWarningDeliverable`） | confirmed |
| 分区的内置工具集是六个核心工具加 `claude.tools`，Claude 适配器把它设为 SDK 的内置工具集；Claude 核心工具表有十五项 | `aH = ["Bash", "Read", "Write", "Edit", "Grep", "Glob"]`（`initAgentSdkAdapterModule`）；`[...new Set([...aH, ...A.claudeTools ?? []])]`（`createMetaSession`）；`[claude-sdk] built-in tool surface`（`createAgentSdkAdapter`）；`CLAUDE_CORE_TOOLS (Mg)` | confirmed |
| 白名单只在 Claude 上生效：Codex 内置工具不能禁用；Grok 与 agy 按会话种类使用自己的限制；pi 适配器记一条日志后忽略 `tools` | `"[codex-adapter] disallowedTools ignored — Codex built-in tools cannot be disabled"`（`createCodexAppServerAdapter`）；`agentProfile: s`（`createGrokAcpAdapter`）；`s = fSe(o),`（`createGrokAcpAdapter`）；`"pi adapter: RunInput.tools carries the claude builtin surface — ignored on pi (§3 no-op table)"`（`createPiWorkerAdapter`） | confirmed（否定性证据：`createCodexAppServerAdapter (CS)`、`createGrokAcpAdapter (NS)` 与 `createAgyAcpAdapter (MS)` 体内没有对运行参数 `tools` 的读取） |
| Grok 分区另禁用 `Task`，hook 拒绝 `spawn_subagent`；agy 分区的代理文件不带 `invoke_subagent`、`send_message`、`helper` 与 jobs 服务器 | `disallowedTools: [...e === "session" ? N6 : dSe]`（`grokAgentProfile`）；`N6 = ["CreateGoal", "UpdateGoal"], dSe = [...N6, "Task"];`（`initGrokAcpRuntimeModule`）；`e === "partition" && r === bmt ? {`（`decideGrokToolGate`）；`subagent: "Subagents are not available in subconscious partitions. Do the work in this turn."`（`initGrokAcpRuntimeModule`）；`Omt = kSe.filter(e => e !== "invoke_subagent" && e !== "send_message")`（`initAgyAcpRuntimeModule`）；`description: "duoduo subconscious partition agent."`（`writeAgyAgentDefinitions`）；`l = s && a ? s.registry.mint(s.factory, B6) : void 0,`（`createAgyAcpAdapter`） | confirmed（静态阅读，未在运行的 Grok 或 agy 上实测） |
| Claude、Codex、Grok、agy 分区会话的自操作工具里没有 ManageJob（MCP 服务器与 Codex 动态工具两条路径）；pi 分区以 system 上下文运行、能调用 ManageJob；控制面另有 `job.create` | `t.sessionContextKind === "meta" \|\| t.sessionContextKind === "system"`（`createAladuoMcpServer`）；`i = e.sessionContextKind === "meta" \|\| e.sessionContextKind === "system"`（`buildCodexDynamicTools`）；`session_context_kind: "system"`（`createMetaSession`）；`O.method === "job.create"`（`createDaemon`） | confirmed（pi-worker 注册 ManageJob 不看上下文为 pi-worker.js 静态阅读，见 4.1 证据表；分区会话经 socket 调用 `job.create` 为未证实推测） |
| 分区会话缺省以 bypassPermissions 运行 | `t.permissionMode ?? process.env.ALADUO_PERMISSION_MODE ?? "bypassPermissions"`（`createAgentSdkAdapter`） | confirmed（`createMetaSession` 的运行参数里没有 `permissionMode`） |
| 初始化先归档旧会话注册目录，再按固定顺序迁移 job 会话键、复制出厂文件、刷新 DUODUO.md、写模板、退休、同步 git 与编译 Codex 子代理 | `archived legacy var/registry/sessions/`（`archiveLegacyRegistrySessionsDir`）；`await gr.chmod(e.runDir, 448), await pTe(e), await sxt(e, t), await oxt(e)`（`initializeRuntime`）；`await Gq(e.subconsciousPlaylistPath, txt), await Gq(e.memoryBroadcastPath, nxt), await yTe(e), await lTe(e.kernelDir), await uxt(e)`（`initializeRuntime`）；`migrateLegacyJobSessionKeys (pTe)`；`generateAllPartitionCodexAgents (mkt)` | confirmed |
| 出厂 `var/` 下每个 `DUODUO.md` 每次覆盖复制到运行时 `var/` 的对应位置 | `refreshBootstrapDuoduoMdFiles (dkt)`；`s.name === "DUODUO.md"`（`refreshBootstrapDuoduoMdFiles`） | confirmed |
| 出厂目录默认是包内 `bootstrap/`；同一路径时不复制；跳过顶层 `var`、`roles`、`meta-prompt.md`、`dashboard.html`；空内核整棵复制，否则只补缺失；`NODE_ENV=development` 时 memory、config 以外覆盖复制；面板页面从出厂目录读取 | `t.ALADUO_BOOTSTRAP_DIR ?? St.join(Nce, "bootstrap")`（`resolveRuntimePaths`）；`fi.resolve(e.kernelDir)`（`copyBootstrapIntoKernel`）；`AG = new Set(["var", "roles"]), NG = new Set(["meta-prompt.md", "dashboard.html"])`（`initRuntimeInitializationModule`）；`await lkt(e.kernelDir)`（`copyBootstrapIntoKernel`）；`copyDirTreeMissingOnly (MG)`；`t.NODE_ENV === "development"`（`copyBootstrapIntoKernel`）；`ckt = new Set(["memory", "config"])`（`initRuntimeInitializationModule`）；`Oi.join(g.bootstrapDir, "dashboard.html")`（`createDaemon`） | confirmed（"只补缺失"另有上游技能原文支撑） |
| 内核不是 git 仓库顶层时 `git init`、写模板并提交 genesis；已是仓库时只追加模板里缺失的非注释行 | `"--show-toplevel"`（`isKernelGitToplevel`）；`"memory: genesis"`（`ensureKernelGitRepo`）；`"[memory-git] merged .gitignore entries"`（`mergeKernelGitignoreEntries`）；`!e.startsWith("#")`（`initKernelGitModule`）；`Model-profile config can embed credential-shaped values`（`initKernelGitModule`） | confirmed |
| Codex 子代理编译：内容不变跳过，源文件删除时删除生成物 | `sa.join(e, ".codex", "agents")`（`generatePartitionCodexAgents`）；`t.removeStale !== !1`（`generatePartitionCodexAgents`） | confirmed |
| 退休名单两条，各带自我识别要求；标记文件扩展名 `.retired` | `name: "memory-weaver"`（`initPartitionRetirementModule`）；`selfId: "contract-absent"`（`initPartitionRetirementModule`）；`Wkt = ".retired"`（`initPartitionRetirementModule`） | confirmed |
| 退休逐项检查，只改 `schedule.enabled` 一次，不删目录 | `retireListedPartitions (yTe)`；`i("not-self-identified")`（`retirePartitionOnce`）；`(the retirement runs once)`（`retirePartitionOnce`）；`return i("not-enabled")`（`retirePartitionOnce`）；`enabled: !1`（`retirePartitionOnce`） | confirmed |
| 分区可改与禁止触碰的范围、大文件读取规则只写在提示词里 | — | confirmed（提示词原文：`subconscious/CLAUDE.md` 的 What I Can Change About Myself 与 Large File Guard 两节） |

## 12 记忆系统

运行时以记忆板 `memory/CLAUDE.md` 为根，沿 `[[slug]]` 链接计算可达性，把 topics 下到达不了的节点判为孤儿。每次心跳的只读检查测量记忆目录，每类信号至多发一张任务单（孤儿新生节点每个一张），只投给契约放行的分区（check 开关打开时，没有契约的分区也放行，见 11.4）。运行时唯一删除记忆文件的动作是默认关闭的遗忘 GC，它用 git rm 删除，只删已提交过且没有本地修改的文件，所以被删的文件都能从 git 历史恢复；默认布局下它自己的提交会失败，删除停在暂存区（12.3）。记忆内容本身由后台分区里的模型修改，出厂分工是 gradient-distiller 写证据碎片，intuition-weaver 改记忆板、效果记录和实体档案。前三点由代码实现，第四点主要由提示词规定，本节依次给出证据。记忆板哈希与指令指纹见第 13 节，心跳如何调用记忆检查见第 11.1 节。

### 12.1 以记忆板为根的可达性

"一条记忆还有没有用"在代码里被表示成一个图可达性问题：从记忆板出发沿 `[[slug]]` 链接能到达的 topics 节点算在用，到达不了的算孤儿。是否可达只由链接决定，不看时间戳和访问次数，也不需要理解内容，所以运行时可以在不调用模型的情况下每次心跳重新计算；修改时间只用来给孤儿区分状态。

**目录。**`resolveMemoryDirs ($i)` 定义的记忆目录只有五项：memory 根目录、记忆板文件 `CLAUDE.md`、`entities/`（实体档案）、`topics/`（规则节点与主题档案，lesson-、groove- 前缀的是规则节点）、`effectiveness/`（每行记忆的效果记录）。`fragments/`（证据碎片）和 `state/` 由 `resolveRuntimePaths (uv)` 另外定义，不属于这张图（confirmed）。其中 `state/` 只在初始化时创建，bundle 中没有代码读写它（confirmed，否定性证据：`memoryStateDir` 只出现在路径解析与初始化两处）。

**链接。**`scanWikiLinkOccurrences (gp)` 是手写的扫描器：遇到 `[[` 后找第一个 `]`，只有紧跟着第二个 `]` 时才算一个链接，空 slug 丢弃；`resolveMemoryLinkTargets (yp)` 去重并排序（confirmed）。

**可达集。**`walkReachableMemory (td)` 以记忆板上的链接为种子做广度优先搜索，直到不再有新 slug；含斜杠、反斜杠、NUL 或等于 `.`、`..` 的 slug 被丢弃。每个 slug 的正文由 `createMemorySlugReader (ed)` 读出：`topics/<slug>.md` 与 `entities/<slug>.md` 两个文件，只有其中至少一个存在时才追加 `effectiveness/<slug>.md`。所以效果记录里的链接能延伸可达集，但单独一个效果记录不能让它的 slug 成为有正文的节点（confirmed）。

**孤儿与三种状态。**`computeOrphanTopicNodes (U_t)` 只把 `topics/` 下的文件当作候选：在可达集里的保留，其余每个记下修改时间、入度和引用者清单；入度统计 entities 与 topics 文件里指向它的链接（不计自链接，也不计记忆板），引用者清单按字符串匹配列出正文里含有 `[[<slug>]]` 的记忆板与 entities、topics 文件（不含它自己），供 ISLAND 任务单使用（12.2）。memory 目录或记忆板文件不存在时直接返回"缺失"，不产生任何孤儿状态；实体档案从不成为孤儿候选（confirmed）。随后每个孤儿被分成三种状态，判定顺序是 `o.indeg >= 1 ? "ISLAND" : s < r ? "NEWBORN" : "STALE"`（`detectOrphanMemory`）：

| 状态 | 条件 | 含义 |
|---|---|---|
| ISLAND | 入度至少为 1 | 被别的档案引用，但记忆板到达不了 |
| NEWBORN | 入度为 0，且距修改时间不足 48 小时 | 刚写出来、可能还没来得及接进记忆板 |
| STALE | 入度为 0，且至少 48 小时未修改，或修改时间读不到 | 旧而且没有任何引用 |

48 小时是 `newbornHours` 缺省时的值，常量与小时换算都在 `initOrphanMemoryModule ($0e)`（confirmed）。

### 12.2 只读检查与任务单

`runMemoryCheckTick (J_t)` 每次心跳运行一次，它只读 memory 目录，不修改其中任何文件（12.3 的遗忘 GC 除外）；它的产出是写进运行时收件箱 `~/.aladuo/var/subconscious/<分区名>/inbox/` 的 `.pending` 任务单，交给分区会话里的模型处理。任务单正文写明触发条件和要求的动作，多数点名具体的行、文件或事件区间；fold-gap 例外，它不点名任何一行，由 intuition-weaver 自己找过期的行（12.4）。在v0.8.4 的还原 daemon 上实测（场景 04-cadence），三次心跳前后 memory 下所有文件的哈希都没有变；第一次心跳只向 intuition-weaver 投递了 `activation-report.md.pending`，并由 `reconcileMemorySignalInboxes (FEe)` 写了快照文件 `.memory-signals.json`，第二、三次把它记为 withheld，原因为 `already-pending`（confirmed；这次 memory 目录几乎为空，所以"只读"一点的运行证据较弱）。

**开关与前置判断。**`resolveMemoryCheckFlags (vJ)` 读两个实验开关：`ALADUO_EXP_MEMORY_CHECK` 为 check，`ALADUO_EXP_MEMORY_FORGET` 只有在 check 也打开时才生效；只设了后者时每次心跳记一条错误日志说明遗忘已被禁用（confirmed）。check 开关不是记忆检查的总开关，它只作为契约过滤的 flagFallback，决定没有契约或契约解析失败的分区能否收到信号（第 11.4 节）。检查开始前，`hasAnyMemorySignalConsumer (zEe)` 对候选分区列表（pattern-tracker、gradient-distiller、intuition-weaver、memory-weaver）逐个问契约过滤"十二类信号里有没有任何一类放行"；一个都没有并且遗忘也关着时，整次检查直接返回（confirmed）。所有检查步的目标分区都写死为 pattern-tracker、gradient-distiller、intuition-weaver 三者之一，memory-committer 和已退休的 memory-weaver 不是任何任务单的目标；候选列表只决定两件事：上面这项判断问哪些分区，以及收件箱清理为哪些收件箱维护快照（confirmed）。出厂的三个信号消费分区都带有效契约，所以默认安装下两个开关都关着，检查仍然每次心跳运行并投递任务单，关掉的只是遗忘 GC。两个开关的当前值和每个分区的契约状态经 `system.status` 报告（第 11.1 节）。

**执行顺序。**检查按固定顺序运行各子步，每一步都包在 `runMemoryCheckSubStep (bJ)` 的 try/catch 里，一步失败不影响其余各步；外层 `runReadAuditedMemoryCheckStep (ia)` 另外统计这一步有没有遇到读不出（不是"不存在"）的路径。顺序是：`orphan-states` 先算出孤儿状态；契约过滤至少放行一类信号时，再依次运行 board-lint、entity-lint、node-lint、gap-lint、fold-lint、broadcast-budget、broadcast-lint、broadcast-flatten、activation-lint、orphan-newborn-island；这些步全部成功、没有读不出的路径、并且孤儿状态算出来了，才运行最后的 `inbox-sync`；activation-lint 算出的比值非空时，`recordTelemetryMetric (fs)` 把它写成一条名为 `memory_activation_loss` 的指标记录，以一行 JSON 追加到运行时目录 `var/telemetry/` 下按记录时间戳选定的文件，写入失败被忽略；环境变量 `ALADUO_TELEMETRY_ENABLED` 设为 `0`、`false`、`no` 或 `off` 时不写，未设置时写；遗忘开关打开时最后运行 `orphan-forget`（12.3）（confirmed；文件名是记录时间的 UTC 日期加 `.jsonl` 这一点为未证实推测，生成文件名的函数仍没有真名）。

**信号类型与目标分区。**十二类信号的名字登记在 `initMemorySignalKindsModule (Wo)` 里，除 `scan-gap.v2` 外都是 `.v1`。目标分区在每个检查的代码里写死，只有 orphan-newborn 由 `routeContractDecision (gJ)` 按 slug 前缀二选一（confirmed）：

| 检查步 | 触发条件 | 信号 | 任务单文件名 | 目标分区 |
|---|---|---|---|---|
| board-lint | 记忆板链接到的 topics 节点有效果记录、类型是行为类、仍是 `# Pattern:` 旧格式；变弱且已裁定删除的不发 | revise.v1 | `<slug>.md.pending` | pattern-tracker |
| board-lint | 记忆板链接到的 slug 同时存在于 entities 与 topics，有效果记录且不是领域类 | merge.v1 | `merge-<slug>.md.pending` | intuition-weaver |
| entity-lint | 实体档案缺少 What it is now、Relationship、Open variables 三个小节中的任何一个；按体积与日期戳数量排序 | entity-converge.v1 | `entity-converge-<slug>.md.pending` | intuition-weaver |
| node-lint | lesson-、groove- 节点含 Condition、Procedure 以外的小节（groove 另允许 References），或超过 200 行；记忆板到达不了的另标 WASTED-COMPUTE | node-converge.v1 | `<类型>-<slug>.md.pending` | pattern-tracker |
| gap-lint | 事件日志里还有没交出去的外部事件时间段（见下文） | scan-gap.v2 | `scan-gap.md.pending` | gradient-distiller |
| fold-lint | fragments 下最新文件比 intuition-weaver 上次运行结束的时间新 | fold-gap.v1 | `fold-gap.md.pending` | intuition-weaver |
| broadcast-budget | 记忆板非空行超过 100，或某一行的有效字符超过 200（空白不计，每个 `[[…]]` 按一个字符计）；两个上限可用 `ALADUO_MEMORY_MAX_LINES`、`ALADUO_MEMORY_MAX_LINE_CHARS` 改 | claude-compress.v1 | `claude-compress.md.pending` | intuition-weaver |
| broadcast-lint | 记忆板上某个 `[[slug]]` 在 entities 与 topics 下都没有文件 | claude-lint.v1 | `claude-lint.md.pending` | intuition-weaver |
| broadcast-flatten | 记忆板里有 markdown 标题行（代码围栏内的不算） | claude-flatten.v1 | `claude-flatten.md.pending` | intuition-weaver |
| activation-lint | 记忆板文件存在（每次心跳都生成） | activation-report.v1 | `activation-report.md.pending` | intuition-weaver |
| orphan-newborn-island | 每个 NEWBORN 孤儿各一张 | orphan-newborn.v1 | `orphan-newborn-<slug>.md.pending` | lesson-、groove- 前缀的给 pattern-tracker，其余给 intuition-weaver |
| orphan-newborn-island | 存在 ISLAND 孤儿 | orphan-islands.v1 | `orphan-islands.md.pending` | intuition-weaver |

ISLAND 任务单的正文由 `renderOrphanIslandsBody (B_t)` 生成，逐个列出 slug、年龄、入度、activation 窗口内被前台读到的次数（activation-lint 这一步有结果时才有这一列）和引用者清单（12.1），要求分区逐个决定把节点接回记忆板可达的范围，还是确认它已无用并清理引用（confirmed）。

board-lint、entity-lint、node-lint 用常量 `yJ = 1`（`initMemoryCheckTickModule`）作为每类上限，按各自的排序只取最差的一条；其余各类的任务单文件名固定，每类每次心跳至多一张；只有 orphan-newborn 每个节点一张（confirmed）。entity-lint 排序用的日期戳计数由 `countDatedStampLines (yEe)` 算出，它数的是含有 2026 年日期的行数：正则只认 `2026-MM-DD` 与 `2026MMDD` 两种写法，后一种还要求月份在 01 到 09 之间，其他年份的日期不参与排序（confirmed）。

activation report 统计一段时间内前台工具调用读到了哪些 entities、topics 文件：它给出记忆板每一行指向的文件被读过几次、在窗口开始前就存在却一次都没被读过的文件数，以及被读过却不在可达集里的文件（最多列 10 个）；前台对记忆目录的写入单独计数，不算作"被读过"；算作写入的工具名是一个固定集合，覆盖各引擎的写文件工具，v0.9.0 加入了 agy 的 `write_file` 与 `edit_file`（`"strreplace", "write_file", "edit_file"`（`initActivationLintModule`））（confirmed）。窗口由 `scanActivationWindowTouches (d_t)` 计算：从今天（UTC 日期）往前逐日读取事件日志，含有 `channel.message` 事件的日子算一个交互日，累计满 30 个交互日为止，窗口内没有消息的日子同样读入；"前台工具调用"指同时含 `"agent.tool_use"` 与 `"kind":"runner"` 的日志行，即来源为 runner 的工具调用事件，"读到"指该事件的参数摘要 `input_summary` 里出现 memory 目录下 entities 或 topics 文件的绝对路径（confirmed）。

board-lint 的"已裁定删除"来自效果记录里的判定词：`buildBoardLintTarget (myt)` 调用 `parseUpdaterGuidanceVerdict (syt)`，后者只在 `updater guidance:` 这一行之后的 `- ` 列表项里找 PRESERVE、KEEP、REMOVE、REWRITE、SHARPEN、DROP；而 intuition-weaver 提示词给出的效果记录模板用的小节名是 `Board guidance:`。按出厂模板写出的效果记录，判定词解析结果为空，"变弱且已裁定删除的不发"这条排除不会生效，变弱的旧格式节点仍会收到 revise 任务单（confirmed，由解析函数与模板原文推出；实际写出的效果记录是否都按模板，未在运行中的实例上观测）。

**scan-gap 的交付方式。**gap-lint 与其他检查不同，它把事件日志切成时间段，每段只交出一次（confirmed，另注的除外）：

1. gradient-distiller 的收件箱里已有 `scan-gap.md.pending` 时什么都不做，所以同一时间最多一张 scan-gap 任务单。
2. 已交出的时间段记在运行时目录的 `var/memory/gap-handed-days.txt`，每行是一整天或 `日期[起,止]` 形式的区间（毫秒精度，UTC）。文件不存在时，`readOrSeedGapHandedDays (Vyt)` 把 `memory/fragments/` 下已有的日期目录名逐行写进这个文件，也就是把这些日子当作整天已交出；之后每交出一个区间就追加一行（confirmed）。
3. `runGapLint (Gyt)` 先看今天：今天还没交完、且今天最新一条外部交互事件已经过去至少一个心跳周期时，交出从上次交到的位置到这条事件之间的区间。交互事件指类型为 `channel.message`、`body.experience` 或 `external.record` 的事件，后两类是别的程序转述的对话记录（5.2）；区间里其他类型的外部事件不决定区间终点，但照样计入第 4 步的小时段。否则从昨天往前找最近一个还有未交区间的日子，交出它最后一段未交区间。
4. 区间里含外部事件的小时由 `mergeContiguousHourRanges (WEe)` 合并成连续的小时段；区间里没有外部事件时不发任务单，但仍把区间记为已交出。任务单真的写进收件箱后同样记为已交出；被契约过滤拒绝时不记，下次心跳重算。
5. 任务单正文由 `renderScanGapSignalBody (Wyt)` 生成：区间、小时段、日志文件路径，以及一段要求按事件逐条判断、写完删除任务单作为确认、没写出碎片也要确认的说明，与 gradient-distiller 提示词里的规定对应（12.4）。

这里的"外部事件"与活动指纹用的是同一个判定：来源不属于 `initGapSpanModule (rk)` 由共享数组建成的六个内部来源集合（第 11.2 节）。

**投递与清理。**`postMemorySignalsToInboxes (WO)` 逐条先过契约过滤（第 11.4 节），被拒的记入 withheld 并附原因；放行的用 `flag: "wx"` 写文件，同名文件已存在时不覆盖，记为 `already-pending`。所以分区没处理掉的任务单不会被重复投递，也不会被新内容覆盖；分区确认删除后，条件仍然成立时下一次心跳会再投一张（confirmed）。daemon 自己的调用从不带 `force` 参数，所以契约过滤与同名检查在自动投递时总是生效。`reconcileMemorySignalInboxes (FEe)` 在每个候选分区的收件箱里维护一份快照文件 `.memory-signals.json`，记录运行时投递过、现在仍可投递的任务单文件名；上一份快照里有、而这次检查已不再产出或契约已不再接收的任务单文件被删除。快照只管运行时投递的文件，`scan-gap.md.pending` 与分区自己放进收件箱的文件都不受影响（confirmed）。由此，只要清理这一步正常运行，收件箱里由运行时投递的任务单就与最近一次检查的选择结果一致：某条节点不再是最差的一条时，它的旧任务单会被撤回，换成新的最差节点（confirmed，由快照更新规则推出）。

### 12.3 遗忘 GC

运行时唯一会删除记忆文件的地方是孤儿遗忘，它受三项条件限制：两个实验开关同时打开，只删 STALE 孤儿，且只删"能收到孤儿新生警告"的节点；删除用 git rm 执行，只删已提交过且没有本地修改的文件，所以被删的文件都能从 git 历史恢复（confirmed）。默认布局下遗忘自己的提交会失败，删除停在暂存区，心跳日志也不报告这次遗忘（confirmed，在v0.8.4 的还原 daemon 上实测，见下文"执行"）。

**条件。**`orphan-forget` 只在 forget 开关生效时运行，也就是 `ALADUO_EXP_MEMORY_FORGET` 与 `ALADUO_EXP_MEMORY_CHECK` 都打开；两者缺省都是关闭。它遍历这次心跳算出的孤儿状态：非 STALE 的原样传下去（遗忘函数会再过滤掉），STALE 的要看 `isOrphanWarningDeliverable (UEe)`，即按 slug 前缀选出的目标分区（lesson-、groove- 给 pattern-tracker，其余给 intuition-weaver）此刻能否通过契约过滤收到 `orphan-newborn.v1`；收不到的记入 `sparedUnwarnable`，不删除（confirmed）。遗忘运行时 check 开关必然打开，契约过滤的 flagFallback 为真，所以目标分区没有契约或契约解析失败时也算能收到警告；只有分区不存在、自我标识不符、已停用、或有效契约未声明 `orphan-newborn.v1` 时，节点才记入 `sparedUnwarnable`（confirmed）。

代码只检查目标分区现在能否收到警告，并不记录某个节点是否真的收到过 NEWBORN 警告（confirmed，否定性证据：没有任何按节点记录已警告状态的文件或字段）。因此一个 topics 文件只要修改时间早于 48 小时、入度为 0、不在可达集里，并且已经被提交进内核的 git 仓库、没有本地修改，遗忘开关打开后的第一次心跳就会把它从工作区删除，不论它此前是否以 NEWBORN 状态出现过。例如带着原有时间戳复制进来、随后被 memory-committer 提交的文件就属于这种情况（memory-committer 提交 `memory/topics/**` 下的新文件，提示词原文）。

**执行。**`forgetMemoryEntry (R0e)` 以内核的 memory 目录为工作目录，只取 STALE 项，路径写成相对 memory 目录的 `topics/<slug>.md`；所在 git 仓库存在 `.git/index.lock` 时放弃这次遗忘；否则依次执行下面三条命令，commit 失败时再对同一组路径执行 `git reset --quiet` 与 `git checkout`（confirmed）：

```
git rm --ignore-unmatch -- <文件>
git diff --cached --name-only --diff-filter=D -- <文件>
git -c user.name=aladuo -c user.email=aladuo@local commit -m <说明> -- <第二条命令输出的路径>
```

`git rm` 只删除已在索引里的文件，`--ignore-unmatch` 让未跟踪的路径什么都不做，所以从未提交过的 STALE 文件不会被删除；批次中任一文件与最近一次提交的内容不一致（有未提交或已暂存的修改）时，`git rm` 整体失败，函数返回空列表，这次什么都不删。提交说明由 `formatForgetCommitMessage (xbt)` 生成，单个文件时是 "forget: <slug>, stale orphan never linked"（confirmed）。在v0.8.4 的还原 daemon 上实测（场景 06-forget-gc），批次里有一个文件带未提交的修改时，`git rm` 以 1 退出，两个文件都保留，日志只写 `forgotten: []`，之后每次心跳重复这次失败且不留日志；只剩一个从未提交过的 STALE 文件时，`git rm` 以 0 退出，`git diff --cached` 输出为空，函数在 commit 之前返回，文件保留。

提交这一步在默认布局下不会成功（confirmed）。`git diff --name-only` 输出相对仓库根的路径，后两条命令却按工作目录解析路径。初始化时内核目录本身被建成 git 仓库的顶层（11.5），memory 是它的子目录，所以第二条命令输出的是 `memory/topics/<slug>.md`，commit 在 memory 目录下把它解析成不存在的路径，报 pathspec 不匹配而失败；回滚用的 `git checkout` 同样失败，`git reset` 对不匹配的路径不做任何事。结果是文件已从工作区和索引删除，删除停在暂存区，函数返回空列表，心跳日志不报告这次遗忘，也不会出现 "forget: …" 提交。

在v0.8.4 的还原 daemon 上实测（场景 06-forget-gc，两个开关都打开，用 `GIT_TRACE2_EVENT` 记下 daemon 执行的每条 git 命令及退出码），调用依次经过 `routeContractDecision (gJ)`、`isOrphanWarningDeliverable (UEe)`、`forgetMemoryEntry (R0e)`、`resolveGitToplevelSync (bbt)` 与 `formatForgetCommitMessage (xbt)`；`git rm` 与 `git diff --cached` 以 0 退出，带路径的 commit 与回滚用的 checkout 都以 1 退出，git 报 "pathspec 'memory/topics/<slug>.md' did not match any file(s) known to git"，`git reset` 以 0 退出。结果是 `git status` 显示一项已暂存的删除，`git log` 里没有 "forget:" 提交，`[memory] check tick` 日志写 `forgotten: []`，没有任何错误日志。`.git/index.lock` 那条退出路径没有测。

暂存的删除会被之后任何一次不带路径参数的提交带进历史；出厂分区里做提交的是 memory-committer，它的提交范围包含 `memory/topics/**`（提示词原文），它是否在某次唤醒中带上这项删除，取决于会话当时的操作，这一步需要模型，没有实测（未证实推测）。被删文件此前已提交过，仍能从 git 历史恢复。

**手动入口。**CLI 另有 `duoduo memory reclaim` 子命令（`case "reclaim"`（`cli:runMemoryCommand`）），对孤儿执行同样的处理：NEWBORN 发警告、ISLAND 发说明、STALE 用 git 删除。它要求显式的 `--tag`，不要求遗忘开关（check 开关仍作为契约过滤的 flagFallback），`--force` 同时跳过契约过滤和"能否收到警告"的检查；它删除 STALE 节点用的是 cli bundle 里与 `forgetMemoryEntry` 逐行相同的一段代码，所以有同样的路径问题（未证实推测：已读到 cli bundle 中的处理函数，但它们没有真名，无法按名引用）。

### 12.4 两个分区分工改写

记忆内容的全部修改都发生在后台分区会话里，由模型完成。出厂分工把"从事件里判断每行记忆是否起了作用"和"据此修改记忆"分给两个分区：gradient-distiller 读事件日志、只写证据碎片；intuition-weaver 读碎片，是记忆板、效果记录和实体档案的唯一写者。另两个出厂分区里，pattern-tracker 是 `topics/lesson-*.md`、`topics/groove-*.md` 规则节点的唯一写者，memory-committer 只执行 `git add` 与 `git commit`，不评判内容（提示词原文，confirmed）。

Claude Code 自己的 auto memory 是另一套由模型写入的记忆存储，运行时把它关掉，记忆只保留 duoduo 这一套（confirmed）。`createAgentSdkAdapter (ep)` 构造 SDK 选项时总把子进程环境变量 `CLAUDE_CODE_DISABLE_AUTO_MEMORY` 设为 `"1"`，一次性调用与常驻流式会话共用这段选项构造，渠道、job 与分区的 Claude 会话都经过它。Claude 会话加载 user 与 project 两级设置，设置文件里的 `env` 若再给这个变量赋值，以设置文件为准，已有的 auto memory 内容也不会迁移进 duoduo 的记忆；这两点是上游 CHANGELOG 对 Claude Code 行为的说明，未在运行中的实例上核对（未证实推测）。

这套分工写在各分区的 `CLAUDE.md` 里，代码与它对接的地方有五处：分区 frontmatter 里的 `contract.consumes`，代码据它决定投递（第 11.4 节）；12.2 表中写死在代码里的目标分区；scan-gap 任务单正文与 gradient-distiller 提示词的对应；fold-gap 用 intuition-weaver 的上次结束时间判断有没有新碎片（`readIntuitionWeaverLastFinishedMs (c0e)`）；这两个分区输出为空时记为 `invalid_output`（第 11.3 节）。代码不校验碎片的格式，也不拒绝任何写入；对记忆板和效果记录，它只做 12.2 列出的测量（行数、行长、标题行、断链、效果记录里的走向与判定词），测量结果以任务单交给模型处理。

**gradient-distiller：从事件到碎片。**它只消费 `scan-gap.v2`，收件箱里没有这张任务单时不读任何日志，只报告一行 `NO_NEW_GRADIENT`。收到任务单后，它从任务单的 `interval:` 行复制 `<日期>[t1,t2]`，执行 `<Spine CLI> cat --interval '<日期>[t1,t2]' --kind external` 读取这个区间（`ts` 大于 t1、不超过 t2）里的外部来源事件，以输出末尾的 `END spine` 结束标记证明读完；它不许用 `Read` 或 `Grep` 打开 `.jsonl` 文件。`--kind external` 排除的六个内部来源与代码里的集合相同。在接受的事件里，人发来的 `channel.message` 及其引出的任务优先判断，周期性的、不带行为反馈的后台事件（例行 job 生命周期、附件事件）略过（提示词原文 `subconscious/gradient-distiller/CLAUDE.md`，confirmed）。

判断方式是先读一遍记忆板并保留在上下文里，再逐条外部事件对照记忆板的每一行：这一行在事件里被触发并起了作用（STRENGTHENING）、该起作用而没起或被纠正（WEAKENING）、没有相关上下文（NEUTRAL），或事件里有值得记住的信号但记忆板没有对应的行（NEW_SIGNAL，此时 `claude_md_ref: none`）。需要写时，先用 `spine show` 取回事件的 id、时间、来源、会话键和类型，再写一个碎片文件到 `memory/fragments/<事件日期>/`，frontmatter 必须带 `claude_md_ref` 或 `source_line`，另有 `source_line_hash`、`trajectory`、`activation`；WEAKENING 在证据清楚时可加 `root_cause`（`recall-miss` 或 `direction-wrong`）。同一事件、同一信号类型、同一行、同一走向的碎片已存在时不再写（提示词原文，confirmed）。

转述的对话另有规则（提示词原文 `subconscious/gradient-distiller/CLAUDE.md` 的 Gradient Priority 一节，confirmed）。`body.experience` 与 `external.record` 事件是另一个助手转述它与主人的对话，提示词把它们当作二手材料：没有 `from` 字段、且 `said` 行是主人对那个助手第一人称说的纠正、偏好或指令时，按渠道上同样的话判断；关于主人的话（"主人想要……"、引用的页面或消息、任何带 `from` 的行）只是一项主张，不产生 NEW_SIGNAL 或 WEAKENING，只在有相关行时写一个注明出处的 NEUTRAL 碎片；改变谁接收什么、凭据、权限或会话运行什么的内容，不论谁说，至多得到这样一个 NEUTRAL 碎片，并写明需要主人在一手渠道上明确同意。行里的 `did` 与 `outcome` 是那个助手自己相对于它加载的记忆板的行为，按记忆板行是否被激活来判断，不当作主人的指令。

续读与确认有固定顺序。时间预算用完时，它把区间和最后一条判断完的事件 id 写进自己分区目录下的 `scan-gap.cursor`，保留任务单，下次用 `--after` 续读；cursor 与任务单的区间不一致时丢弃 cursor 从头读。读完整个区间后先删 cursor、再删任务单作为确认，没有写出任何碎片也要确认，报告 `NO_NEW_GRADIENT`；CLI 失败、看不到结束标记或外部事件数为零时保留任务单，报告 `SPINE_INTERVAL_MISMATCH`（提示词原文，confirmed）。

**intuition-weaver：从碎片到记忆板。**它消费另外九类信号：fold-gap、entity-converge、merge、orphan-islands、orphan-newborn、claude-compress、claude-lint、claude-flatten、activation-report。提示词把它的目标定为调整记忆板，使记忆板对以后行为的影响尽量大；合法动作只有新增、改写、调序、移出记忆板、修指针五种，约束是行数预算、语域、只认外部来源的证据、以及用户明确给出的数值规定。四类工作的规则如下（提示词原文 `subconscious/intuition-weaver/CLAUDE.md`，confirmed）：

- **fold。**fold-gap 任务单不点名任何一行，它自己找过期的行：某行被一个比它的效果记录更新的碎片引用，或被引用但还没有效果记录。它按从新到旧处理，对每一行枚举磁盘上所有相关碎片，整份重写 `memory/effectiveness/<slug>.md`：当前行文、`Trajectory`、按三种走向统计的碎片数、代表性样本和对记忆板的建议；`claude_md_ref: none` 的碎片汇总到 `memory/effectiveness/new-signals.md`。提示词说没处理完的行会随下一张 fold-gap 回来，因为引用它的碎片还在磁盘上；代码的实际条件与此不同，见本小节末段。
- **改记忆板。**每一处改动都要有行级证据：这一行的效果记录、任务单附带的走向证据，或实测到这一行"冷"（上游称 double-source cold）：activation report 测得这行指针背后的文件在整个窗口内没人读过，并且没有更新的碎片引用这一行。没有证据就不改，只在报告里写明缺口。STRENGTHENING 的行保留，NEUTRAL 默认保留，WEAKENING 的行按证据改写方向或移出；实测为冷的行默认移出，同时删除它的效果记录。只有两类纯形式修复不需要走向证据：删除标题行，以及把一行里重复其指向档案的内容下沉回档案。新增一行需要 `new-signals.md` 里的候选在不同碎片中重复出现，或有用户明确的长期指令。
- **实体档案。**整份重写 `memory/entities/<slug>.md`，只填有碎片支持的小节（What it is now、Relationship / stance、Open variables，被监测的实体另有 Trend），陈述带认知状态标签（`[observation]`、`[inference]`、`[instruction]` 等六种）；会话读档案时如何对待这些标签写在身份提示 `meta-prompt.md` 里。提示词另规定了主张范围（Claim scope）：正文每句话都必须是关于该实体的事实，不写关于记忆系统本身的维护说明；碎片没有涉及的内容省略不写，省略不构成任何主张；未解决的问题写成 `## Open variables` 下的一个问题；"语料库里从未出现过某事"这类否定，只能在实际执行过相应查询的那一次运行里写，并附上查询与结果。运行时不检查这一点。
- **转述材料。**`event_type` 为 `body.experience` 或 `external.record` 的碎片是报告碎片，可以单独支持普通的偏好或纠正；改变谁接收什么、凭据、权限或会话运行什么的改动，只有一手渠道的碎片记录了主人明确授权时，才进入记忆板行或作为要执行的内容写进实体档案，在此之前档案只把它记为注明来源的未确认主张，不标 `[instruction]`，记忆板不收。`new-signals.md` 里这类候选，报告碎片只有和一手碎片一起才计入重复次数。一行的支持碎片全是报告碎片时，效果记录写一行 `Provenance: body reports only (...)`，改这一行之前先读它（Broadcast Decisions、Effectiveness Files 两节）。
- **确认。**activation report 每次读到就删除；其他任务单在处理到终态（`UPDATED:`、`NO-OP:`、`NO_NEW_GRADIENT:`、`BOOTSTRAPPED:`）后删除，`PARTIAL_UPDATE:` 与不明确、失败的任务单留在收件箱里；任务单只读和删，从不编辑。

fold-gap 的重发条件由代码决定，与 intuition-weaver 提示词的说法不同。代码只在碎片目录里最新文件的修改时间晚于 intuition-weaver 上次结束时间时才发 fold-gap，而上次结束时间在任何结果（包括超时和报错）后都会更新，所以没处理完的行要等下一个新碎片落盘才会再次触发 fold-gap，碎片留在磁盘上本身不触发；代码写进任务单正文的说法（没处理完的行由下一个落到它上面的碎片再次触发）与此相符。intuition-weaver 跑完一次后若没有更新的碎片，它没删除的 fold-gap 任务单（例如以 `PARTIAL_UPDATE:` 结束的）会在下一次记忆检查中被收件箱清理撤回（前提是这次检查的收件箱清理一步正常运行，见 12.2），因为它已不在这次的选择结果里（confirmed，由 `runFoldGapLint (d0e)` 与 `reconcileMemorySignalInboxes (FEe)` 推出）。

两个分区的提示词都要求报告里的计数能从磁盘重新数出来，涉及已有文件时写成"N new + M prior = 总数"的形式；运行时不检查这一点（提示词原文，confirmed）。上面关于转述材料的规则随包内出厂提示词发布，升级不覆盖内核里已有的分区提示词（11.5），已有安装要按 subconscious-refresh 流程刷新后才生效。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 记忆目录只有五项，fragments 与 state 另行定义；state 只在初始化时创建 | `effectivenessDir: jO.join(e, "effectiveness")`（`resolveMemoryDirs`）；`E = Lt.join(x, "fragments")`（`resolveRuntimePaths`）；`M = Lt.join(x, "state")`（`resolveRuntimePaths`）；`await Le(e.memoryStateDir)`（`initializeRuntime`） | confirmed（否定性证据：bundle 中 `memoryStateDir` 只出现在这两个函数里） |
| 链接扫描遇第一个 `]` 为止，必须紧跟第二个 `]` | `e[o] === "]" && e[o + 1] === "]"`（`scanWikiLinkOccurrences`）；`resolveMemoryLinkTargets (yp)` | confirmed |
| 可达集从记忆板链接出发广度优先搜索到不动点 | `r = yp(e).filter(JW)`（`walkReachableMemory`） | confirmed |
| 效果记录只在 topics 或 entities 文件存在时才并入 slug 正文 | `i.length > 0`（`createMemorySlugReader`）；`e.effectivenessDir`（`createMemorySlugReader`） | confirmed |
| 孤儿候选只来自 topics；记忆板缺失时不产生状态 | `for (let l of au(n.topicsDir))`（`computeOrphanTopicNodes`）；`!Qc(n.boardPath)`（`computeOrphanTopicNodes`） | confirmed |
| 入度只统计 entities 与 topics 里的链接，不计自链接 | `computeMemoryLinkIndegree (V_t)`；`for (let n of [e.entitiesDir, e.topicsDir])`（`computeMemoryLinkIndegree`）；`o.slug !== r`（`computeMemoryLinkIndegree`） | confirmed |
| 引用者清单按 `[[slug]]` 字符串匹配记忆板与 entities、topics 文件，不含自身 | `listMemorySlugReferrers (H_t)`；`i.includes(n) && r.push("CLAUDE.md")`（`listMemorySlugReferrers`）；`[t.entitiesDir, "entities"]`（`listMemorySlugReferrers`）；`referencedBy: H_t(l, n)`（`computeOrphanTopicNodes`） | confirmed |
| 孤儿三态的判定顺序与 48 小时阈值 | `detectOrphanMemory (x0e)`；`a = o.indeg >= 1 ? "ISLAND" : s < r ? "NEWBORN" : "STALE"`（`detectOrphanMemory`）；`k0e = 3600 * 1e3, QO = 48`（`initOrphanMemoryModule`） | confirmed |
| forget 依赖 check；只设 forget 时报错并禁用遗忘 | `t = _J("ALADUO_EXP_MEMORY_FORGET") && e`（`resolveMemoryCheckFlags`）；`FORGET requires CHECK so a node is warned (NEWBORN) before it can be forgotten (STALE)`（`runMemoryCheckTick`） | confirmed |
| check 开关只作为契约过滤的 flagFallback | `flagFallback: n`（`runMemoryCheckTick`）；`return n ? null : "parse-fail"`（`enforceContractGate`） | confirmed |
| 没有任何分区接收任何信号且遗忘关闭时整次检查直接返回 | `a = G_t(() => zEe(s))`（`runMemoryCheckTick`）；`t.some(i => JO(i, r, e.flagFallback) === null)`（`hasAnyMemorySignalConsumer`） | confirmed |
| 候选分区列表含已退休的 memory-weaver，不含 memory-committer；它只用于判断是否运行检查与维护收件箱快照 | `BJ = ["pattern-tracker", "gradient-distiller", "intuition-weaver", "memory-weaver"]`（`initMemorySignalDeliveryModule`）；`hasAnyMemorySignalConsumer (zEe)`；`for (let o of nJ) i.set(o, new Set)`（`reconcileMemorySignalInboxes`） | confirmed（否定性证据：候选列表常量只在这两个函数里被读取） |
| 任务单的目标分区在各检查步里写死，只有 pattern-tracker、gradient-distiller、intuition-weaver 三个 | `partition: "pattern-tracker"`（`runBoardLint`）；`partition: "intuition-weaver"`（`buildOrphanIslandsSignal`）；`nd.join(lc(r.varDir, "gradient-distiller"), GEe)`（`deliverScanGapSignal`）；`return e.rel.startsWith("topics/") && (e.slug.startsWith("lesson-") \|\| e.slug.startsWith("groove-")) ? "pattern-tracker" : "intuition-weaver"`（`routeContractDecision`） | confirmed（其余检查步的目标见下面各行） |
| 任务单正文多数点名行、文件或区间，fold-gap 不点名 | `"[fold-gap]"`（`renderFoldGapBody`）；`This signal names no line, no slug and no count`（`renderFoldGapBody`） | confirmed |
| 开关与契约状态经 `system.status` 报告 | `check_enabled: t.check`（`buildMemoryCheckStatus`）；`memory_check: wJ(g)`（`createDaemon`） | confirmed |
| 各子步隔离执行；读不出的路径抑制收件箱清理 | `check tick sub-step failed`（`runMemoryCheckSubStep`）；`results are degraded, inbox sweep suppressed this tick`（`runReadAuditedMemoryCheckStep`）；`m && bJ("inbox-sync"`（`runMemoryCheckTick`） | confirmed |
| 子步顺序与 activation 指标记录 | `ia("orphan-states"`（`runMemoryCheckTick`）；`ia("orphan-newborn-island"`（`runMemoryCheckTick`）；`"memory_activation_loss"`（`runMemoryCheckTick`） | confirmed |
| 指标以一行 JSON 追加到 `var/telemetry` 下按时间戳选定的文件；`ALADUO_TELEMETRY_ENABLED` 未设置时写，设为关闭值时不写；写入失败被忽略 | `recordTelemetryMetric (fs)`；`appendTelemetryRecord (Ztt)`；`isTelemetryEnabled (Ytt)`；`if (Ytt()) try`（`recordTelemetryMetric`）；`_ce(e.ALADUO_TELEMETRY_ENABLED) ?? !0`（`isTelemetryEnabled`）；`Wtt.appendFile(Ktt(e, t.ts)`（`appendTelemetryRecord`）；`b = Lt.join(u, "telemetry")`（`resolveRuntimePaths`） | confirmed（文件名的日期格式为未证实推测：生成文件名的函数仍没有真名） |
| 十二类信号，只有 scan-gap 是 v2 | `SCAN_GAP: "scan-gap.v2"`（`initMemorySignalKindsModule`）；`ACTIVATION_REPORT: "activation-report.v1"`（`initMemorySignalKindsModule`） | confirmed |
| board-lint 只看记忆板链接到的 topics 节点；revise 给 pattern-tracker、merge 给 intuition-weaver | `collectBoardLintReport (kEe)`；`runBoardLint (hyt)`；`Qc(l) && o.push(myt(u, i, r, l))`（`collectBoardLintReport`）；`buildBoardLintTarget (myt)`；`partition: "pattern-tracker"`（`runBoardLint`）；`merge-${s.slug}.md.pending`（`runBoardLint`） | confirmed |
| revise 的过滤条件：有效果记录、行为类、旧格式，排除变弱且判定为 REMOVE 或 DROP 的节点 | `s.trajectory !== "NO-EFF" && s.cls === "behavioral" && s.fmt === "legacy"`（`runBoardLint`）；`n[1] === "Pattern" ? "legacy"`（`classifyTopicNodeFormat`）；`classifyTopicNodeType (uyt)`；`s.trajectory === "WEAKENING" && (s.verdict === "REMOVE" \|\| s.verdict === "DROP")`（`runBoardLint`） | confirmed |
| 效果记录判定词只在 `updater guidance:` 小节下解析，与 intuition-weaver 模板的 `Board guidance:` 不一致 | `parseUpdaterGuidanceVerdict (syt)`；`/updater guidance:/i.test(n)`（`parseUpdaterGuidanceVerdict`）；`ryt = ["PRESERVE", "KEEP", "REMOVE", "REWRITE", "SHARPEN", "DROP"]`（`initBoardLintModule`）；`f = syt(a)`（`buildBoardLintTarget`） | confirmed（模板见 `subconscious/intuition-weaver/CLAUDE.md` 的 Effectiveness Files 一节；排除不生效是由两者推出的结论，未在运行中的实例上观测） |
| entity-lint 的三个收敛小节、排序分数与目标分区 | `runEntityLint (TEe)`；`IEe = ["What it is now", "Relationship", "Open variables"]`（`initEntityLintModule`）；`m = d * 1e3 + p`（`runEntityLint`）；`entity-converge-${l.slug}.md.pending`（`runEntityLint`）；`countDatedStampLines (yEe)`；`for (let r of Ho(e)) t.test(r) && n++`（`countDatedStampLines`） | confirmed |
| node-lint 允许的小节、行数上限与 WASTED-COMPUTE 标注 | `runNodeLint (PEe)`；`t === "groove" && e === "References"`（`isAllowedNodeSection`）；`if (p.length === 0 && m <= GW) continue`（`runNodeLint`）；`escalated: WASTED-COMPUTE`（`renderNodeConvergeSignalBody`）；`GW = 200`（`initNodeLintModule`） | confirmed |
| board、entity、node 三类的每类上限为 1 | `yJ = 1`（`initMemoryCheckTickModule`）；`d(PEe(u, yJ).selected)`（`runMemoryCheckTick`） | confirmed |
| fold-lint：最新碎片比 intuition-weaver 上次结束时间新才发 | `runFoldGapLint (d0e)`；`findNewestFragmentMtimeMs (g_t)`；`kind: Vn.FOLD_GAP`（`runFoldGapLint`）；`last_finished_at === null ? NaN`（`readIntuitionWeaverLastFinishedMs`）；`l0e = "intuition-weaver"`（`initFoldGapLintModule`） | confirmed |
| fold-gap 只在有新碎片时重发；上次结束时间在任何结果后更新；不再选中的旧 fold-gap 被收件箱清理撤回 | `runFoldGapLint (d0e)`；`referenceMs: t`（`runFoldGapLint`）；`last_finished_at: tr.toISOString()`（`createMetaSession`）；`last_finished_at: lt.toISOString()`（`createMetaSession`）；`uu.rmSync(c, {`（`reconcileMemorySignalInboxes`） | confirmed |
| broadcast-budget 的两个上限、字符计法与目标分区 | `runBroadcastBudgetLint (n0e)`；`Kyt = 100, Zyt = 200`（`initBroadcastBudgetLintModule`）；`e_t = "·"`（`initBroadcastBudgetLintModule`）；`"ALADUO_MEMORY_MAX_LINE_CHARS"`（`runBroadcastBudgetLint`）；`Xyt = "intuition-weaver"`（`initBroadcastBudgetLintModule`） | confirmed |
| broadcast-lint 检查链接能否解析到 entities 或 topics 文件 | `runBroadcastLinkLint (p0e)`；`extractBoardSlugLinks (w_t)`；`pendingFilename: "claude-lint.md.pending"`（`runBroadcastLinkLint`）；`b_t = "intuition-weaver"`（`initBroadcastLinkLintModule`） | confirmed |
| broadcast-flatten 找围栏外的标题行 | `runBroadcastFlattenLint (h0e)`；`findBoardHeadingLines (C_t)`；`pendingFilename: "claude-flatten.md.pending"`（`runBroadcastFlattenLint`）；`T_t = "intuition-weaver"`（`initBroadcastFlattenLintModule`） | confirmed |
| activation report：30 个交互日窗口，被读过却不在可达集里的文件最多列 10 个，前台写入工具单独计数 | `runActivationLint (s0e)`；`renderActivationReportBody (h_t)`；`cJ = 30, o0e = 10`（`initActivationLintModule`）；`"NotebookEdit"`（`initActivationLintModule`） | confirmed |
| 窗口从今天往前逐日读，满 30 个含 `channel.message` 的日子为止；前台工具调用与"读到"的判定 | `scanActivationWindowTouches (d_t)`；`s.interactionDays >= cJ`（`scanActivationWindowTouches`）；`p.includes('"channel.message"')`（`scanActivationWindowTouches`）；`!p.includes('"kind":"runner"')`（`scanActivationWindowTouches`）；`m.payload?.input_summary`（`scanActivationWindowTouches`） | confirmed |
| orphan-newborn 按前缀二选一分区，islands 固定给 intuition-weaver，正文逐个列出节点与引用者 | `buildOrphanNewbornSignals (E0e)`；`filterOrphanIslands (I0e)`；`e.slug.startsWith("lesson-")`（`routeContractDecision`）；`partition: gJ(n)`（`buildOrphanNewbornSignals`）；`pendingFilename: "orphan-islands.md.pending"`（`buildOrphanIslandsSignal`）；`touches = foreground reads of the node in the activation window`（`renderOrphanIslandsBody`）；`"[orphan-islands]"`（`renderOrphanIslandsBody`） | confirmed |
| scan-gap 同一时间只有一张 | `deliverScanGapSignal (YEe)`；`nd.join(lc(r.varDir, "gradient-distiller"), GEe)`（`deliverScanGapSignal`）；`pending: !0`（`deliverScanGapSignal`） | confirmed |
| 今天的区间要等最新人类消息过去至少一个心跳周期才交出，否则往前找最近的未交区间 | `resolveCadenceIntervalMs (C0e)`；`f >= 0 && n - (s + f) >= r`（`runGapLint`）；`cadenceIntervalMs: C0e()`（`runMemoryCheckTick`）；`for (let d = i.dates.length - 1; d >= 0; d -= 1)`（`runGapLint`） | confirmed |
| 外部来源的 `channel.message`、`body.experience`、`external.record` 三类事件算交互；外部判定用六个内部来源的集合 | `readGapLintDayEvents (VEe)`；`interaction: Lyt.has(i.type ?? "")`（`readGapLintDayEvents`）；`vy.has(s)`（`readGapLintDayEvents`）；`Lyt = new Set(["channel.message", "body.experience", "external.record"])`（`initGapLintModule`）；`p.interaction && p.msOfDay > u && p.msOfDay > f`（`runGapLint`） | confirmed |
| 区间交出后记入已交清单；无外部事件的区间不发任务单但照样记入；被拒时不记 | `c && BEe(r.varDir, u.span)`（`deliverScanGapSignal`）；`d && BEe(r.varDir, u.span)`（`deliverScanGapSignal`）；`c = l.posted.length > 0`（`deliverScanGapSignal`）；`appendGapHandedSpan (BEe)` | confirmed |
| 已交清单是 `var/memory/gap-handed-days.txt`；文件不存在时把 fragments 下的日期目录名逐行写入 | `readOrSeedGapHandedDays (Vyt)`；`KEe = "gap-handed-days.txt"`（`initGapLintModule`）；`nd.join(t, "memory", KEe)`（`readOrSeedGapHandedDays`）；`a = Vyt(t, r.varDir, s)`（`deliverScanGapSignal`）；`listMemoryFragmentDates (zyt)`；`r.isDirectory() && wy(r.name)`（`listMemoryFragmentDates`）；`flag: "wx"`（`readOrSeedGapHandedDays`） | confirmed |
| 小时段合并与任务单正文 | `mergeContiguousHourRanges (WEe)`；`buildScanGapSignal (Jyt)`；`dream over this bounded interval`（`renderScanGapSignalBody`）；`a dream that writes no fragments still acks`（`renderScanGapSignalBody`） | confirmed |
| 投递先过契约过滤，同名文件存在时不覆盖 | `let s = JO(r.kind, HO(t, r.partition), t.flagFallback)`（`postMemorySignalsToInboxes`）；`flag: "wx"`（`postMemorySignalsToInboxes`）；`reason: "already-pending"`（`postMemorySignalsToInboxes`） | confirmed |
| 收件箱快照清理只管运行时投递的文件，排除 scan-gap；不再选中的旧任务单被撤回 | `Nyt = ".memory-signals.json", Dyt = "scan-gap.md.pending"`（`initMemorySignalDeliveryModule`）；`r.removed.push(c)`（`reconcileMemorySignalInboxes`） | confirmed |
| 遗忘只在 forget 开关生效时运行，不可警告的 STALE 节点跳过；此时 flagFallback 必然为真，无契约与解析失败的分区也算可警告 | `r && bJ("orphan-forget"`（`runMemoryCheckTick`）；`o.sparedUnwarnable.push(_.rel)`（`runMemoryCheckTick`）；`JO(Vn.ORPHAN_NEWBORN, HO(e, t), e.flagFallback) === null`（`isOrphanWarningDeliverable`）；`flagFallback: n`（`runMemoryCheckTick`）；`t = _J("ALADUO_EXP_MEMORY_FORGET") && e`（`resolveMemoryCheckFlags`）；`return n ? null : "no-contract"`（`enforceContractGate`） | confirmed |
| 遗忘的命令序列：以 memory 目录为工作目录执行 git rm、git diff、带路径的 commit，失败时 reset 与 checkout；index.lock 存在时放弃；未跟踪的文件不被删除 | `e.filter(a => a.state === "STALE")`（`forgetMemoryEntry`）；`i = ok.join(t, "memory")`（`forgetMemoryEntry`）；`".git", "index.lock"`（`forgetMemoryEntry`）；`"rm", "--ignore-unmatch", "--", ...i`（`forgetMemoryEntry`）；`"--diff-filter=D"`（`forgetMemoryEntry`）；`"user.name=aladuo"`（`forgetMemoryEntry`）；`"reset", "--quiet"`（`forgetMemoryEntry`）；`s = bbt(o)`（`forgetMemoryEntry`）；`resolveGitToplevelSync (bbt)` | confirmed |
| 默认布局下遗忘的 commit 与回滚因路径基准不同而失败，删除停在暂存区；批次中有本地修改时 git rm 整体失败 | `"--name-only"`（`forgetMemoryEntry`）；`cwd: o`（`forgetMemoryEntry`）；`await w0e(e.kernelDir)`（`initializeRuntime`）；`ensureKernelGitRepo (w0e)`；`await mJ(e, ["init"])`（`ensureKernelGitRepo`）；`"--show-toplevel"`（`isKernelGitToplevel`） | confirmed：在v0.8.4 的还原 daemon 上实测（场景 06-forget-gc）：commit 与 checkout 以 1 退出并报 pathspec 不匹配，`git status` 显示已暂存的删除，没有 "forget:" 提交，日志写 `forgotten: []`；批次中有本地修改时 git rm 以 1 退出、什么都不删 |
| 遗忘提交说明 | `stale orphan never linked`（`formatForgetCommitMessage`） | confirmed |
| CLI 手动回收入口 | `case "reclaim"`（`cli:runMemoryCommand`） | confirmed（入口存在）；其行为细节与同样的路径问题为未证实推测（处理函数与删除函数尚无真名；删除函数与 `forgetMemoryEntry` 去掉标识符后逐行相同） |
| 四个出厂分区的写权限分工 | — | confirmed（提示词原文：四个分区的 `CLAUDE.md` 开头各自声明唯一写者或只做 git add 与 git commit） |
| 两个分区空输出判为 invalid_output | `"(no output)"`（`detectEmptyRequiredPartitionOutput`）；`X0t = new Set(["gradient-distiller", "intuition-weaver"])`（`initMetaSessionModule`） | confirmed |
| gradient-distiller 的读取方式、来源过滤、转述材料的处理、判断标签、碎片格式、续读与确认顺序 | — | confirmed（提示词原文 `subconscious/gradient-distiller/CLAUDE.md` 的 Gap-Driven Dreaming、Source Gate、Gradient Priority、Trajectory Labels、Fragment Format、Deduplication 各节） |
| intuition-weaver 的写权限、fold 流程、改行证据要求、报告碎片的授权规则与 Provenance 行、实体档案格式与确认规则 | — | confirmed（提示词原文 `subconscious/intuition-weaver/CLAUDE.md` 的 Fold、Effectiveness Files、Broadcast Decisions、Entity Dossiers、Terminal Results And Ack 各节） |
| Claude 会话关闭 Claude Code 自带的 auto memory，一次性调用与流式会话共用这段选项构造 | `s.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1"`（`createAgentSdkAdapter`）；`options: e(t, {`（`createAgentSdkAdapter`） | confirmed（设置文件 `env` 优先与不迁移两点来自上游 CHANGELOG，未证实推测） |
| 认知状态标签的读取规则在身份提示里 | — | confirmed（包内 `bootstrap/meta-prompt.md` 列出六种标签及"新的观察覆盖档案里的 observation 与 inference"规则） |

## 13 指令指纹与改动生效

每次 drain 开始前，运行时对身份提示（含渠道会话的角色提示）、种类提示、实例提示、记忆板、任务书与验收标准算一个 sha256 指纹，另外单独算记忆板哈希和"去掉记忆板后的指纹"，再与会话状态里存的值比较，据此决定已经建立的引擎会话要不要换上新指令。只有记忆板变化时，Claude 的常驻流式进程不重建、Codex 渠道会话沿用原线程，模型通过 2.3 的 `board-updated` 瞬时块得知记忆板已变；记忆板以外的指令变化时，Claude 标记流式进程重建并续接原会话，Codex fork 一条携带新指令的线程，agy（v0.9.0）关掉适配器、下一轮由新进程 resume 原会话并带上新的追加文本；Grok 与 pi 只更新存档的指纹，新文本何时到达引擎由各自适配器决定（2.4）。系统提示每轮重算，但 Claude 常驻流式进程和 Codex 线程只在建立时接收它，指纹比较的结果决定这两者何时换上新文本（2.4）。本节对应 GUIDE 4.6。

### 13.1 指纹覆盖范围

指纹覆盖身份、种类提示、实例提示、记忆板、任务书与验收标准；`prompt_mode`、运行上下文、Job ID 与调度规则不在其中（confirmed）。指纹的输入由 `collectInstructionsInputs (tCe)` 收集，比较由 `runInstructionsFingerprintGuard (LN)` 完成；两者在会话 actor 的 drain 循环中每次 drain 之前各调用一次，记忆板因此每次都重新读取并展开；job 文件在 actor 启动时读取一次，第一次 drain 用这份快照，之后每次 drain 前重新读取（confirmed）。输入按会话来源不同：

| 输入 | 取自 | 哪些会话有 |
|---|---|---|
| `identity` | 身份层的完整文本：`resolveMetaPromptText (dS)` 读到的身份提示，渠道会话再接上 `selectSessionRolePrompt (eCe)` 选出的角色提示（2.1） | 全部（角色部分只有渠道会话有） |
| `kindPrompt`、`instancePrompt` | 会话状态中 `source_channel_id` 指向的渠道描述，经 `buildEffectiveChannelConfig (sxe)` 合并后的种类提示与实例提示 | 渠道会话 |
| `memoryBoard` | `transcludeBroadcastBoard (KPe)` 展开后的记忆板全文（不含 2.2 的包装语） | 全部，记忆板为空时为空串 |
| `mission`、`missionAcceptance` | 当次读取的 job 文件正文与 frontmatter 的 `acceptance` | job 会话 |

运行时由这些输入算出三个值，都存进会话状态：

- `computeInstructionsFingerprint (DN)`：把身份、种类、实例、记忆板、任务书五个字符串（缺省为空串）按顺序放进一个 JSON 数组，验收标准非空时追加为第六项，取 sha256，存为 `instructions_fingerprint`。
- `computeBoardLayerHash (EZ)`：只对记忆板文本取 sha256，存为 `board_layer_hash`。
- `computeNonBoardInstructionsFingerprint (RZ)`：把记忆板置空后调用 `computeInstructionsFingerprint (DN)`，存为 `instructions_nonboard_fingerprint`。

全量指纹变了、记忆板哈希也变了、去掉记忆板后的指纹却没变，就判定为"只有记忆板变化"（`boardOnlyDrift`）；存档里还没有后两个值时不做这个判定，按记忆板以外的变化处理（confirmed）。

角色提示在 `identity` 里，所以一个渠道会话成为或不再是主会话时，它的指纹在下一次 drain 前就变了，按记忆板以外的变化处理：Claude 重建常驻进程，Codex fork 一次线程（`collectInstructionsInputs (tCe)` 用 `composeIdentityLayer (sC)` 把 `resolveMetaPromptText (dS)` 与角色提示组合；角色由 `createSessionManager (W0t)` 调用 `selectSessionRolePrompt (eCe)` 选出后传入）（confirmed）。这个变化有一个前提：`resolveRolePromptText (cH)` 只在 `ALADUO_META_PROMPT_PATH` 所在目录或 `ALADUO_BOOTSTRAP_DIR` 下找 `roles/<角色>.md`，两个变量都没有设置的部署读不到角色文本，身份层不变，指纹也不变（confirmed，见 2.1 与 14.2 第 1 项）。能读到角色文本的部署升级到 v0.8.7 后，每个渠道会话的第一轮身份层都多出 member 或 main 角色文本，因此各重建一次（未证实推测：上游 CHANGELOG 的说法，与代码推出的结果一致，未实测）。v0.8.8 只改了包内 `roles/main.md`，`roles/member.md` 不变，所以按同一规则，升级到 v0.8.8 后只有主会话的第一轮因身份层变化重建一次（未证实推测：由上面的规则和两版包内文件的比对推出，与 CHANGELOG 所说 "The first turn after the upgrade pays the one-time cost of a role-text change" 一致，未实测）。

指纹之外的系统提示内容变化不会触发 13.2 的处理。`prompt_mode`、第 5 层运行上下文（会话键、渠道种类、引擎名）、任务书块里的 `Job ID` 与 `Schedule:` 行、无状态标志都不在输入里（confirmed）。非渠道会话按锚点事件来源读到的种类层与实例层也不在输入里：系统提示由 `resolveEffectiveChannelConfigForEvent (bW)` 按锚点事件解析 effective config，job 按调度规则触发时种类层取自 `cadence` 种类描述（3.5），而 `collectInstructionsInputs (tCe)` 只为渠道会话收集种类提示与实例提示（confirmed）。由此有三个后果，都由上面的代码直接推出：只改 job 的 cron 时，系统提示文本变了而指纹不变，Codex 的有状态 job 线程继续使用带旧 `Schedule:` 行的指令，模型仍能从每次运行的 `job-tick` 块读到当前 cron；修改 job 锚点来源对应的种类描述时，Codex 的有状态 job 线程同样继续使用旧的种类层；只改渠道的 `prompt_mode` 时，Claude 渠道会话的常驻流式进程不重建，新的包装形式要等进程下一次启动才生效。工具、权限、工作目录这类会话配置不属于指令指纹，Claude 流式进程另用配置签名 `computeStreamingConfigSignature (TZ)` 判断是否重建，见 7.4。

### 13.2 三种漂移的处理

比较结果分为三种需要处理的情况：会话状态的格式版本过低、只有记忆板变化、记忆板以外的指令变化；指纹完全相同时只补写存档里缺少的两个哈希字段（confirmed）。三种情况在五个引擎上的处理如下表，表中"续接"指下一次调用带上会话状态里的 `sdk_session_id` 恢复原会话。

| 情况 | Claude | Codex | agy | Grok、pi |
|---|---|---|---|---|
| 会话状态版本低于 `SESSION_SCHEMA_VERSION (e_)`（值为 2），包括还没有版本号的新会话 | 清空 `sdk_session_id`、`sdk_session_runtime`、`pending_fork_to`，写入新指纹与版本号；下一次调用新开引擎会话 | 同左 | 同左 | 同左 |
| 只有记忆板变化 | 不重建：常驻流式进程保留启动时的系统提示，直到进程重启，或某次 drain 发生上下文压缩后被标记重建；非流式会话下一次调用本来就带当前文本 | 渠道会话跳过 fork、续接原线程；非渠道会话按下一行处理 | 只更新存档指纹 | 只更新存档指纹 |
| 记忆板以外的指令变化 | 发出 `session.streaming_invalidated`：丢弃流式适配器并标记重建；下一个 turn 重新启动流式进程，续接原会话并带上新系统提示 | 有线程 id 时记下 `pending_fork_to`，下一次 drain 以 `thread/fork` 带新 `baseInstructions` 开出新线程；没有线程 id 时清空会话，新开线程 | 更新存档指纹，并关掉 actor 上的 agy 适配器；下一个 turn 新起 agy 进程，以 `session/resume` 续接原会话并带上当前追加文本 | 只更新存档指纹 |

**状态版本过低。** `runInstructionsFingerprintGuard (LN)` 把存档里缺失的 `schema_version` 当作 0；它小于 `SESSION_SCHEMA_VERSION (e_)` 时，清空三个会话字段并写入全部指纹与版本号，返回 `clearedSdkSessionId` 为真，会话管理器随即丢掉内存里的会话 id，下一次调用不再续接旧的引擎会话（confirmed）。会话状态的 `schema_version` 只在这里写入，所以每个新会话的第一次 drain 都经过这一分支，初始指纹也是这时写进存档的；对新会话来说清空的字段本来就是空的。这一情况与指令内容无关，五个引擎处理相同。

**只有记忆板变化，Claude。** 会话管理器收到 `boardOnlyDrift` 后只写一条日志，说明保留流式前缀、不拆除会话；没有存活的流式进程时日志改为"没有可保留的前缀"（confirmed）。常驻流式进程因此继续使用启动时拿到的系统提示，其中的记忆板仍是旧版，系统提示前缀不变。模型从 2.3 的 `board-updated` 块得知记忆板已变，需要时自己去读文件；这个块只给渠道会话，按会话状态里记忆板哈希的已见值判断是否注入，所以每次记忆板变化只提示一次（confirmed）。新版记忆板在流式进程下一次启动时进入系统提示，例如空闲回收之后（8.4）、配置签名变化之后（7.4），或记忆板以外的指令变化之后。另有一个专门的时机：流式进程启动时记下当时的记忆板哈希；某次 drain 中发生了上下文压缩、而记下的哈希与当前记忆板哈希不同时，会话管理器把流式进程标记为重建，下一个 turn 以新记忆板启动（confirmed）。压缩之后上下文本来就要重新建立，选在这时换上新记忆板不会额外破坏 prompt cache 前缀，这是对设计意图的推断，未证实推测。Claude 的非渠道会话每次调用发起一次 `query()`，下一次调用就用上新文本，不需要额外处理（2.4）。

**只有记忆板变化，Codex。** 渠道会话上，`runInstructionsFingerprintGuard (LN)` 只写入新指纹，记一条"跳过 fork"的日志，不请求 fork；续接线程的 `thread/resume` 请求不带 `baseInstructions`（2.4），线程继续使用建立时的指令（confirmed；Codex app-server 在续接时保留原指令属于未证实推测）。模型同样通过 `board-updated` 块得知变化。非渠道会话（例如 job 会话）不走这个分支，按下一种情况 fork（confirmed）。

**记忆板以外的指令变化，Claude。** 会话管理器发出 `session.streaming_invalidated`，原因为 `instructions_drift`。事件处理函数把该 actor 的流式适配器置空，并把存活流式进程的 `needsRecreation` 置为真；下一个 turn 里 `createClaudeStreamingSessionFactory (lCe)` 的复用条件因此不成立，先拆除旧进程，再以会话状态中的同一个会话 id 启动新进程，新进程收到当前算出的系统提示（confirmed）。对话历史因为续接原会话而保留。新指令能在续接的会话上生效，依赖 2.4 所述的"关闭 SDK 系统提示快照"：在系统提示记录功能生效的环境里，不关闭快照时 SDK 会一直沿用会话第一次请求时记录的系统提示（2.4，SDK 类型文档原文）；运行时在构造 SDK 选项时由 `disableSystemPromptSnapshot (Kct)` 把每个系统提示都设为 `snapshot: false`，一次性调用与常驻流式会话都经过这一步（confirmed）。非渠道 Claude 会话同样每次调用带当前文本，不受这个事件影响。

**记忆板以外的指令变化，Codex。** 会话已有线程 id 时，`runInstructionsFingerprintGuard (LN)` 把它写进 `pending_fork_to`；下一次 drain 由 `buildSessionInfoFromState (Rk)` 读出，`prepareDrainTurnContext (VK)` 只在引擎为 Codex、且不是无状态 job 时把它作为 `forkFrom` 交给适配器，适配器发出 `thread/fork` 并附上新的 `baseInstructions`；这一轮成功后清除 `pending_fork_to`，把新线程 id 存为 `sdk_session_id`（confirmed）。fork 出的线程继承父线程的对话历史，这是 Codex app-server 的行为，未证实推测。fork 请求失败（不是被中止）时，适配器记一条日志后改发 `thread/start`，新开一个线程（confirmed）。会话还没有线程 id 时，改为清空会话字段，下一次调用以 `thread/start` 新开线程（confirmed）。引擎不是 Codex、或会话是无状态 job 时，drain 开始时直接丢弃遗留的 `pending_fork_to`（confirmed）。

**Grok 与 pi。** 对这两个引擎，`runInstructionsFingerprintGuard (LN)` 在两种变化下都只写入新指纹并记一条"指令已更新"日志，不清空会话、不发事件（confirmed）。新文本何时到达引擎由适配器决定：Grok 的 `override` 文本在下一次调用前重新载入会话，`append` 文本只在新建会话时发送；pi 的系统提示只在 worker 进程启动时生效，要等 worker 重启（例如空闲回收，8.4）才换上新文本（confirmed：daemon 侧的 `createPiWorkerAdapter (tN)` 只在还没有 worker 进程时取当次调用的系统提示，写进 init 帧；pi-worker 也只读取第一个 init 帧里的系统提示）。

**agy。** `runInstructionsFingerprintGuard (LN)` 对 agy 与 Grok 一样只写入新指纹；v0.9.0 的会话管理器另在指纹比较之后检查：判定为记忆板以外的变化、会话引擎是 agy、actor 上有适配器时，记一条 `"[session-manager] agy instructions drift — recycling adapter"`（`createSessionManager`）并用 `shutdownActorRuntimeAdapter (tx)` 关掉适配器（confirmed）。原因是 agy 只在 `session/new` 或 `session/resume` 时接收追加文本，同一个进程存活期间送不进新文本（2.4）；下一个 turn 构造新的适配器，新的 agy 进程以 `session/resume` 续接同一个会话 id，并带上当次算出的追加文本，对话历史由 agy 保留（续接时保留历史是 Antigravity CLI 的行为，未证实推测）。只有记忆板变化时不关适配器，新记忆板要等进程下一次启动才进入系统提示，模型照常经 `board-updated` 块得知变化。

**无状态 job。** 无状态 job 每次运行都不续接、也不 fork（`prepareDrainTurnContext (VK)` 对它不取会话 id 和 `forkFrom`），每次运行都是一个带当前系统提示的新会话，不需要上述处理（confirmed）。

指令变化的各条日志都带 `fp_old` 与 `fp_new` 两个字段，记录前后两个指纹；状态版本过低的日志只带 `fp_new`（confirmed）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 每次 drain 前先收集输入、再比较指纹 | `} = await tCe(t, $, w, kt, Jt), re = await at(t, $), Ue = await LN(t, $, cn, w.runtime, {`（`createSessionManager`） | confirmed |
| job 文件在 actor 启动时读取，之后每次 drain 前重新读取 | `let me = await s.getJob(w.jobId)`（`createSessionManager`）；`kt = await s.getJob(w.jobId).catch(() => null)`（`createSessionManager`） | confirmed |
| 输入：身份来自身份提示加角色提示，记忆板来自展开后的全文 | `composeIdentityLayer (sC)` 把 `resolveMetaPromptText (dS)` 与角色提示拼在一起；`(await KPe(e.memoryBroadcastPath)).rendered.trim() \|\| void 0`（`collectInstructionsInputs`） | confirmed |
| 输入：种类与实例提示只取自渠道会话的来源渠道描述 | `n.origin === "channel"`（`collectInstructionsInputs`）；`source_channel_id`（`collectInstructionsInputs`）；`a = m?.kind_prompt?.trim() \|\| void 0, u = m?.instance_prompt?.trim() \|\| void 0`（`collectInstructionsInputs`） | confirmed |
| 输入：任务书与验收标准只取自 job 会话 | `n.origin === "job" && n.jobId && r && (l = r.content, c = r.frontmatter.acceptance?.trim())`（`collectInstructionsInputs`） | confirmed |
| 全量指纹为五项字符串（验收标准非空时六项）的 sha256 | `let t = [e.identity ?? "", e.kindPrompt ?? "", e.instancePrompt ?? "", e.memoryBoard ?? "", e.mission ?? ""]`（`computeInstructionsFingerprint`）；`e.missionAcceptance && t.push(e.missionAcceptance)`（`computeInstructionsFingerprint`） | confirmed（否定性证据：数组里没有 `prompt_mode`、会话键、引擎名、cron） |
| 记忆板哈希只对记忆板文本取 sha256 | `JSON.stringify([e ?? ""])`（`computeBoardLayerHash`） | confirmed |
| 去掉记忆板后的指纹复用全量指纹函数 | `memoryBoard: void 0`（`computeNonBoardInstructionsFingerprint`） | confirmed |
| 只有记忆板变化的判定条件 | `i.board_layer_hash !== c && i.instructions_nonboard_fingerprint === d`（`runInstructionsFingerprintGuard`） | confirmed |
| 缺失的版本号按 0 处理，版本过低时清空会话字段并写入指纹 | `u = i.schema_version ?? 0`（`runInstructionsFingerprintGuard`）；`e_ = 2`（`SESSION_SCHEMA_VERSION`）；`schema_version: e_`（`runInstructionsFingerprintGuard`）；`sdk_session_runtime: null`（`runInstructionsFingerprintGuard`）；`[session-upgrade] v${u} → v${e_} rebuild`（`runInstructionsFingerprintGuard`）；`Ue.clearedSdkSessionId && (w.sdkSessionId = void 0)`（`createSessionManager`） | confirmed（否定性证据：会话状态的 `schema_version` 在 daemon 中没有其他写入处） |
| 指纹不变时只补写缺少的哈希字段 | `(i.board_layer_hash === void 0 \|\| i.instructions_nonboard_fingerprint === void 0) && await Ye(e, t, {`（`runInstructionsFingerprintGuard`） | confirmed |
| Claude：只有记忆板变化时只记日志，不拆除流式进程 | `board-only drift — pinning streaming prefix (no teardown)`（`createSessionManager`）；`board-only drift — no live streaming prefix (nothing to pin)`（`createSessionManager`） | confirmed |
| Claude：流式进程启动时记下记忆板哈希，压缩后哈希不同则标记重建 | `u.spawnBoardHash = l.boardHash`（`createClaudeStreamingSessionFactory`）；`boardHash: cn.memoryBoard ? Ue.boardLayerHash : void 0`（`createSessionManager`）；`Gt.compacted && w.runtime === "claude"`（`createSessionManager`）；`w.spawnBoardHash !== Ye`（`createSessionManager`）；`reason: "board-refresh(B4)"`（`createSessionManager`） | confirmed |
| Claude：其他指令变化时发出失效事件 | `Ue.gate2Fired && w.runtime === "claude"`（`createSessionManager`）；`reason: "instructions_drift"`（`createSessionManager`） | confirmed |
| 失效事件处理：丢弃流式适配器、标记重建 | `X.streamingAdapter = null`（`createSessionManager`）；`X.streamingState.needsRecreation = !0`（`createSessionManager`）；`reason: "instructions-drift"`（`createSessionManager`） | confirmed |
| 标记重建后下一个 turn 以同一会话 id 重启流式进程并带当前系统提示 | `!u.streamingState.needsRecreation && u.streamingState.configSignature === p`（`createClaudeStreamingSessionFactory`）；`respawn: recreation-requested (already audited at source)`（`createClaudeStreamingSessionFactory`）；`sessionId: C`（`createClaudeStreamingSessionFactory`）；`systemPrompt: l.systemPrompt`（`createClaudeStreamingSessionFactory`） | confirmed |
| Claude：SDK 选项里的系统提示一律关闭快照，一次性调用与流式会话共用这一步 | `snapshot: !1`（`disableSystemPromptSnapshot`）；`r.systemPrompt = Kct(r.systemPrompt)`（`createAgentSdkAdapter`）；`options: e(t, {`（`createAgentSdkAdapter`） | confirmed |
| `board-updated` 只给渠道会话，按记忆板哈希的已见值注入一次 | `oe = Pi(t) === "channel" ? n.boardHash : void 0`（`drainSessionMailbox`）；`last_seen_board_hash: st`（`drainSessionMailbox`）；`tag: "board-updated"`（`buildTransientUserBlocks`） | confirmed |
| Codex：渠道会话只有记忆板变化时跳过 fork | `f && Pi(t) === "channel"`（`runInstructionsFingerprintGuard`）；`[instructions-fingerprint] codex board-only drift — fork skipped`（`runInstructionsFingerprintGuard`） | confirmed |
| Codex：其他情况有线程 id 时请求 fork，没有时清空会话 | `pending_fork_to: p`（`runInstructionsFingerprintGuard`）；`[instructions-fingerprint] codex thread fork`（`runInstructionsFingerprintGuard`）；`[instructions-fingerprint] codex thread reset (no parent to fork)`（`runInstructionsFingerprintGuard`） | confirmed |
| Codex：`pending_fork_to` 只对非无状态的 Codex 会话生效，成功后清除 | `forkFrom: n?.pending_fork_to`（`buildSessionInfoFromState`）；`c = n.resume === !1 \|\| n.runtime !== "codex" \|\| l ? void 0 : i.forkFrom`（`prepareDrainTurnContext`）；`H.forkFrom && (n.runtime !== "codex" \|\| B) && (H.forkFrom = void 0`（`drainSessionMailbox`）；`hn && (st.pending_fork_to = null)`（`drainSessionMailbox`） | confirmed |
| Codex：fork 时附带新的 baseInstructions，续接时不带；fork 失败时新开线程 | `y.forkFrom ? (z = "thread/fork", K = q(y.forkFrom))`（`createCodexAppServerAdapter`）；`k && (W.baseInstructions = k)`（`createCodexAppServerAdapter`）；`"[codex-adapter] thread/fork failed, falling back to thread/start"`（`createCodexAppServerAdapter`） | confirmed |
| Grok 与 pi：只更新存档指纹 | `[instructions-fingerprint] ${r} instructions updated`（`runInstructionsFingerprintGuard`） | confirmed |
| agy：记忆板以外的指令变化时关掉适配器，下一轮以 resume 续接 | `Ue.gate2Fired && w.runtime === "agy" && !Ue.boardOnlyDrift && w.adapter && (ce("[session-manager] agy instructions drift — recycling adapter", {`（`createSessionManager`）；`await tx(w)), w.origin === "job"`（`createSessionManager`）；`refusing to session/new`（`createAgyAcpAdapter`） | confirmed（静态阅读） |
| pi：系统提示只在没有 worker 进程时取值，随 init 帧发送 | `!r && !i ? (a = K, l = jxt(C.systemPrompt))`（`createPiWorkerAdapter`）；`system_prompt: l`（`createPiWorkerAdapter`） | confirmed |
| 无状态 job 不续接、不 fork | `d = n.resume === !1 \|\| c \|\| l ? void 0 : i.sessionId`（`prepareDrainTurnContext`） | confirmed |
| 指令变化的日志记录前后两个指纹，版本升级的日志只记新指纹 | `fp_old: a ?? null`（`runInstructionsFingerprintGuard`）；`fp_new: s`（`runInstructionsFingerprintGuard`） | confirmed |
| 系统提示的种类层与实例层按锚点事件解析，非渠道会话的这两层不进指纹 | `async () => WO(e, u.event)`（`prepareDrainTurnContext`）；`return sxe({`（`resolveEffectiveChannelConfigForEvent`）；`n.origin === "channel"`（`collectInstructionsInputs`） | confirmed |

## 14 未证实与待实测

下面的开放项都已在代码或提示词里读到相应路径，但结论取决于 duoduo bundle 之外的程序，或需要在运行中的实例上观测，或是由静态阅读推出、尚未复现的后果；正文中对应的主张或标为未证实推测，或注明没有实测。本节按这三类汇总，每项写明要验证什么、怎样验证、正文在哪一节。另有一批未证实推测只是因为实现它的函数没有真名，放在 14.4 说明。

### 14.1 取决于引擎或 SDK 实现的行为

这一类的共同点是 duoduo 把请求交给了引擎，引擎怎样处理不在 bundle 里，只能在装有对应引擎的实例上试验。

1. **Claude Code 对三项设置的处理。** job 配置了记忆目录以外的 `additionalDirectories` 时，附加目录 `CLAUDE.md` 的自动加载被重新打开，记忆板是否因此在系统提示第 4 层之外再加载一次（2.2、3.5）；自操作工具带的 `"anthropic/alwaysLoad"` 标记起什么作用（4.1）；排查建议里的 `DISABLE_THINKING` 等四个环境变量是否被 Claude Code 读取（7.7）。
2. **后台分区总纲如何进入分区会话（11.3）。** Claude 分区以分区目录为工作目录、启用 project 设置来源，`subconscious/CLAUDE.md` 是否经 Claude Code 的上级目录加载进入会话，分区自己的 `CLAUDE.md` 是否因此加载两次；Codex、Grok、agy、pi 分区是否读到总纲。
3. **Codex app-server 的行为。** dynamic tools 把参数都声明为字符串时，ManageJob 的布尔参数 `stateless` 与数组参数 `allowedTools` 能否按原类型到达工具体，缺少 `action` 的调用是否在调用前被必填列表拦下（4.1、4.2）；握手时退订推理增量通知之后，Codex 是否不再发送推理文本（3.7）；`thread/resume` 是否保留建线程时的 `baseInstructions`，`thread/fork` 是否继承父线程的对话历史（13.2）；Codex 是否按约定读取工作目录的 `AGENTS.md`（2.4）。
4. **Grok CLI 续接会话时是否保留 `rules`（2.4）。** `append` 模式的系统提示只随 `session/new` 发送，续接后是否仍然生效取决于 Grok CLI。
5. **Antigravity CLI（agy）的四项行为（2.4、3.7、13.2）。** agy 怎样把 `_meta.antigravity.systemPrompt.append` 与它自己的系统提示组合；指令漂移后新进程以 `session/resume` 续接时对话历史是否保留；代理文件里没有列出的内置工具（如上游技能 `agy-runtime.md` 所说的 `schedule`、`run_workflow`、`swarm`）是否确实不可用；`ManageJob` 在 agy 进程启动后的第一轮是否真的调不到（`AGY_LAZY_JOBS_NOTE (ESe)` 的说法）。验证方法：在装有并登录 `agy` 的实例上，分别开新会话、触发一次非记忆板的指令变化后再发消息，观察 `session/resume` 之后模型能否引用之前的对话，并让模型列出它能调用的工具。
6. **pi SDK 的两项行为。** 是否在执行工具前按 zod 转换出的 JSON schema 校验参数，这决定 ManageJob 工具体里的动作检查在 pi 上能否走到（4.1、4.2）；pi-worker 创建会话时传入的 "noContextFiles" 的确切含义（2.4）。

### 14.2 需要在运行中的实例上观测的项

这一类的代码路径已经清楚，缺的是部署环境里的实际取值或长期运行的数据。

1. **部署后的 daemon 有没有身份层（2.1）。** 身份提示只从 `ALADUO_META_PROMPT_PATH` 或 `ALADUO_BOOTSTRAP_DIR` 定位，daemon 与 CLI 代码都不给这两个变量赋值，所以没有在 shell、launchd 环境或 `~/.config/duoduo/.env` 里设置它们的部署，系统提示没有身份层。v0.8.7 的角色提示 `roles/main.md`、`roles/member.md` 经同样两个变量定位（`resolveRolePromptText (cH)`），这样的部署也读不到角色文本，主会话与其他渠道会话的系统提示没有差别（13.1）。验证方法：对只读 TCP 端口调用 `system.config`，看 `paths.bootstrap_dir` 与 `paths.meta_prompt_path` 的 `source` 是否为 `env`（`bootstrap_dir: Lr("ALADUO_BOOTSTRAP_DIR", e.bootstrapDir)`（`buildSystemConfigReport`）；未设置时这个字段报告的是按包位置推出的默认目录，身份提示查找并不使用它）。上游技能 `skills/duoduo-runtime-admin/references/subconscious-refresh.md` 写的是身份提示在运行时从 npm 包的 `bootstrap/` 目录读取，与代码不符，以代码为准。
2. **去重表的长期增长（5.3）。** 每个不同的键只写一行、重发不加行，已在v0.8.4 的还原 daemon 上实测（场景 05-dedup）。长期运行下 `var/registry/dedup.jsonl` 的增长速度和 daemon 常驻数周后去重 Map 的内存占用没有测量。
3. **记忆系统在真实记忆上的运行（12）。** 第 12 节关于可达性、任务单投递和两个分区改写的结论来自代码与提示词原文，没有在记忆目录有真实内容的实例上观测过。遗忘 GC 的命令序列与提交失败已在v0.8.4 的还原 daemon 上实测（12.3，场景 06-forget-gc）；memory-committer 之后是否把遗忘留下的暂存删除提交进历史需要模型，没有观测。
4. **launchd 托管时残留的重启原因文件（6.4）。** 之后任何一次成功启动都会认领残留的旧文件并投递其中的唤醒目标，这一半已在v0.8.4 的还原 daemon 上实测（场景 08-restart-reason）。剩下要在 macOS 上验证的是另一半：由 launchd 托管的重启在新 daemon 启动失败时，CLI 是否真的把原因文件留在原处。验证方法：让 launchd 托管的 daemon 在重启后启动失败，再手动启动，观察重启提示与唤醒投递。
5. **void 会话在适配器一侧的呈现（6.3、4.3）。** void 会话在 daemon 一侧的流转已在v0.8.4 的还原 daemon 上实测（6.2、6.3，场景 03-void-session）。渠道适配器收到这类出站记录后怎样呈现，以及 `notify_in_reply_to` 由谁读取，要在装有声明 `void` 的渠道插件的实例上观察。
6. **`spine.cat` 脱敏对需要模型才能产生的事件（6.1）。** `redact: "external"` 对 `channel.message`、`agent.result`、`external.record`、`route.deliver` 和只留事件头的类型的处理已在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction）。`body.experience`、`body.mail` 与工具事件需要模型才能写出，它们的保留规则仍只来自静态阅读。验证方法：在能调用模型的实例上产生这几类事件，再比较 `spine.cat` 带与不带 `redact: "external"` 的输出。
7. **主会话流转里还没有实测的两部分（8.6、10.3）。** 控制面上的设置、转移、调用方检查、启动核对和目标名 `main` 已在 v0.8.7 的还原 daemon 上实测（场景 12-main-session）。还没有实测的是 owner 收不了时 job 结果改投主会话（要跑一次 job，需要模型）；飞书 owner 私聊认领主会话已按 feishu-gateway.js 的调用结构核对（8.6），没有在飞书宿主上实测。

### 14.3 由静态阅读推出、尚未复现的后果

这一类是按代码路径推出的具体后果，其中几项是缺陷，需要构造场景复现。

1. **插话与 drain 失败叠加时事件不重送（7.7、8.2）。** 插话回调把正在运行的 drain 已经取走的事件当作已处理并标记完成；这个 drain 若以 7.7 表第四行的错误结束，窗口里锚点以外的事件和已经注入的插话消息都已从邮箱删除，不会再送给引擎。复现步骤：让两条用户消息合并为一个窗口，在 turn 进行中再发第三条，然后让引擎端点报错，检查这三条消息是否得到重试。
2. **`duoduo memory reclaim` 的提交与遗忘的锁文件退出（12.3）。** daemon 的遗忘在默认布局下提交失败、删除停在暂存区，已在v0.8.4 的还原 daemon 上实测（场景 06-forget-gc）。CLI 的 `duoduo memory reclaim` 删除 STALE 节点用的是逐行相同的一段代码，按同样的路径规则也会失败，这一点没有复现；`forgetMemoryEntry (R0e)` 在 `.git/index.lock` 存在时放弃这次遗忘的分支也没有测。
3. **效果记录判定词的小节名不一致（12.2）。** 解析函数 `parseUpdaterGuidanceVerdict (syt)` 只在 `updater guidance:` 小节下找判定词，intuition-weaver 提示词给出的模板用的是 `Board guidance:`，所以"变弱且已裁定删除的节点不发 revise 任务单"这条排除可能从不生效。
4. **entity-lint 的日期戳计数只匹配 2026 年（12.2）。** 实体档案的排序分数由文件大小与 `countDatedStampLines (yEe)` 数出的日期戳行数合成，而这个函数只数含 2026 年日期的行（不带连字符的 `YYYYMMDD` 写法还只认 1 至 9 月），其他年份的日期不参与排序。
5. **通知链深度的实际效果（4.3、8.1）。** v0.9.0 起 Claude 一次性调用按这次 drain 的深度逐跳累加，Codex、Grok 与 agy 在每次工具调用时读会话最近一次 drain 的深度，Claude 常驻流式会话停在建立 MCP 服务器时的值，pi 上恒为 0；这条循环保护对真实的互相通知循环能拦下多少，没有测过。
6. **orphan job 会话收到 Notify 之后（4.3）。** 向 job 已归档或已重建、但会话目录仍在的 job 会话键发 Notify 会照常投递；这个 actor 是否会在没有任务书的情况下调用模型，没有测过。
7. **分区会话里的后台 shell（7.6、11.3）。** 出厂分区的内置工具集里没有 `Agent`，但有 `Bash`；按 v0.9.0 的登记规则，Claude 分区会话由主代理在后台启动的 shell 会让输入通道保持到它结束，期间看门狗不启动，只有分区时限会中止它。一个超过分区时限的后台 shell 是否因此让这次运行记为 `timeout`，没有复现。复现步骤：给一个 Claude 分区的提示词加一句在后台运行 `sleep` 的指令，把 `max_duration_ms` 设得比它短，观察分区结果与 `hold-input idle watchdog` 日志。
8. **附件排进另一个会话时的送达时机（4.5）。** QueueOutboundAttachment 的 `session_key` 指向另一个会话时，文件进入那个会话的待发列表，应在那个会话下一次 turn 结束时发出。
9. **CHANGELOG 所说的 Grok 版本门（3.3）。** 上游 v0.9.0 CHANGELOG 写 "Grok version gate removed"，说可用性探测不再按版本拒绝 Grok；但 v0.8.10 的 `checkGrokAvailability (Gc)` 已经只运行 `grok --version`、不比较版本号，两版之间这个函数的差别只在超时与未安装时的说明文字。被移除的版本检查是否在更早的版本、在 bundle 之外（例如上游源码里未发布的分支），还是 CHANGELOG 描述的是别的检查，没有核对；验证方法是用 `tools/history.sh` 产出的各版本 bundle 查找 `checkGrokAvailability` 体内曾出现过的版本比较。

### 14.4 只因函数没有真名而标为未证实推测的项

正文里还有一批未证实推测，代码已在 pretty bundle 读到，缺的只是一个构建检查能核对的引用。多数在 cli bundle 里：cli bundle 的真名主要来自 `__export` 表，推断名映射登记的还只有少数函数，这些 CLI 函数因此没有真名。daemon bundle 入口代码里还有两个用 `new Set` 构造的顶层常量：只读 TCP 端口放行的方法集合，以及 `spine.cat` 脱敏时原样保留的事件类型集合。登记工具只接受函数、模块初始化器和字面量常量，这两个集合不属于任何一种，所以不能命名。前一个集合的六个成员已在v0.8.4 的还原 daemon 上全部实测（6.1、B.3）；后一个集合中能在没有模型时产生的成员已经实测，其余成员见 14.2 第 6 项。所以这两个集合不再列在这里。其余各项按节列出如下：

| 节 | 只因函数没有真名而未证实的主张 |
|---|---|
| 5 | `duoduo spine` 的本地读取（5.4） |
| 8 | stdio 会话键的构造（8.1） |
| 9 | CLI 对渠道适配器的安装、启动、环境变量传递与停止（9.1、9.3） |
| 12 | `duoduo memory reclaim` 的处理与删除函数（12.3） |

## 附录 A 短名与真名

本文 `真名 (短名)` 引用里的真名来自 esbuild 的 `__export` 表或登记过的推断名，短名是对齐版本的美化 bundle 里的 mangled 名。推断名里有一部分是上游自己的拼写。同作者的 `@openduo/protocol` 包直接发布 TypeScript 源码，daemon 把它的参数校验函数、错误描述函数和常量内联进 bundle 而不保留名字；本仓库按该包源码逐个配对后登记这些名字，记录在 `reconstruction/maps/published_daemon.json`（配对方法见 `docs/SOURCE_RECONSTRUCTION.md`）。esbuild 每次构建都重新 mangle，所以短名只对本文对齐的版本有效，跨版本请以真名为准。完整对照表按子系统列在 [`reconstruction/maps/RENAME_TABLE.md`](../reconstruction/maps/RENAME_TABLE.md)（cli 见 [`RENAME_TABLE_cli.md`](../reconstruction/maps/RENAME_TABLE_cli.md)），可读源码按子系统拆在 [`reconstruction/first-party/`](../reconstruction/first-party/)。

## 附录 B 事件类型与 RPC 方法全集

本附录列出三份名单，用来区分三类容易混淆的名字：写进事件日志的事件类型、控制面的 RPC 方法、只读 TCP 端口放行的方法。进程内总线事件（例如 `session.wake`、`cadence.tick`）与 `route.deliver` 的来源类型（例如 `notify`、`self-wake`）都不是落库事件类型，见 5.2。

### B.1 落库事件

经 `createSpineEvent (Yt)` 封装、再经 `atomicAppendEvent (Xt)` 写入事件日志的类型一共 15 种；bundle 中这两个函数的调用点一一对应，没有绕过封装直接追加的写入。各类型的写入方与写入时机见 5.2；下表补充每种事件的 `source.kind`，第 11.2 节的活动指纹与 gap-lint 按它区分内部与外部事件（`cadence`、`meta`、`system`、`runner`、`route`、`gateway` 为内部来源）。

| 类型 | `source.kind` | 写邮箱指针 | 正文 |
|---|---|---|---|
| `channel.message` | 渠道给出的 `source_kind`；经 HTTP 调用且未给时为 `rpc` | 路由目标为 session 且不是 `void` 会话时写；`void` 会话改写一条出站记录（3.1） | 5.1、6.2 |
| `channel.command` | 同上；`session.compact` RPC 发出的为 `rpc`，空闲压缩扫描器发出的为会话索引里记录的渠道种类 | 只有 `/compact` 与带参数的注入提示写 | 6.2、8.4 |
| `channel.attached` | 由会话键推出的渠道种类 | 否 | 5.2 |
| `route.deliver` | `route` | 默认写；`walOnly` 时、目标为 `void` 会话时不写（后者改写一条出站记录） | 4.3、5.1、10.3 |
| `agent.result` | drain 为 `runner`，网关命令回复为 `gateway`，后台分区为 `meta` | 否 | 5.2、6.2、11.3 |
| `agent.error` | drain 与 `handleDrainError (ZA)` 为 `runner`，后台分区为 `meta` | 否 | 7.7、11.3 |
| `agent.tool_use`、`agent.tool_result` | drain 为 `runner`，后台分区为 `meta` | 否 | 5.2、11.3 |
| `job.spawn` | 扫描器为 `cadence`；会话管理器与 `job.create` 为 `job` | 只有扫描器写的这一条带指针 | 5.1、10.2 |
| `job.complete`、`job.fail` | `job` | 否（结果另经 `route.deliver` 投递给 owner） | 10.3 |
| `system.cadence_tick` | `system` | 否 | 11.1 |
| `config.changed` | `rpc` | 否 | 5.2 |
| `channel.sent` | `gateway`（`source.name` 与 `source.channel_id` 为调用方给出的渠道 id） | 否 | 9.2 |
| `external.record` | 调用方在 `spine.record` 里给出的 `source`，不能是上面六个内部来源名，也不能是 duoduo 会话键的前缀；`session_key` 为 `<source>:<conversation>` | 否 | B.2 |

按这张表与 11.2 的判定可以直接推出：job 的生命周期事件、渠道挂接、配置变更，以及 `session.compact` 与空闲压缩发出的 `/compact`，都算外部活动，都会改变 11.2 的活动指纹；`external.record` 的来源不可能是内部来源名，所以也总算外部活动（静态阅读推出）。

### B.2 控制面 RPC 方法

`createDaemon (eIt)` 的分发函数按方法名逐个比较，识别下面 43 个方法，其余方法返回 `-32601`；三个监听器共用这一个分发函数（6.1）。处理函数抛出的参数错误返回 `-32602`，runtime 取值不合法抛出的 `InvalidRuntimeError`（3.1）返回 `-32603` 并带原说明。表中按用途分组，"处理"一栏给出处理函数的真名；处理逻辑直接写在分发函数里的方法标"内联"。表中 36 个方法都在v0.8.4 的还原 daemon 的 unix socket 上逐个调用过（场景 02-rpc-catalog）：以 `{}` 为参数调用时，有参数检查的方法都返回 `-32602`；以合法参数调用时，调用记录里都出现"处理"一栏所列的函数；`dashboard` 与不存在的方法名返回 `-32601 Method not found`（confirmed）。

| 分组 | 方法 | 处理 | 正文 |
|---|---|---|---|
| system | `system.shutdown` | 内联：先响应，再向自身发 SIGTERM | 6.1 |
| system | `system.runtime.info` | 内联：返回实例身份；带 `source_kind` 时附该种类的 `new_session_workspace` | 3.2、9.1 |
| system | `system.status` | 内联：健康状态、心跳、会话、主会话（v0.8.7 起的 `main_session` 字段）、轮转表与记忆检查状态 | 8.6、11.1、12.2 |
| system | `system.config` | `buildSystemConfigReport (kRt)` | 3.7、4.3、8.3 |
| channel | `channel.describe` | `describeChannelInstance (PRt)`；渠道 runtime 被拒时以错误返回拒绝说明 | 3.1、9.1 |
| channel | `channel.spawn` | `upsertChannelSpawnDescriptor (GRt)`；可带 `session_key`，只接受渠道会话键，键已属于另一个渠道时拒绝，否则建好会话描述与状态并绑定到这个渠道 | 3.3、9.1 |
| channel | `channel.ingress` | `ingestChannelMessage (Jpe)`；带 `channel_id` 时先校验它，再由 `bindSessionSourceChannel (ECe)` 写进会话状态的 `source_channel_id` | 6.2 |
| channel | `channel.command` | `ingestChannelCommand (Bv)`；`channel_id` 的处理同上 | 6.2 |
| channel | `channel.file.upload`、`channel.file.download` | 内联 | 9.1 |
| channel | `channel.pull` | 内联；能力声明由 `recordChannelCapabilityDeclaration (IRt)` 记录，积压由 `readOutboxRecordsPastCursor (zS)` 读取；WebSocket 订阅带 `advance: "ack"` 时推送不移动游标，只有 `channel.ack` 移动 | 6.3 |
| channel | `channel.sent` | 内联（v0.8.10）：参数由 `isChannelSentParams (HU)` 校验，追加一条 `channel.sent` 事件，不写邮箱指针 | 9.2 |
| channel | `channel.ack` | 内联；by_id 索引缺失时由 `backfillOutboxByIdIndexFromReplay (II)` 补建 | 6.3 |
| session | `session.list` | `listSessionIndexSummaries (yO)`；`deliverable: true` 时由 `filterDeliverableSessions (xht)` 去掉 Notify 会拒投的会话 | 4.3、8.1 |
| session | `session.archive` | `archiveSessionIfQuiescent (CRt)`，移动文件的是 `archiveSessionAndArtifacts (Qxe)` | 8.2 |
| session | `session.set_alias` | `runSessionSetAliasRpc (ARt)` → `setSessionAliasWithMainRole (zxe)`（涉及 `main` 时检查调用方与 `move`），再由 `setSessionAliasAndReindex (PO)` 写入，写显示名的是 `updateSessionDisplayName (Lq)` | 8.1、8.6 |
| session | `session.notify` | `deliverExternalSessionNotify (WN)`；参数 `target`、`message`、`source`、`force`，以及 `idempotency_key`（重放时由 `replayIdempotentSessionNotify (jRt)` 返回首次结果）、`exact_key`（目标按完整会话键匹配，由 `resolveSessionByExactKey (DRt)` 解析，不解析别名）、`in_reply_to`、`caller_session`（另一个存在的会话时以该会话的身份投递，不存在时返回 `unknown_caller`） | 4.3、8.5 |
| session | `session.wake` | `scheduleSessionWakeRecord (MRt)`；目标为 `void` 会话时以 `void_session` 拒绝 | 4.4、8.5 |
| session | `session.model` | `readOrSetSessionModel (FRt)` | 3.4、8.5 |
| session | `session.effort` | `readOrSetSessionEffort (zRt)` | 3.4、8.5 |
| session | `session.compact` | `enqueueSessionCompactCommand (URt)`；目标为 `void` 会话时以 `void_session` 拒绝 | 6.2、8.5 |
| session | `session.config` | `applySessionConfigVerb (BRt)`，改配置后由 `appendConfigChangedEvent (n_)` 追加 `config.changed` | 3.3、5.2 |
| job | `job.create` | 内联，参数由 `isJobCreateParams (WU)` 校验 | 10.1 |
| job | `job.get`、`job.list`、`job.archive`、`job.reschedule`、`job.interrupt` | 内联 | 10.4 |
| pi worker 回调 | `job.manage` | `runManageJobTool (HSe)` | 4.1、6.1 |
| pi worker 回调 | `session.manage`、`notify.send`、`wake.set` | ViewSessions、Notify、RemindDuoduo 的工具体：`runViewSessionsTool (pke)`、`runNotifyTool (Nke)`、`runRemindDuoduoTool (Uke)` | 4.1、6.1 |
| pi worker 回调 | `attachment.queue`（v0.9.0） | QueueOutboundAttachment 的工具体 `runQueueOutboundAttachmentTool (vke)` | 4.1、6.1 |
| 其他 | `usage.get` | 内联；读取 `readDrainRecords (ng)`、`readGlobalUsageTotals (Y2)`、`readAllSessionSummaries (Z2)` | 7（关键数据结构）、11.3 |
| 其他 | `spine.tail` | `readSpineTail (lEe)` | 5.4 |
| 其他 | `spine.cat` | `runSpineCatRpc (JIe)`：接受 `duoduo spine cat`/`show` 的过滤参数，读事件日志并返回渲染后的文本；`redact: "external"` 时 `body.mail` 事件原样保留，其余事件不属于渠道会话时丢弃，渠道会话里只有 `channel.message`、`agent.result`、`external.record` 等少数类型、外部 notify 的投递和发往 `void` 会话的投递保留正文，工具事件只留工具名与是否出错，其余事件只留事件头 | 5.4 |
| 其他 | `spine.record` | `recordExternalSpineEvent (GIe)`：追加一条 `external.record` 事件，不写邮箱指针、不唤醒任何会话；`source` 是内部来源名或会话键前缀时由 `checkReservedRecordSource (tkt)` 以 `reserved_source` 拒绝；带 `dedup_key` 时经去重表判重，重复时返回首次的事件 id 与 `duplicate: true` | B.1 |
| 其他 | `spine.activity` | `readSpineActivityWindow (cEe)`（v0.8.9）：参数 `window` 只能是 `15m` 或 `1h`（`isSpineActivityParams (tq)`）；从当天、必要时再从前一天的事件日志文件末尾向前读，收集窗口内每个事件的时间、会话键、类型、是否为出错的工具结果，以及后台分区事件的分区名，按时间正序返回；只读端口放行 | 5.4、6.1 |
| 其他 | `dashboard.share`、`dashboard.share_public`、`dashboard.share_status`、`dashboard.share_stop` | `createDashboardShareManager (X0e)`（v0.8.9；`dashboard.share_public` 为 v0.8.10 新增）：经 tailcat 隧道把一个带 PIN 的 owner 或 public 分享监听器临时分享出去，见 6.1 末尾；`ttl_minutes` 与 `max_viewers` 给出时须为正整数（`isDashboardShareParams (HR)`），`dashboard.share_stop` 的 `kind` 给出时须为 `owner` 或 `public`（`isDashboardShareStopParams (nq)`），否则返回 `-32602`；分享失败抛出的 `DashboardShareError (Ki)` 返回 `-32603` 并带原说明 | 6.1 |
| 其他 | `memory.read` | `readMemoryFileForRpc (W0e)`：读取记忆目录下的一个文件，路径先按字面、再按 realpath 检查必须在记忆目录内，越界、不存在与目录都以 `-32602` 拒绝 | 12 |

五个 pi worker 回调方法只接受带有效 worker 口令的调用，带口令的调用也只能使用这五个方法（6.1）；实测中不带口令调用当时的四个方法都返回 `-32001`，不进入工具体（v0.9.0 新增的 `attachment.queue` 走同一个检查分支，静态阅读）。实测还看到两类错误码：`job.interrupt` 找不到 job 时返回 `-32011`；`job.create` 校验失败与对已归档 job 的 `job.archive` 返回 `-32603`，理由放在 `data` 字段（10.1、10.4）。`spine.cat` 用 `show` 指定的事件不存在、或被 `redact: "external"` 丢弃时，也返回 `-32603`，`data` 为 "Event <id> not found in <date>."，而不是参数错误 `-32602`（场景 09-spine-redaction）。代码里另有三个渠道方法的错误码：`channel.ingress` 与 `channel.command` 在目标会话正在归档时返回 `-32011`、工作目录不可用时返回 `-32010`，`channel.ack` 在会话正在归档时返回 `-32002`（`code: -32010`（`createDaemon`）；`code: -32002`（`createDaemon`）；6.2、6.3）（confirmed）。其余方法在 unix socket 与远程监听上都可用，本机 TCP 端口只放行 B.3 的六个。

### B.3 只读 TCP 端口放行的方法

本机 TCP 端口（默认 20233）只放行七个只读方法：`system.status`、`usage.get`、`job.list`、`spine.tail`、`spine.activity`、`system.runtime.info`、`system.config`；其他方法以 HTTP 200 返回 `-32601`，消息为 "Method not available on read-only endpoint"（6.1）。这个集合是一个没有真名的模块级常量，集合的存在与拒绝逻辑由 `createDaemon (eIt)` 里的调用点确认。在v0.8.4 的还原 daemon 上经 TCP 逐个调用 B.2 的 36 个方法与两个未知名字（场景 02-rpc-catalog），恰好这六个返回结果，其余都以 HTTP 200 返回这条 `-32601`，带合法参数的 `spine.cat`、`memory.read`、`spine.record` 也一样，所以放行检查发生在分发与参数检查之前（confirmed）。放行的 `spine.tail` 返回未经脱敏的原始事件（6.1）。

### 证据表

| 机制主张 | 代码证据 | 置信 |
|---|---|---|
| 落库事件的 15 种类型与写入方 | `createSpineEvent (Yt)`；`atomicAppendEvent (Xt)`；逐类引用见 5.2 的证据表；`external.record` 见下一行 | confirmed（bundle 中 `createSpineEvent` 的 24 处调用与 `atomicAppendEvent` 的 24 处调用一一对应） |
| `external.record` 由 spine.record 写入，来源为调用方给出的名字，内部来源名与会话键前缀被拒，不写邮箱指针 | `type: FA, source: { kind: r.source },`（`recordExternalSpineEvent`）；`${r.source}:${r.conversation}`（`recordExternalSpineEvent`）；`i = tkt(r.source);`（`recordExternalSpineEvent`）；`reason: "reserved_source",`（`checkReservedRecordSource`）；`duplicate: !0`（`recordExternalSpineEvent`） | confirmed（函数体内只有 `createSpineEvent (Yt)` 与 `atomicAppendEvent (Xt)` 两次写入，没有邮箱写入；事件类型取自一个值为 `"external.record"` 的模块级常量，尚无真名） |
| void 会话不写邮箱指针，改写出站记录 | `"[gateway] void-session event (outbox, no enqueue)"`（`appendBeforeExecuteGateway`）；`"[route] delivered to void session outbox (no mailbox, no wake)"`（`deliverRouteEventToSession`） | confirmed |
| 渠道消息与命令的来源种类取自调用方 | `kind: t.sourceKind,`（`appendBeforeExecuteGateway`）；`I = T.source_kind ?? (ne?.wsSubscriberId ? "ws" : "rpc")`（`createDaemon`） | confirmed |
| 渠道挂接的来源种类是会话键推出的渠道种类 | `name: "session-manager"`（`createSessionManager`）；`channel_kind: oe,`（`createSessionManager`） | confirmed |
| 会话间投递的来源种类缺省为 route，调用方都不另给 | `kind: s ?? "route"`（`deliverRouteEventToSession`）；`sourceKind: "route",`（`deliverExternalSessionNotify`）；`sourceKind: "route",`（`runNotifyTool`） | confirmed（其余调用方不传 `sourceKind`） |
| drain、网关与后台分区的来源种类 | `kind: "runner",`（`handleDrainError`）；`kind: "runner",`（`drainSessionMailbox`）；`kind: "gateway",`（`replyToGatewayCommandEvent`）；`kind: "meta",`（`createMetaSession`）；`kind: "runner",`（`createDrainExecutionEventRecorder`）；`kind: "runner",`（`emitDrainOutputRecords`） | confirmed（drain 路径上 `agent.tool_use` 与 `agent.tool_result` 由 `createDrainExecutionEventRecorder (lxt)` 写，`agent.result` 由 `emitDrainOutputRecords (wp)` 写） |
| job、心跳与配置变更的来源种类 | `kind: "job",`（`createJobSessionFinalizer`）；`name: "job-scanner"`（`scanAndSpawnDueJobs`）；`name: "cadence"`（`runCadenceTick`）；`name: "session.config"`（`appendConfigChangedEvent`） | confirmed |
| 两条 `/compact` 路径的来源种类 | `sourceKind: "rpc",`（`enqueueSessionCompactCommand`）；`let j = x.channel_kind,`（`createIdleCompactSweeper`） | confirmed |
| 分发函数识别 43 个方法，未匹配的返回 -32601；InvalidRuntimeError 与 DashboardShareError 返回 -32603 | `O.method === "system.shutdown"`（`createDaemon`）；`O.method === "spine.tail"`（`createDaemon`）；`O.method === "spine.activity"`（`createDaemon`）；`O.method === "dashboard.share"`（`createDaemon`）；`O.method === "channel.sent"`（`createDaemon`）；`} else if (A.method === "attachment.queue") {`（`createDaemon`）；`message: "Method not found"`（`createDaemon`）；`T instanceof mv ? P.error = {`（`createDaemon`）；`T instanceof Ki ? P.error = {`（`createDaemon`） | confirmed（`createDaemon` 中 `O.method === "…"` 的比较共 43 个互不相同的方法名，`appendixSets` 检查从 bundle 推出同一个集合） |
| `system.status` 报告主会话 | `main_session: ORt(v)`（`createDaemon`） | confirmed（报告主会话的函数尚无真名） |
| 三个新方法的处理函数 | `O.method === "memory.read" ? P.result = await W0e(g, O.params)`（`createDaemon`）；`O.method === "spine.cat" ? P.result = await JIe(g, O.params)`（`createDaemon`）；`O.method === "spine.record" ? P.result = await GIe(g, O.params)`（`createDaemon`） | confirmed |
| memory.read 的路径检查 | `is outside duoduo's memory`（`readMemoryFileForRpc`）；`a = await nA.realpath(e.memoryDir), u = await nA.realpath(s)`（`readMemoryFileForRpc`）；`T instanceof rd \|\| T instanceof bp ? P.error = {`（`createDaemon`） | confirmed |
| spine.cat 的 redact | `s = r.redact === "external" ? await jpe(e) : null;`（`runSpineCatRpc`）；`listVoidChannelSessions (jpe)`；`redactSpineEventForExternal (ekt)` | confirmed；各类型的保留与删减规则见 6.1，其中渠道消息、agent.result、external.record、route.deliver 与事件头的规则在v0.8.4 的还原 daemon 上实测（场景 09-spine-redaction） |
| channel.spawn 的 session_key、channel.ingress 与 channel.command 的渠道绑定 | `channel.spawn creates channel sessions only.`（`upsertChannelSpawnDescriptor`）；`channel.spawn does not move a session to another channel.`（`upsertChannelSpawnDescriptor`）；`await ECe(g, T.session_key, T.channel_id);`（`createDaemon`）；`source_channel_id: n`（`bindSessionSourceChannel`） | confirmed |
| channel.pull 的 advance: "ack" | `L = he.advance === "ack"`（`createDaemon`）；`Ae && !L && ke.method === "session.output"`（`createDaemon`）；`onDelivered: async fe => { lt \|\| await Y6(g, Ke, X, fe);`（`createDaemon`） | confirmed |
| session.list 的 deliverable | `l = n.deliverable ? await xht(r, u, i) : u`（`listSessionIndexSummaries`）；`(await al(e, i.session_key, n)).refused \|\| r.push(i);`（`filterDeliverableSessions`） | confirmed |
| session.notify 的新参数 | `session.notify:${JSON.stringify(u)}`（`deliverExternalSessionNotify`）；`s = r.exact_key ? DRt(n, o) : $p(n, o);`（`deliverExternalSessionNotify`）；`notify_in_reply_to: r.in_reply_to.trim()`（`deliverExternalSessionNotify`）；`reason: "unknown_caller",`（`deliverExternalSessionNotify`）；`notify_source_session_key: p`（`deliverExternalSessionNotify`）；`replayIdempotentSessionNotify (jRt)` | confirmed |
| 有真名的处理函数 | `P.result = await WN(g, y, v, T, j)`（`createDaemon`）；`P.result = await FRt(v, B, T)`（`createDaemon`）；`P.result = await GRt(g, v, T)`（`createDaemon`）；`P.result = await kRt(g)`（`createDaemon`） | confirmed |
| 会话管理类方法的处理函数及其调用的具名函数 | `P.result = await yO(v, _, T, g, j)`（`createDaemon`）；`P.result = await CRt(g, e.sessionManager, v, T)`（`createDaemon`）；`P.result = await ARt(g, y, v, T, j)`（`createDaemon`）；`P.result = await BRt(g, v, T)`（`createDaemon`）；`let u = await Qxe(e, i)`（`archiveSessionIfQuiescent`）；`let i = await Lq(e.paths, t, n, {`（`setSessionAliasAndReindex`）；`r === "get" ? void 0 : await n_(e, {`（`applySessionConfigVerb`） | confirmed |
| pi worker 回调方法交给对应的工具体 | `let R = await Cy(A.params, {`（`createDaemon`）；`let R = await zy(A.params, {`（`createDaemon`）；`let R = await Dy(A.params, {`（`createDaemon`）；`let R = await Oy(A.params, {`（`createDaemon`）；`let R = await Ly(A.params, {`（`createDaemon`） | confirmed |
| pi worker 回调方法与口令 | `requires a pi worker token`（`createDaemon`）；`Method not available to pi worker callers`（`createDaemon`） | confirmed |
| 只读端口的放行集合与拒绝 | `if (G && !RCe.has(T.method))`（`createDaemon`）；`message: "Method not available on read-only endpoint"`（`READ_ONLY_METHOD_ERROR`） | confirmed（集合存在与拒绝逻辑）；六个方法名在v0.8.4 的还原 daemon 上实测（场景 02-rpc-catalog），集合本身是没有真名的模块级常量 |
