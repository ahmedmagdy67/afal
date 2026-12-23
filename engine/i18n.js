/* AFAL i18n: one language layer for the whole platform, inherited by every game without changes in the game.
   - Arabic (فصحى) is the source language: UI strings are written in Arabic in the code and used as keys.
   - Other languages register a dictionary  Arabic -> translation  (lang/en.js). Numbers are placeholders:
     "سؤال {n} من {n}" -> "Question {n} of {n}". Parts joined by " · " or "، " are translated part by part.
   - DOM text, placeholders, aria-labels and titles are translated as they appear (MutationObserver), and canvas
     text is translated where the games draw it (fillText / strokeText / measureText), so games need no edits.
   - Learning content (teacher questions, the Arabic word bank, names) is never in the dictionary, so it stays as is.
   - Direction: <html dir> follows the language (rtl / ltr). Digits: Western (Latin) digits in every language.
   Add a language: copy lang/en.js, translate the values, add <script src="lang/xx.js">. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, D = g.document;
  var LANGS = { ar: { code: 'ar', name: 'العربية', dir: 'rtl', dict: {} } };
  var KEY = 'afal.lang2', cache = {}, misses = {}, observer = null;
  var AR_RE = /[؀-ۿ]/, NUM_RE = /[0-9٠-٩]+(?:[.,:\/][0-9٠-٩]+)*/g;
  function latin(s) { return String(s).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }); }
  function pick() {
    var m = /[#&?]lang=([a-z]{2})/.exec(g.location ? g.location.href : ''); if (m) return m[1];
    try { return g.localStorage.getItem(KEY) || 'ar'; } catch (e) { return 'ar'; }
  }
  var I = AFAL.i18n = {
    LANGS: LANGS, lang: 'ar', misses: misses, collect: false,
    /* register a language, or add more strings to one: a game can ship its own file (games/<id>/lang.<code>.js)
       that calls register(code, meta, dict) again; the dictionaries are merged, the first meta wins */
    register: function (code, meta, dict) {
      var L = LANGS[code] || (LANGS[code] = { code: code, name: meta.name, dir: meta.dir || 'ltr', dict: {} });
      for (var k in (dict || {})) if (dict.hasOwnProperty(k)) L.dict[k] = dict[k];
      cache = {}; if (code === I.lang && D.body) apply();
    },
    list: function () { return Object.keys(LANGS).map(function (k) { return LANGS[k]; }); },
    dir: function () { return (LANGS[I.lang] || LANGS.ar).dir; },
    isRTL: function () { return I.dir() === 'rtl'; },
    set: function (code) { if (!LANGS[code]) return; try { g.localStorage.setItem(KEY, code); } catch (e) {} var h = g.location.href.replace(/([#&?])lang=[a-z]{2}&?/, '$1'); g.location.replace(h); g.location.reload(); },
    /* translate one UI string (Arabic source) to the current language; unknown strings come back unchanged */
    t: function (s) {
      if (I.lang === 'ar' || s == null) return s;
      s = String(s); if (!AR_RE.test(s)) return s;
      if (cache.hasOwnProperty(s)) return cache[s];
      return (cache[s] = tr(s));
    }
  };
  /* learning content (word bank, teacher sets) is never translated: a bank word like «القمر» or «اسم»
     must stay as it is even when the same word is also a UI label somewhere else */
  var content = {}, bankDone = false;
  function addC(x) { if (x != null && x !== '') content[String(x).trim()] = 1; }
  /* a UI label that is also a bank word (e.g. the power «عاصفة», the group «القمر»): translate it anyway */
  I.ui = function (s) { if (I.lang === 'ar' || s == null) return s; force = true; try { var r = tr(String(s)); } finally { force = false; } return r; };
  I.addContent = function (list) { (list || []).forEach(addC); };
  I.addContentSet = function (set) {
    if (!set) return;
    (set.groups || []).forEach(function (gr) { addC(gr.label); addC(gr.hint); (gr.items || []).forEach(addC); });
    (set.tf || []).forEach(function (t) { addC(t.s); });
    (set.mcq || []).forEach(function (m) { addC(m.q); (m.c || []).forEach(addC); });
  };
  function bankContent() {
    if (bankDone || !AFAL.bank) return; bankDone = true;
    (AFAL.bank.vocab || []).forEach(function (c) { addC(c.label); (c.items || []).forEach(addC); });
    (AFAL.bank.sets || []).forEach(function (s) { I.addContentSet(s); });
  }
  var Q_RE = /«([^«»]*)»/g;
  function fill(t, nums, qs) { var i = 0, j = 0; return t.replace(/\{n\}/g, function () { return nums[i++] || ''; }).replace(/\{q\}/g, function () { var q = qs[j++] || ''; var u = lookup(q); return '“' + (u != null ? u : q) + '”'; }); }
  function lookup(core) {
    if (!force && content.hasOwnProperty(core)) return null;
    var dict = (LANGS[I.lang] || {}).dict || {};
    if (dict.hasOwnProperty(core)) return dict[core];
    var nums = [], qs = [];
    var key = core.replace(NUM_RE, function (n) { nums.push(latin(n)); return '{n}'; });
    if (nums.length && dict.hasOwnProperty(key)) return fill(dict[key], nums, qs);
    // room / exam codes written in Latin capitals:  "غرفة ABCDE"
    var codes = [], key3 = core.replace(/\b[A-Z0-9]{4,}\b/g, function (c) { codes.push(c); return '{n}'; });
    if (codes.length && dict.hasOwnProperty(key3)) return fill(dict[key3], codes, qs);
    // quoted learning content  «...»  stays as it is:  "«{q}» من أي مجموعة؟"
    var nums2 = [], key2 = core.replace(Q_RE, function (m, q) { qs.push(q); return '{q}'; });
    if (qs.length) { key2 = key2.replace(NUM_RE, function (n) { nums2.push(latin(n)); return '{n}'; }); if (dict.hasOwnProperty(key2)) return fill(dict[key2], nums2, qs); }
    return null;
  }
  var SEPS = ['  ·  ', ' · ', '، ', ' – ', ' - ', ': ', ' | '];
  function trCore(core, depth) {
    var out = lookup(core); if (out != null) return out;
    // leading bullet / list number:  "• ..."  "12. ..."
    var pre = /^((?:•\s*)|(?:[0-9٠-٩]+\.\s+))([\s\S]+)$/.exec(core);
    if (pre) { var r0 = trCore(pre[2], depth); if (r0 != null) return latin(pre[1]) + r0; }
    // trailing / leading punctuation like «…», «؟», «!», «:» around a known string
    var pm = /^([«"(]*)([\s\S]+?)([…؟?!:.»")]*)$/.exec(core);
    if (pm && (pm[1] || pm[3])) { var r2 = lookup(pm[2]); if (r2 != null) return pm[1].replace(/«/g, '“') + r2 + pm[3].replace(/؟/g, '?').replace(/»/g, '”'); }
    if (depth > 3) return null;
    // "<name> (<details>)": the name may be content, the details are UI
    var pp = /^([\s\S]*?)\s*\(([^()]+)\)$/.exec(core);
    if (pp && pp[1]) { var ri = trCore(pp[2], depth + 1); if (ri != null) { var rn = trCore(pp[1], depth + 1); return (rn != null ? rn : pp[1]) + ' (' + ri + ')'; } }
    for (var k = 0; k < SEPS.length; k++) {
      var sp = SEPS[k]; if (core.indexOf(sp) < 0) continue;
      var parts = core.split(sp), ok = 0;
      var done = parts.map(function (p) { var t = p.trim(); if (!t) return p; var r = trCore(t, depth + 1); if (r != null) { ok++; return r; } return AR_RE.test(t) ? t : latin(t); });
      if (ok) return done.join(sp === '، ' ? ', ' : sp.trim() === '·' ? ' · ' : sp);
    }
    return null;
  }
  var force = false;
  function tr(s) {
    bankContent();
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    var out = trCore(core, 0);
    if (out == null) { if (I.collect && !misses[core]) { misses[core] = 1; try { console.log('I18N_MISS:' + core); } catch (e) {} } return s; }
    return m[1] + out + m[3];
  }
  /* digits follow the language */
  var toAD = AFAL.ar.toArabicDigits;
  AFAL.ar.toArabicDigits = function (n) { return latin(n); };   // Western digits in every language (decided for consistency with keyboard keys and to avoid ٠ vs ·)

  /* ---- DOM ---- */
  var ATTRS = ['placeholder', 'aria-label', 'title'];
  function skip(el) { for (var e = el; e && e.nodeType === 1; e = e.parentNode) { var t = e.tagName; if (t === 'TEXTAREA' || t === 'CODE' || t === 'SCRIPT' || t === 'STYLE' || e.hasAttribute('data-noi18n')) return true; } return false; }
  function trText(node) {
    if (node.__i18nOut === node.data) return;                // our own write
    if (!AR_RE.test(node.data) || skip(node.parentNode)) return;
    var out = I.t(node.data); if (out !== node.data) { node.__i18nOut = out; node.data = out; }
  }
  function trEl(el) {
    if (el.nodeType !== 1 || skip(el)) return;
    ATTRS.forEach(function (a) { var v = el.getAttribute(a); if (v && AR_RE.test(v)) { var o = I.t(v); if (o !== v) el.setAttribute(a, o); } });
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && AR_RE.test(el.value)) el.value = I.t(el.value);
  }
  function walk(root) {
    if (root.nodeType === 3) return trText(root);
    if (root.nodeType !== 1) return;
    trEl(root);
    var w = D.createTreeWalker(root, 5 /* element + text */, null), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) trText(n); else trEl(n); }
  }
  function apply() {
    var L = LANGS[I.lang] || LANGS.ar;
    D.documentElement.lang = L.code; D.documentElement.dir = L.dir; D.documentElement.classList.toggle('ltr', L.dir === 'ltr');
    cache = {};
    if (I.lang === 'ar') { if (observer) observer.disconnect(); return; }
    if (D.body) walk(D.body);
    if (!observer && g.MutationObserver) {
      observer = new MutationObserver(function (list) {
        list.forEach(function (m) {
          if (m.type === 'characterData') trText(m.target);
          else if (m.type === 'attributes') trEl(m.target);
          else m.addedNodes.forEach(walk);
        });
      });
    }
    if (observer && D.body) observer.observe(D.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    if (D.title) D.title = I.t(D.title);
  }
  I.apply = apply;

  /* ---- canvas: games draw Arabic UI strings; translate at draw / measure time, flip direction for LTR text ---- */
  var C2D = g.CanvasRenderingContext2D && g.CanvasRenderingContext2D.prototype;
  if (C2D) {
    ['fillText', 'strokeText'].forEach(function (fn) {
      var orig = C2D[fn];
      C2D[fn] = function (text) {
        if (I.lang === 'ar' || !AR_RE.test(text)) return orig.apply(this, arguments);
        var args = Array.prototype.slice.call(arguments); args[0] = I.t(text);
        if (I.dir() === 'ltr' && !AR_RE.test(args[0]) && this.direction === 'rtl') { this.direction = 'ltr'; var r = orig.apply(this, args); this.direction = 'rtl'; return r; }
        return orig.apply(this, args);
      };
    });
    var mt = C2D.measureText;
    C2D.measureText = function (text) { return mt.call(this, I.lang === 'ar' ? text : I.t(text)); };
  }

  I.lang = pick();                      // a language file registers itself right after this script
  I.collect = /i18ncollect/.test(g.location ? g.location.href : '');
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', apply); else apply();
})(window);
