/* كرة المحرّكات (اسم مقترح) · the screen. Question first; a right answer gives a full attack (10 s, full boost fuel),
   a wrong answer shows the right answer for two seconds, then a short attack with no fuel. Three right answers in a row
   give a power for the next attack (shield, magnet or power kick). Every five right answers fill the knowledge bar and
   add a bonus «هدف معرفة». The pitch is drawn with three.js from code (no outside models or pictures); the physics is
   games/carball/sim.js. Fixed raised camera behind the student's half: screen up = toward the rival goal.
   Same controller interface as the other games: new Game(canvas, opts) / start / pause / resume / destroy / power. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, AR = AFAL.ar, CB = AFAL.CarBall, P = CB.PITCH;
  var COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8B6CFF'], MARKS = ['أ', 'ب', 'ج', 'د'];
  var TYPE_TXT = { cat: 'صنّف', tf: 'صواب أم خطأ؟', mcq: 'اختر الإجابة' };
  var FULL_T = 10, SHORT_T = 4, KNOW_N = 5, POWERS = ['shield', 'magnet', 'kick'];
  var POWER_TXT = { shield: 'درع', magnet: 'مغناطيس', kick: 'ركلة قوية' }, POWER_ICO = { shield: '🛡', magnet: '🧲', kick: '💥' };
  var CARC = { me: '#FF5A36', keeper: '#8B6CFF', def: '#22C3A6' };
  function D() { return g.document; }
  function T(s) { return AFAL.i18n ? AFAL.i18n.t(s) : s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function N(n) { return AR.toArabicDigits(n); }
  function fill(s, n) { return T(s).replace('{n}', N(n)); }
  function isTouch() { return !!(g.matchMedia && g.matchMedia('(pointer:coarse)').matches); }

  function makeState(L) {
    AFAL.questions.fillCampaignQueues(L);   // a map level gets its fixed question list (exams already have one)
    var f = new AFAL.Quiz.State(L), base = f.answer;
    f.answer = function (key) {   // in the levels map a missed question comes back once at the end of the round
      var q = this.cur(), r = base.call(this, key);
      if (r && !r.ok && this.L.n && !q.rep) { var c = {}; for (var k in q) c[k] = q[k]; c.rep = 1; this.qs.push(c); this.total++; }
      return r;
    };
    return f;
  }

  /* ---------- canvas pictures used as textures (drawn in code) ---------- */
  function pitchCanvas() {
    var s = 16, W = (P.HL * 2 + P.GD * 2 + 4) * s, H = (P.HW * 2 + 4) * s, cv = D().createElement('canvas'); cv.width = W; cv.height = H;
    var c = cv.getContext('2d'), ox = W / 2, oz = H / 2;
    function X(x) { return ox + x * s; } function Z(z) { return oz + z * s; }
    c.fillStyle = '#1F7A4A'; c.fillRect(0, 0, W, H);
    for (var i = -10; i < 10; i++) { c.fillStyle = i % 2 ? '#238553' : '#1C7044'; c.fillRect(X(i * 2), Z(-P.HW), 2 * s, P.HW * 2 * s); }
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.18 * s;
    c.strokeRect(X(-P.HL), Z(-P.HW), P.HL * 2 * s, P.HW * 2 * s);
    c.beginPath(); c.moveTo(X(0), Z(-P.HW)); c.lineTo(X(0), Z(P.HW)); c.stroke();
    c.beginPath(); c.arc(X(0), Z(0), 4 * s, 0, 6.29); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(X(0), Z(0), 0.3 * s, 0, 6.29); c.fill();
    [-1, 1].forEach(function (sd) {
      c.strokeRect(sd > 0 ? X(P.HL - 6) : X(-P.HL), Z(-P.GW - 2.5), 6 * s, (P.GW + 2.5) * 2 * s);
      c.fillStyle = sd > 0 ? 'rgba(139,108,255,.35)' : 'rgba(255,90,54,.35)';
      c.fillRect(sd > 0 ? X(P.HL) : X(-P.HL - P.GD), Z(-P.GW), P.GD * s, P.GW * 2 * s);
    });
    // the brand star in the centre circle
    c.save(); c.translate(X(0), Z(0)); c.fillStyle = 'rgba(255,201,60,.22)'; c.beginPath();
    for (var k = 0; k < 10; k++) { var r = k % 2 ? 1.2 * s : 2.8 * s, a = k / 10 * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.restore();
    return cv;
  }
  function ballCanvas() {
    var cv = D().createElement('canvas'); cv.width = 256; cv.height = 128; var c = cv.getContext('2d');
    c.fillStyle = '#FFF6E0'; c.fillRect(0, 0, 256, 128);
    var spots = [[32, 30], [96, 64], [160, 30], [224, 64], [32, 100], [160, 100], [96, 8], [224, 120]];
    spots.forEach(function (p, i) { c.fillStyle = i % 2 ? '#FF5A36' : '#140F3A'; c.beginPath(); for (var k = 0; k < 5; k++) { var a = k / 5 * 6.283; c.lineTo(p[0] + Math.cos(a) * 15, p[1] + Math.sin(a) * 13); } c.closePath(); c.fill(); });
    return cv;
  }
  function blobCanvas() {
    var cv = D().createElement('canvas'); cv.width = cv.height = 64; var c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); return cv;
  }
  function netCanvas() {
    var cv = D().createElement('canvas'); cv.width = cv.height = 64; var c = cv.getContext('2d');
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; for (var i = 0; i <= 64; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(64, i); c.stroke(); } return cv;
  }

  /* ---------- the stadium (three.js) ---------- */
  function Stage(host, opts) {
    var T3 = g.THREE; this.T = T3; this.opts = opts || {};
    this.cv = D().createElement('canvas'); this.cv.className = 'cb-cv'; host.appendChild(this.cv);
    var touch = isTouch(), weak = touch && (g.navigator && g.navigator.hardwareConcurrency || 4) <= 4;
    this.light = !!this.opts.light || weak; this.touch = touch;
    this.gl = new T3.WebGLRenderer({ canvas: this.cv, antialias: !touch, powerPreference: 'high-performance', preserveDrawingBuffer: !!this.opts.keep });
    this.gl.outputColorSpace = T3.SRGBColorSpace; this.gl.toneMapping = T3.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.05;
    this.gl.setPixelRatio(this.light ? 1 : Math.min(g.devicePixelRatio || 1, touch ? 1.5 : 2));
    this.scene = new T3.Scene(); this.scene.background = new T3.Color('#140F3A'); this.scene.fog = new T3.Fog('#140F3A', 70, 150);
    this.cam = new T3.PerspectiveCamera(50, 1, 0.5, 300);
    this.fx = []; this.cheer = 0; this.frames = 0; this.slow = 0;
    this.build(); this.resize();
  }
  var S = Stage.prototype;
  S.mat = function (color, o) { var m = new this.T.MeshStandardMaterial({ color: color, roughness: 0.6, metalness: 0.1 }); for (var k in o || {}) m[k] = o[k]; return m; };
  S.build = function () {
    var T3 = this.T, sc = this.scene, self = this;
    sc.add(new T3.HemisphereLight('#BFD8FF', '#1B3A1F', 1.1));
    var sun = new T3.DirectionalLight('#FFF1D6', 1.6); sun.position.set(-12, 30, 14); sc.add(sun);
    // pitch
    var pt = new T3.CanvasTexture(pitchCanvas()); pt.colorSpace = T3.SRGBColorSpace; pt.anisotropy = 4;
    var pw = P.HL * 2 + P.GD * 2 + 4, ph = P.HW * 2 + 4, pitch = new T3.Mesh(new T3.PlaneGeometry(pw, ph), new T3.MeshStandardMaterial({ map: pt, roughness: 0.95 }));
    pitch.rotation.x = -Math.PI / 2; sc.add(pitch);
    var ground = new T3.Mesh(new T3.PlaneGeometry(260, 200), this.mat('#0E3B24')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; sc.add(ground);
    // boards around the pitch in the brand colours (no adverts on them: adverts stay outside the games)
    var bc = ['#FF5A36', '#FFC93C', '#22C3A6', '#8B6CFF'], bh = 1.1;
    function board(x, z, w, d, col) { var m = new T3.Mesh(new T3.BoxGeometry(w, bh, d), self.mat(col)); m.position.set(x, bh / 2, z); sc.add(m); }
    for (var i = 0; i < 8; i++) { var w = P.HL * 2 / 8, x = -P.HL + w * (i + 0.5); board(x, -P.HW - 0.3, w, 0.6, bc[i % 4]); board(x, P.HW + 0.3, w, 0.6, bc[(i + 2) % 4]); }
    [-1, 1].forEach(function (sd) { var len = P.HW - P.GW; board(sd * (P.HL + 0.3), -P.GW - len / 2, 0.6, len, bc[sd > 0 ? 3 : 0]); board(sd * (P.HL + 0.3), P.GW + len / 2, 0.6, len, bc[sd > 0 ? 3 : 0]); });
    // goals: posts, bar and nets
    var nt = new T3.CanvasTexture(netCanvas()); nt.wrapS = nt.wrapT = T3.RepeatWrapping; nt.repeat.set(6, 3);
    var netM = new T3.MeshBasicMaterial({ map: nt, transparent: true, side: T3.DoubleSide, depthWrite: false });
    [-1, 1].forEach(function (sd) {
      var pm = self.mat('#FFFFFF', { roughness: 0.3 }), gx = sd * P.HL;
      [-1, 1].forEach(function (zs) { var post = new T3.Mesh(new T3.CylinderGeometry(0.16, 0.16, P.GH, 10), pm); post.position.set(gx, P.GH / 2, zs * P.GW); sc.add(post); });
      var bar = new T3.Mesh(new T3.CylinderGeometry(0.16, 0.16, P.GW * 2, 10), pm); bar.rotation.x = Math.PI / 2; bar.position.set(gx, P.GH, 0); sc.add(bar);
      var back = new T3.Mesh(new T3.PlaneGeometry(P.GW * 2, P.GH), netM); back.rotation.y = Math.PI / 2; back.position.set(gx + sd * P.GD, P.GH / 2, 0); sc.add(back);
      var top = new T3.Mesh(new T3.PlaneGeometry(P.GD, P.GW * 2), netM); top.rotation.x = Math.PI / 2; top.position.set(gx + sd * P.GD / 2, P.GH, 0); sc.add(top);
      [-1, 1].forEach(function (zs) { var side = new T3.Mesh(new T3.PlaneGeometry(P.GD, P.GH), netM); side.position.set(gx + sd * P.GD / 2, P.GH / 2, zs * P.GW); sc.add(side); });
    });
    // stands and crowd on the two long sides
    var standM = this.mat('#2A1F6E'), crowdN = this.light ? 0 : 520;
    [-1, 1].forEach(function (zs) { for (var r = 0; r < 4; r++) { var st = new T3.Mesh(new T3.BoxGeometry(P.HL * 2 + 10, 0.9, 1.6), standM); st.position.set(0, 0.45 + r * 0.9, zs * (P.HW + 2.4 + r * 1.6)); st.scale.y = 1 + r * 0.0; st.position.y = 0.45 + r * 0.9; sc.add(st); } });
    if (crowdN) {
      var cg = new T3.BoxGeometry(0.55, 0.9, 0.5), cm = new T3.MeshStandardMaterial({ roughness: 0.8 }), crowd = new T3.InstancedMesh(cg, cm, crowdN), col = new T3.Color(), m4 = new T3.Matrix4();
      this.crowd = crowd; this.fans = [];
      for (var k = 0; k < crowdN; k++) {
        var zs = k % 2 ? 1 : -1, row = (k >> 1) % 4, fx = -P.HL - 4 + Math.random() * (P.HL * 2 + 8), fy = 0.9 + row * 0.9 + 0.45, fz = zs * (P.HW + 2.4 + row * 1.6);
        this.fans.push({ x: fx, y: fy, z: fz, ph: Math.random() * 6.28 });
        m4.makeTranslation(fx, fy, fz); crowd.setMatrixAt(k, m4); col.set(bc[k % 4]).offsetHSL(0, -0.1, (Math.random() - 0.5) * 0.2); crowd.setColorAt(k, col);
      }
      sc.add(crowd);
    }
    // floodlight towers
    [[-P.HL - 4, -P.HW - 9], [P.HL + 4, -P.HW - 9], [-P.HL - 4, P.HW + 9], [P.HL + 4, P.HW + 9]].forEach(function (p) {
      var pole = new T3.Mesh(new T3.CylinderGeometry(0.25, 0.35, 16, 8), self.mat('#3B3170')); pole.position.set(p[0], 8, p[1]); sc.add(pole);
      var lamp = new T3.Mesh(new T3.BoxGeometry(2.6, 1.2, 0.5), new T3.MeshBasicMaterial({ color: '#FFF6E0' })); lamp.position.set(p[0], 16.4, p[1]); lamp.lookAt(0, 0, 0); sc.add(lamp);
    });
    // ball, cars, shadows
    var bt = new T3.CanvasTexture(ballCanvas()); bt.colorSpace = T3.SRGBColorSpace;
    this.ball = new T3.Mesh(new T3.SphereGeometry(CB.BALL_R, 28, 18), new T3.MeshStandardMaterial({ map: bt, roughness: 0.45 })); sc.add(this.ball);
    this.blobT = new T3.CanvasTexture(blobCanvas());
    this.ballSh = this.blob(1.7);
    this.cars = []; this.carSh = [];
    // boost flame and shield bubble for the student's car
    this.flame = new T3.Mesh(new T3.ConeGeometry(0.32, 1.4, 10), new T3.MeshBasicMaterial({ color: '#FFC93C', transparent: true, opacity: 0.9 }));
    this.flame.rotation.z = Math.PI / 2;
    this.bubble = new T3.Mesh(new T3.SphereGeometry(1.7, 20, 14), new T3.MeshBasicMaterial({ color: '#4FC3FF', transparent: true, opacity: 0.22, depthWrite: false }));
    // confetti
    var cn = this.light ? 90 : 240, pos = new Float32Array(cn * 3), cols = new Float32Array(cn * 3), cc = new T3.Color();
    for (var q = 0; q < cn; q++) { cc.set(bc[q % 4]); cols[q * 3] = cc.r; cols[q * 3 + 1] = cc.g; cols[q * 3 + 2] = cc.b; pos[q * 3 + 1] = -50; }
    var cgeo = new T3.BufferGeometry(); cgeo.setAttribute('position', new T3.BufferAttribute(pos, 3)); cgeo.setAttribute('color', new T3.BufferAttribute(cols, 3));
    this.conf = new T3.Points(cgeo, new T3.PointsMaterial({ size: 0.35, vertexColors: true })); this.confV = new Float32Array(cn * 3); this.confOn = 0; sc.add(this.conf);
  };
  S.blob = function (size) {
    var T3 = this.T, m = new T3.Mesh(new T3.PlaneGeometry(size, size), new T3.MeshBasicMaterial({ map: this.blobT, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.02; this.scene.add(m); return m;
  };
  S.makeCar = function (role) {
    var T3 = this.T, gr = new T3.Group(), c = CARC[role] || '#22C3A6', body = this.mat(c, { metalness: 0.35, roughness: 0.35 });
    var b = new T3.Mesh(new T3.BoxGeometry(2.1, 0.55, 1.4), body); b.position.y = 0.55; gr.add(b);
    var nose = new T3.Mesh(new T3.BoxGeometry(0.5, 0.35, 1.3), body); nose.position.set(1.15, 0.45, 0); gr.add(nose);
    var cab = new T3.Mesh(new T3.BoxGeometry(0.95, 0.45, 1.1), this.mat('#1A1446', { roughness: 0.2, metalness: 0.5 })); cab.position.set(-0.15, 1.02, 0); gr.add(cab);
    var sp = new T3.Mesh(new T3.BoxGeometry(0.25, 0.08, 1.5), this.mat('#FFF6E0')); sp.position.set(-1.0, 1.08, 0); gr.add(sp);
    var stripe = new T3.Mesh(new T3.BoxGeometry(2.12, 0.08, 0.3), this.mat('#FFF6E0')); stripe.position.set(0, 0.84, 0); gr.add(stripe);
    var wm = this.mat('#111111', { roughness: 0.9 }), wg = new T3.CylinderGeometry(0.34, 0.34, 0.3, 14);
    gr.wheels = [];
    [[0.7, 0.72], [0.7, -0.72], [-0.7, 0.72], [-0.7, -0.72]].forEach(function (p) { var w = new T3.Mesh(wg, wm); w.rotation.x = Math.PI / 2; w.position.set(p[0], 0.34, p[1]); gr.add(w); gr.wheels.push(w); });
    if (role === 'keeper') { var glove = new T3.Mesh(new T3.BoxGeometry(0.3, 0.6, 2.2), this.mat('#FFC93C')); glove.position.set(0.9, 0.95, 0); gr.add(glove); }
    this.scene.add(gr); return gr;
  };
  S.setCars = function (sim) {
    var self = this;
    while (this.cars.length < sim.cars.length) { this.cars.push(null); this.carSh.push(this.blob(3)); }
    sim.cars.forEach(function (c, i) {
      var want = c.role; if (!self.cars[i] || self.cars[i].role !== want) { if (self.cars[i]) self.scene.remove(self.cars[i]); self.cars[i] = self.makeCar(want); self.cars[i].role = want; }
    });
    for (var j = sim.cars.length; j < this.cars.length; j++) { if (this.cars[j]) this.cars[j].visible = false; this.carSh[j].visible = false; }
    if (!this.flame.parent && this.cars[0]) { this.cars[0].add(this.flame); this.flame.position.set(-1.45, 0.55, 0); this.cars[0].add(this.bubble); this.bubble.position.y = 0.7; }
  };
  /* the camera: fixed, raised behind the student's half; it backs off until the whole pitch width fits any screen shape */
  S.resize = function () {
    var r = this.cv.parentNode ? this.cv.parentNode.getBoundingClientRect() : { width: 800, height: 500 };
    var W = this.opts.fixed ? this.opts.fixed.width : Math.max(10, r.width), H = this.opts.fixed ? this.opts.fixed.height : Math.max(10, r.height);
    this.W = W; this.H = H; this.gl.setSize(W, H, !this.opts.fixed);
    var cam = this.cam, asp = W / H, portrait = asp < 1;
    cam.aspect = asp; cam.fov = portrait ? 58 : 46; cam.updateProjectionMatrix();
    var tilt = (portrait ? 64 : 52) * Math.PI / 180, th = Math.tan(cam.fov * Math.PI / 360), hh = th * asp;
    var cx = portrait ? 1.5 : 0.5, dist = Math.max((P.HW + 1.6) / hh, 20), T3 = this.T, v = new T3.Vector3();
    // move back until the four corners and both goal backs are inside the picture (the near corners look widest)
    var pts = [[P.HL + 0.6, P.HW + 0.7], [P.HL + 0.6, -P.HW - 0.7], [-P.HL - 0.6, P.HW + 0.7], [-P.HL - 0.6, -P.HW - 0.7], [P.HL + P.GD, 0], [-P.HL - P.GD, 0]];
    for (var k = 0; k < 80; k++) {
      cam.position.set(cx - Math.cos(tilt) * dist, Math.sin(tilt) * dist, 0); cam.lookAt(cx, 0, 0); cam.updateMatrixWorld();
      var fits = pts.every(function (p) { v.set(p[0], 0, p[1]).project(cam); return Math.abs(v.x) <= 0.97 && Math.abs(v.y) <= 0.95; });
      if (fits) break; dist *= 1.04;
    }
    this.camDist = dist;
  };
  S.place = function (sim, dt) {
    var b = sim.ball, self = this, T3 = this.T;
    this.ball.position.set(b.x, b.y, b.z);
    var sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.05) { var ax = new T3.Vector3(b.vz, 0, -b.vx).normalize(); this.ball.rotateOnWorldAxis(ax, sp * dt / CB.BALL_R); }
    this.ballSh.position.set(b.x, 0.02, b.z); var bs = Math.max(0.4, 1 - (b.y - CB.BALL_R) / 8); this.ballSh.scale.set(bs, bs, bs);
    sim.cars.forEach(function (c, i) {
      var m = self.cars[i]; if (!m) return; m.visible = true;
      m.position.set(c.x, c.y, c.z); m.rotation.y = -c.yaw;
      var roll = (c.role === 'keeper' ? Math.hypot(c.vx || 0, c.vz || 0) : c.v) * dt / 0.34; m.wheels.forEach(function (w) { w.rotation.y -= roll; });
      var sh = self.carSh[i]; sh.visible = true; sh.position.set(c.x, 0.03, c.z);
    });
    var me = sim.me; this.flame.visible = !!me.boosting; if (me.boosting) { var fl = 0.8 + Math.random() * 0.5; this.flame.scale.set(1, fl, 1); }
    this.bubble.visible = sim.power === 'shield';
  };
  S.goalFx = function (x) {
    var p = this.conf.geometry.attributes.position.array, v = this.confV, n = v.length / 3;
    for (var i = 0; i < n; i++) { p[i * 3] = x; p[i * 3 + 1] = 2 + Math.random() * 2; p[i * 3 + 2] = (Math.random() - 0.5) * P.GW * 2; v[i * 3] = (x > 0 ? -1 : 1) * Math.random() * 7; v[i * 3 + 1] = 6 + Math.random() * 9; v[i * 3 + 2] = (Math.random() - 0.5) * 12; }
    this.conf.geometry.attributes.position.needsUpdate = true; this.confOn = 3.2; this.cheer = 3;
  };
  S.frame = function (dt, t) {
    if (this.confOn > 0) {
      this.confOn -= dt; var p = this.conf.geometry.attributes.position.array, v = this.confV;
      for (var i = 0; i < v.length; i += 3) { v[i + 1] -= 9 * dt; v[i] *= 0.99; v[i + 2] *= 0.99; p[i] += v[i] * dt; p[i + 1] = Math.max(0.05, p[i + 1] + v[i + 1] * dt); p[i + 2] += v[i + 2] * dt; }
      if (this.confOn <= 0) for (var j = 1; j < p.length; j += 3) p[j] = -50;
      this.conf.geometry.attributes.position.needsUpdate = true;
    }
    if (this.crowd && (this.cheer > 0 || this.wasCheer)) {
      this.cheer -= dt; this.wasCheer = this.cheer > 0; var m4 = new this.T.Matrix4(), self = this;
      this.fans.forEach(function (f, k) { var up = self.cheer > 0 ? Math.max(0, Math.sin(t * 12 + f.ph)) * 0.5 : 0; m4.makeTranslation(f.x, f.y + up, f.z); self.crowd.setMatrixAt(k, m4); });
      this.crowd.instanceMatrix.needsUpdate = true;
    }
    // automatic light mode: a phone that cannot keep up gets fewer pixels and no crowd
    if (!this.light && !this.opts.fixed) { this.frames++; if (dt > 0.034) this.slow++; if (this.frames === 150 && this.slow > 60) this.goLight(); }
    this.gl.render(this.scene, this.cam);
  };
  S.goLight = function () { this.light = true; this.gl.setPixelRatio(1); if (this.crowd) this.crowd.visible = false; this.resize(); };
  S.destroy = function () {
    this.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); } });
    this.gl.dispose(); try { this.gl.forceContextLoss(); } catch (e) {}
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
  };

  /* ---------- the game ---------- */
  function Game(canvas, opts) {
    var self = this;
    this.opts = opts; this.mode = opts.mode; this.L = opts.level; this.silent = opts.mode === 'attract';
    this.f = makeState(this.L); this.lanes = [this.f]; this.f.score = 0;
    this.skill = CB.skillFor(this.L);
    this.sim = new CB.Sim({ skill: this.skill, seed: (this.L.seed || this.L.n || 7) * 97 + 13 });
    this.paused = false; this.over = false; this.phase = 'intro'; this.countdown = 2.4; this.lock = 0; this.raf = 0; this.acc = 0;
    this.goals = 0; this.rival = 0; this.streak = 0; this.know = 0; this.pending = null; this.mistakes = []; this.attacks = 0; this.input = { x: 0, y: 0, boost: false, jump: false }; this.keysDown = {};
    var host = this.host = D().createElement('div'); host.className = 'cb'; canvas.parentNode.appendChild(host);
    if (!this.silent) { var gm = D().getElementById('game'); if (gm) gm.classList.add('cb-on'); }
    this.stage = new Stage(host, { light: opts.light });
    var ui = this.ui = D().createElement('div'); ui.className = 'cb-ui'; host.appendChild(ui);
    ui.innerHTML = '<div class="cb-board"><span class="cb-me">' + T('أنت') + ' <b id="cbG">٠</b></span><span class="cb-vs">–</span><span class="cb-rv"><b id="cbR">٠</b> ' + T('المنافس') + '</span></div>' +
      '<div class="cb-know" title=""><span>' + T('شريط المعرفة') + '</span><i id="cbK"></i></div><div class="cb-pw" id="cbPw"></div>' +
      '<div class="cb-main" id="cbMain"></div><div class="cb-att" id="cbAtt" hidden><div class="cb-tbar"><i id="cbT"></i></div><div class="cb-fuel"><span>' + T('الوقود') + '</span><i id="cbF"></i></div></div>' +
      '<div class="cb-msg" id="cbMsg"></div>' +
      '<div class="cb-pad" id="cbPad" hidden><div class="cb-joy" id="cbJoy"><i id="cbKnob"></i></div><div class="cb-btns"><button type="button" class="cb-btn boost" id="cbBoost">' + T('دفع') + '</button><button type="button" class="cb-btn jump" id="cbJump">' + T('قفزة') + '</button></div></div>' +
      '<div class="cb-keys" id="cbKeys" hidden>' + T('الأسهم للتوجيه · Shift للدفع · المسافة للقفز') + '</div>';
    this.main = ui.querySelector('#cbMain'); this.msg = ui.querySelector('#cbMsg');
    this.renderKnow(); this.renderPower();
    this.onKey = function (e) { self.key(e, true); }; this.onKeyUp = function (e) { self.key(e, false); };
    D().addEventListener('keydown', this.onKey); D().addEventListener('keyup', this.onKeyUp);
    this.onResize = function () { self.stage.resize(); }; g.addEventListener('resize', this.onResize);
    this.bindPad();
  }
  var G = Game.prototype;
  G.power = function () { return false; };
  G.bindPad = function () {
    var self = this, joy = this.ui.querySelector('#cbJoy'), knob = this.ui.querySelector('#cbKnob'), id = null;
    function move(e) {
      var r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
      var dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R, l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      self.input.x = dx; self.input.y = -dy; knob.style.transform = 'translate(' + dx * R * 0.55 + 'px,' + dy * R * 0.55 + 'px)';
    }
    joy.addEventListener('pointerdown', function (e) { id = e.pointerId; try { joy.setPointerCapture(id); } catch (x) {} move(e); e.preventDefault(); });
    joy.addEventListener('pointermove', function (e) { if (e.pointerId === id) move(e); });
    function up(e) { if (e.pointerId !== id) return; id = null; self.input.x = self.input.y = 0; knob.style.transform = ''; }
    joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
    var bb = this.ui.querySelector('#cbBoost'), jb = this.ui.querySelector('#cbJump');
    bb.addEventListener('pointerdown', function (e) { self.input.boost = true; bb.classList.add('on'); e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { bb.addEventListener(t, function () { self.input.boost = false; bb.classList.remove('on'); }); });
    jb.addEventListener('pointerdown', function (e) { self.input.jump = true; e.preventDefault(); });
  };
  G.start = function () {
    var self = this; this.last = performance.now(); this.sim.reset(); this.stage.setCars(this.sim); this.stage.place(this.sim, 0);
    this.main.innerHTML = '<div class="qz-intro cb-intro"><div class="cb-ballico">⚽</div><h2>' + esc(this.L.title || T('كرة المحرّكات')) + '</h2><p>' + T('أجب صحيحًا لتهاجم بوقود كامل، وسجّل في مرمى المنافس.') + '</p><div class="qz-cd" id="cbCd">3</div></div>';
    var loop = function (now) { self.raf = requestAnimationFrame(loop); var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now; try { self.update(dt); } catch (e) { console.error(e); } };
    this.raf = requestAnimationFrame(loop);
    if (!this.silent) AFAL.audio.music(true, 118);
  };
  G.update = function (dt) {
    var f = this.f, sim = this.sim, now = performance.now() / 1000;
    if (!this.paused && !this.over) {
      if (this.phase === 'intro') { this.countdown -= dt; var c = this.main.querySelector('#cbCd'); if (c) c.textContent = N(Math.max(1, Math.ceil(this.countdown / 0.8))); if (this.countdown <= 0) this.ask(); }
      else {
        f.t += dt;
        if (f.L.timeLimit && f.t >= f.L.timeLimit && f.state === 'play') { f.timeUp = true; if (this.phase === 'ask') f.answer(null); f.closeOut(); this.end(); }
        else if (this.phase === 'ask') {
          f.qLeft = Math.max(0, f.qLeft - dt);
          var ring = this.main.querySelector('.qz-ring i'), sec = this.main.querySelector('.qz-sec');
          if (ring) ring.style.transform = 'scaleX(' + (f.qLeft / f.qTime) + ')';
          if (sec) { var s = Math.ceil(f.qLeft); if (sec._s !== s) { sec._s = s; sec.textContent = N(s); sec.classList.toggle('hot', s <= 5); } }
          if (f.qLeft <= 0) this.reveal(null);
        } else if (this.phase === 'show') { this.lock -= dt; if (this.lock <= 0) this.attack(); }
        else if (this.phase === 'ready') { this.lock -= dt; if (this.lock <= 0) { this.phase = 'attack'; this.say(''); } }
        else if (this.phase === 'attack') this.play(dt);
        else if (this.phase === 'post') { this.lock -= dt; this.acc += dt; while (this.acc >= 1 / 60) { this.acc -= 1 / 60; if (!sim.goal) sim.step(1 / 60, {}); } if (this.lock <= 0) this.afterPost(); }
      }
      f.score = this.goals;
      this.opts.onHud && this.opts.onHud(f);
    }
    if (this.phase === 'attack' || this.phase === 'post' || this.phase === 'ready') this.stage.place(sim, dt);
    this.stage.frame(dt, now);
  };
  G.say = function (html, cls) { this.msg.className = 'cb-msg' + (cls ? ' ' + cls : '') + (html ? ' on' : ''); this.msg.innerHTML = html; };
  G.renderBoard = function () { this.ui.querySelector('#cbG').textContent = N(this.goals); this.ui.querySelector('#cbR').textContent = N(this.rival); };
  G.renderKnow = function () { var k = this.ui.querySelector('#cbK'), h = ''; for (var i = 0; i < KNOW_N; i++) h += '<em class="' + (i < this.know ? 'on' : '') + '"></em>'; k.innerHTML = h; };
  G.renderPower = function () { var p = this.ui.querySelector('#cbPw'); p.innerHTML = this.pending ? POWER_ICO[this.pending] + ' ' + T(POWER_TXT[this.pending]) : ''; p.classList.toggle('on', !!this.pending); };

  /* --- question (the stadium stays visible behind the card) --- */
  G.ask = function () {
    var f = this.f, q = f.cur(), self = this; this.phase = 'ask'; this.setPad(false); this.say('');
    if (!q) { this.end(); return; }
    var many = q.opts.length > 2;
    this.main.classList.add('on');
    this.main.innerHTML = '<div class="qz-top"><span class="qz-type">' + T(TYPE_TXT[q.type]) + '</span><span class="qz-n">' + fill('سؤال {n}', f.i + 1) + ' ' + fill('من {n}', f.total) + (q.rep ? ' · ' + T('سؤال يعود') : '') + '</span></div>' +
      '<div class="qz-card"><div class="qz-q">' + esc(q.prompt) + '</div><div class="qz-timer"><div class="qz-ring"><i></i></div><b class="qz-sec">' + N(f.qTime) + '</b></div></div>' +
      '<div class="qz-opts' + (many ? '' : ' two') + (q.type === 'tf' ? ' tf' : '') + '">' + q.opts.map(function (o, i) {
        var col = q.type === 'tf' ? (o.key === 't' ? '#22C3A6' : '#FF5A36') : COLORS[i % 4];
        return '<button class="qz-opt" data-k="' + esc(o.key) + '" style="--qc:' + col + '"><em>' + (q.type === 'tf' ? (o.key === 't' ? '✔' : '✘') : T(MARKS[i])) + '</em><span>' + esc(o.label) + '</span><kbd>' + (i + 1) + '</kbd></button>'; }).join('') + '</div>' +
      '<div class="qz-foot"><span class="qz-streak">' + (this.streak >= 2 ? fill('سلسلة {n}', this.streak) + ' 🔥' : '') + '</span></div>';
    Array.prototype.forEach.call(this.main.querySelectorAll('.qz-opt'), function (b) { b.addEventListener('click', function () { if (self.phase === 'ask' && !self.paused) self.reveal(b.getAttribute('data-k')); }); });
    if (q.prompt.length > 60) this.main.querySelector('.qz-q').classList.add('long');
  };
  G.reveal = function (key) {
    var f = this.f, r = f.answer(key); if (!r) return; this.phase = 'show'; this.lastOk = r.ok;
    this.lock = r.ok ? 1.0 : 2.0;   // after a mistake the right answer stays two seconds (reading, not guessing)
    Array.prototype.forEach.call(this.main.querySelectorAll('.qz-opt'), function (b) { var k = b.getAttribute('data-k'); b.disabled = true; if (k === r.q.key) b.classList.add('right'); else if (k === key) b.classList.add('wrong'); else b.classList.add('dim'); });
    var foot = this.main.querySelector('.qz-foot'), extra = '';
    if (r.ok) {
      this.streak++; this.know++;
      if (this.streak % 3 === 0) { this.pending = POWERS[(this.streak / 3 - 1) % POWERS.length]; extra += ' · ' + POWER_ICO[this.pending] + ' ' + T(POWER_TXT[this.pending]); }
      if (this.know >= KNOW_N) { this.know = 0; this.goals++; this.renderBoard(); extra += ' · ' + T('هدف معرفة!'); if (!this.silent) AFAL.audio.golden(); }
      foot.innerHTML = '<span class="qz-ok">' + T('هجمة كاملة!') + esc('') + '</span><span class="qz-streak">' + extra.replace(/^ · /, '') + '</span>';
    } else {
      this.streak = 0;
      foot.innerHTML = '<span class="qz-bad">' + (key == null ? T('انتهى الوقت') : T('خطأ')) + '</span><span class="qz-why">' + esc(r.q.why || '') + '</span>';
      if (r.q.why) this.mistakes.push({ why: r.q.why });
    }
    this.renderKnow(); this.renderPower();
    if (!this.silent) { if (r.ok) AFAL.audio.correct(f.combo); else AFAL.audio.wrong(); }
  };

  /* --- the attack --- */
  G.attack = function () {
    var sim = this.sim, ok = this.lastOk; this.attacks++;
    sim.reset(); sim.fuel = ok ? 100 : 0; sim.power = ok ? this.pending : null; if (ok) this.pending = null;
    this.stage.setCars(sim); this.stage.place(sim, 0); this.renderPower();
    this.atTime = this.atMax = ok ? FULL_T : SHORT_T; this.full = ok;
    this.main.classList.remove('on'); this.main.innerHTML = '';
    this.ui.querySelector('#cbAtt').hidden = false; this.setPad(true);
    this.phase = 'ready'; this.lock = 0.9; this.acc = 0; this.seenEv = sim.events.length;
    this.say(ok ? T('هجمة كاملة: انطلق!') + (sim.power ? ' ' + POWER_ICO[sim.power] + ' ' + T(POWER_TXT[sim.power]) : '') : T('هجمة قصيرة بلا وقود'), ok ? 'good' : '');
    if (!this.silent) AFAL.audio.whoosh();
  };
  G.setPad = function (on) {
    var touch = isTouch();
    this.ui.querySelector('#cbPad').hidden = !(on && touch);
    this.ui.querySelector('#cbKeys').hidden = !(on && !touch && !this.silent);
    if (!on) { this.ui.querySelector('#cbAtt').hidden = true; this.input.x = this.input.y = 0; this.input.boost = false; }
  };
  G.inputNow = function () {
    if (this.silent) return CB.auto(this.sim);
    var k = this.keysDown, x = this.input.x + ((k.ArrowRight || k.KeyD) ? 1 : 0) - ((k.ArrowLeft || k.KeyA) ? 1 : 0), y = this.input.y + ((k.ArrowUp || k.KeyW) ? 1 : 0) - ((k.ArrowDown || k.KeyS) ? 1 : 0);
    var jump = this.input.jump; this.input.jump = false;
    // screen up = +x (toward the rival goal), screen right = +z
    return { dx: y, dz: x, boost: this.input.boost || !!(k.ShiftLeft || k.ShiftRight), jump: jump };
  };
  G.play = function (dt) {
    var sim = this.sim;
    this.atTime -= dt; this.acc += dt; var inp = this.inputNow();
    while (this.acc >= 1 / 60) { this.acc -= 1 / 60; sim.step(1 / 60, inp); inp.jump = false; if (sim.goal) break; }
    this.ui.querySelector('#cbT').style.transform = 'scaleX(' + Math.max(0, this.atTime / this.atMax) + ')';
    this.ui.querySelector('#cbF').style.transform = 'scaleX(' + sim.fuel / 100 + ')';
    this.sounds();
    if (sim.goal) this.finishAttack(); else if (this.atTime <= 0) this.finishAttack();
  };
  G.sounds = function () {
    if (this.silent) { this.seenEv = this.sim.events.length; return; }
    var ev = this.sim.events;
    while (this.seenEv < ev.length) {
      var e = ev[this.seenEv++];
      if (e.type === 'kick' && e.who === 'me') AFAL.audio.grab(); else if (e.type === 'kick') AFAL.audio.click(); else if (e.type === 'bump') AFAL.audio.chute(); else if (e.type === 'jump') AFAL.audio.whoosh();
    }
  };
  G.finishAttack = function () {
    var sim = this.sim; this.phase = 'post'; this.setPad(false); this.lock = 2.2;
    if (sim.goal === 1) { this.goals++; this.stage.goalFx(P.HL + 1); this.say(T('هدف!'), 'goal'); if (!this.silent) AFAL.audio.win(); }
    else if (sim.goal === -1) { this.rival++; this.stage.goalFx(-P.HL - 1); this.say(T('دخلت الكرة مرماك'), 'bad'); if (!this.silent) AFAL.audio.lose(); }
    else {
      // the rival team may score on the counter-attack (more often on harder levels)
      var chance = [0.08, 0.12, 0.18, 0.24, 0.3][this.skill - 1] * (this.full ? 1 : 1.3);
      if (sim.rng.next() < chance) { this.rival++; this.say(T('انتهت الهجمة، وسجّل المنافس من هجمة مرتدة'), 'bad'); if (!this.silent) AFAL.audio.alarm(); }
      else { this.say(T('انتهت الهجمة'), ''); this.lock = 1.3; }
    }
    this.renderBoard();
  };
  G.afterPost = function () { var f = this.f; this.say(''); f.next(); if (f.state !== 'play') this.end(); else this.ask(); };
  G.key = function (e, down) {
    if (this.over) return;
    this.keysDown[e.code] = down;
    if (!down || this.paused) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { this.opts.onPause && this.opts.onPause(); return; }
    if (this.phase === 'attack' || this.phase === 'ready') { if (e.code === 'Space') { this.input.jump = true; e.preventDefault(); } if (/^Arrow/.test(e.code)) e.preventDefault(); return; }
    var m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (this.phase === 'ask' && m) { var q = this.f.cur(), o = q && q.opts[+m[1] - 1]; if (o) this.reveal(o.key); }
  };

  G.end = function () {
    if (this.over) return; this.over = true; var f = this.f, self = this;
    this.setPad(false); this.say('');
    var round = !this.L.n, stars = f.stars(), won = f.state === 'won' && (round || stars > 0);
    var res = this.goals > this.rival ? 'win' : this.goals === this.rival ? 'draw' : 'lose';
    if (!this.silent) { AFAL.audio.music(false); if (won) AFAL.audio.win(); else AFAL.audio.lose(); }
    this.main.classList.add('on');
    this.main.innerHTML = '<div class="cb-res ' + res + '"><b>' + T(res === 'win' ? 'فزت بالمباراة!' : res === 'draw' ? 'تعادل' : 'خسرت المباراة هذه المرة') + '</b><span class="cb-final">' + N(this.goals) + ' – ' + N(this.rival) + '</span><span>' + fill('إجابات صحيحة: {n}', f.correct) + ' ' + fill('من {n}', f.total) + '</span></div>';
    var coins = round ? 0 : won ? 10 + stars * 5 + this.goals * 2 + (res === 'win' ? 10 : 0) : Math.floor(f.correct / 2);
    var rec = won && !round ? AFAL.economy.recordLevel(this.opts.gameId || 'carball', this.L.n, stars, this.goals) : null;
    if (rec && rec.firstClear) coins += 10;
    if (coins && !this.silent) AFAL.economy.addCoins(coins);
    if (!this.silent) { var st = AFAL.save.data.stats; st.played++; st.correct += f.correct; st.seconds += Math.round(f.t); AFAL.save.write(); }
    f.score = this.goals;
    setTimeout(function () {
      self.opts.onEnd && self.opts.onEnd({ won: won, stars: stars, coins: coins, score: self.goals, correct: f.correct, mistakes: f.mistakes, bestCombo: f.bestCombo, seconds: Math.round(f.t), list: self.mistakes, rec: rec, level: self.L, answers: f.answers, pct: f.pct(), total: f.total, timeUp: f.timeUp, goals: self.goals, rival: self.rival, result: res });
    }, 1800);
  };
  G.pause = function () { this.paused = true; AFAL.audio.music(false); };
  G.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over) AFAL.audio.music(true, 118); };
  G.destroy = function () {
    cancelAnimationFrame(this.raf); this.over = true;
    D().removeEventListener('keydown', this.onKey); D().removeEventListener('keyup', this.onKeyUp); g.removeEventListener('resize', this.onResize);
    this.stage.destroy(); if (this.host.parentNode) this.host.parentNode.removeChild(this.host);
    var gm = D().getElementById('game'); if (gm) gm.classList.remove('cb-on');
    AFAL.audio.music(false);
  };

  /* ---------- picture for the portal, map and exam editor: a 2D drawing of the same pitch (no 3D needed) ---------- */
  function snapshot(cv, L, w, h) {
    var c = cv.getContext('2d'); if (!c) return;
    var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#211868'); gr.addColorStop(1, '#140F3A'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    var pc = pitchCanvas(), m = Math.min(w * 0.92 / pc.height, h * 0.86 / pc.width), pw = pc.height * m, ph = pc.width * m;
    c.save(); c.translate(w / 2, h / 2); c.rotate(-Math.PI / 2); c.drawImage(pc, -ph / 2, -pw / 2, ph, pw); c.restore();
    // pitch x runs up the picture, z to the right (as in the game camera)
    var sx = pw / (P.HW * 2 + 4), X = function (z) { return w / 2 + z * sx; }, Y = function (x) { return h / 2 - x * sx; };
    function carAt(x, z, col) { c.save(); c.translate(X(z), Y(x)); c.fillStyle = col; c.fillRect(-0.7 * sx, -1.05 * sx, 1.4 * sx, 2.1 * sx); c.fillStyle = '#1A1446'; c.fillRect(-0.55 * sx, -0.3 * sx, 1.1 * sx, 0.8 * sx); c.restore(); }
    carAt(-1, 0.6, CARC.me); carAt(P.HL - 1.6, 0.4, CARC.keeper); carAt(9, -3, CARC.def); carAt(12, 3.5, CARC.def);
    c.fillStyle = '#FFF6E0'; c.beginPath(); c.arc(X(0.4), Y(2.2), CB.BALL_R * sx * 1.2, 0, 6.29); c.fill();
    c.fillStyle = '#FF5A36'; c.beginPath(); c.arc(X(0.4), Y(2.2), CB.BALL_R * sx * 0.45, 0, 6.29); c.fill();
  }
  function prepare(L) { if (L.n) { L.noFail = true; AFAL.questions.fillCampaignQueues(L); } return L; }   // a wrong answer only gives a short attack; an exam keeps the teacher's lives

  var HOW_EN = 'Answer the question. A right answer gives a <b>full attack</b>: ten seconds with a full tank of <b>boost</b>. A wrong answer shows the right one, then a short attack with no boost. Three right answers in a row give a <b>power</b> (shield, magnet or power kick). Every five right answers add a bonus <b>knowledge goal</b>.<br><span class="small">Phone: joystick on the left, <b>Boost</b> and <b>Jump</b> on the right. Keyboard: arrows to steer, <kbd>Shift</kbd> boost, <kbd>Space</kbd> jump, <kbd>1</kbd>–<kbd>4</kbd> answers. The car always rolls forward.</span>';
  CB.META = {
    tag: 'أجب صحيحًا لتهاجم بوقود كامل',
    doneLabel: 'الأسئلة', prLabel: 'الأخطاء', powers: ['', ''], noPowers: true, loseTitle: 'لم تكتمل المرحلة',
    how: function () {
      if (AFAL.i18n && AFAL.i18n.lang !== 'ar') return HOW_EN;
      return 'أجب عن السؤال. الإجابة الصحيحة تعطيك <b>هجمة كاملة</b>: عشر ثوانٍ مع خزان <b>دفع</b> ممتلئ. الإجابة الخاطئة تُظهر الإجابة الصحيحة، ثم هجمة قصيرة بلا وقود. ثلاث إجابات صحيحة متتالية تعطيك <b>قوة</b> (درع، أو مغناطيس، أو ركلة قوية). وكل خمس إجابات صحيحة تضيف <b>هدف معرفة</b>.<br>' +
        '<span class="small">على الهاتف: عصا التوجيه يسارًا، وزرّا <b>دفع</b> و<b>قفزة</b> يمينًا. على الحاسوب: الأسهم للتوجيه، و<kbd>Shift</kbd> للدفع، و<kbd>Space</kbd> للقفز، و<kbd>1</kbd>–<kbd>4</kbd> للإجابات. السيارة تتقدّم وحدها دائمًا.</span>';
    },
    preInfo: function (L) { var sk = CB.skillFor(L); return '<div class="meta"><span>' + fill('مستوى المنافس {n} من ٥', sk) + '</span><span>' + (sk <= 1 ? T('حارس فقط') : sk >= 3 ? T('حارس ومدافعان') : T('حارس ومدافع')) + '</span></div>'; }
  };
  CB.Game = Game; CB.snapshot = snapshot; CB.prepare = prepare; CB.Stage = Stage;
})(window);
