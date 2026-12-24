#!/usr/bin/env node
// Feishu topic-group channel adapter for duoduo.
//
// One duoduo session per Feishu topic (thread), not per chat. The official
// @openduo/channel-feishu keys its session by chat_id, so in a topic group
// every topic shares one context and a reply can land in the wrong topic.
//
//   Feishu WebSocket event (im.message.receive_v1)
//       -> inbox in state.json (persisted before the event is acknowledged)
//       -> channel.file.upload (images and files) -> channel.ingress
//   channel.pull over HTTP (poll)
//       -> reply to the topic's root message (reply_in_thread)
//       -> channel.ack (only after Feishu accepted the reply)
//
// A final record with a line that is exactly "[NO_REPLY]" is acknowledged
// and not sent: the kind prompt uses it to stay silent on chit-chat.
//
// Only @larksuiteoapi/node-sdk (for the WebSocket long connection) is a
// dependency; REST calls use fetch. With FEISHU_FAKE_BASE set (tests only),
// events come from a fake server by HTTP long poll and the SDK is not loaded.

import crypto from "node:crypto";
import http from "node:http";
import https from "node:https";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// ---------------------------------------------------------------- config

const env = process.env;
const CHANNEL_KIND = "feishu-topic";
const CONSUMER_ID = "feishu-topic-gw";
const TEXT_LIMIT = 4000;
const NO_REPLY = "[NO_REPLY]";
// Earlier messages given to a session that joins an existing topic.
const HISTORY_MAX_PAGES = 10;
const HISTORY_MAX_MESSAGES = 40;
const HISTORY_MAX_CHARS_PER_MESSAGE = 2000;
const HISTORY_MAX_ATTACHMENTS = 5;
const RECEIVED_EMOJI = "OnIt";
const INFLIGHT_TIMEOUT_MS = 30 * 60 * 1000; // a topic with no final reply after this stops counting as in flight
const IDLE_PULL_MS = 60_000;
const SEEN_LIMIT = 2000;

function expandHome(p) {
  return p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p;
}

function idList(value) {
  return new Set((value ?? "").split(/[\s,]+/).map((s) => s.trim()).filter(Boolean));
}

function apiBaseFor(domain) {
  if (!domain || domain === "feishu") return "https://open.feishu.cn";
  if (domain === "lark") return "https://open.larksuite.com";
  return domain.replace(/\/+$/, "");
}

const config = {
  appId: env.FEISHU_APP_ID?.trim() ?? "",
  appSecret: env.FEISHU_APP_SECRET?.trim() ?? "",
  domain: env.FEISHU_DOMAIN?.trim() || "feishu",
  fakeBase: env.FEISHU_FAKE_BASE?.trim().replace(/\/+$/, "") ?? "",
  allowGroups: idList(env.FEISHU_ALLOW_GROUPS),
  // Groups where a topic is joined only when a message in it mentions the bot.
  mentionGroups: idList(env.FEISHU_MENTION_ONLY_GROUPS),
  maintainers: idList(env.FEISHU_MAINTAINERS),
  maxInflight: Math.max(1, Number(env.FEISHU_TOPIC_MAX_INFLIGHT) || 3),
  idleArchiveMs: Math.max(1, Number(env.FEISHU_TOPIC_IDLE_ARCHIVE_DAYS) || 7) * 24 * 3600 * 1000,
  stateDir: expandHome(env.FEISHU_STATE_DIR?.trim() || "~/.cache/feishu-topic-channel"),
  pollMs: Math.max(250, Number(env.FEISHU_OUTBOX_POLL_MS) || 1500),
  logLevel: (env.FEISHU_LOG_LEVEL?.trim() || "info").toLowerCase(),
};
config.apiBase = config.fakeBase || apiBaseFor(config.domain);

// ---------------------------------------------------------------- logging

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;

function log(level, msg) {
  if ((LEVELS[level] ?? 20) < threshold) return;
  const line = `${new Date().toISOString()} [feishu-topic] ${level.toUpperCase()} ${msg}\n`;
  (level === "error" || level === "warn" ? process.stderr : process.stdout).write(line);
}

// ---------------------------------------------------------------- daemon RPC
// Same transport and error model as channels/telegram/plugin.mjs.

