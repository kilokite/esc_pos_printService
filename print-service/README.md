# print-service 使用说明

本机 USB 热敏打印机的网络打印服务。调用方通过 HTTP webhook 或远端 WebSocket 下发 JSON，服务排进队列后按指令打到本机打印机。

打印 JSON 的字段与指令见 [docs/JSON协议.md](docs/JSON协议.md)。

## 环境

- Node.js 20+
- Windows 上需用 [Zadig](https://zadig.akeo.ie/) 把热敏机驱动换成 WinUSB / libusbK
- 不要让系统「打印机和扫描仪」占用该设备（占用时会出现 `LIBUSB_ERROR_ACCESS`）

## 安装与启动

```bash
cd print-service
npm install
copy config.example.json config.json
npm run build
npm start
```

其他命令：

| 命令 | 作用 |
|---|---|
| `npm run build` | 编译 TypeScript 到 `dist/` |
| `npm start` | 运行编译后的 `dist/index.js` |
| `npm run dev` | 用 tsx 直接跑源码，改文件后自动重启 |
| `npm run typecheck` | 只做类型检查，不产出文件 |

启动后默认地址：

- 打印 webhook：`http://127.0.0.1:9101/print`
- 健康检查：`http://127.0.0.1:9101/health`
- 打印机列表：`http://127.0.0.1:9101/printers`

可用环境变量 `PRINT_SERVICE_CONFIG` 指定配置文件的绝对路径。未找到 `config.json` 时使用内置默认值。

## 配置

复制 `config.example.json` 为 `config.json` 后按需修改。相对路径（如图片临时目录）相对本项目根目录解析。

### http

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 是否开启 HTTP |
| `host` | `0.0.0.0` | 监听地址 |
| `port` | `9101` | 端口 |
| `path` | `/print` | 打印接口路径 |
| `token` | `""` | 非空时，`POST /print` 必须带鉴权 |

### ws

数组。每一项是一个出站连接，服务作为 **客户端** 连过去收任务。

| 字段 | 默认 | 说明 |
|---|---|---|
| `url` | 必填 | 如 `ws://host:8080/print` |
| `reconnectMs` | `3000` | 断开后重连间隔 |
| `token` | `""` | 写入握手 Header `Authorization: Bearer`，并出现在 `hello` 消息里 |

可同时连多个地址。不配则只走 HTTP。

### printer

| 字段 | 默认 | 说明 |
|---|---|---|
| `encoding` | `GB18030` | 中文小票常用 |
| `width` | `48` | 半角列数。80mm 常用 48，58mm 常用 32 |
| `paperDots` | `576` | 纸宽点数，图片默认最大宽度。80mm=576，58mm=384 |
| `vid` / `pid` | `null` | 指定 USB 设备；都为空则用检测到的第一台 |
| `hardwareInit` | `false` | 每单是否 `ESC @`。部分机会因此多走纸，出现空白额头 |
| `cutFeedDots` | `200` | 切前按点走纸（203DPI 约 8 点=1mm）。切到内容就加大，尾部空白过多就减小 |

### image

| 字段 | 默认 | 说明 |
|---|---|---|
| `tempDir` | `./tmp` | 远程图片下载目录，打印后删除 |
| `timeoutMs` | `15000` | 下载超时 |
| `maxBytes` | `5242880` | 单张图大小上限（5MB） |

## HTTP 接口

请求体上限 2MB。`GET /health`、`GET /printers` 不校验 token。

### POST /print

Body 为打印任务 JSON（见 [JSON 协议](docs/JSON协议.md)）。校验通过后立刻入队，**不等待打印结束**。

鉴权（仅当 `http.token` 非空）：

```
Authorization: Bearer <token>
```

或

```
X-Print-Token: <token>
```

成功（202）：

```json
{ "ok": true, "id": "任务id", "queued": 1 }
```

`id` 优先用 JSON 里的 `id`，否则自动生成。`queued` 是当前队列里尚未打完的任务数（含本单）。

失败：

| HTTP | body |
|---|---|
| 400 | `{ "ok": false, "error": "校验信息" }` |
| 401 | `{ "ok": false, "error": "未授权" }` |
| 404 | `{ "ok": false, "error": "未找到接口" }` |
| 500 | `{ "ok": false, "error": "..." }` |

打印过程中的 USB 失败只写服务日志，不会再改这条 HTTP 响应。

### GET /health

```json
{ "ok": true, "printers": 1, "pending": 0 }
```

### GET /printers

```json
{ "ok": true, "printers": [{ "vid": "0x483", "pid": "0x5743" }] }
```

### 调用示例

另开终端自动发示例请求（服务需已 `npm start`）：

```bash
npm run send
node examples/send.js capability
```

Windows cmd：

```bat
curl -X POST http://127.0.0.1:9101/print ^
  -H "Content-Type: application/json" ^
  --data-binary @examples/receipt.json
```

PowerShell：

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:9101/print `
  -ContentType "application/json" `
  -InFile examples/receipt.json
```

带 token：

```bat
curl -X POST http://127.0.0.1:9101/print ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer 你的token" ^
  --data-binary @examples/receipt.json
```

仓库示例：

- `examples/receipt.json`：商品小票 + 表格 + QR
- `examples/capability.json`：字体、样式、条码、QR、PDF417 对照

## WebSocket

服务主动连接 `config.ws[].url`。HTTP 与 WS 共用同一条 USB 队列，同时只能打一单。

连上后客户端发送：

```json
{ "type": "hello", "client": "xpeint-print-service", "token": "可选" }
```

远端下发打印（`payload` 与 HTTP Body 相同）：

```json
{ "type": "print", "id": "job-1", "payload": { "commands": [] } }
```

打完后回执：

```json
{ "type": "ack", "id": "job-1", "ok": true }
```

失败：

```json
{ "type": "ack", "id": "job-1", "ok": false, "error": "校验失败: ..." }
```

另有应用层 `ping` / `pong`（客户端约 30 秒发一次 ping）。连接断开后按 `reconnectMs` 重连。

WS 会等本单打印结束再 `ack`，与 HTTP 的「入队即返回」不同。

## 打印行为

1. 校验整份 JSON，未知 `op` 或缺字段会整单拒绝
2. 入队，USB 串行执行
3. 本单所有远程图片先下载到临时目录
4. 打开 USB → 每份副本先 `init` 并套默认行距 → 按 `commands` 顺序渲染
5. 关闭设备，删除临时图片

`copies` 为 1–20。每份都会完整重打一遍指令（含切刀）。

热敏机切刀在打印头前面：上一刀之后、下一张开头会有一段打不到的纸（额头）。这是机械间隙。服务默认不再每单 `ESC @`，以免再多走一段。切纸前按 `cutFeedDots` 走点，避免切进内容。若仍切到字，把 `cutFeedDots` 调到 240–280；若尾巴太长，降到 160 左右。

## USB 打不开

1. 在 Windows「设置 → 打印机和扫描仪」里删除该打印机
2. 用 Zadig：Options → List All Devices，选中热敏机，驱动选 WinUSB 或 libusbK
3. 以管理员身份运行本服务
4. 仍失败可先执行 `Stop-Service Spooler`

常见设备访问错误：`LIBUSB_ERROR_ACCESS`。
