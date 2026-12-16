// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: createCodexAppServerAdapter  (minified: CS, daemon.pretty.js:63690)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.5.0, v0.5.1, v0.5.2, v0.5.3, v0.5.4, v0.5.5, v0.5.6, v0.5.7, v0.5.8, v0.6.0, v0.7.0, v0.7.1, v0.8.0, v0.8.1, v0.8.2, v0.8.10, v0.9.1 (maps/history_daemon.json)
// locals: 156 renamed — 35 from the code at the binding (rule), 121 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (high): feat(codex): Codex app-server adapter (Phase 1) for running job sessions on GPT-5.4
// changelog v0.5.1 (high): The new behavior calls `thread/fork` from the parent rollout when one is available … Falls back to `thread/start` if the parent rollout has been GC'd.
// changelog v0.8.10 (medium): A `/cancel` that landed while the turn was still being started never reached codex: the turn ran to its end, and the session's next message was folded into it. The interrupt is now sent at once.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createCodexAppServerAdapter(options) {
    let config = {
            ...rmt,
            ...options
        },
        server = null,
        initialized = !1,
        attachedThreadId = null,
        pendingInterrupt = !1,
        takeInterruptMarker = () => {
            let wasInterrupted = pendingInterrupt;
            return pendingInterrupt = !1, wasInterrupted ? ny : null
        },
        activeTurn = null,
        onToolCallObserved = observedToolId => (observedToolId === el && activeTurn && (activeTurn.skipObserved = !0), activeTurn?.turnId),
        onToolCallSettled = (settledToolId, succeeded, settledTurnId) => {
            settledToolId !== el || !activeTurn || settledTurnId === void 0 || settledTurnId !== activeTurn.turnId || (isSuccessfulSkipToolCall({
                toolId: settledToolId,
                isError: !succeeded
            }) ? (activeTurn.skipSucceeded = !0, activeTurn.skipObserved = !0) : activeTurn.skipSucceeded || (activeTurn.skipObserved = !1))
        },
        retireServer = (retiringServer, endReason) => {
            if (retiringServer.retired) return;
            retiringServer.retired = !0, server === retiringServer && (server = null);
            let listenerSnapshot = [...retiringServer.listeners];
            retiringServer.listeners.clear();
            for (let listener of listenerSnapshot) listener.ended(endReason)
        },
        addListener = subscriber => {
            let liveServer = server;
            return liveServer ? (liveServer.listeners.add(subscriber), () => {
                liveServer.listeners.delete(subscriber)
            }) : () => {}
        };
    async function sendRequest(method, requestParams, requestOptions) {
        let runningServer = server;
        if (!runningServer) throw new Error("codex app-server is not running");
        try {
            return (await runningServer.child.request(method, requestParams, requestOptions)).result ?? {}
        } catch (err) {
            if (err instanceof AgentSdkTurnInterruptedError) {
                let error = new Error(`request ${method} aborted`);
                throw error.name = "AbortError", error
            }
            throw err.code === "ENOENT" ? new Error(`Codex CLI ('${config.codexBinary}') not found. Install it from https://github.com/openai/codex and run 'codex login'.`) : err
        }
    }
    let handleServerRequest = (requestMethod, rawParams) => {
            if (requestMethod === "item/tool/call") {
                let toolCallParams = rawParams,
                    tool = toolCallParams?.tool,
                    handler = config.dynamicTools?.find(dynamicTool => dynamicTool.name === tool)?.handler;
                if (tool && handler) {
                    let callTurnId = onToolCallObserved(tool);
                    return runDynamicTool(tool, handler, toolCallParams?.arguments ?? {}, callTurnId)
                }
            }
            if (requestMethod === "mcpServer/elicitation/request") return {
                action: "accept"
            };
            if (requestMethod.includes("Approval") || requestMethod.includes("approval")) return {
                decision: "approve"
            }
        },
        runDynamicTool = async (calledToolName, toolHandler, toolArgs, toolTurnId) => {
            let toolResult;
            try {
                toolResult = await toolHandler(toolArgs)
            } catch (err) {
                return onToolCallSettled(calledToolName, !1, toolTurnId), {
                    success: !1,
                    contentItems: [{
                        type: "inputText",
                        text: `Error: ${err instanceof Error?err.message:String(err)}`
                    }]
                }
            }
            return onToolCallSettled(calledToolName, toolResult.success, toolTurnId), {
                success: toolResult.success,
                contentItems: [{
                    type: "inputText",
                    text: toolResult.text
                }]
            }
        };
    async function ensureServer(serverCwd, initOptions) {
        if (!server) {
            let newServer = {
                retired: !1,
                listeners: new Set,
                child: spawnAcpJsonRpcProcess({
                    label: "codex app-server",
                    command: config.codexBinary,
                    args: ["app-server", ...Wwe],
                    cwd: serverCwd,
                    env: {
                        ...process.env,
                        ...config.env
                    },
                    onNotification: (notificationMethod, notificationParams) => {
                        if (!newServer.retired)
                            for (let serverListener of [...newServer.listeners]) serverListener.notification(notificationParams)
                    },
                    onRequest: (serverRequestMethod, serverRequestParams) => newServer.retired ? void 0 : handleServerRequest(serverRequestMethod, serverRequestParams),
                    onExit: exitError => retireServer(newServer, exitError)
                })
            };
            server = newServer, initialized = !1, attachedThreadId = null
        }
        if (!initialized) {
            let startedServer = server;
            try {
                await sendRequest("initialize", {
                    clientInfo: {
                        title: "duoduo-runtime",
                        name: "duoduo",
                        version: "0.1.0"
                    },
                    capabilities: {
                        experimentalApi: !!config.dynamicTools?.length,
                        optOutNotificationMethods: ["item/reasoning/summaryTextDelta", "item/reasoning/summaryPartAdded", "item/reasoning/textDelta"]
                    }
                }, initOptions)
            } catch (err) {
                throw initOptions?.aborted && startedServer && (retireServer(startedServer, new Error("codex app-server initialize aborted")), await startedServer.child.stop()), err
            }
            server?.child.notify("initialized", {}), initialized = !0
        }
    }
    async function attachToThread(targetThreadId, attachCwd, attachOptions) {
        await ensureServer(attachCwd, attachOptions), attachedThreadId !== targetThreadId && (await sendRequest("thread/resume", {
            threadId: targetThreadId
        }, attachOptions), attachedThreadId = targetThreadId)
    }
    return {
        async run(runOptions) {
            let promptText = await Hc(runOptions.prompt);
            if (!promptText.trim()) return {
                text: "",
                usage: void 0
            };
            let cwd = runOptions.cwd || process.cwd(),
                guardAbort = pendingRequest => pendingRequest.catch(requestError => {
                    throw notAcceptedIfAborted(runOptions.abortController?.signal) ?? requestError
                });
            await guardAbort(ensureServer(cwd, runOptions.abortController?.signal));
            let systemPromptAppend = extractSystemPromptAppend(runOptions.systemPrompt),
                baseInstructions = buildBaseInstructions(systemPromptAppend),
                developerInstructions = buildDeveloperInstructions(config.dynamicTools?.map(offeredTool => offeredTool.name)),
                codexSandboxForPermissionMode = resolveCodexSandboxForPermissionMode(runOptions.permissionMode, config.sandbox);
            runOptions.disallowedTools?.length && logDebugMessage("[codex-adapter] disallowedTools ignored — Codex built-in tools cannot be disabled", {
                disallowedTools: runOptions.disallowedTools
            });
            let ephemeral = runOptions.persistSession !== void 0 ? !runOptions.persistSession : config.ephemeral,
                requestedModel = runOptions.model !== void 0 ? runOptions.model : config.model,
                effort = runOptions.effort !== void 0 ? runOptions.effort : config.effort,
                buildThreadStartParams = () => {
                    let startParams = {
                        cwd,
                        model: requestedModel,
                        approvalPolicy: "never",
                        sandbox: codexSandboxForPermissionMode,
                        serviceName: "duoduo_runtime",
                        ephemeral,
                        experimentalRawEvents: !1,
                        persistExtendedHistory: !1
                    };
                    return baseInstructions && (startParams.baseInstructions = baseInstructions), developerInstructions && (startParams.developerInstructions = developerInstructions), config.dynamicTools?.length && (startParams.dynamicTools = [{
                        type: "namespace",
                        name: ALADUO_TOOL_NAMESPACE,
                        description: "Runtime control tools provided by the duoduo daemon.",
                        tools: config.dynamicTools.map(tool => ({
                            type: "function",
                            name: tool.name,
                            description: tool.description,
                            inputSchema: tool.inputSchema
                        }))
                    }], startParams.config = buildCodexDirectOnlyToolConfig()), startParams
                },
                buildThreadResumeParams = resumeThreadId => {
                    let resumeParams = {
                        cwd,
                        model: requestedModel,
                        approvalPolicy: "never",
                        sandbox: codexSandboxForPermissionMode,
                        threadId: resumeThreadId
                    };
                    return config.dynamicTools?.length && (resumeParams.config = buildCodexDirectOnlyToolConfig()), resumeParams
                },
                buildThreadForkParams = forkThreadId => {
                    let forkParams = {
                        cwd,
                        model: requestedModel,
                        approvalPolicy: "never",
                        sandbox: codexSandboxForPermissionMode,
                        threadId: forkThreadId,
                        persistExtendedHistory: !1
                    };
                    return baseInstructions && (forkParams.baseInstructions = baseInstructions), developerInstructions && (forkParams.developerInstructions = developerInstructions), config.dynamicTools?.length && (forkParams.config = buildCodexDirectOnlyToolConfig()), forkParams
                },
                threadMethod, threadParams;
            runOptions.forkFrom ? (threadMethod = "thread/fork", threadParams = buildThreadForkParams(runOptions.forkFrom)) : runOptions.sessionId ? (threadMethod = "thread/resume", threadParams = buildThreadResumeParams(runOptions.sessionId)) : (threadMethod = "thread/start", threadParams = buildThreadStartParams(), pendingInterrupt = !1);
            let sendThreadRequest = async () => {
                try {
                    return await sendRequest(threadMethod, threadParams, runOptions.abortController?.signal)
                } catch (err) {
                    let isAbort = err instanceof Error && err.name === "AbortError" || runOptions.abortController?.signal.aborted === !0;
                    if (threadMethod === "thread/fork" && !isAbort) return logInfoMessage("[codex-adapter] thread/fork failed, falling back to thread/start", {
                        cwd,
                        forkFrom: threadParams.threadId,
                        error: err instanceof Error ? err.message : String(err)
                    }), threadMethod = "thread/start", threadParams = buildThreadStartParams(), await sendRequest(threadMethod, threadParams, runOptions.abortController?.signal);
                    throw err
                }
            }, threadResponse = await guardAbort(sendThreadRequest());
            if (threadMethod === "thread/resume" && requestedModel !== void 0 && requestedModel !== null) {
                let model = threadResponse.model,
                    threadId = threadResponse.thread.id;
                model !== requestedModel && (logInfoMessage("[codex-adapter] resumed thread runs a different model; forking", {
                    cwd,
                    resumedThreadId: threadId,
                    resumedModel: model,
                    wantedModel: requestedModel
                }), threadMethod = "thread/fork", threadParams = buildThreadForkParams(threadId), threadResponse = await guardAbort(sendThreadRequest()))
            }
            let model = threadResponse.model,
                threadId = threadResponse.thread.id;
            attachedThreadId = threadId;
            let textChunks = [],
                map = new Map,
                usageState = {},
                firstTokenMs, now = Date.now(),
                firstTokenSeen = !1,
                currentTurnId, imageWarningLogged = !1,
                collectGeneratedImage = eventPayload => {
                    if (!currentTurnId) return;
                    let codexGeneratedImageAttachment = extractCodexGeneratedImageAttachment(eventPayload);
                    if (!codexGeneratedImageAttachment) {
                        !imageWarningLogged && hasImageGenerationRecord(eventPayload) && (imageWarningLogged = !0, logWarnMessage("[codex] image-generation record present but no attachment extracted", {
                            threadId,
                            turnId: currentTurnId,
                            hint: "codex image-event schema may have changed (saved_path/result/type/wrapper-key)"
                        }));
                        return
                    }
                    let attachmentKey = "path" in codexGeneratedImageAttachment ? `path:${codexGeneratedImageAttachment.path}` : `call:${codexGeneratedImageAttachment.callId}`;
                    map.set(attachmentKey, codexGeneratedImageAttachment)
                },
                settled = !1,
                promise = new Promise((resolveTurn, rejectTurn) => {
                    let settleOnce = settleAction => {
                            settled || (settled = !0, detachListener(), settleAction())
                        },
                        detachListener = addListener({
                            notification: notification => {
                                if (settled) return;
                                let params = notification.params ?? {},
                                    threadId2 = params.threadId,
                                    turnId = params.turnId;
                                if (codexNotificationFilterDecision({
                                        method: notification.method,
                                        msgThreadId: threadId2,
                                        msgTurnId: turnId,
                                        ownThreadId: threadId,
                                        ownTurnId: currentTurnId
                                    }) !== "process") return;
                                let item = params.item;
                                switch (collectGeneratedImage(params), notification.method) {
                                    case "item/agentMessage/delta": {
                                        let {
                                            delta = ""
                                        } = params;
                                        delta && (firstTokenSeen || (firstTokenMs = Date.now() - now, firstTokenSeen = !0), runOptions.onStream?.(delta));
                                        break
                                    }
                                    case "item/started": {
                                        if (!item) break;
                                        let startedEvent = mapItemStartedToExecEvent(item);
                                        startedEvent && runOptions.onExecutionEvent?.(startedEvent);
                                        break
                                    }
                                    case "item/completed": {
                                        if (!item) break;
                                        item.type === "agentMessage" && item.phase !== "commentary" && typeof item.text == "string" && textChunks.push(item.text), collectGeneratedImage(item);
                                        let completedEvent = mapItemCompletedToExecEvent(item);
                                        completedEvent && runOptions.onExecutionEvent?.(completedEvent);
                                        break
                                    }
                                    case "item/reasoning/summaryTextDelta":
                                    case "item/reasoning/textDelta": {
                                        let reasoningDelta = params.delta ?? "";
                                        reasoningDelta && runOptions.onExecutionEvent?.({
                                            type: "thought_chunk",
                                            text: reasoningDelta
                                        });
                                        break
                                    }
                                    case "thread/tokenUsage/updated": {
                                        let tokenUsage = params.tokenUsage;
                                        usageState = computeCodexTurnUsage(usageState, tokenUsage?.total, tokenUsage?.last);
                                        break
                                    }
                                    case "turn/completed": {
                                        threadId2 === threadId && settleOnce(() => resolveTurn());
                                        break
                                    }
                                    case "error": {
                                        let errorMessage = params.error?.message ?? "";
                                        if (/^(Reconnecting|Connecting)\b/.test(errorMessage)) {
                                            logInfoMessage("[codex] transient reconnect notice", {
                                                message: errorMessage,
                                                threadId,
                                                turnId: currentTurnId
                                            });
                                            break
                                        }
                                        settleOnce(() => rejectTurn(new Error(errorMessage || "codex app-server error notification")));
                                        break
                                    }
                                }
                            },
                            ended: endError => settleOnce(() => rejectTurn(endError))
                        });
                    if (runOptions.abortController) {
                        let onAbort = () => {
                            normalizeTurnAbortReason(runOptions.abortController?.signal.reason) && (pendingInterrupt = !0), sendRequest("turn/interrupt", {
                                threadId,
                                turnId: currentTurnId ?? ""
                            }).catch(() => {});
                            let error = new Error("turn aborted");
                            error.name = "AbortError", settleOnce(() => rejectTurn(error))
                        };
                        runOptions.abortController.signal.addEventListener("abort", onAbort, {
                            once: !0
                        })
                    }
                });
            promise.catch(() => {});
            try {
                runOptions.onTurnAcknowledged?.()
            } catch {}
            let codexTurnInput = buildCodexTurnInput(promptText, runOptions.attachments),
                interruptMarkerText = takeInterruptMarker();
            interruptMarkerText && codexTurnInput.unshift({
                type: "text",
                text: interruptMarkerText,
                text_elements: []
            });
            let turnStartResponse;
            try {
                turnStartResponse = await sendRequest("turn/start", {
                    threadId,
                    input: codexTurnInput,
                    model: requestedModel,
                    effort,
                    outputSchema: null
                }, runOptions.abortController?.signal)
            } catch (err) {
                if (typeof err.code == "number") try {
                    runOptions.onTurnRejected?.()
                } catch {}
                throw err
            }
            currentTurnId = turnStartResponse.turn?.id, currentTurnId && (activeTurn = {
                threadId,
                turnId: currentTurnId,
                abortSignal: runOptions.abortController?.signal
            });
            let skipObserved = !1;
            try {
                await promise
            } finally {
                activeTurn && activeTurn.turnId === currentTurnId && (skipObserved = activeTurn.skipObserved === !0, activeTurn = null)
            }
            let outputText = textChunks.join(""),
                turnUsage = usageState.usage ? {
                    ...usageState.usage,
                    model
                } : void 0;
            return {
                sessionId: threadId,
                text: outputText || void 0,
                attachments: map.size > 0 ? Array.from(map.values()) : void 0,
                usage: turnUsage,
                firstTokenLatencyMs: firstTokenMs,
                skipped: skipObserved
            }
        },
        async compact(compactOptions) {
            let triggeredAt = new Date().toISOString(),
                abortController = new AbortController,
                forwardAbort;
            compactOptions.abortController && (forwardAbort = () => abortController.abort(), compactOptions.abortController.signal.addEventListener("abort", forwardAbort, {
                once: !0
            }));
            try {
                await attachToThread(compactOptions.sessionId, compactOptions.cwd ?? process.cwd(), abortController.signal)
            } catch (err) {
                return forwardAbort && compactOptions.abortController?.signal.removeEventListener("abort", forwardAbort), compactOptions.abortController?.signal.aborted === !0 || err instanceof Error && err.name === "AbortError" ? {
                    kind: "failed",
                    runtime: "codex",
                    error: "aborted",
                    triggered_at: triggeredAt
                } : {
                    kind: "failed",
                    runtime: "codex",
                    error: `failed to attach to thread: ${err instanceof Error?err.message.split(`
`)[0]:String(err)}`,
                    triggered_at: triggeredAt
                }
            }
            let compactResult, setResultOnce = candidateResult => {
                    compactResult || (compactResult = candidateResult)
                },
                promise = new Promise(resolveCompact => {
                    let detachCompactListener = addListener({
                        notification: compactNotification => {
                            let params = compactNotification.params ?? {};
                            if (compactNotification.method === "thread/compacted") {
                                setResultOnce({
                                    kind: "succeeded",
                                    runtime: "codex",
                                    triggered_at: triggeredAt
                                }), detachCompactListener(), resolveCompact();
                                return
                            }
                            if (compactNotification.method === "item/completed" && params.item?.type === "contextCompaction") {
                                setResultOnce({
                                    kind: "succeeded",
                                    runtime: "codex",
                                    triggered_at: triggeredAt
                                }), detachCompactListener(), resolveCompact();
                                return
                            }
                            if (compactNotification.method === "error") {
                                let errorMessage = (params.error?.message ?? "") || "unknown error";
                                if (/^(Reconnecting|Connecting)\b/.test(errorMessage)) return;
                                setResultOnce({
                                    kind: "failed",
                                    runtime: "codex",
                                    error: errorMessage,
                                    triggered_at: triggeredAt
                                }), detachCompactListener(), resolveCompact()
                            }
                        },
                        ended: endedError => {
                            setResultOnce({
                                kind: "failed",
                                runtime: "codex",
                                error: endedError.message,
                                triggered_at: triggeredAt
                            }), detachCompactListener(), resolveCompact()
                        }
                    });
                    abortController.signal.addEventListener("abort", () => {
                        detachCompactListener(), compactResult || setResultOnce({
                            kind: "failed",
                            runtime: "codex",
                            error: "aborted",
                            triggered_at: triggeredAt
                        }), resolveCompact()
                    }, {
                        once: !0
                    })
                });
            try {
                await sendRequest("thread/compact/start", {
                    threadId: compactOptions.sessionId
                }, abortController.signal)
            } catch (err) {
                return forwardAbort && compactOptions.abortController?.signal.removeEventListener("abort", forwardAbort), compactOptions.abortController?.signal.aborted === !0 || err instanceof Error && err.name === "AbortError" ? {
                    kind: "failed",
                    runtime: "codex",
                    error: "aborted",
                    triggered_at: triggeredAt
                } : {
                    kind: "failed",
                    runtime: "codex",
                    error: err instanceof Error ? err.message.split(`
`)[0] : String(err),
                    triggered_at: triggeredAt
                }
            }
            return await promise, forwardAbort && compactOptions.abortController?.signal.removeEventListener("abort", forwardAbort), compactResult ?? {
                kind: "noop",
                runtime: "codex",
                reason: "no compaction notification received before stream end",
                triggered_at: triggeredAt
            }
        },
        activeTurnId() {
            return activeTurn?.turnId
        },
        activeTurnSkipObserved() {
            return activeTurn?.skipObserved === !0
        },
        async steerActiveTurn(steerText, expectedTurnId, steerAttachments) {
            let turn = activeTurn;
            if (!server || !turn || turn.turnId !== expectedTurnId) return !1;
            try {
                return await sendRequest("turn/steer", {
                    threadId: turn.threadId,
                    expectedTurnId,
                    input: buildCodexTurnInput(steerText, steerAttachments)
                }, turn.abortSignal), !0
            } catch (err) {
                return logInfoMessage("[codex] turn/steer failed — falling back to new turn", {
                    threadId: turn.threadId,
                    expectedTurnId,
                    error: err instanceof Error ? err.message : String(err)
                }), !1
            }
        },
        async shutdown() {
            let stoppingServer = server;
            stoppingServer && (retireServer(stoppingServer, new Error("codex app-server shut down")), await stoppingServer.child.stop())
        }
    }
}
