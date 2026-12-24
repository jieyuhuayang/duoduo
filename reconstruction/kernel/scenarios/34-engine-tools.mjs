// The model calls duoduo's tools through each engine's own route: a skipped
// turn and the note about it in the next one, an attachment, a notification to
// another session, and calls the runtime refuses.
import fs from "node:fs";
import { ENGINES, config, events, install, outbox, records, say, spawnChannel, waitFor } from "./lib/engines.mjs";
import { sleep } from "./lib/daemon.mjs";
import { connect } from "./lib/websocket.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES; await d.start(install(d)); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  fs.writeFileSync(d.work + "/note.txt", "hello file\n"); fs.writeFileSync(d.work + "/pic.png", Buffer.from("89504e470d0a1a0a", "hex"));
  await d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-room", runtime: "void", cwd_abs: d.work, session_key: "scen:room" });
  await d.rpc("sock", "channel.ingress", { session_key: "scen:room", channel_id: "scen-room", source_kind: "scen", text: "x", idempotency_key: "room" });
  await Promise.all(engines.map(async e => {
    await spawnChannel(d, e); const sk = "scen:" + e, st = {}; const state = () => { for (const f of Object.keys(d.files(".aladuo/var/sessions"))) if (/state\.json$/.test(f)) { const j = JSON.parse(fs.readFileSync(d.home + "/" + f, "utf8")); if (j.session_key === sk || JSON.stringify(j).includes(`"scen-${e}"`)) return j; } return {}; };
    const prompts = () => records(d, e).filter(r => r.kind === "in" || r.kind === "frame").map(r => r.v.type === "user" ? r.v.message.content : r.v.method === "turn/start" ? r.v.params.input : r.v.method === "session/prompt" ? r.v.params.prompt : r.v.type === "run" ? r.v.prompt : null).filter(Boolean).map(p => (typeof p === "string" ? p : p.map(b => b.text).join("\n")));
    const call = (n) => records(d, e).filter(r => r.kind === "call " + n).map(r => r.v);
    await say(d, e, "hello"); const rpcPull = { session_key: sk, consumer_id: "c0", wait_ms: 0, return_mask: ["final"], channel_capabilities: { outbound: { accept_mime: ["text/plain"], max_bytes: 1000 } } }; await d.rpc("sock", "channel.pull", rpcPull); await say(d, e, `CALL:QueueOutboundAttachment:{"path":"note.txt"}`); d.expect(`${e}: a pull over /rpc does not register what the channel accepts`, /accepts no files or images/.test(JSON.stringify(call("QueueOutboundAttachment").at(-1))));
    const sub = await connect(d); await sub.rpc("channel.pull", { session_key: sk, consumer_id: "c1", wait_ms: 0, return_mask: ["final"], channel_capabilities: { outbound: { accept_mime: ["text/plain"], max_bytes: 1000 } } }); await sleep(150); d.subs = [...(d.subs ?? []), sub];
    const n0 = outbox(d, sk).length; await say(d, e, `CALL:Skip:{"reason":"nothing-to-say"}`, { ms: 1500 }); st["Skip: tool answer"] = call("Skip"); st["Skip: outbox records added"] = outbox(d, sk).length - n0; await waitFor(() => state().pending_skip_rewind, 2000); st["Skip: pending_skip_rewind"] = state().pending_skip_rewind?.reason ?? null;
    d.expect(`${e}: a skipped turn sends nothing`, outbox(d, sk).length === n0);
    const a = await say(d, e, "after the skip"); st["next turn: answer"] = a?.payload?.text; st["next turn: prompt"] = prompts().at(-1); d.expect(`${e}: the next prompt mentions the skipped turn`, /skip-rewind/.test(prompts().at(-1)));
    const at = (await say(d, e, `CALL:QueueOutboundAttachment:{"path":"note.txt"}`))?.payload; st["attachment: answer"] = { ...at, data: null }; d.expect(`${e}: the file goes out with the answer`, at?.attachments?.length === 1); st["attachment: tool answer"] = call("QueueOutboundAttachment").at(-1);
    await say(d, e, `CALL:QueueOutboundAttachment:{"path":"pic.png"}`); st["attachment of a refused type"] = call("QueueOutboundAttachment").at(-1);
    await say(d, e, `CALL:Notify:{"target_session_key":"scen:room","notify_content":"from-${e}"}`); st["Notify to a void session"] = call("Notify").at(-1);
    await say(d, e, `CALL:Notify:{"target_session_key":"scen:rooom","notify_content":"x"}`); st["Notify to a near miss"] = call("Notify").at(-1);
    await say(d, e, `CALL:Notify:{"target_session_key":"scen:${e}","notify_content":"x"}`); st["Notify to itself"] = call("Notify").at(-1);
    for (const [l, v] of [["without action", {}], ["action archive", { action: "archive" }], ["create without model", { action: "create", id: "x", cron: "@in 9h", instruction: "i", acceptance: "a" }], ["stateless as text", { action: "create", id: "t-" + e, cron: "@in 9h", instruction: "i", acceptance: "a", model: "a/b", stateless: "true", allowedTools: "Bash(git:*),Read" }]]) { await say(d, e, `CALL:ManageJob:${JSON.stringify(v)}`); st["ManageJob " + l] = call("ManageJob").at(-1); }
    await say(d, e, `CALL:RemindDuoduo:{"when":"yesterday","context":"c"}`); st["RemindDuoduo, bad time"] = call("RemindDuoduo").at(-1);
    const mj = (i) => JSON.stringify(call("ManageJob").at(i)), mcp = ["claude", "grok", "agy"].includes(e);
    d.expect(`${e}: a refused type and a message to itself are errors`, /error|refus|not accept|cannot|not /i.test(JSON.stringify([st["attachment of a refused type"], st["Notify to itself"]])) && !/^\{"content":\[\{"type":"text","text":"Sent/.test(JSON.stringify(st["Notify to itself"])));
    d.expect(`${e}: a call without action is stopped ${mcp ? "by the schema" : "in the tool"}`, mcp ? /Input validation error/.test(mj(-4)) : /action is required/.test(mj(-4)) && !/Input validation error/.test(mj(-4)));
    d.expect(`${e}: stateless as text is ${mcp ? "refused" : "accepted"}`, mcp ? /Input validation error/.test(mj(-1)) : /created successfully/.test(mj(-1)));
    d.expect(`${e}: the notification reached the void session`, outbox(d, "scen:room").some(o => JSON.stringify(o.payload).includes(`from-${e}`)));
    st["job file"] = Object.entries(d.files(".aladuo/var/jobs/active", /\.md$/)).filter(([k]) => k.includes("t-" + e)).map(([, v]) => v); st["tool events"] = events(d).filter(x => x.session_key === sk && /^agent\.tool/.test(x.type)).slice(0, 4).map(x => [x.type, x.payload]);
    if (e === "claude") st["Skip hook answer"] = records(d, e).filter(r => r.kind === "hook Skip").map(r => r.v); if (e === "grok") { await say(d, e, "GATES"); const g = Object.fromEntries(records(d, e).filter(r => r.kind.startsWith("gates ")).map(r => [r.kind.slice(6), r.v])); st["tool gate refusals"] = g; d.expect("grok: the gate refuses four of six", ["CreateGoal", "UpdateGoal", "duoduo-body-relay__record", "aladuo__Skip"].every(t => g[t]?.decision === "deny") && g.spawn_subagent?.decision === "continue" && g.read_file?.decision === "continue"); }
    if (e === "grok") st["tool gate answers"] = records(d, e).filter(r => r.kind.startsWith("gate ")).slice(0, 2).map(r => r.v);
    for (const [k, v] of Object.entries(st)) (d.later ??= {})[`${e}: ${k}`] = v;
  }));
  for (const [k, v] of Object.entries(d.later).sort()) d.step(k, v ?? null);
  for (const s of d.subs) s.close();
  d.step("notifications the void session holds", outbox(d, "scen:room").map(o => [o.payload?.text, o.payload?.data]).sort());
}
