// duoduo reconstruction — subsystem: 09-memory
// symbol: forgetMemoryEntry  (minified: R0e, daemon.pretty.js:70862)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.5 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 10 renamed — 1 from the code at the binding (rule), 9 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.5 (high): `ALADUO_EXP_MEMORY_FORGET=1` additionally lets it remove long-stale, board-unreachable orphan nodes (git-recoverable).
// changelog v0.9.1 (medium): **Memory forget no longer commits.** ... removes only stale node files git already tracks and leaves the commit to the `memory-committer` partition.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function forgetMemoryEntry(states, kernelDir, options = {}) {
    let staleRelPaths = states.filter(state => state.state === "STALE").map(node => node.rel).sort(compareStringsAscending);
    if (staleRelPaths.length === 0 || options.dryRun) return staleRelPaths;
    let memoryDir = ok.join(kernelDir, "memory"),
        kernelGitTrackedPaths = listKernelGitTrackedPaths(memoryDir, staleRelPaths),
        deletedPaths = [];
    for (let relPath of staleRelPaths)
        if (kernelGitTrackedPaths.has(relPath)) try {
            S0e.rmSync(ok.join(memoryDir, relPath)), deletedPaths.push(relPath)
        } catch {}
    return deletedPaths
}
