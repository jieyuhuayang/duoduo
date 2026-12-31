# duoduo 的 Rust 内核（v0.10.0 证据文档）

> **对齐版本**：`@openduo/duoduo` v0.10.0 与它的平台包 `@openduo/duoduo-kernel-linux-x64-gnu`。对照对象是 v0.9.1，即最后一个 JavaScript 版 daemon。正文逐条写明一个事实属于哪个版本。
> **v0.10.1 的变化在第 16 节。** 从 v0.10.1 起，上游发布的内核剥离了符号表，本仓库的索引工具读不出函数，所以第 1 至 15 节与附录仍描述 v0.10.0，v0.10.1 只记录实际运行时看到的行为，没有函数级证据。被 v0.10.1 改变的主要规则，在原处注明"见第 16 节"。
> **读者**：要核对 daemon 机制、或从 v0.9.1 升级的工程师与运维者。
> **姊妹文档**：[INTERNALS](./AGENT_INTERNALS_ANALYSIS.md) 是 v0.9.1 daemon 的证据文档，本文第 1 至 13 节与它的同号节讲同一主题，没有变化的规则只引用不重复；[ARCHITECTURE](./ARCHITECTURE_ANALYSIS.md) 讲安装、升级与运维命令；[GUIDE](./DUODUO_FRAMEWORK_GUIDE.md) 是不要求代码知识的入门。取证工具与场景在 [`../reconstruction/kernel/`](../reconstruction/kernel/README.md)。

## 结论

**v0.10.0 的 daemon 是一个 Rust 可执行文件，它按 v0.9.1 的规则重新实现了整个运行时：磁盘上的文件、事件类型、系统提示、工具、调度和恢复在对照场景里基本相同；真正改变的是进程与锁的结构、消息进入运行中 turn 的规则、归档、Claude Code 与 pi 的启动方式，以及少数使 v0.10.0 不如 v0.9.1 的回归。**

上游称这个可执行文件为 kernel，本文称"内核"。它和工作目录 `~/aladuo`（上游也叫 kernel）是两样东西，后者在本文写作"kernel 目录"。内核做的事与 v0.9.1 的 `daemon.js` 相同：保存事件、调度、控制并发、启动引擎、提供控制面；需要判断的事仍交给模型。CLI、渠道适配器和 `duoduo` 的聊天界面仍是 JavaScript。

### 升级之前要知道的回归

下面三项是 v0.10.0 相对 v0.9.1 变差、且出错时用户或状态报告看不出来的地方。第一项最容易遇到。

| 回归 | 什么时候发生 | 怎样发现 | 怎样处理 |
|---|---|---|---|
| Claude 渠道会话收不到任何回复，也没有任何记录 | Claude Code 进程在启动阶段就退出。实测到的真实原因是以 root 运行 daemon 而没有设置 `IS_SANDBOX=1` | 消息发出后没有回复；daemon 日志、事件日志、会话的 `last_error` 里都没有这次失败的记录 | 以运行 daemon 的用户手动启动一次 Claude Code，看它打印什么。以 root 运行时改用普通用户；确实需要 root（例如容器里）时，在 `~/.config/duoduo/.env` 里写 `IS_SANDBOX=1` 并重启 daemon |
| agy 渠道会话收不到任何回复 | 渠道的引擎是 agy，且生效的 `prompt_mode` 为 `override` | 会话 `state.json` 的 `last_error` 里有拒绝说明，daemon 的标准错误里有一行 `Unable to run foreground turn` | 从该会话的渠道配置里删去 `prompt_mode: override`，或改成 `append`，再发一条消息 |
| 记忆的遗忘 GC 不再运行 | 总是如此。这项功能默认关闭，所以只影响打开过 `ALADUO_EXP_MEMORY_CHECK` 与 `ALADUO_EXP_MEMORY_FORGET` 两个开关的部署 | `system.status` 仍报告 `forget_enabled: true`，不能作为依据 | 需要清理时手动运行 `duoduo memory reclaim --tag=<说明>`，先加 `--dry-run` 看清单 |

`IS_SANDBOX=1` 写进 `.env` 后，以 root 运行的 daemon 启动的 Claude Code 不再立即退出，会话取得引擎会话 id（confirmed(实测)，一次性运行）。前两项里消息没有丢：它留在邮箱里，修好原因之后，下一条消息到来或 daemon 重启时才执行，只修好原因不会触发它。如果正是这条消息使进程退出，下一条消息会跟着失败。job 与后台分区不受第一项影响，它们照常记录失败。还有一种少见的同类情形：Claude Code 在等待 daemon 答复时退出，也可能不回复，取决于两件事的先后，但会留下 `last_error`。证据与机制见 7.5，遗忘 GC 见 12.2（confirmed(实测)，场景 `36-claude-start-failure`、`36-silent-failure`、`46-forget`）。

**v0.10.1 只修好了第二项。** agy 渠道现在收到拒绝说明；第一项和第三项在 v0.10.1 上重跑同样的场景，结果不变（confirmed(实测)，16.3）。

另有两处诊断信息变少，会使排查更难：引擎崩溃后的错误文字不再带引擎写到标准错误的内容，日志里也没有（7.4；v0.10.1 对 Claude 恢复了这部分内容，16.3）；没有 owner、又没有主会话的失败 job 不再写"无法投递"的警告，只能从事件日志查到（10.3）。

### 用户会感觉到的变化

- **说的话更早被读到。** 人的消息现在也能加入由系统事件启动的 turn，带图片或文件的消息同样加入；排在它前面的通知随它一起进入。模型在可能还没有读到它时调用 Skip，会被拒绝（7.2、4.2）。
- **归档不再丢设置。** `session.archive` 保留聊天的项目目录与引擎，空闲会话可以直接归档，主会话被拒绝归档（8.4）。
- **job 能及时收到通知；开始运行之后被打断的一次性 job，即使还有未读通知也不再重跑**（10.4、10.5）。
- **pi 需要自己安装。** 没有 `pi` 命令时，pi 不被列出，已有的 pi 会话拒绝执行（3.6）。
- **可以查看订阅额度。** `duoduo usage quota` 显示 Claude 与 Codex 报告的已用比例和重置时间（3.8）。
- **随平台包安装的 Claude Code 至少是 2.1.354。** 上游说明这一版换了默认模型与默认推理力度，没有指定模型的会话会随之改变；内核对此不做任何事（3.7）。具体装到哪个版本取决于安装的日期，因为依赖写的是一个范围。

### 运维者要知道的变化

- **安装依赖一个平台包。** 必须保留 npm 的 optional dependencies。上游说明支持的平台是 Apple 芯片的 macOS 11 及以上、glibc 2.35 及以上或 musl 的 Linux x64 与 arm64；Intel Mac 与 Windows 不支持，应留在 v0.9.1（来自 CHANGELOG；CLI 按平台查找的包见 `cli:resolveInstalledKernelPath (Ou)`）。
- **从 v0.9.x 升级的 macOS 主机要多重启一次。** 升级命令由旧 CLI 执行，launchd 仍经 Node 启动 daemon；用新 CLI 再运行一次 `duoduo daemon restart`，launchd 才直接启动内核（来自 CHANGELOG，未在 macOS 上运行）。
- **没有远程管理端口了。** 只剩本机只读 TCP 与 unix socket 两个监听器；`ALADUO_DAEMON_HOST` 与 `ALADUO_REMOTE_PORT` 只产生一行警告，`duoduo daemon token new` 已删除（6.1）。
- **进程写锁改用操作系统的文件锁。** 被强制结束的 daemon 可以立即接管；手工删除 `run/locks` 会在半分钟内停掉正在运行的 daemon（8.1）。
- **引擎修好后不必重启 daemon**，Claude 也不例外；`CLAUDE_CODE_EXECUTABLE` 写错时启动日志就会报告 Claude 不可用（3.2）。
- **JSON-RPC 的 `job.create` 已删除**，新增 `session.interrupt`、`session.prompt`、`skip.decide`，共 41 个方法（附录 A.2）。
- **新增操作员终端 `duoduo console`**，会话可以用 `duoduo channel cli send` 向操作员提问（第 14 节）。
- **新建的数据目录权限收紧为 0700**，升级的主机不会自动改正旧目录（5.2）。

### 没有改变的

以下各项在同样步骤下与 v0.9.1 逐行比较，结果相同或只差文中写明的细节：事件日志的格式、写入次序与 15 种事件类型（第 5 节、附录 A.1）；被强制结束后的恢复，包括"已写日志、未写邮箱指针"的事件仍不会执行这个缺口（5.5）；去重键的规则（5.3）；六层系统提示与瞬时块（第 2 节）；六个自操作工具的说明、参数和分配（4.1）；切批规则、`/cancel`、并发池与空闲回收（第 7、8 节）；会话配置分层（第 9 节）；五种 job 调度规则、结束状态与投递（第 10 节）；分区的选择、冷却与退避（第 11 节）；记忆检查的十二类任务单（12.1）；指令指纹（第 13 节）；首次启动写出的文件（11.4）。只读 TCP 端口仍放行同样的七个方法（附录 A.3）。

## 证据约定

**这里没有还原出的源码，也没有等价性证明。** v0.9.1 的 daemon 有一份与发布包 AST 全等、可运行的还原源码；Rust 编译丢掉了局部变量、类型和被内联的函数，做不到这一点。本文对 v0.10.0 daemon 的陈述来自两类证据，对 v0.9.1 daemon 的陈述来自还原源码（写作 `` `真名 (短名)` ``）和同一批场景在 v0.9.1 上的运行；CLI 的陈述来自 v0.10.0 的还原 cli（写作 `` `cli:真名 (短名)` ``）。

置信分三种写法：

- `confirmed(静态)`：读过对应函数的汇编大纲或反汇编，引用能由内核索引核对。它能证明函数存在、持有某条文字、调用另一个函数，以及读到的分支结构。
- `confirmed(实测)`：真实的 v0.10.0 内核在隔离环境里按场景运行得到的结果。写明"两版相同"的，同样的步骤在 v0.9.1 上也跑过。注明"一次性运行"的没有写成场景，不能用命令重跑。
- `未证实推测`：同时写明缺什么证据，汇总在第 15 节。

内核代码的引用有四种，都由 `reconstruction/kernel/verify_citations.mjs` 对照已提交的索引核对：完整路径 `kernel::wal::append`；源文件 `kernel:src/daemon/shares.rs`；某函数持有的文字 `"ready"`（`kernel::daemon::serve`）；内嵌文档里的原文，例如 `"batchSize": 5`（`kernel::daemon::turn_input::GUIDE`）。文字里的 `{}` 表示一个参数。核对程序只能证明被引用的函数里有这段文字，不能证明旁边的中文描述正确。

以下事情这套方法证明不了，读结论时要一并考虑：

- **没有接触真实模型和真实引擎。** 场景用脚本冒充五个引擎的命令行程序（下文称"替身"），按各自的协议应答。所以结论只覆盖 duoduo 发出什么、收到应答后做什么；真实的 Claude Code、Codex、Grok、agy、pi 如何反应不在范围内。唯一的例外是随包的 Claude Code，在模型地址指向关闭端口的条件下启动过，用来确认它在启动阶段的退出方式。
- **否定性结论较弱。** 索引里找不到一个函数，可能只是它被内联了；约 1.8% 的调用是间接调用，目标未知；条件没有触发的分支没有运行证据。
- **只检查了 linux x64 glibc 这一份二进制。** macOS、arm64 与 musl 的内核由同一份源码编译，没有运行也没有检查。
- **场景经 `dist/release/daemon.js` 启动内核**，没有经过 CLI 的启动、升级路径，那部分的依据是阅读 cli，以及 ARCHITECTURE 里标为"实测，cli 直接启动"的一次性运行（只有 Linux x64）。

场景在 [`../reconstruction/kernel/scenarios/`](../reconstruction/kernel/scenarios/)，正文用文件名称呼（`42-job-control`），第 10 至 14 节里也只写编号（场景 42）。附录 B 把每一节对应到 INTERNALS 的节与支持它的场景。

## 1 端到端路径与进程结构

一条消息在 v0.10.0 里经过的步骤与 v0.9.1 相同，差别在执行它们的进程结构：会话数据全部由一个线程写，引擎都是内核直接启动的子进程。

### 1.1 一条消息的路径

一条渠道消息依次经过以下各步，每一步的规则在括号里的节展开（confirmed(静态)；写入次序另有实测，见 5.1）：

1. HTTP 或 WebSocket 收到 `channel.ingress`，`kernel::rpc::control::authorize` 按监听器与方法的权限类别放行（6.2），`kernel::daemon::Host::dispatch` 把它交给应用线程（1.2）。
2. `kernel::rpc::ingress::admit` 检查来源，`kernel::daemon::gateway::Gateway::begin` 登记去重键、写入站快照，经 `kernel::wal::append` 写事件日志，然后决定由网关直接回答还是写邮箱指针（第 5 节、6.4）。
3. 会话没有 turn 在运行时，`kernel::daemon::turn_batch::select` 从邮箱切出一批事件；有 turn 在运行时，`kernel::daemon::foreground::Session::offer` 判断能否加入它（第 7 节）。
4. `kernel::daemon::actor_prompt::assemble_layers` 装配系统提示，`kernel::daemon::turn_input::context::assemble` 拼出瞬时块，内核启动或沿用一个引擎进程并交给它这一轮的输入（第 2、3、13 节）。
5. 引擎的工具调用与结果写回事件日志，最后的回复写成出站记录和 `agent.result` 事件，邮箱项删除，渠道经订阅或拉取取走回复（6.5）。

job 的扫描（第 10 节）和心跳（第 11 节）是另外两个入口，它们的命令进入同一个应用线程。

### 1.2 会话数据由一个线程写

daemon 由一个处理网络的异步运行时和一个应用线程组成，请求经一个进程内通道逐条交给应用线程，应用线程处理完一条再取下一条（confirmed(静态)）。`kernel::daemon::run_with` 解析路径与端口后，用单线程的 tokio 运行时执行 `kernel::daemon::serve`；HTTP 与 WebSocket 收到的每个调用经 `kernel::daemon::Host::dispatch` 变成一个命令发进通道，`kernel::daemon::application` 在循环里接收命令并调用各个处理函数，写事件日志、邮箱、会话状态、出站记录的函数都由它调用。引擎事件、心跳、job 扫描与空闲检查也作为命令进入同一个循环。在这个线程之外写 duoduo 数据文件的，静态阅读找到两处：每次心跳的记忆检查在自己的线程 `"memory-check"`（`kernel::daemon::foreground::Sessions::beat`）里运行，由 `kernel::daemon::cadence_memory::tick` 写它的报告与给分区的收件文件；网络线程每 30 秒刷新写锁文件（confirmed(静态)）。

v0.9.1 的 JavaScript 也只有一个主线程，差别在于让出执行权的时机：它每次读写文件都让出，两个请求的步骤可以交错，所以需要按键异步互斥 `runWithSessionMutex (zi)`（INTERNALS 8.2）；内核的应用线程用同步文件调用做完一个命令，中间不会插入别的命令。索引里没有与这个互斥对应的函数。归档标记也随之失去作用：入站时查询"会话是否正在归档"的 `<kernel::daemon::gateway::Gateway as IngressOwner>::archiving` 的函数体固定返回假，所以"会话正在归档"的错误文字 `"Session is being archived. Retry after session.archive completes."`（`kernel::rpc::ingress::admit`）仍在代码里，但在这条路径上不会返回；`<kernel::daemon::gateway::Gateway as SessionCommands>::archiving` 同样固定返回假（confirmed(静态)，已读反汇编）。

单线程写入带来的一个可测差别在去重上，见 5.3。

五个只读方法 `spine.cat`、`spine.tail`、`spine.activity`、`usage.get`、`memory.read` 不占用应用线程：应用线程把它们交给阻塞线程池执行，读事件日志时不会挡住其他请求（confirmed(静态)，`kernel::daemon::application` 的分支与 `kernel::rpc::kernel::Kernel::with_detached_reads`；`usage.get` 只在读取缓存之外的数据时转交）。`/readyz` 则相反，它的检查作为一个命令由应用线程执行，以追加方式打开当天的事件分区，检查的内容与 v0.9.1 的 `probeEventsAppendable (Kpe)` 相同。`/healthz` 由网络线程直接回答，所以应用线程卡住时 `/healthz` 仍会应答而 `/readyz` 不会；v0.9.1 的两个路由在同一个事件循环里（confirmed(静态)；没有实测卡住的情况）。当天的分区打不开时 `/readyz` 返回 503，`/healthz` 仍返回 200（confirmed(实测)，场景 `14-http-rpc`，两版相同）。

### 1.3 启动形式、环境与目录

`duoduo daemon start` 直接派生内核可执行文件，不经过 `daemon.js`：CLI 在 `@openduo/duoduo-kernel-<平台>` 包里找到它（`cli:resolveDaemonLaunchCommand (fR)`），清除可以确认无主的 v0.9 锁（`cli:removeDeadDaemonLockAndSocket (ah)`，条件见 8.1），再以参数 `daemon --host --init --package-root <包根>` 启动；macOS 上把同样的参数写进 launchd 条目，加载之前也做同样的清除（confirmed(静态)，读自 cli；Linux 上的启动、重启与停止另有一次性运行，见 ARCHITECTURE §5.2；macOS 一侧没有运行）。`dist/release/daemon.js` 只有几 KB，留给仍以 Node 启动 daemon 的配置，例如 v0.9 写下的 launchd 条目。它读入 `.env`，核对平台包与主包版本相同，做同样的清除，再执行内核；Node 支持 `process.execve` 时它被内核替换，否则内核是它的子进程，它转发 SIGINT 与 SIGTERM。缺少平台包时两者都报 "Missing kernel package"，所以安装时不能关闭 optional dependencies（confirmed(静态)，读自随包 JavaScript；查找规则见 ARCHITECTURE §2.1）。

内核可执行文件有五种运行形式，由 `kernel::main` 按参数分派（confirmed(静态)，最后一种另以 `--help` 实际执行过）：`daemon`；`daemon` 之后跟 `"--mcp-stdio"`（`kernel::main`），供引擎连接工具（3.5）；`daemon` 之后跟 `"--tunnel-watcher"`（`kernel::main`），看护分享隧道（6.3）；终端控制台 `"console"`（`kernel::main`）；以及 `channel cli send`，供会话向控制台发消息（第 14 节；`"usage: duoduo channel cli send"`（`console::cli_send::run`））。第二、三种在 v0.9.1 分别是 `duoduo mcp-bridge` 与包内的 `tunnel-watcher.js`。

环境变量的来源与优先级不变（INTERNALS 6.1、ARCHITECTURE §2.4）：`kernel::daemon::boot_environment::changes` 读 `".config/duoduo/.env"`（`kernel::daemon::boot_environment::changes`），只补上进程里没有设置或为空的键，`ALADUO_DAEMON_TOKEN` 仍是以文件为准的例外；认证方式为 `claude_code_local` 时删去 `ANTHROPIC_API_KEY` 等八个变量；`ALADUO_CALLER_SESSION` 总是删去（confirmed(静态)）。内核里没有别的函数引用这个口令变量，它在 daemon 一侧已没有用途；索引会漏掉被内联的代码，所以这一句是未证实推测。目录规则也相同：`kernel::daemon::run_with` 依次取 `ALADUO_RUNTIME_DIR`、`ALADUO_HOME` 与 HOME 下的 `.aladuo`，kernel 目录取 `ALADUO_KERNEL_DIR` 或 `aladuo`，端口取 `ALADUO_PORT`、`PORT`、默认 `"20233"`（`kernel::daemon::run_with`）；socket 路径不是绝对路径时以 `"ALADUO_DAEMON_SOCKET must be absolute"`（`kernel::daemon::run_with`）拒绝启动（confirmed(静态)）。与 v0.9.1 有两处边界不同（confirmed(实测)，一次性运行）：socket 路径的长度上限由 104 字节放宽为 Linux 的 107 字节，超长时只报 `path must be shorter than SUN_LEN`，不指出是哪个路径；`ALADUO_PORT` 设为空字符串时内核以解析错误退出，v0.9.1 把它当作 0，监听一个随机端口。

### 1.4 启动次序与日志

启动时按以下次序工作：取得写锁 → 准备事件目录 → 绑定 unix socket 与 TCP 端口 → 复制出厂文件、初始化 kernel 目录的 git 仓库、重建 Codex 分区文件、裁剪 by_id 索引 → 探测各引擎 → 启动应用线程并开始应答请求（confirmed(静态)：`kernel::daemon::serve`、`kernel::daemon::boot::initialize`；confirmed(实测)，一次性运行，系统调用记录与日志时间）。端口在探测引擎之前就已打开，所以探测期间客户端能连上，但要等探测结束才得到应答。应用线程先载入会话索引，再依次恢复未完成的会话、认领重启原因、投递重启唤醒、核对主会话，然后重试一次未送达的出站记录，最后启动心跳与空闲压缩（confirmed(静态)，`kernel::daemon::application`）。

启动后的文件集合与 v0.9.1 相同（confirmed(实测)，场景 `01-boot`），差别是日志：v0.9.1 逐个子系统报告启动与停止，内核只写几行，并把一行 JSON `"ready"`（`kernel::daemon::serve`）连同 socket 路径与端口写到标准输出。部分错误（例如 `"Outbox delivery failed: {}"`（`kernel::daemon::application`））直接写到标准错误，没有时间与级别，按 `[WARN]` 过滤日志会漏掉它们（confirmed(静态)）。

