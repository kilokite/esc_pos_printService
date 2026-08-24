import { ValidationError } from '../errors';
import {
  PRINT_OPS,
  type Align,
  type FontFamily,
  type PrintCommand,
  type PrintJob,
  type PrintOp,
  type SizeValue,
  type TableCustomColumn,
  type TextStyle,
} from './types';

const ALIGNS = new Set<Align>(['lt', 'ct', 'rt']);
const FONTS = new Set<FontFamily>(['a', 'b', 'c']);
const STYLES = new Set<TextStyle>([
  'normal', 'b', 'i', 'u', 'u2', 'bi', 'bu', 'bu2', 'biu', 'biu2', 'iu', 'iu2',
]);
const HARDWARE = new Set(['init', 'select', 'reset']);
const CONTROLS = new Set(['lf', 'glf', 'ff', 'cr', 'ht', 'vt']);
const QR_MODES = new Set(['raster', 'native']);
const QR_LEVELS = new Set(['l', 'm', 'q', 'h']);
const RASTER_MODES = new Set(['normal', 'dw', 'dh', 'dwdh']);
const BARCODE_POS = new Set(['off', 'abv', 'blw', 'bth']);
const TABLE_ALIGNS = new Set(['lt', 'ct', 'rt', 'left', 'center', 'right']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pathOf(index: number, field?: string): string {
  return field ? `commands[${index}].${field}` : `commands[${index}]`;
}

function expectString(obj: Record<string, unknown>, key: string, loc: string): string {
  const v = obj[key];
  if (typeof v !== 'string') throw new ValidationError(`${loc} 必须是字符串`);
  return v;
}

function optionalString(obj: Record<string, unknown>, key: string, loc: string): string | undefined {
  if (obj[key] === undefined) return undefined;
  if (typeof obj[key] !== 'string') throw new ValidationError(`${loc} 必须是字符串`);
  return obj[key] as string;
}

function optionalBool(obj: Record<string, unknown>, key: string, loc: string): boolean | undefined {
  if (obj[key] === undefined) return undefined;
  if (typeof obj[key] !== 'boolean') throw new ValidationError(`${loc} 必须是布尔值`);
  return obj[key] as boolean;
}

function optionalNumber(obj: Record<string, unknown>, key: string, loc: string): number | undefined {
  if (obj[key] === undefined) return undefined;
  if (typeof obj[key] !== 'number' || !Number.isFinite(obj[key])) {
    throw new ValidationError(`${loc} 必须是数字`);
  }
  return obj[key] as number;
}

function optionalInt(obj: Record<string, unknown>, key: string, loc: string, min?: number, max?: number): number | undefined {
  const n = optionalNumber(obj, key, loc);
  if (n === undefined) return undefined;
  if (!Number.isInteger(n)) throw new ValidationError(`${loc} 必须是整数`);
  if (min !== undefined && n < min) throw new ValidationError(`${loc} 不能小于 ${min}`);
  if (max !== undefined && n > max) throw new ValidationError(`${loc} 不能大于 ${max}`);
  return n;
}

function parseSizeValue(value: unknown, loc: string): SizeValue {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 7) {
    return value;
  }
  if (Array.isArray(value) && value.length === 2) {
    const [w, h] = value;
    if (
      typeof w === 'number' && typeof h === 'number' &&
      Number.isInteger(w) && Number.isInteger(h) &&
      w >= 0 && w <= 7 && h >= 0 && h <= 7
    ) {
      return [w, h];
    }
  }
  throw new ValidationError(`${loc} 必须是 0-7 或 [宽, 高]`);
}

