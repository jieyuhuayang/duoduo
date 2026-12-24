// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: buildToolInputJsonSchema  (minified: SO, daemon.pretty.js:67692)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 1 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildToolInputJsonSchema(shape) {
    let jsonSchema = _t.toJSONSchema(_t.object(shape), {
        io: "input"
    });
    return delete jsonSchema.$schema, jsonSchema
}
