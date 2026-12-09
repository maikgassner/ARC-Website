// Admin pages: paint the stored database (PROD / TEST) before the first
// frame, so the label never flashes the wrong one. Loaded in <head> as a
// blocking script by AdminShell (a file, not inline: the admin CSP allows
// no inline scripts). Storage blocked: initAdmin falls back to PROD.
try { if (localStorage.getItem('arc-admin-env') === 'test') document.documentElement.dataset.env = 'test'; } catch (e) { /* storage blocked: PROD */ }
