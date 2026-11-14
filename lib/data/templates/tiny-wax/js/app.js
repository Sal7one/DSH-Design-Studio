// ===== DEMO DATA ONLY — no fetches, no real endpoints =====
// Presentation only. The motion marker in the Studio reads these animations; a
// real device drives them from live sensor readings.
(function () {
  // Declared cycles, kept in one place so the brief and the code agree.
  var cycles = [{"name":"spin","ms":1818},{"name":"levels","ms":3000}];
  if (typeof window !== "undefined") window.__dsMotion = cycles;
})();
