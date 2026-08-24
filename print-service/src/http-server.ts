import http from 'node:http';
import type { AppConfig } from './config';
import { ValidationError, errorMessage } from './errors';
import type { PrintQueue } from './print-queue';
import { listPrinters } from './printer';
import { parsePrintJob } from './receipt/schema';

function readBody(req: http.IncomingMessage, limit = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.destroy();
        reject(new ValidationError('请求体过大'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
  });
  res.end(data);
}

function normalizePath(urlPath: string): string {
  if (urlPath.length > 1 && urlPath.endsWith('/')) return urlPath.slice(0, -1);
  return urlPath;
}

function authorized(req: http.IncomingMessage, token: string): boolean {
  if (!token) return true;
  const header = req.headers.authorization;
  if (header === `Bearer ${token}`) return true;
  const custom = req.headers['x-print-token'];
  return custom === token;
}

export function startHttpServer(config: AppConfig, queue: PrintQueue): http.Server {
  const printPath = normalizePath(config.http.path || '/print');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = normalizePath(url.pathname);

    try {
      if (req.method === 'GET' && pathname === '/health') {
        const printers = listPrinters();
        sendJson(res, 200, {
          ok: true,
          printers: printers.length,
          pending: queue.pendingCount,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/printers') {
        sendJson(res, 200, { ok: true, printers: listPrinters() });
        return;
      }

      if (req.method === 'POST' && pathname === printPath) {
        if (!authorized(req, config.http.token)) {
          sendJson(res, 401, { ok: false, error: '未授权' });
          return;
        }

        const raw = await readBody(req);
        let parsed: unknown;
        try {
          parsed = raw ? JSON.parse(raw) : {};
        } catch {
          throw new ValidationError('请求体不是合法 JSON');
        }

        const job = parsePrintJob(parsed);
        const { result, done } = queue.run(job);
        done.catch(() => undefined);
        sendJson(res, 202, { ok: true, id: result.id, queued: result.queued });
        return;
      }

      sendJson(res, 404, { ok: false, error: '未找到接口' });
    } catch (err) {
      const status = err instanceof ValidationError ? err.statusCode : 500;
      sendJson(res, status, { ok: false, error: errorMessage(err) });
    }
  });

  server.listen(config.http.port, config.http.host, () => {
    const shownHost = config.http.host === '0.0.0.0' ? '127.0.0.1' : config.http.host;
    console.log(`[print-service] webhook: http://${shownHost}:${config.http.port}${printPath}`);
    console.log(`[print-service] health:   http://${shownHost}:${config.http.port}/health`);
  });

  return server;
}
