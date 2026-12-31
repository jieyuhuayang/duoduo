# duoduo 分析文档

**duoduo 是一个让大语言模型无人值守持续运行的程序；模型自身做不到的事（保存状态、调度、并发、边界检查）由运行时代码完成，需要判断的事交给模型。本目录是这个运行时（npm 包 `@openduo/duoduo`）的分析文档，对齐 v0.10.1；其中一篇专讲 v0.9.1 的 daemon。**

这几个版本要分开看，因为 v0.10.0 把 daemon 从 JavaScript 换成了 Rust 编写的可执行文件（上游称 kernel，本目录称"内核"），证据的种类也随之不同：

- **v0.9.1 的 daemon 与 v0.10.1 的 cli** 有还原源码：把 npm 包里的压缩 JavaScript 还原成可读代码，并证明它与出厂文件是同一个程序（[`../reconstruction/`](../reconstruction/)）。daemon 的还原冻结在 v0.9.1，cli 的继续随上游前进。
- **v0.10.1 的内核** 剥离了符号表，索引做不出来，只有第二种证据，即与 v0.10.0 走同样步骤的场景，结论集中在 KERNEL 第 16 节。
- **v0.10.0 的内核** 没有还原源码，只有两种可以重新核对的证据：从二进制提取的函数、调用与字符串索引，以及用同样的步骤驱动 v0.10.0 与 v0.9.1、再逐行比较的场景（[`../reconstruction/kernel/`](../reconstruction/kernel/README.md)）。

机制的规则在两个版本里大多相同，所以读过 v0.9.1 的分析仍然有用；不同之处由 KERNEL 逐条列出。两类证据各自能证明什么，见 [`SOURCE_RECONSTRUCTION.md`](./SOURCE_RECONSTRUCTION.md)。其余证据来自 npm 包内的提示词原文、本仓库的 [`../subconscious/`](../subconscious/) 与 [`../skills/`](../skills/)、上游 CHANGELOG，以及注明版本的本机部署实测。

下文用 GUIDE、KERNEL、INTERNALS、ARCHITECTURE、COMPARISON、SOURCE_RECONSTRUCTION 分别指 `DUODUO_FRAMEWORK_GUIDE.md`、`RUST_KERNEL_ANALYSIS.md`、`AGENT_INTERNALS_ANALYSIS.md`、`ARCHITECTURE_ANALYSIS.md`、`AGENT_FRAMEWORKS_COMPARISON.md`、`SOURCE_RECONSTRUCTION.md`。

## 阅读地图

按要做的事选起点：入门读 GUIDE，部署与升级读 ARCHITECTURE，核对现在这一版的机制读 KERNEL，KERNEL 写明"与 v0.9.1 相同"的规则细节读 INTERNALS，确认证据本身是否可信读 SOURCE_RECONSTRUCTION。

