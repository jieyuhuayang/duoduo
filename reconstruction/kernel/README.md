# Rust 内核的分析方法

v0.10.0 起，duoduo 的 daemon 是一个 Rust 可执行文件（npm 包 `@openduo/duoduo-kernel-<平台>` 里的 `duoduo-kernel`），`dist/release/daemon.js` 只负责找到并启动它。本目录从这个文件里提取可以核对的事实：有哪些函数、谁调用谁、用到哪些字符串和数值、在真实运行时读写什么。

**索引停在 v0.10.0。** v0.10.1 起上游发布的内核剥离了符号表，`nm` 列不出函数，`index.mjs` 和 `diff.mjs` 会拒绝处理。对这样的版本只能运行场景（`run.mjs --new <新版本> --any --base <v0.10.0>`），结论写进 KERNEL 第 16 节，`maps/` 不动。每次上游发版先用 `nm` 检查符号有没有恢复。

**这里没有还原出的程序。** JavaScript 一侧（`../recon/`）给出一份能运行、AST 与发布包逐个绑定相同的源码；Rust 一侧做不到，编译已经丢掉了局部变量、类型和被内联的函数。本目录的产物只是证据：它能证明某个函数里有某条字符串、某次调用，不能证明一段用中文写的机制描述是对的。机制描述由人读汇编大纲、再用场景实测来支持，并照 `docs/` 的规则标 `confirmed` 或 `未证实推测`。

## 三种证据各能证明什么

| 证据 | 来源 | 能证明 | 不能证明 |
|---|---|---|---|
| 索引 `maps/kernel_symbols.json` | 静态分析，`index.mjs` | 函数存在、名字、所在源文件；直接调用；函数引用（函数指针、虚表）；长度已确定的字符串；整千或整 1024 的数值 | 条件成立时才发生的先后关系；间接调用的目标（占调用的 1.8%，条目里记为 `indirect`）；某函数不存在（可能只是被内联） |
| 汇编大纲和带注释的反汇编 | `card.mjs --outline`、`--body` | 分支结构、调用和比较的次序、常量用在哪个比较上 | 变量的含义；源码的写法 |
| 场景 `scenarios/` | 启动真实内核，按步骤调用 | 该版本在该输入下写了哪些文件、返回什么；与 v0.9.1 JavaScript daemon 是否相同 | 没有触发的分支；需要模型的路径 |

一条结论若要标 `confirmed`，至少要有一处索引能核对的引用，并且读过对应函数的大纲或反汇编；关于次序、时间和并发的结论还应有场景结果。

## 查询：读者用的命令

先指定安装目录（下面各命令也接受 `--from <目录>`）。只看卡片不需要二进制，`--outline` 和 `--body` 需要；`--body` 另外需要系统里有 `objdump`。

```bash
export KERNEL_PKG=/tmp/pkg-new          # npm install --prefix /tmp/pkg-new @openduo/duoduo@0.10.0
cd reconstruction/kernel
node card.mjs Sweep::next               # 卡片：源文件、实例、调用者、被调用者、字符串、数值、被哪些文档引用
node card.mjs kernel::daemon::shares    # 模块或类型：列出其中的函数
node card.mjs file:src/daemon/shares.rs # 源文件里的函数，以及内联了该文件代码的函数
node card.mjs string:"## History"       # 谁持有这段文字；rpc:session.notify、env:ALADUO_PORT 按完整名字查
node card.mjs ext:sys::fs::rename       # 谁调用某个标准库或第三方函数；num:60000 查数值
node card.mjs --outline Sweep::advance  # 按基本块列出调用、字符串、比较和分支去向，不列指令
node card.mjs --body Sweep::advance     # 反汇编，行尾注出函数名、字符串、数值的读法、panic 位置
```

`--inst <n>` 选卡片上编号为 n 的实例（闭包、泛型实例、`async fn` 的函数体各是一个实例，`all` 表示全部），`--full` 不截断，`--all` 保留内存分配等通用调用，`--unwind` 显示栈展开时才执行的代码。读一个 `async fn` 时看标签为 `{closure#0}` 的实例：函数本体只构造状态机，逻辑在那里。

## 名字和分组

