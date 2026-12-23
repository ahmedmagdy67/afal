/* كرة المحرّكات (اسم مقترح) · the pitch with no screen: one student car, a ball, a keeper and defenders run by bots.
   Light custom physics on a flat arena (no physics library): cars are circles on the ground that can jump, the ball is a
   sphere with gravity, bounces and rolling friction. Pure logic so it runs in Node tests. Used by games/carball/game.js.
   Axes: x = length of the pitch (the student attacks the goal at +x), z = width, y = up. Units are metres, time seconds. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  var CB = AFAL.CarBall = AFAL.CarBall || {};
  var P = CB.PITCH = { HL: 20, HW: 12, GW: 4.5, GH: 2.6, GD: 2.4 };
  var BALL_R = 0.75, CAR_R = 1.05, GRAV = 18;
  CB.BALL_R = BALL_R; CB.CAR_R = CAR_R;

  function car(x, z, yaw, role) { return { x: x, z: z, y: 0, vy: 0, yaw: yaw, v: 0, role: role, bump: 0 }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  CB.angDiff = angDiff;

  /* skill 1..5: how fast and sharp the rival bots are; defenders 1..2 */
  function Sim(opts) {
    opts = opts || {};
    this.skill = clamp(opts.skill || 2, 1, 5); this.nDef = opts.defenders != null ? opts.defenders : this.skill <= 1 ? 0 : this.skill >= 3 ? 2 : 1;   // the first levels: only the keeper
    this.rng = new AFAL.RNG((opts.seed || 7) >>> 0);
    this.events = []; this.t = 0; this.reset();
  }
  CB.skillFor = function (L) { if (L && L.n) return clamp(1 + Math.floor(L.n / 240), 1, 5); return clamp((L && L.speed) || 2, 1, 5); };
  var S = Sim.prototype;
  /* every attack starts from the same calm picture: the student's car behind the ball at the middle, defenders waiting */
  S.reset = function () {
    var r = this.rng;
    this.me = car(-3.5, 0, 0, 'me');
    this.ball = { x: 1, y: BALL_R, z: (r.next() - 0.5) * 3, vx: 0, vy: 0, vz: 0, spin: 0 };
    this.bots = [car(P.HL - 1.6, 0, Math.PI, 'keeper')];
    for (var i = 0; i < this.nDef; i++) this.bots.push(car(9 + i * 3, (i % 2 ? 1 : -1) * (2.5 + r.next() * 2), Math.PI, 'def'));
    this.cars = [this.me].concat(this.bots);
    this.fuel = 0; this.power = null; this.goal = 0; this.lastTouch = null;
  };
  S.ev = function (e) { e.t = this.t; this.events.push(e); };
  /* input: {dx, dz} wanted direction on the ground (any length, 0 = keep heading), boost, jump, brake */
  S.step = function (dt, inp) {
    if (this.goal) return;
    inp = inp || {}; this.t += dt;
    var me = this.me, sp = this.skill;
    // --- the student's car: always rolls forward (no gas pedal on a phone), turns toward the wanted direction ---
    var want = Math.hypot(inp.dx || 0, inp.dz || 0) > 0.15;
    if (want) { var d = angDiff(me.yaw, Math.atan2(inp.dz, inp.dx)); me.yaw += clamp(d, -3.6 * dt, 3.6 * dt); }
    var boosting = !!inp.boost && this.fuel > 0;
    if (boosting) this.fuel = Math.max(0, this.fuel - 34 * dt);
    var target = inp.brake ? 3 : boosting ? 15 : 9;
    me.v += clamp(target - me.v, -22 * dt, (boosting ? 26 : 12) * dt);
    me.boosting = boosting;
    if (inp.jump && me.y <= 0.001) { me.vy = 7.5; this.ev({ type: 'jump', who: 'me' }); }
    // --- bots ---
    var b = this.ball, self = this;
    this.bots.forEach(function (bt, i) {
      var tx, tz, top;
      if (bt.role === 'keeper') {
        bt.seen = bt.seen == null ? b.z : bt.seen + (b.z + b.vz * 0.2 - bt.seen) * Math.min(1, dt / [0.9, 0.7, 0.5, 0.35, 0.25][sp - 1]);   // reaction time
        tx = P.HL - 1.6 + (b.x > P.HL - 7 && sp >= 3 ? -1.0 : 0); var reach = [0.6, 1.2, 1.8, 2.4, 3.0][sp - 1]; tz = clamp(bt.seen, -reach, reach);   // an easy keeper guards the middle and leaves the corners open
        top = [2.0, 2.8, 3.8, 5, 6.5][sp - 1];
        // the keeper slides sideways along the goal line: its heading stays toward the pitch
        var dz = tz - bt.z, dx = tx - bt.x; bt.z += clamp(dz, -top * dt, top * dt); bt.x += clamp(dx, -top * dt, top * dt); bt.yaw = Math.PI; bt.v = 0; bt.vx = clamp(dx / dt, -top, top); bt.vz = clamp(dz / dt, -top, top);
        return;
      }
      // a defender drives to a spot just on the far side of the ball, so its push sends the ball back toward -x
      var aim = Math.atan2(b.z - 0, b.x - (-P.HL)); // from the student's goal through the ball
      tx = b.x + Math.cos(aim) * 1.7; tz = b.z + Math.sin(aim) * 1.7;
      var behind = bt.x > b.x + 0.5; if (behind) { tx = b.x; tz = b.z; }
      if (i === 2) { tx = Math.max(tx, 4); }               // the second defender guards the box
      tx = Math.max(tx, [9, 5, 2, -2, -6][sp - 1]);       // defenders keep to their zone: they clear, they do not run the whole pitch
      if (bt.bump > 0.35) { tx = bt.x + (bt.x - me.x) * 3; tz = bt.z + (bt.z - me.z) * 3; }   // just bumped: back away
      top = [3.2, 4.5, 6, 7.5, 9][sp - 1] * (bt.bump > 0 ? 0.6 : 1);
      var want2 = Math.atan2(tz - bt.z, tx - bt.x), turn = [2, 2.4, 2.8, 3.2, 3.6][sp - 1];
      bt.yaw += clamp(angDiff(bt.yaw, want2), -turn * dt, turn * dt);
      bt.v += clamp(top - bt.v, -20 * dt, 10 * dt);
      bt.vx = Math.cos(bt.yaw) * bt.v; bt.vz = Math.sin(bt.yaw) * bt.v;
    });
    me.vx = Math.cos(me.yaw) * me.v; me.vz = Math.sin(me.yaw) * me.v;
    this.cars.forEach(function (c) {
      if (c.role !== 'keeper') { c.x += c.vx * dt; c.z += c.vz * dt; }
      if (c.y > 0 || c.vy > 0) { c.vy -= GRAV * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.vy = 0; } }
      c.bump = Math.max(0, c.bump - dt);
      // walls: the car stays on the pitch (it may drive a little into the goal mouths)
      var inMouth = Math.abs(c.z) < P.GW - CAR_R;
      var lim = inMouth ? P.HL + P.GD - CAR_R : P.HL - CAR_R;
      // a car that meets a wall bounces off it at an angle (it never sticks to a wall or a corner)
      var hx = Math.cos(c.yaw), hz = Math.sin(c.yaw), hitW = false;
      if (Math.abs(c.x) > lim) { c.x = Math.sign(c.x) * lim; if (hx * c.x > 0) { hx = -hx * 0.6; hitW = true; } }
      if (Math.abs(c.z) > P.HW - CAR_R) { c.z = clamp(c.z, -P.HW + CAR_R, P.HW - CAR_R); if (hz * c.z > 0) { hz = -hz * 0.6; hitW = true; } }
      if (hitW && c.role !== 'keeper') { c.yaw = Math.atan2(hz, hx); c.v *= 0.7; if (c.role === 'me') self.ev({ type: 'carwall' }); }
    });
    // car to car: push apart; the student's shield ignores the knock
    for (var i = 0; i < this.cars.length; i++) for (var j = i + 1; j < this.cars.length; j++) {
      var a = this.cars[i], c2 = this.cars[j], ddx = c2.x - a.x, ddz = c2.z - a.z, dist = Math.hypot(ddx, ddz), min = CAR_R * 2;
      if (dist < min && dist > 1e-6 && Math.abs(a.y - c2.y) < 1) {
        var nx = ddx / dist, nz = ddz / dist, push = (min - dist) / 2;
        var aFix = a.role === 'keeper' ? 0 : 1, cFix = c2.role === 'keeper' ? 0 : 1, tot = aFix + cFix || 1;
        a.x -= nx * push * 2 * aFix / tot; a.z -= nz * push * 2 * aFix / tot; c2.x += nx * push * 2 * cFix / tot; c2.z += nz * push * 2 * cFix / tot;
        var hit = a.role === 'me' || c2.role === 'me';
        // one knock per contact: the student's car slows once, the defender backs off for a moment (no pinning)
        if (hit && this.power !== 'shield' && me.bump <= 0) { me.v *= 0.45; me.bump = 0.7; this.ev({ type: 'bump' }); }
        if (a.role === 'def' && a.bump <= 0) a.bump = 0.8; if (c2.role === 'def' && c2.bump <= 0) c2.bump = 0.8;
      }
    }
    // --- ball ---
    if (this.power === 'magnet') {
      var fx = me.x + Math.cos(me.yaw) * 1.9, fz = me.z + Math.sin(me.yaw) * 1.9, mx = fx - b.x, mz = fz - b.z, md = Math.hypot(mx, mz);
      if (md < 4.5 && md > 0.1 && b.y < 2) { b.vx += mx / md * 14 * dt; b.vz += mz / md * 14 * dt; }
    }
    b.vy -= GRAV * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < BALL_R) { b.y = BALL_R; if (b.vy < -2) { b.vy = -b.vy * 0.55; this.ev({ type: 'bounce', v: b.vy }); } else b.vy = 0; }
    var cx = Math.abs(b.x) - (P.HL - 4), cz = Math.abs(b.z) - (P.HW - 4);
    if (cx > 0 && cz > 0) { b.vx -= Math.sign(b.x) * cx * 7 * dt; b.vz -= Math.sign(b.z) * cz * 7 * dt; }   // rounded corners
    var fr = Math.exp(-(b.y <= BALL_R + 0.01 ? 0.55 : 0.08) * dt); b.vx *= fr; b.vz *= fr;
    b.spin += Math.hypot(b.vx, b.vz) * dt / BALL_R;
    // goal mouths: the ball can go in if it is lower than the crossbar and between the posts
    var mouth = Math.abs(b.z) < P.GW - BALL_R * 0.4 && b.y < P.GH;
    if (Math.abs(b.x) > P.HL - BALL_R && !mouth) { b.x = Math.sign(b.x) * (P.HL - BALL_R); b.vx = -b.vx * 0.75; this.ev({ type: 'wall' }); }
    if (Math.abs(b.z) > P.HW - BALL_R) { b.z = Math.sign(b.z) * (P.HW - BALL_R); b.vz = -b.vz * 0.75; this.ev({ type: 'wall' }); }
    if (b.y > 9) { b.y = 9; b.vy = -Math.abs(b.vy) * 0.5; }
    if (Math.abs(b.x) > P.HL - BALL_R && mouth) {               // inside a goal mouth: nets on the sides, back and top
      if (Math.abs(b.z) > P.GW - BALL_R) { b.z = Math.sign(b.z) * (P.GW - BALL_R); b.vz = -b.vz * 0.3; }
      if (Math.abs(b.x) > P.HL + P.GD - BALL_R) { b.x = Math.sign(b.x) * (P.HL + P.GD - BALL_R); b.vx = -b.vx * 0.2; }
    }
    if (b.x > P.HL + BALL_R && mouth) { this.goal = 1; b.x = Math.min(b.x, P.HL + P.GD - BALL_R); this.ev({ type: 'goal', side: 'me' }); return; }
    if (b.x < -P.HL - BALL_R && mouth) { this.goal = -1; b.x = Math.max(b.x, -P.HL - P.GD + BALL_R); this.ev({ type: 'goal', side: 'them' }); return; }
    // cars touch the ball
    this.cars.forEach(function (c) {
      var dx = b.x - c.x, dz = b.z - c.z, dd = Math.hypot(dx, dz), min = CAR_R + BALL_R;
      if (dd >= min || dd < 1e-6 || b.y - BALL_R > c.y + 1.15) return;
      var nx = dx / dd, nz = dz / dd; b.x = c.x + nx * min; b.z = c.z + nz * min;
      var cvx = c.vx || 0, cvz = c.vz || 0, rel = (b.vx - cvx) * nx + (b.vz - cvz) * nz;
      if (rel < 0) {
        var k = c.role === 'me' && self.power === 'kick' ? 1.5 : 1, e = c.role === 'keeper' ? [0.15, 0.25, 0.35, 0.45, 0.6][sp - 1] : c.role === 'def' ? [0.3, 0.4, 0.5, 0.6, 0.6][sp - 1] : 0.6;   // an easy keeper only blocks: the ball drops near the goal for a second try
        b.vx -= (1 + e) * rel * nx; b.vz -= (1 + e) * rel * nz;
        b.vx += (nx * 1.2 + cvx * 0.18) * k; b.vz += (nz * 1.2 + cvz * 0.18) * k;
        if (c.y > 0.25 && c.vy > 0) b.vy += 6.5; else if (c.role === 'me' && Math.hypot(cvx, cvz) > 12) b.vy += 2.2 * k;
        if (c.role === 'keeper') { b.vx = Math.min(b.vx, -[2, 3, 4, 5, 6.5][sp - 1]); }
        if (c.role === 'me' && b.vx > 4) {                // aim help for small hands on a phone: a shot toward the goal bends to the open side
          var kz = self.bots[0].z, oz = kz > 0 ? -P.GW * 0.78 : P.GW * 0.78, ax = P.HL + 1 - b.x, az = oz - b.z, al = Math.hypot(ax, az) || 1;
          var bsp = Math.hypot(b.vx, b.vz), cosA = (b.vx * ax + b.vz * az) / (bsp * al), help = [0.65, 0.5, 0.38, 0.26, 0.15][sp - 1];
          if (cosA > 0.75) { b.vx += (ax / al * bsp - b.vx) * help; b.vz += (az / al * bsp - b.vz) * help; }
        }
        var bs = Math.hypot(b.vx, b.vz), cap = k > 1 ? 34 : 22;            // no energy pumping when the ball is squeezed between two cars
        if (bs > cap) { b.vx *= cap / bs; b.vz *= cap / bs; }
        self.lastTouch = c.role; self.ev({ type: 'kick', who: c.role, v: Math.hypot(b.vx, b.vz) });
      }
    });
    // a car may press the ball against a wall: the wall wins
    var mouth2 = Math.abs(b.z) < P.GW - BALL_R * 0.4 && b.y < P.GH;
    if (Math.abs(b.z) > P.HW - BALL_R) { b.z = Math.sign(b.z) * (P.HW - BALL_R); if (b.vz * b.z > 0) b.vz = -b.vz * 0.5; }
    if (!mouth2 && Math.abs(b.x) > P.HL - BALL_R) { b.x = Math.sign(b.x) * (P.HL - BALL_R); if (b.vx * b.x > 0) b.vx = -b.vx * 0.5; }
    if (mouth2 && Math.abs(b.x) > P.HL + P.GD - BALL_R) b.x = Math.sign(b.x) * (P.HL + P.GD - BALL_R);
  };
  S.carSpeed = function () { return this.me.v; };
  /* a simple autopilot: drive to a spot behind the ball, lined up with the rival goal (tests and the attract scene) */
  CB.auto = function (sim) {
    var b = sim.ball, me = sim.me, gx = P.HL + 1, gz = sim.bots[0].z > 0 ? -3.3 : 3.3, ux = gx - b.x, uz = gz - b.z, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    var rx = b.x - me.x, rz = b.z - me.z, along = rx * ux + rz * uz, side = Math.abs(rx * uz - rz * ux);
    if (along > 0.5 && side < 1.0) return { dx: rx, dz: rz, boost: b.x > -6, jump: false };   // lined up: hit it toward the goal
    var px = b.x - ux * 2.6, pz = b.z - uz * 2.6;
    if (along < 0.5) pz += (me.z > b.z ? 1 : -1) * 2.2;                                     // ahead of the ball: go round it
    return { dx: px - me.x, dz: pz - me.z, boost: false, jump: false };
  };
  CB.Sim = Sim;
})(typeof window !== 'undefined' ? window : global);
