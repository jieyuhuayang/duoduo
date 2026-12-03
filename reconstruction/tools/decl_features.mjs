// The minifier-proof features of every top-level declaration of a bundle:
// what history_chain.mjs falls back on when neither an identical body nor a
// positional pair carries a symbol into the previous release.
//
// esbuild --minify-syntax rewrites control flow and re-mangles every local,
// so two releases of one function may share no token sequence. What it
// cannot change: property names (`.sessionId`), string literals, numbers and
// the globals the code calls (`process`, `JSON`, `setTimeout`). Those, plus
// the arity and the position in the bundle, identify a function across a
// rewrite well enough to rank candidates (match_published_source.mjs uses the
// same idea between the protocol package's TypeScript and the bundle).
//
// A code declaration (function, class, module initialiser) with fewer than
// three features cannot be ranked by them; it also carries `r`, its relaxed
// profile from relaxed_signature.mjs (normalised token stream, Weisfeiler-
// Lehman label multiset and hash), so release_pairing.mjs can still compare it
// with the other thin declarations of its window. Data declarations and the
// ones with enough features do not carry it: the profile of a large body is
// large, and only thin ones need it.
//
// `c` lists the other top-level declarations a declaration refers to (mangled
// names of the same bundle). It is not a similarity feature (mangled names do
// not survive a release); release_pairing.mjs reads it to see that one new
// declaration calls another, which is how it tells a wrapper from the helper
// upstream extracted out of it.
//
// Output: { format: 2, version?, order: [mangled...], decls: { mangled: { i, kind, arity, p:[props], s:[strings], n:[numbers], g:[globals], c:[top-level refs], r?: { t, w, h, n, capped } } } }
// `format` 2 added `c`; history.sh recomputes a cached features file without it.
// Usage: node decl_features.mjs <pretty.js> <out.json>
import { parse } from "@babel/parser";
import fs from "node:fs";
import { relaxedProfile } from "./relaxed_signature.mjs";

import { fileURLToPath } from "node:url";

// features of every top-level declaration of a bundle source text
export function declFeatures(src) {
const ast = parse(src, { sourceType: "module", ranges: true });

const top = new Set();
const decls = []; // [name, node, kind]
for (const stmt of ast.program.body) {
  if (stmt.type === "FunctionDeclaration" && stmt.id) { top.add(stmt.id.name); decls.push([stmt.id.name, stmt, "function"]); }
  else if (stmt.type === "ClassDeclaration" && stmt.id) { top.add(stmt.id.name); decls.push([stmt.id.name, stmt, "class"]); }
  else if (stmt.type === "VariableDeclaration") for (const d of stmt.declarations) {
    if (d.id.type !== "Identifier") continue;
    top.add(d.id.name);
    const init = d.init;
    // esbuild's __esm/__commonJS helpers are mangled in the bundle, so a module
    // initialiser is recognised by its shape: a call whose argument is a function
    const kind = !init ? "var (uninitialised)" : /Function/.test(init.type) ? "function-expr" : init.type === "ClassExpression" ? "class-expr"
      : init.type === "CallExpression" && init.arguments.some(a => /Function/.test(a.type)) ? "module-init" : "var";
    decls.push([d.id.name, init ?? d, kind]);
  }
}

const SKIP = new Set(["loc", "range", "leadingComments", "trailingComments", "innerComments", "extra"]);
function featuresOf(node, self) {
  const p = new Set(), s = new Set(), n = new Set(), g = new Set(), c = new Set();
  let arity = null;
  const fn = node.type === "FunctionDeclaration" || /Function/.test(node.type) ? node : null;
  if (fn) arity = fn.params.length;
  const walk = (x, parent, key) => {
    if (!x || typeof x.type !== "string") return;
    switch (x.type) {
      case "MemberExpression": case "OptionalMemberExpression":
        if (!x.computed && x.property.type === "Identifier") p.add(x.property.name); break;
      case "ObjectProperty": case "ObjectMethod": case "ClassMethod": case "ClassProperty":
        if (!x.computed && x.key.type === "Identifier") p.add(x.key.name); else if (x.key.type === "StringLiteral") p.add(x.key.value); break;
      case "StringLiteral": if (x.value.length >= 2) s.add(x.value.length > 80 ? x.value.slice(0, 80) : x.value); break;
      case "TemplateElement": { const v = (x.value.cooked ?? x.value.raw).trim(); if (v.length >= 3) s.add(v.length > 80 ? v.slice(0, 80) : v); break; }
      case "NumericLiteral": n.add(x.value); break;
      case "Identifier":
        // a reference (not a key, not a binding): to a name no top-level statement
        // declares, 3+ chars, a global or an import (g); to another top-level
        // declaration, a reference (c). Esbuild gives no nested binding a
        // top-level name in the releases measured (VERIFICATION.md 5.2), so a
        // top-level name here is a reference to that declaration.
        if (parent && !(parent.type === "MemberExpression" && parent.property === x && !parent.computed) &&
            !(parent.type === "ObjectProperty" && parent.key === x && !parent.computed) &&
            !/^(VariableDeclarator|FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ClassDeclaration|ClassMethod|ObjectMethod|CatchClause|AssignmentPattern|RestElement|ObjectPattern|ArrayPattern)$/.test(parent.type)) {
          if (top.has(x.name)) { if (x.name !== self) c.add(x.name); }
          else if (x.name.length >= 3) g.add(x.name);
        }
        break;
    }
    for (const k of Object.keys(x)) {
      if (SKIP.has(k)) continue;
      const v = x[k];
      if (Array.isArray(v)) for (const y of v) walk(y, x, k);
      else if (v && typeof v.type === "string") walk(v, x, k);
    }
  };
  walk(node, null, null);
  return { arity, p: [...p].sort(), s: [...s].sort(), n: [...n].sort((a, b) => a - b), g: [...g].sort(), c: [...c].sort() };
}

const out = { format: 2, order: decls.map(d => d[0]), decls: {} };
const ctx = { topLevel: top };
decls.forEach(([name, node, kind], i) => {
  const f = { i, kind, ...featuresOf(node, name) };
  if (/function|class|module-init/.test(kind) && f.p.length + f.s.length + f.n.length + f.g.length < 3) f.r = relaxedProfile(node, ctx);
  out.decls[name] = f;
});
return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [PRETTY, OUT] = process.argv.slice(2);
  if (!PRETTY || !OUT) { console.error("usage: node decl_features.mjs <pretty.js> <out.json>"); process.exit(2); }
  const { format, ...rest } = declFeatures(fs.readFileSync(PRETTY, "utf8"));
  const out = { format, source: PRETTY, ...rest };
  fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
  console.log(`features: ${out.order.length} declarations -> ${OUT}`);
}