class DaemonUnavailableError extends Error {}
class RpcError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function resolveDaemonTransport() {
  const socket = env.ALADUO_DAEMON_SOCKET?.trim();
  if (socket && path.isAbsolute(socket)) return { kind: "socket", socketPath: socket };
  const url = env.ALADUO_DAEMON_URL?.trim();
  if (url) {
    return {
      kind: "tcp",
      url: url.replace(/\/+$/, "").replace(/^ws(s?):/i, "http$1:"),
      token: env.ALADUO_DAEMON_TOKEN?.trim() || undefined,
    };
  }
  const runtimeDir = env.ALADUO_RUNTIME_DIR?.trim() || path.join(os.homedir(), ".aladuo");
  return { kind: "socket", socketPath: path.join(runtimeDir, "run", "daemon.sock") };
}

const transport = resolveDaemonTransport();
let rpcId = 0;
const daemonAgents = { http: new http.Agent({ keepAlive: true }), https: new https.Agent({ keepAlive: true }) };

function rpc(method, params, timeoutMs = 30_000) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params });
  const headers = { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) };
  let options;
  let lib = http;
  if (transport.kind === "socket") {
    options = { socketPath: transport.socketPath, path: "/rpc", method: "POST", headers, agent: daemonAgents.http };
  } else {
    const u = new URL("/rpc", transport.url + "/");
    lib = u.protocol === "https:" ? https : http;
    if (transport.token) headers.Authorization = `Bearer ${transport.token}`;
    options = {
      hostname: u.hostname, port: u.port, path: u.pathname, method: "POST", headers,
      agent: u.protocol === "https:" ? daemonAgents.https : daemonAgents.http,
    };
  }
  return new Promise((resolve, reject) => {
    const req = lib.request(options, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        if (res.statusCode !== 200) {
          reject(new DaemonUnavailableError(`daemon answered HTTP ${res.statusCode} to ${method}`));
          return;
        }
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          reject(new DaemonUnavailableError(`daemon sent invalid JSON for ${method}`));
          return;
        }
        if (parsed.error) reject(new RpcError(parsed.error.code, parsed.error.message ?? "RPC error"));
        else resolve(parsed.result);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`timeout after ${timeoutMs} ms`)));
    req.on("error", (err) => reject(new DaemonUnavailableError(`${method}: ${err.message}`)));
    req.end(body);
  });
}

// ---------------------------------------------------------------- Feishu REST

class FeishuError extends Error {
  constructor(api, status, code, msg) {
    super(`${api}: HTTP ${status} code ${code} ${msg}`);
    this.status = status;
    this.code = code;
  }
  // Network errors, 5xx and rate limits can succeed on a later attempt.
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500 || this.code === 99991400;
  }
}

const TOKEN_INVALID_CODES = new Set([99991661, 99991663, 99991668]);
let tenantToken = { value: "", expiresAt: 0 };

async function fetchToken() {
  let res;
  try {
    res = await fetch(`${config.apiBase}/open-apis/auth/v3/tenant_access_token/internal`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ app_id: config.appId, app_secret: config.appSecret }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new FeishuError("tenant_access_token", 0, -1, err.cause?.code ?? err.name);
  }
  const data = await res.json().catch(() => ({}));
  if (data.code !== 0 || !data.tenant_access_token) {
    throw new FeishuError("tenant_access_token", res.status, data.code ?? -1, data.msg ?? "no token");
  }
  // Refresh 5 minutes early.
  tenantToken = { value: data.tenant_access_token, expiresAt: Date.now() + (Number(data.expire) - 300) * 1000 };
}

// api: short name for logs. opts: { json, form, binary }.
// Resolves the parsed JSON body, or { bytes, contentType } when binary is set.
async function feishu(method, apiPath, opts = {}, retriedToken = false) {
  if (!tenantToken.value || Date.now() > tenantToken.expiresAt) await fetchToken();
  const headers = { Authorization: `Bearer ${tenantToken.value}` };
  let body;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = opts.form; // fetch sets the multipart boundary
  }
  const api = `${method} ${apiPath.replace(/\/(om|ou|oc|omt|img|file)_[A-Za-z0-9_-]+/g, "/$1_*")}`;
  let res;
  try {
    res = await fetch(`${config.apiBase}${apiPath}`, { method, headers, body, signal: AbortSignal.timeout(120_000) });
  } catch (err) {
    throw new FeishuError(api, 0, -1, err.cause?.code ?? err.name);
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (opts.binary && res.ok && !contentType.includes("application/json")) {
    return { bytes: Buffer.from(await res.arrayBuffer()), contentType };
  }
  const data = await res.json().catch(() => ({ code: -1, msg: "non-JSON response" }));
  if (TOKEN_INVALID_CODES.has(data.code) && !retriedToken) {
    tenantToken = { value: "", expiresAt: 0 };
    return feishu(method, apiPath, opts, true);
  }
  if (!res.ok || data.code !== 0) throw new FeishuError(api, res.status, data.code ?? -1, data.msg ?? "error");
  return data;
}

