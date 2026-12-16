// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: initializeRuntime  (minified: pkt, daemon.pretty.js:72244)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.2.5, v0.3.0, v0.3.1, v0.4.3, v0.5.0, v0.5.1, v0.5.3, v0.6.0, v0.7.0, v0.8.0, v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function initializeRuntime(paths, env = process.env) {
    let requiredDirs = [paths.runtimeDir, paths.varDir, paths.runDir, paths.eventsDir, paths.eventsIndexDir, paths.registryDir, paths.outboxDir, paths.sessionsDir, paths.jobsDir, paths.varIngressDir, paths.telemetryDir, paths.usageDir, paths.runLocksDir, paths.kernelDir, paths.workDir];
    for (let dir of requiredDirs) await ensureDirectoryExists(dir);
    await Yi.chmod(paths.runDir, 448), await copyBootstrapIntoKernel(paths, env), await refreshBootstrapDuoduoMdFiles(paths), await ensureDirectoryExists(paths.memoryDir), await ensureDirectoryExists(paths.memoryEntitiesDir), await ensureDirectoryExists(paths.memoryTopicsDir), await ensureDirectoryExists(paths.memoryFragmentsDir), await ensureDirectoryExists(paths.memoryStateDir), await ensureDirectoryExists(paths.subconsciousDir), await ensureDirectoryExists(paths.subconsciousVarDir), await ensureDirectoryExists(paths.partitionStateDir), await ensureDirectoryExists(fi.join(paths.kernelDir, ".claude")), await aq(paths.subconsciousPlaylistPath, akt), await aq(paths.memoryBroadcastPath, ukt), await ensureKernelGitRepo(paths.kernelDir), await generateAllPartitionCodexAgents(paths)
}