## 2 系统提示装配

系统提示的六层内容和次序、每轮用户消息前的瞬时块都与 v0.9.1 相同；新增的是查看一个会话正在使用哪些提示文件的方法 `session.prompt`。

### 2.1 六层与交给引擎的方式

实测文本只差一个换行符。场景 `26-prompt-layers` 给两个版本相同的身份文件、种类提示、实例提示、带引用的记忆板和 job 任务书，分别取出普通聊天、主会话、`prompt_mode: override` 的聊天、有状态 job 和无状态 job 收到的完整系统提示；五份文本的唯一差别在记忆板：单独成段的 HTML 注释被删去之后，内核多留一个空行（confirmed(实测)）。没有这种注释的记忆板，两边逐字相同。包里的 `meta-prompt.md` 与 `roles/` 两个文件和 v0.9.1 相同（confirmed(静态)，比较两个安装包的目录）。

次序是身份与角色、种类提示、实例提示、记忆板、运行上下文、任务书，由 `kernel::daemon::actor_prompt::assemble_layers` 收集、`kernel::daemon::actor_prompt::render` 拼接；记忆板的引用展开在 `kernel::daemon::actor_prompt::board::Graph::add`，深度、去环和扩展名规则见 INTERNALS 2.1 与 2.2。任务书的两种写法是内嵌文档 `kernel::daemon::actor_prompt::mission::FRAME`，每一行都能在 v0.9.1 的 daemon 中找到。

多出的换行会改变记忆板的哈希，所以记忆板里有独立注释块的部署，从 v0.9.1 升级之后，已有历史的渠道会话在下一个 turn 会多收到一次记忆板更新提示，尽管文件没有变；会话仍用原会话 id 续接（confirmed(实测)，场景 `26-upgrade`；记忆板没有这种注释时不出现提示）。

交给 Claude 的方式也相同（对照 INTERNALS 2.1）：`append` 用 initialize 请求的 `"appendSystemPrompt"`（`kernel::daemon::claude_cli::initialize`），`override` 用 `"systemPrompt"`（`kernel::daemon::claude_cli::initialize`），两种都关闭快照（`"systemPromptSnapshot"`（`kernel::daemon::claude_cli::initialize`）；confirmed(实测)）。

Codex 仍把系统提示放在 `baseInstructions` 里并包一层 `<aladuo:system-context>`（3.4），pi 在 `prompt_mode: override` 时由扩展替换它自己的系统提示（3.6）。

### 2.2 瞬时块与来源说明

用户正文之前的瞬时块，种类、文字与次序没有发现变化。实测覆盖了七种：重启提示、空闲压缩说明、网关命令说明、时间间隔、Skip 说明、被打断的输入、记忆板更新；另有 job 触发块（confirmed(实测)，场景 `22-cancel`、`24-restart`、`26-prompt-layers`、`27-instruction-changes`、`28-turn-input`；空闲压缩说明来自一次单独的两分钟运行）。拼装在 `kernel::daemon::turn_input::plan_for` 与 `kernel::daemon::turn_input::context::assemble`，压缩与重启两种文字在 `kernel::daemon::actor_hints::plan`；各块的注入条件见 INTERNALS 2.3。job 完成回执（`kernel::daemon::turn_input::route::receipts`）没有实测，它的文字片段都能在 v0.9.1 的包里找到（confirmed(静态)）。

`kernel::daemon::turn_input::GUIDE` 汇集了对每种来源的处理说明。把它逐行与 v0.9.1 的 daemon 比较，只有 `notifyConsole` 一项的四行是新增的：操作者从终端控制台直接发来的话，要用 `duoduo channel cli send` 回答（第 14 节），自己的渠道回复到不了操作者（`"The operator at the duoduo CLI console is speaking to you directly"`（`kernel::daemon::turn_input::GUIDE`）；confirmed(静态)）。

### 2.3 查看提示文件：session.prompt

新增的 RPC 方法 `session.prompt` 返回一个会话的提示文件：每层的名字、路径、文本、出厂文本，以及文件在会话启动后是否改过（比较在 `kernel::daemon::actor_prompt::PromptLayer::changed_on_disk`）。实测返回身份、角色、种类提示和实例描述四层，不含记忆板与运行上下文；修改种类文件后、会话重启前，文本是旧的，`changed_on_disk` 为真（confirmed(实测)，场景 `26-prompt-layers`、`27-instruction-changes`）。有进程的会话报告正在使用的文本（`kernel::daemon::foreground::Sessions::running_layers`），没有进程的报告下次会加载的文本（`kernel::daemon::actor_prompt::next_load_layers`）。对 Claude，它另外列出用户与项目的 `CLAUDE.md`（`"project CLAUDE.md"`（`kernel::daemon::actor_prompt::prompt_layers_for`）；confirmed(静态)）。会话键含冒号时，即使会话不存在也按"下一次启动会读什么"回答；只给别名又找不到时返回错误（confirmed(实测)，场景 `14-http-rpc`）。

## 3 引擎

五个引擎的取值、命令、握手和请求基本没有变。改变在四处：Claude Code 由内核直接启动，不再经过 Agent SDK；pi 变成需要用户安装的外部命令；grok 与 agy 的工具桥接进程换成内核自身；用量账本开始记录订阅额度。引擎失败时用户收到什么，见 7.4 与 7.5。

### 3.1 取值、默认值与拒绝

取值规则没有变（对照 INTERNALS 3.1）。合法取值仍是 claude、codex、grok、agy、pi 五个引擎加 `void`，`void` 只允许渠道使用。渠道种类文件写了未知值时，会话收到与 v0.9.1 相同的拒绝说明；`channel.spawn` 传未知值返回 `Invalid params`（confirmed(实测)，场景 `33-engine-refusal`）。说明由 `kernel::daemon::discovery::refused` 生成（`"which is not a runtime this duoduo knows"`（`kernel::daemon::discovery::refused`）），可选值列表由 `kernel::daemon::discovery::choices` 给出；渠道取值在 `kernel::daemon::discovery::project` 里解析，拒绝说明存为字段 `"runtimeRefusal"`（`kernel::daemon::discovery::project`），job 取值在 `kernel::daemon::job_binding::runtime` 里解析（confirmed(静态)）。

宿主默认值仍取 `ALADUO_DEFAULT_RUNTIME`，空值为 claude（`kernel::daemon::discovery::default_runtime`）。写 `void` 或未知值时 daemon 不启动，写 ` Codex `（两侧空格、首字母大写）时照常启动，两个版本相同；差别只在标准错误的形式：v0.9.1 打印带调用栈的 `InvalidRuntimeError`，内核只打印一行 `Error:` 加说明（confirmed(实测)，场景 `33-engine-refusal`）。

换引擎与历史归属的规则也没有变。会话历史属于一个引擎、配置改成另一个引擎时，消息得到同样的"二选一"说明，不会执行；`channel.spawn` 要给有历史的渠道换引擎时被拒绝并列出相关会话。后一段说明换了写法：v0.9.1 要求在每个会话里发 `/clear`，v0.10.0 要求在渠道当前使用的会话里发 `/clear`，其余会话用 `duoduo session archive <session_key>` 归档（confirmed(实测)，场景 `33-engine-refusal`）。

### 3.2 可用性探测与启动时的报告

启动时内核并行运行 `codex`、`grok`、`agy`、`pi` 四个命令的 `--version`，再在本机文件系统上查找 Claude Code，然后打印一行可用引擎并开始应答请求（`"[pid0] available runtimes at boot"`（`kernel::daemon::serve`））。v0.9.1 只探测前三个命令，pi 恒为可用。四个命令共用 `kernel::daemon::cli_lifetime::version`，时限仍是 5 秒，超时后杀掉子进程；时限与停止子进程的 2 秒宽限写在同一份内嵌配置里（`"versionProbeMs"`（`kernel::daemon::cli_lifetime::TIMING`）、`"stopEscalationMs"`（`kernel::daemon::cli_lifetime::TIMING`））。因为先探测后应答，一个不响应 `--version` 的 CLI 会让启动推迟约 5 秒，两个版本都如此（confirmed(实测)，场景 `39-engine-probes`）。

**pi 报为不可用，是因为它现在是一个外部命令。** 包里只剩 `pi-extension.js`，没有 pi 本身；隔离环境的 PATH 上没有 `pi`，探测失败，所以 `01-boot` 场景显示 `pi: false`，v0.9.1 在同一环境显示 `pi: true`，因为它随包带着 `pi-worker.js` 而且从不检查。放一个能应答 `--version` 的 `pi` 之后，同一行变为 `pi: true`（confirmed(实测)，场景 `31-engine-launch`）。失败原因只有一句 `Runtime 'pi' is unavailable.`：生成原因的函数只为 codex、grok、agy 准备了产品名和安装提示，pi 走到通用的一句（`"Runtime '{}' is unavailable."`（`kernel::daemon::cli_lifetime::missing`））（confirmed(静态与实测)）。所以用户在渠道里也只看到这一句加 `Request was not executed.`，说明里不提要安装什么（confirmed(实测)，场景 `33-engine-refusal`）。

**claude 报为可用，是因为检查只看文件，不运行它。** `kernel::daemon::claude_launch::executable::resolve` 按下面的次序找可执行文件：`CLAUDE_CODE_EXECUTABLE` 去掉首尾空白后为空，就用包里的平台包；含有 `/` 就当作路径直接检查；其余当作命令名在 PATH 的各个目录里查找，找不到就是 `"Configured Claude executable unavailable"`（`kernel::daemon::claude_launch::executable::resolve`）。检查只要求它是普通文件并且可执行（`kernel::daemon::claude_launch::executable::verify`）。平台包由 `kernel::daemon::claude_launch::executable::platform_package` 沿 npm 依赖找到：从内核所在的 `@openduo/duoduo-kernel-<平台>` 包读到它的可选依赖 `@anthropic-ai/claude-agent-sdk-<平台>`，核对两者的包名和版本范围，再取其中的 `claude`；版本不符时报 `"Incompatible kernel package"`（`kernel::daemon::claude_launch::executable::platform_package`）或 `"Incompatible Claude platform package"`（`kernel::daemon::claude_launch::executable::platform_package`）。所以没有认证、没有网络、甚至文件内容损坏时，启动日志照样报告 `claude: true`；文件损坏到系统无法执行时，消息得到下文同样的"不可用"答复，标准错误里有 `"Unable to launch Claude Code: {}"`（`kernel::daemon::foreground::Sessions::receive`）（confirmed(实测)，场景 `36-claude-start-failure`；检查的内容为 confirmed(静态)；按命令名查找由场景 `38-engine-settings` 实测，用平台包由场景 `39-engine-probes` 实测）。

设置 `CLAUDE_CODE_EXECUTABLE` 的后果与 v0.9.1 相反。v0.9.1 见到这个变量就跳过检查，值写错时仍报 `claude: true`，要到第一个 turn 才以执行错误告诉用户；v0.10.0 检查它，值写错时启动日志报 `claude: false`，消息得到明确拒绝，不再是 v0.9.1 那条附带模型端点建议的通用错误，也不再写 `agent.error`（`"Claude Code is unavailable. Request was not executed."`（`kernel::daemon::foreground::drive::Refusal::claude`））（confirmed(实测)，场景 `33-engine-refusal`）。上游 CHANGELOG 说单独安装的 `claude` 只有在这个变量选中它时才使用，与代码一致。

执行时重新检查，五个引擎都不需要重启 daemon。场景先删掉全部引擎再逐个发消息，每个都被拒绝；放回可执行文件后不重启，五个都能回复（confirmed(实测)，场景 `33-engine-refusal`）。这取消了 v0.9.1 的两条规则：Claude 的启动检查结果固定到 daemon 退出，以及提示用户修好 Claude 后必须重启（INTERNALS 3.2、3.3）。唯一仍要重启的是 agy 的代理文件写不成：它只在启动时写一次，原因文字仍要求修好目录后重启（`"Without them agy would run with every built-in tool."`（`kernel::daemon::acp_agents::publish`））。

供选择的列表仍是启动那一刻的快照。同一场景里五个引擎都已能运行，`channel.describe` 的 `available_runtimes` 仍是空列表，ManageJob 的 `runtime` 参数仍只列 claude（一个都不可用时只列 claude，与 v0.9.1 相同）。v0.9.1 在这里还会列出 pi（confirmed(实测)，场景 `33-engine-refusal`）。

启动日志少了两项诊断信息。v0.9.1 在 grok、agy 不可用时附带原因；内核只打印 `piReason`（`"[pid0] piReason: {}"`（`kernel::daemon::serve`）），grok 超时或 agy 代理文件写不成的原因不在日志里，只有给对应渠道发一条消息才能看到（confirmed(实测)，场景 `39-engine-probes`；整个索引中没有 `grokReason` 与 `agyReason` 字样，这一点是否定性证据）。

### 3.3 Claude Code：内核直接驱动 stream-json 进程

v0.9.1 的 daemon 在自己的进程里调用 Agent SDK 的 `query()`，由 SDK 启动 Claude Code。v0.10.0 不加载 SDK：内核在 `kernel::daemon::claude_cli::run_with_controls` 里直接启动 Claude Code，在它的标准输入输出上收发每行一个 JSON 的控制协议。npm 依赖中的 SDK 平台包只提供那个 `claude` 可执行文件。内核对外仍沿用 SDK 的身份：环境变量 `CLAUDE_CODE_ENTRYPOINT` 为 `sdk-ts`，`CLAUDE_AGENT_SDK_VERSION` 为平台包的版本号，后者来自读取该包的 `package.json`（`kernel::daemon::claude_launch::executable::version`、`kernel::daemon::claude_launch::environment`）；与 v0.9.1 相比，环境变量只少了 SDK 设置的 `NoDefaultCurrentDirectoryInExePath`（场景 `20-turn-basics`）（confirmed(静态与实测)）。

渠道会话的命令行由 `kernel::daemon::claude_launch::arguments` 生成，如下，顺序与内核发出的一致，方括号内的项只在有配置时出现（confirmed(实测)，场景 `31-engine-launch` 与 `38-engine-settings`）：

```
claude --output-format stream-json --verbose --input-format stream-json
  --include-partial-messages [--resume <会话 id>] --setting-sources=user,project
  [--model=…] [--effort=…] --permission-mode=bypassPermissions
  --tools=Bash,Read,Write,Edit,Grep,Glob,Agent,TaskStop,Skill,ToolSearch,TaskCreate,TaskGet,TaskUpdate,TaskList,SendMessage[,…]
  [--allowedTools=…] [--disallowedTools=…] --add-dir=<kernel>/memory [--settings <文件>]
```

与 v0.9.1 相比参数只少了一组：v0.9.1 总把六个 `mcp__aladuo__` 工具列进 `--allowedTools`，v0.10.0 只写配置里的 `allowedTools`，没有配置就没有这个参数（`kernel::daemon::claude_launch::signature::Signature::tool_args`）。在默认的 `bypassPermissions` 下工具本来就不需要预先批准（按 Claude Code 公开的权限语义，未单独实测）。如果用 `ALADUO_PERMISSION_MODE` 改成别的模式，duoduo 自己的工具不再预先批准，也没有人能批准：命令行里没有 `--permission-prompt-tool`，两个版本都不让 Claude Code 把权限询问交给 daemon；即使收到这种询问（`can_use_tool`），内核也以错误应答（`"\"can_use_tool\""`（`kernel::daemon::claude_cli::incoming`））。这些工具因此可能被拒绝（参数差异 confirmed(实测)；应答方式 confirmed(静态)；被拒绝的后果未证实推测，取决于 Claude Code）。`ALADUO_PERMISSION_MODE` 仍然有效（设为 plan 时参数随之改变），`system.config` 在它未设置时仍显示 `"permission_mode": { "env": "ALADUO_PERMISSION_MODE", "fallback": "default" }`（`kernel::daemon::DISPLAY`），与实际的 `bypassPermissions` 不一致，这一点与 INTERNALS 3.7 所述相同（confirmed(静态与实测)）。

其余规则没有变，由场景 `38-engine-settings` 在两个版本上得到相同结果：核心工具集仍是同样的 15 个，`claude.tools` 只能追加；`disallowedTools` 里只有 `mcp__` 开头的项交给 Claude Code；`claude.model_profiles` 与 `claude.model_aliases` 写进 `run/claude-settings/` 下一个权限为 0600 的 settings 文件，文件名和内容都相同。daemon 从子进程环境里去掉 `CLAUDECODE`、`NODE_OPTIONS`、`DEBUG`，并设置同一组开关：关闭遥测与错误上报（`DISABLE_TELEMETRY`、`DISABLE_ERROR_REPORTING`、`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`）、关闭自动记忆、关闭 fork 子代理。profile 无法解析时本轮以固定文字拒绝，并指出该改哪一层文件（`"agent turn refused: the Claude launch settings of this session could not be prepared."`（`kernel::daemon::foreground::Session::refuse_settings`））（前面各项 confirmed(实测)；最后一项 confirmed(静态)）。

握手的第一帧是 `initialize` 控制请求，携带追加的系统提示、`"systemPromptSnapshot"`（`kernel::daemon::claude_cli::initialize`）、名为 `aladuo` 的 MCP 服务器的完整工具清单，以及 hook 登记。系统提示字符数和工具清单与 v0.9.1 相同，清单只差 `runtime` 参数的可选值（4.1）。hook 登记不同（confirmed(实测)）：

| 用途 | v0.9.1 | v0.10.0 |
|---|---|---|
| 登记的 hook | 对全部工具的 PreToolUse、对 Skip 的 PreToolUse、对全部工具的 PostToolUse | PreCompact、对 Skip 的 PreToolUse、PostToolBatch（`"PostToolBatch"`（`kernel::daemon::foreground::control::configuration`）） |
| 把插话交给正在运行的 turn | 单个工具调用结束时，在 PostToolUse 应答里附加 | 一批工具调用结束时，在 PostToolBatch 应答里附加（`"additionalContext"`（`kernel::daemon::foreground::control::Interjection::take`）） |
| job 与后台分区 | 只登记对 Skip 的 hook | job 只登记 PostToolBatch（`kernel::daemon::foreground::jobs::steer::configuration`），所以通知能加入正在运行的 job（10.4）；分区不登记 hook |

用户消息帧现在带 `uuid`，用来把 Claude Code 报告的消息处理状态对应回具体的一条消息（`"command_lifecycle"`（`kernel::daemon::foreground::completion::Flow::observe`）、`"user_message_uuid"`（`kernel::daemon::foreground::completion::Flow::observe`））。turn 结束后读取上下文用量的请求多了 `detail: summary`（`"get_context_usage"`（`kernel::daemon::claude_cli::run_with_controls`）、`"summary"`（`kernel::daemon::claude_cli::run_with_controls`））；上游 CHANGELOG 说这样 Claude 会话不再为测量上下文发送额外的计 token 请求，这一效果发生在 Claude Code 内部，未实测（请求字段 confirmed(实测)）。内核自己不支持的控制请求以错误应答，`elicitation` 以 decline 应答，标准输出上的空行或非 JSON 行只记一条提示后跳过（`"[claude] Skipping blank or non-JSON stdout line"`（`kernel::daemon::claude_cli::incoming`））（confirmed(静态)）。

后台分区的命令行把工具集缩成 Bash、Read、Write、Edit、Grep、Glob 六个，并加 `--no-session-persistence`，与 v0.9.1 相同（`"--no-session-persistence"`（`kernel::daemon::claude_launch::partition`））（confirmed(实测)，场景 `32-tools`）。

会话状态里 `transcript_path` 的写入时机也变了：v0.9.1 在每次工具调用前写，内核在 PreCompact hook 里写（confirmed(实测)，场景 `20-turn-basics` 与 `27-instruction-changes`；`"transcript_path"`（`kernel::daemon::foreground::Sessions::receive`））。没有发生过压缩的会话因此可能没有这个字段。

### 3.4 Codex：恢复会话时不再取回历史

启动命令仍是 `codex app-server -c analytics.enabled=false -c feedback.enabled=false`，两个开关关闭厂商统计与反馈（`"analytics.enabled=false"`（`kernel::daemon::codex_run::run`））。`initialize`、`thread/start` 与首个 `turn/start` 三个请求与 v0.9.1 完全相同：`approvalPolicy` 固定为 never；沙箱取 `ALADUO_CODEX_SANDBOX`，缺省 `"workspace-write"`（`kernel::daemon::codex_settings::current_sandbox`），`danger-full-access` 与 `read-only` 两个取值也经实测；系统提示放在 `baseInstructions` 里并包一层 `<aladuo:system-context>`；工具以 `dynamicTools` 挂在 `aladuo` 命名空间下，并设为只能直接调用（confirmed(实测)，场景 `31-engine-launch`、`35-engine-turns`、`38-engine-settings`）。

