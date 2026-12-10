// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: checkAgyPromptOverrideLayer  (minified: Cxe, daemon.pretty.js:90849)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Agy rejects `prompt_mode: override` and loads `ManageJob` lazily.** Choosing `prompt_mode: override` with `runtime: agy` is refused at job creation, config write and run time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function checkAgyPromptOverrideLayer(layerConfig) {
    return isAgyPromptOverrideRefused(isKnownRuntimeValue(layerConfig.runtime) ? layerConfig.runtime : void 0, normalizePromptMode(layerConfig.prompt_mode)) ? {
        ok: !1,
        error: tu
    } : null
}
