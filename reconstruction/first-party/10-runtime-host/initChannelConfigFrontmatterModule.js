// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: initChannelConfigFrontmatterModule  (minified: hr, daemon.pretty.js:36887)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.10 — first release whose bundle holds this declaration; body changed in v0.7.0, v0.7.1, v0.8.0, v0.8.1, v0.8.10, v0.9.0 (maps/history_daemon.json)
// changelog v0.8.10 (high): A `---js` or `---javascript` block at the top of a job, partition prompt, channel config or descriptor is no longer evaluated; that file fails to parse the way malformed YAML does.
// changelog v0.9.0 (high): **Agy rejects `prompt_mode: override` and loads `ManageJob` lazily.** Choosing `prompt_mode: override` with `runtime: agy` is refused at job creation, config write and run time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var tu, Upe, Ac, ar, qf, k2, Fh, zf, initChannelConfigFrontmatterModule = $(() => {
    "use strict";
    vr();
    initLogLevelModule();
    initRuntimeValidationModule();
    tu = 'The agy runtime cannot replace its system prompt, so prompt_mode: override is refused on agy. Set prompt_mode: "append" (or drop it), or choose another runtime (claude, grok or pi honour override).';
    Upe = ["anthropic_auth_token", "claude_code_oauth_token"];
    Ac = 384, ar = {
        engines: {
            javascript: jpe,
            js: jpe
        }
    };
    qf = ["fable", "opus", "sonnet", "haiku"];
    k2 = "claude-", Fh = "[1m]";
    zf = {
        time_gap_minutes: ["time_gap_minutes", "timeGapMinutes"],
        auto_compact_idle_minutes: ["auto_compact_idle_minutes", "autoCompactIdleMinutes"],
        auto_compact_min_context_tokens: ["auto_compact_min_context_tokens", "autoCompactMinContextTokens"],
        allowedTools: ["allowedTools", "allowed_tools"],
        disallowedTools: ["disallowedTools", "disallowed_tools"],
        additionalDirectories: ["additionalDirectories", "additional_directories", "add_dir", "add_dirs"]
    }
});
