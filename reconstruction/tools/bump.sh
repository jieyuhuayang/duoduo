#!/usr/bin/env bash
# Retarget the reconstruction from one upstream release to the next.
#
# rebuild.sh alone is NOT enough for a version bump. esbuild re-mangles every
# identifier on every build, so the RE-inferred name map (maps/inferred_*.json)
# is keyed by short names that now mean something else — reusing it verbatim
# silently mislabels code. This script does the bump correctly:
#
#   0. check that OLD is the release the committed maps describe
#   1. structural fingerprint match between the two releases
#   2. carry the inferred names across: first by persistent id where
#      maps/ids_<bundle>.json exists (symbol_ids.mjs resolve on NEW: the id is
#      a hash of the declaration's content, with a named-callee or ordinal
#      disambiguator for twins), then, for the names the ids did not resolve,
#      on structural identity (remap_inferred.mjs); a twin body (one
#      signature, several declarations) by the in-order alignment of every
#      top-level statement (align_releases.mjs). Only what neither carries is
#      RE-ANCHOR.
#   3. run the module gate on NEW and build NEW's own rename map, then list the
#      first-party names that still need a subsystem
#   4. pair the changed/added declarations so the delta is reviewable
#   5. emit per-declaration cross-version diffs (readable line diff, alpha-
#      normalized form, literal delta), in one vocabulary of real names
#   5b. the plain-text delta (package files outside the bundles, and upstream's
#      repository between the two release tags), and impact.md / impact.json:
#      every doc citation of changed code by priority, what no doc covers yet,
#      the candidates for each RE-ANCHOR name, ranked by callers, callees and
#      strings (impact_report.mjs, anchor_candidates.mjs), and the literal delta
#      of the bundles rebuild.sh does not reconstruct (bundle_literals.mjs)
#   6. hand off, printing the rest of the bump in the order the gates accept:
#      record the inferred-name baseline, a check-mode rebuild.sh (with PKG, so
#      the beautify-fidelity proof runs), retarget the docs against that run,
#      and only then PROMOTE=1
#
# Anything reported as RE-ANCHOR in step 2 needs a human/agent pass with
# locate_by_anchor.mjs (pick a string literal unique to that function, look it
# up in the new bundle) before step 6 is trustworthy. Inferred names also sit on
# module initialisers (init...Module) and literal constants (UPPER_SNAKE; see
# verify_inferred.mjs). An initialiser's fingerprint covers the list of modules
# it initialises, so one new import makes it RE-ANCHOR: relocate it on a string
# literal it assigns. A constant carries across only when its literal is
# unchanged (and, AMBIGUOUS, not when another constant now has the same one);
# a changed literal is a changed constant, which verify_inferred.mjs refuses
# until the citations of it are re-read and the baseline re-recorded.
# locate_by_anchor.mjs prints the kind of each hit; record a hit only for a
# name of that kind.
#
# The hand-off order is not a preference. PROMOTE=1 is refused unless
# docs/.pretty-anchor-target already names the new release of the bundle (rebuild.sh
# preflight) and every verdict is `pass` (promote.mjs), and an unrecorded
# inferred-name baseline is `warn`. The hand-off used to print PROMOTE first,
# the baseline after it and no doc step at all, so following it line by line
# on a real bump was refused at the preflight every time.
#
# Why step 0 and step 3 exist:
#   - the OLD side of every step here is read through the COMMITTED maps (rename,
#     inferred, exports). If OLD is not the release those maps were generated
#     from, every old-side label is another function's name, and remap_inferred
#     carries names from the wrong base. bundle_guard.mjs proves the match: each
#     committed symbol's short name must sit on its recorded line of OLD.
#   - diff_decls used to get the OLD rename map for BOTH sides, so every new
#     short name was labelled with whatever that spelling meant in the previous
#     release -- the `nX` hazard remap_inferred.mjs exists to prevent (v0.6.1
#     rehydrateSessionState, v0.6.2 the trace logger). NEW's labels now come from
#     NEW's own export blocks plus the carried inferred names.
#
# Usage (each side: a dir of *.pretty.js, or the shipped dist/release dir):
#   OLD=<dir> NEW=<dir> [PKG_NEW=<dist/release>] bash bump.sh
#   PKG_OLD=<dist/release> PKG_NEW=<dist/release> [BUNDLES="cli"] [PKG_DAEMON=<v0.9.1 dist/release>] bash bump.sh
# PKG_* sides are beautified here with the pinned js-beautify. Given both NEW
# and PKG_NEW, NEW is first proven to be PKG_NEW beautified (ast_equiv.mjs).
# Without PKG_NEW nothing ties NEW to a release, and the printed hand-off needs
# the release's dist/release dir filled in: `BEAUTIFIED=$NEW` alone skips the
# beautify-fidelity proof and stamps the build "unrecorded".
# BUNDLES="cli" names the bundles to bump; default: those a new release can
# still move (releases.mjs movable), i.e. the cli since the daemon was frozen at
# v0.9.1 (from v0.10.0 on daemon.js is a launcher of the native kernel, which
# this script refuses as a daemon side). A bump up to v0.9.1, such as a replay,
# passes BUNDLES="daemon cli". The bundles left out are HELD: nothing is
# computed for them, but the docs cite them too, so the citation tools of the
# hand-off need the held bundle's pretty file and index, and the check-mode run
# needs its dist/release. PKG_DAEMON (PKG_CLI for a held cli) names that
# install; without it PKG_OLD serves when it is the release the held maps
# describe, and otherwise the hand-off prints a placeholder and the impact
# report leaves out the acks of paragraphs that cite the held bundle.
# Only daemon and cli exist here -- the same NAMES as rebuild.sh; the other
# bundles carry no first-party export table to retarget.
# MAPS=<dir> reads the committed maps from elsewhere and DOCS=<dir> the docs the
# impact report cites (replay_bump.sh: the record of the OLD release).
# Writes only under $OUT (default reconstruction/.build/bump); never into maps/.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$HERE/../.build/bump}"
MAPS="${MAPS:-$HERE/../maps}"
# DOCS= points the impact report at another docs tree (replay_bump.sh: the docs of OLD)
DOCS="${DOCS:-$(cd "$HERE/../.." && pwd)/docs}"
RELEASES="$HERE/releases.mjs"
mkdir -p "$OUT"
BEAUTIFY="$HERE/node_modules/.bin/js-beautify"

