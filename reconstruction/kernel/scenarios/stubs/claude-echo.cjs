#!/usr/bin/env node
// A scripted stand-in for the Claude Code executable, for scenarios 10-19. It
// speaks the stream-json protocol on stdin/stdout, reaches nothing outside this
// machine, and appends every argv and every line it receives to $HOME/stub.log
// (or $STUB_LOG). What it does with a user message is written in the text:
//   HANG   never answers    SLOW   answers after 1.5 s    other   echoes at once
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
if (process.argv.includes("--version") || process.argv.includes("-v")) { console.log("2.1.354 (Claude Code)"); process.exit(0); }
const LOG = process.env.STUB_LOG ?? path.join(process.env.HOME ?? "/tmp", "stub.log");
const log = (kind, v) => fs.appendFileSync(LOG, JSON.stringify({ kind, pid: process.pid, v }) + "\n");
const arg = (n) => { const eq = process.argv.find(a => a.startsWith(n + "=")); if (eq) return eq.slice(n.length + 1); const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const id = arg("--resume") ?? arg("--session-id") ?? "11111111-2222-4333-8444-" + String(Date.now()).padStart(12, "0").slice(-12);
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
log("start", { argv: process.argv.slice(2), cwd: process.cwd(), caller: process.env.ALADUO_CALLER_SESSION ?? null, resume: arg("--resume") });
const textOf = (c) => (typeof c === "string" ? c : (c ?? []).map(b => b.text ?? "").join("\n"));
function answer(text) {
  const t = "stub: " + text.replace(/<[^>]*>/g, " ").trim().slice(-80), model = "stub-model", usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  out({ type: "assistant", session_id: id, parent_tool_use_id: null, uuid: crypto.randomUUID(), message: { id: "msg_1", type: "message", role: "assistant", model, content: [{ type: "text", text: t }], stop_reason: "end_turn", stop_sequence: null, usage } });
  out({ type: "result", subtype: "success", is_error: false, duration_ms: 1, duration_api_ms: 1, num_turns: 1, result: t, session_id: id, uuid: crypto.randomUUID(), total_cost_usd: 0, usage, modelUsage: {}, permission_denials: [] });
}
let init = false;
readline.createInterface({ input: process.stdin }).on("line", (l) => {
  let m; try { m = JSON.parse(l); } catch { return; } log("in", m);
  if (m.type === "control_request") {
    out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: m.request?.subtype === "initialize" ? { commands: [], models: [], output_style: "default", available_output_styles: [], account: {} } : {} } });
    if (m.request?.subtype === "interrupt") out({ type: "result", subtype: "error_during_execution", is_error: true, duration_ms: 1, duration_api_ms: 1, num_turns: 1, session_id: id, uuid: crypto.randomUUID(), total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 }, modelUsage: {}, permission_denials: [], errors: [] });
    return;
  }
  if (m.type !== "user") return;
  if (!init) { init = true; out({ type: "system", subtype: "init", session_id: id, uuid: crypto.randomUUID(), cwd: process.cwd(), model: "stub-model", tools: [], mcp_servers: [], permissionMode: "default", slash_commands: [], apiKeySource: "ANTHROPIC_API_KEY", output_style: "default" }); }
  const t = textOf(m.message?.content); if (/HANG/.test(t)) return; if (/SLOW/.test(t)) setTimeout(answer, 1500, t); else answer(t);
}).on("close", () => process.exit(0));
