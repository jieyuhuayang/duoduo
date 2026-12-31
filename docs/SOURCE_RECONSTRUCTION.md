# duoduo 源代码还原方法论

> 配套产物在 [`../reconstruction/`](../reconstruction/)。本文回答三个问题：还原出的源码凭什么可以认为就是出厂的程序；分析文档里的代码引用凭什么可以复核；v0.10.0 起 daemon 不再是 JavaScript，对它的分析能可信到什么程度。基于还原源码的分析见 [`DUODUO_FRAMEWORK_GUIDE.md`](./DUODUO_FRAMEWORK_GUIDE.md)（入门与设计思路）和 [`AGENT_INTERNALS_ANALYSIS.md`](./AGENT_INTERNALS_ANALYSIS.md)（v0.9.1 daemon 的逐机制证据）；Rust 内核的证据文档是 [`RUST_KERNEL_ANALYSIS.md`](./RUST_KERNEL_ANALYSIS.md)；每道检查的实测记录见 [`../reconstruction/VERIFICATION.md`](../reconstruction/VERIFICATION.md)。
>
> 本文不复述计数。导出块数、恢复的名字数、改名条目数、可读树的文件数与子系统数、每道检查的结论，都以 `rebuild.sh` 生成的 [`reconstruction/maps/pipeline_report.json`](../reconstruction/maps/pipeline_report.json) 为准。

## 结论

**从出厂的 minified bundle 到 `reconstruction/` 下的可读源码，每一步都是不改变语义的机械变换，每一步都有一道会失败的机器检查；因此还原产物 `recon/daemon.recon.js` 可以被证明与 v0.9.1 出厂的 `daemon.js` 是同一个程序，分析文档里的每条代码引用也在每次构建时按符号名重新核对。v0.10.0 起的 daemon 是 Rust 编译出的可执行文件，做不到这种证明，本仓库对它只提取可以核对的证据，不还原源码。**

本仓库因此同时维护三样东西，各有自己的版本，可信程度也不同：

| 对象 | 对齐的版本 | 手段 | 能证明什么 |
|---|---|---|---|
| daemon 的 JavaScript | 冻结在 v0.9.1，这是最后一个 JavaScript 版 daemon | 还原源码，本文第 1 至 6 节 | 还原产物与出厂文件是同一个程序；它不会再变，所有检查仍在每次构建时重跑 |
| cli 的 JavaScript | v0.10.1，随上游前进 | 同上 | 同上 |
| Rust 内核 | 索引停在 v0.10.0；v0.10.1 起的二进制没有符号表，只能运行场景 | 从二进制提取索引，加在真实内核上运行的场景，本文第 7 节 | 某个函数存在、持有某条字符串、调用某个函数；某个输入下写出哪些文件、返回什么。不能证明一段机制描述完整 |

每个 bundle 的版本记在 `reconstruction/maps/pipeline_report.json` 的 `packages` 字段，内核的版本与文件哈希记在 `reconstruction/kernel/maps/kernel_release.json`。

上游不发布运行时源码，本仓库做还原的许可依据是上游的许可证。上游的许可证（FSL-1.1-Apache-2.0）及其 agent 附加条款（仓库根目录 `LICENSE.agents.yaml`）明确允许对已发布代码做反压缩、反编译、追踪和分析，并允许分享补丁与修改后的构建。这些许可覆盖 `@openduo/duoduo` 的每一个已发布版本，条款只禁止竞争性商业使用。

JavaScript 部分只以压缩形式发布，还原仍然做得到：esbuild 的 `--minify` 重命名标识符、压缩语法和空白，却把还原需要的三样东西留在了产物里。第一是字符串字面量：事件名、RPC 方法名、日志文本原样保留，逆向时靠它们在 bundle 里定位代码。第二是模块边界：CommonJS 模块包在 `__commonJS` 助手的调用里，延迟初始化的 ESM 模块以一个 `__esm` 初始化器结束。第三是原始导出名：`__export(导出对象, { 原名: () => 短名 })` 调用逐字记录了源码里的导出名。模块边界让无损拆包和按模块判定归属成为可能，导出名让大部分 first-party（duoduo 自研）符号能改回上游自己起的名字。没有导出名的代码由本仓库推断命名；这部分名字不是从产物里读出来的，所以每一个都登记为可以被推翻的主张，在每次构建时核对。

JavaScript 部分的结论由下面五节分别证明，第 6 节说明建立在它们之上的分析索引与发行历史，第 7 节说明 Rust 内核的取证方法和它的局限：

| 节 | 手段 | 保证 |
|------|------|------|
| **1 排版与拆包不改变语义** | 锁定版本的 js-beautify；出厂 bundle 与美化结果的 AST 全等证明；按字节偏移拆包 | `*.pretty.js` 与出厂 bundle 是同一个程序；模块边界从真实结构中无损切出 |
| **2 名字大多是恢复出来的，不是编造的** | 按模块分组读取 `__export` 导出名；逐模块判定归属；推断名登记种类、拼写和 shape 基线 | 导出名是上游原名；无法判定归属的模块让构建失败；推断名标在错误的代码上时构建失败，或给出必须人工复读的 warn |
| **3 改名安全、运行等价，且被独立证明** | 按作用域解析的顶层改名与局部改名；按绑定比较标识符的 AST 全等证明；提交产物与生成产物比对，并绑定出厂字节 | 还原产物与美化 bundle 是同一个程序；仓库里提交的正是被证明的那份产物，对应一个确定的发布版本 |
| **4 跟随上游升级：推断名按结构签名迁移，不沿用旧的短名表** | 结构签名跨版本配对声明；推断名沿配对迁移；后续步骤按固定顺序执行 | 短名整体重排之后，推断名仍标在同一段代码上；无法迁移的名字被报出，不靠猜 |
| **5 文档引用按符号名核对，不按行号** | 符号索引；两种不带行号的引用写法及其验证工具；遗留行号只减不增 | 符号消失或短名对不上会让构建失败；行号不再承载证据 |
| **6 索引与历史让分析不必从 bundle 重读** | 交叉引用索引与符号卡片；插桩的还原 daemon 与运行场景；全部发行版的逐版本配对与 CHANGELOG 对读 | 反向问题从一份 JSON 回答；第 14 节的待实测项有可重复的实验；每个符号有首见版本与上游自己的说明 |
| **7 Rust 内核：提取证据，不还原源码** | 从未剥离的符号表和机器码提取函数、调用与字符串；与 objdump 逐项对照；同一组步骤在两个版本上运行后比较 | 文档里的内核引用在二进制里成立；场景覆盖到的行为是实测的；没有触发的分支不在证明范围内 |

---

## 1 排版与拆包不改变语义

**`*.pretty.js` 与拆出的模块切片都是出厂程序的等价重写，这两点各有一道证明，不是假设。**

美化由 `rebuild.sh` 完成：它用 `tools/package.json` 锁定精确版本的 js-beautify，把出厂的 `daemon.js`、`cli.js` 展开成 `*.pretty.js`，输出目录按版本命名（`.build/beautified/<版本>/`）。美化只改空白，这一点由 `ast_equiv.mjs` 证明：不带改名表运行时，它比较出厂压缩文件与 `*.pretty.js` 的 AST，要求两者除位置和格式外完全相同（报告里的 `beautifyEquivalent`）。后面所有证明都从 `*.pretty.js` 出发，缺了这一步，证明链就到不了真正出厂的文件。格式化器锁定版本还有一个原因：`*.pretty.js` 的行号是格式化器排版的结果，符号索引、可读树的文件头和文档里剩余的遗留行号都建立在这套排版上，换一个格式化器版本会让它们一起偏移，而 AST 全等证明看不出排版的差别。

拆包由 `split.mjs` 完成，它按结构识别 esbuild 的模块包装助手。助手的短名每次构建都会变，所以不按名字识别，而是找“顶层 `var 名 = 助手(函数)`、且同一个助手被这样调用足够多次”的形态，再按内层函数的参数个数区分 CommonJS 与 ESM 包装。每条含包装调用的顶层语句切成一个模块文件，其余顶层语句按顺序归入 shell 段，切分按字节偏移进行。`reassemble.mjs` 按清单顺序拼回，与 `*.pretty.js` 用 `cmp` 比较必须逐字节相同（`lossless`）。后续步骤并不读取这些切片（改名直接作用于 `*.pretty.js`），这一步的作用是证明模块边界可以从 bundle 的真实结构里无损切出，而不是推测出来的。切片文件名按不区分大小写的方式去重：压缩标识符常常只差大小写，在 macOS 和 Windows 默认的文件系统上，不去重会让后写的文件覆盖先写的，逐字节比对随之失败。

拆包还说明了 first-party 代码在 bundle 里的位置。esbuild 对 ESM 模块做作用域提升：模块的函数声明放在 bundle 顶层，`__esm` 初始化器里只有模块的初始化语句（给模块常量赋值、调用它依赖的模块的初始化器）；入口的模块图平铺在最后一个包装之后。所以 duoduo 的自研函数大多是顶层声明，导出表里的短名指向的也是顶层绑定，改名因此只需处理顶层绑定。

---

## 2 名字大多是恢复出来的，不是编造的

**还原后看到的 `buildSystemPromptForChannelConfig`、`createSessionManager`、`runCadenceTick` 这类名字，大部分是从产物里逐字读出的上游原名；其余由本仓库推断的名字，每一个都有能失败的检查。**

### 导出名从 `__export` 块里读出

**大部分 first-party 符号的名字来自 esbuild 为模块生成的导出表。** esbuild 只给运行时需要导出对象的模块生成 `__export` 调用，典型情况是源码对该模块做了动态 `import()`，打包后变成“先调用该模块的 `__esm` 初始化器，再取它的导出对象”。调用的第二个参数是 `{ 原名: () => 短名 }` 形式的对象，逐字保存了源码里的导出名；例如 daemon 里 Claude 运行时适配器模块的导出块，列出了 `buildSystemPromptForChannelConfig`、`createAgentSdkAdapter`、`resolveMetaPromptText` 等名字，每个名字对应一个短名（当前短名见 `maps/RENAME_TABLE.md`）。另一个来源是 bundle 末尾的顶层 `export { 短名 as 原名 }` 语句，它记录入口模块自身的导出面，daemon 的 `createDaemon`、`main` 只能从这里拿到。