function parseTextStyleFields(obj: Record<string, unknown>, index: number): {
  align?: Align;
  font?: FontFamily;
  style?: TextStyle;
  size?: SizeValue;
  lineSpace?: number | null;
} {
  const out: {
    align?: Align;
    font?: FontFamily;
    style?: TextStyle;
    size?: SizeValue;
    lineSpace?: number | null;
  } = {};

  if (obj.align !== undefined) {
    if (typeof obj.align !== 'string' || !ALIGNS.has(obj.align as Align)) {
      throw new ValidationError(`${pathOf(index, 'align')} 必须是 lt / ct / rt`);
    }
    out.align = obj.align as Align;
  }
  if (obj.font !== undefined) {
    if (typeof obj.font !== 'string' || !FONTS.has(obj.font as FontFamily)) {
      throw new ValidationError(`${pathOf(index, 'font')} 必须是 a / b / c`);
    }
    out.font = obj.font as FontFamily;
  }
  if (obj.style !== undefined) {
    if (typeof obj.style !== 'string' || !STYLES.has(obj.style as TextStyle)) {
      throw new ValidationError(`${pathOf(index, 'style')} 不是合法样式`);
    }
    out.style = obj.style as TextStyle;
  }
  if (obj.size !== undefined) {
    out.size = parseSizeValue(obj.size, pathOf(index, 'size'));
  }
  if (obj.lineSpace !== undefined) {
    if (obj.lineSpace === null) out.lineSpace = null;
    else {
      const n = optionalInt(obj, 'lineSpace', pathOf(index, 'lineSpace'), 0, 255);
      if (n !== undefined) out.lineSpace = n;
    }
  }
  return out;
}

function parseTableColumn(value: unknown, loc: string): TableCustomColumn {
  if (!isRecord(value)) throw new ValidationError(`${loc} 必须是对象`);
  const text = expectString(value, 'text', `${loc}.text`);
  const col: TableCustomColumn = { text };
  if (value.align !== undefined) {
    if (typeof value.align !== 'string' || !TABLE_ALIGNS.has(value.align)) {
      throw new ValidationError(`${loc}.align 不合法`);
    }
    col.align = value.align as TableCustomColumn['align'];
  }
  const width = optionalNumber(value, 'width', `${loc}.width`);
  if (width !== undefined) col.width = width;
  const cols = optionalInt(value, 'cols', `${loc}.cols`, 1);
  if (cols !== undefined) col.cols = cols;
  if (value.style !== undefined) {
    if (typeof value.style !== 'string' || !STYLES.has(value.style as TextStyle)) {
      throw new ValidationError(`${loc}.style 不是合法样式`);
    }
    col.style = value.style as TextStyle;
  }
  return col;
}

