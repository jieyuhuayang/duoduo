// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: generateAllPartitionCodexAgents  (minified: mkt, daemon.pretty.js:72249)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.3 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 8 renamed — 2 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function generateAllPartitionCodexAgents(paths) {
    let {
        generatePartitionCodexAgents
    } = await Promise.resolve().then(() => (nTe(), tTe)), entries;
    try {
        entries = await Yi.readdir(paths.subconsciousDir, {
            withFileTypes: !0
        })
    } catch {
        return
    }
    for (let entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
        let partitionDir = fi.join(paths.subconsciousDir, entry.name);
        try {
            let result = await generatePartitionCodexAgents(partitionDir);
            if (result.errors.length > 0)
                for (let error of result.errors) console.warn(`[runtime-init] codex-agents-generator error for ${error.path}: ${error.reason}`)
        } catch (err) {
            console.warn(`[runtime-init] codex-agents-generator failed for ${partitionDir}: ${err instanceof Error?err.message:String(err)}`)
        }
    }
}
