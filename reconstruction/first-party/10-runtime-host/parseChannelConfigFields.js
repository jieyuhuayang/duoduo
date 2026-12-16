// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: parseChannelConfigFields  (minified: vI, daemon.pretty.js:36808)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.10 — first release whose bundle holds this declaration; body changed in v0.8.4, v0.9.1 (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.10 (high): enable and tune per conversation with `duoduo session config <session> set auto_compact_idle_minutes=50 auto_compact_min_context_tokens=100000`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseChannelConfigFields(frontmatter) {
    let timeGapMinutes = Oq(frontmatter, bh.time_gap_minutes),
        autoCompactIdleMinutes = Oq(frontmatter, bh.auto_compact_idle_minutes),
        autoCompactMinContextTokens = Oq(frontmatter, bh.auto_compact_min_context_tokens),
        requireMention = typeof frontmatter.require_mention == "boolean" ? frontmatter.require_mention : void 0;
    return {
        new_session_workspace: mot(frontmatter.new_session_workspace),
        prompt_mode: normalizePromptMode(frontmatter.prompt_mode),
        time_gap_minutes: timeGapMinutes,
        auto_compact_idle_minutes: autoCompactIdleMinutes,
        auto_compact_min_context_tokens: autoCompactMinContextTokens,
        ...parseChannelRuntimeField(frontmatter.runtime),
        require_mention: requireMention,
        ...parseSdkConfigFrontmatter(frontmatter)
    }
}
