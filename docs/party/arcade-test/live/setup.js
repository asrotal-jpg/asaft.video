/* Before the TV loads: point it at the /test corner, and give it the rehearsal's secrets (or the bots' own). */
(function () {
  'use strict';
  /* iPhone: let sound play even with the ring/silent switch on */
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  window.SF_CONFIG = Object.assign({}, window.SF_CONFIG || {}, { db: LIVE.base });
  var B = LIVE.bots.map(function (b) { return b.id; });
  var T = ['פעם נרדמתי בקולנוע והתעוררתי בהקרנה הבאה', 'אני יודע/ת לדקלם את כל הפרק הראשון של הארי פוטר', 'ישנתי לילה שלם בשדה תעופה בטעות',
    'נבחרתי למלכת/מלך הנשף בכיתה ו', 'הייתי ניצב/ת בפרסומת של חומוס', 'אכלתי פעם 40 פלאפל בשבוע אחד', 'נתקעתי במעלית עם שר', 'אני מפחד/ת מברווזים',
    'ניצחתי בתחרות ריקוד במלון באילת', 'כתבתי שיר שהגיע לרדיו', 'יש לי קעקוע שאף אחד לא ראה', 'הכרתי את בן/בת הזוג בתור לקופת חולים'];
  var MIX = ['פעם טסתי לאילת רק בשביל שווארמה, ובאותו יום גם נפלתי לבריכה עם הבגדים',
    'אני אוסף/ת מגנטים של מקררים, ופעם התקשרתי בטעות לבוס בשלוש בלילה',
    'למדתי לנגן בחליל צד ביוטיוב, ופעם נכנסתי לאוטו של מישהו אחר',
    'הייתי בטלוויזיה בתוכנית בישול, ופעם שכחתי את הדרכון בשדה',
    'יש לי אחות תאומה שאף אחד לא פגש, ופעם ניצחתי בטורניר שחמט'];
  function defaults() {
    var r1 = [], r2 = [], r3 = [];
    B.forEach(function (id, i) { r1.push({ id: 'b1_' + i, text: T[i % T.length], owner: id }); });
    MIX.forEach(function (t, i) { if (B.length > 3) r2.push({ id: 'b2_' + i, text: t, owners: [B[i % B.length], B[(i + 3) % B.length]], src: ['bm' + i + 'a', 'bm' + i + 'b'] }); });
    for (var i = 0; i < 3 && i < B.length; i++) r3.push({ id: 'b3_' + i, text: T[(B.length + i) % T.length], owner: B[(i + 2) % B.length] });
    return { r1: r1, r2: r2, r3: r3, couples: [] };
  }
  var c = null; try { c = JSON.parse(localStorage.getItem('sft_content') || 'null'); } catch (e) {}
  window.SF_CONTENT = c && c.r1 && c.r1.length ? c : defaults();
  window.LIVE.hasReal = !!(c && c.real);
  window.LIVE.defaults = defaults;
})();
