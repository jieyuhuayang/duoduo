#!/usr/bin/env node
// Measure the committed index against the text output of binutils. Nothing of
// lib/ is used except to find and verify the binary, so an error in the decoder,
// the constant propagation or the string rules cannot hide itself here.
//   node crosscheck.mjs [--from <install>] [--index <kernel_symbols.json>] [--list]
// It measures, over every indexed instance (not a sample):
//   calls     every direct or GOT-indirect call or tail jump to an indexed function
//             has an edge; every edge in `calls` has such an instruction or reference
//   literals  every `lea` of a readable constant is in the function's strings, or is
//             listed as unresolved; the length of a string is an immediate of the function;
//             every string of kind arg, store, ret has such a `lea`
//   inline    every readable immediate or 16-byte constant is part of one of its strings
// Exit 0 within LIMITS, 1 outside, 3 without binutils.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { locate, defaultWhere, MAPS } from "./lib/release.mjs";

// share of the checked items that may fail; false edges and lengths may not
const LIMITS = { missingCalls: 0.01, falseCalls: 0, absentLiterals: 0.001, wrongLengths: 0, strayLiterals: 0, absentInline: 0.005 };
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, list = process.argv.includes("--list");
const file = locate(arg("--from") ?? defaultWhere()).file, indexFile = arg("--index") ?? path.join(MAPS, "kernel_symbols.json");
if (spawnSync("objdump", ["--version"]).error || spawnSync("readelf", ["--version"]).error) { console.log("crosscheck: objdump or readelf not installed"); process.exit(3); }
const F = JSON.parse(fs.readFileSync(indexFile, "utf8")).functions, bin = fs.readFileSync(file), docs = path.join(path.dirname(indexFile), "documents");
const run = (...a) => spawnSync("readelf", [...a, file], { encoding: "latin1", maxBuffer: 1 << 29 }).stdout.split("\n");

const sec = {}; for (const l of run("-SW")) { const m = /^\s*\[\s*\d+\] (\.\S+)\s+\S+\s+([0-9a-f]{16}) ([0-9a-f]+) ([0-9a-f]+)/.exec(l); if (m) sec[m[1]] = { a: parseInt(m[2], 16), o: parseInt(m[3], 16), n: parseInt(m[4], 16) }; }
const within = (s, v) => v >= sec[s].a && v < sec[s].a + sec[s].n, RO = sec[".rodata"], bytes = (v, n) => bin.subarray(v - RO.a + RO.o, v - RO.a + RO.o + n);
const rel = new Map(); for (const l of run("-rW")) { const p = l.trim().split(/\s+/); if (p[2] === "R_X86_64_RELATIVE") rel.set(parseInt(p[0], 16), parseInt(p[3], 16)); }

const at = new Map(), size = new Map(); // address -> index names; address -> size
for (const [k, e] of Object.entries(F)) for (const [a, n] of e.at) { const v = parseInt(a, 16); (at.get(v) ?? at.set(v, new Set()).get(v)).add(k); size.set(v, n); }
const code = new Map(), anchors = new Set([...rel.values()].filter(v => within(".rodata", v)));
let cur = null, end = 0;
for await (const l of readline.createInterface({ input: spawn("objdump", ["-d", "--no-show-raw-insn", "-M", "intel", "-j", ".text", file]).stdout })) {
  const ref = /# ([0-9a-f]+)/.exec(l); if (ref) { const v = parseInt(ref[1], 16); if (within(".rodata", v)) anchors.add(v); }
  if (l[0] === "0") { const v = parseInt(l, 16); cur = size.has(v) ? [] : null; if (cur) { code.set(v, cur); end = v + size.get(v); } continue; }
  if (!cur || l[0] !== " ") continue; const t = l.indexOf(":\t"), a = parseInt(l, 16); if (a >= end) { cur = null; continue; } cur.push([a, l.slice(t + 2), ref ? parseInt(ref[1], 16) : null]);
}

