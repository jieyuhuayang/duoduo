// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: rejectAdditionalDirectoriesArg  (minified: aht, daemon.pretty.js:66094)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function rejectAdditionalDirectoriesArg(value) {
    if (!(isBlankOrNullArgValue(value) || Array.isArray(value) && value.length === 0)) throw new Error("additionalDirectories is no longer a ManageJob argument. No job was created. Name any directory the job needs by its path in the instruction text, and send the whole create call again without additionalDirectories.")
}