`export_blocks.mjs` 按调用形状识别导出助手（不按名字），并按调用点分组输出到 `maps/blocks_<bundle>.json`。分组是必要的：一个块就是一个源模块，而“某个名字属不属于 duoduo”只有在模块粒度上才能判定；压平成一张表还会丢信息，因为 zod 从多个模块导出 `bigint`、`date`、`string` 这类同名符号，压平后后写的覆盖先写的，名字会被算到错误的模块上。

### 归属按模块判定，无法判定的模块让构建失败

**一个名字是不是 duoduo 的，由它所在的模块决定，而每个模块的归属是一次记录在案的人工判断。** `maps/modules_<bundle>.json` 为每个带导出块的模块记一条记录，标注 firstParty 或 vendor，并列出该模块自己的若干导出名作 marker（一个到很多个不等）。`build_rename.mjs` 的模块归属检查判定一个块是否匹配某条记录：块里出现该记录的 min(2, marker 数) 个 marker 即算匹配。一个块匹配多条记录时，取 marker 命中比例最高的一条，比例相同时取导出名数量最接近记录值的一条。

一个块若匹配不到任何记录，或者以相同的最高比例同时匹配一条 first-party 记录和一条 vendor 记录，构建就停止，并列出这个块的全部名字。于是上游每新增一个模块，需要的是一次判断，而不是逐个审查陌生名字。记录没有匹配任何块、同时匹配多个块、或块的导出名数量相对记录偏离过多时，工具打印提示，要求复核。

按名字猜归属在两个方向上都会出错：关键词规则会漏掉只导出常量名、不含任何关键词的模块；而像 `pi` 这样的短词作子串会命中 `pipeline` 和 `api`。模块边界是打包器为运行时需要而留下的结构，不依赖名字长什么样。只有 first-party 块里的名字进入改名表，vendor 块保持短名不动。

### 推断名：每个都是可被推翻的主张

**没有导出名的内部代码由本仓库命名，这些名字标为 inferred，并由三类检查确认它们标在正确的代码上。** 需要这些检查，是因为推断名标错不会让任何等价证明失败：改名是作用域安全的，标错名字不改变语义，AST 全等照样成立，可读树的检查也只证明各产物彼此一致。能发现标错的，只有专门核对“这个名字下面是不是那段代码”的检查。推断名记录在 `maps/inferred_daemon.json`（短名 → 名字；cli 的在 `maps/inferred_cli.json`，有自己的 shape 基线，按同样的规则检查），`maps/RENAME_TABLE.md` 和可读树文件头的 `// name:` 行都注明哪些名字是推断的，读者因此能区分上游的名字和本仓库的判断。

**第一类检查是种类与拼写。** 推断名只能落在三种代码上，每种有固定拼写：函数（函数或类声明，或初始化为函数、箭头函数、类的变量）用 camelCase，且不能写成 `init…Module`；esbuild 模块初始化器（`var a, b, X = __esm(() => { a = 5; … })`）用 `init<Name>Module`，模块的常量只在初始化器里赋值，所以文档引用某个默认常量时只能绑定到它；只由字面量组成的顶层常量用 UPPER_SNAKE。`__esm` 助手按它的行为识别，不按短名，因为同一个短名在 daemon 和 cli 里可以是不同的助手。其他代码一律不能命名，包括别的调用结果、非字面量表达式，以及未初始化的 `var`（它的值在模块初始化器里赋，应通过初始化器引用）。拼写规则不需要任何基线，所以把函数名放到模块初始化器上会直接失败。按字面量重新定位时就可能出现这种错误：函数独有的字符串字面量可能在新版本里被上游提升成模块常量，按它定位就会落到初始化器上，而不是函数上。

**第二类检查是 shape 基线。** `verify_inferred.mjs check` 在每次构建时运行（报告里的 `inferredNames`），把每个名字所在的代码与 `maps/inferred_daemon.shape.json` 比较。基线是在上一次人工复核过映射的版本上用 `record` 记录的：函数记种类、参数个数、字符串字面量集合和成员属性名集合；模块初始化器另记它赋值的每个字面量常量的哈希；常量记规范化后字面量的哈希（数字按数值规范化，`1e3` 和 1000 是同一个值），以及读取它的顶层声明里的字符串字面量与成员属性名：两个同值常量只能靠谁在读它们区分。

比较的结果分为失败和 warn 两级。以下情况判失败：种类或拼写不符；常量的字面量变了；模块初始化器与记录不共享任何字符串字面量或非默认常量；另一个模块初始化器比名字当前所在的那个更吻合记录；另一个同值常量的读取方比名字所在的那个更吻合记录。以下情况判 warn（退出码 3）：函数参数个数变化、函数体与记录不再共享任何字符串字面量、初始化器的常量有变化、两个初始化器无法区分，或两个同值常量的读取方也无法区分。warn 的意思是没有证据表明名字标错，但必须有人复读；它记为 `inferredNames=warn`，promote 拒绝写入带 warn 的结果。复读之后重新 `record`，复核因此留有记录，下一次运行即为 pass。

**第三类检查是互换检测。** 同一次 `check` 还把每段代码与全部推断名的基线打分（字面量、成员属性名、参数个数、种类，以及初始化器的常量）。如果别的名字的基线明显更吻合，说明两个名字被互换了，或者被挪到了同类的兄弟声明上，判失败。前两类检查看不出这种错误：两个种类相同、参数个数相同、字面量很少的函数在它们眼里是一样的，而成员属性名跨版本不变，能提供短名和参数个数提供不了的区分。

新名字通过 `name_symbol.mjs` 登记。它在写入前完成上面所有规则以及以下检查；一批名字中任何一条不通过，它就什么都不写：

- bundle 正是 `maps/` 描述的那个版本（`bundle_guard.mjs`）；
- 目标是可命名的三种代码之一。模块初始化器不能与另一个初始化器同形；常量与另一个常量同值时，两者的读取方必须能区分开；常量也不能在任何地方被重新赋值或经由属性写入（经由函数调用的写入，例如 `Object.assign`，它看不到）；
- 目标还没有名字；
- 目标是 first-party；
- 名字按种类拼写、足够长（引用检查据此把它识别为真名），不作为变量名或全局名出现在 bundle 里，也不与任何 bundle 已有的真名重复；
- 子系统是已有目录之一（cli 没有可读树和子系统映射，`--bundle cli` 登记时子系统写 `-`）。

通过后它把名字追加进 `inferred_daemon.json`（cli 为 `inferred_cli.json`），归入 `subsys_daemon.json`，只为新名字补一条 shape 基线（重新记录整个基线会把其他名字的漂移一并认可），并打印引用写法 `真名 (短名)`。

**第四类证据是上游公开的同作者源码包。** `@openduo/duoduo` 只发布压缩 bundle，但同作者、同版本号的 `@openduo/protocol` 包直接发布 TypeScript 源码（`main` 指向 `src/index.ts`），内容是 daemon 与渠道适配器之间的 RPC 参数类型、参数校验函数、错误描述函数和常量。daemon 把这些函数和常量内联进 bundle，多数不保留名字。`match_published_source.mjs` 把该包每个顶层声明与 bundle 的顶层声明配对。配对不能用结构签名，因为 esbuild 的 `--minify-syntax` 会改写控制流（`if (…) return false; return true` 变成 `return !(…)`）。所以它只比较压缩器改不了的内容：字符串与数字字面量、非计算的属性名与对象键、全局名，加上函数的参数个数，按加权 Jaccard 打分。常量则按 `canonicalLiteral` 的规范形式，在赋值它们的模块初始化器里查找（esbuild 把模块的 `const X = <字面量>` 提升为 `var X` 加初始化器里的赋值，所以常量的名字落在初始化器上）。

两条附加规则解决特征不够的情况。第一条：同一个源文件的声明在 bundle 里保持源码顺序，并夹在两个模块边界（`__esm` 初始化器或 `__commonJS` 包装）之间，所以工具按顺序填补唯一配对之间的空隙，前提是空隙里的函数数量与源码一致、参数个数相同。这条规则解决了函数体完全相同的孪生体（`isJobGetParams` 与 `isJobArchiveParams`）和只含一次 `isRecord` 调用的薄函数。第二条：候选落在该文件的 bundle 区间之外时被排除（6000 行外的另一份 `isRecord` 是别的模块的副本）。

`name_symbol.mjs --published <报告>` 把这类配对当作归属证据：登记的名字必须与报告里配对的上游名字相同，vendor 证据仍然优先拒绝；登记后写入 `maps/published_daemon.json`（真名 → 包、文件、行、配对方式），`RENAME_TABLE.md` 与可读树文件头据此标注 *published source*，读者因此能区分上游的拼写与本仓库的推断。在 v0.8.4 上，该包 73 个顶层声明里 34 个唯一配对、7 个按顺序配对、15 个常量落在 4 个初始化器里，另有两个已登记的推断名（`isRuntimeKind`、`isDaemonRuntimeInfo`）被改成上游的拼写（`isAgentRuntime`、`isSystemRuntimeInfo`）；其余的要么没有被 daemon 内联（渠道绑定相关的校验函数），要么被 esbuild 内联到调用点。