| 你是谁 / 你想知道什么 | 从这里开始 |
|---|---|
| 第一次接触 duoduo，想在 15 分钟内建立全貌 | [GUIDE](./DUODUO_FRAMEWORK_GUIDE.md) 第 0 节，然后按 0.5 节的 15 分钟读法，读第一至第五部分各自的第一段和第六部分 |
| 产品经理或架构师，想理解设计思路 | [GUIDE](./DUODUO_FRAMEWORK_GUIDE.md) 全文。自我改进在第四部分（全文核心）；代码强制的检查、成本控制、失败处置与可观测性在第五部分；可借鉴的设计与局限在第六部分 |
| 想知道从 v0.7.1 到 v0.10.1 改了什么 | [GUIDE](./DUODUO_FRAMEWORK_GUIDE.md) 附录 D |
| 正在用 v0.9.1，考虑升级 | [KERNEL](./RUST_KERNEL_ANALYSIS.md) 的"结论"（三项回归和行为变化），再按 [ARCHITECTURE](./ARCHITECTURE_ANALYSIS.md) §5.3 的核对清单执行 |
| 要部署或运维 | [ARCHITECTURE](./ARCHITECTURE_ANALYSIS.md) §2（安装、认证来源、引擎、环境变量的位置）、§5（日常命令、重启、升级）；命令速查在附录 A |
| 会话不回复，或 daemon 起不来 | [ARCHITECTURE](./ARCHITECTURE_ANALYSIS.md) §5.8 |
| 工程师，要核对 v0.10.0 某个机制的证据 | [KERNEL](./RUST_KERNEL_ANALYSIS.md) 对应的节；规则没有变的细节在 [INTERNALS](./AGENT_INTERNALS_ANALYSIS.md) 的同号节，KERNEL 附录 B 是对照表。从 GUIDE 的某一节出发时，查 GUIDE 附录 C |
| 要查落库的事件类型或控制面 RPC 方法 | [KERNEL](./RUST_KERNEL_ANALYSIS.md) 附录 A（v0.10.0，41 个方法）；[INTERNALS](./AGENT_INTERNALS_ANALYSIS.md) 附录 B（v0.9.1，39 个方法） |
| 做技术选型，比较 duoduo、hermes-agent、pi | [COMPARISON](./AGENT_FRAMEWORKS_COMPARISON.md) §0 的结论与三项目速览、§4 的十维度对比、§6 的融合架构建议 |
| 想知道 duoduo 与 botmux 在驱动 Claude Code、Codex 上的差异与优劣 | [DUODUO_VS_BOTMUX](./DUODUO_VS_BOTMUX.md) 第 0 节的结论与速览 |
| 想知道证据为什么可信、文档里的代码引用怎样被核对 | [SOURCE_RECONSTRUCTION](./SOURCE_RECONSTRUCTION.md) 的"结论"、第 5 节（JavaScript 引用）与第 7 节（内核） |
| 要改进还原流水线本身 | [RECONSTRUCTION_EFFICIENCY_RESEARCH](./RECONSTRUCTION_EFFICIENCY_RESEARCH.md) 第 0 节的结论与第 8 节的建议清单 |
| 要写或核对某个机制，先查一个符号的调用方、被调用方、字符串和已经引用它的文档节 | daemon v0.9.1：`node reconstruction/tools/symbol_card.mjs <真名>`；内核：`node reconstruction/kernel/card.mjs <函数名>`，两者都接受 `env:`、`string:` 等反向查询。cli 没有符号卡片，查 `reconstruction/maps/symbols_cli.json` 与 `xref_cli.json` |
| 要修改这些文档 | 本文末尾的"维护约定" |

## 文档之间的关系

KERNEL 与 INTERNALS 是证据文档，按名字引用代码，前者讲 v0.10.0，后者讲 v0.9.1，第 1 至 13 节的主题一一对应。KERNEL 只写核对过的结果和差别，没有变化的规则引用 INTERNALS，不重复。GUIDE 不含代码引用，附录 C 把每一节对应到两篇证据文档；ARCHITECTURE 讲部署与运维，机制证据指向 KERNEL；COMPARISON 与 DUODUO_VS_BOTMUX 的 duoduo 部分以这几篇为依据。

```
reconstruction/          还原源码（daemon v0.9.1、cli）与索引
     ├──────────▶ INTERNALS      v0.9.1 daemon 的逐机制证据
     │                 ▲ 规则没有变的细节
reconstruction/kernel/   内核索引与两版对照场景
     ├──────────▶ KERNEL         v0.10.0 daemon 的证据与两版差别
     │                 ▲ 附录 C：每一节对应的证据节
     │              GUIDE         写给产品经理的入门
     ├──────────▶ ARCHITECTURE   v0.10.1 的部署、升级与运维
     └──────────▶ COMPARISON、DUODUO_VS_BOTMUX

SOURCE_RECONSTRUCTION    上面两类证据为什么可信、边界在哪里
```

## 文档清单与对齐版本

除 INTERNALS 外，讲 duoduo 本身的文档都对齐 v0.10.1，其中引用内核函数的结论以 v0.10.0 为准；引用 v0.9.1 的地方逐句写明版本。

