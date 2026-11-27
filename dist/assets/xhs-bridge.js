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
    window.addEventListener('resize', syncAppHeight);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', syncAppHeight);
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
    if (buildVer > 0 && toClientVersion(buildVer) < WINDOW_INFO_MIN_VER) {
      return;
    }
    try {
      var info = await miniTool.getWindowInfo();
      applyContentTopFromWindowInfo(info);
    } catch (err) {
      // 非支持环境静默保留 CSS 默认安全区
    }
  }

  async function loadState(key) {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getStorage !== 'function' || toClientVersion(buildVer) < STORAGE_MIN_VER) {
      return memoryStore[key] || null;
    }
    try {
      var res = await miniTool.getStorage({ key: key });
      if (!res || res.data === null || res.data === undefined || res.data === '') {
        return null;
      }
      return JSON.parse(res.data);
    } catch (err) {
      return memoryStore[key] || null;
    }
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
    if (buildVer > 0 && toClientVersion(buildVer) < HAPTIC_MIN_VER) return;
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
    if (buildVer > 0 && toClientVersion(buildVer) < KEEP_SCREEN_MIN_VER) return;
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

  async function savePoster(dataUrl) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.saveImageToPhotosAlbum !== 'function') {
      return { ok: false, message: '当前预览环境暂不支持相册接口，请在小红书真机中保存' };
    }
    try {
      var tempPath = await writeTempImage(dataUrl);
      await miniTool.saveImageToPhotosAlbum({ filePath: tempPath || dataUrl });
      return { ok: true, message: '明信片已保存到系统相册' };
    } catch (err) {
      return { ok: false, message: '保存失败，请检查相册权限后重试' };
    }
  }

  async function postPosterNote(dataUrl, title, content) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.postNote !== 'function') {
      return { ok: false, message: '请在小红书 App 内使用一键发笔记' };
    }
    try {
      var tempPath = await writeTempImage(dataUrl);
      await miniTool.postNote({
        title: String(title || '我的掌心贴纸小屋').slice(0, 20),
        content: String(content || '自己贴出来的治愈小屋！').slice(0, 1000),
        pageType: 'photo_publish',
        mediaInfo: {
          image_resources: [{ url: tempPath || dataUrl }]
        }
      });
      return { ok: true, message: '已唤起笔记发布页' };
    } catch (err) {
      return { ok: false, message: '未能拉起笔记发布页' };
    }
  }

  async function postCommentSnapshot(dataUrl, content, snapshotObj) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.interactionOpenApi !== 'function') {
      return { ok: false, message: '请在小红书 App 内使用评论区晒图' };
    }
    var filePath = await writeTempImage(dataUrl);
    if (!filePath) {
      return { ok: false, message: '生成本地图片句柄失败，暂无法直发评论区' };
    }
    var snapshotStr = '';
    try {
      snapshotStr = JSON.stringify(snapshotObj || {});
      if (snapshotStr.length > 1800) {
        snapshotStr = JSON.stringify({ room: snapshotObj.room, mood: snapshotObj.mood });
      }
    } catch (err) {
      snapshotStr = '';
    }
    try {
      await miniTool.interactionOpenApi({
        payload: {
          action: 'post_comment',
          content: content || '来晒晒我贴的奶油小屋！',
          media_bean: [{ media_type: 'image', cover_image_url: filePath }],
          miniToolSnapshotInfo: snapshotStr
        },
        saveToAlbum: true
      });
      return { ok: true, message: '已打开评论区' };
    } catch (err) {
      return { ok: false, message: '当前版本或容器暂不支持评论区直发' };
    }
  }

  async function canShareImage() {
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.share !== 'function') return false;
    if (buildVer > 0 && toClientVersion(buildVer) < SHARE_MIN_VER) return false;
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

  async function getInitialSnapshot() {
    var opts = window.xhs && window.xhs.launchOptions;
    if (!opts) {
      var miniTool = getMiniTool();
      if (miniTool && typeof miniTool.getLaunchOptions === 'function') {
        try {
          opts = await miniTool.getLaunchOptions();
        } catch (err) {
          opts = null;
        }
      }
    }
    var raw = opts && (opts.miniToolSnapshotInfo || (opts.query && opts.query.miniToolSnapshotInfo));
    if (!raw || typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  async function isRankSupported() {
    if (rankBlocked) return false;
    var buildVer = await getBuildVersion();
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getRankList !== 'function' || typeof miniTool.submitScore !== 'function') {
      return false;
    }
    if (buildVer > 0 && toClientVersion(buildVer) < RANK_MIN_VER) return false;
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

  window.StickerRoom.XhsBridge = {
    initWindowLayout: initWindowLayout,
    loadState: loadState,
    saveState: saveState,
    haptic: haptic,
    setKeepScreenOn: setKeepScreenOn,
    savePoster: savePoster,
    postPosterNote: postPosterNote,
    postCommentSnapshot: postCommentSnapshot,
    canShareImage: canShareImage,
    sharePoster: sharePoster,
    getInitialSnapshot: getInitialSnapshot,
    isRankSupported: isRankSupported,
    fetchRankData: fetchRankData,
    submitHealingScore: submitHealingScore
  };
}());
