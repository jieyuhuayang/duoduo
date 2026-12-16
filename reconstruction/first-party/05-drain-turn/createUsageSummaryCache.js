// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: createUsageSummaryCache  (minified: MSe, daemon.pretty.js:65984)
// name: INFERRED — upstream's own spelling, from the __export block of v0.8.10..v0.9.0, followed to this release by the release pairing (maps/historical_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 22 renamed — 3 from the code at the binding (rule), 19 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): **`usage.get` totals read only new ledger bytes.** The dashboard polls usage totals every 5 seconds; each call used to re-read every usage ledger.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createUsageSummaryCache(paths) {
    let map = new Map;
    async function refreshEntries() {
        await ensureDirectoryExists(paths.usageDir);
        let dirEntries;
        try {
            dirEntries = await cy.readdir(paths.usageDir)
        } catch {
            return []
        }
        let ledgerNames = dirEntries.filter(dirEntryName => dirEntryName.endsWith(TSe)),
            fileStats = await Promise.all(ledgerNames.map(ledgerName => cy.stat(H6.join(paths.usageDir, ledgerName)).catch(() => null))),
            map2 = new Map,
            entries = [];
        for (let i = 0; i < ledgerNames.length; i += 1) {
            let fileName = ledgerNames[i],
                sessionKey = fileName.slice(0, -TSe.length),
                cachedEntry = map.get(fileName),
                fileStat = fileStats[i],
                nextEntry = null;
            if (fileStat !== null) {
                let baseEntry = cachedEntry !== void 0 && fileStat.size >= cachedEntry.offset ? cachedEntry : {
                    offset: 0,
                    summary: createEmptyUsageSummary()
                };
                nextEntry = fileStat.size > baseEntry.offset ? await accumulateNewLedgerBytes(H6.join(paths.usageDir, fileName), baseEntry, fileStat.size).catch(() => null) : baseEntry
            }
            if (nextEntry === null) {
                cachedEntry !== void 0 && map2.set(fileName, cachedEntry), entries.push([sessionKey, createEmptyUsageSummary()]);
                continue
            }
            map2.set(fileName, nextEntry), entries.push([sessionKey, nextEntry.summary])
        }
        return map = map2, entries
    }
    return {
        async sessionSummaries() {
            let summaries = {};
            for (let [summaryKey, sessionSummary] of await refreshEntries()) sessionSummary.total_drains > 0 && (summaries[summaryKey] = sessionSummary);
            return summaries
        },
        async totals() {
            let totals = summarizeDrainRecords([]);
            for (let [, summary] of await refreshEntries()) addUsageSummaryTotals(totals, summary);
            return totals
        }
    }
}
