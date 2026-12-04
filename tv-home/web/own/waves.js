(function (root) {
  "use strict";

  var SOUND = "waves";
  var VOLUME = 0.3;
  var PLAY_FOR = 10 * 60 * 1000;
  var FADE_FOR = 8;
  var WINDOW_FROM = 5;
  var WINDOW_TO = 10;
  var OPEN_KEYS = { Enter: true, " ": true };
  var OPEN_CODES = { 13: true, 23: true, 66: true };
  var KEY_PREFIX = "couchtv.waves.";

  var playing = false;
  var confirmed = false;
  var endTimer = null;

  function dayKey(now) { return KEY_PREFIX + root.CouchDay.ymdOf(now); }

  function playedToday(now) {
    try { return root.localStorage.getItem(dayKey(now)) === "1"; } catch (e) { return false; }
  }

  function markPlayed(now) {
    try { root.localStorage.setItem(dayKey(now), "1"); } catch (e) {}
  }

  function inWindow(now) { return now.getHours() >= WINDOW_FROM && now.getHours() < WINDOW_TO; }

  function soundscape() { return root.Soundscape || null; }

  function stopNow() {
    playing = false;
    if (endTimer) clearTimeout(endTimer);
    endTimer = null;
    var S = soundscape();
    if (S && S.current() === SOUND) S.stop();
  }

  function fadeOut() {
    var S = soundscape();
    if (!playing) return;
    playing = false;
    if (S) S.fade(0, FADE_FOR);
    endTimer = setTimeout(function () {
      var again = soundscape();
      if (again && again.current() === SOUND) again.stop();
      endTimer = null;
    }, (FADE_FOR + 1) * 1000);
  }

  function startWaves() {
    var S = soundscape();
    if (!S) return false;
    S.play(SOUND, VOLUME);
    playing = true;
    endTimer = setTimeout(fadeOut, PLAY_FOR);
    return true;
  }

  function onFirstKey() {
    root.removeEventListener("keydown", onFirstKey, true);
    confirmed = true;
    if (playing) {
      var S = soundscape();
      if (S) S.play(SOUND, VOLUME);
    }
  }

  function onKey(e) {
    if (!confirmed) return;
    if (!playing) return;
    if (OPEN_KEYS[e.key] || OPEN_CODES[e.keyCode]) stopNow();
  }

  function check() {
    var now = new Date();
    if (!inWindow(now) || playedToday(now) || playing) return false;
    if (!startWaves()) return false;
    markPlayed(now);
    return true;
  }

  function wireOtherAudio() {
    var S = soundscape();
    if (!S || S.__wavesWired) return;
    var play = S.play;
    S.play = function (type) {
      if (playing && type !== SOUND) stopNow();
      return play.apply(this, arguments);
    };
    S.__wavesWired = true;
  }

  root.addEventListener("keydown", onKey, true);
  root.addEventListener("keydown", onFirstKey, true);
  wireOtherAudio();

  root.CouchWaves = { check: check, stop: stopNow, isPlaying: function () { return playing; } };
})(typeof window !== "undefined" ? window : this);