read -r -a NAMES <<< "${BUNDLES:-$(node "$RELEASES" movable)}"
read -r -a ALL <<< "$(node "$RELEASES" bundles)"
HELD=()
for name in "${NAMES[@]}"; do
  case " ${ALL[*]} " in *" $name "*) ;; *) echo "BUNDLES: \"$name\" is not one of: ${ALL[*]}"; exit 2 ;; esac
done
for name in "${ALL[@]}"; do case " ${NAMES[*]} " in *" $name "*) ;; *) HELD+=("$name") ;; esac; done
in_bump() { case " ${NAMES[*]} " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }
upper() { printf '%s' "$1" | tr '[:lower:]' '[:upper:]'; }

committed() { node "$RELEASES" report "$MAPS/pipeline_report.json" "$1"; }
COMMITTED_VERSION="$(committed "${NAMES[0]}")"
for name in "${NAMES[@]}"; do
  [ "$(committed "$name")" = "$COMMITTED_VERSION" ] || {
    echo "maps/ describe ${NAMES[0]} $COMMITTED_VERSION but $name $(committed "$name"): one OLD cannot be both. Bump them one at a time (BUNDLES=$name)"; exit 2; }
done
pkg_version() { local v; v="$(node "$RELEASES" pkg "$1")"; echo "${v:+${v#v}}" | sed 's/^$/?/'; }
echo "==== bump of ${NAMES[*]} from $COMMITTED_VERSION${HELD[0]+ (held: $(for h in "${HELD[@]}"; do printf '%s %s ' "$h" "$(committed "$h")"; done))} ===="
# a daemon side that is not a daemon bundle is refused here, not later as every inferred name lost
if in_bump daemon; then
  for f in "${PKG_OLD:+$PKG_OLD/daemon.js}" "${PKG_NEW:+$PKG_NEW/daemon.js}" "${OLD:+$OLD/daemon.pretty.js}" "${NEW:+$NEW/daemon.pretty.js}"; do
    [ -z "$f" ] || node "$RELEASES" require-daemon "$f" || { echo "bump the cli alone: BUNDLES=cli"; exit 1; }
  done
fi

# beautify <dist/release dir> <outdir>: the same pinned formatter as rebuild.sh
beautify() {
  [ -x "$BEAUTIFY" ] || { echo "js-beautify missing -- run: (cd $HERE && npm ci)"; exit 1; }
  mkdir -p "$2"
  for name in "${NAMES[@]}"; do
    node --max-old-space-size=8192 "$BEAUTIFY" "$1/$name.js" > "$2/$name.pretty.js"
  done
}

if [ -z "${OLD:-}" ]; then
  if [ -z "${PKG_OLD:-}" ]; then
    echo "set OLD=dir with the previous release's *.pretty.js, or PKG_OLD=its dist/release dir, e.g."
    echo "  npm install --prefix /tmp/duoduo-old @openduo/duoduo@${COMMITTED_VERSION#v} --ignore-scripts"
    echo "  PKG_OLD=/tmp/duoduo-old/node_modules/@openduo/duoduo/dist/release"
    exit 2
  fi
  echo "==== beautify OLD ($PKG_OLD, v$(pkg_version "$PKG_OLD")) ===="
  OLD="$OUT/pretty_old"; beautify "$PKG_OLD" "$OLD"
fi
NEW_GIVEN="${NEW:-}"
if [ -z "$NEW_GIVEN" ]; then
  PKG_NEW="${PKG_NEW:?set NEW=dir with the new release *.pretty.js, or PKG_NEW=its dist/release dir}"
  echo "==== beautify NEW ($PKG_NEW, v$(pkg_version "$PKG_NEW")) ===="
  NEW="$OUT/pretty_new"; beautify "$PKG_NEW" "$NEW"
fi
if [ -n "${PKG_NEW:-}" ]; then NEW_LABEL="v$(pkg_version "$PKG_NEW")"; else NEW_LABEL="new"; fi

# the held bundles: HELD_PKG_<bundle> is the dist/release the hand-off prints,
# HELD_PRETTY_<bundle> its beautified file (empty when no install is at hand).
# Leftovers of an earlier run that did bump them must not be read as this run's.
for name in ${HELD[@]+"${HELD[@]}"}; do
  rm -rf "$OUT/diff/$name"
  for f in fp pairs pairing align inferred ids unmatched reanchor blocks rename published docmap; do rm -f "$OUT/${f}_$name".*; done
  rm -f "$OUT/doclines_$name.txt" "$OUT/$name.exports.new.json" "$OUT/pretty_old/$name.pretty.js" "$OUT/pretty_new/$name.pretty.js"
  hv="$(committed "$name")" own="PKG_$(upper "$name")"
  hp="${!own:-}"
  if [ -n "$hp" ]; then
    [ "$(node "$RELEASES" pkg "$hp")" = "$hv" ] || { echo "$own=$hp is v$(pkg_version "$hp"), but maps/ describe $name $hv, which this bump holds"; exit 2; }
  elif [ -n "${PKG_OLD:-}" ] && [ "$(node "$RELEASES" pkg "$PKG_OLD")" = "$hv" ]; then hp="$PKG_OLD"; fi
  pretty=""
  if [ -n "$hp" ]; then
    echo "==== beautify $name $hv (held) ===="
    [ -x "$BEAUTIFY" ] || { echo "js-beautify missing -- run: (cd $HERE && npm ci)"; exit 1; }
    mkdir -p "$OUT/pretty_held"
    pretty="$OUT/pretty_held/$name.pretty.js"
    node --max-old-space-size=8192 "$BEAUTIFY" "$hp/$name.js" > "$pretty"
  else
    echo "  $name $hv is held, but no install of it is at hand (set $own): its citations get no ack verdict"
  fi
  printf -v "HELD_PKG_$name" '%s' "${hp:-<dist/release of an installed @openduo/duoduo@${hv#v}>}"
  printf -v "HELD_PRETTY_$name" '%s' "$pretty"