索引只收 `duoduo_kernel`（写作 `kernel`）和 `duoduo_console`（写作 `console`）两个 crate 的代码，名字来自没有被剥离的符号表（v0 编码，保留完整路径），不是我们起的。规则在 `lib/names.mjs`：

- 泛型参数去掉，同一函数的所有实例共用一个名字；闭包归入写着它的函数；serde 在函数内部生成的类型归入该函数。
- 其他 crate 的泛型函数若为我们的某个闭包而实例化，记为该函数的实例，标 `via`，因为闭包的代码常被内联在里面。
- trait 方法写作 `<kernel::daemon::gateway::Gateway as IngressOwner>::archiving`。泛型参数不同的同名 trait（例如两个 `From`）会合并成一个名字。
- 编译器会把机器码相同的函数合并到一个地址，这样的实例标 `=`。调用这个地址的函数不把任何一个名字写进 `calls`，而是把全部候选写进 `oneOf`（卡片上是“calls one of several functions with identical code”），因为无法知道源码调用的是哪一个。
- 析构代码（`drop_glue`）不收，只在文件头计数。

源文件来自 panic 位置（`core::panic::Location` 里的文件、行、列）。`lines` 里出现别的文件，说明那个文件的代码被内联到这里。行号只属于这一次构建，文档里不引用。

## 字符串的长度怎么确定

Rust 字符串没有结束符，在常量区里首尾相连，只有指针而没有长度时无法知道它在哪里结束。提取程序对每个函数做控制流分析和常量传播（`lib/analyse.mjs`），只在指针和长度都来自二进制时才认定一条字符串，并记下依据：

| 标记 | 依据 |
|---|---|
| `arg`、`ret`、`store` | 指针和长度一起出现在一次调用的相邻参数寄存器、返回寄存器、或相邻的两个内存字里 |
| `table`、`lookup` | 常量数据里的（指针，长度）对；或者用同一个下标取值的指针表和长度表 |
| `fmt`、`static` | `format_args!` 的模板，自带每段的长度；`{}` 表示一个参数，`{{` 表示花括号本身 |
| `inline` | 内容作为立即数或 16 字节常量写在指令里，并且旁边有对同一长度的比较或写入 |
| `inline?` | 同上，但没有看到长度；真实字符串可能更长，**不当作完整字符串** |
| `part?` | 指令里的一段文字，开头和结尾都没有看到，**不能引用** |

找不到长度的指针单独记在 `unresolved` 里，只给出开头几个字节，不算字符串。1000 个字符以上的常量文本（内嵌的 JSON 策略、提示词）存成 `maps/documents/` 里的文件，例如 `maps/documents/kernel.rpc.METHODS.json` 是 RPC 方法与权限类别的对照表；内嵌的 dashboard 页面与包里的 `bootstrap/dashboard.html` 相同，只记哈希。数量和未能确定的比例写在 `kernel_symbols.json` 的文件头，不在这里重复。

## 文档里怎么引用内核代码

四种写法，都由 `verify_citations.mjs` 只凭已提交的索引核对，不需要二进制。不给文件名时它检查 `docs/*.md`、`CLAUDE.md` 和 `reconstruction/` 下除 `.build` 外的全部 `.md`：

- `kernel::daemon::cadence_selection::Sweep::next`：函数、类型、静态变量或模块，从 crate 写起的完整路径。写在正文、表格或代码块里都会核对。T 的某个方法名只属于一个 trait 时可以写成 `kernel::daemon::gateway::Gateway::effort_levels`，否则写带 `as` 的形式。
- `kernel:src/daemon/shares.rs`：源文件，不带行号。
- `"## Current Round"`（`kernel::daemon::cadence_selection::Sweep::next`）：该函数持有这条字符串。括号里可以是函数、类型或静态变量，不能是模块或 crate，因为模块里任何一个函数有这条字符串都会通过，等于没有核对。8 个字符以上可以只写一部分，更短的必须是整条。对 `inline?` 的字符串只能写成 `"文字…"`，表示以此开头。
- `"fallback": 2220000`（`kernel::daemon::DISPLAY`）：内嵌文档里的一段原文，忽略空白。数值写作 `const 60000`（`kernel::daemon::turn_input::context::elapsed`）这样的形式，只覆盖 1000 或 1024 的倍数。

