// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: readFrontmatterStringList  (minified: Vfe, daemon.pretty.js:36733)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 8 renamed — 3 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function readFrontmatterStringList(frontmatter, key) {
    let {
        found,
        value
    } = Gfe(frontmatter, key);
    if (found) {
        if (Array.isArray(value)) return value.filter(entry => typeof entry == "string").map(text => text.trim()).filter(trimmedText => trimmedText.length > 0);
        if (typeof value == "string") {
            let trimmed = value.trim();
            return trimmed.length > 0 ? [trimmed] : []
        }
    }
}
