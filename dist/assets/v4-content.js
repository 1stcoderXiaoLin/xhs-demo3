(function () {
  'use strict';
  var app=window.StickerRoom,M=app.HD2DModel;
  // 每间房的中心偏移和宽深以米计，门洞及家具拾取共用这一份平层布局。
  var LAYOUT={living:{x:0,z:0,w:4.6,d:3.8},bedroom:{x:-.5,z:-3.7,w:3.6,d:3.6},room3:{x:3.1,z:-3.7,w:3.6,d:3.6},room4:{x:4,z:.2,w:3.4,d:4.2}};
  // 法式主题保留同规格资源槽，未装入素材时不显示可切换入口。
  app.SCENERY_THEMES={riverside_jp:{name:'日系晴空河堤',path:'./assets/scenery/riverside/',available:true},french_street:{name:'法式街角小镇',path:'./assets/scenery/french/',available:false}};
  var PALETTE=['#ede0cc','#e5bdba','#b9cbd2','#bd8976','#a5b8a6','#d6c7df','#e9d69d','#e2c7ac','#b8c2ae','#c6b9ac','#d9e2df','#eee9df'];
  var EXTRA=[
    ['cream_sofa','奶油云朵沙发',1.9,.85,1.1,'R',65],['coffee_table','原木茶几',1.05,.6,.48,'N',30],
    ['wood_bookshelf','原木大书架',1.05,.38,1.85,'R',60],['clawfoot_tub','猫脚泡泡浴缸',1.6,.8,.85,'SR',110],
    ['cat_tree','原木猫爬架',.85,.65,1.5,'R',55],['ragdoll_cat','打盹布偶猫',.6,.4,.4,'SR',90],
    ['strawberry_cake','草莓奶油蛋糕',.32,.3,.32,'N',15],['arch_mirror','法式全身镜',.65,.25,1.7,'R',50],
    ['neon_dessert_sign','霓虹甜品灯牌',.85,.03,.65,'SR',85],['vinyl_player','复古黑胶机',.55,.35,.38,'SR',80],
    ['bear_lamp','小熊夜灯',.32,.3,.4,'R',35],['pig_soap_dish','小猪皂碟',.28,.2,.15,'N',10]
  ];
  EXTRA.forEach(function(v,n){M.ITEMS[v[0]]={name:v[1],w:v[2],d:v[3],h:v[4],rarity:v[5],price:v[6],type:v[0]==='neon_dessert_sign'?'wall':'standee',extra:n,light:v[0]==='neon_dessert_sign'||v[0]==='bear_lamp',supportTop:v[0]==='coffee_table'||v[0]==='wood_bookshelf'};});
  Object.keys(M.ITEMS).forEach(function(id){var m=M.ITEMS[id];if(!m.rarity)m.rarity=m.light?'R':'N';if(!m.price)m.price=m.type==='bed'?65:m.type==='desk'?45:m.rarity==='R'?35:15;});
  M.ITEMS.photo_frame={name:'相册照片',w:.65,d:.03,h:.65,type:'wall',tile:9,rarity:'N',price:0};
  M.MATERIALS.wallpaper=[['纯灰泥',PALETTE[0]],['细竖纹',PALETTE[0]],['碎花',PALETTE[1]],['文化砖',PALETTE[3]],['法式格纹',PALETTE[2]],['水彩雾纹',PALETTE[5]],['木格栅',PALETTE[4]],['卫浴方砖',PALETTE[10]]];
  M.MATERIALS.trim=[['法式线框','#e8daca'],['日式竖木条','#bd956f'],['半墙瓷砖','#a5b8a6'],['无护墙板','#eee0cd'],['拱形墙裙','#d6c7df']];
  M.MATERIALS.flooring=[['直拼木地板','#b38a61'],['亮面釉砖','#f3eade'],['棋盘砖','#d5baa1'],['法式人字拼','#a78868'],['绒毯','#c7bda9'],['日式榻榻米','#b7ba8b'],['浅橡木','#d6bc96'],['胡桃木','#907156'],['奶油绒毯','#e4d8c1'],['雾蓝绒毯','#b9cbd2'],['蜜桃绒毯','#e5bdba']];
  M.MATERIALS.window=[['法式拱窗','#d2b493'],['大格落地窗','#b7936b'],['复古百叶窗','#b69372'],['日式推拉窗','#b29b7e'],['圆窗','#d2b493']];
  M.MATERIALS.ceiling=[['奶油平顶','#eee9df'],['法式石膏线','#e8daca'],['日式原木梁','#bd956f'],['玻璃天窗','#b9cbd2']];
  M.MATERIALS.curtain=[['无窗帘','#eee9df'],['白纱','#eee9df'],['丝绒','#b8c2ae'],['卷帘','#e2c7ac']];
  var create=M.create,valid=M.valid;
  // 创建家具序号和打工结算序号，初始客厅的大件直接布置，不扣背包数量。
  M.create=function(){var s=create();s.nextUid=1;s.stats.jobSerial=0;s.stats.lastJobRound=0;s.customPhotos={};s.house.ownedStyles['ceiling-0']=true;s.house.ownedStyles['curtain-1']=true;
    M.room(s,'living').floorItems=[{uid:'living-sofa',id:'cream_sofa',x:-.6,y:0,z:-1.1,rot:0,scale:1},{uid:'living-table',id:'coffee_table',x:-.2,y:0,z:.25,rot:0,scale:1},{uid:'living-plant',id:'monstera',x:1.65,y:0,z:1.1,rot:0,scale:1}];s.collection.cream_sofa=s.collection.coffee_table=true;M.ROOM_IDS.forEach(function(id){M.room(s,id).floorItems.forEach(function(i){var l=LAYOUT[id],m=M.ITEMS[i.id];i.x=M.clamp(i.x,-l.w/2+m.w/2+.03,l.w/2-m.w/2-.03);i.z=M.clamp(i.z,-l.d/2+m.d/2+.03,l.d/2-m.d/2-.03);});});var cup=M.room(s,'bedroom').floorItems.find(function(i){return i.uid==='cup-1';}),desk=M.room(s,'bedroom').floorItems.find(function(i){return i.uid==='desk-1';});cup.x=desk.x;cup.z=desk.z;return s;};
  // 购买家具只增加背包和图鉴，余额不足时不修改任何经济字段。
  function buy(s,id){var m=M.ITEMS[id];if(!m||id==='photo_frame'||s.coins<m.price)return false;s.coins-=m.price;s.stats.coinsSpent+=m.price;grant(s,id);return true;}
  function grant(s,id){s.inventory[id]=(s.inventory[id]||0)+1;s.collection[id]=true;}
  // 盲袋每次发三件，五连共十五件且至少一件 R；重复款保留为可再次摆放的数量。
  function bag(s,five,random){var cost=five?135:30;if(s.coins<cost)return null;var rng=random||Math.random,pool=Object.keys(M.ITEMS).filter(function(id){return id!=='photo_frame'&&!M.ITEMS[id].outdoor;}),out=[];
    for(var n=0;n<(five?15:3);n+=1){var roll=rng(),tier=roll<.04?'SR':roll<.27?'R':'N';if(five&&n===14&&!out.some(function(id){return M.ITEMS[id].rarity!=='N';}))tier='R';var choices=pool.filter(function(id){return M.ITEMS[id].rarity===tier;});var id=choices[Math.min(choices.length-1,Math.floor(rng()*choices.length))];out.push(id);}
    s.coins-=cost;s.stats.coinsSpent+=cost;out.forEach(function(id){grant(s,id);});return out;}
  // 多余家具仅折算背包中的库存，每件返还标价的一半并向下取整；房内摆放不参与。
  function recycle(s,id){var m=M.ITEMS[id];if(!m||!(s.inventory[id]>1))return false;s.inventory[id]-=1;s.coins+=Math.floor(m.price/2);return true;}
  // 家具中心限制在所属房间内，缩放后仍预留三厘米墙边距离。
  function constrain(s,item,x,z,rot){var l=LAYOUT[s.house.activeRoom],m=M.ITEMS[item.id],scale=item.scale||1,swap=rot%180!==0,hw=(swap?m.d:m.w)*scale/2,hd=(swap?m.w:m.d)*scale/2;if(s.snapEnabled){x=Math.round(x*20)/20;z=Math.round(z*20)/20;}return {x:M.clamp(x,-l.w/2+hw+.03,l.w/2-hw-.03),z:M.clamp(z,-l.d/2+hd+.03,l.d/2-hd-.03),rot:rot};}
  // 从背包摆放一件家具；墙饰使用当前选定墙面，小摆件可放到指定支撑家具顶面。
  function place(s,id,wall,support){var m=M.ITEMS[id],r=M.room(s);if(!m||!(s.inventory[id]>0))return false;var i={uid:'v4-'+s.nextUid++,id:id,scale:1,flip:false};
    if(m.type==='wall'){i.wall=wall||'north';i.u=.5;i.v=.6;}else{Object.assign(i,{x:0,y:0,z:0,rot:0});var parent=r.floorItems.find(function(p){return p.uid===support;});if(parent&&m.w<=M.ITEMS[parent.id].w&&m.d<=M.ITEMS[parent.id].d){i.support=parent.uid;i.x=parent.x;i.z=parent.z;i.y=parent.y+M.ITEMS[parent.id].h*(parent.scale||1)+.01;}if(m.light)i.lit=true;}
    (m.type==='wall'?r.wallItems:r.floorItems).push(i);s.inventory[id]-=1;return i.uid;}
  // 收回母家具时连同依附的小件一起回背包，禁止留下没有支撑物的桌面摆件。
  function retrieve(s,uid){var r=M.room(s),i=M.allItems(s).find(function(x){return x.uid===uid;});if(!i)return false;var ids=[uid].concat(r.floorItems.filter(function(x){return x.support===uid;}).map(function(x){return x.uid;}));M.allItems(s).filter(function(x){return ids.indexOf(x.uid)>=0;}).forEach(function(x){grant(s,x.id);});r.floorItems=r.floorItems.filter(function(x){return ids.indexOf(x.uid)<0;});r.wallItems=r.wallItems.filter(function(x){return ids.indexOf(x.uid)<0;});return true;}
  // 在两个已开放房间之间移动家具，携带桌面小件；目标房间的边界决定新的摆放位置。
  function transfer(s,uid,target){var dest=M.room(s,target),source=M.room(s),i=M.allItems(s).find(function(x){return x.uid===uid;});if(!i||!dest||!dest.unlocked||dest===source||i.support)return false;var list=[i].concat(source.floorItems.filter(function(x){return x.support===uid;}));source.floorItems=source.floorItems.filter(function(x){return list.indexOf(x)<0;});source.wallItems=source.wallItems.filter(function(x){return x!==i;});var old=s.house.activeRoom;s.house.activeRoom=target;list.forEach(function(x){if(M.ITEMS[x.id].type!=='wall')Object.assign(x,constrain(s,x,x.x,x.z,x.rot));(M.ITEMS[x.id].type==='wall'?dest.wallItems:dest.floorItems).push(x);});s.house.activeRoom=old;return true;}
  // 房间硬装复制包括四面墙和地面、窗型、天花，不携带家具，也不购买尚未拥有的款式。
  function copyFinish(s,source){var from=M.room(s,source),to=M.room(s);if(!from||!from.unlocked||from===to)return false;to.walls=M.clone(from.walls);to.finishes=M.clone(from.finishes);return true;}
  // 每轮序号先写入存档，再允许互动；相同序号只结算一次，中退气泡局只领已赚金币。
  function beginJob(s){s.stats.jobSerial=(s.stats.jobSerial||0)+1;return s.stats.jobSerial;}
  function settle(s,round,kind,progress){if(round!==s.stats.jobSerial||round<=(s.stats.lastJobRound||0)||['pig','bubble','window'].indexOf(kind)<0)return null;s.stats.lastJobRound=round;var reward=kind==='pig'&&progress.complete?15:kind==='window'&&progress.complete?20:kind==='bubble'?Math.max(0,Math.min(500,Math.floor(progress.coins||0))):0;s.coins+=reward;if(progress.complete)s.stats.jobsDone+=1;if(kind==='pig'&&progress.complete&&!s.pigFirstReward){s.pigFirstReward=true;grant(s,'pig_soap_dish');}if(kind==='bubble'){for(var n=0;n<Math.min(10,progress.drops||0);n+=1)grant(s,'strawberry_cake');}return reward;}
  // 温馨分按实际摆放品级累计，同一件家具被收回后不再计分。
  function warmth(s){var total=0;M.ROOM_IDS.forEach(function(id){M.allItems(s,id).forEach(function(i){total+=({N:10,R:25,SR:60})[M.ITEMS[i.id].rarity];});});return total;}
  M.valid=function(s){if(!valid(s))return false;try{return Number.isSafeInteger(s.nextUid)&&s.nextUid>0&&Object.keys(s.inventory).every(function(id){return !!M.ITEMS[id]&&Number.isSafeInteger(s.inventory[id])&&s.inventory[id]>=0;})&&M.ROOM_IDS.every(function(id){return M.allItems(s,id).every(function(i){return (!i.scale||[.8,1,1.25].indexOf(i.scale)>=0)&&(!i.temp||[1,2,3].indexOf(i.temp)>=0);});});}catch(e){return false;}};
  app.V4Content={LAYOUT:LAYOUT,PALETTE:PALETTE,EXTRA:EXTRA,buy:buy,bag:bag,recycle:recycle,place:place,retrieve:retrieve,transfer:transfer,copyFinish:copyFinish,beginJob:beginJob,settle:settle,warmth:warmth,constrain:constrain};
}());
