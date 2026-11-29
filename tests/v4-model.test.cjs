const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const context = vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(__dirname+'/../dist/assets/hd2d-model.js','utf8'),context);
const M=context.window.StickerRoom.HD2DModel, copy=x=>JSON.stringify(x);
// 新档只包含一楼房间树，确认开局可直接装修而不依赖拆箱或历史迁移。
test('开局一室一厅与独立 v4 存档',()=>{
 const s=M.create();assert.equal(M.KEY,'sticker_home_v4');assert.equal(s.version,4);assert.equal(s.coins,90);
 assert.equal(M.valid(s),true);assert.equal(s.house.floorsData,undefined);assert.equal(s.house.activeRoom,'living');
 assert.equal(M.room(s,'bedroom').unlocked,true);assert.equal(M.room(s,'room3').unlocked,false);
 assert.equal(M.enterRoom(s,'room3'),false);assert.equal(M.enterRoom(s,'missing'),false);
 assert.equal(M.valid(JSON.parse(copy(s))),true);
});
// 收费边界使用恰好足额和少一币，失败请求不得改变余额、支出或房间内容。
test('扩建顺序、足额扣费与重复请求',()=>{
 const s=M.create(),before=copy(s);assert.equal(M.expand(s,'room3'),false);assert.equal(copy(s),before);
 s.coins=340;assert.equal(M.expand(s,'room4'),false);assert.equal(M.expand(s,'room3'),true);
 assert.equal(s.coins,220);assert.equal(M.expand(s,'room3'),false);assert.equal(M.expand(s,'room4'),true);
 assert.equal(s.coins,0);assert.equal(s.stats.coinsSpent,340);assert.equal(M.nextRoom(s),null);assert.equal(M.valid(s),true);
});
// 两间房分别保存灯光与硬装，移动主卧家具不能修改客厅的摆放。
test('房间装修、灯光和家具相互独立',()=>{
 const s=M.create(),living=copy(M.room(s,'living'));assert.equal(M.enterRoom(s,'bedroom'),true);
 assert.equal(M.move(s,'bed-1',0,0,90,1),true);M.room(s).ceilingLit=false;
 assert.equal(M.commit(s,{floor:1,key:'flooring',variant:2}).ok,true);
 assert.equal(copy(M.room(s,'living')),living);assert.equal(M.valid(s),true);
 const snapshot=copy(s);M.preview(s,{floor:1,key:'wallpaper',wall:'west',variant:1});assert.equal(copy(s),snapshot);
});
// 隔墙只属于实际连通的已开放房间，非法形态与尚未扩建的边界不能写入。
test('隔墙形态与存档损坏校验',()=>{
 const s=M.create();assert.equal(M.setPartition(s,'A','open'),true);assert.equal(M.setPartition(s,'B','open'),false);
 assert.equal(M.setPartition(s,'A','bad'),false);assert.equal(M.valid(s),true);
 s.house.floors['1'].partitions.A='bad';assert.equal(M.valid(s),false);
 const broken=M.create();M.room(broken,'bedroom').floorItems[0].uid='living-table';assert.equal(M.valid(broken),false);
 const older=M.create();older.version=1;assert.equal(M.valid(older),false);
});
