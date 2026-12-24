// Compare the artifacts a rebuild.sh run just generated against the committed
// copies under reconstruction/, or (write mode) replace the committed copies.
//
// Why this exists: rebuild.sh used to prove things about $OUT only. Nothing
// compared $OUT with recon/, maps/ or first-party/, and promoting them was a
// list of manual cp steps in CLAUDE.md. So a committed recon/ could be stale,
// or hand-edited, while every check in the pipeline stayed green -- the
// equivalence proof was about a file nobody reads.
//
// Compared (fresh in $OUT -> committed under reconstruction/):
//   daemon.recon.js                        -> recon/daemon.recon.js     (bytes)
//   {rename,symbols,blocks,xref}_<b>.json  -> maps/                     (JSON, minus machine-local paths)
//   <b>.exports.json                       -> maps/                     (bytes)
//   RENAME_TABLE.md / RENAME_TABLE_<b>.md  -> maps/                     (bytes; daemon keeps the unsuffixed name)
//   pipeline_report.json                   -> maps/                     (JSON, minus environment/verdicts)
//   first-party/**                         -> first-party/              (bytes, whole tree, both directions)
//
// Write mode is the only way generated artifacts enter the repository, so it
// is also where "proven" is enforced. It refuses -- before writing anything --
// unless the fresh pipeline_report.json says every proof passed:
//   per bundle   lossless, beautifyEquivalent, syntax, astEquivalent, and
//                inferredNames wherever maps/inferred_<b>.json exists,
//                idsResolve wherever maps/ids_<b>.json exists (the short-keyed
//                inferred map is what the persistent ids resolve to), and
//                localNames wherever maps/locals_<b>.json exists
//   whole run    firstPartyTree, citations, lineAnchors, anchorCheckers,
//                anchorTargetMatches, appendixSets
// each exactly `pass`; plus a release version and a shipped-bundle hash per
// bundle (both only exist when the run had that bundle's PKG), and `package`
// naming the newest of those versions. `skipped` and a gate that never
// ran are refused like `fail`: the v0.8.3 promote committed
// beautifyEquivalent=skipped, and verdicts are left out of the artifact
// comparison below, so that comparison alone cannot notice one (check mode
// applies the rule separately, see below). `warn` from the
// inferred-name check is refused too. It means "nothing refuted, but a shape
// changed and needs a human re-read", and it is the only signal of an inferred
// name re-anchored onto a same-arity sibling that the SWAP check cannot tell
// apart. The re-read ends with `verify_inferred.mjs record`, after which the
// check passes -- so the review is on record before the promote, never implied.
//
// Check mode applies the same rule to the COMMITTED report, so a record that
// could not be promoted today (hand-edited, or from before this rule) fails the
// comparison even when every artifact matches.
//
// The bundles are at releases of their own (releases.mjs), so check mode judges
// every difference by the bundle it belongs to: rename/symbols/blocks/xref/
// exports/RENAME_TABLE by name, recon/ and first-party/ to the daemon, the
// report by its per-bundle fields. A bundle whose committed release is the one
// this run read must match exactly, whatever the other bundle does: a stale
// daemon is not excused by a cli retarget in flight. Only differences of a
// bundle that is moving, and report fields that cover the whole run while one
// is, are a pending retarget.
//
// Usage: node promote.mjs check|write <OUT> <reconstruction-dir> <bundle...>
// check exits 0 in sync; 1 when something differs that no version change
// explains (or the committed record could not be promoted, or names another
// release than the committed index of that bundle); 3 when every
// difference belongs to a retarget in flight; 4 when what is left belongs to
// a bundle this run read without a release version, so stale and pending
// cannot be told apart. It prints what differs. write copies and exits 0, or
// exits 1 without writing when the fresh report is not promotable.
import fs from "node:fs";
import path from "node:path";
import { FROZEN, bundlesAt, isRelease, newestOf, reportPackages } from "./releases.mjs";

