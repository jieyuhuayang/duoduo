// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: renderEffortNoticeText  (minified: Mmt, daemon.pretty.js:63789)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Unsupported stored effort levels no longer block turns.** On Grok and Agy, when a session's stored effort level is not offered by the runtime, the turn runs at the runtime's own default and the session is told once per model and level.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderEffortNoticeText(notice) {
    let modelLabel = notice.model ? `model ${notice.model}` : "the current model",
        parts = [notice.cause === "not-offered" ? `Reasoning effort "${notice.requested}" is not available for ${modelLabel}` : `Reasoning effort "${notice.requested}" was not confirmed by the runtime for ${modelLabel}`];
    return notice.inEffect && parts.push(`this turn runs at "${notice.inEffect}"`), notice.offered && notice.offered.length > 0 && parts.push(`offered levels: ${notice.offered.join(", ")}`), `[${parts.join("; ")}.]`
}
