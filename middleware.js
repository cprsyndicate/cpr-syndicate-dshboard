// CPR Syndicate team dashboard: every page needs a signed-in session (owner 2026-12-12, same as
// CPR West Covina). Vercel Routing Middleware (Edge): checks only that the syn_sess cookie is signed
// with SESSION_SECRET and not expired (cpr-syndicate-renewals lib/auth.js makes it); the APIs also
// check storage, so a removed person loses data access within a minute. Not signed in: /login.html.
// The sign-in page, its script and /api/* (proxied to cpr-syndicate-renewals, which checks for
// itself) are not matched here.
export const config = {
  matcher: [
    '/', '/index.html', '/dashboard.html', '/students.html', '/schedule.html', '/board.html', '/jobs.html',
    '/atlas.html', '/disputes.html', '/sop.html', '/analytics.html', '/instructors.html', '/team.html', '/outreach.html', '/ads.html',
    '/landingpages.html', '/onboarding.html', '/course-links.html', '/callscreen.html',
  ],
};

const enc = new TextEncoder();
function b64u(buf) {
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function signedIn(value, secret) {
  const m = /^([A-Za-z0-9_-]{40,60})\.(\d{9,11})\.([A-Za-z0-9_-]{40,50})$/.exec(value || '');
  if (!m || !secret || secret.length < 32) return false;
  if (Number(m[2]) * 1000 <= Date.now()) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = b64u(await crypto.subtle.sign('HMAC', key, enc.encode(`${m[1]}.${m[2]}`)));
  if (want.length !== m[3].length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const part = (request.headers.get('cookie') || '').split(';').map((s) => s.trim()).find((s) => s.startsWith('syn_sess='));
  let value = '';
  try { value = part ? decodeURIComponent(part.slice('syn_sess='.length)) : ''; } catch (e) { value = ''; }
  if (await signedIn(value, process.env.SESSION_SECRET)) return undefined; // carry on to the page
  const next = url.pathname === '/' ? '/dashboard.html' : url.pathname;
  return Response.redirect(new URL(`/login.html?next=${encodeURIComponent(next)}`, url), 307);
}
