// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: createAgyAcpAdapter  (minified: ok, daemon.pretty.js:65977)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 121 renamed — 22 from the code at the binding (rule), 99 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Agy runtime (`runtime: agy`).** Google Antigravity CLI (`agy acp`) is auto-detected when `agy` is on the daemon's PATH and can be selected for channels, jobs, subconscious partitions, or `ALADUO_DEFAULT_RUNTIME=agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createAgyAcpAdapter(options) {
    let agyBinary = options.agyBinary ?? "agy",
        cwd = options.cwd,
        sdkSessionId = options.sdkSessionId,
        env = options.env ?? {},
        sessionKind = options.sessionKind ?? "partition",
        sessionMcp = options.sessionMcp,
        isSession = sessionKind === "session",
        mcpToken = sessionMcp ? sessionMcp.registry.mint(sessionMcp.factory, isSession ? kke : void 0) : void 0,
        jobsToken = sessionMcp && isSession ? sessionMcp.registry.mint(sessionMcp.factory, BW) : void 0,
        bridgeEnv = sessionMcp && jobsToken ? {
            [RW]: sessionMcp.socketPath,
            [IW]: jobsToken
        } : {},
        buildMcpServers = () => sessionMcp && mcpToken ? [buildMcpBridgeServerSpec({
            socketPath: sessionMcp.socketPath,
            token: mcpToken
        })] : [],
        child = null,
        activeSessionId = null,
        connectPromise = null,
        runInFlight = !1,
        systemPromptAppend, configState = {},
        activeTurn = null,
        pendingInterrupt = null,
        effortNoticeDeduper = createEffortNoticeDeduper(),
        turnCounter = 0,
        takeInterruptMarker = () => {
            let interrupt = pendingInterrupt;
            return pendingInterrupt = null, interrupt ? selectInterruptMarkerText(interrupt.reason, interrupt.toolInFlight) : null
        },
        request = (method, params, abortSignal) => child ? child.request(method, params, abortSignal) : Promise.reject(new Error("agy ACP process is not running")),
        handleSessionUpdate = updateParams => {
            let turn = activeTurn;
            if (!turn) return;
            let update = coerceToPlainObject(updateParams.update),
                updateKind = String(update.sessionUpdate ?? "");
            if (updateKind === "agent_message_chunk") {
                let messageText = flattenAcpContentText(update.content);
                if (!messageText) return;
                turn.markFirstToken(), turn.textParts.push(messageText), turn.onStream?.(messageText);
                return
            }
            if (updateKind === "agent_thought_chunk") {
                let thoughtText = flattenAcpContentText(update.content);
                thoughtText && turn.onExecutionEvent?.({
                    type: "thought_chunk",
                    text: thoughtText
                });
                return
            }
            if (updateKind === "usage_update") {
                let usedTokens = bu(update.used);
                usedTokens !== void 0 && usedTokens > 0 && (turn.contextUsed = usedTokens);
                return
            }
            if (updateKind === "tool_call") {
                let toolCallId = String(update.toolCallId ?? "");
                if (!toolCallId) return;
                let toolName = canonicalAgyToolName(update);
                toolName === Ms && (turn.skipObserved = !0), turn.toolsInFlight.add(toolCallId), turn.onExecutionEvent?.({
                    type: "tool_use",
                    toolUseId: toolCallId,
                    toolName,
                    input: resolveAgyToolInput(update)
                });
                return
            }
            if (updateKind === "tool_call_update") {
                let status = String(update.status ?? "");
                if (status !== "completed" && status !== "failed") return;
                let finishedToolId = String(update.toolCallId ?? "");
                if (!finishedToolId) return;
                turn.toolsInFlight.delete(finishedToolId), turn.onExecutionEvent?.({
                    type: "tool_result",
                    toolUseId: finishedToolId,
                    isError: status === "failed",
                    summary: flattenAcpContentText(update.content) || status
                }), status === "completed" && canonicalAgyToolName(update) === Ms && !turn.selfCancelled && (turn.selfCancelled = !0, activeSessionId && child?.notify("session/cancel", {
                    sessionId: activeSessionId
                }))
            }
        },
        handleNotification = (sourceChild, notifyMethod, notification) => {
            notifyMethod === "session/update" && sourceChild === child && handleSessionUpdate(coerceToPlainObject(notification.params))
        },
        ensureChild = () => {
            if (child) return;
            let spawned = spawnAcpJsonRpcProcess({
                label: "agy ACP",
                command: agyBinary,
                args: ["acp", ...mke, "--dangerously-skip-permissions", "--process-per-session", "--agent", formatAgyAgentName(sessionKind)],
                cwd: resolveAgyRuntimeDir(options.runtimeDir),
                env: {
                    ...process.env,
                    ...env,
                    ...bridgeEnv
                },
                onNotification: (cancelMethod, cancelParams) => handleNotification(spawned, cancelMethod, cancelParams),
                onExit: exitError => handleChildGone(spawned, exitError)
            });
            child = spawned
        },
        handleChildGone = (goneChild, exitReason) => {
            child !== null && child !== goneChild || (activeSessionId = null, connectPromise = null, child = null, logDebugMessage(`agy ACP child gone: ${exitReason.message}`))
        },
        buildSessionMeta = () => systemPromptAppend ? {
            antigravity: {
                systemPrompt: {
                    append: systemPromptAppend
                }
            }
        } : void 0,
        connect = async connectSignal => {
            if (activeSessionId) return activeSessionId;
            if (connectPromise) return connectPromise;
            connectPromise = (async () => {
                ensureChild(), await request("initialize", {
                    protocolVersion: 1,
                    clientInfo: {
                        name: "duoduo",
                        version: "0.0.0"
                    },
                    clientCapabilities: {
                        fs: {
                            readTextFile: !1,
                            writeTextFile: !1
                        },
                        terminal: !1
                    }
                }, connectSignal);
                let sessionParams = {
                        cwd,
                        mcpServers: buildMcpServers()
                    },
                    sessionMeta = buildSessionMeta();
                if (sessionMeta && (sessionParams._meta = sessionMeta), sdkSessionId) {
                    let resumeResponse = await request("session/resume", {
                            ...sessionParams,
                            sessionId: sdkSessionId
                        }, connectSignal),
                        sessionId = coerceToPlainObject(resumeResponse.result).sessionId;
                    if (sessionId !== sdkSessionId) throw new Error(`session/resume did not resume ${sdkSessionId} (got ${String(sessionId)}); refusing to session/new`);
                    return activeSessionId = sdkSessionId, configState = parseAgyConfigOptions(resumeResponse), activeSessionId
                }
                let newResponse = await request("session/new", sessionParams, connectSignal),
                    sessionId = coerceToPlainObject(newResponse.result).sessionId;
                if (typeof sessionId != "string" || sessionId.length === 0) throw new Error("session/new did not return sessionId");
                return activeSessionId = sessionId, sdkSessionId = sessionId, configState = parseAgyConfigOptions(newResponse), activeSessionId
            })();
            try {
                return await connectPromise
            } catch (err) {
                throw connectPromise = null, await stopChild(), err
            }
        }, stopChild = async () => {
            connectPromise = null, activeSessionId = null, activeTurn = null;
            let oldChild = child;
            child = null, oldChild && await oldChild.stop()
        }, shutdown = async () => {
            mcpToken && sessionMcp?.registry.revoke(mcpToken), jobsToken && sessionMcp?.registry.revoke(jobsToken), await stopChild()
        }, setConfigOption = async (configSessionId, configId, configValue, configSignal) => {
            let configResponse = await request("session/set_config_option", {
                sessionId: configSessionId,
                configId,
                value: configValue
            }, configSignal);
            configState = parseAgyConfigOptions(configResponse);
            let appliedValue = configId === "model" ? configState.model : configState.thoughtLevel;
            if (appliedValue !== configValue) throw new Error(`agy did not apply ${configId}=${configValue} (now ${String(appliedValue)})`)
        }, applyModel = async (modelSessionId, modelId, modelSignal) => {
            modelId !== configState.model && await setConfigOption(modelSessionId, "model", modelId, modelSignal)
        }, applyEffort = async (effortSessionId, effortLevel, effortSignal) => {
            let offeredLevels = configState.offeredLevels ?? [];
            if (!offeredLevels.includes(effortLevel)) throw new Error(`agy does not offer thinking level "${effortLevel}" for model ${String(configState.model)} (offered: ${offeredLevels.join(", ")||"none"})`);
            await setConfigOption(effortSessionId, "thought_level", effortLevel, effortSignal)
        }, setModel = async modelParams => {
            let connectedSessionId = await connect();
            await applyModel(connectedSessionId, modelParams.modelId), typeof modelParams.reasoningEffort == "string" && modelParams.reasoningEffort !== configState.thoughtLevel && await applyEffort(connectedSessionId, modelParams.reasoningEffort)
        }, applyTurnConfig = async (turnSessionId, turnInput) => {
            let signal = turnInput.abortController?.signal;
            if (turnInput.model && await applyModel(turnSessionId, turnInput.model, signal), !turnInput.effort || turnInput.effort === configState.thoughtLevel) return;
            let offeredLevels = configState.offeredLevels ?? [];
            try {
                await applyEffort(turnSessionId, turnInput.effort, signal), effortNoticeDeduper.clear();
                return
            } catch (err) {
                if (signal?.aborted) throw err;
                return logWarnMessage("agy effort re-apply failed — continuing the turn", {
                    model: configState.model,
                    effort: turnInput.effort,
                    error: err instanceof Error ? err.message : String(err)
                }), effortNoticeDeduper.take({
                    requested: turnInput.effort,
                    model: configState.model,
                    cause: offeredLevels.includes(turnInput.effort) ? "not-confirmed" : "not-offered",
                    inEffect: configState.thoughtLevel,
                    offered: configState.offeredLevels
                })
            }
        }, awaitPrompts = async turn => {
            let promptResults = [];
            try {
                for (let i = 0; i < turn.prompts.length; i++) {
                    let promptResponse = await turn.prompts[i];
                    promptResults.push(coerceToPlainObject(promptResponse.result))
                }
            } finally {
                turn.accepting = !1
            }
            return promptResults
        };
    return {
        connect,
        shutdown,
        currentModelId: () => configState.model,
        hasSession: () => activeSessionId !== null,
        setModel,
        compact: async () => {
            let triggeredAt = new Date().toISOString();
            if (!activeSessionId && systemPromptAppend === void 0) return {
                kind: "noop",
                runtime: "agy",
                reason: "session is not started yet — send a message first, then /compact",
                triggered_at: triggeredAt
            };
            try {
                let compactSessionId = await connect();
                return await request("session/prompt", {
                    sessionId: compactSessionId,
                    prompt: [{
                        type: "text",
                        text: "/compact"
                    }]
                }), {
                    kind: "succeeded",
                    runtime: "agy",
                    triggered_at: triggeredAt
                }
            } catch (err) {
                return {
                    kind: "failed",
                    runtime: "agy",
                    error: err instanceof Error ? err.message : String(err),
                    triggered_at: triggeredAt
                }
            }
        },
        activeTurnId: () => activeTurn?.id,
        activeTurnStartedAt: () => activeTurn?.startedAt,
        activeTurnSkipObserved: () => activeTurn?.skipObserved ?? !1,
        steerActiveTurn: async (steerText, turnId, attachments) => {
            if (!activeSessionId || activeTurn?.id !== turnId) return !1;
            let skipObserved = activeTurn.skipObserved,
                attachmentBlocks = await Ey(attachments),
                currentTurn = activeTurn;
            if (!activeSessionId || currentTurn?.id !== turnId || !currentTurn.accepting || currentTurn.skipObserved && !skipObserved) return !1;
            try {
                let promptRequest = request("session/prompt", {
                    sessionId: activeSessionId,
                    prompt: [{
                        type: "text",
                        text: steerText
                    }, ...attachmentBlocks]
                }, currentTurn.signal);
                return promptRequest.catch(() => {}), currentTurn.prompts.push(promptRequest), !0
            } catch {
                return !1
            }
        },
        run: async input => {
            if (typeof input.systemPrompt == "string") throw new Error(tu);
            let promptText = await aO(input.prompt),
                attachmentBlocks = await Ey(input.attachments),
                promptBlocks = [...promptText.trim() ? [{
                    type: "text",
                    text: promptText
                }] : [], ...attachmentBlocks];
            if (promptBlocks.length === 0) return {
                text: "",
                usage: void 0
            };
            if (runInFlight) throw new Error("agy adapter run() is already in flight for this session");
            runInFlight = !0;
            try {
                let append = input.systemPrompt?.append ?? "";
                systemPromptAppend = jobsToken ? [append, AGY_LAZY_JOBS_NOTE].filter(Boolean).join(`

`) : append;
                let runSessionId = await connect(input.abortController?.signal);
                if (input.abortController?.signal.aborted) throw new AgentSdkTurnInterruptedError;
                let effortNotice = await applyTurnConfig(runSessionId, input),
                    now = Date.now(),
                    firstTokenMs, signal = input.abortController?.signal,
                    turnState = {
                        id: `agy-turn-${++turnCounter}`,
                        startedAt: now,
                        signal,
                        prompts: [],
                        accepting: !0,
                        textParts: [],
                        onStream: input.onStream,
                        onExecutionEvent: input.onExecutionEvent,
                        markFirstToken: () => {
                            firstTokenMs === void 0 && (firstTokenMs = Date.now() - now)
                        },
                        skipObserved: !1,
                        selfCancelled: !1,
                        toolsInFlight: new Set
                    },
                    onAbort = () => {
                        let turnAbortReason = normalizeTurnAbortReason(signal?.reason);
                        turnAbortReason && (pendingInterrupt = {
                            reason: turnAbortReason,
                            toolInFlight: turnState.toolsInFlight.size > 0
                        }), activeTurn === turnState && (activeTurn = null), child?.notify("session/cancel", {
                            sessionId: runSessionId
                        })
                    };
                signal?.addEventListener("abort", onAbort, {
                    once: !0
                }), effortNotice && promptBlocks.unshift({
                    type: "text",
                    text: effortNotice
                });
                let interruptMarker = takeInterruptMarker();
                interruptMarker && promptBlocks.unshift({
                    type: "text",
                    text: interruptMarker
                });
                try {
                    input.onTurnAcknowledged?.(), activeTurn = turnState, turnState.prompts.push(request("session/prompt", {
                        sessionId: runSessionId,
                        prompt: promptBlocks
                    }, signal));
                    let responseResults = await awaitPrompts(turnState);
                    if (signal?.aborted) throw new AgentSdkTurnInterruptedError;
                    return {
                        sessionId: runSessionId,
                        text: turnState.textParts.join(""),
                        usage: mapAgyUsageToDrainUsage(responseResults, turnState.contextUsed, configState.model),
                        firstTokenLatencyMs: firstTokenMs
                    }
                } catch (err) {
                    throw signal?.aborted ? new AgentSdkTurnInterruptedError : (child?.notify("session/cancel", {
                        sessionId: runSessionId
                    }), err)
                } finally {
                    signal?.removeEventListener("abort", onAbort), activeTurn === turnState && (activeTurn = null)
                }
            } finally {
                runInFlight = !1
            }
        }
    }
}
