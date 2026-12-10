// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: openDashboardShareListener  (minified: xN, daemon.pretty.js:92619)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 30 renamed — 4 from the code at the binding (rule), 26 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (high): Each share has its own listener on a unix socket in the runtime directory, so a link no longer reaches the daemon's read-only port. A share answers 403 once it ends or expires
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function openDashboardShareListener(options) {
    let socketPath = gvt(options.socketDir, options.kind),
        app = (0, xRe.default)({
            logger: !1,
            forceCloseConnections: !0,
            keepAliveTimeout: bvt
        }),
        ended = !1,
        lockedOut = !1,
        pinWrong = 0,
        pinDigest = SRe(options.pin),
        viewers = 0,
        peakViewers = 0,
        connectionsTotal = 0,
        pinPasses = 0,
        firstPinPassAt = null,
        lastRequestAt = null,
        refusedRequests = 0,
        weakSet = new WeakSet,
        onConnection = connSocket => {
            if (connectionsTotal++, viewers >= options.maxViewers) {
                weakSet.add(connSocket), connSocket.end(_vt, () => connSocket.destroy());
                return
            }
            viewers++, peakViewers = Math.max(peakViewers, viewers), connSocket.once("close", () => {
                viewers--
            })
        };
    app.server.on("connection", onConnection);
    let shareEndedBody = () => lockedOut ? {
            error: "share_ended",
            reason: "pin_lockout"
        } : {
            error: "share_ended"
        },
        isShareOver = () => {
            if (ended) return !0;
            let expiresAt = options.expiresAt();
            return expiresAt !== null && Date.now() >= Date.parse(expiresAt)
        };
    app.addHook("onRequest", async (request, reply) => {
        if (weakSet.has(request.raw.socket)) return reply.hijack();
        if (isShareOver()) return reply.code(403).send(shareEndedBody());
        let pinHeader = request.headers[pvt];
        if (typeof pinHeader != "string") return reply.code(401).send({
            error: "pin_required"
        });
        if (_G.timingSafeEqual(SRe(pinHeader), pinDigest)) {
            pinPasses++, lastRequestAt = new Date().toISOString(), firstPinPassAt ??= lastRequestAt;
            return
        }
        return pinWrong++, pinWrong < mvt ? reply.code(401).send({
            error: "pin_wrong"
        }) : (lockedOut = !0, ended = !0, options.onLockout(), reply.code(403).send(shareEndedBody()))
    }), app.post("/rpc", async (rpcRequest, rpcReply) => {
        let body = rpcRequest.body;
        if (!isRecord(body) || body.jsonrpc !== "2.0" || typeof body.method != "string") return rpcReply.code(400).send({
            error: "Invalid JSON-RPC request"
        });
        let requestId = typeof body.id == "string" || typeof body.id == "number" ? body.id : null,
            socket = rpcRequest.raw.socket,
            answer = await options.answer(body.method, body.params, {
                live: () => !isShareOver(),
                connected: () => !socket.destroyed,
                refused: () => {
                    refusedRequests++
                }
            });
        return isShareOver() ? rpcReply.code(403).send(shareEndedBody()) : answer.error ? {
            jsonrpc: "2.0",
            id: requestId,
            error: answer.error
        } : {
            jsonrpc: "2.0",
            id: requestId,
            result: answer.result
        }
    });
    try {
        await app.listen({
            path: socketPath
        }), await cvt.chmod(socketPath, 384)
    } catch (err) {
        throw await app.close().catch(() => {}), err
    }
    return {
        socketPath,
        refuse: () => {
            ended = !0
        },
        close: async () => {
            ended = !0, await app.close()
        },
        viewers: () => viewers,
        stats: () => ({
            peak_viewers: peakViewers,
            connections_total: connectionsTotal,
            pin_passes: pinPasses,
            first_pin_pass_at: firstPinPassAt,
            last_request_at: lastRequestAt,
            pin_wrong: pinWrong,
            refused_requests: refusedRequests
        })
    }
}
