// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: initGrokTelemetryEnvModule  (minified: ske, daemon.pretty.js:65183)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// changelog v0.9.0 (medium): **Vendor telemetry is off for every spawned runtime.** Codex, Grok and Agy processes are now spawned with vendor telemetry disabled, matching Claude.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var oke, initGrokTelemetryEnvModule = $(() => {
    "use strict";
    oke = Object.freeze({
        DISABLE_TELEMETRY: "1",
        DISABLE_ERROR_REPORTING: "1",
        GROK_TELEMETRY_ENABLED: "false",
        GROK_TELEMETRY_TRACE_UPLOAD: "false",
        GROK_TELEMETRY_MIXPANEL_ENABLED: "false",
        GROK_FEEDBACK_ENABLED: "false"
    })
});
