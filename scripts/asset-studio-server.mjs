/**
 * 《掌心微缩家》v5 本地 AI 资源管理工作台服务（零第三方依赖）
 * 启动：node scripts/asset-studio-server.mjs [--port=4173]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_ROOT = path.resolve('.');
const AUDIT_SCRIPT = 'C:\\Users\\zrx15\\.gemini\\config\\skills\\minitool-zip-builder\\scripts\\audit_artifact.py';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.md': 'text/markdown; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body exceeds limit'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, baseDir, relPath) {
  const safeBase = path.resolve(baseDir);
  const fullPath = path.resolve(safeBase, relPath.replace(/^\/+/, ''));
  if (fullPath !== safeBase && !fullPath.startsWith(safeBase + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(fullPath).pipe(res);
}

function runCommand(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' })
  });
  return {
    ok: res.status === 0,
    code: res.status,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim()
  };
}

export function createStudioServer(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const registryPath = path.join(rootDir, 'data', 'v5-assets-registry.json');
  const rawDir = path.join(rootDir, 'artifacts', 'v5', 'raw');
  const artifactsV5Dir = path.join(rootDir, 'artifacts', 'v5');
  const studioDir = path.join(rootDir, 'tools', 'asset-studio');
  const distDir = path.join(rootDir, 'dist');
  const itemsDir = path.join(distDir, 'assets', 'v5', 'items');
  const artBiblePath = path.join(rootDir, 'docs', 'v5-art-bible.md');

  function readRegistry() {
    return JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  }

  function writeRegistry(reg) {
    fs.writeFileSync(registryPath, JSON.stringify(reg, null, 2) + '\n', 'utf8');
  }

  function buildRegistryPayload() {
    const reg = readRegistry();
    const rawFiles = fs.existsSync(rawDir)
      ? fs.readdirSync(rawDir).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).map(f => ({
        name: f,
        bytes: fs.statSync(path.join(rawDir, f)).size,
        url: '/raw/' + encodeURIComponent(f)
      }))
      : [];

    const byStatus = {};
    const byCategory = {};
    let approvedBytes = 0;
    let warningCount = 0;
    for (const a of reg.assets || []) {
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
      byCategory[a.category] = (byCategory[a.category] || 0) + 1;
      if (a.status === 'approved' && a.enabledInBuild) {
        approvedBytes += Number((a.output && a.output.bytes) || 0);
      }
      if (a.output && Array.isArray(a.output.warnings) && a.output.warnings.length > 0) {
        warningCount += 1;
      }
    }

    return {
      registry: reg,
      rawFiles,
      summary: {
        total: (reg.assets || []).length,
        byStatus,
        byCategory,
        approvedBytes,
        maxTotalWebpBytes: (reg.budget && reg.budget.maxTotalWebpBytes) || 1258291,
        warningCount
      }
    };
  }

  function applyAssetPatch(asset, patch) {
    const topFields = ['name', 'category', 'stylePack', 'roomTag', 'tier', 'tags', 'status', 'enabledInBuild', 'qaNotes', 'promptUsed'];
    for (const key of topFields) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        asset[key] = patch[key];
      }
    }
    if (patch.processing && typeof patch.processing === 'object') {
      asset.processing = Object.assign({}, asset.processing || {}, patch.processing);
    }
    if (patch.gameplay && typeof patch.gameplay === 'object') {
      asset.gameplay = Object.assign({}, asset.gameplay || {}, patch.gameplay);
    }
  }

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(parsedUrl.pathname);

    try {
      if (req.method === 'GET' && pathname === '/api/registry') {
        return sendJson(res, 200, buildRegistryPayload());
      }

      if (req.method === 'GET' && pathname === '/api/art-bible') {
        const markdown = fs.existsSync(artBiblePath) ? fs.readFileSync(artBiblePath, 'utf8') : '';
        return sendJson(res, 200, { markdown });
      }

      if (req.method === 'POST' && pathname === '/api/assets/update') {
        const body = await readJsonBody(req);
        const reg = readRegistry();
        const idList = Array.isArray(body.ids) ? body.ids : (body.id ? [body.id] : []);
        if (!idList.length || !body.patch || typeof body.patch !== 'object') {
          return sendJson(res, 400, { error: 'Missing asset id(s) or patch' });
        }
        let updated = 0;
        for (const asset of reg.assets) {
          if (idList.includes(asset.id)) {
            applyAssetPatch(asset, body.patch);
            updated += 1;
          }
        }
        if (updated === 0) {
          return sendJson(res, 404, { error: 'No matching assets found' });
        }
        writeRegistry(reg);
        const syncRes = runCommand('python', ['scripts/process-v5-assets.py', '--sync-only'], rootDir);
        if (!syncRes.ok) {
          return sendJson(res, 500, { error: syncRes.stderr || syncRes.stdout || 'Sync failed' });
        }
        return sendJson(res, 200, Object.assign({ ok: true, updated, log: syncRes.stdout }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/assets/reprocess') {
        const body = await readJsonBody(req);
        const ids = Array.isArray(body.ids) ? body.ids : (body.id ? [body.id] : []);
        if (!ids.length) {
          return sendJson(res, 400, { error: 'Missing asset id(s)' });
        }
        const reg = readRegistry();
        for (const asset of reg.assets) {
          if (ids.includes(asset.id) && body.processing && typeof body.processing === 'object') {
            asset.processing = Object.assign({}, asset.processing || {}, body.processing);
          }
        }
        writeRegistry(reg);
        const procRes = runCommand('python', ['scripts/process-v5-assets.py', '--only', ids.join(',')], rootDir);
        if (!procRes.ok) {
          return sendJson(res, 500, { error: procRes.stderr || procRes.stdout || 'Reprocess failed' });
        }
        return sendJson(res, 200, Object.assign({ ok: true, log: procRes.stdout }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/assets/import') {
        const body = await readJsonBody(req);
        const safeName = path.basename(String(body.filename || 'import.png')).replace(/[^a-zA-Z0-9._-]/g, '_');
        if (!/\.(png|jpe?g|webp)$/i.test(safeName)) {
          return sendJson(res, 400, { error: 'Unsupported image extension' });
        }
        const dataUrl = String(body.imageDataUrl || '');
        const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/.exec(dataUrl);
        if (!match) {
          return sendJson(res, 400, { error: 'Invalid base64 imageDataUrl' });
        }

        const items = Array.isArray(body.items) ? body.items : [];
        if (!items.length) {
          return sendJson(res, 400, { error: 'No items specified to import' });
        }

        const reg = readRegistry();
        const existingIds = new Set((reg.assets || []).map(a => a.id));
        const catMap = new Map((reg.categories || []).map(c => [c.id, c]));

        for (const item of items) {
          if (!/^[a-z0-9_]{2,48}$/.test(String(item.id || ''))) {
            return sendJson(res, 400, { error: 'Invalid asset ID (use lowercase a-z, 0-9, _): ' + item.id });
          }
          if (existingIds.has(item.id)) {
            return sendJson(res, 409, { error: 'Asset ID already exists: ' + item.id });
          }
          existingIds.add(item.id);
        }

        fs.mkdirSync(rawDir, { recursive: true });
        fs.writeFileSync(path.join(rawDir, safeName), Buffer.from(match[1], 'base64'));

        const kind = ['sheet', 'single', 'blender_render'].includes(body.kind) ? body.kind : 'single';
        const cols = Math.max(1, Number(body.cols) || 1);
        const rows = Math.max(1, Number(body.rows) || 1);
        const importedIds = [];

        for (const item of items) {
          const catId = catMap.has(item.category) ? item.category : 'tabletop_prop';
          const catDef = catMap.get(catId);
          const sourceObj = kind === 'sheet'
            ? { kind: 'sheet', file: safeName, cols, rows, cellIndex: Number(item.cellIndex) || 0 }
            : { kind, file: safeName };

          reg.assets.push({
            id: item.id,
            name: String(item.name || item.id).trim() || item.id,
            category: catId,
            stylePack: item.stylePack || 'cream_french',
            roomTag: item.roomTag || 'any',
            tier: item.tier || 'shop',
            tags: Array.isArray(item.tags) ? item.tags : [],
            status: 'pending_qa',
            enabledInBuild: false,
            qaNotes: String(item.qaNotes || ''),
            promptUsed: String(item.promptUsed || ''),
            source: sourceObj,
            processing: {
              maxSide: Number(item.maxSide) || catDef.defaultMaxSide || 140,
              webpQuality: Number(item.webpQuality) || 84,
              despillPreset: item.despillPreset || 'default'
            },
            gameplay: {
              w: Number(item.w) || 1,
              d: Number(item.d) || 1,
              h: Number(item.h) || 0.6,
              layer: item.layer || catDef.defaultLayer || 'small',
              rotatable: item.rotatable !== false,
              sound: item.sound || 'wood',
              scale: Number(item.scale) || 1.0,
              yBias: Number(item.yBias) || 2,
              surfaces: Array.isArray(item.surfaces) ? item.surfaces : []
            },
            output: {
              src: './assets/v5/items/' + item.id + '.webp',
              w: 0,
              h: 0,
              bytes: 0,
              warnings: []
            }
          });
          importedIds.push(item.id);
        }

        writeRegistry(reg);
        const procRes = runCommand('python', ['scripts/process-v5-assets.py', '--only', importedIds.join(',')], rootDir);
        if (!procRes.ok) {
          return sendJson(res, 500, { error: procRes.stderr || procRes.stdout || 'Process imported assets failed' });
        }
        return sendJson(res, 200, Object.assign({ ok: true, importedIds, log: procRes.stdout }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/assets/delete') {
        const body = await readJsonBody(req);
        const id = String(body.id || '');
        if (!id) return sendJson(res, 400, { error: 'Missing asset id' });
        const reg = readRegistry();
        const before = reg.assets.length;
        reg.assets = reg.assets.filter(a => a.id !== id);
        if (reg.assets.length === before) {
          return sendJson(res, 404, { error: 'Asset not found: ' + id });
        }
        writeRegistry(reg);
        const webpPath = path.join(itemsDir, id + '.webp');
        if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
        const syncRes = runCommand('python', ['scripts/process-v5-assets.py', '--sync-only'], rootDir);
        if (!syncRes.ok) {
          return sendJson(res, 500, { error: syncRes.stderr || syncRes.stdout || 'Sync failed' });
        }
        return sendJson(res, 200, Object.assign({ ok: true, deletedId: id }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/categories/add') {
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim();
        const label = String(body.label || '').trim();
        if (!/^[a-z0-9_]{2,32}$/.test(id) || !label) {
          return sendJson(res, 400, { error: '分类 ID 需为 2-32 位小写字母/数字/下划线，且需填写中文名' });
        }
        const reg = readRegistry();
        if ((reg.categories || []).some(c => c.id === id)) {
          return sendJson(res, 409, { error: '分类 ID 已存在: ' + id });
        }
        reg.categories.push({
          id,
          label,
          defaultLayer: body.defaultLayer || 'small',
          defaultMaxSide: Math.max(48, Math.min(512, Number(body.defaultMaxSide) || 160)),
          budgetBytes: Math.max(1024, Number(body.budgetBytes) || 8192)
        });
        writeRegistry(reg);
        return sendJson(res, 200, Object.assign({ ok: true }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/pipeline/sync-all') {
        const procRes = runCommand('python', ['scripts/process-v5-assets.py'], rootDir);
        if (!procRes.ok) {
          return sendJson(res, 500, { error: procRes.stderr || procRes.stdout || 'Full sync failed' });
        }
        return sendJson(res, 200, Object.assign({ ok: true, log: procRes.stdout }, buildRegistryPayload()));
      }

      if (req.method === 'POST' && pathname === '/api/pipeline/build-zip') {
        const buildRes = runCommand('node', ['scripts/build-zip.mjs', '--profile=v5', 'iso-home-v5-demo.zip'], rootDir);
        if (!buildRes.ok) {
          return sendJson(res, 500, { error: buildRes.stderr || buildRes.stdout || 'Zip build failed' });
        }
        const auditRes = fs.existsSync(AUDIT_SCRIPT)
          ? runCommand('python', [AUDIT_SCRIPT, './iso-home-v5-demo.zip'], rootDir)
          : { ok: true, stdout: 'audit script not found locally' };
        const zipBytes = fs.existsSync(path.join(rootDir, 'iso-home-v5-demo.zip'))
          ? fs.statSync(path.join(rootDir, 'iso-home-v5-demo.zip')).size
          : 0;
        return sendJson(res, 200, {
          ok: buildRes.ok && auditRes.ok,
          zipBytes,
          buildOutput: buildRes.stdout,
          auditOutput: auditRes.stdout || auditRes.stderr
        });
      }

      // 静态资源托管
      if (req.method === 'GET') {
        if (pathname === '/' || pathname === '/index.html') {
          return serveStaticFile(res, studioDir, 'index.html');
        }
        if (pathname.startsWith('/raw/')) {
          return serveStaticFile(res, rawDir, pathname.slice(5));
        }
        if (pathname.startsWith('/artifacts/')) {
          return serveStaticFile(res, artifactsV5Dir, pathname.slice(11));
        }
        if (pathname === '/dist' || pathname === '/dist/') {
          return serveStaticFile(res, distDir, 'index.html');
        }
        if (pathname.startsWith('/dist/')) {
          return serveStaticFile(res, distDir, pathname.slice(6));
        }
        return serveStaticFile(res, studioDir, pathname.slice(1));
      }

      res.writeHead(405);
      res.end('Method not allowed');
    } catch (err) {
      sendJson(res, 500, { error: err.message || String(err) });
    }
  });

  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const portArg = process.argv.find(a => a.startsWith('--port='));
  const port = portArg ? Number(portArg.slice(7)) : 4173;
  const srv = createStudioServer();
  srv.listen(port, '127.0.0.1', () => {
    const addr = srv.address();
    console.log(`Palm House Asset Studio running at http://127.0.0.1:${addr.port}/`);
  });
}
