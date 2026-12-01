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
  var unpackTray = document.getElementById('unpack-tray');
  var unpackItem = document.getElementById('unpack-item');
  var unpackImage = document.getElementById('unpack-image');
  var unpackName = document.getElementById('unpack-name');
  var unpackAuto = document.getElementById('unpack-auto');
  var unpackGhost = document.getElementById('unpack-ghost');

  var state = Model.createHouse();
  var homeActions = document.getElementById('home-actions');
  var closeup = IsoHome.createCloseup(document.getElementById('unpack-closeup'), AudioMgr, function (kind) {
    if (Bridge && Bridge.haptic) Bridge.haptic(kind);
  });
  var carrying = false;
  var porchDoorOpen = false;
  var visiting = false;
  var saveReadFailed = false;
  var bagCategory = '';
  var bagStyle = '';
  var bagQuery = '';
  var bagPage = 0;
  var bagIdle = true;
  var renderer = null;
  var selectedUid = null;
  var activeSheet = null;
  var pureMode = false;
  var toastTimer = null;
  var saveTimer = null;
  var saving = Promise.resolve();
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

  function scheduleSave(immediate) {
    if (visiting || saveReadFailed || !Bridge || typeof Bridge.saveState !== 'function') return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    function write() {
      saveTimer = null;
      // 按顺序写存档，避免较慢的开箱存档覆盖之后的摆放结果。
      saving = saving.then(function () {
        return Bridge.saveState(STORAGE_KEY, state);
      });
    }
    if (immediate) write();
    else saveTimer = setTimeout(write, 350);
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
    renderHomeActions();
    if (roomTitleEl) roomTitleEl.textContent = state.roomName || '奶油微缩家';
    var boxLeft = getRemainingBoxCount();
    var bagCount = (state.bag || []).length;
    if (roomSubEl) {
      if (state.pendingBoxUid) {
        roomSubEl.textContent = '摆好托盘里的物品，再继续拆箱';
      } else if (boxLeft > 0) {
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

    updateUnpackTray();
    updateSelectionBar();
  }

  function updateUnpackTray() {
    var pending = Model.getPendingUnpack(state);
    unpackTray.hidden = !pending || pureMode || !!activeSheet;
    document.body.classList.toggle('has-unpack-tray', !unpackTray.hidden);
    if (!pending) return;
    var sprite = IsoHome.SPRITE_META && IsoHome.SPRITE_META[pending.catalogId];
    if (sprite && unpackImage.getAttribute('src') !== sprite.src) {
      unpackImage.src = sprite.src;
      unpackGhost.src = sprite.src;
    }
    unpackName.textContent = Model.getItemMeta(pending.catalogId).name;
    var dims = Model.getEffectiveDims(pending.catalogId, 0);
    var meta = Model.getItemMeta(pending.catalogId);
    document.getElementById('unpack-details').textContent = dims.w + '×' + dims.d + ' · ' +
      (meta.layer === 'small' ? '桌面、窗台或地板' : meta.layer === 'wall' ? '贴在墙面' : '摆到地板');
    var notes = {
      matcha_latte: '适合配下午三点的阳光', strawberry_cake: '趁草莓还亮晶晶', ceramic_teapot: '泡一壶刚好的茶',
      tulip_vase: '把春天带到桌上', sunset_lamp: '给黄昏留一盏灯', book_stack: '留两页给今晚',
      vinyl_player: '给小屋放首歌', succulent_pot: '喜欢晒太阳的小叶子', vintage_clock: '今天可以慢一点',
      oil_frame: '给墙上留一片远方', monstera_pot: '叶片向着窗光长', fiddle_fig: '给房间添一片树荫',
      fish_bowl: '水面有一小片晴空', watering_can: '今天也给叶子喝点水', bubble_tub: '泡掉今天的疲惫',
      scented_candle: '暖光留给独处时', round_rug: '光脚踩上去刚刚好', cream_vanity: '晨光落在镜子里',
      arch_mirror: '出门前对自己笑一下', ragdoll_cat: '它正在梦里赶蝴蝶', plush_pillow: '累了就靠一靠',
      woven_basket: '收好房间里的零碎', mushroom_lamp: '一朵会发光的小蘑菇', round_dining: '给晚餐留两把椅子',
      pleated_lamp: '读到这一页就休息', oak_side_table: '手边刚好放一杯茶', bear_lamp: '小熊陪你关灯',
      coffee_table: '给下午茶留个位置', cork_board: '把今天钉在这里'
    };
    document.getElementById('unpack-note').textContent = notes[pending.catalogId] || '给' + meta.name + '找个好位置';
  }

  function updateSelectionBar() {
    if (!selectionBar) return;
    if (!selectedUid || pureMode || state.pendingBoxUid) {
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
    btnPack.hidden = meta.layer === 'box' || item.uid === 'f_cat';
    document.getElementById('sel-daily').hidden = !itemDaily(item);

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
    if (visiting) return;
    var newly = Model.evaluateMoments(state);
    if (newly.length > 0) {
      var m = newly[0];
      var thumb = renderer && renderer.renderMoment(state);
      newly.forEach(function (moment) {
        state.moments[moment.id] = { unlockedAt: Math.floor(Date.now() / 1000), thumb: thumb || '' };
      });
      var flash = document.createElement('div');
      flash.className = 'shutter-flash';
      studio.appendChild(flash);
      setTimeout(function () { flash.remove(); }, 125);
      if (AudioMgr) AudioMgr.shutter();
      if (AudioMgr) AudioMgr.momentUnlock();
      if (Bridge && Bridge.haptic) Bridge.haptic('medium');
      if (renderer) renderer.spawnParticles('confetti', 8, 8, 1.8);
      showToast('✨ 解锁瞬间 · 《' + m.title + '》', 3200);
      updateHud();
      scheduleSave();
    }
  }

  function handleBoxTap(boxItem) {
    if (pureMode || visiting || carrying || closeup.active()) return;
    if (state.pendingItem) {
      closeSheet();
      showToast('先把托盘里的物品摆好吧');
      return;
    }
    closeSheet();
    if (boxItem.opened !== true) {
      closeup.open(boxItem, function () { revealBoxItem(boxItem); });
    } else {
      revealBoxItem(boxItem);
    }
  }

  function revealBoxItem(boxItem) {
    if (!Model.unpackNextItem(state, boxItem.uid)) return;
    if (AudioMgr) AudioMgr.itemReveal();
    if (Bridge && Bridge.haptic) Bridge.haptic('light');
    if (renderer) renderer.triggerBounce(boxItem.uid);
    selectItem(null);
    closeSheet();
    updateHud();
    scheduleSave(true);
  }

  function placeUnpackedItem(placement) {
    var res = Model.placePendingUnpack(state, placement);
    if (!res) return false;
    var meta = Model.getItemMeta(res.item.catalogId);
    if (AudioMgr) AudioMgr.place(meta.sound);
    if (Bridge && Bridge.haptic) Bridge.haptic('light');
    if (renderer) {
      renderer.triggerBounce(res.item.uid);
      if (res.boxCompleted) {
        renderer.foldBox(res.box, res.sourceRoom || state.activeRoom);
        if (AudioMgr) AudioMgr.boxComplete();
      }
    }

    selectItem(res.item.uid);
    reactToPlacement(res.item);
    checkMomentsAndNotify();
    if (res.boxCompleted) showToast('🎉 「' + res.boxTitle + '」摆完啦！', 3000);
    updateHud();
    scheduleSave(true);
    return true;
  }

  function itemDaily(item) {
    if (item.catalogId === 'matcha_latte') return 'latte';
    if (item.supportUid === 'room_windowsill' && ['succulent_pot', 'tulip_vase', 'monstera_pot'].indexOf(item.catalogId) !== -1) return 'plant';
    return null;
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
      catReaction('呼噜噜，今天也回来啦');
      if (!visiting) openSheet('cat', state.catName);
    } else if (visiting) {
      return;
    } else if (item.catalogId === 'cork_board') {
      openSheet('notes', '今日心情便签');
    } else if (meta.interaction === 'lamp') {
      item.lit = !item.lit;
      if (AudioMgr) AudioMgr.lampSwitch(item.lit);
      if (renderer) renderer.triggerBounce(item.uid);
      showToast(item.lit ? '💡 点亮了' + meta.name : '🌙 关掉了' + meta.name, 1600);
      checkMomentsAndNotify();
      if (state.mood === 'rain' && item.lit) catReaction('下雨了，屋里好暖');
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
      if (item.playing) catReaction('这首歌好适合发呆');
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
    if (visiting || !Cat.WEATHER_MOODS[mood]) return;
    state.mood = mood;
    if (AudioMgr) AudioMgr.uiTap();
    syncAmbientAudio();
    updateHud();
    checkMomentsAndNotify();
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
    updateUnpackTray();
    updateSelectionBar();
  }

  function closeSheet() {
    if (activeSheet === 'activity') sheetBodyEl.textContent = '';
    activeSheet = null;
    sheetBackdrop.classList.remove('first-person-porch');
    if (sheetBackdrop) sheetBackdrop.hidden = true;
    updateUnpackTray();
  }

  function openSheet(type, title) {
    activeSheet = type;
    porchDoorOpen = false;
    sheetBackdrop.classList.toggle('first-person-porch', type === 'porch');
    sheetTitleEl.textContent = title;
    sheetBackdrop.hidden = false;
    updateUnpackTray();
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
    } else if (activeSheet === 'porch') {
      renderPorch();
    } else if (activeSheet === 'shop') {
      renderShop();
    } else if (activeSheet === 'cat') {
      renderCatSheet();
    } else if (activeSheet === 'notes') {
      renderNotes();
    } else if (activeSheet === 'more') {
      sheetBodyEl.appendChild(actionButton('驿站', function () { openSheet('shop', '好物驿站'); }));
      sheetBodyEl.appendChild(actionButton(state.porchQueue.length ? '门口待签收 ' + state.porchQueue.length + ' 箱' : '门廊', function () { openSheet('porch', '门口快递'); }));
      sheetBodyEl.appendChild(actionButton('居家日常', function () { openSheet('daily-menu', '居家日常'); }));
      sheetBodyEl.appendChild(actionButton(AudioMgr.isMuted() ? '开启声音' : '关闭声音', function () { btnSound.click(); renderSheetContent(); }));
      sheetBodyEl.appendChild(actionButton('纯享', function () { btnPure.click(); }));
    } else if (activeSheet === 'weather') {
      Object.keys(Cat.WEATHER_MOODS).forEach(function (mood) {
        var button = actionButton(Cat.WEATHER_MOODS[mood].label, function () { setMood(mood); closeSheet(); });
        button.setAttribute('aria-pressed', String(state.mood === mood));
        sheetBodyEl.appendChild(button);
      });
    } else if (activeSheet === 'daily-menu') {
      renderDailyMenu();
    }
  }

  function actionButton(label, click) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'pill-btn';
    button.textContent = label;
    button.addEventListener('click', click);
    return button;
  }

  function confirmAction(title, description, accept) {
    openSheet('confirm', title);
    var message = document.createElement('p');
    message.textContent = description;
    sheetBodyEl.appendChild(message);
    var actions = document.createElement('div');
    actions.className = 'sheet-actions';
    actions.appendChild(actionButton('取消', closeSheet));
    var confirm = actionButton('确认', function () {
      if (activeSheet !== 'confirm') return;
      closeSheet();
      accept();
    });
    confirm.classList.add('primary');
    actions.appendChild(confirm);
    sheetBodyEl.appendChild(actions);
  }

  function changeRoom(id, confirmed) {
    if (id === state.activeRoom || carrying || closeup.active()) return;
    if (!state.rooms[id].unlocked) {
      var cost = Model.ROOM_COSTS[id];
      if (visiting || state.stars < cost) {
        showToast('积攒 ' + cost + ' 颗心动星就能开门');
        return;
      }
      if (!confirmed) {
        confirmAction('解锁' + Model.ROOM_NAMES[id], '花费 ' + cost + ' 颗心动星，当前余额 ' + state.stars + ' 颗。', function () {
          changeRoom(id, true);
        });
        return;
      }
      if (!Model.unlockRoom(state, id)) return;
    }
    var oldRoom = state.rooms[state.activeRoom];
    var companion = !visiting && oldRoom.items.find(function (item) { return item.uid === 'f_cat'; });
    state.activeRoom = id;
    if (companion) {
      var spot = Model.findAutoSpotForCatalog(state, companion.catalogId, true);
      if (spot && spot.ok) {
        oldRoom.items.splice(oldRoom.items.indexOf(companion), 1);
        state.items.push(Object.assign(companion, { x: spot.x, y: spot.y, z: spot.z, rot: spot.rot, supportUid: spot.supportUid }));
      }
    }
    closeSheet();
    selectItem(null);
    renderer.resetCamera();
    renderer.setDragPreview(null);
    renderer.setCatBubble('');
    syncAmbientAudio();
    updateHud();
    checkMomentsAndNotify();
    scheduleSave(true);
  }

  function renderHomeActions() {
    homeActions.textContent = '';
    document.getElementById('star-balance').textContent = state.stars + ' ✦';
    document.getElementById('star-balance').hidden = visiting;
    document.getElementById('home-more').hidden = visiting;
    document.getElementById('home-more').textContent = state.porchQueue.length ? '更多 · ' + state.porchQueue.length : '更多';
    var shortNames = { bedroom: '主卧', living: '客厅', sanctuary: '花房' };
    Object.keys(state.rooms).forEach(function (id) {
      if (visiting && !state.rooms[id].unlocked) return;
      var locked = !state.rooms[id].unlocked;
      var button = actionButton(shortNames[id] + (locked ? ' 🔒' : ''), function () { changeRoom(id); });
      button.setAttribute('aria-current', String(state.activeRoom === id));
      homeActions.appendChild(button);
    });
    if (!visiting) homeActions.appendChild(actionButton('天气', function () { openSheet('weather', '窗外天气'); }));
  }

  function addSprite(parent, id, alt, className) {
    var meta = IsoHome.SPRITE_META[id];
    if (!meta) return null;
    var img = document.createElement('img');
    img.src = meta.src;
    img.alt = alt || '';
    if (className) img.className = className;
    parent.appendChild(img);
    return img;
  }

  function renderPorch() {
    var scene = document.createElement('div');
    scene.className = 'porch-stage';
    if (!porchDoorOpen) {
      var door = actionButton('', function () {
        porchDoorOpen = true;
        AudioMgr.unlock();
        AudioMgr.doorLatch();
        renderSheetContent();
      });
      door.className = 'porch-door';
      door.setAttribute('aria-label', '开门');
      addSprite(door, 'porch_door_closed', '');
      var openLabel = document.createElement('span');
      openLabel.textContent = '开门';
      door.appendChild(openLabel);
      scene.appendChild(door);
      sheetBodyEl.appendChild(scene);
      door.focus();
      return;
    }
    var view = document.createElement('div');
    view.className = 'porch-view';
    addSprite(view, 'porch_door_open', '打开的门与门口迎宾垫', 'porch-art');
    var distance = document.createElement('div');
    distance.className = 'porch-distance';
    addSprite(distance, 'vista_' + state.porchView, '门外的' + Model.PORCH_VIEWS[state.porchView] + '远景');
    view.appendChild(distance);
    scene.appendChild(view);
    var boxes = document.createElement('div');
    boxes.className = 'porch-boxes';
    state.porchQueue.slice(0, 3).forEach(function (order) {
      var title = orderTitle(order.boxTheme);
      var card = actionButton('', function () {
        if (carrying) return;
        var result = Model.receiveOrder(state, order.id);
        if (!result.box) {
          feedback.textContent = result.error === 'limit' ? '屋里已经有 3 个快递箱啦，先拆完一箱吧。' : '地板暂时放不下一只箱子。';
          return;
        }
        carrying = true;
        AudioMgr.unlock();
        AudioMgr.pickup();
        card.classList.add('lifting');
        scheduleSave(true);
        setTimeout(function () {
          carrying = false;
          closeSheet();
          selectItem(null);
          renderer.dropBox(result.box.uid);
          updateHud();
          setTimeout(function () { AudioMgr.cardboardDrop(); }, 240);
        }, 220);
      });
      card.className = 'porch-parcel';
      card.setAttribute('aria-label', '把' + title + '收进房间');
      card.title = title;
      addSprite(card, 'porch_parcel', title);
      boxes.appendChild(card);
    });
    view.appendChild(boxes);
    sheetBodyEl.appendChild(scene);
    var feedback = document.createElement('p');
    feedback.className = 'sheet-hint';
    feedback.setAttribute('role', 'status');
    feedback.textContent = state.porchQueue.length > 3 ? '还有 ' + (state.porchQueue.length - 3) + ' 箱在快递架排队。' :
      state.porchQueue.length ? '点门口的纸箱收进房间。' : '门廊现在没有待签收的快递。';
    sheetBodyEl.appendChild(feedback);
    var picker = document.createElement('div');
    picker.className = 'porch-view-picker';
    Object.keys(Model.PORCH_VIEWS).forEach(function (id) {
      if (!IsoHome.SPRITE_META['vista_' + id]) return;
      var button = actionButton(Model.PORCH_VIEWS[id], function () {
        if (carrying) return;
        state.porchView = id;
        scheduleSave(true);
        renderSheetContent();
      });
      button.setAttribute('aria-pressed', String(state.porchView === id));
      picker.appendChild(button);
    });
    if (picker.children.length) sheetBodyEl.appendChild(picker);
  }

  var shopBoxes = [
    ['box_tea', 25, ['matcha_latte', 'strawberry_cake', 'ceramic_teapot', 'tulip_vase']],
    ['box_desk', 30, ['sunset_lamp', 'book_stack', 'vinyl_player', 'succulent_pot', 'vintage_clock', 'oil_frame']],
    ['garden', 30, ['monstera_pot', 'fiddle_fig', 'succulent_pot', 'fish_bowl', 'watering_can']],
    ['bath', 40, ['bubble_tub', 'scented_candle', 'round_rug', 'cream_vanity', 'arch_mirror']],
    ['pet', 35, ['ragdoll_cat', 'plush_pillow', 'woven_basket', 'mushroom_lamp']],
    ['dining', 35, ['round_dining', 'pleated_lamp', 'oak_side_table']]
  ];
  var dailyTitles = { pet: '给小猫顺毛', window: '擦亮法式窗', latte: '手冲抹茶拿铁', plant: '窗台绿植养护', blind: '手撕惊喜盲袋' };

  function orderTitle(id) {
    return ({ box_tea: '午后法式甜品角', box_desk: '雨夜黑胶书房', garden: '森林阳台绿植箱',
      bath: '泡泡浴缸自愈箱', pet: '软萌猫猫乐园箱', dining: '暖光餐桌箱' })[id] || '主题快递箱';
  }

  function renderShop() {
    shopBoxes.forEach(function (entry) {
      var items = entry[2].filter(function (id) { return !!Model.getItemMeta(id); });
      if (!items.length) return;
      var button = actionButton(orderTitle(entry[0]) + ' · ' + entry[1] + '✦', function () {
        if (!Model.queueOrder(state, entry[0], items, entry[1])) {
          showToast('心动星还差一点，先做一项居家日常吧');
          return;
        }
        AudioMgr.unlock();
        AudioMgr.doorbellDingDong();
        closeSheet();
        updateHud();
        scheduleSave(true);
        showToast('叮咚，门口有新快递');
      });
      button.className += ' shop-option';
      sheetBodyEl.appendChild(button);
    });
    sheetBodyEl.appendChild(actionButton('惊喜盲袋 · ' + (state.freeBlindBags ? '免费 ×' + state.freeBlindBags : '25✦'), function () {
      if (state.freeBlindBags || state.stars >= 25) openDaily('blind');
      else showToast('需要 25 颗心动星');
    }));
  }

  function renderDailyMenu() {
    ['pet', 'window', 'latte', 'plant'].forEach(function (id) {
      sheetBodyEl.appendChild(actionButton(dailyTitles[id], function () { openDaily(id); }));
    });
  }

  function openDaily(type) {
    if (visiting) return;
    var activity = IsoHome.DAILY[type];
    activeSheet = 'activity';
    sheetTitleEl.textContent = dailyTitles[type];
    sheetBackdrop.hidden = false;
    updateUnpackTray();
    sheetBodyEl.textContent = '';
    IsoHome.renderDaily(sheetBodyEl, type, state.mood, state.porchView, function () {
      if (type === 'blind') {
        if (state.freeBlindBags) state.freeBlindBags -= 1;
        else if (state.stars >= 25) state.stars -= 25;
        else return;
        var roll = Math.random();
        var rank = roll < 0.1 ? 'SR' : roll < 0.35 ? 'R' : 'N';
        var pools = {
          N: ['tulip_vase', 'succulent_pot', 'book_stack'],
          R: ['mushroom_lamp', 'fish_bowl', 'round_rug'],
          SR: ['bubble_tub', 'ragdoll_cat', 'cream_vanity']
        };
        var pool = pools[rank].filter(function (id) { return !!Model.getItemMeta(id); });
        var id = pool[Math.floor(Math.random() * pool.length)] || 'tulip_vase';
        state.bag.push({ catalogId: id });
        scheduleSave(true);
        sheetBodyEl.textContent = '';
        var reward = document.createElement('div');
        reward.className = 'blind-reward blind-' + rank.toLowerCase();
        reward.textContent = rank + ' · ' + Model.getItemMeta(id).name;
        addSprite(reward, id, '');
        sheetBodyEl.appendChild(reward);
        sheetBodyEl.appendChild(actionButton('收好', closeSheet));
        updateHud();
        return;
      } else {
        state.stars += activity.reward;
        var bonus = (type === 'latte' || type === 'plant') && Math.random() < 0.2;
        if (bonus) state.freeBlindBags += 1;
        showToast('获得 ' + activity.reward + ' 颗心动星' + (bonus ? '和一个免费盲袋' : ''));
      }
      closeSheet();
      updateHud();
      scheduleSave(true);
    });
  }

  function catReaction(line, target) {
    var cat = Model.findItemByUid(state, 'f_cat') || state.items.find(function (item) { return item.catalogId === 'ragdoll_cat'; });
    if (!cat || !renderer) return;
    if (target) {
      var near = Model.findBestPlacement(state, cat.catalogId, target.x + 1.5, target.y + 1.5, 0, cat.uid);
      if (near && near.ok && near.z <= 0.1) Model.applyPlacement(state, cat.uid, near);
    }
    renderer.setCatBubble(line, cat.uid);
    renderer.triggerBounce(cat.uid);
  }

  function reactToPlacement(item) {
    if (item.supportUid === 'room_windowsill') catReaction('窗边有一抹新绿啦');
    if (['matcha_latte', 'strawberry_cake'].indexOf(item.catalogId) !== -1) {
      var table = Model.findItemByUid(state, item.supportUid);
      if (table && table.catalogId === 'coffee_table') catReaction('可以偷舔一口吗', table);
    }
  }

  function renderCatSheet() {
    var input = document.createElement('input');
    input.value = state.catName;
    input.setAttribute('aria-label', '小猫名字');
    input.maxLength = 12;
    sheetBodyEl.appendChild(input);
    sheetBodyEl.appendChild(actionButton('保存名字', function () {
      state.catName = Array.from(input.value.trim()).slice(0, 6).join('') || '橘宝';
      input.value = state.catName;
      sheetTitleEl.textContent = state.catName;
      scheduleSave(true);
    }));
    sheetBodyEl.appendChild(actionButton('给它顺毛', function () { openDaily('pet'); }));
  }

  function renderNotes() {
    var input = document.createElement('input');
    input.setAttribute('aria-label', '今日心情');
    input.placeholder = '写下今天的心情';
    input.maxLength = 40;
    var picker = document.createElement('select');
    [['cream', '奶杏'], ['peach', '蜜桃'], ['sage', '鼠尾草'], ['yellow', '淡黄']].forEach(function (entry) {
      var option = document.createElement('option');
      option.value = entry[0];
      option.textContent = entry[1];
      picker.appendChild(option);
    });
    sheetBodyEl.appendChild(input);
    sheetBodyEl.appendChild(picker);
    sheetBodyEl.appendChild(actionButton('钉上便签', function () {
      var line = Array.from(input.value.trim()).slice(0, 20).join('');
      if (!line) return;
      state.notes.push({ room: state.activeRoom, text: line, color: picker.value });
      state.notes = state.notes.slice(-36);
      closeSheet();
      scheduleSave(true);
    }));
  }

  function renderBagFilters(parent) {
    var row = document.createElement('div');
    row.className = 'bag-filters';
    function selector(label, choices, selected, change) {
      var select = document.createElement('select');
      select.setAttribute('aria-label', label);
      [['', label]].concat(choices).forEach(function (entry) {
        var option = document.createElement('option');
        option.value = entry[0];
        option.textContent = entry[1];
        select.appendChild(option);
      });
      select.value = selected;
      select.addEventListener('change', function () {
        change(select.value);
        bagPage = 0;
        renderSheetContent();
      });
      row.appendChild(select);
    }
    selector('全部分类', IsoHome.INVENTORY_CATEGORIES || [], bagCategory, function (value) { bagCategory = value; });
    selector('全部风格', IsoHome.INVENTORY_STYLES || [], bagStyle, function (value) { bagStyle = value; });
    var query = document.createElement('input');
    query.type = 'search';
    query.placeholder = '搜索家具';
    query.value = bagQuery;
    row.appendChild(query);
    row.appendChild(actionButton('搜索', function () { bagQuery = query.value.trim(); bagPage = 0; renderSheetContent(); }));
    row.appendChild(actionButton(bagIdle ? '显示在摆家具' : '仅看闲置', function () {
      bagIdle = !bagIdle;
      bagPage = 0;
      renderSheetContent();
    }));
    parent.appendChild(row);
  }

  async function applyVisitFromLaunch() {
    var xhs = window.xhs;
    if (!xhs) return;
    var options = xhs.launchOptions;
    var raw = options && (options.miniToolSnapshotInfo || (options.query && options.query.miniToolSnapshotInfo));
    if (!raw && xhs.miniTool && typeof xhs.miniTool.getLaunchOptions === 'function') {
      try {
        options = await Promise.race([
          xhs.miniTool.getLaunchOptions(),
          new Promise(function (resolve) { setTimeout(resolve, 1200); })
        ]);
        raw = options && (options.miniToolSnapshotInfo || (options.query && options.query.miniToolSnapshotInfo));
      } catch (error) { return; }
    }
    var visit = Model.readVisit(raw);
    if (!visit) return;
    visiting = true;
    state = visit;
    document.getElementById('nav-boxes').hidden = true;
    document.getElementById('nav-decor').hidden = true;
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
        });

        card.appendChild(left);
        card.appendChild(btn);
        wrap.appendChild(card);
      }(it));
    }

    if (boxCount === 0) {
      var doneNote = document.createElement('p');
      doneNote.className = 'sheet-hint';
      doneNote.textContent = '这间房的快递都摆好了。';
      wrap.appendChild(doneNote);
    }

    var bagTitle = document.createElement('h4');
    bagTitle.className = 'sheet-section-title';
    bagTitle.textContent = '收纳柜 (' + state.bag.length + ')';
    wrap.appendChild(bagTitle);

    if (bagIdle && state.bag.length === 0) {
      renderBagFilters(wrap);
      var emptyBag = document.createElement('p');
      emptyBag.className = 'sheet-hint';
      emptyBag.textContent = '暂无收起的家具。选中房间里任意物品点击「收起」即可暂存到这里。';
      wrap.appendChild(emptyBag);
    } else {
      renderBagFilters(wrap);
      var grid = document.createElement('div');
      grid.className = 'bag-grid';
      var stacks = {};
      var inventory = bagIdle ? state.bag : state.bag.concat(state.items.filter(function (item) {
        return item.catalogId !== 'cardboard_box' && item.uid !== 'f_cat';
      }));
      inventory.forEach(function (entry, idx) {
        var cid = typeof entry === 'string' ? entry : entry.catalogId;
        var meta = Model.getItemMeta(cid);
        if (!meta || (bagCategory && meta.category !== bagCategory) || (bagStyle && meta.stylePack !== bagStyle) ||
          (bagQuery && meta.name.indexOf(bagQuery) === -1)) return;
        var key = cid + (entry.photoId ? ':' + entry.photoId : '');
        if (!stacks[key]) stacks[key] = { id: cid, index: idx, count: 0 };
        stacks[key].count += 1;
      });
      var entries = Object.keys(stacks).map(function (key) { return stacks[key]; });
      var pages = Math.max(1, Math.ceil(entries.length / 20));
      bagPage = Math.min(bagPage, pages - 1);
      entries.slice(bagPage * 20, bagPage * 20 + 20).forEach(function (stack) {
        var cid = stack.id;
        var idx = stack.index;
        var meta = Model.getItemMeta(cid);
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
        label.textContent = meta.name + (stack.count > 1 ? ' ×' + stack.count : '');
        itemBtn.disabled = idx >= state.bag.length;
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
      if (pages > 1) {
        var pagesRow = document.createElement('div');
        pagesRow.className = 'daily-controls';
        var prev = actionButton('上一页', function () { bagPage -= 1; renderSheetContent(); });
        var next = actionButton('下一页', function () { bagPage += 1; renderSheetContent(); });
        prev.disabled = bagPage === 0;
        next.disabled = bagPage === pages - 1;
        pagesRow.appendChild(prev);
        pagesRow.appendChild(document.createTextNode((bagPage + 1) + ' / ' + pages));
        pagesRow.appendChild(next);
        wrap.appendChild(pagesRow);
      }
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
      confirmAction('重置小屋', '清空布置、收纳和进度，重新开始？', function () {
      state = Model.createHouse();
      if (renderer) {
        renderer.setState(state);
        renderer.resetCamera();
      }
      selectItem(null);
      syncAmbientAudio();
      updateHud();
      scheduleSave();
      closeSheet();
      showToast('已恢复主卧与两个初始快递箱');
      });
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
      if (state.moments[m.id] && state.moments[m.id].thumb) {
        var thumb = document.createElement('img');
        thumb.className = 'moment-thumb';
        thumb.alt = m.title;
        thumb.src = state.moments[m.id].thumb;
        card.appendChild(thumb);
      }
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
    if (!visiting) {
      var tour = false;
      btnRow.appendChild(actionButton('切换 Room Tour', function () {
        tour = !tour;
        dataUrl = tour ? renderer.renderTour(state) : renderer.renderPostcard(state);
        img.src = dataUrl;
      }));
      btnRow.appendChild(actionButton('邀请云串门', async function () {
        var snapshot = Model.createVisit(state);
        if (!snapshot) { showToast('房间布置太多，快照超过 1.8 KB'); return; }
        if (!Bridge || !Bridge.postHomeComment) { showToast('请在小红书 App 内邀请'); return; }
        var result = await Bridge.postHomeComment(snapshot, '来我的掌心微缩家串个门吧');
        showToast(result.message);
      }));
    }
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

  function getUnpackPlacement(e, pt, ctx) {
    if (document.elementFromPoint(e.clientX, e.clientY) !== canvas) return null;
    var targetY = pt.y - (ctx.isTouch ? 40 : 14);
    var catalogId = ctx.unpackedCatalogId;
    var meta = Model.getItemMeta(catalogId);
    if (meta.layer === 'wall') {
      var wall = renderer.screenToIsoAtZ(pt.x, targetY, 0);
      var along = wall.gx - wall.gy;
      var wallX = Math.max(0, along);
      var wallY = Math.max(0, -along);
      var base = renderer.isoToScreen(wallX, wallY, 0);
      var unit = renderer.isoToScreen(wallX, wallY, 1);
      return Model.findBestPlacement(state, catalogId, wallX, wallY, 0, null, (base.y - targetY) / (base.y - unit.y), null, true);
    }
    var surfaces = Model.getAllSurfaces(state);

    // 按每个台面的实际高度算落点，窗台与茶几都能对准，也不会把房间外的松手吸到地板上。
    for (var i = 0; i < surfaces.length; i += 1) {
      var surface = surfaces[i];
      if (surface.kind === 'furniture' && meta.layer !== 'small') continue;
      var cursor = renderer.screenToIsoAtZ(pt.x, targetY, surface.z);
      var margin = surface.z > 0.1 ? 0.55 : 0;
      if (cursor.gx < surface.x - margin || cursor.gx > surface.x + surface.w + margin ||
          cursor.gy < surface.y - margin || cursor.gy > surface.y + surface.d + margin) continue;
      return Model.findBestPlacement(state, catalogId, cursor.gx, cursor.gy, 0, null, surface.z, surface);
    }
    return null;
  }

  function getRoomDragPlacement(e, pt, ctx) {
    if (document.elementFromPoint(e.clientX, e.clientY) !== canvas) return null;
    var item = ctx.hitItem;
    var x = pt.x - ctx.grabX;
    var y = pt.y - ctx.grabY;
    var layer = Model.getItemMeta(item.catalogId).layer;
    var floorPoint = renderer.screenToIsoAtZ(x, y, 0);

    if (layer === 'wall') {
      var alongWall = floorPoint.gx - floorPoint.gy;
      var wallX = Math.max(0, alongWall);
      var wallY = Math.max(0, -alongWall);
      var wallBase = renderer.isoToScreen(wallX, wallY, 0);
      var wallUnit = renderer.isoToScreen(wallX, wallY, 1);
      var height = (wallBase.y - y) / (wallBase.y - wallUnit.y);
      return Model.findBestPlacement(state, item.catalogId, wallX, wallY, item.rot, item.uid, height, null, true);
    }

    var surfaces = Model.getAllSurfaces(state, ctx.movingUids);
    var dims = Model.getEffectiveDims(item);
    for (var i = 0; i < surfaces.length; i += 1) {
      var surface = surfaces[i];
      if (surface.kind === 'furniture' && layer !== 'small') continue;
      if (surface.kind === 'rug' && layer === 'rug') continue;
      if (dims.w > surface.w || dims.d > surface.d) continue;

      var cursor = surface.z ? renderer.screenToIsoAtZ(x, y, surface.z) : floorPoint;
      if (surface.kind === 'furniture') {
        if (cursor.gx < surface.x || cursor.gx > surface.x + surface.w ||
            cursor.gy < surface.y || cursor.gy > surface.y + surface.d) continue;
      } else if (surface.kind === 'rug') {
        // 家具底座能完整落在地毯上时才把地毯当作支撑面，跨边摆放交给地板检查。
        var left = Math.round(cursor.gx - dims.w / 2);
        var top = Math.round(cursor.gy - dims.d / 2);
        if (left < surface.x || left + dims.w > surface.x + surface.w ||
            top < surface.y || top + dims.d > surface.y + surface.d) continue;
      }
      var placement = Model.findBestPlacement(state, item.catalogId, cursor.gx, cursor.gy, item.rot, item.uid, surface.z, surface, true);
      placement.catalogId = item.catalogId;
      return placement;
    }
    return null;
  }

  function bindCanvasEvents() {
    function startPointer(e, pending) {
      if (AudioMgr) AudioMgr.unlock();
      if (activeSheet || carrying || closeup.active() || e.button !== 0) return;
      var pt = getCanvasCoords(e.clientX, e.clientY);
      pointers[e.pointerId] = { x: pt.x, y: pt.y, type: e.pointerType };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (err) {
        // 忽略模拟事件无 capture 的情况
      }

      var pids = Object.keys(pointers);
      if (pids.length === 2) {
        dragCtx = null;
        renderer.setDragPreview(null);
        unpackGhost.hidden = true;
        pinchStartDist = getPinchDistance();
        pinchStartZoom = renderer.getCamera().zoom;
        return;
      }
      if (pids.length > 2) return;

      var hit = pending ? null : renderer.hitTest(pt.x, pt.y);
      if (visiting && hit && Model.getItemMeta(hit.catalogId).interaction !== 'cat') hit = null;
      var cam = renderer.getCamera();
      dragCtx = {
        pointerId: e.pointerId,
        startX: pt.x,
        startY: pt.y,
        moved: false,
        hitItem: hit,
        unpackedCatalogId: pending ? pending.catalogId : null,
        startPanX: cam.panX,
        startPanY: cam.panY,
        isTouch: e.pointerType === 'touch',
        movingUids: null
      };

      if (!visiting && hit && hit.catalogId !== 'cardboard_box') {
        var dims = Model.getEffectiveDims(hit);
        var center = renderer.isoToScreen(hit.x + dims.w / 2, hit.y + dims.d / 2, hit.z);
        if (Model.getItemMeta(hit.catalogId).layer === 'wall') {
          center = hit.rot % 2 ? renderer.isoToScreen(hit.x + dims.w / 2, 0, hit.z) :
            renderer.isoToScreen(0, hit.y + dims.d / 2, hit.z);
        }
        // 记住手指按住的位置，拖沙发边缘时沙发不会突然跳到手指正下方。
        dragCtx.grabX = pt.x - center.x;
        dragCtx.grabY = pt.y - center.y;
        dragCtx.movingUids = Model.collectSubtreeUids(state, hit.uid);
      }
    }
    canvas.addEventListener('pointerdown', function (e) {
      startPointer(e, null);
    });
    unpackItem.addEventListener('pointerdown', function (e) {
      var pending = Model.getPendingUnpack(state);
      if (pending && !unpackTray.hidden) startPointer(e, pending);
    });

    window.addEventListener('pointermove', function (e) {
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
        if (dragCtx.unpackedCatalogId || dragCtx.movingUids) toastEl.hidden = true;
        if (dragCtx.unpackedCatalogId) {
          if (AudioMgr) AudioMgr.pickup();
        } else if (dragCtx.hitItem) {
          var meta = Model.getItemMeta(dragCtx.hitItem.catalogId);
          if (meta && meta.layer !== 'box') {
            if (AudioMgr) AudioMgr.pickup();
            selectItem(dragCtx.hitItem.uid);
          }
        }
      }

      if (!dragCtx.moved) return;

      if (dragCtx.unpackedCatalogId) {
        var unpackPlacement = getUnpackPlacement(e, pt, dragCtx);
        if (unpackPlacement) {
          unpackPlacement.catalogId = dragCtx.unpackedCatalogId;
          unpackPlacement.liftPx = dragCtx.isTouch ? 34 : 16;
        }
        renderer.setDragPreview(unpackPlacement);
        unpackGhost.hidden = !!unpackPlacement;
        if (!unpackPlacement) {
          unpackGhost.style.left = pt.x + 'px';
          unpackGhost.style.top = (pt.y - (dragCtx.isTouch ? 20 : 4)) + 'px';
        }
        return;
      }

      if (dragCtx.movingUids) {
        var placement = getRoomDragPlacement(e, pt, dragCtx);
        if (placement) placement.catalogId = dragCtx.hitItem.catalogId;
        renderer.setDragPreview({
          placement: placement,
          movingUids: dragCtx.movingUids,
          offsetX: dx,
          offsetY: dy
        });
        return;
      }

      // 空白区域拖动平移微缩盒视野
      renderer.setCamera({
        panX: dragCtx.startPanX + dx,
        panY: dragCtx.startPanY + dy
      });
    });

    function finishPointer(e) {
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) pinchStartDist = 0;
      if (!dragCtx || dragCtx.pointerId !== e.pointerId) return;
      var ctxCopy = dragCtx;
      dragCtx = null;
      renderer.setDragPreview(null);
      unpackGhost.hidden = true;
      if (e.type !== 'pointerup') return;

      if (ctxCopy.unpackedCatalogId) {
        if (ctxCopy.moved && !placeUnpackedItem(getUnpackPlacement(e, getCanvasCoords(e.clientX, e.clientY), ctxCopy))) {
          showToast('这里放不下哦，换个空位试试');
        }
        return;
      }

      if (ctxCopy.moved && ctxCopy.movingUids) {
        var placement = getRoomDragPlacement(e, getCanvasCoords(e.clientX, e.clientY), ctxCopy);
        if (Model.applyPlacement(state, ctxCopy.hitItem.uid, placement)) {
          var meta = Model.getItemMeta(ctxCopy.hitItem.catalogId);
          if (AudioMgr) AudioMgr.place(meta ? meta.sound : 'wood');
          if (Bridge && Bridge.haptic) Bridge.haptic('light');
          if (renderer) renderer.triggerBounce(ctxCopy.hitItem.uid);
          reactToPlacement(ctxCopy.hitItem);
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
            if (!visiting) selectItem(hit.uid);
            triggerItemInteraction(hit);
          }
        } else if (!visiting && e.target === canvas) {
          var position = getCanvasCoords(e.clientX, e.clientY);
          var floorPoint = renderer.screenToIsoAtZ(position.x, position.y, 0);
          var side = floorPoint.gy - floorPoint.gx;
          if (side >= 4.2 && side <= 10.8 && floorPoint.gx < -1.5 && floorPoint.gx > -8.5) openDaily('window');
          selectItem(null);
        }
      }
    }

    window.addEventListener('pointerup', finishPointer);
    window.addEventListener('pointercancel', finishPointer);
    window.addEventListener('lostpointercapture', finishPointer);

    // 桌面端滚轮缩放
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var cur = renderer.getCamera().zoom;
      var delta = e.deltaY > 0 ? -0.1 : 0.1;
      renderer.setCamera({ zoom: cur + delta });
    }, { passive: false });
  }

  function bindUiEvents() {
    document.getElementById('home-more').addEventListener('click', function () { openSheet('more', '小屋菜单'); });
    unpackAuto.addEventListener('click', function () {
      var pending = Model.getPendingUnpack(state);
      if (!pending || dragCtx) return;
      if (AudioMgr) AudioMgr.unlock();
      if (!placeUnpackedItem(Model.findAutoSpotForCatalog(state, pending.catalogId))) {
        showToast('暂时找不到位置，先挪一挪其他物品吧');
      }
    });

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

    document.getElementById('sel-daily').addEventListener('click', function () {
      var item = Model.findItemByUid(state, selectedUid);
      var activity = item && itemDaily(item);
      if (activity) openDaily(activity);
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
          state = Model.validateHouse(res.value);
        } else if (res && res.status === 'error') saveReadFailed = true;
      } catch (err) {
        saveReadFailed = true;
      }
    }

    await applyVisitFromLaunch();
    renderer = IsoHome.createRenderer(canvas, function () {
      if (startupEl) startupEl.hidden = true;
      if (studio) studio.setAttribute('aria-busy', 'false');
    });
    renderer.setState(state);
    renderer.start();

    bindCanvasEvents();
    bindUiEvents();
    updateHud();
    if (saveReadFailed && !visiting) showToast('存档读取失败，本次体验不会写入，请退出重试', 4500);
    startCatAutonomousRoutine();

    window.IsoHomeDebug = {
      ready: function () { return !!(renderer && renderer.isReady()); },
      state: function () { return state; },
      setMood: function (m) { setMood(m); },
      isoToScreen: function (x, y, z) { return renderer.isoToScreen(x, y, z); },
      hitTest: function (x, y) { return renderer.hitTest(x, y); },
      unpackBox: function (boxUid) {
        var item = Model.findItemByUid(state, boxUid);
        if (item) handleBoxTap(item);
      },
      stage: function () { return document.getElementById('unpack-closeup').dataset.phase; },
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
