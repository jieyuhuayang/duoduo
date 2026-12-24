#!/usr/bin/env bash
# End-to-end test: an isolated duoduo daemon + this adapter + a fake Feishu.
#
#   PKG=<scratch install>/node_modules/@openduo/duoduo/dist/release [WORK=<empty dir>] bash test/e2e.sh
#
# Same layout as channels/telegram/test/e2e.sh. The kind config sets
# `runtime: void`, so no model is called: every message comes back as an
# outbox record of its own text, which is enough to check where each reply
# lands.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
: "${PKG:?set PKG to the dist/release directory of a scratch install}"
WORK="${WORK:-$(mktemp -d)}"
mkdir -p "$WORK" && chmod 700 "$WORK"
RUNDIR="${XDG_RUNTIME_DIR:-}"
if [[ -z "$RUNDIR" || ! -d "$RUNDIR" ]]; then RUNDIR="$(mktemp -d /tmp/ddfs.XXXX)"; chmod 700 "$RUNDIR"; fi
SOCK="$RUNDIR/dd-fs-e2e-$$.sock"
DPORT="${DPORT:-20352}"
FPORT="${FPORT:-18391}"
CLI=(env -u https_proxy -u http_proxy -u no_proxy -u HTTPS_PROXY -u HTTP_PROXY -u ALL_PROXY -u all_proxy
  HOME="$WORK" ALADUO_DAEMON_SOCKET="$SOCK" node "$PKG/cli.js")
PLUGIN_LOG="$WORK/.aladuo/plugins/channels/feishu-topic/run/plugin.log"
DAEMON_PID="" FAKE_PID=""

cleanup() {
  "${CLI[@]}" channel feishu-topic stop </dev/null >/dev/null 2>&1 || true
  [[ -n "$DAEMON_PID" ]] && kill "$DAEMON_PID" 2>/dev/null || true
  [[ -n "$FAKE_PID" ]] && kill "$FAKE_PID" 2>/dev/null || true
  rm -f "$SOCK"
}
trap cleanup EXIT

start_daemon() {
  (cd "$PKG" && HOME="$WORK" ALADUO_PORT="$DPORT" ALADUO_DAEMON_SOCKET="$SOCK" \
    ALADUO_WORK_DIR="$WORK/work" ALADUO_LOG_LEVEL=info \
    ALADUO_CLAUDE_AUTH_SOURCE=claude_code_local exec node daemon.js >>"$WORK/daemon.log" 2>&1) &
  DAEMON_PID=$!
  for _ in $(seq 1 60); do curl -sf "127.0.0.1:$DPORT/healthz" >/dev/null && return; sleep 0.5; done
  echo "daemon did not come up; see $WORK/daemon.log" >&2; exit 1
}

F="http://127.0.0.1:$FPORT"
# ev <message_id> <chat_id> <thread_id or ""> <root_id or ""> <text> [sender_type] [message_type] [content_json]
ev() {
  node -e '
    const [mid, chat, thread, root, text, stype = "user", mtype = "text", content] = process.argv.slice(1);
    const message = { message_id: mid, chat_id: chat, chat_type: "group", message_type: mtype,
      content: content || JSON.stringify({ text }) };
    if (thread) message.thread_id = thread;
    if (root) message.root_id = root, message.parent_id = root;
    process.stdout.write(JSON.stringify({ sender: { sender_type: stype, sender_id: { open_id: "ou_member_123456" } }, message }));
  ' -- "$@"
}
inject() { curl -sf -XPOST "$F/_inject" -H 'Content-Type: application/json' -d "$1" >/dev/null; }
sent_json() { curl -sf "$F/_sent"; }
sent_count() { sent_json | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).length)'; }
# reply_to_has <root message_id> <text>: some reply to that root, in thread, contains text
reply_to_has() {
  sent_json | node -e '
    const a = JSON.parse(require("fs").readFileSync(0));
    process.exit(a.some((m) => m.reply_to === process.argv[1] && m.reply_in_thread === true
      && (m.text ?? "").includes(process.argv[2])) ? 0 : 1);' -- "$1" "$2"
}
# none_has <text>: no reply anywhere contains text
none_has() {
  sent_json | node -e '
    const a = JSON.parse(require("fs").readFileSync(0));
    process.exit(a.some((m) => (m.text ?? "").includes(process.argv[1])) ? 1 : 0);' -- "$1"
}
reaction_cycle_on() { # a reaction was added on $1 and later removed
  curl -sf "$F/_reactions" | node -e '
    const r = JSON.parse(require("fs").readFileSync(0)); const id = process.argv[1];
    const add = r.added.find((x) => x.message_id === id);
    process.exit(add && r.removed.some((x) => x.reaction_id === add.reaction_id) ? 0 : 1);' -- "$1"
}
inbox_len() { node -p "require('$WORK/fsstate/state.json').inbox.length"; }

