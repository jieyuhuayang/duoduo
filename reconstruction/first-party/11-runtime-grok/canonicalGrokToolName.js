// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: canonicalGrokToolName  (minified: pke, daemon.pretty.js:65298)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function canonicalGrokToolName(toolCall) {
    let rawName = collectGrokToolCallNames(toolCall) ?? "tool",
        rawInput = coerceToPlainObject(toolCall.rawInput ?? toolCall.raw_input),
        resolvedName = rawName === "use_tool" && typeof rawInput.tool_name == "string" ? rawInput.tool_name : rawName;
    return resolvedName.startsWith(fke) ? `mcp__${resolvedName}` : resolvedName
}
