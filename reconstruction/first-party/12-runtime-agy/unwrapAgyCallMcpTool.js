// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: unwrapAgyCallMcpTool  (minified: xke, daemon.pretty.js:65920)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function unwrapAgyCallMcpTool(toolCall) {
    if (toolCall.name !== $ht) return;
    let rawInput = coerceToPlainObject(toolCall.rawInput),
        serverTools = typeof rawInput.ServerName == "string" ? Cht[rawInput.ServerName] : void 0;
    if (!(!serverTools || typeof rawInput.ToolName != "string" || !serverTools.includes(rawInput.ToolName))) return {
        tool: rawInput.ToolName,
        args: rawInput.Arguments ?? {}
    }
}