const [MODE, OUT, ROOT, ...BUNDLES] = process.argv.slice(2);
if (!["check", "write"].includes(MODE) || !OUT || !ROOT || !BUNDLES.length) {
  console.error("usage: node promote.mjs check|write <OUT> <reconstruction-dir> <bundle...>");
  process.exit(2);
}

// fields that legitimately differ between machines or runs
const LOCAL = new Set(["source", "input", "out", "environment", "verdicts"]);
const strip = v => Array.isArray(v) ? v.map(strip)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => !LOCAL.has(k)).map(([k, x]) => [k, strip(x)]))
  : v;
const readJson = p => JSON.parse(fs.readFileSync(p, "utf8"));
const sameJson = (a, b) => JSON.stringify(strip(readJson(a))) === JSON.stringify(strip(readJson(b)));
const sameBytes = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));

// The report is compared like any JSON artifact, with one exception: a run
// without PKG never read a shipped bundle, so its `sha256.<b>.shipped` is null
// -- not a different hash, no hash. That field is left out of the comparison
// for such a run (the pretty hash still counts); the run records
// beautifyEquivalent=skipped and cannot be promoted, so nothing is lost.
// Returns the differing fields as { field, bundle }; bundle null for one that
// covers the whole run.
function reportDiffs(fresh, committed) {
  const f = strip(readJson(fresh)), c = strip(readJson(committed));
  for (const [b, h] of Object.entries(f.sha256 ?? {})) {
    if (h && h.shipped == null && c.sha256?.[b]) { delete h.shipped; delete c.sha256[b].shipped; }
  }
  if (JSON.stringify(f) === JSON.stringify(c)) return [];
  const out = [];
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const k of new Set([...Object.keys(f), ...Object.keys(c)])) {
    if (same(f[k], c[k])) continue;
    if (k === "packages" && !c.packages) out.push({ field: "packages (the committed report has only `package`: written before each bundle recorded its own release)", bundle: null });
    else if (["bundles", "sha256", "packages"].includes(k)) {
      for (const b of new Set([...Object.keys(f[k] ?? {}), ...Object.keys(c[k] ?? {})])) if (!same(f[k]?.[b], c[k]?.[b])) out.push({ field: `${k}.${b}`, bundle: b });
    } else out.push({ field: k, bundle: k === "firstPartyTree" ? "daemon" : null });
  }
  return out.length ? out : [{ field: "(key order)", bundle: null }];
}

// What a report must say before it may be (or may have been) promoted.
const PER_BUNDLE = ["lossless", "beautifyEquivalent", "syntax", "astEquivalent"];
const WHOLE_RUN = ["firstPartyTree", "citations", "lineAnchors", "anchorCheckers", "anchorTargetMatches", "appendixSets"];
function unpromotable(report) {
  const v = report.verdicts ?? {};
  const need = [];
  for (const b of BUNDLES) {
    for (const g of PER_BUNDLE) need.push(`${b}.${g}`);
    if (fs.existsSync(`${ROOT}/maps/inferred_${b}.json`)) need.push(`${b}.inferredNames`);
    if (fs.existsSync(`${ROOT}/maps/ids_${b}.json`)) need.push(`${b}.idsResolve`);
    if (fs.existsSync(`${ROOT}/maps/locals_${b}.json`)) need.push(`${b}.localNames`);
  }
  need.push(...WHOLE_RUN);
  // {bundle, text}: bundle null when it concerns the whole run
  const why = need.filter(g => v[g] !== "pass").map(g => ({ bundle: BUNDLES.find(b => g.startsWith(`${b}.`)) ?? null, text: `verdict ${g}=${v[g] ?? "(never ran)"}` }));
  // duoduo publishes plain semver releases; a pre-release (v0.9.0-rc.1) or a
  // four-part version is not one, and neither is the "unrecorded" stamp
  const packages = reportPackages(report);
  for (const b of BUNDLES) {
    if (!isRelease(packages[b])) why.push({ bundle: b, text: `${b}: package "${packages[b]}" is not a release version` });
    // a frozen bundle has no JavaScript of a later release to be proven from
    else if (!bundlesAt(packages[b]).includes(b)) why.push({ bundle: b, text: `${b}: package ${packages[b]} is later than ${FROZEN[b]}, the last release that ships it as a bundle` });
    if (!report.sha256?.[b]?.shipped) why.push({ bundle: b, text: `no sha256 of the shipped ${b}.js (run without its PKG)` });
    if (!report.sha256?.[b]?.pretty) why.push({ bundle: b, text: `no sha256 of ${b}.pretty.js` });
  }
  const newest = newestOf(BUNDLES.map(b => packages[b]));
  if (report.package !== newest) why.push({ bundle: null, text: `package "${report.package}" is not the newest of the bundles' releases (${newest})` });
  return why;
}

