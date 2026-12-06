// duoduo reconstruction — subsystem: 03-session-actor
// symbol: isAgyPromptOverrideRefused  (minified: Cc, daemon.pretty.js:36408)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Agy rejects `prompt_mode: override` and loads `ManageJob` lazily.** Choosing `prompt_mode: override` with `runtime: agy` is refused at job creation, config write and run time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isAgyPromptOverrideRefused(runtime, promptMode) {
    return runtime === "agy" && promptMode === "override"
}
