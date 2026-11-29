const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../dist');
// 本地服务器只提供离线包资源；容器存储桩用于验证保存顺序，不代表真机验收。
const server=http.createServer((req,res)=>{const p=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url));if(!p.startsWith(root+path.sep)||!fs.existsSync(p)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'})[path.extname(p)]||'application/octet-stream');res.end(fs.readFileSync(p));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{for(const flat of [false,true]){const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
let persisted=null;await page.exposeFunction('v4TestRead',()=>persisted);await page.exposeFunction('v4TestWrite',data=>{persisted=data;});
await page.addInitScript(flat=>{window.savedV4=null;window.keysV4=[];window.xhs={launchOptions:{miniToolEnv:{buildVersion:9550000}},miniTool:{getWindowInfo:async()=>({}),getStorage:async({key})=>{window.keysV4.push(key);return {data:await window.v4TestRead()};},setStorage:async({key,data})=>{window.keysV4.push(key);window.savedV4=JSON.parse(data);await window.v4TestWrite(data);return {errMsg:'setStorage:ok'};}}};if(flat){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,options){return type==='webgl'?null:original.call(this,type,options);};}},flat);
await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.StickerRoom&&StickerRoom.HD2DDebug.ready());
assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.fallback()),flat);
await page.locator('[data-floor="2"]').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().house.activeRoom),'bedroom');
await page.locator('#ceiling-light').click();await page.locator('[data-floor="1"]').click();
assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().house.floors['1'].rooms.living.ceilingLit),true);
await page.locator('#expand-next').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().coins),90);
assert.equal(await page.locator('[data-floor="3"]').isDisabled(),true);
await page.waitForFunction(()=>window.savedV4&&window.savedV4.house.activeRoom==='living');
assert.deepEqual(await page.evaluate(()=>Array.from(new Set(window.keysV4))),['sticker_home_v4']);
// 从真实小游戏按钮赚取扩建费，验证经济闭环无需注入金币。
await page.locator('[data-open="jobs"]').click();await page.getByRole('button',{name:/给猪猪洗澡/}).click();
for(let order=0;order<2;order++){if(order)await page.locator('#btn-pig-again').click();await page.evaluate(()=>{for(let n=0;n<200;n++){if(!document.getElementById('pig-stamp').hidden)break;document.querySelectorAll('[data-pig-zone]').forEach(b=>b.click());}});assert.equal(await page.locator('#pig-stamp').isVisible(),true);}
await page.locator('#v4-close').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().coins),120);await page.locator('#expand-next').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().house.floors['1'].rooms.room3.unlocked),true);
await page.locator('[data-open="jobs"]').click();await page.getByRole('button',{name:/雨天擦窗/}).click();await page.locator('#btn-window-wash-start').click();
const box=await page.locator('#window-wash-canvas').boundingBox();await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();for(let row=0;row<6;row++){const y=box.y+box.height*(row+.2)/6;await page.mouse.move(box.x+4,y);await page.mouse.move(box.x+box.width-4,y,{steps:12});}await page.mouse.up();
assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().coins),20);await page.locator('#v4-close').click();
await page.locator('[data-open="shop"]').click();const soap=page.locator('.v4-card').filter({has:page.getByText('N · 小猪皂碟',{exact:true})});await soap.getByRole('button',{name:'购买',exact:true}).click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().inventory.pig_soap_dish),2);await page.locator('#v4-close').click();
await page.locator('[data-open="inventory"]').click();const gift=page.locator('.v4-card').filter({has:page.getByText('N · 小猪皂碟',{exact:true})});await gift.getByRole('button',{name:'摆到当前房间'}).click();await page.locator('#v4-close').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DModel.valid(StickerRoom.HD2DDebug.state())),true);
// 通过气泡交互中途退出，验证金币只结算一次，并实际购买盲袋和导入照片。
await page.locator('[data-open="jobs"]').click();await page.getByRole('button',{name:/^20 /}).click();await page.locator('#btn-mg-start').click();await page.evaluate(()=>document.querySelectorAll('.bubble-cell').forEach(b=>b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,isPrimary:true}))));await page.locator('#v4-close').click();const earned=await page.evaluate(()=>StickerRoom.HD2DDebug.state().coins);assert.ok(earned>=48);
await page.locator('[data-open="inventory"]').click();await page.locator('.v4-bag button').first().click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().coins),earned-30);await page.locator('#v4-close').click();
// 使用离线包内的家具素材验证照片导入，检出代码后无需额外准备生图原稿。
await page.locator('[data-open="photos"]').click();await page.locator('input[type="file"]').setInputFiles(path.resolve(__dirname,'../dist/assets/hd2d/cream-sofa.webp'));await page.waitForFunction(()=>Object.keys(StickerRoom.HD2DDebug.state().customPhotos).length===1);await page.locator('#v4-close').click();assert.equal(await page.evaluate(()=>StickerRoom.HD2DModel.valid(StickerRoom.HD2DDebug.state())),true);
await page.locator('[data-open="share"]').click();await page.locator('#v4-body .v4-actions button').first().click();await page.waitForSelector('.v4-poster');assert.ok((await page.locator('.v4-poster').first().getAttribute('src')).startsWith('data:image/jpeg'));await page.getByRole('button',{name:'生成串门快照',exact:true}).click();const snapshot=await page.locator('#v4-snapshot').inputValue();assert.ok(Buffer.byteLength(snapshot)<1800);await page.getByRole('button',{name:'只读串门',exact:true}).click();assert.equal(await page.locator('#v4-visit-return').isVisible(),true,await page.locator('#toast').textContent());await page.locator('#v4-visit-return').click();
await page.waitForTimeout(800);const stats=await page.evaluate(()=>StickerRoom.HD2DDebug.stats());if(!flat){assert.ok(stats.textureBytes<=27*1024*1024,JSON.stringify(stats));assert.ok(stats.drawCalls<=45,JSON.stringify(stats));assert.ok(stats.triangles<=4000,JSON.stringify(stats));}
await page.reload();await page.waitForFunction(()=>window.StickerRoom&&StickerRoom.HD2DDebug.ready());assert.equal(await page.evaluate(()=>StickerRoom.HD2DDebug.state().house.floors['1'].rooms.room3.unlocked),true);
assert.deepEqual(errors,[]);fs.mkdirSync(path.resolve(__dirname,'../artifacts/v4'),{recursive:true});await page.screenshot({path:path.resolve(__dirname,'../artifacts/v4/'+(flat?'fallback':'webgl')+'.png')});await page.close();}
console.log('PASS: WebGL / Canvas 2D 房间、两单猪猪赚币扩建、擦窗、直购摆放、只读串门、保存重载及 GPU 预算');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
