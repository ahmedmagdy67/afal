/* AFAL Arabic content bank: ONE bank shared by every AFAL game.
   Content types: categories (vocab), letters, grammar. Each "set" is a group of classes;
   a game asks the bank for a sorting rule (k bins + intruders) built from a set.
   Teacher sets can later be added with AFAL.bank.addSet({...}) in the same format. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var AR = AFAL.ar;

  function split(s) { return s.split('،').map(function (x) { return x.trim(); }).filter(Boolean); }

  /* ---------- Vocabulary categories ---------- */
  var VOCAB = [
    { key: 'animals', label: 'حيوانات', tier: 1, conflicts: ['birds', 'sea', 'insects'], items: split('أسد، نمر، فيل، زرافة، حصان، جمل، قطة، كلب، أرنب، دب، ذئب، ثعلب، غزال، قرد، بقرة، خروف، حمار، فأر، سنجاب، كنغر') },
    { key: 'birds', label: 'طيور', tier: 2, conflicts: ['animals', 'sea', 'insects'], items: split('عصفور، حمامة، نسر، صقر، ببغاء، بومة، بطة، دجاجة، نعامة، طاووس، غراب، بطريق، هدهد، ديك رومي، كناري') },
    { key: 'sea', label: 'كائنات بحرية', tier: 2, conflicts: ['animals', 'birds', 'insects'], items: split('سمكة، حوت، دلفين، أخطبوط، قرش، سلطعون، نجمة البحر، قنديل البحر، فقمة، جمبري، محار، حبار') },
    { key: 'insects', label: 'حشرات', tier: 3, conflicts: ['animals', 'birds', 'sea'], items: split('نملة، نحلة، فراشة، ذبابة، بعوضة، جرادة، خنفساء، صرصور، يعسوب، دبور، دعسوقة') },
    { key: 'fruits', label: 'فواكه', tier: 1, conflicts: ['drinks'], items: split('تفاح، موز، برتقال، عنب، فراولة، مانجو، بطيخ، رمان، خوخ، كمثرى، تين، أناناس، مشمش، كرز، تمر، جوافة') },
    { key: 'veg', label: 'خضروات', tier: 1, conflicts: [], items: split('جزر، بطاطس، خيار، بصل، ثوم، خس، كوسة، باذنجان، فلفل، سبانخ، بازلاء، كرنب، قرنبيط، فجل، بامية') },
    { key: 'colors', label: 'ألوان', tier: 1, conflicts: [], items: split('أحمر، أزرق، أخضر، أصفر، أسود، أبيض، بنفسجي، برتقالي، وردي، رمادي، بني، ذهبي، فضي، كحلي') },
    { key: 'jobs', label: 'مهن', tier: 1, conflicts: [], items: split('طبيب، معلم، مهندس، طيار، خباز، نجار، شرطي، ممرض، مزارع، طباخ، رسام، صياد، حداد، سائق، ميكانيكي، محامٍ') },
    { key: 'transport', label: 'وسائل نقل', tier: 1, conflicts: [], items: split('سيارة، حافلة، قطار، طائرة، سفينة، دراجة، قارب، شاحنة، مترو، مروحية، صاروخ، ترام، دراجة نارية') },
    { key: 'body', label: 'أعضاء الجسم', tier: 1, conflicts: [], items: split('رأس، يد، قدم، عين، أذن، أنف، فم، قلب، رئة، كتف، ركبة، إصبع، لسان، ظهر، بطن') },
    { key: 'clothes', label: 'ملابس', tier: 2, conflicts: [], items: split('قميص، بنطال، فستان، معطف، حذاء، جورب، قبعة، وشاح، قفاز، عباءة، جلباب، سترة، تنورة، حزام') },
    { key: 'furniture', label: 'أثاث البيت', tier: 2, conflicts: ['kitchen'], items: split('سرير، كرسي، طاولة، خزانة، أريكة، مكتب، رف، مرآة، سجادة، وسادة، ستارة') },
    { key: 'sports', label: 'رياضات', tier: 2, conflicts: ['places'], items: split('كرة القدم، السباحة، التنس، الجري، كرة السلة، الملاكمة، الفروسية، الجمباز، الكاراتيه، التزلج، الرماية، كرة الطائرة') },
    { key: 'school', label: 'أدوات مدرسية', tier: 1, conflicts: [], items: split('قلم، ممحاة، مسطرة، كراسة، حقيبة، مبراة، كتاب، سبورة، طباشير، فرجار، دفتر، مقلمة، صمغ') },
    { key: 'kitchen', label: 'أدوات المطبخ', tier: 2, conflicts: ['furniture'], items: split('ملعقة، شوكة، سكين، طبق، كوب، قدر، مقلاة، إبريق، مغرفة، صحن، مصفاة، خلاط') },
    { key: 'drinks', label: 'مشروبات', tier: 3, conflicts: ['fruits'], items: split('ماء، حليب، عصير، شاي، قهوة، كركديه، سحلب، ليموناضة، كاكاو، عرقسوس') },
    { key: 'shapes', label: 'أشكال', tier: 2, conflicts: [], items: split('مربع، مثلث، دائرة، مستطيل، معين، خماسي، سداسي، شبه منحرف، متوازي أضلاع، مكعب، أسطوانة، هرم، مخروط') },
    { key: 'music', label: 'آلات موسيقية', tier: 3, conflicts: [], items: split('عود، ناي، طبلة، كمان، بيانو، قانون، غيتار، دف، ربابة، بوق، مزمار، أكورديون') },
    { key: 'places', label: 'أماكن', tier: 2, conflicts: ['sports'], items: split('مدرسة، مستشفى، سوق، مسجد، حديقة، مطار، مكتبة، ملعب، مطعم، صيدلية، متحف، فندق، مخبز، شاطئ') },
    { key: 'weather', label: 'الطقس', tier: 3, conflicts: [], items: split('مطر، ثلج، رياح، غيوم، برق، رعد، ضباب، عاصفة، قوس قزح، ندى، صقيع، إعصار') }
  ];

  /* ---------- Sets ---------- */
  var SETS = [];
  function add(set) { SETS.push(set); return set; }

  // 1) vocab categories: dynamic groups (any k compatible categories)
  add({ id: 'vocab', domain: 'vocab', title: 'صنّف الكلمات', tier: 1, dynamic: 'vocab' });

  // 2) letters
  add({ id: 'first-letter', domain: 'letters', title: 'الحرف الأول', tier: 1, dynamic: 'firstLetter' });
  add({ id: 'sun-moon', domain: 'letters', title: 'اللام الشمسية والقمرية', tier: 3, groups: [
    { key: 'sun', label: 'لام شمسية', hint: 'اللام لا تُنطق', items: split('الشمس، التفاح، الثعلب، الدب، الذئب، الرمان، الزرافة، السمكة، الشجرة، الصقر، الضفدع، الطائرة، الظرف، الليمون، النمر، النحلة، الدجاجة، التمر، السيارة، الصيدلية، النجمة، الثلج') },
    { key: 'moon', label: 'لام قمرية', hint: 'اللام تُنطق', items: split('القمر، الأسد، البحر، الجمل، الحصان، الخبز، العين، الغزال، الفيل، الكتاب، المدرسة، الهدهد، الورد، اليد، الباب، القلم، الكرسي، الموز، الفراشة، الجبل، العنب') }
  ]});
  add({ id: 'connect', domain: 'letters', title: 'حروف تتصل وحروف لا تتصل بما بعدها', tier: 2, groups: [
    { key: 'yes', label: 'تتصل بما بعدها', items: split('ب، ت، ث، ج، ح، خ، س، ش، ص، ض، ط، ظ، ع، غ، ف، ق، ك، ل، م، ن، ه، ي') },
    { key: 'no', label: 'لا تتصل بما بعدها', items: split('ا، د، ذ، ر، ز، و') }
  ]});
  add({ id: 'dots', domain: 'letters', title: 'عدد نقاط الحرف', tier: 1, groups: [
    { key: 'd0', label: 'بلا نقاط', items: split('ا، ح، د، ر، س، ص، ط، ع، ك، ل، م، ه، و') },
    { key: 'd1', label: 'نقطة واحدة', items: split('ب، ج، خ، ذ، ز، ض، ظ، غ، ف، ن') },
    { key: 'd2', label: 'نقطتان', items: split('ت، ق، ي') },
    { key: 'd3', label: 'ثلاث نقاط', items: split('ث، ش') }
  ]});
  add({ id: 'taa', domain: 'letters', title: 'التاء المربوطة والمفتوحة', tier: 2, groups: [
    { key: 'marbuta', label: 'تاء مربوطة ة', items: split('مدرسة، شجرة، سمكة، طاولة، فراشة، حديقة، سيارة، نحلة، وردة، مكتبة، معلمة، بقرة، قطة، غرفة، مدينة') },
    { key: 'maftuha', label: 'تاء مفتوحة ت', items: split('بيت، بنت، زيت، توت، صوت، وقت، حوت، كتبت، نبات، بنات، سيارات، أخت، ياقوت، سكوت، تابوت') }
  ]});
  add({ id: 'letter-count', domain: 'letters', title: 'عدد حروف الكلمة', tier: 3, dynamic: 'letterCount' });

  // 3) grammar
  add({ id: 'pos', domain: 'grammar', title: 'اسم أم فعل أم حرف', tier: 2, groups: [
    { key: 'noun', label: 'اسم', items: split('كتاب، ولد، شجرة، مدينة، قمر، باب، سماء، طالب، بيت، نهر، جبل، معلم، وردة، طريق') },
    { key: 'verb', label: 'فعل', items: split('كتب، يلعب، اذهب، شرب، يقرأ، نام، اسمع، يجري، رسم، تعلّم، يسبح، فتح، ساعد، ينام') },
    { key: 'particle', label: 'حرف', items: split('في، من، إلى، على، عن، لم، لن، هل، ثم، أو، بل، حتى') }
  ]});
  add({ id: 'tense', domain: 'grammar', title: 'ماضٍ أم مضارع أم أمر', tier: 3, groups: [
    { key: 'past', label: 'فعل ماضٍ', items: split('كتبَ، ذهبَ، أكلَ، لعبَ، فهمَ، جلسَ، رسمَ، شربَ، سافرَ، قرأَ، سمعَ، فتحَ') },
    { key: 'present', label: 'فعل مضارع', items: split('يكتبُ، يذهبُ، يأكلُ، يلعبُ، تفهمُ، نجلسُ، أرسمُ، يشربُ، تسافرُ، يقرأُ، نسمعُ، تفتحُ') },
    { key: 'imperative', label: 'فعل أمر', items: split('اكتبْ، اذهبْ، كُلْ، العبْ، افهمْ، اجلسْ، ارسمْ، اشربْ، سافرْ، اقرأْ، اسمعْ، افتحْ') }
  ]});
  add({ id: 'gender', domain: 'grammar', title: 'مذكر أم مؤنث', tier: 1, groups: [
    { key: 'm', label: 'مذكر', items: split('ولد، رجل، قلم، كتاب، جمل، أسد، باب، طالب، معلم، قمر، بحر، ديك، حصان، نهر') },
    { key: 'f', label: 'مؤنث', items: split('بنت، امرأة، شجرة، مدرسة، ناقة، لبؤة، سيارة، طالبة، معلمة، شمس، أرض، دجاجة، فرس، نار') }
  ]});
  add({ id: 'number', domain: 'grammar', title: 'مفرد أم مثنى أم جمع', tier: 2, groups: [
    { key: 'sg', label: 'مفرد', items: split('كتاب، قلم، طالب، شجرة، بيت، نجمة، ولد، سيارة، معلم، وردة') },
    { key: 'du', label: 'مثنى', items: split('كتابان، قلمان، طالبان، شجرتان، بيتان، نجمتان، ولدان، سيارتان، معلمان، وردتان') },
    { key: 'pl', label: 'جمع', items: split('كتب، أقلام، طلاب، أشجار، بيوت، نجوم، أولاد، سيارات، معلمون، ورود') }
  ]});
  add({ id: 'plural-type', domain: 'grammar', title: 'أنواع الجمع', tier: 4, groups: [
    { key: 'ms', label: 'جمع مذكر سالم', items: split('معلمون، مهندسون، لاعبون، فلاحون، مسافرون، سائقون، كاتبون، عاملون، مسلمون، رسامون') },
    { key: 'fs', label: 'جمع مؤنث سالم', items: split('معلمات، طالبات، مهندسات، سيارات، ممرضات، لاعبات، زهرات، حافلات، طاولات، مكتبات') },
    { key: 'br', label: 'جمع تكسير', items: split('كتب، أقلام، أشجار، بيوت، رجال، جبال، أنهار، مدن، دروس، أطفال، نجوم، سفن') }
  ]});
  add({ id: 'pronouns', domain: 'grammar', title: 'الضمائر', tier: 3, groups: [
    { key: 'speaker', label: 'ضمير متكلم', items: split('أنا، نحن') },
    { key: 'addressee', label: 'ضمير مخاطب', items: split('أنتَ، أنتِ، أنتما، أنتم، أنتنّ') },
    { key: 'absent', label: 'ضمير غائب', items: split('هو، هي، هما، هم، هنّ') }
  ]});
  add({ id: 'tools', domain: 'grammar', title: 'حروف الجر وأدوات الاستفهام والنفي', tier: 4, groups: [
    { key: 'jar', label: 'حرف جر', items: split('من، إلى، عن، على، في، حتى') },
    { key: 'q', label: 'أداة استفهام', items: split('هل، متى، أين، كيف، لماذا، كم، ماذا، أيّ') },
    { key: 'neg', label: 'أداة نفي', items: split('لا، لم، لن، ليس') }
  ]});

  /* ---------- Rule builder ---------- */
  function vocabRule(rng, k, tier) {
    var pool = VOCAB.filter(function (c) { return c.tier <= tier; });
    for (var attempt = 0; attempt < 50; attempt++) {
      var picks = rng.shuffle(pool).slice(0, k + 1);   // k bins + 1 intruder source
      var ok = true;
      for (var i = 0; i < picks.length && ok; i++) for (var j = 0; j < picks.length; j++)
        if (picks[i].conflicts.indexOf(picks[j].key) >= 0) { ok = false; break; }
      if (!ok) continue;
      var binsC = picks.slice(0, k), intr = picks[k];
      return {
        setId: 'vocab', title: SETS[0].title,
        bins: binsC.map(function (c) { return { key: c.key, label: c.label }; }),
        items: binsC.map(function (c) { return { key: c.key, list: c.items }; }),
        intruders: intr.items, intruderLabel: intr.label,
        explain: function (it) { return it.key ? '«' + it.text + '» من «' + labelOf(this.bins, it.key) + '»' : '«' + it.text + '» من «' + intr.label + '»، لا تنتمي لأي صندوق'; }
      };
    }
    return null;
  }
  function allVocabWords() {
    var out = [];
    VOCAB.forEach(function (c) { c.items.forEach(function (w) { if (w.indexOf(' ') < 0) out.push(w); }); });
    return out;
  }
  function firstLetterRule(rng, k) {
    var words = allVocabWords(), byL = {};
    var first = LC ? function (w) { return latinLetters(w).charAt(0).toUpperCase(); } : AR.firstLetter;
    words.forEach(function (w) { var l = first(w); if (l) (byL[l] = byL[l] || []).push(w); });
    var letters = Object.keys(byL).filter(function (l) { return byL[l].length >= 5 && (LC || AR.letterName[l]); });
    var picks = rng.shuffle(letters).slice(0, k + 1);
    return {
      setId: 'first-letter', title: setTitle('first-letter'),
      bins: picks.slice(0, k).map(function (l) { return { key: l, label: LC ? LC.startsWith.replace('{l}', l) : 'تبدأ بـ ' + l }; }),
      items: picks.slice(0, k).map(function (l) { return { key: l, list: byL[l] }; }),
      intruders: byL[picks[k]], intruderLabel: LC ? LC.otherLetter : 'حرف آخر',
      explain: function (it) { var l = first(it.text); return LC ? LC.startsWithWhy.replace('{w}', it.text).replace('{l}', l) : '«' + it.text + '» تبدأ بحرف ' + AR.letterName[l]; }
    };
  }
  function letterCount(w) { return LC ? latinLetters(w).length : AR.stripDiacritics(w).replace(/[^ء-ي]/g, '').length; }
  function letterCountRule(rng, k) {
    var words = allVocabWords(), by = {};
    var lo = LC ? 3 : 2, hi = LC ? 7 : 6;
    words.forEach(function (w) { var n = letterCount(w); if (n >= lo && n <= hi) (by[n] = by[n] || []).push(w); });
    var counts = Object.keys(by).filter(function (n) { return by[n].length >= 6; }).map(Number).sort();
    var start = rng.int(0, Math.max(0, counts.length - k - 1));
    var picks = counts.slice(start, start + k);
    var rest = counts.filter(function (n) { return picks.indexOf(n) < 0; });
    var names = { 2: 'حرفان', 3: '3 حروف', 4: '4 حروف', 5: '5 حروف', 6: '6 حروف' };
    return {
      setId: 'letter-count', title: setTitle('letter-count'),
      bins: picks.map(function (n) { return { key: String(n), label: LC ? LC.letters.replace('{n}', n) : names[n] }; }),
      items: picks.map(function (n) { return { key: String(n), list: by[n] }; }),
      intruders: rest.length ? by[rng.pick(rest)] : [], intruderLabel: LC ? LC.otherCount : 'عدد آخر',
      explain: function (it) { var n = letterCount(it.text); return LC ? LC.lettersWhy.replace('{w}', it.text).replace('{n}', n) : '«' + it.text + '» فيها ' + AR.toArabicDigits(n) + ' حروف'; }
    };
  }
  /* ---------- content in another language ----------
     A language file (lang/xx.bank.js) can give the same sets in that language: same set ids and vocab keys,
     its own words, labels and (for language-specific topics) its own groups. Used only when that language is on. */
  var LC = null;
  function useLang(code, c) {
    if (!c || !AFAL.i18n || AFAL.i18n.lang !== code) return false;
    VOCAB.forEach(function (v) { var e = c.vocab && c.vocab[v.key]; if (e) { v.label = e[0]; v.items = e[1].split(',').map(function (x) { return x.trim(); }).filter(Boolean); } });
    SETS.forEach(function (st) {
      var e = c.sets && c.sets[st.id]; if (!e) return;
      if (e.title) st.title = e.title;
      if (e.groups) st.groups = e.groups.map(function (gr) { return { key: gr.key, label: gr.label, hint: gr.hint, items: gr.items.split(',').map(function (x) { return x.trim(); }).filter(Boolean) }; });
    });
    LC = c.ui || {}; LC.code = code; return true;
  }
  function latinLetters(w) { return w.replace(/[^A-Za-z]/g, ''); }

  function setTitle(id) { for (var i = 0; i < SETS.length; i++) if (SETS[i].id === id) return SETS[i].title; return ''; }
  function labelOf(bins, key) { for (var i = 0; i < bins.length; i++) if (bins[i].key === key) return bins[i].label; return ''; }

  function staticRule(set, rng, k) {
    var groups = set.groups;
    var kk = Math.min(k, groups.length);
    var order = rng.shuffle(groups);
    var chosen = order.slice(0, kk), rest = order.slice(kk);
    var intr = [];
    rest.forEach(function (gr) { intr = intr.concat(gr.items); });
    // avoid an intruder text that also appears in a chosen class (e.g. «سيارات»)
    var inChosen = {};
    chosen.forEach(function (gr) { gr.items.forEach(function (t) { inChosen[t] = 1; }); });
    intr = intr.filter(function (t) { return !inChosen[t]; });
    return {
      setId: set.id, title: set.title,
      bins: chosen.map(function (gr) { return { key: gr.key, label: gr.label }; }),
      items: chosen.map(function (gr) { return { key: gr.key, list: gr.items.filter(function (t) { return !rest.some(function (r) { return r.items.indexOf(t) >= 0; }); }) }; }),
      intruders: intr, intruderLabel: rest.map(function (r) { return r.label; }).join('/'),
      explain: function (it) {
        if (!it.key) return '«' + it.text + '» ليست من الصناديق («' + this.intruderLabel + '»)';
        var gr = groups.filter(function (x) { return x.key === it.key; })[0];
        return '«' + it.text + '»: «' + gr.label + '»' + (gr.hint ? ' (' + gr.hint + ')' : '');
      }
    };
  }

  AFAL.bank = {
    vocab: VOCAB, sets: SETS,
    addSet: function (set) { return add(set); },
    useLang: useLang, lang: function () { return LC ? LC.code : 'ar'; },
    getSet: function (id) { return SETS.filter(function (s) { return s.id === id; })[0]; },
    /* returns a sorting rule: {bins, items, intruders, explain} */
    buildRule: function (setId, rng, k, tier) {
      var set = this.getSet(setId);
      if (set.dynamic === 'vocab') return vocabRule(rng, k, tier || 5);
      if (set.dynamic === 'firstLetter') return firstLetterRule(rng, k);
      if (set.dynamic === 'letterCount') return letterCountRule(rng, k);
      return staticRule(set, rng, k);
    },
    maxBins: function (setId) { var s = this.getSet(setId); return s.groups ? s.groups.length : 4; },
    stats: function () {
      var n = 0; VOCAB.forEach(function (c) { n += c.items.length; });
      var m = 0; SETS.forEach(function (s) { (s.groups || []).forEach(function (gr) { m += gr.items.length; }); });
      return { vocabCategories: VOCAB.length, vocabWords: n, staticItems: m, sets: SETS.length };
    }
  };
})(window);
