(function () {
  'use strict';

  window.IsoHome = window.IsoHome || {};

  var ctx = null;
  var muted = false;
  var noiseBuffer = null;
  var rainNodes = null;
  var vinylTimer = null;
  var vinylStep = 0;
  var rainWanted = false;
  var vinylWanted = false;
  var lastTape = -Infinity;

  function safeContextCall(method) {
    if (!ctx) return;
    try {
      var p = ctx[method]();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {});
      }
    } catch (err) {
      // 音频设备不可用时保持静默
    }
  }

  function ensureContext() {
    if (muted || document.hidden) return null;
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
      safeContextCall('resume');
    }
    return ctx;
  }

  function getNoiseBuffer(audioCtx) {
    if (noiseBuffer) return noiseBuffer;
    var len = Math.floor(audioCtx.sampleRate * 1.5);
    var buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return noiseBuffer;
  }

  function playTone(startFreq, endFreq, duration, type, volume, delaySec) {
    var audioCtx = ensureContext();
    if (!audioCtx) return;
    var now = audioCtx.currentTime + (delaySec || 0);
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.1, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.onended = function () {
      osc.disconnect();
      gain.disconnect();
    };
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
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration);
    filter.Q.value = qVal || 2.0;
    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.1, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.onended = function () {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function stopRain() {
    if (!rainNodes) return;
    try {
      rainNodes.src.stop();
      rainNodes.src.disconnect();
      rainNodes.filter.disconnect();
      rainNodes.gain.disconnect();
    } catch (err) {
      // 忽略已停止节点的异常
    }
    rainNodes = null;
  }

  function startRain() {
    if (muted || rainNodes) return;
    var audioCtx = ensureContext();
    if (!audioCtx) return;
    try {
      var src = audioCtx.createBufferSource();
      src.buffer = getNoiseBuffer(audioCtx);
      src.loop = true;
      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;
      var gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0.032, audioCtx.currentTime + 0.45);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      src.start();
      rainNodes = { src: src, filter: filter, gain: gain };
    } catch (err) {
      rainNodes = null;
    }
  }

  function stopVinyl() {
    if (vinylTimer) {
      clearInterval(vinylTimer);
      vinylTimer = null;
    }
  }

  function startVinyl() {
    stopVinyl();
    if (muted) return;
    var notes = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 440.0];
    vinylStep = 0;
    playTone(notes[0], notes[0] * 0.998, 0.52, 'sine', 0.045, 0);
    vinylTimer = setInterval(function () {
      if (muted || document.hidden) return;
      vinylStep = (vinylStep + 1) % notes.length;
      var f = notes[vinylStep];
      playTone(f, f * 0.997, 0.55, 'sine', 0.042, 0);
      if (vinylStep % 2 === 0) {
        playTone(f * 0.5, f * 0.5, 0.65, 'triangle', 0.025, 0.03);
      }
    }, 640);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopRain();
      stopVinyl();
      if (ctx && ctx.state === 'running') {
        safeContextCall('suspend');
      }
    } else {
      if (rainWanted) startRain();
      if (vinylWanted) startVinyl();
    }
  });

  window.IsoHome.Audio = {
    unlock: function () {
      ensureContext();
    },
    setMuted: function (val) {
      muted = !!val;
      if (muted) {
        stopRain();
        stopVinyl();
        if (ctx && ctx.state === 'running') {
          safeContextCall('suspend');
        }
      }
    },
    isMuted: function () {
      return muted;
    },
    uiTap: function () {
      playTone(580, 440, 0.05, 'triangle', 0.05, 0);
    },
    pickup: function () {
      playTone(320, 480, 0.08, 'sine', 0.08, 0);
    },
    place: function (material) {
      if (material === 'ceramic' || material === 'glass') {
        playTone(880, 620, 0.085, 'sine', 0.08, 0);
        playTone(1320, 1180, 0.06, 'triangle', 0.045, 0.01);
      } else if (material === 'plush') {
        playNoise(700, 320, 1.4, 0.09, 0.08);
        playTone(190, 125, 0.09, 'sine', 0.09, 0);
      } else if (material === 'cardboard') {
        playNoise(980, 420, 1.8, 0.1, 0.11);
        playTone(210, 130, 0.08, 'triangle', 0.08, 0);
      } else if (material === 'cat') {
        playTone(540, 720, 0.14, 'sine', 0.08, 0);
        playTone(720, 560, 0.12, 'sine', 0.06, 0.11);
      } else {
        // 默认实木闷实落位声
        playTone(235, 118, 0.095, 'triangle', 0.12, 0);
        playNoise(780, 420, 1.6, 0.045, 0.06);
      }
    },
    boxOpen: function () {
      playNoise(1500, 3400, 2.2, 0.13, 0.12);
      playTone(420, 660, 0.11, 'sine', 0.07, 0.04);
    },
    doorbellDingDong: function () {
      [784, 659].forEach(function (frequency, index) {
        [1, 2.76, 5.4].forEach(function (ratio, partial) {
          playTone(frequency * ratio, frequency * ratio, 0.72 - partial * 0.18, 'sine', 0.12 / (partial + 1), index * 0.22);
        });
      });
      playNoise(5900, 3100, 2.5, 0.025, 0.03);
    },
    doorLatch: function () {
      playNoise(1800, 930, 3, 0.055, 0.11);
      playTone(110, 65, 0.1, 'triangle', 0.14, 0.14);
    },
    cardboardDrop: function () {
      playTone(135, 72, 0.14, 'triangle', 0.2);
      playNoise(1650, 510, 1.2, 0.06, 0.18);
      playTone(104, 79, 0.08, 'sine', 0.035, 0.045);
    },
    tapeRipStep: function (speed) {
      if (speed <= 0 || document.hidden || muted) return;
      var rate = Math.min(1, speed);
      var now = performance.now();
      if (now - lastTape < 90 - 75 * rate) return;
      lastTape = now;
      playNoise(1800 + rate * 3400, 1250 + rate * 1800, 3.2, 0.04, 0.025 + rate * 0.13);
    },
    boxLidPop: function () {
      playNoise(420, 1400, 1.2, 0.16, 0.12);
      playTone(900, 740, 0.06, 'triangle', 0.08, 0.035);
    },
    itemReveal: function () {
      playTone(1090, 1090, 0.22, 'sine', 0.075);
      playTone(2210, 2100, 0.18, 'sine', 0.033, 0.025);
    },
    foilTear: function () {
      playNoise(7800, 3200, 2.5, 0.18, 0.16);
      playTone(2210, 1890, 0.09, 'triangle', 0.035);
    },
    catPurrSpa: function () {
      var context = ensureContext();
      if (!context) return;
      var now = context.currentTime;
      var src = context.createBufferSource();
      var filter = context.createBiquadFilter();
      var modulation = context.createOscillator();
      var depth = context.createGain();
      var gain = context.createGain();
      src.buffer = getNoiseBuffer(context);
      filter.type = 'lowpass';
      filter.frequency.value = 235;
      modulation.frequency.value = 26;
      depth.gain.value = 0.07;
      gain.gain.value = 0.08;
      gain.gain.setTargetAtTime(0.0001, now + 0.1, 0.1);
      src.connect(filter);
      modulation.connect(depth);
      depth.connect(gain.gain);
      filter.connect(gain);
      gain.connect(context.destination);
      src.onended = function () { src.disconnect(); filter.disconnect(); modulation.disconnect(); depth.disconnect(); gain.disconnect(); };
      modulation.start();
      src.start();
      modulation.stop(now + 0.48);
      src.stop(now + 0.48);
    },
    windowWipe: function (speed) {
      playNoise(2400, 1750, 1.4, 0.07, Math.min(0.1, 0.025 + speed * 0.03));
    },
    coffeePour: function () {
      playNoise(1600, 500, 1.8, 0.3, 0.12);
      playNoise(970, 590, 4, 0.16, 0.055);
    },
    boxComplete: function () {
      playTone(523.25, 523.25, 0.16, 'sine', 0.08, 0);
      playTone(659.25, 659.25, 0.16, 'sine', 0.08, 0.08);
      playTone(783.99, 783.99, 0.24, 'sine', 0.09, 0.16);
    },
    lampSwitch: function (lit) {
      playTone(lit ? 680 : 460, lit ? 820 : 340, 0.06, 'triangle', 0.07, 0);
    },
    catPurr: function () {
      playTone(580, 790, 0.14, 'sine', 0.08, 0);
      playTone(760, 620, 0.15, 'sine', 0.06, 0.12);
    },
    momentUnlock: function () {
      playTone(587.33, 587.33, 0.18, 'sine', 0.075, 0);
      playTone(783.99, 783.99, 0.2, 'sine', 0.075, 0.09);
      playTone(1046.5, 1046.5, 0.34, 'sine', 0.08, 0.18);
    },
    shutter: function () {
      playNoise(2600, 900, 1.6, 0.07, 0.11);
      playTone(940, 620, 0.045, 'triangle', 0.06, 0.02);
    },
    setRainAmbient: function (on) {
      rainWanted = !!on;
      if (on && !muted) {
        startRain();
      } else {
        stopRain();
      }
    },
    setVinylPlaying: function (on) {
      vinylWanted = !!on;
      if (on && !muted) {
        startVinyl();
      } else {
        stopVinyl();
      }
    }
  };
}());
