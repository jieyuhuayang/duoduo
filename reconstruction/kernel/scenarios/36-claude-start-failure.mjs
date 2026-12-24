// Claude Code ends before it has answered anything: a channel session, a job,
// a broken file, and the packaged Claude Code itself when the daemon runs as
// root. What is told to whom, and when the waiting message is delivered.
import fs from "node:fs";
import { config, events, install, outbox, records, say, waitFor } from "./lib/engines.mjs";
import { logLines, sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const env = install(d), isNew = d.kind === "new", exe = d.recdir + "/claude-stub", good = fs.readFileSync(exe); await d.start(env); await sleep(300);
  const dead = () => fs.writeFileSync(exe, "#!/bin/sh\necho x >> " + d.recdir + "/starts\necho cannot start >&2\nexit 3\n"), starts = () => fs.readFileSync(d.recdir + "/starts", "utf8").length / 2;
  const spawn = (key) => d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-" + key, runtime: "claude", cwd_abs: d.work, session_key: "scen:" + key });
  const text = (a) => a?.payload?.text ?? null, complaints = () => logLines(d).split("\n").filter(l => /Unable|exited|error/i.test(l)).length;
  const state = (key) => Object.values(d.files(".aladuo/var/sessions", /state\.json$/)).filter(v => v.startsWith("{")).map(v => JSON.parse(v)).find(s => s.session_key === "scen:" + key), told = (key) => events(d).filter(e => e.session_key === "scen:" + key).map(e => e.type);
  // a channel session: message one, then message two with the executable repaired
  dead(); await spawn("one"); const l0 = complaints(), a = text(await say(d, "one", "one", { ms: 3000 }));
  d.step("a channel message: answer", a); d.step("a channel message: events", told("one")); d.step("a channel message: last_error", state("one")?.last_error ?? null);
  d.expect(isNew ? "the kernel starts Claude once, answers nothing, logs nothing and stores no error" : "v0.9.1 answers with the exit code and stderr", starts() === 1 && (isNew ? a === null && complaints() === l0 && !state("one")?.last_error && !told("one").includes("agent.error") : /exited with code 3\. stderr: cannot start/.test(a) && told("one").includes("agent.error")));
  fs.writeFileSync(exe, good); await sleep(1000); d.expect("a repaired executable alone delivers nothing", !records(d, "claude").some(r => r.v?.type === "user"));
  const b = text(await say(d, "one", "two", { ms: 6000 })); const sent = JSON.stringify(records(d, "claude").filter(r => r.v?.type === "user").map(r => r.v.message.content)); d.step("the next message: sent to claude", JSON.parse(sent)); d.expect(isNew ? "the next message brings the first one along" : "the first message is not sent again", b === "stub reply from claude" && /Event 1.*one.*Event 2.*two/.test(sent) === isNew);
  // a second session: the message is delivered by a restart of the daemon
  dead(); await spawn("two"); await say(d, "two", "kept", { ms: 1500 }); fs.writeFileSync(exe, good); await d.stop(); await d.start(env); await waitFor(() => JSON.stringify(records(d, "claude")).includes('"content":"kept"') || outbox(d, "scen:two").length > 1, 3000); await sleep(300); d.step("after a restart: answers", outbox(d, "scen:two").map(o => o.payload.text.split("\n")[0]).sort());
  if (isNew) d.expect("a restart delivers it", outbox(d, "scen:two").some(o => o.payload.text === "stub reply from claude"));
  // a job
  await say(d, "one", `CALL:ManageJob:${JSON.stringify({ action: "create", id: "go", cron: "@in 1h", instruction: "work", model: "m", acceptance: "done", runtime: "claude" })}`); dead(); fs.writeFileSync(d.home + "/.aladuo/var/jobs/active/now.md", `---\ntype: "job"\ncron: "@in 1s"\ncreated_at: "${new Date(Date.now() - 5000).toISOString()}"\nowner_session: "scen:one"\nruntime: "claude"\nmodel: "m"\nacceptance: "a"\n---\n\ni\n`);
  await d.stop(); await d.start(env); await waitFor(() => events(d).some(e => e.type === "job.fail"), 6000); d.step("a job", events(d).filter(e => /^job:now/.test(e.session_key ?? "")).map(e => [e.type, e.payload])); d.expect("a job reports the failure", events(d).some(e => e.type === "job.fail" && /exited with code 3|Broken pipe/.test(e.payload.error)));
  // a file that is executable but no program
  fs.writeFileSync(exe, "\x7fELFgarbage"); await spawn("broken"); const c = text(await say(d, "broken", "x", { ms: 5000 })); d.step("a broken file: answer", c); d.expect("a broken file is answered", isNew ? /^Claude Code is unavailable/.test(c) : /drain-error/.test(c)); await d.stop();
  // the packaged Claude Code refuses bypassPermissions as root and exits before it talks to any endpoint
  if (process.getuid?.() !== 0) return d.skip("the packaged Claude Code under a daemon that runs as root", "this user is not root"); const env2 = { ...env }; delete env2.CLAUDE_CODE_EXECUTABLE; await d.start(env2); await spawn("root"); const r = text(await say(d, "root", "x", { ms: 5000 })); d.step("the packaged Claude Code as root: answer", r); d.expect(isNew ? "as root the kernel answers nothing" : "as root v0.9.1 answers why", isNew ? r === null && !state("root")?.last_error : /cannot be used with root\/sudo privileges/.test(r));
}
