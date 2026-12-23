/* AFAL cloud: connects the site to Supabase when config.js has a project URL and anon key.
   Without them every function here is a safe no-op and the site keeps working on the device only.

   What it does when configured:
   - Teacher accounts: e-mail + password in Supabase Auth (role 'teacher' in the profile, set by the
     server trigger). Student accounts stay on the device (no e-mail is ever asked from a child);
     students who join a live session or homework only type a display name.
   - Cloud save: the teacher's save (question sets, homework, settings) is copied to the `saves` table
     and pulled back on another device after sign-in.
   - Homework: the teacher publishes a set as an exam row with a short code; a student opens it with
     the code (anonymous sign-in, no e-mail) and sends the result with the name they typed.
   - Live sessions: engine/live.js uses cloud.channel() (Supabase Realtime broadcast). */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, CFG = g.AFAL_CONFIG || {};
  var client = null, saveTimer = null, pushing = false;

  function configured() { return !!(CFG.supabaseUrl && CFG.supabaseAnonKey && g.supabase && g.supabase.createClient); }
  function err(code, cause) { var e = new Error(code); e.code = code; if (cause) e.cause = cause; return e; }
  function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim()); }
  function mapAuthError(e) {
    var m = String((e && (e.message || e.code)) || '').toLowerCase();
    if (/fetch|network|failed to/.test(m)) return err('network', e);
    if (/already|registered|exists/.test(m)) return err('exists', e);
    if (/not confirmed|confirm/.test(m)) return err('confirm', e);
    if (/password/.test(m) && /least|short|weak/.test(m)) return err('password', e);
    if (/email/.test(m) && /invalid/.test(m)) return err('email', e);
    return err('wrong', e);
  }

  /* ---------- auth adapter for AFAL.auth.useBackend ---------- */
  function SupabaseBackend(local) {
    return {
      name: 'supabase',
      signUp: function (role, name, username, password) {
        if (role !== 'teacher') return local.signUp(role, name, username, password);   // students: device account
        if (!String(name || '').trim()) return Promise.reject(err('name'));
        if (!isEmail(username)) return Promise.reject(err('email'));
        if (String(password || '').length < 8) return Promise.reject(err('password'));
        var redirect = (CFG.siteUrl || (g.location.origin + g.location.pathname)).replace(/#.*$/, '');
        return client.auth.signUp({ email: String(username).trim(), password: password,
          options: { data: { role: 'teacher', display_name: String(name).trim().slice(0, 40) }, emailRedirectTo: redirect } })
          .then(function (r) {
            if (r.error) throw mapAuthError(r.error);
            if (!r.data.session) throw err('confirm');                    // e-mail confirmation is on
            return toSession(r.data.user, name);
          });
      },
      signIn: function (username, password) {
        if (!isEmail(username)) return local.signIn(username, password);
        return client.auth.signInWithPassword({ email: String(username).trim(), password: password }).then(function (r) {
          if (r.error) throw mapAuthError(r.error);
          return loadProfile(r.data.user).then(function (p) { return toSession(r.data.user, p && p.display_name, p && p.role); })
            .then(function (s) { return pullSave(s.uid).then(function () { return s; }); });
        });
      },
      signOut: function () { return client.auth.signOut().then(function () {}, function () {}); }
    };
  }
  function toSession(user, name, role) {
    var md = user.user_metadata || {};
    return { uid: user.id, role: role || md.role || 'teacher', name: String(name || md.display_name || md.full_name || md.name || '').trim().slice(0, 40), username: user.email, cloud: true };
  }
  function loadProfile(user) {
    return client.from('profiles').select('role, display_name, plan, role_chosen').eq('id', user.id).maybeSingle()
      .then(function (r) { return r.data || null; }, function () { return null; });
  }

  /* ---------- cloud save (teachers) ---------- */
  function sessionIsCloud() { var s = AFAL.auth && AFAL.auth.session(); return !!(client && s && s.cloud && s.uid); }
  function pullSave(uid) {
    if (!client) return Promise.resolve();
    return client.from('saves').select('data, updated_at').eq('user_id', uid).maybeSingle().then(function (r) {
      if (!r || r.error || !r.data) return;
      var key = 'afal.save.v1.u.' + uid, local = null;
      try { local = JSON.parse(g.localStorage.getItem(key) || 'null'); } catch (e) {}
      var cloudAt = Date.parse(r.data.updated_at) || 0, localAt = (local && local._savedAt) || 0;
      if (!local || cloudAt > localAt) { try { g.localStorage.setItem(key, JSON.stringify(r.data.data)); } catch (e) {} }
    }, function () {});
  }
  function pushSave() {
    if (!sessionIsCloud() || pushing || !AFAL.save || !AFAL.save.data) return;
    pushing = true;
    var uid = AFAL.auth.uid(), data = JSON.parse(JSON.stringify(AFAL.save.data));
    client.from('saves').upsert({ user_id: uid, data: data, updated_at: new Date().toISOString() })
      .then(function () { pushing = false; }, function () { pushing = false; });
  }
  function hookSave() {
    if (!AFAL.save || AFAL.save._cloudHooked) return;
    var w = AFAL.save.write;
    AFAL.save.write = function () {
      if (this.data) this.data._savedAt = Date.now();
      w.apply(this, arguments);
      if (sessionIsCloud()) { clearTimeout(saveTimer); saveTimer = setTimeout(pushSave, 2500); }
    };
    AFAL.save._cloudHooked = true;
  }

  /* ---------- homework (exam rows with a short code) ---------- */
  function ensureStudentAuth() {
    return client.auth.getSession().then(function (r) {
      if (r.data && r.data.session) return r.data.session.user;
      return client.auth.signInAnonymously().then(function (a) { if (a.error) throw mapAuthError(a.error); return a.data.user; });
    });
  }
  var homework = {
    publish: function (code, title, gameId, data) {
      if (!sessionIsCloud()) return Promise.reject(err('offline'));
      return client.from('exams').upsert({ teacher_id: AFAL.auth.uid(), code: String(code).toUpperCase(), title: String(title || '').slice(0, 120), game_id: gameId || 'quiz', data: data, is_open: true }, { onConflict: 'code' })
        .select('id, code').single().then(function (r) { if (r.error) throw err('denied', r.error); return r.data; });
    },
    close: function (code) {
      if (!sessionIsCloud()) return Promise.reject(err('offline'));
      return client.from('exams').update({ is_open: false }).eq('code', String(code).toUpperCase()).then(function (r) { if (r.error) throw err('denied', r.error); });
    },
    open: function (code) {
      if (!client) return Promise.reject(err('offline'));
      return ensureStudentAuth().then(function () { return client.rpc('get_exam_by_code', { p_code: code }); })
        .then(function (r) { if (r.error || !r.data || !r.data.length) throw err('notfound'); return r.data[0]; });
    },
    submit: function (examId, name, gameId, score, total, answers) {
      if (!client) return Promise.reject(err('offline'));
      return ensureStudentAuth().then(function (u) {
        return client.from('results').insert({ exam_id: examId, student_id: u.id, student_name: String(name || '').trim().slice(0, 40) || null, game_id: gameId, score: score | 0, total: total | 0, answers: answers || [] });
      }).then(function (r) { if (r.error) throw err('denied', r.error); });
    },
    results: function (code) {
      if (!sessionIsCloud()) return Promise.reject(err('offline'));
      return client.from('exams').select('id, title, code, results(student_name, game_id, score, total, answers, created_at)').eq('code', String(code).toUpperCase()).maybeSingle()
        .then(function (r) { if (r.error) throw err('denied', r.error); return r.data; });
    }
  };

  /* ---------- realtime channel for live sessions ---------- */
  function channel(name) {
    if (!client) return null;
    var ch = client.channel('afal:' + name, { config: { broadcast: { self: false, ack: false } } }), fns = [];
    ch.on('broadcast', { event: 'm' }, function (e) { fns.forEach(function (fn) { fn(e.payload); }); });
    return {
      on: function (fn) { fns.push(fn); },
      subscribe: function () {
        return new Promise(function (res, rej) {
          ch.subscribe(function (status) { if (status === 'SUBSCRIBED') res(); else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') rej(err('network')); });
        });
      },
      send: function (payload) { return ch.send({ type: 'broadcast', event: 'm', payload: payload }); },
      close: function () { try { client.removeChannel(ch); } catch (e) {} }
    };
  }

  /* ---------- «تذكّرني»: where the teacher's sign-in is kept ----------
     checked (default): localStorage, so the teacher stays signed in on this device;
     unchecked: sessionStorage, so the sign-in ends when the browser is closed. */
  var REM = 'afal.remember';
  function remember() { try { return g.localStorage.getItem(REM) !== '0'; } catch (e) { return true; } }
  function setRemember(on) { try { g.localStorage.setItem(REM, on ? '1' : '0'); } catch (e) {} }
  var authStorage = {
    getItem: function (k) { try { var v = g.localStorage.getItem(k); if (v == null) v = g.sessionStorage.getItem(k); return v; } catch (e) { return null; } },
    setItem: function (k, v) { try { var keep = remember(); (keep ? g.localStorage : g.sessionStorage).setItem(k, v); (keep ? g.sessionStorage : g.localStorage).removeItem(k); } catch (e) {} },
    removeItem: function (k) { try { g.localStorage.removeItem(k); g.sessionStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------- teacher sign-in with Google ---------- */
  function homeUrl() { return (CFG.siteUrl || (g.location.origin + g.location.pathname)).replace(/[?#].*$/, '').replace(/\/?$/, '/'); }
  var PROLE = 'afal.pendingRole', ROLES = ['student', 'teacher', 'parent', 'school'];
  function googleSignIn(keep, role, provider) {
    if (!client) return Promise.reject(err('offline'));
    setRemember(keep !== false);
    try { g.localStorage.setItem(PROLE, ROLES.indexOf(role) >= 0 ? role : 'student'); } catch (e) {}
    var ms = provider === 'azure';   // Microsoft: Outlook/Hotmail and school/work Microsoft 365 accounts
    return client.auth.signInWithOAuth({ provider: ms ? 'azure' : 'google', options: ms ? { redirectTo: homeUrl(), scopes: 'email', queryParams: { prompt: 'select_account' } } : { redirectTo: homeUrl(), queryParams: { prompt: 'select_account' } } })
      .then(function (r) { if (r && r.error) throw mapAuthError(r.error); });
  }
  /* ---------- e-mail + password accounts (for anyone who doesn't want Google) ----------
     The Edge Function «account» creates the account, e-mails a 6-digit code from the site's Gmail and confirms it,
     and changes a forgotten password after a code; signing in is Supabase's own password sign-in. */
  function account(body) {
    if (!client) return Promise.reject(err('offline'));
    return client.functions.invoke('account', { body: body }).then(function (r) {
      if (r && !r.error) return r.data || {};
      var ctx = r && r.error && r.error.context;
      var p = ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return {}; }) : Promise.resolve({});
      return p.then(function (b) { return b && b.error ? b : { error: ctx && ctx.status ? 'server' : 'network' }; });
    }, function () { return { error: 'network' }; });
  }
  function passwordSignIn(email, password, keep, role) {
    if (!client) return Promise.reject(err('offline'));
    setRemember(keep !== false);
    try { g.localStorage.setItem(PROLE, ROLES.indexOf(role) >= 0 ? role : 'student'); } catch (e) {}
    return client.auth.signInWithPassword({ email: String(email || '').trim().toLowerCase(), password: String(password || '') }).then(function (r) {
      if (r && r.error) { try { g.localStorage.removeItem(PROLE); } catch (e) {} throw mapAuthError(r.error); }
      return r && r.data;
    }, function (e) { throw mapAuthError(e); });
  }
  /* after Google sends the teacher back (or on any visit): turn a Supabase sign-in into the site's session.
     Resolves with the new session when one was adopted, otherwise null. Anonymous student sign-ins are ignored. */
  function adopt() {
    if (!client) return Promise.resolve(null);
    var Auth = AFAL.auth;
    return client.auth.getSession().then(function (r) {
      var sess = r && r.data && r.data.session, user = sess && sess.user, cur = Auth.session();
      try { if (/[?&]code=/.test(g.location.search) && g.history && g.history.replaceState) g.history.replaceState(null, '', g.location.pathname + g.location.hash); } catch (e) {}
      if (!user || user.is_anonymous) {
        // a remembered-off sign-in ended with the browser: drop the site session too
        if (cur && cur.cloud && !cur.guest && Auth.clear) Auth.clear();
        return null;
      }
      if (cur && cur.cloud && cur.uid === user.id) return null;
      var picked = 'student'; try { picked = g.localStorage.getItem(PROLE) || 'student'; g.localStorage.removeItem(PROLE); } catch (e) {}
      // an e-mail on a school's teacher list is linked to that school first (and becomes a teacher if no role was chosen yet)
      var linked = client.rpc('link_me').then(function (r) { return (r && !r.error && r.data && r.data[0]) || null; }, function () { return null; });
      return linked.then(function () { return loadProfile(user); }).then(function (p) {
        // first Google sign-in: the role picked on the site is saved once on the server (then locked)
        if (p && p.role_chosen === false) return client.rpc('set_my_role', { p_role: picked }).then(function (r) { if (!r.error && r.data) p.role = r.data; return p; }, function () { return p; });
        return p;
      }).then(function (p) {
        var s = toSession(user, p && p.display_name, (p && p.role) || 'student');
        Auth.set(s);
        return pullSave(s.uid).then(function () { return s; });
      });
    }, function () { return null; });
  }

  AFAL.cloud = {
    configured: configured,
    online: function () { return !!client; },
    isEmail: isEmail,
    init: function () {
      if (client || !configured()) return false;
      client = g.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: authStorage } });
      if (AFAL.auth && AFAL.auth.useBackend) AFAL.auth.useBackend(SupabaseBackend(AFAL.auth.local));
      hookSave();
      return true;
    },
    channel: channel,
    client: function () { return client; },   // engine/school.js (school and parent pages)
    homework: homework,
    googleSignIn: googleSignIn,
    passwordSignIn: passwordSignIn,
    account: account,
    adopt: adopt,
    remember: remember,
    providers: function () { var p = CFG.authProviders; return (p && p.length ? p : ['google']).slice(); },
    _backend: SupabaseBackend   // exposed for tests
  };
})(typeof window !== 'undefined' ? window : global);
