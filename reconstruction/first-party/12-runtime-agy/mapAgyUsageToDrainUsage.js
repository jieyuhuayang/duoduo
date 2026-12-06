// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: mapAgyUsageToDrainUsage  (minified: Oht, daemon.pretty.js:65953)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 12 renamed — 0 from the code at the binding (rule), 12 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function mapAgyUsageToDrainUsage(responses, contextUsed, model) {
    let sumField = fieldName => {
            let total;
            for (let response of responses) {
                let amount = bu(coerceToPlainObject(response.usage)[fieldName]);
                amount !== void 0 && (total = (total ?? 0) + amount)
            }
            return total
        },
        inputTokens = sumField("inputTokens"),
        outputTokens = sumField("outputTokens"),
        cacheReadTokens = sumField("cachedReadTokens"),
        cacheWriteTokens = sumField("cachedWriteTokens");
    if (!(inputTokens === void 0 && outputTokens === void 0 && cacheReadTokens === void 0 && cacheWriteTokens === void 0)) return {
        protocol: "agy",
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        cache_read_input_tokens: cacheReadTokens,
        cache_creation_input_tokens: cacheWriteTokens,
        context_used_tokens: contextUsed,
        model
    }
}