唯一的协议差别是 `thread/resume` 与 `thread/fork` 增加了 `excludeTurns: true`（`"excludeTurns"`（`kernel::daemon::codex_input::Thread::resume`）、`"excludeTurns"`（`kernel::daemon::codex_input::Thread::fork`））。上游 CHANGELOG 的解释是恢复长会话时不再把全部历史读进 daemon，而模型仍得到完整上下文；字段本身 confirmed(实测)，节省内存的效果未实测。`/model` 仍在下一条消息时 fork 线程，`/effort` 随下一个 `turn/start` 生效，插话用 `turn/steer`，取消用 `turn/interrupt`，压缩用 `thread/compact/start`，请求与 v0.9.1 逐项相同（confirmed(实测)，场景 `35-engine-turns`）。

所有非 Claude 引擎的子进程环境少了两个变量：v0.9.1 的 daemon 因为加载了 Agent SDK，会把 `CLAUDE_AGENT_SDK_VERSION` 与 `CLAUDE_CODE_ATTRIBUTION_HEADER` 传给 codex、grok 和 agy；内核不再如此。对照 `--version` 探测时的环境，codex 只多出 `ALADUO_CALLER_SESSION`（confirmed(实测)，场景 `31-engine-launch`）。

### 3.5 grok 与 agy：ACP 不变，工具桥接换成内核自身

grok 的命令仍是 `grok agent --always-approve --no-leader stdio`，启动前去掉 `GROK_HOME`，另加六个关闭遥测、错误上报和反馈的变量；agy 的命令仍是 `agy acp --disable-telemetry --dangerously-skip-permissions --process-per-session --agent <代理名>`，工作目录是运行目录下的 `agy/`；两者的参数由 `kernel::daemon::acp_input::launch` 给出。遥测变量、grok 的 agent profile、工具拦截规则、agy 的三份代理文件与延迟加载说明都集中在一份内嵌策略里（`"GROK_TELEMETRY_ENABLED": "false"`（`kernel::daemon::acp_input::POLICY`）），文字与 v0.9.1 相同（confirmed(实测)，场景 `31-engine-launch`；三份代理文件逐行比较只有启动命令不同）。`initialize`、`authenticate`、`session/new`、`session/load`（grok）与 `session/resume`（agy）的内容也相同，只是字段次序不同。

两个引擎取得 duoduo 工具的入口变了。v0.9.1 让引擎运行 `node <包>/dist/release/cli.js mcp-bridge`；v0.10.0 的 cli 已删除这个子命令，内核把自己的可执行文件交给引擎，参数为 `daemon --mcp-stdio`（`"--mcp-stdio"`（`kernel::daemon::acp_bridge::entry`），agy 的代理文件由 `kernel::daemon::acp_bridge::agent_files` 写入同一命令）。桥接进程的工作没有变：从环境变量 `DUODUO_MCP_SOCKET` 与 `DUODUO_MCP_TOKEN` 取 socket 路径和按会话签发的令牌，把标准输入上的每个 JSON-RPC 请求转发到 daemon unix socket 的 `/mcp`，再写回应答。缺少这两个变量时它以状态 1 退出并说明需要它们；令牌未知时 daemon 返回 401，桥接进程转成 `-32603` 错误（`"duoduo session MCP answered HTTP {}"`（`kernel::daemon::acp_bridge::reply`））（confirmed(实测)，场景 `39-engine-probes`）。这样 grok 与 agy 的会话不再为桥接启动 Node 进程。

agy 仍把工具分成两个服务器：会话请求里的 `aladuo` 提供 ManageJob 以外的五个，代理文件里的 `aladuo-jobs` 只提供 ManageJob；后台分区只有一个服务器（confirmed(实测)，场景 `32-tools`）。`/mcp` 上的服务端由内核自己实现，`kernel::daemon::http::mcp::respond` 逐项核对 Content-Type、Accept 和协议版本，再把请求交给 `kernel::daemon::actor_mcp::Manifest::acp`。

grok 的工具拦截仍在 daemon 一侧进行，`kernel::daemon::acp_hook::decide` 应答 grok 每次调用工具前发来的 `_x.ai/hooks/run`：拒绝 `CreateGoal` 与 `UpdateGoal`、名字以 `duoduo-body-relay__` 开头的工具、分区里的 `spawn_subagent`、子代理调用的 Skip，规则与说明都在上述策略里。四种拒绝和放行都由脚本触发过，应答与 v0.9.1 相同；渠道会话里的 `spawn_subagent` 放行（confirmed(实测)，场景 `34-engine-tools` 与 `32-tools`）。

用户取消之后，grok 与 agy 的下一条消息多了一段内容。v0.9.1 只在前面加 `[Request interrupted by user]`；v0.10.0 还附上被打断的输入，放在 `<interrupted-context>` 里，与两个版本的 codex 和 claude 一致（confirmed(实测)，场景 `35-engine-turns`）。pi 在内核上不附被打断的输入，也没有前面那句说明（confirmed(实测)；v0.9.1 的 pi 未对照）。

### 3.6 pi：外部命令加 duoduo 的扩展

内核用下面的命令启动用户安装的 pi，参数写在内嵌配置里（`"--no-context-files"`（`kernel::daemon::pi_cli::CLI`））（confirmed(实测)，场景 `31-engine-launch`）：

```
pi --mode rpc --offline --no-session --no-skills --no-extensions --no-prompt-templates
   --no-context-files --no-themes --extension <临时目录>/pi-extension.ts
```

这些参数关掉 pi 自己的会话、技能、扩展和上下文文件，只加载 duoduo 的扩展，真正的会话由扩展创建。扩展文件来自包内的 `dist/release/pi-extension.js`，启动前放进一个新建的临时目录，改名为 `pi-extension.ts`；进程的工作目录和 `PI_CODING_AGENT_DIR` 都指向这个临时目录。进程结束后目录被删除（confirmed(实测)，场景 `39-engine-probes`）。工作目录和真正的 agent 目录随第一帧传入，扩展收到后再切换过去（confirmed(静态)，读自包内的 `pi-extension.js`）。

daemon 与扩展的通信借用 pi 的 RPC 界面请求。扩展反复请求一个标题为 `duoduo` 的输入，daemon 把一帧 JSON 作为输入值返回；扩展用通知把结果帧发回。帧本身仍是 v0.9.1 的一套（init、run、steer、abort、compact、catalog，以及 ready、run_ack、stream、exec、settled 等）（`kernel::daemon::pi_cli::Ui::read`、`kernel::daemon::pi_run::Driver::frame`）。pi 对状态查询先作出应答而没有请求输入，就说明扩展没有加载，这一轮以 `"Pi CLI did not load the duoduo extension"`（`kernel::daemon::pi_cli::Ui::read`）失败（confirmed(实测)，场景 `39-engine-probes`）。

第一帧把用户的 pi 配置原样指给扩展：agent 目录（`PI_CODING_AGENT_DIR` 或 `~/.pi/agent`，`kernel::daemon::pi_input::agent_dir`）、其中的 `auth.json` 与 `models.json`、模型、推理力度、排除的工具，以及从 `settings.json` 挑选的若干设置（`kernel::daemon::pi_input::seed`）。用户自己的扩展与技能默认全部加载（帧中的 `extensions` 与 `skills` 为 all），可由配置改写；是否信任项目目录里的资源仍由 pi 自己的信任记录与 `defaultProjectTrust` 决定。会话文件写在 duoduo 的会话目录下的 `pi/`，不写进用户的 pi 会话目录（帧内容 confirmed(实测)；扩展内的加载行为 confirmed(静态)）。运行配置的 `disallowedTools` 整体作为排除列表传入，包括内置工具名，与 claude 只接受 `mcp__` 项不同（confirmed(实测)，场景 `38-engine-settings`）。`prompt_mode: override` 时扩展用 duoduo 的系统提示替换 pi 的，再把 pi 自己的工具清单与规则两节附在后面（confirmed(静态)，读自 `pi-extension.js`）。

pi 会话被拒绝有两种原因。命令不可用时是上文那一句通用说明；没有配置模型时仍是 v0.9.1 的说明，只删去了"pi 随 duoduo 分发，无需安装"一行（`"This pi session has no model yet. Request was not executed."`（`kernel::daemon::foreground::drive::Refusal::pi`））。同时缺少命令和模型时先报命令不可用（confirmed(实测)，场景 `33-engine-refusal`）。模型 id 仍要求 `provider/modelId`，不合格式的 `/model` 立即拒绝（confirmed(实测)，场景 `33-engine-refusal` 与 `35-engine-turns`）。`/model` 不带参数时，内核另启动一个 pi 进程只发 `catalog` 帧，列出当前可用的模型（confirmed(实测)，场景 `35-engine-turns`）。

### 3.7 模型、推理力度与同名命令

配置层与合并规则由场景 `38-engine-settings` 对照：全局 `runtime.md` 写 `claude.model`、`codex.model`、`pi.effort`，渠道种类文件写其余各键，两个版本交给 claude、codex、grok、agy 的模型与推理力度相同，种类层覆盖全局层，引擎之间互不影响（confirmed(实测)）。推理力度仍只接受 low、medium、high、xhigh、max（`kernel::daemon::session_config::layers::Projection::runtimes`）。job 的模型来自 frontmatter，会话级模型来自状态文件；INTERNALS 3.4 所说"模型以 job 为先、推理力度以会话为先"的次序，本次没有在内核上单独触发，未证实推测。

`/model`、`/effort`、`/compact` 在 claude、codex、grok、agy 上发出的请求和回复与 v0.9.1 逐项相同（请求内容见 INTERNALS 3.6 的表）；pi 的行为与该表一致：模型和力度先存下，下一个 turn 用新的参数重启 pi 进程（confirmed(实测)，场景 `35-engine-turns`，场景里用 `stub-two`、high、max 三个取值）。agy 不提供所要求的级别时当场拒绝并列出可选级别（`"agy does not offer thinking level"`（`kernel::daemon::acp_run::Session::apply`））。

平台包的依赖范围是 `^0.3.354`，npm 安装时取这个范围内最新的一个，所以同样是 duoduo 0.10.0，不同日期安装得到的 Claude Code 版本不同：本文的场景所用的安装得到 2.1.357，2026-12-24 重新安装得到 2.1.358（confirmed(实测)，执行 `claude --version`）。上游 CHANGELOG 说随包的 Claude Code 2.1.354 换了默认模型和默认推理力度，没有指定模型的会话会随之改变。内核对此不做任何事：没有配置时命令行里没有 `--model` 与 `--effort`（confirmed(实测)），默认值由 Claude Code 决定，具体换成什么只有上游说明。

### 3.8 用量与订阅额度

每次 drain 仍向 `var/usage/<会话键>.jsonl` 追加一行，字段、五个协议各自的 token 口径和 `usage.get` 的汇总与 v0.9.1 相同（`kernel::daemon::drain_usage::Drain::append`、`kernel::usage::query::Ledger::query`）（confirmed(实测)，场景 `37-usage-quota`；v0.9.1 的 pi 未对照）。

新增的是 `quota` 字段。内核保存引擎自己报告的订阅额度：claude 来自 `rate_limit_event`（`"\"rate_limit_event\""`（`kernel::daemon::drain_usage::claude_quota`）），codex 来自额度更新通知；原始内容连同观察时间、引擎名写进这一行。codex 只在收到通知的那一轮写入；claude 在同一进程的后续各行重复最近一次的内容，观察时间不变。grok、agy、pi 没有这项数据（confirmed(实测)）。

`usage.get` 带 `mode: quota` 时，内核从各账本读出这些记录，按引擎和额度窗口整理（`kernel::usage::quota::answer`）；CLI 的 `duoduo usage quota`（`cli:runUsageSubcommand (kge)`）与控制台都读它。每个窗口给出已用比例、重置时间，另有两个推算值：`consumed` 是相邻两次报告之间增加量的合计，窗口重置之后的第一次报告从零算起；`anomalies` 是重置时间没有变而已用比例下降的次数。例如依次报告 25%、40%、60%、50% 时，已用 0.5、`consumed` 0.35、`anomalies` 1；70%、90%、重置、10%、30% 时，`consumed` 为 0.2 加 0.1 加 0.2，即 0.5，`anomalies` 为 0。codex 按 `limitId` 分成各自的窗口。claude 另按会话给出费用与份额，份额是该会话的费用占各会话费用之和的比例，所以是估算，不是厂商报告的数字；只累计带有额度记录、且七天窗口的重置时间与当前相同的行。内核只看最近七天：6.5 天前的记录计入，7.5 天前的不计入，最后修改在 7.5 天前的账本文件不读；请求里的 `since` 在这种方式下不起作用（以上 confirmed(实测)，场景 `37-usage-quota` 与 `37-quota-windows`，后者直接写入账本行来检验算法）。没有任何记录时返回空对象，内核不会主动向厂商查询额度（返回空对象 confirmed(实测)；不主动查询来自未发现相关请求，是否定性证据）。

## 4 自操作工具

六个工具的说明、参数、分配和执行结果与 v0.9.1 相同；唯一的行为变化是 Skip：有人的消息加入了 turn 而模型可能还没有读到时，Skip 被拒绝。

### 4.1 清单、分配与参数检查

唯一的文字改动在 ManageJob 的 `runtime` 参数：pi 的产品名由 `the embedded Pi SDK` 改为 `Pi CLI`。场景 `32-tools` 让每个引擎在渠道、job、后台分区三种会话里各列一次工具，再逐个比较名称、说明、参数结构和 `_meta`：除这一处外散列值全部相同（confirmed(实测)；v0.9.1 的 pi 未参加对照，因为随包的 worker 需要真实的模型目录；内核上 pi 的散列值除 `runtime` 参数外与 codex 相同）。

| 调用方 | 工具 |
|---|---|
| 渠道会话 | ManageJob、RemindDuoduo、ViewSessions、QueueOutboundAttachment、Skip、Notify |
| job 会话 | ManageJob（job 版说明）、RemindDuoduo（job 版说明与参数）、ViewSessions、Notify（可省略目标） |
| 后台分区 | ViewSessions、Notify |

实现方式变了。v0.9.1 在运行时由一组 zod 定义生成各引擎的参数结构；内核内嵌一份已经生成好的 JSON，按调用方分组，`kernel::daemon::actor_mcp::Manifest::for_caller` 选出一份，再按会话引擎和启动时的可用列表填写 ManageJob 的 `runtime` 默认值、枚举与说明。codex 与 pi 从同一份清单转换（`kernel::daemon::actor_mcp::Manifest::codex_tools`、`kernel::daemon::actor_mcp::Manifest::pi_specs`）。

参数检查的分工也保留了。经 MCP 调用的 claude、grok、agy 先按参数结构检查，不合格的调用到不了工具体；codex 与 pi 的调用直接进入工具体。内核自己实现了这项检查（`kernel::daemon::actor_mcp::arguments::normalize`），取代随包的 MCP SDK，错误文字相同，例如缺少 `action` 时三个 MCP 引擎得到 `Input validation error`，codex 与 pi 得到 `action is required`；`stateless` 写成字符串时前者拒绝、后者接受并写出正确的 job 文件（confirmed(实测)，场景 `34-engine-tools`）。

各工具的执行结果同样逐项一致：Notify 投给 `void` 会话、投给写错的会话键、投给自己，RemindDuoduo 的非法时间，QueueOutboundAttachment 的成功与两种拒绝，写出的事件和附件与 v0.9.1 相同（confirmed(实测)，场景 `34-engine-tools`）。渠道的收文件能力只在经 `/ws` 发起的 `channel.pull` 中登记，经 `/rpc` 的同名调用不登记，两个版本相同。工具的检查规则不再重复，见 INTERNALS 4.2 至 4.5。

`runtime` 的枚举只列启动时可用的引擎，所以同一台机器上 v0.9.1 列出 claude 和 pi，内核只列 claude，因为 pi 不再随包提供（confirmed(实测)，场景 `41-job-lifecycle`）。

其余各工具的代码位置如下，供查找。各函数持有的文字片段都与 v0.9.1 对照过，面向模型和用户的文字没有发现变化（confirmed(静态)，仅限文字）；行为只在表中列出的场景里实测。

| 代码 | 作用 | 行为实测 | v0.9.1 的说明 |
|---|---|---|---|
| `kernel::daemon::actor_target::resolve` | 解析 Notify 的目标、列出相近会话；阈值在 `kernel::daemon::actor_target::POLICY`，其中 `"\"maxNotifyDepth\": 5"`（`kernel::daemon::actor_target::POLICY`） | `34-engine-tools`（部分） | INTERNALS 4.3 |
| `kernel::daemon::consumer::deliverable` | 判断会话的消费者是否还在读，供 Notify 拒投使用 | 无 | INTERNALS 4.3 |
| `kernel::daemon::actor_view::view` | ViewSessions | 无 | INTERNALS 4.4 |
| `kernel::daemon::actor_view::remind`、`kernel::daemon::wakes::schedule`、`kernel::daemon::wake_scan::scan` | RemindDuoduo，以及定时唤醒的写入与触发 | `34-engine-tools`、`41-job-lifecycle` | INTERNALS 4.4、10.2 |
| `kernel::daemon::actor_jobs::execute` | ManageJob 的创建、列出、读取 | `41-job-lifecycle` | INTERNALS 4.2 |
| `kernel::daemon::actor_tools::Turn::call` | Skip 的记录与附件排队 | `34-engine-tools`、`30-skip-unread` | INTERNALS 4.5 |

### 4.2 Skip 何时被拒绝

本节的拒绝规则只存在于 v0.10.0；v0.10.1 起 Skip 不再被拒绝，见 16.2。

正常的 Skip 没有变：五个引擎都不产生出站记录，下一条用户消息前出现 `<skip-rewind>`，内容与 v0.9.1 相同；claude 由 PreToolUse hook 返回 `continue: false`，grok 与 agy 由 daemon 发 `session/cancel` 结束这一轮（confirmed(实测)，场景 `34-engine-tools`）。

人的消息已经排给当前 turn、但模型可能还没有读到时，Skip 被拒绝，理由要求它先处理这条消息，读过之后仍认为不必回复就再调用一次。这个保护是 v0.10.0 新增的：同一步骤在 v0.9.1 的 Claude 上，Skip 直接结束 turn，人的消息在下一个 turn 单独回答；在 v0.9.1 的 codex、grok、agy 上，已经加入 turn 的那条消息因此没有任何回复（confirmed(实测)，场景 `21-join-turn`、`30-skip-unread`）。被拒绝几次取决于引擎。

**Claude 上，消息交出之前每次都被拒绝。** CHANGELOG 写的 "refused once" 对 Claude 不准确：Claude 的判断依据是还有没有暂存而未注入的消息，拒绝本身不改变这个状态，所以在消息注入之前每次 Skip 都被拒绝，注入之后的第一次 Skip 就生效；之后又到达一条新消息时，Skip 会再次被拒绝。通常拒绝之后这一批工具调用随即结束，消息就在那时注入，看起来只拒绝了一次。替身不触发 PostToolBatch 时，连续两次 Skip 都被拒绝，消息在下一个 turn 单独处理（confirmed(实测)，场景 `21-join-turn` 与 `30-skip-unread`；条件在 `kernel::daemon::foreground::Sessions::receive`，已读反汇编）。真实 Claude Code 在 Skip 被拒绝之后是否触发 PostToolBatch 没有验证，它决定用户场景里是一次还是多次。

实测的次序是：通知启动的 turn 运行中到达一条人的消息，模型接着调用 Skip；PreToolUse hook 返回 `"permissionDecision"`（`kernel::daemon::foreground::Sessions::receive`）为 deny，理由以 `"Skip was not applied: a person's message entered through ingress"`（`kernel::daemon::foreground::Sessions::receive`）开头；这次被拒绝的调用结束后消息照常注入；第二次 Skip 不再被拒绝，这一轮没有回复，`session.stream_end` 的原因是 `skipped`，锚点是人的那条消息。如果消息已经在前一批工具调用后注入，第一次 Skip 就生效（confirmed(实测)）。因此拒绝只保证模型有机会读到消息，不保证一定有回答。

**其余四个引擎上，每批消息只拒绝一次。** 拒绝文字相同（`"Skip was not applied: a person's message entered through ingress during this turn"`（`kernel::daemon::actor_mcp::Manifest::invoke`）），但内核看的是标记，拒绝的同时清除它（confirmed(静态)；第一次拒绝、第二次生效在四个引擎的替身上都已实测，场景 `30-skip-unread`）。Codex 的检查在 `kernel::daemon::foreground::Session::refuse_skip`，它同时查看会话与适配器上的两个标记，任一成立就清除并拒绝；`kernel::daemon::http::mcp::respond` 为经 MCP 连接的引擎调用同一函数；pi 经 `kernel::daemon::foreground::pi::tools::PiBinding::decide_skip`，由新增的 RPC 方法 `skip.decide` 查询，它只对持有会话令牌的 worker 开放（`"skip.decide": "worker"`（`kernel::rpc::METHODS`））。对这四个引擎，标记在引擎确认接收之后仍然保留（`kernel::daemon::foreground::Registry::steered`），内核不知道模型是否真的读过，所以理由里写明 "This may be a message you have already read"。

**引擎自己开的 turn 里的 Skip 另有一条规则。** 用户消息已经写给引擎，引擎却先为结束的后台任务开了自己的 turn，并在其中调用 Skip。内核拒绝它，理由是 `"This task notification cannot skip the waiting user request."`（`kernel::daemon::foreground::Sessions::receive`）；v0.9.1 让它生效。两个版本随后都回答了那条用户消息。消息还留在内核里、没有写给引擎时，这样的 Skip 直接生效，消息同样不会丢（confirmed(实测)，场景 `28-turn-input`）。

