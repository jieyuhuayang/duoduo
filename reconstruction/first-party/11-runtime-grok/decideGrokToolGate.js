// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: decideGrokToolGate  (minified: mht, daemon.pretty.js:65268)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): Tool policy is enforced via ACP PreToolUse hooks (blocking goals, account-synced tether relays, subagent `Skip`, and subagents in partitions)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function decideGrokToolGate(sessionKind, gateParams) {
    let params = coerceToPlainObject(gateParams),
        toolName = typeof params.toolName == "string" ? params.toolName : "";
    return cht.includes(toolName) ? {
        decision: "deny",
        reason: lO.goal(toolName)
    } : toolName.startsWith(fht) ? {
        decision: "deny",
        reason: lO.relay
    } : sessionKind === "partition" && toolName === dht ? {
        decision: "deny",
        reason: lO.subagent
    } : toolName === `${fke}Skip` && typeof params.subagentType == "string" ? {
        decision: "deny",
        reason: lO.subagentSkip
    } : {
        decision: "continue"
    }
}
