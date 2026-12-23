/* مصنع الفرز: deterministic simulation of ONE factory lane (one player).
   No drawing, no DOM. Positions are normalized: x=1 entrance (right side, RTL), x=0 reject chute.
   A level is a list of segments (scenes):
     cat : the moving belt, sort each crate into its bin (or let outsiders fall into «لا ينتمي»)
     tf  : stamp line, every crate is a statement: «صح ✔» or «غلط ✘» bin
     mcq : switch track, one crate stops at the switch, the bins relabel with its choices */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, Q = AFAL.questions;
  var TICK = 1 / 60, MCQ_STOP = 0.34;

  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  function Lane(level, seat) {
    this.L = level; this.seat = seat;
    this.rng = new AFAL.RNG(level.seed);          // identical item stream for every lane = fair races
    this.segs = level.segments.map(function (s) { var c = {}; for (var k in s) c[k] = s[k]; c.qi = 0; return c; });
    this.si = 0; this.seg = this.segs[0];
    this.tick = 0; this.items = []; this.nextId = 1; this.spawnT = 0.6; this.between = 0;
    this.slots = range(this.seg.k);
    this.pressure = 0; this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.correct = 0; this.mistakes = 0; this.done = 0; this.resolved = 0; this.golden = 0; this.coins = 0;
    this.segCorrect = 0; this.frozen = 0; this.rush = 0; this.nextRush = 10; this.swapsDone = 0;
    this.state = 'play'; this.events = []; this.recent = []; this.answers = [];
    this.finishTick = 0; this.timeUp = false;
    this.total = level.segments.reduce(function (a, s) { return a + Q.segSize(s); }, 0);
  }
  Lane.prototype.mult = function () { return Math.min(5, 1 + Math.floor(this.combo / 4)); };
  Lane.prototype.speed = function () {
    var v = 1 / this.L.travel; if (this.seg.type === 'tf') v /= 1.35; if (this.seg.type === 'mcq') v *= 1.3;
    return v * (this.rush > 0 ? 1.55 : 1);
  };
  Lane.prototype.isRound = function () { return !!(this.L.exam || this.L.practice); };
  Lane.prototype.progress = function () { return this.isRound() ? { n: this.resolved, of: this.total } : { n: this.done, of: this.L.target }; };
  Lane.prototype.front = function () {
    var best = null;
    for (var i = 0; i < this.items.length; i++) { var it = this.items[i]; if (it.st === 'belt' && (!best || it.x < best.x)) best = it; }
    return best;
  };
  Lane.prototype.find = function (id) { for (var i = 0; i < this.items.length; i++) if (this.items[i].id === id) return this.items[i]; return null; };
  Lane.prototype.binOfSlot = function (slot) {
    if (this.seg.type === 'mcq') {
      var f = this.front() || this.items[0], lab = f && f.choices ? f.choices[slot] : null;
      return { key: 'c' + slot, label: lab || '—', empty: !lab };
    }
    return this.seg.bins[this.slots[slot]];
  };
  Lane.prototype.timeLeft = function () { return this.L.timeLimit ? Math.max(0, this.L.timeLimit - this.tick * TICK) : 0; };

  Lane.prototype.spawn = function () {
    var it = Q.next(this.seg, this.rng, this.recent);
    if (!it) return false;
    var o = { id: this.nextId++, x: 1.06, st: 'belt', golden: false, wob: this.rng.next() * 6.28, text: it.text, short: it.short, key: it.key, choices: it.choices, why: it.why, type: this.seg.type, wait: 0, num: this.resolved + this.items.length + 1 };
    this.recent.push(it.text); if (this.recent.length > 4) this.recent.shift();
    if (this.L.mods.golden && o.key && this.seg.type !== 'mcq' && this.rng.chance(this.L.mods.golden)) o.golden = true;
    this.items.push(o);
    return true;
  };

  Lane.prototype.step = function () {
    if (this.state !== 'play') return;
    this.tick++;
    var dt = TICK, L = this.L, seg = this.seg;
    if (L.timeLimit && this.tick * dt >= L.timeLimit) { this.timeUp = true; this.closeOut(); this.finish('won'); return; }
    if (this.between > 0) { this.between -= dt; return; }
    if (this.frozen > 0) this.frozen -= dt;
    else {
      if (L.mods.rush && seg.type !== 'mcq') {
        if (this.rush > 0) this.rush -= dt;
        else if (this.tick * dt >= this.nextRush) { this.rush = 4; this.nextRush = this.tick * dt + 13; this.events.push({ type: 'rush' }); }
      }
      var v = this.speed() * dt;
      for (var i = 0; i < this.items.length; i++) {
        var it = this.items[i];
        if (it.st !== 'belt') continue;
        if (seg.type === 'mcq' && it.x <= MCQ_STOP) {
          it.x = MCQ_STOP; it.wait += dt;
          var limit = L.exam ? 0 : (7 + 2 * seg.k) * (L.travel / 10);
          if (limit && it.wait > limit) { it.st = 'gone'; this.bad(it, L.pressure.miss, -1, 'miss', 'انتهى الوقت'); this.resolve(it); }
          continue;
        }
        it.x -= v;
        if (it.x <= 0) this.toChute(it, false);
      }
      var queueLeft = !seg.queue || seg.qi < seg.queue.length;
      if (seg.type === 'mcq') { if (queueLeft && !this.items.length && !Q.segDone(seg, this.segCorrect)) this.spawn(); }
      else {
        this.spawnT -= dt * (this.rush > 0 ? 1.55 : 1);
        if (this.spawnT <= 0 && queueLeft) {
          this.spawn();
          this.spawnT = L.gap * (seg.type === 'tf' ? 1.6 : 1) * (0.82 + this.rng.next() * 0.36);
        }
      }
    }
    if (L.mods.swap && seg.type === 'cat' && this.swapsDone < 2 && this.segCorrect >= Q.segSize(seg) * (0.35 + 0.35 * this.swapsDone) && this.slots.length > 1) {
      this.swapsDone++;
      var old = this.slots.join(','), s;
      do { s = this.rng.shuffle(this.slots); } while (s.join(',') === old);
      this.slots = s; this.events.push({ type: 'swap' });
    }
    var keep = [];
    for (var j = 0; j < this.items.length; j++) if (this.items[j].st !== 'gone') keep.push(this.items[j]);
    this.items = keep;
    var segOver = seg.queue ? (seg.qi >= seg.queue.length && !this.items.length) : this.segCorrect >= seg.target;
    if (segOver) {
      if (this.si < this.segs.length - 1) {
        this.items = [];
        this.si++; this.seg = this.segs[this.si]; this.slots = range(this.seg.k); this.segCorrect = 0; this.swapsDone = 0;
        this.between = 2.2; this.spawnT = 0.4;
        this.events.push({ type: 'segment', seg: this.seg.type, idx: this.si });
      } else this.finish('won');
    } else if (!L.noFail && this.pressure >= 1) this.finish('lost');
  };

  /* time ran out: everything not answered counts as wrong in the report */
  Lane.prototype.closeOut = function () {
    var self = this;
    this.items.forEach(function (it) { if (it.st !== 'gone') self.answers.push({ q: it.text, ok: false, type: it.type, given: '' }); });
    for (var s = this.si; s < this.segs.length; s++) {
      var sg = this.segs[s];
      if (sg.queue) for (var i = sg.qi; i < sg.queue.length; i++) this.answers.push({ q: sg.queue[i].text, ok: false, type: sg.type, given: '' });
    }
  };
  Lane.prototype.finish = function (st) { this.state = st; this.finishTick = this.tick; this.events.push({ type: st }); };
  Lane.prototype.resolve = function () { this.resolved++; };

  Lane.prototype.good = function (it, base, slot, given) {
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    var pts = base * this.mult() * (it.golden ? 3 : 1);
    this.score += pts; this.correct++; this.done++; this.segCorrect++;
    if (it.golden) { this.golden++; this.coins += 3; }
    this.pressure = Math.max(0, this.pressure - this.L.pressure.heal);
    this.answers.push({ q: it.text, ok: true, type: it.type, given: given });
    this.events.push({ type: 'correct', item: it, slot: slot, pts: pts, combo: this.combo });
  };
  Lane.prototype.bad = function (it, amount, slot, kind, given) {
    this.combo = 0; this.mistakes++;
    if (!this.L.noFail) this.pressure = Math.min(1, this.pressure + amount);
    this.answers.push({ q: it.text, ok: false, type: it.type, given: given || '' });
    this.events.push({ type: kind, item: it, slot: slot, text: it.why });
  };
  Lane.prototype.toChute = function (it, manual) {
    it.st = 'gone';
    if (it.type === 'cat' && !it.key) this.good(it, manual ? 10 : 5, -1, 'لا ينتمي');
    else this.bad(it, manual ? this.L.pressure.wrong : this.L.pressure.miss, -1, manual ? 'wrong' : 'miss', manual ? 'لا ينتمي' : 'فاتتك');
    this.resolve(it);
    this.events.push({ type: 'chute', item: it });
  };

  /* actions come only from the session (local or room) */
  Lane.prototype.apply = function (a) {
    if (this.state !== 'play' || this.between > 0) return;
    var it;
    if (a.type === 'sort') {
      it = this.find(a.id);
      if (!it || (it.st !== 'belt' && it.st !== 'held')) return;
      if (a.slot < 0) { if (this.seg.type !== 'cat') return; this.toChute(it, true); return; }
      var bin = this.binOfSlot(a.slot);
      if (!bin || bin.empty) return;
      it.st = 'gone';
      if (it.key === bin.key) this.good(it, this.seg.type === 'mcq' ? 20 : 10, a.slot, bin.label);
      else this.bad(it, this.L.pressure.wrong, a.slot, 'wrong', bin.label);
      this.resolve(it);
    } else if (a.type === 'grab') {
      it = this.find(a.id); if (it && it.st === 'belt') it.st = 'held';
    } else if (a.type === 'drop') {
      it = this.find(a.id); if (it && it.st === 'held') it.st = 'belt';
    } else if (a.type === 'power') {
      if (a.kind === 'freeze') { this.frozen = 4; this.events.push({ type: 'freeze' }); }
      if (a.kind === 'valve') { this.pressure = Math.max(0, this.pressure - 0.45); this.events.push({ type: 'valve' }); }
    }
  };
  Lane.prototype.pct = function () { var n = this.isRound() ? this.total : (this.correct + this.mistakes); return n ? Math.round(this.correct / n * 100) : 0; };
  Lane.prototype.stars = function () {
    if (this.state !== 'won') return 0;
    if (this.isRound()) { var p = this.pct(); return p >= 90 ? 3 : p >= 70 ? 2 : p >= (this.L.pass || 50) ? 1 : 0; }
    return this.mistakes <= this.L.stars.three ? 3 : this.mistakes <= this.L.stars.two ? 2 : 1;
  };
  Lane.prototype.hash = function () {
    var s = this.tick + '|' + this.score + '|' + this.done + '|' + this.mistakes + '|' + this.si + '|' + this.items.map(function (i) { return i.id + ':' + i.x.toFixed(4); }).join(',');
    return AFAL.hash(s);
  };

  /* Bot player: decides with a reaction delay and an accuracy, sends normal actions. */
  function Bot(lane, session, seat, skill) {
    this.lane = lane; this.session = session; this.seat = seat;
    this.acc = skill.acc; this.react = skill.react; this.rng = new AFAL.RNG(lane.L.seed ^ (seat * 7919 + 13));
    this.target = null; this.wait = 0;
  }
  Bot.prototype.step = function () {
    var ln = this.lane; if (ln.state !== 'play' || ln.between > 0) return;
    var f = ln.front();
    if (!f || f.x > 0.8) { this.target = null; return; }
    var extra = f.type === 'cat' ? 1 : f.type === 'tf' ? 1.6 : 1.9;      // reading a statement takes longer
    if (this.target !== f.id) { this.target = f.id; this.wait = this.react * extra * (0.7 + this.rng.next() * 0.6); }
    this.wait -= TICK; if (this.wait > 0) return;
    var nb = ln.slots.length, right = -1, slot;
    for (var s = 0; s < nb; s++) { var b = ln.binOfSlot(s); if (!b.empty && b.key === f.key) right = s; }
    var allowReject = f.type === 'cat';
    if (right < 0 && !allowReject) { this.target = null; return; }
    if (this.rng.next() < this.acc) slot = right;
    else { var lo = allowReject ? -1 : 0, tries = 0; do { slot = this.rng.int(lo, nb - 1); tries++; } while ((slot === right || (slot >= 0 && ln.binOfSlot(slot).empty)) && tries < 10); }
    this.session.send({ p: this.seat, type: 'sort', id: f.id, slot: slot });
    this.target = null;
  };
  Bot.SKILLS = { 1: { acc: 0.7, react: 2.2 }, 2: { acc: 0.82, react: 1.6 }, 3: { acc: 0.9, react: 1.15 }, 4: { acc: 0.95, react: 0.8 }, 5: { acc: 0.98, react: 0.55 } };

  AFAL.SortFactory = AFAL.SortFactory || {};
  AFAL.SortFactory.Lane = Lane;
  AFAL.SortFactory.Bot = Bot;
  AFAL.SortFactory.TICK = TICK;
  AFAL.SortFactory.MCQ_STOP = MCQ_STOP;
})(window);
