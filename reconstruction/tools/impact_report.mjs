// Which statements in the docs a release delta touches, and what in the delta
// no doc covers yet.
//
// After bump.sh the question is no longer "is every claim still true" but
// "which claims rest on code that changed". The docs cite code by real name --
// `real (short)`, `snippet`（`real`）, or a backticked real name -- and
// diff_decls.mjs records, for every changed declaration, its real names on both
// sides and the pretty-bundle lines its readable diff changed. Joining the two
// puts every citation of a changed declaration in one of three tiers:
//
//   1 re-read  a name-bound snippet on a changed line (or at an insertion),
//              or one whose tokens the new version no longer has (in full or
//              at all)
//   2 check    a citation of the whole declaration whose paragraph shares a
//              distinctive token with the change (a string, a property, a name
//              on a changed line), or of a declaration short enough to re-read
//              whole (<= SHORT lines)
//   3 skim     a citation of a long declaration whose paragraph shares nothing
//              distinctive with the change, or a snippet in an unchanged part,
//              or a snippet whose quoted code is in both versions with only its
//              short identifiers spelled differently (respelled: its line
//              changed elsewhere, or it matches several places)
//
// Nothing is dropped: every citation of a changed declaration is listed, and
// the tier only orders the reading.
//
// A fourth list, tier 2c `callee-changed`, holds the citations of a
// declaration that did NOT change but refers directly to one that changed or
// was removed. "Refers to" is the OLD release's call graph:
// maps/xref_<bundle>.json in --maps (`refs`, `refsUnnamed`). "Changed or
// removed" is fp_<bundle>.json `changedOld` plus every old name of a
// declaration diff. Module initialisers are not counted as callees: a
// reference to one only makes sure that module's top-level code has run. Each
// entry names the changed callees and their diffs; `calleeCited` says that
// the paragraph also names one of them, so a tier 1-3 entry may already lead
// a reader there. The list is packed into work groups with the weight of a
// tier-2 entry. A bundle with no xref file in --maps gets no tier 2c, and the
// rest of the report is unchanged.
//
// Only one hop. Replayed on v0.8.3 -> v0.8.4 over the whole old graph
// (unnamed code included), 12 of the 447 unchanged declarations the docs
// name call changed code directly. Following callees transitively gives 20
// without module-initialiser edges and 43 with them, because an initialiser
// reaches every module it imports and so connects otherwise unrelated code to
// a few changed modules. Of the 8 extra declarations without initialiser
// edges, 6 reach the change through a declaration the direct list already
// holds (scanAndSpawnDueJobs -> fireDueWakeRecords ->
// deliverRouteEventToSession), so the claim a reader must check is one tier
// 2c already lists; the other 2 go through unnamed code. What no
// list can see: a claim that cites only a caller two calls away from a
// change, and a claim with no citation at all.
//
// Tier 4 `keyword` is for the case no citation reaches: a changed declaration
// that no doc cites at all, whose behaviour a paragraph nevertheless
// describes while citing something else. At v0.8.4 -> v0.8.5 the one
// first-party change (the job workspace resolver, unnamed until then, which
// started refusing a cwd_rel outside the work dir) had no citation, and the
// paragraph describing the old behaviour cited the job manager's initialiser:
// tiers 1-3 and 2c were all empty. For each uncited change it takes the
// distinctive words of its changed lines and literal delta that look like
// code (snake_case, camelCase, 5+ characters, in at most GENERIC paragraphs,
// not a member of a JavaScript or Node built-in: `startsWith` is not a
// keyword) and its added or removed strings that read like a message, a key
// or a path (8+ characters with a space or punctuation: "number" is a typeof
// result), and lists every paragraph holding one. Only changes first-party
// code reaches count: a real name, or an old short name some named
// declaration refers to (the old xref, module initialisers excluded as in
// tier 2c), so a vendored library's update (the MCP SDK's `sessionId`) does
// not send a reader to every paragraph about sessions. Replayed on v0.8.4 ->
// v0.8.5 it lists the eight paragraphs about cwd_rel, and nothing else.
//
// Also reported: what no doc covers yet (declarations with no old
// counterpart; strings and properties the release added that no doc
// mentions), inferred names that lost their anchor, with the candidates
// anchor_candidates.mjs ranks for each and its decision (`status` accept or
// abstain, `reason`, `score`, `margin`, `round`; the positional pairing's and
// the alignment's suggestions beside it); the plain-text delta (plaintext_delta.mjs) with
// the doc lines that mention each file; and the affected doc sections (`## `
// headings) packed into at most --groups work packages, each section in exactly
// one -- the unit the upgrade workflow hands to one agent.
//
// Usage: node impact_report.mjs --bump <bump.sh OUT> [--old <dir>] [--new <dir>]
//          [--maps <maps dir>] [--old-label <v>] [--new-label <v>] [--groups <K>]
//          [--held <bundle>[=<pretty.js>]]...
//          [--out <impact.json>] [--md <impact.md>] <doc.md...>
// --old/--new: the dirs holding each release's {daemon,cli}.pretty.js (default
// <bump>/pretty_old, <bump>/pretty_new, where bump.sh beautifies a PKG_*).
// --maps: the maps the OLD release was generated from (default ../maps), for
// the inferred names that were not carried across, and xref_<bundle>.json, the
// old call graph tier 2c reads.
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import childProcess from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { namePair, nameBound, codeSpans, fencedRanges, snippetTokens, identRe, looksMangled } from "./anchor_forms.mjs";
import { rankAnchors, describeRanking } from "./anchor_candidates.mjs";
import { skeletonIn } from "./retarget_snippets.mjs";
import { declProfile, compareProfiles, declSpans, loadAcks, checkDocs, ackVersion, relDoc as ackDocKey } from "./doc_acks.mjs";
import { classifyDiff, importAliases } from "./change_kind.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); if (i < 0) return dflt; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const BUMP = opt("--bump");
const OLDD = opt("--old", BUMP && path.join(BUMP, "pretty_old"));
const NEWD = opt("--new", BUMP && path.join(BUMP, "pretty_new"));
const MAPS = opt("--maps", path.join(HERE, "../maps"));
const OLD_LABEL = opt("--old-label", "old"), NEW_LABEL = opt("--new-label", "new");
const K = Math.max(1, Number(opt("--groups", 4)));
const OUT = opt("--out", BUMP && path.join(BUMP, "impact.json"));
const MD = opt("--md", BUMP && path.join(BUMP, "impact.md"));
// the acknowledgement record (doc_acks.mjs): which paragraph was last read
// against which version of its cited code. Absent: no paragraph is acked.
const ACKS = opt("--acks", path.join(MAPS, "doc_acks.json"));
// --held <bundle>[=<pretty.js>], repeatable: a bundle this bump did not run on
// (bump.sh BUNDLES; the daemon, frozen since v0.10.0). It has no diffs, no
// carried map and no tier entries. Without the pretty file its citations are
// still told from the other bundle's, only their acks cannot be checked, and
// they are reported without one.
const HELD = {};
for (let i; (i = argv.indexOf("--held")) >= 0; argv.splice(i, 2)) { const [b, p] = argv[i + 1].split(/=(.*)/s); HELD[b] = p || null; }
const DOCS = argv;
if (!BUMP || !DOCS.length) {
  console.error("usage: node impact_report.mjs --bump <dir> [--old <dir>] [--new <dir>] [--maps <dir>] [--old-label <v>] [--new-label <v>] [--held <bundle>[=<pretty.js>]]... [--groups <K>] [--out <json>] [--md <md>] <doc.md...>");
  process.exit(2);
}
// lines: how far from a changed line a snippet still counts as on it. 0: a
// hunk's range already spans the lines around a pure insertion, and one line of
// slack put unchanged neighbours of a change (the other handlers of an RPC
// switch) in tier 1
const NEAR = 0;
const SHORT = 150;  // lines: a declaration this short is re-read whole
const PLACES = 3;   // a snippet whose best match is on more lines than this has no one location
const rel = (p) => { const r = path.relative(ROOT, path.resolve(p)); return r.startsWith("..") ? path.resolve(p) : r; };
const clip = (s, n = 80) => { const one = s.replace(/\s+/g, " "); return one.length > n ? one.slice(0, n - 1) + "…" : one; };
const readJSON = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : d);
// a bundle this bump leaves alone (--held): NEW is OLD, the committed maps are
// its names on both sides, and one pretty file (when given) is both texts
const newRename = (bundle, d) => readJSON(HELD[bundle] !== undefined ? path.join(MAPS, `rename_${bundle}.json`) : path.join(BUMP, `rename_${bundle}.new.json`), d);

