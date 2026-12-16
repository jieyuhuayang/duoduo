// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: computeScheduleNextDue  (minified: Opt, daemon.pretty.js:62552)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 14 renamed — 4 from the code at the binding (rule), 10 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): Jobs show their next run time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function computeScheduleNextDue(cron, anchor, now, createdAt) {
    let createdAtMs = typeof createdAt == "string" && createdAt.length > 0 ? new Date(createdAt).getTime() : Number.NaN,
        hasCreatedAt = Number.isFinite(createdAtMs),
        createdDue = hasCreatedAt ? {
            kind: "at",
            ms: createdAtMs
        } : VC;
    if (cron === "once" || cron === "keepalive") return anchor !== null ? sp : createdDue;
    if (cron.startsWith("@in ")) {
        let trimmed = cron.substring(4).trim();
        try {
            let scheduleDurationMs = parseScheduleDurationMs(trimmed);
            return anchor !== null ? sp : hasCreatedAt ? {
                kind: "at",
                ms: createdAtMs + scheduleDurationMs
            } : VC
        } catch {
            return sp
        }
    }
    if (cron.startsWith("@every ")) {
        let trimmed = cron.substring(7).trim();
        try {
            let scheduleDurationMs = parseScheduleDurationMs(trimmed);
            if (!anchor) return createdDue;
            let lastRunMs = new Date(anchor).getTime();
            return Number.isNaN(lastRunMs) ? sp : {
                kind: "at",
                ms: lastRunMs + scheduleDurationMs
            }
        } catch {
            return sp
        }
    }
    try {
        if (!anchor) return hasCreatedAt ? {
            kind: "at",
            ms: xS.CronExpressionParser.parse(cron, {
                currentDate: new Date(createdAtMs),
                tz: "UTC"
            }).next().toDate().getTime()
        } : (xS.CronExpressionParser.parse(cron, {
            currentDate: now,
            tz: "UTC"
        }), VC);
        let nextDate = xS.CronExpressionParser.parse(cron, {
                currentDate: new Date(anchor),
                tz: "UTC"
            }).next().toDate(),
            anchorMs = new Date(anchor).getTime();
        return Number.isNaN(anchorMs) ? VC : {
            kind: "at",
            ms: nextDate.getTime()
        }
    } catch {
        return sp
    }
}
