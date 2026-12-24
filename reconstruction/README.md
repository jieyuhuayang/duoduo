# duoduo 源代码还原（Source Reconstruction）

> **范围**：本文讲 JavaScript 部分的还原。daemon 冻结在 **v0.9.1**，因为 v0.10.0 起上游的 daemon 是 Rust 可执行文件，包里的 `daemon.js` 只是启动程序；cli 对齐 **v0.10.0** 并继续随上游前进。Rust 内核用另一套方法分析，见 [`kernel/README.md`](./kernel/README.md)：那里只有从二进制提取的证据和运行场景，没有还原源码。

`@openduo/duoduo` 的 JavaScript 部分只以 esbuild 压缩后的形式发布（作者的说法是：代码写给 agent 读，压缩是为了压缩，不是为了混淆）。上游许可证的 agent 附加条款（仓库根目录 `LICENSE.agents.yaml`）明确允许对每个已发布版本做反压缩、反编译和分析并分享补丁，只禁止竞争性商业使用；本目录的还原以此为许可依据。本目录把其中的 daemon 与 cli 两个 bundle 还原成可读的源代码，并让两件事可以被机器反复核对：还原产物与出厂产物是同一个程序；分析文档里每一处对代码的引用都指向它声称的代码。支撑这两件事的是四个事实：变换链的每一步都被证明不改程序；名字和归属来自 bundle 自身的结构，人工判断只存在于几份受检查的映射里；文档引用按符号身份核对；只有全部检查通过的结果才写进仓库，并且结果绑定到具体的出厂字节。

每个 bundle 对齐的版本（`packages`）、全部计数和每项检查的结论（`verdicts`）以 [`maps/pipeline_report.json`](./maps/pipeline_report.json) 为准，本文不复述数字；`package` 字段是其中较新的一个。逐条证据见 [VERIFICATION.md](./VERIFICATION.md)。

## 目录结构

### 生成的产物

下列文件全部由 `tools/rebuild.sh` 生成，不手工编辑；`PROMOTE=1` 是它们进入仓库的唯一途径。

| 路径 | 内容 |
|------|------|
| `recon/daemon.recon.js` | 可运行的还原 daemon。与出厂 `daemon.js` 的 AST 在改名表之外全等，只把一等公民符号改回真名；排版与美化后的 bundle 相同，所以两者行号一致。只能在复制进 **v0.9.1** 出厂包的 `dist/release/` 后运行，因为它按 `import.meta.url` 解析 `../../package.json`、`../../bootstrap` 和同目录的 `pi-worker.js`。 |
| `first-party/<NN-子系统>/<真名>.js` | daemon 自研符号的可读单文件，每个改名符号恰好一个文件，按 `maps/subsys_daemon.json` 分目录，`first-party/index.json` 是索引。文件头给出短名、声明所在的美化行号，以及 `// name:` 行：名字是上游的导出名，还是本仓库推断的名字。只供阅读，不能单独运行。 |
| `maps/blocks_<bundle>.json` | 按源模块分组的 `__export` 导出名，外加 bundle 顶层 `export {}` 的入口导出。身份判定的输入。 |
| `maps/rename_<bundle>.json` | 实际应用的改名表（短名 → 真名）。 |
| `maps/symbols_<bundle>.json` | 符号索引：真名 → 短名、声明行、结束行、种类、结构签名。"某个符号在哪"以它为准，行号由它派生，不手写。 |
| `maps/xref_<bundle>.json` | 交叉引用索引：每个改名符号引用的自研符号与未命名顶层代码、被谁引用、读取的环境变量、日志前缀、点分名（RPC 方法与事件类型）、路径和其余字符串字面量，以及这些字面量到符号的反向索引；被自研代码引用的未命名顶层声明按引用数排序（`unnamed`），是 `name_symbol.mjs` 的待办队列；每个符号另有 `inner`：声明内部有自己名字的闭包（按所赋的属性名、变量名或方法名，写作 `外层>名字`，与 `instrument.mjs` 的 trace 同名）及其行号，是 `createDaemon` 这类工厂函数的提纲。`symbol_card.mjs`（`--inner` 列出提纲）与 `doc_coverage.mjs` 读它。 |
| `maps/<bundle>.exports.json` | 全部导出名的压平视图。跨模块重名在这里会被后写者覆盖，按模块分组的准确版本是 `blocks_*.json`。 |
| `maps/RENAME_TABLE.md`、`maps/RENAME_TABLE_cli.md` | 改名表的可读版本，按子系统分组，注明名字来源与声明行。 |
| `maps/pipeline_report.json` | 一次运行测得的全部计数、每项检查的结论（`verdicts`）、出厂与美化 bundle 的 sha256（`sha256.<bundle>.{shipped,pretty}`）和工具链版本（`environment`）。只随 `PROMOTE=1` 与它描述的产物一起写入。 |
| `.build/`（`$OUT`，不提交） | 一次运行的全部中间结果：`beautified/<版本>/*.pretty.js`、拆包目录、`cli.recon.js`、`verdicts.txt`，以及 `bump.sh` 的输出目录 `bump/`。`cli.recon.js` 不提交：它的改名很少（数量见报告），而且每次版本迁移都会整体重写。 |

### 人工维护的映射

流水线里的人工判断全部集中在下面几份映射里，其余产物都由它们和出厂 bundle 派生。每一份都有对应的检查；和推断名有关的三份最容易出错，检查也最多。

| 文件 | 记录什么 | 如何写入 | 由谁检查 |
|------|----------|----------|----------|
| `maps/modules_<bundle>.json` | 每个 `__export` 块（即每个源模块）是 duoduo 自研还是内联的第三方库。每条记录列出该模块的若干导出名作 marker，块里出现其中 min(2, marker 数) 个即算匹配，所以版本间导出名有增减也能匹配；一个块匹配多条记录时取 marker 命中比例最高的一条，比例相同再取导出名数量最接近记录值的一条。 | 人工 | `build_rename.mjs` 的模块归属检查：匹配不上任何记录、或以相同比例同时匹配自研与第三方记录的块，让构建失败并列出该块的全部导出名 |
| `maps/inferred_daemon.json` | 没有被导出的 daemon 符号的推断名（短名 → 真名）。可以落在三种代码上：函数、esbuild 模块初始化器（命名为 `init<Name>Module`）、字面量常量（命名为 `UPPER_SNAKE`）。 | `name_symbol.mjs` 登记；升级时由 `remap_inferred.mjs` 承接，再人工复核 | `verify_inferred.mjs check`，每次运行（verdict `daemon.inferredNames`） |
| `maps/ids_daemon.json`、`maps/ids_cli.json` | 每个推断名的持久 ID（真名 → `{id, kind, disamb, since}`）。`id` 是 `<种类>_<结构签名 sha256 的前 16 位 hex>`，种类 `f_` 函数、`m_` 模块初始化器、`v_` 字面量常量；同一 bundle 里几个声明签名相同（孪生体）时才追加区分符，能省则省：`c:` 是它引用的已命名顶层符号集合的哈希（常量取读它的已命名声明），`p:` 是在 `c:` 也相同的孪生体里按 bundle 顺序的序号与组大小。以真名为键，所以不随 esbuild 重新分配短名而失效；`inferred_<bundle>.json` 由它在当前 bundle 上解析得出，升级时先按它承接（`bump.sh` 第 2 步），解析不了的才进入结构承接与 `RE-ANCHOR`。 | `symbol_ids.mjs assign`（`--rekey` 给重定位或改写过的声明换 ID、`--carry` 跟随改名）；`name_symbol.mjs` 登记新名字时调用它 | `symbol_ids.mjs check`，每次运行（verdict `<bundle>.idsResolve`：解析结果必须与 `inferred_<bundle>.json` 逐条相同）；`bump.sh` 第 0 步对 OLD 也核对一次 |
| `maps/inferred_daemon.shape.json` | 推断名在最近一次人工复核时的形态基线：种类、参数个数、字面量集合、成员属性名集合；模块初始化器另记它所赋字面量常量的哈希，常量记规范化字面量的哈希。 | 复核后运行 `verify_inferred.mjs record`（设置了 `PKG_VERSION` 时写入版本）；`name_symbol.mjs` 只追加新名字的条目 | `verify_inferred.mjs check` 与它比较 |
| `maps/inferred_daemon.asserted.json` | 以 `--allow-unproven` 登记的推断名，及登记时的归属判定。 | `name_symbol.mjs`（第一次有这样的登记时创建） | `name_symbol.mjs` 的归属判定不把这些名字当作"是自研代码"的证据 |
| `maps/inferred_cli.json`、`maps/inferred_cli.shape.json`、`maps/inferred_cli.asserted.json` | cli 的推断名、形态基线与断言记录，含义同 daemon 的三份。cli 没有可读树，所以没有子系统映射。 | `name_symbol.mjs --bundle cli`（子系统写 `-`） | `verify_inferred.mjs check`，每次运行（verdict `cli.inferredNames`） |
| `maps/locals_daemon.json` | 规则推不出的 daemon 局部绑定（参数、变量、catch 参数、内层函数）的名字：按所在声明的真名分组，键是绑定的 ctx（周围代码的哈希，局部变量写成 `_`、顶层绑定写成 `#`、去掉空白）与 `occ`，记录原短名 `was` 与 `src: llm`。 | `name_locals.mjs tasks` 生成命名任务，LLM 逐个声明命名，`name_locals.mjs record` 校验后写入；`prune` 删除找不到绑定的条目，`rekey` 改写旧 ctx 方案的条目 | `name_locals.mjs apply`，每次运行（verdict `daemon.localNames`：条目找不到绑定时为 `warn`）；改名本身由 `ast_equiv.mjs --locals` 证明 |
| `maps/historical_daemon.json` | 上游在旧版本的 `__export` 块里导出过、当前版本不再导出的名字：真名 → 导出它的版本、最后一个版本里的短名、导出块、此后函数体变化过的版本。 | `name_symbol.mjs --historical <match_historical_exports.mjs 的报告>` | `gen_rename_table.mjs` 与 `extract_functions.mjs` 据此标注 *historical export*；每个名字仍受 `verify_inferred.mjs` 的形态检查 |
| `maps/published_daemon.json` | 上游自己拼写的推断名：按同作者公开源码包（`@openduo/protocol`，直接发布 TypeScript 源码）配对确认的名字，记录包、文件、行与配对方式。 | `name_symbol.mjs --published <match_published_source.mjs 的报告>` | `gen_rename_table.mjs` 与 `extract_functions.mjs` 据此标注 *published source*；每个名字仍受 `verify_inferred.mjs` 的形态检查 |
| `maps/history_daemon.json` | 每个 daemon 改名符号在 npm 上首次出现的发行版（`firstSeen`）、函数体改动过的发行版（`changedIn`）、靠特征相似或宽松相似配对的步骤（`similarSteps`）；无法跨版本跟随的声明记为 `untraceable`：数据声明（未初始化的 `var`、常量表）和没有一层能按位置分辨的孪生体（函数体与多个旧声明相同）。特征太少的函数与模块初始化器自五层配对起按宽松相似（`relaxed_signature.mjs`）跟随，不再一律 `untraceable`。 | `tools/history.sh --write`：取回全部发行版，美化，逐对指纹匹配与位置配对，再由 `history_chain.mjs` 从当前版本逐版本回溯 | 对 v0.8.3 的人工改名表核对最近一步：重合的 125 个符号全部一致；改为五层配对后对 v0.8.6→v0.8.7 与 v0.8.3→v0.8.4 两步各与两侧人工推断表核对，分别 723 与 481 个重合符号全部一致、没有一个不一致（VERIFICATION.md 5.3 节）；`extract_functions.mjs` 与 `gen_rename_table.mjs` 据此写 `// since:` 行与"首见版本"列 |
| `maps/changelog_daemon.json` | 上游 `CHANGELOG.md` 里描述某个符号的条目：按符号首次出现或改动的发行版，把该版条目与它配对，记录引文、置信度（high：条目写出了代码里的字面量、标志或命令；medium：行为相符但没有共同字面量）和理由。 | 每个发行版一份配对文件（`.build/history/changelog_pairs/<版本>.json`，由阅读条目与函数体的 agent 写出），`changelog_merge.mjs` 合并 | 是阅读结论，不是证明；`first-party/` 文件头与 `symbol_card.mjs` 原样带出置信度与理由 |
| `maps/subsys_daemon.json` | 每个 daemon 改名符号所属的子系统目录（`NN-name`）。 | `name_symbol.mjs` 或人工 | `extract_functions.mjs`、`gen_rename_table.mjs` 要求它与改名表一一对应，否则在写任何文件前失败；`verify_first_party.mjs` 核对每个文件所在的目录 |
| `maps/bare_anchor_baseline.json` | `docs/` 下每份文档的行号总数上限（`lineNumbers`）与裸行号数上限（`unbound`，为 0），按文件名作键。 | `check_bare_anchors.mjs --write-baseline`，只能调低（`--allow-raise` 只用于新文档） | `check_bare_anchors.mjs`：任一文档超过上限即失败 |
| `maps/doc_acks.json` | 文档里每个带引用的段落最近一次对照代码核对时的记录（docsync 式的确认，见 RECONSTRUCTION_EFFICIENCY_RESEARCH.md 第 6 节）：段落所在文档与 `## ` 节、归一化正文的哈希（`真名 (短名)` 的短名、两个记号以上的代码 span 里 1–4 个字符的标识符写成 `_`，所以机械改指不改变哈希；单个词的 span 与数字照原样，改了就算 edited，但片段里把一个短标识符换成另一个的编辑看不出来）、引用的符号；每个被引用符号当时的声明画像：记号序列哈希（非成员名的标识符一律写成 `_`）、签名（span 里第一个函数的参数个数；class 则是构造函数的参数个数加每个方法的名字与参数个数）、按真名列出的所引用的顶层声明（调用或读取，从 AST 取，span 自己绑定的名字不算）与无名顶层声明的个数（按混淆名去重）、字符串与数字字面量集合的哈希；以及记录时两个 bundle 的全部真名。`check` 时 unchanged 要求记号序列哈希与引用集合都相同：记号序列把顶层名字也写成 `_`，只换了调用或读取哪个顶层声明的改动只有引用集合能看见。 | `doc_acks.mjs record`，文档通过全部检查之后（升级的最后一步、或改过文档之后）运行 | `doc_acks.mjs check` 按段落报 unchanged / body-only / changed / edited / missing / no-ack；`impact_report.mjs` 读它把"所引声明都没变"的段落的关键词命中降到第 3 档。不是 verdict：记录过期只会让更多段落回到需要阅读的档位 |

## 为什么还原可信

### 变换链的每一步都被证明不改程序

还原是一条语义保持的变换链：美化 → 无损拆包 → 作用域安全改名。每一步都有独立的证明，每次带 `PKG` 的运行都重做一遍。

**美化只改排版。** `js-beautify` 在 `tools/package.json` 里锁定精确版本，因为 `docs/` 与 `first-party/` 里的行号都来自它的排版，格式化器的一次小版本更新就会让所有行号一起偏移。`ast_equiv.mjs` 比对出厂压缩文件与 `*.pretty.js` 的 AST（verdict `<bundle>.beautifyEquivalent`）。没有这一步，后面所有证明的起点都是一个不随包发布的文件。

**拆包无损。** `split.mjs` 按顶层语句的字节偏移把 bundle 切成模块文件与 shell 片段，`reassemble.mjs` 按 manifest 拼回，与美化文件 `cmp` 逐字节相同（verdict `<bundle>.lossless`）。切片是连续的字节区间，所以这项证明主要防的是写文件出错：压缩标识符常常只差大小写（`nS` 与 `rW`），片段文件名因此做成大小写不敏感唯一，否则在 macOS 与 Windows 上后写的文件会覆盖前一个。后续步骤不读拆出的模块，`rename.mjs` 直接处理美化后的 bundle。

**改名作用域安全。** `rename.mjs` 对每个标识符做作用域解析，只改写解析到目标顶层绑定的位置，包括重复的 `var` 声明、解构赋值和 for-in/of 的写入位置；对象 shorthand、`export { X }`、`import { X }` 展开成保留外部名字的写法。新名字若与已有顶层名或代码用到的全局名冲突，或在某个引用处会被内层同名绑定遮蔽，改名被拒绝，构建失败。改名只替换标识符文本，不动排版。

**改名前后语义全等。** `ast_equiv.mjs` 并行遍历美化 bundle 与还原产物的两棵 AST，要求每个节点类型与字面量相同；标识符按它解析到的绑定比较：两边的声明必须一一对应，全局名必须保持同名全局，只有改名表列出的顶层绑定，以及 `name_locals.mjs apply` 写进 `locals_daemon.applied.json` 的局部绑定（`--locals`），可以换名，并且只能换成列出的名字（verdict `<bundle>.astEquivalent`）。按拼写比较会放过一处没改名的引用（运行时 `ReferenceError`），或把 `process.on` 这种成员属性当成变量改掉，所以比较按绑定进行。语法另用 `node --input-type=module --check` 检查（verdict `<bundle>.syntax`）：对上层没有 `"type":"module"` 的 ESM `.js` 文件，`node --check` 会放过语法错误。

**局部变量名由同一道证明覆盖。** `rename.mjs` 之后，`name_locals.mjs apply` 用同样的原位拼接给已改名 daemon 声明内部的参数、局部变量和内层函数改名（verdict `daemon.localNames`）。名字有两个来源：规则（解构的键名、成员名、`new` 的类名、`catch`、去掉动词前缀的 first-party 被调函数名、几个内置调用），每次运行按代码重新计算；规则推不出的，取 `maps/locals_daemon.json` 里 LLM 读过声明后给出的名字。遇到会改变解析结果的名字，它不采用或加数字后缀。局部名字只帮助阅读，不是证据：证明只说明改名没有改变程序，不说明名字贴切。

