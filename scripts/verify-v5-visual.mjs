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
const OUT_DIR = process.env.V5_SCREENSHOT_DIR || path.join(ROOT, 'artifacts', 'v5');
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

async function verifyUnpackTray(cdp) {
  const evalJs = expression => cdp.evalJs(expression);
  const pending = () => evalJs('IsoHome.Model.getPendingUnpack(IsoHomeDebug.state())?.catalogId');
  async function openBox(title) {
    await evalJs(`document.getElementById('nav-boxes').click();
      Array.from(document.querySelectorAll('#sheet-body .sheet-card'))
        .find(card => card.textContent.includes(${JSON.stringify(title)})).querySelector('button').click();`);
    if (await evalJs('!document.getElementById("unpack-closeup").hidden')) {
      await waitUntil(() => evalJs('IsoHomeDebug.stage() === "tape"'));
      await evalJs('document.querySelector("#unpack-closeup canvas").dispatchEvent(new KeyboardEvent("keydown", {key:"Enter"}))');
      await waitUntil(() => evalJs('document.getElementById("unpack-closeup").hidden'));
    }
  }
  async function dragTo(target, end = 'touchEnd') {
    const start = await evalJs(`(() => {
      const rect = document.getElementById('unpack-item').getBoundingClientRect();
      return { x: rect.left + 24, y: rect.top + 22 };
    })()`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] });
    await cdp.send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
  }

  await openBox('茶歇箱');
  assert.equal(await pending(), 'matcha_latte');
  assert.equal(await evalJs('document.getElementById("unpack-tray").hidden'), false);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, 'shot-unpack-tray.png'), Buffer.from(shot.data, 'base64'));

  // 模拟底部安全区，确认托盘在导航上方，再把物品拖回导航区测试无效落点。
  const outside = await evalJs(`(() => {
    document.documentElement.style.setProperty('--safe-area-inset-bottom', '34px');
    const tray = document.getElementById('unpack-tray').getBoundingClientRect();
    const dock = document.querySelector('.bottom-dock').getBoundingClientRect();
    return { x: dock.left + 12, y: dock.top + 12, gap: dock.top - tray.bottom };
  })()`);
  assert.ok(outside.gap >= 4);
  await dragTo({ x: outside.x, y: outside.y });
  assert.equal(await pending(), 'matcha_latte');

  // 双指进入房间时只缩放视图，托盘里的物品仍然待摆。
  const beforeZoom = await evalJs('IsoHomeDebug.isoToScreen(12, 8, 0).x');
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 150, y: 470, id: 1 }, { x: 240, y: 470, id: 2 }]
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 125, y: 470, id: 1 }, { x: 265, y: 470, id: 2 }]
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok(await evalJs('IsoHomeDebug.isoToScreen(12, 8, 0).x') > beforeZoom);
  assert.equal(await pending(), 'matcha_latte');

  // 桥接桩跨刷新保留容器写入的数据，断言页面重启后仍显示同一件物品。
  await waitUntil(() => evalJs('JSON.parse(sessionStorage.getItem("iso_home_v5"))?.pendingItem?.boxUid === "box_tea"'));
  await cdp.send('Page.reload');
  await waitUntil(() => evalJs('!!(window.IsoHomeDebug?.ready() && !document.getElementById("unpack-tray").hidden)'));
  assert.equal(await pending(), 'matcha_latte');

  async function placeAt(catalogId, x, y, supportUid) {
    const target = await evalJs(`(() => {
      const surface = IsoHome.Model.getAllSurfaces(IsoHomeDebug.state()).find(s => s.uid === '${supportUid}');
      const pt = IsoHomeDebug.isoToScreen(${x}, ${y}, surface.z);
      const placement = IsoHome.Model.findBestPlacement(IsoHomeDebug.state(), '${catalogId}', ${x}, ${y}, 0, null, surface.z, surface);
      return { x: pt.x, y: pt.y + 40, hit: document.elementFromPoint(pt.x, pt.y + 40)?.id, placement };
    })()`);
    if (catalogId === 'matcha_latte') {
      await dragTo({ x: target.x, y: target.y }, 'touchCancel');
      assert.equal(await pending(), catalogId);
    }
    await dragTo({ x: target.x, y: target.y });
    assert.equal(await pending(), undefined, 'Tray should empty after dropping ' + catalogId + ' ' + JSON.stringify(target));
    assert.equal(await evalJs(`IsoHomeDebug.state().items.find(item => item.catalogId === '${catalogId}')?.supportUid`), supportUid);
  }

  await placeAt('matcha_latte', 9, 7.5, 'f_table');
  await openBox('茶歇箱');
  await placeAt('strawberry_cake', 10.2, 8.5, 'f_table');
  for (let i = 0; i < 2; i += 1) {
    await openBox('茶歇箱');
    await evalJs('document.getElementById("unpack-auto").click()');
    assert.equal(await pending(), undefined);
  }
  assert.equal(await evalJs('IsoHomeDebug.state().items.some(item => item.uid === "box_tea")'), false);
  assert.equal(await evalJs('IsoHomeDebug.state().completedBoxes.includes("box_tea")'), true);
  for (let i = 0; i < 3; i += 1) {
    await openBox('书桌箱');
    await evalJs('document.getElementById("unpack-auto").click()');
    assert.equal(await pending(), undefined);
  }
  await openBox('书桌箱');
  const windowY = await evalJs(`(() => {
    const state = IsoHomeDebug.state();
    const surface = IsoHome.Model.getAllSurfaces(state).find(s => s.uid === 'room_windowsill');
    for (let y = surface.y + 0.5; y < surface.y + surface.d; y += 1) {
      if (IsoHome.Model.findBestPlacement(state, 'succulent_pot', 0.4, y, 0, null, surface.z, surface).ok) return y;
    }
    return null;
  })()`);
  assert.notEqual(windowY, null, 'Window sill needs an empty spot');
  await placeAt('succulent_pot', 0.4, windowY, 'room_windowsill');

  await evalJs('document.getElementById("nav-photo").click(); document.querySelector(".postcard-wrap .primary").click();');
  await waitUntil(() => evalJs('window.__savedPostcard?.startsWith("data:image/jpeg")'));
  await waitUntil(() => evalJs('JSON.parse(sessionStorage.getItem("iso_home_v5"))?.unpackedTotal === 8'));
  await evalJs('sessionStorage.setItem("iso_home_v5", JSON.stringify(IsoHome.Model.createDefaultState()))');
  await cdp.send('Page.reload');
  await waitUntil(() => evalJs('window.IsoHomeDebug?.ready() && IsoHomeDebug.state().unpackedTotal === 0'));
  console.log('PASS unpack tray: touch placement, invalid drop, cancellation, reload, auto placement and box completion');
}

