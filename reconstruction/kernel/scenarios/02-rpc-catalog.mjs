// Every RPC method name either release mentions, asked once with {} on both
// listeners. "unknown" is JSON-RPC -32601; anything else means the dispatcher
// knows the name. system.shutdown goes last, on the socket.
import { methodNames, sleep } from "./lib.mjs";
import { loadIndex } from "../lib/indexdb.mjs";
export default async function (d, { rels }) {
  const names = methodNames(Object.values(rels)); names.add("dashboard").add("no.such.method");
  const db = loadIndex(); for (const m of Object.keys(JSON.parse(db.stringsOf(db.entry("kernel::rpc::METHODS"))[0][0]))) names.add(m);
  for (const e of Object.values(db.F)) for (const [s] of db.stringsOf(e)) if (/^(system|channel|session|job|usage|spine|memory|notify|wake|skip|tool|dashboard|partition|daemon)\.[a-z_]+(\.[a-z_]+)*$/.test(s)) names.add(s);
  await d.start(); await sleep(1000);
  const say = (r) => (r.failed ? "failed: " + r.failed : r.error ? (r.error.code === -32601 ? "unknown" : `known: ${r.error.code} ${r.error.message}`) : r.http ? `http ${r.http} ${r.text}` : "known: ok"), table = {};
  for (const m of [...names].sort()) { const t = await d.rpc("tcp", m); const s = m === "system.shutdown" ? null : await d.rpc("sock", m); table[m] = `tcp ${say(t)} (http ${t.http ?? 200})  |  sock ${s ? say(s) : "(last)"}`; }
  // names no listener knows are event types and labels that look like methods
  d.step("methods", Object.entries(table).filter(([, v]) => /known:/.test(v.replace(/unknown/g, ""))).map(([k, v]) => `${k.padEnd(26)} ${v}`).join("\n"));
  d.step("not a method on either listener", Object.entries(table).filter(([, v]) => !/known:/.test(v.replace(/unknown/g, "")) && !/last/.test(v)).map(([k]) => k).join("\n"));
  d.step("example of an unknown method", { tcp: await d.rpc("tcp", "no.such.method"), sock: await d.rpc("sock", "no.such.method"), write_on_tcp: await d.rpc("tcp", "session.list") });
  d.step("system.shutdown [sock]", await d.rpc("sock", "system.shutdown")); await Promise.race([d.exited, sleep(8000)]); d.expect("exited after system.shutdown", !!d.dead);
}
