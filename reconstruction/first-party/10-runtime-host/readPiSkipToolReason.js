// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: readPiSkipToolReason  (minified: nK, daemon.pretty.js:74894)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 1 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function readPiSkipToolReason(toolEnd) {
    if (!isSuccessfulSkipToolCall({
            toolId: toolEnd.tool_name,
            isError: toolEnd.is_error
        })) return;
    let reason = parsePiToolResultDetails(toolEnd.result_json)?.reason;
    return typeof reason == "string" ? reason.trim() : ""
}
