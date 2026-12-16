// Confirm (or refute) where each RE-ANCHOR inferred name moved, before it is
// written into the bump's inferred map.
//
// remap_inferred.mjs carries most inferred names by fingerprint; the ones whose
// body changed are RE-ANCHOR, and impact_report.mjs ranks a candidate for each
// (anchor_candidates.mjs). The step CLAUDE.md asks for next -- "pick a string
// literal unique to that function body and confirm it with locate_by_anchor" --
// was, at v0.8.6 -> v0.8.7, a throwaway script run over all 34 names at once.
// This is that script:
//
//   - every string literal (and cooked template chunk) of 6+ characters that
//     occurs in the OLD declaration and in no other old declaration is a
//     witness; it is looked up in NEW, and the declarations it lands in are
//     tallied. All witnesses that still exist landing in the candidate alone is
//     `confirmed`; a witness that lands only in another declaration is
//     `contradicted`; no witness at all is `read bodies` (both bodies are
//     printed, shortened, for the person who decides);
//   - the kinds must agree (verify_inferred.mjs' kinds: a function's name on a
//     function, a module initialiser's on a module initialiser, a constant's on
//     a constant). An old literal constant whose literal NEW assigns inside a
//     module initialiser is `constant moved into initialiser`: an uninitialised
//     var cannot carry an inferred name, so the entry is dropped and the value
//     is cited through that initialiser (CLI_DAEMON_TOKEN_ENV_KEY at v0.8.7);
//   - the parameter counts are printed, because verify_inferred.mjs check warns
//     on every change of them and the reader settles that warning here.
//
//   - a literal constant whose old literal NEW keeps whole, with entries
//     added (an object with every old key and value plus new keys, an array
//     with every old element in order plus new ones), held by exactly one NEW
//     constant, is `confirmed (literal extended)` on that constant. At v0.9.0
//     CHANNEL_CONFIG_KEY_TYPES gained "agy.model" and "agy.effort" and was
//     reported `contradicted`; verify_inferred.mjs still reports the literal
//     change, so its citations are re-read and the shape re-recorded;
//   - with --rename-old/--rename-new (and optionally --pairing), a name that no
//     witness settles is looked up where it is called: every old declaration
//     that refers to it and whose NEW counterpart is known (same real name on
//     both sides, a fingerprint-identical or twin pair, or a name this run has
//     already confirmed or the reader accepted) has its ordered list of
//     top-level references aligned with the NEW counterpart's (LCS over the
//     known names); where the old name sits between two aligned references and
//     the gap has the same length on both sides, the NEW reference at the same
//     offset is a vote. All votes on one declaration of the right kind and the
//     same parameter count is `confirmed (call site)`; votes that disagree are
//     reported and decide nothing, and so is a call site that points away from
//     a candidate the scorer accepted. Both guards come from the v0.8.6 ->
//     v0.8.7 replay: upstream put a new five-parameter wrapper where
//     createDaemon had called the three-parameter setSessionAliasAndReindex,
//     so the call position named the wrapper, while the scorer had accepted
//     the right declaration (the split rule of README.md step 2). Rounds repeat until no name is added, so a caller confirmed in
//     one round confirms its callees in the next. At v0.9.0 the twins
//     buildManageJobInputSchema / buildJobSessionInputSchema (`{...a, ...b(e)}`)
//     and renderManageJobToolDescription / renderJobSessionToolDescription
//     (`return X`) had no witness and were settled by hand from exactly this
//     position in buildCodexDynamicTools (`n ? xO(r) : kO(r)` -> `n ? yO(r) : gO(r)`);
// Replayed on v0.8.6 -> v0.8.7: the witnesses confirm 20 of the 34 candidates,
// 13 have none (all 13 were confirmed by reading both bodies), the cli constant
// is reported as moved into an initialiser, none is contradicted, and --write
// with the 13 accepted gives the map that was reviewed by hand, entry for entry.
//
// Usage:
//   node confirm_reanchor.mjs --impact <impact.json> --bundle <daemon|cli>
//        [--proposed <inferred_<bundle>.proposed.json>] [--md <out.md>] [--json <out.json>]
//        [--rename-old <maps/rename_<bundle>.json> [--rename-new <rename_<bundle>.new.json>]
//         [--blocks-new <blocks_<bundle>.new.json>] [--inferred-new <the bump's inferred_<bundle>.json>] [--pairing <pairing_<bundle>.json>]]
// NEW's real names come from --rename-new, and, because bump.sh deletes that
// file when NEW's module gate fails (the usual state on a release that adds a
// module), also from the export blocks and the carried inferred map directly.
//        [--write <bump's inferred_<bundle>.json> [--accept <oldShort>[=<newShort>]]...]
//        <old.pretty.js> <new.pretty.js>
// The candidate for each name is, in this order: the reader's --accept; the
// declaration the candidate scorer accepted (anchor_candidates.mjs through
// impact.json, `status: "accept"`), treated like a proposal, so the witnesses
// still decide and a pairing proposal that disagrees is named; the pairing
// proposal (remap_inferred.mjs); impact.json's top-ranked pick. When the
// witnesses do not confirm the scorer's pick and the pairing proposal differs,
// the proposal is judged by the same witnesses too, both verdicts are reported
// (`scorerPick` or `proposalVerdict` in the JSON, the scorer column of the
// table), and a `confirmed` proposal becomes the candidate, so a wrong scorer
// pick never costs a confirmation the proposal would have had. --write adds
// every `confirmed` entry to the bump's inferred map, plus each --accept (a
// name the reader confirmed by the bodies; `=<newShort>` overrides the
// candidate), refusing a key or a real name already present. A scorer-accepted
// candidate the witnesses contradict is reported and never written. Nothing
// else is written; exit 0, or 1 on a refusal.
import fs from "node:fs";
import crypto from "node:crypto";
import { parse } from "@babel/parser";
import _traverse from "@babel/traverse";
import { topLevelDeclarations, isFunctionLike, canonicalLiteral } from "./verify_inferred.mjs";
const traverse = _traverse.default || _traverse;

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const multi = (name) => { const out = []; for (let i; (i = argv.indexOf(name)) >= 0;) { out.push(argv[i + 1]); argv.splice(i, 2); } return out; };
const IMPACT = opt("--impact"), BUNDLE = opt("--bundle"), PROPOSED = opt("--proposed");
const MD = opt("--md"), JSON_OUT = opt("--json"), WRITE = opt("--write");
const RENAME_OLD = opt("--rename-old"), RENAME_NEW = opt("--rename-new"), PAIRING = opt("--pairing");
const BLOCKS_NEW = opt("--blocks-new"), INFERRED_NEW = opt("--inferred-new");
const ACCEPT = new Map(multi("--accept").map((a) => { const [o, n] = a.split("="); return [o, n]; }));
const [OLD, NEW] = argv;
if (!IMPACT || !BUNDLE || !OLD || !NEW) {
  console.error("usage: node confirm_reanchor.mjs --impact <impact.json> --bundle <daemon|cli> [--proposed <p.json>] [--md <o.md>] [--json <o.json>]\n" +
                "         [--write <inferred.json> [--accept <old>[=<new>]]...] <old.pretty.js> <new.pretty.js>");
  process.exit(2);
}