等价证明有两处不覆盖的行为：读取函数自身名字的代码（`Function.prototype.name`、类的 `constructor.name`、调用栈文本）在还原版里看到的是真名；内联的 gray-matter 有一处 direct `eval()`，被 eval 的代码按名字看得到模块作用域。duoduo 自研代码不读取被改名函数的名字，控制流不受影响。

### 名字与归属来自 bundle 的结构

**上游的名字从 bundle 里逐字读出。** esbuild 只给运行时需要导出对象的模块生成 `__export(exports, { 真名: () => 短名 })` 调用，典型是被动态 `import()` 的模块；原始导出名逐字保存在调用里。一个块对应一个源模块，但大多数模块没有块，它们的函数只能推断命名。bundle 顶层的 `export {}` 另外记录入口模块的导出。`export_blocks.mjs` 按调用把导出名分组。上游名字与推断名各有多少，见报告 `bundles.<bundle>` 下的 `firstPartyNamesFromBlocks`、`namesFromEntryExports` 与 `inferredNames`。

**归属按模块判定，不按名字判定。** `build_rename.mjs` 用 `maps/modules_<bundle>.json` 判定每个块是自研还是第三方，只把自研块的名字、入口导出和推断名放进改名表；匹配不上任何记录的块让构建失败。按名字的关键词判定会系统性漏判：整个 Grok 模块只导出 `GROK_ACP_*` 形式的常量，任何关键词都命中不了；`pi` 写成子串规则会命中 `pipeline` 与 `api`。按模块判定时，新版本带来的是"一个待判定的模块"，而不是一批无法归类的名字。

**推断名每次运行都被检查。** 没有被导出的内部符号只能人工推断名字。推断名贴错了声明时，其余检查全部照常通过，因为改名是作用域安全的，而 `verify_first_party.mjs` 只证明可读树、改名表和还原产物三者互相一致。所以 `verify_inferred.mjs` 对每个推断名做下表三项检查：

| 检查 | 让构建失败 | 只告警（`warn`） |
|------|-----------|------------------|
| 种类与拼写（不需要基线） | 名字解析到的不是函数、esbuild 模块初始化器或字面量常量；初始化器里既没有字符串字面量也没有常量（没有任何东西能推翻放在它上面的名字）；名字写法与种类不符：函数须为 camelCase 且不是 `init…Module`，初始化器须为 `init<Name>Module`，常量须为 `UPPER_SNAKE`。拼写规则单独就能拒绝把函数名放到 lazy-init 包装器上。 | — |
| 与形态基线比较 | 种类变化；初始化器与基线不共享任何非默认的字面量或常量，或另有一个初始化器比它更吻合基线；常量的规范化字面量与基线不同，或另有一个同值常量的读取方（引用它的顶层声明的字符串与成员属性名）比它更吻合基线 | 函数参数个数变化，或与基线不共享任何字符串字面量；初始化器所赋常量有变化，或另有初始化器与它同样吻合基线；另有同值常量，读取方与它同样吻合基线（或基线没有记录读取方） |
| 互换检测 | 某个声明与另一个推断名的基线明显更吻合（名字被互换，或挪到了同种类的相邻声明上），并且两者至少共享一个字符串字面量、成员属性名或常量 | 吻合只来自种类与参数个数：函数体没有任何字面量、属性或常量与那个基线相同（`return jht` 这样的薄函数体与所有同参数的薄函数体都完全吻合，v0.9.0 的 `renderManageJobToolDescription` 因此被判成 `buildCodexDirectOnlyToolConfig`），由调用位置判断 |

退出码 0 记为 `pass`，3 记为 `warn`（没有名字被推翻，但有告警需要人工复读），1 让构建失败。`warn` 不能被 promote：复读之后运行 `verify_inferred.mjs record`，下一次运行得到 `pass`，复核因此留有记录。

**新推断名用 `name_symbol.mjs` 登记。** 它在写入前做完上面的种类、拼写与孪生检查，另外核对：bundle 就是 `maps/` 描述的版本；目标还没有名字；真名至少 8 个字符，在 bundle 里不作为任何变量名或全局名出现，也不与任何 bundle 的真名或导出名重复；子系统是已有目录之一；目标属于自研代码。归属的证据来自一条不对称关系：第三方库不会按名字引用 duoduo 的代码。所以被第三方块导出或被第三方代码引用，是第三方的证据；引用上游真名，是自研的证据；证据按 esbuild 模块整体判定。没有任何引用证据的条目必须显式加 `--allow-unproven`，并记入 `inferred_daemon.asserted.json`；只经由这类名字才连到自研代码的条目同样算没有证据。第三方证据在任何情况下都不能被覆盖。批量登记（`--batch`）要么全部写入，要么什么都不写。

### 文档引用按符号身份核对

分析文档用两种不带行号的写法指向代码；行号只作为遗留写法存在，数量只能减少。写法定义在 `tools/anchor_forms.mjs`，检查分工如下：

| 写法 | 检查器与 verdict | 检查什么 | 扫描范围 |
|------|------------------|----------|----------|
| `` `真名 (短名)` `` 与 `真名/短名`，可带 `cli:` 或 `daemon:` 前缀 | `verify_citations.mjs`，verdict `citations` | 真名必须在符号索引里，短名必须是它当前的短名。每一对只按一个 bundle 判定：有前缀按前缀，否则 daemon 有这个真名时按 daemon。真名不在索引里时，只要写法像真名（camelCase、`UPPER_SNAKE` 或至少两段的 PascalCase，至少 8 个字符）并且配对的是短名形状的记号，就报"符号不存在"（斜杠写法还要求短名已被索引，或具有压缩名的形状）。同一写法带遗留行号时另核对行号：漂移只报告，`--fix` 机械重写。 | `docs/*.md`、`reconstruction/*.md`、`CLAUDE.md`；正文、表格与围栏图都扫描 |
| `` `代码片段`（`真名`） ``，cli 符号写 `cli:真名` | `check_bare_anchors.mjs`，verdict `lineAnchors` | 片段里至少一个特征记号（长度不少于 2 的字符串字面量，或至少 3 个字符的非关键字标识符）和片段调用的每个短名，都必须落在该符号当前的声明范围内，标识符按整词匹配；片段写出的每个数字都必须在范围内；`名字 = 数字表达式` 形式的子句必须作为完整的记号序列出现。没有特征记号的片段（只由短标识符、数字和运算符组成）至少要有 3 个记号并含一个数字，整段必须作为完整的记号序列出现在范围内；达不到这个条件的片段无法检查，判为不成立。 | `docs/*.md` |
| 遗留：`` `短名`（`行号`） `` | `check_doc_anchors.mjs`，verdict `lineAnchors` | 短名作为完整标识符出现在所引行上，或者所引行位于以该短名命名的顶层声明之内（`rebuild.sh` 以 `--resolve` 运行它；不加 `--resolve` 时只认前一条）；带 `cli.pretty.js:` 前缀的引用按 cli bundle 核对。 | `docs/*.md` |
| 遗留：`` `代码片段`（`行号`） ``，以及三种写法之外的任何行号 | `check_bare_anchors.mjs`，verdict `lineAnchors` | 片段须在所引行上；写法之外的行号是"裸行号"；每份文档的行号总数与裸行号数不得超过 `maps/bare_anchor_baseline.json`。围栏里的行号只计一次。 | `docs/*.md` |
| AGENT_INTERNALS_ANALYSIS.md 附录 B 的三份名单（B.1 落库事件类型、B.2 分发函数识别的 RPC 方法、B.3 只读 TCP 端口放行的方法） | `check_appendix_sets.mjs`，verdict `appendixSets` | 名单必须与 bundle 推出的集合相等：B.1 取 `createSpineEvent` 每个调用点对象字面量的 `type`（字符串、模块级常量，或参数成员时取外层声明的自研调用方写出的 `<属性>: "…"`）；B.2 取 `createDaemon` 里 `<v>.method === "…"` 比较中方法名最多的那个 `<v>` 的全部方法名；B.3 取 `createDaemon` 里拒绝写方法那一行 `!<set>.has(<v>.method)` 的 `<set>` 的 `new Set([…])` 字面量。文档一侧取 B.1 表第一列、B.2 表第二列的反引号名字，以及 B.3 第一句到第一个 `；` 为止的反引号名字。缺一个、多一个都失败并列出名字；`--mutate` 时另对六份注入了多一个、少一个、换一个名字的副本运行，每份都必须失败。 | `docs/AGENT_INTERNALS_ANALYSIS.md` |

三个检查器读 bundle 前都经过 `bundle_guard.mjs`：索引里每个符号的短名必须出现在记录的声明行上，否则以 exit 2 拒绝。没有这道检查，拿另一个版本的美化文件对照已提交的 `maps/symbols_*.json` 手工运行检查器，会把正确的引用报成"行号越界"，`--fix` 还会据此把它们改坏。`rebuild.sh` 里的索引由本次运行从同一份美化文件生成，二者总是一致，所以这道检查在流水线内不会触发。流水线内一份过期的 `BEAUTIFIED` 目录由推断名检查暴露：推断名表以短名为键，放到另一个版本上会落到别的声明上，`daemon.inferredNames` 记为 `fail`，构建在第 2b 步停止（实测见 VERIFICATION.md 第 9 节）。

检查器本身由 `mutate_anchor_checks.mjs` 检验（verdict `anchorCheckers`）：每次运行都用符号索引和 bundle 现场生成一份测试文档，确认每个检查器对它通过，再逐一注入已知错误，确认负责的检查器失败；`verify_inferred.mjs` 的初始化器与常量规则也在这里测试。一个从没被看到失败过的检查器证明不了任何事。用例类别见 VERIFICATION.md 第 8 节。

遗留行号可以用 `convert_line_citations.mjs` 退役：F1 `` `真名 (短名)`（`行号`） `` 去掉行号；F2 的短名在索引里有真名时改成 `` `真名 (短名)` ``；F3 片段在唯一一个已索引符号包含全部被引行、并通过严格检查时改成 `` `代码片段`（`真名`） ``。每处改写都要求原引用今天成立；改写后的文档先写进临时目录，用三个真实检查器运行，凡是新出现的失败都回滚对应的改写。改写不增删换行，第二次运行不改任何字节。默认只做 dry run；`--write` 之后在同一次提交里用 `check_bare_anchors.mjs --write-baseline` 调低上限。转换不了的引用按原因列出（`--report` 写出逐条明细）；其中落在未命名函数、初始化器或常量里的，按"命名后能转换多少处"排序。排序里的符号可以用 `name_symbol.mjs` 命名后重跑转换，cli 的加 `--bundle cli`。

### 全部检查通过才写入仓库，结果绑定到出厂字节

生成的产物只有一条途径进入仓库：`PROMOTE=1` 的运行先通过预检，再让候选产物通过全部检查，最后由 `promote.mjs write` 写入；报告同时记录出厂与美化 bundle 的 sha256，所以每份已提交的记录对应具体的字节。其余运行不改仓库，只核对已提交的产物。

不带 `PROMOTE` 的运行只写 `$OUT`，并用 `promote.mjs check` 把生成的产物与已提交的 `recon/`、`maps/`、`first-party/` 逐一比较（verdict `committedInSync`）：

| 取值 | 含义 |
|------|------|
| `pass` | 全部一致，且已提交的报告本身可以被 promote（条件见下） |
| `fail` | 已提交报告声称的版本与本次相同，并且产物不一致（过期或被手改），或已提交报告本身不满足 promote 条件；版本不同的运行记为 `retarget-pending`，没有版本记录或用了 `MAPS` 覆盖的运行记为 `unverified` |
| `retarget-pending` | 已提交产物属于另一个版本，升级进行中 |
| `unverified` | 运行没有版本号（没给 `PKG`），或用了 `MAPS` 覆盖：差异说明不了已提交产物是否同步 |
| `promoted` / `promote-refused` | `PROMOTE=1` 运行写入成功 / 被拒绝 |

版本按 bundle 比较，所以 cli 正在升级时，过期的 daemon 产物仍记为 `fail`。冻结的 bundle 出现比冻结版本更新的标记，也记为 `fail`。

`docs/.pretty-anchor-target`（文档对齐的版本，每个 bundle 一行，例如 `daemon v0.9.1`）与已提交报告的 `packages` 另做比较（verdict `anchorTargetMatches`）：每个 bundle 都相同为 `pass`；某个 bundle 的文档已改指到本次运行的新版本、而 `maps/` 还没有 promote 时为 `retarget-pending`；其余为 `fail`。报告还记录本次读到的每个出厂 bundle 与美化 bundle 的 sha256，所以一份记录对应的是具体的字节，而不只是一个可以手填的版本字符串。

`PROMOTE=1` 在创建 `$OUT` 之前先做预检，下列任一条件不满足就拒绝，什么都不写：

- 每个 bundle 的包目录（`PKG_DAEMON`、`PKG_CLI`，或两者共用的 `PKG`）都指向一个已安装的 `@openduo/duoduo` 的 `dist/release`，版本号从它的 `package.json` 读取，并且形如 `vX.Y.Z`；给 daemon 的那个必须真的含有 daemon bundle，v0.10.0 起的启动程序会被拒绝；
- 没有设置 `BEAUTIFIED`：promote 写入的行号来自格式化器的排版，而美化等价证明只证明 AST 相同，不证明排版来自锁定版本的 js-beautify；
- 没有设置 `MAPS` 覆盖；
- `docs/.pretty-anchor-target` 里每个 bundle 的版本都已经是本次的版本，即文档已经改指到要 promote 的版本。

预检通过后，第 8 到 11 步检查的是 `$OUT` 里的候选产物，不是已提交产物。`promote.mjs write` 只在下列条件全部成立时写入：报告里每个证明类 verdict 都恰好是 `pass`（各 bundle 的 `lossless`、`beautifyEquivalent`、`syntax`、`astEquivalent`，有推断名表的 bundle 的 `inferredNames`，有 ID 表的 bundle 的 `idsResolve`，有局部名字表的 bundle（daemon）的 `localNames`，以及 `firstPartyTree`、`citations`、`lineAnchors`、`anchorCheckers`、`anchorTargetMatches`、`appendixSets`）；版本号是正式版本；每个 bundle 的出厂与美化哈希都在。verdict 为 `skipped`、`warn`、`fail` 或从没运行过的检查，一律导致拒绝。check 模式的逐字比较不看 verdicts（报告的 `verdicts` 字段不参与比较），所以 `promote.mjs check` 另外对已提交的报告套用同一条规则：已提交报告不满足它时，即使每个产物都一致，`committedInSync` 也记为 `fail`（见上表）。

## 如何复现

```bash
# Node 主版本以仓库根目录的 .nvmrc 为准。CI 的 setup-node 读同一个文件；
# rebuild.sh 遇到别的主版本只打印警告，但结果不保证与 CI 一致。
cd reconstruction/tools && npm ci
# 两个 bundle 的版本不同，各装一份；releases.mjs 从报告读出每个 bundle 的版本
for b in daemon cli; do
  V=$(node releases.mjs report ../maps/pipeline_report.json $b)
  npm install --prefix "/tmp/duoduo-$V" "@openduo/duoduo@${V#v}" --ignore-scripts --no-audit --no-fund
  export "PKG_$(echo $b | tr a-z A-Z)=/tmp/duoduo-$V/node_modules/@openduo/duoduo/dist/release"
done
bash rebuild.sh
```

出厂包装到独立前缀，而不是升级全局安装，以免扰动本机正在运行的实例。一次运行按下表进行；第 1 到 6 步对 daemon 与 cli 并发执行。任何一项检查记为 `fail` 都让构建以 exit 1 结束；`warn` 与 `skipped` 不让构建失败，但 promote 会拒绝。

| 步骤 | 做什么 | verdict |
|------|--------|---------|
| 0 | 用锁定的 js-beautify 美化出厂 bundle，输出到 `$OUT/beautified/<版本>/`（该目录整体重写，旧的平铺目录里残留的 `*.pretty.js` 被删除） | — |
| 1 | 拆包、拼回、`cmp` | `<bundle>.lossless` |
| 1b | 出厂压缩文件与 `*.pretty.js` 的 AST 等价（需要 `PKG`） | `<bundle>.beautifyEquivalent` |
| 2 | 按模块分组的导出名 → 模块归属检查 → 改名表 | 失败即停止构建 |
| 2b | 推断名检查（有推断名表的 bundle：daemon 与 cli） | `<bundle>.inferredNames` |
| 2c | 持久 ID 解析到的推断名表与 `maps/inferred_<bundle>.json` 逐条相同（有 `maps/ids_<bundle>.json` 的 bundle；没有则 `skipped`） | `<bundle>.idsResolve` |
| 3 | 作用域安全的顶层改名 | — |
| 3b | 局部变量改名（有 `maps/locals_<bundle>.json` 的 bundle，即 daemon） | `<bundle>.localNames` |
| 4 | ESM 语法检查；AST 按绑定全等（daemon 带 `--locals`） | `<bundle>.syntax`、`<bundle>.astEquivalent` |
| 5、5b | 符号索引；交叉引用索引（`xref.mjs`） | — |
| 6 | 改名表、导出视图；daemon 的 `first-party/` 树（有改名符号缺子系统时在此失败） | — |
| 7 | 与已提交产物比较（PROMOTE 模式跳过，由第 12 步写入） | `committedInSync` |
| 7b | `docs/.pretty-anchor-target` 与已提交报告按 bundle 比较版本 | `anchorTargetMatches` |
| 8 | 可读树六项检查：check 模式查已提交的树，PROMOTE 或 `MAPS` 覆盖时查候选树 | `firstPartyTree` |
| 9 | 引用身份 | `citations` |
| 10 | 短名行号、片段、裸行号与上限 | `lineAnchors` |
| 10b | INTERNALS 附录 B 的三份名单与 bundle 推出的集合比较（`check_appendix_sets.mjs`，含变异测试） | `appendixSets` |
| 11 | 检查器变异测试 | `anchorCheckers` |
| 12 | 写 `pipeline_report.json`；PROMOTE 模式下写入仓库；最后一行列出多少项 verdict 为 `pass`，并逐项写出不是 `pass` 的 | — |

