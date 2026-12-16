// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: createGrokAcpAdapter  (minified: NS, daemon.pretty.js:64925)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.2, v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 132 renamed — 19 from the code at the binding (rule), 113 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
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
        acpTurnTracker = createAcpTurnTracker({
            idPrefix: "grok-turn",
            toolCall: toolUpdate => ({
                toolName: canonicalGrokToolName(toolUpdate),
                input: toolUpdate.rawInput ?? toolUpdate.raw_input ?? {}
            }),
            toolResultName: (resultUpdate, trackedToolName) => trackedToolName,
            sessionId: () => activeSessionId,
            cancel: cancelSessionId => child?.notify("session/cancel", {
                sessionId: cancelSessionId
            })
        }),
        detachedStreamSink, loadingSession = !1,
        loadSession = async (loadParams, loadSignal) => {
            loadingSession = !0;
            try {
                return await request("session/load", loadParams, loadSignal)
            } finally {
                loadingSession = !1
            }
        }, detachedTextParts = [], currentModelId, reportedEffort, appliedEffort, systemPromptSpec, loadedOverrideLayers, flushDetachedTurn = () => {
            let detachedText = detachedTextParts.join("");
            detachedTextParts.length = 0, detachedText && Promise.resolve(options.onDetachedTurn?.({
                text: detachedText
            })).catch(err => {
                logWarnMessage("grok detached-turn sink failed", {
                    error: err instanceof Error ? err.message : String(err)
                })
            })
        }, handleSessionUpdate = notification => {
            if (loadingSession) return;
            let update = coerceToPlainObject(coerceToPlainObject(notification.params).update);
            if (activeTurn) {
                acpTurnTracker.handleUpdate(update, activeTurn);
                return
            }
            let updateKind = String(update.sessionUpdate ?? "");
            if (updateKind === "agent_message_chunk") {
                let messageText = flattenAcpContentText(update.content);
                if (!messageText) return;
                if (detachedStreamSink) {
                    detachedStreamSink(messageText);
                    return
                }
                detachedTextParts.push(messageText);
                return
            }
            updateKind === "turn_completed" && flushDetachedTurn()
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
            currentModelId = iO(loadResponse) ?? currentModelId, markOverrideLoaded()
        }, request = (method, params, requestSignal) => child ? child.request(method, params, requestSignal) : Promise.reject(new Error("grok ACP process is not running")), handleNotification = (sourceChild, method, notification) => {
            let updateParams = coerceToPlainObject(notification.params);
            if (!(typeof updateParams.sessionId == "string" && updateParams.sessionId !== activeSessionId)) {
                let modelState = Tmt(updateParams.update);
                modelState && (modelState.modelId && (currentModelId = modelState.modelId), reportedEffort = modelState.reasoningEffort), Rmt(method) && sourceChild === child && handleSessionUpdate(notification)
            }
            options.onNotification?.(method), logDebugMessage(`grok ACP notification ${method}`)
        }, ensureChild = () => {
            if (child) return;
            let childEnv = {
                ...process.env,
                ...env,
                ...lSe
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
                    if (requestMethod !== kmt) return;
                    let gate = decideGrokToolGate(sessionKind, requestParams);
                    if (gate.decision === "deny") logInfoMessage("grok tool gate denied a call", {
                        tool: coerceToPlainObject(requestParams).toolName
                    });
                    else if (coerceToPlainObject(requestParams).toolName === `${D6}Skip`) {
                        let liveTurn = acpTurnTracker.live();
                        liveTurn && (liveTurn.skipObserved = !0)
                    }
                    return gate
                },
                onExit: exitError => handleChildGone(spawned, exitError)
            });
            child = spawned
        }, handleChildGone = (goneChild, exitReason) => {
            child !== null && child !== goneChild || (shuttingDown || (activeSessionId && (sdkSessionId = activeSessionId), activeSessionId = null, connectPromise = null), currentModelId = void 0, appliedEffort = void 0, reportedEffort = void 0, loadedOverrideLayers = void 0, child = null, logDebugMessage(`grok ACP child gone: ${exitReason.message}`))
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
                    return activeSessionId = resumedSessionId, currentModelId = iO(resumeResponse) ?? currentModelId, markOverrideLoaded(), activeSessionId
                }
                let newResponse = await request("session/new", {
                        cwd,
                        mcpServers: buildMcpServers(),
                        _meta: buildSessionMeta("new")
                    }, connectSignal),
                    sessionId = (newResponse.result ?? newResponse).sessionId;
                if (typeof sessionId != "string" || sessionId.length === 0) throw new Error("session/new did not return sessionId");
                return activeSessionId = sessionId, sdkSessionId = sessionId, currentModelId = iO(newResponse) ?? currentModelId, markOverrideLoaded(), activeSessionId
            })();
            try {
                return await connectPromise
            } catch (err) {
                throw connectPromise = null, await stopChild(), err
            }
        }, stopChild = async () => {
            if (shuttingDown) return;
            shuttingDown = !0, connectPromise = null, activeSessionId = null, acpTurnTracker.clear(), activeTurn = null, detachedStreamSink = void 0, flushDetachedTurn();
            let oldChild = child;
            child = null, oldChild && await oldChild.stop(), shuttingDown = !1
        }, shutdown = async () => {
            mcpToken && sessionMcp?.registry.revoke(mcpToken), await stopChild()
        }, applyModel = async (modelParams, modelSignal) => {
            let connectedSessionId = await connect(modelSignal);
            reportedEffort = void 0;
            let setModelParams = {
                sessionId: connectedSessionId,
                modelId: modelParams.modelId
            };
            typeof modelParams.reasoningEffort == "string" && (setModelParams._meta = {
                reasoningEffort: modelParams.reasoningEffort
            });
            let setModelResponse = await request("session/set_model", setModelParams, modelSignal);
            if (currentModelId = OS(iO(setModelResponse), modelParams.modelId) ?? currentModelId, typeof modelParams.reasoningEffort != "string") {
                appliedEffort = void 0;
                return
            }
            let confirmedEffort = Imt(setModelResponse) ?? reportedEffort;
            if (confirmedEffort !== modelParams.reasoningEffort) throw new oO(modelParams.reasoningEffort, confirmedEffort);
            appliedEffort = modelParams.reasoningEffort
        }, errorMessage = error => error instanceof Error ? error.message : String(error);
    return {
        connect,
        shutdown,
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
        activeTurnId: () => acpTurnTracker.live()?.id,
        activeTurnSkipObserved: () => acpTurnTracker.live()?.skipObserved ?? !1,
        steerActiveTurn: async (steerText, turnId, attachments) => {
            let steer = await acpTurnTracker.prepareSteer(turnId, attachments);
            if (!steer) return !1;
            let {
                sessionId,
                images
            } = steer, interjectParams = {
                sessionId,
                text: steerText
            };
            images.length > 0 && (interjectParams.content = [{
                type: "text",
                text: steerText
            }, ...images]);
            try {
                return await request(grokAcpExtMethod("interject"), interjectParams), !0
            } catch {
                return !1
            }
        },
        run: async input => {
            let promptText = await Hc(input.prompt),
                attachmentBlocks = await sy(input.attachments),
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
            let effortNoticeText;
            try {
                detachedStreamSink = void 0, flushDetachedTurn(), setSystemPromptSpec(input.systemPrompt);
                let guardAbort = pendingCall => pendingCall.catch(failure => {
                        throw notAcceptedIfAborted(input.abortController?.signal) ?? failure
                    }),
                    runSessionId = await guardAbort(connect(input.abortController?.signal));
                await guardAbort(reloadIfOverrideChanged(input.abortController?.signal));
                let model = input.model,
                    effort = input.effort;
                if (model || effort) {
                    let targetModelId = model ?? currentModelId;
                    if (effort && !targetModelId) logWarnMessage("grok effort re-apply skipped — no current model id", {
                        effort
                    });
                    else if (targetModelId && (!!(model && model !== currentModelId) || !!(effort && effort !== appliedEffort))) try {
                        await guardAbort(applyModel({
                            modelId: targetModelId,
                            reasoningEffort: effort
                        }, input.abortController?.signal)), acpTurnTracker.effortNotice.clear()
                    } catch (err) {
                        let errMessage = err instanceof Error ? err.message : String(err);
                        if (typeof effort == "string" && errMessage.includes("reasoningEffort")) logWarnMessage("grok effort re-apply was not confirmed — continuing the turn", {
                            modelId: targetModelId,
                            effort,
                            error: errMessage
                        }), effortNoticeText = acpTurnTracker.effortNotice.take({
                            requested: effort,
                            model: currentModelId ?? targetModelId,
                            cause: "not-confirmed",
                            inEffect: err instanceof oO ? err.got : void 0
                        });
                        else throw err
                    }
                }
                let abortedError = notAcceptedIfAborted(input.abortController?.signal);
                if (abortedError) throw abortedError;
                let turnState = acpTurnTracker.begin(input, {});
                activeTurn = turnState;
                let disarmAbort = acpTurnTracker.armAbort(turnState, runSessionId, input.abortController?.signal);
                acpTurnTracker.prefixPrompt(promptBlocks, effortNoticeText);
                try {
                    input.onTurnAcknowledged?.();
                    let promptResponse = await request("session/prompt", {
                        sessionId: runSessionId,
                        prompt: promptBlocks
                    }, input.abortController?.signal);
                    if (input.abortController?.signal.aborted) throw new AgentSdkTurnInterruptedError;
                    let result = promptResponse.result ?? promptResponse;
                    return {
                        sessionId: runSessionId,
                        text: turnState.textParts.join(""),
                        usage: mapGrokUsageToDrainUsage(result),
                        firstTokenLatencyMs: turnState.firstTokenLatencyMs,
                        skipped: turnState.selfCancelled
                    }
                } catch (err) {
                    throw err instanceof AgentSdkTurnInterruptedError ? err : input.abortController?.signal.aborted ? new AgentSdkTurnInterruptedError : (child?.notify("session/cancel", {
                        sessionId: runSessionId
                    }), err)
                } finally {
                    disarmAbort(), detachedStreamSink = child && input.abortController?.signal.aborted ? input.onStream : void 0, activeTurn = null, acpTurnTracker.clear()
                }
            } finally {
                runInFlight = !1
            }
        }
    }
}
