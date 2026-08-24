export type Align = 'lt' | 'ct' | 'rt';
export type FontFamily = 'a' | 'b' | 'c';
export type TextStyle = 'normal' | 'b' | 'i' | 'u' | 'u2' | 'bi' | 'bu' | 'biu';

export type Command =
  | { op: 'text'; text: string; align?: Align; style?: TextStyle; size?: [number, number]; font?: FontFamily }
  | { op: 'line'; char?: string }
  | { op: 'feed'; n?: number }
  | { op: 'wrap'; text: string; indent?: string; align?: Align }
  | { op: 'field'; label: string; value: string; labelCols?: number }
  | { op: 'qr'; data: string; mode?: 'raster' | 'native'; align?: Align }
  | { op: 'barcode'; data: string; type: string; align?: Align }
  | { op: 'image'; src: string; dither?: boolean; align?: Align; maxWidth?: number; maxHeight?: number }
  | { op: 'pdf417'; data: string; align?: Align }
  | { op: 'cut'; partial?: boolean };

export interface PrintJob {
  id?: string;
  copies?: number;
  options?: { encoding?: string; width?: number; lineSpace?: number };
  commands: Command[];
}

export const OP_LABELS: Record<Command['op'], string> = {
  text: '文本',
  line: '分隔线',
  feed: '空行',
  wrap: '自动换行',
  field: '标签行',
  qr: '二维码',
  barcode: '一维码',
  image: '图片',
  pdf417: 'PDF417',
  cut: '切纸',
};

export function commandHint(cmd: Command): string {
  switch (cmd.op) {
    case 'text':
    case 'wrap':
      return cmd.text.trim() || '空文本';
    case 'field':
      return `${cmd.label} ${cmd.value}`.trim() || '空字段';
    case 'line':
      return cmd.char || '-';
    case 'feed':
      return `${cmd.n ?? 1} 行`;
    case 'qr':
    case 'pdf417':
    case 'barcode':
      return cmd.data.trim() || '无内容';
    case 'image':
      return cmd.src.trim() || '无路径';
    case 'cut':
      return cmd.partial === false ? '全切' : '半切';
  }
}

export function emptyCommand(op: Command['op']): Command {
  switch (op) {
    case 'text':
      return { op: 'text', text: '', align: 'lt', style: 'normal', size: [0, 0] };
    case 'line':
      return { op: 'line', char: '-' };
    case 'feed':
      return { op: 'feed', n: 1 };
    case 'wrap':
      return { op: 'wrap', text: '', indent: '', align: 'lt' };
    case 'field':
      return { op: 'field', label: '', value: '', labelCols: 8 };
    case 'qr':
      return { op: 'qr', data: '', mode: 'raster', align: 'ct' };
    case 'barcode':
      return { op: 'barcode', data: '', type: 'CODE128', align: 'ct' };
    case 'image':
      return { op: 'image', src: '', dither: true, align: 'ct' };
    case 'pdf417':
      return { op: 'pdf417', data: '', align: 'ct' };
    case 'cut':
      return { op: 'cut', partial: true };
  }
}

export function defaultJob(): PrintJob {
  return {
    copies: 1,
    options: { encoding: 'GB18030', width: 48, lineSpace: 28 },
    commands: [
      { op: 'text', text: '示例店', align: 'ct', style: 'b', size: [1, 1] },
      { op: 'text', text: '热敏小票', align: 'ct', style: 'normal', size: [0, 0] },
      { op: 'line', char: '-' },
      { op: 'field', label: '单号', value: 'A-10001', labelCols: 6 },
      { op: 'text', text: '苹果  x2          ¥12.00', align: 'lt', style: 'normal', size: [0, 0] },
      { op: 'text', text: '香蕉  x1           ¥5.00', align: 'lt', style: 'normal', size: [0, 0] },
      { op: 'line' },
      { op: 'text', text: '合计  ¥17.00', align: 'rt', style: 'b', size: [0, 0] },
      { op: 'qr', data: 'https://example.com/order/A-10001', mode: 'raster', align: 'ct' },
      { op: 'text', text: '谢谢惠顾', align: 'ct', style: 'normal', size: [0, 0] },
      { op: 'cut', partial: true },
    ],
  };
}

function dispWidth(str: string): number {
  let w = 0;
  for (const ch of str) w += ch.charCodeAt(0) > 0xff ? 2 : 1;
  return w;
}

function pad(str: string, width: number, align: Align = 'lt'): string {
  const gap = Math.max(0, width - dispWidth(str));
  if (align === 'ct') {
    const left = Math.floor(gap / 2);
    return ' '.repeat(left) + str;
  }
  if (align === 'rt') return ' '.repeat(gap) + str;
  return str;
}

/** Font A：每列 12 点。48 列 = 576 点（80mm），32 列 = 384 点（58mm）。 */
export const DOTS_PER_COL = 12;

export function paperDotsFor(cols: number): number {
  return cols * DOTS_PER_COL;
}

export function fitPrintSize(
  srcW: number,
  srcH: number,
  maxWidth?: number,
  maxHeight?: number | null,
): { width: number; height: number } {
  let scale = 1;
  if (maxWidth && srcW > maxWidth) scale = Math.min(scale, maxWidth / srcW);
  if (maxHeight && srcH > maxHeight) scale = Math.min(scale, maxHeight / srcH);
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

export type PreviewItem =
  | { kind: 'line'; text: string }
  | { kind: 'image'; src: string; align: Align; maxWidth?: number; maxHeight?: number };

export function previewItems(job: PrintJob): PreviewItem[] {
  const width = job.options?.width ?? 48;
  const items: PreviewItem[] = [];
  for (const cmd of job.commands) {
    switch (cmd.op) {
      case 'text':
        items.push({ kind: 'line', text: pad(cmd.text, width, cmd.align) });
        break;
      case 'wrap':
        items.push({ kind: 'line', text: pad((cmd.indent || '') + cmd.text, width, cmd.align) });
        break;
      case 'field':
        items.push({ kind: 'line', text: `${cmd.label} ${cmd.value}` });
        break;
      case 'line':
        items.push({ kind: 'line', text: (cmd.char || '-').repeat(Math.floor(width / (cmd.char?.length || 1))) });
        break;
      case 'feed':
        for (let i = 0; i < (cmd.n || 1); i++) items.push({ kind: 'line', text: '' });
        break;
      case 'qr':
        items.push({ kind: 'line', text: pad(`[QR] ${cmd.data.slice(0, 20)}`, width, cmd.align || 'ct') });
        break;
      case 'barcode':
        items.push({ kind: 'line', text: pad(`[BAR ${cmd.type}] ${cmd.data}`, width, cmd.align || 'ct') });
        break;
      case 'image':
        items.push({
          kind: 'image',
          src: cmd.src,
          align: cmd.align ?? 'ct',
          maxWidth: cmd.maxWidth,
          maxHeight: cmd.maxHeight,
        });
        break;
      case 'pdf417':
        items.push({ kind: 'line', text: pad(`[PDF417] ${cmd.data.slice(0, 16)}`, width, 'ct') });
        break;
      case 'cut':
        items.push({ kind: 'line', text: pad('-- 切纸 --', width, 'ct') });
        break;
    }
  }
  return items;
}
