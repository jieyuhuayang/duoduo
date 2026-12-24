// Archiving: refusals, what moves, what the next message finds, what a delivery to
// an archived session gets, the main session, a session whose engine is still up,
// symbolic links inside the session directory.
import fs from "node:fs"; import path from "node:path";
import { call, stamps, stubClaude, stubLog, userTexts } from "./lib/gateway.mjs";
import { outbox, readText, sessionDir, sleep, waitFor } from "./lib/state.mjs";
export default async function (d) {
  const isNew = d.kind === "new", v = path.join(d.home, ".aladuo/var"), env = stubClaude(d), proj = path.join(d.home, "project"); fs.mkdirSync(proj); await d.start(env); await sleep(600);
  const spawn = (n, runtime, o = {}) => call(d, "channel.spawn", { channel_kind: "scen", channel_id: "c-" + n, runtime, cwd_abs: proj, session_key: "scen:" + n, display_name: "Room " + n, ...o }, null), say = (n, text, o = {}) => call(d, "channel.ingress", { session_key: "scen:" + n, channel_id: "c-" + n, source_kind: "scen", text, ...o }, `scen:${n} says ${text}`), arch = (n, l) => call(d, "session.archive", { session_key: "scen:" + n }, l ?? `session.archive scen:${n}`);
  await spawn("a", "claude", { bound_by: "tester", require_mention: false }); await spawn("m", "void"); await spawn("h", "claude");
  await say("a", "hello"); await waitFor(() => outbox(d).some(r => r.session_key === "scen:a")); await sleep(400);
  const desc = path.join(v, "channels/c-a/descriptor.md"), d0 = readText(desc); d.step("descriptor before", d0);
  const st = (await d.result("sock", "system.status")).sessions.find(s => s.session_key === "scen:a")?.status; d.step("actor status of the idle session", st);
  let r = await arch("a", "session.archive of an idle session whose engine process is still running"); d.expect("only v0.9.1 refuses it", !!r.result?.archived === isNew);
  if (!isNew) { await call(d, "channel.command", { session_key: "scen:a", channel_id: "c-a", source_kind: "scen", command: "/cancel" }); await sleep(300); r = await arch("a", "v0.9.1: again after /cancel"); d.expect("/cancel does not end an idle actor", !r.result?.archived); await d.restart(env); await sleep(500); r = await arch("a", "v0.9.1: again after a daemon restart"); }
  d.expect("archived in the end", !!r.result?.archived); const pid = stubLog(d)[0].pid;
  d.expect("the engine process is gone", await waitFor(() => { try { process.kill(pid, 0); return false; } catch { return true; } }, 3000));
  d.fileStep("archived files", stamps(Object.fromEntries(Object.entries(d.files(".aladuo/var")).filter(([k]) => /-archive/.test(k)))));
  d.step("descriptor stays in var/channels", readText(desc) === null ? "moved" : readText(desc) === d0 ? "unchanged" : readText(desc)); d.expect("only v0.10.0 keeps it", (readText(desc) === d0) === isNew);
  d.step("session.list", (await d.result("sock", "session.list")).map(s => s.session_key).sort()); await arch("a", "session.archive again");
  await call(d, "session.notify", { target: "scen:a", message: "late", source: "t", force: true }, "session.notify to the archived session"); await call(d, "session.wake", { session_key: "scen:a", when: "@in 10m", context: "x" }, "session.wake of the archived session");
  const n = stubLog(d).length; r = await say("a", "after the archive"); await sleep(1500);
  const sj = JSON.parse(readText(path.join(sessionDir(d, "scen:a"), "state.json")) ?? "null"); d.step("state.json after the next message", sj && { cwd: sj.cwd, source_channel_id: sj.source_channel_id }); d.step("descriptor after the next message", readText(desc));
  const start = stubLog(d).slice(n).find(x => x.kind === "start")?.v; d.step("engine for the next message", start ? { cwd: start.cwd, resume: start.resume } : "not started");
  if (isNew) { d.expect("the next message starts a new engine session in the same project", start?.cwd === proj && !start.resume); d.expect("meta.md and descriptor keep runtime and project", /runtime: claude/.test(readText(desc)) && readText(desc).includes(proj)); }
  if (!isNew) { await d.restart(env); await sleep(500); } r = await arch("a", "second archive of the same key"); d.expect("the same key can be archived twice", !!r.result?.archived); d.fileStep("session archive directories", Object.fromEntries(Object.entries(d.files(".aladuo/var/sessions-archive", null)).filter(([k]) => /meta\.md$/.test(k)).map(([k, x]) => [stamps(k), x])));
  await call(d, "session.set_alias", { session_key: "scen:m", display_name: "main" }); await sleep(200); r = await arch("m", "session.archive of the main session"); d.expect("only v0.10.0 refuses the main session", (r.result?.reason === "main") === isNew);
  await say("h", "HANG"); await waitFor(() => userTexts(d).some(t => /HANG/.test(t))); r = await arch("h", "session.archive during a turn"); d.expect("refused as active", r.result?.reason === "active");
  // what the link check covers: state.json, not other links in the session directory. The archive is a sibling directory, so ../file changes its target
  for (const n of ["l", "k"]) await spawn(n, "void"); fs.symlinkSync("../DUODUO.md", path.join(sessionDir(d, "scen:l"), "other")); const sf = path.join(sessionDir(d, "scen:k"), "state.json"); fs.renameSync(sf, path.join(v, "sessions/k-state.json")); fs.symlinkSync("../k-state.json", sf);
  r = await arch("l", "a session directory holding a link of its own that breaks when moved"); d.expect("archived all the same", !!r.result?.archived); r = await arch("k", "a session whose state.json is a link that would break when moved"); d.expect("only v0.10.0 checks that link and keeps the original", fs.existsSync(sessionDir(d, "scen:k")) === isNew && !!r.result?.archived !== isNew);
  await arch("none", "session.archive of an unknown key"); await call(d, "session.archive", { session_key: "" }, "session.archive of an empty key");
}
