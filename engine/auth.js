/* AFAL accounts: one sign-in layer for the whole platform (student / teacher).
   Now:   LocalBackend keeps accounts on this device (localStorage), passwords stored as salted SHA-256.
          This is NOT real security: anyone with the device can read local data. It exists so the whole flow
          (role choice, sign-up, sign-in, sign-out, per-account data) works today and is tested.
   Later: a server backend (e.g. Supabase or Firebase, free tier) plugs in with AFAL.auth.useBackend(adapter):
          the adapter implements signUp / signIn / signOut with the same promises, and the rest of the site
          does not change. See docs/AUTH_BACKEND.md.
   Data:  each signed-in account gets its own save (afal.save.v1.u.<uid>): progress, question banks, exams, results.
          Guests (students who enter with a code and no account) use the shared device save. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, LS = g.localStorage;
  var SKEY = 'afal.session', AKEY = 'afal.accounts';
  function read(k, d) { try { var v = LS.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function norm(u) { return String(u || '').trim().toLowerCase(); }
  function sha(text) {
    var c = g.crypto && g.crypto.subtle;
    if (c && g.TextEncoder) return c.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
    var h = 2166136261; for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }   // no WebCrypto: weak fallback
    return Promise.resolve('f' + h.toString(16));
  }
  function fail(code) { var e = new Error(code); e.code = code; return Promise.reject(e); }

  var LocalBackend = {
    name: 'local',
    signUp: function (role, name, username, password) {
      var u = norm(username), acc = read(AKEY, {});
      if (role !== 'student' && role !== 'teacher') return fail('role');
      if (!String(name || '').trim()) return fail('name');
      if (!/^[a-z0-9_.\-]{3,30}$/.test(u)) return fail('username');
      if (String(password || '').length < 6) return fail('password');
      if (acc[u]) return fail('taken');
      var salt = rid();
      return sha(salt + ':' + password).then(function (hash) {
        var first = !Object.keys(acc).length;
        acc[u] = { uid: rid(), role: role, name: String(name).trim(), salt: salt, hash: hash, created: Date.now() };
        write(AKEY, acc);
        return { uid: acc[u].uid, role: role, name: acc[u].name, username: u, first: first };
      });
    },
    signIn: function (username, password) {
      var u = norm(username), a = read(AKEY, {})[u];
      if (!a) return fail('wrong');
      return sha(a.salt + ':' + password).then(function (hash) {
        if (hash !== a.hash) throw Object.assign(new Error('wrong'), { code: 'wrong' });
        return { uid: a.uid, role: a.role, name: a.name, username: u };
      });
    },
    signOut: function () { return Promise.resolve(); }
  };
  var backend = LocalBackend;

  var A = AFAL.auth = {
    ERR: { role: 'اختر طالبًا أو معلّمًا', name: 'اكتب اسمك', username: 'اسم المستخدم من 3 إلى 30 حرفًا إنجليزيًا أو رقمًا، دون مسافات', password: 'كلمة المرور 6 أحرف على الأقل', taken: 'اسم المستخدم هذا مستخدم، اختر اسمًا آخر', wrong: 'اسم المستخدم أو كلمة المرور غير صحيحة', email: 'اكتب بريدًا إلكترونيًا صحيحًا', confirm: 'أرسلنا رسالة تأكيد إلى بريدك. افتحها ثم سجّل الدخول.', network: 'تعذّر الاتصال بالخادم، تحقّق من الإنترنت وحاول مرة أخرى', exists: 'هذا البريد مسجَّل من قبل، سجّل الدخول بدلًا من ذلك' },
    local: LocalBackend,
    backendName: function () { return backend.name; },
    useBackend: function (b) { backend = b; },
    session: function () { return read(SKEY, null); },
    role: function () { var s = A.session(); return s ? s.role : null; },
    uid: function () { var s = A.session(); return s && !s.guest ? s.uid : null; },
    saveKey: function () { var u = A.uid(); return u ? 'afal.save.v1.u.' + u : 'afal.save.v1'; },
    signUp: function (role, name, username, password) {
      return backend.signUp(role, name, username, password).then(function (s) {
        // the first account on this device inherits what was already played / written here (so nothing is lost)
        if (s.first) { try { var old = LS.getItem('afal.save.v1'); if (old) LS.setItem('afal.save.v1.u.' + s.uid, old); } catch (e) {} }
        delete s.first; write(SKEY, s); return s;
      });
    },
    signIn: function (username, password) { return backend.signIn(username, password).then(function (s) { write(SKEY, s); return s; }); },
    set: function (s) { write(SKEY, s); return s; },          // used by the cloud layer after a Google sign-in
    clear: function () { try { LS.removeItem(SKEY); } catch (e) {} },
    guest: function (role, name) { var s = { guest: true, role: role, name: String(name || '').trim() }; write(SKEY, s); return s; },
    signOut: function () { return backend.signOut().then(function () { try { LS.removeItem(SKEY); } catch (e) {} }); }
  };
})(window);
