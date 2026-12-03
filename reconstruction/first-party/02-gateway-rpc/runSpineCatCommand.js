// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: runSpineCatCommand  (minified: YEe, daemon.pretty.js:92593)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.4 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): **`spine.cat` streams.** A day's spine is read as a stream and only the rows the answer prints are kept
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function runSpineCatCommand(paths, command, now, output, options = {}) {
    if (command.sub === "cat") {
        await d_t(paths, command.flags, now, output, options.overRpc === !0, options.redact);
        return
    }
    await h_t(paths, command, output, options.redact)
}