只写路径的结尾（例如只写类型名和方法名、不写 crate）会报错：它可能对应多个函数，而且不写全就不会被核对。

`../tools/` 里检查 JavaScript 引用的几个程序不识别这些写法，也不会因此报错：它们的模式只匹配单个标识符，路径里的 `::` 不在其中（用含有上述每种写法的样例逐个跑过）。

## 检查

```bash
KERNEL_PKG=<安装目录> KERNEL_PKG_OLD=<v0.9.1 安装目录> bash check.sh   # 全部检查，4 核上约 70 秒；任何一项失败则退出码为 1
bash check.sh --index-only [文档...]                                    # 只做不需要二进制的两项
```

| 结论行 | 内容 |
|---|---|
| `citationCheckerMutants` | 用索引生成一份必须通过的文档，再逐个注入错误，每个都必须被发现 |
| `citations` | 文档里的内核引用全部成立 |
| `indexInSync` | 文件的 sha256 与版本等于 `maps/kernel_release.json`，且重新生成的索引与已提交的逐字节相同 |
| `decoders` | 指令边界、跳转目标、数据地址与 `objdump` 相同，符号名与 `nm -C` 相同，范围是整个 `.text` 和整个符号表；没有 binutils 时为 `skipped` |
| `crossCheck` | 已提交的索引与 `objdump`、`readelf` 的文本输出逐项对照，不使用 `lib/` 里的解码和提取代码：有没有遗漏或多出的调用、字符串、文字常量，长度有没有出现在代码里；没有 binutils 时为 `skipped` |
| `dashboardPage` | 内嵌页面与包里的文件相同 |
| `scenarios` | 全部场景在真实内核上走完，并通过其中的断言；非 Linux x64 时为 `skipped` |
| `scenario.<名字>` | 每个场景一行：断言数、用时，以及没有执行的部分和原因（`not run: …`） |

全部结论写在 `$OUT/verdicts.txt`，`$OUT/summary.md` 是同一内容的表格，失败和没有执行的排在最前面；`$OUT` 缺省为 `.build`。`skipped` 不会使退出码变为 1，所以要看这张表，不能只看退出码。

除 node 和 npm 包外没有别的必需依赖。`indexInSync` 只证明索引由这份二进制生成，不证明提取规则没有错；后者靠 `decoders`、`crossCheck` 和人工抽查。

### CI

`.github/workflows/verify.yml` 的 `kernel` 任务与还原 JavaScript 的 `rebuild` 任务并行，在 GitHub 的 ubuntu x64 机器上运行 `check.sh`。它安装 `maps/kernel_release.json` 记录的版本（不是最新版本）和 v0.9.1，都带 `--ignore-scripts`；把 `summary.md` 写进运行摘要，给每一项没有执行的检查加一条警告，并上传日志和场景输出（`kernel-checks`）。二进制要求 glibc 2.34，安装步骤会与机器的版本比较，不够就失败。

CI 只在内核上运行场景。v0.9.1 只供 `26-upgrade` 使用，因为它先运行 v0.9.1、再在同一个目录上启动内核；其余场景对 v0.9.1 的断言在本地用 `KERNEL_COMPARE=1` 核对，这个版本已经冻结，结果不会再变。`36-claude-start-failure` 的最后一步用 root 身份启动包里真正的 Claude Code，CI 的用户不是 root，这一步在 CI 里显示为没有执行；同一场景的其余断言用替身程序，在 CI 里照常运行。

### 实测的准确率和遗漏率

以下数字在 v0.10.0 上测得。前五行是 `crossCheck` 对全部已收录实例的统计，不是抽样；`node crosscheck.mjs --list` 列出每一处不符。