const MIN = 6;
function load(file) {
  const src = fs.readFileSync(file, "utf8");
  const ast = parse(src, { sourceType: "module", ranges: true });
  const kinds = topLevelDeclarations(ast);
  const tops = [];
  for (const s of ast.program.body) {
    if ((s.type === "FunctionDeclaration" || s.type === "ClassDeclaration") && s.id) tops.push({ name: s.id.name, start: s.start, end: s.end });
    else if (s.type === "VariableDeclaration") for (const d of s.declarations) if (d.id.type === "Identifier") tops.push({ name: d.id.name, start: d.start, end: d.end });
  }
  tops.sort((a, b) => a.start - b.start);
  const enclosing = (off) => {
    let lo = 0, hi = tops.length - 1, ans = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (tops[m].start <= off) { if (off <= tops[m].end) ans = tops[m]; lo = m + 1; } else hi = m - 1; }
    return ans?.name ?? null;
  };
  // literal -> Map(declaration -> occurrences)
  const lits = new Map();
  const stack = [ast.program];
  while (stack.length) {
    const n = stack.pop();
    if (!n || typeof n !== "object") continue;
    if (Array.isArray(n)) { for (const x of n) stack.push(x); continue; }
    let v = null;
    if (n.type === "StringLiteral") v = n.value;
    else if (n.type === "TemplateElement") v = n.value?.cooked ?? null;
    if (v !== null && v.length >= MIN) {
      const d = enclosing(n.start);
      if (d) { if (!lits.has(v)) lits.set(v, new Map()); const m = lits.get(v); m.set(d, (m.get(d) || 0) + 1); }
    }
    for (const k in n) { if (k === "loc" || k === "leadingComments" || k === "trailingComments" || k === "innerComments") continue; const c = n[k]; if (c && typeof c === "object") stack.push(c); }
  }
  const byName = new Map(tops.map((t) => [t.name, t]));
  return { src, ast, kinds, tops, enclosing, lits, byName };
}

