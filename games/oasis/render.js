/* حراس الواحة (v2): canvas renderer. Desert at dusk, sand lanes, word-carrying scarabs, one guardian archer on the
   oasis wall, the quiver buttons under the wall, palm oasis behind. Everything is drawn in code (no image files). */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar;
  var C = { navy: '#1A1446', ink: '#0E0A30', coral: '#FF5A36', coralD: '#B8341A', sun: '#FFC93C', sunD: '#C9921B', teal: '#22C3A6', tealD: '#127A68', violet: '#8C6CFF', violetD: '#5338C2', red: '#FF3B5C' };
  var BIN = [[C.coral, C.coralD], [C.teal, C.tealD], [C.sun, C.sunD], [C.violet, C.violetD]];
  var FT = 'Lalezar, "Cairo", sans-serif', FB = '"Cairo", sans-serif';
  var SCENES = {
    cat: ['ممرات الرمل', 'انتقل إلى ممر الجعران، ثم اضغط زر مجموعته'],
    tf: ['بوابة الحقيقة', 'اقرأ العبارة، ثم ارمِ سهم «صواب» أو «خطأ»'],
    mcq: ['الجعران الملك', 'اقرأ السؤال، ثم ارمِ سهم الإجابة الصحيحة']
  };
  function D(n) { return AR.toArabicDigits(n); }
  function ell(ctx, x, y, a, b, rot, s0, s1) { ctx.ellipse(x, y, Math.max(0.01, a), Math.max(0.01, b), rot, s0, s1); }
  function rr(ctx, x, y, w, h, r) { w = Math.max(0, w); h = Math.max(0, h); r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fit(ctx, t, maxW, size, fam, wt) { var s = size; do { ctx.font = (wt || '') + ' ' + s + 'px ' + fam; if (ctx.measureText(t).width <= maxW) break; s--; } while (s > 8); return s; }
  function J(parts) { return parts.filter(function (x) { return x; }).map(function (x) { return AFAL.i18n ? AFAL.i18n.t(x) : x; }).join(': '); }   // "a: b: c", each part translated on its own
  function U(s) { return AFAL.i18n && AFAL.i18n.ui ? AFAL.i18n.ui(s) : s; }   // UI text (never protected as learning content)
  function wrap(ctx, text, maxW) { if (AFAL.i18n) text = AFAL.i18n.t(String(text)); var w = String(text).split(/\s+/), L = [], c = ''; for (var i = 0; i < w.length; i++) { var t = c ? c + ' ' + w[i] : w[i]; if (ctx.measureText(t).width > maxW && c) { L.push(c); c = w[i]; } else c = t; } if (c) L.push(c); return L; }
  /* fit text into a box over at most `maxLines` lines; returns {lines, size} */
  function fitLines(ctx, text, maxW, maxH, size, fam, wt, maxLines) {
    var s = size, lines;
    do { ctx.font = wt + ' ' + s + 'px ' + fam; lines = wrap(ctx, text, maxW); s--; } while ((lines.length > maxLines || lines.length * (s + 1) * 1.2 > maxH || lines.some(function (l) { return ctx.measureText(l).width > maxW; })) && s > 9);
    return { lines: lines, size: s + 1 };
  }

  function Renderer(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.dpr = 1; this.W = 0; this.H = 0; this.t = 0; this.views = []; this.parts = []; this.floats = []; this.toasts = []; this.shake = 0; this.flash = 0; this.reduce = false; this.bg = null; }
  var R = Renderer.prototype;
  R.resize = function () {
    var r = this.fixed || this.cv.getBoundingClientRect(); this.dpr = Math.min(2, g.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr); this.bg = null;
    for (var i = 0; i < this.views.length; i++) this.layoutView(this.views[i]);
  };
  /* opts: players, compact (local multiplayer), noBanner (attract/snapshots), powersLeft (px kept free for the DOM power buttons) */
  R.setLanes = function (fields, opts) {
    opts = opts || {};
    this.opts = opts;
    this.views = fields.map(function (f, i) { return { lane: f, i: i, player: opts.players ? opts.players[i] : null, bannerT: opts.noBanner ? 0 : 2.2, btnKick: [0, 0, 0, 0], waveT: 0, shownSi: f.si }; });
    this.solo = fields.length === 1 && !opts.compact;
    this.parts = []; this.floats = []; this.toasts = [];
    this.resize();
  };
  R.rects = function () {
    var n = this.views.length, W = this.W, H = this.H, land = W > H * 1.05, out = [];
    if (n === 1) out.push({ x: 0, y: 0, w: W, h: H, rot: false });
    else if (n === 2) { if (land) { out.push({ x: W / 2, y: 0, w: W / 2, h: H, rot: false }); out.push({ x: 0, y: 0, w: W / 2, h: H, rot: false }); } else { out.push({ x: 0, y: H / 2, w: W, h: H / 2, rot: false }); out.push({ x: 0, y: 0, w: W, h: H / 2, rot: true }); } }
    else { var hw = W / 2, hh = H / 2; out.push({ x: hw, y: hh, w: hw, h: hh, rot: false }); out.push({ x: 0, y: hh, w: hw, h: hh, rot: false }); out.push({ x: hw, y: 0, w: hw, h: hh, rot: !land }); out.push({ x: 0, y: 0, w: hw, h: hh, rot: !land }); }
    return out;
  };
  R.layoutView = function (v) {
    var r = this.rects()[v.i], f = v.lane; v.r = r; v.si = f.si; v.nl = f.nl; v.k = f.k;
    var w = r.w, h = r.h, solo = this.solo, scene = f.seg.type, narrow = w < h * 0.85;
    var top = solo ? (narrow ? Math.max(100, h * 0.12) : Math.min(130, Math.max(88, h * 0.13))) : Math.max(44, h * 0.13);
    v.mon = null;
    if (scene !== 'cat') {
      var mh = solo ? (narrow ? Math.max(96, h * 0.13) : Math.max(70, Math.min(100, h * 0.12))) : Math.max(36, h * 0.13);
      var mx = Math.max(10, w * 0.04); v.mon = { x: mx, y: top - (solo ? 6 : 2), w: w - mx * 2, h: mh }; top += mh + 8;
    }
    var fw = Math.min(w - 16, Math.max(v.nl * (solo ? 170 : 90), w * (narrow ? 1 : 0.62)), solo ? 900 : 9999);
    var fx = (w - fw) / 2, bottom = h - (solo ? Math.max(12, h * 0.018) : 6);
    // quiver panel under the wall
    var k = v.k, long = scene === 'mcq', rows = 1;
    var qx0 = fx, qx1 = fx + fw, freeL = solo && this.opts.powersLeft ? this.opts.powersLeft : 0;
    if (freeL && qx0 < freeL) qx0 = freeL;
    var qw = qx1 - qx0;
    if (k >= 3 && (qw / k < (long ? 150 : 96))) rows = 2;
    var bh = solo ? Math.max(48, Math.min(long ? 70 : 64, h * 0.075)) : Math.max(26, Math.min(44, h * 0.1));
    var qh = rows * bh + (rows - 1) * 8 + (solo ? 14 : 6);
    var wallY = bottom - qh - (solo ? 18 : 8);
    var heroH = Math.max(46, Math.min(solo ? 124 : 66, (wallY - top) * 0.2));
    v.F = { x: fx, y: top, w: fw, wall: wallY, bottom: bottom, lw: fw / v.nl, hero: heroH };
    var cols = rows === 2 ? Math.ceil(k / 2) : k, gap = solo ? 10 : 6, bw = (qw - gap * (cols - 1)) / cols;
    v.btns = [];
    for (var b = 0; b < k; b++) {
      var row = rows === 2 ? Math.floor(b / cols) : 0, col = b - row * cols, inRow = rows === 2 ? Math.min(cols, k - row * cols) : k;
      var rw = inRow * bw + (inRow - 1) * gap, rx = qx0 + (qw - rw) / 2;
      v.btns.push({ x: rx + rw - (col + 1) * bw - col * gap, y: wallY + (solo ? 16 : 7) + row * (bh + 8), w: bw, h: bh });  // button 0 is the right-most (RTL)
    }
  };
  R.laneX = function (v, l) { return v.F.x + v.F.w - v.F.lw * (l + 0.5); };     // lane 0 = right-most
  R.foeY = function (v, y) { var F = v.F, y0 = F.y + 16, y1 = F.wall - F.hero * 0.9; return y0 + (1 - y) * (y1 - y0); };
  R.hit = function (px, py) {
    for (var i = 0; i < this.views.length; i++) { var v = this.views[i], r = v.r; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) { var x = px - r.x, y = py - r.y; if (r.rot) { x = r.w - x; y = r.h - y; } return { v: v, x: x, y: y }; } }
    return null;
  };
  /* -> {zone:'perk', i} | {zone:'btn', b} | {zone:'hero'} | {zone:'lane', lane} | null */
  R.zoneAt = function (v, x, y) {
    var f = v.lane, F = v.F, i;
    if (f.perkOffer && v.cards) { for (i = 0; i < v.cards.length; i++) { var c = v.cards[i]; if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return { zone: 'perk', i: i }; } return null; }
    for (i = 0; i < (v.btns || []).length; i++) { var b = v.btns[i]; if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) return { zone: 'btn', b: i }; }
    var hx = this.laneX(v, f.hero.x);
    if (f.rage >= 1 && Math.abs(x - hx) < F.lw * 0.45 && y > F.wall - F.hero * 1.2 && y < F.wall + 14) return { zone: 'hero' };
    if (x < F.x - 10 || x > F.x + F.w + 10 || y < F.y - 30 || y > F.wall + 14) return null;
    var l = Math.floor((F.x + F.w - x) / F.lw); return { zone: 'lane', lane: Math.max(0, Math.min(v.nl - 1, l)) };
  };

  /* ---------- effects from sim events ---------- */
  R.sparks = function (v, x, y, n, cols, pw) { if (this.reduce) n = Math.ceil(n / 3); for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, sp = (pw || 1) * (100 + Math.random() * 300); this.parts.push({ v: v, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.45 + Math.random() * 0.5, age: 0, c: cols[i % cols.length], s: 2 + Math.random() * 3 }); } };
  R.floatText = function (v, x, y, t, c, size) { this.floats.push({ v: v, x: x, y: y, text: t, c: c, age: 0, size: size || 26 }); };
  R.toast = function (v, t, kind) { this.toasts = this.toasts.filter(function (x) { return x.v !== v; }); this.toasts.push({ v: v, text: t, kind: kind || 'bad', age: 0 }); };
  R.colorOfBtn = function (f, b) {
    var bin = f.binOfSlot(b); if (f.seg.type === 'tf') return bin.key === 't' ? 1 : 0;
    return bin.idx % 4;
  };
  R.colorOfKey = function (f, key) { if (f.seg.type === 'tf') return key === 't' ? 1 : 0; if (f.seg.type === 'mcq') return +String(key).slice(1) % 4; return f.colorOf(key) % 4; };
  R.onEvent = function (v, e) {
    var F = v.F, f = v.lane;
    if (e.type === 'shot') { v.btnKick[e.b] = 1; }
    else if (e.type === 'kill') {
      var kx = this.laneX(v, e.foe.lane), ky = this.foeY(v, e.foe.y);
      this.sparks(v, kx, ky, 22, e.foe.golden ? ['#FFC93C', '#FFFFFF', '#FFE58A'] : ['#E8B26A', '#FFC93C', '#FF5A36', '#FFFFFF'], 1.1);
      if (e.pts) this.floatText(v, kx, ky - 30, '+' + D(e.pts), e.foe.golden ? C.sun : '#fff', 28);
      if (e.combo > 0 && e.combo % 5 === 0) this.floatText(v, F.x + F.w / 2, F.y + (F.wall - F.y) * 0.4, 'سلسلة ' + D(e.combo) + '!', C.sun, 40);
    } else if (e.type === 'hit') { this.sparks(v, this.laneX(v, e.foe.lane), this.foeY(v, e.foe.y), 8, ['#FFFFFF', '#FFC93C'], 0.6); }
    else if (e.type === 'pop') { this.sparks(v, this.laneX(v, e.foe.lane), this.foeY(v, e.foe.y), 10, ['#5A2A1A', '#E8B26A', '#FF5A36'], 0.7); }
    else if (e.type === 'bounce') { this.floatText(v, this.laneX(v, e.foe.lane), this.foeY(v, e.foe.y) - 30, 'لا أثر', '#fff', 20); }
    else if (e.type === 'date') { this.floatText(v, this.laneX(v, e.foe.lane), this.foeY(v, e.foe.y) - 54, 'تمرة: رُمّم السور', '#9BF0B0', 20); }
    else if (e.type === 'wrong' || e.type === 'miss') {
      this.shake = Math.max(this.shake, e.type === 'wrong' ? 8 : 10); this.flash = 0.3;
      var it = e.item, lab = it && it.key != null ? f.labelOf(it.key) : '';
      var msg = e.type === 'miss' ? J([e.boss ? 'وصل الملك إلى السور' : 'عبر السور', it.why]) : J(['إجابة خاطئة', it.why || (lab ? J(['الصحيح', lab]) : '')]);
      this.toast(v, msg, 'bad');
      if (e.type === 'miss' && !e.boss) this.sparks(v, this.laneX(v, it.lane), F.wall, 16, ['#FF3B5C', '#E8B26A', '#8A5A2B'], 1);
    } else if (e.type === 'leak') { this.shake = Math.max(this.shake, 5); this.sparks(v, this.laneX(v, e.foe.lane), F.wall, 10, ['#FF3B5C', '#8A5A2B'], 0.8); }
    else if (e.type === 'beam') {
      var b = e.boss; this.sparks(v, F.x + F.w / 2, this.foeY(v, b.y), 36, ['#FFC93C', '#FFFFFF', '#22C3A6'], 1.4);
      this.floatText(v, F.x + F.w / 2, this.foeY(v, b.y) - 60, '+' + D(e.pts), C.sun, 34); this.shake = Math.max(this.shake, 6);
    } else if (e.type === 'bossdown') { this.sparks(v, F.x + F.w / 2, this.foeY(v, e.boss.y), 80, ['#FFC93C', '#FFFFFF', '#FF5A36', '#22C3A6'], 2); this.shake = 16; this.floatText(v, F.x + F.w / 2, F.y + (F.wall - F.y) * 0.35, 'سقط الملك!', C.sun, 48); }
    else if (e.type === 'bossflee') { this.toast(v, 'هرب الملك وأصاب السور', 'warn'); }
    else if (e.type === 'stomp') { this.shake = Math.max(this.shake, 14); }
    else if (e.type === 'swap') this.toast(v, 'ريح! تبدّلت أماكن أزرار الجعبة', 'warn');
    else if (e.type === 'rush') this.toast(v, 'هجوم سريع!', 'warn');
    else if (e.type === 'freeze') this.toast(v, 'أوقفت العاصفة الجعارين ' + D(4) + ' ثوانٍ', 'good');
    else if (e.type === 'valve') this.toast(v, 'رُمّم السور', 'good');
    else if (e.type === 'rage') { this.flash = 0; this.shake = 12; this.toast(v, 'غضب الصحراء!', 'good'); for (var l = 0; l < f.nl; l++) this.sparks(v, this.laneX(v, l), F.y + (F.wall - F.y) * 0.5, 18, ['#FFE9B0', '#E8B26A', '#FFFFFF'], 1.6); }
    else if (e.type === 'perk') { var p = AFAL.Oasis.PERKS[e.id]; this.toast(v, J([U(p.name), U(p.how)]), 'good'); }
    else if (e.type === 'hop') { this.sparks(v, this.laneX(v, e.foe.lane), this.foeY(v, e.foe.y), 8, ['#E8B26A'], 0.5); }
    else if (e.type === 'wave') { v.waveT = 1.8; }
    else if (e.type === 'segment') { v.bannerT = 2.0; }
  };

  /* ---------- drawing ---------- */
  R.drawBg = function () {
    var W = this.W, H = this.H, d = this.dpr, c = document.createElement('canvas'); c.width = Math.round(W * d); c.height = Math.round(H * d);
    var x = c.getContext('2d'); x.scale(d, d);
    var gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1A1446'); gr.addColorStop(0.35, '#3A2470'); gr.addColorStop(0.62, '#B4466A'); gr.addColorStop(0.8, '#FF8A4C'); gr.addColorStop(1, '#E8A04E');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    for (var i = 0; i < 60; i++) { var sx = (i * 977) % W, sy = (i * 571) % (H * 0.35); x.fillStyle = 'rgba(255,255,255,' + (0.25 + (i % 5) * 0.12) + ')'; x.fillRect(sx, sy, 2, 2); }
    x.fillStyle = 'rgba(255,233,180,0.9)'; x.beginPath(); x.arc(W * 0.82, H * 0.16, Math.min(W, H) * 0.05, 0, 7); x.fill();
    function dune(y, col, amp, ph) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (var xx = 0; xx <= W; xx += 20) x.lineTo(xx, y + Math.sin(xx / W * 6.28 * 1.3 + ph) * amp + Math.sin(xx / W * 6.28 * 3.1 + ph * 2) * amp * 0.35); x.lineTo(W, H); x.fill(); }
    x.fillStyle = 'rgba(60,24,70,0.55)'; var fx0 = W * 0.12, fy0 = H * 0.47, fs0 = Math.min(W, H) * 0.06;   // distant fort
    x.fillRect(fx0, fy0 - fs0, fs0 * 2.6, fs0); x.fillRect(fx0 - fs0 * 0.2, fy0 - fs0 * 1.5, fs0 * 0.6, fs0 * 1.5); x.fillRect(fx0 + fs0 * 2.2, fy0 - fs0 * 1.4, fs0 * 0.6, fs0 * 1.4);
    x.beginPath(); x.arc(fx0 + fs0 * 1.3, fy0 - fs0, fs0 * 0.5, Math.PI, 0); x.fill();
    for (var pp = 0; pp < 5; pp++) { var px0 = W * (0.5 + pp * 0.09), py0 = H * 0.5 - (pp % 2) * 6, ps = fs0 * (0.7 + (pp % 3) * 0.15); x.fillRect(px0 - 1.5, py0 - ps * 1.6, 3, ps * 1.6); for (var lf = 0; lf < 5; lf++) { x.save(); x.translate(px0, py0 - ps * 1.6); x.rotate(-2.6 + lf * 0.85); x.beginPath(); x.ellipse(ps * 0.4, 0, ps * 0.45, ps * 0.09, 0, 0, 7); x.fill(); x.restore(); } }
    dune(H * 0.5, 'rgba(120,52,90,0.75)', H * 0.04, 1); dune(H * 0.6, 'rgba(176,86,70,0.8)', H * 0.035, 2.4); dune(H * 0.72, '#C9773F', H * 0.03, 4.1); dune(H * 0.84, '#D98C48', H * 0.02, 5.3);
    this.bg = c;
  };
  R.palm = function (ctx, x, y, s, flip, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    ctx.fillStyle = '#7A4A26';
    for (var i = 0; i < 7; i++) { ctx.save(); ctx.translate(Math.sin(i * 0.35) * 6, -i * 14); ctx.rotate(0.06 * i); rr(ctx, -6, -14, 12, 15, 4); ctx.fill(); ctx.fillStyle = i % 2 ? '#8E5A30' : '#7A4A26'; ctx.restore(); }
    var sway = Math.sin(t * 1.2 + x) * 0.05;
    ctx.translate(Math.sin(6 * 0.35) * 6, -100);
    for (var f = 0; f < 7; f++) { ctx.save(); ctx.rotate(-2.6 + f * 0.75 + sway); ctx.fillStyle = f % 2 ? '#2F8F5B' : '#237247'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(30, -18, 64, 6); ctx.quadraticCurveTo(30, -4, 0, 6); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = '#5A3A1E'; ctx.beginPath(); ctx.arc(-4, 4, 5, 0, 7); ctx.arc(5, 6, 5, 0, 7); ctx.fill();
    ctx.restore();
  };
  /* a scarab; look: {golden, angry, swarm, armored(n), runner, splitter, hit} */
  R.scarab = function (ctx, x, y, s, look, t, frozen) {
    var walk = frozen || this.reduce ? 0 : Math.sin(t * (look.runner ? 20 : 12) + (look.wob || 0));
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ell(ctx, 0, 18, 22, 7, 0, 0, 7); ctx.fill();
    if (look.runner && !this.reduce) { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; for (var r = -1; r <= 1; r++) { ctx.beginPath(); ctx.moveTo(r * 8, -30); ctx.lineTo(r * 8, -44 - Math.abs(walk) * 6); ctx.stroke(); } }
    ctx.strokeStyle = '#1B1238'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (var i = -1; i <= 1; i++) { var o = walk * 4 * (i % 2 ? 1 : -1); ctx.beginPath(); ctx.moveTo(-10, i * 7); ctx.lineTo(-22, i * 9 + o); ctx.lineTo(-26, i * 12 + o); ctx.moveTo(10, i * 7); ctx.lineTo(22, i * 9 - o); ctx.lineTo(26, i * 12 - o); ctx.stroke(); }
    var body = ctx.createLinearGradient(-16, -18, 16, 18);
    if (look.hit) { body.addColorStop(0, '#FFFFFF'); body.addColorStop(1, '#FFE9C0'); }
    else if (look.golden) { body.addColorStop(0, '#FFE58A'); body.addColorStop(1, '#C98A1B'); }
    else if (look.angry) { body.addColorStop(0, '#FF6A5A'); body.addColorStop(1, '#8A1030'); }
    else if (look.swarm) { body.addColorStop(0, '#9A4A2A'); body.addColorStop(1, '#4A1E14'); }
    else { body.addColorStop(0, '#5B47D6'); body.addColorStop(0.5, '#2E2270'); body.addColorStop(1, '#127A68'); }
    ctx.fillStyle = body; ctx.beginPath(); ell(ctx, 0, 4, 15, 18, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 21); ctx.stroke();
    if (look.splitter) { ctx.strokeStyle = 'rgba(255,233,180,0.8)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(14, 4); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ell(ctx, -6, -2, 3, 7, -0.3, 0, 7); ctx.fill();
    for (var a = 0; a < (look.armored || 0); a++) { ctx.fillStyle = '#C9CED8'; ctx.strokeStyle = '#5A6070'; ctx.lineWidth = 1.5; ctx.beginPath(); ell(ctx, 0, 14 - a * 9, 10, 4, 0, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = look.golden ? '#B07A12' : '#1B1238'; ctx.beginPath(); ell(ctx, 0, -16, 9, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = look.angry ? '#FF3B5C' : '#FFC93C'; ctx.beginPath(); ctx.arc(-4, -17, 1.8, 0, 7); ctx.arc(4, -17, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  };
  /* the guardian archer standing on the wall (v1.0: bigger, cape, quiver, arms on the bow, gold belt) */
  R.guardian = function (ctx, x, base, h, col, kick, rage, t) {
    var s = h / 90, bob = this.reduce ? 0 : Math.sin(t * 3) * 1.5, wind = this.reduce ? 0 : Math.sin(t * 2.3 + x * 0.01);
    ctx.save(); ctx.translate(x, base + bob); ctx.scale(s, s);
    if (rage >= 1) { var rg = ctx.createRadialGradient(0, -48, 8, 0, -48, 64); rg.addColorStop(0, 'rgba(255,233,150,' + (0.55 + Math.sin(t * 8) * 0.2) + ')'); rg.addColorStop(1, 'rgba(255,201,60,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, -48, 64, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ell(ctx, 0, 0, 30, 8, 0, 0, 7); ctx.fill();
    // cape behind, moving in the desert wind
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(-14, -50); ctx.quadraticCurveTo(-30 - wind * 5, -24, -26 - wind * 8, 2); ctx.lineTo(26 - wind * 8, 2); ctx.quadraticCurveTo(30 - wind * 5, -24, 14, -50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = col; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(-13, -52); ctx.quadraticCurveTo(-28 - wind * 5, -26, -24 - wind * 8, -2); ctx.lineTo(24 - wind * 8, -2); ctx.quadraticCurveTo(28 - wind * 5, -26, 13, -52); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    // quiver on the back
    ctx.save(); ctx.rotate(-0.35); ctx.fillStyle = '#6B3E1E'; rr(ctx, 6, -78, 11, 34, 4); ctx.fill(); ctx.fillStyle = '#FFC93C'; ctx.fillRect(6, -50, 11, 3);
    for (var q = 0; q < 3; q++) { ctx.fillStyle = ['#FF5A36', '#22C3A6', '#8C6CFF'][q]; ctx.beginPath(); ctx.moveTo(8 + q * 3.5, -78); ctx.lineTo(6 + q * 3.5, -88); ctx.lineTo(11 + q * 3.5, -84); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    // robe with shading
    var rb = ctx.createLinearGradient(-20, 0, 20, 0); rb.addColorStop(0, '#FFF6E0'); rb.addColorStop(0.55, '#F2E4C4'); rb.addColorStop(1, '#D9C59C');
    ctx.fillStyle = rb; ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(-14, -52); ctx.lineTo(14, -52); ctx.lineTo(19, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-14, -52); ctx.lineTo(-4, -52); ctx.lineTo(14, -8); ctx.lineTo(8, 0); ctx.closePath(); ctx.fill();   // sash in the player's colour
    ctx.fillStyle = '#5A3A1E'; rr(ctx, -16, -24, 32, 6, 3); ctx.fill(); ctx.fillStyle = C.sun; rr(ctx, -4, -25, 8, 8, 2); ctx.fill();          // belt + gold buckle
    ctx.fillStyle = '#5A3A1E'; rr(ctx, -12, -4, 9, 5, 2); ctx.fill(); rr(ctx, 3, -4, 9, 5, 2); ctx.fill();                                   // sandals
    // head + ghutra + agal
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(-15, -60); ctx.quadraticCurveTo(-15, -84, 0, -84); ctx.quadraticCurveTo(15, -84, 15, -60); ctx.lineTo(19 - wind * 2, -40); ctx.lineTo(-19 - wind * 2, -40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.beginPath(); ctx.moveTo(4, -82); ctx.quadraticCurveTo(15, -80, 15, -60); ctx.lineTo(19 - wind * 2, -40); ctx.lineTo(8, -40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#C98A5A'; ctx.beginPath(); ell(ctx, 0, -61, 9, 10.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#1B1238'; ctx.beginPath(); ctx.arc(-3.5, -62, 1.7, 0, 7); ctx.arc(3.5, -62, 1.7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1B1238'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -57, 3, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.strokeStyle = '#1B1238'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-14, -73); ctx.quadraticCurveTo(0, -77, 14, -73); ctx.stroke();
    // bow held up with both arms; the string is pulled back on each shot
    var pull = kick * 7;
    ctx.strokeStyle = '#E8D2B0'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-12, -46); ctx.lineTo(-10, -66); ctx.moveTo(12, -46); ctx.lineTo(4, -66 + pull * 0.6); ctx.stroke();
    var bg = ctx.createLinearGradient(-26, -90, 26, -90); bg.addColorStop(0, '#5A3216'); bg.addColorStop(0.5, '#A8682F'); bg.addColorStop(1, '#5A3216');
    ctx.strokeStyle = bg; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(0, -70, 28, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(Math.cos(Math.PI * 1.12) * 28, -70 + Math.sin(Math.PI * 1.12) * 28); ctx.lineTo(0, -70 + pull); ctx.lineTo(Math.cos(Math.PI * 1.88) * 28, -70 + Math.sin(Math.PI * 1.88) * 28); ctx.stroke();
    if (kick < 0.3) { ctx.strokeStyle = '#7A4A26'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -70 + pull); ctx.lineTo(0, -102); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -108); ctx.lineTo(-4, -100); ctx.lineTo(4, -100); ctx.fill(); }
    ctx.restore();
  };
  R.boss = function (ctx, v, b, t, frozen) {
    var F = v.F, bs = Math.max(1.6, Math.min(3.2, F.w / 230)), bx = F.x + F.w / 2, by = Math.max(this.foeY(v, b.y), F.y + 40 * bs);
    if (b.lunge > 0 && !this.reduce) by += Math.sin(b.lunge * 20) * 6;
    this.scarab(ctx, bx, by, bs, { wob: 0, angry: b.lunge > 0, hit: b.hitT > 0.2 }, t * 0.5, frozen);
    ctx.fillStyle = C.sun; ctx.beginPath(); var cw = 14 * bs, cy0 = by - 22 * bs;
    ctx.moveTo(bx - cw, cy0); ctx.lineTo(bx - cw * 0.6, cy0 - 12 * bs); ctx.lineTo(bx - cw * 0.2, cy0 - 3 * bs); ctx.lineTo(bx, cy0 - 14 * bs); ctx.lineTo(bx + cw * 0.2, cy0 - 3 * bs); ctx.lineTo(bx + cw * 0.6, cy0 - 12 * bs); ctx.lineTo(bx + cw, cy0); ctx.closePath(); ctx.fill();
    // HP bar
    var hw = Math.min(F.w * 0.6, 260), hy = by + 24 * bs, k = b.hp / b.maxhp;
    ctx.fillStyle = 'rgba(14,10,48,0.75)'; rr(ctx, bx - hw / 2 - 3, hy - 3, hw + 6, 16, 8); ctx.fill();
    ctx.fillStyle = C.red; rr(ctx, bx - hw / 2 + hw * (1 - k), hy, hw * k, 10, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 12px ' + FB; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.direction = 'rtl';
    ctx.fillText('الملك: ' + D(b.hp) + ' من ' + D(b.maxhp), bx, hy + 15);
  };

  R.drawView = function (v, dt, ui) {
    var ctx = this.ctx, f = v.lane, t = this.t, i;
    if (v.si !== f.si || v.nl !== f.nl || v.k !== f.k) this.layoutView(v);
    var r = v.r, F = v.F, w = r.w, h = r.h;
    ctx.save(); ctx.translate(r.x, r.y); if (r.rot) { ctx.translate(w, h); ctx.rotate(Math.PI); }
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    if (this.views.length > 1) { ctx.fillStyle = 'rgba(14,10,48,0.25)'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = (v.player && v.player.color) || C.coral; ctx.globalAlpha = 0.6; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4); ctx.globalAlpha = 1; }
    if (this.solo && F.x > 60) { this.palm(ctx, F.x * 0.45, F.wall + 10, Math.min(1.3, F.x / 120), false, t); this.palm(ctx, w - F.x * 0.45, F.wall + 10, Math.min(1.3, F.x / 120), true, t); }
    // sand field + lanes
    var sg = ctx.createLinearGradient(0, F.y, 0, F.wall); sg.addColorStop(0, 'rgba(232,178,106,0.15)'); sg.addColorStop(0.2, '#E2A964'); sg.addColorStop(1, '#D2914C');
    ctx.fillStyle = sg; rr(ctx, F.x, F.y, F.w, F.wall - F.y + 10, 18); ctx.fill();
    var hl = f.hero.lane;
    for (var s = 0; s < v.nl; s++) {
      var lx = F.x + F.w - F.lw * (s + 1);
      if (s === hl) { var lg = ctx.createLinearGradient(0, F.wall, 0, F.y); lg.addColorStop(0, 'rgba(255,233,170,0.45)'); lg.addColorStop(1, 'rgba(255,233,170,0)'); ctx.fillStyle = lg; ctx.fillRect(lx + 3, F.y + 8, F.lw - 6, F.wall - F.y - 8); }
      if (s > 0) { ctx.fillStyle = 'rgba(110,64,30,0.35)'; for (var yy = F.y + 30; yy < F.wall - 10; yy += 26) { ctx.beginPath(); ell(ctx, F.x + F.w - F.lw * s, yy, 4, 3, 0, 0, 7); ctx.fill(); } }
    }
    if (!this.reduce) { ctx.strokeStyle = 'rgba(255,240,210,0.22)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; for (var wsp = 0; wsp < 7; wsp++) { var wpy = F.y + 30 + ((wsp * 97) % Math.max(40, F.wall - F.y - 60)), wpx = F.x + ((t * (30 + wsp * 9) + wsp * 173) % (F.w + 120)) - 60; ctx.beginPath(); ctx.moveTo(wpx, wpy); ctx.quadraticCurveTo(wpx + 22, wpy - 5, wpx + 46, wpy); ctx.stroke(); } }
    if (v.mon) this.drawMonitor(ctx, v);
    // tutorial pointer to the lane
    if (f.tut === 'move') { var tf0 = f.foes.filter(function (x) { return x.kind === 'word'; })[0]; if (tf0) { var tx = this.laneX(v, tf0.lane), ty = F.wall - F.hero * 1.6 + Math.sin(t * 6) * 8; ctx.fillStyle = 'rgba(255,201,60,0.25)'; ctx.fillRect(F.x + F.w - F.lw * (tf0.lane + 1) + 3, F.y + 8, F.lw - 6, F.wall - F.y - 8); this.pointer(ctx, tx, ty, 'المس هذا الممر'); } }
    // scarabs + boss + arrows (clipped to the field)
    var sc = Math.max(0.65, Math.min(1.4, F.lw / 132, (F.wall - F.y) / 390));
    ctx.save(); ctx.beginPath(); ctx.rect(F.x - 30, F.y - 6, F.w + 60, F.wall - F.y + 6); ctx.clip();
    if (f.seg.type === 'mcq' && f.boss && f.boss.st === 'walk') this.boss(ctx, v, f.boss, t, f.frozen > 0);
    var front = f.front();
    for (i = 0; i < f.foes.length; i++) this.drawFoe(ctx, v, f.foes[i], sc, t, front);
    for (i = 0; i < f.arrows.length; i++) {
      var a = f.arrows[i], ax = this.laneX(v, a.lane), ay = this.foeY(v, a.y);
      if (f.seg.type === 'mcq' && !a.pellet) ax = ax + (F.x + F.w / 2 - ax) * Math.min(1, a.y / Math.max(0.2, f.boss ? f.boss.y : 1));
      if (a.pellet) { ctx.fillStyle = '#FFE9B0'; ctx.beginPath(); ctx.arc(ax, ay, 4, 0, 7); ctx.fill(); continue; }
      var col = BIN[this.colorOfBtn(f, a.b)][0];
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax, ay + 26); ctx.lineTo(ax, ay); ctx.stroke(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ax, ay - 9); ctx.lineTo(ax - 6, ay + 2); ctx.lineTo(ax + 6, ay + 2); ctx.fill(); ctx.restore();
    }
    ctx.restore();
    // wall + oasis
    var wy = F.wall;
    var og = ctx.createLinearGradient(0, wy, 0, F.bottom); og.addColorStop(0, '#2F8F5B'); og.addColorStop(1, '#1E6A44');
    ctx.fillStyle = og; rr(ctx, F.x - 6, wy, F.w + 12, F.bottom - wy, 16); ctx.fill();
    var pool = ctx.createLinearGradient(0, wy + 10, 0, F.bottom); pool.addColorStop(0, '#3FD0E0'); pool.addColorStop(1, '#1B7FA8');
    ctx.fillStyle = pool; ctx.beginPath(); ell(ctx, F.x + F.w / 2, wy + (F.bottom - wy) * 0.55, F.w * 0.36, (F.bottom - wy) * 0.36, 0, 0, 7); ctx.fill();
    if (!this.reduce) { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; for (var sh2 = 0; sh2 < 4; sh2++) { var shy = wy + (F.bottom - wy) * (0.4 + sh2 * 0.07), shx = F.x + F.w / 2 + Math.sin(t * 1.3 + sh2 * 2) * F.w * 0.12; ctx.beginPath(); ctx.moveTo(shx - 18, shy); ctx.lineTo(shx + 18, shy); ctx.stroke(); } }
    ctx.fillStyle = '#2B7A4B'; for (var rd = 0; rd < 10; rd++) { var rdx = F.x + F.w / 2 + (rd < 5 ? -1 : 1) * F.w * (0.3 + (rd % 5) * 0.018), rdy = wy + (F.bottom - wy) * 0.62; ctx.beginPath(); ctx.moveTo(rdx - 2, rdy); ctx.quadraticCurveTo(rdx + (this.reduce ? 0 : Math.sin(t * 2 + rd) * 3), rdy - 16 - (rd % 3) * 5, rdx + 1, rdy - 22 - (rd % 3) * 5); ctx.lineTo(rdx + 2, rdy); ctx.fill(); }
    // wall: stone courses, merlons and two torches
    var wg = ctx.createLinearGradient(0, wy - 12, 0, wy + 10); wg.addColorStop(0, '#D7A86A'); wg.addColorStop(1, '#9C6C3A');
    ctx.fillStyle = wg; rr(ctx, F.x - 8, wy - 12, F.w + 16, 22, 6); ctx.fill();
    ctx.fillStyle = '#C79558'; for (var mx2 = F.x - 4; mx2 < F.x + F.w; mx2 += 30) { rr(ctx, mx2, wy - 21, 16, 11, 3); ctx.fill(); }
    ctx.fillStyle = 'rgba(70,40,15,0.28)'; for (var bxx = F.x; bxx < F.x + F.w; bxx += 30) { ctx.fillRect(bxx, wy - 12, 2, 11); ctx.fillRect(bxx + 15, wy - 1, 2, 11); } ctx.fillRect(F.x - 8, wy - 1, F.w + 16, 2);
    for (var tch = 0; tch < 2; tch++) { var tx2 = tch ? F.x + F.w + 2 : F.x - 2, fl = this.reduce ? 0 : Math.sin(t * 13 + tch * 3) * 2 + Math.sin(t * 7.1 + tch) * 1.5;
      ctx.fillStyle = '#5A3A1E'; rr(ctx, tx2 - 3, wy - 40, 6, 30, 2); ctx.fill();
      var tg = ctx.createRadialGradient(tx2, wy - 46, 1, tx2, wy - 46, 26); tg.addColorStop(0, 'rgba(255,200,90,0.55)'); tg.addColorStop(1, 'rgba(255,140,40,0)'); ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(tx2, wy - 46, 26, 0, 7); ctx.fill();
      ctx.fillStyle = '#FF8A2A'; ctx.beginPath(); ctx.moveTo(tx2 - 6, wy - 40); ctx.quadraticCurveTo(tx2 - 5, wy - 52 - fl, tx2 + fl * 0.5, wy - 60 - fl); ctx.quadraticCurveTo(tx2 + 5, wy - 52, tx2 + 6, wy - 40); ctx.fill();
      ctx.fillStyle = '#FFE28A'; ctx.beginPath(); ctx.moveTo(tx2 - 3, wy - 41); ctx.quadraticCurveTo(tx2, wy - 52 - fl, tx2 + 3, wy - 41); ctx.fill(); }
    if (f.pressure > 0.3) { ctx.strokeStyle = 'rgba(40,20,10,' + Math.min(0.9, f.pressure) + ')'; ctx.lineWidth = 2; for (var cr = 0; cr < Math.floor(f.pressure * 7); cr++) { var cx2 = F.x + ((cr * 137) % F.w); ctx.beginPath(); ctx.moveTo(cx2, wy - 10); ctx.lineTo(cx2 + 6, wy - 2); ctx.lineTo(cx2 - 3, wy + 6); ctx.stroke(); } }
    // guardian + rage meter
    var gx = this.laneX(v, f.hero.x), col0 = (v.player && v.player.color) || C.coral;
    this.guardian(ctx, gx, wy - 4, F.hero, col0, f.hero.kick, f.rage, t);
    if (f.rageOn()) {
      var rw = Math.min(F.lw * 0.7, 90), ry = wy + 2;
      ctx.fillStyle = 'rgba(14,10,48,0.7)'; rr(ctx, gx - rw / 2, ry, rw, 7, 4); ctx.fill();
      ctx.fillStyle = f.rage >= 1 ? C.sun : '#FFE9B0'; rr(ctx, gx - rw / 2, ry, rw * f.rage, 7, 4); ctx.fill();
      if (f.rage >= 1 && this.solo) { ctx.fillStyle = C.sun; ctx.font = '400 15px ' + FT; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.direction = 'rtl'; ctx.fillText(ui && ui.keys ? 'المس الحارس أو اضغط المسافة: غضب الصحراء' : 'المس الحارس: غضب الصحراء', gx, wy - F.hero * 1.12); }
    }
    this.drawQuiver(ctx, v, ui, dt);
    if (f.tut === 'shoot') { var tb = f.front(); if (tb) { var bi = f.binIndex(tb.key), bb = v.btns[bi]; if (bb) this.pointer(ctx, bb.x + bb.w / 2, bb.y - 6 + Math.sin(t * 6) * 6, '«' + tb.text + '»: اضغط زر مجموعته'); } }
    if (f.frozen > 0) { ctx.fillStyle = 'rgba(255,240,210,0.95)'; ctx.font = '400 26px ' + FT; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(U('عاصفة ' + D(Math.ceil(f.frozen))), F.x + F.w / 2, F.y + 8); }
    if (this.views.length > 1) this.miniHud(ctx, v);
    if (!this.opts.noBanner) {
      if (v.bannerT > 0) { v.bannerT -= dt; this.banner(ctx, v); }
      else if (v.waveT > 0 && !f.perkOffer) { v.waveT -= dt; this.waveBanner(ctx, v); }
      if (f.hint && !f.perkOffer && v.bannerT <= 0) this.hintBox(ctx, v, Array.isArray(f.hint.text) ? J(f.hint.text) : f.hint.text);
      if (!f.perkOffer) v.cards = null;
    }
    v.ui = ui;
    ctx.restore();
  };
  R.drawFoe = function (ctx, v, e, sc, t, front) {
    var f = v.lane, F = v.F;
    if (e.st !== 'walk' || e.y > 1.04) return;
    var x = this.laneX(v, e.lane), y = this.foeY(v, e.y);
    if (e.hopT && e.fromLane != null) { var k = e.hopT / 0.35; x = this.laneX(v, e.lane) + (this.laneX(v, e.fromLane) - this.laneX(v, e.lane)) * k; y -= Math.sin((1 - k) * Math.PI) * 30; }
    if (e.kind === 'swarm') { this.scarab(ctx, x, y, sc * 0.55, { swarm: true, wob: e.wob, hit: e.hitT > 0 }, t, f.frozen > 0); return; }
    this.scarab(ctx, x, y, sc, { golden: e.golden, angry: e.angry, armored: e.armored ? e.hp : 0, runner: e.runner, splitter: e.splitter, wob: e.wob, hit: e.hitT > 0.1 }, t, f.frozen > 0);
    var hidden = e.cloak && e.y > 0.55 && !e.answered;
    var label = hidden ? '؟' : e.type === 'tf' ? 'عبارة ' + D(e.num) : (e.short || e.text);
    var fs = Math.round(15 * Math.max(0.9, sc)); ctx.font = '900 ' + fs + 'px ' + FB;
    var pw = Math.min(F.lw - 6, Math.max(54, ctx.measureText(label).width + 22)), ph = 28 * Math.max(0.85, sc), py = y - 44 * sc - ph;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, x - pw / 2 + 2, py + 3, pw, ph, 8); ctx.fill();
    ctx.fillStyle = e.golden ? '#FFE58A' : '#FFF6E0'; rr(ctx, x - pw / 2, py, pw, ph, 8); ctx.fill();
    if (e === front && !hidden && f.seg.type === 'tf') { ctx.strokeStyle = 'rgba(255,201,60,' + (0.55 + Math.sin(t * 7) * 0.4) + ')'; ctx.lineWidth = 3; rr(ctx, x - pw / 2 - 4, py - 4, pw + 8, ph + 8, 10); ctx.stroke(); }
    ctx.fillStyle = C.navy; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    fit(ctx, label, pw - 12, Math.round(ph * 0.62), FB, '900'); ctx.fillText(label, x, py + ph / 2 + 1);
    // after a wrong arrow the scarab shows its real group (it still has to be stopped)
    if (e.reveal) {
      var lab = f.seg.type === 'tf' ? (e.key === 't' ? 'صواب' : 'خطأ') : f.labelOf(e.key), cc = BIN[this.colorOfKey(f, e.key)];
      ctx.font = '800 ' + Math.round(fs * 0.85) + 'px ' + FB; var rw = Math.min(F.lw - 4, ctx.measureText(lab).width + 18), rh = ph * 0.8, ry = py - rh - 4;
      ctx.fillStyle = cc[0]; rr(ctx, x - rw / 2, ry, rw, rh, 7); ctx.fill();
      ctx.fillStyle = cc[0] === C.sun ? C.ink : '#fff'; fit(ctx, lab, rw - 8, Math.round(rh * 0.68), FB, '800'); ctx.fillText(lab, x, ry + rh / 2 + 1);
    }
  };
  R.pointer = function (ctx, x, y, text) {
    ctx.save(); ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 14, y - 20); ctx.lineTo(x - 5, y - 20); ctx.lineTo(x - 5, y - 40); ctx.lineTo(x + 5, y - 40); ctx.lineTo(x + 5, y - 20); ctx.lineTo(x + 14, y - 20); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.font = '800 15px ' + FB; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    var tw = ctx.measureText(text).width + 20, bx = Math.max(tw / 2 + 6, Math.min(this.W - tw / 2 - 6, x));
    ctx.fillStyle = 'rgba(14,10,48,0.9)'; rr(ctx, bx - tw / 2, y - 74, tw, 28, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(text, bx, y - 52); ctx.restore();
  };
  R.drawQuiver = function (ctx, v, ui, dt) {
    var f = v.lane, ready = f.hero.cool <= 0 && !f.perkOffer && f.between <= 0, q = f.seg.type === 'mcq' ? f.boss && f.boss.q : true;
    for (var b = 0; b < v.btns.length; b++) {
      var B = v.btns[b], bin = f.binOfSlot(b), col = BIN[this.colorOfBtn(f, b)], kick = v.btnKick[b] || 0; v.btnKick[b] = Math.max(0, kick - dt * 6);
      var y = B.y + kick * 4, off = bin.empty || !q;
      ctx.save(); if (off) ctx.globalAlpha = 0.4;
      ctx.fillStyle = col[1]; rr(ctx, B.x, y + 4, B.w, B.h, 14); ctx.fill();
      ctx.fillStyle = col[0]; rr(ctx, B.x, y, B.w, B.h, 14); ctx.fill();
      // arrow icon
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); var ix = B.x + 14, iy = y + B.h / 2; ctx.moveTo(ix, iy - 10); ctx.lineTo(ix - 6, iy); ctx.lineTo(ix + 6, iy); ctx.fill(); ctx.fillRect(ix - 1.5, iy, 3, 10);
      var label = f.seg.type === 'tf' ? (bin.key === 't' ? 'صواب' : 'خطأ') : (off && f.seg.type === 'mcq' ? '…' : bin.label);
      ctx.fillStyle = col[0] === C.sun ? C.ink : '#fff'; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var keyW = ui && ui.keys && ui.keys[b] ? 22 : 0;
      var fl = fitLines(ctx, label, B.w - 30 - keyW, B.h - 8, Math.round(Math.min(26, B.h * 0.45)), f.seg.type === 'mcq' ? FB : FT, f.seg.type === 'mcq' ? '800' : '400', 2);
      var lh = fl.size * 1.15, y0 = y + B.h / 2 - (fl.lines.length - 1) * lh / 2 + 2;
      fl.lines.forEach(function (l, i) { ctx.fillText(l, B.x + B.w / 2 + 6 - keyW / 2, y0 + i * lh); });
      if (keyW) { ctx.font = '700 12px ' + FB; ctx.fillStyle = 'rgba(14,10,48,0.75)'; rr(ctx, B.x + B.w - 24, y + 6, 18, 18, 5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.direction = 'ltr'; ctx.fillText(ui.keys[b], B.x + B.w - 15, y + 15.5); }
      if (!ready && !off) { ctx.fillStyle = 'rgba(14,10,48,0.18)'; rr(ctx, B.x, y, B.w, B.h, 14); ctx.fill(); }
      ctx.restore();
    }
  };
  R.drawMonitor = function (ctx, v) {
    var m = v.mon, f = v.lane, e = f.front(), sc = SCENES[f.seg.type];
    ctx.fillStyle = '#3B2414'; rr(ctx, m.x - 6, m.y - 6, m.w + 12, m.h + 12, 16); ctx.fill();
    var gr = ctx.createLinearGradient(0, m.y, 0, m.y + m.h); gr.addColorStop(0, '#FFF3D6'); gr.addColorStop(1, '#F1D9A8');
    ctx.fillStyle = gr; rr(ctx, m.x, m.y, m.w, m.h, 12); ctx.fill();
    var small = Math.round(Math.max(11, Math.min(15, m.h * 0.17)));
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillStyle = '#9C5A1E'; ctx.font = '800 ' + small + 'px ' + FB;
    var tag = e ? (f.seg.type === 'tf' ? 'عبارة ' : 'سؤال ') + D(e.num || 1) + (f.seg.type === 'tf' && e.lane !== f.hero.lane ? '، في ممر آخر' : '') : sc[0];
    ctx.fillText(tag, m.x + m.w - 14, m.y + 7);
    var hidden = e && e.cloak && e.y > 0.55 && !e.answered;
    var text = e ? (hidden ? 'العاصفة تغطي العبارة…' : e.text) : (f.seg.type === 'mcq' ? 'الملك يستعدّ…' : 'انتظر الجعران التالي…');
    var fl = fitLines(ctx, text, m.w - 28, m.h - small - 14, Math.round(Math.max(13, Math.min(30, m.h * 0.34))), FB, '900', 3);
    ctx.fillStyle = C.navy; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var lh = fl.size * 1.25, y0 = m.y + small + 10 + (m.h - small - 10) / 2 - (fl.lines.length - 1) * lh / 2;
    fl.lines.forEach(function (l, i) { ctx.fillText(l, m.x + m.w / 2, y0 + i * lh); });
  };
  /* v1.0: the scene banner is a slim ribbon over the FAR end of the sand field (where scarabs only spawn),
     never over the wall, the archer or the answer buttons; it slides in and is gone in about 2 seconds */
  R.banner = function (ctx, v) {
    var f = v.lane, sc = SCENES[f.seg.type], w = v.r.w, F = v.F, a = Math.min(1, v.bannerT * 3, (2.2 - v.bannerT) * 6 + 0.2);
    var bh = Math.max(40, Math.min(66, v.r.h * 0.09)), bw = Math.min(F.w - 8, 560), x = (w - bw) / 2, slide = this.reduce ? 0 : Math.max(0, 1 - (2.2 - v.bannerT) * 5) * -bh;
    var y = F.y + 6 + slide;
    ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = 'rgba(14,10,48,0.86)'; rr(ctx, x, y, bw, bh, 14); ctx.fill();
    ctx.fillStyle = C.sun; rr(ctx, x, y + bh - 4, bw, 4, 2); ctx.fill();
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    var title = f.segs.length > 1 ? U(sc[0]) + ' · ' + D(f.si + 1) + ' من ' + D(f.segs.length) : U(sc[0]);
    fit(ctx, title, bw - 24, Math.round(bh * 0.42), FT, '400'); ctx.fillText(title, w / 2, y + bh * 0.36);
    ctx.fillStyle = C.sun; fit(ctx, sc[1], bw - 24, Math.round(bh * 0.24), FB, '800'); ctx.fillText(sc[1], w / 2, y + bh * 0.74);
    ctx.globalAlpha = 1;
  };
  R.waveBanner = function (ctx, v) {
    var f = v.lane, w = v.r.w, F = v.F, a = Math.min(1, v.waveT * 3), last = f.wi === f.waves.length - 1;
    var text = last ? 'الموجة الأخيرة!' : 'الموجة ' + D(f.wi + 1) + ' من ' + D(f.waves.length);
    ctx.globalAlpha = a; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var fs = fit(ctx, text, w - 40, Math.round(Math.min(54, v.r.h * 0.08)), FT, '400');
    ctx.lineWidth = 8; ctx.strokeStyle = C.ink; ctx.strokeText(text, w / 2, F.y + (F.wall - F.y) * 0.25); ctx.fillStyle = last ? C.coral : C.sun; ctx.fillText(text, w / 2, F.y + (F.wall - F.y) * 0.25);
    ctx.globalAlpha = 1;
  };
  R.hintBox = function (ctx, v, text) {
    var F = v.F, w = v.r.w; ctx.font = '800 15px ' + FB; ctx.direction = 'rtl';
    var lines = wrap(ctx, text, Math.min(w - 40, 520)), lh = 22, bw = Math.min(w - 24, 540), bh = lines.length * lh + 16, x = (w - bw) / 2, y = F.wall - F.hero * 1.35 - bh - 6;
    ctx.fillStyle = 'rgba(14,10,48,0.88)'; rr(ctx, x, y, bw, bh, 12); ctx.fill(); ctx.fillStyle = C.sun; rr(ctx, x + bw - 6, y, 6, bh, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    lines.forEach(function (l, i) { ctx.fillText(l, w / 2, y + 8 + i * lh); });
  };
  R.drawPerks = function (ctx, v, ui) {
    var f = v.lane, w = v.r.w, h = v.r.h, F = v.F, offer = f.perkOffer, n = offer.length;
    ctx.fillStyle = 'rgba(14,10,48,0.72)'; ctx.fillRect(0, 0, w, h);
    var wide = w > 620, cw = wide ? Math.min(220, (w - 60) / n) : Math.min(w - 40, 420), ch = wide ? Math.min(200, h * 0.4) : Math.max(70, Math.min(96, (F.wall - F.y) / 4.2));
    var totalH = wide ? ch : n * ch + (n - 1) * 12, y0 = Math.max(F.y + 50, (h - totalH) / 2);
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = C.sun;
    var title = 'اختر قوة للموجة التالية';
    fit(ctx, title, w - 40, Math.round(Math.min(34, h * 0.05)), FT, '400'); ctx.fillText(title, w / 2, y0 - 34);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '700 13px ' + FB; ctx.fillText('تُختار الأولى وحدها بعد ' + D(Math.ceil(f.perkT)) + ' ثوانٍ', w / 2, y0 - 10);
    v.cards = [];
    for (var i = 0; i < n; i++) {
      var p0 = AFAL.Oasis.PERKS[offer[i]], p = { name: U(p0.name), how: U(p0.how) }, x = wide ? (w - (n * cw + (n - 1) * 14)) / 2 + (n - 1 - i) * (cw + 14) : (w - cw) / 2, y = wide ? y0 + 8 : y0 + 8 + i * (ch + 12);
      v.cards.push({ x: x, y: y, w: cw, h: ch });
      var col = BIN[i % 4];
      ctx.fillStyle = col[1]; rr(ctx, x, y + 4, cw, ch, 16); ctx.fill(); ctx.fillStyle = '#FFF6E0'; rr(ctx, x, y, cw, ch, 16); ctx.fill();
      ctx.fillStyle = col[0]; rr(ctx, x + (wide ? 0 : cw - 10), y, wide ? cw : 10, wide ? 10 : ch, 6); ctx.fill();
      ctx.fillStyle = C.navy; ctx.textAlign = 'center';
      if (wide) {
        fit(ctx, p.name, cw - 20, 26, FT, '400'); ctx.fillText(p.name, x + cw / 2, y + 42);
        var fl = fitLines(ctx, p.how, cw - 24, ch - 80, 15, FB, '700', 4), lh = fl.size * 1.3; ctx.fillStyle = '#4A3A6A';
        fl.lines.forEach(function (l, j) { ctx.fillText(l, x + cw / 2, y + 82 + j * lh); });
      } else {
        fit(ctx, p.name, cw - 40, 22, FT, '400'); ctx.fillText(p.name, x + cw / 2, y + ch * 0.32);
        ctx.fillStyle = '#4A3A6A'; var fl2 = fitLines(ctx, p.how, cw - 36, ch * 0.45, 14, FB, '700', 2), lh2 = fl2.size * 1.2;
        fl2.lines.forEach(function (l, j) { ctx.fillText(l, x + cw / 2, y + ch * 0.66 + (j - (fl2.lines.length - 1) / 2) * lh2); });
      }
      if (ui && ui.keys) { ctx.font = '700 13px ' + FB; ctx.fillStyle = 'rgba(14,10,48,0.8)'; rr(ctx, x + 8, y + 8, 22, 22, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.direction = 'ltr'; ctx.fillText(String(i + 1), x + 19, y + 19.5); ctx.direction = 'rtl'; }
    }
  };
  R.miniHud = function (ctx, v) {
    var f = v.lane, w = v.r.w, pl = v.player || {}, hh = Math.min(36, v.F.y - 10);
    ctx.fillStyle = 'rgba(14,10,48,0.85)'; rr(ctx, 8, 5, w - 16, hh, 12); ctx.fill();
    ctx.fillStyle = pl.color || C.coral; rr(ctx, w - 18, 5, 10, hh, 6); ctx.fill();
    var fs = Math.round(Math.min(20, hh * 0.55)); ctx.direction = 'rtl'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
    ctx.font = '400 ' + fs + 'px ' + FT; ctx.fillText((pl.name || 'لاعب') + (pl.bot ? ' 🤖' : ''), w - 26, 5 + hh / 2 + 1);
    var pr = f.progress(), pw = Math.min(140, w * 0.28), px = w * 0.5 - pw / 2, k = Math.min(1, pr.n / pr.of);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, px, 5 + hh / 2 - 7, pw, 6, 3); ctx.fill();
    ctx.fillStyle = C.teal; rr(ctx, px + pw * (1 - k), 5 + hh / 2 - 7, pw * k, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, px, 5 + hh / 2 + 2, pw, 6, 3); ctx.fill();
    ctx.fillStyle = f.pressure > 0.7 ? C.red : C.sun; rr(ctx, px + pw * (1 - f.pressure), 5 + hh / 2 + 2, pw * f.pressure, 6, 3); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(fs * 0.8) + 'px ' + FB; ctx.fillText(D(f.score) + ' نقطة', 18, 5 + hh / 2 + 1);
    if (f.state !== 'play') { ctx.fillStyle = 'rgba(14,10,48,0.75)'; ctx.fillRect(0, 0, w, v.r.h); ctx.fillStyle = f.state === 'won' ? C.sun : '#fff'; ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(Math.min(56, v.r.h * 0.14)) + 'px ' + FT; ctx.fillText(f.state === 'won' ? 'حمى الواحة!' : f.state === 'lost' ? 'سقط السور' : 'انتهت الجولة', w / 2, v.r.h / 2); }
  };
  R.drawBoard = function (rc) {
    var ctx = this.ctx, rows = this.views.slice().sort(function (a, b) { return b.lane.done - a.lane.done || b.lane.score - a.lane.score; });
    ctx.save(); ctx.translate(rc.x, rc.y); if (rc.rot) { ctx.translate(rc.w, rc.h); ctx.rotate(Math.PI); }
    ctx.fillStyle = 'rgba(14,10,48,0.6)'; ctx.fillRect(0, 0, rc.w, rc.h);
    var pad = 18; ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = '400 30px ' + FT; ctx.fillText('الترتيب', rc.w - pad, pad + 20);
    rows.forEach(function (v, i) { var y = 70 + i * 62; ctx.fillStyle = 'rgba(36,29,94,0.95)'; rr(ctx, pad, y, rc.w - pad * 2, 54, 14); ctx.fill(); ctx.fillStyle = (v.player && v.player.color) || C.coral; rr(ctx, rc.w - pad - 10, y, 10, 54, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = '400 24px ' + FT; ctx.fillText(D(i + 1) + '. ' + ((v.player && v.player.name) || ''), rc.w - pad - 22, y + 28); ctx.textAlign = 'left'; ctx.font = '700 18px ' + FB; ctx.fillText(D(v.lane.done) + ' / ' + D(v.lane.total), pad + 14, y + 28); });
    ctx.restore();
  };
  R.inView = function (v, fn) { var ctx = this.ctx, r = v.r; ctx.save(); ctx.translate(r.x, r.y); if (r.rot) { ctx.translate(r.w, r.h); ctx.rotate(Math.PI); } fn(ctx); ctx.restore(); };
  R.frame = function (dt, ui) {
    var ctx = this.ctx, d = this.dpr, self = this; this.t += dt;
    if (!this.bg) this.drawBg();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.bg, 0, 0); ctx.setTransform(d, 0, 0, d, 0, 0);
    if (!this.reduce && this.solo) { ctx.strokeStyle = 'rgba(30,16,50,0.6)'; ctx.lineWidth = 2; for (var bd = 0; bd < 3; bd++) { var bxp = ((this.t * (26 + bd * 7) + bd * 300) % (this.W + 80)) - 40, byp = this.H * (0.08 + bd * 0.05) + Math.sin(this.t + bd) * 6, fl2 = Math.sin(this.t * 9 + bd * 2) * 5; ctx.beginPath(); ctx.moveTo(bxp - 9, byp - fl2); ctx.quadraticCurveTo(bxp - 4, byp - 4, bxp, byp); ctx.quadraticCurveTo(bxp + 4, byp - 4, bxp + 9, byp - fl2); ctx.stroke(); } }
    var sh = this.reduce ? 0 : this.shake; if (sh > 0) { ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh); this.shake = Math.max(0, this.shake - dt * 40); }
    for (var i = 0; i < this.views.length; i++) this.drawView(this.views[i], dt, ui && ui[i]);
    if (this.views.length === 3) this.drawBoard(this.rects()[3]);
    this.parts = this.parts.filter(function (p) { p.age += dt; if (p.age > p.life) return false; p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; self.inView(p.v, function (c) { c.fillStyle = p.c; c.globalAlpha = 1 - p.age / p.life; c.fillRect(p.x, p.y, p.s, p.s); c.globalAlpha = 1; }); return true; });
    this.floats = this.floats.filter(function (f) { f.age += dt; if (f.age > 1) return false; self.inView(f.v, function (c) { c.globalAlpha = 1 - f.age; c.fillStyle = f.c; c.font = '400 ' + f.size + 'px ' + FT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.lineWidth = 5; c.strokeStyle = 'rgba(14,10,48,0.8)'; c.strokeText(f.text, f.x, f.y - f.age * 40); c.fillText(f.text, f.x, f.y - f.age * 40); c.globalAlpha = 1; }); return true; });
    this.toasts = this.toasts.filter(function (tt) {
      tt.age += dt; var life = tt.kind === 'bad' ? 3 : 2; if (tt.age > life) return false;
      self.inView(tt.v, function (c) {
        var v = tt.v, F = v.F, a = Math.min(1, tt.age * 6, (life - tt.age) * 4), fs = 16; c.font = '800 ' + fs + 'px ' + FB; c.direction = 'rtl';
        var maxW = Math.min(v.r.w - 24, 560), lines = wrap(c, tt.text, maxW - 30).slice(0, 3), tw = Math.min(maxW, Math.max.apply(null, lines.map(function (l) { return c.measureText(l).width; })) + 32), th = lines.length * 22 + 14;
        var x = v.r.w / 2 - tw / 2, y = F.y + (F.wall - F.y) * 0.5 - th / 2;
        c.globalAlpha = a; c.fillStyle = tt.kind === 'bad' ? 'rgba(255,59,92,0.95)' : tt.kind === 'warn' ? 'rgba(255,201,60,0.95)' : 'rgba(34,195,166,0.95)'; rr(c, x, y, tw, th, 12); c.fill();
        c.fillStyle = tt.kind === 'warn' ? C.ink : '#fff'; c.textAlign = 'center'; c.textBaseline = 'top'; lines.forEach(function (l, i) { c.fillText(l, v.r.w / 2, y + 7 + i * 22); }); c.globalAlpha = 1;
      });
      return true;
    });
    this.views.forEach(function (v) { if (v.lane.perkOffer && !self.opts.noBanner) self.inView(v, function (c) { self.drawPerks(c, v, v.ui); }); });
    if (this.flash > 0) { ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = 'rgba(255,59,92,' + this.flash * 0.35 + ')'; ctx.fillRect(0, 0, this.W, this.H); this.flash = Math.max(0, this.flash - dt * 1.6); }
  };
  AFAL.Oasis.Renderer = Renderer; AFAL.Oasis.COLORS = C; AFAL.Oasis.SCENES = SCENES;
})(window);