// --- the changed declarations -------------------------------------------------
const changes = [];
for (const bundle of ["daemon", "cli"]) {
  for (const r of readJSON(path.join(BUMP, "diff", bundle, "_index.json"), [])) {
    const names = [...new Set([...r.realOld, ...(r.realByPairing || r.realNew)].filter(Boolean))];
    changes.push({ ...r, bundle, id: `${bundle}:${r.base}`, names, diffPath: r.diff?.file ? rel(path.join(BUMP, "diff", bundle, r.diff.file)) : null });
  }
}
if (!changes.length) console.error(`no declaration diffs under ${BUMP}/diff -- nothing changed, or bump.sh has not run`);
// "bundle:real" -> [{change, side, short, range}]
const byReal = new Map();
const note = (bundle, real, e) => { if (!real) return; const k = `${bundle}:${real}`; if (!byReal.has(k)) byReal.set(k, []); byReal.get(k).push(e); };
for (const c of changes) {
  c.oldNames.forEach((s, i) => note(c.bundle, c.realOld[i], { change: c, side: "old", short: s, range: c.oldRanges?.[s] }));
  c.newNames.forEach((s, i) => note(c.bundle, (c.realByPairing || c.realNew)[i], { change: c, side: "new", short: s, range: c.newRanges?.[s] }));
}
// The doc rule (CLAUDE.md, citation forms): an unprefixed real name is the
// daemon's symbol when the daemon has one by that name, in either release; only
// then the cli's. A name both bundles have (`main`) means the cli's only with
// the `cli:` prefix. Falling back to the cli whenever the daemon's declaration
// did not CHANGE put every bare `main` citation on the cli's changed `main`
// at v0.8.9 (snippets of the daemon's `main` reported "found in neither
// version"). The name set is every real name of the old (--maps) and new
// (carried) rename maps, plus the names of this bump's changed declarations.
const daemonNames = new Set([
  ...Object.values(readJSON(path.join(MAPS, "rename_daemon.json"), {})),
  ...Object.values(newRename("daemon", {})),
  ...changes.filter((c) => c.bundle === "daemon").flatMap((c) => c.names),
]);
const resolve = (qual, real) => byReal.get(`${qual || "daemon"}:${real}`) || (!qual && !daemonNames.has(real) && byReal.get(`cli:${real}`)) || null;

