// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: accumulateNewLedgerBytes  (minified: wit, daemon.pretty.js:38563)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 11 renamed — 1 from the code at the binding (rule), 10 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): A repeated call now reads only what was appended since the last one.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function accumulateNewLedgerBytes(ledgerPath, cacheEntry, fileSize) {
    let buffer = Buffer.allocUnsafe(fileSize - cacheEntry.offset),
        fileHandle = await Rf.open(ledgerPath, "r"),
        bytesFilled = 0;
    try {
        for (; bytesFilled < buffer.length;) {
            let {
                bytesRead
            } = await fileHandle.read(buffer, bytesFilled, buffer.length - bytesFilled, cacheEntry.offset + bytesFilled);
            if (bytesRead === 0) break;
            bytesFilled += bytesRead
        }
    } finally {
        await fileHandle.close()
    }
    let lastNewlineIndex = buffer.subarray(0, bytesFilled).lastIndexOf(vit);
    if (lastNewlineIndex === -1) return cacheEntry;
    let summary = structuredClone(cacheEntry.summary);
    return aI(line => {
        let record = tpe(line);
        record && accumulateDrainRecordIntoSummary(summary, record)
    }).write(buffer.subarray(0, lastNewlineIndex + 1)), {
        offset: cacheEntry.offset + lastNewlineIndex + 1,
        summary
    }
}
