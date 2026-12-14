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
  window.SFDB = function (base) {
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
      listen: listen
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