function parseCommand(value: unknown, index: number): PrintCommand {
  if (!isRecord(value)) {
    throw new ValidationError(`${pathOf(index)} 必须是对象`);
  }
  const op = value.op;
  if (typeof op !== 'string' || !PRINT_OPS.includes(op as PrintOp)) {
    throw new ValidationError(`${pathOf(index, 'op')} 未知指令：${String(op)}`);
  }

  switch (op as PrintOp) {
    case 'init':
      return { op: 'init' };
    case 'text':
      return { op: 'text', text: expectString(value, 'text', pathOf(index, 'text')), ...parseTextStyleFields(value, index) };
    case 'pureText':
      return { op: 'pureText', text: expectString(value, 'text', pathOf(index, 'text')), ...parseTextStyleFields(value, index) };
    case 'feed':
      return { op: 'feed', n: optionalInt(value, 'n', pathOf(index, 'n'), 1, 50) };
    case 'newLine':
      return { op: 'newLine' };
    case 'font': {
      const font = expectString(value, 'value', pathOf(index, 'value'));
      if (!FONTS.has(font as FontFamily)) throw new ValidationError(`${pathOf(index, 'value')} 必须是 a / b / c`);
      return { op: 'font', value: font as FontFamily };
    }
    case 'style': {
      const style = expectString(value, 'value', pathOf(index, 'value'));
      if (!STYLES.has(style as TextStyle)) throw new ValidationError(`${pathOf(index, 'value')} 不是合法样式`);
      return { op: 'style', value: style as TextStyle };
    }
    case 'size': {
      if (value.value !== undefined) {
        return { op: 'size', value: parseSizeValue(value.value, pathOf(index, 'value')) };
      }
      const width = optionalInt(value, 'width', pathOf(index, 'width'), 0, 7);
      const height = optionalInt(value, 'height', pathOf(index, 'height'), 0, 7);
      if (width === undefined || height === undefined) {
        throw new ValidationError(`${pathOf(index)} 需要 value 或 width+height`);
      }
      return { op: 'size', width, height };
    }
    case 'align': {
      const align = expectString(value, 'value', pathOf(index, 'value'));
      if (!ALIGNS.has(align as Align)) throw new ValidationError(`${pathOf(index, 'value')} 必须是 lt / ct / rt`);
      return { op: 'align', value: align as Align };
    }
    case 'lineSpace':
      if (value.value === null) return { op: 'lineSpace', value: null };
      return { op: 'lineSpace', value: optionalInt(value, 'value', pathOf(index, 'value'), 0, 255) ?? null };
    case 'spacing':
      if (value.value === null) return { op: 'spacing', value: null };
      return { op: 'spacing', value: optionalInt(value, 'value', pathOf(index, 'value'), 0, 255) ?? null };
    case 'encode':
      return { op: 'encode', value: expectString(value, 'value', pathOf(index, 'value')) };
    case 'reverse': {
      if (typeof value.on !== 'boolean') throw new ValidationError(`${pathOf(index, 'on')} 必须是布尔值`);
      return { op: 'reverse', on: value.on };
    }
    case 'color': {
      const n = optionalInt(value, 'value', pathOf(index, 'value'), 0, 1);
      if (n !== 0 && n !== 1) throw new ValidationError(`${pathOf(index, 'value')} 必须是 0 或 1`);
      return { op: 'color', value: n };
    }
    case 'margin':
      return {
        op: 'margin',
        left: optionalInt(value, 'left', pathOf(index, 'left'), 0, 255),
        right: optionalInt(value, 'right', pathOf(index, 'right'), 0, 255),
        bottom: optionalInt(value, 'bottom', pathOf(index, 'bottom'), 0, 255),
      };
    case 'hardware': {
      const action = expectString(value, 'action', pathOf(index, 'action'));
      if (!HARDWARE.has(action)) throw new ValidationError(`${pathOf(index, 'action')} 必须是 init / select / reset`);
      return { op: 'hardware', action: action as 'init' | 'select' | 'reset' };
    }
    case 'control': {
      const ctrl = expectString(value, 'value', pathOf(index, 'value'));
      if (!CONTROLS.has(ctrl)) throw new ValidationError(`${pathOf(index, 'value')} 不是合法控制符`);
      return { op: 'control', value: ctrl as 'lf' | 'glf' | 'ff' | 'cr' | 'ht' | 'vt' };
    }
    case 'line':
      return { op: 'line', char: optionalString(value, 'char', pathOf(index, 'char')) };
    case 'table': {
      if (!Array.isArray(value.cells) || value.cells.length === 0 || !value.cells.every((c) => typeof c === 'string')) {
        throw new ValidationError(`${pathOf(index, 'cells')} 必须是非空字符串数组`);
      }
      return { op: 'table', cells: value.cells as string[] };
    }
    case 'tableCustom': {
      if (!Array.isArray(value.columns) || value.columns.length === 0) {
        throw new ValidationError(`${pathOf(index, 'columns')} 必须是非空数组`);
      }
      const columns = value.columns.map((col, i) => parseTableColumn(col, `${pathOf(index, 'columns')}[${i}]`));
      let size: [number, number] | undefined;
      if (value.size !== undefined) {
        const parsed = parseSizeValue(value.size, pathOf(index, 'size'));
        size = Array.isArray(parsed) ? parsed : [parsed, parsed];
      }
      return { op: 'tableCustom', columns, size };
    }
    case 'image': {
      const src = expectString(value, 'src', pathOf(index, 'src'));
      if (!src.trim()) throw new ValidationError(`${pathOf(index, 'src')} 不能为空`);
      const rasterMode = optionalString(value, 'rasterMode', pathOf(index, 'rasterMode'));
      if (rasterMode && !RASTER_MODES.has(rasterMode)) {
        throw new ValidationError(`${pathOf(index, 'rasterMode')} 不合法`);
      }
      const align = optionalString(value, 'align', pathOf(index, 'align'));
      if (align && !ALIGNS.has(align as Align)) throw new ValidationError(`${pathOf(index, 'align')} 必须是 lt / ct / rt`);
      return {
        op: 'image',
        src,
        dither: optionalBool(value, 'dither', pathOf(index, 'dither')),
        threshold: optionalInt(value, 'threshold', pathOf(index, 'threshold'), 0, 255),
        maxWidth: optionalInt(value, 'maxWidth', pathOf(index, 'maxWidth'), 1),
        maxHeight: optionalInt(value, 'maxHeight', pathOf(index, 'maxHeight'), 1),
        aspectFix: optionalNumber(value, 'aspectFix', pathOf(index, 'aspectFix')),
        align: align as Align | undefined,
        rasterMode: rasterMode as ImageCommandRaster | undefined,
      };
    }
    case 'qr': {
      const data = expectString(value, 'data', pathOf(index, 'data'));
      const mode = optionalString(value, 'mode', pathOf(index, 'mode')) ?? 'raster';
      if (!QR_MODES.has(mode)) throw new ValidationError(`${pathOf(index, 'mode')} 必须是 raster / native`);
      const level = optionalString(value, 'level', pathOf(index, 'level'));
      if (level && !QR_LEVELS.has(level)) throw new ValidationError(`${pathOf(index, 'level')} 必须是 l / m / q / h`);
      const align = optionalString(value, 'align', pathOf(index, 'align'));
      if (align && !ALIGNS.has(align as Align)) throw new ValidationError(`${pathOf(index, 'align')} 必须是 lt / ct / rt`);
      const qrMode = optionalString(value, 'qrMode', pathOf(index, 'qrMode'));
      if (qrMode && !RASTER_MODES.has(qrMode)) throw new ValidationError(`${pathOf(index, 'qrMode')} 不合法`);
      return {
        op: 'qr',
        data,
        mode: mode as 'raster' | 'native',
        align: align as Align | undefined,
        version: optionalInt(value, 'version', pathOf(index, 'version'), 1, 40),
        level: level as 'l' | 'm' | 'q' | 'h' | undefined,
        size: optionalInt(value, 'size', pathOf(index, 'size'), 1, 16),
        type: optionalString(value, 'type', pathOf(index, 'type')),
        qrMode: qrMode as ImageCommandRaster | undefined,
      };
    }
    case 'barcode': {
      const data = expectString(value, 'data', pathOf(index, 'data'));
      const type = expectString(value, 'type', pathOf(index, 'type'));
      const position = optionalString(value, 'position', pathOf(index, 'position'));
      if (position && !BARCODE_POS.has(position)) {
        throw new ValidationError(`${pathOf(index, 'position')} 必须是 off / abv / blw / bth`);
      }
      const font = optionalString(value, 'font', pathOf(index, 'font'));
      if (font && !FONTS.has(font as FontFamily)) throw new ValidationError(`${pathOf(index, 'font')} 必须是 a / b / c`);
      const align = optionalString(value, 'align', pathOf(index, 'align'));
      if (align && !ALIGNS.has(align as Align)) throw new ValidationError(`${pathOf(index, 'align')} 必须是 lt / ct / rt`);
      return {
        op: 'barcode',
        data,
        type,
        width: optionalInt(value, 'width', pathOf(index, 'width'), 1, 5),
        height: optionalInt(value, 'height', pathOf(index, 'height'), 1, 255),
        position: position as 'off' | 'abv' | 'blw' | 'bth' | undefined,
        font: font as FontFamily | undefined,
        includeParity: optionalBool(value, 'includeParity', pathOf(index, 'includeParity')),
        align: align as Align | undefined,
      };
    }
    case 'pdf417': {
      const align = optionalString(value, 'align', pathOf(index, 'align'));
      if (align && !ALIGNS.has(align as Align)) throw new ValidationError(`${pathOf(index, 'align')} 必须是 lt / ct / rt`);
      return {
        op: 'pdf417',
        data: expectString(value, 'data', pathOf(index, 'data')),
        columns: optionalInt(value, 'columns', pathOf(index, 'columns'), 0, 30),
        rows: optionalInt(value, 'rows', pathOf(index, 'rows'), 0, 90),
        width: optionalInt(value, 'width', pathOf(index, 'width'), 1, 8),
        height: optionalInt(value, 'height', pathOf(index, 'height'), 1, 8),
        ecLevel: optionalInt(value, 'ecLevel', pathOf(index, 'ecLevel'), 0, 8),
        truncated: optionalBool(value, 'truncated', pathOf(index, 'truncated')),
        align: align as Align | undefined,
      };
    }
    case 'cut':
      return {
        op: 'cut',
        partial: optionalBool(value, 'partial', pathOf(index, 'partial')),
        feed: optionalInt(value, 'feed', pathOf(index, 'feed'), 0, 20),
      };
    case 'beep': {
      const n = optionalInt(value, 'n', pathOf(index, 'n'), 1, 9);
      const t = optionalInt(value, 't', pathOf(index, 't'), 1, 9);
      if (n === undefined || t === undefined) throw new ValidationError(`${pathOf(index)} 需要 n 和 t`);
      return { op: 'beep', n, t };
    }
    case 'cashdraw':
      return { op: 'cashdraw', pin: optionalInt(value, 'pin', pathOf(index, 'pin'), 2, 5) };
    case 'raw': {
      const hex = optionalString(value, 'hex', pathOf(index, 'hex'));
      const base64 = optionalString(value, 'base64', pathOf(index, 'base64'));
      if (!hex && !base64) throw new ValidationError(`${pathOf(index)} 需要 hex 或 base64`);
      return { op: 'raw', hex, base64 };
    }
    case 'wrap':
      return {
        op: 'wrap',
        text: expectString(value, 'text', pathOf(index, 'text')),
        indent: optionalString(value, 'indent', pathOf(index, 'indent')),
        ...parseTextStyleFields(value, index),
      };
    case 'field':
      return {
        op: 'field',
        label: expectString(value, 'label', pathOf(index, 'label')),
        value: expectString(value, 'value', pathOf(index, 'value')),
        labelCols: optionalInt(value, 'labelCols', pathOf(index, 'labelCols'), 1, 48),
        ...parseTextStyleFields(value, index),
      };
    default:
      throw new ValidationError(`${pathOf(index, 'op')} 未知指令`);
  }
}

