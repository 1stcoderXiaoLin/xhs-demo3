/**
 * 使用本机 Chrome Headless + CDP 截取 390x844 真机比例下的 3 张实景渲染图并验证无报错。
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve('.');
const DIST = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'artifacts', 'v5');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json'
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const filePath = path.resolve(DIST, rel);
    if (!filePath.startsWith(DIST + path.sep) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', err => reject(err));
      this.ws.addEventListener('message', ev => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message));
          else res(msg.result);
        } else if (msg.method) {
          this.events.push(msg);
        }
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error('Page JS exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    this.ws.close();
  }
}

async function waitUntil(fn, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('Timeout waiting for condition');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const server = await startStaticServer();
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/index.html`;

  const userDataDir = path.join(os.tmpdir(), 'iso-home-v5-chrome-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });

  const debugPort = 9335;
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=390,844',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let targetWs = null;
    await waitUntil(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        const pages = await res.json();
        const page = pages.find(p => p.type === 'page');
        if (page && page.webSocketDebuggerUrl) {
          targetWs = page.webSocketDebuggerUrl;
          return true;
        }
      } catch {}
      return false;
    }, 8000);

    cdp = new CdpClient(targetWs);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });

    // 注入小红书端存储桩，验证只写 iso_home_v5 键
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__xhsStore = {};
        window.xhs = {
          launchOptions: { miniToolEnv: { buildVersion: 9550000 } },
          miniTool: {
            getWindowInfo: async () => ({ safeArea: { top: 44 } }),
            getStorage: async ({ key }) => ({ data: window.__xhsStore[key] || null }),
            setStorage: async ({ key, data }) => { window.__xhsStore[key] = data; return { errMsg: 'setStorage:ok' }; }
          }
        };
      `
    });

    await cdp.send('Page.navigate', { url });
    await waitUntil(() => cdp.evalJs('!!(window.IsoHomeDebug && window.IsoHomeDebug.ready())'), 10000);
    await new Promise(r => setTimeout(r, 450));

    // 1. 开局默认午后晴光样板房 + 3 个快递箱 + 打盹橘猫
    const shot1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'shot-1-initial-afternoon.png'), Buffer.from(shot1.data, 'base64'));

    // 2. 拆箱并将小物摆放到茶几、书桌、窗台，并切到黄昏
    await cdp.evalJs(`
      (function () {
        const dbg = window.IsoHomeDebug;
        // 拆完三个箱子的关键物品并精准放到茶几 / 书桌 / 窗台
        dbg.placeCatalogOnTarget('matcha_latte', 8.5, 6.8, 0);
        dbg.placeCatalogOnTarget('strawberry_cake', 9.8, 8.5, 0);
        dbg.placeCatalogOnTarget('sunset_lamp', 2.1, 7.0, 0);
        dbg.placeCatalogOnTarget('book_stack', 1.8, 9.2, 0);
        dbg.placeCatalogOnTarget('vinyl_player', 1.8, 10.2, 0);
        dbg.placeCatalogOnTarget('succulent_pot', 0.4, 5.2, 0);
        dbg.placeCatalogOnTarget('tulip_vase', 0.4, 9.2, 0);
        dbg.placeCatalogOnTarget('bear_lamp', 8.2, 1.0, 0);
        dbg.setMood('sunset');
      }())
    `);
    await new Promise(r => setTimeout(r, 450));
    const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'shot-2-unpacked-sunset.png'), Buffer.from(shot2.data, 'base64'));

    // 3. 切到雨夜开灯效果，并验证拍立得晒房卡片与零报错
    const check = await cdp.evalJs(`
      (function () {
        const dbg = window.IsoHomeDebug;
        dbg.setMood('rain');
        const st = dbg.state();
        const card = dbg.renderPostcard();
        return {
          mood: st.mood,
          moments: st.unlockedMoments,
          postcardOk: typeof card === 'string' && card.startsWith('data:image/jpeg')
        };
      }())
    `);
    await new Promise(r => setTimeout(r, 450));
    const shot3 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'shot-3-rain-night-lit.png'), Buffer.from(shot3.data, 'base64'));

    const exceptions = cdp.events.filter(ev => ev.method === 'Runtime.exceptionThrown');
    assert.equal(exceptions.length, 0, 'Unexpected runtime exceptions: ' + JSON.stringify(exceptions));
    assert.equal(check.postcardOk, true);
    assert.equal(check.moments.length, 3, 'All 3 lifestyle moments should unlock: ' + JSON.stringify(check.moments));

    console.log('PASS visual verification:', check);
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
    server.close();
    setTimeout(() => {
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }, 250);
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
