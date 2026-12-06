// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: handlePiToolEndObservation  (minified: qPe, daemon.pretty.js:76414)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.0 (medium): Fourth peer behind the same seam as the other three: duoduo's own tools reachable from it
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function handlePiToolEndObservation(paths, sessionKey, toolEnd) {
    if (toolEnd.is_error || toolEnd.tool_name !== va) return;
    let reason = parsePiToolResultDetails(toolEnd.result_json)?.reason;
    typeof reason != "string" || reason.trim().length === 0 || await patchSessionRuntimeState(paths, sessionKey, {
        pending_skip_rewind: {
            reason: reason.trim(),
            skipped_at: new Date().toISOString()
        }
    })
}
