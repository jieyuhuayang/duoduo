// duoduo reconstruction — subsystem: 03-session-actor
// symbol: renderActiveSessionsListing  (minified: $pt, daemon.pretty.js:66538)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.8.4, v0.8.7 (maps/history_daemon.json)
// locals: 14 renamed — 1 from the code at the binding (rule), 13 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function renderActiveSessionsListing(paths, finalSubscriberCount, callerSessionKey) {
    let sessionIndexFromDisk = await buildSessionIndexFromDisk(paths),
        summaries = (await listSessionIndexSummaries(sessionIndexFromDisk, new Gr(paths), {
            include_orphans: !0
        }, paths, finalSubscriberCount)).map(summary => ({
            ...summary,
            isCaller: summary.session_key === callerSessionKey
        }));
    summaries.sort((left, right) => left.session_key.localeCompare(right.session_key));
    let foreground = summaries.filter(foregroundItem => foregroundItem.kind === "channel"),
        background = summaries.filter(backgroundItem => backgroundItem.kind !== "channel"),
        lines = [`Active sessions: ${summaries.length}`];
    return lines.push("", `Foreground (${foreground.length})`), lines.push(...foreground.length > 0 ? foreground.map(formatViewSessionsListLine) : ["(none)"], "", `Background (${background.length})`, ...background.length > 0 ? background.map(formatViewSessionsListLine) : ["(none)"]), callerSessionKey && !summaries.some(summaryItem => summaryItem.isCaller) && lines.push("", `Your session (${callerSessionKey}) is not persisted yet.`), lines.push("", "Archived sessions are not listed. Pass session_key to inspect one session."), lines.join(`
`)
}
