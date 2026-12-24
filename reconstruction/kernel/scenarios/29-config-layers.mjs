// session.config on the three layers a chat's settings come from: reads, writes,
// refusals and the files left behind.
import fs from "node:fs";
import path from "node:path";
import { Stub } from "./lib/claude-turns.mjs";
export default async function (d) {
  const s = new Stub(d), put = (p, t) => { const f = path.join(d.home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  put("aladuo/config/scen.md", "---\n# a comment the owner wrote\ntime_gap_minutes: 30\nclaude:\n  model: kind-model\n  tools: [WebFetch]\nmy_own_key: kept\n---\n\nKIND BODY\n"); await s.start(); const ch = await s.spawn("cfg"), t = { target: ch.session_key };
  const call = async (label, p) => { const r = await d.rpc("sock", "session.config", p); const v = r.result ?? r; d.step(label, v.config ? { ...v, config: v.config.filter(e => e.source !== "default"), claude_tools: v.claude_tools && { ...v.claude_tools, effective: v.claude_tools.effective?.length, core: v.claude_tools.core?.length } } : v); return r.result; };
  const src = (r, k) => r?.config?.find(e => e.key === k);
  await call("get", { verb: "get", ...t });
  await call("set on the chat", { verb: "set", ...t, set: { time_gap_minutes: "10", "claude.model": "chat-model", disallowedTools: "mcp__x__Y,mcp__z", prompt_mode: "override" } });
  await call("set on the kind", { verb: "set", kind: "scen", set: { "claude.effort": "high", auto_compact_idle_minutes: "45" } });
  await call("set on the host", { verb: "set", global: true, set: { "claude.model": "host-model", "claude.effort": "low", "codex.model": "host-codex" } });
  const got = await call("get after the writes", { verb: "get", ...t }); d.expect("chat over kind over host", src(got, "claude.model")?.value === "chat-model" && src(got, "claude.effort")?.value === "high" && src(got, "time_gap_minutes")?.source === "instance");
  await call("unset on the chat", { verb: "unset", ...t, unset: ["claude.model"] }); d.expect("an unset key falls back one layer", src(await call("get after unset", { verb: "get", ...t }), "claude.model")?.value === "kind-model");
  const no = []; const refuse = async (l, p) => { const r = await call(l, p); no.push([l, !r || r.ok === false]); };
  await refuse("unknown key", { verb: "set", ...t, set: { nonsense: "1" } }); await refuse("bad value", { verb: "set", ...t, set: { time_gap_minutes: "-1" } }); await refuse("a behaviour key on the host layer", { verb: "set", global: true, set: { time_gap_minutes: "5" } }); await refuse("agy with override", { verb: "set", ...t, set: { runtime: "agy" } });
  await refuse("reserved kind", { verb: "set", kind: "runtime", set: { time_gap_minutes: "5" } }); await call("a job as target", { verb: "get", target: "job:none" }); d.expect("each of them is refused", no.every(([, x]) => x)); await call("model profile", { verb: "profile_set", ...t, profile_model: "other-model", profile_max_context_tokens: 100000 }); await call("profiles", { verb: "profile_get", ...t });
  for (const f of ["aladuo/config/scen.md", ".aladuo/var/channels/ch-cfg/descriptor.md", "aladuo/config/runtime.md"]) d.step(f, fs.readFileSync(path.join(d.home, f), "utf8"));
  { const f = fs.readFileSync(path.join(d.home, "aladuo/config/scen.md"), "utf8"); d.expect("an unknown key and the body survive a write, a YAML comment does not", f.includes("my_own_key: kept") && f.includes("KIND BODY") && !f.includes("a comment the owner wrote")); }
  d.step("config events", s.events().filter(e => /config/.test(e.type)).map(e => [e.type, e.payload]));
}