**第五类证据是旧版本的导出块。** esbuild 只在模块的导出对象在运行时被用到时才生成 `__export` 块，模块不再被动态引用时，块就消失，名字随之丢失。例如 v0.2.0–v0.3.7 导出了会话注册表模块，v0.4.0 起这个模块被内联，它的函数在当前版本里没有名字。旧导出块里的名字同样是上游的拼写，要证明的只是当前声明与旧版本的那个声明是同一段代码。`tools/history.sh` 已经把每两个相邻版本按声明配对（函数体相同、在已配对邻居之间的位置、特征相似度）。`match_historical_exports.mjs` 对当前版本的每个顶层声明都沿这条配对链往回走，再列出每个版本导出块里的名字，对当前 maps 和当前导出块都没有的名字，查找哪个当前声明的链经过该名字在最后一个导出它的版本里的短名。从那个版本到当前版本之间，只要有一步是靠顺序区分的孪生体（两个函数体相同、只按出现顺序配对），这个名字就被拒绝；两个旧名字落在同一个当前声明上时，两个都被拒绝。`name_symbol.mjs --historical <报告>` 登记通过的名字，写入 `maps/historical_daemon.json`（真名 → 导出它的版本区间、最后一个版本里的短名、此后函数体变化过的版本），`RENAME_TABLE.md` 与可读树文件头据此标注 *historical export*。这种登记可以把已有的推断名换成上游的拼写，但不能替换上游名字，并且保留旧名字登记时的 first-party 证据：旧名字是人工断言的，新名字仍是人工断言的。在 v0.8.4 上，旧版本共导出 31 个当前版本没有的非 vendor 名字，其中 5 个唯一追到当前声明，都是会话注册表的 `status.json` 读写函数（statusPath、readStatus、writeStatus、updateStatus、buildInitialStatus），它们替换了本仓库的推断名；其余 26 个所在的代码已被删除或改写到配对追不到的程度。v0.9.1 删除了 `status.json` 与这五个函数，这五个名字随之从映射里去掉；同一版本里 drain 记录模块的导出块消失，它的函数名改由这条途径从旧版本的导出块找回。

first-party 的判定依据一条不对称关系：vendored 库不会按名字引用应用自身的代码。所以被 vendor 导出块导出、或直接间接被 vendor 代码引用的代码判为 vendor，这类证据在任何情况下都不能被覆盖；反过来，直接间接引用上游命名的 first-party 符号的代码判为 first-party，只经由已有推断名得到的证据会单独标出。判定以 esbuild 模块为单位，两个 `__esm` 初始化器之间的语句属于同一个模块、共享一个结论；同时带两种证据的模块被拒绝。代码在 bundle 里的位置只作参考、不作依据，因为它在两个方向上都会误判：vendored 库可以没有自己的导出块而位于 first-party 导出块之后，自研辅助函数也可以紧跟在 vendor 导出块之后。没有任何引用证据的条目，只有在人读过代码之后显式标注 allow-unproven 才能登记；这类断言记录在 `maps/inferred_daemon.asserted.json`（第一次断言时创建），并且不作为其他代码的证据，只经由人工断言的名字才连到 first-party 代码的条目，同样需要自己的 allow-unproven。

### 只处理 daemon 与 cli

**名字的来源决定了哪些 bundle 值得还原：只有 daemon 和 cli 带有 first-party 导出表。** v0.9.0 及以前的包里，其余 bundle 的自研代码都在入口的顶层作用域里，没有经过 `__export`：stdio 没有任何 `__export` 块，只有入口自身的 `export {}` 语句带名字，内部函数全部无名；pi-worker 与 channel-acp 的导出块全部属于内联的 zod；feishu-gateway 几乎没有导出名。对这些 bundle 做一次几乎为空的改名、再证明它与原文件 AST 全等，不构成任何证据。要给它们命名，只能走推断名的路线（`locate_by_anchor.mjs` → `maps/inferred_<bundle>.json`）。`rebuild.sh` 与 `bump.sh` 因此只处理 daemon 和 cli。v0.10.0 的包里只剩 cli 是可还原的 bundle：`daemon.js` 是约 5 KB 的启动程序，`pi-extension.js` 很小、可以直接阅读。所以 daemon 的还原冻结在 v0.9.1，`bump.sh` 默认只处理 cli；`releases.mjs` 记录这条规则，把别的 `daemon.js` 交给流水线会被拒绝。

---

## 3 改名安全、运行等价，且被独立证明

**把短名改成真名之后，还原产物与美化 bundle 仍是同一个程序。这由改名工具自身的拒绝规则和一道独立的 AST 全等证明共同保证，并且证明的对象就是仓库里提交的那份文件，对应一个确定的发布版本。**

### 顶层改名只作用于顶层绑定，任何歧义都让运行失败

`rename.mjs` 对文件中每个标识符做 Babel 作用域解析，只改写解析到改名表所列顶层绑定的那些出现位置，包括 `binding.referencePaths` 覆盖不到的写入位置：同一变量的第二个 `var` 声明、解构赋值的目标、for-in/of 的头部。改写方式是把新名字拼接回原文对应的字节区间，不增删换行，所以 `recon/daemon.recon.js` 与 `*.pretty.js` 的行号完全一致，可读树的文件头因此可以直接引用美化 bundle 的行号。有三种写法需要展开以保留对外的名字：对象 shorthand `{ X }` 写成 `{ X: 新名 }`，`export { X }` 写成 `export { 新名 as X }`，`import { X }` 写成 `import { X as 新名 }`。

任何可能改变标识符解析结果的改名都被拒绝，并让运行失败：新名字已经是顶层绑定或更早条目的目标；新名字是程序用到的全局名；在某个引用位置，新名字会被内层的同名绑定捕获；新名字不是合法标识符。改名表里任何一条没有被应用（绑定不存在或被拒绝），运行同样失败，因为产物会缺少改名表承诺的名字。

### AST 全等证明按绑定比较标识符

`ast_equiv.mjs` 并行遍历 `*.pretty.js` 与 `*.recon.js` 两棵 AST，要求每个节点的类型和每个原始字段相同，位置、注释等元数据除外。标识符不按拼写比较，而按它在各自文件中解析到的东西分成三类：不是变量的名字（属性键、成员属性、标签、import/export 的对外名字），拼写必须相同；没有任何绑定的全局名，必须仍是同名的全局名；解析到某个声明的变量，两边的声明必须在整个文件范围内一一对应（没有哪个引用换了声明，也没有两个声明被合并），并且拼写只允许在改名表所列的顶层绑定和局部名字列表所列的局部绑定上改变（见下一小节）。唯一允许的结构差异是 shorthand 的展开与收起。分类使用 Babel 自身的引用与绑定判定，不复用 `rename.mjs` 的规则，所以两个工具不会共享同一个错误。这是覆盖全部代码的静态证明，比“能启动”更强，因为启动只经过一部分代码路径。`rebuild.sh` 另外把还原产物作为 ES module 交给 `node --check` 做语法检查。

### 局部变量名由同一道证明覆盖

esbuild 把每个函数里的参数和局部变量都改成一两个字母，`rename.mjs` 只改顶层绑定，所以只做到上一步时，first-party 声明内部几乎所有名字仍是压缩名。`name_locals.mjs` 在 `rename.mjs` 之后再做一次同样的原位拼接改名，只作用于已改名的顶层声明内部的局部绑定，从不碰 vendor 代码和未命名的顶层代码。局部名字有两个来源。第一个来源是规则，每次构建按代码重新计算，不存储：解构 `{ sessionKey: e }` 取属性名，`const e = x.status` 取成员名，`new AbortController()` 取类名，`catch (e)` 记为 `err`，`const e = readStatus(...)` 去掉 first-party 被调函数名的动词前缀，几个常见内置调用查固定表（`JSON.parse` 记为 `parsed`，`Date.now` 记为 `now`）；snake_case 的属性名改写成 camelCase。第二个来源是 `maps/locals_daemon.json`，存放规则推不出的名字。这些名字由阅读代码得出：`name_locals.mjs tasks` 把每个声明中待命名的局部变量写成 `$<序号>`，交给 LLM 逐个声明命名，`name_locals.mjs record` 校验后登记，条目标为 `llm`。两种来源同时给出名字时，以 map 为准。

局部绑定没有稳定的名字可以作为键：esbuild 在每个作用域里按使用频率分配 `e`、`t`、`n`，同一个声明里同一个拼写会出现几十次。`local_bindings.mjs` 因此用两样东西标识一个局部绑定。证明使用的是“所在顶层声明的真名 + 它在该声明全部局部绑定中按出现位置排的序号”，两份文件结构相同，序号也相同。map 存储使用的是 ctx：绑定标识符前后各 60 个字符的哈希，计算前把所有局部变量写成 `_`、所有顶层绑定（有没有真名都一样）写成 `#`，并删去全部空白；全局名、属性名和字面量原样保留。ctx 不受 esbuild 重新压缩、相邻声明新登记名字和格式化器空格差异的影响，只在绑定附近的代码改动时才变。上一种方案（ctx1：空白压成一个空格，有真名的顶层绑定写真名）在 v0.8.4→v0.8.5 上因这两点失配过；按它写的条目仍能解析，`name_locals.mjs rekey` 把它们改写成当前方案。

局部改名沿用顶层改名的拒绝规则，并扩展到嵌套作用域。下面三种情况下名字不被采用：新名字已经绑定在该绑定的作用域里；在某个引用位置与绑定之间的作用域里绑定了同名变量；该作用域内有标识符按这个名字读取外层绑定或全局名。名字冲突时依次尝试加数字后缀（`status2`），冲突与后缀都记在 `locals_daemon.applied.json` 里。`ast_equiv.mjs --locals <applied.json>` 在美化 bundle 上独立计算同样的序号，要求每个列出的局部绑定拼写恰好是列表给的名字，其余局部绑定拼写不变，并让声明一一对应的检查覆盖局部绑定，所以捕获或被捕获的局部改名会像顶层改名一样失败。唯一新增的结构差异是 `{ key: x }` 在 `x` 改名为 `key` 之后收成 `{ key }`：shorthand 只在键与值同名时允许从 false 变为 true。

