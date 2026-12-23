/* AFAL ads: small ad slots OUTSIDE games only (Ahmed's rule: «المكان دا يكون من برا بس مش جوا اللعبة»).
   Places: 'teacher' (bottom of teacher pages) and 'games' (games list). Nothing is ever placed inside a game.
   Off by default (config.js ads.enabled = false): the slot stays hidden, or shows an empty "مساحة إعلانية"
   box when ads.showPlaceholder is true. When enabled with an AdSense client id, ads are requested
   non-personalised, and every ad request is tagged for child treatment (data-tag-for-age-treatment="1",
   Google AdSense Help answer 3248194). The whole site should ALSO be tagged as child-directed
   (see docs/DEPLOY.md), because the site is visited by children. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL, doc = g.document;
  var PLACES = { teacher: 1, games: 1 };
  var FORBIDDEN = '#game, .ingame, [data-noads], canvas';   // any container inside these never gets an ad
  var scriptLoaded = false;
  function cfg() { return (g.AFAL_CONFIG && g.AFAL_CONFIG.ads) || {}; }
  function allowedHost(el) { return !!el && !(el.closest && el.closest(FORBIDDEN)); }
  function loadScript(client) {
    if (scriptLoaded) return; scriptLoaded = true;
    g.adsbygoogle = g.adsbygoogle || [];
    g.adsbygoogle.requestNonPersonalizedAds = 1;   // never personalised
    var s = doc.createElement('script'); s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    doc.head.appendChild(s);
  }
  function mount(el, place) {
    if (!PLACES[place] || !allowedHost(el) || el.getAttribute('data-ad-mounted')) return false;
    var c = cfg(), slot = c.slots && c.slots[place];
    el.className += ' adslot adslot-' + place; el.setAttribute('data-ad-mounted', '1'); el.setAttribute('aria-label', 'مساحة إعلانية');
    if (c.enabled && c.client && slot) {
      loadScript(c.client);
      el.innerHTML = '<span class="adtag">إعلان</span><ins class="adsbygoogle" style="display:block" data-ad-client="' + c.client.replace(/[^\w-]/g, '') + '" data-ad-slot="' + String(slot).replace(/\D/g, '') + '" data-ad-format="horizontal" data-full-width-responsive="true" data-tag-for-age-treatment="1"></ins>';
      try { (g.adsbygoogle = g.adsbygoogle || []).push({}); } catch (e) {}
      el.hidden = false; return true;
    }
    if (c.showPlaceholder) { el.innerHTML = '<span class="adph">مساحة إعلانية</span>'; el.hidden = false; return true; }
    el.hidden = true; return false;
  }
  function mountAll(root) { (root || doc).querySelectorAll('[data-ad]').forEach(function (el) { mount(el, el.getAttribute('data-ad')); }); }
  /* safety net: while a game screen is on, every ad node is hidden (and removed if someone put one inside a game) */
  function guard() {
    var nodes = doc.querySelectorAll('.adslot, ins.adsbygoogle, [data-ad]');
    var gameOn = !!doc.querySelector('#game.on');
    nodes.forEach(function (n) {
      if (!allowedHost(n)) { n.remove(); return; }
      if (gameOn) n.setAttribute('data-ad-paused', '1'); else n.removeAttribute('data-ad-paused');
    });
  }
  AFAL.ads = { mount: mount, mountAll: mountAll, guard: guard, PLACES: PLACES, FORBIDDEN: FORBIDDEN };
})(window);