const n = { calls: 0, edges: 0, literals: 0, unresolved: 0, lengths: 0, strings: 0, inline: 0 }, bad = { missingCalls: [], falseCalls: [], absentLiterals: [], wrongLengths: [], strayLiterals: [], absentInline: [] };
const heldBy = (keys) => [...keys].flatMap(k => (F[k].strings ?? []).map(([s, h]) => [s.startsWith("@document ") ? (fs.existsSync(path.join(docs, s.slice(10))) ? fs.readFileSync(path.join(docs, s.slice(10)), "utf8").replace(/\n$/, "") : s) : s, h, s.startsWith("@document ")]));
// a format template at an address: its literal text, arguments left out
function template(v) { let o = v - RO.a + RO.o, out = ""; for (let i = 0; i < 4000; i++) { const c = bin[o++]; if (c === 0) return out; let len = c; if (c === 0x80) { len = bin.readUInt16LE(o); o += 2; } else if ((c & 0xf0) === 0xc0) { o += (c & 1) * 4 + ((c >> 1) & 1) * 2 + ((c >> 2) & 1) * 2 + ((c >> 3) & 1) * 2; continue; } else if (c > 0x80) return null; out += bin.toString("utf8", o, o + len); o += len; } return null; }
const literal = (s) => s.replace(/\{\{|\}\}|\{\d*(:…)?\}/g, (m) => (m === "{{" ? "{" : m === "}}" ? "}" : ""));
const WIDTH = { QWORD: 8, DWORD: 4, WORD: 2, BYTE: 1, XMMWORD: 16 }, readable = (b) => b.length >= 4 && b.every(c => c >= 32 && c < 127) && new Set(b).size > 1 && /[A-Za-z_]{3}/.test(b.toString("latin1")) && !/U{3}|uespemos|modnarod|arenegyl|setybdet/.test(b.toString("latin1"));

