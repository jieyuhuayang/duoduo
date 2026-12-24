#!/usr/bin/env node
// Run scenarios against the Rust kernel and the v0.9.1 JavaScript daemon.
//   node scenarios/run.mjs [--new <install>] [--old <install>] [--out <dir>] [--strace] [--any] [name...]
// Output: <out>/<name>/{new,old}/{boot.log,steps.txt,steps.json}, <out>/<name>/diff.txt
// Without --old (or with --old none) only the kernel runs. Exit 1 when a
// scenario throws or one of its `expect` checks fails; a difference between the
// releases is a result, not a failure.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { Daemon, releaseDir } from "./lib.mjs";
import { locate } from "../lib/release.mjs";

const HERE = path.dirname(new URL(import.meta.url).pathname), a = process.argv.slice(2), opt = {}, names = [];
for (let i = 0; i < a.length; i++) if (a[i] === "--strace" || a[i] === "--any") opt[a[i].slice(2)] = true; else if (a[i].startsWith("--")) opt[a[i].slice(2)] = a[++i]; else names.push(a[i]);
const out = path.resolve(opt.out ?? process.env.OUT ?? path.join(HERE, "..", ".build", "scenarios"));
const rels = { new: releaseDir(opt.new ?? process.env.KERNEL_PKG ?? "/tmp/pkg-new") }; const old = opt.old ?? process.env.KERNEL_PKG_OLD; if (old && old !== "none") rels.old = releaseDir(old);
if (!opt.any) try { locate(rels.new); } catch (e) { console.error(e.message); process.exit(1); } // --any: a release the index does not describe
const all = fs.readdirSync(HERE).filter(f => /^\d\d-.*\.mjs$/.test(f)).map(f => f.slice(0, -4)).sort(); let rc = 0;
for (const name of names.length ? names : all) {
  const mod = await import(path.join(HERE, name + ".mjs")), nn = +name.slice(0, 2), dir = path.join(out, name), text = {}; fs.rmSync(dir, { recursive: true, force: true });
  await Promise.all(Object.entries(rels).map(async ([kind, rel]) => {
    const d = new Daemon({ rel, kind, port: 21300 + nn + (kind === "old" ? 100 : 0), dir: path.join(dir, kind), tag: `${nn}${kind[0]}` }), failed = [];
    d.expect = (what, ok) => { d.step(`expect ${what}`, ok ? "yes" : "NO"); if (!ok) failed.push(what); };
    try { await mod.default(d, { rels, strace: !!opt.strace }); } catch (e) { failed.push(e.message); } finally { await d.stop(); if (d.leftover) failed.push("a process survived SIGTERM and was killed"); text[kind] = d.write(); d.clean(); }
    console.log(`${failed.length ? "FAIL" : "ok  "} ${name} ${kind} v${d.version}  ${d.steps.length} steps${failed.length ? ": " + failed.join("; ") : ""}`); if (failed.length) rc = 1;
  }));
  if (text.old !== undefined) { const p = spawnSync("diff", ["-u", "--label", "old", "--label", "new", path.join(dir, "old/steps.txt"), path.join(dir, "new/steps.txt")], { encoding: "utf8" }); fs.writeFileSync(path.join(dir, "diff.txt"), p.stdout ?? ""); console.log(`     ${path.join(dir, "diff.txt")}: ${(p.stdout ?? "").split("\n").filter(l => /^[+-](?![+-])/.test(l)).length} differing lines`); }
}
process.exit(rc);