## 5 事件日志

事件日志、去重表和邮箱的文件格式与写入次序没有变，在 v0.9.1 的目录上可以直接启动 v0.10.0。改变有三处：并发重发不再漏判重复；按 id 读取改为每次扫描索引文件；新建的目录与文件权限更严。

### 5.1 写入

事件日志的格式与写法不变（confirmed(实测)，场景 `03-void-ingress` 与 `16-event-log`；INTERNALS 5.1）：按 UTC 日期分区的 JSONL，每条事件先追加日志行，再追加 `{event_id, partition, byte_offset, byte_len}` 索引行，两次写不是事务，没有按会话的索引。全部写入都经 `kernel::wal::append`，它对日志文件与索引各调用一次 `kernel::wal::append_line`（confirmed(静态)）。索引中每一行都恰好切出同 id 的日志行。

一条渠道消息的写入次序也不变，用系统调用记录逐项比较过（confirmed(实测)）：会话状态文件 → 去重表 → `var/ingress` 下的入站快照 → 事件日志行 → by_id 索引行 → inbox 指针。一轮结束时依次写出站记录 → 按事件的出站索引 → replay 日志 → 按记录的出站索引 → `agent.result` 事件 → `state.json` → 删除邮箱项 → 用量记录。

进程在写日志行的途中结束会留下没有换行的半行，两版都不修复它：下一条事件直接接在后面，那一整行不再是合法 JSON，按顺序读取日志的方法会跳过它，而索引的偏移仍指向后写的那条，按 id 读得到（confirmed(实测)，场景 `11-kill-recover`：残行之后写入的事件，其索引行仍恰好切出它自己）。

### 5.2 落盘与文件权限

两版的 daemon 都不对写入调用 fsync（confirmed(实测)：对启动、一条消息与一轮回复、停机全程记录系统调用，`fsync` 与 `fdatasync` 都是零次；confirmed(静态)：内核的索引里只有控制台的两个函数调用文件同步）。整文件写入仍是写临时文件再改名（`kernel::daemon::ownership::atomic_write_mode`），所以进程被强制结束不会留下半个 JSON 文件；主机断电时，已应答的消息仍可能丢失（后一句由没有 fsync 推出，未实测）。

文件权限收紧了（confirmed(实测)，场景 `16-event-log` 与逐文件比较，umask 为 022）。内核在 `var` 下新建的目录是 0700；写锁、出站记录及其索引、replay 日志、用量与遥测文件是 0600。v0.9.1 分别是 0755 与 0644。事件日志、by_id 索引、去重表、会话的 `state.json` 与 `meta.md` 仍是 0644，由上级目录的权限保护。已经存在的目录不会改权限：在 v0.9.1 用过的目录上启动 v0.10.0，`var` 及其下各目录和 `run/locks` 仍是 0755，所以升级的主机不会自动得到更严的目录权限（confirmed(实测)，一次性运行）。

### 5.3 去重

去重表 `var/registry/dedup.jsonl` 的键、共用范围与没有过期的特点都不变（confirmed(实测)，场景 `12-idempotency`；INTERNALS 5.3）。键是 `<来源种类>:<幂等键>`，所以同种类的另一个会话、另一个渠道、`channel.command` 用同一个键都会得到第一条消息的事件 id；`spine.record` 的 `<source>:<conversation>:<dedup_key>` 与渠道消息在同一个键空间里，会互相命中；`session.notify` 重复时返回 `duplicate: true`，换了正文返回 `idempotency_conflict`；重启后仍有效；重复请求仍会改写目标会话的 `state.json`。

**v0.9.1 在并发重发时会漏判，v0.10.0 不会。** v0.9.1 在事件写进日志之前先登记去重键，两次写之间让出执行权，同一个键的并发请求可能查到键却读不到事件，于是被当作新消息。实测把同一条消息同时发 8 次、共 10 组：v0.9.1 每次运行都多写 2 到 7 条事件，v0.10.0 每次都是 0。`session.notify` 的差别更大，因为 v0.9.1 先查询、投递成功后才登记：同一个幂等键同时发 8 次，v0.9.1 投递了 8 条，v0.10.0 只投递 1 条（confirmed(实测)，场景 `12-idempotency`）。

有一个 INTERNALS 没有写明的后果，两版相同（confirmed(实测)）：键已登记而事件不在日志里时，消息按新消息处理，但表里的旧记录不会改正，所以带这个键的每一次重发都再写一条新事件，去重对这个键一直失效。

### 5.4 按 id 读取、索引保留期与读取接口

按 id 读取的四步与 v0.9.1 相同，只是不再把 by_id 索引装进内存：`kernel::wal::claims::lookup` 每次都打开并从头扫描索引文件，命中后按偏移读取，核对 id，不符时顺序扫描该分区，再不行按日期倒序扫描（confirmed(静态)）。预先放入 12 天的事件再启动：索引只保留最近 7 天，11 天前的事件仍经重发去重键读到，分区文件一个不删（confirmed(实测)，场景 `16-event-log`）。保留天数仍由 `"ALADUO_SPINE_INDEX_RETENTION_DAYS"`（`kernel::wal::boot::compact`）决定，只在启动时裁剪。

每次查找都扫描索引，查找开销与近 7 天的事件数成正比；在事件很多的主机上这个开销有多大，没有测量。

`spine.tail`、`spine.activity`、`spine.cat` 与 `memory.read` 的结果与 v0.9.1 相同（confirmed(实测)，场景 `16-event-log`）。`spine.tail` 的缺省条数 200 与上下限 1、500 写在内嵌的 JSON 里（`kernel::observe::window::LIMITS`），不带 `after_id` 时仍只读当天。`redact: "external"` 的规则不变：`channel.message`、`agent.result`、`external.record`、发往 void 会话的 `route.deliver` 原样返回，`channel.command` 与 `config.changed` 只剩事件头。`memory.read` 仍拒绝越界路径与指向目录外的符号链接。

`spine.cat` 多了三个参数（confirmed(实测)，场景 `16-event-log`）：`limit` 加 `tail: true` 取最后若干条匹配的事件（单独用 `limit` 取前若干条，只见于协议包注释）；`tool_brief` 与 `json` 一起用，在工具行上加 `input_brief` 与 `full_name`。`duoduo console` 的请求结构带有 `"tool_brief"`（`<console::protocol::SpineCat as Serialize>::serialize`）与 `tail`，所以至少控制台会用到它们（confirmed(静态)）。

### 5.5 邮箱与重启恢复

邮箱仍是 inbox 指针文件加 `mailbox/pending/` 下的条目，合并、去掉已完成项的规则由 `kernel::daemon::mailroom::merge` 与 `kernel::daemon::mailroom::retire` 实现；读不出的 inbox 文件仍移到 `"quarantine"`（`kernel::daemon::mailroom::merge`）（confirmed(静态)；正常路径上的文件实测相同）。归档后迟到的条目、孤立条目由 `kernel::daemon::mailroom::cleanup_orphans` 清理，它在每次为会话选取下一批消息时运行（confirmed(静态)，调用者是 `kernel::daemon::turn_batch::select` 等三个选取函数）。

SIGKILL 之后的恢复与 v0.9.1 逐行相同（confirmed(实测)，场景 `11-kill-recover`，两版报告零差异；INTERNALS 5.5）。`kernel::daemon::foreground::Sessions::recover` 从会话索引与邮箱找出有待处理条目的会话并唤醒：

| 被强制结束时的状态 | 重启后 |
|---|---|
| 引擎正在处理、没有回复 | 重新执行，引擎以原来的会话 id 续接 |
| 已回复，邮箱项已删除 | 不再执行 |
| 已回复，但在删除邮箱项之前被结束（手工放回指针模拟） | 不再执行，指针被清掉；依据是出站索引里已有这个事件的记录（`kernel::daemon::output::Index::find`） |
| 排在正在进行的一轮之后 | 条目保留，等前一条完成 |
| 事件已进日志、没有写 inbox 指针 | 不执行；带原幂等键重发得到旧事件 id，仍不执行 |

最后一行是 v0.9.1 已有的缺口，内核没有补上；窗口仍是几次本地文件写入。

恢复也跨版本有效：v0.9.1 在一轮进行中被 SIGKILL，随后经 `daemon.js` 在同一目录启动 v0.10.0，这一轮以原来的引擎会话 id 重新执行，v0.9.1 登记过的幂等键仍返回原事件 id（confirmed(实测)，一次性运行）。

## 6 网关与控制面

控制面删除了远程监听器，把方法的权限写进一张表；入站、出站和网关命令的规则没有变。落库事件类型、41 个方法和只读名单的全集在附录 A。

### 6.1 两个监听器

监听器从三个减为两个：远程监听及其口令检查被删除（confirmed(实测)，场景 `10-writer-lock`：`ALADUO_DAEMON_TOKEN` 与下面两个变量都设置时，v0.9.1 在该端口应答，v0.10.0 拒绝连接）。设置 `ALADUO_DAEMON_HOST` 或 `ALADUO_REMOTE_PORT` 只得到一行警告 `"[daemon] ignoring ALADUO_DAEMON_HOST and ALADUO_REMOTE_PORT. Native daemon management is local only."`（`kernel::daemon::run_with`）。`system.config` 仍显示 `daemon_host` 一项，它只是配置展示，不表示监听地址。

其余规则与 v0.9.1 逐项相同（confirmed(实测)，场景 `14-http-rpc`、`01-boot`）：TCP 固定绑定 127.0.0.1；Host 与 Origin 必须是本机名字，否则 403，`/healthz`、`/readyz`、`/dashboard` 三个路由除外；unix socket 不检查 Host，权限 0600，所在目录须为 0700；TCP 上的 `/ws` 返回 426；请求体上限为 TCP 1 MiB、socket 100 MiB；`/ws` 的单条消息上限也是 100 MiB（最后一项 confirmed(静态)，`const 104857600`（`kernel::daemon::ws::upgrade`））。内核没有使用 fastify，但实测的九种畸形请求得到的状态码、`"FST_ERR_CTP_INVALID_JSON_BODY"`（`kernel::daemon::http::load_body`）这类错误代码与正文都与 v0.9.1 相同。请求体超限时两版都凭 `Content-Length` 返回同样的 413，但内核随即关闭连接，不读完请求体：把 101 MiB 整个发给 socket 时，客户端有时先得到写入错误（`EPIPE`），读不到 413（confirmed(实测)，一次性运行，四次中一次）。

### 6.2 权限类别

方法与权限类别的对应表内嵌在 `kernel::rpc::METHODS`，两个监听器由 `kernel::rpc::control::authorize` 在分发之前检查，分享由 `kernel::rpc::share_access` 查同一张表（confirmed(静态)，已读反汇编；放行结果 confirmed(实测)，场景 `14-http-rpc`、`17-share`）。v0.9.1 用一个只读方法集合加若干专门分支，现在五种类别决定一切：

| 类别 | unix socket | 只读 TCP | owner 分享 | public 分享 |
|---|---|---|---|---|
| `operator` | 可用 | 拒绝 | 拒绝 | 拒绝 |
| `read` | 可用 | 可用 | 可用 | 拒绝 |
| `projected` | 可用 | 可用 | 可用 | 可用，结果先改写 |
| `history`（只有 `spine.cat`） | 可用 | 拒绝 | 参数受限时可用 | 拒绝 |
| `worker` | 只接受有效的 pi 口令 | 拒绝 | 拒绝 | 拒绝 |

只读端口拒绝时返回 `-32601` 与 `"Method not available on read-only endpoint"`（`kernel::rpc::control::authorize`），检查在识别方法名之前，所以未知方法得到同一条消息。带 `worker_token` 的调用先核对口令，无效时一律 `-32001`；口令有效时只能用 `worker` 类方法。

`POST /mcp` 仍只在 unix socket 上，没有口令时返回 401（confirmed(实测)）；grok 与 agy 的桥接进程经它取得工具（3.5）。

### 6.3 dashboard 分享

owner 与 public 两种分享的参数、链接、PIN、五次错误锁定、观看上限、通知文字都不变（confirmed(实测)，场景 `17-share`，用一个只打印地址的程序代替 `tailcat`；INTERNALS 6.1）。每个分享仍有自己的 0600 权限 socket；owner 分享可读七个只读方法与受限的 `spine.cat`；public 分享只读五个方法，实测返回的内容里没有会话键、消息文字与本机路径，请求其他方法被拒并给主会话发一条通知。

差别有两处。看护进程由内核自己以 `"--tunnel-watcher"`（`kernel::daemon::shares::child::spawn`）运行，不再需要包内的 JavaScript 文件。停止 daemon 时，v0.10.0 删除分享的 socket 文件，v0.9.1 会留下它；隧道进程两版都会结束（confirmed(实测)）。`tailcat` 与网页一侧的加密没有测试。

### 6.4 入站

`/loop` 在 v0.10.1 上已取消，见 16.7。

入站的检查、路由与返回值没有变化（confirmed(实测)，场景 `19-gateway`、`14-http-rpc`；INTERNALS 6.2）。`kernel::rpc::ingress::admit` 检查 WebSocket 调用是否带来源种类与渠道 id，`kernel::daemon::ingress_workspace::workspace` 按"参数给出的目录 → 渠道配置的新会话目录 → 会话已绑定的目录 → daemon 的工作目录"的次序取工作目录，`kernel::daemon::ingress_workspace::bind` 记下渠道 id，`kernel::daemon::gateway::Gateway::begin` 登记去重键、写快照与事件，再决定由网关回答还是写邮箱指针。

网关自己回答的文字仍是 `/status`、`/debug`（`#debug`）、`/cancel`、`/clear`（`/reset`）、`/model`、`/effort` 与不带参数的 `/loop`，回复逐字相同；`/task x`、`/nope` 这类不认识的输入经 `channel.ingress` 进入会话，经 `channel.command` 得到 `"Unsupported command: {}"`（`kernel::daemon::gateway_commands::render`）。首尾空白会先去掉，所以前面带空格的 `/status` 也由网关回答。路由表在 `kernel::ingress::action`。void 会话的拒绝文字、工作目录不存在时的 `-32010`、非法 `channel_id` 的错误、新渠道 id 自动建立描述符，也都相同。

`channel.ingress` 多了一个可选参数 `interjection_note`，原样存进事件，v0.9.1 收到时丢弃它（confirmed(实测)，场景 `19-gateway`）；它在消息加入运行中的 turn 时使用，见 7.2。

`channel.file.upload` 把文件写到会话工作目录的 `inbox/<文件名>/` 下，`channel.file.download` 可以读取工作目录之外的任何文件（实测读到了 `/etc/hostname`），两版相同（confirmed(实测)）。能打开 unix socket 的进程本来就有该用户的全部文件权限，所以这没有扩大权限。

### 6.5 出站：记录、拉取与推送

出站记录的路径、字段、索引与游标不变（confirmed(实测)，场景 `15-delivery`；INTERNALS 6.3）。HTTP 上的 `channel.pull` 只读不推进游标，立即返回，`wait_ms` 不起等待作用；`channel.ack` 推进游标，未知游标返回 `-32602`，确认较早的记录不会使游标后退，也不改变记录的 `pending` 状态。WebSocket 上的 `channel.pull` 先回放积压再接收新记录，每送出一条就把记录标为 `sent`、计一次尝试并推进游标；一条连接同时只订阅一个会话。标记的时机不同：内核等这一帧写进套接字之后才由 `kernel::daemon::ws::write_row` 发回执，再由 `kernel::daemon::pull::Receipt::apply` 标记；v0.9.1 的 `createOutboxDeliveryManager (fRt)` 调用发送函数后就标记（confirmed(静态)）。

送达失败的重试规则也不变：没有订阅者的记录保持 `pending`；尝试上限为 5 次（`"maxAttempts"`（`kernel::daemon::cadence_delivery::MAX_ATTEMPTS`））；`kernel::daemon::cadence_delivery::flush` 在启动时和每次心跳时重试；种类为 job 或 meta 的记录没有渠道，直接标为已送达（confirmed(静态)，`kernel::daemon::cadence_delivery::offer`；次数上限与心跳重试没有实测）。

replay 日志末行残缺或漏掉记录时，两版都能补齐：把 replay 日志的第四行截断、第五行删去、并删掉对应索引行后重启，新消费者仍按次序取到全部五条，之后的记录接着排列（confirmed(实测)，场景 `15-delivery`）。补齐在 `kernel::daemon::replay::Index::complete`，次序由 `kernel::daemon::outbox_order::order` 按创建时间、再按 id 排定。CHANGELOG 说积压数万条回复时 daemon 不再停顿，这是相对 0.10.0-rc.1 的修复，本文没有测量。

推送的通知多了两种，都只发给订阅了 `tool` 的连接：

- `session.sent`：渠道适配器调用 `channel.sent` 之后，除写事件外还推送这条消息，附件带路径（confirmed(实测)，场景 `15-delivery`；`"session.sent"`（`kernel::wal::sent::Sent::frame`））。
- `session.input_taken`：运行中的 turn 收下人的消息时发出，见 7.2。

`channel.attached` 事件仍只在渠道挂接到有引擎的会话时写，两次对 void 会话的订阅都没有写（confirmed(实测)，两版相同）。

### 6.6 重启原因文件与状态查询

重启原因文件 `var/daemon-restart-reason.json` 的内容与效果不变（confirmed(实测)，场景 `11-kill-recover`、`16-event-log`；INTERNALS 6.4）：启动时认领并删除，2020 年的 `requested_at` 同样被接受，截断的 JSON 被静默删除；原因去掉首尾空白后送给唤醒目标，旧会话的第一轮开头带 `"[system] You're running under a new daemon process"`（`kernel::daemon::actor_hints::plan`）与原因。认领方式略有不同：`kernel::daemon::actor_hints::consume` 先把文件改名再读，读取失败时放回原处，v0.9.1 是先读后删（confirmed(静态)）。

`system.status` 在一轮进行时多给 `turn_started_at`（confirmed(实测)，场景 `15-delivery`），正在执行的工具另带 `"input_brief"`（`kernel::daemon::actor_stream::Stream::execution`）（confirmed(静态)）。`system.config` 删去 `sdk_debug`、`log_session_lifecycle`、`log_runner_tool_events`、`log_runner_thought_chunks` 四项（confirmed(实测)，场景 `01-boot`）。

## 7 Drain 与 turn 控制

每个会话仍然至多一个 turn 在运行，切批规则和中断规则不变。改变集中在两处：人的消息更容易加入正在运行的 turn（7.2），以及引擎失败时用户得到什么（7.4、7.5）。

### 7.1 一批消息如何成为一个 turn

v0.10.1 上等待中的通知不再按本节的规则切批，见 16.1。

切批规则与 v0.9.1 相同：每批最多 5 条，相邻两条相隔不超过 180 秒，人的消息与系统事件不混在一批，含斜杠命令的批次逐条处理，合并后只回复一次、挂在最后一条上（confirmed(实测)，场景 `28-turn-input`：十二个排队的事件在两个版本上切出相同的九个 turn；把事件时间改成相隔 179 秒时合并，相隔 181 秒时分开）。两个数值现在写在内嵌文档里：`"batchSize": 5`（`kernel::daemon::turn_input::GUIDE`）与 `"temporalMergeWindowMs": 180000`（`kernel::daemon::turn_input::GUIDE`）。规则本身见 INTERNALS 7.2。唯一例外是 7.2 的插入路径，它允许系统事件与人的消息同批。

选择函数在每次 turn 之前执行 `kernel::daemon::mailroom::merge` 把 inbox 并入邮箱，再读取待处理项，并跳过已有回复的事件（`kernel::daemon::output::Index::find`）；找不到正文的事件记一条日志，以 `"[runner] mailbox event unresolved"`（`kernel::daemon::turn_batch::select_with`）开头（confirmed(静态)）。

### 7.2 人的消息进入正在运行的 turn

本节讲 v0.10.0。v0.10.1 起单独到达的通知也加入正在运行的 turn，见 16.1。

人的消息在 Claude 会话里等到主代理的下一批工具调用结束，随工具结果一起进入当前 turn；当前 turn 之后不再调用工具时，消息成为下一个 turn。这一点与 v0.9.1 相同，变化是启动当前 turn 的事件不再受限制（confirmed(实测)，场景 `21-join-turn`）。各种情况的结果如下。

| turn 运行中到达的内容 | v0.10.0 | v0.9.1 |
|---|---|---|
| 人的消息，turn 由人的消息启动 | 插入当前 turn，回复仍挂在原消息上 | 相同 |
| 人的消息，turn 由通知启动 | 插入当前 turn，回复改挂在这条新消息上 | 等当前 turn 结束，另开一个 turn |
| 人的消息带图片 | 插入当前 turn，附图片路径和一段使用说明 | 不插入，另开一个 turn |
| 人的消息带其他文件 | 插入当前 turn，附文件路径 | 不插入，另开一个 turn |
| 只有通知 | 等当前 turn 结束，另开一个 turn | 相同 |
| 通知排在人的消息之前 | 与人的消息一起插入，各条标明来源 | 每个事件各开一个 turn |
| 通知排在最后一条人的消息之后 | 不随消息插入，另开一个 turn | 相同 |
| 单独一条以 `/` 开头、网关不处理的消息 | 另开一个 turn | 相同 |
| 人的消息排在这样一条 `/` 消息之后 | 两条各开一个 turn | 两条合并后插入当前 turn |
| 引擎接纳当前 turn 之前到达的人的消息 | 不插入，另开一个 turn | 相同 |
| 当前 turn 之后没有工具调用 | 另开一个 turn | 相同 |
| 只有子代理在调用工具 | 继续等主代理的工具调用 | 相同 |
| Claude Code 为已结束的后台任务自己开的 turn | 不插入，等它结束后另开一个 turn | 相同 |

