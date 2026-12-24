// Every RPC method name either release mentions, asked once with {} on both
// listeners. "unknown" is JSON-RPC -32601; anything else means the dispatcher
// knows the name. system.shutdown goes last, on the socket.
import { methodNames, sleep } from "./lib/daemon.mjs";
import { loadIndex } from "../lib/indexdb.mjs";
export default async function (d, { rels }) {
  const names = methodNames(Object.values(rels)); names.add("dashboard").add("no.such.method").add("job.create");
  const db = loadIndex(), listed = Object.keys(JSON.parse(db.stringsOf(db.entry("kernel::rpc::METHODS"))[0][0])).sort(); for (const m of listed) names.add(m);
  for (const e of Object.values(db.F)) for (const [s] of db.stringsOf(e)) if (/^(system|channel|session|job|usage|spine|memory|notify|wake|skip|tool|dashboard|partition|daemon)\.[a-z_]+(\.[a-z_]+)*$/.test(s)) names.add(s);
  await d.start(); await sleep(1000);
  const say = (r) => (r.failed ? "failed: " + r.failed : r.error ? (r.error.code === -32601 ? "unknown" : `known: ${r.error.code} ${r.error.message}`) : r.http ? `http ${r.http} ${r.text}` : "known: ok"), table = {}, known = { tcp: [], sock: ["system.shutdown"] };
  for (const m of [...names].sort()) { const t = await d.rpc("tcp", m); const s = m === "system.shutdown" ? null : await d.rpc("sock", m); if (t.result || t.error?.code !== -32601) known.tcp.push(m); if (s && (s.result || s.error?.code !== -32601)) known.sock.push(m); table[m] = `tcp ${say(t)} (http ${t.http ?? 200})  |  sock ${s ? say(s) : "(last)"}`; }
  // names no listener knows are event types and labels that look like methods
  d.step("methods", Object.entries(table).filter(([, v]) => /known:/.test(v.replace(/unknown/g, ""))).map(([k, v]) => `${k.padEnd(26)} ${v}`).join("\n"));
  d.step("not a method on either listener", Object.entries(table).filter(([, v]) => !/known:/.test(v.replace(/unknown/g, "")) && !/last/.test(v)).map(([k]) => k).join("\n"));
  const isNew = d.kind === "new", added = ["session.interrupt", "session.prompt", "skip.decide"]; known.sock.sort();
  d.expect(isNew ? "the socket knows exactly the 41 methods of the embedded table" : "v0.9.1 knows 39 methods", isNew ? known.sock.join() === listed.join() && listed.length === 41 : known.sock.length === 39);
  d.expect("three methods are new, job.create is gone", added.every(m => known.sock.includes(m) === isNew) && known.sock.includes("job.create") === !isNew);
  d.expect("the TCP port knows seven", known.tcp.join() === "job.list,spine.activity,spine.tail,system.config,system.runtime.info,system.status,usage.get");
  d.step("example of an unknown method", { tcp: await d.rpc("tcp", "no.such.method"), sock: await d.rpc("sock", "no.such.method"), write_on_tcp: await d.rpc("tcp", "session.list") });
  d.step("system.shutdown [sock]", await d.rpc("sock", "system.shutdown")); await Promise.race([d.exited, sleep(8000)]); d.expect("exited after system.shutdown", !!d.dead);
}
