// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: grokAgentProfile  (minified: uke, daemon.pretty.js:65251)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function grokAgentProfile(sessionKind) {
    return {
        name: "duoduo",
        description: "duoduo session",
        disallowedTools: [...sessionKind === "session" ? GROK_SESSION_DISALLOWED_TOOLS : GROK_PARTITION_DISALLOWED_TOOLS]
    }
}
