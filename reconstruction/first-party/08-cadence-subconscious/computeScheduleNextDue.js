// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: computeScheduleNextDue  (minified: tft, daemon.pretty.js:62951)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.2.12, v0.4.5, v0.5.6, v0.8.9 (maps/history_daemon.json)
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
        } : pO;
    if (cron === "once" || cron === "keepalive") return anchor !== null ? ip : createdDue;
    if (cron.startsWith("@in ")) {
        let trimmed = cron.substring(4).trim();
        try {
            let scheduleDurationMs = parseScheduleDurationMs(trimmed);
            return anchor !== null ? ip : hasCreatedAt ? {
                kind: "at",
                ms: createdAtMs + scheduleDurationMs
            } : pO
        } catch {
            return ip
        }
    }
    if (cron.startsWith("@every ")) {
        let trimmed = cron.substring(7).trim();
        try {
            let scheduleDurationMs = parseScheduleDurationMs(trimmed);
            if (!anchor) return createdDue;
            let lastRunMs = new Date(anchor).getTime();
            return Number.isNaN(lastRunMs) ? ip : {
                kind: "at",
                ms: lastRunMs + scheduleDurationMs
            }
        } catch {
            return ip
        }
    }
    try {
        if (!anchor) return hasCreatedAt ? {
            kind: "at",
            ms: cS.CronExpressionParser.parse(cron, {
                currentDate: new Date(createdAtMs),
                tz: "UTC"
            }).next().toDate().getTime()
        } : (cS.CronExpressionParser.parse(cron, {
            currentDate: now,
            tz: "UTC"
        }), pO);
        let nextDate = cS.CronExpressionParser.parse(cron, {
                currentDate: new Date(anchor),
                tz: "UTC"
            }).next().toDate(),
            anchorMs = new Date(anchor).getTime();
        return Number.isNaN(anchorMs) ? pO : {
            kind: "at",
            ms: nextDate.getTime()
        }
    } catch {
        return ip
    }
}