**局部变量名只帮助阅读，不是证据。** AST 全等证明保证局部改名不改变程序行为，但不检查名字是否贴切：参数 `t` 叫 `sessionKey` 还是叫 `timeoutMs`，都能通过证明。规则名字直接取自绑定处的代码（属性名、类名、被调函数名），偏差小。LLM 名字是对函数体的解读，可能出错，并且没有任何检查能发现这种错误。可读树每个文件头的 `// locals:` 行写明这个声明里有多少局部名字来自规则、多少来自 LLM，`maps/locals_daemon.json` 的每个条目都带 `src`。分析文档下结论时，依据的是属性名、字符串字面量、真名和调用关系，不依据局部变量名。代码片段引用本来就按美化 bundle 的原文核对（第 5 节），片段里写局部变量名会被 `check_bare_anchors.mjs` 判为不成立，所以局部名字进不了带证据的引用。

证明有两处不覆盖，都由构造决定：读取函数自身名字的行为（`Function.prototype.name`、类的 `constructor.name`、调用栈文本）在还原版里显示真名；vendored gray-matter 里有一处 direct `eval()`，被执行的代码按名字访问模块作用域（`rename.mjs` 会报告 direct `eval()` 的个数）。

### 证明落在仓库里提交的文件上，并绑定到出厂字节

**上面的证明针对 `$OUT` 里新生成的产物；`promote.mjs` 把它们与仓库里提交的副本逐一比较，报告记录了这次运行读取的出厂字节，因此证明对应的是仓库文件和一个确定的发布版本。**

`rebuild.sh` 默认只写 `$OUT`（默认 `reconstruction/.build/`）。检查模式下，`promote.mjs check` 比较新产物与提交副本：`recon/daemon.recon.js`、`maps/` 下的生成文件和整个 `first-party/` 树，按字节或按 JSON 比较（机器相关的路径字段除外）。提交的报告声称与本次同一版本却有差异，说明提交物已过期或被手改，构建失败（`committedInSync=fail`）；版本不同则记为等待重定向。报告记录每个 bundle 的出厂文件与美化文件的 sha256；版本号按 bundle 分别从 `PKG_DAEMON` 与 `PKG_CLI` 所在包的 `package.json` 读取，手写的版本与之矛盾时拒绝运行。`anchorTargetMatches` 按 bundle 核对 `docs/.pretty-anchor-target`（每个 bundle 一行，写明文档对准的版本）与报告的 `packages` 一致。CI（`.github/workflows/verify.yml`）在每个 PR 和每次推送 `main` 时按报告为两个 bundle 各安装它记录的那个版本，完整运行 `rebuild.sh`，Node 主版本由仓库根目录的 `.nvmrc` 固定。

`PROMOTE=1` 是生成产物进入仓库的唯一途径。它在写任何东西（包括 `$OUT`）之前拒绝以下情况：

- 某个 bundle 没有给出 `PKG`（`PKG_DAEMON`、`PKG_CLI`，或两者共用的 `PKG`），或它不在一个已安装的 `@openduo/duoduo` 包里，读不到版本号；
- 版本号不是正式发布版本，或 `PKG` 下缺少要处理的 bundle；
- 设置了 `BEAUTIFIED`：提交的行号来自格式化器的排版，而美化等价证明不检查排版，所以提交的产物必须由锁定版本的 js-beautify 在本次运行中生成；
- 设置了 `MAPS`（指向 `maps/` 的副本）：写入的产物由这份副本里的人工 maps 生成，而副本本身不会进入仓库；
- `docs/.pretty-anchor-target` 里某个 bundle 的版本不是本次的版本，即文档还没有重定向到这个版本。

通过之后，可读树、引用、行号锚点和检查器变异测试都对 `$OUT` 里的候选产物运行，全部通过才进入写入步骤。`promote.mjs write` 还要求报告里每一项证明结论都恰好是 `pass`（`skipped`、`warn`、从未运行都按失败处理），并且带有正式版本号和每个 bundle 的出厂 sha256。检查模式对已提交的报告套用同一规则，所以一份按这条规则不能被 promote 的已提交报告，即使产物全部一致，也会在比较中失败。

可读树 `first-party/` 另有一道检查，因为上面的证明都只看 `recon/daemon.recon.js`，而这棵树是人实际阅读的部分，树里出错既不影响运行，也不会让任何等价证明失败。`verify_first_party.mjs` 核对：每个文件的函数体恰好是该符号在 `daemon.recon.js` 中完整的顶层声明；文件头的短名、真名与改名表一致，文件以真名命名；文件头引用的行就是该符号的声明行；`// name:` 行只对 `maps/inferred_daemon.json` 里的名字标 INFERRED；`index.json` 与磁盘内容一致；文件集合恰好等于改名表的符号集合，每个文件位于 `maps/subsys_daemon.json` 为它指定的子系统目录。生成阶段的 `extract_functions.mjs` 和 `gen_rename_table.mjs` 已经拒绝任何没有子系统的改名符号。

### 实机运行是补充证据，运行场景把它变成可重复的实验

还原的 daemon 可以在隔离的 HOME 和备用端口上作为真实 daemon 启动（方法见 `CLAUDE.md` 的 “Running / verifying the actual runtime”），与出厂 `daemon.js` 做 A/B 对照：启动日志、生成的文件树、只读 TCP 接口、unix socket 上的 RPC、cadence、进程被终止后的恢复行为。它补充静态证明而不能替代它，因为一次运行只经过被触发的代码路径。只涉及少数几个函数的主张（例如某个输入会被拒绝）不需要启动 daemon：`extract_decl.mjs --pkg <dist/release> <真名…>` 写出 `daemon.harness.mjs`，即导出这些函数的还原 bundle，外加运行它们所读模块初始化器的 `prepare()`，导入后直接调用这些函数。这个文件与插桩文件一样是运行产物，不在等价证明之内。

静态阅读得出的机制主张，有一部分只能在运行中的实例上核实（`AGENT_INTERNALS_ANALYSIS.md` 第 14 节）。`reconstruction/scenarios/` 把这类核实写成脚本。`instrument.mjs` 先给 `recon/daemon.recon.js` 做插桩：每个自研顶层函数的函数体，连同它内部的闭包（命名为 `外层>名字`，例如 `createDaemon>R` 是 RPC 分发器），都包进一层记录进入、退出和异常的代码。包装代码用 Node 的 `AsyncLocalStorage` 跨 await 记下调用者，一次运行写出一份调用 trace。插桩按文本拼接，只在函数体首尾插入固定文本，不重排版，所以插桩文件与还原文件只差这些包装；它是运行产物，不提交，也不在 AST 等价证明之内。

每个场景脚本在隔离 HOME 和自己的 TCP 端口上启动插桩 daemon，用 socket 与只读 TCP 驱动它，在步骤之间往 trace 里写标记，最后由 `trace_report.mjs` 还原成按步骤分段的调用树：每步首次进入的函数顺序、嵌套、耗时与失败。默认的认证来源是一个不能工作的 API key，所以场景不会在无意中调用模型。需要模型的场景在脚本首行标 `# needs-model`，`scenarios/run.sh` 不带参数运行时跳过它们，只有设置 `MODEL=1` 才运行。每个场景的结论记在 `scenarios/findings/<场景>.md`：测的是文档哪句话、步骤、trace 与文件里的证据、逐条判定，以及建议写进文档的句子。

2026-10-08 在 v0.8.4 上运行了 11 个场景。其中 9 个不调用模型，覆盖启动序列、全部 36 个 RPC 方法、void 会话、心跳的四步维护与指纹门、去重表、遗忘 GC、经 socket 创建 job、重启原因文件和 `spine.cat` 的脱敏；第 14 节里 6 个开放项由此解决或缩小。另外 2 个场景共调用 5 次模型 turn：一个证实重启提示在唤醒触发的那一轮注入，另一个证实 PreToolUse hook 返回 `continue: false` 之后 Skip 的工具体仍然执行。这些场景还发现了几处文档没有写到的行为，其中最重要的一条是只读 TCP 端口上的 `spine.tail` 返回未脱敏的事件。一次运行只是那个版本、那条路径的证据，所以文档里据此改为 confirmed 的句子都写明是在还原 daemon 上实测。

---

## 4 跟随上游升级：推断名按结构签名迁移，不沿用旧的短名表

**本节的流程现在只用于 cli，因为 daemon 不再有新的 JavaScript 版本；内核的升级见第 7 节。文中的数字来自 daemon 还在升级时的记录，可用 `replay_bump.sh` 重现。**

**推断名表以短名为键，而 esbuild 每次构建都重新分配短名；`bump.sh` 按函数体的结构把每个推断名从旧版本迁移到新版本中的同一段代码上，迁移不了的显式报出，从不沿用旧表。**

在相邻两个版本之间，即使函数体完全没变，多数顶层声明的短名也会改变，而旧短名往往仍然存在于新版本里，属于另一段代码。把旧表直接用在新版本上不会报错，它只会把名字标到别的函数上；改名是作用域安全的，标错名字不改变语义，AST 全等和可读树检查全部照常通过。因此 `bump.sh` 的第一步先用 `bundle_guard.mjs` 确认给它的旧版本正是 `maps/` 描述的版本（每个已索引符号的短名都在记录的行上），因为旧侧的全部标注都通过提交的 maps 读取。两侧可以直接给出厂的 `dist/release` 目录（`PKG_OLD`、`PKG_NEW`），由 `bump.sh` 用锁定的 js-beautify 美化；同时给了美化目录和 `PKG_NEW` 时，它先证明两者 AST 全等。

**局部变量名不需要迁移步骤。** 规则名字每次构建在新版本代码上重新计算。`maps/locals_daemon.json` 以真名和 ctx 为键，不以短名为键，所以声明在新版本里没有改动、或改动不在绑定附近时，条目自动找到同一个绑定。绑定附近的代码改动后，ctx 对不上，条目就找不到绑定；`rebuild.sh` 把这种情况记为 `localNames=warn`，`PROMOTE=1` 拒绝。处理办法有两种：用 `name_locals.mjs tasks` 和 `record` 为改动过的声明重新命名，或用 `name_locals.mjs prune` 删掉这些条目。`tasks` 在每个任务文件开头写明命名规则和答案格式，并在每个声明下用 `previously:` 列出它失配条目原来的名字，命名时沿用代码已有的用词。每次升级的工作量因此只与改动过的声明数量相关。局部名字标错不影响语义，只影响可读性，因为改名是作用域安全的，并且被 AST 全等证明覆盖。

