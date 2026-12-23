/* أفعل · shell app: portal, per-game map, pre-level card, results, local multiplayer, teacher room
   (question banks, exams, codes, reports), student exam flow, shop, settings. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar, T = AFAL.teacher, Q = AFAL.questions, D = document;
  var $ = function (s, r) { return (r || D).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var N = AR.toArabicDigits;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var BIN_HEX = ['#FF5A36', '#22C3A6', '#FFC93C', '#8C6CFF'];
  var SEAT_COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8C6CFF'];
  var UI = function (s) { return AFAL.i18n ? AFAL.i18n.ui(s) : s; }, I18T = function (s) { return AFAL.i18n ? AFAL.i18n.t(s) : s; };
  var MOD_TEXT = { golden: ['ذهبي', 'عناصر ذهبية بثلاثة أضعاف القيمة'], swap: ['تبديل', 'تغيّر الحاويات أو الحراس أماكنها فجأة'], fog: ['ضباب', 'الكلمات مغطاة حتى تقترب'], rush: ['اندفاع', 'تزداد السرعة فجأة بين حين وآخر'] };

  /* ---------- game registry: every game exposes the same controller interface ---------- */
  var GAMES = {
    sortfactory: {
      id: 'sortfactory', name: 'مصنع الفرز', tag: 'افرز واختم وحوّل على السير', kit: AFAL.SortFactory,
      Field: AFAL.SortFactory.Lane, Bot: AFAL.SortFactory.Bot, Renderer: AFAL.SortFactory.Renderer, Game: AFAL.SortFactory.Game,
      doneLabel: 'الصناديق', prLabel: 'ضغط الآلة', powers: ['تجميد', 'صمام'],
      how: function (L) {
        return '<b>اسحب الصندوق</b> إلى حاويته، أو <b>المس الحاوية</b> فيذهب إليها الصندوق الذي عليه العلامة الصفراء.<br>' +
          '<b>خط الختم:</b> العبارة على الشاشة، أرسل الصندوق إلى «صواب» أو «خطأ». <b>سكة التحويل:</b> يتوقف الصندوق وتُكتب الاختيارات على الحاويات.<br>' +
          (L.intruder > 0 ? 'الصندوق الذي ليس له حاوية <b>اتركه يمرّ</b> إلى «لا ينتمي».<br>' : '') +
          '<span class="small">لوحة المفاتيح: <kbd>1</kbd>–<kbd>4</kbd> للحاويات من اليسار، <kbd>مسافة</kbd> لـ«لا ينتمي»، <kbd>F</kbd> تجميد، <kbd>V</kbd> صمام.</span>';
      }
    },
    oasis: {
      id: 'oasis', name: 'حراس الواحة', tag: 'حرّك الحارس الصحيح أمام الجعران', kit: AFAL.Oasis, isNew: true,
      Field: AFAL.Oasis.Field, Bot: AFAL.Oasis.Bot, Renderer: AFAL.Oasis.Renderer, Game: AFAL.Oasis.Game,
      doneLabel: 'الجعارين', prLabel: 'سور الواحة', powers: ['عاصفة', 'إصلاح'],
      how: function () {
        return 'لا يضرب كل حارس <b>إلا</b> الجعارين التي من مجموعته. <b>اسحب الحارس</b> إلى ممر آخر، أو <b>المس حارسين</b> فيتبادلا مكانيهما.<br>' +
          '<b>بوابة الحقيقة:</b> العبارة في الأعلى، ضع حارس «صواب» أو «خطأ» أمامها. <b>الجعران الكبير:</b> المس الحارس الذي يحمل الإجابة الصحيحة.<br>' +
          '<span class="small">لوحة المفاتيح: <kbd>1</kbd>–<kbd>4</kbd> اختر حارسًا ثم الآخر فيتبادلان، <kbd>F</kbd> عاصفة، <kbd>V</kbd> إصلاح.</span>';
      }
    }
  };
  GAMES.squad = {
    id: 'squad', name: 'فرقة الألوان', tag: 'أجب لتشحن ألوانك، وتعاون مع فرقتك', kit: AFAL.Squad, isNew: true, Game: AFAL.Squad.Game,
    doneLabel: 'الأسئلة', prLabel: 'تعب الفرقة', powers: ['', '']
  };
  /* 1.1: two new game modes that play on any question set (names are proposals, not settled) */
  if (AFAL.Fort && AFAL.Fort.Game) GAMES.fort = { id: 'fort', name: 'حصن الرموز', kit: AFAL.Fort, isNew: true, Game: AFAL.Fort.Game };
  if (AFAL.CarBall && AFAL.CarBall.Game) GAMES.carball = { id: 'carball', name: 'كرة المحرّكات', kit: AFAL.CarBall, isNew: true, Game: AFAL.CarBall.Game };
  GAMES.quiz = {
    id: 'quiz', name: 'اختبار سريع', tag: 'سؤال وإجابات وعدّاد، دون لعبة', kit: AFAL.Quiz, plain: true, Game: AFAL.Quiz.Game,
    doneLabel: 'الأسئلة', prLabel: 'الأخطاء', powers: ['', ''],
    how: function () { return 'يظهر السؤال في الأعلى والإجابات في الأسفل. <b>المس الإجابة</b> قبل أن ينتهي العدّاد. الإجابة الصحيحة الأسرع تحصل على نقاط أكثر، والإجابات الصحيحة المتتالية تصنع سلسلة.<br><span class="small">لوحة المفاتيح: <kbd>1</kbd>–<kbd>4</kbd> للإجابات.</span>'; }
  };
  /* a game may supply its own card text: kit.META = {tag, how, doneLabel, prLabel, powers, preInfo(L)} */
  Object.keys(GAMES).forEach(function (id) { var M = GAMES[id].kit && GAMES[id].kit.META; if (M) ['tag', 'how', 'doneLabel', 'prLabel', 'powers', 'preInfo', 'noPowers', 'loseTitle'].forEach(function (k) { if (M[k] != null) GAMES[id][k] = M[k]; }); });
  var ORDER = ['carball', 'fort', 'squad', 'sortfactory', 'oasis'], EXAM_ORDER = ['sortfactory', 'oasis', 'squad', 'fort', 'carball', 'quiz'];
  var SOLO_ONLY = { fort: 1, carball: 1 };   // played one student per screen (a live room by code), not shared on one screen
  /* 1.0: a game whose engine file did not load (e.g. vendor/three.afal.min.js) is left out of every list instead of breaking the site */
  (function () { var ok = function (id) { if (!GAMES[id]) return false; if (id === 'carball') return !!(g.THREE && g.THREE.WebGLRenderer); return id !== 'squad' || !!(g.THREE && g.THREE.GLTFLoader); }; ORDER = ORDER.filter(ok); EXAM_ORDER = EXAM_ORDER.filter(ok); })();
  /* QR code (vendor/qrcode.js, MIT, Kazuhiko Arase) drawn on a canvas */
  function drawQR(cv, text, px) {
    if (typeof g.qrcode !== 'function') {   // 1.0: QR library missing -> a clear card with the link text, never a crash
      var w0 = px || 260; cv.width = w0; cv.height = Math.round(w0 * 0.5); var c0 = cv.getContext('2d'); c0.fillStyle = '#fff'; c0.fillRect(0, 0, cv.width, cv.height);
      c0.fillStyle = '#140F3A'; c0.textAlign = 'center'; c0.font = '700 ' + Math.round(w0 / 14) + 'px Cairo, sans-serif'; c0.fillText('افتح الرابط أو اكتب الرمز', w0 / 2, cv.height / 2); cv.setAttribute('data-modules', 0); return 0;
    }
    var q = g.qrcode(0, 'L'); q.addData(text, 'Byte'); q.make();
    var n = q.getModuleCount(), quiet = 4, size = px || 260, cell = Math.max(1, Math.floor(size / (n + quiet * 2))), full = cell * (n + quiet * 2);
    cv.width = full; cv.height = full; var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, full, full); c.fillStyle = '#140F3A';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + quiet) * cell, (y + quiet) * cell, cell, cell);
    cv.setAttribute('data-modules', n); return n;
  }
  function joinBase() { var site = (g.AFAL_CONFIG && g.AFAL_CONFIG.siteUrl || '').replace(/\/+$/, ''); if (site) return site + '/'; return location.href.split('#')[0].replace(/[?&](lang=[a-z]{2}|i18ncollect)/g, '').replace(/^([^?]*)&/, '$1?'); }   // the student's own language applies, not the teacher's
  function examLink(code) { return joinBase() + '#x=' + code; }
  function roomLink(code) { return joinBase() + '#r=' + code; }

  var save = AFAL.save.load();
  T.sets();   // make sure teacher storage exists
  var current = null, attract = null, selWorld = 0, lastLocal = null, curGame = 'sortfactory', curRound = null;

  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, 2200); }
  function copy(text, okMsg) {
    var done = function () { toast(okMsg || 'نُسخ'); };
    try { navigator.clipboard.writeText(text).then(done, function () { toast('انسخه يدويًا من المربع'); }); } catch (e) { toast('انسخه يدويًا من المربع'); }
  }
  function refreshPills() {
    $$('[data-coins]').forEach(function (e) { e.textContent = N(save.coins); });
    $$('[data-stars]').forEach(function (e) { e.textContent = N(save.totalStars); });
  }
  AFAL.on('coins', refreshPills);

  /* ---------- navigation ---------- */
  function show(name) { $$('.screen').forEach(function (s) { s.classList.toggle('on', s.id === name); }); if (AFAL.ads) AFAL.ads.guard(); }
  function go(name) {
    if (name === 'teacher' && AFAL.auth.role() !== 'teacher') { toast('غرفة المعلّم للمعلّمين فقط'); return; }
    if (name === 'home' && AFAL.auth.role() === 'teacher' && AFAL.auth.session()) name = 'teacher';   // the teacher's home is the teacher page
    AFAL.audio.init(); AFAL.audio.click();
    if (current && name !== 'game') quitGame();
    show(name); closeModal();
    if (name !== 'home') stopAttract();
    if (name === 'home') { startAttract(); renderTiles(); }
    if (name === 'map') renderMap();
    if (name === 'multi') renderSeats();
    if (name === 'shop') renderShop();
    if (name === 'settings') renderSettings();
    if (name === 'teacher') { pageBar('#te'); renderTeacher(); }
    if (name === 'room') renderRoom();
    refreshPills();
  }
  $$('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-go')); }); });

  /* ---------- live attract scene: a bot really playing, alternating games ---------- */
  var ATTRACT = [['sortfactory', 24], ['oasis', 40], ['sortfactory', 95], ['oasis', 160], ['sortfactory', 160], ['oasis', 13]], ai = 0;
  function startAttract() {
    stopAttract();
    var a = ATTRACT[ai++ % ATTRACT.length], G = GAMES[a[0]];
    attract = new G.Game($('#attract'), { mode: 'attract', level: AFAL.levels.generate(a[0], a[1]), players: [{ seat: 0, name: 'روبوت', bot: 4 }], onEnd: function () { if ($('#home').classList.contains('on')) startAttract(); } });
    attract.start();
  }
  function stopAttract() { if (attract) { attract.destroy(); attract = null; } }

  /* ---------- real thumbnails: the actual game, simulated a few seconds, drawn once ---------- */
  function snapshot(canvas, gameId, n, w, h, opts) {
    opts = opts || {};
    if (gameId === 'quiz') { AFAL.Quiz.preview(canvas, w, h); return canvas; }
    if (GAMES[gameId] && GAMES[gameId].kit && GAMES[gameId].kit.snapshot) { GAMES[gameId].kit.snapshot(canvas, opts.level || AFAL.levels.generate(gameId, n), w, h); return canvas; }
    var G = GAMES[gameId], L = opts.level || AFAL.levels.generate(gameId, n);
    var f = new G.Field(L, 0), ses = new AFAL.net.LocalSession({ players: [{ seat: 0 }], seed: L.seed }), bot = new G.Bot(f, ses, 0, G.Bot.SKILLS[opts.skill || 5]);
    ses.onAction(function (a) { f.apply(a); });
    var steps = Math.round((opts.t || 9) * 60);
    for (var i = 0; i < steps && f.state === 'play'; i++) { ses.setTick(f.tick); if (i % 3 === 0) bot.step(); f.step(); }
    f.events = [];
    var r = new G.Renderer(canvas); r.fixed = { width: w, height: h }; r.reduce = true; r.skin = opts.skin || null;
    r.setLanes([f], { noBanner: true }); r.frame(0.016, null);
    return canvas;
  }

  /* ---------- portal tiles ---------- */
  function renderTiles() {
    var el = $('#tiles'); if (el.childNodes.length) return;
    ORDER.forEach(function (id) {
      var G = GAMES[id], b = D.createElement('button'); b.className = 'gtile';
      var gm = AFAL.save.game(id);
      b.innerHTML = '<canvas width="480" height="300"></canvas><span class="play">العب · مرحلة ' + N(gm.unlocked) + '</span>' + (G.isNew ? '<span class="new">جديدة</span>' : '') + '<div class="gi"><div class="gn">' + G.name + '</div><div class="gs">' + G.tag + '</div></div>';
      b.addEventListener('click', function () { curGame = id; renderMap.scrolled = false; renderMap.first = undefined; go('map'); });
      el.appendChild(b);
      snapshot($('canvas', b), id, id === 'oasis' ? 46 : 95, 480, 300, { t: id === 'oasis' ? 11 : 9 });
    });
  }

  /* ---------- map ---------- */
  function worldStars(w) { var gm = AFAL.save.game(curGame), s = 0; for (var i = 1; i <= AFAL.levels.PER_WORLD; i++) s += gm.stars[w * AFAL.levels.PER_WORLD + i] || 0; return s; }
  function renderMap() {
    var G = GAMES[curGame], gm = AFAL.save.game(curGame), el = $('#worlds');
    $('#mapTitle').textContent = G.name;
    $('#mapTeach').hidden = !!G.plain; $('#mapTeach').onclick = function () { go('teacher'); startWizard(curGame); };
    var curW = Math.floor((Math.min(gm.unlocked, AFAL.levels.COUNT) - 1) / AFAL.levels.PER_WORLD);
    if (renderMap.first === undefined) { selWorld = curW; renderMap.first = false; }
    el.innerHTML = '';
    AFAL.levels.WORLDS.forEach(function (name, w) {
      var first = w * AFAL.levels.PER_WORLD + 1, locked = first > gm.unlocked, b = D.createElement('button');
      b.className = 'world' + (w === selWorld ? ' sel' : '') + (locked ? ' lock' : '');
      b.innerHTML = '<canvas width="220" height="124"></canvas><div class="wi"><div class="wn">' + N(w + 1) + '. ' + name + '</div><div class="ws">★ ' + N(worldStars(w)) + ' / ' + N(AFAL.levels.PER_WORLD * 3) + '</div></div>' + (locked ? '<span class="lk">مغلق</span>' : '');
      b.addEventListener('click', function () { selWorld = w; AFAL.audio.click(); renderMap(); });
      b._n = first + 4; el.appendChild(b);
    });
    var io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (!en.isIntersecting || en.target._done) return; en.target._done = true; snapshot(en.target.querySelector('canvas'), curGame, en.target._n, 220, 124, { t: 8 }); }); }, { root: el, rootMargin: '200px' });
    $$('.world', el).forEach(function (b) { io.observe(b); });
    var selEl = el.children[selWorld]; if (selEl && !renderMap.scrolled) { selEl.scrollIntoView({ inline: 'center', block: 'nearest' }); renderMap.scrolled = true; }
    $('#wName').textContent = N(selWorld + 1) + '. ' + AFAL.levels.WORLDS[selWorld];
    $('#wInfo').textContent = 'المراحل ' + N(selWorld * 40 + 1) + '–' + N(selWorld * 40 + 40) + ' · نجومك هنا ' + N(worldStars(selWorld)) + ' من ' + N(120);
    var lv = $('#levels'); lv.innerHTML = '';
    for (var i = 1; i <= AFAL.levels.PER_WORLD; i++) {
      var n = selWorld * AFAL.levels.PER_WORLD + i, st = gm.stars[n] || 0, boss = i === AFAL.levels.PER_WORLD, b = D.createElement('button');
      var L0 = AFAL.levels.generate(curGame, n);
      b.className = 'lv' + (n === gm.unlocked ? ' cur' : '') + (boss ? ' boss' : '');
      b.disabled = n > gm.unlocked;
      var tag = boss ? 'زعيم' : L0.intro ? 'جديد' : L0.kind === 'tf' ? 'صواب/خطأ' : L0.kind === 'mcq' ? 'اختيار' : '';
      b.innerHTML = N(n) + '<span class="st">' + (st ? '★'.repeat(st) + '☆'.repeat(3 - st) : (n <= gm.unlocked ? '☆☆☆' : '')) + '</span>' + (tag ? '<span class="tg">' + tag + '</span>' : '');
      b.setAttribute('aria-label', 'مرحلة ' + n + (b.disabled ? ' مغلقة' : ''));
      (function (n) { b.addEventListener('click', function () { preLevel(n); }); })(n);
      lv.appendChild(b);
    }
  }

  /* ---------- modal ---------- */
  function openModal(html) { $('#modalCard').innerHTML = html; $('#modal').classList.add('on'); var f = $('#modalCard .btn'); if (f) f.focus({ preventScroll: true }); }
  function closeModal() { $('#modal').classList.remove('on'); }

  function sceneChips(L) {
    var names = { cat: 'تصنيف', tf: 'صواب وخطأ', mcq: 'اختيار من متعدد' };
    return '<div class="meta">' + L.segments.map(function (s, i) { return '<span>مشهد ' + N(i + 1) + ': ' + names[s.type] + '، ' + AR.count(Q.segSize(s), 'q') + '</span>'; }).join('') + '</div>';
  }
  function preLevel(n) {
    AFAL.audio.init(); AFAL.audio.click();
    var G = GAMES[curGame], L = AFAL.levels.generate(curGame, n), set = AFAL.bank.getSet(L.setId);
    var chips = L.rule.bins.map(function (b, i) { var cls = L.rule.items[i]; return '<div class="chiprow"><span class="chip" style="background:' + BIN_HEX[i] + '">' + esc(b.label) + '</span><div class="ex">مثلًا: <bdi>' + esc(cls.list.slice(0, 3).join(LX('، ', ', '))) + '</bdi></div></div>'; }).join('');
    var mods = Object.keys(L.mods).map(function (m) { return '<span class="mod"><b>' + UI(MOD_TEXT[m][0]) + ':</b> ' + MOD_TEXT[m][1] + '</span>'; }).join('');
    var showHow = save.stats.played < 3 || L.intro || L.kind !== 'cat' || n <= 3;
    openModal('<span class="kicker">' + G.name + ' · ' + (L.boss ? 'مرحلة زعيم' : L.intro ? 'قاعدة جديدة' : AFAL.levels.WORLDS[L.world]) + '</span>' +
      '<h2>مرحلة ' + N(n) + '</h2><p class="sub">' + (L.kind !== 'cat' && /^صنّف/.test(set.title) ? '' : esc(set.title) + '، ') + AR.count(L.target, 'q') + '</p>' + sceneChips(L) + (G.preInfo ? G.preInfo(L) : '') +
      '<div class="chips" style="flex-direction:column;gap:10px">' + chips + '</div>' + (mods ? '<div class="mods">' + mods + '</div>' : '') +
      (showHow ? '<div class="how">' + G.how(L) + '</div>' : '') +
      '<div class="row" style="margin-top:14px"><button class="btn main" id="goPlay">ابدأ</button><button class="btn ghost" id="goBack">رجوع</button></div>');
    $('#goPlay').onclick = function () { curRound = null; startSolo(curGame, L); };
    $('#goBack').onclick = closeModal;
  }

  /* ---------- solo / exam game ---------- */
  var hudCache = {};
  function startSolo(gameId, L) {
    var G = GAMES[gameId];
    closeModal(); stopAttract(); show('game'); $('#game').classList.remove('multi');
    if (current) current.destroy();
    hudCache = {}; curGame = gameId;
    if (G.kit && G.kit.prepare) G.kit.prepare(L);
    $('#hLvl').textContent = L.n ? 'مرحلة ' + N(L.n) : (L.exam ? 'اختبار' : 'تدريب');
    $('#hWorld').textContent = L.n ? AFAL.levels.WORLDS[L.world] : L.title;
    $('#doneLabel').textContent = L.n ? G.doneLabel : 'الأسئلة';
    $('#prLabel').textContent = G.prLabel; $('#prw').hidden = !!L.noFail;
    $('#hTime').hidden = !L.timeLimit;
    $('#pwFreezeL').textContent = UI(G.powers[0]); $('#pwValveL').textContent = UI(G.powers[1]);
    $('.powers').style.display = L.exam || G.noPowers ? 'none' : '';
    current = new G.Game($('#cv'), { mode: 'solo', level: L, gameId: gameId, onHud: hud, onEnd: curRound ? examEnd : soloEnd, onPause: pauseMenu });
    current.start(); updatePowers();
  }
  function hud(ln) {
    var c = hudCache; roomProgress(ln);
    if (c.s !== ln.score) { c.s = ln.score; $('#hScore').textContent = N(ln.score); }
    var m = ln.mult(); if (c.m !== m) { c.m = m; var el = $('#hMult'); el.textContent = '×' + N(m); el.style.transform = 'scale(1.25)'; setTimeout(function () { el.style.transform = ''; }, 150); }
    var pr = ln.progress(); if (c.d !== pr.n) { c.d = pr.n; $('#hDone').textContent = N(pr.n) + ' / ' + N(pr.of); $('#mDone i').style.width = Math.min(100, pr.n / pr.of * 100) + '%'; }
    var p = Math.round(ln.pressure * 100); if (c.p !== p) { c.p = p; $('#mPr i').style.width = p + '%'; $('#mPr').classList.toggle('hot', p >= 70); }
    if (ln.L.timeLimit) { var tl = Math.ceil(ln.timeLeft()); if (c.t !== tl) { c.t = tl; var tm = $('#hTime'); tm.textContent = N(Math.floor(tl / 60)) + ':' + N(('0' + tl % 60).slice(-2)); tm.style.background = tl <= 15 ? '#FF3B5C' : ''; } }
  }
  function updatePowers() {
    $('#nFreeze').textContent = N(save.inventory.freeze || 0); $('#nValve').textContent = N(save.inventory.valve || 0);
    $('#pwFreeze').disabled = !save.inventory.freeze; $('#pwValve').disabled = !save.inventory.valve;
  }
  $('#pwFreeze').addEventListener('click', function () { if (current && current.power('freeze')) updatePowers(); });
  $('#pwValve').addEventListener('click', function () { if (current && current.power('valve')) updatePowers(); });
  D.addEventListener('keydown', function (e) { if (e.code === 'KeyF' || e.code === 'KeyV') setTimeout(updatePowers, 0); });
  $('#pauseBtn').addEventListener('click', pauseMenu); $('#mPause').addEventListener('click', pauseMenu);
  /* back button on the play screen: leaves the game at once; in an exam it asks first, because leaving counts as an attempt */
  function leaveGame() {
    var multi = current && current.mode === 'local', dest = multi ? 'multi' : curRound ? (curRound.preview ? 'teacher' : 'home') : 'map';
    quitGame(); closeModal(); go(dest);
  }
  function backPressed() {
    if (!current) return;
    if (current.over) { leaveGame(); return; }
    if (curRound && curRound.payload.cfg.isExam) {
      current.pause();
      openModal('<h2>الخروج من الاختبار؟</h2><p class="sub">الخروج من الاختبار يُحتسب محاولة.</p><div class="row"><button class="btn main" id="bStay">تابع</button><button class="btn ghost" id="bLeave">خروج</button></div>');
      $('#bStay').onclick = function () { closeModal(); current.resume(); };
      $('#bLeave').onclick = leaveGame;
      return;
    }
    leaveGame();
  }
  $('#backBtn').addEventListener('click', backPressed); $('#mBack').addEventListener('click', backPressed);

  function pauseMenu() {
    if (!current || current.over) return;
    current.pause();
    var exam = curRound && curRound.payload.cfg.isExam;
    openModal('<h2>استراحة</h2><p class="sub">' + (exam ? 'الوقت متوقف. الخروج من الاختبار يُحتسب محاولة.' : 'اللعب متوقف حتى تعود.') + '</p><div class="row"><button class="btn main" id="pRes">تابع</button>' + (exam ? '' : '<button class="btn" id="pRe">من البداية</button>') + '<button class="btn ghost" id="pQuit">خروج</button></div>');
    $('#pRes').onclick = function () { closeModal(); current.resume(); };
    if ($('#pRe')) $('#pRe').onclick = function () { var multi = current.mode === 'local', L = current.L; closeModal(); if (multi) startLocal(lastLocal); else if (curRound) startRound(); else startSolo(curGame, AFAL.levels.generate(curGame, L.n)); };
    $('#pQuit').onclick = function () { var multi = current.mode === 'local'; quitGame(); go(multi ? 'multi' : curRound ? (curRound.preview ? 'teacher' : 'home') : 'map'); };
  }
  function quitGame() { if (current) { current.destroy(); current = null; } }

  function starsHtml() { return '<div class="stars">' + [0, 1, 2].map(function () { return '<svg><use href="#i-star0"/></svg>'; }).join('') + '</div>'; }
  function animateStars(n) { var svgs = $$('#modalCard .stars svg'); for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { svgs[i].innerHTML = '<use href="#i-star"/>'; svgs[i].classList.add('in'); AFAL.audio.star(i); }, 250 + i * 280); })(i); for (var j = n; j < 3; j++) svgs[j].classList.add('in'); }
  function soloEnd(r) {
    var L = r.level, G = GAMES[curGame];
    var review = r.list.length ? '<div class="review"><h3>راجع أخطاءك</h3><ul>' + r.list.slice(-8).map(function (m) { return '<li>' + esc(m.why) + '</li>'; }).join('') + '</ul></div>' : '';
    var stats = '<div class="stats"><div class="stat"><b>' + N(r.score) + '</b><span>نقطة</span></div><div class="stat"><b>' + N(r.correct) + '</b><span>صحيحة</span></div><div class="stat"><b>' + N(r.bestCombo) + '</b><span>أطول سلسلة</span></div></div>';
    if (r.won) {
      var next = L.n + 1 <= AFAL.levels.COUNT;
      openModal('<span class="kicker">' + G.name + ' · مرحلة ' + N(L.n) + '</span><h2>' + (r.stars === 3 ? 'أداء رائع!' : r.stars === 2 ? 'أحسنت!' : 'اجتزت المرحلة!') + '</h2>' + starsHtml() +
        '<p class="sub" style="text-align:center"><svg width="18" height="18" style="vertical-align:-3px"><use href="#i-coin"/></svg> +' + AR.count(r.coins, 'coin') + (r.rec && r.rec.firstClear ? ' (منها 10 مكافأة المرة الأولى)' : '') + '</p>' + stats + review +
        '<div class="row">' + (next ? '<button class="btn main" id="rNext">المرحلة التالية</button>' : '') + '<button class="btn" id="rAgain">مرة أخرى</button><button class="btn ghost" id="rMap">المراحل</button></div>');
      animateStars(r.stars);
      if (next) $('#rNext').onclick = function () { preLevel(L.n + 1); };
    } else {
      openModal('<span class="kicker">' + G.name + ' · مرحلة ' + N(L.n) + '</span><h2>' + (G.loseTitle || (curGame === 'oasis' ? 'سقط السور' : 'تعطّلت الآلة')) + '</h2><p class="sub">أجبت إجابة صحيحة عن ' + N(r.correct) + ' من ' + N(L.target) + '.' + (r.coins ? ' +' + N(r.coins) + ' عملة.' : '') + '</p>' + stats + review +
        '<div class="row"><button class="btn main" id="rAgain">حاول مرة أخرى</button><button class="btn ghost" id="rMap">المراحل</button></div>');
    }
    $('#rAgain').onclick = function () { startSolo(curGame, AFAL.levels.generate(curGame, L.n)); };
    $('#rMap').onclick = function () { quitGame(); go('map'); };
    refreshPills(); updatePowers();
  }

  /* ---------- student exam flow ---------- */
  function groupPicker(cfg) {
    if (!(cfg.groups > 1)) return '';
    if (cfg.assign !== 'pick') return '<p class="small">هذا الاختبار بالمجموعات، وتُحدَّد مجموعتك تلقائيًا من اسمك.</p>';
    var html = '<div class="fld"><span>مجموعتك</span><div class="gchips" id="stGroups">';
    for (var i = 0; i < cfg.groups; i++) { var gi = AFAL.rooms.GROUPS[i]; html += '<button type="button" data-gr="' + i + '" style="--gc:' + gi.color + '">' + esc(AFAL.rooms.groupName(i, cfg.groupNames)) + '</button>'; }
    return html + '</div></div>';
  }
  function inclusionPicker(cfg) { return cfg && cfg.inclusion ? '<div class="set"><span><b>الوضع المبسّط</b>: سرعة أهدأ وأسئلة أقل ودون خسارة</span><button type="button" class="tgl" id="stInc" onclick="this.classList.toggle(\'on\')"></button></div>' : ''; }
  function withInclusion(payload, on) {
    if (!on) return payload; var p = JSON.parse(JSON.stringify(payload)), c = p.cfg;
    c.speed = 1; c.lives = 0; c.count = c.count ? Math.min(c.count, 10) : 10; c.timeLimit = c.timeLimit ? Math.round(c.timeLimit * 1.5) : 0; c.mods = {}; p.inc = 1; return p;
  }
  function openExamCode(code, hwCode) {
    T.readExamCode(code).then(function (payload) {
      var cnt = Q.count(payload.set), cfg = payload.cfg, G = GAMES[payload.g] || GAMES.sortfactory;
      var ses = AFAL.auth.session(), name = (ses && ses.role === 'student' && ses.name) || (save.student && save.student.lastName) || '';
      openModal('<span class="kicker">' + (cfg.isExam ? 'اختبار' : 'تدريب') + ' · ' + G.name + '</span><h2>' + esc(payload.t) + '</h2>' +
        '<div class="meta"><span>' + AR.count(cfg.count && cfg.count < cnt.total ? cfg.count : cnt.total, 'q') + '</span>' + (cfg.timeLimit ? '<span>الوقت ' + AR.count(Math.round(cfg.timeLimit / 60), 'min') + '</span>' : '<span>دون وقت محدد</span>') + (cfg.isExam ? '<span>المحاولات ' + (cfg.attempts ? N(cfg.attempts) : 'مفتوحة') + '</span><span>النجاح من ' + N(cfg.pass) + '٪</span>' : '') + '</div>' +
        '<div class="form" style="margin-top:12px"><label class="fld"><span>اسمك</span><input id="stName" maxlength="30" value="' + esc(name) + '" autocomplete="name"></label></div>' +
        groupPicker(cfg) + inclusionPicker(cfg) +
        '<div class="how">' + G.how({ intruder: 0 }) + '</div><p class="small" id="stMsg"></p>' +
        '<div class="row"><button class="btn main" id="stGo">ابدأ</button><button class="btn ghost" id="stNo">رجوع</button></div>');
      $('#stNo').onclick = closeModal;
      $$('#stGroups [data-gr]').forEach(function (b) { b.onclick = function () { $$('#stGroups [data-gr]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      $('#stGo').onclick = function () {
        var nm = $('#stName').value.trim();
        if (nm.length < 2) { $('#stMsg').textContent = 'اكتب اسمك أولًا'; return; }
        var used = T.attemptsUsed(payload.id, nm);
        if (cfg.isExam && cfg.attempts && used >= cfg.attempts) { $('#stMsg').textContent = 'استنفدت محاولاتك على هذا الجهاز (' + N(used) + ' من ' + N(cfg.attempts) + ').'; return; }
        save.student.lastName = nm; AFAL.save.write();
        var grp = -1;
        if (cfg.groups > 1) { if (cfg.assign === 'pick') { var on = $('#stGroups .on'); if (!on) { $('#stMsg').textContent = 'اختر مجموعتك'; return; } grp = +on.getAttribute('data-gr'); } else grp = AFAL.hash(nm.trim()) % cfg.groups; }
        curRound = { payload: withInclusion(payload, $('#stInc') && $('#stInc').classList.contains('on')), name: nm, attempt: cfg.isExam ? T.useAttempt(payload.id, nm) : used + 1, preview: false, group: grp, hw: hwCode };
        startRound();
      };
    }, function () { toast('هذا الرمز غير مفهوم. تأكد من أنك نسخته كاملًا.'); });
  }
  function startRound() {
    var p = curRound.payload, seed = (Date.now() ^ AFAL.hash(curRound.name)) >>> 0;
    startSolo(p.g, T.level(p.g, p, seed));
  }
  function examEnd(r) {
    var p = curRound.payload, cfg = p.cfg, pass = r.pct >= (cfg.pass || 50), G = GAMES[p.g];
    var html = '<span class="kicker">' + (curRound.preview ? 'تجربة المعلّم' : cfg.isExam ? 'اختبار' : 'تدريب') + ' · ' + G.name + '</span><h2>' + esc(p.t) + '</h2>' + starsHtml() +
      '<div class="stats"><div class="stat"><b>' + N(r.pct) + '٪</b><span>' + (cfg.isExam ? (pass ? 'ناجح' : 'تحتاج إلى مراجعة') : 'درجتك') + '</span></div><div class="stat"><b>' + N(r.correct) + '/' + N(r.total) + '</b><span>صحيحة</span></div><div class="stat"><b>' + N(Math.floor(r.seconds / 60)) + ':' + N(('0' + r.seconds % 60).slice(-2)) + '</b><span>' + (r.timeUp ? 'انتهى الوقت' : 'الوقت') + '</span></div></div>';
    if (cfg.review !== false && r.answers.some(function (a) { return !a.ok; })) html += '<div class="review"><h3>الأسئلة التي أخطأت فيها</h3><ul>' + r.answers.filter(function (a) { return !a.ok; }).slice(0, 12).map(function (a) { return '<li><bdi>' + esc(a.q) + '</bdi>' + (a.given ? ' (اخترت: <bdi>' + esc(a.given) + '</bdi>)' : ' (لم تُجب)') + '</li>'; }).join('') + '</ul></div>';
    var rec = null;
    if (!curRound.preview) {
      rec = T.makeResult(p, curRound.name, r, curRound.attempt, curRound.group); if (p.inc) { rec.inc = 1; }
      recordForParent(p, r, curRound.room ? 'live' : curRound.hw ? 'homework' : 'code');
      var mine = !!T.getExam(p.id);
      if (curRound.room) { curRound.room.send({ op: 'result', rec: rec }); mine = true; }
      else if (mine) T.addResult(rec);
      else if (curRound.hw && AFAL.cloud && AFAL.cloud.online()) { var hwRec = rec; curRound.sent = 'pending'; AFAL.cloud.homework.open(curRound.hw).then(function (x) { return AFAL.cloud.homework.submit(x.id, hwRec.n, hwRec.g, hwRec.c, hwRec.tot, hwRec); }).then(function () { var n2 = $('#hwSent'); if (n2) n2.innerHTML = '✔ وصلت نتيجتك إلى المعلّم.'; }, function () { var n2 = $('#hwSent'); if (n2) n2.innerHTML = 'تعذّر الإرسال الآن. انسخ رمز النتيجة وأرسله إلى المعلّم.'; }); }
      if (curRound.sent === 'pending') html += '<div class="hint ok" id="hwSent" style="margin-bottom:8px">جارٍ إرسال نتيجتك إلى المعلّم…</div>';
      html += '<div class="hint" style="margin-bottom:12px">' + (curRound.room ? 'أُرسلت نتيجتك إلى المعلّم في الجلسة.' : mine ? 'سُجّلت نتيجتك لدى المعلّم على هذا الجهاز.' : 'أرسل <b>رمز النتيجة</b> هذا إلى المعلّم ليضيفه إلى تقرير الاختبار:') + '</div>' + (mine ? '' : '<textarea class="codebox" id="resCode" readonly>جارٍ التجهيز…</textarea>');
    } else html += '<div class="hint" style="margin-bottom:12px">هذه تجربة، ولن تُسجَّل النتيجة.</div>';
    html += '<div class="row">' + (rec && !T.getExam(p.id) ? '<button class="btn sun" id="cpRes">انسخ رمز النتيجة</button>' : '') + '<button class="btn ghost" id="exDone">حسنًا</button></div>';
    openModal(html); animateStars(r.stars);
    if (rec && !T.getExam(p.id)) T.resultCode(rec).then(function (code) { $('#resCode').value = code; $('#cpRes').onclick = function () { copy(code, 'نُسخ رمز النتيجة'); }; });
    $('#exDone').onclick = function () { var back = curRound.room ? 'room' : curRound.preview ? 'teacher' : 'home'; curRound = null; quitGame(); go(back); };
  }
  /* a code is a live session (4-8 letters) or a homework/exam code; either needs only the student's name, never an account */
  function enterCode(c) { c = String(c || '').trim(); if (!c) { toast('اكتب رمز الجلسة أو الصق رمز الواجب'); return; } if (/^[A-Za-z0-9]{4,8}$/.test(c) && !/^AF/i.test(c)) { joinLive(c); return; } openExamCode(c); }
  $('#codeForm').addEventListener('submit', function (e) { e.preventDefault(); enterCode($('#codeIn').value); });

  /* ---------- teacher room ---------- */
  var tTab = 'sets';
  $$('#teacher .tab').forEach(function (b) { b.addEventListener('click', function () { tTab = b.getAttribute('data-tab'); AFAL.audio.click(); renderTeacher(); }); });
  function renderTeacher() {
    $$('#teacher .tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tTab); });
    $('#tschool').innerHTML = sbadge();
    var el = $('#tpanel');
    if (tTab === 'sets') renderSets(el); else if (tTab === 'results') renderResults(el); else renderExams(el);
    if (AFAL.ads) AFAL.ads.mountAll($('#teacher'));
  }
  function setSummary(s) { var c = Q.count(s); return [c.cat ? N(c.cat) + ' تصنيف' : '', c.tf ? N(c.tf) + ' صواب وخطأ' : '', c.mcq ? N(c.mcq) + ' اختيار' : ''].filter(Boolean).join(' · '); }
  function renderSets(el) {
    var sets = T.sets(), share = canShare();
    el.innerHTML = '<div class="flowhead"><div><b>مكتبتي</b><span>اكتب أسئلتك مرة واحدة واحفظها هنا، ثم اختر نوع اللعبة وابدأ. يدخل الطلاب برمز الجلسة.</span></div><button class="btn main big" id="newSet">+ أسئلة جديدة</button></div>' +
      '<div id="shInbox"></div>' +
      (sets.length ? '<div class="list">' + sets.map(function (s) {
        return '<div class="ecard setcard"><h3>' + esc(s.title) + '</h3><div class="meta"><span>' + setSummary(s) + '</span></div>' +
          '<div class="acts"><button class="btn main" data-live="' + s.id + '">اختر اللعبة وابدأ</button><button class="btn sun" data-hw="' + s.id + '">واجب منزلي</button></div>' +
          '<div class="acts minor"><button class="btn sm" data-ed="' + s.id + '">تعديل</button>' + (share ? '<button class="btn sm" data-sh="' + s.id + '">مشاركة مع زميل</button>' : '') +
          '<button class="btn sm wsbtn" data-wss="' + s.id + '">ورقة عمل</button><button class="btn sm ghost" data-del="' + s.id + '">حذف</button></div></div>';
      }).join('') + '</div>'
        : '<div class="empty">مكتبتك فارغة. اضغط «أسئلة جديدة» واكتب أسئلتك.</div>') + '<div id="sbankBox"></div>';
    teacherBank($('#sbankBox'));
    if (share) sharedInbox($('#shInbox'));
    $('#newSet').onclick = function () { editSet(null); };
    $$('[data-ed]', el).forEach(function (b) { b.onclick = function () { editSet(T.getSet(b.getAttribute('data-ed'))); }; });
    $$('[data-live]', el).forEach(function (b) { b.onclick = function () { pickGame(T.getSet(b.getAttribute('data-live')), 'live'); }; });
    $$('[data-hw]', el).forEach(function (b) { b.onclick = function () { pickGame(T.getSet(b.getAttribute('data-hw')), 'hw'); }; });
    $$('[data-sh]', el).forEach(function (b) { b.onclick = function () { shareSet(T.getSet(b.getAttribute('data-sh'))); }; });
    $$('[data-wss]', el).forEach(function (b) { b.onclick = function () { openWorksheet(T.getSet(b.getAttribute('data-wss')), null); }; });
    $$('[data-del]', el).forEach(function (b) { b.onclick = function () { confirmBox('هل تريد حذف مجموعة الأسئلة هذه؟', 'ستبقى الجلسات والواجبات المنشأة منها، لكن لن تتمكن من تعديلها.', function () { T.deleteSet(b.getAttribute('data-del')); renderTeacher(); }); }; });
  }
  /* sharing a question set with a colleague: they get a copy in their library; the original stays the sender's */
  function canShare() { var s = Auth.session(); return !!(s && s.cloud && !s.guest && cloudOn() && SC.share); }
  var SHARE_MSG = { role: 'المشاركة للمعلّمين فقط.', self: 'هذا بريدك أنت. اكتب بريد زميلك.', bad: 'اكتب بريدًا صحيحًا، مثل name@school.com', daily: 'شاركت كثيرًا اليوم. جرّب غدًا.', size: 'هذه المجموعة كبيرة جدًا للمشاركة.' };
  function shareSet(set) {
    if (!set) return;
    openModal('<span class="kicker">' + esc(set.title) + '</span><h2>مشاركة مع زميل</h2>' +
      '<p class="sub">اكتب بريد زميلك المعلّم. تصله نسخة في صفحته حين يدخل منصة أفعل بهذا البريد، فيضيفها إلى مكتبته. نسختك تبقى كما هي.</p>' +
      '<form class="form" id="shForm"><label class="fld"><span>بريد الزميل</span><input id="shEmail" type="email" dir="ltr" maxlength="254" autocomplete="off" placeholder="name@school.com"></label>' +
      '<p class="small errline" id="shMsg"></p><div class="row"><button class="btn main" type="submit" id="shGo">أرسل النسخة</button><button class="btn ghost" type="button" id="shNo">رجوع</button></div></form>');
    $('#shNo').onclick = closeModal;
    setTimeout(function () { if ($('#shEmail')) $('#shEmail').focus(); }, 50);
    $('#shForm').onsubmit = function (e) {
      e.preventDefault(); var go = $('#shGo'); go.disabled = true; $('#shMsg').textContent = '';
      SC.share($('#shEmail').value, set).then(function (r) {
        if (r === 'ok') { closeModal(); toast('أُرسلت النسخة إلى زميلك'); return; }
        go.disabled = false; $('#shMsg').textContent = SHARE_MSG[r] || 'تعذّر الإرسال، حاول مرة أخرى.';
      }, function () { go.disabled = false; $('#shMsg').textContent = 'تعذّر الإرسال. تأكد من الاتصال وحاول مرة أخرى.'; });
    };
  }
  function sharedInbox(box) {
    SC.inbox().then(function (list) {
      if (!list.length || !box || !box.isConnected) return;
      box.innerHTML = '<h3 class="fhead">وصلتك من زملائك</h3><div class="list">' + list.map(function (x, i) {
        var d = x.data || {}, who = x.from_name || x.from_email || '';
        return '<div class="ecard setcard shared"><h3><bdi>' + esc(x.title || 'مجموعة أسئلة') + '</bdi></h3><div class="meta"><span>' + setSummary(d) + '</span>' + (who ? fieldBit('من', who) : '') + '</div>' +
          '<div class="acts"><button class="btn main" data-take="' + i + '">أضف إلى مكتبتي</button><button class="btn ghost" data-skip="' + i + '">لا أريدها</button></div></div>';
      }).join('') + '</div>';
      function done(i, add) {
        var x = list[i], d = x.data || {};
        if (add) T.saveSet({ title: String(x.title || 'مجموعة أسئلة'), groups: (d.groups || []).slice(), tf: (d.tf || []).slice(), mcq: (d.mcq || []).slice() });
        SC.dropShared(x.id).then(null, function () {}).then(function () { if (add) toast('أُضيفت إلى مكتبتك'); renderTeacher(); });
      }
      $$('[data-take]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; done(+b.getAttribute('data-take'), true); }; });
      $$('[data-skip]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; done(+b.getAttribute('data-skip'), false); }; });
    }, function () {});
  }

  /* set -> game -> settings -> live session (code + QR) or homework (link + QR) */
  function pickGame(set, mode) {
    if (!set) return;
    var live = mode === 'live';
    openModal('<span class="kicker">' + esc(set.title) + ' · ' + (live ? 'جلسة مباشرة' : 'واجب منزلي') + '</span><h2>اختر اللعبة</h2>' +
      '<p class="sub">الأسئلة نفسها تعمل في كل الألعاب، وكل إجابة صحيحة تمنح الطالب قوة داخل اللعبة.</p>' +
      '<div class="gpick three" id="pgGame">' + EXAM_ORDER.map(function (id, i) { return '<button type="button" data-g="' + id + '" class="' + (i === 0 ? 'on' : '') + '"><canvas width="240" height="150"></canvas><b>' + GAMES[id].name + '</b><span class="small">' + (GAMES[id].tag || '') + '</span></button>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn main" id="pgNext">التالي</button><button class="btn ghost" id="pgNo">رجوع</button></div>');
    $$('#pgGame button').forEach(function (b) { snapshot($('canvas', b), b.getAttribute('data-g'), 95, 240, 150, { t: 8 }); b.onclick = function () { $$('#pgGame button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $('#pgNo').onclick = closeModal;
    $('#pgNext').onclick = function () {
      var gm = $('#pgGame .on').getAttribute('data-g');
      editExam(null, set.id, { game: gm, hideGame: true, live: live, title: set.title + ' · ' + GAMES[gm].name, kicker: (live ? 'جلسة مباشرة · ' : 'واجب منزلي · ') + GAMES[gm].name,
        onSaved: function (ex) { if (live) openRoom(ex); else showCode(ex); } });
    };
  }
  var EXAMPLE = 'فواكه: تفاح، موز، عنب، رمان، مانجو\nخضروات: جزر، خيار، بصل، خس، بطاطس\nصواب: الشمس نجم\nخطأ: الحوت سمكة\nصواب: النحلة حشرة\nس: أكبر كوكب في المجموعة الشمسية؟ | المشتري* | الأرض | المريخ\nس: جمع «كتاب»؟ | كتب* | كتابات | كتابين';
  var EXAMPLE_EN = 'Fruits: apple, banana, grapes, mango, pear\nVegetables: carrot, cucumber, onion, lettuce, potato\nTrue: The sun is a star\nFalse: A whale is a fish\nTrue: A bee is an insect\nQ: The biggest planet in the solar system? | Jupiter* | Earth | Mars\nQ: The plural of “child”? | children* | childs | childes';
  /* teacher-typed examples follow the interface language (the parser accepts Arabic and English labels) */
  function LX(ar, en) { return AFAL.i18n && AFAL.i18n.lang !== 'ar' ? en : ar; }
  /* ---------- question bank editor: visual cards (like Kahoot / Blooket), paste-import kept as an advanced option ---------- */
  function editSet(set, onSaved, kicker) {
    set = set || { title: '', groups: [], tf: [], mcq: [] };
    var tpl = T.templates(), items = [], wide = $('#modalCard');
    // set -> cards (sorting groups in blocks of up to 4 per card)
    function fromSet(s) {
      var out = [], g = s.groups || [];
      for (var i = 0; i < g.length; i += 4) out.push({ t: 'cat', groups: g.slice(i, i + 4).map(function (x) { return { label: x.label, items: x.items.slice() }; }) });
      (s.tf || []).forEach(function (x) { out.push({ t: 'tf', s: x.s, a: !!x.a }); });
      (s.mcq || []).forEach(function (x) { out.push({ t: 'mcq', q: x.q, c: x.c.slice(), a: x.a }); });
      return out;
    }
    function toSet() {
      var s = { groups: [], tf: [], mcq: [] };
      items.forEach(function (it) {
        if (it.t === 'cat') it.groups.forEach(function (g) { var w = g.items.filter(Boolean); if (g.label.trim() || w.length) s.groups.push({ label: g.label.trim(), items: w }); });
        else if (it.t === 'tf') s.tf.push({ s: it.s.trim(), a: it.a });
        else s.mcq.push({ q: it.q.trim(), c: it.c.map(function (x) { return x.trim(); }), a: it.a });
      });
      return s;
    }
    function splitW(v) { return v.split(/[،,؛;\n\/|]|\s+[-–—]\s*|\s*[-–—]\s+/).map(function (x) { return x.trim(); }).filter(Boolean); }
    var WORD_BOXES = 10;
    function problems(it) {
      var e = [];
      if (it.t === 'mcq') {
        if (!it.q.trim()) e.push('اكتب السؤال');
        var filled = it.c.filter(function (x) { return x.trim(); }).length;
        if (filled < it.c.length) e.push('املأ كل الإجابات أو احذف الفارغة');
        if (it.c.length < 2) e.push('أضف إجابتين على الأقل');
        if (it.a < 0 || it.a >= it.c.length) e.push('اضغط ✓ بجانب الإجابة الصحيحة');
      } else if (it.t === 'tf') {
        if (!it.s.trim()) e.push('اكتب العبارة');
      } else {
        if (it.groups.length < 2) e.push('يحتاج التصنيف إلى مجموعتين على الأقل');
        it.groups.forEach(function (g) { if (!g.label.trim()) e.push('اكتب اسم كل مجموعة'); else if (g.items.length < 2) e.push('المجموعة «' + g.label.trim() + '» تحتاج إلى كلمتين على الأقل'); });
      }
      return e.filter(function (x, i, a) { return a.indexOf(x) === i; });
    }
    var TYPE = { mcq: ['اختيار من متعدد', 'mcq'], tf: ['صواب وخطأ', 'tf'], cat: ['تصنيف', 'cat'] };
    var TILE = ['#FF5A36', '#22C3A6', '#FFC93C', '#8B6CFF'];
    function card(it, i) {
      var h = '<div class="qcard qc-' + it.t + '" data-i="' + i + '"><div class="qhead"><span class="qnum">' + N(i + 1) + '</span><span class="qtype">' + TYPE[it.t][0] + '</span><span class="qtools">' +
        '<button type="button" class="ib sm" data-act="up" aria-label="أعلى"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="ib sm" data-act="down" aria-label="أسفل"' + (i < items.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button type="button" class="ib sm" data-act="dup" aria-label="نسخ السؤال">⧉</button><button type="button" class="ib sm del" data-act="del" aria-label="احذف">✕</button></span></div>';
      if (it.t === 'mcq') {
        h += '<input class="qin" dir="auto" data-f="q" maxlength="160" placeholder="اكتب السؤال هنا" value="' + esc(it.q) + '"><div class="qans">';
        it.c.forEach(function (c, j) {
          h += '<div class="qa' + (j === it.a ? ' right' : '') + '" style="--qc:' + TILE[j] + '"><button type="button" class="qok" data-act="mark" data-j="' + j + '" aria-label="الإجابة الصحيحة">✓</button>' +
            '<input dir="auto" data-f="c" data-j="' + j + '" maxlength="80" placeholder="إجابة ' + N(j + 1) + '" value="' + esc(c) + '">' +
            (it.c.length > 2 ? '<button type="button" class="qx" data-act="delc" data-j="' + j + '" aria-label="احذف الإجابة">✕</button>' : '') + '</div>';
        });
        h += '</div>' + (it.c.length < 4 ? '<button type="button" class="btn ghost sm" data-act="addc">+ إجابة</button>' : '') + '<div class="small mut">اضغط ✓ بجانب الإجابة الصحيحة.</div>';
      } else if (it.t === 'tf') {
        h += '<input class="qin" dir="auto" data-f="s" maxlength="160" placeholder="اكتب العبارة هنا" value="' + esc(it.s) + '">' +
          '<div class="qtf"><button type="button" class="' + (it.a ? 'on t' : '') + '" data-act="tf" data-v="1">✔ صواب</button><button type="button" class="' + (!it.a ? 'on f' : '') + '" data-act="tf" data-v="0">✘ خطأ</button></div>';
      } else {
        h += '<div class="small mut">يفرز الطالب الكلمات إلى هذه المجموعات.</div>';
        it.groups.forEach(function (g, j) {
          h += '<div class="qgrp" style="--qc:' + TILE[j % 4] + '"><input class="gl" dir="auto" data-f="gl" data-j="' + j + '" maxlength="40" placeholder="اسم المجموعة" value="' + esc(g.label) + '">' +
            '<div class="qwords">' + Array.apply(null, Array(Math.max(WORD_BOXES, g.items.length))).map(function (x, k) {
              return '<input dir="auto" data-f="gw" data-j="' + j + '" data-k="' + k + '" maxlength="40" placeholder="كلمة ' + N(k + 1) + '" value="' + esc(g.items[k] || '') + '">';
            }).join('') + '</div>' +
            (it.groups.length > 2 ? '<button type="button" class="qx" data-act="delg" data-j="' + j + '" aria-label="احذف المجموعة">✕</button>' : '') + '</div>';
        });
        if (it.groups.length < 4) h += '<button type="button" class="btn ghost sm" data-act="addg">+ مجموعة</button>';
      }
      var pr = problems(it);
      return h + '<div class="qerr">' + pr.map(function (e) { return '<div>• ' + esc(e) + '</div>'; }).join('') + '</div></div>';
    }
    function I18N_SEP() { return AFAL.i18n && AFAL.i18n.lang !== 'ar' ? ', ' : '، '; }
    function summary() {
      var s = toSet(), c = Q.count(s), v = Q.validate(s), bad = items.some(function (it) { return problems(it).length; });
      var html = '<div class="okline">' + AR.count(c.total, 'q') + ': ' + AR.count(s.groups.length, 'grp') + ' للتصنيف (' + AR.count(c.cat, 'word') + ')، ' + N(c.tf) + ' صواب وخطأ، ' + N(c.mcq) + ' اختيار من متعدد</div>';
      v.errors.forEach(function (e) { html += '<div class="errline">• ' + esc(e) + '</div>'; });
      v.warnings.forEach(function (w) { html += '<div>• ' + esc(w) + '</div>'; });
      $('#sCheck').innerHTML = html; return { s: s, ok: !bad && !v.errors.length };
    }
    function render(focusIdx) {
      $('#qList').innerHTML = items.length ? items.map(card).join('') : '<div class="empty">لا توجد أسئلة بعد. اختر نوع السؤال من الأزرار في الأسفل.</div>';
      summary();
      if (focusIdx != null) { var c = $('#qList .qcard[data-i="' + focusIdx + '"]'); if (c) { c.scrollIntoView({ block: 'nearest' }); var f = c.querySelector('input'); if (f) f.focus(); } }
    }
    function refreshCard(i) { // keep focus while typing: only the card's error line and the summary change
      var c = $('#qList .qcard[data-i="' + i + '"]'); if (!c) return;
      c.querySelector('.qerr').innerHTML = problems(items[i]).map(function (e) { return '<div>• ' + esc(e) + '</div>'; }).join('');
      summary();
    }
    function add(t) {
      var it = t === 'mcq' ? { t: 'mcq', q: '', c: ['', '', '', ''], a: 0 } : t === 'tf' ? { t: 'tf', s: '', a: true } : { t: 'cat', groups: [{ label: '', items: [] }, { label: '', items: [] }] };
      items.push(it); render(items.length - 1);
    }
    openModal((kicker ? '<span class="kicker">' + kicker + '</span>' : '') + '<h2>' + (set.id ? 'تعديل بنك الأسئلة' : 'بنك أسئلة جديد') + '</h2>' +
      '<div class="form"><label class="fld"><span>الاسم</span><input id="sTitle" dir="auto" maxlength="60" value="' + esc(set.title) + '" placeholder="مثلًا: علوم الوحدة الأولى"></label>' +
      '<div id="qList" class="qlist"></div>' +
      '<div class="qadd"><span>أضف سؤالًا:</span><button type="button" class="btn" data-add="mcq">+ اختيار من متعدد</button><button type="button" class="btn" data-add="tf">+ صواب وخطأ</button><button type="button" class="btn" data-add="cat">+ تصنيف</button></div>' +
      '<div class="row2 qextra" hidden><label class="fld"><span>أضف من البنك الجاهز</span><select id="sTpl"><option value="">اختر…</option>' + tpl.map(function (t, i) { return '<option value="' + i + '">' + esc(t.title) + '</option>'; }).join('') + '</select></label>' +
      '<div class="fld"><span>&nbsp;</span><button class="btn ghost" id="sEx" type="button">أدرج مثالًا</button></div></div>' +
      '<details class="qpaste" hidden><summary>متقدم: لصق أسئلة جاهزة كنص</summary><div class="hint">سؤال في كل سطر:<br><code>' + LX('فواكه: تفاح، موز، عنب', 'Fruits: apple, banana, grapes') + '</code> مجموعة للتصنيف<br><code>' + LX('صواب: الشمس نجم', 'True: The sun is a star') + '</code> أو <code>' + LX('خطأ: الحوت سمكة', 'False: A whale is a fish') + '</code><br><code>' + LX('س: عاصمة مصر؟ | القاهرة* | أسوان', 'Q: Capital of Egypt? | Cairo* | Aswan') + '</code> اختيار من متعدد، والنجمة على الإجابة الصحيحة</div>' +
      '<textarea id="sText" spellcheck="false" dir="auto"></textarea><div class="row"><button type="button" class="btn" id="sImport">حوّل النص إلى أسئلة</button></div><div id="sPasteMsg" class="small"></div></details>' +
      '<div id="sCheck" class="small"></div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn main" id="sSave">احفظ</button><button class="btn ghost" id="sNo">إلغاء</button></div>');
    wide.classList.add('wide');
    items = fromSet(set); render();
    var list = $('#qList');
    list.addEventListener('input', function (e) {
      var inp = e.target, c = inp.closest('.qcard'); if (!c) return;
      var i = +c.getAttribute('data-i'), it = items[i], f = inp.getAttribute('data-f'), j = +inp.getAttribute('data-j');
      if (f === 'q') it.q = inp.value; else if (f === 's') it.s = inp.value; else if (f === 'c') it.c[j] = inp.value;
      else if (f === 'gl') it.groups[j].label = inp.value; else if (f === 'gw') it.groups[j].items = [].concat.apply([], $$('input[data-f="gw"][data-j="' + j + '"]', c).map(function (x) { return splitW(x.value); }));
      refreshCard(i);
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var c = b.closest('.qcard'), i = +c.getAttribute('data-i'), it = items[i], act = b.getAttribute('data-act'), j = +b.getAttribute('data-j');
      if (act === 'up' && i > 0) { items.splice(i - 1, 0, items.splice(i, 1)[0]); return render(i - 1); }
      if (act === 'down' && i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); return render(i + 1); }
      if (act === 'del') { items.splice(i, 1); return render(); }
      if (act === 'dup') { items.splice(i + 1, 0, JSON.parse(JSON.stringify(it))); return render(i + 1); }
      if (act === 'mark') it.a = j;
      if (act === 'addc' && it.c.length < 4) it.c.push('');
      if (act === 'delc' && it.c.length > 2) { it.c.splice(j, 1); if (it.a === j) it.a = 0; else if (it.a > j) it.a--; }
      if (act === 'tf') it.a = b.getAttribute('data-v') === '1';
      if (act === 'addg' && it.groups.length < 4) it.groups.push({ label: '', items: [] });
      if (act === 'delg' && it.groups.length > 2) it.groups.splice(j, 1);
      render(); var cc = $('#qList .qcard[data-i="' + i + '"]'); if (cc && (act === 'addc' || act === 'addg')) { var ins = cc.querySelectorAll('input'); ins[ins.length - (act === 'addg' ? 2 : 1)].focus(); }
    });
    $$('[data-add]').forEach(function (b) { b.onclick = function () { add(b.getAttribute('data-add')); }; });
    function importText(text, fromTpl) {
      var p = Q.parse(text);
      if (p.errors.length && !fromTpl) { $('#sPasteMsg').innerHTML = p.errors.map(function (e) { return '<div class="errline">• ' + esc(e) + '</div>'; }).join(''); return false; }
      var add = fromSet(p); items = items.concat(add); render(items.length ? items.length - add.length : null);
      return add.length;
    }
    $('#sImport').onclick = function () { var n = importText($('#sText').value); if (n) { $('#sText').value = ''; $('#sPasteMsg').textContent = ''; toast('أُضيف ' + AR.count(n, 'q')); } };
    $('#sTpl').onchange = function () { var t = tpl[+this.value]; if (!t) return; importText(t.text, true); if (!$('#sTitle').value) $('#sTitle').value = t.title; this.value = ''; };
    $('#sEx').onclick = function () { importText(LX(EXAMPLE, EXAMPLE_EN), true); if (!$('#sTitle').value) $('#sTitle').value = I18T('بنك تجريبي'); };
    function done() { wide.classList.remove('wide'); closeModal(); }
    $('#sNo').onclick = done;
    $('#sSave').onclick = function () {
      var r = summary(), title = $('#sTitle').value.trim();
      if (!title) { toast('اكتب اسمًا للبنك'); $('#sTitle').focus(); return; }
      if (!items.length) { toast('أضف سؤالًا واحدًا على الأقل'); return; }
      if (!r.ok) { toast('صحّح الأخطاء المكتوبة باللون الأحمر'); var bad = $('#qList .qerr div'); if (bad) bad.closest('.qcard').scrollIntoView({ block: 'center' }); return; }
      set.title = title; set.groups = r.s.groups; set.tf = r.s.tf; set.mcq = r.s.mcq;
      T.saveSet(set); done(); toast('حُفظ');
      if (onSaved) return onSaved(set);
      tTab = 'sets'; renderTeacher();
    };
  }
  /* ---------- worksheet: the set's (or the session's) questions as a Word / PDF sheet in three levels ---------- */
  var WS_KEY = 'afal.ws';
  function wsSaved() { try { return JSON.parse(localStorage.getItem(WS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function wsYear(lang) { var d = new Date(), a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1, s = a + ' – ' + (a + 1); return lang === 'ar' ? N(s) : s; }
  function openWorksheet(set, ex) {
    if (!set) return toast('حُذف بنك الأسئلة الخاص به');
    var W = AFAL.worksheet, c0 = Q.count(set);
    if (!W || !(c0.cat || c0.tf || c0.mcq)) return toast('لا توجد أسئلة في هذه المجموعة بعد.');
    var sv = wsSaved(), per = (sv.sets || {})[set.id] || {}, lang = W.detectLang(set) || 'ar', cn = W.counts(W.build(set, {}, {}));
    var school = (schoolInfo && schoolInfo.name) || sv.school || '';
    var fld = function (id, label, val, ph) { return '<label class="fld"><span>' + label + '</span><input id="' + id + '" value="' + esc(val || '') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; };
    openModal('<span class="kicker">' + esc(ex ? ex.title : set.title) + '</span><h2>ورقة عمل</h2>' +
      '<p class="sub">أسئلة هذه المجموعة نفسها في ورقة بثلاثة مستويات، دون إجابات للطالب.</p>' +
      '<div class="wscount"><span class="lv lv-r">●</span><b>' + N(cn.r) + '</b><span class="lv lv-b">■</span><b>' + N(cn.b) + '</b><span class="lv lv-g">▲</span><b>' + N(cn.g) + '</b></div>' +
      '<div class="row2">' + fld('wsTitle', 'عنوان الورقة', per.title || set.title) + fld('wsSchool', 'اسم المدرسة', school) +
      fld('wsYear', 'العام الدراسي', sv.year || wsYear(lang)) + fld('wsSubject', 'المادة', per.subject || sv.subject) + fld('wsGrade', 'الصف', (ex && ex.grade) || per.grade || sv.grade) + '</div>' +
      '<details class="wsmore"' + (per.standard || per.objective ? ' open' : '') + '><summary class="small">المعيار والهدف (اختياري)</summary><div class="row2">' + fld('wsStd', 'المعيار', per.standard) + fld('wsObj', 'الهدف', per.objective) + '</div></details>' +
      '<div class="set"><span>أضف صفحة الإجابات للمعلّم</span><button type="button" class="tgl' + (sv.key ? ' on' : '') + '" id="wsKey" onclick="this.classList.toggle(\'on\')"></button></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn main" id="wsDocx">تنزيل Word</button><button class="btn sun" id="wsPdf">PDF أو طباعة</button><button class="btn ghost" id="wsNo">إغلاق</button></div>');
    $('#wsNo').onclick = closeModal;
    function read() {
      var v = function (id) { return $('#' + id).value.trim(); };
      var meta = { title: v('wsTitle'), school: v('wsSchool'), year: v('wsYear'), subject: v('wsSubject'), grade: v('wsGrade'), standard: v('wsStd'), objective: v('wsObj') };
      var key = $('#wsKey').classList.contains('on'), s2 = wsSaved();
      s2.school = meta.school; s2.year = meta.year; s2.subject = meta.subject; s2.grade = meta.grade; s2.key = key;
      s2.sets = s2.sets || {}; s2.sets[set.id] = { title: meta.title !== set.title ? meta.title : '', subject: meta.subject, grade: meta.grade, standard: meta.standard, objective: meta.objective };
      try { localStorage.setItem(WS_KEY, JSON.stringify(s2)); } catch (e) {}
      return { meta: meta, key: key };
    }
    /* logos: the school's on the start side when there is one, the platform's otherwise */
    function make() {
      var r = read(), sl = schoolInfo && schoolInfo.logo, plat = 'icons/favicon.svg';
      return Promise.all([W.loadLogo(sl || plat), sl ? W.loadLogo(plat) : Promise.resolve(null)]).then(function (lg) { return W.build(set, r.meta, { key: r.key, logos: lg }); });
    }
    $('#wsDocx').onclick = function () { var b = this; b.disabled = true; make().then(function (M) { W.downloadDocx(M); toast('نُزّلت ورقة Word'); }, function () { toast('تعذّر تجهيز الورقة. أعد المحاولة.'); }).then(function () { b.disabled = false; }); };
    $('#wsPdf').onclick = function () {
      var w = window.open('', '_blank');
      if (!w) return toast('اسمح للموقع بفتح نافذة جديدة، ثم أعد المحاولة');
      try { w.document.write('<!DOCTYPE html><meta charset="utf-8"><p style="font:18px system-ui;text-align:center;margin-top:40px">' + esc(I18T('جارٍ تجهيز الورقة…')) + '</p>'); } catch (e) {}
      make().then(function (M) { W.openPdf(M, { print: I18T('اطبع أو احفظ PDF'), hint: I18T('في نافذة الطباعة اختر حفظ بتنسيق PDF لحفظ الملف.') }, w); }, function () { try { w.close(); } catch (e) {} toast('تعذّر تجهيز الورقة. أعد المحاولة.'); });
    };
  }
  function confirmBox(title, sub, yes, yesLabel) {
    openModal('<h2>' + esc(title) + '</h2><p class="sub">' + esc(sub) + '</p><div class="row"><button class="btn" id="cfY" style="background:#FF3B5C">' + (yesLabel || 'احذف') + '</button><button class="btn ghost" id="cfN">لا</button></div>');
    $('#cfY').onclick = function () { closeModal(); yes(); }; $('#cfN').onclick = closeModal;
  }
  function examMeta(ex) {
    var c = ex.cfg, s = T.getSet(ex.setId);
    return '<span>' + GAMES[ex.game].name + '</span><span>' + (c.isExam ? 'اختبار' : 'تدريب') + '</span><span>' + (c.groups > 1 ? 'جماعي، ' + AR.count(c.groups, 'grp') + '، حد كل مجموعة ' + N(c.groupMax || 15) : 'فردي') + '</span><span>' + (s ? esc(s.title) : 'حُذف البنك') + '</span>' + (c.timeLimit ? '<span>' + AR.count(Math.round(c.timeLimit / 60), 'min') + '</span>' : '') + (c.isExam ? '<span>محاولات: ' + (c.attempts ? N(c.attempts) : 'مفتوحة') + '</span><span>نجاح ' + N(c.pass) + '٪</span>' : '') + fieldBit('الصف', ex.grade) + fieldBit('الشعبة', ex.cls) + '<span>' + AR.count(T.results(ex.id).length, 'res') + '</span>';
  }
  function renderExams(el) {
    var ex = T.exams();
    el.innerHTML = '<div class="row" style="margin-bottom:14px"><button class="btn main big" id="newEx">+ جلسة أو واجب جديد</button><span class="small mut">اختر المجموعة ← اختر اللعبة ← ابدأ الجلسة أو أرسل الواجب</span></div>' +
      (ex.length ? '<div class="list">' + ex.map(function (e) { return '<div class="ecard"><h3>' + esc(e.title) + '</h3><div class="meta">' + examMeta(e) + '</div><div class="acts"><button class="btn main" data-room="' + e.id + '">ابدأ جلسة مباشرة</button><button class="btn sun" data-code="' + e.id + '">رابط الواجب</button><button class="btn" data-here="' + e.id + '">طالب يلعب هنا</button><button class="btn" data-try="' + e.id + '">جرّبه</button><button class="btn" data-rep="' + e.id + '">التقرير</button><button class="btn wsbtn" data-ws="' + e.id + '">ورقة عمل</button><button class="btn ghost" data-edx="' + e.id + '">تعديل</button><button class="btn ghost" data-dx="' + e.id + '">مسح</button></div></div>'; }).join('') + '</div>'
        : '<div class="empty">' + (T.sets().length ? 'لا توجد جلسات أو واجبات بعد. من «مجموعات أسئلتي» اختر مجموعة ثم «ابدأ جلسة مباشرة» أو «أرسل واجبًا».' : 'ابدأ بمجموعة أسئلة، ثم ابدأ منها جلسة مباشرة أو أرسلها واجبًا داخل أي لعبة.') + '</div>');
    $('#newEx').onclick = function () { startWizard(); };
    $$('[data-edx]', el).forEach(function (b) { b.onclick = function () { editExam(T.getExam(b.getAttribute('data-edx'))); }; });
    $$('[data-dx]', el).forEach(function (b) { b.onclick = function () { confirmBox('هل تريد حذف الاختبار؟', 'ستُحذف النتائج المسجلة له أيضًا.', function () { T.deleteExam(b.getAttribute('data-dx')); renderTeacher(); }); }; });
    $$('[data-room]', el).forEach(function (b) { b.onclick = function () { openRoom(T.getExam(b.getAttribute('data-room'))); }; });
    $$('[data-rep]', el).forEach(function (b) { b.onclick = function () { tTab = 'results'; repExam = b.getAttribute('data-rep'); renderTeacher(); }; });
    $$('[data-ws]', el).forEach(function (b) { b.onclick = function () { var e = T.getExam(b.getAttribute('data-ws')); openWorksheet(e && T.getSet(e.setId), e); }; });
    $$('[data-code]', el).forEach(function (b) { b.onclick = function () { showCode(T.getExam(b.getAttribute('data-code'))); }; });
    $$('[data-try]', el).forEach(function (b) { b.onclick = function () { var e = T.getExam(b.getAttribute('data-try')); if (!T.getSet(e.setId)) return toast('حُذف بنك الأسئلة الخاص به'); curRound = { payload: T.payload(e), name: 'المعلّم', attempt: 0, preview: true }; startRound(); }; });
    $$('[data-here]', el).forEach(function (b) { b.onclick = function () { var e = T.getExam(b.getAttribute('data-here')); if (!T.getSet(e.setId)) return toast('حُذف بنك الأسئلة الخاص به'); T.examCode(e).then(openExamCode); }; });
  }
  function showCode(ex) {
    if (!T.getSet(ex.setId)) return toast('حُذف بنك الأسئلة الخاص به');
    openModal('<h2>واجب «' + esc(ex.title) + '»</h2><p class="sub">أرسل الرابط إلى طلابك (واتساب أو أي مكان) أو اعرض رمز QR. يدخل جميع الطلاب بالرابط نفسه ويحلّون الأسئلة نفسها دون حساب.</p><div class="qrbox"><canvas id="exQR" aria-label="QR"></canvas><div><div class="small">امسح رمز QR بكاميرا الهاتف، أو أرسل هذا الرابط، فيدخل الطالب الاختبار مباشرة:</div><input class="linkbox" id="exLink" readonly value="جارٍ التجهيز…"><div class="row" style="margin-top:8px"><button class="btn sun" id="cpLink">انسخ الرابط</button></div></div></div><details style="margin-top:10px"><summary class="small">أو الرمز نفسه (للصق في «لديك رمز اختبار؟»)</summary><textarea class="codebox" id="exCode" readonly>جارٍ التجهيز…</textarea></details><div class="hint" style="margin-top:10px" id="hwNote">' + ((AFAL.cloud && AFAL.cloud.online() && Auth.session() && Auth.session().cloud) ? 'جارٍ تسجيل الواجب ليصلك ما يحلّه الطلاب تلقائيًا…' : 'يرسل إليك الطالب «رمز النتيجة» في نهاية الواجب فتلصقه في «التقرير». وإذا لعب الطلاب على جهازك تُسجَّل النتيجة تلقائيًا.') + '</div><div class="row" style="margin-top:12px"><button class="btn sun" id="cpEx">انسخ الرمز</button><button class="btn ghost" id="cdOk">حسنًا</button></div>');
    var cloudHw = AFAL.cloud && AFAL.cloud.online() && Auth.session() && Auth.session().cloud;
    T.examCode(ex).then(function (code) {
      $('#exCode').value = code; $('#cpEx').onclick = function () { copy(code, 'نُسخ رمز الواجب'); };
      function showLink(hw) { var link = examLink(code) + (hw ? '&h=' + hw : ''); $('#exLink').value = link; drawQR($('#exQR'), link, 300); $('#cpLink').onclick = function () { copy(link, 'نُسخ الرابط'); }; }
      if (!cloudHw) return showLink(null);
      ex.hw = ex.hw || hwCodeFor(ex);
      AFAL.cloud.homework.publish(ex.hw, ex.title, ex.game, { v: 1, local: ex.id }).then(function () { T.saveExam(ex); showLink(ex.hw); $('#hwNote').innerHTML = 'تصلك نتائج الطلاب تلقائيًا في «التقرير» (زر «اجلب النتائج الجديدة»).'; },
        function () { ex.hw = hwCodeFor(ex, 1); AFAL.cloud.homework.publish(ex.hw, ex.title, ex.game, { v: 1, local: ex.id }).then(function () { T.saveExam(ex); showLink(ex.hw); }, function () { showLink(null); }); });
    });
    $('#cdOk').onclick = closeModal;
  }

  function hwCodeFor(ex, salt) { var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', h = AFAL.hash((Auth.uid() || '') + ':' + ex.id + ':' + (salt || 0) + ':' + Date.now()), out = ''; for (var i = 0; i < 7; i++) { out += A[h % A.length]; h = Math.floor(h / A.length) ^ AFAL.hash(out + i); h = h >>> 0; } return out; }
  /* differentiation shown in the report: red circle < 50%, blue square 50-79%, green triangle >= 80% */
  function levelOf(p) { return p >= 80 ? 'g' : p >= 50 ? 'b' : 'r'; }
  var LEVEL = { r: ['●', 'يحتاج دعمًا', 'lv-r'], b: ['■', 'يتقدّم', 'lv-b'], g: ['▲', 'متمكّن', 'lv-g'] };
  function levelChip(p) { var L = LEVEL[levelOf(p)]; return '<span class="lv ' + L[2] + '" title="' + L[1] + '">' + L[0] + '</span>'; }
  function opt(v, cur, label) { return '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + label + '</option>'; }
  function editExam(ex, setId, opt2) {
    opt2 = opt2 || {};
    ex = ex || { title: opt2.title || '', game: opt2.game || 'sortfactory', setId: setId || (T.sets()[0] && T.sets()[0].id), cfg: T.defaultCfg() };
    var c = ex.cfg; c.mods = c.mods || {};
    openModal((opt2.kicker ? '<span class="kicker">' + opt2.kicker + '</span>' : '') + '<h2>' + (ex.id ? 'تعديل الاختبار' : 'اختبار جديد') + '</h2><div class="form">' +
      '<label class="fld"><span>اسم الاختبار</span><input id="xTitle" maxlength="60" value="' + esc(ex.title) + '" placeholder="مثلًا: اختبار الأسبوع"></label>' +
      '<div class="fld"' + (opt2.hideGame ? ' hidden' : '') + '><span>اللعبة، أو اختبار سريع دون لعبة</span><div class="gpick three" id="xGame">' + EXAM_ORDER.map(function (id) { return '<button type="button" data-g="' + id + '" class="' + (ex.game === id ? 'on' : '') + '"><canvas width="240" height="150"></canvas><span>' + GAMES[id].name + '</span></button>'; }).join('') + '</div></div>' +
      '<label class="fld"><span>بنك الأسئلة</span><select id="xSet">' + T.sets().map(function (s) { return opt(s.id, ex.setId, esc(s.title) + ' (' + setSummary(s) + ')'); }).join('') + '</select></label>' +
      '<div class="row2"><label class="fld"><span>الصف (اختياري)</span><input id="xGrade" maxlength="20" dir="auto" value="' + esc(ex.grade || '') + '" placeholder="مثلًا: الخامس"></label><label class="fld"><span>الشعبة (اختياري)</span><input id="xCls" maxlength="20" dir="auto" value="' + esc(ex.cls || '') + '" placeholder="مثلًا: أ"></label></div>' +
      '<div class="row2"><label class="fld"><span>النوع</span><select id="xMode">' + opt(1, c.isExam ? 1 : 0, 'اختبار (درجة ومحاولات)') + opt(0, c.isExam ? 1 : 0, 'تدريب (أرواح وتكرار)') + '</select></label>' +
      '<label class="fld"><span>' + (ex.game === 'squad' ? 'مدة المباراة' : 'الوقت') + '</span><select id="xTime">' + [[0, ex.game === 'squad' ? '5 دقائق (الافتراضي)' : 'دون وقت محدد'], [120, 'دقيقتان'], [180, '3 دقائق'], [300, '5 دقائق'], [600, '10 دقائق'], [900, '15 دقيقة'], [1200, '20 دقيقة']].map(function (o) { return opt(o[0], c.timeLimit, o[1]); }).join('') + '</select></label>' +
      '<label class="fld"><span>عدد المحاولات</span><select id="xAtt">' + [[1, 'محاولة واحدة'], [2, 'محاولتان'], [3, '3 محاولات'], [0, 'مفتوحة']].map(function (o) { return opt(o[0], c.attempts, o[1]); }).join('') + '</select></label>' +
      '<label class="fld"><span>درجة النجاح</span><select id="xPass">' + [50, 60, 70, 80, 90].map(function (p) { return opt(p, c.pass, N(p) + '٪'); }).join('') + '</select></label>' +
      '<label class="fld"><span>عدد الأسئلة</span><select id="xCount">' + [[0, 'كل الأسئلة'], [10, '10'], [15, '15'], [20, '20'], [30, '30']].map(function (o) { return opt(o[0], c.count, o[1]); }).join('') + '</select></label>' +
      '<label class="fld"><span>السرعة</span><select id="xSpeed">' + ['هادئة جدًا', 'هادئة', 'متوسطة', 'سريعة', 'سريعة جدًا'].map(function (t, i) { return opt(i + 1, c.speed, t); }).join('') + '</select></label>' +
      '<label class="fld"><span>الأرواح (للتدريب)</span><select id="xLives">' + [[0, 'دون خسارة'], [3, '3 أخطاء'], [5, '5 أخطاء'], [8, '8 أخطاء']].map(function (o) { return opt(o[0], c.lives, o[1]); }).join('') + '</select></label></div>' +
      '<h3 class="fhead">فردي أم جماعي؟</h3><div class="ptype" id="xPlay">' +
        '<button type="button" data-p="solo" class="' + (c.groups > 1 ? '' : 'on') + '"><b>فردي</b><span>رابط واحد لجميع الطلاب، والأسئلة نفسها للجميع، ولكل طالب درجته</span></button>' +
        '<button type="button" data-p="group" class="' + (c.groups > 1 ? 'on' : '') + '"><b>جماعي</b><span>تحدد أنت عدد المجموعات، ولكل مجموعة حد أقصى (15 طالبًا)، ويكون الترتيب للمجموعة وللطالب</span></button></div>' +
      '<div class="row2" id="xGroupBox"' + (c.groups > 1 ? '' : ' hidden') + '>' +
      '<label class="fld"><span>عدد المجموعات</span><select id="xGroups">' + [2, 3, 4, 5, 6, 7, 8].map(function (n) { return opt(n, c.groups > 1 ? c.groups : 4, AR.count(n, 'grp')); }).join('') + '</select></label>' +
      '<label class="fld"><span>حد كل مجموعة</span><select id="xGMax">' + [5, 8, 10, 12, 15].map(function (n) { return opt(n, c.groupMax || AFAL.rooms.GROUP_MAX, AR.count(n, 'st')); }).join('') + '</select></label>' +
      '<label class="fld"><span>التوزيع</span><select id="xAssign">' + opt('auto', c.assign || 'auto', 'تلقائي ومتوازن') + opt('pick', c.assign || 'auto', 'يختار الطالب مجموعته') + '</select></label></div>' +
      '<p class="small" id="xGroupHint"' + (c.groups > 1 ? '' : ' hidden') + '>أسماء المجموعات: ' + AFAL.rooms.GROUPS.map(function (g) { return '<b style="color:' + g.color + '">' + g.name + '</b>'; }).join('، ') + '. تُرتَّب المجموعات بمتوسط الإجابات الصحيحة لكل عضو، فلا تُظلم المجموعة الأصغر.</p>' +
      '<div class="set"><span>رتّب الأسئلة والاختيارات عشوائيًا لكل طالب</span><button type="button" class="tgl' + (c.shuffle ? ' on' : '') + '" data-x="shuffle"></button></div>' +
      '<div class="set"><span>يرى الطالب أخطاءه في النهاية</span><button type="button" class="tgl' + (c.review !== false ? ' on' : '') + '" data-x="review"></button></div>' +
      '<div class="set"><span><b>وضع الدمج المبسّط</b>: يستطيع الطالب الذي يحتاج دعمًا اختيار سرعة أهدأ وأسئلة أقل ودون خسارة، داخل الجلسة نفسها، ويظهر ذلك في التقرير</span><button type="button" class="tgl' + (c.inclusion ? ' on' : '') + '" data-x="inclusion"></button></div>' +
      Object.keys(MOD_TEXT).map(function (m) { return '<div class="set"><span>' + UI(MOD_TEXT[m][0]) + ': ' + I18T(MOD_TEXT[m][1]) + '</span><button type="button" class="tgl' + (c.mods[m] ? ' on' : '') + '" data-m="' + m + '"></button></div>'; }).join('') +
      '</div><div class="row" style="margin-top:12px"><button class="btn main" id="xSave">' + (opt2.live ? 'ابدأ الجلسة' : opt2.onSaved ? 'التالي' : 'احفظ') + '</button><button class="btn ghost" id="xNo">إلغاء</button></div>');
    $$('#xGame button').forEach(function (b) { snapshot($('canvas', b), b.getAttribute('data-g'), 95, 240, 150, { t: 8 }); b.onclick = function () { ex.game = b.getAttribute('data-g'); $$('#xGame button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $$('#modalCard [data-x]').forEach(function (b) { b.onclick = function () { b.classList.toggle('on'); }; });
    $$('#modalCard [data-m]').forEach(function (b) { b.onclick = function () { b.classList.toggle('on'); }; });
    $$('#xPlay button').forEach(function (b) { b.onclick = function () { $$('#xPlay button').forEach(function (x) { x.classList.toggle('on', x === b); }); var grp = b.getAttribute('data-p') === 'group'; $('#xGroupBox').hidden = !grp; $('#xGroupHint').hidden = !grp; }; });
    $('#xNo').onclick = closeModal;
    $('#xSave').onclick = function () {
      var title = $('#xTitle').value.trim(); if (!title) { toast('اكتب اسمًا'); return; }
      ex.title = title; ex.setId = $('#xSet').value; if (opt2.live) ex.live = true;
      ex.grade = $('#xGrade').value.trim().slice(0, 20); ex.cls = $('#xCls').value.trim().slice(0, 20);
      ex.cfg = { isExam: $('#xMode').value === '1', timeLimit: +$('#xTime').value, attempts: +$('#xAtt').value, pass: +$('#xPass').value, count: +$('#xCount').value, speed: +$('#xSpeed').value, lives: $('#xMode').value === '1' ? 0 : +$('#xLives').value,
        shuffle: $('[data-x="shuffle"]').classList.contains('on'), review: $('[data-x="review"]').classList.contains('on'), inclusion: $('[data-x="inclusion"]').classList.contains('on'), mods: {},
        groups: 0, groupMax: +$('#xGMax').value, assign: $('#xAssign').value };
      if ($('#xPlay .on').getAttribute('data-p') === 'group') ex.cfg.groups = +$('#xGroups').value;
      $$('#modalCard [data-m]').forEach(function (b) { ex.cfg.mods[b.getAttribute('data-m')] = b.classList.contains('on'); });
      T.saveExam(ex); closeModal(); toast(opt2.live ? 'جارٍ تجهيز الجلسة' : 'حُفظ');
      if (opt2.onSaved) return opt2.onSaved(ex);
      tTab = 'exams'; renderTeacher();
    };
  }
  /* create an exam the way teachers expect (Ahmed: questions first, then the game):
     1 questions (new or an existing bank) -> 2 pick the game (or the plain quick quiz) -> 3 settings -> 4 code / link / QR */
  function startWizard(suggest) {
    var sets = T.sets();
    function step2(set) {
      openModal('<span class="kicker">الخطوة 2 من 4: اختر اللعبة</span><h2>بأي لعبة يُحلّ الاختبار؟</h2>' +
        '<p class="sub">الأسئلة نفسها تصلح لكل الألعاب، وكل لعبة تحوّلها إلى طريقة لعب مختلفة.</p>' +
        '<div class="gpick three" id="wGame">' + EXAM_ORDER.map(function (id) { return '<button type="button" data-g="' + id + '" class="' + (id === (suggest || 'sortfactory') ? 'on' : '') + '"><canvas width="240" height="150"></canvas><b>' + GAMES[id].name + '</b><span class="small">' + GAMES[id].tag + '</span></button>'; }).join('') + '</div>' +
        '<div class="row" style="margin-top:12px"><button class="btn main" id="wNext">التالي</button><button class="btn ghost" id="wBack">رجوع</button></div>');
      $$('#wGame button').forEach(function (b) { snapshot($('canvas', b), b.getAttribute('data-g'), 95, 240, 150, { t: 8 }); b.onclick = function () { $$('#wGame button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      $('#wBack').onclick = function () { startWizard(suggest); };
      $('#wNext').onclick = function () { var g = $('#wGame .on').getAttribute('data-g'); suggest = g; step3(set, g); };
    }
    function step3(set, g) {
      editExam(null, set.id, { game: g, hideGame: true, title: set.title + ' - ' + GAMES[g].name, kicker: 'الخطوة 3 من 4: إعدادات الاختبار · ' + GAMES[g].name,
        onSaved: function (ex) { showCode(ex); $('#modalCard').insertAdjacentHTML('afterbegin', '<span class="kicker">الخطوة 4 من 4: أرسل الرابط لطلابك</span>'); } });
    }
    function newSet() { editSet(null, step2, 'الخطوة 1 من 4: اكتب الأسئلة'); }
    if (!sets.length) return newSet();
    openModal('<span class="kicker">الخطوة 1 من 4: الأسئلة</span><h2>اختبار جديد</h2>' +
      '<p class="sub">اكتب أسئلة جديدة، أو استخدم بنك أسئلة كتبته من قبل. بعدها تختار اللعبة.</p>' +
      '<div class="row" style="margin-bottom:12px"><button class="btn main" id="tgNew">+ اكتب أسئلة جديدة</button></div>' +
      '<div class="list">' + sets.map(function (s) { return '<button class="ecard pickset" data-set="' + s.id + '"><h3>' + esc(s.title) + '</h3><div class="meta"><span>' + setSummary(s) + '</span></div></button>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn ghost" id="tgNo">إلغاء</button></div>');
    $$('#modalCard [data-set]').forEach(function (b) { b.onclick = function () { step2(T.getSet(b.getAttribute('data-set'))); }; });
    $('#tgNew').onclick = newSet; $('#tgNo').onclick = closeModal;
  }
  var repExam = null;
  function grChip(ex, gr) { if (gr == null || gr < 0) return '—'; var c = (AFAL.rooms.GROUPS[gr] || {}).color || '#888'; return '<span class="gchip" style="--gc:' + c + '">' + esc(T.groupLabel(ex, gr)) + '</span>'; }
  function groupTable(ex) {
    var gs = T.groupStats(ex); if (!gs.length) return '';
    return '<h3 style="margin:18px 0 8px;font-size:24px">المجموعات</h3><div class="gcards">' + gs.map(function (x) {
      return '<div class="gcard" style="--gc:' + x.color + '"><div class="rk">' + N(x.rank) + '</div><h4>' + esc(x.name) + '</h4><div class="big">' + N(x.avg) + '٪</div><div class="bar2"><i style="width:' + x.avg + '%"></i></div>' +
        '<div class="meta"><span>' + AR.count(x.n, 'st') + '</span><span>' + AR.count(x.correct, 'ok') + '</span><span>' + AR.count(x.pass, 'pass') + '</span></div><div class="small">' + x.names.map(esc).join('، ') + '</div></div>'; }).join('') + '</div>';
  }
  function renderResults(el) {
    var ex = T.exams();
    if (!ex.length) { el.innerHTML = '<div class="empty">لا توجد اختبارات بعد.</div>'; return; }
    if (!repExam || !T.getExam(repExam)) repExam = ex[0].id;
    var e = T.getExam(repExam), rs = T.results(e.id).slice().sort(function (a, b) { return b.p - a.p; }), qs = T.questionStats(e);
    var hasGr = rs.some(function (r) { return r.gr != null; }), lvN = { r: 0, b: 0, g: 0 }; rs.forEach(function (r) { lvN[levelOf(r.p)]++; });
    var avg = rs.length ? Math.round(rs.reduce(function (a, r) { return a + r.p; }, 0) / rs.length) : 0, passN = rs.filter(function (r) { return r.p >= e.cfg.pass; }).length;
    el.innerHTML = '<div class="form"><label class="fld"><span>الاختبار</span><select id="rEx">' + ex.map(function (x) { return opt(x.id, e.id, esc(x.title)); }).join('') + '</select></label><div class="row" style="margin-top:8px"><button type="button" class="btn wsbtn" id="rWs">ورقة عمل</button></div></div>' +
      '<div class="stats" style="margin-top:12px"><div class="stat"><b>' + N(rs.length) + '</b><span>طالب</span></div><div class="stat"><b>' + N(avg) + '٪</b><span>المتوسط</span></div><div class="stat"><b>' + N(passN) + '</b><span>ناجح</span></div></div>' +
      (rs.length ? '<div class="lvlegend">' + ['r', 'b', 'g'].map(function (k) { return '<span>' + levelChip(k === 'g' ? 90 : k === 'b' ? 60 : 10) + ' ' + LEVEL[k][1] + ' <b>' + N(lvN[k]) + '</b></span>'; }).join('') + '<span class="small mut">أقل من ٥٠٪ · من ٥٠ إلى ٧٩٪ · ٨٠٪ فأكثر</span></div>' : '') +
      groupTable(e) +
      (rs.length ? '<div class="scroll"><table class="tbl"><thead><tr><th></th><th>الاسم</th>' + (hasGr ? '<th>المجموعة</th>' : '') + '<th>الدرجة</th><th>النتيجة</th><th>صحيحة</th><th>الوقت</th><th>محاولة</th><th>التاريخ</th></tr></thead><tbody>' +
        rs.map(function (r) { return '<tr><td>' + levelChip(r.p) + '</td><td>' + esc(r.n) + (r.inc ? ' <span class="incb" title="لعب بالوضع المبسّط">دمج</span>' : '') + '</td>' + (hasGr ? '<td>' + grChip(e, r.gr) + '</td>' : '') + '<td class="n">' + N(r.p) + '٪</td><td class="' + (r.p >= e.cfg.pass ? 'pass">ناجح' : 'fail">راسب') + '</td><td class="n">' + N(r.c) + '/' + N(r.tot) + '</td><td class="n">' + N(Math.floor(r.t / 60)) + ':' + N(('0' + r.t % 60).slice(-2)) + (r.up ? ' ⏱' : '') + '</td><td class="n">' + N(r.a) + '</td><td class="n">' + esc(r.d) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty" style="margin-top:12px">لا توجد نتائج بعد. دع طالبًا يلعب على جهازك، أو الصق رمز نتيجة في الأسفل.</div>') +
      (qs.length ? '<h3 style="margin:18px 0 8px;font-size:24px">الأسئلة من الأصعب للأسهل</h3><div class="scroll"><table class="tbl"><thead><tr><th>السؤال</th><th>النوع</th><th>نسبة الصواب</th><th></th></tr></thead><tbody>' +
        qs.map(function (q) { return '<tr><td>' + esc(q.text) + '</td><td>' + esc(q.type) + '</td><td class="n">' + N(q.pct) + '٪ من ' + N(q.n) + '</td><td><div class="bar2"><i style="width:' + q.pct + '%"></i></div></td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      '<div class="form" style="margin-top:18px"><label class="fld"><span>أضف نتيجة طالب (الصق رمز النتيجة)</span><textarea class="codebox" id="rIn" placeholder="AFR…"></textarea></label></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn sun" id="rAdd">أضف</button>' + (e.hw && AFAL.cloud && AFAL.cloud.online() ? '<button class="btn main" id="rPull">اجلب النتائج الجديدة</button>' : '') + (rs.length ? '<button class="btn" id="rCopy">انسخ التقرير (للصق في Excel)</button>' : '') + '</div>';
    $('#rEx').onchange = function () { repExam = this.value; renderTeacher(); };
    $('#rWs').onclick = function () { openWorksheet(T.getSet(e.setId), e); };
    $('#rAdd').onclick = function () {
      var codes = $('#rIn').value.split(/\s+/).filter(function (x) { return x.indexOf('AFR') === 0; });
      if (!codes.length) { toast('الصق رمز نتيجة يبدأ بـ AFR'); return; }
      var added = 0, wrong = 0, other = 0;
      Promise.all(codes.map(function (c) { return T.readResultCode(c).then(function (rec) { if (!T.getExam(rec.e)) { other++; return; } if (T.addResult(rec)) added++; }, function () { wrong++; }); })).then(function () {
        toast('أُضيف ' + N(added) + (wrong ? ' · ' + N(wrong) + ' رمز تالف' : '') + (other ? ' · ' + N(other) + ' لاختبار غير موجود هنا' : ''));
        renderTeacher();
      });
    };
    if ($('#rCopy')) $('#rCopy').onclick = function () { copy(T.tsv(e), 'نُسخ التقرير، الصقه في Excel أو Google Sheets'); };
    if ($('#rPull')) $('#rPull').onclick = function () {
      $('#rPull').disabled = true;
      AFAL.cloud.homework.results(e.hw).then(function (row) {
        var added = 0; ((row && row.results) || []).forEach(function (x) { var rec = x.answers; if (rec && typeof rec === 'object' && !Array.isArray(rec) && rec.h) { rec.e = e.id; if (T.addResult(rec)) added++; } });
        toast(added ? 'أُضيفت ' + AR.count(added, 'res') : 'لا توجد نتائج جديدة'); renderTeacher();
      }, function () { $('#rPull').disabled = false; toast('تعذّر الاتصال، حاول مرة أخرى'); });
    };
  }

  /* ---------- local multiplayer ---------- */
  var seats = [{ kind: 'human', name: 'لاعب 1' }, { kind: 'human', name: 'لاعب 2' }, { kind: 'off', name: 'لاعب 3' }, { kind: 'off', name: 'لاعب 4' }];
  var bigBattle = false;
  var difficulty = 2, mGame = 'sortfactory', DIFF = ['سهل', 'عادي', 'متوسط', 'صعب', 'خبير'];
  function renderSeats() {
    var mg = $('#mgame'); mg.innerHTML = '';
    ORDER.filter(function (id) { return !SOLO_ONLY[id]; }).forEach(function (id) { var b = D.createElement('button'); b.textContent = GAMES[id].name; if (id === mGame) b.className = 'on'; b.onclick = function () { mGame = id; renderSeats(); }; mg.appendChild(b); });
    var el = $('#seats'); el.innerHTML = '';
    seats.forEach(function (s, i) {
      var ks = AFAL.SortFactory.KEYSETS.p[i], d = D.createElement('div'); d.className = 'seat'; d.style.setProperty('--c', SEAT_COLORS[i]);
      d.innerHTML = '<div class="lz" style="font-size:20px">مقعد ' + N(i + 1) + '</div><input aria-label="اسم اللاعب" maxlength="14" value="' + esc(s.name) + '"' + (s.kind === 'off' ? ' disabled' : '') + '>' +
        '<div class="seg">' + [['human', 'لاعب'], ['bot', 'روبوت'], ['off', 'فارغ']].map(function (k) { return '<button data-k="' + k[0] + '" class="' + (s.kind === k[0] ? 'on' : '') + '">' + k[1] + '</button>'; }).join('') + '</div>' +
        '<div class="keys">' + (s.kind === 'human' && GAMES[mGame].kit.SEAT_KEYS ? GAMES[mGame].kit.SEAT_KEYS(i) : s.kind === 'human' ? 'أزرار لوحة المفاتيح: ' + ks.labels.join(' ') + (mGame === 'sortfactory' ? ' · «لا ينتمي» ' + ks.rejectLabel : '') : s.kind === 'bot' ? 'يلعب الروبوت بمستوى «' + DIFF[difficulty - 1] + '»' : 'هذا المقعد لن يلعب') + '</div>';
      $('input', d).addEventListener('input', function (e) { s.name = e.target.value || ('لاعب ' + N(i + 1)); });
      $$('.seg button', d).forEach(function (b) { b.addEventListener('click', function () { s.kind = b.getAttribute('data-k'); AFAL.audio.click(); renderSeats(); }); });
      el.appendChild(d);
    });
    var sr = $('#sizeRow'); if (sr) { sr.hidden = mGame !== 'squad'; var bs = $('#bsize'); bs.innerHTML = '';
      [[false, 'فرق صغيرة'], [true, 'معركة الصف: 50 لاعبًا']].forEach(function (o) { var b = D.createElement('button'); b.textContent = o[1]; if (!!bigBattle === o[0]) b.className = 'on'; b.onclick = function () { bigBattle = o[0]; renderSeats(); }; bs.appendChild(b); }); }
    var df = $('#diff'); df.innerHTML = '';
    DIFF.forEach(function (t, i) { var b = D.createElement('button'); b.textContent = t; if (difficulty === i + 1) b.className = 'on'; b.onclick = function () { difficulty = i + 1; renderSeats(); }; df.appendChild(b); });
  }
  $('#startMulti').addEventListener('click', function () {
    var players = [];
    seats.forEach(function (s, i) { if (s.kind !== 'off') players.push({ seat: players.length, name: s.name, color: SEAT_COLORS[i], bot: s.kind === 'bot' ? difficulty : 0, keyset: i }); });
    if (players.length < 2) { toast('يلزم مقعدان على الأقل (لاعب أو روبوت)'); return; }
    if (!players.some(function (p) { return !p.bot; })) { toast('يجب أن يكون لاعب واحد على الأقل إنسانًا'); return; }
    lastLocal = { players: players, difficulty: difficulty, game: mGame, big: mGame === 'squad' && bigBattle }; startLocal(lastLocal);
  });
  function startLocal(cfg) {
    var G = GAMES[cfg.game]; lastLocal = cfg;   // the end-of-match card and «مباراة أخرى» use it, whoever started the match
    closeModal(); stopAttract(); show('game'); $('#game').classList.add('multi');
    if (current) current.destroy();
    var seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, L = AFAL.levels.match(cfg.game, cfg.difficulty, seed);
    if (G.kit && G.kit.prepare) G.kit.prepare(L);
    current = new G.Game($('#cv'), { mode: 'local', level: L, gameId: cfg.game, players: cfg.players.map(function (p) { return Object.assign({}, p); }), keysets: cfg.players.map(function (p) { return p.keyset; }), big: !!cfg.big, onEnd: localEnd, onPause: pauseMenu });
    current.start();
  }
  function localEnd(r) {
    var rows = r.rank.map(function (x, i) { return '<div class="pod" style="--c:' + x.p.color + '"><span class="n">' + N(i + 1) + '</span><span class="nm">' + esc(x.p.name) + (x.p.bot ? ' (روبوت)' : '') + '</span><span class="sc">' + N(x.done) + ' صحيحة · ' + AR.count(x.score, 'pt') + '<br>' + (x.won ? 'أنهى' : x.lost ? 'خسر' : 'توقّف') + ' · ' + N(x.mistakes) + ' خطأ</span></div>'; }).join('');
    openModal('<span class="kicker">مباراة محلية · ' + GAMES[lastLocal.game].name + '</span><h2>' + esc(r.rank[0].p.name) + ' فاز!</h2><div class="podium">' + rows + '</div><div class="row"><button class="btn main" id="lAgain">مباراة أخرى</button><button class="btn ghost" id="lBack">رجوع</button></div>');
    $('#lAgain').onclick = function () { startLocal(lastLocal); };
    $('#lBack').onclick = function () { quitGame(); go('multi'); };
  }

  /* ---------- shop ---------- */
  var SHOP = [
    { id: 'freeze', kind: 'consumable', price: 40, qty: 1, name: 'تجميد / عاصفة', desc: 'يوقف السير أو الجعارين 4 ثوانٍ. المفتاح F.' },
    { id: 'valve', kind: 'consumable', price: 40, qty: 1, name: 'صمام / إصلاح', desc: 'يخفض الضغط أو يرمّم السور إلى النصف تقريبًا. المفتاح V.' },
    { id: 'belt-classic', kind: 'skin', slot: 'belt', price: 0, name: 'السير الكلاسيك', desc: 'السير الأصلي للمصنع.' },
    { id: 'belt-neon', kind: 'skin', slot: 'belt', price: 300, name: 'سير النيون', desc: 'حواف مضيئة بالأخضر.' },
    { id: 'belt-gold', kind: 'skin', slot: 'belt', price: 800, name: 'السير الذهبي', desc: 'لمن اجتاز مراحل كثيرة.' }
  ];
  function renderShop() {
    var el = $('#shopList'); el.innerHTML = '';
    SHOP.forEach(function (it) {
      var d = D.createElement('div'); d.className = 'item';
      var owned = it.kind === 'skin' && save.owned[it.id], eq = it.kind === 'skin' && save.equipped.belt === it.id;
      var label = it.kind === 'consumable' ? 'اشترِ · ' + N(it.price) : eq ? 'مستخدم' : owned ? 'استخدمه' : 'اشترِ · ' + N(it.price);
      d.innerHTML = '<canvas width="230" height="120"></canvas><div class="ii"><h3>' + it.name + '</h3><p>' + it.desc + (it.kind === 'consumable' ? ' لديك: ' + N(save.inventory[it.id] || 0) : '') + '</p><button class="btn sun" ' + (eq ? 'disabled' : '') + '>' + label + '</button></div>';
      el.appendChild(d);
      snapshot($('canvas', d), it.id === 'valve' ? 'oasis' : 'sortfactory', it.kind === 'skin' ? 120 : 60, 230, 120, { skin: it.kind === 'skin' ? it.id : null, t: 8 });
      $('button', d).onclick = function () {
        if (AFAL.economy.buy(it)) { AFAL.audio.golden(); toast(it.kind === 'skin' ? 'تم تغيير السير' : 'أُضيف إلى مخزونك'); renderShop(); }
        else { AFAL.audio.wrong(); toast('العملات غير كافية، العب مراحل أكثر'); }
      };
    });
  }

  /* ---------- settings ---------- */
  function renderSettings() {
    $$('[data-set]').forEach(function (b) { var k = b.getAttribute('data-set'); b.classList.toggle('on', !!save.settings[k]); b.setAttribute('aria-pressed', !!save.settings[k]); });
    var st = save.stats, acc = st.sorted ? Math.round(st.correct / st.sorted * 100) : 0;
    $('#statsLine').textContent = N(st.played) + ' جولة · ' + N(st.correct) + ' إجابة صحيحة · دقة ' + N(acc) + '٪';
    $('#ver').textContent = AFAL.version;
  }
  $$('[data-set]').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-set'); save.settings[k] = !save.settings[k]; AFAL.save.write(); renderSettings(); AFAL.audio.click(); }); });
  $('#resetBtn').addEventListener('click', function () {
    openModal('<h2>هل تريد حذف تقدّمك؟</h2><p class="sub">ستُحذف النجوم والعملات والمراحل، وبنوك الأسئلة والاختبارات والنتائج على هذا الجهاز. لا يمكن التراجع.</p><div class="row"><button class="btn" id="rsYes" style="background:#FF3B5C">احذف</button><button class="btn ghost" id="rsNo">لا</button></div>');
    $('#rsYes').onclick = function () { AFAL.save.reset(); save = AFAL.save.data; T.sets(); closeModal(); renderSettings(); refreshPills(); toast('حُذف'); };
    $('#rsNo').onclick = closeModal;
  });
  D.addEventListener('visibilitychange', function () { if (D.hidden && current && !current.over && !current.paused) pauseMenu(); });

  /* ---------- class room: individual (one shared code) or group exam (N groups, limit per group) ----------
     Runs on AFAL.rooms.MemoryHub inside this page until the room server exists: the room logic is the real
     server logic, but other devices cannot reach it yet. Simulated students are clearly labelled. */
  var room = { hub: null, host: null, ex: null, payload: null, sims: [], me: null, sel: null, lastProg: 0 };
  var SIM_NAMES = ['مريم', 'يوسف', 'سلمى', 'عمر', 'ليلى', 'آدم', 'نور', 'حمزة', 'جنى', 'كريم', 'هنا', 'زياد', 'فرح', 'مالك', 'تيم', 'رنا', 'سيف', 'ملك', 'ياسين', 'لارا', 'علي', 'جودي', 'مازن', 'تالا', 'أنس', 'ريم', 'بلال', 'دانة', 'فارس', 'لمى', 'هادي', 'سارة', 'نادر', 'روان', 'خالد', 'مها', 'طارق', 'عائشة', 'باسل', 'شهد', 'رامي', 'غنى', 'إياد', 'نوران', 'معاذ', 'لين', 'أمير', 'حلا', 'وليد', 'جميلة', 'سامي', 'رهف', 'ماجد', 'بسمة', 'رائد', 'دعاء', 'منصور', 'هبة', 'فهد', 'وعد'];
  function closeRoom() {
    room.sims.forEach(function (s) { clearTimeout(s.timer); s.c.close(); });
    if (room.me) room.me.close(); if (room.host) room.host.close();
    room = { hub: null, host: null, ex: null, payload: null, sims: [], me: null, sel: null, lastProg: 0, remote: false, cross: false };
    $('#teamBoard').hidden = true;
  }
  function openRoom(ex) {
    if (!T.getSet(ex.setId)) return toast('حُذف بنك الأسئلة الخاص به');
    closeRoom();
    var c = ex.cfg; room.ex = ex; room.payload = T.payload(ex); room.hub = AFAL.live.hub(); room.cross = AFAL.live.crossDevice();
    room.host = new AFAL.rooms.RoomClient(room.hub);
    room.host.on('*', function (m) {
      if (m.op === 'result' && m.rec) { m.rec.rm = room.host.room && room.host.room.code; T.addResult(m.rec); }
      if (m.op === 'error') toast(AFAL.rooms.ERRORS[m.reason] || 'غير مسموح');
      if ($('#room').classList.contains('on')) renderRoom();
      if (m.op === 'board' || m.op === 'done') renderBoardOverlay();
    });
    room.host.send({ op: 'create', game: ex.game, exam: ex.id, groups: c.groups > 1 ? c.groups : 0, groupMax: c.groupMax || AFAL.rooms.GROUP_MAX, assign: c.assign || 'auto', payload: room.payload });
    go('room');
  }
  function roomLevel(seed) { return T.level(room.payload.g, room.payload, seed); }
  /* a simulated student: joins like a real client, answers at a human pace, sends progress + result */
  function addSim(name) {
    var r = room.host.room, s = { name: name, c: new AFAL.rooms.RoomClient(room.hub), timer: 0 }, rng = new AFAL.RNG(AFAL.hash(name + Date.now()));
    s.acc = 0.45 + rng.next() * 0.5; s.pace = 1.6 + rng.next() * 2.4;
    var pick = r.groups && r.assign === 'pick' ? rng.int(0, r.groups - 1) : -1;
    s.c.on('error', function (m) { if (m.reason === 'group-full' && r.groups) { for (var g = 0; g < r.groups; g++) if (r.groupList[g].n < r.groupMax) { s.c.send({ op: 'join', code: r.code, name: name, group: g }); return; } } s.failed = m.reason; });
    s.c.on('start', function (m) {
      var L = roomLevel(m.seed), qs = []; L.segments.forEach(function (sg) { (sg.queue || []).forEach(function (it) { qs.push(it.text); }); });
      var i = 0, c = 0, ans = [], t0 = Date.now();
      (function step() {
        s.timer = setTimeout(function () {
          if (!room.host) return;
          var ok = rng.next() < s.acc; ans.push({ q: qs[i], ok: ok }); if (ok) c++; i++;
          s.c.send({ op: 'progress', n: i, of: qs.length, c: c, s: c * 10 });
          if (i < qs.length) step();
          else { var res = { pct: Math.round(c / qs.length * 100), correct: c, total: qs.length, seconds: Math.round((Date.now() - t0) / 1000), answers: ans }; s.c.send({ op: 'result', rec: T.makeResult(room.payload, name, res, 1, s.c.group) }); }
        }, (s.pace * (0.6 + rng.next() * 0.8)) * 1000);
      })();
    });
    s.c.send({ op: 'join', code: r.code, name: name, group: pick });
    room.sims.push(s);
  }
  function joinMe(name, group) {
    if (room.me) return;
    var me = room.me = new AFAL.rooms.RoomClient(room.hub);
    me.on('error', function (m) { $('#rmMsg').textContent = AFAL.rooms.ERRORS[m.reason] || m.reason; me.close(); room.me = null; });
    me.on('joined', function () { save.student.lastName = name; AFAL.save.write(); renderRoom(); });
    me.on('start', function (m) {
      curRound = { payload: room.payload, name: name, attempt: 1, preview: false, group: me.group, room: me };
      startSolo(room.payload.g, roomLevel(m.seed)); renderBoardOverlay();
    });
    me.send({ op: 'join', code: room.host.room.code, name: name, group: group });
  }
  function roomProgress(ln) {
    if (!curRound || !curRound.room) return; var now = Date.now(); if (now - room.lastProg < 400) return; room.lastProg = now;
    var pr = ln.progress(); curRound.room.send({ op: 'progress', n: pr.n, of: pr.of, c: ln.correct, s: ln.score });
  }
  function renderBoardOverlay() {
    var el = $('#teamBoard'), me = room.me, b = (room.host && room.host.board) || (me && me.board);
    if (!curRound || !curRound.room || !b || !$('#game').classList.contains('on')) { el.hidden = true; return; }
    el.hidden = false; var html = '';
    if (b.teams.length) {
      html = '<h4>ترتيب المجموعات</h4>' + b.teams.map(function (t) { var top = b.teams[0].avg || 1; return '<div class="trow' + (t.g === me.group ? ' me' : '') + '" style="--gc:' + t.color + '"><b>' + N(t.rank) + '</b><span>' + esc(t.name) + '</span><i style="width:' + Math.round(t.avg / top * 100) + '%"></i><em>' + N(t.c) + '</em></div>'; }).join('');
    } else {
      var rank = b.players.findIndex(function (p) { return p.seat === me.seat; }) + 1;
      html = '<h4>ترتيبك ' + N(rank) + ' من ' + N(b.players.length) + '</h4>' + b.players.slice(0, 5).map(function (p, i) { return '<div class="trow' + (p.seat === me.seat ? ' me' : '') + '"><b>' + N(i + 1) + '</b><span>' + esc(p.name) + '</span><em>' + N(p.c) + '</em></div>'; }).join('');
    }
    el.innerHTML = html;
  }
  function renderRoom() {
    var el = $('#rmBody'); if (room.remote) return renderStudentRoom(el); if (!room.host || !room.host.room) { el.innerHTML = ''; return; }
    var r = room.host.room, b = room.host.board, ex = room.ex, grp = r.groups > 0;
    $('#rmTitle').textContent = ex.title;
    var head = sbadge() + '<div class="rmhead"><div><span class="kicker">' + (grp ? 'اختبار جماعي، ' + AR.count(r.groups, 'grp') + '، حد كل مجموعة ' + N(r.groupMax) : 'اختبار فردي · رابط واحد للجميع والأسئلة نفسها') + ' · ' + GAMES[ex.game].name + '</span>' +
      '<div class="rmcode" id="rmCode">' + r.code + '</div><div class="small">رمز الغرفة · <span dir="ltr">' + esc(roomLink(r.code)) + '</span></div></div><canvas id="rmQR" class="rmqr" aria-label="QR"></canvas><div class="rmcount"><b>' + N(r.count) + '</b><span>من ' + N(r.max) + '</span></div></div>';
    if (r.state === 'lobby') {
      var people = function (list) { return list.map(function (p) { return '<button class="pchip' + (room.sel === p.seat ? ' sel' : '') + (room.me && room.me.seat === p.seat ? ' me' : '') + '" data-seat="' + p.seat + '">' + esc(p.name) + '</button>'; }).join(''); };
      var body = grp ? '<div class="gcols">' + r.groupList.map(function (gg) { var full = gg.n >= r.groupMax; return '<div class="gcol' + (full ? ' full' : '') + '" data-col="' + gg.g + '" style="--gc:' + gg.color + '"><h4>' + esc(gg.name) + ' <small>' + N(gg.n) + '/' + N(r.groupMax) + (full ? ' · مكتملة' : '') + '</small></h4><div class="plist">' + people(r.players.filter(function (p) { return p.group === gg.g; })) + '</div></div>'; }).join('') + '</div>' +
        '<p class="small">لنقل طالب: انقر اسمه ثم انقر المجموعة. المجموعة المكتملة لا تقبل أحدًا إضافيًا.</p>'
        : '<div class="plist wide">' + (r.players.length ? people(r.players) : '<div class="empty">في انتظار الطلاب…</div>') + '</div>';
      var meBox = room.me ? '<div class="hint">دخلت طالبًا باسم «' + esc(save.student.lastName || '') + '»' + (room.me.group >= 0 ? ' في مجموعة «' + esc(AFAL.rooms.groupName(room.me.group)) + '»' : '') + '.</div>' :
        '<div class="form"><div class="row2"><label class="fld"><span>العب أنت أيضًا من هذا الجهاز (اسم الطالب)</span><input id="rmName" maxlength="30" value="' + esc(save.student.lastName || '') + '"></label>' +
        (grp && r.assign === 'pick' ? '<label class="fld"><span>المجموعة</span><select id="rmGroup">' + r.groupList.map(function (gg) { return opt(gg.g, -1, esc(gg.name) + (gg.n >= r.groupMax ? ' (مكتملة)' : '')); }).join('') + '</select></label>' : '') +
        '<div class="fld"><span>&nbsp;</span><button class="btn" id="rmJoin">ادخل</button></div></div><p class="small" id="rmMsg"></p></div>';
      el.innerHTML = head + '<div class="hint">' + (room.cross ? 'يدخل الطلاب من أجهزتهم: يمسحون رمز QR، أو يكتبون الرمز في خانة «لديك رمز؟» في الصفحة الرئيسية. ابدأ الجلسة عندما يكتمل الطلاب.' : 'الجلسة تعمل على هذا الجهاز. ليدخل الطلاب من أجهزتهم يلزم ربط الموقع بالخادم (config.js)، وإلى ذلك الحين أرسل إليهم «رابط الواجب»، أو جرّب الجلسة بلاعبين آليين.') + '</div>' + body + meBox +
        '<div class="row" style="margin-top:14px">' + (r.count < r.max ? (room.cross ? '' : '<button class="btn" id="rmSim">أضف ' + N(Math.min(14, r.max - r.count)) + ' لاعبين آليين</button>' + (grp ? '<button class="btn" id="rmFill">املأ المجموعات بلاعبين آليين</button>' : '')) : '<span class="small">اكتملت الجلسة (' + N(r.max) + ').</span>') + '<button class="btn main" id="rmStart"' + (r.count ? '' : ' disabled') + '>ابدأ الجلسة</button></div>';
      drawQR($('#rmQR'), roomLink(r.code), 150);
      $$('#rmBody [data-seat]').forEach(function (bt) { bt.onclick = function () { var s = +bt.getAttribute('data-seat'); room.sel = room.sel === s ? null : s; renderRoom(); }; });
      $$('#rmBody [data-col]').forEach(function (col) { col.onclick = function (e) { if (room.sel == null || e.target.closest('[data-seat]')) return; room.host.send({ op: 'move', seat: room.sel, group: +col.getAttribute('data-col') }); room.sel = null; renderRoom(); }; });
      var used = {}; r.players.forEach(function (p) { used[p.name] = 1; });
      var freeNames = function (n) { var out = [], k = 0; while (out.length < n && k < 400) { var nm = SIM_NAMES[k % SIM_NAMES.length] + (k >= SIM_NAMES.length ? ' ' + N(Math.floor(k / SIM_NAMES.length) + 1) : ''); if (!used[nm]) { out.push(nm); used[nm] = 1; } k++; } return out; };
      if ($('#rmSim')) $('#rmSim').onclick = function () { freeNames(Math.min(14, r.max - r.count)).forEach(addSim); renderRoom(); };
      if ($('#rmFill')) $('#rmFill').onclick = function () { freeNames(r.max - r.count).forEach(addSim); renderRoom(); };
      if ($('#rmJoin')) $('#rmJoin').onclick = function () { var nm = $('#rmName').value.trim(); if (nm.length < 2) { $('#rmMsg').textContent = 'اكتب الاسم'; return; } joinMe(nm, $('#rmGroup') ? +$('#rmGroup').value : -1); };
      $('#rmStart').onclick = function () { room.host.send({ op: 'start', seed: (Date.now() ^ AFAL.hash(ex.id)) >>> 0 }); };
      return;
    }
    // live / finished board
    var teams = b && b.teams.length ? '<div class="gcards">' + b.teams.map(function (t) { return '<div class="gcard" style="--gc:' + t.color + '"><div class="rk">' + N(t.rank) + '</div><h4>' + esc(t.name) + '</h4><div class="big">' + N(t.c) + ' <small>صحيحة</small></div><div class="bar2"><i style="width:' + t.pct + '%"></i></div><div class="meta"><span>' + AR.count(t.members, 'st') + '</span><span>دقة ' + N(t.pct) + '٪</span><span>خلّص ' + N(t.done) + '</span></div></div>'; }).join('') + '</div>' : '';
    var rows = b ? b.players.map(function (p, i) { return '<tr><td class="n">' + N(i + 1) + '</td><td>' + esc(p.name) + '</td>' + (grp ? '<td>' + grChip(ex, p.group) + '</td>' : '') + '<td class="n">' + N(p.n) + '/' + N(p.of || 0) + '</td><td class="n">' + N(p.c) + '</td><td class="n">' + N(p.pct) + '٪</td><td>' + (p.done ? '✔ أنهى' : p.online ? 'يلعب' : 'انقطع') + '</td></tr>'; }).join('') : '';
    var fin = r.state === 'done';
    el.innerHTML = head + (fin ? '<div class="hint ok">انتهى الاختبار، وسُجّلت جميع النتائج في التقرير.</div>' : '<div class="hint">الاختبار جارٍ… تتحدّث اللوحة مع كل إجابة.</div>') + teams +
      '<div class="scroll"><table class="tbl"><thead><tr><th>#</th><th>الطالب</th>' + (grp ? '<th>المجموعة</th>' : '') + '<th>أجاب</th><th>صحيحة</th><th>الدقة</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="row" style="margin-top:14px">' + (room.me && curRound && curRound.room && current ? '<button class="btn main" id="rmBackPlay">عُد إلى اللعب</button>' : '') + '<button class="btn sun" id="rmReport">افتح التقرير</button></div>';
    if ($('#rmBackPlay')) $('#rmBackPlay').onclick = function () { show('game'); };
    if ($('#rmQR')) drawQR($('#rmQR'), roomLink(r.code), 150);   // keep the QR visible while the exam runs
    $('#rmReport').onclick = function () { tTab = 'results'; repExam = ex.id; go('teacher'); };
  }
  $('#rmBack').addEventListener('click', function () { if (room.remote) { closeRoom(); go('home'); return; } var live = room.host && room.host.room && room.host.room.state === 'play'; if (live) { confirmBox('هل تريد إغلاق الغرفة؟', 'لن تُسجَّل نتائج الطلاب الذين ما زالوا يلعبون.', function () { closeRoom(); go('teacher'); }); return; } closeRoom(); go('teacher'); });

  /* ---------- a student joins a live session from their own device (code / QR / link #r=) ---------- */
  function joinLive(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var ses = Auth.session(), name = (ses && ses.role === 'student' && ses.name) || (save.student && save.student.lastName) || '';
    if (!AFAL.live.crossDevice()) { openModal('<h2>جلسة ' + esc(code) + '</h2><p class="sub">تعذّر الاتصال بالجلسات المباشرة الآن. اطلب من المعلّم «رابط الواجب» ليعمل على جهازك.</p><div class="row"><button class="btn main" id="rmOk">حسنًا</button></div>'); $('#rmOk').onclick = closeModal; return; }
    openModal('<span class="kicker">جلسة مباشرة</span><h2 dir="ltr">' + esc(code) + '</h2><div class="form"><label class="fld"><span>اسمك كما يراه المعلّم</span><input id="lvName" maxlength="30" value="' + esc(name) + '" autocomplete="name"></label></div><p class="small" id="lvMsg"></p><div class="row"><button class="btn main" id="lvGo">ادخل</button><button class="btn ghost" id="lvNo">رجوع</button></div>');
    $('#lvNo').onclick = closeModal;
    $('#lvGo').onclick = function () {
      var nm = $('#lvName').value.trim(); if (nm.length < 2) { $('#lvMsg').textContent = 'اكتب اسمك أولًا'; return; }
      $('#lvGo').disabled = true; $('#lvMsg').textContent = 'جارٍ الدخول…'; room.inc = false;
      closeRoom(); room.remote = true; room.cross = true; room.hub = AFAL.live.hub();
      var me = room.me = new AFAL.rooms.RoomClient(room.hub);
      me.on('error', function (m) {
        var msg = AFAL.rooms.ERRORS[m.reason] || 'تعذّر الدخول';
        if ($('#lvMsg')) { $('#lvMsg').textContent = msg; $('#lvGo').disabled = false; }
        else toast(msg);
        if (m.reason !== 'ended') { me.close(); room.me = null; }
        if ($('#room').classList.contains('on')) renderRoom();
      });
      me.on('joined', function (m) { if (m.payload) room.payload = m.payload; save.student.lastName = nm; AFAL.save.write(); room.myName = nm; closeModal(); go('room'); });
      me.on('room', function () { if ($('#room').classList.contains('on')) renderRoom(); });
      me.on('start', function (m) {
        if (!room.payload) { toast('لم تصل الأسئلة، اخرج وادخل من جديد'); return; }
        var pl = withInclusion(room.payload, room.inc); curRound = { payload: pl, name: nm, attempt: 1, preview: false, group: me.group, room: me };
        startSolo(pl.g, T.level(pl.g, pl, m.seed)); renderBoardOverlay();
      });
      me.on('board', renderBoardOverlay); me.on('done', function () { renderBoardOverlay(); if ($('#room').classList.contains('on')) renderRoom(); });
      me.send({ op: 'join', code: code, name: nm });
    };
    setTimeout(function () { var f = $('#lvName'); if (f) f.focus(); }, 50);
  }
  function renderStudentRoom(el) {
    var me = room.me, r = me && me.room;
    $('#rmTitle').textContent = room.payload ? room.payload.t : 'الجلسة';
    if (!me || !r) { el.innerHTML = '<div class="empty">انتهت الجلسة.</div><div class="row"><button class="btn main" id="rmHome">الرئيسية</button></div>'; $('#rmHome').onclick = function () { closeRoom(); go('home'); }; return; }
    var G = room.payload && GAMES[room.payload.g];
    var gname = me.group >= 0 ? AFAL.rooms.groupName(me.group, r.names) : '';
    var b = me.board, rank = b ? b.players.findIndex(function (p) { return p.seat === me.seat; }) + 1 : 0;
    el.innerHTML = '<div class="rmhead"><div><span class="kicker">' + (G ? G.name : '') + '</span><div class="rmcode">' + esc(r.code) + '</div><div class="small">دخلت باسم «' + esc(room.myName || '') + '»' + (gname ? ' في مجموعة «' + esc(gname) + '»' : '') + '</div></div><div class="rmcount"><b>' + N(r.count) + '</b><span>طالبًا</span></div></div>' +
      (r.state === 'lobby' ? '<div class="hint wait"><b>أنت في الجلسة.</b> انتظر حتى يبدأ المعلّم، وستبدأ اللعبة على جهازك تلقائيًا.</div>' + (room.payload && room.payload.cfg && room.payload.cfg.inclusion ? '<div class="set"><span><b>الوضع المبسّط</b>: سرعة أهدأ وأسئلة أقل ودون خسارة</span><button type="button" class="tgl' + (room.inc ? ' on' : '') + '" id="rmInc"></button></div>' : '') :
       r.state === 'done' ? '<div class="hint ok">انتهت الجلسة. ترتيبك ' + N(rank) + ' من ' + N(b ? b.players.length : r.count) + '.</div>' :
       '<div class="hint">الجلسة جارية' + (rank ? '، وترتيبك الآن ' + N(rank) : '') + '.</div>') +
      '<div class="row" style="margin-top:14px">' + (curRound && curRound.room && current ? '<button class="btn main" id="rmBackPlay">عُد إلى اللعب</button>' : '') + '<button class="btn ghost" id="rmLeave">اخرج من الجلسة</button></div>';
    if ($('#rmBackPlay')) $('#rmBackPlay').onclick = function () { show('game'); };
    if ($('#rmInc')) $('#rmInc').onclick = function () { room.inc = !room.inc; renderRoom(); };
    $('#rmLeave').onclick = function () { closeRoom(); go('home'); };
  }

  /* a link / QR opens the exam straight away: #x=<exam code> (homework, questions inside the link) ; #r=<live session code> */
  function openFromLink() {
    var h = location.hash || '', m = /[#&]x=([A-Za-z0-9_\-]+)/.exec(h), rm = /[#&]r=([A-Z0-9]{4,8})/i.exec(h);
    if (m) { var hw = /[#&]h=([A-Z0-9]{4,10})/i.exec(h); openExamCode(m[1], hw ? hw[1].toUpperCase() : null); return; }
    if (rm) { if (!Auth.session()) Auth.guest('student', ''); applyRole(); joinLive(rm[1]); }
  }
  g.addEventListener('hashchange', openFromLink);

  /* language switcher (engine/i18n.js does the translating) */
  function initLang() {
    var I = AFAL.i18n, list = I.list(), sel = $('#langSel'), btn = $('#langBtn');
    sel.innerHTML = list.map(function (L) { return '<option value="' + L.code + '"' + (L.code === I.lang ? ' selected' : '') + '>' + L.name + '</option>'; }).join('');
    sel.onchange = function () { I.set(sel.value); };
    var other = list.filter(function (L) { return L.code !== I.lang; })[0];
    btn.textContent = other ? other.name : '';   // shows the language you switch TO, in its own name (English / العربية)
    btn.title = other ? other.name : '';
    btn.onclick = function () { if (list.length > 2) { go('settings'); return; } if (other) I.set(other.code); };
    ['#roleLang', '#scLang', '#paLang', '#teLang'].forEach(function (id) {   // the role, school and parent screens have their own switch
      var rb = $(id); if (rb) { rb.textContent = btn.textContent; rb.title = btn.title; rb.onclick = function () { if (other) I.set(other.code); }; }
    });
  }

  /* ---------- school page and parent page (engine/school.js) ----------
     School: adds its teachers by their work e-mails (linked automatically at their Google sign-in), sees their
     sessions and results by grade/class with the three levels, keeps a shared question bank, writes student records
     with the parent's e-mail, and sets its name and logo. Parent: sees only the children whose record carries the
     parent's e-mail. A teacher linked to a school sees the school's logo on the teacher room, sessions and reports. */
  var SC = AFAL.school, schoolInfo = null, sc = { tab: 'teachers', ov: null, bank: null, f: {}, open: {} };
  function sbadge(info) {
    info = info || schoolInfo; if (!info || !info.name) return '';
    return '<div class="sbadge">' + (info.logo ? '<img src="' + esc(info.logo) + '" alt="">' : '') + '<bdi>' + esc(info.name) + '</bdi></div>';
  }
  function gameName(id) { return GAMES[id] ? GAMES[id].name : (id ? esc(id) : '—'); }
  function scErr(e) { return e && e.code === 'offline' ? 'هذه الصفحة تحتاج إلى الاتصال بالخادم. تحقّق من الإنترنت ثم حدّث الصفحة.' : 'تعذّر الاتصال، حاول مرة أخرى'; }
  function scOnline() { return !!(SC && SC.online()); }
  function lvLegend(counts) {
    return '<div class="lvlegend">' + ['r', 'b', 'g'].map(function (k) { return '<span>' + levelChip(k === 'g' ? 90 : k === 'b' ? 60 : 10) + ' ' + LEVEL[k][1] + (counts ? ' <b>' + N(counts[k]) + '</b>' : '') + '</span>'; }).join('') + '<span class="small mut">أقل من ٥٠٪ · من ٥٠ إلى ٧٩٪ · ٨٠٪ فأكثر</span></div>';
  }
  function fieldBit(label, val) { return val ? '<span><i>' + label + '</i> <bdi>' + esc(val) + '</bdi></span>' : ''; }
  /* a teacher linked to a school: name + logo for the teacher room, sessions and reports */
  function loadTeacherSchool() {
    var s = Auth.session(); if (!s || !s.cloud || s.role !== 'teacher' || !scOnline()) return;
    SC.linkMe().then(function (x) {
      schoolInfo = x && x.school_id ? { id: x.school_id, name: x.school_name, logo: x.logo } : null;
      if ($('#teacher').classList.contains('on')) renderTeacher();
    }, function () {});
  }
  function openTeacher() { stopAttract(); quitGame(); closeModal(); show('teacher'); pageBar('#te'); renderTeacher(); loadTeacherSchool(); }
  function pageBar(sel) {
    var s = Auth.session(), b = $(sel + 'Acc'); if (b) { b.textContent = s ? (s.name || ROLE_AR[s.role] || '') : ''; b.onclick = accountMenu; }
  }

  /* ----- school ----- */
  function openSchool() { stopAttract(); quitGame(); closeModal(); show('school'); pageBar('#sc'); loadSchool(); }
  function renderSchoolBar() { $('#scBrand').innerHTML = sbadge() || '<b class="ptitle">صفحة المدرسة</b>'; }
  function loadSchool() {
    var el = $('#spanel'); renderSchoolBar(); $('#scTabs').hidden = true;
    if (!scOnline()) { el.innerHTML = '<div class="empty">' + scErr({ code: 'offline' }) + '</div>'; return; }
    el.innerHTML = '<div class="empty">جارٍ التحميل…</div>';
    SC.mine().then(function (m) {
      if (!m || !m.owner) return schoolSetup();
      schoolInfo = { id: m.id, name: m.name, logo: m.logo }; renderSchoolBar();
      return Promise.all([SC.overview(), SC.bank(m.id)]).then(function (a) { sc.ov = a[0]; sc.bank = a[1] || []; renderSchool(); });
    }).then(null, function (e) {
      el.innerHTML = '<div class="empty">' + scErr(e) + '</div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="scRetry">حاول مرة أخرى</button></div>';
      $('#scRetry').onclick = loadSchool;
    });
  }
  function schoolSetup() {
    $('#spanel').innerHTML = '<div class="pcard setup"><h2>أهلًا بك في صفحة المدرسة</h2><p class="sub">اكتب اسم المدرسة أو المؤسسة كما تريد أن يظهر للمعلّمين وأولياء الأمور.</p>' +
      '<form class="form" id="scMakeF"><label class="fld"><span>اسم المدرسة أو المؤسسة</span><input id="scName" maxlength="120" dir="auto" autocomplete="organization"></label>' +
      '<p class="small errline" id="scMsg"></p><div class="row"><button class="btn main" type="submit" id="scMake">احفظ وابدأ</button></div></form></div>';
    $('#scMakeF').onsubmit = function (e) {
      e.preventDefault(); var nm = $('#scName').value.trim();
      if (nm.length < 2) { $('#scMsg').textContent = 'اكتب اسم المدرسة (حرفان على الأقل)'; return; }
      $('#scMake').disabled = true;
      SC.setup(nm).then(loadSchool, function (er) { $('#scMake').disabled = false; $('#scMsg').textContent = scErr(er); });
    };
    setTimeout(function () { var f = $('#scName'); if (f) f.focus(); }, 50);
  }
  function renderSchool() {
    $('#scTabs').hidden = false;
    $$('#scTabs .tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-stab') === sc.tab); });
    var el = $('#spanel');
    if (sc.tab === 'reports') scReports(el); else if (sc.tab === 'bank') scBank(el); else if (sc.tab === 'profile') scProfile(el); else scTeachers(el);
  }
  function reloadOverview(then) { return SC.overview().then(function (o) { sc.ov = o; renderSchool(); if (then) then(); }, function (e) { toast(scErr(e)); }); }
  var ST_LABEL = { added: 'أُضيف، وينتظر أول دخول له', linked: 'أُضيف ورُبط بالمدرسة', exists: 'موجود في القائمة من قبل', invalid: 'بريد غير صحيح', other_school: 'مسجَّل في مدرسة أخرى', limit: 'تجاوزت الحد الأقصى للقائمة' };
  function scTeachers(el) {
    var ts = (sc.ov && sc.ov.teachers) || [], linked = ts.filter(function (t) { return t.linked; }).length;
    el.innerHTML = '<div class="flowhead"><div><b>أضف معلّميك ببريد العمل الذي أعطيتهم إياه</b><span>يدخل المعلّم من بطاقة «معلّم» بحساب Google بهذا البريد نفسه، فيُربط بمدرستك تلقائيًا دون أي رمز.</span></div></div>' +
      '<div class="form"><label class="fld"><span>بريد معلّم واحد، أو الصق قائمة (من Excel أو مفصولة بفواصل)</span><textarea id="scEmails" dir="ltr" rows="3" placeholder="teacher@school.edu"></textarea></label>' +
      '<div class="row"><button class="btn main" id="scAdd" type="button">أضف المعلّمين</button></div><div id="scAddOut"></div></div>' +
      '<div class="stats" style="margin-top:14px"><div class="stat"><b>' + N(ts.length) + '</b><span>في القائمة</span></div><div class="stat"><b>' + N(linked) + '</b><span>مرتبط</span></div><div class="stat"><b>' + N(ts.length - linked) + '</b><span>بانتظار أول دخول</span></div></div>' +
      (ts.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>البريد</th><th>الاسم</th><th>الحالة</th><th></th></tr></thead><tbody>' + ts.map(function (t) {
        return '<tr><td class="em"><bdi dir="ltr">' + esc(t.email) + '</bdi></td><td>' + (t.name ? '<bdi>' + esc(t.name) + '</bdi>' : '—') + '</td><td>' + (t.linked ? '<span class="stok">مرتبط</span>' : '<span class="stwait">بانتظار أول دخول</span>') + '</td><td><button class="btn ghost sm" data-unl="' + esc(t.email) + '" type="button">إزالة</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">لم تُضف معلّمين بعد.</div>');
    $('#scAdd').onclick = function () {
      var p = SC.parseEmails($('#scEmails').value);
      if (!p.emails.length) { $('#scAddOut').innerHTML = '<p class="small errline">' + Auth.ERR.email + '</p>'; return; }
      $('#scAdd').disabled = true;
      SC.addTeachers(p.emails).then(function (res) {
        var lines = (res || []).map(function (r) { return { email: r.email, status: r.status }; }).concat(p.bad.map(function (b) { return { email: b, status: 'invalid' }; }));
        reloadOverview(function () {
          $('#scAddOut').innerHTML = '<ul class="addout">' + lines.map(function (x) { return '<li class="' + (x.status === 'added' || x.status === 'linked' ? 'ok' : x.status === 'exists' ? '' : 'no') + '"><bdi dir="ltr">' + esc(x.email) + '</bdi> <span>' + (ST_LABEL[x.status] || '') + '</span></li>'; }).join('') + '</ul>';
        });
      }, function (e) { $('#scAdd').disabled = false; $('#scAddOut').innerHTML = '<p class="small errline">' + scErr(e) + '</p>'; });
    };
    $$('[data-unl]', el).forEach(function (b) {
      b.onclick = function () {
        var em = b.getAttribute('data-unl');
        confirmBox('هل تريد إزالة هذا المعلّم من مدرستك؟', 'يُفك ربطه بالمدرسة، ولا تُحذف أسئلته ولا نتائجه من حسابه.', function () { SC.removeTeacher(em).then(function () { reloadOverview(); toast('أُزيل المعلّم'); }, function (e) { toast(scErr(e)); }); }, 'أزِل');
      };
    });
  }
  function scReports(el) {
    var f = sc.f, R = SC.buildReport(sc.ov, f), T0 = R.total;
    function sel(id, label, list, cur, all) {
      return '<label class="fld"><span>' + label + '</span><select id="' + id + '"><option value="">' + all + '</option>' + list.map(function (x) { var v = x.id || x, t = x.name || x; return '<option value="' + esc(v) + '"' + (String(cur || '') === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>';
    }
    el.innerHTML = '<div class="row2 filters">' + sel('rfG', 'الصف', R.grades, f.grade, 'كل الصفوف') + sel('rfC', 'الشعبة', R.classes, f.cls, 'كل الشعب') + sel('rfT', 'المعلّم', R.teachers, f.teacher, 'كل المعلّمين') + '</div>' +
      '<div class="stats" style="margin-top:12px"><div class="stat"><b>' + N(T0.sessions) + '</b><span>جلسة وواجب</span></div><div class="stat"><b>' + N(T0.students) + '</b><span>نتيجة طالب</span></div><div class="stat"><b>' + N(T0.avg) + '٪</b><span>المتوسط</span></div></div>' +
      lvLegend(T0) +
      (R.rows.length ? '<div class="list rlist">' + R.rows.map(function (x) {
        var key = x.teacherId + ':' + x.id, open = !!sc.open[key];
        return '<div class="ecard rcard' + (open ? ' open' : '') + '"><h3><bdi>' + esc(x.title) + '</bdi></h3><div class="meta">' + fieldBit('المعلّم', x.teacher) + '<span>' + gameName(x.game) + '</span>' + fieldBit('الصف', x.grade) + fieldBit('الشعبة', x.cls) + (x.date ? '<span><bdi dir="ltr">' + esc(x.date) + '</bdi></span>' : '') + '</div>' +
          '<div class="lvrow"><span class="lvn">' + levelChip(10) + ' <b>' + N(x.lv.r) + '</b></span><span class="lvn">' + levelChip(60) + ' <b>' + N(x.lv.b) + '</b></span><span class="lvn">' + levelChip(90) + ' <b>' + N(x.lv.g) + '</b></span><span class="avg"><i>المتوسط</i> <b>' + N(x.avg) + '٪</b></span>' +
          (x.n ? '<button class="btn sm" type="button" data-op="' + esc(key) + '">' + (open ? 'أخفِ الطلاب' : 'الطلاب') + ' <b>' + N(x.n) + '</b></button>' : '<span class="small mut">لا نتائج بعد</span>') + '</div>' +
          (open ? '<div class="scroll"><table class="tbl"><thead><tr><th></th><th>الاسم</th><th>الدرجة</th><th>صحيحة</th><th>التاريخ</th></tr></thead><tbody>' + x.students.map(function (s) { return '<tr><td>' + levelChip(s.p) + '</td><td><bdi>' + esc(s.n) + '</bdi>' + (s.inc ? ' <span class="incb" title="لعب بالوضع المبسّط">دمج</span>' : '') + '</td><td class="n">' + N(s.p) + '٪</td><td class="n">' + N(s.c) + '/' + N(s.tot) + '</td><td class="n"><bdi dir="ltr">' + esc(s.d) + '</bdi></td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty">' + ((sc.ov && sc.ov.teachers || []).some(function (t) { return t.linked; }) ? 'لا توجد جلسات أو واجبات بهذا الاختيار.' : 'تظهر هنا جلسات معلّميك ونتائجها بعد أن يدخلوا بحساباتهم ويبدؤوا الجلسات.') + '</div>') +
      (R.rows.length ? '<div class="row" style="margin-top:14px"><button class="btn" id="rfCopy" type="button">انسخ التقرير (للصق في Excel)</button></div>' : '');
    $('#rfG').onchange = function () { f.grade = this.value; renderSchool(); };
    $('#rfC').onchange = function () { f.cls = this.value; renderSchool(); };
    $('#rfT').onchange = function () { f.teacher = this.value; renderSchool(); };
    $$('[data-op]', el).forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-op'); sc.open[k] = !sc.open[k]; renderSchool(); }; });
    if ($('#rfCopy')) $('#rfCopy').onclick = function () {
      var L = AFAL.i18n && AFAL.i18n.lang !== 'ar', rows = [L ? ['Teacher', 'Session', 'Game', 'Grade', 'Class', 'Date', 'Student', 'Score %', 'Correct', 'Of', 'Level'] : ['المعلّم', 'الجلسة', 'اللعبة', 'الصف', 'الشعبة', 'التاريخ', 'الطالب', 'الدرجة٪', 'صحيحة', 'من', 'المستوى']];
      var LV = { r: L ? 'Red circle' : 'دائرة حمراء', b: L ? 'Blue square' : 'مربع أزرق', g: L ? 'Green triangle' : 'مثلث أخضر' };
      R.rows.forEach(function (x) { var gn = AFAL.i18n ? AFAL.i18n.t(GAMES[x.game] ? GAMES[x.game].name : x.game) : x.game; x.students.forEach(function (s) { rows.push([x.teacher, x.title, gn, x.grade, x.cls, s.d, s.n, s.p, s.c, s.tot, LV[s.lv]]); }); });
      copy(rows.map(function (r) { return r.join('\t'); }).join('\n'), 'نُسخ التقرير، الصقه في Excel أو Google Sheets');
    };
  }
  function scBank(el) {
    var bank = sc.bank || [], ts = SC.teacherSets(sc.ov), inBank = {};
    bank.forEach(function (s) { inBank[s.src || s.id] = 1; });
    el.innerHTML = '<div class="flowhead"><div><b>بنك الأسئلة المشترك</b><span>ما تضعه هنا يظهر لكل معلّمي مدرستك في «مجموعات أسئلتي»، فينسخه المعلّم ويستعمله في أي لعبة.</span></div></div>' +
      '<h3 class="fhead">في البنك المشترك</h3>' + (bank.length ? '<div class="list">' + bank.map(function (s, i) { return '<div class="ecard"><h3><bdi>' + esc(s.title) + '</bdi></h3><div class="meta"><span>' + setSummary(s) + '</span>' + fieldBit('من', s.from) + '</div><div class="acts"><button class="btn ghost sm" type="button" data-bdel="' + i + '">احذف من البنك</button></div></div>'; }).join('') + '</div>' : '<div class="empty">البنك المشترك فارغ. أضف إليه من مجموعات معلّميك في الأسفل.</div>') +
      '<h3 class="fhead">مجموعات معلّميك</h3>' + (ts.length ? '<div class="list">' + ts.map(function (x, i) { var had = inBank[x.set.id]; return '<div class="ecard"><h3><bdi>' + esc(x.set.title) + '</bdi></h3><div class="meta"><span>' + setSummary(x.set) + '</span>' + fieldBit('المعلّم', x.teacher) + '</div><div class="acts"><button class="btn ' + (had ? 'ghost' : 'sun') + ' sm" type="button" data-badd="' + i + '"' + (had ? ' disabled' : '') + '>' + (had ? 'في البنك' : 'أضف إلى البنك') + '</button></div></div>'; }).join('') + '</div>' : '<div class="empty">لا توجد مجموعات أسئلة لدى معلّميك بعد. تظهر هنا بعد أن يكتبها المعلّم وهو داخل بحسابه.</div>');
    function save(next) { SC.saveBank(schoolInfo.id, next).then(function () { sc.bank = next; renderSchool(); toast('حُفظ'); }, function (e) { toast(scErr(e)); }); }
    $$('[data-badd]', el).forEach(function (b) { b.onclick = function () { var x = ts[+b.getAttribute('data-badd')], s = x.set; save(bank.concat([{ id: 'b' + Date.now().toString(36), src: s.id, title: s.title, from: x.teacher, groups: s.groups || [], tf: s.tf || [], mcq: s.mcq || [] }])); }; });
    $$('[data-bdel]', el).forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-bdel'); confirmBox('هل تريد حذف هذه المجموعة من البنك المشترك؟', 'تبقى عند المعلّم الذي كتبها وعند من نسخها.', function () { save(bank.filter(function (x, j) { return j !== i; })); }); }; });
  }
  function scProfile(el) {
    var info = schoolInfo || {};
    el.innerHTML = '<div class="pcard"><form class="form" id="spForm"><label class="fld"><span>اسم المدرسة أو المؤسسة</span><input id="spName" maxlength="120" dir="auto" value="' + esc(info.name || '') + '"></label><div class="row"><button class="btn main" type="submit">احفظ الاسم</button></div></form>' +
      '<h3 class="fhead">الشعار</h3><p class="small">يظهر الشعار في صفحة المدرسة، وفي جلسات معلّميك وتقاريرهم، وفي صفحة وليّ الأمر.</p>' +
      '<div class="logobox">' + (info.logo ? '<img src="' + esc(info.logo) + '" alt="">' : '<span class="small mut">لا يوجد شعار بعد</span>') + '</div>' +
      '<div class="row"><label class="btn sun filebtn">اختر صورة الشعار<input type="file" id="spLogo" accept="image/*" hidden></label>' + (info.logo ? '<button class="btn ghost" type="button" id="spNoLogo">احذف الشعار</button>' : '') + '</div><p class="small errline" id="spMsg"></p></div>';
    function done() { renderSchoolBar(); renderSchool(); toast('حُفظ'); }
    $('#spForm').onsubmit = function (e) {
      e.preventDefault(); var nm = $('#spName').value.trim(); if (nm.length < 2) { $('#spMsg').textContent = 'اكتب اسم المدرسة (حرفان على الأقل)'; return; }
      SC.setSchool(info.id, { name: nm }).then(function () { schoolInfo.name = nm; done(); }, function (er) { $('#spMsg').textContent = scErr(er); });
    };
    $('#spLogo').onchange = function () {
      var file = this.files && this.files[0]; if (!file) return;
      SC.shrinkLogo(file).then(function (url) { return SC.setSchool(info.id, { logo: url }).then(function () { schoolInfo.logo = url; done(); }); })
        .then(null, function (er) { $('#spMsg').textContent = er && er.code === 'type' ? 'اختر صورة (PNG أو JPG)' : scErr(er); });
    };
    if ($('#spNoLogo')) $('#spNoLogo').onclick = function () { SC.setSchool(info.id, { logo: null }).then(function () { schoolInfo.logo = null; done(); }, function (er) { $('#spMsg').textContent = scErr(er); }); };
  }

  /* the school's shared bank inside the teacher's «مجموعات أسئلتي» */
  function teacherBank(box) {
    if (!schoolInfo || !box) return;
    SC.bank(schoolInfo.id).then(function (list) {
      if (!list.length || !box.isConnected) return;
      box.innerHTML = '<h3 class="fhead">من بنك المدرسة</h3><div class="list">' + list.map(function (s, i) { return '<div class="ecard setcard"><h3><bdi>' + esc(s.title) + '</bdi></h3><div class="meta"><span>' + setSummary(s) + '</span>' + fieldBit('من', s.from) + '</div><div class="acts"><button class="btn sun" type="button" data-sb="' + i + '">انسخ إلى مجموعاتي</button></div></div>'; }).join('') + '</div>';
      $$('[data-sb]', box).forEach(function (b) { b.onclick = function () { var s = list[+b.getAttribute('data-sb')]; T.saveSet({ title: s.title, groups: (s.groups || []).slice(), tf: (s.tf || []).slice(), mcq: (s.mcq || []).slice() }); toast('نُسخت إلى مجموعاتك'); renderTeacher(); }; });
    }, function () {});
  }

  /* ----- parent: adds the e-mails their children sign in with (school or personal); a 6-digit code goes to that e-mail and the parent types it ----- */
  function famErr(e, who) {
    var m = String((e && e.cause && e.cause.message) || (e && e.message) || '');
    if (/bad email/.test(m)) return Auth.ERR.email;
    if (/self/.test(m)) return who === 'parent' ? 'هذا بريدك أنت. اكتب البريد الذي يدخل به ابنك.' : 'هذا بريدك أنت. اكتب بريد وليّ أمرك.';
    if (/limit/.test(m)) return 'وصلت إلى الحد الأقصى من الحسابات المرتبطة';
    if (/only|no email/.test(m)) return 'هذه الخاصية تعمل بعد الدخول بحساب Google';
    if (e && e.code === 'nomail') return MAIL_MSG.no_mail;
    return scErr(e);
  }
  var MAIL_MSG = {
    sent: 'أرسلنا رمزًا من ٦ أرقام إلى هذا البريد. افتح البريد واكتب الرمز هنا.',
    failed: 'تعذّر إرسال الرسالة الآن. اطلب رمزًا جديدًا بعد دقيقة.',
    wait: 'انتظر دقيقة ثم اطلب رمزًا جديدًا.',
    daily: 'وصلت إلى الحد اليومي للرسائل إلى هذا البريد. حاول غدًا.',
    no_mail: 'إرسال الرموز غير متاح الآن. حاول مرة أخرى لاحقًا.'
  };
  var CODE_MSG = {
    wrong: 'الرمز غير صحيح. تأكد منه وحاول مرة أخرى.',
    expired: 'انتهت صلاحية الرمز (٣٠ دقيقة). اطلب رمزًا جديدًا.',
    tries: 'محاولات خاطئة كثيرة. اطلب رمزًا جديدًا.',
    nocode: 'لا يوجد رمز صالح الآن. اطلب رمزًا جديدًا.'
  };
  function openParent() { stopAttract(); quitGame(); closeModal(); show('parent'); pageBar('#pa'); loadParent(); }
  function loadParent() {
    var el = $('#ppanel');
    if (!scOnline()) { el.innerHTML = '<div class="empty">' + scErr({ code: 'offline' }) + '</div>'; return; }
    el.innerHTML = '<div class="empty">جارٍ التحميل…</div>';
    Promise.all([SC.children(), SC.family()]).then(function (a) { renderParent(a[0], a[1]); }, function (e) {
      el.innerHTML = '<div class="empty">' + scErr(e) + '</div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="paRetry">حاول مرة أخرى</button></div>'; $('#paRetry').onclick = loadParent;
    });
  }
  function renderParent(kids, fam) {
    var el = $('#ppanel'); kids = kids || []; fam = fam || { children: [] };
    var waiting = (fam.children || []).filter(function (c) { return !c.approved; });
    function waitRow(c) {
      var note = c.mail === 'failed' ? MAIL_MSG.failed : c.code ? MAIL_MSG.sent : CODE_MSG.nocode;
      return '<li class="codeask"><div class="cahead"><bdi dir="ltr">' + esc(c.email || '') + '</bdi><button class="btn ghost sm" type="button" data-unk="' + esc(c.id) + '">ألغِ الطلب</button></div>' +
        '<p class="small">' + note + '</p>' +
        (c.code && c.mail !== 'failed' ? '<form class="kidrow" data-code="' + esc(c.id) + '"><input type="text" inputmode="numeric" dir="ltr" maxlength="12" autocomplete="one-time-code" placeholder="123456" aria-label="الرمز"><button class="btn main" type="submit">تأكيد</button></form>' : '') +
        '<p class="small errline" data-cmsg="' + esc(c.id) + '"></p><button class="btn ghost sm" type="button" data-again="' + esc(c.id) + '">أرسل رمزًا جديدًا</button></li>';
    }
    var addCard = '<div class="pcard addkid"><h2>' + (kids.length ? 'أضف ابنًا آخر' : 'أضف حسابات أبنائك') + '</h2>' +
      '<p class="sub">اكتب البريد الذي يدخل به ابنك إلى منصة أفعل، سواء كان بريد المدرسة أو بريده الشخصي. نرسل إلى هذا البريد رمزًا من ٦ أرقام، فاكتبه هنا ليكتمل الربط.</p>' +
      '<form class="form" id="kidForm"><div class="kidrow"><input id="kidMail" type="email" dir="ltr" maxlength="254" autocomplete="off" placeholder="student@school.edu" aria-label="بريد ابنك"><button class="btn main" type="submit" id="kidAdd">أضف</button></div><p class="small errline" id="kidMsg"></p></form>' +
      (waiting.length ? '<h3 class="fhead">بانتظار الرمز</h3><ul class="waitlist codelist">' + waiting.map(waitRow).join('') + '</ul>' : '') + '</div>';
    var cards = kids.map(function (c) {
      var sum = SC.childSummary(c), rs = c.results || [], gs = (c.games || []).filter(function (x) { return x.level > 0 || x.stars > 0; });
      return '<div class="pcard kid"><div class="kidhead"><div><h2><bdi>' + esc(c.name) + '</bdi></h2>' + (c.email ? '<div class="small mut"><bdi dir="ltr">' + esc(c.email) + '</bdi></div>' : '') + '</div><button class="btn ghost sm" type="button" data-unk="' + esc(c.id) + '">فك الربط</button></div>' +
        '<div class="stats"><div class="stat"><b>' + N(sum.n) + '</b><span>نشاط</span></div><div class="stat"><b>' + (sum.n ? N(sum.avg) + '٪' : '—') + '</b><span>المتوسط</span></div><div class="stat"><b>' + (sum.lv ? levelChip(sum.avg) : '—') + '</b><span>المستوى</span></div></div>' +
        (gs.length ? '<h3 class="fhead">تقدّمه في الألعاب</h3><div class="meta gprog">' + gs.map(function (x) { return '<span><b>' + gameName(x.g) + '</b> <i>المرحلة</i> <b>' + N(x.level) + '</b> · ★ ' + N(x.stars) + '</span>'; }).join('') + '</div>' : '') +
        (rs.length ? '<h3 class="fhead">الجلسات والواجبات</h3><div class="scroll"><table class="tbl ktbl"><thead><tr><th></th><th>اللعبة</th><th>النشاط</th><th>الدرجة</th><th>صحيحة</th><th>التاريخ</th></tr></thead><tbody>' + rs.map(function (r) {
          return '<tr><td>' + levelChip(+r.p || 0) + '</td><td>' + gameName(r.g) + '</td><td><bdi>' + esc(r.title || '—') + '</bdi>' + (r.inc ? ' <span class="incb" title="لعب بالوضع المبسّط">دمج</span>' : '') + '</td><td class="n">' + N(+r.p || 0) + '٪</td><td class="n">' + N(+r.c || 0) + '/' + N(+r.tot || 0) + '</td><td class="n"><bdi dir="ltr">' + esc(r.d || '') + '</bdi></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">لا توجد نتائج جلسات بعد. تظهر هنا بعد أن يلعب ابنك جلسة أو واجبًا وهو داخل بحسابه.</div>') + '</div>';
    }).join('');
    el.innerHTML = cards + addCard + (kids.length ? lvLegend(null) : '') + '<p class="small mut pnote">تظهر هنا نتائج ما يلعبه ابنك وهو داخل بحسابه فقط. ولا يرى أحد غيرك أبناءك المرتبطين بحسابك.</p>';
    $('#kidForm').onsubmit = function (e) {
      e.preventDefault(); var mail = $('#kidMail').value.trim().toLowerCase();
      var ok = SC.parseEmails(mail).emails; if (ok.length !== 1 || ok[0] !== mail) { $('#kidMsg').textContent = Auth.ERR.email; return; }
      $('#kidAdd').disabled = true;
      SC.requestChild(mail).then(function (res) {
        res = res || {};
        if (res.approved) toast('هذا الحساب مرتبط بك من قبل');
        else toast(MAIL_MSG[res.mail] || MAIL_MSG.sent);
        loadParent();
      }, function (er) { $('#kidAdd').disabled = false; $('#kidMsg').textContent = famErr(er, 'parent'); });
    };
    $$('form[data-code]', el).forEach(function (f) {
      f.onsubmit = function (e) {
        e.preventDefault();
        var id = f.getAttribute('data-code'), inp = $('input', f), btn = $('button', f), msg = $('[data-cmsg="' + id + '"]', el);
        var code = inp.value.replace(/[\s-]/g, '').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); });
        if (!/^[0-9]{6}$/.test(code)) { msg.textContent = 'اكتب الرمز المكوّن من ٦ أرقام.'; return; }
        btn.disabled = true; msg.textContent = '';
        SC.confirm(id, code).then(function (r) {
          if (r === 'ok') { toast('تم الربط بحساب ابنك'); loadParent(); return; }
          btn.disabled = false; msg.textContent = CODE_MSG[r] || CODE_MSG.wrong; if (r === 'wrong') inp.select();
        }, function (er) { btn.disabled = false; msg.textContent = famErr(er, 'parent'); });
      };
    });
    $$('[data-again]', el).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-again'), msg = $('[data-cmsg="' + id + '"]', el);
        b.disabled = true;
        SC.resend(id).then(function (r) {
          if (r === 'sent') { toast('أرسلنا رمزًا جديدًا إلى بريد ابنك'); loadParent(); return; }
          b.disabled = false; msg.textContent = MAIL_MSG[r] || CODE_MSG.nocode;
        }, function (er) { b.disabled = false; msg.textContent = famErr(er, 'parent'); });
      };
    });
    $$('[data-unk]', el).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-unk');
        confirmBox('هل تريد فك الربط بهذا الحساب؟', 'لن تظهر لك نتائجه بعد ذلك، ويمكنك إضافته مرة أخرى في أي وقت.', function () { SC.unlink(id).then(loadParent, function (er) { toast(scErr(er)); }); }, 'فك الربط');
      };
    });
  }

  /* ----- student: sees the linked parents, can unlink one, or adds a parent's e-mail ----- */
  function studentCloud() { var s = Auth.session(); return !!(s && s.cloud && !s.guest && s.role === 'student' && scOnline()); }
  function familyStudent() { if (!studentCloud()) return; SC.family().then(familyStudentModal, function (e) { toast(scErr(e)); }); }
  function familyStudentModal(fam) {
    var ps = (fam && fam.parents) || [], linked = ps.filter(function (p) { return p.approved; });
    openModal('<h2>وليّ أمري</h2>' +
      (linked.length ? '<h3 class="fhead">مرتبط بحسابك</h3><ul class="waitlist">' + linked.map(function (p) { return '<li><bdi dir="ltr">' + esc(p.email) + '</bdi><button class="btn ghost sm" type="button" data-fx="' + esc(p.id) + '">فك الربط</button></li>'; }).join('') + '</ul>' : '') +
      '<form class="form" id="famForm"><label class="fld"><span>بريد وليّ أمرك</span><input id="famMail" type="email" dir="ltr" maxlength="254" autocomplete="off" placeholder="parent@gmail.com"></label><p class="small errline" id="famMsg"></p><div class="row"><button class="btn sun" type="submit" id="famAdd">اربط</button><button class="btn ghost" type="button" id="famNo">إغلاق</button></div></form>' +
      '<p class="small mut">يرى وليّ أمرك نتائج ما تلعبه وأنت داخل بحسابك فقط.</p>');
    function again() { SC.family().then(familyStudentModal, function (e) { toast(scErr(e)); }); }
    $$('#modalCard [data-fx]').forEach(function (b) { b.onclick = function () { b.disabled = true; SC.unlink(b.getAttribute('data-fx')).then(again, function (e) { toast(famErr(e)); }); }; });
    $('#famNo').onclick = closeModal;
    $('#famForm').onsubmit = function (e) {
      e.preventDefault(); var mail = $('#famMail').value.trim().toLowerCase(), ok = SC.parseEmails(mail).emails;
      if (ok.length !== 1 || ok[0] !== mail) { $('#famMsg').textContent = Auth.ERR.email; return; }
      $('#famAdd').disabled = true;
      SC.addParent(mail).then(function () { toast('تم الربط بوليّ أمرك'); again(); }, function (er) { $('#famAdd').disabled = false; $('#famMsg').textContent = famErr(er); });
    };
  }
  /* a session or homework played while signed in counts for the linked parent */
  function recordForParent(p, r, kind) {
    if (!studentCloud()) return;
    SC.record({ g: p.g, title: p.t, p: r.pct, c: r.correct, tot: r.total, inc: !!p.inc, kind: kind }).then(null, function () {});
  }

  /* where each signed-in role lands */
  function homeFor() {
    var r = Auth.role(), s = Auth.session();
    if (s && r === 'teacher') { openTeacher(); return true; }
    if (s && s.cloud && cloudOn() && r === 'school') { openSchool(); return true; }
    if (s && s.cloud && cloudOn() && r === 'parent') { openParent(); return true; }
    return false;
  }
  $$('#scTabs .tab').forEach(function (b) { b.addEventListener('click', function () { sc.tab = b.getAttribute('data-stab'); AFAL.audio.click(); var sc0 = $('#school .scroll'); if (sc0) sc0.scrollTop = 0; renderSchool(); }); });

  /* ---------- who is using the site: student or teacher (engine/auth.js) ----------
     First screen = role choice. Student: games + the exam-code box, no teacher tools.
     Teacher: everything for teachers, but no exam-code box. Teachers need an account; students may continue as guests. */
  var Auth = AFAL.auth;
  function applyRole() {
    var r = Auth.role(), s = Auth.session(), label = ROLE_AR[r] || 'طالب';
    // parent and school accounts browse like a student until their own pages exist
    D.body.classList.toggle('role-student', r === 'student' || r === 'parent' || r === 'school'); D.body.classList.toggle('role-teacher', r === 'teacher');
    var who = s ? (s.name || label) : '';
    $('#accBtn').textContent = who; $('#accBtn').hidden = !s;
    $('#accSet').textContent = s ? who + ' · ' + label + (s.guest ? ' (دون حساب)' : '') : '';
  }
  function roleScreen() { stopAttract(); show('role'); closeModal(); }
  var G_SVG = '<svg class="glogo" viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  function cloudOn() { return !!(AFAL.cloud && AFAL.cloud.online()); }
  /* the teacher's Google button + «تذكّرني» (only when the site is connected to its server) */
  var MS_SVG = '<svg class="glogo" viewBox="0 0 23 23" width="20" height="20" aria-hidden="true"><path fill="#F35325" d="M1 1h10v10H1z"/><path fill="#81BC06" d="M12 1h10v10H12z"/><path fill="#05A6F0" d="M1 12h10v10H1z"/><path fill="#FFBA08" d="M12 12h10v10H12z"/></svg>';
  function googleBlock(label) {
    var keep = AFAL.cloud.remember(), pv = AFAL.cloud.providers ? AFAL.cloud.providers() : ['google'];
    return (pv.indexOf('google') >= 0 ? '<button class="btn gbtn" type="button" id="auGoogle">' + G_SVG + '<span>' + label + '</span></button>' : '') +
      (pv.indexOf('azure') >= 0 ? '<button class="btn gbtn" type="button" id="auMicrosoft">' + MS_SVG + '<span>المتابعة بحساب Microsoft</span></button>' : '') +
      '<label class="rem"><input type="checkbox" id="auRemember"' + (keep ? ' checked' : '') + '> <span>تذكّرني على هذا الجهاز</span></label>';
  }
  var ROLE_AR = { student: 'طالب', teacher: 'معلّم', parent: 'ولي أمر', school: 'مدرسة' };
  function wireGoogle(role) {
    [['#auGoogle', 'google', 'تعذّر الدخول بحساب Google، حاول مرة أخرى'], ['#auMicrosoft', 'azure', 'تعذّر الدخول بحساب Microsoft، حاول مرة أخرى']].forEach(function (x) {
      var b = $(x[0]); if (!b) return;
      b.onclick = function () {
        b.disabled = true; var m = $('#auMsg'); if (m) m.textContent = '';
        AFAL.cloud.googleSignIn($('#auRemember') ? $('#auRemember').checked : true, role, x[1]).then(null, function (err) {
          b.disabled = false; if (m) m.textContent = Auth.ERR[err.code] || x[2];
        });
      };
    });
  }
  /* e-mail + password, under the Google button: sign in, new account (6-digit code to the e-mail), forgotten password */
  var PW_ERR = {
    email: 'اكتب بريدًا صحيحًا، مثل name@gmail.com', bad: 'اكتب بريدًا صحيحًا، مثل name@gmail.com', name: 'اكتب اسمك',
    password: 'كلمة المرور من ٨ أحرف إلى ٧٢ حرفًا', short: 'كلمة المرور من ٨ أحرف إلى ٧٢ حرفًا', same: 'كلمتا المرور غير متطابقتين',
    exists: 'لهذا البريد حساب من قبل. ادخل بكلمة المرور، أو اضغط «نسيت كلمة المرور؟».',
    wrong: 'البريد أو كلمة المرور غير صحيحة', code: 'الرمز غير صحيح', expired: 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.',
    tries: 'محاولات كثيرة. اطلب رمزًا جديدًا.', nocode: 'لا يوجد رمز صالح. اطلب رمزًا جديدًا.', wait: 'انتظر دقيقة ثم اطلب رمزًا جديدًا.',
    daily: 'طلبت رموزًا كثيرة اليوم. جرّب غدًا.', busy: 'الخدمة مشغولة الآن. جرّب بعد قليل.', nouser: 'لا يوجد حساب بهذا البريد. أنشئ حسابًا جديدًا.',
    failed: 'تعذّر إرسال الرسالة الآن. جرّب بعد قليل.', no_mail: 'تعذّر إرسال الرسالة الآن. جرّب بعد قليل.',
    network: 'تعذّر الاتصال بالخادم، تحقّق من الإنترنت وحاول مرة أخرى', server: 'حدث خطأ، حاول مرة أخرى.'
  };
  function pwBlock() {
    return '<div class="orline"><span>أو بالبريد وكلمة المرور</span></div><div class="pwbox" id="pwBox">' +
      '<button class="btn pwopen" type="button" id="pwOpen">الدخول أو إنشاء حساب بالبريد</button></div>';
  }
  function wirePw(role) {
    var box = $('#pwBox'); if (!box) return;
    var st = { email: '', pass: '' };
    function keep() { return $('#auRemember') ? $('#auRemember').checked : true; }
    function msg(t) { var m = $('#pwMsg'); if (m) { m.textContent = t || ''; m.classList.remove('okline'); } }
    function note(t) { var m = $('#pwMsg'); if (m) { m.textContent = t || ''; m.classList.add('okline'); } }
    function busy(on) { $$('#pwBox button, #pwBox input').forEach(function (x) { x.disabled = !!on; }); }
    function fld(id, label, type, ac, extra) { return '<label class="fld"><span>' + label + '</span><input id="' + id + '" type="' + type + '" dir="' + (type === 'text' ? 'auto' : 'ltr') + '" autocomplete="' + ac + '"' + (extra || '') + '></label>'; }
    function val(id) { var x = $('#' + id); return x ? x.value : ''; }
    function emailOk(e) { return /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]{2,}$/.test(e); }
    function signIn() {
      return AFAL.cloud.passwordSignIn(st.email, st.pass, keep(), role).then(function () { location.reload(); });
    }
    function mailed(r, next) {   // answer of the account function after a code was asked for
      if (r && r.error) { busy(false); msg(PW_ERR[r.error] || PW_ERR.server); return; }
      if (r && r.mail && r.mail !== 'sent') { busy(false); msg(PW_ERR[r.mail] || PW_ERR.failed); return; }
      next();
    }
    function view(mode, keepMsg) {
      var h = '';
      if (mode === 'in') h = '<form class="form" id="pwForm" autocomplete="on">' + fld('pwEmail', 'البريد الإلكتروني', 'email', 'username', ' maxlength="254" placeholder="name@gmail.com"') +
        fld('pwPass', 'كلمة المرور', 'password', 'current-password', ' maxlength="72"') +
        '<p class="small errline" id="pwMsg"></p><div class="row"><button class="btn main" type="submit">تسجيل الدخول</button></div>' +
        '<div class="pwlinks"><button type="button" class="linkb" id="pwToUp">حساب جديد بالبريد</button><button type="button" class="linkb" id="pwToForgot">نسيت كلمة المرور؟</button></div></form>';
      else if (mode === 'up') h = '<form class="form" id="pwForm" autocomplete="on">' + fld('pwName', 'الاسم', 'text', 'name', ' maxlength="40"') +
        fld('pwEmail', 'البريد الإلكتروني', 'email', 'username', ' maxlength="254" placeholder="name@gmail.com"') +
        fld('pwPass', 'كلمة المرور (٨ أحرف على الأقل)', 'password', 'new-password', ' maxlength="72"') +
        fld('pwPass2', 'أعد كتابة كلمة المرور', 'password', 'new-password', ' maxlength="72"') +
        '<p class="small errline" id="pwMsg"></p><div class="row"><button class="btn main" type="submit">أنشئ الحساب</button></div>' +
        '<div class="pwlinks"><button type="button" class="linkb" id="pwToIn">لديك حساب؟ ادخل</button></div></form>';
      else if (mode === 'code' || mode === 'reset') h = '<form class="form" id="pwForm" autocomplete="off"><p class="small">' +
        (mode === 'code' ? 'أرسلنا رمزًا من ٦ أرقام إلى هذا البريد. اكتبه هنا.' : 'إن كان لهذا البريد حساب، فقد أرسلنا إليه رمزًا من ٦ أرقام. اكتبه هنا.') + '</p>' +
        '<p class="small pwmail" dir="ltr" data-noi18n><b>' + esc(st.email) + '</b></p>' +
        fld('pwCode', 'الرمز', 'text', 'one-time-code', ' inputmode="numeric" maxlength="12" dir="ltr"') +
        (mode === 'reset' ? fld('pwPass', 'كلمة المرور الجديدة (٨ أحرف على الأقل)', 'password', 'new-password', ' maxlength="72"') + fld('pwPass2', 'أعد كتابة كلمة المرور', 'password', 'new-password', ' maxlength="72"') : '') +
        '<p class="small errline" id="pwMsg"></p><div class="row"><button class="btn main" type="submit">' + (mode === 'code' ? 'تأكيد' : 'احفظ كلمة المرور') + '</button>' +
        '<button type="button" class="btn ghost" id="pwAgain">أرسل رمزًا جديدًا</button></div>' +
        '<div class="pwlinks"><button type="button" class="linkb" id="pwToIn">رجوع إلى الدخول</button></div></form>';
      else if (mode === 'forgot') h = '<form class="form" id="pwForm"><p class="small">اكتب بريد حسابك، ونرسل إليه رمزًا لتغيير كلمة المرور.</p>' +
        fld('pwEmail', 'البريد الإلكتروني', 'email', 'username', ' maxlength="254" placeholder="name@gmail.com"') +
        '<p class="small errline" id="pwMsg"></p><div class="row"><button class="btn main" type="submit">أرسل الرمز</button></div>' +
        '<div class="pwlinks"><button type="button" class="linkb" id="pwToIn">رجوع إلى الدخول</button></div></form>';
      var oldMsg = keepMsg && $('#pwMsg') ? $('#pwMsg').textContent : '';
      box.innerHTML = h;
      if ($('#pwEmail') && st.email) $('#pwEmail').value = st.email;
      if (keepMsg) note(oldMsg);
      if ($('#pwToUp')) $('#pwToUp').onclick = function () { st.email = val('pwEmail').trim().toLowerCase(); view('up'); };
      if ($('#pwToIn')) $('#pwToIn').onclick = function () { if ($('#pwEmail')) st.email = val('pwEmail').trim().toLowerCase(); view('in'); };
      if ($('#pwToForgot')) $('#pwToForgot').onclick = function () { st.email = val('pwEmail').trim().toLowerCase(); view('forgot'); };
      if ($('#pwAgain')) $('#pwAgain').onclick = function () {
        busy(true); msg('');
        AFAL.cloud.account({ action: mode === 'code' ? 'resend' : 'forgot', email: st.email }).then(function (r) {
          if (r && r.confirmed) { busy(false); view('in'); note('بريدك مؤكَّد. ادخل بكلمة المرور.'); return; }
          mailed(r, function () { busy(false); note('أرسلنا رمزًا جديدًا.'); });
        });
      };
      var first = $('#pwName') || $('#pwEmail') || $('#pwCode'); if (first && !first.value) setTimeout(function () { first.focus(); }, 30); else if ($('#pwPass')) setTimeout(function () { $('#pwPass').focus(); }, 30);
      $('#pwForm').onsubmit = function (e) {
        e.preventDefault(); msg('');
        if ($('#pwEmail')) { st.email = val('pwEmail').trim().toLowerCase(); if (!emailOk(st.email)) { msg(PW_ERR.email); return; } }
        if (mode === 'in') {
          st.pass = val('pwPass'); if (!st.pass) { msg(PW_ERR.wrong); return; }
          busy(true);
          signIn().then(null, function (er) {
            if (er && er.code === 'confirm') {   // created but not confirmed yet: send a fresh code and ask for it
              AFAL.cloud.account({ action: 'resend', email: st.email }).then(function (r) {
                busy(false);
                if (r && r.error === 'wait') { view('code'); msg('بريدك لم يُؤكَّد بعد. اكتب الرمز الذي وصلك.'); return; }
                mailed(r, function () { busy(false); view('code'); note('بريدك لم يُؤكَّد بعد. أرسلنا إليه رمزًا جديدًا.'); });
              });
              return;
            }
            busy(false); msg(er && er.code === 'network' ? PW_ERR.network : PW_ERR.wrong);
          });
        } else if (mode === 'up') {
          var name = val('pwName').trim(); st.pass = val('pwPass');
          if (!name) { msg(PW_ERR.name); return; }
          if (st.pass.length < 8 || st.pass.length > 72) { msg(PW_ERR.short); return; }
          if (st.pass !== val('pwPass2')) { msg(PW_ERR.same); return; }
          busy(true);
          AFAL.cloud.account({ action: 'signup', email: st.email, password: st.pass, name: name }).then(function (r) { mailed(r, function () { busy(false); view('code'); }); });
        } else if (mode === 'code') {
          var c = val('pwCode'); if (!c.trim()) { msg(PW_ERR.code); return; }
          busy(true);
          AFAL.cloud.account({ action: 'confirm', email: st.email, code: c }).then(function (r) {
            if (!r || !r.ok) { busy(false); msg(PW_ERR[r && r.error === 'wrong' ? 'code' : (r && r.error)] || PW_ERR.server); return; }
            if (!st.pass) { busy(false); view('in'); note('تأكّد بريدك. ادخل بكلمة المرور.'); return; }
            signIn().then(null, function () { busy(false); view('in'); note('تأكّد بريدك. ادخل بكلمة المرور.'); });
          });
        } else if (mode === 'forgot') {
          busy(true);
          AFAL.cloud.account({ action: 'forgot', email: st.email }).then(function (r) { mailed(r, function () { busy(false); view('reset'); }); });
        } else if (mode === 'reset') {
          var rc = val('pwCode'); st.pass = val('pwPass');
          if (!rc.trim()) { msg(PW_ERR.code); return; }
          if (st.pass.length < 8 || st.pass.length > 72) { msg(PW_ERR.short); return; }
          if (st.pass !== val('pwPass2')) { msg(PW_ERR.same); return; }
          busy(true);
          AFAL.cloud.account({ action: 'reset', email: st.email, code: rc, password: st.pass }).then(function (r) {
            if (!r || !r.ok) { busy(false); msg(PW_ERR[r && r.error === 'wrong' ? 'code' : (r && r.error)] || PW_ERR.server); return; }
            signIn().then(null, function () { busy(false); view('in'); note('تغيّرت كلمة المرور. ادخل بها الآن.'); });
          });
        }
      };
    }
    $('#pwOpen').onclick = function () { view('in'); };
  }
  function authModal(role, mode) {
    var signup = mode !== 'in', cloud = cloudOn();
    if (!ROLE_AR[role]) role = 'student';
    if (cloud) {
      // server on: everyone (student, teacher, parent, school) signs in with Google; the same button creates the account the first time
      openModal('<h2>' + (role === 'student' ? 'دخول الطالب' : role === 'teacher' ? 'دخول المعلّم' : role === 'parent' ? 'دخول وليّ الأمر' : 'دخول المدرسة أو المؤسسة') + '</h2>' +
        '<p class="sub">ادخل بحساب Google أو ببريدك وكلمة مرور. أول مرة يُنشأ حسابك.</p>' +
        googleBlock('المتابعة بحساب Google') +
        '<p class="small errline" id="auMsg"></p>' +
        (AFAL.cloud.passwordSignIn ? pwBlock() : '') +
        (role === 'student' ? '<div class="guestbox"><b>ليس لديك حساب Google؟</b><span class="small">ادخل دون حساب برمز المعلّم واسمك فقط.</span><button class="btn" type="button" id="auGuest">متابعة دون حساب</button></div>' : '') +
        '<div class="row" style="margin-top:12px"><button class="btn ghost" type="button" id="auBack">رجوع</button></div>' +
        '<p class="small mut">يبقى دورك في الحساب كما اخترته أول مرة.</p>');
      $('#auBack').onclick = function () { closeModal(); roleScreen(); };
      if ($('#auGuest')) $('#auGuest').onclick = function () { Auth.guest('student', ''); enterSite(); };
      wireGoogle(role);
      wirePw(role);
      return;
    }
    // no server: the original on-device accounts (student / teacher)
    var T2 = role === 'teacher';
    role = T2 ? 'teacher' : 'student';
    openModal('<h2>' + (signup ? 'إنشاء حساب' : 'تسجيل الدخول') + '</h2>' +
      (signup ? '<div class="tabs2 aurole"><button type="button" class="' + (!T2 ? 'on' : '') + '" id="auRS">طالب</button><button type="button" class="' + (T2 ? 'on' : '') + '" id="auRT">معلّم</button></div>' : '') +
      '<div class="tabs2"><button type="button" class="' + (signup ? 'on' : '') + '" id="auUp">حساب جديد</button><button type="button" class="' + (!signup ? 'on' : '') + '" id="auIn">تسجيل الدخول</button></div>' +
      '<form class="form" id="auForm" autocomplete="on">' +
      (signup ? '<label class="fld"><span>الاسم</span><input id="auName" dir="auto" maxlength="40" autocomplete="name" placeholder="' + (T2 ? 'مثلًا: أ. أحمد' : 'اسمك كما يراه المعلّم') + '"></label>' : '') +
      '<label class="fld"><span>اسم المستخدم</span><input id="auUser" dir="ltr" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="sara_2026"></label>' +
      '<label class="fld"><span>كلمة المرور</span><input id="auPass" type="password" dir="ltr" maxlength="64" autocomplete="' + (signup ? 'new-password' : 'current-password') + '"></label>' +
      '<p class="small errline" id="auMsg"></p>' +
      '<div class="row"><button class="btn main" type="submit" id="auGo">' + (signup ? 'أنشئ الحساب' : 'ادخل') + '</button><button class="btn ghost" type="button" id="auBack">رجوع</button></div></form>' +
      (!T2 ? '<div class="guestbox"><b>لديك رمز اختبار فقط؟</b><span class="small">ادخل دون حساب، واكتب اسمك عند بدء الاختبار.</span><button class="btn" type="button" id="auGuest">متابعة دون حساب</button></div>' : '') +
      '<p class="small mut">الحساب محفوظ الآن على هذا الجهاز فقط، إلى أن يُربط الموقع بالخادم.</p>');
    $('#auUp').onclick = function () { authModal(role, 'up'); };
    if ($('#auRS')) { $('#auRS').onclick = function () { authModal('student', 'up'); }; $('#auRT').onclick = function () { authModal('teacher', 'up'); }; }
    $('#auIn').onclick = function () { authModal(role, 'in'); };
    $('#auBack').onclick = function () { closeModal(); roleScreen(); };
    if ($('#auGuest')) $('#auGuest').onclick = function () { Auth.guest('student', ''); enterSite(); };
    $('#auForm').onsubmit = function (e) {
      e.preventDefault(); $('#auGo').disabled = true; $('#auMsg').textContent = '';
      var p = signup ? Auth.signUp(role, $('#auName').value, $('#auUser').value, $('#auPass').value) : Auth.signIn($('#auUser').value, $('#auPass').value);
      p.then(function () { location.reload(); }, function (err) { $('#auGo').disabled = false; $('#auMsg').textContent = Auth.ERR[err.code] || 'حدث خطأ، حاول مرة أخرى'; });
    };
    setTimeout(function () { var f = $('#auName') || $('#auUser'); if (f) f.focus(); }, 50);
  }
  function enterSite() { closeModal(); applyRole(); if (homeFor()) return; go('home'); startAttract(); loadTeacherSchool(); }
  function accountMenu() {
    var s = Auth.session(); if (!s) return roleScreen();
    var lbl = ROLE_AR[s.role] || 'طالب';
    openModal('<span class="kicker">' + lbl + (s.guest ? ' · دون حساب' : '') + '</span><h2>' + esc(s.name || lbl) + '</h2>' +
      (s.username ? '<p class="sub" dir="ltr">' + (s.cloud ? '' : '@') + esc(s.username) + '</p>' : '') +
      (s.role === 'student' && s.cloud && !s.guest ? '<div class="row" style="margin-bottom:8px"><button class="btn sun" id="acFamily">وليّ أمري</button></div>' : '') +
      ((s.role === 'parent' || s.role === 'school') && s.cloud ? '<div class="row" style="margin-bottom:8px"><button class="btn main" id="acMine">' + (s.role === 'school' ? 'صفحة المدرسة' : 'صفحة وليّ الأمر') + '</button><button class="btn" id="acGames">الألعاب</button></div>' : '') +
      '<div class="row"><button class="btn" id="acSwitch">' + (s.guest ? 'إنشاء حساب أو تسجيل الدخول' : 'تبديل الحساب أو الدور') + '</button><button class="btn ghost" id="acOut">تسجيل الخروج</button><button class="btn ghost" id="acNo">إغلاق</button></div>');
    $('#acSwitch').onclick = function () { Auth.signOut().then(function () { location.reload(); }); };
    $('#acOut').onclick = function () { Auth.signOut().then(function () { location.reload(); }); };
    $('#acNo').onclick = closeModal;
    if ($('#acMine')) $('#acMine').onclick = function () { closeModal(); homeFor(); };
    if ($('#acFamily')) $('#acFamily').onclick = function () { familyStudent(); };
    if ($('#acGames')) $('#acGames').onclick = function () { closeModal(); go('home'); };
  }
  function initRoles() {
    // a student goes straight in without an account (like joining a class game); an account stays optional to keep progress. A teacher needs an account.
    $$('#role [data-role]').forEach(function (b) { b.onclick = function () { AFAL.audio.init(); AFAL.audio.click(); var r = b.getAttribute('data-role'); if (!cloudOn() && r === 'student') { Auth.guest('student', ''); enterSite(); return; } authModal(r, cloudOn() ? 'in' : 'up'); }; });
    $('#roleCode').addEventListener('submit', function (e) { e.preventDefault(); var c = $('#roleCodeIn').value.trim(); if (!c) { $('#roleCodeIn').focus(); return; } AFAL.audio.init(); Auth.guest('student', ''); enterSite(); enterCode(c); });
    $('#accBtn').onclick = accountMenu; $('#accSet').onclick = accountMenu;
    // dev / test hook: ?as=student|teacher starts a session without the forms (automated tests only)
    var as = /[?&]as=(student|teacher)/.exec(location.search); if (as && Auth.role() !== as[1]) Auth.guest(as[1], as[1] === 'teacher' ? 'معلّم تجريبي' : '');
    // an exam link is for a student: open it straight away, no role screen
    if (!Auth.session() && /[#&](x|r)=/.test(location.hash)) Auth.guest('student', '');
    applyRole();
    if (!Auth.session()) roleScreen();
  }

  /* ---------- boot ---------- */
  function boot() {
    AFAL.version = '1.0.0';
    refreshPills(); renderTiles(); startAttract();
    initRoles(); openFromLink(); initLang();
    if (!/[#&](x|r)=/.test(location.hash)) homeFor();
    // a teacher coming back from Google: turn the server sign-in into the site's session
    var hadSession = !!Auth.session();
    if (AFAL.cloud && AFAL.cloud.online() && AFAL.cloud.adopt) AFAL.cloud.adopt().then(function (s) {
      if (s) { applyRole(); enterSite(); toast('أهلًا بك'); }
      else if (hadSession && !Auth.session()) { applyRole(); roleScreen(); }   // the sign-in ended (not remembered)
      else { loadTeacherSchool(); }
    });
    if (AFAL.ads) { AFAL.ads.mountAll(D); AFAL.ads.guard(); }

    // dev hook for automated play tests (does nothing for players)
    g.AFAL_DEV = { school: function (d) { schoolInfo = d.info; sc.ov = d.ov; sc.bank = d.bank || []; if (d.tab) sc.tab = d.tab; stopAttract(); closeModal(); show('school'); pageBar('#sc'); renderSchoolBar(); renderSchool(); }, parent: function (kids, fam) { stopAttract(); closeModal(); show('parent'); pageBar('#pa'); renderParent(kids, fam || { children: [] }); }, family: function (fam) { familyStudentModal(fam); }, room: function () { return room; }, openRoom: openRoom, go: go, preLevel: preLevel, startSolo: startSolo, startLocal: startLocal, current: function () { return current; }, seats: seats, setGame: function (id) { curGame = id; mGame = id; }, openExamCode: openExamCode, GAMES: GAMES };
  }
  var fontsReady = D.fonts && D.fonts.load ? Promise.all([D.fonts.load('400 20px Lalezar'), D.fonts.load('900 20px Cairo'), D.fonts.load('700 20px Cairo')]) : Promise.resolve();
  Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 1500); })]).then(boot, boot);
})(window);
