// Team dashboard sign-in glue (owner 2026-12-12: personal logins like CPR West Covina).
// On dashboard.cprsyndicate.com every page is behind middleware.js, the APIs are proxied at /api,
// and requests carry "Authorization: Bearer session" with the HttpOnly sign-in cookie: no passcode.
// Switch day 2026-12-13: team passcode off; the old github.io address forwards here.
(function () {
  var onVercel = !/github\.io$/.test(location.hostname);
  // Owner 2026-12-13: "no longer allow access without login". The old GitHub Pages copy
  // (cprsyndicate.github.io/cpr-syndicate-dshboard) sends everyone to the signed-in dashboard.
  if (!onVercel) {
    var p = location.pathname.replace(/^\/cpr-syndicate-dshboard/, '');
    var dest = 'https://dashboard.cprsyndicate.com' + (!p || p === '/' || p === '/index.html' ? '/dashboard.html' : p) + location.search + location.hash;
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(dest); } catch (e) { location.replace(dest); }
    return;
  }
  window.SYN_ON_VERCEL = onVercel;
  window.SYN_API = onVercel ? '' : 'https://cpr-syndicate-renewals.vercel.app';
  if (onVercel) { try { sessionStorage.setItem('board_pass', 'session'); } catch (e) {} }
  // A 401 on the new address means the sign-in ended (90 days, signed out, or removed): go sign in.
  window.synSignedOut = function () {
    var w = window.top || window;
    w.location.href = '/login.html?next=' + encodeURIComponent(w.location.pathname);
  };
})();
