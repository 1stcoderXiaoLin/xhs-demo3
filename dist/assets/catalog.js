(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var ROOMS = [
    {
      id: 'sunset_bedroom',
      name: '落日奶油卧室',
      desc: '有暖木地板、拱形飘窗与治愈落日的独居小房间',
      unlockCost: 0,
      anchors: [
        { id: 'floor_rug', x: 300, y: 392, label: '地毯区' },
        { id: 'left_bed', x: 205, y: 318, label: '床铺角' },
        { id: 'right_desk', x: 392, y: 294, label: '靠窗书桌' },
        { id: 'corner_lamp', x: 138, y: 274, label: '角落灯位' },
        { id: 'wall_frame', x: 410, y: 162, label: '墙面挂框' },
        { id: 'front_pet', x: 305, y: 422, label: '萌物休闲角' }
      ]
    },
    {
      id: 'rainy_bakery',
      name: '雨夜甜品面包房',
      desc: '飘着黄油可颂香气、窗外有细雨的法式街角甜品屋',
      unlockCost: 120,
      anchors: [
        { id: 'counter', x: 214, y: 302, label: '甜品主柜台' },
        { id: 'round_table', x: 360, y: 382, label: '下午茶圆桌' },
        { id: 'coffee_bar', x: 408, y: 288, label: '咖啡操作角' },
        { id: 'wall_sign', x: 202, y: 164, label: '墙面招牌位' },
        { id: 'window_lamp', x: 332, y: 158, label: '橱窗吊灯位' },
        { id: 'front_cart', x: 224, y: 406, label: '甜品推车角' }
      ]
    }
  ];

  var MOODS = [
    { id: 'afternoon', label: '☀ 午后' },
    { id: 'sunset', label: '🌇 黄昏' },
    { id: 'rain', label: '🌧 雨夜' },
    { id: 'night', label: '🌙 深夜' }
  ];

  var STICKERS = [
    // 落日奶油卧室（20款）
    { id: 'cloud_bed', name: '云朵软床', roomTheme: 'sunset_bedroom', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 1.32, value: 30 },
    { id: 'plaid_rug', name: '格纹绒毯', roomTheme: 'sunset_bedroom', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 1.36, value: 22 },
    { id: 'oak_desk', name: '中古书桌', roomTheme: 'sunset_bedroom', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 1.18, value: 26 },
    { id: 'cream_vanity', name: '奶油梳妆台', roomTheme: 'sunset_bedroom', category: 'furniture', rarity: 'fine', isLight: false, defaultScale: 1.15, value: 38 },
    { id: 'arch_mirror', name: '拱形全身镜', roomTheme: 'sunset_bedroom', category: 'furniture', rarity: 'fine', isLight: false, defaultScale: 1.1, value: 34 },
    { id: 'sunset_lamp', name: '落日落地灯', roomTheme: 'sunset_bedroom', category: 'light', rarity: 'common', isLight: true, defaultScale: 1.05, value: 28 },
    { id: 'bear_lamp', name: '小熊夜灯', roomTheme: 'sunset_bedroom', category: 'light', rarity: 'fine', isLight: true, defaultScale: 0.78, value: 34 },
    { id: 'star_garland', name: '星星串灯', roomTheme: 'sunset_bedroom', category: 'light', rarity: 'fine', isLight: true, defaultScale: 1.05, value: 36 },
    { id: 'scent_candle', name: '香薰蜡烛', roomTheme: 'sunset_bedroom', category: 'light', rarity: 'common', isLight: true, defaultScale: 0.68, value: 20 },
    { id: 'monstera', name: '龟背竹盆栽', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.96, value: 22 },
    { id: 'strawberry_cake', name: '草莓蛋糕', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.72, value: 18 },
    { id: 'matcha_latte', name: '抹茶冰拿铁', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.68, value: 16 },
    { id: 'flower_vase', name: '干花玻璃瓶', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.76, value: 20 },
    { id: 'oil_painting', name: '法式油画框', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'fine', isLight: false, defaultScale: 0.9, value: 32 },
    { id: 'journal_stack', name: '手帐书堆', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.76, value: 18 },
    { id: 'cloud_pillow', name: '云朵抱枕', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.74, value: 18 },
    { id: 'ribbon_slippers', name: '蝴蝶结拖鞋', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.72, value: 18 },
    { id: 'orange_cat', name: '小橘猫团子', roomTheme: 'sunset_bedroom', category: 'pet', rarity: 'common', isLight: false, defaultScale: 0.8, value: 32 },
    { id: 'ragdoll_cat', name: '打盹布偶猫', roomTheme: 'sunset_bedroom', category: 'pet', rarity: 'holo', isLight: false, defaultScale: 0.88, value: 68 },
    { id: 'vinyl_player', name: '复古黑胶机', roomTheme: 'sunset_bedroom', category: 'decor', rarity: 'holo', isLight: false, defaultScale: 0.92, value: 66 },

    // 雨夜甜品面包房（14款）
    { id: 'bakery_counter', name: '面包展示柜', roomTheme: 'rainy_bakery', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 1.32, value: 32 },
    { id: 'cream_table', name: '奶油圆桌', roomTheme: 'rainy_bakery', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 1.06, value: 26 },
    { id: 'lace_chair', name: '法式蕾丝椅', roomTheme: 'rainy_bakery', category: 'furniture', rarity: 'common', isLight: false, defaultScale: 0.9, value: 22 },
    { id: 'flower_cart', name: '鲜花小推车', roomTheme: 'rainy_bakery', category: 'furniture', rarity: 'fine', isLight: false, defaultScale: 1.12, value: 40 },
    { id: 'espresso_machine', name: '复古咖啡机', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'fine', isLight: false, defaultScale: 0.88, value: 36 },
    { id: 'croissant_basket', name: '牛角包藤篮', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.8, value: 22 },
    { id: 'mille_crepe', name: '草莓千层', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.74, value: 20 },
    { id: 'caramel_pudding', name: '焦糖布丁塔', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.72, value: 20 },
    { id: 'menu_chalkboard', name: '甜品小黑板', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.88, value: 24 },
    { id: 'glass_dome', name: '玻璃蛋糕罩', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'fine', isLight: false, defaultScale: 0.82, value: 32 },
    { id: 'tea_set', name: '暖茶壶套装', roomTheme: 'rainy_bakery', category: 'decor', rarity: 'common', isLight: false, defaultScale: 0.8, value: 22 },
    { id: 'pendant_lamp', name: '复古挂壁吊灯', roomTheme: 'rainy_bakery', category: 'light', rarity: 'common', isLight: true, defaultScale: 0.86, value: 28 },
    { id: 'neon_dessert_sign', name: '霓虹甜品灯牌', roomTheme: 'rainy_bakery', category: 'light', rarity: 'holo', isLight: true, defaultScale: 1.0, value: 72 },
    { id: 'toast_bear', name: '吐司小熊面包', roomTheme: 'rainy_bakery', category: 'pet', rarity: 'holo', isLight: false, defaultScale: 0.86, value: 70 }
  ];

  var STARTER_INVENTORY = {
    cloud_bed: 1,
    plaid_rug: 1,
    oak_desk: 1,
    sunset_lamp: 1,
    monstera: 1,
    matcha_latte: 1,
    orange_cat: 1
  };

  var stickerMap = {};
  for (var i = 0; i < STICKERS.length; i += 1) {
    stickerMap[STICKERS[i].id] = STICKERS[i];
  }

  function getStickerById(id) {
    return stickerMap[id] || null;
  }

  function getRoomById(id) {
    for (var j = 0; j < ROOMS.length; j += 1) {
      if (ROOMS[j].id === id) return ROOMS[j];
    }
    return ROOMS[0];
  }

  function pickByRarity(candidates, targetRarity) {
    var subset = candidates.filter(function (item) {
      return item.rarity === targetRarity;
    });
    if (!subset.length) subset = candidates;
    return subset[Math.floor(Math.random() * subset.length)];
  }

  function rollBlindBag(poolId, count, guaranteeFine) {
    var candidates = STICKERS.filter(function (item) {
      return poolId === 'all' || item.roomTheme === poolId;
    });
    if (!candidates.length) candidates = STICKERS;

    var results = [];
    var hasFineOrHolo = false;
    for (var k = 0; k < count; k += 1) {
      var r = Math.random();
      var rarity = 'common';
      if (r < 0.08) {
        rarity = 'holo';
      } else if (r < 0.34) {
        rarity = 'fine';
      }
      if (guaranteeFine && k === count - 1 && !hasFineOrHolo && rarity === 'common') {
        rarity = Math.random() < 0.22 ? 'holo' : 'fine';
      }
      if (rarity === 'fine' || rarity === 'holo') {
        hasFineOrHolo = true;
      }
      results.push(pickByRarity(candidates, rarity));
    }
    return results;
  }

  window.StickerRoom.Catalog = {
    ROOMS: ROOMS,
    MOODS: MOODS,
    STICKERS: STICKERS,
    STARTER_INVENTORY: STARTER_INVENTORY,
    getStickerById: getStickerById,
    getRoomById: getRoomById,
    rollBlindBag: rollBlindBag
  };
}());
