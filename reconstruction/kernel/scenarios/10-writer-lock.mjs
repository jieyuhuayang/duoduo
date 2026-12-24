// Who may own a data directory. A second daemon while the first runs, a restart
// after SIGKILL, the lock a killed v0.9 daemon leaves, a lock whose pid is alive, an
// unreadable lock, a socket path that is not a socket, the retired remote listener.
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { run } from "./lib/gateway.mjs";
import { readText, sleep } from "./lib/state.mjs";
import { findBinary } from "../lib/release.mjs";
export default async function (d) {
  const isNew = d.kind === "new", lock = path.join(d.home, ".aladuo/run/locks/daemon-writer.json"), up = (r) => /aladuo daemon started on/.test(r.out);
  const last = (r) => r.out.trim().split("\n").filter(l => /Error|error|lock/.test(l)).slice(0, 2).join("\n") || r.out.trim().split("\n").at(-1);
  const show = (l, r) => d.step(l, up(r) ? "started" : { exit: r.code, says: last(r) }), port = String(d.sparePort);
  // v0.9.1 opens a third listener when all three are set; the kernel must not
  const remote = { ALADUO_DAEMON_HOST: "127.0.0.1", ALADUO_REMOTE_PORT: port, ALADUO_DAEMON_TOKEN: "scenario-token" };
  await d.start(remote); await sleep(500);
  const r3 = await d.request({ host: "127.0.0.1", port: +port, path: "/healthz", headers: { authorization: "Bearer scenario-token" } }).then(r => r.status, e => e.code);
  d.step("the remote listener answers", r3); if (isNew) d.expect("no remote listener", r3 === "ECONNREFUSED");
  if (isNew) { const ino = String(fs.statSync(path.dirname(lock)).ino), pid = JSON.parse(readText(lock)).pid; d.expect("the kernel holds an flock on the directory run/locks", fs.readFileSync("/proc/locks", "utf8").split("\n").some(l => /FLOCK/.test(l) && l.includes(":" + ino + " ") && l.includes(" " + pid + " "))); }
  const before = readText(lock); let r = await run(d, {}); show("a second daemon, same directory and port", r); d.expect("the second daemon is refused", r.code === 1 && !up(r));
  r = await run(d, { ALADUO_PORT: port, ALADUO_DAEMON_SOCKET: path.join(d.home, "other.sock") }); show("a second daemon, own port and own socket", r); d.expect("it is refused too", r.code === 1 && !up(r));
  d.expect("the first daemon still answers", (await d.get("/healthz", "sock")).status === 200); d.expect("and its lock is unchanged", JSON.parse(readText(lock)).pid === JSON.parse(before).pid);
  await d.crash(); d.fileStep("run/ after SIGKILL", Object.fromEntries(Object.entries(d.files(".aladuo/run")).filter(([k]) => /daemon/.test(k))));
  d.expect("lock and socket stay behind", fs.existsSync(lock) && fs.existsSync(d.sock));
  const quick = { until: /aladuo daemon started on/ }; r = await run(d, {}, quick); show("restart on the lock a killed daemon of this version left", r); d.expect("it takes over", up(r));
  const v09 = (o = {}) => { fs.mkdirSync(path.dirname(lock), { recursive: true, mode: 0o700 }); const now = new Date().toISOString(); fs.writeFileSync(lock, JSON.stringify({ runtime_dir: path.join(d.home, ".aladuo"), pid: spawnSync(process.execPath, ["-e", ""]).pid, boot_id: "vm:x", started_at: now, last_heartbeat_at: now, ...o }, null, 2)); };
  if (isNew) {
    const kernel = [findBinary(d.rel).file, "daemon", "--host", "--init", "--package-root", path.resolve(d.rel, "../..")];
    v09(); r = await run(d, {}, { ...quick, argv: kernel }); show("the kernel itself, on the lock of a dead v0.9 daemon", r); d.expect("the kernel does not take over a v0.9 lock", !up(r));
    v09(); r = await run(d, {}, quick); show("the launcher daemon.js, on the same lock", r); d.expect("the launcher removes it first", up(r));
  }
  v09({ pid: process.pid, boot_id: undefined }); r = await run(d, {}, quick); show("a v0.9 lock whose pid is alive", r); d.expect("refused", !up(r));
  v09({ pid: process.pid, boot_id: undefined, last_heartbeat_at: "2020-01-01T00:00:00.000Z" }); r = await run(d, {}, quick); show("the same, last heartbeat in 2020", r); d.expect("only v0.9.1 judges by heartbeat", up(r) === !isNew);
  fs.writeFileSync(lock, "not json"); r = await run(d, {}, quick); show("a lock file that is not JSON", r); d.expect("only v0.9.1 overwrites an unreadable lock", up(r) === !isNew);
  fs.rmSync(lock, { force: true }); fs.rmSync(d.sock, { force: true }); fs.writeFileSync(d.sock, "x"); r = await run(d, {}, quick); show("a regular file at run/daemon.sock", r); d.expect("refused, and the file is kept", !up(r) && readText(d.sock) === "x");
  fs.rmSync(lock, { force: true }); fs.rmSync(d.sock, { force: true });
}