**判断新旧两个声明是不是同一段代码，依据是 `structural_signature.mjs` 计算的结构签名。** 它只把压缩器每次都会重新选择的名字换成按首次出现顺序编号的位置槽：声明内部绑定的标识符（参数、局部变量、内层函数名）、对其他顶层符号的引用、私有类成员名和标签。压缩器改不了的内容原样保留：字面量的值，非计算的属性名、对象键和类成员名（API 的形状），以及全局名（`setTimeout`、`process` 这类在程序里没有绑定的名字）。位置和格式不计入。两个声明的签名相同，就是同一段代码被重新压缩的结果。`fingerprint_match.mjs` 用签名配对两个版本的顶层声明，`remap_inferred.mjs` 沿唯一的配对迁移推断名；一个旧声明对应多个同签名的新声明时报 AMBIGUOUS，由人挑选；函数体改了、找不到配对的报 RE-ANCHOR。同一个签名也写进符号索引的 `signature` 字段，所以比较两个版本的签名就能回答“这个机制到底改了没有”。

**推断名另有一个不随版本失效的键：持久 ID。** 短名表 `maps/inferred_<bundle>.json` 的键是 esbuild 每次构建重新分配的短名，所以它只对一个版本成立。`maps/ids_<bundle>.json` 以真名为键，给每个推断名记一个由声明内容算出的 ID：声明种类（函数、模块初始化器、字面量常量）加上面所说的结构签名的前 16 位十六进制；同一 bundle 里几个声明的签名完全相同（孪生体，例如只是读了不同常量的两个同形谓词）时，才追加区分符，而且能省则省：先取它引用的已命名顶层符号的集合，仍分不开时再取按 bundle 顺序的序号和组大小。这与 Quilt 的 Hashed Mojmap 给 Minecraft 成员按自身描述的哈希取名、只在不唯一时加区分符的做法相同，区别是上游没有发布真名，这里只能哈希结构。于是短名表成了派生物：`symbol_ids.mjs resolve` 在任一版本的 bundle 上解析全部 ID，写出该版本的短名表；`rebuild.sh` 每次运行都检查提交的短名表与解析结果逐条相同，不同即失败。升级时先按 ID 承接：函数体没变的声明 ID 不变，直接落到新版本的同一段代码上；只有 ID 解析不了的名字（函数体改了、孪生体的组变了、代码被删了）才进入上面的结构承接和 `RE-ANCHOR` 流程，复核后由 `assign --rekey` 给它们换上新 ID，再由 `resolve` 重新生成短名表。ID 随内容变化而变化，所以这把跨版本对齐缩小到改动集，不消除它。在 v0.8.3 到 v0.8.7 的四对相邻版本上回放：按旧版本的推断表分配 ID，在新版本上解析，解析到的名字没有一个落到与人工复核不同的声明上，解析不了的名字恰好就是人工曾经重定位或删除的那些（VERIFICATION.md 第 5.5 节）。

**报出而不猜，是因为标错的名字比缺失的名字危害更大**：缺失的名字会让引用检查失败，标错的名字不会。`impact.md` 为每个 RE-ANCHOR 名字列出 `anchor_candidates.mjs` 排序的候选。函数体变了时，声明在调用图里的位置和它的字符串通常没变，所以 `anchor_candidates.mjs` 按调用方、被调用方（都经指纹匹配映射到新版本）和字符串字面量的重合度打分，首选领先不足 1 分的标为 CLOSE。

`bump.sh` 还用第 6 节的分层配对（`pair_releases.mjs`）配对两个版本的全部声明，`remap_inferred.mjs --pairing` 据此为每个 RE-ANCHOR 和 AMBIGUOUS 名字给出一个建议的新短名，注明配对方式、层号与分数，写入 `inferred_<bundle>.proposed.json`。在 v0.8.3→v0.8.4 的真实升级数据上回放，45 个建议中 43 个与人工确认的结果一致；唯一不一致的一个，是三个函数体相同的声明按位置选错了。两种建议互相补充：调用图候选能区分函数体相同的声明，相似度配对能跟住重写过的函数。

函数体有孪生的推断名（一个签名对应多个声明，报 AMBIGUOUS）另有一条承接途径。`align_releases.mjs` 把两个版本的全部顶层语句按顺序对齐：标识符一律写成 `_`，成员名、字符串、数字与标点保留，用 patience diff 对齐。`remap_inferred.mjs --align` 只在对齐结果是指纹候选之一、并且落在含有两侧唯一语句的连续对齐段里时，才按对齐承接这个名字；指纹的唯一匹配与对齐结果矛盾时报 `CONFLICT`，不承接。在 v0.8.4→v0.8.5 上，这一步承接的 31 个孪生名字与人工确认的结果完全相同。

`bump.sh` 最后对每个 RE-ANCHOR 候选运行 `confirm_reanchor.mjs`，结果写进 `reanchor_<bundle>.md`。它取只在旧函数体里出现的字符串字面量作为证人，到新版本里查它们落在哪个声明：全部证人落在候选上的记为 `confirmed`；没有证人的打印两侧函数体，由人读过后决定；证人与候选矛盾、种类不一致的单独报出；旧版本的字面量常量在新版本里改由模块初始化器赋值的，报为挪进初始化器，这个名字要去掉，文档改经那个初始化器引用它的值。`--write` 只把 `confirmed` 的条目和人逐个 `--accept` 的条目写进升级的推断名表。在 v0.8.6→v0.8.7 上回放，34 个名字里 20 个由证人确认，13 个读过函数体后接受，1 个是挪进初始化器的常量，写出的推断名表与人工复核后提交的逐条相同。

候选和建议都只是建议，名字仍要人工读过函数体、确认后才写入。确认用 `locate_by_anchor.mjs`：挑一个只出现在该函数体里的字符串字面量，在新版本里找到包含它的顶层声明。工具同时打印命中的是哪一种代码，只有种类相同时才能记录，原因见第 2 节的种类检查。模块初始化器的签名包含它初始化的模块列表，所以多一个 import 就会 RE-ANCHOR，要按它赋值的字符串字面量重新定位；常量只有在字面量不变时才被迁移。

`bump.sh` 同时列出本版本改动了哪些声明。它先对新版本运行模块归属检查，生成新版本自己的改名表，并列出需要归入子系统的新名字。模块归属检查在新版本上失败时，`bump.sh` 照常产出其余结果，最后以 exit 1 结束，并运行 `module_owner_hint.mjs` 列出两类证据：哪个随版本安装的 npm 包导出了这个块的全部名字，以及块导出的声明经 Babel 作用域解析后是否引用了已知的自研绑定。证据只供判定，模块的归属仍由人写进 `maps/modules_<bundle>.json`。`pair_changes.mjs` 按顶层顺序把“改了的旧声明”与“新出现的声明”配对：esbuild 的输出顺序稳定，一个改了的声明在两个版本里夹在同样两个未变的声明之间，数量对不上时整段作为一块输出。

`diff_decls.mjs` 为每一对输出三种形式。位置归一化形式判断声明是否只是被重新压缩；它按标识符首次出现的顺序编号，函数里多一个局部变量，后面的编号全部改变，所以不用来阅读。给人读的是行级 diff。对齐时，它把局部变量一律视为 `_`，把顶层名字两侧统一写成真名（没有真名的写成新版本里同一声明的短名），只因局部变量改名而不同的行算作未变；打印出来的仍是代码原文。v0.8.2→v0.8.3 显示为变化的行因此从 4239 行降到 318 行。第三种是字符串、属性名与数字的增删。导出名集合的增减（`exports_map.mjs` 生成的 `*.exports.json` 的键）直接给出新增或消失了哪些具名函数，不需要推断。

**升级的工作量跟上游改了多少成正比，不跟文档篇幅成正比，前提是文档按名字引用代码。** `impact_report.mjs` 把改动的声明与文档里的引用按真名对上，列出每一处引用了改动代码的位置，主体分三档：代码片段落在改动行上或在新版本里找不到的要重读，段落与改动共有有辨识度的记号的要核对，其余略读；片段引用的代码在两版里都在、只有短标识符拼写不同的计为 `respelled`，归入略读，留给 `retarget_snippets.mjs` 改写。v0.8.2→v0.8.3 的文档里有 2746 处按名字的代码引用，664 处指向改动的声明，需要重读的 69 处。同一份清单还列出没有任何文档覆盖的新声明与新增字符串，以及出厂包和上游仓库的明文变化（`plaintext_delta.mjs`）在文档里被提到的位置。

第四份列表（2c 档，`callee-changed`）按旧版本 `maps/xref_<bundle>.json` 的调用图，列出这样的引用：被引用的声明没变，但它直接调用的声明变了或被删除了；模块初始化器不算被调用方。在 v0.8.3→v0.8.4 上回放，这份列表有 96 处引用，其中 33 处不在前三档里。这 33 处里有一处（`runGapLint` 的被调用方 `readGapLintDayEvents` 改了结束空档的事件）正是 v0.8.4 文档手工重写过的段落。`impact.md` 把 2c 档按所经过的改动被调用方分组，一组只需读一次那个被调用方的 diff。`change_kind.mjs` 判定每个 diff 的改动种类：被调用方的改动只是增删"成员 = 字面量"赋值时，这组条目照常列出，但在工作分组里按第 3 档计重。v0.8.5→v0.8.6 的 467 条 2c 档条目全部经过 `createAgentSdkAdapter`，它的改动只有一条字面量赋值。2c 档只看一层调用，所以只引用了离改动两层以上的调用方的论断仍然不在清单里。

