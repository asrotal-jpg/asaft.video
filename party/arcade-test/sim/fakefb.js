/* A pretend Firebase that lives in this page, so the TV and the phone talk without the real server. */
(function () {
  'use strict';
  var root = {}, subs = [], realFetch = window.fetch.bind(window);
  function keys(p) { return String(p || '').split('/').filter(Boolean); }
  function clone(v) { return v == null ? null : JSON.parse(JSON.stringify(v)); }
  function getAt(p) { var c = root, k = keys(p); for (var i = 0; i < k.length; i++) { if (c == null || typeof c !== 'object') return null; c = c[k[i]]; } return c === undefined ? null : clone(c); }
  function setAt(p, v) {
    var k = keys(p); if (!k.length) { root = v || {}; return; }
    var c = root; for (var i = 0; i < k.length - 1; i++) { if (!c[k[i]] || typeof c[k[i]] !== 'object') c[k[i]] = {}; c = c[k[i]]; }
    if (v == null) delete c[k[k.length - 1]]; else c[k[k.length - 1]] = clone(v);
  }
  function notify(p) {
    var a = keys(p).join('/');
    subs.forEach(function (s) { if (s.closed) return; var b = keys(s.path).join('/'); if (a === b || a.indexOf(b + '/') === 0 || b.indexOf(a + '/') === 0 || !b) s.send(); });
  }
  function pathOf(url) { var m = String(url).match(/firebasedatabase\.app\/(.*?)\.json/); return m ? decodeURIComponent(m[1]) : null; }
  function lat() { return 30 + Math.random() * 60; }
  function fetch(url, o) {
    var p = pathOf(url); if (p == null) return realFetch(url, o);
    o = o || {}; var m = (o.method || 'GET').toUpperCase();
    return new Promise(function (res) {
      setTimeout(function () {
        var out = null;
        if (m === 'GET') out = getAt(p);
        else if (m === 'PUT') { out = JSON.parse(o.body); setAt(p, out); notify(p); }
        else if (m === 'PATCH') { out = JSON.parse(o.body); Object.keys(out).forEach(function (k) { setAt(p + '/' + k, out[k]); }); notify(p); }
        else if (m === 'DELETE') { setAt(p, null); notify(p); }
        res({ ok: true, status: 200, json: function () { return Promise.resolve(out); } });
      }, lat());
    });
  }
  function ES(url) {
    var ls = {}, s = { path: pathOf(url) || '', closed: false, pending: false };
    s.send = function () {
      if (s.pending) return; s.pending = true;
      setTimeout(function () { s.pending = false; if (s.closed) return; var e = { data: JSON.stringify({ path: '/', data: getAt(s.path) }) }; (ls.put || []).forEach(function (f) { f(e); }); }, lat());
    };
    subs.push(s);
    this.addEventListener = function (k, f) { (ls[k] = ls[k] || []).push(f); };
    this.close = function () { s.closed = true; };
    this.onerror = null;
    s.send();
  }
  function listen(p, cb) { var es = new ES('https://x.firebasedatabase.app/' + p + '.json'); es.addEventListener('put', function (e) { cb(JSON.parse(e.data).data); }); return es; }
  function put(p, v) { return fetch('https://x.firebasedatabase.app/' + p + '.json', { method: 'PUT', body: JSON.stringify(v) }); }
  window.FAKEFB = { fetch: fetch, EventSource: ES, getAt: getAt, setAt: setAt, notify: notify, listen: listen, put: put };
})();
