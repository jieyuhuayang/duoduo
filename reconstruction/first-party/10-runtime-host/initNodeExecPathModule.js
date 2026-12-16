// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: initNodeExecPathModule  (minified: QC, daemon.pretty.js:64529)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// changelog v0.9.0 (medium): **Stable Homebrew Node path on macOS.** The daemon's launchd plist and child-process spawns ... now record Homebrew's unversioned `opt` link when it resolves to the running Node binary
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var amt, oy, initNodeExecPathModule = N(() => {
    "use strict";
    amt = /^(.+)\/Cellar\/([^/]+)\/[^/]+\/bin\/node$/;
    oy = umt(process.execPath)
});
