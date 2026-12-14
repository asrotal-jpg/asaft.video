/* The rehearsal's control box over the TV: links for the phones, who signed up, and the start button. */
(function () {
  'use strict';
  var SITE = 'https://asaft.video/party/';
  var box = document.createElement('div');
  box.id = 'livePanel';
  box.style.cssText = 'position:fixed;top:12px;left:12px;z-index:9999;width:330px;max-height:calc(100vh - 24px);overflow:auto;background:#1A0F2EEE;color:#FFF4E0;' +
    'border:3px solid #FFE14A;border-radius:12px;padding:14px 16px;font:15px/1.45 system-ui,sans-serif;direction:rtl;box-shadow:0 6px 30px #000a';
  function link(u, t) { return '<div style="margin:8px 0"><b>' + t + '</b><br><a href="' + u + '" target="_blank" style="color:#7FE3FF;direction:ltr;display:inline-block;word-break:break-all">' + u + '</a>' +
    '<div class="qr" data-u="' + u + '" style="margin-top:6px"></div></div>'; }
  box.innerHTML = '<div style="font-weight:800;font-size:18px;color:#FFE14A">בדיקה חיה</div>' +
    '<div style="font-size:13px;color:#C9BFE8">שרת נפרד לבדיקה. שום דבר כאן לא נכנס לרשימת האורחים האמיתית.</div>' +
    '<div style="margin-top:10px"><b>1.</b> נרשמים מהטלפונים:</div>' +
    link(SITE + '?test&boss', 'הטלפון של אסף (שלט)') + link(SITE + '?test', 'אבא ושאר האורחים') +
    '<div><b>2.</b> נרשמו:</div><div id="lpReal" style="color:#FFE14A;margin:4px 0 8px">עוד אף אחד</div>' +
    '<div id="lpSec" style="font-size:13px;color:#C9BFE8;margin-bottom:8px"></div>' +
    '<div><b>3.</b> <span id="lpBots"></span></div>' +
    '<button id="lpGo" style="margin-top:12px;width:100%;padding:12px;font:800 17px system-ui;background:#FFE14A;color:#1A0F2E;border:0;border-radius:10px;cursor:pointer">להתחיל את הבדיקה</button>' +
    '<button id="lpReset" style="margin-top:8px;width:100%;padding:8px;font:600 13px system-ui;background:transparent;color:#C9BFE8;border:1px solid #6B5A9A;border-radius:8px;cursor:pointer">משחק חדש (ההרשמות נשארות)</button>' +
    '<div style="margin-top:8px;font-size:12px;color:#8E80B8">אחרי ההתחלה התיבה נעלמת. המשחק מתקדם מכפתור "הבא" בטלפון של אסף.</div>';
  document.body.appendChild(box);
  ['click', 'pointerdown', 'mousedown', 'keydown', 'touchstart'].forEach(function (e) { box.addEventListener(e, function (ev) { ev.stopPropagation(); }); });
  document.getElementById('lpBots').textContent = LIVE.bots.length + ' שחקנים מדומים מחכים: ' + LIVE.bots.map(function (b) { return b.name; }).join(', ');
  document.getElementById('lpSec').textContent = LIVE.hasReal ? 'הסודות שלכם כבר בפנים.' : 'בקרב הסודות כרגע רק הסודות המומצאים של השחקנים המדומים.';
  /* QR codes, so the phones can scan the links off the screen */
  var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  s.onload = function () { document.querySelectorAll('#livePanel .qr').forEach(function (el) { var q = qrcode(0, 'M'); q.addData(el.dataset.u); q.make(); el.innerHTML = q.createImgTag(4, 8); el.querySelector('img').style.background = '#fff'; }); };
  document.head.appendChild(s);
  LIVE.enroll();
  LIVE.db.listen('players', function (ps) {
    var real = Object.keys(ps || {}).filter(function (id) { return ps[id] && !ps[id].bot; });
    document.getElementById('lpReal').textContent = real.length ? real.map(function (id) { return ps[id].name + (ps[id].secrets ? ' ✓' : ''); }).join(', ') : 'עוד אף אחד';
  });
  document.getElementById('lpGo').addEventListener('click', function () { LIVE.start(); box.style.display = 'none'; });
  document.getElementById('lpReset').addEventListener('click', function () { LIVE.resetGame().then(function () { location.reload(); }); });
})();