| 对象 | 检查数 | 错误或多出 | 遗漏 |
|---|---|---|---|
| 对已收录函数的直接调用 | 6757 处调用，5123 条 `calls` | 0 | 0 |
| 代码取地址的可读常量 | 8543 | — | 0（其中 316 个只列在 `unresolved` 里，没有长度） |
| `arg`、`ret`、`store` 的长度 | 5883 | 0 | — |
| `arg`、`ret`、`store` 的归属 | 5368 | 0 | — |
| 指令里的文字立即数 | 4906 | — | 10 |
| first-party 源文件的 panic 行（一次性脚本，不在 `check.sh` 里） | 1173 | 0 | 0 |
| 规则改正之后核对的 44 个函数（44 个不同模块各随机取一个，共 51 个实例；调用和行号由脚本比对，字符串由人逐条阅读） | 212 条确定长度的字符串、66 条调用、10 个 panic 行 | 0 | 26 条字符串只列为 `unresolved`、`inline?` 或 `part?`，没有完全缺失的 |

也就是说，抽样里列为确定的字符串准确率是 212/212；能给出完整文字的比例约为 89%（212/238），其余只给出开头或片段。

`crossCheck` 不能判断 `inline` 类字符串的长度对不对，因为它的长度依据本来就是邻近的常量。把 1378 条不同的 `inline` 文字与 v0.9.1、v0.10.0 的 JavaScript 包以及其他种类的字符串对照，再逐条阅读对不上的 225 条，发现约 8 条被截短或缺了开头；规则改正后已知还剩 `kernel::rpc::shares::object` 里的 `last_req`（应为 `last_request_at` 的前 8 个字符）。引用 `inline` 字符串前请看一眼大纲。

## 场景

`scenarios/run.mjs` 用全新的短路径 HOME 启动 daemon，环境变量从空白构造，不会用到机器上的登录信息。它到不了模型，也不会把 dashboard 公开出去：`PATH` 里只有 node、git、sh 三个链接，机器上装的 `claude`、`codex`、`tailcat` 等程序找不到；API key 是假的，代理变量和模型地址都指向本机一个关闭的端口。需要引擎的场景使用 `scenarios/stubs/` 里的替身程序，它们只说各引擎的协议，并记下收到的全部内容；所以场景能证明 duoduo 发出和接受了什么，不能证明真实引擎如何反应。CLI 只在两处使用（`46-forget` 的 `memory reclaim` 和 `47-console` 的控制台命令），从不调用它的 daemon 子命令。

```bash
node scenarios/run.mjs --new /tmp/pkg-new [01-boot ...]                      # 只在内核上运行
node scenarios/run.mjs --new /tmp/pkg-new --old /tmp/pkg-old [01-boot ...]   # 同样的步骤也在 v0.9.1 上走一遍，并逐行比较
node scenarios/run.mjs --new /tmp/pkg-next --any --base /tmp/pkg-new         # 比较两个内核版本
```

每个场景在自己的进程里运行，端口临时预留（`/tmp/dk-port-*`），所以几次运行可以同时进行。同时运行的场景数缺省为 CPU 数的 1.5 倍，用 `--jobs` 或环境变量 `JOBS` 改。每个场景输出一行；抛出错误、超过 180 秒、断言不成立、一条断言都没有，都算失败，两个版本有差别不算失败。`--strace` 记录每次启动后的文件操作。每个场景的输出在 `.build/scenarios/<名字>/`：`new/steps.txt` 是逐步的结果，去掉了时间、id 和端口；`diff.txt` 是两个版本的差别；`boot.log` 是 daemon 的日志。结束时只终止自己启动的进程组，并删除 HOME；中断时也一样，被 SIGKILL 时来不及清理，会留下 `/tmp/dk-*` 和一个 daemon。

下表是各场景断言的主要结论。实测结果和解释在 `docs/RUST_KERNEL_ANALYSIS.md`，那里用场景名引用。