const used = new Set(); // "function\0string" for each string a `lea` of the function points at
const targets = new Map(); // instance -> addresses it calls or takes
for (const [v, ins] of code) {
  const keys = at.get(v), where = (a) => `0x${a.toString(16)} ${[...keys][0]}`, strs = heldBy(keys), plain = strs.filter(s => s[1] !== "fmt").map(([s, h, d]) => [Buffer.from(s), h, d]), fmts = new Set(strs.filter(s => s[1] === "fmt").map(s => literal(s[0])));
  const open = [...keys].flatMap(k => F[k].unresolved ?? []), all = Buffer.from(strs.map(s => s[0]).join("\0")), to = new Map(); targets.set(v, to);
  const imm = new Set(); for (const [, t] of ins) { const m = /(?:,|^push\s+)0x([0-9a-f]+)$/.exec(t); if (m) imm.add(parseInt(m[1], 16)); }
  const seen = new Set();
  for (const [a, t, ref] of ins) {
    const op = t.split(/\s/)[0], d = /^(?:call|jmp)\s+([0-9a-f]+) </.exec(t); let x = d ? parseInt(d[1], 16) : ref;
    if (x !== null && !d && within(".got", x)) x = op === "call" || op === "jmp" || op === "mov" ? rel.get(x) ?? null : null; else if (!d && op !== "lea") x = null;
    if (x !== null && x !== v && at.has(x)) { const call = op === "call" || op === "jmp"; if (!to.has(x) || call) to.set(x, [a, call]); }
    if (op === "lea" && ref !== null && within(".rodata", ref) && !seen.has(ref)) {
      seen.add(ref); const w = bytes(ref, 400), hit = plain.filter(([s, , doc]) => (doc ? s.subarray(0, 400).equals(w.subarray(0, Math.min(400, s.length))) : bytes(ref, s.length).equals(s)));
      if (hit.length) {
        n.literals++; for (const [s] of hit) for (const k of keys) used.add(k + "\0" + s); const h = hit.filter(([, how]) => how === "arg" || how === "store" || how === "ret"); if (!h.length || h.some(x => x[2])) continue; n.lengths++;
        const ok = h.filter(([s, how]) => (imm.has(s.length) || imm.has(s.length - 1) || imm.has(s.length * 2 + 1)) && !(s.length & 1 && s.length > 32 && anchors.has(ref + (s.length >> 1)) && !anchors.has(ref + s.length)));
        if (!ok.length && !hit.some(([s, how]) => how === "static" && imm.has(s.length * 2 + 1))) bad.wrongLengths.push(`${where(a)}  ${JSON.stringify(h[0][0].toString().slice(0, 100))}`);
      } else {
        const f = template(ref), head = /^[\n\t -~]*/.exec(w.toString("latin1"))[0];
        if (f && fmts.has(f)) n.literals++;
        else if (open.some(u => head.startsWith(u.slice(0, 20)) || f && literal(u).startsWith(f.slice(0, 20)))) { n.literals++; n.unresolved++; }
        else if (head.length >= 4) { n.literals++; if (!(/^<!DOCTYPE html>/.test(head) && strs.some(s => s[2] || s[0].startsWith("@document")))) bad.absentLiterals.push(`${where(a)}  starts ${JSON.stringify(head.slice(0, 60))}`); }
      }
    }
    let b = null; const m = /^(movabs|mov|cmp|xor|sub)\s+(\S+).*,0x([0-9a-f]+)$/.exec(t);
    if (m) { const wd = m[1] === "movabs" ? 8 : WIDTH[/(\w+) PTR/.exec(t)?.[1]] ?? 4; b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt("0x" + m[3])); b = b.subarray(0, wd); }
    else if (ref !== null && within(".rodata", ref) && /XMMWORD PTR/.test(t)) b = bytes(ref, 16);
    if (b) { let k = b.length; while (k && !b[k - 1]) k--; b = b.subarray(0, k); if (readable(b)) { n.inline++; if (!all.includes(b)) bad.absentInline.push(`${where(a)}  ${JSON.stringify(b.toString())}`); } }
  }
}
for (const [k, e] of Object.entries(F)) {
  const last = (x) => x.slice(x.lastIndexOf(" -> ") + 4), have = new Set([k, ...(e.calls ?? []), ...(e.via ?? []).map(last), ...(e.refs ?? []).map(x => x.slice(x.indexOf(" ") + 1)), ...(e.oneOf ?? []).flatMap(x => x.split(" | "))]), reach = new Set();
  for (const [a] of e.at) for (const [x, [pc, call]] of targets.get(parseInt(a, 16)) ?? []) {
    const names = at.get(x); for (const y of names) reach.add(y); if (!call || names.has(k)) continue; n.calls++;
    if (![...names].some(y => have.has(y)) && ![...names].every(y => F[y].type)) bad.missingCalls.push(`0x${pc.toString(16)} ${k} -> ${[...names][0]}`);
  }
  for (const [s, h] of e.strings ?? []) if (/^(arg|store|ret)$/.test(h) && !s.startsWith("@document ")) { n.strings++; if (!used.has(k + "\0" + s)) bad.strayLiterals.push(`${k}  ${JSON.stringify(s.slice(0, 100))} <${h}>`); }
  for (const c of e.calls ?? []) { n.edges++; if (!reach.has(c)) bad.falseCalls.push(`${k} -> ${c}`); }
}
const of = { missingCalls: n.calls, falseCalls: n.edges, absentLiterals: n.literals, wrongLengths: n.lengths, strayLiterals: n.strings, absentInline: n.inline }; let rc = 0;
for (const [k, l] of Object.entries(bad)) { const over = l.length > LIMITS[k] * of[k] || !of[k]; if (over) rc = 1; if (list || over) { console.log(`${over ? "FAIL " : ""}${k}: ${l.length} of ${of[k]}`); for (const x of l.slice(0, list ? Infinity : 15)) console.log("  " + x); } }
console.log(`crosscheck: ${Object.entries(bad).map(([k, l]) => `${k} ${l.length}/${of[k]}`).join(", ")}; ${n.unresolved} literals listed as unresolved`);
process.exit(rc);
