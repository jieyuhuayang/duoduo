# duoduo 部署与运维架构分析

> **对齐版本**：cli 与安装升级对齐 `@openduo/duoduo` **v0.10.1**；daemon 换成原生可执行文件 `duoduo-kernel`（下称内核）始于 v0.10.0。内核从 v0.10.1 起剥离了符号表，所以引用内核函数的结论以 v0.10.0 为准，v0.10.1 的内核只有实测结果（KERNEL 第 16 节）。没有写版本号的句子，讲 cli、安装和命令的指 v0.10.1，讲 daemon 行为的在 v0.10.0 上核对过，在 v0.10.1 上没有发现不同；只对 v0.9.1（最后一个 JavaScript 版 daemon）成立的句子写明 v0.9.1。
> **证据来源**：cli 的行为来自 v0.10.1 cli 的还原源码（[`../reconstruction/`](../reconstruction/)）；daemon 的行为来自内核的索引与场景（[`../reconstruction/kernel/`](../reconstruction/kernel/README.md)，汇总在 [KERNEL](./RUST_KERNEL_ANALYSIS.md)）；安装与升级的说明另取自包内文件、上游 CHANGELOG 与运维技能（`skills/`）；§7 是本机部署的实测记录，每条注明测量时的版本。
> **引用写法**：`cli:真名 (短名)` 或 `代码片段`（`cli:真名`）指 cli 的符号，以 `kernel` 或 `console` 开头的完整路径指内核的符号，不写行号；`真名 (短名)` 不带前缀时指 v0.9.1 的 daemon。机制主张标 `confirmed`，并在需要时注明是静态阅读还是实测；证据不足的标 `未证实推测`。标"实测，cli 直接启动"的结论来自 2026-12-24 在 Linux x64 上的一次性运行：隔离的 HOME，用 v0.10.0 与 v0.9.1 的 cli 启停 daemon，没有写成场景。macOS 上没有运行过 v0.10.0，关于 launchd 的结论都来自静态阅读与 CHANGELOG。
>
> **姊妹篇**：入门与设计思路见 [`DUODUO_FRAMEWORK_GUIDE.md`](./DUODUO_FRAMEWORK_GUIDE.md)（下称 GUIDE）；v0.10.0 daemon 的机制证据见 [`RUST_KERNEL_ANALYSIS.md`](./RUST_KERNEL_ANALYSIS.md)（下称 KERNEL）；v0.9.1 daemon 的机制证据见 [`AGENT_INTERNALS_ANALYSIS.md`](./AGENT_INTERNALS_ANALYSIS.md)（下称 INTERNALS）；代码证据为什么可信见 [`SOURCE_RECONSTRUCTION.md`](./SOURCE_RECONSTRUCTION.md)。

---

## 结论

duoduo 是一个让大语言模型无人值守持续运行的程序；模型自身做不到的事（保存状态、调度、并发、边界检查）由运行时代码完成，需要判断的事交给模型。部署它就是全局安装 npm 包 `@openduo/duoduo`，再用 `duoduo` 命令启动一个常驻 daemon；v0.10.0 起这个 daemon 是随包安装的原生可执行文件，cli 与渠道适配器仍是 JavaScript，仍需要 Node。

运维工作集中在五件事上：弄清每个环境变量和配置文件由谁、在什么时候读取；知道两个数据目录里各存什么；经 unix socket 或只读端口访问 daemon；用带理由的重启与升级命令变更运行中的系统；照看没有自动重启的渠道适配器进程。从 v0.9.1 升级之前另要核对五项：平台是否受支持，optional dependencies 是否开启，用 pi 的主机是否已装好 `pi` 命令，有没有客户端依赖远程管理端口，daemon 是不是以 root 运行。最后一项最难排查：以 root 运行时，Claude 会话可能不回复任何内容，也不留下任何记录（§5.8）。

下文按部署的先后顺序展开。§1 说明分发形态与支持的平台，§2 说明安装、认证来源、引擎和环境变量，§3 说明两个目录、锁和配置分层，§4 说明控制面的两个监听器，§5 说明日常命令、重启、升级和排错，§6 说明渠道适配器，§7 汇总实测记录，§8 列出运维风险。

---

## 1 分发形态

duoduo 以 npm 包分发，v0.10.0 由一个主包和一个平台包组成：主包 `@openduo/duoduo` 里是压缩的 JavaScript（cli、终端聊天、一个启动程序和 pi 的扩展）与出厂提示词，平台包 `@openduo/duoduo-kernel-<平台>` 里只有一个可执行文件 `duoduo-kernel`，也就是 daemon。GitHub 仓库 `openduo/duoduo` 不含运行时源码，所以部署不需要克隆仓库；仓库里有 README、CHANGELOG、运维技能、后台分区提示词的参考版本、社区扩展和截图。

主包 `dist/release/` 下的文件如下（confirmed，v0.10.1 包内文件清单与包内原文，与 v0.10.0 相同）。

| 文件 | 用途 |
|---|---|
| `cli.js` | `duoduo` 命令与终端聊天，由 `bin/duoduo` 这个 bash wrapper 用 node 启动 |
| `daemon.js` | 只有约 5 KB 的启动程序：读入 `.env`，清理 v0.9 daemon 被强制结束后留下的锁，再把自己换成内核进程。cli 不经过它；它留给仍以 node 启动 daemon 的配置，例如 v0.9 写下的 launchd 条目。npm 的 `postinstall` 以 `--check` 运行它，只检查内核包是否装上 |
| `pi-extension.js` | 启动用户自己的 `pi` 命令时加载进去的扩展（§2.3） |
| `yoga.wasm`、`node_modules/` | 终端界面的布局库 |

v0.9.1 的 `pi-worker.js` 与 `tunnel-watcher.js` 不再存在：pi 改为用户自己安装，dashboard 分享的看护进程改由内核自己以 `"--tunnel-watcher"`（`kernel::daemon::shares::child::spawn`）运行。Grok 与 agy 会话的工具桥也由 `duoduo mcp-bridge` 换成内核的 `"--mcp-stdio"`（`kernel::daemon::acp_bridge::entry`）运行形式（confirmed，KERNEL 1.3、3.5）。

支持的平台由主包声明的五个平台包决定：`darwin-arm64`、`linux-arm64-gnu`、`linux-arm64-musl`、`linux-x64-gnu`、`linux-x64-musl`（confirmed，`package.json` 的 `optionalDependencies`）。CHANGELOG 另写明系统下限：Apple 芯片上的 macOS 11 与 arm64 版 Node，Linux 上 glibc 2.35 或 musl。Intel Mac（包括在 Rosetta 下运行的 x64 Node）与 Windows 不受支持，应留在 v0.9.1。cli 需要 Node 20.3 或更高（confirmed，v0.10.1 的 `package.json` 第一次写明 `engines`）；v0.10.0 的 cli 在低于 22.19 的 Node 上执行任何命令都会崩溃（CHANGELOG），这时 `duoduo upgrade` 也用不了，要手工安装（§5.3）。

Claude Code 也随平台包安装：内核包的可选依赖 `@anthropic-ai/claude-agent-sdk-<平台>`（范围 `^0.3.354`）带来 `claude` 可执行文件（v0.10.1 的范围是 `^0.3.358`，即 Claude Code 2.1.358 起）；npm 取范围内最新的一个，所以同一版 duoduo 在不同日期安装，Claude Code 的版本可能不同（2026-12-24 安装得到 2.1.358），排查 Claude 的问题时要先用下面 §5.8 的路径执行 `claude --version`。v0.10.0 只用其中的可执行文件，不再加载 Agent SDK；主包的 `dependencies` 里因此不再有 Agent SDK 和八个 `@earendil-works/pi-*` 包（confirmed，两个包的 `package.json`）。

本仓库的代码证据按程序分为两种。cli 与 v0.9.1 的 daemon 有还原源码，经证明与出厂文件语义相同；内核没有还原源码，只有从二进制提取、可以逐条核对的索引和在真实内核上运行的场景，它们不能证明一段机制描述完整无误。区别见 SOURCE_RECONSTRUCTION。

---

## 2 安装与首次配置

安装本身只有一条 npm 命令；安装后要决定三件事：Claude 引擎的认证来源、会话默认使用哪个引擎、每个设置放在哪里才能在重启后仍然生效。放错位置的设置不会报错，只是不生效，或者在下一次重启后丢失，所以 2.4 的存放位置表是本节的重点。

### 2.1 安装与 onboard

```bash
npm install -g @openduo/duoduo        # 不要加 --omit=optional
export DUODUO_NODE_BIN="$(command -v node)" ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local DUODUO_ONBOARD_YES=1
duoduo onboard && duoduo daemon start && duoduo daemon status
```

**安装时必须保留 optional dependencies**，因为内核、Claude Code 和 macOS 启动器都是可选依赖。缺内核包时，`postinstall`、`daemon start` 与 `daemon restart` 都报 `Missing kernel package`（`cli:resolveInstalledKernelPath`）；平台不在支持列表里时报 `Unsupported kernel platform`（`cli:resolveInstalledKernelPath`）；内核包的版本必须与主包完全相同（confirmed，静态阅读）。npm 配置成不运行安装脚本时，`postinstall` 的检查不会执行，安装会显示成功，所以装完应执行 `duoduo daemon status` 核对版本。

`duoduo onboard` 做首次配置，只写配置，不启动 daemon，也不进入对话（`Run onboarding wizard and exit (no chat, no daemon)`（`cli:printHelp`））。没有交互终端时，它从环境变量读取答案，规则如下（未证实推测：静态阅读 cli 所得，onboard 的函数没有真名；缺必需变量时以退出码 2 结束，在 §7.1 的部署中观测过）：

- 必须设置 `ALADUO_CLAUDE_AUTH_SOURCE`，否则在 stderr 打印完整的变量说明，以退出码 2 结束。
- `anthropic_api_key` 还需要 `ANTHROPIC_API_KEY`；`compatible_endpoint` 还需要 `ANTHROPIC_BASE_URL`，`ANTHROPIC_AUTH_TOKEN` 可以不设；`claude_code_local` 要求本机已登录 Claude Code，onboard 用 `claude auth status` 检查，执行检查的是随包安装的 Claude Code，设置了 `CLAUDE_CODE_EXECUTABLE` 时改用它指定的可执行文件（`cli:resolveClaudeExecutablePath (kR)`、`cli:probeClaudeAuthStatus (FR)`）。找不到可用的可执行文件时报 `reason=not_installed`。
- `DUODUO_ONBOARD_YES=1` 跳过所有确认提示；`ALADUO_WORK_DIR`、`ALADUO_KERNEL_DIR` 可选。
- `ALADUO_RUNTIME_MODE` 不需要设置：daemon 不读它，cli 只在它等于 `container` 时提示这个模式不受支持、按 host 模式继续。

交互式 onboard 在两处警告后台会消耗 token：检测到本机 Claude Code 登录时，以及选择 `claude_code_local` 后的配置摘要里（cli 字符串，confirmed）。后台实际是否调用模型由活动指纹决定，见 §8。

### 2.2 认证来源

三种认证来源都只作用于 Claude 引擎：`claude_code_local`（使用本机 `claude login` 的登录，§7 的部署采用这种）、`anthropic_api_key`、`compatible_endpoint`（使用 `ANTHROPIC_BASE_URL` 与可选的 `ANTHROPIC_AUTH_TOKEN`）。认证来源写进 `~/.config/duoduo/config.json` 的 `authSource`，后两种的凭据写进 `~/.config/duoduo/.env`。给了模型名时，onboard 把 `ANTHROPIC_DEFAULT_OPUS_MODEL`、`ANTHROPIC_DEFAULT_SONNET_MODEL`、`ANTHROPIC_DEFAULT_HAIKU_MODEL` 都设为它；只要写了任何一项，就同时写入 `API_TIMEOUT_MS=3000000` 与 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=true`（未证实推测，静态阅读 cli，函数没有真名）。

`compatible_endpoint` 需要的是 **Anthropic 兼容**端点：这些变量作为 Claude Code 的环境变量生效，Claude Code 按 Anthropic Messages 协议请求 `ANTHROPIC_BASE_URL`，duoduo 不做协议转换。经代理访问的主机升级到 v0.10.0 前要注意一点：CHANGELOG 写明 Claude Code 2.1.353 起不再把 `ANTHROPIC_AUTH_TOKEN` 同时作为 `x-api-key` 发送，代理因此返回 401 时，要设置 `ANTHROPIC_API_KEY`、`apiKeyHelper` 或自定义请求头。

认证来源为 `claude_code_local` 时，daemon 在读入 `.env` 之后删去 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、三个默认模型变量、`API_TIMEOUT_MS` 与 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` 这八个变量（confirmed，静态阅读，`kernel::daemon::boot_environment::changes`；与 v0.9.1 相同）。所以这种模式下，写在 `.env` 或 shell 里的这些值都不生效。

### 2.3 引擎选择与可用性

会话用哪个引擎由配置字段 `runtime` 决定，能运行模型的取值是 `claude`、`codex`、`grok`、`agy`、`pi`，渠道配置另外接受 `void`，表示这个渠道的会话从不运行模型。会话、渠道配置或 job 都没有指定时取环境变量 `ALADUO_DEFAULT_RUNTIME`，为空就是 `claude`（读取它的是 `kernel::daemon::discovery::default_runtime`）；cli 启动或重启 daemon 之前，会用 `config.json` 的 `defaultRuntime` 补上未设置的 `ALADUO_DEFAULT_RUNTIME`（confirmed，实测，cli 直接启动）。选择与绑定的规则见 GUIDE 1.2 与 1.4、KERNEL 3.1。

引擎只有 Claude 随 duoduo 安装，其余四个都要由 owner 自己安装。可用性检查的内容各不相同，检查通过也不表示已经登录（confirmed，KERNEL 3.2）。

