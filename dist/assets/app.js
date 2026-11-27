(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var STORAGE_KEY = 'sticker_room_state_v1';
  var BAG_SINGLE_COST = 30;
  var BAG_FIVE_COST = 120;

  var Catalog = window.StickerRoom.Catalog;
  var Audio = window.StickerRoom.Audio;
  var XhsBridge = window.StickerRoom.XhsBridge;
  var RendererMod = window.StickerRoom.Renderer;
  var MinigameMod = window.StickerRoom.Minigame;

  var state = {
    coins: 90,
    currentRoomId: 'sunset_bedroom',
    unlockedRooms: { sunset_bedroom: true },
    mood: 'afternoon',
    snapEnabled: true,
    muted: false,
    inventory: Object.assign({}, Catalog.STARTER_INVENTORY),
    collection: {},
    roomsData: {
      sunset_bedroom: [],
      rainy_bakery: []
    },
    customPhotos: {}
  };

  Object.keys(Catalog.STARTER_INVENTORY).forEach(function (sid) {
    state.collection[sid] = true;
  });

  var activeCategory = 'all';
  var activeBagPool = 'sunset_bedroom';
  var activeAlbumFilter = 'all';
  var selectedUid = null;
  var nextUidCounter = 1;
  var saveTimer = 0;
  var rankSubmitTimer = 0;
  var toastTimer = 0;
  var currentPostcardUrl = '';

  // 渲染器与小游戏实例
  var canvasEl = document.getElementById('room-canvas');
  var renderer = RendererMod.createController(canvasEl);
  var minigameCtrl = null;

  // DOM 引用
  var coinCountEl = document.getElementById('coin-count');
  var healingScoreEl = document.getElementById('healing-score');
  var roomNameLabelEl = document.getElementById('room-name-label');
  var btnSound = document.getElementById('btn-sound');
  var btnRank = document.getElementById('btn-rank');
  var btnSnap = document.getElementById('btn-snap');
  var btnAllLights = document.getElementById('btn-all-lights');
  var trayEl = document.getElementById('sticker-tray');
  var toolbarEl = document.getElementById('sticker-toolbar');
  var toolbarNameEl = document.getElementById('selected-sticker-name');
  var tbLightBtn = document.getElementById('tb-light-btn');
  var startupStatusEl = document.getElementById('startup-status');
  var retryBootBtn = document.getElementById('retry-boot-btn');
  var dragGhostEl = document.getElementById('drag-ghost');
  var dragGhostImg = document.getElementById('drag-ghost-img');
  var toastEl = document.getElementById('toast');
  var photoInputEl = document.getElementById('photo-input');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.hidden = true;
    }, 2200);
  }

  function getPlacedItems() {
    if (!state.roomsData[state.currentRoomId]) {
      state.roomsData[state.currentRoomId] = [];
    }
    return state.roomsData[state.currentRoomId];
  }

  function computeHealingScore() {
    var items = getPlacedItems();
    var total = 0;
    var unique = {};
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var meta = Catalog.getStickerById(item.stickerId);
      var base = meta ? meta.value : 28;
      if (meta && meta.isLight && item.lit) base += 12;
      total += base;
      unique[item.stickerId] = true;
    }
    var colCount = Object.keys(state.collection).length;
    return total + Object.keys(unique).length * 8 + colCount * 10;
  }

  function scheduleSave() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(function () {
      XhsBridge.saveState(STORAGE_KEY, state);
    }, 300);

    if (rankSubmitTimer) window.clearTimeout(rankSubmitTimer);
    rankSubmitTimer = window.setTimeout(function () {
      XhsBridge.submitHealingScore(computeHealingScore());
    }, 2000);
  }

  function renderHud() {
    coinCountEl.textContent = String(state.coins);
    healingScoreEl.textContent = String(computeHealingScore());
    roomNameLabelEl.textContent = Catalog.getRoomById(state.currentRoomId).name;
    btnSound.textContent = state.muted ? '🔇' : '🔊';
    btnSnap.classList.toggle('active', !!state.snapEnabled);
    btnSnap.setAttribute('aria-pressed', state.snapEnabled ? 'true' : 'false');

    var moodBtns = document.querySelectorAll('.mood-chip');
    for (var i = 0; i < moodBtns.length; i += 1) {
      moodBtns[i].classList.toggle('active', moodBtns[i].getAttribute('data-mood') === state.mood);
    }
  }

  function findStickerDisplayName(stickerId) {
    if (state.customPhotos[stickerId]) return '拍立得照片';
    var meta = Catalog.getStickerById(stickerId);
    return meta ? meta.name : '贴纸';
  }

  function updateToolbar() {
    var items = getPlacedItems();
    var selected = null;
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].uid === selectedUid) {
        selected = items[i];
        break;
      }
    }
    if (!selected) {
      toolbarEl.hidden = true;
      return;
    }
    toolbarNameEl.textContent = findStickerDisplayName(selected.stickerId);
    var meta = Catalog.getStickerById(selected.stickerId);
    tbLightBtn.hidden = !(meta && meta.isLight);
    if (meta && meta.isLight) {
      tbLightBtn.textContent = selected.lit ? '💡 关灯' : '💡 开灯';
    }
    toolbarEl.hidden = false;
  }

  function renderTray() {
    trayEl.textContent = '';
    var keys = Object.keys(state.inventory);
    var visibleIds = keys.filter(function (id) {
      if ((state.inventory[id] || 0) <= 0) return false;
      if (activeCategory === 'all') return true;
      if (state.customPhotos[id]) return activeCategory === 'decor';
      var meta = Catalog.getStickerById(id);
      return meta && meta.category === activeCategory;
    });

    if (!visibleIds.length) {
      var empty = document.createElement('div');
      empty.className = 'tray-empty';
      empty.textContent = '当前分类没有可用贴纸，去撕盲袋或点「照片贴纸」加新图吧~';
      trayEl.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    for (var i = 0; i < visibleIds.length; i += 1) {
      var sid = visibleIds[i];
      var count = state.inventory[sid];
      var meta = Catalog.getStickerById(sid);
      var rarity = meta ? meta.rarity : 'common';

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'sticker-card rarity-' + rarity;
      card.setAttribute('data-sticker-id', sid);

      if (rarity === 'holo') {
        var hTag = document.createElement('span');
        hTag.className = 'sticker-holo-tag';
        hTag.textContent = '✨';
        card.appendChild(hTag);
      }

      var img = document.createElement('img');
      img.className = 'sticker-thumb';
      img.alt = findStickerDisplayName(sid);
      img.src = RendererMod.getStickerThumb(sid, state.customPhotos);
      card.appendChild(img);

      var nameEl = document.createElement('span');
      nameEl.className = 'sticker-label';
      nameEl.textContent = findStickerDisplayName(sid);
      card.appendChild(nameEl);

      var qty = document.createElement('span');
      qty.className = 'sticker-qty';
      qty.textContent = '×' + count;
      card.appendChild(qty);

      frag.appendChild(card);
    }
    trayEl.appendChild(frag);
  }

  function applySoftSnap(rx, ry) {
    var clampedX = Math.max(105, Math.min(495, rx));
    var clampedY = Math.max(135, Math.min(458, ry));
    if (!state.snapEnabled) {
      return { x: clampedX, y: clampedY, snapped: false };
    }
    var room = Catalog.getRoomById(state.currentRoomId);
    var best = null;
    var bestDist = 42;
    for (var i = 0; i < room.anchors.length; i += 1) {
      var a = room.anchors[i];
      var dist = Math.hypot(clampedX - a.x, clampedY - a.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }
    if (best) {
      return { x: best.x, y: best.y, snapped: true };
    }
    return { x: clampedX, y: clampedY, snapped: false };
  }

  function pickAutoSpot() {
    var room = Catalog.getRoomById(state.currentRoomId);
    var items = getPlacedItems();
    for (var i = 0; i < room.anchors.length; i += 1) {
      var a = room.anchors[i];
      var occupied = items.some(function (it) {
        return Math.hypot(it.x - a.x, it.y - a.y) < 36;
      });
      if (!occupied) {
        return { x: a.x, y: a.y };
      }
    }
    return {
      x: 240 + Math.random() * 120,
      y: 280 + Math.random() * 110
    };
  }

  function placeStickerFromTray(stickerId, roomX, roomY) {
    var qty = state.inventory[stickerId] || 0;
    if (qty <= 0) return null;

    state.inventory[stickerId] = qty - 1;
    if (state.inventory[stickerId] <= 0) {
      delete state.inventory[stickerId];
    }

    var meta = Catalog.getStickerById(stickerId);
    var pos = (typeof roomX === 'number' && typeof roomY === 'number')
      ? applySoftSnap(roomX, roomY)
      : pickAutoSpot();

    var uid = 's_' + (nextUidCounter += 1) + '_' + Date.now();
    var placed = {
      uid: uid,
      stickerId: stickerId,
      x: pos.x,
      y: pos.y,
      scale: meta ? meta.defaultScale : 0.85,
      flip: false,
      lit: !!(meta && meta.isLight),
      popAnim: 1
    };

    getPlacedItems().push(placed);
    selectedUid = uid;
    Audio.stick();
    XhsBridge.haptic('medium');
    renderer.spawnBurst(pos.x, pos.y);
    renderTray();
    renderHud();
    updateToolbar();
    scheduleSave();
    return placed;
  }

  // 渲染状态适配器
  var dragState = {
    mode: 'none', // 'none' | 'tray-pending' | 'tray-drag' | 'canvas-drag'
    stickerId: '',
    uid: '',
    startX: 0,
    startY: 0,
    lastX: 0,
    offsetX: 0,
    offsetY: 0,
    tilt: 0
  };

  function getRenderState() {
    return {
      roomId: state.currentRoomId,
      mood: state.mood,
      snapEnabled: state.snapEnabled,
      placedItems: getPlacedItems(),
      selectedUid: selectedUid,
      draggingUid: dragState.mode === 'canvas-drag' ? dragState.uid : '',
      isDragging: dragState.mode === 'canvas-drag' || dragState.mode === 'tray-drag',
      dragTilt: dragState.tilt,
      customPhotos: state.customPhotos
    };
  }

  // 托盘手势：向上拖无缝“撕起”贴纸到画布；轻点直接自动贴进房间
  trayEl.addEventListener('pointerdown', function (e) {
    var card = e.target.closest ? e.target.closest('.sticker-card') : null;
    if (!card) return;
    Audio.unlock();
    var sid = card.getAttribute('data-sticker-id');
    if (!sid) return;
    dragState.mode = 'tray-pending';
    dragState.stickerId = sid;
    dragState.startX = e.clientX;
    dragState.startY = e.clientY;
    dragState.lastX = e.clientX;
  });

  window.addEventListener('pointermove', function (e) {
    if (dragState.mode === 'tray-pending') {
      var dx = e.clientX - dragState.startX;
      var dy = e.clientY - dragState.startY;
      if (dy < -12 && Math.abs(dy) > Math.abs(dx)) {
        dragState.mode = 'tray-drag';
        Audio.peel();
        XhsBridge.haptic('light');
        dragGhostImg.src = RendererMod.getStickerThumb(dragState.stickerId, state.customPhotos);
        dragGhostEl.style.left = e.clientX + 'px';
        dragGhostEl.style.top = e.clientY + 'px';
        dragGhostEl.hidden = false;
      } else if (Math.abs(dx) > 16) {
        dragState.mode = 'none';
      }
      return;
    }

    if (dragState.mode === 'tray-drag') {
      var vx = Math.max(-18, Math.min(18, e.clientX - dragState.lastX));
      dragState.lastX = e.clientX;
      dragGhostEl.style.left = e.clientX + 'px';
      dragGhostEl.style.top = e.clientY + 'px';
      dragGhostEl.style.transform = 'scale(1.14) rotate(' + (vx * 0.45).toFixed(1) + 'deg)';
      return;
    }

    if (dragState.mode === 'canvas-drag') {
      var pt = renderer.screenToRoom(e.clientX, e.clientY);
      var items = getPlacedItems();
      for (var i = 0; i < items.length; i += 1) {
        if (items[i].uid === dragState.uid) {
          items[i].x = Math.max(95, Math.min(505, pt.x + dragState.offsetX));
          items[i].y = Math.max(115, Math.min(465, pt.y + dragState.offsetY));
          break;
        }
      }
      var dx2 = Math.max(-20, Math.min(20, e.clientX - dragState.lastX));
      dragState.lastX = e.clientX;
      dragState.tilt = dx2 * 0.012;
    }
  });

  window.addEventListener('pointerup', function (e) {
    if (dragState.mode === 'tray-pending') {
      var dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      var sid = dragState.stickerId;
      dragState.mode = 'none';
      if (dist < 10 && sid) {
        placeStickerFromTray(sid);
      }
      return;
    }

    if (dragState.mode === 'tray-drag') {
      dragGhostEl.hidden = true;
      var dropPt = renderer.screenToRoom(e.clientX, e.clientY);
      var sid2 = dragState.stickerId;
      dragState.mode = 'none';
      if (dropPt.inside) {
        placeStickerFromTray(sid2, dropPt.x, dropPt.y);
      } else {
        showToast('已把贴纸放回贴纸本');
      }
      return;
    }

    if (dragState.mode === 'canvas-drag') {
      var uid = dragState.uid;
      dragState.mode = 'none';
      dragState.tilt = 0;
      var items = getPlacedItems();
      for (var i = 0; i < items.length; i += 1) {
        if (items[i].uid === uid) {
          var snapped = applySoftSnap(items[i].x, items[i].y);
          items[i].x = snapped.x;
          items[i].y = snapped.y;
          items[i].popAnim = 1;
          Audio.stick();
          XhsBridge.haptic('light');
          renderer.spawnBurst(snapped.x, snapped.y);
          break;
        }
      }
      scheduleSave();
    }
  });

  window.addEventListener('pointercancel', function () {
    dragGhostEl.hidden = true;
    dragState.mode = 'none';
    dragState.tilt = 0;
  });

  // 画布内点击与拖动已贴贴纸
  canvasEl.addEventListener('pointerdown', function (e) {
    Audio.unlock();
    var pt = renderer.screenToRoom(e.clientX, e.clientY);
    var items = getPlacedItems();
    var hit = renderer.hitTest(pt.x, pt.y, items);
    if (!hit) {
      selectedUid = null;
      updateToolbar();
      return;
    }
    selectedUid = hit.uid;
    updateToolbar();
    dragState.mode = 'canvas-drag';
    dragState.uid = hit.uid;
    dragState.lastX = e.clientX;
    dragState.offsetX = hit.x - pt.x;
    dragState.offsetY = hit.y - pt.y;
    Audio.peel();
  });

  // 选中工具条操作
  toolbarEl.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.tb-btn') : null;
    if (!btn || !selectedUid) return;
    Audio.unlock();
    var action = btn.getAttribute('data-action');
    var items = getPlacedItems();
    var idx = -1;
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].uid === selectedUid) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;
    var item = items[idx];

    if (action === 'flip') {
      item.flip = !item.flip;
      Audio.uiTap();
    } else if (action === 'scale-down') {
      item.scale = Math.max(0.45, Number((item.scale - 0.12).toFixed(2)));
      Audio.uiTap();
    } else if (action === 'scale-up') {
      item.scale = Math.min(1.85, Number((item.scale + 0.12).toFixed(2)));
      Audio.uiTap();
    } else if (action === 'front' && idx < items.length - 1) {
      items.splice(idx, 1);
      items.splice(idx + 1, 0, item);
      Audio.uiTap();
    } else if (action === 'back' && idx > 0) {
      items.splice(idx, 1);
      items.splice(idx - 1, 0, item);
      Audio.uiTap();
    } else if (action === 'toggle-light') {
      item.lit = !item.lit;
      Audio.lamp(item.lit);
      XhsBridge.haptic('light');
      updateToolbar();
    } else if (action === 'remove') {
      items.splice(idx, 1);
      state.inventory[item.stickerId] = (state.inventory[item.stickerId] || 0) + 1;
      selectedUid = null;
      Audio.peel();
      updateToolbar();
      renderTray();
    }
    renderHud();
    scheduleSave();
  });

  // 顶部与舞台按钮
  btnSound.addEventListener('click', function () {
    Audio.unlock();
    state.muted = !state.muted;
    Audio.setMuted(state.muted);
    if (!state.muted) Audio.uiTap();
    renderHud();
    scheduleSave();
  });

  btnSnap.addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    state.snapEnabled = !state.snapEnabled;
    renderHud();
    showToast(state.snapEnabled ? '已开启轻吸附推荐点' : '已切换为完全自由摆放');
    scheduleSave();
  });

  btnAllLights.addEventListener('click', function () {
    Audio.unlock();
    var items = getPlacedItems();
    var lights = items.filter(function (it) {
      var meta = Catalog.getStickerById(it.stickerId);
      return meta && meta.isLight;
    });
    if (!lights.length) {
      showToast('房间里还没有贴灯饰贴纸哦');
      return;
    }
    var anyOff = lights.some(function (it) { return !it.lit; });
    for (var i = 0; i < lights.length; i += 1) {
      lights[i].lit = anyOff;
    }
    Audio.lamp(anyOff);
    XhsBridge.haptic('light');
    updateToolbar();
    renderHud();
    scheduleSave();
    showToast(anyOff ? '已点亮全屋暖灯' : '已关闭全屋灯光');
  });

  document.querySelector('.stage-float-left').addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.mood-chip') : null;
    if (!btn) return;
    Audio.unlock();
    Audio.uiTap();
    state.mood = btn.getAttribute('data-mood') || 'afternoon';
    renderHud();
    scheduleSave();
  });

  document.getElementById('category-tabs').addEventListener('click', function (e) {
    var tab = e.target.closest ? e.target.closest('.cat-tab') : null;
    if (!tab) return;
    Audio.unlock();
    Audio.uiTap();
    activeCategory = tab.getAttribute('data-cat') || 'all';
    var tabs = document.querySelectorAll('.cat-tab');
    for (var i = 0; i < tabs.length; i += 1) {
      tabs[i].classList.toggle('active', tabs[i] === tab);
    }
    renderTray();
  });

  // 照片拍立得贴纸
  document.getElementById('btn-photo-sticker').addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    photoInputEl.value = '';
    photoInputEl.click();
  });

  photoInputEl.addEventListener('change', function () {
    var file = photoInputEl.files && photoInputEl.files[0];
    if (!file) return;
    RendererMod.createPhotoStickerData(file, function (dataUrl) {
      if (!dataUrl) {
        showToast('图片读取失败，请换一张图片试试');
        return;
      }
      var customKeys = Object.keys(state.customPhotos);
      if (customKeys.length >= 6) {
        showToast('最多保留 6 张自定义照片贴纸，请先体验现有照片哦');
        return;
      }
      var cid = 'photo_' + Date.now();
      state.customPhotos[cid] = dataUrl;
      state.inventory[cid] = 1;
      RendererMod.warmCustomSprite(cid, dataUrl, function () {
        renderTray();
      });
      placeStickerFromTray(cid);
      showToast('已把你的照片裁成白边拍立得贴进小屋！');
    });
  });

  // 弹窗管理
  function openModal(id) {
    document.getElementById(id).hidden = false;
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
    if (id === 'modal-minigame' && minigameCtrl) {
      minigameCtrl.forceStop();
    }
  }

  var closeBtns = document.querySelectorAll('.modal-close');
  for (var cb = 0; cb < closeBtns.length; cb += 1) {
    closeBtns[cb].addEventListener('click', function () {
      Audio.uiTap();
      closeModal(this.getAttribute('data-close'));
    });
  }

  var backdrops = document.querySelectorAll('.modal-backdrop');
  for (var mb = 0; mb < backdrops.length; mb += 1) {
    backdrops[mb].addEventListener('click', function (e) {
      if (e.target === this) {
        Audio.uiTap();
        closeModal(this.id);
      }
    });
  }

  // 1. 房间主题切换弹窗
  function renderRoomsModal() {
    var listEl = document.getElementById('room-list');
    listEl.textContent = '';
    for (var i = 0; i < Catalog.ROOMS.length; i += 1) {
      var room = Catalog.ROOMS[i];
      var unlocked = !!state.unlockedRooms[room.id];
      var isCurrent = state.currentRoomId === room.id;

      var row = document.createElement('div');
      row.className = 'room-item' + (isCurrent ? ' active' : '');

      var info = document.createElement('div');
      info.className = 'room-item-info';
      var title = document.createElement('div');
      title.className = 'room-item-title';
      title.textContent = room.name;
      var desc = document.createElement('div');
      desc.className = 'room-item-desc';
      desc.textContent = room.desc;
      info.appendChild(title);
      info.appendChild(desc);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'act-btn ' + (isCurrent ? '' : (unlocked ? 'act-mint' : 'act-primary'));
      btn.style.flex = '0 0 auto';
      if (isCurrent) {
        btn.textContent = '装修中';
        btn.disabled = true;
      } else if (unlocked) {
        btn.textContent = '进入装修';
      } else {
        btn.textContent = '解锁 · ' + room.unlockCost + ' 币';
      }

      btn.setAttribute('data-room-id', room.id);
      row.appendChild(info);
      row.appendChild(btn);
      listEl.appendChild(row);
    }
  }

  document.getElementById('btn-room-switch').addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    renderRoomsModal();
    openModal('modal-rooms');
  });

  document.getElementById('room-list').addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button[data-room-id]') : null;
    if (!btn) return;
    var rid = btn.getAttribute('data-room-id');
    var room = Catalog.getRoomById(rid);
    if (!state.unlockedRooms[rid]) {
      if (state.coins < room.unlockCost) {
        showToast('金币不够啦，去捏气泡膜赚一点再来解锁！');
        return;
      }
      state.coins -= room.unlockCost;
      state.unlockedRooms[rid] = true;
      Audio.rareReveal();
      XhsBridge.haptic('medium');
      showToast('解锁新小屋：' + room.name);
    } else {
      Audio.uiTap();
    }
    state.currentRoomId = rid;
    selectedUid = null;
    updateToolbar();
    renderHud();
    scheduleSave();
    closeModal('modal-rooms');
  });

  // 2. 撕盲袋交互
  var bagStageEl = document.getElementById('bag-stage');
  var bagResultsEl = document.getElementById('bag-results');
  var bagResultGridEl = document.getElementById('bag-result-grid');
  var bagPouchEl = document.getElementById('bag-pouch');
  var bagPouchTitleEl = document.getElementById('bag-pouch-title');
  var tearStripEl = document.getElementById('bag-tear-strip');
  var tearProgressEl = document.getElementById('bag-tear-progress');
  var tearDragging = false;
  var tearStartX = 0;

  function syncBagUi() {
    var titles = {
      sunset_bedroom: '落日奶油卧室盲袋',
      rainy_bakery: '雨夜甜品面包房盲袋',
      all: '双主题混装惊喜盲袋'
    };
    bagPouchTitleEl.textContent = titles[activeBagPool] || '贴纸盲袋';
    var poolBtns = document.querySelectorAll('.bag-pool-btn');
    for (var i = 0; i < poolBtns.length; i += 1) {
      poolBtns[i].classList.toggle('active', poolBtns[i].getAttribute('data-pool') === activeBagPool);
    }
  }

  function resetBagStage() {
    bagStageEl.hidden = false;
    bagResultsEl.hidden = true;
    tearProgressEl.style.width = '0%';
    bagPouchEl.classList.remove('ripping');
    syncBagUi();
  }

  function executePull(bagCount, cost) {
    Audio.unlock();
    if (state.coins < cost) {
      showToast('金币不足（需要 ' + cost + ' 币），去捏气泡膜赚一点吧~');
      return;
    }
    state.coins -= cost;
    var stickerCount = bagCount * 3;
    var pulled = Catalog.rollBlindBag(activeBagPool, stickerCount, bagCount >= 5);
    var hasHolo = false;

    bagResultGridEl.textContent = '';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < pulled.length; i += 1) {
      var st = pulled[i];
      var isNew = !state.collection[st.id];
      state.collection[st.id] = true;
      state.inventory[st.id] = (state.inventory[st.id] || 0) + 1;
      if (st.rarity === 'holo') hasHolo = true;

      var card = document.createElement('div');
      card.className = 'reveal-card rarity-' + st.rarity;
      card.style.animationDelay = (i * 0.04) + 's';

      if (st.rarity === 'holo') {
        var b = document.createElement('span');
        b.className = 'reveal-badge reveal-badge-holo';
        b.textContent = '✨隐藏';
        card.appendChild(b);
      } else if (isNew) {
        var bn = document.createElement('span');
        bn.className = 'reveal-badge';
        bn.textContent = 'NEW';
        card.appendChild(bn);
      }

      var img = document.createElement('img');
      img.alt = st.name;
      img.src = RendererMod.getStickerThumb(st.id, state.customPhotos);
      card.appendChild(img);

      var nm = document.createElement('span');
      nm.className = 'reveal-name';
      nm.textContent = st.name;
      card.appendChild(nm);
      frag.appendChild(card);
    }
    bagResultGridEl.appendChild(frag);
    bagStageEl.hidden = true;
    bagResultsEl.hidden = false;

    if (hasHolo) {
      Audio.rareReveal();
      XhsBridge.haptic('heavy');
    } else {
      Audio.ripBag();
      XhsBridge.haptic('medium');
    }

    renderHud();
    renderTray();
    scheduleSave();
  }

  tearStripEl.addEventListener('pointerdown', function (e) {
    Audio.unlock();
    tearDragging = true;
    tearStartX = e.clientX;
    bagPouchEl.classList.add('ripping');
  });

  window.addEventListener('pointermove', function (e) {
    if (!tearDragging) return;
    var pct = Math.max(0, Math.min(100, ((e.clientX - tearStartX) / 140) * 100));
    tearProgressEl.style.width = pct.toFixed(0) + '%';
    if (pct >= 96) {
      tearDragging = false;
      executePull(1, BAG_SINGLE_COST);
    }
  });

  window.addEventListener('pointerup', function () {
    if (!tearDragging) return;
    tearDragging = false;
    tearProgressEl.style.width = '0%';
    bagPouchEl.classList.remove('ripping');
  });

  document.querySelector('.bag-pool-tabs').addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.bag-pool-btn') : null;
    if (!btn) return;
    Audio.uiTap();
    activeBagPool = btn.getAttribute('data-pool') || 'sunset_bedroom';
    syncBagUi();
  });

  document.getElementById('btn-open-bag').addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    resetBagStage();
    openModal('modal-blindbag');
  });

  document.getElementById('btn-pull-1').addEventListener('click', function () {
    executePull(1, BAG_SINGLE_COST);
  });

  document.getElementById('btn-pull-5').addEventListener('click', function () {
    executePull(5, BAG_FIVE_COST);
  });

  document.getElementById('btn-bag-again').addEventListener('click', function () {
    Audio.uiTap();
    resetBagStage();
  });

  document.getElementById('btn-bag-done').addEventListener('click', function () {
    Audio.uiTap();
    closeModal('modal-blindbag');
  });

  // 3. 捏气泡膜副玩法
  minigameCtrl = MinigameMod.create({
    onFinish: function (summary) {
      state.coins += summary.coins;
      if (summary.bonusStickers > 0) {
        var bonus = Catalog.rollBlindBag(state.currentRoomId, summary.bonusStickers, false);
        for (var i = 0; i < bonus.length; i += 1) {
          var st = bonus[i];
          state.collection[st.id] = true;
          state.inventory[st.id] = (state.inventory[st.id] || 0) + 1;
        }
      }
      renderHud();
      renderTray();
      scheduleSave();
    },
    onGoToBag: function () {
      closeModal('modal-minigame');
      resetBagStage();
      openModal('modal-blindbag');
    }
  });

  document.getElementById('btn-open-bubble').addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    minigameCtrl.openReset();
    openModal('modal-minigame');
  });

  // 4. 图鉴弹窗
  function renderAlbum() {
    var grid = document.getElementById('album-grid');
    var prog = document.getElementById('album-progress');
    var total = Catalog.STICKERS.length;
    var owned = 0;
    for (var c = 0; c < total; c += 1) {
      if (state.collection[Catalog.STICKERS[c].id]) owned += 1;
    }
    prog.textContent = owned + ' / ' + total;

    var list = Catalog.STICKERS.filter(function (st) {
      if (activeAlbumFilter === 'all') return true;
      if (activeAlbumFilter === 'holo') return st.rarity === 'holo';
      return st.roomTheme === activeAlbumFilter;
    });

    grid.textContent = '';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < list.length; i += 1) {
      var s = list[i];
      var unlocked = !!state.collection[s.id];
      var card = document.createElement('div');
      card.className = 'album-item' + (unlocked ? '' : ' locked');

      if (unlocked) {
        var img = document.createElement('img');
        img.alt = s.name;
        img.src = RendererMod.getStickerThumb(s.id, state.customPhotos);
        card.appendChild(img);
      } else {
        var q = document.createElement('div');
        q.className = 'album-q';
        q.textContent = '?';
        card.appendChild(q);
      }

      var nm = document.createElement('span');
      nm.className = 'album-name';
      nm.textContent = unlocked ? s.name : '未收集';
      card.appendChild(nm);

      var rar = document.createElement('span');
      rar.className = 'album-rarity';
      rar.textContent = s.rarity === 'holo' ? '✨ 隐藏款' : (s.rarity === 'fine' ? '★ 精巧' : '普通款');
      card.appendChild(rar);
      frag.appendChild(card);
    }
    grid.appendChild(frag);
  }

  document.getElementById('btn-open-album').addEventListener('click', function () {
    Audio.unlock();
    Audio.uiTap();
    renderAlbum();
    openModal('modal-album');
  });

  document.getElementById('modal-album').addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.album-filter-btn') : null;
    if (!btn) return;
    Audio.uiTap();
    activeAlbumFilter = btn.getAttribute('data-filter') || 'all';
    var btns = document.querySelectorAll('.album-filter-btn');
    for (var i = 0; i < btns.length; i += 1) {
      btns[i].classList.toggle('active', btns[i] === btn);
    }
    renderAlbum();
  });

  // 5. 手帐明信片出图弹窗
  var postcardImgEl = document.getElementById('postcard-img');
  var postcardTitleInput = document.getElementById('postcard-title-input');
  var btnSharePoster = document.getElementById('btn-share-poster');

  function refreshPostcard() {
    currentPostcardUrl = renderer.renderPostcardDataUrl(
      getRenderState(),
      postcardTitleInput.value.trim() || '今日份治愈小窝',
      computeHealingScore()
    );
    postcardImgEl.src = currentPostcardUrl;
  }

  document.getElementById('btn-open-postcard').addEventListener('click', async function () {
    Audio.unlock();
    Audio.uiTap();
    refreshPostcard();
    btnSharePoster.hidden = !(await XhsBridge.canShareImage());
    openModal('modal-postcard');
  });

  document.getElementById('btn-regen-postcard').addEventListener('click', function () {
    Audio.uiTap();
    refreshPostcard();
  });

  document.getElementById('btn-save-album').addEventListener('click', async function () {
    Audio.uiTap();
    var res = await XhsBridge.savePoster(currentPostcardUrl);
    showToast(res.message);
  });

  document.getElementById('btn-post-note').addEventListener('click', async function () {
    Audio.uiTap();
    var title = postcardTitleInput.value.trim() || '我的掌心贴纸小屋';
    var body = '亲手用贴纸拼了一间「' + Catalog.getRoomById(state.currentRoomId).name + '」，治愈值 ' + computeHealingScore() + '！';
    var res = await XhsBridge.postPosterNote(currentPostcardUrl, title, body);
    showToast(res.message);
  });

  document.getElementById('btn-post-comment').addEventListener('click', async function () {
    Audio.uiTap();
    var snap = { room: state.currentRoomId, mood: state.mood, score: computeHealingScore() };
    var res = await XhsBridge.postCommentSnapshot(
      currentPostcardUrl,
      '交作业！我的「' + Catalog.getRoomById(state.currentRoomId).name + '」治愈值 ' + computeHealingScore() + ' ✨',
      snap
    );
    showToast(res.message);
  });

  btnSharePoster.addEventListener('click', async function () {
    Audio.uiTap();
    var res = await XhsBridge.sharePoster(currentPostcardUrl);
    showToast(res.message);
  });

  // 6. 可选排行榜
  btnRank.addEventListener('click', async function () {
    Audio.uiTap();
    var myBox = document.getElementById('rank-my-box');
    var listBox = document.getElementById('rank-list-box');
    myBox.textContent = '正在加载治愈榜…';
    listBox.textContent = '';
    openModal('modal-rank');

    var res = await XhsBridge.fetchRankData();
    if (!res.available) {
      btnRank.hidden = true;
      closeModal('modal-rank');
      showToast('当前环境暂未开放排行榜');
      return;
    }
    if (res.error) {
      myBox.textContent = '榜单暂时忙线中，请稍后再试';
      return;
    }
    var my = res.my;
    if (my && my.status === 'EXACT') {
      myBox.textContent = '我的排名：第 ' + my.rank + ' 名 · 治愈值 ' + my.score;
    } else if (my && my.status === 'OVER_LIMIT') {
      myBox.textContent = '我的排名：500+ 名 · 继续贴小屋冲榜吧！';
    } else {
      myBox.textContent = '我的排名：暂无上榜成绩';
    }

    if (!res.list || !res.list.length) {
      listBox.textContent = '榜单还没有小伙伴上榜，快来抢第一名！';
      return;
    }
    var frag = document.createDocumentFragment();
    for (var i = 0; i < res.list.length; i += 1) {
      var item = res.list[i];
      var row = document.createElement('div');
      row.className = 'rank-row';
      var left = document.createElement('span');
      left.textContent = '#' + item.rank + '  ' + (item.nickname || '匿名小红薯');
      var right = document.createElement('strong');
      right.textContent = String(item.score);
      row.appendChild(left);
      row.appendChild(right);
      frag.appendChild(row);
    }
    listBox.appendChild(frag);
  });

  // 分阶段启动
  async function boot() {
    try {
      startupStatusEl.textContent = '正在初始化手帐桌面…';
      await XhsBridge.initWindowLayout();

      var saved = await XhsBridge.loadState(STORAGE_KEY);
      if (saved && typeof saved === 'object') {
        state = Object.assign({}, state, saved);
        if (!state.unlockedRooms) state.unlockedRooms = { sunset_bedroom: true };
        if (!state.roomsData) state.roomsData = { sunset_bedroom: [], rainy_bakery: [] };
        if (!state.inventory) state.inventory = {};
        if (!state.collection) state.collection = {};
        if (!state.customPhotos) state.customPhotos = {};
      }

      var snap = await XhsBridge.getInitialSnapshot();
      if (snap && snap.room && state.unlockedRooms[snap.room]) {
        state.currentRoomId = snap.room;
      }
      if (snap && snap.mood) {
        state.mood = snap.mood;
      }

      Object.keys(state.customPhotos).forEach(function (cid) {
        RendererMod.warmCustomSprite(cid, state.customPhotos[cid], renderTray);
      });

      Audio.setMuted(state.muted);
      renderHud();
      renderTray();
      updateToolbar();

      window.addEventListener('resize', function () {
        renderer.resize();
      });
      renderer.start(getRenderState);

      XhsBridge.isRankSupported().then(function (ok) {
        btnRank.hidden = !ok;
      });

      startupStatusEl.textContent = '拖起底部贴纸放进小屋，或轻点直接开贴 ✨';
      window.setTimeout(function () {
        startupStatusEl.hidden = true;
      }, 4200);
    } catch (err) {
      startupStatusEl.textContent = '手帐加载遇阻，请点下方重试';
      retryBootBtn.hidden = false;
    }
  }

  retryBootBtn.addEventListener('click', function () {
    retryBootBtn.hidden = true;
    boot();
  });

  boot();
}());