PASS=0
check() {
  local desc="$1"; shift
  if "$@"; then echo "ok   $desc"; PASS=$((PASS + 1)); else echo "FAIL $desc" >&2; echo "--- plugin.log" >&2; tail -30 "$PLUGIN_LOG" >&2; exit 1; fi
}
wait_for() { local n=$(( $1 * 4 )); shift; for _ in $(seq 1 "$n"); do "$@" && return 0; sleep 0.25; done; return 1; }
count_is() { [[ "$(sent_count)" == "$1" ]]; }
log_has() { grep -q -- "$1" "$PLUGIN_LOG"; }

echo "work dir: $WORK"
(cd "$HERE" && exec node test/fake-feishu.mjs "$FPORT" >"$WORK/fake.log" 2>&1) &
FAKE_PID=$!
start_daemon

mkdir -p "$WORK/aladuo/config"
printf -- '---\nruntime: void\n---\n\nTest kind prompt.\n' >"$WORK/aladuo/config/feishu-topic.md"

TGZ="$(cd "$HERE" && npm pack --silent --pack-destination "$WORK")"
mkdir -p "$WORK/.config/duoduo"
cat >"$WORK/.config/duoduo/.env" <<EOF
FEISHU_APP_ID=cli_test
FEISHU_APP_SECRET=secret
FEISHU_FAKE_BASE=$F
FEISHU_ALLOW_GROUPS=oc_community
FEISHU_MENTION_ONLY_GROUPS=oc_quiet
FEISHU_STATE_DIR=$WORK/fsstate
FEISHU_OUTBOX_POLL_MS=300
FEISHU_TOPIC_MAX_INFLIGHT=1
EOF
chmod 600 "$WORK/.config/duoduo/.env"

check "channel install --from-path" bash -c "${CLI[*]} channel install --from-path '$WORK/$TGZ' </dev/null | grep -q 'installed feishu-topic'"
check "kind config kept (install never overwrites)" grep -q 'runtime: void' "$WORK/aladuo/config/feishu-topic.md"
check "channel start" bash -c "${CLI[*]} channel feishu-topic start </dev/null | grep -q 'started feishu-topic'"
check "adapter reaches Feishu and daemon" wait_for 10 log_has "daemon reachable"
check "bot identity resolved" log_has "connected to Feishu as duoduo-test (ou_bot)"

# --- filtering
inject "$(ev om_x1 oc_other omt_x "" "other group")"
check "chat outside FEISHU_ALLOW_GROUPS ignored" wait_for 5 log_has "om_x1: chat oc_other not in FEISHU_ALLOW_GROUPS"
inject "$(ev om_x2 oc_community "" "" "plain group message")"
check "message without thread_id ignored" wait_for 5 log_has "om_x2: not a topic message"
inject "$(ev om_x3 oc_community omt_x "" "from a bot" app)"
check "bot/app sender ignored" wait_for 5 log_has "om_x3: sender_type app"
check "nothing sent for ignored messages" count_is 0

# --- one session per topic, replies go to each topic's root
inject "$(ev om_a1 oc_community omt_a "" "question A")"
inject "$(ev om_b1 oc_community omt_b "" "question B")"
check "topic A answered in its own thread" wait_for 15 reply_to_has om_a1 "question A"
check "topic B answered in its own thread" wait_for 15 reply_to_has om_b1 "question B"
check "header marks a first post and the sender role" reply_to_has om_a1 "[话题首帖] 发送人=社区成员(123456)"
inject "$(ev om_a2 oc_community omt_a om_a1 "follow-up A")"
check "follow-up in topic A goes to A's root" wait_for 15 reply_to_has om_a1 "follow-up A"
check "follow-up marked as an in-topic reply" reply_to_has om_a1 "[话题内回复]"
check "follow-up did not leak into topic B" bash -c "! (curl -sf '$F/_sent' | grep -q '\"reply_to\":\"om_b1\",[^}]*follow-up A')"
check "received-reaction added on root and removed after the reply" wait_for 5 reaction_cycle_on om_a1

