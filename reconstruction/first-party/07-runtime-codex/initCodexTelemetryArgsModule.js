// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: initCodexTelemetryArgsModule  (minified: HSe, daemon.pretty.js:63811)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// changelog v0.9.0 (medium): **Vendor telemetry is off for every spawned runtime.** Codex, Grok and Agy processes are now spawned with vendor telemetry disabled, matching Claude.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var BSe, initCodexTelemetryArgsModule = $(() => {
    "use strict";
    BSe = Object.freeze(["-c", "analytics.enabled=false", "-c", "feedback.enabled=false"])
});
