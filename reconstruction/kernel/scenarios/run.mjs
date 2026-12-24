#!/usr/bin/env node
// Run scenarios against the Rust kernel and, on request, the v0.9.1 JavaScript daemon.
//   node scenarios/run.mjs [--new <install>] [--old <install>] [--kernel-only] [--base <install>]
//                          [--out <dir>] [--jobs <n>] [--strace] [--any] [name...]
// --new: the kernel (default $KERNEL_PKG). --old: v0.9.1 (default $KERNEL_PKG_OLD); every
// scenario then runs on both and the recorded steps are compared. --kernel-only: run the
// kernel only; v0.9.1 is still used by the scenario that upgrades from it.
// --base: another release of the kernel; every scenario runs on both kernels (not on
// v0.9.1) and their steps are compared: what a new kernel release does differently.
// --strace: trace the file system calls of every daemon start. --any: accept a kernel that
// maps/ does not describe. --jobs: scenarios at a time (default $JOBS, else 1.5 per CPU).
//
// Each scenario runs in a process of its own, on ports reserved for it, so several
// runs may share a machine. One line per scenario: ok, skipped or FAIL. A part
// that could not run says so on its line. Exit 1 when a scenario throws, runs out of
// time, asserts nothing, or an assertion fails; a difference between the releases is a
// result, not a failure.
// Output: <out>/<name>/{new,old,base}/{boot.log,steps.txt,steps.json,strace-<n>.txt},
// <out>/<name>/{diff.txt,console.log}, <out>/results.json
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { Daemon, releaseDir } from "./lib/daemon.mjs";
import { locate } from "../lib/release.mjs";

const HERE = path.dirname(new URL(import.meta.url).pathname), LIMIT = 180; // seconds one scenario may take
const held = new Set(); process.on("exit", () => { for (const drop of held) drop(); }); // reserved port files
const seconds = (t) => (Date.now() - t) / 1000;
if (process.argv[2] === "--one") await one(JSON.parse(process.argv[3])); else await main(process.argv.slice(2));

// ---- one scenario, in its own process
async function one({ name, rels, kinds, port, dir, trace }) {
  process.umask(0o022); // file modes are part of what scenarios look at
  const mod = await import(path.join(HERE, name + ".mjs")), result = { name, kinds: {} }, text = {};
  await Promise.all(kinds.map(async (kind, i) => {
    const t = Date.now(), d = new Daemon({ rel: rels[kind], kind: kind === "base" ? "new" : kind, port: port + 2 * i, dir: path.join(dir, kind), tag: kind[0], trace }), failed = [], skipped = []; let checks = 0;
    d.expect = (what, ok) => { checks++; d.step(`expect ${what}`, ok ? "yes" : "NO"); if (!ok) failed.push(what); };
    d.skip = (what, why) => { d.step(`skipped: ${what}`, why); skipped.push(`${what} (${why})`); };
    try { await mod.default(d, { rels }); } catch (e) { failed.push(e.message); console.error(e.stack); }
    try { await d.stop(); } catch (e) { failed.push(e.message); }
    if (d.leftover) failed.push("a process survived SIGTERM and was killed");
    if (!checks && !failed.length && !skipped.length) failed.push("it asserts nothing");
    if (failed.length && d.lost.length) failed.push(`requests without an answer: ${d.lost.join(", ")}`);
    try { text[kind] = d.write(); } finally { d.destroy(); } result.kinds[kind] = { version: d.version, steps: d.steps.length, checks, failed, skipped, seconds: seconds(t) };
  }));
  const other = kinds.find(k => k !== "new");
  if (other) { const o = spawnSync("diff", ["-u", "--label", other, "--label", "new", path.join(dir, other, "steps.txt"), path.join(dir, "new/steps.txt")], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout ?? ""; fs.writeFileSync(path.join(dir, "diff.txt"), o); result.differing = o.split("\n").filter(l => /^[+-](?![+-])/.test(l)).length; }
  fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify(result, null, 1)); process.exit(0);
}

