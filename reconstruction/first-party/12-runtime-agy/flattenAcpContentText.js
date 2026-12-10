// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: flattenAcpContentText  (minified: _u, daemon.pretty.js:65033)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function flattenAcpContentText(content) {
    if (typeof content == "string") return content;
    if (Array.isArray(content)) return content.map(flattenAcpContentText).join("");
    if (!content || typeof content != "object") return "";
    let node = content;
    return typeof node.text == "string" ? node.text : node.content !== void 0 ? flattenAcpContentText(node.content) : ""
}