| 引擎 | 怎样安装 | 启动时检查什么 | 登录与模型 |
|---|---|---|---|
| claude | 随内核包安装；`CLAUDE_CODE_EXECUTABLE` 可改用另一份 | 只看文件存在、是普通文件、可执行，不运行它 | `claude login` 或 §2.2 的凭据；不检查 |
| codex | 自己安装 `codex` | `codex --version` 在 5 秒内应答 | 不检查，未登录时第一个 turn 报错 |
| grok | 自己安装 `grok` | `grok --version`，同上 | 同上 |
| agy | 自己安装 Antigravity CLI，再运行 `agy acp --login` | `agy --version`，并且代理定义文件能写进运行时目录 | 同上 |
| pi | 自己安装 `pi`（v0.10.0 起不再随包） | `pi --version`，同上 | 还要给会话配置 `provider/modelId` 形式的模型，否则拒绝执行；提供方与凭据用用户自己的 pi 配置 |

检查命令时用的是 daemon 的 `PATH`，不是你的终端的 `PATH`。macOS 上它来自 launchd 条目，Linux 上来自启动 daemon 的 shell 或 systemd 单元。所以 pi 或 codex 在终端里能用、duoduo 却说不可用时，先比较两边的 `PATH`。启动日志有一行 `"[pid0] available runtimes at boot"`（`kernel::daemon::serve`）列出五个引擎的结果，只有 `ALADUO_LOG_LEVEL=info` 时才有；不可用的原因只打印 pi 的，grok 与 agy 的原因要给对应渠道发一条消息才能看到。一个不应答 `--version` 的命令会让 daemon 推迟约 5 秒才开始应答（confirmed，实测：`/healthz` 在 5.07 秒时第一次应答）。cli 等待健康检查的时限也是 5 秒，到时没有应答就结束它刚启动的进程（`startupTimeoutMs ?? 5e3`（`cli:startDaemonIfNotHealthy`）、`cli:startDaemonAsDetachedProcess (IZ)`），所以这时 `duoduo daemon start` 可能报健康检查超时而启动失败（未证实推测：由两个时限推出，没有用 cli 实际执行）。

**修好引擎之后不需要重启 daemon。** 五个引擎都在每条消息执行时重新检查，v0.9.1 里"修好 Claude 要重启"的规则不再适用（confirmed，实测，场景 `33-engine-refusal`）。有两个例外：ManageJob 与设置卡片列出的引擎取自启动时的结果，要让新装的引擎出现在那里仍要重启；agy 的代理定义文件只在启动时写一次，写不成时要修好目录再重启。

**`CLAUDE_CODE_EXECUTABLE` 写错时 Claude 不可用，不会退回随包的那份。** 值里含 `/` 时当作路径，否则在 `PATH` 里按名字查找（`kernel::daemon::claude_launch::executable::resolve`）；单独安装的 `claude` 只有在这个变量选中它时才使用。值写错时启动日志报 `claude: false`，消息得到 `"Claude Code is unavailable. Request was not executed."`（`kernel::daemon::foreground::drive::Refusal::claude`）（confirmed，实测，场景 `33-engine-refusal`）。

引擎之间不互相替代，拒绝后怎样恢复取决于原因（confirmed，KERNEL 3.1、3.2）：

- **`runtime` 的值 duoduo 不认识**：写在 `ALADUO_DEFAULT_RUNTIME` 时 daemon 不启动，标准错误里有一行说明列出有效值（实测，cli 直接启动：cli 只报健康检查超时，原因要看 `duoduo daemon logs`）；写在渠道描述文件里时，对应会话的每一轮被拒绝；写在 job 里时这次运行记为失败；写在分区里时分区不运行。job、分区与默认值也不接受 `void`。
- **引擎不可用**：这条消息被拒绝并说明没有执行，不会在修好之后自动重发；修好后重新发送即可。
- **会话历史属于另一个引擎**：两个选项，把引擎改回原来的，或在该会话里发送 `/clear` 从新历史开始。渠道换引擎而名下还有别的会话时，其余会话用 `duoduo session archive <session_key>` 归档。

各引擎另有几条运维要点。agy 只接受追加形式的系统提示，`prompt_mode: override` 与它同时出现时，写入配置与创建 job 会被拒绝；手工写进渠道文件时，v0.10.1 每条消息都回复拒绝说明，v0.10.0 不回复（§5.8）；它的代理文件在 `<运行时目录>/agy/.agents/agents/` 下，每次启动重写。Codex 会话要能执行 `duoduo channel feishu send`、`ask` 或 `duoduo channel cli send`，需要 `ALADUO_CODEX_SANDBOX=danger-full-access`（CHANGELOG；变量由 `kernel::daemon::codex_settings::current_sandbox` 读取，缺省是 `workspace-write`）。没有给会话写明模型时，由引擎自己决定用哪个；CHANGELOG 说随包的 Claude Code 2.1.354 换了默认的 Opus 与 Sonnet 模型并以中等推理力度开始，要保持原样就写明模型与力度。三个外部引擎的厂商遥测都由 duoduo 在启动时关闭。

### 2.4 环境变量与配置文件放在哪里

持久化的设置分放在三处，读取者各不相同：`~/.config/duoduo/.env` 由 daemon 和 cli 读取，`~/.config/duoduo/config.json` 只由 cli 读取，`DUODUO_NODE_BIN` 只由 `bin/duoduo` 这个 bash wrapper 读取（confirmed）。

| 位置 | 放什么 | 谁在什么时候读取 |
|------|--------|------------------|
| `~/.config/duoduo/.env` | `ALADUO_*`、`ANTHROPIC_*`、`CLAUDE_CODE_EXECUTABLE`、渠道凭据（如 `FEISHU_APP_ID`） | daemon 启动时由 `kernel::daemon::boot_environment::changes` 读入，只补进程里未设置或为空的键。cli 在执行 `daemon restart`、`upgrade`、`channel <kind> start` 与 `doctor`、适配器声明的渠道动词、`memory`、`spine` 之前也按同一规则读一遍（`daemon start` 之前不读），渠道凭据经这条路径进入渠道进程（只传适配器包清单列出的键，见 §6） |
| `~/.config/duoduo/config.json` | onboard 写入的 `mode`、`workDir`、`authSource`；可手工加入 `defaultRuntime` | cli 每次启动或重启 daemon 前读取：用 `authSource` 覆盖进程环境里的认证来源，`workDir`、`defaultRuntime` 只在 `ALADUO_WORK_DIR`、`ALADUO_DEFAULT_RUNTIME` 未设置时补上（后两项实测，cli 直接启动）。daemon 不读这个文件 |
| 启动 `duoduo` 的 shell 启动文件，或进程管理器的环境 | `DUODUO_NODE_BIN` | 只有 `bin/duoduo` wrapper 读取：`NODE_BIN="${DUODUO_NODE_BIN:-node}"` |

`DUODUO_NODE_BIN` 不能放 `.env`，因为 wrapper 在任何 JavaScript 运行之前执行，不读 `.env`。它解决的是"`PATH` 被重置后 `duoduo` 找不到 node"；daemon 自己不再需要 node，但渠道适配器仍由 cli 用正在运行的 node 启动。

daemon 最终看到哪些变量，还取决于平台（confirmed，静态阅读 `cli:collectLaunchdEnvironment (OZ)` 与 `cli:startDaemonAsDetachedProcess (IZ)`）。macOS 上 daemon 由 launchd 托管，cli 在 `daemon start` 启动一个没在运行的 daemon 时重写 plist，把一份环境变量白名单写进去：`ALADUO_*`（`ALADUO_DAEMON_TOKEN`、`ALADUO_RUST_DAEMON` 与 `ALADUO_RUST_KERNEL` 除外）、`ANTHROPIC_*`、`CLAUDE_CODE_EXECUTABLE`、`PATH`、`HOME`、`LANG`、`LC_ALL`。plist 里已有的键优先于 `.env`。服务已加载时，`duoduo daemon restart` 不重写这些变量（§5.2），所以改过的 shell 变量要 `duoduo daemon stop` 再 `start` 才进入 daemon，改过的 `.env` 重启即可生效。Linux 上，cli 直接派生 daemon，传入自己的全部环境变量（`env: t`（`cli:startDaemonAsDetachedProcess`））。

v0.10.0 增加、取消和不再起作用的变量如下。写在 `.env` 里的已取消变量不报错，可以删除。

| 变量 | v0.10.0 的状态 |
|---|---|
| `ALADUO_RUST_DAEMON` | 新增。启动 daemon 时用它指定的可执行文件代替包里的内核，必须是绝对路径（`requires an absolute executable file`（`cli:assertAbsoluteExecutableFile`））。不进入 launchd 的环境，Linux 上每次启动都要带上 |
| `ALADUO_DAEMON_SOCKET`、`ALADUO_CLI_PLAIN` | `duoduo console` 也读它们：前者改 socket 路径，后者为非空值时不使用全屏界面 |
| `ALADUO_DAEMON_HOST`、`ALADUO_REMOTE_PORT` | 忽略并打印一行警告 `"[daemon] ignoring ALADUO_DAEMON_HOST and ALADUO_REMOTE_PORT. Native daemon management is local only."`（`kernel::daemon::run_with`）（confirmed，实测） |
| `ALADUO_DAEMON_TOKEN` | daemon 一侧没有用途了（未证实推测：索引里没有别的读取者，但索引会漏掉被内联的代码）；cli 仍把它与 `ALADUO_DAEMON_URL` 一起用于连接 v0.9 及以前的远程 daemon（`cli:resolveDaemonTransport (fi)`） |
| `ALADUO_SDK_DEBUG`、`ALADUO_LOG_SESSION_LIFECYCLE`、`ALADUO_LOG_RUNNER_TOOL_EVENTS`、`ALADUO_LOG_RUNNER_THOUGHT_CHUNKS` | 已取消，内核里不再出现这些名字（confirmed，否定性证据与 CHANGELOG）。工具调用与结果看 `duoduo spine cat` |
| `ALADUO_EXP_MEMORY_FORGET` | daemon 只在状态报告里显示它，不再据此删除任何文件（confirmed，实测，场景 `46-forget`；§5.5） |
| `CLAUDE_CODE_EXECUTABLE` | 仍有效；写错时 Claude 不可用（§2.3） |

三个变量由 daemon 自己写进子进程的环境，不要持久化：`ALADUO_CALLER_SESSION` 是引擎进程所属的会话键，会话里执行的 `duoduo session notify` 与 `duoduo channel cli send` 靠它表明身份，daemon 启动时从自己的环境里删去它；`DUODUO_MCP_SOCKET` 与 `DUODUO_MCP_TOKEN` 只交给 Grok 与 agy 的工具桥进程。daemon 还在每个 Claude 会话里关闭 Claude Code 自带的记忆（`"CLAUDE_CODE_DISABLE_AUTO_MEMORY"`（`kernel::daemon::claude_launch::environment`）），避免在 duoduo 的记忆之外再积累一份。

### 2.5 `duoduo daemon config` 报告的环境变量

`duoduo daemon config` 和 dashboard 调用 `system.config`，报告的键、变量名和默认值写在内嵌文档 `kernel::daemon::DISPLAY` 里（confirmed，静态与实测）。变量未设置或为空时显示默认值并标 `default`，设置了时显示变量值并标 `env`。

| 分组 | 键 | 环境变量 | 报告的默认值 |
|------|----|----------|--------------|
| network | `port` | `ALADUO_PORT` | 20233 |
| network | `daemon_host` | `ALADUO_DAEMON_HOST` | 127.0.0.1（只是显示，不表示监听地址） |
| sessions | `max_concurrent_channel` | `ALADUO_SESSION_MAX_CONCURRENT_CHANNEL` | 10 |
| sessions | `max_concurrent_job` | `ALADUO_SESSION_MAX_CONCURRENT_JOB` | 6 |
| sessions | `idle_ms` | `ALADUO_SESSION_IDLE_MS` | 3600000（1 小时） |
| cadence | `interval_ms` | `ALADUO_CADENCE_INTERVAL_MS` | 2220000（37 分钟） |
| transfer | `notify_unconsumed_hours` | `ALADUO_NOTIFY_UNCONSUMED_HOURS` | 1 |
| logging | `log_level` | `ALADUO_LOG_LEVEL` | info |
| logging | `telemetry_enabled` | `ALADUO_TELEMETRY_ENABLED` | true |
| sdk | `permission_mode` | `ALADUO_PERMISSION_MODE` | default |
| sdk | 认证来源、端点、三个默认模型、超时、非必要流量开关 | `ALADUO_CLAUDE_AUTH_SOURCE` 与 §2.2 的 `ANTHROPIC_*` 等 | 无 |
| paths | `work_dir`、`kernel_dir`、`bootstrap_dir`、`meta_prompt_path` | `ALADUO_WORK_DIR`、`ALADUO_KERNEL_DIR`、`ALADUO_BOOTSTRAP_DIR`、`ALADUO_META_PROMPT_PATH` | daemon 解析出的路径；最后一项为 `unset` |

另有 `subconscious` 一组列出每个分区的开关、`cooldown_ticks` 和时限。报告与实际行为有四处不一致，排查时以下面的事实为准：

1. **日志级别。** 变量未设置时报告写 info，实际只写 warn 以上的条目，外加启动时的三行；`NODE_ENV=development` 时才是 info。不认识的级别按未设置处理，报告照样显示你写的值（confirmed，实测，cli 直接启动；`kernel::logging::threshold`）。
2. **只读端口。** `ALADUO_PORT` 未设置时 daemon 还读 `PORT`，报告不看它，仍显示 20233（confirmed，实测，cli 直接启动）。
3. **心跳间隔。** 小于 1000 的值被忽略、按 37 分钟运行，报告仍显示写入的值（confirmed，实测，场景 `40-schedule-table`）。
4. **权限模式。** 变量未设置时报告写 `default`，实际交给 Claude Code 的是 `bypassPermissions`（confirmed，KERNEL 3.3）。

---

## 3 目录与文件

