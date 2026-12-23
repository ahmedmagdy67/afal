/* مصنع الفرز: game controller. Owns the loop, input, session, bots, and turns lane events into
   sound / effects / results. Modes: 'solo', 'local' (2-4 on one device, any seat can be a bot), 'attract'. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, SF = AFAL.SortFactory, TICK = SF.TICK;

  var KEYSETS = {
    solo: { bins: ['Digit1', 'Digit2', 'Digit3', 'Digit4'], labels: ['1', '2', '3', '4'], reject: ['Space', 'Digit0', 'Backspace'], rejectLabel: 'مسافة' },
    p: [
      { bins: ['KeyQ', 'KeyW', 'KeyE', 'KeyR'], labels: ['Q', 'W', 'E', 'R'], reject: ['KeyA'], rejectLabel: 'A' },
      { bins: ['KeyU', 'KeyI', 'KeyO', 'KeyP'], labels: ['U', 'I', 'O', 'P'], reject: ['KeyJ'], rejectLabel: 'J' },
      { bins: ['KeyZ', 'KeyX', 'KeyC', 'KeyV'], labels: ['Z', 'X', 'C', 'V'], reject: ['KeyB'], rejectLabel: 'B' },
      { bins: ['Digit7', 'Digit8', 'Digit9', 'Digit0'], labels: ['7', '8', '9', '0'], reject: ['Digit6'], rejectLabel: '6' }
    ]
  };

  function Game(canvas, opts) {
    var self = this;
    this.opts = opts; this.mode = opts.mode; this.L = opts.level;
    this.players = opts.players || [{ seat: 0, name: 'أنت', color: SF.COLORS.coral }];
    this.session = new AFAL.net.LocalSession({ players: this.players, seed: this.L.seed });
    this.lanes = this.players.map(function (p, i) { return new SF.Lane(self.L, i); });
    this.bots = [];
    this.players.forEach(function (p, i) { if (p.bot) self.bots.push(new SF.Bot(self.lanes[i], self.session, i, SF.Bot.SKILLS[p.bot] || SF.Bot.SKILLS[3])); });
    this.session.onAction(function (a) { var ln = self.lanes[a.p]; if (ln) ln.apply(a); });
    this.r = new SF.Renderer(canvas);
    this.r.reduce = !!(AFAL.save.data.settings.reduceMotion);
    this.r.setLanes(this.lanes, { players: this.players, compact: this.mode === 'local', noBanner: this.mode === 'attract' });
    this.ui = this.lanes.map(function () { return { held: null, dragSlot: null, sel: null, keys: null }; });
    this.mistakes = []; this.tick = 0; this.acc = 0; this.paused = false; this.over = false;
    this.countdown = this.mode === 'attract' ? 0 : 2.4; this.endTimer = -1; this.raf = 0; this.last = 0;
    this.silent = this.mode === 'attract';
    this.setupKeys();
    this.bind(canvas);
    this.onResize = function () { self.r.resize(); };
    g.addEventListener('resize', this.onResize);
  }

  Game.prototype.setupKeys = function () {
    var self = this, solo = this.mode === 'solo', canKb = g.matchMedia && g.matchMedia('(hover:hover) and (pointer:fine)').matches;
    this.keymap = {};
    this.lanes.forEach(function (ln, i) {
      if (self.players[i].bot || self.mode === 'attract') return;
      var ks = solo ? KEYSETS.solo : KEYSETS.p[self.opts.keysets ? self.opts.keysets[i] : i];
      var k = ln.slots.length, binLabels = [];
      for (var j = 0; j < k; j++) {               // j = visual position from the LEFT
        var slot = k - 1 - j;
        self.keymap[ks.bins[j]] = { seat: i, slot: slot };
        binLabels[slot] = ks.labels[j];
      }
      ks.reject.forEach(function (c) { self.keymap[c] = { seat: i, slot: -1 }; });
      if (canKb) self.ui[i].keys = { bins: binLabels, reject: ks.rejectLabel };
    });
    this.onKey = function (e) {
      if (self.paused || self.over || self.countdown > 0) return;
      if (e.code === 'Escape' || e.code === 'KeyP' && solo) { self.opts.onPause && self.opts.onPause(); return; }
      if (solo && e.code === 'KeyF') { self.power('freeze'); return; }
      if (solo && e.code === 'KeyV') { self.power('valve'); return; }
      var m = self.keymap[e.code]; if (!m) return;
      e.preventDefault(); AFAL.audio.init();
      self.sortFront(m.seat, m.slot);
    };
    g.addEventListener('keydown', this.onKey);
  };

  Game.prototype.sortFront = function (seat, slot) {
    var ln = this.lanes[seat], ui = this.ui[seat];
    if (ln.state !== 'play') return;
    var target = null;
    if (ui.sel) { var s = ln.find(ui.sel); if (s && s.st === 'belt') target = s; ui.sel = null; }
    if (!target) target = ln.front();
    if (!target) return;
    this.session.send({ p: seat, type: 'sort', id: target.id, slot: slot });
    if (AFAL.save.data.settings.haptics && g.navigator.vibrate) try { g.navigator.vibrate(12); } catch (e) {}
  };

  Game.prototype.bind = function (cv) {
    var self = this;
    cv.style.touchAction = 'none';
    function pt(e) { var b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
    this.pd = function (e) {
      if (self.mode === 'attract' || self.paused || self.over || self.countdown > 0) return;
      AFAL.audio.init();
      var p = pt(e), h = self.r.hit(p.x, p.y); if (!h) return;
      var i = h.v.i, ln = h.v.lane, ui = self.ui[i];
      if (self.players[i].bot || ln.state !== 'play') return;
      var slot = self.r.slotAt(h.v, h.x, h.y);
      if (slot !== null) { self.sortFront(i, slot); return; }
      var id = self.r.itemAt(h.v, h.x, h.y);
      if (id && !ui.held) {
        var it = ln.find(id);
        if (it && it.st === 'belt' && !(ln.L.mods.fog && it.x > 0.5)) {
          self.session.send({ p: i, type: 'grab', id: id });
          ui.held = { v: h.v, id: id, x: h.x, y: h.y, sx: h.x, sy: h.y, pid: e.pointerId, moved: false }; ui.touchLift = e.pointerType === 'touch' ? 36 : 0;
          AFAL.audio.grab();
          try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        }
      }
    };
    this.pm = function (e) {
      var p = pt(e);
      for (var i = 0; i < self.ui.length; i++) {
        var ui = self.ui[i], hd = ui.held;
        if (!hd || hd.pid !== e.pointerId) continue;
        var R = hd.v.r, x = p.x - R.x, y = p.y - R.y; if (R.rot) { x = R.w - x; y = R.h - y; }
        hd.x = x; hd.y = y;
        if (Math.abs(x - hd.sx) + Math.abs(y - hd.sy) > 10) hd.moved = true;
        ui.dragSlot = self.r.slotAt(hd.v, x, y - (ui.touchLift || 0));
      }
    };
    this.pu = function (e) {
      for (var i = 0; i < self.ui.length; i++) {
        var ui = self.ui[i], hd = ui.held;
        if (!hd || hd.pid !== e.pointerId) continue;
        var slot = self.r.slotAt(hd.v, hd.x, hd.y - (ui.touchLift || 0));
        var it = self.lanes[i].find(hd.id);
        if (it && it.st === 'held') {
          if (hd.moved && slot !== null) { self.session.send({ p: i, type: 'sort', id: hd.id, slot: slot }); }
          else {
            self.session.send({ p: i, type: 'drop', id: hd.id });
            if (!hd.moved) ui.sel = ui.sel === hd.id ? null : hd.id;   // tap = select, then tap a bin
          }
        }
        ui.held = null; ui.dragSlot = null;
      }
    };
    cv.addEventListener('pointerdown', this.pd);
    g.addEventListener('pointermove', this.pm);
    g.addEventListener('pointerup', this.pu);
    g.addEventListener('pointercancel', this.pu);
  };

  Game.prototype.power = function (kind) {
    if (this.mode !== 'solo' || this.paused || this.over || this.countdown > 0) return false;
    if (!AFAL.economy.useItem(kind)) return false;
    this.session.send({ p: 0, type: 'power', kind: kind });
    return true;
  };

  Game.prototype.start = function () {
    var self = this;
    if (!this.silent) AFAL.audio.music(true, 100 + Math.min(40, this.L.n / 25));
    this.last = performance.now();
    function loop(now) {
      var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now;
      self.raf = g.requestAnimationFrame(loop);
      try { self.update(dt); } catch (err) { if (g.console) console.error(err); }
    }
    this.raf = g.requestAnimationFrame(loop);
  };

  Game.prototype.update = function (dt) {
    var self = this;
    if (!this.paused) {
      if (this.countdown > 0) {
        var before = Math.ceil(this.countdown); this.countdown -= dt;
        if (Math.ceil(this.countdown) !== before && !this.silent) AFAL.audio.click();
      } else if (!this.over) {
        this.acc += dt;
        while (this.acc >= TICK) {
          this.acc -= TICK; this.tick++; this.session.setTick(this.tick);
          for (var b = 0; b < this.bots.length; b++) this.bots[b].step();
          for (var i = 0; i < this.lanes.length; i++) { this.lanes[i].step(); this.drain(i); }
          this.checkEnd();
          if (this.over) break;
        }
      }
      if (this.endTimer > 0) { this.endTimer -= dt; if (this.endTimer <= 0) this.finish(); }
    }
    this.r.frame(this.paused ? 0 : dt, this.ui);
    if (this.countdown > 0) this.drawCountdown();
    if (this.opts.onHud) this.opts.onHud(this.lanes[0], this);
  };

  Game.prototype.drawCountdown = function () {
    var ctx = this.r.ctx, n = Math.ceil(this.countdown), k = this.countdown - Math.floor(this.countdown);
    ctx.setTransform(this.r.dpr, 0, 0, this.r.dpr, 0, 0);
    ctx.fillStyle = 'rgba(14,10,48,0.45)'; ctx.fillRect(0, 0, this.r.W, this.r.H);
    var s = 1 + k * 0.6;
    ctx.save(); ctx.translate(this.r.W / 2, this.r.H / 2); ctx.scale(s, s);
    ctx.font = '400 ' + Math.round(Math.min(160, this.r.H * 0.25)) + 'px Lalezar, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFC93C'; ctx.strokeStyle = '#0E0A30'; ctx.lineWidth = 10;
    var txt = AFAL.ar.toArabicDigits(n);
    ctx.strokeText(txt, 0, 0); ctx.fillText(txt, 0, 0); ctx.restore();
  };

  Game.prototype.drain = function (i) {
    var ln = this.lanes[i], v = this.r.views[i], silent = this.silent;
    while (ln.events.length) {
      var e = ln.events.shift();
      this.r.onEvent(v, e);
      if (e.type === 'correct') {
        if (!silent) { if (e.item.golden) AFAL.audio.golden(); else if (e.slot < 0) AFAL.audio.chute(); else AFAL.audio.correct(Math.min(9, e.combo - 1)); }
        var p = v.pos[e.item.id];
        var tx = e.slot >= 0 ? v.bins[e.slot].x + v.bins[e.slot].w / 2 : v.chute.x + v.chute.w / 2;
        var ty = e.slot >= 0 ? v.bins[e.slot].y - 10 : v.chute.y - 10;
        this.r.floatText(v, tx, ty, '+' + AFAL.ar.toArabicDigits(e.pts) + (ln.mult() > 1 ? ' ×' + AFAL.ar.toArabicDigits(ln.mult()) : ''), e.item.golden ? '#FFC93C' : '#FFFFFF', 26);
        if (e.combo > 0 && e.combo % 8 === 0) { var mp = this.r.beltPos(v, 0.5); this.r.floatText(v, mp.x, mp.y - (v.belt.dir === 'v' ? 0 : v.belt.h * 0.6), 'سلسلة ' + AFAL.ar.toArabicDigits(e.combo) + '!', '#FFC93C', 40); }
      } else if (e.type === 'wrong' || e.type === 'miss') {
        if (!silent) AFAL.audio.wrong();
        if (this.mode === 'solo') this.mistakes.push({ text: e.item.text, why: e.text, kind: e.type });
        if (AFAL.save.data.settings.haptics && g.navigator.vibrate && !silent) try { g.navigator.vibrate([30, 40, 30]); } catch (er) {}
      } else if (e.type === 'swap' || e.type === 'rush' || e.type === 'segment') { if (!silent) AFAL.audio.alarm(); }
      else if (e.type === 'freeze') { if (!silent) AFAL.audio.freeze(); }
      else if (e.type === 'valve') { if (!silent) AFAL.audio.whoosh(); }
    }
  };

  Game.prototype.checkEnd = function () {
    if (this.over) return;
    var ls = this.lanes;
    if (this.mode === 'attract') {
      if (ls[0].state !== 'play') { this.over = true; this.endTimer = 1.2; }
      return;
    }
    if (this.mode === 'solo') {
      if (ls[0].state !== 'play') { this.over = true; this.endTimer = 1.1; if (!this.silent) { AFAL.audio.music(false); if (ls[0].state === 'won') AFAL.audio.win(); else AFAL.audio.lose(); } }
      return;
    }
    var winner = ls.filter(function (l) { return l.state === 'won'; })[0];
    var alive = ls.filter(function (l) { return l.state === 'play'; });
    if (winner || alive.length === 0) {
      this.over = true; this.endTimer = 1.6;
      ls.forEach(function (l) { if (l.state === 'play') l.state = 'stopped'; });
      AFAL.audio.music(false); AFAL.audio.win();
    }
  };

  Game.prototype.finish = function () {
    var self = this;
    if (this.mode === 'attract') { if (this.opts.onEnd) this.opts.onEnd({ attract: true }); return; }
    if (this.mode === 'solo') {
      var ln = this.lanes[0], stars = ln.stars(), won = ln.state === 'won';
      var round = ln.isRound();
      var coins = round ? 0 : won ? 10 + stars * 5 + ln.coins + Math.floor(ln.score / 100) : Math.floor(ln.done / 2);
      var rec = won && !round ? AFAL.economy.recordLevel(this.opts.gameId || 'sortfactory', this.L.n, stars, ln.score) : null;
      if (rec && rec.firstClear) coins += 10;
      AFAL.economy.addCoins(coins);
      var st = AFAL.save.data.stats; st.played++; st.sorted += ln.correct + ln.mistakes; st.correct += ln.correct; st.seconds += Math.round(ln.tick / 60); AFAL.save.write();
      this.opts.onEnd && this.opts.onEnd({ won: won, stars: stars, coins: coins, score: ln.score, correct: ln.correct, mistakes: ln.mistakes, bestCombo: ln.bestCombo, seconds: Math.round(ln.tick / 60), list: this.mistakes, rec: rec, level: this.L, answers: ln.answers, pct: ln.pct(), total: ln.total, timeUp: ln.timeUp });
      return;
    }
    var rank = this.lanes.map(function (l, i) { return { i: i, p: self.players[i], won: l.state === 'won', done: l.done, score: l.score, mistakes: l.mistakes, lost: l.state === 'lost', t: l.finishTick || 1e9 }; });
    rank.sort(function (a, b) { return (b.won - a.won) || (a.won && b.won ? a.t - b.t : 0) || (b.done - a.done) || (b.score - a.score); });
    this.opts.onEnd && this.opts.onEnd({ local: true, rank: rank, log: this.session.log.length });
  };

  Game.prototype.pause = function () { this.paused = true; AFAL.audio.music(false); };
  Game.prototype.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over) AFAL.audio.music(true, 100 + Math.min(40, this.L.n / 25)); };
  Game.prototype.destroy = function () {
    g.cancelAnimationFrame(this.raf);
    g.removeEventListener('keydown', this.onKey);
    g.removeEventListener('resize', this.onResize);
    g.removeEventListener('pointermove', this.pm); g.removeEventListener('pointerup', this.pu); g.removeEventListener('pointercancel', this.pu);
    this.r.cv.removeEventListener('pointerdown', this.pd);
    this.session.close();
    if (!this.silent) AFAL.audio.music(false);
  };

  SF.Game = Game;
  SF.KEYSETS = KEYSETS;
})(window);
