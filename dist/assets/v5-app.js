(function () {
  'use strict';

  var STORAGE_KEY = 'iso_home_v5';
  var IsoHome = window.IsoHome || {};
  var Bridge = (window.StickerRoom && window.StickerRoom.XhsBridge) || null;
  var Cat = IsoHome.Catalog;
  var Model = IsoHome.Model;
  var AudioMgr = IsoHome.Audio;

  var canvas = document.getElementById('iso-canvas');
  var studio = document.getElementById('studio');
  var startupEl = document.getElementById('startup');
  var startupMsg = document.getElementById('startup-message');
  var toastEl = document.getElementById('toast');
  var roomTitleEl = document.getElementById('room-title');
  var roomSubEl = document.getElementById('room-sub');
  var selectionBar = document.getElementById('selection-bar');
  var selectionNameEl = document.getElementById('sel-name');
  var btnRotate = document.getElementById('sel-rotate');
  var btnToggle = document.getElementById('sel-toggle');
  var btnPack = document.getElementById('sel-pack');
  var btnDone = document.getElementById('sel-done');
  var btnSound = document.getElementById('btn-sound');
  var btnPure = document.getElementById('btn-pure');
  var btnExitPure = document.getElementById('btn-exit-pure');
  var sheetBackdrop = document.getElementById('sheet-backdrop');
  var sheetTitleEl = document.getElementById('sheet-title');
  var sheetBodyEl = document.getElementById('sheet-body');
  var sheetCloseBtn = document.getElementById('sheet-close');
  var photoFileInput = document.getElementById('photo-file-input');
  var badgeBoxesEl = document.getElementById('badge-boxes');
  var badgeMomentsEl = document.getElementById('badge-moments');

  var state = Model.createDefaultState();
  var renderer = null;
  var selectedUid = null;
  var activeSheet = null;
  var pureMode = false;
  var toastTimer = null;
  var saveTimer = null;
  var catTimer = null;

  var pointers = {};
  var pinchStartDist = 0;
  var pinchStartZoom = 1;
  var dragCtx = null;

  function showToast(msg, durationMs) {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, durationMs || 2400);
  }

  function scheduleSave() {
    if (!Bridge || typeof Bridge.saveState !== 'function') return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      Bridge.saveState(STORAGE_KEY, state);
    }, 350);
  }

  function syncAmbientAudio() {
    if (!AudioMgr) return;
    var hasPlayingVinyl = false;
    for (var i = 0; i < state.items.length; i += 1) {
      if (state.items[i].catalogId === 'vinyl_player' && state.items[i].playing) {
        hasPlayingVinyl = true;
        break;
      }
    }
    AudioMgr.setRainAmbient(state.mood === 'rain');
    AudioMgr.setVinylPlaying(hasPlayingVinyl);
  }

  function getRemainingBoxCount() {
    var total = 0;
    for (var i = 0; i < state.items.length; i += 1) {
      var it = state.items[i];
      if (it.catalogId === 'cardboard_box' && Array.isArray(it.boxItems)) {
        total += it.boxItems.length;
      }
    }
    return total;
  }

  function updateHud() {
    if (roomTitleEl) roomTitleEl.textContent = state.roomName || '奶油微缩家';
    var boxLeft = getRemainingBoxCount();
    var bagCount = (state.bag || []).length;
    if (roomSubEl) {
      if (boxLeft > 0) {
        roomSubEl.textContent = '待拆快递 ' + boxLeft + ' 件 · 点击纸箱拆包';
      } else {
        roomSubEl.textContent = '已拆完所有快递 · 自由布置小家';
      }
    }

    if (badgeBoxesEl) {
      var countText = boxLeft > 0 ? String(boxLeft) : (bagCount > 0 ? String(bagCount) : '');
      badgeBoxesEl.textContent = countText;
      badgeBoxesEl.hidden = !countText;
    }

    if (badgeMomentsEl) {
      badgeMomentsEl.textContent = (state.unlockedMoments || []).length + '/' + Cat.MOMENTS.length;
    }

    var moodButtons = document.querySelectorAll('[data-mood]');
    for (var m = 0; m < moodButtons.length; m += 1) {
      var btn = moodButtons[m];
      if (btn.getAttribute('data-mood') === state.mood) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }

    if (state.mood === 'rain' || state.mood === 'night') {
      document.body.classList.add('dark-mood');
    } else {
      document.body.classList.remove('dark-mood');
    }

    updateSelectionBar();
  }

  function updateSelectionBar() {
    if (!selectionBar) return;
    if (!selectedUid || pureMode) {
      selectionBar.hidden = true;
      return;
    }
    var item = Model.findItemByUid(state, selectedUid);
    if (!item) {
      selectedUid = null;
      selectionBar.hidden = true;
      return;
    }
    var meta = Model.getItemMeta(item.catalogId);
    if (!meta) {
      selectionBar.hidden = true;
      return;
    }

    selectionBar.hidden = false;
    selectionNameEl.textContent = meta.name;
    btnRotate.hidden = !meta.rotatable;
    btnPack.hidden = meta.layer === 'box';

    if (meta.interaction === 'lamp') {
      btnToggle.hidden = false;
      btnToggle.textContent = item.lit ? '关灯' : '开灯';
    } else if (meta.interaction === 'vinyl') {
      btnToggle.hidden = false;
      btnToggle.textContent = item.playing ? '暂停唱片' : '放黑胶';
    } else {
      btnToggle.hidden = true;
    }
  }

  function selectItem(uid) {
    selectedUid = uid || null;
    if (renderer) renderer.setSelectedUid(selectedUid);
    updateSelectionBar();
  }

  function checkMomentsAndNotify() {
    var newly = Model.evaluateMoments(state);
    if (newly.length > 0) {
      var m = newly[0];
      if (AudioMgr) AudioMgr.momentUnlock();
      if (Bridge && Bridge.haptic) Bridge.haptic('medium');
      if (renderer) renderer.spawnParticles('confetti', 8, 8, 1.8);
      showToast('✨ 解锁瞬间 · 《' + m.title + '》', 3200);
      updateHud();
      scheduleSave();
    }
  }

  function handleBoxTap(boxItem) {
    var res = Model.unpackNextItem(state, boxItem.uid);
    if (!res.ok) return;
    var meta = Model.getItemMeta(res.item.catalogId);
    if (AudioMgr) AudioMgr.boxOpen();
    if (Bridge && Bridge.haptic) Bridge.haptic('light');
    if (renderer) {
      renderer.triggerBounce(res.item.uid);
      renderer.triggerBounce(boxItem.uid);
      if (res.boxCompleted) {
        renderer.spawnParticles('confetti', boxItem.x + 1, boxItem.y + 1, 1.0);
        if (AudioMgr) AudioMgr.boxComplete();
      }
    }

    selectItem(res.item.uid);
    if (res.boxCompleted) {
      showToast('🎉 「' + res.boxTitle + '」拆完啦！把「' + meta.name + '」摆上桌吧', 3000);
    } else {
      showToast('📦 拆出「' + meta.name + '」· 按住可拖到茶几/书桌/窗台', 2600);
    }
    checkMomentsAndNotify();
    updateHud();
    scheduleSave();
  }

  function triggerItemInteraction(item) {
    var meta = Model.getItemMeta(item.catalogId);
    if (!meta) return;
    if (meta.interaction === 'cat') {
      if (AudioMgr) AudioMgr.catPurr();
      if (renderer) {
        renderer.triggerBounce(item.uid);
        renderer.spawnParticles('heart', item.x + 1, item.y + 1, item.z + 0.5);
      }
      showToast('🐾 呼噜噜… 小橘猫眯眼蹭了蹭你', 2000);
    } else if (meta.interaction === 'lamp') {
      item.lit = !item.lit;
      if (AudioMgr) AudioMgr.lampSwitch(item.lit);
      if (renderer) renderer.triggerBounce(item.uid);
      showToast(item.lit ? '💡 点亮了' + meta.name : '🌙 关掉了' + meta.name, 1600);
      checkMomentsAndNotify();
      updateSelectionBar();
      scheduleSave();
    } else if (meta.interaction === 'vinyl') {
      item.playing = !item.playing;
      if (AudioMgr) AudioMgr.uiTap();
      syncAmbientAudio();
      if (renderer) {
        renderer.triggerBounce(item.uid);
        if (item.playing) renderer.spawnParticles('note', item.x + 1, item.y + 1, item.z + 0.6);
      }
      showToast(item.playing ? '🎵 黑胶唱片轻轻转起来了' : '⏸ 黑胶机暂停休息', 1800);
      updateSelectionBar();
      scheduleSave();
    } else if (meta.interaction === 'steam' || meta.interaction === 'sparkle') {
      if (AudioMgr) AudioMgr.place(meta.sound);
      if (renderer) {
        renderer.triggerBounce(item.uid);
        renderer.spawnParticles(meta.interaction === 'steam' ? 'steam' : 'confetti', item.x + 0.5, item.y + 0.5, item.z + 0.45);
      }
    }
  }

  function setMood(mood) {
    if (!Cat.WEATHER_MOODS[mood]) return;
    state.mood = mood;
    if (AudioMgr) AudioMgr.uiTap();
    syncAmbientAudio();
    updateHud();
    scheduleSave();
  }

  function setPureMode(enabled) {
    pureMode = !!enabled;
    if (pureMode) {
      document.body.classList.add('pure-mode');
      selectItem(null);
      closeSheet();
    } else {
      document.body.classList.remove('pure-mode');
    }
    if (btnExitPure) btnExitPure.hidden = !pureMode;
    updateSelectionBar();
  }

  function closeSheet() {
    activeSheet = null;
    if (sheetBackdrop) sheetBackdrop.hidden = true;
  }

  function openSheet(type, title) {
    activeSheet = type;
    sheetTitleEl.textContent = title;
    sheetBackdrop.hidden = false;
    renderSheetContent();
  }

  function renderSheetContent() {
    if (!activeSheet || !sheetBodyEl) return;
    sheetBodyEl.innerHTML = '';

    if (activeSheet === 'boxes') {
      renderBoxesAndBagSheet();
    } else if (activeSheet === 'decor') {
      renderDecorSheet();
    } else if (activeSheet === 'moments') {
      renderMomentsSheet();
    } else if (activeSheet === 'photo') {
      renderPhotoSheet();
    }
  }

  function renderBoxesAndBagSheet() {
    var wrap = document.createElement('div');
    var boxCount = 0;

    for (var i = 0; i < state.items.length; i += 1) {
      var it = state.items[i];
      if (it.catalogId !== 'cardboard_box' || !it.boxItems || !it.boxItems.length) continue;
      boxCount += 1;
      (function (box) {
        var info = Cat.BOX_THEMES[box.boxTheme] || { title: '搬家纸箱' };
        var card = document.createElement('div');
        card.className = 'sheet-card';

        var left = document.createElement('div');
        left.className = 'sheet-card-info';
        var t = document.createElement('strong');
        t.textContent = '📦 ' + info.title;
        var sub = document.createElement('span');
        sub.textContent = '还剩 ' + box.boxItems.length + ' 件微缩摆件待拆';
        left.appendChild(t);
        left.appendChild(sub);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn primary';
        btn.textContent = '拆出 1 件';
        btn.addEventListener('click', function () {
          handleBoxTap(box);
          renderSheetContent();
        });

        card.appendChild(left);
        card.appendChild(btn);
        wrap.appendChild(card);
      }(it));
    }

    if (boxCount === 0) {
      var doneNote = document.createElement('p');
      doneNote.className = 'sheet-hint';
      doneNote.textContent = '✨ 本期 3 个主题快递箱已全部拆完！点击下面按钮可重整再玩一次拆箱。';
      wrap.appendChild(doneNote);
    }

    var bagTitle = document.createElement('h4');
    bagTitle.className = 'sheet-section-title';
    bagTitle.textContent = '收纳袋 (' + (state.bag || []).length + ')';
    wrap.appendChild(bagTitle);

    if (!state.bag || state.bag.length === 0) {
      var emptyBag = document.createElement('p');
      emptyBag.className = 'sheet-hint';
      emptyBag.textContent = '暂无收起的家具。选中房间里任意物品点击「收起」即可暂存到这里。';
      wrap.appendChild(emptyBag);
    } else {
      var grid = document.createElement('div');
      grid.className = 'bag-grid';
      state.bag.forEach(function (entry, idx) {
        var cid = typeof entry === 'string' ? entry : entry.catalogId;
        var meta = Model.getItemMeta(cid);
        if (!meta) return;
        var itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = 'bag-chip';
        var spriteMeta = IsoHome.SPRITE_META && IsoHome.SPRITE_META[cid];
        if (spriteMeta) {
          var img = document.createElement('img');
          img.src = spriteMeta.src;
          img.alt = meta.name;
          itemBtn.appendChild(img);
        }
        var label = document.createElement('span');
        label.textContent = meta.name;
        itemBtn.appendChild(label);
        itemBtn.addEventListener('click', function () {
          var placed = Model.placeFromBag(state, idx);
          if (placed) {
            if (AudioMgr) AudioMgr.place(meta.sound);
            if (renderer) renderer.triggerBounce(placed.uid);
            selectItem(placed.uid);
            checkMomentsAndNotify();
            updateHud();
            scheduleSave();
            closeSheet();
            showToast('已摆回「' + meta.name + '」');
          } else {
            showToast('当前桌面和地板有点满，先挪一挪空间吧');
          }
        });
        grid.appendChild(itemBtn);
      });
      wrap.appendChild(grid);
    }

    sheetBodyEl.appendChild(wrap);
  }

  function renderDecorSheet() {
    var wrap = document.createElement('div');

    // 壁纸色盘
    var wTitle = document.createElement('h4');
    wTitle.className = 'sheet-section-title';
    wTitle.textContent = '墙面色调';
    wrap.appendChild(wTitle);

    var wRow = document.createElement('div');
    wRow.className = 'swatch-row';
    Object.keys(Cat.WALL_THEMES).forEach(function (key) {
      var theme = Cat.WALL_THEMES[key];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-item' + (state.wallTheme === key ? ' active' : '');
      var dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = theme.swatch;
      var txt = document.createElement('span');
      txt.textContent = theme.name;
      btn.appendChild(dot);
      btn.appendChild(txt);
      btn.addEventListener('click', function () {
        state.wallTheme = key;
        if (AudioMgr) AudioMgr.uiTap();
        renderSheetContent();
        scheduleSave();
      });
      wRow.appendChild(btn);
    });
    wrap.appendChild(wRow);

    // 地板花色
    var fTitle = document.createElement('h4');
    fTitle.className = 'sheet-section-title';
    fTitle.textContent = '原木地板';
    wrap.appendChild(fTitle);

    var fRow = document.createElement('div');
    fRow.className = 'swatch-row';
    Object.keys(Cat.FLOOR_THEMES).forEach(function (key) {
      var theme = Cat.FLOOR_THEMES[key];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-item' + (state.floorTheme === key ? ' active' : '');
      var dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = theme.swatch;
      var txt = document.createElement('span');
      txt.textContent = theme.name;
      btn.appendChild(dot);
      btn.appendChild(txt);
      btn.addEventListener('click', function () {
        state.floorTheme = key;
        if (AudioMgr) AudioMgr.uiTap();
        renderSheetContent();
        scheduleSave();
      });
      fRow.appendChild(btn);
    });
    wrap.appendChild(fRow);

    // 照片上墙 & 小屋名字
    var pTitle = document.createElement('h4');
    pTitle.className = 'sheet-section-title';
    pTitle.textContent = '墙面相册 & 门牌';
    wrap.appendChild(pTitle);

    var actionRow = document.createElement('div');
    actionRow.className = 'sheet-actions';

    var photoBtn = document.createElement('button');
    photoBtn.type = 'button';
    photoBtn.className = 'pill-btn primary';
    photoBtn.textContent = '🖼 选相册照片挂上墙';
    photoBtn.addEventListener('click', function () {
      if (photoFileInput) photoFileInput.click();
    });

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'pill-btn';
    resetBtn.textContent = '↺ 重置初始样板间';
    resetBtn.addEventListener('click', function () {
      state = Model.createDefaultState();
      if (renderer) {
        renderer.setState(state);
        renderer.resetCamera();
      }
      selectItem(null);
      syncAmbientAudio();
      updateHud();
      scheduleSave();
      closeSheet();
      showToast('已恢复初始精装小窝与 3 个快递箱');
    });

    actionRow.appendChild(photoBtn);
    actionRow.appendChild(resetBtn);
    wrap.appendChild(actionRow);

    var nameRow = document.createElement('div');
    nameRow.className = 'name-edit-row';
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 14;
    nameInput.value = state.roomName || '';
    nameInput.placeholder = '给小家起个名字（最多14字）';
    var saveNameBtn = document.createElement('button');
    saveNameBtn.type = 'button';
    saveNameBtn.className = 'pill-btn';
    saveNameBtn.textContent = '保存';
    saveNameBtn.addEventListener('click', function () {
      var val = (nameInput.value || '').trim().slice(0, 14);
      if (!val) return;
      state.roomName = val;
      updateHud();
      scheduleSave();
      showToast('小屋已命名为「' + val + '」');
    });
    nameRow.appendChild(nameInput);
    nameRow.appendChild(saveNameBtn);
    wrap.appendChild(nameRow);

    sheetBodyEl.appendChild(wrap);
  }

  function renderMomentsSheet() {
    var wrap = document.createElement('div');
    Cat.MOMENTS.forEach(function (m) {
      var unlocked = (state.unlockedMoments || []).indexOf(m.id) !== -1;
      var card = document.createElement('div');
      card.className = 'sheet-card' + (unlocked ? ' unlocked' : '');

      var left = document.createElement('div');
      left.className = 'sheet-card-info';
      var t = document.createElement('strong');
      t.textContent = (unlocked ? '✨ ' : '🔒 ') + m.title;
      var sub = document.createElement('span');
      sub.textContent = m.desc;
      left.appendChild(t);
      left.appendChild(sub);

      var tag = document.createElement('span');
      tag.className = 'moment-badge';
      tag.textContent = unlocked ? '已收录' : '待发现';

      card.appendChild(left);
      card.appendChild(tag);
      wrap.appendChild(card);
    });
    sheetBodyEl.appendChild(wrap);
  }

  function renderPhotoSheet() {
    if (!renderer) return;
    if (AudioMgr) AudioMgr.shutter();
    var dataUrl = renderer.renderPostcard(state);

    var wrap = document.createElement('div');
    wrap.className = 'postcard-wrap';

    var img = document.createElement('img');
    img.className = 'postcard-preview';
    img.src = dataUrl;
    img.alt = '电子家拍立得大片';
    wrap.appendChild(img);

    var btnRow = document.createElement('div');
    btnRow.className = 'sheet-actions';

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'pill-btn primary';
    saveBtn.textContent = '保存到手机相册';
    saveBtn.addEventListener('click', async function () {
      if (Bridge && typeof Bridge.savePoster === 'function') {
        var res = await Bridge.savePoster(dataUrl);
        showToast(res.message);
      } else {
        showToast('请在小红书 App 内保存相册');
      }
    });

    var noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'pill-btn';
    noteBtn.textContent = '一键发小红书笔记';
    noteBtn.addEventListener('click', async function () {
      if (Bridge && typeof Bridge.postTourNote === 'function') {
        var res = await Bridge.postTourNote([dataUrl], state.roomName || '我的奶油微缩家', '今天把小家布置成了喜欢的样子 ✨ #掌心电子家');
        showToast(res.message);
      } else {
        showToast('请在小红书 App 内分享笔记');
      }
    });

    btnRow.appendChild(saveBtn);
    btnRow.appendChild(noteBtn);
    wrap.appendChild(btnRow);
    sheetBodyEl.appendChild(wrap);
  }

  // 处理手机相册选图并压缩成 240x240 JPEG 贴上墙面
  function handlePhotoUpload(file) {
    if (!file) return;
    var photoKeys = Object.keys(state.customPhotos || {});
    if (photoKeys.length >= 4) {
      showToast('墙面最多挂 4 张相册拍立得哦');
      return;
    }
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var off = document.createElement('canvas');
        off.width = 240;
        off.height = 240;
        var oc = off.getContext('2d');
        var minSide = Math.min(img.width, img.height);
        var sx = Math.floor((img.width - minSide) * 0.5);
        var sy = Math.floor((img.height - minSide) * 0.5);
        oc.drawImage(img, sx, sy, minSide, minSide, 0, 0, 240, 240);
        var jpeg = off.toDataURL('image/jpeg', 0.72);
        var photoId = 'p_' + Date.now();
        state.customPhotos[photoId] = jpeg;

        var spot = Model.findAutoSpotForCatalog(state, 'custom_photo');
        var uid = 'u_' + state.nextUid;
        state.nextUid += 1;
        state.items.push({
          uid: uid,
          catalogId: 'custom_photo',
          photoId: photoId,
          x: spot ? spot.x : 11,
          y: spot ? spot.y : 0,
          z: spot ? spot.z : 1.75,
          rot: spot ? spot.rot : 1,
          supportUid: spot ? spot.supportUid : 'wall_right'
        });
        selectItem(uid);
        scheduleSave();
        closeSheet();
        showToast('🖼 拍立得照片已贴上墙面，可拖动微调位置');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // 随机让小橘猫每隔一阵子自己换个舒服的地方打盹
  function startCatAutonomousRoutine() {
    if (catTimer) clearInterval(catTimer);
    catTimer = setInterval(function () {
      if (document.hidden || dragCtx) return;
      var catItem = null;
      for (var i = 0; i < state.items.length; i += 1) {
        if (state.items[i].catalogId === 'orange_cat') {
          catItem = state.items[i];
          break;
        }
      }
      if (!catItem || selectedUid === catItem.uid) return;
      var spots = [
        { gx: 3, gy: 2 },   // 奶油床上
        { gx: 12, gy: 3 },  // 沙发垫上
        { gx: 10, gy: 10 }, // 格纹地毯上
        { gx: 9, gy: 8 }
      ];
      var pick = spots[Math.floor(Math.random() * spots.length)];
      var placement = Model.findBestPlacement(state, 'orange_cat', pick.gx, pick.gy, catItem.rot, catItem.uid);
      if (placement && placement.ok) {
        Model.applyPlacement(state, catItem.uid, placement);
        if (renderer) renderer.triggerBounce(catItem.uid);
        scheduleSave();
      }
    }, 18000);
  }

  // 画布指针交互（单指点击/拖拽家具、空白处拖拽平移视野、双指缩放）
  function getCanvasCoords(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  function getPinchDistance() {
    var ids = Object.keys(pointers);
    if (ids.length < 2) return 0;
    var p1 = pointers[ids[0]];
    var p2 = pointers[ids[1]];
    var dx = p1.x - p2.x;
    var dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function bindCanvasEvents() {
    canvas.addEventListener('pointerdown', function (e) {
      if (AudioMgr) AudioMgr.unlock();
      if (activeSheet) return;
      var pt = getCanvasCoords(e.clientX, e.clientY);
      pointers[e.pointerId] = { x: pt.x, y: pt.y, type: e.pointerType };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        // 忽略模拟事件无 capture 的情况
      }

      var pids = Object.keys(pointers);
      if (pids.length === 2) {
        dragCtx = null;
        if (renderer) renderer.setDragPreview(null);
        pinchStartDist = getPinchDistance();
        pinchStartZoom = renderer.getCamera().zoom;
        return;
      }

      var hit = renderer.hitTest(pt.x, pt.y);
      var cam = renderer.getCamera();
      dragCtx = {
        pointerId: e.pointerId,
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        moved: false,
        hitItem: hit,
        startPanX: cam.panX,
        startPanY: cam.panY,
        isTouch: e.pointerType === 'touch',
        preview: null
      };
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return;
      var pt = getCanvasCoords(e.clientX, e.clientY);
      pointers[e.pointerId].x = pt.x;
      pointers[e.pointerId].y = pt.y;

      var pids = Object.keys(pointers);
      if (pids.length >= 2 && pinchStartDist > 0) {
        var dist = getPinchDistance();
        renderer.setCamera({ zoom: pinchStartZoom * (dist / pinchStartDist) });
        return;
      }

      if (!dragCtx || dragCtx.pointerId !== e.pointerId) return;
      var dx = pt.x - dragCtx.startX;
      var dy = pt.y - dragCtx.startY;
      if (!dragCtx.moved && (dx * dx + dy * dy) > 64) {
        dragCtx.moved = true;
        if (dragCtx.hitItem) {
          var meta = Model.getItemMeta(dragCtx.hitItem.catalogId);
          if (meta && meta.layer !== 'box') {
            if (AudioMgr) AudioMgr.pickup();
            selectItem(dragCtx.hitItem.uid);
          }
        }
      }

      if (!dragCtx.moved) return;

      if (dragCtx.hitItem) {
        var item = dragCtx.hitItem;
        var itemMeta = Model.getItemMeta(item.catalogId);
        // 快递箱不允许直接拖走，避免误触；其余家具和小摆件均可在桌面/地板自由拖动
        if (itemMeta && itemMeta.layer !== 'box') {
          var liftOffset = dragCtx.isTouch ? 40 : 14;
          var targetY = pt.y - liftOffset;

          var placement;
          if (itemMeta.layer === 'wall') {
            var wallIso = renderer.screenToIsoAtZ(pt.x, targetY, 1.75);
            placement = Model.findBestPlacement(state, item.catalogId, wallIso.gx, wallIso.gy, item.rot, item.uid, 1.75);
          } else {
            // 先用当前所在平面反投影，再尝试地面反投影匹配更高台面
            var isoAtFloor = renderer.screenToIsoAtZ(pt.x, targetY, 0);
            var isoAtHigh = renderer.screenToIsoAtZ(pt.x, targetY, 0.95);
            var tryHigh = Model.findBestPlacement(state, item.catalogId, isoAtHigh.gx, isoAtHigh.gy, item.rot, item.uid);
            if (tryHigh && tryHigh.ok && tryHigh.z > 0.35) {
              placement = tryHigh;
            } else {
              placement = Model.findBestPlacement(state, item.catalogId, isoAtFloor.gx, isoAtFloor.gy, item.rot, item.uid);
            }
          }

          if (placement) {
            dragCtx.preview = {
              uid: item.uid,
              catalogId: item.catalogId,
              x: placement.x,
              y: placement.y,
              z: placement.z,
              rot: placement.rot,
              supportUid: placement.supportUid,
              ok: placement.ok,
              photoId: item.photoId,
              liftPx: dragCtx.isTouch ? 34 : 16
            };
            renderer.setDragPreview(dragCtx.preview);
          }
          return;
        }
      }

      // 空白区域拖动平移微缩盒视野
      renderer.setCamera({
        panX: dragCtx.startPanX + dx,
        panY: dragCtx.startPanY + dy
      });
    });

    function finishPointer(e) {
      delete pointers[e.pointerId];
      if (!dragCtx || dragCtx.pointerId !== e.pointerId) return;
      var ctxCopy = dragCtx;
      dragCtx = null;
      if (renderer) renderer.setDragPreview(null);

      if (ctxCopy.moved && ctxCopy.preview && ctxCopy.hitItem) {
        if (ctxCopy.preview.ok) {
          Model.applyPlacement(state, ctxCopy.hitItem.uid, ctxCopy.preview);
          var meta = Model.getItemMeta(ctxCopy.hitItem.catalogId);
          if (AudioMgr) AudioMgr.place(meta ? meta.sound : 'wood');
          if (Bridge && Bridge.haptic) Bridge.haptic('light');
          if (renderer) renderer.triggerBounce(ctxCopy.hitItem.uid);
          checkMomentsAndNotify();
          updateHud();
          scheduleSave();
        } else {
          showToast('这里放不下哦，换个空位试试');
        }
        return;
      }

      // 短点击处理
      if (!ctxCopy.moved) {
        if (ctxCopy.hitItem) {
          var hit = ctxCopy.hitItem;
          if (hit.catalogId === 'cardboard_box') {
            handleBoxTap(hit);
          } else {
            selectItem(hit.uid);
            triggerItemInteraction(hit);
          }
        } else {
          selectItem(null);
        }
      }
    }

    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);

    // 桌面端滚轮缩放
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var cur = renderer.getCamera().zoom;
      var delta = e.deltaY > 0 ? -0.1 : 0.1;
      renderer.setCamera({ zoom: cur + delta });
    }, { passive: false });
  }

  function bindUiEvents() {
    var moodBtns = document.querySelectorAll('[data-mood]');
    for (var i = 0; i < moodBtns.length; i += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          if (AudioMgr) AudioMgr.unlock();
          setMood(btn.getAttribute('data-mood'));
        });
      }(moodBtns[i]));
    }

    btnSound.addEventListener('click', function () {
      if (!AudioMgr) return;
      var nextMuted = !AudioMgr.isMuted();
      AudioMgr.setMuted(nextMuted);
      btnSound.textContent = nextMuted ? '静音' : '声';
      btnSound.setAttribute('aria-pressed', String(!nextMuted));
      if (!nextMuted) {
        AudioMgr.unlock();
        AudioMgr.uiTap();
        syncAmbientAudio();
      }
    });

    btnPure.addEventListener('click', function () {
      setPureMode(true);
    });
    btnExitPure.addEventListener('click', function () {
      setPureMode(false);
    });

    btnRotate.addEventListener('click', function () {
      if (!selectedUid) return;
      var item = Model.findItemByUid(state, selectedUid);
      if (!item) return;
      var nextRot = ((item.rot || 0) + 1) % 2;
      var placement = Model.findBestPlacement(state, item.catalogId, item.x + 1, item.y + 1, nextRot, item.uid, item.z);
      if (placement && placement.ok) {
        Model.applyPlacement(state, item.uid, placement);
        if (AudioMgr) AudioMgr.uiTap();
        if (renderer) renderer.triggerBounce(item.uid);
        scheduleSave();
      } else {
        showToast('旁边空间不够转方向啦，先拖到空处试试');
      }
    });

    btnToggle.addEventListener('click', function () {
      if (!selectedUid) return;
      var item = Model.findItemByUid(state, selectedUid);
      if (item) triggerItemInteraction(item);
    });

    btnPack.addEventListener('click', function () {
      if (!selectedUid) return;
      var item = Model.findItemByUid(state, selectedUid);
      if (!item) return;
      var meta = Model.getItemMeta(item.catalogId);
      if (Model.packItemToBag(state, selectedUid)) {
        if (AudioMgr) AudioMgr.uiTap();
        selectItem(null);
        syncAmbientAudio();
        updateHud();
        scheduleSave();
        showToast('已收起「' + (meta ? meta.name : '物品') + '」到收纳袋');
      }
    });

    btnDone.addEventListener('click', function () {
      selectItem(null);
    });

    document.getElementById('nav-boxes').addEventListener('click', function () {
      if (AudioMgr) AudioMgr.uiTap();
      openSheet('boxes', '主题快递箱与收纳袋');
    });
    document.getElementById('nav-decor').addEventListener('click', function () {
      if (AudioMgr) AudioMgr.uiTap();
      openSheet('decor', '硬装换肤与照片上墙');
    });
    document.getElementById('nav-moments').addEventListener('click', function () {
      if (AudioMgr) AudioMgr.uiTap();
      openSheet('moments', '生活中的心动瞬间');
    });
    document.getElementById('nav-photo').addEventListener('click', function () {
      if (AudioMgr) AudioMgr.uiTap();
      openSheet('photo', '拍立得晒房大片');
    });

    sheetCloseBtn.addEventListener('click', closeSheet);
    sheetBackdrop.addEventListener('click', function (e) {
      if (e.target === sheetBackdrop) closeSheet();
    });

    if (photoFileInput) {
      photoFileInput.addEventListener('change', function () {
        if (photoFileInput.files && photoFileInput.files[0]) {
          handlePhotoUpload(photoFileInput.files[0]);
          photoFileInput.value = '';
        }
      });
    }
  }

  async function boot() {
    if (Bridge && typeof Bridge.initWindowLayout === 'function') {
      Bridge.initWindowLayout();
    }

    if (Bridge && typeof Bridge.readState === 'function') {
      try {
        var res = await Bridge.readState(STORAGE_KEY);
        if (res && res.status === 'found' && res.value) {
          state = Model.validateState(res.value);
        }
      } catch (err) {
        if (startupMsg) startupMsg.textContent = '读取本地存档失败，已启用新房间。';
      }
    }

    renderer = IsoHome.createRenderer(canvas, function () {
      if (startupEl) startupEl.hidden = true;
      if (studio) studio.setAttribute('aria-busy', 'false');
    });
    renderer.setState(state);
    renderer.start();

    bindCanvasEvents();
    bindUiEvents();
    updateHud();
    startCatAutonomousRoutine();

    window.IsoHomeDebug = {
      ready: function () { return !!(renderer && renderer.isReady()); },
      state: function () { return state; },
      setMood: function (m) { setMood(m); },
      unpackBox: function (boxUid) {
        var item = Model.findItemByUid(state, boxUid);
        if (item) handleBoxTap(item);
      },
      placeCatalogOnTarget: function (catalogId, gx, gy, rot) {
        var p = Model.findBestPlacement(state, catalogId, gx, gy, rot || 0, null);
        if (!p || !p.ok) return null;
        var uid = 'd_' + state.nextUid;
        state.nextUid += 1;
        var item = {
          uid: uid,
          catalogId: catalogId,
          x: p.x,
          y: p.y,
          z: p.z,
          rot: p.rot,
          supportUid: p.supportUid,
          lit: true
        };
        state.items.push(item);
        checkMomentsAndNotify();
        updateHud();
        return item;
      },
      moveItem: function (uid, gx, gy, rot) {
        var it = Model.findItemByUid(state, uid);
        if (!it) return false;
        var p = Model.findBestPlacement(state, it.catalogId, gx, gy, typeof rot === 'number' ? rot : it.rot, uid);
        if (!p || !p.ok) return false;
        Model.applyPlacement(state, uid, p);
        checkMomentsAndNotify();
        updateHud();
        return true;
      },
      renderPostcard: function () {
        return renderer.renderPostcard(state);
      },
      openSheet: function (type, title) {
        openSheet(type, title || type);
      }
    };
  }

  boot();
}());
