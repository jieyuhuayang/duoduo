// duoduo reconstruction — subsystem: 00-daemon-entry
// symbol: main  (minified: nIt, daemon.pretty.js:96574)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.2.7, v0.3.0, v0.3.1, v0.3.3, v0.4.3, v0.5.0, v0.5.3, v0.5.4, v0.5.6, v0.5.10, v0.6.2, v0.7.0, v0.7.1, v0.8.0, v0.8.4, v0.8.7, v0.8.10, v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 59 renamed — 29 from the code at the binding (rule), 30 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.0 (medium): The by-id index is now a bounded recency cache keyed on event date and compacted at boot (`ALADUO_SPINE_INDEX_RETENTION_DAYS`, 7 days by default).
// changelog v0.8.7 (medium): **Main session.** One channel session holds the alias `main`; Notify takes `main` as an explicit target and resolves it at each delivery.
// changelog v0.8.10 (medium): **A rotated remote token takes effect at the next restart.**
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function main() {
    let {
        resolveRuntimePaths
    } = await Promise.resolve().then(() => (initPackageRootModule(), Vle)), {
        initializeRuntime
    } = await Promise.resolve().then(() => (initRuntimeInitializationModule(), rTe)), {
        createAgentSdkAdapter
    } = await Promise.resolve().then(() => (initAgentSdkAdapterModule(), uC)), {
        createSessionManager
    } = await Promise.resolve().then(() => (fCe(), dCe)), {
        createMetaSession
    } = await Promise.resolve().then(() => (initMetaSessionModule(), mCe)), {
        runCadenceTick
    } = await Promise.resolve().then(() => (NZ(), vCe)), {
        createJobScheduler
    } = await Promise.resolve().then(() => (initJobSchedulerModule(), wCe)), {
        createOutboxDeliveryManager
    } = await Promise.resolve().then(() => (xCe(), kCe)), {
        clearHostModelEnvVars,
        loadDaemonHostDotEnv
    } = await Promise.resolve().then(() => (RJ(), V0e));
    process.on("unhandledRejection", reason => {
        logErrorMessage("[pid0] unhandled promise rejection (contained, daemon survives)", reason)
    }), process.on("uncaughtException", err => {
        logErrorMessage("[pid0] uncaught exception (likely corrupted state, exiting for clean restart)", err), process.exit(1)
    });
    let loadedEnvCount = await loadDaemonHostDotEnv();
    loadedEnvCount > 0 && logInfoMessage(`[pid0] loaded ${loadedEnvCount} env var(s) from ~/.config/duoduo/.env`), readClaudeAuthSourceEnv(process.env) === "claude_code_local" && clearHostModelEnvVars(process.env), delete process.env[tu], resolveDefaultRuntime();
    let paths = resolveRuntimePaths(),
        runtimeWriterLock = await acquireRuntimeWriterLock(paths);
    if (!runtimeWriterLock.acquired) throw new Error(`Runtime lock already held by pid=${runtimeWriterLock.lock?.pid??"unknown"} at ${runtimeWriterLock.lockPath}`);
    try {
        await initializeRuntime(paths);
        let pruneResult = await pruneEventIdIndexByRetention(paths, {
            retentionDays: readSpineIndexRetentionDays()
        });
        logInfoMessage(`[pid0] spine by-id index retention: kept=${pruneResult.kept} dropped=${pruneResult.dropped} cutoff=${pruneResult.cutoff}`)
    } catch (err) {
        throw await releaseRuntimeWriterLock(paths), err
    }
    let sessionIndexFromDisk = await buildSessionIndexFromDisk(paths);
    logInfoMessage(`[pid0] session index populated: ${sessionIndexFromDisk.size()} entries`), await Gke(xO(paths));
    let restartReason = await claimDaemonRestartReason(paths);
    setPendingRestartReason(restartReason), restartReason && logInfoMessage("[pid0] restart reason claimed", {
        requested_at: restartReason.requested_at,
        requested_by_agent: restartReason.requested_by_agent,
        wake_targets: restartReason.wake_targets
    });
    let bus = Zke(),
        {
            probeClaudeAvailability
        } = await Promise.resolve().then(() => (initAgentSdkAdapterModule(), uC)),
        {
            primeCodexAvailability,
            isCodexAvailable
        } = await Promise.resolve().then(() => (initCodexAppServerModule(), x6)),
        {
            primeGrokAvailability,
            isGrokAvailable,
            grokUnavailableReason
        } = await Promise.resolve().then(() => (initGrokAcpRuntimeModule(), M6)),
        {
            primeAgyAvailability,
            isAgyAvailable,
            agyUnavailableReason,
            writeAgyAgentFiles
        } = await Promise.resolve().then(() => (initAgyAcpRuntimeModule(), V6));
    await writeAgyAgentFiles(paths.runtimeDir);
    let [claudeAvailability] = await Promise.all([probeClaudeAvailability(), primeCodexAvailability(), primeGrokAvailability(), primeAgyAvailability()]), codexAvailable = isCodexAvailable(), grokAvailable = isGrokAvailable(), agyAvailable = isAgyAvailable(), sdkAdapter = claudeAvailability.ok ? createAgentSdkAdapter() : void 0;
    logInfoMessage("[pid0] available runtimes at boot", {
        claude: claudeAvailability.ok,
        codex: codexAvailable,
        grok: grokAvailable,
        agy: agyAvailable,
        pi: !0,
        claudeReason: claudeAvailability.ok ? void 0 : claudeAvailability.reason,
        grokReason: grokAvailable ? void 0 : grokUnavailableReason(),
        agyReason: agyAvailable ? void 0 : agyUnavailableReason()
    });
    let sessionSubscriptionRegistry = createSessionSubscriptionRegistry(),
        getFinalSubscriberCount = sessionKey => sessionSubscriptionRegistry.finalSubscriberCount(sessionKey),
        sessionMcpRegistry = createSessionMcpRegistry(),
        sessionManager = createSessionManager({
            paths,
            bus,
            sdk: sdkAdapter,
            idleTimeoutMs: Number(process.env.ALADUO_SESSION_IDLE_MS ?? 36e5),
            maxConcurrentChannel: Number(process.env.ALADUO_SESSION_MAX_CONCURRENT_CHANNEL ?? 10),
            maxConcurrentJob: Number(process.env.ALADUO_SESSION_MAX_CONCURRENT_JOB ?? 6),
            resolveMain: () => resolveMainSessionFromIndex(sessionIndexFromDisk),
            finalSubscriberCount: getFinalSubscriberCount,
            sessionMcp: sessionMcpRegistry
        }),
        cadenceStatus = {
            lastTick: null,
            metaSession: "starting"
        },
        daemon = createDaemon({
            paths,
            bus,
            sdk: sdkAdapter,
            subscriptions: sessionSubscriptionRegistry,
            sessionManager,
            sessionIndex: sessionIndexFromDisk,
            cadenceStatus,
            sessionMcp: sessionMcpRegistry,
            runtimeLockAlreadyHeld: !0
        }),
        port = Number(process.env.ALADUO_PORT ?? process.env.PORT ?? 20233);
    await daemon.start(port), logAlwaysAtLevel("info", `[pid0] aladuo daemon started on :${port}, pid=${process.pid}`), await sessionManager.start(), restartReason?.wake_targets?.length && await deliverDaemonRestartWakes(paths, bus, sessionIndexFromDisk, restartReason, getFinalSubscriberCount).catch(restartWakeError => {
        logErrorMessage("[pid0] restart wake delivery error", restartWakeError)
    }), await reconcileMainSession(paths, bus, sessionIndexFromDisk, getFinalSubscriberCount).catch(reconcileError => {
        logErrorMessage("[pid0] main session reconciliation error", reconcileError)
    }), sessionSubscriptionRegistry.setAttachmentCallbacks(createVoidAwareAttachmentCallbacks(paths, sessionManager, attachmentError => {
        logErrorMessage("[pid0] channel attachment tracking error", attachmentError)
    }));
    let outboxDeliveryManager = createOutboxDeliveryManager({
        paths,
        bus,
        subscriptions: sessionSubscriptionRegistry
    });
    outboxDeliveryManager.start(), outboxDeliveryManager.flushPending().catch(err => {
        logErrorMessage("[pid0] outbox initial flush error", err)
    });
    let jobScheduler = createJobScheduler({
        paths,
        sessionManager,
        bus
    });
    jobScheduler.start();
    let idleCompactSweeper = createIdleCompactSweeper({
        paths,
        sessionManager,
        sessionIndex: sessionIndexFromDisk,
        bus
    });
    idleCompactSweeper.start();
    let envIntegerOrFallback = readEnvIntegerOrFallback("ALADUO_CADENCE_INTERVAL_MS", 222e4, 1e3);
    logInfoMessage("[pid0] cadence rhythm", {
        cadenceIntervalMs: envIntegerOrFallback
    });
    let tickInFlight = !1,
        cadenceTimer = setInterval(() => {
            if (bus.emit("cadence.tick"), tickInFlight) {
                logDebugMessage("[pid0] cadence tick skipped: still processing previous tick");
                return
            }
            tickInFlight = !0;
            let now = Date.now();
            runCadenceTick(paths, cadenceStatus).then(() => {
                logDebugMessage("[pid0] cadence tick complete", {
                    durationMs: Date.now() - now
                })
            }).catch(err => {
                logErrorMessage("[pid0] cadence tick error", err)
            }).finally(() => {
                tickInFlight = !1
            })
        }, envIntegerOrFallback);
    logAlwaysAtLevel("info", `[pid0] cadence timer started, interval=${envIntegerOrFallback}ms`);
    let metaSession = createMetaSession({
        paths,
        bus,
        sdk: sdkAdapter,
        sessionManager,
        cadenceIntervalMs: envIntegerOrFallback,
        resolveMain: () => resolveMainSessionFromIndex(sessionIndexFromDisk),
        finalSubscriberCount: getFinalSubscriberCount,
        sessionMcp: sessionMcpRegistry,
        status: cadenceStatus
    });
    metaSession.start();
    let shuttingDown = !1,
        shutdown = async signal => {
            shuttingDown || (shuttingDown = !0, logAlwaysAtLevel("info", `[pid0] received ${signal}, shutting down...`), await shutdownDaemon({
                daemon,
                jobScheduler,
                idleCompactSweeper,
                stopCadence: () => clearInterval(cadenceTimer),
                bus,
                metaSession,
                sessionManager,
                outboxDelivery: outboxDeliveryManager
            }), logAlwaysAtLevel("info", "[pid0] shutdown complete"), process.exit(0))
        };
    process.on("SIGTERM", () => shutdown("SIGTERM")), process.on("SIGINT", () => shutdown("SIGINT"))
}
