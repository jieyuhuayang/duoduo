// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: rewriteSessionKeyInStateAndMeta  (minified: qkt, daemon.pretty.js:72246)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 9 renamed — 2 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): **Front matter never runs code.**
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function rewriteSessionKeyInStateAndMeta(paths, oldSessionKey, newSessionKey) {
    let sessionStatePath = resolveSessionStatePath(paths, oldSessionKey),
        sessionMetaPath = resolveSessionMetaPath(paths, oldSessionKey),
        stateSource = await fTe(sessionStatePath),
        metaSource = await fTe(sessionMetaPath),
        state = stateSource === null ? null : JSON.parse(stateSource),
        meta = metaSource === null ? null : (0, sD.default)(metaSource, ar);
    state && state.session_key !== newSessionKey && (state.session_key = newSessionKey, await writeJsonFileAtomic(sessionStatePath, state)), meta && meta.data.session_key !== newSessionKey && (meta.data.session_key = newSessionKey, await writeFileAtomic(sessionMetaPath, sD.default.stringify(meta.content, meta.data)))
}