| 文档 | 读者与内容 | 对齐版本 |
|---|---|---|
| [DUODUO_FRAMEWORK_GUIDE.md](./DUODUO_FRAMEWORK_GUIDE.md) | 写给产品经理的入门，只假设读者知道大语言模型是输入文本、输出文本的程序。从模型的五个限制出发，第一至第四部分说明运行时的对策：五个可替换的引擎、一条消息的处理、两套独立的定时器、自我改进；第五部分讲无人值守下的检查、成本、失败与可观测性，第六部分总评。附录 C 是证据对照，附录 D 汇总版本变化 | v0.10.0 |
| [RUST_KERNEL_ANALYSIS.md](./RUST_KERNEL_ANALYSIS.md) | 写给工程师与运维者的证据文档：v0.10.0 内核的每个子系统怎样实现、与 v0.9.1 相比哪些相同、哪些改变、哪些变差；第 14 节讲操作员终端，第 16 节记录 v0.10.1 实测到的变化，附录 A 是事件类型与 RPC 方法全集，附录 B 对应 INTERNALS 的节与场景 | v0.10.0，对照 v0.9.1；第 16 节是 v0.10.1 |
| [AGENT_INTERNALS_ANALYSIS.md](./AGENT_INTERNALS_ANALYSIS.md) | 写给工程师的证据文档，讲最后一个 JavaScript 版 daemon。第 1 至 13 节各讲一个子系统，第 14 节汇总未证实的项；附录 B 列出事件类型、RPC 方法与只读端口放行的方法 | daemon v0.9.1，不再随上游前进；`cli:` 引用是 v0.10.1 |
| [ARCHITECTURE_ANALYSIS.md](./ARCHITECTURE_ANALYSIS.md) | 部署与运维：分发形态与支持的平台、安装与配置、两个目录与写锁、控制面、日常命令、重启与升级、排错、渠道适配器、实测记录、运维风险 | v0.10.1；§7 的实测记录逐条注明测量时的版本 |
| [AGENT_FRAMEWORKS_COMPARISON.md](./AGENT_FRAMEWORKS_COMPARISON.md) | duoduo、hermes-agent、pi 三个框架的设计哲学、十个维度的横向对比与优劣总评，以及面向自我迭代、擅长长周期金融预测任务的 agent 的融合架构建议 | duoduo 部分对齐 v0.10.1；hermes-agent 与 pi 的事实来自 2026-07-03 调研时的源码快照 |
| [DUODUO_VS_BOTMUX.md](./DUODUO_VS_BOTMUX.md) | duoduo 与 botmux 驱动 Claude Code、Codex 的方式对比：集成边界、输入与 turn 结束的判断方式、两条路线各自的长处与代价 | duoduo 部分对齐 v0.10.1；botmux 对齐 2026-10-16 的 master 快照（commit `f77f32e`） |
| [SOURCE_RECONSTRUCTION.md](./SOURCE_RECONSTRUCTION.md) | 证据的方法：JavaScript 的还原为什么可以证明等价，升级时怎样迁移名字，文档引用怎样核对，Rust 内核的取证方法与局限 | 讲方法；各对象的版本见它的"结论"表 |
| [RECONSTRUCTION_EFFICIENCY_RESEARCH.md](./RECONSTRUCTION_EFFICIENCY_RESEARCH.md) | 调研记录：针对"源码无法精确还原"与"每次升级都要重新锚定"两个痛点的外部方法与建议清单。不描述 duoduo 的机制 | 调研日期 2026-11-04，对流水线的描述以 v0.8.7 为准 |

## 维护约定

维护本目录的文档时遵守六条约定：内容只写对齐版本的现状，每条机制主张标置信；结论先行、同层各项 MECE，措辞用字面表述；代码引用只用不带行号、由程序核对的写法（JavaScript 两种，内核四种），GUIDE 不含代码引用；引用没有真名的代码之前，先用 `name_symbol.mjs` 给它登记名字；行号只减不增，每份文档的行号数有只能下调的上限；每次改动后运行引用检查，上游发版时按固定顺序更新引用。下面逐条说明。

### 内容只写对齐版本的现状，并写明是哪个版本

关于 daemon 的每条陈述都要能看出属于 v0.9.1 还是 v0.10.0，不把一个版本的证据用在另一个版本上："两版相同"要么来自对照场景，要么写明只是静态比较。内核的事实写进 KERNEL，不写进 INTERNALS；INTERNALS 只在发现错误或得到新的 v0.9.1 实测结果时修改。不说内核被"还原"或"证明等价"。

每条机制主张标 `confirmed`（对照对齐版本的代码或包内提示词原文确认过）或 `未证实推测`（同时写明缺什么证据），不把推断写成事实。结论被更正时，直接把原文改成最新的已核实结论，不写勘误说明、删除线或修订记录，旧措辞留在 git 历史里；各版本之间的变化汇总在 GUIDE 附录 D；v0.9.1 与 v0.10.0 的差别由 KERNEL 逐项说明，升级时要做的事写在 ARCHITECTURE §5.3。

流水线的计数（导出块数、真名数、改名条目数、AST 节点数）不抄进正文，一律引用 [`reconstruction/maps/pipeline_report.json`](../reconstruction/maps/pipeline_report.json)，因为它每次构建都重新生成，而手抄的数字不会跟着更新；运行时自身的参数（默认值、上限、超时）则写出数值并给出代码证据。

