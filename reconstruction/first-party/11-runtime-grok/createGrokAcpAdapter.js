// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: createGrokAcpAdapter  (minified: rk, daemon.pretty.js:65364)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.2, v0.9.0 (maps/history_daemon.json)
// locals: 144 renamed — 18 from the code at the binding (rule), 126 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.7.1 (high): It sits behind the same seam as Claude and Codex rather than beside it: one long-lived agent process per session, duoduo's own tools reachable from it, mid-turn steering, and the same kind/instance/job/partition prompt fields
// changelog v0.9.0 (medium): Grok's 1-hour turn cap and 30-second request timeout are removed; ... Grok and Agy turn-lifecycle hardening.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createGrokAcpAdapter(options) {
    let grokBinary = options.grokBinary ?? "grok",
        cwd = options.cwd,
        sdkSessionId = options.sdkSessionId,
        env = options.env ?? {},
        sessionKind = options.sessionKind ?? "partition",
        agentProfile = grokAgentProfile(sessionKind),
        clientHooks = grokClientHooks(),
        sessionMcp = options.sessionMcp,
        mcpToken = sessionMcp ? sessionMcp.registry.mint(sessionMcp.factory) : void 0,
        buildMcpServers = () => sessionMcp && mcpToken ? [buildMcpBridgeServerSpec({
            socketPath: sessionMcp.socketPath,
            token: mcpToken
        })] : [],
        child = null,
        activeSessionId = null,
        shuttingDown = !1,
        connectPromise = null,
        runInFlight = !1,
        activeTurn = null,
        detachedStreamSink, loadingSession = !1,
        loadSession = async (loadParams, loadSignal) => {
            loadingSession = !0;
            try {
                return await request("session/load", loadParams, loadSignal)
            } finally {
                loadingSession = !1
            }
        }, detachedTextParts = [], activeTurnId, activeTurnStartedAt, skipObserved = !1, selfCancelled = !1, map = new Map, toolsInFlight = new Set, pendingInterrupt = null, effortNoticeDeduper = createEffortNoticeDeduper(), turnCounter = 0, currentModelId, reportedReasoningEffort, appliedReasoningEffort, systemPromptSpec, loadedOverrideLayers, resetTurnState = () => {
            activeTurnId = void 0, activeTurnStartedAt = void 0, skipObserved = !1, selfCancelled = !1, map.clear(), toolsInFlight.clear()
        }, takeInterruptMarker = () => {
            let interrupt = pendingInterrupt;
            return pendingInterrupt = null, interrupt ? selectInterruptMarkerText(interrupt.reason, interrupt.toolInFlight) : null
        }, flushDetachedTurn = () => {
            let text = detachedTextParts.join("");
            detachedTextParts.length = 0, text && Promise.resolve(options.onDetachedTurn?.({
                text
            })).catch(err => {
                logWarnMessage("grok detached-turn sink failed", {
                    error: err instanceof Error ? err.message : String(err)
                })
            })
        }, handleSessionUpdate = notification => {
            if (loadingSession) return;
            let notificationParams = coerceToPlainObject(notification.params),
                update = coerceToPlainObject(notificationParams.update),
                updateKind = String(update.sessionUpdate ?? "");
            if (updateKind === "agent_message_chunk") {
                let text = flattenAcpContentText(update.content);
                if (!text) return;
                if (activeTurn) {
                    activeTurn.markFirstToken(), activeTurn.textParts.push(text), activeTurn.onStream?.(text);
                    return
                }
                if (detachedStreamSink) {
                    detachedStreamSink(text);
                    return
                }
                detachedTextParts.push(text);
                return
            }
            if (updateKind === "turn_completed") {
                activeTurn || flushDetachedTurn();
                return
            }
            if (activeTurn) {
                if (updateKind === "agent_thought_chunk") {
                    let thought = flattenAcpContentText(update.content);
                    thought && activeTurn.onExecutionEvent?.({
                        type: "thought_chunk",
                        text: thought
                    });
                    return
                }
                if (updateKind === "tool_call") {
                    let toolCallId = String(update.toolCallId ?? update.tool_call_id ?? ""),
                        toolName = canonicalGrokToolName(update);
                    if (!toolCallId) return;
                    toolName === Ms && (skipObserved = !0), map.set(toolCallId, toolName), toolsInFlight.add(toolCallId), activeTurn.onExecutionEvent?.({
                        type: "tool_use",
                        toolUseId: toolCallId,
                        toolName,
                        input: update.rawInput ?? update.raw_input ?? {}
                    });
                    return
                }
                if (updateKind === "tool_call_update") {
                    let status = String(update.status ?? "");
                    if (status !== "completed" && status !== "failed") return;
                    let toolCallId = String(update.toolCallId ?? update.tool_call_id ?? "");
                    if (!toolCallId) return;
                    toolsInFlight.delete(toolCallId), activeTurn.onExecutionEvent?.({
                        type: "tool_result",
                        toolUseId: toolCallId,
                        isError: status === "failed",
                        summary: flattenAcpContentText(update.content) || status
                    });
                    let calledToolName = map.get(toolCallId);
                    status === "completed" && calledToolName === Ms && !selfCancelled && (selfCancelled = !0, activeSessionId && child?.notify("session/cancel", {
                        sessionId: activeSessionId
                    }))
                }
            }
        }, setSystemPromptSpec = systemPrompt => {
            if (typeof systemPrompt == "string") {
                systemPromptSpec = {
                    mode: "override",
                    layers: systemPrompt
                };
                return
            }
            systemPromptSpec = {
                mode: "append",
                layers: systemPrompt?.append ?? ""
            }
        }, buildSessionMeta = mode => {
            let meta = {
                agentProfile,
                "x.ai/hooks": clientHooks
            };
            return systemPromptSpec ? systemPromptSpec.mode === "override" ? (meta.systemPromptOverride = systemPromptSpec.layers, meta) : (mode === "new" && systemPromptSpec.layers.length > 0 && (meta.rules = systemPromptSpec.layers), meta) : meta
        }, markOverrideLoaded = () => {
            systemPromptSpec?.mode === "override" && (loadedOverrideLayers = systemPromptSpec.layers)
        }, extractSessionId = response => {
            let result = response.result ?? response,
                meta = result._meta ?? {};
            return typeof result.sessionId == "string" && result.sessionId || typeof meta.sessionId == "string" && meta.sessionId || void 0
        }, reloadIfOverrideChanged = async reloadSignal => {
            if (!activeSessionId || systemPromptSpec?.mode !== "override" || loadedOverrideLayers === systemPromptSpec.layers) return;
            let loadResponse = await loadSession({
                    sessionId: activeSessionId,
                    cwd,
                    mcpServers: buildMcpServers(),
                    _meta: buildSessionMeta("load")
                }, reloadSignal),
                loadedSessionId = extractSessionId(loadResponse);
            if (loadedSessionId !== void 0 && loadedSessionId !== activeSessionId) throw new Error(`session/load did not resume ${activeSessionId} (got ${String(loadedSessionId)}); refusing to fork`);
            currentModelId = cO(loadResponse) ?? currentModelId, markOverrideLoaded()
        }, request = (method, params, requestSignal) => child ? child.request(method, params, requestSignal) : Promise.reject(new Error("grok ACP process is not running")), handleNotification = (sourceChild, method, notification) => {
            let updateParams = coerceToPlainObject(notification.params);
            if (!(typeof updateParams.sessionId == "string" && updateParams.sessionId !== activeSessionId)) {
                let modelState = vht(updateParams.update);
                modelState && (modelState.modelId && (currentModelId = modelState.modelId), reportedReasoningEffort = modelState.reasoningEffort), _ht(method) && sourceChild === child && handleSessionUpdate(notification)
            }
            options.onNotification?.(method), logDebugMessage(`grok ACP notification ${method}`)
        }, ensureChild = () => {
            if (child) return;
            let childEnv = {
                ...process.env,
                ...env,
                ...oke
            };
            delete childEnv.GROK_HOME;
            let spawned = spawnAcpJsonRpcProcess({
                label: "grok ACP",
                command: grokBinary,
                args: ["agent", "--always-approve", "--no-leader", "stdio"],
                cwd,
                env: childEnv,
                onNotification: (notifyMethod, notifyPayload) => handleNotification(spawned, notifyMethod, notifyPayload),
                onRequest: (requestMethod, requestParams) => {
                    if (requestMethod !== hht) return;
                    let gate = decideGrokToolGate(sessionKind, requestParams);
                    return gate.decision === "deny" && logInfoMessage("grok tool gate denied a call", {
                        tool: coerceToPlainObject(requestParams).toolName
                    }), gate
                },
                onExit: exitError => handleChildGone(spawned, exitError)
            });
            child = spawned
        }, handleChildGone = (goneChild, exitReason) => {
            child !== null && child !== goneChild || (shuttingDown || (activeSessionId && (sdkSessionId = activeSessionId), activeSessionId = null, connectPromise = null), currentModelId = void 0, appliedReasoningEffort = void 0, reportedReasoningEffort = void 0, loadedOverrideLayers = void 0, child = null, logDebugMessage(`grok ACP child gone: ${exitReason.message}`))
        }, connect = async connectSignal => {
            if (activeSessionId) return activeSessionId;
            if (connectPromise) return connectPromise;
            connectPromise = (async () => {
                ensureChild();
                let result = (await request("initialize", {
                        protocolVersion: 1,
                        clientInfo: {
                            name: "duoduo",
                            version: "0.0.0"
                        },
                        clientCapabilities: {
                            fs: {},
                            terminal: !1
                        },
                        _meta: {
                            startupHints: {
                                nonInteractive: !0,
                                skipGitStatus: !0,
                                skipProjectLayout: !0
                            },
                            clientType: "duoduo",
                            clientVersion: "0.0.0"
                        }
                    }, connectSignal)).result ?? {},
                    authMethods = result.authMethods ?? result.auth_methods,
                    authMethod = authMethods?.find(candidate => candidate.id === "cached_token") ?? authMethods?.[0];
                if (authMethod?.id && await request("authenticate", {
                        methodId: authMethod.id,
                        _meta: {
                            headless: !0
                        }
                    }, connectSignal), sdkSessionId) {
                    let resumeResponse = await loadSession({
                            sessionId: sdkSessionId,
                            cwd,
                            mcpServers: buildMcpServers(),
                            _meta: buildSessionMeta("load")
                        }, connectSignal),
                        resumedSessionId = extractSessionId(resumeResponse);
                    if (resumedSessionId !== sdkSessionId) throw new Error(`session/load did not resume ${sdkSessionId} (got ${String(resumedSessionId)}); refusing to session/new`);
                    return activeSessionId = resumedSessionId, currentModelId = cO(resumeResponse) ?? currentModelId, markOverrideLoaded(), activeSessionId
                }
                let newResponse = await request("session/new", {
                        cwd,
                        mcpServers: buildMcpServers(),
                        _meta: buildSessionMeta("new")
                    }, connectSignal),
                    sessionId = (newResponse.result ?? newResponse).sessionId;
                if (typeof sessionId != "string" || sessionId.length === 0) throw new Error("session/new did not return sessionId");
                return activeSessionId = sessionId, sdkSessionId = sessionId, currentModelId = cO(newResponse) ?? currentModelId, markOverrideLoaded(), activeSessionId
            })();
            try {
                return await connectPromise
            } catch (err) {
                throw connectPromise = null, await shutdown(), err
            }
        }, shutdown = async () => {
            if (shuttingDown) return;
            shuttingDown = !0, connectPromise = null, activeSessionId = null, resetTurnState(), activeTurn = null, detachedStreamSink = void 0, flushDetachedTurn();
            let oldChild = child;
            child = null, oldChild && await oldChild.stop(), shuttingDown = !1
        }, closeAdapter = async () => {
            mcpToken && sessionMcp?.registry.revoke(mcpToken), await shutdown()
        }, applyModel = async (modelParams, modelSignal) => {
            let connectedSessionId = await connect(modelSignal);
            reportedReasoningEffort = void 0;
            let setModelParams = {
                sessionId: connectedSessionId,
                modelId: modelParams.modelId
            };
            typeof modelParams.reasoningEffort == "string" && (setModelParams._meta = {
                reasoningEffort: modelParams.reasoningEffort
            });
            let setModelResponse = await request("session/set_model", setModelParams, modelSignal);
            if (currentModelId = tk(cO(setModelResponse), modelParams.modelId) ?? currentModelId, typeof modelParams.reasoningEffort != "string") {
                appliedReasoningEffort = void 0;
                return
            }
            let confirmedEffort = bht(setModelResponse) ?? reportedReasoningEffort;
            if (confirmedEffort !== modelParams.reasoningEffort) throw new dO(modelParams.reasoningEffort, confirmedEffort);
            appliedReasoningEffort = modelParams.reasoningEffort
        }, errorMessage = error => error instanceof Error ? error.message : String(error);
    return {
        connect,
        shutdown: closeAdapter,
        currentModelId: () => currentModelId,
        hasSession: () => activeSessionId !== null,
        setModel: modelParams => applyModel(modelParams),
        compact: async () => {
            let triggeredAt = new Date().toISOString();
            if (!activeSessionId && !systemPromptSpec) return {
                kind: "noop",
                runtime: "grok",
                reason: "session is not started yet — send a message first, then /compact",
                triggered_at: triggeredAt
            };
            try {
                let compactSessionId = await connect();
                return await request(GROK_ACP_COMPACT, {
                    sessionId: compactSessionId
                }), {
                    kind: "succeeded",
                    runtime: "grok",
                    triggered_at: triggeredAt
                }
            } catch (err) {
                return {
                    kind: "failed",
                    runtime: "grok",
                    error: errorMessage(err),
                    triggered_at: triggeredAt
                }
            }
        },
        activeTurnId: () => activeTurnId,
        activeTurnStartedAt: () => activeTurnStartedAt,
        activeTurnSkipObserved: () => skipObserved,
        steerActiveTurn: async (steerText, turnId, attachments) => {
            if (!activeSessionId || activeTurnId !== turnId) return !1;
            let skipObservedAtStart = skipObserved,
                attachmentBlocks = await Ey(attachments);
            if (!activeSessionId || activeTurnId !== turnId || skipObserved && !skipObservedAtStart) return !1;
            let interjectParams = {
                sessionId: activeSessionId,
                text: steerText
            };
            attachmentBlocks.length > 0 && (interjectParams.content = [{
                type: "text",
                text: steerText
            }, ...attachmentBlocks]);
            try {
                return await request(grokAcpExtMethod("interject"), interjectParams), !0
            } catch {
                return !1
            }
        },
        run: async input => {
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
            if (runInFlight) throw new Error("grok adapter run() is already in flight for this session");
            runInFlight = !0;
            let effortNotice;
            try {
                detachedStreamSink = void 0, flushDetachedTurn(), setSystemPromptSpec(input.systemPrompt);
                let turnSessionId = await connect(input.abortController?.signal);
                if (await reloadIfOverrideChanged(input.abortController?.signal), input.abortController?.signal.aborted) throw new AgentSdkTurnInterruptedError;
                let model = input.model,
                    effort = input.effort;
                if (model || effort) {
                    let targetModelId = model ?? currentModelId;
                    if (effort && !targetModelId) logWarnMessage("grok effort re-apply skipped — no current model id", {
                        effort
                    });
                    else if (targetModelId && (!!(model && model !== currentModelId) || !!(effort && effort !== appliedReasoningEffort))) try {
                        await applyModel({
                            modelId: targetModelId,
                            reasoningEffort: effort
                        }, input.abortController?.signal), effortNoticeDeduper.clear()
                    } catch (err) {
                        let errMessage = err instanceof Error ? err.message : String(err);
                        if (typeof effort == "string" && errMessage.includes("reasoningEffort")) logWarnMessage("grok effort re-apply was not confirmed — continuing the turn", {
                            modelId: targetModelId,
                            effort,
                            error: errMessage
                        }), effortNotice = effortNoticeDeduper.take({
                            requested: effort,
                            model: currentModelId ?? targetModelId,
                            cause: "not-confirmed",
                            inEffect: err instanceof dO ? err.got : void 0
                        });
                        else throw err
                    }
                }
                let now = Date.now(),
                    firstTokenMs, textParts = [];
                activeTurnId = `grok-turn-${++turnCounter}`, activeTurnStartedAt = now, skipObserved = !1, activeTurn = {
                    onStream: input.onStream,
                    onExecutionEvent: input.onExecutionEvent,
                    textParts,
                    markFirstToken: () => {
                        firstTokenMs === void 0 && (firstTokenMs = Date.now() - now)
                    }
                };
                let onAbort = () => {
                    let turnAbortReason = normalizeTurnAbortReason(input.abortController?.signal.reason);
                    turnAbortReason && (pendingInterrupt = {
                        reason: turnAbortReason,
                        toolInFlight: toolsInFlight.size > 0
                    }), resetTurnState(), child?.notify("session/cancel", {
                        sessionId: turnSessionId
                    })
                };
                input.abortController?.signal.addEventListener("abort", onAbort, {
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
                    input.onTurnAcknowledged?.();
                    let promptResponse = await request("session/prompt", {
                        sessionId: turnSessionId,
                        prompt: promptBlocks
                    }, input.abortController?.signal);
                    if (input.abortController?.signal.aborted) throw new AgentSdkTurnInterruptedError;
                    let promptResult = promptResponse.result ?? promptResponse;
                    return {
                        sessionId: turnSessionId,
                        text: textParts.join(""),
                        usage: mapGrokUsageToDrainUsage(promptResult),
                        firstTokenLatencyMs: firstTokenMs
                    }
                } catch (err) {
                    throw err instanceof AgentSdkTurnInterruptedError ? err : input.abortController?.signal.aborted ? new AgentSdkTurnInterruptedError : (child?.notify("session/cancel", {
                        sessionId: turnSessionId
                    }), err)
                } finally {
                    input.abortController?.signal.removeEventListener("abort", onAbort), detachedStreamSink = child && input.abortController?.signal.aborted ? input.onStream : void 0, activeTurn = null, resetTurnState()
                }
            } finally {
                runInFlight = !1
            }
        }
    }
}
