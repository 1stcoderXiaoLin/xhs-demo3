(function () {
  'use strict';

  window.StickerRoom = window.StickerRoom || {};

  var ctx = null;
  var muted = false;
  var noiseBuffer = null;

  // 暂停或恢复音频上下文时吸收浏览器拒绝，交互层无需等待声音设备。
  function changeContextState(method) {
    try { var pending = ctx[method](); if (pending && pending.catch) pending.catch(function () {}); } catch (err) { /* 音频授权或设备不可用时保持无声。 */ }
  }
  // 在非静音的用户手势中取得音频上下文，设备缺失时返回 null 表示本次无声。
  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (err) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      changeContextState('resume');
    }
    return ctx;
  }

  function getNoiseBuffer(audioCtx) {
    if (noiseBuffer) return noiseBuffer;
    var len = Math.floor(audioCtx.sampleRate * 0.45);
    var buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return noiseBuffer;
  }

  function playTone(freq, endFreq, duration, type, volume, delaySec) {
    var audioCtx = ensureContext();
    if (!audioCtx) return;
    var now = audioCtx.currentTime + (delaySec || 0);
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    // 短音结束即断开节点，连续开关灯不会保留已经播放完的音频链。
    osc.onended = function () { osc.disconnect(); gain.disconnect(); };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(startFreq, endFreq, qVal, duration, volume) {
    var audioCtx = ensureContext();
    if (!audioCtx) return;
    var now = audioCtx.currentTime;
    var src = audioCtx.createBufferSource();
    src.buffer = getNoiseBuffer(audioCtx);
    var filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    filter.Q.value = qVal || 2.2;
    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    // 噪声片段结束后释放滤波与增益连接。
    src.onended = function () { src.disconnect(); filter.disconnect(); gain.disconnect(); };
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden && ctx.state === 'running') {
      changeContextState('suspend');
    }
  });

  window.StickerRoom.Audio = {
    unlock: function () {
      ensureContext();
    },
    setMuted: function (val) {
      muted = !!val;
      if (muted && ctx && ctx.state === 'running') {
        changeContextState('suspend');
      }
    },
    isMuted: function () {
      return muted;
    },
    uiTap: function () {
      playTone(620, 480, 0.055, 'triangle', 0.06);
    },
    peel: function () {
      playNoise(1400, 3200, 2.4, 0.12, 0.14);
      playTone(340, 560, 0.08, 'sine', 0.05);
    },
    stick: function () {
      playTone(260, 125, 0.095, 'sine', 0.16);
      playNoise(900, 480, 1.5, 0.05, 0.08);
    },
    lamp: function (isOn) {
      playTone(isOn ? 780 : 520, isOn ? 980 : 380, 0.07, 'triangle', 0.11);
    },
    bubble: function (combo) {
      var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      var base = scale[(combo || 0) % scale.length];
      playTone(base * 0.72, base * 1.18, 0.075, 'sine', 0.14);
    },
    goldBubble: function () {
      playTone(880, 1174.66, 0.12, 'sine', 0.14, 0);
      playTone(1318.5, 1567.98, 0.16, 'triangle', 0.11, 0.05);
    },
    ripBag: function () {
      playNoise(1100, 2900, 1.8, 0.32, 0.18);
      playTone(420, 680, 0.14, 'triangle', 0.08, 0.12);
    },
    rareReveal: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < notes.length; i += 1) {
        playTone(notes[i], notes[i], 0.24, 'triangle', 0.1, i * 0.065);
      }
    },
    coin: function () {
      playTone(987.77, 1318.51, 0.11, 'sine', 0.1);
    }
  };
}());