// declaration -> the top-level bindings it reads, in source order (computed
// only when a name is left that the witnesses do not settle)
function refSeqs(B) {
  if (B.refs) return B.refs;
  const refs = new Map();
  let programScope = null;
  traverse(B.ast, {
    Program(p) { programScope = p.scope; },
    ReferencedIdentifier(p) {
      const name = p.node.name;
      if (!B.byName.has(name)) return;
      const b = p.scope.getBinding(name);
      if (!b || b.scope !== programScope) return;
      const owner = B.enclosing(p.node.start);
      if (!owner || owner === name) return;
      if (!refs.has(owner)) refs.set(owner, []);
      refs.get(owner).push(name);
    },
  });
  return (B.refs = refs);
}

// LCS of two reference lists, equality through the known old -> new map;
// -> matched [i, j] pairs in order. Skipped (null) when the table is too big.
function alignRefs(a, b, known) {
  const n = a.length, m = b.length;
  if (!n || !m || n * m > 4e7) return null;
  const am = a.map((x) => known.get(x) ?? null);
  const W = m + 1, T = new Uint16Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    T[i * W + j] = am[i] !== null && am[i] === b[j] ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (am[i] !== null && am[i] === b[j]) { out.push([i, j]); i++; j++; }
    else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) i++; else j++;
  }
  return out;
}

// where `old` sits in each known caller -> votes for the NEW declaration at the
// same position: Map(newShort -> [caller old short, ...])
function callSiteVotes(old, known) {
  const OR = refSeqs(O), NR = refSeqs(N);
  const taken = new Set(known.values());
  const votes = new Map();
  for (const [caller, seq] of OR) {
    if (caller === old || !seq.includes(old)) continue;
    const nc = known.get(caller);
    const nseq = nc && NR.get(nc);
    if (!nseq) continue;
    const pairs = alignRefs(seq, nseq, known);
    if (!pairs) continue;
    const ext = [[-1, -1], ...pairs, [seq.length, nseq.length]];
    for (let p = 0; p < seq.length; p++) {
      if (seq[p] !== old) continue;
      let k = 0;
      while (ext[k + 1][0] < p) k++;
      const [i0, j0] = ext[k], [i1, j1] = ext[k + 1];
      if (i1 === p || i1 - i0 !== j1 - j0) continue;
      const cand = nseq[j0 + (p - i0)];
      if (!cand || taken.has(cand)) continue;
      if (!votes.has(cand)) votes.set(cand, []);
      votes.get(cand).push(caller);
    }
  }
  return votes;
}

// an old literal NEW keeps whole, with entries added -> the added entries, else null
function literalExtension(on, nn) {
  if (!on || !nn) return null;
  if (on.type === "ObjectExpression" && nn.type === "ObjectExpression") {
    const props = (n) => {
      const m = new Map();
      for (const p of n.properties) {
        const k = p.key?.type === "Identifier" ? p.key.name : p.key?.type === "StringLiteral" ? p.key.value : p.key?.type === "NumericLiteral" ? String(p.key.value) : null;
        if (k === null || p.computed) return null;
        m.set(k, canonicalLiteral(p.value));
      }
      return m;
    };
    const a = props(on), b = props(nn);
    if (!a || !b) return null;
    for (const [k, v] of a) if (!b.has(k) || b.get(k) !== v) return null;
    const added = [...b.keys()].filter((k) => !a.has(k));
    return added.length ? added : null;
  }
  if (on.type === "ArrayExpression" && nn.type === "ArrayExpression") {
    const a = on.elements.map(canonicalLiteral), b = nn.elements.map(canonicalLiteral);
    let i = 0;
    const added = [];
    for (const x of b) { if (i < a.length && x === a[i]) i++; else added.push(x); }
    return i === a.length && added.length ? added : null;
  }
  return null;
}

