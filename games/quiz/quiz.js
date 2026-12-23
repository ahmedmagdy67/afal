/* «اختبار سريع»: a plain quiz (no game): one question on screen, 2-4 answer tiles, a countdown per question,
   points for right + fast answers, streaks. Original AF'AL look (Spark identity), not a copy of any product.
   Uses the same level object as the games (AFAL.levels.exam -> segments with queues), so the same teacher
   sets, exam settings (time, attempts, shuffle, pass, count, speed), rooms (individual / group) and reports apply.
   Exposes the same Game interface as the games: new Game(canvas, opts) / start / pause / resume / destroy / power. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar;
  var COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8B6CFF'], MARKS = ['أ', 'ب', 'ج', 'د'];
  var QTIME = [40, 30, 20, 15, 10];       // seconds per question by the exam "speed" setting
  var TYPE_TXT = { cat: 'صنّف', tf: 'صواب أم خطأ؟', mcq: 'اختر الإجابة' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function N(n) { return AR.toArabicDigits(n); }

  /* flatten the level's segments into quiz questions */
  function build(L) {
    var out = [];
    L.segments.forEach(function (sg) {
      (sg.queue || []).forEach(function (it) {
        var q = { type: sg.type, text: it.text, why: it.why, key: it.key, opts: [] };
        if (sg.type === 'cat') { q.prompt = '«' + it.text + '» من أي مجموعة؟'; q.opts = sg.bins.map(function (b) { return { key: b.key, label: b.label }; }); }
        else if (sg.type === 'tf') { q.prompt = it.text; q.opts = [{ key: 't', label: 'صواب' }, { key: 'f', label: 'خطأ' }]; }
        else { q.prompt = it.text; q.opts = it.choices.map(function (c, i) { return { key: 'c' + i, label: c }; }); }
        out.push(q);
      });
    });
    return out;
  }

  /* the "lane" the app HUD and the room board read (same fields as the game sims) */
  function QuizState(L) {
    this.L = L; this.qs = build(L); this.i = 0; this.total = this.qs.length;
    this.score = 0; this.combo = 0; this.bestCombo = 0; this.correct = 0; this.mistakes = 0; this.resolved = 0; this.done = 0;
    this.pressure = 0; this.answers = []; this.state = 'play'; this.t = 0; this.timeUp = false; this.tick = 0;
    this.qTime = QTIME[Math.max(0, Math.min(4, (L.speed || 3) - 1))]; this.qLeft = this.qTime;
  }
  var S = QuizState.prototype;
  S.mult = function () { return Math.min(5, 1 + Math.floor(this.combo / 3)); };
  S.progress = function () { return { n: this.resolved, of: this.total }; };
  S.timeLeft = function () { return this.L.timeLimit ? Math.max(0, this.L.timeLimit - this.t) : 0; };
  S.isRound = function () { return true; };
  S.pct = function () { return this.total ? Math.round(this.correct / this.total * 100) : 0; };
  S.stars = function () { var p = this.pct(); return p >= 90 ? 3 : p >= 70 ? 2 : p >= (this.L.pass || 50) ? 1 : 0; };
  S.cur = function () { return this.qs[this.i]; };
  S.answer = function (key) {           // key null = no answer (question timer ran out)
    var q = this.cur(); if (!q || this.state !== 'play') return null;
    var ok = key === q.key, given = '', pts = 0;
    q.opts.forEach(function (o) { if (o.key === key) given = o.label; });
    if (ok) { this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); this.correct++; pts = Math.round((500 + 500 * this.qLeft / this.qTime) * (1 + 0.1 * (this.mult() - 1))); this.score += pts; }
    else { this.combo = 0; this.mistakes++; }
    if (!this.L.noFail && !ok) this.pressure = Math.min(1, this.pressure + this.L.pressure.wrong);
    this.answers.push({ q: q.text, ok: ok, type: q.type, given: given });
    this.resolved++; this.done = this.resolved;
    return { ok: ok, pts: pts, q: q, given: given };
  };
  S.next = function () { this.i++; this.qLeft = this.qTime; if (this.i >= this.total) this.state = 'won'; else if (this.pressure >= 1) this.state = 'lost'; };
  S.closeOut = function () { for (var j = this.i; j < this.total; j++) { var q = this.qs[j]; if (j === this.i && this.answers.length > j) continue; this.answers.push({ q: q.text, ok: false, type: q.type, given: '' }); } this.resolved = this.total; this.i = this.total; this.state = 'won'; };

  function Game(canvas, opts) {
    this.opts = opts; this.mode = opts.mode; this.L = opts.level; this.cv = canvas;
    this.f = new QuizState(this.L); this.lanes = [this.f];
    this.paused = false; this.over = false; this.countdown = 2.4; this.phase = 'intro'; this.lock = 0; this.raf = 0;
    this.silent = opts.mode === 'attract';
    var host = canvas.parentNode, el = this.el = document.createElement('div'); el.className = 'quiz'; host.appendChild(el);
    canvas.style.visibility = 'hidden';
    var self = this;
    this.onKey = function (e) { if (self.phase !== 'ask' || self.paused) return; var m = /^Digit([1-4])$/.exec(e.code) || /^Numpad([1-4])$/.exec(e.code); if (m) { var q = self.f.cur(); var o = q && q.opts[+m[1] - 1]; if (o) self.pick(o.key); } if (e.code === 'Escape' || e.code === 'KeyP') self.opts.onPause && self.opts.onPause(); };
    document.addEventListener('keydown', this.onKey);
  }
  var G = Game.prototype;
  G.power = function () { return false; };
  G.start = function () {
    var self = this; this.last = performance.now();
    this.el.innerHTML = '<div class="qz-intro"><div class="qz-spark">✦</div><h2>' + esc(this.L.title || 'اختبار') + '</h2><p>' + AR.count(this.f.total, 'q') + '، ' + AR.count(this.f.qTime, 'sec') + ' لكل سؤال</p><div class="qz-cd" id="qzCd">3</div></div>';
    var loop = function (now) { self.raf = requestAnimationFrame(loop); var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now; try { self.update(dt); } catch (e) { console.error(e); } };
    this.raf = requestAnimationFrame(loop);
    if (!this.silent) AFAL.audio.music(true, 96);
  };
  G.update = function (dt) {
    if (this.paused || this.over) return;
    var f = this.f; f.tick++;
    if (this.phase === 'intro') { this.countdown -= dt; var c = this.el.querySelector('#qzCd'); if (c) c.textContent = N(Math.max(1, Math.ceil(this.countdown / 0.8))); if (this.countdown <= 0) this.ask(); this.opts.onHud && this.opts.onHud(f); return; }
    f.t += dt;
    if (f.L.timeLimit && f.t >= f.L.timeLimit && f.state === 'play') { f.timeUp = true; if (this.phase === 'ask') f.answer(null); f.closeOut(); this.end(); return; }
    if (this.phase === 'ask') {
      f.qLeft = Math.max(0, f.qLeft - dt);
      var ring = this.el.querySelector('.qz-ring i'), sec = this.el.querySelector('.qz-sec');
      if (ring) ring.style.transform = 'scaleX(' + (f.qLeft / f.qTime) + ')';
      if (sec) { var s = Math.ceil(f.qLeft); if (sec._s !== s) { sec._s = s; sec.textContent = N(s); sec.classList.toggle('hot', s <= 5); if (s <= 3 && s > 0 && !this.silent) AFAL.audio.click(); } }
      if (f.qLeft <= 0) this.reveal(null);
    } else if (this.phase === 'show') { this.lock -= dt; if (this.lock <= 0) { f.next(); if (f.state !== 'play') this.end(); else this.ask(); } }
    this.opts.onHud && this.opts.onHud(f);
  };
  G.ask = function () {
    var f = this.f, q = f.cur(), self = this; this.phase = 'ask';
    var many = q.opts.length > 2;
    this.el.innerHTML = '<div class="qz-top"><span class="qz-type">' + TYPE_TXT[q.type] + '</span><span class="qz-n">سؤال ' + N(f.i + 1) + ' من ' + N(f.total) + '</span></div>' +
      '<div class="qz-card"><div class="qz-q">' + esc(q.prompt) + '</div><div class="qz-timer"><div class="qz-ring"><i></i></div><b class="qz-sec">' + N(f.qTime) + '</b></div></div>' +
      '<div class="qz-opts' + (many ? '' : ' two') + (q.type === 'tf' ? ' tf' : '') + '">' + q.opts.map(function (o, i) {
        var col = q.type === 'tf' ? (o.key === 't' ? '#22C3A6' : '#FF5A36') : COLORS[i % 4];
        return '<button class="qz-opt" data-k="' + esc(o.key) + '" style="--qc:' + col + '"><em>' + (q.type === 'tf' ? (o.key === 't' ? '✔' : '✘') : (AFAL.i18n ? AFAL.i18n.ui(MARKS[i]) : MARKS[i])) + '</em><span>' + esc(o.label) + '</span><kbd>' + (i + 1) + '</kbd></button>'; }).join('') + '</div>' +
      '<div class="qz-foot"><span class="qz-streak">' + (f.combo >= 2 ? 'سلسلة ' + N(f.combo) + ' 🔥' : '') + '</span></div>';
    Array.prototype.forEach.call(this.el.querySelectorAll('.qz-opt'), function (b) { b.addEventListener('click', function () { self.pick(b.getAttribute('data-k')); }); });
    var qEl = this.el.querySelector('.qz-q'); if (q.prompt.length > 60) qEl.classList.add('long');
  };
  G.pick = function (key) { if (this.phase !== 'ask' || this.paused) return; this.reveal(key); };
  G.reveal = function (key) {
    var f = this.f, r = f.answer(key); if (!r) return; this.phase = 'show'; this.lock = r.ok ? 1.2 : 2.0;
    Array.prototype.forEach.call(this.el.querySelectorAll('.qz-opt'), function (b) { var k = b.getAttribute('data-k'); b.disabled = true; if (k === r.q.key) b.classList.add('right'); else if (k === key) b.classList.add('wrong'); else b.classList.add('dim'); });
    var foot = this.el.querySelector('.qz-foot');
    foot.innerHTML = r.ok ? '<span class="qz-ok">صحيح! +' + N(r.pts) + '</span>' : '<span class="qz-bad">' + (key == null ? 'انتهى الوقت' : 'خطأ') + '</span><span class="qz-why">' + esc(r.q.why || '') + '</span>';
    if (!this.silent) { if (r.ok) AFAL.audio.correct(f.combo); else AFAL.audio.wrong(); }
  };
  G.end = function () {
    if (this.over) return; this.over = true; var f = this.f, self = this;
    if (!this.silent) { AFAL.audio.music(false); if (f.state === 'won') AFAL.audio.win(); else AFAL.audio.lose(); }
    var st = AFAL.save.data.stats; st.played++; st.correct += f.correct; st.seconds += Math.round(f.t); AFAL.save.write();
    setTimeout(function () {
      self.opts.onEnd && self.opts.onEnd({ won: f.state === 'won', stars: f.stars(), coins: 0, score: f.score, correct: f.correct, mistakes: f.mistakes, bestCombo: f.bestCombo, seconds: Math.round(f.t), list: [], rec: null, level: self.L, answers: f.answers, pct: f.pct(), total: f.total, timeUp: f.timeUp });
    }, 900);
  };
  G.pause = function () { this.paused = true; AFAL.audio.music(false); };
  G.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over) AFAL.audio.music(true, 96); };
  G.destroy = function () { cancelAnimationFrame(this.raf); document.removeEventListener('keydown', this.onKey); if (this.el.parentNode) this.el.parentNode.removeChild(this.el); this.cv.style.visibility = ''; AFAL.audio.music(false); this.over = true; };

  /* static picture for the exam editor / portal (no fake game art: it IS what the quiz looks like) */
  function preview(cv, w, h) {
    var c = cv.getContext('2d'); cv.width = w; cv.height = h;
    var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2A1F7A'); gr.addColorStop(1, '#161046'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    function rr(x, y, ww, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); }
    c.fillStyle = '#FFF6E0'; rr(w * 0.08, h * 0.1, w * 0.84, h * 0.3, 12); c.fill();
    c.fillStyle = '#140F3A'; c.font = '900 ' + Math.round(h * 0.1) + 'px Cairo, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
    c.fillText('جمع «كتاب»؟', w / 2, h * 0.25);
    c.fillStyle = '#FFC93C'; rr(w * 0.08, h * 0.43, w * 0.84 * 0.7, 6, 3); c.fill();
    var labels = ['كتب', 'كتابين', 'كتابات', 'كاتب'];
    for (var i = 0; i < 4; i++) { var x = w * 0.08 + (i % 2) * w * 0.43, y = h * 0.52 + Math.floor(i / 2) * h * 0.23; c.fillStyle = COLORS[i]; rr(x, y, w * 0.41, h * 0.19, 10); c.fill(); c.fillStyle = '#fff'; c.font = '800 ' + Math.round(h * 0.085) + 'px Cairo, sans-serif'; c.fillText(labels[i], x + w * 0.205, y + h * 0.095); }
  }

  AFAL.Quiz = { Game: Game, State: QuizState, build: build, preview: preview, QTIME: QTIME };
})(window);