运行时把状态分放在两个目录：`~/aladuo`（内核目录，kernel_dir；这里的"内核"是上游对提示词与记忆仓库的叫法，与可执行文件 `duoduo-kernel` 是两样东西）放提示词、配置和记忆，是一个 git 仓库；`~/.aladuo`（运行时目录，runtime_dir）放事件日志、会话、job、锁与 socket。两者都可以用环境变量改位置（`ALADUO_KERNEL_DIR`、`ALADUO_RUNTIME_DIR`，或用 `ALADUO_HOME` 一起移动），所以实际路径应该用 `duoduo daemon config` 与 `duoduo daemon status` 查询。v0.10.0 首次启动和再次启动写出的文件与 v0.9.1 完全相同（confirmed，实测，场景 `48-first-files`），升级不需要迁移数据。

### 3.1 内核目录 `~/aladuo`

内核目录的出厂文件来自包内 `bootstrap/`，每次启动时只补缺失的文件，不覆盖已有的（`kernel::daemon::boot::initialize`，confirmed）。所以升级 npm 包不会更新已有的分区提示词、记忆板和配置，要用新版分区提示词须按 §5.3 显式刷新。v0.10.0 的出厂提示词与 v0.9.1 逐字节相同，两个包的 `bootstrap/` 只有 `dashboard.html` 不同。

| 路径 | 内容 |
|------|------|
| `CLAUDE.md` | 内核目录引导 |
| `config/runtime.md` | 全局配置层，只读取模型选择类键（§3.4） |
| `config/<kind>.md` | 按渠道种类的配置层；出厂有 `acp`、`feishu`、`stdio`、`job` 四份 |
| `memory/` | 记忆板 `memory/CLAUDE.md`（上游 broadcast board）与 `entities/`、`topics/`、`fragments/` 等子目录 |
| `subconscious/` | 后台分区提示词（每个分区一个目录）、`playlist.md`（轮转表）与分区总纲 `subconscious/CLAUDE.md` |
| `claude-runtime.md` 等四份引擎说明 | 只在由 v0.9.0 及以前初始化的目录里有，内容已过时，排查引擎问题时不要依据它们 |

身份提示 `meta-prompt.md`、角色文本 `roles/main.md` 与 `roles/member.md`、面板页面 `dashboard.html` 不复制进内核目录，daemon 直接从包里读；身份提示可以用 `ALADUO_META_PROMPT_PATH` 换成别的文件，角色文本随它所在目录的 `roles/` 走。改包内的 `bootstrap/` 会在下一次升级时被覆盖。

内核目录不是 git 仓库时，daemon 启动时执行 `git init`、写入 `.gitignore`，以 `"memory: genesis"`（`kernel::daemon::boot_memory_git::initialize`）为说明提交第一个 commit；已经是仓库时只补 `.gitignore` 里缺的行。`memory/fragments/`、`memory/state/`、`memory/effectiveness/`、`subconscious/inbox/`、`.claude/`、`CLAUDE.local.md` 与 `config/runtime.md` 不在 git 历史里，不能靠 `git revert` 恢复；`config/runtime.md` 被排除是因为模型配置可能含有凭据。初始化之后的提交由 `memory-committer` 分区完成：它只暂存白名单内的路径，每次运行至多提交一次，不改任何文件内容（分区提示词原文）。

### 3.2 运行时目录 `~/.aladuo`

运行时目录分四部分：`var/` 是全部业务数据，`run/` 是锁、socket 与进程输出，`plugins/channels/` 是渠道适配器的安装目录，`agy/` 放写给 agy 的代理定义。

```
~/.aladuo/
├── var/
│   ├── events/                    # 事件日志（上游 Spine），按 UTC 日期分片 YYYY-MM-DD.jsonl
│   │   └── index/by_id.jsonl      #   唯一的索引，默认只保留最近 7 天
│   ├── sessions/<hash>/           # 每会话状态文件、inbox/ 与 mailbox/pending/
│   ├── sessions-archive/          # 归档的会话
│   ├── ingress/<hash>/            # 入站快照
│   ├── outbox/                    # 出站记录：按来源分目录，另有 replay/、index/
│   ├── console-inbox/             # v0.10.0 新增：会话写给操作员的消息，tmp/ new/ seen/ answered/
│   ├── usage/<session>.jsonl      # 成本、token 与订阅额度账本，只追加，无自动保留
│   ├── telemetry/*.jsonl          # 遥测指标
│   ├── jobs/{active,archive}/     # job 文件
│   ├── subconscious/<分区>/inbox/ # 分区收件箱，运行时向这里投递任务单
│   ├── meta/partitions/           # 分区运行状态
│   ├── channels/<id>/             # 渠道实例数据（描述文件 descriptor.md）；归档会话时不动
│   ├── registry/dedup.jsonl       # 去重记录，只增不减
│   └── daemon-restart-reason.json # 只在 cli 发出重启到新 daemon 启动之间存在（§5.2）
├── agy/.agents/agents/            # agy 的代理定义，每次 daemon 启动重写
├── run/
│   ├── locks/daemon-writer.json   # 进程写锁的记录；锁本身加在 locks/ 目录上（§3.3）
│   ├── daemon.sock                # 完整控制面，权限 0600（§4）
│   ├── console-*.sock             # 正在运行的 duoduo console
│   ├── claude-settings/           # 按会话生成的 Claude settings 文件，权限 0600
│   ├── daemon.stdout.log、daemon.stderr.log              # macOS 上 launchd 托管时的输出
│   ├── daemon-supervisor.log、daemon-supervisor.pid.json # Linux 上 cli 拉起 daemon 时的输出与 pid
│   └── restart.log、upgrade.log   # 在会话内执行重启或升级时，脱离会话的子进程的输出
└── plugins/channels/<kind>/       # 渠道适配器安装目录，含 run/pid.json 与 run/plugin.log
```

内核新建的目录权限是 0700，写锁、出站记录、用量与遥测文件是 0600；v0.9.1 是缺省的 0755 与 0644。除 `run/` 每次启动都设为 0700 外，已有的目录不会改权限，所以从 v0.9.1 升级的主机要更严的权限，须自己执行 `chmod 700 ~/.aladuo/var ~/.aladuo/run/locks`（confirmed，实测，KERNEL 5.2；后半句是由此推出的做法）。daemon 不对写入调用 fsync，v0.9.1 也是如此，所以主机突然断电时，最近应答过的消息可能丢失（confirmed，实测系统调用；断电本身未实测）。

### 3.3 进程写锁

一个数据目录只允许一个 daemon，由操作系统对目录 `run/locks` 的文件锁保证，进程一结束锁就释放（confirmed，实测，场景 `10-writer-lock`；KERNEL 8.1）。`daemon-writer.json` 只是这把锁的记录，多了 `locked_directory` 与 `socket` 两个字段，没有 v0.9.1 的 `boot_id`。运维上有三条后果：

- **v0.10 daemon 被强制结束后可以直接再启动**，不需要清理文件，也不需要等心跳过期。
- **不要在 daemon 运行时删除或替换 `run/locks`。** daemon 每 30 秒核对一次，发现锁不对就退出，退出码为 1（confirmed，实测，cli 直接启动：删除目录后 30 秒内退出，日志末行是 `No such file or directory`）。
- **被强制结束的 v0.9 daemon 留下的锁要先清除**，内核自己不接受它。cli 与 `daemon.js` 在启动内核之前清除它，条件是锁文件记的运行时目录相同、没有 `locked_directory` 字段、pid 已不存在，并且 socket 不存在或拒绝连接（`cli:removeDeadDaemonLockAndSocket (ah)`、`"locked_directory" in n`（`cli:isDaemonLockOwnerDead`））；任何一项不满足就什么也不删。清不掉的情形见 §5.8。

v0.9.1 里另有按会话键的进程内互斥，以及心跳加 pid 判断过期的规则，见 INTERNALS 8.2。

### 3.4 配置文件与生效时机

会话的运行方式来自三层 Markdown 配置：行为键（`prompt_mode`、`runtime`、工具列表、工作目录等）与提示词只在种类层与实例层之间取值，实例层优先；只有模型选择类键（`claude.model_profiles`、`claude.model_aliases`、`<runtime>.model`、`<runtime>.effort`）在全局、种类、实例三层逐键合并。规则与 v0.9.1 相同（confirmed，实测，场景 `29-config-layers`；合并在 `kernel::daemon::session_config::layers::merged`；完整规则见 INTERNALS 9.3，面向产品的说明见 GUIDE 2.6）。

| 文件 | 作用 | 修改后何时生效 |
|------|------|----------------|
| `~/.config/duoduo/.env` | 见 §2.4 | daemon 重启后；渠道凭据要重启对应渠道进程 |
| `~/.config/duoduo/config.json` | 见 §2.4 | 经 cli 下一次启动或重启 daemon 时 |
| `~/aladuo/config/runtime.md` | 全局配置层，只读取模型选择类键 | 下一轮重新读取 |
| `~/aladuo/config/<kind>.md` | 种类配置层：行为键、模型选择类键与种类提示词 | 下一轮重新读取 |
| `~/.aladuo/var/channels/<id>/descriptor.md` | 实例配置层：单个渠道实例的覆盖与实例提示词 | 下一轮重新读取 |

`duoduo session config` 写入这些文件时会重排文件头：不认识的键与正文保留，YAML 注释丢失（confirmed，实测，两个版本相同）。`config/job.md` 只在 pi 引擎的 job 会话里被读取，而且只取模型与推理力度；job 自己的设置写在 job 文件的 frontmatter 里（这条规则的证据来自 v0.9.1，INTERNALS 3.5；在内核上没有单独触发，未证实推测）。

---

## 4 控制面与访问控制

daemon 有两个监听器，共用一套方法，只在权限上不同：本机 TCP 端口只读，unix socket 提供完整控制。v0.9.1 可选的远程管理监听器已经删除，要从别的机器管理，用 SSH 登录到 daemon 所在的主机（confirmed，实测，场景 `10-writer-lock`、`14-http-rpc`；KERNEL 6.1、6.2）。

1. **TCP `:20233`（只读）**。端口取 `ALADUO_PORT`、`PORT`、默认 20233，只监听 127.0.0.1。`/rpc` 只放行七个只读方法：`system.status`、`usage.get`、`job.list`、`spine.tail`、`spine.activity`、`system.runtime.info`、`system.config`；其余方法返回 JSON-RPC `-32601`（`"Method not available on read-only endpoint"`（`kernel::rpc::control::authorize`）），HTTP 状态仍是 200。`/ws` 在这个端口上返回 HTTP 426。Host 与 Origin 头必须是本机名字，否则 403（`"Host header not allowed"`（`kernel::daemon::http::forbidden`）），用来防 DNS rebinding；`/healthz`、`/readyz`、`/dashboard` 三个路由不受这项检查。"只读"只表示不能改状态，不表示内容脱敏：`spine.tail` 返回事件日志里的原始事件，包括消息正文，所以本机任何用户的进程都能读到全部事件。
2. **unix socket（完整控制）**。默认路径 `<runDir>/daemon.sock`，可用 `ALADUO_DAEMON_SOCKET` 覆盖，必须是绝对路径。文件权限 0600，所在目录必须归当前用户所有且权限为 0700（默认的 `run/` 由 daemon 启动时改成 0700；改到别的目录而权限不对时，daemon 以 `Expected an owned 0700 directory` 拒绝启动，confirmed，实测），所以访问控制就是文件系统权限：只有本机同一个操作系统用户能打开它，daemon 不再区分调用者。cli、渠道适配器和 console 默认走这条路径。请求体上限是 socket 100 MiB、TCP 端口 1 MiB。路径过长时 daemon 不启动，Linux 上限是 107 字节，错误只写 `path must be shorter than SUN_LEN`，不指出是哪个路径，这时把 `ALADUO_RUNTIME_DIR` 改短。

脚本要改的地方有两处：创建 job 的 `job.create` 已删除，调用得到 `-32601`，创建 job 改由会话里的 ManageJob 完成；`ALADUO_PORT` 设为空字符串时 daemon 以解析错误退出，v0.9.1 会监听一个随机端口。方法全集见 KERNEL 附录 A.2。

`/healthz` 与 `/readyz` 的用途不同：前者只说明网络线程在应答，后者还要由写数据的线程实际打开当天的事件日志，写不了时返回 503。监控存活用前者，监控"能不能处理消息"用后者。

Dashboard 在 `http://localhost:20233/dashboard`，是包内的单文件页面，只调用上面七个只读方法，没有构建步骤和额外端口。

**远程分享 dashboard。** `duoduo dashboard share [--ttl <分钟>] [--max-viewers <n>]` 打开 owner 分享，加 `--public` 打开 public 分享；`--status` 列出每个分享的到期时间与观看人数，`--stop` 结束全部，`--stop --owner` 或 `--stop --public` 只结束一种（`"dashboard.share_status"`（`cli:runDashboardSubcommand`））。每个分享打印三个链接和一个 6 位 PIN，技能要求链接与 PIN 分两条消息发送。owner 链接能看到本机 dashboard 能看到的内容，包括消息正文，只应发给 owner；public 链接只看到用假名显示的会话与活动。同时观看人数默认 owner 2、public 20，默认 60 分钟到期，连续 5 次 PIN 错误或 daemon 重启都会结束分享。宿主上的 tailcat 必须恰好是 v0.8.0（`"v0.8.0"`（`kernel::daemon::shares::Controller::begin`））。删除远程监听器不影响这项功能（confirmed，实测，场景 `17-share`，用一个假的 tailcat；真实隧道未测）。

---

## 5 日常运维命令

日常运维全部经 `duoduo` 命令完成。会改变运行中系统的两个操作是重启 daemon 与升级，两者都应该带理由：理由会告诉受影响的会话，没有理由的会话只能猜测自己为什么被打断。

### 5.1 命令一览

下表是 v0.10.1 的命令。v0.10.1 删除了 `duoduo prompts` 与 `duoduo memory entity-lint`（confirmed，两版 cli 对照）。`duoduo memory` 不在顶层帮助里，但 cli 会分派它。

