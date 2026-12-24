#!/usr/bin/env bash
# End-to-end reproducible pipeline: shipped minified bundle -> runnable, renamed,
# provably-equivalent reconstruction + a symbol index docs can cite by identity.
#
# The pipeline exists to make every claim in ../../docs re-checkable, and it only
# has to recover three things from the bundle:
#
#   IDENTITY  which code is duoduo's own  -> export_blocks.mjs + maps/modules_*.json
#             esbuild emits an __export block only for a module whose export
#             object is needed at run time (typically a dynamically imported
#             one), so most modules have none, but a block is always exactly one
#             module. Ownership is decided per block, i.e. per module: structural,
#             not a guess from the name.
#   NAMING    what each symbol is called  -> the __export block bodies, verbatim
#   BINDING   how a doc points at code    -> symbol_index.mjs + verify_citations.mjs
#             by real name + structural signature, so line numbers are derived
#             rather than hand-maintained; every other line number must be
#             bound to a short name or a quoted snippet (anchor_forms.mjs)
#             and how an inferred name points at code -> maps/ids_<bundle>.json
#             (symbol_ids.mjs): a content-derived id per name, from which the
#             short-keyed inferred map is regenerated and checked (step 2c)
#
# Everything else here proves one of those three was done right.
#
# Only bundles with a first-party export table are worth running: daemon and
# cli. How many names each one recovers (export blocks, entry exports, inferred
# names) is in maps/pipeline_report.json -- read it there. The copy of those
# counts that used to stand in this comment had already drifted from the report.
# stdio, pi-worker, channel-acp and feishu-gateway recover next to no
# first-party names: pi-worker and channel-acp are entry bundles whose own
# modules are inlined, so the names their export tables do carry are inlined
# zod. Renaming nothing and then proving the nothing is AST-equivalent is not
# evidence. Naming those bundles needs the hand-derived route
# (locate_by_anchor.mjs -> maps/inferred_*.json).
#
# Usage:
#   PKG_DAEMON=<v0.9.1 dist/release> PKG_CLI=<newer dist/release> bash rebuild.sh   # the full proof
#   PKG=/path/to/@openduo/duoduo/dist/release bash rebuild.sh   # the same, both bundles of one release
#   BEAUTIFIED=/path/with/*.pretty.js         bash rebuild.sh   # skips beautify AND the
#                                                               # beautify-fidelity proof
#
# Each bundle has a release of its own (releases.mjs). PKG is the dist/release
# directory every bundle is read from; PKG_DAEMON and PKG_CLI override it for
# one bundle (BEAUTIFIED_DAEMON and BEAUTIFIED_CLI do the same for BEAUTIFIED).
# The version stamp is read per bundle from that install's package.json, names
# the directory its beautified file goes to ($OUT/beautified/<version>/), and is
# stamped into every artifact of that bundle and of that bundle only. Since
# v0.10.0 dist/release/daemon.js is a launcher of the native kernel, so the
# daemon reconstruction is frozen at v0.9.1: an input that is not a daemon
# bundle is refused before anything runs, naming PKG_DAEMON.
#
#   JOBS=1 ...          # bundles one at a time, and the mutation test's checker
#                       # runs one at a time too -- for bisecting a failure
#   PROMOTE=1 ...       # write the results into recon/, maps/, first-party/
#   MAPS=<dir> ...      # read the hand-made maps (inferred/subsys/modules/shape,
#                       # the anchor baseline) from a copy instead of ../maps, to
#                       # try a naming (name_symbol.mjs --maps <dir>) end to end
#                       # without touching the repository. Refused with PROMOTE,
#                       # and step 8 then checks the candidate tree in $OUT: the
#                       # committed tree is described by the committed maps.
#
# Without PROMOTE the run writes only under $OUT and compares its results with
# the committed copies: a difference FAILS the build when the committed report
# claims the same version for the bundle it belongs to (the committed files are
# stale or were edited by hand), and is reported as a pending retarget
# otherwise. promote.mjs decides that per bundle, so a retarget of the cli does
# not excuse a stale daemon artifact.
#
# PROMOTE=1 is refused before anything is written -- $OUT included -- unless
#   - every bundle's PKG is set inside an installed @openduo/duoduo, so its
#     version stamp is read from that package.json and the beautify-fidelity proof runs. The v0.8.3
#     promote was a BEAUTIFIED-only run: maps/pipeline_report.json recorded
#     beautifyEquivalent=skipped, and a promote without a hand-typed PKG_VERSION
#     would have stamped "unrecorded" -- the version CI then tries to install;
#   - docs/.pretty-anchor-target already names that version for every bundle,
#     i.e. the docs have been retargeted to the releases being promoted;
#   - BEAUTIFIED is not set, so step 0 beautifies every PKG with the pinned
#     js-beautify. The beautify-fidelity proof shows that *.pretty.js has the
#     shipped AST, not that its LAYOUT came from the pinned formatter, and the
#     layout is what every line number promoted into maps/ and first-party/ is
#     made of. PKG+BEAUTIFIED used to pass this preflight and promote whatever
#     formatter had produced the given files; only the next CI run, beautifying
#     afresh, would have noticed.
# It then runs gates 8-11 against the CANDIDATE artifacts in $OUT and writes
# only if every one passed. It used to write at step 7 and run those gates
# afterwards, so a failing gate left the working tree holding the promoted
# artifacts. promote.mjs itself refuses a report whose proof verdicts are not
# all `pass` (a `warn` from the inferred-name check included).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$HERE/../.build}"
ROOT="$HERE/.."
REPO_MAPS="$(cd "$ROOT/maps" && pwd)"
MAPS="${MAPS:-$REPO_MAPS}"
MAPS="$(cd "$MAPS" && pwd)" || { echo "MAPS=$MAPS is not a directory"; exit 2; }
MAPS_OVERRIDE=0; [ "$MAPS" = "$REPO_MAPS" ] || MAPS_OVERRIDE=1
DOCS="$ROOT/../docs"
JOBS="${JOBS:-2}"
PROMOTE="${PROMOTE:-0}"
NAMES=(daemon cli)
RELEASES="$HERE/releases.mjs"

