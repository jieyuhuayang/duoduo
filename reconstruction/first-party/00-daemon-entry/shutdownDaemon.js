// duoduo reconstruction — subsystem: 00-daemon-entry
// symbol: shutdownDaemon  (minified: zIt, daemon.pretty.js:98243)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): A share answers 403 once it ends or expires and cannot outlive the daemon.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function shutdownDaemon(services) {
    services.daemon.endShares(), await services.jobScheduler.stop(), await services.idleCompactSweeper.stop(), services.stopCadence(), services.bus.emit("shutdown"), await services.metaSession.stop(), await services.sessionManager.stop(), await services.outboxDelivery.stop(), await services.daemon.stop(), services.bus.removeAllListeners()
}