最后一行说明 CHANGELOG 所写的 "also when a notification or other system event started that turn" 有一个例外：由引擎自己发起的 turn 不接纳消息，消息在它结束之后才写给引擎（confirmed(实测)，场景 `28-turn-input` 检查了写入次序）。

消息插入之后就算处理完毕，不会再交给引擎第二次。turn 随后被 `/cancel` 打断时，下一个 turn 的 `interrupted-context` 只含启动那个 turn 的输入，不含插入的消息，两个版本相同（confirmed(实测)，场景 `21-join-turn`）；续接的引擎会话里是否留有它取决于 Claude Code，未证实推测。turn 随后崩溃或以错误结束时的处理见 7.4。

**注入点从每次工具调用改为每批工具调用。** Claude 上，v0.9.1 在每个工具调用结束时经 PostToolUse hook 注入，内核在一批工具调用结束时经 PostToolBatch hook 注入（登记的 hook 见 3.3 的表）。注入内容由 `kernel::daemon::foreground::control::Interjection::take` 以 `"additionalContext"`（`kernel::daemon::foreground::control::Interjection::take`）返回。hook 输入带 `agent_id` 时不注入（confirmed(静态与实测)：`"agent_id"`（`kernel::daemon::foreground::Sessions::receive`））。模型并行发出几个工具调用时，消息因此在整批完成后进入，而不是在第一个完成后进入；这个推论依赖 Claude Code 触发 PostToolBatch 的时机，未证实推测。

**切窗口与暂存。** 会话收到新事件后，`kernel::daemon::foreground::Registry::admit` 调用 `kernel::daemon::foreground::Session::offer`；后者在当前 turn 已被引擎接纳、没有调用过 Skip 时，用 `kernel::daemon::foreground::control::select_interjection` 从邮箱切出一批，它仍使用普通 turn 的选择函数 `kernel::daemon::turn_batch::select_with`，另外排除已经认领的事件（confirmed(静态)）。每到一条人的消息就切一次，切出的几批在一次注入里依次给出，所以七条消息可以在一次工具调用后全部进入，不受单批 5 条的限制（confirmed(实测)）。v0.9.1 的对应实现是 INTERNALS 7.4 的 `pendingSteer`，其中"当前 turn 由没有用户消息的事件启动时不暂存"和"新消息带附件时不暂存"两个条件在内核中不再成立（confirmed(实测)）。待选的消息里排在最前的以 `/` 开头时，整批都不插入，后面的消息也各开自己的 turn（confirmed(实测)；选择函数用斜杠判断的分支在 `kernel::daemon::turn_batch::select_with`）。

**混合批次的写法是新的。** 一批里既有系统事件又有人的消息时，`kernel::daemon::turn_input::combined` 除了原有的合并说明，再加两行来源说明，以 `"Entries marked origin="`（`kernel::daemon::turn_input::combined`）开头，并把每条包进带 `origin` 属性的 `event` 元素（`"origin=\"{}\""`（`kernel::daemon::turn_input::combined`））。人的消息必须处理：回答它，或者明确决定不需要回答；系统条目只是通知。不在运行中的 turn 里插入时，一批仍只由人的消息组成，合并文本的格式与 v0.9.1 逐字相同（confirmed(实测)，场景 `28-turn-input`）。

**插入时的两段附加文字也是新的。** `channel.ingress` 新增可选参数 `interjection_note`，渠道用它说明"在别的工作进行中怎样回答这条消息"；内核只在消息插入运行中的 turn 时把它放在正文之前（`"interjection_note"`（`kernel::daemon::turn_input::offer`）；confirmed(实测)，没能插入而另开 turn 的消息不带它）。消息带图片时，正文之后附上落盘路径和一段说明，要求模型在文字本身已经完整时不要打开图片（`"These image paths are optional context."`（`kernel::daemon::turn_input::offer`）；confirmed(实测)）。

**渠道会收到新通知 `session.input_taken`。** 消息进入 turn 的那一刻，内核向订阅了 `tool` 的消费者发送这条通知，带上被接纳的事件 id 列表和此后内容所回答的锚点事件（`"session.input_taken"`（`kernel::daemon::actor_stream::input_taken`）；confirmed(实测)，只订阅 `stream`、`final` 或 `stream_end` 的消费者收不到）。系统事件启动的 turn 接纳人的消息后，锚点换成人的消息，随后的 `session.stream_end` 和出站记录都挂在它上面；人启动的 turn 锚点不变（`kernel::daemon::foreground::Session::board`，confirmed(实测)）。被接纳的邮箱项在同一时刻标记完成。

**其他引擎走各自的原生接口。** Codex、Grok、agy 与 pi 由 `kernel::daemon::foreground::adapter::steer` 处理：ACP 引擎经 `kernel::daemon::foreground::acp::Client::steer`，Codex 与 pi 各向自己的 worker 发一条请求。引擎确认后，`kernel::daemon::foreground::Registry::steered` 换锚点、发 `session.input_taken`、标记邮箱项完成，再尝试接纳下一批（confirmed(静态)）。准入函数与 Claude 是同一个，系统事件启动的 turn 在这四个引擎上同样接纳人的消息：Codex 收到 `turn/steer`，Grok 收到 `_x.ai/interject`，agy 收到第二个 `session/prompt`，pi 收到 `steer`，随后只有一条回复，挂在人的消息上；v0.9.1 在 Codex、Grok 与 agy 上为同一条消息另开一个 turn（confirmed(实测)，场景 `21-join-engines`；v0.9.1 的 pi 没有对照）。

### 7.3 中断

新消息从不中断运行中的 turn；用户用 `/cancel`、`/clear` 或新增的 `session.interrupt` 中断它。`/cancel` 与 `/clear` 对 turn 的处理与 v0.9.1 相同（confirmed(实测)，场景 `22-cancel`）。

`/cancel` 关闭 Claude 的标准输入并终止进程，turn 以 `interrupted` 结束，输入文本存进会话状态。下一条消息用原会话 id 启动新进程，开头依次是中断标记 `"[Request interrupted by user]"`（`kernel::daemon::actor_hints::interrupt_marker`）、被打断的输入、新消息。它对系统事件启动的 turn 同样有效。已经排给这个 turn、还没有注入的消息不会丢：它留在邮箱里，中断之后立刻成为下一个 turn。

有两个细节两个版本相同、容易误解，INTERNALS 没有明确写出。第一，会话空闲但引擎进程还在时，`/cancel` 也返回 "interrupted active turn"、结束进程，并让下一个 turn 带上中断标记，尽管没有 turn 在运行。第二，`/clear` 打断一个 turn 之后，新会话的第一个 turn 仍会带上被打断的输入，与"不要继续之前的工作"的说明一起出现。另有一处文字变化：从未运行过的会话收到 `/cancel` 时，原因从 idle 变成 `"- reason: not_found"`（`kernel::daemon::foreground::Sessions::command`）。

`session.interrupt` 是新的 RPC 方法，接受 `target` 或 `session_key`，只适用于渠道会话，对运行中的 turn 效果与 `/cancel` 相同，但不写出站回复，结果只在 RPC 返回值里；从未运行过的会话返回 `interrupted` 为 false、状态 `not_running`，会话不存在时返回 `not_found`；中断后订阅者收到原因为 `interrupted` 的 `session.stream_end`（confirmed(实测)，场景 `22-cancel`、`15-delivery`、`14-http-rpc`）。

### 7.4 引擎失败：重试与报告

错误文字、邮箱项的结清时机和结束通知在 v0.10.1 上有变化，见 16.3。

与 v0.9.1 相比有三处变化：有人的消息加入过的 turn 不再重试，错误文字不再带引擎的标准错误输出，三种情形下用户收不到任何回复（最后一项单独写在 7.5）。其余实测的情形相同（confirmed(实测)，场景 `23-engine-failure`、`35-engine-turns`）。

**重试。** 已有历史的会话里，引擎进程在 turn 中途退出时，内核换一个新进程把同一条消息再发一次，成功就只在事件日志里留一条 stage 为 resume 的 `agent.error`，用户看不到；再失败才报告。重试时 claude 与 codex 不带原来的会话 id，也就是用一个没有历史的新会话（`kernel::daemon::foreground::Session::retry_without_resume`）；grok 与 agy 恢复原会话。代价是 claude 会话从此接在重试建立的新会话上，无论重试成败，之前的对话都不在其中；codex 在重试也失败之后仍续接原线程。claude、codex、grok、agy 的这些行为与 v0.9.1 相同，pi 只在内核上测过（confirmed(实测)）。

两种 turn 不重试。claude 新会话的第一个 turn 崩溃时直接报告，两个版本相同。有人的消息加入过的 turn 也直接报告，这是新行为：v0.9.1 照样用全新会话重试，但只重发启动 turn 的输入，插入的消息就此丢失，用户得到一条没有提到它的回复。内核不重试，直接报告错误，并保留原会话 id，下一条消息续接原来的对话；插入的消息同样不会重发，但用户能从错误回复里知道这一轮失败了（confirmed(实测)）。

**报告。** 用户收到一条 `"[duoduo:drain-error] agent turn failed at sdk_turn."`（`kernel::daemon::turn_error::format_hint`）开头的回复，事件日志追加 `agent.error`，下一条消息正常处理。邮箱项在报错时还留在邮箱里，下一次切批时才因为已有回复而被跳过并结清，两个版本相同（confirmed(实测)）。提示文字由两份内嵌提示拼成：claude 用 `kernel::daemon::turn_error::HINTS`，其他引擎用 `kernel::daemon::turn_error::PROVIDERS`，各有"进程崩溃"和"后端报错"两段。是否算进程崩溃由错误文字决定，四个标记之外还接受同时出现 spawn 与 enoent（`"process exited with code"`（`kernel::daemon::turn_error::HINTS`）、`"enoent"`（`kernel::daemon::turn_error::format_hint`））。文字中只有 pi 的崩溃提示是新的，要求检查 `pi --version`，不再建议重装 duoduo（confirmed(静态)：其余各段都能在 v0.9.1 的 daemon 中找到原文；实测触发了各引擎的崩溃段，以及 codex、grok、agy、pi 的后端报错段）。claude 的退出信息只有退出码或信号；引擎在 daemon 写完第一个请求之前就退出时，错误文字有时是管道错误（"Broken pipe"），连退出码也没有（场景 `36-claude-start-failure` 与 `36-silent-failure` 的 job 与其他引擎上出现过）。v0.9.1 附在后面的标准错误输出没有了，daemon 日志里也没有，因此只看回复和日志无法知道引擎退出前说了什么（confirmed(实测)，场景 `36-claude-start-failure`）。claude 把后端错误作为普通结果文字返回时，两个版本都直接转发，不附提示（confirmed(实测)）。

**以错误结果结束的 turn。** Claude 返回 `error_during_execution` 时，两个版本都把这个 turn 按 `interrupted` 结束，不告诉用户，也不写 `agent.error`（confirmed(实测)；`kernel::daemon::foreground::Session::unfinished`）。同样有一个新的例外：turn 里插入过人的消息时，内核把它当作失败报告，写 `agent.error`，文字是 `"Claude Code ended the turn before it finished"`（`kernel::daemon::foreground::Session::unfinished`），v0.9.1 仍不告诉用户，也不写 `agent.error`（confirmed(实测)）。其他错误结果两个版本相同：`error_max_turns` 作为失败报告；以 `success` 返回但带错误标记的结果（例如 API 错误），其文字原样作为回复发出（confirmed(实测)）。

**结束通知。** `session.stream_end` 多了两种原因：`"done"`（`kernel::daemon::foreground::finish::Ending::send`）与 `"failed"`（`kernel::daemon::foreground::Session::failed`），只发给订阅了 `stream_end` 而没有订阅最终回复的消费者；v0.9.1 在这两种情况下不发送通知。订阅最终回复的消费者仍只会收到 `interrupted` 与 `skipped`（confirmed(实测)，场景 `21-join-turn`）。`@openduo/protocol` 的类型没有列出这两个值。

### 7.5 用户收不到回复的三种情形

第三种情形在 v0.10.1 上已修复，前两种仍在，见 16.3。

以下三种情形在 v0.9.1 上会回复用户，在 v0.10.0 上渠道里没有任何回复（confirmed(实测)，场景 `36-claude-start-failure` 与 `36-silent-failure`）。处置办法见开头的"升级之前要知道的回归"。

| 情形 | v0.9.1 | v0.10.0 |
|---|---|---|
| Claude Code 一启动就退出，还没有应答 `initialize` | 回复 `drain-error`，带退出码和它写到标准错误的内容 | 不回复；标准错误、事件日志、`last_error` 都没有记录 |
| Claude Code 向 daemon 提问后、得到答复前退出 | 回复 `drain-error` | 是否回复取决于先后，实测同样的十二个会话里有两个到九个得到回复；`last_error` 为 `Claude transport closed before control response` |
| 渠道会话的引擎是 agy，配置的 `prompt_mode` 为 override | 回复拒绝说明，消息标记完成 | 不回复；`last_error` 为拒绝说明 |

**第一种：退出到达时没有当前 turn。** 内核把它当作空闲进程的退出处理：`kernel::daemon::foreground::Sessions::receive` 在没有当前 turn 时调用 `kernel::daemon::foreground::Session::stop` 清理进程，不进入写错误回复的 `kernel::daemon::foreground::Session::failed`（confirmed(静态与实测)）。凡是让 Claude Code 在启动阶段退出的配置问题都会这样表现。实测到的一个真实例子是以 root 身份运行 daemon：随包的 Claude Code 拒绝 root 使用 `bypassPermissions`，打印说明后以状态 1 退出；v0.9.1 把这句说明回复给用户，v0.10.0 不回复，也不记录（confirmed(实测)，模型地址指向关闭的端口，Claude Code 在联网之前就已退出）。给 daemon 的环境加上 `IS_SANDBOX=1` 后同一个可执行文件不再因此退出（confirmed(实测)，单次运行）。已有历史的会话续接失败不属于这一类：真实的 Claude Code 找不到会话 id 时先发出一条错误结果再退出，内核随即用新会话重试，用户得到回复（confirmed(实测)，单次运行）。

**第二种：两件事的先后。** 结果取决于内核先处理哪一件事：先发现提问的答复写不出去，就不回复；先处理进程退出，就照常重试并回复。场景让十二个会话的脚本各发一个请求后立即退出，多次运行中得到回复的会话最少两个、最多九个，每次不同；一次发几百个请求时全部没有回复。v0.9.1 每次都回复。codex 与 grok 在同样的一个或十个未答请求下都正常回复（confirmed(实测)；codex 与 grok 的结果来自单独一次运行）。

**第三种与第二种走同一条路径。** 启动或推进 turn 的函数返回了内部错误，由 `kernel::daemon::foreground::Session::progress` 接住，打印 `"Unable to run foreground turn: {}"`（`kernel::daemon::foreground::Session::progress`），并由 `kernel::daemon::foreground::Context::record_error` 把错误写进会话状态的 `last_error`，不写出站记录，也不追加 `agent.error` 事件（confirmed(静态与实测)）。

**消息何时再执行。** 三种情形里消息都留在邮箱。只修好原因不会让它执行；下一条消息到来时与它合并成一批，daemon 重启也会执行它（confirmed(实测)，场景 `36-claude-start-failure`）。如果正是它使进程退出，下一条消息会跟着失败。所以排查一个不回复的 claude 渠道时，除了 daemon 的标准错误和该会话 `state.json` 的 `last_error`，还应当以运行 daemon 的用户手动启动一次 Claude Code，因为第一种情形不留痕迹。job 与后台分区不受第一种影响：claude 一启动就退出时，job 记 `job.fail`，分区记 `agent.error`（confirmed(实测)，job 见场景 `36-claude-start-failure`，分区为单独一次运行）。其他四个引擎一启动就退出时仍正常回复错误（confirmed(实测)，场景 `36-silent-failure`）。

**agy 与 override 在其他入口仍被明确拒绝。** ManageJob 创建、`session.config` 在同一层写入、手工编辑的 job 文件和后台分区，两个版本都给出同一段说明。手工编辑的 job 在内核上只记 `job.fail`，不再另写 `agent.result` 与 `agent.error`（confirmed(实测)，场景 `36-silent-failure`）。

### 7.6 daemon 停止与重启

本小节说的是正常停止，即 SIGTERM；被 SIGKILL 的情形见 5.5。收到 SIGTERM 时，内核把运行中的 turn 按中断处理并保存输入文本；新 daemon 启动后，会话在第一个 turn 里得到一次重启提示。场景 `24-restart` 在两个版本上的输出完全相同（confirmed(实测)）。

被打断的 turn 不会自动重做：只有邮箱里还有消息的会话、和重启原因文件点名唤醒的会话会自己开始 turn，其余会话等到下一条消息才带上重启提示和被打断的输入。原因文件启动时读取一次后删除（6.6），唤醒通知的正文由 `kernel::daemon::actor_hints::Reason::wake_text` 生成。各会话都用原会话 id 续接。文件格式与投递规则见 INTERNALS 6.4。

## 8 会话、锁与并发池

进程写锁和归档改变最多；并发池、空闲回收、空闲压缩与主会话的规则没有变。会话状态文件的合并写入在 `kernel::daemon::session_state::patch`（confirmed(静态)，字段含义见 INTERNALS 8.1）。

### 8.1 进程写锁与接管

一个数据目录仍只允许一个 daemon，但判断依据由"锁文件里的 pid 与心跳"改为"对目录 `run/locks` 的 flock"（confirmed(静态)与 confirmed(实测)，场景 `10-writer-lock`）。`kernel::daemon::ownership::Lease::acquire` 与 `kernel::daemon::serve` 先对这个目录取非阻塞的排他锁，取不到就退出；进程结束时操作系统自动释放这把锁，所以不需要猜测 pid 是否被复用，也不需要 v0.9.1 的 120 秒过期时间与 `boot_id`。锁文件 `run/locks/daemon-writer.json` 仍写，字段去掉 `boot_id`，增加 `locked_directory`（值固定为 `run/locks`）与 `socket`。

实测的各种情形如下（场景 `10-writer-lock`）。被拒时的说明都指向锁文件与 socket 两个路径，例如 `"Runtime lock already held"`（`kernel::daemon::ownership::Lease::initialize`）；与 v0.9.1 不同，说明里没有持有者的 pid。

| 情形 | v0.10.0 | v0.9.1 |
|---|---|---|
| 第一个 daemon 在运行，再启动一个，端口与 socket 相同或都不同 | 第二个退出，退出码 1；第一个不受影响 | 相同 |
| 本版 daemon 被 SIGKILL，锁文件与 socket 留在原处 | 直接接管 | 直接接管 |
| v0.9 daemon 的锁，pid 已不存在 | 内核自己拒绝；`daemon.js` 先删除它，所以经它启动成功 | 接管（confirmed(静态)，`isRuntimeWriterLockStale (Hgt)`） |
| v0.9 格式的锁，pid 仍存在 | 拒绝，不看心跳 | 心跳新鲜时拒绝；心跳停在 2020 年时接管 |
| 锁文件不是 JSON | 拒绝，报解析错误 | 覆盖 |
| `run/daemon.sock` 处是一个普通文件 | 拒绝，文件不动 | 拒绝，文件不动，说明更具体 |

接管自己版本留下的锁时，内核要求锁文件的 `runtime_dir`、`locked_directory`、`socket`、`pid` 与两个时间字段都在且合法，原 socket 没有人应答，删除之前再比较一次文件身份，中途变化就以 `"Daemon lease changed during recovery"`（`kernel::daemon::serve`）放弃（confirmed(静态)）。`daemon.js` 与 CLI 用同一段代码，只在同时满足以下条件时删除 v0.9 的锁：没有 `locked_directory` 字段、`runtime_dir` 相同、pid 不存在，并且 socket 文件不存在或连接被拒（confirmed(静态)，读自随包 JavaScript）。这与 CHANGELOG "A killed old daemon no longer blocks the new one" 一致，适用范围限于经 `daemon.js` 或 CLI 启动；由服务管理器直接执行内核时没有这一步，内核会拒绝启动。

daemon 运行期间每 30 秒核对并刷新一次锁（confirmed(静态)，`kernel::daemon::serve` 与 `kernel::daemon::ownership::Lease::verify`），核对失败就退出，退出码为 1。锁文件内容被改写时报 `"Daemon writer lock ownership lost"`（`kernel::daemon::ownership::Lease::verify`），目录被替换时报 `"Daemon locks directory replaced"`（`kernel::daemon::ownership::Lease::verify`），锁文件或整个 `run/locks` 被删除时报找不到文件。四种改动各在一个运行中的 daemon 上做过一次，v0.10.0 都在启动后第 30 秒退出，v0.9.1 在 65 秒内都继续运行（confirmed(实测)，一次性运行，没有写成场景）。原因是 v0.9.1 的 `refreshRuntimeWriterLockHeartbeat (rEe)` 发现锁不属于自己时只是不再刷新，此时可以有第二个 daemon 取得锁，两者同时写。因此手工删除 `run/locks` 会在半分钟内停掉正在运行的 daemon。

