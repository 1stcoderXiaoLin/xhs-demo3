(function (root) {
  'use strict';

  root.IsoHome = root.IsoHome || {};

  // 8x8 房格，每格拆为 2x2 子格（16x16），用整数坐标杜绝浮点偏差
  var GRID_MAX = 16;
  var TILE_W = 72;
  var TILE_H = 36;
  var SUB_HALF_W = 18;
  var SUB_HALF_H = 9;
  var UNIT_Z = 42;
  var WALL_HEIGHT = 3.85;

  // 从单一真相源生成的已过审家具清单合并基础目录，并保留内建相册相片定义
  function loadGeneratedCatalog() {
    if (root.IsoHome && root.IsoHome.GENERATED_CATALOG) {
      return root.IsoHome.GENERATED_CATALOG;
    }
    if (typeof require === 'function') {
      require('./v5-catalog-items.js');
      return (root.IsoHome && root.IsoHome.GENERATED_CATALOG) || {};
    }
    return {};
  }

  var CATALOG = {};
  var generated = loadGeneratedCatalog();
  Object.keys(generated).forEach(function (key) {
    CATALOG[key] = generated[key];
  });
  CATALOG.custom_photo = {
    id: 'custom_photo',
    name: '我的拍立得相片',
    category: 'wall_decor',
    stylePack: 'universal',
    roomTag: 'any',
    tier: 'starter',
    w: 1,
    d: 2,
    h: 0.95,
    layer: 'wall',
    rotatable: true,
    sound: 'cardboard',
    scale: 1.0,
    yBias: 0,
    surfaces: []
  };

  // 三个主题搬家快递箱（Unpacking 式点击开箱）
  var BOX_THEMES = {
    box_tea: {
      id: 'box_tea',
      title: '茶歇箱',
      items: ['matcha_latte', 'strawberry_cake', 'ceramic_teapot', 'tulip_vase']
    },
    box_desk: {
      id: 'box_desk',
      title: '书桌箱',
      items: ['sunset_lamp', 'book_stack', 'vinyl_player', 'succulent_pot', 'scented_candle']
    },
    box_cozy: {
      id: 'box_cozy',
      title: '软装箱',
      items: ['bear_lamp', 'plush_pillow', 'woven_basket']
    }
  };

  var WALL_THEMES = {
    cream_plaster: {
      id: 'cream_plaster',
      name: '法式奶油',
      leftWall: '#F3E9DC',
      rightWall: '#E8DAC8',
      panel: '#FAF3E8',
      trim: '#D8C5AF',
      cap: '#FBF7F0',
      swatch: '#F3E9DC'
    },
    sage_mist: {
      id: 'sage_mist',
      name: '鼠尾草绿',
      leftWall: '#DDE5D9',
      rightWall: '#CED9C9',
      panel: '#E9EFE5',
      trim: '#B6C4B0',
      cap: '#EFF4EC',
      swatch: '#DDE5D9'
    },
    peach_milk: {
      id: 'peach_milk',
      name: '蜜桃杏粉',
      leftWall: '#F4DFD8',
      rightWall: '#E9CEC6',
      panel: '#FAEDE8',
      trim: '#D8B5AC',
      cap: '#FCF4F1',
      swatch: '#F4DFD8'
    },
    oat_latte: {
      id: 'oat_latte',
      name: '复古奶茶',
      leftWall: '#E4D5C3',
      rightWall: '#D7C4AF',
      panel: '#EEE2D3',
      trim: '#BEAA92',
      cap: '#F3EAE0',
      swatch: '#E4D5C3'
    }
  };

  var FLOOR_THEMES = {
    honey_herringbone: {
      id: 'honey_herringbone',
      name: '蜜糖人字拼',
      base: '#DDB58B',
      alt: '#D4A87C',
      line: '#B6875B',
      sideL: '#B98A5F',
      sideR: '#9D7149',
      pattern: 'herringbone',
      swatch: '#DDB58B'
    },
    cream_oak: {
      id: 'cream_oak',
      name: '奶油白橡',
      base: '#EAD8C0',
      alt: '#E2CEB3',
      line: '#C9B193',
      sideL: '#CBB396',
      sideR: '#AE9578',
      pattern: 'plank',
      swatch: '#EAD8C0'
    },
    caramel_walnut: {
      id: 'caramel_walnut',
      name: '焦糖胡桃',
      base: '#BC8C63',
      alt: '#B18057',
      line: '#8B5F3B',
      sideL: '#966A46',
      sideR: '#7A5233',
      pattern: 'plank',
      swatch: '#BC8C63'
    }
  };

  var WEATHER_MOODS = {
    afternoon: { id: 'afternoon', label: '午后', subtitle: '微风正好，阳光斜斜落在木桌上' },
    sunset: { id: 'sunset', label: '黄昏', subtitle: '橘子汽水色的晚霞漫进小窗' },
    rain: { id: 'rain', label: '雨夜', subtitle: '窗外下雨了，把小灯一盏盏点亮吧' },
    night: { id: 'night', label: '深夜', subtitle: '世界睡着了，只有小猫和暖光陪你' }
  };

  var MOMENTS = [
    {
      id: 'moment_tea',
      title: '午后三点甜品角',
      desc: '把抹茶拿铁和草莓蛋糕一起摆上茶几'
    },
    {
      id: 'moment_study',
      title: '暖灯读书夜',
      desc: '在书桌上点亮落日台灯，旁放精装绘本'
    },
    {
      id: 'moment_window',
      title: '窗台日光浴',
      desc: '把多肉或郁金香花瓶轻放在微风窗台上'
    },
    { id: 'moment_nap', title: '枕边小憩', desc: '床边有一只想睡午觉的小猫' },
    { id: 'moment_vinyl', title: '雨夜听歌', desc: '雨声里还藏着一段旋律' },
    { id: 'moment_bath', title: '泡泡与香薰', desc: '给今天留一段泡澡时间' },
    { id: 'moment_cats', title: '贴贴午觉', desc: '两个毛团一起午睡' },
    { id: 'moment_garden', title: '把春天搬进家', desc: '花房喜欢热带的绿色' }
  ];

  // 左后墙内建窗台支撑面（gx=0..1, gy=4..11, z=1.18）
  var BUILTIN_SURFACES = [
    {
      uid: 'room_floor',
      surfaceId: 'floor',
      label: '地板',
      x: 0,
      y: 0,
      w: GRID_MAX,
      d: GRID_MAX,
      z: 0,
      kind: 'floor'
    },
    {
      uid: 'room_windowsill',
      surfaceId: 'windowsill',
      label: '窗台',
      x: 0,
      y: 4,
      w: 1,
      d: 7,
      z: 1.24,
      kind: 'furniture'
    }
  ];

  root.IsoHome.Catalog = {
    GRID_MAX: GRID_MAX,
    TILE_W: TILE_W,
    TILE_H: TILE_H,
    SUB_HALF_W: SUB_HALF_W,
    SUB_HALF_H: SUB_HALF_H,
    UNIT_Z: UNIT_Z,
    WALL_HEIGHT: WALL_HEIGHT,
    CATALOG: CATALOG,
    BOX_THEMES: BOX_THEMES,
    WALL_THEMES: WALL_THEMES,
    FLOOR_THEMES: FLOOR_THEMES,
    WEATHER_MOODS: WEATHER_MOODS,
    MOMENTS: MOMENTS,
    BUILTIN_SURFACES: BUILTIN_SURFACES
  };
}(typeof window !== 'undefined' ? window : globalThis));
