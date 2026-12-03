// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: loadDaemonHostDotEnv  (minified: Vgt, daemon.pretty.js:70746)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 2 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (high): The daemon now reads `ALADUO_DAEMON_TOKEN` from `~/.config/duoduo/.env` even when its launchd entry carries an older copy
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function loadDaemonHostDotEnv(env = process.env) {
    let hostDotEnv = await loadHostDotEnv(env),
        trimmed = (await readHostDotEnvFile(env))[DAEMON_TOKEN_ENV_KEY]?.trim();
    return trimmed && (env[DAEMON_TOKEN_ENV_KEY] = trimmed), hostDotEnv
}