| 命令 | 用途 |
|------|------|
| `duoduo onboard` | 首次配置，只写配置文件后退出（§2.1） |
| `duoduo [chat]` | 在终端里对话，这就是 stdio 渠道，cli 自带（§6） |
| `duoduo console [-n <name>]` | v0.10.0 新增：查看并操作本机全部会话的终端控制台（§5.7） |
| `duoduo daemon start\|stop\|restart\|status\|config\|logs` | daemon 生命周期与诊断（`cli:runDaemonCommand (Eye)`）。`daemon token new` 已删除，执行它得到 `Unknown daemon command` |
| `duoduo daemon uninstall` | 只在 macOS 上提供：卸载 launchd 服务并删除 plist |
| `duoduo upgrade [version] [--wake …]`、`duoduo --version` | 升级（§5.3）；`--version` 直接读包自身的 `package.json`，不需要 daemon |
| `duoduo session list\|alias\|notify\|wake\|compact\|model\|effort\|config\|archive` | 会话操作（`cli:runSessionSubcommand (oee)`），见表后说明 |
| `duoduo job list\|read\|archive\|interrupt\|reschedule` | job 处置（§5.4，`cli:runJobSubcommand (Dge)`） |
| `duoduo usage quota [--json]` | v0.10.0 新增：按引擎打印订阅额度各窗口的已用比例与重置时间，Claude 另列各会话的费用份额（`cli:runUsageSubcommand (kge)`）。数字来自引擎自己的报告，只有 Claude 与 Codex 会报告；还没有报告时打印 `No quota reports found.` |
| `duoduo memory check\|reclaim\|board-lint\|node-lint` | 测量记忆树并向分区收件箱投递任务单；`reclaim` 删除陈旧的孤立节点（§5.5，`cli:runMemoryCommand (gbe)`） |
| `duoduo spine cat\|show` | 读事件日志；v0.10.1 起 `cat --type notify.delivery` 打印已送达通知的正文，包括飞书提问卡片的回答（`--type notify.delivery prints the text of delivered`（`cli:spineHelpText`）；`cli:parseSpineArgs (_z)`、`cli:executeSpine (pz)`；§5.6） |
| `duoduo channel install\|list`、`duoduo channel <kind> start\|stop\|status\|logs\|doctor`、`duoduo channel <kind> <适配器声明的动词>` | 渠道适配器的安装、生命周期与适配器自带的命令（§6） |
| `duoduo channel cli send --text … [--option …]` | v0.10.0 新增：会话向控制台的操作员发消息或提问；只能在会话里执行，`cli` 渠道没有别的动词（`cli:isCliChannelSendCommand (Kq)`、`cli:renderCliChannelVerbError (Qq)`） |
| `duoduo dashboard share …` | 临时分享 dashboard（§4 末尾，`cli:runDashboardSubcommand (wge)`） |

四条会话命令有需要记住的规则：

- **`session archive` 只归档会话，不再移走聊天的设置。** 项目目录、引擎和提及规则留在原处，下一条消息在同一个聊天里开始新的引擎会话；空闲但引擎进程还在的会话可以直接归档，正在执行、有未读消息的会话和主会话被拒绝（confirmed，实测，场景 `13-archive`）。v0.9.1 会把描述文件一起移走，并拒绝引擎进程还在的会话。要解除飞书聊天的绑定，用 `duoduo-channel-admin` 技能的重置脚本，技能要与 duoduo 一起更新（CHANGELOG）。
- **`session alias <session_key> main --move`** 把一个渠道会话设为主会话，`--clear` 去掉别名。在会话内部只有当前主会话可以改（`" Inside a session only the current main may change it."`（`cli:sessionHelpText`）），所以要在 daemon 进程树之外的终端里执行。`session list` 有主会话时多出 `MAIN` 列；两个会话同叫 `main` 时 `daemon status` 多打印一行说明，两者都不算主会话。
- **`session notify` 在会话里执行时以该会话的身份发送**，因为 cli 把 `ALADUO_CALLER_SESSION` 交给 daemon；在会话之外的 shell 里按 `--source` 标签发送。会话结束后仍留着的 shell 里这个变量已经失效，会报 `unknown_caller`，执行 `unset ALADUO_CALLER_SESSION` 后重发。
- **`session config`** 的值由 daemon 校验，cli 只检查参数个数、数字与非空；直接编辑文件不经过这层校验。

### 5.2 重启 daemon

改了 `.env` 或全局环境后要重启，因为 daemon 不热加载启动时读取的设置。重启应该用 `duoduo daemon restart -r "<改了什么>" [--wake <会话或别名>]`：`-r` 的理由会告诉跨越重启的渠道会话，`--wake` 指定的会话会收到一条通知并开始新的一轮。被打断的会话不会自己重做那一轮，只有邮箱里还有消息的会话和被 `--wake` 点名的会话会自己开始（confirmed，实测，场景 `24-restart`）。

从 daemon 派生的会话里执行重启时必须带 `-r`，否则 cli 拒绝执行（`refusing to restart the daemon without --reason`（`cli:reasonlessRestartRefusal`））。cli 沿父进程链查找 daemon 来判断自己是否在会话里（`cli:isDescendantOfPid (VE)`）；`ps` 不可用、或进程被 nohup 包过时判断不出来，就按人工调用放行。

理由与唤醒目标经文件 `var/daemon-restart-reason.json` 交给新 daemon。cli 先确认要启动的内核可执行文件存在，再写这个文件，最后停旧 daemon，所以缺内核包时旧 daemon 继续运行，也不留下文件（`cli:restartDaemonWithReason (ER)`）。新 daemon 启动时读走并删除它，不看里面的时间；下一次启动的 daemon 会读走当时留在那里的任何这个文件（confirmed，实测，场景 `11-kill-recover`；KERNEL 6.6）。`-r` 与 `--wake` 不在 `duoduo daemon --help` 的用法行里。

**Linux** 上，cli 停掉旧进程，清理 v0.9 遗留的锁，再以 `duoduo-kernel daemon --host --init --package-root <主包目录>` 派生新进程（`cli:startDaemonAsDetachedProcess (IZ)`、`"daemon", "--host", "--init", "--package-root"`（`cli:initDaemonSupervisorModule`）），然后等健康检查通过；start、status、stop 与带理由或不带理由的 restart 都已实测（confirmed，实测，cli 直接启动）。启动失败时 cli 只报 `daemon start timed out waiting for health checks`，原因在 `duoduo daemon logs` 的最后几行。

**macOS** 上，daemon 是用户级 launchd 服务，标签 `ai.openduo.daemon`，plist 设了 `KeepAlive`，进程退出后 launchd 会再启动它。`daemon restart` 按已安装的 plist 分四种情形（confirmed，静态阅读 `cli:resolvePlistReloadForRestart (rL)`、`cli:restartDaemonWithReason (ER)`；macOS 上未运行）：

| 已安装的 plist | `duoduo daemon restart` 做什么 |
|---|---|
| 服务已加载，plist 已直接启动内核 | 执行 `launchctl kickstart -k`，不重写 plist，环境变量保持 plist 里的旧值 |
| 服务已加载，plist 仍用 node 启动 `daemon.js`（v0.9 写下的），或设置了 `ALADUO_RUST_DAEMON` | 只把启动参数换成启动器与内核，重新加载服务，环境变量原样保留 |
| 服务已加载，plist 里的内核路径在 npm 的安装目录下，但不是当前内核包的路径（npm 挪动了内核包） | 换成当前内核的路径，重新加载服务。v0.10.1 新增（`cli:isPackagedKernelPath (DZ)`）；v0.10.0 在这里拒绝启动，或继续运行旧内核（CHANGELOG） |
| 服务未加载，plist 已直接启动内核，没有设置 `ALADUO_RUST_DAEMON` | 拒绝，报 `Native launchd job is unloaded.`（`cli:resolvePlistReloadForRestart`）；改用 `duoduo daemon start` |

健康检查超时的 macOS 重启不删除原因文件，daemon 起来之后仍会送达 `--wake`；其他情形的失败会丢弃它，cli 打印 `--wake was dropped` 并给出手工补发的命令（`cli:restartWakeReport (_ye)`）。装了可选包 `@openduo/duoduo-launcher-darwin` 时，launchd 经 DuoDuo.app 里的启动器启动内核，macOS 的隐私提示与"完全磁盘访问"列表里显示的是 DuoDuo；`daemon status` 的 `launcher:` 一行给出启动器路径，没有时为 `none (launchd starts the kernel directly)`。`daemon start` 可以经 SSH 执行，但要有人登录着这台 Mac 的桌面。由于标签对每个用户固定，在 macOS 上用改过的 `HOME` 运行 `duoduo daemon start|stop|restart` 仍会操作本机真实的 daemon。

`duoduo daemon logs [--lines N]` 显示最后 N 行，默认 200 行，并先打印所读的文件：Linux 上是 `run/daemon-supervisor.log`（confirmed，实测），macOS 上是 launchd 写的 `run/daemon.stderr.log`（confirmed，静态阅读，未在 macOS 上实测）。按平台选文件的是 `cli:resolveDaemonLogFilePath (gR)`，macOS 一支返回 `daemonStderrLogPath`（`cli:resolveDaemonLogFilePath`）；取末尾若干行的是 `cli:readDaemonLogTail (uL)`。日志文件不轮转。

### 5.3 升级与刷新分区提示词

`duoduo upgrade [version] [--wake <会话或别名>]` 优于手工 `npm install -g` 加重启，因为它把新版本装进当前命令所在的位置，同时处理渠道包、重启理由和会话唤醒。

#### 从 v0.10.0 升级到 v0.10.1

以下按 CHANGELOG 整理，另注的除外：

1. Node 低于 22.19 的主机上，v0.10.0 的 cli 无法运行，先手工安装 `npm install -g @openduo/duoduo@0.10.1 @openduo/protocol@0.10.1`，再执行 `duoduo daemon restart -r "upgrade to 0.10.1"`；其他主机用 `duoduo upgrade`。
2. 飞书渠道包升到 0.10.1，ACP 渠道包升到 0.8.6，重启每个渠道实例。macOS 启动器包仍是 0.1.0。
3. 重装技能，再手工删除已退役的 `duoduo-loop`、`duoduo-pipeline`、`smart-compaction`；重装不会删除它们。
4. 检查有没有脚本或提示词依赖 `/loop` 或 `duoduo prompts`，两者都已取消。
5. 分区提示词不随升级替换。这一版重写了 `gradient-distiller` 与 `intuition-weaver`，也改了 `pattern-tracker` 与总纲；要用新版，按下文"刷新分区提示词"操作。

升级后仍要防备的是以 root 运行时 Claude 会话不回复的问题，v0.10.1 没有修复它（§5.8）。

#### 从 v0.9.1 升级到 v0.10.0

直接升到 v0.10.1 的主机，下面各项同样适用，渠道包版本以上一段为准。


升级前逐项核对，任何一项不满足就先处理或留在 v0.9.1：

1. **平台与安装方式**：§1 列出的平台；npm 没有关闭 optional dependencies。
2. **起点版本不低于 0.8.0。** 更早的安装要先升到 v0.9.0 并启动一次，由它完成旧数据的迁移（CHANGELOG）。
3. **pi**：用 pi 的主机先装好 `pi`，以 daemon 的用户和 daemon 的 `PATH` 执行 `pi --version` 要成功；否则已有的 pi 会话全部拒绝执行。
4. **远程客户端**：有没有机器经 `ALADUO_REMOTE_PORT` 管理这台主机，升级后它们连不上；飞书等本机渠道与 dashboard 分享不受影响。
5. **运行用户**：daemon 若以 root 运行，要么改用普通用户，要么在 daemon 的环境里设置 `IS_SANDBOX=1`（§5.8）。
6. **agy**：渠道配置里没有 `prompt_mode: override` 与 agy 同时出现。用 `grep -rnE '^ *prompt_mode: *"?override' ~/aladuo/config ~/.aladuo/var/channels` 列出要核对的文件。
7. **模型**：想保持原来的 Opus、Sonnet 与推理力度，就先在配置里写明（§2.3）；经代理访问 Claude 的主机检查代理是否依赖 `x-api-key`（§2.2）。
8. **调用控制面的脚本**：不再有 `job.create`；读 `system.config` 的 `sdk_debug` 与 `log_*` 字段的程序要改；`job.interrupt` 对没有在运行的 job 返回 `not_found` 而不是 `idle`。

然后执行 `duoduo upgrade`。daemon 与飞书渠道要一起升到 0.10.0；ACP 渠道包仍是 0.8.5，macOS 启动器包仍是 0.1.0。升级之后：

- 用 `duoduo daemon status` 确认 `healthy: yes` 与 `version: 0.10.0`，用 `duoduo channel list` 确认渠道版本。不要只看升级命令的退出码，因为这一次执行的是 v0.9 的 cli 代码。
- macOS 上再执行一次 `duoduo daemon restart -r "start the kernel directly"`：由 v0.9 的 cli 执行的升级让 launchd 继续经 node 启动 daemon，用新 cli 重启一次才改成直接启动内核（CHANGELOG；与 §5.2 的第二种情形一致）。此前把隐私授权给 node 的，要给 DuoDuo 再授予一次。
- 更新技能：`npx -y skills add https://github.com/openduo/duoduo --global --all`。
- 记忆板里有独立成段的 HTML 注释时，已有历史的会话会多收到一次"记忆板已更新"的提示，不影响内容（confirmed，实测，场景 `26-upgrade`）。

正在进行的一轮不会因升级丢失：v0.9.1 在一轮进行中被强制结束，v0.10.0 在同一目录启动后，用原来的引擎会话 id 重新执行了它（confirmed，实测，一次性运行，KERNEL 5.5）。升级不改变数据格式，所以失败时可以装回 0.9.1：先停掉新 daemon，再执行 `npm install -g @openduo/duoduo@0.9.1` 和 `duoduo daemon start`（步骤来自上游 playbook；v0.10.0 新建的数据目录能被 v0.9.1 正常启动，confirmed，实测，cli 直接启动；带有会话和 job 的目录回退没有实测）。

#### 升级命令的执行顺序

以下是 v0.10.0 的 cli 执行升级时的顺序，从 v0.10.0 往后的升级适用（confirmed，静态阅读 `cli:runUpgradeCommand (hye)`）：

