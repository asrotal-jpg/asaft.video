/* SECRET FIGHTER: tiny Firebase Realtime Database client over REST and server-sent events. */
(function () {
  'use strict';
  function setAt(root, path, val) {
    var keys = String(path || '/').split('/').filter(Boolean);
    if (!keys.length) return val === undefined ? null : val;
    root = root && typeof root === 'object' ? Object.assign({}, root) : {};
    var cur = root;
    for (var i = 0; i < keys.length - 1; i++) {
      var k = keys[i];
      cur[k] = cur[k] && typeof cur[k] === 'object' ? Object.assign({}, cur[k]) : {};
      cur = cur[k];
    }
    var last = keys[keys.length - 1];
    if (val === null || val === undefined) delete cur[last]; else cur[last] = val;
    return root;
  }
  function getAt(root, path) {
    var keys = String(path || '').split('/').filter(Boolean), cur = root;
    for (var i = 0; i < keys.length; i++) { if (!cur || typeof cur !== 'object') return null; cur = cur[keys[i]]; }
    return cur === undefined ? null : cur;
  }
  function norm(p) { return '/' + String(p || '').split('/').filter(Boolean).join('/'); }
  function overlap(a, b) { return a === b || a === '/' || b === '/' || a.indexOf(b + '/') === 0 || b.indexOf(a + '/') === 0; }
  /* one shared stream per server: a browser keeps only six open connections to one host,
     so a TV with many listeners would leave none for its own writes */
  var MUX = window.__SFMUX || (window.__SFMUX = {});
  function mux(base) {
    if (MUX[base]) return MUX[base];
    var m = { tree: null, ready: false, subs: [], es: null };
    var lastEv = 0, lastKA = 0, openedAt = 0, probe = null, wd = null, gen = 0;
    function fire(changed) {
      m.subs.slice().forEach(function (s) {
        if (!s.live || !changed.some(function (c) { return overlap(c, s.p); })) return;
        try { s.cb(getAt(m.tree, s.p)); } catch (e) { console.error(e); }
      });
    }
    function diag(why) {
      /* leave a note in the database so a stall can be looked at afterwards */
      try {
        fetch(base + '/diag.json', { method: 'POST', body: JSON.stringify({ t: Date.now(), why: why, rs: m.es ? m.es.readyState : -1,
          quiet: Date.now() - lastEv, ka: lastKA ? Date.now() - lastKA : -1, age: Date.now() - openedAt, ua: navigator.userAgent.slice(0, 60) }) }).catch(function () {});
      } catch (e) {}
    }
    function reopen(why) {
      if (why !== 'refresh') diag(why);
      probe = null;
      try { if (m.es) m.es.close(); } catch (e) {}
      m.es = null; setTimeout(open, why === 'refresh' ? 0 : 800);
    }
    function open() {
      if (m.es) return;
      var my = ++gen, es = new EventSource(base + '/.json');
      m.es = es; openedAt = lastEv = Date.now();
      var mine = function () { return my === gen; };
      es.onerror = function () {
        if (!mine()) return;
        m.subs.forEach(function (s) { if (s.live && s.onErr) s.onErr(); });
        if (es.readyState === 2) reopen('closed');
      };
      es.addEventListener('keep-alive', function () { if (mine()) lastEv = lastKA = Date.now(); });
      ['cancel', 'auth_revoked'].forEach(function (n) { es.addEventListener(n, function () { if (mine()) reopen(n); }); });
      var got = function () {
        lastEv = Date.now();
        if (probe && getAt(m.tree, '/ping') === probe.v) probe = null;
      };
      es.addEventListener('put', function (e) {
        if (!mine()) return;
        var d = JSON.parse(e.data); m.tree = setAt(m.tree, d.path, d.data); m.ready = true; got(); fire([norm(d.path)]);
      });
      es.addEventListener('patch', function (e) {
        if (!mine()) return;
        var d = JSON.parse(e.data), pre = d.path === '/' ? '' : d.path, ch = [];
        Object.keys(d.data || {}).forEach(function (k) { m.tree = setAt(m.tree, pre + '/' + k, d.data[k]); ch.push(norm(pre + '/' + k)); });
        m.ready = true; got(); fire(ch);
      });
      /* a stream can stop delivering without ever closing, and EventSource has no read timeout.
         So after 10s of quiet we write a unique ping that only its own echo can clear; no echo in 6s means a new stream.
         The stream is also replaced every 5 minutes, before it can get old. */
      if (!wd) wd = setInterval(function () {
        var t = Date.now(); if (!m.es) return;
        if (m.es.readyState === 0 && t - openedAt > 8000) return reopen('stuck-connecting');
        if (probe && t - probe.t > 6000) return reopen('noecho');
        if (t - openedAt > 300000 && !probe) return reopen('refresh');
        if (!probe && t - lastEv > 10000) {
          probe = { v: t + '-' + Math.random().toString(36).slice(2, 6), t: t };
          fetch(base + '/ping.json', { method: 'PUT', body: JSON.stringify(probe.v) }).catch(function () {});
        }
      }, 2000);
    }
    m.listen = function (p, cb, onErr) {
      var s = { p: norm(p), cb: cb, onErr: onErr, live: true };
      m.subs.push(s);
      if (!m.es) open();
      else if (m.ready) setTimeout(function () { if (s.live) cb(getAt(m.tree, s.p)); }, 0);
      return { close: function () { s.live = false; m.subs = m.subs.filter(function (x) { return x !== s; }); } };
    };
    return (MUX[base] = m);
  }
  window.SFDB = function (base, opt) {
    base = String(base).replace(/\/+$/, '');
    var url = function (p) { return base + '/' + String(p).replace(/^\/+|\/+$/g, '') + '.json'; };
    function req(method, p, data) {
      var opt = { method: method };
      if (data !== undefined) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(data); }
      return fetch(url(p), opt).then(function (r) {
        if (!r.ok) throw new Error(method + ' ' + p + ' -> ' + r.status);
        return r.json();
      });
    }
    function listen(p, cb, onErr) {
      var val = null, es = new EventSource(url(p)), live = true;
      es.onerror = function () { if (live && onErr) onErr(); };
      es.addEventListener('put', function (e) {
        var m = JSON.parse(e.data); val = setAt(val, m.path, m.data); if (live) cb(val);
      });
      es.addEventListener('patch', function (e) {
        var m = JSON.parse(e.data);
        Object.keys(m.data || {}).forEach(function (k) { val = setAt(val, (m.path === '/' ? '' : m.path) + '/' + k, m.data[k]); });
        if (live) cb(val);
      });
      return { close: function () { live = false; es.close(); } };
    }
    return {
      base: base,
      get: function (p) { return req('GET', p); },
      put: function (p, d) { return req('PUT', p, d); },
      patch: function (p, d) { return req('PATCH', p, d); },
      del: function (p) { return req('DELETE', p); },
      listen: opt && opt.mux ? function (p, cb, onErr) { return mux(base).listen(p, cb, onErr); } : listen
    };
  };
  /* cyrb53: a small non-cryptographic hash, used to tell a phone "this one is yours" */
  window.SFHASH = function (str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
})();
