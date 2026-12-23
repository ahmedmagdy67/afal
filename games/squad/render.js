/* «فرقة الألوان»: three.js renderer. Builds the arena from the sim's grid map, drives animated characters
   (CC0 Quaternius humans, recoloured per squad), first-person view with the paint blaster (CC0 Kenney),
   beacons with answer labels, paint splats, pickups, the storm wall, and split-screen for local play.
   Needs vendor/three.afal.min.js (three.js r187, MIT, with GLTFLoader + SkeletonUtils + MeshoptDecoder). */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, SQ = AFAL.Squad, CELL = SQ.CELL;
  var BASE = 'games/squad/assets/';
  var OPT_COLORS = ['#FF5A36', '#22C3A6', '#FFC93C', '#8C6CFF'];
  var ANIM = { idle: 'Idle_Gun', run: 'Run', runShoot: 'Run_Shoot', back: 'Run_Back', left: 'Run_Left', right: 'Run_Right', shoot: 'Gun_Shoot', hit: 'HitRecieve', death: 'Death' };

  /* ---------- assets: loaded once, shared by every match ---------- */
  var Assets = { ready: false, loading: null, models: {}, sounds: {} };
  Assets.load = function () {
    if (Assets.loading) return Assets.loading;
    if (!g.THREE || !g.THREE.GLTFLoader) { Assets.loading = Promise.reject(new Error('three.js not loaded')); Assets.loading.catch(function () {}); return Assets.loading; }
    var T = g.THREE, L = new T.GLTFLoader(); L.setMeshoptDecoder(T.MeshoptDecoder);
    var names = ['adventurer', 'hooded_adventurer', 'monarch', 'blaster_a', 'blaster_e', 'crate', 'barrel', 'tree_palm', 'bush_large', 'rock_large'];
    var fontP = (D().fonts && D().fonts.load) ? Promise.all([D().fonts.load('900 40px Cairo'), D().fonts.load('400 40px Lalezar')]).catch(function () {}) : Promise.resolve();
    /* .glb first; if the host cannot serve .glb, fall back to assets/glb/<name>.js (same bytes as base64) */
    var b64 = function (n) {
      return new Promise(function (ok, bad) {
        var store = (g.AFAL_SQ_GLB = g.AFAL_SQ_GLB || {});
        var go = function () { var s = atob(store[n]), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); L.parse(u.buffer, BASE, ok, bad); };
        if (store[n]) return go();
        var el = D().createElement('script'); el.src = BASE + 'glb/' + n + '.js';
        el.onload = function () { store[n] ? go() : bad(new Error('glb ' + n)); }; el.onerror = bad; D().head.appendChild(el);
      });
    };
    var one = function (n) { return L.loadAsync(BASE + n + '.glb').catch(function () { return b64(n); }); };
    Assets.loading = Promise.all(names.map(function (n) { return one(n).then(function (gl) { Assets.models[n] = gl; }); }).concat([fontP])).then(function () {
      Assets.ready = true;
      ['shoot', 'hit', 'kill', 'confirm', 'coin', 'hurt', 'level_up', 'ui'].forEach(function (s) { try { var a = new Audio(BASE + 'sfx/' + s + '.ogg'); a.preload = 'auto'; Assets.sounds[s] = a; } catch (e) {} });
    });
    return Assets.loading;
  };
  function D() { return g.document; }
  Assets.play = function (name, vol) {
    if (!AFAL.save.data.settings.sound) return; var a = Assets.sounds[name]; if (!a) return;
    try { var c = a.cloneNode(); c.volume = vol == null ? 0.5 : vol; var p = c.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  };

  /* ---------- procedural textures (drawn in code: no image files) ---------- */
  function canvasTex(w, h, draw, rep) {
    var T = g.THREE, c = D().createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  function noise(ctx, w, h, a, n) { for (var i = 0; i < n; i++) { ctx.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * a) + ')'; ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3); } }
  var THEMES = {
    market: { sky: ['#7EC8F0', '#F7E3B5'], fog: '#EAD9B4', floor: function (c, w, h) { c.fillStyle = '#D9B98A'; c.fillRect(0, 0, w, h); for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { c.fillStyle = ['#D4B282', '#DDBF92', '#CFAB79', '#E2C59A'][(x * 3 + y * 5) % 4]; c.fillRect(x * w / 8 + 2, y * h / 8 + 2, w / 8 - 4, h / 8 - 4); } noise(c, w, h, 0.08, 900); },
      wall: function (c, w, h) { c.fillStyle = '#EBD7B5'; c.fillRect(0, 0, w, h); noise(c, w, h, 0.07, 700); c.fillStyle = '#C79A62'; c.fillRect(0, h - 26, w, 26); c.fillStyle = '#B5432F'; c.fillRect(0, 10, w, 10); c.fillStyle = 'rgba(0,0,0,0.12)'; for (var i = 0; i < 4; i++) c.fillRect(i * w / 4, 20, 2, h - 46); }, trim: '#C46A3B', tints: ['#FFFFFF', '#FFE6D0', '#F3E9FF', '#E6F4FF', '#FFF2C9', '#E9FFE6'] },
    harbor: { sky: ['#5DA9E9', '#E5F2FB'], fog: '#CFE3F0', floor: function (c, w, h) { c.fillStyle = '#9AA3A8'; c.fillRect(0, 0, w, h); noise(c, w, h, 0.1, 1400); c.strokeStyle = 'rgba(40,50,60,0.35)'; c.lineWidth = 3; for (var i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); c.stroke(); c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.stroke(); } c.fillStyle = '#F2C230'; c.fillRect(0, h / 2 - 5, w, 10); },
      wall: function (c, w, h) { c.fillStyle = '#F4F4F4'; c.fillRect(0, 0, w, h); for (var i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#DADADA' : '#FFFFFF'; c.fillRect(i * w / 12, 0, w / 12, h); } noise(c, w, h, 0.1, 600); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 10, w, 10); c.fillStyle = 'rgba(255,255,255,0.9)'; c.font = '900 30px Cairo, sans-serif'; c.textAlign = 'center'; c.fillText('A F ’ A L', w / 2, h / 2 + 10); }, trim: '#3A4450', tints: ['#2E7FB8', '#C8442F', '#E08A1E', '#2F8F5B', '#6A4BC4', '#1F9E9E', '#B83A6E', '#3B5AA8'] },
    garden: { sky: ['#8FD3F5', '#F2F8E8'], fog: '#DDEBD2', floor: function (c, w, h) { c.fillStyle = '#7DB55A'; c.fillRect(0, 0, w, h); for (var i = 0; i < 2600; i++) { c.fillStyle = 'rgba(' + (40 + Math.random() * 60 | 0) + ',' + (110 + Math.random() * 70 | 0) + ',40,0.5)'; c.fillRect(Math.random() * w, Math.random() * h, 2, 4); } },
      wall: function (c, w, h) { c.fillStyle = '#E9E1D3'; c.fillRect(0, 0, w, h); for (var y = 0; y < 6; y++) for (var x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#DDD2C0' : '#E6DCCB'; c.fillRect(x * w / 4 + (y % 2) * w / 8 + 2, y * h / 6 + 2, w / 4 - 4, h / 6 - 4); } c.fillStyle = '#3E8E4E'; c.fillRect(0, 0, w, 16); noise(c, w, h, 0.05, 400); }, trim: '#5C9E52', tints: ['#FFFFFF', '#F1E6D6', '#E6EEF8', '#F6E9DE', '#EAF3E4'] }
  };
  function splatTex() {
    return canvasTex(128, 128, function (c, w, h) {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 34, 0, 7); c.fill();
      for (var i = 0; i < 14; i++) { var a = Math.random() * 6.28, r = 34 + Math.random() * 22, s = 4 + Math.random() * 10; c.beginPath(); c.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 7); c.fill(); c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a - 0.15) * r, 64 + Math.sin(a - 0.15) * r); c.lineTo(64 + Math.cos(a + 0.15) * r, 64 + Math.sin(a + 0.15) * r); c.fill(); }
    });
  }
  function labelCanvas(text, color, big) {
    var c = D().createElement('canvas'), ctx = c.getContext('2d'), fs = big ? 64 : 44;
    ctx.font = '900 ' + fs + 'px Cairo, sans-serif'; var tw = Math.min(900, ctx.measureText(text).width);
    c.width = Math.ceil(tw + fs * 1.2); c.height = Math.ceil(fs * 1.7);
    ctx = c.getContext('2d'); var w = c.width, h = c.height, r = h / 2.4;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.font = '900 ' + fs + 'px Cairo, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6; ctx.fillText(text, w / 2, h / 2 + 2, w - fs * 0.6);
    return c;
  }
  function sprite(canvas, height) {
    var T = g.THREE, t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace;
    var m = new T.SpriteMaterial({ map: t, depthTest: true, transparent: true }), s = new T.Sprite(m);
    s.scale.set(height * canvas.width / canvas.height, height, 1); return s;
  }

  /* ---------- characters ---------- */
  function lighten(hex, k) { var c = new g.THREE.Color(hex); c.lerp(new g.THREE.Color('#ffffff'), k); return c; }
  function darken(hex, k) { var c = new g.THREE.Color(hex); c.lerp(new g.THREE.Color('#101018'), k); return c; }
  var SKIN = ['#F1C9A5', '#D9A47C', '#B57A55', '#8D5A3B', '#E8B98E'];
  var HAIR = ['#2B1B12', '#4A2E1C', '#111111', '#6B4423', '#1E1410'];
  function makeChar(e, color) {
    var T = g.THREE, kind = e.captain ? 'monarch' : (e.id % 2 ? 'hooded_adventurer' : 'adventurer'), src = Assets.models[kind];
    var root = T.SkeletonUtils.clone(src.scene), mats = [];
    root.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true; o.frustumCulled = false;
      if (/^Sword/.test(o.name)) { o.visible = false; return; }
      var m = o.material.clone(); o.material = m; mats.push(m); var n = m.name;
      if (/^(Green|Blue)$/.test(n) || (kind === 'hooded_adventurer' && n === 'LightBrown')) m.color.copy(new T.Color(color));
      else if (kind === 'hooded_adventurer' && o.name === 'Medieval_Body_1') m.color.copy(darken(color, 0.25));
      else if (n === 'LightGreen') m.color.copy(lighten(color, 0.35));
      else if (kind === 'adventurer' && /^Backpack/.test(o.name) && n !== 'Gold' && n !== 'Brown') m.color.copy(darken(color, 0.35));
      else if (n === 'Skin') m.color.set(SKIN[(e.id * 3) % SKIN.length]);
      else if (n === 'Hair' || n === 'Eyebrows') m.color.set(HAIR[(e.id * 7) % HAIR.length]);
      m.userData.base = m.color.clone();
    });
    var holder = new T.Group(); holder.add(root); root.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(root), hgt = box.max.y - box.min.y; root.scale.multiplyScalar(1.78 / hgt);
    // blaster in the right hand
    var hand = root.getObjectByName('WristR');
    if (hand) {
      root.updateMatrixWorld(true); var ws = new T.Vector3(); hand.getWorldScale(ws);
      var gun = Assets.models[e.captain ? 'blaster_e' : 'blaster_a'].scene.clone(); gun.scale.setScalar(0.62 / ws.x); gun.rotation.set(Math.PI / 2, 0, 0); gun.position.set(0, 0.07 / ws.x, 0.02 / ws.x);
      gun.traverse(function (o) { if (o.isMesh) o.castShadow = true; }); hand.add(gun);
    }
    // team ring under the feet
    var ring = new T.Mesh(new T.RingGeometry(0.42, 0.56, 28), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; holder.add(ring);
    var mixer = new T.AnimationMixer(root), acts = {};
    src.animations.forEach(function (a) { var k = a.name.replace(/^.*\|/, ''); acts[k] = mixer.clipAction(a); });
    ['Death', 'HitRecieve'].forEach(function (k) { if (acts[k]) { acts[k].setLoop(T.LoopOnce, 1); acts[k].clampWhenFinished = true; } });
    return { holder: holder, root: root, mats: mats, mixer: mixer, acts: acts, cur: null, color: color, tag: null, coat: 0 };
  }
  function playAnim(ch, name, fade) {
    var a = ch.acts[name] || ch.acts.Idle; if (!a || ch.cur === name) return;
    var prev = ch.cur && ch.acts[ch.cur]; a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (prev) prev.crossFadeTo(a, fade == null ? 0.18 : fade, false);
    ch.cur = name;
  }

  /* ---------- the renderer ---------- */
  function Renderer(host, world, opts) {
    var T = g.THREE; this.T = T; this.w = world; this.opts = opts || {};
    this.cv = D().createElement('canvas'); this.cv.className = 'sq-cv'; host.appendChild(this.cv);
    var touch = g.matchMedia && g.matchMedia('(pointer:coarse)').matches; this.touch = touch;
    this.gl = new T.WebGLRenderer({ canvas: this.cv, antialias: !touch, powerPreference: 'high-performance', preserveDrawingBuffer: !!this.opts.keep });
    this.gl.outputColorSpace = T.SRGBColorSpace; this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.05;
    this.gl.setPixelRatio(Math.min(g.devicePixelRatio || 1, touch ? 1.5 : 2));
    this.shadows = !touch && !this.opts.local; this.gl.shadowMap.enabled = this.shadows; this.gl.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.views = [];
    this.build(); this.resize();
  }
  var R = Renderer.prototype;
  R.build = function () {
    var T = this.T, w = this.w, M = w.M, th = THEMES[M.theme] || THEMES.market, S = this.scene, self = this;
    // sky + fog
    S.background = canvasTex(4, 256, function (c, ww, h) { var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.75, th.sky[1]); gr.addColorStop(1, th.sky[1]); c.fillStyle = gr; c.fillRect(0, 0, ww, h); });
    S.fog = new T.Fog(th.fog, 45, M.W > 30 ? 200 : 140);
    S.add(new T.HemisphereLight(0xffffff, 0x8a7a66, 1.35));
    var sun = new T.DirectionalLight(0xfff1d6, 2.1); sun.position.set(M.size.x * 0.25, 40, M.size.z * 0.1); sun.target.position.set(M.size.x / 2, 0, M.size.z / 2);
    if (this.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); var sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 5; sc.far = 110; sun.shadow.bias = -0.0006; }
    S.add(sun); S.add(sun.target);
    // ground (arena + surroundings)
    var ft = canvasTex(512, 512, th.floor, [M.size.x / 8, M.size.z / 8]);
    var floor = new T.Mesh(new T.PlaneGeometry(M.size.x, M.size.z), new T.MeshStandardMaterial({ map: ft, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(M.size.x / 2, 0, M.size.z / 2); floor.receiveShadow = true; S.add(floor);
    var outer = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshStandardMaterial({ color: new T.Color(th.fog).multiplyScalar(0.85), roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(M.size.x / 2, -0.02, M.size.z / 2); S.add(outer);
    // walls: one instanced box per wall cell, crates from the CC0 model, planters with palms
    var wt = canvasTex(256, 256, th.wall), wallMat = new T.MeshStandardMaterial({ map: wt, roughness: 0.9 });
    var walls = [], crates = [], planters = [];
    for (var z = 0; z < M.H; z++) for (var x = 0; x < M.W; x++) { var c = M.cells[z * M.W + x]; if (c === '#') walls.push([x, z]); else if (c === 'c') crates.push([x, z]); else if (c === 't') planters.push([x, z]); }
    var wg = new T.BoxGeometry(CELL, SQ.HEIGHT['#'], CELL), wi = new T.InstancedMesh(wg, wallMat, walls.length), m4 = new T.Matrix4();
    walls.forEach(function (p, i) { m4.makeTranslation(p[0] * CELL + 1, SQ.HEIGHT['#'] / 2, p[1] * CELL + 1); wi.setMatrixAt(i, m4); });
    if (th.tints) { var tc = new T.Color(); walls.forEach(function (p, i) { var hsh = (((p[0] / 3) | 0) * 73856093 ^ ((p[1] / 3) | 0) * 19349663) >>> 0; tc.set(th.tints[hsh % th.tints.length]); wi.setColorAt(i, tc); }); if (wi.instanceColor) wi.instanceColor.needsUpdate = true; }
    wi.castShadow = wi.receiveShadow = true; S.add(wi);
    var capG = new T.BoxGeometry(CELL + 0.08, 0.18, CELL + 0.08), capI = new T.InstancedMesh(capG, new T.MeshStandardMaterial({ color: th.trim, roughness: 0.7 }), walls.length);
    walls.forEach(function (p, i) { m4.makeTranslation(p[0] * CELL + 1, SQ.HEIGHT['#'] + 0.09, p[1] * CELL + 1); capI.setMatrixAt(i, m4); }); S.add(capI);
    var crateSrc = Assets.models.crate.scene, cb = new T.Box3().setFromObject(crateSrc), cs = cb.getSize(new T.Vector3());
    crates.forEach(function (p, i) {
      var o = crateSrc.clone(); o.scale.set(1.96 / cs.x, 1.3 / cs.y, 1.96 / cs.z); o.position.set(p[0] * CELL + 1, -cb.min.y * 1.3 / cs.y, p[1] * CELL + 1); o.rotation.y = (i % 2) * Math.PI / 2;
      o.traverse(function (m) { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); S.add(o);
    });
    var potMat = new T.MeshStandardMaterial({ color: '#B87F4F', roughness: 0.85 }), soil = new T.MeshStandardMaterial({ color: '#5B3B23' });
    planters.forEach(function (p, i) {
      var pot = new T.Mesh(new T.BoxGeometry(1.9, 0.8, 1.9), potMat); pot.position.set(p[0] * CELL + 1, 0.4, p[1] * CELL + 1); pot.castShadow = pot.receiveShadow = true; S.add(pot);
      var top = new T.Mesh(new T.BoxGeometry(1.6, 0.05, 1.6), soil); top.position.set(p[0] * CELL + 1, 0.81, p[1] * CELL + 1); S.add(top);
      var tree = self.prop(M.id === 'harbor' ? 'barrel' : (i % 3 === 2 ? 'bush_large' : 'tree_palm'), M.id === 'harbor' ? 1.2 : (i % 3 === 2 ? 1.4 : 6.5)); tree.position.set(p[0] * CELL + 1, 0.8, p[1] * CELL + 1); tree.rotation.y = i * 1.3; S.add(tree);
    });
    // scenery outside the walls
    for (var k = 0; k < 26; k++) {
      var a = k / 26 * Math.PI * 2, rr = Math.max(M.size.x, M.size.z) * 0.7 + 6 + (k % 3) * 9, px = M.size.x / 2 + Math.cos(a) * rr * 1.1, pz = M.size.z / 2 + Math.sin(a) * rr;
      var pr = this.prop(k % 4 === 0 ? 'rock_large' : 'tree_palm', k % 4 === 0 ? 3 : 7 + (k % 3)); pr.position.set(px, 0, pz); pr.rotation.y = k; S.add(pr);
    }
    // beacons, shots, splats, pickups, storm
    this.beaconGroup = new T.Group(); S.add(this.beaconGroup); this.beacons = [];
    this.shotGeo = new T.SphereGeometry(0.09, 8, 6); this.shotMeshes = new Map();
    this.splatTex = splatTex(); this.splats = []; this.splatGeo = new T.PlaneGeometry(1, 1);
    this.pickMeshes = new Map();
    if (w.storm) {
      var stormMat = new T.MeshBasicMaterial({ color: '#B04BFF', transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false });
      this.stormWall = new T.Mesh(new T.CylinderGeometry(1, 1, 24, 64, 1, true), stormMat); this.stormWall.position.set(w.cx, 12, w.cz); S.add(this.stormWall);
    }
    // characters
    this.chars = w.ents.map(function (e) { var ch = makeChar(e, w.squads[e.squad].color); S.add(ch.holder); playAnim(ch, 'Idle_Gun', 0); return ch; });
    // first-person blaster (one per human view)
    this.fx = [];
  };
  R.prop = function (name, height) {
    var T = this.T, src = Assets.models[name].scene, o = src.clone(); src.updateMatrixWorld(true); var b = new T.Box3().setFromObject(src), h = b.max.y - b.min.y;
    o.scale.setScalar(height / h); o.position.y = 0; var holder = new T.Group(); o.position.y = -b.min.y * height / h; holder.add(o);
    o.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return holder;
  };
  /* views: one per human seat (split screen in local play), or a free camera (attract / thumbnails) */
  R.setViews = function (seats) {
    var T = this.T, self = this; this.views.forEach(function (v) { if (v.gun) v.cam.remove(v.gun); });
    this.views = seats.map(function (seat) {
      var cam = new T.PerspectiveCamera(72, 1, 0.05, 220); cam.rotation.order = 'YXZ';
      var v = { seat: seat, cam: cam, ent: seat == null ? null : self.w.ents.filter(function (e) { return e.human && e.seat === seat; })[0], recoil: 0, bob: 0 };
      if (v.ent) {
        var gun = Assets.models.blaster_a.scene.clone(); gun.updateMatrixWorld(true); var b = new T.Box3().setFromObject(gun), sz = b.getSize(new T.Vector3());
        gun.scale.setScalar(0.17 / Math.max(sz.x, sz.z)); gun.rotation.y = Math.PI / 2; gun.position.set(0.19, -0.19, -0.42);
        gun.traverse(function (m) { if (m.isMesh) { m.material = m.material.clone(); m.material.depthTest = true; } });
        cam.add(gun); v.gun = gun;
        var flash = new T.Mesh(new T.SphereGeometry(0.05, 8, 6), new T.MeshBasicMaterial({ color: self.w.squads[v.ent.squad].color, transparent: true, opacity: 0 }));
        flash.position.set(0.19, -0.16, -0.62); cam.add(flash); v.flash = flash;
      }
      self.scene.add(cam); return v;
    });
    this.resize();
  };
  R.resize = function () {
    var r = this.cv.parentNode ? this.cv.parentNode.getBoundingClientRect() : { width: 800, height: 500 };
    var W = this.opts.fixed ? this.opts.fixed.width : Math.max(10, r.width), H = this.opts.fixed ? this.opts.fixed.height : Math.max(10, r.height);
    this.W = W; this.H = H; this.gl.setSize(W, H, !this.opts.fixed);
    var n = this.views.length, self = this;
    this.views.forEach(function (v, i) {
      var rect;
      if (n <= 1) rect = [0, 0, W, H];
      else if (n === 2) rect = W >= H ? [i * W / 2, 0, W / 2, H] : [0, i * H / 2, W, H / 2];
      else rect = [(i % 2) * W / 2, Math.floor(i / 2) * H / 2, W / 2, H / 2];
      v.rect = rect; v.cam.aspect = rect[2] / rect[3]; v.cam.fov = rect[2] / rect[3] < 0.8 ? 80 : 72; v.cam.updateProjectionMatrix();
    });
  };

  /* ---------- per-frame ---------- */
  R.onEvent = function (e) {
    var T = this.T, w = this.w;
    if (e.type === 'splat') this.addSplat(e.hit, w.squads[e.squad].color);
    else if (e.type === 'shot') { this.views.forEach(function (v) { if (v.ent === e.e) { v.recoil = 1; } }); }
    else if (e.type === 'question') this.showBeacons(e.q);
    else if (e.type === 'answer' || e.type === 'missq') this.markBeacons(e);
    else if (e.type === 'qdone') this.hideBeacons();
    else if (e.type === 'tagged') { var ch = this.chars[e.e.id]; ch.coatColor = e.by ? w.squads[e.by.squad].color : '#B04BFF'; ch.coat = 1; }
    else if (e.type === 'respawn') { var c2 = this.chars[e.e.id]; c2.coat = 0; c2.mats.forEach(function (m) { m.color.copy(m.userData.base); m.opacity = 1; m.transparent = false; }); c2.holder.visible = true; c2.cur = null; }
  };
  R.addSplat = function (hit, color) {
    if (hit.kind === 'ent') return;
    var T = this.T, m = new T.Mesh(this.splatGeo, new T.MeshBasicMaterial({ map: this.splatTex, color: color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    var s = 0.55 + Math.random() * 0.5; m.scale.set(s, s, 1); m.rotation.z = Math.random() * 6.28;
    if (hit.kind === 'floor') { m.rotation.x = -Math.PI / 2; m.position.set(hit.x, 0.03 + this.splats.length * 0.0001, hit.z); }
    else if (hit.kind === 'top') { m.rotation.x = -Math.PI / 2; m.position.set(hit.x, hit.h + 0.01, hit.z); }
    else {
      var cx = Math.floor(hit.x / CELL), cz = Math.floor(hit.z / CELL), px = hit.x, pz = hit.z;
      if (hit.nx) { px = (hit.nx < 0 ? (cx + 1) * CELL : cx * CELL) + hit.nx * 0.02; m.rotation.set(0, hit.nx > 0 ? -Math.PI / 2 : Math.PI / 2, m.rotation.z); }
      else { pz = (hit.nz < 0 ? (cz + 1) * CELL : cz * CELL) + hit.nz * 0.02; m.rotation.set(0, hit.nz > 0 ? Math.PI : 0, m.rotation.z); }
      m.position.set(px, Math.min(hit.y, (hit.h || 3) - 0.2), pz);
    }
    this.scene.add(m); this.splats.push(m);
    if (this.splats.length > 180) { var old = this.splats.shift(); this.scene.remove(old); old.material.dispose(); }
  };
  R.showBeacons = function (q) {
    var T = this.T, self = this; this.hideBeacons(true);
    q.opts.forEach(function (o, i) {
      var col = OPT_COLORS[i % 4], grp = new T.Group(); grp.position.set(o.x, 0, o.z);
      var beam = new T.Mesh(new T.CylinderGeometry(SQ.CAP_R, SQ.CAP_R, 7, 40, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
      beam.position.y = 3.5; grp.add(beam);
      var disc = new T.Mesh(new T.CircleGeometry(SQ.CAP_R, 40), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; grp.add(disc);
      var rim = new T.Mesh(new T.RingGeometry(SQ.CAP_R - 0.12, SQ.CAP_R, 48), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.05; grp.add(rim);
      var prog = new T.Mesh(new T.RingGeometry(SQ.CAP_R - 0.5, SQ.CAP_R - 0.15, 48, 1, 0, 0.001), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false })); prog.rotation.x = -Math.PI / 2; prog.position.y = 0.06; grp.add(prog);
      var pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 3.2, 10), new T.MeshStandardMaterial({ color: '#F4F1EA', metalness: 0.3, roughness: 0.4, emissive: col, emissiveIntensity: 0.35 })); pole.position.y = 1.6; pole.castShadow = true; grp.add(pole);
      var lab = sprite(labelCanvas(o.label, col, true), 0.95); lab.position.y = 4.1; lab.material.depthTest = false; lab.renderOrder = 5; grp.add(lab);
      self.beaconGroup.add(grp); self.beacons.push({ grp: grp, beam: beam, disc: disc, prog: prog, lab: lab, col: col, opt: o, i: i, t: 0, state: '' });
    });
  };
  R.markBeacons = function (e) {
    var self = this, human = this.views.some(function (v) { return v.ent && v.ent.squad === e.squad; });
    if (!human) return;
    this.beacons.forEach(function (b) {
      var right = e.right && b.opt.key === e.right.key, chosen = e.opt && b.opt.key === e.opt.key;
      if (right) { b.state = 'right'; b.beam.material.color.set('#3BE07A'); b.disc.material.color.set('#3BE07A'); }
      else if (chosen) { b.state = 'wrong'; b.beam.material.color.set('#FF3B5C'); b.disc.material.color.set('#FF3B5C'); }
      else b.state = 'dim';
    });
  };
  R.hideBeacons = function (now) {
    var self = this; this.beacons.forEach(function (b) { if (now) self.beaconGroup.remove(b.grp); else b.leaving = 0.6; });
    if (now) this.beacons = [];
  };
  R.frame = function (dt) {
    var T = this.T, w = this.w, self = this, t = w.tick * SQ.TICK;
    // characters
    w.ents.forEach(function (e, i) {
      var ch = self.chars[i]; if (!ch) return;
      ch.holder.position.set(e.x, 0, e.z); ch.holder.rotation.y = e.yaw;
      var name;
      if (!e.alive) name = 'Death';
      else if (e.hitT > 0.2 && !e.moving) name = 'HitRecieve';
      else if (e.moving) name = e.back ? 'Run_Back' : e.strafe > 0.6 ? 'Run_Right' : e.strafe < -0.6 ? 'Run_Left' : (e.shootT > 0 ? 'Run_Shoot' : 'Run');
      else name = e.shootT > 0 ? 'Idle_Gun_Shoot' : 'Idle_Gun';
      playAnim(ch, name); ch.skip = (ch.skip || 0) + dt; var far = self.views[0] && self.views[0].ent && Math.hypot(self.views[0].ent.x - e.x, self.views[0].ent.z - e.z) > 26; if (!far || ch.skip > 0.05) { ch.mixer.update(ch.skip); ch.skip = 0; }
      // hit flash and paint coat (no blood: the tagged player turns the shooter's colour and fades out)
      var flash = e.hitT > 0 ? e.hitT / 0.3 : 0;
      if (ch.coat > 0 || flash > 0 || ch.flashing) {
        ch.flashing = flash > 0; var cc = new T.Color(ch.coatColor || '#ffffff');
        ch.mats.forEach(function (m) {
          if (!e.alive) { var k = Math.min(1, (3.2 - e.outT) / 0.5); m.color.copy(m.userData.base).lerp(cc, 0.85 * k); m.transparent = true; m.opacity = Math.max(0, Math.min(1, (e.outT - 0.4) / 1.2)); }
          else { m.color.copy(m.userData.base).lerp(new T.Color('#ffffff'), flash * 0.6); }
        });
      }
      ch.holder.children[1].visible = e.alive;
      if (e.guardT > 0 && e.alive) ch.holder.children[1].material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(t * 10)); else ch.holder.children[1].material.opacity = 0.85;
    });
    // shots
    var live = new Set();
    w.shots.forEach(function (s) {
      var m = self.shotMeshes.get(s); if (!m) { m = new T.Mesh(self.shotGeo, new T.MeshBasicMaterial({ color: w.squads[s.squad].color })); self.scene.add(m); self.shotMeshes.set(s, m); }
      m.position.set(s.x, s.y, s.z); live.add(s);
    });
    this.shotMeshes.forEach(function (m, s) { if (!live.has(s)) { self.scene.remove(m); m.material.dispose(); self.shotMeshes.delete(s); } });
    // beacons
    var capByOpt = {};
    w.ents.forEach(function (e) { if (e.human && e.cap.slot >= 0) capByOpt[e.cap.slot] = Math.max(capByOpt[e.cap.slot] || 0, e.cap.t / SQ.CAP_T); });
    for (var bi = this.beacons.length - 1; bi >= 0; bi--) {
      var b = this.beacons[bi]; b.t += dt;
      var pulse = 0.14 + 0.06 * Math.sin(t * 4 + b.i);
      b.beam.material.opacity = b.state === 'right' ? 0.35 : b.state === 'dim' ? 0.05 : pulse;
      b.lab.position.y = 4.1 + Math.sin(t * 2 + b.i) * 0.12;
      var cp = capByOpt[b.i] || 0; b.prog.geometry.dispose(); b.prog.geometry = new T.RingGeometry(SQ.CAP_R - 0.5, SQ.CAP_R - 0.15, 48, 1, Math.PI / 2, Math.max(0.001, cp * Math.PI * 2));
      if (b.leaving != null) { b.leaving -= dt; b.grp.scale.setScalar(Math.max(0.01, b.leaving / 0.6)); if (b.leaving <= 0) { this.beaconGroup.remove(b.grp); this.beacons.splice(bi, 1); } }
    }
    // pickups
    var pl = new Set();
    w.pickups.forEach(function (p) {
      var m = self.pickMeshes.get(p.id);
      if (!m) { m = self.makePickup(p); self.scene.add(m); self.pickMeshes.set(p.id, m); }
      m.position.set(p.x, 0.9 + p.y + Math.sin(t * 3) * 0.15, p.z); m.children[0].rotation.y = t * 2; pl.add(p.id);
      if (m.chute) m.chute.visible = p.y > 0.3;
    });
    this.pickMeshes.forEach(function (m, id) { if (!pl.has(id)) { self.scene.remove(m); self.pickMeshes.delete(id); } });
    if (this.stormWall) this.stormWall.scale.set(w.stormR, 1, w.stormR);
    // cameras
    this.views.forEach(function (v) {
      var cam = v.cam;
      if (v.ent) {
        var e = v.ent; v.bob += dt * (e.moving ? 9 : 0); v.recoil = Math.max(0, v.recoil - dt * 7);
        var bobY = e.moving ? Math.sin(v.bob) * 0.035 : 0;
        cam.position.set(e.x, e.alive ? SQ.EYE + bobY : 0.6, e.z); cam.rotation.set(e.alive ? e.pitch + v.recoil * 0.025 : -0.5, e.yaw + Math.PI, e.alive ? 0 : 0.4);
        if (v.gun) { var gx = Math.min(0.19, 0.42 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect * 0.6), gy = cam.aspect < 1 ? -0.15 : -0.2; v.gun.visible = e.alive; v.gun.position.set(gx + (e.moving ? Math.cos(v.bob / 2) * 0.012 : 0), gy + bobY * 0.5 - v.recoil * 0.015, -0.42 + v.recoil * 0.05); v.gun.rotation.x = v.recoil * 0.12; if (v.flash) v.flash.position.set(gx, gy + 0.03, -0.62); }
        if (v.flash) v.flash.material.opacity = v.recoil > 0.6 ? 0.9 : 0;
      } else {
        var a = t * 0.08 + (self.opts.camAngle || 0), r = 30;
        cam.position.set(w.cx + Math.cos(a) * r, 22, w.cz + Math.sin(a) * r * 0.8); cam.lookAt(w.cx, 0, w.cz);
      }
    });
    if (this.debugCam) this.debugCam(this);
    this.render();
  };
  R.makePickup = function (p) {
    var T = this.T, g2 = new T.Group(), col = p.kind === 'shield' ? '#3AA0FF' : p.kind === 'speed' ? '#FFC93C' : '#FF5A36';
    var gem = new T.Mesh(p.kind === 'shield' ? new T.CylinderGeometry(0.35, 0.35, 0.12, 6) : new T.OctahedronGeometry(0.32), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.3 }));
    if (p.kind === 'shield') gem.rotation.x = Math.PI / 2;
    var inner = new T.Group(); inner.add(gem); g2.add(inner);
    var lab = sprite(labelCanvas(p.kind === 'shield' ? 'درع' : p.kind === 'speed' ? 'سرعة' : 'رشّاش', col), 0.38); lab.position.y = 0.65; g2.add(lab);
    if (p.drop) {
      var crate = this.prop('crate', 0.7); crate.position.y = -0.85; g2.add(crate);
      var chute = new T.Mesh(new T.SphereGeometry(1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: this.w.squads[p.squad].color, side: T.DoubleSide })); chute.position.y = 2.2; g2.add(chute); g2.chute = chute;
    }
    return g2;
  };
  R.render = function () {
    var gl = this.gl, self = this, n = this.views.length;
    gl.setScissorTest(n > 1);
    this.views.forEach(function (v) {
      var r = v.rect, own = v.ent ? self.chars[v.ent.id] : null;
      if (own) own.holder.visible = false;
      if (n > 1) { var y = self.H - r[1] - r[3]; gl.setViewport(r[0], y, r[2], r[3]); gl.setScissor(r[0], y, r[2], r[3]); }
      else gl.setViewport(0, 0, self.W, self.H);
      gl.render(self.scene, v.cam);
      if (own) own.holder.visible = true;
    });
  };
  /* project a world point into a view (for HUD markers): returns {x, y, on, behind} in CSS px */
  R.project = function (v, x, y, z) {
    var T = this.T, p = new T.Vector3(x, y, z).project(v.cam), r = v.rect, behind = p.z > 1;
    var sx = r[0] + (p.x * 0.5 + 0.5) * r[2], sy = r[1] + (-p.y * 0.5 + 0.5) * r[3];
    if (behind) { sx = r[0] + r[2] - (sx - r[0]); sy = r[1] + r[3]; }
    return { x: sx, y: sy, on: !behind && p.x > -1 && p.x < 1 && p.y > -1 && p.y < 1, behind: behind };
  };
  R.destroy = function () {
    this.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); } });
    this.gl.dispose(); try { this.gl.forceContextLoss(); } catch (e) {}
    if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
  };

  SQ.Assets = Assets; SQ.Renderer = Renderer; SQ.OPT_COLORS = OPT_COLORS; SQ.labelCanvas = labelCanvas;
})(window);
