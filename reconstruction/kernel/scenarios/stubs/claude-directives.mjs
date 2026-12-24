#!/usr/bin/env node
// Scripted stand-in for the Claude Code executable (scenarios 40-49). It speaks
// the stream-json protocol on stdin/stdout, reaches nothing but its parent, and
// appends what it was started with and every line it received to $HOME/stub.jsonl.
// What it does is written as directives anywhere in the text it is given (system
// prompt or user message):
//   STUB_FAIL            the result is an error
//   STUB_DIE             exits before answering the first turn
//   STUB_CRASH           starts the turn, then exits
//   STUB_SLOW=<ms>       answers after that long
//   STUB_HANG            starts the turn and never ends it; STUB_STALL: never even starts it
//   STUB_TOOL={json}END  calls a duoduo tool first: {"server","name","arguments"}
//   STUB_WORK=<ms>       runs one built-in tool call that takes that long, then the
//                        PostToolBatch hook, then answers with what the hook injected
//   STUB_SAY=<word>      the reply text; STUB_SAY_NOTHING: an empty reply
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline";
const argv = process.argv.slice(2);
if (argv.includes("--version") || argv.includes("-v")) { console.log("2.1.354 (Claude Code)"); process.exit(0); }
const LOG = path.join(process.env.HOME ?? "/tmp", "stub.jsonl"), t0 = Date.now(), log = (kind, v) => fs.appendFileSync(LOG, JSON.stringify({ at: Date.now(), pid: process.pid, caller: process.env.ALADUO_CALLER_SESSION ?? null, kind, v }) + "\n");
const arg = (n) => { for (let i = 0; i < argv.length; i++) { if (argv[i] === n) return argv[i + 1]; if (argv[i].startsWith(n + "=")) return argv[i].slice(n.length + 1); } return null; };
const session = arg("--resume") ?? arg("--session-id") ?? crypto.randomUUID(), out = (o) => process.stdout.write(JSON.stringify(o) + "\n"), sleep = (ms) => new Promise(r => setTimeout(r, ms));
log("start", { argv, cwd: process.cwd() });
let system = argv.join("\n"), hooks = {}, turns = Promise.resolve(), n = 0; const waiting = new Map(), usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const ask = (request) => new Promise(r => { const request_id = `stub_${++n}`; waiting.set(request_id, r); out({ type: "control_request", request_id, request }); });
const say = (content) => out({ type: "assistant", session_id: session, parent_tool_use_id: null, uuid: crypto.randomUUID(), message: { id: `msg_${++n}`, type: "message", role: "assistant", model: "stub-model", content, stop_reason: "end_turn", stop_sequence: null, usage } });
const result = (text, bad) => out({ type: "result", subtype: bad ? "error_during_execution" : "success", is_error: !!bad, duration_ms: 1, duration_api_ms: 1, num_turns: 1, result: text, ...(bad ? { errors: [text] } : {}), session_id: session, uuid: crypto.randomUUID(), total_cost_usd: 0, usage, modelUsage: {}, permission_denials: [] });
async function turn(text) {
  const all = system + "\n" + text, has = (d) => new RegExp(`\\b${d}\\b`).test(all), val = (d) => all.match(new RegExp(`\\b${d}=(\\w+)`))?.[1];
  if (has("STUB_DIE")) { process.stderr.write("stub died\n"); process.exit(3); }
  out({ type: "system", subtype: "init", session_id: session, uuid: crypto.randomUUID(), cwd: process.cwd(), model: "stub-model", tools: [], mcp_servers: [], permissionMode: "bypassPermissions", slash_commands: [], apiKeySource: "ANTHROPIC_API_KEY", output_style: "default" }); // once per turn, as Claude Code does
  if (has("STUB_CRASH")) { say([{ type: "text", text: "half a reply" }]); await sleep(400); process.stderr.write("stub crashed\n"); process.exit(4); }
  if (has("STUB_STALL")) return; if (has("STUB_HANG")) return say([{ type: "text", text: "working" }]);
  for (const m of all.matchAll(/STUB_TOOL=(\{.*?\})END/gs)) {
    const c = JSON.parse(m[1]), server_name = c.server ?? "aladuo";
    await ask({ subtype: "mcp_message", server_name, message: { jsonrpc: "2.0", id: ++n, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "stub", version: "0" } } } });
    await ask({ subtype: "mcp_message", server_name, message: { jsonrpc: "2.0", method: "notifications/initialized" } });
    const list = await ask({ subtype: "mcp_message", server_name, message: { jsonrpc: "2.0", id: ++n, method: "tools/list", params: {} } }); log("tools", (list?.response?.mcp_response?.result?.tools ?? []).map(t => t.name));
    log("tool result", (await ask({ subtype: "mcp_message", server_name, message: { jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name: c.name, arguments: c.arguments } } }))?.response?.mcp_response);
  }
  let extra = "";
  if (val("STUB_WORK")) {
    const id = `toolu_${++n}`; say([{ type: "tool_use", id, name: "Bash", input: { command: "true" } }]); await sleep(+val("STUB_WORK"));
    out({ type: "user", session_id: session, parent_tool_use_id: null, uuid: crypto.randomUUID(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "done" }] } });
    for (const callback_id of (hooks.PostToolBatch ?? []).flatMap(h => h.hookCallbackIds ?? [])) { const r = await ask({ subtype: "hook_callback", callback_id, tool_use_id: id, input: { hook_event_name: "PostToolBatch", session_id: session, transcript_path: "/dev/null", cwd: process.cwd(), tool_calls: [{ tool_name: "Bash", tool_input: { command: "true" }, tool_use_id: id, tool_response: "done" }] } }); log("hook answer", r); extra += JSON.stringify(r?.response ?? ""); }
  }
  if (val("STUB_SLOW")) await sleep(+val("STUB_SLOW"));
  if (has("STUB_FAIL")) return result("stub failure", true);
  const reply = has("STUB_SAY_NOTHING") ? "" : `stub reply ${val("STUB_SAY") ?? "ok"}${extra ? " (injected)" : ""}`; if (reply) say([{ type: "text", text: reply }]); result(reply);
}
readline.createInterface({ input: process.stdin }).on("line", (l) => {
  let m; try { m = JSON.parse(l); } catch { return; } log("in", m);
  if (m.type === "control_response") { waiting.get(m.response?.request_id)?.(m.response); waiting.delete(m.response?.request_id); return; }
  if (m.type === "control_request") {
    const s = m.request?.subtype; if (s === "initialize") { hooks = m.request.hooks ?? {}; system += "\n" + JSON.stringify([m.request.systemPrompt, m.request.appendSystemPrompt]).replace(/\\\\/g, "\\").replace(/\\"/g, '"').replace(/\\n/g, "\n"); }
    out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: s === "initialize" ? { commands: [], models: [], output_style: "default", available_output_styles: [], account: {} } : {} } });
    if (s === "interrupt") result("interrupted", true); return;
  }
  if (m.type === "user") { const c = m.message?.content, text = typeof c === "string" ? c : (c ?? []).map(b => b.text ?? "").join("\n"); turns = turns.then(() => turn(text)).catch(e => log("stub error", String(e.stack))); }
}).on("close", async () => { await turns; process.exit(0); });