1. cli 是 daemon 进程的后代时，把升级交给一个脱离会话的子进程，进度写进 `<runDir>/upgrade.log`，因为升级触发的重启会结束会话里的 cli 进程。
2. 判断 daemon 是否在运行（v0.9.1 在安装之后才判断），再执行 `npm install -g @openduo/duoduo@<版本>`，并提醒刷新技能。版本参数只接受版本号或 dist-tag（`Installing from a path, URL or git remote is not supported here.`（`cli:parseUpgradeArgs`））。
3. 对每个已安装的渠道包查询最新版本，需要升级的先安装，再停掉其中正在运行的默认实例和具名实例（`cli:runUpgradeChannelPhase (Sye)`）。
4. 以 `upgraded @openduo/duoduo to <版本>` 为理由重启 daemon；原本没有运行的不重启。
5. 重新启动第 3 步停掉的渠道，原先没在运行的保持停止（`left stopped (was not running before the upgrade)`（`cli:runUpgradeChannelPhase`））。
6. 再查一次健康状态。升级前在运行的 daemon 此时不健康，就报 `but could not confirm daemon health`（`cli:runUpgradeCommand`），以退出码 1 结束，不投递 `--wake`；重启那一步已经报告健康检查超时的除外，那时退出码是 0，要自己用 `daemon status` 确认。
7. 投递 `--wake` 的通知（`cli:notifyRestartWakeTargets (lL)`）。

手工等价步骤是 `npm i -g @openduo/duoduo@latest` 后 `duoduo daemon restart -r "<改了什么>"`，但它不升级渠道包。在 systemd 单元托管的 Linux 主机上，升级之后还要执行一次 `systemctl --user restart duoduo`（§7.7）。

#### 从更早的版本升级

跨过下列版本时，另有各自要核对的旧配置。每一项的命令在 `duoduo-admin` 技能的 `references/upgrade-playbook.md` 里，完整变更见上游 CHANGELOG。

| 跨过的版本 | 升级前要核对什么 | 不核对的后果 |
|---|---|---|
| v0.8.4 | 所有写下的 `runtime` 值，包括 `.env` 的 `ALADUO_DEFAULT_RUNTIME`、`config/`、`var/channels/`、`var/jobs/active/` 与分区。写错的值改成会话一直实际在用的引擎，不一定是 `claude` | 默认值写错时 daemon 不启动；渠道每一轮被拒绝，job 失败，分区不运行 |
| v0.8.5 | job 的 `cwd_rel` 是否借 `..` 指向工作区之外 | 这个 job 读不出来，扫描器不再调度它 |
| v0.8.7 | 无须核对；从这一版起有主会话与角色文本 | 每个会话的系统提示变一次，引擎进程重启一次 |
| v0.8.9、v0.8.10 | 飞书准入策略 `FEISHU_DM_POLICY` 与 `FEISHU_GROUP_POLICY`。没写时，默认实例按 `open`，具名实例按 `allowlist` | 默认实例可能回复任何人；具名实例可能不回复任何未列出的群 |
| v0.8.10 | `---js` 形式的 front matter；分享 dashboard 用的 tailcat 要换成 v0.8.0 | 带 `---js` 的文件被当作写错的文件；分享被拒绝 |
| v0.9.1 | 每个要运行的分区都写了 `schedule.cooldown_ticks`（`grep -L '^ *cooldown_ticks:' ~/aladuo/subconscious/*/CLAUDE.md` 列出没写的）；`.env` 里已有的 `FEISHU_GROUP_CMD_USERS`、`FEISHU_LOCALE`、`FEISHU_STREAMING_CARD`、`FEISHU_REACTION_NOTIFICATIONS` 从这一版起生效 | 没写的分区从不运行；飞书渠道的表现可能改变 |

#### 刷新分区提示词

升级不会更新内核目录里已有的分区提示词（§3.1）。要用新版提示词，按 `duoduo-runtime-admin` 技能的 `references/subconscious-refresh.md` 显式刷新：流程要求内核目录的 git 工作区干净，先展示差异再覆盖；只覆盖上游存在的文件，保留自建的分区；对分区 `CLAUDE.md` 保留调过的 `schedule:` 与 `runtime:`、`model:`、`effort:` 键，正文与 `contract:` 段取上游版本；最后以 `subconscious: refresh to <target-tag>` 提交一次，出问题时 `git revert` 这次提交。刷新后不需要重启，分区在下一次心跳重新读取提示词。v0.10.0 的出厂提示词与 v0.9.1 相同；v0.10.1 重写了其中三份和总纲，两个主要分区的时长上限从 35 分钟改为 74 分钟，所以升到 v0.10.1 后需要刷新才用得上（confirmed，包内文件对照）。旧提示词声明的已取消任务单种类不影响使用（CHANGELOG）。

不刷新的后果由契约过滤决定：分区 `CLAUDE.md` 的 `contract:` 段声明它接收哪些记忆检查任务单，daemon 只投递它列出的种类；没有声明的分区只在 `ALADUO_EXP_MEMORY_CHECK` 打开时收到任务单（confirmed，实测，场景 `46-forget`）。`duoduo daemon status` 列出每个分区的契约状态。

### 5.4 job 处置

job 的归档、打断和改期只经 cli 与对应的 RPC 提供，会话里的 ManageJob 工具只能创建、列出和读取；创建 job 只剩 ManageJob，或直接写一个合法的 job 文件。派发入口是 `cli:runJobSubcommand (Dge)`，参数解析是 `cli:parseJobCli (jq)`。三个动作各有一条需要注意的规则：

- **`interrupt` 必须写理由。** 缺 `-r` 时报 `error: duoduo job interrupt requires -r "<reason>"`（`cli:parseJobCli`），理由在这个 job 下一次运行时告诉它。引擎已经开始工作的一次性 job 被打断后，从 v0.10.0 起一律归档、不再重跑，即使还有没读到的通知；没读到的通知退回发出它的会话。引擎还没有任何输出就被打断的一次性 job 留在 `active/`，daemon 重启后会再次运行，要它不再运行就执行 `duoduo job archive`。打断一个没有在运行的 job 得到 `not_found`，这只说明没有正在进行的运行，不说明 job 不存在（confirmed，实测，场景 `42-job-control`）。
- **`archive` 不删除任何东西。** 它停止之后的调度，正在进行的运行照常结束，文件移到 `var/jobs/archive/`（`Nothing is deleted: an archived job's files move to var/jobs/archive/.`（`cli:jobHelp`））。
- **`reschedule` 只额外触发一次**，不改变 job 原来的调度规则。

没有 owner、又没有主会话的 job 失败时，v0.10.0 只写一条 `job.fail` 事件，不通知任何人，日志里也没有警告；v0.9.1 会写一条 "job outcome undeliverable"。所以排查"结果去了哪里"时，用 `duoduo spine cat` 查事件日志（confirmed，实测，场景 `41-job-lifecycle`）。

### 5.5 心跳、后台分区与记忆检查

心跳间隔由 `ALADUO_CADENCE_INTERVAL_MS` 设置，默认 37 分钟；小于 1000 的值被忽略，而 `system.status` 仍报告写入的值。v0.10.1 起，一个分区连续失败两次时主会话会收到一条通知（confirmed，实测，KERNEL 16.5）。`duoduo daemon status` 打印最近一次心跳的时间与间隔、当前一轮轮转表的完成情况、记忆检查的开关和每个分区的契约状态。

`duoduo memory check` 测量记忆板、节点和孤立节点，默认按每类问题向目标分区投递最严重的一张任务单，`--dry-run` 只测量；两个 `*-lint` 子命令默认只读，加 `--notify` 才投递。

**v0.10 的 daemon 不再自动删除孤立的记忆节点，v0.10.1 仍是如此。** `ALADUO_EXP_MEMORY_CHECK` 与 `ALADUO_EXP_MEMORY_FORGET` 都打开时，v0.9.1 在下一次心跳删掉符合条件的文件，v0.10.0 一个也不删，而 `daemon status` 仍显示 `forget=on`（confirmed，实测，场景 `46-forget`；KERNEL 12.2）。上游技能 `runtime-settings.md` 现在写明这个开关自 0.10 起没有作用。需要清理时定期手工执行：

```bash
duoduo memory reclaim --tag=<说明> --dry-run   # 先看清单
duoduo memory reclaim --tag=<说明>             # 删除
```

`reclaim` 只删除 git 已跟踪、从记忆板不可达、没有被链接、48 小时未修改的文件，并且只删产出它的分区能收到提醒的那些；报告里写着 "spared (producing partition not warnable)" 的，加上环境变量 `ALADUO_EXP_MEMORY_CHECK=1` 再执行一次才会删除（confirmed，实测，场景 `46-forget`）。它不提交，由 `memory-committer` 分区在之后的运行里提交；提交之前可用 `git checkout HEAD -- memory/<路径>` 恢复，之后从提交历史恢复。

### 5.6 读事件日志

读事件日志要用 `duoduo spine cat …`（按条件筛选的对话记录）与 `duoduo spine show <event-id>`（一条完整事件），不要直接打开分片文件，因为一行工具结果可能超过 1 MB；shell 的 `grep -l` 只用来定位哪个分片提到了某个内容。后台分区总纲对分区会话规定了同样的做法。

### 5.7 操作员终端与运维技能

`duoduo console` 用来在 daemon 所在的主机上查看和操作所有会话：切换会话、旁观并留言，查看 job、历史、提示词、记忆板与用量，回答会话提出的问题。它直接连接 unix socket，所以只能管理本机的 daemon，从别的机器用要经 SSH（`ssh -t <主机> duoduo console`）；它不启动 daemon，也不读 `ALADUO_DAEMON_URL`。输入或输出不是终端、或 `ALADUO_CLI_PLAIN` 为非空值时，它按一行输入一轮的方式工作，适合脚本。console 是给人用的，自动化用 `duoduo session …` 与 `duoduo job …`（confirmed，实测，场景 `47-console`；界面说明见 `duoduo-admin` 技能的 `references/console.md`，机制见 KERNEL 第 14 节）。

会话用 `duoduo channel cli send` 给操作员留言，消息存在 `var/console-inbox/`，没有打开 console 时也不会丢；操作员的回答以通知形式回到提问的会话。

