// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: buildTurnSdkRunConfig  (minified: Okt, daemon.pretty.js:72872)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.10, v0.8.0, v0.9.1 (maps/history_daemon.json)
// locals: 11 renamed — 0 from the code at the binding (rule), 11 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildTurnSdkRunConfig(options, channelConfig) {
    let pickToolList = (base, override) => override !== void 0 ? Ekt(base, override) : ITe(base),
        allowedTools = pickToolList(options.allowedTools, channelConfig?.allowedTools),
        disallowedTools = pickToolList(options.disallowedTools, channelConfig?.disallowedTools),
        allowedSet = new Set(allowedTools ?? []),
        filteredDisallowed = disallowedTools?.filter(tool => !allowedSet.has(tool)),
        tools = pickToolList(options.tools, channelConfig?.claudeTools);
    return {
        allowedTools,
        disallowedTools: filteredDisallowed,
        tools,
        permissionMode: options.permissionMode
    }
}
