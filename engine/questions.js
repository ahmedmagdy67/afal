/* AFAL questions: the 3 question types every AFAL game understands, and how a level or an exam
   is split into "segments" (scenes). Each game turns each type into its own mechanic:
     cat : categories (sort / match)          tf : true-false statements          mcq : multiple choice
   A segment = {type, k, bins|dynamic choices, target or queue, gen(rng) -> item}.
   An item   = {text (full question), short (label on the game object), key (right answer), choices?, why} */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar;
  var Q = AFAL.questions = {};
  var TF_BINS = [{ key: 't', label: 'صواب ✔' }, { key: 'f', label: 'خطأ ✘' }];
  Q.TF_BINS = TF_BINS;
  Q.TYPE_NAME = { cat: 'تصنيف', tf: 'صواب وخطأ', mcq: 'اختيار من متعدد' };

  /* ---------- items generated from a category rule (campaign levels) ---------- */
  function catItem(seg, rng, recent) {
    var R = seg.rule, it, tries = 0;
    do {
      if (seg.intruder && R.intruders.length && rng.chance(seg.intruder)) it = { text: rng.pick(R.intruders), key: null };
      else { var cls = rng.pick(R.items); it = { text: rng.pick(cls.list), key: cls.key }; }
      tries++;
    } while (recent && recent.indexOf(it.text) >= 0 && tries < 8);
    it.short = it.text; it.why = R.explain(it);
    return it;
  }
  function labelOf(R, key) { for (var i = 0; i < R.bins.length; i++) if (R.bins[i].key === key) return R.bins[i].label; return ''; }
  function tfFromRule(seg, rng) {
    var R = seg.rule, cls = rng.pick(R.items), word = rng.pick(cls.list), truth = rng.chance(0.5), label;
    if (truth) label = labelOf(R, cls.key);
    else { var others = R.bins.filter(function (b) { return b.key !== cls.key; }); label = rng.pick(others).label; }
    return { text: '«' + word + '» ضمن «' + label + '»', short: word, key: truth ? 't' : 'f',
      why: '«' + word + '» ضمن «' + labelOf(R, cls.key) + '»، فالعبارة ' + (truth ? 'صائبة' : 'خاطئة') };
  }
  function mcqFromRule(seg, rng) {
    var R = seg.rule, k = seg.k;
    if (rng.chance(0.5)) {
      // «word» belongs to which group?
      var cls = rng.pick(R.items), word = rng.pick(cls.list);
      var labels = rng.shuffle(R.bins.map(function (b) { return b; })).slice(0, k);
      if (!labels.some(function (b) { return b.key === cls.key; })) labels[0] = R.bins.filter(function (b) { return b.key === cls.key; })[0];
      labels = rng.shuffle(labels);
      var a = 0; labels.forEach(function (b, i) { if (b.key === cls.key) a = i; });
      return { text: '«' + word + '» ضمن أي مجموعة؟', short: word, choices: labels.map(function (b) { return b.label; }), key: 'c' + a, why: 'الإجابة: «' + labels[a].label + '»' };
    }
    // which word belongs to «group»?
    var target = rng.pick(R.items), right = rng.pick(target.list), wrong = [];
    var pool = [];
    R.items.forEach(function (c) { if (c.key !== target.key) pool = pool.concat(c.list); });
    pool = rng.shuffle(pool);
    for (var i = 0; i < pool.length && wrong.length < k - 1; i++) if (wrong.indexOf(pool[i]) < 0 && target.list.indexOf(pool[i]) < 0) wrong.push(pool[i]);
    var ch = rng.shuffle([right].concat(wrong)), idx = ch.indexOf(right);
    return { text: 'أي كلمة ضمن «' + labelOf(R, target.key) + '»؟', short: '؟', choices: ch, key: 'c' + idx, why: 'الإجابة: «' + right + '»' };
  }

  /* campaign: segments built from a bank rule */
  Q.campaignSegments = function (rule, plan, rng) {
    return plan.map(function (p) {
      if (p.type === 'tf') return { type: 'tf', k: 2, bins: TF_BINS, rule: rule, target: p.target, gen: tfFromRule };
      if (p.type === 'mcq') return { type: 'mcq', k: Math.max(2, Math.min(4, rule.bins.length, p.k || 3)), rule: rule, target: p.target, gen: mcqFromRule };
      return { type: 'cat', k: rule.bins.length, bins: rule.bins, rule: rule, target: p.target, intruder: p.intruder || 0, gen: catItem };
    });
  };
  Q.next = function (seg, rng, recent) {
    if (seg.queue) return seg.queue[seg.qi++] || null;
    return seg.gen(seg, rng, recent);
  };
  Q.segDone = function (seg, done) { return seg.queue ? seg.qi >= seg.queue.length : done >= seg.target; };
  Q.segSize = function (seg) { return seg.queue ? seg.queue.length : seg.target; };

  /* ---------- teacher sets: parse / validate ---------- */
  function splitItems(s) { return s.split(/[،,؛;\n]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  /* One textarea, one question per line:
       فواكه: تفاح، موز، عنب            -> a category (a few lines = a sorting block)
       صح: الشمس نجم  /  غلط: الحوت سمكة -> true / false
       س: عاصمة مصر؟ | القاهرة* | أسوان  -> multiple choice, * marks the right answer */
  Q.parse = function (text) {
    var groups = [], tf = [], mcq = [], errors = [];
    text.split('\n').forEach(function (raw, ln) {
      var line = raw.trim(); if (!line) return;
      var m;
      if ((m = line.match(/^(صح|صحيح|صواب|غلط|خطأ|خطا|خاطئ|true|false|t|f)\s*[:：]\s*(.+)$/i))) { tf.push({ s: m[2].trim(), a: /^(صح|صواب|true|t)$/i.test(m[1]) || /^صحيح$/.test(m[1]) }); return; }
      if (/^(س|q)\s*[:：]/i.test(line) || line.indexOf('|') >= 0) {
        var parts = line.replace(/^(س|q)\s*[:：]\s*/i, '').split('|').map(function (x) { return x.trim(); }).filter(Boolean);
        var q = parts.shift(), a = -1, c = parts.map(function (x, i) { if (/\*$|^\*/.test(x)) { a = i; return x.replace(/\*/g, '').trim(); } return x; });
        if (!q || c.length < 2) errors.push('سطر ' + (ln + 1) + ': يحتاج السؤال إلى اختيارين على الأقل يفصل بينهما |');
        else if (c.length > 4) errors.push('سطر ' + (ln + 1) + ': الحد الأقصى 4 اختيارات');
        else if (a < 0) errors.push('سطر ' + (ln + 1) + ': ضع نجمة * بجانب الإجابة الصحيحة');
        else mcq.push({ q: q, c: c, a: a });
        return;
      }
      if ((m = line.match(/^([^:：]+)[:：](.+)$/))) {
        var items = splitItems(m[2]);
        if (items.length < 2) errors.push('سطر ' + (ln + 1) + ': المجموعة «' + m[1].trim() + '» تحتاج إلى كلمتين على الأقل');
        else groups.push({ label: m[1].trim(), items: items });
        return;
      }
      errors.push('سطر ' + (ln + 1) + ': غير مفهوم. اكتب «مجموعة: كلمات» أو «صواب: عبارة» أو «س: سؤال | اختيار* | اختيار»');
    });
    return { groups: groups, tf: tf, mcq: mcq, errors: errors };
  };
  Q.validate = function (set) {
    var errs = [], warn = [];
    var g2 = set.groups || [];
    if (g2.length === 1) errs.push('يحتاج التصنيف إلى مجموعتين على الأقل');
    var seen = {};
    g2.forEach(function (gr) { gr.items.forEach(function (t) { if (seen[t] && seen[t] !== gr.label) errs.push('«' + t + '» موجودة في «' + seen[t] + '» و«' + gr.label + '»'); seen[t] = gr.label; }); });
    if (!g2.length && !(set.tf || []).length && !(set.mcq || []).length) errs.push('لا توجد أسئلة بعد');
    if (g2.length > 4) warn.push('أكثر من 4 مجموعات: ستُقسَّم على أكثر من مشهد تصنيف');
    return { errors: errs, warnings: warn };
  };
  Q.toText = function (set) {
    var out = [];
    var en = AFAL.i18n && AFAL.i18n.lang !== 'ar';   // labels the teacher types in the current language (the parser accepts both)
    (set.groups || []).forEach(function (gr) { out.push(gr.label + ': ' + gr.items.join(en ? ', ' : '، ')); });
    (set.tf || []).forEach(function (t) { out.push((t.a ? (en ? 'True: ' : 'صواب: ') : (en ? 'False: ' : 'خطأ: ')) + t.s); });
    (set.mcq || []).forEach(function (m) { out.push((en ? 'Q: ' : 'س: ') + m.q + ' | ' + m.c.map(function (c, i) { return c + (i === m.a ? '*' : ''); }).join(' | ')); });
    return out.join('\n');
  };
  Q.count = function (set) {
    var n = 0; (set.groups || []).forEach(function (gr) { n += gr.items.length; });
    return { cat: n, tf: (set.tf || []).length, mcq: (set.mcq || []).length, total: n + (set.tf || []).length + (set.mcq || []).length };
  };

  /* exam: segments with fixed queues built from a teacher set */
  Q.examSegments = function (set, cfg, rng, game) {
    var segs = [], cnt = Q.count(set), total = cnt.total;
    if (AFAL.i18n) AFAL.i18n.addContentSet(set);   // teacher content is never translated, even if it looks like a UI word
    var want = cfg.count && cfg.count < total ? cfg.count : total;
    function take(arr, n) { var a = cfg.shuffle ? rng.shuffle(arr) : arr.slice(); return a.slice(0, n); }
    function share(n) { return Math.max(n ? 1 : 0, Math.round(want * n / total)); }
    // categories: chunks of up to 4 groups
    var groups = set.groups || [];
    var nChunks = Math.ceil(groups.length / 4), start = 0;
    for (var ci = 0; ci < nChunks && groups.length >= 2; ci++) {
      var size = Math.ceil((groups.length - start) / (nChunks - ci));
      var chunk = groups.slice(start, start + size), i = start; start += size;
      var bins = chunk.map(function (gr, j) { return { key: 'g' + (i + j), label: gr.label }; });
      var items = [], catN = 0;
      chunk.forEach(function (gr, j) { catN += gr.items.length; gr.items.forEach(function (t) { items.push({ text: t, short: t, key: 'g' + (i + j), why: '«' + t + '» ضمن «' + gr.label + '»' }); }); });
      segs.push({ type: 'cat', k: bins.length, bins: bins, queue: take(items, share(catN)), qi: 0 });
    }
    if (cnt.tf) segs.push({ type: 'tf', k: 2, bins: TF_BINS, qi: 0, queue: take(set.tf, share(cnt.tf)).map(function (t) {
      return { text: t.s, short: t.s.split(' ').slice(0, 2).join(' ') + (t.s.split(' ').length > 2 ? '…' : ''), key: t.a ? 't' : 'f', why: '«' + t.s + '»: ' + (t.a ? 'صواب' : 'خطأ') };
    }) });
    if (cnt.mcq) {
      var kMax = 2; set.mcq.forEach(function (m) { kMax = Math.max(kMax, m.c.length); });
      segs.push({ type: 'mcq', k: kMax, qi: 0, queue: take(set.mcq, share(cnt.mcq)).map(function (m) {
        var order = m.c.map(function (c, i) { return i; }); if (cfg.shuffle) order = rng.shuffle(order);
        var ch = order.map(function (i) { return m.c[i]; }), a = order.indexOf(m.a);
        return { text: m.q, short: '؟', choices: ch, key: 'c' + a, why: 'الإجابة: «' + m.c[m.a] + '»' };
      }) });
    }
    if (cfg.shuffle && segs.length > 1) segs = rng.shuffle(segs);
    return segs;
  };

  /* ---------- compact share codes (exam -> code, result -> code). Work without a server. ---------- */
  function b64u(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; var s = atob(str), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function pipe(bytes, Stream, mode) {
    var cs = new Stream(mode), w = cs.writable.getWriter(); w.write(bytes); w.close();
    return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  var canZip = typeof g.CompressionStream === 'function';
  Q.encode = function (prefix, obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (!canZip) return Promise.resolve(prefix + '0' + b64u(bytes));
    return pipe(bytes, g.CompressionStream, 'deflate-raw').then(function (z) { return prefix + '1' + b64u(z); });
  };
  Q.decode = function (prefix, code) {
    code = (code || '').replace(/\s+/g, '');
    if (code.indexOf(prefix) !== 0) return Promise.reject(new Error('bad'));
    var kind = code.charAt(prefix.length), body; try { body = unb64u(code.slice(prefix.length + 1)); } catch (e) { return Promise.reject(e); }
    var p = kind === '1' ? pipe(body, g.DecompressionStream, 'deflate-raw') : Promise.resolve(body);
    return p.then(function (b) { return JSON.parse(new TextDecoder().decode(b)); });
  };
})(window);
