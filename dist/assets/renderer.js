(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var VIRTUAL_W = 600;
  var VIRTUAL_H = 540;
  var INK = '#634A38';
  var WHITE_EDGE = '#FFFDF9';

  var spriteCache = {};
  var thumbCache = {};
  var customSpriteCache = {};

  function roundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function fillStroke(ctx, fill, stroke, lw) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function drawCuteFace(ctx, x, y, scale, blushColor) {
    var s = scale || 1;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x - 6 * s, y, 1.8 * s, 0, Math.PI * 2);
    ctx.arc(x + 6 * s, y, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = blushColor || 'rgba(232, 138, 150, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x - 10 * s, y + 3 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 10 * s, y + 3 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x - 1.8 * s, y + 2 * s, 1.8 * s, 0, Math.PI);
    ctx.arc(x + 1.8 * s, y + 2 * s, 1.8 * s, 0, Math.PI);
    ctx.stroke();
  }

  function drawStickerArt(ctx, id) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    switch (id) {
      case 'cloud_bed': {
        // 木质床架与奶白软垫、草莓粉被子
        roundedRectPath(ctx, -46, -6, 92, 34, 8);
        fillStroke(ctx, '#D9B189', INK, 2.5);
        roundedRectPath(ctx, -44, -28, 88, 28, 12);
        fillStroke(ctx, '#FFF7EE', INK, 2.5);
        // 枕头
        roundedRectPath(ctx, -36, -24, 30, 16, 7);
        fillStroke(ctx, '#FBE2E6', INK, 2.2);
        roundedRectPath(ctx, 2, -24, 30, 16, 7);
        fillStroke(ctx, '#EBF4EC', INK, 2.2);
        // 被子
        roundedRectPath(ctx, -42, -6, 84, 30, 10);
        fillStroke(ctx, '#F5B8C2', INK, 2.5);
        ctx.fillStyle = '#FFFDF9';
        roundedRectPath(ctx, -42, -6, 84, 9, 4);
        fillStroke(ctx, '#FFFDF9', INK, 2.2);
        // 小星星点缀
        ctx.fillStyle = '#FFE4A3';
        ctx.beginPath();
        ctx.arc(-16, 12, 3.2, 0, Math.PI * 2);
        ctx.arc(14, 15, 2.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'plaid_rug': {
        ctx.save();
        ctx.scale(1, 0.56);
        roundedRectPath(ctx, -50, -42, 100, 84, 16);
        fillStroke(ctx, '#F8E3D9', INK, 3);
        ctx.clip();
        ctx.fillStyle = 'rgba(232, 138, 150, 0.34)';
        for (var rx = -50; rx <= 50; rx += 22) {
          ctx.fillRect(rx, -44, 10, 88);
        }
        for (var ry = -42; ry <= 42; ry += 20) {
          ctx.fillRect(-52, ry, 104, 9);
        }
        ctx.restore();
        break;
      }

      case 'oak_desk': {
        // 桌腿
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.fillStyle = '#C7966B';
        roundedRectPath(ctx, -38, 0, 9, 32, 3);
        fillStroke(ctx, '#C7966B', INK, 2.3);
        roundedRectPath(ctx, 29, 0, 9, 32, 3);
        fillStroke(ctx, '#C7966B', INK, 2.3);
        // 抽屉箱
        roundedRectPath(ctx, -40, -10, 80, 18, 5);
        fillStroke(ctx, '#E0B88F', INK, 2.5);
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 8);
        ctx.stroke();
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.arc(-20, -1, 2.5, 0, Math.PI * 2);
        ctx.arc(20, -1, 2.5, 0, Math.PI * 2);
        ctx.fill();
        // 桌面
        roundedRectPath(ctx, -46, -22, 92, 14, 6);
        fillStroke(ctx, '#ECCBA6', INK, 2.6);
        break;
      }

      case 'cream_vanity': {
        roundedRectPath(ctx, -20, -46, 40, 32, 18);
        fillStroke(ctx, '#E5F2F8', INK, 2.5);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-10, -34);
        ctx.lineTo(2, -40);
        ctx.stroke();
        roundedRectPath(ctx, -36, -14, 72, 12, 5);
        fillStroke(ctx, '#FFF5E8', INK, 2.5);
        roundedRectPath(ctx, -32, -2, 64, 14, 4);
        fillStroke(ctx, '#F5DEC4', INK, 2.4);
        roundedRectPath(ctx, -28, 12, 7, 24, 3);
        fillStroke(ctx, '#DFBA94', INK, 2.2);
        roundedRectPath(ctx, 21, 12, 7, 24, 3);
        fillStroke(ctx, '#DFBA94', INK, 2.2);
        // 桌面口红小瓶
        roundedRectPath(ctx, 14, -24, 7, 10, 2);
        fillStroke(ctx, '#E88A96', INK, 1.8);
        break;
      }

      case 'arch_mirror': {
        roundedRectPath(ctx, -24, -48, 48, 86, 24);
        fillStroke(ctx, '#E2BE96', INK, 2.6);
        roundedRectPath(ctx, -18, -42, 36, 74, 18);
        fillStroke(ctx, '#DFF0F8', INK, 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-10, -24);
        ctx.lineTo(8, -36);
        ctx.moveTo(-10, -10);
        ctx.lineTo(10, -24);
        ctx.stroke();
        break;
      }

      case 'sunset_lamp': {
        ctx.fillStyle = '#C99B72';
        ctx.beginPath();
        ctx.ellipse(0, 38, 18, 7, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#C99B72', INK, 2.4);
        ctx.beginPath();
        ctx.moveTo(0, 36);
        ctx.lineTo(0, -16);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        // 落日灯头
        ctx.beginPath();
        ctx.arc(0, -26, 17, 0, Math.PI * 2);
        fillStroke(ctx, '#FF9E6D', INK, 2.5);
        ctx.beginPath();
        ctx.arc(-3, -29, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#FFE89E';
        ctx.fill();
        break;
      }

      case 'bear_lamp': {
        roundedRectPath(ctx, -18, 22, 36, 14, 6);
        fillStroke(ctx, '#E2BA8E', INK, 2.3);
        ctx.beginPath();
        ctx.arc(-16, -24, 9, 0, Math.PI * 2);
        ctx.arc(16, -24, 9, 0, Math.PI * 2);
        fillStroke(ctx, '#FFF4DF', INK, 2.4);
        ctx.beginPath();
        ctx.ellipse(0, -4, 24, 26, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFF8EB', INK, 2.6);
        drawCuteFace(ctx, 0, -6, 1, 'rgba(244, 152, 162, 0.65)');
        break;
      }

      case 'star_garland': {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-44, -18);
        ctx.quadraticCurveTo(0, 8, 44, -18);
        ctx.stroke();
        var xs = [-32, -11, 11, 32];
        var ys = [-10, -5, -5, -10];
        for (var i = 0; i < xs.length; i += 1) {
          ctx.beginPath();
          ctx.arc(xs[i], ys[i] + 5, 7, 0, Math.PI * 2);
          fillStroke(ctx, '#FFE38E', INK, 2);
        }
        break;
      }

      case 'scent_candle': {
        roundedRectPath(ctx, -16, -8, 32, 34, 6);
        fillStroke(ctx, '#FBE2E6', INK, 2.4);
        roundedRectPath(ctx, -16, -12, 32, 8, 4);
        fillStroke(ctx, '#FFFDF9', INK, 2.2);
        // 火焰
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.quadraticCurveTo(9, -20, 0, -14);
        ctx.quadraticCurveTo(-9, -20, 0, -32);
        fillStroke(ctx, '#FFBE55', INK, 2);
        break;
      }

      case 'monstera': {
        // 陶土花盆
        ctx.beginPath();
        ctx.moveTo(-18, 6);
        ctx.lineTo(18, 6);
        ctx.lineTo(14, 34);
        ctx.lineTo(-14, 34);
        ctx.closePath();
        fillStroke(ctx, '#E29E7A', INK, 2.4);
        roundedRectPath(ctx, -21, 0, 42, 8, 4);
        fillStroke(ctx, '#EBB08E', INK, 2.4);
        // 叶片
        var leaves = [
          { x: -16, y: -18, r: -0.5, c: '#7AB486' },
          { x: 16, y: -16, r: 0.5, c: '#8BC296' },
          { x: 0, y: -28, r: 0, c: '#6AA476' }
        ];
        for (var l = 0; l < leaves.length; l += 1) {
          ctx.save();
          ctx.translate(leaves[l].x, leaves[l].y);
          ctx.rotate(leaves[l].r);
          ctx.beginPath();
          ctx.ellipse(0, 0, 14, 18, 0, 0, Math.PI * 2);
          fillStroke(ctx, leaves[l].c, INK, 2.3);
          ctx.restore();
        }
        break;
      }

      case 'strawberry_cake': {
        ctx.beginPath();
        ctx.ellipse(0, 22, 30, 9, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF9', INK, 2.3);
        roundedRectPath(ctx, -22, -6, 44, 26, 7);
        fillStroke(ctx, '#FCE8CE', INK, 2.4);
        roundedRectPath(ctx, -23, -10, 46, 12, 6);
        fillStroke(ctx, '#FFFDF9', INK, 2.2);
        // 草莓
        var sbs = [-10, 0, 10];
        for (var s = 0; s < sbs.length; s += 1) {
          ctx.beginPath();
          ctx.arc(sbs[s], -14, 5.5, 0, Math.PI * 2);
          fillStroke(ctx, '#EE6F82', INK, 2);
        }
        break;
      }

      case 'matcha_latte': {
        roundedRectPath(ctx, -16, -16, 32, 44, 8);
        fillStroke(ctx, '#EBF6ED', INK, 2.4);
        roundedRectPath(ctx, -14, 0, 28, 26, 6);
        fillStroke(ctx, '#8AC194', INK, 1.8);
        roundedRectPath(ctx, -14, -14, 28, 16, 5);
        fillStroke(ctx, '#FFFDF9', INK, 1.6);
        // 吸管
        ctx.beginPath();
        ctx.moveTo(4, -12);
        ctx.lineTo(14, -34);
        ctx.strokeStyle = '#E88A96';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      }

      case 'flower_vase': {
        ctx.beginPath();
        ctx.ellipse(0, 16, 16, 18, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#DDF0F6', INK, 2.3);
        roundedRectPath(ctx, -8, -4, 16, 10, 4);
        fillStroke(ctx, '#EBF7FB', INK, 2.2);
        // 花枝与干花
        ctx.strokeStyle = '#7AA882';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.lineTo(-12, -24);
        ctx.moveTo(4, -2);
        ctx.lineTo(12, -22);
        ctx.moveTo(0, -2);
        ctx.lineTo(0, -30);
        ctx.stroke();
        var fls = [[-12, -25, '#F4A9B8'], [12, -23, '#FFE099'], [0, -31, '#F9C3CE']];
        for (var f = 0; f < fls.length; f += 1) {
          ctx.beginPath();
          ctx.arc(fls[f][0], fls[f][1], 7, 0, Math.PI * 2);
          fillStroke(ctx, fls[f][2], INK, 2);
        }
        break;
      }

      case 'oil_painting': {
        roundedRectPath(ctx, -28, -32, 56, 64, 6);
        fillStroke(ctx, '#DFB57C', INK, 2.6);
        roundedRectPath(ctx, -20, -24, 40, 48, 3);
        fillStroke(ctx, '#FBE6DC', INK, 2);
        // 山丘夕阳小画
        ctx.beginPath();
        ctx.arc(6, -8, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#F7A28E';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-19, 23);
        ctx.quadraticCurveTo(0, 2, 19, 23);
        ctx.closePath();
        ctx.fillStyle = '#8DB596';
        ctx.fill();
        break;
      }

      case 'journal_stack': {
        roundedRectPath(ctx, -28, 8, 56, 14, 4);
        fillStroke(ctx, '#A5C9B0', INK, 2.3);
        roundedRectPath(ctx, -24, -6, 48, 14, 4);
        fillStroke(ctx, '#F5C1C8', INK, 2.3);
        roundedRectPath(ctx, -20, -20, 40, 14, 4);
        fillStroke(ctx, '#FCE7AE', INK, 2.3);
        break;
      }

      case 'cloud_pillow': {
        ctx.beginPath();
        ctx.arc(-16, 4, 16, 0, Math.PI * 2);
        ctx.arc(16, 4, 16, 0, Math.PI * 2);
        ctx.arc(0, -8, 18, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF9', INK, 2.5);
        drawCuteFace(ctx, 0, 2, 0.9, 'rgba(232,138,150,0.5)');
        break;
      }

      case 'ribbon_slippers': {
        for (var idx = -1; idx <= 1; idx += 2) {
          ctx.save();
          ctx.translate(idx * 15, idx === -1 ? -2 : 4);
          ctx.rotate(idx * 0.14);
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 22, 0, 0, Math.PI * 2);
          fillStroke(ctx, '#FBE1E6', INK, 2.3);
          // 蝴蝶结
          ctx.beginPath();
          ctx.ellipse(-5, -4, 5, 3.5, -0.3, 0, Math.PI * 2);
          ctx.ellipse(5, -4, 5, 3.5, 0.3, 0, Math.PI * 2);
          fillStroke(ctx, '#E88A96', INK, 1.8);
          ctx.restore();
        }
        break;
      }

      case 'orange_cat': {
        ctx.beginPath();
        ctx.moveTo(-18, -14);
        ctx.lineTo(-22, -32);
        ctx.lineTo(-6, -22);
        ctx.closePath();
        fillStroke(ctx, '#F7BE7C', INK, 2.3);
        ctx.beginPath();
        ctx.moveTo(18, -14);
        ctx.lineTo(22, -32);
        ctx.lineTo(6, -22);
        ctx.closePath();
        fillStroke(ctx, '#F7BE7C', INK, 2.3);
        ctx.beginPath();
        ctx.ellipse(0, 4, 25, 22, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FAD19C', INK, 2.5);
        // 尾巴
        ctx.beginPath();
        ctx.moveTo(22, 16);
        ctx.quadraticCurveTo(38, 10, 32, -4);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#F7BE7C';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        drawCuteFace(ctx, 0, 0, 1, 'rgba(232,138,150,0.6)');
        break;
      }

      case 'ragdoll_cat': {
        // 卧姿布偶猫（隐藏款）
        ctx.beginPath();
        ctx.ellipse(4, 14, 30, 16, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF9', INK, 2.5);
        // 蓝眼睛和重点色耳朵
        ctx.beginPath();
        ctx.moveTo(-24, -8);
        ctx.lineTo(-26, -26);
        ctx.lineTo(-10, -18);
        ctx.closePath();
        fillStroke(ctx, '#9D8375', INK, 2.2);
        ctx.beginPath();
        ctx.moveTo(4, -8);
        ctx.lineTo(6, -26);
        ctx.lineTo(-8, -18);
        ctx.closePath();
        fillStroke(ctx, '#9D8375', INK, 2.2);
        ctx.beginPath();
        ctx.ellipse(-10, -2, 20, 17, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF9', INK, 2.5);
        ctx.fillStyle = '#6FB7E8';
        ctx.beginPath();
        ctx.arc(-16, -3, 2.6, 0, Math.PI * 2);
        ctx.arc(-4, -3, 2.6, 0, Math.PI * 2);
        ctx.fill();
        // 粉色小项圈
        ctx.beginPath();
        ctx.arc(-10, 14, 4, 0, Math.PI * 2);
        fillStroke(ctx, '#FFE084', INK, 1.8);
        break;
      }

      case 'vinyl_player': {
        roundedRectPath(ctx, -36, -22, 72, 48, 10);
        fillStroke(ctx, '#EBB6B8', INK, 2.6);
        // 黑胶唱片
        ctx.beginPath();
        ctx.arc(-6, 2, 20, 0, Math.PI * 2);
        fillStroke(ctx, '#473D39', INK, 2.2);
        ctx.beginPath();
        ctx.arc(-6, 2, 7, 0, Math.PI * 2);
        fillStroke(ctx, '#FFE29A', INK, 1.8);
        // 唱针
        ctx.strokeStyle = '#FFFDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(24, -12);
        ctx.lineTo(14, 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(24, -12, 5, 0, Math.PI * 2);
        fillStroke(ctx, '#D4AF6A', INK, 2);
        break;
      }

      case 'bakery_counter': {
        roundedRectPath(ctx, -46, -2, 92, 34, 8);
        fillStroke(ctx, '#D8A97C', INK, 2.5);
        roundedRectPath(ctx, -44, -34, 88, 34, 8);
        fillStroke(ctx, '#E5F4FA', INK, 2.4);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-42, -16);
        ctx.lineTo(42, -16);
        ctx.stroke();
        // 陈列小面包
        ctx.fillStyle = '#F5BA78';
        ctx.beginPath();
        ctx.arc(-22, -21, 7, Math.PI, 0);
        ctx.arc(0, -21, 7, Math.PI, 0);
        ctx.arc(22, -21, 7, Math.PI, 0);
        ctx.fill();
        break;
      }

      case 'cream_table': {
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 34);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 34, 18, 7, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFF3E4', INK, 2.4);
        ctx.beginPath();
        ctx.ellipse(0, -12, 40, 18, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2.6);
        break;
      }

      case 'lace_chair': {
        roundedRectPath(ctx, -18, -36, 36, 32, 16);
        fillStroke(ctx, '#FBE2E6', INK, 2.4);
        roundedRectPath(ctx, -20, -6, 40, 10, 5);
        fillStroke(ctx, '#FFF8EE', INK, 2.4);
        roundedRectPath(ctx, -16, 4, 6, 26, 2);
        fillStroke(ctx, '#D6AA7E', INK, 2.2);
        roundedRectPath(ctx, 10, 4, 6, 26, 2);
        fillStroke(ctx, '#D6AA7E', INK, 2.2);
        break;
      }

      case 'flower_cart': {
        roundedRectPath(ctx, -34, -8, 68, 28, 8);
        fillStroke(ctx, '#A5CEB0', INK, 2.5);
        // 顶棚
        ctx.beginPath();
        ctx.moveTo(-38, -22);
        ctx.lineTo(38, -22);
        ctx.lineTo(32, -36);
        ctx.lineTo(-32, -36);
        ctx.closePath();
        fillStroke(ctx, '#F7BAC4', INK, 2.4);
        ctx.beginPath();
        ctx.arc(-20, 24, 10, 0, Math.PI * 2);
        ctx.arc(20, 24, 10, 0, Math.PI * 2);
        fillStroke(ctx, '#FFE0A3', INK, 2.3);
        break;
      }

      case 'espresso_machine': {
        roundedRectPath(ctx, -28, -28, 56, 56, 10);
        fillStroke(ctx, '#FCE3CE', INK, 2.5);
        roundedRectPath(ctx, -20, -10, 40, 32, 6);
        fillStroke(ctx, '#7B6353', INK, 2);
        // 咖啡杯
        roundedRectPath(ctx, -10, 6, 20, 14, 4);
        fillStroke(ctx, '#FFFDF8', INK, 2);
        // 压力表
        ctx.beginPath();
        ctx.arc(0, -19, 6, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2);
        break;
      }

      case 'croissant_basket': {
        ctx.beginPath();
        ctx.ellipse(0, 14, 30, 14, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#D9A773', INK, 2.4);
        ctx.beginPath();
        ctx.ellipse(-10, -2, 16, 10, -0.3, 0, Math.PI * 2);
        fillStroke(ctx, '#F4BE76', INK, 2.3);
        ctx.beginPath();
        ctx.ellipse(12, 0, 15, 9, 0.3, 0, Math.PI * 2);
        fillStroke(ctx, '#ECA95A', INK, 2.3);
        break;
      }

      case 'mille_crepe': {
        ctx.beginPath();
        ctx.ellipse(0, 20, 26, 8, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2.2);
        ctx.beginPath();
        ctx.moveTo(-22, 16);
        ctx.lineTo(22, 16);
        ctx.lineTo(18, -10);
        ctx.lineTo(-18, -10);
        ctx.closePath();
        fillStroke(ctx, '#FBE2B4', INK, 2.4);
        ctx.beginPath();
        ctx.arc(0, -15, 6, 0, Math.PI * 2);
        fillStroke(ctx, '#E86A7D', INK, 2);
        break;
      }

      case 'caramel_pudding': {
        ctx.beginPath();
        ctx.ellipse(0, 20, 24, 8, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2.2);
        ctx.beginPath();
        ctx.moveTo(-18, 16);
        ctx.lineTo(18, 16);
        ctx.lineTo(13, -8);
        ctx.lineTo(-13, -8);
        ctx.closePath();
        fillStroke(ctx, '#FFE69D', INK, 2.4);
        roundedRectPath(ctx, -14, -12, 28, 9, 5);
        fillStroke(ctx, '#A6633C', INK, 2.2);
        break;
      }

      case 'menu_chalkboard': {
        roundedRectPath(ctx, -26, -34, 52, 62, 6);
        fillStroke(ctx, '#C89B6E', INK, 2.5);
        roundedRectPath(ctx, -20, -28, 40, 50, 3);
        fillStroke(ctx, '#4B5752', INK, 2);
        ctx.strokeStyle = '#FFF7DF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-12, -14);
        ctx.lineTo(12, -14);
        ctx.moveTo(-12, -2);
        ctx.lineTo(8, -2);
        ctx.moveTo(-12, 10);
        ctx.lineTo(10, 10);
        ctx.stroke();
        break;
      }

      case 'glass_dome': {
        roundedRectPath(ctx, -28, 14, 56, 10, 5);
        fillStroke(ctx, '#DFBA94', INK, 2.4);
        ctx.beginPath();
        ctx.arc(0, 14, 24, Math.PI, 0);
        fillStroke(ctx, 'rgba(220, 244, 252, 0.85)', INK, 2.3);
        ctx.beginPath();
        ctx.arc(0, -14, 5, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2);
        break;
      }

      case 'tea_set': {
        ctx.beginPath();
        ctx.ellipse(-6, 8, 18, 16, 0, 0, Math.PI * 2);
        fillStroke(ctx, '#FBE2E6', INK, 2.4);
        ctx.beginPath();
        ctx.arc(-6, -10, 5, 0, Math.PI * 2);
        fillStroke(ctx, '#FFFDF8', INK, 2);
        roundedRectPath(ctx, 14, 6, 16, 16, 5);
        fillStroke(ctx, '#FFFDF8', INK, 2.2);
        break;
      }

      case 'pendant_lamp': {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -40);
        ctx.lineTo(0, -14);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-24, 12);
        ctx.quadraticCurveTo(0, -24, 24, 12);
        ctx.closePath();
        fillStroke(ctx, '#FFE3A8', INK, 2.5);
        ctx.beginPath();
        ctx.arc(0, 15, 7, 0, Math.PI * 2);
        fillStroke(ctx, '#FFF9D2', INK, 2);
        break;
      }

      case 'neon_dessert_sign': {
        roundedRectPath(ctx, -40, -24, 80, 48, 14);
        fillStroke(ctx, '#473647', INK, 2.6);
        roundedRectPath(ctx, -33, -17, 66, 34, 10);
        ctx.strokeStyle = '#FF94B6';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#FFE499';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SWEET', 0, 1);
        break;
      }

      case 'toast_bear': {
        ctx.beginPath();
        ctx.arc(-18, -22, 10, 0, Math.PI * 2);
        ctx.arc(18, -22, 10, 0, Math.PI * 2);
        fillStroke(ctx, '#D49A62', INK, 2.4);
        roundedRectPath(ctx, -26, -20, 52, 48, 14);
        fillStroke(ctx, '#E5B27B', INK, 2.5);
        roundedRectPath(ctx, -20, -13, 40, 35, 10);
        fillStroke(ctx, '#FBEAD1', INK, 1.8);
        drawCuteFace(ctx, 0, 2, 1, 'rgba(232,138,150,0.65)');
        break;
      }

      default: {
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        fillStroke(ctx, '#FDECEF', INK, 2.4);
        break;
      }
    }

    ctx.restore();
  }

  function buildDieCutSprite(artCanvas, isHolo) {
    var w = artCanvas.width;
    var h = artCanvas.height;
    var sil = document.createElement('canvas');
    sil.width = w;
    sil.height = h;
    var sctx = sil.getContext('2d');
    sctx.drawImage(artCanvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = WHITE_EDGE;
    sctx.fillRect(0, 0, w, h);

    var out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    var octx = out.getContext('2d');
    var radius = 5.5;
    var steps = 16;
    for (var i = 0; i < steps; i += 1) {
      var ang = (Math.PI * 2 * i) / steps;
      octx.drawImage(sil, Math.cos(ang) * radius, Math.sin(ang) * radius);
    }
    octx.drawImage(artCanvas, 0, 0);

    if (isHolo) {
      octx.save();
      octx.globalCompositeOperation = 'source-atop';
      var grad = octx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(255, 180, 220, 0.24)');
      grad.addColorStop(0.5, 'rgba(170, 225, 255, 0.24)');
      grad.addColorStop(1, 'rgba(255, 238, 160, 0.24)');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, w, h);
      octx.restore();
    }
    return out;
  }

  function getStickerSprite(id, customPhotos) {
    if (customPhotos && customPhotos[id]) {
      if (customSpriteCache[id]) return customSpriteCache[id];
      return null;
    }
    if (spriteCache[id]) return spriteCache[id];

    var Catalog = window.StickerRoom.Catalog;
    var meta = Catalog ? Catalog.getStickerById(id) : null;
    var size = 144;
    var art = document.createElement('canvas');
    art.width = size;
    art.height = size;
    var actx = art.getContext('2d');
    actx.translate(size / 2, size / 2);
    drawStickerArt(actx, id);

    var sprite = buildDieCutSprite(art, meta && meta.rarity === 'holo');
    spriteCache[id] = sprite;
    return sprite;
  }

  function warmCustomSprite(id, dataUrl, onReady) {
    if (customSpriteCache[id]) {
      if (onReady) onReady();
      return;
    }
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = 144;
      c.height = 160;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 144, 160);
      customSpriteCache[id] = c;
      thumbCache[id] = dataUrl;
      if (onReady) onReady();
    };
    img.src = dataUrl;
  }

  function getStickerThumb(id, customPhotos) {
    if (customPhotos && customPhotos[id]) {
      return customPhotos[id];
    }
    if (thumbCache[id]) return thumbCache[id];
    var sprite = getStickerSprite(id);
    if (!sprite) return '';
    thumbCache[id] = sprite.toDataURL('image/png');
    return thumbCache[id];
  }

  function createPhotoStickerData(file, callback) {
    if (!file) {
      callback(null);
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement('canvas');
        c.width = 144;
        c.height = 160;
        var ctx = c.getContext('2d');
        // 拍立得白边相框
        roundedRectPath(ctx, 10, 16, 124, 136, 10);
        fillStroke(ctx, '#FFFDF9', INK, 2.5);
        // 居中裁剪照片
        var side = Math.min(img.width, img.height);
        var sx = (img.width - side) / 2;
        var sy = (img.height - side) / 2;
        ctx.save();
        roundedRectPath(ctx, 20, 26, 104, 100, 4);
        ctx.clip();
        ctx.drawImage(img, sx, sy, side, side, 20, 26, 104, 100);
        ctx.restore();
        ctx.strokeStyle = '#E8DAC8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(20, 26, 104, 100);
        // 顶部小胶带
        ctx.save();
        ctx.translate(72, 16);
        ctx.rotate(-0.08);
        roundedRectPath(ctx, -20, -8, 40, 14, 3);
        fillStroke(ctx, 'rgba(232, 138, 150, 0.78)', INK, 1.8);
        ctx.restore();
        var dataUrl = c.toDataURL('image/jpeg', 0.86);
        callback(dataUrl);
      } catch (err) {
        callback(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      callback(null);
    };
    img.src = url;
  }

  function getMoodPalette(mood) {
    if (mood === 'sunset') {
      return {
        skyTop: '#F6A9A9',
        skyBot: '#FCE2AE',
        sunColor: 'rgba(255, 198, 146, 0.34)',
        tint: 'rgba(235, 140, 115, 0.14)',
        beam: 'rgba(255, 206, 140, 0.24)'
      };
    }
    if (mood === 'rain') {
      return {
        skyTop: '#6C849E',
        skyBot: '#A8BDCE',
        sunColor: 'rgba(180, 210, 232, 0.2)',
        tint: 'rgba(56, 78, 104, 0.26)',
        beam: 'rgba(175, 208, 235, 0.12)'
      };
    }
    if (mood === 'night') {
      return {
        skyTop: '#2E3454',
        skyBot: '#535B82',
        sunColor: 'rgba(255, 238, 175, 0.18)',
        tint: 'rgba(28, 32, 62, 0.42)',
        beam: 'rgba(185, 196, 245, 0.1)'
      };
    }
    return {
      skyTop: '#9CD4F2',
      skyBot: '#E8F7FF',
      sunColor: 'rgba(255, 248, 210, 0.45)',
      tint: 'rgba(255, 250, 238, 0.02)',
      beam: 'rgba(255, 242, 185, 0.22)'
    };
  }

  function drawIsoRoom(ctx, roomId, mood, timeSec, snapAnchors, showSnapGuide) {
    var pal = getMoodPalette(mood);
    var isBakery = roomId === 'rainy_bakery';

    // 立体顶点：顶(300,66), 左(72,190), 中后(300,316), 右(528,190) 等
    var topBack = { x: 300, y: 66 };
    var leftTop = { x: 74, y: 186 };
    var rightTop = { x: 526, y: 186 };
    var midBack = { x: 300, y: 288 };
    var leftFloor = { x: 74, y: 392 };
    var rightFloor = { x: 526, y: 392 };
    var frontFloor = { x: 300, y: 496 };

    // 底部柔和阴影
    ctx.save();
    ctx.fillStyle = 'rgba(110, 82, 58, 0.12)';
    ctx.beginPath();
    ctx.ellipse(300, 488, 214, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 左墙
    ctx.beginPath();
    ctx.moveTo(leftTop.x, leftTop.y);
    ctx.lineTo(topBack.x, topBack.y);
    ctx.lineTo(midBack.x, midBack.y);
    ctx.lineTo(leftFloor.x, leftFloor.y);
    ctx.closePath();
    ctx.fillStyle = isBakery ? '#F6E8D8' : '#FBF2E6';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 左墙竖条纹 / 墙裙
    ctx.save();
    ctx.clip();
    ctx.fillStyle = isBakery ? 'rgba(218, 178, 140, 0.2)' : 'rgba(235, 210, 182, 0.22)';
    for (var lx = 86; lx < 300; lx += 24) {
      ctx.fillRect(lx, 60, 8, 340);
    }
    // 墙裙
    ctx.beginPath();
    ctx.moveTo(leftFloor.x, leftFloor.y - 68);
    ctx.lineTo(midBack.x, midBack.y - 68);
    ctx.lineTo(midBack.x, midBack.y);
    ctx.lineTo(leftFloor.x, leftFloor.y);
    ctx.closePath();
    ctx.fillStyle = isBakery ? '#DEC0A3' : '#EFE0CE';
    ctx.fill();
    ctx.strokeStyle = 'rgba(99, 74, 56, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 右墙
    ctx.beginPath();
    ctx.moveTo(topBack.x, topBack.y);
    ctx.lineTo(rightTop.x, rightTop.y);
    ctx.lineTo(rightFloor.x, rightFloor.y);
    ctx.lineTo(midBack.x, midBack.y);
    ctx.closePath();
    ctx.fillStyle = isBakery ? '#EFE0CF' : '#F4E8D9';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(midBack.x, midBack.y - 68);
    ctx.lineTo(rightFloor.x, rightFloor.y - 68);
    ctx.lineTo(rightFloor.x, rightFloor.y);
    ctx.lineTo(midBack.x, midBack.y);
    ctx.closePath();
    ctx.fillStyle = isBakery ? '#D4B395' : '#E7D5C1';
    ctx.fill();
    ctx.restore();

    // 地板菱形
    ctx.beginPath();
    ctx.moveTo(midBack.x, midBack.y);
    ctx.lineTo(rightFloor.x, rightFloor.y);
    ctx.lineTo(frontFloor.x, frontFloor.y);
    ctx.lineTo(leftFloor.x, leftFloor.y);
    ctx.closePath();
    ctx.fillStyle = isBakery ? '#F8EBDC' : '#E9C9A5';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 地板纹理
    ctx.save();
    ctx.clip();
    if (isBakery) {
      ctx.strokeStyle = 'rgba(176, 134, 96, 0.28)';
      ctx.lineWidth = 1.5;
      for (var t = -10; t <= 12; t += 1) {
        var off = t * 28;
        ctx.beginPath();
        ctx.moveTo(100 + off, 260);
        ctx.lineTo(360 + off, 520);
        ctx.moveTo(500 - off, 260);
        ctx.lineTo(240 - off, 520);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(160, 112, 70, 0.24)';
      ctx.lineWidth = 1.6;
      for (var w = -8; w <= 10; w += 1) {
        var wy = 288 + w * 22;
        ctx.beginPath();
        ctx.moveTo(74, wy);
        ctx.lineTo(526, wy + 104);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 剖面厚底边（立体手帐盒子感）
    ctx.beginPath();
    ctx.moveTo(leftFloor.x, leftFloor.y);
    ctx.lineTo(frontFloor.x, frontFloor.y);
    ctx.lineTo(frontFloor.x, frontFloor.y + 18);
    ctx.lineTo(leftFloor.x, leftFloor.y + 18);
    ctx.closePath();
    fillStroke(ctx, '#D4B28F', INK, 2.4);

    ctx.beginPath();
    ctx.moveTo(frontFloor.x, frontFloor.y);
    ctx.lineTo(rightFloor.x, rightFloor.y);
    ctx.lineTo(rightFloor.x, rightFloor.y + 18);
    ctx.lineTo(frontFloor.x, frontFloor.y + 18);
    ctx.closePath();
    fillStroke(ctx, '#C29B76', INK, 2.4);

    // 右墙拱形窗户（或面包房橱窗）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(356, 224);
    ctx.lineTo(356, 148);
    ctx.quadraticCurveTo(398, 108, 440, 168);
    ctx.lineTo(440, 264);
    ctx.closePath();
    var skyGrad = ctx.createLinearGradient(356, 120, 440, 264);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.clip();
    if (mood === 'night') {
      ctx.fillStyle = '#FFF5C4';
      ctx.beginPath();
      ctx.arc(410, 166, 10, 0, Math.PI * 2);
      ctx.fill();
      var twinkle = 0.55 + 0.45 * Math.sin(timeSec * 2.4);
      ctx.fillStyle = 'rgba(255, 250, 220, ' + twinkle.toFixed(2) + ')';
      ctx.fillRect(374, 152, 3, 3);
      ctx.fillRect(388, 178, 2.5, 2.5);
      ctx.fillRect(424, 198, 3, 3);
    } else if (mood === 'rain') {
      ctx.strokeStyle = 'rgba(235, 246, 255, 0.65)';
      ctx.lineWidth = 1.6;
      for (var r = 0; r < 14; r += 1) {
        var rxp = 360 + ((r * 19) % 76);
        var ryp = 130 + ((r * 29 + timeSec * 120) % 130);
        ctx.beginPath();
        ctx.moveTo(rxp, ryp);
        ctx.lineTo(rxp - 4, ryp + 12);
        ctx.stroke();
      }
    } else {
      // 软云朵
      ctx.fillStyle = 'rgba(255, 253, 248, 0.72)';
      ctx.beginPath();
      ctx.arc(386, 174, 10, 0, Math.PI * 2);
      ctx.arc(400, 176, 12, 0, Math.PI * 2);
      ctx.arc(416, 182, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 窗框十字
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(398, 134);
    ctx.lineTo(398, 244);
    ctx.moveTo(356, 192);
    ctx.lineTo(440, 232);
    ctx.stroke();

    if (isBakery) {
      // 面包房左墙小遮阳篷条纹装饰
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(116, 176);
      ctx.lineTo(246, 108);
      ctx.lineTo(256, 136);
      ctx.lineTo(126, 204);
      ctx.closePath();
      fillStroke(ctx, '#E88A96', INK, 2.2);
      ctx.clip();
      ctx.fillStyle = '#FFFDF8';
      for (var ax = 120; ax < 260; ax += 26) {
        ctx.beginPath();
        ctx.moveTo(ax, 100);
        ctx.lineTo(ax + 12, 100);
        ctx.lineTo(ax + 22, 220);
        ctx.lineTo(ax + 10, 220);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 窗外投射的斜光柱
    if (mood === 'afternoon' || mood === 'sunset') {
      ctx.save();
      ctx.fillStyle = pal.beam;
      ctx.beginPath();
      ctx.moveTo(356, 224);
      ctx.lineTo(440, 264);
      ctx.lineTo(308, 434);
      ctx.lineTo(192, 376);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 推荐轻吸附锚点虚线光圈
    if (showSnapGuide && snapAnchors && snapAnchors.length) {
      var pulse = 0.55 + 0.3 * Math.sin(timeSec * 3.5);
      for (var a = 0; a < snapAnchors.length; a += 1) {
        var anchor = snapAnchors[a];
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 138, 150, ' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.ellipse(anchor.x, anchor.y, 18, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function createController(canvas) {
    var ctx = canvas.getContext('2d');
    var transform = { scale: 1, ox: 0, oy: 0, cssW: 360, cssH: 360, dpr: 1 };
    var sparkParticles = [];
    var dustParticles = [];
    for (var d = 0; d < 14; d += 1) {
      dustParticles.push({
        x: 190 + Math.random() * 220,
        y: 160 + Math.random() * 230,
        r: 1.4 + Math.random() * 1.8,
        speed: 6 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2
      });
    }

    var stateRef = null;
    var rafId = 0;
    var lastTs = 0;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(200, Math.round(rect.width));
      var h = Math.max(200, Math.round(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      var scale = Math.min(w / VIRTUAL_W, h / VIRTUAL_H) * 0.96;
      transform = {
        scale: scale,
        ox: (w - VIRTUAL_W * scale) / 2,
        oy: (h - VIRTUAL_H * scale) / 2,
        cssW: w,
        cssH: h,
        dpr: dpr
      };
    }

    function screenToRoom(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var sx = clientX - rect.left;
      var sy = clientY - rect.top;
      return {
        x: (sx - transform.ox) / transform.scale,
        y: (sy - transform.oy) / transform.scale,
        inside: sx >= 0 && sx <= rect.width && sy >= 0 && sy <= rect.height
      };
    }

    function spawnBurst(rx, ry) {
      var colors = ['#FFE28A', '#F6A6B2', '#A8D8B5', '#FFFDF9'];
      for (var i = 0; i < 9; i += 1) {
        var ang = (Math.PI * 2 * i) / 9 + Math.random() * 0.3;
        var spd = 42 + Math.random() * 48;
        sparkParticles.push({
          x: rx,
          y: ry,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 15,
          life: 0.55,
          maxLife: 0.55,
          size: 3 + Math.random() * 3,
          color: colors[i % colors.length]
        });
      }
    }

    function drawSceneToContext(targetCtx, width, height, sceneState, timeSec, hideSelection) {
      var scale = Math.min(width / VIRTUAL_W, height / VIRTUAL_H) * 0.96;
      var ox = (width - VIRTUAL_W * scale) / 2;
      var oy = (height - VIRTUAL_H * scale) / 2;

      targetCtx.save();
      targetCtx.translate(ox, oy);
      targetCtx.scale(scale, scale);

      var Catalog = window.StickerRoom.Catalog;
      var room = Catalog.getRoomById(sceneState.roomId);
      var showGuide = !hideSelection && !!sceneState.isDragging && !!sceneState.snapEnabled;
      drawIsoRoom(targetCtx, room.id, sceneState.mood, timeSec, room.anchors, showGuide);

      var items = sceneState.placedItems || [];
      for (var i = 0; i < items.length; i += 1) {
        var item = items[i];
        var sprite = getStickerSprite(item.stickerId, sceneState.customPhotos);
        if (!sprite) continue;

        var s = item.scale || 1;
        var bounce = 1;
        if (item.popAnim && item.popAnim > 0) {
          bounce = 1 + Math.sin(item.popAnim * Math.PI) * 0.16;
        }
        var isDragged = !hideSelection && sceneState.draggingUid === item.uid;
        var drawScale = s * bounce * (isDragged ? 1.12 : 1);

        targetCtx.save();
        targetCtx.translate(item.x, item.y);
        if (isDragged) {
          targetCtx.fillStyle = 'rgba(90, 70, 54, 0.18)';
          targetCtx.beginPath();
          targetCtx.ellipse(0, 36 * s, 26 * s, 9 * s, 0, 0, Math.PI * 2);
          targetCtx.fill();
          targetCtx.translate(0, -10);
          targetCtx.rotate(sceneState.dragTilt || 0);
        } else {
          targetCtx.fillStyle = 'rgba(90, 70, 54, 0.12)';
          targetCtx.beginPath();
          targetCtx.ellipse(0, 26 * s, 24 * s, 8 * s, 0, 0, Math.PI * 2);
          targetCtx.fill();
        }
        if (item.flip) {
          targetCtx.scale(-1, 1);
        }
        targetCtx.scale(drawScale, drawScale);
        var w = sprite.width * 0.72;
        var h = sprite.height * 0.72;
        targetCtx.drawImage(sprite, -w / 2, -h / 2, w, h);
        targetCtx.restore();

        // 选中高亮框
        if (!hideSelection && sceneState.selectedUid === item.uid && !isDragged) {
          targetCtx.save();
          targetCtx.strokeStyle = '#E88A96';
          targetCtx.lineWidth = 2;
          targetCtx.setLineDash([5, 4]);
          var bw = 92 * s;
          var bh = 92 * s;
          targetCtx.strokeRect(item.x - bw / 2, item.y - bh / 2, bw, bh);
          targetCtx.restore();
        }
      }

      // 氛围遮罩与灯饰暖光晕
      var pal = getMoodPalette(sceneState.mood);
      if (sceneState.mood !== 'afternoon') {
        targetCtx.save();
        targetCtx.fillStyle = pal.tint;
        targetCtx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
        targetCtx.restore();
      }

      for (var j = 0; j < items.length; j += 1) {
        var lItem = items[j];
        var meta = Catalog.getStickerById(lItem.stickerId);
        if (meta && meta.isLight && lItem.lit) {
          targetCtx.save();
          targetCtx.globalCompositeOperation = 'lighter';
          var rad = (sceneState.mood === 'night' ? 128 : 88) * (lItem.scale || 1);
          var g = targetCtx.createRadialGradient(lItem.x, lItem.y - 8, 4, lItem.x, lItem.y - 8, rad);
          g.addColorStop(0, sceneState.mood === 'night' ? 'rgba(255, 224, 146, 0.62)' : 'rgba(255, 224, 156, 0.36)');
          g.addColorStop(0.5, 'rgba(255, 198, 120, 0.14)');
          g.addColorStop(1, 'rgba(255, 198, 120, 0)');
          targetCtx.fillStyle = g;
          targetCtx.beginPath();
          targetCtx.arc(lItem.x, lItem.y - 8, rad, 0, Math.PI * 2);
          targetCtx.fill();
          targetCtx.restore();
        }
      }

      // 光柱浮尘微粒（午后/黄昏）
      if (sceneState.mood === 'afternoon' || sceneState.mood === 'sunset') {
        for (var p = 0; p < dustParticles.length; p += 1) {
          var dp = dustParticles[p];
          var dx = dp.x + Math.sin(timeSec * 0.9 + dp.phase) * 10;
          var dy = dp.y - ((timeSec * dp.speed) % 45);
          targetCtx.fillStyle = 'rgba(255, 250, 220, 0.52)';
          targetCtx.beginPath();
          targetCtx.arc(dx, dy, dp.r, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }

      // 落位星光爆发粒子
      if (!hideSelection) {
        for (var k = 0; k < sparkParticles.length; k += 1) {
          var sp = sparkParticles[k];
          var alpha = Math.max(0, sp.life / sp.maxLife);
          targetCtx.save();
          targetCtx.globalAlpha = alpha;
          targetCtx.fillStyle = sp.color;
          targetCtx.beginPath();
          targetCtx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          targetCtx.fill();
          targetCtx.restore();
        }
      }

      targetCtx.restore();
    }

    function step(ts) {
      if (!stateRef) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      var timeSec = ts / 1000;

      var items = stateRef.placedItems || [];
      for (var i = 0; i < items.length; i += 1) {
        if (items[i].popAnim && items[i].popAnim > 0) {
          items[i].popAnim = Math.max(0, items[i].popAnim - dt * 3.2);
        }
      }
      for (var k = sparkParticles.length - 1; k >= 0; k -= 1) {
        var sp = sparkParticles[k];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 80 * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          sparkParticles.splice(k, 1);
        }
      }

      ctx.save();
      ctx.setTransform(transform.dpr, 0, 0, transform.dpr, 0, 0);
      ctx.clearRect(0, 0, transform.cssW, transform.cssH);
      drawSceneToContext(ctx, transform.cssW, transform.cssH, stateRef, timeSec, false);
      ctx.restore();

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = 0;
      }
    }

    function start(stateGetter) {
      stateRef = stateGetter;
      resize();
      if (!rafId && !document.hidden) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(step);
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (stateRef && !rafId) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(step);
      }
    });

    function hitTest(rx, ry, placedItems) {
      for (var i = placedItems.length - 1; i >= 0; i -= 1) {
        var item = placedItems[i];
        var half = 48 * (item.scale || 1);
        if (Math.abs(rx - item.x) <= half && Math.abs(ry - item.y) <= half) {
          return item;
        }
      }
      return null;
    }

    function renderPostcardDataUrl(sceneState, titleText, healingScore) {
      var w = 750;
      var h = 1000;
      var card = document.createElement('canvas');
      card.width = w;
      card.height = h;
      var cctx = card.getContext('2d');

      // 奶油手帐底纸
      cctx.fillStyle = '#FAF3E7';
      cctx.fillRect(0, 0, w, h);
      cctx.fillStyle = '#E4D4BE';
      for (var gx = 24; gx < w; gx += 26) {
        for (var gy = 24; gy < h; gy += 26) {
          cctx.beginPath();
          cctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
          cctx.fill();
        }
      }

      // 拍立得大框
      roundedRectPath(cctx, 42, 62, 666, 868, 22);
      fillStroke(cctx, '#FFFDF8', '#DFCCB4', 3);

      // 内部画面窗口
      cctx.save();
      roundedRectPath(cctx, 72, 102, 606, 606, 14);
      cctx.fillStyle = '#F3E7D4';
      cctx.fill();
      cctx.clip();
      cctx.translate(72, 118);
      drawSceneToContext(cctx, 606, 574, sceneState, 1.2, true);
      cctx.restore();
      cctx.strokeStyle = '#E6D5BE';
      cctx.lineWidth = 2;
      cctx.strokeRect(72, 102, 606, 606);

      // 顶部两道手帐纸胶带
      cctx.save();
      cctx.translate(145, 62);
      cctx.rotate(-0.18);
      roundedRectPath(cctx, -58, -16, 116, 32, 4);
      fillStroke(cctx, 'rgba(232, 138, 150, 0.78)', INK, 2);
      cctx.restore();

      cctx.save();
      cctx.translate(605, 62);
      cctx.rotate(0.16);
      roundedRectPath(cctx, -58, -16, 116, 32, 4);
      fillStroke(cctx, 'rgba(141, 181, 150, 0.78)', INK, 2);
      cctx.restore();

      // 手帐文字区
      var Catalog = window.StickerRoom.Catalog;
      var room = Catalog.getRoomById(sceneState.roomId);
      cctx.fillStyle = INK;
      cctx.font = 'bold 34px sans-serif';
      cctx.textAlign = 'left';
      cctx.fillText(titleText || '今日份治愈小窝', 76, 774);

      cctx.fillStyle = '#8C7562';
      cctx.font = '22px sans-serif';
      var stickerCount = (sceneState.placedItems || []).length;
      cctx.fillText(room.name + ' · 已贴 ' + stickerCount + ' 张贴纸 · 治愈值 ' + healingScore, 76, 822);

      // 邮戳日期印章
      var d = new Date();
      var stampDate = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
      cctx.save();
      cctx.translate(612, 818);
      cctx.rotate(-0.12);
      cctx.strokeStyle = '#D97B87';
      cctx.lineWidth = 3;
      cctx.beginPath();
      cctx.arc(0, 0, 52, 0, Math.PI * 2);
      cctx.stroke();
      cctx.fillStyle = '#D97B87';
      cctx.font = 'bold 16px sans-serif';
      cctx.textAlign = 'center';
      cctx.fillText('贴纸小屋', 0, -8);
      cctx.font = '15px sans-serif';
      cctx.fillText(stampDate, 0, 16);
      cctx.restore();

      cctx.fillStyle = '#B59E88';
      cctx.font = '18px sans-serif';
      cctx.textAlign = 'left';
      cctx.fillText('掌心贴纸小屋 · Handcrafted Mini Room', 76, 892);

      return card.toDataURL('image/png');
    }

    return {
      resize: resize,
      start: start,
      screenToRoom: screenToRoom,
      hitTest: hitTest,
      spawnBurst: spawnBurst,
      renderPostcardDataUrl: renderPostcardDataUrl,
      VIRTUAL_W: VIRTUAL_W,
      VIRTUAL_H: VIRTUAL_H
    };
  }

  window.StickerRoom.Renderer = {
    createController: createController,
    getStickerSprite: getStickerSprite,
    getStickerThumb: getStickerThumb,
    warmCustomSprite: warmCustomSprite,
    createPhotoStickerData: createPhotoStickerData
  };
}());