上游仓库另以 [skills.sh](https://skills.sh/) 安装器的形式发布运维技能，供任意 agent 使用，安装命令是 `npx -y skills add https://github.com/openduo/duoduo --global --all`。技能不随 npm 包升级，升级 duoduo 之后要重装。

| 技能 | 范围 |
|------|------|
| `duoduo-admin` | host 模式总入口：解释工作方式、查看配置与路径、升级 duoduo、操作员终端 |
| `duoduo-runtime-admin` | daemon 设置、诊断与日志；引擎选择；刷新分区提示词；`memory`、`session`、`job`、`spine` 命令；主会话；job 写法；空闲自动压缩；usage 账本清理；第三方模型的 model profile |
| `duoduo-channel-admin` | 渠道安装与生命周期、飞书设置、第二个飞书或 Lark 应用、把聊天转发给已有会话、ACP 编辑器集成、渠道描述文件 |
| `duoduo-ultra` | v0.10.1 新增：用几个带着当前对话的 job 分头推进同一个目标 |
| `duoduo-tether` | 经 tether 渠道把 owner 的其他 AI 助手接入 duoduo，或把另一台主机上的 duoduo 以只收发邮件的方式连进来（要求批准方的渠道包和接入方的 `duoduo-tether` 命令都不低于 0.3.0，两边的 duoduo 都不低于 0.10.0）；owner 用 passkey 批准每个连接，并选择给全部权限还是只给邮件；包括公网与 tailnet 内两类接入路线、邮件委派与撤销 |
| `duoduo-ambient` | 经 ambient 渠道让 owner 从 iPhone 应用「多多随身」和刷了 pocket 固件的硬件与 duoduo 对话；每台设备单独配对，用 `duoduo channel ambient device add\|list\|revoke` 管理 |

### 5.8 排错

先运行 `duoduo daemon status` 与 `duoduo daemon logs --lines 50`；daemon 健康而某个会话不回复时，再看该会话的状态和引擎本身。v0.10.0 相对 v0.9.1 少了几处诊断信息，下面按现象列出查找位置。

**Claude 会话收到消息却不回复，日志也没有异常。** 最可能的原因是 Claude Code 一启动就退出。这种情形 v0.9.1 会把错误回复给用户，v0.10.0 与 v0.10.1 都不回复，也不写日志、事件和 `last_error`（confirmed，实测，场景 `36-claude-start-failure`；KERNEL 7.5）。按以下步骤处理：

1. 以运行 daemon 的同一用户启动一次随包的 Claude Code，看它打印什么。全局安装时，路径是 `$(npm root -g)/@openduo/duoduo/node_modules/@anthropic-ai/claude-agent-sdk-<平台>/claude`，`<平台>` 例如 `linux-x64`（confirmed，实测安装；用别的方式安装时用 `find` 在 `node_modules` 里找这个包）；设置了 `CLAUDE_CODE_EXECUTABLE` 的，用它指定的那一份。要加上 daemon 使用的参数 `--permission-mode=bypassPermissions`，例如 `<claude 的路径> -p "hi" --permission-mode=bypassPermissions`。
2. 如果它打印 `cannot be used with root/sudo privileges`，就改用普通用户运行 daemon；确实在容器这类隔离环境里以 root 运行的，在 daemon 的环境（`.env` 或 systemd 单元）里设置 `IS_SANDBOX=1` 后重启。以 root 运行会这样失败、设置后不再因此退出，都实测过，写在 `.env` 里同样有效（后两点是一次性运行）。
3. 修好之后重发一条消息，或重启 daemon。原来的消息还在邮箱里，只修好原因不会触发它。

同样属于 Claude 的还有：Claude Code 正在等 daemon 答复时退出，也可能不回复，取决于两件事的先后，但会话的 `state.json` 里有 `last_error`。

| 现象 | 查什么 | 处理 |
|---|---|---|
| agy 渠道不回复（只在 v0.10.0；v0.10.1 会回复拒绝说明） | 会话 `state.json` 的 `last_error`；日志里的 `"Unable to run foreground turn: {}"`（`kernel::daemon::foreground::Session::progress`） | 删去该渠道配置里的 `prompt_mode: override` |
| 引擎中途崩溃，回复里只有退出码 | v0.10.0 不把引擎的错误输出写进回复和日志；v0.10.1 对 Claude 恢复了这部分内容（confirmed，实测，KERNEL 16.3） | 升级，或手工运行该引擎重现 |
| `daemon start` 报健康检查超时 | `duoduo daemon logs --lines 5` 的末行就是退出原因 | 常见的有 `ALADUO_DEFAULT_RUNTIME` 写错、端口被占用、socket 路径过长、写锁被占用；末行不是错误时，检查有没有不应答 `--version` 的引擎命令（§2.3） |
| 末行是 `Runtime lock already held or unrecognized` | `run/locks/daemon-writer.json` 与 `run/daemon.sock`；用 `ps` 确认锁里的 pid | 有 daemon 在运行就不要动；确认没有 daemon、也没有服务管理器会启动它之后，删除这两个文件再启动 |
| 容器里被强制结束的 v0.9 daemon 总也清不掉 | 容器的 1 号进程不回收子进程时，死掉的 daemon 是僵尸进程，cli 认为它还活着，不清理锁，内核随即拒绝启动（confirmed，实测，cli 直接启动：有回收子进程的 1 号进程时同样步骤成功） | 用 `docker run --init` 之类的方式提供会回收子进程的 1 号进程，或按上一行手工删除 |
| 日志突然出现 `No such file or directory`，daemon 退出 | 有人删除或替换了 `run/locks` | 重新启动 daemon，不要在运行时动这个目录 |
| pi 不在可选列表里 | 以 daemon 的 `PATH` 执行 `pi --version` | 安装 `pi` 或补全 `PATH`，重启后才会出现在列表里 |
| `ALADUO_LOG_LEVEL=info` 之外看不到引擎可用性 | 默认级别是 warn | 设为 info 后重启 |

---

## 6 渠道适配器的安装与运维

渠道适配器是 daemon 之外的独立进程，由 cli 安装和启停，v0.10.0 起仍是 JavaScript，仍由 node 运行；daemon 与 launchd 都不负责在它退出后重启它。stdio 渠道就是 cli 自带的 `duoduo chat`；飞书与 ACP 各以独立 npm 包安装（`@openduo/channel-feishu`、`@openduo/channel-acp`），再用 `duoduo channel <kind> start` 启动。适配器的协议与飞书的实现细节见 INTERNALS 第 9 节，面向产品的说明见 GUIDE 2.6。

```bash
duoduo channel install @openduo/channel-feishu   # 或 @openduo/channel-acp
duoduo channel feishu start                       # 或 duoduo channel acp start
```

**安装。**`duoduo channel install` 接受 npm 包名，或带 `--from-path` 的本地 `.tgz` 包；看起来是本地路径的参数不带 `--from-path` 时被拒绝，因为本地包安装后会运行其中的任意代码（cli 提示原文 "Local-tarball installs run arbitrary code"；`cli:isInstallTargetFilePath (nye)` 按 `.`、`/`、`~` 开头或 `.tgz` 结尾识别路径，confirmed）。其余参数一律交给 `npm pack` 解析；技能文档不建议用 GitHub 地址安装，本文未实测 git 规格能否装成。适配器装在运行时目录下的 `plugins/channels/<kind>/`（默认 `~/.aladuo/plugins/channels/<kind>/`，只能随 `ALADUO_RUNTIME_DIR` 移动）；安装时还把适配器包自带的 `config/` 文件复制进内核的 `config/`，只补缺失、不覆盖（未证实推测，cli 函数无真名，见 INTERNALS 9.1、9.3）。README 的包列表（Packages 表）是 `@openduo/duoduo`（核心运行时与 cli）、`@openduo/channel-feishu`（飞书与 Lark 适配器）和 `@openduo/protocol`（零依赖的共享 RPC 类型）；README 的可用渠道列表除 `@openduo/channel-feishu` 外还列出 `@openduo/channel-ambient`（ambient 渠道，源码在 `openduo/ambient`）和 `@openduo/channel-tether`（tether 渠道，源码在 `openduo/tether`），分别由 `duoduo-ambient` 与 `duoduo-tether` 技能指导安装；`@openduo/channel-acp` 由 `duoduo-channel-admin` 技能的 `references/acp.md` 说明，用于 Zed、Cursor 等支持 ACP 的编辑器。

**生命周期。**`install` 只写磁盘：它把新包写入并原子替换，不停止、不重启正在运行的适配器进程，运行中的进程继续使用旧代码，直到执行 `duoduo channel <kind> stop` 再 `start`（技能原文 `references/channel-lifecycle.md`）。cli 没有 `restart` 子命令；`doctor` 要求适配器先停止（`Cannot run doctor while … is running`，cli bundle 字符串）。cli 用 `process.execPath` 以 detached 方式启动适配器进程，pid 写在适配器目录的 `run/pid.json`，输出追加到 `run/plugin.log`（未证实推测：静态阅读 cli bundle，这组管理函数没有真名，见 INTERNALS 9.1）。`duoduo upgrade` 只重启它升级过的渠道（§5.3）；daemon 重启后，适配器要自己重新连接，升级命令的告警文字也写明 daemon 重启可能断开渠道连接（`The daemon restart may still drop its connection`（`cli:runUpgradeChannelPhase`））。

**适配器自带的命令。**适配器包可以在 `package.json` 的 `aladuo.channel.verbs` 里声明额外的动词，`duoduo channel <kind> <动词>` 遇到不是内置动作的动词时，只在已安装的适配器声明过它时才执行（`(_.manifest.verbs ?? []).includes(n)`（`cli:runDeclaredChannelVerb`）），否则仍报 `Unknown channel action`；适配器没有安装时，cli 说明什么也没做并给出安装命令（`is not installed here, so duoduo channel`（`cli:renderChannelNotInstalled`）），以退出码 1 结束（confirmed）。`duoduo channel <kind> status` 打印运行状态之后，若适配器声明了 `status` 动词，也执行它（未证实推测，渠道命令的分派函数无真名）。动词由 cli 在前台运行：用 `process.execPath` 以适配器入口加动词为参数派生子进程、继承终端输入输出，环境与 `start` 相同（基础变量、daemon 连接变量与 envAllowlist），cli 判断自己在会话里时再加 `ALADUO_CALLER_IN_SESSION=1`，适配器据此限制会话里能做的事（未证实推测，执行动词的 cli 函数无真名；`inSession: await s()`（`cli:runDeclaredChannelVerb`）只表明是否在会话里由调用方传入）。帮助文本的用法行仍只列 `start|stop|status|logs|doctor`，可用的动词要看适配器自己的说明。目前用到这个机制的是 tether 渠道（`@openduo/channel-tether`，2026-10-08 在 npm 上的最新版本是 0.2.1；技能要求经 `duoduo-tether` cli 接入的 agent 使用 0.2.1 及以上）：`duoduo-tether` 技能用 `duoduo channel tether passkey add|list`、`list`、`revoke <name>` 等动词管理 passkey 与已接入的助手，并写明 tether 的 `passkey add` 在已有助手接入后拒绝在会话里执行（技能原文）。上游技能把 `void` 引擎（§2.3）说明为给 tether 这类插件用的取值；这个包列在 README 的可用渠道列表里，但不在 Packages 表里，也不在本仓库的还原范围内。

**飞书的具名实例与转发（v0.8.7）。**以下内容来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-second-app.md` 与 `feishu-forward.md`），飞书渠道包不在本仓库的还原范围内。一个飞书渠道包可以同时运行多个应用：不带 `--instance` 的是默认实例，与此前的单应用部署相同；另一个应用（另一个租户，或国际版 Lark）是一个具名实例，一个实例对应一个进程，凭据放在 `~/.config/duoduo/feishu.<name>.env`（权限 0600，键名与 `~/.config/duoduo/.env` 相同），实例名进入该应用每个会话的会话键。具名实例从不认领主会话，也不继承默认应用的凭据；同一个人在两个应用里的 open_id 不同。秘钥由 owner 在自己的终端里写进文件，技能要求只用 `stat` 与 `grep -c` 核对，不打印文件。`duoduo channel feishu forward --chat <chat_id> --to <会话|main>` 把一个聊天交给已有的会话，`--clear` 收回：此后该聊天里@机器人的消息（私聊里是每一条）以通知的形式送到目标会话，聊天自己的会话不再被创建或唤醒，所有消息另记一份只追加的聊天记录供目标会话自己读；`--to` 给会话键或别名时只在设置时解析一次，给 `main` 时每次投递都重新解析，job 会话不能做目标。目标会话用 `duoduo channel feishu send --chat <chat_id> --reply-to <id|none> (--text <t> | --file <path>)` 以机器人身份回复，只有该聊天被转发到的会话或 owner 能在那里发送。`forward` 与 `send` 是飞书包声明的动词，cli 在执行前判断调用是否来自会话内部，并把结果交给适配器（`inSession: await s(),`（`cli:runDeclaredChannelVerb`）；飞书以外的渠道用通用判定，飞书用 `cli:defaultCallerVerdict (Sh)`，`e !== "feishu" ? await Mz()`（`cli:channelVerbInSession`））（confirmed：cli 侧；适配器据此怎样限制发送方，未证实推测）。

**向聊天里的人提问（v0.8.8）。**以下来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-forward.md` 的 "Ask someone in a chat" 一节）。会话需要聊天里的人选择、批准或回答才能继续时，用 `duoduo channel feishu ask [--instance <name>] --chat <chat_id> [--reply-to <id|none>] --who <@name|owner|anyone|ou_…> --question "<text>" --context "<text>|-" [--option "<label>"]... [--multi] [--text "<field label>"] [--expires <n><s|m|h|d>]` 发一张提问卡片，可以在转发给它的聊天里，也可以在它自己的聊天里。答案稍后以通知的形式回到提问的会话，带着 `--context`，所以提问后结束这一轮；`--context` 不显示在卡片上，答案可能几天后才来，那时上下文可能已被压缩，所以要写进回答之后需要的一切。`--who` 取 `@<name>`（聊天里出现过的名字）、`owner`（`FEISHU_BOT_OWNER`，缺省取 `FEISHU_ALLOW_FROM` 第一项）、`anyone` 或一个 open_id；问 owner 的卡片，以及名字对不上任何人或对上多个人的卡片，改发到 owner 与机器人的私聊，并附一行说明是哪个会话、哪个聊天。要求某一个人批准的事，技能要求用 `--who owner` 或那个人的 open_id（被转发聊天的聊天记录里的 `sender_open_id`），不用名字。第一个有效答案生效，卡片随即对所有人换成答案；问题在 14 天后不能再回答（飞书此后不再投递卡片点击），`--expires` 可以设得更短；问题不能撤回。在被转发的聊天里 `--reply-to m42` 让卡片引用那条消息，但不算回复它，那条消息仍要用 `send --reply-to m42` 回答。`ask` 从终端执行时被拒绝（答案必须回到一个会话；要从终端提问，让一个会话，比如主会话，去问），只有聊天的转发目标或聊天自己的会话能在那里提问。卡片下出现 "This answer was not delivered" 的回复，说明答案没能送回提问的会话（会话已归档、没人读，或 daemon 不可达），日志里有 `ask answer not delivered` 或 `ask answer notify failed`；这时要从一个有人读的会话重新提问。投递走 daemon 已有的 `session.notify`（INTERNALS 9.2，confirmed：feishu-gateway.js 字面量与调用结构）。

**在自己的聊天里 @ 别的机器人（v0.8.9）。**以下来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-forward.md` 的 "Message another bot or mention someone in your own chat" 一节），与 v0.8.9 `feishu-gateway.js` 的字面量一致（INTERNALS 9.2）。飞书只把新发出且 @ 了某个机器人的消息推给它，写在会话正常回复里的 @ 可能落在一张随这一轮不断更新的卡片里，对方机器人收不到。要叫另一个机器人，或可靠地提醒某个人，会话在自己的聊天里调用 `duoduo channel feishu send --instance <name> --chat <自己的 chat_id> --reply-to <om_…|none> --at <ou_…|名字> --text "…"`。另一个机器人发来的消息前面有一行渠道说明，给出它的 open_id、消息 id 和一条现成的 `send` 命令，用这些 id 回复；聊天里的人没有需要回答的内容时以 Skip 结束这一轮。一个人的消息 @ 了别的机器人时也有这样一行，给出那个机器人的 open_id 和一条 `--reply-to none` 的命令，这时照常回答这个人，要让机器人听到的部分用 `send` 发。在自己的聊天里，`--reply-to` 取渠道显示过的飞书消息 id（`om_…`），必须是这个聊天的消息，`none` 不引用任何消息；`--at` 可以重复，取 open_id 或这个聊天里出现过的名字（自己的聊天按实例这次启动以来见过的人，被转发的聊天按聊天记录，后者跨重启保留），找不到或对上多人时被拒绝，只能与 `--text` 一起用。被另一个机器人唤醒的一轮不显示进度卡和流式卡片，只有输入中的表情回应；这种 `send` 发出的内容不写进聊天记录（v0.9.1 起有自己会话的群也有聊天记录，见下段；私聊没有）。被拒绝时的错误码：不是转发给调用方、也不是调用方自己的聊天时为 `not_chat_session`；`om_…` 不属于这个聊天或读不到时为 `bad_reply_to`；名字对不上时为 `bad_at`。

**有自己会话的群改读聊天记录（v0.9.1）。**以下来自 CHANGELOG 与上游技能原文（`feishu-forward.md` 的 "A group with its own session" 一段），飞书渠道包不在本仓库的还原范围内。群里的每条消息，不论是否 @ 了机器人，都按到达顺序追加进这个群的聊天记录文件（imlog），文件不轮转；@ 唤醒会话时，这一轮只带唤醒它的那条消息，前面加一段渠道说明，给出聊天记录的路径和未读范围（上一次唤醒之后到达的消息，第一次唤醒时是此前的全部），未读消息不再贴进这一轮，由会话按需从聊天记录里读。关掉 `require_mention` 的群没有这段说明，但聊天记录照样写。机器人自己的回复不写进聊天记录。此前的版本另有一个群上下文存储，把未读消息直接贴进这一轮，它留下的文件不会被清理。按 CHANGELOG，@ 之前刚发的文件不再丢失，卡片消息在群和私聊里都不再被当作命令。

**飞书渠道 0.10.0。**以下来自 CHANGELOG 与上游技能原文，飞书渠道包不在本仓库的还原范围内，另注的除外。它要与 daemon 一起升级。人的消息加入正在进行的一轮时，会话可以立即用 `duoduo channel feishu send` 回答，再继续手上的工作；daemon 一侧为此增加的是 `channel.ingress` 的可选说明 `interjection_note` 与通知 `session.input_taken`（confirmed，实测，KERNEL 7.2、9.1）。Codex 会话要执行 `send` 或 `ask`，需要 `ALADUO_CODEX_SANDBOX=danger-full-access`。已经绑定的群里发 `/setup` 会显示完整的卡片，可以改项目、引擎和提及规则。`/archive` 不再清除聊天的设置（§5.1）。

**环境与凭据。**渠道凭据放在 `~/.config/duoduo/.env`，cli 在 `channel <kind> start` 之前读入它（§2.4）；但传给适配器子进程的环境只有一组基础变量（`PATH`、`HOME`、`LANG` 等）、daemon 连接变量，以及适配器包清单 envAllowlist 列出的键（未证实推测，理由同上，见 INTERNALS 9.3；动词的派生走同一段代码，`let y = mO(I.envAllowlist, f, t, l === ED ? U4 : void 0);`，cli bundle 原文，所在函数没有真名）。`@openduo/channel-feishu` 0.8.8 的清单（npm 上该版本 `package.json` 的 `aladuo.channel`，envAllowlist 与 0.8.7 相同）列出凭据、`FEISHU_BOT_OWNER`、准入与 `FEISHU_CS_*` 等键，并声明 `forward`、`send`、`ask` 三个动词（0.8.7 只有前两个）；清单不含 `FEISHU_GROUP_CMD_USERS`、`FEISHU_STREAMING_CARD`、`FEISHU_REACTION_NOTIFICATIONS`、`FEISHU_LOCALE`，所以 v0.9.0 及以前经 cli 启动时这四个变量写在 `.env` 或 shell 里都传不进飞书适配器（清单内容 confirmed；传递规则未证实推测，同上）。v0.9.1 的 CHANGELOG 写明这四个变量以及 `ALADUO_RUNTIME_DIR`、`ALADUO_HOME` 现在会传给飞书渠道，`.env` 或具名实例 env 文件里已有的值在渠道重启后生效，所以升级时要先检查这些行；运行时目录不是默认值时，飞书渠道把按聊天保存的状态放在那个目录下，不再放在 `~/.aladuo` 下。v0.9.1 的 cli 里传递环境的代码与 v0.9.0 相同，只是不再给具名实例设置 `FEISHU_CS_BINDING_STORE_PATH`，所以这项变化应来自飞书渠道包 0.9.1 的清单（未证实推测：渠道包不在还原范围内，0.9.1 的清单未核对）。v0.9.1 同时删除了 `FEISHU_GROUP_CONTEXT_REMINDER` 与飞书控制面模式 `FEISHU_CS_*`（CHANGELOG）。改了渠道凭据只需重启该渠道；改了 `ALADUO_*` 要重启 daemon（技能原文）。默认实例的应用若是国际版 Lark，技能要求在 Lark 开发者后台 `https://open.larksuite.com/app` 创建应用、使用该应用自己的 App ID 与 App Secret，并在同一个 `~/.config/duoduo/.env` 里加一行 `FEISHU_DOMAIN=lark`；没有这一行时渠道连接中国区端点，Lark 应用的凭据会被拒绝，中国区飞书不需要这一行（技能原文 `skills/duoduo-channel-admin/references/feishu.md`，与具名实例的说明一致）。凭据不应写进 Markdown 配置：种类文件的 `<kind>:` 块会随每次入站消息原样返回给适配器（INTERNALS 9.3）。

**飞书适配器的状态目录与默认工作目录（v0.8.8）。**以下的 `feishu-gateway.js` 字面量来自 v0.8.8 核心包里的副本；v0.9.1 的核心包不再带这个文件，飞书渠道包本身不在还原范围内。飞书适配器把自己的状态写在运行时目录之外。它的缓存目录默认是 `~/.cache/feishu-channel`，`FEISHU_MESSAGE_CACHE_DIR` 可以改这个位置（`messageCacheDir:"~/.cache/feishu-channel"`，feishu-gateway.js 字面量，confirmed）。目录里的 `watched-sessions.json` 记录适配器关注的会话键，`messages-*.jsonl` 缓存收到的消息（confirmed：字面量 `"watched-sessions.json"` 与本机目录内容）。所以移走或重建 `~/.aladuo` 不会清除适配器的状态。适配器每次启动都为 `watched-sessions.json` 里的会话做一次修复（日志 `watched session self-repair complete`），并向 daemon 声明渠道能力。在 v0.8.8 的本机部署上，这一步在一个新建的运行时目录里为旧会话键建了一个会话目录，其中的 `state.json` 只有 `channel_capabilities`，没有 `cwd`（§7.7）。如果重装时要从干净状态开始，就把这个缓存目录一起移走。

适配器的默认工作目录在它与 daemon 握手时决定：先取渠道种类配置的 `new_session_workspace`，没有时取 daemon 报告的 `work_dir`（日志 `daemon handshake: resolved workspace` 同时打印这两个值；feishu-gateway.js，confirmed）。适配器自己环境里的 `ALADUO_WORK_DIR`（没有时取进程的当前目录，`workDir:process.cwd()`）只是握手前的初值，在 v0.8.8 上只有跳过握手的 `FEISHU_CS_MODE` 部署才一直使用它（confirmed，同上；v0.9.1 删除了这个模式）。owner 私聊自动建会话时，`cwd_abs` 用的就是这个默认工作目录（confirmed，同上）。所以要改飞书会话的工作目录，应改 daemon 的 `work_dir` 或种类的 `new_session_workspace`，不必给适配器另设变量。`duoduo channel feishu doctor` 连不上 daemon 时，它的 "project discovery" 一项按后备值列目录；在 v0.8.8 的本机部署上，daemon 停止、`.env` 里没有 `ALADUO_WORK_DIR` 时，这一项列出的是适配器包目录，这不代表运行中的适配器用错了目录。

---

## 7 实测记录

本节是本机部署时的测量记录，每条注明测量版本。记录描述的机制现在是否成立，以前文按代码写出的结论为准。

### 7.1 部署步骤（v0.6.1，2026-06-30）

**环境**：Linux x86_64，没有 node 与 npm（自行安装），Docker 可用，没有免密 sudo。

```bash
# 1) 安装 Node 22 LTS 到用户目录（无 sudo）
curl -fsSL -o node.tar.xz https://nodejs.org/dist/v22.17.0/node-v22.17.0-linux-x64.tar.xz
tar -xf node.tar.xz -C ~/.local
export PATH="$HOME/.local/node-v22.17.0-linux-x64/bin:$PATH"   # 已写入 ~/.bashrc

# 2) 安装 duoduo 运行时（250 个包，约 34 秒）
npm install -g @openduo/duoduo            # → v0.6.1

# 3) 非交互式 onboard（host 模式 + 本机 Claude Code 认证）
export DUODUO_NODE_BIN="$(command -v node)"   # 取实际装好的 node，不写死安装路径
export ALADUO_RUNTIME_MODE=host
export ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local   # 依赖本机已 claude login
export DUODUO_ONBOARD_YES=1
duoduo onboard

# 4) 持久化关键环境变量——两个变量归两个地方
#    ~/.config/duoduo/.env（daemon 启动时自己读入，ALADUO_* 归这里）:
#      ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local
#    ~/.bashrc（启动 duoduo 的 shell；bin/duoduo wrapper 只认进程环境、不读 .env）:
#      export DUODUO_NODE_BIN="<command -v node 的输出>"

# 5) 启动并验证
duoduo daemon start          # → healthy, pid, runtime_mode=host, v0.6.1
duoduo daemon status         # → 4 个后台分区已加载
curl -s http://localhost:20233/dashboard   # → HTTP 200
printf 'Reply ...\n' | duoduo chat         # → 模型正确回复（端到端通路）
```

这次部署得出两个注意事项。一是没有交互 TTY 时必须用环境变量驱动 `duoduo onboard`，缺少必需变量时 onboard 以退出码 2 结束并打印完整的变量说明。二是 daemon 是分离的后台进程，PATH 可能被重置，所以 `DUODUO_NODE_BIN`（node 的绝对路径）要 export 在启动 `duoduo` 的 shell 启动文件或进程管理器环境里，认证来源当时写进 `.env` 以便重启后仍然生效。

当前代码下，非交互 onboard 需要哪些变量、`ALADUO_RUNTIME_MODE` 是否需要设置、认证来源由谁在何时应用，以 §2.1 与 §2.4 为准；这份记录没有涉及升级，升级用 `duoduo upgrade`（§5.3）。

### 7.2 部署后观察到的运行时状态（v0.6.1）

| 观察项 | 结果 | 机制见 |
|--------|------|--------|
| 运行时目录 | `~/.aladuo/var/` 下有 `events/`、`sessions/`、`ingress/`、`outbox/`、`usage/`、`telemetry/` 等目录；一次对话在 `var/events/2026-06-30.jsonl` 写下 3 条事件 | §3.2；INTERNALS 第 5 节 |
| 事件顺序 | `channel.attached` → `channel.message` → `agent.result`，消息事件先于结果写入 | GUIDE 2.1；INTERNALS 第 5、6 节 |
| `duoduo session list` | 按 `kind`（channel、job、subconscious）与 `plane` 分类的路由表；配置中 `max_concurrent_channel=10`、`max_concurrent_job=6` | GUIDE 2.2、2.3；INTERNALS 第 8 节 |
| `duoduo daemon status` | 心跳 `every 37min`，`subconscious: 0/0 partitions done`；4 个分区已加载，各有 cooldown 与 timeout | §5.5；INTERNALS 第 11 节 |
| Dashboard | `http://localhost:20233/dashboard` 返回 HTTP 200 | §4 |
| REST 风格接口 | 没有 `/api/events`（返回 404），也没有独立的 dashboard 保存接口端口 | §4 |

### 7.3 一条消息的端到端记录（v0.6.1）

向 stdio 渠道发送一条 "6×7" 测试消息，经过的路径如下图。

```
                          ┌─────────────────────────── duoduo daemon (host 进程) ───────────────────────────┐
  外部渠道                │                                                                                  │
 (本次为 stdio)           │   ① 写事件日志      ② 入队           ③ 执行(drain)          ④ 出站              │
        │                 │  spine.append  →  session mailbox  →  引擎调用     →  outbox  →  replay/index   │
        │  channel.message │  (事件先落盘)     (每会话一个       (本次为 Claude)  (落盘)                      │
        └────────────────▶│                    actor)                                                        │
                          │        │                                   │                                     │
                          │   var/events/*.jsonl                 var/usage/*.jsonl  ← 成本/token 账本        │
                          └──────────────────────────────────────────────────────────────────────────────┘
```

事件日志里依次出现三条事件：`channel.attached`（stdio 渠道绑定到会话 `stdio:default:28d3ca682f86`）；`channel.message`（入站消息先写入事件日志，再执行）；`agent.result`（模型经 Claude Code 本地认证给出回复 `DUODUO_OK_42`，6×7=42 正确）。`usage.get` RPC 同时记下这次 drain 的账本：`total_drains=1`、`cost_usd≈0.239`、`input_tokens=2806`、`output_tokens=12`、`cache_creation_tokens=22445`。这条记录说明 stdio → 事件日志 → mailbox → drain → outbox 在这次部署上全部可用；v0.10.0 里一条消息经过的各步骤见 KERNEL 1.1，v0.9.1 的见 INTERNALS 第 1 节。

### 7.4 重启后的状态恢复（v0.6.1）

进程可以随时替换，状态保存在文件里：执行 `duoduo daemon restart` 后，进程 PID 从 `3128489` 变为 `3129393`，是一个新进程，但运行时身份 `runtime_id` 保持 `rt_b3b7599e9317` 不变；`session list` 仍显示同一个 `stdio:default:28d3ca682f86` 和同一个 `LAST_EVENT` 时间戳；事件日志里的 3 条事件完好；认证来源重新加载为 `claude_auth_source: claude_code_local`。README 的对应主张是"进程中途死亡，系统从文件恢复，恰好从中断处继续"。恢复所依赖的机制（会话目录与邮箱指针、按 id 从事件日志读回正文）见 INTERNALS 5.4 与 5.5；v0.9.0 及以前 `run/queue_offsets/` 下的消费进度文件只写不读，恢复不依赖它们，v0.9.1 已不再写这些文件（§3.2）。INTERNALS 5.5 同时指出一个未覆盖的窗口：进程在追加事件之后、写邮箱指针之前退出时，这条事件留在日志里但不会被处理。

### 7.5 控制面探测（v0.7.1）

在隔离环境（`ALADUO_PORT=20334`）上探测只读端口与 socket，结果如下；v0.10.0 上同一组检查的结果相同，由场景 `14-http-rpc` 覆盖（§4）：

```
$ curl -s -H 'Content-Type: application/json' -XPOST 127.0.0.1:20334/rpc \
    -d '{"jsonrpc":"2.0","id":1,"method":"system.status","params":{}}'
{"jsonrpc":"2.0","id":1,"result":{...}}                                          # 只读方法：通过
$ curl -s -H 'Content-Type: application/json' -XPOST 127.0.0.1:20334/rpc \
    -d '{"jsonrpc":"2.0","id":2,"method":"session.send","params":{}}'
{"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"Method not available on read-only endpoint"}}   # 写方法：按预期拒绝
$ ls -la <runDir>/daemon.sock
srw------- 1 <uid> <uid> 0 ... daemon.sock                                       # 权限 0600
$ curl -s -H 'Content-Type: application/json' \
    --unix-socket <runDir>/daemon.sock http://localhost/rpc -XPOST -d '...system.status...'
{"jsonrpc":"2.0","id":3,"result":{...}}                                          # socket 上同一方法照常工作
```

探测时不能省略 `-H 'Content-Type: application/json'`：`curl -d` 默认发送 `application/x-www-form-urlencoded`，fastify 在 JSON-RPC 分发之前就返回 `415 FST_ERR_CTP_INVALID_MEDIA_TYPE`，容易把"方法被只读端点拒绝"误读成"端点不可用"。daemon 日志同时记下一条 `[WARN] [daemon] rejected write method on read-only port { method: 'session.send', id: 2 }`（`rejected write method on read-only port`（`createDaemon`））。完整记录见 [`reconstruction/VERIFICATION.md`](../reconstruction/VERIFICATION.md)。这行警告属于 v0.9.1 及以前，v0.10.0 的内核索引里没有这段文字（否定性证据）。

### 7.6 验证清单（v0.6.1，全部通过）

| 验证项 | 结果 |
|--------|------|
| daemon 健康 | `healthy: yes`，v0.6.1，host 模式 |
| 端到端对话 | stdio 发消息，模型正确回复 `DUODUO_OK_42` |
| 事件日志 | `channel.attached → channel.message → agent.result` 写入 |
| Dashboard | `http://localhost:20233/dashboard` HTTP 200 |
| RPC | `spine.tail`、`usage.get` 正常返回 |
| 成本账本 | `usage.get` 记录成本与 token |
| 重启恢复 | 重启后 `runtime_id` 不变，会话与事件日志从文件重建 |
| 后台分区 | 4 个分区加载，心跳 every 37min |

### 7.7 Linux 上的开机自启与重装（实测于 v0.8.8，2026-11-15）

Linux 上没有服务管理器托管 daemon 和渠道适配器，主机重启后两者都不会自己回来。CLI 在 Linux 上直接派生 daemon，再派生适配器，然后退出（§5.2、§6）。本机在 v0.6.1 部署后的一次主机重启就是这样：daemon 停了，没有任何提示。本机的做法是用一个用户级 systemd 服务，在开机时依次执行 CLI 的两条启动命令。服务调用 CLI，不直接运行 daemon 程序，因为 CLI 在启动 daemon 之前会把 `config.json` 里的 `authSource` 与 `workDir` 放进 daemon 的环境（§2.4），并清理 v0.9 daemon 被强制结束后留下的锁（§3.3）；直接运行内核时两件事都不会发生。

**这个单元在 v0.10.0 上不需要修改。** CLI 改为直接派生 `duoduo-kernel`，派生方式没有变：新进程脱离终端、自成会话、父进程是 1 号进程（confirmed，实测，cli 直接启动，2026-12-24），脱离会话不会使进程离开它所在的 cgroup，所以 daemon 仍归这个服务管理，单元里的 `PATH`、`WorkingDirectory` 与停止命令照旧有效。v0.10.0 在真实的 systemd 下没有运行过，升级后用 `systemctl --user status duoduo` 核对进程列表里有 `duoduo-kernel`。用 pi 的主机要保证单元的 `PATH` 包含 `pi` 所在的目录；daemon 应由普通用户的用户级服务运行，用 root 运行时见 §5.8。

```ini
# ~/.config/systemd/user/duoduo.service
[Unit]
Description=duoduo daemon and Feishu channel

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=<工作目录>
Environment=PATH=<node 所在目录>:/usr/local/bin:/usr/bin:/bin
Environment=DUODUO_NODE_BIN=<node 所在目录>/node
# 开机时网络可能晚于用户级 systemd 就绪：最多等 2 分钟，直到能解析飞书域名
ExecStartPre=/bin/sh -c 'for i in $(seq 60); do getent hosts open.feishu.cn >/dev/null && exit 0; sleep 2; done; exit 0'
ExecStart=<node 所在目录>/duoduo daemon start
ExecStart=<node 所在目录>/duoduo channel feishu start
ExecStop=-<node 所在目录>/duoduo channel feishu stop
ExecStop=-<node 所在目录>/duoduo daemon stop
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

这个服务的几个取值各有原因。`Type=oneshot` 加 `RemainAfterExit=yes` 让服务在 CLI 退出后保持 active；CLI 派生的两个 detached 进程留在服务的 cgroup 里，`systemctl --user stop duoduo` 先执行两条 stop 命令，再结束 cgroup 里剩下的进程。`PATH` 要写明 node 所在的目录，因为开机时的用户级 systemd 没有 shell 启动文件设置的 `PATH`，nvm 安装的 node 不在默认路径里；`DUODUO_NODE_BIN` 也写在服务里，因为只有 `bin/duoduo` wrapper 读它（§2.4）。开机后不登录也要启动，就要为这个用户开启 linger（`loginctl enable-linger <用户>`）。启用服务用 `systemctl --user daemon-reload` 再 `systemctl --user enable --now duoduo`。

在 v0.8.8 上实测了以下结果；主机重启后的行为未实测。

- `enable --now` 之后，`systemctl --user status duoduo` 显示 daemon（v0.8.8 上是 `daemon.js`，v0.10.0 上应为 `duoduo-kernel`）与飞书适配器（`plugin.js`）两个进程都在服务的 cgroup 里。
- `stop` 之后两个进程都退出；再 `start`，`duoduo daemon status` 报告 `version: 0.8.8`、`healthy: yes`，`work_dir` 是 `config.json` 里的值，与执行命令时所在的目录无关。
- 适配器日志出现 `ws client ready`，握手解析出的工作目录也是 daemon 的 `work_dir`（§6）。

用这个服务托管之后，日常运维按下面的规则操作：

1. 重启 daemon 与适配器时，执行 `systemctl --user restart duoduo`，不执行 `duoduo daemon restart`。从终端执行 CLI 命令派生的新进程属于那个终端，不在服务的 cgroup 里；服务仍显示 active，但 `systemctl --user status` 不再列出这些进程。
2. 执行 `duoduo upgrade` 之后，再执行一次 `systemctl --user restart duoduo`，原因同上。
3. 运行 `duoduo channel feishu doctor` 之前，先执行 `duoduo channel feishu stop`（`doctor` 要求适配器已停止，§6），完成后执行 `systemctl --user restart duoduo`。
4. 这个服务只在开机时启动一次，不在进程崩溃后拉起（§8）。如果怀疑进程已经退出，执行 `duoduo daemon status` 与 `duoduo channel feishu status` 检查。

同一天的重装中还观察到两件事。第一，本机 npm 的全局安装默认拦截安装脚本，被拦下的包括 `@openduo/duoduo` 自己的 `postinstall`。这个脚本只检查 Claude Code 的原生二进制是否在 `node_modules` 里，只打印警告，不安装任何东西（包内 `scripts/postinstall.mjs` 原文），所以被拦下不影响运行。v0.10.0 的 `postinstall` 改为检查内核包，被拦下时可在主包目录里手工执行 `node dist/release/daemon.js --check`，没有输出且退出码为 0 表示内核包已装好。第二，把旧的 `~/aladuo`、`~/.aladuo` 和 `~/.config/duoduo` 移走后，飞书适配器的旧状态仍在 `~/.cache/feishu-channel` 里，新适配器读到了旧会话键（§6）；重装时把这个目录一起移走。

---

## 8 运维风险

以下九项风险影响日常运维；没有写版本的结论适用于 v0.10.0 与 v0.10.1。设计上可借鉴的做法见 GUIDE 6.1，这里不重复。

- **Claude 会话可能无声地失败。** Claude Code 在启动阶段退出时，用户收不到回复，日志、事件和会话状态里也没有记录；以 root 运行 daemon 是已经实测到的一个触发原因（§5.8）。在上游修复之前，给每台主机安排一次从渠道发消息并确认有回复的定期检查，比监控 `/healthz` 有效。
- **运行时代码对人不可读。** cli 是压缩的 JavaScript，daemon 是二进制文件。调试与审计依靠运行时的可观测面（文件、事件日志、RPC、cli）、官方 issue 流程，以及本仓库的还原源码与内核索引；内核没有还原源码，能核对的程度低于 v0.9.1。
- **后台模型费用取决于外部事件，job 也算在内。** 心跳每 37 分钟触发一次，只有外部事件或三个记忆目录（`memory/fragments`、`memory/entities`、`memory/topics`）自上一次心跳以来有变化，才运行分区、调用模型；daemon 启动后的第一次心跳总会运行（confirmed，实测，场景 `43-cadence`）。job 会话写的事件算外部事件，所以一个周期 job 除了自己的模型费用，还会让下一次心跳运行分区。要降低费用，可以调大心跳间隔、减少周期 job，或停用分区。
- **记忆只增不减。** v0.10 的 daemon 不再执行遗忘 GC，状态报告却仍显示它开启；要靠手工运行 `duoduo memory reclaim`（§5.5）。
- **分区提示词不随升级更新。** 需要按 §5.3 的流程显式刷新。
- **渠道适配器没有自动重启。** 适配器进程由 cli 启动，之后没有任何进程在它崩溃或主机重启后把它拉起来；macOS 的 launchd 服务只托管 daemon 本身。`duoduo upgrade` 只重启它升级过的渠道，`duoduo channel install` 不重启任何进程（§6）。主机重启、适配器崩溃或 daemon 重启之后，用 `duoduo channel <kind> status` 检查。Linux 上可以用 systemd 用户服务在开机时启动 daemon 与适配器（§7.7），但这个服务同样不在进程崩溃后拉起它们。
- **usage 账本没有自动保留。** `var/usage/<session_key>.jsonl` 只追加，长驻主机上会累积到几百 MB，需要按 `duoduo-runtime-admin` 技能的 `references/usage-archive.md` 手动归档。归档最近七天的文件会影响 `duoduo usage quota` 的数字，因为它从这些行里计算（KERNEL 3.8）。
- **去重文件只增不减。** `var/registry/dedup.jsonl` 为每个不同的幂等键追加一行，没有淘汰或清空的代码（confirmed，KERNEL 5.3；长期增长本文未实测）。按 id 读取事件时内核每次扫描整个 `by_id` 索引，事件很多的主机上这项开销没有测量；索引默认只保留 7 天，由 `"ALADUO_SPINE_INDEX_RETENTION_DAYS"`（`kernel::wal::boot::compact`）决定。
- **只读端口能读到全部事件正文。** 端口只监听 `127.0.0.1`，但本机任何用户的任何进程都能连上它，这与 unix socket 只对同一操作系统用户开放不同。在多用户主机上，需要用防火墙规则或进程隔离限制谁能连这个端口（§4）。

---

## 附录 A：关键路径与命令速查

| 项 | 值 |
|----|----|
| 内核目录 kernel_dir | `~/aladuo`（git 管理；`ALADUO_KERNEL_DIR` 可改） |
| 运行时目录 runtime_dir | `~/.aladuo`（`var/` 业务数据，`run/` 锁、socket 与进程输出，`plugins/channels/` 渠道适配器；`ALADUO_RUNTIME_DIR` 可改） |
| daemon 程序 | `@openduo/duoduo-kernel-<平台>/duoduo-kernel`，随主包安装；`ALADUO_RUST_DAEMON` 可改（§2.4） |
| 持久化环境变量 | `~/.config/duoduo/.env`；`DUODUO_NODE_BIN` 例外，放启动 `duoduo` 的 shell 启动文件或进程管理器环境（§2.4） |
| onboard 选择 | `~/.config/duoduo/config.json`（`authSource`、`workDir`，可加 `defaultRuntime`；cli 启动或重启 daemon 前应用） |
| 配置层 | 行为键：`~/aladuo/config/<kind>.md` → 实例描述文件；模型选择类键：`~/aladuo/config/runtime.md` → 种类 → 实例（§3.4） |
| Dashboard | `http://localhost:20233/dashboard` |
| RPC | 完整控制：`<runDir>/daemon.sock`（权限 0600）；只读：`POST http://localhost:20233/rpc`（7 个方法，其余 `-32601`）；没有远程监听（§4） |
| 默认心跳间隔 | 37 分钟（`ALADUO_CADENCE_INTERVAL_MS`） |
| daemon 日志 | `duoduo daemon logs [--lines N]`；默认级别 warn，查引擎可用性要设 `ALADUO_LOG_LEVEL=info`（§2.5、§5.2） |
| 开机自启（Linux） | 用户级 systemd 服务依次执行 `duoduo daemon start` 与 `duoduo channel <kind> start`；托管后用 `systemctl --user restart <服务>` 重启，`duoduo upgrade` 之后也要执行一次（§7.7） |
| 飞书适配器状态 | `~/.cache/feishu-channel`（`FEISHU_MESSAGE_CACHE_DIR` 可改），在运行时目录之外，重装时一起移走（§6） |
| 看全部会话 | `duoduo console`（§5.7） |
| 读事件日志 | `duoduo spine cat …`、`duoduo spine show <event-id>` |
| 订阅额度 | `duoduo usage quota` |
| 清理孤立记忆 | `duoduo memory reclaim --tag=<说明> [--dry-run]`（§5.5） |
| 重启 | `duoduo daemon restart -r "<改了什么>" [--wake <会话或别名>]` |
| 升级 | `duoduo upgrade [version] [--wake <会话或别名>]`；先做 §5.3 的核对，macOS 上从 v0.9 升级后再重启一次 |
| 会话不回复 | §5.8 |
| 引擎取值 | `claude`、`codex`、`grok`、`agy`、`pi`；渠道配置另可写 `void`；不认识的值被拒绝，`ALADUO_DEFAULT_RUNTIME` 写错时 daemon 不启动（§2.3） |
