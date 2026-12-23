/* AFAL session layer. Games never apply player input directly: they send actions through a
   session. Today: LocalSession (same device, 1-4 players + bots). Later: RoomSession talks to the
   room-code server with the SAME action format, so games need no change.

   Determinism contract (what makes rooms possible):
   - level = AFAL.levels.generate(game, n) or .match(game, difficulty, seed)  -> identical everywhere
   - the game simulation advances in fixed ticks (60/s) and spawns only from the seeded RNG
   - every player input is an action {t: tick, p: seat, type, ...}; applying the same actions at the
     same ticks gives the same state on every device (checked with state hashes).

   Two kinds of online play share one server:
   1) class rooms (exam/practice, up to 15 players by default, split into groups): every device plays its own
      copy of the exam; the server only carries join/groups/progress/results. Server logic + protocol:
      engine/rooms.js (RoomCore, tested in node with 15+ clients through MemoryHub).
   2) head-to-head match rooms (2-4 players racing on the same level) use the action protocol below.

   Match room protocol (to implement server-side later, JSON over WebSocket):
   C->S {op:'create', game, maxSeats}            S->C {op:'created', code:'4F7K2', seat:0}
   C->S {op:'join', code, name}                  S->C {op:'joined', seat, players:[...]} | {op:'error', reason:'full'|'notfound'}
   C->S {op:'start', level|difficulty, seed}     S->ALL {op:'start', level, seed, startAt}
   C->S {op:'act', a:{t,p,type,...}}             S->ALL {op:'act', a}   (server orders actions, adds input delay)
   C->S {op:'hash', t, h}                        S->C {op:'desync', t}  (resync by replaying actions)
   Server fills empty seats with bots only if the host asks for it. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;

  function LocalSession(opts) {
    this.kind = 'local';
    this.players = opts.players;            // [{seat, name, color, bot:false|{skill}}]
    this.seed = opts.seed >>> 0;
    this.listeners = [];
    this.log = [];                          // full action log (replays, bug reports, future resync)
    this.tick = 0;
  }
  LocalSession.prototype.onAction = function (fn) { this.listeners.push(fn); };
  LocalSession.prototype.send = function (action) {
    action.t = this.tick;
    this.log.push(action);
    for (var i = 0; i < this.listeners.length; i++) this.listeners[i](action);
  };
  LocalSession.prototype.setTick = function (t) { this.tick = t; };
  LocalSession.prototype.close = function () { this.listeners = []; };

  /* Not connected yet: no server exists. Kept here so the interface is fixed and testable. */
  function RoomSession(opts) {
    this.kind = 'room'; this.url = opts.url; this.code = opts.code || null;
    this.players = []; this.listeners = []; this.log = []; this.tick = 0; this.ws = null;
  }
  RoomSession.prototype.connect = function () {
    var self = this;
    return new Promise(function (resolve, reject) {
      if (!self.url) return reject(new Error('no room server configured yet'));
      var ws = self.ws = new WebSocket(self.url);
      ws.onopen = function () { resolve(self); };
      ws.onerror = function () { reject(new Error('room server unreachable')); };
      ws.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.op === 'act') { self.log.push(m.a); self.listeners.forEach(function (fn) { fn(m.a); }); }
        if (m.op === 'joined' || m.op === 'created') { self.players = m.players || self.players; self.code = m.code || self.code; }
      };
    });
  };
  RoomSession.prototype.onAction = LocalSession.prototype.onAction;
  RoomSession.prototype.send = function (action) { action.t = this.tick; if (this.ws) this.ws.send(JSON.stringify({ op: 'act', a: action })); };
  RoomSession.prototype.setTick = function (t) { this.tick = t; };
  RoomSession.prototype.close = function () { if (this.ws) this.ws.close(); this.listeners = []; };

  AFAL.net = {
    LocalSession: LocalSession, RoomSession: RoomSession,
    roomCode: function (rng) { var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', s = ''; for (var i = 0; i < 5; i++) s += A[Math.floor(rng.next() * A.length)]; return s; }
  };
})(window);
