import type { Printer } from 'escpos';
import { buildPdf417 } from '../barcode/pdf417';
import type { PreparedImages } from '../image/loader';
import { loadJobImage } from '../image/loader';
import { field, rule, wrap } from './layout';
import type {
  Align,
  PrintCommand,
  PrintJob,
  SizeValue,
  TableCustomColumn,
  TextStyleFields,
} from './types';

export interface RenderContext {
  imageMap: PreparedImages;
  paperDots: number;
  width: number;
  defaultLineSpace: number;
  cutFeedDots: number;
}

/** ESC J n：走纸 n 点，不受当前字号/行距影响 */
function feedDots(printer: Printer, dots: number): void {
  let left = Math.max(0, Math.floor(dots));
  while (left > 0) {
    const n = Math.min(255, left);
    printer.raw(Buffer.from([0x1b, 0x4a, n]));
    left -= n;
  }
}

function cutPaper(printer: Printer, partial: boolean): void {
  // 不用 printer.cut()：其内部是 feed || 3，传入 0 仍会再走 3 行，且行高随字号变
  printer.raw(Buffer.from([0x1d, 0x56, partial ? 0x01 : 0x00]));
}

function normalizeSize(size?: SizeValue): [number, number] | undefined {
  if (size === undefined) return undefined;
  if (typeof size === 'number') return [size, size];
  return size;
}

function applyTextStyle(printer: Printer, style: TextStyleFields): void {
  if (style.align) printer.align(style.align);
  if (style.font) printer.font(style.font);
  if (style.style) printer.style(style.style);
  const size = normalizeSize(style.size);
  if (size) printer.size(size[0], size[1]);
  if (style.lineSpace !== undefined) printer.lineSpace(style.lineSpace);
}

function applyAlign(printer: Printer, align?: Align): void {
  if (align) printer.align(align);
}

function tableAlign(align?: TableCustomColumn['align']): string | undefined {
  if (!align) return undefined;
  const map: Record<string, string> = {
    lt: 'LEFT',
    left: 'LEFT',
    ct: 'CENTER',
    center: 'CENTER',
    rt: 'RIGHT',
    right: 'RIGHT',
  };
  return map[align.toLowerCase()] ?? align.toUpperCase();
}

function qrimageAsync(printer: Printer, data: string, type: string, mode: string): Promise<void> {
  return new Promise((resolve, reject) => {
    printer.qrimage(data, { type, mode }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function renderCommand(
  printer: Printer,
  cmd: PrintCommand,
  ctx: RenderContext,
): Promise<void> {
  switch (cmd.op) {
    case 'init':
      printer.hardware('init');
      printer.lineSpace(ctx.defaultLineSpace);
      return;
    case 'text':
      applyTextStyle(printer, cmd);
      printer.text(cmd.text);
      return;
    case 'pureText':
      applyTextStyle(printer, cmd);
      printer.pureText(cmd.text);
      return;
    case 'feed':
      printer.feed(cmd.n ?? 1);
      return;
    case 'newLine':
      printer.newLine();
      return;
    case 'font':
      printer.font(cmd.value);
      return;
    case 'style':
      printer.style(cmd.value);
      return;
    case 'size': {
      const size = normalizeSize(cmd.value) ?? [cmd.width ?? 0, cmd.height ?? 0];
      printer.size(size[0], size[1]);
      return;
    }
    case 'align':
      printer.align(cmd.value);
      return;
    case 'lineSpace':
      printer.lineSpace(cmd.value ?? null);
      return;
    case 'spacing':
      printer.spacing(cmd.value ?? null);
      return;
    case 'encode':
      printer.encode(cmd.value);
      return;
    case 'reverse':
      printer.setReverseColors(cmd.on);
      return;
    case 'color':
      printer.color(cmd.value);
      return;
    case 'margin':
      if (cmd.left !== undefined) printer.marginLeft(cmd.left);
      if (cmd.right !== undefined) printer.marginRight(cmd.right);
      if (cmd.bottom !== undefined) printer.marginBottom(cmd.bottom);
      return;
    case 'hardware':
      printer.hardware(cmd.action);
      return;
    case 'control':
      printer.control(cmd.value);
      return;
    case 'line':
      if (cmd.char && cmd.char !== '-') printer.text(rule(printer.width, cmd.char));
      else printer.drawLine();
      return;
    case 'table':
      printer.table(cmd.cells);
      return;
    case 'tableCustom':
      printer.tableCustom(
        cmd.columns.map((col) => ({
          text: col.text,
          align: tableAlign(col.align),
          width: col.width,
          cols: col.cols,
          style: col.style,
        })),
        cmd.size ? { size: cmd.size } : {},
      );
      return;
    case 'image': {
      applyAlign(printer, cmd.align);
      const image = await loadJobImage(cmd, ctx.imageMap, ctx.paperDots);
      printer.lineSpace(0);
      printer.raster(image, cmd.rasterMode ?? 'normal');
      printer.lineSpace(ctx.defaultLineSpace);
      return;
    }
    case 'qr': {
      applyAlign(printer, cmd.align);
      if ((cmd.mode ?? 'raster') === 'native') {
        printer.qrcode(cmd.data, cmd.version ?? 5, cmd.level ?? 'm', cmd.size ?? 6);
      } else {
        await qrimageAsync(printer, cmd.data, cmd.type ?? 'png', cmd.qrMode ?? 'normal');
      }
      return;
    }
    case 'barcode':
      applyAlign(printer, cmd.align);
      printer.barcode(cmd.data, cmd.type, {
        width: cmd.width,
        height: cmd.height,
        position: cmd.position,
        font: cmd.font,
        includeParity: cmd.includeParity,
      });
      return;
    case 'pdf417':
      applyAlign(printer, cmd.align);
      printer.raw(buildPdf417(cmd.data, {
        columns: cmd.columns,
        rows: cmd.rows,
        width: cmd.width,
        height: cmd.height,
        ecLevel: cmd.ecLevel,
        truncated: cmd.truncated,
      }));
      return;
    case 'cut':
      printer.size(0, 0);
      printer.style('normal');
      printer.lineSpace(ctx.defaultLineSpace);
      feedDots(printer, ctx.cutFeedDots);
      if (cmd.feed) printer.feed(cmd.feed);
      cutPaper(printer, cmd.partial !== false);
      return;
    case 'beep':
      printer.beep(cmd.n, cmd.t);
      return;
    case 'cashdraw':
      printer.cashdraw(cmd.pin ?? 2);
      return;
    case 'raw':
      if (cmd.hex) printer.raw(cmd.hex);
      else if (cmd.base64) printer.raw(Buffer.from(cmd.base64, 'base64'));
      return;
    case 'wrap':
      applyTextStyle(printer, cmd);
      for (const line of wrap(cmd.text, ctx.width, cmd.indent ?? '')) {
        printer.text(line);
      }
      return;
    case 'field':
      applyTextStyle(printer, cmd);
      printer.text(field(cmd.label, cmd.value, cmd.labelCols));
      return;
    default: {
      const neverCmd: never = cmd;
      throw new Error(`未处理的指令：${JSON.stringify(neverCmd)}`);
    }
  }
}

export async function renderReceipt(
  printer: Printer,
  job: PrintJob,
  ctx: RenderContext,
): Promise<void> {
  for (const cmd of job.commands) {
    await renderCommand(printer, cmd, ctx);
  }
}