### 8.2 并发池与空闲回收

两个池的上限、空闲时间和行为都没有变。默认值在 `kernel::daemon::DISPLAY`：渠道会话 `"fallback": 10`（`kernel::daemon::DISPLAY`），job 会话 `"fallback": 6`（`kernel::daemon::DISPLAY`），空闲时间 `"fallback": 3600000`（`kernel::daemon::DISPLAY`），环境变量名不变；取位置与排队在 `kernel::daemon::actor_pool::Pool::claim`（confirmed(静态)）。

场景 `25-slots-idle` 把渠道池设为一个位置、空闲时间设为 1.5 秒，两个版本的输出完全相同（confirmed(实测)）。第一个会话占着位置时，另外两个会话没有引擎进程，状态是 idle；第一个会话自己的后续消息仍能插入它的 turn，不需要另占位置。turn 一结束位置就让出，排队的会话按到达次序运行，而让出位置的会话的引擎进程继续活着。每个会话最后一个 turn 结束 1.5 秒后，内核关闭引擎的标准输入，进程自行退出；下一条消息用原会话 id 启动新进程。

空闲到期由 `kernel::daemon::foreground::Sessions::expire` 处理：先停引擎进程，再看有没有渠道订阅；有订阅时继续保留会话记录，没有时移除记录，移除前检查 inbox，有新消息就重新运行（confirmed(静态)；与 INTERNALS 8.4、8.5 一致）。

### 8.3 空闲压缩

空闲压缩的条件、扫描间隔和写入内容没有发现变化。`kernel::daemon::foreground::idle::DEFAULTS` 给出每 60 秒扫描一次、每次最多触发 8 个会话；条件在 `kernel::daemon::idle_compact::resolve` 与 `kernel::daemon::idle_compact::Sweep::consider`（confirmed(静态)，条件的含义见 INTERNALS 8.4）。一次单独运行里，两个版本都在大约 119 秒后向闲置会话提交来源为 `idle-compact` 的 `/compact`，写出字段相同的 `compact_stats`，没有给用户发消息，并在下一个 turn 带上压缩说明（confirmed(实测)；这次运行超过一分钟，没有放进 `check.sh` 的场景）。

模型在 turn 中自动压缩时，`kernel::daemon::compact_result::complete` 记录压缩前后的 token 数与由此算出的建议阈值，写入的 `compact_stats` 与 v0.9.1 逐字段相同（confirmed(实测)，场景 `27-instruction-changes`）。

### 8.4 归档

归档不再丢掉聊天的设置，也不再要求会话的引擎进程先结束（confirmed(实测)，场景 `13-archive`；对应 v0.9.1 的 `archiveSessionIfQuiescent (CRt)` 与 `archiveSessionAndArtifacts (Qxe)`，INTERNALS 8.2）。

| 项目 | v0.10.0 | v0.9.1 |
|---|---|---|
| 会话空闲、引擎进程还在 | 归档成功，引擎进程随之结束 | 拒绝；发 `/cancel` 也不能解除，要等空闲超时或重启 daemon |
| 渠道描述符 `var/channels/<id>/` | 原地不动 | 移到 `var/channels-archive/` |
| 归档后的下一条消息 | 在原项目目录、用原 runtime 开始一个新的引擎会话 | 新建只有 id 与种类的描述符，回到默认工作目录与默认 runtime |
| 主会话 | 以 `reason: "main"` 拒绝，提示用 `/clear`、转移或 `--clear` | 照常归档 |
| 会话空闲时再次归档同一个会话键 | 成功，目录名加时间后缀 | 相同（重启 daemon 使会话结束之后） |

移动的内容是会话目录、入站快照、该会话的出站记录与 replay 日志。会话正在执行、有排队的唤醒、inbox 或邮箱非空、或目录读不出时仍以 `reason: "active"` 拒绝并给出处理办法；检查分两次，第二次在移动之前，发现新到的工作就放弃，与 v0.9.1 相同（confirmed(静态)，`kernel::rpc::archive::attempt`；正在执行的情形实测）。对已归档的会话，`session.notify` 与 `session.wake` 返回 `not_found`，不写事件；再归档一次也返回 `not_found`。

移动之前内核多一项检查，v0.9.1 没有（confirmed(实测)，场景 `13-archive`）：会话目录本身或其中的 `state.json` 是符号链接，并且移动后会指向别处或无法确认时，拒绝归档、保留原目录，RPC 返回 `-32603`，说明为 `"Cannot archive {}: link target would change or cannot be verified. Original preserved."`（`kernel::daemon::archive::verify_session_links`）。实测的是 `state.json` 为相对链接的情形；会话目录本身是链接的情形只见于静态阅读。目录里的其他符号链接不检查，照样移动。

### 8.5 主会话与会话分类

主会话的规则与文字全部不变，两版报告零差异（confirmed(实测)，场景 `18-main-session`；INTERNALS 8.6）：`channel.spawn` 不能取名 `main`；已有主会话时返回 `main_held`；会话内部认不出调用方返回 `no_caller`，不是主会话返回 `not_main`；转移时新旧双方各收到一条通知；启动时发现两个同名会话，两者都标为 `candidate` 并各收到一条通知，发给 `main` 的通知以 `ambiguous` 拒绝。实现为 `kernel::rpc::alias::Request::channel` 与 `kernel::daemon::gateway::Gateway::reconcile_main`。新增的一条是归档时拒绝主会话，见 8.4。

会话键的分类前缀集中在 `kernel::SESSION_PREFIXES`：`meta:` 与 `cadence:` 归 meta，`subconscious:`、`system:`、`job:` 各成一类，其余为 channel（confirmed(静态)）。v0.9.1 有三个分类函数，对 `cadence:` 等前缀结果不一（INTERNALS 8.1）；协议包现在也从同一份 JSON 生成分类。内核里是否还有别的分类函数没有逐一排查。

## 9 渠道适配器与会话配置

渠道适配器仍是独立的 Node 进程，经 unix socket 使用同一套方法（适配器本身不在本文范围内，见 INTERNALS 第 9 节与 ARCHITECTURE）。内核一侧，会话配置的规则没有变，适配器作者需要知道的协议变化有五处。

### 9.1 适配器作者需要知道的协议变化

- `channel.ingress` 接受可选的 `interjection_note`（7.2）。
- 新通知 `session.input_taken` 告诉订阅者哪些事件进入了运行中的 turn，以及之后的回复挂在哪个事件上；流式卡片应据此换到新的消息（7.2）。
- 新通知 `session.sent` 推送会话经渠道自己发出的消息（6.5）。
- `session.stream_end` 多了 `done` 与 `failed` 两种原因，`@openduo/protocol` 的类型没有列出它们（7.4）。
- `session.archive` 的拒绝原因多了 `main`，并且不再移走渠道描述符（8.4）；`job.create` 与 `system.config` 的四个日志字段被删除（6.6、附录 A.2）。

### 9.2 配置分层

会话设置仍分全局、种类、实例三层，`session.config` 的读取、写入、撤销、六种拒绝和写出的文件在两个版本上没有差别（confirmed(实测)，场景 `29-config-layers`；合并在 `kernel::daemon::session_config::layers::merged`，写入在 `kernel::daemon::session_config::write::commit`）。规则见 INTERNALS 9.3。写入会重排文件头：不认识的键与正文保留，YAML 注释丢失，这一点两个版本相同，INTERNALS 没有写到。

## 10 job 调度

job 的定义、调度、结束状态与投递都与 v0.9.1 一致（INTERNALS 第 10 节）。改变有四处：`job.create` 被删除；通知能进入正在运行的 job；带着未读通知被打断的一次性 job 不再重跑；打断一个空闲 job 的返回值变了。

### 10.1 定义、调度规则与创建

v0.10.1 新增带着当前对话启动的 job（`fork: true`），见 16.4。

job 的定义没有变：仍是 `var/jobs/active/<id>.md` 加同名 `.state.json`，五种调度规则、UTC 计算、创建校验和会话键的派生都与 v0.9.1 一致，INTERNALS 10.1 的描述继续适用。

**到期计算相同。**（confirmed(实测)，场景 `40-schedule-table`。）十九个 job 覆盖五种规则、标准 cron 的步长、月份名、`L`、日与星期并存、`run_at` 与已认领状态的组合，以及两条非法规则；两个版本的 `job.list` 给出的 `next_run_at` 逐个相同，抽取的一整行返回（定义、状态、会话键、工作目录）也相同。静态一侧，`kernel::daemon::jobs::schedule::facts` 把 cron 文字和状态文件整理成一组事实，`kernel::job::schedule::decision` 只对这组事实判定"现在、永不、某个时刻"，用的是"当前时刻不早于到期时刻"这一比较；`kernel::daemon::jobs::schedule::calendar` 解析 cron，接受 `"@weekdays"`（`kernel::daemon::jobs::schedule::calendar`）这类宏。会话键由 `kernel::job::session_key` 对 `"job|{}|{}|{}"`（`kernel::job::session_key`）取哈希得到，所以升级不会让已有 job 换一个会话。

**创建校验相同。**（confirmed(实测)，场景 `41-job-lifecycle`。）在一个渠道会话里经 ManageJob 连续提交二十一种调用（重复 id、非法规则、过大的时长、含斜杠的 id、缺 model 或 acceptance、跳出工作区的 `cwd_rel`、keepalive 加 stateless、读取已归档的 job 等），除列出 runtime 可选值的那条校验消息外，两个版本返回的文字相同。`kernel::daemon::actor_jobs::execute` 处理工具参数，`kernel::daemon::job_commands::create::publish` 校验并写文件；同 id 的旧状态文件会被移开，移开后的名字以 `.orphan` 结尾（confirmed(静态)）。

**JSON-RPC `job.create` 被删除。**（confirmed(实测)，场景 `02-rpc-catalog`；confirmed(静态)，权限表 `kernel::rpc::METHODS` 没有这一项。）INTERNALS 10.1 描述的第二个创建入口不再存在，其中"同一操作系统用户的任何进程都能经 socket 创建 job"也随之失效。创建 job 只剩 ManageJob 工具，以及直接写一个合法的 `.md` 文件：扫描器每次都重新读目录，场景 41 和 42 的多数 job 就是这样放进去的（confirmed(实测)）。

**front matter 的解析器换了实现，结果相同。**（confirmed(实测)，场景 `49-frontmatter`。）内核用自己的 `kernel::daemon::frontmatter::parse_document` 代替 gray-matter。十八个文件覆盖 YAML 1.1 的八进制、六十进制和下划线整数、时间戳、锚点与合并键、重复键、制表符缩进、CRLF、`---json` 块和 `---js` 块，两个版本接受与拒绝的文件相同，解析出的值相同；差别只有两条错误消息，内核对不认识的语法错误只说 `"Invalid YAML frontmatter"`（`kernel::daemon::frontmatter::compat::parse`），不给行列号。`---js` 块照旧不执行，拒绝文字是 `"only YAML front matter is supported"`（`kernel::daemon::frontmatter::parse_document`）。

### 10.2 扫描与一次运行

扫描器仍是独立于心跳的 60 秒定时器，先写认领时间再启动，失败退避仍是 5 分钟；两个常量是内嵌默认值里的 `"intervalMs"`（`kernel::daemon::scheduler::DEFAULTS`，值是 60 秒）和 `"failureBackoffMs"`（`kernel::daemon::scheduler::DEFAULTS`，值是 5 分钟），没有环境变量可改（confirmed(静态)：`kernel::daemon::scheduler::Defaults` 只从这份内嵌文本取值）。

**扫描由三种触发进入同一个函数。**（confirmed(静态)。）daemon 启动、定时器到点和 ManageJob 创建成功都经 `kernel::daemon::scheduler::Trigger::request` 投递一个扫描命令，再由 `kernel::daemon::foreground::Sessions::scan` 执行。这个函数先调用 `kernel::daemon::wake_scan::scan` 处理到期的提醒，再逐个检查 job；对到期的 job 重新读一次状态文件，认领所依据的字段有变化就放弃，并记 `"Cannot claim due job, skipping this scan"`（`kernel::daemon::foreground::Sessions::scan`）。创建后立即扫描已实测：ManageJob 创建的 once job 不等 60 秒就开始运行，紧接着写进目录的九个 job 也由下一次 ManageJob 创建带起的扫描一并启动（场景 41）。

**到期提醒由同一次扫描投递，行为相同。**（confirmed(实测)，场景 41。）RemindDuoduo 设下的提醒仍是 `active/` 里的一对 `wake-` 文件；到期后的下一次扫描给设定它的会话投递一条来源事件类型为 `self-wake` 的 `route.deliver`，唤醒它一轮，然后把记录归档，两个版本的事件和提示词文字相同。投递被拒绝时也归档，投递本身出错时留到下一次扫描，两条分支与 v0.9.1 的 `fireDueWakeRecords (uRt)` 一致（confirmed(静态)，`kernel::daemon::wake_scan::scan`）。

**认领与派生的事件相同。**（confirmed(实测)，场景 41。）扫描器为每次认领写一条带 `tick` 的 `job.spawn`，来源名 `job-scanner`；立即拿到并发槽位的运行再由 `kernel::daemon::foreground::jobs::Actor::start` 写一条只有 `job_id` 的 `job.spawn`，先排队后启动的运行没有这第二条，所以数 `job.spawn` 不能直接得到运行次数。v0.9.1 在池满时同样直接返回、不写第二条（`createSessionManager (W0t)`）。job 的第一条用户消息仍是 `<job-tick>` 块加一句 "Execute your mission for this tick."，两个版本的文字相同。job 会话占用独立的并发池，上限读自 `"max_concurrent_job"`（`kernel::daemon::foreground::jobs::Jobs::new`）；池满时排队，由 `kernel::daemon::foreground::Registry::promote_jobs` 在有空位时重新读 job 定义再启动（confirmed(静态)；场景 41 让十个 job 同时到期，默认六个槽位，后排队的 job 都运行完毕，也都没有第二条 `job.spawn`）。

**一次性规则的重试没有变。**（confirmed(实测)，场景 `42-job-control`。）引擎还没有给出任何输出就被打断的 once job 不写状态，留在 `active/`，daemon 重启后的扫描再次启动它；引擎启动即退出的 once job 记为 failure 并保留，重启后仍在 5 分钟退避之内，没有再次启动。

### 10.3 结束状态与结果投递

INTERNALS 10.3 的结束状态表继续适用。场景 41 和 42 让一个 job 分别以成功、引擎开始后崩溃、引擎启动即退出、runtime 被拒绝、被打断（开始前和开始后）、运行中被归档、daemon 停止七种方式结束；除引擎标准错误文字（7.4）和未读通知（10.5）外，两个版本写出的状态文件、`job.complete` 与 `job.fail` 事件、`route.deliver` 负载以及归档位置在归一化后相同（confirmed(实测)）。

实测到的几个具体结果如下。成功的 once job 归档，回执只进 owner 的邮箱，不产生一轮；owner 下一轮的用户消息里带着这条回执，每条回执只出现一次。引擎开始后崩溃的 once job 记 failure、归档并唤醒 owner。runtime 写成 `void` 或不认识的名字时，job 记 failure、`run_count` 为 0、留在 `active/`，没有启动任何引擎进程。owner 指向不存在的会话且没有主会话时，结果仍投给那个会话键。job 自己成功调用过 Notify 时不再投递 `job.complete`。引擎返回一条 `is_error` 为真的 result 消息时，两个版本都按成功结算，回执没有正文。

代码分工是：`kernel::daemon::job_finish::finish` 判定状态并决定归档，`kernel::daemon::job_finish::state::finalize` 写状态文件，写之前由 `kernel::job::plan_write` 核对认领时间是否仍是这次运行的认领时间；`kernel::daemon::job_finish::receipt::Delivery::emit` 写事件并选择收件人，顺序仍是 owner、主会话（负载带 `",\"stand_in_for_owner\":{}"`（`kernel::daemon::job_finish::receipt::Delivery::emit`））、再回到 owner（confirmed(静态)）。场景 41 实测了没有 owner 的 job：有主会话时，失败通知投给主会话，负载带 `stand_in_for_owner`，主会话收到的文字与 v0.9.1 相同；没有主会话时只写 `job.fail` 事件，不投递给任何会话。后一种情形下 v0.9.1 另写一条 "job outcome undeliverable" 警告，内核在 info 级别的日志里什么都不写（confirmed(实测)），所以排查"结果去了哪里"只能查事件日志。回执截断仍是摘要 200、正文 2000，单位是 UTF-16 码元，来自 `"summaryUnits"`（`kernel::daemon::job_finish::receipt::LIMITS`）与 `"textUnits"`（`kernel::daemon::job_finish::receipt::LIMITS`）两项。

有一处可见的措辞差别，原因见 7.4：Claude 进程异常退出时，v0.9.1 的错误文字带进程的 stderr（"exited with code 3. stderr: …"），内核只写退出码（confirmed(实测)，场景 41）。排查这类失败时，`last_error` 比以前少了原因。

daemon 正常停止会切断正在进行的运行。两个版本的结果相同：已经开始的 once job 归档并把 `job.fail` 投给 owner，`@every` job 留在 `active/`、记 failure 与 "cancelled"、不通知 owner，重启后也不立即重跑，要等下一次到期（confirmed(实测)，场景 42）。

### 10.4 通知进入正在运行的 job

v0.9.1 里，发给正在运行的 job 的通知要等当前引擎调用结束，再由第二次引擎调用处理；内核把它送进当前这一轮（confirmed(实测)，场景 42）。同样的步骤下，v0.9.1 启动了两个引擎进程、两轮用户消息，通知在第二轮；内核只启动一个进程、一轮，通知经 `PostToolBatch` hook 的应答以 `additionalContext` 送达，模型在当前工具批次结束后读到它。

实现是：job 的 Claude 进程启动时，`kernel::daemon::foreground::jobs::steer::configuration` 登记 `"PostToolBatch"`（`kernel::daemon::foreground::jobs::steer::configuration`）hook；hook 触发时 `kernel::daemon::foreground::jobs::Actor::offer` 从邮箱里取出未读通知，拼成 `<session-notify>` 块。能插入的只有通知：`kernel::daemon::foreground::jobs::steer::notify` 要求事件类型是 `route.deliver`，且来源事件类型是 `notify` 或 `external.notify`。Codex、ACP 与 pi 引擎走各自的插话接口，上面的 `offer` 函数对它们调用 `kernel::daemon::foreground::adapter::steer`（confirmed(静态)；只在 Claude 替身上实测）。本轮没有工具调用时，hook 不触发，内核的行为与 v0.9.1 相同（confirmed(实测)，场景 42）：通知留在邮箱，当前引擎调用结束后，同一次运行再启动一次引擎处理它；两次引擎调用只结算一次，`run_count` 加一，`job.complete` 只有一条。

空闲的 keepalive job 仍由通知唤醒：内核启动一个带 `--resume` 的新进程，`run_count` 加一，不经过扫描器，行为与 v0.9.1 相同（confirmed(实测)，场景 42）。

### 10.5 打断、归档与改期

**带着未读通知被打断的 once job 不再重跑。**（confirmed(实测)，场景 42。）先给一个正在运行的 once job 发通知，再 `job.interrupt`：v0.9.1 因为邮箱里还有未读条目而立即重新驱动它，引擎被启动第二次，job 继续留在 `active/`；内核按 INTERNALS 10.3 的 CANCELLED_POST_ACK 结算，归档并通知 owner，引擎只启动过一次。没有读到的通知由 `kernel::daemon::foreground::jobs::Actor::return_notify` 退回发送者，内容是 `"was interrupted and archived before it processed your message. It will not run again."`（`kernel::daemon::foreground::jobs::Actor::return_notify`）加原文；它以一条新的 `notify` 投递到 `source_session_key`，所以只有从会话里发出的通知能退回；从会话外发出的（来源事件类型 `external.notify`）没有可退回的会话，job 照样归档，之后没有任何携带这段文字的新投递（confirmed(实测)，场景 42）。上游 CHANGELOG 把这一项写成 "An interrupted one-shot job stays stopped"。

**打断一个运行过、此刻空闲的 job，返回值变了。**（confirmed(实测)，场景 42。）`job.interrupt` 的 `outcome` 在 v0.9.1 是 `idle`，在内核是 `not_found`，两者的 `interrupted` 都是 false；job 根本不存在时仍是错误 -32011。`kernel::daemon::foreground::Sessions::interrupt_job` 里 `"idle"`（`kernel::daemon::foreground::Sessions::interrupt_job`）仍然存在，只在内存里还有该 job 的 actor 而没有可中止的运行时返回（confirmed(静态)）。v0.9.1 daemon 重启之后再打断同一个 job 仍返回 `idle`（场景 42），因为它的内存会话表里仍有这个 actor；内核对表里没有或已经结束的 actor 都返回 `not_found`（confirmed(静态)）。所以在 v0.10.0 上，`not_found` 只说明没有正在进行的运行，不说明 job 不存在。

