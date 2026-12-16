// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: renderNotifyToolDescription  (minified: Cke, daemon.pretty.js:67296)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.9.0 (maps/history_daemon.json)
// locals: 4 renamed — 2 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderNotifyToolDescription(ctx) {
    let {
        sessionKey,
        sessionContextKind
    } = ctx, contextKind = sessionContextKind ?? (isJobSessionKeyKind(sessionKey) ? "job" : "foreground");
    return contextKind === "job" ? renderJobNotifyGuidance() : contextKind === "meta" || contextKind === "system" ? `${dW} ${Pke}` : dW
}
