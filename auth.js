// Team dashboard sign-in glue (owner 2026-12-12: personal logins like CPR West Covina).
// On dashboard.cprsyndicate.com every page is behind middleware.js, the APIs are proxied at /api,
// and requests carry "Authorization: Bearer session" with the HttpOnly sign-in cookie: no passcode.
// On the old github.io address (until switch day) pages keep the team passcode and the direct API.
(function () {
  var onVercel = !/github\.io$/.test(location.hostname);
  window.SYN_ON_VERCEL = onVercel;
  window.SYN_API = onVercel ? '' : 'https://cpr-syndicate-renewals.vercel.app';
  if (onVercel) { try { sessionStorage.setItem('board_pass', 'session'); } catch (e) {} }
  // A 401 on the new address means the sign-in ended (90 days, signed out, or removed): go sign in.
  window.synSignedOut = function () {
    var w = window.top || window;
    w.location.href = '/login.html?next=' + encodeURIComponent(w.location.pathname);
  };
})();
