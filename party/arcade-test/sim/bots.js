/* The pretend guests: 11 players with drawn faces who vote, tap and hit on their own. */
(function () {
  'use strict';
  var FB = window.FAKEFB;
  var NAMES = ['נועה', 'יונתן', 'מאיה', 'עומר', 'שיר', 'גיל', 'תמר', 'רון', 'דנה', 'איתי', 'ליה'];
  /* ?bots=N plays with N pretend guests (up to 40) */
  var MORE = ['אורי', 'הילה', 'עידו', 'קרן', 'יואב', 'ענבל', 'אלון', 'רותם', 'נגה', 'בן', 'טל', 'שני', 'עמית', 'הדר', 'ליאור', 'מיכל', 'דור', 'יעל', 'אביב', 'רז', 'שקד', 'אלה', 'גיא', 'נטע', 'אופיר', 'סהר', 'תומר', 'עדי', 'שחר'];
  var WANT = Math.min(40, +((location.search.match(/[?&]bots=(\d+)/) || [])[1] || 11));
  NAMES = NAMES.concat(MORE).slice(0, Math.max(1, WANT));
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
  window.SIM_ME = { id: 'asaf', name: 'אסף', group: 'bezalel', head: 'data:image/png;base64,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' };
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
  var latest = null; FB.listen('game', function (g) { latest = g; });
  FB.listen('game', function (g) {
    if (!g || !g.phase) return;
    var ph = g.phase, id = ph + '|' + (g.mqid || g.qid || g.wid || g.hid || g.did || g.jid || g.fid || g.eid || g.lid || g.bid || (g.bout && g.bout.id) || '');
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
    else if (ph === 'space_fly' || ph === 'space_dodge') {
      var sq = 0, jv = {};
      loops.push(setInterval(function () { sq++; each(function (b) { if (Math.random() < 0.35) jv[b.id] = [Math.round((Math.random() * 2 - 1) * 4) / 4, Math.round((Math.random() * 2 - 1) * 4) / 4]; FB.put('joy/' + g.jid + '/' + b.id, (jv[b.id] || [0, 0]).concat([sq])); }); }, 1200));
    }
    else if (ph === 'son_escape') {
      var ec = {}, need = g.need || 25;
      each(function (b) {
        (function tick() {
          var gg = latest || g; if (!gg || gg.eid !== g.eid || gg.phase !== 'son_escape') return;
          if ((ec[b.id] || 0) < need) {
            if (!gg.look) { ec[b.id] = (ec[b.id] || 0) + 1; FB.put('esc/' + g.eid + '/' + b.id, ec[b.id]); }
            else if (Math.random() < 0.1 && ec[b.id]) { ec[b.id] = 0; FB.put('esc/' + g.eid + '/' + b.id, 0); }
          }
          later(400 + Math.random() * 500, tick);
        })();
      });
    }
    else if (ph === 'son_lock') {
      var own = g.own || {};
      loops.push(setInterval(function () { var nr = (latest || g).near || {}; each(function (b) { var o = arr(own[b.id]), v = nr[b.id]; if (!o.length) return; if (v && +v[0] === 0 ? Math.random() < 0.5 : Math.random() < 0.03) FB.put('door/' + g.lid + '/' + b.id, [v && +v[0] === 0 ? +v[1] : rnd(o), Date.now()]); }); }, 700));
    }
    else if (ph === 'son_bridge') {
      var bsq = {};
      loops.push(setInterval(function () {
        each(function (b) {
          if (Math.random() > 0.33) return;
          var all = FB.getAt('brg/' + g.bid) || {}, mine = all[b.id]; if (!mine) return;
          var ctl = arr(mine.c), k = Math.floor(Math.random() * 4), v = 1, two = false;
          Object.keys(all).forEach(function (q) { var o = all[q]; if (o && o.to === b.id && Math.random() < 0.6) { ctl.forEach(function (c, i) { if (o.w && o.w.indexOf(c.n) >= 0) { k = i; var m = /ל-(\d)/.exec(o.w); v = m ? +m[1] : /לכבות/.test(o.w) ? 0 : 1; two = /פעמיים/.test(o.w); } }); } });
          bsq[b.id] = (bsq[b.id] || 0) + 1; FB.put('brp/' + g.bid + '/' + b.id, [k, bsq[b.id], v]);
          if (two) { var id = b.id; later(300, function () { bsq[id]++; FB.put('brp/' + g.bid + '/' + id, [k, bsq[id], 1]); }); }
        });
      }, 1000));
    }
    else if (ph === 'space_final') {
      var hd = {};
      each(function (b) { later(1000 + Math.random() * 6000, function () { hd[b.id] = 1; FB.put('hold/' + g.fid + '/' + b.id, Date.now()); }); });
      loops.push(setInterval(function () { each(function (b) { if (hd[b.id]) FB.put('hold/' + g.fid + '/' + b.id, Date.now()); }); }, 2000));
    }
  });
})();