环境变量：

| 变量 | 作用 |
|------|------|
| `PKG_DAEMON`、`PKG_CLI` | 各 bundle 的出厂 `dist/release` 目录；`PKG` 是两者共用的缺省值，只在两个 bundle 属于同一版本时才够用（v0.9.1 及以前）。完整证明需要它们：版本号从包的 `package.json` 读取，美化等价证明要读出厂文件，报告要记录出厂哈希。 |
| `PKG_VERSION` | 通常不设。与包内版本不符时直接失败。 |
| `OUT` | 输出目录，默认 `reconstruction/.build`。 |
| `JOBS=1` | 两个 bundle 依次运行，变异测试的检查器也依次运行，用于定位失败；失败照样让构建失败。 |
| `BEAUTIFIED=<目录>` | （`BEAUTIFIED_DAEMON`、`BEAUTIFIED_CLI` 可以分别指定）跳过美化，直接用该目录里的 `*.pretty.js`。同时没给 `PKG` 时，美化等价证明记为 `skipped`，运行没有版本号，`committedInSync` 记为 `unverified`。`PROMOTE=1` 拒绝它。 |
| `MAPS=<目录>` | 从映射副本读取人工维护的映射（modules、inferred、shape、subsys、行号上限），用来在不改仓库的前提下端到端试一次命名（配合 `name_symbol.mjs --maps <目录>`）。`committedInSync` 记为 `unverified`，第 8 步检查候选树。`PROMOTE=1` 拒绝它。 |
| `PROMOTE=1` | 预检通过、候选产物通过全部检查后，把结果写进 `recon/`、`maps/`、`first-party/`。 |

## 跟随上游升级

上游发布新版本时，cli 与内核分两条线升级，daemon 不动：

- **cli**：本节的 `bump.sh` 流程，把 cli 的还原和文档里的 `cli:` 引用移到新版本。`bump.sh` 默认只处理还会变的 bundle（`node tools/releases.mjs movable`，现在只有 cli），daemon 一侧原样使用 v0.9.1 的包。只涉及 daemon 的步骤（子系统归类、局部变量名、发行历史、CHANGELOG 配对、`first-party/`）不再需要，下文保留它们，因为回放旧版本和修正 v0.9.1 的名字仍会用到。
- **内核**：`kernel/README.md` 的"升级到新的内核版本"一节，先读 `diff.mjs` 的报告，再更新索引、重跑场景、改 `docs/RUST_KERNEL_ANALYSIS.md`。

先做 cli，再做内核，因为内核的启动方式和环境变量由 cli 决定。cli 在 v0.9.1→v0.10.0 的升级是这条流程第一次分开运行：18 个推断名承接了 14 个，4 个因为代码被删除而去掉，新登记了 29 个，daemon 的产物没有任何字节变化。

升级的工作量应当跟上游实际改动的量成正比，而不是跟文档的篇幅成正比。`tools/bump.sh` 做到这一点靠三样产出：按结构指纹（而不是名字）承接推断名；把两个版本之间改了的声明整理成去掉局部变量改名噪声的可读 diff；列出文档里每一处引用了改动代码的地方，按需要重读的程度排序（`impact.md`）。v0.8.2→v0.8.3 回放的数据：参与比对的约 2530 个 daemon 顶层声明里 14 个有变化，可读 diff 一共 318 行、52 处；文档里 2746 处代码引用中有 664 处指向这些声明，其中 69 处需要重读、70 处需要核对，其余 525 处的代码没变或与改动无关，只需略读（VERIFICATION.md 第 5 节）。

升级不能只重跑 `rebuild.sh`。`maps/inferred_daemon.json` 以短名为键，而 esbuild 每次构建都重新分配短名，旧表在新版本里不会报错，只会把名字贴到别的函数上。`bump.sh` 之后的步骤顺序由 promote 的前提条件决定：promote 要求形态基线已经记录、文档已经改指到新版本、每个 verdict 都是 `pass`，缺一个就会被拒绝。完整流程如下：

1. 取新旧两个出厂包，运行 `bump.sh`：

   ```bash
   npm install --prefix /tmp/duoduo-old "@openduo/duoduo@<maps/ 记录的 cli 版本>" --ignore-scripts
   npm install --prefix /tmp/duoduo-new "@openduo/duoduo@<新版本>" --ignore-scripts
   npm install --prefix /tmp/duoduo-091 "@openduo/duoduo@0.9.1" --ignore-scripts   # 冻结的 daemon
   PKG_OLD=/tmp/duoduo-old/node_modules/@openduo/duoduo/dist/release \
   PKG_NEW=/tmp/duoduo-new/node_modules/@openduo/duoduo/dist/release \
   PKG_DAEMON=/tmp/duoduo-091/node_modules/@openduo/duoduo/dist/release \
     bash tools/bump.sh
   ```

   `bump.sh` 用锁定的 js-beautify 美化两侧（也可以直接给美化目录 `OLD=`、`NEW=`；同时给了 `NEW` 与 `PKG_NEW` 时，先证明两者 AST 相同），然后依次：用 `bundle_guard.mjs` 核对 OLD 就是 `maps/` 描述的版本，不是则拒绝；逐声明做结构指纹匹配（`fingerprint_match.mjs`）；有 `maps/ids_<bundle>.json` 时先按持久 ID 承接推断名（`symbol_ids.mjs resolve` 在 NEW 上解析每个 ID，解析到的名字直接进入承接表，并打印按 ID 承接的个数），只有解析不了的名字才按结构签名迁移（`remap_inferred.mjs`），两者都承接不了的报 `RE-ANCHOR`；在 NEW 上跑模块归属检查并生成 NEW 自己的改名表，列出需要补子系统的名字、`RE-ANCHOR` 待定的名字和上游已删除的名字；按顶层顺序配对变更与新增的声明（`pair_changes.mjs`），再做两个版本全部顶层声明的五层配对（`pair_releases.mjs`，见工具一览）；逐声明输出可读 diff、位置归一化形式与字面量增删（`diff_decls.mjs`，见下文"可读 diff"）；列出权威导出名的增删；取出厂包里 bundle 以外的文件（bootstrap 提示词与模板等）和上游仓库两个版本标签之间（CHANGELOG、skills/ 等）的明文变化（`plaintext_delta.mjs`）；最后把这些与 `docs/*.md`、`CLAUDE.md` 的引用对照，写出 `.build/bump/impact.md` 与 `impact.json`（`impact_report.mjs`，见下文"影响清单"）。它只处理 daemon 与 cli，只写 `.build/bump/`；模块归属检查在 NEW 上失败时照常产出其余结果，最后以 exit 1 结束。指纹匹配之后，`align_releases.mjs` 把两个版本的全部顶层语句按顺序对齐（标识符一律写成 `_`，成员名、字符串、数字与标点保留，用 patience diff 对齐，没有唯一语句的区段退回 LCS 表），`remap_inferred.mjs --align` 用它承接函数体有孪生的推断名：对齐结果是指纹候选之一、且落在含有两侧唯一语句的连续对齐段（至少 3 条）里，才算数；指纹唯一匹配与对齐结果矛盾的记为 `CONFLICT`，不承接。给了 `PKG_OLD` 与 `PKG_NEW` 时，它还用 `bundle_literals.mjs` 比较不在流水线里的四个 bundle（stdio、pi-worker、channel-acp、feishu-gateway）的字符串与成员名，写进 `.build/bump/literals/` 和 `impact.md`。
2. 人工复核。先读 `.build/bump/impact.md`，再读 `.build/bump/reanchor_<bundle>.md`：`confirm_reanchor.mjs` 给每个 `RE-ANCHOR` 候选列出"证人"（只在旧函数体里出现的字符串字面量落在新版本哪里），标为 `confirmed` 的不必再手工定位；证人定不下的再用两种证据：旧字面量常量的字面量被新版本某一个常量完整保留、只多了条目（对象多了键、数组多了元素），标为 `confirmed (literal extended)`；已知对应关系的调用方（两侧真名相同、指纹相同或孪生体配对、或本次已核实或已 `--accept` 的名字）在新版本同一调用位置调用的声明，种类与参数个数都相同、打分器没有接受别的声明时，标为 `confirmed (call site)`，并逐轮传播（调用方在上一轮被核实，下一轮就能核实它的被调用方）。这两种和 `confirmed` 一样由 `--write` 直接写入；`verify_inferred.mjs` 仍会对扩充的常量报字面量变化，读过它的引用后 `record`。调用位置的已知限制见下文拆分规则：上游在原调用位置插入一个新包装时，调用位置指向包装，这时参数个数通常不同，打分器通常接受了原函数，两条防线都会拦下（v0.8.6→v0.8.7 的 `setSessionAliasAndReindex`）；没有证人的，文件里印着两侧函数体，读过后用 `confirm_reanchor.mjs --write <bump 的推断表> --accept <旧短名>` 和已核实的一起写入（命令由 `bump.sh` 打印）；报为挪进模块初始化器的常量不写入，引用改经那个初始化器。每个 `RE-ANCHOR` 名字在那里附有 `anchor_candidates.mjs` 排好序的候选声明和它的判定：调用方、被调用方（经唯一指纹匹配、锚定的语句对齐和改动声明的位置配对映射到新版本，已接受的名字再沿调用图传播）与字符串字面量三类特征按稀有度加权打分，标为 `accept (round N)` 的是首位分数达到绝对阈值、领先次优达到相对阈值且没有别的名字选中同一声明的候选，标为 `ABSTAIN` 的附弃权原因（没有候选、分数不足、次优太近、多对一），要读函数体判断；`impact.json` 的每个条目带 `status`、`reason`、`score`、`margin`、`round`；位置配对与语句对齐的候选也一并列出。`confirm_reanchor.mjs` 把 `accept` 的候选当作配对建议对待：证人照样核对，与证人矛盾的只报出不写入；证人没有确认它而 `remap_inferred.mjs` 的配对建议与它不同时，配对建议也经同一批证人核对，两个结论都列出，配对建议确认了就改以它为候选并写入，所以打分器选错不会让原本能自动确认的配对建议落空。上游把一个函数拆成两个以上时，配对建议和相似度分数都不可靠，判定后继要看调用方集合、签名和返回约定，不看函数体相似度。拆分后通常是一个承担大部分计算的新函数加一个保留原接口的薄包装，较大的新函数体与旧函数体最相似，所以配对建议和分数会指向它，而沿用原名的应当是薄包装。v0.8.8→v0.8.9 的 `isJobScheduleDue` 就是这种情况：旧版本里它自己计算下一次到期时间，新版本拆成到期时间计算（`computeScheduleNextDue (Opt)` 与 `computeJobNextDue (Cwe)`）和一个只返回布尔值的包装 `isJobScheduleDue (Owe)`。配对建议与相似度（0.864）指向 `computeScheduleNextDue (Opt)`，这是错的；正确的后继是包装函数，因为只有它与旧函数一致：唯一调用方同为 `scanAndSpawnDueJobs (AZ)`，签名同为 5 个参数、第三个默认 `new Date`，返回值同为"是否到期"的布尔值。拆出的计算函数作为新代码另行命名。用 `locate_by_anchor.mjs` 取该函数体内独有的字符串字面量，到新包里确认候选或重新定位；它打印每个命中的种类，名字只能记到同种类的声明上。上游把字面量提升为模块级常量后，命中的是 esbuild 模块初始化器而不是函数，这时改用 `pairs_*.json` 的配对或 block 提示。在 `maps/modules_<bundle>.json` 里判定新模块（模块归属检查失败时 `bump.sh` 以 exit 1 结束，判定后重跑它，才能拿到需要补子系统的名字清单；失败时它同时打印 `module_owner_hint.mjs` 收集的两类证据：哪个随版本安装的 npm 包导出了这个块的全部名字，以及块导出的声明是否按作用域引用了已知的自研绑定。证据只供判定，不代替判定），把新的自研名字归入子系统。以上都做完，最后把复核后的推断表写进 `maps/`：有 `maps/ids_<bundle>.json` 的 bundle 不复制，而是经 ID 写入（`bump.sh` 打印这三条命令）：`symbol_ids.mjs assign --rekey` 读复核后的升级推断表，给重定位过的名字换上新 ID、删掉复核时去掉的名字；`symbol_ids.mjs resolve` 用 ID 在 NEW 上重新生成 `maps/inferred_<bundle>.json`（`--order` 保持原顺序）；`symbol_ids.mjs check` 证明生成的表与复核后的升级推断表逐条相同。没有 ID 表的 bundle 才直接复制。写入之后 `maps/inferred_daemon.json` 已按新版本的短名作键，再跑 `bump.sh` 会从错误的基础再迁移一次；`bump.sh` 第 0 步用 `verify_inferred.mjs check` 对照 OLD 核对推断表，发现这种状态就拒绝运行，需要先从 `origin/main` 恢复推断表和形态基线。复制后、记录基线前，先用仓库里旧的形态基线对新 bundle 跑一次 `verify_inferred.mjs check`，逐条处理它报出的问题：下一步的 `record` 会覆盖基线，此后就查不出贴错的名字。
3. 记录形态基线：`PKG_VERSION=v<新版本> node tools/verify_inferred.mjs record <NEW>/cli.pretty.js maps/inferred_cli.json maps/inferred_cli.shape.json`。没有这一步，下一步的 `inferredNames` 是 `warn`。
4. check 模式运行一次：`PKG_DAEMON=<v0.9.1 dist/release> PKG_CLI=<新包 dist/release> bash tools/rebuild.sh`（输出在默认的 `reconstruction/.build`）。此时 `committedInSync` 为 `retarget-pending`，引用了变化的 cli 代码的地方使 `citations` 与 `lineAnchors` 失败，都在预期之内。以下关于 `firstPartyTree` 和局部名的说明只适用于移动 daemon 的升级：`firstPartyTree` 失败（check 模式用新 bundle 检查已提交的旧树）也在预期之内。`maps/locals_daemon.json` 里有条目落在改动代码上时，`daemon.localNames` 为 `warn`：这一步先不处理，留到第 6d 步：局部名按它周围的文本取哈希作键，顶层名字也在这段文本里，所以必须在本次升级的最后一个顶层名字登记之后再命名局部变量。v0.8.10 在命名顶层代码之前和之后各生成过一次局部名任务，又因为一次改名多跑了一轮 check 模式。这次运行产出下一步所需的符号索引、改名表和美化文件。
5. 对这次运行的 `$OUT` 改指文档：对每个有变化的 bundle 运行 `retarget_docs.mjs collect` 与 `remap_doc_anchors.mjs`；再运行 `retarget_docs.mjs apply --stamp cli=v<新版本>`（按 bundle 写版本，daemon 的一行保持不变），它只能运行一次，会写 `docs/.pretty-anchor-target`，必须在 `verify_citations.mjs --fix` 写入新行号之前；然后按 bundle 各运行一次 `retarget_symbols.mjs --bundle <daemon|cli> <旧 rename_<bundle>.json> <新 rename_<bundle>.json>`，处理它列出的单标识符 span，再运行 `retarget_snippets.mjs`（带 `--old <bundle>=<旧 pretty.js>,<旧 symbols.json>`：声明的归一化记号序列没变时，片段按旧声明里的位置逐个记号改写，不靠模式匹配），最后运行 `verify_citations.mjs --fix --bundle …`。`bump.sh` 最后会打印这一步的完整命令。`retarget_snippets.mjs` 的结果分三档：`rewritten` 已写入（逐记号改写、唯一的模式匹配、按序号，以及新声明在片段相邻两个记号之间最多插入了 `--gap` 个记号（默认 3）、插入记号数与片段记号数之比低于 `--auto`（默认 0.25）的唯一非连续匹配；非连续改写把插入的记号按新声明原文补进片段）；`PROPOSED` 只打印候选不写入（非连续匹配的比值在 `--auto` 与 `--propose`（默认 0.6）之间，读过候选再贴进文档或重新引用）；其余列在报告里，要重读。
6. 更新文档的实质内容。第 5 步只让引用重新指对代码；代码改了行为，文档里的陈述也要跟着改，新行为也要补进去。用 `doc_sections.mjs split .build/bump/chunks docs/*.md CLAUDE.md` 把文档按 `## ` 节拆成单独的文件，再运行仓库里保存的 workflow `upgrade-docs`（`.claude/workflows/upgrade-docs.js`，参数由 `bump.sh` 打印）。它先由一个 agent 读明文变化和全部可读 diff，写出"改了什么、文档哪一节要跟着改"；再按 `impact.json` 的工作分组，每组一个 agent 只改自己那几节的文件，一个 agent 逐条引用核验（它先运行 `doc_acks.mjs briefs --impact <impact.json> --units <本组的节>`，得到每处引用所引声明的可读 diff、所在段落的确认状态与声明的稳定性判定，对每处引用只凭这份材料和新代码给出 holds / must change / cannot judge，不看整节正文；must change 转成修正任务，cannot judge 列入待决），有问题时再由一个 agent 修正；最后一个 agent 把各节拼回文档（`doc_sections.mjs join`），批量登记新名字，跑 check 模式的 `rebuild.sh` 并修掉失败，更新 `DUODUO_FRAMEWORK_GUIDE.md` 的正文和附录 D，最后用 `doc_acks.mjs record` 把文档现状记进 `maps/doc_acks.json`（`<OUT>/symbols_daemon.json,<OUT>/symbols_cli.json --bundle daemon=… --bundle cli=… --version v<新版本> docs/*.md CLAUDE.md`）。它不 promote、不提交。这一步给新版本的代码登记名字时，先登记上游自己的拼写：`bump.sh` 已经在 `PKG_NEW` 旁边找到 `@openduo/protocol` 的源码，用 `match_published_source.mjs` 匹配到 NEW 上，结果在 `.build/bump/published_daemon.txt`，其中 `unique`、`ordered` 与 `conflict` 的每一项用 `name_symbol.mjs --published .build/bump/published_daemon.json` 登记（`conflict` 会把本仓库起的名字改成上游的拼写）；先登记上游拼写，是因为名字登记之后再改，它周围局部变量的键都要变（v0.8.10 的 `isShareStopKindParams` 改为 `isDashboardShareStopParams` 就多花了一轮 check 模式）。`name_symbol.mjs` 要加 `--build reconstruction/.build`，并用第 4 步美化出的 `.build/beautified/v<新版本>/daemon.pretty.js`：promote 之前 `maps/symbols_daemon.json` 仍是旧版本，不加这个参数它会拒绝新版本的 bundle。无名新代码的命名任务由 `name_toplevel.mjs tasks --new <fp.json> --protocol <protocol 包的 src 目录> --precheck reconstruction/.build` 生成。`--precheck` 先用占位名对全部候选跑一次 `name_symbol.mjs --dry-run`：结构上无论起什么名字都会被拒的候选（没有字符串字面量、也不赋值字面量常量的模块初始化器；与别的顶层常量同值的常量；不是纯字面量的值）和有第三方证据的候选不放进任务，列在任务文件末尾；只能以 `--allow-unproven` 登记的候选（没有"引用了已证明的第一方代码"这类证据。被第一方代码引用不算证据，因为 duoduo 也调用它打包的库）照常列出，带一行 `gate:` 说明，提案里多一个 `"allowUnproven": false`，读过函数体、确认是 duoduo 自己的代码之后才改成 `true`。v0.8.10 没有这一步时，命名 agent 提出的 59 个名字被 dry-run 拒了 44 个，其中 26 个无论起什么名字都会被拒。任务里的候选叶子优先、按子系统分组（组间拓扑序），先命名的候选是后面候选的上下文，所以按文件顺序命名，不要跳着做，只有标了 `(below, group X)` 的被调用候选先去命名；提案写进 `toplevel.proposals.json`（一句描述加至多 3 个候选名），再用 `name_toplevel.mjs tsv` 生成 `--batch` 的 TSV。promote 之前，check 模式里 `committedInSync` 为 `retarget-pending`、`anchorTargetMatches` 为 `pass` 或 `retarget-pending`、`firstPartyTree` 为 `fail` 都是预期，其余 verdict 必须为 `pass`。
6a. 不经 `doc_sections.mjs split` 而让几个 agent 并行直接编辑 `docs/*.md` 时（v0.9.0 的定时同步就是这样：三个 agent 按 `## ` 节分工，同时改 `AGENT_INTERNALS_ANALYSIS.md`），有两条规则要写进给每个 agent 的说明。第一，只用局部替换（Edit 工具一次改一段，改之前重读那一段，替换失败说明文件刚被别人改过，重读后再改），不许把整个文件读进来、改完再整体写回：两次整体写回之间别的 agent 的修改会被覆盖，而且没有任何检查能发现，因为被覆盖的段落只是回到了旧文本，旧文本的引用照样成立。v0.9.0 有一个 agent 用脚本整体重写了 INTERNALS 几次，事后逐条 grep 另外两个 agent 改过的约 75 处文本才确认没有丢失。第二，名字登记要串行，检查要等登记写完：`name_symbol.mjs` 对 `maps/inferred_daemon.json`、`subsys_daemon.json`、`ids_daemon.json`、形态基线以及 `--build` 下的 `rename_daemon.json`、`symbols_daemon.json` 都是整文件读改写，两个 agent 同时登记会丢掉其中一个名字；`check_docs.sh` 读的正是 `--build` 下那两个索引。v0.9.0 的做法是所有 agent 共用一个锁文件，登记用独占锁、检查用共享锁：`flock <锁文件> node tools/name_symbol.mjs --build … <pretty.js> <短名> <真名> <子系统>`，`flock -s <锁文件> bash tools/check_docs.sh <文档>`；锁文件放在本次会话的临时目录里，没有就由 `flock` 创建。每个 agent 看 `check_docs.sh` 的结果时只看落在自己那几节里的失败，别的节在别人改的过程中失败是正常的；全部 agent 结束后再对全部文档跑一次。
6b. 本次升级最后一次 `name_symbol.mjs` 之后，用第 4 步那次运行的改名表延伸发行历史：`bash tools/history.sh --build reconstruction/.build --write`。这样第 7 步一次 promote 就把 `// since:` 写进可读树的文件头；不加 `--build` 时它要求 `maps/` 已经是新版本，v0.8.5 因此 promote 了两次。
6c. 把新版本的 CHANGELOG 条目与它描述的符号配对，写进 `maps/changelog_daemon.json`。`changelog_tasks.mjs tasks maps/history_daemon.json .build/xref_daemon.json maps/subsys_daemon.json ../CHANGELOG.md <X.Y.Z> .build/bump/changelog` 读第 6b 步延伸过的发行历史，写出阅读任务：该版本的 CHANGELOG 原文，以及本版本新出现和有改动的每个符号（调用方、被调用方、字符串、环境变量、RPC 方法），另写一个 `changelog_merge.mjs` 格式的骨架文件，全部符号先列在 `unexplained`。阅读者把有条目描述的符号移到 `pairs`（新出现的）或 `changedExplained`（有改动的），写上引文、置信度与一句理由；`changelog_tasks.mjs check` 核对每个符号恰好出现一次，再用 `changelog_merge.mjs .build/bump/changelog .build/rename_daemon.json maps/changelog_daemon.json --keep maps/changelog_daemon.json` 合并。此前没有任何工具产出这个文件，`bump.sh` 也不打印这一步，v0.8.8、v0.8.9、v0.8.10 三次升级都没有配对。
6d. 局部名放在所有顶层名字之后：再跑一次 check 模式，让 `.build/daemon.recon.top.js` 带上全部顶层名字，然后 `name_locals.mjs tasks .build/daemon.recon.top.js .build/rename_daemon.json maps/locals_daemon.json maps/subsys_daemon.json <任务目录>` 生成命名任务，命名后用 `record` 写入，再用 `prune` 删掉已定位不到的条目。任务按子系统分文件；v0.8.10 把 `02-gateway-rpc`（178 个局部变量）交给一个 agent、其余九个子系统（188 个）交给另一个，并行，各写一个答案文件，最后一次 `record`，合计约 4 分钟。命名用 sonnet 或更强的模型。
6e. `check_docs.sh` 通过之后，用 `doc_acks.mjs record` 记录文档这次是对照哪个版本读的，版本按 bundle 给出，例如 `--version daemon=v0.9.1,cli=v<新版本>`（完整命令见 `bump.sh` 的输出）。
7. 以上都做完后运行 `PROMOTE=1 PKG_DAEMON=<v0.9.1 dist/release> PKG_CLI=<新包 dist/release> bash tools/rebuild.sh`。
8. 按 `kernel/README.md` 升级内核的索引与场景，再更新 `docs/RUST_KERNEL_ANALYSIS.md`。

