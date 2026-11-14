// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only: the greeting toggles Arabic (RTL) and English (LTR) so the
// template shows both layouts on the same panel. A real device reads the clock
// from the RTC and the language from NVS; this mockup never ticks.
(function () {
  var greeting = document.getElementById('greeting');
  var date = document.getElementById('date');
  var lang = document.getElementById('lang');
  if (!greeting || !date || !lang) return;
  var rtl = true;
  lang.setAttribute('aria-pressed', 'true');
  lang.addEventListener('click', function () {
    rtl = !rtl;
    if (rtl) {
      greeting.textContent = 'صباح الخير';
      greeting.lang = 'ar';
      greeting.dir = 'rtl';
      date.textContent = 'Friday · 14 November';
      lang.textContent = 'العربية';
    } else {
      greeting.textContent = 'Good morning';
      greeting.lang = 'en';
      greeting.dir = 'ltr';
      date.textContent = 'Friday · 14 November';
      lang.textContent = 'English';
    }
  });
})();
