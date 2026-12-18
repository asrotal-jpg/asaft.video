/* The rehearsal on the real server, in its own /test corner: pretend guests with real faces vote, tap and hit
   on their own, from this page. Real people (Asaf, his dad) join from their phones through ?test. */
(function () {
  'use strict';
  var BASE = 'https://asaf-party-game-default-rtdb.europe-west1.firebasedatabase.app/test';
  /* ?fam rehearses the family evening: its own /fam corner under /test, four relatives and Asaf, stories instead of secrets */
  var FAM = /[?&]fam/.test(location.search);
  var db = SFDB(BASE + (FAM ? '/fam' : ''), { mux: true });
  var FKEY = 'SECRET-FIGHTER-ASAF-2026';
  function famScramble(t) { var u = new TextEncoder().encode(t), o = ''; for (var i = 0; i < u.length; i++) o += String.fromCharCode(u[i] ^ FKEY.charCodeAt(i % FKEY.length)); return btoa(o); }
  var FST = ['כשאסף היה בן 5 הוא צבע את החתול בטוש ירוק', 'אסף פחד מהשואב אבק עד כיתה ב', 'בגן אסף הכריז שהוא יתחתן עם הגננת',
    'אסף ביים סרט ראשון עם מצלמה של סבא, בגיל 9', 'אסף אכל רק פסטה לבנה שנה שלמה', 'אסף נרדם בתוך ארון בזמן מחבואים ומצאו אותו אחרי שעתיים',
    'אסף מכר לשכנים אבנים צבועות בשקל', 'אסף בכה בסוף מלך האריות שלוש פעמים ברצף'];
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
  var FACES = window.LIVE_FACES && window.LIVE_FACES.length ? window.LIVE_FACES :
    ['נועה', 'יונתן', 'מאיה', 'עומר', 'שיר', 'גיל', 'תמר', 'רון'].map(function (n, i) { return { name: n, head: face(i) }; });
  var bots = /[?&]nobots/.test(location.search) ? [] : FACES.map(function (f, i) { return { id: 'bot' + i, name: f.name, head: f.head, group: i % 2 ? 'home' : 'bezalel' }; });
  if (FAM && bots.length) { bots = bots.slice(0, 4).map(function (b, i) { b.group = 'bezalel'; b.stories = [famScramble(FST[i * 2]), famScramble(FST[i * 2 + 1])]; return b; }); bots.push({ id: 'botasaf', name: 'אסף טל', head: FACES[4 % FACES.length].head, group: 'bezalel' }); }
  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function arr(v) { return v == null ? [] : Array.isArray(v) ? v : typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : [v]; }
  function later(ms, f) { setTimeout(f, ms); }
  function put(p, v) { return db.put(p, v).catch(function (e) { console.warn('bot put', p, e); }); }
  function each(f) { bots.forEach(function (b, i) { f(b, i); }); }
  var running = false, seen = {}, loops = [];
  function stopLoops() { loops.forEach(clearInterval); loops = []; }

  function enroll() {
    db.get('players').then(function (ps) { Object.keys(ps || {}).forEach(function (id) { if (ps[id] && ps[id].bot && !bots.some(function (b) { return b.id === id; })) db.del('players/' + id).catch(function () {}); }); }).catch(function () {});
    return Promise.all(bots.map(function (b) { return put('players/' + b.id, Object.assign({ name: b.name, group: b.group, head: b.head, ts: Date.now(), v: 2, bot: 1 }, b.stories ? { stories: b.stories } : {})); }));
  }
  function start() {
    if (running) return; running = true;
    each(function (b, i) { later(1200 + i * 900, function () { put('present/' + b.id, Date.now()); }); });
    setInterval(function () { each(function (b) { put('present/' + b.id, Date.now()); }); }, 60000);
    db.listen('game', function (g) {
      if (!g || !g.phase) return;
      var ph = g.phase, id = ph + '|' + (g.mqid || g.qid || g.wid || g.hid || g.did || g.jid || g.fid || (g.bout && g.bout.id) || '');
      if (seen[id]) return; seen[id] = 1; stopLoops();
      var dur = Math.max(2000, (g.ends || 0) - (g.at || 0) - 1500);
      if (ph === 'menu') each(function (b) { later(800 + Math.random() * dur * 0.7, function () { var ok = arr(g.games).filter(function (x) { return !x.off; }); var pk = (location.search.match(/[?&]pick=(\w+)/) || [])[1], pko = ok.filter(function (x) { return x.k === pk; }); if (pko.length) ok = pko; if (ok.length) put('votes/' + g.mqid + '/' + b.id, rnd(ok).k); }); });
      else if (ph === 'vote' || ph === 'fvote') each(function (b) {
        if (ph === 'fvote' && (g.teams || {})[b.id] !== g.fin) return;
        later(1000 + Math.random() * dur * 0.8, function () {
          var f = arr(g.faces).filter(function (p) { return p !== b.id; }), pick = [];
          while (pick.length < (g.n || 1) && f.length) pick.push(f.splice(Math.floor(Math.random() * f.length), 1)[0]);
          put('votes/' + g.qid + '/' + b.id, pick);
        });
      });
      else if (ph === 'sumo_go') {
        var bo = g.bout || {}, side = arr(bo.A).concat(arr(bo.B)), cnt = {};
        loops.push(setInterval(function () { each(function (b) { if (side.indexOf(b.id) < 0) return; cnt[b.id] = (cnt[b.id] || 0) + 1 + Math.floor(Math.random() * 3); put('taps/' + bo.id + '/' + b.id, cnt[b.id]); }); }, 400));
      }
      else if (ph === 'whack_go') {
        var t0 = Date.now() + (g.lead || 0), sched = arr(g.sched).map(arr), faces = arr(g.faces), rec = {};
        loops.push(setInterval(function () {
          var e = Date.now() - t0; if (e < 0) return;
          var act = sched.filter(function (o) { return o[2] <= e && o[2] + o[3] > e; }); if (!act.length) return;
          var b = rnd(bots), tg = faces[rnd(act)[1]]; if (!tg || tg === b.id || Math.random() < 0.5) return;
          var r = rec[b.id] || (rec[b.id] = { p: 0, h: {} }), tm = g.teams || {};
          r.p += tg === g.host ? 50 : tm[b.id] && tm[b.id] === tm[tg] ? -20 : 10; r.h[tg] = (r.h[tg] || 0) + 1;
          put('whack/' + g.wid + '/' + b.id, r);
        }, 300));
      }
      else if (ph === 'half_go') each(function (b) { later(1500 + Math.random() * dur * 0.8, function () { put('votes/' + g.hid + '/' + b.id, { l: rnd(arr(g.L)), r: rnd(arr(g.R)) }); }); });
      else if (ph === 'drink_go') each(function (b) { later(800 + Math.random() * dur * 0.8, function () { var f = arr(g.faces).filter(function (p) { return p !== b.id; }); put('votes/' + g.did + '/' + b.id, rnd(f)); }); });
      else if (ph === 'space_fly' || ph === 'space_dodge') {
        var sq = 0, jv = {};
        loops.push(setInterval(function () { sq++; each(function (b) { if (Math.random() < 0.35) jv[b.id] = [Math.round((Math.random() * 2 - 1) * 4) / 4, Math.round((Math.random() * 2 - 1) * 4) / 4]; put('joy/' + g.jid + '/' + b.id, (jv[b.id] || [0, 0]).concat([sq])); }); }, 1200));
      }
      else if (ph === 'space_final') {
        var hd = {};
        each(function (b) { later(1000 + Math.random() * 6000, function () { hd[b.id] = 1; put('hold/' + g.fid + '/' + b.id, Date.now()); }); });
        loops.push(setInterval(function () { each(function (b) { if (hd[b.id]) put('hold/' + g.fid + '/' + b.id, Date.now()); }); }, 2000));
      }
    });
  }

  /* opening the real players' test secrets: the key is given to this page by hand, never stored on the site */
  var unb64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  function read(privB64) {
    return crypto.subtle.importKey('pkcs8', unb64(privB64), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']).then(function (pk) {
      return db.get('players').then(function (ps) {
        var ids = Object.keys(ps || {}).filter(function (id) { return !ps[id].bot; });
        return Promise.all(ids.map(function (id) {
          return Promise.all(arr(ps[id].secrets).map(function (s) {
            return crypto.subtle.decrypt({ name: 'RSA-OAEP' }, pk, unb64(s.k)).then(function (raw) {
              return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
            }).then(function (ak) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) }, ak, unb64(s.c)); })
              .then(function (b) { return new TextDecoder().decode(b); }, function () { return null; });
          })).then(function (sec) { return { id: id, name: ps[id].name, secrets: sec }; });
        }));
      });
    });
  }
  function setContent(c) { localStorage.setItem('sft_content', JSON.stringify(c)); }
  /* a fresh rehearsal: the game state goes, the sign-ups stay */
  function resetGame() { return Promise.all(['game', 'votes', 'taps', 'whack', 'present', 'host', 'roster', 'score'].map(function (p) { return db.del(p).catch(function () {}); })); }
  function resetAll() { return db.del('').catch(function () {}); }
  window.LIVE = { db: db, base: BASE, bots: bots, enroll: enroll, start: start, read: read, setContent: setContent, resetGame: resetGame, resetAll: resetAll };
})();