const CONFIRMED = new Set(["confirmed", "confirmed (literal extended)", "confirmed (call site)"]);
const isConfirmed = (v) => CONFIRMED.has(v);

const nameableKind = (d) => !d ? "missing" : isFunctionLike(d) ? "function" : d.kind === "moduleInit" ? "module initialiser" : d.kind === "value" ? "literal constant" : d.kind;
const body = (B, name, lines = 14) => {
  const t = B.byName.get(name);
  if (!t) return "(not found)";
  const text = B.src.slice(t.start, t.end).split("\n");
  return text.slice(0, lines).map((l) => l.slice(0, 160)).join("\n") + (text.length > lines ? `\n… (${text.length} lines)` : "");
};

const impact = JSON.parse(fs.readFileSync(IMPACT, "utf8"));
const proposed = PROPOSED && fs.existsSync(PROPOSED) ? JSON.parse(fs.readFileSync(PROPOSED, "utf8")) : {};
const proposalOf = new Map(Object.entries(proposed).map(([n, v]) => [v.old, n]));
const entries = (impact.reanchor || []).filter((r) => r.bundle === BUNDLE);
if (!entries.length) { console.log(`confirm_reanchor: no RE-ANCHOR entries for ${BUNDLE}`); process.exit(0); }

const O = load(OLD), N = load(NEW);
const results = [];
for (const r of entries) {
  // the candidate: the reader's --accept, else the declaration the candidate
  // scorer accepted (impact.json `status: "accept"`, treated like a proposal:
  // the witnesses still decide, and it is written only when they confirm it or
  // the reader accepts it), else the pairing proposal, else the top-ranked pick
  const scorer = r.status === "accept" ? r.accepted : null;
  const proposal = proposalOf.get(r.oldShort) || null;
  const od = O.kinds.get(r.oldShort);
  // witnesses: literals that only the old declaration has
  const witnesses = [...O.lits].filter(([, m]) => m.size === 1 && m.has(r.oldShort)).map(([v]) => v);
  const tally = new Map();
  let gone = 0;
  for (const v of witnesses) {
    const m = N.lits.get(v);
    if (!m) { gone++; continue; }
    const key = [...m.keys()].sort().join("|");
    tally.set(key, (tally.get(key) || 0) + 1);
  }
  const landing = [...tally].sort((a, b) => b[1] - a[1]).map(([k, c]) => ({ in: k, count: c }));
  // the witness verdict on one candidate
  const judge = (cand) => {
    const nd = cand ? N.kinds.get(cand) : null;
    const J = { candidate: cand, newKind: nameableKind(nd), params: nd?.params ?? null, verdict: null, note: null };
    const inCand = cand ? (tally.get(cand) || 0) : 0;
    const elsewhere = landing.filter((l) => l.in !== cand && !l.in.split("|").includes(cand));
    // a literal constant is its literal: the candidate must hold the same one
    if (od?.kind === "value" && nd?.kind === "value" && nd.canonical === od.canonical) J.verdict = "confirmed";
    else if (od?.kind === "value") {
      // where does NEW assign the old constant's literal?
      // the same hash verify_inferred.mjs gives a module initialiser's assigned literals
      const h = crypto.createHash("sha256").update(od.canonical).digest("hex").slice(0, 16);
      const holders = [...N.kinds].filter(([, d]) => d.kind === "moduleInit" && (d.values || []).includes(h));
      // or a constant that keeps the old literal whole and adds entries to it
      const ext = holders.length ? [] : [...N.kinds].filter(([, d]) => d.kind === "value" && d.canonical !== od.canonical)
        .map(([n, d]) => [n, literalExtension(od.node, d.node)]).filter(([, a]) => a);
      if (holders.length) { J.verdict = "constant moved into initialiser"; J.note = `assigned in ${holders.map(([n]) => n).join(", ")}: drop the name, cite the value through the initialiser`; }
      else if (ext.length === 1) {
        const [n, added] = ext[0], d = N.kinds.get(n);
        Object.assign(J, { candidate: n, newKind: nameableKind(d), params: d.params ?? null, verdict: "confirmed (literal extended)" });
        J.note = `the old literal is kept whole in ${n} alone, with ${added.length} entr${added.length === 1 ? "y" : "ies"} added (${added.slice(0, 4).join(", ").slice(0, 80)})${cand && cand !== n ? `; the pick ${cand} does not hold it` : ""}: verify_inferred.mjs will report the changed literal, so re-read every citation of it, then record`;
      }
      else { J.verdict = "contradicted"; J.note = `the candidate does not hold the literal ${od.canonical.slice(0, 40)}` + (ext.length > 1 ? `; ${ext.length} constants extend it (${ext.map(([n]) => n).join(", ")}): pick one by hand` : ""); }
    }
    if (!J.verdict) {
      if (!cand || !nd) J.verdict = "no candidate";
      else if (nameableKind(od) !== J.newKind) J.verdict = "kind mismatch";
      else if (elsewhere.length && elsewhere[0].count > inCand) J.verdict = "contradicted";
      else if (inCand > 0 && !elsewhere.length) J.verdict = "confirmed";
      else if (inCand > 0) J.verdict = "mostly confirmed";
      else J.verdict = "read bodies";
    }
    return J;
  };
  let source = ACCEPT.get(r.oldShort) ? "accepted" : scorer ? "scorer" : proposal ? "proposal" : "ranking";
  let J = judge(ACCEPT.get(r.oldShort) || scorer || proposal || r.ranking?.[0]?.name || null);
  const res = { real: r.real, old: r.oldShort, oldKind: nameableKind(od), witnesses: witnesses.length, gone, landing };
  if (scorer) { res.scorer = { accepted: scorer, score: r.score, margin: r.margin, round: r.round }; if (proposal && proposal !== scorer) res.proposal = proposal; }
  else if (r.status === "abstain") res.scorer = { abstained: r.reason, score: r.score ?? null, margin: r.margin ?? null };
  // a scorer pick the witnesses do not confirm must not cost the pairing
  // proposal its own check: when the two differ, the proposal is judged too,
  // both verdicts are reported, and the proposal takes over only when it is
  // `confirmed` (then it is written, exactly as it was before the scorer)
  if (source === "scorer" && proposal && proposal !== scorer && !isConfirmed(J.verdict)) {
    const JP = judge(proposal);
    if (isConfirmed(JP.verdict)) { res.scorerPick = { candidate: scorer, verdict: J.verdict, note: J.note }; J = JP; source = "proposal"; }
    else res.proposalVerdict = { candidate: proposal, verdict: JP.verdict, note: JP.note };
  }
  Object.assign(res, { candidate: J.candidate, source, newKind: J.newKind, params: [od?.params ?? null, J.params], verdict: J.verdict });
  if (J.note) res.note = J.note;
  if (ACCEPT.has(r.oldShort) && !isConfirmed(res.verdict)) res.accepted = true;
  res._judge = judge;
  results.push(res);
}

