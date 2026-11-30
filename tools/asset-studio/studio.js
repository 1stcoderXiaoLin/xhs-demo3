(function () {
  'use strict';

  var registry = null;
  var summary = null;
  var rawFiles = [];
  var selectedId = null;
  var selectedBatch = {};
  var cacheBust = Date.now();
  var previewImgCache = {};
  var testCupImg = null;

  var filters = {
    category: 'all',
    status: 'all',
    stylePack: 'all',
    roomTag: 'all',
    onlyWarnings: false,
    search: '',
    bgMode: 'checker',
    viewMode: 'grid'
  };

  var inspectorPreview = {
    rot: 0,
    bg: 'cream',
    showTestCup: false
  };

  var importState = {
    filename: '',
    imageDataUrl: '',
    imgEl: null,
    kind: 'sheet',
    cols: 2,
    rows: 2,
    cells: []
  };

  var toastEl = document.getElementById('studio-toast');
  var toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 2800);
  }

  function apiGet(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        return d;
      });
    });
  }

  function apiPost(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        return d;
      });
    });
  }

  function statusLabel(id) {
    var list = (registry && registry.statuses) || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i].label;
    }
    return id;
  }

  function categoryLabel(id) {
    var list = (registry && registry.categories) || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i].label;
    }
    return id;
  }

  function styleLabel(id) {
    var list = (registry && registry.stylePacks) || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i].label;
    }
    return id;
  }

  function roomLabel(id) {
    var list = (registry && registry.roomTags) || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i].label;
    }
    return id;
  }

  function findAsset(id) {
    var list = (registry && registry.assets) || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function fillSelect(selectEl, items, includeAllLabel) {
    selectEl.innerHTML = '';
    if (includeAllLabel) {
      var optAll = document.createElement('option');
      optAll.value = 'all';
      optAll.textContent = includeAllLabel;
      selectEl.appendChild(optAll);
    }
    items.forEach(function (it) {
      var opt = document.createElement('option');
      opt.value = it.id;
      opt.textContent = it.label;
      selectEl.appendChild(opt);
    });
  }

  function populateDictionaries() {
    fillSelect(document.getElementById('filter-style'), registry.stylePacks, '全部主题风格');
    fillSelect(document.getElementById('filter-room'), registry.roomTags, '全部房间归属');
    fillSelect(document.getElementById('batch-category'), registry.categories);
    fillSelect(document.getElementById('f-category'), registry.categories);
    fillSelect(document.getElementById('f-style'), registry.stylePacks);
    fillSelect(document.getElementById('f-room'), registry.roomTags);
    fillSelect(document.getElementById('f-tier'), registry.tiers);
    fillSelect(document.getElementById('f-status'), registry.statuses);
    fillSelect(document.getElementById('pg-cat'), registry.categories);
    fillSelect(document.getElementById('pg-style'), registry.stylePacks);
  }

  function renderTopBudget() {
    var usedKb = Math.round((summary.approvedBytes || 0) / 1024);
    var maxKb = Math.round((summary.maxTotalWebpBytes || 1258291) / 1024);
    var pct = Math.min(100, Math.round(((summary.approvedBytes || 0) / Math.max(1, summary.maxTotalWebpBytes)) * 100));
    document.getElementById('budget-text').textContent = usedKb + ' / ' + maxKb + ' KB';
    var fill = document.getElementById('budget-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('warn', pct > 80);
    document.getElementById('warning-total').textContent = String(summary.warningCount || 0);
  }

  function renderSidebar() {
    var catList = document.getElementById('cat-list');
    catList.innerHTML = '';

    var allLi = document.createElement('li');
    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'cat-item' + (filters.category === 'all' ? ' active' : '');
    allBtn.innerHTML = '<span>全部资产</span><span class="cat-count">' + summary.total + '</span>';
    allBtn.addEventListener('click', function () {
      filters.category = 'all';
      renderAll();
    });
    allLi.appendChild(allBtn);
    catList.appendChild(allLi);

    registry.categories.forEach(function (cat) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-item' + (filters.category === cat.id ? ' active' : '');
      var cnt = (summary.byCategory && summary.byCategory[cat.id]) || 0;
      btn.innerHTML = '<span>' + cat.label + '</span><span class="cat-count">' + cnt + '</span>';
      btn.addEventListener('click', function () {
        filters.category = cat.id;
        renderAll();
      });
      li.appendChild(btn);
      catList.appendChild(li);
    });

    var statusWrap = document.getElementById('status-chips');
    statusWrap.innerHTML = '';
    var stOptions = [{ id: 'all', label: '全部 (' + summary.total + ')' }];
    registry.statuses.forEach(function (st) {
      var c = (summary.byStatus && summary.byStatus[st.id]) || 0;
      stOptions.push({ id: st.id, label: st.label + ' (' + c + ')' });
    });
    stOptions.forEach(function (opt) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (filters.status === opt.id ? ' active' : '');
      chip.textContent = opt.label;
      chip.addEventListener('click', function () {
        filters.status = opt.id;
        renderAll();
      });
      statusWrap.appendChild(chip);
    });
  }

  function getFilteredAssets() {
    var q = (filters.search || '').trim().toLowerCase();
    return (registry.assets || []).filter(function (a) {
      if (filters.category !== 'all' && a.category !== filters.category) return false;
      if (filters.status !== 'all' && a.status !== filters.status) return false;
      if (filters.stylePack !== 'all' && a.stylePack !== filters.stylePack) return false;
      if (filters.roomTag !== 'all' && a.roomTag !== filters.roomTag) return false;
      if (filters.onlyWarnings && (!a.output || !a.output.warnings || a.output.warnings.length === 0)) return false;
      if (q) {
        var hay = (a.id + ' ' + a.name + ' ' + (a.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderBatchBar() {
    var ids = Object.keys(selectedBatch).filter(function (k) { return selectedBatch[k]; });
    var bar = document.getElementById('batch-bar');
    bar.hidden = ids.length === 0;
    document.getElementById('batch-count').textContent = String(ids.length);
  }

  function renderCatalog() {
    var list = getFilteredAssets();
    var grid = document.getElementById('asset-grid');
    var tableWrap = document.getElementById('asset-table-wrap');
    var tableBody = document.getElementById('asset-table-body');

    grid.className = 'asset-grid bg-' + filters.bgMode;
    grid.hidden = filters.viewMode !== 'grid';
    tableWrap.hidden = filters.viewMode !== 'table';

    grid.innerHTML = '';
    tableBody.innerHTML = '';

    list.forEach(function (a) {
      var imgSrc = '/dist/assets/v5/items/' + encodeURIComponent(a.id) + '.webp?t=' + cacheBust;
      var warns = (a.output && a.output.warnings) || [];
      var kb = ((a.output && a.output.bytes) || 0) / 1024;

      if (filters.viewMode === 'grid') {
        var card = document.createElement('div');
        card.className = 'asset-card' + (selectedId === a.id ? ' selected' : '');

        var thumb = document.createElement('div');
        thumb.className = 'card-thumb';

        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'card-check';
        cb.checked = !!selectedBatch[a.id];
        cb.addEventListener('click', function (e) {
          e.stopPropagation();
          selectedBatch[a.id] = cb.checked;
          renderBatchBar();
        });

        var stPill = document.createElement('span');
        stPill.className = 'status-pill status-' + a.status;
        stPill.textContent = statusLabel(a.status);

        var img = document.createElement('img');
        img.src = imgSrc;
        img.alt = a.name;

        thumb.appendChild(cb);
        thumb.appendChild(stPill);
        thumb.appendChild(img);

        var meta = document.createElement('div');
        meta.className = 'card-meta';
        var titleRow = document.createElement('div');
        titleRow.className = 'card-title-row';
        var strong = document.createElement('strong');
        strong.textContent = a.name;
        var kbEl = document.createElement('span');
        kbEl.style.fontSize = '11px';
        kbEl.style.color = '#8b745d';
        kbEl.textContent = kb.toFixed(1) + 'KB';
        titleRow.appendChild(strong);
        titleRow.appendChild(kbEl);

        var sub = document.createElement('div');
        sub.className = 'card-sub';
        sub.innerHTML = '<span>' + a.id + '</span><span>' + a.gameplay.w + '×' + a.gameplay.d + '</span>';

        var tags = document.createElement('div');
        tags.className = 'card-tags';
        var catTag = document.createElement('span');
        catTag.className = 'mini-tag';
        catTag.textContent = categoryLabel(a.category);
        tags.appendChild(catTag);

        if (!a.enabledInBuild) {
          var offTag = document.createElement('span');
          offTag.className = 'mini-tag off';
          offTag.textContent = '未入包';
          tags.appendChild(offTag);
        }
        if (warns.length > 0) {
          var wTag = document.createElement('span');
          wTag.className = 'mini-tag warn';
          wTag.textContent = '⚠ ' + warns.length + '项告警';
          tags.appendChild(wTag);
        }

        meta.appendChild(titleRow);
        meta.appendChild(sub);
        meta.appendChild(tags);
        card.appendChild(thumb);
        card.appendChild(meta);
        card.addEventListener('click', function () {
          selectAsset(a.id);
        });
        grid.appendChild(card);
      } else {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><input type="checkbox" ' + (selectedBatch[a.id] ? 'checked' : '') + '></td>' +
          '<td><img class="table-thumb" src="' + imgSrc + '" alt=""></td>' +
          '<td><strong>' + a.name + '</strong><br><code style="color:#8b745d">' + a.id + '</code></td>' +
          '<td>' + categoryLabel(a.category) + '</td>' +
          '<td>' + styleLabel(a.stylePack) + ' · ' + roomLabel(a.roomTag) + '</td>' +
          '<td>' + ((a.output && a.output.w) || 0) + '×' + ((a.output && a.output.h) || 0) + ' (' + kb.toFixed(1) + ' KB)</td>' +
          '<td>' + a.gameplay.w + '×' + a.gameplay.d + '×' + a.gameplay.h + '</td>' +
          '<td><span class="status-pill status-' + a.status + '">' + statusLabel(a.status) + '</span></td>' +
          '<td>' + (a.enabledInBuild ? '✓ 已启用' : '未启用') + '</td>';
        tr.querySelector('input').addEventListener('click', function (e) {
          e.stopPropagation();
          selectedBatch[a.id] = e.target.checked;
          renderBatchBar();
        });
        tr.addEventListener('click', function () {
          selectAsset(a.id);
        });
        tableBody.appendChild(tr);
      }
    });
  }

  function loadPreviewSprite(id) {
    if (previewImgCache[id] && previewImgCache[id].bust === cacheBust) {
      return previewImgCache[id].img;
    }
    var img = new Image();
    img.onload = function () {
      drawInspectorPreview();
    };
    img.src = '/dist/assets/v5/items/' + encodeURIComponent(id) + '.webp?t=' + cacheBust;
    previewImgCache[id] = { bust: cacheBust, img: img };
    return img;
  }

  function getTestCup() {
    if (testCupImg) return testCupImg;
    testCupImg = new Image();
    testCupImg.onload = function () { drawInspectorPreview(); };
    testCupImg.src = '/dist/assets/v5/items/matcha_latte.webp?t=' + cacheBust;
    return testCupImg;
  }

  function drawInspectorPreview() {
    var canvas = document.getElementById('iso-preview-canvas');
    var ctx = canvas.getContext('2d');
    var W = canvas.width;
    var H = canvas.height;
    var asset = findAsset(selectedId);
    if (!asset) return;

    // 实时读取右侧当前表单数值，让滑块拖动立即反映在 2:1 等距画布上
    var rawW = Math.max(1, Number(document.getElementById('f-w').value) || 1);
    var rawD = Math.max(1, Number(document.getElementById('f-d').value) || 1);
    var w = inspectorPreview.rot === 1 ? rawD : rawW;
    var d = inspectorPreview.rot === 1 ? rawW : rawD;
    var scaleMul = Number(document.getElementById('f-scale').value) || 1;
    var yBias = Number(document.getElementById('f-yBias').value) || 0;
    var layer = document.getElementById('f-layer').value;
    var hasSurf = !document.getElementById('surface-fields').hidden;
    var surfZ = hasSurf ? (Number(document.getElementById('f-surf-z').value) || 0.7) : 0;

    // 背景
    if (inspectorPreview.bg === 'night') {
      ctx.fillStyle = '#1b2034';
      ctx.fillRect(0, 0, W, H);
    } else if (inspectorPreview.bg === 'checker') {
      ctx.fillStyle = '#eee9e1';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#dfd9cf';
      for (var cy = 0; cy < H; cy += 16) {
        for (var cx = 0; cx < W; cx += 16) {
          if (((cx / 16) + (cy / 16)) % 2 === 1) ctx.fillRect(cx, cy, 16, 16);
        }
      }
    } else {
      ctx.fillStyle = '#f5ece0';
      ctx.fillRect(0, 0, W, H);
    }

    var SUB_HALF_W = 18;
    var SUB_HALF_H = 9;
    var UNIT_Z = 42;
    var zoom = Math.min(1.35, 190 / Math.max(110, (w + d) * SUB_HALF_W));
    var originX = W * 0.5 - ((w - d) * 0.5) * SUB_HALF_W * zoom;
    var originY = H * 0.68 - ((w + d) * 0.5) * SUB_HALF_H * zoom;

    function iso(gx, gy, gz) {
      return {
        x: originX + (gx - gy) * SUB_HALF_W * zoom,
        y: originY + (gx + gy) * SUB_HALF_H * zoom - (gz || 0) * UNIT_Z * zoom
      };
    }

    // 参考网格地板（外扩 1 格）
    ctx.strokeStyle = inspectorPreview.bg === 'night' ? 'rgba(255,255,255,0.14)' : 'rgba(130, 102, 74, 0.22)';
    ctx.lineWidth = 1;
    for (var gx = -1; gx <= w + 1; gx += 1) {
      var a = iso(gx, -1, 0);
      var b = iso(gx, d + 1, 0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (var gy = -1; gy <= d + 1; gy += 1) {
      var c = iso(-1, gy, 0);
      var e = iso(w + 1, gy, 0);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    }

    // 占用底面高亮框
    var f0 = iso(0, 0, 0), f1 = iso(w, 0, 0), f2 = iso(w, d, 0), f3 = iso(0, d, 0);
    ctx.beginPath();
    ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.lineTo(f2.x, f2.y); ctx.lineTo(f3.x, f3.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(130, 198, 152, 0.26)';
    ctx.fill();
    ctx.strokeStyle = '#4e9b69';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 接触底影
    if (layer !== 'rug' && layer !== 'wall') {
      var sc = iso(w * 0.5 + 0.14, d * 0.5 + 0.14, 0);
      var rx = (w + d) * SUB_HALF_W * zoom * 0.48;
      ctx.save();
      ctx.translate(sc.x, sc.y);
      ctx.scale(1, 0.52);
      var grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, 'rgba(65, 45, 28, 0.30)');
      grad.addColorStop(1, 'rgba(65, 45, 28, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 主体精灵（使用与游戏完全一致的锚点公式）
    var img = loadPreviewSprite(asset.id);
    if (img && img.complete && img.naturalWidth > 0) {
      var pLeft = iso(0, d, 0);
      var pRight = iso(w, 0, 0);
      var pFront = iso(w, d, 0);
      var drawW = Math.abs(pRight.x - pLeft.x) * scaleMul;
      var drawH = drawW * (img.height / Math.max(1, img.width));
      var centerX = (pLeft.x + pRight.x) * 0.5;
      var bottomY = pFront.y + yBias * zoom;

      ctx.save();
      ctx.translate(centerX, bottomY);
      ctx.scale(inspectorPreview.rot === 1 ? -1 : 1, 1);
      ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    }

    // 支撑面顶框 & 可选测试杯
    if (hasSurf && surfZ > 0) {
      var s0 = iso(0, 0, surfZ), s1 = iso(w, 0, surfZ), s2 = iso(w, d, surfZ), s3 = iso(0, d, surfZ);
      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(232, 138, 68, 0.85)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);

      if (inspectorPreview.showTestCup) {
        var cup = getTestCup();
        if (cup && cup.complete && cup.naturalWidth > 0) {
          var cx = Math.floor(w * 0.5);
          var cy = Math.floor(d * 0.5);
          var cL = iso(cx, cy + 1, surfZ);
          var cR = iso(cx + 1, cy, surfZ);
          var cF = iso(cx + 1, cy + 1, surfZ);
          var cw = Math.abs(cR.x - cL.x) * 1.12;
          var ch = cw * (cup.height / cup.width);
          ctx.drawImage(cup, (cL.x + cR.x) * 0.5 - cw * 0.5, cF.y + 2 * zoom - ch, cw, ch);
        }
      }
    }
  }

  function selectAsset(id) {
    selectedId = id;
    var asset = findAsset(id);
    document.getElementById('inspector-empty').hidden = !!asset;
    document.getElementById('inspector-body').hidden = !asset;
    if (!asset) return;

    document.getElementById('ins-title').textContent = asset.name;
    document.getElementById('ins-id').textContent = asset.id;
    var pill = document.getElementById('ins-status-pill');
    pill.className = 'status-pill status-' + asset.status;
    pill.textContent = statusLabel(asset.status);

    var warnBox = document.getElementById('ins-warnings');
    var warns = (asset.output && asset.output.warnings) || [];
    warnBox.hidden = warns.length === 0;
    warnBox.textContent = warns.length ? ('体检告警：' + warns.join(' | ')) : '';

    document.getElementById('f-name').value = asset.name || '';
    document.getElementById('f-category').value = asset.category;
    document.getElementById('f-style').value = asset.stylePack || 'universal';
    document.getElementById('f-room').value = asset.roomTag || 'any';
    document.getElementById('f-tier').value = asset.tier || 'box';
    document.getElementById('f-status').value = asset.status || 'pending_qa';
    document.getElementById('f-tags').value = (asset.tags || []).join(', ');
    document.getElementById('f-qaNotes').value = asset.qaNotes || '';
    document.getElementById('f-enabled').checked = !!asset.enabledInBuild;

    var gp = asset.gameplay || {};
    document.getElementById('f-w').value = gp.w || 1;
    document.getElementById('f-d').value = gp.d || 1;
    document.getElementById('f-h').value = gp.h || 0.6;
    document.getElementById('f-scale').value = gp.scale || 1.0;
    document.getElementById('val-scale').textContent = Number(gp.scale || 1).toFixed(2);
    document.getElementById('f-yBias').value = gp.yBias || 0;
    document.getElementById('val-yBias').textContent = String(gp.yBias || 0);
    document.getElementById('f-layer').value = gp.layer || 'small';
    document.getElementById('f-sound').value = gp.sound || 'wood';
    document.getElementById('f-interaction').value = gp.interaction || '';

    var surfs = gp.surfaces || [];
    var hasSurf = surfs.length > 0;
    document.getElementById('surface-fields').hidden = !hasSurf;
    document.getElementById('btn-toggle-surface').textContent = hasSurf ? '移除支撑面' : '+ 添加支撑面';
    if (hasSurf) {
      document.getElementById('f-surf-label').value = surfs[0].label || '顶面';
      document.getElementById('f-surf-z').value = surfs[0].zOffset || 0.7;
    }

    var proc = asset.processing || {};
    document.getElementById('f-maxSide').value = proc.maxSide || 160;
    document.getElementById('f-quality').value = proc.webpQuality || 84;
    document.getElementById('f-despill').value = proc.despillPreset || 'default';

    renderCatalog();
    drawInspectorPreview();
  }

  function collectInspectorPatch(overrideStatus, overrideEnabled) {
    var asset = findAsset(selectedId);
    if (!asset) return null;
    var w = Math.max(1, Number(document.getElementById('f-w').value) || 1);
    var d = Math.max(1, Number(document.getElementById('f-d').value) || 1);
    var h = Math.max(0.02, Number(document.getElementById('f-h').value) || 0.5);
    var hasSurf = !document.getElementById('surface-fields').hidden;
    var existingSurf = (asset.gameplay && asset.gameplay.surfaces && asset.gameplay.surfaces[0]) || null;
    var surfaces = hasSurf
      ? [{
          id: existingSurf ? existingSurf.id : (asset.id + '_top'),
          label: document.getElementById('f-surf-label').value.trim() || '顶面',
          ox: existingSurf ? existingSurf.ox : 0,
          oy: existingSurf ? existingSurf.oy : 0,
          w: existingSurf ? Math.min(w, existingSurf.w) : w,
          d: existingSurf ? Math.min(d, existingSurf.d) : d,
          zOffset: Number(document.getElementById('f-surf-z').value) || 0.7
        }]
      : [];

    var nextGameplay = Object.assign({}, asset.gameplay || {}, {
      w: w,
      d: d,
      h: h,
      scale: Number(document.getElementById('f-scale').value) || 1.0,
      yBias: Number(document.getElementById('f-yBias').value) || 0,
      layer: document.getElementById('f-layer').value,
      sound: document.getElementById('f-sound').value,
      surfaces: surfaces
    });
    var inter = document.getElementById('f-interaction').value;
    if (inter) nextGameplay.interaction = inter;
    else delete nextGameplay.interaction;

    var tags = (document.getElementById('f-tags').value || '')
      .split(/[,，]/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    return {
      name: document.getElementById('f-name').value.trim() || asset.id,
      category: document.getElementById('f-category').value,
      stylePack: document.getElementById('f-style').value,
      roomTag: document.getElementById('f-room').value,
      tier: document.getElementById('f-tier').value,
      status: overrideStatus || document.getElementById('f-status').value,
      enabledInBuild: typeof overrideEnabled === 'boolean' ? overrideEnabled : document.getElementById('f-enabled').checked,
      qaNotes: document.getElementById('f-qaNotes').value.trim(),
      tags: tags,
      processing: {
        maxSide: Number(document.getElementById('f-maxSide').value) || 160,
        webpQuality: Number(document.getElementById('f-quality').value) || 84,
        despillPreset: document.getElementById('f-despill').value
      },
      gameplay: nextGameplay
    };
  }

  function applyPayload(data) {
    registry = data.registry;
    summary = data.summary;
    rawFiles = data.rawFiles || [];
    cacheBust = Date.now();
    populateDictionaries();
    renderAll();
    if (selectedId && findAsset(selectedId)) {
      selectAsset(selectedId);
    }
  }

  function renderSheetsView() {
    var list = document.getElementById('raw-list');
    list.innerHTML = '';
    rawFiles.forEach(function (rf) {
      var div = document.createElement('div');
      div.className = 'raw-item';
      div.innerHTML =
        '<img src="' + rf.url + '?t=' + cacheBust + '" alt="">' +
        '<div><strong>' + rf.name + '</strong></div>' +
        '<div style="color:#8b745d;font-size:11px">' + Math.round(rf.bytes / 1024) + ' KB</div>';
      list.appendChild(div);
    });
    document.getElementById('qa-sprites-img').src = '/artifacts/qa-sprites.png?t=' + cacheBust;
  }

  function renderAll() {
    renderTopBudget();
    renderSidebar();
    renderBatchBar();
    renderCatalog();
    renderSheetsView();
  }

  // Prompt 一键生成器（与 docs/v5-art-bible.md 完全同源）
  function generatePrompt() {
    var mode = document.getElementById('pg-mode').value;
    var style = document.getElementById('pg-style').value;
    var constraint = document.getElementById('pg-constraint').value;
    var desc = (document.getElementById('pg-desc').value || '').trim() || 'A cozy cream miniature piece';

    var styleHints = {
      cream_french: 'French cream bouclé, scalloped plush edges, pale ivory & blush accents',
      jp_wood: 'Japanese warm honey-oak woodcraft, clean natural rattan & linen accents',
      sweet_ins: 'Korean pastel dessert cafe aesthetic, soft butter yellow & strawberry cream tones',
      retro_study: 'Cozy vintage wooden study desk aesthetic, warm amber brass & sage hardcover tones',
      universal: 'Warm cream, honey oak, blush pink, and muted sage green palette'
    };

    var layoutLine = mode === 'single'
      ? 'A single isolated miniature object centered and filling ~78% of the canvas with generous empty magenta margin all around.'
      : (mode === '2x2'
        ? 'A clean 2x2 grid of 4 distinct miniature items (2 rows x 2 columns), well-centered inside each quadrant with generous empty magenta margin (>12%) so NO object ever touches borders or adjacent objects.'
        : 'A clean 3x3 grid of 9 distinct miniature tabletop props (3 rows x 3 columns), centered inside each cell with generous empty magenta margin (>12%) so NO object touches adjacent objects.');

    var extraLine = '';
    if (constraint === 'surface_empty') {
      extraLine = ' Top surface MUST be completely flat, empty, and clean (zero mugs, books, lamps, or clutter on top) so small props can sit on it.';
    } else if (constraint === 'rug_flat') {
      extraLine = ' Lying completely flat in strict 2:1 isometric diamond perspective matching the floor plane.';
    } else if (constraint === 'wall_plane') {
      extraLine = ' Angled cleanly in the left-back 2:1 isometric wall plane facing bottom-right, with zero readable text.';
    }

    var prompt =
      'Generate a 1:1 square image matching the exact style, camera angle, lighting, and magenta background of the reference image artifacts/v5/raw/sheet1_large.png.\n\n' +
      'LAYOUT: ' + layoutLine + '\n' +
      'PROJECTION: Strict 2:1 isometric orthographic projection (30-degree dimetric camera angle, zero perspective distortion, parallel edges), facing bottom-right (back at top-left wall, front facing bottom-right).\n' +
      'STYLE & PALETTE: Cute cozy 3D clay and storybook miniature dollhouse toy render (Blender Cycles soft studio render of a high-end cream blind-box miniature), ' +
      (styleHints[style] || styleHints.universal) + ', rounded plush bevels, soft warm top-left key light.\n' +
      'BACKGROUND: Flat, solid, uniform neon magenta (#FF00FF) everywhere! ZERO gradient, ZERO floor tiles, ZERO grid lines, ZERO drop shadow, ZERO cast shadow on the ground, ZERO text or labels.' +
      extraLine + '\n\n' +
      'ITEMS TO GENERATE:\n' + desc;

    document.getElementById('pg-output').value = prompt;
  }

  // 导入弹窗：绘制切割参考线并维护各格表单
  function rebuildImportCells() {
    var kind = document.getElementById('imp-kind').value;
    var cols = kind === 'sheet' ? Math.max(1, Number(document.getElementById('imp-cols').value) || 2) : 1;
    var rows = kind === 'sheet' ? Math.max(1, Number(document.getElementById('imp-rows').value) || 2) : 1;
    importState.kind = kind;
    importState.cols = cols;
    importState.rows = rows;

    var count = cols * rows;
    var wrap = document.getElementById('import-cells');
    wrap.innerHTML = '';
    var prev = importState.cells;
    importState.cells = [];

    for (var i = 0; i < count; i += 1) {
      var old = prev[i] || {};
      var cellData = {
        cellIndex: i,
        id: old.id || '',
        name: old.name || '',
        category: old.category || (count >= 6 ? 'tabletop_prop' : 'medium_furniture'),
        stylePack: old.stylePack || 'cream_french',
        w: old.w || (count >= 6 ? 1 : 2),
        d: old.d || (count >= 6 ? 1 : 2)
      };
      importState.cells.push(cellData);

      (function (idx, item) {
        var rowDiv = document.createElement('div');
        rowDiv.className = 'cell-row';
        rowDiv.innerHTML =
          '<div class="cell-row-head"><span>第 ' + (idx + 1) + ' 格 (r' + (Math.floor(idx / cols) + 1) + 'c' + ((idx % cols) + 1) + ')</span></div>' +
          '<div class="form-grid-2">' +
            '<label>英文 ID<input type="text" data-k="id" placeholder="如：mint_armchair" value="' + item.id + '"></label>' +
            '<label>中文名称<input type="text" data-k="name" placeholder="如：薄荷单人沙发" value="' + item.name + '"></label>' +
          '</div>' +
          '<div class="form-grid-3" style="margin-top:6px">' +
            '<label>分类<select data-k="category"></select></label>' +
            '<label>宽 w<input type="number" data-k="w" min="1" max="10" value="' + item.w + '"></label>' +
            '<label>深 d<input type="number" data-k="d" min="1" max="10" value="' + item.d + '"></label>' +
          '</div>';
        var sel = rowDiv.querySelector('[data-k="category"]');
        fillSelect(sel, registry.categories);
        sel.value = item.category;

        rowDiv.querySelector('[data-k="id"]').addEventListener('input', function (e) { item.id = e.target.value.trim(); });
        rowDiv.querySelector('[data-k="name"]').addEventListener('input', function (e) { item.name = e.target.value.trim(); });
        sel.addEventListener('change', function (e) { item.category = e.target.value; });
        rowDiv.querySelector('[data-k="w"]').addEventListener('input', function (e) { item.w = Number(e.target.value) || 1; });
        rowDiv.querySelector('[data-k="d"]').addEventListener('input', function (e) { item.d = Number(e.target.value) || 1; });
        wrap.appendChild(rowDiv);
      }(i, cellData));
    }
    drawImportCanvas();
  }

  function drawImportCanvas() {
    var canvas = document.getElementById('import-preview-canvas');
    var ctx = canvas.getContext('2d');
    var W = canvas.width;
    var H = canvas.height;
    ctx.fillStyle = '#eee9e1';
    ctx.fillRect(0, 0, W, H);
    if (importState.imgEl) {
      ctx.drawImage(importState.imgEl, 0, 0, W, H);
    }
    if (importState.kind === 'sheet') {
      var cw = W / importState.cols;
      var ch = H / importState.rows;
      ctx.strokeStyle = '#3c8ce7';
      ctx.lineWidth = 2;
      for (var c = 1; c < importState.cols; c += 1) {
        ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, H); ctx.stroke();
      }
      for (var r = 1; r < importState.rows; r += 1) {
        ctx.beginPath(); ctx.moveTo(0, r * ch); ctx.lineTo(W, r * ch); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(32, 92, 168, 0.85)';
      ctx.font = 'bold 14px sans-serif';
      for (var i = 0; i < importState.cols * importState.rows; i += 1) {
        var rr = Math.floor(i / importState.cols);
        var cc = i % importState.cols;
        ctx.fillText('#' + (i + 1), cc * cw + 8, rr * ch + 20);
      }
    }
  }

  function loadImportFile(file) {
    if (!file) return;
    document.getElementById('imp-filename').value = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    var reader = new FileReader();
    reader.onload = function (ev) {
      importState.imageDataUrl = ev.target.result;
      var img = new Image();
      img.onload = function () {
        importState.imgEl = img;
        drawImportCanvas();
      };
      img.src = importState.imageDataUrl;
    };
    reader.readAsDataURL(file);
  }

  function bindEvents() {
    // 顶部视图切换
    document.querySelectorAll('.nav-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var view = tab.getAttribute('data-view');
        document.querySelectorAll('.nav-tab').forEach(function (t) {
          t.classList.toggle('active', t === tab);
        });
        document.getElementById('view-library').hidden = view !== 'library';
        document.getElementById('view-bible').hidden = view !== 'bible';
        document.getElementById('view-sheets').hidden = view !== 'sheets';
      });
    });

    document.getElementById('filter-style').addEventListener('change', function (e) {
      filters.stylePack = e.target.value;
      renderCatalog();
    });
    document.getElementById('filter-room').addEventListener('change', function (e) {
      filters.roomTag = e.target.value;
      renderCatalog();
    });
    document.getElementById('filter-warnings').addEventListener('change', function (e) {
      filters.onlyWarnings = e.target.checked;
      renderCatalog();
    });
    document.getElementById('search-input').addEventListener('input', function (e) {
      filters.search = e.target.value;
      renderCatalog();
    });

    document.querySelectorAll('.bg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        filters.bgMode = btn.getAttribute('data-bg');
        document.querySelectorAll('.bg-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
        renderCatalog();
      });
    });

    document.querySelectorAll('.view-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        filters.viewMode = btn.getAttribute('data-mode');
        document.querySelectorAll('.view-mode-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
        renderCatalog();
      });
    });

    document.getElementById('table-select-all').addEventListener('change', function (e) {
      var list = getFilteredAssets();
      list.forEach(function (a) { selectedBatch[a.id] = e.target.checked; });
      renderBatchBar();
      renderCatalog();
    });

    function runBatchPatch(patch, okMsg) {
      var ids = Object.keys(selectedBatch).filter(function (k) { return selectedBatch[k]; });
      if (!ids.length) return;
      apiPost('/api/assets/update', { ids: ids, patch: patch }).then(function (data) {
        applyPayload(data);
        showToast(okMsg);
      }).catch(function (err) { showToast('操作失败：' + err.message); });
    }

    document.getElementById('btn-batch-cat').addEventListener('click', function () {
      runBatchPatch({ category: document.getElementById('batch-category').value }, '已批量修改分类并同步');
    });
    document.getElementById('btn-batch-approve').addEventListener('click', function () {
      runBatchPatch({ status: 'approved', enabledInBuild: true }, '已批量审核通过并启用入包');
    });
    document.getElementById('btn-batch-enable').addEventListener('click', function () {
      runBatchPatch({ enabledInBuild: true }, '已批量启用入包');
    });
    document.getElementById('btn-batch-clear').addEventListener('click', function () {
      selectedBatch = {};
      renderBatchBar();
      renderCatalog();
    });

    // 右侧实时预览控制与滑块绑定
    document.getElementById('btn-ins-rot').addEventListener('click', function () {
      inspectorPreview.rot = (inspectorPreview.rot + 1) % 2;
      document.getElementById('btn-ins-rot').textContent = '镜像翻转 (rot=' + inspectorPreview.rot + ')';
      drawInspectorPreview();
    });
    document.getElementById('btn-ins-bg').addEventListener('click', function () {
      var order = ['cream', 'night', 'checker'];
      var labels = { cream: '奶油', night: '雨夜深底', checker: '棋盘格' };
      inspectorPreview.bg = order[(order.indexOf(inspectorPreview.bg) + 1) % order.length];
      document.getElementById('btn-ins-bg').textContent = '底色：' + labels[inspectorPreview.bg];
      drawInspectorPreview();
    });
    document.getElementById('btn-ins-cup').addEventListener('click', function () {
      inspectorPreview.showTestCup = !inspectorPreview.showTestCup;
      document.getElementById('btn-ins-cup').textContent = inspectorPreview.showTestCup ? '隐藏测试杯' : '放测试杯';
      drawInspectorPreview();
    });

    ['f-w', 'f-d', 'f-h', 'f-scale', 'f-yBias', 'f-layer', 'f-surf-z'].forEach(function (elId) {
      document.getElementById(elId).addEventListener('input', function () {
        document.getElementById('val-scale').textContent = Number(document.getElementById('f-scale').value || 1).toFixed(2);
        document.getElementById('val-yBias').textContent = String(document.getElementById('f-yBias').value || 0);
        drawInspectorPreview();
      });
    });

    document.getElementById('btn-toggle-surface').addEventListener('click', function () {
      var fields = document.getElementById('surface-fields');
      fields.hidden = !fields.hidden;
      document.getElementById('btn-toggle-surface').textContent = fields.hidden ? '+ 添加支撑面' : '移除支撑面';
      if (!fields.hidden && !document.getElementById('f-surf-z').value) {
        document.getElementById('f-surf-z').value = '0.70';
      }
      drawInspectorPreview();
    });

    document.getElementById('btn-save-one').addEventListener('click', function () {
      var patch = collectInspectorPatch();
      if (!patch) return;
      apiPost('/api/assets/update', { id: selectedId, patch: patch }).then(function (data) {
        applyPayload(data);
        showToast('已保存并同步至游戏目录');
      }).catch(function (err) { showToast('保存失败：' + err.message); });
    });

    document.getElementById('btn-approve-one').addEventListener('click', function () {
      var patch = collectInspectorPatch('approved', true);
      if (!patch) return;
      apiPost('/api/assets/update', { id: selectedId, patch: patch }).then(function (data) {
        applyPayload(data);
        showToast('✓ 已通过质检并加入游戏包');
      }).catch(function (err) { showToast('操作失败：' + err.message); });
    });

    document.getElementById('btn-reject-one').addEventListener('click', function () {
      var patch = collectInspectorPatch('rejected', false);
      if (!patch) return;
      apiPost('/api/assets/update', { id: selectedId, patch: patch }).then(function (data) {
        applyPayload(data);
        showToast('✕ 已驳回并移出线上包');
      }).catch(function (err) { showToast('操作失败：' + err.message); });
    });

    document.getElementById('btn-reprocess-one').addEventListener('click', function () {
      var patch = collectInspectorPatch();
      if (!patch) return;
      showToast('正在重新切图与品红去背…');
      apiPost('/api/assets/reprocess', { ids: [selectedId], processing: patch.processing }).then(function (data) {
        applyPayload(data);
        showToast('重切完成！已刷新尺寸与告警状态');
      }).catch(function (err) { showToast('重切失败：' + err.message); });
    });

    document.getElementById('btn-delete-one').addEventListener('click', function () {
      if (!selectedId) return;
      if (!window.confirm('确认从注册表移除「' + selectedId + '」并删除对应 WebP？（原图仍会保留在 raw 目录）')) return;
      apiPost('/api/assets/delete', { id: selectedId }).then(function (data) {
        selectedId = null;
        document.getElementById('inspector-empty').hidden = false;
        document.getElementById('inspector-body').hidden = true;
        applyPayload(data);
        showToast('已删除资产条目');
      }).catch(function (err) { showToast('删除失败：' + err.message); });
    });

    // 顶部全局按钮
    document.getElementById('btn-sync-all').addEventListener('click', function () {
      showToast('正在全量处理与同步 JS…');
      apiPost('/api/pipeline/sync-all', {}).then(function (data) {
        applyPayload(data);
        showToast('全量同步完成');
      }).catch(function (err) { showToast('同步失败：' + err.message); });
    });

    document.getElementById('btn-build-zip').addEventListener('click', function () {
      showToast('正在打包并执行小工具官方审计…');
      apiPost('/api/pipeline/build-zip', {}).then(function (res) {
        var kb = Math.round((res.zipBytes || 0) / 1024);
        showToast((res.ok ? '打包审计通过！' : '打包存在警告：') + ' iso-home-v5-demo.zip (' + kb + ' KB)');
      }).catch(function (err) { showToast('打包失败：' + err.message); });
    });

    // Prompt 生成器
    document.getElementById('btn-gen-prompt').addEventListener('click', generatePrompt);
    document.getElementById('btn-copy-prompt').addEventListener('click', function () {
      var out = document.getElementById('pg-output');
      if (!out.value) generatePrompt();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(out.value).then(function () { showToast('已复制规范 Prompt'); });
      } else {
        out.select();
        document.execCommand('copy');
        showToast('已复制规范 Prompt');
      }
    });
    document.querySelectorAll('.palette-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var hex = chip.getAttribute('data-hex');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(hex);
        }
        showToast('已复制色值 ' + hex);
      });
    });

    // 导入弹窗
    var importModal = document.getElementById('import-modal');
    document.getElementById('btn-open-import').addEventListener('click', function () {
      importModal.hidden = false;
      rebuildImportCells();
    });
    document.getElementById('btn-close-import').addEventListener('click', function () { importModal.hidden = true; });
    document.getElementById('btn-cancel-import').addEventListener('click', function () { importModal.hidden = true; });

    var dropZone = document.getElementById('drop-zone');
    var fileInput = document.getElementById('import-file');
    dropZone.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) loadImportFile(fileInput.files[0]);
    });
    dropZone.addEventListener('dragover', function (e) { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', function () { dropZone.classList.remove('dragover'); });
    dropZone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) loadImportFile(e.dataTransfer.files[0]);
    });

    ['imp-kind', 'imp-cols', 'imp-rows'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', rebuildImportCells);
    });

    document.getElementById('btn-submit-import').addEventListener('click', function () {
      if (!importState.imageDataUrl) {
        showToast('请先选择或拖入 AI 原图');
        return;
      }
      var validCells = importState.cells.filter(function (c) { return c.id && c.name; });
      if (!validCells.length) {
        showToast('请至少填写 1 个有效单元格的英文 ID 与中文名称');
        return;
      }
      showToast('正在归档原图并自动去背入库…');
      apiPost('/api/assets/import', {
        filename: document.getElementById('imp-filename').value.trim() || 'import_sheet.png',
        imageDataUrl: importState.imageDataUrl,
        kind: importState.kind,
        cols: importState.cols,
        rows: importState.rows,
        items: validCells
      }).then(function (data) {
        importModal.hidden = true;
        applyPayload(data);
        if (data.importedIds && data.importedIds[0]) {
          selectAsset(data.importedIds[0]);
        }
        showToast('导入成功！已加入待质检队列 (' + data.importedIds.length + ' 件)');
      }).catch(function (err) { showToast('导入失败：' + err.message); });
    });

    // 新增分类弹窗
    var catModal = document.getElementById('cat-modal');
    document.getElementById('btn-add-category').addEventListener('click', function () { catModal.hidden = false; });
    document.getElementById('btn-close-cat').addEventListener('click', function () { catModal.hidden = true; });
    document.getElementById('btn-save-cat').addEventListener('click', function () {
      apiPost('/api/categories/add', {
        id: document.getElementById('new-cat-id').value.trim(),
        label: document.getElementById('new-cat-label').value.trim(),
        defaultLayer: document.getElementById('new-cat-layer').value,
        defaultMaxSide: Number(document.getElementById('new-cat-maxside').value) || 160,
        budgetBytes: Number(document.getElementById('new-cat-budget').value) || 8192
      }).then(function (data) {
        catModal.hidden = true;
        applyPayload(data);
        showToast('新分类已创建');
      }).catch(function (err) { showToast('创建失败：' + err.message); });
    });
  }

  apiGet('/api/registry').then(function (data) {
    applyPayload(data);
    bindEvents();
    generatePrompt();
    if (registry.assets && registry.assets.length > 0) {
      selectAsset(registry.assets[0].id);
    }
  }).catch(function (err) {
    showToast('加载资产注册表失败：' + err.message);
  });
}());
