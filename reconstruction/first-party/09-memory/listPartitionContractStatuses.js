// duoduo reconstruction — subsystem: 09-memory
// symbol: listPartitionContractStatuses  (minified: jEe, daemon.pretty.js:69608)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.6 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 7 renamed — 1 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function listPartitionContractStatuses(partitionsDir) {
    let dirEntries;
    try {
        dirEntries = DEe.readdirSync(partitionsDir, {
            withFileTypes: !0
        })
    } catch {
        return []
    }
    let statuses = [];
    for (let dirEntry of dirEntries) {
        if (!dirEntry.isDirectory()) continue;
        let partitionContract = readPartitionContract(partitionsDir, dirEntry.name);
        partitionContract.state !== "partition-absent" && statuses.push({
            name: dirEntry.name,
            contract: partitionContract.state,
            enabled: partitionContract.enabled,
            consumes: partitionContract.state === "valid" ? [...partitionContract.consumes].sort(compareStringsAscending) : []
        })
    }
    return statuses.sort((left, right) => compareStringsAscending(left.name, right.name)), statuses
}
