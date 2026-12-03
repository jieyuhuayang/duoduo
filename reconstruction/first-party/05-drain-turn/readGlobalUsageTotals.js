// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: readGlobalUsageTotals  (minified: Kq, daemon.pretty.js:38546)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.5.0, v0.8.0, v0.8.2, v0.8.10 (maps/history_daemon.json)
// locals: 7 renamed — 0 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (high): `usage.get` with `mode: "totals"` returns a single aggregate summary (~1KB vs ~230KB)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function readGlobalUsageTotals(paths, since) {
    await ensureDirectoryExists(paths.usageDir);
    let fileNames;
    try {
        fileNames = await Rf.readdir(paths.usageDir)
    } catch {
        return summarizeDrainRecords([])
    }
    let totals = summarizeDrainRecords([]);
    for (let fileName of fileNames) {
        if (!fileName.endsWith(".jsonl")) continue;
        let sessionKey = fileName.slice(0, -6),
            sessionSummary = await aggregateSessionDrainSummary(paths, sessionKey, since).catch(createEmptyUsageSummary);
        addUsageSummaryTotals(totals, sessionSummary)
    }
    return totals
}