# of <VAR> <bundle>: the bundle's own <VAR>_<BUNDLE>, else <VAR>, else empty.
# An indirect expansion, because macOS ships bash 3.2 without `declare -A`.
of() {
  local v; v="$1_$(printf '%s' "$2" | tr '[:lower:]' '[:upper:]')"
  local own="${!v:-}" all="${!1:-}"
  printf '%s' "${own:-$all}"
}

# The toolchain is pinned to one Node major: the repo-root .nvmrc, which CI's
# setup-node reads too. Another major is only warned about, not refused -- but
# when this run and CI disagree, a difference in Node is the first suspect.
WANT_NODE=""
if [ -f "$ROOT/../.nvmrc" ]; then WANT_NODE="$(tr -d '[:space:]' < "$ROOT/../.nvmrc")"; fi
HAVE_NODE="$(node -p 'process.versions.node.split(".")[0]')"
if [ -n "$WANT_NODE" ] && [ "$HAVE_NODE" != "$WANT_NODE" ]; then
  echo "WARNING: running on node $(node --version), but .nvmrc and CI pin Node $WANT_NODE;"
  echo "         results are not guaranteed to match CI's"
fi

# The version stamp goes into every generated artifact, so take it from the
# package a bundle was read from when there is one, and refuse a hand-typed
# value that contradicts it. VERSION_<bundle> is the stamp, SHIPPED_<bundle> the
# package.json it came from (empty when there is none).
for name in "${NAMES[@]}"; do
  p="$(of PKG "$name")" shipped=""
  if [ -n "$p" ]; then
    shipped="$(node "$RELEASES" pkg "$p")"
    if [ -n "$shipped" ] && [ -n "${PKG_VERSION:-}" ] && [ "$PKG_VERSION" != "$shipped" ]; then
      echo "PKG_VERSION=$PKG_VERSION, but the $name bundle's $p is $shipped"; exit 1
    fi
  fi
  printf -v "PKG_DIR_$name" '%s' "$p"
  printf -v "SHIPPED_$name" '%s' "$shipped"
  printf -v "VERSION_$name" '%s' "${shipped:-${PKG_VERSION:-unrecorded}}"
done
# var <prefix> <bundle>: PKG_DIR_, SHIPPED_, VERSION_, PRETTY_, COMMITTED_, TARGET_<bundle>
var() { local v="$1_$2"; printf '%s' "${!v:-}"; }

# The daemon input must be a daemon bundle. Checked here, before $OUT is
# touched: the launcher parses, beautifies and renames without an error, and
# would only fail much later, as a module gate or an inferred name.
if [ -n "$PKG_DIR_daemon" ]; then DAEMON_INPUT="$PKG_DIR_daemon/daemon.js"
else DAEMON_INPUT="$(of BEAUTIFIED daemon)"; DAEMON_INPUT="${DAEMON_INPUT:+$DAEMON_INPUT/daemon.pretty.js}"; fi
if [ -n "$DAEMON_INPUT" ] && ! node "$RELEASES" require-daemon "$DAEMON_INPUT"; then
  echo "refused: no daemon bundle to reconstruct (see above); nothing was written."
  exit 1
fi

# The two version records a run is checked against, per bundle: what maps/ was
# generated from, and what the docs' citations were retargeted to
# (retarget_docs.mjs --stamp writes it; CLAUDE.md's upstream check reads it as
# "the version this repo last reconstructed to").
# (the committed record, also under a MAPS override: a copy need not carry one)
for name in "${NAMES[@]}"; do
  printf -v "COMMITTED_$name" '%s' "$(node "$RELEASES" report "$REPO_MAPS/pipeline_report.json" "$name")"
  printf -v "TARGET_$name" '%s' "$(node "$RELEASES" target "$DOCS/.pretty-anchor-target" "$name")"
