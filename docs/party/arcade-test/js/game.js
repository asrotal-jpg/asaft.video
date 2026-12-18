/* SECRET FIGHTER · the TV side. Runs locally in Chrome, talks to Firebase; the guests vote on their phones. */
(function () {
  'use strict';

  /* ============================================================ config */
  var Q = new URLSearchParams(location.search);
  var CFG = Object.assign({
    db: 'https://asaf-party-game-default-rtdb.europe-west1.firebasedatabase.app',
    voteSecs: 30, mixSecs: 45, finalSecs: 30, r1Max: 10, r2Max: 5, hp: 2, musicVol: 0.5
  }, window.SF_CONFIG || {});
  if (Q.get('db')) CFG.db = Q.get('db');
  if (Q.has('test')) CFG.db = CFG.db.replace(/\/+$/, '') + '/test';
  var FAM = Q.has('fam'); if (FAM) CFG.db = CFG.db.replace(/\/+$/, '') + '/fam';
  if (Q.get('secs')) CFG.voteSecs = CFG.mixSecs = CFG.finalSecs = +Q.get('secs');
  if (Q.get('r1')) CFG.r1Max = +Q.get('r1');
  if (Q.get('r2')) CFG.r2Max = +Q.get('r2');
  var DEMO = Q.has('demo');
  var db = DEMO ? fakeDb() : SFDB(CFG.db, { mux: true });

  var W = 768, H = 432, K = 2, SFOOT = 414, BARY = 250, PLATEY = 282, FRONT = 418, BACK = 392;
  var stage = document.getElementById('stage'), cv = document.getElementById('cv'), ov = document.getElementById('ov');
  var ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  function fit() { var s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')'; }
  addEventListener('resize', fit); fit();
  function now() { return performance.now(); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function toArr(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.filter(function (x) { return x != null; });
    if (typeof v === 'object') return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; });
    return [v];
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ============================================================ content */
  function loadContent() {
    if (window.SF_CONTENT) return window.SF_CONTENT;
    if (window.SF_CONTENT_X) {
      var bin = atob(window.SF_CONTENT_X), key = 'SECRET-FIGHTER-ASAF-2026', bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ key.charCodeAt(i % key.length);
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    return { r1: [], r2: [], r3: [], couples: [] };
  }
  var CONTENT = FAM ? { r1: [], r2: [], r3: [], couples: [] } : loadContent();
  /* family stories arrive with each sign-up, lightly scrambled; the first of each person's two opens the game, the second waits for the final */
  var FKEY = 'SECRET-FIGHTER-ASAF-2026';
  function unfam(t) { try { var b = atob(t), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i) ^ FKEY.charCodeAt(i % FKEY.length); return new TextDecoder().decode(u); } catch (e) { return ''; } }
  function famStories(pid, rec) {
    var st = (rec.stories || []).map(unfam).filter(function (x) { return x && x.trim(); });
    ['r1', 'r3'].forEach(function (k) { CONTENT[k] = CONTENT[k].filter(function (q) { return q.owner !== pid; }); });
    if (st[0]) CONTENT.r1.push({ id: 'f1_' + pid, text: st[0].trim(), owner: pid });
    if (st[1]) CONTENT.r3.push({ id: 'f3_' + pid, text: st[1].trim(), owner: pid });
    var seed = function (q) { var h = 0; for (var i = 0; i < q.id.length; i++) h = (h * 31 + q.id.charCodeAt(i)) | 0; return h; };
    CONTENT.r1.sort(function (a, b) { return seed(a) - seed(b); }); CONTENT.r3.sort(function (a, b) { return seed(a) - seed(b); });
  }

  /* family night: these pairs always land on opposite teams (Asaf's ask, 18.12) */
  function famCouples() {
    var find = function (re) { return presentIds().filter(function (p) { return re.test((P[p].name || '').trim()); })[0]; };
    return [[find(/^(מיה|מאיה)/), find(/^רועי/)], [find(/^(אורלי|אמא)/), find(/^(יואב|אבא)/)]].filter(function (c) { return c[0] && c[1]; });
  }
  /* ============================================================ assets */
  var A = {}, MF = Object.assign({}, window.SF_ASSETS || {}, window.AR_ASSETS || {});
  function loadAssets() {
    return Promise.all(Object.keys(MF).map(function (n) {
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () { A[n] = im; res(); };
        im.onerror = function () { console.warn('missing asset', n); res(); };
        im.src = MF[n].src || ('assets/' + n + '.png');
      });
    }));
  }
  function spr(name, x, y, o) {
    var im = typeof name === 'string' ? A[name] : name; if (!im) return;
    o = o || {}; var s = o.s == null ? K : o.s, w = im.width * s, h = im.height * s;
    ctx.save(); if (o.a != null) ctx.globalAlpha = clamp(o.a, 0, 1);
    if (o.flip || o.rot) {
      ctx.translate(Math.round(x + w / 2), Math.round(y + h / 2));
      if (o.rot) ctx.rotate(o.rot);
      if (o.flip) ctx.scale(-1, 1);
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
    } else ctx.drawImage(im, Math.round(x), Math.round(y), w, h);
    ctx.restore();
  }
  function sprC(name, cx, y, o) { var im = A[name]; if (!im) return; var s = o && o.s != null ? o.s : K; spr(name, cx - im.width * s / 2, y, o); }
  function num(text, key, x, y, align, s) {
    var im = A[key], m = MF[key]; if (!im || !m) return;
    s = s || K; text = String(text);
    var adv = m.adv * s, w = (text.length - 1) * adv + m.cw * s;
    var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    for (var i = 0; i < text.length; i++) {
      var g = m.glyphs.indexOf(text[i]); if (g < 0) continue;
      ctx.drawImage(im, g * m.cw, 0, m.cw, m.ch, Math.round(x0 + i * adv), Math.round(y), m.cw * s, m.ch * s);
    }
  }

  /* ============================================================ sound */
  var AC = null, muted = false;
  function ac() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} return AC; }
  function tone(f, dur, type, vol, f2, delay) {
    var c = ac(); if (muted || !c) return; var t = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain(); o.type = type || 'square';
    o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, lp, delay) {
    var c = ac(); if (muted || !c) return; var t = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur);
    var b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = lp || 2000; g.gain.value = vol || 0.3;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
  }
  var SFX = {
    coin: function () { tone(988, 0.07, 'square', 0.1); tone(1319, 0.14, 'square', 0.1, 0, 0.07); },
    hit: function () { noise(0.16, 0.55, 1400); tone(160, 0.2, 'square', 0.28, 55); },
    fall: function () { tone(420, 0.35, 'square', 0.1, 110); },
    tick: function () { tone(1900, 0.03, 'square', 0.07); },
    buzz: function () { tone(110, 0.55, 'sawtooth', 0.2); },
    whoosh: function () { noise(0.35, 0.22, 3500); },
    ko: function () { tone(95, 0.7, 'sawtooth', 0.3, 38); noise(0.45, 0.45, 700); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.16, 'square', 0.12, 0, i * 0.11); }); },
    fight: function () { noise(0.25, 0.5, 900); tone(220, 0.3, 'square', 0.22, 330); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.22, 'square', 0.12, 0, i * 0.16); }); }
  };
  var music = { cur: null };
  function playMusic(name) {
    var e = document.getElementById('m_' + name); if (!e || music.cur === e) return;
    var old = music.cur; music.cur = e;
    if (old) fade(old, 0, 700, function () { old.pause(); });
    try { e.currentTime = 0; } catch (x) {}
    e.volume = 0; e.muted = muted;
    var p = e.play(); if (p && p.catch) p.catch(function () {});
    fade(e, CFG.musicVol, 900);
  }
  function fade(e, to, ms, done) {
    var from = e.volume, t0 = now();
    (function step() {
      var k = clamp((now() - t0) / ms, 0, 1); e.volume = clamp(from + (to - from) * k, 0, 1);
      if (k < 1) setTimeout(step, 30); else if (done) done();
    })();
  }
  function duck(on) { if (music.cur) fade(music.cur, on ? CFG.musicVol * 0.35 : CFG.musicVol, 400); }

  /* ============================================================ players */
  var P = {}, present = {};
  var TK = ['red', 'blue', 'green', 'yellow'];
  var TC = { red: ['#FF2E4D', '#B3122E'], blue: ['#29ADFF', '#1A6FB0'], green: ['#1FD15A', '#0E8A35'], yellow: ['#FFD23F', '#C49A00'] };
  var TNAME = { red: 'האדומים', blue: 'הכחולים', green: 'הירוקים', yellow: 'הצהובים' };

  function band(img, rows) {
    var c = canvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0);
    var y0 = Math.round(img.height * 0.27), d = x.getImageData(0, y0, img.width, rows), p = d.data;
    for (var i = 0; i < p.length; i += 4) if (p[i + 3] > 0 && p[i] + p[i + 1] + p[i + 2] > 40) { p[i] = 255; p[i + 1] = 244; p[i + 2] = 224; p[i + 3] = 255; }
    x.putImageData(d, 0, y0); return c;
  }
  function shrink(img, s) {
    var w = Math.max(8, Math.round(img.width * s)), h = Math.max(8, Math.round(img.height * s)), W2 = w + 2, H2 = h + 2;
    var c = canvas(W2, H2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 1, 1, w, h);
    var d = x.getImageData(0, 0, W2, H2), p = d.data, on = new Uint8Array(W2 * H2), i;
    for (i = 0; i < W2 * H2; i++) { on[i] = p[i * 4 + 3] > 110 ? 1 : 0; p[i * 4 + 3] = on[i] ? 255 : 0; }
    for (var y = 0; y < H2; y++) for (var xx = 0; xx < W2; xx++) {
      var k = y * W2 + xx; if (on[k]) continue;
      if ((xx > 0 && on[k - 1]) || (xx < W2 - 1 && on[k + 1]) || (y > 0 && on[k - W2]) || (y < H2 - 1 && on[k + W2])) { p[k * 4] = p[k * 4 + 1] = p[k * 4 + 2] = 0; p[k * 4 + 3] = 255; }
    }
    x.putImageData(d, 0, 0); return c;
  }
  var famDup = {};
  function addPlayer(pid, rec) {
    if (!rec || !rec.name) return;
    if (FAM) {
      var dn = String(rec.name).trim(), dRank = [(rec.stories && rec.stories.length) ? 1 : 0, rec.ts || 0];
      var dOld = famDup[dn];
      if (dOld && dOld.pid !== pid) {
        if (dOld.r[0] > dRank[0] || (dOld.r[0] === dRank[0] && dOld.r[1] >= dRank[1])) return;
        delete P[dOld.pid];
        ['r1', 'r3'].forEach(function (k) { CONTENT[k] = CONTENT[k].filter(function (q) { return q.owner !== dOld.pid; }); });
      }
      famDup[dn] = { pid: pid, r: dRank };
    }
    var pl = P[pid] || (P[pid] = { pid: pid });
    pl.name = String(rec.name).trim(); pl.group = rec.group || 'home';
    pl.first = pl.name.split(/\s+/)[0];
    if (FAM) famStories(pid, rec);
    if (rec.head && rec.head !== pl.src) {
      pl.src = rec.head;
      var im = new Image();
      im.onload = function () { pl.head = im; pl.small = shrink(im, 0.52); pl.mini = band(pl.small, 3); cache = {}; };
      im.src = rec.head;
    }
    names();
    if (present[pid] != null && G.tk.length && !G.teams[pid] && isPresent(pid)) joinLate(pid);
  }
  function names() {
    var count = {};
    Object.keys(P).forEach(function (k) { count[P[k].first] = (count[P[k].first] || 0) + 1; });
    Object.keys(P).forEach(function (k) {
      var pl = P[k], parts = pl.name.split(/\s+/);
      pl.show = count[pl.first] > 1 && parts[1] ? pl.first + ' ' + parts[1].charAt(0) + '׳' : pl.first;
    });
  }
  function nm(pid) { var p = P[pid]; return p ? p.show || p.first : '?'; }
  function isPresent(p) { var v = present[p]; return !!P[p] && v != null && (typeof v !== 'number' || Date.now() - v < 12 * 3600e3); }
  function presentIds() { return Object.keys(present).filter(isPresent); }
  var placeholder = null;
  function placeholderHead() {
    if (placeholder) return placeholder;
    var c = canvas(36, 44), x = c.getContext('2d');
    pxEll(x, 18, 22, 17, 21, '#000'); pxEll(x, 18, 22, 15, 19, '#3A2F5C');
    x.fillStyle = '#FFE14A'; x.font = '800 22px Rubik'; x.textAlign = 'center'; x.fillText('?', 18, 30);
    return (placeholder = c);
  }

  /* ============================================================ fighters */
  var cache = {};
  function bbox(c) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (var y = 0; y < c.height; y++) for (var x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  function rot(c) {
    var r = canvas(c.height, c.width), x = r.getContext('2d'); x.imageSmoothingEnabled = false;
    x.translate(0, c.width); x.rotate(-Math.PI / 2); x.drawImage(c, 0, 0);
    r._bb = bbox(r); return r;
  }
  function drawBB(c, cx, foot, flip) {
    var bb = c._bb; if (!bb || bb.x1 < 0) return;
    var mid = (bb.x0 + bb.x1 + 1) / 2;
    ctx.save();
    if (flip) { ctx.translate(Math.round(cx), 0); ctx.scale(-1, 1); ctx.translate(-Math.round(cx), 0); }
    ctx.drawImage(c, Math.round(cx - mid), Math.round(foot - bb.y1 - 1));
    ctx.restore();
  }
  function mini(pid, team, pose, bare) {
    var key = 'm|' + pid + '|' + team + '|' + pose + (bare ? '|b' : ''); if (cache[key]) return cache[key];
    var b = A['mini_' + team + '_' + pose + '_body'], a = A['mini_' + team + '_' + pose + '_arms'];
    if (!b) return null;
    var c = canvas(80, 116), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(b, 0, 0, 80, 116);
    var pl = P[pid], hd = (pl && pl.mini) || placeholderHead();
    x.drawImage(hd, 30 - Math.round(hd.width / 2), 82 - hd.height);
    if (isHost(pid) && A.crown) x.drawImage(A.crown, 21, 82 - hd.height - 7);
    if (!bare && a) x.drawImage(a, 0, 0, 80, 116);
    if (pl && pl.mini) cache[key] = c;
    return c;
  }
  function lyingMini(pid, team) {
    var key = 'l|' + pid + '|' + team; if (cache[key]) return cache[key];
    var c = mini(pid, team, 'guard', true); if (!c) return null;
    var r = rot(c); if (P[pid] && P[pid].mini) cache[key] = r;
    return r;
  }
  function drawMini(pid, team, pose, cx, foot, o) {
    o = o || {};
    ctx.save(); if (o.a != null) ctx.globalAlpha = clamp(o.a, 0, 1);
    if (o.lying) { var r = lyingMini(pid, team); if (r) drawBB(r, cx, foot, o.flip); }
    else {
      var c = mini(pid, team, pose);
      if (c) {
        if (o.flip) { ctx.translate(Math.round(cx + 30), Math.round(foot - 110)); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0); }
        else ctx.drawImage(c, Math.round(cx - 30), Math.round(foot - 110));
      }
    }
    ctx.restore();
  }

  /* the secret: a big fighter, masked until the reveal, then the owner's real head (wounded when hit) */
  var BIG = { big_guard: [20, 8], big_hurt: [21, 9], big_win: [20, 22] };
  function pxEll(x, cx, cy, rx, ry, col) {
    x.fillStyle = col;
    for (var dy = -ry; dy <= ry; dy++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy / (ry * ry)))); x.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1); }
  }
  function wounds(x, hx, hy, hw, hh) {
    var ex = hx + hw * 0.34, ey = hy + hh * 0.5;
    pxEll(x, ex, ey, Math.round(hw * 0.15), Math.round(hh * 0.1), 'rgba(34,6,52,0.82)');
    pxEll(x, ex, ey, Math.round(hw * 0.09), Math.round(hh * 0.055), 'rgba(120,44,150,0.9)');
    var bx = hx + hw * 0.62, by = hy + hh * 0.17;
    pxEll(x, bx, by, 7, 6, '#000'); pxEll(x, bx, by, 6, 5, '#FF4F66'); x.fillStyle = '#FFD0D6'; x.fillRect(Math.round(bx - 3), Math.round(by - 3), 2, 2);
    var cx = Math.round(hx + hw * 0.7), cy = Math.round(hy + hh * 0.68), i;
    for (i = -6; i <= 6; i++) { x.fillStyle = '#000'; x.fillRect(cx + i - 1, cy + i - 1, 5, 5); x.fillRect(cx + i - 1, cy - i - 1, 5, 5); }
    for (i = -6; i <= 6; i++) { x.fillStyle = '#F4C98E'; x.fillRect(cx + i, cy + i, 3, 3); x.fillRect(cx + i, cy - i, 3, 3); }
    x.fillStyle = '#C98B5E'; x.fillRect(cx, cy, 3, 3);
    var nx = Math.round(hx + hw * 0.47), ny = Math.round(hy + hh * 0.66);
    x.fillStyle = '#C4123A'; x.fillRect(nx, ny, 2, 7); x.fillRect(nx - 1, ny + 6, 4, 3);
  }
  function secretSprite(state, pid) {
    var key = 's|' + state + '|' + (pid || ''); if (cache[key]) return cache[key];
    if (state === 'dead') { var h = secretSprite('hurt', pid); if (!h) return null; var r = rot(h); if (h._ok) cache[key] = r; return r; }
    var bn = state === 'hurt' ? 'big_hurt' : state === 'won' ? 'big_win' : 'big_guard', b = A[bn], meta = BIG[bn];
    if (!b) return null;
    var c = canvas(180, 214), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    var ax = 84, ay = 210, by = ay - b.height * K, ok = true;
    x.drawImage(b, ax - meta[0] * K, by, b.width * K, b.height * K);
    if (state === 'mask') {
      var m = A.mask; if (m) x.drawImage(m, ax - m.width, by + meta[1] * K - m.height * K + 8, m.width * K, m.height * K);
    } else {
      var pl = P[pid], hd = pl && pl.head; if (!hd) { hd = placeholderHead(); ok = false; }
      var hx = Math.round(ax - hd.width / 2), hy = by + meta[1] * K - hd.height + 6;
      x.drawImage(hd, hx, hy);
      if (state === 'hurt') wounds(x, hx, hy, hd.width, hd.height);
    }
    c._ok = ok; c._bb = bbox(c);
    if (ok) cache[key] = c;
    return c;
  }
  function drawSecret(state, pid, cx, foot, o) {
    o = o || {}; var c = secretSprite(state, pid); if (!c) return;
    if (state === 'dead') { drawBB(c, cx + (o.dx || 0), foot, o.flip); return; }
    ctx.save();
    if (o.flip) { ctx.translate(Math.round(cx), 0); ctx.scale(-1, 1); ctx.translate(-Math.round(cx), 0); }
    ctx.drawImage(c, Math.round(cx - 84 + (o.dx || 0)), Math.round(foot - 210));
    ctx.restore();
  }

  /* ============================================================ effects */
  function segBar(n, lost, cx, y, segW, h) {
    segW = segW || 22; h = h || 12; var w = n * (segW + 4) + 4, x = Math.round(cx - w / 2);
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h + 4);
    for (var i = 0; i < n; i++) {
      var sx = x + 2 + i * (segW + 4);
      ctx.fillStyle = i < lost ? '#C4123A' : '#FFE14A'; ctx.fillRect(sx, y + 2, segW, h);
      if (i >= lost) { ctx.fillStyle = '#FFF6B0'; ctx.fillRect(sx, y + 2, segW, 3); }
    }
  }
  function burst(cx, cy, size, colors, n, r0) {
    colors = colors || ['#000000', '#FF2E4D', '#FFE14A', '#FFFFFF']; n = n || 9; r0 = r0 || 0;
    colors.forEach(function (col, i) {
      var k = 1 - i * 0.22, ro = size * k, ri = ro * 0.48; ctx.fillStyle = col; ctx.beginPath();
      for (var j = 0; j < n * 2; j++) { var r = j % 2 ? ri : ro, a = r0 + i * 0.12 + j * Math.PI / n; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      ctx.closePath(); ctx.fill();
    });
  }
  function star(cx, cy, r, col) {
    ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath();
    for (var j = 0; j < 10; j++) { var rr = j % 2 ? r * 0.45 : r, a = -Math.PI / 2 + j * Math.PI / 5; ctx.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  function dizzy(cx, cy, t) { for (var i = 0; i < 3; i++) { var a = t / 300 + i * 2.1; star(cx + 16 * Math.cos(a), cy + 6 * Math.sin(a), 7, '#FFE14A'); } }
  function sweat(x, y) { ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, 6, 10); ctx.fillRect(x - 3, y + 3, 10, 8); ctx.fillStyle = '#9FE8FF'; ctx.fillRect(x, y, 4, 8); ctx.fillRect(x - 2, y + 4, 8, 6); ctx.fillStyle = '#fff'; ctx.fillRect(x, y + 1, 2, 2); }
  function bg(name, dark) {
    spr(name, 0, 0);
    if (dark) { ctx.fillStyle = 'rgba(8,4,24,' + dark + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* ============================================================ overlay */
  function clearOv() { ov.innerHTML = ''; }
  function el(cls, html, style) { var d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; if (style) d.setAttribute('style', style); ov.appendChild(d); return d; }
  var toastT = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; stage.appendChild(t); }
    t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT);
    toastT = setTimeout(function () { t.style.display = 'none'; }, 3500);
  }
  function bubble(text, style, extra) {
    var b = el('bubble' + (style && style !== 'night' ? ' ' + style : '') + (extra ? ' ' + extra : ''), esc(text));
    return b.offsetTop + b.offsetHeight;
  }

  /* ============================================================ game state */
  var G = { sid: null, phase: 'boot', round: 0, teams: {}, tk: [], score: {}, shown: null, q: null, qi: 0, rq: [], used: {}, votes: {}, boss: null, fin: null, hp: { team: CFG.hp, boss: CFG.hp }, seq: 0, extra: {} };
  function members(t) { return Object.keys(G.teams).filter(function (p) { return G.teams[p] === t && isPresent(p); }).sort(); }
  function shownNames() { var o = {}; Object.keys(P).forEach(function (k) { o[k] = nm(k); }); return o; }
  function pub(extra) {
    G.seq++; G.extra = extra || {};
    var g = Object.assign({ phase: G.phase, round: G.round, teams: G.teams, names: shownNames(), score: G.score, seq: G.seq, game: AR.game, host: HOST, ps: AR.ps, at: Date.now() }, G.extra);
    return db.put('game', g).catch(function (e) { console.warn('publish failed', e); toast('אין חיבור לשרת · מנסה שוב'); });
  }
  var SAVE_KEY = DEMO ? 'sf_tv_demo_v1' : 'sf_tv_save_v1';
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ at: Date.now(), sid: G.sid, score: G.score, used: G.used, teams: G.teams, tk: G.tk, round: G.round, qi: G.qi,
        rq: G.rq.map(function (q) { return q.id; }), fin: G.fin, hp: G.hp, ar: AR, host: HOST }));
    } catch (e) {}
  }
  function loadSave() {
    try { var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && Date.now() - s.at < 12 * 3600e3) return s; } catch (e) {}
    return null;
  }
  function restore(s) {
    G.sid = s.sid || Date.now().toString(36); G.score = s.score || {}; G.used = s.used || {}; G.teams = s.teams || {}; G.tk = s.tk || []; G.round = s.round || 1; G.qi = s.qi || 0;
    var byId = {};
    (CONTENT.r1 || []).concat(CONTENT.r2 || [], CONTENT.r3 || []).forEach(function (q) { byId[q.id] = q; });
    G.rq = (s.rq || []).map(function (id) { return byId[id]; }).filter(Boolean);
    G.fin = s.fin || null; G.hp = s.hp || { team: CFG.hp, boss: CFG.hp };
    if (s.ar) Object.assign(AR, s.ar); if (s.host && !HOST) HOST = s.host;
  }

  /* ----- the team draw: both groups in every team, couples apart ----- */
  function drawTeams1() {
    var ids = presentIds(), T = ids.length >= 12 ? 4 : ids.length >= 9 ? 3 : 2;
    G.tk = TK.slice(0, T);
    var bez = shuffle(ids.filter(function (p) { return P[p].group === 'bezalel'; }));
    var home = shuffle(ids.filter(function (p) { return P[p].group !== 'bezalel'; }));
    var big = bez.length >= home.length ? bez : home, small = big === bez ? home : bez, L = [];
    while (big.length || small.length) { if (big.length) L.push(big.shift()); if (small.length) L.push(small.shift()); }
    var teams = G.tk.map(function () { return []; });
    L.forEach(function (p, i) { var r = Math.floor(i / T), k = i % T; teams[r % 2 ? T - 1 - k : k].push(p); });
    var where = function (p) { for (var i = 0; i < T; i++) if (teams[i].indexOf(p) >= 0) return i; return -1; };
    var couples = (FAM ? famCouples() : CONTENT.couples || []).filter(function (c) { return c && c.length === 2; });
    for (var pass = 0; pass < 3; pass++) couples.forEach(function (cp) {
      var a = cp[0], b = cp[1], ta = where(a), tb = where(b);
      if (ta < 0 || ta !== tb) return;
      var order = shuffle(G.tk.map(function (x, i) { return i; }));
      for (var n = 0; n < order.length; n++) {
        var i = order[n]; if (i === ta) continue;
        var c = teams[i].filter(function (p) { return P[p].group === P[b].group; })[0];
        if (c) { teams[ta][teams[ta].indexOf(b)] = c; teams[i][teams[i].indexOf(c)] = b; return; }
      }
    });
    G.teams = {};
    G.tk.forEach(function (k, i) { teams[i].forEach(function (p) { G.teams[p] = k; }); if (G.score[k] == null) G.score[k] = 0; });
  }
  function joinLate(pid) {
    if (G.teams[pid] || !G.tk.length) return;
    var best = G.tk.slice().sort(function (a, b) { return members(a).length - members(b).length; })[0];
    G.teams[pid] = best; cache = {}; save();
    toast(nm(pid) + ' הצטרף/ה ל' + TNAME[best]);
    if (G.phase !== 'boot') pub(G.extra);
  }

  /* ----- questions and the rules ----- */
  function ownersOf(q) { return q.owners || (q.owner ? [q.owner] : []); }
  function ready(q) { return ownersOf(q).every(function (o) { return isPresent(o) && G.teams[o]; }); }
  function buildRound(r) {
    var list = (r === 1 ? CONTENT.r1 : CONTENT.r2) || [], max = r === 1 ? CFG.r1Max : CFG.r2Max;
    var taken = {};
    return list.filter(function (q) { if (!ready(q) || !fresh(q)) return false; var ss = srcOf(q); if (ss.some(function (s) { return taken[s]; })) return false; ss.forEach(function (s) { taken[s] = 1; }); return true; }).slice(0, max);
  }
  /* a team's answer: the face with the most votes (a tie counts as no answer); for a mix, the top two */
  function pick(cnt, n) {
    var faces = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    if (!faces.length) return [];
    if (n === 1) return faces.length > 1 && cnt[faces[0]] === cnt[faces[1]] ? [] : [faces[0]];
    if (faces.length <= 2) return faces;
    var c2 = cnt[faces[1]], S = faces.filter(function (f) { return cnt[f] >= c2; });
    return S.length <= 2 ? S : faces.filter(function (f) { return cnt[f] > c2; });
  }
  function teamAnswer(t, votes, n) {
    var cnt = {};
    members(t).forEach(function (p) {
      var seen = {};
      toArr(votes[p]).slice(0, n).map(function (f) { return f === '__me' ? p : f; }).forEach(function (f) { if (seen[f]) return; seen[f] = 1; cnt[f] = (cnt[f] || 0) + 1; });
    });
    return pick(cnt, n);
  }
  function evaluate(q, votes) {
    var owners = ownersOf(q), n = owners.length, ans = {}, res = { teams: {}, owners: [] };
    G.tk.forEach(function (t) { ans[t] = teamAnswer(t, votes, n); res.teams[t] = { pts: 0, hits: 0, ans: ans[t] }; });
    owners.forEach(function (o) {
      var ot = G.teams[o], att = G.tk.filter(function (t) { return t !== ot; });
      var cor = att.filter(function (t) { return ans[t].indexOf(o) >= 0; });
      var fate = !cor.length ? 'won' : cor.length === att.length ? 'dead' : 'hurt';
      cor.forEach(function (t) { res.teams[t].pts += 100; res.teams[t].hits++; });
      if (res.teams[ot]) res.teams[ot].pts += fate === 'won' ? 100 : fate === 'dead' ? -100 : 0;
      res.owners.push({ pid: o, team: ot, correct: cor, att: att, fate: fate });
    });
    return res;
  }

  /* ============================================================ layout */
  function clusterSlots() {
    var T = G.tk.length, left = Math.ceil(T / 2), out = {};
    G.tk.forEach(function (t, i) {
      var side = i < left ? 'L' : 'R', j = side === 'L' ? i : T - 1 - i;
      out[t] = { side: side, x0: side === 'L' ? (j === 0 ? 46 : 176) : (j === 0 ? W - 46 : W - 176) };
    });
    return out;
  }
  function clusterSpots(t, slot) {
    return members(t).map(function (p, i) {
      var back = i % 2 === 0, col = Math.floor(i / 2), dx = col * 34 + (back ? 17 : 0);
      return { pid: p, x: slot.side === 'L' ? slot.x0 + dx : slot.x0 - dx, y: back ? BACK : FRONT };
    });
  }
  function secretXs(n) { return n > 1 ? [W / 2 - 50, W / 2 + 50] : [W / 2]; }
  function boxXs() { var T = G.tk.length; return T >= 4 ? [8, 180, 420, 592] : T === 3 ? [8, 180, 592] : [180, 420]; }
  var STYLE = { 1: 'night', 2: 'grit', 3: 'pop' };
  function teamBox(t, x, y, style) {
    var w = 168, h = 40, c = TC[t];
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h);
    if (style === 'grit') {
      ctx.fillStyle = '#140C18'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = c[0]; ctx.fillRect(x + 2, y + h - 8, w - 4, 6); ctx.fillRect(x + w - 12, y + 2, 10, h - 8);
    } else {
      ctx.fillStyle = '#E0B341'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = '#0E1638'; ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      ctx.fillStyle = c[0]; ctx.fillRect(x + 6, y + h - 10, w - 12, 4);
    }
    var tn = A['tn_' + style + '_' + t];
    if (tn) spr(tn, x + w - tn.width * K - (style === 'grit' ? 18 : 10), y + Math.round((h - 6 - tn.height * K) / 2));
    var v = G.shown && G.shown[t] != null ? G.shown[t] : G.score[t] || 0;
    num(String(Math.round(v)), style === 'grit' ? 'd7w' : 'd7y', x + 10, y + Math.round((h - 6 - MF.d7y.ch * K) / 2));
  }
  function hud(style, secs) {
    var xs = boxXs();
    G.tk.forEach(function (t, i) { teamBox(t, xs[i], 8, style); });
    if (secs != null) num(String(Math.max(0, Math.ceil(secs))).padStart(2, '0'), style === 'grit' ? 'd14r' : 'd14y', W / 2, 9, 'center');
  }

  /* ============================================================ actors */
  function Actor(o) { return Object.assign({ x: 0, y: 0, hx: 0, hy: 0, pose: 'guard', flip: false, lying: false, tw: null, dizzy: false, sweat: false, ph: 0 }, o); }
  function moveTo(a, x, y, dur, delay, arc) { a.tw = { x0: a.x, y0: a.y, x1: x, y1: y, t0: now() + (delay || 0), d: dur, arc: arc || 0 }; }
  function stepActor(a, t) {
    var w = a.tw; if (!w || t < w.t0) return;
    var k = clamp((t - w.t0) / w.d, 0, 1), e = 1 - Math.pow(1 - k, 3);
    a.x = w.x0 + (w.x1 - w.x0) * e; a.y = w.y0 + (w.y1 - w.y0) * e - Math.sin(Math.PI * k) * w.arc;
    if (k >= 1) a.tw = null;
  }
  function drawActors(list, t) {
    list.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (a) {
      stepActor(a, t);
      var bob = a.lying || a.tw || a.pose !== 'guard' ? 0 : (Math.floor(t / 360 + a.ph) % 2) * 2;
      drawMini(a.pid, a.team, a.pose, a.x, a.y - bob, { flip: a.flip, lying: a.lying });
      if (a.dizzy) dizzy(a.x + (a.flip ? 16 : -16), a.y - 52, t);
      if (a.sweat && !a.lying) sweat(a.x + (a.flip ? -26 : 18), a.y - 76 + (Math.floor(t / 400) % 2) * 3);
    });
  }
  function teamActors() {
    var slots = clusterSlots(), list = [];
    G.tk.forEach(function (t) {
      clusterSpots(t, slots[t]).forEach(function (s, i) {
        list.push(Actor({ pid: s.pid, team: t, x: s.x, y: s.y, hx: s.x, hy: s.y, flip: slots[t].side === 'R', ph: i * 0.37 }));
      });
    });
    return list;
  }
  function plate(t, cx, y, voted, total) {
    var sq = 14, gap = 4, w = total * sq + (total - 1) * gap + 12, x = Math.round(cx - w / 2);
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, sq + 12);
    ctx.fillStyle = '#1A1426'; ctx.fillRect(x + 2, y + 2, w - 4, sq + 8);
    for (var i = 0; i < total; i++) {
      var sx = x + 6 + i * (sq + gap);
      if (i < voted) {
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(sx, y + 6, sq, sq); ctx.fillStyle = TC[t][0]; ctx.fillRect(sx + 2, y + 8, sq - 4, sq - 4);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(sx + 3, y + 12, 2, 2); ctx.fillRect(sx + 5, y + 14, 2, 2); ctx.fillRect(sx + 7, y + 12, 2, 2); ctx.fillRect(sx + 9, y + 10, 2, 2);
      } else { ctx.fillStyle = '#6A6480'; ctx.fillRect(sx, y + 6, sq, sq); ctx.fillStyle = '#3A3448'; ctx.fillRect(sx + 2, y + 8, sq - 4, sq - 4); }
    }
  }
  function plates(owners, votes) {
    var slots = clusterSlots();
    G.tk.forEach(function (t) {
      var ms = members(t); if (!ms.length) return;
      var voted = ms.filter(function (p) { return toArr(votes[p]).length >= owners; }).length;
      var sp = clusterSpots(t, slots[t]), cx = sp.reduce(function (s, a) { return s + a.x; }, 0) / sp.length;
      plate(t, cx, PLATEY, voted, ms.length);
    });
  }

  /* ============================================================ scenes */
  var S = {}, cur = null, curName = '', t0 = 0, events = [], shake = 0;
  function go(name, arg) {
    events = []; clearOv(); cur = S[name]; curName = name; t0 = now();
    if (cur.enter) cur.enter(arg);
  }
  function at(ms, fn) { events.push({ t: t0 + ms, fn: fn }); }
  function runEvents(t) {
    var due = events.filter(function (e) { return t >= e.t; });
    events = events.filter(function (e) { return t < e.t; });
    due.forEach(function (e) { e.fn(); });
  }
  function next() { if (help || !cur) return; if (cur.next) cur.next(); }
  function shakeX(t) { return shake && t - shake < 260 ? Math.round(Math.sin(t / 18) * 6) : 0; }

  /* ---------- boot ---------- */
  function hasContent() { return !!(CONTENT.r1 && CONTENT.r1.length); }
  S.boot = {
    enter: function () {
      this.saved = loadSave();
      if (!DEMO && !hasContent()) {
        el('note', 'הסודות עוד לא נטענו למשחק, אז אפשר רק לנסות אותו:<br><b>D</b> · מצב הדגמה עם שחקנים מדומים · <b>F</b> מסך מלא', 'top:290px;font-size:16px');
        return;
      }
      el('note', 'לחצו <b>רווח</b> כדי להתחיל · <b>F</b> מסך מלא · <b>H</b> עזרה', 'top:290px;font-size:16px');
      if (this.saved) el('note', 'יש משחק שנעצר באמצע · <b>R</b> כדי להמשיך ממנו', 'top:322px;font-size:14px');
      if (DEMO) el('note', 'מצב הדגמה: שחקנים מדומים, בלי טלפונים', 'top:350px;color:#FF8A9F');
    },
    draw: function () { bg('bg_jerusalem', 0.55); sprC('logo', W / 2, 70); sprC('tagline', W / 2, 172); },
    next: function () { if (!DEMO && !hasContent()) { toast('קודם צריך את קובץ הסודות · D להדגמה'); return; } ac(); playMusic('title'); go('lobby'); },
    resume: function () { if (!this.saved || (!DEMO && !hasContent())) return; ac(); restore(this.saved); playMusic(G.round === 3 ? 'boss' : 'title'); go('scores'); }
  };

  /* ---------- lobby: scan and join ---------- */
  var seen = {};
  S.lobby = {
    enter: function () {
      if (!G.sid) G.sid = Date.now().toString(36);
      G.phase = 'lobby'; pub();
      el('note', 'סרקו כדי להצטרף', 'top:292px;left:0;right:auto;width:196px;font-size:15px;color:#FFF4E0');
      el('note', 'asaft.video/party', 'top:314px;left:0;right:auto;width:196px;font-size:12px');
      this.count = el('note', '', 'top:150px;left:196px;right:0;font-size:16px;color:#FFE14A');
    },
    draw: function (t) {
      bg('bg_jerusalem', 0.5);
      sprC('logo', W / 2, 14); sprC('tagline', W / 2, 108);
      if (A.qr) { ctx.fillStyle = '#000'; ctx.fillRect(36, 160, 124, 124); ctx.fillStyle = '#FFF4E0'; ctx.fillRect(40, 164, 116, 116); spr('qr', 44, 168, { s: 4 }); }
      var ids = presentIds().sort(function (a, b) { return (present[a] || 0) - (present[b] || 0); });
      this.count.textContent = ids.length ? ids.length + ' לוחמים בפנים' : 'מחכים ללוחמים…';
      ids.slice(0, 44).forEach(function (p, i) {
        if (!seen[p]) { seen[p] = t; SFX.coin(); toast(nm(p) + ' בפנים!'); }
        var row = Math.floor(i / 11), col = i % 11;
        var x = 236 + col * 46 + (row % 2) * 20, y = 262 + row * 54;
        var age = t - seen[p], drop = age < 300 ? (1 - age / 300) * 60 : 0;
        drawMini(p, 'white', 'guard', x, y - drop - (Math.floor(t / 330 + i * 0.4) % 2) * 2);
      });
    },
    next: function () {
      if (presentIds().length < 2) { toast('צריך לפחות שני לוחמים'); return; }
      go('teams');
    }
  };

  /* ---------- the team draw ---------- */
  S.teams = {
    enter: function () {
      drawTeams(); G.round = 1; G.qi = 0; G.rq = []; save();
      G.phase = 'teams'; pub();
      var self = this, T = G.tk.length, colW = W / T, order = [];
      this.shown = {}; this.pos = {};
      G.tk.forEach(function (tk, i) {
        var cx = colW * i + colW / 2;
        members(tk).forEach(function (p, j) {
          order.push(p);
          var n = members(tk).length, cols = n > 6 ? 3 : 2, sp = cols === 3 ? 50 : 56;
          self.pos[p] = { x: cx - sp * (cols - 1) / 2 + (j % cols) * sp, y: 178 + Math.floor(j / cols) * 88, t: tk };
        });
      });
      order.forEach(function (p, i) {
        at(500 + i * 200, function () {
          self.shown[p] = now(); SFX.coin();
          var ps = self.pos[p];
          el('tag', esc(nm(p)), 'left:' + (ps.x - 40) + 'px;top:' + (ps.y + 1) + 'px');
        });
      });
      at(700 + order.length * 200, function () { SFX.win(); });
    },
    draw: function (t) {
      bg('bg_jerusalem', 0.62); sprC('c_night_teams', W / 2, 8);
      var self = this, colW = W / G.tk.length;
      G.tk.forEach(function (tk, i) { sprC('tnbig_' + tk, colW * i + colW / 2, 66); });
      Object.keys(this.pos).forEach(function (p) {
        if (!self.shown[p]) return;
        var ps = self.pos[p], age = t - self.shown[p], drop = age < 250 ? (1 - age / 250) * 50 : 0;
        drawMini(p, ps.t, 'cheer', ps.x, ps.y - drop);
      });
    },
    next: function () { if (events.length) { events.forEach(function (e) { e.fn(); }); events = []; return; } go('intro', 1); }
  };

  /* ---------- round intro ---------- */
  S.intro = {
    enter: function (r) {
      G.round = r; G.rq = buildRound(r); G.qi = 0; this.r = r; this.fight = 0; save();
      playMusic(r === 1 ? 'jerusalem' : 'telaviv');
      G.phase = 'intro'; pub({ n: G.rq.length });
      if (FAM && G.rq.length) el('atitle', 'מי סיפר על אסף?', 'top:166px;font-size:34px;color:#FFE14A');
      if (FAM && G.rq.length) el('note', 'על המסך יופיע סיפור מהילדות של אסף · בטלפון בוחרים מי סיפר', 'top:236px;font-size:15px;color:#FFF4E0');
      if (!G.rq.length) el('note', (FAM ? 'אין סיפורים מוכנים' : 'אין סודות מוכנים לסבב הזה') + ' · רווח כדי לדלג', 'top:300px;font-size:15px;color:#FF8A9F');
      else if (r === 2) el('note', 'בכל סיפור מעורבבים שני סודות של שני אנשים · בחרו שני פרצופים', 'top:224px;font-size:15px;color:#FFF4E0');
    },
    draw: function (t) {
      var r = this.r, st = STYLE[r], age = t - t0;
      bg(r === 1 ? 'bg_jerusalem' : 'bg_telaviv', 0.35);
      if (age > 150) sprC('c_' + st + '_round' + r, W / 2, 104);
      if (age > 700 && !FAM) sprC('c_' + st + '_title_r' + r, W / 2, 162);
      if (this.fight && !FAM) sprC('c_' + st + '_fight', W / 2, 258);
    },
    next: function () {
      if (!G.rq.length) { go('scores'); return; }
      if (this.fight) return;
      this.fight = now(); SFX.fight();
      at(now() - t0 + 900, function () { go('vote'); });
    }
  };

  /* ---------- vote: the masked secret in the middle, phones vote ---------- */
  var voteSub = null, bossSub = null;
  function listenVotes(qid) {
    if (voteSub) voteSub.close();
    voteSub = db.listen('votes/' + qid, function (v) { G.votes = v || {}; });
  }
  function stopListen() { if (voteSub) { voteSub.close(); voteSub = null; } if (bossSub) { bossSub.close(); bossSub = null; } }
  function timerTick(self) {
    var left = self.left() / 1000;
    if (!self.paused && left <= 10 && left > 0 && Math.ceil(left) < self.lastTick) { self.lastTick = Math.ceil(left); SFX.tick(); }
    return left;
  }
  /* when everyone who should answer has answered, the clock jumps to its last 1.5 seconds */
  function earlyEnd(self, ids, ok) {
    if (self.paused || self.done || self.early || !ids.length) return;
    for (var i = 0; i < ids.length; i++) if (!ok(ids[i])) return;
    self.early = true;
    if (self.end - now() > 1500) { self.end = now() + 1500; pub(Object.assign({}, G.extra, { ends: Date.now() + 1500 })); toast('כולם ענו!'); }
  }
  var timerMix = {
    left: function () { return this.paused ? this.paused : this.end - now(); },
    pause: function () {
      if (this.done) return;
      if (this.paused) { this.end = now() + this.paused; this.paused = 0; toast('ממשיכים'); pub(Object.assign({}, G.extra, { ends: Date.now() + (this.end - now()), paused: false })); }
      else { this.paused = Math.max(1, this.end - now()); toast('הטיימר עצר · P כדי להמשיך'); pub(Object.assign({}, G.extra, { paused: true })); }
    },
    finish: function (scene) { if (this.done) return; this.done = true; go(scene); }
  };
  S.vote = Object.assign({}, timerMix, {
    enter: function () {
      var q = G.q = G.rq[G.qi]; markUsed(q); G.votes = {}; G.qid = G.sid + '-' + q.id;
      playMusic(G.round === 1 ? 'jerusalem' : 'telaviv');
      var owners = this.owners = ownersOf(q), secs = owners.length > 1 ? CFG.mixSecs : CFG.voteSecs;
      this.end = now() + secs * 1000; this.lastTick = 99; this.paused = 0; this.done = false; this.early = false;
      this.actors = teamActors(); this.xs = secretXs(owners.length);
      G.phase = 'vote';
      pub({ qid: G.qid, n: owners.length, text: q.text, secs: secs, ends: Date.now() + secs * 1000, faces: presentIds(), qn: G.qi + 1, qt: G.rq.length,
        own: owners.map(function (o) { return SFHASH(G.qid + '|' + o); }) });
      listenVotes(G.qid);
      if (DEMO) demoVotes(q, secs);
      var bottom = bubble(q.text, STYLE[G.round]);
      el('note', owners.length > 1 ? 'שני סודות מעורבבים · בחרו שני פרצופים' : (FAM ? 'מי סיפר? · ' : 'של מי הסוד? · ') + (G.qi + 1) + ' מתוך ' + G.rq.length, 'top:' + (bottom + 8) + 'px;font-size:13px;color:#FFE14A');
      duck(false);
    },
    draw: function (t) {
      var self = this, mix = this.xs.length > 1;
      bg(G.round === 1 ? 'bg_jerusalem' : 'bg_telaviv');
      this.xs.forEach(function (x, i) { drawSecret('mask', null, x, SFOOT, { flip: mix && i === 0 }); segBar(G.tk.length - 1, 0, x, BARY); });
      drawActors(this.actors, t);
      plates(this.owners.length, G.votes);
      var need = this.owners.length;
      earlyEnd(this, presentIds().filter(function (p) { return G.teams[p]; }), function (p) { return toArr(G.votes[p]).length >= need; });
      var left = timerTick(this);
      hud(STYLE[G.round], left);
      if (!this.paused && left <= 0) this.finish('reveal');
    },
    next: function () { this.finish('reveal'); }
  });

  /* ---------- reveal: the mask flies, the correct teams jump on the secret ---------- */
  S.reveal = {
    enter: function () {
      stopListen();
      var q = G.q, owners = ownersOf(q), self = this, st = STYLE[G.round], mix = owners.length > 1;
      var res = this.res = evaluate(q, G.votes);
      this.actors = teamActors(); this.xs = secretXs(owners.length);
      this.state = owners.map(function () { return 'mask'; }); this.lost = owners.map(function () { return 0; });
      this.flinch = owners.map(function () { return 0; });
      this.masks = []; this.fx = []; this.call = null; this.pops = []; this.countN = 0; this.countT = 0;
      G.shown = Object.assign({}, G.score); G.phase = 'reveal';
      pub({ qid: G.qid, n: owners.length, text: q.text });
      var bottom = bubble(q.text, st, mix ? 'small' : '');
      var nameTop = bottom + 6;
      this.capY = Math.min(bottom + 40, 192);
      SFX.buzz(); this.call = { name: 'c_' + st + '_time', t: now(), dur: 850 };
      duck(true);
      var T = 950;
      if (mix) {
        at(T, function () { self.cd = el('owner', 'על שלוש, מי שזה הסיפור שלו קם!', 'top:' + nameTop + 'px;font-size:21px'); });
        [3, 2, 1].forEach(function (n, k) { at(T + 700 + k * 900, function () { self.countN = n; self.countT = now(); SFX.tick(); }); });
        at(T + 700 + 2700, function () { self.countN = 0; if (self.cd) self.cd.remove(); self.call = { name: 'c_grit_standup', t: now(), dur: 1300 }; SFX.fight(); });
        T += 700 + 2700 + 1400;
      }
      at(T, function () {
        SFX.whoosh();
        owners.forEach(function (o, i) { self.state[i] = 'face'; self.masks.push({ x: self.xs[i], t: now(), dir: mix ? (i ? 1 : -1) : -1 }); });
        var nms = owners.map(function (o) { return '<span style="color:' + (TC[G.teams[o]] || ['#fff'])[0] + '">' + esc(nm(o)) + '</span>'; });
        el('owner', (FAM ? 'הסיפור של ' + nms[0] : mix ? 'הסודות של ' + nms.join(' ו') : 'הסוד של ' + nms[0]) + '!', 'top:' + nameTop + 'px');
        self.actors.forEach(function (a) { if (owners.some(function (o) { return G.teams[o] === a.team; })) a.sweat = true; });
      });
      T += 1500;
      res.owners.forEach(function (o, i) {
        var tx = self.xs[i];
        if (o.correct.length && FAM) {
          at(T, function () { SFX.coin(); self.actors.forEach(function (a) { if (o.correct.indexOf(a.team) >= 0) { a.pose = 'cheer'; a.sweat = false; } }); });
          T += 900;
        } else if (o.correct.length) {
          at(T, function () {
            self.actors.forEach(function (a) {
              if (o.correct.indexOf(a.team) < 0) return;
              var side = a.hx < tx ? -1 : 1, k = members(a.team).indexOf(a.pid);
              a.pose = 'jump'; a.flip = side > 0; a.sweat = false;
              moveTo(a, tx + side * (60 + (k % 2) * 32), SFOOT - 66 + (k % 3) * 30, 360, k * 45, 44);
            });
          });
          o.correct.forEach(function (tm, j) {
            at(T + 430 + j * 260, function () {
              self.lost[i] = Math.min(o.att.length, self.lost[i] + 1); self.flinch[i] = now(); SFX.hit(); shake = now();
              self.fx.push({ x: tx + (j % 2 ? 34 : -34), y: SFOOT - 128 + (j % 3) * 22, t: now(), c: TC[tm][0] });
              self.actors.forEach(function (a) { if (a.team === tm) a.pose = 'punch'; });
            });
          });
          T += 430 + o.correct.length * 260 + 380;
          at(T, function () {
            self.actors.forEach(function (a) {
              if (o.correct.indexOf(a.team) < 0) return;
              a.pose = 'guard'; a.flip = a.hx > W / 2; moveTo(a, a.hx, a.hy, 360, 0, 26);
            });
          });
        }
        at(T, function () {
          if (FAM) {
            var none = !o.correct.length; self.state[i] = none ? 'won' : 'face';
            if (none) { SFX.win(); self.actors.forEach(function (a) { if (a.team === o.team) { a.pose = 'cheer'; a.sweat = false; } }); }
            el('note', none ? 'אף אחד לא ניחש!' : 'ניחשו נכון: ' + o.correct.map(function (t) { return '<span style="color:' + TC[t][0] + '">' + TNAME[t] + '</span>'; }).join(', '), 'top:' + (self.capY + 6) + 'px;font-size:20px');
            return;
          }
          self.state[i] = o.fate === 'dead' ? 'dead' : o.fate === 'won' ? 'won' : 'hurt';
          self.call = { name: 'c_' + st + '_' + (o.fate === 'dead' ? 'ko' : o.fate === 'won' ? 'won' : 'hurt'), t: now(), dur: 1700 };
          if (o.fate === 'dead') { SFX.ko(); shake = now(); } else if (o.fate === 'won') SFX.win(); else SFX.fall();
          if (o.fate === 'won') self.actors.forEach(function (a) { if (a.team === o.team) { a.pose = 'cheer'; a.sweat = false; } });
        });
        T += 1800;
      });
      at(T, function () {
        var fell = false;
        self.actors.forEach(function (a) {
          var r = res.teams[a.team];
          var owner = res.owners.some(function (o) { return o.team === a.team; });
          if (!FAM && !owner && r && r.hits === 0 && !a.lying) { a.lying = true; a.dizzy = true; fell = true; }
        });
        if (fell) SFX.fall();
      });
      T += 700;
      at(T, function () {
        var slots = clusterSlots();
        G.tk.forEach(function (t) {
          var p = res.teams[t].pts; if (!p) return;
          var sp = clusterSpots(t, slots[t]), cx = sp.length ? sp.reduce(function (s, a) { return s + a.x; }, 0) / sp.length : W / 2;
          self.pops.push({ t: now(), x: cx, v: p });
          G.score[t] = (G.score[t] || 0) + p;
        });
        self.from = Object.assign({}, G.shown); self.countT = now(); duck(false);
        if (self.pops.length) SFX.coin();
        G.qi++; save();
        pub({ qid: G.qid, n: owners.length, text: q.text, score: G.score, done: true, res: { teams: res.teams, owners: res.owners.map(function (o) { return { pid: o.pid, team: o.team, fate: o.fate, correct: o.correct }; }) } });
      });
    },
    draw: function (t) {
      var self = this, st = STYLE[G.round], mix = this.xs.length > 1;
      bg(G.round === 1 ? 'bg_jerusalem' : 'bg_telaviv');
      ctx.save(); ctx.translate(shakeX(t), 0);
      this.xs.forEach(function (x, i) {
        var fl = self.flinch[i] && t - self.flinch[i] < 160 ? (Math.floor((t - self.flinch[i]) / 40) % 2 ? 4 : -4) : 0;
        if (self.state[i] === 'dead') {
          var dx = mix ? (i === 0 ? -44 : 44) : 0, fl2 = mix && i === 1;
          drawSecret('dead', self.res.owners[i].pid, x + dx, SFOOT, { flip: fl2 });
          dizzy(x + dx + (fl2 ? 40 : -40), SFOOT - 62, t);
        } else drawSecret(self.state[i], self.res.owners[i].pid, x, SFOOT, { flip: mix && i === 0, dx: fl });
        if (!FAM) segBar(Math.max(1, self.res.owners[i].att.length), self.lost[i], x, BARY);
      });
      drawActors(this.actors, t);
      this.fx.forEach(function (f) { var a = t - f.t; if (a < 450) burst(f.x, f.y, 24 + a / 28, ['#000000', f.c, '#FFE14A', '#FFFFFF'], 10, a / 200); });
      this.masks.forEach(function (m) {
        var a = (t - m.t) / 1000; if (a > 1.3) return;
        spr('mask', m.x - 38 + m.dir * a * 170, SFOOT - 190 - a * 240 + a * a * 140, { rot: m.dir * a * 5 });
      });
      ctx.restore();
      if (this.countT && this.from) {
        var k = clamp((t - this.countT) / 900, 0, 1);
        G.tk.forEach(function (tk) { G.shown[tk] = self.from[tk] + (G.score[tk] - self.from[tk]) * k; });
      }
      hud(st, 0);
      this.pops.forEach(function (p) { var a = t - p.t; if (a < 4000) num((p.v > 0 ? '+' : '') + p.v, p.v > 0 ? 'd10y' : 'd10r', p.x, PLATEY - 4 - Math.min(a / 25, 18), 'center'); });
      if (this.countN) { var ca = t - this.countT; num(String(this.countN), 'd14y', W / 2, this.capY - 4 - (ca < 100 ? (100 - ca) / 6 : 0), 'center', 4); }
      if (this.call) {
        var c = this.call, a = t - c.t;
        if (a < c.dur) sprC(c.name, W / 2, this.capY - (a < 120 ? (120 - a) / 4 : 0));
      }
    },
    next: function () {
      if (events.length) return;
      G.shown = null;
      if (G.qi < G.rq.length) go('vote'); else go('scores');
    }
  };

  /* ---------- the score table ---------- */
  function ranking() { return G.tk.slice().sort(function (a, b) { return (G.score[b] || 0) - (G.score[a] || 0); }); }
  S.scores = {
    enter: function () {
      G.shown = null; G.phase = 'scores'; save(); pub();
      if (G.round !== 3) playMusic('title');
      this.order = ranking();
      this.order.forEach(function (t, i) {
        var y = 84 + i * 80, ms = members(t).map(function (p) { return esc(nm(p)); }).join(' · ');
        el('row', '<span style="color:' + TC[t][0] + '">' + TNAME[t] + '</span>', 'top:' + (y + 10) + 'px;right:96px');
        el('row', '<span style="font:700 12px Rubik;color:#C9BFE8;white-space:nowrap">' + ms + '</span>', 'top:' + (y + 40) + 'px;right:96px;max-width:270px;overflow:hidden');
      });
      var nxt = G.round === 3 ? 'ממשיכים לקרב הבוס' : G.qi < G.rq.length ? 'ממשיכים מאותו מקום' : G.round <= 1 && !FAM ? 'הבא בתור: המיקסר' : FAM ? 'הבא בתור: הגמר נגד אסף' : 'הבא בתור: קרב הבוס';
      el('note', nxt + ' · רווח', 'top:404px;font-size:13px');
      SFX.win();
    },
    draw: function (t) {
      bg('bg_jerusalem', 0.72); sprC('c_night_scores', W / 2, 10);
      this.order.forEach(function (tk, i) {
        var y = 84 + i * 80;
        ctx.fillStyle = '#000'; ctx.fillRect(36, y - 4, W - 72, 70);
        ctx.fillStyle = i === 0 ? '#2A1A58' : '#1E1240'; ctx.fillRect(39, y - 1, W - 78, 64);
        ctx.fillStyle = TC[tk][0]; ctx.fillRect(W - 50, y - 1, 11, 64);
        num(String(i + 1), i === 0 ? 'd14y' : 'd14w', W - 72, y + 14, 'center');
        num(String(G.score[tk] || 0), i === 0 ? 'd14y' : 'd14w', 60, y + 14);
        members(tk).slice(0, 7).forEach(function (p, j) {
          var hd = P[p] && P[p].mini; if (hd) ctx.drawImage(hd, 196 + j * 34, y + 8 + (Math.floor(t / 400 + j) % 2) * 2);
        });
      });
    },
    next: function () {
      if (G.round === 3) { playMusic('boss'); go('fvote'); return; }
      if (G.qi < G.rq.length) { go('vote'); return; }
      if (G.round <= 1 && !FAM) go('intro', 2); else go('finalIntro');
    }
  };

  /* ---------- the final: the leading team against the boss ---------- */
  function leader() {
    var r = ranking(), top = G.score[r[0]] || 0;
    return shuffle(r.filter(function (t) { return (G.score[t] || 0) === top; }))[0];
  }
  function finalPool() {
    return (CONTENT.r3 || []).concat(CONTENT.r1 || []).filter(function (q) {
      var o = ownersOf(q); return o.length === 1 && isPresent(o[0]) && G.teams[o[0]] && G.teams[o[0]] !== G.fin && fresh(q) && !isHost(o[0]);
    });
  }
  function finalActors() {
    return members(G.fin).filter(function (p) { return !isHost(p); }).map(function (p, i) {
      var back = i % 2 === 0, col = Math.floor(i / 2), x = 96 + col * 50 + (back ? 25 : 0), y = back ? BACK : FRONT;
      return Actor({ pid: p, team: G.fin, x: x, y: y, hx: x, hy: y, ph: i * 0.4 });
    });
  }
  var BOSSX = 528, BOSSFOOT = 420;
  function drawBoss(dx, down) {
    var b = A.boss; if (!b) return;
    var bs = K * 128 / b.width;
    spr('boss', BOSSX + (dx || 0), BOSSFOOT - b.height * bs + (down ? 70 : 0), { s: bs, rot: down ? -0.22 : 0 });
  }
  function duelHud(secs) {
    segBar(CFG.hp, CFG.hp - G.hp.team, 170, 10, 112, 16);
    segBar(CFG.hp, CFG.hp - G.hp.boss, W - 170, 10, 112, 16);
    sprC('tnbig_' + G.fin, 170, 32); sprC('boss_name', W - 170, 36);
    if (secs != null) num(String(Math.max(0, Math.ceil(secs))).padStart(2, '0'), 'd14w', W / 2, 8, 'center');
    else sprC('c_pop_vs', W / 2, 6);
  }
  S.finalIntro = {
    enter: function () {
      G.fin = leader(); G.hp = { team: CFG.hp, boss: CFG.hp }; G.round = 3; save();
      this.actors = finalActors(); playMusic('boss'); SFX.fight();
      G.phase = 'final_intro'; pub({ fin: G.fin, hp: G.hp });
      el('owner', '<span style="color:' + TC[G.fin][0] + '">' + TNAME[G.fin] + '</span> נגד הבוס', 'top:206px;right:250px');
      el('note', FAM ? 'הקבוצה מנחשת יחד, אסף מנחש לבד.<br>צדקתם ואסף טעה? אסף חוטף. אסף צדק ואתם לא? יורד לכם לב · פעמיים וזה נגמר.' : 'הקבוצה מנחשת יחד, הבוס מנחש לבד.<br>מי שצודק כשהשני טועה מרביץ · שתי מכות וזה נגמר.', 'top:244px;left:40px;right:250px;font-size:14px;color:#1B1B3A;text-shadow:none');
    },
    draw: function (t) {
      bg('bg_room'); drawBoss(); drawActors(this.actors, t); duelHud(null);
      var age = t - t0;
      sprC('c_pop_final', 270, 92);
      if (age > 600) sprC('c_pop_title_r3', 270, 146);
    },
    next: function () { go('fvote'); }
  };
  S.fvote = Object.assign({}, timerMix, {
    enter: function () {
      var pool = finalPool();
      if (!pool.length) { go('end', G.hp.team > G.hp.boss ? 'team' : 'boss'); return; }
      playMusic('boss');
      var q = G.q = pool[0]; markUsed(q); G.votes = {}; G.boss = null; G.qid = G.sid + '-' + q.id;
      this.end = now() + CFG.finalSecs * 1000; this.lastTick = 99; this.paused = 0; this.done = false; this.early = false;
      this.actors = finalActors();
      G.phase = 'fvote';
      var faces = presentIds().filter(function (p) { return G.teams[p] !== G.fin; });
      pub({ qid: G.qid, n: 1, text: q.text, secs: CFG.finalSecs, ends: Date.now() + CFG.finalSecs * 1000, faces: faces, fin: G.fin, hp: G.hp,
        own: [SFHASH(G.qid + '|' + q.owner)] });
      listenVotes(G.qid);
      if (bossSub) bossSub.close();
      bossSub = db.listen('boss/' + G.qid, function (v) { G.boss = v; });
      if (DEMO) demoVotes(q, CFG.finalSecs, true);
      bubble(q.text, 'pop', 'final');
    },
    draw: function (t) {
      bg('bg_room'); drawBoss(); drawActors(this.actors, t);
      var ms = members(G.fin).filter(function (p) { return !isHost(p); }), voted = ms.filter(function (p) { return toArr(G.votes[p]).length; }).length;
      var cx = this.actors.reduce(function (s, a) { return s + a.x; }, 0) / Math.max(1, this.actors.length);
      plate(G.fin, cx, PLATEY, voted, ms.length);
      plate('red', W - 262, 36, G.boss ? 1 : 0, 1);
      if (toArr(G.boss).length) earlyEnd(this, ms, function (p) { return toArr(G.votes[p]).length; });
      var left = timerTick(this);
      duelHud(left);
      if (!this.paused && left <= 0) this.finish('freveal');
    },
    next: function () { this.finish('freveal'); }
  });
  S.freveal = {
    enter: function () {
      stopListen();
      var q = G.q, o = q.owner, self = this;
      var tAns = teamAnswer(G.fin, G.votes, 1)[0] || null, bAns = toArr(G.boss)[0] || null;
      var tr = tAns === o, br = bAns === o;
      this.out = tr && !br ? 'team' : br && !tr ? 'boss' : tr && br ? 'both' : 'none';
      this.actors = finalActors(); this.fx = []; this.call = null; this.bossT = 0; this.ko = 0; this.owner = null; this.bossHit = 0;
      G.phase = 'freveal'; pub({ qid: G.qid, n: 1, text: q.text, fin: G.fin, hp: G.hp });
      var bottom = bubble(q.text, 'pop', 'final');
      this.headY = bottom + 40; this.capY = bottom + 40 + 92;
      SFX.buzz(); this.call = { name: 'c_pop_time', t: now(), dur: 850 }; duck(true);
      at(950, function () {
        el('owner', (FAM ? 'הסיפור של' : 'הסוד של') + ' <span style="color:' + TC[G.teams[o]][0] + '">' + esc(nm(o)) + '</span>!', 'top:' + (bottom + 6) + 'px;left:96px;right:200px');
        self.owner = o; SFX.whoosh();
        var lines = [];
        lines.push((tr ? '✓ ' : '✗ ') + TNAME[G.fin] + ': ' + (tAns ? esc(nm(tAns)) : 'אין תשובה'));
        lines.push((br ? '✓ ' : '✗ ') + (FAM ? 'אסף: ' : 'הבוס: ') + (bAns ? esc(nm(bAns)) : 'אין תשובה'));
        el('answers', lines.join('<br>'), 'top:' + (self.capY + 54) + 'px');
      });
      at(2400, function () {
        if (self.out === 'team') {
          self.actors.forEach(function (a, k) { a.pose = 'jump'; moveTo(a, BOSSX + 10 + (k % 2) * 30, 330 + (k % 3) * 30, 360, k * 50, 44); });
          at(now() - t0 + 430, function () {
            SFX.hit(); shake = now(); self.fx.push({ x: BOSSX + 70, y: 260, t: now() }); G.hp.boss--; self.bossHit = now();
            self.actors.forEach(function (a) { a.pose = 'punch'; });
            self.call = { name: 'c_pop_hit', t: now(), dur: 1400 };
          });
        } else if (self.out === 'boss' && FAM) {
          G.hp.team--; SFX.fall(); self.call = { name: 'c_pop_won', t: now(), dur: 10 };
          el('note', 'אסף צדק · יורד לכם לב', 'top:' + (self.capY + 20) + 'px;left:96px;right:200px;font-size:20px;color:#FFE14A');
        } else if (self.out === 'boss') {
          self.bossT = now();
          at(now() - t0 + 320, function () {
            SFX.hit(); shake = now(); self.fx.push({ x: 300, y: 320, t: now() }); G.hp.team--;
            self.actors.forEach(function (a) { a.lying = true; a.dizzy = true; });
            self.call = { name: 'c_pop_hit', t: now(), dur: 1400 };
          });
        } else {
          SFX.hit(); self.fx.push({ x: 440, y: 300, t: now() }); self.call = { name: 'c_pop_block', t: now(), dur: 1600 };
        }
      });
      at(3900, function () {
        if (self.out === 'team') self.actors.forEach(function (a) { a.pose = 'guard'; moveTo(a, a.hx, a.hy, 360, 0, 26); });
        if (G.hp.boss <= 0 || G.hp.team <= 0) {
          if (FAM && G.hp.team <= 0) { self.ko = now(); SFX.lose(); }
          else { SFX.ko(); shake = now(); self.ko = now(); self.call = { name: 'c_pop_ko', t: now(), dur: 1e9 }; }
          if (G.hp.team <= 0 && !FAM) self.actors.forEach(function (a) { a.lying = true; a.dizzy = true; });
        }
        save();
        pub({ qid: G.qid, n: 1, text: q.text, fin: G.fin, hp: G.hp, done: true, res: { owner: o, team: tAns, boss: bAns, out: self.out, ko: !!self.ko } });
      });
    },
    draw: function (t) {
      var self = this;
      bg('bg_room');
      ctx.save(); ctx.translate(shakeX(t), 0);
      var bx = 0; if (this.bossT) { var a = t - this.bossT; bx = a < 300 ? -a / 300 * 150 : a < 800 ? -150 + (a - 300) / 500 * 150 : 0; }
      if (this.bossHit && t - this.bossHit < 160) bx += Math.floor((t - this.bossHit) / 40) % 2 ? 5 : -5;
      drawBoss(bx, this.ko && G.hp.boss <= 0);
      if (this.ko && G.hp.boss <= 0) dizzy(BOSSX + 120, BOSSFOOT - 190, t);
      drawActors(this.actors, t);
      this.fx.forEach(function (f) { var ag = t - f.t; if (ag < 500) burst(f.x, f.y, 32 + ag / 25, ['#000000', '#FF2E4D', '#FFE14A', '#FFFFFF'], 10, ag / 200); });
      ctx.restore();
      if (this.owner && P[this.owner] && P[this.owner].head) { var hd = P[this.owner].head; ctx.drawImage(hd, Math.round(300 - hd.width / 2), Math.round(this.headY)); }
      duelHud(null);
      if (this.call) { var c = this.call, ag2 = t - c.t; if (ag2 < c.dur) sprC(c.name, 300, this.capY - (ag2 < 120 ? (120 - ag2) / 4 : 0)); }
    },
    next: function () {
      if (events.length) return;
      if (G.hp.boss <= 0) go('end', 'team');
      else if (G.hp.team <= 0) go('end', 'boss');
      else go('fvote');
    }
  };

  /* ---------- the end ---------- */
  S.end = {
    enter: function (who) {
      this.who = who; G.phase = 'end'; save(); pub({ winner: who, fin: G.fin });
      this.actors = finalActors();
      this.actors.forEach(function (a) { if (who === 'team') a.pose = 'cheer'; else if (!FAM) { a.lying = true; a.dizzy = true; } });
      playMusic('title'); if (who === 'team') SFX.win(); else SFX.lose();
      this.conf = [];
      for (var i = 0; i < 140; i++) this.conf.push({ x: Math.random() * W, y: -Math.random() * H, v: 40 + Math.random() * 80, c: ['#FF2E4D', '#29ADFF', '#1FD15A', '#FFD23F', '#FF77A8', '#FFF4E0'][i % 6], w: Math.random() * 6 });
      var names = members(G.fin).map(function (p) { return esc(nm(p)); }).join(' · ');
      if (who === 'team') el('owner', '<span style="color:' + TC[G.fin][0] + '">' + TNAME[G.fin] + '</span> ניצחו את הבוס!<div style="font:700 14px Rubik;margin-top:8px">' + names + '</div>', 'top:142px');
      else el('owner', FAM ? 'אסף נשאר אלוף' : 'הבוס נשאר אלוף', 'top:142px');
      this.last = now();
    },
    draw: function (t) {
      bg('bg_room');
      if (this.who === 'boss') drawBoss(-150); else drawBoss(0, true);
      drawActors(this.actors, t);
      sprC(this.who === 'team' ? 'c_pop_champ' : 'c_pop_bosswins', W / 2, 78);
      var dt = clamp((t - this.last) / 1000, 0, 0.1); this.last = t;
      this.conf.forEach(function (c) { c.y += c.v * dt; c.x += Math.sin(t / 300 + c.w) * 0.6; if (c.y > H) c.y = -10; ctx.fillStyle = c.c; ctx.fillRect(Math.round(c.x), Math.round(c.y), 6, 4); });
    },
    next: function () {}
  };


  /* ============================================================ PARTY ARCADE
     The lobby with the buses, the ride, the game menu, the scoreboard and four more games.
     SECRET FIGHTER above is one of the five cabinets. */
  var AR = { ps: {}, hist: {}, played: {}, games: 0, last: null, drinkN: {}, usedSrc: {}, seats: {}, game: null, n: 0 };
  var HOST = DEMO ? 'demo0' : (CFG.host || null);
  var AUTO = Q.has('auto');
  var ASECS = Q.get('secs') ? +Q.get('secs') : 0;
  function secs(d) { return ASECS ? Math.min(d, Math.max(4, ASECS)) : d; }
  function isHost(p) { return !!HOST && p === HOST; }
  var GAMES = {
    sf: { he: 'לוחמי הסודות', cab: 'cab_sf', teams: true },
    sumo: { he: 'סומו ראשים', cab: 'cab_sumo', teams: true, mus: 'sumo' },
    whack: { he: 'הכה את הפרצוף', cab: 'cab_whack', teams: true, mus: 'whack' },
    half: { he: 'חצי חצי', cab: 'cab_half', mus: 'half' },
    drink: { he: 'הכי סביר', cab: 'cab_drink', mus: 'drink' }
  };
  var GK = ['sf', 'sumo', 'whack', 'half', 'drink'];
  /* the family evening: stories about Asaf instead of secrets, nobody's face gets hit but his */
  if (FAM) { GAMES.sf.he = 'מי סיפר על אסף?'; GAMES.whack.he = 'הכה את אסף'; }
  function hostHere() { return !!HOST && isPresent(HOST); }
  function gameOff(k) { return k === 'sf' ? sfOff() : FAM && k === 'whack' ? !hostHere() : false; }
  var CITY = { bezalel: 'ירושלים', home: 'המרכז' };
  function sfOff() { return !hasContent() || (AR.played.sf || 0) >= 1; }
  function addPts(ids, v) { ids.forEach(function (p) { AR.ps[p] = (AR.ps[p] || 0) + v; }); }
  function srcOf(q) { return q.src ? toArr(q.src) : [q.id]; }
  function fresh(q) { return !G.used[q.id] && srcOf(q).every(function (s) { return !AR.usedSrc[s]; }); }
  function markUsed(q) { G.used[q.id] = 1; srcOf(q).forEach(function (s) { AR.usedSrc[s] = 1; }); }

  /* ----- music with fallbacks, file sounds ----- */
  function playM(n) { var e = document.getElementById('m_' + n); playMusic(e && !e._bad ? n : 'title'); }
  function sfile(id, vol) {
    var e = document.getElementById(id); if (!e || e._bad || e.readyState === 0 && e.networkState === 3) return false; if (muted) return true;
    try { e.currentTime = 0; e.volume = vol == null ? 0.8 : vol; var p = e.play(); if (p && p.catch) p.catch(function () {}); } catch (x) {}
    return true;
  }
  function sstop(id) { var e = document.getElementById(id); if (e) try { e.pause(); } catch (x) {} }
  Object.assign(SFX, {
    jump: function () { if (!sfile('s_jump', 0.45)) tone(330, 0.12, 'square', 0.1, 880); },
    horn: function () { if (!sfile('s_horn', 0.8)) { tone(392, 0.35, 'sawtooth', 0.16); tone(494, 0.35, 'sawtooth', 0.12); } },
    engine: function () { sfile('s_engine', 0.7); },
    clink: function () { if (!sfile('s_clink', 0.6)) { tone(2093, 0.09, 'triangle', 0.12); tone(2637, 0.12, 'triangle', 0.09, 0, 0.04); } },
    splash: function () { if (!sfile('s_splash', 0.7)) { noise(0.55, 0.45, 1800); tone(240, 0.3, 'sine', 0.15, 90); } },
    bonk: function () { if (!sfile('s_bonk', 0.7)) { tone(180, 0.09, 'square', 0.25, 70); noise(0.08, 0.4, 2500); } },
    cheer: function () { if (!sfile('s_cheer', 0.6)) SFX.win(); },
    drumroll: function () { if (!sfile('s_drumroll', 0.6)) for (var i = 0; i < 14; i++) noise(0.05, 0.25, 900, i * 0.07); },
    gulp: function () { if (!sfile('s_gulp', 0.8)) tone(300, 0.15, 'sine', 0.2, 120); },
    boing: function () { tone(220, 0.12, 'square', 0.12, 660); tone(660, 0.18, 'square', 0.1, 330, 0.12); },
    blip: function () { tone(1320, 0.05, 'square', 0.08); }
  });
  function wireAudio() {
    var list = document.querySelectorAll ? document.querySelectorAll('audio') : [];
    Array.prototype.forEach.call(list, function (a) {
      var srcs = a.querySelectorAll ? a.querySelectorAll('source') : [];
      var bad = function () { a._bad = true; if (music.cur === a) { music.cur = null; playMusic('title'); } };
      if (srcs.length) srcs[srcs.length - 1].addEventListener('error', bad);
      a.addEventListener('error', function () { if (!srcs.length) bad(); });
    });
  }

  /* ----- drawing helpers ----- */
  function headImg(p, big) { var pl = P[p]; return (pl && (big ? pl.head || pl.small : pl.small || pl.head)) || placeholderHead(); }
  function head(p, cx, bottom, h, o) {
    o = o || {}; var im = o.img || headImg(p, h > 56), w = im.width * h / im.height;
    ctx.save(); if (o.a != null) ctx.globalAlpha = clamp(o.a, 0, 1);
    ctx.drawImage(im, Math.round(cx - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
    if (isHost(p) && A.crown && !o.nocrown) {
      var cw = Math.max(12, Math.round(w * 0.6)), ch = Math.round(cw * 12 / 18);
      ctx.drawImage(A.crown, Math.round(cx - cw / 2), Math.round(bottom - h - ch * 0.6), cw, ch);
    }
    ctx.restore(); return w;
  }
  function title(html, top, extra) { return el('atitle', html, 'top:' + top + 'px;' + (extra || '')); }
  function sub(html, top, extra) { return el('asub', html, 'top:' + top + 'px;' + (extra || '')); }
  function tile(name, y, off) { var m = MF[name]; if (!m) return; var w = m.w * K, x = -(((off % w) + w) % w); spr(name, x, y); spr(name, x + w, y); }
  function scaledMini(pid, team, pose, cx, foot, s, flip) {
    var c = mini(pid, team, pose); if (!c) return;
    ctx.save(); ctx.translate(Math.round(cx), Math.round(foot - 110 * s));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(c, -30 * s, 0, 80 * s, 116 * s); ctx.restore();
  }
  function demoLoop(scene, ms, fn) { var id = setInterval(function () { if (curName !== scene) { clearInterval(id); return; } fn(); }, ms); }
  var timed = {
    timed: true,
    startT: function (s) { this.end = now() + s * 1000; this.lastTick = 99; this.paused = 0; this.done = false; this.early = false; },
    left: timerMix.left, pause: timerMix.pause,
    finish: function () { if (this.done) return; this.done = true; this.over(); },
    next: function () { this.finish(); }
  };
  function timerNum(left) { num(String(Math.max(0, Math.ceil(left))).padStart(2, '0'), 'd14y', W - 44, 10, 'center'); }
  function endGame(k, text) {
    stopListen(); AR.played[k] = (AR.played[k] || 0) + 1; AR.games++; AR.last = text; AR.game = null; G.shown = null; save(); go('board');
  }
  var START = {};

  /* ----- teams for every game: repeat teammates as little as possible ----- */
  function pk(a, b) { return a < b ? a + '~' + b : b + '~' + a; }
  function teamCost(T) {
    var by = {}, c = 0;
    Object.keys(T).forEach(function (p) { (by[T[p]] = by[T[p]] || []).push(p); });
    Object.keys(by).forEach(function (k) {
      var m = by[k];
      for (var i = 0; i < m.length; i++) for (var j = i + 1; j < m.length; j++) { var h = AR.hist[pk(m[i], m[j])] || 0; c += h * h; }
    });
    if (FAM) famCouples().forEach(function (cp) { if (T[cp[0]] && T[cp[0]] === T[cp[1]]) c += 1e6; });
    return c;
  }
  function drawTeams() {
    var fc = FAM ? famCouples() : [];
    if (fc.length === 2) {
      /* family night: the same two teams all evening (Asaf's ask, 18.12) */
      G.tk = TK.slice(0, 2); G.teams = {}; G.score = {}; G.tk.forEach(function (k) { G.score[k] = 0; });
      G.teams[fc[0][0]] = G.tk[0]; G.teams[fc[1][0]] = G.tk[0]; G.teams[fc[0][1]] = G.tk[1]; G.teams[fc[1][1]] = G.tk[1];
      presentIds().filter(function (p) { return !G.teams[p]; }).sort().forEach(function (p) { G.teams[p] = isHost(p) ? G.tk[1] : members(G.tk[0]).length <= members(G.tk[1]).length ? G.tk[0] : G.tk[1]; });
      cache = {}; return;
    }
    var best = null, bestC = 1e9;
    for (var i = 0; i < 40; i++) {
      G.score = {}; drawTeams1();
      var c = teamCost(G.teams);
      if (c < bestC) { bestC = c; best = { teams: Object.assign({}, G.teams), tk: G.tk.slice() }; }
      if (!c) break;
    }
    G.teams = best.teams; G.tk = best.tk; G.score = {}; G.tk.forEach(function (k) { G.score[k] = 0; });
    var by = {};
    Object.keys(G.teams).forEach(function (p) { (by[G.teams[p]] = by[G.teams[p]] || []).push(p); });
    Object.keys(by).forEach(function (k) { var m = by[k]; for (var a = 0; a < m.length; a++) for (var b = a + 1; b < m.length; b++) AR.hist[pk(m[a], m[b])] = (AR.hist[pk(m[a], m[b])] || 0) + 1; });
    cache = {};
  }

  /* ---------- title screen ---------- */
  S.boot = {
    enter: function () {
      this.saved = loadSave();
      el('note', 'לחצו <b>רווח</b> כדי להתחיל · <b>F</b> מסך מלא · <b>H</b> עזרה', 'top:300px;font-size:16px');
      if (this.saved) el('note', 'יש ערב שנעצר באמצע · <b>R</b> כדי להמשיך ממנו', 'top:330px;font-size:14px');
      if (DEMO) el('note', 'מצב הדגמה: שחקנים מדומים, בלי טלפונים', 'top:358px;color:#FF8A9F');
      else {
        if (FAM) el('note', 'ערב משפחתי · הסיפורים על אסף נטענים מההרשמות', 'top:358px;font-size:12px;color:#FFE14A');
        else if (sfOff()) el('note', 'קובץ הסודות עוד לא בתיקייה, אז לוחמי הסודות כבוי. כל השאר עובד.', 'top:358px;font-size:12px;color:#FF8A9F');
        el('note', '<b>D</b> · הדגמה עם שחקנים מדומים', 'top:382px;font-size:12px');
      }
    },
    draw: function (t) { bg('bg_room', 0.45); sprC('arcade_logo', W / 2, 46 + (Math.floor(t / 500) % 2) * 2, { s: 4 }); sprC('arcade_tag', W / 2, 228, { s: 2 }); },
    next: function () { ac(); playM('lobby'); go('lobby'); },
    resume: function () {
      if (!this.saved) return; ac(); restore(this.saved);
      if (AR.game === 'sf' && G.tk.length && hasContent()) { playMusic(G.round === 3 ? 'boss' : 'title'); go('scores'); }
      else { AR.game = null; playM('lobby'); go('board'); }
    }
  };

  /* ---------- lobby: scan, check in, and jump on a bus ---------- */
  var aseen = {};
  function seatOf(p) {
    var s = AR.seats[p]; if (s) return s;
    var g = P[p] && P[p].group === 'bezalel' ? 'jlm' : 'tlv', n = 0;
    Object.keys(AR.seats).forEach(function (k) { if (AR.seats[k].g === g) n++; });
    return (AR.seats[p] = { g: g, i: n });
  }
  function busLayout(n, y0) {
    var k = Math.max(1, Math.ceil(n / 12)), out = [], x0r = 212, x1r = 764;
    if (k === 1) { out.push({ x: Math.round((x0r + x1r) / 2 - (FAM ? 152 : 176)), y: y0 + 18, s: 2 }); return out; }
    var per = Math.min(3, k), w = 176, gap = 6, tot = per * w + (per - 1) * gap, x0 = Math.round((x0r + x1r - tot) / 2);
    for (var i = 0; i < k; i++) out.push({ x: x0 + (i % per) * (w + gap), y: y0 + 14 + Math.floor(i / per) * 72, s: 1 });
    return out;
  }
  function seatPos(name, bus, si) {
    if (FAM) { var fw = MF[name].wins[[0, 1, 2, 3, 5][si % 5]], fx = fw[0] - (si % 5 === 4 ? 24 : 0); return { x: bus.x + (fx + fw[2] / 2) * bus.s, y: bus.y + (fw[1] + fw[3]) * bus.s, h: fw[3] * bus.s * 0.6 }; }
    var win = MF[name].wins[Math.floor(si / 2) % 6], slot = si % 2, s = bus.s;
    return { x: bus.x + (win[0] + win[2] * (slot ? 0.74 : 0.26)) * s, y: bus.y + (win[1] + win[3]) * s, h: win[3] * s * 0.55 };
  }
  function busGroups() {
    var ids = presentIds().filter(function (p) { return !isHost(p); }).sort(function (a, b) { return (present[a] || 0) - (present[b] || 0); });
    var g = { jlm: [], tlv: [] };
    ids.forEach(function (p) { var s = seatOf(p); g[s.g].push(p); });
    g.jlm.sort(function (a, b) { return AR.seats[a].i - AR.seats[b].i; }); g.tlv.sort(function (a, b) { return AR.seats[a].i - AR.seats[b].i; });
    return g;
  }
  function drawBuses(g, lay, t, fly, dx) {
    dx = dx || 0;
    [['jlm', 'bus_jlm'], ['tlv', 'bus_tlv']].forEach(function (pair) {
      var key = pair[0], name = pair[1], ids = g[key], buses = lay[key];
      buses.forEach(function (bus, bi) {
        var b = { x: bus.x + dx, y: bus.y, s: bus.s };
        if (FAM) { var im = A[name]; if (im) { ctx.drawImage(im, 0, 0, 103, im.height, b.x, b.y, 103 * b.s, im.height * b.s); ctx.drawImage(im, 127, 0, im.width - 127, im.height, b.x + 103 * b.s, b.y, (im.width - 127) * b.s, im.height * b.s); } }
        else spr(name, b.x, b.y, { s: b.s });
        ids.slice(bi * 12, bi * 12 + (FAM ? 5 : 12)).forEach(function (p, si) {
          var sp = seatPos(name, b, si), age = fly && aseen[p] ? t - aseen[p] : 9999;
          if (age < 700) {
            var k = age / 700, sx = 110, sy = 300;
            head(p, sx + (sp.x - sx) * k, sy + (sp.y - sy) * k - Math.sin(Math.PI * k) * 90, 22 + (sp.h - 22) * k);
          } else head(p, sp.x, sp.y, sp.h);
        });
        /* Asaf belongs to both crowds, so he drives both buses */
        var hostBus = HOST && isPresent(HOST) && bi === 0;
        if (hostBus) { var d = MF[name].drv; head(HOST, b.x + (d[0] - (FAM ? 24 : 0) + d[2] / 2) * b.s, b.y + (d[1] + d[3]) * b.s, d[3] * b.s * 0.6, { nocrown: b.s < 2 }); }
      });
    });
  }
  S.lobby = {
    hold: 9000,
    enter: function () {
      if (!G.sid) G.sid = Date.now().toString(36);
      AR.game = null; G.phase = 'lobby'; pub();
      el('note', 'סרקו כדי להצטרף', 'top:292px;left:0;right:auto;width:196px;font-size:15px;color:#FFF4E0');
      el('note', FAM ? 'asaft.video/party/?fam' : 'asaft.video/party', 'top:314px;left:0;right:auto;width:196px;font-size:12px');
      el('note', 'ובמסיבה לוחצים <b>אני כאן</b>', 'top:334px;left:0;right:auto;width:196px;font-size:12px');
      this.count = el('note', '', 'top:12px;left:212px;right:0;font-size:16px;color:#FFE14A');
      this.lj = el('lbl', FAM ? 'האוטובוס המשפחתי' : 'האוטובוס מירושלים', 'top:' + (FAM ? 150 : 96) + 'px;left:212px;width:552px');
      this.lt = el('lbl', FAM ? '' : 'האוטובוס מהמרכז', 'top:262px;left:212px;width:552px');
    },
    draw: function (t) {
      bg('bg_room', 0.5);
      spr('arcade_logo', 16, 10, { s: 2 });
      if (A.qr) { ctx.fillStyle = '#000'; ctx.fillRect(36, 160, 124, 124); ctx.fillStyle = '#FFF4E0'; ctx.fillRect(40, 164, 116, 116); if (FAM && A.qrfam) spr('qrfam', 44 + (108 - A.qrfam.width * 4) / 2, 168 + (108 - A.qrfam.height * 4) / 2, { s: 4 }); else spr('qr', 44, 168, { s: 4 }); }
      var g = busGroups(), all = g.jlm.concat(g.tlv);
      all.forEach(function (p) { if (!aseen[p]) { aseen[p] = t; SFX.jump(); toast(nm(p) + ' עלה/תה לאוטובוס!'); } });
      if (HOST && isPresent(HOST) && !aseen[HOST]) { aseen[HOST] = t; SFX.horn(); toast('אסף בהגה!'); }
      var lay = FAM ? { jlm: busLayout(g.jlm.length, 150), tlv: [] } : { jlm: busLayout(g.jlm.length, 96), tlv: busLayout(g.tlv.length, 262) };
      drawBuses(g, lay, t, true);
      var n = all.length + (HOST && isPresent(HOST) ? 1 : 0);
      this.count.textContent = n ? n + (FAM ? ' כבר על האוטובוס' : ' כבר על האוטובוסים') : 'מחכים לנוסעים…';
    },
    next: function () {
      if (presentIds().length < 2) { toast('צריך לפחות שני שחקנים'); return; }
      go('ride');
    }
  };

  /* ---------- the ride to the party ---------- */
  S.ride = {
    enter: function () {
      G.phase = 'ride'; pub(); SFX.horn(); at(600, function () { SFX.engine(); });
      this.g = busGroups();
      title('יוצאים למסיבה!', 18);
      at(7000, function () { go('arrive'); });
    },
    draw: function (t) {
      var e = (t - t0) / 1000, sp = Math.min(1, e / 1.5);
      var off = e * sp;
      spr('ride_sky', 0, 0);
      tile('ride_hills', 130, off * 40);
      tile('ride_city', 176, off * 110);
      ctx.fillStyle = '#26243A'; ctx.fillRect(0, 352, W, 80);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 352, W, 4);
      ctx.fillStyle = '#FFE14A';
      var d = (off * 520) % 96; for (var x = -d; x < W; x += 96) ctx.fillRect(Math.round(x), 394, 48, 6);
      var bob = Math.floor(t / 110) % 2 * 2;
      var g = this.g, lay = FAM ? { jlm: [{ x: Math.round(W / 2 - 152), y: 228 + bob, s: 2 }], tlv: [] } : { jlm: [{ x: 20, y: 228 + bob, s: 2 }], tlv: [{ x: 396, y: 228 + (bob ? 0 : 2), s: 2 }] };
      drawBuses(g, lay, t, false, Math.sin(e * 1.3) * 10);
    },
    next: function () { go('arrive'); }
  };

  /* ---------- arriving at the birthday room ---------- */
  S.arrive = {
    enter: function () {
      sstop('s_engine'); G.phase = 'arrive'; pub(); playM('lobby');
      var self = this, ids = presentIds();
      this.spots = {}; this.out = {};
      ids.forEach(function (p, i) {
        var row = Math.floor(i / 14), col = i % 14;
        self.spots[p] = { x: 64 + col * 48 + (row % 2) * 22, y: 300 + row * 50 };
        at(1500 + i * 90, function () { self.out[p] = now(); if (i % 3 === 0) SFX.jump(); });
      });
      at(1600 + ids.length * 90 + 500, function () { title('הגענו למסיבה!', 40); SFX.win(); });
      at(1600 + ids.length * 90 + 3200, function () { go('menu'); });
    },
    draw: function (t) {
      bg('bg_room');
      var e = t - t0, k = clamp(e / 1300, 0, 1), bx = -380 + (1 - Math.pow(1 - k, 3)) * 420;
      spr('bus_jlm', bx, 60, { s: 2 });
      var self = this;
      Object.keys(this.spots).forEach(function (p) {
        var s = self.spots[p], o = self.out[p]; if (!o) return;
        var a = clamp((t - o) / 600, 0, 1), sx = bx + 330, sy = 170;
        var x = sx + (s.x - sx) * a, y = sy + (s.y - sy) * a - Math.sin(Math.PI * a) * 70;
        drawMini(p, 'white', 'guard', x, y - (a >= 1 ? Math.floor(t / 330 + s.x) % 2 * 2 : 0));
      });
    },
    next: function () { events = []; go('menu'); }
  };

  /* ---------- the menu: five cabinets, the phones vote ---------- */
  function cabX(i) { return 24 + i * 148; }
  S.menu = Object.assign({}, timed, {
    enter: function () {
      AR.n++; this.mqid = G.sid + '-m' + AR.n; G.votes = {}; this.pickT = 0; this.win = null; this.hl = null; this.chosen = false;
      var s = secs(14);
      this.list = GK.map(function (k) { return { k: k, off: gameOff(k) }; });
      this.startT(s); AR.game = null; G.phase = 'menu';
      pub({ mqid: this.mqid, games: this.list.map(function (g) { return { k: g.k, he: GAMES[g.k].he, off: g.off, n: AR.played[g.k] || 0 }; }), secs: s, ends: Date.now() + s * 1000 });
      listenVotes(this.mqid); playM('lobby');
      title('מה משחקים עכשיו?', 12);
      sub('מצביעים בטלפון · הכי הרבה קולות מנצח', 50);
      this.list.forEach(function (g, i) {
        el('lbl', GAMES[g.k].he + (AR.played[g.k] ? '<br><span style="font-size:10px;color:#C9BFE8">שיחקנו ×' + AR.played[g.k] + '</span>' : ''), 'top:358px;left:' + cabX(i) + 'px;width:128px');
        if (g.off) el('lbl', g.k === 'whack' ? 'אסף לא כאן' : FAM ? (hasContent() ? 'כבר שיחקנו' : 'אין סיפורים') : hasContent() ? 'הסודות כבר נחשפו' : 'אין סודות', 'top:230px;left:' + cabX(i) + 'px;width:128px;color:#FF8A9F');
      });
      if (DEMO) demoMenu(this.mqid);
    },
    tally: function () {
      var c = {}, v = G.votes || {};
      Object.keys(v).forEach(function (p) { var k = v[p]; if (isPresent(p) && GAMES[k] && !gameOff(k)) c[k] = (c[k] || 0) + 1; });
      return c;
    },
    over: function () {
      stopListen();
      var self = this, c = this.tally(), keys = this.list.filter(function (g) { return !g.off; }).map(function (g) { return g.k; }), max = 0;
      keys.forEach(function (k) { max = Math.max(max, c[k] || 0); });
      var top = keys.filter(function (k) { return (c[k] || 0) === max; }), win;
      if (!max) {
        var least = Math.min.apply(null, keys.map(function (k) { return AR.played[k] || 0; }));
        top = keys.filter(function (k) { return (AR.played[k] || 0) === least; });
      }
      var hv = HOST && G.votes ? G.votes[HOST] : null;
      win = top.length === 1 ? top[0] : top.indexOf(hv) >= 0 ? hv : top[Math.floor(Math.random() * top.length)];
      this.win = win; this.pickT = now(); this.counts = c;
      G.phase = 'menu_pick'; pub({ pick: win, he: GAMES[win].he, tie: top.length > 1 });
      var len = top.length, wi = top.indexOf(win), steps = len > 1 ? 8 + (((wi - 8) % len) + len) % len + 1 : 1, T = 0;
      for (var i = 0; i < steps; i++) { (function (i) { T += len > 1 ? 70 + i * 22 : 200; at(now() - t0 + T, function () { self.hl = top[i % len]; SFX.blip(); }); })(i); }
      at(now() - t0 + T + 350, function () { self.hl = win; self.chosen = true; SFX.win(); title(GAMES[win].he + '!', 74, 'font-size:34px;color:#FF77A8'); });
      at(now() - t0 + T + 2400, function () { startGame(win); });
    },
    draw: function (t) {
      bg('bg_room', 0.42);
      var self = this, c = this.pickT ? this.counts : this.tally(), ids = presentIds();
      this.list.forEach(function (g, i) {
        var x = cabX(i), y = 136, on = self.hl === g.k;
        if (on) { ctx.fillStyle = self.chosen && Math.floor(t / 120) % 2 ? '#FF77A8' : '#FFE14A'; ctx.fillRect(x - 6, y - 6, 140, 228); }
        spr(GAMES[g.k].cab, x, y, { s: 2, a: g.off ? 0.3 : 1 });
        var sc = MF[GAMES[g.k].cab].scr, sx = x + sc[0] * 2, sy = y + sc[1] * 2, sw = sc[2] * 2, sh = sc[3] * 2;
        if (!g.off && ids.length) {
          ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
          var p = ids[(i * 3 + Math.floor(t / 2500)) % ids.length], ph = t / 700 + i;
          head(p, sx + sw / 2 + Math.sin(ph) * (sw / 2 - 14), sy + sh - 4 - Math.abs(Math.sin(ph * 1.7)) * 20, 30, { nocrown: true });
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (var yy = sy; yy < sy + sh; yy += 3) ctx.fillRect(sx, yy, sw, 1);
          ctx.restore();
        }
        var n = c[g.k] || 0;
        if (n) num(String(n), 'd14y', x + 64, 102, 'center');
        var vs = Object.keys(G.votes || {}).filter(function (p) { return G.votes[p] === g.k && isPresent(p); }).slice(0, 12);
        vs.forEach(function (p, j) { head(p, x + 14 + (j % 6) * 20, 404 + Math.floor(j / 6) * 22, 18, { nocrown: true }); });
      });
      if (!this.pickT) earlyEnd(this, ids, function (p) { var k = (G.votes || {})[p]; return GAMES[k] && !gameOff(k); });
      if (!this.pickT) { var left = timerTick(this); timerNum(left); if (!this.paused && left <= 0) this.finish(); }
    },
    next: function () {
      if (!this.pickT) { this.finish(); return; }
      if (this.chosen) { events = []; startGame(this.win); }
    }
  });
  function startGame(k) {
    AR.game = k; G.score = {}; G.shown = null; save();
    if (GAMES[k].teams) go('ateams', k); else START[k]();
  }

  /* ---------- the team draw before a team game ---------- */
  S.ateams = {
    enter: function (k) {
      this.k = k; drawTeams(); save();
      G.phase = 'teams'; pub({ gname: GAMES[k].he });
      var self = this, T = G.tk.length, colW = W / T, order = [];
      this.shown = {}; this.pos = {};
      title(GAMES[k].he + ': הקבוצות', 10, 'font-size:24px');
      G.tk.forEach(function (tk, i) {
        var cx = colW * i + colW / 2, ms = members(tk);
        ms.forEach(function (p, j) {
          order.push(p);
          var cols = ms.length > 6 ? 3 : 2, sp = cols === 3 ? 50 : 56;
          self.pos[p] = { x: cx - sp * (cols - 1) / 2 + (j % cols) * sp, y: 178 + Math.floor(j / cols) * 84, t: tk };
        });
      });
      order.forEach(function (p, i) {
        at(500 + i * 160, function () { self.shown[p] = now(); SFX.coin(); var ps = self.pos[p]; el('tag', esc(nm(p)), 'left:' + (ps.x - 40) + 'px;top:' + (ps.y + 1) + 'px'); });
      });
      at(700 + order.length * 160, function () { SFX.win(); });
    },
    draw: function (t) {
      bg('bg_room', 0.55);
      var self = this, colW = W / G.tk.length;
      G.tk.forEach(function (tk, i) { sprC('tnbig_' + tk, colW * i + colW / 2, 60); });
      Object.keys(this.pos).forEach(function (p) {
        if (!self.shown[p]) return;
        var ps = self.pos[p], age = t - self.shown[p], drop = age < 250 ? (1 - age / 250) * 50 : 0;
        drawMini(p, ps.t, 'cheer', ps.x, ps.y - drop);
      });
    },
    next: function () { if (events.length) { events.forEach(function (e) { e.fn(); }); events = []; return; } START[this.k](); }
  };

  /* ---------- the scoreboard between games ---------- */
  function rankAll() {
    var ids = presentIds();
    Object.keys(AR.ps).forEach(function (p) { if (P[p] && ids.indexOf(p) < 0) ids.push(p); });
    return ids.sort(function (a, b) { return (AR.ps[b] || 0) - (AR.ps[a] || 0) || nm(a).localeCompare(nm(b), 'he'); });
  }
  S.board = {
    hold: 6000,
    enter: function () {
      G.phase = 'board'; AR.game = null; G.shown = null; save(); playM('lobby');
      var r = this.rank = rankAll();
      pub({ rank: r.slice(0, 60), last: AR.last });
      if (AR.last) sub(esc(AR.last), 64, 'font-size:15px;color:#FFE14A');
      var cols = MF.podium.cols, px = 164, py = 292;
      [0, 1, 2].forEach(function (i) {
        var p = r[i]; if (!p) return;
        var c = cols[i], cx = px + c[0] * 2 + c[2], top = py + c[1] * 2;
        el('tag', esc(nm(p)) + '<br><span style="color:#FFE14A">' + (AR.ps[p] || 0) + '</span>', 'left:' + (cx - 40) + 'px;top:' + (top - 146) + 'px;font-size:13px;line-height:1.2');
      });
      r.slice(3, 15).forEach(function (p, j) {
        var left = j < 6, y = 104 + (j % 6) * 36, x = left ? 12 : W - 44;
        el('brow', (j + 4) + '. ' + esc(nm(p)) + ' · <b dir="ltr">' + (AR.ps[p] || 0) + '</b>', 'top:' + (y + 6) + 'px;left:' + (left ? x + 34 : x - 152) + 'px;text-align:' + (left ? 'left' : 'right'));
      });
      el('note', 'רווח · חוזרים לארקייד', 'top:410px;font-size:12px');
      SFX.win();
    },
    draw: function (t) {
      bg('bg_room', 0.45); sprC('c_pop_scores', W / 2, 8);
      var r = this.rank, cols = MF.podium.cols, px = 164, py = 292;
      spr('podium', px, py, { s: 2 });
      [0, 1, 2].forEach(function (i) {
        var p = r[i]; if (!p) return;
        var c = cols[i], cx = px + c[0] * 2 + c[2], top = py + c[1] * 2;
        drawMini(p, 'white', 'guard', cx, top - (Math.floor(t / 380 + i) % 2) * 2);
      });
      r.slice(3, 15).forEach(function (p, j) { var left = j < 6, y = 104 + (j % 6) * 36, x = left ? 12 : W - 44; head(p, x + 16, y + 30, 28); });
    },
    next: function () { go('menu'); }
  };

  /* ================================================== SECRET FIGHTER inside the arcade */
  START.sf = function () {
    G.round = 1; G.qi = 0; G.rq = []; G.fin = null; G.hp = { team: CFG.hp, boss: CFG.hp }; save();
    go('intro', 1);
  };
  S.vote.timed = S.fvote.timed = true;
  S.end.next = function () {
    var who = this.who;
    G.tk.forEach(function (t) { addPts(members(t), G.score[t] || 0); });
    if (who === 'team') addPts(members(G.fin).filter(function (p) { return !isHost(p); }), 200);
    else if (HOST) addPts([HOST], 200);
    endGame('sf', (FAM ? 'מי סיפר על אסף: ' : 'לוחמי הסודות: ') + (who === 'team' ? TNAME[G.fin] + ' ניצחו את הבוס' : 'הבוס נשאר אלוף'));
  };

  /* ================================================== SUMO HEADS */
  var SU = null, tapSub = null;
  function sideIds(s) {
    if (s === 'all') return presentIds().filter(function (p) { return !isHost(p); });
    if (s === 'host') return HOST && isPresent(HOST) ? [HOST] : [];
    return members(s);
  }
  function sideName(s) { return s === 'all' ? 'כולם' : s === 'host' ? 'אסף הענק' : TNAME[s]; }
  function sideCol(s) { return s === 'all' ? '#FFF4E0' : s === 'host' ? '#FFD23F' : TC[s][0]; }
  function sideSpan(s) { return '<span style="color:' + sideCol(s) + '">' + sideName(s) + '</span>'; }
  START.sumo = function () {
    var tk = shuffle(G.tk), b = [];
    if (tk.length === 2) b.push({ a: tk[0], b: tk[1], fin: 1 });
    else if (tk.length === 3) { b.push({ a: tk[0], b: tk[1] }); b.push({ a: '#0', b: tk[2], fin: 1 }); }
    else { b.push({ a: tk[0], b: tk[1] }); b.push({ a: tk[2], b: tk[3] }); b.push({ a: '#0', b: '#1', fin: 1 }); }
    if (HOST && isPresent(HOST) && presentIds().length > 2) b.push({ a: 'all', b: 'host', bonus: 1 });
    SU = { bouts: b, i: 0, wins: [], champ: null };
    playM('sumo'); go('sumo_vs');
  };
  function boutSide(s) { return s.charAt(0) === '#' ? SU.wins[+s.slice(1)] : s; }
  function boutPub(o) { return { a: o.a, b: o.b, id: o.bid, bonus: !!o.bt.bonus, fin: !!o.bt.fin, A: sideIds(o.a), B: sideIds(o.b) }; }
  function drawSide(s, front, foot, dir, t, st) {
    var ids = sideIds(s);
    if (s === 'host') {
      if (!ids.length) return;
      var pose = st === 'won' ? 'cheer' : 'punch';
      if (st === 'lost') { drawMini(HOST, G.teams[HOST] || 'yellow', 'guard', front + dir * 60, foot, { lying: true, flip: dir > 0 }); dizzy(front + dir * 60, foot - 50, t); return; }
      scaledMini(HOST, G.teams[HOST] || 'yellow', pose, front + dir * 40, foot, 2, dir > 0);
      return;
    }
    var show = ids.slice(0, 10);
    for (var i = show.length - 1; i >= 0; i--) {
      var p = show[i], x = front + dir * (26 + i * 22), y = foot - (i % 2) * 10, tm = G.teams[p] || 'red';
      if (st === 'lost') { drawMini(p, tm, 'guard', x + dir * 30, y, { lying: true, flip: dir > 0 }); if (i < 2) dizzy(x + dir * 30, y - 40, t); }
      else drawMini(p, tm, st === 'won' ? 'cheer' : i === 0 ? 'punch' : 'jump', x + (st ? 0 : (Math.floor(t / 90 + i) % 2)), y, { flip: dir > 0 });
    }
    if (ids.length > 10) num('+' + (ids.length - 10), 'd10w', front + dir * 260, foot - 120, 'center');
  }
  function sumoScene(a, b, p, t, st) {
    bg('bg_arena');
    var cx = W / 2 + clamp(p, -1.3, 1.3) * 290, foot = 372;
    drawSide(b, cx + 10, foot, 1, t, st && st[b]);
    drawSide(a, cx - 10, foot, -1, t, st && st[a]);
  }
  S.sumo_vs = {
    enter: function () {
      var bt = SU.bouts[SU.i];
      this.o = { a: boutSide(bt.a), b: boutSide(bt.b), bt: bt, bid: G.sid + '-s' + AR.n + '-' + SU.i };
      this.n = 0; this.cd = 0;
      G.phase = 'sumo_vs'; pub({ bout: boutPub(this.o) });
      title(bt.bonus ? 'בונוס: כולם נגד אסף הענק!' : (bt.fin ? 'הגמר: ' : 'קרב ' + (SU.i + 1) + ': ') + (bt.bonus ? '' : sideSpan(this.o.a) + ' נגד ' + sideSpan(this.o.b)), 18);
      sub(bt.bonus ? 'אסף לבד מול כולם: הקצב שלו מול הקצב הממוצע של כל השאר.' : 'לוחצים הכי מהר שאפשר על הכפתור בטלפון. מי שדוחף את השני מחוץ לזירה מנצח.', 58, 'left:110px;right:110px;background:rgba(18,11,46,.85);padding:4px 10px;border:2px solid #000');
      SFX.fight();
    },
    draw: function (t) {
      sumoScene(this.o.a, this.o.b, 0, t, null);
      if (this.n) num(String(this.n), 'd14y', W / 2, 150, 'center', 4);
    },
    next: function () {
      if (this.cd) return;
      var self = this; this.cd = now();
      [3, 2, 1].forEach(function (n, k) { at(now() - t0 + k * 800, function () { self.n = n; SFX.tick(); }); });
      at(now() - t0 + 2400, function () { go('sumo_go', self.o); });
    }
  };
  S.sumo_go = Object.assign({}, timed, {
    enter: function (o) {
      var self = this, s = secs(20);
      this.o = o; this.p = 0; this.out = 0; this.hist = {}; this.fa = 0; this.fb = 0; this.lt = now();
      this.startT(s); G.phase = 'sumo_go';
      pub({ bout: boutPub(o), secs: s, ends: Date.now() + s * 1000 });
      if (tapSub) tapSub.close();
      tapSub = db.listen('taps/' + o.bid, function (v) { self.recv(v || {}); });
      el('lbl', sideSpan(o.a), 'top:52px;left:20px;width:200px;font-size:16px');
      el('lbl', sideSpan(o.b), 'top:52px;left:548px;width:200px;font-size:16px');
      SFX.fight();
      if (DEMO) {
        var cnt = {}, sp = {};
        sideIds(o.a).concat(sideIds(o.b)).forEach(function (p) { cnt[p] = 0; sp[p] = isHost(p) ? 9 : 3 + Math.random() * 6; });
        demoLoop('sumo_go', 200, function () { Object.keys(cnt).forEach(function (p) { cnt[p] += Math.round(sp[p] * 0.2 + Math.random()); }); self.recv(Object.assign({}, cnt)); });
      }
    },
    recv: function (v) {
      var t = now(), self = this;
      Object.keys(v).forEach(function (p) {
        var n = +v[p] || 0, h = self.hist[p] || (self.hist[p] = []);
        if (!h.length || h[h.length - 1][1] !== n) h.push([t, n]);
        while (h.length > 2 && t - h[1][0] > 1600) h.shift();
      });
    },
    rate: function (p, t) {
      var h = this.hist[p]; if (!h || !h.length) return 0;
      var last = h[h.length - 1]; if (t - last[0] > 1300) return 0;
      var base = h[0];
      for (var i = 0; i < h.length; i++) if (t - h[i][0] >= 1000) base = h[i];
      var dt = Math.max(0.5, (t - base[0]) / 1000);
      return Math.min(12, (last[1] - base[1]) / dt);
    },
    force: function (s, t) {
      var ids = sideIds(s), self = this, sum = 0;
      ids.forEach(function (p) { sum += self.rate(p, t); });
      return sum / Math.max(1, ids.length);
    },
    draw: function (t) {
      var dt = Math.min(0.1, (t - this.lt) / 1000); this.lt = t;
      if (!this.done && !this.paused) {
        this.fa = this.force(this.o.a, t); this.fb = this.force(this.o.b, t);
        this.p += (this.fa - this.fb) * 0.06 * dt;
        if (Math.abs(this.p) >= 1) { this.out = this.p > 0 ? 1 : -1; this.finish(); }
      }
      sumoScene(this.o.a, this.o.b, this.p, t, null);
      var bw = 150;
      [[this.fa, W / 2 - 40 - bw, this.o.a], [this.fb, W / 2 + 40, this.o.b]].forEach(function (m) {
        ctx.fillStyle = '#000'; ctx.fillRect(m[1] - 2, 404, bw + 4, 16);
        ctx.fillStyle = '#2A2440'; ctx.fillRect(m[1], 406, bw, 12);
        ctx.fillStyle = sideCol(m[2]); ctx.fillRect(m[1], 406, Math.round(bw * clamp(m[0] / 12, 0, 1)), 12);
      });
      var left = timerTick(this); timerNum(left);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () {
      if (tapSub) { tapSub.close(); tapSub = null; }
      var o = this.o, win;
      if (this.out) win = this.out > 0 ? o.a : o.b;
      else if (Math.abs(this.p) > 0.001) win = this.p > 0 ? o.a : o.b;
      else win = this.fa >= this.fb ? o.a : o.b;
      go('sumo_out', Object.assign({}, o, { win: win, lose: win === o.a ? o.b : o.a, p: this.out ? this.out * 1.3 : this.p }));
    }
  });
  S.sumo_out = {
    enter: function (o) {
      var bt = o.bt, self = this, wids = sideIds(o.win), v;
      this.o = o; this.pops = [];
      if (!bt.bonus) SU.wins[SU.i] = o.win;
      if (bt.bonus) v = o.win === 'host' ? 200 : 50;
      else v = bt.fin ? 200 : 100;
      addPts(wids, v);
      if (G.score[o.win] != null) G.score[o.win] += v;
      if (bt.fin) SU.champ = o.win;
      G.phase = 'sumo_out'; pub({ bout: boutPub(o), win: o.win, pts: v });
      SFX.ko(); shake = now(); at(700, function () { SFX.win(); });
      SFX.cheer();
      title(bt.bonus ? (o.win === 'host' ? 'אסף הענק ניצח את כולם!' : 'כולם הפילו את אסף!') : sideSpan(o.win) + (bt.fin ? ' אלופי הסומו!' : ' ניצחו!'), 22);
      sub('<b dir="ltr">+' + v + '</b> לכל מי שבצד המנצח', 64);
    },
    draw: function (t) {
      var st = {}; st[this.o.win] = 'won'; st[this.o.lose] = 'lost';
      ctx.save(); ctx.translate(shakeX(t), 0);
      sumoScene(this.o.a, this.o.b, this.o.p, t, st);
      ctx.restore();
    },
    next: function () {
      SU.i++;
      if (SU.i < SU.bouts.length) go('sumo_vs');
      else endGame('sumo', 'סומו ראשים: ' + (SU.champ ? TNAME[SU.champ] + ' אלופי הסומו' : 'נגמר'));
    }
  };

  /* ================================================== WHACK THE FACE */
  var WK = null, whackSub = null;
  var CELLX = [224, 384, 544], CELLY = [168, 258, 348];
  START.whack = function () { playM('whack'); go('whack_who'); };
  S.whack_who = {
    hold: 6000,
    enter: function () {
      G.phase = 'whack_who'; pub();
      if (FAM) { title('הכה את אסף!', 20); sub('רק אסף קופץ מהארגזים. מכים בו בטלפון, 45 שניות.', 64); sub('כל מכה באסף <b dir="ltr">+50</b>', 90); }
      else {
      title('הכה את הפרצוף!', 20);
      sub('פרצופים קופצים מהארגזים. מכים בטלפון, 45 שניות.', 64);
      sub('פרצוף מקבוצה אחרת <b dir="ltr">+10</b> · חבר/ה לקבוצה <b dir="ltr">−20</b> · אסף <b dir="ltr">+50</b>', 90);
      }
    },
    draw: function (t) {
      bg('bg_market', 0.45);
      var colW = W / G.tk.length;
      G.tk.forEach(function (tk, i) {
        sprC('tnbig_' + tk, colW * i + colW / 2, 140);
        members(tk).forEach(function (p, j) { head(p, colW * i + colW / 2 - 60 + (j % 4) * 40, 250 + Math.floor(j / 4) * 46 - (Math.floor(t / 400 + j) % 2) * 2, 38); });
      });
    },
    next: function () { go('whack_go'); }
  };
  function whackSched(faces, s) {
    var out = [], free = [0, 0, 0, 0, 0, 0, 0, 0, 0], t = 300, hi = HOST ? faces.indexOf(HOST) : -1, others = [];
    faces.forEach(function (p, i) { if (i !== hi) others.push(i); });
    if (!others.length) others = [0];
    while (t < s * 1000 - 700) {
      var prog = t / (s * 1000), dur = Math.round(1350 - prog * 450 + Math.random() * 200);
      var active = out.filter(function (o) { return o[2] <= t && o[2] + o[3] > t; }).length;
      var cells = []; for (var c = 0; c < 9; c++) if (free[c] <= t) cells.push(c);
      if (active < 3 && cells.length) {
        var cell = cells[Math.floor(Math.random() * cells.length)];
        var i = hi >= 0 && Math.random() < 0.08 ? hi : others[Math.floor(Math.random() * others.length)];
        out.push([cell, i, t, dur]); free[cell] = t + dur + 200;
      }
      t += Math.round(330 + Math.random() * 250 - prog * 120);
    }
    return out;
  }
  function whackPts(hitter, target) {
    if (isHost(target) && !isHost(hitter)) return 50;
    return G.teams[hitter] && G.teams[hitter] === G.teams[target] ? -20 : 10;
  }
  S.whack_go = Object.assign({}, timed, {
    enter: function () {
      var self = this, s = secs(45), lead = 1500;
      this.faces = FAM && hostHere() ? [HOST] : presentIds(); this.sched = whackSched(this.faces, s);
      this.wid = G.sid + '-w' + AR.n; this.start0 = now() + lead; this.sc = {}; this.hitsOn = {}; this.prevH = {}; this.fx = [];
      this.startT(s + lead / 1000); G.phase = 'whack_go';
      pub({ wid: this.wid, faces: this.faces, sched: this.sched, lead: lead, secs: s, ends: Date.now() + s * 1000 + lead });
      if (whackSub) whackSub.close();
      whackSub = db.listen('whack/' + this.wid, function (v) { self.recv(v || {}); });
      el('asub', 'פרצוף מקבוצה אחרת <b dir="ltr">+10</b><br>חבר/ה לקבוצה <b dir="ltr">−20</b><br>אסף <b dir="ltr">+50</b>', 'top:70px;left:8px;right:auto;width:150px;text-align:right;font-size:12px;background:rgba(18,11,46,.88);padding:6px 8px;border:2px solid #000');
      if (DEMO) {
        var mine = {};
        demoLoop('whack_go', 160, function () {
          var e = now() - self.start0; if (e < 0) return;
          var act = self.sched.filter(function (o) { return o[2] <= e && o[2] + o[3] > e; }); if (!act.length || Math.random() < 0.3) return;
          var pop = act[Math.floor(Math.random() * act.length)], target = self.faces[pop[1]];
          var hitter = self.faces[Math.floor(Math.random() * self.faces.length)]; if (hitter === target) return;
          var m = mine[hitter] || (mine[hitter] = { p: 0, h: {} });
          m.p += whackPts(hitter, target); m.h[target] = (m.h[target] || 0) + 1;
          self.recv(JSON.parse(JSON.stringify(mine)));
        });
      }
    },
    popAt: function (target, e) {
      var best = null, bd = 1e9, self = this;
      this.sched.forEach(function (o) {
        if (self.faces[o[1]] !== target) return;
        var d = e < o[2] ? o[2] - e : e > o[2] + o[3] ? e - o[2] - o[3] : 0;
        if (d < bd) { bd = d; best = o; }
      });
      return bd < 800 ? best : null;
    },
    recv: function (v) {
      var self = this, e = now() - this.start0;
      Object.keys(v).forEach(function (p) {
        var r = v[p] || {}, h = r.h || {}, prev = self.prevH[p] || {};
        self.sc[p] = +r.p || 0;
        Object.keys(h).forEach(function (tg) {
          var d = (+h[tg] || 0) - (prev[tg] || 0); if (d <= 0) return;
          self.hitsOn[tg] = (self.hitsOn[tg] || 0) + d;
          var pop = self.popAt(tg, e);
          self.fx.push({ c: pop ? pop[0] : Math.floor(Math.random() * 9), t: now(), col: (TC[G.teams[p]] || ['#FFE14A'])[0] });
          SFX.bonk();
        });
        self.prevH[p] = Object.assign({}, h);
      });
    },
    draw: function (t) {
      var self = this, e = now() - this.start0;
      bg('bg_market');
      G.tk.forEach(function (tk) { G.score[tk] = members(tk).reduce(function (s, p) { return s + (self.sc[p] || 0); }, 0); });
      hud('pop', null);
      for (var c = 0; c < 9; c++) {
        var cx = CELLX[c % 3], top = CELLY[Math.floor(c / 3)];
        this.sched.forEach(function (o) {
          if (o[0] !== c || e < o[2] || e > o[2] + o[3]) return;
          var a = e - o[2], b = o[2] + o[3] - e, rise = Math.min(1, a / 120, b / 120);
          head(self.faces[o[1]], cx, top + 18 - rise * 46, 50);
        });
        spr('crate', cx - 64, top, { s: 2 });
      }
      this.fx = this.fx.filter(function (f) { return t - f.t < 600; });
      this.fx.forEach(function (f) {
        var a = t - f.t, cx = CELLX[f.c % 3], top = CELLY[Math.floor(f.c / 3)];
        if (a < 300) { burst(cx, top - 10, 18 + a / 20, ['#000000', f.col, '#FFE14A', '#FFFFFF'], 9, a / 200); spr('mallet', cx - 10, top - 76, { s: 2, rot: -0.9 + Math.min(1, a / 120) * 0.9 }); }
        else dizzy(cx, top - 40, t);
      });
      var top5 = Object.keys(this.sc).sort(function (a, b) { return self.sc[b] - self.sc[a]; }).slice(0, 5);
      top5.forEach(function (p, i) { var y = 92 + i * 44; head(p, 650, y + 34, 32); num(String(self.sc[p]), self.sc[p] < 0 ? 'd7r' : 'd7y', 676, y + 12); });
      var left = timerTick(this);
      if (e < 0) num(String(Math.ceil(-e / 1000)), 'd14y', W / 2, 60, 'center', 3);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () {
      if (whackSub) { whackSub.close(); whackSub = null; }
      go('whack_end', { sc: this.sc, hitsOn: this.hitsOn });
    }
  });
  function woundedHead(p) {
    var key = 'w|' + p; if (cache[key]) return cache[key];
    var hd = P[p] && P[p].head; if (!hd) return placeholderHead();
    var c = canvas(hd.width, hd.height), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(hd, 0, 0); wounds(x, 0, 0, hd.width, hd.height);
    pxEll(x, hd.width * 0.66, hd.height * 0.5, Math.round(hd.width * 0.12), Math.round(hd.height * 0.08), 'rgba(34,6,52,0.75)');
    pxEll(x, hd.width * 0.25, hd.height * 0.25, 5, 4, '#000'); pxEll(x, hd.width * 0.25, hd.height * 0.25, 4, 3, '#FF4F66');
    cache[key] = c; return c;
  }
  S.whack_end = {
    enter: function (r) {
      var self = this, sc = r.sc, hits = r.hitsOn;
      this.top = Object.keys(hits).filter(function (p) { return P[p]; }).sort(function (a, b) { return hits[b] - hits[a]; }).slice(0, 3);
      var best = Object.keys(sc).sort(function (a, b) { return sc[b] - sc[a]; })[0];
      Object.keys(sc).forEach(function (p) { addPts([p], sc[p]); });
      G.tk.forEach(function (tk) { G.score[tk] = members(tk).reduce(function (s, p) { return s + (sc[p] || 0); }, 0); });
      G.phase = 'whack_end'; pub({ top: this.top, hits: hits, best: best || null, bestPts: best ? sc[best] : 0 });
      title('הכי חטפו הערב', 18); SFX.ko();
      var xs = [384, 214, 554];
      this.top.forEach(function (p, i) { el('tag', esc(nm(p)) + '<br>' + hits[p] + ' מכות', 'left:' + (xs[i] - 40) + 'px;top:' + (i ? 318 : 334) + 'px;font-size:14px;line-height:1.25'); });
      if (best) sub('מלך/ת הפטיש: <b>' + esc(nm(best)) + '</b> עם ' + sc[best] + ' נקודות', 386, 'font-size:16px');
      this.best = best; this.bestPts = best ? sc[best] : 0;
    },
    draw: function (t) {
      bg('bg_market', 0.4);
      var xs = [384, 214, 554], hs = [150, 118, 118];
      this.top.forEach(function (p, i) {
        var h = hs[i], im = woundedHead(p), bottom = (i ? 310 : 326) - (Math.floor(t / 420 + i) % 2) * 2;
        head(p, xs[i], bottom, h, { img: im }); dizzy(xs[i], bottom - h - 6, t);
      });
    },
    next: function () { endGame('whack', 'הכה את הפרצוף: ' + (this.best ? nm(this.best) + ' עם ' + this.bestPts + ' נקודות' : 'נגמר')); }
  };

  /* ================================================== HALF HALF */
  var HF = null;
  START.half = function () {
    var ids = presentIds().filter(function (p) { return !isHost(p); });
    var L = shuffle(ids.filter(function (p) { return P[p].group === 'bezalel'; })), R = shuffle(ids.filter(function (p) { return P[p].group !== 'bezalel'; }));
    var same = !L.length || !R.length;
    if (same) { var all = shuffle(ids); L = all.filter(function (p, i) { return i % 2 === 0; }); R = all.filter(function (p, i) { return i % 2 === 1; }); }
    var host = HOST && isPresent(HOST) && P[HOST], n = host ? 7 : 8, rounds = [];
    for (var i = 0; i < n && L.length && R.length; i++) { var a = L[i % L.length], b = R[i % R.length]; if (a !== b) rounds.push({ a: a, b: b }); }
    if (host) {
      /* Asaf is from both Jerusalem and the centre: his half goes on either side, with anyone */
      var hb = Math.random() < 0.5;
      if (ids.length) { var o = ids[Math.floor(Math.random() * ids.length)]; rounds.push(hb ? { a: HOST, b: o, asaf: 1 } : { a: o, b: HOST, asaf: 1 }); }
    }
    var all2 = presentIds();
    HF = { rounds: rounds, i: 0, tot: {}, same: same,
      L: same ? all2 : all2.filter(function (p) { return isHost(p) || P[p].group === 'bezalel'; }),
      R: same ? all2 : all2.filter(function (p) { return isHost(p) || P[p].group !== 'bezalel'; }) };
    playM('half');
    if (!rounds.length) { toast('צריך לפחות שני שחקנים עם תמונה'); endGame('half', 'חצי חצי: לא היו מספיק שחקנים'); return; }
    go('half_go');
  };
  function composite(a, b) {
    var ha = headImg(a, true), hb = headImg(b, true), Hc = 120;
    var wa = Math.round(ha.width * Hc / ha.height), wb = Math.round(hb.width * Hc / hb.height);
    var la = Math.round(wa / 2), rb = wb - Math.round(wb / 2);
    var c = canvas(la + rb, Hc), x = c.getContext('2d');
    x.drawImage(ha, 0, 0, ha.width / 2, ha.height, 0, 0, la, Hc);
    x.drawImage(hb, hb.width / 2, 0, hb.width / 2, hb.height, la, 0, rb, Hc);
    c._la = la; return c;
  }
  function pixelated(c, bs, store) {
    if (bs <= 1) return c;
    if (store[bs]) return store[bs];
    var s = canvas(Math.max(1, Math.ceil(c.width / bs)), Math.max(1, Math.ceil(c.height / bs))), x = s.getContext('2d');
    x.imageSmoothingEnabled = true; x.drawImage(c, 0, 0, s.width, s.height);
    return (store[bs] = s);
  }
  var HSCALE = 1.6;
  function cityOf(p) { return isHost(p) ? 'ירושלים ומהמרכז' : CITY[P[p] && P[p].group === 'bezalel' ? 'bezalel' : 'home']; }
  S.half_go = Object.assign({}, timed, {
    enter: function () {
      var self = this, rd = this.rd = HF.rounds[HF.i], s = secs(15);
      this.hid = G.sid + '-h' + AR.n + '-' + HF.i; this.comp = composite(rd.a, rd.b); this.pix = {}; this.seen = {};
      this.startT(s); G.phase = 'half_go'; G.votes = {};
      pub({ hid: this.hid, r: HF.i + 1, rt: HF.rounds.length, secs: s, ends: Date.now() + s * 1000, L: HF.L, R: HF.R, same: HF.same, asaf: !!rd.asaf });
      if (voteSub) voteSub.close();
      voteSub = db.listen('votes/' + this.hid, function (v) { self.recv(v || {}); });
      title(rd.asaf ? 'חצי אסף!' : 'מי בתמונה?', 12);
      sub('סבב ' + (HF.i + 1) + ' מתוך ' + HF.rounds.length + ' · בוחרים בטלפון את שני החצאים · מהר יותר = יותר נקודות', 52);
      if (!HF.same) { el('lbl', 'חצי שמאל<br>' + CITY.bezalel, 'top:180px;left:60px;width:160px;font-size:16px'); el('lbl', 'חצי ימין<br>' + CITY.home, 'top:180px;left:548px;width:160px;font-size:16px'); }
      this.cnt = el('asub', '', 'top:398px');
      if (DEMO) presentIds().forEach(function (p) {
        setTimeout(function () {
          if (curName !== 'half_go' || self.rd !== rd) return;
          var v = Object.assign({}, G.votes); v[p] = { l: Math.random() < 0.6 ? rd.a : HF.L[Math.floor(Math.random() * HF.L.length)], r: Math.random() < 0.6 ? rd.b : HF.R[Math.floor(Math.random() * HF.R.length)] };
          self.recv(v);
        }, 800 + Math.random() * s * 800);
      });
    },
    recv: function (v) {
      G.votes = v; var self = this, t = now();
      Object.keys(v).forEach(function (p) {
        var x = v[p] || {}, k = x.l + '|' + x.r;
        if (!self.seen[p] || self.seen[p].k !== k) self.seen[p] = { k: k, t: t, l: x.l, r: x.r };
      });
    },
    draw: function (t) {
      bg('bg_show');
      var e = (now() - t0) / 1000, blocks = [16, 11, 8, 5, 3], bs = blocks[Math.min(4, Math.floor(e / 3))];
      var im = pixelated(this.comp, bs, this.pix), w = this.comp.width * HSCALE, h = this.comp.height * HSCALE;
      ctx.fillStyle = '#000'; ctx.fillRect(Math.round(W / 2 - w / 2 - 6), 104, Math.round(w + 12), Math.round(h + 12));
      ctx.drawImage(im, Math.round(W / 2 - w / 2), 110, Math.round(w), Math.round(h));
      this.cnt.textContent = Object.keys(this.seen).length + ' שלחו תשובה';
      var seen = this.seen;
      earlyEnd(this, presentIds(), function (p) { return seen[p] && seen[p].l && seen[p].r; });
      var left = timerTick(this); timerNum(left);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () {
      stopListen();
      var rd = this.rd, self = this, pts = {}, both = [];
      Object.keys(this.seen).forEach(function (p) {
        if (!isPresent(p) || p === rd.a || p === rd.b) return;
        var s = self.seen[p], el2 = (s.t - t0) / 1000, v = Math.max(20, 100 - 20 * Math.floor(el2 / 3)), tot = 0;
        if (s.l === rd.a) tot += v; if (s.r === rd.b) tot += v;
        if (tot) pts[p] = tot; if (s.l === rd.a && s.r === rd.b) both.push(p);
      });
      go('half_rev', { rd: rd, comp: this.comp, pts: pts, both: both, hid: this.hid });
    }
  });
  S.half_rev = {
    enter: function (r) {
      this.r = r;
      Object.keys(r.pts).forEach(function (p) { addPts([p], r.pts[p]); HF.tot[p] = (HF.tot[p] || 0) + r.pts[p]; });
      G.phase = 'half_rev'; pub({ hid: r.hid, a: r.rd.a, b: r.rd.b, pts: r.pts, both: r.both });
      SFX.whoosh();
      var self = this;
      at(900, function () { SFX.win(); title('תכירו!', 12); });
      at(1200, function () {
        el('tag', esc(nm(r.rd.a)) + '<br>מ' + cityOf(r.rd.a), 'left:150px;top:330px;width:160px;font-size:16px;line-height:1.25');
        el('tag', esc(nm(r.rd.b)) + '<br>מ' + cityOf(r.rd.b), 'left:458px;top:330px;width:160px;font-size:16px;line-height:1.25');
        sub(r.both.length ? r.both.length + ' ניחשו את שני החצאים' : 'אף אחד לא ניחש את שני החצאים', 378);
        self.shown = true;
      });
    },
    draw: function (t) {
      bg('bg_show');
      var r = this.r, c = r.comp, a = t - t0, k = clamp((a - 300) / 600, 0, 1), w = c.width * HSCALE, h = c.height * HSCALE, la = c._la * HSCALE;
      var x0 = W / 2 - w / 2;
      if (a < 1000) {
        ctx.drawImage(c, 0, 0, c._la, c.height, Math.round(x0 - k * 150), 110, Math.round(la), Math.round(h));
        ctx.drawImage(c, c._la, 0, c.width - c._la, c.height, Math.round(x0 + la + k * 150), 110, Math.round(w - la), Math.round(h));
      } else {
        var fa = clamp((a - 1000) / 300, 0, 1);
        head(r.rd.a, 230, 110 + h, h, { a: fa }); head(r.rd.b, 538, 110 + h, h, { a: fa });
      }
      if (this.shown) r.both.slice(0, 16).forEach(function (p, i) { head(p, W / 2 - 15 * 22 / 2 + i * 22, 428 - (Math.floor(t / 300 + i) % 2) * 3, 20, { nocrown: true }); });
    },
    next: function () {
      if (events.length) return;
      HF.i++;
      if (HF.i < HF.rounds.length) go('half_go');
      else {
        var best = Object.keys(HF.tot).sort(function (a, b) { return HF.tot[b] - HF.tot[a]; })[0];
        endGame('half', 'חצי חצי: ' + (best ? nm(best) + ' זיהה/תה הכי מהר' : 'נגמר'));
      }
    }
  };

  /* ================================================== MOST LIKELY TO (drinking) */
  var DQ = [
    'מי הכי סביר לשלוח הודעה לאקס הלילה?',
    'מי הכי סביר להיעלם מהמסיבה בלי להגיד שלום?',
    'מי הכי סביר להירדם ראשון על הספה?',
    'מי הכי סביר לריב עם נהג מונית על המסלול?',
    'מי הכי סביר לבכות בחתונה של אנשים שבקושי מכירים?',
    'מי הכי סביר להעמיד פנים שיודעים את כל המילים לשיר?',
    'מי הכי סביר להשתלט על המוזיקה במסיבה?',
    'מי הכי סביר לשקר על הגיל באפליקציית היכרויות?',
    'מי הכי סביר להתחיל ויכוח פוליטי בארוחה משפחתית?',
    'מי הכי סביר להגיד "רק עוד אחד" ולהישאר עד הבוקר?',
    'מי הכי סביר לכתוב ביקורת זועמת על מסעדה?',
    'מי הכי סביר להבריז מהעבודה עם תירוץ מומצא?',
    'מי הכי סביר לעשות קעקוע ספונטני בחו״ל?',
    'מי הכי סביר לשכוח איפה האוטו חונה?',
    'מי הכי סביר לגלול באינסטגרם של האקס בשלוש בלילה?',
    'מי הכי סביר לשלוח הודעה קולית של ארבע דקות?',
    'מי הכי סביר להשאיר ״נקרא״ ולא לענות שבוע?',
    'מי הכי סביר לחזור לאקס ולהגיד שזה שונה הפעם?',
    'מי הכי סביר לקנות משהו יקר מאוד בשתיים בלילה באינטרנט?',
    'מי הכי סביר להתאהב במישהו בתור לשירותים?',
    'מי הכי סביר לפתוח את הקבוצה המשפחתית ולצאת ממנה?',
    'מי הכי סביר להיתפס באמצע רכילות על מישהו שעומד ממש מאחור?',
    'מי הכי סביר להמציא אלרגיה כדי לא לאכול משהו?',
    'מי הכי סביר לבטל תוכניות שהם עצמם קבעו?',
    'מי הכי סביר לגנוב מצית ולא להחזיר?',
    'מי הכי סביר להתעורר בעיר אחרת בלי לזכור איך?',
    'מי הכי סביר להתחיל עם מישהו מהקבוצה הזאת הלילה?',
    'מי הכי סביר לשלוח צילום מסך לאדם הלא נכון?',
    'מי הכי סביר לנהל חשבון אינסטגרם סודי?',
    'מי הכי סביר להגיד ״אני בדרך״ כשהם עוד במקלחת?'
  ];
  var DQB = 'מי הכי סביר לשכוח שהיום יום ההולדת של אסף?';
  var FQ = [
    'מי הכי סביר להירדם ראשון על הספה?',
    'מי הכי סביר לאחר לארוחת שישי?',
    'מי הכי סביר לשלוח הודעה קולית של ארבע דקות?',
    'מי הכי סביר לשלוח בקבוצה המשפחתית תמונה מטושטשת?',
    'מי הכי סביר לשכוח איפה האוטו חונה?',
    'מי הכי סביר להגיד "רק עוד חמש דקות" ולהישאר שעה?',
    'מי הכי סביר לקחת עוד פרוסה כשכולם כבר אמרו שהם מפוצצים?',
    'מי הכי סביר להעמיד פנים שיודעים את כל המילים לשיר?',
    'מי הכי סביר להתחיל ויכוח פוליטי בארוחה?',
    'מי הכי סביר לבכות בסרט מצויר?',
    'מי הכי סביר להיתקע שעה בטלפון עם שירות לקוחות?',
    'מי הכי סביר לבטל תוכניות שהם עצמם קבעו?',
    'מי הכי סביר לקנות משהו מיותר בשתיים בלילה באינטרנט?',
    'מי הכי סביר להשאיר הודעה בלי לענות שבוע?',
    'מי הכי סביר לנצח בטריוויה משפחתית?',
    'מי הכי סביר להגיע לנתב"ג ארבע שעות לפני הטיסה?',
    'מי הכי סביר לשכוח יום הולדת של מישהו במשפחה?',
    'מי הכי סביר לספר את אותה בדיחה בפעם העשירית?',
    'מי הכי סביר לגלות שהשאיר את הגז דלוק?',
    'מי הכי סביר לשאול "מה אמרו בחדשות?" כל חצי שעה?'
  ];
  var DK = null;
  START.drink = function () { AR.dq = AR.dq || {}; var dn = DQ.filter(function (q) { return !AR.dq[q]; }); if (dn.length < 8) { AR.dq = {}; dn = DQ.slice(); }
    if (FAM) { dn = FQ.filter(function (q) { return !AR.dq[q]; }); if (dn.length < 8) dn = FQ.slice(); }
    DK = { qs: shuffle(dn).slice(0, 8), i: 0, bqNext: false }; DK.qs.forEach(function (q) { AR.dq[q] = 1; }); playM('drink'); go('drink_go'); };
  function crowdPos(ids) {
    var pos = {}, n = ids.length, per = Math.ceil(n / 2);
    ids.forEach(function (p, i) { var row = i < per ? 0 : 1, j = row ? i - per : i, cnt = row ? n - per : per; pos[p] = { x: Math.round(60 + (j + 0.5) * (648 / Math.max(1, cnt))), y: row ? 424 : 372 }; });
    return pos;
  }
  function drinkNext() {
    if (DK.bqNext) { go('drink_go'); return; }
    if (DK.i < DK.qs.length) go('drink_go');
    else {
      var most = Object.keys(AR.drinkN).sort(function (a, b) { return AR.drinkN[b] - AR.drinkN[a]; })[0];
      endGame('drink', 'הכי סביר: ' + (most ? nm(most) + ' נבחר/ה ' + AR.drinkN[most] + ' פעמים הערב' : 'נגמר'));
    }
  }
  S.drink_go = Object.assign({}, timed, {
    enter: function () {
      var self = this, s = secs(10);
      this.isB = !!DK.bqNext; DK.bqNext = false;
      this.q = this.isB ? DQB : DK.qs[DK.i];
      this.did = G.sid + '-d' + AR.n + '-' + DK.i + (this.isB ? 'b' : '');
      this.ids = presentIds(); this.pos = crowdPos(this.ids); this.lastN = 0;
      this.startT(s); G.phase = 'drink_go'; G.votes = {};
      pub({ did: this.did, text: this.q, faces: this.ids, secs: s, ends: Date.now() + s * 1000, qn: DK.i + 1, qt: DK.qs.length, bq: this.isB });
      listenVotes(this.did);
      bubble(this.q, 'pop');
      this.cnt = sub('', 248);
      if (DEMO) this.ids.forEach(function (p) {
        setTimeout(function () {
          if (curName !== 'drink_go' || self.did !== G.extra.did) return;
          var pick = self.ids[Math.floor(Math.pow(Math.random(), 2) * self.ids.length)]; if (pick === p) return;
          G.votes = Object.assign({}, G.votes); G.votes[p] = pick;
        }, 500 + Math.random() * s * 800);
      });
    },
    skip: function () { this.done = true; stopListen(); if (!this.isB) DK.i++; drinkNext(); },
    draw: function (t) {
      bg('bg_pool');
      var self = this, n = Object.keys(G.votes || {}).filter(isPresent).length;
      if (n > this.lastN) { SFX.clink(); this.lastN = n; }
      this.cnt.textContent = n + ' הצביעו · ההצבעה אנונימית · מי שמצביע/ה כמו הרוב מקבל/ת +20';
      for (var i = 0; i < n; i++) { var row = Math.floor(i / 10); spr('cup', W / 2 - 110 + (i % 10) * 22 + row * 11, 300 - row * 26, { s: 2 }); }
      this.ids.forEach(function (p, i) { var s = self.pos[p]; head(p, s.x, s.y - (Math.floor(t / 400 + i) % 2) * 2, 40); });
      earlyEnd(this, this.ids.filter(isPresent), function (p) { return (G.votes || {})[p] != null; });
      var left = timerTick(this); timerNum(left);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () { stopListen(); go('drink_rev', { q: this.q, did: this.did, isB: this.isB, votes: Object.assign({}, G.votes), ids: this.ids }); }
  });
  S.drink_rev = {
    enter: function (r) {
      var self = this, cnt = {}, max = 0;
      this.r = r; this.pos = crowdPos(r.ids); this.cups = []; this.win = []; this.splash = 0;
      Object.keys(r.votes).forEach(function (p) { var v = r.votes[p]; if (isPresent(p) && P[v] && v !== p) { cnt[v] = (cnt[v] || 0) + 1; max = Math.max(max, cnt[v]); } });
      var win = max ? Object.keys(cnt).filter(function (p) { return cnt[p] === max; }) : [];
      if (!r.isB) DK.i++;
      G.phase = 'drink_rev'; pub({ did: r.did, text: r.q, cnt: cnt, win: win });
      bubble(r.q, 'pop', 'small');
      SFX.drumroll();
      var T = 400;
      Object.keys(cnt).forEach(function (p) { for (var i = 0; i < cnt[p]; i++) { (function (p) { self.cups.push({ p: p, t0: T }); at(T + 500, SFX.clink); })(p); T += 110; } });
      T += 900;
      at(T, function () {
        if (!win.length) { title('אף אחד לא נבחר', 150); return; }
        self.win = win; self.splash = now(); SFX.splash(); setTimeout(SFX.gulp, 500); setTimeout(SFX.cheer, 900);
        win.forEach(function (p) { AR.drinkN[p] = (AR.drinkN[p] || 0) + 1; });
        var maj = Object.keys(r.votes).filter(function (p) { return isPresent(p) && win.indexOf(r.votes[p]) >= 0 && r.votes[p] !== p; });
        addPts(maj, 20); maj.forEach(function (p) { if (G.teams[p] && G.score[G.teams[p]] != null) G.score[G.teams[p]] += 20; });
        title(FAM ? (win.length > 1 ? 'תיקו!' : 'נבחר/ה!') : win.length > 1 ? 'תיקו! לחיים ושותים יחד!' : 'לגימה!', 120, 'font-size:40px;color:#FF77A8');
        sub(win.map(function (p) { return '<b>' + esc(nm(p)) + '</b> · נבחר/ה ' + AR.drinkN[p] + ' ' + (AR.drinkN[p] === 1 ? 'פעם' : 'פעמים') + ' הערב'; }).join('<br>') + (maj.length ? '<br><b dir="ltr">+20</b> ל-' + maj.length + ' שהצביעו כמו הרוב' : ''), 330, 'font-size:15px');
        pub({ did: r.did, text: r.q, cnt: cnt, win: win, done: true, maj: maj, times: win.map(function (p) { return AR.drinkN[p]; }) });
      });
    },
    skip: function () { this.next(); },
    draw: function (t) {
      bg('bg_pool');
      var self = this, a = t - t0;
      if (!this.splash) {
        this.r.ids.forEach(function (p, i) { var s = self.pos[p]; head(p, s.x, s.y - (Math.floor(t / 400 + i) % 2) * 2, 40); });
        this.cups.forEach(function (c) {
          var k = clamp((a - c.t0) / 500, 0, 1); if (a < c.t0) return;
          var s = self.pos[c.p], x = W / 2 + (s.x - W / 2) * k, y = 300 + (s.y - 60 - 300) * k - Math.sin(Math.PI * k) * 80;
          spr('cup', x - 10, y, { s: 2 });
        });
      } else {
        var e = t - this.splash, n = this.win.length;
        this.win.forEach(function (p, i) { var x = W / 2 + (i - (n - 1) / 2) * 190; head(p, x, 310, 130); spr('cup', x + 50, 250, { s: 3, rot: Math.min(1, e / 400) * -0.6 }); });
        if (e < 1400) for (var d = 0; d < 26; d++) {
          var ang = d * 0.9, sp = 120 + (d % 5) * 40, tt = e / 1000;
          ctx.fillStyle = d % 3 ? '#9FE8FF' : '#FFFFFF';
          ctx.fillRect(Math.round(W / 2 + Math.cos(ang) * sp * tt), Math.round(230 - Math.abs(Math.sin(ang)) * sp * tt + 300 * tt * tt), 6, 6);
        }
      }
    },
    next: function () { if (events.length) return; drinkNext(); }
  };

  /* ================================================== host commands and the demo */
  function hostCmd(c) {
    if (c === 'skip' && cur && cur.skip && (curName === 'drink_go' || curName === 'drink_rev')) cur.skip();
    else if (c === 'bq' && AR.game === 'drink' && DK) { DK.bqNext = true; toast('שאלת יום ההולדת עולה בשאלה הבאה'); }
  }
  function arListen(onErr) {
    db.listen('host/pid', function (v) { if (v && v !== HOST) { HOST = v; cache = {}; if (G.phase !== 'boot') pub(G.extra); } }, onErr);
    /* backup: until the remote link says who Asaf is, a guest who signed up as "אסף טל" is him */
    var hostSet = false;
    db.listen('host/pid', function (v) { if (v) hostSet = true; }, function () {});
    setInterval(function () {
      if (hostSet) return;
      Object.keys(P).forEach(function (k) { if (!hostSet && (function(n){return n==='אסף טל'||(FAM&&n==='אסף');})(P[k].name.replace(/\s+/g, ' ').trim()) && HOST !== k) { HOST = k; cache = {}; if (G.phase !== 'boot') pub(G.extra); } });
    }, 2000);
    var lastCmd = null;
    db.listen('host/cmd', function (v) { var t = v && v.t; if (lastCmd !== null && t && t !== lastCmd) hostCmd(v.c); lastCmd = t || 0; }, onErr);
  }
  function arDemoSetup() {
    addPlayer('demo0', { name: 'אסף', group: 'bezalel', head: window.SF_ASAF_HEAD || demoFace(0) });
    (CONTENT.r2 || []).forEach(function (q) { if (/^d2_/.test(q.id)) q.src = q.owners.map(function (o) { return 'd1_' + o.slice(4); }); });
  }
  function demoMenu(mqid) {
    presentIds().forEach(function (p) {
      setTimeout(function () {
        if (curName !== 'menu') return;
        var ks = GK.filter(function (k) { return !(k === 'sf' && sfOff()); });
        var lo = ks.slice().sort(function (a, b) { return (AR.played[a] || 0) - (AR.played[b] || 0); })[0];
        G.votes = Object.assign({}, G.votes); G.votes[p] = Math.random() < 0.6 ? lo : ks[Math.floor(Math.random() * ks.length)];
      }, 500 + Math.random() * 7000);
    });
  }
  /* the evening runs by itself: every screen that isn't a countdown moves on after a short pause.
     Boot and the lobby wait for Asaf (space or his phone). ?manual turns this off. */
  var SELF = !Q.has('manual'), SELF_WAIT = { boot: 1, lobby: 1 }, SELF_HOLD = { drink_rev: 20000, end: 9000, scores: 7000, board: 7000, reveal: 6000, freveal: 6000 };
  function autoStep(t, self) {
    if (!cur || cur.timed || help) return;
    if (self && SELF_WAIT[curName]) return;
    var hold = self ? Math.max(cur.hold || 0, SELF_HOLD[curName] || 5000) : cur.hold || 3200;
    if (events.length || t - t0 < hold || t - autoStep.at < hold) return;
    autoStep.at = t; next();
  }
  autoStep.at = 0;
  wireAudio();



  /* ================================================== THE SECRET SPACE FINALE
     Opens by itself once every game has been played. The arcade glitches, a wormhole sucks
     everyone into space, and Asaf the zombie nazi alien dinosaur from space gives a speech.
     Stage 1: one big ship, steered by the average of all the joysticks.
     Stage 2: every player flies their own ship, dodges eggs and shoots the boss.
     Stage 3: everyone holds a finger on the phone; at 80% Asaf's phone can press self-destruct.
     Phones send joy/{jid}/{pid} = [dx, dy] (steps of 0.25, only on change) and hold/{fid}/{pid} = time or 0. */
  var SP = null, joySub = null, holdSub = null;
  var SP_LINES = [
    'סוף סוף הצלחתי לשאוב אתכם לחלל...',
    'אני אסף. אבל לא האסף שאתם מכירים.',
    'אני אסף הזומבי הנאצי החייזר הדינוזאור שחי בחלל!',
    'בזמן שחגגתם, בניתי מכונה שתשתלט על כדור הארץ...',
    '...ותבטל את כל ימי ההולדת. לתמיד!',
    'אפילו האסף האמיתי לא יוכל לעצור אותי!'
  ];
  function spaceDue() {
    if (AR.space) return false;
    var need = GK.filter(function (k) { return !(k === 'sf' && sfOff()); });
    return need.length > 0 && need.every(function (k) { return (AR.played[k] || 0) >= 1; });
  }
  var _boardNext = S.board.next;
  S.board.next = function () { if (Q.has('space') && !AR.space) go('space_glitch'); else _boardNext.call(this); };
  /* once every game has been played, the vote for the next game starts as usual and the arcade breaks in the middle of it */
  function menuBreak() {
    if (curName !== 'menu') return;
    var keep = []; try { keep = Array.prototype.slice.call(ov.children).map(function (c) { return c.cloneNode ? c.cloneNode(true) : null; }).filter(Boolean); } catch (x) {}
    go('space_glitch', { keep: keep });
  }
  var _menuEnter = S.menu.enter, _menuOver = S.menu.over;
  S.menu.enter = function () { _menuEnter.apply(this, arguments); if (spaceDue()) at(5500, menuBreak); };
  /* everyone voting fast doesn't end the vote early: the break comes at its time, while the vote is still on the screen */
  S.menu.over = function () { if (spaceDue()) { if (now() - t0 >= 5400) { stopListen(); menuBreak(); } return; } return _menuOver.apply(this, arguments); };

  /* ----- sounds: files from Pixabay with synth fallbacks. No alarms, no real explosions. ----- */
  Object.assign(SFX, {
    sStatic: function () { if (!sfile('s_sp_static', 0.45)) for (var i = 0; i < 6; i++) noise(0.18, 0.2, 5000, i * 0.25); },
    sPortal: function () { if (!sfile('s_sp_portal', 0.7)) tone(110, 2.5, 'sawtooth', 0.12, 880); },
    sHurt: function () { if (!sfile('s_sp_hurt', 0.5)) tone(300, 0.15, 'square', 0.12, 90); },
    sSplat: function () { if (!sfile('s_sp_splat', 0.5)) noise(0.2, 0.3, 900); },
    sBoom: function () { if (!sfile('s_sp_boom', 0.7)) { noise(0.4, 0.4, 1200); tone(200, 0.4, 'square', 0.2, 50); } },
    sPower: function () { if (!sfile('s_sp_powerup', 0.6)) [262, 330, 392, 523].forEach(function (f, i) { tone(f, 0.1, 'square', 0.1, 0, i * 0.07); }); },
    sLaser: function () { if (!sfile('s_sp_laser', 0.5)) tone(1200, 0.2, 'square', 0.08, 200); },
    sWin: function () { if (!sfile('s_sp_achieve', 0.7)) SFX.win(); },
    pew: function () { tone(1500 + Math.random() * 300, 0.06, 'square', 0.025, 500); },
    blab: function () { tone(220 + Math.floor(Math.random() * 7) * 70, 0.055, 'square', 0.07); }
  });
  function spMusic() { var e = document.getElementById('m_space'); playM(e && !e._bad ? 'space' : 'boss'); }
  function musicOff() { if (music.cur) { var o = music.cur; music.cur = null; fade(o, 0, 600, function () { o.pause(); }); } }

  /* ----- space drawing ----- */
  var STARS = []; (function () { var r = 7; for (var i = 0; i < 140; i++) { r = (r * 9301 + 49297) % 233280; var a = r / 233280; r = (r * 9301 + 49297) % 233280; var b = r / 233280; r = (r * 9301 + 49297) % 233280; STARS.push([a * W, b * H, 1 + (r % 3), r % 5]); } })();
  function spaceBg(t, speed) {
    ctx.fillStyle = '#0B0620'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(560, 120, 10, 560, 120, 260); g.addColorStop(0, 'rgba(255,43,214,0.22)'); g.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var g2 = ctx.createRadialGradient(150, 330, 10, 150, 330, 220); g2.addColorStop(0, 'rgba(41,173,255,0.18)'); g2.addColorStop(1, 'rgba(41,173,255,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    STARS.forEach(function (s) {
      var x = ((s[0] - (speed || 0) * t / 1000 * s[2] * 30) % W + W) % W;
      ctx.fillStyle = s[3] === 0 ? '#FFE14A' : s[3] === 1 ? '#9FE8FF' : '#FFFFFF';
      var tw = (Math.floor(t / 300 + s[0]) % 7) ? 1 : 0;
      ctx.fillRect(Math.round(x), Math.round(s[1]), s[2] - (s[2] > 1 ? tw : 0) || 1, s[2] - (s[2] > 1 ? tw : 0) || 1);
    });
  }
  function bossFrame(mode, talk) {
    var core = mode === 'core';
    if (talk) return A[core ? 'sb_core1' : talk > 1 ? 'sb_2' : 'sb_1'];
    return A[core ? 'sb_core' : 'sb_0'];
  }
  var flashCache = {};
  function whiteOf(im) {
    if (!im) return null; var k = im.src.length + ':' + im.width; if (flashCache[k]) return flashCache[k];
    var c = canvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, im.width, im.height);
    return (flashCache[k] = c);
  }
  /* draws the boss with its feet at (cx, foot); returns where its mouth is */
  function drawSpaceBoss(cx, foot, s, mode, talk, flash) {
    var im = bossFrame(mode, talk); if (!im) return { x: cx, y: foot - 100 };
    var w = im.width * s, h = im.height * s, x = Math.round(cx - w / 2), y = Math.round(foot - h);
    ctx.drawImage(flash ? whiteOf(im) : im, x, y, w, h);
    return { x: x + 24 * s, y: foot - (114 - 60) * s };
  }
  function shipFace(p, cx, cy, h) { var im = headImg(p, false), w = im.width * h / im.height; ctx.drawImage(im, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h)); }
  function bigShip(x, y, ids, t) {
    ctx.save(); ctx.translate(Math.round(x), Math.round(y));
    var P2 = function (pts, fill) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke(); };
    for (var i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#FFD23F' : '#FF8A3D'; ctx.fillRect(-30 - i * 9 - (Math.floor(t / 60 + i) % 3) * 3, -6 + (i % 3) * 4, 8, 6); }
    P2([[16, -34], [50, -66], [80, -30]], '#FF2E4D');
    P2([[16, 34], [50, 66], [80, 30]], '#FF2E4D');
    P2([[-14, 0], [20, -36], [212, -26], [258, 0], [212, 26], [20, 36]], '#C2C3C7');
    ctx.fillStyle = '#5F574F'; ctx.fillRect(-10, -12, 12, 24);
    /* one row of big windows for a small party, two rows of smaller ones (up to 24 faces) for a bigger one */
    var n = Math.min(ids.length, 24), rows = n > 7 ? 2 : 1, cols = Math.ceil(n / rows), sp = rows > 1 ? Math.min(24, 168 / cols) : 24;
    var rx = rows > 1 ? Math.min(9, sp / 2 - 1) : 11, ry = rows > 1 ? 11 : 15;
    for (var k = 0; k < n; k++) {
      var row = rows > 1 ? k % 2 : 0, col = rows > 1 ? Math.floor(k / 2) : k;
      var wx = 46 + col * sp + (row ? sp / 2 : 0), wy = rows > 1 ? (row ? 11 : -11) : 0;
      ctx.beginPath(); ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = '#BFEFFF'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.ellipse(wx, wy, rx - 1, ry - 1, 0, 0, Math.PI * 2); ctx.clip(); shipFace(ids[k], wx, wy + 1 + Math.sin(t / 200 + k), ry * 2 - 6); ctx.restore();
    }
    ctx.restore();
  }
  /* every player gets a ship colour of their own (shown on their phone too); after 16 the colours come back striped */
  var SHIP_COLS = [['#FF2E4D', 'אדומה'], ['#29ADFF', 'כחולה'], ['#39FF14', 'ירוקה'], ['#FF77A8', 'ורודה'], ['#FF8A3D', 'כתומה'], ['#B26BFF', 'סגולה'], ['#00E5D4', 'טורקיז'], ['#FFFFFF', 'לבנה'],
    ['#A0522D', 'חומה'], ['#1D4EFF', 'כחולה כהה'], ['#FF00FF', 'פוקסיה'], ['#C8FF00', 'ליים'], ['#9AA0A6', 'אפורה'], ['#7FDBFF', 'תכלת'], ['#F5D0A9', 'בז׳'], ['#008751', 'ירוקה כהה']];
  function shipCols(ids) {
    var o = {}, j = 0;
    ids.forEach(function (p) {
      if (isHost(p)) { o[p] = ['#FFD23F', 'זהובה עם הכתר', 0]; return; }
      var c = SHIP_COLS[j % 16], st = Math.floor(j / 16) % 2; j++;
      o[p] = [c[0], c[1] + (st ? ' עם פסים' : ''), st];
    });
    return o;
  }
  function miniShip(p, x, y, t, a) {
    var sc = SP && SP.cols && SP.cols[p], tm = G.teams[p], col = sc ? sc[0] : TC[tm] ? TC[tm][0] : isHost(p) ? '#FFD23F' : '#FF77A8';
    ctx.save(); ctx.globalAlpha = a == null ? 1 : a; ctx.translate(Math.round(x), Math.round(y));
    ctx.fillStyle = Math.floor(t / 70) % 2 ? '#FFD23F' : '#FF8A3D'; ctx.fillRect(-7, 16, 4, 5); ctx.fillRect(3, 16, 4, 5);
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(18, 16); ctx.lineTo(0, 9); ctx.lineTo(-18, 16); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
    if (sc && sc[2]) { ctx.save(); ctx.clip(); ctx.fillStyle = '#000'; for (var q = -20; q < 20; q += 7) ctx.fillRect(-20, q, 40, 3); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fillStyle = '#BFEFFF'; ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.clip(); shipFace(p, 0, 1, 19); ctx.restore();
    if (isHost(p) && A.crown) ctx.drawImage(A.crown, -9, -32, 18, 12);
    ctx.restore();
  }
  function egg(x, y) {
    ctx.fillStyle = 'rgba(57,255,20,0.35)'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 22, 4, 10);
    ctx.beginPath(); ctx.ellipse(x, y, 9, 11, 0, 0, Math.PI * 2); ctx.fillStyle = '#39FF14'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x) - 4, Math.round(y) - 5, 3, 3);
  }
  function rock(x, y, r, seed, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t / 900 + seed);
    ctx.beginPath(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, k = 0.75 + ((seed * 7 + i * 13) % 10) / 30; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * k, Math.sin(a) * r * k); }
    ctx.closePath(); ctx.fillStyle = '#6B5A7A'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke();
    ctx.fillStyle = '#4A3D58'; ctx.fillRect(-r * 0.4, -r * 0.3, r * 0.35, r * 0.3);
    ctx.restore();
  }
  function bar(x, y, w, k, col, label) {
    ctx.fillStyle = '#000'; ctx.fillRect(x - 3, y - 3, w + 6, 20); ctx.fillStyle = '#2A2440'; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(k, 0, 1)), 14);
  }
  function boomFx(list, t) {
    for (var i = list.length - 1; i >= 0; i--) {
      var f = list[i], e = (t - f.t) / 1000; if (e > 0.6) { list.splice(i, 1); continue; }
      for (var d = 0; d < 10; d++) { var a = d * 0.63 + f.s, sp = 60 + (d % 4) * 30; ctx.fillStyle = d % 3 ? (f.c || '#FFD23F') : '#FFFFFF'; ctx.fillRect(Math.round(f.x + Math.cos(a) * sp * e), Math.round(f.y + Math.sin(a) * sp * e), 5, 5); }
    }
  }
  function present2() { return presentIds(); }
  function joyListen(id) {
    if (joySub) joySub.close(); SP.joy = {}; SP.joyT = {};
    SP.joyS = {};
    joySub = db.listen('joy/' + id, function (v) { v = v || {}; var t = now(); Object.keys(v).forEach(function (p) { var a = toArr(v[p]), sq = a[2]; if (SP.joyS[p] === sq && SP.joy[p]) return; SP.joyS[p] = sq; SP.joy[p] = [clamp(+a[0] || 0, -1, 1), clamp(+a[1] || 0, -1, 1)]; SP.joyT[p] = t; }); });
  }
  function joyOf(p) { var j = SP.joy[p]; return j && now() - (SP.joyT[p] || 0) < 6000 ? j : [0, 0]; }
  function joyStop() { if (joySub) { joySub.close(); joySub = null; } }

  /* ---------- 0. the arcade breaks ---------- */
  S.space_glitch = {
    hold: 99999,
    enter: function (o) {
      this.snap = null;
      if (o && o.keep) {
        /* keep the half-finished vote on screen for a moment, so the glitch eats it */
        try { var sc = document.createElement('canvas'); sc.width = W; sc.height = H; sc.getContext('2d').drawImage(cv, 0, 0); this.snap = sc; } catch (x) {}
        o.keep.forEach(function (c) { try { ov.appendChild(c); } catch (x) {} });
        at(1700, function () { o.keep.forEach(function (c) { if (c.parentNode) c.remove(); }); });
        at(500, function () { o.keep.forEach(function (c) { c.style.transform = 'translateX(' + Math.round((Math.random() - 0.5) * 30) + 'px)'; c.style.filter = 'hue-rotate(120deg)'; }); });
      }
      SP = { id: G.sid + '-sp' + (AR.n++), hits: {}, ps: {} }; AR.game = 'space'; save();
      G.phase = 'space_glitch'; pub({ spid: SP.id });
      musicOff(); SFX.sStatic();
      var self = this; this.msg = 0;
      at(1800, function () { self.msg = 1; el('atitle', 'ERROR // 0xDEAD', 'top:150px;font-family:monospace;color:#39FF14;font-size:34px'); });
      at(3200, function () { self.msg = 2; el('asub', 'הארקייד לא מגיב...', 'top:200px;font-size:20px;color:#FF77A8'); SFX.sStatic(); });
      at(6200, function () { go('space_intro'); });
    },
    draw: function (t) {
      var e = t - t0, k = clamp(e / 5000, 0, 1);
      if (this.snap) { ctx.drawImage(this.snap, 0, 0); ctx.fillStyle = 'rgba(0,0,0,' + (k * 0.5) + ')'; ctx.fillRect(0, 0, W, H); } else bg('bg_room', 0.2 + k * 0.5);
      /* torn slices and colour shift */
      for (var i = 0; i < 6 + k * 14; i++) {
        var y = Math.floor(Math.random() * H), h = 4 + Math.floor(Math.random() * 18), dx = Math.round((Math.random() - 0.5) * 60 * (0.3 + k));
        try { ctx.drawImage(cv, 0, y, W, h, dx, y, W, h); } catch (x) {}
      }
      ctx.fillStyle = 'rgba(255,0,80,' + (0.06 + k * 0.1) + ')'; ctx.fillRect(Math.round(Math.sin(t / 40) * 6), 0, W, H);
      ctx.fillStyle = 'rgba(0,255,220,' + (0.05 + k * 0.08) + ')'; ctx.fillRect(-Math.round(Math.sin(t / 37) * 6), 0, W, H);
      for (var n = 0; n < 300 * k; n++) { ctx.fillStyle = Math.random() < 0.5 ? '#FFFFFF' : '#000000'; ctx.fillRect(Math.random() * W | 0, Math.random() * H | 0, 3, 3); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (var yy = 0; yy < H; yy += 3) ctx.fillRect(0, yy, W, 1);
    },
    next: function () { go('space_intro'); }
  };

  /* ---------- 1. the wormhole and the speech ---------- */
  S.space_intro = {
    hold: 99999,
    enter: function () {
      G.phase = 'space_intro'; pub({ spid: SP.id });
      SFX.sPortal(); this.li = -1; this.ch = 0; this.typing = false; this.bub = null; this.ids = shuffle(present2()).slice(0, 24);
      var self = this, T = 4200;
      SP_LINES.forEach(function (line, i) {
        at(T, function () { self.say(i); });
        T += 600 + line.length * 55 + 1500;
      });
      at(T, function () { go('space_brief', 1); });
      at(3800, function () { spMusic(); });
    },
    say: function (i) {
      this.li = i; this.ch = 0; this.typing = true; this.lastCh = now();
      if (this.bub) this.bub.remove();
      this.bub = el('sbub', '', '');
    },
    draw: function (t) {
      var e = t - t0, self = this;
      /* the wormhole tears open in the middle of the arcade room and grows until space is all there is */
      var cx = W / 2, cy = H / 2 - 10, fade = clamp(1 - (e - 3000) / 1200, 0, 1);
      var hk = clamp(e / 2700, 0, 1), hr = 6 + hk * hk * 620, wob = 1 + Math.sin(t / 90) * 0.04;
      if (e < 2800) {
        bg('bg_room', 0.35 + hk * 0.3);
        ctx.save(); ctx.translate(Math.round(Math.sin(t / 23) * 3 * hk), 0);
        ctx.beginPath(); ctx.ellipse(cx, cy, hr * wob, hr * 0.62 / wob, t / 700, 0, Math.PI * 2); ctx.clip();
        spaceBg(t, 0);
      } else spaceBg(t, 0);
      if (fade > 0) {
        for (var r = 0; r < 14; r++) {
          var ph = ((e / 900 + r / 14) % 1), rad = ph * ph * 520;
          ctx.strokeStyle = r % 2 ? 'rgba(255,43,214,' + fade + ')' : 'rgba(41,173,255,' + fade + ')'; ctx.lineWidth = 2 + ph * 10;
          ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.62, e / 1500 + r, 0, Math.PI * 2); ctx.stroke();
        }
        if (e < 2800) {
          ctx.restore();
          /* the torn rim */
          for (var g = 0; g < 3; g++) {
            ctx.strokeStyle = ['#FF2BD6', '#29ADFF', '#FFFFFF'][g]; ctx.lineWidth = 6 - g * 2;
            ctx.beginPath(); ctx.ellipse(cx, cy, hr * wob + g * 3, hr * 0.62 / wob + g * 2, t / 700, 0, Math.PI * 2); ctx.stroke();
          }
          for (var sp = 0; sp < 18; sp++) { var aa = sp * 0.35 + t / 300, rr = hr * (1.05 + ((sp * 37 + Math.floor(t / 60)) % 10) / 40); ctx.fillStyle = sp % 2 ? '#FF2BD6' : '#29ADFF'; ctx.fillRect(Math.round(cx + Math.cos(aa) * rr), Math.round(cy + Math.sin(aa) * rr * 0.62), 4, 4); }
        }
        this.ids.forEach(function (p, i) {
          var k = clamp((e - i * 90) / 2400, 0, 1), a = i * 2.4 + k * 6, rad = (1 - k) * 330;
          if (k < 1) head(p, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.62 + 20, 40 * (1 - k * 0.8), { nocrown: true, a: fade });
        });
        ctx.fillStyle = 'rgba(255,255,255,' + clamp((e - 2600) / 500, 0, 1) * fade + ')'; ctx.fillRect(0, 0, W, H);
      }
      if (e < 3000) return;
      /* the boss floats in */
      var bx = 560, foot = 420 - clamp(1 - (e - 3000) / 900, 0, 1) * -200 + Math.sin(t / 500) * 4;
      var talk = 0;
      if (this.typing) {
        var line = SP_LINES[this.li], step = 55;
        while (now() - this.lastCh > step && this.ch < line.length) {
          this.ch++; this.lastCh += step;
          if (line[this.ch - 1] !== ' ' && this.ch % 2) SFX.blab();
          this.bub.textContent = line.slice(0, this.ch);
        }
        if (this.ch >= line.length) this.typing = false;
        talk = this.typing && line[this.ch - 1] !== ' ' ? [1, 2, 1, 0][Math.floor(t / 70) % 4] : 0;
      }
      var m = drawSpaceBoss(bx, foot, 3, 'normal', talk);
      if (this.bub) { this.bub.style.right = Math.round(W - (m.x - 24 * 3) + 18) + 'px'; this.bub.style.bottom = Math.round(H - m.y + 6) + 'px'; }
    },
    next: function () { go('space_brief', 1); }
  };

  /* ---------- the card before each stage ---------- */
  var BRIEF = {
    1: { t: 'שלב 1: הטיסה', s: 'כולם מנווטים חללית אחת! החללית זזה לפי הממוצע של כל הג׳ויסטיקים בטלפונים. תתחמקו מהאסטרואידים.' },
    2: { t: 'שלב 2: הקרב', s: 'לכל אחד חללית משלו עם הפרצוף שלו. מזיזים עם הג׳ויסטיק, מתחמקים מביצי הדינוזאור. החללית יורה לבד.' },
    3: { t: 'שלב 3: ההשמדה', s: 'כולם שמים אצבע על הטלפון ומחזיקים! כשמחזיקים 80%, אסף האמיתי יכול ללחוץ על השמדה עצמית.' }
  };
  S.space_brief = {
    hold: 7000,
    enter: function (n) {
      this.n = n; G.phase = 'space_brief'; pub({ spid: SP.id, stage: n, he: BRIEF[n].t, txt: BRIEF[n].s });
      title(BRIEF[n].t, 120, 'font-size:38px;color:#39FF14');
      sub(BRIEF[n].s, 190, 'left:120px;right:120px;font-size:17px;background:rgba(11,6,32,.85);padding:8px 12px;border:2px solid #000');
      SFX.sPower();
    },
    draw: function (t) { spaceBg(t, 1); drawSpaceBoss(W - 90, 430, 2, this.n === 3 ? 'core' : 'normal', 0); },
    next: function () { go(this.n === 1 ? 'space_fly' : this.n === 2 ? 'space_dodge' : 'space_final'); }
  };

  /* ---------- 2. stage 1: one ship, steered by everyone ---------- */
  S.space_fly = Object.assign({}, timed, {
    enter: function () {
      var s = secs(40); this.startT(s);
      this.jid = SP.id + '-j1'; joyListen(this.jid);
      this.x = 120; this.y = H / 2; this.vx = 0; this.vy = 0; this.sh = 100; this.rocks = []; this.fx = []; this.nextRock = now() + 1200; this.hitT = 0; this.breaks = 0; this.lt = now(); this.dur0 = 0;
      this.ids = shuffle(present2()); if (HOST && this.ids.indexOf(HOST) > 0) { this.ids.splice(this.ids.indexOf(HOST), 1); this.ids.unshift(HOST); }
      G.phase = 'space_fly'; pub({ spid: SP.id, jid: this.jid, mode: 'all', secs: s, ends: Date.now() + s * 1000 });
      if (DEMO) { var self = this; demoLoop('space_fly', 400, function () { present2().forEach(function (p) { if (Math.random() < 0.5) { SP.joy[p] = [Math.round((Math.random() * 2 - 1) * 4) / 4, Math.round(((self.y < H / 2 ? 0.6 : -0.6) + Math.random() - 0.5) * 4) / 4]; SP.joyT[p] = now(); } }); }); }
    },
    avg: function () {
      var ids = present2(), sx = 0, sy = 0, n = 0;
      ids.forEach(function (p) { var j = joyOf(p); if (j[0] || j[1]) { sx += j[0]; sy += j[1]; } n++; });
      return n ? [sx / n, sy / n] : [0, 0];
    },
    draw: function (t) {
      var dt = Math.min(0.1, (t - this.lt) / 1000), self = this; this.lt = t;
      ctx.save(); ctx.translate(shakeX(t), 0);
      spaceBg(t, 3);
      if (!this.done && !this.paused) {
        var a = this.avg();
        /* heavy ship: the phones are a quarter second late, so it drifts rather than snaps */
        this.vx += (a[0] * 260 - this.vx) * Math.min(1, dt * 2.2); this.vy += (a[1] * 220 - this.vy) * Math.min(1, dt * 2.2);
        this.x = clamp(this.x + this.vx * dt, 40, W - 300); this.y = clamp(this.y + this.vy * dt, 90, H - 70);
        if (t > this.nextRock) {
          var big = Math.random() < 0.35;
          this.rocks.push({ x: W + 40, y: 90 + Math.random() * (H - 150), r: big ? 34 : 18 + Math.random() * 10, v: 150 + Math.random() * 120, s: Math.random() * 6 });
          /* fewer rocks as the clock runs down, so the shield always holds to the end */
          var lf = this.dur0 ? clamp(this.left() / 1000 / this.dur0, 0, 1) : 1;
          this.nextRock = t + (650 + Math.random() * 700) * (lf < 0.35 ? 1 + (0.35 - lf) * 6 : 1);
        }
        this.rocks.forEach(function (r) { r.x -= r.v * dt; });
        this.rocks = this.rocks.filter(function (r) {
          if (r.x < -60) return false;
          var hx = clamp(r.x, self.x - 10, self.x + 240), hy = clamp(r.y, self.y - 24, self.y + 24);
          if (Math.hypot(r.x - hx, r.y - hy) < r.r * 0.85) {
            var dmg = r.r > 30 ? 16 : 10; if (self.sh - dmg < 12) dmg = Math.max(1, (self.sh - 4) / 3); self.sh -= dmg; self.fx.push({ x: r.x, y: r.y, t: t, s: r.s, c: '#B9A7C9' }); shake = t; SFX.sBoom(); self.hitT = t;
            if (self.sh <= 0) { self.breaks++; self.sh = 45; toast('המגן נשבר! מטעינים מחדש...'); SFX.sHurt(); }
            return false;
          }
          return true;
        });
      }
      this.rocks.forEach(function (r) { rock(r.x, r.y, r.r, r.s, t); });
      var blink = t - this.hitT < 400 && Math.floor(t / 60) % 2;
      if (!blink) bigShip(this.x, this.y, this.ids, t);
      ctx.strokeStyle = 'rgba(41,173,255,' + (0.35 + 0.25 * Math.sin(t / 150)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(this.x + 118, this.y, 150, 76, 0, 0, Math.PI * 2); ctx.stroke();
      boomFx(this.fx, t);
      ctx.restore();
      bar(30, 404, 260, this.sh / 100, '#29ADFF');
      num(String(Math.max(0, Math.round(this.sh))), 'd10w', 300, 404);
      var av = this.avg(); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(W - 92, 360, 72, 56); ctx.strokeStyle = '#FFF'; ctx.lineWidth = 2; ctx.strokeRect(W - 92, 360, 72, 56);
      ctx.fillStyle = '#39FF14'; ctx.fillRect(Math.round(W - 56 + av[0] * 28) - 4, Math.round(388 + av[1] * 22) - 4, 8, 8);
      var left = timerTick(this); if (!this.dur0 && left > 0) this.dur0 = left; timerNum(left);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () {
      joyStop();
      var bonus = Math.max(10, Math.round(this.sh / 2) - this.breaks * 10);
      SP.fly = bonus; present2().forEach(function (p) { SP.ps[p] = (SP.ps[p] || 0) + bonus; });
      toast('שלב 1 עבר! +' + bonus + ' לכולם');
      go('space_brief', 2);
    }
  });

  /* ---------- 3. stage 2: everyone has a ship ---------- */
  S.space_dodge = Object.assign({}, timed, {
    enter: function () {
      var s = secs(45), self = this; this.startT(s);
      this.jid = SP.id + '-j2'; joyListen(this.jid);
      this.ids = present2(); this.ships = {}; this.shots = []; this.eggs = []; this.fx = []; this.lt = now(); this.bx = W / 2; this.bdir = 1; this.bhit = 0;
      var n = this.ids.length;
      this.ids.forEach(function (p, i) { self.ships[p] = { x: 40 + (W - 80) * (i + 0.5) / n, y: 380 - (i % 3) * 14, vx: 0, vy: 0, ghost: 0, fire: now() + Math.random() * 600, hits: 0, got: 0 }; });
      this.hp0 = this.hp = Math.max(40, n * 34); this.dur0 = 0; this.nextEgg = now() + 1500;
      SP.cols = shipCols(this.ids); var pc = {}; Object.keys(SP.cols).forEach(function (p) { pc[p] = SP.cols[p].slice(0, 2); });
      G.phase = 'space_dodge'; pub({ spid: SP.id, jid: this.jid, mode: 'own', secs: s, ends: Date.now() + s * 1000, cols: pc });
      if (DEMO) demoLoop('space_dodge', 500, function () { self.ids.forEach(function (p) { if (Math.random() < 0.4) { SP.joy[p] = [Math.round((Math.random() * 2 - 1) * 4) / 4, Math.round((Math.random() * 2 - 1) * 4) / 4]; SP.joyT[p] = now(); } }); });
    },
    draw: function (t) {
      var dt = Math.min(0.1, (t - this.lt) / 1000), self = this; this.lt = t;
      ctx.save(); ctx.translate(shakeX(t), 0);
      spaceBg(t, 0.6);
      var run = !this.done && !this.paused;
      if (run) {
        this.bx += this.bdir * 70 * dt; if (this.bx > W - 140) this.bdir = -1; if (this.bx < 140) this.bdir = 1;
        if (t > this.nextEgg) {
          var tg = this.ships[this.ids[Math.floor(Math.random() * this.ids.length)]], sx = this.bx - 40 + Math.random() * 80;
          var ang = Math.atan2((tg ? tg.y : 380) - 190, (tg ? tg.x : sx) - sx) + (Math.random() - 0.5) * 0.5;
          this.eggs.push({ x: sx, y: 190, vx: Math.cos(ang) * 95, vy: Math.max(60, Math.sin(ang) * 95) });
          this.nextEgg = t + Math.max(260, 1100 - this.ids.length * 25) * (0.7 + Math.random() * 0.6);
        }
      }
      this.eggs.forEach(function (g) { if (run) { g.x += g.vx * dt; g.y += g.vy * dt; } });
      var bossTop = 30, bossFoot = 200;
      this.ids.forEach(function (p) {
        var sh = self.ships[p]; if (!sh) return;
        if (run) {
          var j = joyOf(p);
          sh.vx += (j[0] * 230 - sh.vx) * Math.min(1, dt * 3); sh.vy += (j[1] * 160 - sh.vy) * Math.min(1, dt * 3);
          sh.x = clamp(sh.x + sh.vx * dt, 20, W - 20); sh.y = clamp(sh.y + sh.vy * dt, 250, 405);
          if (t > sh.fire) { sh.fire = t + 520 + Math.random() * 120; self.shots.push({ x: sh.x, y: sh.y - 22, p: p }); }
          if (t > sh.ghost) self.eggs = self.eggs.filter(function (g) {
            if (Math.abs(g.x - sh.x) < 17 && Math.abs(g.y - sh.y) < 17) { sh.ghost = t + 3000; sh.got++; self.fx.push({ x: sh.x, y: sh.y, t: t, s: 1, c: '#39FF14' }); SFX.sSplat(); return false; }
            return true;
          });
        }
      });
      this.eggs = this.eggs.filter(function (g) { return g.y < H + 20 && g.x > -20 && g.x < W + 20; });
      if (run) {
        var pewN = 0;
        this.shots.forEach(function (s) { s.y -= 330 * dt; });
        this.shots = this.shots.filter(function (s) {
          if (s.y < bossFoot - 20 && s.y > bossTop && Math.abs(s.x - self.bx) < 70) {
            self.hp--; self.bhit = t; var sh = self.ships[s.p]; if (sh) sh.hits++; if (Math.random() < 0.15) self.fx.push({ x: s.x, y: s.y, t: t, s: Math.random() * 6 }); pewN++;
            return false;
          }
          return s.y > -10;
        });
        if (pewN && Math.random() < 0.5) SFX.pew();
        if (this.hp <= 0) { this.hp = 0; this.finish(); }
      }
      drawSpaceBoss(this.bx, bossFoot + Math.sin(t / 400) * 5, 1.5, 'normal', 0, t - this.bhit < 60);
      ctx.fillStyle = '#FFE14A'; this.shots.forEach(function (s) { ctx.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 7, 4, 10); });
      this.eggs.forEach(function (g) { egg(g.x, g.y); });
      this.ids.forEach(function (p) { var sh = self.ships[p]; if (sh) miniShip(p, sh.x, sh.y, t, t < sh.ghost ? 0.35 + 0.2 * (Math.floor(t / 100) % 2) : 1); });
      if (t - t0 < 5000) {
        ctx.save(); ctx.font = '700 11px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.direction = 'rtl';
        this.ids.forEach(function (p) { var sh = self.ships[p]; if (!sh) return; var c = SP.cols[p] ? SP.cols[p][0] : '#FFF'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(nm(p), sh.x, sh.y + 34); ctx.fillStyle = c; ctx.fillText(nm(p), sh.x, sh.y + 34); });
        ctx.restore();
      }
      boomFx(this.fx, t);
      ctx.restore();
      var left = timerTick(this);
      /* the bar the room sees always runs out right as the clock does, so it feels like they killed him */
      if (!this.dur0 && left > 0) this.dur0 = left;
      var tk = this.dur0 ? clamp(left / this.dur0, 0, 1) : 1, cap = Math.pow(tk, 0.6);
      this.disp = Math.min(this.hp / this.hp0, cap);
      bar(200, 10, 368, this.disp, '#FF2E4D');
      timerNum(left);
      if (!this.paused && left <= 0) this.finish();
    },
    over: function () {
      joyStop(); var self = this, best = null, bv = -1;
      this.ids.forEach(function (p) { var sh = self.ships[p]; var v = Math.min(80, sh.hits * 2); SP.ps[p] = (SP.ps[p] || 0) + v; SP.hits[p] = sh.hits; if (sh.hits > bv) { bv = sh.hits; best = p; } });
      SP.best = best; SP.hpLeft = this.hp / this.hp0;
      SFX.sBoom(); toast('הבוס נפצע קשה!');
      go('space_brief', 3);
    }
  });

  /* ---------- 4. stage 3: hold together, Asaf presses ---------- */
  S.space_final = Object.assign({}, timed, {
    enter: function () {
      var s = secs(60), self = this; this.startT(s);
      this.fid = SP.id + '-f'; this.hold = {}; this.k = 0; this.ready = false; this.pubAt = 0; this.pubK = -1; this.fails = 0; this.lt = now(); this.won = false; this.readyT = 0;
      if (holdSub) holdSub.close();
      this.seen = {};
      holdSub = db.listen('hold/' + this.fid, function (v) { v = v || {}; var t = now(); Object.keys(v).forEach(function (p) { if (self.hold[p] !== v[p]) self.seen[p] = t; }); self.hold = v; });
      G.phase = 'space_final'; pub({ spid: SP.id, fid: this.fid, ready: false, pct: 0, secs: s, ends: Date.now() + s * 1000 });
      SP.boomTry = function () { self.tryBoom(); };
      if (DEMO) demoLoop('space_final', 300, function () { var o = Object.assign({}, self.hold); self.need().forEach(function (p) { if (Math.random() < 0.3 || o[p]) { o[p] = Date.now(); self.seen[p] = now(); } }); self.hold = o; });
    },
    need: function () { return present2().filter(function (p) { return !isHost(p); }); },
    pct: function () {
      var ids = this.need(), h = this.hold, n = 0, T = Date.now();
      var sn = this.seen, T2 = now(); ids.forEach(function (p) { if (+h[p] && T2 - (sn[p] || 0) < 6000) n++; });
      return ids.length ? n / ids.length : 1;
    },
    tryBoom: function () {
      if (this.done) return;
      if (this.ready) { this.won = true; this.finish(); }
      else { this.fails++; toast('לא מספיק אנשים מחזיקים!'); SFX.lose(); }
    },
    draw: function (t) {
      var self = this, k = this.pct(); this.k += (k - this.k) * 0.15;
      var ready = k >= 0.8;
      if (ready !== this.ready || (Math.abs(k - this.pubK) >= 0.1 && t - this.pubAt > 1000)) {
        this.ready = ready; this.pubAt = t; this.pubK = k; if (ready) { this.readyT = t; SFX.sPower(); }
        pub(Object.assign({}, G.extra, { ready: ready, pct: Math.round(k * 100) }));
      }
      /* without Asaf at the party the room wins by holding three seconds at 80% */
      if (ready && !this.done && (!HOST || !isPresent(HOST) || DEMO) && t - this.readyT > 3000) { this.won = true; this.finish(); }
      ctx.save(); ctx.translate(shakeX(t), 0);
      spaceBg(t, 0.2);
      var wob = Math.sin(t / (ready ? 40 : 300)) * (ready ? 4 : 2);
      drawSpaceBoss(W / 2 + wob, 430, 2.4, 'core', 0, ready && Math.floor(t / 120) % 2);
      ctx.restore();
      var cx = 130, cy = 220, R = 78;
      ctx.lineWidth = 16; ctx.strokeStyle = '#2A2440'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = ready ? '#39FF14' : '#FFD23F'; ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.k); ctx.stroke();
      ctx.strokeStyle = '#FF2E4D'; ctx.lineWidth = 4; var a8 = -Math.PI / 2 + Math.PI * 2 * 0.8; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a8) * (R - 14), cy + Math.sin(a8) * (R - 14)); ctx.lineTo(cx + Math.cos(a8) * (R + 14), cy + Math.sin(a8) * (R + 14)); ctx.stroke();
      num(String(Math.round(k * 100)), 'd14y', cx, cy - 14, 'center');
      if (!this.lbl) { this.lbl = el('lbl', '', 'top:316px;left:40px;width:180px;font-size:15px'); el('atitle', 'שימו אצבע והחזיקו!', 'top:14px;font-size:26px'); }
      this.lbl.innerHTML = ready ? '<span style="color:#39FF14">מוכן! אסף, לחץ!</span>' : 'צריך 80%';
      var left = timerTick(this); timerNum(left);
      if (!this.paused && left <= 0) { this.won = true; this.finish(); }
    },
    next: function () { this.won = true; this.finish(); },
    over: function () {
      if (holdSub) { holdSub.close(); holdSub = null; } SP.boomTry = null;
      go('space_win');
    }
  });

  /* ---------- 5. the boss explodes, the world is saved ---------- */
  S.space_win = {
    hold: 16000,
    enter: function () {
      var ids = present2();
      ids.forEach(function (p) { SP.ps[p] = (SP.ps[p] || 0) + 100; });
      Object.keys(SP.ps).forEach(function (p) { addPts([p], SP.ps[p]); });
      AR.space = 1; save();
      G.phase = 'space_win'; pub({ spid: SP.id, pts: SP.ps, best: SP.best || null, hits: SP.hits });
      SFX.sBoom(); shake = now(); this.fx = []; this.ids = ids;
      var self = this;
      for (var i = 0; i < 9; i++) at(i * 260, function () { SFX.sBoom(); shake = now(); self.fx.push({ x: W / 2 - 80 + Math.random() * 160, y: 170 + Math.random() * 180, t: now(), s: Math.random() * 6 }); });
      at(2600, function () { SFX.sWin(); el('atitle', 'הצלתם את העולם!', 'top:40px;font-size:40px;color:#39FF14'); });
      at(4200, function () { if (SP.best) sub('הכי הרבה פגיעות בבוס: ' + esc(nm(SP.best)), 96, 'font-size:16px'); });
    },
    draw: function (t) {
      var e = t - t0;
      ctx.save(); ctx.translate(shakeX(t), 0);
      spaceBg(t, 0.4);
      if (e < 2400) drawSpaceBoss(W / 2 + Math.sin(t / 30) * 6, 430 + e / 20, 2.4, 'core', 0, Math.floor(t / 80) % 2);
      boomFx(this.fx, t);
      if (e > 2300 && e < 2700) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - (e - 2300) / 400) + ')'; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
      if (e > 2600) {
        var n = this.ids.length, cols = Math.min(n, 12), rows = Math.ceil(n / 12);
        this.ids.forEach(function (p, i) {
          var c = i % 12, r = Math.floor(i / 12), inRow = r < rows - 1 ? cols : n - r * 12;
          var x = W / 2 + (c - (inRow - 1) / 2) * 58, y = 200 + r * 66 - Math.abs(Math.sin(t / 260 + i)) * 12;
          head(p, x, y + 26, 48);
        });
        for (var d = 0; d < 40; d++) { var x2 = (d * 97 + t / 6 * (1 + d % 3)) % W, y2 = (d * 53 + t / 4 * (1 + d % 2)) % H; ctx.fillStyle = ['#FF2E4D', '#FFD23F', '#29ADFF', '#39FF14', '#FF77A8'][d % 5]; ctx.fillRect(x2 | 0, y2 | 0, 6, 6); }
      }
    },
    next: function () { if (events.length) return; spEnd(); }
  };
  function spEnd() {
    stopListen(); AR.played.space = (AR.played.space || 0) + 1; AR.games++; AR.last = 'המשחק הסודי: הצלתם את העולם מאסף החייזר!'; AR.game = null; AR.over = 1; G.shown = null; save();
    go('space_board');
  }
  /* ---------- 6. the final table, in space. The evening ends here: no way back to the arcade ---------- */
  S.space_board = {
    hold: 99999,
    enter: function () {
      G.phase = 'board'; AR.game = null; AR.over = 1; save();
      spMusic();
      var r = this.rank = rankAll();
      pub({ rank: r.slice(0, 60), last: '', over: 1 });
      el('atitle', 'הטבלה הסופית', 'top:14px;font-size:30px;color:#39FF14');
      var cols = MF.podium.cols, px = 164, py = 292;
      [0, 1, 2].forEach(function (i) {
        var p = r[i]; if (!p) return;
        var c = cols[i], cx = px + c[0] * 2 + c[2], top = py + c[1] * 2;
        el('tag', esc(nm(p)) + '<br><span style="color:#FFE14A">' + (AR.ps[p] || 0) + '</span>', 'left:' + (cx - 40) + 'px;top:' + (top - 146) + 'px;font-size:13px;line-height:1.2');
      });
      r.slice(3, 15).forEach(function (p, j) {
        var left = j < 6, y = 104 + (j % 6) * 36, x = left ? 12 : W - 44;
        el('brow', (j + 4) + '. ' + esc(nm(p)) + ' · <b dir="ltr">' + (AR.ps[p] || 0) + '</b>', 'top:' + (y + 6) + 'px;left:' + (left ? x + 34 : x - 152) + 'px;text-align:' + (left ? 'left' : 'right'));
      });
      SFX.win();
    },
    draw: function (t) {
      spaceBg(t, 0.3);
      for (var d = 0; d < 24; d++) { var x2 = (d * 97 + t / 9 * (1 + d % 3)) % W, y2 = (d * 53 + t / 7 * (1 + d % 2)) % H; ctx.fillStyle = ['#FF2E4D', '#FFD23F', '#29ADFF', '#39FF14', '#FF77A8'][d % 5]; ctx.fillRect(x2 | 0, y2 | 0, 5, 5); }
      var r = this.rank, cols = MF.podium.cols, px = 164, py = 292;
      spr('podium', px, py, { s: 2 });
      [0, 1, 2].forEach(function (i) {
        var p = r[i]; if (!p) return;
        var c = cols[i], cx = px + c[0] * 2 + c[2], top = py + c[1] * 2;
        drawMini(p, 'white', 'guard', cx, top - (Math.floor(t / 380 + i) % 2) * 2);
      });
      r.slice(3, 15).forEach(function (p, j) { var left = j < 6, y = 104 + (j % 6) * 36, x = left ? 12 : W - 44; head(p, x + 16, y + 30, 28); });
    },
    next: function () {}
  };
  /* a TV that reloads after the end comes back to the final table */
  var _bEnter = S.board.enter;
  S.board.enter = function () { if (AR.over) { setTimeout(function () { if (curName === 'board') go('space_board'); }, 0); return; } _bEnter.call(this); };
  SELF_HOLD.space_win = 16000; SELF_HOLD.space_brief = 9000; SELF_HOLD.space_board = 99999999;
  var _hostCmd = hostCmd;
  hostCmd = function (c) {
    if (c === 'boom' && SP && SP.boomTry) SP.boomTry();
    else if (c === 'space' && !/^space/.test(curName)) go('space_glitch');
    else _hostCmd(c);
  };
  /* demo only: X jumps straight to the secret finale, to try it without playing every game first */
  if (DEMO || /arcade-test/.test(location.pathname)) window.addEventListener('keydown', function (e) { if ((e.code === 'KeyX' || /^[xXס]$/.test(e.key)) && !e.metaKey && !e.ctrlKey && !/^space/.test(curName) && curName !== 'boot') go('space_glitch'); });

  /* ================================================== THE SON (the sequel to the space finale)
     The final table shows, and about 20 seconds later the music cuts dead. A pink minivan lands,
     Asaf's son (a scientist in a lab coat with Asaf's face) steps out and is furious: that was his dad.
     A bag goes over everyone's heads. Then three stages:
       1. escape the lab: tap to loosen the straps, freeze when he looks.     phones: esc/{eid}/{pid} = taps
       2. lock up the son: everyone owns doors in a maze, close them to steer him into the cell.
                                                                              phones: door/{lid}/{pid} = [door, ts]
       3. take the bridge: every guest is a station, the orders for your buttons are on someone else's phone.
                                                                              TV: brg/{bid}/{pid} = station; phones: brp/{bid}/{pid} = [button, seq]
     Then the ship flies home, "really the end", and the real final table with the credits. AR.son: 1 started, 2 done. */
  var SN = null, snSubs = [], snDelay = 0;
  function snOff() { snSubs.forEach(function (s) { try { s.close(); } catch (e) {} }); snSubs = []; }
  function snListen(p, cb) { snSubs.push(db.listen(p, cb)); }
  function snMusic(n) { var e = document.getElementById('m_' + n); playM(e && !e._bad ? n : 'boss'); }
  function musicCut() { if (music.cur) { try { music.cur.pause(); } catch (e) {} music.cur = null; } }
  function snFirst(p) { return String(nm(p)).split(' ')[0]; }
  function snNew() { SN = { id: G.sid + '-sn' + (AR.n++) }; save(); }
  function snPub(extra) { pub(Object.assign({ snid: SN ? SN.id : '' }, extra || {})); }
  Object.assign(SFX, {
    hum: function (d) { tone(62, 0.42, 'sawtooth', 0.07, 74, d || 0); tone(124, 0.42, 'triangle', 0.04, 0, d || 0); },
    sblab: function () { SFX.blab(); }, /* the same voice as the father */
    crinkle: function () { if (sfile('s_sn_bag', 0.8)) return; for (var i = 0; i < 14; i++) noise(0.04 + Math.random() * 0.05, 0.18 + Math.random() * 0.15, 5000 + Math.random() * 3000, i * 0.07 + Math.random() * 0.03); },
    breath: function (d) { noise(0.9, 0.06, 420, d || 0); noise(0.7, 0.04, 300, (d || 0) + 1.1); },
    clunk: function () { if (sfile('s_sn_door', 0.75)) return; tone(140, 0.12, 'square', 0.16, 60); noise(0.1, 0.25, 1200); },
    turn: function () { tone(520, 0.08, 'square', 0.08, 0); tone(700, 0.08, 'square', 0.08, 0, 0.1); },
    fizz: function () { noise(0.22, 0.2, 700); tone(180, 0.2, 'sawtooth', 0.06, 90); },
    rattle: function () { if (sfile('s_sn_chain', 0.6)) return; for (var i = 0; i < 4; i++) tone(200 + i * 30, 0.05, 'square', 0.07, 0, i * 0.06); }
  });
  function snTxt(s, x, y, px, col, align, wt) {
    ctx.save(); ctx.font = (wt || 800) + ' ' + px + 'px Rubik, sans-serif'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    if (col !== '#000000') { ctx.lineWidth = Math.max(2, px / 4); ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col || '#FFF4E0'; ctx.fillText(s, x, y); ctx.restore();
  }
  /* the son's sprite, standing on (cx, foot) */
  function sonAt(name, cx, foot, s, o) {
    var im = A[name]; if (!im) return { x: cx, y: foot - 80 * s, mx: cx, my: foot - 50 * s };
    o = o || {}; var hs = s / 2, w = im.width * hs, h = im.height * hs, /* the sprite is drawn at twice the detail */ x = Math.round(cx - w / 2), y = Math.round(foot - h);
    ctx.save(); if (o.a != null) ctx.globalAlpha = clamp(o.a, 0, 1);
    if (o.flip) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); } else ctx.drawImage(im, x, y, w, h);
    ctx.restore(); return { x: x, y: y, w: w, h: h, mx: x + w / 2, my: y + h - 100 * hs, fl: x + 10 * hs, fr: x + 56 * hs };
  }
  function vanAt(open, cx, cy, s, t) {
    var im = A[open ? 'sn_van1' : 'sn_van0']; if (!im) return;
    var w = im.width * s, h = im.height * s;
    ctx.drawImage(im, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
  }
  /* a typed speech bubble next to whoever speaks; returns the mouth frame */
  function Typer(lines, step) { this.lines = lines; this.step = step || 50; this.li = -1; this.ch = 0; this.typing = false; this.bub = null; }
  Typer.prototype.say = function (i, style) { this.li = i; this.ch = 0; this.typing = true; this.lastCh = now(); if (this.bub) this.bub.remove(); this.bub = el('sbub', '', style || ''); };
  Typer.prototype.tick = function (t) {
    if (!this.typing) return 0;
    var line = this.lines[this.li];
    while (now() - this.lastCh > this.step && this.ch < line.length) {
      this.ch++; this.lastCh += this.step;
      if (line[this.ch - 1] !== ' ' && this.ch % 2) SFX.sblab();
      this.bub.textContent = line.slice(0, this.ch);
    }
    if (this.ch >= line.length) this.typing = false;
    return this.typing && line[this.ch - 1] !== ' ' ? [1, 2, 1, 0][Math.floor(t / 70) % 4] : 0;
  };
  /* like the father: the bubble's tail points at the mouth. side 'L' puts the bubble to the right of the speaker */
  Typer.prototype.place = function (m, side) {
    if (!this.bub) return; var b = this.bub.style, mx = m.mx != null ? m.mx : m.x, my = m.my != null ? m.my : m.y;
    if (side === 'L') { if (!/(^| )L( |$)/.test(this.bub.className || '')) this.bub.className = (this.bub.className || '') + ' L'; b.left = Math.round((m.fr != null ? m.fr : mx) + 20) + 'px'; b.right = 'auto'; }
    else { b.right = Math.round(W - (m.fl != null ? m.fl : mx) + 20) + 'px'; b.left = 'auto'; }
    b.bottom = Math.round(H - my - 24) + 'px'; b.top = 'auto';
  };
  function sonFrame(talk) { return talk === 2 ? 'sn_2' : talk === 1 ? 'sn_1' : 'sn_0'; }

  /* ---------- the fake end: the final table, then the music cuts and the van lands ---------- */
  var _sbEnter = S.space_board.enter, _sbDraw = S.space_board.draw;
  S.space_board.enter = function (arg) {
    if (AR.son === 2) { setTimeout(function () { if (curName === 'space_board') go('son_board'); }, 0); return; }
    _sbEnter.call(this, arg);
    this.van = 0; this.ids = shuffle(presentIds());
    var self = this, d = snDelay || (AR.son === 1 ? 4000 : 20000); snDelay = 0;
    at(d, function () { self.twist(); });
  };
  S.space_board.twist = function () {
    var self = this;
    musicCut(); AR.son = 1; snNew(); this.van = now();
    Array.prototype.forEach.call(ov.children, function (d) { d.style.transition = 'opacity 1s'; d.style.opacity = '0.25'; });
    G.phase = 'son_van'; snPub();
    if (!sfile('s_sn_land', 0.8)) for (var i = 0; i < 12; i++) SFX.hum(1.2 + i * 0.33);
    at(this.van - t0 + 6600, function () { go('son_rant'); });
  };
  S.space_board.draw = function (t) {
    _sbDraw.call(this, t);
    if (!this.van) return;
    var e = now() - this.van;
    if (e < 900) { ctx.fillStyle = 'rgba(0,0,0,' + (e / 900 * 0.35) + ')'; ctx.fillRect(0, 0, W, H); return; }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    /* the van glides in from the top right and lands over the table */
    var k = clamp((e - 1200) / 3200, 0, 1), ek = 1 - Math.pow(1 - k, 3);
    var x = W + 160 - (W + 160 - W / 2) * ek, y = -80 + (300 + 80) * ek + (k < 1 ? Math.sin(t / 160) * 8 : 0);
    if (k < 1) for (var f = 0; f < 4; f++) { ctx.fillStyle = f % 2 ? '#FFD23F' : '#FF8A3D'; ctx.fillRect(Math.round(x - 60 + f * 36), Math.round(y + 58 + (Math.floor(t / 60 + f) % 3) * 4), 10, 12); }
    vanAt(e > 5200, x, y, 3, t);
    if (e > 5500) {
      var sk = clamp((e - 5500) / 600, 0, 1);
      sonAt('sn_0', x + 20 + sk * 70, 420, 2.2);
    }
  };
  S.space_board.next = function () { if (!this.van) { events = []; this.twist(); } };

  /* ---------- the son raves ---------- */
  var SN_LINES = [
    'מה... מה עשיתם לאבא שלי?!',
    'הוא סכיזופרן, יא חולי נפש!!',
    'הוא ברח אתמול מהבית בפיג׳מה!',
    'הוא בכלל לא זומבי נאצי חייזר דינוזאור!',
    'למה חשבתם שיש דבר כזה?!',
    'אנחנו מאתמול מחפשים אותו בכל החלל!',
    'אמא הכינה לו שניצל. הוא עוד חם!!',
    'אני לא מאמין שהרגתם אותו!!!',
    'אתם באים איתי.'
  ];
  S.son_rant = {
    hold: 99999,
    enter: function () {
      if (!SN) snNew(); AR.son = 1; save();
      G.phase = 'son_rant'; snPub();
      this.ty = new Typer(SN_LINES, 48); this.ids = shuffle(presentIds()).slice(0, 18);
      var self = this, T = 700;
      SN_LINES.forEach(function (line, i) { at(T, function () { self.ty.say(i); if (i === SN_LINES.length - 1) self.mad = now(); }); T += 500 + line.length * 48 + 1500; });
      at(T + 300, function () { go('son_bag'); });
    },
    draw: function (t) {
      ctx.save(); ctx.translate(shakeX(t), 0);
      spaceBg(t, 0);
      vanAt(true, 200, 300, 3, t);
      var talk = this.ty.tick(t), mad = this.mad && now() - this.mad < 1500;
      var m = sonAt(sonFrame(talk), 560 + (mad ? Math.sin(t / 25) * 3 : 0), 418, 4);
      ctx.restore();
      this.ty.place(m);
      /* the guests, shocked, at the bottom of the screen */
      var n = this.ids.length;
      this.ids.forEach(function (p, i) { var x = 40 + (i + 0.5) * (360 / Math.max(1, n)) * (n > 9 ? 1 : 1), j = Math.abs(Math.sin(t / 90 + i * 1.7)) * 4; head(p, x, H + 6 - j, 46, { nocrown: true }); });
    },
    next: function () { go('son_bag'); }
  };

  /* ---------- the bag ---------- */
  S.son_bag = {
    hold: 99999,
    enter: function () {
      G.phase = 'son_bag'; snPub();
      SFX.crinkle(); SFX.breath(1.6); SFX.breath(4.2);
      at(6000, function () { el('atitle', 'מתעוררים...', 'top:190px;font-size:34px;color:#FFF4E0'); SFX.crinkle(); });
      at(8800, function () { go('son_brief', 1); });
    },
    draw: function (t) {
      var e = t - t0, k = clamp(e / 700, 0, 1);
      spaceBg(t, 0); vanAt(true, 200, 300, 3, t); sonAt('sn_0', 560, 418, 4);
      var im = A.sn_bag;
      if (im) {
        var br = 1 + Math.sin(e / 700) * 0.015, w = W * br, h = H * br;
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, Math.round((W - w) / 2), Math.round(-H + k * H + (H - h) / 2), Math.round(w), Math.round(h));
        ctx.restore();
      } else { ctx.fillStyle = '#7A5230'; ctx.fillRect(0, -H + k * H, W, H); }
      var dark = e < 6000 ? 0.15 + clamp((e - 700) / 5000, 0, 1) * 0.6 : 0.75 - clamp((e - 6000) / 2500, 0, 1) * 0.5;
      ctx.fillStyle = 'rgba(0,0,0,' + dark + ')'; ctx.fillRect(0, 0, W, H);
    },
    next: function () { go('son_brief', 1); }
  };

  /* ---------- the card before each stage ---------- */
  var SN_BRIEF = {
    1: { t: 'בורחים מהמעבדה', s: 'אתם קשורים למיטות. משפשפים או מקישים על המסך כדי לשחרר את הרצועות, אבל כשהבן מסתובב, קופאים! מי שזז כשהוא מסתכל, חוזר להתחלה.' },
    2: { t: 'כולאים את הבן', s: 'הבן ברח למסדרונות! לכל אחד יש דלת. סוגרים אותה כדי לחסום אותו, ודוחפים אותו לתא המעצר. דלת נפתחת שוב אחרי 5 שניות.' },
    3: { t: 'משתלטים על החללית', s: 'לכל אחד יש עמדה עם כפתורים מוזרים. בטלפון כתוב לכם מה להגיד למישהו אחר. צעקו לו! רק הוא יכול ללחוץ.' }
  };
  S.son_brief = {
    hold: 9000,
    enter: function (n) {
      if (!SN) snNew(); AR.son = 1; save();
      this.n = n = n || 1; G.phase = 'son_brief'; snPub({ stage: n, he: SN_BRIEF[n].t, txt: SN_BRIEF[n].s });
      title(SN_BRIEF[n].t, 110, 'font-size:38px;color:#FF77A8');
      sub(SN_BRIEF[n].s, 180, 'left:110px;right:110px;font-size:17px;background:rgba(11,6,32,.85);padding:8px 12px;border:2px solid #000');
      SFX.sPower();
      snMusic(n === 1 ? 'escape' : n === 2 ? 'lockup' : 'bridge');
    },
    draw: function (t) {
      if (this.n === 3) spaceBg(t, 1); else labBg(t);
      sonAt(this.n === 1 ? 'sn_back' : 'sn_0', W - 70, 425, 2);
    },
    next: function () { go(this.n === 1 ? 'son_escape' : this.n === 2 ? 'son_lock' : 'son_bridge'); }
  };
  function labBg(t) {
    if (A.sn_labbg) ctx.drawImage(A.sn_labbg, 0, 0, W, H); else { ctx.fillStyle = '#0F1E24'; ctx.fillRect(0, 0, W, H); }
    /* bubbles in the tubes */
    var tx = [20, 46, 272, 296];
    for (var i = 0; i < 4; i++) for (var b = 0; b < 3; b++) { var yy = 69 - ((t / (18 + i * 3) + b * 12 + i * 7) % 34); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round((tx[i] + 5 + b * 3) * 2.4), Math.round(yy * 2.4), 3, 3); }
  }
  /* one sketch pixel = u screen pixels; snapped so the pixel art stays crisp */
  function sR(x, y, w, h, c, ol, olw) {
    var X = Math.round(x), Y = Math.round(y), Ww = Math.round(x + w) - X, Hh = Math.round(y + h) - Y;
    if (ol) { ctx.fillStyle = ol; var o = olw || 2; ctx.fillRect(X - o, Y - o, Ww + 2 * o, Hh + 2 * o); }
    ctx.fillStyle = c; ctx.fillRect(X, Y, Ww, Hh);
  }
  function sEll(x, y, rx, ry, c, ol) { ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); if (ol) { ctx.lineWidth = 2; ctx.strokeStyle = ol; ctx.stroke(); } }
  function trail(x0, y0, x1, y1, t) { for (var k = 1; k <= 4; k++) { var f = k / 5; sR(x0 + (x1 - x0) * f - 2, y0 + (y1 - y0) * f - 2 + ((k + Math.floor(t / 120)) % 2), 4, 4, '#B8A8FF'); } }

  /* ---------- 1. escape the lab: red light, green light with straps ---------- */
  var ESC_NEED = 45;
  S.son_escape = Object.assign({}, timed, {
    enter: function () {
      var s = secs(50), self = this; this.startT(s);
      this.eid = SN.id + '-e'; this.ids = shuffle(presentIds()); this.cnt = {}; this.free = {}; this.freeT = {}; this.caughtT = {};
      this.st = 'back'; this.stEnd = now() + 2600 + Math.random() * 1400; this.endAt = 0; this.lookT = 0;
      this.lay();
      snOff(); snListen('esc/' + this.eid, function (v) { self.onV(v || {}); });
      G.phase = 'son_escape'; this.ext = { snid: SN.id, eid: this.eid, look: 0, warn: 0, need: ESC_NEED, secs: s, ends: Date.now() + s * 1000 };
      pub(this.ext);
      snMusic('escape');
      if (DEMO) demoLoop('son_escape', 400, function () {
        var o = Object.assign({}, self.cnt);
        self.ids.forEach(function (p) { if (self.free[p]) return; if (self.st !== 'look') { if (Math.random() < 0.7) o[p] = (o[p] || 0) + 1 + Math.floor(Math.random() * 2); } else if (Math.random() < 0.04) o[p] = 0; });
        self.onV(o);
      });
    },
    lay: function () {
      /* two (or three) rows of beds, like the sketch; the biggest bed size that fits everyone */
      var n = Math.max(1, this.ids.length), self = this, best = null;
      [2.4, 2.1, 1.8, 1.6, 1.4, 1.2, 1.05, 0.9, 0.8].some(function (u) {
        var bw = 26 * u, bh = 44 * u, gap = Math.max(6, 5 * u), per = function (w) { return Math.max(1, Math.floor((w + gap) / (bw + gap))); };
        var top = 76, bot = H - 14 - bh, caps = [per(W - 290), per(W - 150)], rowsY = [top, bot];
        if (caps[0] + caps[1] < n && bot - top >= 2 * bh + 24) { var mid = Math.max(top + bh + 12, 164); if (mid + bh + 12 <= bot) { caps = [caps[0], per(W - 150), caps[1]]; rowsY = [top, mid, bot]; } }
        if (caps.reduce(function (a, c) { return a + c; }, 0) >= n) { best = { u: u, bw: bw, bh: bh, gap: gap, caps: caps, rowsY: rowsY }; return true; }
        return false;
      });
      if (!best) { var u0 = 0.8; best = { u: u0, bw: 26 * u0, bh: 44 * u0, gap: 6, caps: [30, 30, 30], rowsY: [76, 190, H - 14 - 44 * u0] }; }
      this.L = best; this.bed = {};
      var i = 0;
      best.caps.forEach(function (cap, r) {
        var cnt = Math.min(cap, n - i); if (cnt <= 0) return;
        for (var c = 0; c < cnt; c++, i++) self.bed[self.ids[i]] = { x: 24 + c * (best.bw + best.gap), y: best.rowsY[r], w: best.bw, h: best.bh };
      });
    },
    onV: function (v) {
      var self = this, t = now();
      Object.keys(v).forEach(function (p) {
        var n = +v[p] || 0, was = self.cnt[p] || 0;
        if (self.free[p] || (n < was && n !== 0)) return;
        if (n < was && n === 0 && !self.free[p]) { self.caughtT[p] = t; if (!sfile('s_sn_alarm', 0.5)) SFX.buzz(); }
        self.cnt[p] = n;
        if (n >= ESC_NEED && !self.free[p] && self.bed[p]) { self.free[p] = 1; self.freeT[p] = t; SFX.coin(); }
      });
    },
    setSt: function (st, ms) {
      this.st = st; this.stEnd = now() + ms;
      if (st === 'warn') SFX.turn();
      if (st === 'look') { this.lookT = now(); tone(880, 0.25, 'square', 0.1, 440); }
      this.ext = Object.assign({}, this.ext, { look: st === 'look' ? 1 : 0, warn: st === 'warn' ? 1 : 0 });
      pub(this.ext);
    },
    draw: function (t) {
      var self = this, L = this.L, u = L.u;
      if (!this.done && !this.paused && t > this.stEnd) {
        if (this.st === 'back') this.setSt('warn', 1200);
        else if (this.st === 'warn') this.setSt('look', 2000 + Math.random() * 1000);
        else this.setSt('back', 2600 + Math.random() * 3200);
      }
      var look = this.st === 'look', warn = this.st === 'warn';
      /* the room from above: floor tiles, like the sketch */
      ctx.fillStyle = '#0B1418'; ctx.fillRect(0, 0, W, H);
      sR(10, 60, W - 20, H - 66, '#16262C', '#2A4048', 3);
      ctx.fillStyle = '#1B2E35'; for (var gx = 10; gx < W - 10; gx += 29) ctx.fillRect(gx, 60, 2, H - 66); for (var gy = 60; gy < H - 6; gy += 29) ctx.fillRect(10, gy, W - 20, 2);
      /* the exit, on the right wall */
      var ex = W - 34, ey = Math.round(H * 0.5) - 6;
      sR(ex, ey - 46, 24, 96, '#2A3A40', '#FF2E4D', 3);
      snTxt('יציאה', ex + 12, ey - 60, 15, '#FFF4E0');
      /* the son at his console, top right, seen from above */
      var sx = W - 170, sy = 128;
      sR(sx - 62, 72, 124, 38, '#5F574F', '#000', 3);
      var lc = ['#FF2E4D', '#39FF14', '#FFD23F', '#29ADFF', '#FF2BD6'];
      for (var l = 0; l < 5; l++) sR(sx - 46 + l * 22, 84, 7, 7, (Math.floor(t / (260 + l * 50)) + l) % 3 ? lc[l] : '#2A2A2A');
      if (look) {
        var pul = 0.16 + 0.05 * Math.sin(t / 90);
        ctx.fillStyle = 'rgba(255,40,60,' + (pul * 0.45) + ')'; ctx.fillRect(10, 60, W - 20, H - 66);
        ctx.fillStyle = 'rgba(255,40,60,' + pul + ')'; ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.lineTo(-40, H); ctx.lineTo(W - 120, H); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.lineTo(0, 60); ctx.lineTo(0, H * 0.7); ctx.closePath(); ctx.fill();
      }
      sEll(sx, sy + 12, 32, 16, '#E8EEF2', '#000');
      if (look && A.sn_head) { var hw = 46, hh2 = Math.round(A.sn_head.height * hw / A.sn_head.width); ctx.drawImage(A.sn_head, Math.round(sx - hw / 2), Math.round(sy - hh2 + 18), hw, hh2); }
      else { sEll(sx + (warn ? Math.sin(t / 30) * 3 : 0), sy - 4, 19, 19, '#3B2416', '#000'); if (warn) sEll(sx + 12, sy + 2, 5, 4, '#E0A27A'); }
      if (warn) snTxt('!', sx + 34, sy - 30, 40, '#FFD23F');
      /* the beds */
      var nFree = 0;
      this.ids.forEach(function (p) {
        var b = self.bed[p]; if (!b) return;
        var k = clamp((self.cnt[p] || 0) / ESC_NEED, 0, 1), ft = self.freeT[p];
        var shake = self.caughtT[p] && t - self.caughtT[p] < 700 ? Math.sin(t / 20) * 3 : 0;
        var x = b.x + shake, y = b.y;
        sR(x, y, 26 * u, 44 * u, '#7A8790', '#000', 2);
        sR(x + 2 * u, y + 2 * u, 22 * u, 40 * u, self.free[p] ? '#5A7A88' : '#A8D8E8');
        if (self.free[p]) {
          nFree++;
          var wk = clamp((t - ft) / 1800, 0, 1);
          if (wk < 1) {
            var x0 = b.x + 13 * u, y0 = b.y + 22 * u, hx2 = x0 + (ex - 10 - x0) * wk, hy2 = y0 + (ey - y0) * wk;
            trail(x0, y0, hx2, hy2, t);
            head(p, hx2, hy2 + 14 - Math.abs(Math.sin(t / 80)) * 5, Math.min(40, 20 * u));
          }
          return;
        }
        head(p, x + 13 * u, y + 2 * u + 19 * u, 18 * u);
        var col = k < 0.5 ? '#FFD23F' : k < 0.9 ? '#FF8A3D' : '#39FF14', off = k * 6 * u;
        if (!look && k > 0) off += Math.sin(t / 50 + b.x) * u * 0.6;
        for (var q = 0; q < 3; q++) sR(x - u + off, y + (20 + q * 7) * u, 28 * u - 2 * off, Math.max(3, 2.4 * u), col, '#000', 1);
        if (self.caughtT[p] && t - self.caughtT[p] < 1200) snTxt('נתפס!', x + 13 * u, y + 12 * u, 14, '#FF2E4D');
      });
      /* the banner, like the sketch */
      if (look || warn) {
        var bt = look ? 'הוא מסתובב! קפאו!' : 'הוא מסתובב...', bwd = look ? 300 : 220;
        sR(W / 2 - bwd / 2 - 20, 6, bwd, 46, look ? '#FF2E4D' : '#FFD23F', '#000', 4);
        snTxt(bt, W / 2 - 20, 29, 24, look ? '#FFFFFF' : '#000000');
      } else snTxt('שלב 1: הבריחה מהמעבדה', W / 2 - 20, 30, 26, '#00E5D4');
      snTxt('השתחררו ' + nFree + '/' + this.ids.length, 120, 30, 16, '#39FF14');
      var n = this.ids.length;
      if (!this.endAt && n && nFree >= Math.ceil(n * 0.8)) { this.endAt = t + 2000; toast('כמעט כולם ברחו!'); }
      var left = timerTick(this); timerNum(left);
      if (!this.paused && (left <= 0 || (this.endAt && t > this.endAt))) this.finish();
    },
    over: function () {
      snOff(); var fr = Object.keys(this.free).filter(function (p) { return P[p]; });
      addPts(fr, 40); save();
      toast(fr.length + ' ברחו מהמעבדה! +40 לכל מי שהשתחרר');
      go('son_brief', 2);
    }
  });

  /* ---------- 2. lock up the son: doors in a maze ---------- */
  S.son_lock = Object.assign({}, timed, {
    enter: function () {
      var s = secs(50), self = this; this.startT(s);
      this.lid = SN.id + '-l'; this.ids = shuffle(presentIds()); var n = Math.max(1, this.ids.length);
      var sizes = [[3, 2], [3, 3], [4, 3], [4, 4], [5, 4], [5, 5], [6, 5], [7, 5], [7, 6], [8, 6]], g = sizes[sizes.length - 1];
      for (var i = 0; i < sizes.length; i++) { var c = sizes[i][0], r = sizes[i][1]; if (r * (c - 1) + c * (r - 1) >= n) { g = sizes[i]; break; } }
      var C = this.C = g[0], R = this.R = g[1];
      this.nodes = []; for (var r2 = 0; r2 < R; r2++) for (var c2 = 0; c2 < C; c2++) this.nodes.push({ x: 236 + c2 * (470 / (C - 1)), y: 104 + r2 * (266 / (R - 1)), c: c2, r: r2 });
      this.cell = { x: 92, y: this.nodes[0].y };
      this.edges = [];
      for (var r3 = 0; r3 < R; r3++) for (var c3 = 0; c3 < C; c3++) {
        var a = r3 * C + c3;
        if (c3 < C - 1) this.edges.push({ a: a, b: a + 1 });
        if (r3 < R - 1) this.edges.push({ a: a, b: a + C });
      }
      this.edges = shuffle(this.edges);
      this.own = {}; this.edges.forEach(function (e, k) { e.i = k; e.o = self.ids.length ? self.ids[k % self.ids.length] : null; e.cu = 0; e.cd = 0; if (e.o) (self.own[e.o] = self.own[e.o] || []).push(k); });
      this.son = C * R - 1; this.prev = -1; this.from = this.son; this.moveT = now(); this.nextMove = now() + 2200; this.credit = {}; this.stuckT = 0; this.caught = false; this.lastTs = {};
      snOff(); snListen('door/' + this.lid, function (v) { v = v || {}; Object.keys(v).forEach(function (p) { var a = toArr(v[p]); if (a[1] && a[1] !== self.lastTs[p]) { self.lastTs[p] = a[1]; self.press(p, +a[0]); } }); });
      this.t0 = now(); G.phase = 'son_lock'; this.ext = { snid: SN.id, lid: this.lid, own: this.own, near: {}, secs: 0, ends: 0 };
      pub(this.ext); this.pubNear();
      snMusic('lockup');
      if (DEMO) demoLoop('son_lock', 900, function () { var p = self.ids[Math.floor(Math.random() * self.ids.length)], o = self.own[p]; if (o && o.length) self.press(p, o[Math.floor(Math.random() * o.length)]); });
    },
    press: function (p, i) {
      var e = this.edges[i], t = now(); if (!e || e.o !== p || this.done) return;
      if (t < e.cu || t < e.cd) return;
      var hold = 5000; e.cu = t + hold; e.cd = t + hold + 2000; SFX.clunk();
    },
    open: function (e) { return now() >= e.cu; },
    adj: function (u) { return this.edges.filter(function (e) { return e.a === u || e.b === u; }); },
    dist: function (u) { var n = this.nodes[u]; return n.r + n.c; },
    pubNear: function () {
      var self = this, dist = {}, near = {};
      if (this.son >= 0) {
        var q = [this.son]; dist[this.son] = 0;
        while (q.length) { var u = q.shift(); if (dist[u] >= 3) continue; this.adj(u).forEach(function (e) { var v = e.a === u ? e.b : e.a; if (dist[v] == null) { dist[v] = dist[u] + 1; q.push(v); } }); }
        this.edges.forEach(function (e) {
          if (!e.o) return; var d = Math.min(dist[e.a] == null ? 9 : dist[e.a], dist[e.b] == null ? 9 : dist[e.b]);
          if (d > 2) return; var c = near[e.o];
          /* the door right next to him: does it lead toward the cell? then players should leave it open */
          var tc = 0; if (d === 0) { var v = e.a === self.son ? e.b : e.a; tc = self.dist(v) < self.dist(self.son) ? 1 : 0; }
          if (!c || d < c[0] || (d === c[0] && !tc && c[2])) near[e.o] = [d, e.i, tc];
        });
      }
      var key = JSON.stringify(near);
      if (key === this.nearKey) return; this.nearKey = key;
      this.ext = Object.assign({}, this.ext, { near: near }); pub(this.ext);
    },
    step: function () {
      var self = this, u = this.son, cand = [], d0 = this.dist(u), f = this.tired();
      /* a door whose player left the party shuts itself when he runs at it, unless it leads toward the cell */
      this.adj(u).forEach(function (e) { var v = e.a === u ? e.b : e.a, t = now(); if (e.o && !isPresent(e.o) && self.open(e) && t >= e.cd && self.dist(v) >= d0) { e.cu = t + 5000; e.cd = t + 7000; } });
      this.adj(u).forEach(function (e) {
        var v = e.a === u ? e.b : e.a;
        if (!self.open(e)) { if (e.o) self.credit[e.o] = (self.credit[e.o] || 0) + 1; return; }
        var w = self.dist(v) > d0 ? 2 * (1 - f) + 0.3 * f : self.dist(v) === d0 ? 1 : 0.6 * (1 - f) + 2.6 * f;
        if (v === self.prev) w *= 0.25;
        cand.push({ v: v, w: w });
      });
      if (u === 0) cand.push({ v: -1, w: 0.15 + 3 * f });
      if (!cand.length) {
        this.stuckT = now(); SFX.rattle(); this.nextMove = now() + 700;
        /* worn out and boxed in: he kicks open the door toward the cell, so the stage always ends */
        if (f >= 1 || (now() - this.t0) > 150000) {
          var best = null; this.adj(u).forEach(function (e) { var v = e.a === u ? e.b : e.a; if (!best || self.dist(v) < best.d) best = { e: e, d: self.dist(v) }; });
          if (best && best.d < d0) { best.e.cu = 0; best.e.cd = now() + 3000; SFX.clunk(); toast('הבן פרץ דלת!'); }
        }
        return;
      }
      var tot = cand.reduce(function (a, c) { return a + c.w; }, 0), x = Math.random() * tot, pick = cand[0];
      for (var i = 0; i < cand.length; i++) { x -= cand[i].w; if (x <= 0) { pick = cand[i]; break; } }
      this.from = u; this.prev = u; this.moveT = now();
      if (pick.v === -1) { this.caught = true; this.son = -1; this.endAt = now() + 1600; SFX.sWin(); return; }
      this.son = pick.v; this.nextMove = now() + 1100 + f * 500;
      this.pubNear();
    },
    /* no time limit: after 40 seconds he tires and drifts toward the cell, so it never drags on */
    tired: function () { return clamp(((now() - this.t0) / 1000 - 40) / 40, 0, 1); },
    pos: function (u) { return u === -1 ? this.cell : this.nodes[u]; },
    draw: function (t) {
      var self = this;
      if (!this.done && !this.paused && !this.caught && t > this.nextMove) this.step();
      ctx.fillStyle = '#0A0A16'; ctx.fillRect(0, 0, W, H);
      var CW = 30, C1 = '#2A2E44', C2 = '#3C4262';
      function strip(a, b) { var x0 = Math.min(a.x, b.x) - CW / 2, y0 = Math.min(a.y, b.y) - CW / 2; sR(x0, y0, Math.abs(a.x - b.x) + CW, Math.abs(a.y - b.y) + CW, C1, C2, 2); }
      this.edges.forEach(function (e) { strip(self.nodes[e.a], self.nodes[e.b]); });
      strip(this.cell, this.nodes[0]);
      /* inner pass so the joins read as one corridor */
      this.edges.forEach(function (e) { var a = self.nodes[e.a], b = self.nodes[e.b]; sR(Math.min(a.x, b.x) - CW / 2 + 1, Math.min(a.y, b.y) - CW / 2 + 1, Math.abs(a.x - b.x) + CW - 2, Math.abs(a.y - b.y) + CW - 2, C1); });
      var n0 = this.nodes[0]; sR(Math.min(this.cell.x, n0.x) - CW / 2 + 1, n0.y - CW / 2 + 1, Math.abs(n0.x - this.cell.x) + CW - 2, CW - 2, C1);
      /* the cell: red frame and bars, like the sketch */
      var cx = this.cell.x, cy = this.cell.y;
      sR(cx - 56, cy - 46, 96, 92, '#3A1020', '#FF2E4D', 3);
      snTxt('תא מעצר', cx - 8, cy - 60, 15, '#FF2E4D');
      /* doors: a bar across the corridor, green open, red shut */
      var many = {}; Object.keys(this.own).forEach(function (p) { many[p] = self.own[p].length > 1; });
      this.edges.forEach(function (e) {
        var a = self.nodes[e.a], b = self.nodes[e.b], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, hor = a.y === b.y, shut = !self.open(e);
        var col = shut ? '#FF2E4D' : '#39FF14';
        if (hor) sR(mx - 3, my - CW / 2 - 4, 7, CW + 8, col, '#000', 1); else sR(mx - CW / 2 - 4, my - 3, CW + 8, 7, col, '#000', 1);
        if (e.o) snTxt(snFirst(e.o) + (many[e.o] ? ' ' + (e.i + 1) : ''), hor ? mx : mx + CW / 2 + 8, hor ? my + CW / 2 + 12 : my, 12, '#FFD23F', hor ? 'center' : 'left', 700);
        if (shut) { var l = Math.ceil((e.cu - now()) / 1000); snTxt(String(l), hor ? mx : mx - CW / 2 - 14, hor ? my - CW / 2 - 12 : my, 12, '#FF2E4D'); }
      });
      /* the son: his head running between the junctions, with a little trail */
      var k = clamp((now() - this.moveT) / 520, 0, 1), A0 = this.pos(this.from), B0 = this.pos(this.son);
      var sx = A0.x + (B0.x - A0.x) * k, sy = A0.y + (B0.y - A0.y) * k, stuck = now() - this.stuckT < 600;
      if (k < 1) trail(A0.x, A0.y, sx, sy, t);
      var hd = A.sn_head, hw = 40, hh = hd ? Math.round(hd.height * hw / hd.width) : 48;
      if (hd) ctx.drawImage(hd, Math.round(sx - hw / 2 + (stuck ? Math.sin(t / 20) * 3 : 0)), Math.round(sy - hh / 2 - (k < 1 ? Math.abs(Math.sin(t / 60)) * 4 : 0)), hw, hh);
      if (stuck) snTxt('?!', sx + 24, sy - 26, 18, '#FFD23F');
      ctx.fillStyle = '#C2C3C7'; for (var bx = cx - 52; bx < cx + 40; bx += 12) ctx.fillRect(bx, cy - 46, 3, 92);
      ctx.fillStyle = '#000'; for (var bx2 = cx - 49; bx2 < cx + 40; bx2 += 12) ctx.fillRect(bx2, cy - 46, 1, 92);
      if (!this.ttl) this.ttl = el('atitle', 'שלב 2: לכלוא את הבן', 'top:10px;font-size:28px;left:120px;right:120px;color:#FF77A8');
      snTxt('אדום = דלת סגורה', this.cell.x - 8, this.cell.y + 70, 13, '#FFF4E0', 'center', 700); snTxt('הוא בורח רק לאן שפתוח', this.cell.x - 8, this.cell.y + 88, 13, '#FFF4E0', 'center', 700);
      if (!this.paused && this.endAt && t > this.endAt) this.finish();
    },
    over: function () {
      snOff(); var ids = presentIds();
      if (this.caught) {
        addPts(ids, 60); var cr = this.credit;
        Object.keys(cr).forEach(function (p) { if (P[p]) addPts([p], 5 * Math.min(cr[p], 12)); });
      } else addPts(ids, 20);
      save();
      go('son_caught', { self: !this.caught });
    }
  });

  /* pixel Earth (Africa, Europe and Israel facing us), with a blinking light where the party is */
  function drawEarth(cx, cy, r, t) {
    var im = A.sn_earth, d = Math.round(r * 2 * 160 / 156);
    if (!im) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#29ADFF'; ctx.fill(); return; }
    ctx.drawImage(im, Math.round(cx - d / 2), Math.round(cy - d / 2), d, d);
    if (r > 14 && Math.floor(t / 400) % 2) { var lx = cx - d / 2 + d * 0.551, ly = cy - d / 2 + d * 0.385, q = Math.max(2, Math.round(r / 18)); ctx.fillStyle = '#FF2E4D'; ctx.fillRect(Math.round(lx - q / 2), Math.round(ly - q / 2), q, q); }
  }
  /* angle on an ellipse at a fraction of its perimeter, so stations are evenly spaced (no crowding at the sides) */
  function arcAng(rx, ry, f) {
    var N = 720, L = [0], tot = 0, i, a0, a1;
    for (i = 1; i <= N; i++) { a0 = -Math.PI / 2 + (i - 1) * 2 * Math.PI / N; a1 = a0 + 2 * Math.PI / N; tot += Math.hypot(rx * (Math.cos(a1) - Math.cos(a0)), ry * (Math.sin(a1) - Math.sin(a0))); L.push(tot); }
    var want = f * tot; for (i = 1; i <= N; i++) if (L[i] >= want) break;
    return -Math.PI / 2 + i * 2 * Math.PI / N;
  }
  /* ---------- the son behind bars ---------- */
  S.son_caught = {
    hold: 99999,
    enter: function (o) {
      o = o || {}; this.ty = new Typer(['אני אספר לאמא!!', 'ותחזירו לי את המיניוואן!'], 55);
      G.phase = 'son_caught'; snPub({ self: o.self ? 1 : 0 });
      title('הבן במעצר!', 20, 'font-size:34px;color:#FFD23F');
      sub(o.self ? '+20 לכולם' : '+60 לכולם, ועוד בונוס למי שחסם', 66, 'font-size:16px');
      var self = this; SFX.clunk();
      at(1200, function () { self.ty.say(0); }); at(3600, function () { self.ty.say(1); });
      at(7600, function () { go('son_brief', 3); });
    },
    draw: function (t) {
      labBg(t); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 72, W, H);
      var talk = this.ty.tick(t), x = 470;
      ctx.fillStyle = '#2A2440'; ctx.fillRect(x - 120, 110, 240, 312);
      var m = sonAt(sonFrame(talk), x + Math.sin(t / 40) * (talk ? 2 : 0), 418, 3.6);
      ctx.fillStyle = '#000'; for (var bx = x - 116; bx < x + 120; bx += 26) { ctx.fillRect(bx, 106, 9, 320); }
      ctx.fillStyle = '#8A8F96'; for (var b2 = x - 114; b2 < x + 120; b2 += 26) ctx.fillRect(b2, 106, 4, 320);
      ctx.fillStyle = '#000'; ctx.fillRect(x - 124, 104, 248, 10); ctx.fillRect(x - 124, 412, 248, 10);
      this.ty.place(m);
    },
    next: function () { go('son_brief', 3); }
  };

  /* ---------- 3. take the bridge: every guest is a station, orders go across the room ---------- */
  var BR_ST = ['מנועים', 'מגנים', 'ניווט', 'חמצן', 'תקשורת', 'כבידה', 'נשק', 'מזגן', 'מטבחון', 'שירותים', 'רדאר', 'טורבו', 'הגה', 'בלמים', 'מצברים', 'תאורה', 'דיסקו', 'קפה',
    'אנטנה', 'מעליות', 'חימום מושבים', 'וויפי', 'מגבים', 'צופר', 'מצלמות', 'מחסן חטיפים', 'מים חמים', 'ספה', 'רמקולים', 'מיחזור', 'אזעקה', 'דלתות', 'חלונות', 'צינורות',
    'מחשב ראשי', 'מדפסת', 'גינה בחלל', 'כביסה', 'אינטרקום', 'מכונת גלידה', 'חניה', 'מראות'];
  var BR_B = ['פלאפל טורבו', 'כפתור הבננה', 'הדולפין העצוב', 'כפתור הפינגווין', 'נורת השניצל', 'כפתור הטחינה', 'כפתור האבטיח', 'כפתור הפופקורן', 'כפתור הברווז', 'כפתור השקשוקה', 'כפתור הקרפדה', 'כפתור החלזון', 'כפתור הספגטי', 'כפתור הדינוזאור', 'כפתור הבורקס', 'כפתור הדובדבן'];
  var BR_K = ['הכרוב הקוונטי', 'חוגת הפלפל', 'חוגת הסופגנייה', 'חוגת הדונאט', 'חוגת הלימון', 'גלגלת הפיצה', 'חוגת החומוס', 'חוגת התירס'];
  var BR_S = ['מתג סבתא', 'מתג הגמבה', 'מתג הבמבה', 'מתג הקקטוס', 'מתג הלמה', 'מתג הפודינג', 'מתג הענן', 'מתג החתול'];
  var BR_L = ['מנוף הקצפת', 'מנוף הקרמבו', 'מנוף המטאטא', 'מנוף הנעל', 'מנוף הצנון', 'ידית הגרב', 'ידית הקטשופ', 'ידית הפרה'];
  function brPick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function brSay(w) { return w.t === 'k' ? 'לסובב את ' + w.n + ' ל-' + w.v : w.t === 's' ? (w.v ? 'להדליק את ' : 'לכבות את ') + w.n : w.t === 'l' ? 'למשוך את ' + w.n + ' עד הסוף' : (w.v === 2 ? 'ללחוץ פעמיים על ' : 'ללחוץ על ') + w.n; }
  var BR_YELL = ['תשחררו אותי!!', 'אבא היה נותן לי לנהוג!', 'זה המיניוואן של אמא!!', 'הכרוב הקוונטי לא ככה!!', 'אני אספר לאמא!!'];
  S.son_bridge = Object.assign({}, timed, {
    enter: function () {
      var s = secs(60), self = this; this.startT(s);
      this.bid = SN.id + '-b'; var ids = this.ids = shuffle(presentIds()), n = ids.length;
      this.need = Math.max(6, n * 2); this.got = 0; this.st = {}; this.bt = {}; this.tg = {}; this.want = {}; this.cnt = {}; this.flash = {}; this.seq = {}; this.lit = {}; this.kv = {}; this.lastB = {}; this.endAt = 0;
      var sts = shuffle(BR_ST);
      ids.forEach(function (p, i) { self.st[p] = sts[i] || ('עמדה ' + (i + 1)); var bb = shuffle(BR_B); self.bt[p] = shuffle([{ n: bb[0], t: 'b' }, { n: bb[1], t: 'b' }, { n: brPick(BR_K), t: 'k' }, Math.random() < 0.5 ? { n: brPick(BR_S), t: 's' } : { n: brPick(BR_L), t: 'l' }]); self.kv[p] = {}; self.lastB[p] = {}; self.tg[p] = ids[(i + 1) % n]; self.cnt[p] = 0; });
      ids.forEach(function (p) { self.order(p); });
      snOff(); snListen('brp/' + this.bid, function (v) { v = v || {}; Object.keys(v).forEach(function (p) { var a = toArr(v[p]); if (a[1] != null && !(+a[1] <= (self.seq[p] || 0))) { self.seq[p] = +a[1]; self.press(p, +a[0], +a[2] || 0); } }); });
      G.phase = 'son_bridge'; this.ext = { snid: SN.id, bid: this.bid, need: this.need, got: 0, secs: s, ends: Date.now() + s * 1000 };
      pub(this.ext);
      this.yell = new Typer(BR_YELL, 45); this.yi = 0; this.lay();
      this.nextYell = now() + 3000;
      snMusic('bridge');
      if (DEMO) demoLoop('son_bridge', 700, function () { var p = ids[Math.floor(Math.random() * n)]; var giver = ids.filter(function (g) { return self.tg[g] === p; })[0], w = giver && self.want[giver]; if (w && Math.random() < 0.6) { self.press(p, w.k, w.t === 'l' ? 1 : w.v); if (w.t === 'b' && w.v === 2) self.press(p, w.k, 1); } else self.press(p, Math.floor(Math.random() * 4), 1); });
    },
    order: function (g) {
      /* the player this one gives orders to left the party: point the orders at someone still here */
      if (!isPresent(this.tg[g])) { var live = this.ids.filter(function (x) { return x !== g && isPresent(x); }); this.tg[g] = live.length ? live[Math.floor(Math.random() * live.length)] : g; }
      var tg = this.tg[g], old = this.want[g], ks = [0, 1, 2, 3].filter(function (k) { return !old || k !== old.k; }), k = ks[Math.floor(Math.random() * ks.length)], c = this.bt[tg][k], cur = this.kv[tg][k] || 0;
      var v = c.t === 'k' ? [0, 1, 2, 3, 4, 5].filter(function (x) { return x !== cur; })[Math.floor(Math.random() * 5)] : c.t === 's' ? 1 - cur : c.t === 'l' ? 1 : (Math.random() < 0.4 ? 2 : 1);
      var w = this.want[g] = { k: k, n: c.n, t: c.t, v: v }, say = brSay(w); this.ordT = this.ordT || {}; this.ordT[g] = now();
      var o = tg === g ? 'תעשו בעצמכם: ' + say : 'תגידו ל' + snFirst(tg) + ': ' + say;
      db.put('brg/' + this.bid + '/' + g, { st: this.st[g], c: this.bt[g], o: o, to: tg, tn: snFirst(tg), w: say, n: this.cnt[g], kv: this.kv[g] }).catch(function () {});
    },
    press: function (p, k, val) {
      if (this.done || !this.bt[p] || !this.bt[p][k]) return;
      var c = this.bt[p][k], self = this, t = now(), hit = null, dbl = false;
      if (c.t === 'k' || c.t === 's') this.kv[p][k] = val;
      if (c.t === 'b') { dbl = t - (this.lastB[p][k] || 0) < 1300; this.lastB[p][k] = dbl ? 0 : t; }
      var pend = false;
      this.ids.forEach(function (g) {
        var w = self.want[g]; if (hit || self.tg[g] !== p || !w || w.k !== k) return;
        var ok = c.t === 'b' ? (w.v === 2 ? dbl : true) : c.t === 'l' ? val === 1 : val === w.v;
        if (ok) hit = g; else if (c.t === 'b' && w.v === 2) pend = true;
      });
      if (!hit) { if (c.t !== 'k' && !pend) { SFX.fizz(); this.flash[p] = [t, 0]; } return; }
      if (this.endAt) return;
      this.got++; this.cnt[hit]++; this.lit[hit] = (this.lit[hit] || 0) + 1; this.lit[p] = (this.lit[p] || 0) + 1;
      addPts(hit === p ? [p] : [hit, p], 10);
      this.flash[p] = [t, 1]; this.flash[hit] = [t, 1]; SFX.coin();
      this.order(hit);
      this.ext = Object.assign({}, this.ext, { got: this.got }); pub(this.ext);
      if (this.got >= this.need && !this.endAt) { this.endAt = t + 1500; SFX.sWin(); toast('החללית בידיים שלכם!'); }
    },
    lay: function () {
      /* stations around the deck, like the sketch; a second, inner ring for big parties */
      var n = Math.max(1, this.ids.length), self = this, cx = W / 2, cy = 256;
      var outer = Math.min(n, n > 24 ? Math.ceil(n * 0.6) : n), inner = n - outer;
      this.deck = { cx: cx, cy: cy, rx: 300, ry: 150 };
      this.ring = [outer, inner];
      this.tile = {}; this.order2 = [];
      this.ids.forEach(function (p, i) {
        var r = i < outer ? 0 : 1, j = r ? i - outer : i, m = r ? inner : outer;
        var rx = r ? 150 : 280, ry = r ? 66 : 136, a = arcAng(rx, ry, (j + 0.5) / m);
        self.tile[p] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, r: r, s: n > 30 ? 0.7 : n > 18 ? 0.85 : 1 };
      });
    },
    draw: function (t) {
      var self = this, k = clamp(this.got / this.need, 0, 1), D = this.deck;
      if (!this.done && !this.endAt && this.ordT) this.ids.forEach(function (g) { if (!isPresent(g)) return; if (t - (self.ordT[g] || t) > 12000 || !isPresent(self.tg[g])) self.order(g); });
      spaceBg(t, 0.4 + k * 3);
      /* Earth through the top-right window, closer with every order */
      sR(W - 150, 14, 136, 92, '#0B0620', '#00E5D4', 3);
      ctx.save(); ctx.beginPath(); ctx.rect(W - 150, 14, 136, 92); ctx.clip();
      var er = 8 + k * 46, ex = W - 82, ey = 60 + (1 - k) * 10;
      drawEarth(ex, ey, er, t);
      ctx.restore();
      snTxt('כדור הארץ', W - 82, 118, 12, '#9FE8FF', 'center', 700);
      /* the deck: big oval, inner oval, like the sketch */
      sEll(D.cx, D.cy, D.rx + 26, D.ry + 26, '#1A1838', '#B8A8FF');
      sEll(D.cx, D.cy, 120, 56, '#22204A', '#3A3A6A');
      /* links between neighbours: yellow when both stations are lit */
      [0, 1].forEach(function (r) {
        var ps = self.ids.filter(function (p) { return self.tile[p].r === r; }); if (ps.length < 2) return;
        ps.forEach(function (p, i) { var q = ps[(i + 1) % ps.length], a = self.tile[p], b = self.tile[q], on = self.lit[p] && self.lit[q];
          ctx.strokeStyle = on ? '#FFD23F' : '#4A4560'; ctx.lineWidth = on ? 3 : 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); });
      });
      var litN = 0;
      this.ids.forEach(function (p) {
        var b = self.tile[p], f = self.flash[p], on = f && t - f[0] < 700, lit = self.lit[p] > 0, sc = b.s;
        if (lit) litN++;
        var cw = 50 * sc, ch = 22 * sc;
        sR(b.x - cw / 2, b.y - ch / 2, cw, ch, on ? (f[1] ? '#39FF14' : '#FF2E4D') : lit ? '#1FB89A' : '#3A2030', '#000', 2);
        head(p, b.x, b.y - ch / 2 + 4, 40 * sc);
        snTxt(self.st[p], b.x, b.y + ch / 2 + 11 * sc, Math.round(13 * sc), lit ? '#FFF4E0' : '#C2C3C7', 'center', 700);
      });
      snTxt(Math.min(this.got, this.need) + '/' + this.need, D.cx, D.cy - 12, 28, '#39FF14');
      snTxt('פקודות בוצעו', D.cx, D.cy + 18, 16, '#39FF14');
      /* the son, locked in the corner, shouting */
      sR(14, 14, 118, 136, '#3A1020', '#FF2E4D', 3);
      var talk = this.yell.tick(t), m = sonAt(sonFrame(talk), 73, 146, 1.5);
      ctx.fillStyle = '#C2C3C7'; for (var bx = 20; bx < 132; bx += 15) ctx.fillRect(bx, 14, 4, 136);
      if (t > this.nextYell) { this.nextYell = t + 5000; this.yell.say(this.yi++ % BR_YELL.length, 'max-width:240px;font-size:15px'); }
      if (this.yell.bub) { this.yell.place({ fr: 124, my: m.my }, 'L'); }
      snTxt('שלב 3: משתלטים על החללית', W / 2, 26, 26, '#FFD23F');
      var left = timerTick(this); timerNum(left);
      if (!this.paused && (left <= 0 || (this.endAt && t > this.endAt))) this.finish();
    },
    over: function () {
      snOff();
      var win = this.got >= this.need;
      if (win) addPts(presentIds(), 30);
      save();
      toast(win ? 'השתלטתם על החללית! +30 לכולם' : 'החללית בידיים שלכם... בערך');
      go('son_home');
    }
  });

  /* ---------- flying home ---------- */
  S.son_home = {
    hold: 99999,
    enter: function () {
      G.phase = 'son_home'; snPub(); spMusic();
      this.ty = new Typer(['אני אספר לאמא!!', 'ותחזירו לי את המיניוואן!'], 55); this.ids = shuffle(presentIds());
      var self = this;
      at(1800, function () { self.ty.say(0); });
      at(4400, function () { self.ty.say(1); });
      at(8600, function () { if (self.ty.bub) self.ty.bub.remove(); self.ty.bub = null; SFX.whoosh(); });
      at(10200, function () { el('atitle', 'באמת הסוף', 'top:170px;font-size:52px;color:#FFD23F'); SFX.win(); });
      at(14500, function () { go('son_board'); });
    },
    draw: function (t) {
      var e = t - t0, k = clamp(e / 9000, 0, 1);
      spaceBg(t, 2 + k * 6);
      var er = 30 + k * k * 520, ex = W - 120 + k * 60, ey = H / 2;
      drawEarth(ex + er * 0.6, ey, er, t);
      var sx = 60 + k * 260, sy = ey + Math.sin(t / 300) * 10;
      bigShip(sx, sy, this.ids, t);
      /* the son, locked in a little brig on top of the ship: a metal box with a barred window */
      var bx = sx - 22, by = sy - 74, bw = 48, bh = 50, wx = bx + 6, wy = by + 6, ww = 36, wh = 38;
      ctx.fillStyle = '#5F574F'; ctx.fillRect(bx + 10, by + bh, 6, 10); ctx.fillRect(bx + bw - 16, by + bh, 6, 8);
      sR(bx, by, bw, bh, '#8A8C94', '#000', 3);
      ctx.fillStyle = '#C2C3C7'; ctx.fillRect(bx + 3, by + 3, bw - 6, 2);
      ctx.fillStyle = '#1B1140'; ctx.fillRect(wx, wy, ww, wh);
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      var talk = this.ty.tick(t), hs2 = 0.55, mh = sonAt(sonFrame(talk), wx + ww / 2, wy + 3 - 4 * hs2 + 162 * hs2, hs2 * 2);
      ctx.restore();
      ctx.fillStyle = '#000'; for (var b = 1; b < 5; b++) ctx.fillRect(Math.round(wx + b * ww / 5) - 1, wy, 3, wh);
      ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = '#FF2E4D'; ctx.fillRect(bx + bw - 9, by + bh - 8, 4, 4);
      this.ty.place({ fr: bx + bw + 4, my: mh.my }, 'L');
      if (e > 8600 && e < 10200) { ctx.fillStyle = 'rgba(255,255,255,' + clamp((e - 8600) / 900, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); }
      if (e >= 10200) { ctx.fillStyle = 'rgba(255,255,255,' + clamp(1 - (e - 10200) / 1200, 0, 1) + ')'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(11,6,32,' + clamp((e - 10200) / 1200, 0, 0.6) + ')'; ctx.fillRect(0, 0, W, H); }
    },
    next: function () { go('son_board'); }
  };

  /* ---------- the real final table, then the credits, over and over ---------- */
  S.son_board = {
    hold: 99999,
    enter: function () {
      AR.son = 2; AR.over = 1; AR.game = null; save();
      _sbEnter.call(this);
      var rk = this.rank.slice(0, 60); setTimeout(function () { if (curName === 'son_board') { G.phase = 'board'; pub({ rank: rk, last: '', over: 1, real: 1 }); } }, 700);
      var tt = ov.querySelector('.atitle'); if (tt) { tt.textContent = 'הטבלה הסופית (הפעם באמת)'; tt.style.fontSize = '26px'; }
      this.els = Array.prototype.slice.call(ov.children);
      var names = rankAll().map(function (p) { return nm(p); });
      this.cr = ['ארקייד המסיבה של אסף', '', 'השתתפו:'].concat(names).concat(['', 'אסף הזומבי הנאצי החייזר הדינוזאור', 'בתפקיד עצמו', '', 'הבן', 'בתפקיד עצמו (גם)', '', 'המיניוואן', 'של אמא', '', 'תודה ששיחקתם!']);
      this.crDur = (this.cr.length * 30 + H) / 40 * 1000; this.off = 0; this.crMus = 0; this.cred = undefined;
    },
    draw: function (t) {
      var cyc = 20000 + this.crDur, e = (t - t0 + this.off) % cyc, cred = e > 20000; this.cyc = cyc; this.e = e;
      if (cred !== this.cred) { if (cred && !this.crMus) { var mc = document.getElementById('m_credits'); if (mc && !mc._bad) { mc.currentTime = 0; playM('credits'); this.crMus = 1; } } /* once the credits tune starts it keeps going, also over the table */ this.cred = cred; this.els.forEach(function (d) { d.style.display = cred ? 'none' : ''; }); }
      if (!cred) { _sbDraw.call(this, t); return; }
      spaceBg(t, 0.6);
      var y0 = H + 10 - (e - 20000) / 1000 * 40, self = this;
      this.cr.forEach(function (s, i) {
        var y = y0 + i * 30; if (y < -20 || y > H + 20 || !s) return;
        var big = i === 0 || s === 'תודה ששיחקתם!';
        snTxt(s, W / 2, y, big ? 26 : i < 3 || /^(השתתפו|הבן|המיניוואן|אסף הזומבי)/.test(s) ? 18 : 16, big ? '#FFD23F' : /^(בתפקיד|של אמא)/.test(s) ? '#9FE8FF' : '#FFF4E0');
      });
    },
    /* Space: from the table straight to the credits, from the credits back to the table */
    next: function () { if (this.e == null) return; this.off += (this.e < 20000 ? 20001 : this.cyc + 1) - this.e; }
  };
  SELF_HOLD.son_rant = SELF_HOLD.son_bag = SELF_HOLD.son_caught = SELF_HOLD.son_home = SELF_HOLD.son_board = 99999999;
  SELF_HOLD.son_brief = 9000;
  /* a TV that reloads in the middle comes back to the final table and the twist starts again quickly */
  var _hostCmd2 = hostCmd;
  hostCmd = function (c) { if (c === 'son' && !/^son_/.test(curName)) { AR.over = 1; AR.son = 0; snDelay = 2500; go('space_board'); } else _hostCmd2(c); };
  /* test only: J jumps straight to the twist */
  if (DEMO || /arcade-test/.test(location.pathname)) window.addEventListener('keydown', function (e) {
    if ((e.code === 'KeyJ' || /^[jJח]$/.test(e.key)) && !e.metaKey && !e.ctrlKey && !/^son_/.test(curName) && curName !== 'boot') { AR.over = 1; AR.son = 0; snDelay = 2500; go('space_board'); }
  });
  /* a missing son track falls back to the boss music, not the title music */
  ['escape', 'lockup', 'bridge'].forEach(function (n) {
    var a = document.getElementById('m_' + n), s = a && a.querySelectorAll('source');
    if (s && s.length) s[s.length - 1].addEventListener('error', function () { if (/^son_/.test(curName)) setTimeout(function () { playM('boss'); }, 0); });
  });

  /* ============================================================ demo mode (no phones, no server) */
  function fakeDb() {
    var ok = function () { return Promise.resolve(null); };
    return { put: ok, patch: ok, get: ok, del: ok, listen: function () { return { close: function () {} }; } };
  }
  function demoFace(i) {
    var c = canvas(60, 74), x = c.getContext('2d');
    var skins = ['#F2C9A5', '#E8A27C', '#C98B5E', '#8D5A3B', '#F5D3B8'], hairs = ['#2B1B12', '#5A3A1E', '#D9A441', '#161616', '#A33B20'];
    pxEll(x, 30, 38, 29, 35, '#000'); pxEll(x, 30, 40, 26, 31, skins[i % 5]);
    x.fillStyle = hairs[(i * 3) % 5]; x.fillRect(6, 6, 48, 16); x.fillRect(4, 12, 8, 22); x.fillRect(48, 12, 8, 22);
    x.fillStyle = '#1A1010'; x.fillRect(18, 36, 6, 6); x.fillRect(36, 36, 6, 6); x.fillRect(23, 54, 14, 4);
    return c.toDataURL();
  }
  function demoSetup() {
    var firsts = ['נועה', 'יונתן', 'מאיה', 'גיא', 'שיר', 'עמית', 'טל', 'רן', 'הדס', 'אמיר', 'מיכל', 'עמרי', 'יובל', 'זהר', 'פולינה', 'נדב'];
    var demo = { r1: [], r2: [], r3: [], couples: [] };
    firsts.forEach(function (n, i) {
      var pid = 'demo' + i; addPlayer(pid, { name: n + ' דמו', group: i % 2 ? 'home' : 'bezalel', head: demoFace(i) });
      setTimeout(function () { present[pid] = Date.now(); }, 800 + i * 300);
      demo.r1.push({ id: 'd1_' + i, text: 'סוד לדוגמה מספר ' + (i + 1) + ': פעם עשיתי משהו שאף אחד כאן לא יודע עליו.', owner: pid });
      if (i % 2) demo.r2.push({ id: 'd2_' + i, text: 'סיפור מעורבב לדוגמה, משני סודות של שני אנשים שונים.', owners: ['demo' + (i - 1), pid] });
      demo.r3.push({ id: 'd3_' + i, text: 'סוד לגמר מספר ' + (i + 1) + '.', owner: pid });
    });
    if (!CONTENT.r1 || !CONTENT.r1.length) CONTENT = demo;
  }
  function demoVotes(q, secs, fin) {
    var owners = ownersOf(q), ids = presentIds(), qid = q.id;
    var voters = fin ? members(G.fin) : Object.keys(G.teams).filter(isPresent);
    voters.forEach(function (p) {
      setTimeout(function () {
        if (!G.q || G.q.id !== qid) return;
        var v = owners.map(function (o) { return Math.random() < 0.55 ? o : ids[Math.floor(Math.random() * ids.length)]; });
        G.votes = Object.assign({}, G.votes); G.votes[p] = v;
      }, 400 + Math.random() * Math.min(secs * 700, 8000));
    });
    if (fin) setTimeout(function () { if (G.q && G.q.id === qid) G.boss = Math.random() < 0.5 ? owners[0] : ids[0]; }, 2500);
  }

  /* ============================================================ input */
  var help = null;
  function toggleHelp() {
    if (help) { help.remove(); help = null; return; }
    help = document.createElement('div'); help.className = 'help';
    help.innerHTML = '<b>רווח / Enter / קליק</b> · הלאה (בזמן הצבעה: לסיים אותה עכשיו)<br><b>P</b> · לעצור או להמשיך את הטיימר<br><b>M</b> · להשתיק או להחזיר את הסאונד<br><b>F</b> · מסך מלא<br><b>N</b> · לדלג לסוף הסבב (בזמן הצבעה)<br><b>R</b> · במסך הפתיחה: להמשיך משחק שנעצר<br><b>H</b> · לסגור את העזרה';
    stage.appendChild(help);
  }
  addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase(); /* works with a Hebrew keyboard too */
    if (k === ' ' || k === 'enter' || k === 'arrowleft' || k === 'pagedown') { e.preventDefault(); next(); }
    else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {}); }
    else if (k === 'm') { muted = !muted; Array.prototype.forEach.call(document.querySelectorAll('audio'), function (a) { a.muted = muted; }); toast(muted ? 'בלי סאונד' : 'עם סאונד'); }
    else if (k === 'p' && cur && cur.pause) cur.pause();
    else if (k === 'h') toggleHelp();
    else if (k === 'r' && curName === 'boot') S.boot.resume();
    else if (k === 'd' && curName === 'boot' && !DEMO) location.search = '?demo';
    else if (k === 'n' && (curName === 'vote' || (curName === 'reveal' && !events.length))) { stopListen(); G.shown = null; G.qi = G.rq.length; save(); go('scores'); }
  });
  addEventListener('click', function () { next(); });

  /* ============================================================ data */
  var rosterT = null, rosterSent = '';
  function sendRoster() {
    clearTimeout(rosterT);
    rosterT = setTimeout(function () {
      var r = {}; Object.keys(P).forEach(function (k) { r[k] = P[k].name; });
      var js = JSON.stringify(r); if (js === rosterSent) return; rosterSent = js;
      db.put('roster', r).catch(function () { rosterSent = ''; });
    }, 1500);
  }
  function connect() {
    if (DEMO) { demoSetup(); arDemoSetup(); return; }
    var warned = false;
    var onErr = function () { if (!warned) { warned = true; toast('אין חיבור לשרת · מנסה שוב'); setTimeout(function () { warned = false; }, 8000); } };
    db.listen('players', function (v) { v = v || {}; Object.keys(v).forEach(function (k) { addPlayer(k, v[k]); }); sendRoster(); }, onErr);
    db.listen('present', function (v) {
      v = v || {}; var before = present; present = v;
      Object.keys(v).forEach(function (p) { if (!before[p] && isPresent(p) && G.tk.length) joinLate(p); });
    }, onErr);
    var lastNext = null;
    var onNext = function (v) { if (lastNext !== null && v != null && v !== lastNext) next(); if (v != null || lastNext === null) lastNext = v == null ? 0 : v; };
    db.listen('host/next', onNext, onErr);
    arListen(onErr);
    /* backup: ask the server every 2s too, in case the live stream stalls */
    setInterval(function () { if (lastNext !== null) db.get('host/next').then(onNext).catch(function () {}); }, 2000);
  }

  /* ============================================================ loop */
  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    runEvents(t);
    if (cur && cur.draw) cur.draw(t);
    if (AUTO) autoStep(t); else if (SELF && (!DEMO || curName === 'space_win')) autoStep(t, true);
    requestAnimationFrame(frame);
  }
  var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 19px Rubik'), document.fonts.load('800 24px Rubik')]).catch(function () {}) : Promise.resolve();
  Promise.all([loadAssets(), fontsReady]).then(function () {
    connect(); go('boot'); requestAnimationFrame(frame);
  });
  window.SF_DEBUG = { AR: AR, host: function () { return HOST; }, G: G, P: P, present: function () { return present; }, go: go, next: next, scene: function () { return curName; }, events: function () { return events.length; }, content: function () { return CONTENT; } };
})();
