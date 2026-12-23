/* «فرقة الألوان»: controller (loading, loop, input, HUD, results). Same interface as the other AF'AL games:
   new Game(canvas, opts) · start · pause · resume · destroy · power · lanes[0] (the HUD card) · onHud/onEnd/onPause.
   Controls
   - Computer (solo): click the arena to use the mouse. W A S D move · mouse aims · click (or Space) paints ·
     arrows also move/turn. Esc frees the mouse and pauses.
   - Phone / tablet: left thumb = move stick · drag on the right half = aim · big button = paint. A gentle aim help
     turns toward an enemy close to the cross, and paints by itself when the cross is on an enemy.
   - Local multiplayer (split screen): each player has 4 keys (move / turn), painting is automatic when the cross is on
     an enemy. On a tablet each player uses their own quarter. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, SQ = AFAL.Squad, TICK = SQ.TICK, AR = AFAL.ar;
  var KEYS = [{ f: 'KeyW', b: 'KeyS', l: 'KeyA', r: 'KeyD', labels: 'W A S D' }, { f: 'ArrowUp', b: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', labels: '↑ ← ↓ →' },
              { f: 'KeyI', b: 'KeyK', l: 'KeyJ', r: 'KeyL', labels: 'I J K L' }, { f: 'Numpad8', b: 'Numpad5', l: 'Numpad4', r: 'Numpad6', labels: '8 4 5 6' }];
  var TYPE_TXT = { cat: 'تصنيف', tf: 'صواب أم خطأ؟', mcq: 'اختر الإجابة' };
  var PICK_TXT = { shield: 'درع إضافي', speed: 'سرعة', rapid: 'رشّاش سريع' };
  function N(n) { return AR.toArabicDigits(n); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() {
    if (D().getElementById('sq-style')) return;
    var s = D().createElement('style'); s.id = 'sq-style';
    s.textContent = [
      '.sq{position:absolute;inset:0;z-index:2;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none}',
      '.sq-cv{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1}',
      '#game.sq-on .hud{z-index:6}#game.sq-on .mexit{z-index:6}#game.sq-on #cv{visibility:hidden}',
      '.sq-ui{position:absolute;inset:0;z-index:3;pointer-events:none;font-family:Cairo,sans-serif;color:#fff}',
      '.sq-q{position:absolute;top:70px;left:50%;transform:translateX(-50%);width:min(560px,94%);background:rgba(20,15,58,.72);border:2px solid rgba(255,255,255,.25);border-radius:18px;padding:5px 12px 7px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.35);transition:opacity .25s}',
      '.sq-q .ty{display:inline-block;background:#FFC93C;color:#140F3A;font-weight:900;border-radius:99px;padding:0 12px;font-size:13px}',
      '.sq-q .tx{font-weight:900;font-size:clamp(16px,2.3vw,24px);line-height:1.3;margin:2px 0}',
      '.sq-q .op{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.sq-q .op span{border-radius:10px;padding:1px 10px;font-weight:800;font-size:14px;color:#fff;box-shadow:inset 0 -3px 0 rgba(0,0,0,.2)}',
      '.sq-q .bar{height:5px;border-radius:5px;background:rgba(255,255,255,.18);margin-top:7px;overflow:hidden}.sq-q .bar i{display:block;height:100%;background:#22C3A6;transform-origin:right}',
      '.sq-q .hint{font-size:12px;opacity:.8;margin-top:2px}',
      '.sq-q .op,.sq-q .hint{transition:opacity .3s}.sq-q.mini{padding:3px 12px 5px}.sq-q.mini .op,.sq-q.mini .hint{display:none}.sq-q.mini .tx{font-size:clamp(14px,1.8vw,19px)}',
      '.sq-fb{position:absolute;top:50%;left:50%;transform:translate(-50%,-120%);font-weight:900;font-size:clamp(20px,3.4vw,34px);text-align:center;text-shadow:0 3px 10px rgba(0,0,0,.6);opacity:0;transition:opacity .2s;width:90%}',
      '.sq-fb small{display:block;font-size:.55em;font-weight:700}',
      '.sq-x{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px}.sq-x:before,.sq-x:after{content:"";position:absolute;background:#fff;box-shadow:0 0 3px #000}.sq-x:before{left:12px;top:2px;width:2px;height:22px}.sq-x:after{top:12px;left:2px;height:2px;width:22px}.sq-x.on:before,.sq-x.on:after{background:#FF3B5C}',
      '.sq-me{position:absolute;display:flex;gap:8px;align-items:flex-end}.sq-me .bx{background:rgba(20,15,58,.78);border-radius:12px;padding:4px 10px;font-weight:900;font-size:15px;min-width:92px}',
      '.sq-me .bx small{display:block;font-size:11px;font-weight:700;opacity:.8}.sq-me .bx.low{background:#C0213A;animation:sqp 0.8s infinite}@keyframes sqp{50%{transform:scale(1.06)}}',
      '.sq-me .hp{height:6px;border-radius:4px;background:rgba(255,255,255,.2);margin-top:3px;overflow:hidden}.sq-me .hp i{display:block;height:100%;background:#3BE07A}',
      '.sq-score{position:absolute;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:6px;font-weight:900;font-size:14px}.sq-score span{padding:2px 10px;border-radius:10px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.2)}',
      '.sq-feed{position:absolute;right:10px;top:150px;display:flex;flex-direction:column;gap:4px;align-items:flex-end;font-size:13px;font-weight:800}.sq-feed div{background:rgba(20,15,58,.7);border-radius:8px;padding:1px 8px}',
      '.sq-mk{position:absolute;transform:translate(-50%,-50%);font-weight:900;font-size:13px;border-radius:9px;padding:0 8px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.4);border:2px solid #fff}',
      '.sq-map{position:absolute;border-radius:12px;background:rgba(20,15,58,.6);border:2px solid rgba(255,255,255,.3)}',
      '.sq-out{position:absolute;display:flex;align-items:center;justify-content:center;flex-direction:column;font-weight:900;font-size:clamp(22px,4vw,40px);text-shadow:0 3px 12px rgba(0,0,0,.6);background:radial-gradient(circle,rgba(0,0,0,0) 30%,rgba(120,40,160,.45))}',
      '.sq-storm{position:absolute;inset:0;background:rgba(176,75,255,.22);opacity:0;transition:opacity .3s}',
      '.sq-load{position:absolute;inset:0;z-index:4;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(#2A1F7A,#161046);font-family:Lalezar,Cairo,sans-serif;color:#FFC93C;font-size:30px;gap:14px;text-align:center;padding:20px}',
      '.sq-load p{font-family:Cairo,sans-serif;color:#fff;font-size:15px;max-width:520px;margin:0}.sq-load .bar{width:220px;height:8px;border-radius:8px;background:rgba(255,255,255,.2);overflow:hidden}.sq-load .bar i{display:block;height:100%;width:30%;background:#FFC93C;animation:sql 1.2s infinite}@keyframes sql{0%{transform:translateX(250%)}100%{transform:translateX(-120%)}}',
      '.sq-lock{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);background:rgba(20,15,58,.85);border-radius:14px;padding:8px 16px;font-weight:800;font-size:15px;pointer-events:none}',
      '.sq-cd{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:Lalezar,sans-serif;font-size:min(160px,25vh);color:#FFC93C;text-shadow:0 6px 0 #0E0A30;background:rgba(14,10,48,.35)}',
      '.sq-stick{position:absolute;width:120px;height:120px;border-radius:50%;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.35);pointer-events:none}.sq-stick i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.55)}',
      '.sq-fire{position:absolute;width:86px;height:86px;border-radius:50%;background:rgba(255,90,54,.85);border:3px solid #fff;font-weight:900;font-size:16px;display:flex;align-items:center;justify-content:center;pointer-events:none;box-shadow:0 4px 0 rgba(0,0,0,.3)}',
      '.sq-seat{position:absolute;font-weight:900;font-size:14px;padding:1px 10px;border-radius:10px}',
      '.sq-compact .sq-q{width:min(470px,56%);padding:3px 10px 5px;border-radius:14px}.sq-compact .sq-q .tx{font-size:16px}.sq-compact .sq-q .hint{display:none}.sq-compact .sq-q .op span{font-size:12px;padding:0 7px}.sq-compact .sq-q .ty{font-size:11px}',
      '.sq-compact .sq-me .bx{font-size:13px;min-width:70px;padding:2px 8px}.sq-compact .sq-feed{font-size:11px}.sq-compact .sq-fb{font-size:20px}'
    ].join('\n');
    D().head.appendChild(s);
  }
  function D() { return g.document; }

  function Game(canvas, opts) {
    var self = this; css();
    this.opts = opts; this.mode = opts.mode; this.L = opts.level; this.cv2d = canvas;
    this.host = D().createElement('div'); this.host.className = 'sq'; canvas.parentNode.appendChild(this.host);
    if (this.mode !== 'attract') D().getElementById('game') && D().getElementById('game').classList.add('sq-on');
    this.paused = false; this.over = false; this.countdown = this.mode === 'attract' ? 0 : 3; this.endTimer = -1; this.acc = 0; this.raf = 0; this.mistakes = [];
    this.silent = this.mode === 'attract'; this.feed = []; this.lastQ = null;
    // squads
    var squads, size, skill = 3, storm = false, captain = false, mate = 3, mapIdx = null;
    if (this.mode === 'local') {
      var ps = opts.players || [];
      squads = ps.map(function (p) { return { human: p.bot ? -1 : p.seat, bot: p.bot || 0, name: p.name, color: p.color }; });
      size = squads.length <= 2 ? 3 : 2; skill = Math.max(1, Math.min(5, (ps.filter(function (p) { return p.bot; })[0] || {}).bot || 2)); mate = skill;
      this.L.timeLimit = this.L.timeLimit || 240; storm = !!opts.storm;
      if (opts.big) {   // class battle: 5 squads x 10 on the big arena; empty seats are bots (students would replace them in a live room)
        skill = (ps[0] && ps.filter(function (p) { return p.bot; })[0] || {}).bot || 3;
        var nm = SQ.SQUAD_NAMES.concat(['النخيل']), cl = SQ.COLORS.concat(['#3AA0FF']);
        while (squads.length < 5) squads.push({ human: -1, bot: skill, name: nm[squads.length], color: cl[squads.length] });
        size = 10; storm = true; this.L.timeLimit = 300; mapIdx = 3;
      }
    } else {
      var su = SQ.soloSetup(this.L); size = su.size; skill = su.skill; storm = su.storm; captain = su.captain; mate = su.mateSkill;
      squads = [{ human: this.mode === 'attract' ? -1 : 0, name: this.mode === 'attract' ? SQ.SQUAD_NAMES[0] : 'أنت', bot: skill }, { human: -1, bot: skill }];
    }
    this.world = new SQ.World(this.L, { mode: this.mode, map: mapIdx, squads: squads, size: size, skill: skill, mateSkill: mate, storm: storm, captain: captain });
    this.lanes = this.mode === 'local' ? this.world.cards.filter(function (c, i) { return squads[i].human >= 0; }) : [this.world.cards[0]];
    this.players = opts.players || [{ seat: 0, name: 'أنت', color: SQ.COLORS[0] }];
    this.session = new AFAL.net.LocalSession({ players: this.players, seed: this.L.seed });
    this.input = { keys: {}, mouse: false, locked: false, yaw: {}, pitch: {}, fire: {}, touches: {} };
    this.humans = this.world.ents.filter(function (e) { return e.human; });
    this.humans.forEach(function (e) { self.input.yaw[e.seat] = e.yaw; self.input.pitch[e.seat] = 0; });
    if (this.mode === 'attract') this.pilot = null;
    // loading screen until the 3D assets are ready
    this.load = D().createElement('div'); this.load.className = 'sq-load';
    this.load.innerHTML = '<div>فرقة الألوان</div><div class="bar"><i></i></div><p>جارٍ تحميل الساحة… أجب إجابة صحيحة لتشحن مدفع الألوان، واذهب إلى المنارة التي تحمل الإجابة.</p>';
    if (this.mode !== 'attract') this.host.appendChild(this.load);
    this.ready = false;
    SQ.Assets.load().then(function () { if (self.dead) return; self.setup(); }, function (err) { self.load.querySelector('p').textContent = 'تعذّر تحميل الساحة. تحقق من الاتصال ثم أعد المحاولة.'; console.error(err); });
    this.onResize = function () { if (self.r) { self.r.resize(); self.layout(); } }; g.addEventListener('resize', this.onResize);
  }
  var G = Game.prototype;
  G.setup = function () {
    var self = this;
    this.r = new SQ.Renderer(this.host, this.world, { local: this.mode === 'local' });
    var seats = this.mode === 'attract' ? [null] : this.humans.map(function (e) { return e.seat; });
    if (seats.length === 3) seats.push(null);   // the empty quarter shows the whole arena
    this.r.setViews(seats);
    this.ui = D().createElement('div'); this.ui.className = 'sq-ui'; this.host.appendChild(this.ui);
    this.buildHud(); this.bind(); this.layout(); setTimeout(function () { if (!self.dead) self.layout(); }, 400);
    if (this.load.parentNode) this.load.parentNode.removeChild(this.load);
    this.ready = true; this.last = performance.now();
  };
  G.buildHud = function () {
    var ui = this.ui, self = this;
    ui.innerHTML = '<div class="sq-score"></div><div class="sq-q" style="opacity:0"><span class="ty"></span><div class="tx"></div><div class="op"></div><div class="bar"><i></i></div><div class="hint"></div></div>' +
      '<div class="sq-feed"></div><div class="sq-fb"></div><div class="sq-storm"></div>';
    this.el = { score: ui.querySelector('.sq-score'), q: ui.querySelector('.sq-q'), ty: ui.querySelector('.sq-q .ty'), tx: ui.querySelector('.sq-q .tx'), op: ui.querySelector('.sq-q .op'), bar: ui.querySelector('.sq-q .bar i'), hint: ui.querySelector('.sq-q .hint'), feed: ui.querySelector('.sq-feed'), fb: ui.querySelector('.sq-fb'), storm: ui.querySelector('.sq-storm') };
    if (this.mode === 'local') { this.el.q.style.top = 'auto'; this.el.q.style.bottom = '6px'; this.el.q.style.width = 'min(560px,70%)'; this.el.feed.style.display = 'none'; }
    // per view: crosshair, me box, beacon markers, minimap, out overlay
    this.vui = this.r.views.map(function (v, i) {
      var o = { x: D().createElement('div'), me: D().createElement('div'), out: D().createElement('div'), map: D().createElement('canvas'), mk: [], seat: D().createElement('div') };
      o.x.className = 'sq-x'; o.me.className = 'sq-me'; o.out.className = 'sq-out'; o.out.style.display = 'none'; o.map.className = 'sq-map';
      o.me.innerHTML = '<div class="bx hpb"><small>الدرع</small><span class="hpn"></span><div class="hp"><i></i></div></div><div class="bx am"><small>شحنة الألوان</small><span class="amn"></span></div>';
      o.seat.className = 'sq-seat';
      if (v.ent) { ui.appendChild(o.out); ui.appendChild(o.x); ui.appendChild(o.me); ui.appendChild(o.map); if (self.mode === 'local') { o.seat.textContent = v.ent.name; o.seat.style.background = self.world.squads[v.ent.squad].color; ui.appendChild(o.seat); } }
      return o;
    });
    if (this.r.touch && this.mode === 'solo') {
      this.stick = D().createElement('div'); this.stick.className = 'sq-stick'; this.stick.innerHTML = '<i></i>'; ui.appendChild(this.stick);
      this.fireBtn = D().createElement('div'); this.fireBtn.className = 'sq-fire'; this.fireBtn.textContent = 'لوّن'; ui.appendChild(this.fireBtn);
    }
    if (!this.r.touch && this.mode === 'solo') { this.lockHint = D().createElement('div'); this.lockHint.className = 'sq-lock'; this.lockHint.textContent = 'انقر على الساحة للتحكم بالفأرة · W A S D للحركة · انقر للتلوين'; ui.appendChild(this.lockHint); }
    this.cdEl = D().createElement('div'); this.cdEl.className = 'sq-cd'; ui.appendChild(this.cdEl);
  };
  G.layout = function () {
    var self = this, W = this.r.W, H = this.r.H;
    this.r.views.forEach(function (v, i) {
      var o = self.vui[i], r = v.rect; if (!v.ent) return;
      o.x.style.left = (r[0] + r[2] / 2) + 'px'; o.x.style.top = (r[1] + r[3] / 2) + 'px';
      var small = self.mode === 'local';
      o.me.style.left = (r[0] + 8) + 'px'; o.me.style.top = 'auto'; o.me.style.bottom = (H - r[1] - r[3] + (self.stick ? 150 : 8)) + 'px';
      if (self.stick) { o.me.style.left = '10px'; }
      var ms = small ? Math.min(110, r[2] * 0.25) : Math.min(150, W * 0.22); o.map.width = ms; o.map.height = Math.round(ms * self.world.M.size.z / self.world.M.size.x); o.map.style.width = ms + 'px'; o.map.style.height = o.map.height + 'px'; o.map.style.inset = 'auto';
      o.map.style.left = 'auto'; o.map.style.bottom = 'auto'; o.map.style.right = (W - r[0] - r[2] + 8) + 'px'; o.map.style.top = (r[1] + (small ? 30 : 64)) + 'px';
      if (!small && W < 600) { ms = Math.min(ms, 104); o.map.width = ms; o.map.height = Math.round(ms * self.world.M.size.z / self.world.M.size.x); o.map.style.width = ms + 'px'; o.map.style.height = o.map.height + 'px'; o.map.style.top = 'auto'; o.map.style.right = 'auto'; o.map.style.left = '10px'; o.map.style.bottom = (H - r[1] - r[3] + (self.stick ? 150 : 8) + 66) + 'px'; }
      o.out.style.left = r[0] + 'px'; o.out.style.top = r[1] + 'px'; o.out.style.width = r[2] + 'px'; o.out.style.height = r[3] + 'px';
      o.seat.style.left = (r[0] + 8) + 'px'; o.seat.style.top = (r[1] + 6) + 'px';
    });
    if (this.stick) { this.stick.style.left = '24px'; this.stick.style.bottom = '24px'; this.fireBtn.style.right = '22px'; this.fireBtn.style.bottom = '40px'; }
    var compact = H < 520 || W < 600; this.ui.classList.toggle('sq-compact', compact);
    if (this.mode === 'solo') { var hb = D().querySelector('#game .hud'), hr = hb ? hb.getBoundingClientRect() : null, ub = this.host.getBoundingClientRect(); this.el.q.style.top = Math.max(compact ? 54 : 84, hr && hr.height ? hr.bottom - ub.top + 6 : 0) + 'px'; }
    if (this.mode === 'local') { this.el.q.style.bottom = 'auto'; this.el.q.style.top = (this.r.views.length > 2 ? H / 2 - 40 : 30) + 'px'; }
    var mp = this.vui[0] && this.vui[0].map; if (mp && this.mode === 'solo') this.el.feed.style.top = (compact && W >= 600 ? 64 + mp.height + 8 : 150) + 'px';
  };

  /* ---------- input ---------- */
  G.bind = function () {
    var self = this, cv = this.r.cv, inp = this.input;
    this.onKey = function (e) {
      if (self.over) return; var down = e.type === 'keydown';
      if (down && (e.code === 'Escape' || e.code === 'KeyP') && self.mode !== 'attract') { if (D().pointerLockElement) D().exitPointerLock(); self.opts.onPause && self.opts.onPause(); return; }
      if (/^(Arrow|Space|Key[WASDIJKL]|Numpad)/.test(e.code)) e.preventDefault();
      inp.keys[e.code] = down;
      if (down) AFAL.audio.init();
    };
    D().addEventListener('keydown', this.onKey); D().addEventListener('keyup', this.onKey);
    this.onBlur = function () { inp.keys = {}; }; g.addEventListener('blur', this.onBlur);
    if (this.mode === 'attract') return;
    // mouse (solo, computer)
    this.onDown = function (e) {
      AFAL.audio.init();
      if (e.pointerType === 'mouse' && self.mode === 'solo') {
        if (!D().pointerLockElement) { try { var p = cv.requestPointerLock(); if (p && p.catch) p.catch(function () {}); } catch (er) {} inp.mouseAim = true; }
        if (e.button === 0) inp.fire[0] = true; return;
      }
      if (e.pointerType !== 'mouse') self.touchStart(e);
    };
    this.onMove = function (e) {
      if (e.pointerType === 'mouse' && self.mode === 'solo') {
        if (D().pointerLockElement === cv) { inp.yaw[0] -= e.movementX * 0.0026 * (AFAL.save.data.settings.sens || 1); inp.pitch[0] = Math.max(-1.1, Math.min(1.1, inp.pitch[0] - e.movementY * 0.0024)); }
        return;
      }
      if (e.pointerType !== 'mouse') self.touchMove(e);
    };
    this.onUp = function (e) { if (e.pointerType === 'mouse') { inp.fire[0] = false; return; } self.touchEnd(e); };
    cv.addEventListener('pointerdown', this.onDown); g.addEventListener('pointermove', this.onMove); g.addEventListener('pointerup', this.onUp); g.addEventListener('pointercancel', this.onUp);
    this.onLock = function () {
      inp.locked = D().pointerLockElement === cv;
      if (self.lockHint) self.lockHint.style.display = inp.locked ? 'none' : '';
      if (!inp.locked && inp.wasLocked && !self.paused && !self.over && self.ready) self.opts.onPause && self.opts.onPause();
      inp.wasLocked = inp.locked;
    };
    D().addEventListener('pointerlockchange', this.onLock);
    this.ctxMenu = function (e) { e.preventDefault(); }; cv.addEventListener('contextmenu', this.ctxMenu);
  };
  /* touch: in solo the left half is the stick, the right half aims, the round button paints. In local play each view is a player. */
  G.viewAt = function (x, y) { var vs = this.r.views; for (var i = 0; i < vs.length; i++) { var r = vs[i].rect; if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) return vs[i]; } return vs[0]; };
  G.touchStart = function (e) {
    var b = this.r.cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, v = this.viewAt(x, y); if (!v || !v.ent) return;
    var r = v.rect, left = x < r[0] + r[2] / 2, t = { id: e.pointerId, seat: v.ent.seat, x0: x, y0: y, x: x, y: y, kind: left ? 'stick' : 'look' };
    if (this.fireBtn) { var fb = this.fireBtn.getBoundingClientRect(); if (e.clientX >= fb.left - 10 && e.clientX <= fb.right + 10 && e.clientY >= fb.top - 10 && e.clientY <= fb.bottom + 10) { t.kind = 'fire'; this.input.fire[v.ent.seat] = true; } }
    this.input.touches[e.pointerId] = t; try { this.r.cv.setPointerCapture(e.pointerId); } catch (er) {}
    if (t.kind === 'stick' && this.stick) { this.stick.style.left = (x - 60) + 'px'; this.stick.style.top = (y - 60) + 'px'; this.stick.style.bottom = 'auto'; }
  };
  G.touchMove = function (e) {
    var t = this.input.touches[e.pointerId]; if (!t) return; var b = this.r.cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (t.kind === 'look') { this.input.yaw[t.seat] -= (x - t.x) * 0.0065; this.input.pitch[t.seat] = Math.max(-0.9, Math.min(0.9, this.input.pitch[t.seat] - (y - t.y) * 0.005)); }
    t.x = x; t.y = y;
    if (t.kind === 'stick' && this.stick) { var dx = Math.max(-40, Math.min(40, x - t.x0)), dy = Math.max(-40, Math.min(40, y - t.y0)); this.stick.firstChild.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
  };
  G.touchEnd = function (e) {
    var t = this.input.touches[e.pointerId]; if (!t) return; delete this.input.touches[e.pointerId];
    if (t.kind === 'fire') this.input.fire[t.seat] = false;
    if (t.kind === 'stick' && this.stick) { this.stick.firstChild.style.transform = ''; this.stick.style.left = '24px'; this.stick.style.top = 'auto'; this.stick.style.bottom = '24px'; }
  };
  /* gather every human's input for this tick */
  G.collect = function () {
    var self = this, inp = this.input, k = inp.keys, w = this.world;
    this.humans.forEach(function (e, i) {
      var seat = e.seat, mx = 0, mz = 0, fire = !!inp.fire[seat], assist = false;
      if (self.mode === 'solo') {
        if (k.KeyW || k.ArrowUp) mz += 1; if (k.KeyS || k.ArrowDown) mz -= 1; if (k.KeyD) mx += 1; if (k.KeyA) mx -= 1;
        if (k.ArrowLeft || k.KeyQ) inp.yaw[seat] += 2.6 * TICK; if (k.ArrowRight || k.KeyE) inp.yaw[seat] -= 2.6 * TICK;
        if (k.Space) fire = true;
        assist = self.r.touch || !inp.locked;
      } else {
        var ks = KEYS[(self.opts.keysets && self.opts.keysets[self.players.findIndex(function (p) { return p.seat === seat; })]) || i] || KEYS[i];
        if (k[ks.f]) mz += 1; if (k[ks.b]) mz -= 1; if (k[ks.l]) inp.yaw[seat] += 2.4 * TICK; if (k[ks.r]) inp.yaw[seat] -= 2.4 * TICK; assist = true;
      }
      Object.keys(inp.touches).forEach(function (id) { var t = inp.touches[id]; if (t.seat !== seat || t.kind !== 'stick') return; mx += Math.max(-1, Math.min(1, (t.x - t.x0) / 40)); mz -= Math.max(-1, Math.min(1, (t.y - t.y0) / 40)); });
      // aim help (touch, keyboard-only and split screen): turn a little toward an enemy near the cross; paint when on target
      if (assist && e.alive) {
        var best = null, bd = 0.22;
        w.ents.forEach(function (o) {
          if (!o.alive || o.squad === e.squad) return; var d = Math.hypot(o.x - e.x, o.z - e.z); if (d > 30) return;
          var a = Math.atan2(o.x - e.x, o.z - e.z), dy = angDiff(inp.yaw[seat], a);
          if (Math.abs(dy) < bd && SQ.clearLine(w.M, e.x, SQ.EYE, e.z, o.x, 1.3, o.z)) { bd = Math.abs(dy); best = { dy: dy, d: d }; }
        });
        if (best) {
          inp.yaw[seat] += best.dy * 0.08; var want = Math.atan2(1.15 - (SQ.EYE - 0.12), best.d); inp.pitch[seat] += (want - inp.pitch[seat]) * 0.1;
          if (Math.abs(best.dy) < 0.06 && (self.mode !== 'solo' || self.r.touch)) fire = true;
        } else if (self.mode !== 'solo') inp.pitch[seat] *= 0.95;
      }
      w.setInput(seat, { mx: mx, mz: mz, yaw: inp.yaw[seat], pitch: inp.pitch[seat], fire: fire });
      if (!e.alive) { inp.yaw[seat] = e.yaw; }
    });
  };
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

  /* ---------- loop ---------- */
  G.power = function () { return false; };
  G.start = function () {
    var self = this; this.last = performance.now();
    function loop(now) { var dt = Math.min(0.1, (now - self.last) / 1000); self.last = now; self.raf = g.requestAnimationFrame(loop); try { self.update(dt); } catch (err) { console.error(err); } }
    this.raf = g.requestAnimationFrame(loop);
  };
  G.update = function (dt) {
    if (!this.ready) return;
    var w = this.world;
    if (!this.paused) {
      if (this.countdown > 0) {
        var b = Math.ceil(this.countdown); this.countdown -= dt; this.cdEl.textContent = N(Math.max(1, Math.ceil(this.countdown)));
        if (Math.ceil(this.countdown) !== b && !this.silent) AFAL.audio.click();
        if (this.countdown <= 0) { this.cdEl.style.display = 'none'; if (!this.silent) AFAL.audio.music(true, 112); }
      } else if (!this.over) {
        this.acc += dt;
        while (this.acc >= TICK) {
          this.acc -= TICK; this.collect(); if (this.mode === 'attract' && this.pilots) this.pilots.forEach(function (p) { p.step(); });
          w.step(); this.session.setTick(w.tick); this.drain();
          if (w.state !== 'play') { this.over = true; this.endTimer = this.mode === 'attract' ? 0.5 : 1.4; if (!this.silent) { AFAL.audio.music(false); var won = this.mode !== 'solo' || w.state === 'won'; if (won) AFAL.audio.win(); else AFAL.audio.lose(); } break; }
        }
      }
      if (this.endTimer > 0) { this.endTimer -= dt; if (this.endTimer <= 0) this.finish(); }
    }
    this.r.frame(this.paused ? 0 : dt);
    this.hud(dt);
    if (this.opts.onHud) this.opts.onHud(this.lanes[0], this);
  };
  G.drain = function () {
    var w = this.world, A = AFAL.audio, self = this, silent = this.silent, me = this.humans[0];
    while (w.events.length) {
      var e = w.events.shift(); this.r.onEvent(e);
      var mine = function (sq) { return self.humans.some(function (h) { return h.squad === sq; }); };
      if (e.type === 'question') { this.qShown = 0; if (!silent) SQ.Assets.play('ui', 0.5); }
      else if (e.type === 'answer' || e.type === 'missq') {
        if (mine(e.squad)) {
          var who = this.mode === 'local' ? w.squads[e.squad].name + ': ' : '';
          if (e.ok) this.flash(who + 'إجابة صحيحة! +' + N(w.ammoGain) + ' شحنة', e.right ? '«' + e.right.label + '»' : '', '#3BE07A');
          else this.flash(who + (e.type === 'missq' ? 'انتهى وقت السؤال' : 'إجابة خاطئة: تعطّل المدفع لحظة'), e.why || '', '#FF5A6E');
          if (!silent) { if (e.ok) { A.correct(Math.min(9, w.squads[e.squad].card.combo)); SQ.Assets.play('confirm', 0.6); } else A.wrong(); }
          if (!e.ok && this.mode === 'solo') this.mistakes.push({ text: e.item ? e.item.text : '', why: e.why, kind: 'wrong' });
          if (!e.ok && AFAL.save.data.settings.haptics && g.navigator.vibrate) try { g.navigator.vibrate([30, 40, 30]); } catch (er) {}
        } else if (e.ok) this.addFeed(w.squads[e.squad].name + ' أجاب إجابة صحيحة', w.squads[e.squad].color);
      }
      else if (e.type === 'shot') { if (!silent && e.e.human) SQ.Assets.play('shoot', 0.25); }
      else if (e.type === 'hit') { if (!silent && (e.by.human || e.e.human)) SQ.Assets.play(e.e.human ? 'hurt' : 'hit', e.e.human ? 0.5 : 0.35); }
      else if (e.type === 'tagged') {
        this.addFeed(e.storm ? e.e.name + ' تلوّن بالعاصفة' : (e.by ? e.by.name : '') + ' لوّن ' + e.e.name, w.squads[e.by ? e.by.squad : e.e.squad].color);
        if (!silent && e.by && e.by.human) SQ.Assets.play('kill', 0.5);
      }
      else if (e.type === 'drop') { if (mine(e.squad)) { this.addFeed('صندوق إمداد لفريقك! ثلاث إجابات صحيحة متتالية', w.squads[e.squad].color); if (!silent) SQ.Assets.play('level_up', 0.5); } }
      else if (e.type === 'pickup') { if (e.e.human) { this.flash(PICK_TXT[e.kind], '', '#7FD3FF'); if (!silent) SQ.Assets.play('coin', 0.5); } }
      else if (e.type === 'empty') { if (e.e === me || e.e.human) this.flash('نفدت شحنة الألوان', 'أجب إجابة صحيحة لتشحن مدفعك', '#FFC93C'); }
      else if (e.type === 'allanswered') { if (w.fixedTime) this.flash('أجبت عن كل الأسئلة!', 'تابع اللعب حتى نهاية الوقت لتجمع نقاطًا لفريقك', '#FFC93C'); }
    }
  };
  G.flash = function (a, b, col) { var f = this.el.fb; f.innerHTML = '<span style="color:' + col + '">' + esc(a) + '</span>' + (b ? '<small>' + esc(b) + '</small>' : ''); f.style.opacity = 1; clearTimeout(this.fbT); this.fbT = setTimeout(function () { f.style.opacity = 0; }, 2600); };
  G.addFeed = function (t, col) { this.feed.unshift({ t: t, c: col, at: performance.now() }); this.feed = this.feed.slice(0, 4); this.feedDirty = true; };
  G.hud = function (dt) {
    var w = this.world, el = this.el, self = this, q = w.q;
    // question card
    var showQ = q && !q.done && w.phase === 'ask';
    if (showQ && this.lastQ !== q) {
      this.lastQ = q; var it = q.item;
      el.ty.textContent = TYPE_TXT[q.type];
      el.tx.innerHTML = q.type === 'cat' ? '<bdi>«' + esc(it.text) + '»</bdi> من أي مجموعة؟' : '<bdi>' + esc(it.text) + '</bdi>';
      el.op.innerHTML = q.opts.map(function (o, i) { return '<span style="background:' + SQ.OPT_COLORS[i % 4] + '"><bdi>' + esc(o.label) + '</bdi></span>'; }).join('');
      el.hint.textContent = 'اذهب إلى المنارة التي تحمل الإجابة الصحيحة وقف داخلها';
      el.q.classList.remove('mini'); clearTimeout(this.miniT); this.miniT = setTimeout(function () { el.q.classList.add('mini'); }, 3500);   // v1.0: the card shrinks so the arena stays clear
    }
    var mySquadAnswered = this.humans.length && this.humans.every(function (h) { return w.squads[h.squad].answered; });
    el.q.style.opacity = showQ ? (mySquadAnswered ? 0.55 : 1) : 0;
    if (showQ && w.qTime) el.bar.style.transform = 'scaleX(' + Math.max(0, 1 - q.t / w.qTime) + ')'; else el.bar.style.transform = 'scaleX(1)';
    // scoreboard: right answers · tags per squad
    var tr = function (x) { return AFAL.i18n ? AFAL.i18n.t(x) : x; };
    var sc = w.squads.map(function (s) { return '<span style="background:' + s.color + '" data-noi18n><bdi>' + esc(tr(s.name)) + '</bdi> ' + N(s.card.correct) + ' ✔ · ' + N(s.card.tags) + ' 🎯</span>'; }).join('');
    if (sc !== this.scH) { this.scH = sc; el.score.innerHTML = sc; }
    if (this.mode === 'solo') { el.score.style.top = 'auto'; el.score.style.bottom = '12px'; } else el.score.style.top = '4px';
    if (this.mode === 'solo') el.score.style.display = this.r.W < 600 ? 'none' : '';
    // feed
    var now = performance.now(); this.feed = this.feed.filter(function (f) { return now - f.at < 5000; });
    var fh = this.feed.map(function (f) { return '<div style="border-right:4px solid ' + f.c + '">' + esc(f.t) + '</div>'; }).join('');
    if (fh !== this.feedH) { this.feedH = fh; el.feed.innerHTML = fh; }
    // storm tint
    var outStorm = w.storm && this.humans.some(function (h) { return h.alive && Math.hypot(h.x - w.cx, h.z - w.cz) > w.stormR; });
    el.storm.style.opacity = outStorm ? 1 : 0;
    // per view
    this.frameN = (this.frameN || 0) + 1;
    this.r.views.forEach(function (v, i) {
      var o = self.vui[i], e = v.ent; if (!e) return;
      var hp = Math.max(0, Math.round(e.hp)), am = e.ammo, jam = w.squads[e.squad].jamT > 0;
      if (o.hp !== hp) { o.hp = hp; o.me.querySelector('.hpn').textContent = N(hp); o.me.querySelector('.hp i').style.width = Math.min(100, hp / e.maxHp * 100) + '%'; }
      var amT = jam ? 'متعطّل' : N(am) + ' / ' + N(w.ammoMax); if (o.am !== amT) { o.am = amT; o.me.querySelector('.amn').textContent = amT; o.me.querySelector('.am').classList.toggle('low', am <= 3 || jam); }
      var onT = false; if (e.alive) w.ents.forEach(function (t) { if (t.alive && t.squad !== e.squad && Math.abs(angDiff(e.yaw, Math.atan2(t.x - e.x, t.z - e.z))) < 0.05 && Math.hypot(t.x - e.x, t.z - e.z) < 30) onT = true; });
      o.x.classList.toggle('on', onT); o.x.style.display = e.alive ? '' : 'none';
      o.out.style.display = e.alive ? 'none' : 'flex';
      if (!e.alive) o.out.innerHTML = '<div>تلوّنت!</div><div style="font-size:.6em">تعود بعد ' + N(Math.max(1, Math.ceil(e.outT))) + '</div>';
      // beacon markers at the screen edge when a beacon is off screen
      var opts = showQ && !w.squads[e.squad].answered ? q.opts : [];
      while (o.mk.length < opts.length) { var m = D().createElement('div'); m.className = 'sq-mk'; self.ui.appendChild(m); o.mk.push(m); }
      o.mk.forEach(function (m, j) {
        var op = opts[j]; if (!op) { m.style.display = 'none'; return; }
        var p = self.r.project(v, op.x, 4, op.z), r = v.rect;
        if (p.on) { m.style.display = 'none'; return; }
        m.style.display = ''; m.style.background = SQ.OPT_COLORS[j % 4]; m.textContent = op.label.length > 14 ? op.label.slice(0, 13) + '…' : op.label;
        m.style.left = Math.max(r[0] + 50, Math.min(r[0] + r[2] - 50, p.x)) + 'px'; m.style.top = Math.max(r[1] + 40, Math.min(r[1] + r[3] - 30, p.y)) + 'px';
      });
      if (self.frameN % (2 * self.r.views.length) === 2 * i) self.drawMap(o.map, e);
    });
  };
  G.drawMap = function (cv, me) {
    var w = this.world, M = w.M, c = cv.getContext('2d'), W = cv.width, H = cv.height, sx = W / M.size.x, sz = H / M.size.z;
    c.clearRect(0, 0, W, H);
    for (var z = 0; z < M.H; z++) for (var x = 0; x < M.W; x++) { var ch = M.cells[z * M.W + x]; if (ch === '#' || ch === 'c' || ch === 't') { c.fillStyle = ch === '#' ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.28)'; c.fillRect(x * 2 * sx, z * 2 * sz, 2 * sx + 0.5, 2 * sz + 0.5); } }
    var q = w.q; if (q && !q.done && w.phase === 'ask') q.opts.forEach(function (o, i) { c.fillStyle = SQ.OPT_COLORS[i % 4]; c.beginPath(); c.arc(o.x * sx, o.z * sz, 5, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); });
    if (w.storm) { c.strokeStyle = '#D07BFF'; c.lineWidth = 2; c.beginPath(); c.arc(w.cx * sx, w.cz * sz, w.stormR * sx, 0, 7); c.stroke(); }
    w.ents.forEach(function (e) {
      if (!e.alive) return; var friend = e.squad === me.squad;
      if (!friend && !SQ.clearLine(M, me.x, SQ.EYE, me.z, e.x, 1.4, e.z)) return;
      c.fillStyle = w.squads[e.squad].color; c.beginPath(); c.arc(e.x * sx, e.z * sz, e === me ? 4.5 : 3.2, 0, 7); c.fill();
      if (e === me) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(e.x * sx, e.z * sz); c.lineTo((e.x + Math.sin(e.yaw) * 5) * sx, (e.z + Math.cos(e.yaw) * 5) * sz); c.stroke(); }
    });
  };
  G.finish = function () {
    var w = this.world, self = this;
    if (this.mode === 'attract') { this.opts.onEnd && this.opts.onEnd({ attract: true }); return; }
    if (this.mode === 'solo') {
      var f = this.lanes[0], stars = f.stars(), won = f.state === 'won', round = f.isRound();
      var coins = round ? 0 : won ? 10 + stars * 5 + Math.floor(f.score / 100) + f.tags : Math.floor(f.done / 2);
      var rec = won && !round ? AFAL.economy.recordLevel('squad', this.L.n, stars, f.score) : null;
      if (rec && rec.firstClear) coins += 10;
      if (coins) AFAL.economy.addCoins(coins);
      var st = AFAL.save.data.stats; st.played++; st.sorted += f.correct + f.mistakes; st.correct += f.correct; st.seconds += Math.round(w.tick / 60); AFAL.save.write();
      this.opts.onEnd && this.opts.onEnd({ won: won, stars: stars, coins: coins, score: f.score, correct: f.correct, mistakes: f.mistakes, bestCombo: f.bestCombo, seconds: Math.round(w.tick / 60), list: this.mistakes, rec: rec, level: this.L, answers: f.answers, pct: f.pct(), total: f.total, timeUp: f.timeUp });
      return;
    }
    var rank = w.cards.map(function (c, i) { var s = w.squads[i]; var p = self.players.filter(function (pp) { return pp.color === s.color && pp.name === s.name; })[0] || { name: s.name, color: s.color, bot: s.human < 0 ? 1 : 0 }; return { i: i, p: p, won: false, done: c.correct, score: c.score, mistakes: c.mistakes, lost: false, t: c.finishTick }; });
    rank.sort(function (a, b) { return (b.done - a.done) || (b.score - a.score); }); rank[0].won = true;
    this.opts.onEnd && this.opts.onEnd({ local: true, rank: rank });
  };
  G.pause = function () { this.paused = true; AFAL.audio.music(false); this.input.keys = {}; this.input.fire = {}; };
  G.resume = function () { this.paused = false; this.last = performance.now(); if (!this.silent && !this.over && this.countdown <= 0) AFAL.audio.music(true, 112); };
  G.destroy = function () {
    this.dead = true; g.cancelAnimationFrame(this.raf);
    D().removeEventListener('keydown', this.onKey); D().removeEventListener('keyup', this.onKey); g.removeEventListener('resize', this.onResize); g.removeEventListener('blur', this.onBlur);
    if (this.onMove) { g.removeEventListener('pointermove', this.onMove); g.removeEventListener('pointerup', this.onUp); g.removeEventListener('pointercancel', this.onUp); D().removeEventListener('pointerlockchange', this.onLock); }
    if (D().pointerLockElement) try { D().exitPointerLock(); } catch (e) {}
    if (this.r) this.r.destroy();
    if (this.host.parentNode) this.host.parentNode.removeChild(this.host);
    var gm = D().getElementById('game'); if (gm) gm.classList.remove('sq-on');
    this.session.close(); if (!this.silent) AFAL.audio.music(false); this.over = true;
  };

  /* ---------- real thumbnails: the actual arena with bots, rendered once on a shared offscreen renderer ---------- */
  var thumbQ = [], thumbBusy = false, thumbHost = null;
  function snapshot(canvas, L, w, h) {
    var c = canvas.getContext('2d'); canvas.width = w; canvas.height = h;
    var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2A1F7A'); gr.addColorStop(1, '#161046'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    thumbQ.push({ canvas: canvas, L: L, w: w, h: h }); pump();
  }
  function pump() {
    if (thumbBusy || !thumbQ.length) return; thumbBusy = true;
    SQ.Assets.load().then(function () {
      var job = thumbQ.shift();
      try {
        if (!thumbHost) { thumbHost = D().createElement('div'); thumbHost.style.cssText = 'position:fixed;left:-9999px;top:0;width:480px;height:300px;pointer-events:none'; D().body.appendChild(thumbHost); }
        var L = job.L, su = SQ.soloSetup(L);
        var world = new SQ.World(L, { mode: 'attract', squads: [{ human: -1, bot: 3 }, { human: -1, bot: 3 }], size: Math.max(3, su.size), skill: 3, storm: su.storm, captain: su.captain });
        for (var i = 0; i < 60 * 7; i++) world.step();
        var r = new SQ.Renderer(thumbHost, world, { fixed: { width: job.w * 2, height: job.h * 2 }, keep: true });
        world.events.forEach(function (e) { if (e.type === 'splat' || e.type === 'question') r.onEvent(e); }); world.events = [];
        if (world.q && !world.q.done) r.showBeacons(world.q);
        r.setViews([null]); r.opts.camAngle = (L.n || 1) * 0.7;
        // a low, close camera behind one fighter makes a livelier picture than a map view
        var e = world.ents.filter(function (x) { return x.alive; })[0] || world.ents[0], cam = r.views[0].cam;
        r.frame(0.016);
        cam.position.set(e.x - Math.sin(e.yaw) * 4.5, 2.6, e.z - Math.cos(e.yaw) * 4.5); cam.lookAt(e.x + Math.sin(e.yaw) * 6, 1.2, e.z + Math.cos(e.yaw) * 6); r.render();
        job.canvas.getContext('2d').drawImage(r.cv, 0, 0, job.w, job.h);
        r.destroy();
      } catch (err) { console.error(err); }
      thumbBusy = false; setTimeout(pump, 30);
    }, function () { thumbBusy = false; });
  }

  var HOW_EN = 'Answer the question <b>inside the arena</b>: run to the <b>beacon</b> that carries the right answer and stand in it. A right answer <b>recharges your paint blaster</b> (+10), a wrong one jams it for a moment.<br>' +
    'Paint the other team to send them back to their base for a few seconds. Three right answers in a row bring a <b>supply crate</b>.<br>' +
    '<span class="small">Computer: click the arena, <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move, the mouse to aim, click to paint. Phone: left thumb moves, right side aims, the round button paints.</span>';
  var META = {
    tag: 'أجب لتشحن ألوانك، وتعاون مع فرقتك',
    doneLabel: 'الأسئلة', prLabel: 'تعب الفرقة', powers: ['', ''], noPowers: true, loseTitle: 'غلبت الفرقة الأخرى',
    how: function (L) {
      if (AFAL.i18n && AFAL.i18n.lang !== 'ar') return HOW_EN;
      return 'تُجيب عن السؤال <b>داخل الساحة</b>: اركض إلى <b>المنارة</b> التي تحمل الإجابة الصحيحة وقف داخلها. الإجابة الصحيحة <b>تشحن مدفع الألوان</b> (+10)، والخاطئة تعطّله لحظة.<br>' +
        'لوّن لاعبي الفرقة الأخرى فيعودوا إلى قاعدتهم ثوانيَ. ثلاث إجابات صحيحة متتالية تجلب <b>صندوق إمداد</b>.<br>' +
        '<span class="small">الحاسوب: انقر على الساحة، ثم <kbd dir="ltr">W</kbd> <kbd dir="ltr">A</kbd> <kbd dir="ltr">S</kbd> <kbd dir="ltr">D</kbd> للحركة، والفأرة للتصويب، والنقر للتلوين. الهاتف: الإبهام الأيسر للحركة، والجهة اليمنى للتصويب، والزر الدائري للتلوين.</span>';
    },
    preInfo: function (L) {
      try {
        var su = SQ.soloSetup(L), M = SQ.MAPS[L.world % SQ.MAPS.length], t = SQ.matchTimeFor(L, L.target);
        var html = '<div class="meta"><span>' + M.name + '</span><span>' + N(su.size) + ' ضد ' + N(su.size) + '</span><span>الوقت ' + AR.count(Math.round(t / 60), 'min') + '</span>' + (su.storm ? '<span>عاصفة الألوان</span>' : '') + (su.captain ? '<span>القائد</span>' : '') + '</div>';
        if (su.storm) html += '<div class="mods"><span class="mod"><b>عاصفة الألوان:</b> تضيق الساحة مع الوقت، ومن يبقَ خارج الدائرة يفقد درعه.</span></div>';
        return html;
      } catch (e) { return ''; }
    }
  };
  /* time default before the HUD is set up: a campaign level gets its own clock; an exam keeps the teacher's time (5 minutes if none) */
  function prepare(L) { if (!L.timeLimit) L.timeLimit = L.n ? SQ.matchTimeFor(L, L.target) : 300; return L; }
  SQ.Game = Game; SQ.KEYS = KEYS; SQ.META = META; SQ.snapshot = snapshot; SQ.prepare = prepare;
  SQ.SEAT_KEYS = function (i) { return 'الحركة والالتفات: ' + KEYS[i].labels + ' · التلوين تلقائي عند التصويب على لاعب'; };
})(window);
