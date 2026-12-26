// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only: the unit pill switches the temperature between °C and °F so
// the template shows both label lengths on the panel. A real device reads the
// sensor once per second and never converts on tap.
(function () {
  var screen = document.querySelector('.screen');
  var pill = document.getElementById('unit');
  var temp = document.getElementById('temp');
  if (!screen || !pill || !temp) return;
  var celsius = true;
  pill.addEventListener('click', function () {
    celsius = !celsius;
    screen.setAttribute('data-unit', celsius ? 'c' : 'f');
    temp.textContent = celsius ? '24.6' : '76.3';
    pill.textContent = celsius ? '°C' : '°F';
  });
})();
