// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: grokClientHooks  (minified: lke, daemon.pretty.js:65259)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// changelog v0.9.0 (medium): Tool policy is enforced via ACP PreToolUse hooks (blocking goals, account-synced tether relays, subagent `Skip`, and subagents in partitions)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function grokClientHooks() {
    return {
        PreToolUse: [{
            matcher: "*",
            hookCallbackIds: [pht]
        }]
    }
}
