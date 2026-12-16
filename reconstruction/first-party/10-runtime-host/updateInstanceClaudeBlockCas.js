// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: updateInstanceClaudeBlockCas  (minified: $xe, daemon.pretty.js:89494)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.7.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 9 renamed — 1 from the code at the binding (rule), 8 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function updateInstanceClaudeBlockCas(paths, channelId, mutate, maxAttempts = 5) {
    return yxe(channelId, async () => {
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            let current = await Bq(paths, channelId);
            if (!current.ok) return current.reason === "unparseable" ? {
                ok: !1,
                error: current.error
            } : {
                ok: !1,
                error: `no instance descriptor for channel "${channelId}"`
            };
            let mutated = mutate(current.fm);
            if (!mutated.ok) return mutated;
            let patch = {
                claude: Object.hasOwn(mutated.data, "claude") ? mutated.data.claude : null
            };
            try {
                return await Vq(paths, {
                    channel_id: channelId,
                    ...patch
                }, {
                    expectedRevision: current.revision,
                    actor: "daemon"
                }), {
                    ok: !0
                }
            } catch (err) {
                if (err instanceof xh) continue;
                return {
                    ok: !1,
                    error: formatYamlErrorMessage(err)
                }
            }
        }
        return {
            ok: !1,
            error: `CAS retries exhausted for channel "${channelId}"`
        }
    })
}