归档仍只移动文件，进行中的运行跑到结束并照常写 `job.complete`，状态文件冻结在归档时的内容；改期仍写 `run_at`，拒绝不带时区的时间和已归档的 job（confirmed(实测)，场景 42，两版相同）。

## 11 心跳与后台分区

分区的选择、冷却、退避和提示词与 v0.9.1 相同；改变的是一次心跳里各步的先后。

### 11.1 心跳的执行顺序

心跳周期、环境变量和默认值没有变，但一次心跳里各步的先后变了。v0.9.1 先广播 `cadence.tick`，分区调度和维护各自并行，维护里先做记忆检查、最后写心跳事件；内核把它们排成一条先后关系（confirmed(静态与实测)，`kernel::daemon::foreground::Sessions::beat`，场景 `43-cadence`、`45-memory-check`）：

1. `kernel::daemon::cadence::Status::bookkeeping` 清理已归档会话的残留（`kernel::daemon::cadence_sweep::sweep`），再把 `system.cadence_tick` 写进事件日志并更新 `last_tick`；
2. 在名为 `"memory-check"`（`kernel::daemon::foreground::Sessions::beat`）的线程上运行记忆检查 `kernel::daemon::cadence_memory::tick`；
3. 记忆检查结束后，经 `kernel::daemon::foreground::Sessions::start_round` 选分区。上一次的记忆检查还没结束时，这次心跳跳过前两步，直接选分区；上一轮分区还没跑完时，前两步照做，不选分区。这两条与 v0.9.1 一致（confirmed(静态)：v0.9.1 的心跳定时器与 `createMetaSession (oRt)` 各用一个标志避免重入）。

实测依据是各步看到的东西，而不是文件时间：同一份事件日志，第一次心跳里 v0.9.1 的记忆检查看到一个日志文件，内核看到两个，多出来的是心跳事件刚写出的当天文件。内核中第一个分区收到的提示词已经带着这次心跳投递的任务单；v0.9.1 在这次测量里也带着，但那是并行运行的结果，代码不保证。

这个先后关系改变了活动指纹在一种情形下的结果（confirmed(实测)，场景 43）。指纹只看文件名最大的那个事件日志里最近的一条外部事件（`kernel::daemon::cadence_context::last_external`，与 v0.9.1 相同）。当天还没有日志文件、而前一天有外部事件时，v0.9.1 第一次心跳按前一天的事件算指纹，随后自己写的心跳事件开出当天的文件，第二次心跳找不到外部事件，指纹变化，于是在没有任何外部活动时又运行了两个分区；内核先写事件再算指纹，第二次心跳不运行分区。

其余部分未变。指纹仍由 fragments、entities、topics 三个目录的最新修改时间和这条外部事件组成，只改记忆板不会让分区运行（confirmed(实测)，场景 43）。`ALADUO_CADENCE_INTERVAL_MS` 小于 1000 时按默认的 37 分钟运行，而 `system.status` 仍报告写入的原值，这个 v0.9.1 已有的不一致保留了下来（confirmed(实测)，场景 40：变量设为 500，日志为 interval=2220000ms，状态报告 500）。下限 1000 来自 `"minimumIntervalMs"`（`kernel::daemon::cadence_input::CONTRACT`）。每次心跳还会重投积压的出站记录，由 `kernel::daemon::cadence_delivery::flush` 完成（6.5）。

### 11.2 分区的选择、冷却与退避

v0.10.1 起，分区连续失败时主会话会收到一条通知，见 16.5。

分区选择的结果与 v0.9.1 相同（confirmed(实测)，场景 `44-partitions`）。场景放了十一个分区：两种冷却、没有 `cooldown_ticks`、三个停用、front matter 损坏、超时、引擎崩溃、runtime 为 `void`、输出为空；轮转表里还预先放了一个已经不存在的名字。连续十二次心跳，每次运行哪几个分区、`playlist.md` 的内容、四个失败分区的状态文件在两个版本上逐次相同。

具体规则与 INTERNALS 11.2、11.3 一致：没有 `cooldown_ticks` 的分区从不运行；已删除的名字被勾掉后接着选下一个；同一次心跳最多两个分区；渠道与 job 的活跃会话合计超过一个时只运行一个，场景里用两个不结束的 job 验证了这一点。两个上限是 `"maxPartitionsPerIdleTick"`（`kernel::daemon::cadence_input::CONTRACT`，2）和 `"idleActiveSessions"`（`kernel::daemon::cadence_input::CONTRACT`，1），比较在 `kernel::daemon::foreground::Registry::select_partition`：已运行两个就停，已运行一个且活跃数大于 1 也停。退避规则写在 `kernel::daemon::cadence_state::POLICY`：超时宽限 2 次、上限 2 小时，报错宽限 1 次、乘数 2、上限 4 小时；第三次连续超时实测推迟 3 个周期，第三次连续报错推迟 6 个周期，`invalid_output` 只累计次数不推迟。

选择由 `kernel::daemon::cadence_selection::Sweep::next` 完成，一个分区结束后 `kernel::daemon::foreground::Sessions::partition_event` 依次写用量、写事件、勾掉轮转表（`kernel::daemon::cadence_selection::Sweep::advance`）、写状态文件，再选下一个，所以两个分区先后运行而不是同时运行（confirmed(静态)）。

### 11.3 一次分区运行

分区会话的输入与权限没有实质变化（confirmed(实测)，场景 43、44，Claude 引擎）。提示词仍由正文、`### Partition`、运行上下文和收件箱四段组成，文字与 v0.9.1 相同。Claude 分区的启动参数是同一组：六个内置工具 `Bash,Read,Write,Edit,Grep,Glob`、`--no-session-persistence`、记忆目录作为 `--add-dir`，`bypassPermissions`。自操作工具只有 Notify 和 ViewSessions，调用 ManageJob 得到 "Tool ManageJob not found"；对应的检查在 `kernel::daemon::foreground::Registry::partition_tool`。差别有两处：内核不再给分区登记 Skip 的 `PreToolUse` hook；空输出的 `agent.error` 多一个值为空字符串的 `output_preview` 字段。

分区的引擎进程由内核直接启动，不经过 SDK：`kernel::daemon::foreground::partitions::Run::receive` 按引擎准备输入，`kernel::daemon::foreground::partitions::driver::Driver::launch` 启动进程并计时。pi 分区没有配置模型时拒绝运行，文字是 `"pi partition has no model: set"`（`kernel::daemon::cadence_input::CONTRACT`）；五个引擎的分区都运行过一次，取得的工具与 v0.9.1 相同，grok 分区里的 `spawn_subagent` 被拒绝（confirmed(实测)，场景 `32-tools`）；Codex、Grok、agy 与 pi 分区的其余行为只做了静态阅读。

出厂的四个分区提示词、总纲、身份提示和配置模板与 v0.9.1 包内的文件逐字节相同，两个包的 `bootstrap/` 只有 `dashboard.html` 不同（confirmed(静态)，比对两个包）。所以 INTERNALS 11.4 中"提示词里的边界"和 12.4 的分工原样适用。

### 11.4 首次启动写出的文件

首次启动和再次启动写出的文件与 v0.9.1 完全相同（confirmed(实测)，场景 `48-first-files`，两版输出零差异）。场景比较了 kernel 目录的文件清单、`.gitignore`、`memory: genesis` 提交的内容和作者、目录权限，以及第二次启动时的行为：改过的分区提示词保留，缺失的配置和轮转表补回，`DUODUO.md` 被刷新，`.gitignore` 只追加缺失的行，分区的 `.claude/agents/*.md` 编译成 `.codex/agents/*.toml`，源文件不在的 `.toml` 被删除。INTERNALS 11.5 继续适用。

`kernel::daemon::boot::initialize` 依次调用 `kernel::daemon::boot_seed::initialize`、`kernel::daemon::boot_memory_git::initialize` 和 `kernel::daemon::boot_codex_agents::regenerate`。内核调用 git 时另外屏蔽用户级和系统级配置（`"GIT_CONFIG_NOSYSTEM"`（`kernel::daemon::boot_memory_git::git`）），并固定作者为 aladuo（confirmed(静态)）。

## 12 记忆系统

记忆检查投递的任务单与 v0.9.1 相同；daemon 不再执行遗忘 GC。对记忆内容的改写仍全部由分区里的模型完成（INTERNALS 12.4）。

### 12.1 记忆检查

v0.10.1 把十二类任务单减为九类，见 16.6。

同一份记忆目录和事件日志，两个版本投递的任务单文件名和正文逐字相同（confirmed(实测)，场景 `45-memory-check`）。场景的目录触发了全部十二类信号：revise、merge、entity-converge、node-converge、scan-gap、fold-gap、claude-compress、claude-lint、claude-flatten、activation-report、orphan-newborn、orphan-islands；还比较了 `.memory-signals.json` 快照、已交出区间的清单和 `memory_activation_loss` 指标。唯一不同的一行是 activation-report 里的日志文件数，原因是 11.1 的执行顺序。INTERNALS 12.1、12.2 的规则因此继续适用。

同一场景还确认了四点：检查前后 memory 目录的内容和修改时间都没有变；已有的同名任务单不被覆盖；触发条件消失后，运行时自己投递的任务单被撤回；分区自己放进收件箱的文件不受影响。`ALADUO_EXP_MEMORY_CHECK` 仍只决定没有契约的分区能否收到任务单：把 pattern-tracker 的契约去掉后，开关关闭时它收不到任务单，打开后收到（confirmed(实测)，场景 `46-forget`）。

各步在内核里的位置如下，供查找：

| 内容 | 函数 |
|---|---|
| 总流程、孤儿分类、收件箱清理 | `kernel::daemon::cadence_memory::tick` |
| 链接扫描与可达性 | `kernel::daemon::cadence_memory::graph::links`、`kernel::daemon::cadence_memory::graph::Graph::orphans` |
| revise、merge、entity-converge、node-converge | `kernel::daemon::cadence_memory::lint::deliver` |
| scan-gap 与已交区间 | `kernel::daemon::cadence_memory::gap::run` |
| fold-gap | `kernel::daemon::cadence_memory::board::fold` |
| 记忆板的行数、断链、标题 | `kernel::daemon::cadence_memory::board::broadcast` |
| activation-report 与指标 | `kernel::daemon::cadence_memory::activation::measure` |
| 契约过滤与写任务单 | `kernel::daemon::cadence_memory::Inbox::read`、`kernel::daemon::cadence_memory::Inbox::post` |

### 12.2 遗忘 GC 不再由 daemon 执行

v0.10.0 的 daemon 不再执行孤儿遗忘，即使 `ALADUO_EXP_MEMORY_CHECK` 和 `ALADUO_EXP_MEMORY_FORGET` 都打开（confirmed(实测)，场景 `46-forget`）。同一个目录里有六个 git 已跟踪、超过 48 小时、入度为零的孤儿：两个开关都打开后，v0.9.1 在下一次心跳删掉这六个，内核经过三次心跳一个也没有删。`system.status` 的 `memory_check.forget_enabled` 在两个版本上都是 true，所以状态报告不能作为遗忘在运行的依据。

静态证据与此一致（confirmed(静态)）：整个可执行文件里没有 `ls-files` 这段文字，而 v0.9.1 的遗忘靠 `git ls-files` 判断文件是否已跟踪；索引里读 `"ALADUO_EXP_MEMORY_FORGET"`（`<kernel::daemon::status::Observations as StatusOwner>::memory_check`）的只有生成状态报告的函数，记忆检查 `kernel::daemon::cadence_memory::tick` 只读 check 开关；它唯一的文件删除针对收件箱里的旧任务单。内核里启动子进程的函数中，只有 `kernel::daemon::boot_memory_git::git` 执行 git，它在启动时初始化仓库。

手动入口仍然有效：`duoduo memory reclaim --tag=<id>` 由 JavaScript 的 CLI 执行，在 v0.10.0 上仍会删除（confirmed(实测)，场景 46）。它与 daemon 的旧规则相同，只删除产出分区能收到提醒的节点：场景里 pattern-tracker 没有契约，不带 `ALADUO_EXP_MEMORY_CHECK` 运行时删掉四个，报告两个 lesson、groove 节点为 "spared (producing partition not warnable)"；带上这个变量再运行一次，删掉剩下的两个。六个文件因此全部删除，未跟踪的那个保留。上游 v0.10.0 的 CHANGELOG 没有提到这项变化，`skills/duoduo-runtime-admin` 的 `runtime-settings.md` 和 `memory-cli.md` 仍写着这个开关会让自动检查删除文件，按上面的实测，这些说明对 v0.10.0 不成立。这是有意删除还是遗漏，无从判断。

因此在 v0.10.0 上，要清理孤儿节点就手动运行这条命令，先加 `--dry-run` 预览（预览清单里会包括 git 未跟踪、实际会保留的节点，据 `skills/duoduo-runtime-admin` 的说明）；希望两类产出分区的节点都被处理时，给这条命令设置 `ALADUO_EXP_MEMORY_CHECK=1`。它与 v0.9.1 的遗忘一样只从磁盘删除，由 `memory-committer` 分区提交，文件可从 git 历史取回。

## 13 指令指纹与改动生效

哪些改动会重启引擎进程、哪些只提示一次，规则与 v0.9.1 相同。

场景 `27-instruction-changes` 的每一步结果都相同（confirmed(实测)）。判断在 `kernel::daemon::instructions_guard::plan`，状态字段沿用原名；机制见 INTERNALS 13。

| 改动 | 活着的 Claude 进程 | 下一条用户消息 |
|---|---|---|
| 只改记忆板 | 保留，系统提示仍是旧版 | 带一次记忆板更新提示 |
| 改种类提示 | 结束，用原会话 id 续接 | 新提示连同当前记忆板一起生效 |
| 记忆板改过，随后某个 turn 发生压缩 | 这个 turn 之后重启并续接 | 新记忆板生效 |
| 只改 `prompt_mode` | 保留 | 新的包装方式要等下次启动 |
| 改内置工具列表 | 结束，续接 | 新列表生效 |
| `/effort`、`/model` | 保留，用控制请求直接改 | 生效 |

最后一行的控制请求是 `apply_flag_settings` 与 `set_model`，两个版本发出的内容相同（`"set_model"`（`kernel::daemon::actor_commands::plan`））。

从 v0.9.1 升级之后，记忆板里有独立 HTML 注释块的部署会多收到一次记忆板更新提示，原因见 2.1。

## 14 操作员终端 duoduo console

`duoduo console` 是内核可执行文件里的一个终端程序，用来在本机查看和操作所有会话；v0.9.1 没有对应物，不带子命令的 `duoduo` 仍是 JavaScript 的聊天界面（后半句来自 CHANGELOG 与 CLI 的用法文字，未在场景里核对）。

**启动。** CLI 把 `duoduo console …` 和 `duoduo channel cli send …` 原样交给内核可执行文件，在支持 `process.execve` 的 Node 上直接替换自身，否则作为子进程运行并转发信号（confirmed(静态)，`cli:runKernelTerminalCommand (CA)`、`cli:isCliChannelSendCommand (Kq)`）。内核的 `kernel::main` 按第一个参数分派到 `console::run` 或 `console::cli_send::run`。它连接 daemon 的 unix socket 上的 `"ws://localhost/ws"`（`console::connection::Connection::open`），socket 路径由 `console::connection::socket_path` 从 `ALADUO_DAEMON_SOCKET`、`ALADUO_RUNTIME_DIR`、`ALADUO_HOME` 或 HOME 得出，所以只能管理本机的 daemon。会话键由 `"stdio:{}:{}"`（`console::line::session_key`）生成，两项是会话名和当前目录的哈希，会话名用 `-n <名字>` 指定，默认为 default；所以同一个名字在不同目录下是不同的会话。

**没有屏幕时。** 标准输入或输出不是终端、或 `ALADUO_CLI_PLAIN` 设为非空值时，改用 `console::line::run`：一行输入一轮，输入结束后退出（confirmed(静态)；管道方式 confirmed(实测)，场景 `47-console`：输入一行，得到该轮的回复，退出码 0）。

**能做什么。** 它只调用控制面的 RPC 方法，共二十一个，没有专用接口；其中 `session.interrupt` 与 `session.prompt` 是 v0.10.0 新增的（confirmed(静态)；新增一点另有场景 `02-rpc-catalog`）：

| 用途 | 方法 |
|---|---|
| 对话 | `channel.pull`、`channel.ack`、`channel.ingress`、`channel.command`、`channel.file.upload` |
| 会话 | `session.list`、`session.notify`、`session.interrupt`、`session.compact`、`session.archive`、`session.model`、`session.effort`、`session.prompt`、`session.set_alias` |
| 查看 | `system.status`、`system.runtime.info`、`spine.cat`、`usage.get`、`memory.read` |
| job | `job.list`、`job.interrupt` |

发送集中在 `console::interactive::event_loop::send_call` 和 `console::connection::Connection::call`。对 job 它只能查看和打断，不能创建、归档或改期。切到别的会话后，输入的文字以 `session.notify` 送出，不冒充该渠道的用户：事件是来源标为 console 的 `route.deliver`，没有 `channel.message`（confirmed(实测)，场景 47）。`/clear`、`/status`、`/debug`、`/loop` 此时被拒绝，`/cancel` 仍可用（confirmed(实测)，场景 47），提示 `"is not available for another session yet"`（`console::interactive::Conversation::submit_line_with`）。归档时先问 y/n，再要求键入一个词：`console::interactive::settings::ArchiveConfirm::asks_for_the_word` 决定要的是 `archive` 还是会话名字；键错时什么都不归档，提示 `"does not match; nothing was archived"`（`console::interactive::Conversation::handle_term`）（confirmed(实测)，场景 47：键为 `scen:room`、名为 room 的会话要求键入 archive）。主会话拒绝归档，提示改用 `/clear`（confirmed(静态)，`console::interactive::Conversation::ask_archive`）。场景 47 在 tmux 里依次打开了命令列表、`/jobs`、`/sessions` 和 `/inbox`，界面与上述一致（confirmed(实测)）。

**会话写给操作员的消息。** 会话用 `duoduo channel cli send --text … [--option …]` 写消息，不经过 daemon：`console::inbox::send` 先把 JSON 写进 `var/console-inbox/tmp/`、落盘，再改名移入 `new/`，然后连接 `run/console-*.sock` 通知正在运行的 console（confirmed(静态)；目录与文件内容 confirmed(实测)）。没有 `ALADUO_CALLER_SESSION` 时拒绝，退出码 1，因为答案必须能回到一个会话。带 `--option` 的消息是一个问题；操作员选定后，文件移入 `answered/`，选择以 `session.notify` 回到提问的会话，内容是 `"The operator answered your question in the console:"`（`console::interactive::inbox_view::answer_message`）加问题与选项，来源标为 console，幂等键是消息 id（confirmed(实测)，场景 47）。

**已读状态就是文件所在的目录。** `new/` 是未读，`seen/` 是已读，`answered/` 是已回答，没有另外的索引；`console::inbox::mark_seen` 只做一次改名。打开一条消息，或在该会话自己的界面上显示过它，都算已读（confirmed(实测)，场景 47）。所以同一台机器上开两个 console 时，已读状态是共用的（由目录结构推出，未实测）。

**图片。** 只有同时满足三个条件才画图：终端报告的名字以 `rex `、`kitty(` 或 `ghostty ` 开头，它对 kitty graphics 探询回答 OK，并且报告了字符格的像素大小；判断都在 `console::terminal::query`（confirmed(静态)）。启动时它一次发出背景色、光标位置、终端名、图形能力、字符格大小和设备属性六个查询。场景 47 用五个假终端核对：名字是 kitty 且支持图形时，发出 `"a=T,U=1,f=100,i={},c={},r={},"`（`console::render::picture::PictureJob::run`）开头的 PNG 数据；名字不符、不支持图形或没有报告字符格大小时都不发送图片数据，只显示一行 "[图片] pic.png"。console 自己的会话有屏幕时只声明接受 `text/*`，管道方式下不接受任何附件，会话向它发送图片都会被拒绝（confirmed(实测)，场景 47）；能看到的图片来自被观看的其他会话。

## 15 未证实与待实测

以下各项没有证据或只有一半证据。每组按需要什么才能证实来分。

### 15.1 需要真实引擎

- 五个真实 CLI 对 duoduo 的参数和请求如何反应。本文只证明 duoduo 发出了什么、怎样处理替身的应答。
- 真实 Claude Code 在什么时刻触发 PostToolBatch、是否在被拒绝的 Skip 之后触发（决定 Skip 被拒绝一次还是多次）、模型读到附加上下文后怎样回答，以及加入 turn 的消息在 `/cancel` 之后是否留在续接的会话里。
- Claude Code 启动即退出还有哪些真实原因，除 root 一例外没有逐一试验；"启动阶段"的确切界线（应答 `initialize` 之后、接纳用户消息之前退出会怎样）没有测；它在等待 daemon 答复时崩溃的频率也不知道。
- `ALADUO_PERMISSION_MODE` 不为 `bypassPermissions` 时，Claude Code 是否真的拒绝 duoduo 自己的工具。
- 上游所说的几项效果：claude 不再发送额外的计 token 请求，codex 恢复长会话占用更少内存，2.1.354 的默认模型与推理力度。
- 真实 pi 的 `--mode rpc` 与扩展配合的完整过程，包括用户扩展注册的模型提供方、技能加载和项目信任。
- 分享的真实隧道、`dashboard.openduo.app` 页面与链接里密钥的作用不在本机代码内，没有测试。

