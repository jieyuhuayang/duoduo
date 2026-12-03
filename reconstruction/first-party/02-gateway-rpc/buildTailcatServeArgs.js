// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: buildTailcatServeArgs  (minified: tyt, daemon.pretty.js:91404)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): `duoduo dashboard share [--ttl <min>]` opens a temporary tunnel through tailcat to the daemon's read-only port and prints a browser link plus Feishu and Lark sidebar links
// changelog v0.8.10 (medium): Each share has its own listener on a unix socket in the runtime directory, so a link no longer reaches the daemon's read-only port.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildTailcatServeArgs(socketPath) {
    return ["serve", "--key=new", "--full-address", "--json", `${dEe}:${socketPath}`]
}
