// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: runQueueOutboundAttachmentTool  (minified: vke, daemon.pretty.js:67029)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 15 renamed — 5 from the code at the binding (rule), 10 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): On the pi runtime, `QueueOutboundAttachment` now queues synchronously so channel refusals reach the model in the same turn.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function runQueueOutboundAttachmentTool(input, ctx) {
    try {
        if (!input.path || input.path.trim().length === 0) throw new Error("path is required");
        let sessionKey = Aht(input, ctx.sessionKey),
            baseDir = await Nht(ctx.paths, sessionKey),
            resolvedPath = hy.isAbsolute(input.path) ? hy.resolve(input.path) : hy.resolve(baseDir, input.path),
            stats = await $ht.stat(resolvedPath);
        if (!stats.isFile()) throw new Error(`path is not a file: ${resolvedPath}`);
        let sessionRuntimeState = await readSessionRuntimeState(ctx.paths, sessionKey),
            channelId = extractSessionKeyChannelKind(sessionKey),
            {
                acceptMime,
                maxBytes
            } = Lht(sessionRuntimeState?.channel_capabilities?.[channelId]),
            mime = bke(input.mime ?? Cht(resolvedPath));
        if (acceptMime.length === 0) throw new Error(`This channel accepts no files or images (session ${sessionKey}, channel ${channelId}: accept_mime is empty). Nothing was queued and nothing will be sent. Tell the user this channel cannot receive files, and offer a fallback: paste the content as text, or ask them to switch to a channel that accepts files.`);
        if (!acceptMime.some(acceptedPattern => Dht(mime, acceptedPattern))) throw new Error(`This channel does not accept ${mime} (session ${sessionKey}, channel ${channelId}; accepted: ${acceptMime.join(", ")}). Nothing was queued. If the file's extension gave the wrong type, call again with mime set to the real one; otherwise tell the user the channel cannot receive this file type and offer a fallback: paste the content as text, or ask them to switch to a channel that accepts it.`);
        if (typeof maxBytes == "number" && stats.size > maxBytes) throw new Error(`The file is ${stats.size} bytes, over this channel's limit of ${maxBytes} bytes (session ${sessionKey}, channel ${channelId}, path ${resolvedPath}). Nothing was queued. Tell the user the file is too large for this channel and offer a fallback: a smaller file, the content pasted as text, or a channel that accepts larger files.`);
        return await mutateSessionRuntimeState(ctx.paths, sessionKey, runtimeState => ({
            pending_outbound_attachments: [...(runtimeState.pending_outbound_attachments ?? []).filter(attachment => hy.resolve(attachment.path) !== resolvedPath || attachment.mime !== mime), {
                path: resolvedPath,
                mime,
                queued_at: new Date().toISOString(),
                queued_via: "QueueOutboundAttachment"
            }]
        })), ["Outbound attachment queued.", `- session_key: ${sessionKey}`, `- path: ${resolvedPath}`, `- mime: ${mime}`, `- size_bytes: ${stats.size}`, `- accept_mime: ${acceptMime.join(", ")}`].join(`
`)
    } catch (err) {
        return logErrorMessage("[QueueOutboundAttachment] Tool execution failed", err), `Error: ${err instanceof Error?err.message:String(err)}`
    }
}