done
# one line for messages: "daemon vX, cli vY"
versions() { local out="" n; for n in "${NAMES[@]}"; do out="${out:+$out, }$n $(var "$1" "$n")"; done; printf '%s' "$out"; }

# PROMOTE preflight. Every refusal happens here, before $OUT or the repository
# is touched; the gates that need a full run are enforced after it (step 12).
if [ "$PROMOTE" = "1" ]; then
  refuse() { echo "PROMOTE=1 refused: $1"; echo "  nothing was written."; exit 1; }
  [ "$MAPS_OVERRIDE" = "0" ] || refuse "MAPS=$MAPS is not the repository's maps/. A promote writes recon/, maps/ and first-party/ generated from the maps it read, and the hand-made maps they come from would stay behind in the copy; copy the reviewed maps into $REPO_MAPS first."
  # A release is plain semver, vX.Y.Z: a glob (v[0-9]*.[0-9]*.[0-9]*) would also
  # let v0.9.0-rc.1 and v1.2.3.4 through. The regex lives in a variable because
  # since bash 3.2 a quoted pattern after =~ matches as a literal string.
  RELEASE_RE='^v[0-9]+\.[0-9]+\.[0-9]+$'
  for name in "${NAMES[@]}"; do
    p="$(var PKG_DIR "$name")" v="$(var VERSION "$name")" t="$(var TARGET "$name")"
    [ -n "$p" ] || refuse "the $name bundle has no PKG. Without the shipped bundle the beautify-fidelity proof is skipped and nothing ties *.pretty.js to a release; set PKG_DAEMON and PKG_CLI (or PKG for both) to <...>/@openduo/duoduo/dist/release and unset BEAUTIFIED."
    [ -z "$(of BEAUTIFIED "$name")" ] || refuse "BEAUTIFIED is set. A promote writes line numbers into maps/ and first-party/, and those come from the formatter's layout, which the fidelity proof does not check; unset it so step 0 beautifies the shipped $name.js with the pinned js-beautify."
    [ -n "$(var SHIPPED "$name")" ] || refuse "$p/../../package.json does not exist, so the $name version stamp would be hand-typed or \"unrecorded\". Point it at dist/release inside an installed @openduo/duoduo."
    [[ "$v" =~ $RELEASE_RE ]] || refuse "$name: \"$v\" is not a release version (vX.Y.Z)."
    [ -f "$p/$name.js" ] || refuse "$p/$name.js does not exist."
    [ "$t" = "$v" ] || refuse "docs/.pretty-anchor-target says \"${t:-<missing>}\" for the $name bundle, this run is $v. Promoting would leave maps/ and docs/ describing different releases: retarget the docs first (retarget_docs.mjs apply --stamp $name=$v writes the target), against this run's \$OUT artifacts."
  done
fi

mkdir -p "$OUT"
rm -f "$OUT/verdicts.txt"
# one `gate=value` line per conclusion, collected into pipeline_report.json
verdict() { echo "$1=$2" >> "$OUT/verdicts.txt"; }
MODE_NOTE=""; [ "$PROMOTE" = "1" ] && MODE_NOTE=", PROMOTE"
[ "$MAPS_OVERRIDE" = "1" ] && MODE_NOTE="$MODE_NOTE, MAPS=$MAPS"
echo "==== $(versions VERSION), node $(node --version)$MODE_NOTE ===="

# ---- 0. beautify -----------------------------------------------------------
# Line numbers are an output of the formatter, and every doc anchor is built on
# them, so the formatter is a pinned dependency (tools/package.json), not an
# `npx` call that silently follows the latest release. js-beautify 2.0.3
# reproduces the line numbering the committed artifacts and docs already use.
#
# The output directory is named after the release. It used to be one flat
# $OUT/beautified/ holding whatever the last run wrote, and a v0.8.1 leftover
# there was once read as current by the checkers (bundle_guard.mjs exists
# because of it). A version's own directory is rewritten whole, and flat
# leftovers of the old layout are removed so nothing can point at them.
# Bundles of two releases sit in two directories, each holding only the bundles
# that release was read for.
todo=()
for name in "${NAMES[@]}"; do
  given="$(of BEAUTIFIED "$name")" p="$(var PKG_DIR "$name")" v="$(var VERSION "$name")"
  if [ -n "$given" ]; then
    printf -v "PRETTY_$name" '%s' "$given/$name.pretty.js"
    echo "==== beautify $name: skipped (BEAUTIFIED=$given) ===="
    continue
  fi
  [ -n "$p" ] || { echo "no input for the $name bundle: set PKG (or PKG_$(printf '%s' "$name" | tr '[:lower:]' '[:upper:]')) to the shipped dist/release directory, or BEAUTIFIED to a directory with *.pretty.js"; exit 1; }
  [ "$v" != "unrecorded" ] || {
    echo "cannot name the beautified directory: $p/../../package.json is missing -- set PKG_VERSION"; exit 1; }
  [ -f "$p/$name.js" ] || { echo "$p/$name.js does not exist"; exit 1; }
  printf -v "PRETTY_$name" '%s' "$OUT/beautified/$v/$name.pretty.js"
  todo+=("$name")
