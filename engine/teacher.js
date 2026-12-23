/* AFAL teacher layer (works on one device today, plugs into the room server later):
   - question sets (categories + true/false + multiple choice) written or pasted by the teacher
   - exams: a set + a game + rules (time, attempts, shuffle, pass mark, speed, mechanics)
   - exam code  -> the student plays it on any device (the code carries the questions)
   - result code -> the student sends it back; the teacher pastes it to add the row to the report
   Without a server results do not travel by themselves: they live on the device where the exam was played
   (auto-saved when it is the teacher's device) or come back as result codes. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, Q = AFAL.questions;
  function store() {
    var d = AFAL.save.data;
    if (!d.teacher) d.teacher = { sets: [], exams: [], results: [] };
    if (!d.student) d.student = { attempts: {} };
    return d;
  }
  function uid() { return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function recHash(rec) { var a = [rec.e, rec.n, rec.p, rec.c, rec.tot, rec.t, rec.a]; if (rec.gr != null) a.push('g' + rec.gr); return AFAL.hash(JSON.stringify(a)).toString(36); }
  function qhash(text) { return AFAL.hash(text).toString(36).slice(0, 5); }

  var T = AFAL.teacher = {
    sets: function () { return store().teacher.sets; },
    exams: function () { return store().teacher.exams; },
    results: function (examId) { return store().teacher.results.filter(function (r) { return !examId || r.e === examId; }); },
    getSet: function (id) { return T.sets().filter(function (s) { return s.id === id; })[0]; },
    getExam: function (id) { return T.exams().filter(function (s) { return s.id === id; })[0]; },
    saveSet: function (set) {
      var d = store(); if (!set.id) { set.id = uid(); set.created = Date.now(); d.teacher.sets.unshift(set); }
      else { var i = d.teacher.sets.findIndex(function (s) { return s.id === set.id; }); if (i >= 0) d.teacher.sets[i] = set; else d.teacher.sets.unshift(set); }
      set.updated = Date.now(); AFAL.save.write(); return set;
    },
    deleteSet: function (id) { var d = store(); d.teacher.sets = d.teacher.sets.filter(function (s) { return s.id !== id; }); AFAL.save.write(); },
    saveExam: function (ex) {
      var d = store(); if (!ex.id) { ex.id = uid(); ex.created = Date.now(); d.teacher.exams.unshift(ex); }
      else { var i = d.teacher.exams.findIndex(function (s) { return s.id === ex.id; }); if (i >= 0) d.teacher.exams[i] = ex; else d.teacher.exams.unshift(ex); }
      AFAL.save.write(); return ex;
    },
    deleteExam: function (id) { var d = store(); d.teacher.exams = d.teacher.exams.filter(function (s) { return s.id !== id; }); d.teacher.results = d.teacher.results.filter(function (r) { return r.e !== id; }); AFAL.save.write(); },
    /* built-in starting points from the shared bank */
    templates: function () {
      var out = [];
      var sep = AFAL.bank.lang() === 'ar' ? '، ' : ', ';
      AFAL.bank.sets.forEach(function (s) { if (s.groups) out.push({ id: s.id, title: s.title, text: s.groups.map(function (gr) { return gr.label + ': ' + gr.items.join(sep); }).join('\n') }); });
      AFAL.bank.vocab.forEach(function (c) { out.push({ id: 'v:' + c.key, title: 'مفردات: ' + c.label, text: c.label + ': ' + c.items.join(sep) }); });
      return out;
    },
    defaultCfg: function () { return { isExam: true, timeLimit: 300, attempts: 1, shuffle: true, pass: 60, count: 0, speed: 2, mods: { golden: false, swap: false, fog: false, rush: false }, lives: 0, review: true, groups: 0, groupMax: 15, assign: 'auto' }; },

    /* exam -> payload with the questions inside, so any device can play it */
    payload: function (ex) {
      var set = T.getSet(ex.setId);
      return { v: 1, id: ex.id, t: ex.title, g: ex.game, set: { title: set.title, groups: set.groups || [], tf: set.tf || [], mcq: set.mcq || [] }, cfg: ex.cfg };
    },
    examCode: function (ex) { return Q.encode('AFX', T.payload(ex)); },
    readExamCode: function (code) { return Q.decode('AFX', code); },
    level: function (gameId, payload, seed) { var cfg = {}; for (var k in payload.cfg) cfg[k] = payload.cfg[k]; cfg.title = payload.t; return AFAL.levels.exam(gameId, payload.set, cfg, seed); },

    /* attempts are counted on this device, per exam and student name */
    attemptsUsed: function (examId, name) { var a = store().student.attempts[examId] || {}; return a[name.trim()] || 0; },
    useAttempt: function (examId, name) { var d = store(); var a = d.student.attempts[examId] = d.student.attempts[examId] || {}; a[name.trim()] = (a[name.trim()] || 0) + 1; AFAL.save.write(); return a[name.trim()]; },

    /* finished exam -> compact result record */
    makeResult: function (payload, name, res, attempt, group) {
      var rec = { e: payload.id, n: name.trim(), p: res.pct, c: res.correct, w: res.total - res.correct, tot: res.total, t: res.seconds, a: attempt, d: new Date().toISOString().slice(0, 10), g: payload.g,
        q: res.answers.map(function (x) { return [qhash(x.q), x.ok ? 1 : 0]; }), up: !!res.timeUp };
      if (group != null && group >= 0) rec.gr = group;
      if (res.room) rec.rm = res.room;
      rec.h = recHash(rec);
      return rec;
    },
    resultCode: function (rec) { return Q.encode('AFR', rec); },
    readResultCode: function (code) {
      return Q.decode('AFR', code).then(function (rec) {
        if (recHash(rec) !== rec.h) throw new Error('corrupt');
        return rec;
      });
    },
    addResult: function (rec) {
      var d = store(), dup = d.teacher.results.some(function (r) { return r.h === rec.h && r.e === rec.e; });
      if (dup) return false; d.teacher.results.push(rec); AFAL.save.write(); return true;
    },
    /* per-question report for an exam */
    questionStats: function (ex) {
      var set = T.getSet(ex.setId) || { groups: [], tf: [], mcq: [] }, texts = {};
      (set.groups || []).forEach(function (gr) { gr.items.forEach(function (t) { texts[qhash(t)] = { text: t, type: 'تصنيف: ' + gr.label }; }); });
      (set.tf || []).forEach(function (t) { texts[qhash(t.s)] = { text: t.s, type: 'صواب وخطأ' }; });
      (set.mcq || []).forEach(function (m) { texts[qhash(m.q)] = { text: m.q, type: 'اختيار من متعدد' }; });
      var agg = {};
      T.results(ex.id).forEach(function (r) { r.q.forEach(function (x) { var a = agg[x[0]] = agg[x[0]] || { ok: 0, n: 0 }; a.n++; a.ok += x[1]; }); });
      return Object.keys(agg).map(function (k) { var info = texts[k] || { text: '(سؤال حُذف من البنك)', type: '' }; return { text: info.text, type: info.type, n: agg[k].n, ok: agg[k].ok, pct: Math.round(agg[k].ok / agg[k].n * 100) }; })
        .sort(function (a, b) { return a.pct - b.pct; });
    },
    tsv: function (ex) {
      var rows = [['الاسم', 'المجموعة', 'الدرجة٪', 'النتيجة', 'صح', 'غلط', 'من', 'الوقت (ث)', 'المحاولة', 'التاريخ']];
      T.results(ex.id).forEach(function (r) { rows.push([r.n, T.groupLabel(ex, r.gr), r.p, r.p >= (ex.cfg.pass || 50) ? 'ناجح' : 'راسب', r.c, r.w, r.tot, r.t, r.a, r.d]); });
      var gs = T.groupStats(ex); if (gs.length) { rows.push([]); rows.push(['المجموعة', 'الترتيب', 'عدد الطلاب', 'متوسط الدرجة٪', 'مجموع الإجابات الصحيحة', 'ناجحين']); gs.forEach(function (x) { rows.push([x.name, x.rank, x.n, x.avg, x.correct, x.pass]); }); }
      rows.push([]); rows.push(['السؤال', 'النوع', 'نسبة الصواب٪', 'عدد الإجابات']);
      T.questionStats(ex).forEach(function (q) { rows.push([q.text, q.type, q.pct, q.n]); });
      return rows.map(function (r) { return r.join('\t'); }).join('\n');
    },
    groupLabel: function (ex, gr) { return gr == null || gr < 0 ? '' : AFAL.rooms.groupName(gr, ex.cfg && ex.cfg.groupNames); },
    /* per-group report: members, average %, total correct, passed; ranked by average % */
    groupStats: function (ex) {
      var by = {}; T.results(ex.id).forEach(function (r) { if (r.gr == null) return; var x = by[r.gr] = by[r.gr] || { g: r.gr, name: T.groupLabel(ex, r.gr), color: (AFAL.rooms.GROUPS[r.gr] || {}).color, n: 0, sum: 0, correct: 0, pass: 0, names: [] }; x.n++; x.sum += r.p; x.correct += r.c; if (r.p >= (ex.cfg.pass || 50)) x.pass++; x.names.push(r.n); });
      var list = Object.keys(by).map(function (k) { var x = by[k]; x.avg = Math.round(x.sum / x.n); return x; }).sort(function (a, b) { return b.avg - a.avg || b.correct - a.correct; });
      list.forEach(function (x, i) { x.rank = i + 1; }); return list;
    },
    qhash: qhash
  };
})(window);
