#!/usr/bin/env bash
# Instrument the reconstructed daemon once, then run every scenario (or the
# ones named). Outputs under $OUT/scenarios/<name>/.
#   PKG=<scratch dist/release> bash scenarios/run.sh [01-boot ...]
# PKG is the install the DAEMON reconstruction was made from (PKG_DAEMON, the
# name rebuild.sh uses, wins when both are set): the recon must sit beside that
# release's node_modules and bootstrap/.
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"
RECON="$(cd "$HERE/.." && pwd)"
OUT="${OUT:-$RECON/.build}"
PKG="${PKG_DAEMON:-${PKG:-/tmp/duoduo-pkg/node_modules/@openduo/duoduo/dist/release}}"
source ~/.nvm/nvm.sh >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1 || true
node "$RECON/tools/releases.mjs" require-daemon "$PKG/daemon.js" || exit 2
# instrument once; scenarios run side by side and must not rewrite the file
# another daemon is loading. Re-instrument when the recon, the index or the
# tool is newer than the traced file.
T="$PKG/daemon.traced.js"
if [ ! -f "$T" ] || [ "$RECON/recon/daemon.recon.js" -nt "$T" ] || [ "$RECON/maps/symbols_daemon.json" -nt "$T" ] || [ "$RECON/tools/instrument.mjs" -nt "$T" ]; then
  node "$RECON/tools/instrument.mjs" "$RECON/recon/daemon.recon.js" "$RECON/maps/symbols_daemon.json" "$T.tmp" --inner && mv "$T.tmp" "$T"
fi
# Without arguments: every scenario that does not call a model. A script whose
# header has a line `# needs-model` spends real model turns (the machine's
# Claude login) and runs only when named, or when MODEL=1 is set.
if [ $# -gt 0 ]; then list=("$@"); else
  list=()
  for f in "$HERE"/[0-9]*-*.sh; do
    if [ "${MODEL:-0}" = 1 ] || ! grep -q '^# needs-model' "$f"; then list+=("$(basename "$f" .sh)"); fi
  done
fi
rc=0
for s in "${list[@]}"; do
  OUT="$OUT" PKG_DAEMON="$PKG" PKG="$PKG" bash "$HERE/$s.sh" || { echo "!! $s failed"; rc=1; }
done
exit $rc
