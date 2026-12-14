/* The pretend guests: 11 players with drawn faces who vote, tap and hit on their own. */
(function () {
  'use strict';
  var FB = window.FAKEFB;
  var NAMES = ['נועה', 'יונתן', 'מאיה', 'עומר', 'שיר', 'גיל', 'תמר', 'רון', 'דנה', 'איתי', 'ליה'];
  var SKIN = ['#F1C7A0', '#E0A877', '#C68A5A', '#8D5A3B', '#F5D6BA', '#B07548'];
  var HAIR = ['#2B1A10', '#5A3A1E', '#C9A04A', '#111111', '#8A2E1E', '#6B6B6B', '#D96FA5'];
  function face(i) {
    var c = document.createElement('canvas'); c.width = 40; c.height = 50; var x = c.getContext('2d');
    var sk = SKIN[i % SKIN.length], hr = HAIR[(i * 3) % HAIR.length];
    function ell(cx, cy, rx, ry, col) { x.fillStyle = col; for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry))); x.fillRect(cx - w, cy + y, w * 2, 1); } }
    ell(20, 24, 15, 19, '#000'); ell(20, 24, 14, 18, sk);
    x.fillStyle = hr; x.fillRect(6, 4, 28, 9 + (i % 3) * 3); if (i % 2) { x.fillRect(5, 8, 5, 24); x.fillRect(30, 8, 5, 24); }
    x.fillStyle = '#000'; x.fillRect(13, 24, 3, 4); x.fillRect(24, 24, 3, 4);
    x.fillStyle = '#7A2A2A'; x.fillRect(16, 35 + (i % 2), 8, 2);
    return c.toDataURL('image/png');
  }
  var bots = NAMES.map(function (n, i) { return { id: 'bot' + i, name: n + ' (בוט)', group: i % 2 ? 'home' : 'bezalel' }; });
  window.SIM_ME = { id: 'asaf', name: 'אסף', group: 'bezalel', head: face(99) };
  var roster = {};
  bots.forEach(function (b, i) { FB.setAt('players/' + b.id, { name: b.name, group: b.group, head: face(i), ts: 1, v: 2 }); roster[b.id] = b.name; });
  FB.setAt('players/asaf', { name: 'אסף', group: 'bezalel', head: SIM_ME.head, ts: 1, v: 2 });
  roster.asaf = 'אסף'; FB.setAt('roster', roster);
  /* secrets for the test, nothing real */
  var T1 = ['פעם הגעתי לחתונה הלא נכונה ונשארתי לרקוד', 'אני יודע/ת לדקלם את כל הפרק הראשון של הארי פוטר', 'ישנתי לילה שלם בשדה תעופה בטעות', 'נבחרתי למלכת/מלך הנשף בכיתה ו',
    'שברתי את הטלוויזיה של ההורים ואף אחד לא יודע', 'הייתי ניצב/ת בפרסומת של חומוס', 'אכלתי פעם 40 פלאפל בשבוע אחד', 'נתקעתי במעלית עם שר', 'אני מפחד/ת מברווזים',
    'ניצחתי בתחרות ריקוד במלון באילת', 'כתבתי שיר שהגיע לרדיו'];
  var r1 = [], r2 = [], r3 = [], everyone = bots.map(function (b) { return b.id; }).concat(['asaf']);
  T1.forEach(function (t, i) { r1.push({ id: 't1_' + i, text: t, owner: everyone[i % everyone.length] }); });
  r2.push({ id: 't2_0', text: 'פעם טסתי לאילת רק בשביל שווארמה, ובאותו יום גם נפלתי לבריכה עם הבגדים', owners: ['bot1', 'bot4'], src: ['m0a', 'm0b'] });
  r2.push({ id: 't2_1', text: 'אני אוסף/ת מגנטים של מקררים, ופעם התקשרתי בטעות לבוס בשלוש בלילה', owners: ['asaf', 'bot6'], src: ['m1a', 'm1b'] });
  r2.push({ id: 't2_2', text: 'למדתי לנגן בחליל צד ביוטיוב, ופעם נכנסתי לאוטו של מישהו אחר', owners: ['bot2', 'bot9'], src: ['m2a', 'm2b'] });
  r2.push({ id: 't2_x', text: 'הסיפור הזה משתמש בסוד שכבר עלה, ולכן לא אמור להופיע לעולם', owners: ['bot0', 'bot3'], src: ['t1_0', 'mx'] });
  ['יש לי קעקוע שאף אחד לא ראה', 'פעם נפלתי על הבמה בהופעה', 'הכרתי את בן/בת הזוג בתור לקופת חולים'].forEach(function (t, i) { r3.push({ id: 't3_' + i, text: t, owner: bots[i + 3].id }); });
  window.SF_CONTENT = { r1: r1, r2: r2, r3: r3, couples: [] };
  window.SF_CONFIG = { voteSecs: 20, mixSecs: 30, finalSecs: 20 };

  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function arr(v) { return v == null ? [] : Array.isArray(v) ? v : typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : [v]; }
  function later(ms, f) { setTimeout(f, ms); }
  var seen = {}, loops = [];
  function stopLoops() { loops.forEach(clearInterval); loops = []; }
  function each(f) { bots.forEach(function (b, i) { f(b, i); }); }
  setInterval(function () { each(function (b) { FB.put('present/' + b.id, Date.now()); }); }, 60000);
  each(function (b, i) { later(1500 + i * 700, function () { FB.put('present/' + b.id, Date.now()); }); });
  FB.listen('game', function (g) {
    if (!g || !g.phase) return;
    var ph = g.phase, id = ph + '|' + (g.mqid || g.qid || g.wid || g.hid || g.did || (g.bout && g.bout.id) || '');
    if (seen[id]) return; seen[id] = 1; stopLoops();
    var dur = Math.max(2000, (g.ends || 0) - (g.at || 0) - 1500);
    if (ph === 'menu') each(function (b) { later(800 + Math.random() * dur * 0.7, function () { var ok = arr(g.games).filter(function (x) { return !x.off; }); if (ok.length) FB.put('votes/' + g.mqid + '/' + b.id, rnd(ok).k); }); });
    else if (ph === 'vote' || (ph === 'fvote')) each(function (b) {
      if (ph === 'fvote' && (g.teams || {})[b.id] !== g.fin) return;
      later(1000 + Math.random() * dur * 0.8, function () {
        var f = arr(g.faces).filter(function (p) { return p !== b.id; }), pick = [];
        while (pick.length < (g.n || 1) && f.length) pick.push(f.splice(Math.floor(Math.random() * f.length), 1)[0]);
        FB.put('votes/' + g.qid + '/' + b.id, pick);
      });
    });
    else if (ph === 'sumo_go') {
      var bo = g.bout || {}, side = arr(bo.A).concat(arr(bo.B)), cnt = {};
      loops.push(setInterval(function () { each(function (b) { if (side.indexOf(b.id) < 0) return; cnt[b.id] = (cnt[b.id] || 0) + 1 + Math.floor(Math.random() * 3); FB.put('taps/' + bo.id + '/' + b.id, cnt[b.id]); }); }, 300));
    }
    else if (ph === 'whack_go') {
      var t0 = Date.now() + (g.lead || 0), sched = arr(g.sched).map(arr), faces = arr(g.faces), rec = {};
      loops.push(setInterval(function () {
        var e = Date.now() - t0; if (e < 0) return;
        var act = sched.filter(function (o) { return o[2] <= e && o[2] + o[3] > e; }); if (!act.length) return;
        var b = rnd(bots), tg = faces[rnd(act)[1]]; if (!tg || tg === b.id || Math.random() < 0.5) return;
        var r = rec[b.id] || (rec[b.id] = { p: 0, h: {} }), tm = g.teams || {};
        r.p += tg === g.host ? 50 : tm[b.id] && tm[b.id] === tm[tg] ? -20 : 10; r.h[tg] = (r.h[tg] || 0) + 1;
        FB.put('whack/' + g.wid + '/' + b.id, r);
      }, 250));
    }
    else if (ph === 'half_go') each(function (b) { later(1500 + Math.random() * dur * 0.8, function () { FB.put('votes/' + g.hid + '/' + b.id, { l: rnd(arr(g.L)), r: rnd(arr(g.R)) }); }); });
    else if (ph === 'drink_go') each(function (b) { later(800 + Math.random() * dur * 0.8, function () { var f = arr(g.faces).filter(function (p) { return p !== b.id; }); FB.put('votes/' + g.did + '/' + b.id, rnd(f)); }); });
  });
})();
