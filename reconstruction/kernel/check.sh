#!/usr/bin/env bash
# Every check of the kernel index, one verdict line each; exit 1 if any fails.
#
#   KERNEL_PKG=<npm install dir> bash check.sh [doc.md...]   all checks (about a minute)
#   bash check.sh --index-only [doc.md...]                   only those that read the
#                                                            committed index (seconds, no binary)
# Docs default to docs/*.md, CLAUDE.md and every .md under reconstruction/ except .build.
# KERNEL_PKG: an install of @openduo/duoduo at the version in maps/kernel_release.json,
#   or the package directory of its kernel (default: $PKG).
# KERNEL_PKG_OLD (optional): an install of v0.9.1, the last JavaScript daemon, for the
#   scenario that upgrades from it (`skipped` without it).
# KERNEL_COMPARE=1: run every scenario on v0.9.1 too and write what differs. Its
#   assertions about v0.9.1 cannot change any more, so CI leaves this out.
# JOBS: scenarios at a time (default 1.5 per CPU). OUT: output directory, default .build.
# objdump, nm and readelf (binutils) are used by `decoders` and `crossCheck`; tmux,
# script and the root user by parts of single scenarios. What is missing is reported as
# `skipped`, never as `pass` without a word.
# Output: $OUT/verdicts.txt (kernel.<check>=<pass|skipped|FAIL>  <detail>; one line per
# scenario as well), $OUT/summary.md (the same as a table), $OUT/<check>.log, $OUT/scenarios/.
set -u; exec 3>&1
HERE="$(cd "$(dirname "$0")" && pwd)"
ONLY=0; [ "${1:-}" = "--index-only" ] && { ONLY=1; shift; }
OUT="${OUT:-$HERE/.build}"; mkdir -p "$OUT"; rm -rf "$OUT/scenarios"; OUT="$(cd "$OUT" && pwd)"; FAILED=0; LINES=()
export KERNEL_PKG="${KERNEL_PKG:-${PKG:-}}"
# run <verdict name> <command...>: exit 0 pass, 3 skipped, anything else fail
run() {
  local name="$1" rc; shift; local log="$OUT/$name.log"
  if [ "$name" = scenarios ]; then "$@" > "$log"; else "$@" > "$log" 2>&1; fi; rc=$?
  case $rc in 0) LINES+=("kernel.$name=pass  $(tail -1 "$log")");; 3) LINES+=("kernel.$name=skipped  $(tail -1 "$log")");; *) LINES+=("kernel.$name=FAIL"); FAILED=1; echo "---- $name"; tail -40 "$log";; esac
}
dashboard() { # the one document whose text is not committed is a file of the package
  node --input-type=module -e '
    import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
    import { findBinary } from "'"$HERE"'/lib/release.mjs";
    const ix = JSON.parse(fs.readFileSync("'"$HERE"'/maps/kernel_symbols.json", "utf8")); const d = Object.entries(ix.documents).filter(([, v]) => v.textOmitted);
    const f = path.join(path.dirname(findBinary(process.env.KERNEL_PKG).file), "../duoduo/bootstrap/dashboard.html");
    if (!fs.existsSync(f)) { console.log("bootstrap/dashboard.html not next to the kernel package"); process.exit(3); }
    const h = crypto.createHash("sha256").update(fs.readFileSync(f, "utf8")).digest("hex");
    const ok = d.length === 1 && d[0][1].sha256 === h; console.log(ok ? "embedded dashboard page equals bootstrap/dashboard.html" : `embedded page ${JSON.stringify(d)}, file ${h}`); process.exit(ok ? 0 : 1);'
}
scenarios() { # its lines go to the terminal as they come, and to the log
  [ "$(uname -s)-$(uname -m)" = Linux-x86_64 ] || { echo "the kernel boots on Linux x64 only"; return 3; }
  local only=(--kernel-only); [ "${KERNEL_COMPARE:-}" = 1 ] && only=()
  node "$HERE/scenarios/run.mjs" --new "$KERNEL_PKG" --old "${KERNEL_PKG_OLD:-none}" ${only[@]+"${only[@]}"} --out "$OUT/scenarios" | while IFS= read -r l; do echo "$l"; echo "$l" >&3; done
  return "${PIPESTATUS[0]}"
}
run citationCheckerMutants node "$HERE/mutate_citations.mjs"
run citations node "$HERE/verify_citations.mjs" "$@"
if [ "$ONLY" -eq 0 ]; then
  [ -n "$KERNEL_PKG" ] || { echo "set KERNEL_PKG (or use --index-only)"; exit 2; }
  run indexInSync node "$HERE/index.mjs" --from "$KERNEL_PKG" --check
  run decoders node "$HERE/selftest.mjs" --from "$KERNEL_PKG"
  run crossCheck node "$HERE/crosscheck.mjs" --from "$KERNEL_PKG"
  run dashboardPage dashboard
  run scenarios scenarios
fi
if [ -s "$OUT/scenarios/results.json" ]; then # one verdict per scenario
  while IFS= read -r l; do LINES+=("$l"); done < <(node -e 'for (const r of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))) console.log(`kernel.scenario.${r.name}=${r.verdict}  ${r.text}`)' "$OUT/scenarios/results.json")
fi
printf '%s\n' "${LINES[@]}" > "$OUT/verdicts.txt"
grep -v '^kernel\.scenario\.' "$OUT/verdicts.txt"
{ # what did not simply pass comes first
  echo "| check | verdict | detail |"; echo "|---|---|---|"
  for want in '=FAIL|failed:' '=skipped|not run:' '=pass'; do grep -E "$want" "$OUT/verdicts.txt" | sed 's/|/\\|/g; s/^kernel\.\([^=]*\)=\([A-Za-z]*\) *\(.*\)$/| \1 | \2 | \3 |/'; done | awk '!seen[$0]++'
} > "$OUT/summary.md"
exit "$FAILED"
