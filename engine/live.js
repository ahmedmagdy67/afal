/* AFAL live sessions across devices (Blooket-style: teacher starts a session, students join with a code).
   RealtimeHub has the SAME shape as AFAL.rooms.MemoryHub (connect(onMessage) -> {id, send, close}),
   so the app and RoomClient do not change. The room logic (RoomCore) runs on the TEACHER's device;
   messages travel over a broadcast channel named after the room code:
     student -> teacher : {k:'c2h', from, m}
     teacher -> students: {k:'h2c', to: clientId | 'all', m}
   channelFactory(name) must return {on(fn), subscribe() -> Promise, send(payload), close()}.
   In the site it is AFAL.cloud.channel (Supabase Realtime); in tests it is an in-memory bus. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  function rid() { return 'c' + Math.random().toString(36).slice(2, 10); }
  function copy(m) { return JSON.parse(JSON.stringify(m)); }

  function RealtimeHub(channelFactory, opts) {
    opts = opts || {};
    this.factory = channelFactory; this.rng = opts.rng || new AFAL.RNG(Date.now() >>> 0);
    this.joinTimeout = opts.joinTimeout || 6000;
  }

  RealtimeHub.prototype.connect = function (onMessage) {
    var hub = this, id = rid(), sec = rid() + rid(), st = { ch: null, room: null, code: null, host: false, closed: false, waitJoin: null, keys: {} };
    function local(m) { if (!st.closed) onMessage(copy(m)); }

    function hostDeliver(list) {
      list.forEach(function (o) {
        var target = o[0] === 'host' ? id : o[0], m = o[1];
        if (target === id || target === 'all') local(m);
        // a student on another device needs the questions: they ride only on that student's own "joined" reply
        if (target !== id && st.ch) st.ch.send({ k: 'h2c', to: target, m: m.op === 'joined' && st.payload ? Object.assign({ payload: st.payload }, m) : m });
      });
    }
    function hostReceive(from, m) { if (st.room) hostDeliver(st.room.handle(from, m)); }

    function create(m) {
      st.host = true;
      var code = AFAL.net.roomCode(hub.rng);
      st.code = code; st.payload = m.payload || null; st.room = new AFAL.rooms.RoomCore(code, m, id);
      st.ch = hub.factory('room:' + code);
      st.ch.on(function (p) {
        if (!p || p.k !== 'c2h' || typeof p.from !== 'string' || typeof p.sec !== 'string' || p.from === id) return;
        // ids are visible to everyone on the channel, so each device also proves it with a secret only it knows
        if (st.keys[p.from] && st.keys[p.from] !== p.sec) return;
        st.keys[p.from] = p.sec; hostReceive(p.from, p.m || {});
      });
      st.ch.subscribe().then(function () { local({ op: 'created', code: code, room: st.room.summary() }); },
        function () { local({ op: 'error', reason: 'network' }); });
    }
    function join(m) {
      var code = String(m.code || '').toUpperCase().trim();
      if (!/^[A-Z0-9]{3,8}$/.test(code)) { local({ op: 'error', reason: 'notfound' }); return; }
      st.code = code; st.ch = hub.factory('room:' + code);
      st.ch.on(function (p) {
        if (!p || p.k !== 'h2c' || (p.to !== id && p.to !== 'all')) return;
        if (p.m && (p.m.op === 'joined' || p.m.op === 'error')) { clearTimeout(st.waitJoin); st.waitJoin = null; }
        local(p.m);
      });
      st.ch.subscribe().then(function () {
        st.ch.send({ k: 'c2h', from: id, sec: sec, m: m });
        st.waitJoin = setTimeout(function () { st.waitJoin = null; local({ op: 'error', reason: 'notfound' }); }, hub.joinTimeout);
      }, function () { local({ op: 'error', reason: 'network' }); });
    }

    return {
      id: id,
      send: function (m) {
        if (st.closed) return;
        if (m.op === 'create') return create(m);
        if (m.op === 'join' && !st.host) return join(m);
        if (st.host) return hostReceive(id, m);
        if (st.ch) st.ch.send({ k: 'c2h', from: id, sec: sec, m: m });
      },
      close: function () {
        if (st.closed) return;
        if (!st.host && st.ch) st.ch.send({ k: 'c2h', from: id, sec: sec, m: { op: 'leave' } });
        if (st.host && st.ch) st.ch.send({ k: 'h2c', to: 'all', m: { op: 'error', reason: 'ended' } });
        st.closed = true; clearTimeout(st.waitJoin);
        var ch = st.ch; st.ch = null; if (ch) setTimeout(function () { ch.close(); }, 50);
      }
    };
  };

  /* in-memory broadcast bus with network-like behaviour (async, JSON copies, no echo to sender) — tests and offline demo */
  function MemoryBus(opts) { this.topics = {}; this.latency = (opts && opts.latency) || 0; this.sent = 0; this.drop = (opts && opts.drop) || null; }
  MemoryBus.prototype.factory = function () {
    var bus = this;
    return function (name) {
      var me = { fns: [], open: false };
      var subs = bus.topics[name] = bus.topics[name] || [];
      return {
        on: function (fn) { me.fns.push(fn); },
        subscribe: function () { me.open = true; subs.push(me); return Promise.resolve(); },
        send: function (payload) {
          var s = JSON.stringify(payload); bus.sent++;
          subs.forEach(function (o) {
            if (o === me || !o.open) return;
            if (bus.drop && bus.drop(payload)) return;
            setTimeout(function () { if (o.open) o.fns.forEach(function (fn) { fn(JSON.parse(s)); }); }, bus.latency);
          });
          return Promise.resolve('ok');
        },
        close: function () { me.open = false; var i = subs.indexOf(me); if (i >= 0) subs.splice(i, 1); }
      };
    };
  };

  AFAL.live = {
    RealtimeHub: RealtimeHub, MemoryBus: MemoryBus,
    /* the hub the app should use for a live session: Supabase when configured, otherwise this device only */
    hub: function () {
      if (AFAL.cloud && AFAL.cloud.online()) return new RealtimeHub(AFAL.cloud.channel);
      return new AFAL.rooms.MemoryHub();
    },
    crossDevice: function () { return !!(AFAL.cloud && AFAL.cloud.online()); }
  };
  if (AFAL.rooms && AFAL.rooms.ERRORS) { AFAL.rooms.ERRORS.network = 'تعذّر الاتصال، تحقّق من الإنترنت'; AFAL.rooms.ERRORS.ended = 'أنهى المعلّم الجلسة'; }
})(typeof window !== 'undefined' ? window : global);