### 结论先行，用字面表述

每篇文档、每节、每小节的第一句是该层的结论，下文分层展开，同一层的各项互不重叠、合起来不遗漏（MECE）。分析和推理写成前后衔接的段落，列表只用于本身就是并列清单的内容（枚举、对照表、步骤）。措辞用字面表述，不用比喻或文艺化说法；已有标准术语的概念用标准术语，不另起名字。

### JavaScript 代码的两种引用写法

引用 daemon v0.9.1 与 cli 的代码只有两种写法，都不带行号，都由构建检查；写法的唯一定义在 `reconstruction/tools/anchor_forms.mjs`。GUIDE 是例外：它不含任何代码引用（行号、短名、函数名、代码片段），可信度来自附录 C 的证据对照；上游改了某个机制时，改 GUIDE 的正文和附录 D，不给它加代码引用。

| 写法 | 表示什么 | 检查工具 | 构建失败的条件 |
|---|---|---|---|
| `` `真名 (短名)` ``，例如 `atomicAppendEvent (Xt)` | 指向一个符号。真名来自 esbuild 的 `__export` 表，或是登记在 `reconstruction/maps/inferred_daemon.json` 里的推断名，跨版本不变；短名是美化后 bundle（`daemon.pretty.js`、`cli.pretty.js`）里的 mangled 名，保留它是为了方便在 bundle 里搜索 | `verify_citations.mjs` | 真名不在任何符号索引里（被上游删除或改名，或者只在正文里起了名、没有登记）；短名不是该符号当前的短名 |
| `` `代码片段`（`真名`） ``，例如 `stage: "runtime_mismatch"`（`drainSessionMailbox`） | 这句代码就是证据。片段里的标识符按美化后 bundle 的拼写写，即写短名 | `check_bare_anchors.mjs` | 真名不在符号索引里；片段中没有任何有辨识度的 token（至少 2 个字符的字符串字面量，或至少 3 个字符的非关键字标识符）落在该符号当前的声明范围内；片段调用的某个短名、写出的某个数字不在这个范围内；`名字 = 数值` 形式的子句不作为完整的记号序列出现在这个范围内；片段本身不按原文出现在这个范围内（空白不计，`…` 表示中间有省略） |

`verify_citations.mjs` 对第一种写法的检查不依赖它出现在哪里：正文、表格和围栏里的图都会被读到，带不带行号都一样。真名在所有符号索引里都找不到时，只要它的拼写像真名（至少 8 个字符，lowerCamelCase、UPPER_SNAKE 或多段 PascalCase），括号里又是短名形状的标识符，构建就失败；这两个条件是为了让正文里普通的"词 (词)"不被误报。

另外五条写法规则：

- **cli bundle 的符号写 `cli:` 前缀**：`cli:真名 (短名)`，`代码片段`（`cli:真名`）。片段写法不写前缀时一律按 daemon 查找；括号写法对 cli 独有的真名不要求前缀，但两个 bundle 都有的真名不写前缀即指 daemon，统一写前缀最不容易出错。
- **片段优先引用字符串字面量。** 字符串字面量跨版本基本不变；片段里写的 mangled 标识符在发版后通常会变，变了之后 `check_bare_anchors.mjs` 判这条片段不成立，`retarget_snippets.mjs` 能自动改对其中多数，代码结构也变了的要手工修改。
- **`pi-worker.js` 与 `feishu-gateway.js` 不在还原流水线的范围内，没有真名**（v0.9.1 的核心包已不带 `feishu-gateway.js`，v0.10.0 的也不带 `pi-worker.js`；现有的这类引用出自更早的包）。从中引用的字符串字面量写成普通引号文字，并注明"（pi-worker.js 字面量）"或"（feishu-gateway.js 字面量）"，不写成片段写法，也不带行号。
- **不写裸短名。** 只写一个 `短名` 的引用不能被任何检查核对，下一版里它可能属于另一段代码。
- **不写斜杠简写 `真名/短名`。** 正文里的 `a/b` 也表示"a 或 b"，所以真名已不在索引里时，检查器只在右半部分是已索引的短名、或含大写字母、数字或 `$` 时才把它当作引用；右半部分是未索引的全小写短词时，这处失效的引用被当作普通文字跳过，同样的内容写成 `真名 (短名)` 则会让构建失败。

### 内核代码的四种引用写法

内核的符号名来自没有剥离的符号表，不需要命名，直接写完整路径。四种写法由 `reconstruction/kernel/verify_citations.mjs` 核对，只读已提交的索引，不需要二进制：