const pairs = []; // [fresh, committed, kind, bundle]
if (BUNDLES.includes("daemon")) pairs.push([`${OUT}/daemon.recon.js`, `${ROOT}/recon/daemon.recon.js`, "bytes", "daemon"]);
for (const b of BUNDLES) {
  for (const k of ["rename", "symbols", "blocks", "xref"]) pairs.push([`${OUT}/${k}_${b}.json`, `${ROOT}/maps/${k}_${b}.json`, "json", b]);
  pairs.push([`${OUT}/${b}.exports.json`, `${ROOT}/maps/${b}.exports.json`, "bytes", b]);
}
const table = b => (b === "daemon" ? "RENAME_TABLE.md" : `RENAME_TABLE_${b}.md`);
for (const b of BUNDLES) pairs.push([`${OUT}/${table(b)}`, `${ROOT}/maps/${table(b)}`, "bytes", b]);
pairs.push([`${OUT}/pipeline_report.json`, `${ROOT}/maps/pipeline_report.json`, "report", null]);

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(path.join(d, f)).isFile()).sort() : [];
const freshFp = `${OUT}/first-party`, committedFp = `${ROOT}/first-party`;
const fpFiles = new Set([...walk(freshFp), ...walk(committedFp)]);
for (const f of fpFiles) pairs.push([path.join(freshFp, f), path.join(committedFp, f), "bytes", "daemon"]);

const diffs = []; // `bundles`: whose differences these are (null: the whole run's)
for (const [fresh, committed, kind, bundle] of pairs) {
  const rel = path.relative(ROOT, committed);
  const at = { rel, fresh, committed, bundles: [bundle] };
  if (!fs.existsSync(fresh)) { diffs.push({ ...at, what: "not generated by this run", remove: true }); continue; }
  if (!fs.existsSync(committed)) { diffs.push({ ...at, what: "new (not committed)" }); continue; }
  if (kind === "report") {
    const fields = reportDiffs(fresh, committed);
    if (fields.length) diffs.push({ ...at, what: "differs", bundles: fields.map(f => f.bundle), note: fields.map(f => f.field).join(", ") });
  } else if (!(kind === "json" ? sameJson(fresh, committed) : sameBytes(fresh, committed))) diffs.push({ ...at, what: "differs" });
}

if (MODE === "write") {
  const freshReport = `${OUT}/pipeline_report.json`;
  const why = fs.existsSync(freshReport) ? unpromotable(readJson(freshReport)) : [{ bundle: null, text: `${freshReport} does not exist` }];
  if (why.length) {
    console.error(`  refusing to promote: the report of this run does not prove everything (${why.length}):`);
    for (const w of why) console.error(`    ${w.text}`);
    if (why.some(w => w.text.includes("inferredNames=warn"))) {
      console.error("  inferredNames=warn: re-read the names verify_inferred.mjs warned about, then record the");
      console.error("  reviewed shapes (verify_inferred.mjs record ...) and re-run.");
    }
    if (why.some(w => w.text.includes("localNames=warn"))) {
      console.error("  localNames=warn: entries of maps/locals_<bundle>.json no longer find their binding; name the");
      console.error("  locals again (name_locals.mjs tasks, then record) or drop the entries (name_locals.mjs prune).");
    }
    console.error("  nothing was written.");
    process.exit(1);
  }
  for (const d of diffs) {
    if (d.remove) { if (d.rel.startsWith("first-party")) fs.rmSync(d.committed); continue; }
    fs.mkdirSync(path.dirname(d.committed), { recursive: true });
    fs.copyFileSync(d.fresh, d.committed);
  }
  // prune directories the new tree no longer has
  for (const d of fs.existsSync(committedFp) ? fs.readdirSync(committedFp) : []) {
    const p = path.join(committedFp, d);
    if (fs.statSync(p).isDirectory() && fs.readdirSync(p).length === 0) fs.rmdirSync(p);
  }
  console.error(`  promoted ${diffs.length} changed artifact(s) into ${ROOT}`);
  for (const d of diffs.slice(0, 30)) console.error(`    ${d.remove ? "removed" : "wrote"}  ${d.rel}`);
  process.exit(0);
}