| 场景 | 断言 |
|---|---|
| `01-boot` | TCP 只监听 127.0.0.1；各路由的状态码；写锁的字段；SIGTERM 后退出码为 0，socket 与锁被删除 |
| `02-rpc-catalog` | 内核识别的方法恰好是内嵌表里的 41 个，v0.9.1 是 39 个；只读端口放行 7 个 |
| `03-void-ingress` | `void` 会话的消息只进事件日志和 outbox，没有邮箱指针；重复消息只记一次；唤醒与压缩被拒绝 |
| `10-writer-lock` | 第二个 daemon 被拒绝；被 SIGKILL 后可以直接接管；内核不接管 v0.9 的锁，启动程序先删除它 |
| `11-kill-recover` | 崩溃后哪些消息重新运行、哪些不会；重启原因的投递；残缺的日志行 |
| `12-idempotency` | 去重键的范围；八个并发重复只产生一个事件；键对应的事件不在日志里时按新消息处理 |
| `13-archive` | 会话归档移动什么、拒绝什么；归档后的下一条消息 |
| `14-http-rpc` | Host 与 Origin 检查、畸形请求、请求体上限、只读方法名单、`/mcp` 与 `/readyz` |
| `15-delivery` | 拉取、确认、WebSocket 推送、重启后的续传、残缺 replay 日志的补齐 |
| `16-event-log` | 索引只保留 7 天而日志不删；按 id 读取；脱敏规则；文件权限；`memory.read` 不越界 |
| `17-share` | 两种分享各能读什么；PIN 锁定；观看上限；隧道中断；用 `tailcat` 的替身 |
| `18-main-session` | 主会话的设置、移交、两个会话同名时的处理 |
| `19-gateway` | 哪些文字由网关回答、哪些交给引擎；文件上传；`/cancel` 后等待中的消息 |
| `20-turn-basics` | 一轮普通对话：参数、环境、hook、两条回复 |
| `21-join-turn` | 一轮进行中到达的消息何时加入（Claude），十九种情形 |
| `21-join-engines` | 同上，Codex、Grok、agy、pi |
| `22-cancel` | `/cancel`、`/clear`、`session.interrupt` 之后引擎进程、下一轮输入和回复 |
| `23-engine-failure` | 引擎进程退出或返回错误时的重试、回复与记录 |
| `24-restart` | 有一轮在运行时停止 daemon，重启后各会话收到什么 |
| `25-slots-idle` | 并发槽位的归还与排队次序；空闲进程的结束与恢复 |
| `26-prompt-layers` | 系统提示各层的次序，以及聊天、主会话和 job 的区别 |
| `26-upgrade` | v0.9.1 用过的目录由内核接手，对话继续（需要 v0.9.1 的安装，否则 `skipped`） |
| `27-instruction-changes` | 提示词、配置和记忆板改动后，引擎进程保留还是重启 |
| `28-turn-input` | 一批消息怎样切成几轮；时间间隔提示；后台任务结束后的那一轮 |
| `29-config-layers` | `session.config` 三层的优先级、拒绝的写法、写回文件时保留什么 |
| `30-skip-unread` | 有未读消息时调用 Skip 被拒绝，五种引擎 |
| `31-engine-launch` | 每种引擎的启动参数、环境和最初的消息 |
| `32-tools` | 渠道、job、分区三种会话各得到哪些 duoduo 工具，说明和参数结构不变 |
| `33-engine-refusal` | 引擎不可用、未知 runtime、历史属于另一引擎时的回答；安装后不必重启 |
| `34-engine-tools` | 经各引擎自己的通道调用 duoduo 工具，包括被拒绝的调用 |
| `35-engine-turns` | 出错、崩溃、取消、切换模型和压缩，五种引擎 |
| `36-claude-start-failure` | Claude Code 还没有回答就退出时内核不报告；最后一步需要 root |
| `36-silent-failure` | 其他没有回答的失败；以及会得到回答的失败 |
| `37-quota-windows`、`37-usage-quota` | 订阅额度的计算；每一轮写进用量账本的内容 |
| `38-engine-settings` | 模型、力度、工具名单从配置到各引擎命令行的对应 |
| `39-engine-probes` | 启动时探测引擎的边界情形；pi 的临时目录；MCP 桥接程序 |
| `40-schedule-table` | 各种 job 规则的下一次运行时间 |
| `41-job-lifecycle` | job 的创建校验、各种结束方式、结果投递和提醒 |
| `42-job-control` | 给运行中的 job 发通知、打断、归档、改期；停止 daemon 之后 |
| `43-cadence` | 一次心跳里各步的先后；没有外部活动时不运行分区 |
| `44-partitions` | 分区的选择次序、冷却、退避；有活跃会话时只运行一个 |
| `45-memory-check` | 十二类记忆检查信号各写一份任务单，不改动 memory 目录 |
| `46-forget` | 内核不执行孤儿遗忘，`duoduo memory reclaim` 仍会删除 |
| `47-console` | 操作员控制台：管道方式、有屏幕时（需要 tmux）、图片（需要 script） |
| `48-first-files` | 首次启动写出的文件；再次启动保留改动、补回缺失 |
| `49-frontmatter` | 十八种 job 文件头各自接受还是拒绝，YAML 1.1 的取值 |
| `50-notices-join` | 单独的通知何时进入运行中的一轮、几条等待的通知开几轮、有未读消息时 Skip 是否生效；按版本分别断言 |
| `51-fork-job` | `fork: true` 在五种引擎上怎样复制对话、哪些写法被拒绝；排队的文件遇到 Skip；`/loop`；按版本分别断言 |
| `52-partition-alarm` | 分区连续失败时主会话是否收到通知；按版本分别断言 |

