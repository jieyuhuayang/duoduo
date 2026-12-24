#!/usr/bin/env node
// Check the two hand-written decoders against binutils, over the whole binary:
//   instruction boundaries, branch targets and RIP-relative addresses of
//   lib/x86.mjs against `objdump -d`; lib/demangle.mjs against `nm -C`
//   (bound lifetimes of `for<'a>` types are not rendered and are ignored).
//   node selftest.mjs [--from <install>]     exit 0 pass, 1 fail, 3 no binutils
import { spawn, spawnSync } from "node:child_process";
import readline from "node:readline";
import { locate, defaultWhere } from "./lib/release.mjs";
import { decode } from "./lib/x86.mjs";
import { parseV0, render } from "./lib/demangle.mjs";

const i = process.argv.indexOf("--from"), elf = locate(i > 0 ? process.argv[i + 1] : defaultWhere(), { any: process.argv.includes("--any") });
if (spawnSync("objdump", ["--version"]).error || spawnSync("nm", ["--version"]).error) { console.log("selftest: objdump or nm not installed"); process.exit(3); }

// demangler
const big = { encoding: "utf8", maxBuffer: 1 << 29 };
const raw = spawnSync("nm", [elf.file], big).stdout.trim().split("\n"), dem = spawnSync("nm", ["-C", elf.file], big).stdout.trim().split("\n");
const norm = (s) => s.replace(/ \(?\.llvm\.\d+\)?$|\.llvm\.\d+$/, "").replace(/for<('[a-z0-9_]+(, )?)+> /g, "").replace(/ \+ '[a-z0-9_]+(?=[>,)])/g, "").replace(/'[a-z0-9_]+ /g, "").replace(/'[a-z0-9_]+/g, "'_").replace(/<'_>/g, "").replace(/<'_, /g, "<");
let names = 0, badNames = 0;
raw.forEach((l, k) => { const p = l.split(" "), m = p.at(-1); if (!m.startsWith("_R")) return; names++; const want = dem[k].split(" ").slice(p.length - 1).join(" "), t = parseV0(m), got = t && render(t); if (!got || norm(got) !== norm(want)) { if (badNames++ < 5) console.log(`name ${m.slice(0, 160)}\n  nm   ${want.slice(0, 200)}\n  ours ${got?.slice(0, 200)}`); } });

// decoder: functions are decoded from their start; every boundary must be one of objdump's
const T = elf.byName[".text"], start = new Uint8Array(T.size), done = new Set(); let insns = 0;
for (const s of elf.symbols) if (s.type === 2 && s.addr >= T.addr && s.addr < T.addr + T.size && !done.has(s.addr)) { done.add(s.addr); for (let a = s.addr; a < s.addr + s.size;) { start[a - T.addr] = 1; a += decode(elf.buf, a - T.addr + T.off, a).n; insns++; } }
let extra = insns, badOps = 0, targets = 0;
const p = spawn("objdump", ["-d", "--no-show-raw-insn", "-M", "intel", "-j", ".text", elf.file]);
for await (const l of readline.createInterface({ input: p.stdout })) {
  const m = /^ *([0-9a-f]+):\t\S+ *(.*)$/.exec(l); if (!m) continue; const a = parseInt(m[1], 16); if (!start[a - T.addr]) continue; if (start[a - T.addr] === 1) { extra--; start[a - T.addr] = 2; }
  const rip = /# ([0-9a-f]+)/.exec(m[2]), to = rip ? null : /^([0-9a-f]+) </.exec(m[2]); if (!rip && !to) continue;
  const x = decode(elf.buf, a - T.addr + T.off, a), want = parseInt((rip ?? to)[1], 16); targets++; if ((rip ? x.mem?.va : x.to) !== want) { if (badOps++ < 5) console.log("operand " + l); }
}
const ok = !badNames && !extra && !badOps && insns > 1000;
console.log(`selftest: ${names} names (${badNames} differ from nm), ${insns} instructions (${extra} not at an objdump boundary), ${targets} targets and addresses (${badOps} differ from objdump)`);
process.exit(ok ? 0 : 1);
