(function () {
  'use strict';

  var app = window.StickerRoom;
  var WIDTH = 400;
  var HEIGHT = 300;
  var STEPS = ['拖动海绵，给猪猪搓出泡沫', '沿亮点冲走泥点和泡沫', '用毛巾擦干剩下的水珠'];
  var ZONES = [
    { x: 114, y: 85, columns: 4, rows: 4 },
    { x: 190, y: 81, columns: 8, rows: 3 },
    { x: 183, y: 135, columns: 9, rows: 3 }
  ];

  // 绘制浴盆和猪猪底图，耳朵角度用于盖章时的短动画。
  function drawScene(ctx, wiggle) {
    function oval(x, y, rx, ry, color, angle) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, angle || 0, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    }
    var backdrop = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    backdrop.addColorStop(0, '#f8f0dd');
    backdrop.addColorStop(1, '#dedac4');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = 'rgba(132, 116, 95, .15)';
    for (var x = 12; x < WIDTH; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 240);
      ctx.stroke();
    }
    oval(207, 260, 155, 19, 'rgba(94, 74, 58, .13)');
    oval(203, 191, 154, 51, '#fff2d9');
    oval(203, 190, 140, 42, '#a6c8bf');

    var coat = ctx.createLinearGradient(145, 70, 255, 202);
    coat.addColorStop(0, '#ffe1d5');
    coat.addColorStop(.58, '#efa9a1');
    coat.addColorStop(1, '#d98284');
    ctx.strokeStyle = '#d88485';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(309, 123);
    ctx.bezierCurveTo(346, 108, 341, 93, 329, 98);
    ctx.bezierCurveTo(321, 104, 336, 116, 345, 101);
    ctx.stroke();
    oval(239, 135, 92, 65, coat, -.08);
    oval(155, 126, 57, 53, coat, -.12);
    oval(121, 83, 14, 26, '#eaa29d', -.57 + wiggle);
    oval(122, 81, 7, 17, '#f4c1b8', -.57 + wiggle);
    oval(163, 77, 12, 25, '#eda6a0', .24 - wiggle);
    oval(164, 75, 6, 15, '#f6c4bc', .24 - wiggle);
    oval(123, 138, 25, 17, '#f3b3aa', -.16);
    oval(111, 139, 2.8, 4.3, '#a76565');
    oval(122, 137, 2.8, 4.3, '#a76565');
    oval(142, 119, 3.6, 4.8, '#634240');
    oval(146, 135, 8, 4, '#ec9693');

    var enamel = ctx.createLinearGradient(0, 187, 0, 253);
    enamel.addColorStop(0, '#e9f0d4');
    enamel.addColorStop(1, '#88a89d');
    ctx.fillStyle = enamel;
    ctx.beginPath();
    ctx.moveTo(50, 189);
    ctx.bezierCurveTo(74, 222, 330, 222, 356, 189);
    ctx.bezierCurveTo(348, 244, 317, 261, 203, 261);
    ctx.bezierCurveTo(96, 261, 58, 245, 50, 189);
    ctx.fill();
    ctx.strokeStyle = '#fff3df';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(50, 188);
    ctx.bezierCurveTo(74, 222, 330, 222, 356, 188);
    ctx.stroke();
  }

  // 为头、背和肚侧布置小块触点。每处独立计数，例如头部 16 个点至少划过 12 个。
  function makeCells() {
    return ZONES.map(function (zone, zoneIndex) {
      var cells = [];
      for (var row = 0; row < zone.rows; row += 1) {
        for (var col = 0; col < zone.columns; col += 1) {
          cells.push({
            x: zone.x + col * 13 + (row % 2) * 3,
            y: zone.y + row * 13 + Math.round(Math.sin(col * .7) * 5),
            zone: zoneIndex,
            step: 0
          });
        }
      }
      return cells;
    });
  }

  // 创建洗澡面板。onFinish 在每单三步都完成时发放报酬，返回本单是否赠送首单皂碟。
  function create(onFinish, onStart) {
    var scene = document.getElementById('pig-scene').getContext('2d');
    var canvas = document.getElementById('pig-effects');
    var fx = canvas.getContext('2d');
    var instruction = document.getElementById('pig-instruction');
    var stamp = document.getElementById('pig-stamp');
    var actions = document.getElementById('pig-actions');
    var steps = document.querySelectorAll('.pig-steps li');
    var buttons = document.querySelectorAll('[data-pig-zone]');
    var cells;
    var step;
    var pointer = null;
    var previous = null;
    var earFrame = 0;
    var lastSound = 0;

    // 单个触点只重画自己的局部区域，泡沫、泥点和水珠透过这一层叠在猪猪底图上。
    function paint(cell) {
      var x = cell.x;
      var y = cell.y;
      fx.clearRect(x - 6, y - 6, 12, 12);
      if (step >= STEPS.length) return;
      if (step === 0 && cell.step === 0 || step === 1 && cell.step === 0) {
        fx.fillStyle = 'rgba(122, 75, 52, .62)';
        fx.beginPath();
        fx.ellipse(x, y, 4.6, 3.5, -.5, 0, 2 * Math.PI);
        fx.fill();
      } else if (cell.step === 1) {
        fx.fillStyle = '#fffaf0';
        fx.beginPath();
        fx.arc(x, y, 4.8, 0, 2 * Math.PI);
        fx.arc(x + 3, y - 3, 2.2, 0, 2 * Math.PI);
        fx.fill();
        fx.fillStyle = '#c5ded8';
        fx.fillRect(x - 2, y + 2, 3, 1);
      } else if (cell.step === 2) {
        fx.fillStyle = '#83bdbc';
        fx.beginPath();
        fx.ellipse(x, y, 2.9, 4.5, .4, 0, 2 * Math.PI);
        fx.fill();
      }
      if (cell.step <= step) {
        fx.fillStyle = 'rgba(255, 247, 212, .95)';
        fx.beginPath();
        fx.arc(x - 1.2, y - 1, 1.25, 0, 2 * Math.PI);
        fx.fill();
      }
    }

    // 更新每一处的清洁百分比，三个区域都达到门槛后才切换工具。
    function updateProgress() {
      var ready = true;
      cells.forEach(function (zone, index) {
        var count = zone.filter(function (cell) { return cell.step > step; }).length;
        var target = Math.ceil(zone.length * .75);
        buttons[index].querySelector('span').textContent = Math.min(100, Math.floor(count * 100 / target)) + '%';
        if (count < target) ready = false;
      });
      if (!ready) return;
      pointer = null;
      previous = null;
      step += 1;
      if (step === STEPS.length) {
        steps[step - 1].classList.remove('active');
        steps[step - 1].classList.add('done');
        var gift = onFinish();
        fx.clearRect(0, 0, WIDTH, HEIGHT);
        instruction.textContent = gift ? '洗好啦！获得 15 金币和小猪皂碟' : '洗好啦！获得 15 金币';
        stamp.hidden = false;
        actions.hidden = false;
        app.Audio.coin();
        app.XhsBridge.haptic('medium');
        var start;
        function animate(now) {
          if (start === undefined) start = now;
          var t = Math.min(1, (now - start) / 550);
          drawScene(scene, Math.sin(t * 23) * (1 - t) * .29);
          earFrame = t < 1 ? window.requestAnimationFrame(animate) : 0;
        }
        earFrame = window.requestAnimationFrame(animate);
        return;
      }
      app.Audio.uiTap();
      showStep();
    }

    // 切换洗澡工具时，把未划过的小块补齐到上一步，便于在下一步继续清洁。
    function showStep() {
      instruction.textContent = STEPS[step];
      for (var i = 0; i < steps.length; i += 1) {
        steps[i].classList.toggle('active', i === step);
        steps[i].classList.toggle('done', i < step);
      }
      fx.clearRect(0, 0, WIDTH, HEIGHT);
      cells.forEach(function (zone, index) {
        buttons[index].querySelector('span').textContent = '0%';
        zone.forEach(function (cell) {
          cell.step = step;
          paint(cell);
        });
      });
    }

    // 处理本次拖动覆盖的触点。线段取样让快速滑过的区域也能计入进度。
    function scrub(from, to) {
      var distance = Math.hypot(to.x - from.x, to.y - from.y);
      var slices = Math.max(1, Math.ceil(distance / 8));
      var changed = false;
      for (var i = 0; i <= slices; i += 1) {
        var x = from.x + (to.x - from.x) * i / slices;
        var y = from.y + (to.y - from.y) * i / slices;
        cells.forEach(function (zone) {
          zone.forEach(function (cell) {
            if (cell.step === step && Math.hypot(cell.x - x, cell.y - y) < 11) {
              cell.step += 1;
              paint(cell);
              changed = true;
            }
          });
        });
      }
      if (!changed) return;
      if (Date.now() - lastSound > 120) {
        app.Audio.bubble(step * 2);
        lastSound = Date.now();
      }
      updateProgress();
    }

    // 将屏上触点换算成 400×300 的场景坐标，适配不同宽度的洗澡面板。
    function point(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * WIDTH / rect.width, y: (e.clientY - rect.top) * HEIGHT / rect.height };
    }

    // 开一张空白委托单。盖章后通过「再接一单」开始新进度。
    function reset() {
      if(onStart)onStart();
      if (earFrame) window.cancelAnimationFrame(earFrame);
      earFrame = 0;
      step = 0;
      cells = makeCells();
      pointer = null;
      previous = null;
      actions.hidden = true;
      stamp.hidden = true;
      drawScene(scene, 0);
      showStep();
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (step >= STEPS.length || pointer !== null || e.button !== 0) return;
      app.Audio.unlock();
      pointer = e.pointerId;
      if (canvas.setPointerCapture) canvas.setPointerCapture(pointer);
      previous = point(e);
      scrub(previous, previous);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pointer) return;
      var next = point(e);
      scrub(previous, next);
      if (pointer !== null) previous = next;
    });
    function release() {
      pointer = null;
      previous = null;
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    for (var j = 0; j < buttons.length; j += 1) {
      // 区域按钮每次擦过一点，供无法连续拖动的玩家完成同一套清洁步骤。
      buttons[j].addEventListener('click', function () {
        if (step >= STEPS.length) return;
        app.Audio.unlock();
        var zone = cells[Number(this.getAttribute('data-pig-zone'))];
        var cell = zone.find(function (tile) { return tile.step === step; });
        if (cell) scrub(cell, cell);
      });
    }
    document.getElementById('btn-pig-again').addEventListener('click', reset);
    return {
      open: reset,
      close: function(){release();if(earFrame)cancelAnimationFrame(earFrame);earFrame=0;}
    };
  }

  app.PigWash = { create: create };
}());
