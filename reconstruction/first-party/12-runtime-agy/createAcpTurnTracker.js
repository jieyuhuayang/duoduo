// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: createAcpTurnTracker  (minified: nO, daemon.pretty.js:64643)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 33 renamed — 4 from the code at the binding (rule), 29 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createAcpTurnTracker(config) {
    let liveTurn = null,
        turnCounter = 0,
        interruptPending = !1,
        effortNoticeDeduper = createEffortNoticeDeduper();
    return {
        live: () => liveTurn,
        begin: (turnInput, turnExtras) => {
            let newTurn = {
                ...turnExtras,
                id: `${config.idPrefix}-${++turnCounter}`,
                textParts: [],
                onStream: turnInput.onStream,
                onExecutionEvent: turnInput.onExecutionEvent,
                startedAt: Date.now(),
                skipObserved: !1,
                selfCancelled: !1,
                toolNames: new Map
            };
            return liveTurn = newTurn, newTurn
        },
        clear: () => {
            liveTurn = null
        },
        handleUpdate: (update, targetTurn = liveTurn) => {
            if (!targetTurn) return;
            let updateKind = String(update.sessionUpdate ?? "");
            if (updateKind === "agent_message_chunk") {
                let messageText = flattenAcpContentText(update.content);
                if (!messageText) return;
                targetTurn.firstTokenLatencyMs ??= Date.now() - targetTurn.startedAt, targetTurn.textParts.push(messageText), targetTurn.onStream?.(messageText);
                return
            }
            if (updateKind === "agent_thought_chunk") {
                let thoughtText = flattenAcpContentText(update.content);
                thoughtText && targetTurn.onExecutionEvent?.({
                    type: "thought_chunk",
                    text: thoughtText
                });
                return
            }
            if (updateKind === "tool_call") {
                let toolCallId = String(update.toolCallId ?? update.tool_call_id ?? "");
                if (!toolCallId) return;
                let {
                    toolName,
                    input
                } = config.toolCall(update);
                toolName === eu && (targetTurn.skipObserved = !0), targetTurn.toolNames.set(toolCallId, toolName), targetTurn.onExecutionEvent?.({
                    type: "tool_use",
                    toolUseId: toolCallId,
                    toolName,
                    input
                });
                return
            }
            if (updateKind === "tool_call_update") {
                let status = String(update.status ?? "");
                if (status !== "completed" && status !== "failed") return;
                let finishedToolId = String(update.toolCallId ?? update.tool_call_id ?? "");
                if (!finishedToolId) return;
                let resultToolName = config.toolResultName(update, targetTurn.toolNames.get(finishedToolId));
                if (status === "failed" && resultToolName === eu && (targetTurn.skipObserved = !1), targetTurn.onExecutionEvent?.({
                        type: "tool_result",
                        toolUseId: finishedToolId,
                        isError: status === "failed",
                        summary: flattenAcpContentText(update.content) || status
                    }), isSuccessfulSkipToolCall({
                        toolId: resultToolName ?? "",
                        isError: status === "failed"
                    }) && !targetTurn.selfCancelled) {
                    targetTurn.selfCancelled = !0;
                    let cancelSessionId = config.sessionId();
                    cancelSessionId && config.cancel(cancelSessionId)
                }
            }
        },
        prepareSteer: async (expectedTurnId, attachments) => {
            let currentTurn = liveTurn;
            if (!config.sessionId() || currentTurn?.id !== expectedTurnId) return null;
            let skipObserved = currentTurn.skipObserved,
                imageBlocks = await sy(attachments),
                turnAfter = liveTurn,
                sessionIdAfter = config.sessionId();
            return !sessionIdAfter || turnAfter?.id !== expectedTurnId || turnAfter.skipObserved && !skipObserved ? null : {
                turn: turnAfter,
                sessionId: sessionIdAfter,
                images: imageBlocks
            }
        },
        armAbort: (turnState, sessionId, abortSignal) => {
            let onAbort = () => {
                normalizeTurnAbortReason(abortSignal?.reason) && (interruptPending = !0), turnState.skipObserved = !1, turnState.selfCancelled = !1, turnState.toolNames.clear(), liveTurn = null, config.cancel(sessionId)
            };
            return abortSignal?.addEventListener("abort", onAbort, {
                once: !0
            }), () => abortSignal?.removeEventListener("abort", onAbort)
        },
        effortNotice: effortNoticeDeduper,
        prefixPrompt: (promptBlocks, effortNotice) => {
            effortNotice && promptBlocks.unshift({
                type: "text",
                text: effortNotice
            }), interruptPending && promptBlocks.unshift({
                type: "text",
                text: ny
            }), interruptPending = !1
        }
    }
}
