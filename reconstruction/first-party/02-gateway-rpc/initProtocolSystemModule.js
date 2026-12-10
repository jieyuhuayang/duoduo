// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: initProtocolSystemModule  (minified: Fq, daemon.pretty.js:32960)
// name: INFERRED — upstream's own spelling, confirmed against the published source @openduo/protocol@0.8.4 system.ts (maps/published_daemon.json)
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.4, v0.8.7, v0.8.10 (maps/history_daemon.json)
// changelog v0.8.4 (medium): `spine.record` appends an `external.record` event for writers outside duoduo, with optional per-source deduplication.
// changelog v0.8.10 (high): **`duoduo spine cat --json` takes `--tool-input` and `--tool-gist`.**
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Utt, ztt, qtt, Btt, Lce, bh, SI, Fce, Uce, jv, Vtt, initProtocolSystemModule = $(() => {
    "use strict";
    initProtocolEffortModule();
    Tf();
    initMainSessionAliasModule();
    Utt = ["get", "set", "unset", "profile_get", "profile_set", "profile_unset", "profile_alias_set", "profile_alias_unset"], ztt = ["profile_model", "profile_max_context_tokens", "profile_base_url", "profile_auth_field", "profile_auth_token", "profile_alias_tier", "profile_alias_model"], qtt = {
        profile_set: ["profile_model", "profile_max_context_tokens", "profile_base_url", "profile_auth_field", "profile_auth_token"],
        profile_unset: ["profile_model"],
        profile_alias_set: ["profile_alias_tier", "profile_alias_model"],
        profile_alias_unset: ["profile_alias_tier"]
    }, Btt = ["anthropic_auth_token", "claude_code_oauth_token"];
    Lce = /^[a-z][a-z0-9-]*$/, bh = ["cadence", "meta", "system", "runner", "route", "gateway"], SI = ["tether", "job", "subconscious", "lark"], Fce = ["date", "interval", "from", "to", "session", "kind", "after", "show"], Uce = ["unfiltered", "count_only", "sessions", "json", "tool_input", "tool_gist"], jv = {
        "memory.read": ["path"],
        "spine.cat": [...Fce, ...Uce, "types", "redact"],
        "spine.record": ["source", "conversation", "payload", "dedup_key"]
    };
    Vtt = {
        "memory.read": "read",
        "spine.cat": "read",
        "spine.record": "recorded"
    }
});
