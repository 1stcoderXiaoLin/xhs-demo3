(function () {
  'use strict';
  var app = window.StickerRoom = window.StickerRoom || {};
  var WALLS = ['north', 'east', 'south', 'west'];
  var KEY = 'sticker_home_v4';
  // 房间顺序用于导航和顺序扩建，房间标识在存档中保持稳定。
  var ROOM_IDS = ['living', 'bedroom', 'room3', 'room4'];
  // 家具宽深使用房间世界单位（米），高度用于纸雕组装和射线拾取。
  var ITEMS = {
    cloud_bed: { name: '云朵软床', w: 1.45, d: 1.95, h: 1.25, type: 'bed' },
    oak_desk: { name: '中古书桌', w: 1.12, d: .6, h: .78, type: 'desk' },
    plaid_rug: { name: '格纹绒毯', w: 1.45, d: 1.05, h: .015, type: 'rug' },
    sunset_lamp: { name: '落日落地灯', w: .42, d: .42, h: 1.5, type: 'standee', tile: 6, light: true },
    monstera: { name: '龟背竹', w: .65, d: .55, h: 1.02, type: 'standee', tile: 7 },
    // 卷卧猫宽高约 1.6:1，与精绘轮廓一致；占地深度仍用于摆放约束。
    orange_cat: { name: '小橘猫', w: .44, d: .4, h: .28, type: 'standee', tile: 8 },
    matcha_latte: { name: '抹茶拿铁', w: .16, d: .16, h: .24, type: 'standee', tile: 12 },
    bakery_counter: { name: '面包展示柜', w: 1.45, d: .6, h: 1.05, type: 'counter', tile: 0 },
    cream_table: { name: '奶油圆桌', w: .85, d: .85, h: .76, type: 'table', tile: 3 },
    lace_chair: { name: '蕾丝椅', w: .5, d: .5, h: .95, type: 'standee', tile: 1 },
    tea_set: { name: '暖茶具', w: .4, d: .3, h: .25, type: 'standee', tile: 2 },
    croissant_basket: { name: '牛角包藤篮', w: .4, d: .3, h: .24, type: 'standee', tile: 5 },
    menu_chalkboard: { name: '甜品小黑板', w: .6, d: .03, h: .75, type: 'wall', tile: 9 },
    flower_cart: { name: '鲜花推车', w: 1.05, d: .55, h: .85, type: 'cart', tile: 0 },
    flower_vase: { name: '花瓶', w: .35, d: .3, h: .45, type: 'standee', tile: 2 },
    star_garland: { name: '星星灯串', w: 1.1, d: .03, h: .28, type: 'wall', tile: 9, light: true },
    window_box: { name: '街角花箱', w: .8, d: .42, h: .55, type: 'standee', tile: 4, outdoor: true },
    porch_mailbox: { name: '小屋信箱', w: .35, d: .35, h: .9, type: 'standee', tile: 5, outdoor: true },
    oil_painting: { name: '法式油画', w: .68, d: .03, h: .72, type: 'wall', tile: 9 }
  };
  var MATERIALS = {
    wallpaper: [['奶油细纹', '#ede0cc'], ['莓果碎花', '#e5bdba'], ['珠光雾蓝', '#b9cbd2'], ['复古暖砖', '#bd8976']],
    trim: [['暖橡木', '#bd956f'], ['奶油线框', '#e8daca'], ['薄荷墙裙', '#a5b8a6'], ['无护墙板', '#eee0cd']],
    flooring: [['暖橡木 · 哑光', '#b38a61'], ['奶油白砖 · 亮面', '#f3eade'], ['法式棋盘砖', '#d5baa1']],
    window: [['法式拱窗', '#d2b493'], ['大格落地窗', '#b7936b'], ['复古百叶窗', '#b69372']]
  };
  var EXTERIOR = { paint: [['奶油灰泥','#ead7b7'],['法式红砖','#bd7763'],['海风蓝白','#9abfc7']], roof: [['暖栗陶瓦','#8d5147'],['墨绿瓦','#4d7564'],['海盐灰瓦','#667c92']], awning: [['草莓条纹','#cb7e79'],['抹茶条纹','#83a088'],['伯爵条纹','#a392bc']], door: [['拱形木门','#a37151'],['透光格门','#a38c72'],['法式双开门','#86a199']] };
  Object.keys(EXTERIOR).forEach(function (key) { MATERIALS[key] = EXTERIOR[key]; });
  var FLOORS = ['阳光大客厅','奶油主卧','新房间 3','新房间 4'], COSTS = [0,0,120,220];
  // 返回独立副本，供预览、撤销和异步保存持有互不影响的装修快照。
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  // 卧室主题模板包含固定家具与支撑关系，供新家主卧初始布置。
  function furnished() {
    var date = new Date();
    var walls = {};
    WALLS.forEach(function (wall) { walls[wall] = { wallpaper: 0, trim: 0 }; });
    return {
      version: 4, coins: 90, mood: 'sunset', snapEnabled: true, muted: false, pigFirstReward: false,
      stats: { jobsDone: 0, coinsSpent: 0, startedAt: [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('.') },
      house: { exterior: { paint: 0, roof: 0, awning: 0, door: 0 },
        ownedStyles: { 'wallpaper-0': true, 'trim-0': true, 'flooring-0': true, 'flooring-1': true, 'window-0': true }, homeItems: [],
        bedroom: { renovated: true, ceilingLit: true, walls: walls,
          finishes: { flooring: 1, ceiling: 0, window: 0, curtain: 1 },
          wallItems: [{ uid: 'painting-1', id: 'oil_painting', wall: 'west', u: .5, v: .64 }],
          floorItems: [
            { uid: 'bed-1', id: 'cloud_bed', x: -.85, y: 0, z: -.8, rot: 0 },
            { uid: 'desk-1', id: 'oak_desk', x: 1.7, y: 0, z: -.12, rot: 270 },
            { uid: 'rug-1', id: 'plaid_rug', x: -.35, y: 0, z: .62, rot: 0 },
            { uid: 'lamp-1', id: 'sunset_lamp', x: .3, y: 0, z: -1.48, rot: 0, lit: true },
            { uid: 'plant-1', id: 'monstera', x: 1.6, y: 0, z: 1.25, rot: 0 },
            { uid: 'cat-1', id: 'orange_cat', x: -.42, y: 0, z: 1.22, rot: 0 },
            { uid: 'cup-1', id: 'matcha_latte', x: 1.64, y: .79, z: -.12, rot: 0, support: 'desk-1' }
          ] } },
      inventory: {}, collection: { cloud_bed: true, oak_desk: true, plaid_rug: true, sunset_lamp: true, monstera: true, orange_cat: true, matcha_latte: true, oil_painting: true }, customPhotos: {}
    };
  }
  // 查询指定房间的装修明细；省略房间标识时读取当前房间，未知标识返回 undefined。
  function room(state, roomId) { return state.house.floors['1'].rooms[typeof roomId === 'string' ? roomId : state.house.activeRoom]; }
  function allItems(state, floor) { var r = room(state, floor); return r ? r.floorItems.concat(r.wallItems) : []; }
  // 依据旋转后的家具占地限制中心位置；床转 90° 后宽深互换，边缘仍在墙内。
  function constrain(item, x, z, rot, snap, state, roomId) {
    var meta = ITEMS[item.id];
    var turn = ((rot % 360) + 360) % 360;
    var swapped = turn === 90 || turn === 270;
    var hw = (swapped ? meta.d : meta.w) * (item.scale || 1) / 2;
    var hd = (swapped ? meta.w : meta.d) * (item.scale || 1) / 2;
    var layout = state && app.V4Content ? app.V4Content.LAYOUT[roomId || state.house.activeRoom] : {w:4.2,d:3.8};
    if (snap) { x = Math.round(x * 20) / 20; z = Math.round(z * 20) / 20; }
    return { x: clamp(x, -layout.w/2 + hw + .03, layout.w/2 - hw - .03), z: clamp(z, -layout.d/2 + hd + .03, layout.d/2 - hd - .03), rot: turn };
  }
  // 墙饰的 u 从室内看去自左向右，v 自地板向上；留出半幅尺寸防止画框跨墙。
  function wallPosition(id, wall, u, v) {
    var meta = ITEMS[id], width = wall === 'north' || wall === 'south' ? 4.2 : 3.8;
    return { u: clamp(u, meta.w / width / 2 + .02, 1 - meta.w / width / 2 - .02), v: clamp(v, meta.h / 2.8 / 2 + .03, 1 - meta.h / 2.8 / 2 - .03) };
  }
  // 移动或旋转桌子时让杯子保持相同的桌面局部位置；桌面摆件自身拖动时仍限制在桌面上。
  function move(state, uid, x, z, rot, floor) {
    if (!room(state, floor) || !room(state, floor).unlocked || !room(state, floor).renovated || ![x,z].every(Number.isFinite) || ![0,90,180,270].includes(rot)) return false;
    var list = room(state, floor).floorItems, item = list.find(function (i) { return i.uid === uid; });
    if (!item) return false;
    var old = { x: item.x, z: item.z, rot: item.rot }, pos = constrain(item, x, z, rot, state.snapEnabled, state, typeof floor === 'string' ? floor : state.house.activeRoom);
    if (item.support) {
      var parent = list.find(function (i) { return i.uid === item.support; });
      if (parent) {
        var pm = ITEMS[parent.id], a = -parent.rot * Math.PI / 180, dx = x - parent.x, dz = z - parent.z;
        // 小件连同半幅占地留在桌面内，例如宽 0.4 米茶具在 0.85 米桌面上最多偏移 0.225 米。
        var cm=ITEMS[item.id],swapped=Math.abs(rot-parent.rot)%180===90,marginX=(swapped?cm.d:cm.w)/2,marginZ=(swapped?cm.w:cm.d)/2;
        var lx = clamp(dx * Math.cos(a) - dz * Math.sin(a), -pm.w / 2 + marginX, pm.w / 2 - marginX);
        var lz = clamp(dx * Math.sin(a) + dz * Math.cos(a), -pm.d / 2 + marginZ, pm.d / 2 - marginZ);
        pos.x = parent.x + lx * Math.cos(-a) - lz * Math.sin(-a);
        pos.z = parent.z + lx * Math.sin(-a) + lz * Math.cos(-a);
      }
    }
    Object.assign(item, pos);
    list.filter(function (i) { return i.support === uid; }).forEach(function (child) {
      var a = (item.rot - old.rot) * Math.PI / 180, dx = child.x - old.x, dz = child.z - old.z;
      child.x = item.x + dx * Math.cos(a) - dz * Math.sin(a);
      child.z = item.z + dx * Math.sin(a) + dz * Math.cos(a);
    });
    return true;
  }
  function owned(state, key, variant) { return variant === 0 || !!state.house.ownedStyles[key + '-' + variant]; }
  function cost(state, key, variant) { return owned(state, key, variant) ? 0 : variant * 15 + 10; }
  // 返回预览要修改的墙或整间房的硬装对象；非法材质和未指定的墙不产生任何写入。
  function target(state, choice) {
    if (!choice || !Object.prototype.hasOwnProperty.call(MATERIALS, choice.key) || !Number.isInteger(choice.variant) || !MATERIALS[choice.key][choice.variant]) return null;
    if (EXTERIOR[choice.key]) return state.house.exterior;
    if (!room(state, choice.floor) || !room(state, choice.floor).unlocked || !room(state, choice.floor).renovated) return null;
    if (choice.key === 'wallpaper' || choice.key === 'trim') return room(state, choice.floor).walls[choice.wall] || null;
    return room(state, choice.floor).finishes;
  }
  // 只修改渲染用副本，试穿不会改变金币、购买权益或持久存档。
  function preview(state, choice) {
    var result = clone(state), dest = target(result, choice);
    if (dest) { dest[choice.key] = choice.variant; if (Number.isInteger(choice.color)) dest[choice.key==='trim'?'trimColor':'color']=choice.color; if(choice.whole&&(choice.key==='wallpaper'||choice.key==='trim'))WALLS.forEach(function(w){room(result).walls[w][choice.key]=choice.variant;if(Number.isInteger(choice.color))room(result).walls[w][choice.key==='trim'?'trimColor':'color']=choice.color;}); }
    return result;
  }
  // 将一次确认的材质购买、支出累计和实际应用同步提交；重复确认已购款的费用为零。
  function commit(state, choice) {
    var dest = target(state, choice);
    if (!dest) return { ok: false, reason: 'invalid' };
    var price = cost(state, choice.key, choice.variant);
    if (state.coins < price) return { ok: false, reason: 'funds', missing: price - state.coins };
    state.coins -= price; state.stats.coinsSpent += price;
    state.house.ownedStyles[choice.key + '-' + choice.variant] = true;
    dest[choice.key] = choice.variant;
    if(Number.isInteger(choice.color))dest[choice.key==='trim'?'trimColor':'color']=choice.color;
    if(choice.whole&&(choice.key==='wallpaper'||choice.key==='trim'))WALLS.forEach(function(w){room(state).walls[w][choice.key]=choice.variant;if(Number.isInteger(choice.color))room(state).walls[w][choice.key==='trim'?'trimColor':'color']=choice.color;});
    return { ok: true, paid: price };
  }
  // 毛坯房保留可装修的字段，但主题底妆与赠品只在开箱时写入。
  function rawRoom() {
    var walls = {}; WALLS.forEach(function (w) { walls[w] = { wallpaper: 0, trim: 3 }; });
    return { renovated: false, ceilingLit: false, walls: walls, finishes: { flooring: 0, ceiling: 0, window: 0, curtain: 0 }, wallItems: [], floorItems: [] };
  }
  // 创建一室一厅与 90 金币的新家；两个扩建房保留空白装修明细，解锁前不能进入。
  function create() {
    var seed = furnished(), bedroom = seed.house.bedroom, rooms = {};
    ROOM_IDS.forEach(function (id, index) {
      var r = index === 1 ? bedroom : rawRoom();
      r.name = FLOORS[index]; r.unlocked = index < 2; r.renovated = true; r.ceilingLit = true;
      rooms[id] = r;
    });
    rooms.living.floorItems = [
      {uid:'living-table',id:'cream_table',x:0,y:0,z:0,rot:0},
      {uid:'living-plant',id:'monstera',x:1.5,y:0,z:-1.2,rot:0}
    ];
    seed.version = 4;
    seed.house = {name:'我的河堤小屋',sceneryTheme:'riverside_jp',activeFloor:1,activeRoom:'living',
      exterior:seed.house.exterior,ownedStyles:seed.house.ownedStyles,homeItems:[],
      floors:{'1':{partitions:{A:'arch',B:'arch',C:'noren'},rooms:rooms}}};
    rooms.living.floorItems.forEach(function(i){seed.collection[i.id]=true;});
    return seed;
  }
  // 返回下一间可购买的扩建房标识；三室一厅全部开放后返回 null。
  function nextRoom(state) { return ROOM_IDS.find(function(id){return !room(state,id).unlocked;}) || null; }
  // 顺序购买横向扩建房并累计支出；例如余额恰好 120 币时可解锁 room3，余额归零。
  function expand(state, id) {
    if (id !== nextRoom(state) || !id) return false;
    var price = COSTS[ROOM_IDS.indexOf(id)];
    if (state.coins < price) return false;
    state.coins -= price; state.stats.coinsSpent += price; room(state,id).unlocked = true; return true;
  }
  // 切换到已解锁房间并保存导航位置；锁定或未知房间返回 false，当前装修保持原样。
  function enterRoom(state,id) { var r=room(state,id); if(!r||!r.unlocked)return false;state.house.activeRoom=id;return true; }
  // 设置已开放房间之间的隔墙形态；A 连客厅与主卧，B 连 room3，C 连 room4。
  function setPartition(state,id,style) {
    if(['arch','wood_frame','noren','open'].indexOf(style)<0 || ['A','B','C'].indexOf(id)<0)return false;
    if(id==='B'&&!room(state,'room3').unlocked || id==='C'&&!room(state,'room4').unlocked)return false;
    state.house.floors['1'].partitions[id]=style;return true;
  }
  // 开局与扩建房均可直接装修，拆箱入口没有待发放的主题赠品。
  function unpack() { return false; }
  // 门前赠品每种最多一件；收回只移除摆放记录，不消耗免费再次摆放资格。
  function placeHome(state,id) {
    if (['window_box','porch_mailbox','orange_cat'].indexOf(id)<0 || state.house.homeItems.some(function(i){return i.id===id;})) return false;
    var x = id==='window_box'?-1.45:id==='porch_mailbox'?1.45:-1.1;
    state.house.homeItems.push({uid:'home-'+id,id:id,x:x,y:0,z:id==='orange_cat'?3.15:2.6,rot:0}); return true;
  }
  // 门廊中心通道宽 1.2 米，连同摆件半宽一起避让，左右侧各自夹在自家地界内。
  function moveHome(state,uid,x,z,rot) {
    var i=state.house.homeItems.find(function(v){return v.uid===uid;}); if(!i) return false;
    if (![x,z].every(Number.isFinite)||![0,90,180,270].includes(rot)) return false;
    var m=ITEMS[i.id], half=(rot%180?m.d:m.w)/2, depth=(rot%180?m.w:m.d)/2;
    if(state.snapEnabled){x=Math.round(x*20)/20;z=Math.round(z*20)/20;}
    i.x=clamp(x,-2.5+half,2.5-half); if(Math.abs(i.x)<.6+half)i.x=(i.x<0?-1:1)*(.6+half);
    i.z=clamp(z,2.15+depth,3.65-depth);i.rot=rot;return true;
  }
  // 收回指定门前摆件，只删除位置记录，免费赠品资格仍可再次使用。
  function removeHome(state,uid) { var n=state.house.homeItems.findIndex(function(i){return i.uid===uid;});if(n<0)return false;state.house.homeItems.splice(n,1);return true; }
  // 门牌去除首尾空白并按 Unicode 字符截到 16 字，空输入恢复默认名称。
  function rename(state,name) { state.house.name=Array.from(String(name).trim()).slice(0,16).join('')||'我的河堤小屋'; }
  // 任一可切换灯具或吊灯开启即点亮该房窗户，其他房间不参与计算。
  function lit(state,floor) { var r=room(state,floor);return !!(r&&(r.ceilingLit||allItems(state,floor).some(function(i){return ITEMS[i.id].light&&i.lit;}))); }
  // 校验四间房的装修、扩建顺序、隔墙和全屋唯一家具编号；异常 v4 存档返回 false。
  function valid(state) {
    try {
      if (!state || state.version!==4 || !Number.isSafeInteger(state.coins) || state.coins<0 || !state.stats || !Number.isSafeInteger(state.stats.coinsSpent) || state.stats.coinsSpent<0 || !Number.isSafeInteger(state.stats.jobsDone) || state.stats.jobsDone<0 || !/^\d{4}\.\d{2}\.\d{2}$/.test(state.stats.startedAt) || ['afternoon','sunset','rain','night'].indexOf(state.mood)<0 || typeof state.snapEnabled!=='boolean' || typeof state.muted!=='boolean') return false;
      var h=state.house, seen={},homeIds={}; if(!h||!h.floors || !h.floors['1'] || h.activeFloor!==1 || !ROOM_IDS.includes(h.activeRoom) || !room(state,h.activeRoom).unlocked || h.sceneryTheme!=='riverside_jp'||typeof h.name!=='string'||!h.ownedStyles||!h.exterior||!Array.isArray(h.homeItems)||!state.collection) return false;
      if(!Object.keys(EXTERIOR).every(function(k){return Number.isInteger(h.exterior[k])&&!!EXTERIOR[k][h.exterior[k]];}))return false;
      if(!['A','B','C'].every(function(k){return ['arch','wood_frame','noren','open'].includes(h.floors['1'].partitions[k]);}))return false;
      if(!room(state,'living').unlocked||!room(state,'bedroom').unlocked||room(state,'room4').unlocked&&!room(state,'room3').unlocked)return false;
      for(var n=0;n<ROOM_IDS.length;n+=1){var f=ROOM_IDS[n];
        var r=room(state,f);if(!r||typeof r.unlocked!=='boolean'||typeof r.name!=='string'||!r.unlocked&&(r.floorItems.length||r.wallItems.length)||typeof r.renovated!=='boolean'||typeof r.ceilingLit!=='boolean'||!r.finishes||!Array.isArray(r.floorItems)||!Array.isArray(r.wallItems))return false;
        if(!WALLS.every(function(w){return r.walls[w]&&['wallpaper','trim'].every(function(k){return Number.isInteger(r.walls[w][k])&&!!MATERIALS[k][r.walls[w][k]];});}))return false;
        if(!['flooring','window'].every(function(k){return Number.isInteger(r.finishes[k])&&!!MATERIALS[k][r.finishes[k]];}))return false;
        if(!r.renovated&&(r.floorItems.length||r.wallItems.length))return false;
        if(!allItems(state,f).every(function(i){
          if(!i||!ITEMS[i.id]||typeof i.uid!=='string'||seen[i.uid])return false;seen[i.uid]=true;
          if(ITEMS[i.id].type==='wall')return WALLS.includes(i.wall)&&Number.isFinite(i.u)&&Number.isFinite(i.v)&&i.u>=0&&i.u<=1&&i.v>=0&&i.v<=1;
          if(![i.x,i.y,i.z].every(Number.isFinite)||![0,90,180,270].includes(i.rot)||i.y<0||i.y>2.8)return false;
          var p=constrain(i,i.x,i.z,i.rot,false,state,f);
          return Math.abs(p.x-i.x)<.001&&Math.abs(p.z-i.z)<.001&&(!i.support||r.floorItems.some(function(parent){return parent.uid===i.support&&(['desk','table','counter','cart'].includes(ITEMS[parent.id].type)||ITEMS[parent.id].supportTop);}));
        }))return false;
      }
      return h.homeItems.every(function(i){if(!i||!['window_box','porch_mailbox','orange_cat'].includes(i.id)||typeof i.uid!=='string'||seen[i.uid]||![i.x,i.y,i.z].every(Number.isFinite)||![0,90,180,270].includes(i.rot))return false;if(homeIds[i.id])return false;homeIds[i.id]=true;seen[i.uid]=true;var m=ITEMS[i.id],half=(i.rot%180?m.d:m.w)/2,depth=(i.rot%180?m.w:m.d)/2;return i.y===0&&Math.abs(i.x)+half<=2.50001&&Math.abs(i.x)-half>=.59999&&i.z-depth>=2.14999&&i.z+depth<=3.65001;});
    } catch(err){return false;}
  }
  app.HD2DModel = { KEY:KEY,ROOM_IDS:ROOM_IDS,nextRoom:nextRoom,enterRoom:enterRoom,setPartition:setPartition,WALLS:WALLS,ITEMS:ITEMS,MATERIALS:MATERIALS,EXTERIOR:EXTERIOR,FLOORS:FLOORS,COSTS:COSTS,create:create,clone:clone,room:room,allItems:allItems,clamp:clamp,constrain:constrain,wallPosition:wallPosition,move:move,owned:owned,cost:cost,preview:preview,commit:commit,valid:valid,expand:expand,unpack:unpack,placeHome:placeHome,moveHome:moveHome,removeHome:removeHome,rename:rename,lit:lit };
}());