### 15.2 需要补场景

- 消息加入 turn 之后引擎崩溃的处理，在 codex、grok、agy、pi 上没有实测。
- 通知进入运行中的 job，以及分区运行的大部分细节，只在 Claude 替身上实测；agy 子代理调用 Skip 只有静态证据。
- job 的模型与会话模型、推理力度并存时的先后次序；图片输入在各引擎上的编码；claude 的 `transcript_mirror` 等控制消息。
- job 完成回执作为瞬时块的写法只比较了文字；job 的 Claude 会话在后台任务结束前怎样保持输入通道（INTERNALS 7.6）没有核对，只确认了内嵌配置里有同样的 10 分钟时限（`"\"holdInputIdleMs\": 600000"`（`kernel::daemon::job_timing::TIMEOUTS`），confirmed(静态)）。
- 成功结果由主会话代收、owner 已归档而改投主会话、owner 被未读检查拒绝，这三种情形没有实测，实测的只有没有 owner 的失败通知。
- daemon 重启时，`kernel::daemon::foreground::Sessions::recover` 在重新驱动一个邮箱里还有条目的 job 之前先调用 `kernel::daemon::foreground::jobs::already_reported`：状态为 failure、收件箱为空、每条待处理条目对应的事件都已有出站记录时，不再驱动它（confirmed(静态)）。这用来避免对已经报告过的失败重复运行，是由条件推出的用途（未证实推测）；没有场景，也没有核对 v0.9.1 有没有同样的检查。
- 出站重试的五次上限、重投顺序、推送失败后标为 `failed` 的过程，以及对 job、分区会话记录的处理，没有触发，结论来自静态阅读。
- 会话目录本身是符号链接时的归档、会话目录读不出时的拒绝、应用线程卡住时的 `/readyz`，没有实测。
- `session.interrupt` 对 job 会话与后台分区返回 `forbidden_kind`，依据协议包类型与 `"forbidden_kind"`（`kernel::session::commands::admit`），没有对存在的 job 会话实测。
- console 的编辑器、Markdown 与代码高亮渲染、历史翻页、Feishu 双向显示、断线重连没有实测；其中断线后保留输入、Feishu 两侧消息来自上游说明。
- 主机断电时的数据丢失范围没有实测；按 id 查找在大索引上的耗时没有测量，上游所说"积压数万条回复时不再停顿"也没有复现。

### 15.3 需要别的平台或启动方式

- macOS 上由 launchd 启动内核、Node 不支持 `process.execve` 时的子进程形式，以及 musl 与 arm64 的内核，都没有运行过。CLI 在 Linux x64 上直接派生内核只做过一次性运行（ARCHITECTURE §5.2），没有写成场景；`duoduo upgrade` 没有实际执行过。

### 15.4 用途或原因不明

- `kernel::daemon::archive::Marker::snapshot` 在请求到达时取一份会话列表，`kernel::session::target::lookup_at_admission` 用它解析目标；推测是为了让排队期间改名不影响已到达的请求，未证实推测。
- 遗忘 GC 在 v0.10.0 停止执行，是有意删除还是遗漏，上游没有说明；随 v0.10.1 更新的技能文档写明这个开关自 0.10 起没有作用。
- 内核里除 `kernel::daemon::boot_environment::changes` 之外没有别的函数使用 `ALADUO_DAEMON_TOKEN`，是否定性证据。

## 16 v0.10.1：实测到的变化

**v0.10.1 的内核改变了消息与通知进入 turn 的规则、Skip 的效力、job 的启动方式和记忆任务单的种类，修好了 v0.10.0 的一项回归，留下两项。** 本节的结论来自让 v0.10.1 与 v0.10.0 的内核走同样的步骤再逐行比较，或者来自上游 CHANGELOG；两种来源逐条写明。

**为什么没有静态证据。** v0.10.0 的二进制带有符号表，函数名都能直接读出；v0.10.1 在检查过的四个平台包（linux-x64-gnu、linux-x64-musl、linux-arm64-gnu、darwin-arm64）里都剥离了符号，`nm` 列不出一个函数，`index.mjs` 与 `diff.mjs` 因此拒绝处理它。由此有三条限制：本节不引用内核函数；没有触发的分支、内部结构和未列出的改动都不知道；第 1 至 15 节的静态结论在 v0.10.1 上是否成立没有核对。场景仍可以运行，因为它们只用 daemon 的对外接口：47 个原有场景在 v0.10.1 上有 39 个通过，1 个因需要 v0.9.1 的安装而没有执行，7 个失败，失败的原因在 16.7 逐个说明。

### 16.1 通知也加入正在运行的 turn

v0.10.0 只让通知随人的消息一起插入；v0.10.1 上，单独到达的通知也在主代理的下一批工具调用结束时插入，不论当前 turn 由人还是由另一条通知启动。插入的文字前有一段说明：这不是用户直接发来的消息，不取代手头的工作，渠道里有人在等它时才写进回复。turn 结束时还没有送出的通知合并成一个 turn 处理：v0.10.0 上七条等待的通知各开一个 turn，v0.10.1 上只开一个，不受每批 5 条的限制（confirmed(实测)，Claude 替身，场景 `50-notices-join`）。

| 到达的内容 | v0.10.0 | v0.10.1 |
|---|---|---|
| 只有通知，turn 由人的消息启动 | 等当前 turn 结束，另开一个 turn | 插入当前 turn |
| 只有通知，turn 由另一条通知启动 | 等当前 turn 结束，另开一个 turn | 插入当前 turn |
| 通知排在最后一条人的消息之后 | 不随消息插入，另开一个 turn | 随消息一起插入 |
| 当前 turn 结束时还有多条通知等待 | 每条各开一个 turn | 合并成一个 turn |
| 引擎接纳当前 turn 之前到达的人的消息 | 不插入，另开一个 turn | 插入当前 turn（一次性运行） |

7.2 表中的下列情形在 Claude 替身上重跑，结果与 v0.10.0 相同：带图片或文件的消息、七条消息一起插入、单独的斜杠消息、之后没有工具调用的 turn（confirmed(实测)，从场景 `21-join-turn` 去掉规则已变的部分后的一次性运行）。通知在 Codex、Grok、agy、pi 上是否同样插入没有实测；CHANGELOG 没有区分引擎。

### 16.2 Skip 总是生效

v0.10.1 取消了 4.2 讲的拒绝，第一次 Skip 就结束这个 turn 的文字输出（confirmed(实测)，场景 `30-skip-unread` 的两版对照与 `50-notices-join`）。可能还没有读到的消息怎样处理，取决于引擎：

- **Claude**：消息没有丢，它启动下一个 turn，得到自己的回答。
- **Codex、Grok、agy、pi**：消息已经加入当前 turn，不会再开 turn。Skip 的返回文字提醒模型一次，说明可能有没读到的消息，要回答就用渠道的 `send` 命令，否则结束。模型不照做时，这条消息没有任何回复；场景里的替身正是这样，出站记录为空。

**排队的文件照常送出。** 同一个 turn 里先用 QueueOutboundAttachment 排了文件再调用 Skip，v0.10.0 连文件一起丢掉，v0.10.1 送出一条没有文字、带附件的记录，五个引擎相同（confirmed(实测)，场景 `51-fork-job`）。工具说明也写明 Skip 不能收回已排队的文件。

### 16.3 三项回归的现状

| v0.10.0 的回归 | v0.10.1 | 依据 |
|---|---|---|
| agy 渠道配置 `prompt_mode: override` 时没有回复 | 已修复：用户收到 `drain-error` 和拒绝说明，事件日志有 `agent.error` | 场景 `33-engine-refusal`、`36-silent-failure` |
| Claude Code 一启动就退出时没有回复，也没有记录 | 仍在。以 root 运行随包的 Claude Code 也仍是没有回复 | 场景 `36-claude-start-failure` |
| 遗忘 GC 不执行，`system.status` 却报告 `forget_enabled: true` | 仍在。上游的 `duoduo-runtime-admin` 技能现在写明 `ALADUO_EXP_MEMORY_FORGET` 自 0.10 起没有作用，所以这是上游知道的现状 | 场景 `46-forget`、`runtime-settings.md` |

Claude Code 在等待 daemon 答复时退出，两个版本都不保证回复。五轮各十二个会话，v0.10.0 共答复 28 个（每轮 3 至 7 个），v0.10.1 共答复 12 个（每轮 0 至 4 个；一次性测量，每次重跑数字不同）。v0.10.1 看起来答复得更少，但每轮的范围有重叠，结果又取决于时序，不能断定是一项新的退化（confirmed(实测) 只到这组数字，原因未证实推测）。

Claude 进程异常退出的错误文字恢复了标准错误的内容，写成 `Claude Code process exited with code 7. stderr: …`，回复、`agent.error`、`job.fail` 与分区的记录都带上它；有标准错误时，回复不再附带"安装可能损坏"的通用提示。报告失败后邮箱项立即结清，v0.10.0 要等下一次切批；崩溃的 turn 另发一条原因为 `interrupted` 的 `session.stream_end`，v0.10.0 不发（confirmed(实测)，场景 `23-engine-failure`、`41-job-lifecycle`、`44-partitions`）。CHANGELOG 说上传目录 `inbox` 是符号链接时图片读不出、并在 Grok 与 agy 上挡住后续消息的问题也已修复，没有实测。

### 16.4 带着当前对话启动的 job

ManageJob 新增参数 `fork`。为 true 时，job 从创建它的会话的一份对话副本开始，所以 `instruction` 只写它自己的部分（confirmed(实测)，场景 `51-fork-job`）。

| 引擎 | duoduo 怎样复制对话 |
|---|---|
| Claude | 启动参数 `--resume <会话 id> --fork-session` |
| Codex | 请求 `thread/fork`，带 `ephemeral: true` 与 `excludeTurns: true` |
| Grok | 请求 `_x.ai/session/fork` |
| agy | 请求 `session/fork` |
| pi | 扩展按 `fork_from` 找到创建者的会话文件并从它复制，找不到就报错（读过 `pi-extension.js`；场景只确认 job 完成） |

创建时的检查有三条。`cron` 只能是 `once` 或 `keepalive`，其他规则被拒绝。`once` 的 fork 用创建者的模型与推理力度，写了别的模型就被拒绝，理由是要从创建者的缓存读对话。会话没有配置模型时，省略 `model` 的 fork 仍以"model is required on create"被拒绝（一次性运行，替身；真实引擎报告的模型是否算数没有核对）。工作目录默认是创建者的目录，不是私有目录。创建回执写明 job 在当前 turn 结束后才开始，在 turn 里等不到结果；`keepalive` 的 fork 没有实测。真实引擎的缓存命中与费用来自工具说明和 `var/jobs/DUODUO.md`，没有实测。

### 16.5 分区连续失败时通知主会话

一个分区连续失败两次之后，主会话收到一条来源标签为 `subconscious:<分区名>` 的通知，写明最近一次的错误、引擎与模型、去哪里改；之后继续失败不再通知，直到有一次成功后又连续失败。v0.10.0 不通知任何人（confirmed(实测)，场景 `52-partition-alarm`：连续失败五次，只有第二次之后来了一条）。成功之后会再次通知，依据是通知里的文字，没有实测。没有主会话时通知不送达，只在 daemon 日志留下一行 `Unable to deliver the notice`（confirmed(实测)，场景 `36-silent-failure`），之后是否补发没有实测。

### 16.6 记忆任务单减为九类

`entity-converge`、`revise`、`claude-flatten` 三类任务单取消，`system.status` 列出的契约也不再包含它们；其余九类在同一份记忆目录上照常投递（confirmed(实测)，场景 `45-memory-check` 与 `43-cadence` 的两版对照）。`scan-gap`、`activation-report` 等任务单里的说明文字改写过。CHANGELOG 说仍列出旧种类的分区提示词可以继续使用。CHANGELOG 另说读取统计现在能数到经 shell 命令的读取；cli 里同一套统计确实换成了从命令文字里提取文件名的写法（cli 的 `duoduo memory check`，confirmed(静态)），内核一侧没有核对。

### 16.7 其他变化与没有核对的部分

- `/loop` 不再是注入提示。渠道里发来的 `/loop` 不论带不带描述都成为普通消息；作为命令经 `channel.command` 提交时得到"不支持的命令"（confirmed(实测)，场景 `51-fork-job`、`19-gateway`）；身份提示里介绍 `duoduo prompts` 的一段随之删除。
- 41 个 RPC 方法、只读端口的 7 个方法、写锁、归档、去重、恢复、job 调度表和配置分层的场景在 v0.10.1 上全部通过（confirmed(实测)）。
- pi 会话的设置多了 `steeringMode: "all"`（confirmed(实测)，场景 `38-engine-settings`）。

七个在 v0.10.1 上失败的原有场景，断言写的是 v0.10.0 的规则：`19-gateway` 与 `47-console` 因为 `/loop`，`21-join-turn` 因为 16.1，`30-skip-unread` 因为 16.2，`32-tools` 因为 ManageJob 与 Skip 的说明和参数变了，`36-silent-failure` 因为 agy 已修复，`45-memory-check` 因为 16.6。它们的断言没有改，因为仓库记录的内核版本仍是 v0.10.0。

只有 CHANGELOG 依据、没有核对的有：远程 dashboard 断线后自动重连、慢链路上分享的答复、大事件日志上大量等待通知时的停顿、console 改变窗口大小后的空白、分享页标出帮手 job。

## 附录 A 事件类型与 RPC 方法全集

### A.1 落库事件

落库事件仍是 INTERNALS 附录 B.1 的 15 种，没有增减，来源种类也相同。经 `kernel::wal::append` 写入的事件由下列函数构造（confirmed(静态)；每种类型都在至少一个场景里写出过）：

| 类型 | 写入函数 | 来源种类 | 与 v0.9.1 的差别 |
|---|---|---|---|
| `channel.message`、`channel.command` | `kernel::wal::ingress::rpc_ingress` | 调用方给出，缺省 `rpc` | 正文可带 `interjection_note` |
| `channel.attached` | `kernel::daemon::pull::Batch::attached` | 渠道种类 | 无 |
| `route.deliver` | `kernel::wal::route::rpc_route` | `route` | 无 |
| `agent.result` | `kernel::wal::runner::result`、`kernel::wal::rpc_gateway_result`、`kernel::daemon::cadence_result::settle` | `runner`、`gateway`、`meta` | 无 |
| `agent.error` | `kernel::wal::runner::error`、`kernel::daemon::cadence_result::settle`、`kernel::daemon::foreground::Registry::tick_failed` | `runner`、`meta` | 无 |
| `agent.tool_use`、`agent.tool_result` | `kernel::wal::runner::tools::tool`、`kernel::daemon::actor_stream::Stream::partition_execution` | `runner`、`meta` | 无 |
| `job.spawn` | `kernel::daemon::foreground::Sessions::scan`、`kernel::daemon::foreground::jobs::Actor::start` | `cadence`、`job` | 少一个写入方：`job.create` 已删除 |
| `job.complete`、`job.fail` | `kernel::daemon::job_finish::receipt::Delivery::emit` | `job` | 无 |
| `system.cadence_tick` | `kernel::daemon::cadence::Status::bookkeeping` | `system` | 无 |
| `config.changed` | `kernel::wal::config::rpc_config_changed` | `rpc` | 无 |
| `channel.sent` | `kernel::wal::sent::Sent::write` | `gateway` | 无；附件的 `path` v0.9.1 也原样存入，现在写进了协议类型 |
| `external.record` | `kernel::wal::external::Record::write` | 调用方给出 | 无 |

### A.2 RPC 方法与权限类别

内核识别 41 个方法，与内嵌表逐一对应（confirmed(实测)，场景 `02-rpc-catalog` 在两个监听器上逐个调用；类别 confirmed(静态)，`kernel::rpc::METHODS`）。v0.9.1 是 39 个。

| 类别 | 方法 |
|---|---|
| `projected` | `job.list`、`spine.activity`、`spine.tail`、`system.runtime.info`、`system.status` |
| `read` | `system.config`、`usage.get` |
| `history` | `spine.cat` |
| `worker` | `skip.decide`（新增）、`tool.call` |
| `operator`，channel | `channel.ack`、`channel.command`、`channel.describe`、`channel.file.download`、`channel.file.upload`、`channel.ingress`、`channel.pull`、`channel.sent`、`channel.spawn` |
| `operator`，session | `session.archive`、`session.compact`、`session.config`、`session.effort`、`session.interrupt`（新增）、`session.list`、`session.model`、`session.notify`、`session.prompt`（新增）、`session.set_alias`、`session.wake` |
| `operator`，job | `job.archive`、`job.get`、`job.interrupt`、`job.reschedule` |
| `operator`，其他 | `dashboard.share`、`dashboard.share_public`、`dashboard.share_status`、`dashboard.share_stop`、`memory.read`、`spine.record`、`system.shutdown` |

`job.create` 返回 `-32601 Method not found`，也不产生 job；同样的调用在 v0.9.1 创建成功（confirmed(实测)，场景 `14-http-rpc`）。其余 38 个方法以空参数调用时，两版的错误码与错误文字相同（confirmed(实测)，场景 `02-rpc-catalog`）。已有方法增加的参数有：`spine.cat` 的 `limit`、`tail`、`tool_brief`，`channel.ingress` 的 `interjection_note`，`job.list` 的 `summary`（最后一项 confirmed(静态)，`"summary"`（`kernel::rpc::jobs::dispatch`）；public 分享固定用它）。

### A.3 只读 TCP 端口放行的方法

名单仍是七个，与 INTERNALS 附录 B.3 相同：`job.list`、`spine.activity`、`spine.tail`、`system.config`、`system.runtime.info`、`system.status`、`usage.get`，即 `read` 与 `projected` 两类的全部方法（confirmed(实测)，场景 `14-http-rpc`）。`spine.tail` 在这个端口上仍返回未脱敏的原始事件。

## 附录 B 各节对应的 INTERNALS 节与场景

INTERNALS 的节描述 v0.9.1；"没有变"的规则细节在那里。场景 `01-boot`、`02-rpc-catalog`、`03-void-ingress` 与编号 10 至 52 的场景都在 `reconstruction/kernel/scenarios/`；除 `37-quota-windows` 与 `47-console` 只运行内核外，其余都在两个版本上运行（v0.9.1 的 pi 没有参加对照，因为它随包的 worker 不能换成替身），运行方法见该目录上一级的 README。

| 本文 | 主题 | INTERNALS | 场景 |
|---|---|---|---|
| 1 | 端到端路径与进程结构 | 1、6.1、8.2 | `01-boot`、`14-http-rpc` |
| 2 | 系统提示装配 | 2 | `26-prompt-layers`、`26-upgrade`、`27-instruction-changes`、`28-turn-input` |
| 3.1、3.2 | 引擎取值与探测 | 3.1 至 3.3 | `33-engine-refusal`、`39-engine-probes`、`31-engine-launch` |
| 3.3 至 3.7 | 五个引擎 | 3.2 至 3.7、7.3 | `20-turn-basics`、`31-engine-launch`、`35-engine-turns`、`38-engine-settings` |
| 3.8 | 用量与额度 | 7 的"关键数据结构" | `37-usage-quota`、`37-quota-windows` |
| 4 | 自操作工具 | 4 | `30-skip-unread`、`32-tools`、`34-engine-tools`、`21-join-turn` |
| 5 | 事件日志 | 5 | `03-void-ingress`、`11-kill-recover`、`12-idempotency`、`16-event-log` |
| 6 | 网关与控制面 | 6 | `02-rpc-catalog`、`14-http-rpc`、`15-delivery`、`17-share`、`19-gateway` |
| 7.1 至 7.3 | 切批、加入 turn、中断 | 7.1 至 7.5 | `28-turn-input`、`21-join-turn`、`21-join-engines`、`22-cancel` |
| 7.4 至 7.6 | 失败、无回复、重启 | 7.7、6.4 | `23-engine-failure`、`35-engine-turns`、`36-claude-start-failure`、`36-silent-failure`、`24-restart` |
| 8 | 会话、锁与并发池 | 8 | `10-writer-lock`、`13-archive`、`18-main-session`、`25-slots-idle` |
| 9 | 渠道适配器与会话配置 | 9 | `15-delivery`、`29-config-layers` |
| 10 | job 调度 | 10 | `40-schedule-table`、`41-job-lifecycle`、`42-job-control`、`49-frontmatter` |
| 11 | 心跳与后台分区 | 11 | `43-cadence`、`44-partitions`、`48-first-files`、`32-tools` |
| 12 | 记忆系统 | 12 | `45-memory-check`、`46-forget` |
| 13 | 指令指纹与改动生效 | 13 | `27-instruction-changes`、`26-upgrade` |
| 14 | 操作员终端 | 无对应 | `47-console` |
| 16 | v0.10.1 实测到的变化 | 无对应 | `50-notices-join`、`51-fork-job`、`52-partition-alarm`，以及正文列出的原有场景 |
| 附录 A | 事件类型与 RPC 方法 | 附录 B | `02-rpc-catalog`、`14-http-rpc` |
