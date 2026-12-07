#!/usr/bin/env node
/**
 * 尺寸链图形工作台静态服务器（零依赖）。
 * 用法：node tools/serve.mjs [port]  →  http://localhost:8123/web/
 * 根目录固定为仓库根 /workspace，因此 web 页面可加载 ../src/chain-engine.js 与 inputs/。
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, normalize, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || process.argv[2] || 8123);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/web/index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const filePath = normalize(join(ROOT, rel));
    if (!filePath.startsWith(ROOT + '/') && filePath !== ROOT) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found: ' + (err.code || err.message));
  }
});

server.listen(PORT, () => {
  console.log(`尺寸链图形工作台已启动：`);
  console.log(`  图形入口   http://localhost:${PORT}/web/`);
  console.log(`  验收票     http://localhost:${PORT}/deliverables/fit-shim-acceptance-ticket.html`);
  console.log(`  机器票 JSON http://localhost:${PORT}/deliverables/fit-shim-acceptance-ticket.json`);
  console.log(`根目录：${ROOT}`);
});