# --- joining a topic that existed before the bot
node -e '
  const u = (id, text, extra = {}) => ({ message_id: id, msg_type: "text", create_time: "1", deleted: false,
    sender: { id: "ou_asker_abcdef", sender_type: "user" }, body: { content: JSON.stringify({ text }) }, ...extra });
  const long = [u("om_l1", "LONG-ROOT")];
  for (let i = 1; i <= 120; i++) long.push(u("om_l_" + i, "filler-" + i + "."));
  process.stdout.write(JSON.stringify({
    omt_old: [
      u("om_o1", "old root question"),
      u("om_o2", "", { msg_type: "image", body: { content: JSON.stringify({ image_key: "img_old" }) } }),
      u("om_o3", "withdrawn words", { deleted: true }),
      u("om_o4", "earlier bot answer", { sender: { id: "cli_test", sender_type: "app" } }),
      u("om_c1", "", { msg_type: "interactive", body: { content: JSON.stringify({ title: "CARD-TITLE", elements: [[{ tag: "text", text: "card words" }]] }) } }),
      u("om_c2", "", { msg_type: "interactive", body: { content: JSON.stringify({ elements: [[{ tag: "text", text: "请升级至最新版本客户端，以查看内容" }]] }) } }),
      u("om_o5", "@_user_1 MENTION-TEXT", { mentions: [{ key: "@_user_1", id: "ou_bot", name: "duoduo-test" }] }),
    ],
    omt_long: long,
  }));' | curl -sf -XPOST "$F/_history" -d @- >/dev/null
OLD_EV="$(ev om_o5 oc_community omt_old om_o1 "" user text '{"text":"@_user_1 MENTION-TEXT"}' | node -e '
  const e = JSON.parse(require("fs").readFileSync(0));
  e.message.mentions = [{ key: "@_user_1", id: { open_id: "ou_bot" }, name: "duoduo-test" }];
  process.stdout.write(JSON.stringify(e));')"
