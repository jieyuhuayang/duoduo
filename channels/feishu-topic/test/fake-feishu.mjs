// A minimal stand-in for the Feishu Open Platform, for end-to-end tests.
//
//   node test/fake-feishu.mjs <port>
//
// Open API: POST   /open-apis/auth/v3/tenant_access_token/internal
//           GET    /open-apis/bot/v3/info
//           POST   /open-apis/im/v1/messages/:id/reply       (uuid deduplicated, like Feishu)
//           POST   /open-apis/im/v1/messages/:id/reactions
//           DELETE /open-apis/im/v1/messages/:id/reactions/:rid
//           GET    /open-apis/im/v1/messages/:id/resources/:key
//           POST   /open-apis/im/v1/images, /open-apis/im/v1/files
// Control:  POST /_inject {sender, message}   queue an im.message.receive_v1 event
//           POST /_history {thread_id: [items]} what listing a topic returns
//           GET  /_events?after=<seq>          long poll, used by the adapter in fake mode
//           GET  /_sent                        every accepted reply so far
//           GET  /_reactions                   { added: [...], removed: [...] }

import http from "node:http";

const port = Number(process.argv[2] ?? 18391);
const TOKEN = "t-test";
const events = [];
const sent = [];
const uuids = new Map();
const reactions = { added: [], removed: [] };
const history = {};
const waiters = new Set();
let seq = 0;

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const raw = await readBody(req);

  if (p === "/_inject") {
    events.push({ seq: ++seq, event: JSON.parse(raw.toString()) });
    for (const w of waiters) w();
    return json(res, 200, { seq });
  }
  if (p === "/_history") {
    Object.assign(history, JSON.parse(raw.toString()));
    return json(res, 200, {});
  }
  if (p === "/_events") {
    const after = Number(url.searchParams.get("after") ?? 0);
    let ready = events.filter((e) => e.seq > after);
    if (ready.length === 0) {
      await new Promise((resolve) => {
        const done = () => { waiters.delete(done); clearTimeout(t); resolve(); };
        const t = setTimeout(done, 5_000);
        waiters.add(done);
        req.on("close", done);
      });
      ready = events.filter((e) => e.seq > after);
    }
    return json(res, 200, { events: ready });
  }
  if (p === "/_sent") return json(res, 200, sent);
  if (p === "/_reactions") return json(res, 200, reactions);

  if (p === "/open-apis/auth/v3/tenant_access_token/internal") {
    const body = JSON.parse(raw.toString() || "{}");
    if (body.app_id !== "cli_test" || body.app_secret !== "secret") return json(res, 200, { code: 10014, msg: "app secret invalid" });
    return json(res, 200, { code: 0, msg: "ok", tenant_access_token: TOKEN, expire: 7200 });
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { code: 99991663, msg: "invalid token" });

  if (p === "/open-apis/bot/v3/info") {
    return json(res, 200, { code: 0, msg: "ok", bot: { open_id: "ou_bot", app_name: "duoduo-test" } });
  }
  if (p === "/open-apis/im/v1/messages" && req.method === "GET") {
    const all = history[url.searchParams.get("container_id")];
    if (!all) return json(res, 400, { code: 230002, msg: "no history planted" });
    const from = Number(url.searchParams.get("page_token") || 0);
    const to = from + Number(url.searchParams.get("page_size"));
    return json(res, 200, { code: 0, data: { items: all.slice(from, to), has_more: to < all.length, page_token: String(to) } });
  }
  let m = p.match(/^\/open-apis\/im\/v1\/messages\/([^/]+)\/reply$/);
  if (m && req.method === "POST") {
    const body = JSON.parse(raw.toString());
    if (body.uuid && uuids.has(body.uuid)) return json(res, 200, { code: 0, data: { message_id: uuids.get(body.uuid) } });
    const id = `om_reply_${sent.length + 1}`;
    const content = JSON.parse(body.content);
    const text = body.msg_type === "post" ? content.zh_cn.content[0][0].text
      : body.msg_type === "text" ? content.text : undefined;
    sent.push({ reply_to: m[1], msg_type: body.msg_type, reply_in_thread: body.reply_in_thread, text, content });
    if (body.uuid) uuids.set(body.uuid, id);
    return json(res, 200, { code: 0, data: { message_id: id } });
  }
  m = p.match(/^\/open-apis\/im\/v1\/messages\/([^/]+)\/reactions$/);
  if (m && req.method === "POST") {
    const rid = `r_${reactions.added.length + 1}`;
    reactions.added.push({ message_id: m[1], reaction_id: rid, emoji: JSON.parse(raw.toString()).reaction_type?.emoji_type });
    return json(res, 200, { code: 0, data: { reaction_id: rid } });
  }
  m = p.match(/^\/open-apis\/im\/v1\/messages\/([^/]+)\/reactions\/([^/]+)$/);
  if (m && req.method === "DELETE") {
    reactions.removed.push({ message_id: m[1], reaction_id: m[2] });
    return json(res, 200, { code: 0, data: {} });
  }
  m = p.match(/^\/open-apis\/im\/v1\/messages\/([^/]+)\/resources\/([^/]+)$/);
  if (m && req.method === "GET") {
    res.writeHead(200, { "Content-Type": url.searchParams.get("type") === "image" ? "image/png" : "application/octet-stream" });
    return res.end(Buffer.from(`fake-bytes-${m[2]}`));
  }
  if (p === "/open-apis/im/v1/images") return json(res, 200, { code: 0, data: { image_key: `img_${Date.now()}` } });
  if (p === "/open-apis/im/v1/files") return json(res, 200, { code: 0, data: { file_key: `file_${Date.now()}` } });

  return json(res, 404, { code: 404, msg: `unknown ${req.method} ${p}` });
});

server.listen(port, "127.0.0.1", () => process.stdout.write(`fake feishu on ${port}\n`));