done
for name in "${NAMES[@]}"; do
  for side in "$OLD" "$NEW"; do
    [ -f "$side/$name.pretty.js" ] || { echo "missing $side/$name.pretty.js"; exit 2; }
  done
done
if [ -n "$NEW_GIVEN" ] && [ -n "${PKG_NEW:-}" ]; then
  echo "==== NEW is PKG_NEW beautified? (ast_equiv) ===="
  for name in "${NAMES[@]}"; do
    node --max-old-space-size=8192 "$HERE/ast_equiv.mjs" "$PKG_NEW/$name.js" "$NEW/$name.pretty.js" | sed "s/^/  $name: /"
  done
fi

# 0. OLD must be the release the committed maps describe
# (matches <pretty.js> <symbols.json>: every indexed symbol is on its line)
matches() {
  node --input-type=module -e '
    const [guard, pretty, index] = process.argv.slice(1);
    const { pathToFileURL } = await import("node:url");
    const fs = await import("node:fs");
    const { assertBundleMatchesIndex, loadIndex } = await import(pathToFileURL(guard).href);
    assertBundleMatchesIndex(fs.readFileSync(pretty, "utf8").split("\n"), loadIndex(index), pretty);
  ' "$HERE/bundle_guard.mjs" "$1" "$2"
}
for name in ${HELD[@]+"${HELD[@]}"}; do
  v="HELD_PRETTY_$name"
  [ -z "${!v}" ] || matches "${!v}" "$MAPS/symbols_$name.json" || { echo "  $name: the held install is not the one maps/ was generated from"; exit 1; }
done
echo "==== OLD vs committed maps ($COMMITTED_VERSION) ===="
for name in "${NAMES[@]}"; do
  matches "$OLD/$name.pretty.js" "$MAPS/symbols_$name.json" \
    || { echo "  $name: OLD is not the release maps/ was generated from -- bump from $COMMITTED_VERSION"; exit 1; }
  echo "  $name: OLD matches maps/symbols_$name.json"
  # ...and so must the inferred-name map. bundle_guard reads only the generated
  # index, which stays on OLD until PROMOTE; the hand-made inferred map does not:
  # once the carried map is copied into maps/ (after review, step 2 of the bump)
  # it is keyed by NEW's short names, and a second bump.sh would carry it across
  # again, from the wrong base, onto the wrong declarations, with every later
  # gate passing. verify_inferred.mjs check against OLD catches that state.
  INF="$MAPS/inferred_$name.json" SHP="$MAPS/inferred_$name.shape.json"
  if [ -f "$INF" ] && [ -f "$SHP" ]; then
    if ! node --max-old-space-size=8192 "$HERE/verify_inferred.mjs" check "$OLD/$name.pretty.js" "$INF" "$SHP" >"$OUT/inferred_$name.old-check.log" 2>&1; then
      echo "  $name: maps/inferred_$name.json does not describe OLD (see $OUT/inferred_$name.old-check.log)."
      echo "  It has probably been replaced by a carried map already; bump.sh must start from the"
      echo "  committed one: git checkout origin/main -- reconstruction/maps/inferred_$name.json reconstruction/maps/inferred_$name.shape.json"
      exit 1
    fi
    echo "  $name: maps/inferred_$name.json describes OLD"
  fi
  # ...and the ids map must resolve to that inferred map on OLD: the two are
  # one record (rebuild.sh gate idsResolve), and a bump reads the ids
  IDS="$MAPS/ids_$name.json"
  if [ -f "$IDS" ] && [ -f "$INF" ]; then
    if ! node --max-old-space-size=8192 "$HERE/symbol_ids.mjs" check "$OLD/$name.pretty.js" "$IDS" "$INF" >"$OUT/ids_$name.old-check.log" 2>&1; then
      echo "  $name: maps/ids_$name.json does not resolve to maps/inferred_$name.json on OLD (see $OUT/ids_$name.old-check.log)."
      echo "  The two maps are out of step: restore both from origin/main (git checkout origin/main -- reconstruction/maps/ids_$name.json reconstruction/maps/inferred_$name.json)"
      exit 1
    fi
    echo "  $name: maps/ids_$name.json resolves to maps/inferred_$name.json on OLD"
  fi
done

