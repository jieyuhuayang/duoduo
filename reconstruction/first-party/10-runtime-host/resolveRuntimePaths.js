// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: resolveRuntimePaths  (minified: uv, daemon.pretty.js:32934)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.2.5, v0.3.0, v0.3.1, v0.3.3, v0.4.3, v0.5.1, v0.5.3, v0.5.7, v0.6.0, v0.7.0, v0.8.0, v0.9.1 (maps/history_daemon.json)
// locals: 37 renamed — 1 from the code at the binding (rule), 36 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.3 (medium): feat(daemon): launchd-based process management for macOS
// changelog v0.9.1 (high): Sessions on hosts that do not set `ALADUO_BOOTSTRAP_DIR` ran without the identity layer.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveRuntimePaths(overrides = {}, env = process.env) {
    let homeDir = overrides.homeDir ?? env.ALADUO_HOME ?? itt.homedir(),
        runtimeDir = overrides.runtimeDir ?? env.ALADUO_RUNTIME_DIR ?? Lt.join(homeDir, ".aladuo"),
        kernelDir = overrides.kernelDir ?? env.ALADUO_KERNEL_DIR ?? Lt.join(homeDir, "aladuo"),
        workDir = overrides.workDir ?? env.ALADUO_WORK_DIR ?? process.cwd(),
        bootstrapDir = overrides.bootstrapDir ?? (env.ALADUO_BOOTSTRAP_DIR?.trim() || Lt.join(Ble, "bootstrap")),
        channelConfigDir = Lt.join(kernelDir, "config"),
        varDir = Lt.join(runtimeDir, "var"),
        runDir = Lt.join(runtimeDir, "run"),
        eventsDir = Lt.join(varDir, "events"),
        eventsIndexDir = Lt.join(eventsDir, "index"),
        registryDir = Lt.join(varDir, "registry"),
        outboxDir = Lt.join(varDir, "outbox"),
        generatedDir = Lt.join(varDir, "generated"),
        sessionsDir = Lt.join(varDir, "sessions"),
        jobsDir = Lt.join(varDir, "jobs"),
        channelsDir = Lt.join(varDir, "channels"),
        varIngressDir = Lt.join(varDir, "ingress"),
        telemetryDir = Lt.join(varDir, "telemetry"),
        usageDir = Lt.join(varDir, "usage"),
        memoryDir = Lt.join(kernelDir, "memory"),
        memoryEntitiesDir = Lt.join(memoryDir, "entities"),
        memoryTopicsDir = Lt.join(memoryDir, "topics"),
        memoryFragmentsDir = Lt.join(memoryDir, "fragments"),
        memoryStateDir = Lt.join(memoryDir, "state"),
        memoryBroadcastPath = Lt.join(memoryDir, "CLAUDE.md"),
        subconsciousDir = Lt.join(kernelDir, "subconscious"),
        subconsciousVarDir = Lt.join(varDir, "subconscious"),
        subconsciousPlaylistPath = Lt.join(subconsciousDir, "playlist.md"),
        metaDir = Lt.join(varDir, "meta"),
        partitionStateDir = Lt.join(metaDir, "partitions"),
        runLocksDir = Lt.join(runDir, "locks"),
        daemonSocketPath = overrides.daemonSocketPath ?? env.ALADUO_DAEMON_SOCKET ?? Lt.join(runDir, "daemon.sock");
    if (!Lt.isAbsolute(daemonSocketPath)) throw new Error(`daemon socket path must be absolute (the daemon and CLI clients resolve it from different working directories): ${daemonSocketPath}. Set ALADUO_DAEMON_SOCKET (or ALADUO_RUNTIME_DIR) to an absolute path.`);
    let daemonStdoutLogPath = Lt.join(runDir, "daemon.stdout.log"),
        daemonStderrLogPath = Lt.join(runDir, "daemon.stderr.log"),
        cliEntryPath = Lt.join(Ble, "bin", "duoduo");
    return {
        homeDir,
        runtimeDir,
        kernelDir,
        workDir,
        bootstrapDir,
        channelConfigDir,
        varDir,
        runDir,
        eventsDir,
        eventsIndexDir,
        registryDir,
        outboxDir,
        generatedDir,
        sessionsDir,
        jobsDir,
        channelsDir,
        varIngressDir,
        telemetryDir,
        usageDir,
        memoryDir,
        memoryEntitiesDir,
        memoryTopicsDir,
        memoryFragmentsDir,
        memoryStateDir,
        memoryBroadcastPath,
        subconsciousDir,
        subconsciousVarDir,
        subconsciousPlaylistPath,
        partitionStateDir,
        runLocksDir,
        daemonSocketPath,
        daemonStdoutLogPath,
        daemonStderrLogPath,
        cliEntryPath
    }
}
