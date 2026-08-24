const GS = 0x1d;
const PDF417_CN = 0x30;

export interface Pdf417Options {
  columns?: number;
  rows?: number;
  width?: number;
  height?: number;
  ecLevel?: number;
  truncated?: boolean;
}

function gsParenK(fn: number, params: number[] = []): Buffer {
  const n = 2 + params.length;
  const pL = n & 0xff;
  const pH = (n >> 8) & 0xff;
  return Buffer.from([GS, 0x28, 0x6b, pL, pH, PDF417_CN, fn, ...params]);
}

/** 构造 ESC/POS 原生 PDF417 指令（GS ( k，cn=48） */
export function buildPdf417(text: string, opts: Pdf417Options = {}): Buffer {
  const columns = opts.columns ?? 0;
  const rows = opts.rows ?? 0;
  const width = opts.width ?? 1;
  const height = opts.height ?? 1;
  const ecLevel = opts.ecLevel ?? 1;
  const truncated = opts.truncated ?? false;
  const data = Buffer.from(text, 'utf8');
  const chunks: Buffer[] = [];

  chunks.push(gsParenK(65, [columns & 0xff]));
  chunks.push(gsParenK(66, [rows & 0xff]));
  chunks.push(gsParenK(67, [width & 0xff]));
  chunks.push(gsParenK(68, [height & 0xff]));
  chunks.push(gsParenK(69, [48, 48 + (ecLevel & 0x0f)]));
  chunks.push(gsParenK(70, [truncated ? 1 : 0]));

  const storeLen = 3 + data.length;
  const storeHeader = Buffer.from([
    GS, 0x28, 0x6b,
    storeLen & 0xff, (storeLen >> 8) & 0xff,
    PDF417_CN, 80, 48,
  ]);
  chunks.push(Buffer.concat([storeHeader, data]));
  chunks.push(gsParenK(81, [48]));

  return Buffer.concat(chunks);
}