gate_failed=()
changed=()   # bundles with an fp_/pairs_ file, i.e. whose doc line numbers move
for name in "${NAMES[@]}"; do
  echo "==== $name ===="
  # a previous run into the same $OUT must not leave diffs or carried names
  # behind for impact_report.mjs to read as this run's
  rm -rf "$OUT/diff/$name" "$OUT/fp_$name.json" "$OUT/pairs_$name.json" "$OUT/align_$name.json" "$OUT/inferred_$name.json"
  rm -f "$OUT/rename_$name.new.json" "$OUT/pairing_$name.json" "$OUT/reanchor_$name.json" "$OUT/reanchor_$name.md"
  if cmp -s "$OLD/$name.pretty.js" "$NEW/$name.pretty.js"; then
    echo "  unchanged between releases (byte-identical) — nothing to re-derive"
    continue
  fi
  changed+=("$name")

  echo "-- structural fingerprint match"
  node --max-old-space-size=8192 "$HERE/fingerprint_match.mjs" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" "$OUT/fp_$name.json"

  # the pairing of the two releases (identical, twin by order, positional,
  # similar) comes first: the carry step proposes a new short name for every
  # RE-ANCHOR entry from it
  echo "-- pair changed/added declarations"
  node --max-old-space-size=8192 "$HERE/pair_changes.mjs" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" "$OUT/fp_$name.json" "$OUT/pairs_$name.json"
  node --max-old-space-size=8192 "$HERE/pair_releases.mjs" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" "$OUT/fp_$name.json" "$OUT/pairs_$name.json" "$OUT/pairing_$name.json"
  # every top-level statement aligned in order: settles twin bodies by their
  # neighbours (remap_inferred --align) and retarget_snippets reads it to
  # rewrite snippets of declarations whose text did not change
  node --max-old-space-size=8192 "$HERE/align_releases.mjs" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" "$OUT/align_$name.json"

  INF="$MAPS/inferred_$name.json"
  IDS="$MAPS/ids_$name.json"
  NEW_INF="$OUT/inferred_$name.json"
  rm -f "$NEW_INF" "$OUT/inferred_$name.ids.json" "$OUT/inferred_$name.unresolved.json" "$OUT/ids_$name.resolve.json"
  # NEW's export blocks first: the ids' callee sets and the module gate both read them
  node --max-old-space-size=8192 "$HERE/export_blocks.mjs" "$NEW/$name.pretty.js" --json "$OUT/blocks_$name.new.json"
  if [ -f "$INF" ]; then
    REMAP_IN="$INF"
    if [ -f "$IDS" ]; then
      # the names whose content-derived id still resolves on NEW are carried
      # here; only the rest goes through the structural carry below, and only
      # what that cannot place either is RE-ANCHOR
      echo "-- carry inferred names by persistent id (symbol_ids.mjs resolve on NEW)"
      node --max-old-space-size=8192 "$HERE/symbol_ids.mjs" resolve "$NEW/$name.pretty.js" "$IDS" "$OUT/inferred_$name.ids.json" \
        --order "$INF" --blocks "$OUT/blocks_$name.new.json" --report "$OUT/ids_$name.resolve.json" 2>&1 | sed 's/^/   /'
      node -e '
        const fs = require("fs");
        const [infP, idsP, outP] = process.argv.slice(1);
        const inf = JSON.parse(fs.readFileSync(infP, "utf8"));
        const byId = new Set(Object.values(JSON.parse(fs.readFileSync(idsP, "utf8"))));
        const out = {};
        for (const [s, r] of Object.entries(inf)) if (!byId.has(r)) out[s] = r;
        fs.writeFileSync(outP, JSON.stringify(out, null, 2) + "\n");
        console.error(`   ${Object.keys(inf).length - Object.keys(out).length} of ${Object.keys(inf).length} carried by id; ${Object.keys(out).length} go to the structural carry`);
      ' "$INF" "$OUT/inferred_$name.ids.json" "$OUT/inferred_$name.unresolved.json"
      REMAP_IN="$OUT/inferred_$name.unresolved.json"
    fi
    echo "-- carry inferred names across the bump$([ -f "$IDS" ] && echo " (the names the ids did not resolve)")"
    node "$HERE/remap_inferred.mjs" --pairing "$OUT/pairing_$name.json" --align "$OUT/align_$name.json" "$OUT/fp_$name.json" "$REMAP_IN" "$NEW_INF"
    if [ -f "$IDS" ]; then
      # the carried map: the id-resolved names plus the structural carry of the
      # rest, in the old map's order. The id is exact identity, so on a clash
      # (two reals on one new short, or one real placed differently) the
      # structural carry yields and that name stays RE-ANCHOR.
      node -e '
        const fs = require("fs");
        const [infP, idsP, remapP, outP] = process.argv.slice(1);
        const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
        const inf = read(infP), ids = read(idsP), remap = read(remapP);
        const byReal = new Map(Object.entries(ids).map(([s, r]) => [r, s]));
        for (const [s, r] of Object.entries(remap)) {
          if (byReal.has(r)) { if (byReal.get(r) !== s) console.error(`   CONFLICT ${r}: id -> ${byReal.get(r)}, structural carry -> ${s}; keeping the id`); continue; }
          if (Object.hasOwn(ids, s)) { console.error(`   CONFLICT ${s}: the id puts ${ids[s]} there, the structural carry ${r}; keeping the id, ${r} stays RE-ANCHOR`); continue; }
          byReal.set(r, s);
        }
        const out = {};
        for (const r of Object.values(inf)) if (byReal.has(r)) out[byReal.get(r)] = r;
        for (const [r, s] of byReal) if (!Object.hasOwn(out, s)) out[s] = r;
        fs.writeFileSync(outP, JSON.stringify(out, null, 2) + "\n");
        console.error(`   carried ${Object.keys(ids).length} by id + ${Object.keys(out).length - Object.keys(ids).length} by structure = ${Object.keys(out).length} of ${Object.keys(inf).length}`);
      ' "$INF" "$OUT/inferred_$name.ids.json" "$NEW_INF" "$NEW_INF"
      echo "   review $NEW_INF (and the PROPOSED entries in $OUT/inferred_$name.proposed.json); the hand-off below"
      echo "   writes maps/ from it through the ids (assign --rekey, then resolve): do not cp it into maps/"
    else
      echo "   review $NEW_INF (and the PROPOSED entries in $OUT/inferred_$name.proposed.json), then, as the LAST step of the review: cp $NEW_INF $INF"
      echo "   (afterwards bump.sh refuses to run again until $INF is restored from origin/main)"
    fi
  fi

  # NEW's own names: its export blocks through the module gate, plus the carried
  # inferred names. A gate failure is the expected signal for a new upstream
  # module, not a reason to stop reviewing the rest -- the NEW side just goes
  # unlabelled until maps/modules_$name.json records a decision for it.
  echo "-- module gate + rename map on NEW"
  NEW_MAP="$OUT/rename_$name.new.json"
  rm -f "$NEW_MAP"
  if ! node "$HERE/build_rename.mjs" --unmatched "$OUT/unmatched_$name.json" "$OUT/blocks_$name.new.json" "$MAPS/modules_$name.json" "$NEW_INF" "$NEW_MAP"; then
    gate_failed+=("$name")
    rm -f "$NEW_MAP"
    # the evidence for the decision: which installed package exports the block's
    # names, and whether its code refers to first-party bindings. The package's
    # own node_modules, the one bundled in dist/release, and the install prefix's
    # (where npm hoists dependencies), when PKG_NEW says where the release is.
    if [ -n "${PKG_NEW:-}" ] && [ -f "$OUT/unmatched_$name.json" ]; then
      node --max-old-space-size=8192 "$HERE/module_owner_hint.mjs" "$OUT/unmatched_$name.json" "$NEW/$name.pretty.js" \
        "$PKG_NEW/node_modules" "$PKG_NEW/../../node_modules" "$PKG_NEW/../../../.." || true
    fi
    echo "   module gate FAILED on NEW: decide the block(s) above in maps/modules_$name.json; NEW-side diff labels are omitted"
  fi

  # the same completeness rule extract_functions.mjs enforces at rebuild time.
  # A name remap_inferred.mjs reported RE-ANCHOR is in the old inferred map and
  # not (yet) in the carried one, so NEW's rename map lacks it -- but the
  # function is usually still there, only unlocated (v0.8.2 -> v0.8.3:
  # drainSessionMailbox). It used to be listed as "gone upstream, drop from the
  # subsystem map"; doing that left the name without a subsystem once it was
  # re-anchored, and extract_functions.mjs then failed the rebuild.
  SUB="$MAPS/subsys_$name.json"
  if [ -f "$NEW_MAP" ] && [ -f "$SUB" ]; then
    node -e '
      const fs = require("fs");
      const read = (p) => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
      const [map, sub, oldInf, newInf] = process.argv.slice(1).map(read);
      const real = new Set(Object.values(map));
      const carried = new Set(Object.values(newInf));
      const reanchor = new Set(Object.values(oldInf).filter(n => !carried.has(n)));
      const unfiled = [...real].filter(n => !Object.hasOwn(sub, n)).sort();
      const missing = Object.keys(sub).filter(n => !real.has(n));
      const pending = missing.filter(n => reanchor.has(n)).sort();
      const gone = missing.filter(n => !reanchor.has(n)).sort();
      console.error(`   need a subsystem (${unfiled.length}): ${unfiled.join(", ") || "(none)"}`);
      console.error(`   RE-ANCHOR pending, keep the subsystem entry (${pending.length}): ${pending.join(", ") || "(none)"}`);
      console.error(`   gone upstream, drop from the subsystem map (${gone.length}): ${gone.join(", ") || "(none)"}`);
    ' "$NEW_MAP" "$SUB" "$INF" "$NEW_INF"
  fi

  echo "-- emit per-declaration cross-version diffs"
  node --max-old-space-size=8192 "$HERE/diff_decls.mjs" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" "$OUT/pairs_$name.json" "$OUT/diff/$name" \
    "$MAPS/rename_$name.json" "$NEW_MAP" \
    --fp "$OUT/fp_$name.json" --old-label "$COMMITTED_VERSION" --new-label "$NEW_LABEL"

  echo "-- authoritative export-name delta (added/removed real names)"
  node "$HERE/exports_map.mjs" "$NEW/$name.pretty.js" > "$OUT/$name.exports.new.json" 2>/dev/null
  node -e '
    const fs=require("fs");
    const [a,b]=process.argv.slice(1);
    const A=Object.keys(JSON.parse(fs.readFileSync(a,"utf8")));
    const B=Object.keys(JSON.parse(fs.readFileSync(b,"utf8")));
    const sa=new Set(A), sb=new Set(B);
    const add=B.filter(x=>!sa.has(x)), del=A.filter(x=>!sb.has(x));
    console.error("   + " + (add.length?add.join(", "):"(none)"));
    console.error("   - " + (del.length?del.join(", "):"(none)"));
  ' "$MAPS/$name.exports.json" "$OUT/$name.exports.new.json"
