// Pair the top-level declarations of two consecutive releases, five layers deep.
//
// Shared by history_chain.mjs (which chains these pairings release by release
// back to the first one) and pair_releases.mjs (which bump.sh runs for the one
// step of a version bump). One implementation, so the chain that was checked
// against the hand-carried v0.8.3 map (125 of 125 agree; after the layered
// rewrite, 723 of 723 at v0.8.6 -> v0.8.7 and 481 of 481 at v0.8.3 -> v0.8.4
// against both releases' inferred maps, VERIFICATION.md 5.2) is the one the
// bump proposes from.
//
// The layers run in order, and each accepts only the pairs that are unique at
// that layer before the next one sees what is left (the drill-down order of
// BinDiff: the most exact matcher first, each later one confined to the
// declarations no earlier one claimed):
//
//   1. identical       fingerprint_match.mjs: the same structural signature,
//                      unique on both sides. A new body that several old
//                      declarations match uniquely (two old copies, one left)
//                      is a twin for layer 2, not identical: before, the last
//                      old copy in iteration order took it (v0.2.12 -> v0.3.0:
//                      the daemon-writer lock's staleness check took the new
//                      copy of the drain lock's, and the writer lock's new
//                      check, which reads boot_id, inherited the drain lock's
//                      history).
//   2. twin by order   a body several declarations share (`e => X.includes(e)`
//                      twins): the twin inside the window between the nearest
//                      settled neighbours (layer 1, layer 3, and the twins
//                      this layer accepted in an earlier round) wins when it
//                      is the only unclaimed one there; when several new twins
//                      have the same old one as their only candidate, the one
//                      with the narrowest window takes it if that window is
//                      unique, else none does. Accepted pairs shrink the other
//                      twins' candidate sets and narrow their windows, and the
//                      rule is repeated until nothing changes, so the result
//                      does not depend on the order the names are asked in.
//                      A twin position leaves open then goes, again to a
//                      fixpoint, to the one unclaimed old copy whose old
//                      callers' new counterparts (layers 1 to 3 and this
//                      layer) refer to it, when no other open twin has that
//                      evidence for the same copy; then, the same way, by
//                      callees: the one unclaimed old copy that refers to a
//                      declaration whose settled counterpart the twin refers
//                      to (a signature hides which declaration a body calls,
//                      so `e => X(e)` over two different X are twins). Two
//                      bodies with the same
//                      signature are never paired by a later layer: a twin
//                      layer 2 cannot settle stays unsettled.
//   3. positional      pair_changes.mjs: a changed declaration between the
//                      same two matched neighbours, when the counts agree.
//   4. assignment      among the old declarations no layer claimed and the
//                      new declarations of one window (the gap between the
//                      same two matched neighbours; a window whose neighbours
//                      are out of order is widened by 400 declarations on each
//                      side), a global minimum-cost assignment instead of a
//                      greedy best-per-name in bundle order: cost 1 - similarity
//                      for every comparable pair (not only the pairs above
//                      `min`), a dummy row and column per declaration at half
//                      the creation factor, solved with the Hungarian
//                      algorithm. So a removal plus an addition costs the
//                      whole factor and a pair is assigned only when its cost
//                      is below that, i.e. similarity above 1 - creation; the
//                      factor is the assignment's cutoff, borrowed from git
//                      range-diff's --creation-factor (which charges the full
//                      factor per dummy; here each dummy carries half so the
//                      factor is the price of one unpaired old plus one
//                      unpaired new declaration). Default 0.6, a parameter.
//                      At the defaults its cutoff 0.4 lies below `min` 0.5, so
//                      it decides which pairs occupy rows and columns in the
//                      assignment but not which are reported: a pair between
//                      the cutoff and `min` is assigned and then refused by
//                      the acceptance rule (abstention "below min"); set below
//                      1 - min it tightens the pairing. Similarity is the weighted
//                      Jaccard of decl_features.mjs over property names,
//                      strings, numbers and globals, or, when either side has
//                      fewer than three features and both carry a relaxed
//                      profile (decl_features.mjs `r`), the relaxed similarity of
//                      relaxed_signature.mjs (mean of the Weisfeiler-Lehman
//                      multiset Jaccard and the normalised-token LCS ratio);
//                      when only one side has fewer than three features, the
//                      other carries no relaxed profile, so the feature
//                      similarity is used (v0.5.2 -> v0.5.3: an initialiser
//                      holding one string, which gained three numbers, was
//                      comparable with nothing and its history went to a new
//                      initialiser of the same shape).
//                      An assigned pair is accepted only when it also passes
//                      the acceptance rule: similarity at least `min`
//                      (`relaxedMin` for a relaxed pair) and leading the
//                      runner-up of both its row and its column by `lead`,
//                      or, short of the lead, when an old caller's new
//                      counterpart (layers 1 to 3) refers to the new side
//                      and no competitor within `lead` in that row or column
//                      has that caller evidence (recorded as tieBreak
//                      "callers" with the runner-up's score; v0.8.0 -> v0.8.1:
//                      isMergeableDrainBatch, 0.615 against 0.556); a
//                      feature pair whose body grew a lot (Jaccard below `min`
//                      but at least 0.25, overlap coefficient at least 0.75:
//                      most of the smaller side is in the larger) is judged on
//                      the mean of Jaccard and overlap instead, inside a strict
//                      window only, and records the overlap. Family
//                      (code vs data) must agree, arity may differ by one; data
//                      declarations (constants, tables) are not followed.
//                      The split rule then corrects an extraction: when an
//                      accepted feature pair O -> A has an unassigned new B
//                      in the same assignment that reaches A through
//                      references (decl_features.mjs `c`) and either is
//                      called by the image of an old caller of O (A is not),
//                      or has features mostly O's (overlap at least 0.75)
//                      and with the declarations on its paths to A explains
//                      O better than A alone by `lead`, B (the wrapper that
//                      kept O's callers, signature and return contract) is
//                      O's successor and A is new code extracted from O.
//                      Caller evidence here uses only the counterparts of
//                      layers 1 to 3, so it does not depend on the order the
//                      windows are solved in.
//   5. moved           the same assignment once more over everything layer 4
//                      left unclaimed on both sides, with no window at all, for
//                      a declaration upstream moved to another module (its
//                      window then holds nothing comparable). Feature
//                      similarity only, at the stricter `movedMin` (default
//                      0.6), the lead rule against every leftover candidate of
//                      the bundle. It runs after every window is solved.
//                      Then, over the finished pairing: the split rule once
//                      more on caller evidence alone (the candidate must
//                      share a feature with O), and the contradiction rule,
//                      which refuses a layer 4 or 5 pair O -> A when O's old
//                      callers all have counterparts, none refers to A, and
//                      every new caller of A is the counterpart of an old
//                      declaration that did not refer to O (v0.7.1 -> v0.8.0:
//                      the provider-prefix rewriter, inlined into its only
//                      caller, and the new isProviderQualifiedModelId).
//
// makeStep().resolve(name) returns the old counterpart of a new name as
// { old, how, layer, score?, overlap?, basis?, wl?, lcs?, split?, tieBreak?,
// runnerUp? } where how is
// "identical" | "identical (twin by order)" | "positional" | "similar" and
// layer is 1..5; basis is "features" or "relaxed" for a layer-4 or layer-5
// pair. { untraceable } says the walk must stop without meaning the name is
// new: a data declaration, a thin one with no relaxed profile, or a twin no
// layer settled while an old copy of its body has no successor. undefined
// means no counterpart was found (new code, a new copy of a shared body, or a
// rewrite below the thresholds); abstained(name) then gives the best
// candidate, its score and why it was not accepted.
import { declFeatures } from "./decl_features.mjs";
import { relaxedSimilarity } from "./relaxed_signature.mjs";
import fs from "node:fs";

