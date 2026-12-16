// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: initProtocolSystemModule  (minified: MU, daemon.pretty.js:33179)
// name: INFERRED — upstream's own spelling, confirmed against the published source @openduo/protocol@0.8.4 system.ts (maps/published_daemon.json)
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.4, v0.8.7, v0.8.10 (maps/history_daemon.json)
// changelog v0.8.4 (medium): `spine.record` appends an `external.record` event for writers outside duoduo, with optional per-source deduplication.
// changelog v0.8.10 (high): **`duoduo spine cat --json` takes `--tool-input` and `--tool-gist`.**
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var stt, att, utt, ltt, Jle, nh, qR, Gle, Kle, dv, dtt, initProtocolSystemModule = N(() => {
    "use strict";
    initProtocolEffortModule();
    th();
    initMainSessionAliasModule();
    stt = ["get", "set", "unset", "profile_get", "profile_set", "profile_unset", "profile_alias_set", "profile_alias_unset"], att = ["profile_model", "profile_max_context_tokens", "profile_base_url", "profile_auth_field", "profile_auth_token", "profile_alias_tier", "profile_alias_model"], utt = {
        profile_set: ["profile_model", "profile_max_context_tokens", "profile_base_url", "profile_auth_field", "profile_auth_token"],
        profile_unset: ["profile_model"],
        profile_alias_set: ["profile_alias_tier", "profile_alias_model"],
        profile_alias_unset: ["profile_alias_tier"]
    }, ltt = ["anthropic_auth_token", "claude_code_oauth_token"];
    Jle = /^[a-z][a-z0-9-]*$/, nh = ["cadence", "meta", "system", "runner", "route", "gateway"], qR = ["tether", "job", "subconscious", "lark"], Gle = ["date", "interval", "from", "to", "session", "kind", "after", "show"], Kle = ["unfiltered", "count_only", "sessions", "json", "tool_input", "tool_gist"], dv = {
        "memory.read": ["path"],
        "spine.cat": [...Gle, ...Kle, "types", "redact"],
        "spine.record": ["source", "conversation", "payload", "dedup_key"]
    };
    dtt = {
        "memory.read": "read",
        "spine.cat": "read",
        "spine.record": "recorded"
    }
});