done

# 5b. what upstream says in plain text, and which doc statements the delta touches
ROOT="$(cd "$HERE/../.." && pwd)"
echo "==== plain-text delta ===="
rm -rf "$OUT/plaintext"
pt=()
if [ -n "${PKG_OLD:-}" ] && [ -n "${PKG_NEW:-}" ]; then pt+=(--pkg "$PKG_OLD/../.." "$PKG_NEW/../.."); fi
if git -C "$ROOT" rev-parse -q --verify "refs/tags/$COMMITTED_VERSION" >/dev/null &&
   git -C "$ROOT" rev-parse -q --verify "refs/tags/$NEW_LABEL" >/dev/null; then
  pt+=(--git "$ROOT" "$COMMITTED_VERSION" "$NEW_LABEL")
fi
if [ "${#pt[@]}" -gt 0 ]; then node "$HERE/plaintext_delta.mjs" --out "$OUT/plaintext" "${pt[@]}"
else echo "  skipped: needs PKG_OLD and PKG_NEW, or both release tags in this clone (git fetch upstream --tags)"; fi
# the bundles rebuild.sh does not reconstruct change too (v0.8.5: the
# Feishu adapter's reactions and attachment zone); their literal delta is what
# can be compared without names
rm -rf "$OUT/literals"
if [ -n "${PKG_OLD:-}" ] && [ -n "${PKG_NEW:-}" ]; then
  echo "==== literal delta of the bundles outside the pipeline ===="
  node --max-old-space-size=8192 "$HERE/bundle_literals.mjs" --old "$PKG_OLD" --new "$PKG_NEW" --out "$OUT/literals" "$DOCS"/*.md "$ROOT/CLAUDE.md" | sed 's/^/  /'
fi
# 5c. upstream's own spelling: @openduo/protocol ships its TypeScript source next to
# the release, and match_published_source.mjs maps it onto NEW. Run here, before any
# naming, because a name registered first and renamed to upstream's spelling later
# changes the context hash of every local next to it (v0.8.10: one late rename,
# isShareStopKindParams -> isDashboardShareStopParams, cost a third check-mode run).
PROTO=""
if [ -n "${PKG_NEW:-}" ]; then
  for d in "$PKG_NEW/node_modules" "$PKG_NEW/../../node_modules" "$PKG_NEW/../../../.."; do
    if [ -d "$d/@openduo/protocol/src" ]; then PROTO="$(cd "$d/@openduo/protocol/src" && pwd)"; break; fi
  done
fi
rm -f "$OUT/published_daemon.json"
if in_bump daemon && [ -n "$PROTO" ] && [ -f "$OUT/rename_daemon.new.json" ]; then
  PROTO_VERSION="$(node -p 'require(process.argv[1]).version' "$PROTO/../package.json")"
  echo "==== upstream spelling (@openduo/protocol@$PROTO_VERSION source) ===="
  node --max-old-space-size=8192 "$HERE/match_published_source.mjs" --src "$PROTO" --package "@openduo/protocol@$PROTO_VERSION" \
    --rename "$OUT/rename_daemon.new.json" --inferred "$OUT/inferred_daemon.json" --report "$OUT/published_daemon.json" \
    "$NEW/daemon.pretty.js" > "$OUT/published_daemon.txt" 2>&1 || true
  tail -1 "$OUT/published_daemon.txt" | sed 's/^/  /'
  grep -E '^(conflict|unique|ordered) ' "$OUT/published_daemon.txt" | sed 's/^/  /' || true
elif ! in_bump daemon; then
  echo "==== upstream spelling: skipped (the matcher reads the daemon bundle, which this bump holds) ===="
else
  echo "==== upstream spelling: skipped (needs PKG_NEW with @openduo/protocol installed beside it, and the module gate passing) ===="
fi
echo "==== impact on the docs ===="
# a bundle that did not change is read like a held one: the committed names are
# its names on both sides
held_args=()
for name in "${ALL[@]}"; do
  if ! in_bump "$name"; then v="HELD_PRETTY_$name"; held_args+=(--held "$name${!v:+=${!v}}")
  elif [ ! -f "$OUT/fp_$name.json" ]; then held_args+=(--held "$name=$NEW/$name.pretty.js"); fi
done
node "$HERE/impact_report.mjs" --bump "$OUT" --old "$OLD" --new "$NEW" --maps "$MAPS" ${held_args[@]+"${held_args[@]}"} \
  --old-label "$COMMITTED_VERSION" --new-label "$NEW_LABEL" "$DOCS"/*.md "$ROOT/CLAUDE.md"

# witnesses for every RE-ANCHOR candidate (string literals only the old body had),
# and the bodies of the ones nothing witnesses, for the review below
echo "==== RE-ANCHOR confirmation ===="
for name in "${NAMES[@]}"; do
  [ -f "$OUT/inferred_$name.json" ] || continue
  node --max-old-space-size=8192 "$HERE/confirm_reanchor.mjs" --impact "$OUT/impact.json" --bundle "$name" \
    --proposed "$OUT/inferred_$name.proposed.json" --md "$OUT/reanchor_$name.md" --json "$OUT/reanchor_$name.json" \
    --rename-old "$MAPS/rename_$name.json" --rename-new "$OUT/rename_$name.new.json" --blocks-new "$OUT/blocks_$name.new.json" --inferred-new "$OUT/inferred_$name.json" --pairing "$OUT/pairing_$name.json" \
    "$OLD/$name.pretty.js" "$NEW/$name.pretty.js" | sed 's/^/  /'
done

# 6. the hand-off, in the only order the gates accept (header)
if [ -n "${PKG_NEW:-}" ]; then P="$PKG_NEW" V="v$(pkg_version "$PKG_NEW")"
else P="<the new release's dist/release dir>" V="<vX.Y.Z>"; fi
R="$(cd "$HERE/.." && pwd)/.build"   # the check-mode run's OUT: the docs are retargeted against its artifacts
# per bundle: the dist/release the run reads (P_), its release (V_) and the
# pretty file that run writes (F_). PKGS is how rebuild.sh is called.
PKGS="" VS="" IDXS="" PRETTIES=""
for name in "${ALL[@]}"; do
  if in_bump "$name"; then bp="$P" bv="$V"; else v="HELD_PKG_$name"; bp="${!v}" bv="$(committed "$name")"; fi
  printf -v "F_$name" '%s' "$R/beautified/$bv/$name.pretty.js"
  PKGS="${PKGS:+$PKGS }PKG_$(upper "$name")=$bp"
  VS="${VS:+$VS,}$name=$bv"
  IDXS="${IDXS:+$IDXS,}$R/symbols_$name.json"
  PRETTIES="${PRETTIES:+$PRETTIES }--bundle $name=$R/beautified/$bv/$name.pretty.js"
done
[ "${#HELD[@]}" -gt 0 ] || PKGS="PKG=$P"
STAMP=""; for name in "${NAMES[@]}"; do STAMP="${STAMP:+$STAMP,}$name=$V"; done
echo
echo "read $OUT/impact.md first: the plain-text delta, the changed declarations with their"
echo "readable diffs, every doc citation of changed code by priority, and a suggested declaration"
echo "for each RE-ANCHOR name. Relocate every RE-ANCHOR name, copy the reviewed inferred map(s)"
echo "into maps/, file new first-party names under a subsystem, then, in this order:"
echo "  0. RE-ANCHOR: $OUT/reanchor_<bundle>.md lists each candidate with its witnesses; read the"
echo "     two bodies printed there for every one that is not 'confirmed', then write the confirmed"
echo "     ones and those you accepted into the bump's map (a dropped or moved name: leave it out):"
for name in "${NAMES[@]}"; do
  [ -f "$OUT/inferred_$name.json" ] && echo "     node $HERE/confirm_reanchor.mjs --impact $OUT/impact.json --bundle $name --proposed $OUT/inferred_$name.proposed.json --rename-old $MAPS/rename_$name.json --rename-new $OUT/rename_$name.new.json --blocks-new $OUT/blocks_$name.new.json --inferred-new $OUT/inferred_$name.json --pairing $OUT/pairing_$name.json --write $OUT/inferred_$name.json [--accept <oldShort>[=<newShort>]]... $OLD/$name.pretty.js $NEW/$name.pretty.js"
done
echo "  0b. where maps/ids_<bundle>.json exists, the ids map is the record and the short-keyed map is"
echo "     regenerated from it: give the re-anchored names their new ids (assign --rekey reads the"
echo "     reviewed bump map; a name you dropped is removed), write maps/inferred_<bundle>.json with"
echo "     resolve, and check that it is the reviewed map (compare, never cp):"
for name in "${NAMES[@]}"; do
  if [ -f "$MAPS/ids_$name.json" ] && [ -f "$OUT/inferred_$name.json" ]; then
    echo "     node $HERE/symbol_ids.mjs assign --rekey $NEW/$name.pretty.js $OUT/inferred_$name.json $MAPS/ids_$name.json --version $V --blocks $OUT/blocks_$name.new.json"
    echo "     node $HERE/symbol_ids.mjs resolve $NEW/$name.pretty.js $MAPS/ids_$name.json $MAPS/inferred_$name.json --order $OUT/inferred_$name.json --blocks $OUT/blocks_$name.new.json"
    echo "     node $HERE/symbol_ids.mjs check $NEW/$name.pretty.js $MAPS/ids_$name.json $OUT/inferred_$name.json --blocks $OUT/blocks_$name.new.json"
  fi
done
echo "     (a bundle without an ids map: cp the reviewed map into maps/ as the last step of its review;"
echo "     names registered later with name_symbol.mjs get their id at registration)"
echo "  1. record the reviewed inferred names as the shape baseline (an unrecorded one is"
echo "     inferredNames=warn, which promote.mjs refuses):"
for name in "${NAMES[@]}"; do
  [ ! -f "$MAPS/inferred_$name.json" ] || echo "     PKG_VERSION=$V node $HERE/verify_inferred.mjs record $NEW/$name.pretty.js $MAPS/inferred_$name.json $MAPS/inferred_$name.shape.json"
done
echo "  2. a check-mode run; committedInSync=retarget-pending and failing citations/line anchors"
echo "     are expected here -- it produces the index step 3 retargets the docs against."
if in_bump daemon; then
  echo "     Leave a daemon.localNames=warn for step 3e: local names are keyed by the text around them,"
  echo "     top-level names included, so they come after the last name_symbol.mjs:"
fi
echo "     OUT=$R $PKGS bash $HERE/rebuild.sh"
[ -n "${PKG_NEW:-}" ] || echo "     (BEAUTIFIED=$NEW alone would skip the beautify-fidelity proof and stamp the build \"unrecorded\")"
echo "  3. retarget the docs to $V against that run (retarget_docs apply is one-shot, so it comes"
echo "     before verify_citations --fix writes new line numbers):"
if [ "${#changed[@]}" -gt 0 ]; then
  spec=""
  for name in "${changed[@]}"; do
    echo "     node $HERE/retarget_docs.mjs collect --scope $name $DOCS/*.md > $OUT/doclines_$name.txt"
    echo "     node $HERE/remap_doc_anchors.mjs $OLD/$name.pretty.js $NEW/$name.pretty.js $OUT/fp_$name.json $OUT/doclines_$name.txt $OUT/docmap_$name.json $OUT/pairs_$name.json"
    spec="${spec:+$spec,}$name=$OUT/docmap_$name.json"
  done
  echo "     node $HERE/retarget_docs.mjs apply --stamp $STAMP $spec $DOCS/*.md"
else
  echo "     (no bundle changed, so no line moved) node $RELEASES stamp $DOCS/.pretty-anchor-target ${STAMP//,/ }"
fi
MOVED=""
for name in "${NAMES[@]}"; do
  echo "     node $HERE/retarget_symbols.mjs --bundle $name $MAPS/rename_$name.json $R/rename_$name.json $DOCS/*.md $DOCS/../CLAUDE.md $HERE/../*.md"
  MOVED="$MOVED --fp $name=$OUT/fp_$name.json --rename $name=$MAPS/rename_$name.json,$R/rename_$name.json --old $name=$OLD/$name.pretty.js,$MAPS/symbols_$name.json"
done
echo "     node $HERE/retarget_snippets.mjs --index $IDXS $PRETTIES$MOVED --report $OUT/snippets.json --write $DOCS/*.md $DOCS/../CLAUDE.md $HERE/../*.md"
echo "     node $HERE/verify_citations.mjs $IDXS $PRETTIES --fix $DOCS/*.md $DOCS/../CLAUDE.md $HERE/../*.md"
echo "     (each retarget_symbols run moves only the pairs its old map vouches for, and lists the"
echo "     one-identifier spans it left for you to decide; retarget_snippets rewrites a snippet of an"
echo "     unchanged declaration token for token from the old release (--old), re-derives the others"
echo "     only on a unique match that check_bare_anchors' rule accepts, and lists the rest in"
echo "     snippets.json: those quote code that changed, so re-read them)"
echo "  3b. bring what the release changed in substance into the docs: impact.md's citations by"
echo "     priority, its plain-text delta and what no doc covers yet. Split the docs into one file"
echo "     per section, then run the upgrade-docs workflow (.claude/workflows/upgrade-docs.js), which"
echo "     gives each agent its own sections and joins them back:"
echo "     node $HERE/doc_sections.mjs split $OUT/chunks $DOCS/*.md $ROOT/CLAUDE.md"
echo "     workflow args: {\"bump\": \"$OUT\", \"build\": \"$R\", \"pkg\": \"$P\", \"from\": \"$COMMITTED_VERSION\", \"to\": \"$V\", \"bundles\": \"${NAMES[*]}\", \"rebuild\": \"$PKGS\", \"pretty\": {\"daemon\": \"$F_daemon\", \"cli\": \"$F_cli\"}}"
if in_bump daemon; then
echo "     code this release added has no name yet. Name it in this order, because a name that changes"
echo "     later moves the context of every local next to it (v0.8.10: one late rename, a third check run):"
echo "     (i) upstream's spelling first: $OUT/published_daemon.txt (match_published_source.mjs, run above)"
echo "     lists every 'unique', 'ordered' and 'conflict' match of @openduo/protocol's source; register each with"
echo "     node $HERE/name_symbol.mjs --build $R --published $OUT/published_daemon.json [--dry-run] $F_daemon <short> <upstream name> <NN-subsystem>"
if [ -n "$PROTO" ]; then PROTO_ARG=" --protocol $PROTO"; else PROTO_ARG=""; fi
echo "     (ii) one naming pass over the rest; --precheck asks name_symbol.mjs first and leaves out what it refuses"
echo "     whatever the name (module initialisers with no literal, constants sharing a value), and marks what it"
echo "     accepts only allow-unproven (set \"allowUnproven\": true only after reading that body):"
echo "     node $HERE/name_toplevel.mjs tasks $F_daemon $R/xref_daemon.json $R/rename_daemon.json $MAPS/subsys_daemon.json $OUT/toplevel --new $OUT/fp_daemon.json --precheck $R --changelog $MAPS/changelog_daemon.json$PROTO_ARG"
echo "     node $HERE/name_toplevel.mjs tsv $OUT/toplevel/toplevel.proposals.json $OUT/toplevel/toplevel.tsv"
echo "     node $HERE/name_symbol.mjs --build $R --dry-run $F_daemon --batch $OUT/toplevel/toplevel.tsv   # then without --dry-run"
echo "  3c. after the last name_symbol.mjs of the bump, extend the release history from that run's"
echo "     rename map, so the one PROMOTE below carries it into the first-party headers:"
echo "     bash $HERE/history.sh --build $R --write"
echo "  3d. pair the release's CHANGELOG entries with the symbols born or changed in it (reads 3c's history;"
echo "     fill $OUT/changelog/${V#v}.json as the task file says, check it, merge it):"
echo "     node $HERE/changelog_tasks.mjs tasks $MAPS/history_daemon.json $R/xref_daemon.json $MAPS/subsys_daemon.json $ROOT/CHANGELOG.md ${V#v} $OUT/changelog"
echo "     node $HERE/changelog_tasks.mjs check $MAPS/history_daemon.json $OUT/changelog/${V#v}.json"
echo "     node $HERE/changelog_merge.mjs $OUT/changelog $R/rename_daemon.json $MAPS/changelog_daemon.json --keep $MAPS/changelog_daemon.json"
echo "  3e. local names, last: a check-mode run applies every top-level name, then name the locals of"
echo "     changed code (one agent per subsystem file works; sonnet or better), record, and drop what is stale:"
echo "     OUT=$R $PKGS bash $HERE/rebuild.sh"
echo "     node $HERE/name_locals.mjs tasks $R/daemon.recon.top.js $R/rename_daemon.json $MAPS/locals_daemon.json $MAPS/subsys_daemon.json $OUT/locals --changelog $MAPS/changelog_daemon.json$PROTO_ARG"
echo "     node $HERE/name_locals.mjs record $R/daemon.recon.top.js $R/rename_daemon.json $MAPS/locals_daemon.json <answers.json>..."
echo "     node $HERE/name_locals.mjs prune $R/daemon.recon.top.js $R/rename_daemon.json $MAPS/locals_daemon.json"
else
  echo "     cli code this release added has no name yet; name what a doc will cite, after reading its body:"
  echo "     node $HERE/name_symbol.mjs --bundle cli --build $R [--dry-run] $F_cli <short> <realName> -"
  echo "  (3c-3e, the release history, the CHANGELOG pairing and the local names, are the daemon's maps only:"
  echo "     nothing to do while it is held at $(committed daemon))"
fi
echo "  3f. once bash $HERE/check_docs.sh passes, record what the docs were read against:"
echo "     node $HERE/doc_acks.mjs record $IDXS $PRETTIES --version $VS $DOCS/*.md $ROOT/CLAUDE.md"
echo "  4. once the docs pass verify_citations and the line-anchor checks, promote. It runs every"
echo "     gate against the candidate artifacts and writes nothing unless all of them pass:"
echo "     PROMOTE=1 $PKGS bash $HERE/rebuild.sh"
if [ "${#gate_failed[@]}" -gt 0 ]; then
  echo
  echo "MODULE GATE FAILED on NEW for: ${gate_failed[*]} -- rebuild.sh will stop at the same place until maps/modules_*.json decides those blocks"
  exit 1
fi