**回放。** 改动 `bump.sh` 或它调用的任何工具（`symbol_ids.mjs`、`fingerprint_match.mjs`、`align_releases.mjs`、`remap_inferred.mjs`、`pair_releases.mjs`、`anchor_candidates.mjs`、`confirm_reanchor.mjs`、`impact_report.mjs`；文档侧的 `doc_acks.mjs`、`retarget_snippets.mjs` 按 VERIFICATION.md 5.6 节的方法在 v0.8.6→v0.8.7 的文档上回放）之前先跑一遍 `bash tools/replay_bump.sh v0.8.3 v0.8.4`、`v0.8.4 v0.8.5`、`v0.8.5 v0.8.6`、`v0.8.6 v0.8.7`，改完再跑一遍，把每对的汇总行与 VERIFICATION.md 5.1 节的基线逐项比较：`carried-wrong` 必须仍为 0，`*-wrong` 与 `unresolved` 不能变多，`*-correct` 不能变少。它以 OLD 版本提交的 `maps/` 与 `docs/` 为输入运行 `bump.sh`，用 NEW 版本提交的推断表做真值，每对一到两分钟，只写 `.build/replay/runs/<vOLD>__<vNEW>/`；fixture 里缺少的发行版记录从 git 导出，缺少的出厂包用 npm 安装。浅克隆（云端会话的默认状态）看不到较早发行版的提交，先运行 `git fetch --unshallow origin`。NEW 的模块归属检查对 OLD 的 `modules_<bundle>.json` 失败时 `bump.sh` 以 exit 1 结束，承接与核实的产出照常存在，回放照常打分。

**可读 diff。** 位置归一化形式（`.norm`）按标识符第一次出现的顺序编号，函数里多一个局部变量，后面的编号就全变；v0.8.2→v0.8.3 的 `drainSessionMailbox` 977 行里有 844 行显示为变化，两个 bundle 合计 4239 行，实际上读不了，它只用来判断声明有没有变。`.diff` 是给人读的：对齐时局部变量一律视为 `_`，顶层名字两侧统一写成真名，没有真名的写成新版本里同一声明的短名，所以只因 esbuild 换了局部变量名而不同的行算作未变；打印出来的是代码原文，`old:X` 表示旧版本里在新版本没有对应声明的短名。结构指纹覆盖不到的顶层名字（模块初始化器赋值的未初始化 `var`、import 别名）通过引用它们的未变声明对齐：结构相同的两个声明按相同顺序引用相同的顶层名字，逐个配对，双向一致才采用。代价是只改了"读哪个局部变量"的行会显示为未变；声明本身仍被列为有变化，`.delta.json` 的 `localOnly` 标出不剩任何行级变化的声明，`.old.js` 与 `.new.js` 保留两侧原文。

**影响清单。** `impact.md` 把引用了改动声明的每一处文档位置分为三档，另有第 2c 档与第 4 档两份列表，分别说明如下。第 1 档重读：绑定真名的代码片段落在改动行上（或插入点上），或者新版本里找不到这个片段（全部或部分记号）；片段里没有可定位的记号时按引用整个声明处理。第 2 档核对：引用整个声明，所在段落与改动共有一个有辨识度的记号（字符串、属性名、改动行上的名字；在超过 2% 的段落（至少 15 段）里出现的词不算），或者声明不超过 150 行；片段在新版本里匹配到 3 处以上、其中一处在改动行上的也在这一档。第 3 档略读：片段落在没变的部分，或者长声明的段落与改动没有共同记号；片段引用的代码在新旧两版的声明里都在、只有其中 1–4 个字符的标识符写法不同的，也归这一档，并计为 `respelled`（它所在的行别处改了，或者它匹配多处），由 `retarget_snippets.mjs` 改写法。两条规则再往下调：引用整个声明（`真名 (短名)` 或裸真名）、本来在第 2 档的，如果该声明的改动是 body-only（`doc_acks.mjs` 的声明画像：签名、按真名列出的所引用顶层声明与无名顶层声明数、字符串与数字字面量集合三项都没变，只有函数体的记号序列变了），降到第 3 档并注明；片段引用不动（包括因为没有可定位记号而按整个声明分档的片段），第 1 档的片段引用的正是变了的代码。第 4 档的关键词命中，如果所在段落在 `maps/doc_acks.json` 里有记录、正文的哈希没变、并且它引用的每个声明的记号序列都与记录时相同，也降到第 3 档并注明（`--acks` 指定记录文件，默认 `<maps>/doc_acks.json`；段落改过、记录里没有、或引用的名字在新版本还没承接到，都不降）。两条规则在 v0.8.6→v0.8.7 回放上的数字见 VERIFICATION.md 5.6 节。引用归属哪个 bundle 按文档规则判定：不带前缀的真名，只要 daemon 在新旧任一版本里有这个名字，就指 daemon 的符号（不论它这次变没变），只有 `cli:` 前缀（`cli:main (sat)`、（`cli:main`））才指 cli；只有 cli 有的名字照常落到 cli。原实现在 daemon 的同名声明没有改动时退到 cli，两个 bundle 都有的 `main` 因此被算到 cli 改动了的 `main` 上：v0.8.8→v0.8.9 回放里第 1 档 46 处有 29 处是 daemon `main` 的片段、全部报"snippet found in neither version"，第 2 档 135 处有 96 处是裸 `main`；改正后第 1 档 17、第 2 档 39，这些引用转到第 2c 档（daemon `main` 直接调用的 `createDaemon` 变了），v0.8.3 到 v0.8.7 的四对回放 `impact.md` 逐字节不变（VERIFICATION.md 5.7 节）。任何一处引用都不会被丢掉，分档只决定阅读顺序。前三档看不到两类情况：函数本身没变、但它直接调用的函数变了，由第 2c 档列出（它只看一层，所以论断要同时引用被调用方）；改动的代码没有任何引用，由第 4 档按关键词列出其中一部分。它还列出没有任何文档覆盖的新声明和新增字符串、属性名，`RE-ANCHOR` 名字的候选声明，每个明文变化文件在文档里被提到的位置，以及把受影响的节分成至多 4 个工作组的方案，每一节只属于一个组。第 4 档（`keyword`）补没有引用的情况：一处第一方代码的改动如果没有任何文档引用，就取它改动行与字面量增删里像代码的词（snake_case 或 camelCase、至少 5 个字符、不是 JS 或 Node 内置成员名、出现的段落不超过 2%）和像消息、键名或路径的字符串（至少 8 个字符且含空格或标点），列出含有它们的段落。"第一方"指有真名，或者旧版本的交叉引用里有命名声明引用它（不计模块初始化器），所以第三方库的更新不会把读者引到所有讲 session 的段落。v0.8.4→v0.8.5 的唯一第一方改动（job 工作目录解析，当时没有名字）在第 1 到 3 档和 2c 档都是 0 处，第 4 档列出讲 `cwd_rel` 的 8 个段落，也只有这 8 个。第 2c 档（`callee-changed`）列出被引用的声明没变、但它直接引用的声明改动或被删除的位置，调用关系取自旧版本的 `maps/xref_<bundle>.json`，模块初始化器不算被调用方。它在 `impact.md` 里按所经过的改动被调用方分组，一组只需读一次被调用方的 diff；`change_kind.mjs` 判定每个 diff 的改动种类，被调用方的改动只是增删"成员 = 字面量"赋值（如 `s.CLAUDE_CODE_FORK_SUBAGENT = "0"`）时，这组条目照常列出，但在工作分组里按第 3 档计重。这个判定只说 diff 里是什么，不说调用方观察不到它。

按名字写的引用在升级时基本不需要迁移。`真名 (短名)` 与 `真名/短名` 只有短名会变，由 `retarget_symbols.mjs` 按一个 bundle 两个版本的改名表改写。它改写两种位置：恰好是 `真名 (短名)`（不带 bundle 前缀）的代码 span、任何位置的斜杠对（包括围栏里的）；两种配对都只在旧改名表恰好把这个真名与这个短名配成一对时才改写。所以用 daemon 的改名表运行时，cli 的配对原样保留，即使它的短名碰巧同时也是某个 daemon 符号的短名（两个 bundle 各自独立压缩，这种重合很常见），再用 cli 的改名表加 `--bundle cli` 运行一次改写 cli 的配对；带 bundle 前缀的配对（`cli:main (sat)`）只在 `--bundle` 与前缀一致的那次运行里改写。恰好是一个标识符的代码 span 没有真名可以核对，默认不改写，只把改名表会移动的那些连同文件和行号列出来，由人判断它是引用（改写成 `真名 (短名)`）还是普通单词；`--bare` 恢复旧的改写行为。v0.8.4 升级时这类 span 还会被改写，被改的 8 处里有 5 处不是引用（spine 子命令 `cat`、命令 `ps`、CLAUDE.md 里的一个历史例子），而所有检查都通过了。引号里的代码表达式不动。`代码片段`（`真名`）在该真名当前的声明范围内核对，片段在函数体内挪了位置照样成立。需要人看的只剩"符号消失""短名对不上""片段不在函数里了"，这些正是上游真实的机制变更。只写裸短名不可取：同一个短名可以既是过期名，又是新版本里另一个函数的正确名，任何"旧名换新名"的整体替换都会把本来正确的引用改错。没有真名的代码先用 `name_symbol.mjs` 命名，再引用（cli 的加 `--bundle cli`）。

## 工具一览