写新场景时在 `scenarios/` 加一个 `NN-名字.mjs`，导出一个函数。参数 `d` 是 `lib/daemon.mjs` 的 `Daemon`：`d.start`、`d.stop`、`d.restart`、`d.crash` 控制进程，`d.rpc("sock"|"tcp", 方法, 参数)` 返回结果或错误，`d.result(…)` 只接受结果；`d.step`、`d.fileStep` 记录，`d.expect(说明, 是否成立)` 断言，`d.skip(哪一部分, 原因)` 声明没有执行的部分。`d.kind` 为 `new` 或 `old`，两个版本预期不同的地方由它区分。等待某件事发生用 `lib/state.mjs` 的 `until`（没有等到就失败）或 `waitFor`（没有等到返回 null），不要用固定的时长代替等待，否则机器繁忙时会偶尔失败。

## 升级到新的内核版本

内核与 cli 分别升级，cli 走 `../tools/bump.sh`。下面的次序有两处不能颠倒：先生成报告再更新 `maps/`，因为报告把已提交的索引当作旧版本；先改文档再运行 `check.sh`，因为更新索引后失效的引用都会报错。

```bash
cd reconstruction/kernel
# 1. 安装新版本；已提交的版本也要装一份
npm install --prefix /tmp/pkg-next @openduo/duoduo@<新版本> --ignore-scripts
npm install --prefix /tmp/pkg-now  @openduo/duoduo@$(node -p 'require("./maps/kernel_release.json").version') --ignore-scripts
# 2. 静态差别，并列出文档里受影响的段落
mkdir -p .build/bump
node diff.mjs maps /tmp/pkg-next --out .build/bump/diff.md --json .build/bump/diff.json --docs
# 3. 行为差别：同样的场景在两个内核上各走一遍，逐行比较
node scenarios/run.mjs --new /tmp/pkg-next --any --base /tmp/pkg-now --old <v0.9.1 安装目录> --out .build/bump/scenarios
# 4. 更新索引和版本记录
node index.mjs --from /tmp/pkg-next --promote --release
# 5. 按报告改文档；引用随时可以单独检查
node verify_citations.mjs
# 6. 全部检查；docs/ 之外要改的是本文件里的实测数字和场景表
KERNEL_PKG=/tmp/pkg-next KERNEL_PKG_OLD=<v0.9.1 安装目录> bash check.sh
```

第 2 步的报告先列文档，后列代码。文档部分按需要重读的程度排列：

1. 在新版本里不再成立的引用，逐条给出文件、行号和原因。这些必须改，第 5 步的检查器会指出同样的条目。
2. 引用了已删除或已变函数的段落。每个函数给出新出现（`NEW`）和消失（`GONE`）的字符串，以及调用、数值变化的数量，后面是引用它的段落、所在的节和开头文字。函数取消后若有另一个函数持有相同的字符串，标出可能的新名字。
3. 引用了某个类型、而该类型的方法有增删改的段落；以及引用了某个函数、而它现在调用一个新增函数的段落。
4. 引用了只有大小变化的函数的段落，只给行号。大小变化常常只是内联不同。
5. 没有任何文档引用、但带有新出现或消失的字符串的函数。新功能通常在这里，用 `card.mjs` 查清后决定要不要写进文档。

