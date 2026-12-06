// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: canonicalAgyToolName  (minified: FW, daemon.pretty.js:65930)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): Sessions run with code-owned agent allowlists that remove scheduling, workflow, swarm and self-defined subagent built-ins while keeping one shipped helper subagent; ... subagents cannot call `Skip`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function canonicalAgyToolName(toolCall) {
    let unwrapped = unwrapAgyCallMcpTool(toolCall);
    if (unwrapped) return `mcp__${El}__${unwrapped.tool}`;
    let rawName = typeof toolCall.name == "string" && toolCall.name.length > 0 ? toolCall.name : "tool";
    return rawName.startsWith(bke) ? `mcp__${El}__${rawName.slice(bke.length)}` : rawName
}