done
if [ "${#todo[@]}" -gt 0 ]; then
  BEAUTIFY="$HERE/node_modules/.bin/js-beautify"
  [ -x "$BEAUTIFY" ] || { echo "js-beautify missing -- run: (cd $HERE && npm ci)"; exit 1; }
  rm -f "$OUT"/beautified/*.pretty.js
  for name in "${todo[@]}"; do rm -rf "$OUT/beautified/$(var VERSION "$name")"; done
  echo "==== beautify (js-beautify $(node -p "require('$HERE/node_modules/js-beautify/package.json').version")) -> $OUT/beautified ===="
  for name in "${todo[@]}"; do
    f="$(var PRETTY "$name")"
    mkdir -p "$(dirname "$f")"
    node --max-old-space-size=8192 "$BEAUTIFY" "$(var PKG_DIR "$name")/$name.js" > "$f"
    echo "  $(var VERSION "$name")/$name.pretty.js: $(wc -l < "$f" | tr -d ' ') lines"
  done
fi
for name in "${NAMES[@]}"; do [ -f "$(var PRETTY "$name")" ] || { echo "$(var PRETTY "$name") does not exist"; exit 1; }; done

run_bundle() {
  local name="$1"
  local PRETTY SHIPPED_DIR VERSION
  PRETTY="$(var PRETTY "$name")" SHIPPED_DIR="$(var PKG_DIR "$name")" VERSION="$(var VERSION "$name")"

  # 1. lossless de-bundle. Nothing downstream consumes the split modules --
  #    rename.mjs reads the beautified bundle directly -- so this is a
  #    self-contained proof that the de-bundler is faithful, kept because
  #    CLAUDE.md names byte-identical reassembly as a checkable invariant.
  #    The split dir MUST start empty: split.mjs writes one file per segment and
  #    never deletes, so a leftover tree from an earlier version contributes
  #    stale files that the fresh manifest happens to name, and the byte-identity
  #    proof silently compares against a mixture of two builds.
  rm -rf "$OUT/$name"
  node "$HERE/split.mjs"      "$PRETTY" "$OUT/$name"
  node "$HERE/reassemble.mjs" "$OUT/$name" "$OUT/$name.reassembled.js"
  cmp -s "$PRETTY" "$OUT/$name.reassembled.js" \
    && echo "  lossless: OK (byte-identical)" || { echo "  lossless: FAIL"; return 1; }
  verdict "$name.lossless" pass

  # 1b. the beautifier must not have changed the program. Every later proof
  #     starts from *.pretty.js, so without this the chain never reaches the
  #     file that actually ships. Needs the shipped bundle, i.e. PKG.
  if [ -n "$SHIPPED_DIR" ]; then
    echo "  beautify fidelity (shipped $name.js vs $name.pretty.js):"
    node --max-old-space-size=8192 "$HERE/ast_equiv.mjs" "$SHIPPED_DIR/$name.js" "$PRETTY" | sed 's/^/    /'
    verdict "$name.beautifyEquivalent" pass
  else
    echo "  beautify fidelity: skipped (no PKG for $name, so no shipped bundle to compare with)"
    verdict "$name.beautifyEquivalent" skipped
  fi

  # 2. identity + naming: group export names by source module, then decide
  #    first-party per MODULE. The gate fires on an unrecognised block, i.e.
  #    once per new upstream module rather than once per unknown name.
  node --max-old-space-size=8192 "$HERE/export_blocks.mjs" "$PRETTY" --json "$OUT/blocks_$name.json"
  node "$HERE/build_rename.mjs" "$OUT/blocks_$name.json" "$MAPS/modules_$name.json" \
       "$MAPS/inferred_$name.json" "$OUT/rename_$name.json"

  # 2b. every RE-inferred name must still resolve to function-like code of the
  #     recorded shape. Renaming is scope-safe, so a name pinned to the wrong
  #     declaration passes every check below this line; this is the only step
  #     that can see it.
  #     Exit 3 is "nothing refuted, but a shape warning needs a human re-read";
  #     it is recorded as `warn` instead of passing as a clean `pass`, and
  #     promote.mjs will not write a run that carries it. Re-read the names,
  #     then `verify_inferred.mjs record` -- that is the review, on record.
  if [ -f "$MAPS/inferred_$name.json" ]; then
    local inferred_rc=0
    node "$HERE/verify_inferred.mjs" check "$PRETTY" \
         "$MAPS/inferred_$name.json" "$MAPS/inferred_$name.shape.json" || inferred_rc=$?
    case "$inferred_rc" in
      0) verdict "$name.inferredNames" pass ;;
      3) verdict "$name.inferredNames" warn ;;
      *) verdict "$name.inferredNames" fail; return 1 ;;
    esac
  fi

  # 2c. the short-keyed inferred map must be what the persistent ids resolve
  #     to (symbol_ids.mjs check). An id is a hash of the declaration's own
  #     content plus, for twins, its named callees or ordinal, so this is the
  #     one record that ties each inferred name to code in a form that
  #     outlives the release; maps/inferred_<bundle>.json is derived from it.
  #     Skipped while a bundle has no ids map; promote.mjs then does not ask
  #     for the verdict.
  if [ -f "$MAPS/ids_$name.json" ] && [ -f "$MAPS/inferred_$name.json" ]; then
    if node --max-old-space-size=8192 "$HERE/symbol_ids.mjs" check "$PRETTY" \
         "$MAPS/ids_$name.json" "$MAPS/inferred_$name.json" --blocks "$OUT/blocks_$name.json"; then
      verdict "$name.idsResolve" pass
    else verdict "$name.idsResolve" fail; return 1; fi
  else
    verdict "$name.idsResolve" skipped
  fi

  # 3. scope-safe, formatting-preserving rename (line numbers are preserved,
  #    which is what lets first-party/ headers cite the pretty bundle).
  node "$HERE/rename.mjs" "$PRETTY" "$OUT/rename_$name.json" \
       "$OUT/$name.recon.top.js" "$OUT/rename_$name.report.json"

  # 3b. local names, where maps/locals_<bundle>.json exists (the daemon): the
  #     parameters and variables inside each renamed declaration, from rules
  #     recomputed here and the reviewed names of that map
  #     (name_locals.mjs). Same splice-in-place rename, so line numbers stay.
  #     Exit 3 is a map entry that no longer finds its binding (the code next
  #     to it changed in this release): `warn`, which PROMOTE refuses.
  local equiv_locals=()
  if [ -f "$MAPS/locals_$name.json" ]; then
    local locals_rc=0
    node --max-old-space-size=8192 "$HERE/name_locals.mjs" apply "$OUT/$name.recon.top.js" "$OUT/rename_$name.json" \
         "$MAPS/locals_$name.json" "$OUT/$name.recon.js" "$OUT/locals_$name.applied.json" || locals_rc=$?
    case "$locals_rc" in
      0) verdict "$name.localNames" pass ;;
      3) verdict "$name.localNames" warn ;;
      *) verdict "$name.localNames" fail; return 1 ;;
    esac
    equiv_locals=(--locals "$OUT/locals_$name.applied.json")
  else
    cp "$OUT/$name.recon.top.js" "$OUT/$name.recon.js"
  fi

  # 4. prove semantic equivalence + syntax. `node --check file.js` is vacuous
  #    here: with no "type":"module" above the file, Node (v25 at least) accepts
  #    an ESM .js containing a syntax error. Feeding it as a module on stdin
  #    makes Node really parse it.
  node --input-type=module --check < "$OUT/$name.recon.js"
  echo "  syntax: OK"; verdict "$name.syntax" pass
  node --max-old-space-size=8192 "$HERE/ast_equiv.mjs" "$PRETTY" "$OUT/$name.recon.js" "$OUT/rename_$name.json" ${equiv_locals[@]+"${equiv_locals[@]}"}
  verdict "$name.astEquivalent" pass

  # 5. binding: where each symbol is, and a version-stable hash of its body.
  node --max-old-space-size=8192 "$HERE/symbol_index.mjs" "$PRETTY" \
       "$OUT/rename_$name.json" "$OUT/symbols_$name.json" --version "$VERSION"
  # 5b. the reverse questions: who refers to whom, which literals (env vars,
  #     log prefixes, RPC methods, paths) each symbol carries. symbol_card.mjs
  #     and doc_coverage.mjs read it so nobody greps the bundle for them.
  node --max-old-space-size=8192 "$HERE/xref.mjs" "$PRETTY" \
       "$OUT/rename_$name.json" "$OUT/xref_$name.json" --version "$VERSION"

  # 6. the other generated artifacts, so they can be compared with (or promoted
  #    into) the committed copies instead of being maintained by hand
  node "$HERE/exports_map.mjs" "$PRETTY" > "$OUT/$name.exports.json" 2>/dev/null
  local inf="$MAPS/inferred_$name.json" sub="$MAPS/subsys_$name.json" table="RENAME_TABLE_$name.md"
  [ -f "$inf" ] || inf=-
  [ -f "$sub" ] || sub=-
  [ "$name" = daemon ] && table=RENAME_TABLE.md
  PKG_VERSION="$VERSION" node "$HERE/gen_rename_table.mjs" "$PRETTY" "$OUT/rename_$name.json" "$inf" "$sub" "$OUT/$table"
  if [ "$name" = daemon ]; then
    rm -rf "$OUT/first-party"
    node "$HERE/extract_functions.mjs" "$OUT/daemon.recon.js" "$OUT/rename_daemon.json" \
         "$MAPS/subsys_daemon.json" "$OUT/first-party" "$PRETTY" "$MAPS/inferred_daemon.json" \
      | sed 's/^/  /'
  fi
}

# Each bundle runs as a background job, in both modes. That is what keeps
# `set -e` alive inside run_bundle: bash disables errexit for a function called
# on the left of `||` or `&&`, so the old serial form `run_bundle x || rc=1`
# returned the status of its LAST command and a NOT EQUIVALENT proof ended the
# build green. A job started with `&` is not in such a context.
rc=0
if [ "$JOBS" = "1" ]; then
  for name in "${NAMES[@]}"; do
    echo "==== $name ===="
    run_bundle "$name" &
    wait "$!" || { rc=1; echo "  $name: FAILED"; }
  done
else
  # Indexed arrays, not associative: macOS ships bash 3.2, where `declare -A`
  # is a syntax error and the whole script dies before running anything.
  pids=()
  for name in "${NAMES[@]}"; do
    run_bundle "$name" > "$OUT/$name.log" 2>&1 &
    pids+=("$!")
  done
  for i in "${!NAMES[@]}"; do
    wait "${pids[$i]}" || rc=1
    echo "==== ${NAMES[$i]} ===="
    cat "$OUT/${NAMES[$i]}.log"
  done
fi
if [ "$rc" -ne 0 ]; then
  echo "FAILED (see logs in $OUT)${MODE_NOTE:+ -- nothing was promoted}"
  exit 1
fi

# The report records the release, and the sha256 of the shipped and the pretty
# file, of every bundle this run read, so a record is tied to bytes, not just a
# version string.
report_args=()
for name in "${NAMES[@]}"; do
  report_args+=(--package "$name=$(var VERSION "$name")" --pretty "$name=$(var PRETTY "$name")")
  [ -z "$(var PKG_DIR "$name")" ] || report_args+=(--shipped "$name=$(var PKG_DIR "$name")")
done
report() {
  node "$HERE/pipeline_report.mjs" "${report_args[@]}" \
       "$OUT" "$OUT/pipeline_report.json" "$OUT/first-party" "${NAMES[@]}"
}

# 7. fresh vs committed. Everything above proved things about $OUT; this is the
#    step that makes those proofs about the files in the repository. In PROMOTE
#    mode there is nothing to compare yet: the committed copies are about to be
#    replaced, and step 12 writes them only after every gate below has passed.
if [ "$PROMOTE" != "1" ]; then
  echo "==== committed artifacts ===="
  report > /dev/null 2>&1
  sync_rc=0
  node "$HERE/promote.mjs" check "$OUT" "$ROOT" "${NAMES[@]}" || sync_rc=$?
  if [ "$MAPS_OVERRIDE" = "1" ]; then
    # The run was generated from other hand-made maps than the committed
    # artifacts were, so a difference says nothing about either; it is listed
    # (the names the copy adds show up here), not judged.
    echo "  unverified: MAPS=$MAPS is not the repository's maps/, so this run cannot say whether"
    echo "  the committed artifacts are in sync. Run without MAPS for a verdict."
    verdict committedInSync unverified
  elif [ "$sync_rc" = "0" ]; then
    verdict committedInSync pass
  elif [ "$sync_rc" = "4" ]; then
    # Every generated artifact carries its bundle's version stamp, so a bundle
    # without one always differs from the committed one. That difference says
    # nothing either way; calling it a pending retarget (as this step used to)
    # implied it did.
    echo "  unverified: a bundle of this run has no package version (no PKG for it), so a stale commit"
    echo "  cannot be told from a pending retarget. Re-run with PKG_DAEMON and PKG_CLI for a verdict."
    verdict committedInSync unverified
  elif [ "$sync_rc" = "3" ]; then
    echo "  pending retarget: committed artifacts are $(versions COMMITTED); this run is $(versions VERSION)."
    echo "  Re-run with PROMOTE=1 once the inferred map has been reviewed (see bump.sh)."
    verdict committedInSync "retarget-pending"
  else
    echo "  FAIL: committed artifacts differ from what the release they claim ($(versions COMMITTED)) produces"
    echo "        (stale, edited by hand, or written by an older version of this pipeline)."
    echo "        Inspect, then re-run with PROMOTE=1."
    verdict committedInSync fail; rc=1
  fi
fi

if [ -d "$DOCS" ]; then
  # 7b. the docs and maps/ must describe the same release, bundle by bundle.
  #     maps/pipeline_report.json "packages" is what CI installs and proves;
  #     docs/.pretty-anchor-target is what the docs' citations were retargeted
  #     to and what CLAUDE.md's upstream check reads. Nothing compared the two,
  #     so they could name different releases with every gate green. They may
  #     differ only while a retarget is in flight: the docs of that bundle moved
  #     to this run's release ahead of the promote. The PROMOTE preflight
  #     already demanded that the docs name every bundle's release.
  echo "==== docs target vs committed record ===="
  if [ "$PROMOTE" = "1" ]; then
    echo "  docs/.pretty-anchor-target = $(versions TARGET) = this run (checked before the run)"
    verdict anchorTargetMatches pass
  else
    target_verdict=pass
    for name in "${NAMES[@]}"; do
      t="$(var TARGET "$name")" c="$(var COMMITTED "$name")" v="$(var VERSION "$name")"
      if [ -z "$t" ]; then
        echo "  FAIL: docs/.pretty-anchor-target names no release for the $name bundle (missing, or malformed: see above)"
        target_verdict=fail
      elif [ "$t" = "$c" ]; then
        echo "  $name: docs/.pretty-anchor-target = maps/pipeline_report.json = $c"
      elif [ "$v" != "unrecorded" ] && [ "$v" != "$c" ] && [ "$t" = "$v" ]; then
        echo "  $name: retarget in flight: docs target $t (this run), maps/ still ${c:-<no committed report>}"
        [ "$target_verdict" = "fail" ] || target_verdict=retarget-pending
      else
        echo "  FAIL: $name: docs/.pretty-anchor-target says $t, maps/pipeline_report.json says"
        echo "        ${c:-<no committed report>} (this run: $v)"
        target_verdict=fail
      fi
    done
    verdict anchorTargetMatches "$target_verdict"
    [ "$target_verdict" != "fail" ] || rc=1
  fi
fi

# 8. the readable tree is what humans read, and every way it can be wrong is
#    silent. Check mode verifies the COMMITTED tree against the bundle; PROMOTE
#    mode verifies the CANDIDATE tree in $OUT, which is what step 12 would write,
#    and so does a MAPS override: the committed tree was generated from the
#    committed maps, and checking it against a copy that names more symbols
#    fails on every name the copy adds.
if [ "$PROMOTE" = "1" ] || [ "$MAPS_OVERRIDE" = "1" ]; then
  FP_WHAT=candidate FP="$OUT/first-party" FP_RECON="$OUT/daemon.recon.js" FP_RENAME="$OUT/rename_daemon.json"
else
  FP_WHAT=committed FP="$ROOT/first-party" FP_RECON="$ROOT/recon/daemon.recon.js" FP_RENAME="$MAPS/rename_daemon.json"
fi
if [ -d "$FP" ] && [ -f "$FP_RECON" ]; then
  echo "==== first-party tree ($FP_WHAT) ===="
  if node "$HERE/verify_first_party.mjs" "$FP" "$FP_RECON" "$FP_RENAME" \
       "$PRETTY_daemon" "$MAPS/inferred_daemon.json" \
       "$MAPS/subsys_daemon.json"; then
    verdict firstPartyTree pass
  else verdict firstPartyTree fail; rc=1; fi
else
  echo "==== first-party tree: skipped (no $FP_WHAT tree at $FP) ===="
  verdict firstPartyTree skipped
fi

if [ -d "$DOCS" ]; then
  # 9. citations, checked by symbol identity. A vanished symbol or a wrong short
  #    name fails the build; a drifted line number does not, because it is
  #    regenerable -- re-run with --fix. The index is always this run's ($OUT),
  #    in both modes.
  echo "==== citations (by symbol identity) ===="
  IDX="$OUT/symbols_daemon.json"; [ -f "$OUT/symbols_cli.json" ] && IDX="$IDX,$OUT/symbols_cli.json"
  if node "$HERE/verify_citations.mjs" "$IDX" \
       --bundle "daemon=$PRETTY_daemon" --bundle "cli=$PRETTY_cli" \
       "$DOCS"/*.md "$ROOT"/*.md "$ROOT/../CLAUDE.md"; then
    verdict citations pass
  else verdict citations fail; rc=1; fi

  # 10. everything step 9 does not own (anchor_forms.mjs): name-bound snippets
  #    `code`（`realName`） (no line; checked inside the symbol's span), and the
  #    legacy line numbers — F2 short-name and F3 snippet citations, unbound
  #    numbers — whose per-doc counts may only decrease against
  #    maps/bare_anchor_baseline.json. All fatal. On a version bump the legacy
  #    lines move with the bundle: retarget them (remap_doc_anchors ->
  #    retarget_docs -> retarget_symbols) before this runs.
  #    check_doc_anchors gets the cli bundle too: without it every F2 citation
  #    qualified `cli.pretty.js:N` was skipped, and the ones that carry no real
  #    name (so verify_citations never sees them) were checked by nothing.
  echo "==== line anchors (short names, snippets, unbound) ===="
  if node "$HERE/check_doc_anchors.mjs" --resolve --index "$IDX" --bundle "cli=$PRETTY_cli" \
       "$PRETTY_daemon" "$DOCS"/*.md \
     && node "$HERE/check_bare_anchors.mjs" --index "$IDX" --bundle "cli=$PRETTY_cli" \
       --baseline "$MAPS/bare_anchor_baseline.json" \
       "$PRETTY_daemon" "$OUT/blocks_daemon.json" "$MAPS/modules_daemon.json" "$DOCS"/*.md; then
    verdict lineAnchors pass
  else verdict lineAnchors fail; rc=1; fi

  # 10b. APPENDIX SETS (check_appendix_sets.mjs, verdict appendixSets): the
  #      three enumerations of INTERNALS Appendix B -- event types written
  #      through createSpineEvent, RPC methods the dispatcher recognises, the
  #      read-only TCP allowlist -- must equal the sets derived from this
  #      run's bundle, index and xref. A citation check binds one name to one
  #      declaration; a claim to list EVERY name is refuted by one the bundle
  #      has and the table lacks, which nothing else sees. --mutate also runs
  #      the comparison on six mutated copies of the doc (a name added, a name
  #      removed, an allowlist name swapped) and requires each to fail.
  echo "==== appendix sets (event types, RPC methods, read-only allowlist) ===="
  if [ -f "$DOCS/AGENT_INTERNALS_ANALYSIS.md" ] && node "$HERE/check_appendix_sets.mjs" --index "$OUT/symbols_daemon.json" \
       --xref "$OUT/xref_daemon.json" --bundle "$PRETTY_daemon" --mutate "$DOCS/AGENT_INTERNALS_ANALYSIS.md"; then
    verdict appendixSets pass
  else verdict appendixSets fail; rc=1; fi

  # 11. the anchor checkers themselves: each must pass a clean synthetic doc,
  #     fail each injected error, and refuse a bundle shifted by one line.
  echo "==== anchor checkers (mutation test) ===="
  if [ ! -f "$OUT/symbols_cli.json" ]; then
    echo "  skipped: needs the cli bundle's symbol index"
    verdict anchorCheckers skipped
  elif node "$HERE/mutate_anchor_checks.mjs" "$PRETTY_daemon" "$PRETTY_cli" "$OUT" "$MAPS/modules_daemon.json"; then
    verdict anchorCheckers pass
  else verdict anchorCheckers fail; rc=1; fi
fi

# 12. one machine-readable record of what this run measured AND concluded. Docs
#     cite THIS instead of restating counts in prose -- the counts in CLAUDE.md,
#     reconstruction/README.md and VERIFICATION.md had drifted into three
#     mutually contradictory values (712 / 733 / 739) precisely because every
#     one of them was hand-copied. It lands in maps/ only with PROMOTE=1, and
#     only together with the artifacts it describes.
echo "==== pipeline report ===="
if [ "$PROMOTE" = "1" ]; then
  if [ "$rc" -ne 0 ]; then
    verdict committedInSync promote-refused
    report
    echo "FAILED: a gate failed against the candidate artifacts in $OUT -- nothing was promoted"
    exit 1
  fi
  report
  echo "==== promote ===="
  if ! node "$HERE/promote.mjs" write "$OUT" "$ROOT" "${NAMES[@]}"; then
    verdict committedInSync promote-refused
    report > /dev/null 2>&1 || true
    echo "FAILED: promote.mjs refused -- nothing was promoted"
    exit 1
  fi
  verdict committedInSync promoted
  report 2> /dev/null || { echo "FAILED: promoted, but the final report could not be regenerated"; exit 1; }
  cp "$OUT/pipeline_report.json" "$MAPS/pipeline_report.json"
else
  report
fi

# every gate's verdict in one line, the ones that are not `pass` spelled out, so a
# FAILED run says which gate without opening pipeline_report.json
node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const out = [];
(function walk(o, p) { for (const [k, v] of Object.entries(o)) { if (v && typeof v === "object") walk(v, p + k + "."); else if (typeof v === "string") out.push([p + k, v]); } })(r.verdicts || {}, "");
// `promoted` is committedInSync after a PROMOTE=1 run wrote the artifacts: not a failure
const other = out.filter(([k, v]) => v !== "pass" && !(k === "committedInSync" && v === "promoted"));
console.log(`==== verdicts: ${out.length - other.length} pass` + (other.length ? `, ${other.length} not: ${other.map(([k, v]) => `${k}=${v}`).join(" ")}` : ""));
' "$OUT/pipeline_report.json" 2> /dev/null || true

[ "$rc" -eq 0 ] || { echo "FAILED"; exit 1; }
echo "DONE -> $OUT"
