import WebSocket from 'ws';
import type { AppConfig, WsEndpointConfig } from './config';
import { ValidationError, errorMessage } from './errors';
import type { PrintQueue } from './print-queue';
import { parsePrintJob } from './receipt/schema';

interface WsEnvelope {
  type?: string;
  id?: string;
  payload?: unknown;
}

export interface WsRuntime {
  stop(): void;
}

function sendJson(socket: WebSocket, body: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(body));
  }
}

function connectOne(endpoint: WsEndpointConfig, queue: PrintQueue, runtime: { stopped: boolean }): void {
  const headers: Record<string, string> = {};
  if (endpoint.token) headers.Authorization = `Bearer ${endpoint.token}`;

  console.log(`[print-service] 连接 WS ${endpoint.url}`);
  const socket = new WebSocket(endpoint.url, { headers });

  const pingTimer = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) {
      sendJson(socket, { type: 'ping' });
    }
  }, 30000);

  const scheduleReconnect = () => {
    clearInterval(pingTimer);
    if (runtime.stopped) return;
    const delay = endpoint.reconnectMs || 3000;
    console.log(`[print-service] WS 将在 ${delay}ms 后重连 ${endpoint.url}`);
    setTimeout(() => connectOne(endpoint, queue, runtime), delay);
  };

  socket.on('open', () => {
    console.log(`[print-service] WS 已连接 ${endpoint.url}`);
    sendJson(socket, {
      type: 'hello',
      client: 'xpeint-print-service',
      token: endpoint.token || undefined,
    });
  });

  socket.on('message', async (data) => {
    let msg: WsEnvelope;
    try {
      msg = JSON.parse(String(data)) as WsEnvelope;
    } catch {
      sendJson(socket, { type: 'ack', ok: false, error: '消息不是合法 JSON' });
      return;
    }

    if (msg.type === 'ping') {
      sendJson(socket, { type: 'pong' });
      return;
    }
    if (msg.type === 'pong') return;
    if (msg.type !== 'print') {
      sendJson(socket, { type: 'ack', id: msg.id, ok: false, error: `未知消息类型：${msg.type ?? ''}` });
      return;
    }

    const id = msg.id;
    try {
      const job = parsePrintJob(msg.payload);
      if (id && !job.id) job.id = id;
      const { result, done } = queue.run(job);
      await done;
      sendJson(socket, { type: 'ack', id: result.id, ok: true });
    } catch (err) {
      const status = err instanceof ValidationError ? '校验失败' : '打印失败';
      sendJson(socket, {
        type: 'ack',
        id,
        ok: false,
        error: `${status}: ${errorMessage(err)}`,
      });
    }
  });

  socket.on('close', (code, reason) => {
    console.log(`[print-service] WS 断开 ${endpoint.url} (${code} ${String(reason)})`);
    scheduleReconnect();
  });

  socket.on('error', (err) => {
    console.error(`[print-service] WS 错误 ${endpoint.url}:`, errorMessage(err));
  });
}

export function startWsClients(config: AppConfig, queue: PrintQueue): WsRuntime {
  const runtime = { stopped: false };
  for (const endpoint of config.ws) {
    connectOne(endpoint, queue, runtime);
  }
  return {
    stop() {
      runtime.stopped = true;
    },
  };
}