console.error(`  committed artifacts: ${pairs.length} compared, ${diffs.length} differ from this run`);
for (const d of diffs.slice(0, 30)) console.error(`    ${d.what.padEnd(26)} ${d.rel}${d.note ? `: ${d.note}` : ""}`);
if (diffs.length > 30) console.error(`    ... and ${diffs.length - 30} more`);
const committedReport = `${ROOT}/maps/pipeline_report.json`;
const bad = fs.existsSync(committedReport) ? unpromotable(readJson(committedReport)) : [];
if (bad.length) {
  console.error(`  committed maps/pipeline_report.json could not be promoted today (${bad.length}):`);
  for (const w of bad) console.error(`    ${w.text}`);
}
if (!diffs.length && !bad.length) process.exit(0);

// what explains a difference: the bundle it belongs to is at another release
// in this run (moving), or was read without one (unknown)
const freshPkg = fs.existsSync(`${OUT}/pipeline_report.json`) ? reportPackages(readJson(`${OUT}/pipeline_report.json`)) : {};
const committedPkg = fs.existsSync(committedReport) ? reportPackages(readJson(committedReport)) : {};
// a frozen bundle never moves past its last release: a run that says so was stamped wrongly
const state = b => (!isRelease(freshPkg[b]) ? "unknown" : freshPkg[b] === committedPkg[b] || !bundlesAt(freshPkg[b]).includes(b) ? "same" : "moving");
const states = BUNDLES.map(state);
const stateOf = b => (b !== null ? state(b) : states.includes("unknown") ? "unknown" : states.includes("moving") ? "moving" : "same");
const all = [...diffs.flatMap(d => d.bundles.map(b => ({ b, what: d.rel }))), ...bad.map(w => ({ b: w.bundle, what: w.text }))];
// Every committed index names the release it was generated from. A report that
// names another one for that bundle was edited by hand (or promoted halfway):
// the difference to this run would read as a retarget in flight, and is not one.
const disowned = BUNDLES.filter(b => fs.existsSync(`${ROOT}/maps/symbols_${b}.json`))
  .map(b => ({ b, v: readJson(`${ROOT}/maps/symbols_${b}.json`).version })).filter(x => x.v !== committedPkg[x.b]);
if (disowned.length) {
  for (const { b, v } of disowned) console.error(`  committed maps/pipeline_report.json says ${b} is at ${committedPkg[b] || "(no release)"}, but maps/symbols_${b}.json was generated from ${v}: not a retarget`);
  process.exit(1);
}
const unexplained = all.filter(x => stateOf(x.b) === "same");
if (unexplained.length) {
  const own = [...new Set(unexplained.map(x => x.b).filter(Boolean))];
  if (states.some(x => x !== "same")) console.error(`  ${own.map(b => `${b} is at ${committedPkg[b]}${freshPkg[b] === committedPkg[b] ? " in both" : `, and this run says ${freshPkg[b]}, which has no ${b} bundle`}`).join("; ")}, so these are not a retarget: ${[...new Set(unexplained.map(x => x.what))].slice(0, 5).join(", ")}`);
  process.exit(1);
}
process.exit(all.some(x => stateOf(x.b) === "unknown") ? 4 : 3);
