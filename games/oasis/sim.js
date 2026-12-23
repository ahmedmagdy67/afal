/* حراس الواحة (v2): deterministic simulation of one player's oasis.
   The player is ONE guardian archer on the oasis wall. Scarabs walk down 2–4 lanes toward the wall (y=1 top -> y=0 wall).
   - Word scarabs carry a word (or a statement). The guardian runs to a lane and fires an arrow from the quiver button
     of the right group. The first arrow that reaches a word scarab is its answer (right = damage, wrong = the scarab
     shows its real group, gets angry and faster). Armoured scarabs need more right arrows.
   - Small swarm scarabs carry no word: the guardian shoots them by himself, but only in the lane he stands in.
   - Levels are split into waves; between waves the player picks one of three perks (campaign only).
   - Scenes: cat = word scarabs, quiver = groups · tf = statement scarabs, quiver = «صواب»/«خطأ» ·
     mcq = the scarab king: the question is on the scroll, the quiver holds the choices, every answer pushes him back or lets him charge.
   - A full rage meter unleashes «غضب الصحراء»: the swarm dies and word scarabs are blown back. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, Q = AFAL.questions;
  var TICK = 1 / 60, ARROW_V = 3.4, PELLET_V = 3.0;
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }
  function iota(k) { var a = []; for (var i = 0; i < k; i++) a.push(i); return a; }

  /* enemy types that appear in the campaign, the level they first show up, and how they are introduced */
  var FOES = {
    swarm: { from: 3, name: 'السرب الصغير', how: 'بلا كلمة. يرميه الحارس وحده، لكن في الممر الذي يقف فيه فقط.' },
    armored: { from: 16, name: 'الجعران المدرّع', how: 'يحتاج إلى أكثر من سهم صحيح. الدروع على ظهره تدلّ على عدد السهام.' },
    runner: { from: 45, name: 'الجعران العدّاء', how: 'أسرع من غيره بكثير. ابدأ به.' },
    splitter: { from: 90, name: 'الجعران المنقسم', how: 'إذا سقط انقسم إلى سرب صغير في الممرات المجاورة.' },
    hopper: { from: 140, name: 'الجعران القافز', how: 'يقفز إلى ممر آخر في منتصف الطريق. راقبه.' }
  };
  var PERKS = {
    split: { name: 'سهم مشطور', how: 'السهم الصحيح يصيب جعرانًا ثانيًا من المجموعة نفسها في الممر' },
    swift: { name: 'خفّة الصقر', how: 'تنقّل أسرع ورمي أسرع' },
    wall: { name: 'ترميم السور', how: 'يُرمَّم السور الآن بمقدار كبير' },
    auto: { name: 'رماية آلية', how: 'يرمي الحارس السرب الصغير بسرعة مضاعفة' },
    slow: { name: 'رمال ثقيلة', how: 'تمشي الجعارين أبطأ حتى نهاية المرحلة' },
    dates: { name: 'نخلة مثمرة', how: 'تمرات أكثر: كل تمرة ترمّم السور وتعطي عملة' },
    crit: { name: 'سهم ذهبي', how: 'السهم الصحيح يضرب ضربتين ونقاطه أكثر' },
    storm: { name: 'ريح الصحراء', how: 'يمتلئ عدّاد الغضب الآن، ثم يمتلئ أسرع' }
  };
  var PERK_IDS = Object.keys(PERKS);

  function Field(level, seat) {
    var L = this.L = level; this.seat = seat;
    this.rng = new AFAL.RNG(level.seed ^ 0x51ed);
    this.segs = level.segments.map(function (s) { var c = {}; for (var k in s) c[k] = s[k]; c.qi = 0; c.intruder = 0; return c; });  // no outsiders in this game
    this.n = L.n || 0; this.round = !!(L.exam || L.practice);
    this.tick = 0; this.foes = []; this.arrows = []; this.nextId = 1;
    this.hero = { lane: 0, x: 0, cool: 0, auto: 0, kick: 0 };
    this.pressure = 0; this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.correct = 0; this.mistakes = 0; this.done = 0; this.resolved = 0; this.golden = 0; this.coins = 0; this.dates = 0;
    this.frozen = 0; this.blown = 0; this.rush = 0; this.rage = 0; this.perks = {}; this.perkOffer = null; this.perkT = 0; this.perksTaken = 0;
    this.state = 'play'; this.events = []; this.recent = []; this.answers = []; this.finishTick = 0; this.timeUp = false;
    this.boss = null; this.hint = null; this.tut = null; this.order = null; this.between = 0;
    this.total = level.segments.reduce(function (a, s) { return a + Q.segSize(s); }, 0);
    this.wavesTotal = 0; this.waveNo = 0;
    this.si = -1; this.nextSeg();
    this.between = 0.6;
  }
  var P = Field.prototype;
  P.mult = function () { return Math.min(5, 1 + Math.floor(this.combo / 4)); };
  P.isRound = function () { return this.round; };
  P.progress = function () { return { n: this.resolved, of: this.total }; };
  P.timeLeft = function () { return this.L.timeLimit ? Math.max(0, this.L.timeLimit - this.tick * TICK) : 0; };
  P.has = function (p) { return !!this.perks[p]; };
  P.rageOn = function () { return !this.L.exam; };

  /* ---------- tuning from the level ---------- */
  P.lanesFor = function (seg) {
    var n = this.n, cap = this.L.maxLanes || 4, k;
    if (seg.type === 'tf') k = 2;
    else if (seg.type === 'mcq') k = 3;
    else if (this.round) k = 3;
    else if (n <= 4) k = 2;
    else if (n < 120) k = 3;
    else k = this.rng.chance(lerp(0.3, 0.7, (n - 120) / 600)) ? 4 : 3;
    return Math.max(2, Math.min(cap, k));
  };
  P.foeChance = function (kind) {
    if (this.round) return 0;
    var n = this.n, F = FOES[kind]; if (n < F.from) return 0;
    var t = (n - F.from) / 400;
    return { swarm: lerp(0.35, 1.1, t), armored: lerp(0.18, 0.4, t), runner: lerp(0.12, 0.25, t), splitter: lerp(0.1, 0.2, t), hopper: lerp(0.1, 0.22, t) }[kind];
  };
  P.travel = function () {  // seconds for a word scarab to walk from the top to the wall
    var t = this.L.travel * (this.round ? 1 : 0.85);
    if (this.seg.type === 'tf') t *= 1.35;
    return t;
  };

  /* ---------- segments and waves ---------- */
  P.nextSeg = function () {
    this.si++; this.seg = this.segs[this.si];
    var seg = this.seg, S = Q.segSize(seg);
    this.k = seg.type === 'mcq' ? seg.k : seg.bins.length;
    this.nl = this.lanesFor(seg);
    this.hero.lane = Math.min(this.hero.lane, this.nl - 1); this.hero.x = this.hero.lane;
    this.order = null; this.swapDone = 0; this.segResolved = 0; this.foes = []; this.arrows = []; this.boss = null;
    var W = seg.type === 'mcq' ? 1 : this.round ? Math.max(1, Math.ceil(S / 8)) : S <= 6 ? 1 : S <= 12 ? 2 : S <= 20 ? 3 : 4;
    var sw = seg.type === 'mcq' ? 0 : this.foeChance('swarm');
    this.waves = [];
    for (var w = 0; w < W; w++) {
      var words = Math.floor(S * (w + 1) / W) - Math.floor(S * w / W), plan = [], i;
      if (seg.type !== 'mcq') for (i = 0; i < words; i++) plan.push('w');
      var swarm = Math.round(words * sw * (0.7 + 0.3 * w / Math.max(1, W - 1)));
      for (i = 0; i < swarm; i++) plan.splice(1 + this.rng.int(0, plan.length - 1), 0, 's');
      this.waves.push(plan);
    }
    this.wi = 0; this.plan = this.waves[0].slice(); this.wavesTotal += W;
    this.waveNo++; this.spawnT = 1.0;
    if (seg.type === 'mcq') this.spawnBoss(S);
    // first appearance of an enemy type: a hint and two of them early in the first wave
    this.newFoe = null;
    if (!this.round && this.si === 0) for (var kind in FOES) if (FOES[kind].from === this.n) this.newFoe = kind;
    this.forced = this.newFoe && this.newFoe !== 'swarm' ? 2 : 0;
    if (this.n === 1 && !this.round && this.si === 0) this.tut = 'move';
    this.events.push({ type: 'segment', seg: seg.type, idx: this.si, wave: this.waveNo, newFoe: this.newFoe });
    if (this.newFoe) { this.hint = { text: ['جديد', FOES[this.newFoe].name, FOES[this.newFoe].how], t: 8 }; this.spawnT = 3; }
  };
  P.waveLeft = function () { return this.plan.length > 0; };

  P.spawnWord = function () {
    var it = Q.next(this.seg, this.rng, this.recent); if (!it) return false;
    this.recent.push(it.text); if (this.recent.length > 4) this.recent.shift();
    var n = this.n, f = this.mkFoe('word', this.freeLane());
    f.text = it.text; f.short = it.short; f.key = it.key; f.why = it.why; f.type = this.seg.type; f.num = this.resolved + this.countWords() + 1;
    f.answered = false; f.ok = null;
    var force = this.forced > 0 ? this.newFoe : null; if (force) this.forced--;
    if (force === 'armored' || (!force && this.rng.chance(this.foeChance('armored')))) { f.hp = f.maxhp = n >= 300 && this.rng.chance(0.4) ? 3 : 2; f.armored = true; }
    if (force === 'runner' || (!force && !f.armored && this.rng.chance(this.foeChance('runner')))) f.runner = true;
    if (force === 'splitter' || (!force && this.rng.chance(this.foeChance('splitter')))) f.splitter = true;
    if ((force === 'hopper' || (!force && this.rng.chance(this.foeChance('hopper')))) && this.nl > 1) f.hop = 0.35 + this.rng.next() * 0.25;
    if (this.L.mods.golden && this.rng.chance(this.round ? this.L.mods.golden : this.L.mods.golden * 1.5)) f.golden = true;
    if (this.L.mods.fog) f.cloak = true;
    if (this.tut) { f.lane = this.hero.lane === this.nl - 1 ? 0 : this.nl - 1; f.tutStop = 0.55; }
    this.foes.push(f); return true;
  };
  P.spawnSwarm = function (lane, y) {
    var f = this.mkFoe('swarm', lane == null ? this.rng.int(0, this.nl - 1) : lane);
    if (y != null) f.y = y;
    this.foes.push(f); return f;
  };
  P.mkFoe = function (kind, lane) {
    return { id: this.nextId++, kind: kind, lane: lane, y: 1.05, st: 'walk', hp: 1, maxhp: 1, wob: this.rng.next() * 6.28, hitT: 0, angry: false, golden: false };
  };
  P.freeLane = function () {  // a lane whose top is clear, preferring lanes with fewer word scarabs
    var best = 0, bestScore = 1e9;
    for (var l = 0; l < this.nl; l++) {
      var sc = this.rng.next() * 1.5;
      for (var i = 0; i < this.foes.length; i++) { var f = this.foes[i]; if (f.lane === l && f.st === 'walk') { sc += f.kind === 'word' ? 2 : 1; if (f.y > 0.8) sc += 4; } }
      if (sc < bestScore) { bestScore = sc; best = l; }
    }
    return best;
  };
  P.countWords = function () { var c = 0; for (var i = 0; i < this.foes.length; i++) if (this.foes[i].kind === 'word' && this.foes[i].st === 'walk' && !this.foes[i].answered) c++; return c; };
  P.spawnBoss = function (hp) {
    this.boss = { id: this.nextId++, kind: 'boss', y: 1.0, st: 'walk', hp: hp, maxhp: hp, asked: 0, q: null, wait: 0.8, hitT: 0, lunge: 0, minionT: 4 };
  };
  P.bossQuestion = function () {   // the king asks exactly as many questions as the scene has; unhit HP lets him flee
    if (this.boss.asked >= Q.segSize(this.seg)) return false;
    var it = Q.next(this.seg, this.rng, this.recent); if (!it) return false;
    this.boss.asked++;
    this.boss.q = { text: it.text, short: it.short, key: it.key, choices: it.choices, why: it.why, type: 'mcq', num: this.resolved + 1, answered: false };
    this.events.push({ type: 'question' });
    return true;
  };
  /* the word scarab the player is looking at: the closest one in the guardian's lane, else the closest anywhere */
  P.front = function () {
    if (this.seg.type === 'mcq') return this.boss && this.boss.q;
    var mine = null, any = null;
    for (var i = 0; i < this.foes.length; i++) {
      var f = this.foes[i]; if (f.kind !== 'word' || f.st !== 'walk' || f.y > 1) continue;
      if (!any || f.y < any.y) any = f;
      if (f.lane === this.hero.lane && (!mine || f.y < mine.y)) mine = f;
    }
    return mine || any;
  };
  P.binOfSlot = function (b) {  // quiver button b
    var i = this.order ? this.order[b] : b;
    if (this.seg.type === 'mcq') { var q = this.boss && this.boss.q, lab = q && q.choices ? q.choices[i] : null; return { key: 'c' + i, label: lab || '—', empty: !lab, idx: i }; }
    var bin = this.seg.bins[i]; return bin ? { key: bin.key, label: bin.label, idx: i } : { key: null, label: '—', empty: true, idx: i };
  };
  P.labelOf = function (key) {
    if (this.seg.type === 'mcq') { var q = this.boss && this.boss.q; return q && q.choices ? q.choices[+String(key).slice(1)] : ''; }
    for (var i = 0; i < this.seg.bins.length; i++) if (this.seg.bins[i].key === key) return this.seg.bins[i].label;
    return '';
  };
  P.colorOf = function (key) { for (var i = 0; i < this.seg.bins.length; i++) if (this.seg.bins[i].key === key) return i; return 0; };
  P.binIndex = function (key) { for (var b = 0; b < this.k; b++) if (this.binOfSlot(b).key === key) return b; return -1; };
  P.walkSpeed = function (f) {
    var v = 1 / this.travel();
    if (f.kind === 'swarm') v *= 1.2;
    if (f.runner) v *= 1.65;
    if (f.angry) v *= 1.35;
    if (this.has('slow')) v *= 0.85;
    if (this.rush > 0) v *= 1.3;
    if (this.blown > 0) v *= 0.4;
    return v;
  };

  /* ---------- step ---------- */
  P.step = function () {
    if (this.state !== 'play') return;
    this.tick++;
    var dt = TICK, L = this.L, seg = this.seg, self = this, i;
    if (L.timeLimit && this.tick * dt >= L.timeLimit) { this.timeUp = true; this.closeOut(); this.finish('won'); return; }
    var H = this.hero, mv = dt * (this.has('swift') ? 22 : 13);
    H.x += clamp(H.lane - H.x, -mv, mv);
    H.cool = Math.max(0, H.cool - dt); H.kick = Math.max(0, H.kick - dt * 4);
    if (this.hint) { this.hint.t -= dt; if (this.hint.t <= 0) this.hint = null; }
    if (this.perkOffer) { this.perkT -= dt; if (this.perkT <= 0) this.apply({ type: 'perk', i: 0 }); return; }
    if (this.between > 0) { this.between -= dt; return; }
    if (this.frozen > 0) { this.frozen -= dt; this.flyArrows(dt); return; }
    if (this.blown > 0) this.blown -= dt;
    if (L.mods.rush && !this.round && seg.type !== 'mcq') {
      if (this.rush > 0) this.rush -= dt;
      else if (this.tick % (60 * 16) === 0) { this.rush = 4; this.events.push({ type: 'rush' }); }
    }
    // the «swap» modifier: the wind mixes the quiver once or twice per scene
    if (L.mods.swap && seg.type === 'cat' && this.k > 1 && this.swapDone < 2 && this.segResolved >= Q.segSize(seg) * (0.35 + 0.3 * this.swapDone)) {
      this.swapDone++; var cur = (this.order || iota(this.k)).join(','), o;
      do { o = this.rng.shuffle(iota(this.k)); } while (o.join(',') === cur);
      this.order = o; this.events.push({ type: 'swap' });
    }

    if (seg.type === 'mcq') this.stepBoss(dt);
    // spawn the wave
    if (this.waveLeft()) {
      this.spawnT -= dt * (this.rush > 0 ? 1.4 : 1);
      var cap = seg.type === 'tf' ? 2 : this.nl + 1, next = this.plan[0];
      if (this.spawnT <= 0 && (next === 's' || this.countWords() < cap) && !(this.tut && this.countWords() >= 1)) {
        this.plan.shift();
        if (next === 's') { this.spawnSwarm(); this.spawnT = L.gap * 0.45 * (0.8 + this.rng.next() * 0.4); }
        else { this.spawnWord(); this.spawnT = L.gap * (seg.type === 'tf' ? 2.4 : 1.25) * (0.8 + this.rng.next() * 0.4); }
      }
    }
    // walk
    for (i = 0; i < this.foes.length; i++) {
      var f = this.foes[i]; if (f.st !== 'walk') continue;
      f.hitT = Math.max(0, f.hitT - dt);
      if (f.hopT) f.hopT = Math.max(0, f.hopT - dt);
      if (f.tutStop && f.y <= f.tutStop && !f.answered) continue;
      var oy = f.y; f.y -= this.walkSpeed(f) * dt;
      if (f.hop && oy > f.hop && f.y <= f.hop) { f.fromLane = f.lane; f.lane = (f.lane + 1 + this.rng.int(0, this.nl - 2)) % this.nl; f.hopT = 0.35; f.hop = 0; this.events.push({ type: 'hop', foe: f }); }
      if (f.y <= 0) this.leak(f);
    }
    // the guardian shoots the swarm in his lane by himself
    H.auto = Math.max(0, H.auto - dt);
    if (H.auto <= 0) {
      var tgt = null;
      for (i = 0; i < this.foes.length; i++) { var s = this.foes[i]; if (s.kind === 'swarm' && s.st === 'walk' && s.lane === H.lane && s.y < 0.95 && (!tgt || s.y < tgt.y)) tgt = s; }
      if (tgt) { H.auto = this.has('auto') ? 0.22 : 0.45; this.arrows.push({ id: this.nextId++, lane: H.lane, y: 0.02, b: -1, pellet: true }); this.events.push({ type: 'pellet', lane: H.lane }); }
    }
    this.flyArrows(dt);
    this.foes = this.foes.filter(function (x) { return x.st !== 'gone'; });
    if (this.tut === 'move' && this.foes.some(function (x) { return x.kind === 'word' && x.lane === self.hero.lane; })) this.tut = 'shoot';
    // wave / scene over?
    var alive = this.foes.length > 0;
    var segOver = seg.type === 'mcq' ? (!this.boss || this.boss.st === 'gone') && !alive : !this.waveLeft() && !alive;
    if (segOver) {
      if (seg.type !== 'mcq' && this.wi < this.waves.length - 1) this.nextWave();
      else if (this.si < this.segs.length - 1) { this.nextSeg(); this.between = 2.2; this.offerPerk(); }
      else this.finish('won');
    } else if (!L.noFail && this.pressure >= 1) this.finish('lost');
  };
  P.nextWave = function () {
    this.wi++; this.waveNo++; this.plan = this.waves[this.wi].slice(); this.spawnT = 1.2; this.between = 1.8;
    this.events.push({ type: 'wave', wave: this.waveNo });
    this.offerPerk();
  };
  P.offerPerk = function () {
    if (this.round || this.perksTaken >= 3 || this.n < 2 || this.L.noPerks) return;
    var self = this, pool = PERK_IDS.filter(function (p) { return !self.perks[p] || p === 'wall'; });
    if (this.pressure < 0.2) pool = pool.filter(function (p) { return p !== 'wall'; });
    this.perkOffer = this.rng.shuffle(pool).slice(0, 3); this.perkT = 10;
    this.events.push({ type: 'perks' });
  };
  P.stepBoss = function (dt) {
    var b = this.boss, L = this.L; if (!b || b.st !== 'walk') return;
    b.hitT = Math.max(0, b.hitT - dt); b.lunge = Math.max(0, b.lunge - dt * 3);
    if (!b.q) {
      b.wait -= dt;
      if (b.wait <= 0 && !this.bossQuestion()) {
        b.st = 'gone';
        if (b.hp > 0) { this.damage(Math.min(0.3, 0.06 * b.hp), 'flee'); this.events.push({ type: 'bossflee', boss: b }); }
      }
      return;
    }
    var T = clamp(L.travel * (L.exam ? 2.2 : this.round ? 1.6 : 1.1), 6, 22);
    b.y -= dt * 0.75 / T * (this.blown > 0 ? 0.4 : 1);
    if (b.y <= 0.15) {  // the king reaches the wall: the question is lost
      b.y = 0.55; b.lunge = 1;
      if (!b.q.answered) { this.record(b.q, false, ''); this.damage(L.pressure.miss + 0.05, 'stomp'); this.events.push({ type: 'miss', item: b.q, text: b.q.why, boss: true }); }
      b.q = null; b.wait = 0.6;
    }
    // minions: the king calls small swarm scarabs (campaign only)
    if (!this.round) { b.minionT -= dt; if (b.minionT <= 0) { b.minionT = lerp(6, 3, this.n / 800); this.spawnSwarm(null, 0.95); this.events.push({ type: 'summon' }); } }
  };
  P.flyArrows = function (dt) {
    for (var i = 0; i < this.arrows.length; i++) {
      var a = this.arrows[i]; if (a.done) continue;
      a.y += (a.pellet ? PELLET_V : ARROW_V) * dt;
      if (this.seg.type === 'mcq' && !a.pellet) {
        var b = this.boss; if (!b || b.st !== 'walk') { a.done = true; continue; }
        if (a.y >= b.y - 0.08) { a.done = true; this.hitBoss(a); }
        continue;
      }
      var tgt = null;
      for (var j = 0; j < this.foes.length; j++) {
        var f = this.foes[j]; if (f.st !== 'walk' || f.lane !== a.lane || f.y > 1) continue;
        if (a.pellet ? f.kind !== 'swarm' : f.kind !== 'word') continue;
        if (a.y >= f.y - 0.02 && (!tgt || f.y < tgt.y)) tgt = f;
      }
      if (tgt) { a.done = true; if (a.pellet) this.hitSwarm(tgt); else this.hitWord(tgt, a); }
      else if (a.y > 1.1) a.done = true;
    }
    this.arrows = this.arrows.filter(function (x) { return !x.done; });
  };
  P.hitSwarm = function (f) {
    f.hp--; f.hitT = 0.15;
    if (f.hp <= 0) { f.st = 'gone'; this.score += 2; this.addRage(0.03); this.events.push({ type: 'pop', foe: f }); }
  };
  P.hitWord = function (f, a) {
    var bin = this.binOfSlot(a.b), right = bin.key === f.key;
    f.hitT = 0.2;
    if (!f.answered) {
      f.answered = true; f.ok = right;
      this.record(f, right, bin.label);
      if (!right) {
        f.angry = true; f.reveal = true;
        this.damage(this.round ? this.L.pressure.wrong : 0.06, 'wrong');
        this.events.push({ type: 'wrong', item: f, text: f.why, lane: f.lane });
        if (this.tut) this.tut = null;
        return;
      }
      if (this.tut) { this.tut = null; this.hint = { text: 'أحسنت! السهم الصحيح يُسقط الجعران', t: 3 }; }
    } else if (!right) { this.events.push({ type: 'bounce', foe: f }); return; }
    f.hp -= this.has('crit') ? 2 : 1;
    this.events.push({ type: 'hit', foe: f });
    if (f.hp <= 0) this.killWord(f, a);
    else if (this.has('split') && !a.split) this.splitShot(f, a);
  };
  P.splitShot = function (f, a) {
    for (var j = 0; j < this.foes.length; j++) { var o = this.foes[j]; if (o !== f && o.st === 'walk' && o.kind === 'word' && o.lane === f.lane && o.key === f.key && o.y > f.y) { this.arrows.push({ id: this.nextId++, lane: f.lane, y: f.y, b: a.b, split: true }); return; } }
  };
  P.killWord = function (f, a) {
    f.st = 'gone';
    if (f.ok) {
      var pts = Math.round(10 * this.mult() * (f.golden ? 3 : 1) * (f.maxhp > 1 ? 1.5 : 1) * (this.has('crit') ? 1.5 : 1));
      this.score += pts;
      if (f.golden) { this.golden++; this.coins += 3; }
      this.addRage(f.golden ? 0.25 : 0.12);
      if (!this.L.exam && this.rng.chance(this.has('dates') ? 0.45 : 0.18)) { this.dates++; this.pressure = Math.max(0, this.pressure - 0.05); if (this.has('dates')) this.coins++; this.events.push({ type: 'date', foe: f }); }
      this.events.push({ type: 'kill', foe: f, pts: pts, combo: this.combo });
    } else this.events.push({ type: 'kill', foe: f, pts: 0, fixed: true });
    if (f.splitter) { for (var d = -1; d <= 1; d += 2) { var l = f.lane + d; if (l >= 0 && l < this.nl) this.spawnSwarm(l, Math.min(1, f.y + 0.03)); } this.events.push({ type: 'split', foe: f }); }
    if (a && this.has('split') && !a.split) this.splitShot(f, a);
  };
  P.hitBoss = function (a) {
    var b = this.boss, q = b.q; if (!q || q.answered) return;
    var bin = this.binOfSlot(a.b), right = bin.key === q.key;
    q.answered = true; this.record(q, right, bin.label);
    if (right) {
      b.hp--; b.hitT = 0.4; b.y = Math.min(0.92, b.y + 0.16);
      var pts = 25 * this.mult(); this.score += pts; this.addRage(0.15);
      this.events.push({ type: 'beam', boss: b, pts: pts, slot: a.b });
      if (b.hp <= 0) { b.st = 'gone'; this.score += 100; this.events.push({ type: 'bossdown', boss: b }); }
    } else {
      b.y = Math.max(0.16, b.y - 0.12); b.lunge = 1;
      this.damage(this.round ? this.L.pressure.wrong : 0.12, 'stomp');
      this.events.push({ type: 'wrong', item: q, text: q.why, boss: true });
    }
    b.q = null; b.wait = 0.9;
  };
  P.leak = function (f) {
    f.st = 'gone';
    if (f.kind === 'swarm') { this.damage(0.05, 'leak'); this.events.push({ type: 'leak', foe: f }); return; }
    var dmg = (f.armored ? 1.3 : 1) * this.L.pressure.miss;
    if (!f.answered) { this.record(f, false, ''); this.damage(dmg, 'leak'); this.events.push({ type: 'miss', item: f, text: f.why, lane: f.lane }); }
    else { if (!this.round) this.damage(dmg * 0.6, 'leak'); this.events.push({ type: 'leak', foe: f }); }
  };
  P.damage = function (amount, kind) {
    if (this.L.noFail || amount <= 0) return;
    this.pressure = Math.min(1, this.pressure + amount);
    this.events.push({ type: 'wall', kind: kind, amount: amount });
  };
  P.addRage = function (x) { if (!this.rageOn()) return; this.rage = Math.min(1, this.rage + x * (this.has('storm') ? 1.4 : 1)); };
  P.record = function (f, ok, given) {
    this.resolved++; this.segResolved++;
    this.answers.push({ q: f.text, ok: ok, type: f.type, given: given || '' });
    if (ok) { this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); this.correct++; this.done++; this.events.push({ type: 'correct', item: f, combo: this.combo }); }
    else { this.combo = 0; this.mistakes++; }
  };
  P.closeOut = function () {
    var self = this;
    this.foes.forEach(function (f) { if (f.kind === 'word' && f.st === 'walk' && !f.answered) self.answers.push({ q: f.text, ok: false, type: f.type, given: '' }); });
    if (this.boss && this.boss.q && !this.boss.q.answered) this.answers.push({ q: this.boss.q.text, ok: false, type: 'mcq', given: '' });
    for (var s = this.si; s < this.segs.length; s++) { var sg = this.segs[s]; if (sg.queue) for (var i = sg.qi; i < sg.queue.length; i++) this.answers.push({ q: sg.queue[i].text, ok: false, type: sg.type, given: '' }); }
  };
  P.finish = function (st) { this.state = st; this.finishTick = this.tick; this.events.push({ type: st }); };

  /* ---------- player actions ---------- */
  P.apply = function (a) {
    if (this.state !== 'play') return;
    if (a.type === 'perk') {
      if (!this.perkOffer) return;
      var id = this.perkOffer[a.i] || this.perkOffer[0]; this.perkOffer = null; this.perksTaken++;
      this.perks[id] = (this.perks[id] || 0) + 1;
      if (id === 'wall') this.pressure = Math.max(0, this.pressure - 0.4);
      if (id === 'storm') this.rage = 1;
      this.events.push({ type: 'perk', id: id });
      return;
    }
    if (this.perkOffer) return;
    if (a.type === 'move') {
      var l = clamp(a.lane | 0, 0, this.nl - 1); if (l === this.hero.lane) return;
      this.hero.lane = l; this.events.push({ type: 'moved', lane: l });
    } else if (a.type === 'shoot') {
      if (this.between > 0 || this.hero.cool > 0 || !(a.b >= 0 && a.b < this.k)) return;
      if (this.binOfSlot(a.b).empty) return;
      if (this.seg.type === 'mcq') { var b = this.boss; if (!b || !b.q || b.q.answered || this.arrows.some(function (x) { return !x.pellet; })) return; }
      if (a.lane != null && a.lane >= 0 && a.lane < this.nl) this.hero.lane = a.lane;   // aim assist (keyboard multiplayer)
      this.hero.cool = this.has('swift') ? 0.13 : 0.2; this.hero.kick = 1;
      this.arrows.push({ id: this.nextId++, lane: this.hero.lane, y: 0.02, b: a.b });
      this.events.push({ type: 'shot', lane: this.hero.lane, b: a.b });
    } else if (a.type === 'rage') {
      if (this.rage < 1 || !this.rageOn() || this.between > 0) return;
      this.rage = 0; this.blown = 3; var self = this;
      this.foes.forEach(function (f) {
        if (f.st !== 'walk') return;
        if (f.kind === 'swarm') { f.st = 'gone'; self.score += 2; } else f.y = Math.min(1, f.y + 0.22);
      });
      if (this.boss && this.boss.st === 'walk') this.boss.y = Math.min(0.92, this.boss.y + 0.2);
      this.events.push({ type: 'rage' });
    } else if (a.type === 'power') {
      if (a.kind === 'freeze') { this.frozen = 4; this.events.push({ type: 'freeze' }); }
      if (a.kind === 'valve') { this.pressure = Math.max(0, this.pressure - 0.45); this.events.push({ type: 'valve' }); }
    }
  };
  P.pct = function () { var n = this.isRound() ? this.total : (this.correct + this.mistakes); return n ? Math.round(this.correct / n * 100) : 0; };
  P.stars = function () {
    if (this.state !== 'won') return 0;
    if (this.isRound()) { var p = this.pct(); return p >= 90 ? 3 : p >= 70 ? 2 : p >= (this.L.pass || 50) ? 1 : 0; }
    var m = this.mistakes + (this.pressure >= 0.6 ? 1 : 0);
    return m <= this.L.stars.three ? 3 : m <= this.L.stars.two ? 2 : 1;
  };
  P.hash = function () { return AFAL.hash(this.tick + '|' + this.score + '|' + this.resolved + '|' + this.hero.lane + '|' + this.pressure.toFixed(4) + '|' + this.foes.map(function (f) { return f.id + ':' + f.lane + ':' + f.y.toFixed(4) + ':' + f.hp; }).join(',')); };

  /* ---------- bot: walks to the most urgent word scarab and shoots; stands in swarm lanes when idle ---------- */
  function Bot(field, session, seat, skill) {
    this.f = field; this.session = session; this.seat = seat; this.acc = skill.acc; this.react = skill.react;
    this.rng = new AFAL.RNG(field.L.seed ^ (seat * 104729 + 7)); this.target = null; this.wait = 0; this.perkWait = -1; this.moveWait = 0;
  }
  Bot.prototype.send = function (a) { a.p = this.seat; this.session.send(a); };
  Bot.prototype.step = function () {
    var F = this.f; if (F.state !== 'play') return;
    if (F.perkOffer) { if (this.perkWait < 0) this.perkWait = 1 + this.rng.next(); this.perkWait -= TICK; if (this.perkWait <= 0) { this.send({ type: 'perk', i: this.rng.int(0, F.perkOffer.length - 1) }); this.perkWait = -1; } return; }
    if (F.between > 0) return;
    var i, f;
    this.moveWait = Math.max(0, this.moveWait - TICK);
    if (F.rage >= 1 && F.rageOn()) { var close = 0; for (i = 0; i < F.foes.length; i++) if (F.foes[i].st === 'walk' && F.foes[i].y < 0.35) close++; if (close >= 3 || (F.boss && F.boss.st === 'walk' && F.boss.y < 0.3)) { this.send({ type: 'rage' }); return; } }
    if (F.seg.type === 'mcq') {
      var q = F.boss && F.boss.q;
      if (q && !q.answered) {
        if (this.target !== q) { this.target = q; this.wait = this.react * 2 * (0.7 + this.rng.next() * 0.6); }
        this.wait -= TICK;
        if (this.wait <= 0 && F.hero.cool <= 0) {
          var right = F.binIndex(q.key), pick = right;
          if (this.rng.next() > this.acc) { var tries = 0; do { pick = this.rng.int(0, F.k - 1); tries++; } while ((pick === right || F.binOfSlot(pick).empty) && tries < 10); }
          this.send({ type: 'shoot', b: pick }); this.target = null; return;
        }
      }
      this.swarmDuty(); return;
    }
    // most urgent word scarab (prefer the one in my lane when it is nearly as urgent)
    var urgent = null;
    for (i = 0; i < F.foes.length; i++) {
      f = F.foes[i]; if (f.kind !== 'word' || f.st !== 'walk' || f.y > 0.92) continue;
      var u = f.y - (f.lane === F.hero.lane ? 0.12 : 0) - (f.runner ? 0.1 : 0);
      if (!urgent || u < urgent.u) urgent = { f: f, u: u };
    }
    if (!urgent) { this.target = null; this.swarmDuty(); return; }
    f = urgent.f;
    if (this.target !== f) { this.target = f; this.wait = this.react * (f.type === 'tf' ? 1.5 : 1) * (0.7 + this.rng.next() * 0.6) * (f.answered ? 0.4 : 1); }
    if (f.lane !== F.hero.lane) { if (this.moveWait <= 0) { this.send({ type: 'move', lane: f.lane }); this.moveWait = this.react * 0.25; } return; }
    this.wait -= TICK; if (this.wait > 0 || F.hero.cool > 0) return;
    var rb = F.binIndex(f.key), b = rb;
    if (rb < 0) b = 0;
    else if (!f.answered && F.k > 1 && this.rng.next() > this.acc) b = (rb + 1 + this.rng.int(0, F.k - 2)) % F.k;
    this.send({ type: 'shoot', b: b });
    this.wait = f.answered ? 0.05 : this.react * 0.5;
  };
  Bot.prototype.swarmDuty = function () {
    var F = this.f, best = null;
    for (var i = 0; i < F.foes.length; i++) { var s = F.foes[i]; if (s.kind === 'swarm' && s.st === 'walk' && s.y < 0.9 && (!best || s.y < best.y)) best = s; }
    if (best && best.lane !== F.hero.lane && this.moveWait <= 0) { this.send({ type: 'move', lane: best.lane }); this.moveWait = this.react * 0.6; }
  };
  Bot.SKILLS = { 1: { acc: 0.7, react: 2.0 }, 2: { acc: 0.82, react: 1.5 }, 3: { acc: 0.9, react: 1.1 }, 4: { acc: 0.95, react: 0.8 }, 5: { acc: 0.98, react: 0.55 } };

  AFAL.Oasis = AFAL.Oasis || {};
  AFAL.Oasis.Field = Field; AFAL.Oasis.Bot = Bot; AFAL.Oasis.TICK = TICK; AFAL.Oasis.FOES = FOES; AFAL.Oasis.PERKS = PERKS;
})(window);
