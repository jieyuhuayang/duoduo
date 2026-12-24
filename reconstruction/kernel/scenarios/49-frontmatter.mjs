// The same job files, some with unusual front matter, read by both releases.
import { put } from "./40-lib/helper.mjs";
export default async function (d) {
  const base = 'type: "job"\ncreated_at: "2026-01-01T00:00:00.000Z"\nowner_session: "cli:owner"\nruntime: claude\n', body = "\n---\n\nbody\n", F = (name, front, open = "---\n") => put(d, `.aladuo/var/jobs/active/${name}.md`, open + front + body);
  const cron = 'cron: "0 0 1 1 *"\n';
  F("plain", base + cron); F("bare-at", base + "cron: @every 8760h\n"); F("colon-in-text", base + cron + "acceptance: done when: the file exists\n"); F("scalars", base + cron + "a: 010\nb: 0x1F\nc: 1_000\nd: 1:30\ne: yes\nf: ~\ng: 2026-01-02\nh: 1.50\ni: .inf\nj: 0o17\nk: 2026-01-02T03:04:05+02:00\nl: !!str 5\n");
  F("duplicate-key", base + cron + "model: a\nmodel: b\n"); F("tab-indent", base + cron + "claude:\n\ttools: [x]\n"); F("anchors", base + cron + "x: &a {p: 1}\ny:\n  <<: *a\n  q: 2\n"); F("block-text", base + cron + "acceptance: |\n  one\n  two\nfolded: >-\n  three\n  four\n"); F("unclosed-quote", base + cron + 'model: "abc\n'); F("flow-error", base + cron + "allowedTools: [Read, Bash\n");
  F("js-block", "module.exports = { type: 'job' }", "---js\n"); F("json-block", '{"type":"job","cron":"0 0 1 1 *"}', "---json\n"); F("comment", base + "# note\n" + cron); F("crlf", (base + cron).replace(/\n/g, "\r\n"), "---\r\n"); F("no-type", cron); F("unicode", base + cron + "model: 模型\nacceptance: '\\u00e9'\nz: \"\\u00e9\\x41\"\n"); F("list", "- a\n- b"); F("empty", "");
  await d.start(); const rows = []; for (const n of ["plain", "bare-at", "colon-in-text", "scalars", "duplicate-key", "tab-indent", "anchors", "block-text", "unclosed-quote", "flow-error", "js-block", "json-block", "comment", "crlf", "no-type", "unicode", "list", "empty"]) { const r = await d.rpc("sock", "job.get", { id: n }); rows.push(n); d.step(n, r.result ? r.result.frontmatter ?? r.result : r.error); }
  d.step("listed", ((await d.rpc("sock", "job.list", {})).result?.jobs ?? []).map(j => j.id).sort().join(", ")); const js = await d.rpc("sock", "job.get", { id: "js-block" }); d.expect("a js block is not executed", !!js.error);
}
