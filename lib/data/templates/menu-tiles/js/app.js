// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only: clicking a tile marks it selected, the way a menu highlights
// the row you are about to open. No settings change, no persistence.
(function () {
  var tiles = Array.prototype.slice.call(document.querySelectorAll('.tile'));
  tiles.forEach(function (tile) {
    tile.addEventListener('click', function () {
      tiles.forEach(function (other) {
        other.classList.toggle('on', other === tile);
      });
    });
  });
})();
