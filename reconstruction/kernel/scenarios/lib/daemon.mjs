// A duoduo daemon in an isolated HOME: start, stop, crash and restart it, talk
// to its listeners, look at its files, record what each step returned.
//
// Two implementations run the same steps:
//   new  the Rust kernel, started as the package does (dist/release/daemon.js)
//   old  the last JavaScript daemon (v0.9.1), the shipped file, not instrumented
//
// Isolation: HOME is a fresh short directory (the socket path must stay under
// the 104-byte unix limit), the environment is built from nothing (`env -i`
// style), and the ports are its own. No scenario can reach a model or
// publish anything: PATH holds only links to node, git and sh (an engine CLI or a
// tunnel program installed on the machine is not found), the API key is a dummy,
// and every HTTP proxy variable and the model endpoint point at a closed port.
// The CLI is never used: on macOS its daemon commands act on the real install.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

export const STUBS = path.join(path.dirname(new URL(import.meta.url).pathname), "../stubs"); // stand-ins for other programs
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const releaseOf = (rel) => JSON.parse(fs.readFileSync(path.join(rel, "../../package.json"), "utf8")).version;
export function releaseDir(where) {
  for (const d of [where, path.join(where, "dist/release"), path.join(where, "node_modules/@openduo/duoduo/dist/release")]) if (fs.existsSync(path.join(d, "daemon.js"))) return path.resolve(d);
  throw new Error(`no dist/release/daemon.js under ${where}`);
}

const NOWHERE = "http://127.0.0.1:9"; // the discard port: connections are refused
const running = new Set(); // daemons to kill if this process is stopped half-way
const killAll = () => { for (const d of running) d.destroy(); running.clear(); };
process.on("exit", killAll); for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { killAll(); process.exit(130); });
function which(name) { for (const d of ["/usr/bin", "/bin", "/usr/local/bin", ...(process.env.PATH ?? "").split(":")]) if (d && fs.existsSync(path.join(d, name))) return path.join(d, name); throw new Error(`${name} is not installed`); }

