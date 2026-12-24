# duoduo 部署与运维架构分析

> 对齐版本：daemon 是 `@openduo/duoduo` **v0.9.1**（最后一个 JavaScript 版 daemon），cli 是 **v0.10.0**（该版本起 daemon 换成原生 Rust 二进制 `duoduo-kernel`，本文不分析它），以及 `openduo/duoduo` GitHub 仓库。
> 证据来源：上游仓库的 README 与运维技能（`skills/`）；v0.9.1 包内文件（`bin/duoduo`、`bootstrap/`）；还原源码（[`../reconstruction/`](../reconstruction/)）；本机部署实测。§1–§6 与 §8 描述 v0.9.1 的 daemon 与 v0.10.0 的 cli 的行为，以代码为准（v0.8.5 与 v0.8.6 的 cli 打包文件都与 v0.8.4 逐字节相同，v0.8.7 的 cli 增加了主会话、渠道具名实例与会话内调用方判定；v0.8.7 的 `bootstrap/` 只比 v0.8.6 多出 `roles/main.md` 与 `roles/member.md`；v0.8.8 的 daemon 与 cli 打包文件都与 v0.8.7 逐字节相同，`bootstrap/` 只改了 `roles/main.md` 与 `config/feishu.md`；v0.8.9 的 cli 加了 macOS 启动器、`dashboard share` 与重启时重载 launchd，`bootstrap/` 改了 `codex-runtime.md` 与 `dashboard.html`；v0.8.10 的 cli 改了 `dashboard share`（owner 与 public 两种、PIN、`--max-viewers`）、`spine cat` 的两个参数、launchd 环境不再写入远程口令、启动器只从核心包自己的安装位置解析，`bootstrap/` 只改了 `dashboard.html`；v0.9.0 的 cli 加了供 ACP 引擎使用的隐藏子命令 `mcp-bridge`，拉起 daemon 时在 Homebrew 上改用 `opt` 路径下的 node，`session config` 接受 `agy.model` 与 `agy.effort`，`bootstrap/` 改了 `grok-runtime.md`、`meta-prompt.md` 与 `dashboard.html`；v0.9.1 的 cli 让 `daemon logs` 在 macOS 上读 launchd 的 stderr 日志并去掉 `--all`，不再读 `~/.config/aladuo/config.json` 与 `ALADUO_AUTH_SOURCE`，`bootstrap/` 删除了四份引擎说明 `claude-runtime.md`、`codex-runtime.md`、`grok-runtime.md`、`pi-runtime.md`，并改了 `subconscious/CLAUDE.md`、`config/job.md`、`config/stdio.md` 与 `var/` 下的说明文件）；其中注明"在 v0.8.4 的还原 daemon 上实测"的结论来自本仓库的场景测试（[`../reconstruction/scenarios/findings/`](../reconstruction/scenarios/findings/)），测试对象是还原源码启动的 daemon，不是本机部署。§7 汇总本机部署的实测记录，每条注明测量时的版本（v0.6.1、v0.7.1 或 v0.8.8）；§7.1–§7.6 的部署没有在 v0.8.x 上重做，其中控制面探测（§7.5）的结论已在 v0.8.4 的还原 daemon 上复测（§4）；§7.7 是 v0.8.8 上的重装与 systemd 开机自启记录。
> 引用写法与置信标注都与 [`AGENT_INTERNALS_ANALYSIS.md`](./AGENT_INTERNALS_ANALYSIS.md) 相同：`真名 (短名)` 或 `代码片段`（`真名`），不写行号；cli bundle 里的符号写作 `cli:真名`。机制主张标 `confirmed`（主张的核心由可检查的引用、包内文件原文或否定性证据支撑）或 `未证实推测`（写明缺什么证据）。cli bundle 里有一批函数还没有真名，只在这些函数里读到的 CLI 行为，本文照样写出运维结论，但标 `未证实推测` 并注明"cli 函数无真名"，这类项在 INTERNALS 14.4 汇总；这些函数打印的字符串可以直接引用。
>
> **姊妹篇**：本文是部署与运维层面的分析。入门与设计思路见 [`DUODUO_FRAMEWORK_GUIDE.md`](./DUODUO_FRAMEWORK_GUIDE.md)（下称 GUIDE）；逐机制的代码证据见 [`AGENT_INTERNALS_ANALYSIS.md`](./AGENT_INTERNALS_ANALYSIS.md)（下称 INTERNALS）；还原方法与可运行产物见 [`SOURCE_RECONSTRUCTION.md`](./SOURCE_RECONSTRUCTION.md) 与 [`../reconstruction/`](../reconstruction/)。

---

## 结论

duoduo 是一个让大语言模型无人值守持续运行的程序；模型自身做不到的事（保存状态、调度、并发、边界检查）由运行时代码完成，需要判断的事交给模型。本文讲它的部署与运维：运行时以 npm 包里的压缩 JavaScript 分发，部署就是全局安装 `@openduo/duoduo` 并启动一个常驻 daemon；之后的运维工作集中在五件事上：弄清每个环境变量和配置文件由谁、在什么时候读取；知道两个数据目录里各存什么；通过控制面的三个入口访问 daemon；用带理由的重启与升级命令变更运行中的系统；照看没有自动重启的渠道适配器进程。

下文按部署的先后顺序展开。§1 说明分发形态。§2 说明安装、认证来源、引擎选择和环境变量的存放位置。§3 说明内核目录 `~/aladuo` 与运行时目录 `~/.aladuo` 的内容、锁与 drain 串行和配置分层。§4 说明控制面的只读 TCP 端口、提供完整控制的 unix socket 与可选的远程监听。§5 说明日常运维命令，重点是重启、升级（包括升级前核对写下的引擎取值，因为不认识的取值现在被拒绝而不是被替换）、分区提示词刷新与 job 处置。§6 说明渠道适配器的安装与生命周期。§7 汇总本机部署的实测记录。§8 列出运维风险。机制本身的解释在 GUIDE，逐条代码证据在 INTERNALS，本文只保留运维需要的结论和关键引用。

---

## 1 分发形态

duoduo 的运行时只以 npm 包 `@openduo/duoduo` 里的压缩 JavaScript 分发，GitHub 仓库 `openduo/duoduo` 不含运行时源码，所以部署就是 `npm install -g @openduo/duoduo` 后启动 daemon，不需要克隆源码再构建。仓库里有 `README.md`、`CHANGELOG.md`、`skills/`（运维技能）、`subconscious/`（后台分区提示词的参考版本）、`contrib/`（社区扩展）、`assets/`（截图）和 `.github/`（issue 模板）。README 给出的不发布源码的理由是这套代码不是写给人读的：agent 能直接阅读和修改压缩后的代码，压缩只是为了节省带宽、让上下文窗口保持精简；README 原文还有一句 "we are called openduo and we don't publish source either"。

v0.9.1 的 npm 包 `dist/release/` 下只有四个 JavaScript 文件：`bin/duoduo` 启动 `cli.js`，CLI 用 `daemon.js` 拉起 daemon，daemon 为 pi 引擎的会话派生 `pi-worker.js`，为 dashboard 分享派生 v0.8.10 加入的小脚本 `tunnel-watcher.js`（§4），v0.9.0 起还为 Grok 与 agy 会话以 `cli.js mcp-bridge` 派生工具桥（§4）。v0.9.0 及以前同目录还有 `stdio.js`、`channel-acp.js`、`feishu-gateway.js` 三个 bundle，cli 与 daemon 都不引用它们，v0.9.1 的包里已经没有这三个文件；飞书与 ACP 渠道一直以各自的 npm 包安装。在两个 bundle 里检索 `.js` 文件名，cli 只引用 `daemon.js` 与自己的 `cli.js`，daemon 只引用 `pi-worker.js`、`tunnel-watcher.js` 与 `cli.js`（`uSe = "mcp-bridge"`（`initMcpBridgeModule`）；拼出 `cli.js` 路径的函数没有真名，由 `buildMcpBridgeServerSpec (eO)` 调用）（confirmed，v0.9.1 包内文件清单与两个 bundle）。渠道适配器的实际安装方式见 §6。

本仓库把压缩后的运行时还原成了可读、并经证明与出厂版语义相同的源码，本文的代码引用都指向它。恢复了多少真名、比较了多少 AST 节点等计数以 [`../reconstruction/maps/pipeline_report.json`](../reconstruction/maps/pipeline_report.json) 为准，本文不抄录。

---

## 2 安装与首次配置

安装本身只有一条 npm 命令；安装后要决定三件事：Claude 引擎的认证来源、会话默认使用哪个引擎、每个设置放在哪里才能在重启后仍然生效。放错位置的设置不会报错，只是不生效，或者在下一次重启后丢失，所以 2.4 的存放位置表是本节的重点。

### 2.1 安装与 onboard

`npm install -g @openduo/duoduo` 会一并安装 Claude Agent SDK 和它的平台原生二进制（作为 npm 可选依赖，v0.9.0 及以前包内 `claude-runtime.md` 原文；v0.9.1 的包里没有这份文件）。v0.9.1 去掉了安装时检查这个二进制的 `postinstall` 脚本（`scripts/postinstall.mjs` 与 `package.json` 的 `"postinstall"` 都已删除），按 CHANGELOG，daemon 仍在启动时检查（包内 `package.json` 原文；启动时的检查未在 bundle 里逐行核对，未证实推测）。用 `--omit=optional` 安装会缺这个二进制，这时可以设置 `CLAUDE_CODE_EXECUTABLE` 指向本机的 `claude` 可执行文件（`CLAUDE_CODE_EXECUTABLE_ENV_KEY (kJ)`，confirmed）。v0.8.7 的 `package.json` 把 agent SDK 声明为范围 `"@anthropic-ai/claude-agent-sdk": "^0.3.312"`，新装时取最新的 0.3.x；pi 引擎的依赖 `"@earendil-works/pi-coding-agent": "1.4.0"` 和六个 `@earendil-works/pi-*` 配套包都固定为 1.4.0（confirmed，包内 `package.json` 原文）；v0.8.9 的范围是 `^0.3.325`，pi 的八个包固定为 1.5.2；v0.9.0 的范围是 `^0.3.337`，pi 的八个包固定为 1.8.0；v0.9.1 的范围是 `^0.3.346`，pi 的八个包固定为 1.10.0（§5.3 的升级说明）。Codex、Grok 与 agy 三个引擎的 CLI 不随包安装，要由 owner 自己装好并登录（§2.3）。v0.8.9 起核心包还有一个可选依赖 `@openduo/duoduo-launcher-darwin`（0.1.0），只在 macOS 上有用，装上后 launchd 经它里面签名的 DuoDuo.app 启动 daemon（§5.2）；用 `--omit=optional` 安装同样会缺它，daemon 照旧由 `node` 直接启动。安装后运行 `duoduo onboard` 做首次配置，它只写配置，不启动 daemon，也不进入对话（`Run onboarding wizard and exit (no chat, no daemon)`（`cli:printHelp`））。

没有交互终端时，onboard 从环境变量读取答案，规则如下（未证实推测：静态阅读 cli bundle 所得，onboard 的函数没有真名；缺必需变量时以退出码 2 结束这一点在 §7.1 的部署中观测过）：

- 必须设置 `ALADUO_CLAUDE_AUTH_SOURCE`。没有 TTY 又没设它时，onboard 在 stderr 打印完整的变量说明，以退出码 2 结束。
- `anthropic_api_key` 还需要 `ANTHROPIC_API_KEY`。`compatible_endpoint` 还需要 `ANTHROPIC_BASE_URL`，`ANTHROPIC_AUTH_TOKEN` 可以不设，onboard 只在 `ANTHROPIC_BASE_URL` 为空时报错。`claude_code_local` 要求本机已执行 `claude login`，onboard 用 `claude auth status` 检查。v0.10.0 起执行这项检查的是随包安装的 Claude Code，只有设置了 `CLAUDE_CODE_EXECUTABLE` 时才改用它指定的可执行文件（`cli:resolveClaudeExecutablePath (HF)`、`cli:probeClaudeAuthStatus (YF)`）；此前缺省用 `PATH` 上的 `claude`。设置了这个变量而它指不到可执行文件时，不退回随包安装的那份；找不到可用的可执行文件时报 `reason=not_installed`。
- `DUODUO_ONBOARD_YES=1` 跳过所有确认提示；`ALADUO_WORK_DIR`、`ALADUO_KERNEL_DIR` 可选。
- `ALADUO_RUNTIME_MODE` 不需要设置：daemon bundle 里没有这个字面量，CLI 只在它等于 `container` 时提示 container 模式不受支持、按 host 模式继续。

交互式 onboard 在两处警告后台会消耗 token：检测到本机 Claude Code 登录时打印 "!! IMPORTANT !!"，说明后台分区在没人聊天时也定期运行、消耗 Claude 账户的 API token；选择 `claude_code_local` 后的配置摘要里再打印一次 "!! NOTE: duoduo's background process (Subconscious)"（cli bundle 字符串，confirmed）。后台实际是否调用模型由活动指纹决定，见 §8。

### 2.2 认证来源

onboard 提供的三种认证来源都只作用于 Claude 引擎，`isClaudeAuthSource (rbt)` 只接受这三个值（confirmed）：`claude_code_local`（使用本机 `claude login` 的登录，§7 的部署采用这种）、`anthropic_api_key`（使用 `ANTHROPIC_API_KEY`）、`compatible_endpoint`（使用 `ANTHROPIC_BASE_URL` 与可选的 `ANTHROPIC_AUTH_TOKEN`）。认证来源本身写进 `~/.config/duoduo/config.json` 的 `authSource`，后两种的凭据写进 `~/.config/duoduo/.env`。

写入 `.env` 的内容比用户填的多：给了模型名时，`ANTHROPIC_DEFAULT_OPUS_MODEL`、`ANTHROPIC_DEFAULT_SONNET_MODEL`、`ANTHROPIC_DEFAULT_HAIKU_MODEL` 三个都设为同一个模型；只要写了任何一项，就同时写入 `API_TIMEOUT_MS=3000000` 与 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=true`（confirmed）。cli bundle 里生成这些行的代码尚无真名，daemon bundle 里的同一段代码由 `writeHostModelEnvConfig (F0e)` 调用。

`compatible_endpoint` 需要的是 **Anthropic 兼容**端点：这组 `ANTHROPIC_*` 变量作为 Claude Code 的环境变量生效，Claude Code 按 Anthropic Messages 协议请求 `ANTHROPIC_BASE_URL`（confirmed 的部分是 duoduo 只设置 `ANTHROPIC_*` 变量、不做协议转换；未实测 OpenAI 协议端点）。v0.9.0 及以前包内的 `claude-runtime.md` 把它写成 "OpenAI-compatible endpoint (sglang, vLLM, etc)"，与代码行为不符；v0.9.1 删掉了这份文件，但由旧版初始化的内核里仍留着它（§3.1）。

认证来源为 `claude_code_local` 时，daemon 在读入 `.env` 之后立即清除宿主模型变量，即 `HOST_MODEL_ENV_KEYS (xJ)` 列出的 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、三个 `ANTHROPIC_DEFAULT_*_MODEL`、`API_TIMEOUT_MS` 与 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`（`"claude_code_local" && u(process.env)`（`main`），confirmed）。所以这种模式下，写在 `.env` 或 shell 里的这些值都不生效。

### 2.3 引擎选择

会话用哪个引擎由配置字段 `runtime` 决定。能运行模型的取值有五个，v0.9.0 加入了 Google Antigravity CLI `agy`：`BR = ["claude", "codex", "grok", "agy", "pi"]`（`initChannelProtocolModule`）；渠道配置另外接受第六个值 `void`（`ih = ["claude", "codex", "grok", "agy", "pi", "void"]`（`initChannelProtocolModule`）），表示这个渠道的会话从不运行模型。会话、渠道配置或 job 都没有指定时取 `ALADUO_DEFAULT_RUNTIME`，没有设置或为空就是 `claude`（`resolveDefaultRuntime (co)`，confirmed）；CLI 启动或重启 daemon 前，会用 `config.json` 的 `defaultRuntime` 补上未设置的 `ALADUO_DEFAULT_RUNTIME`（未证实推测，cli 函数无真名，见 2.4）。机制说明见 GUIDE 1.2 与 1.4（引擎、模型、推理力度的选择与会话绑定），代码证据见 INTERNALS 3.1 与 3.3。

写下的 `runtime` 值 duoduo 不认识时一律被拒绝，不改用下一层的值，也不改用默认值（confirmed）。拒绝说明写明这个值和全部有效值（`which is not a runtime this duoduo knows. Valid runtimes:`（`validateKnownRuntimeValue`））；默认引擎、job 与分区还拒绝 `void`（`which never runs a model, so it cannot run there`（`validateRunnableRuntimeValue`））。同样是拒绝，写在四个地方的后果不同：

- **`ALADUO_DEFAULT_RUNTIME`**：daemon 不能启动。`resolveDefaultRuntime` 把值去空白、转小写后校验，不通过就抛出 `InvalidRuntimeError`（`if (!r.ok) throw new mv(r.reason)`（`resolveDefaultRuntime`）），而 `main` 在读入 `.env` 之后立即调用它（`delete process.env[tu], co()`（`main`））。
- **渠道种类或实例描述文件**：由这一层选定引擎的会话，每一轮都被拒绝，回复是拒绝说明加 "Request was not executed."（`stage: "runtime_refused"`（`drainSessionMailbox`））。实例层的有效值覆盖种类层的未知值，实例层的未知值则不会被种类层的值替代（`resolveLayeredChannelRuntime (qa)`）。
- **job frontmatter**：60 秒扫描器照常认领到期的 job 并派生会话，drain 以 `runtime_refused` 拒绝，这次运行记为失败，事件日志里依次出现 `agent.error` 与 `job.fail`；job 文件仍留在 `var/jobs/active/`，不被归档（`pf(me.frontmatter.runtime`（`createSessionManager`）），confirmed，在 v0.8.4 的还原 daemon 上实测）。用 ManageJob 创建 job 时，写错的值在创建时就被拒绝（`let f = pf(n.runtime, "This job");`（`runManageJobTool`））。控制面的 `job.create` 方法不接受 runtime 参数，多传的 `runtime` 字段被忽略，job 文件写入默认引擎，所以经这个方法创建的 job 不经过创建时的检查（在 v0.8.4 的还原 daemon 上实测，见 INTERNALS 第 10 节）。
- **分区 frontmatter**：拒绝说明写进一条 `[playlist]` 日志（`pf(i.data?.runtime`（`parsePartitionDefinition`）），分区轮到时不调用模型，写一条 `outcome` 为 `runtime_refused` 的 `agent.error` 事件，这次运行记为报错并按失败退避（`A.runtimeRefusal) return await D(A.runtimeRefusal, "runtime_refused")`（`createMetaSession`））。

所以升级到 v0.8.4 之前要找出所有写下的 `runtime` 值并核对拼写，做法见 §5.3。`void` 是给 tether 这类渠道插件用的：发给 void 会话的消息写入事件日志和 outbox，不进 mailbox，也不唤醒任何会话（`[gateway] void-session event (outbox, no enqueue)`（`appendBeforeExecuteGateway`）），对它发的模型命令得到 `Ju = "This session never runs a model (runtime void)."`（`initVoidRuntimeModule`）开头的拒绝（confirmed；机制见 INTERNALS 第 3 与第 9 节）。普通聊天渠道不应设为 `void`，否则不会有任何模型回复。

运维上要知道，引擎之间不互相替代，拒绝后怎样恢复取决于原因（confirmed）：

