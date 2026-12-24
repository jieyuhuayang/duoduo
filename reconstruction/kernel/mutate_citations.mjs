#!/usr/bin/env node
// Mutation test of verify_citations.mjs: a checker that was never seen to fail
// proves nothing. A document is built from the index itself (so there is no
// fixture to maintain per release), must pass, and then every injected error
// must be reported, on its own.
//   node mutate_citations.mjs [--index <kernel_symbols.json>]
import { loadIndex } from "./lib/indexdb.mjs";
import { checkDoc } from "./verify_citations.mjs";

const i = process.argv.indexOf("--index"), db = loadIndex(i > 0 ? process.argv[i + 1] : undefined);
const names = Object.keys(db.F);
const pick = (f, what) => { const r = names.find(f); if (!r) throw new Error("index has no " + what); return r; };
const word = (s) => /^[A-Za-z][A-Za-z _.-]*$/.test(s);
const own = (k) => /^kernel::/.test(k) && db.resolve(k).kind === "function";
const strOf = (k, how, min = 0) => db.stringsOf(db.F[k]).find(([s, h, id]) => !id && h === how && word(s) && s.length >= min)?.[0];
const A = pick(k => own(k) && k.split("::").length > 3 && strOf(k, "arg", 14), "function with an arg string");
const B = pick(k => own(k) && strOf(k, "inline", 5) && k !== A && !db.stringsOf(db.F[k]).some(([s]) => s.includes(strOf(A, "arg", 14))), "function with an inline string");
const C = pick(k => own(k) && strOf(k, "inline?", 5) && !db.stringsOf(db.F[k]).some(([s, h]) => h !== "inline?" && s.startsWith(strOf(k, "inline?", 5))), "function with an inexact string");
const N = pick(k => own(k) && db.F[k].nums?.length, "function with a number");
const P = names.flatMap(k => (own(k) ? db.stringsOf(db.F[k]).filter(([s, h]) => h === "part?" && word(s) && !db.stringsOf(db.F[k]).some(([q, z]) => z !== "part?" && q.startsWith(s))).map(([s]) => [k, s]) : []))[0]; if (!P) throw new Error("index has no fragment");
const T = pick(k => /^<kernel::[\w:]+ as \w+>::\w+$/.test(k), "trait method");
const amb = [...new Set(names.filter(k => k.startsWith("<")).map(k => db.plain(k)))].find(p => db.resolve(p).kind === "ambiguous");
const shortStr = names.flatMap(k => (own(k) ? db.stringsOf(db.F[k]).filter(([s, h, id]) => !id && db.EXACT.has(h) && /^[a-z_]{5,7}$/.test(s) && !db.stringsOf(db.F[k]).some(([q]) => q !== s && q === s.slice(0, -1))).map(([s]) => [k, s]) : []))[0];
const ty = [...db.types][0], file = Object.keys(db.ix.files)[0], num = db.F[N].nums[0];
const D = Object.entries(db.ix.documents).find(([id]) => id === "kernel.rpc.METHODS.json") ?? Object.entries(db.ix.documents)[0], dk = D[1].by[0];
const dtext = db.stringsOf(db.entry(dk)).find(s => s[2] === D[0])[0].split("\n").find(l => l.trim().length > 12).trim().replace(/,$/, "").replace(/`/g, "");
const a = strOf(A, "arg", 14), b = strOf(B, "inline", 5), c = strOf(C, "inline?", 5);

const L = {
  name: `正文 \`${A}\` 与 \`${B}()\`。`, plain: `纯文本 ${A} 也检查。`, trait: `\`${T}\``, type: `类型 \`${ty}\``, module: `模块 \`${A.split("::").slice(0, -1).join("::")}\``, file: `\`kernel:${file}\``,
  str: `\`"${a}"\`（\`${A}\`）`, part: `\`"${a.slice(0, 10)}"\`（\`${A}\`）`, inline: `\`"${b}"\`(\`${B}\`)`, open: `\`"${c}…"\`（\`${C}\`）`, short: `\`"${shortStr[1]}"\`（\`${shortStr[0]}\`）`,
  num: `\`const ${num}\`（\`${N}\`）`, doc: `\`${dtext}\`（\`${dk}\`）`, fence: "```\n" + A + "\n```", table: `| \`${A}\` | \`"${a}"\`（\`${A}\`） |`,
};
const doc = (over = {}) => Object.entries({ ...L, ...over }).map(([, v]) => v).join("\n\n") + "\n";
let bad = 0; const clean = checkDoc(doc(), db);
console.log(`clean document: ${clean.errors.length ? "FAIL " + JSON.stringify(clean.errors) : "pass"} (${JSON.stringify(clean.ok)})`); if (clean.errors.length) bad++;
for (const k of Object.keys(clean.ok)) if (!clean.ok[k]) { console.log(`clean document exercises no ${k}`); bad++; }
const flip = (s) => s.slice(0, -1) + (s.endsWith("x") ? "y" : "x");
const mutants = {
  "unknown function": { name: `\`${flip(A)}\`` }, "unknown name in plain text": { plain: `纯文本 ${flip(A)} 也检查。` }, "unknown name in a fence": { fence: "```\n" + flip(A) + "\n```" }, "unknown name in a table": { table: `| \`${flip(A)}\` | x |` },
  "function moved to another module": { name: `\`${A.replace(/^kernel::\w+/, "kernel::nowhere")}\`` }, "wrong crate": { name: `\`${A.replace(/^kernel/, "console")}\`` }, "crate spelled in full": { name: `\`${A.replace(/^kernel/, "duoduo_kernel")}\`` },
  "path without the crate": { name: `\`${A.split("::").slice(-2).join("::")}\`` }, "string bound to a crate": { str: `\`"${a}"\`（\`kernel\`）` }, "string bound to a module": { str: `\`"${a}"\`（\`${A.split("::").slice(0, 2).join("::")}\`）` }, "fragment of a string": { open: `\`"${P[1]}…"\`（\`${P[0]}\`）` },
  "path with generics": { name: `\`${A}::<T>\`` }, "wrong trait": { trait: `\`${T.replace(/ as (\w+)>/, " as NoSuchTrait>")}\`` },
  "unknown file": { file: "`kernel:src/no_such_file.rs`" }, "file with a line": { file: `\`kernel:${file}:12\`` },
  "string not in the binary": { str: `\`"${flip(a)}"\`（\`${A}\`）` }, "string of another function": { str: `\`"${a}"\`（\`${B}\`）` }, "string bound to an unknown function": { str: `\`"${a}"\`（\`${flip(A)}\`）` },
  "short string cited in part": { short: `\`"${shortStr[1].slice(0, -1)}"\`（\`${shortStr[0]}\`）` }, "inexact string cited as exact": { open: `\`"${c}"\`（\`${C}\`）` }, "one of two strings wrong": { str: `\`"${a}", "${flip(a)}"\`（\`${A}\`）` },
  "wrong number": { num: `\`const 123456000\`（\`${N}\`）` }, "document text changed": { doc: `\`${flip(dtext)}q\`（\`${dk}\`）` }, "document text on another function": { doc: `\`${dtext}\`（\`${B}\`）` }, "code that is neither": { str: `\`if (x) return\`（\`${A}\`）` },
};
if (amb) mutants["ambiguous trait method"] = { trait: `\`${amb}\`` };
for (const [k, o] of Object.entries(mutants)) { const n = checkDoc(doc(o), db).errors.length; if (!n) bad++; console.log(`${n ? "caught  " : "SURVIVED"} ${k}`); }
console.log(`mutation test: ${Object.keys(mutants).length} mutants, ${bad ? bad + " problem(s)" : "all caught"}`);
process.exit(bad ? 1 : 0);
