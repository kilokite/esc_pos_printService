import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Image as EscposImageType } from 'escpos';
import type { ImageConfig } from '../config';
import type { ImageCommand, PrintJob } from '../receipt/types';
import { loadDitherImage, type DitherOptions } from './dither-image';

export interface PreparedImages {
  files: Map<string, string>;
  temps: string[];
}

function isRemoteUrl(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

function extFrom(url: string, contentType: string | null): string {
  const fromUrl = path.extname(new URL(url).pathname).toLowerCase();
  if (fromUrl && fromUrl.length <= 5) return fromUrl;
  const map: Record<string, string> = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/bmp': '.bmp',
  };
  if (contentType) {
    const ct = contentType.split(';')[0].trim().toLowerCase();
    if (map[ct]) return map[ct];
  }
  return '.png';
}

async function downloadToTemp(url: string, cfg: ImageConfig): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), cfg.timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { signal: ac.signal, redirect: 'follow' });
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError' ? '下载超时' : String(err);
    throw new Error(`下载图片失败 ${url}: ${msg}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`下载图片失败 ${res.status} ${url}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > cfg.maxBytes) {
    throw new Error(`图片超过大小限制（${cfg.maxBytes} 字节）：${url}`);
  }

  await fs.mkdir(cfg.tempDir, { recursive: true });
  const dest = path.join(cfg.tempDir, `${randomUUID()}${extFrom(url, res.headers.get('content-type'))}`);
  await fs.writeFile(dest, buf);
  return dest;
}

function collectImageSrcs(job: PrintJob): string[] {
  const srcs: string[] = [];
  for (const cmd of job.commands) {
    if (cmd.op === 'image') srcs.push(cmd.src);
  }
  return [...new Set(srcs)];
}

export async function prepareImages(job: PrintJob, cfg: ImageConfig): Promise<PreparedImages> {
  const files = new Map<string, string>();
  const temps: string[] = [];

  for (const src of collectImageSrcs(job)) {
    if (isRemoteUrl(src)) {
      const local = await downloadToTemp(src, cfg);
      files.set(src, local);
      temps.push(local);
    } else {
      const local = path.isAbsolute(src) ? src : path.resolve(src);
      try {
        await fs.access(local);
      } catch {
        throw new Error(`本地图片不存在：${local}`);
      }
      files.set(src, local);
    }
  }

  return { files, temps };
}

export async function cleanupImages(prepared: PreparedImages): Promise<void> {
  await Promise.all(prepared.temps.map(async (file) => {
    try {
      await fs.unlink(file);
    } catch {
      // 临时文件清理失败不影响打印结果
    }
  }));
}

export async function loadJobImage(
  cmd: ImageCommand,
  prepared: PreparedImages,
  defaultMaxWidth: number,
): Promise<EscposImageType> {
  const file = prepared.files.get(cmd.src);
  if (!file) throw new Error(`图片未准备：${cmd.src}`);

  const options: DitherOptions = {
    dither: cmd.dither ?? true,
    threshold: cmd.threshold ?? 128,
    maxWidth: cmd.maxWidth ?? defaultMaxWidth,
    maxHeight: cmd.maxHeight ?? null,
    aspectFix: cmd.aspectFix ?? 1,
  };
  return loadDitherImage(file, options);
}