export const W = { p: 1, s: 1.5, n: 0.5, g: 0.5 };
export const CREATION = 0.6;
export const RELAXED_MIN = 0.6;
export const MOVED_MIN = 0.6;
export function score(x, y) {
  let inter = 0, union = 0;
  for (const k of Object.keys(W)) {
    const A = new Set(x[k]), B = new Set(y[k]);
    for (const t of A) { union += W[k]; if (B.has(t)) inter += W[k]; }
    for (const t of B) if (!A.has(t)) union += W[k];
  }
  return union ? inter / union : 0;
}
export function overlap(x, y) {
  let inter = 0, a = 0, b = 0;
  for (const k of Object.keys(W)) {
    const A = new Set(x[k]), B = new Set(y[k]);
    a += A.size * W[k]; b += B.size * W[k];
    for (const t of A) if (B.has(t)) inter += W[k];
  }
  const m = Math.min(a, b);
  return m ? inter / m : 0;
}
export const thin = f => (f.p.length + f.s.length + f.n.length + f.g.length) < 3;
export const family = k => /function|class|module-init/.test(k) ? "code" : "data";

export function loadFeatures(prettyPath) { return declFeatures(fs.readFileSync(prettyPath, "utf8")); }

// Minimum-cost assignment of a square matrix (Hungarian algorithm with
// potentials, O(n^3)); returns rowToCol. Exported for tests.
export function hungarian(cost) {
  const n = cost.length;
  if (!n) return [];
  const INF = Number.POSITIVE_INFINITY;
  const u = new Float64Array(n + 1), v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(INF);
    const used = new Uint8Array(n + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const rowToCol = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

// A step: fp (fingerprint_match output), pairs (pair_changes output), FO/FN
// (decl_features of old and new). Layers 1 to 3 are built once; the first
// resolve() of a layer 4 or 5 name solves every window, layer 5 and the final
// passes, in bundle order, so the result does not depend on the names asked.
export function makeStep({ fp, pairs, FO, FN, min = 0.5, lead = 0.1, creation = CREATION, relaxedMin = RELAXED_MIN, movedMin = MOVED_MIN }) {
  const identical = new Map(), changed = new Map(), twins = new Map();
  // a new declaration that several old ones match uniquely (two old copies of
  // one body, one copy left) is a twin, not identical: which old copy it
  // continues is decided by position in layer 2, never by iteration order
  const uniqueOld = new Map();
  for (const [old, m] of Object.entries(fp.matched ?? {})) {
    if (m.unique) (uniqueOld.get(m.new) ?? uniqueOld.set(m.new, []).get(m.new)).push(old);
    else for (const nu of m.new) (twins.get(nu) ?? twins.set(nu, []).get(nu)).push(old);
  }
  for (const [nu, olds] of uniqueOld) {
    if (olds.length === 1) identical.set(nu, olds[0]);
    else for (const old of olds) (twins.get(nu) ?? twins.set(nu, []).get(nu)).push(old);
  }
  for (const [old, nu] of Object.entries(pairs?.pairs ?? {})) if (!identical.has(nu)) changed.set(nu, old);
  const claimedOld = new Set([...identical.values(), ...changed.values()]);
  const cache = new Map();
  const abstain = new Map();

  function windowOf(name) {
    const f = FN.decls[name];
    if (!f) return null;
    const order = FN.order, idx = f.i;
    const oldIdx = n => { const o = identical.get(n) ?? changed.get(n) ?? twinOf.get(n); return o && FO.decls[o] ? FO.decls[o].i : null; };
    let lo = null, hi = null;
    for (let j = idx - 1; j >= 0 && lo === null; j--) lo = oldIdx(order[j]);
    for (let j = idx + 1; j < order.length && hi === null; j++) hi = oldIdx(order[j]);
    if (lo === null) lo = -1;
    if (hi === null) hi = FO.order.length;
    const strict = hi > lo;
    if (!strict) { lo = Math.max(-1, lo - 400); hi = Math.min(FO.order.length, hi + 400); }
    return { lo, hi, strict };
  }

  // layer 2, to a fixpoint: a twin is accepted when it is the only unclaimed
  // candidate inside its window; when several new twins have the same old one
  // as their only candidate, the one whose window is the narrowest takes it
  // (a unique narrowest window: the best-anchored position), else none does
  const twinOf = new Map();
  {
    const windows = new Map();
    let progress = true;
    while (progress) {
      progress = false;
      // the windows of the twins still open, between the nearest neighbours
      // any layer settled so far (layer 1, layer 3, and the twins accepted in
      // the earlier rounds): a settled twin narrows its neighbours' windows
      for (const name of twins.keys()) if (!twinOf.has(name)) { const w = windowOf(name); if (w) windows.set(name, w); }
      const want = new Map(); // old -> [new...]
      for (const [name, w] of windows) {
        if (twinOf.has(name)) continue;
        const inside = twins.get(name).filter(o => !claimedOld.has(o) && FO.decls[o] && FO.decls[o].i > w.lo && FO.decls[o].i < w.hi);
        if (inside.length === 1) (want.get(inside[0]) ?? want.set(inside[0], []).get(inside[0])).push(name);
      }
      for (const [old, names] of want) {
        let pick = names[0];
        if (names.length > 1) {
          const width = n => { const w = windows.get(n); return (w.strict ? 0 : 1e6) + (w.hi - w.lo); };
          names.sort((x, y) => width(x) - width(y));
          if (width(names[0]) === width(names[1])) continue;
          pick = names[0];
        }
        twinOf.set(pick, old); claimedOld.add(old); progress = true;
      }
    }
  }

  // reverse reference indexes (who refers to a declaration), built on first use,
  // and the new counterpart of an old declaration through the pairs layers 1
  // to 3 fixed before any window is solved (not layer 4 or 5 pairs, so caller
  // evidence does not depend on the order the windows are solved in)
  let CO = null, CN = null;
  const reverse = F => { const m = new Map(); for (const n of F.order) for (const x of F.decls[n].c ?? []) (m.get(x) ?? m.set(x, new Set()).get(x)).add(n); return m; };
  const callersOld = () => CO ??= reverse(FO);
  const callersNew = () => CN ??= reverse(FN);
  let settledOld = null;
  const settledNew = o => {
    if (!settledOld) { settledOld = new Map(); for (const m of [identical, changed, twinOf]) for (const [n, x] of m) settledOld.set(x, n); }
    return settledOld.get(o);
  };
  // caller evidence: the new images of O's old callers, and whether one of
  // them refers to the new declaration A
  const imagesOf = O => { const s = new Set(); for (const oc of callersOld().get(O) ?? []) { const n = settledNew(oc); if (n) s.add(n); } return s; };
  const callerAgrees = (O, A) => { const im = imagesOf(O); return [...(callersNew().get(A) ?? [])].some(x => im.has(x)); };
  // layer 2, caller fallback, to a fixpoint: a twin position cannot settle
  // takes the one unclaimed old copy whose old callers' images refer to it,
  // when no other open twin has caller evidence for that copy
  {
    const open = n => !identical.has(n) && !changed.has(n) && !twinOf.has(n);
    let progress = true;
    while (progress) {
      progress = false;
      for (const [name, olds] of twins) {
        if (!open(name)) continue;
        const cand = olds.filter(o => !claimedOld.has(o) && callerAgrees(o, name));
        if (cand.length !== 1) continue;
        const o = cand[0];
        if ([...twins].some(([n2, o2]) => n2 !== name && open(n2) && o2.includes(o) && callerAgrees(o, n2))) continue;
        twinOf.set(name, o); claimedOld.add(o); settledOld = null; progress = true;
      }
    }
    // then callees, to a fixpoint: a structural signature hides which
    // declarations a body refers to, so `e => X(e)` over two different X are
    // twins. A twin still open takes the one unclaimed old copy that refers
    // to a declaration whose settled counterpart this twin refers to, when no
    // other open twin has that evidence for the copy (v0.8.3 -> v0.8.4: the
    // wrapper over isAgentRuntime continues the old wrapper over it; the one
    // over the new isModelRuntime is new)
    const calleeAgrees = (O, A) => { const ac = new Set(FN.decls[A]?.c ?? []); return (FO.decls[O]?.c ?? []).some(x => { const n = settledNew(x); return n && ac.has(n); }); };
    progress = true;
    while (progress) {
      progress = false;
      for (const [name, olds] of twins) {
        if (!open(name)) continue;
        const cand = olds.filter(o => !claimedOld.has(o) && calleeAgrees(o, name));
        if (cand.length !== 1) continue;
        const o = cand[0];
        if ([...twins].some(([n2, o2]) => n2 !== name && open(n2) && o2.includes(o) && calleeAgrees(o, n2))) continue;
        twinOf.set(name, o); claimedOld.add(o); settledOld = null; progress = true;
      }
    }
  }
  // caller contradiction, judged once the whole step is paired (every layer):
  // O has old callers, every one has a counterpart, none of them refers to A,
  // and every new caller of A is the counterpart of an old declaration that
  // did not refer to O (O's callers all survive and stopped using it, and A
  // is used only by code that existed before without using O)
  const callersContradict = (O, A, newOf, oldOf) => {
    const oc = [...(callersOld().get(O) ?? [])];
    if (!oc.length || oc.some(x => !newOf.get(x))) return false;
    const ac = [...(callersNew().get(A) ?? [])];
    if (!ac.length || oc.some(x => ac.includes(newOf.get(x)))) return false;
    return ac.every(n => { const x = oldOf.get(n); return x && !(FO.decls[x]?.c ?? []).includes(O); });
  };

  // layer 4: one assignment per window
  const solved = new Map(); // window key -> true
  const assigned = new Map(); // new -> result
  const comparable = (f, of) => family(of.kind) === family(f.kind) && !(f.arity != null && of.arity != null && Math.abs(f.arity - of.arity) > 1);
  const sameBody = (n, o) => twins.get(n)?.includes(o);
  function similarity(f, of) {
    if (thin(f) || thin(of)) {
      // one side thin, the other not: no relaxed profile to compare, so the
      // features both carry are compared instead (a thin declaration that
      // grew past the threshold, like an initialiser that gained constants)
      if (!f.r || !of.r) return thin(f) && thin(of) ? null : { sim: score(f, of), overlap: overlap(f, of), basis: "features" };
      const r = relaxedSimilarity(f.r, of.r);
      return { sim: r.sim, basis: "relaxed", wl: r.wl, lcs: r.lcs };
    }
    return { sim: score(f, of), overlap: overlap(f, of), basis: "features" };
  }
  // the assignment of `rows` (old names) to `cols` (new names); `w.strict`
  // enables the overlap rule, `floor` is the minimum of a feature pair, and
  // `basisOnly` restricts the basis (layer 5: features only)
  function assign(rows, cols, { strict, floor, layer, basisOnly }) {
    const R = rows.length, C = cols.length;
    if (!R || !C) { for (const n of cols) abstain.set(n, { reason: "no comparable candidate" }); return; }
    const S = Array.from({ length: R }, () => new Array(C).fill(null));
    for (let i = 0; i < R; i++) {
      const of = FO.decls[rows[i]];
      for (let j = 0; j < C; j++) {
        const f = FN.decls[cols[j]];
        if (!comparable(f, of) || sameBody(cols[j], rows[i])) continue;
        const s = similarity(f, of);
        if (s && (!basisOnly || s.basis === basisOnly)) S[i][j] = s;
      }
    }
    // the score a pair is judged by: the feature Jaccard, or, for a feature
    // pair below `floor` whose overlap coefficient qualifies it (strict window,
    // overlap >= 0.75, Jaccard >= 0.25), the mean of Jaccard and overlap; a
    // relaxed pair's relaxed similarity
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const s = S[i][j];
      if (!s) continue;
      s.eff = s.basis === "features" && s.sim < floor && strict && s.overlap >= 0.75 && s.sim >= 0.25 ? (s.sim + s.overlap) / 2 : s.sim;
      s.byOverlap = s.eff !== s.sim;
    }
    const feasible = s => s && s.eff >= (s.basis === "relaxed" ? relaxedMin : floor);
    // the cost matrix holds every comparable pair, not only the feasible ones:
    // cost 1 - score, and a dummy per declaration at creation / 2, so a
    // removal plus an addition costs `creation` and a pair is assigned only
    // when its cost is below that (score above 1 - creation; the creation
    // factor is the assignment's cutoff, min and lead decide acceptance below)
    const BIG = 1e6, N = R + C;
    const cost = Array.from({ length: N }, () => new Array(N).fill(BIG));
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (S[i][j]) cost[i][j] = 1 - S[i][j].eff;
    for (let i = 0; i < R; i++) cost[i][C + i] = creation / 2;
    for (let j = 0; j < C; j++) cost[R + j][j] = creation / 2;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) cost[R + j][C + i] = 0;
    const rowToCol = hungarian(cost);
    // the acceptance rule: the score reaches the floor and leads the runner-up
    // of its row and of its column by `lead` (or has none)
    const rowRunner = (i, j) => { let b = null; for (let jj = 0; jj < C; jj++) if (jj !== j && S[i][jj] && (b === null || S[i][jj].eff > b)) b = S[i][jj].eff; return b; };
    const colRunner = (i, j) => { let b = null; for (let ii = 0; ii < R; ii++) if (ii !== i && S[ii][j] && (b === null || S[ii][j].eff > b)) b = S[ii][j].eff; return b; };
    const colBest = new Array(C).fill(null);
    for (let j = 0; j < C; j++) for (let i = 0; i < R; i++) if (S[i][j] && (colBest[j] === null || S[i][j].eff > colBest[j].eff)) colBest[j] = { i, ...S[i][j] };
    const record = s => ({ score: +s.sim.toFixed(3), basis: s.basis, ...(s.byOverlap ? { overlap: +s.overlap.toFixed(3) } : {}), ...(s.basis === "relaxed" ? { wl: s.wl, lcs: s.lcs } : {}) });
    for (let i = 0; i < R; i++) {
      const j = rowToCol[i];
      if (j < 0 || j >= C) continue;
      const s = S[i][j];
      if (!feasible(s)) { abstain.set(cols[j], { best: rows[i], ...record(s), layer, reason: "below min" }); continue; }
      const runner = Math.max(rowRunner(i, j) ?? -1, colRunner(i, j) ?? -1);
      const leads = runner < 0 || s.eff - runner >= lead;
      // caller tie-break: a pair that does not lead by `lead` is accepted when
      // an image of an old caller of its row refers to its column and no
      // competitor within `lead` (in its row or its column) has that evidence
      // (v0.8.0 -> v0.8.1: isMergeableDrainBatch, 0.615 against 0.556)
      let tieBreak = false;
      if (!leads && callerAgrees(rows[i], cols[j])) {
        tieBreak = true;
        for (let jj = 0; jj < C && tieBreak; jj++) if (jj !== j && S[i][jj] && S[i][jj].eff > s.eff - lead && callerAgrees(rows[i], cols[jj])) tieBreak = false;
        for (let ii = 0; ii < R && tieBreak; ii++) if (ii !== i && S[ii][j] && S[ii][j].eff > s.eff - lead && callerAgrees(rows[ii], cols[j])) tieBreak = false;
      }
      if (leads || tieBreak) { assigned.set(cols[j], { old: rows[i], how: "similar", layer, ...record(s), ...(tieBreak ? { tieBreak: "callers", runnerUp: +(+runner).toFixed(3) } : {}) }); claimedOld.add(rows[i]); abstain.delete(cols[j]); }
      else abstain.set(cols[j], { best: rows[i], ...record(s), layer, reason: `runner-up too close (${(+runner).toFixed(3)})` });
    }
    // the split rule: upstream extracted a helper A (sometimes a chain of
    // helpers) out of old O and left a wrapper B that keeps O's callers,
    // signature and return contract. A holds most of O's body, so it wins the
    // assignment; B is the successor (README.md 跟随上游升级 step 2). For an
    // accepted feature pair O -> A, a candidate B is a new declaration of this
    // assignment, not assigned, comparable with O, from which A is reachable
    // through references (decl_features.mjs `c`) via unassigned new
    // declarations of this assignment only. B qualifies on either evidence:
    //   callers   a settled image of an old caller of O refers to B, and none
    //             refers to A (v0.8.8 -> v0.8.9: isJobScheduleDue, whose old
    //             caller's image calls it, two calls above the extracted
    //             computeScheduleNextDue);
    //   features  B is not thin, its own features are mostly O's (overlap of
    //             B into O at least 0.75), and B together with the
    //             declarations on its paths to A explains O better than A
    //             alone by `lead` (v0.8.9 -> v0.8.10: readGlobalUsageTotals and
    //             the extracted addUsageSummaryTotals).
    // Caller evidence wins over feature evidence; among several candidates of
    // the deciding kind the best union wins for features, and a tie, or more
    // than one candidate on caller evidence, moves nothing. A is then new code
    // extracted from O.
    const merged = (x, y) => Object.fromEntries(Object.keys(W).map(k => [k, [...new Set([...x[k], ...y[k]])]]));
    const colSet = new Set(cols);
    const open = n => colSet.has(n) && !assigned.has(n);
    for (let i = 0; i < R; i++) {
      const j = rowToCol[i];
      if (j < 0 || j >= C) continue;
      const O = rows[i], A = cols[j], r = assigned.get(A);
      if (!r || r.old !== O || r.basis !== "features") continue;
      const of = FO.decls[O], fa = FN.decls[A];
      // the new images of O's old callers, through every pair settled so far
      const images = new Set();
      for (const oc of callersOld().get(O) ?? []) { const n = settledNew(oc); if (n) images.add(n); }
      const imageCalls = n => [...(callersNew().get(n) ?? [])].some(x => images.has(x));
      if (imageCalls(A)) continue;
      // the open declarations that reach A, with the declarations on their paths
      const reach = new Map([[A, new Set([A])]]); // node -> declarations on its paths to A
      let grew = true;
      while (grew) {
        grew = false;
        for (const B of cols) {
          if (B === A || !open(B)) continue;
          const via = (FN.decls[B].c ?? []).filter(x => reach.has(x));
          if (!via.length) continue;
          const on = new Set([B]); for (const x of via) for (const y of reach.get(x)) on.add(y);
          if (!reach.has(B) || reach.get(B).size < on.size) { reach.set(B, on); grew = true; }
        }
      }
      const byCallers = [], byFeatures = [];
      for (const [B, on] of reach) {
        if (B === A) continue;
        const fb = FN.decls[B];
        if (!comparable(fb, of)) continue;
        let u = fb; for (const x of on) u = merged(u, FN.decls[x]);
        const cand = { B, union: score(u, of), sim: score(fb, of), overlap: overlap(fb, of) };
        if (imageCalls(B)) byCallers.push({ ...cand, evidence: "callers" });
        else if (!thin(fb) && cand.overlap >= 0.75 && cand.union >= S[i][j].eff + lead) byFeatures.push({ ...cand, evidence: "features" });
      }
      let best = null;
      if (byCallers.length) { if (byCallers.length === 1) best = byCallers[0]; }
      else if (byFeatures.length) {
        byFeatures.sort((x, y) => y.union - x.union);
        if (byFeatures.length === 1 || byFeatures[0].union > byFeatures[1].union) best = byFeatures[0];
      }
      if (!best) continue;
      assigned.delete(A);
      assigned.set(best.B, { old: O, how: "similar", layer, score: +best.sim.toFixed(3), basis: "features", split: { extracted: A, evidence: best.evidence, union: +best.union.toFixed(3), overlap: +best.overlap.toFixed(3) } });
      abstain.delete(best.B);
      abstain.set(A, { best: O, ...record(S[i][j]), layer, reason: `extracted from ${O}, whose successor is the wrapper ${best.B} (${best.evidence})` });
    }
    for (let j = 0; j < C; j++) if (!assigned.has(cols[j]) && !abstain.has(cols[j])) {
      const b = colBest[j];
      abstain.set(cols[j], b ? { best: rows[b.i], ...record(b), layer, reason: feasible(b) ? "assigned elsewhere" : "below min" } : { layer, reason: "no comparable candidate" });
    }
  }
  const followable = n => { const f = FN.decls[n]; return f && family(f.kind) !== "data" && !(thin(f) && !f.r); };
  const unclaimedNew = n => !identical.has(n) && !changed.has(n) && !twinOf.has(n) && !assigned.has(n);
  function solveWindow(name) {
    const w = windowOf(name);
    if (!w) return;
    const key = `${w.lo}:${w.hi}:${w.strict}`;
    if (solved.has(key)) return;
    solved.set(key, true);
    // the new names of this window still unclaimed, in bundle order
    const cols = [];
    for (const n of FN.order) {
      if (!unclaimedNew(n) || !followable(n)) continue;
      const wn = windowOf(n);
      if (wn && wn.lo === w.lo && wn.hi === w.hi && wn.strict === w.strict) cols.push(n);
    }
    const rows = [];
    for (let j = w.lo + 1; j < w.hi; j++) {
      const on = FO.order[j], of = FO.decls[on];
      if (claimedOld.has(on) || !of || family(of.kind) === "data") continue;
      rows.push(on);
    }
    assign(rows, cols, { strict: w.strict, floor: min, layer: 4 });
  }
  let movedDone = false;
  function solveMoved() {
    if (movedDone) return;
    movedDone = true;
    for (const n of FN.order) if (unclaimedNew(n) && followable(n)) solveWindow(n);
    const cols = FN.order.filter(n => unclaimedNew(n) && followable(n) && !thin(FN.decls[n]));
    const rows = FO.order.filter(o => !claimedOld.has(o) && FO.decls[o] && family(FO.decls[o].kind) !== "data" && !thin(FO.decls[o]));
    const before = new Map(cols.map(n => [n, abstain.get(n)]));
    assign(rows, cols, { strict: false, floor: movedMin, layer: 5, basisOnly: "features" });
    // the window's reason stays when it named a candidate and layer 5 did not
    for (const [n, a] of before) if (a?.best && !assigned.has(n) && !abstain.get(n)?.best) abstain.set(n, a);
    // the contradiction rule, over the finished pairing: a layer 4 or 5 pair
    // (not one the split rule moved) is refused when callersContradict holds
    // (v0.7.1 -> v0.8.0: the old provider-prefix rewriter was inlined into its
    // only caller normalizeNotifyChannelTarget, and the new
    // isProviderQualifiedModelId scored 0.75 against it). Judged against the
    // pairing as it stands before this pass, so the order of the pairs does
    // not matter; the old declaration stays unclaimed and A is new code.
    const newOf = new Map(), oldOf = new Map();
    for (const m of [identical, changed, twinOf]) for (const [n, x] of m) { newOf.set(x, n); oldOf.set(n, x); }
    for (const [n, r] of assigned) { newOf.set(r.old, n); oldOf.set(n, r.old); }
    // the split rule once more, on caller evidence only, now that every caller
    // has its counterpart: inside a window it sees only the counterparts of
    // layers 1 to 3 (v0.4.2 -> v0.4.3: buildSdkConfigReport, whose old caller
    // was itself paired by layer 4). Candidates are the unassigned new
    // declarations that reach A through unassigned new declarations and share
    // at least one feature with O (v0.8.3 -> v0.8.4, cli: the old `spine show`
    // handler was split into a flag parser and an executor, and the subcommand
    // dispatcher above them, which shares nothing with it, is no successor).
    // Module initialisers too (v0.7.1 -> v0.8.0: without it, the initialiser
    // holding "claudeDelivery" and "impliedModel" moved to an aggregator that
    // imports the module now holding both strings).
    const unassigned = n => !identical.has(n) && !changed.has(n) && !twinOf.has(n) && !assigned.has(n) && FN.decls[n] && family(FN.decls[n].kind) !== "data";
    for (const [A, r] of [...assigned]) {
      if (r.split || r.basis !== "features") continue;
      const O = r.old, of = FO.decls[O];
      const images = new Set(); for (const oc of callersOld().get(O) ?? []) { const n = newOf.get(oc); if (n) images.add(n); }
      const imageCalls = n => [...(callersNew().get(n) ?? [])].some(x => images.has(x));
      if (!images.size || imageCalls(A)) continue;
      const reach = new Set([A]), queue = [A];
      while (queue.length) { const x = queue.shift(); for (const B of callersNew().get(x) ?? []) if (!reach.has(B) && unassigned(B)) { reach.add(B); queue.push(B); } }
      const cands = [...reach].filter(B => B !== A && comparable(FN.decls[B], of) && score(FN.decls[B], of) > 0 && imageCalls(B));
      if (cands.length !== 1) continue;
      const B = cands[0];
      assigned.delete(A);
      assigned.set(B, { old: O, how: "similar", layer: r.layer, score: +score(FN.decls[B], of).toFixed(3), basis: "features", split: { extracted: A, evidence: "callers" } });
      abstain.delete(B);
      abstain.set(A, { best: O, score: r.score, basis: r.basis, layer: r.layer, reason: `extracted from ${O}, whose successor is the wrapper ${B} (callers)` });
      newOf.set(O, B); oldOf.delete(A); oldOf.set(B, O);
    }
    const refused = [...assigned].filter(([A, r]) => !r.split && callersContradict(r.old, A, newOf, oldOf));
    for (const [A, r] of refused) {
      assigned.delete(A); claimedOld.delete(r.old);
      const { old: o, how, layer, ...rest } = r;
      abstain.set(A, { best: o, ...rest, layer, reason: `call graph contradicts ${o}: its callers survive without using it, and the code that uses this declaration did not use it` });
    }
  }

  // the old counterpart of a new name, or undefined; `untraceable` says why a
  // walk may stop here without meaning the name is new
  function resolve(name) {
    if (cache.has(name)) return cache.get(name);
    let r;
    let old = identical.get(name);
    if (old !== undefined) r = { old, how: "identical", layer: 1 };
    else if ((old = twinOf.get(name)) !== undefined) r = { old, how: "identical (twin by order)", layer: 2 };
    else if ((old = changed.get(name)) !== undefined) r = { old, how: "positional", layer: 3 };
    else {
      const f = FN.decls[name];
      if (!f || family(f.kind) === "data" || (thin(f) && !f.r)) r = { untraceable: `${f ? f.kind : "declaration"} with too few features to follow` };
      else {
        // the whole step, in bundle order, so the result does not depend on
        // which name is asked first and the contradiction pass has run
        solveMoved();
        r = assigned.get(name);
        // a twin no layer settled is not new code while an old copy of its body
        // is left without a successor: the walk stops without a birth. When
        // every old copy has its own successor, this one is a new copy (v0.8.3
        // -> v0.8.4: isAgentRuntime kept the old copy and isModelRuntime, the
        // same body over a new list, is new, as @openduo/protocol's source says)
        if (!r && twins.has(name)) {
          const olds = twins.get(name);
          // an old copy whose referenced declarations all have counterparts,
          // none of which this twin refers to, is not its predecessor either
          // (v0.8.3 -> v0.8.4: the old wrapper over the old wrapper, which
          // upstream removed, beside the new wrapper over isModelRuntime)
          const contradicted = o => { const oc = FO.decls[o]?.c ?? []; if (!oc.length) return false; const ac = new Set(FN.decls[name]?.c ?? []); const im = oc.map(x => settledNew(x)); return im.every(Boolean) && !im.some(n => ac.has(n)); };
          if (olds.every(o => claimedOld.has(o) || contradicted(o))) abstain.set(name, { reason: `a body shared with ${olds.length} old declaration${olds.length > 1 ? "s" : ""}, each paired with another new copy or referring to other code` });
          else r = { untraceable: `a body shared with ${olds.length} old declaration${olds.length > 1 ? "s" : ""}, none settled by position` };
        }
      }
    }
    cache.set(name, r);
    return r;
  }
  const abstained = name => abstain.get(name);
  return { identical, changed, twins, twinOf, claimedOld, resolve, windowOf, abstained };
}