| 工具 | 作用 |
|------|------|
| `rebuild.sh` | 整条流水线，见"如何复现"。 |
| `bump.sh` | 升级流程的第 1 步，见"跟随上游升级"；`BUNDLES="cli"` 指定要移动的 bundle，缺省是没有冻结的那些。 |
| `releases.mjs` | 每个 bundle 对齐的版本与冻结规则的唯一读写处：`report <pipeline_report.json> <bundle>`、`target <.pretty-anchor-target> <bundle>`、`stamp <.pretty-anchor-target> <bundle>=<v>…`、`movable`、`frozen <bundle>`、`require-daemon <daemon.js>`。 |
| `check_docs.sh` | 只跑 `rebuild.sh` 的文档引用、行号与附录 B 名单检查，用上一次运行的 `$OUT`，改文档时用；几秒出结果，不写任何东西。 |
| `replay_bump.sh`、`replay_score.mjs` | 升级回放：`replay_bump.sh <vOLD> <vNEW> [--out <目录>] [--fixture <目录>]` 以 OLD 版本提交的 `maps/` 与 `docs/` 为输入对两个出厂包运行 `bump.sh`（缺少的提交记录从 git 导出、缺少的出厂包用 npm 装进 fixture），再跑不写入的 `confirm_reanchor.mjs --json`；`replay_score.mjs --old-maps <目录> --new-maps <目录> --bump <bump 输出目录> [--json <o.json>] [--md <o.md>]` 把产出与 NEW 版本提交的推断表按真名逐个比较，每个名字一个判定（`carried-`、`confirmed-`、`proposed-` 各分对/错，`unresolved`，`gone`），另统计候选排序里真值排第一、前三的个数与平均分差。基线与退步的定义在 VERIFICATION.md 5.1 节。 |
| `split.mjs`、`reassemble.mjs` | 按字节偏移拆包；按 manifest 拼回。 |
| `export_blocks.mjs` | 按源模块分组恢复 `__export` 导出名与入口导出。 |
| `exports_map.mjs` | 压平的导出名视图（`*.exports.json`）；`bump.sh` 用它列导出名的增删。 |
| `build_rename.mjs` | 模块归属检查，生成改名表；`--unmatched <o.json>` 在检查失败时写出失败的块和已知的自研绑定。 |
| `module_owner_hint.mjs` | 模块归属检查失败时的证据：`<unmatched.json> <pretty.js> <node_modules 目录>…`，列出导出了块内全部名字的已安装包（`@openduo/*` 标为自研），以及块导出的声明经 Babel 作用域解析后引用的自研绑定；`bump.sh` 在失败时调用。 |
| `rename.mjs` | 作用域安全、保留排版的顶层改名。 |
| `ast_equiv.mjs` | 证明两个文件的 AST 在改名表之外全等；不给改名表时证明完全相同。 |
| `symbol_index.mjs`、`structural_signature.mjs` | 符号索引；结构签名（内部绑定和对顶层符号的引用归一为位置占位，字面量、属性名与全局名保留）。 |
| `gen_rename_table.mjs`、`extract_functions.mjs` | 生成 `RENAME_TABLE*.md`；生成 `first-party/` 树。 |
| `verify_first_party.mjs` | 可读树的六项检查。 |
| `verify_inferred.mjs` | 推断名检查（`check`）与记录形态基线（`record`）。 |
| `symbol_ids.mjs` | 推断名的持久 ID（`maps/ids_<bundle>.json`，见"人工维护的映射"）：`assign <pretty> <inferred.json> <ids.json> --version v<版本> [--rekey] [--carry 旧名=新名]` 给短名表里还没有 ID 的名字分配 ID（已有 ID 变了时拒绝，`--rekey` 才替换）；`resolve <pretty> <ids.json> <输出 inferred.json> [--order <inferred.json>]` 在一个 bundle 上解析每个 ID，写出短名表，解析不了的逐个给出原因（签名消失、种类不符、孪生体组变化、冲突、已被上游导出）；`check <pretty> <ids.json> <inferred.json>` 解析后与短名表比较，相同才 exit 0（`rebuild.sh` 的 `idsResolve`）。`c:` 区分符依赖被调用方的名字，所以解析是对已知名字集合的不动点迭代，只有在最终名字集合下仍成立的解析才算数。 |
| `name_symbol.mjs` | 登记新推断名：`<bundle.js> <短名> <真名> <子系统>`，或 `--batch <list.tsv\|list.json>`；可加 `--bundle cli`（子系统写 `-`）、`--dry-run`、`--maps <目录>`、`--build <OUT>`（同时更新那次运行的改名表与符号索引，升级中途必须加）、`--allow-unproven`、`--published <报告>`（以公开源码的配对作归属证据）、`--historical <报告>`（以旧版本导出块作证据）。；`--rename` 给本仓库起的推断名换拼写（上游的名字一律拒绝），新名字照常过全部检查、重新判断第一方证据，按真名为键的 `locals_`、`history_`、`changelog_daemon.json` 条目随之改名（v0.9.0 的 `collectGrokToolCallNames` 改为 `resolveGrokToolCallName`，因为新版本只返回一个名字） |
| `match_historical_exports.mjs` | 旧版本导出过、当前不再导出的名字，沿 `history.sh` 的逐版本配对追到当前声明：`[--history <目录>] [--maps <目录>] --out <报告>`；途中有按顺序区分的孪生体、或两个旧名字落到同一声明时拒绝；供 `name_symbol.mjs --historical`。 |
| `name_locals.mjs`、`local_bindings.mjs` | 局部变量名：`apply`（`rebuild.sh` 第 3b 步）、`tasks`（把待命名的局部写成 `$<序号>`，按子系统写任务文件，文件开头是该子系统的词表（已登记真名按动词分组、CHANGELOG 对照用词、protocol 包里与代码共用 token 的类型与字段名，`--changelog`、`--protocol`）和"先写一句 `_describe` 再命名"的说明，每个声明附 `previously:` 与 `protocol:`；`--types <types_daemon.json>` 在声明代码块开头加 checker 已知的局部类型行，见 `type_seed.mjs`）、`record`（读过 `_describe` 不记录，其他 `_` 开头的键拒绝）、`prune`、`rekey`、`rules`（只跑规则层：`rules <file.js> --expect <listing>` 对照 `tools/fixtures/locals_rules.expected.txt`，差异时 exit 1）。规则层十一条：解构（含形参）、rest、`Object.entries`/`.entries()` 的 `[key, value]`、`useX()` 的 `[x, setX]`、成员（含 `?.`、`?? d`、`\|\| d`）、成员链（`x.session.id`→`sessionId`）、`new`、`catch`、`for` 计数器、带动词前缀的 first-party 被调函数与内置调用、带动词前缀的方法名；`local_bindings.mjs` 计算每个局部绑定的序号与 ctx。 |
| `match_published_source.mjs` | 把同作者公开源码包的顶层声明与 bundle 配对：`--src <ts 目录> --package <name@version> [--rename r.json] [--inferred i.json] [--report o.json] [--types <types_daemon.json>] <pretty.js>`；按字面量、属性名、全局名与参数个数打分（`--types` 再按返回类型类别排除候选，见 `type_seed.mjs`），常量在模块初始化器里查找，同文件声明按顺序填补空隙；`--pick <短名>=<名字>` 人工裁定歧义。 |
| `type_seed.mjs` | 类型播种（VERIFICATION.md 第 11 节）：`<daemon.recon.js> <symbols_daemon.json> <published_daemon.json> --protocol <protocol 的 src 目录> --out <types_daemon.json> [--same-name] [--rounds N] [--no-seed]`。在 `.build` 下的临时副本里给 `published_daemon.json` 配对的符号插入 JSDoc `@type {typeof import(...).名字}`（`--same-name` 再加上与 protocol 导出同名同参数个数的推断名），用 TypeScript checker（锁定版本的 `typescript`，`allowJs` 加 `checkJs`）推断每个自研声明的参数、返回与局部绑定的类型，再按轮把调用点实参类型注入被调函数的参数（含嵌套函数），输出按真名与局部序号（附 ctx）组织，无名顶层函数按短名记签名；ctx 是输入文件上的哈希，给 `name_locals.mjs tasks` 用时在它读的 `.build/daemon.recon.top.js` 上生成（在 `daemon.recon.js` 上生成的，已应用局部名附近的绑定 ctx 不同，v0.8.7 上 6406 个里 1141 个）。读取方：`name_locals.mjs tasks --types`（每个待命名局部一行类型，按序号取、按 ctx 核对，ctx 不等的丢弃并在 stderr 上计数）、`name_toplevel.mjs tasks --types`（每个候选一行 `signature:`）、`match_published_source.mjs --types`（返回类型类别作为排除候选的特征，只用 `typed` 的返回，`propagated` 的不用）。产物不提交，不进入任何 gate。 |
| `locate_by_anchor.mjs` | 找出包含某个字符串字面量的顶层声明，并打印它的种类。 |
| `fingerprint_match.mjs`、`remap_inferred.mjs`、`pair_changes.mjs` | 升级时的结构指纹匹配、推断名承接、变更声明配对。 |
| `diff_decls.mjs` | 逐个改动声明输出可读 diff（`.diff`）、位置归一化形式（`.norm`）和字面量增删（`.delta.json`）：`<旧 pretty> <新 pretty> <pairs.json> <输出目录> [旧改名表] [新改名表] [--fp <fp.json>] [--old-label v] [--new-label v]`。 |
| `plaintext_delta.mjs` | 明文变化：`--out <目录> [--pkg <旧包根> <新包根>] [--git <仓库> <旧标签> <新标签>]`。 |
| `impact_report.mjs` | 影响清单：`--bump <bump 输出目录> [--old <目录>] [--new <目录>] [--maps <目录>] [--groups <K>] [--acks <doc_acks.json>] <doc.md…>`，写 `impact.json` 与 `impact.md`；每处引用带 `stability`（所引声明 unchanged / body-only / changed）与 `ack`（所在段落按 `doc_acks.mjs` 的判定）。 |
| `doc_acks.mjs` | 段落确认记录：`record <symbols.json[,…]> --bundle daemon=<pretty> [--bundle cli=<pretty>] --version v<X> [--out maps/doc_acks.json] <doc.md…>` 写入；`check …（同样的索引与 bundle，或 --rename <bundle>=<rename.json>）[--acks …] [--json <o.json>] <doc.md…>` 对照新 bundle 逐段落报 unchanged / body-only / changed / edited / missing / no-ack；`briefs --impact <impact.json> [--units docs/X.md#N,…] [--diff-lines N] [--json <o.json>]` 给 upgrade-docs 的核验 agent 列出每处引用的 diff、确认状态与稳定性。 |
| `check_appendix_sets.mjs` | 附录 B 三份名单与 bundle 的集合比较（`rebuild.sh` 第 10b 步，verdict `appendixSets`）：`--index <symbols_daemon.json> --xref <xref_daemon.json> --bundle <daemon.pretty.js> [--mutate] [--json <o.json>] <AGENT_INTERNALS_ANALYSIS.md>`。 |
| `change_kind.mjs` | 一个可读 diff 的改动种类（`impact_report.mjs` 调用）：每个 hunk 逐记号比较，只差整条"成员 = 字面量"赋值的增删时为 `member-literal-assignments`；局部变量换名、同一模块同一导入换了别名不算改动；对象键与成员名逐字比较。 |
| `doc_sections.mjs` | 把文档按 `## ` 节拆成文件（`split <目录> <doc.md…>`），再拼回（`join <目录>`）；拼回前拒绝拆分后被改过的文档。 |
| `bundle_guard.mjs` | 拒绝与符号索引不符的 bundle。 |
| `pipeline_report.mjs`、`promote.mjs` | 写运行报告（含 sha256）；比较或写入已提交产物。 |
| `anchor_forms.mjs` | 引用写法的唯一定义，各检查器共用。 |
| `verify_citations.mjs`、`check_doc_anchors.mjs`、`check_bare_anchors.mjs` | 文档引用检查，分工见上文。 |
| `mutate_anchor_checks.mjs` | 检查器的变异测试。 |
| `convert_line_citations.mjs` | 把遗留行号引用改写成不带行号的写法：`--index <symbols_daemon.json>[,<symbols_cli.json>] --bundle daemon=<pretty> [--bundle cli=<pretty>] [--write] [--report <o.json>] <doc.md…>`。 |
| `remap_doc_anchors.mjs`、`retarget_docs.mjs`、`retarget_symbols.mjs` | 升级时迁移遗留行号与短名。 |
| `retarget_snippets.mjs` | 升级时按新声明重新推出名字绑定片段里过期的标识符；`--old` 时先对没变的声明逐个记号改写，改过的声明里匹配多处时按旧声明里的序号取；都不成时做非连续匹配（相邻记号之间最多插入 `--gap` 个记号，默认 3；插入比值达到 `--propose` 的对齐在搜索中就放弃，不参与唯一性判断），唯一匹配按插入比值分为写入（低于 `--auto`，默认 0.25）、只打印候选（低于 `--propose`，默认 0.6）；搜索步数用尽或对齐数达到上限（64）都报 `too complex`，不写入。 |
| `align_releases.mjs` | 两个版本全部顶层语句的有序对齐：`<旧 pretty> <新 pretty> <out.json>`，每个旧名字给出新名字和是否锚定；`remap_inferred.mjs --align` 与 `bump.sh` 使用。 |
| `bundle_literals.mjs` | 不在流水线里的 bundle 的字符串与成员名增删：`--old <dist/release> --new <dist/release> --out <目录> <doc.md…>`，列出删掉的字面量在文档里的位置。 |
| `extract_decl.mjs` | 让还原 daemon 的函数可以单独调用：`--pkg <dist/release> <真名…>` 写出 `$PKG/daemon.harness.mjs`（还原 bundle 加一条导出语句和运行相关模块初始化器的 `prepare()`）；不在等价证明内。 |
| `anchor_candidates.mjs` | 给失去锚点的推断名的候选声明打分排序并判定接受或弃权（`impact_report.mjs` 调用）：`<old.pretty.js> <new.pretty.js> <fp.json> [--pairs <pairs.json>] [--align <align.json>] [--abs <x>] [--rel <x>] [--rounds <n>] [--exclude <新短名>,…] [--json <o.json>] <旧短名>[=<候选>,…]…`。调用方、被调用方、字符串三类特征按稀有度 ln(N/df) 加权，每类取加权 Jaccard，按 2:1:2 合成 0 到 1 的分数；已接受的配对（唯一指纹、锚定的语句对齐、改动声明的位置配对）沿调用图传播，接受的名字加入已接受集合后重打分直到不动点；首位至少 `--abs`（默认 0.45）且次优低于首位乘以（1 减 `--rel`，默认 0.15）才接受，同一声明被两个名字选中则都不接受，弃权带原因。`--exclude` 把给定的新声明从所有候选池里排除，用于"真值被上游删除"的模拟（VERIFICATION.md 5.2 节）。 |
| `name_toplevel.mjs` | 列出被命名代码使用的无名顶层声明（`--new` 时只列本版本新增或重写的）。候选按子系统分组、叶子优先（组内被调用的候选排在调用它的候选之前；组按拓扑序排，一个组在持有其被调用候选的所有组之后，组互相调用时净流入调用边最多的组先行，仍印在调用方后面的候选标 `(below, group X)`），每组开头是该子系统的词表（已登记真名按动词分组、CHANGELOG 对照用词、protocol 包里与代码共用 token 的类型与字段名，`--changelog`、`--protocol`），每个候选附使用它的命名代码、它调用的候选（及其在文件里的位置）、字符串、与命名代码共用的无名变量、与它的属性名和字符串共用 token 的已登记名字和 protocol 条目、调用方与被调用方的 CHANGELOG 条目，以及把已知顶层名字全部换上后的函数体（只有候选本身还是短名）。说明要求先写一句功能描述，再给至多 3 个符合该种类拼写、长度受限的候选名（`toplevel.proposals.json`）；`tsv` 子命令取每条的第一个候选生成 `name_symbol.mjs --batch` 用的 TSV（`bump.sh` 打印命令）；`--types <types_daemon.json>` 给 checker 知道参数或返回类型的候选加一行 `signature:`（见 `type_seed.mjs`）。词表、函数体渲染与说明文字在 `naming_context.mjs`，`name_locals.mjs tasks` 与 `naming_bench.mjs` 共用。 `--precheck <OUT>` 先用占位名跑一次 `name_symbol.mjs --dry-run`，无论起什么名字都会被拒的候选不放进任务，只能以 allow-unproven 登记的标出来（`gateVerdicts`）。 |
| `naming_bench.mjs` | 以已知真名为 ground truth 的命名评测。`make <pretty.js> <rename.json> <xref.json> <subsys.json> <outdir> --n N --seed S [--mix 函数,初始化器,常量] [--exclude <file>…]`：按子系统分层随机抽 N 个已命名的 daemon 符号，隐去名字，写出去掉这些名字的改名表与交叉引用（`rename.json`、`xref.json`）、当前格式的任务文件（`toplevel.md`，其他已知名字照常显示）、`answers.json`（打分前不要看；隐去的名字也从 CHANGELOG 条目正文和 protocol 词表里去掉，写完任务后按整词扫描全部答案，有命中则 exit 1）和一份不用模型的规则基线（`rules.proposals.json`：常量取字符串的词、初始化器取最稀有的两个字符串 token、函数取函数体形状给出的动词加最稀有的属性名 token）；`--exclude` 排除真名以子串出现在给定文件里的符号（命名者自己的上下文：`CLAUDE.md`，以及 `docs/*.md`、`reconstruction/*.md`，它们引用了 v0.8.7 几乎全部初始化器与常量，排除后只剩函数可测；汇总行打印每类的池子大小）。`score <answers.json> <proposals.json\|.tsv> [--embed "<cmd>"] [--label <名>] [--skip <短名,…>]`：三层指标，小写去分隔符后的 exact match、子词集合的 Token F1（camelCase/snake_case 拆分，附一张小同义词表与复数归一）、可选的嵌入余弦（外部命令读 JSON 行的词对、逐行打印余弦，给 bge-small 这类模型留的接口）；一条提案最多 3 个候选名，`@1` 取第一个、`@3` 取最好的（人从候选里挑的上限）；按种类、按子系统列表，写 `score.<label>.json` 与 `.md`。 |
| `confirm_reanchor.mjs` | 用只在旧函数体里出现的字符串字面量核对每个 `RE-ANCHOR` 候选，证人定不下的再按"字面量被完整保留并扩充"与"已知调用方的同一调用位置"核实（`--rename-old`、`--rename-new`、`--blocks-new`、`--inferred-new`、`--pairing`），报出种类不一致与挪进初始化器的常量，`--write` 把核实的和 `--accept` 的条目写进升级的推断表（`bump.sh` 调用并打印命令）。 |
| `xref.mjs` | 交叉引用索引（`rebuild.sh` 第 5b 步）：`<pretty.js> <rename.json> <out.json> [--version v]`。引用经 Babel 作用域解析，只计对程序级绑定的引用。 |
| `symbol_card.mjs` | 从 `maps/` 回答"这个符号是什么、谁用它、它用谁、读哪些环境变量、文档哪几节引用它"：`[--build <OUT>] [--body] [--inner] <真名\|短名>`；反向查询 `env:<VAR>`、`log:<前缀>`、`dotted:<a.b>`、`path:<文本>`、`string:<文本>`；`unnamed[:N]` 列出最常被自研代码引用的未命名声明；`uncited[:NN-目录]` 列出没有任何文档引用的符号。 |
| `doc_coverage.mjs`、`doc_cites.mjs` | 文档覆盖报告：每个子系统里没有被任何文档引用的符号、每节引用的不同符号数（升序）、待命名队列；`doc_cites.mjs` 是两者共用的"文档在哪提到这个符号"扫描。 |
| `instrument.mjs`、`closure_names.mjs` | 给 `recon/daemon.recon.js` 做插桩：每个自研顶层函数（`--inner` 时连同它内部的闭包，命名为 `外层>名字`，命名规则在 `closure_names.mjs`，与 xref 的 `inner` 共用）的函数体包进 enter/exit/fail 记录，写 `$DUO_TRACE_FILE`；按文本拼接，不重排版；产物不提交、不在等价证明内。 |
| `trace_report.mjs` | 把 trace 还原成按 `mark` 分段的调用树报告（首次进入顺序、嵌套、耗时、失败）。 |
| `scenarios/run.sh`、`scenarios/lib.sh` | 运行场景：插桩一次，再逐个运行 `scenarios/NN-*.sh`，每个场景在隔离 HOME、独立端口上启动插桩 daemon，用 socket 与只读 TCP 驱动，输出到 `.build/scenarios/<名字>/`；结论记在 `scenarios/findings/`。 |
| `release_pairing.mjs`、`pair_releases.mjs` | 相邻两个发行版的五层配对，每层只接受该层唯一的配对，再把剩下的交给下一层（BinDiff 的逐层下钻顺序）：1 函数体相同且两侧唯一（几个旧声明都匹配同一个新声明时，这个新声明改作孪生体交给第 2 层，不再按遍历顺序给最后一个）；2 孪生体按位置（窗口以已定下的邻居为界：第 1、3 层的配对和本层前几轮定下的孪生体；窗口内唯一的候选得到，几个新孪生体争同一个旧声明时窗口最窄的得到，并列则都不配，每轮重算窗口，反复到不再变化；按位置分不开的，若只有一个未被认领的旧副本的旧调用方映射到新版本后引用它，且别的未定孪生体对这个旧副本没有同样证据，就配给它，同样反复到不再变化；还分不开的再按被调用方：只有一个未被认领的旧副本引用的某个声明，其新对应被它引用，就配给这个旧副本）；3 位置配对（`pair_changes.mjs`）；4 每个窗口内一次全局最小代价指派（代价矩阵收每一对可比的声明而不只是过了阈值的，代价 1 − 相似度，每个声明各一个 dummy 行列、代价为 creation factor `--creation` 的一半，Hungarian 算法求解；于是一删一增合计正好是 creation factor，相似度高于 1 − creation 的配对才会被指派出来。这是借用 git range-diff 的 creation factor 的思路，不同处是 range-diff 每个 dummy 收整个 factor，这里各收一半；默认 0.6 时截止线 0.4 低于 `--min` 0.5，所以它只决定指派里哪些配对占住行与列，不决定哪些被报出来，落在 0.4 与 0.5 之间的配对会被指派出来再按接受规则弃权；把它设到 1 − min 以下才会收紧配对。相似度是特征加权 Jaccard，两侧特征都不足三个时改用 `relaxed_signature.mjs` 的宽松相似度，只有一侧不足时仍比特征），指派出的配对还要过接受规则：达到 `--min`（宽松配对 `--relaxed-min`，默认 0.6）且在所在行与列都领先第二名 `--lead`，或者领先不足但 O 的某个旧调用方经第 1–3 层的配对映射到新版本后引用 A、而行与列里差距在 `--lead` 以内的竞争者都没有这条证据（记 `tieBreak`）；5 把各窗口剩下的声明不限窗口再指派一次（上游挪到别的模块的函数），只用特征相似，阈值 `--moved-min`（默认 0.6）。第 4、5 层接受特征配对 O → A 之后再跑拆分规则：同一次指派里另有一个没被指派的新声明 B，经引用（`decl_features.mjs` 的 `c`）只穿过同一次指派里没被指派的新声明就能到达 A，并且满足两条证据之一，就把 O 改配给 B，A 记为从 O 抽出的新代码（弃权原因写明后继）。调用方证据：O 的某个旧调用方经已定下的配对映射到新版本后引用 B，而这些映射都不引用 A；特征证据：B 的特征不足三个时不适用，B 自身的特征大多来自 O（重合系数至少 0.75），B 连同它到 A 路径上的声明合起来与 O 的相似度比 A 单独高出 `--lead`。调用方证据优先；只有一个候选按调用方证据成立，或按特征证据合并后相似度最高且不并列，才改配。这条规则把第 2 步人工复核里"保留原接口的包装是后继"的判定交给工具（v0.8.8→v0.8.9 的 `isJobScheduleDue`、v0.8.9→v0.8.10 的 `readGlobalUsageTotals`，见 VERIFICATION.md 5.8 节）。窗口内的调用方证据只用第 1–3 层的配对，第一次遇到第 4、5 层的名字就按 bundle 顺序求解整步，结果与询问顺序无关。整步配完后再做两件事：按全部配对只看调用方证据再跑一遍拆分规则（候选须与 O 至少共有一个特征）；对第 4、5 层的配对 O → A，若 O 的旧调用方都有新对应且没有一个引用 A，A 的每个新调用方又都是某个不引用 O 的旧声明的对应，就拒绝这个配对（上游把 O 内联进了调用方，A 是相似的新代码，如 v0.7.1→v0.8.0 的 `isProviderQualifiedModelId`，见 VERIFICATION.md 5.9 节）。函数体相同的两个声明只能由第 2 层配对；第 2 层没有配上的孪生体，若它的每个旧副本都已有别的后继，或引用的声明的新对应它一个也不引用，记为当版新增，否则记 `untraceable`（VERIFICATION.md 5.10 节）。`history_chain.mjs` 与 `bump.sh` 共用；`pair_releases.mjs <旧 pretty> <新 pretty> <fp.json> <pairs.json> <out.json> [--min 0.5] [--lead 0.1] [--creation 0.6] [--relaxed-min 0.6] [--moved-min 0.6]` 写全量的旧 → 新配对（每对记 `how`、`layer`、`score`，第 4、5 层另记 `basis`，拆分规则改配的另记 `split`：抽出的声明、证据种类、合并后的相似度；调用方打破并列的另记 `tieBreak` 与次优分数），`abstained` 列出第 4、5 层看过但没有配对的每个新声明和弃权原因（第二名太近、低于阈值、被指派给别的声明、没有可比候选、调用关系矛盾）；`remap_inferred.mjs --pairing` 据此为每个 RE-ANCHOR 条目打印 PROPOSED（连同层号、依据与分数）并写 `inferred_<bundle>.proposed.json`。 |
| `relaxed_signature.mjs` | 精确结构签名配不上时的两个相似度，都算在与签名相同的归一化 AST 上（压缩器重选的标识符抹成 `_`，成员名、字面量与全局名保留）：一维 Weisfeiler-Lehman 标签多重集（每轮把节点标签与子节点标签的有序列表散列成新标签，默认 2 轮，比较用加权 Jaccard；多重集的 sha256 是宽松哈希）和 NiCad 式归一化记号 LCS 比率（先序标签序列的 2·LCS/(|a|+|b|)，序列上限 2000 个记号）；`relaxedSimilarity()` 取两者平均。库供 `decl_features.mjs`（特征不足三个的函数、类与模块初始化器带 `r` 画像）与 `release_pairing.mjs` 用；命令行 `node tools/relaxed_signature.mjs <a.pretty.js> <b.pretty.js> <a 里的名字> <b 里的名字> [--rounds 2] [--tokens]` 打印两个声明的 wl、lcs、sim、节点数与宽松哈希。 |
| `history.sh`、`decl_features.mjs`、`history_chain.mjs`、`changelog_merge.mjs` | 发行历史：取回并美化每个发行版，相邻版本做指纹匹配、位置配对和特征提取（`decl_features.mjs` 给每个顶层声明记属性名、字符串、数字、全局名、参数个数与位置，特征不足三个的代码声明另带宽松画像 `r`；`c` 记它引用的其他顶层声明，不参与相似度，只供拆分规则判断谁调用谁；输出带 `format: 2`，`history.sh` 遇到没有这个标记的旧缓存会重算），`history_chain.mjs` 逐版本回溯每个当前符号（`--write` 写 `maps/history_daemon.json`）；`changelog_merge.mjs` 把逐版本的 CHANGELOG 配对合并成 `maps/changelog_daemon.json`。 |
| `changelog_tasks.mjs` | CHANGELOG 配对的阅读任务：`tasks` 写出某个版本的 CHANGELOG 原文、发行历史里该版本新出现与有改动的符号（附交叉引用），以及 `changelog_merge.mjs` 格式的骨架文件；`check` 核对填好的文件里每个符号恰好出现一次、置信度合法，再交给 `changelog_merge.mjs --keep` 合并。 |

