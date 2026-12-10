// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: renderJobRuntimeFieldDescription  (minified: zht, daemon.pretty.js:66368)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderJobRuntimeFieldDescription(availableRuntimes, preferredRuntime) {
    return `${preferredRuntime?`Omit it to run on this session's own runtime ('${preferredRuntime}').`:"Omit it to run on this session's own runtime."} Switching runtimes is ordinary — pick what fits the work. Available here: ${availableRuntimes.map(runtimeName=>`'${runtimeName}' (${Uht[runtimeName]})`).join(", ")}.`
}