inject "$OLD_EV"
check "mention in an older topic answered at that topic's root" wait_for 15 reply_to_has om_o1 "MENTION-TEXT"
check "mention is marked in the header" reply_to_has om_o1 "是否@机器人=是"
check "earlier messages included with their senders" reply_to_has om_o1 "社区成员(abcdef)：old root question"
check "bot's own earlier answer labelled" reply_to_has om_o1 "机器人（你）：earlier bot answer"
check "earlier image delivered as an attachment" reply_to_has om_o1 "[附件："
check "card text in history is readable" reply_to_has om_o1 "card words"
check "unreadable card labelled" reply_to_has om_o1 "[卡片消息，内容无法读取]"
check "withdrawn message left out" none_has "withdrawn words"
check "received-reaction placed on the mentioning message" wait_for 5 reaction_cycle_on om_o5
inject "$(ev om_o6 oc_community omt_old om_o1 "second question")"
check "history sent only once per session" wait_for 15 bash -c "curl -sf '$F/_sent' | node -e '
  const a = JSON.parse(require(\"fs\").readFileSync(0)).filter((m) => m.reply_to === \"om_o1\" && (m.text ?? \"\").includes(\"second question\"));
  process.exit(a.length && !a.some((m) => (m.text ?? \"\").includes(\"old root question\")) ? 0 : 1)'"
inject "$(ev om_l9 oc_community omt_long om_l1 "after a long topic")"
check "long topic: first post, latest messages and an omission note" wait_for 15 bash -c "curl -sf '$F/_sent' | node -e '
  const t = JSON.parse(require(\"fs\").readFileSync(0)).filter((m) => m.reply_to === \"om_l1\").map((m) => m.text ?? \"\").join(\"\");
  process.exit([\"LONG-ROOT\", \"filler-120.\", \"[中间省略 81 条]\", \"after a long topic\"].every((x) => t.includes(x)) && !t.includes(\"filler-5.\") ? 0 : 1)'"
inject "$(ev om_n9 oc_community omt_nohist om_n1 "history unavailable")"
check "history failure does not block the answer" wait_for 15 reply_to_has om_n1 "history unavailable"

# --- group that is served only on mention
inject "$(ev om_q1 oc_quiet omt_q "" "unmentioned first post")"
check "mention-only group: topic without a mention ignored" wait_for 5 log_has "om_q1: bot not mentioned"
inject "$(ev om_q2 oc_quiet omt_q om_q1 "" user text '{"text":"@_user_1 quiet question"}' | node -e '
  const e = JSON.parse(require("fs").readFileSync(0));
  e.message.mentions = [{ key: "@_user_1", id: { open_id: "ou_bot" }, name: "duoduo-test" }];
  process.stdout.write(JSON.stringify(e));')"
check "mention-only group: mention answered" wait_for 15 reply_to_has om_q1 "quiet question"
inject "$(ev om_q3 oc_quiet omt_q om_q1 "quiet follow-up")"
check "mention-only group: follow-up in a joined topic delivered" wait_for 15 reply_to_has om_q1 "quiet follow-up"
check "mention-only group: nothing said for the unmentioned post" none_has "unmentioned first post"

# --- silence
BEFORE="$(sent_count)"
inject "$(ev om_c1 oc_community omt_c "" "[NO_REPLY]")"
check "[NO_REPLY] record acknowledged" wait_for 15 log_has "is \[NO_REPLY\]; not sent"
check "[NO_REPLY] record not sent" count_is "$BEFORE"

# --- gateway command neutralised by the header line
inject "$(ev om_d1 oc_community omt_d "" "/status")"
check "member '/status' goes to the session as text, not as a gateway command" wait_for 15 reply_to_has om_d1 "/status"
check "no gateway status output" none_has "ALADUO Status"

# --- attachments
inject "$(ev om_e1 oc_community omt_e "" "" user image '{"image_key":"img_v3_abc"}')"
check "image downloaded and uploaded into the daemon's inbox" wait_for 10 bash -c "ls '$WORK/work/inbox'/*/ 2>/dev/null | grep -q '\.png'"

# --- dedup and restart
wait_for 10 count_is "$(( BEFORE + 2 ))" || true
BEFORE="$(sent_count)"
inject "$(ev om_a1 oc_community omt_a "" "question A")"
sleep 2
check "redelivered Feishu message deduplicated" count_is "$BEFORE"

"${CLI[@]}" channel feishu-topic stop </dev/null >/dev/null
"${CLI[@]}" channel feishu-topic start </dev/null >/dev/null
sleep 4
check "adapter restart resends nothing (fake replays all events; seen + cursor persisted)" count_is "$BEFORE"

# --- in-flight limit (FEISHU_TOPIC_MAX_INFLIGHT=1): plant a topic that stays in flight
"${CLI[@]}" channel feishu-topic stop </dev/null >/dev/null
node -e '
  const f = process.argv[1]; const s = JSON.parse(require("fs").readFileSync(f, "utf8"));
  s.sessions["feishu-topic:oc_community:omt_busy"] = { chatId: "oc_community", threadId: "omt_busy",
    rootMessageId: "om_busy", lastActive: Date.now(), pendingSince: Date.now() };
  require("fs").writeFileSync(f, JSON.stringify(s));' "$WORK/fsstate/state.json"
"${CLI[@]}" channel feishu-topic start </dev/null >/dev/null
inject "$(ev om_h1 oc_community omt_h "" "waits for a free slot")"
check "new topic deferred while the limit is reached" wait_for 10 log_has "deferred: 1 topic(s) in flight (limit 1)"
check "deferred topic not answered yet" none_has "waits for a free slot"
inject "$(ev om_a3 oc_community omt_a om_a1 "follow-up while busy")"
check "follow-up in an existing topic is not held by the limit" wait_for 15 reply_to_has om_a1 "follow-up while busy"
"${CLI[@]}" channel feishu-topic stop </dev/null >/dev/null
node -e '
  const f = process.argv[1]; const s = JSON.parse(require("fs").readFileSync(f, "utf8"));
  delete s.sessions["feishu-topic:oc_community:omt_busy"];
  require("fs").writeFileSync(f, JSON.stringify(s));' "$WORK/fsstate/state.json"
"${CLI[@]}" channel feishu-topic start </dev/null >/dev/null
check "deferred topic served once a slot is free (inbox persisted across restart)" wait_for 15 reply_to_has om_h1 "waits for a free slot"

# --- long reply split
LONG="$(node -e 'let s="";for(let i=0;i<300;i++)s+=`line ${i}: text for the split test, lorem ipsum.\n`;process.stdout.write(s)')"
inject "$(ev om_f1 oc_community omt_f "" "$LONG")"
split_ok() {
  sent_json | node -e '
    const a = JSON.parse(require("fs").readFileSync(0)).filter((m) => m.reply_to === "om_f1");
    process.exit(a.length >= 2 && a.every((m) => m.text.length <= 4000) ? 0 : 1);'
}
check "long reply split into parts of at most 4000 chars, all in topic F" wait_for 15 split_ok

# --- daemon down
kill "$DAEMON_PID"; wait "$DAEMON_PID" 2>/dev/null || true
inject "$(ev om_g1 oc_community omt_g "" "sent while the daemon is down")"
check "daemon down: adapter retries" wait_for 10 log_has "daemon unreachable"
check "daemon down: event held in the persisted inbox" wait_for 5 bash -c "[[ \$(node -p \"require('$WORK/fsstate/state.json').inbox.length\") -ge 1 ]]"
start_daemon
check "daemon back: held message delivered to its topic" wait_for 30 reply_to_has om_g1 "sent while the daemon is down"

echo "all $PASS checks passed"