- **引擎不可用**：这次 drain 被拒绝（`stage: "runtime_unavailable"`（`drainSessionMailbox`）），不改用其他引擎，下一条消息重新探测。Codex、Grok 与 agy 装好 CLI 后，下一条消息即可运行（三者的可用性探测都只运行 `--version`，限时 5 秒，不查登录，Grok 也不比较版本号；v0.8.9 起 Codex 也不再查登录；没登录时由第一个 turn 报出 CLI 自己的认证错误；v0.9.1 起三者共用一个没有真名的探测函数，5 秒内没有回答时拒绝说明写的是 `did not answer '--version' within`，只有命令启动失败才报 `is not installed or not in PATH`，此前超时也被报成没有安装）；但 ManageJob 的引擎列表、`channel.describe` 与飞书 `/setup` 卡片列出的可用引擎取自启动时的探测，所以装好新 CLI 后仍应重启 daemon（`Install the agy CLI, sign in once in an interactive`（`renderRuntimeUnavailableGuidance`）；上游技能 `agy-runtime.md` 同样要求重启）。Claude 的可用性只在 daemon 启动时探测一次，修复后要重启 daemon。daemon 启动日志列出五个引擎的可用性（`available runtimes at boot`（`main`）），v0.9.0 起另带 `agy` 与 `agyReason`；pi 恒报可用，因为它随包分发、不需要外部 CLI（`e.push("pi")`（`listSelectableJobRuntimes`））；但会话没有配置 pi 的模型 id 时，仍以 `runtime_unavailable` 拒绝（`pi binds its model when the worker is built`（`createSessionManager`））。
- **会话历史属于另一个引擎**：drain 也被拒绝（`stage: "runtime_mismatch"`（`drainSessionMailbox`））。拒绝说明给出两个选项：把引擎改回会话绑定的那个，或在新引擎上开新会话；渠道会话开新会话的做法是发送 `/clear` 后重发消息，job 由 owner 决定（`Keep this session: set the runtime back to`（`renderRuntimeMismatchGuidance`））。

v0.9.1 从包内 `bootstrap/` 删除了四份引擎说明 `claude-runtime.md`、`codex-runtime.md`、`grok-runtime.md` 与 `pi-runtime.md`（包内文件清单，confirmed），引擎的说明只在上游技能 `skills/duoduo-runtime-admin/references/` 里。新初始化的内核不再有这些文件；由旧版初始化的内核里已有的副本不会被删除，因为初始化只补缺失的文件（§3.1）。这些旧副本与代码不完全相符：v0.9.0 包内的 `claude-runtime.md` 仍写着 Codex 不可用时回退到 Claude（"Codex unavailable still falls back"），`claude-runtime.md` 与 `codex-runtime.md` 都只把 `claude`、`codex`、`grok` 列为 `ALADUO_DEFAULT_RUNTIME` 的取值，`pi-runtime.md` 缺少 `agy`；按这些旧说法排查引擎问题会得出错误结论，所以排查时以上游技能和本节为准。

**agy（v0.9.0）的运维要点**（confirmed，另注的除外；代码证据见 INTERNALS 3.2、3.3、6.1、11.4）。安装与登录按上游技能：owner 在自己的终端运行 Antigravity 的官方安装脚本，再交互登录一次（`agy acp --login`），duoduo 不检查登录；macOS 上 `agy` 必须在 launchd 条目的 `PATH` 里（技能原文，未在本机实测）。daemon 每次启动先把 agy 的代理定义文件写到运行时目录的 `agy/.agents/agents/` 下（会话代理、它的 `helper` 子代理与分区代理），写不成时 agy 在这次 daemon 存活期间一直不可用，拒绝说明要求修好目录后重启（`writeAgyAgentFiles (Nmt)`；`Without them agy would run with every built-in tool`（`writeAgyAgentFiles`））；这些文件每次启动重写，手工修改会被覆盖。agy 子进程带 `--disable-telemetry` 与 `--dangerously-skip-permissions` 启动（`ySe = Object.freeze(["--disable-telemetry"])`（`initAgyTelemetryArgsModule`））。agy 只接受追加形式的系统提示，`prompt_mode: override` 与 `runtime: agy` 同时出现时在三处被拒：ManageJob 创建 job 时、`duoduo session config` 写入同一配置层时、以及运行时（渠道会话这一轮以 `runtime_refused` 拒绝，job 这次运行失败，分区被跳过）（`if (_c(m, c)) throw new Error(Ua);`（`runManageJobTool`）；`if (_c(Wt, Ue)) return Se({…stage: "runtime_refused"`（`drainSessionMailbox`），其中 `isAgyPromptOverrideRefused (_c)` 判断 agy 与 override 是否同时出现）。模型与推理力度的配置键是 `agy.model` 与 `agy.effort`（`"agy.model": "model_id"`（`CHANNEL_CONFIG_KEY_TYPES`））。agy 的用量只有 token、没有成本，所以 dashboard 与用量账本里 agy 会话的成本为空（INTERNALS 7 的关键数据结构）。上游技能还写了三条不在 bundle 里的事实：agy 把技能、子代理与客户端传入的 MCP 工具放在约 20,000 token 的固定额度里，额度满时悄悄丢掉最大的条目，所以宿主上的 agy 技能过多会挤掉 duoduo 的工具；ManageJob 因此放在单独的 `aladuo-jobs` 服务器上延迟加载，agy 进程启动后的第一轮可能调不到；agy 的对话历史保存在 `~/.gemini/antigravity-cli/` 下、不会自动清理（未证实推测，Antigravity CLI 的行为不在还原范围内）。

### 2.4 环境变量与配置文件放在哪里

持久化的设置分放在三处，读取者各不相同：`~/.config/duoduo/.env` 由 daemon 和 CLI 读取，`~/.config/duoduo/config.json` 只由 CLI 读取，`DUODUO_NODE_BIN` 只由 `bin/duoduo` 这个 bash wrapper 读取（confirmed）。

| 位置 | 放什么 | 谁在什么时候读取 |
|------|--------|------------------|
| `~/.config/duoduo/.env` | `ALADUO_*`、`ANTHROPIC_*`、`CLAUDE_CODE_EXECUTABLE`、渠道凭据（如 `FEISHU_APP_ID`） | daemon 启动时由 `loadHostDotEnv (B0e)` 读入 `process.env`，只补未设置或为空的键（`(e[o] === void 0 || e[o] === "")`（`loadHostDotEnv`）），`main (nIt)` 在启动最早期经 `loadDaemonHostDotEnv (nbt)` 调用它；v0.8.10 起只有 `ALADUO_DAEMON_TOKEN` 例外，`.env` 里的非空值覆盖进程环境里的值，所以轮换后的口令在下一次启动时生效（INTERNALS 6.1）。CLI 在执行 `daemon restart`、`upgrade`、`channel <kind> start` 与 `doctor`、适配器声明的渠道动词、`memory`、`spine` 之前也按同一规则读一遍（`daemon start` 之前不读），渠道凭据经这条路径进入渠道进程（只传适配器包清单列出的键，见 §6） |
| `~/.config/duoduo/config.json` | onboard 写入的 `mode`、`workDir`、`authSource`；可手工加入 `defaultRuntime` | CLI 每次启动或重启 daemon 前读取：用 `authSource` 覆盖进程环境里的认证来源，`workDir`、`defaultRuntime` 只在 `ALADUO_WORK_DIR`、`ALADUO_DEFAULT_RUNTIME` 未设置时补上。daemon bundle 不读这个文件 |
| 启动 `duoduo` 的 shell 启动文件，或进程管理器的环境 | `DUODUO_NODE_BIN` | 只有 `bin/duoduo` wrapper 读取：`NODE_BIN="${DUODUO_NODE_BIN:-node}"` |

v0.9.0 及以前还有一个可选文件 `~/.config/aladuo/config.json`，CLI 从中读取 `daemonUrl`、`pluginRoot`、`logLevel` 与各渠道的 `daemonUrl`。v0.9.1 删除了它：cli bundle 里不再有拼出这个路径的代码，渠道适配器的安装目录固定为运行时目录下的 `plugins/channels`，`ALADUO_PLUGIN_ROOT` 也不再被读取（`pluginRoot: $Te.join(oi({}, e).runtimeDir, "plugins", "channels")`，cli bundle 原文，所在函数没有真名，confirmed，否定性证据）。留在磁盘上的这个文件不再起作用。daemon bundle 不含 `config.json` 字面量，`~/.config/duoduo/config.json` 与这个旧文件都不读（confirmed，否定性证据）。

`DUODUO_NODE_BIN` 不能放 `.env`，因为读取它的只有 `bin/duoduo` 这个 bash wrapper：v0.9.1 与 v0.10.0 的包内 `dist/release/` 下的 JS 文件都不含这个字面量，wrapper 在任何 JavaScript 运行之前执行，也不读 `.env`；CLI 拉起渠道进程时用的是自己正在运行的 node（`process.execPath`），不经过 wrapper；v0.10.0 的 CLI 直接启动原生的 `duoduo-kernel` 可执行文件，不再用 node 拉起 daemon（`cli:resolveDaemonLaunchCommand (CF)`；§5.2）。以下关于 node 路径的行为属于 v0.9.0 与 v0.9.1：这个路径是 Homebrew 的版本化目录 `<前缀>/Cellar/<formula>/<版本>/bin/node`、而 `<前缀>/opt/<formula>/bin/node` 解析到同一个文件时，v0.9.0 与 v0.9.1 的 CLI 写进 launchd 条目与直接派生 daemon 时改用 `opt` 路径，daemon 派生 pi worker、tunnel watcher 与工具桥时同样如此（`oy = umt(process.execPath)`（`initNodeExecPathModule`）；`command: oy,`（`resolvePiWorkerCommand`）；v0.10.0 的 cli 删除了自己一侧的同一段逻辑，否定性证据），所以 `brew upgrade node` 删掉旧的版本目录后，launchd 重启与子进程派生不再失效（§5.2）。所以"PATH 被重置后 `duoduo` 找不到 node"的解决办法是把 `DUODUO_NODE_BIN` export 在启动 `duoduo` 的 shell 启动文件或进程管理器的环境里；写进 `.env` 只会让它随 daemon 的 `process.env` 传给 daemon 派生的会话，对 wrapper 没有作用（confirmed）。

daemon 最终看到哪些变量，还取决于平台（confirmed，静态阅读 `cli:collectLaunchdEnvironment (KGe)` 与 `cli:startDaemonAsDetachedProcess (JGe)`）。

macOS 上 daemon 由 launchd 托管，`daemon start` 启动一个没在运行的 daemon 时，以及 `daemon restart` 在服务未加载、又没有因 §5.2 所说的原因被拒绝时，CLI 重写 plist，把一份环境变量白名单写进去：`ALADUO_*`（`ALADUO_DAEMON_TOKEN`、`ALADUO_RUST_DAEMON` 与 `ALADUO_RUST_KERNEL` 除外）、`ANTHROPIC_*`、`CLAUDE_CODE_EXECUTABLE`、`PATH`、`HOME`、`LANG`、`LC_ALL`，由 `installAndLoad (cF)` 写入 plist 并加载服务。shell 里 export 的其他变量到不了 daemon，所以在 macOS 上 `.env` 是白名单之外的键进入 daemon 的唯一途径；反过来，plist 里已有的键优先于 `.env`，因为 `.env` 只补未设置的键。

服务已加载时，`duoduo daemon restart` 不重写 plist 里的环境变量（§5.2），所以改过的 shell 变量要 `duoduo daemon stop` 再 `start` 才进入 daemon，改过的 `.env` 重启即可生效。Linux 等其他平台上，CLI 直接派生 daemon 子进程，传入自己的全部环境变量（`env: t`（`cli:startDaemonAsDetachedProcess`））；`daemon restart` 在派生之前已经读过 `.env` 与 config.json。

有两个变量由 daemon 自己写进会话进程的环境，不应持久化（confirmed）。`ALADUO_CALLER_SESSION`（`tu = "ALADUO_CALLER_SESSION"`（`initCallerSessionEnvModule`））由 daemon 为每个会话派生的引擎进程设置为该会话的 key（pi 会话的 worker 环境是 `[tu]: $, [jg]: t.daemonSocketPath`（`createSessionManager`），Codex、Grok 与 agy 同样；Claude 会话经 `s[tu] = t.callerSession`（`createAgentSdkAdapter`）），会话里执行的 `duoduo session notify` 读取它，以这个会话的身份发送（§5.1）。daemon 在读入 `.env` 之后会从自己的环境里删除它（`delete process.env[tu]`（`main`）），所以写在 `.env` 或 shell 里的值不起作用。v0.9.0 起还有 `DUODUO_MCP_SOCKET` 与 `DUODUO_MCP_TOKEN`：daemon 只把它们写进 Grok 与 agy 会话的工具桥进程（`duoduo mcp-bridge`）的环境，值是 daemon socket 的路径和这个会话在 `/mcp` 端点上的口令（§4），口令随会话适配器签发与撤销，daemon 重启后全部失效（`uSe = "mcp-bridge", R6 = "DUODUO_MCP_SOCKET", I6 = "DUODUO_MCP_TOKEN"`（`initMcpBridgeModule`））；v0.9.1 里手工运行 `duoduo mcp-bridge` 缺这两个变量时报 "it is spawned by the daemon's ACP runtimes, not run by hand"，所以不要在 `.env` 或 shell 里设置它们；v0.10.0 的 cli 删除了这个子命令，也不再出现这两个变量名（否定性证据）。`CLAUDE_CODE_DISABLE_AUTO_MEMORY` 在每个 Claude 会话的环境里被设为 `1`（`s.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1"`（`createAgentSdkAdapter`）），即 Claude Code 自带的 auto memory 关闭，避免在 duoduo 的记忆之外再积累一份记忆；CHANGELOG 写明会话加载的 Claude settings 文件（如 `~/.claude/settings.json`）里的 `env` 条目仍可覆盖它，这一点由 Claude Code 决定，本文未实测（未证实推测）。

### 2.5 `duoduo daemon config` 报告的环境变量

`duoduo daemon config` 和 dashboard 调用 `system.config`，报告由 `buildSystemConfigReport (kRt)` 生成（confirmed）。报告里的每个值都由 `resolveEnvConfigEntry (Lr)` 求出：环境变量未设置或为空时，它返回报告自带的默认值，来源记为 `default`，默认值为 null 时记为 `unset`；变量设置了时返回变量值，来源记为 `env`，敏感变量的值显示为 `value: "***"`（`resolveEnvConfigEntry`）。报告只读 daemon 进程自己的 `process.env`，不读真正使用这些变量的代码，所以报告的默认值是报告函数里另写的一份。下表列出 v0.9.1 报告覆盖的全部键，默认值照抄 `buildSystemConfigReport`（confirmed）。v0.9.1 从报告里删掉了六个键：`heartbeat_ms`（变量 `ALADUO_SESSION_HEARTBEAT_MS`）、`runtime_lock_heartbeat_ms`（变量 `ALADUO_RUNTIME_LOCK_HEARTBEAT_MS`）、`pull_limit`、`pull_wait_ms`、`subscribe_replay_limit` 与 `log_latency_stages`（变量 `ALADUO_LOG_LATENCY_STAGES`），这些变量名在 v0.9.1 的 daemon 与 cli bundle 里都不再出现，写在 `.env` 里也不起作用；`max_concurrent_channel` 不再回退到旧变量 `ALADUO_SESSION_MAX_CONCURRENT`，daemon 构造并发池时同样只读 `ALADUO_SESSION_MAX_CONCURRENT_CHANNEL`，没有时为 10（`maxConcurrentChannel: Number(process.env.ALADUO_SESSION_MAX_CONCURRENT_CHANNEL ?? 10)`（`main`），confirmed，否定性证据）：

| 分组 | 键 | 环境变量 | 报告的默认值 |
|------|----|----------|--------------|
| network | `port` | `ALADUO_PORT` | 20233 |
| network | `daemon_host` | `ALADUO_DAEMON_HOST` | 127.0.0.1 |
| sessions | `max_concurrent_channel` | `ALADUO_SESSION_MAX_CONCURRENT_CHANNEL` | 10 |
| sessions | `max_concurrent_job` | `ALADUO_SESSION_MAX_CONCURRENT_JOB` | 6 |
| sessions | `idle_ms` | `ALADUO_SESSION_IDLE_MS` | 3600000（1 小时） |
| cadence | `interval_ms` | `ALADUO_CADENCE_INTERVAL_MS` | 2220000（37 分钟） |
| transfer | `notify_unconsumed_hours` | `ALADUO_NOTIFY_UNCONSUMED_HOURS` | 1 |
| logging | `log_level` | `ALADUO_LOG_LEVEL` | info |
| logging | `sdk_debug`、`log_session_lifecycle`、`log_runner_tool_events`、`log_runner_thought_chunks` | `ALADUO_SDK_DEBUG`、`ALADUO_LOG_SESSION_LIFECYCLE`、`ALADUO_LOG_RUNNER_TOOL_EVENTS`、`ALADUO_LOG_RUNNER_THOUGHT_CHUNKS` | false |
| logging | `telemetry_enabled` | `ALADUO_TELEMETRY_ENABLED` | true |
| paths | `work_dir`、`kernel_dir`、`bootstrap_dir` | `ALADUO_WORK_DIR`、`ALADUO_KERNEL_DIR`、`ALADUO_BOOTSTRAP_DIR` | daemon 解析出的路径 |
| paths | `meta_prompt_path` | `ALADUO_META_PROMPT_PATH` | 无（`unset`） |

另有 `sdk` 一组来自 `buildSdkConfigReport (SRt)`；kernel 里有分区定义时还有 `subconscious` 一组，列出每个分区的 `enabled`、`cooldown_ticks` 和 `max_duration_ms`（confirmed）。

报告与实际行为有三处不一致，排查配置问题时要以实际读取变量的代码为准（confirmed）。

1. **日志级别的默认值。** 报告在变量未设置时显示 info（`"ALADUO_LOG_LEVEL", "info"`（`buildSystemConfigReport`）），但日志模块实际的默认级别是 warn，只有 `NODE_ENV` 为 `development` 时才是 info（`e.NODE_ENV === "development" ? "info" : "warn"`（`resolveLogLevel`））。所以未设置 `ALADUO_LOG_LEVEL` 时，报告写着 info，日志里却只有 warn 以上的条目。
2. **只读端口。** daemon 在 `ALADUO_PORT` 未设置时还会读 `PORT`（`process.env.ALADUO_PORT ?? process.env.PORT ?? 20233`（`main`）），报告不看 `PORT`。设置了 `PORT` 的环境里，报告显示 20233，实际监听的是 `PORT` 的值。
3. **远程监听地址。** 报告在 `ALADUO_DAEMON_HOST` 未设置时显示 127.0.0.1（`"ALADUO_DAEMON_HOST", "127.0.0.1"`（`buildSystemConfigReport`））。实际上，这个变量未设置时 daemon 不开远程监听；只有它、`ALADUO_DAEMON_TOKEN` 和 `ALADUO_REMOTE_PORT` 都设置时才开（`resolveRemoteListenerConfig (XRt)`，见 §4）。
v0.9.0 及以前还有第四处：报告里的 `pull_wait_ms` 由渠道客户端读取，不由 daemon 读取；v0.9.1 删掉了这个键，cli 的 stdio 客户端也不再读 `ALADUO_PULL_WAIT_MS`（confirmed，否定性证据）。

cadence 间隔还有一处差别：报告原样显示变量值，而心跳计时器经 `readEnvIntegerOrFallback (yRt)` 读取（`"ALADUO_CADENCE_INTERVAL_MS", 222e4, 1e3`（`main`）），值不是整数或小于 1000 时改用默认的 2220000，并写一条 `"[pid0] invalid env integer, using fallback"`（`readEnvIntegerOrFallback`）警告（confirmed）。

DuoDuo Manager（Swift 菜单栏应用，`openduo/duoduo-manager`，2026-09-24 的 `93a214e`）在 `Sources/Models/DashboardModels.swift` 里另存了一份报告键到环境变量的对照表，用于在界面上显示变量名。这份表比 v0.8.7 的报告少五个键（`notify_unconsumed_hours`、`kernel_dir`、`log_runner_tool_events`、`log_runner_thought_chunks`、`log_latency_stages`），还多出一个 `meta_max_quiet_ticks` → `ALADUO_META_MAX_QUIET_TICKS`。报告函数从 v0.8.4 到 v0.9.0 没有变化；v0.8.7 的 daemon 与 cli bundle 里都没有这个变量名，也没有这个键（confirmed，否定性证据），所以 Manager 显示的这一项在 v0.8.7 上不起作用，v0.9.1 的两个 bundle 里同样没有它（confirmed，否定性证据）。

