/* AFAL rooms. The teacher picks the exam type:
   - individual: every student joins with ONE shared code and gets the same questions (room default 100, the stated room-capacity default).
   - group: the teacher sets the number of groups; each group holds at most 15 members (adjustable), so room size = groups x per-group limit.
   RoomCore is the room SERVER logic with no network inside: capacity, groups, reconnect, live board, results.
   The future WebSocket server only has to pass messages to RoomCore.handle() and deliver its replies.
   MemoryHub runs RoomCore inside the page (no server) so the whole flow can be played and tested today.

   Protocol (JSON messages; same over MemoryHub today and WebSocket later):
   host -> {op:'create', game, exam, groups (0 = individual), groupMax (default 15), max (individual only), assign:'auto'|'pick', names?}   -> host {op:'created', code, room}
   any  -> {op:'join', code, name, group?}      -> you {op:'joined', seat, group, rejoin, room} + all {op:'room', room}
                                                   or you {op:'error', reason:'notfound'|'full'|'group-full'|'started'|'name'|'name-taken'}
   host -> {op:'move', seat, group}              (host moves a player between groups, lobby only)
   any  -> {op:'pick', group}                    (player changes group, lobby only, when assign = 'pick')
   host -> {op:'start', seed}                    -> all {op:'start', seed, startAt}
   any  -> {op:'progress', n, of, c, s}          -> all {op:'board', board}   (server should throttle to ~2/s)
   any  -> {op:'result', rec}                    -> host {op:'result', seat, rec} + all {op:'board', board}; all {op:'done'} when every online player finished
   any  -> {op:'leave'} / connection lost        -> player kept (offline); joining again with the same name restores seat, group and progress
   Rules enforced here (server side): per-group limit (default 15) and room limit, balanced auto groups (never into a full group),
   no joining after start (rejoin of an existing name is allowed), unique names per room. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var GROUPS = [{ name: 'الصقور', color: '#FF5A36' }, { name: 'النجوم', color: '#FFC93C' }, { name: 'الموج', color: '#22C3A6' }, { name: 'البرق', color: '#8B6CFF' }, { name: 'الأرز', color: '#3FA7FF' }, { name: 'النخيل', color: '#7BD35A' }, { name: 'القمر', color: '#FF7EB6' }, { name: 'الجبل', color: '#B08A5A' }];
  var GROUP_MAX = 15, SOLO_MAX = 100, HARD_CAP = 200;
  function norm(n) { return String(n || '').trim().replace(/\s+/g, ' '); }
  function groupName(i, names) { var n = (names && names[i]) || (GROUPS[i] ? GROUPS[i].name : 'مجموعة ' + (i + 1)); return g.AFAL && g.AFAL.i18n && !(names && names[i]) ? g.AFAL.i18n.ui(n) : n; }

  function RoomCore(code, opts, hostId) {
    this.code = code; this.host = hostId; this.game = opts.game; this.exam = opts.exam || null;
    this.groups = Math.max(0, Math.min(GROUPS.length, opts.groups | 0)); if (this.groups === 1) this.groups = 0;
    this.groupMax = this.groups ? Math.max(2, Math.min(50, opts.groupMax | 0 || GROUP_MAX)) : 0;
    this.max = this.groups ? this.groups * this.groupMax : Math.max(2, Math.min(HARD_CAP, opts.max | 0 || SOLO_MAX));
    this.assign = opts.assign === 'pick' ? 'pick' : 'auto'; this.names = opts.names || null;
    this.state = 'lobby'; this.players = []; this.seed = 0;
  }
  var R = RoomCore.prototype;
  R.bySeat = function (s) { return this.players[s]; };
  R.byClient = function (id) { for (var i = 0; i < this.players.length; i++) if (this.players[i].client === id) return this.players[i]; return null; };
  R.groupSizes = function () { var c = []; for (var i = 0; i < this.groups; i++) c.push(0); this.players.forEach(function (p) { if (p.group >= 0) c[p.group]++; }); return c; };
  R.balancedGroup = function () { var c = this.groupSizes(), best = -1; for (var i = 0; i < c.length; i++) if (c[i] < this.groupMax && (best < 0 || c[i] < c[best])) best = i; return best; };
  R.summary = function () {
    var self = this;
    return { code: this.code, game: this.game, exam: this.exam, max: this.max, groups: this.groups, groupMax: this.groupMax, type: this.groups ? 'group' : 'individual', assign: this.assign, state: this.state, count: this.players.length,
      groupList: this.groupSizes().map(function (n, i) { return { g: i, name: groupName(i, self.names), color: GROUPS[i].color, n: n }; }),
      players: this.players.map(function (p) { return { seat: p.seat, name: p.name, group: p.group, online: p.online, done: p.done }; }) };
  };
  R.join = function (clientId, name, pick) {
    name = norm(name); if (name.length < 2) return { error: 'name' };
    var ex = this.players.filter(function (p) { return p.name === name; })[0];
    if (ex) {
      if (ex.online && ex.client !== clientId) return { error: 'name-taken' };
      ex.online = true; ex.client = clientId; return { player: ex, rejoin: true };
    }
    if (this.state !== 'lobby') return { error: 'started' };
    if (this.players.length >= this.max) return { error: 'full' };
    var grp = -1;
    if (this.groups) {
      if (this.assign === 'pick' && pick >= 0 && pick < this.groups) { if (this.groupSizes()[pick] >= this.groupMax) return { error: 'group-full' }; grp = pick; }
      else grp = this.balancedGroup();
      if (grp < 0) return { error: 'full' };
    }
    var p = { seat: this.players.length, name: name, client: clientId, group: grp, online: true, done: false, prog: { n: 0, of: 0, c: 0, s: 0 }, rec: null };
    this.players.push(p); return { player: p, rejoin: false };
  };
  R.board = function () {
    var self = this, teams = [];
    for (var i = 0; i < this.groups; i++) teams.push({ g: i, name: groupName(i, this.names), color: GROUPS[i].color, members: 0, n: 0, c: 0, s: 0, done: 0 });
    var players = this.players.map(function (p) {
      var pr = p.prog, row = { seat: p.seat, name: p.name, group: p.group, n: pr.n, of: pr.of, c: pr.c, s: pr.s, pct: pr.n ? Math.round(pr.c / pr.n * 100) : 0, done: p.done, online: p.online };
      if (p.group >= 0) { var t = teams[p.group]; t.members++; t.n += pr.n; t.c += pr.c; t.s += pr.s; if (p.done) t.done++; }
      return row;
    }).sort(function (a, b) { return b.c - a.c || b.s - a.s; });
    // teams of different sizes stay fair: rank by correct answers per member, then accuracy
    teams.forEach(function (t) { t.avg = t.members ? t.c / t.members : 0; t.pct = t.n ? Math.round(t.c / t.n * 100) : 0; });
    var ranked = teams.slice().sort(function (a, b) { return b.avg - a.avg || b.pct - a.pct; });
    ranked.forEach(function (t, i) { t.rank = i + 1; });
    return { state: this.state, teams: ranked, players: players };
  };
  /* one message in -> list of [target, message] out. target: client id | 'all' | 'host' */
  R.handle = function (clientId, m) {
    var out = [], self = this, me = this.byClient(clientId), isHost = clientId === this.host;
    function err(reason) { out.push([clientId, { op: 'error', reason: reason }]); return out; }
    function roomAll() { out.push(['all', { op: 'room', room: self.summary() }]); }
    if (m.op === 'join') {
      var r = this.join(clientId, m.name, m.group == null ? -1 : m.group | 0);
      if (r.error) return err(r.error);
      out.push([clientId, { op: 'joined', seat: r.player.seat, group: r.player.group, rejoin: r.rejoin, room: this.summary(), seed: this.state !== 'lobby' ? this.seed : null, prog: r.player.prog }]);
      roomAll(); return out;
    }
    if (m.op === 'move') { if (!isHost || this.state !== 'lobby') return err('denied'); var p = this.bySeat(m.seat); if (!p || m.group < 0 || m.group >= this.groups) return err('bad'); if (p.group !== m.group && this.groupSizes()[m.group] >= this.groupMax) return err('group-full'); p.group = m.group; roomAll(); return out; }
    if (m.op === 'pick') { if (!me || this.state !== 'lobby' || this.assign !== 'pick' || m.group < 0 || m.group >= this.groups) return err('denied'); if (me.group !== m.group && this.groupSizes()[m.group] >= this.groupMax) return err('group-full'); me.group = m.group; roomAll(); return out; }
    if (m.op === 'start') { if (!isHost) return err('denied'); if (!this.players.length) return err('empty'); this.state = 'play'; this.seed = m.seed >>> 0; out.push(['all', { op: 'start', seed: this.seed, startAt: Date.now() + 1500 }]); roomAll(); return out; }
    if (m.op === 'progress') { if (!me || this.state !== 'play') return out; me.prog = { n: m.n | 0, of: m.of | 0, c: m.c | 0, s: m.s | 0 }; out.push(['all', { op: 'board', board: this.board() }]); return out; }
    if (m.op === 'result') {
      if (!me || me.done) return out; me.done = true; me.rec = m.rec;
      if (m.rec) me.prog = { n: m.rec.tot, of: m.rec.tot, c: m.rec.c, s: me.prog.s };
      out.push(['host', { op: 'result', seat: me.seat, group: me.group, rec: m.rec }]); out.push(['all', { op: 'board', board: this.board() }]);
      if (this.players.every(function (p) { return p.done || !p.online; })) { this.state = 'done'; out.push(['all', { op: 'done', board: this.board() }]); }
      roomAll(); return out;
    }
    if (m.op === 'leave') { if (me) { me.online = false; roomAll(); } return out; }
    return err('unknown');
  };

  /* In-page transport: several clients, one RoomCore per code. Replaced by a WebSocket server later. */
  function MemoryHub(rng) { this.rooms = {}; this.clients = {}; this.rng = rng || new AFAL.RNG(Date.now() >>> 0); this.nextId = 1; this.sent = 0; }
  MemoryHub.prototype.connect = function (onMessage) {
    var id = 'c' + (this.nextId++), hub = this; this.clients[id] = { on: onMessage, room: null };
    return { id: id, send: function (m) { hub.receive(id, m); }, close: function () { hub.receive(id, { op: 'leave' }); delete hub.clients[id]; } };
  };
  MemoryHub.prototype.deliver = function (room, list) {
    var hub = this;
    list.forEach(function (o) {
      var target = o[0], msg = JSON.parse(JSON.stringify(o[1]));  // same copy semantics as a network
      var ids = target === 'all' ? Object.keys(hub.clients).filter(function (k) { return hub.clients[k].room === room.code; }) : [target === 'host' ? room.host : target];
      ids.forEach(function (k) { var c = hub.clients[k]; if (c) { hub.sent++; c.on(msg); } });
    });
  };
  MemoryHub.prototype.receive = function (id, m) {
    var c = this.clients[id]; if (!c) return;
    if (m.op === 'create') {
      var code; do { code = AFAL.net.roomCode(this.rng); } while (this.rooms[code]);
      var room = this.rooms[code] = new RoomCore(code, m, id); c.room = code;
      this.deliver(room, [[id, { op: 'created', code: code, room: room.summary() }]]); return;
    }
    var rc = m.op === 'join' ? String(m.code || '').toUpperCase().trim() : c.room, r = this.rooms[rc];
    if (!r) { this.deliver({ host: id }, [[id, { op: 'error', reason: 'notfound' }]]); return; }
    if (m.op === 'join') c.room = rc;
    this.deliver(r, r.handle(id, m));
  };

  /* Client helper used by the app (works with MemoryHub now; a WebSocket transport has the same send/onMessage shape). */
  function RoomClient(hub) {
    var self = this; this.handlers = {}; this.seat = -1; this.group = -1; this.room = null; this.board = null;
    this.conn = hub.connect(function (m) {
      if (m.op === 'joined') { self.seat = m.seat; self.group = m.group; self.room = m.room; }
      if (m.op === 'created' || m.op === 'room') self.room = m.room;
      if (m.op === 'board' || m.op === 'done') self.board = m.board;
      (self.handlers[m.op] || []).forEach(function (fn) { fn(m); });
      (self.handlers['*'] || []).forEach(function (fn) { fn(m); });
    });
  }
  RoomClient.prototype.on = function (op, fn) { (this.handlers[op] = this.handlers[op] || []).push(fn); return this; };
  RoomClient.prototype.send = function (m) { this.conn.send(m); };
  RoomClient.prototype.close = function () { this.conn.close(); this.handlers = {}; };

  AFAL.rooms = { GROUPS: GROUPS, GROUP_MAX: GROUP_MAX, SOLO_MAX: SOLO_MAX, HARD_CAP: HARD_CAP, groupName: groupName, RoomCore: RoomCore, MemoryHub: MemoryHub, RoomClient: RoomClient,
    ERRORS: { notfound: 'لا توجد غرفة بهذا الرمز', full: 'الغرفة ممتلئة', 'group-full': 'اكتملت هذه المجموعة (الحد 15)، اختر مجموعة أخرى', started: 'بدأ الاختبار بالفعل', name: 'اكتب اسمك أولًا', 'name-taken': 'هذا الاسم موجود في الغرفة، اكتب اسمًا آخر' } };
})(typeof window !== 'undefined' ? window : global);
