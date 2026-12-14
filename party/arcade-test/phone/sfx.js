/* SECRET FIGHTER · sound on the phone: the title music while signing up (never during the party itself,
   when the TV plays), chiptune effects made in code, and a mute button that the phone remembers. */
(function () {
  'use strict';
  /* iPhone: play through the ring/silent switch, like a video would */
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  var KEY = 'sf2_mute';
  var muted = false; try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var AC = null, master = null, music = null, musicOK = true, wanted = false, resume = false;

  function ctx() {
    try {
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
      }
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; }
    return AC;
  }
  function tone(f, dur, type, vol, f2, delay) {
    if (muted) return; var c = ctx(); if (!c) return;
    var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function run(notes, step, type, vol) { notes.forEach(function (f, i) { tone(f, step * 1.5, type, vol, 0, i * step); }); }
  var A = {
    tap: function () { tone(880, 0.05, 'square', 0.06); },
    select: function () { tone(660, 0.05, 'square', 0.07); tone(990, 0.09, 'square', 0.07, 0, 0.05); },
    coin: function () { tone(988, 0.07, 'square', 0.08); tone(1319, 0.18, 'square', 0.08, 0, 0.07); },
    power: function () { run([392, 523, 659, 784, 1047], 0.07, 'square', 0.08); },
    win: function () { run([523, 659, 784, 1047], 0.1, 'square', 0.09); tone(1319, 0.4, 'square', 0.09, 0, 0.42); },
    lose: function () { run([392, 330, 262, 196], 0.16, 'triangle', 0.16); },
    buzz: function () { tone(110, 0.45, 'sawtooth', 0.09); },
    alert: function () { tone(330, 0.09, 'square', 0.07); tone(247, 0.15, 'square', 0.07, 0, 0.09); }
  };

  /* the title track, routed through the same mixer so it sits under the effects on every phone */
  function track() {
    if (music) return music;
    music = new Audio('music.mp3'); music.loop = true; music.preload = 'auto';
    var c = ctx();
    try {
      if (!c) throw 0;
      var src = c.createMediaElementSource(music), g = c.createGain();
      g.gain.value = 0.42; src.connect(g); g.connect(c.destination);
    } catch (e) { music.volume = 0.35; }
    return music;
  }
  /* phones allow sound only after the first touch: try right away (some browsers allow it),
     then on every kind of first touch until the music is really playing */
  var EVTS = ['pointerup', 'touchend', 'click', 'keydown'];
  function unhook() { EVTS.forEach(function (e) { document.removeEventListener(e, onGesture, true); }); }
  function playMusic() {
    if (!musicOK || muted || !wanted) return;
    var c = ctx(), p = track().play();
    if (p && p.then) p.then(function () { if (!c || c.state === 'running') unhook(); }).catch(function () {});
  }
  function stopMusic() { if (music) music.pause(); }
  function onGesture(e) {
    if (e && e.target && e.target.closest && e.target.closest('.mute')) return;
    ctx(); wanted = true; playMusic();
  }
  EVTS.forEach(function (e) { document.addEventListener(e, onGesture, true); });
  try { var c0 = ctx(); if (c0 && c0.state === 'running') { wanted = true; playMusic(); } } catch (e) {}
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (music && !music.paused) { music.pause(); resume = true; } }
    else if (resume) { resume = false; playMusic(); }
  });
  /* a small click on every button */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.btn, .choice, .nm');
    if (b && !b.disabled) A.tap();
  }, true);

  /* mute */
  var ON = '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges" aria-hidden="true"><path fill="#FFF4E0" d="M1 6h3l4-3h1v10H8l-4-3H1z"/><path fill="#FFE14A" d="M11 6h1v4h-1zM13 4h1v1h1v6h-1v1h-1z"/></svg>';
  var OFF = '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges" aria-hidden="true"><path fill="#FFF4E0" d="M1 6h3l4-3h1v10H8l-4-3H1z"/><path fill="#FF4F66" d="M10 5h2v1h1V5h2v2h-1v1h-1v1h1v1h1v2h-2v-1h-1v1h-2v-2h1V9h1V8h-1V7h-1z"/></svg>';
  var btn = document.createElement('button');
  btn.className = 'mute'; btn.type = 'button';
  function draw() { btn.innerHTML = muted ? OFF : ON; btn.setAttribute('aria-label', muted ? 'להפעיל סאונד' : 'להשתיק'); }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (x) {}
    if (muted) stopMusic(); else { wanted = true; playMusic(); A.tap(); }
    draw();
  });
  draw();
  document.body.appendChild(btn);

  window.SFAUDIO = Object.assign(A, {
    allowMusic: function (ok) { musicOK = !!ok; if (!ok) stopMusic(); else playMusic(); },
    muted: function () { return muted; },
    playing: function () { return !!music && !music.paused && (!AC || AC.state === 'running'); }
  });
})();
