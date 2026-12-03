// The CHANGELOG pairing task of one release, and the check of its answer.
//
// maps/changelog_daemon.json pairs upstream CHANGELOG entries with the symbols
// they describe. changelog_merge.mjs folds one pairing file per release into it,
// but nothing produced that file: the reading was done by hand, and bump.sh never
// printed the step, so v0.8.8, v0.8.9 and v0.8.10 went unpaired. This tool writes
// what the reading needs, from maps a bump already has:
//   - the release's section of CHANGELOG.md, verbatim
//   - the symbols history_daemon.json says were born in the release, and those it
//     says changed in it, each with its subsystem, what it calls, what calls it,
//     and its strings, env vars, RPC methods and log prefixes (xref_daemon.json)
//   - a skeleton pairing file in changelog_merge.mjs's shape, every symbol listed
//     under `unexplained`; the reader moves a symbol into `pairs` (born) or
//     `changedExplained` (changed) when a CHANGELOG bullet describes it
// `check` validates the filled file against the same lists before the merge.
//
// Usage:
//   node changelog_tasks.mjs tasks <history_daemon.json> <xref_daemon.json> <subsys_daemon.json> <CHANGELOG.md> <X.Y.Z> <outdir>
//     -> <outdir>/<X.Y.Z>.md (the task) and <outdir>/<X.Y.Z>.json (the skeleton to fill)
//   node changelog_tasks.mjs check <history_daemon.json> <filled X.Y.Z.json>
//   then: node changelog_merge.mjs <outdir> <rename_daemon.json> maps/changelog_daemon.json --keep maps/changelog_daemon.json
import fs from "node:fs";
import path from "node:path";

const CONFIDENCE = ["high", "medium", "low"];
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

export function releaseLists(history, version) {
  const born = [], changed = [];
  for (const [name, h] of Object.entries(history.symbols ?? {})) {
    if (h.firstSeen === version) born.push(name);
    else if ((h.changedIn ?? []).includes(version)) changed.push(name);
  }
  return { born: born.sort(), changed: changed.sort() };
}

export function changelogSection(text, version) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^## \\[?v?${version.replace(/\./g, "\\.")}\\]?(\\s|$)`).test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join("\n").trim();
}

function describe(name, xref, subsys) {
  const s = xref.symbols?.[name];
  if (!s) return `- \`${name}\`${subsys[name] ? ` [${subsys[name]}]` : ""}`;
  const parts = [];
  const list = (label, xs, n = 8) => { if (xs?.length) parts.push(`${label}: ${xs.slice(0, n).join(", ")}${xs.length > n ? ` (+${xs.length - n})` : ""}`); };
  list("calls", s.refs);
  list("called by", s.refBy);
  list("env", s.env);
  list("rpc/events", s.dotted);
  list("log", s.logPrefixes, 4);
  if (s.strings?.length) list("strings", s.strings.map((x) => JSON.stringify(String(x).slice(0, 80))), 6);
  return `- \`${name}\` (${s.kind}${subsys[name] ? `, ${subsys[name]}` : ""})${parts.length ? "\n  " + parts.join("\n  ") : ""}`;
}

export function buildTask({ history, xref, subsys, changelog, version }) {
  const { born, changed } = releaseLists(history, version);
  const section = changelogSection(changelog, version);
  const md = [
    `# CHANGELOG pairing task: v${version}`,
    "",
    "Read the release's CHANGELOG section below, then every symbol listed after it. Fill the skeleton",
    `\`${version}.json\` next to this file: move a symbol out of \`unexplained\` into \`pairs\` (a symbol born in this`,
    "release) or `changedExplained` (a symbol changed in it) when a CHANGELOG bullet describes what it does, as",
    "`{\"symbol\", \"changelog\", \"confidence\", \"why\"}`:",
    "  - `changelog`: the bullet's text, quoted (trimmed to the sentence that describes the symbol)",
    "  - `confidence`: `high` when the bullet names a literal, flag, env var, RPC method or message the symbol's",
    "    code holds; `medium` when it describes the behaviour without such a token; `low` when it is a guess",
    "  - `why`: one sentence: which token or behaviour ties the two",
    "A symbol no bullet describes stays in `unexplained` (most do: a CHANGELOG describes features, not helpers).",
    "List in `suspectChain` a symbol listed as born whose code you can see existed before (the release chain lost",
    "its older body). Then run `node changelog_tasks.mjs check` and `changelog_merge.mjs --keep`.",
    "",
    "## CHANGELOG",
    "",
    section ?? `(no section for v${version} in CHANGELOG.md: pair nothing, keep every symbol unexplained)`,
    "",
    `## born in v${version} (${born.length})`,
    "",
    ...born.map((n) => describe(n, xref, subsys)),
    "",
    `## changed in v${version} (${changed.length})`,
    "",
    ...changed.map((n) => describe(n, xref, subsys)),
    "",
  ].join("\n");
  const skeleton = { version, pairs: [], changedExplained: [], unexplained: [...born, ...changed].sort(), suspectChain: [] };
  return { md, skeleton, born, changed, hasSection: section !== null };
}

