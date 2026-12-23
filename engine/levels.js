/* AFAL level generator: deterministic, seeded by (game, level). Same level number = same level
   on every device, which is what online rooms need later. 30 worlds x 40 levels = 1200 levels. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var LEVELS_PER_WORLD = 40;
  var WORLDS = [
    'محطة الشرارة', 'ورشة الكلمات', 'مخزن النقاط', 'خط المذكر والمؤنث', 'برج الحروف', 'مصنع الوصل', 'ميناء التاء',
    'معمل الأقسام', 'سوق الأعداد', 'مرصد الشمس والقمر', 'ساعة الأزمنة', 'قاعة الضمائر', 'مسبك الحروف', 'مستودع الجموع',
    'نفق الأدوات', 'جسر الخبراء', 'وادي السرعة', 'مدينة الضباب', 'قلعة التبديل', 'محطة العاصفة', 'منجم الذهب',
    'مدار النيون', 'خط الإنتاج الكبير', 'برج المراقبة', 'متاهة السيور', 'فرن الشرارة', 'مختبر القواعد', 'ممر الأبطال',
    'المصنع الأسطوري', 'قمة أفعل'
  ];
  // when each content set first appears (that level introduces it)
  var UNLOCK = [
    ['vocab', 1], ['dots', 11], ['gender', 21], ['first-letter', 31], ['connect', 51], ['taa', 71], ['pos', 91],
    ['number', 121], ['sun-moon', 151], ['tense', 181], ['pronouns', 221], ['letter-count', 261], ['plural-type', 301], ['tools', 341]
  ];
  var MODS = { golden: 8, swap: 41, fog: 81, rush: 121 };

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }

  function generate(gameId, n) {
    var rng = new AFAL.RNG(AFAL.hash(gameId + ':' + n));
    var world = Math.floor((n - 1) / LEVELS_PER_WORLD);
    var inWorld = (n - 1) % LEVELS_PER_WORLD;          // 0..39
    var boss = inWorld === LEVELS_PER_WORLD - 1;
    var p = Math.min(1, (n - 1) / 1000);               // global progress 0..1
    var wave = inWorld / LEVELS_PER_WORLD;             // ramp inside a world
    var rest = inWorld % 10 === 0 && inWorld > 0;      // breather level

    // content set
    var avail = UNLOCK.filter(function (u) { return u[1] <= n; });
    var intro = null;
    for (var i = 0; i < UNLOCK.length; i++) if (UNLOCK[i][1] === n) intro = UNLOCK[i][0];
    var setId = intro;
    if (!setId) {
      var weights = avail.map(function (u) { return 1 + (n - u[1] < 60 ? 1.5 : 0) + (u[0] === 'vocab' ? 1 : 0); });
      var tot = weights.reduce(function (a, b) { return a + b; }, 0), r = rng.next() * tot;
      for (var j = 0; j < avail.length; j++) { r -= weights[j]; if (r <= 0) { setId = avail[j][0]; break; } }
      setId = setId || 'vocab';
    }

    // bins
    var bins = 2;
    if (n > 15) bins = rng.chance(lerp(0.3, 1, (n - 15) / 60)) ? 3 : 2;
    if (n > 200) bins = rng.chance(lerp(0.15, 0.55, (n - 200) / 600)) ? 4 : 3;
    if (intro) bins = Math.min(bins, 2);
    if (boss) bins = Math.min(4, bins + 1);
    bins = Math.min(bins, AFAL.bank.maxBins(setId));
    var tier = 1 + Math.floor(n / 120);

    // tempo (seconds for an item to ride the whole belt, seconds between items)
    var travel = lerp(13, 5.6, p) * (1 - 0.12 * wave) * (rest ? 1.15 : 1) * (intro ? 1.2 : 1);
    var gap = lerp(2.5, 0.9, p) * (1 - 0.15 * wave) * (rest ? 1.2 : 1) * (intro ? 1.25 : 1) * (1 + 0.12 * (bins - 2));
    var target = Math.min(32, 10 + Math.floor(n / 30) + (bins - 2) * 2);
    if (boss) target = Math.round(target * 1.5);
    var intruder = n < 6 ? 0 : Math.min(0.28, 0.08 + 0.2 * (n / 400));

    var mods = {};
    if (n >= MODS.golden) mods.golden = 0.06;
    if (n >= MODS.swap && (n % 3 === 0 || boss)) mods.swap = true;
    if (n >= MODS.fog && (n % 4 === 1 || boss)) mods.fog = true;
    if (n >= MODS.rush && (n % 5 === 2 || boss)) mods.rush = true;
    if (intro || rest) { delete mods.swap; delete mods.fog; delete mods.rush; }

    var rule = AFAL.bank.buildRule(setId, rng, bins, tier);
    if (!rule.intruders || !rule.intruders.length) intruder = 0;
    // scene plan: most levels sort, some are true/false or multiple-choice scenes, bosses mix all three
    var plan, kind = 'cat';
    if (boss && n >= 20) { plan = [{ type: 'cat', target: Math.round(target * 0.5), intruder: intruder }, { type: 'tf', target: 6 }, { type: 'mcq', target: 5, k: Math.min(4, bins) }]; kind = 'mix'; }
    else if (!intro && n >= 12 && n % 5 === 3) { plan = [{ type: 'tf', target: Math.max(8, Math.round(target * 0.8)) }]; kind = 'tf'; }
    else if (!intro && n >= 20 && n % 7 === 5 && rule.bins.length >= 2) { plan = [{ type: 'mcq', target: Math.max(6, Math.round(target * 0.55)), k: Math.max(2, Math.min(4, rule.bins.length)) }]; kind = 'mcq'; }
    else plan = [{ type: 'cat', target: target, intruder: intruder }];
    var segments = AFAL.questions.campaignSegments(rule, plan, rng);
    target = segments.reduce(function (a, sg) { return a + sg.target; }, 0);

    return {
      n: n, world: world, worldName: WORLDS[world] || ('عالم ' + (world + 1)), inWorld: inWorld + 1, boss: boss, intro: !!intro, rest: rest,
      seed: AFAL.hash(gameId + ':seed:' + n), setId: setId, rule: rule, bins: rule.bins.length, segments: segments, kind: kind, p: p, wave: wave,
      travel: travel, gap: gap, target: target, intruder: intruder, mods: mods,
      pressure: { wrong: 0.2, miss: 0.15, heal: 0.035 },
      stars: { three: 1, two: 3 } // mistakes allowed for 3 / 2 stars
    };
  }

  AFAL.levels = {
    PER_WORLD: LEVELS_PER_WORLD, WORLDS: WORLDS, COUNT: WORLDS.length * LEVELS_PER_WORLD, MODS: MODS, UNLOCK: UNLOCK,
    generate: generate,
    /* exam / teacher round from a teacher set + settings */
    exam: function (gameId, set, cfg, seed) {
      var sp = Math.max(1, Math.min(5, cfg.speed || 2)) - 1;
      var rng = new AFAL.RNG(seed >>> 0);
      var segments = AFAL.questions.examSegments(set, cfg, rng, gameId);
      var total = segments.reduce(function (a, sg) { return a + sg.queue.length; }, 0);
      var mods = {};
      ['golden', 'swap', 'fog', 'rush'].forEach(function (m) { if (cfg.mods && cfg.mods[m]) mods[m] = m === 'golden' ? 0.06 : true; });
      var lives = cfg.lives || 0;
      return {
        n: 0, exam: !!cfg.isExam, practice: !cfg.isExam, title: cfg.title || set.title, world: 0, worldName: set.title, inWorld: 0, boss: false, intro: false, rest: false,
        seed: seed >>> 0, setId: 'teacher', rule: null, bins: segments[0] ? segments[0].k : 2, segments: segments, kind: 'exam', p: sp / 4, wave: 0,
        travel: [14, 11.5, 9.5, 7.5, 6][sp], gap: [2.7, 2.2, 1.8, 1.4, 1.1][sp], target: total, intruder: 0, mods: mods,
        timeLimit: cfg.timeLimit || 0, noFail: !lives,
        pressure: { wrong: lives ? 1 / lives : 0.2, miss: lives ? 1 / lives : 0.15, heal: 0 },
        stars: { three: 1, two: 3 }, pass: cfg.pass || 50, speed: sp + 1
      };
    },
    /* quick match for local/online multiplayer: difficulty 1..5 -> a representative level */
    match: function (gameId, difficulty, seed) {
      var n = [6, 60, 180, 420, 800][Math.max(0, Math.min(4, difficulty - 1))];
      var L = generate(gameId, n + (seed % 30));
      L.seed = seed >>> 0; L.boss = false;
      if (L.segments.length === 1) { L.segments[0].target = L.segments[0].type === 'mcq' ? 10 : 20; }
      L.target = L.segments.reduce(function (a, sg) { return a + sg.target; }, 0);
      return L;
    }
  };
})(window);
