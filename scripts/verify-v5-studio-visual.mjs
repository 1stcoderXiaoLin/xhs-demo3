/**
 * 截取本地 AI 资源管理工作台 1440x900 实景图并验证零运行异常。
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStudioServer } from './asset-studio-server.mjs';

const ROOT = path.resolve('.');
const OUT_DIR = path.join(ROOT, 'artifacts', 'v5');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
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
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error('Studio JS error: ' + JSON.stringify(res.exceptionDetails));
    return res.result ? res.result.value : undefined;
  }
  close() { this.ws.close(); }
}

async function waitUntil(fn, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('Timeout waiting for studio');
}

async function main() {
  const server = createStudioServer({ rootDir: ROOT });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;

  const userDataDir = path.join(os.tmpdir(), 'iso-studio-chrome-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });

  const debugPort = 9337;
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=1440,900',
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
    });

    cdp = new CdpClient(targetWs);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });

    await cdp.send('Page.navigate', { url });
    await waitUntil(() => cdp.evalJs("document.querySelectorAll('.asset-card').length === 21"), 8000);
    await new Promise(r => setTimeout(r, 400));

    // 1. 选中 oak_desk 并开启“放测试杯”检查 2:1 等距精校画布
    await cdp.evalJs(`
      (function () {
        const cards = Array.from(document.querySelectorAll('.asset-card'));
        const desk = cards.find(c => c.textContent.includes('oak_desk'));
        if (desk) desk.click();
        document.getElementById('btn-ins-cup').click();
      }())
    `);
    await new Promise(r => setTimeout(r, 350));
    const s1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'studio-1-inspector.png'), Buffer.from(s1.data, 'base64'));

    // 2. 切到雨夜深底 + 筛选桌面摆件，检查深底查紫边模式
    await cdp.evalJs(`
      (function () {
        document.querySelector('[data-bg="night"]').click();
        document.getElementById('btn-ins-bg').click();
      }())
    `);
    await new Promise(r => setTimeout(r, 250));
    const s2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'studio-2-darkcheck.png'), Buffer.from(s2.data, 'base64'));

    // 3. 切到美术规范与 Prompt 生成器页签
    await cdp.evalJs(`
      (function () {
        document.querySelector('[data-view="bible"]').click();
      }())
    `);
    await new Promise(r => setTimeout(r, 250));
    const s3 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'studio-3-prompt.png'), Buffer.from(s3.data, 'base64'));

    const exceptions = cdp.events.filter(ev => ev.method === 'Runtime.exceptionThrown');
    assert.equal(exceptions.length, 0, 'Studio runtime errors: ' + JSON.stringify(exceptions));
    console.log('PASS studio visual verification: 3 screenshots captured');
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
