// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: initAgyAcpRuntimeModule  (minified: Py, daemon.pretty.js:66333)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Agy runtime (`runtime: agy`).** Google Antigravity CLI (`agy acp`) is auto-detected when `agy` is on the daemon's PATH and can be selected for channels, jobs, subconscious partitions, or `ALADUO_DEFAULT_RUNTIME=agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var UW, zW, fO, vke, Rht, Iht, _ke, AGY_JOBS_SERVER_NAME, BW, AGY_LAZY_JOBS_NOTE, kke, bke, $ht, Cht, initAgyAcpRuntimeModule = $(() => {
    "use strict";
    initChannelConfigFrontmatterModule();
    er();
    initLogLevelModule();
    initMcpBridgeModule();
    initAladuoMcpServerNameModule();
    $W();
    initAcpProcessConstantsModule();
    initAgentSdkAdapterModule();
    initInterruptMarkerTextModule();
    initAgyTelemetryArgsModule();
    yke();
    initSkipToolModule();
    vke = ["read_file", "run_command", "manage_task", "send_message", "invoke_subagent", "write_file", "edit_file", "search_web", "ask_question"], Rht = vke.filter(toolName => toolName !== "invoke_subagent" && toolName !== "send_message"), Iht = ["read_file", "run_command", "write_file", "edit_file", "search_web"], _ke = "helper.md";
    AGY_JOBS_SERVER_NAME = "aladuo-jobs", BW = ["ManageJob"], AGY_LAZY_JOBS_NOTE = `On this runtime \`ManageJob\` is loaded lazily: it may not be callable in the first turn after each agy process start (a new session or a resume). If it is missing in such a turn, that is not a fault: it is reachable from the next turn through \`call_mcp_tool\` on the \`${AGY_JOBS_SERVER_NAME}\` server. If it is present, use it.`, kke = gke.filter(toolName => !BW.includes(toolName));
    bke = `mcp_${El}_`, $ht = "call_mcp_tool", Cht = {
        [El]: kke,
        [AGY_JOBS_SERVER_NAME]: BW
    }
});