代码部分依次是内嵌文档的变化、源文件的增减、可能改名的函数、新增、删除和变化的函数，以及全部新出现和消失的字符串。报告有两个盲区：改动一个小于 1000 的常量，或者一个比较的方向，只会表现为大小变化或完全不出现；引用写在不带反引号的泛称里时找不到。第 3 步补上一部分：断言失败的场景指出已经改变的规则，`diff.txt` 指出没有被断言的差别。规则有意改变时，改场景里的断言，并在文档里写明从哪个版本起改变。

这套步骤已经在 0.10.0-rc.1 到 0.10.0 上走过一遍，见下节。

### 在 0.10.0-rc.1 到 0.10.0 上的试跑

静态报告：新增 75 个函数、删除 30 个（其中 1 个可能是改名），315 个函数的字符串、调用或数值有变化，404 个只有大小变化。文档一侧，61 个已变函数被直接引用，17 个新增函数与某处引用相邻，另有 45 个带新文字或消失文字的函数没有被引用；把 0.10.0 的文档拿给 rc.1 的索引核对，有 18 处引用不成立，例如 `kernel::wal::sent::Sent::frame` 当时还不存在。

行为比较：47 个场景里 43 个在两个内核上都通过，4 个只在 rc.1 一侧失败，每一处都是两个版本之间的真实差别。`15-delivery`：rc.1 不推送 `session.sent`。`35-engine-turns`：rc.1 恢复 Codex 会话时没有要求省略历史，CHANGELOG 把它列为长会话恢复的修复。`43-cadence`：rc.1 仍与 v0.9.1 一样，心跳事件、记忆检查和选分区没有先后关系，没有外部活动时也会多运行一次分区。`47-console`：在 rc.1 的控制台里看过会话的画面后，消息没有算作已读。前三处在静态报告里也能看到。

最后按第 4 步更新，得到的 `maps/` 与已提交的逐字节相同。

如果新版本换了 Rust 工具链，格式化模板或 panic 位置的内存布局可能改变，`index.mjs` 在各类字符串数量异常时会拒绝生成；这时先对照新工具链修改 `lib/analyse.mjs` 的 `template` 和 `location`，再跑 `selftest.mjs` 和 `crosscheck.mjs`。

## 文件

| 文件 | 作用 |
|---|---|
| `lib/elf.mjs` | 读 ELF：段、符号、重定位、异常表里的栈展开入口 |
| `lib/x86.mjs` | x86-64 指令解码，只取分析需要的操作数 |
| `lib/demangle.mjs`、`lib/names.mjs` | v0 符号名解析；归一化名字与分组规则 |
| `lib/analyse.mjs` | 单个函数的控制流、常量传播、字符串与调用的提取 |
| `lib/model.mjs`、`lib/indexdb.mjs`、`lib/release.mjs` | 按函数分组；加载索引；找到并核对二进制 |
| `lib/docs.mjs`、`lib/docimpact.mjs` | 要检查的文档范围和分段；新版本影响哪些段落 |
| `index.mjs`、`card.mjs`、`diff.mjs`、`verify_citations.mjs`、`mutate_citations.mjs`、`selftest.mjs`、`crosscheck.mjs`、`check.sh` | 上文各节的命令 |
| `scenarios/run.mjs` | 并行运行场景、比较版本 |
| `scenarios/lib/daemon.mjs`、`state.mjs`、`websocket.mjs` | 隔离环境里的 daemon；读取它写出的文件和等待；`/ws` 客户端 |
| `scenarios/lib/gateway.mjs`、`claude-turns.mjs`、`engines.mjs`、`jobs.mjs`、`memory-fixture.mjs` | 编号 10、20、30、40 各组场景共用的步骤和数据 |
| `scenarios/stubs/` | 替身程序：三种 Claude Code（回显、按脚本、按指令）、五种引擎合一的一个、`tailcat` |

目前只支持 linux-x64-gnu 这一份二进制；macOS 和 arm64 的内核由同一份源码编译，但指令不同，这里没有验证。`maps/` 全部是生成物，不要手改。
