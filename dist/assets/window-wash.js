(function () {
  'use strict';

  var app = window.StickerRoom;
  var COLS = 12;
  var ROWS = 10;
  var TOTAL = COLS * ROWS;
  var LIMIT = 25000;

  // 绑定雨天擦窗委托的雾面、计时和结算。onComplete 只在本单达到 80% 时调用一次。
  function create(onComplete, onStart) {
    var canvas = document.getElementById('window-wash-canvas');
    var ctx = canvas.getContext('2d');
    var clock = document.getElementById('window-wash-clock');
    var percent = document.getElementById('window-wash-percent');
    var message = document.getElementById('window-wash-message');
    var start = document.getElementById('btn-window-wash-start');
    var width = canvas.width;
    var height = canvas.height;
    var base = document.createElement('canvas');
    base.width = width;
    base.height = height;
    var deadline = 0;
    var timer = 0;
    var cleaned = 0;
    var cells = [];
    var pointer = null;
    var last = null;

    // 将擦亮的格子留透明，露出窗外景色。未擦位置仍可看到半透明的雨雾。
    function paint() {
      ctx.drawImage(base, 0, 0);
      ctx.fillStyle = 'rgba(199,210,220,.70)';
      for (var i = 0; i < TOTAL; i += 1) {
        if (!cells[i]) ctx.fillRect(i % COLS * width / COLS, Math.floor(i / COLS) * height / ROWS, width / COLS, height / ROWS);
      }
      ctx.strokeStyle = 'rgba(98,75,76,.34)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
    }

    // 结束当前计时与触点。成功时把本单金币交给万事屋统一发放。
    function finish(won) {
      if (!deadline) return;
      deadline = 0;
      app.XhsBridge.setKeepScreenOn(false);
      pointer = last = null;
      window.clearInterval(timer);
      timer = 0;
      start.hidden = false;
      start.textContent = '再接一单';
      message.textContent = won ? '玻璃擦亮了，已获得 20 金币。' : '时间到，下一单可以再试。';
      if (won) {
        onComplete();
        app.Audio.rareReveal();
        app.XhsBridge.haptic('light');
      }
    }

    // 开启一扇全雾面的窗，25 秒从按下开始键时计起。
    function reset() {
      window.clearInterval(timer);
      deadline = timer = cleaned = 0;
      pointer = last = null;
      cells = [];
      clock.textContent = '25';
      percent.textContent = '0%';
      start.textContent = '开始擦窗';
      start.hidden = false;
      message.textContent = '擦亮 80% 的玻璃即可交单。';
      var backdrop = base.getContext('2d');
      backdrop.save();
      // 擦亮区域与家中窗景共用河堤环景，雾面进度仅覆盖在这张底图上。
      backdrop.drawImage(app.V4Assets.scenery['pano-day'],0,0,width,height);
      backdrop.restore();
      paint();
    }

    // 以绝对截止时间显示剩余秒数，页面计时被推迟时仍按实际时间结束。
    function tick() {
      var remaining = Math.max(0, deadline - performance.now());
      clock.textContent = String(Math.ceil(remaining / 1000));
      if (!remaining) finish(false);
    }

    // 补齐滑动采样之间的轨迹。120 格中累计擦亮 96 格即完成，重复擦拭不会加进度。
    function wipe(event) {
      if (performance.now() >= deadline) { tick(); return; }
      var bounds = canvas.getBoundingClientRect();
      var next = { x: (event.clientX - bounds.left) * COLS / bounds.width, y: (event.clientY - bounds.top) * ROWS / bounds.height };
      var from = last || next;
      var steps = Math.max(1, Math.ceil(Math.hypot(next.x - from.x, next.y - from.y) * 2));
      for (var step = 0; step <= steps; step += 1) {
        var centerX = Math.floor(from.x + (next.x - from.x) * step / steps);
        var centerY = Math.floor(from.y + (next.y - from.y) * step / steps);
        for (var y = Math.max(0, centerY - 1); y <= Math.min(ROWS - 1, centerY + 1); y += 1) {
          for (var x = Math.max(0, centerX - 1); x <= Math.min(COLS - 1, centerX + 1); x += 1) {
            var i = y * COLS + x;
            if (!cells[i]) { cells[i] = true; cleaned += 1; }
          }
        }
      }
      last = next;
      percent.textContent = Math.floor(cleaned * 100 / TOTAL) + '%';
      paint();
      if (cleaned * 100 >= TOTAL * 80) finish(true);
    }

    start.addEventListener('click', function () {
      if (deadline) return;
      reset();
      app.Audio.unlock();
      app.Audio.uiTap();
      if(onStart)onStart();
      app.XhsBridge.setKeepScreenOn(true);
      deadline = performance.now() + LIMIT;
      start.hidden = true;
      message.textContent = '沿玻璃滑动，把窗外的晚霞擦出来。';
      timer = window.setInterval(tick, 160);
    });
    canvas.addEventListener('pointerdown', function (event) {
      if (!deadline || !event.isPrimary || event.button !== 0) return;
      pointer = event.pointerId;
      if (canvas.setPointerCapture) canvas.setPointerCapture(pointer);
      wipe(event);
    });
    canvas.addEventListener('pointermove', function (event) {
      if (deadline && event.pointerId === pointer) wipe(event);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (name) {
      canvas.addEventListener(name, function (event) {
        if (event.pointerId === pointer) pointer = last = null;
      });
    });

    return { open: reset, close: function(){finish(false);reset();} };
  }

  app.WindowWash = { create: create };
}());
