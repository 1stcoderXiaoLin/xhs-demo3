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
    var list = cat.BUILTIN_SURFACES.slice();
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
  function findWallPlacement(state, catalogId, gx, gy, gz, excludeUid) {
    var cat = getCatalogModule();
    var meta = getItemMeta(catalogId);
    if (!meta) return { ok: false };
    var useRightWall = gx > gy;
    var rot = useRightWall ? 1 : 0;
    var dims = getEffectiveDims(catalogId, rot);
    var zClamped = Math.max(1.15, Math.min(2.55, typeof gz === 'number' ? gz : 1.65));
    var x = useRightWall ? Math.max(0, Math.min(cat.GRID_MAX - dims.w, Math.round(gx))) : 0;
    var y = useRightWall ? 0 : Math.max(0, Math.min(cat.GRID_MAX - dims.d, Math.round(gy)));

    // 避开左后墙窗户区域 y ∈ [3, 11]
    if (!useRightWall && y + dims.d > 3 && y < 11) {
      y = y < 7 ? Math.max(0, 3 - dims.d) : 11;
      if (y + dims.d > cat.GRID_MAX) {
        return { ok: false, x: x, y: y, z: zClamped, rot: rot, supportUid: 'wall_left' };
      }
    }

    var ok = true;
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

  function findBestPlacement(state, catalogId, rawGx, rawGy, rot, excludeUid, rawGz) {
    var cat = getCatalogModule();
    var meta = getItemMeta(catalogId);
    if (!meta) return { ok: false };

    if (meta.layer === 'wall') {
      return findWallPlacement(state, catalogId, rawGx, rawGy, rawGz, excludeUid);
    }

    var r = meta.rotatable ? (rot % 2) : 0;
    var dims = getEffectiveDims(catalogId, r);
    var excludedMap = excludeUid ? collectSubtreeUids(state, excludeUid) : {};
    var surfaces = getAllSurfaces(state, excludedMap);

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

  function findAutoSpotForCatalog(state, catalogId) {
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

  function unpackNextItem(state, boxUid) {
    var box = findItemByUid(state, boxUid);
    if (!box || box.catalogId !== 'cardboard_box' || !Array.isArray(box.boxItems) || !box.boxItems.length) {
      return { ok: false };
    }
    var nextCatalogId = box.boxItems.shift();
    var spot = findAutoSpotForCatalog(state, nextCatalogId);
    var newUid = 'u_' + state.nextUid;
    state.nextUid += 1;
    state.unpackedTotal = (state.unpackedTotal || 0) + 1;

    var spawned = {
      uid: newUid,
      catalogId: nextCatalogId,
      x: spot ? spot.x : box.x,
      y: spot ? spot.y : box.y,
      z: spot ? spot.z : 0,
      rot: spot ? spot.rot : 0,
      supportUid: spot ? spot.supportUid : 'room_floor',
      lit: (nextCatalogId === 'sunset_lamp' || nextCatalogId === 'bear_lamp' || nextCatalogId === 'scented_candle')
    };
    state.items.push(spawned);

    var boxCompleted = false;
    var boxTitle = (getCatalogModule().BOX_THEMES[box.boxTheme] || {}).title || '快递箱';
    if (box.boxItems.length === 0) {
      boxCompleted = true;
      for (var i = 0; i < state.items.length; i += 1) {
        if (state.items[i].uid === boxUid) {
          state.items.splice(i, 1);
          break;
        }
      }
      if (!Array.isArray(state.completedBoxes)) state.completedBoxes = [];
      if (box.boxTheme && state.completedBoxes.indexOf(box.boxTheme) === -1) {
        state.completedBoxes.push(box.boxTheme);
      }
    }

    return {
      ok: true,
      item: spawned,
      boxCompleted: boxCompleted,
      boxTitle: boxTitle,
      remaining: box.boxItems ? box.boxItems.length : 0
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
    if (!meta || meta.layer === 'box') return false;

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
    return clean;
  }

  IsoHome.Model = {
    createDefaultState: createDefaultState,
    validateState: validateState,
    getItemMeta: getItemMeta,
    getEffectiveDims: getEffectiveDims,
    getItemSurfaces: getItemSurfaces,
    getAllSurfaces: getAllSurfaces,
    findItemByUid: findItemByUid,
    findBestPlacement: findBestPlacement,
    findAutoSpotForCatalog: findAutoSpotForCatalog,
    applyPlacement: applyPlacement,
    unpackNextItem: unpackNextItem,
    packItemToBag: packItemToBag,
    placeFromBag: placeFromBag,
    evaluateMoments: evaluateMoments
  };
}(typeof window !== 'undefined' ? window : globalThis));