---

## 3 目录与文件

运行时把状态分放在两个目录：`~/aladuo`（内核，kernel_dir）放提示词、配置和记忆，是一个 git 仓库；`~/.aladuo`（运行时目录，runtime_dir）放事件日志、会话、job、锁与 socket。带点的是运行时数据，不带点的是内核。两者都可以用环境变量改位置（`ALADUO_KERNEL_DIR`、`ALADUO_RUNTIME_DIR`，由 `resolveRuntimePaths (uv)` 解析，confirmed），所以实际路径应该用 `duoduo daemon config` 查询，不要假设。

### 3.1 内核目录 `~/aladuo`

内核的出厂文件来自包内 `bootstrap/`，只在缺失时复制：内核目录为空时整份复制，内核已有内容时只补缺失的文件，已有文件不覆盖（`initializeRuntime (pkt)` 在每次启动时执行复制，confirmed；代码证据见 INTERNALS 11.5）。所以升级 npm 包不会更新内核里已有的分区提示词、记忆板和配置，要用新版分区提示词须按 §5.3 显式刷新。

出厂目录里有四项不复制进内核：顶层的 `var/`、`roles/` 两个目录和 `meta-prompt.md`、`dashboard.html` 两个文件（`AG = new Set(["var", "roles"]), NG = new Set(["meta-prompt.md", "dashboard.html"])`（`initRuntimeInitializationModule`），confirmed）。daemon 每次直接从出厂目录读取面板页面。身份提示 `meta-prompt.md` 与 v0.8.7 新增的角色文本 `roles/main.md`、`roles/member.md` 按两个位置查找：先找 `ALADUO_META_PROMPT_PATH` 指向的文件（角色文本在它所在目录的 `roles/` 下），再找出厂目录下的同名文件（`Dg.join(uv().bootstrapDir, "meta-prompt.md")`（`resolveMetaPromptText`）；`Dg.join(uv().bootstrapDir, "roles", `（`resolveRolePromptText`））。出厂目录由 `resolveRuntimePaths (uv)` 给出：设置了非空的 `ALADUO_BOOTSTRAP_DIR` 时用它，否则用按包位置推出的 `<包根>/bootstrap`（`t.ALADUO_BOOTSTRAP_DIR?.trim() || Lt.join(Ble, "bootstrap")`（`resolveRuntimePaths`）），confirmed，代码证据见 INTERNALS 2.1。v0.9.0 及以前，这两个函数只看 `ALADUO_META_PROMPT_PATH` 与 `ALADUO_BOOTSTRAP_DIR` 两个变量，不使用按包位置推出的默认目录，所以两个变量都没设置的部署运行时没有身份层和角色文本；CHANGELOG 把 v0.9.1 的改动列为修复（"Sessions on hosts that do not set `ALADUO_BOOTSTRAP_DIR` ran without the identity layer."）。所以从 v0.9.1 起不需要为身份层设置任何变量，升级后的第一轮，原来缺身份层的部署的每个会话系统提示都会变一次。身份提示与角色文本仍不能在 `~/aladuo` 里修改，只能改出厂目录或 `ALADUO_META_PROMPT_PATH` 指向的文件；改包内的 `bootstrap/` 会在下一次升级时被覆盖。

| 路径 | 内容 |
|------|------|
| `CLAUDE.md` | 内核引导 |
| `claude-runtime.md`、`codex-runtime.md`、`grok-runtime.md`、`pi-runtime.md` | 四个引擎的说明，只在由 v0.9.0 及以前初始化的内核里有；v0.9.1 的出厂目录不再带这四份文件，已有的副本不会被删除（§2.3） |
| `config/runtime.md` | 全局配置层，只读取模型选择类键（§3.4） |
| `config/<kind>.md` | 按渠道种类的配置层；出厂有 `acp`、`feishu`、`stdio`、`job` 四份 |
| `memory/` | 记忆板 `memory/CLAUDE.md`（上游 broadcast board）与 `entities/`、`topics/`、`fragments/` 等子目录 |
| `subconscious/` | 后台分区提示词（每个分区一个目录）、`playlist.md`（轮转表）与分区总纲 `subconscious/CLAUDE.md` |

内核目录不是 git 仓库时，daemon 启动时的初始化执行 `git init`、写入 `.gitignore`、`git add .`，并以 "memory: genesis" 为说明提交第一个 commit；已经是仓库时，只把 `.gitignore` 模板里缺少的行追加进去（`await w0e(e.kernelDir)`（`initializeRuntime`），confirmed）。`.gitignore` 排除 `memory/fragments/`、`memory/state/`、`memory/effectiveness/`、`subconscious/inbox/`、`.claude/`、`*.tmp`、`CLAUDE.local.md` 与 `config/runtime.md`；模板注释说明，`config/runtime.md` 被排除是因为模型配置可能含有凭据形态的值。这些文件不在 git 历史里，不能靠 `git revert` 恢复。

初始化之后的提交由 `memory-committer` 分区在心跳里完成：它只暂存白名单内的路径（记忆板、`memory/entities/`、`memory/topics/`、除根目录 `subconscious/CLAUDE.md` 外的分区 `CLAUDE.md`、`playlist.md`、`config/**/*.md`），每次运行至多提交一次，不改任何文件内容；改动全是空白或行序调整、或 git 正被占用（存在 `.git/index.lock`）时这次不提交，本次运行期间还在被修改的文件留到下次（分区提示词原文 `subconscious/memory-committer/CLAUDE.md`）。按 `duoduo-runtime-admin` 技能刷新分区提示词时，流程最后提交的那一次 commit 就是回退点，出问题时 `git revert` 这次提交（§5.3）。

v0.9.0 及以前，daemon 启动时还会退休上游不再发布的出厂分区 `memory-weaver` 与 `cadence-executor`（把 `schedule.enabled` 改为 `false` 并写 `.retired` 标记）。v0.9.1 删除了这项一次性迁移，CHANGELOG 把升级下限定为 0.8.0；`initializeRuntime` 不再调用任何退休步骤（confirmed，`initializeRuntime (pkt)` 的步骤序列）。按 CHANGELOG，早于 0.8.0 的安装要先升级到 v0.9.0 并启动一次，由它完成这些迁移，再升级到 v0.9.1（§5.3）。v0.9.1 起没有 `schedule.cooldown_ticks` 的分区不再被调度，daemon 日志写 `has no schedule.cooldown_ticks, so it is not scheduled`（`parsePartitionDefinition`）；出厂的 `subconscious/CLAUDE.md` 也改为写明 `cooldown_ticks` 由 owner 设定（INTERNALS 第 11 节）。

### 3.2 运行时目录 `~/.aladuo`

运行时目录分三部分：`var/` 是全部事件溯源数据，`run/` 是锁、socket 与进程输出，`plugins/channels/` 是渠道适配器的安装目录；v0.9.0 起另有 `agy/`，放 daemon 写给 agy 的代理定义（`resolveAgyRuntimeDir (xSe)`）。`var/` 与 `run/` 下 daemon 使用的路径都由 `resolveRuntimePaths (uv)` 派生（confirmed）；`run/` 下只由 CLI 写的文件与适配器安装目录由 CLI 决定（§5.2、§6）。

```
~/.aladuo/
├── var/
│   ├── events/                    # 事件日志（上游 Spine，WAL），按天分片 YYYY-MM-DD.jsonl
│   │   └── index/by_id.jsonl      #   唯一的索引，没有 by_session
│   ├── sessions/<hash>/           # 每会话状态文件、inbox/ 与 mailbox/pending/（v0.9.1 起没有 notes.jsonl）
│   ├── ingress/<hash>/            # 入站快照
│   ├── outbox/                    # 出站记录：按来源分目录（如 stdio/）、replay/、index/（v0.9.1 起没有 .pending_queue.jsonl）
│   ├── usage/<session>.jsonl      # 成本与 token 账本，只追加，无自动保留
│   ├── telemetry/*.jsonl          # 遥测指标，每条一行 JSON（按日期命名未证实，INTERNALS 12.2）
│   ├── jobs/{active,archive}/     # job 文件
│   ├── subconscious/<分区>/inbox/ # 分区收件箱，运行时向这里投递任务单
│   ├── meta/partitions/           # 分区运行状态与退休标记
│   ├── channels/<id>/             # 渠道实例数据（实例描述文件 descriptor.md）
│   ├── registry/dedup.jsonl       # 去重记录，只增不减；v0.9.1 起 registry/ 下只有这一个文件
│   └── daemon-restart-reason.json # 只在 CLI 发出重启到新 daemon 启动之间存在（§5.2）
├── agy/.agents/agents/            # v0.9.0：agy 的代理定义，每次 daemon 启动重写（§2.3）；agy 进程的工作目录是 agy/
├── run/
│   ├── locks/                     # 只有进程写锁 daemon-writer.json
│   ├── daemon.sock                # 完整控制面，权限 0600（§4）
│   ├── daemon.stdout.log、daemon.stderr.log              # macOS 上 launchd 托管时的输出
│   ├── daemon-supervisor.log、daemon-supervisor.pid.json # 其他平台上 CLI 拉起 daemon 时的输出与 pid
│   └── upgrade.log                # 在会话内执行 duoduo upgrade 时，脱离会话的升级进程的输出
└── plugins/channels/<kind>/       # 渠道适配器安装目录，含 run/pid.json 与 run/plugin.log
```

分区收件箱的路径是 `join(e, "subconscious", t, "inbox")`（`partitionInboxDirFromVar`），在运行时目录的 `var/` 下，不在内核里；内核的 `subconscious/inbox/` 只是出厂脚手架里的空目录，运行时不向它投递。v0.9.1 从路径表和 `initializeRuntime (pkt)` 的建目录列表里去掉了 `var/cadence/` 与 `run/queue_offsets/`，也不再写 `var/registry/status.json`、`var/outbox/.pending_queue.jsonl`、会话目录下的 `mailbox/notes.jsonl` 与各会话的 drain 租约文件（`resolveRuntimePaths (uv)` 的返回值里没有这些路径，bundle 里也没有这些文件名，confirmed，否定性证据）；从旧版升级来的运行时目录里留着的这些目录和文件不再被读写，可以删除。

事件日志每行是一条 JSON 事件，字段为 `type, source, session_key, payload, routing_hint?, id, ts`；`id` 与 `ts` 由 `createSpineEvent (Yt)` 在构造事件时生成，随后由 `atomicAppendEvent (Xt)` 追加进当天的分片（confirmed）。落库的事件类型全集见 INTERNALS 附录 B.1。读这些文件的方法见 §5.6。

### 3.3 锁与 drain 串行

v0.9.1 的 `run/locks/` 里只有一个锁文件，另有两把只在进程内存里的锁，各管一件事（confirmed；代码证据见 INTERNALS 8.2）。README 说会话 actor 的并发由 "lease locks" 控制，在 v0.9.1 的代码里对应的是下面三项。

- **进程写锁** `run/locks/daemon-writer.json`：`main (nIt)` 在启动早期由 `acquireRuntimeWriterLock (MW)` 取得，保证一个数据目录只有一个 daemon 在写；取不到时启动失败，报 `Runtime lock already held by pid=`（`main`）。锁文件里的 pid 已不存在、机器重启过或心跳超时，都视为过期锁，可以被新 daemon 覆盖。
- **每个会话至多一个 drain 循环**：会话管理器为每个会话键在内存里保留一个 actor，actor 的 drain 还没结束时再要启动一个，会话管理器拒绝并记 `[session-manager] refused to start a second drain loop`（`createSessionManager`）。v0.9.0 及以前另有落盘的 drain 租约文件 `run/locks/<会话键哈希>.json`，处理期间每 30 秒续期；v0.9.1 删除了它，同一会话的 drain 只靠这一项和进程写锁保证不并发。
- **按会话键的进程内互斥** `runWithSessionMutex (zi)`：不落文件，让同一会话的状态文件改动串行执行。

### 3.4 配置文件与生效时机

daemon 从三层 Markdown 配置读取会话的运行方式，但三层并不对每个键都生效：行为键（`prompt_mode`、`runtime`、工具列表、工作目录等；v0.9.1 删除了 `stream` 与 `additionalDirectories`，写着它们的配置不报错、只是不起作用）与提示词只在种类层与实例层之间取值，实例层优先；只有模型选择类键（`claude.model_profiles`、`claude.model_aliases`、`<runtime>.model`、`<runtime>.effort`）在全局 `runtime.md`、种类、实例三层逐键合并（`prompt_mode: o?.prompt_mode ?? i?.prompt_mode ?? "append"`（`buildEffectiveChannelConfig`）；`source: "global"`（`buildEffectiveChannelConfig`），confirmed）。配置分层的完整规则见 INTERNALS 9.3，面向产品的说明见 GUIDE 2.6。

| 文件 | 作用 | 修改后何时生效 |
|------|------|----------------|
| `~/.config/duoduo/.env` | 见 §2.4 | daemon 重启后（daemon 是分离的后台进程，不热加载）；渠道凭据要重启对应渠道进程 |
| `~/.config/duoduo/config.json` | 见 §2.4 | 经 CLI 下一次启动或重启 daemon 时 |
| `kernel/config/runtime.md` | 全局配置层，只读取模型选择类键 | 下一次 drain 重新读取 |
| `kernel/config/<kind>.md` | 种类配置层：按渠道种类的行为键、模型选择类键与种类提示词，`<kind>` 取自触发这次运行的事件的 `source.kind` | 下一次 drain 重新读取 |
| `var/channels/<id>/descriptor.md` | 实例配置层：单个渠道实例的覆盖与实例提示词 | 下一次 drain 重新读取；只有凭据或进程环境变化才需要重启渠道 |

写在配置里的 `runtime` 值必须是 duoduo 认识的值，写错时被拒绝，不会悄悄换成下一层或默认引擎（confirmed；代码证据见 INTERNALS 9.3、10.1、11.3）。合法取值是 `claude`、`codex`、`grok`、`agy`、`pi` 与 `void`（`agy` 自 v0.9.0 起）；`void` 只给会话从不运行模型的渠道插件用，job、分区和全局默认引擎都不接受它（`validateRunnableRuntimeValue (pf)`）。实例层的有效值仍覆盖种类层的错误值（`resolveLayeredChannelRuntime (qa)`）。写在四个位置时各有什么后果，见 §2.3；升级前怎样找出并改正写错的值，见 §5.3。

job 没有自己的种类层，这一点与出厂文件的说明不同（confirmed；代码证据见 INTERNALS 3.5）。drain 按锚点事件的来源种类选种类文件：按调度规则触发的运行，锚点是 60 秒扫描器写入的 `job.spawn` 事件，来源种类是 cadence（`kind: "cadence"`（`scanAndSpawnDueJobs`）），读的是包内不存在的 `config/cadence.md`；由 Notify 等投递唤醒的运行，来源是 route。`config/job.md` 只在 pi 引擎的 job 会话里被读取，而且只取 `pi.model` 与 `pi.effort`（`channel_kind: "job"`（`createSessionManager`））；对 Claude、Codex、Grok、agy 的 job，`job.md` 的其余键和正文都不生效。job 自己的设置写在 job 文件的 frontmatter 里。

---

## 4 控制面与访问控制

daemon 对外有三个监听器，共用一套路由，只在权限上不同：本机 TCP 端口只读，unix socket 提供完整控制（v0.9.0 起另带按会话口令访问的 `/mcp` 端点），远程监听需要三项配置齐全并使用 bearer token（confirmed，另注的除外；代码证据见 INTERNALS 6.1）。

1. **TCP `:20233`（只读）**。端口取 `ALADUO_PORT`，默认 20233（`process.env.ALADUO_PORT ?? process.env.PORT ?? 20233`（`main`）），只监听 loopback（`host: "127.0.0.1"`（`createDaemon`））。`/rpc` 只放行七个只读方法：`system.status, usage.get, job.list, spine.tail, spine.activity, system.runtime.info, system.config`（方法名取自一个没有真名的模块级常量；前六个已在 v0.8.4 的还原 daemon 上经 TCP 逐个调用当时全部 36 个方法实测，`spine.activity` 是 v0.8.9 加入的，见 INTERNALS B.3）；其余方法返回 JSON-RPC `-32601`（`Method not available on read-only endpoint`（`READ_ONLY_METHOD_ERROR`）），HTTP 状态仍是 200，不是连接层拒绝。`/ws` 在这个端口上返回 HTTP 426（`upgrade_required`（`createDaemon`）），响应体附上 `socket_path`，告诉需要完整控制的客户端改连 unix socket。这个监听器还检查 Host 与 Origin 头，只接受 `127.0.0.1`、`localhost`、`::1`，用来防 DNS rebinding（`Host header not allowed`（`createDaemon`））；除 `/healthz`、`/dashboard`、`/readyz` 三个路由外，每个请求都受这项检查，包括没有注册的路径（`let T = H.routeOptions.url;`（`createDaemon`））。这三个端点也不受只读限制。"只读"只表示不能改状态，不表示内容经过脱敏：放行的 `spine.tail` 返回事件日志里的原始事件，包括消息与通知正文、`external.record` 的 payload 和入站快照路径；`spine.cat` 的 `redact: "external"` 不在这个端口上提供（confirmed，在 v0.8.4 的还原 daemon 上实测，见 INTERNALS 6.1）。所以本机任何能连到 `127.0.0.1` 的进程都能读到全部事件正文。
2. **unix socket（完整控制）**。默认路径 `<runDir>/daemon.sock`，可用 `ALADUO_DAEMON_SOCKET` 覆盖。daemon 启动时要求 socket 所在目录属于当前用户且权限为 0700，否则拒绝启动（`mode 0700`（`createDaemon`））；`listen` 之后把 socket 文件权限设为 0600（`chmod(Y, 384)`（`createDaemon`））。所以访问控制就是文件系统权限：只有本机同一个操作系统用户能打开它，没有应用层口令。daemon 在应用层不区分调用者，日志也不记录调用者，例如同一用户的任何进程（包括 agent 会话里的 Bash）都能经它调用 `job.create`（在 v0.8.4 的还原 daemon 上实测，见 INTERNALS 10.1）。socket 路径超过 104 字节时 daemon 拒绝启动。CLI 与渠道适配器默认走这条路径。v0.8.7 起，这个监听器和远程监听器的 `/rpc` 请求体上限等于 WebSocket 消息上限：`wsDefaultMaxPayload (QRt)` 读出 ws 库的默认 `maxPayload`，`createDaemon` 把它设为这两个监听器的 `bodyLimit`（`bodyLimit: n`（`createDaemon`）），随包 ws 库的默认值是 104857600 字节（100 MiB）；只读 TCP 端口没有设置 `bodyLimit`，仍是 fastify 的默认上限 1 MiB（confirmed）。所以能经 `/ws` 上传的文件，经 socket 的 `/rpc` 也能上传。v0.8.4 新增的 `memory.read`、`spine.cat`、`spine.record` 三个方法不在只读集合里，只能经这里或远程监听器调用（INTERNALS 6.1）。v0.9.0 起这个监听器（只有它）还有一个 `POST /mcp` 路由，是 Grok 与 agy 会话调用 duoduo 自操作工具的 MCP 端点：请求必须带 `Authorization: Bearer <口令>`，口令由会话的引擎适配器在启动时向 daemon 内存里的注册表签发、关闭时撤销，查不到时返回 401；每个口令只对应一个会话身份和一组工具（`registerSessionMcpRoute (bIe)`；`createSessionMcpRegistry (dp)`；`bIe(r, e.sessionMcp ?? dp());`（`createDaemon`），confirmed，静态阅读）。引擎不直接连 socket，而是启动 `node <包>/dist/release/cli.js mcp-bridge` 作为 stdio MCP 服务器，由它把每行 JSON-RPC 转发到 `/mcp`（§2.4）。这个路由不在只读 TCP 端口和远程监听器上，引擎进程与 daemon 总在同一台主机上；它没有扩大访问面，能打开 socket 的进程本来就能调用全部方法（INTERNALS 6.1）。
3. **可选的远程监听器**。`ALADUO_DAEMON_HOST`、`ALADUO_DAEMON_TOKEN`、`ALADUO_REMOTE_PORT` 三项齐全才打开（`resolveRemoteListenerConfig (XRt)`），即使 HOST 是 loopback 地址也会打开；缺任何一项时不打开。两种缺项会让 daemon 启动失败：HOST 是非 loopback 地址却没有 TOKEN（`remote exposure requires ALADUO_DAEMON_TOKEN`（`resolveRemoteListenerConfig`）），或 HOST 非 loopback、有 TOKEN、却没有 REMOTE_PORT（`remote exposure requires an explicit ALADUO_REMOTE_PORT`（`resolveRemoteListenerConfig`））。REMOTE_PORT 必须与只读端口不同。在 v0.9.1，TOKEN 用 `duoduo daemon token new [--force]` 生成：CLI 把它写进 `~/.config/duoduo/.env` 并把文件权限设为 0600；已有 TOKEN 时必须加 `--force` 才会轮换，因为轮换会让所有已连接的远程渠道适配器失效（静态阅读 v0.9.1 的 cli，见 INTERNALS 6.1）；v0.10.0 的 cli 删除了这个命令，上游 CHANGELOG 写明这个监听器也随 Rust daemon 一起取消。这个监听器上的每个请求都要求 `Authorization: Bearer <token>`，`/healthz`、`/dashboard`、`/readyz` 和没有注册的路径也不例外，比较的是两者的 SHA-256 摘要，用常数时间比较（`timingSafeEqual`（`createDaemon`））；所以经远程监听器打开 dashboard 时浏览器也必须带这个头。

