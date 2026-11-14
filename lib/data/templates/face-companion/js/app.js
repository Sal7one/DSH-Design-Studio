// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only: cycle the four moods the mockup draws, the way the firmware
// animates between them and saves the chosen mood to NVS.
(function () {
  var moods = [
    { id: 'calm', label: 'calm', caption: 'awake · 2 min' },
    { id: 'happy', label: 'happy', caption: 'tapped · happy' },
    { id: 'sleepy', label: 'sleepy', caption: '3 min idle' },
    { id: 'surprised', label: 'surprised', caption: 'alarm · 5 min' },
  ];
  var screen = document.querySelector('.screen');
  var chip = document.getElementById('mood');
  var caption = document.querySelector('.caption');
  if (!screen || !chip || !caption) return;
  var index = 0;
  chip.addEventListener('click', function () {
    index = (index + 1) % moods.length;
    var mood = moods[index];
    screen.setAttribute('data-mood', mood.id);
    chip.textContent = mood.label;
    caption.textContent = mood.caption;
  });
})();
