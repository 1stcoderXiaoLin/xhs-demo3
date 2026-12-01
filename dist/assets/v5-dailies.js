(function () {
  'use strict';

  var DAILY = {
    pet: { title: '给橘宝顺毛', hint: '在肚皮上来回轻抚', reward: 15 },
    window: { title: '擦亮法式窗', hint: '轻轻擦开窗上的雾气', reward: 18 },
    latte: { title: '手冲抹茶拿铁', hint: '按住倒奶泡，再沿轮廓画一颗心', reward: 15 },
    plant: { title: '窗台绿植养护', hint: '摘掉两片枯叶，再按住浇水', reward: 15 },
    blind: { title: '拆开惊喜盲袋', hint: '沿封口向右撕开', reward: 0 }
  };

  window.IsoHome.DAILY = DAILY;
  window.IsoHome.renderDaily = function (parent, type, mood, vista, finish) {
    var audio = window.IsoHome.Audio;
    var activity = DAILY[type];
    var stage = document.createElement('div');
    var canvas = document.createElement('canvas');
    var hint = document.createElement('p');
    canvas.width = 320;
    canvas.height = 220;
    canvas.setAttribute('aria-label', activity.hint);
    stage.className = 'daily-stage';
    hint.className = 'daily-progress';
    stage.appendChild(canvas);
    parent.appendChild(stage);
    parent.appendChild(hint);
    hint.textContent = activity.hint;
    var ctx = canvas.getContext('2d');
    var images = {};
    var progress = 0;
    var pointer = null;
    var previous = null;
    var heldMs = 0;
    var lastFrame = 0;
    var traceDirection = 0;
    var soundAt = 0;
    var finished = false;
    var animation = 0;
    var deadLeaves = [true, true];
    var visited = {};
    var visitedCount = 0;
    var art = {
      window: ['vista_' + vista],
      pet: ['cat_belly', 'cat_belly_happy', 'orange_cat'],
      latte: ['latte_top', 'matcha_latte'],
      plant: ['monstera_pot', 'succulent_pot', 'watering_can'],
      blind: ['blind_pink', 'blind_gold']
    };
    (art[type] || []).forEach(function (id) {
      var entry = window.IsoHome.SPRITE_META[id];
      if (!entry) return;
      var image = new Image();
      images[id] = image;
      image.onload = paint;
      image.src = entry.src;
    });

    function sprite(id, x, y, w, h) {
      var image = images[id];
      if (!image || !image.complete || !image.naturalWidth) return false;
      var scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
      var width = image.naturalWidth * scale;
      var height = image.naturalHeight * scale;
      ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
      return true;
    }

    var fog = document.createElement('canvas');
    fog.width = 320;
    fog.height = 220;
    var mist = fog.getContext('2d');
    mist.fillStyle = 'rgba(255,248,226,0.90)';
    mist.fillRect(0, 0, 320, 220);
    mist.strokeStyle = 'rgba(255,255,255,0.6)';
    for (var drop = 0; drop < 16; drop += 1) {
      mist.beginPath();
      mist.ellipse(17 + (drop * 43) % 300, 20 + (drop * 61) % 185, 2, 5, 0.1, 0, Math.PI * 2);
      mist.stroke();
    }

    function paint() {
      ctx.clearRect(0, 0, 320, 220);
      var background = ctx.createRadialGradient(160, 102, 6, 160, 102, 200);
      background.addColorStop(0, '#fff2d8');
      background.addColorStop(1, '#dec5a9');
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 320, 220);
      if (type === 'pet') {
        if (!sprite(progress > 0.5 ? 'cat_belly_happy' : 'cat_belly', 160, 113, 288, 196) &&
            !sprite('cat_belly', 160, 113, 288, 196)) sprite('orange_cat', 160, 113, 230, 182);
        ctx.fillStyle = '#b36d62';
        ctx.font = '24px sans-serif';
        if (progress) ctx.fillText('♥', 226, 55);
      } else if (type === 'window') {
        var weather = { afternoon: ['#aacdd3', '#f7d3ad'], sunset: ['#c996ac', '#f8bc8e'],
          rain: ['#7e98a6', '#c5bdad'], night: ['#515675', '#8986a1'] }[mood] || ['#aacdd3', '#f7d3ad'];
        var sky = ctx.createLinearGradient(0, 0, 0, 220);
        sky.addColorStop(0, weather[0]);
        sky.addColorStop(1, weather[1]);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 320, 220);
        ctx.fillStyle = '#f6d4ac';
        ctx.beginPath();
        ctx.arc(231, 71, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a6aaa0';
        ctx.beginPath();
        ctx.moveTo(0, 159);
        ctx.quadraticCurveTo(75, 124, 181, 176);
        ctx.quadraticCurveTo(250, 195, 320, 139);
        ctx.lineTo(320, 220);
        ctx.lineTo(0, 220);
        ctx.fill();
        var scenery = images['vista_' + vista];
        if (scenery && scenery.complete && scenery.naturalWidth) {
          var crop = scenery.naturalWidth * 220 / 320;
          ctx.drawImage(scenery, 0, (scenery.naturalHeight - crop) / 2, scenery.naturalWidth, crop, 0, 0, 320, 220);
        }
        ctx.drawImage(fog, 0, 0);
        ctx.strokeStyle = '#ad8e6f';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, 312, 212);
        ctx.fillStyle = '#d5b998';
        ctx.fillRect(157, 0, 6, 220);
      } else if (type === 'latte') {
        if (!sprite('latte_top', 160, 110, 220, 196)) sprite('matcha_latte', 160, 110, 178, 184);
        if (progress >= 0.35) {
          // 虚线给出完整拉花轨迹，光点标明第一笔的位置。
          ctx.strokeStyle = '#fff5d4';
          ctx.lineWidth = 3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          heart.forEach(function (point, index) {
            if (index === 0) ctx.moveTo(point[0], point[1]);
            else ctx.lineTo(point[0], point[1]);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fff9e6';
          ctx.beginPath();
          ctx.arc(heart[0][0], heart[0][1], 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff9e6';
          ctx.lineWidth = 5;
          ctx.beginPath();
          heart.forEach(function (_, index) {
            if (!visitedCount || index >= visitedCount) return;
            var point = heart[traceDirection < 0 && index ? heart.length - 1 - index : index];
            if (index === 0) ctx.moveTo(point[0], point[1]);
            else ctx.lineTo(point[0], point[1]);
          });
          ctx.stroke();
        }
      } else if (type === 'plant') {
        if (!sprite('monstera_pot', 154, 110, 164, 165)) sprite('succulent_pot', 154, 110, 164, 165);
        sprite('watering_can', 264, 160, 95, 100);
        for (var i = 0; i < 2; i += 1) {
          if (!deadLeaves[i]) continue;
          ctx.fillStyle = '#b98545';
          ctx.beginPath();
          ctx.ellipse(92 + 120 * i, 86, 12, 7, i ? 0.65 : -0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        if (progress > 0) {
          ctx.fillStyle = 'rgba(140,174,172,0.8)';
          for (var water = 0; water < 8; water += 1) {
            ctx.fillRect(174 + 7 * water, 99 - 15 * Math.sin(water * 0.45) + 9 * Math.sin(progress * 48 + water), 3, 5);
          }
        }
      } else {
        if (!sprite('blind_pink', 160, 114, 172, 200)) {
          ctx.fillStyle = '#d99b95';
          ctx.fillRect(95, 55, 130, 127);
        }
        ctx.strokeStyle = '#fff3e1';
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(98 + progress * 124, 68);
        ctx.lineTo(222, 68);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    var heart = [[160, 138], [137, 119], [126, 96], [138, 83], [152, 85], [160, 96],
      [168, 85], [182, 83], [194, 96], [183, 119], [160, 138]];

    function done() {
      if (finished || !canvas.isConnected) return;
      finished = true;
      cancelAnimationFrame(animation);
      audio.itemReveal();
      finish();
    }

    function point(event) {
      var rect = canvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left) * 320 / rect.width, y: (event.clientY - rect.top) * 220 / rect.height };
    }

    function wipe(at) {
      var brush = mist.createRadialGradient(at.x, at.y, 9, at.x, at.y, 28);
      brush.addColorStop(0, 'black');
      brush.addColorStop(0.62, 'rgba(0,0,0,0.85)');
      brush.addColorStop(1, 'rgba(0,0,0,0)');
      mist.globalCompositeOperation = 'destination-out';
      mist.fillStyle = brush;
      mist.fillRect(at.x - 28, at.y - 28, 56, 56);
      for (var x = 0; x < 20; x += 1) {
        for (var y = 0; y < 14; y += 1) {
          var key = x * 14 + y;
          if (!visited[key] && Math.hypot(x * 16 + 8 - at.x, y * 220 / 14 + 8 - at.y) <= 22) {
            visited[key] = true;
            visitedCount += 1;
          }
        }
      }
      progress = visitedCount / 224;
    }

    function playHold(now) {
      if (finished || pointer === null || !canvas.isConnected || document.hidden) return;
      // 每次只累计这一段按住的时间，松手后下一段接着算。
      heldMs = Math.min(2500, heldMs + Math.min(64, Math.max(0, now - lastFrame)));
      lastFrame = now;
      var percent = Math.round(heldMs / 25);
      progress = heldMs / 2500 * (type === 'latte' ? 0.35 : 1);
      hint.textContent = type === 'latte' && heldMs === 2500 ? '从光点出发，沿虚线画爱心' :
        (type === 'latte' ? '倒奶泡 ' : '浇水 ') + percent + '%';
      if (now - soundAt > 410) { audio.coffeePour(); soundAt = now; }
      paint();
      if (progress >= 1) done();
      else if (type === 'plant' || progress < 0.35) animation = requestAnimationFrame(playHold);
    }

    canvas.addEventListener('pointerdown', function (event) {
      if (finished || pointer !== null || event.button !== 0) return;
      audio.unlock();
      pointer = event.pointerId;
      previous = point(event);
      lastFrame = performance.now();
      canvas.setPointerCapture(pointer);
      if (type === 'plant' && (deadLeaves[0] || deadLeaves[1])) {
        deadLeaves.forEach(function (leaf, index) {
          if (leaf && Math.hypot(previous.x - (92 + 120 * index), previous.y - 86) < 26) {
            deadLeaves[index] = false;
            audio.uiTap();
          }
        });
        if (!deadLeaves[0] && !deadLeaves[1]) hint.textContent = '按住水壶浇水';
        paint();
      } else if ((type === 'plant' && previous.x > 205) || (type === 'latte' && progress < 0.35)) {
        animation = requestAnimationFrame(playHold);
      }
    });

    canvas.addEventListener('pointermove', function (event) {
      if (pointer !== event.pointerId || finished) return;
      var current = point(event);
      var distance = Math.hypot(current.x - previous.x, current.y - previous.y);
      if (distance < 1) return;
      var now = performance.now();
      if (type === 'pet' && Math.hypot(current.x - 160, current.y - 110) < 112) {
        progress = Math.min(1, progress + Math.min(45, distance) / 780);
        hint.textContent = '♥'.repeat(Math.floor(Math.min(1, progress) * 5)) + '♡'.repeat(5 - Math.floor(Math.min(1, progress) * 5));
        if (now - soundAt > 420) { audio.catPurrSpa(); soundAt = now; }
        if (progress >= 1) done();
      } else if (type === 'window') {
        var segments = Math.ceil(distance / 12);
        for (var j = 1; j <= segments; j += 1) wipe({ x: previous.x + (current.x - previous.x) * j / segments,
          y: previous.y + (current.y - previous.y) * j / segments });
        if (now - soundAt > 80) { audio.windowWipe(distance / 16); soundAt = now; }
        if (progress >= 0.8) done();
      } else if (type === 'latte' && progress >= 0.35 && visitedCount < heart.length) {
        var steps = Math.ceil(distance / 8);
        for (var step = 1; step <= steps && visitedCount < heart.length; step += 1) {
          var x = previous.x + (current.x - previous.x) * step / steps;
          var y = previous.y + (current.y - previous.y) * step / steps;
          if (!traceDirection && visitedCount === 1) {
            var left = Math.hypot(x - heart[1][0], y - heart[1][1]);
            var right = Math.hypot(x - heart[9][0], y - heart[9][1]);
            if (Math.min(left, right) < 24) traceDirection = left <= right ? 1 : -1;
          }
          var index = traceDirection < 0 && visitedCount ? heart.length - 1 - visitedCount : visitedCount;
          var target = heart[index];
          if (Math.hypot(x - target[0], y - target[1]) < (visitedCount <= 1 ? 24 : 28) &&
              (visitedCount !== 1 || traceDirection)) visitedCount += 1;
          if (visitedCount >= heart.length - 2 && Math.hypot(x - heart[0][0], y - heart[0][1]) < 30) {
            visitedCount = heart.length;
          }
        }
        if (visitedCount === heart.length) done();
      } else if (type === 'blind') {
        progress = Math.max(0, Math.min(1, progress + (current.x - previous.x) / 142));
        if (progress > 0.72) { audio.foilTear(); done(); }
      }
      previous = current;
      paint();
    });
    function release(event) {
      if (pointer !== event.pointerId) return;
      pointer = null;
      cancelAnimationFrame(animation);
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    paint();
  };
}());
