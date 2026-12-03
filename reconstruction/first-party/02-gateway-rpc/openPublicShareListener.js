// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: openPublicShareListener  (minified: $Ee, daemon.pretty.js:92089)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 12 renamed — 1 from the code at the binding (rule), 11 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): A public link shows the town only: message and tool text never leave the host, tools appear as categories, and job and session names are pseudonyms.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function openPublicShareListener(options) {
    let familyRedactor = vEe(options.knownFamily),
        townSeed = $yt(),
        shareRequestCoalescer = createShareRequestCoalescer();
    async function dispatchPublic(method, params) {
        let response;
        try {
            response = await options.dispatch(method, params)
        } catch {
            return {
                error: tJ(-32603)
            }
        }
        return response.error ? {
            error: tJ(response.error.code)
        } : {
            result: method === "system.runtime.info" ? SEe(response.result, {
                expiresAt: options.expiresAt(),
                townSeed,
                founded: options.founded
            }) : method === "system.status" ? kEe(response.result, familyRedactor) : method === "job.list" ? xEe(response.result, familyRedactor) : method === "spine.tail" ? EEe(response.result, familyRedactor) : REe(response.result, familyRedactor)
        }
    }
    return openDashboardShareListener({
        socketDir: options.socketDir,
        kind: "public",
        expiresAt: options.expiresAt,
        pin: options.pin,
        onLockout: options.onLockout,
        maxViewers: options.maxViewers,
        answer: async (requestMethod, requestParams, requestCtx) => {
            if (!_Ee.has(requestMethod)) return requestCtx.refused(), options.onProbe(), {
                error: tJ(-32601)
            };
            let publicParams = Cyt(requestMethod, requestParams);
            return shareRequestCoalescer(JSON.stringify([requestMethod, publicParams ?? null]), requestCtx, () => dispatchPublic(requestMethod, publicParams))
        }
    })
}
