// Every prompt layer filled in, for an ordinary chat, the main session, a chat
// in override mode and a job: the exact system prompt the engine receives. The
// two releases must agree byte for byte (diff.txt), and the layers come in order.
import fs from "node:fs";
import path from "node:path";
import { Stub, until, sleep, textOf } from "./lib/claude-turns.mjs";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "");
export default async function (d) {
  const s = new Stub(d), put = (p, t) => { const f = path.join(d.home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  put("aladuo/config/scen.md", "---\ntime_gap_minutes: 60\n---\n\nKIND PROMPT for {scen}\n"); put("aladuo/config/scen-over.md", "---\nprompt_mode: override\nruntime: claude\n---\n\nOVERRIDE KIND PROMPT\n");
  put("aladuo/memory/CLAUDE.md", "---\ntitle: x\n---\n# Board\n\n<!-- gone -->\n\n- line with [[lesson-a]] link\n- text <!-- kept --> after\n\n@topics/one.md and `@topics/no.md`\n"); put("aladuo/memory/topics/one.md", "---\na: 1\n---\nONE @two.md\n"); put("aladuo/memory/topics/two.md", "TWO @one.md @missing.md @three.bin\n"); put("aladuo/memory/topics/three.bin", "no"); put("aladuo/memory/topics/no.md", "no");
  await s.start(); const plain = await s.spawn("plain"), main = await s.spawn("mainroom"), over = await s.spawn("over", { channel_kind: "scen-over", channel_id: "ch-over" });
  for (const n of ["plain", "mainroom", "over"]) { const f = path.join(d.home, `.aladuo/var/channels/ch-${n}/descriptor.md`); fs.appendFileSync(f, `\nINSTANCE PROMPT of ${n}\n`); }
  d.step("descriptor", fs.readFileSync(path.join(d.home, ".aladuo/var/channels/ch-plain/descriptor.md"), "utf8"));
  const alias = await d.rpc("sock", "session.set_alias", { session_key: main.session_key, target: main.session_key, name: "main", alias: "main", display_name: "main" }); d.step("session.set_alias", alias);
  await Promise.all([s.say(plain, "hi"), s.say(main, "hi"), s.say(over, "hi")]); await until("three turns", () => s.rows("result").length >= 3);
  const job = id => ({ action: "create", id, cron: "once", instruction: `MISSION of ${id}`, model: "claude-stub", acceptance: "a file exists\n" });
  // one after the other: a trigger that arrives during a job scan waits for the next one, up to 60 s later
  let made = 0; for (const j of [job("jobstateful"), { ...job("jobstateless"), stateless: true, prompt_mode: "override" }]) { await s.say(plain, `DO(call ManageJob ${b64(j)}; text made)`); made++; await until(`the turn of ${j.id}`, () => s.runs().filter(r => r.rows[0].env.ALADUO_CALLER_SESSION?.startsWith("job:") && r.rows.some(x => x.ev === "result")).length >= made, 20000); await sleep(400); }
  d.step("ManageJob answers", s.rows("called").map(r => r.answer?.mcp_response?.result ?? r.answer));
  const runs = s.runs().map(r => ({ key: r.rows[0].env.ALADUO_CALLER_SESSION, argv: r.rows[0].argv, init: r.rows.find(x => x.ev === "in" && x.frame.request?.subtype === "initialize")?.frame.request, user: r.rows.filter(x => x.ev === "in" && x.frame.type === "user").map(x => textOf(x.frame)) })).filter(r => r.key).sort((a, b) => (a.key < b.key ? -1 : 1));
  const meta = fs.readFileSync(path.join(d.rel, "../../bootstrap/meta-prompt.md"), "utf8").trim(), member = fs.readFileSync(path.join(d.rel, "../../bootstrap/roles/member.md"), "utf8").trim(), mainRole = fs.readFileSync(path.join(d.rel, "../../bootstrap/roles/main.md"), "utf8").trim();
  const whole = i => i.appendSystemPrompt ?? (Array.isArray(i.systemPrompt) ? i.systemPrompt.join("") : i.systemPrompt); const short = t => t.replace(meta, "<meta-prompt.md>").replace(member, "<roles/member.md>").replace(mainRole, "<roles/main.md>");
  for (const r of runs) { d.step(`${r.key}: how it is passed`, { appendSystemPrompt: r.init.appendSystemPrompt === undefined ? "absent" : "text", systemPrompt: r.init.systemPrompt === undefined ? "absent" : Array.isArray(r.init.systemPrompt) ? "list" : typeof r.init.systemPrompt, snapshot: r.init.systemPromptSnapshot ?? "absent" }); d.step(`${r.key}: system prompt`, short(whole(r.init))); d.step(`${r.key}: first user message`, r.user[0]); d.step(`${r.key}: argv`, [...r.argv].sort()); }
  const order = (t, ...xs) => xs.map(x => t.indexOf(x)).every((v, i, a) => v >= 0 && (i === 0 || v > a[i - 1])); const get = k => short(whole(runs.find(r => r.key.startsWith(k)).init));
  d.expect("chat: identity, role, kind, instance, board, runtime context", order(get("scen:plain"), "<meta-prompt.md>", "<roles/member.md>", "KIND PROMPT", "INSTANCE PROMPT", "# Board", "## Runtime Context")); d.expect("the main session gets the main role", get("scen:mainroom").includes("<roles/main.md>"));
  d.expect("job: identity, board, runtime context, mission", order(get("job:"), "<meta-prompt.md>", "# Board", "## Runtime Context", "## Job Mission"));
  if (d.kind === "new") for (const c of [plain, over]) { const r = (await d.result("sock", "session.prompt", { target: c.session_key })); d.step(`session.prompt ${c.session_key}`, { ...r, layers: r.layers.map(l => ({ ...l, text: short(l.text), shipped: l.shipped && short(l.shipped) })) }); }
}