Dashboard 在 `http://localhost:20233/dashboard`，是包内的单文件 HTML（`bootstrap/dashboard.html`），由 daemon 直接读取并返回，没有构建步骤、额外端口或前端框架。v0.8.9 重写了这个页面：原来每个活跃实体一个图形的信号条换成活动泳道，最近 15 分钟或 1 小时里有过事件的每个会话、job 或后台分区各占一条；另有一行清单，可展开成列出全部实体的抽屉；事件流把每次工具调用和它的结果配成一对，所以出错的工具调用能直接看到；job 显示下一次运行时间；时间按浏览器所在时区显示，主题可选浅色、深色或跟随系统（上游 CHANGELOG 与 v0.8.9 包内 `dashboard.html`，页面细节没有逐项核对）。v0.9.0 的页面把 agy 会话计入缓存命中率：agy 的分母是新输入加缓存读取，写入缓存只记录、不计入（包内 `dashboard.html` 的 `blendedCacheRate`，原文注释 "its cache_create is tracked, never summed"；用量字段见 INTERNALS 7 的关键数据结构）。泳道的数据来自 v0.8.9 新增的 `spine.activity`，下一次运行时间来自 `job.list` 新增的 `next_run_at`（INTERNALS 5.4、10.4）。页面经 `POST /rpc`（JSON-RPC 2.0）与 daemon 通信，调用的七个方法与只读端口放行的集合相同，所以走只读 TCP 端口即可（confirmed，对照 `dashboard.html` 里的 `rpc("…")` 调用与 INTERNALS B.3）：

| 方法 | 用途 |
|------|------|
| `system.status` | 健康状态、会话、心跳与分区概况 |
| `usage.get` | 成本与 token 账本（dashboard 传 `{mode:"totals"}`） |
| `job.list` | 任务列表（dashboard 传 `{summary:true}`） |
| `spine.tail` | 最近的事件日志条目 |
| `spine.activity` | 活动泳道：窗口内每个事件的时间、会话键、类型与是否为出错的工具结果，不含正文（v0.8.9） |
| `system.runtime.info` | 运行时信息 |
| `system.config` | 生效的配置及其来源（环境变量或默认值） |

控制面方法的全集见 INTERNALS 附录 B.2，只读端口放行的方法见附录 B.3。探测只读端口与 socket 的实测记录见 §7.5。

**远程分享 dashboard（v0.8.9 起，v0.8.10 改为两种分享）。**`duoduo dashboard share [--ttl <分钟>] [--max-viewers <n>]` 打开 owner 分享，加 `--public` 打开 public 分享；两种可以同时运行，启动一种只替换同一种正在运行的分享；`--status` 列出每个分享的到期时间、观看人数与 PIN 使用情况，`--stop` 结束全部分享，`--stop --owner` 或 `--stop --public` 只结束一种（`"dashboard.share_status"`（`cli:runDashboardSubcommand`））。CLI 调用 daemon 的 `dashboard.share`、`dashboard.share_public`、`dashboard.share_status`、`dashboard.share_stop`，这些方法只在 unix socket 与远程监听器上提供。每个分享打印三个链接（浏览器、飞书与 Lark 侧边栏）和一个单独一行的 6 位 PIN，页面先要求输入 PIN；上游技能要求链接与 PIN 分两条消息发送，owner 链接只发给 owner 的私聊（`cli:renderShare`；`skills/duoduo-runtime-admin/references/dashboard-share.md`）。v0.8.10 起分享出去的不再是只读 TCP 端口，而是 daemon 为这个分享在运行目录里开的 unix socket 监听器：owner 链接能看到本机 dashboard 能看到的内容（只读方法与受限的 `spine.cat`，包括消息正文），public 链接只看到"小镇"视图，会话与 job 用假名，工具只显示类别，消息与工具文本不出主机。同时观看人数默认 owner 2、public 20，超出的连接得到 503；连续 5 次 PIN 错误会结束分享并通知主会话；默认 60 分钟到期，daemon 重启即结束分享（INTERNALS 6.1）。宿主上的 tailcat 必须恰好是 v0.8.0，否则 daemon 拒绝每一次分享，所以 tailcat 要与 duoduo 同时升级（v0.7.0 不能服务 unix socket，技能原文）。分享的 socket 路径超过 unix socket 地址的长度上限时启动失败，报错建议缩短 `ALADUO_RUNTIME_DIR` 或 `ALADUO_DAEMON_SOCKET`。

---

## 5 日常运维命令

日常运维全部经 `duoduo` CLI 完成。会改变运行中系统的两个操作是重启 daemon 与升级，两者都应该带理由：理由会告诉受影响的会话，没有理由的会话只能猜测自己为什么被打断。

### 5.1 命令一览

下表来自 v0.8.4 的 `duoduo --help` 与各子命令的帮助，v0.8.5 与 v0.8.6 的 cli 打包文件都与 v0.8.4 逐字节相同（confirmed）；v0.8.7 的变化写在表后，v0.10.0 增加与删除的命令直接写在表里。`duoduo memory` 不在顶层帮助里，但 CLI 会分派它。

| 命令 | 用途 |
|------|------|
| `duoduo onboard` | 首次配置，只写配置文件后退出（§2.1） |
| `duoduo [chat]` | 在终端里对话，这就是 stdio 渠道，CLI 自带，不需要单独安装（§6） |
| `duoduo daemon start\|stop\|restart\|status\|config\|logs` | daemon 生命周期与诊断（`cli:runDaemonCommand (Xot)`）；v0.10.0 删除了 `duoduo daemon token new` |
| `duoduo console [-n <name>]` | v0.10.0 起：查看并操作本机全部会话的终端控制台。cli 只找到 `duoduo-kernel` 并把参数原样交给它，界面在 kernel 里（`cli:runKernelTerminalCommand (N9)`） |
| `duoduo channel cli send` | v0.10.0 起：会话向控制台的操作者发消息或提问，同样转交 `duoduo-kernel`；`cli` 渠道是内建的，只有 `send` 一个动词（`cli:isCliChannelSendCommand (Ufe)`、`cli:renderCliChannelVerbError (Gfe)`） |
| `duoduo usage quota [--json]` | v0.10.0 起：按引擎打印订阅额度各窗口的用量与重置时间，Claude 另列每个会话的份额；经 RPC `usage.get` 的 `quota` 模式取数（`mode: "quota"`（`cli:runUsageSubcommand`）；`cli:formatQuotaReply (Ape)`） |
| `duoduo daemon uninstall` | 只在 macOS 上提供：卸载 launchd 服务并删除 plist |
| `duoduo upgrade [version] [--wake …]`、`duoduo --version` | 升级（§5.3）；`--version` 直接读包自身的 `package.json`，不需要 daemon（`"unknown"`（`cli:readCliPackageVersion`）） |
| `duoduo session list\|alias\|notify\|wake\|compact\|model\|effort\|config\|archive` | 列出会话、起别名、发通知、预约一次唤醒、排队 `/compact`、改模型与推理力度、读写渠道可改的配置、归档（`runSessionSubcommand (yHe)`）。在会话里执行的 `notify` 以该会话的身份发送，见表后说明 |
| `duoduo job list\|read\|archive\|interrupt\|reschedule` | job 处置（§5.4，`runJobSubcommand (Jet)`） |
| `duoduo memory check\|reclaim\|board-lint\|entity-lint\|node-lint` | 测量记忆树并向分区收件箱投递任务单；`reclaim` 删除陈旧的孤立节点（§5.5，`runMemoryCommand (Zst)`） |
| `duoduo spine cat\|show` | 读事件日志：`cat` 输出按条件筛选的对话记录，`show` 输出一条事件的完整 JSON，接受并忽略 `--json`（`runSpineCommand (uot)`，解析与执行在 `cli:parseSpineArgs (_Ce)` 与 `cli:executeSpine (hCe)`；§5.6） |
| `duoduo channel install\|list`、`duoduo channel <kind> start\|stop\|status\|logs\|doctor`、`duoduo channel <kind> <适配器声明的动词>` | 渠道适配器的安装、生命周期与适配器自带的命令（§6） |
| `duoduo prompts [name]` | 列出或打印命名提示词（`runPromptsSubcommand (stt)`） |
| `duoduo dashboard share [--public] [--ttl <分钟>] [--max-viewers <n>] \| --status \| --stop [--owner \| --public]` | v0.8.9 起：经 tailcat 临时分享 dashboard，v0.8.10 分 owner 与 public 两种并要求 PIN（§4 末尾，`runDashboardSubcommand (Zet)`） |
| `duoduo mcp-bridge` | 只在 v0.9.0 与 v0.9.1 里：不在帮助里，由 daemon 为 Grok 与 agy 会话派生的 stdio 工具桥，把 MCP 请求转发到 socket 的 `/mcp`；手工运行时缺 `DUODUO_MCP_SOCKET`、`DUODUO_MCP_TOKEN` 即报错退出（§2.4、§4）。v0.10.0 的 cli 删除了它 |

v0.8.7 的 cli 有三处新用法（confirmed，帮助文本与代码）。`duoduo session alias <session_key> main --move` 把一个渠道会话设为主会话、从当前持有者那里移过来，`--clear` 去掉别名；帮助文本写明在会话内部只有当前主会话可以改它（`" Inside a session only the current main may change it."`（`cli:sessionHelpText`））。CLI 判断自己是否在会话内：环境里有 `ALADUO_CALLER_SESSION` 就算在会话内，否则看自己是不是 daemon 进程的后代，判断不了也按在会话内处理，所以改主会话要在 daemon 进程树之外的终端里执行（INTERNALS 8.6）。`duoduo session list` 有主会话时多出 `MAIN` 列，主会话标 `main since <时间>`，多个会话同叫 `main` 时各标 `main? (ambiguous)`（`"main? (ambiguous)"`（`cli:renderSessionMainColumn`）），`--json` 的行带 `main` 与 `main_since`。`duoduo daemon status` 只在多个会话同叫 `main` 时多打印一行 `main: ambiguous — <数目> sessions are aliased main` 并逐个列出这些会话；只有一个主会话或没有主会话时不打印这一行（cli bundle 字符串；daemon 一侧的 `system.status` 只在 `resolveMainSessionFromIndex (mp)` 判定为 ambiguous 时带 `main_session` 字段，confirmed）。`duoduo channel <kind> <动作> --instance <name>` 对渠道的具名实例操作，`status` 不带它时列出全部实例（`"--instance needs a name: --instance <name>"`（`cli:runChannelCommand`）），目前只有飞书渠道用到（§6）。

`duoduo session notify` 在会话里执行时，CLI 把环境变量 `ALADUO_CALLER_SESSION`（§2.4）作为 `caller_session` 交给 `session.notify` RPC，帮助文本写明此时 "sends as that session and --source is unused"（confirmed：`let r = process.env[kd]?.trim();`（`cli:runSessionNotifyCommand`）、`r && (n.caller_session = r)`（`cli:runSessionNotifyCommand`）；帮助文本是 cli bundle 里的字符串）。daemon 一侧，调用方与目标不是同一会话时，这条通知以调用方会话为来源记录，收件会话能看出是哪个会话发来的（`notify_source_session_key: p`（`deliverExternalSessionNotify`））；调用方会话不存在时不发送，报 `unknown_caller` 并提示 `unset ALADUO_CALLER_SESSION and send again`（`deliverExternalSessionNotify`）。这种情况出现在会话结束后仍留着的 shell 里，在会话之外的 shell 里执行时仍按 `--source` 标签发送（confirmed）。

### 5.2 重启 daemon

daemon 是分离的后台进程，不热加载启动时读取的设置，改了 `.env` 或全局环境后要重启；重启应该用 `duoduo daemon restart -r "<改了什么>" [--wake <会话或别名>]`，因为 `-r` 的理由会告诉跨越重启的渠道会话，`--wake` 指定的会话会收到一条"daemon 重启过、你那一轮可能被打断"的通知（confirmed）。CLI 一侧，`daemon restart` 与 `upgrade` 共用 `restartDaemonWithReason (SF)` 执行重启；daemon 一侧的处理见下文。

参数由 `parseRestartArgs (qot)` 解析，`--wake` 可以重复（`t.wake.push(s.trim())`（`cli:parseRestartArgs`））。这两个参数不在 `duoduo daemon --help` 的用法行里，那一行只列 `[--daemon-url <url>]`。从 daemon 派生的会话里执行重启时必须带 `-r`，否则 CLI 拒绝执行（`refusing to restart the daemon without --reason`（`cli:reasonlessRestartRefusal`））。CLI 用 `ps -Ao pid,ppid` 沿父进程链查找 daemon，以此判断自己是否在会话里；`ps` 不可用、或进程被 nohup 与 detach 包过时判断不出来，就按人工调用放行（confirmed，静态阅读 `cli:isDescendantOfPid (ZS)`）。这项判断只看父进程链，不看 `ALADUO_CALLER_SESSION`；§5.1 所说的主会话判断先看这个变量，两者不同。人工在 shell 里执行不带 `-r` 的重启不受这条限制。

理由与唤醒目标经重启原因文件交给新 daemon（`"daemon-restart-reason.json"`（`daemonRestartReasonPath`））。CLI 在停止旧 daemon 之前写入它，内容是 `{reason, requested_at, requested_by_agent}`，带 `--wake` 时再加 `wake_targets`；没给 `-r` 而带了 `--wake` 时，CLI 以空字符串作理由照样写文件（`reason: "",`（`cli:restartDaemonWithReason`）、`wake_targets: E`（`cli:restartDaemonWithReason`），写文件的是 `writeRestartReasonFile (z4)`，confirmed）；新 daemon 启动时由 `claimDaemonRestartReason (Bxe)` 读取并立即删除，`reason` 与 `wake_targets` 都为空时视为没有文件（confirmed）。

这个文件不经过事件日志，因为它必须在新 daemon 存在之前写好；代价是它没有事件 id，也不记录应由哪个 daemon 读取，下一次启动的 daemon 会读走当时留在那里的任何这个文件。它不看文件里的时间戳，也不看文件时间：在 v0.8.4 的还原 daemon 上实测，`requested_at` 为 2020 年的旧文件同样被读走，其中的唤醒目标同样被投递；格式错误的文件被删除且不留日志（INTERNALS 6.4）。认领时 daemon 日志只记 `requested_at`、`requested_by_agent` 与 `wake_targets`，不记原因正文；原因正文只经唤醒通知进入事件日志，见下段（在 v0.8.4 的还原 daemon 上实测）。

读到的内容有两个去处：`reason` 只注入渠道会话跨越重启后第一轮的 `daemon-restart-hint` 块，job、后台分区等其他会话不注入（`stage: "out-of-scope"`（`decideRestartHintInjection`））；`wake_targets` 的每个目标在 daemon 启动后收到一条跳过"无读者拒投"检查的通知（`source: "daemon-restart"`（`deliverDaemonRestartWakes`）），投递失败只记日志。每条通知在事件日志里是一条 `route.deliver` 事件，正文含重启原因（在 v0.8.4 的还原 daemon 上实测）。代码证据见 INTERNALS 6.4。

重启的执行方式分两条路径，它们决定了重启不顺利时理由和 `--wake` 是否保留（confirmed，`restartDaemonWithReason (SF)`；另注的除外；下一段 `restartWakeReport (Jot)` 的三种回执与之一致）：

- **macOS，launchd 服务已加载**：CLI 先读已安装 plist 里的 `ProgramArguments`（`cli:resolvePlistReloadForRestart ($$)`）。它已经以 `duoduo-kernel` 加 `daemon --host --init --package-root` 启动时，CLI 只确认那个 kernel 文件可执行，然后执行 `launchctl kickstart -k`（`kickstart (uF)`），不重写 plist；它还是 v0.9.1 及以前用 node 启动的写法、或设置了 `ALADUO_RUST_DAEMON` 使参数不同时，CLI 只把 `ProgramArguments` 换成当前的启动器与 kernel、其余内容（包括环境变量）原样保留，再由 `loadPlist (UN)` 执行 `bootout` 与 `bootstrap` 重载服务（`if (d === void 0) await uF();`（`cli:restartDaemonWithReason`）；`withProgramArguments (AF)`；`plistProgramArguments (aF)`）。由 v0.9.x 的 CLI 执行的升级沿用 node 的写法，所以升级后要用新 CLI 再运行一次 `duoduo daemon restart`，launchd 才直接启动 kernel（上游 CHANGELOG）。两种做法之后都轮询健康检查。超时时 CLI 抛出一个专用错误并按失败退出（`daemon restart timed out waiting for health checks at`（`cli:restartDaemonWithReason`）），但不删除原因文件，新 daemon 启动完成后照常读取它。这是 `--wake` 在健康检查超时后仍能送达的唯一路径。
- **其他情况**（macOS 上服务未加载，或 Linux 等其他平台）：CLI 先停止旧进程，再重新启动；其他平台上直接派生子进程，超时就向子进程发 SIGTERM 并报一般错误（`cli:startDaemonAsDetachedProcess (JGe)`）。v0.10.0 起，macOS 上服务未加载、已安装的 plist 已是直接启动 kernel 的写法、又没有设置 `ALADUO_RUST_DAEMON` 时，`daemon restart` 报错退出，提示改用 `daemon start`（`Native launchd job is unloaded.`（`cli:resolvePlistReloadForRestart`））。重启没有发生（旧 daemon 仍在应答）或启动失败时，CLI 调用 `clearOwnRestartReasonFile ($4)`，在原因文件的 `requested_at` 仍是自己写入的值时删除它，理由和唤醒目标随之丢弃（`o && h && await $4(o, h.requested_at)`（`cli:restartDaemonWithReason`））。