async function replyInThread(rootMessageId, msgType, content, uuid) {
  const data = await feishu("POST", `/open-apis/im/v1/messages/${rootMessageId}/reply`, {
    json: { msg_type: msgType, content: JSON.stringify(content), reply_in_thread: true, uuid },
  });
  return data.data?.message_id;
}

async function downloadResource(messageId, key, type) {
  const r = await feishu("GET", `/open-apis/im/v1/messages/${messageId}/resources/${key}?type=${type}`, { binary: true });
  if (!r.bytes) throw new Error("resource download returned JSON instead of bytes");
  return r;
}

// The messages of a topic, oldest first: the first post and the most recent ones.
async function listThread(threadId) {
  const items = [];
  let pageToken = "";
  for (let page = 0; page < HISTORY_MAX_PAGES; page++) {
    const query = new URLSearchParams({
      container_id_type: "thread", container_id: threadId, sort_type: "ByCreateTimeAsc", page_size: "50",
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const data = await feishu("GET", `/open-apis/im/v1/messages?${query}`);
    items.push(...(data.data?.items ?? []));
    pageToken = data.data?.has_more ? data.data.page_token : "";
    if (!pageToken) break;
  }
  return items;
}

async function addReaction(messageId) {
  const data = await feishu("POST", `/open-apis/im/v1/messages/${messageId}/reactions`, {
    json: { reaction_type: { emoji_type: RECEIVED_EMOJI } },
  });
  return data.data?.reaction_id;
}

async function removeReaction(messageId, reactionId) {
  await feishu("DELETE", `/open-apis/im/v1/messages/${messageId}/reactions/${reactionId}`);
}

// ---------------------------------------------------------------- state
//
// state.json:
//   sessions: { [sessionKey]: { chatId, threadId, rootMessageId, lastActive,
//                               pendingSince, reactionId, reactionMessageId } }
//   inbox:    [ { sender, message } ]   events accepted from Feishu, not yet ingested
//   seen:     [ message_id ]            recently finished messages (dedup of redelivery)

let state = { sessions: {}, inbox: [], seen: [] };
const statePath = path.join(config.stateDir, "state.json");
let seen = new Set();

async function loadState() {
  await fs.mkdir(config.stateDir, { recursive: true, mode: 0o700 });
  try {
    const raw = JSON.parse(await fs.readFile(statePath, "utf8"));
    state = {
      sessions: raw.sessions ?? {},
      inbox: Array.isArray(raw.inbox) ? raw.inbox : [],
      seen: Array.isArray(raw.seen) ? raw.seen : [],
    };
  } catch (err) {
    if (err.code !== "ENOENT") log("warn", `state file unreadable, starting empty: ${err.message}`);
  }
  seen = new Set(state.seen);
}

let saving = Promise.resolve();
function saveState() {
  saving = saving.then(async () => {
    const tmp = `${statePath}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    await fs.rename(tmp, statePath);
  }).catch((err) => log("error", `saving state failed: ${err.message}`));
  return saving;
}

function markSeen(messageId) {
  seen.add(messageId);
  state.seen.push(messageId);
  if (state.seen.length > SEEN_LIMIT) {
    for (const id of state.seen.splice(0, state.seen.length - SEEN_LIMIT)) seen.delete(id);
  }
}

// ---------------------------------------------------------------- helpers

function sleep(ms, signal, onWaiting) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    let timer;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
    onWaiting?.(done);
  });
}

function sessionKeyFor(chatId, threadId) {
  return `${CHANNEL_KIND}:${chatId}:${threadId}`;
}

// channel_id must match [A-Za-z0-9_-]{1,128}; a thread id is "omt_" + alphanumerics.
function channelIdFor(threadId) {
  return `${CHANNEL_KIND}-${threadId}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128);
}

function splitText(text, limit = TEXT_LIMIT) {
  const parts = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf(" ", limit);
    if (cut < limit / 2) cut = limit;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, "");
  }
  if (rest.length > 0) parts.push(rest);
  return parts;
}

function isNoReply(text) {
  return text.split("\n").some((line) => line.trim() === NO_REPLY);
}

function uuidFor(...parts) {
  return crypto.createHash("sha1").update(parts.join("|")).digest("hex"); // 40 chars, under Feishu's 50
}

const EXT_BY_MIME = { "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp" };

function inflightCount(now = Date.now()) {
  let n = 0;
  for (const s of Object.values(state.sessions)) {
    if (s.pendingSince && now - s.pendingSince < INFLIGHT_TIMEOUT_MS) n++;
  }
  return n;
}

// ---------------------------------------------------------------- message parsing

// Returns { text, resources: [{ type: "image"|"file", key, name }], mentionedBot }.
function parseMessage(message, botOpenId) {
  const mentions = Array.isArray(message.mentions) ? message.mentions : [];
  const mentionedBot = Boolean(botOpenId) && mentions.some((m) => m.id?.open_id === botOpenId);
  const resolveKeys = (s) => mentions.reduce((acc, m) => acc.split(m.key).join(`@${m.name ?? "用户"}`), s);
  let content;
  try {
    content = JSON.parse(message.content ?? "{}");
  } catch {
    content = {};
  }
  const resources = [];
  let text = "";
  switch (message.message_type) {
    case "text":
      text = resolveKeys(content.text ?? "");
      break;
    case "post": {
      const body = content.content ? content : (content.zh_cn ?? content.en_us ?? Object.values(content)[0] ?? {});
      const lines = [];
      if (body.title) lines.push(body.title);
      for (const para of body.content ?? []) {
        let line = "";
        for (const el of para) {
          if (el.tag === "text" || el.tag === "md") line += el.text ?? "";
          else if (el.tag === "a") line += el.href ? `${el.text ?? ""}(${el.href})` : (el.text ?? "");
          else if (el.tag === "at") line += `@${el.user_name ?? "用户"}`;
          else if (el.tag === "code_block") line += `\n\`\`\`${el.language ?? ""}\n${el.text ?? ""}\n\`\`\`\n`;
          else if (el.tag === "img" && el.image_key) resources.push({ type: "image", key: el.image_key });
          else if (el.tag === "media" && el.file_key) resources.push({ type: "file", key: el.file_key });
        }
        lines.push(line);
      }
      text = resolveKeys(lines.join("\n"));
      break;
    }
    case "image":
      if (content.image_key) resources.push({ type: "image", key: content.image_key });
      break;
    case "file":
    case "media":
    case "audio":
      if (content.file_key) resources.push({ type: "file", key: content.file_key, name: content.file_name });
      break;
    case "interactive": {
      // Listing a topic returns cards as rows of elements; streaming cards come
      // back only as a placeholder that asks for a newer client.
      const words = (content.elements ?? []).flat().map((el) => el?.text ?? "").join(" ").trim();
      text = !words || words.includes("请升级至最新版本客户端") ? "[卡片消息，内容无法读取]"
        : [content.title, words].filter(Boolean).join("\n");
      break;
    }
    default:
      text = `[不支持的消息类型：${message.message_type}]`;
  }
  return { text: text.trim(), resources, mentionedBot };
}

// What was said in the topic before this session existed, or null when there is
// nothing. A bot added to a running topic otherwise sees only the new message.
async function threadHistory(message, sessionKey) {
  const earlier = (await listThread(message.thread_id))
    .filter((m) => m.message_id !== message.message_id && !m.deleted
      && !(Number(m.create_time) > Number(message.create_time)));
  if (earlier.length === 0) return null;
  const kept = earlier.length > HISTORY_MAX_MESSAGES
    ? [earlier[0], ...earlier.slice(1 - HISTORY_MAX_MESSAGES)] : earlier;
  const attachments = [];
  const lines = [];
  for (const m of kept) {
    const parsed = parseMessage({
      message_type: m.msg_type,
      content: m.body?.content,
      mentions: (m.mentions ?? []).map((x) => ({ key: x.key, name: x.name, id: { open_id: x.id } })),
    }, botOpenId);
    const id = m.sender?.id ?? "";
    const who = m.sender?.sender_type === "app" ? (id === config.appId ? "机器人（你）" : "其他机器人")
      : `${config.maintainers.has(id) ? "维护者" : "社区成员"}(${id.slice(-6) || "?"})`;
    let text = parsed.text;
    if (text.length > HISTORY_MAX_CHARS_PER_MESSAGE) text = `${text.slice(0, HISTORY_MAX_CHARS_PER_MESSAGE)}…[已截断]`;
    if (parsed.resources.length > 0) {
      const room = Math.max(0, HISTORY_MAX_ATTACHMENTS - attachments.length);
      const got = await collectAttachments(m.message_id, parsed.resources.slice(0, room), sessionKey);
      attachments.push(...got.attachments);
      const missing = parsed.resources.length - got.attachments.length;
      text += got.attachments.map((a) => `\n[附件：${path.basename(a.path)}]`).join("");
      if (missing > 0) text += `\n[另有 ${missing} 个附件未提供]`;
    }
    if (text.trim()) lines.push(`${who}：${text.trim()}`);
  }
  if (lines.length === 0) return null;
  const skipped = earlier.length - kept.length;
  if (skipped > 0) lines.splice(1, 0, `[中间省略 ${skipped} 条]`);
  return { text: `[此前的话题消息，共 ${earlier.length} 条]\n${lines.join("\n")}\n[此前的话题消息结束]`, attachments };
}

async function collectAttachments(messageId, resources, sessionKey) {
  const attachments = [];
  const failures = [];
  for (const [i, res] of resources.entries()) {
    try {
      const { bytes, contentType } = await downloadResource(messageId, res.key, res.type);
      const mime = contentType.split(";")[0].trim() || "application/octet-stream";
      const name = res.name || `${res.type}-${messageId.slice(-8)}-${i}${EXT_BY_MIME[mime] ?? ""}`;
      const uploaded = await rpc("channel.file.upload", {
        session_key: sessionKey,
        name,
        mime,
        content_base64: bytes.toString("base64"),
      }, 120_000);
      attachments.push({ path: uploaded.path, mime: uploaded.mime ?? mime });
    } catch (err) {
      if (err instanceof DaemonUnavailableError) throw err;
      log("warn", `attachment ${res.type} of message ${messageId} not delivered: ${err.message}`);
      failures.push(res.name || res.type);
    }
  }
  return { attachments, failures };
}

// ---------------------------------------------------------------- inbound

let botOpenId = "";
let wakeInbox = null;
let inboxDirty = false; // set by kickInbox, so a wake-up during a pass is not lost

function kickInbox() {
  inboxDirty = true;
  wakeInbox?.();
}

// Called for every im.message.receive_v1 event. Persists the event and returns
// quickly, so Feishu does not redeliver it while attachments download.
async function acceptEvent(event) {
  const message = event?.message;
  const id = message?.message_id;
  if (!id || seen.has(id) || state.inbox.some((e) => e.message.message_id === id)) return;
  state.inbox.push({ sender: event.sender ?? {}, message });
  await saveState();
  kickInbox();
}

// Why an event is not ingested, or null when it should be.
function rejectReason(ev) {
  const { message, sender } = ev;
  if (sender.sender_type && sender.sender_type !== "user") return `sender_type ${sender.sender_type}`;
  if (message.chat_type !== "group") return `chat_type ${message.chat_type}`;
  const mentionOnly = config.mentionGroups.has(message.chat_id);
  if (!mentionOnly && !config.allowGroups.has(message.chat_id)) return `chat ${message.chat_id} not in FEISHU_ALLOW_GROUPS`;
  if (!message.thread_id) return "not a topic message (no thread_id)";
  if (mentionOnly && !state.sessions[sessionKeyFor(message.chat_id, message.thread_id)]
    && !parseMessage(message, botOpenId).mentionedBot) return "bot not mentioned (FEISHU_MENTION_ONLY_GROUPS)";
  return null;
}

// Returns "done" (ingested or dropped) or "deferred" (in-flight limit reached).
// Throws DaemonUnavailableError when the event must be retried later.
async function ingestEvent(ev) {
  const { message, sender } = ev;
  const reason = rejectReason(ev);
  if (reason) {
    log("info", `ignored message ${message.message_id}: ${reason}`);
    return "done";
  }
  const sessionKey = sessionKeyFor(message.chat_id, message.thread_id);
  const existing = state.sessions[sessionKey];
  if (!existing && inflightCount() >= config.maxInflight) return "deferred";

  const isRoot = !message.root_id || message.root_id === message.message_id;
  const rootMessageId = existing?.rootMessageId ?? message.root_id ?? message.message_id;
  const parsed = parseMessage(message, botOpenId);
  const { attachments, failures } = await collectAttachments(message.message_id, parsed.resources, sessionKey);

  let body = parsed.text;
  if (failures.length > 0) body = `${body}\n\n[附件未能接收：${failures.join("、")}]`.trim();
  if (!body && attachments.length === 0) {
    log("debug", `ignored message ${message.message_id}: no text and no supported attachment`);
    return "done";
  }

  const openId = sender.sender_id?.open_id ?? "";
  const role = config.maintainers.has(openId) ? "维护者" : "社区成员";
  // The header line comes first, so a member's "/clear" never reaches the
  // daemon as a gateway command.
  const header = `[${isRoot ? "话题首帖" : "话题内回复"}] 发送人=${role}(${openId.slice(-6) || "?"}) ` +
    `是否@机器人=${parsed.mentionedBot ? "是" : "否"}`;
  let history = null;
  if (!existing && !isRoot) {
    try {
      history = await threadHistory(message, sessionKey);
    } catch (err) {
      if (err instanceof DaemonUnavailableError) throw err;
      log("warn", `history of thread ${message.thread_id} not read: ${err.message}`);
      history = { text: "[此前的话题消息读取失败]", attachments: [] };
    }
    if (history) attachments.unshift(...history.attachments);
  }
  const text = history ? `${header}\n${history.text}\n[本条消息]\n${body}` : `${header}\n${body}`;

  try {
    const result = await rpc("channel.ingress", {
      session_key: sessionKey,
      text,
      ...(attachments.length > 0 ? { attachments } : {}),
      idempotency_key: `${CHANNEL_KIND}:${message.message_id}`,
      source_kind: CHANNEL_KIND,
      channel_id: channelIdFor(message.thread_id),
      display_name: `feishu-${role}-${openId.slice(-6)}`,
    });
    log("info", `inbound thread=${message.thread_id} msg=${message.message_id} root=${isRoot} ` +
      `chars=${text.length} attachments=${attachments.length} event=${result.event_id}`);
  } catch (err) {
    if (err instanceof DaemonUnavailableError) throw err;
    log("warn", `channel.ingress refused message ${message.message_id}: ${err.message}`);
    return "done";
  }

  const now = Date.now();
  const session = existing ?? { chatId: message.chat_id, threadId: message.thread_id, rootMessageId };
  session.lastActive = now;
  session.pendingSince = session.pendingSince ?? now;
  state.sessions[sessionKey] = session;
  if ((isRoot || parsed.mentionedBot) && !session.reactionId) {
    try {
      session.reactionId = await addReaction(message.message_id);
      session.reactionMessageId = message.message_id;
    } catch (err) {
      log("debug", `reaction on ${message.message_id} failed: ${err.message}`);
    }
  }
  wakeOutbound();
  return "done";
}

async function inboxLoop(signal) {
  while (!signal.aborted) {
    inboxDirty = false;
    let daemonDown = false;
    const deferredKeys = new Set();
    let deferred = 0;
    for (const ev of [...state.inbox]) {
      if (signal.aborted) return;
      const key = ev.message.thread_id ? sessionKeyFor(ev.message.chat_id, ev.message.thread_id) : null;
      // Keep a topic's messages in order behind its deferred first post.
      if (key && deferredKeys.has(key)) { deferred++; continue; }
      let outcome;
      try {
        outcome = await ingestEvent(ev);
      } catch (err) {
        if (!(err instanceof DaemonUnavailableError)) throw err;
        log("warn", `daemon unreachable (${err.message}); inbox held, retrying`);
        daemonDown = true;
        break;
      }
      if (outcome === "deferred") {
        deferredKeys.add(key);
        deferred++;
        continue;
      }
      state.inbox.splice(state.inbox.indexOf(ev), 1);
      markSeen(ev.message.message_id);
      await saveState();
    }
    if (deferred > 0) log("info", `${deferred} message(s) deferred: ${inflightCount()} topic(s) in flight (limit ${config.maxInflight})`);
    if (inboxDirty && !daemonDown) continue;
    const wait = daemonDown ? 5_000 : deferred > 0 ? 2_000 : 60_000;
    await sleep(wait, signal, (done) => { wakeInbox = done; });
    wakeInbox = null;
  }
}

// ---------------------------------------------------------------- event sources

async function startWebSocket() {
  let lark;
  try {
    lark = await import("@larksuiteoapi/node-sdk");
  } catch (err) {
    log("error", `cannot load @larksuiteoapi/node-sdk (${err.message}); the package must be installed with its bundled dependencies`);
    process.exit(2);
  }
  lark = lark.default ?? lark;
  const domain = config.domain === "lark" ? lark.Domain.Lark : config.domain === "feishu" ? lark.Domain.Feishu : config.apiBase;
  const dispatcher = new lark.EventDispatcher({}).register({
    "im.message.receive_v1": async (data) => {
      try {
        await acceptEvent(data);
      } catch (err) {
        log("error", `accepting event failed: ${err.message}`);
      }
    },
  });
  const ws = new lark.WSClient({ appId: config.appId, appSecret: config.appSecret, domain, loggerLevel: lark.LoggerLevel.warn });
  await ws.start({ eventDispatcher: dispatcher });
  log("info", "Feishu WebSocket long connection started");
}

// Tests only: long-poll the fake server for events.
async function fakeEventLoop(signal) {
  let after = 0;
  while (!signal.aborted) {
    try {
      const res = await fetch(`${config.fakeBase}/_events?after=${after}`, { signal: AbortSignal.timeout(15_000) });
      const { events } = await res.json();
      for (const item of events) {
        await acceptEvent(item.event);
        after = item.seq;
      }
    } catch (err) {
      if (signal.aborted) return;
      log("debug", `fake event poll failed: ${err.message}`);
      await sleep(1_000, signal);
    }
  }
}

// ---------------------------------------------------------------- outbound

let wake = null;
function wakeOutbound() {
  wake?.();
}

async function sendText(info, recordId, text) {
  for (const [i, part] of splitText(text).entries()) {
    const uuid = uuidFor(recordId, "text", i);
    try {
      await replyInThread(info.rootMessageId, "post", { zh_cn: { content: [[{ tag: "md", text: part }]] } }, uuid);
    } catch (err) {
      if (!(err instanceof FeishuError) || err.retryable) throw err;
      log("warn", `post reply rejected (${err.message}); falling back to plain text`);
      await replyInThread(info.rootMessageId, "text", { text: part }, uuidFor(recordId, "plain", i));
    }
  }
}

async function sendAttachment(info, recordId, att, index) {
  const { content_base64: b64 } = await rpc("channel.file.download", { path: att.path }, 120_000);
  const bytes = Buffer.from(b64, "base64");
  const name = path.basename(att.path);
  const form = new FormData();
  if (att.mime?.startsWith("image/")) {
    form.append("image_type", "message");
    form.append("image", new Blob([bytes], { type: att.mime }), name);
    const data = await feishu("POST", "/open-apis/im/v1/images", { form });
    await replyInThread(info.rootMessageId, "image", { image_key: data.data.image_key }, uuidFor(recordId, "att", index));
  } else {
    form.append("file_type", "stream");
    form.append("file_name", name);
    form.append("file", new Blob([bytes], { type: att.mime ?? "application/octet-stream" }), name);
    const data = await feishu("POST", "/open-apis/im/v1/files", { form });
    await replyInThread(info.rootMessageId, "file", { file_key: data.data.file_key }, uuidFor(recordId, "att", index));
  }
}

// Finishes a record: sent, deliberately silent, or permanently undeliverable.
// Throws when a retry may succeed.
async function deliverRecord(info, record) {
  const text = typeof record.payload?.text === "string" ? record.payload.text.trim() : "";
  const attachments = Array.isArray(record.payload?.attachments) ? record.payload.attachments : [];
  if (isNoReply(text)) {
    log("info", `record ${record.id} for thread ${info.threadId} is ${NO_REPLY}; not sent`);
    return;
  }
  try {
    if (text) await sendText(info, record.id, text);
    for (const [i, att] of attachments.entries()) {
      if (typeof att?.path !== "string") continue;
      try {
        await sendAttachment(info, record.id, att, i);
      } catch (err) {
        if (err instanceof FeishuError && err.retryable) throw err;
        if (err instanceof DaemonUnavailableError) throw err;
        log("warn", `attachment ${path.basename(att.path)} of ${record.id} not sent: ${err.message}`);
      }
    }
  } catch (err) {
    if (err instanceof FeishuError && !err.retryable) {
      const hint = err.code === 230027 ? " (enable 对外共享 for the app to work in external groups)" : "";
      log("error", `record ${record.id} dropped for thread ${info.threadId}: ${err.message}${hint}`);
      return;
    }
    throw err;
  }
}

async function finishTurn(info) {
  info.pendingSince = null;
  if (info.reactionId) {
    const reactionId = info.reactionId;
    info.reactionId = null;
    try {
      await removeReaction(info.reactionMessageId ?? info.rootMessageId, reactionId);
    } catch (err) {
      log("debug", `removing reaction on ${info.rootMessageId} failed: ${err.message}`);
    }
  }
}

async function pullSession(sessionKey, info) {
  const result = await rpc("channel.pull", {
    session_key: sessionKey,
    consumer_id: CONSUMER_ID,
    limit: 20,
    return_mask: ["final"],
  });
  const records = result.records ?? [];
  for (const record of records) {
    await deliverRecord(info, record);
    await rpc("channel.ack", { session_key: sessionKey, consumer_id: CONSUMER_ID, cursor: record.id });
    log("info", `outbound thread=${info.threadId} root=${info.rootMessageId} record=${record.id} ` +
      `chars=${record.payload?.text?.length ?? 0}`);
  }
  if (records.length > 0) {
    await finishTurn(info);
    await saveState();
    kickInbox(); // a slot may be free for a deferred topic
  }
}

async function outboundLoop(signal) {
  const lastPulled = new Map();
  let daemonDown = false;
  while (!signal.aborted) {
    const now = Date.now();
    for (const [sessionKey, info] of Object.entries(state.sessions)) {
      if (signal.aborted) return;
      const interval = info.pendingSince ? config.pollMs : IDLE_PULL_MS;
      if (now - (lastPulled.get(sessionKey) ?? 0) < interval) continue;
      lastPulled.set(sessionKey, now);
      try {
        await pullSession(sessionKey, info);
        if (daemonDown) log("info", "daemon reachable again");
        daemonDown = false;
      } catch (err) {
        if (err instanceof DaemonUnavailableError) {
          if (!daemonDown) log("warn", `daemon unreachable: ${err.message}`);
          daemonDown = true;
          break;
        }
        if (err instanceof RpcError && err.code === -32002) continue; // being archived
        log("warn", `delivery for ${sessionKey} failed, will retry: ${err.message}`);
      }
    }
    await sleep(daemonDown ? 5_000 : config.pollMs, signal, (done) => { wake = done; });
    wake = null;
  }
}

// Archive topics idle for longer than FEISHU_TOPIC_IDLE_ARCHIVE_DAYS.
async function archiveLoop(signal) {
  while (!signal.aborted) {
    const now = Date.now();
    for (const [sessionKey, info] of Object.entries(state.sessions)) {
      if (info.pendingSince || now - (info.lastActive ?? 0) < config.idleArchiveMs) continue;
      if (state.inbox.some((e) => e.message.thread_id === info.threadId)) continue;
      try {
        await rpc("session.archive", { session_key: sessionKey });
        log("info", `archived idle topic ${info.threadId}`);
      } catch (err) {
        if (err instanceof DaemonUnavailableError) break;
        log("warn", `archiving ${sessionKey} failed (${err.message}); forgetting it anyway`);
      }
      delete state.sessions[sessionKey];
      await saveState();
    }
    await sleep(3600_000, signal);
  }
}

// ---------------------------------------------------------------- main

async function main() {
  if (!config.appId || !config.appSecret) {
    log("error", "FEISHU_APP_ID and FEISHU_APP_SECRET must be set. Put them in ~/.config/duoduo/.env and start the channel again.");
    process.exit(2);
  }
  if (config.allowGroups.size === 0) {
    log("error", "FEISHU_ALLOW_GROUPS is empty. Refusing to start: every message would be ignored. " +
      "Set it to the chat_id of the topic group(s) to serve.");
    process.exit(2);
  }

  await loadState();

  try {
    const info = await feishu("GET", "/open-apis/bot/v3/info");
    const bot = info.bot ?? info.data?.bot ?? {};
    botOpenId = bot.open_id ?? "";
    log("info", `connected to Feishu as ${bot.app_name ?? "?"} (${botOpenId || "open_id unknown"}); ` +
      `groups: ${[...config.allowGroups].join(", ")}; max in flight: ${config.maxInflight}`);
  } catch (err) {
    log("error", `bot info failed, check FEISHU_APP_ID / FEISHU_APP_SECRET: ${err.message}`);
    process.exit(2);
  }
  log("info", `daemon via ${transport.kind === "socket" ? transport.socketPath : transport.url}`);

  rpc("system.status", {}, 5_000)
    .then(() => log("info", "daemon reachable"))
    .catch((err) => log("warn", `daemon not reachable yet (${err.message}); will keep retrying`));

  const controller = new AbortController();
  const stop = async (sig) => {
    if (controller.signal.aborted) return;
    log("info", `received ${sig}, shutting down`);
    controller.abort();
    await saveState();
    process.exit(0);
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));

  const loops = [inboxLoop(controller.signal), outboundLoop(controller.signal), archiveLoop(controller.signal)];
  if (config.fakeBase) {
    log("warn", `FEISHU_FAKE_BASE is set: events come from ${config.fakeBase} (tests only)`);
    loops.push(fakeEventLoop(controller.signal));
  } else {
    await startWebSocket();
  }
  await Promise.all(loops);
}

main().catch((err) => {
  log("error", `fatal: ${err.stack ?? err.message}`);
  process.exit(1);
});
