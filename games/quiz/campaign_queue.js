/* Question games on the levels map (حصن الرموز، كرة المحرّكات): a map level has generator segments (target + gen),
   while the question screen needs a fixed list. This turns a map level into fixed queues once, before the game starts:
   a short round (about 8 to 12 questions, longer in later worlds), no repeats, and no "does not belong" items
   (a question needs one right answer). Exams and teacher sets already have queues and are left as they are. */
(function (g) {
  'use strict';
  var AFAL = g.AFAL;
  AFAL.questions.fillCampaignQueues = function (L) {
    if (!L || !L.segments || L.segments.every(function (s) { return s.queue; })) return L;
    var rng = new AFAL.RNG(((L.seed || 7) ^ 0x5bd1e995) >>> 0), cap = Math.min(12, 8 + Math.floor((L.n || 0) / 150));
    var total = L.segments.reduce(function (a, s) { return a + (s.queue ? s.queue.length : s.target); }, 0) || 1, seen = [];
    L.segments.forEach(function (s) {
      if (s.queue) return;
      var want = Math.max(2, Math.round(s.target / total * cap)), q = [], tries = 0;
      while (q.length < want && tries++ < want * 10) {
        var it = s.gen(s, rng, seen);
        if (!it || it.key == null) continue;                                           // no intruders in a question round
        if (s.type === 'cat' && !s.bins.some(function (b) { return b.key === it.key; })) continue;
        if (seen.indexOf(it.text) >= 0) continue;
        seen.push(it.text); q.push(it);
      }
      s.queue = q; s.qi = 0; s.target = q.length;
    });
    L.target = L.segments.reduce(function (a, s) { return a + s.queue.length; }, 0);
    return L;
  };
})(window);