第五份列表（第 4 档，`keyword`）处理没有任何文档引用的改动。对每个没有引用、但第一方代码会用到的改动声明，它取改动行与字面量增删里像代码的词（snake_case 或 camelCase、不是 JavaScript 或 Node 内置成员名、只出现在少数段落里）和像消息、键名或路径的字符串，列出含有它们的段落。"第一方会用到"指声明有真名，或者旧版本的交叉引用里有命名声明引用它（不计模块初始化器），所以第三方库的更新不会把读者引到无关的段落。v0.8.4→v0.8.5 唯一的第一方改动是 job 工作目录解析，当时没有名字，第 1 到 3 档和 2c 档都是空的；第 4 档列出讲 `cwd_rel` 的 8 个段落，也只有这 8 个。完全不含相关代码词的论断仍然看不到。

给了 `PKG_OLD` 与 `PKG_NEW` 时，`bump.sh` 还用 `bundle_literals.mjs` 比较不在流水线里的四个 bundle（stdio、pi-worker、channel-acp、feishu-gateway）的字符串与成员名增删，结果写进 `.build/bump/literals/`，摘要进入 `impact.md`，删掉的字面量附上它在文档里出现的位置。这四个 bundle 没有真名，按字面量是唯一能做的比较。v0.9.1 的包里只剩 pi-worker，另外三个在这次比较里记为只在一个版本里存在（`missing in one release`）。

`bump.sh` 只写 `$OUT`，最后按各道检查能接受的唯一顺序打印剩余步骤：

1. 用 `confirm_reanchor.mjs --write` 把证人确认的和人读过后 `--accept` 的 RE-ANCHOR 名字写进升级的推断名表；复核整张表，再经持久 ID 写进 `maps/`；然后用 `verify_inferred.mjs record` 把它记为新的 shape 基线（没有重新记录的基线会得到 warn，promote 拒绝）；
2. 带 `PKG` 的检查模式 `rebuild.sh`。此时 `committedInSync=retarget-pending`、可读树、引用和行号检查失败都是预期的；`maps/locals_daemon.json` 里有条目落在改动代码上时，`daemon.localNames` 为 `warn`，要用 `name_locals.mjs tasks` 与 `record` 重新命名这些声明的局部变量，或用 `prune` 删掉条目。这次运行产出文档重定向需要的新索引和新美化文件；
3. 用这次运行的产物重定向文档（见第 5 节）；
4. 按影响清单更新文档的实质内容：`doc_sections.mjs` 把文档按 `## ` 节拆成单独的文件，仓库里保存的 workflow `upgrade-docs` 按清单的工作分组给每组一个写作 agent、一个对照新代码反驳的核验 agent，最后拼回文档、登记新名字、重跑检查；
5. 本次升级最后一次 `name_symbol.mjs` 之后，运行 `history.sh --build <第 2 步的 OUT> --write`，用那次运行的改名表延伸发行历史，这样一次 promote 就能把 `// since:` 写进可读树；
6. `PROMOTE=1 PKG_DAEMON=… PKG_CLI=… bash rebuild.sh`，全部检查对候选产物通过才写入。

这个顺序由 PROMOTE 的前置条件决定：文档必须已经对准新版本，所有结论必须是 pass。

---

## 5 文档引用按符号名核对，不按行号

**文档对代码的每条引用都写成构建能核对的形式：指向符号时写真名加短名，给出语句级证据时写代码片段加它所在符号的真名，两者都不带行号；行号是遗留写法，数量只允许减少。**

行号只描述某一次构建产物排版后的位置。esbuild 每次重新压缩、格式化器重新排版，大部分行号每个版本都会移动，有些无法迁移，只能删除。真名来自 esbuild 的 `__export` 表或登记过的推断名，跨版本不变；符号在哪一行由符号索引给出。`symbol_index.mjs` 为每个 first-party 符号记录短名、声明行、结束行、种类和结构签名（`maps/symbols_<bundle>.json`），行号因此是从 bundle 派生的量，不需要写进正文。两种不带行号的写法由 `anchor_forms.mjs` 统一定义：

| 写法 | 用途 | 验证工具 | 构建失败的条件 |
|------|------|----------|----------------|
| `真名 (短名)` | 指向一个符号 | `verify_citations.mjs` | 真名不在符号索引里；短名不是该符号当前的短名 |
| `代码片段`（`真名`） | 证明某条语句属于某个符号 | `check_bare_anchors.mjs` | 真名不在符号索引里；片段中没有任何有区分度的 token 出现在该符号当前的范围内，或它调用的某个短名不在范围内；片段写出的数字或数值赋值子句不在范围内；没有区分度 token 的片段不能作为完整的 token 序列出现在范围内，或者短到无法检查；片段本身不按原文出现在范围内（空白不计，`…` 表示省略，只含一个带引号字符串的片段可以是更长字符串的一部分） |

第一种写法无论出现在正文、表格还是图里都会被检查，简写 `真名/短名` 与它等价，检查方式相同。不带行号的配对没有行号可以佐证“这是一条代码引用”，所以只有当真名的拼写像真名（camelCase、UPPER_SNAKE 或多段 PascalCase）并配着一个短名形状的标识符时，真名缺失才报错，普通文字不会被误报。两个 bundle 共有的真名默认按 daemon 解释，指 cli 时写 `cli:` 前缀。

第二种写法的检查由 `anchor_forms.mjs` 的 `snippetHolds` 以严格模式执行，分两种情况。片段含有区分度的 token 时（长度不少于 2 的字符串字面量，或至少 3 个字符的非关键字标识符），至少一个这样的 token 必须出现在该符号当前的范围内，标识符按整词匹配；片段调用的每个短名也必须按整词出现在范围内；片段写出的每个数字都要是范围内出现过的数字；`名字 = 数值或算术` 形式的子句必须作为完整的 token 序列出现在范围内，以免把另一个常量的值算到这个名字上。片段没有这样的 token 时（只由短标识符、数字和运算符组成，例如 `vH = 5`），它至少要有 3 个 token 并含一个数字，整段 token 序列必须连续地出现在范围内；达不到这个条件的片段无法检查，判为不成立。片段绑定的是符号而不是行，函数内部的代码移动不影响它，被调用函数的短名变了则会被发现。

带行号的旧写法在消失之前仍然被检查：`真名 (短名)`（`行号`）由 `verify_citations.mjs` 检查，行号偏了可用 `--fix` 重新生成；`短名`（`行号`）由 `check_doc_anchors.mjs` 检查：短名作为完整标识符出现在那一行，或者（`rebuild.sh` 以 `--resolve` 运行它）那一行落在以该短名声明的顶层声明之内，两者之一成立即可；`代码片段`（`行号`）由 `check_bare_anchors.mjs` 检查片段是否在那一行。除此之外任何形状的行号都无法核对，算作未绑定。`maps/bare_anchor_baseline.json` 为每份文档记录两个上限：全部行号数，以及未绑定行号数（保持为零）。任一数量超过上限都让构建失败，所以新增一个行号，即使格式正确，也会失败；删去行号后用 `check_bare_anchors.mjs --write-baseline` 在同一次提交里降低上限，这个选项拒绝抬高上限。证据找不到的引用直接删除，没有其他证据支撑的主张降为 `未证实推测`。

**遗留行号大多可以机械地转换成不带行号的写法，因为它们承载的事实已经由跨版本不变的东西持有。** `convert_line_citations.mjs` 把 `真名 (短名)`（`行号`）的行号去掉；把索引里有真名的 `短名`（`行号`）改写成 `真名 (短名)`，前提是所引的行落在该符号内，或该短名在那一行作为绑定出现，而不只是同名的属性或键；把 `代码片段`（`行号`）改写成 `代码片段`（`真名`），前提是所有被引行都落在同一个已索引符号内，并且片段通过严格检查。

每处改写要过两道检查。写入前，旧引用今天必须成立，过期的引用不会被改写成一个再也无法与旧行比较的形式；新引用必须按今后检查它的规则成立。写入后，改写过的文档副本交给三个真实的检查器运行，凡是改写前没有、改写后新出现的失败，就撤回那一行的改写并重跑；若检查器的输出格式变了，导致它看不到一份故意出错的对照文档里的错误，工具拒绝写入。

改写从不增删换行，所以文档行号前后对应，重复运行不会产生新的变化。转换不了的引用原样保留并给出原因；落在无名函数、模块初始化器或常量里的，按“命名后能转换多少处引用”排序输出。daemon 与 cli 的符号都可以用 `name_symbol.mjs` 命名（cli 加 `--bundle cli`）后再运行，继续转换。工具默认只报告，`--write` 才改文件，之后在同一次提交里降低上限。

还剩的行号在版本升级时仍然要迁移，顺序固定。`remap_doc_anchors.mjs` 为每个旧行号求新行号，依次尝试四种策略：行在 `__export` 或具名 import 里时按真名匹配；所在声明结构未变时保持它在声明内的偏移；声明签名不唯一、而所引的是声明头时，按它夹在两个已配对声明之间的顺序；声明改了时，在配对的新声明里按“标识符抹掉、字面量保留”的行形状匹配。都不成立的留在原处并报出，不猜。`retarget_docs.mjs apply --stamp <版本>` 批量改写行号；它不是幂等的（一个新行号可能恰好也是某个旧行号），所以把目标版本写进 `docs/.pretty-anchor-target`，并拒绝对同一目标再运行一次。

`retarget_symbols.mjs` 按同一个 bundle 两个版本的改名表一次性替换短名，只改写两种位置：整个代码 span 就是 `真名 (短名)`；`真名/短名` 简写。两种配对都只在旧改名表恰好把这个真名与这个短名配成一对时才改写，所以用 daemon 的改名表运行时，cli 的配对原样保留，即使它的短名同时也是某个 daemon 符号的短名，cli 的配对由第二次运行（cli 的改名表加 `--bundle cli`）改写。整个代码 span 只是一个标识符时没有真名可以核对，它可能是引用，也可能是 `cat`、`ps` 这样的命令或普通单词，所以默认不改写，只连同文件和行号列出，由人判断。引用的代码表达式里的局部变量不动。

