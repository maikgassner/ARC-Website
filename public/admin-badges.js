// Admin sidebar: the last inbox counts of this database (kept by
// lib/admin.ts navBadges), painted before the first frame like the PROD /
// TEST label. Loaded right after the sidebar by Sidebar.astro. initAdmin
// refreshes them. Storage blocked: the counts come with the first refresh.
try {
  var c = JSON.parse(sessionStorage.getItem('arc-admin-badges-' + (document.documentElement.dataset.env === 'test' ? 'test' : 'prod')) || '{}');
  ['moderation', 'support'].forEach(function (id) {
    var n = Number(c[id]) || 0, b = document.querySelector('[data-nav-badge="' + id + '"]');
    if (b && n > 0) { b.textContent = n > 99 ? '99+' : String(n); b.hidden = false; }
  });
} catch (e) { /* storage blocked: the counts come with the first refresh */ }
