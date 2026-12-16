// duoduo reconstruction — subsystem: 03-session-actor
// symbol: drainSessionMailbox  (minified: TTe, daemon.pretty.js:72905)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.3.1, v0.3.4, v0.3.5, v0.3.7, v0.4.0, v0.4.2, v0.4.3, v0.4.5, v0.5.0, v0.5.1, v0.5.2, v0.5.3, v0.5.4, v0.5.5, v0.5.6, v0.5.7, v0.5.8, v0.5.10, v0.6.0, v0.6.2, v0.7.0, v0.7.1, v0.8.0, v0.8.1, v0.8.2, v0.8.3, v0.8.4, v0.8.7, v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 202 renamed — 51 from the code at the binding (rule), 151 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.4 (medium): surfaces a per-session "runtime unavailable" error instead of failing silently.
// changelog v0.5.5 (medium): Parallel worker-completion notifications are coalesced into one turn.
// changelog v0.8.7 (medium): **Every channel session gets a role.** The session aliased `main` reads a short main-role text, every other channel session a member-role text.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function drainSessionMailbox(paths, sessionKey, options) {
    let now = Date.now(),
        sdkDurationMs = 0,
        toolCalls = 0,
        toolErrors = 0,
        sdkSessionId, usageTotals, compactStats, perf = {},
        streamGeneration = options.getStreamGeneration?.();

    function accumulateUsage(usage) {
        if (usage) {
            if (!usageTotals) {
                usageTotals = {
                    ...usage
                };
                return
            }
            usageTotals.input_tokens = (usageTotals.input_tokens ?? 0) + (usage.input_tokens ?? 0), usageTotals.output_tokens = (usageTotals.output_tokens ?? 0) + (usage.output_tokens ?? 0), usageTotals.cache_creation_input_tokens = (usageTotals.cache_creation_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0), usageTotals.cache_read_input_tokens = (usageTotals.cache_read_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0), usageTotals.total_cost_usd = (usageTotals.total_cost_usd ?? 0) + (usage.total_cost_usd ?? 0), !usageTotals.protocol && usage.protocol && (usageTotals.protocol = usage.protocol), !usageTotals.model && usage.model && (usageTotals.model = usage.model), usage.context_used_tokens !== void 0 && (usageTotals.context_used_tokens = usage.context_used_tokens)
        }
    }
    async function recordDrainSummary(summary) {
        try {
            let currentStreamGeneration = options.getStreamGeneration?.(),
                inProcessBreak = detectInProcessBreak(usageTotals, streamGeneration !== void 0 && currentStreamGeneration !== void 0 && currentStreamGeneration !== streamGeneration);
            await appendDrainRecord(paths, {
                id: ETe.randomUUID(),
                session_key: sessionKey,
                sdk_session_id: sdkSessionId,
                drain_started_at: new Date(now).toISOString(),
                drain_duration_ms: Date.now() - now,
                sdk_duration_ms: sdkDurationMs,
                events_processed: summary.processedCount,
                events_skipped: summary.skippedCount,
                tool_calls: toolCalls,
                tool_errors: toolErrors,
                output_chars: summary.replyText?.length ?? 0,
                cancelled: summary.cancelled,
                usage: usageTotals,
                perf: Object.keys(perf).length > 0 ? perf : void 0,
                compact: compactStats,
                suspected_in_process_break: inProcessBreak ? !0 : void 0
            })
        } catch {}
    }
    let turnMetaBaseline = {
        input_tokens: 0,
        cache_read: 0,
        cache_create: 0,
        output_tokens: 0,
        total_cost_usd: 0
    };

    function computeTurnMeta() {
        if (!usageTotals) return;
        let inputTokens = usageTotals.input_tokens ?? 0,
            cacheReadTokens = usageTotals.cache_read_input_tokens ?? 0,
            cacheCreateTokens = usageTotals.cache_creation_input_tokens ?? 0,
            outputTokens = usageTotals.output_tokens ?? 0,
            totalCostUsd = usageTotals.total_cost_usd ?? 0,
            inputTokenTotals = normalizeInputTokenTotals({
                protocol: usageTotals.protocol,
                input_tokens: inputTokens - turnMetaBaseline.input_tokens,
                cache_read_input_tokens: cacheReadTokens - turnMetaBaseline.cache_read,
                cache_creation_input_tokens: cacheCreateTokens - turnMetaBaseline.cache_create
            }),
            turnMeta = {
                elapsed_ms: Date.now() - now,
                total_input_tokens: usageTotals.input_tokens === void 0 ? void 0 : inputTokenTotals.totalInput,
                cache_hit_rate: computeCacheHitRate(inputTokenTotals),
                output_tokens: usageTotals.output_tokens === void 0 ? void 0 : outputTokens - turnMetaBaseline.output_tokens,
                total_cost_usd: usageTotals.total_cost_usd === void 0 ? void 0 : totalCostUsd - turnMetaBaseline.total_cost_usd,
                model: usageTotals.model,
                context_used_tokens: usageTotals.context_used_tokens,
                protocol: usageTotals.protocol
            };
        return turnMetaBaseline = {
            input_tokens: inputTokens,
            cache_read: cacheReadTokens,
            cache_create: cacheCreateTokens,
            output_tokens: outputTokens,
            total_cost_usd: totalCostUsd
        }, turnMeta
    }
    try {
        await runTimedDrainPhase(perf, "mailbox_merge_ms", async () => mergeInboxIntoMailbox(paths, sessionKey))
    } catch (err) {
        if (isMailboxMergeReadError(err)) return {
            processed: 0,
            skipped: 0,
            cancelled: !1,
            mergeTransientFailure: !0
        };
        throw err
    }
    let pendingItems = await runTimedDrainPhase(perf, "mailbox_parse_ms", async () => listMailboxPendingItems(paths, sessionKey));
    if (pendingItems.length === 0) return {
        processed: 0,
        skipped: 0,
        cancelled: !1
    };
    if (pendingItems.some(item => !item.eventId) && (await removeOrphanMailboxItemFiles(paths, sessionKey)).removed > 0) {
        let mailboxPendingItems = await listMailboxPendingItems(paths, sessionKey);
        if (mailboxPendingItems.length === 0) return {
            processed: 0,
            skipped: 0,
            cancelled: !1
        };
        pendingItems = mailboxPendingItems
    }
    let batchSize = options.batchSize ?? YG,
        mergeWindowMs = options.mergeWindowMs ?? XG,
        sdk = options.sdk ?? createAgentSdkAdapter(),
        batch = await batchDrainItems(paths, pendingItems, {
            fallbackBatchSize: batchSize,
            mergeWindowMs,
            perf
        });
    if (batch.items.length === 0) return {
        processed: 0,
        skipped: 0,
        cancelled: !1
    };
    let items = batch.items,
        jobCompletionReceipts = await collectJobCompletionReceipts(paths, sessionKey, pendingItems, batch.events, perf),
        jobReceiptsConsumed = !1,
        receiptsTurnAcknowledged = !1,
        receiptEventIdsCollected = !1,
        processedEventIds = [],
        skippedCount = 0,
        turnSkipped = !1,
        sdkTurns = [],
        compacted = !1,
        lastReplyText, lastOutboxId, lastOutboxRecord, outboxRecords = [],
        eagerMarkDone = async (eventIds, markStage) => {
            eventIds.length !== 0 && await deleteMailboxPendingItemsByEventIds(paths, sessionKey, eventIds).catch(markErr => {
                logWarnMessage("[runner] eager markDone failed (will retry at drain end)", {
                    sessionKey,
                    stage: markStage,
                    eventIds,
                    error: markErr instanceof Error ? markErr.message : String(markErr)
                })
            })
        }, collectReceiptEventIds = () => {
            if (!receiptsTurnAcknowledged || receiptEventIdsCollected) return [];
            receiptEventIdsCollected = !0;
            let receiptEventIds = jobCompletionReceipts?.eventIds ?? [];
            return processedEventIds.push(...receiptEventIds), receiptEventIds
        }, recordPrimaryOutbox = (primaryRecord, replyTextOverride) => {
            primaryRecord && (lastReplyText = replyTextOverride ?? primaryRecord.payload.text, lastOutboxId = primaryRecord.id, lastOutboxRecord = primaryRecord)
        }, sessionState = await runTimedDrainPhase(perf, "session_state_ms", async () => readSessionRuntimeState(paths, sessionKey)), sessionInfoFromState = buildSessionInfoFromState(paths, sessionKey, sessionState ?? void 0), statelessJob = options.jobContext?.stateless === !0, pendingGatewayNotice = sessionState?.pending_gateway_notice, pendingInterruptedContext = sessionState?.pending_interrupted_context, pendingSkipRewind = sessionState?.pending_skip_rewind, gatewayNoticeCleared = !1, interruptedContextCleared = !1, skipRewindCleared = !1, costBaseline = sessionState?.claude_cost_baseline, timeGapConsumed = !1, pendingCompactNotice = resolvePendingCompactNotice(sessionState), compactNoticeInjected = !1, restartHintDecision = decideRestartHintInjection({
            currentDaemonStartedAt: BG,
            sessionKey,
            lastEventAt: sessionState?.last_event_at,
            lastSeenDaemonStartedAt: sessionState?.last_seen_daemon_started_at
        });
    restartHintDecision.writeLastSeenAtEntry && await patchSessionRuntimeState(paths, sessionKey, {
        last_seen_daemon_started_at: restartHintDecision.writeLastSeenAtEntry
    }).catch(() => {});
    let daemonRestartHint = restartHintDecision.inject ? {
            startedAt: BG
        } : void 0,
        writeLastSeenOnInjectSuccess = restartHintDecision.writeLastSeenOnInjectSuccess,
        daemonRestartHintInjected = !1,
        currentBoardHash = classifySessionKeyOrUnknown(sessionKey) === "channel" ? options.boardHash : void 0,
        boardUpdatedDecision = decideBoardUpdatedInjection({
            currentBoardHash,
            lastSeenBoardHash: sessionState?.last_seen_board_hash
        });
    boardUpdatedDecision.writeLastSeenAtEntry && await patchSessionRuntimeState(paths, sessionKey, {
        last_seen_board_hash: boardUpdatedDecision.writeLastSeenAtEntry
    }).catch(() => {});
    let boardUpdated = boardUpdatedDecision.inject && options.memoryBoard ? {
            boardPath: options.memoryBoard.path
        } : void 0,
        writeLastSeenOnInjectSuccess2 = boardUpdatedDecision.writeLastSeenOnInjectSuccess,
        boardUpdatedInjected = !1,
        lastEventAtWatermark = sessionState?.last_event_at,
        cancelled = !1,
        resolvedItems = [],
        actualSdkSessionId, pendingCompactBoundary;
    for (let mailboxItem of items) {
        if (!mailboxItem.eventId) {
            skippedCount += 1;
            continue
        }
        let eventId = mailboxItem.eventId;
        if (options.excludeEventIds?.has(eventId)) {
            skippedCount += 1;
            continue
        }
        let existingOutboxRecord = await runTimedDrainPhase(perf, "outbox_lookup_ms", async () => findOutboxRecordByEventId(paths, eventId));
        if (existingOutboxRecord) {
            processedEventIds.push(eventId), lastReplyText = existingOutboxRecord.payload.text, lastOutboxId = existingOutboxRecord.id;
            continue
        }
        let readOptions = mailboxItem.createdAt ? {
                notAfter: mailboxItem.createdAt
            } : void 0,
            event = batch.events.get(eventId) ?? await runTimedDrainPhase(perf, "event_read_ms", async () => readEventById(paths, eventId, readOptions));
        if (!event) {
            logWarnMessage(`[runner] mailbox event unresolved: session_key=${sessionKey} event_id=${eventId} not_after=${readOptions?.notAfter??"none"} item_file=${mailboxItem.file??"none"}`), skippedCount += 1;
            continue
        }
        resolvedItems.push({
            item: mailboxItem,
            event,
            prompt: renderMailboxEventPrompt(event, sessionKey)
        })
    }
    if (options.onBatchContext && resolvedItems.length > 0) {
        let maxNotifyDepth = 0;
        for (let resolvedItem of resolvedItems)
            if (resolvedItem.event.type === "route.deliver") {
                let deliverPayload = isNonNullObject(resolvedItem.event.payload) ? resolvedItem.event.payload : void 0,
                    innerPayload = isNonNullObject(deliverPayload?.payload) ? deliverPayload.payload : void 0,
                    notifyDepth = typeof innerPayload?.notify_depth == "number" ? innerPayload.notify_depth : 0;
                notifyDepth > maxNotifyDepth && (maxNotifyDepth = notifyDepth)
            } let contextEventIds = resolvedItems.map(resolvedItem => resolvedItem.item.eventId).filter(id => !!id);
        options.onBatchContext({
            maxNotifyDepth,
            eventIds: contextEventIds
        })
    }
    let refuseBatch = async refusal => {
        let {
            guidance,
            stage,
            payloadExtra
        } = refusal;
        if (classifySessionKeyOrUnknown(sessionKey) === "channel") {
            for (let refusedItem of resolvedItems) {
                if (refusedItem.event.source?.name === "idle-compact") {
                    await handleDrainError(paths, sessionKey, {
                        anchor: refusedItem,
                        error: new Error(guidance),
                        stage,
                        userText: guidance,
                        payloadExtra,
                        bus: options.bus
                    }), refusedItem.item.eventId && processedEventIds.push(refusedItem.item.eventId);
                    continue
                }
                let emitResult = await emitDrainOutputRecords(paths, sessionKey, {
                    item: refusedItem.item,
                    event: refusedItem.event,
                    outputText: guidance,
                    sdkSessionId: sessionInfoFromState.sessionId
                });
                outboxRecords.push(...emitResult.records), recordPrimaryOutbox(emitResult.primaryRecord), refusedItem.item.eventId && processedEventIds.push(refusedItem.item.eventId)
            }
            return await deleteMailboxPendingItemsByEventIds(paths, sessionKey, processedEventIds), {
                processed: processedEventIds.length,
                skipped: skippedCount,
                cancelled: !1,
                lastReplyText,
                lastOutboxId,
                lastOutboxRecord,
                outboxRecords,
                refusedStage: stage
            }
        }
        throw await handleDrainError(paths, sessionKey, {
            anchor: resolvedItems[0],
            error: new Error(guidance),
            stage,
            userText: guidance,
            payloadExtra,
            precedingRecords: outboxRecords,
            bus: options.bus
        }), new Error(guidance)
    }, baseQueryOptions = {
        runtime: options.runtime,
        usesStreamingAdapter: options.usesStreamingAdapter,
        abortController: options.abortController,
        onTurnRejected: () => {
            receiptsTurnAcknowledged = !1, options.onSdkTurnRejected?.()
        },
        callerSession: sessionKey,
        cwd: sessionInfoFromState.cwd,
        settingSources: sessionInfoFromState.settingSources,
        mcpServers: options.mcpServers,
        mcpServersFactory: options.mcpServersFactory,
        holdInputOpenForBackgroundAgents: options.holdInputOpenForBackgroundAgents,
        boardHash: options.boardHash
    }, workspaceProblem = describeWorkspaceProblem(sessionInfoFromState.cwd);
    if (resolvedItems.length > 0 && workspaceProblem) return refuseBatch({
        guidance: renderWorkspaceUnavailableNotice(sessionKey, sessionInfoFromState.cwd, workspaceProblem),
        stage: "workspace_unavailable",
        payloadExtra: {
            outcome: "workspace_unavailable",
            cwd: sessionInfoFromState.cwd,
            reason: workspaceProblem
        }
    });
    if (resolvedItems.length > 0 && options.runtimeRefusal) return refuseBatch({
        guidance: `${options.runtimeRefusal} Request was not executed.`,
        stage: "runtime_refused",
        payloadExtra: {
            outcome: "runtime_refused"
        }
    });
    let runtime = options.runtime,
        runtimeUnavailableReason = options.runtimeUnavailableReason ?? (options.runtime === "claude" ? claudeUnavailableReason() : void 0);
    if (resolvedItems.length > 0 && runtimeUnavailableReason) return refuseBatch({
        guidance: renderRuntimeUnavailableGuidance(runtimeUnavailableReason, runtime),
        stage: "runtime_unavailable",
        payloadExtra: {
            outcome: "runtime_unavailable",
            runtime,
            runtime_source: "explicit"
        }
    });
    if (resolvedItems.length > 0 && runtime === "agy")
        for (let resolvedItem of resolvedItems) {
            let promptMode = applyJobSdkConfigOverride(await resolveEffectiveChannelConfigForEvent(paths, resolvedItem.event), options.jobContext?.sdkConfig)?.prompt_mode ?? options.jobContext?.sdkConfig?.prompt_mode;
            if (isAgyPromptOverrideRefused(runtime, promptMode)) return refuseBatch({
                guidance: `${Ua} Request was not executed.`,
                stage: "runtime_refused",
                payloadExtra: {
                    outcome: "runtime_refused",
                    runtime
                }
            })
        }
    let sdkSessionId2 = sessionState?.sdk_session_id,
        sdkSessionRuntime = sessionState?.sdk_session_runtime;
    if (resolvedItems.length > 0 && !statelessJob && sdkSessionId2 && sdkSessionRuntime && sdkSessionRuntime !== runtime) return refuseBatch({
        guidance: renderRuntimeMismatchGuidance({
            boundRuntime: sdkSessionRuntime,
            sdkSessionId: sdkSessionId2,
            requestedRuntime: runtime,
            isChannel: classifySessionKeyOrUnknown(sessionKey) === "channel"
        }),
        stage: "runtime_mismatch",
        payloadExtra: {
            outcome: "runtime_mismatch",
            runtime,
            bound_runtime: sdkSessionRuntime,
            sdk_session_id: sdkSessionId2
        }
    });
    sessionInfoFromState.forkFrom && (options.runtime !== "codex" || statelessJob) && (sessionInfoFromState.forkFrom = void 0, await clearSessionRuntimeStateField(paths, sessionKey, "pending_fork_to").catch(() => {})), await clearModelOverrideOnRuntimeFlip(paths, sessionKey, {
        snapshotModel: sessionState?.model,
        snapshotModelRuntime: sessionState?.model_runtime,
        activeRuntime: options.runtime,
        sessionInfo: sessionInfoFromState
    }), sessionState?.pending_model_fork && await resolvePendingModelFork(paths, sessionKey, {
        snapshotModel: sessionState.model,
        runtime: options.runtime,
        statelessJob,
        sessionInfo: sessionInfoFromState
    });
    let wrapExecutionEventHandler = handler => async executionEvent => {
        if (executionEvent.type === "system" && executionEvent.subtype === "init" && executionEvent.data && typeof executionEvent.data.session_id == "string" && (actualSdkSessionId = executionEvent.data.session_id, sessionInfoFromState.sessionId && actualSdkSessionId !== sessionInfoFromState.sessionId && logWarnMessage("[runner] SDK session ID mismatch — context lost", {
                sessionKey,
                requestedSessionId: sessionInfoFromState.sessionId,
                actualSessionId: actualSdkSessionId
            })), executionEvent.type === "system" && executionEvent.subtype === "compact_boundary" && executionEvent.data && typeof executionEvent.data == "object") {
            let data = executionEvent.data,
                trigger = data.trigger;
            (trigger === "manual" || trigger === "auto") && (pendingCompactBoundary = {
                trigger,
                pre_tokens: typeof data.pre_tokens == "number" ? data.pre_tokens : void 0,
                post_tokens: typeof data.post_tokens == "number" ? data.post_tokens : void 0
            })
        }
        return executionEvent.type === "tool_use" ? toolCalls += 1 : executionEvent.type === "tool_result" && executionEvent.isError && (toolErrors += 1), handler(executionEvent)
    }, persistSdkSessionId = async () => {
        let sdkSessionIdToSave = actualSdkSessionId ?? sessionInfoFromState.sessionId;
        !sdkSessionIdToSave || statelessJob || await patchSessionRuntimeState(paths, sessionKey, {
            sdk_session_id: sdkSessionIdToSave
        })
    }, saveInterruptedCtx = async (promptText, includePrevious, skipIfRewindPending = !0) => {
        await persistSdkSessionId();
        let sessionRuntimeState = await readSessionRuntimeState(paths, sessionKey);
        skipIfRewindPending && sessionRuntimeState?.pending_skip_rewind || await setPendingInterruptedContext(paths, sessionKey, mergeInterruptedContextTexts(promptText, includePrevious ? pendingInterruptedContext : void 0))
    }, clearInjectedPending = async injection => {
        injection.gatewayNoticeInjected && !gatewayNoticeCleared && (await clearPendingGatewayNotice(paths, sessionKey), gatewayNoticeCleared = !0), injection.interruptedContextInjected && !interruptedContextCleared && (await clearPendingInterruptedContext(paths, sessionKey), interruptedContextCleared = !0), injection.skipRewindInjected && !skipRewindCleared && (await clearPendingSkipRewind(paths, sessionKey), skipRewindCleared = !0)
    }, resumeSessionId = statelessJob ? void 0 : sessionInfoFromState.sessionId, pendingForkFrom = options.runtime !== "codex" || statelessJob ? void 0 : sessionInfoFromState.forkFrom, turnBatches = isMergeableDrainBatch(resolvedItems, sessionKey) ? [resolvedItems] : resolvedItems.map(batchItem => [batchItem]);
    for (let turnBatch of turnBatches) {
        let anchorItem = turnBatch[turnBatch.length - 1],
            batchEventIds = turnBatch.map(batchEntry => batchEntry.item.eventId).filter(eventId => !!eventId),
            coalescedDrainPrompt = renderCoalescedDrainPrompt(turnBatch),
            inBandCompact = !1,
            compactCompletion;
        if (anchorItem.event.routing_hint?.intent === "history-control") {
            let historyPayload = isNonNullObject(anchorItem.event.payload) ? anchorItem.event.payload : void 0,
                trimmed = (historyPayload?.text ?? historyPayload?.command ?? "").trim(),
                cmdToken = /^(\S+)/.exec(trimmed)?.[1]?.toLowerCase() ?? "";
            if (cmdToken === "/compact" && anchorItem.event.source?.name === "idle-compact" && isStaleIdleCompactEvent(anchorItem.event.ts, {
                    actorSpawnedAt: options.actorSpawnedAt,
                    actorLastTurnCompletedAt: options.actorLastTurnCompletedAt
                })) {
                logInfoMessage("[runner] dropping stale idle-compact item (no SDK call)", {
                    sessionKey,
                    eventId: anchorItem.event.id,
                    itemTs: anchorItem.event.ts,
                    actorSpawnedAt: options.actorSpawnedAt,
                    actorLastTurnCompletedAt: options.actorLastTurnCompletedAt
                }), anchorItem.item.eventId && (processedEventIds.push(anchorItem.item.eventId), await eagerMarkDone([anchorItem.item.eventId], "stale-idle-compact")), anchorItem.event.ts && (lastEventAtWatermark = anchorItem.event.ts);
                continue
            }
            if (cmdToken === "/compact" && !sdk.compact)
                if (classifySessionKeyOrUnknown(sessionKey) === "channel") inBandCompact = !0;
                else {
                    let unavailableNotice = "ℹ️ /compact is only available in interactive sessions.",
                        emitResult = await emitDrainOutputRecords(paths, sessionKey, {
                            item: anchorItem.item,
                            event: anchorItem.event,
                            outputText: unavailableNotice,
                            sdkSessionId: resumeSessionId
                        });
                    outboxRecords.push(...emitResult.records), recordPrimaryOutbox(emitResult.primaryRecord, unavailableNotice), anchorItem.item.eventId && (processedEventIds.push(anchorItem.item.eventId), await deleteMailboxPendingItemsByEventIds(paths, sessionKey, [anchorItem.item.eventId]).catch(finalizeErr => {
                        logWarnMessage("[runner] history-control mailbox finalize failed (will be retried at drain end)", {
                            sessionKey,
                            eventId: anchorItem.item.eventId,
                            error: finalizeErr instanceof Error ? finalizeErr.message : String(finalizeErr)
                        })
                    })), anchorItem.event.ts && (lastEventAtWatermark = anchorItem.event.ts);
                    continue
                } if (!inBandCompact) {
                let commandOutput = await runHistoryControlCommand({
                    paths,
                    sessionKey,
                    sdk,
                    sessionInfo: {
                        ...sessionInfoFromState,
                        sessionId: resumeSessionId
                    },
                    cmdToken
                });
                if (!(cmdToken === "/compact" && anchorItem.event.source?.name === "idle-compact")) {
                    let emitResult = await emitDrainOutputRecords(paths, sessionKey, {
                        item: anchorItem.item,
                        event: anchorItem.event,
                        outputText: commandOutput,
                        sdkSessionId: resumeSessionId
                    });
                    outboxRecords.push(...emitResult.records), recordPrimaryOutbox(emitResult.primaryRecord, commandOutput)
                }
                anchorItem.item.eventId && (processedEventIds.push(anchorItem.item.eventId), await eagerMarkDone([anchorItem.item.eventId], "history-control")), anchorItem.event.ts && (lastEventAtWatermark = anchorItem.event.ts);
                continue
            }
        }
        let executionEventHandler = wrapExecutionEventHandler(createDrainExecutionEventRecorder(paths, sessionKey, anchorItem.event.session_key ?? sessionKey, options.onExecutionEvent, anchorItem.event.id)),
            eventPayload = isNonNullObject(anchorItem.event.payload) ? anchorItem.event.payload : void 0,
            payloadMediaRefs = extractPayloadMediaRefs(anchorItem.event.payload),
            effectiveConfig = applyJobSdkConfigOverride(await runTimedDrainPhase(perf, "effective_config_ms", async () => resolveEffectiveChannelConfigForEvent(paths, anchorItem.event)), options.jobContext?.sdkConfig),
            kindlessConfig = await Pkt(paths, effectiveConfig, options.jobContext?.sdkConfig),
            turnModelWithLayer = resolveTurnModelWithLayer({
                jobModel: options.jobContext?.model,
                sessionModel: sessionInfoFromState.model,
                config: effectiveConfig,
                kindlessConfig,
                runtime: options.runtime
            }),
            turnEffortWithLayer = resolveTurnEffortWithLayer({
                jobEffort: options.jobContext?.effort,
                sessionEffort: sessionInfoFromState.effort,
                config: effectiveConfig,
                kindlessConfig,
                runtime: options.runtime
            }),
            drainContextProfileOrRefuse = await resolveDrainContextProfileOrRefuse(paths, sessionKey, {
                runtime: options.runtime,
                model: turnModelWithLayer.model,
                modelOrigin: turnModelWithLayer.configLayer,
                cwd: sessionInfoFromState.cwd,
                effective: effectiveConfig,
                kindlessConfig,
                jobOverlay: options.jobContext?.sdkConfig
            }, {
                anchor: anchorItem,
                precedingRecords: outboxRecords,
                bus: options.bus
            }),
            forkFrom = pendingForkFrom,
            resumeId = forkFrom || statelessJob ? void 0 : resumeSessionId,
            isUserMessage = isChannelMessageEvent(anchorItem.event),
            isChannelSession = classifySessionKeyOrUnknown(sessionKey) === "channel",
            timeGapContext = computeTimeGapContext({
                consumed: timeGapConsumed,
                timeGapMinutes: effectiveConfig?.time_gap_minutes,
                isChannelSession,
                isUserMessage,
                lastEventAt: lastEventAtWatermark,
                currentEventAt: turnBatch[0].event.ts
            }),
            notifyOnly = isChannelSession && !isUserMessage,
            jobTick, turnPrompt = coalescedDrainPrompt;
        if (anchorItem.event.type === "job.spawn" && options.jobContext) {
            let tick = isNonNullObject(eventPayload?.tick) ? eventPayload.tick : void 0;
            if (tick) {
                let runNumber = tick.run_number,
                    triggeredAt = tick.triggered_at,
                    previousRunAt = tick.previous_run_at;
                typeof runNumber == "number" && typeof triggeredAt == "string" && (jobTick = {
                    run_number: runNumber,
                    triggered_at: triggeredAt,
                    previous_run_at: typeof previousRunAt == "string" ? previousRunAt : null,
                    cron: options.jobContext.cron
                })
            }
            jobTick && (turnPrompt = Wkt)
        }
        let daemonRestartHintForTurn = !daemonRestartHintInjected && daemonRestartHint ? daemonRestartHint : void 0,
            compactNoticeForTurn = (effectiveConfig?.auto_compact_idle_minutes ?? 0) > 0 && !compactNoticeInjected && pendingCompactNotice ? pendingCompactNotice : void 0,
            boardUpdatedForTurn = !boardUpdatedInjected && boardUpdated ? boardUpdated : void 0,
            jobReceiptsText = jobReceiptsConsumed ? void 0 : jobCompletionReceipts?.text,
            transientUserBlocks = buildTransientUserBlocks(turnPrompt, {
                gatewayNotice: gatewayNoticeCleared ? void 0 : pendingGatewayNotice,
                interruptedContext: interruptedContextCleared ? void 0 : pendingInterruptedContext,
                skipRewind: skipRewindCleared ? void 0 : pendingSkipRewind,
                isUserMessage,
                timeGap: timeGapContext,
                jobTick,
                jobReceipts: jobReceiptsText,
                daemonRestartHint: daemonRestartHintForTurn,
                compactNotice: compactNoticeForTurn,
                boardUpdated: boardUpdatedForTurn
            }, sessionInfoFromState),
            jobReceiptsInjected = transientUserBlocks.jobReceiptsInjected;
        jobReceiptsInjected && (jobReceiptsConsumed = !0), timeGapConsumed = timeGapConsumed || transientUserBlocks.timeGapInjected, transientUserBlocks.compactNoticeInjected && (compactNoticeInjected = !0), !daemonRestartHintInjected && transientUserBlocks.daemonRestartHintInjected && (daemonRestartHintInjected = !0, writeLastSeenOnInjectSuccess && await patchSessionRuntimeState(paths, sessionKey, {
            last_seen_daemon_started_at: writeLastSeenOnInjectSuccess
        }).catch(() => {})), !boardUpdatedInjected && transientUserBlocks.boardUpdatedInjected && (boardUpdatedInjected = !0, writeLastSeenOnInjectSuccess2 && await patchSessionRuntimeState(paths, sessionKey, {
            last_seen_board_hash: writeLastSeenOnInjectSuccess2
        }).catch(() => {}));
        let systemPromptForChannelConfig = buildSystemPromptForChannelConfig(effectiveConfig, sessionKey, projectJobPromptContext(options.jobContext), options.memoryBoard, options.runtime, options.rolePrompt),
            turnSdkRunConfig = buildTurnSdkRunConfig(options, effectiveConfig),
            queryResult, now = Date.now(),
            onStreamForEvent = options.onStream ? (streamChunk, streamMeta) => options.onStream(streamChunk, streamMeta, anchorItem.event.id) : void 0,
            sdkTurn = {
                anchorEventId: anchorItem.event.id,
                consumed: !0,
                skipped: !1,
                hadOutput: !1
            };
        sdkTurns.push(sdkTurn);
        try {
            queryResult = await runDrainQueryAndCollectOutboundAttachments(paths, sessionKey, sdk, {
                ...baseQueryOptions,
                onTurnAcknowledged: () => {
                    jobReceiptsInjected && (receiptsTurnAcknowledged = !0), options.onSdkTurnStarted?.({
                        notifyOnly
                    })
                },
                prompt: transientUserBlocks.blocks,
                onStream: onStreamForEvent,
                anchorEventId: anchorItem.event.id,
                onExecutionEvent: executionEventHandler,
                sessionId: resumeId,
                forkFrom,
                model: drainContextProfileOrRefuse.effectiveModel ?? turnModelWithLayer.model,
                effort: turnEffortWithLayer.effort,
                effortOrigin: turnEffortWithLayer.configLayer,
                claudeContextRequirement: drainContextProfileOrRefuse.requirement,
                claudeModelAliases: drainContextProfileOrRefuse.aliases,
                claudeSettingsPath: drainContextProfileOrRefuse.settingsPath,
                costBaseline,
                permissionMode: turnSdkRunConfig.permissionMode,
                allowedTools: turnSdkRunConfig.allowedTools,
                disallowedTools: turnSdkRunConfig.disallowedTools,
                tools: turnSdkRunConfig.tools,
                additionalDirectories: options.additionalDirectories,
                autoloadAdditionalDirectoryClaudeMd: resolveAdditionalDirClaudeMdAutoload(options.runtime, options.memoryBoard),
                attachments: payloadMediaRefs,
                systemPrompt: systemPromptForChannelConfig
            })
        } catch (err) {
            let isPromptRejected = isAgentSdkPromptNotAcceptedAbortError(err),
                isNonCancelReject = isPromptRejected && err.reason !== "user-cancel" && err.reason !== "clear";
            if (isAgentSdkTurnInterruptedError(err) || isPromptRejected && err.reason === "clear") {
                await clearInjectedPending(transientUserBlocks), processedEventIds.push(...batchEventIds), collectReceiptEventIds(), cancelled = !0;
                break
            }
            if (isNonCancelReject && classifySessionKeyOrUnknown(sessionKey) === "job") {
                processedEventIds.push(...batchEventIds), cancelled = !0;
                break
            }
            if (isNonCancelReject) {
                sdkTurn.consumed = !1, cancelled = !0;
                break
            }
            if (isPromptRejected || isAbortLikeError(err)) {
                processedEventIds.push(...batchEventIds), collectReceiptEventIds(), await saveInterruptedCtx(coalescedDrainPrompt, transientUserBlocks.interruptedContextInjected, !isPromptRejected), cancelled = !0;
                break
            }
            throw await handleDrainError(paths, sessionKey, {
                anchor: anchorItem,
                error: err,
                stage: "sdk_turn",
                hintContext: {
                    runtime: options.runtime,
                    modelOverride: options.jobContext?.model ? void 0 : sessionInfoFromState.model
                },
                precedingRecords: outboxRecords,
                bus: options.bus
            }), err
        }
        let sdkResult = queryResult.sdkResult;
        if (sdkResult.skipped && (sdkTurn.skipped = !0, turnSkipped = !0), sdkDurationMs += Date.now() - now, sdkResult.sessionId && (sdkSessionId = sdkResult.sessionId), accumulateUsage(sdkResult.usage), typeof sdkResult.firstTokenLatencyMs == "number" && (addToNumericField(perf, "sdk_ttft_ms_total", sdkResult.firstTokenLatencyMs), perf.sdk_ttft_samples = (perf.sdk_ttft_samples ?? 0) + 1), options.abortController?.signal.aborted) {
            await saveInterruptedCtx(coalescedDrainPrompt, transientUserBlocks.interruptedContextInjected), cancelled = !0, processedEventIds.push(...batchEventIds), collectReceiptEventIds();
            break
        }
        if (await clearInjectedPending(transientUserBlocks), !sdkResult.skipped && !inBandCompact) {
            let turnOutputText = renderTurnOutputText(anchorItem.event, sdkResult),
                turnEmit = await runTimedDrainPhase(perf, "outbox_emit_ms", async () => emitDrainOutputRecords(paths, sessionKey, {
                    item: anchorItem.item,
                    event: anchorItem.event,
                    outputText: turnOutputText,
                    sdkSessionId: sdkResult.sessionId,
                    batchedEventIds: batchEventIds,
                    attachments: queryResult.outboundAttachments,
                    turnMeta: computeTurnMeta()
                }));
            if (outboxRecords.push(...turnEmit.records), turnEmit.primaryRecord) {
                sdkTurn.hadOutput = !0, recordPrimaryOutbox(turnEmit.primaryRecord);
                for (let batchedEventId of batchEventIds.slice(0, -1)) await indexOutboxRecordByEventId(paths, batchedEventId, turnEmit.primaryRecord)
            }
        } else inBandCompact ? logInfoMessage("[runner] in-band /compact turn — suppressing empty outbox", {
            sessionKey,
            eventId: anchorItem.event.id
        }) : (logInfoMessage("[runner] Skip called — suppressing outbox", {
            sessionKey,
            eventId: anchorItem.event.id
        }), await eagerMarkDone([...batchEventIds, ...collectReceiptEventIds()], "skip-turn"));
        let isIdleCompact = anchorItem.event.source?.name === "idle-compact";
        if (pendingCompactBoundary) {
            let compactBoundary = pendingCompactBoundary;
            if (pendingCompactBoundary = void 0, compactCompletion = {
                    hadBoundary: !0,
                    history_pre: compactBoundary.pre_tokens,
                    history_post: compactBoundary.post_tokens,
                    origin: isIdleCompact ? "idle-compact" : compactBoundary.trigger
                }, compactBoundary.trigger === "manual" && !isIdleCompact) {
                let manualCompactNotice = renderManualCompactNotice(compactBoundary),
                    emitResult = await emitDrainOutputRecords(paths, sessionKey, {
                        item: anchorItem.item,
                        event: anchorItem.event,
                        outputText: manualCompactNotice,
                        sdkSessionId: sdkResult.sessionId ?? resumeSessionId
                    });
                outboxRecords.push(...emitResult.records), emitResult.primaryRecord && (sdkTurn.hadOutput = !0), recordPrimaryOutbox(emitResult.primaryRecord, manualCompactNotice)
            } else logInfoMessage("[runner] compact_boundary — telemetry only, no channel ack", {
                sessionKey,
                eventId: anchorItem.event.id,
                trigger: compactBoundary.trigger,
                idleCompact: isIdleCompact,
                pre_tokens: compactBoundary.pre_tokens,
                post_tokens: compactBoundary.post_tokens
            })
        } else if (inBandCompact)
            if (compactCompletion = {
                    hadBoundary: !1,
                    origin: isIdleCompact ? "idle-compact" : "manual"
                }, isIdleCompact) logInfoMessage("[runner] idle-compact no-op (nothing to compact) — no channel ack", {
                sessionKey,
                eventId: anchorItem.event.id
            });
            else {
                let notice = "ℹ️ Nothing to compact.",
                    emitResult = await emitDrainOutputRecords(paths, sessionKey, {
                        item: anchorItem.item,
                        event: anchorItem.event,
                        outputText: notice,
                        sdkSessionId: sdkResult.sessionId ?? resumeSessionId
                    });
                outboxRecords.push(...emitResult.records), emitResult.primaryRecord && (sdkTurn.hadOutput = !0), recordPrimaryOutbox(emitResult.primaryRecord, notice)
            } if (processedEventIds.push(...batchEventIds), collectReceiptEventIds(), sdkResult.usedFallback && sdkResult.resumeError) {
            let spineEvent = createSpineEvent({
                type: "agent.error",
                source: {
                    kind: "runner",
                    name: "runner"
                },
                session_key: anchorItem.event.session_key ?? sessionKey,
                payload: {
                    stage: "resume",
                    session_id: sessionInfoFromState.sessionId,
                    error: sdkResult.resumeError
                }
            });
            await atomicAppendEvent(paths, spineEvent)
        }
        await runTimedDrainPhase(perf, "session_upsert_ms", async () => {
            let statePatch = {
                cwd: sessionInfoFromState.cwd,
                plane: sessionInfoFromState.plane,
                last_event_id: anchorItem.event.id,
                last_event_at: anchorItem.event.ts
            };
            usageTotals?.context_used_tokens !== void 0 && (statePatch.context_used_tokens = usageTotals.context_used_tokens);
            let servedModelFromUsage = extractServedModelFromUsage(usageTotals);
            servedModelFromUsage && (statePatch.last_served_model = servedModelFromUsage);
            let nonNegativeNumberField = readNonNegativeNumberField(anchorItem.event.payload, "idle_ms"),
                nonNegativeNumberField2 = readNonNegativeNumberField(anchorItem.event.payload, "threshold_at_fire");
            if (compactCompletion) {
                compacted = !0;
                let measuredAt = anchorItem.event.ts ?? new Date().toISOString(),
                    gapCounts = await countCompactGapIntervals(paths, sessionKey, sessionState?.compact_stats?.measured_at),
                    compactStatsRecord = buildCompactStatsRecord({
                        completion: compactCompletion,
                        preTotal: sessionState?.context_used_tokens,
                        postTotal: usageTotals?.context_used_tokens,
                        idleMs: nonNegativeNumberField,
                        thresholdAtFire: nonNegativeNumberField2,
                        measuredAt,
                        sessionKey,
                        gapCounts
                    });
                statePatch.last_compact_at = measuredAt, statePatch.compact_stats = compactStatsRecord, compactStats = compactStatsRecord
            }
            sdkResult.sessionId && !statelessJob && (statePatch.sdk_session_id = sdkResult.sessionId, statePatch.sdk_session_runtime = runtime, sdkResult.costBaseline && (statePatch.claude_cost_baseline = sdkResult.costBaseline, costBaseline = sdkResult.costBaseline)), forkFrom && (statePatch.pending_fork_to = null), await patchSessionRuntimeState(paths, sessionKey, statePatch)
        }), compactCompletion?.origin === "idle-compact" && await recordIdleCompactFireMetric(paths, {
            sessionKey,
            preTokens: sessionState?.context_used_tokens,
            postTokens: usageTotals?.context_used_tokens,
            idleMs: readNonNegativeNumberField(anchorItem.event.payload, "idle_ms")
        }), forkFrom && (pendingForkFrom = void 0), sdkResult.sessionId && !statelessJob && (resumeSessionId = sdkResult.sessionId), anchorItem.event.ts && (lastEventAtWatermark = anchorItem.event.ts)
    }
    return await runTimedDrainPhase(perf, "mailbox_finalize_ms", async () => {
        await deleteMailboxPendingItemsByEventIds(paths, sessionKey, processedEventIds)
    }), await recordDrainSummary({
        cancelled,
        processedCount: processedEventIds.length,
        skippedCount,
        replyText: lastReplyText
    }), {
        processed: processedEventIds.length,
        skipped: skippedCount,
        cancelled,
        turnSkipped,
        sdkTurns,
        compacted,
        lastReplyText,
        lastOutboxId,
        lastOutboxRecord,
        outboxRecords
    }
}
