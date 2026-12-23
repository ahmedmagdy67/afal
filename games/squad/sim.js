/* «فرقة الألوان» (Color Squad): a team tactical first-person game on the AF'AL engine. Original game.
   No blood, no weapons of war: paint/energy blasters; a tagged player is covered in paint and steps out for a
   few seconds. Learning drives the match: the paint charge (ammo) is refilled ONLY by answering correctly,
   and every question is answered inside the arena by capturing the right «منارة» (answer beacon).

   This file is the simulation only (no drawing, no DOM), fixed 60 ticks/s, seeded RNG, so it runs in node tests.
   World units are metres. The arena is a grid of 2 m cells built from a small text map (left half mirrored).
   Cells: '#' wall 3.2 m · 'c' crate 1.3 m (cover) · 't' planter with a palm 0.8 m · 'A' spawn of the left side · '.' floor */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var TICK = 1 / 60, CELL = 2, EYE = 1.6, BODY_R = 0.42, SHOT_SPEED = 46, CAP_R = 2.1, CAP_T = 0.75;
  var COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8C6CFF'];
  var SQUAD_NAMES = ['الشرارة', 'الموج', 'الشمس', 'البنفسج'];
  var HEIGHT = { '#': 3.2, 'c': 1.3, 't': 0.8 };

  /* ---------- arenas (original layouts) ---------- */
  var MAPS = [
    { id: 'market', name: 'ساحة السوق', half: [
      '#############', '#AA.....#....', '#AA..c..#....', '#.......#....', '#..###.....c.', '#....#.......', '#.c..#..##...', '#.......#....', '#..t....#....', '#....c.......',
      '#....c.......', '#..t....#....', '#.......#....', '#.c..#..##...', '#....#.......', '#..###.....c.', '#.......#....', '#AA..c..#....', '#AA.....#....', '#############'] },
    { id: 'harbor', name: 'رصيف الميناء', half: [
      '#############', '#AA..........', '#AA...cc..#..', '#.....cc..#..', '#..#.........', '#..#...ccc...', '#......c.....', '#.cc.........', '#.....#...c..', '#.....#......',
      '#.....#......', '#.....#...c..', '#.cc.........', '#......c.....', '#..#...ccc...', '#..#.........', '#.....cc..#..', '#AA...cc..#..', '#AA..........', '#############'] },
    { id: 'garden', name: 'الحديقة الكبرى', half: [
      '#############', '#AA....t.....', '#AA..........', '#....t...##..', '#.t.......#..', '#.....##.....', '#..t..#....t.', '#.....#......', '#.t.......t..', '#....t.......',
      '#....t.......', '#.t.......t..', '#.....#......', '#..t..#....t.', '#.....##.....', '#.t.......#..', '#....t...##..', '#AA..........', '#AA....t.....', '#############'] }
  ];
  var BEACON_ROWS = [3, 7, 12, 16];
  /* «ميدان الصف»: a big arena for class battles (up to 50 players): market + garden quarters joined, 52 x 40 cells */
  (function () {
    var mk = MAPS[0].half, gd = MAPS[2].half, half = [];
    for (var r = 0; r < 40; r++) {
      var a = mk[r % 20], b = gd[r % 20].slice(1);
      var row = a + b;
      if ((r === 19 || r === 20)) row = '#' + row.slice(1).replace(/#/g, '.').split('').map(function (c, i) { return (i % 6 === 2) ? 'c' : '.'; }).join('');
      else if (row[13] === '#' && r % 5 !== 0) row = row.slice(0, 13) + '.' + row.slice(14);
      if (r === 0 || r === 39) row = new Array(27).join('#');
      half.push(row.replace(/A/g, (r % 20 < 3 || r % 20 > 16) ? 'A' : '.'));
    }
    MAPS.push({ id: 'big', name: 'ميدان الصف', half: half, rows: [5, 14, 25, 34], theme: 'garden' });
  })();
  function buildMap(def) {
    var rows = def.half.map(function (h) { var m = h.split('').reverse().map(function (c) { return c === 'A' ? 'B' : c; }).join(''); return h + m; });
    var W = rows[0].length, H = rows.length, cells = [], spawns = { A: [], B: [] }, open = [];
    for (var z = 0; z < H; z++) for (var x = 0; x < W; x++) {
      var c = rows[z][x]; cells.push(c);
      if (c === 'A' || c === 'B') spawns[c].push({ x: x, z: z });
      if (c === '.' || c === 'A' || c === 'B') open.push(z * W + x);
    }
    var slots = (def.rows || BEACON_ROWS).map(function (r) { return { x: W / 2 * CELL, z: r * CELL + CELL / 2 }; });
    // pickup spots: open cells on the quarter lines, mirrored
    var picks = [];
    (H > 20 ? [[4, 9], [4, 30], [8, 1], [8, 38], [10, 5], [10, 34], [20, 19], [20, 20], [16, 12], [16, 27]] : [[4, 9], [4, 10], [8, 1], [8, 18], [10, 5], [10, 14]]).forEach(function (p) {
      [p[0], W - 1 - p[0]].forEach(function (x) { if (cells[p[1] * W + x] === '.') picks.push({ x: x * CELL + 1, z: p[1] * CELL + 1 }); });
    });
    return { id: def.id, name: def.name, theme: def.theme || def.id, rows: rows, W: W, H: H, cells: cells, spawns: spawns, slots: slots, picks: picks, open: open, size: { x: W * CELL, z: H * CELL } };
  }
  var BUILT = MAPS.map(buildMap);
  function cellAt(M, x, z) { var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); if (cx < 0 || cz < 0 || cx >= M.W || cz >= M.H) return '#'; return M.cells[cz * M.W + cx]; }
  function hAt(M, x, z) { return HEIGHT[cellAt(M, x, z)] || 0; }
  function blockedCircle(M, x, z, r) {
    var x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (var cz = z0; cz <= z1; cz++) for (var cx = x0; cx <= x1; cx++) {
      var c = (cx < 0 || cz < 0 || cx >= M.W || cz >= M.H) ? '#' : M.cells[cz * M.W + cx]; if (!HEIGHT[c]) continue;
      var nx = Math.max(cx * CELL, Math.min(x, cx * CELL + CELL)), nz = Math.max(cz * CELL, Math.min(z, cz * CELL + CELL));
      if ((nx - x) * (nx - x) + (nz - z) * (nz - z) < r * r) return true;
    }
    return false;
  }
  /* clear line between two 3D points (walls and crates block, by height) */
  function clearLine(M, ax, ay, az, bx, by, bz) {
    var dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dz * dz), n = Math.max(1, Math.ceil(d / 0.35));
    for (var i = 1; i < n; i++) { var t = i / n; if (hAt(M, ax + dx * t, az + dz * t) > ay + dy * t) return false; }
    return true;
  }
  /* breadth-first flow field to a cell: every open cell knows its next step (bots' navigation) */
  function flow(M, tx, tz) {
    var key = tx + ',' + tz; M.flows = M.flows || {}; if (M.flows[key]) return M.flows[key];
    var W = M.W, H = M.H, dist = new Int16Array(W * H).fill(-1), q = [tz * W + tx]; dist[q[0]] = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (var h = 0; h < q.length; h++) {
      var i = q[h], x = i % W, z = (i / W) | 0;
      for (var k = 0; k < 8; k++) {
        var nx = x + dirs[k][0], nz = z + dirs[k][1]; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        var j = nz * W + nx; if (dist[j] >= 0 || HEIGHT[M.cells[j]]) continue;
        if (k >= 4 && (HEIGHT[M.cells[z * W + nx]] || HEIGHT[M.cells[nz * W + x]])) continue;   // no corner cutting
        dist[j] = dist[i] + 1; q.push(j);
      }
    }
    M.flows[key] = dist; return dist;
  }
  function nextStep(M, ex, ez, tx, tz) {
    var W = M.W, cx = Math.floor(ex / CELL), cz = Math.floor(ez / CELL), tcx = Math.floor(tx / CELL), tcz = Math.floor(tz / CELL);
    if (cx === tcx && cz === tcz) return { x: tx, z: tz };
    var d = flow(M, tcx, tcz), best = -1, bd = 1e9;
    for (var oz = -1; oz <= 1; oz++) for (var ox = -1; ox <= 1; ox++) {
      if (!ox && !oz) continue; var nx = cx + ox, nz = cz + oz; if (nx < 0 || nz < 0 || nx >= W || nz >= M.H) continue;
      var j = nz * W + nx; if (d[j] < 0) continue;
      if (ox && oz && (HEIGHT[M.cells[cz * W + nx]] || HEIGHT[M.cells[nz * W + cx]])) continue;
      if (d[j] < bd) { bd = d[j]; best = j; }
    }
    if (best < 0) return { x: tx, z: tz };
    return { x: (best % W) * CELL + CELL / 2, z: ((best / W) | 0) * CELL + CELL / 2 };
  }

  /* ---------- bot skills (1 easy .. 5 expert) ---------- */
  var SKILLS = {
    1: { react: 1.0, spread: 0.11, cd: 0.62, acc: 0.55, think: [6, 10], speed: 4.0, see: 22 },
    2: { react: 0.75, spread: 0.08, cd: 0.5, acc: 0.68, think: [4.5, 8], speed: 4.4, see: 26 },
    3: { react: 0.55, spread: 0.055, cd: 0.4, acc: 0.78, think: [3.5, 6.5], speed: 4.8, see: 30 },
    4: { react: 0.4, spread: 0.038, cd: 0.32, acc: 0.86, think: [2.6, 5], speed: 5.1, see: 34 },
    5: { react: 0.28, spread: 0.026, cd: 0.26, acc: 0.93, think: [2, 4], speed: 5.4, see: 38 }
  };
  /* default match length: an exam/practice uses the teacher's time (5 minutes if none); a campaign level grows with its questions */
  function matchTimeFor(L, total) { return L.n ? Math.max(120, Math.min(480, Math.round((total * 16 + 60) / 30) * 30)) : 300; }
  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

  /* ---------- the per-squad scorecard: the same fields the app shell reads from every game's "lane" ---------- */
  function Card(world, squad) {
    this.world = world; this.squad = squad; this.L = world.L;
    this.score = 0; this.combo = 0; this.bestCombo = 0; this.correct = 0; this.mistakes = 0; this.done = 0; this.tags = 0; this.outs = 0;
    this.pressure = 0; this.answers = []; this.state = 'play'; this.finishTick = 0; this.coins = 0; this.timeUp = false; this.events = world.events;
    this.total = world.total;
  }
  var C = Card.prototype;
  Object.defineProperty(C, 'tick', { get: function () { return this.world.tick; } });
  C.mult = function () { return Math.min(5, 1 + Math.floor(this.combo / 3)); };
  C.progress = function () { return { n: this.done, of: this.total }; };
  C.timeLeft = function () { return Math.max(0, this.world.matchTime - this.world.tick * TICK); };
  C.isRound = function () { return !this.L.n; };
  C.pct = function () { return this.total ? Math.round(this.correct / this.total * 100) : 0; };
  C.stars = function () {
    if (this.isRound()) { var p = this.pct(); return p >= 90 ? 3 : p >= 70 ? 2 : p >= (this.L.pass || 50) ? 1 : 0; }
    if (this.state !== 'won') return 0;
    return this.mistakes <= this.L.stars.three ? 3 : this.mistakes <= this.L.stars.two ? 2 : 1;
  };

  /* ---------- the world ---------- */
  /* opts: { squads: [{human: seat|-1, bot: skill (for a squad led by a bot), name, color}], size: members per squad, skill: enemy bot skill,
             mode: 'solo'|'local'|'attract', storm: bool } */
  function World(L, opts) {
    var self = this;
    this.L = L; this.opts = opts; this.rng = new AFAL.RNG((L.seed ^ 0x5eed) >>> 0); this.qrng = new AFAL.RNG(L.seed >>> 0);
    var mi = L.n ? (L.world % 3) : (L.seed % 3);
    if (opts.map != null) mi = opts.map;
    this.M = BUILT[mi]; this.mapIndex = mi;
    this.tick = 0; this.events = []; this.ents = []; this.shots = []; this.pickups = []; this.drops = [];
    this.total = L.segments.reduce(function (a, sg) { return a + AFAL.questions.segSize(sg); }, 0);
    this.si = 0; this.segDone = 0; this.recent = []; this.qn = 0; this.q = null; this.phase = 'gap'; this.phaseT = opts.mode === 'attract' ? 1 : 3.2;
    this.exam = !L.n; this.matchTime = L.timeLimit || matchTimeFor(L, this.total); this.fixedTime = this.exam && !!L.timeLimit;
    var p = L.p || 0;
    this.qTime = this.exam ? 0 : Math.round(lerp(32, 18, p));
    this.gapT = this.exam ? (L.timeLimit ? Math.max(2.5, Math.min(9, (L.timeLimit - this.total * 14) / Math.max(1, this.total))) : 3) : lerp(4, 2.8, p);
    this.storm = !!opts.storm; this.stormR0 = Math.hypot(this.M.size.x, this.M.size.z) / 2 + 2; this.stormR = this.stormR0; this.stormMin = 7;
    this.cx = this.M.size.x / 2; this.cz = this.M.size.z / 2;
    this.ammoStart = this.exam ? 14 : Math.round(lerp(16, 10, p)); this.ammoGain = 10; this.ammoMax = 40;
    this.dmgToHuman = L.n ? lerp(14, 22, p) : 16;
    this.state = 'play';
    this.squads = opts.squads.map(function (s, i) { return { i: i, human: s.human, bot: s.bot || 0, name: s.name || SQUAD_NAMES[i], color: s.color || COLORS[i], card: null, streak: 0, jamT: 0, answered: null, runner: -1, think: 0, pick: -1 }; });
    this.squads.forEach(function (s) { s.card = new Card(self, s.i); });
    // spawn zones: 2 squads = left vs right; 3-4 squads = the four corners
    var sp = this.M.spawns, n = this.squads.length, half = this.M.H / 2;
    var all = sp.A.concat(sp.B), cxC = this.M.W / 2, czC = this.M.H / 2;
    if (n > 4) { all.sort(function (a, b) { return Math.atan2(a.z - czC, a.x - cxC) - Math.atan2(b.z - czC, b.x - cxC); }); this.zones = []; for (var zi = 0; zi < n; zi++) this.zones.push(all.slice(Math.floor(zi * all.length / n), Math.floor((zi + 1) * all.length / n))); }
    else this.zones = n <= 2 ? [sp.A, sp.B] : [sp.A.filter(function (c) { return c.z < half; }), sp.B.filter(function (c) { return c.z >= half; }), sp.B.filter(function (c) { return c.z < half; }), sp.A.filter(function (c) { return c.z >= half; })];
    var id = 0;
    this.squads.forEach(function (s, si) {
      for (var k = 0; k < opts.size; k++) {
        var human = k === 0 && s.human >= 0;
        var e = { id: id++, squad: si, human: human, seat: human ? s.human : -1, skill: SKILLS[human ? 3 : (s.human >= 0 ? (opts.mateSkill || 3) : (s.bot || opts.skill || 3))],
          name: human ? (s.name) : (s.name + ' ' + (k + 1)), x: 0, z: 0, yaw: 0, pitch: 0, hp: 100, maxHp: 100, alive: true, outT: 0, ammo: self.ammoStart, fireCd: 0,
          speedT: 0, rapidT: 0, guardT: 2, cap: { slot: -1, t: 0 }, moving: 0, strafe: 0, back: 0, shootT: 0, hitT: 0, look: k % 3, captain: false,
          ai: { t: 0, target: -1, seen: 0, goal: null, wp: null, strafeDir: 1, stuck: 0 }, input: { mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false } };
        self.spawn(e, true); self.ents.push(e);
      }
    });
    if (opts.captain) { var foes = this.ents.filter(function (e) { return e.squad === 1; }); if (foes[0]) { foes[0].captain = true; foes[0].maxHp = foes[0].hp = 220; foes[0].name = 'القائد'; } }
    this.cards = this.squads.map(function (s) { return s.card; });
  }
  var Wp = World.prototype;
  Wp.spawn = function (e, first) {
    var z = this.zones[e.squad] || this.zones[0], c = z[(e.id * 7 + this.tick) % z.length];
    var x = c.x * CELL + CELL / 2, zz = c.z * CELL + CELL / 2;
    if (this.storm && !first) {   // respawn inside the safe circle, as near the squad's corner as allowed
      var dx = x - this.cx, dz = zz - this.cz, d = Math.hypot(dx, dz), lim = Math.max(2, this.stormR - 3);
      if (d > lim) { x = this.cx + dx / d * lim; zz = this.cz + dz / d * lim; var s2 = this.freeNear(x, zz); x = s2.x; zz = s2.z; }
    }
    e.x = x + (this.rng.next() - 0.5) * 0.6; e.z = zz + (this.rng.next() - 0.5) * 0.6;
    if (blockedCircle(this.M, e.x, e.z, BODY_R)) { e.x = x; e.z = zz; }
    e.yaw = Math.atan2(this.cx - e.x, this.cz - e.z); e.pitch = 0; e.input.yaw = e.yaw;
    e.hp = e.maxHp; e.alive = true; e.outT = 0; e.guardT = 2; e.cap.slot = -1; e.cap.t = 0;
    if (!first) e.ammo = Math.max(e.ammo, Math.min(6, this.ammoStart));
  };
  Wp.freeNear = function (x, z) {
    for (var r = 0; r < 12; r++) for (var a = 0; a < 8; a++) { var px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r; if (!blockedCircle(this.M, px, pz, BODY_R + 0.05)) return { x: px, z: pz }; }
    return { x: this.cx, z: this.cz };
  };
  /* class battles: a student joining takes over a bot in the chosen squad; leaving hands the body back to a bot */
  Wp.join = function (seat, squad, name) {
    var e = this.ents.filter(function (x) { return x.squad === squad && !x.human; })[0]; if (!e) return null;
    e.human = true; e.seat = seat; e.name = name || e.name; e.skill = SKILLS[3]; e.input = { mx: 0, mz: 0, yaw: e.yaw, pitch: 0, fire: false };
    if (this.squads[squad].human < 0) this.squads[squad].human = seat;
    this.events.push({ type: 'join', e: e }); return e;
  };
  Wp.leave = function (seat) {
    var e = this.ents.filter(function (x) { return x.human && x.seat === seat; })[0]; if (!e) return null;
    e.human = false; e.seat = -1; var s = this.squads[e.squad];
    var other = this.ents.filter(function (x) { return x.squad === e.squad && x.human; })[0]; s.human = other ? other.seat : -1;
    e.skill = SKILLS[this.opts.mateSkill || 3]; e.ai = { t: 0, target: -1, seen: 0, goal: null, wp: null, strafeDir: 1, stuck: 0 };
    this.events.push({ type: 'leave', e: e }); return e;
  };
  Wp.humans = function () { return this.ents.filter(function (e) { return e.human; }); };
  Wp.setInput = function (seat, inp) { for (var i = 0; i < this.ents.length; i++) { var e = this.ents[i]; if (e.human && e.seat === seat) { e.input = inp; return; } } };

  /* ---------- questions ---------- */
  Wp.nextQuestion = function () {
    var segs = this.L.segments;
    while (this.si < segs.length && AFAL.questions.segDone(segs[this.si], this.segDone)) { this.si++; this.segDone = 0; }
    if (this.si >= segs.length) { this.q = null; return false; }
    var seg = segs[this.si], it = null;
    for (var tries = 0; tries < 12; tries++) { it = AFAL.questions.next(seg, this.qrng, this.recent); if (!it || it.key != null || seg.queue) break; }
    if (!it || it.key == null) { this.si++; this.segDone = 0; return this.nextQuestion(); }
    this.recent.push(it.short || it.text); if (this.recent.length > 6) this.recent.shift();
    var opts;
    if (seg.type === 'cat') opts = seg.bins.map(function (b) { return { key: b.key, label: b.label }; });
    else if (seg.type === 'tf') opts = [{ key: 't', label: 'صواب' }, { key: 'f', label: 'خطأ' }];
    else opts = it.choices.map(function (c, i) { return { key: 'c' + i, label: c }; });
    var slots = this.qrng.shuffle([0, 1, 2, 3]).slice(0, opts.length).sort();
    if (opts.length === 2) slots = this.qrng.chance(0.5) ? [1, 2] : [0, 3];
    var self = this;
    opts.forEach(function (o, i) { o.slot = slots[i]; o.x = self.M.slots[slots[i]].x; o.z = self.M.slots[slots[i]].z; });
    this.q = { n: ++this.qn, seg: seg, type: seg.type, item: it, opts: opts, t: 0, done: false, results: {} };
    this.squads.forEach(function (s) { s.answered = null; s.pick = -1; s.runner = -1; s.think = self.botThink(s); });
    this.phase = 'ask'; this.events.push({ type: 'question', q: this.q });
    return true;
  };
  Wp.botThink = function (s) { var sk = SKILLS[s.bot || this.opts.skill || 3], th = sk.think; var long = (this.q && this.q.item.text.length > 40) ? 1.5 : 0; return th[0] + this.rng.next() * (th[1] - th[0]) + long; };
  Wp.answer = function (s, opt, who) {
    var q = this.q; if (!q || s.answered) return;
    var ok = !!opt && opt.key === q.item.key, card = s.card, it = q.item;
    s.answered = { key: opt ? opt.key : null, ok: ok, who: who };
    q.results[s.i] = s.answered;
    var given = opt ? opt.label : '';
    var qText = q.type === 'cat' ? '«' + it.text + '» ← ' + q.opts.map(function (o) { return o.label; }).join(' / ') : it.text;
    card.answers.push({ q: q.type === 'cat' ? it.text : it.text, ok: ok, type: q.type, given: given });
    card.done++;
    var right = null; q.opts.forEach(function (o) { if (o.key === it.key) right = o; });
    if (ok) {
      card.combo++; card.bestCombo = Math.max(card.bestCombo, card.combo); card.correct++; s.streak++;
      var pts = Math.round((100 + (this.qTime ? 80 * Math.max(0, 1 - q.t / this.qTime) : 40)) * card.mult());
      card.score += pts;
      card.pressure = Math.max(0, card.pressure - 0.08);
      var self = this; this.ents.forEach(function (e) { if (e.squad === s.i) e.ammo = Math.min(self.ammoMax, e.ammo + self.ammoGain); });
      if (s.streak % 3 === 0) this.supplyDrop(s);
      this.events.push({ type: 'answer', squad: s.i, ok: true, pts: pts, opt: opt, right: right, why: it.why, who: who, qText: qText });
    } else {
      card.combo = 0; card.mistakes++; s.streak = 0; s.jamT = 2.5;
      if (!this.L.noFail) card.pressure = Math.min(1, card.pressure + (opt ? this.L.pressure.wrong : this.L.pressure.miss));
      this.events.push({ type: opt ? 'answer' : 'missq', squad: s.i, ok: false, opt: opt, right: right, why: it.why, who: who, qText: qText, item: it });
    }
    this.segDoneCheck();
  };
  Wp.segDoneCheck = function () {
    var q = this.q; if (!q || q.done) return;
    var self = this, pending = this.squads.filter(function (s) { return !s.answered && self.squadAnswers(s); });
    if (!pending.length) this.closeQuestion();
  };
  /* which squads must answer: squads with a human, plus bot squads in local/solo matches (they race) */
  Wp.squadAnswers = function (s) { return s.human >= 0 && this.ents.some(function (e) { return e.squad === s.i && e.human; }); };
  Wp.closeQuestion = function () {
    var q = this.q; q.done = true; this.segDone++; this.phase = 'gap'; this.phaseT = this.gapT;
    this.events.push({ type: 'qdone', q: q });
  };
  Wp.supplyDrop = function (s) {
    var kinds = ['shield', 'rapid', 'speed'], k = kinds[(s.streak / 3 + s.i) % 3 | 0];
    var z = this.zones[s.i], c = z[this.rng.int(0, z.length - 1)], tx = c.x * CELL + CELL / 2 + (this.cx - c.x * CELL) * 0.35, tz = c.z * CELL + CELL / 2 + (this.cz - c.z * CELL) * 0.15;
    var f = this.freeNear(tx, tz);
    this.pickups.push({ id: this.tick + '_' + s.i, kind: k, x: f.x, z: f.z, y: 14, drop: true, squad: s.i, t: 0 });
    this.events.push({ type: 'drop', squad: s.i, kind: k });
  };

  /* ---------- step ---------- */
  Wp.step = function () {
    if (this.state !== 'play') return;
    this.tick++; var t = this.tick * TICK, self = this, M = this.M;
    // phases
    if (this.phase === 'gap') { this.phaseT -= TICK; if (this.phaseT <= 0) { if (!this.nextQuestion()) this.allAnswered(); } }
    else if (this.phase === 'ask' && this.q) {
      this.q.t += TICK;
      if (this.qTime && this.q.t >= this.qTime) this.squads.forEach(function (s) { if (!s.answered && self.squadAnswers(s)) self.answer(s, null, -1); });
      if (this.q && !this.q.done) this.botsAnswer();
    }
    // storm circle (battle-royale idea): shrinks over the match
    if (this.storm) { var k = Math.min(1, t / Math.max(60, this.matchTime * 0.85)); this.stormR = lerp(this.stormR0, this.stormMin, k); }
    this.squads.forEach(function (s) { if (s.jamT > 0) s.jamT -= TICK; });
    // pickups: map spots refill sometimes
    if (this.tick % (60 * 20) === 0 && this.pickups.filter(function (p) { return !p.drop; }).length < 2 && M.picks.length) {
      var spot = M.picks[this.rng.int(0, M.picks.length - 1)];
      if (!this.pickups.some(function (p) { return p.x === spot.x && p.z === spot.z; })) this.pickups.push({ id: 'p' + this.tick, kind: this.rng.pick(['shield', 'speed', 'rapid']), x: spot.x, z: spot.z, y: 0, drop: false, t: 0 });
    }
    this.pickups.forEach(function (p) { p.t += TICK; if (p.y > 0) p.y = Math.max(0, p.y - 6 * TICK); });
    // entities
    for (var i = 0; i < this.ents.length; i++) {
      var e = this.ents[i];
      if (!e.alive) { e.outT -= TICK; if (e.outT <= 0) { this.spawn(e); this.events.push({ type: 'respawn', e: e }); } continue; }
      if (!e.human) this.think(e);
      this.move(e);
      if (e.guardT > 0) e.guardT -= TICK; if (e.speedT > 0) e.speedT -= TICK; if (e.rapidT > 0) e.rapidT -= TICK; if (e.fireCd > 0) e.fireCd -= TICK; if (e.shootT > 0) e.shootT -= TICK; if (e.hitT > 0) e.hitT -= TICK;
      if (e.input.fire) this.fire(e);
      this.capture(e);
      for (var pi = this.pickups.length - 1; pi >= 0; pi--) { var pk = this.pickups[pi]; if (pk.y < 0.5 && Math.hypot(pk.x - e.x, pk.z - e.z) < 1.2) { this.take(e, pk); this.pickups.splice(pi, 1); } }
      if (this.storm && Math.hypot(e.x - this.cx, e.z - this.cz) > this.stormR) this.damage(e, 9 * TICK, null, true);
    }
    this.stepShots();
    // end
    var hum = this.cards.filter(function (c, i) { return self.squadAnswers(self.squads[i]); });
    if (this.opts.mode === 'solo') {
      var c0 = hum[0] || this.cards[0];
      if (c0.pressure >= 1 && !this.L.noFail) return this.finish('lost');
    }
    if (t >= this.matchTime) { this.timeUp = true; this.closeOut(); return this.finish(this.timeResult()); }
  };
  Wp.allAnswered = function () {
    this.phase = 'free'; this.events.push({ type: 'allanswered' });
    if (this.fixedTime) return;            // a match with a set time goes on until the clock ends
    if (this.opts.mode === 'attract') { this.si = 0; this.segDone = 0; this.L.segments.forEach(function (s) { if (s.queue) s.qi = 0; }); this.phase = 'gap'; this.phaseT = 2; return; }
    this.finish('won');
  };
  Wp.timeResult = function () {
    if (!this.L.n) return 'won';                               // exam / practice: the time is the match length
    var c0 = this.cards[0]; return c0.pct() >= 50 && c0.pressure < 1 ? 'won' : 'lost';
  };
  Wp.closeOut = function () {
    var self = this, q = this.q;
    this.squads.forEach(function (s) {
      if (!self.squadAnswers(s)) return; var c = s.card;
      if (q && !q.done && !s.answered) { c.answers.push({ q: q.item.text, ok: false, type: q.type, given: '' }); c.mistakes++; }
      for (var si = self.si; si < self.L.segments.length; si++) { var sg = self.L.segments[si]; if (sg.queue) for (var i = sg.qi; i < sg.queue.length; i++) { c.answers.push({ q: sg.queue[i].text, ok: false, type: sg.type, given: '' }); } }
      while (c.answers.length < c.total) { c.answers.push({ q: '—', ok: false, type: 'cat', given: '' }); c.mistakes++; }
      c.timeUp = true;
    });
  };
  Wp.finish = function (st) {
    var self = this; this.state = st;
    this.cards.forEach(function (c) { c.state = st; c.finishTick = self.tick; });
    this.events.push({ type: st });
  };

  /* ---------- movement ---------- */
  Wp.move = function (e) {
    var inp = e.input, sp = (e.human ? 5.2 : e.skill.speed) * (e.speedT > 0 ? 1.35 : 1) * TICK;
    if (e.cap.slot >= 0) sp *= 0.85;
    e.yaw = inp.yaw; e.pitch = Math.max(-1.2, Math.min(1.2, inp.pitch || 0));
    var mx = inp.mx || 0, mz = inp.mz || 0, len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
    // input is relative to the facing direction: mz forward, mx right
    var fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = -fz, rz = fx;
    var dx = (fx * mz + rx * mx) * sp, dz = (fz * mz + rz * mx) * sp;
    e.moving = len > 0.1 ? 1 : 0; e.strafe = mx; e.back = mz < -0.3 ? 1 : 0;
    if (!blockedCircle(this.M, e.x + dx, e.z, BODY_R)) e.x += dx;
    if (!blockedCircle(this.M, e.x, e.z + dz, BODY_R)) e.z += dz;
    // keep players from overlapping each other
    for (var i = 0; i < this.ents.length; i++) {
      var o = this.ents[i]; if (o === e || !o.alive) continue;
      var ox = e.x - o.x, oz = e.z - o.z, d = Math.hypot(ox, oz);
      if (d < BODY_R * 2 && d > 0.001) { var push = (BODY_R * 2 - d) * 0.5, nx = e.x + ox / d * push, nz = e.z + oz / d * push; if (!blockedCircle(this.M, nx, nz, BODY_R)) { e.x = nx; e.z = nz; } }
    }
  };

  /* ---------- shooting ---------- */
  Wp.canFire = function (e) { return e.alive && e.fireCd <= 0 && e.ammo > 0 && this.squads[e.squad].jamT <= 0 && e.guardT < 1.6; };
  Wp.fire = function (e) {
    if (!this.canFire(e)) { if (e.human && e.input.fire && e.fireCd <= 0) { if (e.ammo <= 0) this.events.push({ type: 'empty', e: e }); else if (this.squads[e.squad].jamT > 0) this.events.push({ type: 'jammed', e: e }); e.fireCd = 0.35; } return; }
    var cd = e.human ? 0.2 : e.skill.cd; if (e.rapidT > 0) cd *= 0.5; e.fireCd = cd; e.ammo--; e.shootT = 0.35;
    var yaw = e.yaw, pitch = e.pitch;
    if (!e.human) { yaw += (this.rng.next() - 0.5) * 2 * e.skill.spread; pitch += (this.rng.next() - 0.5) * 1.4 * e.skill.spread; }
    var cp = Math.cos(pitch), vx = Math.sin(yaw) * cp, vz = Math.cos(yaw) * cp, vy = Math.sin(pitch);
    var sx = e.x + vx * 0.5, sz = e.z + vz * 0.5, sy = EYE - 0.12;
    var s = { owner: e.id, squad: e.squad, x: sx, y: sy, z: sz, vx: vx * SHOT_SPEED, vy: vy * SHOT_SPEED, vz: vz * SHOT_SPEED, life: 1.1, dmg: e.human ? 25 : (this.squads.some(function (q) { return q.human >= 0; }) ? 0 : 25) };
    this.shots.push(s); this.events.push({ type: 'shot', e: e, s: s });
  };
  Wp.stepShots = function () {
    var M = this.M;
    for (var i = this.shots.length - 1; i >= 0; i--) {
      var s = this.shots[i], hit = null, sub = 3;
      for (var k = 0; k < sub && !hit; k++) {
        var nx = s.x + s.vx * TICK / sub, ny = s.y + s.vy * TICK / sub, nz = s.z + s.vz * TICK / sub;
        if (ny <= 0.02) { hit = { kind: 'floor', x: nx, y: 0.02, z: nz }; break; }
        var h = hAt(M, nx, nz);
        if (h > ny) {
          var cx = Math.floor(nx / CELL), cz = Math.floor(nz / CELL), px = Math.floor(s.x / CELL), pz = Math.floor(s.z / CELL);
          var top = hAt(M, s.x, s.z) <= s.y && ny <= h && s.y > h - 0.05;
          hit = { kind: top ? 'top' : 'wall', x: s.x, y: s.y, z: s.z, nx: cx !== px ? (cx > px ? -1 : 1) : 0, nz: cz !== pz ? (cz > pz ? -1 : 1) : 0, cell: cellAt(M, nx, nz), h: h };
          break;
        }
        for (var j = 0; j < this.ents.length; j++) {
          var e = this.ents[j]; if (!e.alive || e.squad === s.squad) continue;
          if (ny < 0 || ny > 1.85) continue;
          var dx = nx - e.x, dz = nz - e.z; if (dx * dx + dz * dz < 0.5 * 0.5) { hit = { kind: 'ent', e: e, x: nx, y: ny, z: nz }; break; }
        }
        s.x = nx; s.y = ny; s.z = nz;
      }
      s.life -= TICK;
      if (hit) {
        if (hit.kind === 'ent') {
          var owner = this.ents[s.owner], dmg = owner && owner.human ? 25 : this.botDamage(hit.e);
          this.damage(hit.e, dmg, owner);
        }
        this.events.push({ type: 'splat', hit: hit, squad: s.squad });
        this.shots.splice(i, 1);
      } else if (s.life <= 0) this.shots.splice(i, 1);
    }
  };
  Wp.botDamage = function (target) { return target.human ? this.dmgToHuman : 22; };
  Wp.damage = function (e, dmg, by, storm) {
    if (!e.alive || e.guardT > 0 && !storm) return;
    e.hp -= dmg; e.hitT = 0.3;
    if (by && !storm) this.events.push({ type: 'hit', e: e, by: by, dmg: dmg });
    if (e.hp > 0) return;
    e.alive = false; e.outT = 3.2; e.cap.slot = -1; e.cap.t = 0;
    var vc = this.squads[e.squad].card; vc.outs++;
    if (e.human && this.L.n && !this.L.noFail) vc.pressure = Math.min(1, vc.pressure + lerp(0.1, 0.16, this.L.p || 0));
    if (by) { var bc = this.squads[by.squad].card; bc.tags++; bc.score += e.captain ? 300 : 50; if (by.human) bc.pressure = Math.max(0, bc.pressure - 0.03); by.ammo = Math.min(this.ammoMax, by.ammo + 1); }
    this.events.push({ type: 'tagged', e: e, by: by, storm: !!storm });
  };
  Wp.take = function (e, p) {
    if (p.kind === 'shield') { e.hp = Math.min(e.maxHp * 1.5, e.hp + 60); }
    else if (p.kind === 'speed') e.speedT = 10; else if (p.kind === 'rapid') e.rapidT = 10;
    this.events.push({ type: 'pickup', e: e, kind: p.kind });
  };

  /* ---------- capturing an answer beacon ---------- */
  Wp.capture = function (e) {
    var q = this.q, s = this.squads[e.squad];
    if (!q || q.done || this.phase !== 'ask' || s.answered) { e.cap.slot = -1; e.cap.t = 0; return; }
    var inside = -1;
    for (var i = 0; i < q.opts.length; i++) { var o = q.opts[i]; if (Math.hypot(o.x - e.x, o.z - e.z) < CAP_R) { inside = i; break; } }
    if (inside < 0) { e.cap.slot = -1; e.cap.t = 0; return; }
    if (!e.human) { if (s.human >= 0 || s.pick !== inside || s.runner !== e.id) { e.cap.slot = -1; e.cap.t = 0; return; } }
    else if (s.human < 0) return;
    if (e.cap.slot !== inside) { e.cap.slot = inside; e.cap.t = 0; }
    e.cap.t += TICK;
    if (e.cap.t >= CAP_T) { var opt = q.opts[inside]; e.cap.slot = -1; e.cap.t = 0; this.answer(s, opt, e.id); }
  };

  /* ---------- bots: answering (bot-led squads race the humans for the right beacon) ---------- */
  Wp.botsAnswer = function () {
    var q = this.q, self = this;
    this.squads.forEach(function (s) {
      if (s.human >= 0 || s.answered) return;
      if (!self.squadAnswersBot(s)) return;
      if (s.pick < 0) {
        s.think -= TICK; if (s.think > 0) return;
        var sk = SKILLS[s.bot || self.opts.skill || 3], right = 0;
        q.opts.forEach(function (o, i) { if (o.key === q.item.key) right = i; });
        var pick = right;
        if (!self.rng.chance(sk.acc)) { var others = q.opts.map(function (o, i) { return i; }).filter(function (i) { return i !== right; }); pick = self.rng.pick(others); }
        s.pick = pick;
      }
      if (s.runner < 0 || !self.ents[s.runner].alive) {
        var o = q.opts[s.pick], best = -1, bd = 1e9;
        self.ents.forEach(function (e) { if (e.squad === s.i && e.alive) { var d = Math.hypot(e.x - o.x, e.z - o.z); if (d < bd) { bd = d; best = e.id; } } });
        s.runner = best;
      }
    });
  };
  Wp.squadAnswersBot = function (s) { return this.opts.mode !== 'attract' || true; };
  /* when a bot squad captured: it races the humans (its own score), the question itself ends only when every human squad answered */

  /* ---------- bots: moving and fighting ---------- */
  Wp.visible = function (a, b) {
    var d = Math.hypot(a.x - b.x, a.z - b.z); if (d > a.skill.see) return false;
    return clearLine(this.M, a.x, EYE, a.z, b.x, 1.55, b.z) || clearLine(this.M, a.x, EYE, a.z, b.x, 1.0, b.z);
  };
  Wp.think = function (e) {
    var ai = e.ai, s = this.squads[e.squad], sk = e.skill, self = this, inp = e.input;
    ai.t -= TICK;
    if (ai.t <= 0) {
      ai.t = 0.2 + this.rng.next() * 0.1;
      // target: nearest visible enemy
      var best = -1, bd = 1e9;
      for (var i = 0; i < this.ents.length; i++) { var o = this.ents[i]; if (!o.alive || o.squad === e.squad || o.guardT > 1.2) continue; var d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd && this.visible(e, o)) { bd = d; best = o.id; } }
      if (best !== ai.target) { ai.target = best; ai.seen = 0; }
      // goal
      var q = this.q, goal = null;
      if (q && !q.done && this.phase === 'ask' && s.human < 0 && !s.answered && s.runner === e.id && s.pick >= 0) goal = { x: q.opts[s.pick].x, z: q.opts[s.pick].z, run: true };
      else if (s.human >= 0 && !e.human) {
        var lead = this.ents.filter(function (o) { return o.squad === e.squad && o.human; })[0];
        if (lead && lead.alive && Math.hypot(lead.x - e.x, lead.z - e.z) > 5) { var a = e.look * 2.1 + 1; goal = { x: lead.x - Math.sin(lead.yaw + a) * 2.5, z: lead.z - Math.cos(lead.yaw + a) * 2.5 }; }
      }
      if (!goal) {
        if (!ai.goal || Math.hypot(ai.goal.x - e.x, ai.goal.z - e.z) < 1.5 || this.rng.chance(0.03)) {
          // patrol: toward the beacons in a question, otherwise a random open cell on the way to the enemy side
          if (q && !q.done && this.rng.chance(0.6)) { var o2 = q.opts[this.rng.int(0, q.opts.length - 1)]; ai.goal = { x: o2.x + (this.rng.next() - 0.5) * 6, z: o2.z + (this.rng.next() - 0.5) * 6 }; }
          else { var c = this.M.open[this.rng.int(0, this.M.open.length - 1)]; ai.goal = { x: (c % this.M.W) * CELL + 1, z: ((c / this.M.W) | 0) * CELL + 1 }; }
          if (this.storm) { var dx = ai.goal.x - this.cx, dz = ai.goal.z - this.cz, dd = Math.hypot(dx, dz), lim = Math.max(1, this.stormR - 3); if (dd > lim) ai.goal = this.freeNear(this.cx + dx / dd * lim, this.cz + dz / dd * lim); }
          if (blockedCircle(this.M, ai.goal.x, ai.goal.z, BODY_R)) ai.goal = this.freeNear(ai.goal.x, ai.goal.z);
        }
        goal = ai.goal;
      }
      ai.wp = goal ? nextStep(this.M, e.x, e.z, goal.x, goal.z) : null; ai.run = goal && goal.run;
      if (this.rng.chance(0.15)) ai.strafeDir = -ai.strafeDir;
    }
    var tgt = ai.target >= 0 ? this.ents[ai.target] : null;
    if (tgt && !tgt.alive) { tgt = null; ai.target = -1; }
    var mx = 0, mz = 0, fire = false, moveYaw = null, wantYaw = e.yaw, wantPitch = 0, mag = 1;
    if (ai.wp) {
      var dx2 = ai.wp.x - e.x, dz2 = ai.wp.z - e.z, dist = Math.hypot(dx2, dz2);
      if (dist > 0.15) { moveYaw = Math.atan2(dx2, dz2); wantYaw = moveYaw; }
      if (e.moving && Math.abs(e.x - (ai.lx || 0)) + Math.abs(e.z - (ai.lz || 0)) < 0.004) { ai.stuck += TICK; if (ai.stuck > 0.6) { ai.goal = null; ai.t = 0; ai.stuck = 0; moveYaw = e.yaw + ai.strafeDir * 1.57; } } else ai.stuck = 0;
      ai.lx = e.x; ai.lz = e.z;
    }
    if (tgt) {
      ai.seen += TICK;
      var tx = tgt.x + (tgt.moving ? Math.sin(tgt.yaw) * 0.6 : 0), tz = tgt.z + (tgt.moving ? Math.cos(tgt.yaw) * 0.6 : 0);
      var d3 = Math.hypot(tx - e.x, tz - e.z), ty = Math.atan2(tx - e.x, tz - e.z);
      wantYaw = ty; wantPitch = Math.atan2(1.15 - (EYE - 0.12), d3);
      if (!ai.run) {
        if (e.ammo <= 0) { moveYaw = ty + Math.PI + ai.strafeDir * 0.5; }
        else if (moveYaw == null || d3 < 14) { moveYaw = ty + ai.strafeDir * (d3 > 12 ? 0.7 : d3 < 5 ? 2.4 : 1.57); mag = 0.75; }
      }
      if (ai.seen > sk.react && Math.abs(angDiff(e.yaw, wantYaw)) < 0.25 && e.ammo > 0) fire = true;
    }
    // turn speed limit
    var turn = (tgt ? 6 : 4.5) * TICK, dy = angDiff(e.yaw, wantYaw);
    inp.yaw = e.yaw + Math.max(-turn, Math.min(turn, dy)); inp.pitch = e.pitch + (wantPitch - e.pitch) * 0.2;
    if (moveYaw != null) { var rel = moveYaw - inp.yaw; mz = Math.cos(rel) * mag; mx = -Math.sin(rel) * mag; }
    inp.mx = mx; inp.mz = mz; inp.fire = fire;
  };

  /* ---------- state hash (determinism checks) ---------- */
  Wp.hash = function () {
    var h = 2166136261 >>> 0; function mix(v) { h ^= (v * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; }
    this.ents.forEach(function (e) { mix(e.x); mix(e.z); mix(e.hp); mix(e.ammo); });
    this.cards.forEach(function (c) { mix(c.score); mix(c.correct); mix(c.done); });
    return h.toString(16);
  };

  /* ---------- a scripted player for tests / attract mode: plays the human seat like a person would ---------- */
  function Autopilot(world, seat, acc) {
    this.w = world; this.seat = seat; this.acc = acc == null ? 0.85 : acc; this.e = world.ents.filter(function (e) { return e.human && e.seat === seat; })[0];
    this.e.skill = SKILLS[4]; this.bot = { ai: { t: 0, target: -1, seen: 0, goal: null, wp: null, strafeDir: 1, stuck: 0 } }; this.qn = -1; this.pick = -1;
  }
  Autopilot.prototype.step = function () {
    var w = this.w, e = this.e, q = w.q, s = w.squads[e.squad];
    if (!e.alive) return;
    if (q && !q.done && w.phase === 'ask' && !s.answered && q.n !== this.qn) {
      this.qn = q.n; var right = 0; q.opts.forEach(function (o, i) { if (o.key === q.item.key) right = i; });
      this.pick = w.rng.chance(this.acc) ? right : (right + 1) % q.opts.length;
      this.wait = 1 + w.rng.next() * 2;
    }
    // borrow the bot brain: target the chosen beacon (as a "runner"), shoot what it sees
    var saveHuman = s.human; s.human = -1; var keepRunner = s.runner, keepPick = s.pick;
    if (q && !q.done && !s.answered && this.pick >= 0 && (this.wait -= TICK) <= 0) { s.runner = e.id; s.pick = this.pick; }
    else { s.runner = -1; }
    e.human = false; w.think(e); e.human = true; s.human = saveHuman; s.runner = keepRunner; s.pick = keepPick;
  };

  /* how a solo level / exam is staffed: squad size, enemy skill, storm, captain (shared by the game and the tests) */
  function soloSetup(L) {
    if (!L.n) { var sp = Math.max(1, Math.min(5, L.speed || 2)); return { size: 3, skill: sp, mateSkill: 3, storm: false, captain: false }; }
    var n = L.n, size = n < 8 ? 2 : n < 60 ? 3 : n < 240 ? 4 : 5;
    var skill = Math.max(1, Math.min(5, Math.round(1 + 4 * Math.pow(Math.min(1, (n - 1) / 700), 0.8))));
    if (L.rest) skill = Math.max(1, skill - 1);
    return { size: size, skill: skill, mateSkill: Math.max(2, Math.min(4, skill)), storm: !!L.boss || (n >= 100 && n % 10 === 7), captain: !!L.boss };
  }
  AFAL.Squad = { soloSetup: soloSetup, matchTimeFor: matchTimeFor, TICK: TICK, CELL: CELL, EYE: EYE, COLORS: COLORS, SQUAD_NAMES: SQUAD_NAMES, MAPS: BUILT, HEIGHT: HEIGHT, SKILLS: SKILLS, CAP_R: CAP_R, CAP_T: CAP_T,
    World: World, Card: Card, Autopilot: Autopilot, cellAt: cellAt, hAt: hAt, clearLine: clearLine, blockedCircle: blockedCircle };
})(window);