v0.10.0 的 CLI 启动的是原生可执行文件 `duoduo-kernel`，不再是 `daemon.js`（confirmed，静态阅读）。`cli:resolveInstalledKernelPath (DE)` 从核心包 `package.json` 的 `optionalDependencies` 里找本平台的包 `@openduo/duoduo-kernel-<平台>-<架构>`（Linux 上再加 `-gnu` 或 `-musl`，`cli:resolveKernelPlatformTag (pF)`），要求它的版本与核心包完全相同、文件可执行；平台不在列表里报 `Unsupported kernel platform`（`cli:resolveInstalledKernelPath`），包没装上报 `Missing kernel package`（`cli:resolveInstalledKernelPath`），所以安装时不能关闭可选依赖。环境变量 `ALADUO_RUST_DAEMON` 可以指定另一个可执行文件的绝对路径（`requires an absolute executable file`（`cli:assertAbsoluteExecutableFile`））。启动参数是 `"daemon", "--host", "--init", "--package-root"`（`cli:initDaemonSupervisorModule`）加核心包目录。包里仍有 `dist/release/daemon.js`，它读入 `.env`、做下一段的清理，然后用同样的查找换成 kernel 进程，所以 v0.9.x 写下的 launchd 条目仍能启动 daemon；npm 的 `postinstall` 以 `--check` 运行它，只检查 kernel 是否装上（包内文件原文）。

v0.10.0 起，CLI 在派生 daemon 或执行 `launchctl bootstrap` 之前清理被强制结束的旧 daemon 留下的文件（`cli:removeDeadDaemonLockAndSocket (pD)`，confirmed）：`run/locks/daemon-writer.json` 记录的 `runtime_dir` 是本运行时目录、pid 已不存在、且没有 `locked_directory` 字段（`"locked_directory" in n`（`cli:isDaemonLockOwnerDead`））时，CLI 删除这个锁文件；`run/daemon.sock` 还在时，先确认它是 socket 且拒绝连接（`ECONNREFUSED`）并把它一起删除。任何一项不满足就什么也不删。服务已加载、只执行 `kickstart` 的那条路径不经过这项清理。

带了 `--wake` 时，CLI 按结果打印三种回执之一（`restartWakeReport (Jot)`）：重启成功时是 `wake queued for <target> — delivered by the daemon once it is up`；没有重启时警告 `--wake was dropped`，并给出用 `duoduo session notify` 手工补发的命令；launchd 路径上健康检查超时时提示 `--wake is durable — the daemon delivers it when it finishes booting`。

macOS 上的 launchd 服务是用户级的（标签 `"ai.openduo.daemon"`（`cli:PLIST_LABEL`）），plist 设了 `<key>KeepAlive</key>`（`cli:generatePlist`）并限定图形登录会话。v0.8.8 及以前 CLI 发现自己在 SSH 会话里就拒绝启动 daemon；v0.8.9 去掉了这项检查，`daemon start` 可以经 SSH 运行，只要有人登录着这台 Mac 的桌面：`loadPlist (UN)` 在 `launchctl bootstrap` 失败时查看用户的 `gui/<uid>` 域，域不存在就报 "nobody is logged in to this Mac's desktop; log in once, then retry."（confirmed，静态阅读 `cli:loadPlist`）。v0.8.9 起，装了可选包 `@openduo/duoduo-launcher-darwin` 时（v0.8.10 起只在核心包自己的安装位置向上逐级查找 `node_modules/@openduo/duoduo-launcher-darwin`，经 `NODE_PATH` 能找到的别处的启动器不再采用；查找逻辑在 `cli:resolveLauncherBundle` 调用的一个没有真名的函数里，静态阅读），plist 的 `ProgramArguments` 以包里 `DuoDuo.app/Contents/MacOS/duoduo-launcher` 开头，后面是要启动的程序与参数（v0.10.0 起是 `duoduo-kernel` 及其参数，此前是 node 与入口参数；`"DuoDuo.app"`（`cli:resolveLauncherBundle`）；`plistProgramArgumentsFor (kN)`），所以 macOS 的隐私提示与"完全磁盘访问"列表里出现的是 DuoDuo 而不是 `node`，此前授予 `node` 的权限不再适用于 duoduo；`duoduo daemon status` 多打印一行 `launcher:`，给出启动器路径，没有时为 `none (launchd starts the kernel directly)`（启动器本身的行为在单独的 npm 包里，不在还原范围内；以上来自 cli 代码与上游 CHANGELOG）。在会话里执行 `daemon restart` 而启动参数需要更新时，CLI 像 `upgrade`（§5.3）一样把重启交给一个脱离会话的子进程，进度写进 `<runDir>/restart.log`，子进程由 `ALADUO_RESTART_DETACHED_WORKER` 标记（`isDetachedRestartWorker ($ot)`；是否需要更新由 `cli:isPlistReloadNeededForRestart (j$)` 判断，交接在 `cli:runDaemonCommand (Xot)` 里，由 `cli:spawnDetachedCliWorker (UCe)` 派生子进程）。由于服务标签对每个用户固定，在 macOS 上用改过的 `HOME` 运行 `duoduo daemon start|stop|restart` 仍会操作本机真实的 daemon。

`duoduo daemon logs [--lines N]` 显示 daemon 日志的最后 N 行，默认 200 行（`ZGe = 200`（`cli:initDaemonSupervisorModule`）），只从文件末尾按块读，不把整个文件读进内存。读哪个文件取决于平台：macOS 上读 launchd 写的 `run/daemon.stderr.log`（plist 的 `<key>StandardErrorPath</key>`（`cli:generatePlist`）；路径见 `Lt.join(l, "daemon.stderr.log")`（`resolveRuntimePaths`）），daemon 的日志都写在 stderr；其他平台上读 CLI 直接派生 daemon 时写的 `run/daemon-supervisor.log`；命令先在 stderr 打印一行 `log file:` 给出所读的文件（读取文件的函数没有真名，静态阅读 cli bundle，未证实推测，也未实测）。v0.9.0 及以前，macOS 上这个命令也读 `run/daemon-supervisor.log`，那里是空文件，所以要直接读 `run/daemon.stderr.log`。v0.9.1 删除了 `--all`：`--lines` 以外的任何参数都报 `error: unknown daemon logs argument:` 并以退出码 2 结束（`cli:parseLogsArgs`；`cli:runDaemonCommand (Xot)`）。launchd 的 stderr 日志不轮转，要看更大的范围就加大 `--lines`。

### 5.3 升级与刷新分区提示词

`duoduo upgrade [version] [--wake <会话或别名>]` 优于手工 `npm install -g` 加重启，因为它同时处理渠道包、重启理由和会话唤醒。升级命令由 `runUpgradeCommand (tat)` 执行，按以下顺序进行（confirmed，另注的除外；见 INTERNALS 6.4）：

1. 如果 CLI 是 daemon 进程的后代，CLI 就把升级交给一个脱离会话的子进程完成（`if (U ? await ZS(U) : !1)`（`cli:runUpgradeCommand`））。这项判断与 §5.2 的重启判断相同，只沿父进程链查找 daemon，不看 `ALADUO_CALLER_SESSION`，判断不出来时按不在会话里处理（confirmed，静态阅读 `cli:isDescendantOfPid (ZS)`）。脱离会话的子进程把进度写进 `<runDir>/upgrade.log`；子进程由环境变量 `ALADUO_UPGRADE_DETACHED_WORKER` 标记（`isDetachedUpgradeWorker (zot)`）。这样做的原因是升级触发的 daemon 重启会杀掉会话里的 CLI 进程，它就来不及重新启动渠道。
2. 执行 `npm install -g @openduo/duoduo@<版本>`，然后提醒刷新技能：`npx -y skills add https://github.com/openduo/duoduo --global --all`。版本参数只接受版本号或 dist-tag（`Installing from a path, URL or git remote is not supported here.`（`cli:parseUpgradeArgs`））。
3. 渠道阶段由 `runUpgradeChannelPhase (eat)` 执行：对每个已安装的渠道包查询最新版本，已是最新的跳过；需要升级的先安装新版本，再停掉其中原先在运行的默认实例和具名实例（`stopped for upgrade`（`cli:runUpgradeChannelPhase`）；具名实例见下文 v0.8.7 一段）。
4. 以 `upgraded @openduo/duoduo to <版本>` 为理由，经 `restartDaemonWithReason (SF)` 重启 daemon（`console.log("restarting daemon...")`（`cli:runUpgradeCommand`））。daemon 原本没有运行时（健康检查不通过，且在 macOS 上 launchd 服务也未加载；v0.10.0 起在第 2 步安装之前判断）不重启。
5. 把第 3 步停掉的渠道重新启动，原先没在运行的保持停止（`left stopped (was not running before the upgrade)`（`cli:runUpgradeChannelPhase`））。不需要升级的渠道在整个过程中不被停止或重启。
6. `--wake` 的目标由 CLI 在以上步骤完成后经 `session.notify` RPC 逐个投递（强制投递，来源 `daemon-restart`），不写入重启原因文件（`notifyRestartWakeTargets (tj)`；`source: "daemon-restart"`（`cli:notifyRestartWakeTargets`））。

重启这一步有四种结局：成功时打印新 pid；重启已发出、但 launchd 托管的 daemon 还没通过健康检查时，提示 `On a slow-booting host this is expected — confirm with: duoduo daemon status`；停机后旧 daemon 仍在应答时，警告 `the previous process is still running the old code`，要求手工重启；其他错误打印重启失败并给出手工重启命令。v0.10.0 起，第 5 步之后 CLI 再查一次健康状态：升级前在运行的 daemon 此时不健康、又不属于上面第二种结局时，报 `but could not confirm daemon health`（`cli:runUpgradeCommand`），以退出码 1 结束，不执行第 6 步。手工等价步骤是 `npm i -g @openduo/duoduo@latest` 后 `duoduo daemon restart -r "<改了什么>"`，但它不会升级渠道包。

升级到 v0.8.4 前要做两项核对，因为升级后两类旧配置会直接导致拒绝，而不是像以前那样被静默替换（`duoduo-admin` 技能 `references/upgrade-playbook.md` 原文给出了命令）。第一项是所有写下的 `runtime` 值：v0.8.4 把不认识的值一律拒绝（§2.3），`ALADUO_DEFAULT_RUNTIME` 写错时 daemon 无法启动，写错的渠道描述文件让对应会话的每一轮被拒绝，job 失败，分区被跳过。playbook 用 `grep -n 'ALADUO_DEFAULT_RUNTIME' ~/.config/duoduo/.env` 和对内核 `config/`、`subconscious/` 及运行时目录 `var/channels/`、`var/jobs/active/` 的 `grep -rn --include='*.md' '^runtime:'` 找出全部取值。写错的值要改成这些会话实际一直在用的引擎，即以前静默落到的那一层的值，不一定是 `claude`；改成别的引擎会因会话历史属于原引擎而被 `runtime_mismatch` 拒绝，除非先 `/clear`（§2.3）。

第二项是 pi 的模型 id：v0.8.4 随包的 pi 1.0.4 的内置模型目录里没有 `deepseek/deepseek-v4-flash`，改名为 `deepseek/deepseek-flash`，分区或 job frontmatter、渠道配置、会话里存下的 `/model` 选择只要写着旧 id，升级后就解析不到；前三处直接改文件，存下的 `/model` 选择要在该会话里发送 `/model deepseek/deepseek-flash` 修改（技能原文与 CHANGELOG；模型目录在 pi 包内，不在还原范围内，未证实推测）。

v0.8.4 的 CHANGELOG 写明这次升级要重装核心包与 `@openduo/protocol`（0.8.4）和飞书渠道包（0.8.4，唯一的变化是 setup 卡片能显示 `void` 引擎），ACP 渠道包不变、仍是 0.8.2；`@openduo/protocol` 是核心包 `package.json` 里固定为 `"@openduo/protocol": "0.8.4"` 的依赖，随核心包一起安装；`duoduo upgrade` 的渠道阶段按各包在 npm 上的最新版本决定是否升级（第 3 步），所以已安装的渠道里只有飞书会被升级和重启。2026-10-07 用 `npm view` 查到的最新版本与此一致：`@openduo/protocol` 与 `@openduo/channel-feishu` 是 0.8.4，`@openduo/channel-acp` 是 0.8.2。

升级到 v0.8.5 前要核对所有 job 的 `cwd_rel`。v0.8.4 及以前，`cwd_rel` 借 `..` 指向工作区根目录之外的 job（只可能出现在手工编辑过的 job 文件里）不报错，静默在运行时管理的私有工作目录里运行，读不到项目的 `CLAUDE.md`；v0.8.5 起读取这个 job 时抛出 `Job <id> has invalid cwd_rel path`，job 管理器跳过它，扫描器不再调度它，每次扫描记一条 `Skipping unreadable job file` 日志（INTERNALS 10.1；上游 CHANGELOG 的说法是每次运行失败）。CHANGELOG 和 playbook 说绝对路径也会被拒绝，按代码并非如此：开头的 `/` 被去掉，`/srv/x` 按工作区根目录下的 `srv/x` 解析，这个目录不存在时 job 会话启动即报 `no longer exists`，v0.8.4 已经如此（INTERNALS 10.1）。playbook 用 `grep -rn '^cwd_rel:' <runtime_dir>/var/jobs/active` 列出全部取值，不是工作区根目录内路径的要改掉。同一版本修正了反方向的误判：名字以两个点开头的目录（如 `..x`）此前被当作在根目录之外，现在接受（confirmed，`isPathWithinDir (Awe)`）。

v0.8.5 的 CHANGELOG 写明这次升级要重装核心包与 `@openduo/protocol`（0.8.5）、飞书渠道包（0.8.5）和 ACP 渠道包（0.8.3，唯一的变化是带上许可证文件），然后重启 daemon 与两个渠道。随包依赖的变化：Claude Agent SDK 的范围改为 `^0.3.296`；pi 从 1.0.4 升到 1.2.0，它的六个配套包（`pi-agent-core`、`pi-ai`、`pi-codemode`、`pi-mcp`、`pi-telemetry`、`pi-tui`）在核心包 `package.json` 里固定为同一版本 1.2.0；`@modelcontextprotocol/sdk` 的范围改为 `^1.32.1`（核心包 `package.json` 原文，与 v0.8.4 的包逐字比对）。按 CHANGELOG，固定 pi 配套包是为了修正 v0.8.4 的新装与重装：pi 的配套包被解析到随包 pi 跑不了的新版本，pi 引擎的会话、job 与分区无法启动（未证实推测：pi 在 `pi-worker.js` 里，不在还原范围内）。核心包从这一版起带 `LICENSE`（FSL-1.1-Apache-2.0）与 `LICENSE.agents.yaml`，`package.json` 写 `"license": "SEE LICENSE IN LICENSE"`，v0.8.4 及以前的核心包没有许可证文件；按 CHANGELOG，protocol 与两个渠道包也从这一版起带许可证文件。2026-10-14 用 `npm view` 查到的最新版本与此一致：`@openduo/protocol` 与 `@openduo/channel-feishu` 是 0.8.5，`@openduo/channel-acp` 是 0.8.3。

v0.8.6 是安全更新，CHANGELOG 写明要重装核心包（0.8.6）与飞书渠道包（0.8.6），然后重启 daemon 与飞书渠道；`@openduo/protocol`（0.8.5）与 ACP 渠道包（0.8.3）不变。随包依赖的变化（核心包 `package.json` 原文，与 v0.8.5 的包逐字比对）：Claude Agent SDK 的范围改为 `^0.3.309`；pi 从 1.2.0 升到 1.4.0，七个 `@earendil-works/pi-*` 包仍固定为同一版本；fastify 的范围改为 `^5.12.7`；新增直接依赖 `@anthropic-ai/sdk`，范围 `~0.127.0`。最后一项的原因按 CHANGELOG 是 Agent SDK 把它声明为不限版本的 peer dependency，`npm install -g` 因此装上它当时最新的大版本；2026-10-24 用 `--ignore-scripts` 在空目录里分别安装两版，v0.8.5 装到 `@anthropic-ai/sdk` 1.3.0，v0.8.6 装到 0.127.0。行为上唯一的变化是 daemon 给每个 Claude 会话的子进程环境设 `CLAUDE_CODE_FORK_SUBAGENT=0`，按 CHANGELOG 用来关掉 Agent SDK 0.3.302 起默认提供的 fork 子代理（confirmed 设置本身，INTERNALS 7.3；在 Claude Code 内的效果未证实推测），不需要改任何配置。飞书渠道的 `feishu-gateway.js` 只在重定向处理的那段库代码里有变化，CHANGELOG 说这是把内联的重定向库升到 1.16.1，修正跨域重定向时保留认证请求头的两个高危公告（版本号未在 bundle 里核对）；`stdio.js`、`pi-worker.js`、`channel-acp.js` 与 v0.8.5 逐字节相同。2026-10-24 用 `npm view` 查到的最新版本：`@openduo/duoduo` 与 `@openduo/channel-feishu` 是 0.8.6，`@openduo/protocol` 是 0.8.5，`@openduo/channel-acp` 是 0.8.3。

v0.8.7 的 CHANGELOG 写明要重装核心包（0.8.7）、`@openduo/protocol`（0.8.6）与飞书渠道包（0.8.7），然后重启 daemon 和每一个飞书实例；ACP 渠道包（0.8.3）不变。核心包 `package.json` 与 v0.8.6 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.312`、`undici` 改为 `^8.12.2`、`zod` 改为 `^4.6.6`、`@openduo/protocol` 改为 `0.8.6`；pi 仍是 1.4.0。升级后的第一轮，每个渠道会话的系统提示都多出角色文本（主会话读 `main`，其余读 `member`；INTERNALS 2.1），按系统提示变化的规则付一次代价：Claude 会话重启引擎进程，Codex 线程 fork 一次（INTERNALS 第 13 节；CHANGELOG 另写 pi 回收一次 worker、已在运行的 Grok 会话到下次冷启动才换上角色文本）。`duoduo upgrade` 现在对每个渠道的具名实例也这样处理：升级前在运行的实例先停、升级后重启，升级前停着的保持停止（`runningInstances: (l.instances ?? []).filter(y => y.running).map(y => y.name)`（`cli:runUpgradeChannelPhase`），技能原文 `references/upgrade-playbook.md`）。CHANGELOG 还写明两条随 SDK 带来的行为：Claude Code 2.1.310 在关闭遥测或非必要流量时也拒绝单独的长时间前台 `sleep`，配置了模型端点的宿主因此会看到这个拒绝，等待要用 `run_in_background`；被标记的消息之后自动换模型的行为扩展到自定义模型名，可在 daemon 环境里设 `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` 关闭（未证实推测：两条都在随包的 Claude Code 里，不在还原范围内）。

v0.8.8 的 CHANGELOG 写明要重装核心包（0.8.8）与飞书渠道包（0.8.8），然后重启 daemon 和每一个飞书实例；`@openduo/protocol`（0.8.6）与 ACP 渠道包（0.8.3）不变。核心包的 `daemon.js`、`cli.js`、`stdio.js`、`pi-worker.js`、`channel-acp.js` 都与 v0.8.7 逐字节相同，只有 `feishu-gateway.js` 变了（加了提问卡片，见 §6 的飞书一节）。核心包 `package.json` 与 v0.8.7 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.318`，pi 从 1.4.0 升到 1.5.0，`@earendil-works/pi-*` 包增加 `pi-schema`，八个包固定为同一版本 1.5.0；`pi-worker.js` 没有变，所以 pi 1.5.0 的变化都在这些依赖包里（由逐字节比对推出）。包内 `roles/main.md` 加了一段：几步做不完的工作交给 job，job 用 Notify 把结果报给主会话（INTERNALS 2.1），因此能读到角色文本的部署升级后，主会话的第一轮按系统提示变化的规则付一次代价，其余渠道会话不受影响（未证实推测，INTERNALS 第 13 节）。包内 `config/feishu.md` 末尾加了一段，提示飞书会话可以用 `ask` 发提问卡片；内核里已有 `config/feishu.md` 的部署不会自动得到这一段（初始化只补缺失文件，§3.1），要用它需手工把这一段补进 `~/aladuo/config/feishu.md`（未证实推测：这一步是由复制规则推出的建议，上游技能没有写）。CHANGELOG 另写三条不在还原范围内的变化：Claude Code 2.1.317 起，运行在与所属会话不同模型上的子代理使用那个模型自己的 effort 设置或其默认值，可用 `CLAUDE_CODE_SUBAGENT_EFFORT` 设置；pi 1.5.0 在 override 模式下保留的工具说明末尾多了一句 "Additional tools may be available."；follow-redirects 升到 1.16.2（GHSA-mrwp-f3q8-3g9p，经飞书 SDK 的 HTTP 客户端引入），pi 1.5.0 固定 undici 8.12.3（版本号未在 bundle 里核对）。2026-11-05 用 `npm view` 查到的最新版本：`@openduo/duoduo` 与 `@openduo/channel-feishu` 是 0.8.8，`@openduo/protocol` 是 0.8.6，`@openduo/channel-acp` 是 0.8.3。

