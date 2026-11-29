(function () {
  'use strict';
  var app = window.StickerRoom, Model = app.HD2DModel, Bridge = app.XhsBridge;
  var state, renderer, assets, ready = false, booting = false, fallback = false, storageMode = 'pending';
  var selected = null, editing = false, mode = 'outside', activeWall = 'north', drawerKey = 'flooring', preview = null, gesture = null;
  var readOnly = false, history = [], lastDecor = null, lastEconomy = null;
  var currentFloor = 1, outsideFar = false, expanding = false;
  var saveQueue = Promise.resolve(), revision = 0, toastTimer = 0, bootRound = 0, resizeObserver = null;
  var glCanvas = document.getElementById('hd2d-canvas'), flatCanvas = document.getElementById('fallback-canvas'), canvas = glCanvas;
  var WALL_NAMES = { north: '北 · 床头墙', east: '东 · 窗景墙', south: '南 · 入户墙', west: '西 · 照片墙' };
  function el(id) { return document.getElementById(id); }
  function itemByUid(uid) { return state && (mode === 'outside' ? state.house.homeItems : Model.allItems(state, currentFloor)).find(function (item) { return item.uid === uid; }); }
  // 短舞台的提示临时占用标题位置，避免与下方镜头按钮和抽屉重叠，提示结束后恢复标题。
  function toast(message) { el('toast').textContent = message; el('toast').hidden = false; el('studio').classList.add('has-toast'); syncStageLayout(); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el('toast').hidden = true; el('studio').classList.remove('has-toast'); }, 2300); }
  function syncStageLayout(){el('studio').classList.toggle('is-compact-stage',el('stage').getBoundingClientRect().height<220);}
  // 容器启动能力等待超时后仍保留可重试界面，不能把读取超时当作没有存档。
  function bounded(promise, milliseconds, fallbackValue) {
    return new Promise(function (resolve) { var done = false, timer = setTimeout(function () { finish(fallbackValue); }, milliseconds);
      function finish(value) { if (done) return; done = true; clearTimeout(timer); resolve(value); }
      promise.then(finish, function () { finish(fallbackValue); });
    });
  }
  // 按提交顺序保存装修快照；只有最后一次提交成功才能清除未保存提示。
  function persist() {
    if (!ready || readOnly) return;
    recordUndo();
    if (storageMode !== 'available') return;
    var snapshot = Model.clone(state), current = ++revision;
    if (new Blob([JSON.stringify(snapshot)]).size >= 1024 * 1024) { saveNotice('存档过大 · 尚未保存', true); return; }
    saveNotice('保存中', false);
    saveQueue = saveQueue.then(async function () {
      var waitTimer = setTimeout(function () { if (current === revision) saveNotice('保存等待中', true); }, 5000);
      var ok = await Bridge.saveState(Model.KEY, snapshot); clearTimeout(waitTimer);
      if (current !== revision) return;
      saveNotice(ok ? '已保存' : '未保存 · 点此重试', !ok);
    }).catch(function () { if (current === revision) saveNotice('未保存 · 点此重试', true); });
  }
  function saveNotice(message, warning) { el('save-status').textContent = message; el('save-status').classList.toggle('warning', warning); el('save-status').disabled = !warning || storageMode !== 'available'; }
  // 让渲染器读取当前确认状态与临时试穿副本；预览从不写入持久层。
  function render() {
    if (!renderer || !state) return;
    renderer.setScene(preview ? Model.preview(state, preview) : state, { selected: selected, editing: editing, floor: currentFloor, far: outsideFar });
    var room = Model.room(state, currentFloor), outside = mode === 'outside';
    el('floor-label').textContent = outside ? Model.ROOM_IDS.filter(function(id){return Model.room(state,id).unlocked;}).length + ' 间平层' : room.name;
    el('outside-range').hidden = !outside;
    el('outside-range').textContent = outsideFar ? '小楼近景' : '街区远景';
    el('unpack-room').hidden = outside || room.renovated;
    el('edit').disabled = el('open-materials').disabled = !outside && !room.renovated;
    el('ceiling-light').disabled = readOnly || outside || !room.renovated;
    if(readOnly){el('edit').disabled=true;el('open-materials').disabled=true;}
    el('expand-next').hidden = !Model.nextRoom(state); el('expand-next').disabled = expanding || readOnly;
    el('expand-next').textContent = Model.nextRoom(state) ? '扩建 · ' + Model.COSTS[Model.ROOM_IDS.indexOf(Model.nextRoom(state))] + ' 币' : '已全部扩建';
    document.querySelectorAll('[data-floor]').forEach(function (b) { var f = Number(b.getAttribute('data-floor')); b.disabled = !Model.room(state,Model.ROOM_IDS[f-1]).unlocked; b.classList.toggle('active', !outside && Model.ROOM_IDS[f-1] === state.house.activeRoom); });
    el('coins').textContent = state.coins;
    el('room-title').textContent = { afternoon: '把午后，留给自己', sunset: '黄昏，刚好到家', rain: '听雨，慢慢窝在家', night: '晚安，我的小小世界' }[state.mood];
    el('sound').textContent = state.muted ? '静' : '声';
    el('sound').setAttribute('aria-pressed', String(!state.muted));
    el('sound').setAttribute('aria-label', state.muted ? '开启音效' : '关闭音效');
    el('ceiling-light').setAttribute('aria-pressed', String(Model.room(state, currentFloor).ceilingLit));
    el('ceiling-light').classList.toggle('active', Model.room(state, currentFloor).ceilingLit);
    document.querySelectorAll('[data-mood]').forEach(function (button) { var on = button.getAttribute('data-mood') === state.mood; button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on)); });
    document.querySelectorAll('[data-camera]').forEach(function (button) { var on = button.getAttribute('data-camera') === mode; button.disabled=!outside&&!room.renovated&&button.getAttribute('data-camera')!=='outside'; button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on)); });
    el('scene-label').textContent = mode === 'wall' ? WALL_NAMES[activeWall] : outside ? state.house.name : room.name;
    el('scene-sub').textContent = mode === 'wall' ? '墙纸与护墙板只改变这一面墙' : outside ? '点击大门回家 · 拖动绕看平层小屋' : room.renovated ? '自由搭配，让每间房都有自己的模样' : '新房间到了，拆开纸箱开始布置';
    el('studio').classList.toggle('is-wall', mode === 'wall');
    // 夜景标题使用浅色衬底组合；提示留在舞台内，抽屉展开也不遮住家具与色卡。
    el('studio').classList.toggle('is-dark', state.mood === 'rain' || state.mood === 'night');
    el('studio').classList.toggle('has-drawer', !el('materials').hidden || editing);
    el('camera-switch').hidden = mode === 'wall'; el('exit-wall').hidden = mode !== 'wall';
    el('walk-points').hidden = mode !== 'inside' || !room.renovated || editing || !el('materials').hidden;
    el('edit').classList.toggle('active', editing); el('furniture-panel').hidden = !editing || !el('materials').hidden;
    el('snap').textContent = '轻吸附 · ' + (state.snapEnabled ? '开' : '关'); el('snap').setAttribute('aria-pressed', String(state.snapEnabled));
    var item = itemByUid(selected), meta = item && Model.ITEMS[item.id];
    el('selection-tools').hidden = !item || !editing || !el('materials').hidden;
    el('retrieve-home').hidden = !outside;
    if (item) { el('selected-name').textContent = meta.name; el('rotate').hidden = meta.type === 'wall'; el('item-light').hidden = !meta.light; }
    document.querySelectorAll('[data-item]').forEach(function (button) { button.classList.toggle('active', button.getAttribute('data-item') === selected); });
    el('gesture-hint').textContent = fallback ? '平面模式 · 选中家具后拖动调整位置' : mode === 'wall' ? '拖动画框排版 · 选择色卡试穿这一面墙' : editing ? '拖动家具调整位置 · 拖动空白绕看房间' : mode === 'orbit' ? '绕着小屋转一圈，看看每一个角落' : '手指轻轻拖动，看看家的另一面';
  }
  // 取消未完成的拖动时还原家具坐标，避免触摸中断留下半次装修。
  function cancelGesture() {
    if (gesture && gesture.snapshot && gesture.moved) { var r = Model.room(state, currentFloor); r.floorItems = gesture.snapshot.floorItems; r.wallItems = gesture.snapshot.wallItems; state.house.homeItems = gesture.snapshot.homeItems; }
    gesture = null;
  }
  function cancelPreview() { preview = null; }
  // 切换视角先撤销未确认操作，选中物件只属于当前编辑房间。
  function changeMode(next, wall) {
    if (!ready) return;
    cancelGesture(); cancelPreview(); renderer.clearInteractions();
    var cross = (mode === 'outside') !== (next === 'outside');
    if (cross) { selected = null; editing = false; drawerKey = next === 'outside' ? 'paint' : 'flooring'; el('materials').hidden = true; }
    mode = next; if (wall) activeWall = wall;
    render(); renderer.setCamera(next, activeWall); buildTray(); render();
    if (!el('materials').hidden) renderMaterials();
  }
  // 房间标签的 1～4 序号对应客厅、主卧和两间扩建房，渲染高度始终为一楼。
  function goFloor(floor) {
    if (!ready || floor < 1 || floor > 4 || !Model.room(state,Model.ROOM_IDS[floor-1]).unlocked) return;
    cancelGesture(); cancelPreview(); renderer.clearInteractions(); selected = null; editing = false;
    Model.enterRoom(state,Model.ROOM_IDS[floor-1]); currentFloor = 1; mode = 'inside'; drawerKey = 'flooring'; el('materials').hidden = true;
    render(); renderer.setCamera(mode); buildTray(); render(); resize(); persist();
  }
  // 开箱提交主题与权益后立即保存；模型拒绝重复开箱，因此连续点击不会重复赠送。
  function unpackRoom() { if (!ready || !Model.unpack(state, currentFloor)) return; buildTray(); render(); persist(); toast(Model.FLOORS[currentFloor - 1] + '已经布置好啦'); }
  function exitWall() { renderer.exitWall(); mode = renderer.mode(); cancelPreview(); render(); }
  // 选中托盘中已经摆放的家具；挂画进入对应墙的正视编辑，大件家具进入模型环绕。
  function select(uid) {
    var item = itemByUid(uid); if (!item) return;
    selected = uid; editing = true; closeMaterials(false);
    if (Model.ITEMS[item.id].type === 'wall') changeMode('wall', item.wall);
    else if (mode !== 'orbit' && mode !== 'outside') changeMode('orbit');
    render(); resize();
  }
  // 为已摆家具生成白边选择卡片，点击定位同一件家具，不增加库存或复制物件。
  function buildTray() {
    var tray = el('furniture-tray'), trayAtlas=mode === 'outside' ? app.HD2DTextures.exterior(state,assets) : assets.themeAtlas(1); tray.textContent = '';
    var items = mode === 'outside' ? ['window_box','porch_mailbox','orange_cat'].map(function(id) { return state.house.homeItems.find(function(i) { return i.id === id; }) || {id:id,uid:'gift-'+id}; }) : Model.allItems(state, currentFloor);
    items.forEach(function (item) {
      var meta = Model.ITEMS[item.id], tile = meta.type === 'bed' ? 0 : meta.type === 'desk' ? 4 : meta.type === 'rug' ? 10 : meta.tile;
      var button = document.createElement('button'); button.type = 'button'; button.setAttribute('data-item', item.uid);
      var image = document.createElement('img'); image.alt = ''; image.src = app.HD2DTextures.thumbnail(meta.extra!==undefined?assets.extras:trayAtlas, mode === 'outside' ? {window_box:11,porch_mailbox:12,orange_cat:13}[item.id] : meta.extra!==undefined?meta.extra:tile);
      var label = document.createElement('span'); label.textContent = meta.name; button.appendChild(image); button.appendChild(label); tray.appendChild(button);
    });
  }
  // 展示当前部位的可用材质和价格，已购款的权益跨四面墙复用。
  function renderMaterials() {
    var room = Model.room(state, currentFloor), wallMode = drawerKey === 'wallpaper' || drawerKey === 'trim';
    el('wall-tabs').hidden = !wallMode;
    document.querySelectorAll('[data-material]').forEach(function (button) { button.classList.toggle('active', button.getAttribute('data-material') === drawerKey); });
    document.querySelectorAll('[data-wall]').forEach(function (button) { button.classList.toggle('active', button.getAttribute('data-wall') === activeWall); });
    document.querySelectorAll('[data-material]').forEach(function(b) { var key = b.getAttribute('data-material'); b.hidden = (mode === 'outside') !== (!!Model.EXTERIOR[key] || key === 'name'); });
    el('name-row').hidden = drawerKey !== 'name';
    if (drawerKey === 'name') { el('home-name').value = state.house.name; el('swatches').textContent = ''; el('confirm-material').hidden = true; el('material-hint').textContent = '空名字会恢复默认门牌'; return; }
    var current = Model.EXTERIOR[drawerKey] ? state.house.exterior[drawerKey] : wallMode ? room.walls[activeWall][drawerKey] : room.finishes[drawerKey], list = el('swatches'); list.textContent = '';
    Model.MATERIALS[drawerKey].forEach(function (material, index) {
      if (!material) return;
      var button = document.createElement('button'); button.type = 'button'; button.className = 'swatch'; button.setAttribute('data-variant', index);
      var on = preview ? preview.variant === index : current === index; button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));
      var chip = document.createElement('span'); chip.className = 'swatch-color'; chip.style.backgroundColor = material[1];
      // 色卡直接取同一地板纹理的缩略图，棋盘砖的双色交错与房内保持一致。
      if (drawerKey === 'flooring') chip.style.backgroundImage = 'url(' + app.HD2DTextures.floor(index).toDataURL('image/png') + ')';
      var title = document.createElement('strong'); title.textContent = material[0];
      var info = document.createElement('small'); info.textContent = current === index ? '使用中' : Model.owned(state, drawerKey, index) ? '已拥有' : Model.cost(state, drawerKey, index) + ' 金币';
      button.appendChild(chip); button.appendChild(title); button.appendChild(info); list.appendChild(button);
    });
    el('confirm-material').hidden = !preview;
    el('material-hint').textContent = preview ? '试穿中 · 离开即恢复原搭配' : wallMode ? '仅应用于' + WALL_NAMES[activeWall] + '，已购款全屋通用' : '点击色卡试穿，确认后应用';
    if (preview) el('confirm-material').textContent = (Model.cost(state, preview.key, preview.variant) ? '购买并应用 · ' + Model.cost(state, preview.key, preview.variant) + ' 金币' : '免费应用这款搭配');
  }
  function openMaterials() { if (!ready || mode !== 'outside' && !Model.room(state,currentFloor).renovated) return; if(mode === 'outside' && !Model.EXTERIOR[drawerKey] && drawerKey !== 'name') drawerKey='paint'; cancelGesture(); selected = null; cancelPreview(); el('materials').hidden = false; el('open-materials').classList.add('active'); renderMaterials(); render(); resize(); }
  function closeMaterials(leaveWall) { el('materials').hidden = true; el('open-materials').classList.remove('active'); cancelPreview(); if (leaveWall && mode === 'wall') exitWall(); render(); resize(); }
  function setMaterialTab(key) { drawerKey = key; cancelPreview(); if (key === 'wallpaper' || key === 'trim') changeMode('wall', activeWall); else if (mode === 'wall') exitWall(); renderMaterials(); render(); resize(); }
  function resize() { syncStageLayout(); if (renderer) requestAnimationFrame(function () { if (renderer) renderer.resize(); }); }
  // WebGL 故障时保留状态并换到另一个画布，避免在同一画布上混用互斥的上下文类型。
  function useFallback(message) {
    if (fallback || !assets) return;
    if (renderer) renderer.dispose(); fallback = true; glCanvas.hidden = true; flatCanvas.hidden = false; canvas = flatCanvas;
    renderer = app.HD2DFallback.create(flatCanvas, assets); mode = mode === 'outside' ? 'outside' : 'orbit'; renderer.setCamera(mode);
    el('studio').classList.add('is-fallback'); el('quality-notice').hidden = false; el('quality-notice').textContent = message || '已切换平面预览，装修与保存仍可使用';
    render();
  }
  function graphicsStatus(message) { if (message === 'fallback') { setTimeout(function () { useFallback(); }, 0); return; } el('quality-notice').hidden = false; el('quality-notice').textContent = message; }
  // 首屏依次确认存档和贴图，再开放交互；失败保留明确的重试入口，不创建第二个动画循环。
  async function boot() {
    if (booting || ready) return;
    booting = true; var round = ++bootRound; el('retry').hidden = true; el('startup-message').textContent = '正在准备你的房间与庭院…';
    try {
      await bounded(Bridge.initWindowLayout(), 2500, null);
      var loaded = await bounded(Bridge.readState(Model.KEY), 5000, { status: 'error' });
      if (loaded.status === 'error' || loaded.status === 'found' && !Model.valid(loaded.value)) throw new Error('存档暂时无法读取，原来的装修仍被保留。请重试。');
      state = loaded.status === 'found' ? loaded.value : Model.create();
      app.Audio.setMuted(state.muted);
      storageMode = loaded.status === 'unavailable' ? 'session' : 'available';
      assets = await app.V4Art.prepare(await app.HD2DTextures.prepare()); app.V4Assets=assets; if (round !== bootRound) return;
      try { renderer = app.HD2DGL.create(glCanvas, assets, graphicsStatus); } catch (err) { useFallback('已启用平面预览 · 此设备暂不能呈现立体光影'); }
      ready = true; renderer.setCamera(mode); buildTray(); render();
      el('startup').hidden = true; el('studio').setAttribute('aria-busy', 'false');
      ['sound'].forEach(function (id) { el(id).disabled = false; });
      render();
      saveNotice(storageMode === 'session' ? '试玩模式 · 不保存' : '已保存', false);
      lastDecor=decorSnapshot();lastEconomy=JSON.stringify([state.coins,state.stats,state.collection]);
      if (loaded.status === 'empty') persist();
      if (window.ResizeObserver) { resizeObserver = new ResizeObserver(resize); resizeObserver.observe(el('stage')); }
      resize();
    } catch (err) {
      if (renderer) { renderer.dispose(); renderer = null; }
      el('startup-message').textContent = err.message || '房间准备失败，请重试'; el('retry').hidden = false; saveNotice('尚未就绪', false);
    } finally { booting = false; }
  }
  // 指针移动超过 6 个 CSS 像素才视为拖动，轻点灯具不会意外移动家具。
  function down(event) {
    if (!ready || gesture || event.button && event.button !== 0) return;
    var hit = renderer.pick(event.clientX, event.clientY), item = hit && (hit.kind === 'item' || hit.kind === 'home') ? itemByUid(hit.uid) : null;
    gesture = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, hit: hit, moved: false, item: editing ? item : null };
    if (gesture.item) { selected = item.uid; gesture.start = renderer.placement(event.clientX, event.clientY, item); gesture.origin = Model.clone(item); gesture.snapshot = { floorItems: Model.clone(Model.room(state, currentFloor).floorItems), wallItems: Model.clone(Model.room(state, currentFloor).wallItems), homeItems: Model.clone(state.house.homeItems) }; render(); }
    if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  function move(event) {
    if (!gesture || gesture.pointer !== event.pointerId) return;
    var dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 6) gesture.moved = true;
    if (gesture.moved) {
      if (gesture.item) {
        var item = itemByUid(gesture.item.uid), point = renderer.placement(event.clientX, event.clientY, item), start = gesture.start;
        if (point && start) {
          if (Model.ITEMS[item.id].type === 'wall') Object.assign(item, Model.wallPosition(item.id, item.wall, gesture.origin.u + point.u - start.u, gesture.origin.v + point.v - start.v));
          else if(mode === 'outside') Model.moveHome(state,item.uid,gesture.origin.x+point.x-start.x,gesture.origin.z+point.z-start.z,item.rot);
          else Model.move(state, item.uid, gesture.origin.x + point.x - start.x, gesture.origin.z + point.z - start.z, item.rot, currentFloor);
          render();
        }
      } else renderer.dragCamera(dx, dy);
    }
    gesture.x = event.clientX; gesture.y = event.clientY; event.preventDefault();
  }
  function up(event) {
    if (!gesture || gesture.pointer !== event.pointerId) return;
    var finished = gesture; gesture = null;
    if (finished.moved) { if (finished.item) persist(); return; }
    var hit = finished.hit;
    if (!hit) { selected = null; render(); return; }
    if (hit.kind === 'door') { goFloor(1); return; }
    if (hit.kind === 'floor') { goFloor(hit.floor); return; }
    if (hit.kind === 'box') { unpackRoom(); return; }
    if (hit.kind === 'jobs') { if(app.V4UI)app.V4UI.open('jobs'); return; }
    if (hit.kind === 'spot') { renderer.walk(hit.index); return; }
    if (hit.kind === 'item' || hit.kind === 'home') {
      var item = itemByUid(hit.uid); if(!item)return; var meta = Model.ITEMS[item.id];
      if (editing) { selected = item.uid; if (meta.type === 'wall') changeMode('wall', item.wall); render(); }
      else if (meta.light) toggleLight(item);
      else if (item.id === 'orange_cat' || meta.rarity==='SR') {renderer.playInteraction(item.uid, 'pet');try{if(item.id==='clawfoot_tub')app.Audio.bubble(3);else app.Audio.rareReveal();}catch(e){}}
    } else if (hit.kind === 'wall' && editing) { changeMode('wall', hit.wall); }
  }
  [glCanvas, flatCanvas].forEach(function (c) {
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', function () { cancelGesture(); render(); });
    c.addEventListener('lostpointercapture', function () { if (gesture) { cancelGesture(); render(); } });
  });
  document.querySelectorAll('[data-camera]').forEach(function (button) { button.addEventListener('click', function () { changeMode(button.getAttribute('data-camera')); }); });
  document.querySelectorAll('[data-spot]').forEach(function (button) { button.addEventListener('click', function () { if (ready) renderer.walk(Number(button.getAttribute('data-spot'))); }); });
  document.querySelectorAll('[data-mood]').forEach(function (button) { button.addEventListener('click', function () { if (!ready) return; cancelPreview(); state.mood = button.getAttribute('data-mood'); render(); if (!el('materials').hidden) renderMaterials(); persist(); }); });
  document.querySelectorAll('[data-material]').forEach(function (button) { button.addEventListener('click', function () { setMaterialTab(button.getAttribute('data-material')); }); });
  document.querySelectorAll('[data-wall]').forEach(function (button) { button.addEventListener('click', function () { changeMode('wall', button.getAttribute('data-wall')); }); });
  el('swatches').addEventListener('click', function (event) {
    var button = event.target.closest('[data-variant]'); if (!button) return;
    var choice = { key: drawerKey, variant: Number(button.getAttribute('data-variant')), wall: activeWall, floor: currentFloor };
    cancelPreview(); renderer.sweep();
    preview = choice;
    renderMaterials(); render();
  });
  el('confirm-material').addEventListener('click', function () {
    if (!preview) return;
    var result = Model.commit(state, preview);
    if (!result.ok) { toast(result.reason === 'funds' ? '还差 ' + result.missing + ' 金币，仍可继续试穿' : '这款材质暂不可用'); return; }
    preview = null; renderMaterials(); render(); persist(); toast('搭配已应用到小屋');
  });
  el('furniture-tray').addEventListener('click', function (event) { var button = event.target.closest('[data-item]'); if (button) { var uid=button.getAttribute('data-item'); if(uid.indexOf('gift-')===0) { var id=uid.slice(5); Model.placeHome(state,id); uid='home-'+id; buildTray(); persist(); } select(uid); } });
  el('edit').addEventListener('click', function () { editing = !editing; selected = null; closeMaterials(true); if (editing && mode !== 'outside') changeMode('orbit'); render(); resize(); });
  el('open-materials').addEventListener('click', function () { if (el('materials').hidden) openMaterials(); else closeMaterials(true); });
  el('close-materials').addEventListener('click', function () { closeMaterials(true); });
  el('exit-wall').addEventListener('click', function () { closeMaterials(false); exitWall(); });
  el('rotate').addEventListener('click', function () { var item = itemByUid(selected); if (!item || Model.ITEMS[item.id].type === 'wall') return; if(mode === 'outside') Model.moveHome(state,item.uid,item.x,item.z,(item.rot+90)%360); else Model.move(state, item.uid, item.x, item.z, (item.rot + 90) % 360, currentFloor); render(); persist(); });
  // 三个灯光入口共用一次切换和一次音效；音频设备失败不影响灯光及存档。
  function toggleLight(item) {
    if (!ready || readOnly) return;
    var target = item || Model.room(state, currentFloor), field = item ? 'lit' : 'ceilingLit'; target[field] = !target[field];
    render(); persist();
    try { app.Audio.lamp(target[field]); } catch (err) { /* 无可用音频设备时保留本次灯光操作。 */ }
  }
  el('item-light').addEventListener('click', function () { var item = itemByUid(selected); if (item && Model.ITEMS[item.id].light) toggleLight(item); });
  el('ceiling-light').addEventListener('click', function () { toggleLight(); });
  // 静音偏好与装修一起保存，解除静音的点击本身负责解锁音频设备。
  el('sound').addEventListener('click', function () { if (!ready) return; state.muted = !state.muted; app.Audio.setMuted(state.muted); if (!state.muted) { try { app.Audio.unlock(); } catch (err) {} } render(); persist(); });
  el('deselect').addEventListener('click', function () { selected = null; render(); });
  el('snap').addEventListener('click', function () { state.snapEnabled = !state.snapEnabled; render(); persist(); });
  document.querySelectorAll('[data-floor]').forEach(function(b) { b.addEventListener('click',function(){goFloor(Number(b.getAttribute('data-floor')));}); });
  // 一次扩建过渡期间锁住下一层入口，双击同一按钮不会连盖两层。
  el('expand-next').addEventListener('click',function(){ if(!ready||expanding)return; expanding=true; var id=Model.nextRoom(state); if(Model.expand(state,id)){goFloor(Model.ROOM_IDS.indexOf(id)+1);persist();toast('扩建完成 · 可以自由布置啦');}else{toast('金币不足，先去打工赚取金币吧');} setTimeout(function(){expanding=false;render();},450); });
  el('unpack-room').addEventListener('click',unpackRoom);
  el('outside-range').addEventListener('click',function(){if(!ready)return;outsideFar=!outsideFar;render();renderer.setCamera('outside');});
  el('save-name').addEventListener('click',function(){Model.rename(state,el('home-name').value);renderMaterials();render();persist();toast('门牌已保存');});
  el('retrieve-home').addEventListener('click',function(){if(mode==='outside'&&Model.removeHome(state,selected)){selected=null;buildTray();render();persist();}});
  el('save-status').addEventListener('click', persist); el('retry').addEventListener('click', boot);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (!ready) return; if (document.hidden) { renderer.clearInteractions(); cancelGesture(); cancelPreview(); render(); if (!el('materials').hidden) renderMaterials(); } else resize(); });
  window.addEventListener('pagehide', function () { if (renderer) renderer.clearInteractions(); cancelGesture(); cancelPreview(); });
  // 详细调色沿用试穿副本，颜色和作用范围与款式一起确认后才写入房间。
  app.V4MaterialTab=setMaterialTab;
  app.V4MaterialColor=function(color,whole){if(!ready||readOnly||['wallpaper','trim'].indexOf(drawerKey)<0)return;var r=Model.room(state);preview={key:drawerKey,variant:preview?preview.variant:r.walls[activeWall][drawerKey],wall:activeWall,floor:1,color:color,whole:whole};renderer.sweep();renderMaterials();render();};
  // 每次保存比较装修与经济快照；赚币、消费和领取物品会切断撤销历史。
  function decorSnapshot(){return Model.clone({floors:state.house.floors,inventory:state.inventory,customPhotos:state.customPhotos});}
  function recordUndo(){var econ=JSON.stringify([state.coins,state.stats,state.collection]),decor=decorSnapshot();var unlockChanged=lastDecor&&Model.ROOM_IDS.some(function(id){return lastDecor.floors['1'].rooms[id].unlocked!==decor.floors['1'].rooms[id].unlocked;});if(lastEconomy!==null&&lastEconomy!==econ&&(unlockChanged||lastDecor&&JSON.stringify(lastDecor.inventory)!==JSON.stringify(decor.inventory)))history=[];else if(lastDecor&&JSON.stringify(lastDecor)!==JSON.stringify(decor)){history.push(lastDecor);if(history.length>10)history.shift();}lastDecor=decor;lastEconomy=econ;}
  // 玩法面板通过同一个提交入口刷新房间并排队保存，试玩状态也可以正常完成玩法。
  app.V4Host={state:function(){return state;},ready:function(){return ready;},assets:function(){return assets;},selected:function(){return selected;},wall:function(){return activeWall;},readOnly:function(){return readOnly;},notify:toast,
    change:function(fn){if(!ready||readOnly)return false;cancelPreview();cancelGesture();var result=fn(state);if(result===false||result===null)return result;buildTray();render();persist();return result===undefined?true:result;},
    undo:function(){if(readOnly||!history.length)return false;var d=history.pop();state.house.floors=d.floors;state.inventory=d.inventory;state.customPhotos=d.customPhotos;lastDecor=decorSnapshot();selected=null;buildTray();render();persist();return true;},
    pause:function(v){if(renderer&&renderer.pause)renderer.pause(v);else if(v&&renderer)renderer.clearInteractions();},
    capture:function(){return renderer.capture?renderer.capture():(renderer.renderNow(),canvas.toDataURL('image/jpeg',.85));},
    enter:function(id){goFloor(Model.ROOM_IDS.indexOf(id)+1);},
    camera:function(m){changeMode(m);},
    visit:function(next){cancelGesture();cancelPreview();readOnly=true;state=next;selected=null;editing=false;el('studio').classList.add('is-visit');changeMode('orbit');},
    restore:function(next){readOnly=false;state=next;el('studio').classList.remove('is-visit');selected=null;changeMode('orbit');}
  };
  // 诊断只返回副本和渲染计数，自动化检查不能通过该接口改动玩家状态。
  app.HD2DDebug = { pick: function (x, y) { return renderer && renderer.pick(x, y); }, state: function () { return state && Model.clone(state); }, stats: function () { return renderer && renderer.stats(); }, project: function (p) { return renderer && renderer.project(p); }, ready: function () { return ready; }, mode: function () { return mode; }, fallback: function () { return fallback; } };
  boot();
}());
