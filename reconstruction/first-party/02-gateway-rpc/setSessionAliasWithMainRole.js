// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: setSessionAliasWithMainRole  (minified: tEe, daemon.pretty.js:91270)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 12 renamed — 3 from the code at the binding (rule), 9 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): Elsewhere `duoduo session alias <key> main --move` sets or moves it. A channel session can no longer take `main` as its display name any other way.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function setSessionAliasWithMainRole(roleContext, params) {
    let trimmed = params.session_key.trim();
    return classifySessionKey(trimmed) !== "channel" ? setSessionAliasAndReindex(roleContext, trimmed, params.display_name, !1) : Xxe(async () => {
        let sessionMetaFile = await readSessionMetaFile(roleContext.paths, trimmed);
        if (!isReservedMainAliasChange(trimmed, params.display_name, sessionMetaFile?.display_name)) return setSessionAliasAndReindex(roleContext, trimmed, params.display_name, !1);
        if (!sessionMetaFile) return {
            ok: !1,
            reason: "not_found",
            session_key: trimmed
        };
        let mainSessionFromIndex = resolveMainSessionFromIndex(roleContext.sessionIndex),
            authorityRefusal = checkMainAliasCallerAuthority(params, trimmed, mainSessionFromIndex);
        if (authorityRefusal) return authorityRefusal;
        let wasMain = sessionMetaFile.display_name?.trim() === Vn;
        if (!(params.display_name?.trim() === Vn)) return setSessionAliasAndReindex(roleContext, trimmed, params.display_name, !0);
        let displacedKeys = listMainAliasHolderKeys(mainSessionFromIndex).filter(holderKey => holderKey !== trimmed);
        if (displacedKeys.length > 0 && params.move !== !0) {
            let displacedList = displacedKeys.join(", ");
            return {
                ok: !1,
                reason: "main_held",
                session_key: trimmed,
                error: `${displacedList} ${displacedKeys.length===1?"is":"are"} already aliased main, and there is only one main session. Nothing was changed. To make ${trimmed} the main session instead, the current main session or the owner from their own terminal runs: ` + formatSessionAliasCommand(trimmed, Vn, !0)
            }
        }
        for (let displacedKey of displacedKeys) await updateSessionDisplayName(roleContext.paths, displacedKey, null, {
            mainAuthorized: !0
        }), await refreshSessionIndexEntry(roleContext.paths, roleContext.sessionIndex, displacedKey);
        let aliasResult = await setSessionAliasAndReindex(roleContext, trimmed, Vn, !0);
        return aliasResult.ok && (!wasMain || displacedKeys.length > 0) && (logInfoMessage("[main-role] main session set", {
            session_key: trimmed,
            displaced: displacedKeys
        }), await announceMainSessionChange(roleContext, trimmed, displacedKeys)), aliasResult
    })
}