// call-site rounds: names the witnesses left open, settled by where their
// known callers call them in NEW
const readIf = (f) => (f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null);
const renameNew = readIf(RENAME_NEW), blocksNew = readIf(BLOCKS_NEW), inferredNew = readIf(INFERRED_NEW);
if (RENAME_OLD && fs.existsSync(RENAME_OLD) && (renameNew || blocksNew || inferredNew)) {
  const ro = JSON.parse(fs.readFileSync(RENAME_OLD, "utf8"));
  // real -> NEW short; a real name exported under two shorts is left out
  const newOf = new Map(), clash = new Set();
  const put = (real, s) => { if (newOf.has(real) && newOf.get(real) !== s) clash.add(real); else newOf.set(real, s); };
  for (const [s, real] of Object.entries(renameNew || {})) put(real, s);
  for (const b of blocksNew?.blocks || []) b.names.forEach((real, i) => put(real, b.mangled[i]));
  for (const [real, sh] of Object.entries(blocksNew?.entryExports || {})) put(real, sh);
  for (const [s, real] of Object.entries(inferredNew || {})) put(real, s);
  for (const real of clash) newOf.delete(real);
  const known = new Map();
  for (const [s, real] of Object.entries(ro)) if (newOf.has(real)) known.set(s, newOf.get(real));
  if (PAIRING && fs.existsSync(PAIRING)) {
    const pr = JSON.parse(fs.readFileSync(PAIRING, "utf8")).pairs || {};
    for (const [o, v] of Object.entries(pr)) if ((v.how === "identical" || v.how === "twin") && !known.has(o)) known.set(o, v.new);
  }
  const settled = (r) => isConfirmed(r.verdict) || r.accepted;
  for (const r of results) if (settled(r) && r.candidate) known.set(r.old, r.candidate);
  const open = (r) => !settled(r) && ["read bodies", "no candidate"].includes(r.verdict);
  for (let round = 1, changed = true; changed && results.some(open); round++) {
    changed = false;
    for (const r of results.filter(open)) {
      const votes = callSiteVotes(r.old, known);
      if (!votes.size) continue;
      const tally = [...votes].map(([c, callers]) => `${c} (${callers.length} from ${[...new Set(callers)].map((x) => ro[x] || x).join(", ")})`);
      if (votes.size > 1) { r.callSite = { disagree: tally }; continue; }
      const [cand, callers] = [...votes][0];
      const J = r._judge(cand);
      if (J.verdict !== "read bodies" && !isConfirmed(J.verdict)) { r.callSite = { rejected: tally, verdict: J.verdict }; continue; }
      if (r.params[0] !== J.params) { r.callSite = { rejected: tally, verdict: `parameter count ${r.params[0]} -> ${J.params}` }; continue; }
      if (r.scorer?.accepted && r.scorer.accepted !== cand) { r.callSite = { rejected: tally, verdict: `the scorer accepted ${r.scorer.accepted}` }; continue; }
      const was = r.candidate;
      Object.assign(r, { candidate: cand, newKind: J.newKind, params: [r.params[0], J.params], verdict: "confirmed (call site)", source: "call site" });
      r.callSite = { round, votes: tally };
      r.note = `called at the same position in ${[...new Set(callers)].map((x) => `${ro[x] || x} (${x} -> ${known.get(x)})`).join(", ")}` + (was && was !== cand ? `; the pick ${was} differs` : "");
      known.set(r.old, cand);
      changed = true;
    }
  }
}
for (const r of results) delete r._judge;

