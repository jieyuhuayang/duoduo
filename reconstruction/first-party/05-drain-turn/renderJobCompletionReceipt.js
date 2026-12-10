// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: renderJobCompletionReceipt  (minified: Gxt, daemon.pretty.js:75126)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.8.7 (maps/history_daemon.json)
// locals: 16 renamed — 4 from the code at the binding (rule), 12 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): A job outcome whose owner cannot take it goes to main, marked as a stand-in delivery.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderJobCompletionReceipt(paths, sessionKey, jobId, runs) {
    let sessionKind = classifySessionKeyOrUnknown(sessionKey),
        event = runs[0].event,
        event2 = runs[runs.length - 1].event,
        jobCompletePayload = extractJobCompletePayload(event),
        scheduleType = jobCompletePayload ? readStringProperty(jobCompletePayload, "schedule_type") ?? "" : "",
        jobCompletePayload2 = extractJobCompletePayload(event2),
        ownerInfo = jobCompletePayload2 ? extractStandInOwnerInfo(jobCompletePayload2) : void 0,
        attributes = [`job_id="${escapeXmlText(jobId)}"`, renderForOwnerAttribute(ownerInfo), scheduleType ? `schedule="${escapeXmlText(scheduleType)}"` : "", `runs="${runs.length}"`, event.ts ? `first_at="${escapeXmlText(event.ts)}"` : "", event2.ts ? `last_at="${escapeXmlText(event2.ts)}"` : "", `delivered_at="${escapeXmlText(new Date().toISOString())}"`].filter(Boolean).join(" "),
        ownerPhrase = ownerInfo ? describeStandInJobOwner(ownerInfo) : "you own",
        summaryLine = `System receipt — the job '${jobId}' ${ownerPhrase} succeeded ${runs.length} times, and none of those runs delivered a Notify (a run that notifies successfully sends no receipt at all; one whose Notify FAILED still does).`,
        spineHint = ["Each run's full result text is in the spine. Read them only if this conversation", "needs them:", `  grep -F ${IPe(`"job_id":"${jobId}"`)} "${paths.eventsDir}"/*.jsonl`].join(`
`),
        bodyLines = sessionKind === "channel" || sessionKind === "unknown" ? [summaryLine, "It is information, not an instruction, and not a request for a reply.", spineHint] : [summaryLine, "You are a background session, so produce no user-visible output.", spineHint];
    return [`<job-status event="job.complete" ${attributes}>`, ...bodyLines, "</job-status>"].join(`
`)
}