名字绑定片段 `代码片段`（`真名`）里写的短名在发版后通常会变，由 `retarget_snippets.mjs` 改写，按三种方式依次尝试。第一种：给了 `--old` 时，如果片段所在声明的 `@babel/parser` 记号序列在两版之间只有标识符拼写不同，片段里的每个标识符取新声明同一位置的记号，不做模式匹配。第二种：声明改过时，把片段写成模式（字符串字面量、属性名和长名字原样保留，已迁移的短名固定，其余短标识符作通配，同一个通配出现两次必须匹配同一个名字），在新声明里只有唯一匹配时改写。第三种：模式在新声明里匹配多处时，同一模式在旧声明里也跑一遍，两边次数相同时，片段原来引用旧声明的第 k 处，就取新声明的第 k 处（`byOrdinal`）。每处改写都必须通过 `check_bare_anchors.mjs` 的规则，只改片段里的标识符。第四种：前三种都不成时做非连续匹配，片段的记号必须按顺序出现在新声明里，相邻两个记号之间最多插入 3 个记号（`--gap`），插入的记号按新声明原文补进片段；唯一匹配时，插入记号数与片段记号数之比低于 0.25 才写入，0.25 到 0.6 之间只打印候选，再高留待重读。改不了的片段列在报告里，它们引用的代码确实变了，要重读。在 v0.8.6→v0.8.7 的回放里，按序号改写把歧义的片段从 37 个降到 1 个；非连续匹配多改写 4 处（都是调用里多传了一个参数），与人工改写的结果逐字相同。

最后 `verify_citations.mjs --fix` 重新生成剩余带真名引用的行号。每少一个行号，这一步就少一处要迁移。

**检查器本身也被检验。** `mutate_anchor_checks.mjs` 从符号索引和 bundle 本身生成一份合成文档，因此不需要随版本维护测试数据。它先确认每个检查器在这份文档上通过，再一次注入一种已知错误（短名换错、真名不存在、片段绑定到不包含它的符号、各种形状的未绑定行号、超出上限的新行号、写错的数字），确认负责的检查器失败；它还确认每个检查器拒绝一个整体偏移了一行的 bundle，确认 `--write-baseline` 拒绝抬高上限，并对 `verify_inferred.mjs` 注入常量值改变、初始化器名字挪到别处、按错误种类拼写的名字等错误。每个检查器读取 bundle 之前都经过 `bundle_guard.mjs`：每个已索引符号的短名必须出现在它记录的行上，否则拒绝运行，避免对着错误版本的 bundle 把正确的引用报错，或用 `--fix` 把它们改错。

---

## 6 索引与历史让分析不必从 bundle 重读

**交叉引用索引回答文档作者真正会问的问题。** 符号索引回答"符号 X 在哪"；写文档时的问题是反过来的：谁读 `ALADUO_PORT`，哪个函数写 `run/locks/`，`session.notify` 在哪分发，`drainSessionMailbox` 调用谁、被谁调用，哪几节文档已经引用它。`xref.mjs`（`rebuild.sh` 第 5b 步）为每个改名符号记录它引用的自研符号与未命名顶层代码（经 Babel 作用域解析，局部变量恰好与顶层名同拼写时不计）、它的反向引用、读取的环境变量（`process.env.X`，以及传给 bundle 里环境读取函数的字符串键）、字符串字面量及四个派生视图（日志前缀、点分名、路径、其余），并建立字面量到符号的反向索引；被自研代码引用的未命名顶层声明按引用数排序，是下一批命名的队列。

每个符号还记录 `inner`：声明内部的具名闭包及其行号，名字写成 `外层>名字`，与插桩 trace 里的名字相同（两者共用 `closure_names.mjs`），所以 `createDaemon` 这样的工厂函数也有一份可读的提纲。`symbol_card.mjs` 把这些加上子系统、名字来源、首见版本与 CHANGELOG 条目、文档引用位置，打印成一张卡片，也接受 `env:`、`log:`、`dotted:`、`path:`、`string:` 的反向查询；`doc_coverage.mjs` 列出每个子系统里没有任何文档引用的符号和每节引用的不同符号数，让分析投入有依据。索引随每次运行生成，经 PROMOTE 提交为 `maps/xref_<bundle>.json`。

**发行历史给每个符号一个首见版本，上游的 CHANGELOG 由此成为一类与命名无关的证据。** `@openduo/duoduo` 在 npm 上的正式发行版从 0.2.0 起，到当前对齐的版本为止，参与回溯的版本列表记在 `maps/history_daemon.json` 的 `versions`；每版的 `CHANGELOG.md` 条目由作者写成。`tools/history.sh` 取回每个发行版的 `daemon.js`，用锁定版本的 js-beautify 美化，再对相邻版本做五层配对，每层只接受该层唯一的配对，剩下的交给下一层。第一层 `fingerprint_match.mjs` 按结构签名找函数体完全相同且两侧唯一的声明；第二层把函数体与多个声明相同的孪生体按位置分辨（窗口以第一、三层的配对和已定下的孪生体为界，窗口内唯一的候选，争抢时窗口最窄的得到，并列则都不配，反复到不再变化）；第三层 `pair_changes.mjs` 把改动过的声明按它在两个相邻的相同声明之间的位置配对；第四层在每个窗口里做一次全局最小代价指派（Hungarian 算法，代价矩阵收每一对可比的声明，代价为 1 减相似度，每个声明各有一个代价为 creation factor 一半的 dummy 行列，所以一删一增合计是整个 creation factor，相似度高于 1 减 creation factor 的配对才会被指派；这是借用 git range-diff 的 creation factor 的思路，不同处是 range-diff 每个 dummy 收整个 factor，这里各收一半；默认 0.6 时这条截止线低于接受阈值 0.5，只决定指派、不决定报出哪些配对）：`decl_features.mjs` 提取压缩器改不了的特征（属性名、字符串、数字、全局名、参数个数、在 bundle 里的位置），相似度是这些特征的加权 Jaccard，函数体大幅增长时改用重合系数；特征不足三个的声明改用 `relaxed_signature.mjs` 的宽松相似度（Weisfeiler-Lehman 标签多重集的 Jaccard 与归一化记号 LCS 比率的平均）；指派出的配对还要达到阈值并在所在行与列都领先第二名。第五层对各窗口剩下的声明不限窗口再指派一次，跟住上游挪到别的模块的函数。

`history_chain.mjs` 用这五层配对从当前版本的每个符号出发逐版本回溯（`bump.sh` 调用的 `pair_releases.mjs` 用的是同一份实现），回溯停住的版本记为首见版本，每一步靠位置或相似配对的版本记为改动版本；数据声明（未初始化的 `var`、常量表）和没有一层能分辨、又还有旧副本没有后继的孪生体无法跟随，记为 `untraceable` 而不是记成当前版本新增；旧副本都已有别的后继的孪生体记为当版新增。最近一步可以独立核对：v0.8.3 的改名表是升级时人工承接的，与回溯结果重合的 125 个符号全部一致，没有一个不一致；改为五层配对后，v0.8.6→v0.8.7 与 v0.8.3→v0.8.4 两步与两侧人工推断表重合的 723 与 481 个符号也全部一致（`reconstruction/VERIFICATION.md` 5.3 节）。上游从一个函数里抽出辅助函数、原函数只留下保留原接口的包装时，抽出的较大函数体与旧函数体最相似；第四、五层接受配对之后的拆分规则把旧函数的历史改交给包装函数（包装函数经引用到达抽出的函数，并且旧调用方映射到新版本后调用它，或它的特征来自旧函数且与抽出部分合起来更像旧函数），抽出的函数记为在那一版新增（`reconstruction/VERIFICATION.md` 5.8 节）。调用关系还在三处参与配对：相似度领先不足时，只有一个候选被旧调用方的新对应调用就接受它；整步配完后，旧调用方都还在却都不再调用、而调用新声明的代码以前也不调用旧声明的配对被拒绝（上游把旧函数内联进了调用方，新函数只是相似）；函数体相同、按位置分不开的孪生体按调用方分开，再分不开的按被调用方分开（`reconstruction/VERIFICATION.md` 5.9、5.11 节）。已知的误差是被大幅重写的声明，回溯在重写处停住，首见版本偏晚。

回溯之后，按每个发行版把该版 CHANGELOG 条目与那一版首见或改动的符号对读，条目写出了代码里的字面量、标志或命令时记 high，只有行为相符时记 medium，猜测不记；配对结果合并成 `maps/changelog_daemon.json`，`first-party/` 文件头据此多出 `// since:` 行和 `// changelog` 行，`RENAME_TABLE.md` 多出"首见版本"列。这类证据说明的是上游为什么写这个函数，与本仓库推断的名字相互独立。

## 7 Rust 内核：提取证据，不还原源码

**对 Rust 内核，本仓库能保证的是"文档引用的函数、字符串和数值确实在这份二进制里"和"场景里看到的行为确实发生过"，不能保证的是"这份描述没有遗漏"。** 编译已经丢掉局部变量、类型和被内联的函数，没有任何产物可以拿来做 AST 全等证明，所以不存在内核的 `recon/`，任何文档都不应把索引称为还原。工具、命令、每种字符串的长度依据和实测的错误率写在 [`../reconstruction/kernel/README.md`](../reconstruction/kernel/README.md)，这里只说明它为什么可信、边界在哪里。

**可用的材料比通常的可执行文件多，因为上游没有剥离 v0.10.0 的符号表。** v0.10.1 的各平台包都剥离了符号表，下面的索引做不出来，对它只有场景这一种证据，结论写在 KERNEL 第 16 节；其余各段讲 v0.10.0。 v0 编码的符号保留完整路径，函数名、所属模块和 trait 都是上游原名，不需要推断；panic 位置给出源文件名；内嵌的 JSON 策略与提示词（RPC 方法的权限表、环境变量默认值、交给模型的说明文字）可以整份取出。`index.mjs` 从中生成函数、直接调用、字符串和数值的索引，只有指针和长度都来自二进制的字符串才算确定，其余单独标记，不能当作完整字符串引用。

