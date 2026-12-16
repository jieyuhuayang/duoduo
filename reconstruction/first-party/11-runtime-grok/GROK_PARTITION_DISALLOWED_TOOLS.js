// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: GROK_PARTITION_DISALLOWED_TOOLS  (minified: dSe, daemon.pretty.js:65286)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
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
