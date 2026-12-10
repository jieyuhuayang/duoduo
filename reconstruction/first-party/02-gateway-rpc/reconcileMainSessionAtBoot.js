// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: reconcileMainSessionAtBoot  (minified: nEe, daemon.pretty.js:91310)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 2 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (medium): `duoduo daemon status` lists the sessions when more than one is aliased `main`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function reconcileMainSessionAtBoot(roleContext) {
    await Xxe(async () => {
        let mainSessionFromIndex = resolveMainSessionFromIndex(roleContext.sessionIndex);
        if (mainSessionFromIndex.state === "ambiguous") {
            logWarnMessage("[main-role] ambiguous main session at boot", {
                candidates: mainSessionFromIndex.candidates
            });
            for (let candidateKey of mainSessionFromIndex.candidates) await deliverMainRoleNoticeSafely(roleContext, candidateKey, renderAmbiguousMainAliasNotice(mainSessionFromIndex.candidates));
            return
        }
        if (mainSessionFromIndex.state !== "held") return;
        let sessionKey = mainSessionFromIndex.session_key;
        roleContext.sessionIndex.get(sessionKey)?.main_since || (logInfoMessage("[main-role] stamping an existing main session", {
            session_key: sessionKey
        }), await announceMainSessionChange(roleContext, sessionKey, []))
    })
}
