// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: notAcceptedIfAborted  (minified: Mo, daemon.pretty.js:56424)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function notAcceptedIfAborted(signal) {
    return signal?.aborted ? new AgentSdkPromptNotAcceptedAbortError(void 0, signal.reason) : null
}
