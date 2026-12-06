// duoduo reconstruction — subsystem: 00-daemon-entry
// symbol: createSessionMcpRegistry  (minified: Np, daemon.pretty.js:64953)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 6 renamed — 1 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Grok runtime over standard MCP and client hook enforcement.** Grok tools now run through a per-session MCP endpoint on the daemon's unix socket instead of the removed x.ai reverse channel
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createSessionMcpRegistry() {
    let map = new Map;
    return {
        mint(serverFactory, factoryArg) {
            let token = Xmt(Qmt).toString("base64url");
            return map.set(token, () => serverFactory(factoryArg)), token
        },
        revoke(revokedToken) {
            map.delete(revokedToken)
        },
        resolve(lookupToken) {
            return map.get(lookupToken)
        }
    }
}
