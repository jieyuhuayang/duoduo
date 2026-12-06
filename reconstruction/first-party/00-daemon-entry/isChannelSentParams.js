// duoduo reconstruction — subsystem: 00-daemon-entry
// symbol: isChannelSentParams  (minified: zU, daemon.pretty.js:33027)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): After Feishu accepts a message sent with `duoduo channel feishu send`, the daemon writes one `channel.sent` event under the sending session with the accepted text.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isChannelSentParams(params) {
    return !(!isRecord(params) || typeof params.channel_id != "string" || params.channel_id.trim().length === 0 || typeof params.session_key != "string" || params.session_key.trim().length === 0 || !isOptionalString(params.text) || params.attachments !== void 0 && (!Array.isArray(params.attachments) || !params.attachments.every(attachment => isRecord(attachment) && typeof attachment.name == "string")))
}
