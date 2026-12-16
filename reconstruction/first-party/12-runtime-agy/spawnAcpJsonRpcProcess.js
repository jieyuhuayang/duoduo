// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: spawnAcpJsonRpcProcess  (minified: ty, daemon.pretty.js:63356)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 49 renamed — 5 from the code at the binding (rule), 44 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function spawnAcpJsonRpcProcess(options) {
    let {
        label
    } = options, child = Vpt(options.command, options.args, {
        cwd: options.cwd,
        env: options.env,
        stdio: ["pipe", "pipe", "pipe"]
    }), nextRequestId = 1, map = new Map, stopping = !1, exited = !1, stopPromise = null, resolveStop = null, killTimer, finishExit = exitError => {
        if (!exited) {
            exited = !0;
            for (let pendingRequest of map.values()) pendingRequest.reject(exitError);
            map.clear(), options.onExit(exitError), killTimer && clearTimeout(killTimer), resolveStop?.()
        }
    }, writeMessage = message => {
        if (exited || !child.stdin.writable) throw new Error(`${label} stdin is closed`);
        child.stdin.write(`${JSON.stringify(message)}
`)
    }, replyToRequest = (requestId, requestMethod, replyResult) => {
        if (replyResult !== void 0) {
            writeMessage({
                jsonrpc: "2.0",
                id: requestId,
                result: replyResult
            });
            return
        }
        writeMessage({
            jsonrpc: "2.0",
            id: requestId,
            error: {
                code: Hpt,
                message: `${label} does not implement ${requestMethod}`
            }
        })
    }, handleLine = line => {
        try {
            let trimmed = line.trim();
            if (!trimmed) return;
            let parsed;
            try {
                parsed = JSON.parse(trimmed)
            } catch {
                logWarnMessage(`${label} unparseable stdout line: ${trimmed.slice(0,200)}`);
                return
            }
            if (typeof parsed.method == "string" && parsed.id !== void 0) {
                let handlerResult;
                try {
                    handlerResult = options.onRequest?.(parsed.method, parsed.params)
                } catch {
                    handlerResult = void 0
                }
                if (handlerResult instanceof Promise) {
                    let id = parsed.id,
                        method = parsed.method,
                        sendAsyncReply = asyncResult => {
                            try {
                                replyToRequest(id, method, asyncResult)
                            } catch {}
                        };
                    handlerResult.then(sendAsyncReply, () => sendAsyncReply(void 0));
                    return
                }
                replyToRequest(parsed.id, parsed.method, handlerResult);
                return
            }
            if (typeof parsed.method == "string") {
                options.onNotification(parsed.method, parsed);
                return
            }
            if (typeof parsed.id == "number") {
                let pendingRequest = map.get(parsed.id);
                if (!pendingRequest) return;
                map.delete(parsed.id), parsed.error ? pendingRequest.reject(toAcpJsonRpcError(parsed.error)) : pendingRequest.resolve(parsed)
            }
        } catch {}
    };
    return child.stdin.on("error", stdinError => {
        logDebugMessage(`${label} stdin error: ${String(stdinError)}`)
    }), attachStreamLineReader(child.stderr, stderrLine => logDebugMessage(`${label} stderr: ${stderrLine}`)), child.on("error", spawnError => finishExit(spawnError)), child.on("exit", (exitCode, exitSignal) => finishExit(new Error(`${label} process exited with code ${exitCode} (signal ${exitSignal})`))), logDebugMessage(`${label} spawn pid=${child.pid??"unknown"}`), attachStreamLineReader(child.stdout, handleLine, {
        onEof: () => {
            !stopping && !exited && child.kill("SIGKILL")
        }
    }), {
        request: (method, params, abortSignal) => {
            if (abortSignal?.aborted) return Promise.reject(new AgentSdkTurnInterruptedError);
            let requestId = nextRequestId++;
            return writeMessage({
                jsonrpc: "2.0",
                id: requestId,
                method,
                params
            }), new Promise((resolveReply, rejectReply) => {
                let settled = !1,
                    onAbort = () => {
                        settle(() => rejectReply(new AgentSdkTurnInterruptedError))
                    },
                    settle = settleAction => {
                        settled || (settled = !0, map.delete(requestId), abortSignal?.removeEventListener("abort", onAbort), settleAction())
                    };
                abortSignal?.addEventListener("abort", onAbort, {
                    once: !0
                }), map.set(requestId, {
                    resolve: response => settle(() => resolveReply(response)),
                    reject: failure => settle(() => rejectReply(failure))
                })
            })
        },
        notify: (notifyMethod, notifyParams) => {
            exited || !child.stdin.writable || child.stdin.write(`${JSON.stringify({jsonrpc:"2.0",method:notifyMethod,params:notifyParams})}
`)
        },
        stop: () => (stopping = !0, exited ? Promise.resolve() : (stopPromise ??= new Promise(resolveStopWait => {
            resolveStop = resolveStopWait, killTimer = setTimeout(() => {
                child.kill("SIGKILL"), resolveStopWait()
            }, Wpt), child.kill("SIGTERM")
        }), stopPromise))
    }
}
