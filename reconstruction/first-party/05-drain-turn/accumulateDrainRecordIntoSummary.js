// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: accumulateDrainRecordIntoSummary  (minified: W6, daemon.pretty.js:65899)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 5 renamed — 1 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.2 (medium): The dashboard streams usage summaries
// changelog v0.9.0 (medium): `/model`, `/effort`, ... dashboard cache rates ... support `agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function accumulateDrainRecordIntoSummary(summary, record) {
    if (summary.total_drains += 1, summary.total_tool_calls += record.tool_calls, summary.total_tool_errors += record.tool_errors, summary.total_output_chars += record.output_chars, summary.total_drain_duration_ms += record.drain_duration_ms, summary.total_sdk_duration_ms += record.sdk_duration_ms, record.usage) {
        summary.total_cost_usd += record.usage.total_cost_usd ?? 0, summary.total_input_tokens += record.usage.input_tokens ?? 0, summary.total_output_tokens += record.usage.output_tokens ?? 0, summary.total_cache_creation_tokens += record.usage.cache_creation_input_tokens ?? 0, summary.total_cache_read_tokens += record.usage.cache_read_input_tokens ?? 0;
        let hasCacheRead = typeof record.usage.cache_read_input_tokens == "number",
            hasCacheCreation = typeof record.usage.cache_creation_input_tokens == "number",
            protocol = record.usage.protocol;
        protocol === "anthropic" ? (summary.cache.anthropic.drains += 1, summary.cache.anthropic.cache_read_tokens += record.usage.cache_read_input_tokens ?? 0, summary.cache.anthropic.cache_create_tokens += record.usage.cache_creation_input_tokens ?? 0, summary.cache.anthropic.fresh_input_tokens += record.usage.input_tokens ?? 0) : protocol === "codex" ? (summary.cache.codex.drains += 1, summary.cache.codex.input_tokens += record.usage.input_tokens ?? 0, summary.cache.codex.cached_tokens += record.usage.cache_read_input_tokens ?? 0) : protocol === "grok" ? (summary.cache.grok.drains += 1, summary.cache.grok.input_tokens += record.usage.input_tokens ?? 0, summary.cache.grok.cached_tokens += record.usage.cache_read_input_tokens ?? 0, summary.cache.grok.cache_create_tokens += record.usage.cache_creation_input_tokens ?? 0) : protocol === "agy" ? (summary.cache.agy.drains += 1, summary.cache.agy.fresh_input_tokens += record.usage.input_tokens ?? 0, summary.cache.agy.cache_read_tokens += record.usage.cache_read_input_tokens ?? 0, summary.cache.agy.cache_create_tokens += record.usage.cache_creation_input_tokens ?? 0) : protocol === "pi" ? (summary.cache.pi.drains += 1, summary.cache.pi.cache_read_tokens += record.usage.cache_read_input_tokens ?? 0, summary.cache.pi.cache_create_tokens += record.usage.cache_creation_input_tokens ?? 0, summary.cache.pi.fresh_input_tokens += record.usage.input_tokens ?? 0) : (hasCacheRead || hasCacheCreation) && (summary.cache.unsupported_drains += 1)
    }(!summary.last_drain_at || record.drain_started_at > summary.last_drain_at) && (summary.last_drain_at = record.drain_started_at)
}