const counts = new Map();
for (const r of results) counts.set(r.verdict, (counts.get(r.verdict) || 0) + 1);
console.log(`confirm_reanchor ${BUNDLE}: ${results.length} RE-ANCHOR name(s): ` + [...counts].map(([k, v]) => `${v} ${k}`).join(", "));
for (const r of results) if (r.verdict !== "confirmed" || r.scorerPick) console.log(`  ${r.verdict.padEnd(31)} ${r.real} (${r.old} -> ${r.candidate ?? "?"}, ${r.source})${r.note ? "  " + r.note : ""}` +
  (r.source === "scorer" && r.verdict === "contradicted" ? "  [the candidate scorer accepted this; the witnesses refute it: not written]" : "") +
  (r.scorerPick ? `  [the candidate scorer accepted ${r.scorerPick.candidate}: ${r.scorerPick.verdict}; the pairing proposal is confirmed and written instead]` : "") +
  (r.proposalVerdict ? `  [pairing proposal ${r.proposalVerdict.candidate} differs: ${r.proposalVerdict.verdict}]` : r.proposal && !r.scorerPick ? `  [pairing proposal ${r.proposal} differs]` : "") +
  (r.callSite?.disagree ? `  [call sites disagree: ${r.callSite.disagree.join("; ")}]` : r.callSite?.rejected ? `  [call site points at ${r.callSite.rejected.join("; ")}: ${r.callSite.verdict}]` : ""));
