// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: announceMainSessionChange  (minified: oke, daemon.pretty.js:90584)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): The session is told when it becomes main and tells its owner in its own words.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function announceMainSessionChange(roleContext, newMainKey, displacedKeys) {
    for (let formerKey of displacedKeys) await deliverMainRoleNoticeSafely(roleContext, formerKey, renderFormerMainSessionNotice(newMainKey));
    await deliverMainRoleNoticeSafely(roleContext, newMainKey, renderNewMainSessionNotice(displacedKeys)), await patchSessionRuntimeState(roleContext.paths, newMainKey, {
        main_since: new Date().toISOString()
    }).catch(stampError => logWarnMessage("[main-role] main_since stamp failed", {
        session_key: newMainKey,
        error: String(stampError)
    })), await refreshSessionIndexEntry(roleContext.paths, roleContext.sessionIndex, newMainKey)
}