| 写法 | 表示什么 |
|---|---|
| `kernel::wal::append` | 函数、类型、静态变量或模块，从 crate 名（`kernel` 或 `console`）写起的完整路径；trait 方法有歧义时写成 `<kernel::daemon::gateway::Gateway as IngressOwner>::archiving` 的形式 |
| `kernel:src/daemon/shares.rs` | 源文件，不带行号 |
| `"Runtime lock already held"`（`kernel::daemon::ownership::Lease::initialize`） | 这个函数持有这条字符串；8 个字符以上可以只写一部分 |
| `const 60000`（`kernel::daemon::turn_input::context::elapsed`），或内嵌文档里的一段原文 `"batchSize": 5`（`kernel::daemon::turn_input::GUIDE`） | 数值或内嵌文档的内容；数值只覆盖 1000 或 1024 的倍数 |

字符串和调用只说明函数里有什么，不说明次序和条件。所以内核结论标 `confirmed` 时要写明是静态阅读还是实测，实测的给出场景名。索引里没有某个函数，不能证明源码里没有，它可能被内联了；否定性结论要写明是"索引里没有"。

### 引用没有真名的 JavaScript 代码之前先命名

esbuild 只为模块导出的符号留下原名，很多函数、模块初始化器和常量没有真名。要引用其中一个时，先用 `reconstruction/tools/name_symbol.mjs` 给它登记一个推断名，再按 `真名 (短名)` 或片段写法引用。只在正文里起一个名字而不登记同样不行：没有检查能发现这个名字在还原源码里并不存在。

`name_symbol.mjs` 在写入任何文件之前做完全部检查，一批名字要么全部写入、要么全部拒绝。它确认：给它的 bundle 正是 `reconstruction/maps/` 描述的版本；短名是可以命名的顶层声明（函数、esbuild 的 `__esm` 模块初始化器，或只由字面量组成的常量）；这个短名还没有名字；它属于 duoduo 自己的代码，而不是随包的第三方库；名字的拼写与种类相符（函数用 lowerCamelCase，模块初始化器用 `init<名字>Module`，常量用带下划线的 UPPER_SNAKE，都至少 8 个字符，并且不与 bundle 里的任何变量名、也不与任何 bundle 的已有真名重复）；所属子系统是 `first-party/` 已有的目录之一。通过后它写入 `inferred_daemon.json`、`subsys_daemon.json`，并只为新名字在 `inferred_daemon.shape.json` 里加基线条目；归属没有代码证据、由人读过函数体后用 `--allow-unproven` 断言的名字，另记入 `inferred_daemon.asserted.json`。名字在下一次运行 `rebuild.sh` 时进入还原源码、`first-party/` 和符号索引，复核后用 `PROMOTE=1` 写入仓库；引用检查按符号索引核对，所以新名字要在这之后才能被引用。

运行时的默认值常量通常在 esbuild 的模块初始化器里赋值。这时给初始化器命名，再用片段写法引用赋值语句，例如 Notify 拒投阈值的环境变量名与默认值：`eW = "ALADUO_NOTIFY_UNCONSUMED_HOURS", pO = 1`（`initNotifyConsumerStalenessModule`）。

两种情况给不了代码引用。cli 里没有真名的函数要先用 `name_symbol.mjs --bundle cli` 登记推断名才能按名字引用，登记之前只引用它打印的字符串。一个无法命名的短名，如果包含它的已命名函数里有一句代码能证明主张，就用那句代码作片段引用；连这样的函数也没有时，不给代码引用，把主张降为 `未证实推测` 或删去。

### 行号只减不增

行号不是能跨版本成立的证据：esbuild 每次构建都重新分配短名，格式化器重新断行，大部分行号每个版本都会移动，有些无法迁移，只能删除；真名跨版本不变，符号在哪一行由 `reconstruction/maps/symbols_*.json` 给出，正文不需要重复。因此不写任何新的行号。

`reconstruction/maps/bare_anchor_baseline.json` 给每份文档记两个上限：`lineNumbers` 是任何形状的行号总数，`unbound` 是三种带行号的旧写法之外、没有检查能核对的行号数，保持为 0。`check_bare_anchors.mjs` 在任一数量超过上限时让构建失败，所以新增一个行号，即使写法正确，也会失败；新加入 `docs/` 的文档上限从 0 开始。删掉行号之后，在同一次提交里用 `check_bare_anchors.mjs` 的 `--baseline reconstruction/maps/bare_anchor_baseline.json --write-baseline` 下调上限；这个选项拒绝上调上限，`--allow-raise` 能越过这项拒绝，但不用来给新写的行号腾出位置。三种带行号的旧写法（`真名 (短名)` 后接行号、`短名` 后接行号、`代码片段` 后接行号）在删除之前仍被逐条检查。一条引用的证据找不到时直接删除它；主张没有其他证据支撑时，降为 `未证实推测`。