## 覆盖范围与边界

**只还原 daemon 与 cli，daemon 到 v0.9.1 为止。** v0.10.0 起的 daemon 是 Rust 可执行文件，不在本流水线内，见 `kernel/README.md`。v0.9.0 及以前的包里另外四个 bundle 几乎恢复不出自研真名：`stdio` 只有顶层入口导出；`pi-worker` 与 `channel-acp` 是入口 bundle，自身模块被内联，导出表里只有内联的 zod；`feishu-gateway` 只恢复出一个名字。对一张空改名表做 AST 全等证明不构成证据，所以这四个 bundle 不进入流水线，也就没有任何检查，包括美化等价与无损拆包。`duoduo` 命令实际执行的 cli、daemon、pi-worker 三个 bundle 里，pi-worker（嵌入式 pi 运行时）没有还原，文档里关于 pi 运行时的论断没有可以自动核对的代码证据。

**第三方依赖只识别，不还原。** daemon 的大多数模块是内联的 npm 包（zod、fastify、ws 等），它们有公开源码；本目录只在 `maps/modules_daemon.json` 里逐模块标注，不改写。

**没有名字的内部符号保持短名。** 只有被 `__export` 记录的符号能拿到上游的名字；其余的内部函数、模块初始化器和常量，除了 `maps/inferred_daemon.json` 已经命名的以外，保留压缩短名。它们不影响运行，但文档不能按名字引用它们：daemon 的先用 `name_symbol.mjs` 命名。`convert_line_citations.mjs --report` 列出文档引用到的未命名符号，按命名后能转换的引用数排序。cli 的用 `name_symbol.mjs --bundle cli` 命名，写进 `maps/inferred_cli.json`；cli 没有子系统映射和可读树，所以子系统写 `-`。

**顶层之外的函数没有真名。** 符号索引只收顶层绑定。`createSessionManager` 内部的 `wakeSession`、`startActor` 这类内层函数，在 `recon/` 与 `first-party/` 里的名字由 `name_locals.mjs` 给出，只帮助阅读，不能作为 `真名 (短名)` 引用；`xref_daemon.json` 的 `inner` 按美化 bundle 里的短名列出它们的位置（`symbol_card.mjs --inner`），这些短名每次构建都会变。文档要引用内层函数的行为时，用外层符号绑定的代码片段。

**`first-party/` 的单文件不可独立运行。** 它们引用其他顶层符号，只供阅读；可运行的是 `recon/daemon.recon.js` 整体。声明在共享初始化语句里的常量，其文件装的是整条语句：每个 `GROK_ACP_*` 文件都包含整个 Grok 模块的初始化器。

**实机运行只覆盖部分路径。** AST 全等覆盖全部代码；实机 A/B 对照只跑到不需要真实模型调用的路径。最近一次对照在哪个版本上做、覆盖与未覆盖哪些路径，见 VERIFICATION.md 第 4 节。

配套分析文档见 [`../docs/AGENT_INTERNALS_ANALYSIS.md`](../docs/AGENT_INTERNALS_ANALYSIS.md)（子系统逻辑）与 [`../docs/SOURCE_RECONSTRUCTION.md`](../docs/SOURCE_RECONSTRUCTION.md)（还原方法论）。

## 已知局限与后续优化

流水线现在没有哪一项检查会在没有实际核对任何内容时记为 `pass`，完整证明运行约 1 分钟；留下的工作主要是结构性的。检查方面，promote 只写每个证明类 verdict 都是 `pass` 的运行，版本号从出厂包读取，缺子系统的改名符号让构建失败，推断名的告警单独记为 `warn`，每种引用写法都有检查器负责。速度方面，带 `PKG` 的完整证明运行在 16 核机器上约 1 分钟。结构性的工作有四项：流水线在一次运行里对两个 bundle 反复做全量解析；升级流程仍有几步靠人工；pi-worker 等四个 bundle 不在覆盖范围内，局部函数不能按名字引用；片段与行号检查还没有扩展到 `docs/` 之外。

### 已实现

下表每一行写明一项改进现在保证什么；实测效果除另注明外取自 2026-09-24 在 v0.8.3 上的运行，箭头左边是没有这项改进时的测量值。

