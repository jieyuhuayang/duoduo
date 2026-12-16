// duoduo reconstruction — subsystem: 04-cognition-prompt
// symbol: renderSessionNotifyBlock  (minified: Fkt, daemon.pretty.js:73769)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.3.0 — first release whose bundle holds this declaration; body changed in v0.4.5, v0.5.3, v0.5.4, v0.6.0, v0.9.1 (maps/history_daemon.json)
// locals: 11 renamed — 0 from the code at the binding (rule), 11 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderSessionNotifyBlock(sessionKind, sourceKind, scheduleType, notifyContent, attributes, timing, replyTo) {
    if (timing) {
        let timingAttrs = [timing.sentAt ? `sent_at="${escapeXmlText(timing.sentAt)}"` : "", `delivered_at="${escapeXmlText(timing.deliveredAt)}"`].filter(Boolean).join(" ");
        attributes = attributes ? `${attributes} ${timingAttrs}` : timingAttrs
    }
    let contentBlock = notifyContent ? `
<notify-content>
${escapeXmlText(notifyContent)}
</notify-content>` : "",
        replyHint = replyTo ? `This notification is a reply to your prior request (correlation_id="${escapeXmlText(replyTo)}"). Align your handling with that outstanding request before deciding whether to respond, route, or Skip.` : "",
        isChannelLike = sessionKind === "channel" || sessionKind === "unknown";
    return isChannelLike && sourceKind === "job" ? scheduleType === "one-shot" ? [`<session-notify event="notify" ${attributes} schedule="one-shot">`, replyHint, "A background task you dispatched has completed and returned its result.", "This is NOT a direct user message. Evaluate the result in context and decide:", "- If the user explicitly requested this task: summarize and present the findings.", "- If this was genuinely a silent/passive operation (e.g. auto-ingestion) and the user needs no update: call Skip to suppress output.", "", "Skip is the only valid way to produce silence.", "Any text you emit will be delivered to the user.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`) : [`<session-notify event="notify" ${attributes} schedule="periodic">`, replyHint, "A background monitoring job has detected a signal requiring attention.", "This is NOT a direct user message. Evaluate the signal and decide:", "- If the signal warrants user attention: summarize and present the finding.", "- If no user action is needed: call Skip to suppress output.", "", "Skip is the only valid way to produce silence.", "Any text you emit will be delivered to the user.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`) : isChannelLike && sourceKind === "meta" ? [`<session-notify event="notify" ${attributes}>`, replyHint, "A background process has surfaced an insight for the user.", "Review the content and decide:", "- If the insight is actionable or interesting: present it naturally to the user.", "- If it is not relevant right now: call Skip to suppress output.", "", "Skip is the only valid way to produce silence.", "Any text you emit will be delivered to the user.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`) : isChannelLike && (sourceKind === "channel" || sourceKind === "external") ? [`<session-notify event="notify" ${attributes}>`, replyHint, "Another session has relayed information to you. This is NOT a direct user message,", "and it is NOT automatically something to forward.", "", "Evaluate the content and choose exactly one route:", "- The user in this channel is waiting for this, or it carries actionable information for", "  this channel: respond here. If the content carries the other session's judgments or", "  recommendations (as opposed to looked-up facts it was sent to retrieve), distinguish those", "  from your own conclusions; do not merely paraphrase.", "- It is a handoff that needs follow-up work (further analysis, another Notify, a file send,", "  etc.): perform that work; do not just forward the text.", "- It is a duplicate, a passive heads-up, already delivered elsewhere, or not relevant here:", "  call Skip to suppress output.", "", "Skip is the only valid way to produce silence.", "Any text you emit will be delivered to the user.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`) : !isChannelLike && sourceKind === "job" ? [`<session-notify event="notify" ${attributes}>`, replyHint, "A child task has completed and returned its result.", "Process this result as part of your ongoing work.", "This is an internal callback — do NOT produce user-visible output unless your workflow requires it.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`) : [`<session-notify event="notify" ${attributes}>`, replyHint, "An internal notification has been delivered to this session.", "Process the content as part of your ongoing work.", "This is an internal coordination message — do NOT produce user-visible output unless your workflow requires it.", contentBlock, "</session-notify>"].filter(Boolean).join(`
`)
}
