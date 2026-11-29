(function () {
  'use strict';
  var app = window.StickerRoom, Model = app.HD2DModel;
  // 创建实际纹理尺寸的离屏画布，贴图只在材质或场景内容改变时重建。
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  // 用固定种子生成材质颗粒，重建相同墙面不会让细纹随机跳动。
  function grain(ctx, w, h, count) {
    var seed = 713;
    for (var i = 0; i < count; i += 1) {
      seed = (seed * 16807) % 2147483647; var x = seed % w;
      seed = (seed * 16807) % 2147483647;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.1)' : 'rgba(82,55,34,.055)'; ctx.fillRect(x, seed % h, 1, 2);
    }
  }
  // 为一面墙绘制墙纸、下部护墙板和踢脚线；南墙额外包含门与楼梯装饰。
  function wall(name, finish, raw) {
    var c = canvas(512), g = c.getContext('2d'), paper = finish.wallpaper, trim = finish.trim;
    if (raw) { g.fillStyle='#b5aea1';g.fillRect(0,0,512,512);grain(g,512,512,4500);return c; }
    g.fillStyle = Model.MATERIALS.wallpaper[paper][1]; g.fillRect(0, 0, 512, 512);
    if (paper === 0 || paper === 2) {
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1;
      for (var x = 5; x < 512; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    } else if (paper === 1) {
      for (var y = 12; y < 512; y += 34) for (var fx = 12; fx < 512; fx += 34) {
        g.fillStyle = '#b27578'; g.beginPath(); g.ellipse(fx + (y % 3) * 4, y, 3, 5, .4, 0, 6.29); g.fill();
        g.strokeStyle = '#8d987b'; g.beginPath(); g.moveTo(fx, y + 4); g.lineTo(fx + 5, y + 11); g.stroke();
      }
    } else {
      g.strokeStyle = '#debaa1'; g.lineWidth = 3;
      for (var by = 0; by < 512; by += 36) { g.beginPath(); g.moveTo(0, by); g.lineTo(512, by); g.stroke();
        for (var bx = (by % 72 ? -40 : 0); bx < 512; bx += 82) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + 36); g.stroke(); }
      }
    }
    if (trim !== 3) {
      g.fillStyle = Model.MATERIALS.trim[trim][1]; g.fillRect(0, 337, 512, 175);
      for (var panel = 14; panel < 512; panel += 80) {
        g.strokeStyle = 'rgba(71,46,29,.17)'; g.lineWidth = 3; g.strokeRect(panel, 357, 58, 129);
        g.strokeStyle = 'rgba(255,255,255,.33)'; g.lineWidth = 2; g.strokeRect(panel + 3, 360, 52, 123);
      }
      g.fillStyle = '#ddc3a2'; g.fillRect(0, 335, 512, 8); g.fillStyle = '#f4e5d1'; g.fillRect(0, 333, 512, 3);
    }
    g.fillStyle = '#e8d4b6'; g.fillRect(0, 499, 512, 13);
    g.fillStyle = '#f6ecd9'; g.fillRect(0, 0, 512, 12); g.fillRect(0, 18, 512, 3);
    if (name === 'south') {
      g.fillStyle = '#9f7253'; g.fillRect(180, 132, 124, 380);
      g.fillStyle = '#c8a27a'; g.fillRect(186, 140, 112, 370);
      g.strokeStyle = '#a58160'; g.lineWidth = 4; g.strokeRect(198, 154, 88, 175); g.strokeRect(198, 351, 88, 143);
      g.fillStyle = '#ddbd78'; g.beginPath(); g.arc(281, 341, 4, 0, 6.29); g.fill();
      // 楼梯作为一楼门厅的建筑细节展示；本切片不提供上楼入口。
      for (var step = 0; step < 8; step += 1) {
        g.fillStyle = step % 2 ? '#b38d67' : '#bb9773'; g.fillRect(338 + step * 15, 486 - step * 29, 110, 26);
        g.fillStyle = '#dfc4a2'; g.fillRect(338 + step * 15, 483 - step * 29, 110, 4);
      }
    }
    var shade = g.createLinearGradient(0, 0, 512, 0); shade.addColorStop(0, 'rgba(75,50,35,.08)'); shade.addColorStop(.3, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(75,50,35,.08)');
    g.fillStyle = shade; g.fillRect(0, 0, 512, 512); grain(g, 512, 512, 2600); return c;
  }
  // 区分白砖细缝和暖木拼接纹理；是否绘制倒影由渲染器按地板款式控制。
  function floor(variant) {
    var c = canvas(512), g = c.getContext('2d'); g.fillStyle = variant === 1 ? '#eee7dd' : '#bd956b'; g.fillRect(0, 0, 512, 512);
    if(variant===-1){g.fillStyle='#aaa497';g.fillRect(0,0,512,512);grain(g,512,512,4000);return c;}
    if(variant===2){for(var cy=0;cy<8;cy+=1)for(var cx=0;cx<8;cx+=1){g.fillStyle=(cx+cy)%2?'#b3947c':'#f1e6d3';g.fillRect(cx*64,cy*64,64,64);}grain(g,512,512,1500);return c;}
    if (variant === 1) {
      for (var y = 0; y < 512; y += 85) for (var x = 0; x < 512; x += 85) {
        g.fillStyle = ((x / 85 + y / 85) % 3 === 0) ? '#f3ede4' : '#eee6dc'; g.fillRect(x + 1, y + 1, 83, 83);
        g.strokeStyle = '#d6cbbc'; g.lineWidth = 1; g.strokeRect(x, y, 85, 85);
      }
    } else {
      for (var row = 0; row < 8; row += 1) {
        g.fillStyle = ['#c09a73', '#ba9067', '#c4a17c'][row % 3]; g.fillRect(0, row * 64, 512, 64);
        g.strokeStyle = '#a47c56'; g.beginPath(); g.moveTo(0, row * 64); g.lineTo(512, row * 64); g.stroke();
        for (var line = 4; line < 64; line += 6) {
          g.strokeStyle = 'rgba(113,79,43,.15)'; g.beginPath(); g.moveTo(0, row * 64 + line); g.bezierCurveTo(120, row * 64 + line + 6, 330, row * 64 + line - 5, 512, row * 64 + line); g.stroke();
        }
        for (var end = row % 2 ? 95 : 240; end < 512; end += 280) { g.fillStyle = '#ac825b'; g.fillRect(end, row * 64, 1, 64); }
      }
    }
    grain(g, 512, 512, 2000); return c;
  }
  // 窗外天空与邻舍使用两个独立平面，走位时远近层的视差由真实空间距离产生。
  // 四天气共用地平线与天顶配色，供窗景、整栋天空和二维外景衔接；雨夜无星月。
  function skyPalette(mood) {
    return { afternoon: ['#e8e4ce','#98bfd0'], sunset: ['#efceb1','#c18f9c'], rain: ['#78838b','#35475c'], night: ['#59677b','#182842'] }[mood];
  }
  function outdoors(mood, houses, skyOnly) {
    var c = canvas(1024, 512), g = c.getContext('2d');
    var night = mood === 'night' || mood === 'rain';
    if (!houses) {
      var palette = skyPalette(mood), grad = g.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, palette[1]); grad.addColorStop(1, palette[0]);
      g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
      if (mood !== 'rain') { g.fillStyle = night ? '#f4e8bd' : '#fff1c5'; g.beginPath(); g.arc(600, 175, night ? 22 : 44, 0, 6.29); g.fill(); }
      if(!skyOnly){g.fillStyle = night ? '#626f86' : '#c6b0b0'; g.beginPath(); g.moveTo(0, 410); g.bezierCurveTo(220, 240, 280, 390, 470, 300); g.bezierCurveTo(680, 180, 750, 350, 1024, 260); g.lineTo(1024, 512); g.lineTo(0, 512); g.fill();}
      if (mood === 'night') for (var s = 0; s < 35; s += 1) { g.fillStyle = '#e8d7bd'; g.fillRect((s * 131) % 1024, (s * 67) % 260, 2, 2); }
    } else {
      for (var n = 0; n < 6; n += 1) {
        var x = n * 180 - 30, y = 245 + n % 3 * 36;
        g.fillStyle = ['#b99b88', '#d7bda5', '#c0aaa0'][n % 3]; g.fillRect(x, y, 150, 270);
        g.fillStyle = '#947a75'; g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + 75, y - 75); g.lineTo(x + 160, y); g.fill();
        for (var wy = y + 20; wy < 512; wy += 65) for (var wx = x + 18; wx < x + 145; wx += 56) {
          g.fillStyle = night ? '#f0cd88' : '#7e8b8c'; g.fillRect(wx, wy, 27, 40); g.fillStyle = '#e6cfac'; g.fillRect(wx + 12, wy, 3, 40); g.fillRect(wx, wy + 18, 27, 3);
        }
      }
      g.fillStyle = night ? '#384d4a' : '#9b9d79';
      for (var t = 0; t < 12; t += 1) { g.beginPath(); g.ellipse((t * 117) % 1024, 490 - t % 3 * 26, 60, 70, 0, 0, 6.29); g.fill(); }
    }
    return c;
  }
  // 加载单张包内美术；超时按失败处理，迟到回调不会再次替换已交付的资源。
  function load(url) {
    return new Promise(function (resolve, reject) {
      var image = new Image(), done = false;
      var timer = setTimeout(function () { finish(new Error('图片加载超时：' + url)); }, 8000);
      function finish(error) { if (done) return; done = true; clearTimeout(timer); image.onload = image.onerror = null; if (error) reject(error); else resolve(image); }
      image.onload = function () { finish(); }; image.onerror = function () { finish(new Error('图片加载失败：' + url)); }; image.src = url;
    });
  }
  // 将部件和原始贴纸统一放进 4×4 图集，场景绘制可共享一个纹理批次。
  async function prepare() {
    var names = ['furniture-parts', 'sunset_lamp', 'monstera', 'oil_painting', 'orange-cat', 'matcha-latte', 'plaid-rug', 'pendant'];
    var images = await Promise.all(names.map(function (id, i) { return load('./assets/' + (i === 0 || i >= 4 ? 'hd2d/' : 'stickers/') + id + '.webp'); }));
    var c = canvas(1024), g = c.getContext('2d');
    // 每个部件独立按透明度收紧裁剪，保留一像素抗锯齿边；结构平面扩展边缘色以覆盖矩形接缝。
    function fitted(image, region, solid) {
      var raw = canvas(region[2], region[3]), ctx = raw.getContext('2d');
      ctx.drawImage(image, region[0], region[1], region[2], region[3], 0, 0, raw.width, raw.height);
      var pixels = ctx.getImageData(0, 0, raw.width, raw.height), data = pixels.data, left = raw.width, top = raw.height, right = 0, bottom = 0;
      for (var y = 0; y < raw.height; y += 1) for (var x = 0; x < raw.width; x += 1) {
        if (data[(y * raw.width + x) * 4 + 3] >= 16) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
      }
      if (left > right) throw new Error('家具贴图缺少可见像素');
      left = Math.max(0, left - 1); top = Math.max(0, top - 1); right = Math.min(raw.width - 1, right + 1); bottom = Math.min(raw.height - 1, bottom + 1);
      var result = canvas(250), out = result.getContext('2d'); out.drawImage(raw, left, top, right - left + 1, bottom - top + 1, 0, 0, 250, 250);
      if (solid) {
        var px = out.getImageData(0, 0, 250, 250), bytes = px.data;
        // 桌板和床垫铺满矩形网格；透明位置沿行取最近边缘色，不能把裁剪外空白映射成洞。
        for (var row = 0; row < 250; row += 1) {
          var first = -1, last = -1;
          for (var col = 0; col < 250; col += 1) if (bytes[(row * 250 + col) * 4 + 3] >= 16) { if (first < 0) first = col; last = col; }
          for (var cx = 0; cx < 250; cx += 1) {
            var dest = (row * 250 + cx) * 4, source = (row * 250 + Math.max(first, Math.min(last, cx))) * 4;
            if (first < 0) { bytes[dest] = 210; bytes[dest + 1] = 180; bytes[dest + 2] = 145; }
            else if (cx < first || cx > last) for (var ch = 0; ch < 3; ch += 1) bytes[dest + ch] = bytes[source + ch];
            bytes[dest + 3] = 255;
          }
        }
        out.putImageData(px, 0, 0);
      }
      return result;
    }
    // 图块四周留三像素透明隔离带，线性采样不会混入相邻家具。
    function slot(index, paint) { var x = index % 4 * 256, y = Math.floor(index / 4) * 256; g.save(); g.translate(x + 3, y + 3); paint(g); g.restore(); }
    for (var n = 0; n < 6; n += 1) {
      // 六格部件各占源图的三分之一宽、二分之一高，缩图后仍取完整床板与桌板。
      var cellW = images[0].width / 3, cellH = images[0].height / 2;
      var part = fitted(images[0], [n % 3 * cellW, Math.floor(n / 3) * cellH, cellW, cellH], n === 0 || n === 3);
      slot(n, function (ctx) { ctx.drawImage(part, 0, 0); });
    }
    [6, 7, 9].forEach(function (idx, n) { slot(idx, function (ctx) { ctx.drawImage(images[n + 1], 0, 0, 250, 250); }); });
    [8, 12, 10, 14].forEach(function (idx, n) {
      var image = images[n + 4], art = fitted(image, [0, 0, image.width, image.height], false);
      slot(idx, function (ctx) { ctx.drawImage(art, 0, 0); });
    });
    slot(11, function (ctx) { var sh = ctx.createRadialGradient(125, 125, 5, 125, 125, 120); sh.addColorStop(0, 'rgba(61,39,25,.3)'); sh.addColorStop(1, 'rgba(61,39,25,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, 250, 250); });
    slot(13, function (ctx) { ctx.strokeStyle = '#fff4cf'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(125, 125, 89, 0, 6.29); ctx.stroke(); ctx.fillStyle = 'rgba(255,243,209,.5)'; ctx.beginPath(); ctx.arc(125, 125, 36, 0, 6.29); ctx.fill(); });
    slot(15, function (ctx) { ctx.fillStyle = '#e1c4af'; ctx.fillRect(0, 0, 250, 250); ctx.fillStyle = '#ce9e99'; ctx.fillRect(0, 0, 250, 155); ctx.strokeStyle = '#e8c0b7'; ctx.lineWidth = 2; for (var k = 15; k < 250; k += 34) { ctx.strokeRect(k, 0, 30, 155); } grain(ctx, 250, 250, 1200); });
    // 主题素材仅在准备阶段解码，CPU 缓存各主题画布；GPU 始终上传当前层的一张图集。
    var extraNames=['bakery-front','lace-chair','tea-set','flower-vase','window-box','porch-mailbox'];
    var extras=await Promise.all(extraNames.map(function(n){return load('./assets/hd2d/'+n+'.webp');}));
    var art={};extras.forEach(function(im,n){art[extraNames[n]]=fitted(im,[0,0,im.width,im.height],false);});
    art.cat=fitted(images[4],[0,0,images[4].width,images[4].height],false);
    var basket=await load('./assets/stickers/croissant_basket.webp');art.basket=fitted(basket,[0,0,basket.width,basket.height],false);
    var atlases={1:c};
    function themeAtlas(floor){
      if(atlases[floor])return atlases[floor];
      var sheet=canvas(1024),ctx=sheet.getContext('2d');ctx.drawImage(c,0,0);
      function replace(tile,im){var x=tile%4*256+3,y=Math.floor(tile/4)*256+3;ctx.clearRect(x,y,250,250);ctx.drawImage(im,x,y,250,250);}
      // 上层家具共用浅木实体面，正面精绘仍各自保留，圆桌侧面不重复展示柜图案。
      var wood=canvas(250),wg=wood.getContext('2d'), wash=wg.createLinearGradient(0,0,250,250);
      wash.addColorStop(0,'#efd9b6');wash.addColorStop(.5,'#d5ae80');wash.addColorStop(1,'#ebcba0');wg.fillStyle=wash;wg.fillRect(0,0,250,250);
      // 木纹沿桌板延伸，细纹与节疤表达材质；四周浅暗边形成木板倒角。
      for(var line=0;line<36;line+=1){wg.strokeStyle=line%3?'rgba(126,78,39,.13)':'rgba(255,238,205,.35)';wg.lineWidth=line%4?1:2;wg.beginPath();wg.moveTo(0,line*7);wg.bezierCurveTo(80,line*7-7,160,line*7+9,250,line*7+2);wg.stroke();}
      wg.strokeStyle='rgba(121,77,41,.2)';wg.lineWidth=3;wg.strokeRect(2,2,246,246);grain(wg,250,250,700);replace(3,wood);
      var label=canvas(250),lg=label.getContext('2d');
      if(floor===2){
        replace(0,art['bakery-front']);replace(1,art['lace-chair']);replace(2,art['tea-set']);replace(5,art.basket);
        lg.fillStyle='#a7835c';lg.fillRect(8,8,234,234);lg.fillStyle='#394d47';lg.fillRect(20,20,210,210);lg.fillStyle='#fff0d7';lg.textAlign='center';lg.font='italic 32px serif';lg.fillText('Pâtisserie',125,80);lg.font='23px serif';lg.fillText('Croissant',125,130);lg.fillText('Tea & Cake',125,172);replace(9,label);
      }else{
        replace(0,art['window-box']);replace(2,art['flower-vase']);
        lg.strokeStyle='#a78a5e';lg.lineWidth=3;lg.beginPath();lg.moveTo(0,40);lg.quadraticCurveTo(125,180,250,40);lg.stroke();
        lg.fillStyle='#ffe3a0';lg.font='45px serif';lg.textAlign='center';[30,78,125,172,220].forEach(function(x,n){lg.fillText('★',x,90+Math.sin(n*Math.PI/4)*65);});replace(9,label);
      }
      atlases[floor]=sheet;return sheet;
    }
    return { atlas:c,images:images,art:art,themeAtlas:themeAtlas };

  }
  // 外墙、街道、门牌和窗灯共用 1024² 图集；只有配色、文字或天气改变时重新上传。
  function exterior(state, assets){
    var c=canvas(1024),g=c.getContext('2d'),e=state.house.exterior,night=state.mood==='night'||state.mood==='rain';
    function tile(n,paint){g.save();g.translate(n%4*256+3,Math.floor(n/4)*256+3);paint(g);g.restore();}
    tile(0,function(ctx){ctx.fillStyle=Model.EXTERIOR.paint[e.paint][1];ctx.fillRect(0,0,250,250);grain(ctx,250,250,1800);ctx.strokeStyle=e.paint===1?'#f1cfb0':'rgba(255,255,255,0.1333)';ctx.lineWidth=2;for(var y=0;y<250;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(250,y);ctx.stroke();for(var x=y%50?25:0;x<250;x+=50){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+25);ctx.stroke();}}});
    tile(1,function(ctx){ctx.fillStyle=Model.EXTERIOR.roof[e.roof][1];ctx.fillRect(0,0,250,250);ctx.strokeStyle='rgba(255,255,255,0.1882)';for(var y=0;y<250;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(250,y);ctx.stroke();}grain(ctx,250,250,1000);});
    tile(2,function(ctx){ctx.fillStyle='#f9ead2';ctx.fillRect(0,0,250,250);ctx.fillStyle=Model.EXTERIOR.awning[e.awning][1];for(var x=0;x<250;x+=50)ctx.fillRect(x,0,25,250);});
    tile(3,function(ctx){ctx.fillStyle='#d7bf9c';ctx.fillRect(0,0,250,250);ctx.fillStyle=Model.EXTERIOR.door[e.door][1];ctx.beginPath();ctx.moveTo(20,250);ctx.lineTo(20,100);ctx.bezierCurveTo(20,-10,230,-10,230,100);ctx.lineTo(230,250);ctx.fill();ctx.strokeStyle='#72533d';ctx.lineWidth=4;ctx.strokeRect(40,125,170,108);if(e.door===1){ctx.fillStyle=night?'#edc77e':'#91aeb0';ctx.fillRect(43,56,164,113);ctx.fillStyle='#e5c9a3';ctx.fillRect(121,56,8,113);ctx.fillRect(43,106,164,8);}if(e.door===2){ctx.beginPath();ctx.moveTo(125,10);ctx.lineTo(125,250);ctx.stroke();}ctx.fillStyle='#f9d282';ctx.beginPath();ctx.arc(190,163,7,0,6.29);ctx.fill();});
    tile(4,function(ctx){ctx.fillStyle='#72513d';ctx.fillRect(0,0,250,250);ctx.fillStyle='#f9e9cd';ctx.fillRect(5,5,240,240);ctx.fillStyle='#795b43';ctx.textAlign='center';ctx.textBaseline='middle';ctx.scale(1,4);ctx.font='bold '+Math.min(36,220/Math.max(1,Array.from(state.house.name).length))+'px sans-serif';ctx.fillText(state.house.name,125,31.25,225);});
    tile(5,function(ctx){ctx.fillStyle='#b8ada0';ctx.fillRect(0,0,250,250);for(var y=0;y<250;y+=50)for(var x=(y%100?-25:0);x<250;x+=83){ctx.fillStyle=(x+y)%3?'#cfc3ae':'#ded0b8';ctx.fillRect(x+2,y+2,79,46);}grain(ctx,250,250,1500);});
    tile(6,function(ctx){ctx.fillStyle='#d9c2a7';ctx.fillRect(0,0,250,250);for(var y=25;y<220;y+=85)for(var x=30;x<240;x+=95){ctx.fillStyle=night?'#efc780':'#799393';ctx.fillRect(x,y,60,65);ctx.strokeStyle='#f1ddbd';ctx.lineWidth=7;ctx.strokeRect(x,y,60,65);ctx.fillStyle='#d9c2a7';ctx.fillRect(x+27,y,6,65);}});
    // 招牌在建筑上约为四比一，纵向预补偿后汉字保持正常比例，副标题说明当前营业状态。
    tile(7,function(ctx){ctx.fillStyle='#8d6849';ctx.fillRect(0,0,250,250);ctx.fillStyle='#526855';ctx.fillRect(5,14,240,222);ctx.fillStyle='#fff0ce';ctx.textAlign='center';ctx.scale(1,4);ctx.font='bold 29px sans-serif';ctx.fillText('街角万事屋',125,29);ctx.font='13px sans-serif';ctx.fillText('筹备中',125,49);});
    [8,9].forEach(function(n){tile(n,function(ctx){var grad=ctx.createLinearGradient(0,0,0,250);grad.addColorStop(0,n===8?'#f6d483':night?'#2d3c50':'#91b2b8');grad.addColorStop(1,n===8?'#b77b44':'#586e69');ctx.fillStyle=grad;ctx.fillRect(0,0,250,250);ctx.fillStyle='#e0c59a';ctx.fillRect(0,0,250,9);ctx.fillRect(0,241,250,9);ctx.fillRect(0,0,9,250);ctx.fillRect(241,0,9,250);ctx.fillRect(122,0,6,250);ctx.fillRect(0,120,250,6);});});
    tile(10,function(ctx){ctx.fillStyle='#ba8b59';ctx.fillRect(0,0,250,250);ctx.fillStyle='#d5b380';ctx.fillRect(110,0,30,250);ctx.strokeStyle='#865f3e';ctx.lineWidth=5;ctx.strokeRect(3,3,244,244);ctx.fillStyle='#624b37';ctx.textAlign='center';ctx.font='26px sans-serif';ctx.fillText('搬家第 1 天',125,100);ctx.fillText('轻点拆箱',125,170);});
    [assets.art['window-box'],assets.art['porch-mailbox'],assets.art.cat].forEach(function(im,n){tile(11+n,function(ctx){ctx.drawImage(im,0,0,250,250);});});
    // 玻璃只留低对比的边缘高光，雨痕由渲染器单独叠加，不把粗白线烘焙在贴图上。
    tile(14,function(ctx){var sheen=ctx.createLinearGradient(0,0,250,250);sheen.addColorStop(0,'rgba(224,243,240,.32)');sheen.addColorStop(.35,'rgba(196,220,219,.09)');sheen.addColorStop(1,'rgba(238,249,247,.22)');ctx.fillStyle=sheen;ctx.fillRect(0,0,250,250);ctx.strokeStyle='rgba(255,255,255,.32)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(12,15);ctx.lineTo(12,205);ctx.stroke();});
    tile(15,function(ctx){ctx.fillStyle='#ddc4a0';ctx.fillRect(0,0,250,250);grain(ctx,250,250,1600);});return c;
  }
  // 托盘缩略图用白色轮廓扩张表现贴纸边；房内图集保持原始透明轮廓。
  function thumbnail(atlas, tile) {
    var c = canvas(104), g = c.getContext('2d'), raw = canvas(88), r = raw.getContext('2d');
    r.drawImage(atlas, tile % 4 * 256, Math.floor(tile / 4) * 256, 256, 256, 0, 0, 88, 88);
    var white = canvas(88), w = white.getContext('2d'); w.drawImage(raw, 0, 0); w.globalCompositeOperation = 'source-in'; w.fillStyle = '#fffdfa'; w.fillRect(0, 0, 88, 88);
    for (var a = 0; a < 16; a += 1) g.drawImage(white, 8 + Math.cos(a * Math.PI / 8) * 4, 8 + Math.sin(a * Math.PI / 8) * 4);
    g.drawImage(raw, 8, 8); return c.toDataURL('image/png');
  }
  app.HD2DTextures = { canvas: canvas, wall: wall, floor: floor, outdoors: outdoors, skyPalette: skyPalette, prepare: prepare, exterior: exterior, thumbnail: thumbnail };
}());