const scored = results.filter((r) => r.scorer?.accepted);
if (scored.length) console.log(`  candidate scorer accepted ${scored.length}: ${scored.filter((r) => isConfirmed(r.verdict) && !r.scorerPick).length} confirmed, ${scored.filter((r) => (r.scorerPick ? r.scorerPick.verdict : r.verdict) === "contradicted").length} contradicted, ${scored.filter((r) => r.proposal).length} differing from the pairing proposal${scored.filter((r) => r.scorerPick).length ? ` (${scored.filter((r) => r.scorerPick).length} replaced by the confirmed proposal)` : ""}`);

if (MD) {
  const L = [`# RE-ANCHOR confirmation (${BUNDLE})`, "",
    "Witnesses are string literals (6+ characters) that only the old declaration has; `landing` is where they are in NEW. " +
    "`confirmed`: every witness still present is in the candidate alone. `confirmed (literal extended)`: a constant whose old literal one NEW constant keeps whole, with entries added. `confirmed (call site)`: a known caller calls the candidate at the position where it called the old name. `read bodies`: neither; decide from the two bodies below, then pass `--accept <old>`.", "",
    "`source` scorer: the declaration anchor_candidates.mjs accepted (impact.json); it is treated like a proposal. When the witnesses do not confirm it and the pairing proposal differs, the proposal is judged too (its verdict is in the scorer column), and a `confirmed` proposal is the candidate instead.", "",
    "| name | old → candidate | source | scorer | verdict | witnesses (gone) | landing | kind | params |", "|---|---|---|---|---|---|---|---|---|"];
  const scorerCell = (r) => !r.scorer ? "-" : r.scorer.accepted ? `accept \`${r.scorer.accepted}\` ${r.scorer.score?.toFixed(2)} (margin ${r.scorer.margin?.toFixed(2)}, round ${r.scorer.round})${r.scorerPick ? `: ${r.scorerPick.verdict}; proposal \`${r.candidate}\` confirmed instead` : r.proposalVerdict ? `; proposal \`${r.proposalVerdict.candidate}\` differs: ${r.proposalVerdict.verdict}` : r.proposal ? `; proposal \`${r.proposal}\` differs` : ""}` : `abstain: ${r.scorer.abstained}${r.scorer.score != null ? ` (${r.scorer.score.toFixed(2)})` : ""}`;
  for (const r of results) L.push(`| ${r.real} | \`${r.old}\` → \`${r.candidate ?? "?"}\` | ${r.source} | ${scorerCell(r)} | ${r.verdict}${r.note ? ": " + r.note : ""} | ${r.witnesses} (${r.gone}) | ${r.landing.slice(0, 3).map((l) => `\`${l.in}\`:${l.count}`).join(" ") || "-"} | ${r.oldKind === r.newKind ? r.oldKind : `${r.oldKind} → ${r.newKind}`} | ${r.params[0]} → ${r.params[1]} |`);
  for (const r of results.filter((x) => !isConfirmed(x.verdict))) {
    L.push("", `## ${r.real}: ${r.verdict}`, "", "old:", "```js", body(O, r.old), "```", "new candidate:", "```js", r.candidate ? body(N, r.candidate) : "(none)", "```");
  }
  fs.writeFileSync(MD, L.join("\n") + "\n");
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 2) + "\n");

if (WRITE) {
  const map = JSON.parse(fs.readFileSync(WRITE, "utf8"));
  const reals = new Set(Object.values(map));
  const add = results.filter((r) => r.candidate && (isConfirmed(r.verdict) || ACCEPT.has(r.old)));
  const problems = [];
  for (const r of add) {
    if (map[r.candidate] && map[r.candidate] !== r.real) problems.push(`${r.real}: key ${r.candidate} already names ${map[r.candidate]}`);
    else if (reals.has(r.real) && map[r.candidate] !== r.real) problems.push(`${r.real}: already in the map under another key`);
  }
  if (problems.length) { console.error("REFUSED -- nothing written:\n  " + problems.join("\n  ")); process.exit(1); }
  for (const r of add) map[r.candidate] = r.real;
  fs.writeFileSync(WRITE, JSON.stringify(map, null, 2) + "\n");
  const left = results.filter((r) => !add.includes(r));
  console.log(`wrote ${add.length} entr${add.length === 1 ? "y" : "ies"} into ${WRITE}` + (left.length ? `; not written (${left.length}): ${left.map((r) => r.real).join(", ")}` : ""));
}