async function verifyFurnitureDrag(cdp) {
  const evalJs = expression => cdp.evalJs(expression);
  await evalJs(`(() => {
    const state = IsoHomeDebug.state();
    const table = state.items.find(item => item.uid === 'f_table');
    const box = state.items.find(item => item.uid === 'box_tea');
    Object.assign(table, { x: 5, y: 5, z: 0, supportUid: 'room_floor' });
    Object.assign(box, { x: 10, y: 6 });
    state.items = [
      table, box,
      { uid: 'test_cup', catalogId: 'matcha_latte', x: 6, y: 6, z: 0.64, rot: 0, supportUid: table.uid }
    ];
  })()`);

  async function dragTo(x, y, cancel, screenshot) {
    const points = await evalJs(`(() => {
      const table = IsoHomeDebug.state().items[0];
      const center = IsoHomeDebug.isoToScreen(table.x + 1.5, table.y + 2, 0);
      const offsets = [{ x: 18, y: 13 }, { x: -18, y: 13 }, { x: 26, y: 5 }, { x: -26, y: 5 }];
      const grip = offsets.find(offset => IsoHomeDebug.hitTest(center.x + offset.x, center.y + offset.y)?.uid === 'f_table');
      if (!grip) throw new Error('Expected a visible off-center grip on the table');
      const start = { x: center.x + grip.x, y: center.y + grip.y };
      const end = IsoHomeDebug.isoToScreen(${x} + 1.5, ${y} + 2, 0);
      return {
        start, end: { x: end.x + grip.x, y: end.y + grip.y },
        hit: IsoHomeDebug.hitTest(start.x, start.y)?.uid
      };
    })()`);
    assert.equal(points.hit, 'f_table');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points.start] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [points.end] });
    if (screenshot) {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, screenshot), Buffer.from(shot.data, 'base64'));
    }
    await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  }

  const positions = () => evalJs('IsoHomeDebug.state().items.filter(item => item.uid !== "box_tea").map(item => [item.x, item.y])');
  await dragTo(8, 5, false, 'shot-furniture-blocked.png');
  assert.deepEqual(await positions(), [[5, 5], [6, 6]], 'Occupied target must leave both items in place');
  await dragTo(-1, 7, false);
  assert.deepEqual(await positions(), [[5, 5], [6, 6]], 'Outside the room must not snap back to the edge');
  await dragTo(5, 9, true);
  assert.deepEqual(await positions(), [[5, 5], [6, 6]], 'Cancelled gesture must leave both items in place');
  await dragTo(5, 9, false, 'shot-furniture-drag.png');
  assert.deepEqual(await positions(), [[5, 9], [6, 10]], 'Table must follow the grabbed point and carry its cup');

  await waitUntil(() => evalJs('JSON.parse(sessionStorage.getItem("iso_home_v5"))?.rooms?.bedroom.items[0].y === 9'));
  await evalJs('sessionStorage.setItem("iso_home_v5", JSON.stringify(IsoHome.Model.createDefaultState()))');
  await cdp.send('Page.reload');
  await waitUntil(() => evalJs('window.IsoHomeDebug?.ready() && IsoHomeDebug.state().items.length > 3'));
  console.log('PASS furniture drag: off-center grip, exact landing, collision, outside room and cancellation');
}