const bundleLines = new Map();
const linesOf = (side, bundle) => {
  const k = side + ":" + bundle;
  if (!bundleLines.has(k)) {
    const p = HELD[bundle] !== undefined ? HELD[bundle] : path.join(side === "old" ? OLDD : NEWD, `${bundle}.pretty.js`);
    bundleLines.set(k, p && fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n") : null);
  }
  return bundleLines.get(k);
};
const hunkRanges = (c, side) => (c.diff?.hunks || []).map((h) => h[side]);
const near = (lines, ranges) => lines.some((l) => ranges.some(([a, b]) => l >= a - NEAR && l <= b + NEAR));

// The tokens that can find a snippet in EITHER release: its string literals and
// identifiers longer than 3 characters. A short or mangled-looking identifier
// (`lyt`, `KSe`, `u0e`) is a short name, which esbuild re-assigns every build:
// the old release has it and the new one does not, so it would make every
// snippet that quotes a callee look weaker in the new version.
const locators = (code) => snippetTokens(code).filter((tk) => !/^[A-Za-z_$][\w$]*$/.test(tk) || (tk.length > 3 && !looksMangled(tk)));

// the lines of [a, b] holding the most of a snippet's locator tokens
function locate(code, lines, [a, b]) {
  const toks = locators(code);
  if (!toks.length || !lines) return null;
  const tests = toks.map((tk) => (/^[A-Za-z_$][\w$]*$/.test(tk) ? ((re) => (s) => re.test(s))(identRe(tk)) : (s) => s.includes(tk)));
  let best = 0, at = [];
  for (let l = a; l <= b; l++) {
    const s = lines[l - 1] ?? "";
    const n = tests.reduce((k, f) => k + (f(s) ? 1 : 0), 0);
    if (n > best) { best = n; at = [l]; } else if (n && n === best) at.push(l);
  }
  return { score: best, of: toks.length, lines: at };
}

// --- the old call graph, for tier 2c --------------------------------------------
// per bundle: the old xref, and the old short names that changed or are gone
const graphs = new Map();
for (const bundle of ["daemon", "cli"]) {
  const xref = readJSON(path.join(MAPS, `xref_${bundle}.json`), null);
  if (!xref?.symbols) continue;
  const gone = new Map(); // old short -> change id or null (removed with no diff)
  for (const s of readJSON(path.join(BUMP, `fp_${bundle}.json`), {}).changedOld || []) gone.set(s, null);
  for (const c of changes) if (c.bundle === bundle) for (const s of c.oldNames) gone.set(s, c);
  // esbuild module initialisers (`var a, b, X = O(() => {`): a reference to one
  // is the call that makes sure that module's top-level code has run, not a
  // use of what it computes
  const inits = new Set();
  for (const l of linesOf("old", bundle) || []) {
    const m = l.match(/^var .*?\b([A-Za-z_$][\w$]*) = [A-Za-z_$][\w$]*\(\(\) => \{$/);
    if (m) inits.add(m[1]);
  }
  graphs.set(bundle, { xref, gone, inits });
}
// what kind of change each declaration diff shows (change_kind.mjs): tier 2c
// weighs a citation less when every callee it reaches changed only by literal
// assignments to members (`s.CLAUDE_CODE_FORK_SUBAGENT = "0"`)
for (const bundle of ["daemon", "cli"]) {
  const mine = changes.filter((c) => c.bundle === bundle && c.diff?.file);
  if (!mine.length) continue;
  const fp = readJSON(path.join(BUMP, `fp_${bundle}.json`), { matched: {}, unmatchedNew: [] });
  const top = new Set([...Object.values(fp.matched || {}).map((m) => m.new).filter((x) => typeof x === "string"), ...(fp.unmatchedNew || [])]);
  for (const p of [path.join(BUMP, `rename_${bundle}.new.json`), path.join(MAPS, `rename_${bundle}.json`)]) for (const r of Object.values(readJSON(p, {}))) top.add(r);
  for (const c of changes) for (const r of c.names) top.add(r);
  const ctx = { top, oldImports: importAliases(linesOf("old", bundle)), newImports: importAliases(linesOf("new", bundle)) };
  for (const c of mine) c.kind = classifyDiff(fs.readFileSync(path.join(BUMP, "diff", bundle, c.diff.file), "utf8"), ctx);
}
const QUIET = new Set(["member-literal-assignments", "none"]);

// a cited real name that did not change, with the changed callees it refers to
function calleeChanged(qual, real) {
  // same rule as resolve(): a bare name the daemon has is never the cli's
  for (const bundle of qual ? [qual] : daemonNames.has(real) ? ["daemon"] : ["daemon", "cli"]) {
    const g = graphs.get(bundle), sym = g?.xref.symbols[real];
    if (!sym) continue;
    if (g.gone.has(sym.mangled)) return null;
    const callee = (name, short) => { const c = g.gone.get(short); return { real: name, short, change: c?.id ?? null, diff: c?.diffPath ?? null, kind: c?.kind?.kind ?? "code" }; };
    const hit = [
      ...(sym.refs || []).map((r) => [r, g.xref.symbols[r]?.mangled]).filter(([, s]) => g.gone.has(s) && !g.inits.has(s)).map(([r, s]) => callee(r, s)),
      ...(sym.refsUnnamed || []).filter((s) => g.gone.has(s) && !g.inits.has(s)).map((s) => callee(null, s)),
    ];
    return hit.length ? { bundle, callees: hit } : null;
  }
  return null;
}

// --- the docs -----------------------------------------------------------------
const WORD = /[A-Za-z_$][A-Za-z0-9_$]{2,}/g;
const docs = DOCS.map((p) => {
  const text = fs.readFileSync(p, "utf8");
  const lines = text.split("\n");
  const offs = []; { let o = 0; for (const l of lines) { offs.push(o); o += l.length + 1; } }
  const lineAt = (off) => { let lo = 0, hi = offs.length - 1, a = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (offs[m] <= off) { a = m; lo = m + 1; } else hi = m - 1; } return a + 1; };
  // headings and paragraphs, outside fences
  const inFence = new Array(lines.length).fill(false);
  for (const [a, b] of fencedRanges(text)) for (let l = lineAt(a); l <= lineAt(b); l++) inFence[l - 1] = true;
  const section = [], sub = [], titles = ["(preamble)"];
  let si = 0, ss = null;
  lines.forEach((l, i) => {
    if (!inFence[i] && /^## /.test(l)) { si = titles.length; titles.push(l.slice(3).trim()); ss = null; }
    else if (!inFence[i] && /^### /.test(l)) ss = l.slice(4).trim();
    section.push(si); sub.push(ss);
  });
  const block = (line) => { // a table row is its own paragraph
    const i = line - 1;
    if (/^\s*\|/.test(lines[i])) return [line, line];
    let a = i, b = i;
    const same = (j) => j >= 0 && j < lines.length && lines[j].trim() !== "" && inFence[j] === inFence[i] && !/^#{1,6} /.test(lines[j]);
    while (same(a - 1)) a--;
    while (same(b + 1)) b++;
    return [a + 1, b + 1];
  };
  return { path: p, rel: rel(p), text, lines, lineAt, section, sub, titles, block };
});

// how many paragraphs a word appears in, to tell a distinctive word from one
// every paragraph uses (runtime, session, model)
const df = new Map();
let paragraphs = 0;
for (const d of docs) {
  for (let l = 1; l <= d.lines.length; l++) {
    const [a] = d.block(l);
    if (a !== l || !d.lines[l - 1].trim()) continue;
    paragraphs++;
    const words = new Set(d.lines.slice(a - 1, d.block(l)[1]).join("\n").match(WORD) || []);
    for (const w of words) df.set(w, (df.get(w) || 0) + 1);
  }
}
const GENERIC = Math.max(15, Math.round(paragraphs * 0.02));
const distinctive = (w) => (df.get(w) || 0) <= GENERIC;

const citations = [], calleeCitations = [];
for (const d of docs) {
  const covered = [];
  const inCovered = (i) => covered.some(([a, b]) => a <= i && i < b);
  const push = (m, form, qual, real, code) => {
    const hits = resolve(qual, real);
    if (!hits) {
      const cc = calleeChanged(qual, real);
      if (!cc) return;
      const line = d.lineAt(m.index);
      calleeCitations.push({ doc: d.rel, line, section: d.section[line - 1], sectionTitle: d.titles[d.section[line - 1]], subsection: d.sub[line - 1],
        form, real: (qual ? qual + ":" : "") + real, code: code ?? null, bundle: cc.bundle, callees: cc.callees, text: d.lines[line - 1].trim().slice(0, 240), d });
      return;
    }
    const line = d.lineAt(m.index);
    citations.push({ doc: d.rel, line, section: d.section[line - 1], sectionTitle: d.titles[d.section[line - 1]], subsection: d.sub[line - 1],
      form, real: (qual ? qual + ":" : "") + real, code: code ?? null, hits, text: d.lines[line - 1].trim().slice(0, 240), d });
  };
  for (const m of d.text.matchAll(nameBound())) { covered.push([m.index, m.index + m[0].length]); push(m, "snippet", m[2], m[3], m[1]); }
  for (const m of d.text.matchAll(namePair())) {
    if (inCovered(m.index)) continue;
    covered.push([m.index, m.index + m[0].length]);
    const q = (d.text.slice(Math.max(0, m.index - 8), m.index).match(/(daemon|cli):`?$/) || [])[1];
    push(m, "pair", q, m[1], null);
  }
  for (const sp of codeSpans(d.text)) {
    if (inCovered(sp.start)) continue;
    const mm = sp.content.trim().match(/^(?:(daemon|cli):)?([A-Za-z_$][A-Za-z0-9_$]*)$/);
    if (mm) push({ index: sp.start }, "mention", mm[1], mm[2], null);
  }
}

// --- tiers --------------------------------------------------------------------
const changeTokens = (c) => new Set([...(c.changedTokens || []), ...c.strAdded, ...c.strRemoved, ...c.propAdded, ...c.propRemoved]);

// per side and bundle: mangled -> real (or null for an unnamed top-level
// declaration), so a declaration profile can tell a named callee from a local;
// old names from --maps, new names from bump.sh's carried rename map
const topLevels = new Map();
function topLevelOf(side, bundle) {
  const k = side + ":" + bundle;
  if (topLevels.has(k)) return topLevels.get(k);
  const ls = linesOf(side, bundle);
  const m = new Map();
  if (ls) {
    for (const [name] of declSpans(ls.join("\n"))) m.set(name, null);
    const rename = side === "old" ? readJSON(path.join(MAPS, `rename_${bundle}.json`), {}) : newRename(bundle, {});
    for (const [short, real] of Object.entries(rename)) if (m.has(short)) m.set(short, real);
  }
  topLevels.set(k, m);
  return m;
}
// unchanged | body-only | changed | null (one side missing): the two profiles
// of a cited real name across a change
const stabilities = new Map();
function stabilityOf(qualReal, change) {
  const k = change.id + ":" + qualReal;
  if (stabilities.has(k)) return stabilities.get(k);
  const real = qualReal.replace(/^(?:daemon|cli):/, "");
  const prof = (side) => {
    const h = (byReal.get(`${change.bundle}:${real}`) || []).find((x) => x.change === change && x.side === side);
    const ls = linesOf(side, change.bundle);
    return h?.range && ls ? declProfile(ls.slice(h.range[0] - 1, h.range[1]).join("\n"), topLevelOf(side, change.bundle)) : null;
  };
  const o = prof("old"), n = prof("new");
  const v = o && n ? compareProfiles(o, n, sharedNames(change.bundle)) : null;
  stabilities.set(k, v);
  return v;
}
// the real names both releases have (old: --maps; new: the carried rename map
// of this bump), so a callee that only one side names does not count as a
// change of the callee set
const shareds = new Map();
function sharedNames(bundle) {
  if (!shareds.has(bundle)) {
    const n = new Set(Object.values(newRename(bundle, {})));
    shareds.set(bundle, new Set(Object.values(readJSON(path.join(MAPS, `rename_${bundle}.json`), {})).filter((r) => n.has(r))));
  }
  return shareds.get(bundle);
}
for (const ct of citations) {
  const { d } = ct;
  const [pa, pb] = d.block(ct.line);
  const para = d.lines.slice(pa - 1, pb).join("\n");
  ct.paragraph = [pa, pb];
  const change = ct.hits[0].change;
  ct.change = change.id;
  // a snippet with no locator token (`if (a !== void 0 && !Ei(a))`) cannot be
  // found, so it is weighed as a citation of the whole declaration
  if (ct.form === "snippet" && locators(ct.code).length) {
    const found = ct.hits.map((h) => ({ h, loc: h.range ? locate(ct.code, linesOf(h.side, change.bundle), h.range) : null }));
    const o = found.find((f) => f.h.side === "old")?.loc, n = found.find((f) => f.h.side === "new")?.loc;
    // only the side(s) with the strongest match say where the snippet is: a
    // one-token match on dozens of old lines must not outvote an exact line
    const top = Math.max(0, ...found.map((f) => f.loc?.score || 0));
    const best = found.filter((f) => top && f.loc?.score === top);
    const onChanged = (sides) => sides.some((f) => near(f.loc.lines, hunkRanges(change, f.h.side)));
    const precise = best.filter((f) => f.loc.lines.length <= PLACES);
    if (best.length) ct.at = best.map((f) => ({ side: f.h.side, lines: f.loc.lines.slice(0, PLACES + 1), tokens: `${f.loc.score}/${f.loc.of}` }));
    if (!top) [ct.tier, ct.why] = [1, "snippet found in neither version"];
    else if (o?.score && (!n || n.score < o.score)) [ct.tier, ct.why] = [1, n?.score ? `the new version has ${n.score} of the ${o.score} tokens the old one had` : "snippet only in the old version"];
    else if (onChanged(precise)) [ct.tier, ct.why] = [1, "snippet on a changed line"];
    else if (onChanged(best)) [ct.tier, ct.why] = [2, `snippet matches ${Math.min(...best.map((f) => f.loc.lines.length))} places, one of them on a changed line`];
    else [ct.tier, ct.why] = [3, "snippet in an unchanged part"];
    // RESPELLED: the quoted code is in the declaration in both releases, with
    // only its short identifiers (locals, re-mangled names) spelled
    // differently. Its line changed elsewhere, or it matches several places;
    // either way the code it quotes did not change, and retarget_snippets.mjs
    // rewrites the spelling. At v0.8.4 such snippets were counted with the
    // real changes in tiers 1 and 2, which a routine's stop rule reads.
    if (ct.tier < 3) {
      const span = (side) => { const h = ct.hits.find((x) => x.side === side); const ls = linesOf(side, change.bundle);
        return h?.range && ls ? ls.slice(h.range[0] - 1, h.range[1]).join("\n") : null; };
      const o = span("old"), n = span("new");
      if (o && n && skeletonIn(ct.code, o) && skeletonIn(ct.code, n))
        [ct.tier, ct.why, ct.respelled] = [3, `quoted code is in both versions, only names in it may differ (was tier ${ct.tier}: ${ct.why})`, true];
    }
  } else {
    const own = new Set(change.names);
    const words = new Set([...(para.match(WORD) || []), ...[...para.matchAll(/"([^"\n]{2,})"/g)].map((m) => m[1])]);
    const shared = [...changeTokens(change)].filter((w) => words.has(w) && !own.has(w) && distinctive(w));
    const size = Math.max(...ct.hits.map((h) => (h.range ? h.range[1] - h.range[0] + 1 : 0)));
    if (shared.length) [ct.tier, ct.why] = [2, `paragraph shares ${shared.slice(0, 6).map((w) => "`" + w + "`").join(", ")} with the change`];
    else if (size <= SHORT) [ct.tier, ct.why] = [2, `whole declaration, ${size} lines`];
    else [ct.tier, ct.why] = [3, `whole declaration (${size} lines); paragraph shares nothing distinctive with the change`];
  }
  // STABILITY POLICY (doc_acks.mjs declProfile): a declaration whose body
  // changed but whose signature, top-level references (calls and reads) and
  // literals are all the same is `body-only` -- a reordering, a renamed
  // local, a condition rewritten over the same data. A citation of the whole
  // declaration (a pair or a mention) in tier 2 goes to tier 3: the claim
  // names what the function does, and the three unchanged features are what
  // such a claim rests on. A snippet never moves for this reason, even one
  // tiered as a whole-declaration citation because none of its tokens can be
  // located: a tier-1 snippet quotes code the new version changed, whatever
  // the rest of the declaration did, and a tier-2 snippet quotes text whose
  // place in the new declaration is not known.
  ct.stability = stabilityOf(ct.real, change);
  if (ct.stability === "body-only" && ct.tier === 2 && ct.form !== "snippet")
    [ct.tier, ct.why] = [3, `${ct.why}; body-only change (same signature, top-level references and literals)`];
  else if (ct.stability === "body-only") ct.why += "; body-only change";
}

// The ack of the paragraph a citation sits in (doc_acks.mjs checkDocs against
// the NEW bundle's names and spans): `unchanged` means every declaration the
// paragraph cites has the token stream it had when the paragraph was last
// read, so nothing in it rests on changed code. A tier-4 keyword hit on such
// a paragraph goes to tier 3 (listed, weighed 0.5): the word it shares with
// the change is in a sentence that was checked against unchanged code. A
// paragraph that was edited since its ack, or never acked, keeps tier 4.
const ackOf = (() => {
  const acks = ACKS && loadAcks(ACKS);
  const perDoc = new Map();
  if (acks) {
    const known = {}, spans = {};
    for (const bundle of ["daemon", "cli"]) {
      const rename = newRename(bundle, null);
      const ls = linesOf("new", bundle);
      if (!rename || !ls) continue;
      const all = declSpans(ls.join("\n"));
      known[bundle] = new Set();
      spans[bundle] = new Map();
      for (const [m, real] of Object.entries(rename)) if (all.has(m)) { known[bundle].add(real); spans[bundle].set(real, all.get(m)); }
    }
    const profileOf = (cite) => {
      const [bundle, real] = cite.split(/:(.*)/s);
      const e = spans[bundle]?.get(real);
      return e ? declProfile(linesOf("new", bundle).slice(e.line - 1, e.endLine).join("\n"), topLevelOf("new", bundle)) : null;
    };
    const unread = ["daemon", "cli"].filter((b) => HELD[b] !== undefined && !known[b]);
    if (unread.length) console.error(`acks: no pretty file for ${unread.join(", ")} (--held), so paragraphs citing it get no ack verdict`);
    for (const r of checkDocs(acks, DOCS, known, profileOf)) {
      if (r.cites.some((c) => unread.includes(c.split(":")[0]))) continue;
      if (!perDoc.has(r.doc)) perDoc.set(r.doc, []);
      perDoc.get(r.doc).push(r);
    }
  }
  // a citation's `doc` is spelled relative to ROOT (rel), whatever directory this runs in
  return { version: ackVersion(acks), at: (doc, line) => (perDoc.get(ackDocKey(path.resolve(ROOT, doc))) || []).find((r) => r.line <= line && line <= r.endLine) ?? null };
})();
for (const ct of citations) { const a = ackOf.at(ct.doc, ct.line); ct.ack = a?.verdict ?? null; }

// tier 2c: an unchanged declaration whose direct callee changed. `calleeCited`:
// the paragraph also names a changed callee, so a tier 1-3 entry may already
// lead a reader to it
for (const ct of calleeCitations) {
  const { d } = ct;
  const [pa, pb] = d.block(ct.line);
  const para = d.lines.slice(pa - 1, pb).join("\n");
  ct.paragraph = [pa, pb];
  ct.tier = "2c";
  ct.change = null;
  ct.calleeCited = ct.callees.some((c) => c.real && identRe(c.real).test(para));
  const named = ct.callees.map((c) => "`" + (c.real ? `${c.real} (${c.short})` : c.short) + "`");
  // every callee changed only by literal assignments to members (or only in spelling)
  ct.quiet = ct.callees.every((c) => QUIET.has(c.kind));
  ct.why = `unchanged; calls changed ${named.slice(0, 6).join(", ")}${named.length > 6 ? ` (+${named.length - 6})` : ""}` +
    (ct.calleeCited ? "; the paragraph cites a changed callee too" : "") +
    (ct.quiet ? "; the callee's change only adds or removes literal assignments to members" : "");
}

// --- what no doc covers yet ---------------------------------------------------
const allText = docs.map((d) => d.text).join("\n");
const cited = new Set(citations.map((c) => c.change));
const uncoveredDecls = [], uncoveredLiterals = [];
const paired = Object.fromEntries(["daemon", "cli"].map((b) => [b, new Set(Object.values(readJSON(path.join(BUMP, `pairs_${b}.json`), { pairs: {} }).pairs))]));
for (const c of changes) {
  const fresh = c.newNames.filter((s, i) => !(c.realByPairing || c.realNew)[i] && !paired[c.bundle].has(s));
  if (fresh.length) uncoveredDecls.push({ change: c.id, bundle: c.bundle, names: fresh, diff: c.diffPath, kind: c.oldNames.length ? "new in a reshaped block" : "added" });
  const missing = (list) => list.filter((w) => w.length >= 3 && !(/^[A-Za-z_$][\w$]*$/.test(w) ? identRe(w).test(allText) : allText.includes(w)));
  const s = missing(c.strAdded), p = missing(c.propAdded);
  if (s.length || p.length) uncoveredLiterals.push({ change: c.id, real: c.names, diff: c.diffPath, strings: s, properties: p, cited: cited.has(c.id) });
}

// --- tier 4: paragraphs that share a keyword with an uncited change -------------
const BUILTIN = new Set();
for (const o of [Object, Array, String, Number, Boolean, Symbol, Promise, Map, Set, WeakMap, JSON, Math, Date, RegExp, Error, Buffer, Function, Reflect,
  Object.prototype, Array.prototype, String.prototype, Number.prototype, Promise.prototype, Map.prototype, Set.prototype, Date.prototype,
  RegExp.prototype, Error.prototype, Function.prototype, Buffer.prototype, path, fs, fsp, os, childProcess, process])
  for (const k of Object.getOwnPropertyNames(o)) BUILTIN.add(k);
// per bundle, the old short names a named declaration refers to (initialisers aside)
const reached = new Map();
for (const [bundle, g] of graphs) {
  const r = new Set();
  for (const sym of Object.values(g.xref.symbols)) for (const u of sym.refsUnnamed || []) if (!g.inits.has(u)) r.add(u);
  reached.set(bundle, r);
}
const firstParty = (c) => c.names.length > 0 || !reached.has(c.bundle) || c.oldNames.some((x) => reached.get(c.bundle).has(x));
const codeLike = (w) => !BUILTIN.has(w) && w.length >= 5 && /^[A-Za-z_$][\w$]*$/.test(w) && (/[a-z0-9]_[a-z0-9]/i.test(w) || /[a-z][A-Z]/.test(w));
const keywordHits = [];
for (const c of changes) {
  if (cited.has(c.id) || !firstParty(c)) continue;
  const words = [...new Set([...(c.changedTokens || []), ...c.propAdded, ...c.propRemoved])]
    .filter((w) => codeLike(w) && df.get(w) && distinctive(w));
  const strs = [...new Set([...c.strAdded, ...c.strRemoved])].filter((x) => x.length >= 8 && /[\s_:/.-]/.test(x) && allText.includes(x));
  if (!words.length && !strs.length) continue;
  const tests = [...words.map((w) => [w, ((re) => (t) => re.test(t))(identRe(w))]), ...strs.map((x) => [`"${x}"`, (t) => t.includes(x)])];
  for (const d of docs) for (let l = 1; l <= d.lines.length; l++) {
    const [a, b] = d.block(l);
    if (a !== l || !d.lines[l - 1].trim()) continue;
    const para = d.lines.slice(a - 1, b).join("\n");
    const matched = tests.filter(([, f]) => f(para)).map(([w]) => w);
    if (matched.length) keywordHits.push({ doc: d.rel, line: l, section: d.section[l - 1], sectionTitle: d.titles[d.section[l - 1]],
      subsection: d.sub[l - 1], tier: 4, change: c.id, diff: c.diffPath, matched, paragraph: [a, b],
      why: `uncited change shares ${matched.slice(0, 6).map((w) => "`" + w + "`").join(", ")}`, text: d.lines[l - 1].trim().slice(0, 240) });
  }
}
// a keyword hit on a paragraph whose every cited declaration is unchanged
// since its ack goes to tier 3 (see ackOf)
for (const c of keywordHits) {
  const a = ackOf.at(c.doc, c.line);
  c.ack = a?.verdict ?? null;
  if (c.ack === "unchanged") { c.tier = 3; c.acked = true; c.form = "keyword"; c.why += `; every declaration the paragraph cites is unchanged since its ${a.ackVersion} ack`; }
}

// --- inferred names that lost their anchor ------------------------------------
const reanchor = [];
for (const bundle of ["daemon", "cli"]) {
  const oldInf = readJSON(path.join(MAPS, `inferred_${bundle}.json`), null);
  const carriedMap = readJSON(path.join(BUMP, `inferred_${bundle}.json`), null);
  // no carried map: the bundle was byte-identical (bump.sh skipped it), so
  // every name is where it was
  if (!oldInf || !carriedMap) continue;
  const carried = new Set(Object.values(carriedMap));
  const P = readJSON(path.join(BUMP, `pairs_${bundle}.json`), { pairs: {}, blocks: [] });
  for (const [short, real] of Object.entries(oldInf)) {
    if (carried.has(real)) continue;
    const block = (P.blocks || []).find((b) => b.oldNames.includes(short));
    reanchor.push({ bundle, real, oldShort: short, suggestion: P.pairs?.[short] ? [P.pairs[short]] : block ? block.newNames : [],
      basis: P.pairs?.[short] ? "positional pair" : block ? "the reshaped block it sat in" : "none" });
  }
  // rank every candidate on callers, callees and strings, propagating the
  // accepted pairs along the call graph, and decide accept or abstain
  // (anchor_candidates.mjs); the alignment (align_releases.mjs) seeds the
  // accepted set and its pair for the name is one more candidate
  const mine = reanchor.filter((r) => r.bundle === bundle);
  const fp = readJSON(path.join(BUMP, `fp_${bundle}.json`), null);
  const A = readJSON(path.join(BUMP, `align_${bundle}.json`), { pairs: {} });
  const oldP = path.join(OLDD, `${bundle}.pretty.js`), newP = path.join(NEWD, `${bundle}.pretty.js`);
  if (mine.length && fp && fs.existsSync(oldP) && fs.existsSync(newP)) {
    const ranked = rankAnchors(oldP, newP, fp, mine.map((r) => {
      const m = fp.matched?.[r.oldShort];
      const al = A.pairs?.[r.oldShort];
      if (al && typeof al.new === "string") r.alignment = { name: al.new, anchored: !!al.anchored };
      return { short: r.oldShort, candidates: [...(m && Array.isArray(m.new) ? m.new : []), ...r.suggestion, ...(r.alignment ? [r.alignment.name] : [])] };
    }), { pairs: P.pairs || {}, align: A.pairs || {} });
    mine.forEach((r, i) => {
      const k = ranked[i];
      r.ranking = k.ranked.map(({ name, score }) => ({ name, score }));
      r.rankingText = describeRanking(k);
      // the decision: accept (top at least ABS and the runner-up below
      // top * (1 - REL), no other name picking the same declaration) or
      // abstain with the reason; `clear` keeps its old meaning as the same flag
      r.status = k.status; r.reason = k.reason; r.accepted = k.accepted;
      r.score = k.score; r.margin = k.margin; r.round = k.round; r.pool = k.pool;
      r.clear = k.status === "accept";
    });
  }
}

// --- plain text ---------------------------------------------------------------
const GENERIC_FILES = /^(?:README\.md|SKILL\.md|CLAUDE\.md|package\.json|index\.\w+)$/;
const plaintext = readJSON(path.join(BUMP, "plaintext", "files.json"), []).map((f) => {
  const parts = f.path.split("/");
  const needles = new Set();
  if (parts.length > 1) needles.add(parts.slice(-2).join("/"));
  if (!GENERIC_FILES.test(parts.at(-1))) needles.add(parts.at(-1));
  if (parts[0] === "skills" && parts[1]) needles.add(parts[1]);
  // a whole path component: `runtime.md` is not a mention of `codex-runtime.md`
  const tests = [...needles].map((n) => new RegExp("(?<![A-Za-z0-9_.-])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z0-9_-])"));
  const refs = [];
  for (const d of docs) d.lines.forEach((l, i) => { if (tests.some((re) => re.test(l))) refs.push({ doc: d.rel, line: i + 1 }); });
  return { ...f, diff: rel(path.join(BUMP, "plaintext", f.source === "package" ? "package.diff" : "upstream.diff")), docRefs: refs };
});

// --- the bundles outside the pipeline (bundle_literals.mjs) --------------------
const otherBundles = fs.existsSync(path.join(BUMP, "literals"))
  ? fs.readdirSync(path.join(BUMP, "literals")).filter((f) => f.endsWith(".json")).map((f) => readJSON(path.join(BUMP, "literals", f))).filter((r) => r && !r.unchanged)
  : [];

// --- work units and groups ----------------------------------------------------
const units = new Map();
const unitOf = (c) => {
  const key = `${c.doc}#${c.section}`;
  if (!units.has(key)) units.set(key, { key, doc: c.doc, section: c.section, title: c.sectionTitle, tiers: [0, 0, 0], calleeChanged: 0, changes: new Set(), weight: 0 });
  return units.get(key);
};
for (const c of citations) {
  const u = unitOf(c);
  u.tiers[c.tier - 1]++; u.changes.add(c.change); u.weight += [4, 2, 0.5][c.tier - 1];
}
// tier 4 weighs as tier 2: nothing else points a reader at that paragraph
for (const c of keywordHits) {
  const u = unitOf(c);
  u.keyword = (u.keyword || 0) + 1; u.weight += c.acked ? 0.5 : 2; u.changes.add(c.change);
}
// tier 2c weighs as tier 2, or as tier 3 when every callee it reaches changed
// only by literal assignments to members; its changes are the callees' (for
// group affinity)
for (const c of calleeCitations) {
  const u = unitOf(c);
  u.calleeChanged++; u.weight += c.quiet ? 0.5 : 2;
  for (const k of c.callees) if (k.change) u.changes.add(k.change);
}
const unitList = [...units.values()].sort((a, b) => b.weight - a.weight);
const total = unitList.reduce((s, u) => s + u.weight, 0);
const groups = Array.from({ length: Math.min(K, unitList.length) }, (_, i) => ({ id: `g${i + 1}`, units: [], changes: new Set(), weight: 0 }));
const cap = (total / Math.max(1, groups.length)) * 1.3;
for (const u of unitList) {
  const affinity = (g) => [...u.changes].filter((c) => g.changes.has(c)).length;
  const open = groups.filter((g) => g.weight + u.weight <= cap || !g.units.length);
  const pick = (open.length ? open : groups).sort((a, b) => affinity(b) - affinity(a) || a.weight - b.weight)[0];
  pick.units.push(u); u.changes.forEach((c) => pick.changes.add(c)); pick.weight += u.weight;
}

// --- output -------------------------------------------------------------------
const tierCount = (t) => citations.filter((c) => c.tier === t).length;
const report = {
  from: OLD_LABEL, to: NEW_LABEL,
  summary: {
    changedDeclarations: changes.length,
    changedLines: changes.reduce((s, c) => s + (c.diff?.changedLines || 0), 0),
    hunks: changes.reduce((s, c) => s + (c.diff?.hunks?.length || 0), 0),
    citations: { total: citations.length, reread: tierCount(1), check: tierCount(2), skim: tierCount(3),
      respelled: citations.filter((c) => c.respelled).length,
      calleeChanged: calleeCitations.length, calleeChangedCalleeCited: calleeCitations.filter((c) => c.calleeCited).length,
      calleeChangedQuiet: calleeCitations.filter((c) => c.quiet).length,
      calleeChangedBundles: [...graphs.keys()], keyword: keywordHits.filter((c) => !c.acked).length, keywordAcked: keywordHits.filter((c) => c.acked).length,
      bodyOnly: citations.filter((c) => c.stability === "body-only").length, bodyOnlySkim: citations.filter((c) => c.stability === "body-only" && c.tier === 3 && c.form !== "snippet").length,
      acks: ackOf.version, acked: { unchanged: citations.filter((c) => c.ack === "unchanged").length, bodyOnly: citations.filter((c) => c.ack === "body-only").length,
        changed: citations.filter((c) => c.ack === "changed").length, edited: citations.filter((c) => c.ack === "edited").length,
        missing: citations.filter((c) => c.ack === "missing").length, none: citations.filter((c) => !c.ack || c.ack === "no-ack").length } },
    uncoveredDeclarations: uncoveredDecls.length, reanchor: reanchor.length,
    reanchorAccepted: reanchor.filter((r) => r.status === "accept").length, plaintextFiles: plaintext.length,
  },
  changes: changes.map((c) => ({ id: c.id, bundle: c.bundle, real: c.names, oldNames: c.oldNames, newNames: c.newNames, diff: c.diffPath,
    changedLines: c.diff?.changedLines ?? null, hunks: c.diff?.hunks?.length ?? null, localOnly: c.localOnly,
    kind: c.kind?.kind ?? null, assignmentsAdded: c.kind?.added ?? [], assignmentsRemoved: c.kind?.removed ?? [],
    strAdded: c.strAdded, strRemoved: c.strRemoved, propAdded: c.propAdded, propRemoved: c.propRemoved,
    citations: citations.filter((x) => x.change === c.id).length })),
  citations: [...citations, ...calleeCitations, ...keywordHits].map(({ d, hits, ...c }) => c),
  uncovered: { declarations: uncoveredDecls, literals: uncoveredLiterals },
  reanchor, plaintext,
  otherBundles: otherBundles.map((r) => ({ bundle: r.bundle, onlyIn: r.onlyIn ?? null, stringsAdded: r.stringsAdded.length, stringsRemoved: r.stringsRemoved.length,
    namesAdded: r.namesAdded.length, namesRemoved: r.namesRemoved.length,
    removedQuoted: [...r.stringsRemoved, ...r.namesRemoved].filter((e) => e.docs.length) })),
  units: unitList.map((u) => ({ ...u, changes: [...u.changes] })),
  groups: groups.map((g) => ({ id: g.id, weight: Math.round(g.weight * 10) / 10, changes: [...g.changes],
    units: g.units.map((u) => ({ key: u.key, doc: u.doc, section: u.section, title: u.title, tiers: u.tiers, calleeChanged: u.calleeChanged, keyword: u.keyword || 0 })) })),
};
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");

if (MD) {
  const L = [];
  const s = report.summary;
  L.push(`# Upgrade impact ${OLD_LABEL} -> ${NEW_LABEL}`, "");
  L.push(`${s.changedDeclarations} declaration diffs (a changed declaration, or a block of them), ${s.changedLines} changed lines in ${s.hunks} hunks (readable diffs, local-name churn removed). ` +
    `${s.citations.total} doc citations name changed code: ${s.citations.reread} to re-read, ${s.citations.check} to check, ${s.citations.skim} to skim ` +
    `(${s.citations.respelled} of them snippets whose quoted code is in both versions, only renamed: retarget_snippets.mjs rewrites those). ` +
    `${s.citations.calleeChanged} more cite unchanged code whose direct callee changed (tier 2c${graphs.size ? "" : ": no xref in --maps, not computed"}` +
    `${s.citations.calleeChangedQuiet ? `; ${s.citations.calleeChangedQuiet} of them only through callees whose change is literal assignments to members` : ""}). ` +
    `${s.citations.keyword} paragraphs share a keyword with changed code no doc cites (tier 4${s.citations.keywordAcked ? `; ${s.citations.keywordAcked} more are in tier 3: every declaration they cite is unchanged since the ${s.citations.acks} ack` : ""}). ` +
    `${s.citations.bodyOnly} citations are of declarations whose change is body-only (same signature, top-level references and literals), ${s.citations.bodyOnlySkim} of them whole-declaration citations put in tier 3 for that reason. ` +
    `${plaintext.length} plain-text files changed.`, "");
  if (plaintext.length) {
    L.push("## Plain text (read first: it states intent)", "", "| source | file | change | mentioned in |", "|---|---|---|---|");
    for (const f of plaintext) L.push(`| ${f.source} | \`${f.path}\` | ${f.status} +${f.added}/-${f.removed} | ${f.docRefs.slice(0, 6).map((r) => `${r.doc}:${r.line}`).join(", ") || "-"}${f.docRefs.length > 6 ? ` (+${f.docRefs.length - 6})` : ""} |`);
    L.push("");
  }
  if (otherBundles.length) {
    L.push("## Bundles outside the pipeline (literal delta; read with the plain text)", "",
      "Not reconstructed, so no diff and no citations: what changed in their string literals and member names (bundle_literals.mjs). " +
      `Full lists: \`${rel(path.join(BUMP, "literals", "literals.md"))}\`.`, "");
    const show = (list) => list.slice(0, 12).map((e) => JSON.stringify(e.s.length > 60 ? e.s.slice(0, 59) + "…" : e.s)).join(", ").replace(/\|/g, "\\|") + (list.length > 12 ? ` (+${list.length - 12})` : "");
    for (const r of otherBundles) {
      L.push(`- **${r.bundle}**${r.onlyIn ? ` (only in the ${r.onlyIn} release)` : ""}: strings +${r.stringsAdded.length}/-${r.stringsRemoved.length}, names +${r.namesAdded.length}/-${r.namesRemoved.length}`);
      if (r.stringsRemoved.length) L.push(`  - strings removed: ${show(r.stringsRemoved)}`);
      if (r.namesRemoved.length) L.push(`  - names removed: ${show(r.namesRemoved)}`);
      if (r.stringsAdded.length) L.push(`  - strings added: ${show(r.stringsAdded)}`);
      if (r.namesAdded.length) L.push(`  - names added: ${show(r.namesAdded)}`);
      for (const e of [...r.stringsRemoved, ...r.namesRemoved].filter((x) => x.docs.length)) L.push(`  - removed ${JSON.stringify(e.s)} is quoted in ${e.docs.join(", ")}`);
    }
    L.push("");
  }
  L.push("## Declaration diffs", "", "| declaration | diff | changed lines | added strings / properties | citations |", "|---|---|---|---|---|");
  const kindNote = (c) => (c.kind === "member-literal-assignments" ? ` (only literal assignments to members: ${[...c.assignmentsAdded.map((x) => "+`" + x + "`"), ...c.assignmentsRemoved.map((x) => "-`" + x + "`")].join(", ").replace(/\|/g, "\\|")})` : c.kind === "none" ? " (spelling only)" : "");
  for (const c of report.changes) L.push(`| ${c.real.join(", ") || c.newNames.join(", ")} (${c.bundle}) | \`${c.diff ?? "-"}\` | ${c.changedLines ?? "?"} in ${c.hunks ?? "?"} hunks${c.localOnly ? " (local names only)" : ""}${kindNote(c)} | ${[...c.strAdded.map((x) => `"${clip(x, 60)}"`), ...c.propAdded].slice(0, 8).join(", ").replace(/\|/g, "\\|") || "-"} | ${c.citations} |`);
  L.push("");
  for (const [t, title] of [[1, "Re-read"], [2, "Check"], ["2c", "Callee changed"], [3, "Skim"], [4, "Keyword (uncited changed code)"]]) {
    const list = report.citations.filter((c) => c.tier === t);
    L.push(`## Tier ${t}: ${title} (${list.length})`, "");
    if (t === "2c") {
      // folded by the changed callees an entry reaches: one diff to read per group
      L.push("Citations of a declaration that did not change but refers directly to one that changed or was removed (old call graph, one hop), " +
        "grouped by those callees: read the callee's diff once, then the claims that depend on what it changed. " +
        "A group marked *literal assignments only* reaches callees whose change only adds or removes literal assignments to members; it weighs as tier 3.", "");
      const folds = new Map();
      for (const c of list) {
        const key = [...new Set(c.callees.map((k) => (k.real ? `${k.real} (${k.short})` : k.short)))].sort().join(", ");
        if (!folds.has(key)) folds.set(key, { key, list: [], callees: c.callees, quiet: c.quiet });
        folds.get(key).list.push(c);
      }
      for (const f of [...folds.values()].sort((a, b) => a.quiet - b.quiet || b.list.length - a.list.length)) {
        const diffs = [...new Set(f.callees.map((k) => k.diff).filter(Boolean))].map((x) => "`" + x + "`").join(", ");
        const what = f.callees.map((k) => report.changes.find((x) => x.id === k.change)).filter(Boolean).map(kindNote).filter(Boolean);
        const sections = new Set(f.list.map((c) => `${c.doc} § ${c.sectionTitle}`));
        L.push(`### via ${f.key}: ${f.list.length} citation(s) in ${sections.size} section(s)${f.quiet ? " -- *literal assignments only*" : ""}`, "");
        L.push(`Diff: ${diffs || "(removed, no diff)"}${what.length ? `; ${[...new Set(what)].join("; ").trim()}` : ""}.`, "");
        for (const c of f.list) L.push(`- ${c.doc}:${c.line} [${c.sectionTitle}] \`${c.real}\` ${c.form}${c.code ? ` \`${c.code.slice(0, 60)}\`` : ""}${c.calleeCited ? " (the paragraph cites the callee too)" : ""}`);
        L.push("");
      }
      continue;
    }
    if (t === 4) L.push("Paragraphs that cite none of the changed code but share a distinctive word with a change no doc cites. Read the paragraph against the diff; a description of the old behaviour is often here.", "");
    if (t === 4) { for (const c of list) L.push(`- ${c.doc}:${c.line} [${c.sectionTitle}] ${c.why} -- \`${c.diff}\``); L.push(""); continue; }
    for (const c of list) L.push(c.form === "keyword" ? `- ${c.doc}:${c.line} [${c.sectionTitle}] keyword: ${c.why} -- \`${c.diff}\``
      : `- ${c.doc}:${c.line} [${c.sectionTitle}] \`${c.real}\` ${c.form}${c.code ? ` \`${c.code.slice(0, 60)}\`` : ""}: ${c.why}${c.ack && c.ack !== "no-ack" ? ` [ack: ${c.ack}]` : ""}` +
      (c.callees ? ` -- ${[...new Set(c.callees.map((k) => k.diff).filter(Boolean))].map((x) => "`" + x + "`").join(", ")}` : ""));
    L.push("");
  }
  if (uncoveredDecls.length || uncoveredLiterals.length) {
    L.push("## Not covered by any doc yet", "");
    for (const u of uncoveredDecls) L.push(`- ${u.kind}: ${u.names.join(", ")} (${u.bundle}) \`${u.diff}\``);
    for (const u of uncoveredLiterals) L.push(`- ${u.real.join(", ") || u.change}: ${[...u.strings.map((x) => `"${clip(x)}"`), ...u.properties].join(", ")}${u.cited ? "" : " (declaration not cited either)"}`);
    L.push("");
  }
  if (reanchor.length) {
    const acc = reanchor.filter((r) => r.status === "accept").length, abst = reanchor.filter((r) => r.status === "abstain").length;
    L.push("## Inferred names to re-anchor", "",
      "Confirm each pick with confirm_reanchor.mjs (reanchor_<bundle>.md: witnesses, bodies) before writing it into maps/. " +
      "Ranked by anchor_candidates.mjs: callers, callees and strings weighted by rarity, the accepted pairs propagated along the call graph " +
      "(round N = accepted after N rounds); `accept` means the top candidate scores at least the absolute threshold, leads the runner-up by the " +
      "relative threshold and no other name picked it; a name marked ABSTAIN says why: read the bodies. " +
      `${acc} accepted, ${abst} abstained.`, "");
    const byDoubt = [...reanchor].sort((a, b) => (a.clear === b.clear ? 0 : a.clear ? 1 : -1));
    for (const r of byDoubt) L.push(`- ${r.status === "abstain" ? "ABSTAIN " : ""}${r.real} (${r.bundle}, was \`${r.oldShort}\`): ` +
      (r.rankingText ? `${r.rankingText}; ` : "") +
      (r.score != null ? `score ${r.score.toFixed(2)}, margin ${r.margin.toFixed(2)}; ` : "") +
      `positional: ${r.suggestion.length ? r.suggestion.map((x) => "`" + x + "`").join(" or ") + ` (${r.basis})` : "none"}` +
      (r.alignment ? `; alignment: \`${r.alignment.name}\`${r.alignment.anchored ? "" : " (unanchored)"}` : ""));
    L.push("");
  }
  L.push(`## Work groups (${report.groups.length})`, "");
  L.push("Each section: [re-read/check/skim/callee-changed/keyword].", "");
  for (const g of report.groups) L.push(`- ${g.id} (weight ${g.weight}): ${g.units.map((u) => `${u.doc} § ${u.title} [${[...u.tiers, u.calleeChanged, u.keyword].join("/")}]`).join("; ")}`);
  fs.writeFileSync(MD, L.join("\n") + "\n");
}
const s = report.summary;
console.error(`impact: ${s.changedDeclarations} declaration diffs (${s.changedLines} lines in ${s.hunks} hunks); ` +
  `${s.citations.total} citations of changed code -- tier 1 re-read ${s.citations.reread}, tier 2 check ${s.citations.check}, tier 3 skim ${s.citations.skim} (${s.citations.respelled} only renamed); ` +
  `tier 2c callee changed ${s.citations.calleeChanged}${graphs.size ? "" : " (no xref)"}${s.citations.calleeChangedQuiet ? ` (${s.citations.calleeChangedQuiet} through literal assignments only)` : ""}; tier 4 keyword ${s.citations.keyword}${s.citations.keywordAcked ? ` (+${s.citations.keywordAcked} acked, in tier 3)` : ""}; body-only ${s.citations.bodyOnly}; ` +
  `${uncoveredDecls.length} uncovered declaration sets, ${uncoveredLiterals.length} with undocumented literals, ${reanchor.length} to re-anchor (${s.reanchorAccepted} accepted by the candidate scorer), ${plaintext.length} plain-text files; ` +
  `${report.groups.length} work groups` + (OUT ? ` -> ${OUT}` : ""));
