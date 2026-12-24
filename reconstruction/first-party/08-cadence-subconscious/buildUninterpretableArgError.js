// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: buildUninterpretableArgError  (minified: K6, daemon.pretty.js:66090)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildUninterpretableArgError(e, t, n) {
    return new Error(`${e} has a value this tool cannot interpret: ${JSON.stringify(t)}. No job was created. ${n} Send the whole create call again with every argument.`)
}
