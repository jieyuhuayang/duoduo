// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: handleAgentSdkStreamMessage  (minified: QP, daemon.pretty.js:56215)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 19 renamed — 8 from the code at the binding (rule), 11 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function handleAgentSdkStreamMessage(message, sink) {
    let type = message.type;
    if (type === "stream_event") {
        let isSidechain = hasParentToolUseId(message);
        for (let textChunk of extractStreamTextDeltas(message.event)) sink.emitStreamChunk(textChunk.text, textChunk.isDelta, isSidechain);
        for (let thought of extractStreamThinkingText(message.event)) sink.emitExecutionEvent({
            type: "thought_chunk",
            text: thought
        });
        let toolUseBlockStart = parseToolUseBlockStart(message.event);
        toolUseBlockStart && (sink.toolBlockIndexMap.set(toolUseBlockStart.index, {
            toolUseId: toolUseBlockStart.toolUseId,
            toolName: toolUseBlockStart.toolName
        }), sink.toolUseMap.set(toolUseBlockStart.toolUseId, toolUseBlockStart.toolName), sink.emitExecutionEvent({
            type: "tool_use",
            toolUseId: toolUseBlockStart.toolUseId,
            toolName: toolUseBlockStart.toolName,
            input: void 0,
            ephemeral: !0,
            isSidechain
        }));
        let inputJsonDelta = parseInputJsonDelta(message.event);
        if (inputJsonDelta) {
            let toolBlock = sink.toolBlockIndexMap.get(inputJsonDelta.index);
            toolBlock && sink.emitExecutionEvent({
                type: "tool_input_delta",
                toolUseId: toolBlock.toolUseId,
                toolName: toolBlock.toolName,
                partialJson: inputJsonDelta.partialJson
            })
        }
        return !0
    }
    if (typeof type == "string" && type.includes("assistant")) {
        let assistantSidechain = hasParentToolUseId(message);
        for (let chunk of extractSdkMessageTextChunks(message)) sink.emitStreamChunk(chunk.text, chunk.isDelta, assistantSidechain);
        let content = message.message?.content;
        if (Array.isArray(content))
            for (let contentBlock of content) {
                if (!contentBlock || typeof contentBlock != "object" || contentBlock.type !== "tool_use") continue;
                let id = contentBlock.id,
                    name = contentBlock.name;
                !id || !name || (sink.toolUseMap.set(id, name), sink.emitExecutionEvent({
                    type: "tool_use",
                    toolUseId: id,
                    toolName: name,
                    input: contentBlock.input,
                    isSidechain: assistantSidechain
                }))
            }
        return !0
    }
    if (type === "user") {
        let userSidechain = hasParentToolUseId(message),
            content = message.message?.content;
        if (Array.isArray(content))
            for (let resultBlock of content) {
                if (!resultBlock || typeof resultBlock != "object" || resultBlock.type !== "tool_result") continue;
                let toolUseId = resultBlock.tool_use_id;
                toolUseId && (sink.emitExecutionEvent({
                    type: "tool_result",
                    toolUseId,
                    toolName: sink.toolUseMap.get(toolUseId),
                    isError: resultBlock.is_error ?? !1,
                    summary: stringifyToolResultContent(resultBlock.content),
                    isSidechain: userSidechain
                }), sink.onToolResult())
            }
        return !0
    }
    return !1
}
