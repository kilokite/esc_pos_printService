import { serve } from '@hono/node-server';
import { createNodeWebSocket } from '@hono/node-ws';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { WSContext } from 'hono/ws';
import type { Server } from 'node:http';
import { readToken, tokensEqual } from './auth.js';
import { loadConfig, webRoot } from './config.js';
import { PrintHub } from './hub.js';
import { parsePrintJob } from './job.js';
import { RateLimiter, clientIp } from './rate-limit.js';
import { serveWeb } from './static.js';

const config = loadConfig();
const hub = new PrintHub(config);
const limiter = new RateLimiter(config.publicPrint.windowMs, config.publicPrint.max);

const app = new Hono();
const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
app.use('/api/*', cors());

async function readJobFromRequest(c: { req: { json: () => Promise<unknown> } }) {
  const body = await c.req.json();
  return parsePrintJob(body);
}

app.get('/api/health', (c) => c.json({ ok: true }));

app.get('/api/status', (c) => {
  return c.json({
    ok: true,
    agents: hub.listAgents(),
    jobs: hub.recentJobs(),
    publicPrint: config.publicPrint,
  });
});

app.post('/api/print', async (c) => {
  if (!tokensEqual(readToken(c), config.token)) {
    return c.json({ ok: false, error: '未授权' }, 401);
  }
  try {
    const job = await readJobFromRequest(c);
    const result = await hub.dispatch(job, 'http-auth');
    return c.json(result, result.ok ? 200 : 503);
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.post('/api/public/print', async (c) => {
  if (!config.publicPrint.enabled) {
    return c.json({ ok: false, error: '公开打印接口已关闭' }, 403);
  }
  const limited = limiter.check(clientIp(c.req));
  if (!limited.ok) {
    c.header('Retry-After', String(limited.retryAfterSec));
    return c.json({
      ok: false,
      error: `请求过于频繁，请 ${limited.retryAfterSec} 秒后再试`,
    }, 429);
  }
  try {
    const job = await readJobFromRequest(c);
    const result = await hub.dispatch(job, 'http-public');
    return c.json(result, result.ok ? 200 : 503);
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

function send(ws: WSContext, body: unknown): void {
  ws.send(JSON.stringify(body));
}

function agentAllowed(c: { req: { header: (n: string) => string | undefined; query: (n: string) => string | undefined } }): boolean {
  const expected = config.agentToken || config.token;
  if (!expected) return true;
  const header = c.req.header('Authorization');
  const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const query = (c.req.query('token') || '').trim();
  return bearer === expected || query === expected;
}

app.get(
  '/ws',
  upgradeWebSocket((c) => {
    if (!tokensEqual(readToken(c), config.token)) {
      return {
        onOpen(_evt, ws) {
          send(ws, { type: 'ack', ok: false, error: '未授权' });
          ws.close();
        },
      };
    }
    return {
      onOpen() {
        console.log('[print-hub] 认证客户端已连接 /ws');
      },
      async onMessage(evt, ws) {
        let msg: { type?: string; id?: string; payload?: unknown };
        try {
          msg = JSON.parse(String(evt.data)) as typeof msg;
        } catch {
          send(ws, { type: 'ack', ok: false, error: '消息不是合法 JSON' });
          return;
        }
        if (msg.type === 'ping') {
          send(ws, { type: 'pong' });
          return;
        }
        if (msg.type === 'hello' || msg.type === 'pong') return;
        if (msg.type !== 'print') {
          send(ws, { type: 'ack', id: msg.id, ok: false, error: `未知消息类型：${msg.type ?? ''}` });
          return;
        }
        try {
          const job = parsePrintJob(msg.payload);
          if (msg.id && !job.id) job.id = msg.id;
          const result = await hub.dispatch(job, 'ws-auth');
          send(ws, { type: 'ack', ...result });
        } catch (err) {
          send(ws, {
            type: 'ack',
            id: msg.id,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      },
    };
  }),
);

// 重新挂 /agent，保证 onClose 能卸掉 agent
app.get(
  '/agent',
  upgradeWebSocket((c) => {
    if (!agentAllowed(c)) {
      return {
        onOpen(_evt, ws) {
          send(ws, { type: 'ack', ok: false, error: '未授权' });
          ws.close();
        },
      };
    }
    return {
      onOpen(_evt, ws) {
        hub.addAgent(ws);
      },
      onMessage(evt, ws) {
        const raw = String(evt.data);
        try {
          const msg = JSON.parse(raw) as { type?: string; client?: string };
          if (msg.type === 'ping') {
            send(ws, { type: 'pong' });
            return;
          }
          if (msg.type === 'hello' && msg.client) {
            // 仅打日志，身份已在连接时登记
            console.log(`[print-hub] agent hello: ${msg.client}`);
          }
        } catch {
          // ignore
        }
        hub.handleAgentMessage(raw);
      },
      onClose(_evt, ws) {
        hub.removeAgent(ws);
      },
    };
  }),
);

const publicDir = webRoot();
app.get('/*', serveWeb(publicDir));

const shown = config.host === '0.0.0.0' ? '127.0.0.1' : config.host;

const server = serve({
  fetch: app.fetch,
  hostname: config.host,
  port: config.port,
}, (info) => {
  console.log(`[print-hub] 管理页        http://${shown}:${info.port}`);
  console.log(`[print-hub] 打印服务接入  ws://${shown}:${info.port}/agent`);
  console.log(`[print-hub] 对外认证 WS   ws://${shown}:${info.port}/ws`);
  console.log(`[print-hub] 公开打印      POST /api/public/print`);
}) as Server;

injectWebSocket(server);
