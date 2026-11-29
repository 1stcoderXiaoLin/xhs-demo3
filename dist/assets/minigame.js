(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var ROUND_SECONDS = 20;
  var GRID_SIZE = 30;

  function create(options) {
    var gridEl = document.getElementById('bubble-grid');
    var timerEl = document.getElementById('mg-timer');
    var coinsEl = document.getElementById('mg-coins');
    var comboEl = document.getElementById('mg-combo');
    var overlayEl = document.getElementById('mg-overlay');
    var overlayTitleEl = document.getElementById('mg-overlay-title');
    var overlaySubEl = document.getElementById('mg-overlay-sub');
    var startBtn = document.getElementById('btn-mg-start');
    var toBagBtn = document.getElementById('btn-mg-to-bag');

    var running = false;
    var pointerActive = false;
    var timeLeft = ROUND_SECONDS, deadline = 0;
    var earnedCoins = 0;
    var combo = 0;
    var bonusStickers = 0;
    var poppedInSheet = 0;
    var timerHandle = 0;
    var sheetTimeout = 0;

    function buildSheet() {
      gridEl.textContent = '';
      poppedInSheet = 0;
      var frag = document.createDocumentFragment();
      for (var i = 0; i < GRID_SIZE; i += 1) {
        var cell = document.createElement('button');
        cell.type = 'button';
        var r = Math.random();
        var kind = 'normal';
        if (r < 0.06) {
          kind = 'lucky';
          cell.textContent = '🎁';
        } else if (r < 0.2) {
          kind = 'gold';
          cell.textContent = '✨';
        }
        cell.className = 'bubble-cell ' + kind;
        cell.setAttribute('data-kind', kind);
        cell.setAttribute('aria-label', '泡泡');
        frag.appendChild(cell);
      }
      gridEl.appendChild(frag);
    }

    function updateHud() {
      timerEl.textContent = String(timeLeft);
      coinsEl.textContent = String(earnedCoins);
      comboEl.textContent = String(combo);
    }

    function popCell(cell) {
      if (!running || !cell || !cell.classList.contains('bubble-cell') || cell.classList.contains('popped')) {
        return;
      }
      cell.classList.add('popped');
      var kind = cell.getAttribute('data-kind');
      var add = 1;
      if (kind === 'gold') {
        add = 5;
        window.StickerRoom.Audio.goldBubble();
        window.StickerRoom.XhsBridge.haptic('medium');
      } else if (kind === 'lucky') {
        add = 3;
        bonusStickers += 1;
        window.StickerRoom.Audio.goldBubble();
        window.StickerRoom.XhsBridge.haptic('medium');
      } else {
        window.StickerRoom.Audio.bubble(combo);
        window.StickerRoom.XhsBridge.haptic('light');
      }

      earnedCoins += add;
      combo += 1;
      poppedInSheet += 1;

      if (poppedInSheet >= GRID_SIZE) {
        earnedCoins += 8;
        window.StickerRoom.Audio.coin();
        sheetTimeout = window.setTimeout(function () {
          if (running) buildSheet();
        }, 240);
      }
      updateHud();
    }

    function stopRound(completed) {
      if (!running) return;
      running = false;
      pointerActive = false;
      if (timerHandle) {
        window.clearInterval(timerHandle);
        timerHandle = 0;
      }
      if (sheetTimeout) {
        window.clearTimeout(sheetTimeout);
        sheetTimeout = 0;
      }
      window.StickerRoom.XhsBridge.setKeepScreenOn(false);

      // 正常到时算完工。中途离场结算已有收获，同一轮在关闭或继续操作时只会发放一次。
      if ((completed || earnedCoins > 0 || bonusStickers > 0) && options && typeof options.onFinish === 'function') {
        options.onFinish({ coins: earnedCoins, bonusStickers: bonusStickers, completed: completed });
      }
      if (completed) {
        overlayTitleEl.textContent = '本局收获 +' + earnedCoins + ' 金币！';
        overlaySubEl.textContent = bonusStickers > 0
          ? '还捏出了 ' + bonusStickers + ' 张额外礼盒贴纸，快去撕盲袋吧~'
          : '手指好解压！够钱去拆几袋新贴纸啦~';
        startBtn.textContent = '再来一局';
        toBagBtn.hidden = false;
        overlayEl.hidden = false;
      }
    }

    function startRound() {
      window.StickerRoom.Audio.unlock();
      window.StickerRoom.Audio.uiTap();
      if(options&&options.onStart)options.onStart();
      deadline=performance.now()+ROUND_SECONDS*1000;
      running = true;
      pointerActive = false;
      timeLeft = ROUND_SECONDS;
      earnedCoins = 0;
      combo = 0;
      bonusStickers = 0;
      overlayEl.hidden = true;
      buildSheet();
      updateHud();
      window.StickerRoom.XhsBridge.setKeepScreenOn(true);

      if (timerHandle) window.clearInterval(timerHandle);
      timerHandle = window.setInterval(function () {
        timeLeft = Math.max(0,Math.ceil((deadline-performance.now())/1000));
        updateHud();
        if (timeLeft <= 0) {
          stopRound(true);
        }
      }, 1000);
    }

    gridEl.addEventListener('pointerdown', function (e) {
      if (!running) return;
      pointerActive = true;
      popCell(e.target);
    });

    gridEl.addEventListener('pointermove', function (e) {
      if (!running || !pointerActive) return;
      var hit = document.elementFromPoint(e.clientX, e.clientY);
      if (hit) popCell(hit);
    });

    window.addEventListener('pointerup', function () {
      pointerActive = false;
    });

    window.addEventListener('pointercancel', function () {
      pointerActive = false;
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && running) {
        stopRound(false);
      }
    });

    startBtn.addEventListener('click', startRound);
    toBagBtn.addEventListener('click', function () {
      window.StickerRoom.Audio.uiTap();
      if (options && typeof options.onGoToBag === 'function') {
        options.onGoToBag();
      }
    });

    return {
      openReset: function () {
        running = false;
        if (timerHandle) window.clearInterval(timerHandle);
        if (sheetTimeout) window.clearTimeout(sheetTimeout);
        timeLeft = ROUND_SECONDS;
        earnedCoins = 0;
        bonusStickers = 0;
        combo = 0;
        updateHud();
        buildSheet();
        overlayTitleEl.textContent = '20 秒沉浸式捏气泡';
        overlaySubEl.textContent = '点按或手指一路滑动连爆！金色泡 +5 币，礼盒泡掉贴纸';
        startBtn.textContent = '开始捏气泡';
        toBagBtn.hidden = true;
        overlayEl.hidden = false;
      },
      forceStop: function () {
        stopRound(false);
        earnedCoins = 0;
        bonusStickers = 0;
      }
    };
  }

  window.StickerRoom.Minigame = {
    create: create
  };
}());
