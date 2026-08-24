/** 显示宽度：中文/全角算 2，其余算 1 */
export function dispWidth(str: string): number {
  let w = 0;
  for (const ch of str) {
    w += ch.charCodeAt(0) > 0xff || /[\u1100-\uFFFF]/.test(ch) ? 2 : 1;
  }
  return w;
}

function repeat(ch: string, n: number): string {
  return n > 0 ? ch.repeat(n) : '';
}

export function center(str: string, width: number): string {
  const pad = Math.floor((width - dispWidth(str)) / 2);
  return repeat(' ', pad) + str;
}

export function rule(width: number, ch = '-'): string {
  const unit = ch || '-';
  const unitW = dispWidth(unit) || 1;
  return repeat(unit, Math.floor(width / unitW));
}

/** 按显示宽度自动换行（中文友好），可带缩进前缀 */
export function wrap(str: string, width: number, indent = ''): string[] {
  const limit = width - dispWidth(indent);
  const out: string[] = [];
  let line = '';
  let w = 0;
  for (const ch of String(str)) {
    if (ch === '\n') {
      out.push(indent + line);
      line = '';
      w = 0;
      continue;
    }
    const cw = dispWidth(ch);
    if (w + cw > limit && line) {
      out.push(indent + line);
      line = ch;
      w = cw;
    } else {
      line += ch;
      w += cw;
    }
  }
  if (line) out.push(indent + line);
  return out;
}

/** 标签 + 内容，标签右侧对齐到固定列 */
export function field(label: string, value: string, labelCols = 8): string {
  const pad = labelCols - dispWidth(label);
  return label + repeat(' ', pad > 0 ? pad : 1) + value;
}
