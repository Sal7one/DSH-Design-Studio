// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only: the centre button swaps play/pause glyphs and pauses the
// disc spin, the way a player would. No audio, no position tracking.
(function () {
  var button = document.getElementById('play');
  var disc = document.querySelector('.disc');
  var use = button && button.querySelector('use');
  if (!button || !disc || !use) return;
  var playing = true;
  button.addEventListener('click', function () {
    playing = !playing;
    use.setAttribute('href', '../sprites/icons.svg#' + (playing ? 'pause' : 'play'));
    disc.style.animationPlayState = playing ? 'running' : 'paused';
    button.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  });
})();