### 检查与发版后的更新

每次改动文档后运行引用检查。完整的检查是 `reconstruction/tools/rebuild.sh`：它检查 `docs/` 下的全部文档，另外按符号身份检查 `CLAUDE.md` 与 `reconstruction/*.md` 里的 `真名 (短名)` 配对；CI 的 `.github/workflows/verify.yml` 在每个 PR 和每次推送到 `main` 时运行它，另有一个并行的任务运行内核的 `reconstruction/kernel/check.sh`，不带 `PROMOTE=1` 时不写入仓库；运行方法见 [`../CLAUDE.md`](../CLAUDE.md)。只改了文档时，运行 `reconstruction/tools/check_docs.sh`。它用上一次 `rebuild.sh` 留在 `reconstruction/.build/`（或 `OUT` 指定的目录）里的符号索引和美化 bundle，只跑 `rebuild.sh` 的引用检查与行号检查（`verify_citations.mjs`、`check_doc_anchors.mjs`、`check_bare_anchors.mjs`），几秒出结果，不写任何文件。含内核引用的文档另跑内核的检查：

```bash
cd reconstruction && OUT=.build bash tools/check_docs.sh ../docs/<改过的文档>.md
node kernel/verify_citations.mjs ../docs/<改过的文档>.md
```

上游发布新版本时，cli 与内核分别升级，daemon 的还原不动。内核一侧从 `reconstruction/kernel/diff.mjs` 的报告开始，它列出引用了已变函数的文档行，步骤见 [`../reconstruction/kernel/README.md`](../reconstruction/kernel/README.md)。cli 一侧先按 [`../CLAUDE.md`](../CLAUDE.md) 与 SOURCE_RECONSTRUCTION 中"跟随上游升级"一节规定的顺序运行 `bump.sh` 迁移推断名，再运行 `rebuild.sh`。按名字写的引用在发版后需要的机械更新有两项：`retarget_symbols.mjs` 按新旧两版的改名表替换 `真名 (短名)` 里的短名，现在只需对 cli 运行；片段里写的 mangled 标识符由 `retarget_snippets.mjs` 改写。`retarget_snippets.mjs` 对函数体没变的声明按旧版本逐个记号改写；对改过的声明按新声明重新推出片段，只在唯一匹配、或旧声明里同样多处匹配时按序号对应、且改写后通过 `check_bare_anchors.mjs` 的核对时才改写。推不出的片段说明所引的代码变了，要重读后手工改，或改为引用字符串字面量。遗留行号另有两个迁移步骤：`retarget_docs.mjs apply` 排在上面两项之前，`verify_citations.mjs --fix` 排在最后；完整顺序见 CLAUDE.md。

机械更新之外，真名消失或片段不再成立的引用会被检查报出，要对照新版代码重新核对它支撑的主张。检查报不出的是引用仍然成立、但代码行为已经改了的主张。`bump.sh` 写出的 `.build/bump/impact.md` 按需要重读的程度列出这类位置。第 1 到 3 档是引用了改动代码的位置，分为重读、核对、略读。第 2c 档是引用的函数没变、但它直接调用的函数变了的位置。第 4 档是改动的代码没有任何文档引用、但段落里出现了改动行中的代码词或消息字符串的位置。仓库里保存的 workflow `upgrade-docs` 按这份清单分组更新文档（步骤见 [`../reconstruction/README.md`](../reconstruction/README.md) "跟随上游升级"一节）。

文档对准的 JavaScript 版本记在 `docs/.pretty-anchor-target`，每个 bundle 一行（`daemon v0.9.1`、`cli v0.10.1`），构建检查它与 `pipeline_report.json` 的 `packages` 字段一致，只在升级进行中、文档已对准新版本而 `maps/` 尚未提升时例外；`PROMOTE=1` 要求它已经写成新版本，由 `retarget_docs.mjs apply --stamp` 写入。内核的版本记在 `reconstruction/kernel/maps/kernel_release.json`，停在 v0.10.0，因为 v0.10.1 起的内核没有符号表。
