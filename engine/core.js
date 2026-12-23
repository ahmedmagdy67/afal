/* AFAL Engine core: namespace, seeded RNG, Arabic helpers, local save, economy.
   Everything here is game-agnostic: every AFAL game uses the same save, coins and stars. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL = g.AFAL || {};
  AFAL.version = '0.1.0-dev';

  /* ---------- Seeded RNG (mulberry32) ---------- */
  function RNG(seed) { this.s = (seed >>> 0) || 1; }
  RNG.prototype.next = function () {
    var t = (this.s += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  RNG.prototype.int = function (a, b) { return a + Math.floor(this.next() * (b - a + 1)); };
  RNG.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };
  RNG.prototype.chance = function (p) { return this.next() < p; };
  RNG.prototype.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(this.next() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  AFAL.RNG = RNG;
  AFAL.hash = function (str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* ---------- Arabic helpers ---------- */
  var AR = AFAL.ar = {};
  AR.stripDiacritics = function (s) { return s.replace(/[ً-ْٰـ]/g, ''); };
  AR.firstLetter = function (word) {
    var w = AR.stripDiacritics(word).trim();
    var c = w.charAt(0);
    if (c === 'أ' || c === 'إ' || c === 'آ') c = 'ا';
    return c;
  };
  AR.letterName = {
    'ا': 'الألف', 'ب': 'الباء', 'ت': 'التاء', 'ث': 'الثاء', 'ج': 'الجيم', 'ح': 'الحاء', 'خ': 'الخاء', 'د': 'الدال', 'ذ': 'الذال',
    'ر': 'الراء', 'ز': 'الزاي', 'س': 'السين', 'ش': 'الشين', 'ص': 'الصاد', 'ض': 'الضاد', 'ط': 'الطاء', 'ظ': 'الظاء', 'ع': 'العين',
    'غ': 'الغين', 'ف': 'الفاء', 'ق': 'القاف', 'ك': 'الكاف', 'ل': 'اللام', 'م': 'الميم', 'ن': 'النون', 'ه': 'الهاء', 'و': 'الواو', 'ي': 'الياء'
  };
  /* Arabic noun after a number: 1 -> singular, 2 -> dual, 3..10 -> plural, 11+ -> singular (accusative) */
  var NOUNS = {
    q: ['سؤال', 'سؤالان', 'أسئلة', 'سؤالًا'], st: ['طالب', 'طالبان', 'طلاب', 'طالبًا'], grp: ['مجموعة', 'مجموعتان', 'مجموعات', 'مجموعة'],
    word: ['كلمة', 'كلمتان', 'كلمات', 'كلمة'], res: ['نتيجة', 'نتيجتان', 'نتائج', 'نتيجة'], coin: ['عملة', 'عملتان', 'عملات', 'عملة'],
    pt: ['نقطة', 'نقطتان', 'نقاط', 'نقطة'], min: ['دقيقة', 'دقيقتان', 'دقائق', 'دقيقة'], sec: ['ثانية', 'ثانيتان', 'ثوانٍ', 'ثانية'],
    ok: ['إجابة صحيحة', 'إجابتان صحيحتان', 'إجابات صحيحة', 'إجابة صحيحة'], pass: ['ناجح', 'ناجحان', 'ناجحين', 'ناجحًا'],
    att: ['محاولة', 'محاولتان', 'محاولات', 'محاولة'], pl: ['لاعب', 'لاعبان', 'لاعبين', 'لاعبًا']
  };
  AR.count = function (n, noun) {
    var f = NOUNS[noun] || [noun, noun, noun, noun], d = AR.toArabicDigits(n), a = Math.abs(n) % 100;
    if (n === 1) return f[0] + ' واحد'.replace(' واحد', f[0].slice(-1) === 'ة' ? ' واحدة' : ' واحد');
    if (n === 2) return f[1];
    if (a >= 3 && a <= 10) return d + ' ' + f[2];
    return d + ' ' + f[3];
  };
  AR.toArabicDigits = function (n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };

  /* ---------- Local save (one record for the whole AFAL platform) ---------- */
  function KEY() { return AFAL.auth ? AFAL.auth.saveKey() : 'afal.save.v1'; }   // one save per signed-in account (engine/auth.js)
  function defaults() {
    return {
      v: 1, coins: 0, totalStars: 0,
      games: {},                       // per-game progress: { sortfactory: { unlocked: 1, stars: {1:3,...}, best: {} } }
      inventory: { freeze: 2, valve: 2 },
      owned: { 'belt-classic': true }, equipped: { belt: 'belt-classic' },
      settings: { sound: true, music: true, haptics: true, reduceMotion: false },
      stats: { played: 0, sorted: 0, correct: 0, seconds: 0 }
    };
  }
  var mem = null; // fallback if localStorage is blocked
  var Save = AFAL.save = {
    data: null,
    load: function () {
      var raw = null;
      try { raw = g.localStorage.getItem(KEY()); } catch (e) { raw = mem; }
      var d = defaults();
      if (raw) { try { var p = JSON.parse(raw); for (var k in p) d[k] = p[k]; } catch (e) { /* corrupted: keep defaults */ } }
      this.data = d; return d;
    },
    write: function () {
      var s = JSON.stringify(this.data);
      try { g.localStorage.setItem(KEY(), s); } catch (e) { mem = s; }
    },
    game: function (id) {
      var gm = this.data.games[id];
      if (!gm) gm = this.data.games[id] = { unlocked: 1, stars: {}, best: {} };
      return gm;
    },
    reset: function () { this.data = defaults(); this.write(); }
  };

  /* ---------- Economy: coins, stars, shop ---------- */
  AFAL.economy = {
    addCoins: function (n) { Save.data.coins = Math.max(0, Save.data.coins + Math.round(n)); Save.write(); AFAL.emit('coins', Save.data.coins); },
    spend: function (n) { if (Save.data.coins < n) return false; Save.data.coins -= n; Save.write(); AFAL.emit('coins', Save.data.coins); return true; },
    /* records a level result; returns {newStars, gainedStars, firstClear} */
    recordLevel: function (gameId, level, stars, score) {
      var gm = Save.game(gameId);
      var prev = gm.stars[level] || 0;
      var gained = Math.max(0, stars - prev);
      if (stars > prev) gm.stars[level] = stars;
      if (!gm.best[level] || score > gm.best[level]) gm.best[level] = score;
      var first = prev === 0 && stars > 0;
      if (stars > 0 && gm.unlocked <= level) gm.unlocked = level + 1;
      Save.data.totalStars += gained;
      Save.write();
      return { gainedStars: gained, firstClear: first, prevStars: prev };
    },
    useItem: function (id) { var inv = Save.data.inventory; if (!inv[id]) return false; inv[id]--; Save.write(); return true; },
    buy: function (item) {
      if (item.kind === 'consumable') {
        if (!this.spend(item.price)) return false;
        Save.data.inventory[item.id] = (Save.data.inventory[item.id] || 0) + (item.qty || 1); Save.write(); return true;
      }
      if (Save.data.owned[item.id]) { Save.data.equipped[item.slot] = item.id; Save.write(); return true; }
      if (!this.spend(item.price)) return false;
      Save.data.owned[item.id] = true; Save.data.equipped[item.slot] = item.id; Save.write(); return true;
    }
  };

  /* ---------- Tiny event bus ---------- */
  var subs = {};
  AFAL.on = function (ev, fn) { (subs[ev] = subs[ev] || []).push(fn); };
  AFAL.emit = function (ev, data) { (subs[ev] || []).forEach(function (fn) { fn(data); }); };
})(window);
