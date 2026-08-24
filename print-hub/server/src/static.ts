import fs from 'node:fs';
import path from 'node:path';
import type { Handler } from 'hono';

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

export function serveWeb(root: string): Handler {
  const index = path.join(root, 'index.html');
  const resolvedRoot = path.resolve(root);

  return async (c) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      return c.body(null, 405);
    }

    const rel = path.posix.normalize(decodeURIComponent(new URL(c.req.url).pathname)).replace(/^\/+/, '');
    if (rel.includes('\0') || rel.startsWith('..')) return c.body(null, 400);

    const candidate = rel ? path.resolve(resolvedRoot, rel) : index;
    if (!candidate.startsWith(resolvedRoot)) return c.body(null, 400);

    let file = '';
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) file = candidate;
      else if (fs.existsSync(index)) file = index;
    } catch {
      file = '';
    }

    if (!file) {
      return c.text('前端未构建。请在 print-hub 目录执行 npm run build', 503);
    }

    const body = c.req.method === 'HEAD' ? null : fs.readFileSync(file);
    return new Response(body, {
      headers: {
        'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      },
    });
  };
}
