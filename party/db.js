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
    function fire(changed) {
      m.subs.slice().forEach(function (s) {
        if (!s.live || !changed.some(function (c) { return overlap(c, s.p); })) return;
        try { s.cb(getAt(m.tree, s.p)); } catch (e) { console.error(e); }
      });
    }
    var lastEv = 0, wd = null;
    function reopen(why) {
      /* leave a note in the database so a stall can be looked at afterwards */
      try { fetch(base + '/diag.json', { method: 'POST', body: JSON.stringify({ t: Date.now(), why: why || '?', quiet: Date.now() - lastEv, ua: navigator.userAgent.slice(0, 60) }) }).catch(function () {}); } catch (e) {}
      try { m.es.close(); } catch (e) {} m.es = null; setTimeout(open, 800);
    }
    function open() {
      if (m.es) return;
      m.es = new EventSource(base + '/.json'); lastEv = Date.now();
      m.es.onerror = function () {
        m.subs.forEach(function (s) { if (s.live && s.onErr) s.onErr(); });
        if (m.es && m.es.readyState === 2) reopen('closed');
      };
      ['keep-alive', 'cancel', 'auth_revoked'].forEach(function (n) {
        m.es.addEventListener(n, function () { lastEv = Date.now(); if (n !== 'keep-alive') reopen(n); });
      });
      /* a stream can stall without an error. Two checks: our own write (or a ping after 25s of quiet) never came back within 6s */
      if (!wd) wd = setInterval(function () {
        var t = Date.now();
        if (!m.es) return;
        if (m.wrote && m.wrote > lastEv && t - m.wrote > 6000) { m.wrote = 0; reopen('noecho'); return; }
        /* quiet for 25s: write a tiny ping, and the check above sees whether it comes back */
        if (t - lastEv > 25000 && !(m.wrote > lastEv)) { m.wrote = t; fetch(base + '/ping.json', { method: 'PUT', body: String(t) }).catch(function () {}); }
      }, 2000);
      m.es.addEventListener('put', function (e) { lastEv = Date.now(); });
      m.es.addEventListener('patch', function (e) { lastEv = Date.now(); });
      m.es.addEventListener('put', function (e) {
        var d = JSON.parse(e.data); m.tree = setAt(m.tree, d.path, d.data); m.ready = true; fire([norm(d.path)]);
      });
      m.es.addEventListener('patch', function (e) {
        var d = JSON.parse(e.data), pre = d.path === '/' ? '' : d.path, ch = [];
        Object.keys(d.data || {}).forEach(function (k) { m.tree = setAt(m.tree, pre + '/' + k, d.data[k]); ch.push(norm(pre + '/' + k)); });
        m.ready = true; fire(ch);
      });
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
      if (method !== 'GET' && MUX[base]) MUX[base].wrote = Date.now();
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
