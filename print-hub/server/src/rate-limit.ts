export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
  ) {}

  check(key: string): { ok: true } | { ok: false; retryAfterSec: number } {
    const now = Date.now();
    const recent = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000));
      return { ok: false, retryAfterSec };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { ok: true };
  }
}

export function clientIp(req: { header: (name: string) => string | undefined }): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.header('x-real-ip') || 'local';
}
