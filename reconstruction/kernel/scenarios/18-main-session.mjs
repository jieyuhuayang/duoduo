// The main session: who may set the name, moving it, two holders at boot, the
// notices each side gets, the target name `main`.
import fs from "node:fs"; import path from "node:path";
import { call } from "./lib/gateway.mjs";
import { outbox, readText, sessionDir, sleep } from "./lib/state.mjs";
export default async function (d) {
  await d.start(); await sleep(500); const env = {};
  const sp = (n, o = {}) => call(d, "channel.spawn", { channel_kind: "scen", channel_id: "c-" + n, runtime: "void", cwd_abs: d.work, session_key: "scen:" + n, ...o }, o.display_name ? `channel.spawn with display_name ${o.display_name}` : null), alias = (n, o, l) => call(d, "session.set_alias", { session_key: "scen:" + n, display_name: "main", ...o }, l), said = (n) => outbox(d).filter(r => r.session_key === "scen:" + n).map(r => r.payload.text);
  for (const n of ["a", "b", "c"]) await sp(n); await sp("x", { display_name: "main" }); d.expect("spawn never makes a main session", !fs.existsSync(path.join(d.home, ".aladuo/var/channels/c-x")));
  await call(d, "session.notify", { target: "main", message: "none", source: "t" }, "notify main, no main session");
  let r = await alias("a", {}, "owner sets main"); d.expect("set", r.result?.ok === true); const st = () => JSON.parse(readText(path.join(sessionDir(d, "scen:a"), "state.json"))); d.expect("main_since is written", !!st().main_since);
  r = await alias("b", {}, "a second session, no move"); d.expect("main_held", r.result?.reason === "main_held"); r = await alias("b", { move: true, caller_in_session: true }, "from inside an unknown session"); d.expect("no_caller", r.result?.reason === "no_caller"); r = await alias("b", { move: true, caller_in_session: true, caller_session: "scen:c" }, "from a session that is not main"); d.expect("not_main", r.result?.reason === "not_main");
  r = await alias("b", { move: true, caller_in_session: true, caller_session: "scen:a" }, "main hands it over"); d.expect("moved", r.result?.ok === true); await sleep(200); d.step("notices to the old main", said("a")); d.step("notices to the new main", said("b"));
  await call(d, "session.notify", { target: "main", message: "for main", source: "t" }, "notify main"); await sleep(100); d.expect("it reaches the new main session", said("b").some(t => /for main/.test(t)));
  d.step("session.list main fields", (await d.result("sock", "session.list")).map(s => `${s.session_key} ${s.display_name} ${s.main ?? ""}`).sort());
  await d.stop(); const meta = path.join(sessionDir(d, "scen:c"), "meta.md"); fs.writeFileSync(meta, readText(meta).replace("kind: channel", "kind: channel\ndisplay_name: main")); const nb = said("b").length; await d.start(env); await sleep(600);
  d.step("two holders after a restart", { status: (await d.result("sock", "system.status")).main_session, list: (await d.result("sock", "session.list")).filter(s => s.main).map(s => `${s.session_key} ${s.main}`).sort() });
  d.expect("each holder is told", said("b").length === nb + 1 && said("c").length >= 1); d.step("the notice", said("c").at(-1)); await call(d, "session.notify", { target: "main", message: "x", source: "t" }, "notify main while ambiguous");
}
