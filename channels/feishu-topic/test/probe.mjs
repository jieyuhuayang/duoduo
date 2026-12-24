#!/usr/bin/env node
// Prints every im.message.receive_v1 event the app receives, then exits on Ctrl-C.
// Use it once before the first deployment, to confirm in a real topic group
// that a new topic's first post arrives as an event and which ids it carries.
//
//   FEISHU_APP_ID=cli_xxx FEISHU_APP_SECRET=xxx node test/probe.mjs
//
// Run it while the channel is stopped: Feishu delivers each event to only one
// of the app's long connections.

import lark from "@larksuiteoapi/node-sdk";

const appId = process.env.FEISHU_APP_ID;
const appSecret = process.env.FEISHU_APP_SECRET;
if (!appId || !appSecret) {
  console.error("set FEISHU_APP_ID and FEISHU_APP_SECRET");
  process.exit(2);
}
const domain = process.env.FEISHU_DOMAIN === "lark" ? lark.Domain.Lark : lark.Domain.Feishu;

const dispatcher = new lark.EventDispatcher({}).register({
  "im.message.receive_v1": async (data) => {
    const m = data.message ?? {};
    console.log(JSON.stringify({
      at: new Date().toISOString(),
      chat_id: m.chat_id,
      chat_type: m.chat_type,
      message_id: m.message_id,
      thread_id: m.thread_id ?? null,
      root_id: m.root_id ?? null,
      parent_id: m.parent_id ?? null,
      message_type: m.message_type,
      sender_type: data.sender?.sender_type,
      sender_open_id: data.sender?.sender_id?.open_id,
      tenant_key: data.sender?.tenant_key,
      content: (m.content ?? "").slice(0, 200),
    }));
  },
});

await new lark.WSClient({ appId, appSecret, domain, loggerLevel: lark.LoggerLevel.info })
  .start({ eventDispatcher: dispatcher });
console.error("listening; post a new topic and a reply in the group, then press Ctrl-C");
