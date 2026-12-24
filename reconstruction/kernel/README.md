# Rust 内核的分析方法

v0.10.0 起，duoduo 的 daemon 是一个 Rust 可执行文件（npm 包 `@openduo/duoduo-kernel-<平台>` 里的 `duoduo-kernel`），`dist/release/daemon.js` 只负责找到并启动它。本目录从这个文件里提取可以核对的事实：有哪些函数、谁调用谁、用到哪些字符串和数值、在真实运行时读写什么。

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

四种写法，都由 `verify_citations.mjs` 只凭已提交的索引核对，不需要二进制：

- `kernel::daemon::cadence_selection::Sweep::next`：函数、类型、静态变量或模块，从 crate 写起的完整路径。写在正文、表格或代码块里都会核对。T 的某个方法名只属于一个 trait 时可以写成 `kernel::daemon::gateway::Gateway::effort_levels`，否则写带 `as` 的形式。
- `kernel:src/daemon/shares.rs`：源文件，不带行号。
- `"## Current Round"`（`kernel::daemon::cadence_selection::Sweep::next`）：该函数持有这条字符串。括号里可以是函数、类型或静态变量，不能是模块或 crate，因为模块里任何一个函数有这条字符串都会通过，等于没有核对。8 个字符以上可以只写一部分，更短的必须是整条。对 `inline?` 的字符串只能写成 `"文字…"`，表示以此开头。
- `"fallback": 2220000`（`kernel::daemon::DISPLAY`）：内嵌文档里的一段原文，忽略空白。数值写作 `const 60000`（`kernel::daemon::turn_input::context::elapsed`）这样的形式，只覆盖 1000 或 1024 的倍数。

只写路径的结尾（例如只写类型名和方法名、不写 crate）会报错：它可能对应多个函数，而且不写全就不会被核对。

`../tools/` 里检查 JavaScript 引用的几个程序不识别这些写法，也不会因此报错：它们的模式只匹配单个标识符，路径里的 `::` 不在其中（用含有上述每种写法的样例逐个跑过）。

## 检查

```bash
KERNEL_PKG=<安装目录> bash check.sh      # 全部检查，每项一行结论，任何一项失败则退出码为 1
bash check.sh --index-only [文档...]      # 只做不需要二进制的两项
```

| 结论行 | 内容 |
|---|---|
| `citationCheckerMutants` | 用索引生成一份必须通过的文档，再逐个注入错误，每个都必须被发现 |
| `citations` | 文档里的内核引用全部成立 |
| `indexInSync` | 文件的 sha256 与版本等于 `maps/kernel_release.json`，且重新生成的索引与已提交的逐字节相同 |
| `decoders` | 指令边界、跳转目标、数据地址与 `objdump` 相同，符号名与 `nm -C` 相同，范围是整个 `.text` 和整个符号表；没有 binutils 时为 `skipped` |
| `crossCheck` | 已提交的索引与 `objdump`、`readelf` 的文本输出逐项对照，不使用 `lib/` 里的解码和提取代码：有没有遗漏或多出的调用、字符串、文字常量，长度有没有出现在代码里 |
| `dashboardPage` | 内嵌页面与包里的文件相同 |
| `scenarios` | 三个场景能在真实内核上走完，并通过其中的断言；非 Linux x64 时为 `skipped` |

除 node 和 npm 包外没有别的依赖。`indexInSync` 只证明索引由这份二进制生成，不证明提取规则没有错；后者靠 `decoders`、`crossCheck` 和人工抽查。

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

`scenarios/run.mjs` 用全新的短路径 HOME 和独立端口启动 daemon，环境变量从空白构造，不会用到机器上的登录信息，也不调用 duoduo 的 CLI。它到不了模型，也不会把 dashboard 公开出去：`PATH` 里只有 node、git、sh 三个链接，机器上装的 `claude`、`codex`、`tailcat` 等程序找不到；API key 是假的，代理变量和模型地址都指向本机一个关闭的端口。结束时只终止自己启动的进程组，并删除 HOME；场景程序被 Ctrl-C 或 SIGTERM 中断时也一样（被 SIGKILL 时来不及清理，会留下 `/tmp/dk-*` 和一个 daemon）。同样的步骤可以在 v0.9.1 上再跑一遍，两边的结果去掉时间、id、端口后逐行比较：