export class Daemon {
  // port and port + 1 belong to this daemon; trace: strace every start; dir: where boot.log, steps and traces go
  constructor({ rel, kind, port, dir, tag, trace = false }) {
    Object.assign(this, { rel, kind, port, dir, trace, version: releaseOf(rel), sparePort: port + 1, starts: 0, helpers: new Set(), lost: [] });
    this.home = `/tmp/dk-${process.pid}-${tag}`; this.work = path.join(this.home, "work"); this.sock = path.join(this.home, ".aladuo/run/daemon.sock");
    fs.rmSync(this.home, { recursive: true, force: true }); fs.mkdirSync(this.work, { recursive: true, mode: 0o700 }); fs.chmodSync(this.home, 0o700); fs.mkdirSync(dir, { recursive: true });
    this.bin = path.join(this.home, "bin"); fs.mkdirSync(this.bin); fs.symlinkSync(process.execPath, path.join(this.bin, "node")); for (const x of ["git", "sh"]) fs.symlinkSync(which(x), path.join(this.bin, x));
    this.steps = []; this.log = path.join(dir, "boot.log");
  }
  environment() {
    return { PATH: this.bin, HOME: this.home, LANG: "C.UTF-8", TZ: "UTC", ALADUO_PORT: String(this.port), ALADUO_BOOTSTRAP_DIR: path.resolve(this.rel, "../../bootstrap"), ALADUO_CLAUDE_AUTH_SOURCE: "anthropic_api_key", ANTHROPIC_API_KEY: "sk-ant-scenario-no-model", ANTHROPIC_BASE_URL: NOWHERE, HTTP_PROXY: NOWHERE, HTTPS_PROXY: NOWHERE, ALL_PROXY: NOWHERE, NO_PROXY: "127.0.0.1,localhost", ALADUO_LOG_LEVEL: "info", ALADUO_WORK_DIR: this.work };
  }
  // may be called again after stop() or crash(), on the same HOME
  async start(env = {}) {
    if (this.proc && !this.dead) throw new Error("start() while the daemon runs");
    let argv = [process.execPath, path.join(this.rel, "daemon.js")]; this.starts++;
    // strace is looked up on this process's PATH: the daemon's own does not have it
    if (this.trace) argv = [which("strace"), "-f", "-qq", "-e", "trace=rename,renameat2,fsync,fdatasync,link,linkat,unlink,unlinkat,flock,openat", "-o", path.join(this.dir, `strace-${this.starts}.txt`), ...argv];
    const fd = fs.openSync(this.log, "a"), proc = spawn(argv[0], argv.slice(1), { cwd: this.work, env: { ...this.environment(), ...env }, stdio: ["ignore", fd, fd], detached: true });
    this.proc = proc; this.dead = false; running.add(this); fs.closeSync(fd);
    this.exited = new Promise(r => { proc.once("error", e => { if (this.proc === proc) this.dead = true; r({ code: null, sig: e.message }); }); proc.once("exit", (code, sig) => { if (this.proc === proc) this.dead = true; r({ code, sig }); }); });
    const until = Date.now() + 40000, said = () => fs.readFileSync(this.log, "utf8").slice(-1500);
    while (Date.now() < until) { if (this.dead) throw new Error(`${this.version} exited while booting:\n${said()}`); if (fs.existsSync(this.sock)) { try { await this.get("/healthz"); return; } catch { /* not listening yet */ } } await sleep(50); }
    throw new Error(`${this.version} did not come up in 40 s:\n${said()}`);
  }
  // to the process group: strace, the launcher, the daemon; only what start() spawned. -> whether any of it was alive
  signal(s) { if (!this.proc?.pid) return false; try { process.kill(-this.proc.pid, s); return true; } catch { return false; } }
  async stop() {
    if (!this.proc) return null; let r;
    if (this.dead) r = await this.exited; else { this.signal("SIGTERM"); r = await Promise.race([this.exited, sleep(10000)]); }
    // the launcher may be gone while the daemon or a child of it is not
    for (let i = 0; i < 20 && this.signal(0); i++) await sleep(100);
    if (this.signal("SIGKILL")) { r ??= { code: null, sig: "SIGKILL after 10 s" }; this.leftover = true; await sleep(200); }
    running.delete(this); return r;
  }
  // SIGKILL, as a crash or a power cut leaves the directories
  async crash() { this.signal("SIGKILL"); await this.exited; await sleep(200); }
  async restart(env) { const r = await this.stop(); await this.start(env); return r; }
  // a process a scenario starts itself, detached: ended with the daemon if the run is stopped half-way
  own(p) { this.helpers.add(p.pid); running.add(this); p.once("exit", () => this.helpers.delete(p.pid)); }
  clean() { fs.rmSync(this.home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  destroy() { this.signal("SIGKILL"); for (const p of this.helpers) try { process.kill(-p, "SIGKILL"); } catch { /* gone */ } try { this.clean(); } catch { /* a dying process still writes */ } }
  request(opts, body) { return new Promise((ok, no) => { const q = http.request({ ...opts, timeout: 20000, agent: false }, (r) => { let t = ""; r.setEncoding("utf8"); r.on("data", d => t += d); r.on("end", () => ok({ status: r.statusCode, type: r.headers["content-type"] ?? null, text: t })); }); q.on("error", no); q.on("timeout", () => q.destroy(new Error("timeout"))); if (body) q.write(body); q.end(); }); }
  get(p, via = "tcp") { return this.request(via === "tcp" ? { host: "127.0.0.1", port: this.port, path: p } : { socketPath: this.sock, path: p }); }
  // JSON-RPC on the read-only TCP port ("tcp") or the full unix socket ("sock")
  async rpc(via, method, params = {}) {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), at = via === "tcp" ? { host: "127.0.0.1", port: this.port } : { socketPath: this.sock };
    try { const r = await this.request({ ...at, path: "/rpc", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } }, body); let j; try { j = JSON.parse(r.text); } catch { return { http: r.status, text: r.text }; } return j.error ? { http: r.status, error: j.error } : { result: j.result }; } catch (e) { this.lost.push(`${method}: ${e.message}`); return { failed: e.message }; }
  }
  // the same where nothing but a result will do: anything else ends the scenario and says what came
  async result(via, method, params) { const r = await this.rpc(via, method, params); if (r.result === undefined) throw new Error(`${method} on ${via} was answered ${JSON.stringify(r).slice(0, 300)}`); return r.result; }
  // files under a directory of HOME; `text` for those matching show. The daemon may be
  // writing: an entry that disappears between listing and reading is left out.
  files(sub = "", show = null) {
    const out = {}, gone = (f) => { try { return f(); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return undefined; throw e; } };
    const walk = (d) => { for (const e of (gone(() => fs.readdirSync(d, { withFileTypes: true })) ?? []).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name), rel = path.relative(this.home, p);
      if (e.name === ".git" && e.isDirectory()) out[rel + "/"] = "git repository";
      else if (e.isDirectory()) { const n = Object.keys(out).length; walk(p); if (Object.keys(out).length === n && fs.existsSync(p)) out[rel + "/"] = "empty"; }
      else { const v = gone(() => (e.isSocket() ? "socket " + (fs.lstatSync(p).mode & 0o777).toString(8) : fs.lstatSync(p) && show?.test(rel) ? fs.readFileSync(p, "utf8") : "file")); if (v !== undefined) out[rel] = v; }
    } };
    walk(path.join(this.home, sub)); return out;
  }
  step(label, value) { this.steps.push([label, value]); }
  // a file map, one file per paragraph, ordered after the random ids are gone
  fileStep(label, map) { this.steps.push([label, Object.entries(map).map(([k, v]) => [this.normal(k), this.normal(v)]).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1)).map(([k, v]) => (/\n/.test(v) ? `${k}:\n${v.trimEnd().split("\n").map(l => "    " + l).join("\n")}` : `${k}: ${v}`)).join("\n") || "(none)"]); }
  // what varies between two runs of one release, replaced by placeholders
  normal(s) {
    return s.replaceAll(this.home, "$HOME").replaceAll(path.resolve(this.rel, "../.."), "$PKG").replaceAll(`:${this.port}`, ":$PORT").replace(new RegExp(`\\b${this.port}\\b`, "g"), "$PORT").replace(new RegExp(`\\b${this.sparePort}\\b`, "g"), "$PORT2")
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<uuid>").replace(/\b(evt|ob|out|rec|msg|wake|run)_[0-9A-Za-z_-]{8,}/g, "$1_<id>")
      .replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:?\d\d)?/g, "<time>").replace(/\d{4}-\d\d-\d\d/g, "<date>").replace(/\b1[6-9]\d{11}(\.\d+)?\b/g, "<ms>").replace(/(\bpid\\?"?[:=] ?)\d+/g, "$1<pid>").replace(/("metric":"\w+_ms","value":)\d+/g, "$1<n>").replace(/("(?:uptime\w*|[a-z_]*duration_ms|elapsed\w*|rss\w*|heap\w*)": ?)[\d.]+/g, "$1<n>").replace(/\b[0-9a-f]{40,64}\b/g, "<hash>");
  }
  write() {
    const t = this.steps.map(([l, v]) => `== ${l}\n${this.normal(typeof v === "string" ? v : JSON.stringify(v, null, 2) ?? "undefined")}\n`).join("\n");
    fs.writeFileSync(path.join(this.dir, "steps.txt"), t); fs.writeFileSync(path.join(this.dir, "steps.json"), JSON.stringify(this.steps, null, 1)); return t;
  }
}
export const logLines = (d) => fs.readFileSync(d.log, "utf8").split("\n").filter(Boolean).map(l => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n");
// RPC method names a release mentions, from the shipped artefacts themselves
export function methodNames(rels) {
  const re = /["'`]((?:system|channel|session|job|usage|spine|memory|notify|wake|skip|tool|dashboard|partition|daemon|config|cadence)\.[a-z_]+(?:\.[a-z_]+)*)["'`]/g, out = new Set();
  for (const r of rels) for (const f of ["daemon.js", "cli.js"]) { const p = path.join(r, f); if (fs.existsSync(p)) for (const m of fs.readFileSync(p, "utf8").matchAll(re)) out.add(m[1]); }
  return out;
}