export function checkPairing(history, filled) {
  const problems = [];
  const v = filled.version;
  if (!v) return ["no `version`"];
  const { born, changed } = releaseLists(history, v);
  const B = new Set(born), C = new Set(changed), seen = new Map();
  const note = (s, where) => { if (seen.has(s)) problems.push(`${s}: listed in both ${seen.get(s)} and ${where}`); else seen.set(s, where); };
  for (const [key, set, other] of [["pairs", B, "born"], ["changedExplained", C, "changed"]]) {
    for (const p of filled[key] ?? []) {
      if (!p?.symbol) { problems.push(`${key}: an entry without \`symbol\``); continue; }
      note(p.symbol, key);
      if (!set.has(p.symbol)) problems.push(`${key}: ${p.symbol} was not ${other} in v${v} (history_daemon.json)`);
      if (!CONFIDENCE.includes(p.confidence)) problems.push(`${key}: ${p.symbol}: confidence must be one of ${CONFIDENCE.join(", ")}`);
      if (!p.changelog?.trim()) problems.push(`${key}: ${p.symbol}: empty \`changelog\``);
      if (!p.why?.trim()) problems.push(`${key}: ${p.symbol}: empty \`why\``);
    }
  }
  for (const s of filled.unexplained ?? []) { note(s, "unexplained"); if (!B.has(s) && !C.has(s)) problems.push(`unexplained: ${s} was neither born nor changed in v${v}`); }
  for (const s of [...B, ...C]) if (!seen.has(s)) problems.push(`${s}: missing (put it in ${B.has(s) ? "pairs" : "changedExplained"} or unexplained)`);
  for (const s of filled.suspectChain ?? []) if (!B.has(s)) problems.push(`suspectChain: ${s} was not born in v${v}`);
  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const [CMD, ...a] = process.argv.slice(2);
  const usage = () => {
    console.error("usage: node changelog_tasks.mjs tasks <history_daemon.json> <xref_daemon.json> <subsys_daemon.json> <CHANGELOG.md> <X.Y.Z> <outdir>\n" +
      "       node changelog_tasks.mjs check <history_daemon.json> <filled X.Y.Z.json>");
    process.exit(2);
  };
  if (CMD === "tasks") {
    const [HIST, XREF, SUBSYS, CL, VERSION, OUTDIR] = a;
    if (!OUTDIR) usage();
    const version = VERSION.replace(/^v/, "");
    const res = buildTask({ history: readJson(HIST), xref: readJson(XREF), subsys: fs.existsSync(SUBSYS) ? readJson(SUBSYS) : {},
      changelog: fs.readFileSync(CL, "utf8"), version });
    fs.mkdirSync(OUTDIR, { recursive: true });
    fs.writeFileSync(path.join(OUTDIR, `${version}.md`), res.md);
    const skel = path.join(OUTDIR, `${version}.json`);
    if (fs.existsSync(skel)) console.log(`changelog_tasks: ${skel} exists, left as it is`);
    else fs.writeFileSync(skel, JSON.stringify(res.skeleton, null, 1) + "\n");
    console.log(`changelog_tasks: v${version}: ${res.born.length} born, ${res.changed.length} changed${res.hasSection ? "" : ", NO CHANGELOG section"} -> ${path.join(OUTDIR, `${version}.md`)}`);
  } else if (CMD === "check") {
    const [HIST, FILLED] = a;
    if (!FILLED) usage();
    const problems = checkPairing(readJson(HIST), readJson(FILLED));
    if (problems.length) { console.error(`changelog_tasks check: ${problems.length} problem(s):\n  ${problems.join("\n  ")}`); process.exit(1); }
    const f = readJson(FILLED);
    console.log(`changelog_tasks check: v${f.version} ok: ${(f.pairs ?? []).length} born paired, ${(f.changedExplained ?? []).length} changed paired, ${(f.unexplained ?? []).length} unexplained`);
  } else usage();
}