| 改进 | 现在保证什么 | 实测效果 |
|------|-------------|----------|
| PROMOTE 预检，候选产物先通过检查（`rebuild.sh`、`promote.mjs`） | 没给 `PKG`、给了 `BEAUTIFIED` 或 `MAPS`、版本号不是 `vX.Y.Z`、文档目标版本不符时，在创建 `$OUT` 之前拒绝；第 8 到 11 步检查候选产物，全部通过才写入，任一检查失败时仓库不变；带 `skipped`、`warn` 或未运行 verdict 的报告不能写入 | 逐项注入 `fail`、`skipped`、`warn`、未运行、非正式版本（`unrecorded`、`v0.9.0-rc.1`、`v1.2.3.4`）、缺哈希，均被拒绝 |
| 报告记录出厂与美化 bundle 的 sha256；`anchorTargetMatches` | 一份记录对应具体的出厂字节；`docs/.pretty-anchor-target` 与 `maps/` 描述不同版本时构建失败 | 已提交报告带两组哈希 |
| 美化输出按版本分目录；`.nvmrc` 固定 Node 主版本，CI 读同一文件 | 不同版本的美化文件不在同一个目录里；本地运行的 Node 主版本与 CI 不同时打印警告 | `$OUT/beautified/<版本>/` |
| 子系统完整性（`extract_functions`、`gen_rename_table`、`verify_first_party`） | 没有子系统条目的改名符号在写任何文件前让构建失败；可读树的文件集合必须等于改名符号集合 | 故障注入见 VERIFICATION.md 8.2 节 |
| `verify_inferred`：告警记为 verdict，按种类检查拼写，函数、模块初始化器、常量三种种类 | 需要复读的形态变化记为 `warn`，promote 拒绝；名字放到种类不符的代码上（例如函数名放到初始化器上）不需要基线就失败 | 变异测试覆盖这些情形（8.1 节） |
| 引用检查（`verify_citations`、`check_doc_anchors`、`check_bare_anchors`） | 不带行号的配对、`真名/短名` 写法、cli 的短名行号引用都有检查器负责；短名按整词匹配；常量片段写出的数字必须在范围内；围栏里的行号只计一次 | 在 `AGENT_INTERNALS_ANALYSIS.md` 上报出 4 处过期引用（均已修正）；对应的变异用例对没有这些规则的检查器全部存活 |
| 结构签名保留属性名与全局名（`structural_signature`） | 只差属性名或全局名的声明（`e => e.sessionId` 与 `e => e.channelId`）签名不同 | daemon 落在碰撞组里的声明 388 → 348；v0.8.2→v0.8.3 指纹唯一配对 2126 → 2170，与旧结果无矛盾 |
| `bump.sh` | 只处理 daemon 与 cli；`PKG_OLD`/`PKG_NEW` 由它自己用锁定版本美化；OLD 必须是 `maps/` 描述的版本；diff 两侧各用自己版本的真名标注；按 promote 能接受的顺序打印后续步骤的命令 | v0.8.2→v0.8.3 回放 exit 0，38 s（VERIFICATION.md 第 5 节） |
| `name_symbol.mjs` | 登记推断名前做完种类、拼写、孪生、撞名、子系统和归属检查，批量登记全部写入或全不写入；`--allow-unproven` 的名字记入 `inferred_daemon.asserted.json`，不作为其他条目的证据 | 故障注入见 VERIFICATION.md 8.2 节 |
| `convert_line_citations.mjs` | 遗留行号可以机械退役：每处改写要求旧引用今天成立、新引用按今后的规则成立，改写后由三个检查器复核，新出现的失败逐行回滚 | 对当天 `docs/` 的 dry run：`AGENT_INTERNALS_ANALYSIS.md` 的遗留行号 1525 → 107，用时约 10 s |
| `retarget_symbols` 按旧改名表核实配对的身份 | `真名 (短名)` 与 `真名/短名`（包括围栏里的斜杠对）只在旧改名表把这个真名与这个短名配成一对时改写，另一个 bundle 的配对不被改动 | 用一份让两个 daemon 符号换短名的合成新改名表处理 `ARCHITECTURE_ANALYSIS.md`（这两个短名在 v0.8.3 上恰好也是 cli 配对里的短名）：被改写的 cli 配对 3 → 0 处 |
| `retarget_symbols` 不再改写单标识符 span，并按 bundle 各运行一次（`--bundle`） | 恰好是一个标识符的代码 span 只列出、不改写；带 `cli:` 前缀的配对由 `--bundle cli` 的那次运行改写 | 在 v0.8.3 的文档上重放 v0.8.3→v0.8.4：被误改的单标识符 span 5 → 0 处（`cat` 两处、`ps`、CLAUDE.md 的两个历史例子）；第二次运行后，过期的 cli 配对 32 → 0 处（升级时这 32 处是手工修正的） |
| 名字绑定片段逐字核对（`anchor_forms.mjs` 的 `snippetVerbatim`） | `代码片段`（`真名`）除了原有的记号、调用头、数字与 `名字 = 数值` 检查，片段本身还必须按原文出现在所绑定的声明里，空白不计；`…` 表示省略，前后各段按顺序出现即可；表格里的 `\|` 按 `|` 读；只含一个带引号字符串的片段可以是更长字符串的一部分。改写过、记错或升级后过期的片段都会被拒绝 | 2026-10-07 在 v0.8.4 上：`docs/` 的 2128 个绑定片段全部成立。在此之前只要一个记号命中片段就成立，v0.8.4 升级时有数百个引用 v0.8.3 局部变量名和短名的片段照样通过。新增两个变异用例（保留字面量但局部变量过期；保留字面量但调用一个过期的全小写短名），在旧规则下存活，在新规则下被拒绝 |
| `check_bare_anchors` 只在需要时解析与遍历 | 输出与完整解析时逐字节相同 | 在 `docs/` 上 5 s → 约 1 s |
| 变异测试并发执行 | 检查器进程并发运行，并发不改变结论（`JOBS=1` 串行） | 108 s → 约 10 s（16 核；`JOBS=1` 串行约 27 s） |
| 合计 | — | 带 `PKG` 的完整证明运行约 2.5 分钟 → 约 1 分钟 |
| 可读 diff（`diff_decls.mjs`） | 改动声明的 diff 不再因局部变量改名而整段变化；结构指纹覆盖不到的顶层名字通过引用它们的未变声明对齐 | v0.8.2→v0.8.3：显示为变化的行 4239 → 318（daemon 4210 → 314 行 50 处，cli 29 → 4 行 2 处）；`drainSessionMailbox` 844 → 61 行 |
| 影响清单（`impact_report.mjs`）与明文变化（`plaintext_delta.mjs`） | 文档里每一处引用了改动代码的地方都被列出并分档；`RE-ANCHOR` 名字附候选声明；出厂包与上游仓库的明文变化附文档中提到它们的位置 | v0.8.2→v0.8.3：2746 处引用中 664 处指向改动声明，分为重读 69、核对 70、略读 525，重读的 50 个不同片段都落在改动的行上；`drainSessionMailbox` 得到的候选声明就是它在 v0.8.3 的位置；明文变化 18 个文件 |
| `RE-ANCHOR` 候选打分（`anchor_candidates.mjs`，`impact_report.mjs` 调用；2026-11-05 起由下面"传播、稀有度加权与接受阈值"一行取代：`CLOSE` 标记与 0 到 5 的分数已不存在，本行只记当时的测量） | 每个失去锚点的推断名都有按调用方、被调用方、字符串三项重合度排序的候选，领先不足 1 分的标为 `CLOSE` | 重放 v0.8.3→v0.8.4 的 47 个名字：第一名与人工确认的选择一致 46 个（按位置配对只有 22 个，另有 18 个没有任何候选）；唯一不一致的是一个被拆成两个的函数，标为 `CLOSE`；同值常量 `IDLE_COMPACT_FIRE_CAP_PER_SWEEP` 按读取它的函数区分开（2.00 对 0.00） |
| 同值常量按读取方区分（`verify_inferred` 的 `judgeTwins`，`name_symbol` 同一规则） | 常量的基线另记读取它的顶层声明的字符串与成员属性名；同值常量不再只能永久告警 | 重放 v0.8.3→v0.8.4：`IDLE_COMPACT_FIRE_CAP_PER_SWEEP` 放在 `Oct` 上通过（原来是永久 `warn`，名字只能删掉），挪到同值的 `kS` 上判失败（0.97 对 0.00）；变异测试新增"同值常量上的名字通过、挪到孪生常量上被推翻"两例 |
| 只查文档的快速检查（`check_docs.sh`） | 用上一次 `rebuild.sh` 留在 `$OUT` 里的索引和美化文件，只跑 `rebuild.sh` 第 9、10 步的引用与行号检查，不写任何东西；`rebuild.sh` 仍是唯一的关卡 | 全部文档约 3 s（带 `PKG` 的完整运行约 2 分钟） |
| 登记名字后增量更新索引（`name_symbol.mjs --build`） | 登记写入 `maps/` 之后，用 `build_rename.mjs` 与 `symbol_index.mjs` 更新那次运行的改名表和符号索引，新名字马上可以引用和检查 | 一次登记约 7 s，之前要再跑一次完整的 `rebuild.sh`；已有条目逐个不变，只多出新名字 |
| 影响清单区分"只需改写法"（`impact_report.mjs` 的 `respelled`） | 引用的代码在两版里都在、只是名字变了的片段不再计入第 1、2 档 | 重放 v0.8.3→v0.8.4：第 1、2 档合计 215 → 109；被移出的 106 条里，`retarget_snippets` 改对 57 条、43 条本来就成立、6 条歧义，没有一条是"无匹配"；代码确实变了的片段仍在第 1、2 档 |
| 影响清单列出被调用方改动的引用（`impact_report.mjs` 的第 2c 档 `callee-changed`） | 被引用的声明没有改动、但它直接引用的声明改动或被删除时，这处引用也被列出，条目写明改动的被调用方和它的 diff；调用关系取自旧版本的 `maps/xref_<bundle>.json`，只看一层，模块初始化器不算被调用方；这一档按第 2 档的权重分进工作组；`--maps` 里没有 xref 文件时不生成这一档，其余结果与原来相同 | 2026-10-08 重放 v0.8.3→v0.8.4（用 v0.8.4 升级开始时的文档）：96 处引用、66 个段落，其中 33 个段落没有第 1 到 3 档的条目。这 33 个段落里有 3 个在 v0.8.4 升级时被人工改写了正文：1 个（`runGapLint` 的区间终点规则）的改写原因正是被调用方 `readGapLintDayEvents` 把"交互事件"从一个类型改成一个类型集合；另 2 个（RPC 表里 `channel.ingress`、`channel.command` 两行）改写的是同一入口新增的 `channel_id` 绑定，与被调用方的改动无关。只看一层的依据：文档引用的 447 个未变声明里，直接调用改动代码的有 12 个；按传递闭包算是 20 个，跟随模块初始化器时是 43 个；不跟随初始化器时多出的 8 个里，6 个经过直接列表里已有的声明到达改动代码，另 2 个经过未命名的代码 |
| 新声明按 bundle 里的位置分组（`diff_decls.mjs` 的 `pureNew<k>`） | 没有旧对应的声明不再合成一个 diff：每段在 bundle 里相邻的新声明一个 diff（模块初始化器处断开），头部列出用到它们的已有声明，改动过的在前 | v0.8.3→v0.8.4：1 个 1123 行的 diff → 8 个（64、17、11、48、1004、12、10、18 行）；1004 行那段是一个整块新增的模块（spine 的查询与渲染），用到它的改动声明是 `deliverExternalSessionNotify` 与 `createDaemon` |
| cli 的推断名（`maps/inferred_cli.json`，`name_symbol.mjs --bundle cli`） | 没有真名的 cli 函数可以登记推断名并按名字引用；`rebuild.sh`、`bump.sh`、`verify_inferred` 原本就按 bundle 处理推断名表，缺的是登记工具 | 首批 14 个名字（重启原因文件的读写、共用重启函数、upgrade、唤醒投递、token 生成与写入、`session notify`、`channel` 命令），INTERNALS 与 ARCHITECTURE 里 4 组原为未证实推测的论断改为 confirmed |
| 名字绑定片段的自动重定向（`retarget_snippets.mjs`） | 升级后片段里过期的局部变量名和短名按新声明重新推出，只在唯一匹配且通过严格核对时改写 | 重放 v0.8.3→v0.8.4：689 个不成立的片段改对 626 个，其中 622 个与 v0.8.4 文档手工改出的写法逐字相同；剩下 63 个是代码确实变了的 |
| 文档分节与升级 workflow（`doc_sections.mjs`、`.claude/workflows/upgrade-docs.js`） | 并行的 agent 各自只改自己那几节的文件，不会互相覆盖；拼回时拒绝拆分后被改过的文档；升级的文档步骤按固定脚本运行，不必每次重写 | 拆分后立即拼回与原文逐字节相同；workflow 的控制流用模拟 agent 跑通（加载分组、分配新节、只在核验发现问题时运行修正）；还没有在真实升级上运行过 |
| `RE-ANCHOR` 候选的传播、稀有度加权与接受阈值（`anchor_candidates.mjs`，`impact_report.mjs` 调用，`confirm_reanchor.mjs` 消费） | 三类特征按 ln(N/df) 加权取加权 Jaccard，已接受的配对（唯一指纹、锚定对齐、位置配对）沿调用图传播并迭代到不动点，首位至少 0.45 且次优低于首位的 0.85 才接受，多对一都不接受，弃权带原因写入 `impact.json`；接受的候选在 `confirm_reanchor.mjs` 里当作配对建议，证人照常核对，证人不确认而配对建议不同时配对建议也核对、确认了就改写它 | 回放 v0.8.3→v0.8.4 与 v0.8.6→v0.8.7（VERIFICATION.md 5.2 节）：人工重定位的 63 个名字真值全部排第一（改前 62），默认阈值接受 61 个、错误 0、弃权 2（两个都把真值排第一），最多 2 轮；真值在场的阈值网格上没有一格接受错误候选，真值被删的模拟里 `ABS` 0.45 接错 2 个（0.25 时 14 个）；v0.8.3→v0.8.4 的 `proposed-wrong` 从 1 降到 0（`isSupportedRuntime`，三个孪生体按调用方分开），`carried-wrong` 仍为 0；`impact_report.mjs` 在 v0.8.6→v0.8.7 上从 5.7 s 增加到 18.0 s |
| RE-ANCHOR 的配对建议（`release_pairing.mjs`、`pair_releases.mjs`，`remap_inferred.mjs --pairing`） | 升级时每个失去结构配对的推断名都附一个按配对得出的新短名建议（最初是三层贪心配对，现在是下一行的五层配对），注明是按位置、孪生体按位置还是特征相似；建议只写入 `.proposed.json`，由人复核后合并，`verify_inferred.mjs` 仍按形态把关 | 重放 v0.8.3→v0.8.4 真实升级时的 489 个推断名：按结构承接 442 个全部与人工结果一致；47 个需要重定位的名字得到 45 个建议，43 个与人工一致，1 个不一致（`isSupportedRuntime`，三个函数体相同的孪生体按位置选错），1 个人工已改名，2 个特征太少没有建议。与 `anchor_candidates.mjs`（当时 46/47，按调用方、被调用方与字符串排序；现版本见"传播、稀有度加权与接受阈值"一行）互补：孪生体靠调用方分辨，重写过的函数靠特征相似 |
| 交叉引用索引与符号卡片（`xref.mjs`、`symbol_card.mjs`、`doc_coverage.mjs`） | "谁读这个环境变量""谁调用它""文档哪节引用它"从一份生成的 JSON 回答，不再 grep 九万行的 bundle；索引随 `rebuild.sh` 生成并随 PROMOTE 提交 | 2026-10-08 在 v0.8.4 上：795 个符号，41 个环境变量、47 个日志前缀、94 个点分名、243 个路径字面量，生成约 2 s；文档覆盖报告：795 个符号中 529 个被某份文档引用，266 个未被引用 |
| 运行场景（`instrument.mjs`、`trace_report.mjs`、`scenarios/`） | §14 的待实测项可以在插桩的重建 daemon 上复现，证据是函数调用序列、RPC 响应和数据目录内容，而不是静态阅读 | 2026-10-08 在 v0.8.4 上 9 个场景（启动、36 个 RPC 方法、void 会话、心跳、去重、遗忘 GC、socket 建 job、重启原因文件、spine 脱敏）：插桩 1590 个函数体（含闭包）；§14.2 第 2、4、5、7 项与 §14.3 第 2、7 项解决或缩小；发现只读 TCP 端口的 `spine.tail` 不脱敏、去重标志不出现在 RPC 结果里、每次派生写两条 `job.spawn` 等文档未写的行为（`scenarios/findings/`） |
| 发行历史与 CHANGELOG 证据（`history.sh`、`history_chain.mjs`、`changelog_merge.mjs`） | 每个符号有首见版本与改动版本；上游 CHANGELOG 对该版的描述附在函数文件头上，是独立于本仓库推断的意图说明 | 49 个发行版（0.2.0 到 0.8.4），795 个符号中 673 个可跟随、122 个特征太少；最近一步与 v0.8.3 的人工改名表重合的 125 个符号全部一致；CHANGELOG 配对 413 个符号（158 high、285 medium），165 个首见符号没有条目描述。已知误差：被大幅重写或从别的函数里抽出的函数，回溯会在重写处停住，首见版本偏晚（例如 `createAgentSdkAdapter`） |
| 逐层下钻的全局指派配对与宽松相似度（`release_pairing.mjs` 第 2、4、5 层，`relaxed_signature.mjs`，`decl_features.mjs` 的 `r`） | 配对不再按 bundle 顺序逐个贪心认领：孪生体层反复到不再变化、争抢时按窗口宽度定夺；特征相似层改为每个窗口一次 Hungarian 指派加行列双向领先规则，特征不足的声明用 Weisfeiler-Lehman 多重集与归一化记号 LCS 的宽松相似度；再加一层不限窗口的指派跟住挪了模块的函数；函数体相同的声明只由孪生体层配对，配不上的记 `untraceable` 而不是记成新增 | 对两侧人工推断表核对（VERIFICATION.md 5.3 节）：v0.8.3→v0.8.4 从 481 一致、1 不一致（`isSupportedRuntime` 的孪生体按位置选错）、2 缺配对变为 481 一致、0 不一致、3 缺配对；v0.8.6→v0.8.7 从 721 一致、11 缺配对变为 723 一致、9 缺配对（新配上 `initInstructionsFingerprintModule` 按宽松相似、`setSessionAliasAndReindex` 按第 5 层；剩下的缺配对全是相邻的孪生体，由 `align_releases.mjs` 在承接时解决）。发行历史 890 个符号的 `untraceable` 从 140 降到 48（21 个数据声明，27 个分不开的孪生体），211 步靠相似配对；与旧实现相比 24 个符号的首见版本改变（17 个换了版本，7 个孪生体变为 `untraceable`），逐个读过的改变里 `createAgentSdkAdapter` 从 0.5.10 追到 0.2.0（README 原记的已知误差），`codexUnavailableReason` 从 0.2.0 改为 `untraceable`（原实现把先被问到的新孪生体配给了唯一候选，现在那个候选归窗口更窄的另一个新孪生体）；复核后孪生体层的窗口改为以已定下的孪生体为界后，`sanitizeDrainRecordSegment` 回到 0.2.0（VERIFICATION.md 5.4 节）。升级回放四对的每个判定计数与基线逐项相同（`carried-wrong` 仍全为 0）；逐名看，v0.8.3→v0.8.4 唯一的 proposed-wrong（`isSupportedRuntime`）从错误的配对建议变为没有建议、退回 `anchor_candidates.mjs` 排序的第一名（仍是错的那个孪生体），v0.8.6→v0.8.7 的 `initInstructionsFingerprintModule` 与 `setSessionAliasAndReindex` 从只有排序候选变为也有配对建议 |
| 按顺序对齐全部顶层语句承接孪生推断名（`align_releases.mjs`，`remap_inferred.mjs --align`） | 函数体有孪生、指纹给不出唯一配对的推断名，按它在相邻语句中的位置承接；与指纹矛盾的不承接，报 `CONFLICT` | v0.8.4→v0.8.5：728 个推断名全部承接，与人工确认的结果相同（此前 31 个 AMBIGUOUS，其中 9 个没有建议，`isModelRuntime` 的首选候选是它的孪生）；在 v0.8.1→v0.8.2、v0.8.2→v0.8.3、v0.8.3→v0.8.4 上，505 个锚定配对的推断名全部与已提交的映射一致，唯一一个不一致的配对未锚定；对齐 daemon 约 12 s |
| 未改声明的片段逐记号改写（`retarget_snippets.mjs --old`） | 声明的归一化记号序列没变时，片段里的标识符取新声明同一位置的记号，不靠模式匹配，不会因片段在声明里出现多次而歧义 | 在 v0.8.4 的文档上重放 v0.8.4→v0.8.5：369 个被驳回的片段全部改写，结果与手工修正后的 v0.8.5 文档逐字节相同（此前 9 个留给人工） |
| 局部变量名的 ctx 第二版（`local_bindings.mjs`，`name_locals.mjs rekey`） | 顶层名字一律写成 `#`、去掉全部空白：给相邻声明命名、格式化器对 `of [e]` 与 `rf[e]` 的不同空格都不再让条目失配；旧方案的条目照样能解析，`rekey` 改写 | v0.8.5 的 6200 个条目在 v0.8.4 的 bundle 上解析：失配的只有 v0.8.4 里还没有名字的 5 个声明的 20 个条目；旧方案下同一次升级失配 1 + 4 个 |
| 拼接一次而不是逐个编辑复制整份 bundle（`name_locals.mjs apply`、`rename.mjs`、`instrument.mjs`） | 输出逐字节不变 | `name_locals apply` 154 s → 4 s，`rename` 26 s → 3 s，`instrument --inner` 18 s → 1 s；带 `PKG` 的 check 模式完整运行约 80 s |
| `xref.mjs` 的归属修正 | 多声明 `var` 语句（模块初始化器）里，嵌在局部 `let x = f()` 下的引用不再记到语句的第一个绑定上丢掉 | v0.8.5：`initJobManagerModule` 多出 6 个引用，其中就有 job 工作目录解析函数；影响清单第 2c 档因此能列出引用 `initJobManagerModule` 的 21 处 |
| 影响清单第 4 档与其余 bundle 的字面量差异（`impact_report.mjs`、`bundle_literals.mjs`） | 没有引用的第一方改动按关键词找到描述它的段落；不在流水线里的 bundle 的字符串与成员名增删进入 `impact.md` | v0.8.4→v0.8.5：第 4 档列出讲 `cwd_rel` 的 8 个段落；feishu-gateway 删掉 `"思考中..."`、`"processCard.thinking"`，新增 `img_key`、`is_folder`，约 6 s |
| `history.sh --build`、`extract_decl.mjs` | 升级中途就能延伸发行历史，一次 promote；文档要核对的单个函数行为可以直接调用还原代码 | v0.8.5 少一次 promote；`resolveJobExecutionWorkspace` 对 `/etc/x`、`../x`、`..x` 的行为约 4 s 复现 |
| 未改声明按 Babel 记号比较（`retarget_snippets.mjs --old`） | 旧的词法正则把整个模板字符串当一个记号，`${...}` 里被 esbuild 换名的局部变量让没变的声明显示为已变；两侧声明改用 `@babel/parser` 的记号，片段按模板拆分；片段在旧声明里出现多次但每处改写结果相同时照样改写；报告保留 `--old` 没有生效的原因 | 在 v0.8.5 的文档上重放 v0.8.5→v0.8.6：787 个被驳回的片段改写 786 个（此前 760 个），全部与手工修正后的 v0.8.6 文档逐字相同，剩下的 1 个引用的正是改了的代码；v0.8.4→v0.8.5 的 369 个仍全部改写、与手工结果相同 |
| 模块归属检查失败时的证据（`build_rename.mjs --unmatched`、`module_owner_hint.mjs`） | 新块的导出名在哪个已安装包里、块的代码是否引用自研绑定，由工具列出，不再手工搜 `node_modules` | v0.8.5→v0.8.6 的新块指向 `cookie@2.0.1`（light-my-request 的依赖），不引用任何自研绑定；去掉 `createMetaSession` 的记录做对照，它被列出引用 48 个自研绑定；约 14 s |
| 第 2c 档按被调用方折叠与按改动种类计重（`impact_report.mjs`、`change_kind.mjs`） | 经同一个改动被调用方的条目合成一组，一组读一次 diff；被调用方只增删字面量成员赋值时这组按第 3 档计重，条目照常列出 | v0.8.5→v0.8.6：467 条全部经 `createAgentSdkAdapter`，四个工作组的权重从约 315 降到约 88，第 1–3 档不变；46 个 diff 里只有它被判为字面量赋值，v0.8.4→v0.8.5 的 6 个 diff（含 `resolveJobExecutionWorkspace`）都判为代码改动 |
| RE-ANCHOR 的证据核对（`confirm_reanchor.mjs`，`bump.sh` 调用） | 每个候选附"证人"：只在旧声明里出现的字符串字面量（6 个字符以上）落到新版本的哪个声明；种类不一致、旧常量的字面量被挪进模块初始化器（名字要去掉，改经初始化器引用）都单独报出；没有证人的打印两侧函数体；`--write` 只写入核实过的条目和人逐个 `--accept` 的条目，撞键或撞真名时什么都不写 | 重放 v0.8.6→v0.8.7 的 34 个名字：证人核实 20 个，13 个没有证人（人读函数体后全部接受），cli 的 `CLI_DAEMON_TOKEN_ENV_KEY` 报为挪进初始化器，没有矛盾；`--write` 加 13 个 `--accept` 得到的推断表与人工复核提交的逐条相同 |
| RE-ANCHOR 的扩充字面量与调用位置证据（`confirm_reanchor.mjs`） | 证人定不下的名字：旧常量的字面量被唯一一个新常量完整保留并扩充，记为 `confirmed (literal extended)`；已知对应关系的调用方在新版本同一调用位置调用的声明，种类与参数个数相同、打分器没有接受别的声明时记为 `confirmed (call site)`，逐轮传播；都由 `--write` 写入 | VERIFICATION.md 5.12 节：自动核实 v0.8.6→v0.8.7 从 18 到 24、v0.8.10→v0.9.0 从 25 到 41，`confirmed-wrong` 为 0，v0.8.10→v0.9.0 的 2 个 `proposed-wrong` 消失；第一版没有参数个数与打分器两条限制时在 v0.8.6→v0.8.7 出现 1 个错误（新包装占了原调用位置） |
| 改动声明里的多处匹配按序号取（`retarget_snippets.mjs` 的 `byOrdinal`） | 模式在改动过的声明里匹配多处时，同一模式在旧声明里也跑一遍；两边次数相同、片段原文是旧声明的第 k 处时，取新声明的第 k 处，迁移过的顶层短名必须对得上 | 在 v0.8.6 的文档上重放 v0.8.6→v0.8.7：860 个被驳回的片段改写 800 → 835 个，歧义 37 → 1；按序号改写的 36 个里 30 个与手工修正相同，另 6 个是手工取了第一处匹配、而旧片段引用的是第二处，已按序号改正 |
| 局部变量命名任务附旧名（`name_locals.mjs tasks`） | 任务文件开头写明命名规则和答案格式，每个声明附 `previously:`：附近代码改动后失效的条目原来的名字，供命名时沿用 | v0.8.7 两个命名子代理之一没有打开 `locals_daemon.json`，全部从头命名；同一次升级重新生成的任务里 27 个声明带 `previously:` |
| 顶层代码的命名任务（`name_toplevel.mjs`） | 升级留下的无名新代码一次列全，一轮命名填 TSV，`name_symbol.mjs --dry-run` 逐条过同样的检查，再由人抽查函数体很短的条目 | v0.8.7：40 个候选，命名子代理提出 33 个，原样通过 23 个，读过函数体后 `--allow-unproven` 4 个；抽查改正 2 个只有三行函数体、子代理靠猜的名字，任务文件因此加了"共用变量"一行（`FU: also used by moveSessionDirToArchive`） |
| 已发布源码改名（`name_symbol.mjs --published` 处理 `conflict`） | 上游已发布源码里对应声明的名字与本仓库的推断名不同时，换成上游的写法；改名时 `locals_`、`history_`、`changelog_<bundle>.json` 里按真名为键的条目一起移动 | `@openduo/protocol` 0.8.6 的 `main-session.ts`：`classifySessionKeyKind`→`classifySessionKey`、`isMainAliasedChannelSession`→`isMainSessionCandidate`、`resolveMainSessionHolder`→`resolveMainSession`，三项得分都是 1，领先第二名分别为 0.19、0.53、0.50（`classifySessionKey` 的第二名是另一个按前缀分类的函数，0.81） |
| CHANGELOG 对照的增量合并（`changelog_merge.mjs --keep`） | 逐版本对照文件放在 `.build` 下，换一次会话就没了；`--keep` 让目录里没有对照文件的版本沿用已提交映射里的条目，升级时只需写新版本的那一份 | v0.8.7：先由映射反推出 30 个旧版本的对照文件再合并，与原映射逐字节相同（只差一处按旧名记的条目，见下）；只给 0.8.5–0.8.7 三份新文件加 `--keep` 合并，结果与全量合并逐条相同。顺带修正：改名时 `changelog_<bundle>.json` 的 `unexplained` 列表也随之改名（此前 `classifySessionKeyKind` 留在列表里） |
| 类型播种（`type_seed.mjs`，三个 `--types` 读取方） | 命名任务里每个待命名局部附 TypeScript checker 推出的类型，protocol 的类型别名（`SessionSetAliasParams`、`MainSessionResolution`）直接出现在任务文件里；`.d.ts` 覆盖对 bundle 自己的声明无效，用临时副本里的 JSDoc 标签代替 | v0.8.7：只播种 43 个 protocol 签名时局部绑定有类型的比例 30.2%→30.6%（checker 不收窄 `any` 根的属性访问）；加上沿调用图注入参数类型（4 轮，含嵌套函数）后 30.2%→43.1%，参数 3.9%→42.2%，带 protocol 别名的局部 0→65；`name_locals.mjs tasks --types` 为 104 个待命名局部中的 71 个打印类型；`match_published_source.mjs --types` 只用 `typed` 的返回类别，盲配排除 898 个、给改名表排除 1519 个候选，verdict 与最佳候选无一改变，被排除的只有 3 个次优候选（VERIFICATION.md 第 11 节） |
| 每次运行末尾打印全部 verdict（`rebuild.sh`） | `FAILED` 之前一行列出多少项 pass、不是 pass 的逐项写出，不必再打开 `pipeline_report.json` | 输出多一行 |
| 升级回放打分（`replay_bump.sh`、`replay_score.mjs`） | 每个升级工具原来各有一次性的回放脚本，数字改了工具就无法重测；现在一条命令在任一对相邻发行版上回放 `bump.sh`，按真名与人工复核的推断表比较，每个名字一个判定 | 2026-11-05 在 v0.8.3→v0.8.4、v0.8.4→v0.8.5、v0.8.5→v0.8.6、v0.8.6→v0.8.7 上：承接错误 0，人工重定位的 63 个名字自动候选 62 个一致（唯一不一致仍是 `isSupportedRuntime` 的孪生体），`unresolved` 0；各对数字见 VERIFICATION.md 5.1 节 |
| 命名评测与重做的命名交接（`naming_bench.mjs`、`name_toplevel.mjs`、`name_locals.mjs tasks`、`naming_context.mjs`） | 任何命名方案先在隐去真名的 60 个 daemon 符号上打分再采用；顶层任务叶子优先、按子系统分组、附词表、函数体换上已知名字、先描述再给 3 个候选名；局部任务附同一词表；规则层多六条 | v0.8.7 上 60 个符号（40 函数、10 模块初始化器、10 常量，seed 87，排除 `CLAUDE.md` 里出现的名字），同一命名者先后用旧格式（A）与新格式（B）命名，两半对调先后顺序；B 的任务文件经 CHANGELOG 用词一行泄露了 5 个答案（`make` 已改为把隐去的名字从条目正文里一并去掉并在写完任务后整词扫描），去掉这 5 个后的 55 个：A exact@1 27.3%、Token F1@1 0.677；B exact@1 34.5%、F1@1 0.725、exact@3 56.4%、F1@3 0.856；只看各自先做的一半，A 22.2%/0.665（27 个），B 32.1%/0.688（@3 60.7%/0.854，28 个）；规则基线 exact 0、F1 0.231。绝对数字是上限：60 个答案里 43 个以整词出现在 `docs/` 里，命名者是否读过没有记录，A 与 B 之差才是测得的量。局部规则层单独（空 `locals_daemon.json`）命名 6406 个局部中的 1273→1576 个，`ast_equiv.mjs --locals` 证明等价；带已提交映射时多命名 1 个、3 个由成员规则改为成员链规则。数字与限制见 VERIFICATION.md 第 10 节 |

