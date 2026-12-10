// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: isAgySubagentToolCall  (minified: wve, daemon.pretty.js:56480)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): Sessions run with code-owned agent allowlists that remove scheduling, workflow, swarm and self-defined subagent built-ins while keeping one shipped helper subagent; ... subagents cannot call `Skip`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isAgySubagentToolCall(toolMeta) {
    return toolMeta?.["antigravity.google/parent_conversation_id"] !== void 0
}