async function verifyHouseLoop(cdp) {
  const evaluate = expression => cdp.evalJs(expression);
  const capture = async name => {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, name + '.png'), Buffer.from(shot.data, 'base64'));
  };
  const ready = () => waitUntil(() => evaluate('window.IsoHomeDebug?.ready()'));
  const clickText = text => evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes(${JSON.stringify(text)}) && b.getBoundingClientRect().width).click()`);
  assert.equal(await evaluate('IsoHomeDebug.state().items.filter(item => item.catalogId === "cardboard_box").length'), 2);
  await clickText('更多');
  await clickText('居家日常');
  await clickText('擦亮法式窗');
  await capture('daily-window');
  const sceneRect = await evaluate('(()=>{const r=document.querySelector(".daily-stage canvas").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');
  const move = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  await move('touchStart', { x: sceneRect.x + 12, y: sceneRect.y + 12 });
  for (let y = 0; y < 9; y += 1) {
    const pointY = sceneRect.y + sceneRect.h * (y + 0.5) / 9;
    await move('touchMove', { x: sceneRect.x + 12, y: pointY });
    await move('touchMove', { x: sceneRect.x + sceneRect.w - 12, y: pointY });
  }
  await move('touchEnd');
  assert.equal(await evaluate('IsoHomeDebug.state().stars'), 18);
  await evaluate('IsoHomeDebug.state().stars = 70');
  await clickText('更多');
  await clickText('驿站');
  await clickText('午后法式甜品角');
  assert.equal(await evaluate('IsoHomeDebug.state().stars'), 45);
  await clickText('更多');
  await clickText('门口待签收');
  await new Promise(r => setTimeout(r, 320));
  assert.equal(await evaluate('document.querySelectorAll(".porch-boxes button").length'), 0);
  await waitUntil(() => evaluate('document.querySelector(".porch-door img")?.naturalWidth > 0'));
  await capture('stage1-closed-door');
  await clickText('开门');
  await waitUntil(() => evaluate('document.querySelector(".porch-art")?.naturalWidth > 0 && document.querySelector(".porch-distance img")?.naturalWidth > 0'));
  await waitUntil(() => evaluate('document.querySelector(".porch-parcel img")?.naturalWidth > 0'));
  await new Promise(r => setTimeout(r, 300));
  await capture('stage1-porch');
  await clickText('城市');
  await waitUntil(() => evaluate('document.querySelector(".porch-distance img")?.naturalWidth > 0 && document.querySelector(".porch-distance img").src.includes("vista_city")'));
  await new Promise(r => setTimeout(r, 300));
  await capture('stage1-porch-city');
  await clickText('溪流');
  await waitUntil(() => evaluate('document.querySelector(".porch-distance img")?.naturalWidth > 0 && document.querySelector(".porch-distance img").src.includes("vista_stream")'));
  await new Promise(r => setTimeout(r, 300));
  await capture('stage1-porch-stream');
  await evaluate('document.querySelector(".porch-parcel").click()');
  await waitUntil(() => evaluate('document.getElementById("sheet-backdrop").hidden'));
  const box = await evaluate('IsoHomeDebug.state().items.find(item=>item.uid.startsWith("order_")).uid');
  await evaluate(`IsoHomeDebug.unpackBox(${JSON.stringify(box)})`);
  await waitUntil(() => evaluate('IsoHomeDebug.stage() === "tape"'));
  const rect = await evaluate('(()=>{const r=document.querySelector("#unpack-closeup canvas").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');
  const tape = x => ({ x: rect.x + rect.w * x / 360, y: rect.y + rect.h * (138 - (x - 133) * 41 / 97) / 268 });
  await move('touchStart', tape(141));
  await move('touchMove', tape(186));
  await waitUntil(() => evaluate('Number(document.getElementById("unpack-closeup").dataset.progress) > 0.45'));
  await capture('stage1-tape-half');
  await move('touchCancel');
  await waitUntil(() => evaluate('IsoHomeDebug.stage() === "tape" && Number(document.getElementById("unpack-closeup").dataset.progress) === 0'));
  assert.equal(await evaluate('IsoHomeDebug.state().pendingItem'), null);
  await move('touchStart', tape(201));
  await move('touchMove', tape(237));
  await move('touchEnd');
  await waitUntil(() => evaluate('IsoHomeDebug.stage() === "lid"'));
  await capture('stage1-lids');
  await waitUntil(() => evaluate('IsoHomeDebug.state().pendingItem?.catalogId === "matcha_latte"'));
  assert.equal(await evaluate(`IsoHomeDebug.state().items.find(item => item.uid === ${JSON.stringify(box)}).opened`), true);
  await capture('stage1-tray');
  await waitUntil(() => evaluate('JSON.parse(sessionStorage.getItem("iso_home_v5"))?.pendingItem?.catalogId === "matcha_latte"'));
  await cdp.send('Page.reload');
  await ready();
  assert.equal(await evaluate('IsoHomeDebug.state().pendingItem.catalogId'), 'matcha_latte');
  assert.equal(await evaluate('IsoHomeDebug.state().porchView'), 'stream');
  await clickText('帮我摆好');
  await evaluate(`IsoHomeDebug.unpackBox(${JSON.stringify(box)})`);
  assert.equal(await evaluate('IsoHomeDebug.state().pendingItem.catalogId'), 'strawberry_cake');
  await clickText('帮我摆好');
  await evaluate('IsoHomeDebug.state().rooms.living.unlocked=true');
  await clickText('客厅');
  await capture('stage1-living');
  await clickText('主卧');
  await clickText('更多');
  await clickText('居家日常');
  await clickText('给小猫顺毛');
  await new Promise(r => setTimeout(r, 220));
  await capture('stage2-cat-spa');
  await clickText('×');
  await clickText('更多');
  await clickText('居家日常');
  await clickText('手冲抹茶拿铁');
  const latte = await evaluate('(()=>{const r=document.querySelector(".daily-stage canvas").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await move('touchStart', latte);
  await new Promise(r => setTimeout(r, 1350));
  await move('touchEnd');
  assert.match(await evaluate('document.querySelector(".daily-progress").textContent'), /倒奶泡 [4-6][0-9]%/);
  await move('touchStart', latte);
  await waitUntil(() => evaluate('document.querySelector(".daily-progress").textContent.includes("沿虚线")'));
  await move('touchEnd');
  await capture('daily-latte-track');
  await clickText('×');
  await capture('top-390');
  await cdp.send('Emulation.setDeviceMetricsOverride', {width:320,height:844,deviceScaleFactor:2,mobile:true});
  await new Promise(r => setTimeout(r, 120));
  assert.ok(await evaluate('new Set(Array.from(document.querySelectorAll("#home-actions button")).map(b=>b.offsetTop)).size === 1'));
  await capture('top-320');
  await cdp.send('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:2,mobile:true});
  await evaluate('sessionStorage.setItem("iso_home_v5", JSON.stringify(IsoHome.Model.createDefaultState()))');
  await cdp.send('Page.reload');
  await ready();
  console.log('PASS v5.1: fresh save, wipe and earn, order, receive, tape cancellation and release, reload, and room switching');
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
        window.xhs = {
          launchOptions: { miniToolEnv: { buildVersion: 9550000 } },
          miniTool: {
            getWindowInfo: async () => ({ safeArea: { top: 44 } }),
            getStorage: async ({ key }) => ({ data: sessionStorage.getItem(key) }),
            setStorage: async ({ key, data }) => { sessionStorage.setItem(key, data); return { errMsg: 'setStorage:ok' }; },
            saveImageToPhotosAlbum: async ({ filePath }) => {
              window.__savedPostcard = filePath;
              return { errMsg: 'saveImageToPhotosAlbum:ok' };
            }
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

    await verifyHouseLoop(cdp);
    await verifyUnpackTray(cdp);
    await verifyFurnitureDrag(cdp);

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
    await cdp.evalJs('document.getElementById("nav-moments").click()');
    assert.equal(await cdp.evalJs('document.querySelectorAll(".moment-thumb").length'), 3);
    const album = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, 'stage3-album.png'), Buffer.from(album.data, 'base64'));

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
