// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: parseSdkConfigFrontmatter  (minified: jq, daemon.pretty.js:36751)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.10, v0.8.0, v0.8.1, v0.9.1 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.10 (medium): anything else ... is off unless explicitly added via a new nested `claude.tools` key in a channel's kind or instance descriptor.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseSdkConfigFrontmatter(frontmatter) {
    return {
        allowedTools: readFrontmatterStringList(frontmatter, bh.allowedTools),
        disallowedTools: readFrontmatterStringList(frontmatter, bh.disallowedTools),
        ...parseClaudeFrontmatterBlock(frontmatter),
        ...yot(frontmatter),
        ...Dq(frontmatter),
        ...Mq(frontmatter)
    }
}
