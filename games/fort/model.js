/* حصن الرموز (اسم مقترح) · the rules, with no screen: forts, secret codes, keys, shields, bots.
   Original AF'AL game: every student guards a crystal vault locked by a secret code of shapes. A right answer earns a key;
   a key buys one action: collect crystals, try a rival's code (deduction: after each try you learn how many shapes are
   right and in place, and how many are right but in the wrong place), or raise a shield.
   Pure logic (no DOM) so it can be tested in Node. Used by games/fort/game.js. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var F = AFAL.Fort = AFAL.Fort || {};

  F.SHAPES = [
    { k: 'tri', c: '#FF5A36', n: 'مثلث' }, { k: 'circ', c: '#22C3A6', n: 'دائرة' }, { k: 'sq', c: '#FFC93C', n: 'مربع' },
    { k: 'dia', c: '#8C6CFF', n: 'معيّن' }, { k: 'star', c: '#FF7EB6', n: 'نجمة' }, { k: 'hex', c: '#4FC3FF', n: 'سداسي' }
  ];
  F.RIVALS = ['حصن الصقر', 'حصن النخلة', 'حصن الموج', 'حصن الكثبان', 'حصن الشهاب', 'حصن الجبل', 'حصن المنارة'];
  F.COLORS = ['#FFC93C', '#FF5A36', '#22C3A6', '#8C6CFF', '#FF7EB6', '#4FC3FF', '#9BE15D', '#FF9F43'];
  F.STEAL = 0.15;        // a cracked vault gives 15% of its crystals...
  F.STEAL_CAP = 60;      // ...but never more than this in one go (limits frustration)
  F.STEAL_MIN = 3;
  F.SHIELD_MAX = 2;

  /* code size grows with the level: 3 shapes of 4, then 4 of 5, then 4 of 6 (all different shapes) */
  F.spec = function (L) {
    if (L && L.n) return L.n < 200 ? { len: 3, pool: 4 } : L.n < 600 ? { len: 4, pool: 5 } : { len: 4, pool: 6 };
    var sp = (L && L.speed) || 2;
    return sp >= 4 ? { len: 4, pool: 5 } : { len: 3, pool: 4 };
  };
  /* every possible code for a spec (24, 120 or 360) */
  F.allCodes = function (spec) {
    var out = [], cur = [];
    (function rec() {
      if (cur.length === spec.len) { out.push(cur.slice()); return; }
      for (var i = 0; i < spec.pool; i++) if (cur.indexOf(i) < 0) { cur.push(i); rec(); cur.pop(); }
    })();
    return out;
  };
  F.feedback = function (code, guess) {
    var exact = 0, near = 0;
    for (var i = 0; i < guess.length; i++) { if (guess[i] === code[i]) exact++; else if (code.indexOf(guess[i]) >= 0) near++; }
    return { exact: exact, near: near };
  };
  F.randCode = function (spec, rng, not) {
    var all = F.allCodes(spec), c;
    do { c = all[Math.floor(rng.next() * all.length)]; } while (not && c.join() === not.join() && all.length > 1);
    return c;
  };

  /* ---------- the world: the student's fort + rival forts run by bots (or, later, classmates) ---------- */
  function World(L, opts) {
    opts = opts || {};
    this.L = L; this.spec = F.spec(L); this.rng = new AFAL.RNG(((L.seed || 1) ^ 0x5eed) >>> 0);
    this.all = F.allCodes(this.spec);
    var nb = opts.bots == null ? 5 : opts.bots, diff = opts.skill || F.skillFor(L), self = this;
    this.skill = diff; this.t = 0; this.events = []; this.lastHitMe = -99;
    this.forts = [];
    this.forts.push({ id: 0, me: true, name: opts.name || 'حصنك', color: '#FFC93C', crystals: 20, shield: 0, code: F.randCode(this.spec, this.rng), cracks: 0, hits: 0, hist: {} });
    var names = this.rng.shuffle(F.RIVALS.slice());
    for (var i = 0; i < nb; i++) {
      this.forts.push({ id: i + 1, me: false, name: names[i % names.length], color: F.COLORS[(i + 1) % F.COLORS.length], crystals: 15 + this.rng.int(0, 15), shield: 0,
        code: F.randCode(this.spec, this.rng), cracks: 0, hits: 0, hist: {},
        acc: [0.55, 0.62, 0.7, 0.78, 0.86][diff - 1] - 0.05 + this.rng.next() * 0.1,
        every: [11, 9, 7.5, 6.5, 5.5][diff - 1] * (0.85 + this.rng.next() * 0.3), next: 3 + this.rng.next() * 5, cand: {} });
    }
    this.me = this.forts[0];
    void self;
  }
  F.skillFor = function (L) { if (L && L.n) return Math.max(1, Math.min(5, 1 + Math.floor(L.n / 240))); return Math.max(1, Math.min(5, (L && L.speed) || 2)); };
  var W = World.prototype;
  W.ev = function (e) { e.t = this.t; this.events.push(e); };
  W.gainFor = function (mult) { return 10 * Math.max(1, Math.min(5, mult || 1)); };
  W.collect = function (f, mult) { var n = this.gainFor(mult); f.crystals += n; this.ev({ type: 'collect', who: f.id, n: n }); return n; };
  W.shieldUp = function (f) { f.shield = Math.min(F.SHIELD_MAX, f.shield + 1); this.ev({ type: 'shield', who: f.id, n: f.shield }); return f.shield; };
  W.history = function (att, tgt) { return att.hist[tgt.id] || (att.hist[tgt.id] = []); };
  /* one try at a rival's code. Returns {blocked} or {fb, cracked, stolen} */
  W.tryCode = function (att, tgt, guess) {
    if (att === tgt || guess.length !== this.spec.len) return null;
    if (tgt.shield > 0) { tgt.shield--; this.ev({ type: 'blocked', who: att.id, tgt: tgt.id }); return { blocked: true }; }
    var fb = F.feedback(tgt.code, guess), res = { fb: fb, cracked: fb.exact === this.spec.len, stolen: 0 };
    this.history(att, tgt).push({ g: guess.slice(), fb: fb });
    if (res.cracked) {
      var n = Math.max(Math.min(F.STEAL_MIN, tgt.crystals), Math.min(F.STEAL_CAP, Math.round(tgt.crystals * F.STEAL)));
      tgt.crystals -= n; att.crystals += n; res.stolen = n; att.cracks++; tgt.hits++;
      tgt.code = F.randCode(this.spec, this.rng, tgt.code);   // the owner's code changes by itself
      tgt.shield = Math.max(tgt.shield, 1);                    // and a free shield after every break-in
      this.forts.forEach(function (f) { delete f.hist[tgt.id]; if (f.cand) delete f.cand[tgt.id]; });   // old clues no longer apply
      if (tgt.me) this.lastHitMe = this.t;
      this.ev({ type: 'cracked', who: att.id, tgt: tgt.id, n: n });
    } else this.ev({ type: 'try', who: att.id, tgt: tgt.id, fb: fb });
    return res;
  };
  /* codes still possible against a target, given what this attacker learned so far */
  W.candidates = function (att, tgt) {
    var h = att.hist[tgt.id] || [];
    return this.all.filter(function (c) { return h.every(function (x) { var fb = F.feedback(c, x.g); return fb.exact === x.fb.exact && fb.near === x.fb.near; }); });
  };
  /* ---------- bots: each "answers a question" every few seconds; a right answer buys one action ---------- */
  W.step = function (dt) {
    this.t += dt;
    for (var i = 1; i < this.forts.length; i++) {
      var b = this.forts[i]; b.next -= dt; if (b.next > 0) continue;
      b.next = b.every * (0.8 + this.rng.next() * 0.4);
      if (!this.rng.chance(b.acc)) continue;          // wrong answer: no key
      this.botAct(b);
    }
  };
  W.botAct = function (b) {
    var r = this.rng.next(), self = this;
    if (b.hits && b.shield === 0 && r < 0.18) { this.shieldUp(b); return; }
    if (r < 0.45) { this.collect(b, 1 + this.rng.int(0, 2)); return; }
    // attack: prefer the richest rival; the student's fort only when it has not been hit lately (fairness)
    var meOk = this.t - this.lastHitMe > 22 && this.t > 12;
    var pool = this.forts.filter(function (f) { return f !== b && (!f.me || meOk) && f.crystals > 4; });
    if (!pool.length) { this.collect(b, 1); return; }
    pool.sort(function (a, c) { return c.crystals - a.crystals; });
    var tgt = (b.focus != null && pool.filter(function (f) { return f.id === b.focus; })[0]) || pool[Math.min(pool.length - 1, this.rng.int(0, 1))];
    b.focus = tgt.id;
    var cand = this.candidates(b, tgt), guess = cand.length ? cand[Math.floor(this.rng.next() * cand.length)] : this.all[0];
    var res = this.tryCode(b, tgt, guess);
    if (res && (res.cracked || res.blocked)) b.focus = null;
    void self;
  };
  W.ranking = function () { return this.forts.slice().sort(function (a, b) { return b.crystals - a.crystals || (a.me ? -1 : 1); }); };
  W.rankOf = function (f) { return this.ranking().indexOf(f) + 1; };
  F.World = World;
})(typeof window !== 'undefined' ? window : global);