```bash
node scenarios/run.mjs --new /tmp/pkg-new --old /tmp/pkg-old [--strace] [01-boot ...]   # 输出在 .build/scenarios/<名字>/
```

在 v0.10.0 与 v0.9.1 上的实测结果：

- `03-void-ingress`：一条 `void` 频道消息、重复消息、通知、被拒绝的命令、拉取与确认，两个版本写出的事件日志、outbox、去重表、会话文件和 RPC 返回在归一化后没有差别。
- `02-rpc-catalog`：新增 `session.interrupt`、`session.prompt`、`skip.decide`，不再有 `job.create`；只读 TCP 端口放行的方法两边相同。
- `01-boot`：`daemon-writer.json` 的字段不同（没有 `boot_id`，多了 `locked_directory` 和 `socket`）；`system.config` 少了 `sdk_debug` 等四个日志开关；启动时的运行时探测把 `pi` 报为不可用（v0.9.1 报为可用）；启动日志的条目不同。

写新场景时在 `scenarios/` 加一个 `NN-名字.mjs`，导出一个函数，用 `d.rpc("sock"|"tcp", 方法, 参数)`、`d.step`、`d.fileStep`、`d.expect` 记录结果。

## 升级到新的内核版本

```bash
npm install --prefix /tmp/pkg-next @openduo/duoduo@<版本>
node diff.mjs maps /tmp/pkg-next --docs ../../docs --out .build/diff.md   # 先读这份报告
node index.mjs --from /tmp/pkg-next --promote --release                   # 更新 maps/
KERNEL_PKG=/tmp/pkg-next KERNEL_PKG_OLD=/tmp/pkg-old bash check.sh
```

报告依次列出：引用了已变函数的文档行、内嵌文档的变化、可能改名或移动的函数、新增和删除的函数、字符串或调用或数值有变化的函数（`NEW`、`GONE` 标出在整个二进制里新出现或消失的字符串）、只有大小变化的函数。大小变化和字符串在函数之间移动常常只是内联不同，不等于行为改变；反过来，改动一个小于 1000 的常量或一个比较方向不会出现在报告里，只会表现为大小变化或完全不出现。`diff.mjs` 已在 0.10.0-rc.1 与 0.10.0 之间试跑。

如果新版本换了 Rust 工具链，格式化模板或 panic 位置的内存布局可能改变，`index.mjs` 在各类字符串数量异常时会拒绝生成；这时先对照新工具链修改 `lib/analyse.mjs` 的 `template` 和 `location`，再跑 `selftest.mjs` 和 `crosscheck.mjs`。

## 文件

| 文件 | 作用 |
|---|---|
| `lib/elf.mjs` | 读 ELF：段、符号、重定位、异常表里的栈展开入口 |
| `lib/x86.mjs` | x86-64 指令解码，只取分析需要的操作数 |
| `lib/demangle.mjs`、`lib/names.mjs` | v0 符号名解析；归一化名字与分组规则 |
| `lib/analyse.mjs` | 单个函数的控制流、常量传播、字符串与调用的提取 |
| `lib/model.mjs`、`lib/indexdb.mjs`、`lib/release.mjs` | 按函数分组；加载索引；找到并核对二进制 |
| `index.mjs`、`card.mjs`、`diff.mjs`、`verify_citations.mjs`、`mutate_citations.mjs`、`selftest.mjs`、`crosscheck.mjs`、`check.sh` | 上文各节的命令 |

目前只支持 linux-x64-gnu 这一份二进制；macOS 和 arm64 的内核由同一份源码编译，但指令不同，这里没有验证。`maps/` 全部是生成物，不要手改。
