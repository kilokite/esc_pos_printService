import { loadConfig } from './config';
import { startHttpServer } from './http-server';
import { PrintQueue } from './print-queue';
import { listPrinters } from './printer';
import { startWsClients } from './ws-client';

const config = loadConfig();
const queue = new PrintQueue(config);

const printers = listPrinters();
if (printers.length) {
  console.log('[print-service] 检测到打印机:', printers);
} else {
  console.warn('[print-service] 当前未检测到 USB 热敏打印机，收到任务时会失败。');
}

const httpServer = config.http.enabled ? startHttpServer(config, queue) : null;
const wsRuntime = config.ws.length ? startWsClients(config, queue) : null;

if (!httpServer && !wsRuntime) {
  console.warn('[print-service] HTTP 与 WS 均未启用，服务空转。请检查 config.json。');
}

function shutdown(signal: string): void {
  console.log(`[print-service] 收到 ${signal}，正在退出`);
  wsRuntime?.stop();
  httpServer?.close(() => process.exit(0));
  if (!httpServer) process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
