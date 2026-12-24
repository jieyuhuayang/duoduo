// The operator console of the kernel: started through the CLI, without a screen,
// on a real terminal, and against a terminal that answers as kitty does. New in
// v0.10.0, so only the kernel runs it.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { sleep } from "./lib/daemon.mjs";
import { findBinary } from "../lib/release.mjs";
import { brief, events, exists, job, list, put, read, stub, stubEnv, until } from "./lib/jobs.mjs";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==", "base64");
export default async function (d) {
  if (d.kind === "old") return d.skip("the console", "v0.9.1 has none");
  job(d, "nightly", "0 3 * * *", "STUB_SAY=nightly"); await d.start(stubEnv);
  const kernel = findBinary(d.rel).file, env = { PATH: d.bin, HOME: d.home, TZ: "UTC", LANG: "C.UTF-8", TERM: "xterm-256color", ALADUO_PORT: String(d.port) };
  const once = (args, input = "", extra = {}) => { const r = spawnSync(process.execPath, [path.join(d.rel, "cli.js"), ...args], { cwd: d.work, encoding: "utf8", input, timeout: 15000, env: { ...env, ...extra } }); return { status: r.status, stdout: r.stdout, stderr: r.stderr }; };
  const work = "scen:room"; await d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-room", runtime: "claude", cwd_abs: d.work, session_key: work }); await d.rpc("sock", "session.set_alias", { session_key: work, display_name: "room" });
  await d.rpc("sock", "channel.ingress", { session_key: work, channel_id: "scen-room", source_kind: "scen", text: "hello room", idempotency_key: "r1" }); await until("the room's turn", () => events(d).some(e => e.type === "agent.result" && e.session_key === work));
  // messages to the operator
  d.step("cli send outside a session", once(["channel", "cli", "send", "--text", "x"])); const caller = { ALADUO_CALLER_SESSION: work };
  d.step("cli send", once(["channel", "cli", "send", "--text", "PLAIN-MESSAGE"], "", caller)); d.step("cli send with options", once(["channel", "cli", "send", "--text", "Ship it?", "--option", "yes", "--option", "no"], "", caller));
  const box = () => Object.fromEntries(["tmp", "new", "seen", "answered"].map(x => [x, list(d, `.aladuo/var/console-inbox/${x}`).map(f => (({ id, sent_at, ...m }) => m)(JSON.parse(read(d, `.aladuo/var/console-inbox/${x}/${f}`)))).sort((a, b) => (a.text < b.text ? -1 : 1))]));
  d.step("inbox files", box()); d.expect("both wait in new", box().new.length === 2);
  // no screen
  const plain = once(["console", "-n", "ops"], "ping\n"); d.step("piped console", plain); d.expect("a piped console answers one line per turn", /stub reply ok/.test(plain.stdout)); d.step("--help", once(["console", "--help"]).stdout);
  d.step("session the piped console used", (await d.result("sock", "session.list", {})).map(s => `${s.session_key.replace(/:[0-9a-f]{8,}/, ":<dir>")} ${s.display_name ?? ""}`).sort());
  // the console's own session takes no pictures: none at all when piped, text files only with a screen
  const own = put(d, "work/own.png", PNG), attach = `STUB_TOOL=${JSON.stringify({ name: "QueueOutboundAttachment", arguments: { path: own } })}END`, refused = () => stub(d).filter(x => x.kind === "tool result" && x.caller?.startsWith("stdio:")).map(x => x.v?.result?.content?.[0]?.text ?? JSON.stringify(x.v)); once(["console", "-n", "ops"], attach + "\n"); d.step("a picture attached in a piped console's session", refused().at(-1)); d.expect("it is refused", /accepts no files/.test(refused().at(-1)));

  // a terminal with a screen
  if (!spawnSync("tmux", ["-V"]).error) {
    const sock = path.basename(d.home), tm = (...a) => spawnSync("tmux", ["-L", sock, "-f", "/dev/null", ...a], { encoding: "utf8", env: { ...env, PATH: process.env.PATH } }), screen = () => tm("capture-pane", "-p", "-t", "c").stdout ?? "", keys = async (...k) => { tm("send-keys", "-t", "c", ...k); await sleep(500); };
    try {
      tm("new-session", "-d", "-s", "c", "-x", "110", "-y", "34", `cd ${d.work} && env -i ${Object.entries(env).map(([k, v]) => `${k}=${v}`).join(" ")} TMUX=x ${process.execPath} ${path.join(d.rel, "cli.js")} console -n ops`);
      await until("the console's screen", () => /inbox/.test(screen()) || /ops/.test(screen())); await sleep(500); d.step("screen: start", screen());
      d.step("sockets in run/", list(d, ".aladuo/run").filter(f => /^console-/.test(f)).map(f => f.replace(/\d+/g, "<n>")));
      const before = refused().length; await keys("-l", attach); await keys("Enter"); await until("the attachment's answer", () => refused().length > before); await sleep(500); d.step("the same with a screen", refused().at(-1)); d.expect("it is refused there too", /^Error/.test(refused().at(-1)));
      await keys("/"); d.step("screen: / lists the commands", screen()); await keys("Escape"); await keys("C-c");
      for (const c of ["/jobs", "/sessions", "/inbox"]) { await keys("-l", c); await keys("Enter"); d.step(`screen: ${c}`, screen()); if (c === "/jobs") { await keys("Tab"); d.step("screen: /jobs after Tab", screen()); } if (c !== "/inbox") { await keys("Escape"); await keys("C-c"); } }
      await keys("Down"); await keys("Enter"); d.step("screen: an inbox message", screen()); await sleep(300); d.step("inbox files after opening one", box());
      // answer the question, whichever row it was on
      if (!/yes/.test(screen())) { await keys("Escape"); await keys("Up"); await keys("Enter"); }
      await keys("Enter"); await sleep(1500); d.step("inbox files after answering", box()); const back = () => events(d).find(e => e.type === "route.deliver" && e.session_key === work && /console/.test(JSON.stringify(e.payload))); d.step("what the asking session gets", back() ? brief(back()) : "nothing"); d.expect("the answer is moved to answered and returned as a notification", box().answered.length === 1 && !!back());
      // another session on the screen: what is typed goes there as a note from the console, commands of a person's own chat are refused
      await keys("Escape"); await keys("Escape"); await keys("C-c"); await keys("-l", "/sessions"); await keys("Enter"); await keys("-l", "room"); await keys("Enter"); await sleep(600); await keys("-l", "NOTE-FROM-CONSOLE"); await keys("Enter"); await sleep(1200); const typed = events(d).filter(e => /NOTE-FROM-CONSOLE/.test(JSON.stringify(e.payload)) && e.type !== "agent.result"); d.step("a line typed while another session is shown", typed.map(brief).filter(l => /^(route|channel)/.test(l)).join("\n")); d.expect("it is a notification, not a message of the channel's user", typed.some(e => e.type === "route.deliver" && e.session_key === work) && !typed.some(e => e.type === "channel.message"));
      await keys("-l", "/clear"); await keys("Enter"); d.step("screen: /clear for another session", screen()); d.expect("/clear is refused there", /not available for another session/.test(screen())); await keys("C-c");
      const refusedThere = []; for (const c of ["/status", "/loop x", "/debug", "/cancel"]) { await keys("C-u"); await keys("-l", c); await keys("Enter"); if (screen().includes(`${c.split(" ")[0]} is not available for another session`)) refusedThere.push(c); } await keys("C-u"); d.step("also refused for another session", refusedThere.join(", ")); d.expect("commands of a person's own chat are refused, /cancel is not", refusedThere.join() === "/status,/loop x,/debug");
      await keys("-l", "/archive"); await keys("Enter"); d.step("screen: /archive asks", screen().trimEnd().split("\n").slice(-6).join("\n")); await keys("y"); d.step("screen: then asks again", screen().trimEnd().split("\n").slice(-6).join("\n")); await keys("-l", "wrong"); await keys("Enter"); d.step("screen: a wrong answer", screen().trimEnd().split("\n").slice(-6).join("\n")); d.expect("a wrong name archives nothing", /does not match; nothing was archived/.test(screen()) && (await d.result("sock", "session.list", {})).some(x => x.session_key === work)); await keys("Escape"); await keys("C-c");
      await keys("Escape"); await keys("Escape"); await keys("-l", "/quit"); await keys("Enter"); d.step("still running after /quit", tm("has-session", "-t", "c").status === 0); d.step("sockets in run/ after /quit", list(d, ".aladuo/run").filter(f => /^console-/.test(f)).length);
    } finally { tm("kill-server"); }
  } else d.skip("the console on a screen", "tmux is not installed");
  // pictures: the same reply drawn or named, by what the terminal answers
  if (!spawnSync("script", ["--version"]).error) {
    const pic = put(d, "work/pic.png", PNG); await d.rpc("sock", "channel.ingress", { session_key: work, channel_id: "scen-room", source_kind: "scen", text: "look", attachments: [{ path: pic, mime: "image/png" }], idempotency_key: "r3" }); await sleep(900); 
    let nth = 0; const terminal = async (name, graphics, cell = true) => {
      const pid = path.join(d.home, `console-${++nth}.pid`);
      const p = spawn("script", ["-qfec", `stty rows 34 cols 110; cd ${d.work}; echo $$ > ${pid}; exec env -i ${Object.entries(env).map(([k, v]) => `${k}=${v}`).join(" ")} ${kernel} console -n ops`, "/dev/null"], { stdio: ["pipe", "pipe", "ignore"], env: { PATH: process.env.PATH, HOME: d.home, TERM: "xterm-256color", SHELL: "/bin/sh" } }); let out = "", answered = false;
      p.stdout.on("data", (b) => { out += b.toString("latin1"); if (!answered && /\x1b\[(0)?c/.test(out)) { answered = true; p.stdin.write(`\x1b]11;rgb:0000/0000/0000\x1b\\\x1b[1;1R\x1bP>|${name}\x1b\\${graphics ? "\x1b_Gi=31;OK\x1b\\" : ""}${cell ? "\x1b[6;20;10t" : ""}\x1b[?62;22c`); } });
      const asked = () => out.slice(0, 400).replace(/\x1b/g, "ESC"); await sleep(1500); if (!answered) d.step(`${name}: what it asked the terminal`, asked());
      p.stdin.write("/sessions\r"); await sleep(700); p.stdin.write("room"); await sleep(500); p.stdin.write("\r"); await sleep(2500); const s = Buffer.from(out, "latin1").toString("utf8"); p.stdin.end(); const it = +fs.readFileSync(pid, "utf8"); try { process.kill(it, "SIGTERM"); await sleep(300); process.kill(it, "SIGKILL"); } catch { /* gone */ } p.kill("SIGKILL"); // the console itself: script puts it in a session of its own
      return { "asked the terminal": s.slice(0, s.search(/\x1b\[(0)?c/) + 4).replace(/\x1b/g, "ESC"), "picture data sent": (s.match(/\x1b_G[^;]{0,60}a=T[^;]*/g) ?? []).map(x => x.replace(/\x1b/g, "ESC").replace(/i=\d+/, "i=<id>")).slice(0, 2), "the picture line": (s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split(/\r?\n/).filter(l => /pic\.png/.test(l) && !/STUB_TOOL|path/.test(l)).at(-1) ?? "none").trim() };
    };
    const [kitty, xterm, noGraphics, unknown, noCell] = await Promise.all([["kitty(0.40.0)", true], ["xterm(390)", false], ["kitty(0.40.0)", false], ["xterm(390)", true], ["kitty(0.40.0)", true, false]].map(a => terminal(...a)));
    d.step("asked of every terminal", kitty["asked the terminal"]); for (const [k, v] of Object.entries({ kitty, xterm, "kitty that refuses graphics": noGraphics, "another name that accepts graphics": unknown, "kitty that does not report its cell size": noCell })) d.step(k, { "picture data sent": v["picture data sent"], "the picture line": v["the picture line"] });
    d.expect("kitty is sent the picture", kitty["picture data sent"].length > 0); d.expect("no picture without graphics, a known name and a cell size", ![noGraphics, unknown, noCell].some(x => x["picture data sent"].length)); d.step("inbox files after the sender's conversation was on the screen", box()); d.expect("a message shown in its own conversation counts as read", box().new.length === 0); d.expect("xterm gets the file name", xterm["picture data sent"].length === 0 && /pic\.png/.test(xterm["the picture line"]));
  } else d.skip("pictures", "script is not installed");
}
