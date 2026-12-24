#!/usr/bin/env bash
# Every check of the kernel index, one verdict line each; exit 1 if any fails.
#
#   KERNEL_PKG=<npm install dir> bash check.sh [doc.md...]   all checks
#   bash check.sh --index-only [doc.md...]                   only those that read the
#                                                            committed index (seconds, no binary)
# KERNEL_PKG: an install of @openduo/duoduo at the version in
#   maps/kernel_release.json, or the package directory of its kernel (default: $PKG).
# KERNEL_PKG_OLD (optional): an install of v0.9.1; the scenarios then also run
#   against the last JavaScript daemon and write a diff.
# Needs node and that package. objdump, nm and readelf are used by `decoders`
# and `crossCheck` when installed (verdict `skipped` otherwise). OUT: where scenario output goes.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
ONLY=0; [ "${1:-}" = "--index-only" ] && { ONLY=1; shift; }
if [ $# -gt 0 ]; then DOCS=("$@"); else DOCS=("$ROOT"/docs/*.md "$ROOT/CLAUDE.md" "$ROOT"/reconstruction/*.md "$HERE/README.md"); fi
OUT="${OUT:-$HERE/.build}"; mkdir -p "$OUT"; FAILED=0; LINES=()
export KERNEL_PKG="${KERNEL_PKG:-${PKG:-}}"
# run <verdict name> <command...>: exit 0 pass, 3 skipped, anything else fail
run() {
  local name="$1" rc; shift; local log="$OUT/$name.log"
  "$@" > "$log" 2>&1; rc=$?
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
scenarios() {
  [ "$(uname -s)-$(uname -m)" = Linux-x86_64 ] || { echo "the kernel boots on Linux x64 only"; return 3; }
  node "$HERE/scenarios/run.mjs" --new "$KERNEL_PKG" --old "${KERNEL_PKG_OLD:-none}" --out "$OUT/scenarios"
}
run citationCheckerMutants node "$HERE/mutate_citations.mjs"
run citations node "$HERE/verify_citations.mjs" "${DOCS[@]}"
if [ "$ONLY" -eq 0 ]; then
  [ -n "$KERNEL_PKG" ] || { echo "set KERNEL_PKG (or use --index-only)"; exit 2; }
  run indexInSync node "$HERE/index.mjs" --from "$KERNEL_PKG" --check
  run decoders node "$HERE/selftest.mjs" --from "$KERNEL_PKG"
  run crossCheck node "$HERE/crosscheck.mjs" --from "$KERNEL_PKG"
  run dashboardPage dashboard
  run scenarios scenarios
fi
printf '%s\n' "${LINES[@]}" | tee "$OUT/verdicts.txt"
exit "$FAILED"
