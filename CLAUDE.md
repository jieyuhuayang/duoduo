# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repository actually is

This is **not** the source of the `duoduo` runtime. Two layers live here:

1. **Upstream `openduo/duoduo` GitHub scaffold** (tracked in git, merged from `upstream/main`): `README.md`, `CHANGELOG.md`, `skills/` (host-mode ops skills), `subconscious/` (partition prompt scaffold), `contrib/` (dashboard helpers), `assets/`. Upstream publishes **no runtime source**. Its license (FSL-1.1-Apache-2.0 with the agent addendum in `LICENSE.agents.yaml`) allows de-minifying, decompiling and analysing every published version and sharing patches, and forbids only competing commercial use; that is the licensing basis for the work here. Do not edit this layer except by merging upstream.
2. **Local reverse-engineering and analysis work**: `docs/` (analysis) and `reconstruction/` (evidence and the tooling that produces and checks it). "Analyze duoduo's logic" or "restore the source" means work in this layer.

**At v0.10.0 upstream replaced the JavaScript daemon with a Rust executable** (`duoduo-kernel`, in the npm package `@openduo/duoduo-kernel-<platform>`); `dist/release/daemon.js` is now only a launcher. The repository therefore tracks three programs, each with its own release and its own kind of evidence. Never blend them:

| Program | Release here | Evidence | What it proves |
|---|---|---|---|
| JavaScript daemon | **frozen at v0.9.1**, the last one | `reconstruction/recon`, `first-party`, `maps` | the reconstruction is the shipped program (identical AST modulo renames) |
| cli (JavaScript) | moves with upstream | the same pipeline; recon file not committed | the same |
| Rust kernel | index **held at v0.10.0**: from v0.10.1 the published binary has no symbols, and `index.mjs` refuses it; behaviour measured up to v0.10.1 | `reconstruction/kernel/`: an index extracted from the binary, and scenarios that run it | that a function exists, holds a string, calls another; what it did in a scenario. **Nothing is reconstructed or proven equivalent; never write that it is** |

The releases are recorded in `reconstruction/maps/pipeline_report.json` (`packages.daemon`, `packages.cli`), `docs/.pretty-anchor-target` (one line per bundle) and `reconstruction/kernel/maps/kernel_release.json`. There is no build in the usual sense: the "build" is `reconstruction/tools/rebuild.sh`, a chain of proofs, and the "tests" are its gates plus `reconstruction/kernel/check.sh`.

"Kernel" has two meanings upstream: the executable, and the directory `~/aladuo` (`kernel_dir`) with prompts, config and memory. The docs write 内核 for the executable and 内核目录 or kernel 目录 for the directory.

## Repository map

