// A WebSocket client for /ws on the daemon's unix socket.
//   got    every message that is not the answer to one of rpc()'s requests, with its arrival time
//   send   one text frame, whatever it holds
import crypto from "node:crypto";
import http from "node:http";
export function connect(d) {
  return new Promise((ok, no) => {
    const q = http.request({ socketPath: d.sock, path: "/ws", headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64") } });
    q.on("response", r => no(new Error("/ws answered http " + r.statusCode))); q.on("error", no);
    q.on("upgrade", (_, s, head) => {
      const got = [], waiting = new Map(); let buf = head, n = 0, parts = [];
      const take = () => { for (;;) {
        if (buf.length < 2) return; const fin = buf[0] & 0x80, op = buf[0] & 15; let len = buf[1] & 127, at = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); at = 10; }
        if (buf.length < at + len) return; const body = buf.subarray(at, at + len); buf = buf.subarray(at + len); if (op > 1) continue; // control frames
        parts.push(body); if (!fin) continue; const m = JSON.parse(Buffer.concat(parts).toString()); parts = [];
        if (m.id != null && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else got.push({ at: Date.now(), ...m });
      } };
      const send = (t) => { const b = Buffer.from(t), mask = crypto.randomBytes(4), h = b.length < 126 ? Buffer.from([0x81, 0x80 | b.length]) : Buffer.from([0x81, 0x80 | 126, b.length >> 8, b.length & 255]); s.write(Buffer.concat([h, mask, Buffer.from(b.map((x, i) => x ^ mask[i & 3]))])); };
      const rpc = (method, params) => new Promise(r => { const id = "w" + ++n; waiting.set(id, m => r(m.error ? { error: m.error } : { result: m.result })); send(JSON.stringify({ jsonrpc: "2.0", id, method, params })); setTimeout(() => { if (waiting.delete(id)) r({ failed: "no answer in 10 s" }); }, 10000).unref(); });
      s.on("data", c => { buf = Buffer.concat([buf, c]); take(); }); s.on("error", () => {}); ok({ got, send, rpc, close: () => s.destroy() }); take();
    });
    q.end();
  });
}
