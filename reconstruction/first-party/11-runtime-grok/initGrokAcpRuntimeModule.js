// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: initGrokAcpRuntimeModule  (minified: ay, daemon.pretty.js:65286)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.7.1 (high): one long-lived agent process per session, duoduo's own tools reachable from it
// changelog v0.9.0 (high): Tool policy is enforced via ACP PreToolUse hooks (blocking goals, account-synced tether relays, subagent `Skip`, and subagents in partitions)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var C6, O6, GROK_SESSION_DISALLOWED_TOOLS, GROK_PARTITION_DISALLOWED_TOOLS, _mt, bmt, vmt, wmt, rO, GROK_ACP_EXT_PREFIX, GROK_ACP_COMPACT, kmt, oO, D6, initGrokAcpRuntimeModule = N(() => {
    "use strict";
    initLogLevelModule();
    initMcpBridgeModule();
    initAladuoMcpServerNameModule();
    tO();
    initAcpProcessConstantsModule();
    P6();
    TS();
    initCliVersionProbeModule();
    initAgentSdkAdapterModule();
    initGrokTelemetryEnvModule();
    initSkipToolModule();
    GROK_SESSION_DISALLOWED_TOOLS = ["CreateGoal", "UpdateGoal"], GROK_PARTITION_DISALLOWED_TOOLS = [...GROK_SESSION_DISALLOWED_TOOLS, "Task"];
    _mt = ["CreateGoal", "UpdateGoal"], bmt = "spawn_subagent", vmt = "duoduo-body-relay__", wmt = "duoduo-tool-gate", rO = {
        goal: toolName => `${toolName} is not available in duoduo sessions. duoduo owns goals and scheduled work: create a job with the ManageJob tool of the aladuo server instead.`,
        subagent: "Subagents are not available in subconscious partitions. Do the work in this turn.",
        relay: "This session already runs inside duoduo; the tether relay is for assistants outside it. Use the aladuo server's tools and do not record this turn through the relay.",
        subagentSkip: YP
    };
    GROK_ACP_EXT_PREFIX = "_x.ai";
    GROK_ACP_COMPACT = grokAcpExtMethod("compact_conversation"), kmt = grokAcpExtMethod("hooks/run"), oO = class extends Error {
        constructor(requestedEffort, gotEffort) {
            super(`grok did not apply reasoningEffort=${requestedEffort}` + (gotEffort === void 0 ? " (RPC succeeded with no confirmation; grok warns-and-ignores unsupported effort)" : ` (got ${gotEffort})`));
            this.requested = requestedEffort;
            this.got = gotEffort
        }
        requested;
        got
    };
    D6 = `${sl}__`
});
