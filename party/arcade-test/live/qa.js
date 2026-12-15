/* QA page: the real TV (live, /test corner of the real server) and 8 real phone pages, each driven by a small agent
   that taps its own phone screen like a guest would. Starts at the last vote, after every arcade game was played. */
(function () {
  'use strict';
  var NP = +(new URLSearchParams(location.search).get('np') || 8), V = Date.now();
  var L = document.getElementById('log'), lines = [], errs = [], bad = [], tl = [];
  function log(s) { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + s); if (lines.length > 400) lines.shift(); }
  function paint() { if (paint.n = (paint.n || 0) + 1, paint.n % 4) return; L.textContent = 'SCENE ' + scn() + ' | phones ' + phones.filter(function (p) { return p.ok; }).length + '/' + NP + ' | ERR ' + errs.length + ' | BAD ' + bad.length + '\n' +
    (errs.length ? 'ERRORS:\n' + errs.slice(-6).join('\n') + '\n' : '') + (bad.length ? 'BAD:\n' + bad.slice(-6).join('\n') + '\n' : '') + 'TIMELINE: ' + tl.join(' > ') + '\n' + lines.slice(-8).join('\n'); }
  var FACES = (window.LIVE_FACES || []).slice(0, NP);
  var tvF = document.getElementById('tv'); tvF.src = 'live.html?nobots&v=' + V;
  var tvW = function () { return tvF.contentWindow; }, D = function () { var w = tvW(); return w && w.SF_DEBUG; };
  function scn() { try { return D() ? D().scene() : '-'; } catch (e) { return '?'; } }
  var phones = [];
  for (var i = 0; i < NP; i++) {
    var f = FACES[i] || { name: 'אורח ' + i, head: '' }, id = 'qa' + i, name = i === 0 ? 'אסף טל' : f.name + ' בדיקה';
    var box = document.createElement('div'); box.className = 'ph';
    var fr = document.createElement('iframe'); fr.name = 'qa:' + JSON.stringify({ id: id, name: name, group: i % 2 ? 'home' : 'bezalel', head: f.head, done: '1' });
    box.appendChild(fr); var lb = document.createElement('b'); lb.textContent = name; box.appendChild(lb);
    document.getElementById('phs').appendChild(box);
    phones.push({ i: i, id: id, name: name, first: name.split(' ')[0], f: fr, head: f.head, boss: i === 0, ok: false });
  }
  function put(path, v) { var w = tvW(); return w.LIVE.db.put(path, v); }
  function watchErr(w, who) {
    try { w.addEventListener('error', function (e) { errs.push(who + ': ' + (e.message || e)); }); var ce = w.console.error; w.console.error = function () { errs.push(who + ' console.error ' + Array.prototype.join.call(arguments, ' ').slice(0, 200)); ce.apply(w.console, arguments); }; } catch (x) {}
  }
  /* 1. the TV loads; the agents sign up; their phones open */
  tvF.onload = function () {
    var w = tvW(); watchErr(w, 'TV');
    var pn = w.document.getElementById('livePanel'); if (pn) pn.style.display = 'none';
    log('TV loaded'); waitFor(function () { return D() && w.LIVE; }, function () {
      w.LIVE.resetGame().then(function () {
        return Promise.all(phones.map(function (p) { return put('players/' + p.id, { name: p.name, group: p.i % 2 ? 'home' : 'bezalel', head: p.head, ts: Date.now(), v: 2 }); }));
      }).then(function () {
        log('agents signed up');
        phones.forEach(function (p, k) { setTimeout(function () { p.f.onload = function () { p.ok = true; watchErr(p.f.contentWindow, p.id); }; p.f.src = 'phone/index.html?test' + (p.boss ? '&boss' : '') + '&v=' + V; }, k * 400); });
        setTimeout(startFinal, 9000);
      });
    });
  };
  function waitFor(c, f) { var iv = setInterval(function () { try { if (c()) { clearInterval(iv); f(); } } catch (e) {} }, 300); }
  /* 2. jump to the moment every arcade game has been played: the next vote is the last one */
  function startFinal() {
    var d = D(); ['sumo', 'whack', 'half', 'drink', 'sf'].forEach(function (k) { d.AR.played[k] = 1; });
    Object.keys(d.AR.played).forEach(function (k) { d.AR.played[k] = Math.max(1, d.AR.played[k] || 0); });
    log('present on TV: ' + d.present && Object.keys(d.present() || {}).length);
    d.go('menu'); log('final vote started');
    setInterval(agents, 260);
  }
  /* 3. the agents */
  var pending = {}, last = '';
  function fire(w, el, type, o) { el.dispatchEvent(new w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true }, o || {}))); }
  function norm(s) { return String(s || '').replace(/\s+/g, ''); }
  function agents() {
    var s = scn(); if (s !== last) { tl.push(s); last = s; log('scene ' + s); }
    phones.forEach(function (ph) { if (!ph.ok) return; try { agent(ph, s); } catch (e) { errs.push(ph.id + ' agent ' + e.message); } });
    paint();
  }
  function agent(ph, s) {
    var w = ph.f.contentWindow, d = w.document, $ = function (q) { return d.querySelector(q); };
    var sp = $('#spop'); if (sp && $('#spok')) { fire(w, $('#spok'), 'click'); return; }
    var on = d.querySelector('.screen.on') || d.body, tx = on ? on.innerText || on.textContent || '' : '', mt = tx.match(/.{0,40}(undefined|NaN|\[object).{0,40}/);
    if (mt) { var m = ph.id + ' @' + s + ': ' + mt[0].replace(/\s+/g, ' '); if (bad.indexOf(m) < 0) bad.push(m); }
    if (s === 'menu') { if (!ph.voted) { var g = d.querySelectorAll('.gbtn:not([disabled])'); if (g.length) { ph.voted = 1; fire(w, g[ph.i % g.length], 'click'); } } return; }
    var hold = $('#hold'); if (hold && !hold.classList.contains('on')) { fire(w, hold, 'pointerdown'); return; }
    var boom = $('#boom'); if (boom && boom.classList.contains('ready') && !ph.boomed) { ph.boomed = 1; fire(w, boom, 'click'); log('Asaf pressed self-destruct'); return; }
    var pov = $('#pov');
    if (s === 'son_escape' && pov && !$('#shut')) {
      var frz = $('#frz'), frozen = frz && frz.style.display === 'block', warn = $('#strip') && /yel/.test($('#strip').className);
      if (frozen || warn) return;
      if (Math.random() < 0.7) fire(w, pov, 'pointerdown');
      return;
    }
    var shut = $('#shut');
    if (shut && !shut.disabled) { var sm = ($('#sm') || {}).textContent || ''; if (/רץ אלי/.test(sm) || (/מתקרב/.test(sm) && Math.random() < 0.15)) fire(w, shut, 'pointerdown'); return; }
    var brt = $('#brt'), brh = $('#brh');
    if (s === 'son_bridge' && brt && brt.textContent) {
      var ord = brh.textContent + '|' + brt.textContent, now = Date.now();
      if (pending[ph.id] && pending[ph.id].ord === ord && now - pending[ph.id].at < 7000) return;
      pending[ph.id] = { ord: ord, at: now };
      var mm = brh.textContent.match(/^תגידו ל(.+):$/), self = /^תעשו בעצמכם/.test(brh.textContent);
      var tgt = self ? ph : phones.filter(function (p) { return p.ok && p.first === (mm && mm[1]); })[0];
      if (!tgt) { bad.push(ph.id + ' bridge: no target for ' + brh.textContent); return; }
      setTimeout(function () { doOrder(tgt, brt.textContent); }, 1200 + Math.random() * 1800);
    }
  }
  function doOrder(ph, say) {
    if (scn() !== 'son_bridge') return;
    var w = ph.f.contentWindow, d = w.document, ctls = Array.prototype.slice.call(d.querySelectorAll('.snctl,.snbtn'));
    var find = function (n) { return ctls.filter(function (c) { return c.classList.contains('snbtn') ? norm(c.textContent) === norm(n) : norm((c.querySelector('small') || {}).textContent).replace('⬆', '') === norm(n); })[0]; };
    var m, c;
    if ((m = say.match(/^לסובב את (.+) ל-(\d)$/))) { c = find(m[1]); if (!c) return miss(ph, say); var dial = c.querySelector('.sndial'), nv = c.querySelector('b');
      (function tap(j) { if (j < 7 && nv.textContent !== m[2]) { fire(w, dial, 'pointerdown'); setTimeout(function () { tap(j + 1); }, 280); } })(0); }
    else if ((m = say.match(/^(להדליק|לכבות) את (.+)$/))) { c = find(m[2]); if (!c) return miss(ph, say); var sw = c.querySelector('.snsw'), want = m[1] === 'להדליק'; if (sw.classList.contains('on') !== want) fire(w, sw, 'pointerdown'); }
    else if ((m = say.match(/^למשוך את (.+) עד הסוף$/))) { c = find(m[1]); if (!c) return miss(ph, say); var lv = c.querySelector('.snlev'); fire(w, lv, 'pointerdown', { clientY: 200 }); fire(w, lv, 'pointermove', { clientY: 0 }); fire(w, lv, 'pointerup', { clientY: 0 }); }
    else if ((m = say.match(/^ללחוץ פעמיים על (.+)$/))) { c = find(m[1]); if (!c) return miss(ph, say); fire(w, c, 'pointerdown'); setTimeout(function () { fire(w, c, 'pointerdown'); }, 350); }
    else if ((m = say.match(/^ללחוץ על (.+)$/))) { c = find(m[1]); if (!c) return miss(ph, say); fire(w, c, 'pointerdown'); }
    else bad.push('unparsed order: ' + say);
  }
  function miss(ph, say) { bad.push(ph.id + ' has no control for: ' + say); }
  window.QA = { phones: phones, errs: errs, bad: bad, tl: tl, D: D, log: log };
})();
