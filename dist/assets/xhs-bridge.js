(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var STORAGE_MIN_VER = 9460;
  var HAPTIC_MIN_VER = 9500;
  var RANK_MIN_VER = 9510;
  var SHARE_MIN_VER = 9530;
  var KEEP_SCREEN_MIN_VER = 9550;
  var WINDOW_INFO_MIN_VER = 9490;

  var cachedBuildVersion = null;
  var memoryStore = {};
  var rankBlocked = false;
  var layoutListening = false;

  function getMiniTool() {
    if (window.xhs && window.xhs.miniTool) {
      return window.xhs.miniTool;
    }
    return null;
  }

  function toClientVersion(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }

  function readBuildFromLaunch(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }

  async function getBuildVersion() {
    if (cachedBuildVersion !== null) {
      return cachedBuildVersion;
    }
    var syncVer = readBuildFromLaunch(window.xhs && window.xhs.launchOptions);
    if (syncVer) {
      cachedBuildVersion = syncVer;
      return syncVer;
    }
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
      cachedBuildVersion = 0;
      return 0;
    }
    try {
      var opts = await miniTool.getLaunchOptions();
      cachedBuildVersion = readBuildFromLaunch(opts);
      return cachedBuildVersion;
    } catch (err) {
      cachedBuildVersion = 0;
      return 0;
    }
  }

  function applyContentTopFromWindowInfo(info) {
    if (!info) return;
    var safeTop = (info.safeArea && typeof info.safeArea.top === 'number') ? info.safeArea.top : 0;
    var menuButtons = info.menuButtons || {};
    var capsule = menuButtons.capsule;
    var isVisible = function (rect) {
      return rect && rect.width > 0 && rect.height > 0;
    };
    var rects = isVisible(capsule)
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisible);
    var maxBottom = rects.reduce(function (acc, rect) {
      return Math.max(acc, rect.bottom);
    }, safeTop);
    if (maxBottom > 0) {
      document.documentElement.style.setProperty('--content-top', (maxBottom + 8) + 'px');
    }
  }

  function syncAppHeight() {
    var h = window.innerHeight || document.documentElement.clientHeight || 0;
    if (window.visualViewport && window.visualViewport.height) {
      h = Math.round(window.visualViewport.height);
    }
    if (h > 0) {
      document.documentElement.style.setProperty('--app-height', h + 'px');
    }
  }

  async function initWindowLayout() {
    syncAppHeight();
    // 读取存档失败可重试，窗口监听只注册一次。
    if (!layoutListening) {
      layoutListening = true;
      window.addEventListener('resize', syncAppHeight);
      if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        window.visualViewport.addEventListener('resize', syncAppHeight);
      }
    }

    var launchOpts = window.xhs && window.xhs.launchOptions;
    if (launchOpts && launchOpts.miniToolEnv && launchOpts.miniToolEnv.windowInfo) {
      applyContentTopFromWindowInfo(launchOpts.miniToolEnv.windowInfo);
    }

    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getWindowInfo !== 'function') {
      return;
    }
    if (toClientVersion(buildVer) < WINDOW_INFO_MIN_VER) {
      return;
    }
    try {
      var info = await miniTool.getWindowInfo();
      applyContentTopFromWindowInfo(info);
    } catch (err) {
      // 非支持环境静默保留 CSS 默认安全区
    }
  }

  // 区分小屋档案不存在、读取失败和容器不可用。只有确认不存在时才可以创建新档案。
  async function readState(key) {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getStorage !== 'function' || toClientVersion(buildVer) < STORAGE_MIN_VER) {
      return { status: 'unavailable' };
    }
    try {
      var result = await miniTool.getStorage({ key: key });
      if (!result || !Object.prototype.hasOwnProperty.call(result, 'data')) return { status: 'error' };
      if (result.data === null || result.data === '') return { status: 'empty' };
      var value = JSON.parse(result.data);
      return value && typeof value === 'object' && !Array.isArray(value)
        ? { status: 'found', value: value } : { status: 'error' };
    } catch (err) {
      return { status: 'error' };
    }
  }

  // 为独立照图关卡读取进度，容器不可用时可恢复本次会话已完成的贴纸。
  async function loadState(key) {
    var result = await readState(key);
    if (result.status === 'found') return result.value;
    return memoryStore[key] || null;
  }

  async function saveState(key, value) {
    memoryStore[key] = value;
    var serialized;
    try {
      serialized = JSON.stringify(value);
    } catch (err) {
      return false;
    }
    if (typeof serialized !== 'string') return false;

    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.setStorage !== 'function' || toClientVersion(buildVer) < STORAGE_MIN_VER) {
      return false;
    }
    try {
      var res = await miniTool.setStorage({ key: key, data: serialized });
      return !!(res && res.errMsg === 'setStorage:ok');
    } catch (err) {
      return false;
    }
  }

  async function haptic(type) {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.vibrateShort !== 'function') return;
    if (toClientVersion(buildVer) < HAPTIC_MIN_VER) return;
    try {
      await miniTool.vibrateShort({ type: type || 'light' });
    } catch (err) {
      // 模拟器或无马达设备忽略
    }
  }

  async function setKeepScreenOn(enabled) {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.setKeepScreenOn !== 'function') return;
    if (toClientVersion(buildVer) < KEEP_SCREEN_MIN_VER) return;
    try {
      await miniTool.setKeepScreenOn({ keepScreenOn: !!enabled });
    } catch (err) {
      // 忽略旧端异常
    }
  }

  async function writeTempImage(dataUrl) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.writeTempFile !== 'function') {
      return null;
    }
    try {
      var res = await miniTool.writeTempFile({ data: dataUrl });
      return (res && res.filePath) ? res.filePath : null;
    } catch (err) {
      return null;
    }
  }

  // 调起系统相册保存当前选中的晒房卡片，拒绝授权时返回可重试的提示。
  async function savePoster(dataUrl) {
    var miniTool = getMiniTool();
    if (toClientVersion(await getBuildVersion()) < 9420 || !miniTool || typeof miniTool.saveImageToPhotosAlbum !== 'function') {
      return { ok: false, message: '当前预览环境暂不支持相册接口，请在小红书真机中保存' };
    }
    try {
      var tempPath = await writeTempImage(dataUrl);
      await miniTool.saveImageToPhotosAlbum({ filePath: tempPath || dataUrl });
      return { ok: true, message: '晒房卡片已保存到系统相册' };
    } catch (err) {
      return { ok: false, message: '保存失败，请检查相册权限后重试' };
    }
  }

  // 依选图顺序准备 Room Tour 图片并唤起原生图文编辑器，结果用于提示当前分享状态。
  async function postTourNote(dataUrls, title, content) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.postNote !== 'function') {
      return { ok: false, message: '请在小红书 App 内使用一键发笔记' };
    }
    try {
      var images = [];
      for (var i = 0; i < dataUrls.length; i += 1) {
        var path = await writeTempImage(dataUrls[i]);
        images.push({ url: path || dataUrls[i] });
      }
      var payload = {
        title: Array.from(title || '我的掌心贴纸小屋').slice(0, 20).join(''),
        content: Array.from(content || '').slice(0, 1000).join(''),
        mediaInfo: { image_resources: images }
      };
      if (toClientVersion(await getBuildVersion()) >= 9430) payload.pageType = 'photo_publish';
      await miniTool.postNote(payload);
      return { ok: true, message: '已打开小红书笔记发布流程' };
    } catch (err) {
      return { ok: false, message: '未能拉起笔记发布页，请重试' };
    }
  }

  // 为本次沉浸参观启动原生采样，结束时注销本次监听并停止采集。
  async function startMotion(listener) {
    var miniTool = getMiniTool();
    var methods = ['startGyroscope', 'stopGyroscope', 'onGyroscopeChange', 'offGyroscopeChange'];
    if (toClientVersion(await getBuildVersion()) < 9500 || !miniTool ||
        !methods.every(function (name) { return typeof miniTool[name] === 'function'; })) return null;
    try {
      miniTool.onGyroscopeChange(listener);
      await miniTool.startGyroscope({ interval: 'ui' });
    } catch (err) {
      try { miniTool.offGyroscopeChange(listener); } catch (ignored) {}
      return null;
    }
    return async function () {
      try { miniTool.offGyroscopeChange(listener); } catch (ignored) {}
      try { await miniTool.stopGyroscope(); } catch (ignored) {}
    };
  }

  async function canShareImage() {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.share !== 'function') return false;
    if (toClientVersion(buildVer) < SHARE_MIN_VER) return false;
    return true;
  }

  async function sharePoster(dataUrl) {
    var available = await canShareImage();
    if (!available) {
      return { ok: false, message: '当前环境暂不支持分享面板' };
    }
    try {
      var tempPath = await writeTempImage(dataUrl);
      await getMiniTool().share({
        type: 'image',
        image_resource: tempPath || dataUrl
      });
      return { ok: true, message: '已拉起分享面板' };
    } catch (err) {
      return { ok: false, message: '当前为非全屏容器或已达今日分享上限' };
    }
  }

  async function isRankSupported() {
    if (rankBlocked) return false;
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getRankList !== 'function' || typeof miniTool.submitScore !== 'function') {
      return false;
    }
    if (toClientVersion(buildVer) < RANK_MIN_VER) return false;
    return true;
  }

  function delayMs(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function fetchRankData() {
    var ok = await isRankSupported();
    if (!ok) return { available: false };
    var miniTool = getMiniTool();
    var backoffs = [500, 1000, 2000];
    for (var attempt = 0; attempt <= backoffs.length; attempt += 1) {
      try {
        var listRes = await miniTool.getRankList({ board: 1, period: 'all' });
        var myRes = await miniTool.getMyRank({ board: 1, period: 'all' });
        return {
          available: true,
          list: (listRes && listRes.data) ? listRes.data : [],
          my: myRes || { status: 'NOT_PARTICIPATING', rank: null, score: null }
        };
      } catch (err) {
        if (err && (err.errCode === 1005 || err.errCode === 10003)) {
          rankBlocked = true;
          return { available: false };
        }
        if (err && err.errCode === 2002 && attempt < backoffs.length) {
          await delayMs(backoffs[attempt]);
          continue;
        }
        return { available: true, error: true, list: [], my: null };
      }
    }
    return { available: true, error: true, list: [], my: null };
  }

  async function submitHealingScore(score) {
    var ok = await isRankSupported();
    if (!ok) return;
    var clamped = Math.max(0, Math.min(1000000, Math.round(Number(score) || 0)));
    try {
      await getMiniTool().submitScore({ board: 1, score: clamped });
    } catch (err) {
      if (err && (err.errCode === 1005 || err.errCode === 10003)) {
        rankBlocked = true;
      }
    }
  }

  // 评论只携带小于 1.8 KB 的只读房屋快照，调用成功后容器会切到评论区。
  async function postHomeComment(snapshot, content) {
    var tool = getMiniTool();
    if (!tool || typeof tool.interactionOpenApi !== 'function' || toClientVersion(await getBuildVersion()) < 9490) {
      return { ok: false, message: '请在支持评论的小红书版本内使用' };
    }
    if (new Blob([snapshot]).size >= 1800) return { ok: false, message: '房屋快照超过 1.8 KB' };
    try {
      var result = await tool.interactionOpenApi({ payload: {
        action: 'post_comment', content: content || '来我的河堤小屋串门吧', miniToolSnapshotInfo: snapshot
      }, saveToAlbum: false });
      var opened = !!(result && result.routed);
      return { ok: opened, message: opened ? '已打开评论区' : '评论区暂时无法打开' };
    } catch (error) {
      return { ok: false, message: '评论发送失败，请重试' };
    }
  }

  window.StickerRoom.XhsBridge = {
    postHomeComment:postHomeComment,
    initWindowLayout: initWindowLayout,
    readState: readState,
    loadState: loadState,
    saveState: saveState,
    haptic: haptic,
    setKeepScreenOn: setKeepScreenOn,
    savePoster: savePoster,
    postTourNote: postTourNote,
    startMotion: startMotion,
    canShareImage: canShareImage,
    sharePoster: sharePoster,
    isRankSupported: isRankSupported,
    fetchRankData: fetchRankData,
    submitHealingScore: submitHealingScore
  };
}());
