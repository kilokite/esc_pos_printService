/**
 * 向本机 print-service webhook 发送打印任务。
 *
 * 用法（先另开终端 npm start）：
 *   node examples/send.js
 *   node examples/send.js capability
 *   node examples/send.js examples/receipt.json
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadHttpConfig() {
  const file = process.env.PRINT_SERVICE_CONFIG
    ? path.resolve(process.env.PRINT_SERVICE_CONFIG)
    : [path.join(ROOT, 'config.json'), path.join(ROOT, 'config.example.json')]
      .find((p) => fs.existsSync(p));

  let http = {};
  if (file) {
    try {
      http = JSON.parse(fs.readFileSync(file, 'utf8')).http || {};
    } catch (err) {
      console.warn('读取配置失败，使用默认地址:', err.message);
    }
  }

  const host = !http.host || http.host === '0.0.0.0' ? '127.0.0.1' : http.host;
  const port = http.port || 9101;
  const printPath = http.path || '/print';
  return {
    url: `http://${host}:${port}${printPath}`,
    token: http.token || '',
  };
}

function resolveJobFile(arg) {
  if (!arg || arg === 'receipt') return path.join(__dirname, 'receipt.json');
  if (arg === 'capability') return path.join(__dirname, 'capability.json');
  return path.isAbsolute(arg) ? arg : path.resolve(process.cwd(), arg);
}

async function main() {
  const jobFile = resolveJobFile(process.argv[2]);
  if (!fs.existsSync(jobFile)) {
    console.error('找不到打印 JSON:', jobFile);
    process.exit(1);
  }

  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  const { url, token } = loadHttpConfig();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  console.log('POST', url);
  console.log('文件', jobFile);

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(job),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }

  console.log('HTTP', res.status);
  console.log(typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error('请求失败:', err.message);
  console.error('请确认已在另一终端执行 npm start');
  process.exit(1);
});
