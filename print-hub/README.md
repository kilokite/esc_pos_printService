# print-hub

打印中枢。`print-service` 作为客户端连进来提供真实打印；本服务再对外提供认证 WebSocket、限流公开 HTTP，以及 React 管理页。

## 启动

需要 Node.js 20+。先开本仓库，再开打印服务。

```bash
cd print-hub
copy config.example.json config.json
npm install
npm run dev
```

开发时前后端分开：

- 管理页：http://127.0.0.1:5173
- 后端：http://127.0.0.1:8787

生产先编译再启动。前端打进 `dist/public`，服务端 JS 在 `dist/`，一个进程同时提供接口和管理页：

```bash
npm run build
npm start
```

- 管理页与接口：http://127.0.0.1:8787

## 接 print-service

在 `print-service/config.json` 里：

```json
{
  "ws": [
    {
      "url": "ws://127.0.0.1:8787/agent",
      "reconnectMs": 3000,
      "token": "change-me"
    }
  ]
}
```

`token` 必须与本仓库 `config.json` 的 `agentToken`（或未单独配置时的 `token`）一致。然后 `npm start` 启动 print-service。

## 接口

| 地址 | 认证 | 说明 |
|---|---|---|
| `GET /api/status` | 无 | 在线打印服务、最近任务、公开接口频率 |
| `POST /api/public/print` | 无，按 IP 限流 | Body 为打印 JSON。默认 60 秒最多 10 次 |
| `POST /api/print` | `Authorization: Bearer` 或 `X-Print-Token` | 与公开接口相同的打印 JSON，不限流 |
| `GET /ws?token=` | 需要 token | 对外 WebSocket，协议与 print-service 相同 |
| `GET /agent` | `agentToken` | 仅给 print-service 接入 |

限流在 `config.json` 的 `publicPrint`：`enabled` / `windowMs` / `max`。

## 对外 WebSocket

消息格式与 print-service 一致：

```json
{ "type": "print", "id": "job-1", "payload": { "commands": [] } }
{ "type": "ack", "id": "job-1", "ok": true }
{ "type": "ping" }
{ "type": "pong" }
```

`payload` 即 [print-service JSON 协议](../print-service/docs/JSON协议.md)。

```js
const ws = new WebSocket('ws://127.0.0.1:8787/ws?token=change-me');
ws.onopen = () => {
  ws.send(JSON.stringify({
    type: 'print',
    id: 'demo',
    payload: { commands: [{ op: 'text', text: 'hello' }, { op: 'cut' }] },
  }));
};
```

## 配置

| 字段 | 说明 |
|---|---|
| `token` | 管理 HTTP 与对外 `/ws` |
| `agentToken` | print-service 连 `/agent` 用。空则回退到 `token` |
| `publicPrint.max` / `windowMs` | 公开打印频率 |
| `printTimeoutMs` | 等打印服务 ack 的超时 |
