/* SECRET FIGHTER · the phone at the party: check in, vote with the team, see the result.
   With ?boss it is Asaf's remote: "next" for the TV, and his own guess in the final. */
(function () {
  'use strict';
  var J = window.SFJ; if (!J || !window.SFDB) return;
  var Q = J.Q, BOSS = Q.has('boss'), db = SFDB(J.DB);
  var $ = function (id) { return document.getElementById(id); };
  var me = J.me, store = J.store;
  var TC = { red: '#FF2E4D', blue: '#29ADFF', green: '#1FD15A', yellow: '#FFD23F' };
  var TD = { red: '#B3122E', blue: '#1A6FB0', green: '#0E8A35', yellow: '#C49A00' };
  var TNAME = { red: 'האדומים', blue: 'הכחולים', green: 'הירוקים', yellow: 'הצהובים' };
  var G = null, on = false, joined = false, last = '', heads = {}, headP = {};
  var votes = {}, mine = [], vSub = null, vQid = null, tick = null, locked = false, bossPick = null, nextAt = 0;
  var view = $('game');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toArr(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.filter(function (x) { return x != null; });
    if (typeof v === 'object') return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; });
    return [v];
  }
  function api(method, path, data) {
    var o = { method: method };
    if (data !== undefined) { o.headers = { 'Content-Type': 'application/json' }; o.body = JSON.stringify(data); }
    return fetch(J.DB + '/' + path + '.json', o).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function active(g) { return !!(g && g.phase && g.at && Date.now() - g.at < 12 * 3600e3); }
  function team() { return G && G.teams ? G.teams[me.id] : null; }
  function nameOf(p) { return (G && G.names && G.names[p]) || '?'; }
  function first(n) { return String(n || '').trim().split(/\s+/)[0]; }
  /* the family evening (?fam): stories about Asaf instead of secrets, only Asaf gets hit, no drinking words */
  var FT = [
    [/צדקתם\? הקבוצה מרביצה לסוד\./g, 'צדקתם? הקבוצה מקבלת נקודות.'],
    [/סבב 1: של מי הסוד\?/g, 'מי סיפר על אסף?'],
    [/על המסך יופיע סוד\. בוחרים בטלפון של מי הוא\./g, 'על המסך יופיע סיפור על אסף. בוחרים בטלפון מי סיפר אותו.'],
    [/מי שצודק כשהשני טועה מרביץ\. שתי מכות וזה נגמר\./g, 'צדקתם ואסף טעה? אסף חוטף. אסף צדק ואתם לא? יורד לכם לב. פעמיים וזה נגמר.'],
    [/של מי הסוד\? בחרו פרצוף/g, 'מי סיפר? בחרו פרצוף'], [/הגמר! של מי הסוד\?/g, 'הגמר! מי סיפר?'], [/של מי הסוד\? הניחוש שלך/g, 'מי סיפר? הניחוש שלך'],
    [/תצביעו כרגיל, שלא יחשדו\./g, 'תצביעו כרגיל, שלא יחשדו.'],
    [/הכה את הפרצוף!/g, 'הכה את אסף!'],
    [/פרצופים קופצים מהארגזים, בטלפון ובמסך\. מכים עם האצבע, 45 שניות\./g, 'רק אסף קופץ מהארגזים, בטלפון ובמסך. מכים בו עם האצבע, 45 שניות.'],
    [/<p>פרצוף מקבוצה אחרת <bdi dir="ltr">\+10<\/bdi><br>חבר\/ה לקבוצה <bdi dir="ltr">−20<\/bdi><br>אסף <bdi dir="ltr">\+50<\/bdi><\/p>/g, '<p>כל מכה באסף <bdi dir="ltr">+50</bdi></p>'],
    [/פרצוף מקבוצה אחרת <bdi dir="ltr">\+10<\/bdi> · חבר\/ה לקבוצה <bdi dir="ltr">−20<\/bdi> · אסף <bdi dir="ltr">\+50<\/bdi>/g, 'כל מכה באסף <bdi dir="ltr">+50</bdi>'],
    [/מי שנבחר\/ה הכי הרבה שותה, ומי/g, 'מי'],
    [/סופרים כוסות…/g, 'סופרים קולות…'], [/🍹 זה את\/ה! לגימה!/g, '👑 זה את/ה!'], [/ שותים!/g, ' נבחרו!'], [/ שותה!/g, ' נבחר/ה!'],
    [/(^|[^א-ת])(ו|ש|ל|מ|ב)?(ה)?סוד(ות)?(?![א-ת])/g, function (m, pre, a, h, pl) { return pre + (a || '') + (h || '') + 'סיפור' + (pl ? 'ים' : ''); }]
  ];
  FT.push([/🤫 סיפור זה סיפור/g, '🤫 ששש']);
  function famText(s) { FT.forEach(function (f) { s = s.replace(f[0], f[1]); }); return s; }
  function html(s) { view.innerHTML = J.FAM ? famText(s) : s; fillHeads(); }
  function badge(t, big) { return t ? '<div class="tbadge' + (big ? ' big' : '') + '" style="background:' + TC[t] + ';box-shadow:inset 0 -5px 0 ' + TD[t] + ',0 5px 0 #000">' + TNAME[t] + '</div>' : ''; }
  function look() { return '<p class="look">👀 תסתכלו על הטלוויזיה</p>'; }
  var lastSound = '';
  function sfx(key, fn) { if (key === lastSound) return; lastSound = key; if (window.SFAUDIO) fn(window.SFAUDIO); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  /* ---------- heads, fetched once and kept on the phone ---------- */
  function getHead(p) {
    if (heads[p]) return Promise.resolve(heads[p]);
    if (p === me.id && me.head) return Promise.resolve(heads[p] = me.head);
    var c = store.get('h_' + p); if (c) return Promise.resolve(heads[p] = c);
    if (!headP[p]) headP[p] = api('GET', 'players/' + p + '/head').then(function (h) {
      if (h) { heads[p] = h; store.set('h_' + p, h); } return h;
    }).catch(function () { delete headP[p]; return null; });
    return headP[p];
  }
  function fillHeads() {
    view.querySelectorAll('img[data-h]').forEach(function (im) {
      getHead(im.getAttribute('data-h')).then(function (h) { if (h) im.src = h; });
    });
  }
  function prefetch() { if (G && G.names) Object.keys(G.names).forEach(getHead); }

  /* ---------- keep the screen on while playing ---------- */
  var wl = null;
  function keepAwake() {
    try { if (navigator.wakeLock && !wl && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { wl = l; l.addEventListener('release', function () { wl = null; }); }).catch(function () {}); } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (on) keepAwake(); });
  document.addEventListener('click', function () { if (on) keepAwake(); });

  /* ---------- joining at the party ---------- */
  window.SFPLAY = { active: function () { return on; }, joinNew: joinNew, checkIn: checkIn };
  var midSignup = ['s-name', 's-selfie', 's-place', 's-preview', 's-secrets'];
  function current() { var s = document.querySelector('.screen.on'); return s ? s.id : ''; }
  function start() {
    if (window.SFAUDIO) SFAUDIO.allowMusic(false);   /* the TV plays the music tonight */
    if (midSignup.indexOf(current()) >= 0) return;
    if (J.FAM && J.Q.has('redo')) { J.show('s-name'); return; }
    if (store.get('done') === '1' && me.head) {
      api('GET', 'players/' + me.id + '/name').then(function (n) { if (n) checkIn(); else J.show('s-party'); }).catch(function () { checkIn(); });
    } else J.show('s-party');
  }
  function checkIn() {
    joined = true; last = '';
    api('PUT', 'present/' + me.id, Date.now()).catch(function () { setTimeout(checkIn, 3000); });
    if (BOSS) api('PUT', 'host/pid', me.id).catch(function () {});
    J.show('s-game'); render(); keepAwake(); leaveBtn();
  }
  function joinNew() {
    var rec = { name: me.name, group: me.group, head: me.head, secrets: [], ts: Date.now(), v: 2, late: 1 };
    if (me.raw) rec.raw = me.raw;
    api('PUT', 'players/' + me.id, rec).then(function () {
      store.set('name', me.name); store.set('group', me.group); store.set('done', '1'); checkIn();
    }).catch(function () { J.modal('משהו לא עבד', 'בדקו את החיבור לאינטרנט ונסו שוב.'); });
  }
  $('pClaim').addEventListener('click', function () { J.show('s-claim'); loadRoster(); });
  $('pNew').addEventListener('click', function () { J.show('s-name'); });
  $('cNew').addEventListener('click', function () { J.show('s-name'); });
  var roster = {}, pres = {}, pick = null;
  function loadRoster() {
    $('cList').innerHTML = '<p class="small">טוענים את הרשימה…</p>';
    Promise.all([api('GET', 'roster'), api('GET', 'present')]).then(function (r) {
      roster = r[0] || {}; pres = r[1] || {}; drawList();
    }).catch(function () { $('cList').innerHTML = '<p class="small">אין חיבור. נסו שוב בעוד רגע.</p>'; });
  }
  function drawList() {
    var q = $('cSearch').value.trim();
    var ids = Object.keys(roster).filter(function (k) { return !q || String(roster[k]).indexOf(q) >= 0; })
      .sort(function (a, b) { return String(roster[a]).localeCompare(String(roster[b]), 'he'); });
    $('cList').innerHTML = ids.map(function (k) {
      return '<button class="nm' + (k === pick ? ' sel' : '') + '" data-id="' + esc(k) + '">' + esc(roster[k]) + (pres[k] ? '<small>כבר מחובר/ת</small>' : '') + '</button>';
    }).join('') || '<p class="small">לא מצאנו. אפשר להירשם עכשיו, זה לוקח דקה.</p>';
  }
  $('cSearch').addEventListener('input', drawList);
  $('cList').addEventListener('click', function (e) {
    var b = e.target.closest('.nm'); if (!b) return;
    pick = b.getAttribute('data-id'); drawList();
    $('cOk').classList.remove('hide'); $('cOk').textContent = 'זה אני: ' + roster[pick];
  });
  $('cOk').addEventListener('click', function () {
    if (!pick) return;
    var btn = this; btn.disabled = true;
    api('GET', 'players/' + pick + '/head').then(function (h) {
      me.id = pick; store.set('id', pick); me.name = roster[pick]; store.set('name', me.name);
      if (h) { me.head = h; store.set('head', h); }
      store.set('done', '1'); checkIn();
    }).catch(function () { J.modal('אין חיבור', 'נסו שוב בעוד רגע.'); }).then(function () { btn.disabled = false; });
  });

  /* ---------- the game, as the TV publishes it ---------- */
  function onGame(g) {
    lastG = Date.now(); G = g;
    if (!active(g)) { if (BOSS) render(); return; }
    if (!on) { on = true; start(); }
    if (G.phase === 'teams' || G.phase === 'menu' || G.phase === 'lobby') prefetch();
    render();
  }
  var gSub = null, lastG = 0;
  function subGame() { if (gSub) gSub.close(); gSub = db.listen('game', onGame); }
  subGame();
  /* a phone's stream can go quiet without closing (screen lock, a network blip), and then the
     phone never sees the next question. Every few seconds of quiet, ask the server directly;
     if it has moved on, catch up and open a fresh stream. */
  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  var gBusy = false;
  function checkGame() {
    if (gBusy || document.visibilityState !== 'visible' || Date.now() - lastG < 4000) return;
    gBusy = true; var t0 = lastG;
    db.get('game').then(function (g) {
      if (lastG !== t0) return; /* the stream spoke meanwhile, so it is alive */
      if (canon(g) !== canon(G)) { onGame(g); subGame(); } else lastG = Date.now();
    }).catch(function () {}).then(function () { gBusy = false; });
  }
  setInterval(checkGame, 2000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { lastG = 0; checkGame(); } });
  if (BOSS) { if (window.SFAUDIO) SFAUDIO.allowMusic(false); start(); }

  var BOSSPH = { final_intro: 1, fvote: 1, freveal: 1 };
  function render() {
    if (BOSS && joined) hostBar();
    if (!joined) return;
    if (!G || !active(G)) { if (last !== 'wait') { last = 'wait'; aKey = ''; aStop(); html('<div class="panel c"><p class="big">אתם בפנים!</p><p class="small">מחכים שהמשחק ייפתח בטלוויזיה.</p></div>'); } return; }
    var ph = G.phase, t = team();
    if (hbar) hbar.classList.toggle('hide', !!BOSSPH[ph]);
    if (BOSS && BOSSPH[ph]) { aKey = ''; aStop(); return renderBoss(); }
    if (ph === 'vote' || (ph === 'fvote' && t && t === G.fin)) {
      var k = 'v|' + G.qid + '|' + t;
      if (k !== last) { last = k; renderVote(); } else updateVote();
      return;
    }
    stopVotes();
    if (renderArcadeLive()) return;
    aKey = ''; aStop();
    var key = [ph, G.qid, G.done ? 1 : 0, t, G.seq].join('|');
    if (key === last) return;
    last = key;
    if (ph === 'lobby') renderLobby();
    else if (ph === 'teams') renderTeams();
    else if (ph === 'intro') renderIntro();
    else if (ph === 'reveal') { if (G.done) renderResult(); else { sfx('closed|' + G.qid, function (a) { a.buzz(); }); html(badge(t) + '<p class="big">ההצבעה נסגרה!</p>' + look()); } }
    else if (ph === 'scores') renderScores();
    else if (ph === 'final_intro') renderFinalIntro();
    else if (ph === 'fvote') renderWatch();
    else if (ph === 'freveal') { if (G.done) renderFinalResult(); else { sfx('closed|' + G.qid, function (a) { a.buzz(); }); html(badge(t) + '<p class="big">ההצבעה נסגרה!</p>' + look()); } }
    else if (ph === 'end') renderEnd();
    else renderArcade(ph);
  }

  function renderLobby() {
    html('<img class="px glogo" src="img/arcade_logo.png" alt="ארקייד המסיבה של אסף">' +
      '<canvas class="px fighter" id="gfc" width="128" height="150"></canvas>' +
      '<div class="panel c"><p class="big">אתם על האוטובוס, ' + esc(first(me.name)) + '!</p><p class="small">הפרצוף שלכם כבר על המסך. כשכולם יעלו, יוצאים למסיבה.</p></div>');
    J.drawFighter($('gfc'));
  }
  function mates(t) { return Object.keys(G.teams || {}).filter(function (p) { return G.teams[p] === t; }); }
  function renderTeams() {
    var t = team();
    if (!t) { html('<p class="big">מכניסים אתכם לקבוצה…</p>' + look()); return; }
    sfx('teams|' + t, function (a) { a.coin(); });
    html('<p class="small">' + (G.gname ? esc(G.gname) + ': ' : '') + 'הקבוצה שלכם</p>' + badge(t, true) +
      '<div class="mates">' + mates(t).map(function (p) { return '<div class="mate"><img class="px" data-h="' + esc(p) + '" alt=""><span>' + esc(nameOf(p)) + '</span></div>'; }).join('') + '</div>' +
      '<div class="panel c"><p class="small">' + teamTip() + '</p></div>');
  }
  function teamTip() {
    var g = G.game;
    if (g === 'sumo') return 'כל הלחיצות של חברי הקבוצה נספרות ביחד.';
    if (g && g !== 'sf') return 'כל אחד משחק בטלפון שלו, והנקודות הולכות לקבוצה.';
    return 'בכל סיבוב תצביעו כל אחד בטלפון שלו. התשובה של הקבוצה היא מה שרוב הקבוצה בחרה, אז כדאי לדבר ביניכם.';
  }
  function renderIntro() {
    var r = G.round;
    if (r === 1 || r === 2) secretPop();
    html(badge(team()) +
      (r === 2 ? '<p class="big">סבב 2: המיקסר</p><div class="panel c"><p>בכל סיפור מעורבבים שני סודות של שני אנשים. בוחרים שני פרצופים.</p><p class="small">אחד מהם שלכם? לוחצים "זה הסוד שלי!" ובוחרים עם מי הוא מעורבב.</p></div>'
        : '<p class="big">סבב 1: של מי הסוד?</p><div class="panel c"><p>על המסך יופיע סוד. בוחרים בטלפון של מי הוא. צדקתם? הקבוצה מרביצה לסוד.</p></div>') + look());
  }

  /* ---------- voting ---------- */
  function stopVotes() { if (vSub) { vSub.close(); vSub = null; vQid = null; } clearInterval(tick); }
  function renderVote() {
    var t = team(), n = G.n || 1, fin = G.phase === 'fvote';
    var faces = toArr(G.faces).filter(function (p) { return p !== me.id; });
    var own = toArr(G.own).indexOf(SFHASH(G.qid + '|' + me.id)) >= 0;
    mine = []; votes = {}; locked = false;
    html('<div class="gbar">' + badge(t) + '<div class="timer" id="vt"></div></div>' +
      '<div class="secret">' + esc(G.text) + '</div>' +
      (own ? '<div class="mine">🤫 ' + (n > 1 ? 'אחד מהסודות כאן הוא שלכם' : 'זה הסוד שלכם') + '. תצביעו כרגיל, שלא יחשדו.</div>' : '') +
      '<p class="ask">' + (fin ? 'הגמר! של מי הסוד?' : n > 1 ? 'שני סודות בסיפור אחד: בחרו שני פרצופים' : 'של מי הסוד? בחרו פרצוף') + '</p>' +
      (n > 1 && !fin ? '<button class="btn alt meb" id="meb">זה הסוד שלי!</button>' : '') +
      '<div class="grid" id="grid">' + faces.map(function (p) {
        return '<button class="face" data-p="' + esc(p) + '"><i class="cnt"></i><img class="px" data-h="' + esc(p) + '" alt=""><span>' + esc(nameOf(p)) + '</span></button>';
      }).join('') + '</div>' +
      '<p class="small">אפשר להחליף עד שנגמר הזמן. המספר על פרצוף: כמה מהקבוצה שלכם בחרו בו.</p>');
    $('grid').addEventListener('click', function (e) {
      var b = e.target.closest('.face'); if (!b || locked) return;
      var p = b.getAttribute('data-p'), i = mine.indexOf(p);
      if (i >= 0) mine.splice(i, 1); else { mine.push(p); capMine(n); }
      sendVote();
    });
    var meb = $('meb');
    if (meb) meb.addEventListener('click', function () {
      if (locked) return;
      var i = mine.indexOf('__me');
      if (i >= 0) mine.splice(i, 1);
      else if (!own) { J.modal('זה לא הסוד שלכם', 'אף אחד מהסודות כאן לא שלכם, אז פשוט בחרו שני פרצופים.'); return; }
      else { mine.push('__me'); capMine(n); }
      sendVote();
    });
    if (vQid !== G.qid) {
      if (vSub) vSub.close();
      vQid = G.qid;
      var qid = G.qid;
      vSub = db.listen('votes/' + qid, function (v) {
        votes = v || {};
        if (!mine.length && votes[me.id] && G && G.qid === qid) mine = toArr(votes[me.id]);
        updateVote();
      });
    }
    clearInterval(tick); tick = setInterval(timer, 250); timer();
    updateVote();
  }
  function capMine(n) { while (mine.length > n) { var j = mine[0] === '__me' ? 1 : 0; mine.splice(j, 1); } }
  function sendVote() {
    buzz(15); if (window.SFAUDIO) SFAUDIO.select();
    api('PUT', 'votes/' + G.qid + '/' + me.id, mine.length ? mine : null).catch(function () {});
    updateVote();
  }
  function updateVote() {
    var t = team(), cnt = {}, vv = Object.assign({}, votes); vv[me.id] = mine;
    Object.keys(vv).forEach(function (p) {
      if (!G || !G.teams || G.teams[p] !== t) return;
      var seen = {};
      toArr(vv[p]).map(function (f) { return f === '__me' ? p : f; }).forEach(function (f) { if (seen[f]) return; seen[f] = 1; cnt[f] = (cnt[f] || 0) + 1; });
    });
    var mb = $('meb'); if (mb) mb.classList.toggle('sel', mine.indexOf('__me') >= 0);
    view.querySelectorAll('#grid .face').forEach(function (b) {
      var p = b.getAttribute('data-p'), c = b.querySelector('.cnt');
      b.classList.toggle('sel', mine.indexOf(p) >= 0);
      c.textContent = cnt[p] || ''; c.classList.toggle('on', !!cnt[p]);
      if (t) c.style.background = TC[t];
    });
  }
  function timer() {
    var el = $('vt'); if (!el || !G) return;
    if (G.paused) { el.textContent = '⏸'; return; }
    var left = Math.ceil(((G.ends || 0) - Date.now()) / 1000);
    left = Math.max(0, Math.min(left, G.secs || 99));
    el.textContent = left; el.classList.toggle('hot', left <= 5);
    if (left <= 0 && !locked) { locked = true; var g = $('grid'); if (g) g.classList.add('locked'); }
  }

  /* ---------- results ---------- */
  function signed(v) { return '<span dir="ltr">' + (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '</span>'; }
  function ptsHtml(v) { return '<div class="pts ' + (v > 0 ? 'plus' : v < 0 ? 'minus' : 'zero') + '">' + signed(v) + '</div>'; }
  function renderResult() {
    var t = team(), res = G.res || {}, owners = toArr(res.owners);
    var r = (res.teams && res.teams[t]) || { pts: 0 };
    var lines = owners.map(function (o) {
      var who = '<b>' + esc(nameOf(o.pid)) + '</b>';
      if (o.team === t) return o.fate === 'won' ? 'הסוד של ' + who + ' מהקבוצה שלכם, ואף אחד לא ניחש · ' + signed(100)
        : o.fate === 'dead' ? 'הסוד של ' + who + ' מהקבוצה שלכם, וכולם ניחשו · ' + signed(-100) : 'הסוד של ' + who + ' מהקבוצה שלכם, וחלק ניחשו · 0';
      return toArr(o.correct).indexOf(t) >= 0 ? 'הסוד של ' + who + ': צדקתם! · ' + signed(100) : 'הסוד של ' + who + ': פספסתם · 0';
    });
    html(badge(t) + '<div class="ofaces">' + owners.map(function (o) { return '<img class="px" data-h="' + esc(o.pid) + '" alt="">'; }).join('') + '</div>' +
      ptsHtml(r.pts || 0) + '<div class="panel">' + lines.map(function (l) { return '<p>' + l + '</p>'; }).join('') + '</div>' +
      '<p class="small">ניקוד הקבוצה: <span dir="ltr">' + ((G.score && G.score[t]) || 0) + '</span></p>');
    buzz((r.pts || 0) > 0 ? [60, 40, 60] : 150);
    sfx('res|' + G.qid, function (a) { if ((r.pts || 0) > 0) a.win(); else if ((r.pts || 0) < 0) a.lose(); else a.coin(); });
  }
  function renderScores() {
    var t = team(), sc = G.score || {};
    var order = Object.keys(sc).sort(function (a, b) { return sc[b] - sc[a]; });
    html('<p class="big">טבלת ניקוד</p><div class="rank">' + order.map(function (k, i) {
      return '<div class="rrow' + (k === t ? ' me' : '') + '" style="border-right:10px solid ' + TC[k] + '"><span>' + (i + 1) + '. ' + TNAME[k] + (k === t ? ' (אתם)' : '') + '</span><b dir="ltr">' + sc[k] + '</b></div>';
    }).join('') + '</div>' + look());
  }
  function renderFinalIntro() {
    var t = team(), f = G.fin;
    html(badge(t) + '<p class="big">הגמר: ' + TNAME[f] + ' נגד הבוס</p>' +
      '<div class="panel c"><p>' + (t === f ? 'אתם בגמר! מנחשים יחד, ואסף מנחש לבד. מי שצודק כשהשני טועה מרביץ. שתי מכות וזה נגמר.'
        : 'הקבוצה של ' + TNAME[f] + ' נלחמת באסף. אתם צופים, ומותר לצעוק עצות.') + '</p></div>' + look());
  }
  function renderWatch() {
    html(badge(team()) + '<p class="small">' + TNAME[G.fin] + ' מנחשים עכשיו</p><div class="secret">' + esc(G.text) + '</div>' + look());
  }
  function renderFinalResult() {
    var t = team(), r = G.res || {}, f = G.fin, hp = G.hp || {};
    var title = r.out === 'team' ? TNAME[f] + ' הרביצו לבוס!' : r.out === 'boss' ? 'הבוס הרביץ ל' + TNAME[f] + '!' : 'חסימה!';
    sfx('fres|' + G.qid, function (a) { if (t === f && r.out === 'team') a.win(); else if (t === f && r.out === 'boss') a.lose(); else a.coin(); });
    var ok = function (x) { return x === r.owner ? ' ✓' : ' ✗'; };
    html(badge(t) + '<div class="ofaces"><img class="px" data-h="' + esc(r.owner) + '" alt=""></div>' +
      '<p class="big">' + (r.ko ? 'K.O.! ' : '') + title + '</p>' +
      '<div class="panel"><p>הסוד של <b>' + esc(nameOf(r.owner)) + '</b></p>' +
      '<p>' + TNAME[f] + ' ניחשו: ' + (r.team ? esc(nameOf(r.team)) : 'אין תשובה') + ok(r.team) + '</p>' +
      '<p>הבוס ניחש: ' + (r.boss ? esc(nameOf(r.boss)) : 'אין תשובה') + ok(r.boss) + '</p>' +
      '<p class="small">חיים: ' + TNAME[f] + ' ' + (hp.team == null ? '' : hp.team) + ' · הבוס ' + (hp.boss == null ? '' : hp.boss) + '</p></div>');
  }
  function renderEnd() {
    var t = team(), w = G.winner, f = G.fin;
    sfx('end', function (a) { if (w === 'team' && t === f) a.win(); else a.power(); });
    html(badge(t) + (w === 'team' ? '<p class="big">' + TNAME[f] + ' ניצחו את הבוס!</p>' + (t === f ? '<p class="huge">🏆</p>' : '') : '<p class="big">הבוס נשאר אלוף!</p><p class="huge">👑</p>') +
      '<p class="small">חוזרים לארקייד…</p>');
  }

  /* ---------- the arcade games on the phone ---------- */
  var base = { k: '', t: 0 };           /* when this screen arrived here, so timers don't depend on the phone's clock */
  function since(k) { if (base.k !== k) base = { k: k, t: Date.now() }; return base.t; }
  function leftOf(k) {
    var t0 = since(k), dur = (G.ends || 0) - (G.at || 0);
    return Math.max(0, Math.ceil((t0 + dur - Date.now()) / 1000));
  }
  function isHostId(p) { return !!(G && G.host && p === G.host); }
  function myPts() { return (G && G.ps && G.ps[me.id]) || 0; }
  function ptsLine() { return '<p class="small">הנקודות שלך הערב: <b dir="ltr">' + myPts() + '</b></p>'; }
  function faceBtn(p, cls) { return '<button class="face' + (cls ? ' ' + cls : '') + '" data-p="' + esc(p) + '"><img class="px" data-h="' + esc(p) + '" alt=""><span>' + esc(first(nameOf(p))) + '</span></button>'; }
  var aTick = null, aKey = '';
  var aUpd = null, aOff = null;
  function aStop() { clearInterval(aTick); aTick = null; aUpd = null; if (aOff) { var f = aOff; aOff = null; f(); } }
  function aTimer(k) {
    var el = $('at'); if (!el) return 0;
    var l = G.paused ? null : leftOf(k);
    el.textContent = l == null ? '⏸' : l; el.classList.toggle('hot', l != null && l <= 3);
    return l;
  }
  var SIDE = { all: 'כולם', host: 'אסף הענק' };
  function sideName(s) { return SIDE[s] || TNAME[s] || s; }
  function mySide(b) { return toArr(b.A).indexOf(me.id) >= 0 ? 'a' : toArr(b.B).indexOf(me.id) >= 0 ? 'b' : null; }

  /* screens with a button to press: drawn once per round, then only updated */
  function renderArcadeLive() {
    var ph = G.phase, id = ph === 'menu' ? G.mqid : ph === 'sumo_go' ? G.bout && G.bout.id : ph === 'whack_go' ? G.wid : ph === 'half_go' ? G.hid : ph === 'drink_go' ? G.did : ph === 'space_fly' || ph === 'space_dodge' ? G.jid : ph === 'space_final' ? G.fid : ph === 'son_escape' ? G.eid : ph === 'son_lock' ? G.lid : ph === 'son_bridge' ? G.bid : null;
    if (!id) return false;
    var k = ph + '|' + id;
    if (k === aKey) { if (aUpd) aUpd(); return true; }
    aKey = k; last = ''; aStop();
    if (ph === 'menu') liveMenu(k);
    else if (ph === 'sumo_go') liveSumo(k);
    else if (ph === 'whack_go') liveWhack(k);
    else if (ph === 'half_go') liveHalf(k);
    else if (ph === 'drink_go') liveDrink(k);
    else if (ph === 'space_final') liveHold(k);
    else if (ph === 'son_escape') liveEscape(k);
    else if (ph === 'son_lock') liveLock(k);
    else if (ph === 'son_bridge') liveBridge(k);
    else liveJoy(k);
    return true;
  }
  function liveMenu(k) {
    var pick = null, qid = G.mqid;
    html('<div class="gbar"><p class="ask">מה משחקים עכשיו?</p><div class="timer" id="at"></div></div>' +
      '<div class="glist" id="gl">' + toArr(G.games).map(function (g) {
        return '<button class="gbtn" data-k="' + esc(g.k) + '"' + (g.off ? ' disabled' : '') + '>' + esc(g.he) +
          (g.off ? '<small>' + (g.k === 'sf' ? 'כבר שיחקנו' : '') + '</small>' : g.n ? '<small>שיחקנו ×' + g.n + '</small>' : '') + '</button>';
      }).join('') + '</div><p class="small">הכי הרבה קולות מנצח. אפשר להחליף עד שנגמר הזמן.</p>');
    $('gl').addEventListener('click', function (e) {
      var b = e.target.closest('.gbtn'); if (!b || b.disabled) return;
      pick = b.getAttribute('data-k'); buzz(15); if (window.SFAUDIO) SFAUDIO.select();
      view.querySelectorAll('.gbtn').forEach(function (x) { x.classList.toggle('sel', x === b); });
      api('PUT', 'votes/' + qid + '/' + me.id, pick).catch(function () {});
    });
    aTick = setInterval(function () { aTimer(k); }, 250); aTimer(k);
  }
  function liveSumo(k) {
    var b = G.bout || {}, side = mySide(b), n = 0, sent = -1, bid = b.id;
    if (!side) {
      html('<p class="big">' + esc(sideName(b.a)) + ' נגד ' + esc(sideName(b.b)) + '</p><p class="huge">🤼</p><p class="small">הפעם אתם צופים. צעקו עידוד!</p>' + look());
      return;
    }
    var mine = side === 'a' ? b.a : b.b, other = side === 'a' ? b.b : b.a;
    html('<div class="gbar"><p class="ask">' + esc(sideName(mine)) + ' נגד ' + esc(sideName(other)) + '</p><div class="timer" id="at"></div></div>' +
      '<button class="tap" id="tap">לחץ!<small id="tn">0</small></button><p class="small">לחצו הכי מהר שאפשר. הקצב של כל הצד נספר.</p>');
    var tap = $('tap');
    var hit = function (e) { if (e && e.preventDefault) e.preventDefault(); if (aTimer(k) === 0) return; n++; $('tn').textContent = n; tap.classList.add('dn'); setTimeout(function () { tap.classList.remove('dn'); }, 60); if (n % 4 === 0) buzz(8); };
    tap.addEventListener('pointerdown', hit);
    aTick = setInterval(function () {
      aTimer(k);
      if (n !== sent) { sent = n; api('PUT', 'taps/' + bid + '/' + me.id, n).catch(function () { sent = -1; }); }
    }, 250);
    aTimer(k);
  }
  function whackPts(target) {
    if (isHostId(target) && !isHostId(me.id)) return 50;
    var t = G.teams || {};
    return t[me.id] && t[me.id] === t[target] ? -20 : 10;
  }
  function liveWhack(k) {
    var wid = G.wid, faces = toArr(G.faces), sched = toArr(G.sched).map(toArr), start = since(k) + (G.lead || 0);
    var rec = { p: 0, h: {} }, done = {}, dirty = false, shown = {};
    faces.forEach(getHead);
    var cells = ''; for (var c = 0; c < 9; c++) cells += '<button class="hole" data-c="' + c + '"><img class="px" alt=""><i></i></button>';
    html('<div class="gbar"><p class="ask" id="wsc">0 נקודות</p><div class="timer" id="at"></div></div><div class="wgrid" id="wg">' + cells + '</div>' +
      '<p class="small">פרצוף מקבוצה אחרת <bdi dir="ltr">+10</bdi> · חבר/ה לקבוצה <bdi dir="ltr">−20</bdi> · אסף <bdi dir="ltr">+50</bdi></p>');
    var holes = view.querySelectorAll('.hole');
    function active(c, e) { for (var i = 0; i < sched.length; i++) { var o = sched[i]; if (o[0] === c && e >= o[2] && e <= o[2] + o[3]) return i; } return -1; }
    function paint() {
      var e = Date.now() - start;
      holes.forEach(function (h, c) {
        var i = active(c, e), im = h.querySelector('img');
        if (i < 0 || done[i]) { if (shown[c] !== -1) { shown[c] = -1; h.classList.remove('up'); } return; }
        if (shown[c] === i) return;
        shown[c] = i; h.classList.add('up'); h.classList.remove('hit');
        var p = faces[sched[i][1]]; im.src = heads[p] || ''; if (!heads[p]) getHead(p).then(function (x) { if (x && shown[c] === i) im.src = x; });
      });
    }
    $('wg').addEventListener('pointerdown', function (ev) {
      var h = ev.target.closest('.hole'); if (!h) return; if (ev.preventDefault) ev.preventDefault();
      var c = +h.getAttribute('data-c'), e = Date.now() - start, i = active(c, e);
      if (i < 0 || done[i] || aTimer(k) === 0) return;
      var p = faces[sched[i][1]]; if (p === me.id) return;
      done[i] = 1; var v = whackPts(p); rec.p += v; rec.h[p] = (rec.h[p] || 0) + 1; dirty = true;
      h.classList.add('hit'); h.querySelector('i').dir = 'ltr'; h.querySelector('i').textContent = (v > 0 ? '+' : '−') + Math.abs(v);
      buzz(v > 0 ? 25 : [40, 30, 40]); if (window.SFAUDIO) (v > 0 ? SFAUDIO.select() : SFAUDIO.buzz());
      $('wsc').textContent = rec.p + ' נקודות';
      setTimeout(function () { h.classList.remove('hit'); h.querySelector('i').textContent = ''; shown[c] = null; }, 450);
    });
    aTick = setInterval(function () {
      aTimer(k); paint();
      if (dirty) { dirty = false; api('PUT', 'whack/' + wid + '/' + me.id, rec).catch(function () { dirty = true; }); }
    }, 80);
  }
  function liveHalf(k) {
    var hid = G.hid, L = toArr(G.L), R = toArr(G.R), pick = { l: null, r: null };
    function col(list, side, label) {
      return '<div class="hcol"><p class="small">' + label + '</p>' + list.map(function (p) { return faceBtn(p).replace('class="face"', 'class="face sm" data-s="' + side + '"'); }).join('') + '</div>';
    }
    html('<div class="gbar"><p class="ask">' + (G.asaf ? 'חצי אסף!' : 'מי בתמונה?') + ' ' + G.r + '/' + G.rt + '</p><div class="timer" id="at"></div></div>' +
      '<p class="small">בוחרים חצי שמאל וחצי ימין. מהר יותר = יותר נקודות.</p>' +
      '<div class="hcols" id="hc">' + col(L, 'l', G.same ? 'חצי שמאל' : 'חצי שמאל · ירושלים') + col(R, 'r', G.same ? 'חצי ימין' : 'חצי ימין · המרכז') + '</div>');
    $('hc').addEventListener('click', function (e) {
      var b = e.target.closest('.face'); if (!b || aTimer(k) === 0) return;
      var s = b.getAttribute('data-s'); pick[s] = b.getAttribute('data-p'); buzz(15); if (window.SFAUDIO) SFAUDIO.select();
      view.querySelectorAll('.face[data-s="' + s + '"]').forEach(function (x) { x.classList.toggle('sel', x === b); });
      if (pick.l && pick.r) api('PUT', 'votes/' + hid + '/' + me.id, { l: pick.l, r: pick.r }).catch(function () {});
    });
    aTick = setInterval(function () { aTimer(k); }, 250); aTimer(k);
  }
  function liveDrink(k) {
    var did = G.did, faces = toArr(G.faces).filter(function (p) { return p !== me.id; });
    html('<div class="gbar"><p class="small">' + (G.bq ? 'שאלת יום ההולדת' : 'שאלה ' + G.qn + ' מתוך ' + G.qt) + '</p><div class="timer" id="at"></div></div>' +
      '<div class="secret">' + esc(G.text) + '</div><div class="grid" id="dg">' + faces.map(function (p) { return faceBtn(p); }).join('') + '</div>' +
      '<p class="small">ההצבעה אנונימית. מי שנבחר/ה הכי הרבה שותה, ומי שהצביע/ה כמו הרוב מקבל/ת <bdi dir="ltr">+20</bdi>.</p>');
    $('dg').addEventListener('click', function (e) {
      var b = e.target.closest('.face'); if (!b || aTimer(k) === 0) return;
      var p = b.getAttribute('data-p'); buzz(15); if (window.SFAUDIO) SFAUDIO.select();
      view.querySelectorAll('#dg .face').forEach(function (x) { x.classList.toggle('sel', x === b); });
      api('PUT', 'votes/' + did + '/' + me.id, p).catch(function () {});
    });
    aTick = setInterval(function () { aTimer(k); }, 250); aTimer(k);
  }


  /* ---------- the secret space finale ---------- */
  var spCss = false;
  function spaceCss() {
    if (spCss) return; spCss = true;
    var st = document.createElement('style');
    st.textContent = '.spglitch{animation:spg .18s steps(2) infinite;position:relative}' +
      '@keyframes spg{0%{transform:translate(3px,-2px);filter:hue-rotate(90deg)}50%{transform:translate(-4px,2px);filter:invert(1)}100%{transform:translate(2px,3px)}}' +
      '.spsw{display:inline-block;width:26px;height:26px;vertical-align:middle;clip-path:polygon(50% 0,100% 100%,50% 72%,0 100%)}' +
      '.sperr{font:800 28px monospace;color:#39FF14;text-shadow:3px 0 #FF2BD6,-3px 0 #29ADFF}' +
      '.spflash{position:fixed;inset:0;background:#fff;pointer-events:none;z-index:99;animation:spf .9s ease-out forwards}@keyframes spf{from{opacity:.9}to{opacity:0}}' +
      '.joy{position:relative;width:min(78vw,300px);height:min(78vw,300px);margin:10px auto;border-radius:50%;background:radial-gradient(circle,#2A2440 55%,#1A1530);border:4px solid #000;box-shadow:0 0 0 3px #29ADFF;touch-action:none}' +
      '.joy i{position:absolute;left:50%;top:50%;width:34%;height:34%;margin:-17% 0 0 -17%;border-radius:50%;background:#FF2BD6;border:4px solid #000;box-shadow:inset -6px -6px 0 rgba(0,0,0,.25)}' +
      '.hold{width:min(70vw,260px);height:min(70vw,260px);margin:12px auto;border-radius:50%;background:#2A2440;border:5px solid #000;box-shadow:0 0 0 4px #FFD23F;color:#FFF4E0;font:800 26px Rubik,sans-serif;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none}' +
      '.hold.on{background:#39FF14;color:#000;box-shadow:0 0 0 4px #39FF14,0 0 40px #39FF14}' +
      '.boom{width:100%;padding:26px 10px;border-radius:16px;border:5px solid #000;background:#5F574F;color:#C2C3C7;font:800 30px Rubik,sans-serif}' +
      '.boom.ready{background:#FF2E4D;color:#FFF;animation:spb .5s infinite alternate}@keyframes spb{to{transform:scale(1.04);box-shadow:0 0 30px #FF2E4D}}' +
      '.spbar{height:16px;border:3px solid #000;background:#2A2440;margin:8px 0}.spbar b{display:block;height:100%;background:#FFD23F}';
    document.head.appendChild(st);
  }
  function spFlash() { var d = document.createElement('div'); d.className = 'spflash'; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1000); }
  function liveJoy(k) {
    spaceCss();
    var jid = G.jid, own = G.mode === 'own', cur = [0, 0], sent = null, seq = 0, lastSend = 0;
    var mc = own && G.cols && toArr(G.cols[me.id]), cs = mc && mc[0] ? ' style="border-color:' + esc(mc[0]) + '"' : '', ks = mc && mc[0] ? ' style="background:' + esc(mc[0]) + '"' : '';
    html('<div class="gbar"><p class="ask">' + (own ? 'החללית שלך' : 'כולם מנווטים ביחד') + '</p><div class="timer" id="at"></div></div>' +
      (mc && mc[0] ? '<p class="big"><span class="spsw" style="background:' + esc(mc[0]) + '"></span> החללית ה' + esc(mc[1] || '') + '</p>' : '') +
      '<div class="joy" id="joy"' + cs + '><i id="knob"' + ks + '></i></div>' +
      '<p class="small">' + (own ? 'גוררים לכל כיוון. מתחמקים מהביצים הירוקות, והחללית יורה לבד.' : 'גוררים לכיוון שהחללית צריכה לזוז. החללית כבדה, אז תזיזו מוקדם.') + '</p>');
    var pad = $('joy'), knob = $('knob'), down = false;
    function setFrom(ev) {
      var r = pad.getBoundingClientRect(), R = r.width / 2, dx = (ev.clientX - r.left - R) / (R * 0.8), dy = (ev.clientY - r.top - R) / (R * 0.8);
      var m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      knob.style.transform = 'translate(' + Math.round(dx * R * 0.6) + 'px,' + Math.round(dy * R * 0.6) + 'px)';
      cur = [Math.round(dx * 4) / 4, Math.round(dy * 4) / 4];
    }
    function release() { down = false; cur = [0, 0]; knob.style.transform = ''; send(true); }
    function send(force) {
      var t = Date.now(), moving = cur[0] || cur[1], changed = !sent || sent[0] !== cur[0] || sent[1] !== cur[1];
      if (!changed && !(moving && t - lastSend > 1500)) return;
      if (!force && t - lastSend < 240) return;
      sent = cur.slice(); lastSend = t; seq = (seq + 1) % 1000;
      api('PUT', 'joy/' + jid + '/' + me.id, [cur[0], cur[1], seq]).catch(function () { sent = null; });
    }
    pad.addEventListener('pointerdown', function (ev) { ev.preventDefault(); down = true; try { pad.setPointerCapture(ev.pointerId); } catch (e) {} setFrom(ev); buzz(10); send(); });
    pad.addEventListener('pointermove', function (ev) { if (down) setFrom(ev); });
    pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release);
    aTick = setInterval(function () { aTimer(k); send(); }, 120); aTimer(k);
    aOff = function () { if (cur[0] || cur[1]) api('PUT', 'joy/' + jid + '/' + me.id, [0, 0, -1]).catch(function () {}); };
  }
  function liveHold(k) {
    spaceCss();
    var fid = G.fid, host = isHostId(me.id), on = false, lastSend = 0;
    if (host) {
      html('<div class="gbar"><p class="ask">כפתור ההשמדה</p><div class="timer" id="at"></div></div>' +
        '<p>כולם מחזיקים אצבע על הטלפון. כשמגיעים ל-80%, הכפתור נדלק.</p><div class="spbar"><b id="pb" style="width:0"></b></div><p class="big" id="pt" dir="ltr">0%</p>' +
        '<button class="boom" id="boom">השמדה עצמית 💥</button>');
      $('boom').addEventListener('click', function () { buzz([60, 40, 120]); api('PUT', 'host/cmd', { c: 'boom', t: Date.now() }).catch(function () {}); });
      aUpd = function () {
        var pc = G.pct || 0; $('pb').style.width = pc + '%'; $('pt').textContent = pc + '%';
        var b = $('boom'), was = b.classList.contains('ready'); b.classList.toggle('ready', !!G.ready);
        if (G.ready && !was) { buzz([100, 50, 100]); spFlash(); }
      };
      aUpd();
      aTick = setInterval(function () { aTimer(k); }, 250); aTimer(k);
      return;
    }
    html('<div class="gbar"><p class="ask">מחזיקים ביחד!</p><div class="timer" id="at"></div></div>' +
      '<div class="hold" id="hold">שימו אצבע</div><p class="small">לא לעזוב! כשכמעט כולם מחזיקים, אסף יכול ללחוץ על ההשמדה.</p><div class="spbar"><b id="pb" style="width:0"></b></div>');
    var pad = $('hold');
    function put(v) { lastSend = Date.now(); api('PUT', 'hold/' + fid + '/' + me.id, v).catch(function () { lastSend = 0; }); }
    pad.addEventListener('pointerdown', function (ev) { ev.preventDefault(); try { pad.setPointerCapture(ev.pointerId); } catch (e) {} if (on) return; on = true; pad.classList.add('on'); pad.textContent = 'מחזיקים!'; buzz(30); put(Date.now()); });
    var off = function () { if (!on) return; on = false; pad.classList.remove('on'); pad.textContent = 'שימו אצבע'; put(0); };
    pad.addEventListener('pointerup', off); pad.addEventListener('pointercancel', off);
    aUpd = function () { $('pb').style.width = (G.pct || 0) + '%'; };
    aUpd();
    aTick = setInterval(function () { aTimer(k); if (on && Date.now() - lastSend > 2000) put(Date.now()); }, 250); aTimer(k);
    aOff = function () { if (on) put(0); };
  }
  function renderSpace(ph) {
    spaceCss();
    if (ph === 'space_glitch') {
      buzz([200, 80, 300, 80, 500]); spFlash(); setTimeout(spFlash, 1400);
      html('<div class="spglitch"><p class="sperr">ERROR // 0xDEAD</p><p class="big">הארקייד לא מגיב...</p></div>' + look());
      setTimeout(function () { var e = view.querySelector('.spglitch'); if (e) e.classList.remove('spglitch'); }, 6000);
    }
    else if (ph === 'space_intro') { buzz([400]); spFlash(); html('<p class="huge">🌀</p><p class="big">נשאבתם לחלל!</p><p>מישהו רוצה לדבר איתכם...</p>' + look()); }
    else if (ph === 'space_brief') html('<p class="small">המשחק הסודי</p><p class="big">' + esc(G.he || '') + '</p><div class="panel c"><p>' + esc(G.txt || '') + '</p></div>' +
      (G.stage === 3 && isHostId(me.id) ? '<p><b>אסף, אצלך יופיע כפתור ההשמדה.</b></p>' : '') + look());
    else if (ph === 'space_win') {
      sfx('spw|' + G.spid, function (a) { a.win(); }); buzz([100, 50, 100, 50, 300]); spFlash();
      html('<p class="huge">💥🌍</p><p class="big">הצלתם את העולם!</p>' + ptsHtml((G.pts || {})[me.id] || 0) + ptsLine() + look());
    }
    else return false;
    return true;
  }


  /* ---------- the son act: his son lands, a bag over the head, escape, lock him up, take the bridge ---------- */
  var snCssOn = false, snT = { seq: -1 };
  function sonCss() {
    spaceCss(); if (snCssOn) return; snCssOn = true;
    var st = document.createElement('style');
    st.textContent =
      /* the POV window: pixel frames stacked, filling the phone */
      '.snpov{position:relative;height:56svh;max-width:94vw;aspect-ratio:69/129;margin:2px auto 0;border:5px solid #000;border-radius:14px;overflow:hidden;background:#0F1E24;touch-action:none;user-select:none;-webkit-user-select:none}' +
      '.snpov.cor{aspect-ratio:69/120}' +
      '.snpov img{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none}' +
      '.snpov .shk{animation:snk .12s linear}' +
      '@keyframes snk{0%{transform:translate(0,0)}33%{transform:translate(-3%,1%)}66%{transform:translate(3%,-1%)}100%{transform:translate(0,0)}}' +
      '.snbig{position:absolute;left:0;right:0;top:34%;text-align:center;font:800 40px Rubik,sans-serif;color:#FF2E4D;text-shadow:3px 3px 0 #000,-2px -2px 0 #000;display:none;animation:spb .3s infinite alternate}' +
      '.snbang{position:absolute;left:0;right:0;top:4%;text-align:center;font:800 46px Rubik,sans-serif;color:#FFD23F;text-shadow:3px 3px 0 #000;display:none;animation:spb .2s infinite alternate}' +
      '.sndoorlbl{position:absolute;top:3%;left:0;right:0;text-align:center;font:800 16px Rubik,sans-serif;color:#FFD23F;text-shadow:2px 2px 0 #000}' +
      /* the strip under the POV, like in the sketches */
      '.snstrip{width:min(94vw,calc(56vh*69/129 + 10px));margin:0 auto;border:5px solid #000;border-top:0;border-radius:0 0 14px 14px;padding:8px 10px 10px;text-align:center;background:#12301A}' +
      '.snstrip.red{background:#5A0010}.snstrip.yel{background:#4A3A00}' +
      '.snstrip b{display:block;font:800 26px Rubik,sans-serif;color:#39FF14;text-shadow:2px 2px 0 #000}.snstrip.red b{color:#fff}.snstrip.yel b{color:#FFD23F}' +
      '.snstrip small{display:block;font:700 15px Rubik,sans-serif;color:#fff;margin-top:2px}.snstrip.red small{color:#FF77A8}' +
      '.snprog{height:12px;background:#000;border:2px solid #000;margin-top:8px}.snprog i{display:block;height:100%;width:0;background:#FFD23F}' +
      '.snpov.hasbtn{height:36svh}' +
      '.snshut{width:92px;height:92px;margin:8px auto 0;display:block;border-radius:50%;border:6px solid #000;background:radial-gradient(circle at 40% 35%,#FF6B7F,#FF2E4D 55%,#A0001A);color:#fff;font:800 28px Rubik,sans-serif;text-shadow:2px 2px 0 #000;box-shadow:0 7px 0 #000;touch-action:manipulation}' +
      '.snshut:active{transform:translateY(5px);box-shadow:0 2px 0 #000}.snshut:disabled{background:#5F574F;color:#C2C3C7}' +
      '.snmore{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px}.snmore button{padding:8px 10px;border-radius:10px;border:3px solid #000;background:#2A2E44;color:#fff;font:800 14px Rubik,sans-serif}.snmore button.on{background:#FFD23F;color:#000}' +
      /* the bridge station, like the sketch: teal header, yellow order box, four fat buttons */
      '.snst{width:100%;border:5px solid #000;border-radius:16px;overflow:hidden;background:#1B1838}' +
      '.snst h3{margin:0;background:#1FB89A;color:#000;font:800 20px Rubik,sans-serif;padding:8px;text-align:center}' +
      '.snord{margin:10px;border:4px solid #FFD23F;border-radius:10px;background:#3A2A00;padding:10px 12px;text-align:right}' +
      '.snord small{display:block;font:800 18px Rubik,sans-serif;color:#FFD23F}.snord p{margin:4px 0 0;font:800 22px/1.25 Rubik,sans-serif;color:#fff}' +
      '.snord.ok{background:#12301A;border-color:#39FF14}' +
      '.snbtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 10px 12px}' +
      '.snbtn{min-height:84px;padding:8px 6px;border-radius:12px;border:4px solid #000;color:#fff;font:800 19px/1.2 Rubik,sans-serif;text-shadow:2px 2px 0 #000;box-shadow:0 5px 0 #000;touch-action:manipulation}' +
      '.snbtn:active,.snbtn.on{transform:translateY(4px);box-shadow:0 1px 0 #000;filter:brightness(1.3)}' +
      '.snbtn.bad{animation:snk .15s linear 2}' +
      '.snctl{min-height:118px;border-radius:12px;border:4px solid #000;box-shadow:0 5px 0 #000;padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;touch-action:none}' +
      '.snctl small{font:800 14px Rubik,sans-serif;color:#fff;text-shadow:1px 1px 0 #000;text-align:center}' +
      '.sndial{position:relative;width:84px;height:84px;border-radius:50%;background:#22163E;border:4px solid #00E5D4;touch-action:manipulation}' +
      '.sndial span{position:absolute;transform:translate(-50%,-50%);font:800 12px Rubik,sans-serif;color:#fff}' +
      '.sndial i{position:absolute;left:50%;top:50%;width:5px;height:30px;margin-left:-2.5px;background:#FFD23F;transform-origin:50% 0;border:1px solid #000}' +
      '.sndial b{position:absolute;left:0;right:0;top:56%;text-align:center;font:800 14px Rubik,sans-serif;color:#39FF14}' +
      '.snsw{width:92px;height:46px;border-radius:24px;background:#3A2030;border:4px solid #000;position:relative;margin-top:14px;touch-action:manipulation}.snsw i{position:absolute;top:3px;right:3px;width:32px;height:32px;border-radius:50%;background:#C2C3C7;border:3px solid #000;transition:right .12s}' +
      '.snsw em{position:absolute;top:-22px;left:0;right:0;text-align:center;font:800 13px Rubik,sans-serif;font-style:normal;color:#fff;text-shadow:1px 1px 0 #000}.snsw.on{background:#39FF14}.snsw.on i{right:51px;background:#fff}' +
      '.snlev{position:relative;width:34px;height:84px;border-radius:8px;background:#1B1838;border:4px solid #000;touch-action:none}.snlev i{position:absolute;bottom:0;left:-12px;width:50px;height:22px;border-radius:6px;background:#FFD23F;border:3px solid #000}' +
      '.snbag{position:relative;width:100%;height:78svh;border:4px solid #000;border-radius:14px;overflow:hidden;display:flex;align-items:flex-end;justify-content:center}' +
      '.snbag img{position:absolute;inset:-6%;width:112%;height:112%;image-rendering:pixelated;animation:snb 2.6s ease-in-out infinite alternate}' +
      '.snbag p{position:relative;font:800 22px Rubik,sans-serif;color:#F3DDBE;text-shadow:2px 2px 0 #000;margin:0 0 18px;text-align:center}' +
      '.snwide{width:100%}' +
      '@keyframes snb{from{transform:scale(1) translate(0,0);filter:brightness(.6)}to{transform:scale(1.05) translate(-1%,1%);filter:brightness(.85)}}';
    document.head.appendChild(st);
  }
  function snLeft() { if (snT.seq !== G.seq) snT = { seq: G.seq, t: Date.now(), d: (G.ends || 0) - (G.at || 0) }; return Math.max(0, Math.ceil((snT.d - (Date.now() - snT.t)) / 1000)); }
  function snTimer() { var e = $('at'); if (!e) return; if (!G.ends) { e.textContent = ''; return; } var l = G.paused ? null : snLeft(); e.textContent = l == null ? '⏸' : l; e.classList.toggle('hot', l != null && l <= 3); }
  /* 1. escape: you see the lab from your bed. rub or tap the screen to loosen the straps; freeze when he looks. */
  function liveEscape(k) {
    sonCss();
    var eid = G.eid, need = G.need || 25, n = 0, free = false, lastPut = 0, dirty = false, lookAt = 0, wasLook = false, wasWarn = false, acc = 0, lx = null, ly = null, caughtT = 0, pid = null, lastB = 0;
    html('<div class="gbar"><p class="ask">שלב 1: הבריחה מהמעבדה</p><div class="timer" id="at"></div></div>' +
      '<div class="snpov" id="pov"><img id="pr" src="img/sn_pr0.png" alt=""><img id="pb" src="img/sn_pb0.png" alt=""><div class="snbang" id="bang">!</div><div class="snbig" id="frz">קפאו!</div></div>' +
      '<div class="snstrip" id="strip"><b id="sm">הוא לא מסתכל</b><small id="ss">שפשפו או הקישו על המסך כדי להשתחרר</small><div class="snprog"><i id="pg"></i></div></div>');
    function put() { lastPut = Date.now(); dirty = false; api('PUT', 'esc/' + eid + '/' + me.id, n).catch(function () { dirty = true; }); }
    function stage() { return free ? 3 : Math.min(2, Math.floor(n / need * 3)); }
    function show() { $('pg').style.width = Math.min(100, n / need * 100) + '%'; $('pb').src = 'img/sn_pb' + stage() + '.png'; }
    function strip(cls, b, s) { var e = $('strip'); e.className = 'snstrip' + (cls ? ' ' + cls : ''); $('sm').textContent = b; $('ss').textContent = s; }
    function wiggle() { var b = $('pb'); b.classList.remove('shk'); void b.offsetWidth; b.classList.add('shk'); }
    function bump() {
      if (free) return;
      if (G.look && Date.now() - lookAt > 350) { if (n > 0) { n = 0; put(); show(); buzz([200, 80, 200]); caughtT = Date.now(); strip('red', 'נתפסת!', 'הרצועות חזרו. מחכים שיסתובב'); } return; }
      n++; buzz(8); wiggle(); show(); dirty = true;
      if (n >= need) { free = true; put(); show(); buzz([80, 40, 80, 40, 200]); strip('', 'השתחררת!', 'רצים ליציאה... תסתכלו בטלוויזיה'); return; }
      if (Date.now() - lastPut > 200) put();
    }
    var pov = $('pov');
    pov.addEventListener('pointerdown', function (ev) { ev.preventDefault(); if (pid != null && pid !== ev.pointerId) return; pid = ev.pointerId; lx = ev.clientX; ly = ev.clientY; acc = 0; if (Date.now() - lastB > 120) { lastB = Date.now(); bump(); } });
    pov.addEventListener('pointermove', function (ev) {
      if (lx == null || ev.pointerId !== pid) return; acc += Math.abs(ev.clientX - lx) + Math.abs(ev.clientY - ly); lx = ev.clientX; ly = ev.clientY;
      if (acc > 90 && Date.now() - lastB > 120) { acc = 0; lastB = Date.now(); bump(); } else if (acc > 180) acc = 180;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (e) { pov.addEventListener(e, function (ev) { if (ev.pointerId === pid) { lx = null; pid = null; } }); });
    aUpd = function () {
      var l = !!G.look, w = !!G.warn;
      if (l && !wasLook) { lookAt = Date.now(); acc = 0; if (!free) buzz([300]); }
      wasLook = l; wasWarn = w;
      $('pr').src = l ? 'img/sn_pr1.png' : 'img/sn_pr0.png';
      $('frz').style.display = l && !free ? 'block' : 'none';
      $('bang').style.display = w && !l && !free ? 'block' : 'none';
      if (free || Date.now() - caughtT < 1500) return;
      if (l) strip('red', 'קפאו!', 'מי שזז חוזר להתחלה');
      else if (w) strip('yel', 'הוא מסתובב!', 'עוד רגע לעצור');
      else strip('', 'הוא לא מסתכל', 'שפשפו או הקישו על המסך כדי להשתחרר');
    };
    aUpd(); show();
    aTick = setInterval(function () { snTimer(); if (dirty && Date.now() - lastPut > 200) put(); else if (free && Date.now() - lastPut > 1000) put(); if (caughtT && Date.now() - caughtT > 1500) { caughtT = 0; aUpd(); } }, 150); snTimer();
  }
  /* 2. lock him up: the corridor behind your door. he runs at you, you slam it. */
  function liveLock(k) {
    sonCss();
    var lid = G.lid, mine = toArr((G.own || {})[me.id]).map(Number), shut = {}, wasNear = -1, pick = null, lastDoor = -1;
    if (!mine.length) {
      html('<div class="gbar"><p class="ask">שלב 2: לכלוא את הבן</p><div class="timer" id="at"></div></div>' +
        '<div class="snpov cor"><img src="img/sn_pce.png" alt=""></div><div class="snstrip yel"><b>אין לכם דלת הפעם</b><small>תצעקו על כולם מתי לסגור!</small></div>');
      aUpd = function () {}; aTick = setInterval(snTimer, 250); snTimer(); return;
    }
    html('<div class="gbar"><p class="ask">שלב 2: לכלוא את הבן</p><div class="timer" id="at"></div></div>' +
      '<div class="snpov cor hasbtn" id="pov"><img id="pc" src="img/sn_pce.png" alt=""><img id="px" src="img/sn_pcx.png" alt="" style="display:none"><div class="sndoorlbl" id="dl"></div></div>' +
      '<div class="snstrip" id="strip"><b id="sm">המסדרון שלכם ריק</b><small id="ss">כשהוא רץ אליכם, סוגרים!</small></div>' +
      '<button class="snshut" id="shut">לסגור</button>' +
      (mine.length > 1 ? '<div class="snmore" id="more">' + mine.map(function (i) { return '<button data-i="' + i + '">דלת ' + (i + 1) + '</button>'; }).join('') + '</div>' : ''));
    function nearOf() { var v = (G.near || {})[me.id]; return v ? toArr(v) : null; }
    function cur() { var nv = nearOf(); if (pick != null) return pick; return nv && mine.indexOf(+nv[1]) >= 0 ? +nv[1] : mine[0]; }
    $('shut').addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); var i = cur(), t = Date.now();
      if (t < (shut[i] || 0) + 2000) return;
      shut[i] = t + 5000; buzz([60, 30, 120]); paint();
      api('PUT', 'door/' + lid + '/' + me.id, [i, t]).catch(function () {});
    });
    Array.prototype.forEach.call(view.querySelectorAll('#more button'), function (b) {
      b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); var i = +b.getAttribute('data-i'); pick = pick === i ? null : i; paint(); });
    });
    function paint() {
      var t = Date.now(), i = cur(), u = shut[i] || 0, nv = nearOf(), d = nv && +nv[1] === i ? +nv[0] : null;
      var isShut = t < u, cd = !isShut && t < u + 2000;
      $('dl').textContent = 'הדלת שלכם' + (mine.length > 1 ? ' (' + (i + 1) + ')' : '');
      $('pc').src = 'img/sn_pc' + (d == null || d > 2 ? 'e' : d) + '.png';
      $('px').style.display = isShut ? 'block' : 'none';
      var b = $('shut'); b.disabled = cd; b.textContent = isShut ? Math.ceil((u - t) / 1000) : cd ? '...' : 'לסגור';
      var e = $('strip');
      if (isShut) { e.className = 'snstrip red'; $('sm').textContent = 'סגור!'; $('ss').textContent = 'נפתחת שוב בעוד ' + Math.ceil((u - t) / 1000); }
      else if (d === 0 && nv && +nv[2] === 1) { e.className = 'snstrip yel'; $('sm').textContent = 'תנו לו לעבור!'; $('ss').textContent = 'זה לכיוון התא'; }
      else if (d === 0) { e.className = 'snstrip red'; $('sm').textContent = 'הוא רץ אליכם!'; $('ss').textContent = 'סגרו עכשיו!'; }
      else if (d != null && d <= 2) { e.className = 'snstrip yel'; $('sm').textContent = 'הוא מתקרב...'; $('ss').textContent = 'עוד רגע לסגור'; }
      else { e.className = 'snstrip'; $('sm').textContent = 'המסדרון שלכם ריק'; $('ss').textContent = cd ? 'הדלת נטענת...' : 'כשהוא רץ אליכם, סוגרים!'; }
      Array.prototype.forEach.call(view.querySelectorAll('#more button'), function (bb) { bb.classList.toggle('on', +bb.getAttribute('data-i') === i); });
    }
    aUpd = function () {
      var nv = nearOf(), d = nv && mine.indexOf(+nv[1]) >= 0 ? +nv[0] : -1;
      if (d >= 0 && +nv[1] !== lastDoor) { lastDoor = +nv[1]; pick = null; }
      if (d === 0 && wasNear !== 0 && !(nv && +nv[2] === 1)) buzz([150, 60, 150]); else if (d === 1 && wasNear !== 1) buzz([40]);
      wasNear = d; paint();
    };
    aUpd();
    aTick = setInterval(function () { snTimer(); paint(); }, 200); snTimer();
  }
  /* 3. take the bridge: your station; the order on your phone is for someone else */
  function liveBridge(k) {
    sonCss();
    var bid = G.bid, cur = null, seq = 0, lastN = -1, COLS = ['#E8173A', '#1E8BE0', '#E0559A', '#F08A12'], st = {};
    html('<div class="gbar"><p class="ask">שלב 3: משתלטים על החללית</p><div class="timer" id="at"></div></div>' +
      '<div id="brw" class="snwide"><p class="big">מתחברים לעמדה...</p></div><div class="spbar snwide"><b id="pb" style="width:0"></b></div>');
    function two(s) { var w = String(s).split(' '); if (w.length < 2) return esc(s); var h = Math.ceil(w.length / 2); return esc(w.slice(0, h).join(' ')) + '<br>' + esc(w.slice(h).join(' ')); }
    function send(i, v) { seq = Math.max(seq + 1, Date.now()); api('PUT', 'brp/' + bid + '/' + me.id, [i, seq, v]).catch(function () {}); }
    function ctlHtml(c, i) {
      var col = COLS[i % 4];
      if (c.t === 'k') return '<div class="snctl" style="background:' + col + '"><div class="sndial" data-i="' + i + '">' + [0, 1, 2, 3, 4, 5].map(function (n) { var a = (-210 + n * 48) * Math.PI / 180; return '<span style="left:' + (50 + Math.cos(a) * 44) + '%;top:' + (50 + Math.sin(a) * 44) + '%">' + n + '</span>'; }).join('') + '<i id="nd' + i + '"></i><b id="nv' + i + '">0</b></div><small>' + esc(c.n) + '</small></div>';
      if (c.t === 's') return '<div class="snctl" style="background:' + col + '"><div class="snsw" data-i="' + i + '" id="sw' + i + '"><i></i><em>כבוי</em></div><small>' + esc(c.n) + '</small></div>';
      if (c.t === 'l') return '<div class="snctl" style="background:' + col + '"><div class="snlev" data-i="' + i + '"><i id="lv' + i + '"></i></div><small>' + esc(c.n) + ' ⬆</small></div>';
      return '<button class="snbtn" data-i="' + i + '" style="background:' + col + '">' + two(c.n) + '</button>';
    }
    function build(v) {
      var cs = toArr(v.c);
      $('brw').innerHTML = '<div class="snst"><h3>העמדה שלך: ' + esc(v.st || '') + '</h3>' +
        '<div class="snord" id="bro"><small id="brh"></small><p id="brt"></p></div>' +
        '<div class="snbtns">' + cs.map(ctlHtml).join('') + '</div></div>' +
        '<p class="small">צועקים את ההוראה בחדר. רק מי שזו העמדה שלו יכול לבצע.</p>';
      cs.forEach(function (c, i) {
        var e = view.querySelector('[data-i="' + i + '"]'); if (!e) return;
        if (c.t === 'b') e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); buzz(20); e.classList.add('on'); setTimeout(function () { e.classList.remove('on'); }, 200); send(i, 1); });
        var kv = v.kv || {}; if (c.t === 'k') { st[i] = +kv[i] || 0; e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); if (!$('nd' + i)) return; st[i] = (st[i] + 1) % 6; buzz(10); $('nd' + i).style.transform = 'rotate(' + (-300 + st[i] * 48) + 'deg)'; $('nv' + i).textContent = st[i]; send(i, st[i]); }); $('nd' + i).style.transform = 'rotate(' + (-300 + st[i] * 48) + 'deg)'; $('nv' + i).textContent = st[i]; }
        if (c.t === 's') { st[i] = +kv[i] ? 1 : 0; e.classList.toggle('on', !!st[i]); e.querySelector('em').textContent = st[i] ? 'דלוק' : 'כבוי'; e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); st[i] = 1 - st[i]; buzz(30); e.classList.toggle('on', !!st[i]); e.querySelector('em').textContent = st[i] ? 'דלוק' : 'כבוי'; send(i, st[i]); }); }
        if (c.t === 'l') {
          var hdl = $('lv' + i), y0 = null, h = 0, fired = false;
          e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); y0 = ev.clientY; h = e.clientHeight - hdl.offsetHeight; fired = false; try { e.setPointerCapture(ev.pointerId); } catch (x) {} });
          e.addEventListener('pointermove', function (ev) { if (y0 == null) return; var d = clamp01((y0 - ev.clientY) / h); hdl.style.bottom = (d * 100 * h / e.clientHeight) + '%'; if (d > 0.85 && !fired) { fired = true; buzz([30, 30, 60]); send(i, 1); } });
          var up = function () { y0 = null; hdl.style.bottom = '0%'; };
          e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
        }
      });
    }
    function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
    var sub = db.listen('brg/' + bid + '/' + me.id, function (v) {
      if (!v || !v.st) return;
      if (!cur) build(v);
      cur = v; var o = $('bro');
      $('brh').textContent = v.to === me.id ? 'תעשו בעצמכם:' : 'תגידו ל' + (v.tn || '') + ':';
      $('brt').textContent = v.w || v.o || '';
      if (lastN >= 0 && (v.n || 0) > lastN) { buzz([60, 40, 60]); o.classList.add('ok'); setTimeout(function () { o.classList.remove('ok'); }, 700); }
      lastN = v.n || 0;
    });
    aUpd = function () { var p = $('pb'); if (p) p.style.width = Math.min(100, (G.got || 0) / (G.need || 1) * 100) + '%'; };
    aUpd();
    aTick = setInterval(snTimer, 250); snTimer();
    aOff = function () { if (sub && sub.close) sub.close(); };
  }
  function renderSon(ph) {
    sonCss();
    if (ph === 'son_van') { buzz([200]); html('<img class="px" src="img/sn_van0.png" alt="" style="width:86vw;max-width:340px;image-rendering:pixelated"><p class="big">רגע... מה זה?</p>' + look()); }
    else if (ph === 'son_rant') html('<img class="px" src="img/sn_0.png" alt="" style="width:86px;height:200px"><p class="big">מישהו מאוד כועס...</p>' + look());
    else if (ph === 'son_bag') { buzz([400, 200, 400]); html('<div class="snbag"><img src="img/sn_bagp.png" alt=""><p>שמו לכם שקית על הראש...<br><span style="font-size:16px;color:#C9A878">נושמים. מחכים.</span></p></div>'); }
    else if (ph === 'son_brief') html('<p class="small">ההמשך הסודי</p><p class="big">' + esc(G.he || '') + '</p><div class="panel c"><p>' + esc(G.txt || '') + '</p></div>' + look());
    else if (ph === 'son_caught') { sfx('snc|' + G.snid, function (a) { a.win(); }); buzz([100, 50, 100]); html('<img class="px" src="img/sn_0.png" alt="" style="width:70px;height:163px"><p class="big">' + 'הבן במעצר!' + '</p>' + ptsLine() + look()); }
    else if (ph === 'son_home') { spFlash(); html('<img class="px" src="img/sn_earth.png" alt="" style="width:120px;height:120px"><p class="big">טסים הביתה!</p>' + ptsLine() + look()); }
    else return false;
    return true;
  }

  /* screens to look at */
  function renderArcade(ph) {
    if (/^space_/.test(ph)) return renderSpace(ph);
    if (/^son_/.test(ph)) return renderSon(ph);
    var b = G.bout || {};
    if (ph === 'ride') html('<p class="huge">🚌</p><p class="big">יוצאים למסיבה!</p>' + look());
    else if (ph === 'arrive') html('<p class="huge">🎉</p><p class="big">הגענו!</p>' + look());
    else if (ph === 'menu_pick') { sfx('pick|' + G.seq, function (a) { a.coin(); }); html('<p class="small">המשחק הבא</p><p class="big">' + esc(G.he || '') + '</p>' + look()); }
    else if (ph === 'board') {
      var r = toArr(G.rank), i = r.indexOf(me.id);
      html('<p class="big">' + (G.real ? 'הטבלה הסופית (הפעם באמת)' : G.over ? 'הטבלה הסופית' : 'טבלת הערב') + '</p>' + (G.over ? '<p class="small">תודה ששיחקתם!</p>' : G.last ? '<p class="small">' + esc(G.last) + '</p>' : '') +
        '<div class="pts plus" dir="ltr">' + myPts() + '</div><p>' + (i >= 0 ? 'אתם במקום ' + (i + 1) + ' מתוך ' + r.length : '') + '</p>' + look());
    }
    else if (ph === 'sumo_vs') {
      var s = mySide(b);
      html('<p class="small">' + (b.bonus ? 'בונוס' : b.fin ? 'הגמר' : 'קרב סומו') + '</p><p class="big">' + esc(sideName(b.a)) + ' נגד ' + esc(sideName(b.b)) + '</p>' +
        (s ? '<div class="panel c"><p class="big">אתם בקרב!</p><p>תתכוננו ללחוץ הכי מהר שאפשר</p></div>' : '<p class="small">הפעם אתם צופים</p>') + look());
      if (s) buzz([80, 60, 80]);
    }
    else if (ph === 'sumo_out') {
      var s2 = mySide(b), won = s2 && (s2 === 'a' ? b.a : b.b) === G.win;
      if (s2) sfx('so|' + b.id, function (a) { if (won) a.win(); else a.lose(); });
      html('<p class="big">' + esc(sideName(G.win)) + ' ניצחו!</p>' + (s2 ? ptsHtml(won ? G.pts : 0) : '') + ptsLine() + look());
    }
    else if (ph === 'whack_who') html('<p class="big">הכה את הפרצוף!</p><div class="panel c"><p>פרצופים קופצים מהארגזים, בטלפון ובמסך. מכים עם האצבע, 45 שניות.</p><p>פרצוף מקבוצה אחרת <bdi dir="ltr">+10</bdi><br>חבר/ה לקבוצה <bdi dir="ltr">−20</bdi><br>אסף <bdi dir="ltr">+50</bdi></p></div>' + look());
    else if (ph === 'whack_end') html('<p class="big">הכי חטפו</p><div class="ofaces">' + toArr(G.top).map(function (p) { return '<img class="px" data-h="' + esc(p) + '" alt="">'; }).join('') + '</div>' +
      (G.best ? '<p>מלך/ת הפטיש: <b>' + esc(nameOf(G.best)) + '</b> · ' + G.bestPts + '</p>' : '') + ptsLine() + look());
    else if (ph === 'half_rev') {
      var p = (G.pts || {})[me.id] || 0;
      html('<div class="ofaces"><img class="px" data-h="' + esc(G.a) + '" alt=""><img class="px" data-h="' + esc(G.b) + '" alt=""></div>' +
        '<p class="big">' + esc(nameOf(G.a)) + ' + ' + esc(nameOf(G.b)) + '</p>' + ((G.a === me.id || G.b === me.id) ? '<p>זה הפרצוף שלכם 😄</p>' : ptsHtml(p)) + look());
    }
    else if (ph === 'drink_rev') {
      var w = toArr(G.win), mineW = w.indexOf(me.id) >= 0;
      if (!G.done) { html('<div class="secret">' + esc(G.text) + '</div><p class="big">סופרים כוסות…</p>' + look()); return; }
      if (mineW) { buzz([100, 60, 100]); sfx('dr|' + G.did, function (a) { a.lose(); }); }
      html('<div class="secret">' + esc(G.text) + '</div>' +
        (w.length ? '<div class="ofaces">' + w.map(function (p) { return '<img class="px" data-h="' + esc(p) + '" alt="">'; }).join('') + '</div><p class="big">' + (mineW ? '🍹 זה את/ה! לגימה!' : w.map(function (p) { return esc(nameOf(p)); }).join(' ו') + (w.length > 1 ? ' שותים!' : ' שותה!')) + '</p>'
          : '<p class="big">אף אחד לא נבחר</p>') + (toArr(G.maj).indexOf(me.id) >= 0 ? '<p>הצבעת כמו הרוב</p>' + ptsHtml(20) : '') + look());
    }
    else return false;
    return true;
  }

  /* the secret game: a word before round 1 and before the mix */
  var popDone = {};
  function secretPop() {
    var k = (G.round || 1) + '|' + (G.qid || G.at || '');
    if (popDone[G.round]) return; popDone[G.round] = 1;
    var d = document.createElement('div'); d.className = 'modal'; d.id = 'spop';
    d.innerHTML = '<div class="panel"><h3>🤫 סוד זה סוד</h3><p>אם עולה סוד שלכם, אל תגלו גם לחברי הקבוצה.</p>' +
      '<p>הקבוצה שלכם כן מצביעה על הסוד שלכם, אבל לא מקבלת נקודות על ההצבעה הזאת. אז לגלות לא יעזור לה, וזה רק הורס את ההפתעה.</p><p>תצביעו כרגיל, שלא יחשדו.</p>' +
      '<button class="btn" id="spok">הבנתי</button></div>';
    if (J.FAM) d.innerHTML = famText(d.innerHTML); document.body.appendChild(d); buzz(60);
    $('spok').addEventListener('click', function () { d.remove(); });
  }

  /* Asaf's bar: he plays like everyone, and runs the evening from the top of the screen */
  var hbar = null;
  function hostBar() {
    if (!BOSS) return;
    if (!hbar) {
      hbar = document.createElement('div'); hbar.className = 'hostbar'; hbar.id = 'hostbar';
      hbar.innerHTML = '<span>👑 השלט שלך</span><button class="hb" id="hbNext">הבא ▶</button><button class="hb alt hide" id="hbSkip">דלג</button><button class="hb alt hide" id="hbBq">שאלת יום הולדת</button><button class="hb alt" id="hbOut">מי עזב?</button>';
      var sec = $('s-game'); sec.insertBefore(hbar, sec.firstChild);
      $('hbNext').addEventListener('click', function () {
        if (Date.now() - nextAt < 700) return; nextAt = Date.now(); buzz(30);
        api('PUT', 'host/next', Date.now()).catch(function () { J.modal('אין חיבור', 'נסו שוב.'); });
      });
      var cmd = function (c) { buzz(30); api('PUT', 'host/cmd', { c: c, t: Date.now() }).catch(function () { J.modal('אין חיבור', 'נסו שוב.'); }); };
      $('hbSkip').addEventListener('click', function () { cmd('skip'); });
      $('hbBq').addEventListener('click', function () { cmd('bq'); });
      $('hbOut').addEventListener('click', whoLeft);
    }
    var drink = G && G.game === 'drink';
    $('hbNext').classList.toggle('hide', !!(G && G.over));
    $('hbSkip').classList.toggle('hide', !drink); $('hbBq').classList.toggle('hide', !drink);
  }

  /* ---------- leaving in the middle: the guest taps "יוצאים", or Asaf takes out someone who left ---------- */
  function leaveBtn() {
    if (BOSS || $('leaveB')) return;
    var b = document.createElement('button'); b.id = 'leaveB'; b.type = 'button'; b.textContent = 'עוזבים את המסיבה? ליציאה מהמשחק';
    b.style.cssText = 'display:block;margin:28px auto 8px;background:none;border:0;color:#9E95C2;font:700 13px/1.2 Rubik,sans-serif;text-decoration:underline';
    $('s-game').appendChild(b);
    b.addEventListener('click', function () {
      if (!confirm('לצאת מהמשחק? הפרצוף שלכם יירד מהמסך. אפשר לחזור בכל רגע.')) return;
      api('DELETE', 'present/' + me.id).then(function () {
        joined = false; last = ''; aKey = ''; aStop(); stopVotes(); b.style.display = 'none';
        html('<div class="panel c"><p class="big">יצאתם מהמשחק</p><p class="small">תודה שבאתם! הפרצוף שלכם כבר לא על המסך.</p></div><button class="hb" id="backIn" style="display:block;margin:18px auto">חזרתי! להצטרף שוב ▶</button>');
        $('backIn').addEventListener('click', function () { b.style.display = ''; checkIn(); });
      }).catch(function () { J.modal('אין חיבור', 'נסו שוב.'); });
    });
  }
  function whoLeft() {
    buzz(30);
    var old = $('outBox'); if (old) { old.remove(); return; }
    var box = document.createElement('div'); box.id = 'outBox';
    box.style.cssText = 'margin:0 0 12px;padding:10px;background:#120A2A;border:3px solid #FFD23F;box-shadow:0 4px 0 #000';
    box.innerHTML = '<p class="small" style="margin:0 0 8px">מי עזב? לחיצה מורידה אותו מהמשחק (אם יחזור ויפתח את הטלפון, הוא נכנס שוב).</p><div id="outList">טוען...</div>';
    hbar.parentNode.insertBefore(box, hbar.nextSibling);
    Promise.all([api('GET', 'present')]).then(function (r) {
      var pres = r[0] || {}, names = (G && G.names) || {};
      var ids = Object.keys(pres).filter(function (p) { return p !== me.id && typeof pres[p] === 'number' && Date.now() - pres[p] < 12 * 3600e3; });
      var list = $('outList'); if (!list) return;
      if (!ids.length) { list.textContent = 'אין אף אחד אחר במשחק כרגע.'; return; }
      list.innerHTML = '';
      ids.sort(function (a, b) { return String(names[a] || a).localeCompare(String(names[b] || b), 'he'); }).forEach(function (p) {
        var nmx = names[p] || '?';
        var bt = document.createElement('button'); bt.className = 'hb alt'; bt.style.margin = '4px'; bt.textContent = nmx + ' ✕';
        bt.addEventListener('click', function () {
          if (!confirm('להוריד את ' + nmx + ' מהמשחק?')) return;
          api('DELETE', 'present/' + p).then(function () { bt.remove(); }).catch(function () { J.modal('אין חיבור', 'נסו שוב.'); });
        });
        list.appendChild(bt);
      });
    }).catch(function () { var l = $('outList'); if (l) l.textContent = 'אין חיבור. נסו שוב.'; });
  }

  /* ---------- Asaf's remote (?boss) ---------- */
  var LABEL = { lobby: 'לובי: מחכים לאורחים', teams: 'הגרלת הקבוצות', intro: 'פתיחת סבב', vote: 'הצבעה', reveal: 'חשיפה', scores: 'טבלת ניקוד',
    final_intro: 'פתיחת הגמר', fvote: 'הגמר: תורך לנחש!', freveal: 'הגמר: חשיפה', end: 'סוף המשחק' };
  var NEXT = { lobby: 'להגריל קבוצות ▶', teams: 'להתחיל ▶', intro: 'FIGHT ▶', vote: 'לסגור את ההצבעה ▶', reveal: 'הבא ▶', scores: 'הבא ▶',
    final_intro: 'להתחיל את הגמר ▶', fvote: 'לסגור את ההצבעה ▶', freveal: 'הבא ▶', end: 'הבא' };
  var bossQ = null;
  function renderBoss() {
    if (G && G.qid !== bossQ) { bossQ = G.qid; bossPick = null; }
    if (!G || !active(G)) {
      html('<div class="bossbar">🎮 השלט של הבוס</div><div class="panel c"><p class="big">מחכים לטלוויזיה</p><p class="small">פתחו את המשחק במחשב. הכפתורים יופיעו כאן.</p></div>');
      return;
    }
    var ph = G.phase, waiting = (ph === 'reveal' || ph === 'freveal') && !G.done;
    var key = ['b', ph, G.qid, G.done ? 1 : 0, ph === 'fvote' ? bossPick : '', G.seq].join('|');
    if (key === last && $('bnext')) { bossCount(); return; }
    last = key;
    var detail = ph === 'vote' ? (G.n > 1 ? 'מיקסר · ' : '') + 'סוד ' + (G.qn || '') + ' מתוך ' + (G.qt || '') : ph === 'fvote' || ph === 'final_intro' ? TNAME[G.fin] + ' נגד הבוס' : '';
    var body = '<div class="bossbar">🎮 השלט של הבוס</div><div class="panel c"><p class="big">' + (LABEL[ph] || ph) + '</p>' +
      (detail ? '<p class="small">' + detail + '</p>' : '') + '<p class="small" id="bcount"></p></div>';
    if (ph === 'vote' || ph === 'fvote') body += '<div class="secret">' + esc(G.text) + '</div>';
    if (ph === 'fvote') {
      body += '<p class="ask">של מי הסוד? הניחוש שלך</p><div class="grid" id="bgrid">' + toArr(G.faces).map(function (p) {
        return '<button class="face' + (p === bossPick ? ' sel' : '') + '" data-p="' + esc(p) + '"><img class="px" data-h="' + esc(p) + '" alt=""><span>' + esc(nameOf(p)) + '</span></button>';
      }).join('') + '</div>';
    }
    body += '<button class="btn huge" id="bnext"' + (waiting || ph === 'end' ? ' disabled' : '') + '>' + (waiting ? 'רגע, זה עוד רץ…' : NEXT[ph] || 'הבא ▶') + '</button>' +
      '<p class="small">הכפתור עושה מה שרווח עושה במחשב.</p>';
    html(body);
    $('bnext').addEventListener('click', function () {
      if (Date.now() - nextAt < 700) return; nextAt = Date.now(); buzz(30);
      api('PUT', 'host/next', Date.now()).catch(function () { J.modal('אין חיבור', 'נסו שוב.'); });
    });
    var bg = $('bgrid');
    if (bg) bg.addEventListener('click', function (e) {
      var b = e.target.closest('.face'); if (!b) return;
      bossPick = b.getAttribute('data-p'); buzz(20);
      api('PUT', 'boss/' + G.qid, bossPick).catch(function () {});
      bg.querySelectorAll('.face').forEach(function (x) { x.classList.toggle('sel', x === b); });
    });
    if ((ph === 'vote' || ph === 'fvote') && vQid !== G.qid) {
      if (vSub) vSub.close();
      vQid = G.qid; votes = {};
      vSub = db.listen('votes/' + G.qid, function (v) { votes = v || {}; bossCount(); });
    } else if (ph !== 'vote' && ph !== 'fvote') stopVotes();
    bossCount();
  }
  function bossCount() {
    var el = $('bcount'); if (!el || !G) return;
    if (G.phase !== 'vote' && G.phase !== 'fvote') { el.textContent = ''; return; }
    var ids = Object.keys(G.teams || {}).filter(function (p) { return G.phase === 'vote' || G.teams[p] === G.fin; });
    var n = ids.filter(function (p) { return toArr(votes[p]).length >= (G.n || 1); }).length;
    el.textContent = 'הצביעו ' + n + ' מתוך ' + ids.length;
  }
})();