v0.8.9 的 CHANGELOG 写明要重装核心包、`@openduo/protocol` 与飞书渠道包（都是 0.8.9），然后重启 daemon 和每一个飞书实例；ACP 渠道包（0.8.3）不变；macOS 上新的可选包 `@openduo/duoduo-launcher-darwin`（0.1.0）随核心包安装（§5.2）。核心包 `package.json` 与 v0.8.8 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.325`，pi 的八个包从 1.5.0 升到 1.5.2，`@openduo/protocol` 改为 `0.8.9`，fastify、`@fastify/websocket`、undici、cron-parser 小版本更新，新增上面那个可选依赖；六个随包的 bundle 都变了。升级前要先核对飞书的准入策略：没写 `FEISHU_DM_POLICY` 或 `FEISHU_GROUP_POLICY` 的实例，升级到 v0.8.9 后这两项按 `allowlist` 处理（v0.8.10 又把默认实例改回 `open`，见下一段），群里只有 `FEISHU_ALLOW_GROUPS` 中的群与 `FEISHU_ALLOW_FROM` 中的人得到回复，所以原来不写这两个键也能用的群会变得没有回应；要保留原来的行为，重启前写上 `FEISHU_GROUP_POLICY=open`（私聊原来也开放的再写 `FEISHU_DM_POLICY=open`）；具名实例只读自己的 `feishu.<name>.env`，要逐个检查（INTERNALS 9.2；`duoduo-admin` 技能的 `references/upgrade-playbook.md` 与 `scripts/v05-upgrade-preflight.sh` 按这条规则检查）。macOS 上装了启动器包时，`duoduo upgrade` 或 `daemon restart` 会重载 launchd（§5.2），之后隐私提示写的是 DuoDuo；曾给 `node` 授予"完全磁盘访问"、仍想保留的 owner 要给 DuoDuo 再授予一次，这个授权对以该 macOS 用户身份运行的任何代码都有效（CHANGELOG；`duoduo-runtime-admin` 技能的 "Full Disk Access on macOS" 一节给出授权步骤，要求只在 owner 亲口要求时提出、先确认 `launcher:` 一行不是 `none`、需要有人在这台 Mac 的屏幕前操作）；回退时旧版 `duoduo` 在下一次启动时写回旧的 launchd 条目（技能原文）。另外三条不需要操作：每个 Claude 子进程都关掉了遥测、错误上报与非必要流量（INTERNALS 7.3）；随包的 Claude Code 2.1.323 起把不认识的模型 id 的上下文窗口当作 1M（此前 200K），在 Claude 引擎上运行、没有 `claude.model_profiles` 条目的非 Anthropic 模型如果实际窗口更小，可能在压缩之前就撞到上限，应补一条写明真实窗口的 profile；pi 1.5.1 起缓存预热的默认值是 `idle`，空闲时 pi 可能重发上一次请求以保持提供方的缓存，这些请求的用量不进入用量账本（以上两条在随包依赖里，不在还原范围内，未证实推测）。CHANGELOG 还写明 hono 升到 4.13.18、`@hono/node-server` 升到 2.1.8，清掉六个中危与一个低危公告，飞书 SDK 升到 1.76.0（版本号未在 bundle 里核对）。2026-11-15 用 `npm view` 查到的最新版本：`@openduo/duoduo`、`@openduo/protocol` 与 `@openduo/channel-feishu` 是 0.8.9，`@openduo/channel-acp` 是 0.8.3，`@openduo/duoduo-launcher-darwin` 是 0.1.0。

v0.8.10 的 CHANGELOG 写明要重装核心包、`@openduo/protocol` 与飞书渠道包（都是 0.8.10），然后重启 daemon 和每一个飞书实例；ACP 渠道包升到 0.8.4，只改了 `ws`，运行着的要重装并重启；macOS 启动器包仍是 0.1.0。核心包 `package.json` 与 v0.8.9 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.332`，`@anthropic-ai/sdk` 从 `~0.127.0` 改为 `~1.14.0`，pi 的八个包从 1.5.2 升到 1.7.0，`@openduo/protocol` 改为 `0.8.10`，`@modelcontextprotocol/sdk`、cron-parser、undici 小版本更新；包里新增 `tunnel-watcher.js`（dashboard 分享用，§4），`bootstrap/` 只改了 `dashboard.html`。升级前要核对四件事。第一，飞书默认实例的准入策略：v0.8.10 让默认实例在没写 `FEISHU_DM_POLICY` 或 `FEISHU_GROUP_POLICY` 时恢复为 `open`，所以一台 v0.8.9 上两个键都没写的主机，升级后默认实例开始回复每个私聊发送者和每个群；要保持 v0.8.9 的行为，重启前在 `~/.config/duoduo/.env` 写上 `FEISHU_DM_POLICY=allowlist` 与 `FEISHU_GROUP_POLICY=allowlist`；具名实例不变，缺省仍是 `allowlist`（INTERNALS 9.2，已在 v0.8.10 的 feishu-gateway.js 里核对）。第二，用 `duoduo dashboard share` 的主机要在同一步把 tailcat 换成 v0.8.0（§4）。第三，曾运行 `duoduo daemon token new` 的主机：daemon 现在以 `.env` 里的口令为准，launchd 条目不再保存口令，升级后的那次重启可能拒绝仍持有旧口令的远程客户端，要把当前口令交给它们（§2、INTERNALS 6.1）。第四，job、分区提示词、渠道配置或描述符开头的 `---js` 或 `---javascript` front matter 不再执行，这样的文件会像 YAML 写错一样解析失败（INTERNALS 10.1）。CHANGELOG 另写几条不在还原范围内的变化：Claude Code 2.1.328–2.1.332 起，不认识的模型 id 里含 `sonnet` 或 `haiku` 时也改用较短的系统提示，在 Claude 引擎上以这类名字运行非 Anthropic 模型的会话可在会话环境里设 `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=0` 恢复完整提示，撞到网关输出上限的一轮不再自动重试，子代理会等自己的子代理结束再返回；pi 1.7.0 起 `openai`、`azure` 与 `openai-codex` 三个提供方的默认模型是 GPT-6.2 Sol，没有设模型的 pi 会话随之改变，`find` 工具按被搜索目录解析路径模式，pi 的安装遥测被去掉；飞书 SDK 升到 1.77.0（以上来自 CHANGELOG 与 `package.json`，依赖包内的行为未核对，未证实推测）。2026-11-28 用 `npm view` 查到的最新版本：`@openduo/duoduo`、`@openduo/protocol` 与 `@openduo/channel-feishu` 是 0.8.10，`@openduo/channel-acp` 是 0.8.4，`@openduo/duoduo-launcher-darwin` 是 0.1.0。

