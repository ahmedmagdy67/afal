/* حراس الواحة (v2): controller (loop, input, session, bots, events -> sound/effects/results).
   Same interface as مصنع الفرز's Game so the app shell treats both games the same way.
   Controls: touch/mouse: tap a lane (or slide across lanes) to move the guardian, tap a quiver button to shoot,
   tap the glowing guardian for «غضب الصحراء», tap a card to pick a perk.
   Keyboard (solo): ← → or A D move · 1–4 shoot (1 = left-most button) · Space rage · F storm · V repair.
   Keyboard (local multiplayer): each player's 4 keys shoot; the guardian aims by himself at the most urgent scarab. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, OA = AFAL.Oasis, TICK = OA.TICK, AR = AFAL.ar;
  var KEYS = {
    solo: { bins: ['Digit1', 'Digit2', 'Digit3', 'Digit4'], labels: ['1', '2', '3', '4'] },
    p: [{ bins: ['KeyQ', 'KeyW', 'KeyE', 'KeyR'], labels: ['Q', 'W', 'E', 'R'] }, { bins: ['KeyU', 'KeyI', 'KeyO', 'KeyP'], labels: ['U', 'I', 'O', 'P'] },
        { bins: ['KeyZ', 'KeyX', 'KeyC', 'KeyV'], labels: ['Z', 'X', 'C', 'V'] }, { bins: ['Digit7', 'Digit8', 'Digit9', 'Digit0'], labels: ['7', '8', '9', '0'] }]
  };
  function N(n) { return AR.toArabicDigits(n); }

  function Game(canvas, opts) {
    var self = this;
    this.opts = opts; this.mode = opts.mode; this.L = opts.level;
    if (this.mode === 'local') this.L.maxLanes = 3;
    this.players = opts.players || [{ seat: 0, name: 'أنت', color: OA.COLORS.coral }];
    this.session = new AFAL.net.LocalSession({ players: this.players, seed: this.L.seed });
    this.lanes = this.players.map(function (p, i) { return new OA.Field(self.L, i); });
    this.bots = [];
    this.players.forEach(function (p, i) { if (p.bot) self.bots.push(new OA.Bot(self.lanes[i], self.session, i, OA.Bot.SKILLS[p.bot] || OA.Bot.SKILLS[3])); });
    this.session.onAction(function (a) { var f = self.lanes[a.p]; if (f) f.apply(a); });
    this.r = new OA.Renderer(canvas); this.r.reduce = !!AFAL.save.data.settings.reduceMotion;
    this.r.setLanes(this.lanes, { players: this.players, compact: this.mode === 'local', noBanner: this.mode === 'attract', powersLeft: this.mode === 'solo' && !this.L.exam ? 78 : 0 });
    this.ui = this.lanes.map(function () { return { slide: null, keys: null, keyset: null }; });
    this.mistakes = []; this.tick = 0; this.acc = 0; this.paused = false; this.over = false;
    this.countdown = this.mode === 'attract' ? 0 : 2.4; this.endTimer = -1; this.raf = 0;
    this.silent = this.mode === 'attract';
    this.setKeys(opts.keysets);
    this.bind(canvas);
    this.onResize = function () { self.r.resize(); }; g.addEventListener('resize', this.onResize);
  }
  var G = Game.prototype;
  G.setKeys = function (keysets) {
    var self = this, kb = g.matchMedia && g.matchMedia('(hover:hover) and (pointer:fine)').matches;
    this.keymap = {};
    this.lanes.forEach(function (f, i) {
      if (self.players[i].bot || self.mode === 'attract') return;
      var ks = self.mode === 'solo' ? KEYS.solo : KEYS.p[keysets ? keysets[i] : i];
      self.ui[i].keyset = ks;
      for (var j = 0; j < 4; j++) self.keymap[ks.bins[j]] = { seat: i, vis: j };
      if (kb) self.ui[i].keys = true;
    });
    this.onKey = function (e) {
      if (self.paused || self.over || self.countdown > 0) return;
      var solo = self.mode === 'solo', f0 = self.lanes[0];
      if (e.code === 'Escape' || (e.code === 'KeyP' && solo)) { self.opts.onPause && self.opts.onPause(); return; }
      if (solo && e.code === 'KeyF') { self.power('freeze'); return; }
      if (solo && e.code === 'KeyV') { self.power('valve'); return; }
      if (solo && (e.code === 'ArrowLeft' || e.code === 'KeyA')) { e.preventDefault(); self.move(0, f0.hero.lane + 1); return; }
      if (solo && (e.code === 'ArrowRight' || e.code === 'KeyD')) { e.preventDefault(); self.move(0, f0.hero.lane - 1); return; }
      if (solo && e.code === 'Space') { e.preventDefault(); self.session.send({ p: 0, type: 'rage' }); return; }
      var m = self.keymap[e.code]; if (!m) return;
      e.preventDefault(); AFAL.audio.init();
      var f = self.lanes[m.seat];
      if (f.perkOffer) { if (m.vis < f.perkOffer.length) self.session.send({ p: m.seat, type: 'perk', i: m.vis }); return; }
      var k = f.k; if (m.vis >= k) return;
      var a = { p: m.seat, type: 'shoot', b: k - 1 - m.vis };
      if (!solo) { var tgt = self.aimFor(f); if (tgt != null) a.lane = tgt; }
      self.session.send(a);
    };
    g.addEventListener('keydown', this.onKey);
  };
  /* aim assist for keyboard multiplayer: the most urgent word scarab's lane */
  G.aimFor = function (f) {
    if (f.seg.type === 'mcq') return null;
    var best = null; f.foes.forEach(function (e) { if (e.kind === 'word' && e.st === 'walk' && e.y < 1 && (!best || e.y < best.y)) best = e; });
    return best ? best.lane : null;
  };
  G.move = function (seat, lane) { var f = this.lanes[seat]; if (lane < 0 || lane >= f.nl) return; this.session.send({ p: seat, type: 'move', lane: lane }); };
  G.bind = function (cv) {
    var self = this; cv.style.touchAction = 'none';
    function pt(e) { var b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
    this.pd = function (e) {
      if (self.mode === 'attract' || self.paused || self.over || self.countdown > 0) return;
      AFAL.audio.init();
      var p = pt(e), h = self.r.hit(p.x, p.y); if (!h) return;
      var i = h.v.i, f = h.v.lane; if (self.players[i].bot || f.state !== 'play') return;
      var z = self.r.zoneAt(h.v, h.x, h.y); if (!z) return;
      if (z.zone === 'perk') self.session.send({ p: i, type: 'perk', i: z.i });
      else if (z.zone === 'btn') self.session.send({ p: i, type: 'shoot', b: z.b });
      else if (z.zone === 'hero') self.session.send({ p: i, type: 'rage' });
      else if (z.zone === 'lane') { self.move(i, z.lane); self.ui[i].slide = { pid: e.pointerId, v: h.v }; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
    };
    this.pm = function (e) {
      var p = pt(e);
      self.ui.forEach(function (ui, i) {
        var s = ui.slide; if (!s || s.pid !== e.pointerId) return;
        var h = self.r.hit(p.x, p.y); if (!h || h.v !== s.v) return;
        var z = self.r.zoneAt(h.v, h.x, h.y); if (z && z.zone === 'lane' && z.lane !== self.lanes[i].hero.lane) self.move(i, z.lane);
      });
    };
    this.pu = function (e) { self.ui.forEach(function (ui) { if (ui.slide && ui.slide.pid === e.pointerId) ui.slide = null; }); };
    cv.addEventListener('pointerdown', this.pd); g.addEventListener('pointermove', this.pm); g.addEventListener('pointerup', this.pu); g.addEventListener('pointercancel', this.pu);
  };
  G.power = function (kind) {
    if (this.mode !== 'solo' || this.paused || this.over || this.countdown > 0) return false;
    if (!AFAL.economy.useItem(kind)) return false;
    this.session.send({ p: 0, type: 'power', kind: kind }); return true;
  };
  G.start = function () {
    var self = this; if (!this.silent) AFAL.audio.music(true, 100 + Math.min(40, (this.L.n || 100) / 25));
    this.last = performance.now();
    function loop(now) { var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now; self.raf = g.requestAnimationFrame(loop); try { self.update(dt); } catch (err) { console.error(err); } }
    this.raf = g.requestAnimationFrame(loop);
  };
  G.update = function (dt) {
    if (!this.paused) {
      if (this.countdown > 0) { var b = Math.ceil(this.countdown); this.countdown -= dt; if (Math.ceil(this.countdown) !== b && !this.silent) AFAL.audio.click(); }
      else if (!this.over) {
        this.acc += dt;
        while (this.acc >= TICK) {
          this.acc -= TICK; this.tick++; this.session.setTick(this.tick);
          for (var k = 0; k < this.bots.length; k++) this.bots[k].step();
          for (var i = 0; i < this.lanes.length; i++) { this.lanes[i].step(); this.drain(i); }
          this.checkEnd(); if (this.over) break;
        }
      }
      if (this.endTimer > 0) { this.endTimer -= dt; if (this.endTimer <= 0) this.finish(); }
    }
    var self = this;
    var uiR = this.ui.map(function (u, i) {
      var keys = null; if (u.keys && u.keyset) { var k = self.lanes[i].k; keys = []; for (var j = 0; j < k; j++) keys[k - 1 - j] = u.keyset.labels[j]; }
      return { keys: keys };
    });
    this.r.frame(this.paused ? 0 : dt, uiR);
    if (this.countdown > 0) this.drawCountdown();
    if (this.opts.onHud) this.opts.onHud(this.lanes[0], this);
  };
  G.drawCountdown = function () {
    var ctx = this.r.ctx, n = Math.ceil(this.countdown), k = this.countdown - Math.floor(this.countdown);
    ctx.setTransform(this.r.dpr, 0, 0, this.r.dpr, 0, 0); ctx.fillStyle = 'rgba(14,10,48,0.45)'; ctx.fillRect(0, 0, this.r.W, this.r.H);
    ctx.save(); ctx.translate(this.r.W / 2, this.r.H / 2); ctx.scale(1 + k * 0.6, 1 + k * 0.6);
    ctx.font = '400 ' + Math.round(Math.min(160, this.r.H * 0.25)) + 'px Lalezar, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFC93C'; ctx.strokeStyle = '#0E0A30'; ctx.lineWidth = 10; var t = N(n); ctx.strokeText(t, 0, 0); ctx.fillText(t, 0, 0); ctx.restore();
  };
  G.drain = function (i) {
    var f = this.lanes[i], v = this.r.views[i], silent = this.silent, A = AFAL.audio;
    while (f.events.length) {
      var e = f.events.shift(); this.r.onEvent(v, e);
      if (silent) continue;
      var t = e.type;
      if (t === 'shot') A.whoosh();
      else if (t === 'pellet' || t === 'hit' || t === 'bounce') A.click();
      else if (t === 'pop') A.chute();
      else if (t === 'kill') { if (e.foe.golden) A.golden(); else if (e.pts) A.correct(Math.min(9, f.combo - 1)); else A.click(); }
      else if (t === 'beam') A.correct(Math.min(9, f.combo - 1));
      else if (t === 'bossdown' || t === 'perk') A.golden();
      else if (t === 'date') A.grab();
      else if (t === 'miss' || t === 'wrong') {
        A.wrong();
        if (this.mode === 'solo' && e.item) this.mistakes.push({ text: e.item.text, why: e.text, kind: t });
        if (AFAL.save.data.settings.haptics && g.navigator.vibrate) try { g.navigator.vibrate([30, 40, 30]); } catch (er) {}
      } else if (t === 'leak' || t === 'stomp') A.wrong();
      else if (t === 'swap' || t === 'rush' || t === 'wave' || t === 'segment' || t === 'perks' || t === 'summon') A.alarm();
      else if (t === 'rage' || t === 'freeze') A.freeze(); else if (t === 'valve') A.whoosh();
    }
  };
  G.checkEnd = function () {
    if (this.over) return; var ls = this.lanes;
    if (this.mode === 'attract') { if (ls[0].state !== 'play') { this.over = true; this.endTimer = 1.2; } return; }
    if (this.mode === 'solo') { if (ls[0].state !== 'play') { this.over = true; this.endTimer = 1.1; if (!this.silent) { AFAL.audio.music(false); if (ls[0].state === 'won') AFAL.audio.win(); else AFAL.audio.lose(); } } return; }
    var winner = ls.filter(function (l) { return l.state === 'won'; })[0], alive = ls.filter(function (l) { return l.state === 'play'; });
    if (winner || !alive.length) { this.over = true; this.endTimer = 1.6; ls.forEach(function (l) { if (l.state === 'play') l.state = 'stopped'; }); AFAL.audio.music(false); AFAL.audio.win(); }
  };
  G.finish = function () {
    var self = this;
    if (this.mode === 'attract') { this.opts.onEnd && this.opts.onEnd({ attract: true }); return; }
    if (this.mode === 'solo') {
      var f = this.lanes[0], stars = f.stars(), won = f.state === 'won', round = f.isRound();
      var coins = round ? 0 : won ? 10 + stars * 5 + f.coins + Math.floor(f.score / 100) : Math.floor(f.done / 2);
      var rec = won && !round ? AFAL.economy.recordLevel('oasis', this.L.n, stars, f.score) : null;
      if (rec && rec.firstClear) coins += 10;
      if (coins) AFAL.economy.addCoins(coins);
      var st = AFAL.save.data.stats; st.played++; st.sorted += f.correct + f.mistakes; st.correct += f.correct; st.seconds += Math.round(f.tick / 60); AFAL.save.write();
      this.opts.onEnd && this.opts.onEnd({ won: won, stars: stars, coins: coins, score: f.score, correct: f.correct, mistakes: f.mistakes, bestCombo: f.bestCombo, seconds: Math.round(f.tick / 60), list: this.mistakes, rec: rec, level: this.L, answers: f.answers, pct: f.pct(), total: f.total, timeUp: f.timeUp });
      return;
    }
    var rank = this.lanes.map(function (l, i) { return { i: i, p: self.players[i], won: l.state === 'won', done: l.done, score: l.score, mistakes: l.mistakes, lost: l.state === 'lost', t: l.finishTick || 1e9 }; });
    rank.sort(function (a, b) { return (b.won - a.won) || (a.won && b.won ? a.t - b.t : 0) || (b.done - a.done) || (b.score - a.score); });
    this.opts.onEnd && this.opts.onEnd({ local: true, rank: rank });
  };
  G.pause = function () { this.paused = true; AFAL.audio.music(false); };
  G.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over) AFAL.audio.music(true, 100); };
  G.destroy = function () {
    g.cancelAnimationFrame(this.raf); g.removeEventListener('keydown', this.onKey); g.removeEventListener('resize', this.onResize);
    g.removeEventListener('pointermove', this.pm); g.removeEventListener('pointerup', this.pu); g.removeEventListener('pointercancel', this.pu);
    this.r.cv.removeEventListener('pointerdown', this.pd); this.session.close(); if (!this.silent) AFAL.audio.music(false);
  };

  /* text for the app shell (pre-level card, HUD labels); read by app.js through kit.META */
  var HOW_EN = '<b>Move</b> to a scarab\'s lane by tapping the lane, then <b>press its group\'s button</b> at the bottom to shoot. The first arrow that hits a scarab is your answer.<br>' +
    '<b>Gate of Truth:</b> read the statement at the top, then shoot “true” or “false”. <b>The Scarab King:</b> shoot the right answer before he reaches the wall.<br>' +
    'When the fury meter under the guardian is full, tap him: <b>Desert Fury</b> pushes the scarabs back.<br>' +
    '<span class="small">Keyboard: arrows or <kbd>A</kbd> <kbd>D</kbd> to move, <kbd>1</kbd>–<kbd>4</kbd> for the buttons, <kbd>Space</kbd> for fury.</span>';
  var META = {
    tag: 'احمِ الواحة بالسهم الصحيح',
    doneLabel: 'الجعارين', prLabel: 'سور الواحة', powers: ['عاصفة', 'إصلاح'],
    how: function (L) {
      if (AFAL.i18n && AFAL.i18n.lang !== 'ar') return HOW_EN;
      return '<b>انتقل</b> إلى ممر الجعران بلمس الممر، ثم <b>اضغط زر مجموعته</b> في الأسفل فينطلق السهم. أول سهم يصيب الجعران هو إجابتك.<br>' +
        '<b>بوابة الحقيقة:</b> اقرأ العبارة في الأعلى، ثم ارمِ «صواب» أو «خطأ». <b>الجعران الملك:</b> ارمِ الإجابة الصحيحة قبل أن يصل إلى السور.<br>' +
        'إذا امتلأ عدّاد الغضب تحت الحارس فالمسه: <b>غضب الصحراء</b> يردّ الجعارين.<br>' +
        '<span class="small">لوحة المفاتيح: الأسهم أو <kbd dir="ltr">A</kbd> <kbd dir="ltr">D</kbd> للتنقل، <kbd dir="ltr">1</kbd>–<kbd dir="ltr">4</kbd> للأزرار، <kbd dir="ltr">Space</kbd> للغضب.</span>';
    },
    preInfo: function (L) {
      try {
        var f = new OA.Field(L, 0), waves = 0, kinds = [];
        f.segs.forEach(function (s) { var S = AFAL.questions.segSize(s); waves += s.type === 'mcq' ? 1 : S <= 6 ? 1 : S <= 12 ? 2 : S <= 20 ? 3 : 4; });
        for (var k in OA.FOES) if (OA.FOES[k].from <= (L.n || 0)) kinds.push(OA.FOES[k].name);
        var nw = null; for (var k2 in OA.FOES) if (OA.FOES[k2].from === L.n) nw = OA.FOES[k2];
        var html = '<div class="meta"><span>' + (f.nl === 2 ? 'ممرّان' : N(f.nl) + ' ممرات') + '</span><span>' + (waves === 1 ? 'موجة واحدة' : waves === 2 ? 'موجتان' : N(waves) + ' موجات') + '</span>' + (L.segments.some(function (s) { return s.type === 'mcq'; }) ? '<span>الجعران الملك</span>' : '') + '</div>';
        if (nw) html += '<div class="mods"><span class="mod"><b>عدو جديد: ' + nw.name + '.</b> ' + nw.how + '</span></div>';
        else if (kinds.length) html += '<div class="mods"><span class="mod"><b>الأعداء:</b> الجعران العادي، ' + kinds.join('، ') + '</span></div>';
        return html;
      } catch (e) { return ''; }
    }
  };
  OA.Game = Game; OA.KEYS = KEYS; OA.META = META;
})(window);
