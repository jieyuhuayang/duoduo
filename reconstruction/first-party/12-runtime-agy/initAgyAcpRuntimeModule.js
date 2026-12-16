// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: initAgyAcpRuntimeModule  (minified: ly, daemon.pretty.js:65770)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Agy runtime (`runtime: agy`).** Google Antigravity CLI (`agy acp`) is auto-detected when `agy` is on the daemon's PATH and can be selected for channels, jobs, subconscious partitions, or `ALADUO_DEFAULT_RUNTIME=agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var z6, U6, sO, kSe, Omt, Amt, wSe, AGY_JOBS_SERVER_NAME, B6, AGY_LAZY_JOBS_NOTE, RSe, SSe, Mmt, jmt, initAgyAcpRuntimeModule = N(() => {
    "use strict";
    initChannelConfigFrontmatterModule();
    $r();
    initLogLevelModule();
    initMcpBridgeModule();
    initAladuoMcpServerNameModule();
    tO();
    initAcpProcessConstantsModule();
    P6();
    TS();
    initCliVersionProbeModule();
    initAgentSdkAdapterModule();
    initAgyTelemetryArgsModule();
    vSe();
    kSe = ["read_file", "run_command", "manage_task", "send_message", "invoke_subagent", "write_file", "edit_file", "search_web", "ask_question"], Omt = kSe.filter(toolName => toolName !== "invoke_subagent" && toolName !== "send_message"), Amt = ["read_file", "run_command", "write_file", "edit_file", "search_web"], wSe = "helper.md";
    AGY_JOBS_SERVER_NAME = "aladuo-jobs", B6 = ["ManageJob"], AGY_LAZY_JOBS_NOTE = `On this runtime \`ManageJob\` is loaded lazily: it may not be callable in the first turn after each agy process start (a new session or a resume). If it is missing in such a turn, that is not a fault: it is reachable from the next turn through \`call_mcp_tool\` on the \`${AGY_JOBS_SERVER_NAME}\` server. If it is present, use it.`, RSe = bSe.filter(toolName => !B6.includes(toolName));
    SSe = `mcp_${sl}_`, Mmt = "call_mcp_tool", jmt = {
        [sl]: RSe,
        [AGY_JOBS_SERVER_NAME]: B6
    }
});
