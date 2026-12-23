/* مصنع الفرز: canvas renderer. Draws one or more lanes into rectangles, with all art drawn in code
   (no image files): factory wall, gears, pipes, conveyor, crates, hoppers, sparks. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var C = {
    navy: '#1A1446', navy2: '#241D5E', ink: '#0E0A30', coral: '#FF5A36', coralD: '#B8341A', sun: '#FFC93C', sunD: '#C9921B',
    teal: '#22C3A6', tealD: '#127A68', violet: '#8C6CFF', violetD: '#5338C2', white: '#FFFFFF', red: '#FF3B5C'
  };
  var BIN_COLORS = [[C.coral, C.coralD], [C.teal, C.tealD], [C.sun, C.sunD], [C.violet, C.violetD]];
  var SKINS = {
    'belt-classic': { tread: '#2B2560', tread2: '#352E74', edge: '#6B64B5' },
    'belt-neon': { tread: '#14102F', tread2: '#1E1846', edge: '#22C3A6', glow: '#22C3A6' },
    'belt-gold': { tread: '#3A2A12', tread2: '#4A3618', edge: '#FFC93C', glow: '#FFC93C' }
  };
  var FONT_T = 'Lalezar, "Cairo", sans-serif';
  var FONT_B = '"Cairo", sans-serif';

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function gear(ctx, x, y, r, teeth, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color; ctx.beginPath();
    for (var i = 0; i < teeth * 2; i++) {
      var a = (i / (teeth * 2)) * Math.PI * 2, rad = i % 2 ? r : r * 0.82;
      var a2 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); ctx.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad);
    }
    ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, 7); ctx.fill();
    ctx.restore();
  }
  function fitFont(ctx, text, maxW, size, family, weight) {
    var s = size;
    do { ctx.font = (weight || '') + ' ' + s + 'px ' + family; if (ctx.measureText(text).width <= maxW) break; s -= 1; } while (s > 9);
    return s;
  }

  function Renderer(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.dpr = 1; this.W = 0; this.H = 0; this.t = 0;
    this.views = []; this.parts = []; this.floats = []; this.ghosts = []; this.toasts = [];
    this.shake = 0; this.flash = 0; this.bg = null; this.reduce = false;
  }
  Renderer.prototype.resize = function () {
    var r = this.fixed || this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, g.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    this.bg = null;
    for (var i = 0; i < this.views.length; i++) this.layoutView(this.views[i]);
  };
  Renderer.prototype.setLanes = function (lanes, opts) {
    opts = opts || {};
    this.views = lanes.map(function (ln, i) { return { lane: ln, i: i, player: opts.players ? opts.players[i] : null, pos: {}, bump: [0, 0, 0, 0], beltOff: 0, bannerT: (ln.segs.length > 1 || ln.seg.type !== 'cat') && !opts.noBanner ? 5 : 0 }; });
    this.solo = lanes.length === 1 && !opts.compact;
    this.keys = opts.keys || null;
    this.parts = []; this.floats = []; this.ghosts = []; this.toasts = [];
    this.resize();
  };
  Renderer.prototype.rects = function () {
    var n = this.views.length, W = this.W, H = this.H, land = W > H * 1.05, R = [];
    if (n === 1) R.push({ x: 0, y: 0, w: W, h: H, rot: false });
    else if (n === 2) {
      if (land) { R.push({ x: W / 2, y: 0, w: W / 2, h: H, rot: false }); R.push({ x: 0, y: 0, w: W / 2, h: H, rot: false }); }
      else { R.push({ x: 0, y: H / 2, w: W, h: H / 2, rot: false }); R.push({ x: 0, y: 0, w: W, h: H / 2, rot: true }); }
    } else {
      var hw = W / 2, hh = H / 2;
      R.push({ x: hw, y: hh, w: hw, h: hh, rot: false }); R.push({ x: 0, y: hh, w: hw, h: hh, rot: false });
      R.push({ x: hw, y: 0, w: hw, h: hh, rot: !land }); R.push({ x: 0, y: 0, w: hw, h: hh, rot: !land });
    }
    return R;
  };
  Renderer.prototype.layoutView = function (v) {
    var R = this.rects()[v.i]; v.r = R; v.sizeCache = {}; if (v.si !== v.lane.si) v.binCount = [0, 0, 0, 0]; v.si = v.lane.si; v.k = v.lane.slots.length;
    var w = R.w, h = R.h, solo = this.solo, k = v.lane.slots.length, scene = v.lane.seg.type;
    var mon = scene !== 'cat';
    var narrow = w < h * 0.85;
    var portrait = solo && narrow && !mon;
    var B, bins = [];
    v.mon = null;
    if (!portrait) {
      var top = solo ? Math.min(150, Math.max(92, h * 0.15)) : Math.max(46, h * 0.16);
      if (solo && narrow) top = Math.max(100, h * 0.12);
      if (mon) {
        var mh = solo ? (narrow ? Math.max(96, h * 0.13) : Math.max(70, Math.min(96, h * 0.12))) : Math.max(34, h * 0.13);
        v.mon = { x: Math.max(10, w * 0.04), y: top - (solo ? 6 : 2), w: w - Math.max(10, w * 0.04) * 2, h: mh };
        top += mh + (solo ? 6 : 2);
      }
      var bh = solo ? Math.max(58, Math.min(120, h * (mon ? 0.12 : 0.15), w * 0.11 + (narrow ? 30 : 0))) : Math.max(34, Math.min(80, h * (mon ? 0.12 : 0.16)));
      var chuteW = Math.max(46, Math.min(110, w * 0.1));
      var by = top + (solo ? h * (mon ? 0.035 : 0.08) : h * 0.03) + bh / 2;
      B = { dir: 'h', kx: chuteW + 18, ky: by, ex: w - Math.max(36, w * 0.06), ey: by, h: bh };
      v.chute = { x: 6, y: by - bh / 2 - 6, w: chuteW, h: bh + 30 };
      var areaY = by + bh / 2 + (solo ? Math.max(40, h * 0.06) : Math.max(14, h * 0.05));
      var areaH = h - areaY - (solo ? Math.max(18, h * 0.05) : 8);
      var margin = Math.max(10, w * 0.03), gap = Math.max(8, w * 0.025);
      var cols = k, rows = 1;
      if (solo && narrow && k > 2) { cols = 2; rows = Math.ceil(k / 2); }
      var binH = Math.max(56, Math.min((areaH - gap * (rows - 1)) / rows, solo ? 220 : 150));
      var bw = Math.min(solo ? 250 : 190, (w - margin * 2 - gap * (cols - 1)) / cols);
      var total = bw * cols + gap * (cols - 1), sx = (w - total) / 2;
      for (var s = 0; s < k; s++) {
        var c = s % cols, r = Math.floor(s / cols);
        bins.push({ x: sx + total - bw - c * (bw + gap), y: areaY + r * (binH + gap), w: bw, h: binH, legs: solo && rows === 1 ? areaY + areaH : 0 });
      }
    } else {
      var topV = Math.min(132, Math.max(100, h * 0.13));
      var th = Math.max(118, Math.min(170, w * 0.36));
      var cx = w / 2, chuteH = Math.max(58, Math.min(86, h * 0.09));
      var ky = h - chuteH - Math.max(26, h * 0.03);
      B = { dir: 'v', kx: cx, ky: ky, ex: cx, ey: topV + 20, h: th };
      v.chute = { x: cx - th / 2 - 8, y: ky + 6, w: th + 16, h: chuteH };
      var colR = { x0: cx + th / 2 + 14, x1: w - 8 }, colL = { x0: 8, x1: cx - th / 2 - 14 };
      var rows = Math.ceil(k / 2), y0 = topV + 30, y1 = ky - 4, gapV = 14;
      var bhV = Math.min(250, (y1 - y0 - gapV * (rows - 1)) / rows);
      var span = bhV * rows + gapV * (rows - 1), yStart = y0 + (y1 - y0 - span) / 2;
      for (var s2 = 0; s2 < k; s2++) {
        var right = s2 % 2 === 0, row = Math.floor(s2 / 2), col = right ? colR : colL;
        var hh = bhV, yy = yStart + row * (bhV + gapV);
        if (k === 3 && s2 === 1) { hh = Math.min(260, span); yy = yStart + (span - hh) / 2; }
        bins.push({ x: col.x0, y: yy, w: col.x1 - col.x0, h: hh, legs: 0 });
      }
    }
    B.len = Math.hypot(B.ex - B.kx, B.ey - B.ky);
    B.ang = Math.atan2(B.ey - B.ky, B.ex - B.kx);
    v.belt = B; v.bins = bins; v.binCount = v.binCount || [0, 0, 0, 0];
  };
  Renderer.prototype.beltPos = function (v, nx) { var B = v.belt; return { x: B.kx + (B.ex - B.kx) * nx, y: B.ky + (B.ey - B.ky) * nx }; };
  Renderer.prototype.beltX = function (v, nx) { return this.beltPos(v, nx).x; };
  /* screen point -> {view, x, y} in lane-local coords */
  Renderer.prototype.hit = function (px, py) {
    for (var i = 0; i < this.views.length; i++) {
      var v = this.views[i], R = v.r;
      if (px >= R.x && px <= R.x + R.w && py >= R.y && py <= R.y + R.h) {
        var x = px - R.x, y = py - R.y;
        if (R.rot) { x = R.w - x; y = R.h - y; }
        return { v: v, x: x, y: y };
      }
    }
    return null;
  };
  Renderer.prototype.slotAt = function (v, x, y) {
    for (var s = 0; s < v.bins.length; s++) { var b = v.bins[s]; if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 30 && y <= b.y + b.h + 10) return s; }
    var c = v.chute; if (x >= c.x - 6 && x <= c.x + c.w + 10 && y >= c.y - 20 && y <= c.y + c.h + 40) return -1;
    return null;
  };
  Renderer.prototype.itemAt = function (v, x, y) {
    var best = null, bd = 1e9;
    for (var id in v.pos) {
      var p = v.pos[id]; if (!p.live) continue;
      var dx = Math.abs(x - p.x), dy = Math.abs(y - p.y);
      if (dx < p.w / 2 + 12 && dy < p.h / 2 + 14 && dx + dy < bd) { bd = dx + dy; best = +id; }
    }
    return best;
  };

  /* ---------- effects API (called by the game on lane events) ---------- */
  Renderer.prototype.toLocal = function (v, x, y) { return { x: x, y: y }; };
  Renderer.prototype.sparks = function (v, x, y, n, colors, power) {
    if (this.reduce) n = Math.ceil(n / 3);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (power || 1) * (120 + Math.random() * 320);
      this.parts.push({ v: v, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140, life: 0.5 + Math.random() * 0.5, age: 0, c: colors[i % colors.length], s: 2 + Math.random() * 3 });
    }
  };
  Renderer.prototype.floatText = function (v, x, y, text, color, size) { this.floats.push({ v: v, x: x, y: y, text: text, c: color, age: 0, size: size || 26 }); };
  Renderer.prototype.toast = function (v, text, kind) { this.toasts = this.toasts.filter(function (t) { return t.v !== v; }); this.toasts.push({ v: v, text: text, kind: kind || 'bad', age: 0 }); };
  Renderer.prototype.ghost = function (v, item, from, toSlot, ok, held) {
    var to;
    if (toSlot === -1) to = { x: v.chute.x + v.chute.w / 2, y: v.chute.y + v.chute.h };
    else { var b = v.bins[toSlot]; to = { x: b.x + b.w / 2, y: b.y + 4 }; }   // the mouth of the bin: the label plate stays readable
    this.ghosts.push({ v: v, item: item, x0: from.x, y0: from.y, x1: to.x, y1: to.y, w: from.w, h: from.h, age: 0, dur: held ? 0.16 : 0.26, ok: ok, slot: toSlot });
  };
  Renderer.prototype.onEvent = function (v, e) {
    var p = e.item ? v.pos[e.item.id] : null;
    var from = p ? { x: p.x, y: p.y, w: p.w, h: p.h } : { x: this.beltPos(v, 0).x, y: this.beltPos(v, 0).y, w: 80, h: 50 };
    if (e.type === 'correct') {
      if (e.slot >= 0) { this.ghost(v, e.item, from, e.slot, true, p && p.held); }
      else if (p) this.ghost(v, e.item, from, -1, true, p.held);
    } else if (e.type === 'wrong') {
      this.ghost(v, e.item, from, e.slot, false, p && p.held);
      this.shake = Math.max(this.shake, 9); this.flash = 0.35;
      this.toast(v, e.text, 'bad');
    } else if (e.type === 'miss') {
      this.shake = Math.max(this.shake, 6); this.flash = 0.25;
      this.toast(v, 'فاتك: ' + e.text, 'bad');
    } else if (e.type === 'swap') {
      this.toast(v, 'تبديل! غيّرت الحاويات أماكنها', 'warn');
      for (var s = 0; s < v.bump.length; s++) v.bump[s] = 1;
    } else if (e.type === 'rush') this.toast(v, 'اندفاع! السير أسرع', 'warn');
    else if (e.type === 'freeze') this.toast(v, 'تجميد السير 4 ثوانٍ', 'good');
    else if (e.type === 'valve') this.toast(v, 'خفّض الصمام الضغط', 'good');
    if (p) p.live = false;
  };

  /* ---------- drawing ---------- */
  Renderer.prototype.drawBg = function () {
    var W = this.W, H = this.H, d = this.dpr;
    var c = document.createElement('canvas'); c.width = Math.round(W * d); c.height = Math.round(H * d);
    var x = c.getContext('2d'); x.scale(d, d);
    var gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2A2170'); gr.addColorStop(0.55, '#1A1446'); gr.addColorStop(1, '#120E38');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    // wall panels
    x.strokeStyle = 'rgba(255,255,255,0.035)'; x.lineWidth = 2;
    var pw = 120, ph = 70;
    for (var yy = 0; yy < H; yy += ph) for (var xx = ((yy / ph) % 2) * pw / 2 - pw; xx < W; xx += pw) { x.strokeRect(xx + 3, yy + 3, pw - 6, ph - 6); }
    // pipes
    function pipe(y, col) {
      x.fillStyle = col; x.fillRect(0, y, W, 14);
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y + 2, W, 3);
      for (var px = 40; px < W; px += 180) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px, y - 4, 16, 22); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(px + 2, y - 3, 4, 20); }
    }
    pipe(H * 0.06, '#3B3290'); pipe(H * 0.11 + 10, '#5A2E6E');
    // lamp glows
    for (var lx = W * 0.15; lx < W; lx += W * 0.35) {
      var rg = x.createRadialGradient(lx, 0, 10, lx, H * 0.2, H * 0.6);
      rg.addColorStop(0, 'rgba(255,201,60,0.18)'); rg.addColorStop(1, 'rgba(255,201,60,0)');
      x.fillStyle = rg; x.fillRect(0, 0, W, H);
    }
    // floor
    var fy = H * 0.86;
    var fg = x.createLinearGradient(0, fy, 0, H); fg.addColorStop(0, '#0E0A30'); fg.addColorStop(1, '#07051C');
    x.fillStyle = fg; x.fillRect(0, fy, W, H - fy);
    x.save(); x.beginPath(); x.rect(0, fy, W, 10); x.clip();
    for (var sx = -20; sx < W + 20; sx += 28) { x.fillStyle = (sx / 28) % 2 ? C.sun : C.ink; x.beginPath(); x.moveTo(sx, fy); x.lineTo(sx + 14, fy); x.lineTo(sx + 4, fy + 10); x.lineTo(sx - 10, fy + 10); x.fill(); }
    x.restore();
    this.bg = c;
  };

  Renderer.prototype.drawCrate = function (ctx, item, cx, cy, w, h, opts) {
    opts = opts || {};
    ctx.save(); ctx.translate(cx, cy); if (opts.rot) ctx.rotate(opts.rot); if (opts.scale) ctx.scale(opts.scale, opts.scale);
    var x = -w / 2, y = -h / 2;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, x + 3, y + 7, w, h, 10); ctx.fill();
    var body = ctx.createLinearGradient(0, y, 0, y + h);
    if (item.golden) { body.addColorStop(0, '#FFE58A'); body.addColorStop(0.5, '#FFC93C'); body.addColorStop(1, '#D9971E'); }
    else { body.addColorStop(0, '#F4C27E'); body.addColorStop(1, '#C98A45'); }
    ctx.fillStyle = body; rr(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = item.golden ? '#9C6A0E' : '#8A5A2B'; ctx.lineWidth = 2.5; ctx.stroke();
    // flaps & tape
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 4, y + h * 0.18, w - 8, 2);
    ctx.fillStyle = item.golden ? 'rgba(255,255,255,0.35)' : 'rgba(255,240,200,0.55)'; ctx.fillRect(-w * 0.07, y, w * 0.14, h * 0.2);
    if (opts.fog) {
      // tarp cover until the scanner reveals it
      var tg = ctx.createLinearGradient(0, y, 0, y + h); tg.addColorStop(0, '#3D3594'); tg.addColorStop(1, '#241D5E');
      ctx.fillStyle = tg; rr(ctx, x - 2, y - 2, w + 4, h + 4, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
      for (var f = 1; f < 4; f++) { ctx.beginPath(); ctx.moveTo(x + (w * f) / 4, y); ctx.quadraticCurveTo(x + (w * f) / 4 + 6, 0, x + (w * f) / 4, y + h); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '400 ' + Math.round(h * 0.5) + 'px ' + FONT_T; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
      ctx.fillText('؟', 0, 2);
    } else {
      // label plate
      var lw = w - 12, lh = h * 0.62;
      ctx.fillStyle = '#FFFDF6'; rr(ctx, -lw / 2, y + h * 0.27, lw, lh, 8); ctx.fill();
      ctx.fillStyle = C.navy; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
      var lbl = crateLabel(item); fitFont(ctx, lbl, lw - 10, Math.round(lh * 0.66), FONT_B, '900');
      ctx.fillText(lbl, 0, y + h * 0.27 + lh / 2 + 1);
    }
    if (item.golden && !this.reduce) {
      var s = (Math.sin(this.t * 6 + item.id) + 1) / 2;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + s * 0.5) + ')';
      ctx.beginPath(); var sx = x + w - 10, sy = y + 8, r = 4 + s * 3;
      ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r * 0.3, sy - r * 0.3); ctx.lineTo(sx + r, sy); ctx.lineTo(sx + r * 0.3, sy + r * 0.3); ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r * 0.3, sy + r * 0.3); ctx.lineTo(sx - r, sy); ctx.lineTo(sx - r * 0.3, sy - r * 0.3); ctx.fill();
    }
    if (opts.sel) { ctx.strokeStyle = C.sun; ctx.lineWidth = 4; rr(ctx, x - 5, y - 5, w + 10, h + 10, 14); ctx.stroke(); }
    ctx.restore();
  };

  function crateLabel(it) { return it.type === 'mcq' ? 'سؤال ' + AFAL.ar.toArabicDigits(it.num || 1) : (it.short || it.text); }
  Renderer.prototype.crateSize = function (v, text) {
    var c = v.sizeCache[text]; if (c) return c;
    var ctx = this.ctx, B = v.belt, L = v.lane.L;
    var sp = B.len * (L.gap * 0.82) / L.travel;            // smallest distance between two crates, px
    var w, h;
    if (B.dir === 'v') {
      h = Math.max(34, Math.min(60, sp * 0.62)); w = B.h * 0.86;
    } else {
      h = Math.min(B.h * 0.78, Math.max(30, sp * 0.62));
      ctx.font = '900 ' + Math.round(h * 0.4) + 'px ' + FONT_B;
      w = Math.max(h * 1.1, Math.min(h * 2.6, Math.max(h * 1.1, sp * 0.9), ctx.measureText(text).width + h * 0.5));
    }
    return (v.sizeCache[text] = { w: w, h: h });
  };

  Renderer.prototype.drawView = function (v, dt, ui) {
    var ctx = this.ctx, ln = v.lane, R = v.r, B = v.belt, w = R.w, h = R.h, t = this.t;
    if (v.si !== ln.si || v.k !== ln.slots.length) { this.layoutView(v); R = v.r; B = v.belt; v.bannerT = 2.4; }
    var skin = SKINS[this.skin || (AFAL.save.data && AFAL.save.data.equipped.belt) || 'belt-classic'] || SKINS['belt-classic'];
    var moving = ln.frozen <= 0 && ln.state === 'play';
    ctx.save();
    ctx.translate(R.x, R.y);
    if (R.rot) { ctx.translate(w, h); ctx.rotate(Math.PI); }
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    if (this.views.length > 1) {
      var pc = v.player && v.player.color || C.coral;
      ctx.fillStyle = 'rgba(14,10,48,0.35)'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = pc; ctx.globalAlpha = 0.6; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4); ctx.globalAlpha = 1;
    }
    // gears behind
    var gr = (B.dir === 'v' ? 90 : B.h * 1.1), spin = moving ? 1 : 0;
    v.gearA = (v.gearA || 0) + dt * 0.5 * spin;
    if (B.dir === 'h') {
      gear(ctx, w * 0.78, B.ky - B.h * 0.8, gr, 10, v.gearA, 'rgba(140,108,255,0.12)');
      gear(ctx, w * 0.62, B.ky - B.h * 1.05, gr * 0.6, 8, -v.gearA * 1.6, 'rgba(255,90,54,0.12)');
    } else {
      gear(ctx, w * 0.15, h * 0.3, gr, 10, v.gearA, 'rgba(140,108,255,0.10)');
      gear(ctx, w * 0.88, h * 0.62, gr * 0.7, 8, -v.gearA * 1.5, 'rgba(255,90,54,0.10)');
    }
    this.drawAmbient(ctx, v, w, h, dt, moving);
    // belt support legs
    if (B.dir === 'h' && this.solo) {
      for (var lx = B.kx + 30; lx < B.ex; lx += Math.max(160, B.len / 4)) {
        ctx.fillStyle = '#100C34'; ctx.fillRect(lx - 7, B.ky + B.h / 2 + 10, 14, h * 0.86 - (B.ky + B.h / 2 + 10));
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(lx - 7, B.ky + B.h / 2 + 10, 3, h * 0.86 - (B.ky + B.h / 2 + 10));
      }
    }

    // ---- conveyor, drawn in belt frame: x from 0 (chute end) to len (entrance) ----
    var len = B.len, th = B.h;
    ctx.save(); ctx.translate(B.kx, B.ky); ctx.rotate(B.ang);
    var hw = B.dir === 'v' ? 34 : Math.max(48, w * 0.07);
    // frame + shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, -12, th / 2 - 2, len + 18, 22, 8); ctx.fill();
    ctx.fillStyle = C.ink; rr(ctx, -14, -th / 2 - 7, len + 22, th + 20, 12); ctx.fill();
    // tread
    if (moving) v.beltOff = (v.beltOff + ln.speed() * len * dt) % 36;
    ctx.save(); rr(ctx, -6, -th / 2, len + 6, th, 8); ctx.clip();
    var tg = ctx.createLinearGradient(0, -th / 2, 0, th / 2); tg.addColorStop(0, skin.tread2); tg.addColorStop(0.5, skin.tread); tg.addColorStop(1, '#1B1650');
    ctx.fillStyle = tg; ctx.fillRect(-6, -th / 2, len + 12, th);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (var sx = -36 - v.beltOff; sx < len + 36; sx += 36) ctx.fillRect(sx, -th / 2, 4, th);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (var sx2 = -36 - v.beltOff; sx2 < len + 36; sx2 += 36) ctx.fillRect(sx2 + 4, -th / 2, 2, th);
    if (ln.frozen > 0) { ctx.fillStyle = 'rgba(160,220,255,0.28)'; ctx.fillRect(-6, -th / 2, len + 12, th); }
    if (ln.L.mods.fog) {
      var fgd = ctx.createLinearGradient(len * 0.5 - 30, 0, len * 0.5 + 30, 0);
      fgd.addColorStop(0, 'rgba(34,195,166,0)'); fgd.addColorStop(0.5, 'rgba(34,195,166,0.4)'); fgd.addColorStop(1, 'rgba(34,195,166,0)');
      ctx.fillStyle = fgd; ctx.fillRect(len * 0.5 - 30, -th / 2, 60, th);
    }
    // soft light down the middle
    var lg = ctx.createLinearGradient(0, -th / 2, 0, th / 2); lg.addColorStop(0, 'rgba(255,255,255,0.10)'); lg.addColorStop(0.3, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = lg; ctx.fillRect(-6, -th / 2, len + 12, th);
    ctx.restore();
    ctx.fillStyle = skin.edge; ctx.fillRect(-6, -th / 2 - 3, len + 8, 3); ctx.fillRect(-6, th / 2, len + 8, 3);
    if (skin.glow) { ctx.shadowColor = skin.glow; ctx.shadowBlur = 16; ctx.fillRect(-6, th / 2, len + 8, 2); ctx.fillRect(-6, -th / 2 - 3, len + 8, 2); ctx.shadowBlur = 0; }
    // rollers
    var step = Math.max(56, len / 9), ra = -v.beltOff / 6;
    for (var rx = 10; rx < len; rx += step) {
      ctx.fillStyle = '#4A4398'; ctx.beginPath(); ctx.arc(rx, th / 2 + 9, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(rx + Math.cos(ra) * 5, th / 2 + 9 + Math.sin(ra) * 5); ctx.lineTo(rx - Math.cos(ra) * 5, th / 2 + 9 - Math.sin(ra) * 5); ctx.stroke();
    }
    if (ln.L.mods.fog) { ctx.fillStyle = '#463DA6'; rr(ctx, len * 0.5 - 22, -th / 2 - 26, 44, 18, 6); ctx.fill(); ctx.fillStyle = C.teal; ctx.fillRect(len * 0.5 - 14, -th / 2 - 12, 28, 4); }
    ctx.restore();
    // reject chute
    var ch = v.chute;
    ctx.fillStyle = C.ink; rr(ctx, ch.x, ch.y, ch.w, ch.h, 14); ctx.fill();
    var hg = ctx.createLinearGradient(0, ch.y, 0, ch.y + ch.h); hg.addColorStop(0, '#05030F'); hg.addColorStop(1, '#221A5A');
    ctx.fillStyle = hg; rr(ctx, ch.x + 8, ch.y + 18, ch.w - 16, ch.h - 26, 10); ctx.fill();
    ctx.save(); rr(ctx, ch.x, ch.y, ch.w, 14, 6); ctx.clip();
    for (var hx2 = ch.x - 20; hx2 < ch.x + ch.w + 20; hx2 += 16) { ctx.fillStyle = ((hx2 - ch.x) / 16 | 0) % 2 ? C.sun : C.ink; ctx.beginPath(); ctx.moveTo(hx2, ch.y); ctx.lineTo(hx2 + 8, ch.y); ctx.lineTo(hx2, ch.y + 14); ctx.lineTo(hx2 - 8, ch.y + 14); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.direction = 'rtl';
    var keyR = ui && ui.keys && ui.keys.reject;
    if (B.dir === 'h') {
      ctx.textBaseline = 'top';
      var clab = ln.seg.type === 'cat' ? 'لا ينتمي' : ln.seg.type === 'tf' ? 'فاتتك' : '';
      var cfs = fitFont(ctx, clab || 'x', ch.w - 4, Math.round(Math.min(22, ch.w * 0.26)), FONT_T, '400');
      if (clab) ctx.fillText(clab, ch.x + ch.w / 2, ch.y + ch.h + 6);
      if (keyR && ln.seg.type === 'cat') this.keyBadge(ctx, ch.x + ch.w / 2, ch.y + ch.h + 12 + cfs, keyR);
    } else {
      ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
      fitFont(ctx, 'لا ينتمي ✕', ch.w - 30, 22, FONT_T, '400');
      ctx.fillText('لا ينتمي ✕', ch.x + ch.w / 2, ch.y + ch.h / 2 + 6);
    }

    // bins
    for (var s = 0; s < v.bins.length; s++) this.drawBin(ctx, v, s, ui && ui.dragSlot === s, ui);

    if (v.mon) this.drawMonitor(ctx, v);
    if (ln.seg.type === 'mcq') this.drawGate(ctx, v);
    // crates
    var front = ln.front(), seen = {};
    for (var i = 0; i < ln.items.length; i++) {
      var it = ln.items[i]; if (it.st === 'gone') continue;
      var sz = this.crateSize(v, crateLabel(it)), bp = this.beltPos(v, Math.max(0, it.x));
      var cx = bp.x, cy = bp.y - (B.dir === 'h' ? 2 : 0);
      var held = it.st === 'held' && ui && ui.held && ui.held.id === it.id && ui.held.v === v;
      if (held) { cx = ui.held.x; cy = ui.held.y - (ui.touchLift || 0); }
      var p = v.pos[it.id] || (v.pos[it.id] = {});
      p.x = cx; p.y = cy; p.w = sz.w; p.h = sz.h; p.live = true; p.held = held; seen[it.id] = 1;
      if (!held && it.x > 1.25) continue;
      var fog = ln.L.mods.fog && it.x > 0.5 && !held;
      var wob = this.reduce || !moving ? 0 : Math.sin(t * 7 + it.wob) * 0.025;
      var isFront = it === front && !held && !fog;
      if (isFront) {
        var pulse = (Math.sin(t * 7) + 1) / 2;
        ctx.strokeStyle = 'rgba(255,201,60,' + (0.45 + pulse * 0.5) + ')'; ctx.lineWidth = 4;
        rr(ctx, cx - sz.w / 2 - 6 - pulse * 2, cy - sz.h / 2 - 6 - pulse * 2, sz.w + 12 + pulse * 4, sz.h + 12 + pulse * 4, 14); ctx.stroke();
      }
      this.drawCrate(ctx, it, cx, cy, sz.w, sz.h, { rot: held ? 0.06 : wob, fog: fog, scale: held ? 1.12 : 1, sel: (ui && ui.sel === it.id && ui.selV === v) || held });
      if (isFront && B.dir === 'h') {
        var bob = Math.sin(t * 6) * 3;
        ctx.fillStyle = C.sun; ctx.beginPath();
        ctx.moveTo(cx, cy - sz.h / 2 - 10 + bob); ctx.lineTo(cx - 9, cy - sz.h / 2 - 22 + bob); ctx.lineTo(cx + 9, cy - sz.h / 2 - 22 + bob); ctx.fill();
      }
    }
    for (var id in v.pos) if (!seen[id]) delete v.pos[id];
    this.drawMachine(ctx, v, hw);
    // machine light + spark mark (upright)
    var ep = { x: B.ex + Math.cos(B.ang) * (hw * 0.5 + 6), y: B.ey + Math.sin(B.ang) * (hw * 0.5 + 6) };
    var blink = (Math.sin(t * 5) + 1) / 2;
    ctx.fillStyle = ln.rush > 0 ? 'rgba(255,59,92,' + (0.5 + blink / 2) + ')' : 'rgba(34,195,166,' + (0.5 + blink / 2) + ')';
    if (B.dir === 'h') { ctx.beginPath(); ctx.arc(ep.x, B.ky - th * 0.72, 6, 0, 7); ctx.fill(); }
    ctx.save(); ctx.translate(B.dir === 'h' ? ep.x : B.ex + th * 0.62, B.dir === 'h' ? B.ky + th * 0.55 : B.ey + 6);
    var ms = B.dir === 'h' ? Math.min(1, hw / 70) : 0.8; ctx.scale(ms, ms);
    ctx.fillStyle = C.coral; rr(ctx, -16, -16, 32, 32, 9); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(0, -6); ctx.lineTo(8, 4); ctx.stroke();
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(0, 10, 2.6, 0, 7); ctx.fill(); ctx.restore();

    if (ln.frozen > 0) {
      ctx.fillStyle = 'rgba(200,235,255,0.95)'; ctx.font = '400 26px ' + FONT_T; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.direction = 'rtl';
      var fp = this.beltPos(v, 0.5);
      ctx.fillText('متجمّد ' + AFAL.ar.toArabicDigits(Math.ceil(ln.frozen)), fp.x, B.dir === 'h' ? B.ky - th / 2 - 10 : fp.y);
    }
    if (this.views.length > 1) this.drawMiniHud(ctx, v);
    if (v.bannerT > 0) { v.bannerT -= dt; this.drawBanner(ctx, v); }
    ctx.restore();
  };

  function wrapLines(ctx, text, maxW) {
    if (AFAL.i18n) text = AFAL.i18n.t(text);   // translate the whole sentence before splitting it into lines
    var words = text.split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) { var t = cur ? cur + ' ' + words[i] : words[i]; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }
  var SCENES = {
    cat: ['محطة الفرز', 'ضع كل صندوق في حاويته'],
    tf: ['خط الختم', 'العبارة صائبة أم خاطئة؟'],
    mcq: ['سكة التحويل', 'سيتوقف الصندوق، اختر الإجابة الصحيحة']
  };
  Renderer.prototype.drawMonitor = function (ctx, v) {
    var m = v.mon, ln = v.lane, f = ln.front() || ln.items[0], t = this.t;
    ctx.fillStyle = C.ink; rr(ctx, m.x - 6, m.y - 6, m.w + 12, m.h + 12, 16); ctx.fill();
    var gr = ctx.createLinearGradient(0, m.y, 0, m.y + m.h); gr.addColorStop(0, '#0B2A3A'); gr.addColorStop(1, '#081B2A');
    ctx.fillStyle = gr; rr(ctx, m.x, m.y, m.w, m.h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(34,195,166,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rr(ctx, m.x, m.y, m.w, m.h, 12); ctx.clip();
    ctx.fillStyle = 'rgba(34,195,166,0.05)'; for (var yy = m.y; yy < m.y + m.h; yy += 4) ctx.fillRect(m.x, yy, m.w, 1);
    ctx.restore();
    var sc = SCENES[ln.seg.type];
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    var small = Math.round(Math.max(11, Math.min(15, m.h * 0.18)));
    ctx.fillStyle = C.teal; ctx.font = '800 ' + small + 'px ' + FONT_B;
    ctx.fillText(sc[1] + (f && ln.seg.type !== 'cat' ? '  ·  سؤال ' + AFAL.ar.toArabicDigits(f.num || 1) : ''), m.x + m.w - 14, m.y + 8);
    var text = f ? f.text : 'انتظر الصندوق التالي…';
    var fs = Math.round(Math.max(13, Math.min(30, m.h * 0.34))), lines;
    do { ctx.font = '900 ' + fs + 'px ' + FONT_B; lines = wrapLines(ctx, text, m.w - 28); fs--; } while ((lines.length * fs * 1.3 > m.h - small - 14) && fs > 11);
    ctx.fillStyle = f ? '#FFFFFF' : 'rgba(255,255,255,0.5)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var lh = (fs + 1) * 1.3, y0 = m.y + small + 10 + (m.h - small - 10) / 2 - (lines.length - 1) * lh / 2;
    lines.forEach(function (l, i) { ctx.fillText(l, m.x + m.w / 2, y0 + i * lh); });
    if (f && ln.seg.type === 'mcq' && !ln.L.exam) {
      var limit = (7 + 2 * ln.seg.k) * (ln.L.travel / 10), k = Math.max(0, 1 - f.wait / limit);
      ctx.fillStyle = k < 0.3 ? C.red : C.sun; ctx.fillRect(m.x + m.w * (1 - k), m.y + m.h - 4, m.w * k, 4);
    }
  };
  Renderer.prototype.drawGate = function (ctx, v) {
    var p = this.beltPos(v, AFAL.SortFactory.MCQ_STOP), B = v.belt, x = p.x - 40, top = B.ky - B.h / 2 - 34;
    ctx.fillStyle = '#463DA6'; rr(ctx, x - 8, top, 16, B.h + 40, 5); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(x - 4, top + 6, 8, B.h + 28); ctx.clip();
    for (var yy = top - 10; yy < top + B.h + 40; yy += 14) { ctx.fillStyle = ((yy - top) / 14 | 0) % 2 ? C.sun : C.ink; ctx.fillRect(x - 4, yy, 8, 7); }
    ctx.restore();
    var waiting = v.lane.items.some(function (it) { return it.x <= AFAL.SortFactory.MCQ_STOP + 0.001; });
    ctx.fillStyle = waiting ? (Math.sin(this.t * 8) > 0 ? C.red : '#7A1B2C') : C.teal; ctx.beginPath(); ctx.arc(x, top - 2, 7, 0, 7); ctx.fill();
  };
  Renderer.prototype.drawBanner = function (ctx, v) {
    var sc = SCENES[v.lane.seg.type], w = v.r.w, h = v.r.h, a = Math.min(1, v.bannerT * 3);
    var bh = Math.min(120, h * 0.22), y = h * 0.42 - bh / 2;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(14,10,48,0.88)'; ctx.fillRect(0, y, w, bh);
    ctx.fillStyle = C.coral; ctx.fillRect(0, y, w, 5); ctx.fillRect(0, y + bh - 5, w, 5);
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    var segN = v.lane.segs.length > 1 ? 'مشهد ' + AFAL.ar.toArabicDigits(v.lane.si + 1) + ' من ' + AFAL.ar.toArabicDigits(v.lane.segs.length) + ' · ' : '';
    fitFont(ctx, sc[0], w - 40, Math.round(bh * 0.42), FONT_T, '400'); ctx.fillText(sc[0], w / 2, y + bh * 0.4);
    ctx.fillStyle = C.sun; fitFont(ctx, segN + sc[1], w - 40, Math.round(bh * 0.18), FONT_B, '800'); ctx.fillText(segN + sc[1], w / 2, y + bh * 0.76);
    ctx.globalAlpha = 1;
  };
  Renderer.prototype.drawMachine = function (ctx, v, hw) {
    var B = v.belt, len = B.len, th = B.h;
    ctx.save(); ctx.translate(B.kx, B.ky); ctx.rotate(B.ang);
    // entrance machine
    var mg = ctx.createLinearGradient(len, 0, len + hw, 0); mg.addColorStop(0, '#463DA6'); mg.addColorStop(1, '#2A2370');
    var hs = B.dir === 'v' ? 0.62 : 0.95;
    ctx.fillStyle = mg; rr(ctx, len - 10, -th * hs, hw + 40, th * hs * 2, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(len - 2, -th * hs + 6, 4, th * hs * 2 - 12);
    ctx.fillStyle = C.ink; rr(ctx, len - 12, -th / 2 - 5, 18, th + 10, 6); ctx.fill();
    ctx.restore();
  };
  Renderer.prototype.drawAmbient = function (ctx, v, w, h, dt, moving) {
    if (this.reduce) return;
    var t = this.t, a = v.amb;
    if (!a) {
      a = v.amb = { puffs: [], dust: [], vents: [w * 0.08, w * 0.5, w * 0.93], next: 0 };
      for (var i = 0; i < 18; i++) a.dust.push({ x: Math.random() * w, y: Math.random() * h * 0.8, s: 0.6 + Math.random() * 1.6, v: 4 + Math.random() * 10, ph: Math.random() * 7 });
    }
    // warning lamps along the top, blinking in turn while the line runs
    var nl = Math.max(2, Math.round(w / 260));
    for (var l = 0; l < nl; l++) {
      var lx = (l + 0.5) * w / nl, ly = Math.min(26, h * 0.05), on = moving && Math.sin(t * 3 + l * 1.7) > 0.55;
      ctx.fillStyle = '#100C34'; ctx.fillRect(lx - 9, ly - 12, 18, 8);
      ctx.fillStyle = on ? '#FFC93C' : 'rgba(255,201,60,0.25)'; ctx.beginPath(); ctx.arc(lx, ly, 6, Math.PI, 0); ctx.fill();
      if (on) { var rg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 70); rg.addColorStop(0, 'rgba(255,201,60,0.28)'); rg.addColorStop(1, 'rgba(255,201,60,0)'); ctx.fillStyle = rg; ctx.fillRect(lx - 70, ly - 20, 140, 110); }
    }
    // steam puffs from wall vents
    a.next -= dt;
    if (moving && a.next <= 0 && a.puffs.length < 14) { var vx = a.vents[(Math.random() * a.vents.length) | 0]; a.puffs.push({ x: vx, y: h * 0.86, r: 8, age: 0, life: 2.2 + Math.random() }); a.next = 0.35 + Math.random() * 0.5; }
    for (var p = a.puffs.length - 1; p >= 0; p--) {
      var pf = a.puffs[p]; pf.age += dt; if (pf.age > pf.life) { a.puffs.splice(p, 1); continue; }
      var k = pf.age / pf.life; ctx.fillStyle = 'rgba(220,214,255,' + (0.16 * (1 - k)) + ')';
      ctx.beginPath(); ctx.arc(pf.x + Math.sin(pf.age * 2 + p) * 10, pf.y - k * h * 0.35, pf.r + k * 34, 0, 7); ctx.fill();
    }
    // vents themselves
    for (var q = 0; q < a.vents.length; q++) { ctx.fillStyle = '#0B0828'; rr(ctx, a.vents[q] - 16, h * 0.86 - 8, 32, 10, 4); ctx.fill(); }
    // dust drifting in the lamp light
    ctx.fillStyle = 'rgba(255,240,200,0.35)';
    for (var d = 0; d < a.dust.length; d++) { var du = a.dust[d]; du.y -= du.v * dt * 0.4; du.x += Math.sin(t * 0.7 + du.ph) * dt * 6; if (du.y < 0) { du.y = h * 0.8; du.x = Math.random() * w; } ctx.fillRect(du.x, du.y, du.s, du.s); }
  };

  Renderer.prototype.drawBin = function (ctx, v, s, hot, ui) {
    var b = v.bins[s], ln = v.lane, sc0 = ln.seg.type, bin = ln.binOfSlot(s), bi = sc0 === 'cat' ? ln.slots[s] : s;
    var col = BIN_COLORS[(sc0 === 'tf' ? (bin.key === 't' ? 1 : 0) : bi) % 4];
    if (bin.empty) ctx.globalAlpha = 0.3;
    v.bump[s] = Math.max(0, (v.bump[s] || 0) - 0.05);
    var bump = v.bump[s], x = b.x, y = b.y, w = b.w, h = b.h;
    // stand legs to the floor
    if (b.legs && b.legs > y + h) {
      ctx.fillStyle = '#100C34';
      ctx.fillRect(x + w * 0.2, y + h - 4, 10, b.legs - (y + h) + 4); ctx.fillRect(x + w * 0.8 - 10, y + h - 4, 10, b.legs - (y + h) + 4);
      ctx.fillRect(x + w * 0.2, b.legs - 6, w * 0.6, 6);
    }
    ctx.save();
    var sc = 1 + bump * 0.06; ctx.translate(x + w / 2, y + h); ctx.scale(sc, 2 - sc); ctx.translate(-(x + w / 2), -(y + h));
    if (hot) { ctx.shadowColor = C.sun; ctx.shadowBlur = 28; }
    var inset = Math.min(w * 0.1, 18);
    // shadow + body
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.moveTo(x + 5, y + 12); ctx.lineTo(x + w + 5, y + 12); ctx.lineTo(x + w - inset + 5, y + h + 6); ctx.lineTo(x + inset + 5, y + h + 6); ctx.fill();
    var bg = ctx.createLinearGradient(x, 0, x + w, 0); bg.addColorStop(0, col[1]); bg.addColorStop(0.18, col[0]); bg.addColorStop(0.55, col[0]); bg.addColorStop(1, col[1]);
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + w, y + 8); ctx.lineTo(x + w - inset, y + h); ctx.lineTo(x + inset, y + h); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    // panel seams + rivets
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + inset * 0.5 + 4, y + h * 0.78); ctx.lineTo(x + w - inset * 0.5 - 4, y + h * 0.78); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    [[x + 12, y + 22], [x + w - 12, y + 22], [x + inset + 8, y + h - 12], [x + w - inset - 8, y + h - 12]].forEach(function (r) { ctx.beginPath(); ctx.arc(r[0], r[1], 3, 0, 7); ctx.fill(); });
    // rim + dark mouth with crates peeking out
    ctx.fillStyle = C.ink; rr(ctx, x - 5, y - 4, w + 10, 20, 9); ctx.fill();
    ctx.fillStyle = '#05030F'; rr(ctx, x + 6, y + 1, w - 12, 10, 5); ctx.fill();
    var cnt = Math.min(6, v.binCount[bi] || 0);
    for (var c = 0; c < cnt; c++) {
      var cxp = x + 14 + ((c * 37) % Math.max(20, w - 40)), cw = Math.min(26, w * 0.18);
      ctx.fillStyle = c % 2 ? '#C98A45' : '#E0A866'; rr(ctx, cxp, y - 10 - (c % 2) * 4, cw, 14, 3); ctx.fill();
    }
    ctx.fillStyle = C.ink; rr(ctx, x - 5, y + 6, w + 10, 10, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x, y + 7, w, 2);
    // status light
    ctx.fillStyle = bump > 0.1 ? '#FFFFFF' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x + w / 2, y + 26, 5 + bump * 3, 0, 7); ctx.fill();
    // label plate
    var pw = w - inset * 2 - 10, ph = Math.max(30, Math.min(h * 0.36, 66)), py = y + Math.max(38, h * 0.26);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, x + (w - pw) / 2, py + 3, pw, ph, 10); ctx.fill();
    if (bump > 0.05) { ctx.save(); ctx.globalAlpha = bump; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3 + bump * 4; rr(ctx, x + (w - pw) / 2 - 3, py - 3, pw + 6, ph + 6, 12); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#FFFDF6'; rr(ctx, x + (w - pw) / 2, py, pw, ph, 10); ctx.fill();
    ctx.fillStyle = C.navy; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    fitFont(ctx, bin.label, pw - 12, Math.round(Math.min(ph * 0.6, 34)), FONT_T, '400');
    ctx.fillText(bin.label, x + w / 2, py + ph / 2 + 2);
    if (hot) { ctx.strokeStyle = C.sun; ctx.lineWidth = 4; rr(ctx, x - 7, y - 7, w + 14, h + 14, 14); ctx.stroke(); }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (ui && ui.keys && ui.keys.bins) { var kb = ui.keys.bins[s]; if (kb && h > 110) this.keyBadge(ctx, x + w / 2, y + h - 34, kb); }
  };

  Renderer.prototype.keyBadge = function (ctx, x, y, label) {
    ctx.font = '700 13px ' + FONT_B; var tw = Math.max(22, ctx.measureText(label).width + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x - tw / 2, y, tw, 22, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr'; ctx.fillText(label, x, y + 11.5); ctx.direction = 'rtl';
  };

  Renderer.prototype.drawMiniHud = function (ctx, v) {
    var ln = v.lane, w = v.r.w, pl = v.player || {}, top = v.belt.ky - v.belt.h / 2 - 14;
    var hh = Math.min(38, top - 8);
    ctx.fillStyle = 'rgba(14,10,48,0.85)'; rr(ctx, 8, 6, w - 16, hh, 12); ctx.fill();
    ctx.fillStyle = pl.color || C.coral; rr(ctx, w - 8 - 10, 6, 10, hh, 6); ctx.fill();
    ctx.direction = 'rtl'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
    var fs = Math.round(Math.min(20, hh * 0.55));
    ctx.font = '400 ' + fs + 'px ' + FONT_T; ctx.fillText((pl.name || 'لاعب') + (pl.bot ? ' 🤖' : ''), w - 26, 6 + hh / 2 + 1);
    // progress
    var pw = Math.min(160, w * 0.3), px = w * 0.5 - pw / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, px, 6 + hh / 2 - 6, pw, 12, 6); ctx.fill();
    ctx.fillStyle = C.teal; rr(ctx, px + pw - pw * Math.min(1, ln.done / ln.L.target), 6 + hh / 2 - 6, pw * Math.min(1, ln.done / ln.L.target), 12, 6); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(fs * 0.8) + 'px ' + FONT_B;
    ctx.fillText(AFAL.ar.toArabicDigits(ln.score) + ' ن', 18, 6 + hh / 2 + 1);
    // pressure
    var bw = Math.min(70, w * 0.14), bx = px - bw - 14;
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, bx, 6 + hh / 2 - 5, bw, 10, 5); ctx.fill();
    ctx.fillStyle = ln.pressure > 0.7 ? C.red : C.sun; rr(ctx, bx + bw - bw * ln.pressure, 6 + hh / 2 - 5, bw * ln.pressure, 10, 5); ctx.fill();
    if (ln.state !== 'play') {
      ctx.fillStyle = 'rgba(14,10,48,0.75)'; ctx.fillRect(0, 0, w, v.r.h);
      ctx.fillStyle = ln.state === 'won' ? C.sun : '#fff'; ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(Math.min(56, v.r.h * 0.14)) + 'px ' + FONT_T;
      ctx.fillText(ln.state === 'won' ? 'انتهى!' : ln.state === 'lost' ? 'تعطّلت الآلة' : '', w / 2, v.r.h / 2);
    }
  };

  Renderer.prototype.frame = function (dt, ui) {
    var ctx = this.ctx, d = this.dpr;
    this.t += dt;
    if (!this.bg) this.drawBg();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    var sh = this.reduce ? 0 : this.shake;
    if (sh > 0) { ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh); this.shake = Math.max(0, this.shake - dt * 40); }
    for (var i = 0; i < this.views.length; i++) this.drawView(this.views[i], dt, ui && ui[i]);
    if (this.views.length === 3) this.drawBoard(this.rects()[3]);
    this.drawFx(dt);
    if (this.flash > 0) { ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = 'rgba(255,59,92,' + this.flash * 0.35 + ')'; ctx.fillRect(0, 0, this.W, this.H); this.flash = Math.max(0, this.flash - dt * 1.6); }
  };

  /* fills the free quarter in a 3-player match with a live standings board */
  Renderer.prototype.drawBoard = function (R) {
    var ctx = this.ctx, rows = this.views.map(function (v) { return v; }).sort(function (a, b) { return b.lane.done - a.lane.done || b.lane.score - a.lane.score; });
    ctx.save(); ctx.translate(R.x, R.y);
    if (R.rot) { ctx.translate(R.w, R.h); ctx.rotate(Math.PI); }
    ctx.fillStyle = 'rgba(14,10,48,0.55)'; ctx.fillRect(0, 0, R.w, R.h);
    var pad = Math.max(14, R.w * 0.06), y = pad;
    ctx.save(); ctx.translate(R.w - pad - 22, y + 22); ctx.fillStyle = C.coral; rr(ctx, -22, -22, 44, 44, 12); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-11, 5); ctx.lineTo(0, -8); ctx.lineTo(11, 5); ctx.stroke();
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(0, 14, 3.4, 0, 7); ctx.fill(); ctx.restore();
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.font = '400 ' + Math.round(Math.min(34, R.h * 0.1)) + 'px ' + FONT_T; ctx.fillText('الترتيب', R.w - pad - 56, y + 24);
    y += 64;
    var rh = Math.min(64, (R.h - y - pad) / 3 - 8);
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i], ln = v.lane, pl = v.player || {}, ry = y + i * (rh + 8);
      ctx.fillStyle = 'rgba(36,29,94,0.95)'; rr(ctx, pad, ry, R.w - pad * 2, rh, 14); ctx.fill();
      ctx.fillStyle = pl.color || C.coral; rr(ctx, R.w - pad - 10, ry, 10, rh, 6); ctx.fill();
      ctx.fillStyle = C.sun; ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(rh * 0.5) + 'px ' + FONT_T;
      ctx.fillText(AFAL.ar.toArabicDigits(i + 1), R.w - pad - 34, ry + rh / 2 + 2);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = '800 ' + Math.round(rh * 0.3) + 'px ' + FONT_B;
      ctx.fillText(pl.name || '', R.w - pad - 58, ry + rh * 0.36);
      var bw = R.w - pad * 2 - 80, k = Math.min(1, ln.done / ln.L.target);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, pad + 14, ry + rh * 0.62, bw, 10, 5); ctx.fill();
      ctx.fillStyle = pl.color || C.teal; rr(ctx, pad + 14 + bw * (1 - k), ry + rh * 0.62, bw * k, 10, 5); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = '#B9B4E6'; ctx.font = '700 ' + Math.round(rh * 0.24) + 'px ' + FONT_B;
      ctx.fillText(AFAL.ar.toArabicDigits(ln.done) + '/' + AFAL.ar.toArabicDigits(ln.L.target), pad + 14, ry + rh * 0.34);
    }
    ctx.restore();
  };
  Renderer.prototype.inView = function (v, fn) {
    var ctx = this.ctx, R = v.r; ctx.save(); ctx.translate(R.x, R.y); if (R.rot) { ctx.translate(R.w, R.h); ctx.rotate(Math.PI); } fn(ctx); ctx.restore();
  };
  Renderer.prototype.drawFx = function (dt) {
    var self = this;
    // ghosts (items flying to a bin or the chute)
    this.ghosts = this.ghosts.filter(function (gh) {
      gh.age += dt; var k = Math.min(1, gh.age / gh.dur);
      var e = 1 - Math.pow(1 - k, 3);
      var x = gh.x0 + (gh.x1 - gh.x0) * e, y = gh.y0 + (gh.y1 - gh.y0) * e - Math.sin(k * Math.PI) * 50;
      if (k < 1) self.inView(gh.v, function () { self.drawCrate(self.ctx, gh.item, x, y, gh.w, gh.h, { scale: 1 - k * 0.62, rot: k * (gh.ok ? 0.4 : -0.6) }); });
      else {
        if (gh.ok) {
          if (gh.slot >= 0) { gh.v.bump[gh.slot] = 1; gh.v.binCount[gh.v.lane.seg.type === 'cat' ? gh.v.lane.slots[gh.slot] : gh.slot]++; self.sparks(gh.v, gh.x1, gh.y1, 18, gh.item.golden ? ['#FFC93C', '#FFFFFF', '#FFE58A'] : ['#FF5A36', '#FFC93C', '#FFFFFF'], 1); }
          else self.sparks(gh.v, gh.x1, gh.y1 - 20, 8, ['#22C3A6', '#FFFFFF'], 0.6);
        } else {
          self.sparks(gh.v, gh.x1, gh.y1, 14, ['#FF3B5C', '#8A5A2B', '#C98A45'], 1.2);
          self.floatText(gh.v, gh.x1, gh.y1 - 36, '✕', '#FF3B5C', 46);
        }
        return false;
      }
      return true;
    });
    this.parts = this.parts.filter(function (p) {
      p.age += dt; if (p.age > p.life) return false;
      p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      self.inView(p.v, function (ctx) {
        ctx.strokeStyle = p.c; ctx.globalAlpha = 1 - p.age / p.life; ctx.lineWidth = p.s; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke(); ctx.globalAlpha = 1;
      });
      return true;
    });
    this.floats = this.floats.filter(function (f) {
      f.age += dt; if (f.age > 1) return false;
      self.inView(f.v, function (ctx) {
        ctx.globalAlpha = 1 - f.age; ctx.fillStyle = f.c; ctx.font = '400 ' + f.size + 'px ' + FONT_T; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
        ctx.strokeStyle = 'rgba(14,10,48,0.8)'; ctx.lineWidth = 5; ctx.strokeText(f.text, f.x, f.y - f.age * 60); ctx.fillText(f.text, f.x, f.y - f.age * 60); ctx.globalAlpha = 1;
      });
      return true;
    });
    this.toasts = this.toasts.filter(function (tt) {
      tt.age += dt; var life = tt.kind === 'bad' ? 2.4 : 1.8; if (tt.age > life) return false;
      self.inView(tt.v, function (ctx) {
        var v = tt.v, B = v.belt, a = Math.min(1, tt.age * 6, (life - tt.age) * 4);
        var fs = Math.round(Math.max(14, Math.min(22, (B.dir === 'v' ? 80 : B.h) * 0.26)));
        ctx.font = '800 ' + fs + 'px ' + FONT_B; ctx.direction = 'rtl';
        var tw = Math.min(v.r.w - 24, ctx.measureText(tt.text).width + 36), x, y;
        if (B.dir === 'v') { x = v.r.w / 2 - tw / 2; y = v.chute.y - fs - 34; }
        else { x = (B.kx + B.ex) / 2 - tw / 2; y = B.ky + B.h / 2 + 18; }
        var col = tt.kind === 'bad' ? '#FF3B5C' : tt.kind === 'warn' ? '#FFC93C' : '#22C3A6';
        ctx.globalAlpha = a; ctx.fillStyle = 'rgba(14,10,48,0.92)'; rr(ctx, x, y, tw, fs + 18, 12); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        fitFont(ctx, tt.text, tw - 24, fs, FONT_B, '800'); ctx.fillText(tt.text, x + tw / 2, y + (fs + 18) / 2 + 1);
        ctx.globalAlpha = 1;
      });
      return true;
    });
  };

  AFAL.SortFactory.Renderer = Renderer;
  AFAL.SortFactory.COLORS = C;
  AFAL.SortFactory.SKINS = SKINS;
})(window);
