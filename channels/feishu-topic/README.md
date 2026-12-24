# duoduo-channel-feishu-topic

这是 duoduo 的飞书话题群渠道适配器。它是非官方实现，与 openduo 无关。它为飞书话题群里的每个话题建一个 duoduo 会话，并把回复发回该话题。

官方的 `@openduo/channel-feishu` 按 `chat_id` 建会话。在话题群里，这会让所有话题共用一个上下文；话题并发时，回复还可能发进别的话题。本适配器的会话键是 `feishu-topic:<chat_id>:<thread_id>`。每条回复都会回复该话题的根消息，并设置 `reply_in_thread`。

| 能做 | 不能做（这一版） |
|---|---|
| 话题首帖和话题内回复都进入同一个话题会话 | 单聊、普通群里的非话题消息：一律忽略 |
| 收文本、富文本、图片、文件，附件放进工作目录的 `inbox/` | 流式输出：回复在一轮结束后整条到达 |
| 回复用飞书 Markdown（post 的 `md` 标签）；被拒时改发纯文本 | 读取外部成员的姓名：只用 open_id 尾号 |
| 模型输出 `[NO_REPLY]` 时不发送任何内容 | |
| 首次进入已有话题时，附上此前的消息和图片 | |
| 用表情回应表示「已收到」，回复后撤回 | |
| 限制同时处理的话题数，超出时新话题排队 | |
| 话题空闲 7 天后自动归档会话 | |
| 适配器或 daemon 重启后不丢消息，也不重复发送 | |

## 工作方式

1. 飞书长连接推送 `im.message.receive_v1` 事件。适配器先把事件写进 `state.json` 的 inbox，再确认事件，所以 daemon 不可用时事件不会丢。
2. 入站循环逐条处理 inbox 中的事件。下列消息会被忽略：
   - 不在 `FEISHU_ALLOW_GROUPS` 里的群；
   - 没有 `thread_id` 的消息；
   - 机器人发出的消息。
3. 其余消息会被处理。适配器在正文前加一行元信息，再调用 `channel.ingress`。元信息包括：是首帖还是话题内回复、发送人是维护者还是社区成员、是否 @ 了机器人。成员发的 `/clear` 之类的文本因此不会被 daemon 当成网关命令执行。
4. 出站循环对每个话题调用 `channel.pull`，把回复发到话题根消息下，再调用 `channel.ack`。发送时带 `uuid`，所以重试不会重复发消息。

## 飞书应用配置

1. 在飞书开发者后台创建一个企业自建应用，开启机器人能力。
2. 在「事件与回调」中选择长连接接收事件，订阅 `im.message.receive_v1`。
3. 申请以下权限：
   - `im:message`
   - `im:message.group_msg`：获取群组中所有消息。这是敏感权限，需要审批；没有它就只能收到 @ 机器人的消息。
   - `im:message:send_as_bot`
   - `im:resource`
   - 表情回复权限（以控制台显示的名称为准）。
4. 如果要进外部群，在版本详情中打开「对外共享 → 允许机器人被添加到外部群」。这一项要求企业已完成认证。
5. 发布版本，等待管理员审核通过。
6. 由本企业成员把机器人拉进话题群。

接入前，建议先停掉渠道，在内部话题群里运行一次 `node test/probe.mjs`。它会打印收到的每个事件，用来确认两点：新话题首帖能触发事件；`thread_id`、`root_id` 的取值。

## 安装

1. 安装依赖并打包。SDK 会被打进包里，因为 `duoduo channel install` 不会执行 `npm install`：

   ```bash
   npm install && npm pack
   ```

2. 安装渠道：

   ```bash
   duoduo channel install --from-path ./duoduo-channel-feishu-topic-0.1.0.tgz
   ```

3. 在 `~/.config/duoduo/.env` 中写入配置，并把文件权限设为 0600：

   ```
   FEISHU_APP_ID=cli_xxx
   FEISHU_APP_SECRET=xxx
   FEISHU_ALLOW_GROUPS=oc_xxx
   ```

4. 启动渠道并查看日志：

   ```bash
   duoduo channel feishu-topic start
   duoduo channel feishu-topic logs
   ```

   日志中出现 `connected to Feishu as` 和 `daemon reachable`，就说明飞书和 daemon 两端都已连通。

安装时，CLI 会把 `config/feishu-topic.md` 复制到内核的 `config/feishu-topic.md`；如果目标文件已存在，则不覆盖。这个文件的正文是给模型的渠道提示。仓库里的是一份通用示例，请在内核的副本里写上你的项目、工作目录和回答规则。

## 环境变量

| 变量 | 必需 | 默认值 | 作用 |
|---|---|---|---|
| `FEISHU_APP_ID` / `FEISHU_APP_SECRET` | 是 | — | 自建应用凭据 |
| `FEISHU_ALLOW_GROUPS` | 是 | — | 要服务的群 chat_id，用逗号或空格分隔。为空时适配器拒绝启动 |
| `FEISHU_MENTION_ONLY_GROUPS` | 否 | — | 只在被 @ 时才进入话题的群；进入后，该话题的后续消息都会处理 |
| `FEISHU_DOMAIN` | 否 | `feishu` | `feishu`、`lark`，或开放平台的完整地址 |
| `FEISHU_MAINTAINERS` | 否 | — | 维护者的 open_id 列表。这些人的消息在元信息中标为「维护者」 |
| `FEISHU_TOPIC_MAX_INFLIGHT` | 否 | `3` | 同时处理的话题数上限。超出时，新话题在 inbox 中排队；已有话题的追问不受限制 |
| `FEISHU_TOPIC_IDLE_ARCHIVE_DAYS` | 否 | `7` | 话题空闲超过这个天数后，调用 `session.archive` 归档会话 |
| `FEISHU_STATE_DIR` | 否 | `~/.cache/feishu-topic-channel` | 存放 `state.json` 的目录 |
| `FEISHU_OUTBOX_POLL_MS` | 否 | `1500` | 有待回复的话题，按这个间隔拉取回复；其他话题每 60 秒拉一次 |
| `FEISHU_LOG_LEVEL` | 否 | `info` | `debug`、`info`、`warn`、`error` |
| `FEISHU_FAKE_BASE` | 否 | — | 仅测试使用：事件和接口都改走假服务器 |

## 测试

```bash
PKG=<临时安装目录>/node_modules/@openduo/duoduo/dist/release bash test/e2e.sh
```

测试会启动一个隔离的 daemon，使用 `runtime: void`，不调用任何模型。同时启动 `test/fake-feishu.mjs` 作为假的飞书开放平台。测试覆盖以下内容：

- 消息过滤；
- 每个话题的回复都落到自己的根消息下；
- 追问不会串到其他话题；
- `[NO_REPLY]` 不发送；
- 成员发的命令被中和，不会被当成网关命令执行；
- 附件能送达 daemon；
- 重复投递的事件被去重；
- 适配器重启后不重复发送；
- 同时处理的话题数达到上限时，新话题排队；
- daemon 停机期间消息保留在 inbox 中，恢复后补发。
