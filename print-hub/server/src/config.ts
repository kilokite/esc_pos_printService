import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PublicPrintConfig {
  enabled: boolean;
  windowMs: number;
  max: number;
}

export interface HubConfig {
  host: string;
  port: number;
  token: string;
  agentToken: string;
  printTimeoutMs: number;
  publicPrint: PublicPrintConfig;
}

function findRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 6; i++) {
    const pkg = path.join(dir, 'package.json');
    if (
      fs.existsSync(pkg)
      && (fs.existsSync(path.join(dir, 'config.example.json')) || fs.existsSync(path.join(dir, 'config.json')))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(start, '..');
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = findRoot(HERE);

export function webRoot(): string {
  const candidates = [
    path.join(HERE, 'public'),
    path.join(ROOT, 'dist/public'),
    path.join(ROOT, 'web/dist'),
  ];
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ?? candidates[0];
}

const DEFAULTS: HubConfig = {
  host: '0.0.0.0',
  port: 8787,
  token: 'change-me',
  agentToken: 'change-me',
  printTimeoutMs: 60_000,
  publicPrint: {
    enabled: true,
    windowMs: 60_000,
    max: 10,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function loadConfig(): HubConfig {
  const file = process.env.PRINT_HUB_CONFIG
    ? path.resolve(process.env.PRINT_HUB_CONFIG)
    : path.join(ROOT, 'config.json');

  let raw: Record<string, unknown> = {};
  if (fs.existsSync(file)) {
    raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    console.log(`[print-hub] 已加载配置 ${file}`);
  } else {
    console.log(`[print-hub] 未找到 ${file}，使用默认配置。请复制 config.example.json 为 config.json`);
  }

  const pub = isRecord(raw.publicPrint) ? raw.publicPrint : {};
  return {
    host: typeof raw.host === 'string' ? raw.host : DEFAULTS.host,
    port: typeof raw.port === 'number' ? raw.port : DEFAULTS.port,
    token: typeof raw.token === 'string' ? raw.token : DEFAULTS.token,
    agentToken: typeof raw.agentToken === 'string' ? raw.agentToken : DEFAULTS.agentToken,
    printTimeoutMs: typeof raw.printTimeoutMs === 'number' ? raw.printTimeoutMs : DEFAULTS.printTimeoutMs,
    publicPrint: {
      enabled: typeof pub.enabled === 'boolean' ? pub.enabled : DEFAULTS.publicPrint.enabled,
      windowMs: typeof pub.windowMs === 'number' ? pub.windowMs : DEFAULTS.publicPrint.windowMs,
      max: typeof pub.max === 'number' ? pub.max : DEFAULTS.publicPrint.max,
    },
  };
}

export const HUB_ROOT = ROOT;