Docs (`docs/README.md` is the reading map and the maintainers' conventions; read it first when you change a doc):

- `docs/RUST_KERNEL_ANALYSIS.md` (KERNEL) — the evidence document for the **v0.10.0** daemon: what each subsystem does, what is the same as v0.9.1, what changed, what got worse. Sections 1–13 match INTERNALS by number; 14 is the operator console, 15 what is unproven, 16 what running v0.10.1 showed (scenarios and CHANGELOG only, no function-level evidence), Appendix A event types and RPC methods, Appendix B the map to INTERNALS sections and scenarios. A rule that did not change is referenced, not repeated.
- `docs/AGENT_INTERNALS_ANALYSIS.md` (INTERNALS) — the evidence document for the **v0.9.1** daemon, with the code behind every mechanism in sections 1–14 (1 端到端路径, 2 系统提示装配, 3 引擎, 4 自操作工具, 5 事件日志, 6 网关与控制面, 7 Drain 与 turn 控制, 8 会话 actor、锁与并发池, 9 渠道适配器, 10 job 调度, 11 心跳与后台分区, 12 记忆系统, 13 指令指纹与改动生效, 14 未证实与待实测). Change it only to correct an error or add a new v0.9.1 measurement; v0.10.0 facts go to KERNEL. These sections and the `NN-` directories of `first-party/` group the same symbols independently. Appendix A links `reconstruction/maps/RENAME_TABLE.md`, Appendix B lists event types and RPC methods.
- `docs/ARCHITECTURE_ANALYSIS.md` — deployment and operations for v0.10.1: package and platforms, install, which env var or config file lives where and who reads it, the two directories and the writer lock, listeners, commands, restart, the upgrade checklist (§5.3), troubleshooting (§5.8), channel adapters, live-daemon measurements (§7, each labelled with its release), risks. Mechanism evidence stays in KERNEL.
- `docs/DUODUO_FRAMEWORK_GUIDE.md` (GUIDE) — the product-manager entry point, written for a reader who only knows what an LLM is. **No anchors and no short names, on purpose**; Appendix C maps each section to the evidence documents, Appendix D lists the upstream changes it absorbed.
- `docs/SOURCE_RECONSTRUCTION.md` — why the reconstruction is credible, how doc citations are checked, and what the kernel method can and cannot show (§7).
- `docs/AGENT_FRAMEWORKS_COMPARISON.md` (duoduo vs hermes-agent vs pi) and `docs/DUODUO_VS_BOTMUX.md` — comparisons; their duoduo facts rest on the docs above.
- `docs/RECONSTRUCTION_EFFICIENCY_RESEARCH.md` — a research record on improving the reconstruction, not an analysis of duoduo. No code citations.

Reconstruction, JavaScript (`reconstruction/README.md` is the full reference: artifacts, maps, the bump procedure, the tool table; `reconstruction/VERIFICATION.md` is the evidence log per proof):

- `recon/daemon.recon.js` — runnable reconstructed v0.9.1 daemon, identical AST to the shipped bundle modulo the rename map (first-party top-level symbols, plus the parameters and locals inside them), compared binding by binding. Outside the proof: code that reads a function's own name and the one direct `eval()` in vendored gray-matter. The cli counterpart is not committed (`.build/cli.recon.js`).
- `first-party/<NN-subsystem>/<realName>.js` — one file per renamed daemon symbol, generated, read-only, not runnable. Headers give the short name, declaration line, `// name:` (upstream / INFERRED / published source / historical export), `// since:`, `// locals:`, and any CHANGELOG pairing.
- `maps/` — generated indexes plus a few hand-maintained maps (below). `pipeline_report.json` is the authoritative record of a run (releases, counts, verdicts, sha256): cite it, never copy its numbers into prose. `symbols_<bundle>.json` is the authority for "where is symbol X"; `xref_<bundle>.json` is the cross-reference index, queried through `tools/symbol_card.mjs`.
- `scenarios/` — experiments on the instrumented reconstructed daemon (v0.9.1 and earlier), for claims that need a call tree; conclusions in `scenarios/findings/`.
- `tools/` — the Babel-based pipeline. `tools/releases.mjs` is the one place that reads or writes per-bundle releases and holds the freeze rule.
- `.claude/workflows/upgrade-docs.js` — the saved multi-agent workflow for the doc step of a cli bump (the `upgrade-docs` skill wraps it).

Kernel (`reconstruction/kernel/README.md` is the full reference): `card.mjs` (query), `index.mjs` (extract), `diff.mjs` (compare releases), `verify_citations.mjs` (check docs), `check.sh` (everything), `maps/` (generated: `kernel_symbols.json`, `kernel_release.json`, `documents/` with the embedded policies and prompts), `scenarios/` (numbered `NN-name.mjs`; `run.mjs` drives the shipped kernel and the shipped v0.9.1 daemon with the same steps and writes the differences).

Hand-maintained JavaScript maps. Everything else in `maps/` is generated and enters the repo only through `PROMOTE=1`. Write these with the tool named, not by hand (except `modules_`):

| Map | What it holds | Written by |
|---|---|---|
| `modules_<bundle>.json` | per esbuild `__export` block (= one source module): first-party or vendored, by marker export names | hand, one decision per new upstream module |
| `inferred_<bundle>.json` | our names for unnamed code (functions, `init<Name>Module` initialisers, UPPER_SNAKE constants), keyed by mangled name; derived from `ids_<bundle>.json`, and the gate `<bundle>.idsResolve` checks that | `name_symbol.mjs`; in a bump `symbol_ids.mjs resolve` |
| `ids_<bundle>.json` | the persistent id of each inferred name (kind plus a hash of the structural signature, with a disambiguator for twins), keyed by real name, so it survives re-mangling | `symbol_ids.mjs assign`, `name_symbol.mjs` on registration |
| `inferred_<bundle>.shape.json` | the reviewed shape of each inferred name, compared at every rebuild | `verify_inferred.mjs record` after review |
| `inferred_<bundle>.asserted.json` | names registered with `--allow-unproven`; never evidence for a later registration | `name_symbol.mjs` |
| `subsys_`, `locals_`, `history_`, `changelog_`, `published_`, `historical_daemon.json` | daemon only, so frozen with it: subsystem directory, local names, first release of each symbol, CHANGELOG pairing, names confirmed as upstream's | see `reconstruction/README.md` 人工维护的映射; needed only to correct a v0.9.1 name |
| `bare_anchor_baseline.json` | per-doc ceilings on legacy line numbers; may only fall | `check_bare_anchors.mjs --write-baseline` |
| `doc_acks.json` | per paragraph with JavaScript citations: text hash, cited symbols, a profile of each cited declaration, the release it was read against; `impact_report.mjs` uses it to skip paragraphs whose code did not change | `doc_acks.mjs record`, last step after any doc edit |

The cli has no first-party tree, so no subsystem or locals map.

## Check whether upstream has anything new (run this first)

A sync check against **unfetched** refs compares against the past. In an ephemeral container or a scheduled run, `origin/main` on disk can be many commits stale and still look self-consistent, and the local branch can lag `origin/main` too. Fetch first, always:

```bash
git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/openduo/duoduo.git
git fetch --all --prune --tags
git status -sb | head -1                        # 0) is the local branch behind origin? fast-forward before working
grep '^cli ' docs/.pretty-anchor-target         # 1a) release the cli is reconstructed to (the `daemon` line stays v0.9.1)
node -p '"kernel v"+require("./reconstruction/kernel/maps/kernel_release.json").version'   # 1b) release the kernel is indexed at
git describe --tags --abbrev=0 upstream/main    # 2) latest upstream release tag
npm view @openduo/duoduo version                # 3) latest published runtime (the thing analysed)
git merge-base --is-ancestor upstream/main origin/main   # 4) has upstream fully landed in main?
git log origin/main..upstream/main --oneline    # 4b) if (4) is false: exactly what is missing
```

**Decision rule**: (4) true **and** (1a), (1b), (2), (3) name the same release ⇒ nothing to do; stop and say so. The daemon line is never part of the comparison: it reads `v0.9.1` for good, and that is not a delta. While upstream ships a stripped kernel (`nm` lists no `duoduo_kernel` function), (1b) stays v0.10.0 and is not a delta either: the owner decided on 2026-12-31 to move the cli alone and to record the new kernel's measured behaviour in KERNEL §16. Check with `nm` on every release; once symbols are back, the kernel section below applies again. Any other disagreement is real: merge, bump the cli, bump the kernel, update `docs/`. (4) answers "is there new upstream work"; (2)/(3) answer "which release to retarget to". A tag can lag the branch tip, so a matching tag never replaces the ancestry check.

**"Did this work already land?" is answered by ancestry, never by PR metadata.** A PR shows `merged:false, state:closed` whenever its content reached the base by a direct push or local merge, which is normal here. Only `git merge-base --is-ancestor <commit> origin/main` against a freshly fetched ref settles it. A report sent out of band (push notification, issue, PR comment) may contain only claims verified in that same run against fresh refs.

## Core discipline: evidence must stay provable

**JavaScript.** The reconstruction is a chain of **semantics-preserving** transforms (beautify → byte-lossless de-bundle → scope-safe rename), never a hand-rewrite. **Never hand-edit `recon/`, `first-party/`, the generated `maps/` or `kernel/maps/`**: they are compared with what the tools generate. Real names come from esbuild's `__export` helper and are authoritative; inferred names are flagged in `RENAME_TABLE.md`, and an imprecise one never affects behaviour because renaming is scope-safe. The gates `rebuild.sh` runs, each a verdict in `pipeline_report.json`:

- **Lossless split** (`<bundle>.lossless`), **beautify fidelity** (`<bundle>.beautifyEquivalent`, needs the shipped package), **syntax** and **rename equivalence** (`<bundle>.syntax`, `<bundle>.astEquivalent`: identical ASTs, identifiers compared by resolved binding).
- **Inferred names** (`<bundle>.inferredNames`): `verify_inferred.mjs check`, the only gate that catches a mis-anchored inferred name. Exit 0 pass, 1 fail, 3 warn (shape changed: re-read the body, then `record`). **Persistent ids** (`<bundle>.idsResolve`) and **local names** (`daemon.localNames`) beside it.
- **Committed = generated** (`committedInSync`, `anchorTargetMatches`): judged per bundle. A stale daemon artifact fails even while the cli is being retargeted, and a frozen bundle stamped later than its freeze release fails. `retarget-pending` means a bump in progress, `unverified` a run without package versions.
- **First-party tree** (`firstPartyTree`), **citations and anchors** (`citations`, `lineAnchors`), **appendix sets** (`appendixSets`: INTERNALS Appendix B equals the sets derived from the v0.9.1 bundle), and **`anchorCheckers`**, a mutation test that the checkers catch injected errors.

`PROMOTE=1` is the only way generated JavaScript artifacts enter the repo, and it writes only a run in which **every** proof verdict is exactly `pass`. It is refused before anything is written unless each bundle's package directory is `dist/release` inside an installed `@openduo/duoduo` release, `BEAUTIFIED` and `MAPS` are unset, and `docs/.pretty-anchor-target` already names those releases.

**Kernel.** `kernel/check.sh` prints one verdict per check: `citations` and `citationCheckerMutants` (committed index only), `indexInSync` (the index regenerates byte for byte from the binary recorded by sha256), `decoders` and `crossCheck` (against objdump, nm, readelf), `dashboardPage`, `scenarios`. They show that the evidence was extracted correctly, not that a description is complete. Four limits to respect: a function absent from the index may have been inlined; some indirect calls have no target; strings and calls do not show order or condition; only the linux-x64-gnu binary was analysed. `kernel/maps/` changes only through `index.mjs --promote`.

## CI (`.github/workflows/verify.yml`)

On every PR and push to `main`, two independent jobs on the Node major in the repo-root `.nvmrc`. `rebuild` installs the npm releases that `maps/pipeline_report.json` records, one per bundle (not the latest), and runs the full `rebuild.sh`, so every gate can fail a PR. `kernel` installs the release `kernel/maps/kernel_release.json` records, plus v0.9.1 for the one scenario that upgrades from it, and runs `kernel/check.sh` on the kernel only; the comparison of every scenario with v0.9.1 is a local run (`KERNEL_COMPARE=1`). `warn` and `skipped` fail neither job (only `PROMOTE=1` refuses them), and the last step of `36-claude-start-failure` is always skipped there because it needs root. Each job writes its verdicts as a table to the run summary, so read it on a green run too; the artifacts are `pipeline-report` (`pipeline_report.json`, `verdicts.txt`) and `kernel-checks` (logs and scenario output). CI commits nothing; fix failures in a session.

## Commands

```bash
# 0) tooling, on the Node major in .nvmrc (rebuild.sh warns on another major)
cd reconstruction/tools && npm ci             # @babel/{parser,traverse,types} + pinned js-beautify

# 1) SCRATCH installs of the recorded releases, one per bundle. Never point these at the global
#    install: the runtime section copies files into it, and the live daemon runs from there.
for b in daemon cli; do
  V="$(node releases.mjs report ../maps/pipeline_report.json $b)"
  npm install --prefix "/tmp/duoduo-$V" "@openduo/duoduo@${V#v}"
  export "PKG_$(echo $b | tr a-z A-Z)=/tmp/duoduo-$V/node_modules/@openduo/duoduo/dist/release"
done                                          # PKG alone means "both bundles from this package": v0.9.1 and earlier only

# 2) the full pipeline (about two minutes; writes only $OUT = reconstruction/.build).
#    Its last line before DONE/FAILED counts passed verdicts and names each that did not.
bash rebuild.sh                               # reads PKG_DAEMON and PKG_CLI
JOBS=1 bash rebuild.sh                        # bundles and mutation checkers one at a time, to bisect a failure
PROMOTE=1 bash rebuild.sh                     # write the results into recon/, maps/, first-party/

# 3) after a doc edit: the JavaScript citation checks against $OUT's index, then the kernel's (seconds each)
bash check_docs.sh [doc.md...]                # no args: docs/*.md, reconstruction/*.md, CLAUDE.md
node ../kernel/verify_citations.mjs ../../docs/*.md ../../CLAUDE.md

# 4) every kernel check (Linux x64; binutils for decoders and crossCheck; about 70 s on 4 cores).
#    KERNEL_COMPARE=1 also runs every scenario on v0.9.1 and writes the differences (about 2 min)
KERNEL_PKG=/tmp/duoduo-v0.10.0 KERNEL_PKG_OLD=/tmp/duoduo-v0.9.1 bash ../kernel/check.sh
```

Development overrides, both refused by `PROMOTE=1`: `BEAUTIFIED=<dir of *.pretty.js>` skips beautifying; `MAPS=<dir>` reads the hand-maintained maps from a copy, to try a naming without touching the repo. The beautifier is pinned in `tools/package.json` because every line number in `maps/` and `first-party/` is its output.

**The module gate fails loudly on a cli bump, by design.** An esbuild `__export` block is always exactly one module, and `build_rename.mjs` matches each block to a `maps/modules_<bundle>.json` record by marker names. A block matching no record, or a first-party and a vendor record equally, stops the build: decide it in `modules_cli.json`, using the evidence `bump.sh` prints from `module_owner_hint.mjs`.

## On a version bump: the cli, then the kernel

The daemon reconstruction does not move, and the tools refuse a v0.10 `daemon.js` as a daemon bundle. Do the cli first, because it decides how the kernel is found and started.

**cli.** Run `bump.sh` before `rebuild.sh`: `maps/inferred_cli.json` is keyed by mangled names, and esbuild re-mangles every identifier on every build, so rebuilding straight at a new release puts inferred names on the wrong declarations while every downstream gate still passes. `bump.sh` moves only the bundles that are not frozen (`BUNDLES` overrides) and prints every step with paths filled in; `reconstruction/README.md` §跟随上游升级 explains each output.

```bash
cd reconstruction        # PKG_OLD must be the release maps/ describes for the cli; writes only .build/bump
PKG_OLD=<old dist/release> PKG_NEW=<new dist/release> PKG_DAEMON=<v0.9.1 dist/release> bash tools/bump.sh
# Read .build/bump/impact.md first, then reanchor_cli.md.
# 0. Names carried by persistent id need nothing. Each RE-ANCHOR name: write the confirmed ones and each
#    one you accept after reading both bodies with confirm_reanchor.mjs --write; settle every
#    verify_inferred.mjs finding on NEW and any module-gate failure. Then write maps/ THROUGH the ids
#    (assign --rekey, resolve, check; never cp the bump map into maps/).
#    From here maps/ is keyed by NEW; bump.sh refuses to rerun until maps/ is restored from origin/main.
# 1. PKG_VERSION=v<new> node tools/verify_inferred.mjs record <new cli.pretty.js> maps/inferred_cli.json maps/inferred_cli.shape.json
# 2. check-mode run; expected here: committedInSync=retarget-pending, failing citations/lineAnchors
PKG_DAEMON=<v0.9.1 dist/release> PKG_CLI=<new dist/release> bash tools/rebuild.sh
# 3. retarget the doc citations mechanically, in this order (the line step is one-shot): retarget_docs.mjs collect
#    --scope cli -> remap_doc_anchors.mjs -> retarget_docs.mjs apply --stamp cli=v<new> -> retarget_symbols.mjs
#    --bundle cli -> retarget_snippets.mjs --write -> verify_citations.mjs --fix (residue)
# 3b. bring the release's substance into the docs: doc_sections.mjs split per `## ` section, then the saved workflow
#     upgrade-docs with the args bump.sh prints. Name cli code a doc will cite with name_symbol.mjs --bundle cli.
# 3c. once check_docs.sh passes: doc_acks.mjs record … --version daemon=v0.9.1,cli=v<new> ../docs/*.md ../CLAUDE.md
# 4. PROMOTE=1 PKG_DAEMON=… PKG_CLI=… bash tools/rebuild.sh, once every check passes
```

`impact.md` orders the reading: tier 1 re-read (a quoted snippet changed or is gone), 2 check, 2c `callee-changed`, 3 skim, 4 `keyword` (paragraphs sharing a distinctive word with a change no doc cites). It drops nothing. The mechanical steps only make citations point at the right code again. `retarget_symbols.mjs` moves a pair only where one code span is exactly that pair; stale snippets it cannot derive are listed for re-reading. The daemon-only steps of `reconstruction/README.md` (subsystems, local names, release history, CHANGELOG pairing) apply only when a v0.9.1 name is corrected. Before and after changing any bump tool, run `tools/replay_bump.sh` on the recorded release pairs (baseline: VERIFICATION §5.1).

**Kernel.** Then retarget the kernel evidence (`reconstruction/kernel/README.md` §升级到新的内核版本):

```bash
cd reconstruction/kernel
npm install --prefix /tmp/pkg-next @openduo/duoduo@<new>                       # optional dependencies included
mkdir -p .build/bump                                                           # `maps` still describes the old release here:
node diff.mjs maps /tmp/pkg-next --out .build/bump/diff.md --docs              # refuted citations, doc paragraphs per changed function
node scenarios/run.mjs --new /tmp/pkg-next --any --base <install of the recorded release> --old /tmp/duoduo-v0.9.1 \
  --out .build/bump/scenarios                                                  # what the new kernel does differently
node index.mjs --from /tmp/pkg-next --promote --release                        # rewrites maps/; refuted citations fail from here on
# update the docs, then
KERNEL_PKG=/tmp/pkg-next KERNEL_PKG_OLD=/tmp/duoduo-v0.9.1 bash check.sh
```

Update `docs/RUST_KERNEL_ANALYSIS.md`, `docs/ARCHITECTURE_ANALYSIS.md` and GUIDE from the two reports and the CHANGELOG, and write a scenario for each behaviour the release changes. A changed constant below 1000 or a flipped comparison shows in the report only as a size change, or not at all, so read `card.mjs --outline` on both releases for functions that matter. `index.mjs` refuses when string counts collapse, which means the Rust toolchain changed its layouts.

## Tool reference

JavaScript tools run from `reconstruction/`, take explicit paths and write only their named outputs, except these, which change repository files by design: `name_symbol.mjs` and `symbol_ids.mjs assign` (`maps/`), `convert_line_citations.mjs --write`, `retarget_snippets.mjs --write`, `retarget_symbols.mjs` (unless `--dry-run`), `verify_citations.mjs --fix`, `retarget_docs.mjs apply`, `check_bare_anchors.mjs --write-baseline` (pass all of `../docs/*.md`), `doc_acks.mjs record`, `doc_sections.mjs join`. Usage of every other tool, including the daemon naming, local-name and history tools, is in the tool table of `reconstruction/README.md` and in each file's header comment.

```bash
# query (start here instead of grepping a bundle or a binary)
node tools/symbol_card.mjs [--build <OUT>] [--body] [--inner] <real|short|env:VAR|log:prefix|dotted:a.b|path:text|string:text|unnamed[:N]|uncited[:NN-dir]>...   # v0.9.1 daemon only; for the cli read maps/symbols_cli.json and maps/xref_cli.json
node kernel/card.mjs [--outline|--body] [--inst <n>|all] [--full] <name|module path|file:src/x.rs|string:text|env:VAR|rpc:method|ext:std::path|num:60000>...     # kernel; --outline/--body need KERNEL_PKG
node tools/locate_by_anchor.mjs <pretty.js> <string...>          # top-level declaration (and kind) holding each literal's first occurrence
node tools/extract_decl.mjs --pkg <v0.9.1 dist/release> <realName...>   # $PKG/daemon.harness.mjs: exports those functions + prepare()

# naming (JavaScript only; kernel names come from its symbol table)
node tools/name_symbol.mjs [--bundle daemon|cli] [--maps <dir>] [--build <dir>] [--dry-run] [--allow-unproven] [--rename] <pretty.js> <short> <realName> <NN-subsystem|->
node tools/name_symbol.mjs [--bundle daemon|cli] [--build <dir>] [--dry-run] <pretty.js> --batch <list.tsv|list.json>
node tools/verify_inferred.mjs check|record <pretty.js> <inferred.json> <shape.json>   # exit 0 pass, 3 warn, 1 fail
node tools/symbol_ids.mjs assign|resolve|check <pretty.js> ...                         # persistent ids (usage in the file header)

# doc checks and conversions
node tools/verify_citations.mjs <symbols.json>[,...] [--bundle <name>=<pretty.js>]... <doc.md...> [--fix]   # without --bundle, line checks pass vacuously
node tools/check_bare_anchors.mjs [--index <symbols.json>[,...]] [--bundle cli=<cli.pretty.js>] [--baseline maps/bare_anchor_baseline.json [--write-baseline]] \
     <daemon.pretty.js> maps/blocks_daemon.json maps/modules_daemon.json <doc.md...>
node tools/doc_sections.mjs split <dir> <doc.md...>   |   node tools/doc_sections.mjs join <dir> [--force]
node tools/doc_acks.mjs record <symbols.json>[,...] --bundle daemon=<pretty.js> --bundle cli=<pretty.js> --version daemon=v0.9.1,cli=v<X.Y.Z> <doc.md...>
node kernel/verify_citations.mjs <doc.md...>                      # kernel citations, committed index only

# runtime experiments
node kernel/scenarios/run.mjs --new <v0.10 install> [--old <v0.9.1 install>] [--strace] [NN-name ...]   # writes kernel/.build/scenarios/<name>/
PKG_DAEMON=<v0.9.1 dist/release> bash scenarios/run.sh [NN-name ...]                                    # reconstructed daemon with a call tree
```

## Running / verifying the actual runtime

Prefer a scenario to a hand-run daemon: `kernel/scenarios/run.mjs` builds the environment from nothing (short fresh HOME, own port, a `PATH` without engines, a dead model endpoint) and ends only what it started. To settle a claim about v0.10.0, write `scenarios/NN-name.mjs`, run it with `--old` too, assert the result with `d.expect`, and cite the scenario name in the doc. A claim about v0.9.1 can use the same scenario, or `extract_decl.mjs` when a few calls of one function settle it. Engines are played by scripts there, so nothing it shows is evidence of how the real Claude Code or Codex reacts.

To run a daemon by hand **without disturbing a live instance**, isolate `HOME` and use a non-default port. `HOME` is the one variable that moves all three places the daemon reads or keeps state: runtime data `<home>/.aladuo`, kernel directory `<home>/aladuo`, and `~/.config/duoduo/.env`. `ALADUO_RUNTIME_DIR`, `ALADUO_KERNEL_DIR` and `ALADUO_HOME` move the first two but not `.env`.

```bash
ISO=/tmp/iso && mkdir -p "$ISO" && chmod 700 "$ISO"   # keep it SHORT: <HOME>/.aladuo/run/daemon.sock must fit a unix-socket
                                                      # address (107 bytes for the kernel on Linux, 104 for v0.9.1)
HOME="$ISO" ALADUO_PORT=20333 ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local ALADUO_LOG_LEVEL=info \
  node /tmp/duoduo-v0.10.0/node_modules/@openduo/duoduo/dist/release/daemon.js      # launcher -> kernel; SIGTERM to stop
# the reconstructed v0.9.1 daemon: cp reconstruction/recon/daemon.recon.js "$PKG_DAEMON/" and run it from there
# (it resolves its dependencies and package root from where the file sits)

# READ-ONLY TCP surface (allowlisted methods; writes get -32601)
curl -s -H 'Content-Type: application/json' -XPOST 127.0.0.1:20333/rpc \
  -d '{"jsonrpc":"2.0","id":1,"method":"system.status","params":{}}'
# FULL control plane, on the unix socket
curl -s -H 'Content-Type: application/json' --unix-socket "$ISO/.aladuo/run/daemon.sock" http://localhost/rpc \
  -XPOST -d '{"jsonrpc":"2.0","id":2,"method":"session.list","params":{}}'
```

Four things silently break this. Without `-H 'Content-Type: application/json'` the endpoint answers `415` before JSON-RPC dispatch and looks dead. `"$HOME/.aladuo/run/daemon.sock"` expands to your **real** home (the `HOME=` prefix applied only to `node`), so you probe the live daemon. The default log level is `warn`, so boot-time behaviour looks missing without `ALADUO_LOG_LEVEL=info`. As root, the packaged Claude Code refuses to start and the v0.10.0 kernel tells nobody; `IS_SANDBOX=1` in the daemon's environment or in its `.env` avoids it.

**HOME isolation does not isolate the CLI's daemon commands on macOS.** Never run `duoduo daemon start|stop|restart|uninstall` under an isolated `HOME` there: the CLI drives launchd through the per-user label `ai.openduo.daemon`, so it stops and replaces the machine's real daemon. This is upstream behaviour. On Linux the CLI spawns the kernel directly and an isolated `HOME` with its own port is enough.

**Deploying the shipped runtime** (details: ARCHITECTURE §2, §5, §7.7). Keep npm's optional dependencies enabled: the kernel is one. Non-TTY onboarding needs only `ALADUO_CLAUDE_AUTH_SOURCE` (`claude_code_local`, `anthropic_api_key` with `ANTHROPIC_API_KEY`, or `compatible_endpoint` with `ANTHROPIC_BASE_URL`); without it and without a TTY, `onboard` exits 2.

```bash
npm install -g @openduo/duoduo
export DUODUO_NODE_BIN="$(command -v node)" ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local DUODUO_ONBOARD_YES=1
duoduo onboard && duoduo daemon start && duoduo daemon status
```

The daemon is detached and does not hot-reload: run `duoduo daemon restart -r "<why>"` after a config change. Keep the two persistence homes apart: `~/.config/duoduo/config.json` is read only by the CLI, which applies it to the daemon's environment at each start; `~/.config/duoduo/.env` is read by the daemon at boot and fills only keys that are unset or empty. `DUODUO_NODE_BIN` is read only by the `bin/duoduo` bash wrapper, so export it in the shell startup file, not in `.env`. On Linux nothing restarts the daemon or a channel adapter after a crash or reboot; ARCHITECTURE §7.7 gives a systemd user unit, under which you restart with `systemctl --user restart duoduo`, also after `duoduo upgrade`. The Feishu adapter keeps its cache in `~/.cache/feishu-channel`, outside `~/.aladuo`. To probe a live install, use `duoduo daemon status` and the read-only TCP port.

## duoduo runtime architecture (what the docs describe)

duoduo keeps a large language model running unattended. Runtime code does the deterministic work the model cannot do itself (storage, ordering, scheduling, concurrency, measurement, validation); the model does the judgement (reasoning, writing, deciding what to remember and what to change). These are **v0.10.1** facts where a scenario or the CHANGELOG shows them (KERNEL §16) and **v0.10.0** facts otherwise; every kernel function named here was read in v0.10.0. Section numbers are KERNEL's, which INTERNALS shares for v0.9.1. Differences from v0.9.1 are named only where a reader of INTERNALS would otherwise be misled.

- **Append before execute** (§5): every inbound event is appended to the event log (upstream "Spine": UTC-dated files `~/.aladuo/var/events/YYYY-MM-DD.jsonl`) *before* a mailbox pointer is written or anything runs (an event for a `void` session gets no pointer and is copied to the outbox instead). An append is exactly two writes, the log line and then the `by_id` index line (`kernel::wal::append`), and the pair is not a transaction; neither release calls fsync. There is no per-session index; a session's work is found through its mailbox pointers. Dedup is a separate registry keyed only by the channel's idempotency key. On restart the runtime rebuilds the set of sessions with pending work from the session directories (`kernel::daemon::foreground::Sessions::recover`); an event logged without its pointer is never processed. The file formats are unchanged from v0.9.1, so an upgrade migrates nothing.
- **One writer thread, one actor per session key** (§1.2, §8): one application thread executes the commands that write the event log, mailboxes, session state and outbox, one at a time (`kernel::daemon::application`); v0.9.1 used an async per-key mutex, which let concurrent repeats of one idempotency key through. One daemon per data directory is enforced by an flock that `kernel::daemon::ownership::Lease::acquire` takes on the directory `run/locks`; a killed v0.10 daemon is taken over at once, a v0.9 lock must be removed first (the CLI and `daemon.js` do that when its pid is dead), and deleting `run/locks` ends a running daemon within 30 seconds. Channel and job sessions draw from two pools (10 and 6 slots by default); an idle channel actor returns its slot at once and its engine process after the idle timeout (default 1 h). At most one channel session is the main session, the one whose display name is `main`; only `session.set_alias` moves it, and from inside a session only the current main may.
- **Turns** (§7): a new message never interrupts a running turn; only `/cancel`, `/clear` and the RPC `session.interrupt` do. A person's message joins the running turn where the engine allows, since v0.10.0 also when a notification or another system event started that turn (`kernel::daemon::foreground::Session::offer`), and images and files join too. Since v0.10.1 a notification alone joins as well, notifications still waiting at the end of a turn share one new turn, and Skip is never refused (v0.10.0 refused it while a message might be unread): on Claude the unread message starts the next turn, on the other engines the model is reminded once. A turn Claude Code opens by itself admits nothing. When the engine process ends in the middle of a turn, a session with history is retried once (Claude and Codex in a fresh engine session, Grok and agy in the original one), except when a person's message has joined the turn.
- **Five engines plus `void`, no fallback** (§3): `runtime` takes `claude`, `codex`, `grok`, `agy` (Antigravity CLI over ACP), `pi`, or `void`, which only a channel may set and which never runs a model. An unknown value is refused wherever it is written, and an unknown or `void` `ALADUO_DEFAULT_RUNTIME` stops the daemon at boot. An unavailable engine is refused per message and re-checked with the next one, Claude included, so repairing an engine needs no restart; a session whose history belongs to another engine is refused until `/clear`. Claude is chosen by `CLAUDE_CODE_EXECUTABLE`, else the platform package npm installed (`kernel::daemon::claude_launch::executable::resolve`); the check looks at the file only. The kernel drives Claude Code itself over stream-json (`kernel::daemon::claude_cli::run_with_controls`), no longer through the Agent SDK. **pi is no longer bundled**: the user installs `pi`, and duoduo loads `pi-extension.js` into it. Grok and agy reach duoduo's tools over MCP through the kernel's own `--mcp-stdio` mode and a per-session token on the socket's `/mcp`.
- **Regressions since v0.9.1** (§7.5, §12.2, §16.3): a Claude channel session gets no reply, no log line and no event when Claude Code exits at start (measured with the daemon running as root); the daemon no longer runs the memory forget GC although `system.status` reports it enabled. Both remain in v0.10.1. An agy channel with `prompt_mode: override` got no reply in v0.10.0; v0.10.1 answers with the refusal.
- **Two injection points** (§2): six stable system-prompt layers in a fixed order (identity and role from the package's `bootstrap/` or `ALADUO_META_PROMPT_PATH`; channel kind; channel instance; the memory board `memory/CLAUDE.md`, upstream "broadcast board"; runtime context; job mission), collected by `kernel::daemon::actor_prompt::assemble_layers`. No layer depends on the clock, so unchanged inputs give an identical system prompt, which the engine's prompt cache needs. Per-turn information (time gap, restart notice, interruption, job receipts, board-updated hint) goes into transient blocks before the user message (`kernel::daemon::turn_input::context::assemble`). All five engines receive the same system-prompt text.
- **Foreground sessions and background partitions** (§10–§12; upstream "Cortex" and "Subconscious"): channel and job sessions answer messages and run jobs; jobs have their own 60-second scanner, a notification joins a running job's turn, and since v0.10.1 `fork: true` starts a `once` or `keepalive` job with a copy of the creating conversation (§16.4). Since v0.10.1 the main session is told once when a partition fails twice in a row (§16.5). The heartbeat (default 37 min, `ALADUO_CADENCE_INTERVAL_MS`) writes its event, then runs the read-only memory check, then selects partitions (`kernel::daemon::foreground::Sessions::beat`); only a selected partition calls a model. It runs no partition when the activity fingerprint is unchanged, otherwise the next one not in cooldown or backoff, and a second one only when at most one session is active. A partition without `cooldown_ticks` is never scheduled. All changes to memory content are made by the model inside the partitions; the only code that deletes memory files is `duoduo memory reclaim`, run by hand (§12.4 of INTERNALS lists which partition writes what).
- **Two directories and two listeners** (§6): `~/aladuo` is a git repository of prompts, config and memory where every commit is a revert point; `~/.aladuo` is mutable runtime data (`var/` for the event log, sessions, jobs and the console inbox; `run/` for the lock, the socket and process output). The control plane is JSON-RPC 2.0, 41 methods with an access class each in one embedded table (`kernel::rpc::METHODS`): full control, `/ws` and `/mcp` on the unix socket `<runDir>/daemon.sock` (mode 0600; filesystem permissions are the access control), and seven **read-only** methods plus `/healthz`, `/dashboard`, `/readyz` on `127.0.0.1:20233`. The remote listener is gone (`ALADUO_DAEMON_HOST` and `ALADUO_REMOTE_PORT` only produce a warning), and so is the RPC `job.create`. `duoduo console` (§14) is a terminal client inside the kernel binary that uses the same socket.

## Writing / editing the analysis docs

**State the release.** Every statement about the daemon belongs to v0.9.1 (evidence: the reconstruction) or v0.10.0 (evidence: kernel index, scenarios) or v0.10.1 (evidence: scenarios, shipped prompts and the CHANGELOG only; KERNEL §16), and a reader must be able to tell which. "The same in both" needs a scenario that ran both, or the words that it is a static comparison. For a kernel claim, say 静态 or 实测 and name the scenario.

**Cite code by name, never add a line number.** Every mechanism claim names the code that implements it and carries `confirmed` or `未证实推测`; never present an inference as fact. Line numbers move on every release (esbuild re-mangles, the formatter reflows); real names survive. For JavaScript (the v0.9.1 daemon and the cli) new text uses exactly two citation forms, both checked by the build (shapes in `reconstruction/tools/anchor_forms.mjs`):

- `` `真名 (短名)` `` — one code span, no line, e.g. `atomicAppendEvent (Xt)`. `verify_citations.mjs` checks every such pair anywhere (prose, tables, fences) over `docs/*.md`, `reconstruction/*.md` and this file, and fails when the short name is not that symbol's, or when a real-name-shaped name (lowerCamelCase with a hump, UPPER_SNAKE with an underscore, PascalCase with two humps; ≥ 8 characters) next to a 1–4 character short name is in no index. A pair means the daemon's symbol, else the cli's; a name both bundles have (currently only `main`) needs the prefix for the cli: `cli:main (Cye)`. Only a span that is exactly the pair is moved on a bump; a pair in plain prose or a fence is checked but not moved. Do not write the `real/short` shorthand in new text (it reads like "a or b").
- `` `代码片段`（`真名`） `` — "this statement proves it", e.g. `` `stage: "runtime_mismatch"`（`drainSessionMailbox`） ``; cli symbols as `（`cli:真名`）`. `check_bare_anchors.mjs` (over `docs/*.md`) requires the snippet to appear in that symbol's current declaration as written, whitespace aside (`…` marks an ordered gap, `\|` in a table reads as `|`, a one-string snippet may be part of a longer string), including every short name it calls, every number, and every `NAME = <number>` clause as that exact token sequence. **Quote string literals and property names where you can**: they survive releases, while every quoted mangled identifier is refuted at the next bump.

For the kernel there are four forms, checked by `reconstruction/kernel/verify_citations.mjs` against the committed index; names come from the binary's symbol table, so nothing needs naming:

- `kernel::wal::append` — function, type, static or module, by full path from the crate (`kernel` or `console`). A trait method is `<kernel::daemon::gateway::Gateway as IngressOwner>::archiving` when the short path is ambiguous. A path that starts in the middle is refused.
- `kernel:src/daemon/shares.rs` — a source file, never a line.
- `"Runtime lock already held"`（`kernel::daemon::ownership::Lease::initialize`） — this function holds this string (a part of 8 or more characters is enough; `"text…"` for one marked inexact). It may not be bound to a module.
- `"batchSize": 5`（`kernel::daemon::turn_input::GUIDE`） for text of an embedded document, `const 60000`（`kernel::daemon::turn_input::context::elapsed`） for a multiple of 1000 or 1024.

A code span directly followed by a parenthesised kernel path is read as such a quotation, so do not write an ordinary word in backticks there.

**A name-bound snippet must contain at least one checkable token, or it fails.** The checkable tokens are a string literal (two characters or more), an identifier or property name of three characters or more that is not a keyword (a property name, a real name, a callee short name such as `B5e(`), or, when the snippet has none of those, a number inside a sequence of at least three tokens. A snippet made only of one- and two-character identifiers and punctuation, such as ``n && r(n);`` or ``ms: i + u``, is refuted with "has no checkable token" (`snippetHolds` in `reconstruction/tools/anchor_forms.mjs`; at v0.8.9 both examples failed this way). Extend such a snippet to the nearest string literal or property name of the statement, or cite the whole declaration as `真名 (短名)` instead.

**Do not put a bare number in a code span in `docs/`.** `check_bare_anchors.mjs` reads a code span that is, or starts with, a 4–6 digit integer as a legacy line number: ``` `3600 * 1e3` ``` in prose counts toward the doc's `lineNumbers` and exceeds `maps/bare_anchor_baseline.json` (which holds every doc at 0). Write the number inside a name-bound snippet that also has a checkable token, as INTERNALS §12 does with `` `k0e = 3600 * 1e3, QO = 48`（`initOrphanMemoryModule`） ``, or write it as plain text ("3600 × 1000 ms = 1 h").

**Never hand-merge `reconstruction/maps/doc_acks.json`.** It records hashes of doc paragraphs and of the declarations they cite. On a merge conflict, take either side whole, finish merging the docs, make `check_docs.sh` pass, then re-run `doc_acks.mjs record` (Tool reference) over all of `docs/*.md` and `CLAUDE.md`, and commit the result with the merge.

**A bare short name (`` `jXe` ``) is never a citation**: nothing can check it, and the next release reuses it for unrelated code. **Local variable names are reading aids, not evidence**: rule-derived or LLM-proposed (`// locals:` in each first-party header); base a claim on property names, string literals, real names and call relations, and never quote a reconstructed local in a snippet (snippets are checked against the pretty bundle).

**Snippets are checked against the pretty bundle, which has no real names in it.** Copy a snippet from `.build/beautified/v<X.Y.Z>/<bundle>.pretty.js`, never from a readable diff or a first-party file. A string the cited function uses often sits in an unnamed helper it calls: run `locate_by_anchor.mjs` on the string first and bind it to the declaration that holds it, or quote it as plain text.

**Start from the card, not the bundle or the binary.** `node reconstruction/tools/symbol_card.mjs <name>` prints callers, callees, env vars, log prefixes, RPC methods and event types, name origin, first release, the CHANGELOG entry, and which doc sections cite a symbol of the v0.9.1 daemon (the cli has no cards: its symbols and references are in `maps/symbols_cli.json` and `maps/xref_cli.json`); `node reconstruction/kernel/card.mjs <name>` does the same for the kernel, and `--outline` shows its branches and calls in order. Read the embedded policies in `reconstruction/kernel/maps/documents/` first for questions about defaults, permissions and prompt texts.

**JavaScript code with no real name gets one before it is cited**: `node reconstruction/tools/name_symbol.mjs --bundle cli --build reconstruction/.build <cli.pretty.js> <short> <realName> -` (`--batch list.tsv` for several, `--dry-run` to check; for the frozen daemon drop `--bundle cli`, give the `NN-subsystem`, and `recon/daemon.recon.js` can stand in for the pretty bundle). The tool enforces: spelling by kind (function camelCase, module initialiser `init<Name>Module`, literal constant UPPER_SNAKE; ≥ 8 characters, unused anywhere); an uninitialised `var` is refused, so name the initialiser that assigns it and cite the value through it, as in `` `YG = 5, XG = 180 * 1e3`（`initMailboxDrainRunnerModule`） ``; the code must refer to or be referred to by first-party code, any vendor evidence refuses, and `--allow-unproven` is only for a body you have read. The name reaches `symbols_<bundle>.json` through `PROMOTE=1`; with `--build` the tool also updates that run's index, so `check_docs.sh` can check the new citation at once. Commit the maps and the promoted artifacts together, or `committedInSync` fails.

**Line numbers are legacy and may only disappear.** The older forms `` `真名 (短名)`（`N`） `` (F1), `` `短名`（`N`） `` (F2, `check_doc_anchors.mjs --resolve`: the short name on line N, or line N inside its declaration; `cli.pretty.js:N` checks the cli) and `` `代码片段`（`N`） `` (F3) are checked while they exist; any other line number is unbound. `maps/bare_anchor_baseline.json` caps each doc's `lineNumbers` and holds `unbound` at 0, so adding any line number, even a correct F1, fails the build. Retire them with `convert_line_citations.mjs --write` (it reverts any rewrite the checkers refute and ranks the unnamed code whose naming would convert the most), then lower the ceilings in the same commit with `check_bare_anchors.mjs … --baseline maps/bare_anchor_baseline.json --write-baseline` over all of `docs/*.md` (`--allow-raise` is for a genuinely new doc only). When a claim's evidence cannot be re-found, drop the citation and, if nothing else supports the claim, downgrade it to `未证实推测`. Diagrams in fences carry no citations: cite in the prose below them.

**Style and structure** (the owner's rules; sessions without the owner's personal settings, such as scheduled routines, CI auto-fix and workflow agents, get them only from here):

- `docs/` and `reconstruction/*.md` are written in Chinese, with technical terms kept in English, conclusion-first (Pyramid Principle: central idea → MECE key sentences → answer-first sections). Reasoning goes in connected paragraphs; use a list only for a genuine enumeration, a comparison table or steps.
- Say things literally: no metaphor, personification, slogan or coined label in place of a plain statement; use the established technical term ("验证工具", not "核对机制").
- `docs/DUODUO_FRAMEWORK_GUIDE.md` carries no anchors and no short names: plain language, every term defined at first use. When upstream changes a mechanism, update its prose, Appendix C and Appendix D; never add citations to it.
- When a claim is corrected, update the doc **in place to the latest verified conclusion**: no errata, strikethroughs or revision-history appendices in `docs/`. Git history keeps the old wording.
- When a fact in "duoduo runtime architecture" above changes, update it here as well as in `docs/`.
