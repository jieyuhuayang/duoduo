// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: listOfferedToolSpecs  (minified: Yc, daemon.pretty.js:67703)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function listOfferedToolSpecs(context, onlyNames) {
    return Xht.filter(spec => spec.offered(context) && (!onlyNames || onlyNames.includes(spec.name))).map(offeredSpec => ({
        name: offeredSpec.name,
        description: offeredSpec.description(context),
        shape: offeredSpec.shape(context),
        call: input => offeredSpec.call(input, context)
    }))
}
