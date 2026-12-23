/* AFAL audio: every sound is synthesized live with WebAudio (no sound files, so no licensing at all). */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var ctx = null, master = null, musicGain = null, musicTimer = null;
  function on() { return AFAL.save.data && AFAL.save.data.settings.sound; }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
  }
  function tone(freq, dur, type, vol, when, slideTo, dest) {
    if (!ctx || !on()) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, when, hp) {
    if (!ctx || !on()) return;
    var t = ctx.currentTime + (when || 0);
    var len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(); s.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 800;
    var gn = ctx.createGain(); gn.gain.value = vol || 0.2;
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t);
  }
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  AFAL.audio = {
    init: init,
    correct: function (combo) {
      var step = SCALE[Math.min(SCALE.length - 1, combo || 0)];
      var f = 523.25 * Math.pow(2, step / 12);
      tone(f, 0.12, 'triangle', 0.28); tone(f * 2, 0.09, 'sine', 0.1, 0.03);
      noise(0.05, 0.05, 0, 3000);
    },
    wrong: function () { tone(180, 0.25, 'sawtooth', 0.22, 0, 90); tone(120, 0.3, 'square', 0.12, 0.02, 70); },
    chute: function () { noise(0.18, 0.12, 0, 400); tone(300, 0.15, 'sine', 0.08, 0, 160); },
    grab: function () { tone(660, 0.05, 'sine', 0.15, 0, 880); },
    whoosh: function () { noise(0.14, 0.08, 0, 1500); },
    golden: function () { [0, 4, 7, 12].forEach(function (s, i) { tone(784 * Math.pow(2, s / 12), 0.14, 'triangle', 0.18, i * 0.05); }); },
    alarm: function () { tone(880, 0.18, 'square', 0.1, 0, 660); tone(880, 0.18, 'square', 0.1, 0.22, 660); },
    freeze: function () { tone(1400, 0.4, 'sine', 0.12, 0, 300); noise(0.4, 0.06, 0, 5000); },
    click: function () { tone(900, 0.04, 'square', 0.06); },
    win: function () { [0, 4, 7, 12, 16].forEach(function (s, i) { tone(523.25 * Math.pow(2, s / 12), 0.22, 'triangle', 0.22, i * 0.09); }); },
    lose: function () { [7, 4, 0, -5].forEach(function (s, i) { tone(392 * Math.pow(2, s / 12), 0.28, 'sawtooth', 0.12, i * 0.14); }); },
    star: function (i) { tone(1046 * Math.pow(2, (i * 4) / 12), 0.25, 'triangle', 0.2); },
    /* light procedural groove for in-game; stops cleanly */
    music: function (playing, bpm) {
      if (!ctx) return;
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      musicGain.gain.setTargetAtTime(playing && AFAL.save.data.settings.music && on() ? 0.35 : 0, ctx.currentTime, 0.2);
      if (!playing) return;
      var beat = 60 / (bpm || 112), step = 0, bass = [0, 0, 7, 5, 0, 0, 10, 7];
      musicTimer = setInterval(function () {
        if (!AFAL.save.data.settings.music || !on()) return;
        var b = bass[step % 8];
        tone(65.4 * Math.pow(2, b / 12), beat * 0.9, 'triangle', 0.5, 0, null, musicGain);
        if (step % 2 === 1) noise(0.04, 0.08, 0, 6000);
        if (step % 4 === 2) noise(0.09, 0.12, 0, 1200);
        step++;
      }, beat * 500);
    }
  };
})(window);