### 未实现

| 改进 | 收益 | 成本 | 风险 |
|------|------|------|------|
| 单次解析 + 共享声明表：一次带 `PKG` 的完整运行对 bundle 做 73 次 Babel 全量解析（用解析计数钩子实测：`check_bare_anchors` 26 次，大部分在变异测试里；`verify_inferred` 14 次；`ast_equiv` 与 `check_doc_anchors` 各 8 次）；十余个工具各自实现一遍顶层声明遍历（`grep -n 'program.body' tools/*.mjs`）。改由 `symbol_index` 一次输出声明表（名字、种类、行、结束行、参数个数、签名、所在初始化器），其他工具读它。 | 变异测试里每个 `check_bare_anchors` 进程不再为第三方判定解析 daemon（每次约 0.5 s、峰值约 290 MB，16 核并发时总峰值约 4 GB）；各工具对"顶层声明""声明行"只有一种约定 | 中 | 低：promote 要求产物逐字节一致，改错会被发现 |
| 抽出共享逻辑：块到模块的分类在 `build_rename`（取最吻合的记录，歧义即失败）与 `check_bare_anchors`（任一第三方记录匹配即算）规则不同；代码 span 正则在 `retarget_docs`、`retarget_symbols` 各有一份；导出调用判定在 `export_blocks`、`exports_map` 各有一份，`bump.sh` 仍用 `exports_map` 计算导出名增删；行号二分查找有多份 | 同一规则只有一处定义 | 小 | 低 |
| 升级全自动化：按报告的 `package` 自行获取并美化 OLD，核对它复现已提交的 `sha256.pretty`；由 `fingerprint_match` 的结果生成 `retarget_symbols --migration` 映射，让文档里的裸短名也能迁移（它的输出是 `{matched:{old:{new,hash}}}`，不是 `{old:new}`） | 升级的人工步骤减少；裸短名不再在升级后静默指向别的函数 | 中 | 低：建议仍要人工复核，`verify_inferred` 仍然把关 |
| pi-worker、stdio、channel-acp、feishu-gateway 的"只证明"模式（美化等价、无损拆包、语法检查、不改名的声明索引），并在引用前缀里加入 `pi-worker`（`anchor_forms.mjs` 目前只接受 daemon、cli、stdio） | 出厂的每个 bundle 都有美化等价证明；关于 pi 运行时的论断可以写成可检查的引用 | 中 | 低 |
| 局部函数按名字引用：把 `name_locals.mjs` 给内层函数的名字与 xref 的 `inner` 一起编进符号索引，以"外层>内层"为键 | `wakeSession` 这类内层函数可以写成受检查的引用（现在它们的名字只帮助阅读，`inner` 只记短名） | 中 | 中：引用检查要接受嵌套键，内层名字来自 LLM，需要单独的复核规则 |
| cli 的子系统映射与可读树 | cli 的内部函数也有按子系统拆开的可读文件 | 中 | 低 |
| 推断名改以"结构签名 + 锚点字面量"为键，不再以短名为键 | 多数推断名在升级时自动承接，不需要短名重映射 | 大 | 中：签名碰撞组里的声明要靠锚点区分 |
| `first-party/` 按常量抽取：共享初始化语句里的常量只抽出自己的声明符 | 读者看到的是常量本身，而不是整个模块初始化器 | 小到中 | 低：`verify_first_party` 的"正文等于完整声明"规则要改为按声明符比较 |
| 行号与片段检查扩展到 `CLAUDE.md` 与 `reconstruction/*.md`，行号上限改按路径作键（按文件名作键时 `docs/README.md` 与 `reconstruction/README.md` 会冲突） | 这些文件里的片段与行号示例也被检查（`verify_citations` 已经扫描它们） | 小 | 低 |
| 报告记录 npm 的 `dist.integrity` | 结果绑定到 registry 发布的 tarball，而不只是解包后的文件 | 小 | 低 |
| `retarget_symbols` 改写不在反引号里的 `真名 (短名)` | 正文、表格、图里的配对在升级时也能自动更新（`verify_citations` 已检查它们） | 小 | 低到中：要和普通的括号文字区分开 |
| `retarget_docs --stamp` 固定写到 `docs/.pretty-anchor-target`（现在写到第一个文档参数所在的目录） | 第一个参数不在 `docs/` 下时不会写错位置 | 小 | 低 |
| 只给 `BEAUTIFIED` 的运行，在美化哈希等于已提交的 `sha256.pretty` 时采用已提交的版本号 | 快速的本地运行也能得到真正的 `committedInSync` 结论（现在是 `unverified`） | 小 | 低 |
| CI 把 `inferredNames=warn` 当作失败 | 告警在 PR 上就能看到，而不是到 promote 时才出现（现在 `warn` 不让构建失败） | 小 | 中：上游的真实改写也会让 CI 变红，直到复读并 `record` |
| 常量写入检查覆盖经由调用的写入（`X.push(…)`、`Object.assign(X, …)`），并在每次运行复查常量是否被重新赋值 | 被当作常量命名的可变状态能被发现（现在只在登记时查直接赋值） | 中 | 低 |
| 报告记录"未命名的自研顶层符号"数量，并设只减不增的上限 | 命名进度可见，新增的未命名符号有信号 | 小到中 | 低：归属判定沿用 `name_symbol` 的证据规则 |
| CI：用 `npm pack` 取包代替完整安装；证明与文档检查拆成并行 job；actions 升到最新大版本（现在是 v5，已有 v7） | CI 更快；消除弃用警告 | 小 | 低 |

### 其余未决事项

- 2026-09-24 对 `docs/` 运行 `convert_line_citations.mjs --report`，按"命名后能转换多少处"排序的未命名符号全部是 cli 符号，要等 cli 有推断名映射（见"未实现"表）。daemon 一侧还转换不了的遗留引用分两类。一类落在 `name_symbol.mjs` 按规则不能命名的代码上（在模块初始化器里赋值的变量与类、模块顶层语句），要改写成经由可命名符号的引用，例如引用赋值它的初始化器；另一类是写法本身不能机械转换：括号里在行号之外还带正文、片段里没有可严格检查的记号、片段跨了多个声明。两类都由报告按原因逐条列出，只能人工改写。
- `name_symbol.mjs` 的归属判定依赖 esbuild lazy-init 包装器划出的模块边界；第一个包装器之前的运行时辅助代码和最后一个包装器之后的入口模块没有边界，只能逐语句判定。没有引用证据的名字只能以 `--allow-unproven` 登记，它们的归属只有登记时的人工判断，没有机器证据；这些名字记在 `maps/inferred_daemon.asserted.json`。
- 推断名越多，互换检测误报的可能性越大。初始化器的 RIVAL 规则只在 v0.8.2→v0.8.3 回放中的 23 对初始化器上验证过，其间它们的常量都没有变化；映射里现有的初始化器名字还没有经历过一次升级。上游大幅改写某个已命名的模块时，这条规则可能判为失败，需要复读后重新 `record`。
- 形状完全相同的两个初始化器只会触发告警：`name_symbol.mjs` 登记时拒绝它们，但手改映射或某次发布碰巧产生同形初始化器时，CI 仍是绿的，只有 promote 会拒绝。
- `convert_line_citations.mjs` 回滚改写所依赖的是三个检查器当前的输出格式；格式一旦变化，它会以 exit 2 拒绝写入，而不是写入未经验证的结果。
