/* حصن الرموز (اسم مقترح) · the screen. Question first; a right answer gives a key; the key buys one short action:
   collect crystals, try a rival fort's secret code, or raise a shield. Wrong answers cost nothing: the right answer shows
   for two seconds (and, in the levels map, the question comes back later). Questions come from the teacher's set through
   the same level object as every game (AFAL.levels.exam / generate), so sessions by code, homework and reports all work.
   Same controller interface as the other games: new Game(canvas, opts) / start / pause / resume / destroy / power. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar, F = AFAL.Fort;
  var COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8B6CFF'], MARKS = ['أ', 'ب', 'ج', 'د'];
  var TYPE_TXT = { cat: 'صنّف', tf: 'صواب أم خطأ؟', mcq: 'اختر الإجابة' };
  var ACT_TIME = 10, CRACK_TIME = 22;
  function T(s) { return AFAL.i18n ? AFAL.i18n.t(s) : s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function N(n) { return AR.toArabicDigits(n); }
  function fill(s, n) { return T(s).replace('{n}', N(n)); }

  /* ---------- small pictures (inline SVG, drawn in code: no outside assets) ---------- */
  function shapeSvg(i, size) {
    var s = F.SHAPES[i], c = s.c, p;
    switch (s.k) {
      case 'tri': p = '<polygon points="12,2.5 22.5,21 1.5,21" fill="' + c + '"/>'; break;
      case 'circ': p = '<circle cx="12" cy="12" r="10" fill="' + c + '"/>'; break;
      case 'sq': p = '<rect x="3" y="3" width="18" height="18" rx="3" fill="' + c + '"/>'; break;
      case 'dia': p = '<polygon points="12,1.5 22.5,12 12,22.5 1.5,12" fill="' + c + '"/>'; break;
      case 'star': p = '<polygon points="12,1.5 14.9,8.6 22.5,9.2 16.7,14.1 18.5,21.6 12,17.6 5.5,21.6 7.3,14.1 1.5,9.2 9.1,8.6" fill="' + c + '"/>'; break;
      default: p = '<polygon points="12,1.5 21.1,6.8 21.1,17.2 12,22.5 2.9,17.2 2.9,6.8" fill="' + c + '"/>';
    }
    return '<svg class="ft-shape" viewBox="0 0 24 24" width="' + (size || 30) + '" height="' + (size || 30) + '" aria-label="' + esc(T(s.n)) + '">' + p + '<path d="M6 7l3-2" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/></svg>';
  }
  function fortSvg(color, shield) {
    var cren = '';
    [6, 11.5, 16, 44, 49.5, 54].forEach(function (x) { cren += '<rect x="' + x + '" y="15" width="4" height="6" rx="1"/>'; });
    [24, 29.5, 35].forEach(function (x) { cren += '<rect x="' + x + '" y="7" width="5" height="6" rx="1"/>'; });
    return '<svg class="ft-ico" viewBox="0 0 64 60" aria-hidden="true">' +
      (shield ? '<ellipse class="ft-shg" cx="32" cy="34" rx="30" ry="25"/>' : '') +
      '<g fill="' + color + '">' + cren + '<rect x="6" y="20" width="14" height="38" rx="2"/><rect x="44" y="20" width="14" height="38" rx="2"/><rect x="16" y="30" width="32" height="28"/><rect x="24" y="12" width="16" height="46"/></g>' +
      '<g fill="rgba(0,0,0,.22)"><rect x="6" y="20" width="4" height="38"/><rect x="44" y="20" width="4" height="38"/><rect x="24" y="12" width="4" height="46"/></g>' +
      '<path d="M27 58v-9a5 5 0 0 1 10 0v9z" fill="#140F3A"/><rect x="30" y="20" width="4" height="7" rx="2" fill="#140F3A"/><rect x="11" y="30" width="4" height="6" rx="2" fill="#140F3A"/><rect x="49" y="30" width="4" height="6" rx="2" fill="#140F3A"/>' +
      '<path d="M32 0v8" stroke="#FFF6E0" stroke-width="1.6"/><path d="M32 .5l8 2.6-8 2.6z" fill="#FFF6E0"/></svg>';
  }
  var GEM = '<svg class="ft-gem" viewBox="0 0 20 20" aria-hidden="true"><polygon points="10,1 18,7 10,19 2,7" fill="#7FE3FF"/><polygon points="10,1 14,7 10,19 6,7" fill="#C9F4FF"/><polygon points="2,7 18,7 10,9" fill="#4FC3FF" opacity=".6"/></svg>';
  var KEY = '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><circle cx="7" cy="12" r="5" fill="none" stroke="#FFC93C" stroke-width="3"/><path d="M12 12h10M18 12v4M21 12v3" stroke="#FFC93C" stroke-width="3" stroke-linecap="round"/></svg>';
  var SHIELD = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#7FE3FF"/><path d="M12 5l5 2v4c0 3.4-2.2 6.2-5 7.6z" fill="#fff" opacity=".35"/></svg>';

  /* ---------- the animated backdrop: night sky, gold lines, the student's fort and crystal pile ---------- */
  function Backdrop(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.stars = []; this.parts = []; this.shake = 0; var r = new AFAL.RNG(77); for (var i = 0; i < 90; i++) this.stars.push([r.next(), r.next() * 0.7, 0.5 + r.next() * 1.6, r.next() * 6.28]); }
  Backdrop.prototype.size = function () {
    var w = this.cv.clientWidth || (this.fixed && this.fixed.width) || 800, h = this.cv.clientHeight || (this.fixed && this.fixed.height) || 600, d = Math.min(2, g.devicePixelRatio || 1);
    if (this.fixed) { w = this.fixed.width; h = this.fixed.height; d = 1; }
    if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
    this.w = w; this.h = h; this.d = d;
  };
  Backdrop.prototype.burst = function (x, y, n, col) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, s = 60 + Math.random() * 220; this.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: 1, col: col || '#7FE3FF' }); } };
  Backdrop.prototype.draw = function (t, dt, crystals, shield, color) {
    this.size(); var c = this.ctx, w = this.w, h = this.h; c.setTransform(this.d, 0, 0, this.d, 0, 0);
    var sx = this.shake > 0 ? (Math.random() - 0.5) * 14 * this.shake : 0; this.shake = Math.max(0, this.shake - dt * 2.5);
    var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0B0830'); gr.addColorStop(0.6, '#1C1563'); gr.addColorStop(1, '#2A1F7A'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (var i = 0; i < this.stars.length; i++) { var s = this.stars[i], a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + s[3])); c.globalAlpha = a; c.fillStyle = '#FFF6E0'; c.fillRect(s[0] * w, s[1] * h, s[2], s[2]); }
    c.globalAlpha = 1;
    // gold perspective grid on the ground
    var hz = h * 0.66; c.strokeStyle = 'rgba(255,201,60,.16)'; c.lineWidth = 1;
    for (var k = -10; k <= 10; k++) { c.beginPath(); c.moveTo(w / 2 + k * w * 0.02, hz); c.lineTo(w / 2 + k * w * 0.16, h); c.stroke(); }
    for (var j = 0; j < 7; j++) { var y = hz + (h - hz) * Math.pow(j / 7, 1.8); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    // the fort silhouette, low and wide, behind the cards
    var fw = Math.min(w * 0.9, 760), fh = fw * 0.42, fx = w / 2 - fw / 2 + sx, fy = h - fh * 0.92;
    c.save(); c.translate(fx, fy); c.scale(fw / 64, fh / 27);
    c.fillStyle = 'rgba(14,10,48,.88)'; c.strokeStyle = 'rgba(255,201,60,.55)'; c.lineWidth = 0.18;
    c.beginPath(); c.moveTo(2, 27); c.lineTo(2, 9); [[2, 9], [4, 9], [4, 7.5], [6, 7.5], [6, 9], [8, 9], [8, 7.5], [10, 7.5], [10, 9], [12, 9], [12, 13], [22, 13], [22, 5], [24, 5], [24, 3.5], [27, 3.5], [27, 5], [30, 5], [30, 3.5], [34, 3.5], [34, 5], [37, 5], [37, 3.5], [40, 3.5], [40, 5], [42, 5], [42, 13], [52, 13], [52, 9], [54, 9], [54, 7.5], [56, 7.5], [56, 9], [58, 9], [58, 7.5], [60, 7.5], [60, 9], [62, 9], [62, 27]].forEach(function (p) { c.lineTo(p[0], p[1]); });
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = color || '#FFC93C'; c.globalAlpha = 0.85; [[6, 13], [56, 13], [31, 8]].forEach(function (p) { c.fillRect(p[0] - 0.6, p[1], 1.2, 2); }); c.globalAlpha = 1;
    // the vault door, glowing a little more as crystals grow
    var glow = Math.min(1, Math.log(1 + Math.max(0, crystals)) / 6);
    c.fillStyle = 'rgba(127,227,255,' + (0.18 + 0.5 * glow) + ')'; c.beginPath(); c.moveTo(28, 27); c.lineTo(28, 19); c.arc(32, 19, 4, Math.PI, 0); c.lineTo(36, 27); c.closePath(); c.fill();
    c.restore();
    // crystal pile in front of the gate
    var piles = Math.min(18, Math.round(3 + glow * 15)), base = h - 6;
    for (var q = 0; q < piles; q++) { var px = w / 2 + sx + (q % 6 - 2.5) * 16 + (q > 5 ? 8 : 0), py = base - Math.floor(q / 6) * 12, sz = 9 + (q * 7 % 5); c.fillStyle = q % 3 ? '#7FE3FF' : '#C9F4FF'; c.beginPath(); c.moveTo(px, py - sz * 1.6); c.lineTo(px + sz * 0.7, py - sz * 0.6); c.lineTo(px, py); c.lineTo(px - sz * 0.7, py - sz * 0.6); c.closePath(); c.fill(); }
    if (shield) { c.strokeStyle = 'rgba(127,227,255,' + (0.35 + 0.25 * Math.sin(t * 3)) + ')'; c.lineWidth = 4; c.beginPath(); c.ellipse(w / 2, h, fw * 0.58, fh * 1.25, 0, Math.PI, 0); c.stroke(); }
    // particles
    for (var m = this.parts.length - 1; m >= 0; m--) { var pt = this.parts[m]; pt.life -= dt * 0.9; if (pt.life <= 0) { this.parts.splice(m, 1); continue; } pt.vy += 380 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; c.globalAlpha = pt.life; c.fillStyle = pt.col; c.fillRect(pt.x - 3, pt.y - 3, 6, 6); }
    c.globalAlpha = 1;
  };

  /* ---------- the game ---------- */
  function makeState(L) {
    AFAL.questions.fillCampaignQueues(L);   // a map level gets its fixed question list (exams already have one)
    var f = new AFAL.Quiz.State(L), base = f.answer;
    f.answer = function (key) {   // in the levels map a missed question comes back once at the end of the round
      var q = this.cur(), r = base.call(this, key);
      if (r && !r.ok && this.L.n && !q.rep) { var c = {}; for (var k in q) c[k] = q[k]; c.rep = 1; this.qs.push(c); this.total++; }
      return r;
    };
    return f;
  }
  function Game(canvas, opts) {
    this.opts = opts; this.mode = opts.mode; this.L = opts.level; this.cv = canvas; this.silent = opts.mode === 'attract';
    this.f = makeState(this.L); this.lanes = [this.f];
    var me = AFAL.auth && AFAL.auth.session && AFAL.auth.session();
    this.w = new F.World(this.L, { name: T('حصنك'), bots: opts.bots });
    void me;
    this.paused = false; this.over = false; this.phase = 'intro'; this.countdown = 2.4; this.lock = 0; this.raf = 0; this.timer = 0; this.timerMax = 0;
    this.keys = 0; this.mistakes = []; this.guess = []; this.tgt = null; this.seenEv = 0;
    this.bd = new Backdrop(canvas);
    var host = canvas.parentNode, el = this.el = document.createElement('div'); el.className = 'fort'; host.appendChild(el);
    el.innerHTML = '<div class="ft-bar" id="ftBar"></div><div class="ft-main" id="ftMain"></div><div class="ft-me" id="ftMe"></div><div class="ft-toasts" id="ftToasts"></div>';
    this.bar = el.querySelector('#ftBar'); this.main = el.querySelector('#ftMain'); this.meEl = el.querySelector('#ftMe'); this.toasts = el.querySelector('#ftToasts');
    var self = this;
    this.onKey = function (e) { self.key(e); };
    document.addEventListener('keydown', this.onKey);
  }
  var G = Game.prototype;
  G.power = function () { return false; };
  G.start = function () {
    var self = this; this.last = performance.now();
    this.main.innerHTML = '<div class="qz-intro ft-intro">' + fortSvg('#FFC93C') + '<h2>' + esc(this.L.title || T('حصن الرموز')) + '</h2><p>' + T('أجب لتكسب مفاتيح، وافتح رموز الحصون الأخرى، واحمِ بلوراتك.') + '</p><div class="qz-cd" id="ftCd">3</div></div>';
    this.renderBar(); this.renderMe();
    var loop = function (now) { self.raf = requestAnimationFrame(loop); var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now; try { self.update(dt); } catch (e) { console.error(e); } };
    this.raf = requestAnimationFrame(loop);
    if (!this.silent) AFAL.audio.music(true, 92);
  };
  G.update = function (dt) {
    var f = this.f, w = this.w;
    if (!this.paused && !this.over) {
      if (this.phase === 'intro') { this.countdown -= dt; var c = this.el.querySelector('#ftCd'); if (c) c.textContent = N(Math.max(1, Math.ceil(this.countdown / 0.8))); if (this.countdown <= 0) this.ask(); }
      else {
        f.t += dt; w.step(dt); this.events();
        if (f.L.timeLimit && f.t >= f.L.timeLimit && f.state === 'play') { f.timeUp = true; if (this.phase === 'ask') f.answer(null); f.closeOut(); this.end(); }
        else if (this.phase === 'ask') {
          f.qLeft = Math.max(0, f.qLeft - dt);
          var ring = this.main.querySelector('.qz-ring i'), sec = this.main.querySelector('.qz-sec');
          if (ring) ring.style.transform = 'scaleX(' + (f.qLeft / f.qTime) + ')';
          if (sec) { var s = Math.ceil(f.qLeft); if (sec._s !== s) { sec._s = s; sec.textContent = N(s); sec.classList.toggle('hot', s <= 5); } }
          if (f.qLeft <= 0) this.reveal(null);
        } else if (this.phase === 'show' || this.phase === 'res') { this.lock -= dt; if (this.lock <= 0) this.afterShow(); }
        else if (this.phase === 'act' || this.phase === 'pick' || this.phase === 'guess') {
          this.timer -= dt; var tb = this.main.querySelector('.ft-tbar i'); if (tb) tb.style.transform = 'scaleX(' + Math.max(0, this.timer / this.timerMax) + ')';
          if (this.timer <= 0) this.timeout();
        }
      }
      f.score = w.me.crystals;
      if (this.tick++ % 12 === 0) { this.renderBar(); this.renderMe(); }
      this.opts.onHud && this.opts.onHud(f);
    }
    this.bd.draw(performance.now() / 1000, dt, w.me.crystals, w.me.shield, w.me.color);
  };
  G.tick = 0;

  /* --- world events: notes for the student (only what concerns them, plus a short ticker) --- */
  G.events = function () {
    var ev = this.w.events, self = this;
    while (this.seenEv < ev.length) {
      var e = ev[this.seenEv++], fa = this.w.forts[e.who], ft = e.tgt != null ? this.w.forts[e.tgt] : null;
      if (e.type === 'cracked' && ft && ft.me) { this.toast(T('فُتح حصنك! أخذ {who} {n} بلورة. تغيّر رمزك، ولك درع.').replace('{who}', esc(T(fa.name))).replace('{n}', N(e.n)), 'bad'); this.bd.shake = 1; if (!this.silent) AFAL.audio.alarm(); }
      else if (e.type === 'blocked' && ft && ft.me) { this.toast(T('درعك صدّ محاولة من ') + esc(T(fa.name)), 'good'); }
      else if (e.type === 'cracked' && !fa.me && ft && !ft.me && Math.random() < 0.6) this.toast(esc(T(fa.name)) + T(' فتح ') + esc(T(ft.name)), '');
    }
    void self;
  };
  G.toast = function (html, cls) {
    var d = document.createElement('div'); d.className = 'ft-toast ' + (cls || ''); d.innerHTML = html; this.toasts.appendChild(d);
    while (this.toasts.children.length > 3) this.toasts.removeChild(this.toasts.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 4200);
  };
  G.renderBar = function () {
    var w = this.w, rank = w.ranking(), self = this, pickable = this.phase === 'pick';
    var html = rank.map(function (f, i) {
      var tries = (w.me.hist[f.id] || []).length;
      return '<button type="button" class="ft-fort' + (f.me ? ' me' : '') + (f.shield ? ' sh' : '') + (pickable && !f.me ? ' can' : '') + '" data-id="' + f.id + '"' + (pickable && !f.me ? '' : ' tabindex="-1"') + '>' +
        '<span class="ft-rk">' + N(i + 1) + '</span>' + fortSvg(f.color, f.shield) + '<b>' + esc(f.me ? T('حصنك') : T(f.name)) + '</b><span class="ft-cr">' + GEM + N(f.crystals) + '</span>' +
        (f.shield ? '<span class="ft-shn">' + SHIELD + N(f.shield) + '</span>' : '') + (!f.me && tries ? '<span class="ft-tries">' + fill('{n} محاولة', tries) + '</span>' : '') + '</button>';
    }).join('');
    if (this.bar._h !== html) { this.bar._h = html; this.bar.innerHTML = html; Array.prototype.forEach.call(this.bar.querySelectorAll('.ft-fort.can'), function (b) { b.onclick = function () { self.choose(+b.getAttribute('data-id')); }; }); }
  };
  G.renderMe = function () {
    var me = this.w.me, html = '<span>' + T('رمز حصنك السري') + '</span><span class="ft-code">' + me.code.map(function (i) { return shapeSvg(i, 22); }).join('') + '</span>' +
      (me.shield ? '<span class="ft-shn">' + SHIELD + N(me.shield) + '</span>' : '') + '<span class="ft-keys">' + KEY.replace('34', '22').replace('34', '22') + '×' + N(this.keys) + '</span>';
    if (this.meEl._h !== html) { this.meEl._h = html; this.meEl.innerHTML = html; }
  };

  /* --- question --- */
  G.ask = function () {
    var f = this.f, q = f.cur(), self = this; this.phase = 'ask'; this.el.classList.remove('acting');
    if (!q) { this.end(); return; }
    var many = q.opts.length > 2;
    this.main.innerHTML = '<div class="qz-top"><span class="qz-type">' + T(TYPE_TXT[q.type]) + '</span><span class="qz-n">' + fill('سؤال {n}', f.i + 1) + ' ' + fill('من {n}', f.total) + (q.rep ? ' · ' + T('سؤال يعود') : '') + '</span></div>' +
      '<div class="qz-card"><div class="qz-q">' + esc(q.prompt) + '</div><div class="qz-timer"><div class="qz-ring"><i></i></div><b class="qz-sec">' + N(f.qTime) + '</b></div></div>' +
      '<div class="qz-opts' + (many ? '' : ' two') + (q.type === 'tf' ? ' tf' : '') + '">' + q.opts.map(function (o, i) {
        var col = q.type === 'tf' ? (o.key === 't' ? '#22C3A6' : '#FF5A36') : COLORS[i % 4];
        return '<button class="qz-opt" data-k="' + esc(o.key) + '" style="--qc:' + col + '"><em>' + (q.type === 'tf' ? (o.key === 't' ? '✔' : '✘') : T(MARKS[i])) + '</em><span>' + esc(o.label) + '</span><kbd>' + (i + 1) + '</kbd></button>'; }).join('') + '</div>' +
      '<div class="qz-foot"><span class="qz-streak">' + (f.combo >= 2 ? fill('سلسلة {n}', f.combo) + ' 🔥' : '') + '</span></div>';
    Array.prototype.forEach.call(this.main.querySelectorAll('.qz-opt'), function (b) { b.addEventListener('click', function () { if (self.phase === 'ask' && !self.paused) self.reveal(b.getAttribute('data-k')); }); });
    if (q.prompt.length > 60) this.main.querySelector('.qz-q').classList.add('long');
  };
  G.reveal = function (key) {
    var f = this.f, r = f.answer(key); if (!r) return; this.phase = 'show'; this.lastOk = r.ok;
    this.lock = r.ok ? 0.9 : 2.0;   // after a mistake the right answer stays two seconds (reading, not guessing)
    Array.prototype.forEach.call(this.main.querySelectorAll('.qz-opt'), function (b) { var k = b.getAttribute('data-k'); b.disabled = true; if (k === r.q.key) b.classList.add('right'); else if (k === key) b.classList.add('wrong'); else b.classList.add('dim'); });
    var foot = this.main.querySelector('.qz-foot');
    if (r.ok) { this.keys++; foot.innerHTML = '<span class="qz-ok">' + KEY + ' ' + T('مفتاح جديد!') + '</span>'; }
    else { foot.innerHTML = '<span class="qz-bad">' + (key == null ? T('انتهى الوقت') : T('خطأ')) + '</span><span class="qz-why">' + esc(r.q.why || '') + '</span>'; if (r.q.why) this.mistakes.push({ why: r.q.why }); }
    if (!this.silent) { if (r.ok) AFAL.audio.correct(f.combo); else AFAL.audio.wrong(); }
    this.renderMe();
  };
  G.afterShow = function () {
    var f = this.f;
    if (this.phase === 'show' && this.lastOk && this.keys > 0) { this.act(); return; }
    f.next(); if (f.state !== 'play') this.end(); else this.ask();
  };

  /* --- the key: three choices --- */
  G.act = function () {
    var self = this, me = this.w.me, gain = this.w.gainFor(this.f.mult()); this.phase = 'act'; this.el.classList.add('acting');
    this.timer = this.timerMax = ACT_TIME;
    this.main.innerHTML = '<div class="ft-head">' + KEY + '<h3>' + T('معك مفتاح. ماذا تفعل به؟') + '</h3></div><div class="ft-tbar"><i></i></div>' +
      '<div class="ft-acts">' +
      '<button class="ft-act" data-a="collect" style="--ac:#22C3A6"><span class="ft-big">' + GEM + '</span><b>' + T('اجمع البلورات') + '</b><span>+' + N(gain) + (this.f.mult() > 1 ? ' (' + T('سلسلة') + ' ×' + N(this.f.mult()) + ')' : '') + '</span><kbd>1</kbd></button>' +
      '<button class="ft-act" data-a="crack" style="--ac:#FF5A36"><span class="ft-big">' + KEY + '</span><b>' + T('افتح حصنًا') + '</b><span>' + fill('خمّن رمزه، وخذ {n}٪ من بلوراته', 15) + '</span><kbd>2</kbd></button>' +
      '<button class="ft-act" data-a="shield" style="--ac:#4FC3FF"' + (me.shield >= F.SHIELD_MAX ? ' disabled' : '') + '><span class="ft-big">' + SHIELD.replace(/18/g, '40') + '</span><b>' + T('قوِّ درعك') + '</b><span>' + (me.shield >= F.SHIELD_MAX ? T('درعك في أقصاه') : T('يصدّ محاولة واحدة')) + '</span><kbd>3</kbd></button></div>';
    Array.prototype.forEach.call(this.main.querySelectorAll('.ft-act'), function (b) { b.onclick = function () { self.doAct(b.getAttribute('data-a')); }; });
  };
  G.doAct = function (a) {
    if (this.phase !== 'act' || this.paused) return;
    var me = this.w.me;
    if (a === 'collect') { this.keys--; var n = this.w.collect(me, this.f.mult()); this.bd.burst(this.bd.w / 2, this.bd.h - 40, 26, '#7FE3FF'); if (!this.silent) AFAL.audio.golden(); this.result('<span class="ft-big">' + GEM + '</span><b>+' + N(n) + ' ' + T('بلورة') + '</b>', 'good'); }
    else if (a === 'shield' && me.shield < F.SHIELD_MAX) { this.keys--; this.w.shieldUp(me); if (!this.silent) AFAL.audio.freeze(); this.result('<span class="ft-big">' + SHIELD.replace(/18/g, '56') + '</span><b>' + fill('درعك الآن {n}', me.shield) + '</b>', 'good'); }
    else if (a === 'crack') { this.phase = 'pick'; this.timer = this.timerMax = CRACK_TIME; this.pick(); }
    if (!this.silent) AFAL.audio.click();
  };
  G.pick = function () {
    var w = this.w;
    this.main.innerHTML = '<div class="ft-head"><h3>' + T('اختر حصنًا من الشريط في الأعلى') + '</h3></div><div class="ft-tbar"><i></i></div>' +
      '<div class="ft-pickhint">' + T('الحصن الذي عليه درع: محاولتك تكسر الدرع فقط.') + '</div>' +
      '<div class="ft-picks">' + w.forts.filter(function (f) { return !f.me; }).sort(function (a, b) { return b.crystals - a.crystals; }).map(function (f) {
        var tries = (w.me.hist[f.id] || []).length;
        return '<button class="ft-pk" data-id="' + f.id + '">' + fortSvg(f.color, f.shield) + '<b>' + esc(T(f.name)) + '</b><span>' + GEM + N(f.crystals) + '</span>' + (f.shield ? '<span class="ft-shn">' + SHIELD + T('درع') + '</span>' : '') + (tries ? '<span class="ft-tries">' + fill('{n} محاولة', tries) + '</span>' : '') + '</button>';
      }).join('') + '</div>';
    var self = this;
    Array.prototype.forEach.call(this.main.querySelectorAll('.ft-pk'), function (b) { b.onclick = function () { self.choose(+b.getAttribute('data-id')); }; });
    this.renderBar();
  };
  G.choose = function (id) {
    if (this.phase !== 'pick' || this.paused) return; var t = this.w.forts[id]; if (!t || t.me) return;
    this.tgt = t; this.guess = []; this.phase = 'guess'; if (!this.silent) AFAL.audio.click(); this.renderGuess(); this.renderBar();
  };
  G.renderGuess = function () {
    var w = this.w, t = this.tgt, sp = w.spec, self = this, h = w.history(w.me, t), left = w.candidates(w.me, t).length;
    var slots = ''; for (var i = 0; i < sp.len; i++) slots += '<button class="ft-slot' + (this.guess[i] != null ? ' on' : '') + '" data-s="' + i + '">' + (this.guess[i] != null ? shapeSvg(this.guess[i], 40) : '') + '</button>';
    var pal = ''; for (var j = 0; j < sp.pool; j++) pal += '<button class="ft-pal" data-p="' + j + '"' + (this.guess.indexOf(j) >= 0 ? ' disabled' : '') + '>' + shapeSvg(j, 34) + '<kbd>' + (j + 1) + '</kbd></button>';
    var hist = h.slice(-5).map(function (x) { return '<div class="ft-hrow"><span class="ft-code">' + x.g.map(function (k) { return shapeSvg(k, 20); }).join('') + '</span><span class="ft-fb ex">' + fill('{n} في مكانه', x.fb.exact) + '</span><span class="ft-fb nr">' + fill('{n} في مكان آخر', x.fb.near) + '</span></div>'; }).join('');
    this.main.innerHTML = '<div class="ft-head">' + fortSvg(t.color, t.shield) + '<h3>' + T('رمز ') + esc(T(t.name)) + '</h3></div><div class="ft-tbar"><i></i></div>' +
      '<div class="ft-guess"><div class="ft-slots">' + slots + '</div><div class="ft-pals">' + pal + '</div>' +
      '<div class="ft-rule">' + fill('الرمز {n} أشكال مختلفة.', sp.len) + ' ' + (h.length ? fill('الرموز الممكنة الآن: {n}', left) : T('بعد كل محاولة تعرف كم شكلًا في مكانه، وكم شكلًا في مكان آخر.')) + '</div>' +
      (hist ? '<div class="ft-hist">' + hist + '</div>' : '') +
      '<button class="btn main ft-go" id="ftGo"' + (this.guess.length < sp.len ? ' disabled' : '') + '>' + T('جرّب الرمز') + '</button></div>';
    Array.prototype.forEach.call(this.main.querySelectorAll('.ft-pal'), function (b) { b.onclick = function () { self.addShape(+b.getAttribute('data-p')); }; });
    Array.prototype.forEach.call(this.main.querySelectorAll('.ft-slot'), function (b) { b.onclick = function () { var s = +b.getAttribute('data-s'); if (self.guess[s] != null) { self.guess.splice(s, 1); self.renderGuess(); } }; });
    this.main.querySelector('#ftGo').onclick = function () { self.submit(); };
  };
  G.addShape = function (p) { if (this.phase !== 'guess' || this.paused) return; if (this.guess.length >= this.w.spec.len || this.guess.indexOf(p) >= 0) return; this.guess.push(p); if (!this.silent) AFAL.audio.grab(); this.renderGuess(); };
  G.submit = function () {
    if (this.phase !== 'guess' || this.guess.length < this.w.spec.len) return;
    var t = this.tgt, me = this.w.me, res = this.w.tryCode(me, t, this.guess); this.keys--;
    if (!res) return;
    if (res.blocked) { if (!this.silent) AFAL.audio.freeze(); this.result('<span class="ft-big">' + SHIELD.replace(/18/g, '56') + '</span><b>' + T('كسرت درع ') + esc(T(t.name)) + '</b><span>' + T('المحاولة القادمة تصل إلى الرمز.') + '</span>', ''); }
    else if (res.cracked) { this.bd.burst(this.bd.w / 2, this.bd.h * 0.4, 40, '#FFC93C'); this.bd.burst(this.bd.w / 2, this.bd.h * 0.4, 30, '#7FE3FF'); if (!this.silent) AFAL.audio.win(); this.result('<span class="ft-big">' + KEY + '</span><b>' + T('فتحت ') + esc(T(t.name)) + '!</b><span>+' + N(res.stolen) + ' ' + T('بلورة') + '</span>', 'good'); }
    else { if (!this.silent) AFAL.audio.click(); this.result('<span class="ft-code">' + this.guess.map(function (k) { return shapeSvg(k, 34); }).join('') + '</span><span class="ft-fb ex">' + fill('{n} في مكانه', res.fb.exact) + '</span><span class="ft-fb nr">' + fill('{n} في مكان آخر', res.fb.near) + '</span><span>' + T('احفظ هذه الأدلة للمحاولة القادمة.') + '</span>', ''); }
    this.guess = [];
  };
  G.result = function (html, cls) { this.phase = 'res'; this.lock = 1.6; this.main.innerHTML = '<div class="ft-res ' + (cls || '') + '">' + html + '</div>'; this.renderBar(); this.renderMe(); };
  G.timeout = function () {   // time is up for the key: a full guess is still tried; otherwise the crystals are collected
    if (this.phase === 'guess' && this.guess.length === this.w.spec.len) { this.submit(); return; }
    this.phase = 'act'; this.doAct('collect');
  };
  G.key = function (e) {
    if (this.paused || this.over) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { this.opts.onPause && this.opts.onPause(); return; }
    var m = /^(?:Digit|Numpad)([1-6])$/.exec(e.code), d = m ? +m[1] : 0;
    if (this.phase === 'ask' && d) { var q = this.f.cur(), o = q && q.opts[d - 1]; if (o) this.reveal(o.key); }
    else if (this.phase === 'act' && d >= 1 && d <= 3) this.doAct(['collect', 'crack', 'shield'][d - 1]);
    else if (this.phase === 'guess') { if (d && d <= this.w.spec.pool) this.addShape(d - 1); else if (e.code === 'Backspace') { this.guess.pop(); this.renderGuess(); } else if (e.code === 'Enter') this.submit(); }
  };

  G.end = function () {
    if (this.over) return; this.over = true; var f = this.f, w = this.w, self = this, me = w.me;
    if (this.phase !== 'res' && this.phase !== 'show') this.phase = 'end';
    var rank = w.rankOf(me), round = !this.L.n, stars = f.stars(), won = f.state === 'won' && (round || stars > 0);
    if (!this.silent) { AFAL.audio.music(false); if (won) AFAL.audio.win(); else AFAL.audio.lose(); }
    this.main.innerHTML = '<div class="ft-res good"><span class="ft-big">' + fortSvg(me.color, me.shield) + '</span><b>' + fill('المركز {n}', rank) + ' ' + fill('من {n}', w.forts.length) + '</b><span>' + GEM + N(me.crystals) + ' ' + T('بلورة') + ' · ' + fill('فتحت {n} حصنًا', me.cracks) + '</span></div>';
    var coins = round ? 0 : won ? 10 + stars * 5 + Math.floor(me.crystals / 20) + (rank === 1 ? 10 : 0) : Math.floor(f.correct / 2);
    var rec = won && !round ? AFAL.economy.recordLevel(this.opts.gameId || 'fort', this.L.n, stars, me.crystals) : null;
    if (rec && rec.firstClear) coins += 10;
    if (coins) AFAL.economy.addCoins(coins);
    var st = AFAL.save.data.stats; st.played++; st.correct += f.correct; st.seconds += Math.round(f.t); AFAL.save.write();
    f.score = me.crystals;
    setTimeout(function () {
      self.opts.onEnd && self.opts.onEnd({ won: won, stars: stars, coins: coins, score: me.crystals, correct: f.correct, mistakes: f.mistakes, bestCombo: f.bestCombo, seconds: Math.round(f.t), list: self.mistakes, rec: rec, level: self.L, answers: f.answers, pct: f.pct(), total: f.total, timeUp: f.timeUp, rank: rank, of: w.forts.length });
    }, 1800);
  };
  G.pause = function () { this.paused = true; AFAL.audio.music(false); };
  G.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over) AFAL.audio.music(true, 92); };
  G.destroy = function () { cancelAnimationFrame(this.raf); document.removeEventListener('keydown', this.onKey); if (this.el.parentNode) this.el.parentNode.removeChild(this.el); AFAL.audio.music(false); this.over = true; };

  /* ---------- picture for the portal, map and exam editor: the real backdrop + a row of forts ---------- */
  function snapshot(cv, L, w, h) {
    var b = new Backdrop(cv); b.fixed = { width: w, height: h }; b.draw(3, 0, 140, 1, '#FFC93C');
    var c = cv.getContext('2d'), cols = ['#FFC93C', '#FF5A36', '#22C3A6', '#8C6CFF', '#FF7EB6'];
    function rr(x, y, ww, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); }
    var cw = w * 0.16, gap = (w - cw * 5) / 6;
    cols.forEach(function (col, i) {
      var x = gap + i * (cw + gap), y = h * 0.1, hh = h * 0.3;
      c.fillStyle = i === 0 ? 'rgba(255,201,60,.25)' : 'rgba(14,10,48,.75)'; rr(x, y, cw, hh, 10); c.fill();
      c.fillStyle = col; var s = cw / 64 * 0.6, ox = x + cw * 0.2, oy = y + hh * 0.12;
      [[6, 20, 14, 38], [44, 20, 14, 38], [16, 30, 32, 28], [24, 12, 16, 46]].forEach(function (r) { c.fillRect(ox + r[0] * s, oy + r[1] * s * 0.8, r[2] * s, r[3] * s * 0.8); });
    });
    // the code lock in the middle
    var lx = w / 2, ly = h * 0.6, R = Math.min(w, h) * 0.06;
    c.fillStyle = 'rgba(14,10,48,.85)'; rr(lx - R * 5, ly - R * 1.6, R * 10, R * 3.2, R); c.fill();
    c.strokeStyle = '#FFC93C'; c.lineWidth = 2; c.stroke();
    [['#FF5A36', 'tri'], ['#22C3A6', 'circ'], ['#FFC93C', 'sq']].forEach(function (s, i) {
      var x = lx + (i - 1) * R * 3; c.fillStyle = s[0]; c.beginPath();
      if (s[1] === 'tri') { c.moveTo(x, ly - R); c.lineTo(x + R, ly + R * 0.8); c.lineTo(x - R, ly + R * 0.8); }
      else if (s[1] === 'circ') c.arc(x, ly, R, 0, 6.29); else c.rect(x - R * 0.85, ly - R * 0.85, R * 1.7, R * 1.7);
      c.closePath(); c.fill();
    });
  }
  function prepare(L) { if (L.n) { L.noFail = true; AFAL.questions.fillCampaignQueues(L); } return L; }   // wrong answers cost nothing in the levels map; an exam keeps the teacher's lives

  var HOW_EN = 'Answer the question. A right answer gives you a <b>key</b>. Use the key to <b>collect crystals</b>, <b>try a rival fort\'s secret code</b> (after each try you see how many shapes are in the right place, and how many are in the code but elsewhere), or <b>raise a shield</b>. Crack a code to take 15% of its crystals. A wrong answer costs nothing: read the right one and keep going.<br><span class="small">Keyboard: <kbd>1</kbd>–<kbd>4</kbd> answers, then <kbd>1</kbd>–<kbd>3</kbd> for the key, <kbd>1</kbd>–<kbd>6</kbd> shapes, <kbd>Enter</kbd> try.</span>';
  F.META = {
    tag: 'أجب لتكسب مفاتيح، وافتح رموز الحصون',
    doneLabel: 'الأسئلة', prLabel: 'الأخطاء', powers: ['', ''], noPowers: true, loseTitle: 'لم تكتمل المرحلة',
    how: function () {
      if (AFAL.i18n && AFAL.i18n.lang !== 'ar') return HOW_EN;
      return 'أجب عن السؤال. كل إجابة صحيحة تعطيك <b>مفتاحًا</b>. بالمفتاح <b>تجمع البلورات</b>، أو <b>تجرّب رمز حصن آخر</b> (بعد كل محاولة ترى كم شكلًا في مكانه، وكم شكلًا موجودًا في مكان آخر)، أو <b>تقوّي درعك</b>. من يفتح رمزًا يأخذ ١٥٪ من بلورات صاحبه.<br>' +
        'الإجابة الخاطئة لا تُخسرك شيئًا: اقرأ الإجابة الصحيحة وتابع.<br><span class="small">لوحة المفاتيح: <kbd>1</kbd>–<kbd>4</kbd> للإجابات، ثم <kbd>1</kbd>–<kbd>3</kbd> لاختيار ما تفعله بالمفتاح، و<kbd>1</kbd>–<kbd>6</kbd> للأشكال، و<kbd>Enter</kbd> للتجربة.</span>';
    },
    preInfo: function (L) { var sp = F.spec(L); return '<div class="meta"><span>' + fill('الرمز {n} أشكال', sp.len) + ' ' + fill('من {n}', sp.pool) + '</span><span>' + T('٥ حصون منافسة') + '</span></div>'; }
  };
  F.Game = Game; F.snapshot = snapshot; F.prepare = prepare; F.shapeSvg = shapeSvg; F.fortSvg = fortSvg; F.makeState = makeState;
})(window);