// ---- all of them
async function main(a) {
  const opt = {}, names = [];
  for (let i = 0; i < a.length; i++) if (["--strace", "--any", "--kernel-only"].includes(a[i])) opt[a[i].slice(2)] = true; else if (a[i].startsWith("--")) opt[a[i].slice(2)] = a[++i]; else names.push(a[i]);
  const out = path.resolve(opt.out ?? path.join(HERE, "../.build/scenarios")), rels = { new: releaseDir(opt.new || process.env.KERNEL_PKG || "/tmp/pkg-new") }, old = opt.old || process.env.KERNEL_PKG_OLD;
  if (old && old !== "none") rels.old = releaseDir(old); if (opt.base) rels.base = releaseDir(opt.base); if (!opt.any) try { locate(rels.new); } catch (e) { console.error(e.message); process.exit(1); }
  if (opt.strace && spawnSync("strace", ["-V"]).error) { console.error("--strace: strace is not installed"); process.exit(1); }
  const all = fs.readdirSync(HERE).filter(f => /^\d\d-.*\.mjs$/.test(f)).map(f => f.slice(0, -4)).sort(), unknown = names.filter(n => !all.includes(n));
  if (unknown.length) { console.error(`no such scenario: ${unknown.join(", ")}`); process.exit(2); }
  // the longest first, so that no core is left with a long one at the end
  const LONG = ["47-console", "42-job-control", "44-partitions", "36-silent-failure", "23-engine-failure", "15-delivery", "36-claude-start-failure", "33-engine-refusal", "39-engine-probes", "46-forget", "45-memory-check", "43-cadence", "41-job-lifecycle"], rank = (n) => (LONG.includes(n) ? LONG.indexOf(n) : LONG.length);
  const todo = (names.length ? names : all).sort((x, y) => rank(x) - rank(y)), t0 = Date.now(), results = [], children = new Set();
  const stop = () => { for (const c of children) c.kill("SIGTERM"); }; for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { stop(); setTimeout(() => process.exit(130), 1500); });
  const kinds = rels.base ? ["new", "base"] : rels.old && !opt["kernel-only"] ? ["new", "old"] : ["new"], jobs = Math.max(1, +(opt.jobs || process.env.JOBS || Math.ceil(os.availableParallelism() * 1.5 / kinds.length)));
  const line = (r) => { const ks = Object.entries(r.kinds), failed = ks.flatMap(([k, v]) => v.failed.map(f => (ks.length > 1 ? `${k}: ` : "") + f.split("\n")[0])), skipped = [...new Set(ks.flatMap(([, v]) => v.skipped))], checks = ks.reduce((s, [, v]) => s + v.checks, 0);
    r.verdict = failed.length ? "FAIL" : checks ? "pass" : "skipped"; r.text = [`${checks} assertions`, `${Math.max(...ks.map(([, v]) => v.seconds)).toFixed(1)} s`, ...(r.differing !== undefined ? [`${r.differing} lines differ between the releases`] : []), ...(skipped.length ? [`not run: ${skipped.join("; ")}`] : []), ...(failed.length ? [`failed: ${failed.join("; ")}`] : [])].join(", ");
    console.log(`${{ pass: "ok     ", skipped: "skipped", FAIL: "FAIL   " }[r.verdict]} ${r.name.padEnd(24)} ${r.text}`); };
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async () => {
    for (let name; (name = todo.shift());) {
      const dir = path.join(out, name), t = Date.now(), release = await reserve(4); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const fd = fs.openSync(path.join(dir, "console.log"), "w"), p = spawn(process.execPath, [path.join(HERE, "run.mjs"), "--one", JSON.stringify({ name, rels, kinds, port: release.port, dir, trace: !!opt.strace })], { stdio: ["ignore", fd, fd] }); children.add(p); fs.closeSync(fd);
      let late = false; const timer = setTimeout(() => { late = true; p.kill("SIGTERM"); }, LIMIT * 1000), code = await new Promise(r => p.once("exit", (c, s) => r(c ?? s))); clearTimeout(timer); children.delete(p); release();
      let r; try { r = JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8")); } catch { r = { name, kinds: { new: { steps: 0, checks: 0, skipped: [], seconds: seconds(t), failed: [late ? `not finished after ${LIMIT} s` : `ended with ${code}: ${fs.readFileSync(path.join(dir, "console.log"), "utf8").trim().split("\n").at(-1)}`] } } }; }
      line(r); results.push(r);
    }
  }));
  results.sort((x, y) => (x.name < y.name ? -1 : 1)); fs.writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 1)); const n = (v) => results.filter(r => r.verdict === v).length, parts = results.filter(r => r.verdict === "pass" && Object.values(r.kinds).some(k => k.skipped.length)).length;
  console.log(`${results.length} scenarios on ${kinds.map(k => `v${JSON.parse(fs.readFileSync(path.join(rels[k], "../../package.json"), "utf8")).version}`).join(" and ")}: ${n("pass")} pass, ${n("FAIL")} fail, ${n("skipped")} skipped, ${parts} passed without one of their parts; ${jobs} at a time, ${seconds(t0).toFixed(0)} s; output in ${out}`);
  process.exit(n("FAIL") ? 1 : 0);
}
// `n` consecutive ports from 21300 up that nobody listens on; a file in /tmp keeps other runs off them
async function reserve(n) {
  for (let port = 21300; port < 32000; port += n) {
    const f = `/tmp/dk-port-${port}`; const mine = () => { try { fs.writeFileSync(f, String(process.pid), { flag: "wx" }); return true; } catch { return false; } };
    if (!mine()) { let pid; try { pid = +fs.readFileSync(f, "utf8"); if (pid) process.kill(pid, 0); continue; } catch (e) { if (e.code !== "ESRCH") continue; } try { fs.unlinkSync(f); } catch { continue; } if (!mine()) continue; }
    const drop = () => fs.rmSync(f, { force: true }), free = await Promise.all(Array.from({ length: n }, (_, i) => new Promise(r => { const s = net.createServer().once("error", () => r(false)).listen(port + i, "127.0.0.1", () => s.close(() => r(true))); })));
    if (free.every(Boolean)) { held.add(drop); return Object.assign(() => { held.delete(drop); drop(); }, { port }); } drop();
  }
  throw new Error("no free ports between 21300 and 32000");
}
