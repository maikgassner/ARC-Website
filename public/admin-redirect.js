// Old admin addresses forward to the new page (/admin/reports,
// /admin/event-import). data-to on the script tag is the target, data-hash
// an optional #part. ?demo (dev preview) carries over. The page's
// <meta http-equiv="refresh"> is the fallback without scripts.
(function () {
  var s = document.currentScript;
  if (!s || !s.dataset.to) return;
  location.replace(s.dataset.to + (/[?&]demo\b/.test(location.search) ? '?demo' : '') + (s.dataset.hash || ''));
})();