**索引由独立的程序核对。** `selftest.mjs` 把指令边界与符号名和 `objdump`、`nm` 比较，`crosscheck.mjs` 只读 `objdump` 与 `readelf` 的文本输出，对照全部已收录函数的调用与字符串；`indexInSync` 从二进制重新生成索引，要求与提交的逐字节相同，并核对文件哈希。`verify_citations.mjs` 核对文档里的内核引用，`mutate_citations.mjs` 注入错误确认它会失败。`kernel/check.sh` 依次运行这些检查和下面的场景，CI 的 `kernel` 任务在每个 PR 上运行它。

**行为结论靠对照场景，不靠静态阅读。** `kernel/scenarios/` 用同样的步骤驱动 v0.10.0 与 v0.9.1，归一化时间与 id 之后逐行比较。这使"与 v0.9.1 相同"成为可以重跑的测量，也反过来测出了 INTERNALS 当时没有写到的 v0.9.1 行为。引擎由脚本程序代替，所以真实 Claude Code、Codex 等如何反应不在证明范围内。

读内核结论时要记住四条局限：索引里没有某个函数，不证明源码里没有，它可能被内联了；一部分间接调用没有目标；字符串和调用说明函数里有什么，不说明先后和条件，次序要看汇编大纲或场景；只分析了 linux-x64-gnu 这一份二进制，macOS、arm64 与 musl 的内核没有核对。所以一条内核结论标 `confirmed` 时，至少有一处索引可核对的引用并且读过大纲，关于次序、时间和并发的还要有场景结果，文中写明是静态还是实测。

新版本内核的分析由 `diff.mjs` 开始：它列出引用了已变函数的文档行、内嵌文档的差异，以及增删改的函数；再重新生成索引、重跑场景。改动一个很小的常量或一个比较方向可能不出现在报告里，这是它与 JavaScript 一侧逐声明 diff 的主要差别。

---

## 产物地图

| 你想要 | 去哪 |
|--------|------|
| **能运行的还原源码** | `reconstruction/recon/daemon.recon.js`。cli 的还原产物不提交，由 `rebuild.sh` 生成到 `$OUT`（默认 `reconstruction/.build/cli.recon.js`） |
| **好读的自研代码** | `reconstruction/first-party/`：按子系统分目录，一个符号一个文件，文件头注明真名、短名、声明行和名字来源；文件数与子系统数见 `maps/pipeline_report.json` 的 `firstPartyTree` |
| **短名与真名对照** | `reconstruction/maps/RENAME_TABLE.md`（daemon）、`RENAME_TABLE_cli.md`（cli） |
| **符号的位置与结构签名** | `reconstruction/maps/symbols_<bundle>.json` |
| **恢复出的导出名** | `maps/blocks_<bundle>.json`（按模块分组）、`maps/<bundle>.exports.json`（压平视图） |
| **自研与第三方的判定** | `maps/modules_<bundle>.json`（逐 `__export` 块，即逐源模块） |
| **局部变量名** | 规则在 `tools/name_locals.mjs` 里，审核过的名字在 `maps/locals_daemon.json`；某次构建实际应用的全部局部名字在 `.build/locals_daemon.applied.json`，计数见 `maps/pipeline_report.json` 的 `localNamesApplied` |
| **推断名及其检查依据** | `maps/inferred_daemon.json`、`maps/published_daemon.json`、`maps/historical_daemon.json`、`maps/subsys_daemon.json`、`maps/inferred_daemon.shape.json`；人工断言的名字记在 `maps/inferred_daemon.asserted.json`（第一次断言时创建）；每个推断名的持久 ID 在 `maps/ids_daemon.json`、`maps/ids_cli.json` |
| **遗留行号的上限** | `maps/bare_anchor_baseline.json` |
| **谁引用它、它引用谁、谁读某个环境变量** | `reconstruction/maps/xref_<bundle>.json`；查询用 `tools/symbol_card.mjs`，覆盖报告用 `tools/doc_coverage.mjs` |
| **符号的首见版本与上游 CHANGELOG 的说明** | `maps/history_daemon.json`、`maps/changelog_daemon.json`；`first-party/` 文件头的 `// since:` 与 `// changelog` 行 |
| **运行实测的结论** | `reconstruction/scenarios/findings/`；脚本在 `reconstruction/scenarios/`，输出在 `.build/scenarios/` |
| **本次产物的计数、检查结论与出厂字节哈希** | `maps/pipeline_report.json` |
| **一键复现** | `reconstruction/tools/rebuild.sh` |
| **改文档后的快速检查** | `reconstruction/tools/check_docs.sh`（用上一次运行的 `$OUT`，只跑引用与行号检查） |
| **跟随上游升级** | `reconstruction/tools/bump.sh`（先跑它，再按它打印的顺序跑 `rebuild.sh`） |
| **每道检查的实测记录** | `reconstruction/VERIFICATION.md` |
| **Rust 内核的索引、内嵌文档与场景** | `reconstruction/kernel/`：`maps/kernel_symbols.json`、`maps/documents/`、`scenarios/`；查询用 `card.mjs`，全部检查用 `check.sh`，升级从 `diff.mjs` 开始 |

## 方法可迁移性

**这条流水线不依赖 duoduo 的任何特有约定，只依赖 esbuild 的输出结构，可以用在任何由 esbuild 打包并压缩的 Node 产物上。** 模块包装助手、`__export` 助手和 `__esm` 助手都按调用形状或行为识别，不按短名；归属按 `__export` 块即源模块判定；证明只用 Babel 的解析和作用域分析，不依赖外部服务。步骤是：用锁定版本的格式化器美化并证明 AST 不变，按字节无损拆包，按块读取导出名并逐模块判定归属，按作用域改名并证明 AST 全等，最后建符号索引；版本升级时再按结构签名把推断名迁移到新版本的同一段代码上。工具都在 `reconstruction/tools/`：

| 阶段 | 工具 |
|------|------|
| 单版本还原 | `split.mjs` → `reassemble.mjs`；`export_blocks.mjs` → `build_rename.mjs` → `rename.mjs` → `ast_equiv.mjs` → `symbol_index.mjs`；由 `rebuild.sh` 串起，含美化步骤 |
| 可读化产出 | `extract_functions.mjs`、`gen_rename_table.mjs`、`exports_map.mjs` |
| 产物检查与写入 | `build_rename.mjs` 的模块归属检查、`verify_inferred.mjs`、`verify_first_party.mjs`、`pipeline_report.mjs`、`promote.mjs` |
| 命名 | `name_symbol.mjs`、`locate_by_anchor.mjs`、`match_published_source.mjs`、`match_historical_exports.mjs` |
| 局部变量名 | `name_locals.mjs`（`apply` 由 `rebuild.sh` 运行；`tasks`、`record`、`prune`、`rekey`）、`local_bindings.mjs` |
| 索引与查询 | `xref.mjs`、`symbol_card.mjs`、`doc_coverage.mjs`、`doc_cites.mjs` |
| 运行与单函数调用 | `instrument.mjs`、`closure_names.mjs`、`trace_report.mjs`；`scenarios/run.sh`、`scenarios/lib.sh`；`extract_decl.mjs` |
| 发行历史 | `history.sh`、`decl_features.mjs`、`relaxed_signature.mjs`、`release_pairing.mjs`、`history_chain.mjs`、`changelog_merge.mjs`（复用 `fingerprint_match.mjs` 与 `pair_changes.mjs`） |
| 跨版本升级 | `structural_signature.mjs`、`fingerprint_match.mjs`、`pair_changes.mjs`、`pair_releases.mjs`、`align_releases.mjs`、`remap_inferred.mjs`、`anchor_candidates.mjs`、`confirm_reanchor.mjs`、`module_owner_hint.mjs`、`diff_decls.mjs`、`change_kind.mjs`、`plaintext_delta.mjs`、`bundle_literals.mjs`、`impact_report.mjs`；由 `bump.sh` 串起；文档的实质更新用 `doc_sections.mjs` 与 `.claude/workflows/upgrade-docs.js` |
| 文档引用 | `anchor_forms.mjs`（全部引用写法的唯一定义）、`verify_citations.mjs`、`check_bare_anchors.mjs`、`check_doc_anchors.mjs`、`check_appendix_sets.mjs`（附录 B 的三份名单与 bundle 推出的集合相等）、`check_docs.sh`（只跑这些检查器，改文档时用）、`convert_line_citations.mjs`、`bundle_guard.mjs`、`mutate_anchor_checks.mjs`；遗留行号的迁移用 `remap_doc_anchors.mjs` → `retarget_docs.mjs` → `retarget_symbols.mjs`，名字绑定片段的迁移用 `retarget_snippets.mjs`；每个带引用的段落最近一次对照代码核对的记录在 `maps/doc_acks.json`（`doc_acks.mjs`），升级的影响清单据此把所引代码没变的段落排在后面 |

三条做法可以直接用到别的逆向项目上。

**归属按模块判定，不按名字猜。** 一个名字属不属于应用，从名字本身判断不了：模块可以只导出不含任何关键词的常量名，短词作子串会命中无关的词。模块边界是打包器为运行时需要而留下的结构，按它判定，一次决定覆盖整个模块，新增模块时构建会停下来要求判断。

**名字标在哪段代码上，需要单独的检查。** 作用域安全的改名保证名字不会改变程序，也因此保证名字标错时所有等价证明照常通过。能发现标错的，只有核对“名字下面是不是那段代码”的检查：推断名的种类、拼写与 shape 基线，跨版本的结构签名，文档引用里真名与短名的配对。这类检查还要被实际看到失败才算数，所以检查器本身有变异测试，promote 把 `skipped` 和 `warn` 都当作失败。

**按标识符命名文件时，必须不区分大小写地去重。** 压缩标识符常常只差大小写，在 macOS 和 Windows 默认的文件系统上，后写的文件会覆盖先写的。由此导致的逐字节比对失败，看起来像拆包算法的错误，实际原因是文件系统不区分大小写。
