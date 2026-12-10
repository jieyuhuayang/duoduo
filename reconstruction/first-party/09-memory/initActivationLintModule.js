// duoduo reconstruction — subsystem: 09-memory
// symbol: initActivationLintModule  (minified: eG, daemon.pretty.js:70642)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// changelog v0.8.0 (medium): On top of that sits an activation report: it counts which memories are actually being read during real work, so the pipeline gets told about dead weight and unreachable material instead of accumulating both silently.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var YJ, v0e, H_t, V_t, W_t, initActivationLintModule = $(() => {
    "use strict";
    lo();
    Rk();
    initBroadcastBudgetLintModule();
    initMemorySignalKindsModule();
    YJ = 30, v0e = 10, H_t = "intuition-weaver", V_t = /^(\d{4}-\d{2}-\d{2})\.jsonl$/, W_t = new Set(["Write", "Edit", "NotebookEdit", "write", "edit", "search_replace", "apply_patch", "strreplace", "write_file", "edit_file"])
});
