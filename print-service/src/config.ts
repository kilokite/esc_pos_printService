import fs from 'node:fs';
import path from 'node:path';

export interface HttpConfig {
  enabled: boolean;
  host: string;
  port: number;
  path: string;
  token: string;
}

export interface WsEndpointConfig {
  url: string;
  reconnectMs: number;
  token: string;
}

export interface PrinterConfig {
  encoding: string;
  width: number;
  paperDots: number;
  vid: number | null;
  pid: number | null;
  /** 每单是否发送 ESC @。部分机会因此多走纸，造成空白额头 */
  hardwareInit: boolean;
  /** 切刀补偿（点）。203DPI 下 8 点约 1mm。切到内容就加大，尾部空白过多就减小 */
  cutFeedDots: number;
}

export interface ImageConfig {
  tempDir: string;
  timeoutMs: number;
  maxBytes: number;
}

export interface AppConfig {
  http: HttpConfig;
  ws: WsEndpointConfig[];
  printer: PrinterConfig;
  image: ImageConfig;
}

export const SERVICE_ROOT = path.resolve(__dirname, '..');

const DEFAULTS: AppConfig = {
  http: {
    enabled: true,
    host: '0.0.0.0',
    port: 9101,
    path: '/print',
    token: '',
  },
  ws: [],
  printer: {
    encoding: 'GB18030',
    width: 48,
    paperDots: 576,
    vid: null,
    pid: null,
    hardwareInit: false,
    cutFeedDots: 200,
  },
  image: {
    tempDir: './tmp',
    timeoutMs: 15000,
    maxBytes: 5 * 1024 * 1024,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeHttp(raw: unknown): HttpConfig {
  const src = isRecord(raw) ? raw : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULTS.http.enabled,
    host: typeof src.host === 'string' ? src.host : DEFAULTS.http.host,
    port: typeof src.port === 'number' ? src.port : DEFAULTS.http.port,
    path: typeof src.path === 'string' ? src.path : DEFAULTS.http.path,
    token: typeof src.token === 'string' ? src.token : DEFAULTS.http.token,
  };
}

function mergeWs(raw: unknown): WsEndpointConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .filter((item) => typeof item.url === 'string' && item.url.trim())
    .map((item) => ({
      url: String(item.url),
      reconnectMs: typeof item.reconnectMs === 'number' ? item.reconnectMs : 3000,
      token: typeof item.token === 'string' ? item.token : '',
    }));
}

function mergePrinter(raw: unknown): PrinterConfig {
  const src = isRecord(raw) ? raw : {};
  return {
    encoding: typeof src.encoding === 'string' ? src.encoding : DEFAULTS.printer.encoding,
    width: typeof src.width === 'number' ? src.width : DEFAULTS.printer.width,
    paperDots: typeof src.paperDots === 'number' ? src.paperDots : DEFAULTS.printer.paperDots,
    vid: typeof src.vid === 'number' ? src.vid : null,
    pid: typeof src.pid === 'number' ? src.pid : null,
    hardwareInit: typeof src.hardwareInit === 'boolean' ? src.hardwareInit : DEFAULTS.printer.hardwareInit,
    cutFeedDots: typeof src.cutFeedDots === 'number' ? src.cutFeedDots : DEFAULTS.printer.cutFeedDots,
  };
}

function mergeImage(raw: unknown, root: string): ImageConfig {
  const src = isRecord(raw) ? raw : {};
  const tempDir = typeof src.tempDir === 'string' ? src.tempDir : DEFAULTS.image.tempDir;
  return {
    tempDir: path.isAbsolute(tempDir) ? tempDir : path.resolve(root, tempDir),
    timeoutMs: typeof src.timeoutMs === 'number' ? src.timeoutMs : DEFAULTS.image.timeoutMs,
    maxBytes: typeof src.maxBytes === 'number' ? src.maxBytes : DEFAULTS.image.maxBytes,
  };
}

export function loadConfig(root = SERVICE_ROOT): AppConfig {
  const file = process.env.PRINT_SERVICE_CONFIG
    ? path.resolve(process.env.PRINT_SERVICE_CONFIG)
    : path.join(root, 'config.json');

  let raw: Record<string, unknown> = {};
  if (fs.existsSync(file)) {
    raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    console.log(`[print-service] 已加载配置 ${file}`);
  } else {
    console.log(`[print-service] 未找到 ${file}，使用默认配置。可复制 config.example.json 为 config.json`);
  }

  return {
    http: mergeHttp(raw.http),
    ws: mergeWs(raw.ws),
    printer: mergePrinter(raw.printer),
    image: mergeImage(raw.image, root),
  };
}
