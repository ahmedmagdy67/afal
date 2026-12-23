/* AFAL school + parent layer.
   - School account: adds its teachers by the work e-mails it gave them; a teacher who signs in with Google
     using one of those e-mails is linked to the school automatically (server function link_me). No codes.
   - School page data comes from the server function school_overview(): only the school's own teachers,
     their sessions/homework (exams) and results. Reports are built here (pure functions, tested in Node).
   - Parent account: adds the e-mails of their children; a 6-digit code is e-mailed to that address (Edge Function family-code,
     sent from Gmail) and the parent types it (family_confirm). The child is not involved. The parent sees only linked children.
   - Parent <-> child links are made by the parent and the child themselves (the teacher never handles parents).
   Without the server everything here resolves to an "offline" error and the pages say so. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  function err(code, cause) { var e = new Error(code); e.code = code; if (cause) e.cause = cause; return e; }
  function cl() { var c = AFAL.cloud && AFAL.cloud.client && AFAL.cloud.client(); if (!c) throw err('offline'); return c; }
  function run(p) { return p.then(function (r) { if (r && r.error) throw err(/schools only/.test(r.error.message || '') ? 'denied' : 'server', r.error); return r ? r.data : null; }); }
  function rpc(fn, args) { try { return run(cl().rpc(fn, args || {})); } catch (e) { return Promise.reject(e); } }
  /* the Edge Function family-code makes the code and e-mails it to the child's address; the code never comes back to the browser */
  function sendCode(body) {
    try {
      var c = cl();
      if (!c.functions || typeof c.functions.invoke !== 'function') return Promise.reject(err('nomail'));
      return c.functions.invoke('family-code', { body: body }).then(function (r) {
        if (!r || !r.error) return r ? r.data : null;
        var ctx = r.error.context, st = ctx && ctx.status;
        var p = ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return {}; }) : Promise.resolve({});
        return p.then(function (b) {
          if (b && b.error) throw err(/only|self|bad email|limit|no email|not signed in/.test(b.error) ? 'server' : 'nomail', { message: b.error });
          throw err(st === 404 || !st ? 'nomail' : 'server', r.error);
        });
      });
    } catch (e) { return Promise.reject(e); }
  }

  /* ---------- pure helpers (no server) ---------- */
  function levelOf(p) { return p >= 80 ? 'g' : p >= 50 ? 'b' : 'r'; }
  function isEmail(s) { return /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]{2,}$/.test(s); }
  /* any text (one address, a pasted column from Excel, a list separated by commas / spaces / new lines) -> unique e-mails */
  function parseEmails(text) {
    var seen = {}, good = [], bad = [];
    String(text || '').split(/[\s,;،؛<>()"']+/).forEach(function (x) {
      x = x.trim().toLowerCase().replace(/^mailto:/, ''); if (!x || seen[x]) return; seen[x] = 1;
      (isEmail(x) ? good : bad).push(x);
    });
    return { emails: good, bad: bad };
  }
  function norm(s) {
    return String(s || '').replace(/[ًٌٍَُِّْـ]/g, '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  }
  /* school_overview() -> sessions with their students, levels and filters */
  function buildReport(ov, f) {
    f = f || {};
    var rows = [], grades = {}, classes = {}, teachers = [];
    ((ov && ov.teachers) || []).forEach(function (t) {
      if (!t.linked) return;
      teachers.push({ id: t.id, name: t.name || t.email, email: t.email });
      var byExam = {}, seen = {};
      (t.results || []).concat(t.hw || []).forEach(function (r) {
        if (!r || !r.e) return; var k = r.e + ':' + (r.h || JSON.stringify(r)); if (seen[k]) return; seen[k] = 1;
        (byExam[r.e] = byExam[r.e] || []).push(r);
      });
      (t.exams || []).forEach(function (ex) {
        var grade = String(ex.grade || '').trim(), cls = String(ex.cls || '').trim();
        if (grade) grades[grade] = 1; if (cls) classes[cls] = 1;
        if (f.teacher && f.teacher !== t.id) return;
        if (f.grade && norm(f.grade) !== norm(grade)) return;
        if (f.cls && norm(f.cls) !== norm(cls)) return;
        var rs = (byExam[ex.id] || []).map(function (r) { var p = +r.p || 0; return { n: String(r.n || ''), p: p, c: +r.c || 0, tot: +r.tot || 0, d: r.d || '', inc: !!r.inc, lv: levelOf(p) }; })
          .sort(function (a, b) { return b.p - a.p; });
        var lv = { r: 0, b: 0, g: 0 }; rs.forEach(function (r) { lv[r.lv]++; });
        var last = rs.reduce(function (m, r) { return r.d > m ? r.d : m; }, '') || (ex.created ? new Date(ex.created).toISOString().slice(0, 10) : '');
        rows.push({ teacherId: t.id, teacher: t.name || t.email, id: ex.id, title: ex.title || '', game: ex.game || '', live: !!ex.live, grade: grade, cls: cls, date: last,
          n: rs.length, avg: rs.length ? Math.round(rs.reduce(function (a, r) { return a + r.p; }, 0) / rs.length) : 0, lv: lv, students: rs });
      });
    });
    rows.sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title); });
    var tot = { sessions: rows.length, students: 0, r: 0, b: 0, g: 0, sum: 0 };
    rows.forEach(function (x) { tot.students += x.n; tot.r += x.lv.r; tot.b += x.lv.b; tot.g += x.lv.g; x.students.forEach(function (s) { tot.sum += s.p; }); });
    tot.avg = tot.students ? Math.round(tot.sum / tot.students) : 0;
    function sortAr(o) { return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'ar', { numeric: true }); }); }
    return { rows: rows, total: tot, grades: sortAr(grades), classes: sortAr(classes), teachers: teachers };
  }
  /* a teacher's sets that the school can copy into the shared bank */
  function teacherSets(ov) {
    var out = [];
    ((ov && ov.teachers) || []).forEach(function (t) { (t.sets || []).forEach(function (s) { if (s && s.title) out.push({ teacher: t.name || t.email, set: s }); }); });
    return out;
  }
  function childSummary(c) {
    var rs = (c && c.results) || [], avg = rs.length ? Math.round(rs.reduce(function (a, r) { return a + (+r.p || 0); }, 0) / rs.length) : 0;
    var games = {}; rs.forEach(function (r) { if (r.g) games[r.g] = (games[r.g] || 0) + 1; });
    return { n: rs.length, avg: avg, lv: rs.length ? levelOf(avg) : null, games: games, last: rs[0] ? rs[0].d : '' };
  }
  /* shrink a picked logo to at most 256 px (PNG keeps transparency) so it fits the server's size limit */
  function shrinkLogo(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) return rej(err('type'));
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 256 / Math.max(img.width || 256, img.height || 256)), w = Math.max(1, Math.round((img.width || 256) * k)), h = Math.max(1, Math.round((img.height || 256) * k));
          var cv = g.document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var url = cv.toDataURL('image/png'); if (url.length > 380000) url = cv.toDataURL('image/jpeg', 0.85);
          res(url);
        };
        img.onerror = function () { rej(err('type')); };
        img.src = fr.result;
      };
      fr.onerror = function () { rej(err('type')); };
      fr.readAsDataURL(file);
    });
  }

  /* ---------- server calls ---------- */
  var S = AFAL.school = {
    levelOf: levelOf, parseEmails: parseEmails, buildReport: buildReport, teacherSets: teacherSets, childSummary: childSummary, norm: norm, shrinkLogo: shrinkLogo,
    online: function () { return !!(AFAL.cloud && AFAL.cloud.client && AFAL.cloud.client()); },
    linkMe: function () { return rpc('link_me').then(function (d) { return (d && d[0]) || null; }); },
    mine: function () { return rpc('my_school').then(function (d) { return (d && d[0]) || null; }); },
    setup: function (name) { return rpc('school_setup', { p_name: String(name || '').trim() }); },
    overview: function () { return rpc('school_overview'); },
    addTeachers: function (emails) { return rpc('school_add_teachers', { p_emails: emails }); },
    removeTeacher: function (email) { return rpc('school_remove_teacher', { p_email: email }); },
    setSchool: function (id, fields) {
      var f = {}; if (fields.name != null) f.name = String(fields.name).trim().slice(0, 120); if (fields.logo !== undefined) f.logo = fields.logo;
      try { return run(cl().from('schools').update(f).eq('id', id).select('id')); } catch (e) { return Promise.reject(e); }
    },
    bank: function (schoolId) {
      try { var q = cl().from('school_bank').select('school_id, sets, updated_at'); if (schoolId) q = q.eq('school_id', schoolId); return run(q.maybeSingle()).then(function (d) { return (d && d.sets) || []; }); } catch (e) { return Promise.reject(e); }
    },
    saveBank: function (schoolId, sets) {
      try { return run(cl().from('school_bank').upsert({ school_id: schoolId, sets: sets, updated_at: new Date().toISOString() }).select('school_id')); } catch (e) { return Promise.reject(e); }
    },
    /* parent <-> child links: the parent writes the child's e-mail, a code goes to that e-mail and the parent types it;
       or the child writes the parent's e-mail. Only results of a student signed in to their own account count. */
    family: function () { return rpc('family_mine').then(function (d) { return d || { parents: [], children: [] }; }); },
    requestChild: function (email) { return sendCode({ email: String(email || '').trim().toLowerCase() }); },
    addParent: function (email) { return rpc('family_add_parent', { p_email: String(email || '').trim().toLowerCase() }); },
    resend: function (id) { return sendCode({ id: id }); },
    confirm: function (id, code) { return rpc('family_confirm', { p_id: id, p_code: String(code || '').replace(/\s+/g, '').slice(0, 20) }); },
    unlink: function (id) { return rpc('family_remove', { p_id: id }); },
    record: function (r) {
      try {
        return run(cl().from('child_results').insert({ game_id: String(r.g || 'quiz').slice(0, 30), title: String(r.title || '').slice(0, 120), pct: Math.max(0, Math.min(100, Math.round(+r.p || 0))),
          correct: Math.max(0, Math.min(1000, r.c | 0)), total: Math.max(0, Math.min(1000, r.tot | 0)), inc: !!r.inc, kind: r.kind === 'live' || r.kind === 'homework' ? r.kind : 'code' }));
      } catch (e) { return Promise.reject(e); }
    },
    children: function () { return rpc('parent_children').then(function (d) { return d || []; }); },
    /* question sets shared between teachers: the colleague gets a copy, never the original */
    share: function (email, set) {
      return rpc('share_set', { p_email: String(email || '').trim().toLowerCase(), p_title: String((set && set.title) || '').slice(0, 120),
        p_data: { groups: (set && set.groups) || [], tf: (set && set.tf) || [], mcq: (set && set.mcq) || [] } });
    },
    inbox: function () { return rpc('shared_inbox').then(function (d) { return d || []; }); },
    dropShared: function (id) { return rpc('shared_drop', { p_id: id }); }
  };
})(typeof window !== 'undefined' ? window : global);
