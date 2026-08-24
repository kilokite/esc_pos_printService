import type { Context } from 'hono';

export function readToken(c: Context): string {
  const header = c.req.header('Authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  const custom = c.req.header('X-Print-Token');
  if (custom) return custom.trim();
  return (c.req.query('token') || '').trim();
}

export function tokensEqual(got: string, expected: string): boolean {
  if (!expected) return false;
  return got === expected;
}
