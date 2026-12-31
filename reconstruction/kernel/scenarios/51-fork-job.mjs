// `fork: true` on ManageJob (v0.10.1): how a job starts with a copy of the
// creating conversation on each engine, and which calls are refused. Also a
// queued file in a turn that ends with Skip, and the retired /loop command.
import { ENGINES, config, events, install, outbox, records, say, spawnChannel, waitFor } from "./lib/engines.mjs";
import { sleep } from "./lib/daemon.mjs";
import { connect } from "./lib/websocket.mjs";
import fs from "node:fs";
export default async function (d) {
  const later = d.kind === "new" && d.version !== "0.10.0", engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES, seen = {}, subs = []; await d.start(install(d)); await sleep(300); config(d, "scen", "---\n" + ENGINES.map(e => `${e}:\n  model: ${e === "pi" ? "stub/one" : "stub-one"}\n`).join("") + "---\n"); fs.writeFileSync(d.work + "/note.txt", "hello");
  const answer = (e, tool) => records(d, e).filter(x => x.kind === "call " + tool).map(x => JSON.stringify(x.v)).at(-1), create = (e, o) => say(d, e, `CALL:ManageJob:${JSON.stringify({ action: "create", instruction: "OWN PART", acceptance: "done", ...o })}`);
  const jobRuns = (e, id) => records(d, e).filter(x => x.kind === "start" && (x.v.env.ALADUO_CALLER_SESSION ?? "").startsWith("job:" + id));
  await Promise.all(engines.map(async e => {
    await spawnChannel(d, e); const sub = await connect(d); subs.push(sub); await sub.rpc("channel.pull", { session_key: "scen:" + e, consumer_id: "c0", wait_ms: 0, return_mask: ["final"], channel_capabilities: { outbound: { accept_mime: ["text/plain"], max_bytes: 1000 } } }); await say(d, e, "hello"); const sk = "scen:" + e, st = seen[e] = {};
    await create(e, { id: `f-${e}`, cron: "once", fork: true }); st.receipt = answer(e, "ManageJob"); await waitFor(() => events(d).some(x => /^job\.(complete|fail)$/.test(x.type) && x.payload?.job_id === `f-${e}`), 8000);
    st.events = events(d).filter(x => (x.session_key ?? "").startsWith(`job:f-${e}`)).map(x => [x.type, x.payload?.error ?? ""]); st.argv = jobRuns(e, `f-${e}`).map(x => x.v.argv); const pids = new Set(jobRuns(e, `f-${e}`).map(x => x.pid));
    st.sent = records(d, e).filter(x => pids.has(x.pid) && /fork|load|resume|start|new|prompt/i.test(x.v?.method ?? x.v?.type ?? "") && x.kind !== "out").map(x => JSON.stringify(x.v).slice(0, 400));
    await create(e, { id: `m-${e}`, cron: "once", fork: true, model: "other" }); st["once fork with a model"] = answer(e, "ManageJob");
    await create(e, { id: `p-${e}`, cron: "0 0 1 1 *", fork: true }); st["fork on a schedule"] = answer(e, "ManageJob");
    const n = outbox(d, sk).length; await say(d, e, `CALL:QueueOutboundAttachment:{"path":"note.txt"} CALL:Skip:{"reason":"r"}`, { ms: 2500 }); st["file queued, then Skip"] = outbox(d, sk).slice(n).map(o => ({ text: o.payload?.text ?? null, attachments: o.payload?.attachments?.length ?? 0 }));
    const ok = (n, v) => (st.checks ??= []).push([`${e}: ${n}`, v]), file = st["file queued, then Skip"];
    if (later) { ok("a once fork without a model is created and completes", /created successfully/.test(st.receipt) && st.events.some(x => x[0] === "job.complete")); ok("a once fork with another model is refused", /runs on its creator's model/.test(st["once fork with a model"])); ok("a fork on a calendar schedule is refused", /needs cron/.test(st["fork on a schedule"])); }
    else ok("up to v0.10.0 there is no fork: a create call without a model is refused", /model is required on create/.test(st.receipt));
    ok(later ? "the queued file is sent although the turn ends with Skip" : "up to v0.10.0 Skip drops the queued file", later ? file.length === 1 && file[0].attachments === 1 && !file[0].text : file.length === 0);
  }));
  for (const e of engines) { const { checks, ...st } = seen[e]; d.step(e, st); for (const [l, v] of checks) d.expect(l, v); }
  await spawnChannel(d, "claude", { channel_id: "scen-loop", session_key: "scen:loop" }); await d.rpc("sock", "channel.ingress", { session_key: "scen:loop", channel_id: "scen-loop", source_kind: "scen", text: "/loop check it" }); const got = await waitFor(() => records(d, "claude").find(x => x.v?.type === "user" && JSON.stringify(x.v).includes("check it")), 4000); const text = JSON.stringify(got?.v.message.content ?? null); d.step("/loop check it: sent to claude", text.slice(0, 300));
  if (later) { const c = jobRuns("claude", "f-claude")[0]?.v.argv ?? []; d.expect("claude: the copy is made with --resume and --fork-session", c.includes("--fork-session") && c.includes("--resume")); }
  d.expect(later ? "/loop is an ordinary message" : "up to v0.10.0 /loop injects a prompt", later ? !/loop orchestration/.test(text) && /loop check it/.test(text) : /loop orchestration/.test(text)); for (const w of subs) w.close();
}
