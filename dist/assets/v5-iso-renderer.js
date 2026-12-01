(function () {
  'use strict';

  window.IsoHome = window.IsoHome || {};

  function getCat() {
    return window.IsoHome.Catalog;
  }

  function getModel() {
    return window.IsoHome.Model;
  }

  function createRenderer(canvas, onReady) {
    var ctx = canvas.getContext('2d');
    var sprites = {};
    var photoImages = {};
    var ready = false;
    var rafId = null;
    var lastTime = 0;
    var elapsed = 0;
    var particles = [];
    var dustMotes = [];
    var rainDrops = [];
    var bounceMap = {};
    var fallingBoxes = {};
    var foldingBoxes = [];
    var catBubble = null;

    var camera = {
      zoom: 1,
      panX: 0,
      panY: 0,
      baseZoom: 1,
      originX: 0,
      originY: 0
    };

    var viewState = {
      appState: null,
      selectedUid: null,
      dragPreview: null,
      hoverUid: null,
      catPhase: 0
    };

    for (var d = 0; d < 24; d += 1) {
      dustMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.0 + Math.random() * 1.8,
        speed: 0.015 + Math.random() * 0.025,
        phase: Math.random() * Math.PI * 2
      });
    }
    for (var r = 0; r < 22; r += 1) {
      rainDrops.push({
        u: Math.random(),
        v: Math.random(),
        len: 0.09 + Math.random() * 0.09,
        speed: 0.9 + Math.random() * 0.6
      });
    }

    function preloadSprites() {
      var metaMap = window.IsoHome.SPRITE_META || {};
      var keys = Object.keys(metaMap);
      var loaded = 0;
      if (keys.length === 0) {
        ready = true;
        if (typeof onReady === 'function') onReady();
        return;
      }
      keys.forEach(function (id) {
        var img = new Image();
        img.onload = function () {
          sprites[id] = img;
          loaded += 1;
          if (loaded === keys.length) {
            ready = true;
            if (typeof onReady === 'function') onReady();
          }
        };
        img.onerror = function () {
          loaded += 1;
          if (loaded === keys.length) {
            ready = true;
            if (typeof onReady === 'function') onReady();
          }
        };
        img.src = metaMap[id].src;
      });
    }

    function ensurePhotoImage(photoId, dataUrl) {
      if (!photoId || !dataUrl) return null;
      if (photoImages[photoId] && photoImages[photoId].src === dataUrl) {
        return photoImages[photoId].img;
      }
      var img = new Image();
      img.src = dataUrl;
      photoImages[photoId] = { src: dataUrl, img: img };
      return img;
    }

    function computeCameraTransform(cssW, cssH) {
      var cat = getCat();
      var worldW = cat.GRID_MAX * cat.SUB_HALF_W * 2; // 576
      var fitZoom = Math.min((cssW * 0.91) / worldW, (cssH * 0.56) / 420);
      fitZoom = Math.max(0.5, Math.min(1.35, fitZoom));
      camera.baseZoom = fitZoom;
      var effectiveZoom = fitZoom * camera.zoom;
      var originX = cssW * 0.5 + camera.panX;
      var originY = cssH * 0.44 + camera.panY;
      camera.originX = originX;
      camera.originY = originY;
      return {
        zoom: effectiveZoom,
        originX: originX,
        originY: originY
      };
    }

    function isoToScreen(gx, gy, gz, cam) {
      var cat = getCat();
      var c = cam || computeCameraTransform(canvas.clientWidth || 390, canvas.clientHeight || 640);
      var wx = (gx - gy) * cat.SUB_HALF_W;
      var wy = (gx + gy) * cat.SUB_HALF_H - (gz || 0) * cat.UNIT_Z;
      return {
        x: c.originX + wx * c.zoom,
        y: c.originY + wy * c.zoom
      };
    }

    function screenToIsoAtZ(sx, sy, gz, cam) {
      var cat = getCat();
      var c = cam || computeCameraTransform(canvas.clientWidth || 390, canvas.clientHeight || 640);
      var wx = (sx - c.originX) / c.zoom;
      var wy = (sy - c.originY) / c.zoom + (gz || 0) * cat.UNIT_Z;
      var a = wx / cat.SUB_HALF_W; // gx - gy
      var b = wy / cat.SUB_HALF_H; // gx + gy
      return {
        gx: (a + b) * 0.5,
        gy: (b - a) * 0.5
      };
    }

    function triggerBounce(uid) {
      bounceMap[uid] = { start: performance.now(), duration: 280 };
    }

    function spawnParticles(type, gx, gy, gz) {
      var count = type === 'confetti' ? 16 : (type === 'heart' ? 4 : (type === 'note' ? 3 : 5));
      for (var i = 0; i < count; i += 1) {
        particles.push({
          type: type,
          gx: gx + (Math.random() - 0.5) * 0.9,
          gy: gy + (Math.random() - 0.5) * 0.9,
          gz: gz + 0.3 + Math.random() * 0.25,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6,
          vz: type === 'confetti' ? (1.2 + Math.random() * 1.4) : (0.55 + Math.random() * 0.45),
          life: 0,
          maxLife: type === 'confetti' ? 1.15 : 1.4,
          color: ['#F3A6B8', '#F6CF7D', '#A7C7A8', '#F5E7CE'][i % 4]
        });
      }
    }

    function drawPoly(c2d, pts) {
      c2d.beginPath();
      c2d.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i += 1) {
        c2d.lineTo(pts[i].x, pts[i].y);
      }
      c2d.closePath();
    }

    function drawBackdrop(c2d, w, h, mood) {
      var grad = c2d.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.48, Math.max(w, h) * 0.78);
      if (mood === 'sunset') {
        grad.addColorStop(0, '#FFF1E3');
        grad.addColorStop(0.55, '#F5DEC9');
        grad.addColorStop(1, '#E6C3B3');
      } else if (mood === 'rain') {
        grad.addColorStop(0, '#363C54');
        grad.addColorStop(0.55, '#272C40');
        grad.addColorStop(1, '#1B1F2E');
      } else if (mood === 'night') {
        grad.addColorStop(0, '#2B2F46');
        grad.addColorStop(0.55, '#1D2033');
        grad.addColorStop(1, '#131624');
      } else {
        grad.addColorStop(0, '#FFFBF4');
        grad.addColorStop(0.6, '#F4ECE0');
        grad.addColorStop(1, '#E8DCCB');
      }
      c2d.fillStyle = grad;
      c2d.fillRect(0, 0, w, h);
    }

    function drawRoomShell(c2d, state, cam) {
      var cat = getCat();
      var G = cat.GRID_MAX;
      var H = cat.WALL_HEIGHT;
      var T = 0.55; // 墙体视觉厚度（半格单位）
      var slabDepth = 0.48; // 地板截面厚度
      var wallTheme = cat.WALL_THEMES[state.wallTheme] || cat.WALL_THEMES.cream_plaster;
      var floorTheme = cat.FLOOR_THEMES[state.floorTheme] || cat.FLOOR_THEMES.honey_herringbone;

      // 1. 整体悬浮微缩盒柔和底影
      c2d.save();
      var shadowPts = [
        isoToScreen(0.4, 0.4, -slabDepth - 0.14, cam),
        isoToScreen(G + 0.35, 0.4, -slabDepth - 0.14, cam),
        isoToScreen(G + 0.35, G + 0.35, -slabDepth - 0.14, cam),
        isoToScreen(0.4, G + 0.35, -slabDepth - 0.14, cam)
      ];
      drawPoly(c2d, shadowPts);
      c2d.fillStyle = (state.mood === 'rain' || state.mood === 'night') ? 'rgba(8, 10, 18, 0.42)' : 'rgba(110, 86, 62, 0.14)';
      c2d.fill();
      c2d.restore();

      // 2. 地板 3D 立体切面（左前侧面 + 右前侧面）
      var pL0 = isoToScreen(0, G, 0, cam);
      var pF0 = isoToScreen(G, G, 0, cam);
      var pR0 = isoToScreen(G, 0, 0, cam);
      var pLB = isoToScreen(0, G, -slabDepth, cam);
      var pFB = isoToScreen(G, G, -slabDepth, cam);
      var pRB = isoToScreen(G, 0, -slabDepth, cam);

      drawPoly(c2d, [pL0, pF0, pFB, pLB]);
      c2d.fillStyle = floorTheme.sideL;
      c2d.fill();

      drawPoly(c2d, [pF0, pR0, pRB, pFB]);
      c2d.fillStyle = floorTheme.sideR;
      c2d.fill();

      // 3. 地板顶面与木纹
      var floorTop = [
        isoToScreen(0, 0, 0, cam),
        isoToScreen(G, 0, 0, cam),
        isoToScreen(G, G, 0, cam),
        isoToScreen(0, G, 0, cam)
      ];
      c2d.save();
      drawPoly(c2d, floorTop);
      c2d.fillStyle = floorTheme.base;
      c2d.fill();
      c2d.clip();

      // 绘制细腻地板拼花纹理（严格沿等距轴向）
      c2d.lineWidth = Math.max(0.75, 1.0 * cam.zoom);
      if (floorTheme.pattern === 'herringbone') {
        for (var gx = 0; gx < G; gx += 2) {
          for (var gy = 0; gy < G; gy += 2) {
            var isAlt = ((gx + gy) / 2) % 2 === 0;
            var tilePts = [
              isoToScreen(gx, gy, 0, cam),
              isoToScreen(gx + 2, gy, 0, cam),
              isoToScreen(gx + 2, gy + 2, 0, cam),
              isoToScreen(gx, gy + 2, 0, cam)
            ];
            drawPoly(c2d, tilePts);
            c2d.fillStyle = isAlt ? floorTheme.base : floorTheme.alt;
            c2d.fill();
            c2d.strokeStyle = floorTheme.line;
            c2d.globalAlpha = 0.24;
            c2d.stroke();
            c2d.globalAlpha = 1;
            // 人字拼对角木条分割
            var m1 = isoToScreen(gx + 1, gy, 0, cam);
            var m2 = isoToScreen(gx + 1, gy + 2, 0, cam);
            var m3 = isoToScreen(gx, gy + 1, 0, cam);
            var m4 = isoToScreen(gx + 2, gy + 1, 0, cam);
            c2d.beginPath();
            if (isAlt) {
              c2d.moveTo(m1.x, m1.y);
              c2d.lineTo(m2.x, m2.y);
            } else {
              c2d.moveTo(m3.x, m3.y);
              c2d.lineTo(m4.x, m4.y);
            }
            c2d.strokeStyle = floorTheme.line;
            c2d.globalAlpha = 0.2;
            c2d.stroke();
            c2d.globalAlpha = 1;
          }
        }
      } else {
        for (var px = 0; px < G; px += 2) {
          var lStart = isoToScreen(px, 0, 0, cam);
          var lEnd = isoToScreen(px, G, 0, cam);
          c2d.beginPath();
          c2d.moveTo(lStart.x, lStart.y);
          c2d.lineTo(lEnd.x, lEnd.y);
          c2d.strokeStyle = floorTheme.line;
          c2d.globalAlpha = 0.26;
          c2d.stroke();
        }
        for (var py = 0; py < G; py += 4) {
          var pStart = isoToScreen(0, py, 0, cam);
          var pEnd = isoToScreen(G, py, 0, cam);
          c2d.beginPath();
          c2d.moveTo(pStart.x, pStart.y);
          c2d.lineTo(pEnd.x, pEnd.y);
          c2d.globalAlpha = 0.16;
          c2d.stroke();
        }
        c2d.globalAlpha = 1;
      }

      // 墙脚 AO 环境光遮蔽渐变
      var aoL = [
        isoToScreen(0, 0, 0, cam),
        isoToScreen(1.4, 0, 0, cam),
        isoToScreen(1.4, G, 0, cam),
        isoToScreen(0, G, 0, cam)
      ];
      drawPoly(c2d, aoL);
      c2d.fillStyle = 'rgba(85, 62, 42, 0.08)';
      c2d.fill();

      var aoR = [
        isoToScreen(0, 0, 0, cam),
        isoToScreen(G, 0, 0, cam),
        isoToScreen(G, 1.4, 0, cam),
        isoToScreen(0, 1.4, 0, cam)
      ];
      drawPoly(c2d, aoR);
      c2d.fillStyle = 'rgba(85, 62, 42, 0.10)';
      c2d.fill();
      c2d.restore();

      // 4. 左后墙 (gx=0, gy: 0..G) 与右后墙 (gy=0, gx: 0..G)
      var c00 = isoToScreen(0, 0, 0, cam);
      var c0G = isoToScreen(0, G, 0, cam);
      var cG0 = isoToScreen(G, 0, 0, cam);
      var t00 = isoToScreen(0, 0, H, cam);
      var t0G = isoToScreen(0, G, H, cam);
      var tG0 = isoToScreen(G, 0, H, cam);

      // 墙体外部厚度顶面与端面
      var o00 = isoToScreen(-T, -T, H, cam);
      var o0G = isoToScreen(-T, G, H, cam);
      var oG0 = isoToScreen(G, -T, H, cam);
      var b0G = isoToScreen(-T, G, -slabDepth, cam);
      var bG0 = isoToScreen(G, -T, -slabDepth, cam);

      // 左后墙顶盖 & 左侧剖面
      drawPoly(c2d, [o00, t00, t0G, o0G]);
      c2d.fillStyle = wallTheme.cap;
      c2d.fill();

      drawPoly(c2d, [o0G, t0G, pL0, pLB, b0G]);
      c2d.fillStyle = wallTheme.trim;
      c2d.fill();

      // 右后墙顶盖 & 右侧剖面
      drawPoly(c2d, [o00, oG0, tG0, t00]);
      c2d.fillStyle = wallTheme.cap;
      c2d.fill();

      drawPoly(c2d, [tG0, oG0, bG0, pRB, pR0]);
      c2d.fillStyle = wallTheme.trim;
      c2d.fill();

      // 左后墙内立面
      drawPoly(c2d, [t00, t0G, c0G, c00]);
      c2d.fillStyle = wallTheme.leftWall;
      c2d.fill();

      // 右后墙内立面
      drawPoly(c2d, [t00, tG0, cG0, c00]);
      c2d.fillStyle = wallTheme.rightWall;
      c2d.fill();

      // 法式半墙护墙线 & 踢脚线
      drawWallWainscoting(c2d, 'left', wallTheme, cam);
      drawWallWainscoting(c2d, 'right', wallTheme, cam);

      // 墙角线柔和交界阴影
      var cornerGrad = c2d.createLinearGradient(c00.x - 16 * cam.zoom, c00.y, c00.x + 16 * cam.zoom, c00.y);
      cornerGrad.addColorStop(0, 'rgba(90, 68, 48, 0)');
      cornerGrad.addColorStop(0.5, 'rgba(90, 68, 48, 0.11)');
      cornerGrad.addColorStop(1, 'rgba(90, 68, 48, 0)');
      drawPoly(c2d, [
        isoToScreen(0, 1.2, H, cam),
        isoToScreen(1.2, 0, H, cam),
        isoToScreen(1.2, 0, 0, cam),
        isoToScreen(0, 1.2, 0, cam)
      ]);
      c2d.fillStyle = cornerGrad;
      c2d.fill();

      // 5. 左后墙法式阳光大窗 + 窗外四天气风景 + 立体窗台
      drawLeftWindowAndSill(c2d, state, wallTheme, cam);
      if (state.activeRoom === 'sanctuary') {
        // 花房的半透木格天窗沿用房间的等距投影。
        var roof = [isoToScreen(0, 0, H, cam), isoToScreen(6, 0, H, cam),
          isoToScreen(6, 6, H, cam), isoToScreen(0, 6, H, cam)];
        drawPoly(c2d, roof);
        c2d.fillStyle = state.mood === 'rain' ? 'rgba(149,175,178,0.42)' : 'rgba(250,228,175,0.43)';
        c2d.fill();
        c2d.strokeStyle = '#b19c7a';
        c2d.lineWidth = 3;
        c2d.stroke();
        for (var beam = 2; beam < 6; beam += 2) {
          var near = isoToScreen(beam, 0, H, cam);
          var far = isoToScreen(beam, 6, H, cam);
          c2d.beginPath();
          c2d.moveTo(near.x, near.y);
          c2d.lineTo(far.x, far.y);
          c2d.stroke();
        }
      }
    }

    function drawWallWainscoting(c2d, side, wallTheme, cam) {
      var cat = getCat();
      var G = cat.GRID_MAX;
      var skirtZ = 0.24;
      var railZ = 1.05;

      function pt(u, z) {
        return side === 'left' ? isoToScreen(0, u, z, cam) : isoToScreen(u, 0, z, cam);
      }

      // 踢脚线
      drawPoly(c2d, [pt(0, skirtZ), pt(G, skirtZ), pt(G, 0), pt(0, 0)]);
      c2d.fillStyle = wallTheme.panel;
      c2d.fill();
      c2d.strokeStyle = wallTheme.trim;
      c2d.lineWidth = Math.max(1, 1.2 * cam.zoom);
      c2d.beginPath();
      c2d.moveTo(pt(0, skirtZ).x, pt(0, skirtZ).y);
      c2d.lineTo(pt(G, skirtZ).x, pt(G, skirtZ).y);
      c2d.stroke();

      // 半墙腰线
      c2d.beginPath();
      c2d.moveTo(pt(0, railZ).x, pt(0, railZ).y);
      c2d.lineTo(pt(G, railZ).x, pt(G, railZ).y);
      c2d.strokeStyle = wallTheme.trim;
      c2d.globalAlpha = 0.72;
      c2d.stroke();
      c2d.globalAlpha = 1;

      // 护墙小线框
      for (var u = 1; u < G - 1; u += 4) {
        if (side === 'left' && u >= 3 && u <= 11) continue; // 避开左墙窗户下方可适当简化
        drawPoly(c2d, [
          pt(u + 0.3, railZ - 0.16),
          pt(u + 3.2, railZ - 0.16),
          pt(u + 3.2, skirtZ + 0.12),
          pt(u + 0.3, skirtZ + 0.12)
        ]);
        c2d.strokeStyle = wallTheme.trim;
        c2d.globalAlpha = 0.55;
        c2d.stroke();
        c2d.globalAlpha = 1;
      }
    }

    function drawLeftWindowAndSill(c2d, state, wallTheme, cam) {
      var wide = state.activeRoom === 'living';
      var y0 = wide ? 3.1 : 4.2;
      var y1 = wide ? 12.1 : 10.8;
      var z0 = 1.28;
      var z1 = 3.25;

      function wpt(y, z) {
        return isoToScreen(0, y, z, cam);
      }

      // 外窗框（奶白木框）
      var framePts = [
        wpt(y0 - 0.25, z1 + 0.18),
        wpt(y1 + 0.25, z1 + 0.18),
        wpt(y1 + 0.25, z0 - 0.08),
        wpt(y0 - 0.25, z0 - 0.08)
      ];
      drawPoly(c2d, framePts);
      c2d.fillStyle = '#FBF6EE';
      c2d.fill();
      c2d.strokeStyle = wallTheme.trim;
      c2d.lineWidth = Math.max(1.2, 1.5 * cam.zoom);
      c2d.stroke();

      // 窗玻璃开洞区域
      var glassPts = [
        wpt(y0, z1),
        wpt(y1, z1),
        wpt(y1, z0),
        wpt(y0, z0)
      ];
      c2d.save();
      drawPoly(c2d, glassPts);
      c2d.clip();

      // 窗外天空渐变
      var topMid = wpt((y0 + y1) * 0.5, z1);
      var botMid = wpt((y0 + y1) * 0.5, z0);
      var sky = c2d.createLinearGradient(topMid.x, topMid.y, botMid.x, botMid.y);
      if (state.mood === 'sunset') {
        sky.addColorStop(0, '#D9A7C7');
        sky.addColorStop(0.55, '#F6C098');
        sky.addColorStop(1, '#FFE6B8');
      } else if (state.mood === 'rain') {
        sky.addColorStop(0, '#232B45');
        sky.addColorStop(0.6, '#394666');
        sky.addColorStop(1, '#505E7C');
      } else if (state.mood === 'night') {
        sky.addColorStop(0, '#14192D');
        sky.addColorStop(0.6, '#232B4B');
        sky.addColorStop(1, '#373D60');
      } else {
        sky.addColorStop(0, '#9ECBE8');
        sky.addColorStop(0.65, '#CBE4F5');
        sky.addColorStop(1, '#F5EFE2');
      }
      c2d.fillStyle = sky;
      c2d.fillRect(wpt(y1, z1).x - 20, topMid.y - 20, 260 * cam.zoom, 220 * cam.zoom);

      // 远山与樱花剪影/枝丫
      var hillA = wpt(y0 + 0.5, z0 + 0.35);
      var hillB = wpt(y1 - 0.5, z0 + 0.25);
      c2d.beginPath();
      c2d.moveTo(wpt(y1 + 1, z0 - 0.2).x, wpt(y1 + 1, z0 - 0.2).y);
      c2d.quadraticCurveTo(hillB.x, hillB.y, (hillA.x + hillB.x) * 0.5, hillA.y + 8 * cam.zoom);
      c2d.quadraticCurveTo(hillA.x, hillA.y - 4 * cam.zoom, wpt(y0 - 1, z0 - 0.2).x, wpt(y0 - 1, z0 - 0.2).y);
      c2d.lineTo(wpt(y0 - 1, z0 - 0.4).x, wpt(y0 - 1, z0 - 0.4).y);
      c2d.lineTo(wpt(y1 + 1, z0 - 0.4).x, wpt(y1 + 1, z0 - 0.4).y);
      c2d.closePath();
      c2d.fillStyle = state.mood === 'rain' || state.mood === 'night' ? 'rgba(30, 38, 60, 0.72)' : 'rgba(166, 198, 174, 0.78)';
      c2d.fill();

      // 窗角探入的一簇小樱花/绿叶
      var branchP = wpt(y0 + 1.1, z1 - 0.35);
      var blossomColors = (state.mood === 'rain' || state.mood === 'night')
        ? ['rgba(125, 118, 152, 0.75)', 'rgba(155, 142, 176, 0.7)']
        : ['#F6C5CE', '#FADCE2'];
      for (var b = 0; b < 5; b += 1) {
        c2d.beginPath();
        c2d.arc(branchP.x - (b * 10) * cam.zoom, branchP.y + ((b % 2) * 8) * cam.zoom, (11 - b * 0.9) * cam.zoom, 0, Math.PI * 2);
        c2d.fillStyle = blossomColors[b % 2];
        c2d.fill();
      }

      // 星月 or 雨丝
      if (state.mood === 'night') {
        var moonP = wpt(y1 - 1.5, z1 - 0.55);
        c2d.beginPath();
        c2d.arc(moonP.x, moonP.y, 9 * cam.zoom, 0, Math.PI * 2);
        c2d.fillStyle = '#FFF3C4';
        c2d.fill();
        c2d.beginPath();
        c2d.arc(moonP.x + 3.5 * cam.zoom, moonP.y - 2 * cam.zoom, 8 * cam.zoom, 0, Math.PI * 2);
        c2d.fillStyle = '#1C223B';
        c2d.fill();
      } else if (state.mood === 'rain') {
        c2d.strokeStyle = 'rgba(205, 224, 255, 0.55)';
        c2d.lineWidth = Math.max(1, 1.1 * cam.zoom);
        for (var ri = 0; ri < rainDrops.length; ri += 1) {
          var rd = rainDrops[ri];
          var ry = y0 + rd.u * (y1 - y0);
          var rz = z1 - ((rd.v + elapsed * rd.speed) % 1.0) * (z1 - z0);
          var rp1 = wpt(ry, rz);
          var rp2 = wpt(ry + 0.14, rz - rd.len * 1.8);
          c2d.beginPath();
          c2d.moveTo(rp1.x, rp1.y);
          c2d.lineTo(rp2.x, rp2.y);
          c2d.stroke();
        }
      }

      // 窗格木条
      var midY = (y0 + y1) * 0.5;
      var midZ = (z0 + z1) * 0.52;
      c2d.strokeStyle = '#F9F3EA';
      c2d.lineWidth = Math.max(2, 3.2 * cam.zoom);
      c2d.beginPath();
      c2d.moveTo(wpt(midY, z1).x, wpt(midY, z1).y);
      c2d.lineTo(wpt(midY, z0).x, wpt(midY, z0).y);
      c2d.moveTo(wpt(y0, midZ).x, wpt(y0, midZ).y);
      c2d.lineTo(wpt(y1, midZ).x, wpt(y1, midZ).y);
      c2d.stroke();

      // 轻柔白纱窗帘垂角
      c2d.fillStyle = 'rgba(255, 250, 244, 0.42)';
      drawPoly(c2d, [wpt(y0, z1), wpt(y0 + 1.3, z1), wpt(y0 + 0.45, z0), wpt(y0, z0)]);
      c2d.fill();
      drawPoly(c2d, [wpt(y1, z1), wpt(y1 - 1.3, z1), wpt(y1 - 0.45, z0), wpt(y1, z0)]);
      c2d.fill();

      c2d.restore();

      // 立体原木窗台板（真实对应 room_windowsill: gx=0..1, gy=4..11, z=1.24）
      var sill = getModel().getAllSurfaces(state).find(function (surface) { return surface.uid === 'room_windowsill'; });
      var sZ = sill.z;
      var sThick = 0.12;
      var sx0 = sill.x;
      var sx1 = sill.x + sill.w;
      var sy0 = sill.y;
      var sy1 = sill.y + sill.d;

      var st0 = isoToScreen(sx0, sy0, sZ, cam);
      var st1 = isoToScreen(sx1, sy0, sZ, cam);
      var st2 = isoToScreen(sx1, sy1, sZ, cam);
      var st3 = isoToScreen(sx0, sy1, sZ, cam);
      var sb1 = isoToScreen(sx1, sy0, sZ - sThick, cam);
      var sb2 = isoToScreen(sx1, sy1, sZ - sThick, cam);
      var sb3 = isoToScreen(sx0, sy1, sZ - sThick, cam);

      // 窗台下方淡淡投影
      drawPoly(c2d, [
        isoToScreen(0, sy0, sZ - sThick, cam),
        isoToScreen(0, sy1, sZ - sThick, cam),
        isoToScreen(0, sy1, sZ - sThick - 0.25, cam),
        isoToScreen(0, sy0, sZ - sThick - 0.25, cam)
      ]);
      c2d.fillStyle = 'rgba(85, 62, 42, 0.10)';
      c2d.fill();

      drawPoly(c2d, [st3, st2, sb2, sb3]);
      c2d.fillStyle = '#C99F76';
      c2d.fill();

      drawPoly(c2d, [st1, st2, sb2, sb1]);
      c2d.fillStyle = '#D7AE84';
      c2d.fill();

      drawPoly(c2d, [st0, st1, st2, st3]);
      c2d.fillStyle = '#E8C49E';
      c2d.fill();
      c2d.strokeStyle = '#C59A70';
      c2d.lineWidth = Math.max(0.8, 1 * cam.zoom);
      c2d.stroke();
    }

    // 照片和便签沿同一套墙面坐标绘制。
    function transformWall(c2d, item, cam, frameW, frameH) {
      var isRight = (item.rot % 2) === 1;
      var model = getModel();
      var dims = model.getEffectiveDims(item);

      var pTL, pTR, pBL;
      if (!isRight) {
        // 左后墙 (gx=0, gy 从 y+d 到 y)
        pTL = isoToScreen(0.05, item.y + dims.d, item.z + dims.h, cam);
        pTR = isoToScreen(0.05, item.y, item.z + dims.h, cam);
        pBL = isoToScreen(0.05, item.y + dims.d, item.z, cam);
      } else {
        // 右后墙 (gy=0, gx 从 x 到 x+w)
        pTL = isoToScreen(item.x, 0.05, item.z + dims.h, cam);
        pTR = isoToScreen(item.x + dims.w, 0.05, item.z + dims.h, cam);
        pBL = isoToScreen(item.x, 0.05, item.z, cam);
      }

      c2d.transform(
        (pTR.x - pTL.x) / frameW,
        (pTR.y - pTL.y) / frameW,
        (pBL.x - pTL.x) / frameH,
        (pBL.y - pTL.y) / frameH,
        pTL.x,
        pTL.y
      );
    }

    // 墙面相册透视绘制（用仿射矩阵精确贴合左后墙或右后墙平面）
    function drawWallPhotoItem(c2d, item, state, cam) {
      var dataUrl = state.customPhotos && state.customPhotos[item.photoId];
      if (!dataUrl) return;
      var img = ensurePhotoImage(item.photoId, dataUrl);
      var frameW = 100;
      var frameH = 114;
      c2d.save();
      transformWall(c2d, item, cam, frameW, frameH);
      // 拍立得阴影 & 外框
      c2d.fillStyle = 'rgba(70, 50, 35, 0.18)';
      c2d.fillRect(4, 5, frameW, frameH);
      c2d.fillStyle = '#FFFBF4';
      c2d.fillRect(0, 0, frameW, frameH);
      c2d.strokeStyle = '#DFD1BE';
      c2d.lineWidth = 2;
      c2d.strokeRect(0, 0, frameW, frameH);

      if (img && img.complete && img.naturalWidth > 0) {
        c2d.drawImage(img, 9, 9, frameW - 18, frameW - 18);
      } else {
        c2d.fillStyle = '#EFE3D2';
        c2d.fillRect(9, 9, frameW - 18, frameW - 18);
      }
      // 顶部一小条和纸胶带
      c2d.fillStyle = 'rgba(232, 169, 152, 0.82)';
      c2d.fillRect(frameW * 0.34, -5, frameW * 0.32, 11);
      c2d.restore();
    }

    // Kahn 拓扑排序（确保三维包围盒在 2:1 等距视角下 0 穿模）
    function topoSortItems(items) {
      var model = getModel();
      var n = items.length;
      if (n <= 1) return items.slice();

      var boxes = [];
      for (var i = 0; i < n; i += 1) {
        var it = items[i];
        var d = model.getEffectiveDims(it);
        boxes.push({
          item: it,
          x0: it.x,
          x1: it.x + d.w,
          y0: it.y,
          y1: it.y + d.d,
          z0: it.z,
          z1: it.z + d.h
        });
      }

      var adj = [];
      var indeg = [];
      for (var k = 0; k < n; k += 1) {
        adj.push([]);
        indeg.push(0);
      }

      for (var a = 0; a < n; a += 1) {
        for (var b = 0; b < n; b += 1) {
          if (a === b) continue;
          var A = boxes[a];
          var B = boxes[b];

          var xyOverlap = A.x0 < B.x1 - 0.01 && A.x1 > B.x0 + 0.01 &&
                          A.y0 < B.y1 - 0.01 && A.y1 > B.y0 + 0.01;
          if (xyOverlap) {
            if (A.z1 <= B.z0 + 0.08) {
              adj[a].push(b);
              indeg[b] += 1;
            }
            continue;
          }

          // A 在 X 或 Y 方向完全位于 B 的后方，则 A 必须先于 B 绘制
          var aBehindX = A.x1 <= B.x0 + 0.01;
          var aBehindY = A.y1 <= B.y0 + 0.01;
          var bBehindX = B.x1 <= A.x0 + 0.01;
          var bBehindY = B.y1 <= A.y0 + 0.01;
          if ((aBehindX || aBehindY) && !(bBehindX || bBehindY)) {
            adj[a].push(b);
            indeg[b] += 1;
          }
        }
      }

      var queue = [];
      for (var q = 0; q < n; q += 1) {
        if (indeg[q] === 0) queue.push(q);
      }

      var sorted = [];
      var visited = {};
      while (queue.length > 0) {
        queue.sort(function (ia, ib) {
          var ba = boxes[ia];
          var bb = boxes[ib];
          if (Math.abs(ba.z0 - bb.z0) > 0.05) return ba.z0 - bb.z0;
          return (ba.x0 + ba.y0) - (bb.x0 + bb.y0);
        });
        var cur = queue.shift();
        visited[cur] = true;
        sorted.push(boxes[cur].item);
        for (var e = 0; e < adj[cur].length; e += 1) {
          var nxt = adj[cur][e];
          indeg[nxt] -= 1;
          if (indeg[nxt] === 0) queue.push(nxt);
        }
      }

      if (sorted.length < n) {
        var rest = [];
        for (var u = 0; u < n; u += 1) {
          if (!visited[u]) rest.push(boxes[u].item);
        }
        rest.sort(function (ia, ib) {
          return (ia.x + ia.y + ia.z) - (ib.x + ib.y + ib.z);
        });
        sorted = sorted.concat(rest);
      }

      return sorted;
    }

    function drawContactShadow(c2d, x, y, w, d, z, cam, isFloating) {
      var cx = x + w * 0.5 + 0.14;
      var cy = y + d * 0.5 + 0.14;
      var center = isoToScreen(cx, cy, z, cam);
      var rx = (w + d) * 18 * cam.zoom * 0.48 * (isFloating ? 0.82 : 1.0);
      var ry = rx * 0.52;

      c2d.save();
      c2d.translate(center.x, center.y - 1.5 * cam.zoom);
      var grad = c2d.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
      grad.addColorStop(0, isFloating ? 'rgba(72, 50, 32, 0.20)' : 'rgba(72, 50, 32, 0.27)');
      grad.addColorStop(0.65, isFloating ? 'rgba(72, 50, 32, 0.09)' : 'rgba(72, 50, 32, 0.12)');
      grad.addColorStop(1, 'rgba(72, 50, 32, 0)');
      c2d.scale(1, ry / Math.max(1, rx));
      c2d.beginPath();
      c2d.arc(0, 0, rx, 0, Math.PI * 2);
      c2d.fillStyle = grad;
      c2d.fill();
      c2d.restore();
    }

    function computeBounceScale(uid) {
      var b = bounceMap[uid];
      if (!b) return { sx: 1, sy: 1, lift: 0 };
      var t = (performance.now() - b.start) / b.duration;
      if (t >= 1) {
        delete bounceMap[uid];
        return { sx: 1, sy: 1, lift: 0 };
      }
      var wave = Math.sin(t * Math.PI * 2.2) * Math.exp(-t * 4.2);
      return {
        sx: 1 + wave * 0.11,
        sy: 1 - wave * 0.11,
        lift: Math.max(0, Math.sin(t * Math.PI) * 5 * (1 - t))
      };
    }

    function drawItemSprite(c2d, item, state, cam, options) {
      var model = getModel();
      var cat = getCat();
      var meta = model.getItemMeta(item.catalogId);
      if (!meta) return;

      if (item.catalogId === 'custom_photo') {
        drawWallPhotoItem(c2d, item, state, cam);
        return;
      }

      var openBox = item.catalogId === 'cardboard_box' && item.opened === true;
      var img = openBox && sprites.cardboard_box_open ? sprites.cardboard_box_open : sprites[item.catalogId];
      if (!img) return;

      var opts = options || {};
      var dims = model.getEffectiveDims(item);
      var w = dims.w;
      var d = dims.d;
      var z = item.z;

      // 接触底影（地毯与墙饰不画地面投影）
      if (meta.layer !== 'rug' && meta.layer !== 'wall') {
        drawContactShadow(c2d, item.x, item.y, w, d, z, cam, opts.floating);
      }

      var pLeft = isoToScreen(item.x, item.y + d, z, cam);
      var pRight = isoToScreen(item.x + w, item.y, z, cam);
      var pFront = isoToScreen(item.x + w, item.y + d, z, cam);

      var footprintW = Math.abs(pRight.x - pLeft.x);
      var scaleMul = meta.scale || 1.0;
      var drawW = footprintW * scaleMul;
      var drawH = drawW * (img.height / Math.max(1, img.width));
      var centerX = (pLeft.x + pRight.x) * 0.5;
      var bottomY = pFront.y + (meta.yBias || 0) * cam.zoom;

      var bounce = opts.floating ? { sx: 1, sy: 1, lift: 0 } : computeBounceScale(item.uid);
      var extraLift = (opts.liftPx || 0) + bounce.lift * cam.zoom;
      var landing = !opts.hideBadge && fallingBoxes[item.uid];
      if (landing) {
        var fall = (performance.now() - landing) / 280;
        if (fall >= 1) delete fallingBoxes[item.uid];
        else extraLift += 1.2 * cat.UNIT_Z * cam.zoom * (1 - fall * fall);
      }

      // 小橘猫轻微呼吸起伏
      var catBreathX = 1;
      var catBreathY = 1;
      if (item.catalogId === 'orange_cat') {
        var breath = Math.sin(elapsed * 2.1) * 0.022;
        catBreathX = 1 - breath * 0.6;
        catBreathY = 1 + breath;
      }

      c2d.save();
      c2d.translate(centerX, bottomY - extraLift);
      c2d.scale((item.rot % 2 === 1 ? -1 : 1) * bounce.sx * catBreathX, bounce.sy * catBreathY * (opts.fold || 1));
      if (opts.alpha !== undefined) {
        c2d.globalAlpha = opts.alpha;
      }

      // 选中描边高亮光晕
      if (opts.selected) {
        c2d.shadowColor = 'rgba(255, 232, 168, 0.95)';
        c2d.shadowBlur = 14 * cam.zoom;
      }

      // 开过的箱子保留敞开的箱口，里面还有物品时用跳动的金光提示可以继续取出。
      if (openBox && item.boxItems && item.boxItems.length) {
        var shine = c2d.createRadialGradient(0, -drawH, 0, 0, -drawH, drawW * 0.54);
        shine.addColorStop(0, 'rgba(255,225,139,' + (0.66 + Math.sin(elapsed * 4) * 0.13) + ')');
        shine.addColorStop(1, 'rgba(255,221,135,0)');
        c2d.fillStyle = shine;
        c2d.fillRect(-drawW * 0.56, -drawH - drawW * 0.55, drawW * 1.12, drawW * 1.1);
      }
      c2d.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
      if (openBox && item.boxItems && item.boxItems.length) {
        for (var spark = 0; spark < 5; spark += 1) {
          var phase = (elapsed * 0.7 + spark / 5) % 1;
          var radius = drawW * (0.014 + Math.sin(phase * Math.PI) * 0.014);
          var sparkleX = (spark - 2) * drawW * 0.13 + Math.sin(elapsed * 2 + spark) * drawW * 0.06;
          var sparkleY = -drawH - phase * drawW * 0.36;
          c2d.fillStyle = 'rgba(255,236,171,' + Math.sin(phase * Math.PI) + ')';
          drawPoly(c2d, [[sparkleX - radius, sparkleY], [sparkleX, sparkleY - radius * 1.7],
            [sparkleX + radius, sparkleY], [sparkleX, sparkleY + radius * 1.7]]);
          c2d.fill();
        }
      }
      c2d.restore();
      if (item.catalogId === 'cork_board' && state.notes) {
        var colors = { cream: '#f7e3be', peach: '#efb8a6', sage: '#d0d7ac', yellow: '#f5db87' };
        var notes = state.notes.filter(function (note) { return note.room === state.activeRoom; }).slice(-3);
        c2d.save();
        transformWall(c2d, item, cam, 100, 100);
        notes.forEach(function (note, index) {
          var x = 16 + index * 23;
          var y = 28 + index % 2 * 12;
          c2d.fillStyle = colors[note.color];
          c2d.fillRect(x, y, 21, 25);
          c2d.fillStyle = '#775642';
          c2d.fillRect(x + 9, y - 1, 2, 2);
          c2d.font = '4px sans-serif';
          var text = Array.from(note.text).slice(0, 20);
          for (var row = 0; row < 4; row += 1) c2d.fillText(text.slice(row * 5, row * 5 + 5).join(''), x + 1, y + 7 + row * 4, 19);
        });
        c2d.restore();
      }

      // 搬家快递箱顶部的剩余件数小徽章
      if (item.catalogId === 'cardboard_box' && Array.isArray(item.boxItems) && item.boxItems.length > 0 && !opts.hideBadge) {
        var boxInfo = cat.BOX_THEMES[item.boxTheme] || {};
        var badgePos = isoToScreen(item.x + w * 0.5, item.y + d * 0.5, z + dims.h + 0.04, cam);
        var pulse = Math.sin(elapsed * 3.0 + item.x) * 2.0 * cam.zoom;
        var bx = badgePos.x;
        var by = badgePos.y - 2 * cam.zoom + pulse;

        c2d.save();
        c2d.font = '600 ' + Math.round(10.5 * cam.zoom) + 'px "PingFang SC", sans-serif';
        var label = (boxInfo.title || '快递箱') + ' · ' + item.boxItems.length;
        var tw = c2d.measureText(label).width + 14 * cam.zoom;
        var th = 20 * cam.zoom;
        roundRectPath(c2d, bx - tw * 0.5, by - th * 0.5, tw, th, th * 0.5);
        c2d.fillStyle = 'rgba(255, 250, 243, 0.94)';
        c2d.fill();
        c2d.strokeStyle = 'rgba(196, 152, 114, 0.65)';
        c2d.lineWidth = Math.max(1, 1.1 * cam.zoom);
        c2d.stroke();
        c2d.fillStyle = '#5F4936';
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        c2d.fillText(label, bx, by + 0.5);
        c2d.restore();
      }
    }

    function roundRectPath(c2d, x, y, w, h, r) {
      var rr = Math.min(r, w * 0.5, h * 0.5);
      c2d.beginPath();
      c2d.moveTo(x + rr, y);
      c2d.lineTo(x + w - rr, y);
      c2d.quadraticCurveTo(x + w, y, x + w, y + rr);
      c2d.lineTo(x + w, y + h - rr);
      c2d.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      c2d.lineTo(x + rr, y + h);
      c2d.quadraticCurveTo(x, y + h, x, y + h - rr);
      c2d.lineTo(x, y + rr);
      c2d.quadraticCurveTo(x, y, x + rr, y);
      c2d.closePath();
    }

    function drawPlacementFootprint(c2d, preview, cam) {
      if (!preview) return;
      var model = getModel();
      var dims = model.getEffectiveDims(preview.catalogId, preview.rot);
      var x = preview.x;
      var y = preview.y;
      var z = preview.z;

      var pts;
      if (preview.supportUid === 'wall_left' || preview.supportUid === 'wall_right') {
        var wallX = preview.rot ? dims.w : 0;
        var wallY = preview.rot ? 0 : dims.d;
        pts = [
          isoToScreen(x, y, z, cam),
          isoToScreen(x + wallX, y + wallY, z, cam),
          isoToScreen(x + wallX, y + wallY, z + dims.h, cam),
          isoToScreen(x, y, z + dims.h, cam)
        ];
      } else {
        pts = [
          isoToScreen(x, y, z, cam),
          isoToScreen(x + dims.w, y, z, cam),
          isoToScreen(x + dims.w, y + dims.d, z, cam),
          isoToScreen(x, y + dims.d, z, cam)
        ];
      }
      drawPoly(c2d, pts);
      c2d.fillStyle = preview.ok ? 'rgba(130, 198, 152, 0.36)' : 'rgba(232, 116, 108, 0.38)';
      c2d.fill();
      c2d.strokeStyle = preview.ok ? '#55A872' : '#D9534F';
      c2d.lineWidth = Math.max(1.5, 2 * cam.zoom);
      c2d.stroke();
    }

    function drawAtmosphereAndLights(c2d, state, cam, cssW, cssH) {
      var cat = getCat();
      var mood = state.mood || 'afternoon';
      var G = cat.GRID_MAX;

      // 午后 / 黄昏：斜射进屋的窗口光柱与金色微尘
      if (mood === 'afternoon' || mood === 'sunset') {
        var winTL = isoToScreen(0, 4.3, 3.2, cam);
        var winBL = isoToScreen(0, 10.6, 1.25, cam);
        var beamR = isoToScreen(11.5, 13.5, 0, cam);
        var beamT = isoToScreen(9.5, 6.2, 0, cam);

        c2d.save();
        var beamGrad = c2d.createLinearGradient(winTL.x, winTL.y, beamR.x, beamR.y);
        if (mood === 'sunset') {
          beamGrad.addColorStop(0, 'rgba(255, 192, 128, 0.28)');
          beamGrad.addColorStop(1, 'rgba(255, 178, 120, 0)');
        } else {
          beamGrad.addColorStop(0, 'rgba(255, 246, 214, 0.25)');
          beamGrad.addColorStop(1, 'rgba(255, 244, 210, 0)');
        }
        drawPoly(c2d, [winTL, beamT, beamR, winBL]);
        c2d.fillStyle = beamGrad;
        c2d.fill();

        // 漂浮金色微尘
        for (var i = 0; i < dustMotes.length; i += 1) {
          var dm = dustMotes[i];
          var u = (dm.x + elapsed * dm.speed) % 1;
          var v = dm.y + Math.sin(elapsed * 1.1 + dm.phase) * 0.04;
          var gx = 1.2 + u * 8.2;
          var gy = 4.6 + v * 6.8;
          var gz = 2.5 - u * 2.1;
          var dp = isoToScreen(gx, gy, Math.max(0.15, gz), cam);
          c2d.beginPath();
          c2d.arc(dp.x, dp.y, dm.r * cam.zoom, 0, Math.PI * 2);
          c2d.fillStyle = mood === 'sunset' ? 'rgba(255, 224, 170, 0.55)' : 'rgba(255, 250, 225, 0.55)';
          c2d.fill();
        }
        c2d.restore();
      }

      // 雨夜 / 深夜：柔和室内暗调 + 真实局部暖灯光晕
      if (mood === 'rain' || mood === 'night') {
        c2d.save();
        var roomPoly = [
          isoToScreen(0, 0, cat.WALL_HEIGHT, cam),
          isoToScreen(G, 0, cat.WALL_HEIGHT, cam),
          isoToScreen(G, 0, 0, cam),
          isoToScreen(G, G, 0, cam),
          isoToScreen(0, G, 0, cam),
          isoToScreen(0, G, cat.WALL_HEIGHT, cam)
        ];
        drawPoly(c2d, roomPoly);
        c2d.fillStyle = mood === 'rain' ? 'rgba(20, 26, 48, 0.34)' : 'rgba(16, 20, 40, 0.42)';
        c2d.fill();
        c2d.restore();
      }

      // 点亮的台灯 / 小熊灯 / 蜡烛：柔和外溢暖光（避免过曝洗白精灵本身细节）
      var model = getModel();
      for (var j = 0; j < state.items.length; j += 1) {
        var it = state.items[j];
        var meta = model.getItemMeta(it.catalogId);
        if (!meta || !meta.light || !it.lit) continue;
        var dims = model.getEffectiveDims(it);
        var centerP = isoToScreen(it.x + dims.w * 0.5, it.y + dims.d * 0.5, it.z + dims.h * 0.55, cam);
        var rad = meta.light.radius * cam.zoom * ((mood === 'rain' || mood === 'night') ? 1.35 : 0.85);

        c2d.save();
        c2d.globalCompositeOperation = 'screen';
        var lg = c2d.createRadialGradient(centerP.x, centerP.y, rad * 0.08, centerP.x, centerP.y, rad);
        lg.addColorStop(0, (mood === 'rain' || mood === 'night') ? 'rgba(255, 214, 140, 0.36)' : 'rgba(255, 224, 165, 0.22)');
        lg.addColorStop(0.45, (mood === 'rain' || mood === 'night') ? 'rgba(255, 176, 98, 0.24)' : 'rgba(255, 186, 112, 0.12)');
        lg.addColorStop(1, 'rgba(255, 180, 100, 0)');
        c2d.fillStyle = lg;
        c2d.beginPath();
        c2d.arc(centerP.x, centerP.y, rad, 0, Math.PI * 2);
        c2d.fill();
        c2d.restore();
      }

      // 轻微热气（抹茶拿铁 & 茶壶）与持续音符（播放中的黑胶）
      if (Math.random() < 0.045) {
        for (var m = 0; m < state.items.length; m += 1) {
          var sItem = state.items[m];
          if (sItem.catalogId === 'matcha_latte' || sItem.catalogId === 'ceramic_teapot') {
            particles.push({
              type: 'steam',
              gx: sItem.x + 0.5,
              gy: sItem.y + 0.5,
              gz: sItem.z + 0.52,
              vx: 0,
              vy: 0,
              vz: 0.35,
              life: 0,
              maxLife: 1.8
            });
          } else if (sItem.catalogId === 'vinyl_player' && sItem.playing) {
            particles.push({
              type: 'note',
              gx: sItem.x + 1.0,
              gy: sItem.y + 1.0,
              gz: sItem.z + 0.65,
              vx: (Math.random() - 0.5) * 0.25,
              vy: (Math.random() - 0.5) * 0.25,
              vz: 0.48,
              life: 0,
              maxLife: 1.7
            });
          }
        }
      }
    }

    function updateAndDrawParticles(c2d, dt, cam) {
      var alive = [];
      for (var i = 0; i < particles.length; i += 1) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        p.gx += p.vx * dt;
        p.gy += p.vy * dt;
        p.gz += p.vz * dt;
        if (p.type === 'confetti') {
          p.vz -= 2.2 * dt;
        }
        alive.push(p);

        var alpha = 1 - (p.life / p.maxLife);
        var sp = isoToScreen(p.gx, p.gy, p.gz, cam);
        c2d.save();
        c2d.globalAlpha = Math.max(0, Math.min(1, alpha));
        if (p.type === 'heart') {
          c2d.font = Math.round(14 * cam.zoom) + 'px sans-serif';
          c2d.fillStyle = '#EE7D95';
          c2d.fillText('♥', sp.x, sp.y);
        } else if (p.type === 'note') {
          c2d.font = Math.round(14 * cam.zoom) + 'px sans-serif';
          c2d.fillStyle = '#D9935B';
          c2d.fillText('♪', sp.x, sp.y);
        } else if (p.type === 'steam') {
          c2d.beginPath();
          c2d.arc(sp.x + Math.sin(p.life * 4) * 3, sp.y, (3 + p.life * 2.5) * cam.zoom, 0, Math.PI * 2);
          c2d.fillStyle = 'rgba(255, 255, 255, 0.35)';
          c2d.fill();
        } else {
          c2d.beginPath();
          c2d.arc(sp.x, sp.y, 3.2 * cam.zoom, 0, Math.PI * 2);
          c2d.fillStyle = p.color || '#F6CF7D';
          c2d.fill();
        }
        c2d.restore();
      }
      particles = alive;
    }

    function renderSceneToContext(c2d, cssW, cssH, state, overrideCam, hideGuides) {
      if (!state) return;
      var cam = overrideCam || computeCameraTransform(cssW, cssH);
      drawBackdrop(c2d, cssW, cssH, state.mood);
      drawRoomShell(c2d, state, cam);

      // 分类图层：地毯 -> 墙饰 -> 其余立体物品（Kahn 拓扑序）
      var rugs = [];
      var walls = [];
      var solids = [];
      var model = getModel();
      var drag = hideGuides ? null : viewState.dragPreview;
      var moving = [];

      for (var i = 0; i < state.items.length; i += 1) {
        var it = state.items[i];
        if (drag && drag.movingUids && drag.movingUids[it.uid]) {
          moving.push(it);
          continue;
        }
        var meta = model.getItemMeta(it.catalogId);
        if (!meta) continue;
        if (meta.layer === 'rug') rugs.push(it);
        else if (meta.layer === 'wall') walls.push(it);
        else solids.push(it);
      }

      for (var r = 0; r < rugs.length; r += 1) {
        drawItemSprite(c2d, rugs[r], state, cam, {
          selected: !hideGuides && viewState.selectedUid === rugs[r].uid,
          hideBadge: hideGuides
        });
      }

      for (var w = 0; w < walls.length; w += 1) {
        drawItemSprite(c2d, walls[w], state, cam, {
          selected: !hideGuides && viewState.selectedUid === walls[w].uid,
          hideBadge: hideGuides
        });
      }

      var sortedSolids = topoSortItems(solids);
      for (var s = 0; s < sortedSolids.length; s += 1) {
        drawItemSprite(c2d, sortedSolids[s], state, cam, {
          selected: !hideGuides && viewState.selectedUid === sortedSolids[s].uid,
          hideBadge: hideGuides
        });
      }

      if (drag && drag.movingUids) {
        // 底框显示松手后的格子，家具和上面的摆件则始终跟着手指移动。
        drawPlacementFootprint(c2d, drag.placement, cam);
        c2d.save();
        c2d.translate(drag.offsetX, drag.offsetY);
        var movingSorted = topoSortItems(moving);
        for (var m = 0; m < movingSorted.length; m += 1) {
          drawItemSprite(c2d, movingSorted[m], state, cam, {
            floating: true,
            alpha: drag.placement && drag.placement.ok ? 0.94 : 0.72
          });
        }
        c2d.restore();
      } else if (drag) {
        var dp = drag;
        drawPlacementFootprint(c2d, dp, cam);
        var ghostItem = {
          uid: dp.uid || 'ghost',
          catalogId: dp.catalogId,
          x: dp.x,
          y: dp.y,
          z: dp.z,
          rot: dp.rot,
          photoId: dp.photoId,
          boxItems: dp.boxItems,
          boxTheme: dp.boxTheme
        };
        drawItemSprite(c2d, ghostItem, state, cam, {
          floating: true,
          liftPx: dp.liftPx || 16,
          alpha: dp.ok ? 0.94 : 0.72,
          selected: true,
          hideBadge: true
        });
      }

      drawAtmosphereAndLights(c2d, state, cam, cssW, cssH);
      if (!hideGuides) {
        foldingBoxes = foldingBoxes.filter(function (entry) {
          var progress = (performance.now() - entry.start) / 240;
          if (progress >= 1) return false;
          if (entry.room === state.activeRoom) drawItemSprite(c2d, entry.box, state, cam, { fold: 1 - progress, alpha: 1 - progress, hideBadge: true });
          return true;
        });
        if (catBubble) {
          var catItem = getModel().findItemByUid(state, catBubble.uid);
          var life = (catBubble.until - performance.now()) / 1000;
          if (!catItem || life <= 0) catBubble = null;
          else {
            var anchor = isoToScreen(catItem.x + 1, catItem.y + 1, catItem.z + 1.1, cam);
            c2d.save();
            c2d.globalAlpha = Math.min(life * 2, 1);
            c2d.font = '12px sans-serif';
            var width = c2d.measureText(catBubble.line).width + 20;
            var left = Math.max(7, Math.min(cssW - width - 7, anchor.x - width / 2));
            var top = anchor.y - 27;
            roundRectPath(c2d, left, top, width, 24, 10);
            c2d.fillStyle = 'rgba(255,250,243,0.94)';
            c2d.fill();
            c2d.strokeStyle = '#dfcbb2';
            c2d.lineWidth = 1;
            c2d.stroke();
            drawPoly(c2d, [[anchor.x - 4, top + 23], [anchor.x + 4, top + 23], [anchor.x, top + 29]]);
            c2d.fill();
            c2d.fillStyle = '#4f3d2e';
            c2d.fillText(catBubble.line, left + 10, top + 16);
            c2d.restore();
          }
        }
        updateAndDrawParticles(c2d, 0.016, cam);
      }
    }

    function renderFrame(now) {
      if (document.hidden) {
        rafId = null;
        return;
      }
      var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
      lastTime = now;
      elapsed += dt;

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var cssW = canvas.clientWidth || 390;
      var cssH = canvas.clientHeight || 640;
      var targetW = Math.round(cssW * dpr);
      var targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderSceneToContext(ctx, cssW, cssH, viewState.appState, null, false);
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    }

    function start() {
      if (rafId) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(renderFrame);
    }

    function stop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stop();
      } else {
        lastTime = 0;
        start();
      }
    });

    // 命中测试：从后往前（与绘制完全相反）检测点击的家具/小物/纸箱
    function hitTest(sx, sy) {
      if (!viewState.appState) return null;
      var cssW = canvas.clientWidth || 390;
      var cssH = canvas.clientHeight || 640;
      var cam = computeCameraTransform(cssW, cssH);
      var model = getModel();

      var solids = [];
      var walls = [];
      var rugs = [];
      for (var i = 0; i < viewState.appState.items.length; i += 1) {
        var it = viewState.appState.items[i];
        var meta = model.getItemMeta(it.catalogId);
        if (!meta) continue;
        if (meta.layer === 'rug') rugs.push(it);
        else if (meta.layer === 'wall') walls.push(it);
        else solids.push(it);
      }

      var ordered = rugs.concat(walls).concat(topoSortItems(solids));
      for (var j = ordered.length - 1; j >= 0; j -= 1) {
        var item = ordered[j];
        var m = model.getItemMeta(item.catalogId);
        var dims = model.getEffectiveDims(item);

        if (item.catalogId === 'custom_photo') {
          var pMid = isoToScreen(item.x + dims.w * 0.5, item.y + dims.d * 0.5, item.z + dims.h * 0.5, cam);
          if (Math.abs(sx - pMid.x) <= 28 * cam.zoom && Math.abs(sy - pMid.y) <= 32 * cam.zoom) {
            return item;
          }
          continue;
        }

        var img = item.catalogId === 'cardboard_box' && item.opened && sprites.cardboard_box_open ? sprites.cardboard_box_open : sprites[item.catalogId];
        if (!img) continue;
        var pLeft = isoToScreen(item.x, item.y + dims.d, item.z, cam);
        var pRight = isoToScreen(item.x + dims.w, item.y, item.z, cam);
        var pFront = isoToScreen(item.x + dims.w, item.y + dims.d, item.z, cam);
        var drawW = Math.abs(pRight.x - pLeft.x) * (m.scale || 1);
        var drawH = drawW * (img.height / Math.max(1, img.width));
        var centerX = (pLeft.x + pRight.x) * 0.5;
        var bottomY = pFront.y + (m.yBias || 0) * cam.zoom;

        // 稍微放宽小件触摸热区，方便拇指点中
        var pad = m.layer === 'small' ? 10 : 4;
        if (sx >= centerX - drawW * 0.48 - pad &&
            sx <= centerX + drawW * 0.48 + pad &&
            sy >= bottomY - drawH - pad &&
            sy <= bottomY + pad) {
          return item;
        }
      }
      return null;
    }

    function renderPostcard(state) {
      var W = 720;
      var H = 960;
      var off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      var oc = off.getContext('2d');

      // 奶油拍立得外框
      oc.fillStyle = '#F7F1E8';
      oc.fillRect(0, 0, W, H);

      var pad = 42;
      var photoW = W - pad * 2;
      var photoH = 710;

      oc.save();
      roundRectPath(oc, pad, pad, photoW, photoH, 22);
      oc.clip();

      var cat = getCat();
      var worldW = cat.GRID_MAX * cat.SUB_HALF_W * 2;
      var pZoom = Math.min((photoW * 0.92) / worldW, (photoH * 0.65) / 420);
      var pCam = {
        zoom: pZoom,
        originX: pad + photoW * 0.5,
        originY: pad + photoH * 0.48
      };
      renderSceneToContext(oc, W, H, state, pCam, true);
      oc.restore();

      // 相片边框描边
      oc.strokeStyle = 'rgba(186, 165, 140, 0.45)';
      oc.lineWidth = 2;
      roundRectPath(oc, pad, pad, photoW, photoH, 22);
      oc.stroke();

      // 底部手账风文案
      var moodInfo = cat.WEATHER_MOODS[state.mood] || cat.WEATHER_MOODS.afternoon;
      oc.fillStyle = '#4B3A2C';
      oc.font = '600 34px "PingFang SC", "Microsoft YaHei", sans-serif';
      oc.fillText(state.roomName || '奶油微缩家', pad + 6, pad + photoH + 68);

      oc.fillStyle = '#8C745D';
      oc.font = '400 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      oc.fillText(moodInfo.label + ' · ' + moodInfo.subtitle, pad + 6, pad + photoH + 112);

      var momentCount = (state.unlockedMoments || []).length;
      oc.fillStyle = '#B89B7D';
      oc.font = '500 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      oc.fillText('PALM DIORAMA · 生活瞬间 ' + momentCount + ' / ' + cat.MOMENTS.length, pad + 6, H - 36);

      return off.toDataURL('image/jpeg', 0.9);
    }

    preloadSprites();

    return {
      isReady: function () { return ready; },
      setState: function (st) { viewState.appState = st; },
      setSelectedUid: function (uid) { viewState.selectedUid = uid; },
      setDragPreview: function (preview) { viewState.dragPreview = preview; },
      setCatBubble: function (line, uid) { catBubble = line ? { line: Array.from(line).slice(0, 18).join(''), uid: uid, until: performance.now() + 4500 } : null; },
      dropBox: function (uid) { fallingBoxes[uid] = performance.now(); setTimeout(function () { triggerBounce(uid); }, 275); },
      foldBox: function (box, room) {
        foldingBoxes.push({ box: box, room: room, start: performance.now() });
        if (room !== viewState.appState.activeRoom) return;
        spawnParticles('confetti', box.x + 1, box.y + 1, 1);
      },
      renderMoment: function (state) {
        var off = document.createElement('canvas');
        off.width = off.height = 180;
        var ctx = off.getContext('2d');
        ctx.fillStyle = '#fffaed';
        ctx.fillRect(0, 0, 180, 180);
        ctx.save();
        ctx.beginPath();
        ctx.rect(7, 7, 166, 148);
        ctx.clip();
        renderSceneToContext(ctx, 180, 155, state, { zoom: 0.278, originX: 90, originY: 64 }, true);
        ctx.restore();
        ctx.fillStyle = '#594431';
        ctx.font = '10px sans-serif';
        ctx.fillText(state.roomName, 8, 169, 165);
        for (var quality = 0.72; quality >= 0.27; quality -= 0.09) {
          var image = off.toDataURL('image/jpeg', quality);
          if (image.length <= 10940) return image;
        }
        return '';
      },
      renderTour: function (state) {
        var ids = Object.keys(state.rooms).filter(function (id) { return state.rooms[id].unlocked; });
        var off = document.createElement('canvas');
        off.width = 480;
        off.height = 110 + 365 * ids.length;
        var ctx = off.getContext('2d');
        ctx.fillStyle = '#f7eddc';
        ctx.fillRect(0, 0, off.width, off.height);
        ctx.fillStyle = '#594431';
        ctx.font = '26px sans-serif';
        ctx.fillText('掌心微缩家 · 房间巡游', 24, 57);
        ids.forEach(function (id, index) {
          var room = Object.assign({}, state, state.rooms[id], { activeRoom: id });
          ctx.save();
          ctx.translate(0, 82 + index * 365);
          ctx.beginPath();
          ctx.rect(19, 0, 442, 309);
          ctx.clip();
          renderSceneToContext(ctx, 480, 309, room, { zoom: 0.73, originX: 240, originY: 102 }, true);
          ctx.restore();
          ctx.fillStyle = '#594431';
          ctx.font = '18px sans-serif';
          ctx.fillText(room.roomName, 24, 420 + index * 365);
        });
        return off.toDataURL('image/jpeg', 0.82);
      },
      getCamera: function () { return camera; },
      setCamera: function (next) {
        if (typeof next.zoom === 'number') camera.zoom = Math.max(0.75, Math.min(2.2, next.zoom));
        if (typeof next.panX === 'number') camera.panX = Math.max(-220, Math.min(220, next.panX));
        if (typeof next.panY === 'number') camera.panY = Math.max(-220, Math.min(220, next.panY));
      },
      resetCamera: function () {
        camera.zoom = 1;
        camera.panX = 0;
        camera.panY = 0;
      },
      isoToScreen: function (gx, gy, gz) {
        return isoToScreen(gx, gy, gz, null);
      },
      screenToIsoAtZ: function (sx, sy, gz) {
        return screenToIsoAtZ(sx, sy, gz, null);
      },
      hitTest: hitTest,
      triggerBounce: triggerBounce,
      spawnParticles: spawnParticles,
      renderPostcard: renderPostcard,
      start: start,
      stop: stop
    };
  }

  window.IsoHome.createRenderer = createRenderer;
}());
