(function (root) {
  'use strict';

  var IsoHome = root.IsoHome = root.IsoHome || {};

  function getCatalogModule() {
    if (IsoHome.Catalog) return IsoHome.Catalog;
    if (typeof require === 'function') {
      require('./v5-catalog.js');
      return IsoHome.Catalog;
    }
    return null;
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultState() {
    var cat = getCatalogModule();
    return {
      version: 5,
      roomName: '奶油微缩家',
      mood: 'afternoon',
      wallTheme: 'cream_plaster',
      floorTheme: 'honey_herringbone',
      nextUid: 100,
      bag: [],
      customPhotos: {},
      unlockedMoments: [],
      unpackedTotal: 0,
      pendingBoxUid: null,
      completedBoxes: [],
      items: [
        {
          uid: 'f_bed',
          catalogId: 'cream_bed',
          x: 0,
          y: 0,
          z: 0,
          rot: 0,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_bookshelf',
          catalogId: 'oak_bookshelf',
          x: 7,
          y: 0,
          z: 0,
          rot: 1,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_desk',
          catalogId: 'oak_desk',
          x: 0,
          y: 6,
          z: 0,
          rot: 0,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_rug',
          catalogId: 'plaid_rug',
          x: 7,
          y: 5,
          z: 0,
          rot: 0,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_sofa',
          catalogId: 'cream_sofa',
          x: 11,
          y: 1,
          z: 0,
          rot: 1,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_table',
          catalogId: 'coffee_table',
          x: 8,
          y: 6,
          z: 0.03,
          rot: 0,
          supportUid: 'f_rug'
        },
        {
          uid: 'f_cat',
          catalogId: 'orange_cat',
          x: 9,
          y: 11,
          z: 0,
          rot: 0,
          supportUid: 'room_floor'
        },
        {
          uid: 'f_cork',
          catalogId: 'cork_board',
          x: 12,
          y: 0,
          z: 1.55,
          rot: 1,
          supportUid: 'wall_right'
        },
        {
          uid: 'box_desk',
          catalogId: 'cardboard_box',
          x: 1,
          y: 13,
          z: 0,
          rot: 0,
          supportUid: 'room_floor',
          boxTheme: 'box_desk',
          boxItems: cat.BOX_THEMES.box_desk.items.slice()
        },
        {
          uid: 'box_tea',
          catalogId: 'cardboard_box',
          x: 4,
          y: 13,
          z: 0,
          rot: 0,
          supportUid: 'room_floor',
          boxTheme: 'box_tea',
          boxItems: cat.BOX_THEMES.box_tea.items.slice()
        },
        {
          uid: 'box_cozy',
          catalogId: 'cardboard_box',
          x: 13,
          y: 12,
          z: 0,
          rot: 0,
          supportUid: 'room_floor',
          boxTheme: 'box_cozy',
          boxItems: cat.BOX_THEMES.box_cozy.items.slice()
        }
      ]
    };
  }

  var ROOM_NAMES = { bedroom: '奶油主卧', living: '阳光大客厅', sanctuary: '玻璃花房' };
  var ROOM_COSTS = { living: 45, sanctuary: 90 };
  var PORCH_VIEWS = { city: '城市', stream: '溪流', sakura: '樱花' };

  // 当前房间沿用原有家具接口，保存时只写 rooms，避免同一份布置保存两次。
  function attachRoomAccessors(state) {
    ['items', 'roomName', 'mood', 'wallTheme', 'floorTheme'].forEach(function (key) {
      Object.defineProperty(state, key, {
        configurable: true,
        get: function () { return state.rooms[state.activeRoom][key]; },
        set: function (value) { state.rooms[state.activeRoom][key] = value; }
      });
    });
    Object.defineProperty(state, 'pendingBoxUid', {
      configurable: true,
      get: function () { return state.pendingItem ? state.pendingItem.boxUid : null; },
      set: function (uid) {
        if (!uid) {
          state.pendingItem = null;
          return;
        }
        var box = findItemByUid(state, uid);
        state.pendingItem = { room: state.activeRoom, boxUid: uid, catalogId: box && box.boxItems && box.boxItems[0] };
      }
    });
    return state;
  }

  function createHouse(legacy) {
    var source = legacy || createDefaultState();
    var furniture = createDefaultState().items;
    var bedroom = source.items;
    if (!legacy) {
      bedroom = bedroom.filter(function (item) {
        return ['f_bed', 'f_desk', 'f_cork', 'f_cat', 'box_cozy', 'box_desk'].indexOf(item.uid) !== -1;
      });
      bedroom.forEach(function (item) { if (item.boxItems) item.opened = false; });
    }
    var rooms = {
      bedroom: { unlocked: true, roomName: legacy ? source.roomName : ROOM_NAMES.bedroom, mood: source.mood,
        wallTheme: source.wallTheme, floorTheme: source.floorTheme, items: bedroom },
      living: { unlocked: false, roomName: ROOM_NAMES.living, mood: 'afternoon',
        wallTheme: 'cream_plaster', floorTheme: 'cream_oak', items: furniture.filter(function (item) {
          return ['f_bookshelf', 'f_rug', 'f_sofa', 'f_table'].indexOf(item.uid) !== -1;
        }) },
      sanctuary: { unlocked: false, roomName: ROOM_NAMES.sanctuary, mood: 'sunset',
        wallTheme: 'sage_mist', floorTheme: 'cream_oak', items: [] }
    };
    var pendingBox = source.pendingBoxUid && bedroom.find(function (item) { return item.uid === source.pendingBoxUid; });
    if (legacy) bedroom.forEach(function (item) {
      if (item.boxItems) {
        var theme = getCatalogModule().BOX_THEMES[item.boxTheme];
        item.opened = item.opened === true || item === pendingBox || !!(theme && item.boxItems.length < theme.items.length);
      }
    });
    return attachRoomAccessors({
      version: 5, activeRoom: 'bedroom', rooms: rooms, nextUid: source.nextUid,
      bag: source.bag, customPhotos: source.customPhotos, unlockedMoments: source.unlockedMoments,
      completedBoxes: source.completedBoxes, unpackedTotal: source.unpackedTotal,
      stars: 0, freeBlindBags: 0, porchQueue: [], porchView: 'sakura', catName: '橘宝', notes: [], moments: {},
      pendingItem: pendingBox ? { room: 'bedroom', boxUid: pendingBox.uid, catalogId: pendingBox.boxItems[0] } : null
    });
  }

  function validateHouse(raw) {
    var house = createHouse();
    if (!raw || raw.version !== 5) return house;
    if (!raw.rooms) return Array.isArray(raw.items) ? createHouse(validateState(raw)) : house;
    var global = validateState(Object.assign({}, raw, { items: [] }));
    ['nextUid', 'bag', 'customPhotos', 'unlockedMoments', 'completedBoxes', 'unpackedTotal'].forEach(function (key) {
      house[key] = global[key];
    });
    Object.keys(house.rooms).forEach(function (id) {
      var room = raw.rooms[id];
      if (!room || !Array.isArray(room.items)) return;
      var valid = validateState(Object.assign({}, room, { version: 5 }));
      house.rooms[id] = {
        unlocked: id === 'bedroom' || room.unlocked === true, roomName: valid.roomName, mood: valid.mood,
        wallTheme: valid.wallTheme, floorTheme: valid.floorTheme,
        items: room.items.filter(function (item) { return item && getItemMeta(item.catalogId); }).map(cloneJson)
      };
    });
    if (ROOM_NAMES[raw.activeRoom] && house.rooms[raw.activeRoom].unlocked) house.activeRoom = raw.activeRoom;
    house.stars = Number.isSafeInteger(raw.stars) && raw.stars > 0 ? raw.stars : 0;
    if (Object.prototype.hasOwnProperty.call(PORCH_VIEWS, raw.porchView)) house.porchView = raw.porchView;
    house.freeBlindBags = Number.isSafeInteger(raw.freeBlindBags) && raw.freeBlindBags > 0 ? raw.freeBlindBags : 0;
    house.catName = typeof raw.catName === 'string' && raw.catName.trim() ? Array.from(raw.catName.trim()).slice(0, 6).join('') : '橘宝';
    house.ragdollRewarded = raw.ragdollRewarded === true;
    if (Array.isArray(raw.notes)) house.notes = raw.notes.filter(function (note) {
      return note && ROOM_NAMES[note.room] && typeof note.text === 'string' && ['cream', 'peach', 'sage', 'yellow'].indexOf(note.color) !== -1;
    }).map(function (note) { return { room: note.room, color: note.color, text: Array.from(note.text).slice(0, 20).join('') }; }).slice(-36);
    if (raw.moments && typeof raw.moments === 'object') house.moments = cloneJson(raw.moments);
    if (Array.isArray(raw.porchQueue)) house.porchQueue = raw.porchQueue.filter(function (order) {
      return order && typeof order.id === 'string' && Array.isArray(order.items) && order.items.length &&
        order.items.every(function (id) { return !!getItemMeta(id) && id !== 'cardboard_box'; });
    });
    var pending = raw.pendingItem;
    if (pending && ROOM_NAMES[pending.room]) {
      var box = house.rooms[pending.room].items.find(function (item) { return item.uid === pending.boxUid; });
      if (box && box.catalogId === 'cardboard_box' && box.boxItems && getItemMeta(box.boxItems[0])) {
        box.opened = true;
        house.pendingItem = { room: pending.room, boxUid: pending.boxUid, catalogId: box.boxItems[0] };
      }
    }
    return house;
  }

  function queueOrder(state, theme, items, price) {
    if (!Array.isArray(items) || !items.length || items.some(function (id) { return !getItemMeta(id) || id === 'cardboard_box'; }) ||
        !Number.isSafeInteger(price) || price < 0 || state.stars < price) return null;
    state.stars -= price;
    var order = { id: 'order_' + state.nextUid++, boxTheme: theme, items: items.slice(), orderedAt: Math.floor(Date.now() / 1000) };
    state.porchQueue.push(order);
    return order;
  }

  // 抱箱失败时订单仍留在门口，玩家清出地板空位后可以重试。
  function receiveOrder(state, id) {
    var index = state.porchQueue.findIndex(function (order) { return order.id === id; });
    if (index === -1) return { error: 'missing' };
    var boxes = state.items.filter(function (item) { return item.catalogId === 'cardboard_box' && item.boxItems && item.boxItems.length; });
    if (boxes.length >= 3) return { error: 'limit' };
    var floor = getAllSurfaces(state).find(function (surface) { return surface.uid === 'room_floor'; });
    var dims = getEffectiveDims('cardboard_box', 0);
    for (var y = floor.d - dims.d; y >= 0; y -= 1) {
      for (var x = 0; x <= floor.w - dims.w; x += 1) {
        if (!isAreaFreeOnSurface(state, floor, x, y, dims.w, dims.d, 0, 'box', {})) continue;
        var order = state.porchQueue.splice(index, 1)[0];
        var box = { uid: order.id, catalogId: 'cardboard_box', x: x, y: y, z: 0, rot: 0, supportUid: 'room_floor',
          boxTheme: order.boxTheme, boxItems: order.items.slice(), opened: false };
        state.items.push(box);
        return { box: box };
      }
    }
    return { error: 'space' };
  }

  function unlockRoom(state, id) {
    var cost = ROOM_COSTS[id];
    if (!cost || state.rooms[id].unlocked || state.stars < cost) return false;
    state.stars -= cost;
    state.rooms[id].unlocked = true;
    if (id === 'living' && !state.ragdollRewarded && getItemMeta('ragdoll_cat')) {
      state.ragdollRewarded = true;
      state.bag.push({ catalogId: 'ragdoll_cat' });
    }
    return true;
  }

  function createVisit(state) {
    var rooms = {};
    var catalog = [];
    Object.keys(ROOM_NAMES).forEach(function (id) {
      var room = state.rooms[id];
      if (!room.unlocked) return;
      // 只发送房间布置和配色，访客看不到自选照片、便签、订单或存档进度。
      var items = room.items.filter(function (item) { return item.catalogId !== 'custom_photo' && item.catalogId !== 'cardboard_box'; });
      var indices = {};
      items.forEach(function (item, index) { indices[item.uid] = index; });
      rooms[id] = [room.mood, room.wallTheme, room.floorTheme, items.map(function (item) {
        var type = catalog.indexOf(item.catalogId);
        if (type === -1) type = catalog.push(item.catalogId) - 1;
        var support = Object.prototype.hasOwnProperty.call(indices, item.supportUid) ? indices[item.supportUid] :
          ({ room_windowsill: -2, wall_left: -3, wall_right: -4 })[item.supportUid] || -1;
        return [type, item.x, item.y, item.z, item.rot || 0, item.lit ? 1 : 0, support];
      })];
    });
    var json = JSON.stringify({ v: 2, c: catalog, rooms: rooms });
    return new Blob([json]).size < 1800 ? json : null;
  }

  function readVisit(raw) {
    if (typeof raw !== 'string' || new Blob([raw]).size >= 1800) return null;
    var payload;
    try { payload = JSON.parse(raw); } catch (error) { return null; }
    if (!payload || [1, 2].indexOf(payload.v) === -1 || !payload.rooms || !Array.isArray(payload.rooms.bedroom) ||
        (payload.v === 2 && !Array.isArray(payload.c))) return null;
    var house = createHouse();
    var cat = getCatalogModule();
    Object.keys(ROOM_NAMES).forEach(function (id) {
      var room = house.rooms[id];
      var source = payload.rooms[id];
      if (!Array.isArray(source) || !Array.isArray(source[3])) return;
      room.unlocked = true;
      room.mood = cat.WEATHER_MOODS[source[0]] ? source[0] : room.mood;
      room.wallTheme = cat.WALL_THEMES[source[1]] ? source[1] : room.wallTheme;
      room.floorTheme = cat.FLOOR_THEMES[source[2]] ? source[2] : room.floorTheme;
      room.items = source[3].map(function (item, index) {
        if (!Array.isArray(item) || item.length !== (payload.v === 2 ? 7 : 6)) return null;
        var catalogId = payload.v === 2 ? payload.c[item[0]] : item[0];
        if (!getItemMeta(catalogId) || catalogId === 'custom_photo' || catalogId === 'cardboard_box' ||
            !item.slice(1, 5).every(function (n) { return Number.isFinite(n) && n >= 0 && n <= cat.GRID_MAX; })) return null;
        var specialSupport = { '-2': 'room_windowsill', '-3': 'wall_left', '-4': 'wall_right' };
        return { uid: 'guest_' + index, catalogId: catalogId, x: item[1], y: item[2], z: item[3],
          rot: item[4] % 2 === 1 ? 1 : 0, lit: item[5] === 1,
          supportUid: Number.isInteger(item[6]) && item[6] >= 0 && item[6] < index ? 'guest_' + item[6] :
            specialSupport[item[6]] || 'room_floor' };
      }).filter(Boolean);
    });
    return house;
  }

  function getItemMeta(catalogId) {
    var cat = getCatalogModule();
    return cat.CATALOG[catalogId] || null;
  }

  function getEffectiveDims(itemOrCatalogId, rot) {
    var catalogId = typeof itemOrCatalogId === 'string' ? itemOrCatalogId : itemOrCatalogId.catalogId;
    var r = typeof rot === 'number' ? rot : (itemOrCatalogId.rot || 0);
    var meta = getItemMeta(catalogId);
    if (!meta) return { w: 1, d: 1, h: 1 };
    if (r % 2 === 1) {
      return { w: meta.d, d: meta.w, h: meta.h };
    }
    return { w: meta.w, d: meta.d, h: meta.h };
  }

  function getItemSurfaces(item) {
    var meta = getItemMeta(item.catalogId);
    if (!meta || !meta.surfaces || !meta.surfaces.length) return [];
    var rot = (item.rot || 0) % 2;
    var out = [];
    for (var i = 0; i < meta.surfaces.length; i += 1) {
      var s = meta.surfaces[i];
      var sw = rot ? s.d : s.w;
      var sd = rot ? s.w : s.d;
      var ox = rot ? s.oy : s.ox;
      var oy = rot ? (meta.w - s.ox - s.w) : s.oy;
      out.push({
        uid: item.uid,
        catalogId: item.catalogId,
        surfaceId: s.id,
        label: s.label,
        x: item.x + ox,
        y: item.y + oy,
        w: sw,
        d: sd,
        z: Number((item.z + s.zOffset).toFixed(3)),
        kind: meta.layer === 'rug' ? 'rug' : 'furniture'
      });
    }
    return out;
  }

  function getAllSurfaces(state, excludeUids) {
    var cat = getCatalogModule();
    var excluded = excludeUids || {};
    var list = cat.BUILTIN_SURFACES.map(function (surface) {
      return surface.uid === 'room_windowsill' && state.activeRoom === 'living' ? Object.assign({}, surface, { y: 3, d: 9 }) : surface;
    });
    for (var i = 0; i < state.items.length; i += 1) {
      var it = state.items[i];
      if (excluded[it.uid]) continue;
      var surfs = getItemSurfaces(it);
      for (var j = 0; j < surfs.length; j += 1) {
        list.push(surfs[j]);
      }
    }
    // 优先尝试高处家具表面，其次地毯，最后地板
    list.sort(function (a, b) {
      return b.z - a.z;
    });
    return list;
  }

  function boxesOverlapXY(ax, ay, aw, ad, bx, by, bw, bd) {
    return ax < bx + bw && ax + aw > bx && ay < by + bd && ay + ad > by;
  }

  // 收集跟随母家具一起移动的后代物品 uid（排除自身）
  function collectSubtreeUids(state, rootUid) {
    var map = {};
    map[rootUid] = true;
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < state.items.length; i += 1) {
        var it = state.items[i];
        if (!map[it.uid] && it.supportUid && map[it.supportUid]) {
          // 地毯上的独立家具在拖动地毯时不绑死移动，只有高处家具上的摆件随母家具移动
          var rootItem = findItemByUid(state, it.supportUid);
          var rootMeta = rootItem ? getItemMeta(rootItem.catalogId) : null;
          if (rootMeta && rootMeta.layer !== 'rug') {
            map[it.uid] = true;
            changed = true;
          }
        }
      }
    }
    return map;
  }

  function findItemByUid(state, uid) {
    for (var i = 0; i < state.items.length; i += 1) {
      if (state.items[i].uid === uid) return state.items[i];
    }
    return null;
  }

  function isAreaFreeOnSurface(state, targetSurface, x, y, w, d, z, layer, excludedMap) {
    var cat = getCatalogModule();
    if (x < 0 || y < 0 || x + w > cat.GRID_MAX || y + d > cat.GRID_MAX) {
      return false;
    }
    if (x < targetSurface.x || y < targetSurface.y ||
        x + w > targetSurface.x + targetSurface.w ||
        y + d > targetSurface.y + targetSurface.d) {
      return false;
    }

    // 检查同一平面高度的物品碰撞（地毯不阻挡上层家具，也不被上层家具阻挡，只与同类地毯互斥）
    for (var i = 0; i < state.items.length; i += 1) {
      var other = state.items[i];
      if (excludedMap[other.uid]) continue;
      var otherMeta = getItemMeta(other.catalogId);
      if (!otherMeta || otherMeta.layer === 'wall') continue;

      if (layer === 'rug') {
        if (otherMeta.layer === 'rug') {
          var od = getEffectiveDims(other);
          if (boxesOverlapXY(x, y, w, d, other.x, other.y, od.w, od.d)) return false;
        }
        continue;
      }
      if (otherMeta.layer === 'rug') continue;

      // 如果是待落位的支撑面自身（例如茶几），允许放在它的上面
      if (other.uid === targetSurface.uid) continue;

      var dims = getEffectiveDims(other);
      if (!boxesOverlapXY(x, y, w, d, other.x, other.y, dims.w, dims.d)) continue;

      // 高度有交叠则冲突；地板物体不能穿透地板上的其他大件
      var itemHeight = 0.5;
      var otherTop = other.z + dims.h;
      var itemTop = z + itemHeight;
      var zOverlap = Math.abs(other.z - z) < 0.25 || (z < otherTop - 0.05 && itemTop > other.z + 0.05);
      if (zOverlap) return false;
    }

    return true;
  }

  function canSurfaceHostLayer(surface, layer) {
    if (layer === 'rug') {
      return surface.uid === 'room_floor';
    }
    if (layer === 'floor' || layer === 'box') {
      return surface.uid === 'room_floor' || surface.kind === 'rug';
    }
    if (layer === 'small') {
      return true;
    }
    return false;
  }

  // 墙饰吸附：靠左后墙 (gx=0, rot=0) 或靠右后墙 (gy=0, rot=1)
  function findWallPlacement(state, catalogId, gx, gy, gz, excludeUid, exact) {
    var cat = getCatalogModule();
    var meta = getItemMeta(catalogId);
    if (!meta) return { ok: false };
    var useRightWall = gx > gy;
    var rot = useRightWall ? 1 : 0;
    var dims = getEffectiveDims(catalogId, rot);
    var zClamped = Math.max(1.15, Math.min(2.55, typeof gz === 'number' ? gz : 1.65));
    var requestedX = Math.round(gx - (exact ? dims.w / 2 : 0));
    var requestedY = Math.round(gy - (exact ? dims.d / 2 : 0));
    var x = useRightWall ? Math.max(0, Math.min(cat.GRID_MAX - dims.w, requestedX)) : 0;
    var y = useRightWall ? 0 : Math.max(0, Math.min(cat.GRID_MAX - dims.d, requestedY));
    var ok = !exact || (Math.abs(gz - zClamped) < 0.05 &&
      (useRightWall ? x === requestedX : y === requestedY));

    // 避开左后墙窗户区域 y ∈ [3, 11]
    var windowEnd = state.activeRoom === 'living' ? 12 : 11;
    if (!useRightWall && y + dims.d > 3 && y < windowEnd) {
      if (exact) {
        ok = false;
      } else {
        y = y < 7 ? Math.max(0, 3 - dims.d) : windowEnd;
        if (y + dims.d > cat.GRID_MAX) ok = false;
      }
    }

    for (var i = 0; i < state.items.length; i += 1) {
      var other = state.items[i];
      if (other.uid === excludeUid) continue;
      var oMeta = getItemMeta(other.catalogId);
      if (!oMeta || oMeta.layer !== 'wall') continue;
      if ((other.rot % 2) !== rot) continue;
      var od = getEffectiveDims(other);
      if (boxesOverlapXY(x, y, dims.w, dims.d, other.x, other.y, od.w, od.d) &&
          Math.abs(other.z - zClamped) < Math.max(dims.h, od.h) * 0.75) {
        ok = false;
        break;
      }
    }

    return {
      ok: ok,
      x: x,
      y: y,
      z: Number(zClamped.toFixed(2)),
      rot: rot,
      supportUid: useRightWall ? 'wall_right' : 'wall_left'
    };
  }

  function findBestPlacement(state, catalogId, rawGx, rawGy, rot, excludeUid, rawGz, targetSurface, exact) {
    var cat = getCatalogModule();
    var meta = getItemMeta(catalogId);
    if (!meta) return { ok: false };

    if (meta.layer === 'wall') {
      return findWallPlacement(state, catalogId, rawGx, rawGy, rawGz, excludeUid, exact);
    }

    var r = meta.rotatable ? (rot % 2) : 0;
    var dims = getEffectiveDims(catalogId, r);
    var excludedMap = excludeUid ? collectSubtreeUids(state, excludeUid) : {};
    var surfaces = targetSurface ? [targetSurface] : getAllSurfaces(state, excludedMap);

    // 根据指针坐标对齐物体中心
    var baseX = Math.round(rawGx - dims.w / 2);
    var baseY = Math.round(rawGy - dims.d / 2);

    var bestFallback = null;
    for (var i = 0; i < surfaces.length; i += 1) {
      var surf = surfaces[i];
      if (!canSurfaceHostLayer(surf, meta.layer)) continue;
      if (dims.w > surf.w || dims.d > surf.d) continue;

      var sx = Math.max(surf.x, Math.min(surf.x + surf.w - dims.w, baseX));
      var sy = Math.max(surf.y, Math.min(surf.y + surf.d - dims.d, baseY));
      // 地面按玩家指定的格子摆。超出边缘时标为不可放，避免家具吸回远处。
      if (exact && surf.kind !== 'furniture') {
        sx = baseX;
        sy = baseY;
      }
      var distFromCursor = Math.abs((sx + dims.w / 2) - rawGx) + Math.abs((sy + dims.d / 2) - rawGy);

      // 高处支撑面只在光标落入其范围内（允许 0.55 半格轻吸附容差）时才捕获，避免窗台抢走书桌上的物品
      if (surf.z > 0.1) {
        var outsideX = rawGx < surf.x - 0.55 || rawGx > surf.x + surf.w + 0.55;
        var outsideY = rawGy < surf.y - 0.55 || rawGy > surf.y + surf.d + 0.55;
        if (outsideX || outsideY || distFromCursor > 2.4) continue;
      }

      if (!bestFallback) {
        bestFallback = { ok: false, x: sx, y: sy, z: surf.z, rot: r, supportUid: surf.uid };
      }

      if (isAreaFreeOnSurface(state, surf, sx, sy, dims.w, dims.d, surf.z, meta.layer, excludedMap)) {
        return {
          ok: true,
          x: sx,
          y: sy,
          z: surf.z,
          rot: r,
          supportUid: surf.uid,
          surfaceLabel: surf.label
        };
      }

      if (exact) continue;

      // 局部微调 1 格搜索空闲点
      var offsets = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1]];
      for (var k = 0; k < offsets.length; k += 1) {
        var tx = sx + offsets[k][0];
        var ty = sy + offsets[k][1];
        if (isAreaFreeOnSurface(state, surf, tx, ty, dims.w, dims.d, surf.z, meta.layer, excludedMap)) {
          return {
            ok: true,
            x: tx,
            y: ty,
            z: surf.z,
            rot: r,
            supportUid: surf.uid,
            surfaceLabel: surf.label
          };
        }
      }
    }

    if (bestFallback) return bestFallback;
    return {
      ok: false,
      x: Math.max(0, Math.min(cat.GRID_MAX - dims.w, baseX)),
      y: Math.max(0, Math.min(cat.GRID_MAX - dims.d, baseY)),
      z: 0,
      rot: r,
      supportUid: 'room_floor'
    };
  }

  function findAutoSpotForCatalog(state, catalogId, companion) {
    var cat = getCatalogModule();
    var meta = getItemMeta(catalogId);
    if (!meta) return null;

    if (meta.layer === 'wall') {
      for (var wy = 11; wy <= 13; wy += 1) {
        var wr = findWallPlacement(state, catalogId, 0, wy, 1.65, null);
        if (wr.ok) return wr;
      }
      for (var wx = 7; wx <= 13; wx += 1) {
        var wl = findWallPlacement(state, catalogId, wx, 0, 1.65, null);
        if (wl.ok) return wl;
      }
      return findWallPlacement(state, catalogId, 11, 0, 1.65, null);
    }

    var surfaces = getAllSurfaces(state, {});
    if (companion) {
      // 小猫换房时先找容易走上去的表面。
      surfaces = surfaces.filter(function (surface) {
        return surface.kind === 'rug' || surface.catalogId === 'cream_sofa' || surface.uid === 'room_floor';
      }).sort(function (a, b) {
        function rank(surface) { return surface.kind === 'rug' ? 0 : surface.catalogId === 'cream_sofa' ? 1 : 2; }
        return rank(a) - rank(b);
      });
    }
    var dims = getEffectiveDims(catalogId, 0);
    for (var s = 0; s < surfaces.length; s += 1) {
      var surf = surfaces[s];
      if (!canSurfaceHostLayer(surf, meta.layer)) continue;
      for (var gy = surf.y; gy <= surf.y + surf.d - dims.d; gy += 1) {
        for (var gx = surf.x; gx <= surf.x + surf.w - dims.w; gx += 1) {
          if (isAreaFreeOnSurface(state, surf, gx, gy, dims.w, dims.d, surf.z, meta.layer, {})) {
            return {
              ok: true,
              x: gx,
              y: gy,
              z: surf.z,
              rot: 0,
              supportUid: surf.uid,
              surfaceLabel: surf.label
            };
          }
        }
      }
    }
    return { ok: false, x: Math.floor(cat.GRID_MAX / 2), y: Math.floor(cat.GRID_MAX / 2), z: 0, rot: 0, supportUid: 'room_floor' };
  }

  function applyPlacement(state, uid, placement) {
    var item = findItemByUid(state, uid);
    if (!item || !placement || !placement.ok) return false;
    var dx = placement.x - item.x;
    var dy = placement.y - item.y;
    var dz = placement.z - item.z;
    var oldRot = item.rot || 0;
    var newRot = typeof placement.rot === 'number' ? placement.rot : oldRot;

    var meta = getItemMeta(item.catalogId);
    // 带动摆在母家具上的子物品一起平移（若旋转则按自身底座中心同步变换）
    var children = [];
    for (var i = 0; i < state.items.length; i += 1) {
      if (state.items[i].supportUid === uid) {
        children.push(state.items[i]);
      }
    }

    if (meta && meta.layer === 'rug') {
      var rugDims = getEffectiveDims(item, newRot);
      // 地毯可以单独挪走，超出新地毯范围的家具留在原处，改由地板支撑。
      children.forEach(function (child) {
        var dims = getEffectiveDims(child);
        if (child.x >= placement.x && child.x + dims.w <= placement.x + rugDims.w &&
            child.y >= placement.y && child.y + dims.d <= placement.y + rugDims.d) return;
        var height = child.z;
        child.z = 0;
        child.supportUid = 'room_floor';
        var childUids = collectSubtreeUids(state, child.uid);
        state.items.forEach(function (prop) {
          if (prop.uid !== child.uid && childUids[prop.uid]) prop.z = Number((prop.z - height).toFixed(3));
        });
      });
      children = [];
    }

    if (oldRot !== newRot && meta && meta.surfaces && meta.surfaces.length && children.length) {
      var oldDims = getEffectiveDims(item.catalogId, oldRot);
      for (var c = 0; c < children.length; c += 1) {
        var child = children[c];
        var cd = getEffectiveDims(child);
        var relX = child.x - item.x;
        var relY = child.y - item.y;
        // 沿主对角映射交换局部坐标，确保留在旋转后的支撑面内
        var nextRelX = relY;
        var nextRelY = Math.max(0, oldDims.w - relX - cd.w);
        child.x = placement.x + nextRelX;
        child.y = placement.y + nextRelY;
        child.z = Number((child.z + dz).toFixed(3));
      }
    } else {
      for (var k = 0; k < children.length; k += 1) {
        children[k].x += dx;
        children[k].y += dy;
        children[k].z = Number((children[k].z + dz).toFixed(3));
      }
    }

    item.x = placement.x;
    item.y = placement.y;
    item.z = placement.z;
    item.rot = newRot;
    item.supportUid = placement.supportUid;
    return true;
  }

  function getPendingUnpack(state) {
    if (!state.pendingBoxUid) return null;
    // 托盘跟着玩家走，纸箱仍留在拆出物品的房间。
    var sourceRoom = state.pendingItem && state.pendingItem.room;
    var sourceItems = sourceRoom ? state.rooms[sourceRoom].items : state.items;
    var box = sourceItems.find(function (item) { return item.uid === state.pendingBoxUid; });
    if (!box || box.catalogId !== 'cardboard_box' || !Array.isArray(box.boxItems)) return null;
    var catalogId = box.boxItems[0];
    if (!catalogId || catalogId === 'cardboard_box' || !getItemMeta(catalogId)) return null;
    return { box: box, catalogId: catalogId, sourceItems: sourceItems, sourceRoom: sourceRoom };
  }

  // 托盘记住纸箱，等物品真正落位后才从箱里拿掉，刷新时可以接着摆。
  function unpackNextItem(state, boxUid) {
    if (state.pendingItem || state.pendingBoxUid || !boxUid) return null;
    state.pendingBoxUid = boxUid;
    var pending = getPendingUnpack(state);
    if (!pending) state.pendingBoxUid = null;
    else if (state.rooms) pending.box.opened = true;
    return pending;
  }

  function placePendingUnpack(state, placement) {
    var pending = getPendingUnpack(state);
    if (!pending || !placement || !placement.ok) return null;
    var box = pending.box;
    var nextCatalogId = pending.catalogId;
    var newUid = 'u_' + state.nextUid;
    state.nextUid += 1;
    state.unpackedTotal = (state.unpackedTotal || 0) + 1;

    var spawned = {
      uid: newUid,
      catalogId: nextCatalogId,
      x: placement.x,
      y: placement.y,
      z: placement.z,
      rot: placement.rot,
      supportUid: placement.supportUid,
      lit: (nextCatalogId === 'sunset_lamp' || nextCatalogId === 'bear_lamp' || nextCatalogId === 'scented_candle')
    };
    state.items.push(spawned);
    box.boxItems.shift();
    state.pendingBoxUid = null;

    var boxCompleted = box.boxItems.length === 0;
    var boxTitle = (getCatalogModule().BOX_THEMES[box.boxTheme] || {}).title || '快递箱';
    if (boxCompleted) {
      pending.sourceItems.splice(pending.sourceItems.indexOf(box), 1);
      if (!Array.isArray(state.completedBoxes)) state.completedBoxes = [];
      if (box.boxTheme && state.completedBoxes.indexOf(box.boxTheme) === -1) {
        state.completedBoxes.push(box.boxTheme);
      }
    }

    return {
      item: spawned,
      box: box,
      boxCompleted: boxCompleted,
      sourceRoom: pending.sourceRoom,
      boxTitle: boxTitle
    };
  }

  function packItemToBag(state, uid) {
    var idx = -1;
    var target = null;
    for (var i = 0; i < state.items.length; i += 1) {
      if (state.items[i].uid === uid) {
        idx = i;
        target = state.items[i];
        break;
      }
    }
    if (idx === -1 || !target) return false;
    var meta = getItemMeta(target.catalogId);
    if (!meta || meta.layer === 'box' || target.uid === 'f_cat') return false;

    // 先把桌面/床上子物品一起收回收纳袋
    var subUids = collectSubtreeUids(state, uid);
    var remainingItems = [];
    for (var j = 0; j < state.items.length; j += 1) {
      var cur = state.items[j];
      if (subUids[cur.uid]) {
        var entry = { catalogId: cur.catalogId };
        if (cur.photoId) entry.photoId = cur.photoId;
        state.bag.push(entry);
      } else {
        remainingItems.push(cur);
      }
    }
    state.items = remainingItems;
    return true;
  }

  function placeFromBag(state, bagIndex) {
    if (!Array.isArray(state.bag) || bagIndex < 0 || bagIndex >= state.bag.length) return null;
    var entry = state.bag[bagIndex];
    var catalogId = typeof entry === 'string' ? entry : entry.catalogId;
    var spot = findAutoSpotForCatalog(state, catalogId);
    if (!spot || !spot.ok) return null;

    state.bag.splice(bagIndex, 1);
    var uid = 'u_' + state.nextUid;
    state.nextUid += 1;
    var item = {
      uid: uid,
      catalogId: catalogId,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      rot: spot.rot,
      supportUid: spot.supportUid,
      lit: (catalogId === 'sunset_lamp' || catalogId === 'bear_lamp' || catalogId === 'scented_candle')
    };
    if (entry && entry.photoId) item.photoId = entry.photoId;
    state.items.push(item);
    return item;
  }

  function evaluateMoments(state) {
    var cat = getCatalogModule();
    if (!Array.isArray(state.unlockedMoments)) state.unlockedMoments = [];
    var newlyUnlocked = [];

    function unlock(id) {
      if (state.unlockedMoments.indexOf(id) === -1) {
        state.unlockedMoments.push(id);
        for (var m = 0; m < cat.MOMENTS.length; m += 1) {
          if (cat.MOMENTS[m].id === id) {
            newlyUnlocked.push(cat.MOMENTS[m]);
            break;
          }
        }
      }
    }

    var byCatalog = {};
    for (var i = 0; i < state.items.length; i += 1) {
      var it = state.items[i];
      if (!byCatalog[it.catalogId]) byCatalog[it.catalogId] = [];
      byCatalog[it.catalogId].push(it);
    }

    // 1. 午后三点甜品角：抹茶拿铁与草莓蛋糕在同一茶几上
    var lattes = byCatalog.matcha_latte || [];
    var cakes = byCatalog.strawberry_cake || [];
    for (var a = 0; a < lattes.length; a += 1) {
      for (var b = 0; b < cakes.length; b += 1) {
        if (lattes[a].supportUid && lattes[a].supportUid === cakes[b].supportUid) {
          var host = findItemByUid(state, lattes[a].supportUid);
          if (host && host.catalogId === 'coffee_table') {
            unlock('moment_tea');
          }
        }
      }
    }

    // 2. 暖灯读书夜：点亮的落日台灯与精装绘本同在书桌上
    var lamps = byCatalog.sunset_lamp || [];
    var books = byCatalog.book_stack || [];
    for (var l = 0; l < lamps.length; l += 1) {
      if (!lamps[l].lit) continue;
      for (var k = 0; k < books.length; k += 1) {
        if (lamps[l].supportUid && lamps[l].supportUid === books[k].supportUid) {
          var desk = findItemByUid(state, lamps[l].supportUid);
          if (desk && desk.catalogId === 'oak_desk') {
            unlock('moment_study');
          }
        }
      }
    }

    // 3. 窗台日光浴：多肉或郁金香放在窗台上
    var plants = (byCatalog.succulent_pot || []).concat(byCatalog.tulip_vase || []);
    for (var p = 0; p < plants.length; p += 1) {
      if (plants[p].supportUid === 'room_windowsill') {
        unlock('moment_window');
      }
    }

    if (state.rooms) {
      var catItem = (byCatalog.orange_cat || [])[0];
      var secondCat = (byCatalog.ragdoll_cat || [])[0];
      if (catItem && catItem.supportUid && (byCatalog.cream_bed || []).some(function (bed) { return bed.uid === catItem.supportUid; })) unlock('moment_nap');
      if (state.mood === 'rain' && (byCatalog.vinyl_player || []).some(function (item) { return item.playing; })) unlock('moment_vinyl');
      if ((byCatalog.bubble_tub || []).length && (byCatalog.scented_candle || []).some(function (item) { return item.lit; })) unlock('moment_bath');
      if (catItem && secondCat && Math.hypot(catItem.x - secondCat.x, catItem.y - secondCat.y) <= 4) unlock('moment_cats');
      if (state.activeRoom === 'sanctuary' && (byCatalog.fiddle_fig || []).length && (byCatalog.monstera_pot || []).length) unlock('moment_garden');
      if (state.unlockedMoments.length >= 5 && !state.ragdollRewarded && getItemMeta('ragdoll_cat')) {
        state.ragdollRewarded = true;
        state.bag.push({ catalogId: 'ragdoll_cat' });
      }
    }

    return newlyUnlocked;
  }

  function validateState(raw) {
    var cat = getCatalogModule();
    if (!raw || typeof raw !== 'object' || raw.version !== 5 || !Array.isArray(raw.items)) {
      return createDefaultState();
    }
    var clean = createDefaultState();
    clean.roomName = typeof raw.roomName === 'string' && raw.roomName.trim() ? raw.roomName.trim().slice(0, 14) : clean.roomName;
    clean.mood = cat.WEATHER_MOODS[raw.mood] ? raw.mood : 'afternoon';
    clean.wallTheme = cat.WALL_THEMES[raw.wallTheme] ? raw.wallTheme : 'cream_plaster';
    clean.floorTheme = cat.FLOOR_THEMES[raw.floorTheme] ? raw.floorTheme : 'honey_herringbone';
    clean.nextUid = typeof raw.nextUid === 'number' && raw.nextUid > 10 ? Math.floor(raw.nextUid) : 200;
    clean.unpackedTotal = typeof raw.unpackedTotal === 'number' ? Math.max(0, Math.floor(raw.unpackedTotal)) : 0;
    clean.completedBoxes = Array.isArray(raw.completedBoxes) ? raw.completedBoxes.slice() : [];
    clean.unlockedMoments = Array.isArray(raw.unlockedMoments) ? raw.unlockedMoments.slice() : [];
    clean.bag = Array.isArray(raw.bag) ? raw.bag.slice() : [];
    clean.customPhotos = (raw.customPhotos && typeof raw.customPhotos === 'object') ? cloneJson(raw.customPhotos) : {};

    var validItems = [];
    for (var i = 0; i < raw.items.length; i += 1) {
      var it = raw.items[i];
      if (!it || typeof it !== 'object' || !cat.CATALOG[it.catalogId]) continue;
      validItems.push(cloneJson(it));
    }
    if (validItems.length > 0) {
      clean.items = validItems;
    }
    if (typeof raw.pendingBoxUid === 'string') {
      clean.pendingBoxUid = raw.pendingBoxUid;
      if (!getPendingUnpack(clean)) clean.pendingBoxUid = null;
    }
    return clean;
  }

  IsoHome.Model = {
    createDefaultState: createDefaultState,
    validateState: validateState,
    createHouse: createHouse,
    validateHouse: validateHouse,
    ROOM_NAMES: ROOM_NAMES,
    ROOM_COSTS: ROOM_COSTS,
    PORCH_VIEWS: PORCH_VIEWS,
    queueOrder: queueOrder,
    receiveOrder: receiveOrder,
    unlockRoom: unlockRoom,
    createVisit: createVisit,
    readVisit: readVisit,
    getItemMeta: getItemMeta,
    getEffectiveDims: getEffectiveDims,
    getItemSurfaces: getItemSurfaces,
    getAllSurfaces: getAllSurfaces,
    collectSubtreeUids: collectSubtreeUids,
    findItemByUid: findItemByUid,
    findBestPlacement: findBestPlacement,
    findAutoSpotForCatalog: findAutoSpotForCatalog,
    applyPlacement: applyPlacement,
    getPendingUnpack: getPendingUnpack,
    unpackNextItem: unpackNextItem,
    placePendingUnpack: placePendingUnpack,
    packItemToBag: packItemToBag,
    placeFromBag: placeFromBag,
    evaluateMoments: evaluateMoments
  };
}(typeof window !== 'undefined' ? window : globalThis));