type ImageCommandRaster = 'normal' | 'dw' | 'dh' | 'dwdh';

export function parsePrintJob(input: unknown): PrintJob {
  if (!isRecord(input)) {
    throw new ValidationError('打印 JSON 必须是对象');
  }
  if (!Array.isArray(input.commands) || input.commands.length === 0) {
    throw new ValidationError('commands 必须是非空数组');
  }

  const job: PrintJob = {
    commands: input.commands.map((cmd, i) => parseCommand(cmd, i)),
  };

  if (input.id !== undefined) {
    if (typeof input.id !== 'string' || !input.id.trim()) {
      throw new ValidationError('id 必须是非空字符串');
    }
    job.id = input.id;
  }

  if (input.copies !== undefined) {
    if (typeof input.copies !== 'number' || !Number.isInteger(input.copies) || input.copies < 1 || input.copies > 20) {
      throw new ValidationError('copies 必须是 1-20 的整数');
    }
    job.copies = input.copies;
  }

  if (input.options !== undefined) {
    if (!isRecord(input.options)) throw new ValidationError('options 必须是对象');
    const encoding = optionalString(input.options, 'encoding', 'options.encoding');
    const width = optionalInt(input.options, 'width', 'options.width', 8, 64);
    const lineSpace = optionalInt(input.options, 'lineSpace', 'options.lineSpace', 0, 255);
    job.options = { encoding, width, lineSpace };
  }

  return job;
}
