/* AFAL worksheet: a teacher's question set (or a session's set) -> a printable worksheet in three levels.
   - red circle  (●): multiple choice, options أ / ب / ج / د in columns, correct answers spread over the positions
   - blue square (■): true / false with a correction line (or open questions when the set has no true/false)
   - green triangle (▲): classify the words in a table (or write a similar question of your own)
   Levels show only their symbol, never words. No answers on the student pages; an optional answer key page for the teacher.
   Word (.docx, built here with a small zip writer, opens in Word 2019) and PDF (a print page: the browser's
   «Save as PDF» keeps the Arabic shaping exactly). Arabic sets give a right-to-left Arabic sheet with Arabic-Indic digits,
   English sets a left-to-right English sheet. Times New Roman everywhere. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL = g.AFAL || {};
  var AR_RE = /[\u0600-\u06FF]/g;
  var CAP = { mcq: 6, tf: 6, open: 5, groups: 4, words: 14 };

  var LBL = {
    ar: {
      ord: ['أولًا', 'ثانيًا', 'ثالثًا'], letters: ['أ', 'ب', 'ج', 'د'],
      mcq: 'اختر الإجابة الصحيحة:', tf: 'ضع علامة (✓) أمام العبارة الصحيحة، وعلامة (✗) أمام العبارة الخاطئة، ثم صحّح الخاطئة:',
      open: 'أجب عن الأسئلة الآتية:', cat: 'صنّف الكلمات الآتية في الجدول:', create: 'اختر سؤالًا من أسئلة هذه الورقة، واكتب سؤالًا مشابهًا له من إنشائك، ثم أجب عنه:',
      grpQ: function (w) { return 'إلى أيّ مجموعة تنتمي كلمة «' + w + '»؟'; }, grpOpen: function (l) { return 'اكتب كلمتين من مجموعة «' + l + '».'; },
      fix: 'التصحيح:', words: 'الكلمات:', myQ: 'سؤالي:', myA: 'الإجابة:',
      name: 'الاسم:', cls: 'الشعبة:', date: 'التاريخ:', year: 'العام الدراسي:', subject: 'المادة:', grade: 'الصف:',
      standard: 'المعيار:', objective: 'الهدف:', key: 'مفتاح الإجابات (للمعلّم)', keyFree: 'إجابات متنوّعة يقبلها المعلّم.', sheet: 'ورقة عمل',
      sep: '، ', semi: '؛ '
    },
    en: {
      ord: ['Part 1', 'Part 2', 'Part 3'], letters: ['A', 'B', 'C', 'D'],
      mcq: 'Choose the correct answer:', tf: 'Write (✓) next to the true sentence and (✗) next to the false one, then correct the false ones:',
      open: 'Answer the following questions:', cat: 'Sort the words into the table:', create: 'Choose a question from this worksheet, write a similar question of your own, then answer it:',
      grpQ: function (w) { return 'Which group does “' + w + '” belong to?'; }, grpOpen: function (l) { return 'Write two words from the group “' + l + '”.'; },
      fix: 'Correction:', words: 'Words:', myQ: 'My question:', myA: 'Answer:',
      name: 'Name:', cls: 'Class:', date: 'Date:', year: 'Academic year:', subject: 'Subject:', grade: 'Grade:',
      standard: 'Standard:', objective: 'Objective:', key: 'Answer key (for the teacher)', keyFree: 'Answers vary; the teacher accepts any correct one.', sheet: 'Worksheet',
      sep: ', ', semi: '; '
    }
  };
  var SYM = { r: { ch: '●', color: 'C62828', fill: 'FDE8E8' }, b: { ch: '■', color: '1565C0', fill: 'E4F0FC' }, g: { ch: '▲', color: '2E7D32', fill: 'E7F5E7' } };
  var GROUP_FILL = ['FFE3DC', 'D9F5EF', 'FFF2C9', 'E9E3FF'];

  function arDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  /* a small seeded random, so the same set always gives the same sheet */
  function rng(seed) { var h = 2166136261 >>> 0, s = String(seed || 'afal'); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return function () { h = (h + 0x6D2B79F5) >>> 0; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, R) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* which language the sheet is written in: the language of the questions themselves */
  function detectLang(set) {
    var txt = [];
    (set.mcq || []).forEach(function (x) { txt.push(x.q); (x.c || []).forEach(function (c) { txt.push(c); }); });
    (set.tf || []).forEach(function (x) { txt.push(x.s); });
    (set.groups || []).forEach(function (x) { txt.push(x.label); (x.items || []).forEach(function (c) { txt.push(c); }); });
    txt = txt.join(' ');
    var ar = (txt.match(AR_RE) || []).length, lat = (txt.match(/[A-Za-z]/g) || []).length;
    if (!ar && !lat) return null;
    return ar >= lat ? 'ar' : 'en';
  }

  /* correct answers spread evenly over the option positions: the correct text moves to its new place, the rest keep their order */
  function spreadMcq(list, R) {
    var queue = [];
    return list.map(function (x) {
      var opts = (x.c || []).map(clean).filter(Boolean).slice(0, 4), right = clean((x.c || [])[x.a]);
      if (opts.indexOf(right) < 0) { if (!right) return null; opts = opts.slice(0, 3).concat([right]); }
      var m = opts.length; if (m < 2) return null;
      if (!queue.length) queue = shuffle([0, 1, 2, 3], R);
      var pos = -1;
      for (var k = 0; k < queue.length; k++) if (queue[k] < m) { pos = queue.splice(k, 1)[0]; break; }
      if (pos < 0) { queue = shuffle([0, 1, 2, 3], R); pos = Math.floor(R() * m); }
      var rest = opts.filter(function (o) { return o !== right; });
      rest.splice(pos, 0, right);
      return { q: clean(x.q), c: rest, a: pos };
    }).filter(Boolean);
  }

  /* set (+ sheet details) -> the sheet model shared by Word and PDF */
  function build(set, meta, opts) {
    set = set || {}; meta = meta || {}; opts = opts || {};
    var lang = opts.lang || detectLang(set) || 'ar', L = LBL[lang], R = rng((set.id || set.title || '') + ':ws');
    var mcq = (set.mcq || []).filter(function (x) { return clean(x.q) && (x.c || []).filter(function (c) { return clean(c); }).length >= 2 && clean((x.c || [])[x.a]); });
    var tf = (set.tf || []).filter(function (x) { return clean(x.s); });
    var groups = (set.groups || []).map(function (x) { return { label: clean(x.label), items: (x.items || []).map(clean).filter(Boolean) }; }).filter(function (x) { return x.label && x.items.length; });
    var usedMcq = 0, sections = [];

    /* ● red circle: always multiple choice */
    var mcqOnly = !tf.length && !groups.length;
    var red = mcq.slice(0, mcqOnly && mcq.length > 2 ? Math.min(CAP.mcq, Math.ceil(mcq.length * 0.6)) : CAP.mcq);
    if (!red.length && groups.length >= 2) {
      var pool = [];
      groups.slice(0, 4).forEach(function (gr) { gr.items.forEach(function (w) { pool.push({ w: w, label: gr.label }); }); });
      pool = shuffle(pool, R).slice(0, CAP.mcq);
      red = pool.map(function (p) { var labels = groups.slice(0, 4).map(function (x) { return x.label; }); return { q: L.grpQ(p.w), c: labels, a: labels.indexOf(p.label) }; });
    }
    usedMcq = mcq.length ? red.length : 0;
    if (red.length) sections.push({ sym: 'r', kind: 'mcq', title: L.mcq, items: spreadMcq(red, R) });

    /* ■ blue square: true / false with a correction line; otherwise open questions */
    if (tf.length) sections.push({ sym: 'b', kind: 'tf', title: L.tf, items: tf.slice(0, CAP.tf).map(function (x) { return { s: clean(x.s), a: !!x.a }; }) });
    else {
      var openB = mcq.slice(usedMcq, usedMcq + CAP.open); usedMcq += openB.length;
      if (!openB.length && !red.length) openB = mcq.slice(0, CAP.open);
      var items = openB.map(function (x) { return { q: clean(x.q), ans: clean(x.c[x.a]) }; });
      if (!items.length && groups.length) items = groups.slice(0, CAP.open).map(function (gr) { return { q: L.grpOpen(gr.label), ans: gr.items.slice(0, 2).join(L.sep) }; });
      if (!items.length && red.length > 1) { /* only a few multiple-choice questions: ask the last ones again without choices */
        var half = Math.floor(red.length / 2); items = red.slice(-half).map(function (x) { return { q: clean(x.q), ans: clean(x.c[x.a]) }; });
      }
      if (items.length) sections.push({ sym: 'b', kind: 'open', title: L.open, items: items });
    }

    /* ▲ green triangle: classify in a table; otherwise write a similar question */
    if (groups.length >= 2) {
      var gs = groups.slice(0, CAP.groups), per = Math.max(2, Math.min(4, Math.floor(CAP.words / gs.length)));
      var words = []; gs.forEach(function (gr) { gr.items.slice(0, per).forEach(function (w) { words.push({ w: w, label: gr.label }); }); });
      var rows = 0; gs.forEach(function (gr) { rows = Math.max(rows, Math.min(per, gr.items.length)); });
      sections.push({ sym: 'g', kind: 'cat', title: L.cat, words: shuffle(words, R), groups: gs.map(function (gr) { return { label: gr.label, items: gr.items.slice(0, per) }; }), rows: rows });
    } else if (groups.length === 1 && !tf.length && sections.length < 2) {
      sections.push({ sym: 'g', kind: 'open', title: L.open, items: [{ q: L.grpOpen(groups[0].label), ans: groups[0].items.slice(0, 2).join(L.sep) }] });
    } else {
      var rest = mcq.slice(usedMcq, usedMcq + 3).map(function (x) { return { q: clean(x.q), ans: clean(x.c[x.a]) }; });
      sections.push({ sym: 'g', kind: 'create', title: L.create, items: rest });
    }
    sections.forEach(function (s, i) { s.ord = L.ord[i] || String(i + 1); });

    var M = { lang: lang, dir: lang === 'ar' ? 'rtl' : 'ltr', L: L, sections: sections, key: !!opts.key,
      meta: { title: clean(meta.title) || clean(set.title) || L.sheet, school: clean(meta.school), year: clean(meta.year), subject: clean(meta.subject), grade: clean(meta.grade),
        standard: clean(meta.standard), objective: clean(meta.objective) },
      logos: opts.logos || [] };
    M.num = function (n) { return lang === 'ar' ? arDigits(n) : String(n); };
    if (lang === 'ar') { M.meta.year = arDigits(M.meta.year); M.meta.grade = arDigits(M.meta.grade); }   /* the site shows Latin digits; an Arabic sheet uses Arabic-Indic */
    return M;
  }
  function counts(M) { var c = { r: 0, b: 0, g: 0 }; M.sections.forEach(function (s) { c[s.sym] = s.kind === 'cat' ? s.words.length : Math.max(1, (s.items || []).length); }); return c; }
  function keyLines(M) {
    var L = M.L, out = [];
    M.sections.forEach(function (s) {
      var line;
      if (s.kind === 'mcq') line = s.items.map(function (x, i) { return M.num(i + 1) + '- ' + L.letters[x.a]; }).join(L.semi);
      else if (s.kind === 'tf') line = s.items.map(function (x, i) { return M.num(i + 1) + '- ' + (x.a ? '✓' : '✗'); }).join(L.semi);
      else if (s.kind === 'open') line = s.items.map(function (x, i) { return M.num(i + 1) + '- ' + x.ans; }).join(L.semi);
      else if (s.kind === 'cat') line = s.groups.map(function (gr) { return gr.label + ': ' + gr.items.join(L.sep); }).join(L.semi);
      else line = L.keyFree;
      out.push({ sym: s.sym, ord: s.ord, text: line });
    });
    return out;
  }

  /* ---------------- Word (.docx) ---------------- */
  function xe(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  var FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>';
  /* split text into Arabic and Latin pieces so Word lays out mixed lines correctly */
  function pieces(text, rtlDoc) {
    text = String(text == null ? '' : text); var out = [], re = /[A-Za-z][A-Za-z0-9'’\-]*(?:[ .,][A-Za-z0-9'’\-]+)*/g, m, last = 0;
    if (!rtlDoc) { re = /[\u0600-\u06FF][\u0600-\u06FF0-9\u0660-\u0669 ،؛]*[\u0600-\u06FF]|[\u0600-\u06FF]/g; }
    while ((m = re.exec(text))) { if (m.index > last) out.push({ t: text.slice(last, m.index), rtl: rtlDoc }); out.push({ t: m[0], rtl: !rtlDoc }); last = m.index + m[0].length; }
    if (last < text.length) out.push({ t: text.slice(last), rtl: rtlDoc });
    return out;
  }
  function run(M, text, o) {
    o = o || {}; var sz = o.sz || 28;
    return pieces(text, M.dir === 'rtl').map(function (p) {
      return '<w:r><w:rPr>' + FONT + (o.b ? '<w:b/><w:bCs/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' + (p.rtl ? '<w:rtl/>' : (M.dir === 'rtl' ? '<w:rtl w:val="0"/>' : '')) + '</w:rPr><w:t xml:space="preserve">' + xe(p.t) + '</w:t></w:r>';
    }).join('');
  }
  function para(M, runs, o) {
    o = o || {};
    var pPr = (o.keep ? '<w:keepNext/>' : '') + (o.pageBreak ? '<w:pageBreakBefore/>' : '') + (o.bdr || '') + (o.shd ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shd + '"/>' : '') +
      (M.dir === 'rtl' ? '<w:bidi/>' : '') + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="' + (o.line || 264) + '" w:lineRule="auto"/>' +
      (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '');
    return '<w:p><w:pPr>' + pPr + '</w:pPr>' + (runs || '') + '</w:p>';
  }
  /* a full-width dotted answer line; neighbours alternate their border colour by one shade, because Word joins
     paragraphs with identical borders into one box and would draw only the last line */
  var dotN = 0;
  function dotted(M, label, o) {
    o = o || {}; var col = (dotN++ % 2) ? '8D8D8D' : '8C8C8C';
    return para(M, label ? run(M, label + ' ', { sz: 26, color: '555555' }) : '', { before: o.before == null ? 200 : o.before, after: 40, keep: o.keep, bdr: '<w:pBdr><w:bottom w:val="dotted" w:sz="8" w:space="1" w:color="' + col + '"/></w:pBdr>' });
  }
  function noBorders() { return '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'; }
  function lineBorders(val, color, sz) { var b = ' w:val="' + val + '" w:sz="' + (sz || 6) + '" w:space="0" w:color="' + color + '"/>'; return '<w:tblBorders><w:top' + b + '<w:left' + b + '<w:bottom' + b + '<w:right' + b + '<w:insideH' + b + '<w:insideV' + b + '</w:tblBorders>'; }
  function table(M, rows, o) {
    o = o || {}; var W = 10204, n = rows[0].length, widths = o.widths || rows[0].map(function () { return Math.floor(W / n); });
    var grid = '<w:tblGrid>' + widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
    var body = rows.map(function (cells, ri) {
      return '<w:tr><w:trPr><w:cantSplit/>' + (o.rowH ? '<w:trHeight w:val="' + (ri === 0 && o.headH ? o.headH : o.rowH) + '"/>' : '') + (ri === 0 && o.header ? '<w:tblHeader/>' : '') + '</w:trPr>' + cells.map(function (c, ci) {
        var fill = typeof c === 'object' && c.fill ? c.fill : (o.fill && o.fill(ri, ci));
        return '<w:tc><w:tcPr><w:tcW w:w="' + widths[ci] + '" w:type="dxa"/>' + (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + '<w:vAlign w:val="' + (o.valign || 'center') + '"/></w:tcPr>' + (typeof c === 'object' ? c.xml : c) + '</w:tc>';
      }).join('') + '</w:tr>';
    }).join('');
    return '<w:tbl><w:tblPr>' + (M.dir === 'rtl' ? '<w:bidiVisual/>' : '') + '<w:tblW w:w="' + W + '" w:type="dxa"/>' + (o.jc ? '<w:jc w:val="center"/>' : '') + (o.borders || noBorders()) + '<w:tblLayout w:type="fixed"/>' + (o.mar0 ? '<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>' : '<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>') + '<w:tblLook w:val="0000"/></w:tblPr>' + grid + body + '</w:tbl>' + para(M, '', { after: o.gapAfter == null ? 60 : o.gapAfter, line: 120, keep: o.keep });
  }
  function image(rid, id, w, h, maxPx) {
    var k = Math.min(1, maxPx / Math.max(w, h)), emu = 9525, cx = Math.round(w * k * emu), cy = Math.round(h * k * emu);
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + id + '" name="Logo ' + id + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + id + '" name="logo' + id + '.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function docxBody(M) {
    var L = M.L, m = M.meta, x = '';
    /* header: logo on the start side (right in Arabic), title block in the middle, second logo (if any) on the end side */
    var logoCell = function (i) { var lg = M.logos[i]; return para(M, lg ? image('rIdImg' + (i + 1), i + 1, lg.w, lg.h, 84) : '', { jc: 'center', after: 0 }); };
    var mid = '';
    if (m.school) mid += para(M, run(M, m.school, { b: true, sz: 30 }), { jc: 'center', after: 20 });
    var line2 = [m.year ? L.year + ' ' + m.year : '', m.subject ? L.subject + ' ' + m.subject : '', m.grade ? L.grade + ' ' + m.grade : ''].filter(Boolean).join('    ');
    if (line2) mid += para(M, run(M, line2, { sz: 26, color: '444444' }), { jc: 'center', after: 20 });
    mid += para(M, run(M, m.title, { b: true, sz: 34, color: '7A2E12' }), { jc: 'center', after: 0 });
    x += table(M, [[logoCell(0), mid, logoCell(1)]], { widths: [1900, 6404, 1900], gapAfter: 0 });
    x += para(M, '', { after: 80, line: 120, bdr: '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="E8B04A"/></w:pBdr>' });
    var cell = function (lbl) { return para(M, run(M, lbl + ' ', { b: true, sz: 26 }), { after: 0, bdr: '<w:pBdr><w:bottom w:val="dotted" w:sz="8" w:space="1" w:color="8C8C8C"/></w:pBdr>' }); };
    x += table(M, [[cell(L.name), cell(L.cls), cell(L.date)]], { widths: [5100, 2552, 2552], gapAfter: 80 });
    if (m.standard || m.objective) {
      var rows = [];
      if (m.standard) rows.push([{ xml: para(M, run(M, L.standard, { b: true, sz: 26 }), { after: 0 }), fill: 'FFF1D6' }, { xml: para(M, run(M, m.standard, { sz: 26 }), { after: 0 }), fill: 'FFFCF4' }]);
      if (m.objective) rows.push([{ xml: para(M, run(M, L.objective, { b: true, sz: 26 }), { after: 0 }), fill: 'E7F5E7' }, { xml: para(M, run(M, m.objective, { sz: 26 }), { after: 0 }), fill: 'FFFCF4' }]);
      x += table(M, rows, { widths: [1700, 8504], borders: lineBorders('single', 'D9CBB0', 6), gapAfter: 80 });
    }
    M.sections.forEach(function (s) {
      var sy = SYM[s.sym], outer = x; x = '';
      x += para(M, run(M, sy.ch + '  ', { sz: 32, color: sy.color }) + run(M, s.ord + ': ' + s.title, { b: true, sz: 28 }), { keep: true, shd: sy.fill, before: 160, after: 100,
        bdr: '<w:pBdr><w:top w:val="single" w:sz="4" w:space="3" w:color="' + sy.fill + '"/><w:bottom w:val="single" w:sz="4" w:space="3" w:color="' + sy.fill + '"/><w:left w:val="single" w:sz="4" w:space="4" w:color="' + sy.fill + '"/><w:right w:val="single" w:sz="4" w:space="4" w:color="' + sy.fill + '"/></w:pBdr>' });
      var n = function (i) { return M.num(i + 1) + '- '; };
      if (s.kind === 'mcq') s.items.forEach(function (q, i) {
        x += para(M, run(M, n(i), { b: true }) + run(M, q.q), { keep: true, after: 40 });
        var cells = q.c.map(function (c, j) { return para(M, run(M, '(' + M.L.letters[j] + ') ', { b: true, sz: 26, color: '7A2E12' }) + run(M, c, { sz: 26 }), { after: 0 }); });
        while (cells.length < 4) cells.push(para(M, '', { after: 0 }));
        x += table(M, [cells], { widths: [2551, 2551, 2551, 2551], gapAfter: 40 });
      });
      if (s.kind === 'tf') s.items.forEach(function (q, i) {
        x += para(M, run(M, n(i), { b: true }) + run(M, q.s) + run(M, '   (        )', { b: true }), { keep: true, after: 0 });
        x += dotted(M, L.fix, { before: 60 });
      });
      if (s.kind === 'open') s.items.forEach(function (q, i) {
        x += para(M, run(M, n(i), { b: true }) + run(M, q.q), { keep: true, after: 0 });
        x += dotted(M, '', { before: 260 });
      });
      if (s.kind === 'create') {
        x += dotted(M, L.myQ, { before: 160, keep: true }); x += dotted(M, '', { before: 260, keep: true }); x += dotted(M, L.myA, { before: 260, keep: true }); x += dotted(M, '', { before: 260 });
      }
      if (s.kind === 'cat') {
        var bank = s.words.map(function (w, i) { return (i ? run(M, '    ◆    ', { sz: 14, color: 'C9A44A' }) : '') + run(M, w.w, { sz: 28 }); }).join('');
        x += table(M, [[{ xml: para(M, run(M, L.words + '  ', { b: true, sz: 26, color: '7A2E12' }) + bank, { jc: 'center', after: 0, line: 320, keep: true }), fill: 'FFF6DA' }]], { widths: [10204], borders: lineBorders('dashed', 'C9A44A', 8), gapAfter: 80, keep: true });
        /* every row keeps with the next, so Word moves the whole table to the next page instead of splitting it */
        var head = s.groups.map(function (gr, j) { return { xml: para(M, run(M, gr.label, { b: true, sz: 28 }), { jc: 'center', after: 0, keep: true }), fill: GROUP_FILL[j % 4] }; });
        var grid = [head]; for (var r = 0; r < s.rows; r++) grid.push(s.groups.map(function () { return para(M, '', { after: 0, keep: r < s.rows - 1 }); }));
        var w = Math.floor(10204 / s.groups.length);
        x += table(M, grid, { widths: s.groups.map(function () { return w; }), borders: lineBorders('single', 'BFB5A0', 6), rowH: 560, headH: 480 });
      }
      /* the whole level sits in one table row that cannot split, so a level never runs over two pages (Word and LibreOffice) */
      x = outer + table(M, [[x]], { widths: [10204], mar0: true, valign: 'top', gapAfter: 0 });
    });
    if (M.key) {
      x += para(M, run(M, L.key, { b: true, sz: 32, color: '7A2E12' }), { pageBreak: true, jc: 'center', after: 160 });
      x += para(M, run(M, m.title, { sz: 26, color: '555555' }), { jc: 'center', after: 200 });
      keyLines(M).forEach(function (k) { var sy = SYM[k.sym]; x += para(M, run(M, sy.ch + '  ', { sz: 30, color: sy.color }) + run(M, k.ord + ':  ', { b: true }) + run(M, k.text), { after: 160, line: 300 }); });
    }
    return x;
  }
  function docxFiles(M) {
    var rtl = M.dir === 'rtl', NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NS + '><w:background w:color="FFFCF4"/><w:body>' + docxBody(M) +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="737" w:right="851" w:bottom="737" w:left="851" w:header="397" w:footer="397" w:gutter="0"/>' + (rtl ? '<w:bidi/>' : '') + '<w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>';
    var lang = rtl ? '<w:lang w:val="ar-SA" w:eastAsia="en-US" w:bidi="ar-SA"/>' : '<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' + FONT + '<w:sz w:val="28"/><w:szCs w:val="28"/>' + lang + '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>' + (rtl ? '<w:bidi/>' : '') + '<w:spacing w:after="60" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>' + (rtl ? '<w:pPr><w:bidi/></w:pPr>' : '') + '<w:rPr>' + FONT + (rtl ? '<w:rtl/>' : '') + '</w:rPr></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';
    var settings = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:displayBackgroundShape/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="' + (rtl ? 'ar-SA' : 'en-US') + '" w:bidi="ar-SA"/></w:settings>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
      M.logos.map(function (lg, i) { return lg ? '<Relationship Id="rIdImg' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo' + (i + 1) + '.png"/>' : ''; }).join('') + '</Relationships>';
    var files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + xe(M.meta.title) + '</dc:title><dc:creator>' + xe(rtl ? 'منصة أفعل' : "AF'AL") + '</dc:creator><dc:language>' + (rtl ? 'ar' : 'en') + '</dc:language></cp:coreProperties>' },
      { name: 'word/document.xml', data: doc }, { name: 'word/styles.xml', data: styles }, { name: 'word/settings.xml', data: settings }, { name: 'word/_rels/document.xml.rels', data: rels }
    ];
    M.logos.forEach(function (lg, i) { if (lg) files.push({ name: 'word/media/logo' + (i + 1) + '.png', data: lg.png }); });
    return files;
  }
  /* minimal zip (stored, no compression): enough for Word */
  var CRC = null;
  function crc32(b) { if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } } var x = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) x = CRC[(x ^ b[i]) & 0xFF] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s); var u = unescape(encodeURIComponent(s)), a = new Uint8Array(u.length); for (var i = 0; i < u.length; i++) a[i] = u.charCodeAt(i); return a; }
  function zip(files) {
    var parts = [], central = [], off = 0, T = 0x5A00, Dt = 0x5997; /* fixed date: 2024-12-23 11:16 */
    function le(n, k) { var a = []; for (var i = 0; i < k; i++) a.push((n >>> (8 * i)) & 0xFF); return a; }
    files.forEach(function (f) {
      var name = utf8(f.name), data = typeof f.data === 'string' ? utf8(f.data) : f.data, crc = crc32(data);
      var head = [].concat(le(0x04034b50, 4), le(20, 2), le(0x0800, 2), le(0, 2), le(T, 2), le(Dt, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2));
      parts.push(new Uint8Array(head), name, data);
      central.push(new Uint8Array([].concat(le(0x02014b50, 4), le(20, 2), le(20, 2), le(0x0800, 2), le(0, 2), le(T, 2), le(Dt, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4))), name);
      off += head.length + name.length + data.length;
    });
    var cSize = central.reduce(function (a, p) { return a + p.length; }, 0);
    var end = new Uint8Array([].concat(le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cSize, 4), le(off, 4), le(0, 2)));
    var all = parts.concat(central, [end]), total = all.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(total), pos = 0;
    all.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }
  function docx(M) { return zip(docxFiles(M)); }

  /* ---------------- PDF: a print page (the browser's «Save as PDF») ---------------- */
  function he(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var SYM_CSS = { r: '#C62828', b: '#1565C0', g: '#2E7D32' };
  function html(M, ui) {
    ui = ui || {}; var L = M.L, m = M.meta, rtl = M.dir === 'rtl';
    var logo = function (i) { var lg = M.logos[i]; return lg && lg.url ? '<img src="' + he(lg.url) + '" alt="">' : ''; };
    var line2 = [m.year ? L.year + ' ' + m.year : '', m.subject ? L.subject + ' ' + m.subject : '', m.grade ? L.grade + ' ' + m.grade : ''].filter(Boolean).map(he).join('<i></i>');
    var b = '<header><div class="lg">' + logo(0) + '</div><div class="mid">' + (m.school ? '<div class="sch">' + he(m.school) + '</div>' : '') + (line2 ? '<div class="l2">' + line2 + '</div>' : '') + '<div class="ttl">' + he(m.title) + '</div></div><div class="lg">' + logo(1) + '</div></header>';
    b += '<div class="who"><span>' + he(L.name) + '</span><span>' + he(L.cls) + '</span><span>' + he(L.date) + '</span></div>';
    if (m.standard || m.objective) b += '<table class="std">' + (m.standard ? '<tr><th class="s1">' + he(L.standard) + '</th><td>' + he(m.standard) + '</td></tr>' : '') + (m.objective ? '<tr><th class="s2">' + he(L.objective) + '</th><td>' + he(m.objective) + '</td></tr>' : '') + '</table>';
    M.sections.forEach(function (s) {
      var n = function (i) { return '<b class="n">' + M.num(i + 1) + '-</b> '; }, h = '';
      if (s.kind === 'mcq') s.items.forEach(function (q, i) { h += '<div class="q">' + n(i) + '<bdi>' + he(q.q) + '</bdi><div class="opts">' + q.c.map(function (c, j) { return '<span><b>(' + L.letters[j] + ')</b> <bdi>' + he(c) + '</bdi></span>'; }).join('') + '</div></div>'; });
      if (s.kind === 'tf') s.items.forEach(function (q, i) { h += '<div class="q">' + n(i) + '<bdi>' + he(q.s) + '</bdi> <b class="par">(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</b><div class="ln"><span>' + he(L.fix) + '</span></div></div>'; });
      if (s.kind === 'open') s.items.forEach(function (q, i) { h += '<div class="q">' + n(i) + '<bdi>' + he(q.q) + '</bdi><div class="ln"></div></div>'; });
      if (s.kind === 'create') h += '<div class="q"><div class="ln"><span>' + he(L.myQ) + '</span></div><div class="ln"></div><div class="ln"><span>' + he(L.myA) + '</span></div><div class="ln"></div></div>';
      if (s.kind === 'cat') {
        h += '<div class="bank"><b>' + he(L.words) + '</b> ' + s.words.map(function (w) { return '<bdi>' + he(w.w) + '</bdi>'; }).join(' <i>◆</i> ') + '</div>';
        h += '<table class="cat"><tr>' + s.groups.map(function (gr, j) { return '<th style="background:#' + GROUP_FILL[j % 4] + '"><bdi>' + he(gr.label) + '</bdi></th>'; }).join('') + '</tr>';
        for (var r = 0; r < s.rows; r++) h += '<tr>' + s.groups.map(function () { return '<td></td>'; }).join('') + '</tr>';
        h += '</table>';
      }
      b += '<section><h2 class="bar ' + s.sym + '"><span class="sym">' + SYM[s.sym].ch + '</span> ' + he(s.ord + ': ' + s.title) + '</h2>' + h + '</section>';
    });
    if (M.key) b += '<div class="key"><h2>' + he(L.key) + '</h2><p class="kt">' + he(m.title) + '</p>' + keyLines(M).map(function (k) { return '<p><span class="sym" style="color:' + SYM_CSS[k.sym] + '">' + SYM[k.sym].ch + '</span> <b>' + he(k.ord) + ':</b> <bdi>' + he(k.text) + '</bdi></p>'; }).join('') + '</div>';
    var css = '@page{size:A4;margin:12mm 14mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'html{background:#EFE9DC}body{margin:0;font-family:"Times New Roman",Times,"Noto Naskh Arabic","Amiri",serif;font-size:14pt;line-height:1.55;color:#222}' +
      '.page{background:#FFFCF4;max-width:210mm;margin:0 auto;padding:12mm 14mm;position:relative;overflow:hidden}' +
      '.page:before,.page:after{content:"";position:absolute;border-radius:50%;z-index:0;opacity:.55}.page:before{width:62mm;height:42mm;background:#DCEBFA;top:-18mm;' + (rtl ? 'left' : 'right') + ':-20mm}.page:after{width:58mm;height:40mm;background:#E6F2DF;bottom:-20mm;' + (rtl ? 'right' : 'left') + ':-18mm}' +
      '.page>*{position:relative;z-index:1}header{display:grid;grid-template-columns:28mm 1fr 28mm;align-items:center;gap:4mm;border-bottom:2.5px solid #E8B04A;padding-bottom:2mm}.lg{text-align:center}.lg img{max-width:26mm;max-height:24mm}' +
      '.mid{text-align:center}.sch{font-weight:bold;font-size:15pt}.l2{color:#444;font-size:13pt}.l2 i{display:inline-block;width:6mm}.ttl{font-weight:bold;font-size:17pt;color:#7A2E12}' +
      '.who{display:grid;grid-template-columns:2fr 1fr 1fr;gap:6mm;margin:4mm 0 3mm}.who span{font-weight:bold;font-size:13pt;border-bottom:1.5px dotted #8C8C8C;padding-bottom:1mm}' +
      '.std{width:100%;border-collapse:collapse;margin-bottom:2mm;font-size:13pt}.std th,.std td{border:1px solid #D9CBB0;padding:1.5mm 2.5mm;text-align:start}.std th{width:24mm}.std .s1{background:#FFF1D6}.std .s2{background:#E7F5E7}.std td{background:#FFFCF4}' +
      'section{break-inside:avoid;page-break-inside:avoid}.bar{font-size:14pt;margin:4mm 0 2mm;padding:1.5mm 3mm;border-radius:3mm;font-weight:bold}.bar.r{background:#FDE8E8}.bar.b{background:#E4F0FC}.bar.g{background:#E7F5E7}.bar .sym{font-size:16pt}' +
      '.bar.r .sym{color:#C62828}.bar.b .sym{color:#1565C0}.bar.g .sym{color:#2E7D32}.q{margin:0 0 2.5mm;break-inside:avoid}.n{color:#222}.par{white-space:pre}' +
      '.opts{display:grid;grid-template-columns:repeat(4,1fr);gap:2mm;margin-top:1mm;font-size:13pt}.opts b{color:#7A2E12}' +
      '.ln{border-bottom:1.5px dotted #8C8C8C;height:9mm;display:flex;align-items:flex-end;color:#555;font-size:13pt}.ln span{padding-bottom:.5mm}' +
      '.bank{border:2px dashed #C9A44A;background:#FFF6DA;border-radius:3mm;padding:2mm 3mm;text-align:center;margin-bottom:2.5mm}.bank b{color:#7A2E12}.bank i{font-style:normal;color:#C9A44A;margin:0 3mm;font-size:10pt}' +
      '.cat{width:100%;border-collapse:collapse;table-layout:fixed}.cat th,.cat td{border:1px solid #BFB5A0;padding:1.5mm}.cat th{font-size:14pt}.cat td{height:11mm;background:#FFFEFA}' +
      '.key{break-before:page;page-break-before:always}.key h2{text-align:center;color:#7A2E12;margin:0 0 1mm}.key .kt{text-align:center;color:#555;margin:0 0 5mm}.key p{margin:0 0 3mm}.key .sym{font-size:16pt}' +
      '.tools{position:sticky;top:0;z-index:5;background:#3A2A12;color:#fff;padding:10px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-family:system-ui,sans-serif;font-size:15px}.tools span{flex:1 1 220px}.tools button{font:inherit;font-weight:bold;border:0;border-radius:10px;padding:9px 16px;background:#FFC93C;color:#3A2A12;cursor:pointer}' +
      '@media print{html{background:none}.tools{display:none}.page{max-width:none;margin:0;padding:0}.page:before,.page:after{display:none}}' +
      '@media screen and (max-width:700px){.page{padding:6mm}.opts{grid-template-columns:repeat(2,1fr)}header{grid-template-columns:18mm 1fr 18mm}.lg img{max-width:17mm}}';
    var tools = '<div class="tools" dir="auto"><button type="button" onclick="window.print()">' + he(ui.print || 'اطبع أو احفظ PDF') + '</button><span dir="auto">' + he(ui.hint || '') + '</span></div>';
    return '<!DOCTYPE html><html lang="' + M.lang + '" dir="' + M.dir + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + he(m.title) + '</title><style>' + css + '</style></head><body>' + tools + '<div class="page">' + b + '</div>' +
      (ui.autoPrint ? '<script>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},500)});<\/script>' : '') + '</body></html>';
  }

  /* ---------------- browser helpers ---------------- */
  /* any image (data URL or same-site path) -> PNG bytes + size; resolves null if it can't be read */
  function loadLogo(src) {
    return new Promise(function (res) {
      if (!src || !g.document) return res(null);
      var img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var w = img.naturalWidth || 240, h = img.naturalHeight || 240, k = Math.min(1, 360 / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
          var cv = g.document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var url = cv.toDataURL('image/png'), bin = atob(url.split(',')[1]), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
          res({ png: a, w: w, h: h, url: url });
        } catch (e) { res(null); }
      };
      img.onerror = function () { res(null); };
      img.src = src;
    });
  }
  function fileName(M, ext) { return (M.meta.title || 'worksheet').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) + '.' + ext; }
  function download(bytes, name, type) {
    var blob = new Blob([bytes], { type: type }), url = URL.createObjectURL(blob), a = g.document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; g.document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  function downloadDocx(M) { download(docx(M), fileName(M, 'docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); }
  /* opens the print page in a new tab (the teacher picks «Save as PDF»); returns false when the browser blocked the tab */
  function openPdf(M, ui, win) {
    var doc = html(M, { print: ui && ui.print, hint: ui && ui.hint, autoPrint: true });
    var w = win || g.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(doc); w.document.close();
    return true;
  }

  AFAL.worksheet = { build: build, counts: counts, keyLines: keyLines, detectLang: detectLang, docx: docx, docxFiles: docxFiles, zip: zip, html: html, loadLogo: loadLogo, downloadDocx: downloadDocx, openPdf: openPdf, fileName: fileName, arDigits: arDigits, LBL: LBL };
})(typeof window !== 'undefined' ? window : globalThis);