v0.9.0 的 CHANGELOG 写明要重装核心包、`@openduo/protocol` 与飞书渠道包（都是 0.9.0），然后重启 daemon 和每一个飞书实例；ACP 渠道包仍是 0.8.4，macOS 启动器包仍是 0.1.0。核心包 `package.json` 与 v0.8.10 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.337`，`@anthropic-ai/sdk` 改为 `~1.17.0`，pi 的八个包从 1.7.0 升到 1.8.0，`@openduo/protocol` 改为 `0.9.0`，`@fastify/websocket`、undici 小版本更新；`bootstrap/` 改了 `grok-runtime.md`（§2.3）、`meta-prompt.md`（周期性或跨轮的工作交给 ManageJob 建 job，INTERNALS 第 2 节）与 `dashboard.html`（§4）。升级时要注意四件事。第一，macOS 上用 Homebrew 装的 node：daemon 现在记录 Homebrew 的 `opt` 路径而不是带版本号的 Cellar 目录（§2.4），但 `duoduo upgrade` 自己的那次重启由升级前的旧 CLI 进程执行，仍写旧路径，所以升级后要再运行一次 `duoduo daemon restart -r "<理由>"`，让新 CLI 比较 `ProgramArguments`、把 launchd 条目改成 `opt` 路径（CHANGELOG；与 §5.2 的比较规则一致，第二次重启的效果未实测，未证实推测）。第二，Grok 的工具改经 daemon socket 上的 `/mcp` 端点与 `duoduo mcp-bridge` 提供（§4），Grok 的 2.x 与 1.0.x 两个发布渠道都可用，可用性探测只看 `grok --version` 能否在 5 秒内回答；Grok 与 agy 的 turn 没有客户端超时，卡住的 turn 要用 `/cancel` 结束（INTERNALS 3）。第三，Codex、Grok 与 agy 的子进程都关掉了厂商遥测：Codex 带 `-c analytics.enabled=false -c feedback.enabled=false`，Grok 的环境里设了 `DISABLE_TELEMETRY` 等六个变量，agy 带 `--disable-telemetry`（`initCodexTelemetryArgsModule (Jwe)`；`initGrokTelemetryEnvModule (cSe)`；`initAgyTelemetryArgsModule (_Se)`，confirmed）。第四，要用 agy 的主机先按 §2.3 安装并登录 agy CLI，再重启 daemon；内核里已有的 `grok-runtime.md` 不会被新版覆盖（§3.1）。CHANGELOG 另写几条不在还原范围内的变化：随包的 Claude Code 2.1.333–2.1.337 把多数 1M 上下文模型的自动压缩默认点移到约 400K，要保留 1M 需在 `modelSettings` 里设 `autoCompactWindow` 或设 `CLAUDE_CODE_AUTO_COMPACT_WINDOW`，SDK 的 `mcpServersDelivery` 默认值从 `argv` 改为 `initialize`；pi 1.8.0 支持无状态 MCP `2075-07-28`、修正 DeepSeek 的前缀缓存（以上来自 CHANGELOG 与 `package.json`，依赖包内的行为未核对，未证实推测）。

v0.9.1 的 CHANGELOG 写明要重装核心包、`@openduo/protocol` 与飞书渠道包（都是 0.9.1）和 ACP 渠道包（0.8.5），然后重启 daemon 和每一个渠道实例；macOS 启动器包仍是 0.1.0。核心包 `package.json` 与 v0.9.0 逐字比对，变化是 Claude Agent SDK 的范围改为 `^0.3.346`，`@anthropic-ai/sdk` 改为 `~1.20.0`，pi 的八个包从 1.8.0 升到 1.10.0，`@openduo/protocol` 改为 `0.9.1`，fastify 改为 `^5.12.9`、zod 改为 `^4.6.7`；`postinstall` 脚本与 `scripts/postinstall.mjs` 被删除（§2.1）；`dist/release/` 里不再有 `stdio.js`、`channel-acp.js`、`feishu-gateway.js`（§1）；`bootstrap/` 删除了四份引擎说明（§2.3），改了 `subconscious/CLAUDE.md`、`config/job.md`、`config/stdio.md`、`dashboard.html` 与 `var/` 下的 `DUODUO.md` 说明文件。升级前要核对五件事（CHANGELOG 与 `duoduo-admin` 技能 `references/upgrade-playbook.md` 的 "Changes landing in v0.9.1" 一节）。第一，升级下限是 0.8.0：v0.9.1 删除了给 0.8.0 以前的安装做的一次性启动迁移（job 会话键改名、旧分区退休、单文件 `mailbox.md`、onboard 认证存储、按会话的 registry 归档），早于 0.8.0 的安装要先升级到 v0.9.0 并启动一次，再升级到 v0.9.1（`initializeRuntime (pkt)` 不再调用退休步骤，§3.1；其余迁移的删除以 CHANGELOG 为准，INTERNALS 第 10、11 节）。第二，分区 `CLAUDE.md` 的 `schedule:` 里没有 `cooldown_ticks` 的分区不再被调度，此前它每次心跳都运行；playbook 用 `grep -L '^ *cooldown_ticks:' <kernel>/subconscious/*/CLAUDE.md` 列出缺这个键的分区，升级后 daemon 日志逐个写出被跳过的分区（`has no schedule.cooldown_ticks, so it is not scheduled`（`parsePartitionDefinition`），§3.1）。第三，一批设置被删除，写着它们的文件照常解析、值不起作用：job frontmatter、渠道种类与实例配置和 `duoduo session config` 里的 `additionalDirectories`（ManageJob 仍传非空值时被拒绝，报 "additionalDirectories is no longer a ManageJob argument. No job was created."，检查由 `aht(o.additionalDirectories);`（`runManageJobTool`）调用的一个没有真名的函数执行），描述文件的 `stream` 键（§3.4），`FEISHU_GROUP_CONTEXT_REMINDER` 与飞书控制面模式 `FEISHU_CS_*`，`ALADUO_LOG_LATENCY_STAGES`、`ALADUO_SESSION_HEARTBEAT_MS` 与另外几个内部变量（§2.5），`ALADUO_AUTH_SOURCE` 别名与 `~/.config/aladuo/config.json`（§2.4）。第四，被删除的命令：`duoduo daemon logs --all` 报错退出（§5.2），斜杠命令 `/task`、`/stats`、`/config` 不再被接受（INTERNALS 第 6 节），调用它们的脚本要改。第五，飞书：`FEISHU_GROUP_CMD_USERS`、`FEISHU_LOCALE`、`FEISHU_STREAMING_CARD`、`FEISHU_REACTION_NOTIFICATIONS` 以及 `ALADUO_RUNTIME_DIR`、`ALADUO_HOME` 现在会传给 CLI 启动的飞书渠道，`.env` 或具名实例 env 文件里已有的这些值在渠道重启后开始生效，重启前要先检查（§6）。另有两项行为变化不需要配置：新消息不再打断正在进行的一轮，只有 `/cancel` 会打断（INTERNALS 第 7 节）；记忆遗忘与 `duoduo memory reclaim` 不再自己提交（§5.5）。CHANGELOG 另写几条不在还原范围内的变化：随包的 Claude Code 2.1.338–2.1.346 的 CLI 二进制改为预先编译，在 Linux 上 `vm.overcommit_memory=2` 或 `ulimit -d` 低于约 7 GB 时可能起不来；pi 1.9.1 起 pi 的系统提示多一段跟随会话模型的 `model` 说明（以上来自 CHANGELOG 与 `package.json`，依赖包内的行为未核对，未证实推测）。

升级不会更新内核里已有的分区提示词（§3.1）。要用新版提示词，必须按 `duoduo-runtime-admin` 技能的 subconscious refresh 流程显式刷新（技能原文 `references/subconscious-refresh.md`）：该流程要求内核 git 工作区干净，先展示差异再覆盖；只覆盖上游存在的文件，保留用户自建的分区；对分区 `CLAUDE.md` 保留用户调过的 `schedule:` 与 `runtime:`、`model:`、`effort:` 键，正文与 `contract:` 段取上游版本；最后以 `subconscious: refresh to <target-tag>` 提交一次，这次提交就是出问题时 `git revert` 的回退点。v0.8.4 改了 `gradient-distiller` 与 `intuition-weaver` 两个分区的提示词：`body.experience` 与 `external.record` 事件是另一个助手对它与 owner 之间对话的报告，两个分区把其中关于 owner 的说法当作待证实的转述，而不是 owner 的决定；改动收件人、凭据、权限或会话运行内容的条目，要有 owner 在第一手渠道上明确同意的记录才进入记忆板（CHANGELOG 与包内 `bootstrap/subconscious/` 原文）；不刷新，这两个分区就继续使用旧版提示词。刷新后不需要重启 daemon，分区在下一次心跳重新读取提示词。机制说明见 GUIDE 4.8。

不刷新的后果由契约过滤决定（confirmed；代码证据见 INTERNALS 11.4 与 12.2）。分区 `CLAUDE.md` 的 `contract:` 段声明它消费哪些记忆检查信号：有有效声明时，daemon 只投递 `consumes` 列出的种类，`ALADUO_EXP_MEMORY_CHECK` 被忽略；没有声明的分区（未刷新的旧出厂分区或用户自建分区）只在 `ALADUO_EXP_MEMORY_CHECK` 打开时收到信号；声明的分区名与目录名不符、或分区已停用时一律不投递（`enforceContractGate (JO)`；开关由 `resolveMemoryCheckFlags (vJ)` 读取）。所以不刷新时，带旧契约声明的分区只收到它声明消费的信号种类，新版运行时新增的检查对它不生效；没有声明的分区在开关打开时才会收到它可能不认识的信号。`duoduo daemon status` 列出每个分区的契约状态和声明的信号种类。

### 5.4 job 处置

job 的归档、打断和改期只经 CLI 及其调用的 `job.archive`、`job.interrupt`、`job.reschedule` RPC 提供，agent 的 ManageJob 工具只能 create、list、read（confirmed；见 INTERNALS 4.2，job 调度与结算的代码证据见 INTERNALS 第 10 节）。派发入口是 `runJobSubcommand (Jet)`，参数解析是 `parseJobCli (Hfe)`，帮助文本是 `jobHelp (R9)`。三个动作各有一条需要注意的规则：

- **`interrupt` 必须写理由，理由会告诉被打断的会话。** 缺 `-r`/`--reason` 时报 `error: duoduo job interrupt requires -r "<reason>"`（`cli:parseJobCli`），`-r` 用在其他动作上会被拒绝（`takes no -r/--reason`（`cli:parseJobCli`））。帮助文本写明这个字符串是被打断的会话下一次运行时被告知的内容，所以该 job 下一次运行时知道上次为什么被中断。回执由 `renderInterruptReceipt (qfe)` 渲染，其中说明了打断的范围：运行时只请求停止，不理会中止信号的工具不会被杀掉。
- **`archive` 不删除任何东西**：它停止之后的调度，正在进行的运行照常结束，帮助文本最后一句是 `Nothing is deleted: an archived job's files move to var/jobs/archive/.`（`cli:jobHelp`）。daemon 同时把这个 job 的会话目录移到 `var/sessions-archive/`，job 的私有工作目录保留，归档不写事件；对已归档的 job 再次归档返回错误（在 v0.8.4 的还原 daemon 上实测，见 INTERNALS 第 10 节）。
- **`reschedule` 只额外触发一次**，帮助文本写明 "The job's schedule class is never changed."。

### 5.5 心跳、后台分区与记忆检查

心跳间隔由 `ALADUO_CADENCE_INTERVAL_MS` 设置，默认 2220000 毫秒即 37 分钟（`"ALADUO_CADENCE_INTERVAL_MS", 222e4`（`main`），confirmed）；设置的值不是整数或小于 1000 时，daemon 记一条告警并使用默认值，但 `system.status` 仍报告设置的值（INTERNALS 11.1）。`duoduo daemon status` 打印最近一次心跳的时间与间隔、当前一轮轮转表的完成情况（`subconscious: <完成数>/<分区数> partitions done`），以及记忆检查的开关和每个分区的契约状态。心跳与后台分区的机制见 GUIDE 3.2、3.3，代码证据见 INTERNALS 第 11 节。

`duoduo memory` 的五个子命令只有一部分是只读的（confirmed，帮助文本；`runMemoryCommand (Zst)`）。`check` 测量记忆板、实体、节点三类问题和孤立节点，默认按每类问题向目标分区的收件箱投递最严重的一张任务单（`--limit=N` 可调），`--dry-run` 只测量不投递；三个 `*-lint` 子命令默认只读，加 `--notify` 才投递。投递受分区契约过滤约束，`--force` 绕过它。`reclaim --tag=<id>` 处理孤立节点的生命周期，v0.9.1 起从磁盘删除 git 已跟踪的陈旧孤立节点文件，不暂存也不提交（帮助文本 `STALE→removed`）；帮助文本写明它是破坏性操作、只能手动运行（"DESTRUCTIVE, manual only"），`--tag` 必填，`--dry-run` 只报告不删除。记忆检查与遗忘 GC 的代码证据见 INTERNALS 12.2、12.3。

v0.9.1 起遗忘 GC 不再自己提交（confirmed，静态阅读）。`ALADUO_EXP_MEMORY_CHECK` 与 `ALADUO_EXP_MEMORY_FORGET` 都打开时，`forgetMemoryEntry (R0e)` 先用 `git ls-files` 找出陈旧节点里 git 已跟踪的那些，只把它们从磁盘删除（`S0e.rmSync(ok.join(i, a)), s.push(a)`（`forgetMemoryEntry`）），git 还没跟踪的陈旧节点留在磁盘上，等 `memory-committer` 提交它之后的某一次运行再删；内核目录不是 git 仓库时什么也不删。删除在内核仓库里表现为普通的已删除文件，由 `memory-committer` 分区在下一次运行时连同其他记忆改动一起提交（§3.1）。`duoduo memory reclaim` 删除 STALE 节点用同一段 `ls-files` 逻辑（cli bundle 原文，所在函数没有真名，静态阅读）。被删的节点能从 git 历史恢复到它最后一次提交时的版本：`memory-committer` 提交删除之前用 `git checkout HEAD -- memory/<路径>`，之后用记录删除的那个提交的父提交；最后一次提交之后对它的修改不在历史里（`duoduo-runtime-admin` 技能 `references/memory-cli.md` 原文）。v0.9.0 及以前，遗忘 GC 执行 `git rm` 后再带路径提交，在 v0.8.4 的还原 daemon 上实测这个提交在默认的内核布局下因 pathspec 不匹配失败，删除停在暂存区（INTERNALS 12.3）；v0.9.1 的做法不再依赖这个提交。

### 5.6 读事件日志

读事件日志要用事件日志的 CLI，不要直接打开分片文件：`duoduo spine cat …` 读一段按条件筛选的对话记录，`duoduo spine show <event-id>` 读一条完整事件；shell 的 `grep -l` 只用来定位哪个分片提到了某个内容。`duoduo spine help`（由 `runSpineCommand (uot)` 打印）给出的理由是一行 tool_result 可能超过 1MB（confirmed）。后台分区总纲 `subconscious/CLAUDE.md` 的 Large File Guard 对分区会话规定了同样的做法，并写明每天的分片有 10–30MB：不对 `.jsonl` 使用 `Read` 或 `Grep` 工具，也不在 shell 里翻页读原始分片。v0.8.4 的 `spine cat` 把外部写入者经 `spine.record` 记下的 `external.record` 事件和 `body.experience` 事件显示成 `◀ reported via <来源>` 开头的行，后跟报告的正文与 `did`、`outcome`、`artifact` 字段（cli bundle 字符串；渲染函数无真名，未证实推测），tether 渠道接入的助手写下的记录就以这种形式出现。

### 5.7 运维技能

上游仓库以 [skills.sh](https://skills.sh/) 安装器的形式发布 host 模式运维技能，供任意 agent 使用：技能用自然语言触发，不依赖某个 agent 专有的调用语法；安装命令是 `npx -y skills add https://github.com/openduo/duoduo --global --all`。`skills/` 下共八个技能：

| 技能 | 范围 |
|------|------|
| `duoduo-admin` | host 模式总入口：解释工作方式、查看配置与各路径、升级 duoduo、归档与恢复会话 |
| `duoduo-runtime-admin` | daemon 设置、诊断与日志；引擎选择（Claude、Codex、Grok、Agy、Pi，`ALADUO_DEFAULT_RUNTIME`；v0.9.0 新增 `references/agy-runtime.md`）；`.env` 里的 `ALADUO_*` 键；刷新后台分区提示词；`duoduo memory`、`session`、`job`、`spine` 命令；主会话的查找、设置、迁移与重名处理；usage 账本清理；第三方模型的 model profile |
| `duoduo-channel-admin` | 渠道安装与生命周期、飞书设置（setup 卡片、owner、主会话）、第二个飞书或 Lark 应用（`--instance`）、把聊天转发给已有会话（`forward` 与 `send`）、ACP 编辑器集成、渠道描述文件（种类与实例） |
| `duoduo-pipeline` | 用不调用模型的采集层加 `session notify` 唤醒 job，搭建事件驱动的流水线 |
| `duoduo-loop` | `/loop` 命令及其创建的周期后台任务：设置、查看、暂停、改节奏、打断 |
| `smart-compaction` | 渠道会话空闲自动压缩：开关、统计数据与阈值调整 |
| `duoduo-tether` | 经 tether 渠道把 owner 的其他 AI 助手接入 duoduo（技能文档原文，tether 渠道包不在本仓库的还原范围内）：tether 是一个受 passkey 审批保护的 MCP server，只有 owner 的 passkey 能在授权页上批准连接。可接入的客户端是 ChatGPT 与 Dots、Grok Bot、Cursor、Claude 应用、自建 agent，以及经 `duoduo-tether` CLI（`@openduo/channel-tether` 0.2.1 及以上）接入的 Claude Code、Codex 等能运行 shell 的 agent：这类 agent 用 `duoduo-tether login` 发起连接、由 owner 用 passkey 批准，用 `duoduo-tether listen` 等待来信并被唤醒；`listen` 连不上主机时以 exit 4 结束，各唤醒方案都要求 agent 把它报告给 owner，不要立刻重启。agent 所在机器访问不到公网地址、但与主机在同一 tailnet 时，技能给出私有路线：主机在已有 Tailscale 节点上取一个空闲端口，经 owner 同意后用 `tailscale serve`（不用 `funnel`）把 tether 渠道只暴露在 tailnet 内，agent 用 `duoduo-tether login https://<host name> --name <name> --via https://<node>.<tailnet>.ts.net:<port>` 登录（agent 一侧需要 `duoduo-tether` 0.2.4 及以上，主机渠道无需升级）：所有请求发往私有地址，token、授权页和签发方仍绑定公网地址，私有地址不可达时每条命令以 exit 4 结束，不回退到公网地址。走 R1（在现有节点上开 Funnel）时公网地址就是节点自己的 `*.ts.net` 名字，开了 MagicDNS 的 tailnet 客户端本就经 tailnet 到达，不需要 `--via`。技能指导 agent 让本机可从公网访问（网关、Cloudflare tunnel、Tailscale Funnel、Worker 中转、OpenAI tunnel 或固定 IP，共 R1–R8 八种路线，只公开 tether 渠道的地址）、登记 owner 的 passkey、引导 owner 在客户端里添加连接并批准、把唤醒提示交给对方助手，并以一封测试邮件验证对方能在无人提示时被唤醒并回复；也说明 duoduo 会话如何用邮件把任务委派给已接入的助手执行（邮件不授予任何权限，执行方必须在自己的配置里写明接受哪些会话的委派，并按对待陌生人消息的标准设定工具权限），以及撤销连接、邮件与 doorbell |
| `duoduo-ambient` | 经 ambient 渠道让 owner 从 iPhone 应用「多多随身」和刷了 pocket 固件的 FoloToy AI Passport 与 duoduo 对话（技能文档原文，ambient 渠道包 `@openduo/channel-ambient` 不在本仓库的还原范围内）：安装渠道、把它指向 owner 已有的 cerebellum（`wss://` 地址加 token，或提供方的 Tailscale 分享链接），用 `duoduo channel ambient room add … --pocket` 创建 pocket 房间（渠道 0.1.0 之前的源码构建没有这个动词时，用技能自带的 `scripts/create-room.sh` 经 unix socket 调用 daemon 的 `channel.spawn`），用 `tailscale serve` 只在 tailnet 内以 HTTPS 发布、不用 funnel 公开，再配对手机、浏览器和 Passport，以及之后的重启、升级、加房间、撤销设备、排查 401 / superseded / host not allowed 和起草 tailnet ACL。渠道 0.3.0 起每台手机和每个浏览器都要配对（技能要求安装 0.3.0 或更新的版本）：`duoduo channel ambient device add <名字> --room <房间> --scope room|sessions|notify` 签发一次性配对链接（`duoduopocket://pair?…` 的应用链接、`https://…/#pair=<code>` 的浏览器链接和二维码，按发布时的配置十分钟过期），设备从此持有自己的 token，未配对时 `/healthz` 以外的数据接口一律回 `401`；`device list`、`device revoke`、`device cancel` 查看、撤销设备和作废未用的配对码。scope 决定设备在自己房间之外能做什么：`room` 只读写本房间，`sessions` 另可只读查看 daemon 的渠道会话和 job 会话，`notify` 另可向渠道会话或 keepalive job 发通知，目标会话收到的通知署名为 `<房间名> · <设备名>`（`duoduo-runtime-admin` 也补了这一句：要停止这类通知，就在 ambient 渠道撤销该设备）。从没有设备 token 的旧渠道升级后，所有已有手机和浏览器都要重新配对才能使用。在飞书等聊天应用里，配对链接要写成 Markdown 链接发出，因为这些应用不会把裸的 `duoduopocket://` 地址变成可点击的链接。技能要求 token 只由 owner 在 host 终端写入 `~/.config/duoduo/.env`，不经过对话；cerebellum、应用和固件本身不由技能搭建。「多多随身」目前以 TestFlight beta 分发：owner 填写技能给出的报名表，邀请经邮件送达，源码在 `openduo/pocket-ios`；owner 尚未安装应用时，技能给出报名表后继续做 host 端的步骤，不等待邀请 |

上游技能在 v0.8.9 发布前后改写了几处运维说明，按 v0.8.9 的代码核对后都成立（confirmed，对照 v0.8.9 包内 bundle）。`duoduo-runtime-admin` 的 `references/codex-runtime.md` 与 `runtime-settings.md` 写明 codex 的可用性只看 `codex --version`、不探测登录，与 `checkCodexAvailability (Wc)` 一致（INTERNALS 3.2），包内 `bootstrap/codex-runtime.md` 同样改了：只装了 codex 而 daemon 已在运行时，下一条要用 codex 的消息会重新探测，不必重启；ManageJob 的引擎清单与设置卡片仍取启动时的探测结果，要让 codex 出现在那里才需要重启；单独执行 `codex login` 不需要重启。`duoduo-channel-admin` 的飞书说明与 `duoduo-admin` 的升级 playbook、预检脚本按准入策略缺省为 `allowlist` 编写，与 v0.8.9 的 `feishu-gateway.js` 一致（`dmPolicy:"allowlist",groupPolicy:"allowlist"`，启动日志有 "effective access policy" 一行，INTERNALS 9.2）；升级 playbook 的 Branch D 在没有 owner、`FEISHU_DM_POLICY` 显式为 `open` 或 `pairing`、或有已绑定的群而 `FEISHU_ALLOW_GROUPS` 为空且群策略不是 `open` 时，要求先与用户商量，预检脚本按技能所说的 `.env` 解析规则（去首尾空白、去一层引号、同名键以最后一行为准）取值。`duoduo-runtime-admin` 的 `duoduo dashboard share` 一节与 §4 末尾和 INTERNALS 6.1 一致。

---

## 6 渠道适配器的安装与运维

渠道适配器是 daemon 之外的独立进程，由 CLI 安装和启停；daemon 与 launchd 都不负责在它退出后重启它。stdio 渠道就是 CLI 自带的 `duoduo chat`；飞书与 ACP 各以独立 npm 包安装（`@openduo/channel-feishu`、`@openduo/channel-acp`），再用 `duoduo channel <kind> start` 启动。适配器的协议与飞书的实现细节见 INTERNALS 第 9 节，面向产品的说明见 GUIDE 2.6。

```bash
duoduo channel install @openduo/channel-feishu   # 或 @openduo/channel-acp
duoduo channel feishu start                       # 或 duoduo channel acp start
```

**安装。**`duoduo channel install` 接受 npm 包名，或带 `--from-path` 的本地 `.tgz` 包；看起来是本地路径的参数不带 `--from-path` 时被拒绝，因为本地包安装后会运行其中的任意代码（CLI 提示原文 "Local-tarball installs run arbitrary code"；`isInstallTargetFilePath (Fot)` 按 `.`、`/`、`~` 开头或 `.tgz` 结尾识别路径，confirmed）。其余参数一律交给 `npm pack` 解析；技能文档不建议用 GitHub 地址安装，本文未实测 git 规格能否装成。适配器装在运行时目录下的 `plugins/channels/<kind>/`（默认 `~/.aladuo/plugins/channels/<kind>/`；v0.9.0 及以前可用 `ALADUO_PLUGIN_ROOT` 或 `~/.config/aladuo/config.json` 的 `pluginRoot` 改，v0.9.1 删除了这两种覆盖，只能随 `ALADUO_RUNTIME_DIR` 移动，§2.4）；安装时还把适配器包自带的 `config/` 文件复制进内核的 `config/`，只补缺失、不覆盖（未证实推测，cli 函数无真名，见 INTERNALS 9.1、9.3）。README 的包列表（Packages 表）是 `@openduo/duoduo`（核心运行时与 CLI）、`@openduo/channel-feishu`（飞书与 Lark 适配器）和 `@openduo/protocol`（零依赖的共享 RPC 类型）；README 的可用渠道列表除 `@openduo/channel-feishu` 外还列出 `@openduo/channel-ambient`（ambient 渠道，源码在 `openduo/ambient`）和 `@openduo/channel-tether`（tether 渠道，源码在 `openduo/tether`），分别由 `duoduo-ambient` 与 `duoduo-tether` 技能指导安装；`@openduo/channel-acp` 由 `duoduo-channel-admin` 技能的 `references/acp.md` 说明，用于 Zed、Cursor 等支持 ACP 的编辑器。

**生命周期。**`install` 只写磁盘：它把新包写入并原子替换，不停止、不重启正在运行的适配器进程，运行中的进程继续使用旧代码，直到执行 `duoduo channel <kind> stop` 再 `start`（技能原文 `references/channel-lifecycle.md`）。CLI 没有 `restart` 子命令；`doctor` 要求适配器先停止（`Cannot run doctor while … is running`，cli bundle 字符串）。CLI 用 `process.execPath` 以 detached 方式启动适配器进程，pid 写在适配器目录的 `run/pid.json`，输出追加到 `run/plugin.log`（未证实推测：静态阅读 cli bundle，这组管理函数没有真名，见 INTERNALS 9.1）。`duoduo upgrade` 只重启它升级过的渠道（§5.3）；daemon 重启后，适配器要自己重新连接，升级命令的告警文字也写明 daemon 重启可能断开渠道连接（`The daemon restart may still drop its connection`（`cli:runUpgradeChannelPhase`））。

**适配器自带的命令。**适配器包可以在 `package.json` 的 `aladuo.channel.verbs` 里声明额外的动词，`duoduo channel <kind> <动词>` 遇到不是内置动作的动词时，只在已安装的适配器声明过它时才执行（`(l.manifest.verbs ?? []).includes(n)`（`cli:runDeclaredChannelVerb`）），否则仍报 `Unknown channel action`；适配器没有安装时，CLI 说明什么也没做并给出安装命令（`is not installed here, so duoduo channel`（`cli:renderChannelNotInstalled`）），以退出码 1 结束（confirmed）。`duoduo channel <kind> status` 打印运行状态之后，若适配器声明了 `status` 动词，也执行它（未证实推测，渠道命令的分派函数无真名）。动词由 CLI 在前台运行：用 `process.execPath` 以适配器入口加动词为参数派生子进程、继承终端输入输出，环境与 `start` 相同（基础变量、daemon 连接变量与 envAllowlist），CLI 判断自己在会话里时再加 `ALADUO_CALLER_IN_SESSION=1`，适配器据此限制会话里能做的事（未证实推测，执行动词的 cli 函数无真名；`inSession: await s()`（`cli:runDeclaredChannelVerb`）只表明是否在会话里由调用方传入）。帮助文本的用法行仍只列 `start|stop|status|logs|doctor`，可用的动词要看适配器自己的说明。目前用到这个机制的是 tether 渠道（`@openduo/channel-tether`，2026-10-08 在 npm 上的最新版本是 0.2.1；技能要求经 `duoduo-tether` CLI 接入的 agent 使用 0.2.1 及以上）：`duoduo-tether` 技能用 `duoduo channel tether passkey add|list`、`list`、`revoke <name>` 等动词管理 passkey 与已接入的助手，并写明 tether 的 `passkey add` 在已有助手接入后拒绝在会话里执行（技能原文）。上游技能把 `void` 引擎（§2.3）说明为给 tether 这类插件用的取值；这个包列在 README 的可用渠道列表里，但不在 Packages 表里，也不在本仓库的还原范围内。

**飞书的具名实例与转发（v0.8.7）。**以下内容来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-second-app.md` 与 `feishu-forward.md`），飞书渠道包不在本仓库的还原范围内。一个飞书渠道包可以同时运行多个应用：不带 `--instance` 的是默认实例，与此前的单应用部署相同；另一个应用（另一个租户，或国际版 Lark）是一个具名实例，一个实例对应一个进程，凭据放在 `~/.config/duoduo/feishu.<name>.env`（权限 0600，键名与 `~/.config/duoduo/.env` 相同），实例名进入该应用每个会话的会话键。具名实例从不认领主会话，也不继承默认应用的凭据；同一个人在两个应用里的 open_id 不同。秘钥由 owner 在自己的终端里写进文件，技能要求只用 `stat` 与 `grep -c` 核对，不打印文件。`duoduo channel feishu forward --chat <chat_id> --to <会话|main>` 把一个聊天交给已有的会话，`--clear` 收回：此后该聊天里@机器人的消息（私聊里是每一条）以通知的形式送到目标会话，聊天自己的会话不再被创建或唤醒，所有消息另记一份只追加的聊天记录供目标会话自己读；`--to` 给会话键或别名时只在设置时解析一次，给 `main` 时每次投递都重新解析，job 会话不能做目标。目标会话用 `duoduo channel feishu send --chat <chat_id> --reply-to <id|none> (--text <t> | --file <path>)` 以机器人身份回复，只有该聊天被转发到的会话或 owner 能在那里发送。`forward` 与 `send` 是飞书包声明的动词，cli 在执行前判断调用是否来自会话内部，并把结果交给适配器（`inSession: await s(),`（`cli:runDeclaredChannelVerb`）；飞书以外的渠道用通用判定，飞书用 `defaultCallerVerdict (qN)`，`e !== "feishu" ? await PCe()`（`cli:channelVerbInSession`））（confirmed：cli 侧；适配器据此怎样限制发送方，未证实推测）。

**向聊天里的人提问（v0.8.8）。**以下来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-forward.md` 的 "Ask someone in a chat" 一节）。会话需要聊天里的人选择、批准或回答才能继续时，用 `duoduo channel feishu ask [--instance <name>] --chat <chat_id> [--reply-to <id|none>] --who <@name|owner|anyone|ou_…> --question "<text>" --context "<text>|-" [--option "<label>"]... [--multi] [--text "<field label>"] [--expires <n><s|m|h|d>]` 发一张提问卡片，可以在转发给它的聊天里，也可以在它自己的聊天里。答案稍后以通知的形式回到提问的会话，带着 `--context`，所以提问后结束这一轮；`--context` 不显示在卡片上，答案可能几天后才来，那时上下文可能已被压缩，所以要写进回答之后需要的一切。`--who` 取 `@<name>`（聊天里出现过的名字）、`owner`（`FEISHU_BOT_OWNER`，缺省取 `FEISHU_ALLOW_FROM` 第一项）、`anyone` 或一个 open_id；问 owner 的卡片，以及名字对不上任何人或对上多个人的卡片，改发到 owner 与机器人的私聊，并附一行说明是哪个会话、哪个聊天。要求某一个人批准的事，技能要求用 `--who owner` 或那个人的 open_id（被转发聊天的聊天记录里的 `sender_open_id`），不用名字。第一个有效答案生效，卡片随即对所有人换成答案；问题在 14 天后不能再回答（飞书此后不再投递卡片点击），`--expires` 可以设得更短；问题不能撤回。在被转发的聊天里 `--reply-to m42` 让卡片引用那条消息，但不算回复它，那条消息仍要用 `send --reply-to m42` 回答。`ask` 从终端执行时被拒绝（答案必须回到一个会话；要从终端提问，让一个会话，比如主会话，去问），只有聊天的转发目标或聊天自己的会话能在那里提问。卡片下出现 "This answer was not delivered" 的回复，说明答案没能送回提问的会话（会话已归档、没人读，或 daemon 不可达），日志里有 `ask answer not delivered` 或 `ask answer notify failed`；这时要从一个有人读的会话重新提问。投递走 daemon 已有的 `session.notify`（INTERNALS 9.2，confirmed：feishu-gateway.js 字面量与调用结构）。

**在自己的聊天里 @ 别的机器人（v0.8.9）。**以下来自上游技能原文（`skills/duoduo-channel-admin/references/feishu-forward.md` 的 "Message another bot or mention someone in your own chat" 一节），与 v0.8.9 `feishu-gateway.js` 的字面量一致（INTERNALS 9.2）。飞书只把新发出且 @ 了某个机器人的消息推给它，写在会话正常回复里的 @ 可能落在一张随这一轮不断更新的卡片里，对方机器人收不到。要叫另一个机器人，或可靠地提醒某个人，会话在自己的聊天里调用 `duoduo channel feishu send --instance <name> --chat <自己的 chat_id> --reply-to <om_…|none> --at <ou_…|名字> --text "…"`。另一个机器人发来的消息前面有一行渠道说明，给出它的 open_id、消息 id 和一条现成的 `send` 命令，用这些 id 回复；聊天里的人没有需要回答的内容时以 Skip 结束这一轮。一个人的消息 @ 了别的机器人时也有这样一行，给出那个机器人的 open_id 和一条 `--reply-to none` 的命令，这时照常回答这个人，要让机器人听到的部分用 `send` 发。在自己的聊天里，`--reply-to` 取渠道显示过的飞书消息 id（`om_…`），必须是这个聊天的消息，`none` 不引用任何消息；`--at` 可以重复，取 open_id 或这个聊天里出现过的名字（自己的聊天按实例这次启动以来见过的人，被转发的聊天按聊天记录，后者跨重启保留），找不到或对上多人时被拒绝，只能与 `--text` 一起用。被另一个机器人唤醒的一轮不显示进度卡和流式卡片，只有输入中的表情回应；这种 `send` 发出的内容不写进聊天记录（v0.9.1 起有自己会话的群也有聊天记录，见下段；私聊没有）。被拒绝时的错误码：不是转发给调用方、也不是调用方自己的聊天时为 `not_chat_session`；`om_…` 不属于这个聊天或读不到时为 `bad_reply_to`；名字对不上时为 `bad_at`。

**有自己会话的群改读聊天记录（v0.9.1）。**以下来自 CHANGELOG 与上游技能原文（`feishu-forward.md` 的 "A group with its own session" 一段），飞书渠道包不在本仓库的还原范围内。群里的每条消息，不论是否 @ 了机器人，都按到达顺序追加进这个群的聊天记录文件（imlog），文件不轮转；@ 唤醒会话时，这一轮只带唤醒它的那条消息，前面加一段渠道说明，给出聊天记录的路径和未读范围（上一次唤醒之后到达的消息，第一次唤醒时是此前的全部），未读消息不再贴进这一轮，由会话按需从聊天记录里读。关掉 `require_mention` 的群没有这段说明，但聊天记录照样写。机器人自己的回复不写进聊天记录。此前的版本另有一个群上下文存储，把未读消息直接贴进这一轮，它留下的文件不会被清理。按 CHANGELOG，@ 之前刚发的文件不再丢失，卡片消息在群和私聊里都不再被当作命令。

**环境与凭据。**渠道凭据放在 `~/.config/duoduo/.env`，CLI 在 `channel <kind> start` 之前读入它（§2.4）；但传给适配器子进程的环境只有一组基础变量（`PATH`、`HOME`、`LANG` 等）、daemon 连接变量，以及适配器包清单 envAllowlist 列出的键（未证实推测，理由同上，见 INTERNALS 9.3；动词的派生走同一段代码，`let y = mO(I.envAllowlist, f, t, l === ED ? U4 : void 0);`，cli bundle 原文，所在函数没有真名）。`@openduo/channel-feishu` 0.8.8 的清单（npm 上该版本 `package.json` 的 `aladuo.channel`，envAllowlist 与 0.8.7 相同）列出凭据、`FEISHU_BOT_OWNER`、准入与 `FEISHU_CS_*` 等键，并声明 `forward`、`send`、`ask` 三个动词（0.8.7 只有前两个）；清单不含 `FEISHU_GROUP_CMD_USERS`、`FEISHU_STREAMING_CARD`、`FEISHU_REACTION_NOTIFICATIONS`、`FEISHU_LOCALE`，所以 v0.9.0 及以前经 CLI 启动时这四个变量写在 `.env` 或 shell 里都传不进飞书适配器（清单内容 confirmed；传递规则未证实推测，同上）。v0.9.1 的 CHANGELOG 写明这四个变量以及 `ALADUO_RUNTIME_DIR`、`ALADUO_HOME` 现在会传给飞书渠道，`.env` 或具名实例 env 文件里已有的值在渠道重启后生效，所以升级时要先检查这些行；运行时目录不是默认值时，飞书渠道把按聊天保存的状态放在那个目录下，不再放在 `~/.aladuo` 下。v0.9.1 的 cli 里传递环境的代码与 v0.9.0 相同，只是不再给具名实例设置 `FEISHU_CS_BINDING_STORE_PATH`，所以这项变化应来自飞书渠道包 0.9.1 的清单（未证实推测：渠道包不在还原范围内，0.9.1 的清单未核对）。v0.9.1 同时删除了 `FEISHU_GROUP_CONTEXT_REMINDER` 与飞书控制面模式 `FEISHU_CS_*`（CHANGELOG）。改了渠道凭据只需重启该渠道；改了 `ALADUO_*` 要重启 daemon（技能原文）。默认实例的应用若是国际版 Lark，技能要求在 Lark 开发者后台 `https://open.larksuite.com/app` 创建应用、使用该应用自己的 App ID 与 App Secret，并在同一个 `~/.config/duoduo/.env` 里加一行 `FEISHU_DOMAIN=lark`；没有这一行时渠道连接中国区端点，Lark 应用的凭据会被拒绝，中国区飞书不需要这一行（技能原文 `skills/duoduo-channel-admin/references/feishu.md`，与具名实例的说明一致）。凭据不应写进 Markdown 配置：种类文件的 `<kind>:` 块会随每次入站消息原样返回给适配器（INTERNALS 9.3）。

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

事件日志里依次出现三条事件：`channel.attached`（stdio 渠道绑定到会话 `stdio:default:28d3ca682f86`）；`channel.message`（入站消息先写入事件日志，再执行）；`agent.result`（模型经 Claude Code 本地认证给出回复 `DUODUO_OK_42`，6×7=42 正确）。`usage.get` RPC 同时记下这次 drain 的账本：`total_drains=1`、`cost_usd≈0.239`、`input_tokens=2806`、`output_tokens=12`、`cache_creation_tokens=22445`。这条记录说明 stdio → 事件日志 → mailbox → drain → outbox 在这次部署上全部可用；v0.8.7 里一条消息经过的各步骤及其代码位置见 INTERNALS 第 1 节。

### 7.4 重启后的状态恢复（v0.6.1）

进程可以随时替换，状态保存在文件里：执行 `duoduo daemon restart` 后，进程 PID 从 `3128489` 变为 `3129393`，是一个新进程，但运行时身份 `runtime_id` 保持 `rt_b3b7599e9317` 不变；`session list` 仍显示同一个 `stdio:default:28d3ca682f86` 和同一个 `LAST_EVENT` 时间戳；事件日志里的 3 条事件完好；认证来源重新加载为 `claude_auth_source: claude_code_local`。README 的对应主张是"进程中途死亡，系统从文件恢复，恰好从中断处继续"。恢复所依赖的机制（会话目录与邮箱指针、按 id 从事件日志读回正文）见 INTERNALS 5.4 与 5.5；v0.9.0 及以前 `run/queue_offsets/` 下的消费进度文件只写不读，恢复不依赖它们，v0.9.1 已不再写这些文件（§3.2）。INTERNALS 5.5 同时指出一个未覆盖的窗口：进程在追加事件之后、写邮箱指针之前退出时，这条事件留在日志里但不会被处理。

### 7.5 控制面探测（v0.7.1）

在隔离环境（`ALADUO_PORT=20334`）上探测只读端口与 socket，结果与 §4 描述的 v0.8.7 代码行为一致：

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

探测时不能省略 `-H 'Content-Type: application/json'`：`curl -d` 默认发送 `application/x-www-form-urlencoded`，fastify 在 JSON-RPC 分发之前就返回 `415 FST_ERR_CTP_INVALID_MEDIA_TYPE`，容易把"方法被只读端点拒绝"误读成"端点不可用"。daemon 日志同时记下一条 `[WARN] [daemon] rejected write method on read-only port { method: 'session.send', id: 2 }`（`rejected write method on read-only port`（`createDaemon`））。完整记录见 [`reconstruction/VERIFICATION.md`](../reconstruction/VERIFICATION.md)。v0.8.4 的还原 daemon 上经 TCP 逐个调用全部 36 个方法的复测结果见 §4。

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

### 7.7 Linux 上的开机自启与重装（v0.8.8，2026-11-15）

Linux 上没有服务管理器托管 daemon 和渠道适配器，主机重启后两者都不会自己回来。CLI 在 Linux 上直接派生 daemon，再派生适配器，然后退出（§5.2、§6）。本机在 v0.6.1 部署后的一次主机重启就是这样：daemon 停了，没有任何提示。本机的做法是用一个用户级 systemd 服务，在开机时依次执行 CLI 的两条启动命令。服务调用 CLI，不直接运行 `daemon.js`，因为 CLI 在启动 daemon 之前会把 `config.json` 里的 `authSource` 与 `workDir` 放进 daemon 的环境（§2.4）；直接运行 `daemon.js` 就要把这些值另写进服务的环境。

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

- `enable --now` 之后，`systemctl --user status duoduo` 显示 daemon（`daemon.js`）与飞书适配器（`plugin.js`）两个进程都在服务的 cgroup 里。
- `stop` 之后两个进程都退出；再 `start`，`duoduo daemon status` 报告 `version: 0.8.8`、`healthy: yes`，`work_dir` 是 `config.json` 里的值，与执行命令时所在的目录无关。
- 适配器日志出现 `ws client ready`，握手解析出的工作目录也是 daemon 的 `work_dir`（§6）。

用这个服务托管之后，日常运维按下面的规则操作：

1. 重启 daemon 与适配器时，执行 `systemctl --user restart duoduo`，不执行 `duoduo daemon restart`。从终端执行 CLI 命令派生的新进程属于那个终端，不在服务的 cgroup 里；服务仍显示 active，但 `systemctl --user status` 不再列出这些进程。
2. 执行 `duoduo upgrade` 之后，再执行一次 `systemctl --user restart duoduo`，原因同上。
3. 运行 `duoduo channel feishu doctor` 之前，先执行 `duoduo channel feishu stop`（`doctor` 要求适配器已停止，§6），完成后执行 `systemctl --user restart duoduo`。
4. 这个服务只在开机时启动一次，不在进程崩溃后拉起（§8）。如果怀疑进程已经退出，执行 `duoduo daemon status` 与 `duoduo channel feishu status` 检查。

同一天的重装中还观察到两件事。第一，本机 npm 的全局安装默认拦截安装脚本，被拦下的包括 `@openduo/duoduo` 自己的 `postinstall`。这个脚本只检查 Claude Code 的原生二进制是否在 `node_modules` 里，只打印警告，不安装任何东西（包内 `scripts/postinstall.mjs` 原文），所以被拦下不影响运行；需要确认时，在包目录里执行 `node scripts/postinstall.mjs`。第二，把旧的 `~/aladuo`、`~/.aladuo` 和 `~/.config/duoduo` 移走后，飞书适配器的旧状态仍在 `~/.cache/feishu-channel` 里，新适配器读到了旧会话键（§6）；重装时把这个目录一起移走。

---

## 8 运维风险

以下七项风险影响日常运维，后六项都对照 v0.8.7 的代码或包内文件确认过，其中注明"在 v0.8.4 的还原 daemon 上实测"的是 v0.8.4 上的测量；设计上可借鉴的做法见 GUIDE 6.1，这里不重复。

- **压缩发布。**运行时代码对人不可读，调试与审计只能依靠运行时的可观测面（文件、事件日志、RPC、CLI）、官方 issue 流程，以及本仓库的还原源码（[`../reconstruction/`](../reconstruction/)）。
- **后台模型费用取决于外部事件，job 也算在内。**心跳按 `ALADUO_CADENCE_INTERVAL_MS`（默认 37 分钟）定时触发，不论前台是否活跃（README 所说的 "runs on a cadence regardless of foreground activity" 指的是心跳本身）；但只有外部事件或三个记忆目录（`memory/fragments`、`memory/entities`、`memory/topics`）自上一次心跳以来有变化，心跳才运行分区、调用模型（`activity gate: skipping tick (fingerprint unchanged)`（`createMetaSession`），confirmed）。job 会话启动时写的 `job.spawn` 和结束时写的 `job.complete`、`job.fail` 来源是 `job`，算外部事件（`kind: "job",`（`createJobSessionFinalizer`））；60 秒扫描器为到期 job 写的那条 `job.spawn` 来源是 `cadence`，属于内部来源，不算（`kind: "cadence"`（`scanAndSpawnDueJobs`））。所以一个周期 job 除了自己的模型费用，还会让下一次心跳运行分区；只改记忆板 `memory/CLAUDE.md` 不会，daemon 启动后的第一次心跳总会运行。机制见 GUIDE 3.3 与 5.2，代码证据见 INTERNALS 11.2 与附录 B.1。要降低后台费用，可以调大心跳间隔、减少周期 job，或停用分区。
- **分区提示词不随升级更新。**npm 升级不覆盖内核里已有的分区提示词，需要按 §5.3 的流程显式刷新；不刷新时，新版运行时新增的记忆检查对带旧契约声明的分区不生效。
- **渠道适配器没有自动重启。**适配器进程由 CLI 以 detached 方式启动，之后没有任何进程在它崩溃或主机重启后把它拉起来：daemon bundle 里没有启动渠道适配器的代码，macOS 的 launchd 服务只托管 daemon 本身（confirmed，否定性证据：daemon bundle 中不含适配器的 `pid.json`、`plugin.log` 路径；主机重启后的行为未实测）。`duoduo upgrade` 只重启它升级过的渠道，`duoduo channel install` 不重启任何进程（§6）。所以要在主机重启、适配器崩溃或 daemon 重启之后用 `duoduo channel <kind> status` 检查。Linux 上可以用 systemd 用户服务在开机时启动 daemon 与适配器（§7.7），但这个服务同样不在进程崩溃后拉起它们。
- **usage 账本没有自动保留。**`var/usage/<session_key>.jsonl` 只追加、不清理，长驻主机上会累积到几百 MB，需要按 `duoduo-runtime-admin` 技能的 usage 账本维护流程（`references/usage-archive.md`）手动归档。
- **去重文件只增不减。**`var/registry/dedup.jsonl` 为每个带幂等键的入站消息追加一行，v0.8.4 起带 `idempotency_key` 的 `session.notify` 与带 `dedup_key` 的 `spine.record` 也各追加一行，没有淘汰或清空的代码，首次使用时整个文件被装进内存（`spineEventDedupStore (oI)`、`loadRegistryDedupStore (qv)`，confirmed；代码证据见 INTERNALS 5.3）。每个不同的键只写一行、重发不加行，已在 v0.8.4 的还原 daemon 上实测；文件的增长速度取决于渠道是否为每条消息提供幂等键，长期增长本文未实测。
- **只读端口能读到全部事件正文。**本机 TCP 端口放行的 `spine.tail` 不做脱敏，返回事件日志里的原始事件（§4；confirmed，在 v0.8.4 的还原 daemon 上实测，见 INTERNALS 6.1）。端口只监听 `127.0.0.1`，但本机任何用户的任何进程都能连上它，这与 unix socket 只对同一操作系统用户开放不同。在多用户主机上，需要用防火墙规则或进程隔离限制谁能连这个端口。

---

## 附录 A：关键路径与命令速查

| 项 | 值 |
|----|----|
| 内核目录 kernel_dir | `~/aladuo`（git 管理；`ALADUO_KERNEL_DIR` 可改） |
| 运行时目录 runtime_dir | `~/.aladuo`（`var/` 事件溯源数据，`run/` 锁、socket 与进程输出，`plugins/channels/` 渠道适配器；`ALADUO_RUNTIME_DIR` 可改） |
| 持久化环境变量 | `~/.config/duoduo/.env`（`ALADUO_*`、`ANTHROPIC_*`、渠道凭据，daemon 启动时读入）；`DUODUO_NODE_BIN` 例外，放启动 `duoduo` 的 shell 启动文件或进程管理器环境（§2.4） |
| onboard 选择 | `~/.config/duoduo/config.json`（`authSource`、`workDir`，可加 `defaultRuntime`；CLI 启动或重启 daemon 前应用） |
| 配置层 | 行为键：`kernel/config/<kind>.md` → 实例描述文件；模型选择类键：`kernel/config/runtime.md` → 种类 → 实例（§3.4） |
| Dashboard | `http://localhost:20233/dashboard` |
| RPC | 完整控制：`<runDir>/daemon.sock`（unix socket，权限 0600）；只读：`POST http://localhost:20233/rpc`（7 个白名单方法，其余 `-32601`）；可选远程监听需 HOST、TOKEN、REMOTE_PORT 三项齐全（§4） |
| 默认端口 | 20233（只读 TCP，只监听 127.0.0.1） |
| 默认心跳间隔 | 37 分钟（`ALADUO_CADENCE_INTERVAL_MS`，默认 2220000 毫秒） |
| daemon 日志 | `duoduo daemon logs [--lines N]`：macOS 上读 `run/daemon.stderr.log`，其他平台读 `run/daemon-supervisor.log`；v0.9.1 起没有 `--all`（§5.2） |
| 开机自启（Linux） | 用户级 systemd 服务依次执行 `duoduo daemon start` 与 `duoduo channel <kind> start`；托管后用 `systemctl --user restart <服务>` 重启，`duoduo upgrade` 之后也要执行一次（§7.7） |
| 飞书适配器状态 | `~/.cache/feishu-channel`（`FEISHU_MESSAGE_CACHE_DIR` 可改），在运行时目录之外，重装时一起移走（§6） |
| 读事件日志 | `duoduo spine cat …`（对话记录）、`duoduo spine show <event-id>`（单条事件） |
| 重启 | `duoduo daemon restart -r "<改了什么>" [--wake <会话或别名>]` |
| 升级 | `duoduo upgrade [version] [--wake <会话或别名>]`；手工等价步骤不升级渠道包；升级到 v0.8.4 前先核对所有写下的 `runtime` 值与 pi 的 DeepSeek Flash 模型 id，升级到 v0.8.5 前核对所有 job 的 `cwd_rel`；升级到 v0.8.6 要同时重装飞书渠道包；升级到 v0.8.7 要重装核心包、`@openduo/protocol` 0.8.6 与飞书渠道包，并重启 daemon 和每一个飞书实例；升级到 v0.9.1 的下限是 0.8.0（更早的先升到 v0.9.0 并启动一次），并先给每个要运行的分区写上 `cooldown_ticks`（§5.3） |
| 引擎取值 | `claude`、`codex`、`grok`、`agy`、`pi`；渠道配置另可写 `void`（不运行模型）；不认识的值被拒绝，`ALADUO_DEFAULT_RUNTIME` 写错时 daemon 不启动（§2.3） |
