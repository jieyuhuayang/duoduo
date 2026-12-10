// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: spawnAcpJsonRpcProcess  (minified: uO, daemon.pretty.js:65071)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 38 renamed — 3 from the code at the binding (rule), 35 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function spawnAcpJsonRpcProcess(options) {
    let {
        label
    } = options, child = iht(options.command, options.args, {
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
    }, handleLine = line => {
        try {
            let trimmed = line.trim();
            if (!trimmed) return;
            let parsed;
            try {
                parsed = JSON.parse(trimmed)
            } catch {
                return
            }
            if (typeof parsed.method == "string" && parsed.id !== void 0) {
                let handlerResult;
                try {
                    handlerResult = options.onRequest?.(parsed.method, parsed.params)
                } catch {
                    handlerResult = void 0
                }
                if (handlerResult !== void 0) {
                    writeMessage({
                        jsonrpc: "2.0",
                        id: parsed.id,
                        result: handlerResult
                    });
                    return
                }
                writeMessage({
                    jsonrpc: "2.0",
                    id: parsed.id,
                    error: {
                        code: oht,
                        message: `${label} does not implement ${parsed.method}`
                    }
                });
                return
            }
            if (typeof parsed.method == "string") {
                options.onNotification(parsed.method, parsed);
                return
            }
            if (typeof parsed.id == "number") {
                let pending = map.get(parsed.id);
                if (!pending) return;
                map.delete(parsed.id), parsed.error ? pending.reject(new Error(JSON.stringify(parsed.error))) : pending.resolve(parsed)
            }
        } catch {}
    };
    return child.stdin.on("error", stdinError => {
        logDebugMessage(`${label} stdin error: ${String(stdinError)}`)
    }), child.stderr.resume(), child.on("error", spawnError => finishExit(spawnError)), child.on("exit", () => finishExit(new Error(`${label} process exited`))), logDebugMessage(`${label} spawn pid=${child.pid??"unknown"}`), attachStreamLineReader(child.stdout, handleLine, {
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
            }, sht), child.kill("SIGTERM")
        }), stopPromise))
    }
}
