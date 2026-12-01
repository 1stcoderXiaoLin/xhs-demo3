(function () {
  'use strict';

  window.IsoHome.createCloseup = function (panel, audio, haptic) {
    var canvas = panel.querySelector('canvas');
    var context = canvas.getContext('2d');
    var caption = panel.querySelector('.closeup-caption');
    var close = panel.querySelector('button');
    var frame = 0;
    var scene = null;

    function hide() {
      cancelAnimationFrame(frame);
      panel.hidden = true;
      scene = null;
      close.disabled = false;
    }

    close.addEventListener('click', hide);

    function loadSprite(id) {
      var meta = window.IsoHome.SPRITE_META[id];
      var image = new Image();
      if (meta) image.src = meta.src;
      return image;
    }

    function drawSprite(image, x, y, width, height) {
      if (!image || !image.complete || !image.naturalWidth) return false;
      var scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      var w = image.naturalWidth * scale;
      var h = image.naturalHeight * scale;
      context.drawImage(image, x - w / 2, y - h / 2, w, h);
      return true;
    }

    function polygon(points, color, edge) {
      context.beginPath();
      points.forEach(function (point, index) {
        if (index) context.lineTo(point[0], point[1]);
        else context.moveTo(point[0], point[1]);
      });
      context.closePath();
      context.fillStyle = color;
      context.fill();
      if (edge) {
        context.strokeStyle = edge;
        context.lineWidth = 3;
        context.stroke();
      }
    }

    function drawBox(now) {
      var current = scene;
      var age = now - current.started;
      var reveal = current.phase === 'reveal' ? Math.min(1, age / 380) : 0;
      var lid = current.phase === 'lid' ? Math.min(1, age / 340) : current.phase === 'reveal' ? 1 : 0;
      var progress = current.progress;
      if (current.phase === 'complete') progress += (1 - progress) * Math.min(1, age / 160);
      if (current.phase === 'return') progress *= 1 - Math.min(1, age / 160);
      var zoom = current.phase === 'focus' ? Math.min(1, age / 260) : 1;
      zoom = 1 - Math.pow(1 - zoom, 3) * (1 - 1.6 * zoom);
      context.save();
      context.translate(180, 124);
      context.scale(0.68 + zoom * 0.32, 0.68 + zoom * 0.32);
      context.translate(-180, -124);
      // 箱口四角统一使用 2:1 轴测投影，翻盖绕箱口的斜边运动。
      drawSprite(current.base, 180, 145, 168, 145);
      if (lid) {
        var glow = context.createRadialGradient(180, 122, 0, 180, 122, 105);
        glow.addColorStop(0, 'rgba(255,223,144,' + lid * 0.8 + ')');
        glow.addColorStop(1, 'rgba(255,223,144,0)');
        context.fillStyle = glow;
        context.fillRect(72, 15, 216, 210);
        for (var i = 0; i < 14; i += 1) {
          var angle = i * 2.4;
          context.fillStyle = 'rgba(255,224,158,' + lid * (1 - reveal) + ')';
          context.fillRect(180 + Math.cos(angle) * (24 + i * 4) * lid, 116 - (16 + i * 5) * lid, 3, 3);
        }
      }
      // 按盒口两条棱线翻折箱盖，带一点纸板厚度和回弹。
      var angle = lid * 2.24;
      var extentX = Math.cos(angle) * 27.5;
      var extentY = Math.cos(angle) * 21;
      var lift = Math.sin(angle) * 54;
      polygon([[100, 119], [206, 76], [206 + extentX, 76 + extentY - lift], [100 + extentX, 119 + extentY - lift]], '#e5bb8c', '#ba885b');
      polygon([[155, 161], [261, 118], [261 - extentX, 118 - extentY - lift], [155 - extentX, 161 - extentY - lift]], '#d2a576', '#ad794c');
      if (!lid) {
        var tapeX = 133 + progress * 97;
        var tapeY = 138 - progress * 41;
        context.lineWidth = 12;
        context.strokeStyle = '#f7dfad';
        context.beginPath();
        context.moveTo(tapeX, tapeY);
        context.lineTo(230, 97);
        context.stroke();
        if (progress) {
          context.beginPath();
          context.moveTo(tapeX, tapeY);
          context.bezierCurveTo(tapeX + 7, tapeY - 25, tapeX - 35, tapeY - 39, tapeX - 31, tapeY - 14);
          context.stroke();
          for (var dust = 0; dust < 5; dust += 1) {
            context.fillStyle = dust % 2 ? '#c69a72' : '#f5d9a8';
            context.fillRect(tapeX - dust * 7, 103 - Math.sin(dust + progress * 8) * 15, 2 + dust % 3, 3);
          }
        }
      }
      if (current.phase === 'reveal') {
        var size = 94 * (0.4 + Math.sin(reveal * Math.PI * 0.55) * 0.68);
        drawSprite(current.item, 180, 124 - Math.sin(Math.PI * reveal) * 94 + 52 * reveal, size, size);
      }
      context.restore();
    }

    function tick(now) {
      if (!scene) return;
      var current = scene;
      var age = now - current.started;
      if (current.phase === 'focus' && age >= 260) current.phase = 'tape';
      if (current.phase === 'return' && age >= 160) {
        current.progress = 0;
        current.phase = 'tape';
      }
      if (current.phase === 'complete' && age >= 160) {
        current.phase = 'lid';
        current.started = now;
        audio.boxLidPop();
        haptic('medium');
      } else if (current.phase === 'lid' && age >= 340) {
        current.phase = 'reveal';
        current.started = now;
        audio.itemReveal();
      } else if (current.phase === 'reveal' && age >= 380) {
        hide();
        current.finish();
        return;
      }
      panel.dataset.phase = current.phase;
      panel.dataset.progress = current.progress.toFixed(2);
      context.clearRect(0, 0, 360, 268);
      drawBox(now);
      frame = requestAnimationFrame(tick);
    }

    function confirmTape() {
      if (!scene || scene.phase !== 'tape') return;
      scene.phase = 'complete';
      scene.started = performance.now();
      close.disabled = true;
      caption.textContent = '看看箱子里装了什么';
    }

    canvas.addEventListener('pointerdown', function (event) {
      if (!scene || scene.phase !== 'tape' || scene.pointer !== null || event.button !== 0) return;
      var rect = canvas.getBoundingClientRect();
      var x = (event.clientX - rect.left) * 360 / rect.width;
      var y = (event.clientY - rect.top) * 268 / rect.height;
      if (x < 120 || x > 243 || Math.abs(y - (138 - (x - 133) * 41 / 97)) > 22) return;
      audio.unlock();
      scene.pointer = event.pointerId;
      scene.startX = x;
      scene.travel = Math.max(32, 230 - x);
      scene.lastX = x;
      scene.lastAt = performance.now();
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', function (event) {
      if (!scene || scene.pointer !== event.pointerId) return;
      var rect = canvas.getBoundingClientRect();
      var x = (event.clientX - rect.left) * 360 / rect.width;
      var now = performance.now();
      scene.progress = Math.min(1, Math.max(0, (x - scene.startX) / scene.travel));
      audio.tapeRipStep(Math.max(0, x - scene.lastX) / Math.max(1, now - scene.lastAt));
      scene.lastX = x;
      scene.lastAt = now;
    });
    function release(event) {
      if (!scene || scene.pointer !== event.pointerId) return;
      scene.pointer = null;
      if (event.type === 'pointerup' && scene.progress >= 0.72) {
        confirmTape();
      } else {
        scene.phase = 'return';
        scene.started = performance.now();
      }
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('dblclick', function (event) {
      var rect = canvas.getBoundingClientRect();
      var x = (event.clientX - rect.left) * 360 / rect.width;
      var y = (event.clientY - rect.top) * 268 / rect.height;
      if (x >= 120 && x <= 243 && Math.abs(y - (138 - (x - 133) * 41 / 97)) <= 22) {
        if (scene && scene.phase === 'return') scene.phase = 'tape';
        confirmTape();
      }
    });
    canvas.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        confirmTape();
      }
    });

    return {
      active: function () { return !!scene; },
      open: function (box, finish) {
        if (scene) return;
        scene = { started: performance.now(), phase: 'focus', progress: 0, pointer: null, finish: finish,
          base: loadSprite('unpack_base'), item: loadSprite(box.boxItems[0]) };
        caption.textContent = '按住胶带，向右撕开';
        panel.dataset.phase = 'focus';
        panel.hidden = false;
        canvas.focus();
        audio.pickup();
        haptic('light');
        frame = requestAnimationFrame(tick);
      }
    };
  };
}());
