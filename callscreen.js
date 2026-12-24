// The Call Screen: what a rep has open during a call (owner 2026-12-22: "some sort of dashboard in the call with like helpful tools and references and things to say and how to respond to certain answers").
// Design 2 "Follow the call": Hello, Who, What, Help, End. This page saves nothing and sends nothing by itself. Every message goes out from the student card (studentline.js), which opens on the right.
// THIS REPO IS PUBLIC: no sentence, price or rule may ever stand in here, not even as an example. What to say and do comes from the server after sign-in: cpr-syndicate-renewals /api/onboard?cards=1, made from the rep manual.
// Addresses: #who  #what  #help/<card>  #end  and nothing = hello. ~card or ~guide/<page> behind it = the drawer is open. So Back works. No name and no booking ever stands in the address.
(() => {
const $ = (s, el = document) => el.querySelector(s), app = $('#app'), box = $('#drawer'), top = $('#top'), API = window.SYN_API || '', MIN = 60000, DAY = 864e5;
const NY = 'America/New_York', CT = 'America/Chicago', LA = 'America/Los_Angeles', framed = window.parent !== window;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), ic = (n, more = '') => `<i class="i i-${n} ${more}" aria-hidden="true"></i>`;
const curly = (t) => String(t ?? '').replace(/(^|[\s(])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/'/g, '\u2019'), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, up = (t) => t[0].toUpperCase() + t.slice(1);

const EIGHT = ['in', 'nobody', 'move', 'card', 'course', 'refund', 'price', 'person'], SOON = ['in', 'nobody'];   // the 8 big topics always stand in the same place, so the hand finds them. SOON: who has class about now most likely wants one of these
const GROUPS = { now: 'They are at the class now', booked: 'Before their class', after: 'After their class', money: 'Money', before: 'Not booked yet', other: 'Something else' };
const LINE = { bls: 60, heartsaver: 60, 'red-cross': 120 };                          // the courses with the 7 steps, and how many minutes a class takes
const MSG = { 'how to get in': 'entry', 'Zoom link': 'zoom', 'class details': 'details', 'online course': 'course', waiver: 'waiver', 'e-card': 'card' }, NAME = Object.fromEntries(Object.entries(MSG).map(([a, b]) => [b, a]));   // the buttons of the student card, as the cards name them
const ZONE = { atlanta: NY, 'broad-ripple': NY, columbus: NY, indianapolis: NY, manhattan: NY, 'north-philly': NY, philadelphia: NY, 'virginia-beach': NY, houston: CT, tempe: 'America/Phoenix', dtla: LA, 'long-beach': LA, pasadena: LA, 'san-francisco': LA, 'west-covina': LA };   // only until the server has told the time zone of a class. A city that is missing here gets no "Class starts in ..."
const zone = (b) => ZONE[b.lid] || (/^Rancho/.test(b.loc || '') ? LA : '');            // classes in Rancho come from other software and have no id of a place
const TABS = { Today: 'today', Calendar: 'schedule', Students: 'students', Leads: 'leads' };

// one call. t0 = its first tap, who = the student, b = the class, g = what the server says about this class, asked = when it was asked, card = the last topic, since = when a topic was opened, helped = a topic was opened for this student, away = the caller is in another city than the class
const blank = (t0 = 0) => ({ t0, who: null, b: null, g: null, err: '', asked: 0, card: '', since: {}, ticks: [], helped: false, away: false, city: '', room: null, q: '' });
let C = blank(), K = new Map(), F = null, CALL = null, ME = '', RX = null, TITLE = new Map(), ALL = null, byId = new Map(), allAt = 0, allErr = '', loading = null, BASE = '', ROWS = null, noRows = false, ahead = 0, LIST = [], shown = null, want = '', opener = '', drawn = 0, asks = 0, last = location.hash;
const GONE = new Map();                                                             // bookings that are not paid any more, says the server. The list of all students can be 15 minutes older than that
/** the one on the phone is not the student on the screen. After help was given this is the next call */
const drop = () => { C = blank(C.helped ? Date.now() : C.t0); };

// ---- the server ----
async function get(path, first) {                                                    // first = the page opens: not signed in goes to the sign-in page. Later nobody is thrown out in the middle of a call
  let r, d = null; try { r = await fetch(API + path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer session' } }); } catch { throw new Error('No answer. Check your internet.'); }
  if (r.status === 401) { if (first) { synSignedOut(); return new Promise(() => {}); } throw Object.assign(new Error('You are signed out. Load this page again and sign in.'), { out: true }); }
  d = await r.json().catch(() => null); if (!r.ok || !d || d.ok === false) throw Object.assign(new Error((d && d.reason) || 'This did not work. Try again in a minute.'), { code: r.status, gone: !!(d && d.gone) }); return d;
}
/** the calls of the student card */
async function lineCall(method, data) {
  const h = { authorization: 'Bearer session', 'content-type': 'application/json' }, read = method === 'GET'; let r;
  try { r = await fetch(`${API}/api/student${read ? `?${new URLSearchParams(data)}` : ''}`, read ? { headers: h, credentials: 'same-origin' } : { method, headers: h, credentials: 'same-origin', body: JSON.stringify(data) }); } catch { const old = $('#sent', box); if (!read && old) old.innerHTML = ''; throw new Error('No answer. Check the internet.'); }
  if (r.status === 401) throw new Error('Please sign in again.'); const d = await r.json().catch(() => { throw new Error('No clear answer from the server.'); }); if (!read && box.hidden) state(); return d;      // the card was closed while the message went out: the step must know it too
}
/** all students, the same list as in the tab Students. It stays in the memory of this page, never in the storage of the browser */
function people(fresh) {
  if (loading && !fresh) return loading; allErr = ''; if (fresh) GONE.clear();
  const run = get(`/api/customers${fresh ? '?fresh=1' : ''}`).then((d) => {
    ALL = d.customers || []; allAt = Date.now(); BASE = d.booking?.base || BASE; byId = new Map();
    for (const c of ALL) { c._q = [c.n, c.e, c.p, c.loc, ...(c.b || []).map((x) => `${x.c} ${x.loc} ${x.n || ''}`)].join(' ').toLowerCase(); for (const x of c.b || []) if (x.id) { byId.set(x.id, c); x.s = GONE.get(x.id) || x.s; } }
    if (C.who && C.b) { const c = byId.get(C.b.id) || ALL.find((x) => x.e === C.who.e); if (c) { C.who = c; C.b = c.b.find((x) => x.id === C.b.id) || C.b; if (C.g && C.g.cls.id === C.b.id) right(C.b, C.g.cls); } }   // the student on the screen: from now on with everything we know
  }).catch((e) => { allErr = e.message; if (e.out && !C.who && !C.card) synSignedOut(); }).finally(() => { if (loading === run) loading = null; list(); fill(); });
  loading = run; fill(); return run;
}
/** the list of the new Today page. While that page is not there, the times come from the students' list */
async function rows() {
  if (noRows) return; try { const d = await get('/api/today'); ROWS = d.rows || []; ahead = d.now ? d.now - Date.now() : 0; list(); fill(); } catch (e) { if (e.code === 404) noRows = true; }
}
/** what the server knows about the class on the screen: the 7 steps, which message can go out, the address */
async function state() {
  const c = C, id = c.b && c.b.id, n = ++asks; if (!isLine(c.b)) return; c.asked = Date.now(); let g = null, err = '';
  try { g = await get(`/api/student?booking=${encodeURIComponent(id)}`); } catch (e) { err = e.message; if (e.gone) GONE.set(id, /cancel/i.test(err) ? 'cancelled' : 'unpaid'); }
  const b = c.b; if (C !== c || !b || b.id !== id || n !== asks) return;              // the list of students may have come new meanwhile: the same booking, another object. n: somebody asked again, that answer is newer
  if (GONE.has(id)) { b.s = GONE.get(id); c.g = null; c.err = ''; } else if (g) { c.g = g; c.err = ''; right(b, g.cls); } else c.err = c.g ? '' : err; fill();
}
/** the day, the time and the place of a booking as the server has them now */
const right = (b, k) => { if (k.day && k.start) Object.assign(b, { d: k.day, t: fmt(k.start, k.tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), loc: k.place || b.loc }); };
const stale = () => !loading && (allErr || Date.now() - allAt > 15 * MIN);           // the list of students did not come, or it is old

// ---- time: the city of the class first, then the time where you are ----
const cut = new Map(), HM = { hour: 'numeric', minute: '2-digit' }, MD = { month: 'short', day: 'numeric' }, now = () => Date.now() + ahead;
const fmt = (ms, tz, o, lang = 'en-US') => { const k = lang + tz + JSON.stringify(o); if (!cut.has(k)) cut.set(k, new Intl.DateTimeFormat(lang, { ...(tz ? { timeZone: tz } : {}), ...o })); return cut.get(k).format(ms).replace(/[\u202f\u00a0]/g, ' '); };
const day = (ms, tz) => fmt(ms, tz, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA'), apart = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
/** the clock on the wall of a city -> the real moment */
const moment = (d, t, tz) => { const to = Date.parse(`${d}T${t}Z`); let x = to; for (let i = 0; i < 3; i++) x += to - Date.parse(`${day(x, tz)}T${fmt(x, tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}Z`); return x; };
const isLine = (b) => !!(b && b.id && b.s === 'paid' && b.d && LINE[b.cid]), lines = (c) => (c.b || []).filter(isLine).sort((x, y) => (y.d + y.t).localeCompare(x.d + x.t));
/** when a class starts and ends: from the server, from the list of today, else from the city. null = we do not know the time zone */
function span(b) {
  const g = C.g && C.g.cls.id === b.id ? C.g.cls : ROWS && ROWS.find((x) => x.id === b.id); if (g && g.start) return { s: g.start, e: g.end, tz: g.tz };
  const tz = zone(b); if (!tz || !b.d || !b.t) return null; const s = moment(b.d, b.t.slice(0, 5), tz); return { s, e: s + (LINE[b.cid] || 300) * MIN, tz };   // a course we do not know may take 5 hours
}
const hm = (t) => fmt(Date.parse(`2026-01-01T${t.slice(0, 5)}Z`), 'UTC', HM);
/** "Today, 1:40 PM". full: "Today, Tue, Dec 22, 1:40 PM (10:40 AM for you)", to read out */
function when(b, full) {
  const x = span(b), year = (ms, tz) => (fmt(ms, tz, { year: 'numeric' }) === fmt(now(), tz, { year: 'numeric' }) ? {} : { year: 'numeric' }), t = (w) => esc(w).replace(/ ([AP]M)/g, '\u00a0$1');
  const date = (ms, tz) => fmt(ms, tz, { ...(full ? { weekday: 'short' } : {}), ...MD, ...year(ms, tz) }); if (!x) return b.d ? `${date(Date.parse(b.d), 'UTC')}${b.t ? `, ${t(hm(b.t))}` : ''}` : '';
  const near = { 0: 'Today', 1: 'Tomorrow', '-1': 'Yesterday' }[apart(day(x.s, x.tz), day(now(), x.tz))], city = fmt(x.s, x.tz, HM), here = fmt(x.s, '', HM), off = day(x.s, '') !== day(x.s, x.tz);
  return `${full && near ? `${near}, ` : ''}${(!full && near) || date(x.s, x.tz)}, ${t(city)}${full && (here !== city || off) ? ` <span class="quiet nb">(${off ? `${fmt(x.s, '', MD)}, ` : ''}${t(here)} for you)</span>` : ''}`;
}
const step = (b, k) => { const x = C.g && C.g.cls.id === b.id ? C.g : ROWS && ROWS.find((r) => r.id === b.id), s = x && x.steps && x.steps.find((y) => y.k === k); return s ? !!s.on : null; };   // null = we do not know
/** the colored word of a class: [color, words] or null */
function tag(b) {
  const bad = { unpaid: ['a', 'Not paid'], cancelled: ['r', 'Cancelled'], refunded: ['r', 'Refunded'], moved: ['n', 'Moved to another class'] }[b.s]; if (bad) return bad;
  const x = b.s === 'paid' && span(b); if (!x) return null; const m = Math.round(Math.abs(x.s - now()) / MIN), far = m < 60 ? many(m || 1, 'minute') : many(Math.round(m / 60), 'hour');
  if (now() < x.s) return day(x.s, x.tz) !== day(now(), x.tz) && m > 90 ? null : [m <= 90 ? 'a' : 'n', `Class starts in ${far}`];
  if (now() < x.e) return step(b, 'class') ? ['g', 'In class now'] : ['a', `Class started ${far} ago`];
  return day(x.e, x.tz) === day(now(), x.tz) ? ['n', `Class is over${step(b, 'waiver') === false ? '. No waiver yet' : ''}`] : null;
}
const tagHtml = (b, cls = '') => { const t = tag(b); return t ? `<span class="tag ${t[0]} ${cls}">${t[1]}</span>` : ''; };

// ---- which class of a student: today's (of two the first one that is not over), the next one, the last one of the past 60 days. Else the newest booking, also one that is not paid ----
const here = (b) => day(now(), zone(b) || NY);
function near(c) {
  const a = lines(c), l = a[0], all = (c.b || []).filter((b) => b.d && b.s !== 'moved').sort((x, y) => y.d.localeCompare(x.d) || (y.s === 'paid') - (x.s === 'paid')), soon = (list) => { const n = list.filter((b) => b.d >= here(b)); return n[n.length - 1]; };
  const today = a.filter((b) => b.d === here(b)).reverse(); return today.find((b) => { const x = span(b); return !x || now() < x.e; }) || today.at(-1) || soon(a) || soon(all.filter((b) => b.s === 'paid')) || (l && apart(here(l), l.d) <= 60 ? l : null) || all[0] || (c.b || []).find((b) => b.d) || null;
}
/** other bookings the caller may mean: still to come, or for a later day than the one on the screen */
const others = () => { const b = C.b; return b ? (C.who.b || []).filter((x) => x !== b && !(x.id && x.id === b.id) && x.d && x.s !== 'moved' && (x.d >= here(x) || x.d > b.d)).sort((x, y) => x.d.localeCompare(y.d)) : []; };

// ---- the words of a card: names filled in, everything that is named can be tapped ----
const first = () => { const c = C.who; return C.g ? C.g.student.first : ((C.b && C.b.n) || (c && c.n) || '').trim().split(/\s+/)[0]; };
const FILL = { name: () => first() || '(name)', city: () => (C.b && C.b.loc) || '(city)', 'your name': () => ME || '(your name)' }, filled = (t) => t.replace(/\{(your name|name|city)\}/g, (_, k) => FILL[k]());
function patterns() {
  for (const c of K.values()) TITLE.set(curly(c.t), c.k); const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), names = [...TITLE.keys()].sort((a, b) => b.length - a.length).map(safe).join('|');
  RX = new RegExp(`\\{(?<fill>your name|name|city)\\}|(?<lead>\\b(?:[Cc]ard|[Uu]se) )(?<card>${names})|\\b(?<tab>${Object.keys(TABS).join('|')})\\b|\\b(?<page>[Cc]hapter \\d+|the guide)\\b|\\b(?:Send|Resend) (?:${Object.keys(MSG).join('|')})\\b`, 'g');
}
const link = (what, words) => `<button type="button" class="in" ${what}>${esc(words)}</button>`;
/** one sentence of the card x. The names in it become links, the names of the buttons are bold */
function rich(text, x) {
  const t = curly(text); let out = '', last = 0;
  for (const m of t.matchAll(RX)) {
    const w = m[0], g = m.groups; out += esc(t.slice(last, m.index)); last = m.index + w.length;
    out += g.fill ? `<b dir="auto">${esc(FILL[g.fill]())}</b>` : g.card ? esc(g.lead) + link(`data-help="${TITLE.get(g.card)}"`, g.card) : g.tab ? (framed ? link(`data-tab="${TABS[w]}"`, w) : esc(w)) : g.page ? link(`data-guide="${/\d/.test(w) ? `ch${w.match(/\d+/)[0].padStart(2, '0')}` : x.guide}"`, w) : `<b>${esc(w)}</b>`;
  }
  return out + esc(t.slice(last));
}
const lined = (text, x) => curly(text).replace(/([.?!]\u201d?) (?=[A-Z\u201c(])/g, '$1\u0001').split('\u0001').map((s) => `<span class="nb">${rich(s, x)}</span>`).join(' ');   // a line breaks between two sentences first

// ---- the buttons at the steps. One is gold: what helps most now. Never a message that just went out, never the way in on another day than the class (it has no codes then), and never "Mark as sent": first the card has to be out ----
const today = () => C.g.cls.day === day(now(), C.g.cls.tz);
function plan(x) {
  const seen = new Set(), at = x.do.map((t) => [...t.matchAll(new RegExp(`\\b(?:Send|Resend) (${Object.keys(MSG).join('|')})\\b`, 'g'))].map((m) => MSG[m[1]]).filter((k) => !seen.has(k) && seen.add(k)));
  const all = [...new Set([x.button, ...seen].filter(Boolean))], M = C.g && C.g.msgs, can = (k) => { const m = M[k]; return m && (m.fix || (m.ready && now() - (m.at || 0) > 10 * MIN && (k !== 'entry' || (m.first && today())))); };
  return { at, all, more: x.button && !seen.has(x.button) ? x.button : '', main: M ? all.find(can) || '' : all[0] || '' };
}
function sendBtn(k, main) {
  const c = main ? ' pri' : '', m = C.g && C.g.msgs[k]; if (!C.who) return main ? '<button type="button" class="btn pri" data-who>Pick the student first</button>' : '';
  if (!isLine(C.b) || C.err) return '';
  if (!m) return main ? '<button type="button" class="btn" disabled>Loading</button>' : '';           // first the server says what can go out
  if (m.mark) return `<button type="button" class="btn${c}" data-send>Mark as sent</button>`;
  if (m.fix) return `<button type="button" class="btn${c}" data-send>Add how to get in</button>`;
  if (!m.ready) return '';                                                          // the reason stands at the step
  return `<button type="button" class="btn${c}" data-send="${k}">${m.first ? 'Send' : 'Resend'} ${NAME[k]}</button>`;
}
/** under a step: why a message can't go out now, or when it went out the last time */
const lastOf = (ks) => {
  const M = isLine(C.b) && C.g && C.g.msgs, off = (m) => !m.ready && !m.mark, l = M ? ks.filter((k) => M[k] && (off(M[k]) || M[k].last)) : [], soon = M && ks.includes('entry') && M.entry.ready && !today();
  return l.map((k) => (off(M[k]) ? `<small>${ic('lock')}${esc(M[k].why.replace(/ below\./, '.'))}</small>` : `<small>${esc(l.length > 1 ? `${up(NAME[k])}: ${M[k].last}` : M[k].last)}</small>`)).join('') + (soon ? '<small>Class is not today, so this text has no codes.</small>' : '');
};

// ---- drawing ----
/** new words in one part of the page. The keyboard stays where it was, and nothing moves when nothing changed */
function set(sel, html) {
  const el = $(sel, app); if (!el || el.was === html) return; const a = document.activeElement, on = el.contains(a) && ['data-send', 'data-who', 'data-help', 'data-guide', 'data-card', 'data-tab', 'data-other', 'data-mid', 'data-fresh', 'data-load', 'data-city0'].find((n) => a.hasAttribute(n)), v = on && a.getAttribute(on);
  el.innerHTML = el.was = html; if (on) ([...el.querySelectorAll(`[${on}]`)].find((x) => x.getAttribute(on) === v) || (on === 'data-mid' ? null : el.querySelector('button')))?.focus({ preventScroll: true });      // a name that left the list: never jump to another student
}
const PARTS = ['Hello', 'Who', 'What', 'Help', 'End'];
function five(at) {
  const done = [at > 0, !!C.who, !!C.card, at === 4 && !!C.card, false];
  return `<nav class="five" aria-label="The five parts of a call"><ol>${PARTS.map((p, i) => `<li class="${i === at ? 'now' : done[i] ? 'done' : ''}"><button type="button" data-part="${i}"${i === at ? ' aria-current="step"' : ''}><i class="mk"></i>${p}${done[i] && i !== at ? '<span class="vh">, done</span>' : ''}</button></li>`).join('')}</ol></nav>`;
}
/** the student on the line: name, class, time, paid, how far away the class is */
function bar() {
  const c = C.who, b = C.b; if (!c) return ''; const name = (C.g && C.g.student.name) || (b && b.n) || c.n || c.e, more = others(), one = (x, i) => `<button type="button" class="in" data-other="${i}">${(x.n || c.n) !== name ? `${esc(x.n || c.n)}: ` : ''}${esc([x.c, x.loc].filter(Boolean).join(', '))}, ${when(x)}</button>${x.s === 'paid' ? '' : ` ${tagHtml(x)}`}`;
  return `<div class="vic"><div><p><b dir="auto">${esc(name)}</b>${b ? tagHtml(b) : ''}</p><p class="fx">${b ? `<span>${esc([b.c, b.loc].filter(Boolean).join(', '))}</span><span>${when(b, true)}</span>${b.s === 'paid' ? `<span class="paid">${ic('check')}Paid${b.amt ? ` $${(b.amt / 100).toLocaleString('en-US', { minimumFractionDigits: b.amt % 100 ? 2 : 0 })}` : ''}</span>` : ''}` : '<span class="quiet">No class with us yet</span>'}</p>${more.length ? `<p class="also"><span>Also:</span>${more.slice(0, 2).map((x, i) => `<span>${one(x, i)}</span>`).join('')}${more.length > 2 ? `<span class="quiet">and ${more.length - 2} more, in the student card</span>` : ''}</p>` : ''}</div><button type="button" class="btn" data-card>Student card</button></div>`;
}
/** the topics that fit this student now get a soft gold. Their place never changes */
function fits() {
  const b = C.b, x = b && b.s === 'paid' && span(b); if (!C.who || !b) return []; if (b.s === 'unpaid') return ['price']; if (b.s !== 'paid') return ['refund', 'move']; if (!x) return [];
  if (now() > x.e) return ['card']; if (now() > x.s - 90 * MIN) return step(b, 'class') ? ['nobody'] : SOON; return ['course', 'move'];
}
const topic = (k, soft) => `<button type="button" class="btn${soft ? ' soft' : ''}" data-help="${k}">${esc(curly(K.get(k).t))}</button>`;
function topics() {
  const fit = fits(), by = {}; for (const c of K.values()) (by[c.group] ||= []).push(c.k);
  return `<div class="eight">${EIGHT.filter((k) => K.has(k)).map((k) => topic(k, fit.includes(k))).join('')}</div>
    <div class="words"><label for="w">Something else? Type what they say</label><input class="field" id="w" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></div><div id="hits" role="status"></div>
    <button type="button" class="lnk" data-all aria-expanded="false">All ${K.size} topics${ic('down')}</button><div class="all" hidden>${Object.keys(by).map((g) => `<h3>${GROUPS[g] || GROUPS.other}</h3><div>${by[g].map((k) => topic(k)).join('')}</div>`).join('')}</div>`;
}
const card5 = (at, html, cls = '') => `${five(at)}<section class="card open ${cls}" style="--at:${at}">${html}</section>`;
const sayHello = () => (CALL && CALL.hello ? `<div class="hello"><span class="g">Say</span><p class="big">${lined(`"${CALL.hello}"`, {}).replace(/<\/?b\b[^>]*>/g, '')}</p>${CALL.first ? `<p class="at">${ic('building')}${esc(curly(CALL.first))}</p>` : ''}</div>` : '');
const closing = (own) => `<div class="end"><div><h2>Before you hang up</h2>${CALL && CALL.end ? `<ul>${CALL.end.map((t, i) => `<li><label><input type="checkbox" data-tick="${i}"${C.ticks[i] ? ' checked' : ''}><span>${esc(curly(t))}</span></label></li>`).join('')}</ul>` : ''}</div><button type="button" class="btn${own ? ' pri' : ''}" data-end>End the call</button></div>`;
const VIEW = {
  '': () => card5(0, sayHello() + whoBox()) + below(),
  who: () => card5(1, whoBox()) + below(),
  what: () => card5(2, `<div id="bar"></div><div><p class="need" id="need"></p><h2>What do they want?</h2>${topics()}</div>`),
  help: (k) => { const x = K.get(k); return `${card5(3, `<div id="bar"></div><div><div class="head"><h2>${esc(curly(x.t))}</h2><button type="button" class="btn" data-others aria-expanded="false" aria-controls="others">Other topics${ic('down')}</button></div><div id="others" hidden></div><div id="addr"></div><ol class="path" id="path"></ol><p class="never">${ic('x')}<span>${lined(x.never, x)}</span></p><button type="button" class="lnk" data-guide="${esc(x.guide)}">Read the guide</button></div><div id="hand"></div>`, 'help')}<section class="next">${closing(false)}</section>`; },
  end: () => card5(4, `<div id="bar"></div>${closing(true)}`),
};
const whoBox = () => `<div class="who"><h2><label for="q">Who is calling?</label></h2>${C.card && !C.who ? `<p class="then">Pick the student. Then \u201c${esc(curly(K.get(C.card).t))}\u201d opens again.</p>` : ''}<form class="find" role="search"><input class="field" id="q" type="search" placeholder="Name, phone or email" value="${esc(C.q)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="btn pri">Find</button></form><div id="list"></div></div>`;
const below = () => `<section class="next"><h2>What do they want?</h2><p class="quiet">Not a student yet? Tap what they ask.</p>${topics()}</section>`;

/** the parts that change by themselves: the clock, the answer of the server, a message that went out */
function fill() {
  const x = shown && shown.a === 'help' && K.get(shown.k); set('#bar', bar()); set('#need', C.g ? C.g.need.filter((t) => !(/^Class /.test((tag(C.b) || [])[1]) && /^Class (starts|started|is over)\b/.test(t))).map((t) => `<span class="nb">${esc(t)}</span>`).join(' ') : ''); set('#list', listHtml()); if (!x) return;
  const p = plan(x), btns = (ks) => ks.map((k) => sendBtn(k, k === p.main)).join(''), why = C.who && p.all.length ? (C.err ? C.err : !isLine(C.b) ? (C.b && C.b.s === 'paid' ? 'Messages for this class do not go out from here. Ask a manager.' : 'No paid class with us, so there is nothing to send.') : '') : '';
  set('#path', `<li class="speak"><span class="g">Say</span><p class="big">${lined(x.say, x)}</p></li>${x.ask ? `<li class="ask"><span class="g">Ask</span><p>${lined(x.ask, x)}</p></li>` : ''}${x.do.map((t, i) => `<li><span class="g">${i + 1}</span><div><p>${lined(t, x)}</p>${lastOf(p.at[i])}</div>${btns(p.at[i])}${/booking link/.test(t) && BASE ? '<button type="button" class="btn" data-copy>Copy the booking link</button>' : ''}</li>`).join('')}${p.more && (sendBtn(p.more, true) || lastOf([p.more])) ? `<li><span class="g">${ic('mail')}</span><div>${sendBtn(p.more, true) ? '<p>Once that is clear, send it.</p>' : ''}${lastOf([p.more])}</div>${sendBtn(p.more, p.main === p.more)}</li>` : ''}${why ? `<li><span class="g">${ic('mail')}</span><p class="quiet">${esc(why)}</p></li>` : ''}`);
  const L = CALL && CALL.late, late = L && L.cards.includes(x.k) && C.since[x.k] && Date.now() - C.since[x.k] > L.min * MIN;
  set('#hand', `<p class="hand${late ? ' late' : ''}">${ic('clock')}<span><b>${late ? esc(curly(L.t)) : 'Hand it over'}</b><span>${lined(x.hand, x)}</span></span></p>`); set('#addr', x.k === red() ? address() : street(x));
}
const red = () => (F && F.always.card) || 'danger';
const full = (r) => r && (r.moved || !r.place ? r.auto : r.place);
/** an address to read out loud: "suite 350-42", "3rd floor" and "OH 43235" are never torn apart at the end of a line */
const line1 = (a) => String(a).split(/((?:(?:suite|ste\.?|unit) ?)?# ?[\w-]+|(?:suite|ste\.?|unit) [\w-]+|\d+(?:st|nd|rd|th) floor|\b[A-Z]{2} \d{5}\b|\b\d+-\w+)/i).map((x, i) => (i % 2 ? `<span class="nw">${esc(x)}</span>` : esc(x))).join('');
/** one quiet line with the address of the class, where the words of the card need it */
const street = (x) => { const a = isLine(C.b) && C.g && now() < C.g.cls.end && (x.group === 'now' || /\baddress\b/i.test([x.say, x.ask, x.never, ...x.do].join(' ').replace(/email address/gi, ''))) && full(C.g.room); return a ? `<p class="adr">${ic('building')}<span>${line1(a)}</span></p>` : ''; };
/** for the emergency call: our full address, big, to read out. It says whose class that is, because the caller can be somebody else. Then, or without a student: by city */
function address() {
  const own = isLine(C.b) && !C.away, a = full(own ? C.g && C.g.room : C.room), where = own ? `Our address in ${C.b.loc}, the class of ${(C.g && C.g.student.name) || C.b.n || C.who.n || C.who.e}` : `Our address in ${C.city}`, other = '<button type="button" class="lnk" data-city0>Another city</button>';
  if (a) return `<div class="addr"><p tabindex="-1">${esc(where)}</p><p class="big">${line1(a)}</p>${other}</div>`;
  if (own && !C.g && !C.err) return `<div class="addr"><p>${esc(where)}</p><p class="big">Loading</p>${other}</div>`; const l = cities();
  return `<div class="addr"><label for="city">Which city are they in? Then our address stands here.</label><select class="field" id="city"><option value="">${ALL ? 'Pick the city' : loading ? 'The cities are loading' : 'The cities did not load'}</option>${l.map(([n]) => `<option${n === C.city ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>${C.err || C.roomErr ? `<p class="bad">${esc(C.err || C.roomErr)}</p>` : ''}${link('data-guide="ch05"', 'All addresses')}</div>`;
}
/** every city with a class from 60 days ago on, with one booking there: over it the server gives the address of the room */
const cities = () => { const m = new Map(), from = day(now() - 60 * DAY, NY); for (const c of ALL || []) for (const b of c.b || []) if (isLine(b) && b.d >= from && (!m.has(b.loc) || m.get(b.loc).d < b.d)) m.set(b.loc, b); return [...m].sort((a, b) => a[0].localeCompare(b[0])); };

// ---- who is calling ----
/** the 3 students who most likely call now: about to start and not in the room yet, then in class since a few minutes, then over without a waiver, then the next one */
function likely() {
  const t = now(); let L = null;
  if (ROWS) L = ROWS.filter((r) => r.start).map((r) => ({ c: byId.get(r.id) || { n: r.name, e: r.email || '', p: '', loc: r.place, b: [{ id: r.id, d: r.d, t: r.t || '', c: r.course, loc: r.place, cid: r.cid, s: 'paid' }] }, id: r.id, s: r.start, e: r.end }));
  else if (ALL) { L = []; const a = day(t - DAY, NY), z = day(t + DAY, NY); for (const c of ALL) for (const b of c.b || []) if (b.d >= a && b.d <= z && isLine(b)) { const x = span(b); if (x && day(x.s, x.tz) === day(t, x.tz)) L.push({ c, id: b.id, s: x.s, e: x.e }); } }
  if (!L) return null; for (const x of L) { x.b = x.c.b.find((b) => b.id === x.id); x.here = step(x.b, 'class'); }
  const close = L.filter((x) => x.s - t <= 90 * MIN && t - x.s <= 30 * MIN).sort((a, b) => !!a.here - !!b.here || Math.abs(a.s - t) - Math.abs(b.s - t)), over = L.filter((x) => t > x.e && step(x.b, 'waiver') !== true).sort((a, b) => b.e - a.e), next = L.filter((x) => x.s > t).sort((a, b) => a.s - b.s);
  return [...new Set([...close, ...over.slice(0, 1), ...next, ...over])].slice(0, 3);
}
/** the same rules as the search in the tab Students: any part of name, email, phone, city or course. Who has class soon stands first */
function search(q) {
  const t = q.toLowerCase().trim(), w = t.split(/\s+/), num = t.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''), tel = num.length >= 4 && !/[a-z@]/.test(t), today = day(now(), NY);
  const hit = ALL.filter((c) => (tel ? String(c.p || '').replace(/\D/g, '').includes(num) : w.every((x) => c._q.includes(x)))).flatMap((c) => { const own = tel ? [] : (c.b || []).filter((x) => { const h = `${x.n || c.n || ''} ${x.c} ${x.loc || ''}`.toLowerCase(); return w.every((y) => h.includes(y)); }), a = near(c), m = own.length ? near({ b: own }) : a, name = (b) => (b && b.n) || c.n || ''; return (name(m) === name(a) ? [m] : [m, a]).map((b) => { const n = b && b.d ? apart(b.d, today) : 9999; return { c, b, v: (n < 0 ? .5 - n : n) + (tel || w.every((x) => ` ${name(b).toLowerCase()}`.includes(` ${x}`)) ? 0 : 2000) }; }); });      // two people with one email: the one who was typed, and also who has the next class (it can be the same person, written in another way)
  return hit.sort((a, b) => a.v - b.v);
}
const busy = (t) => `<p class="quiet wait">${t}</p>`;
function listHtml() {
  if (!$('#list', app)) return ''; const q = C.q.trim(), go = q.length >= 3 || (C.find && q.length > 1); let l, head, foot = ''; LIST = [];
  if (!ALL && !ROWS && loading) return busy('Loading the students'); if (go && !ALL) return loading ? busy('Loading the students') : `<p class="bad">${esc(allErr)}</p><button type="button" class="btn" data-load>Try again</button>`;
  if (go) {
    l = search(q); head = l.length ? `${many(l.length, 'student')} found` : 'Nobody found';
    if (!l.length) return `<p class="none"><b>Nobody found.</b> Try the phone number or the email.</p>${allErr ? `<p class="bad">The newest bookings did not load. ${esc(allErr)}</p>` : ''}<p class="quiet">Booked in the last 15 minutes? <button type="button" class="lnk" data-fresh${loading ? ' disabled' : ''}>${loading ? 'Looking again. This takes about 10 seconds' : 'Look again'}</button></p>`;
    if (l.length > 8) foot = `<p class="quiet">${l.length - 8} more. Type more letters.</p>`; l = l.slice(0, 8);
  } else { l = likely(); if (!l || !l.length) return l || !loading ? (allErr && !ALL ? `<p class="bad">The students did not load. ${esc(allErr)}</p><button type="button" class="btn" data-load>Try again</button>` : '') : busy('Loading the students'); head = 'Most likely calling'; }
  LIST = l; const twice = (x) => l.some((y) => y !== x && (y.c.n || '').toLowerCase() === (x.c.n || '').toLowerCase());
  return `<p class="quiet" role="status">${head}</p><ul>${l.map((x, i) => `<li><button type="button" class="man" data-man="${i}" data-mid="${esc((x.b && x.b.id) || x.c.e)}"><b dir="auto">${esc((x.b && x.b.n) || x.c.n || x.c.e)}</b><span class="quiet">${x.b ? esc([x.b.c, x.b.loc].filter(Boolean).join(', ')) : 'No class with us yet'}${x.b && x.b.n && x.c.n && x.b.n !== x.c.n ? `<br>Same email: ${esc(x.c.n)}` : go && twice(x) ? `<br>${esc(x.c.e)}` : ''}</span><span class="s">${x.b ? `${go ? `<span class="wh">${when(x.b)}</span>` : ''}${tagHtml(x.b)}` : ''}</span>${ic('right')}</button></li>`).join('')}</ul>${foot}`;
}
const list = () => set('#list', listHtml());
function pick({ c, b }) {
  if (C.who && (C.helped || C.who.e !== c.e)) drop();
  const again = C.card && !C.who ? `help/${C.card}` : 'what'; Object.assign(C, { who: c, b: b || near(c), g: null, err: '', q: '', find: false, away: false, city: '', room: null, roomErr: '' }); state(); go(again);
}

// ---- the drawer on the right: the student card, or a page of the guide ----
const head = (t) => `<div class="dhead"><span class="kicker">${t}</span><button type="button" class="btn" data-shut>${ic('x')}Close</button></div>`;
function student() {
  const c = C.who, own = lines(c), l = C.b && !own.some((x) => x.id === C.b.id) ? [] : own, rest = (c.b || []).filter((b) => !l.includes(b)), at = Math.max(0, l.findIndex((x) => x.id === C.b?.id)), send = want; want = ''; box.className = 'drawer'; box.setAttribute('aria-label', 'Student card');
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  box.innerHTML = `${head('Student card')}<h2>${esc(c.n || c.e)}</h2>${l.length ? '<div id="lineBox"></div>' : ''}<dl class="facts">${row('Email', esc(c.e) || 'Not on file')}${row('Phone', c.p ? `<a href="tel:${esc(String(c.p).replace(/[^\d+]/g, ''))}">${esc(c.p)}</a>` : 'Not on file')}${rest.map((b) => row(when(b), `${esc([b.c, b.loc].filter(Boolean).join(', '))} ${b.s === 'paid' ? '<span class="tag g">Paid</span>' : tagHtml(b)}`)).join('') || (l.length ? '' : row('Classes', 'None with us yet'))}</dl><div id="sent"></div>${framed && c.e ? '<button type="button" class="btn" data-full>Open in Students</button>' : ''}`;
  if (!l.length) SynLine.close(); else SynLine.open($('#lineBox', box), { list: l.map((x) => { const w = when(x).replace(/&nbsp;|\u00a0/g, ' '), who = x.n && x.n !== c.n ? `${x.n}: ` : ''; return { id: x.id, d: x.d, t: x.t || '', who, course: x.c, place: x.loc, when: w, label: who + [x.c, x.loc, w].filter(Boolean).join(', ') }; }), i: at, name: c.n || '', send }, lineCall, (sent, g) => {
    const at = SynLine.now(), b = at && l.find((x) => x.id === at.id); if (b && b.id !== C.b.id) Object.assign(C, { b, g: null, err: '', away: false }); if (g) { asks++; C.g = g; fill(); }      // another class picked in the card: the call is about that one now
    const h = $('#sent', box); if (h) h.innerHTML = !g || !sent ? '' : !sent.length ? '<h3>History</h3><p class="quiet">Nothing sent by hand yet.</p>' : `<h3>History</h3><ul>${sent.map((x) => `<li>${esc(x.t)}${x.copied || x.ok !== false ? '' : ', not sure it went out'}<small>${esc(`${{ 0: 'Today', '-1': 'Yesterday' }[apart(day(x.at, ''), day(Date.now(), ''))] || fmt(x.at, '', MD)}, ${fmt(x.at, '', HM)}`)}, by ${esc(x.by)}, ${esc(x.how)}</small></li>`).join('')}</ul>`;
  });
}
const pages = new Map();
async function guide(k) {
  box.className = 'drawer guide'; box.setAttribute('aria-label', 'Guide'); const mine = () => !box.hidden && at().y === k; let d = pages.get(k);
  if (!d) {
    box.innerHTML = `${head('Guide')}<div class="loading">Loading</div>`;
    try { d = await get(`/api/onboard?page=${encodeURIComponent(k)}&help=1`).catch((e) => { if (e.code === 404) return get(`/api/onboard?page=${encodeURIComponent(k)}`); throw e; }); pages.set(k, d); } catch (e) { if (mine()) { box.innerHTML = `${head('Guide')}<h2>This did not work</h2><p>${esc(e.message)}</p><button type="button" class="btn pri" data-again>Try again</button>`; box.focus(); } return; }
    if (!mine()) return;
  }
  box.innerHTML = `${head('Guide')}<h2>${esc(d.t)}</h2><div class="txt">${d.html}</div>`; box.scrollTop = 0; box.focus({ preventScroll: true });
  SynLesson.dress($('.txt', box), (t) => SynLine.toast(t), (a, p) => { a.href = `#${base()}~guide/${p}`; }); const r = C.b && cityRow(C.b.loc); if (r) { r.classList.add('here'); box.scrollTop = r.offsetTop - 90; }
}
/** "Philadelphia - North Philly" -> its row in the list of places. Two rows of one city: the second part decides */
function cityRow(loc) {
  const t = String(loc || '').toLowerCase(), l = [...box.querySelectorAll('.txt .rows .r')].map((r) => { const k = r.querySelector('.k'); return { r, c: k?.querySelector('b')?.textContent.trim().toLowerCase(), p: (k?.textContent.split(',')[1] || '').trim().toLowerCase() }; }).filter((x) => x.c && t.startsWith(x.c));
  return l.length === 1 ? l[0].r : l.find((x) => x.p && t.includes(x.p))?.r;
}
function drawer(x, y) {
  const open = (x === 'card' && C.who) || (x === 'guide' && y), was = !box.hidden; if (!was && !open) return;
  SynLine.close(); SynLesson.close(); box.hidden = $('#scrim').hidden = !open; app.inert = !!open; document.documentElement.classList.toggle('held', !!open); drawn = performance.now();   // on a phone Close lies right over a part of the line
  if (!open) { box.innerHTML = ''; if (opener) ($(opener, app) || app.querySelector('h2'))?.focus({ preventScroll: true }); opener = ''; state(); return; }
  if (x === 'card') { student(); box.scrollTop = 0; box.focus({ preventScroll: true }); } else guide(y);
}
/** What was typed into the way in is not thrown away without a question: Close, Esc, a tap beside it, the red line, Back */
const sure = () => !SynLine.unsaved() || confirm('The new way in is not saved. Close anyway?');
function shut() { if (!sure()) return; history.replaceState(null, '', `#${base()}`); route(); }

// ---- where to ----
/** somebody types in the dashboard around this page: leave the cursor there */
const typing = () => { try { return framed && !!parent.document.activeElement?.closest('input,textarea,select'); } catch { return false; } };
function at() { let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address: hello */ } const [v, d = ''] = h.split('~'), [a, k = ''] = v.split('/'), [x, y = ''] = d.split('/'); return { a, k, x, y }; }
const base = () => (shown && shown.a ? `${shown.a}${shown.k ? `/${shown.k}` : ''}` : ''), go = (h) => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
function route() {
  if (!K.size) return; const p = at(); let a = Object.hasOwn(VIEW, p.a) ? p.a : ''; last = location.hash; if (a === 'help' && !K.has(p.k)) a = ''; if (a === 'what' && !C.who) a = 'who'; const k = a === 'help' ? p.k : '';
  if (!shown || shown.a !== a || shown.k !== k || shown.c !== C) {
    if (a === 'help') { C.card = k; if (C.who) C.helped = true; C.since[k] ||= Date.now(); }
    if (a) SynLine.calm(); if (!p.x) app.inert = false;                              // the next call begins: the old one can't come back by a wrong tap
    shown = { a, k, c: C }; app.innerHTML = VIEW[a](k); drawn = performance.now(); fill(); window.scrollTo(0, 0); if (Date.now() - C.asked > 5000) state(); const q = $('#q', app), h = a === 'help' || a === 'what' ? $('.card h2', app) : $('h2', app);
    const f = q && matchMedia('(pointer:fine)').matches ? q : h; if (f === h && h) h.tabIndex = -1; if (f && !typing()) f.focus({ preventScroll: true });
    if ((q || k === red()) && stale()) people();
  }
  drawer(p.x, p.y);
}
function back() { const a = shown.a; go(a === 'end' ? (C.card ? `help/${C.card}` : C.who ? 'what' : '') : a === 'help' ? (C.who ? 'what' : '') : a === 'what' ? 'who' : ''); }
/** the call is over: nothing of it stays. Hello means the same, because nobody says hello twice in one call */
function finish(next) { const old = C, was = base(); C = blank(next ? Date.now() : 0); go(''); SynLine.toast(next ? 'New call. The last student is closed.' : 'Call ended.', () => { C = old; go(was); }); people(); rows(); }
const early = () => shown && (shown.a === '' || shown.a === 'who');                  // nobody has said yet who is on the phone

// ---- taps ----
function tap(e) {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, has = (n) => d[n] !== undefined;
  if (has('part')) return [() => (C.who || C.card ? finish(true) : go('')), () => go('who'), () => go(C.who ? 'what' : 'who'), () => (C.card ? go(`help/${C.card}`) : SynLine.toast('First tap what they want.')), () => go('end')][d.part]();
  if (has('help')) { if (C.who && early()) drop(); return go(`help/${d.help}`); } if (has('other')) { Object.assign(C, { b: others()[d.other], g: null, err: '', away: false }); fill(); return state(); } if (has('man')) return pick(LIST[d.man]); if (has('who')) return go('who'); if (has('end')) return finish();
  if (has('send') || has('card')) { want = d.send || ''; opener = has('card') ? '[data-card]' : `[data-send="${d.send}"]`; return go(`${base()}~card`); }
  if (has('guide')) { opener = `[data-guide="${d.guide}"]`; return go(`${base()}~guide/${d.guide}`); }
  if (has('tab')) return window.parent.postMessage({ type: 'open-tab', view: d.tab }, location.origin); if (has('load')) { rows(); return people(); } if (has('fresh')) return people(true);
  if (has('copy')) return SynLesson.copy(BASE).then((ok) => SynLine.toast(ok ? 'Copied. Paste it into your text.' : BASE));
  if (has('others')) { const o = $('#others'), open = o.hidden; if (!o.innerHTML) o.innerHTML = topics(); o.hidden = !open; b.setAttribute('aria-expanded', open); return; }
  if (has('all')) { const l = b.nextElementSibling; l.hidden = !l.hidden; b.setAttribute('aria-expanded', !l.hidden); return; }
  if (has('city0')) { Object.assign(C, { away: true, room: null, roomErr: '', city: '' }); fill(); $('#city')?.focus(); }
}
/** the second of two quick taps would hit what nobody has seen yet: a topic, a circle of the student card. The red line always works */
const quick = (e) => { if (performance.now() - drawn < 350) { e.preventDefault(); e.stopPropagation(); } }; for (const el of [app, box, $('#scrim')]) el.addEventListener('click', quick, true);
app.addEventListener('click', tap);
app.addEventListener('submit', (e) => { e.preventDefault(); C.find = true; list(); if (C.q.trim().length < 2) return; $('#list .man')?.focus(); });   // Enter goes to the first name. It never opens a student by itself
app.addEventListener('input', (e) => {
  const t = e.target; if (t.id === 'q') { C.q = t.value; C.find = false; list(); }
  if (t.id === 'w') { const v = t.value.trim(), r = v ? F.guess(v) : []; $('#hits', app).innerHTML = v ? `<p class="quiet">${r.found ? (r.guess ? 'Maybe this' : 'This fits best') : 'Nothing fits. Look here'}</p><div>${r.map((x, i) => topic(x.k, r.found && !r.guess && !i)).join('')}</div>` : ''; }
  if (t.dataset.tick !== undefined) C.ticks[t.dataset.tick] = t.checked;
});
app.addEventListener('change', async (e) => {
  if (e.target.id !== 'city') return; const c = C, n = c.city = e.target.value, b = cities().find((x) => x[0] === n)?.[1]; Object.assign(c, { room: null, roomErr: '', away: true }); if (!b) return;
  try { const g = await get(`/api/student?booking=${encodeURIComponent(b.id)}`); if (C === c && c.city === n) c.room = g.room; } catch { if (C === c && c.city === n) c.roomErr = 'The address did not load. It stands in the guide:'; } if (C !== c || c.city !== n) return; fill(); $('.addr>p', app)?.focus();
});
box.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.shut !== undefined) return shut(); if (d.again !== undefined && !$('#lineBox', box)) return guide(at().y);
  if (d.full !== undefined) { const x = C.b || {}; window.parent.postMessage({ type: 'open-card', email: C.who.e, d: x.d || '', t: x.t || '', c: x.c || '', l: x.loc || '' }, location.origin); }
});
$('#scrim').onclick = (e) => { if (!e.defaultPrevented) shut(); };   // the scrim itself is the target: here stopping is not enough
$('#red').onclick = () => {
  if (!K.size) { history.replaceState(null, '', `#help/${red()}`); $('.sorry button', app)?.click(); return; }      // the topics are not here yet: this card opens as soon as they are
  if (!box.hidden) { if (!sure()) return; SynLine.close(); opener = ''; } if (C.who && early()) drop(); go(`help/${red()}`);
};
document.addEventListener('keydown', (e) => {
  const t = e.target, typing = t.matches && t.matches('input:not([type=checkbox]),textarea,select'); if (SynLesson.open() || !shown) return;
  if (e.key === 'Escape') { if (!box.hidden) return shut(); if (typing && t.value) { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); return e.preventDefault(); } return back(); }
  if (e.key === '/' && !typing && box.hidden && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); const o = $('#others', app); if (o && o.hidden) $('[data-others]', app).click(); const i = $('#q', app) || $('#w', app); if (i) i.focus(); else go('who'); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (t.id === 'q' || t.matches?.('.man'))) { const l = [...app.querySelectorAll('.man')], i = l.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1); if (!l.length) return; e.preventDefault(); (i < 0 ? $('#q', app) : l[Math.min(i, l.length - 1)]).focus(); }
  if (e.key === 'Enter' && t.id === 'w') $('#hits .soft', app)?.click();
});
for (const n of ['pointerdown', 'keydown']) document.addEventListener(n, () => { if (!C.t0) C.t0 = Date.now(); }, true);   // the clock of the call starts with the first tap
window.addEventListener('hashchange', () => { if (!box.hidden && at().x !== 'card' && !sure()) { history.pushState(null, '', `#${base()}~card`); last = location.hash; return; } route(); });
// A closed drawer leaves a step behind that looks the same as the one before it. Back goes over it
window.addEventListener('popstate', () => { const same = location.hash === last; last = location.hash; if (same && box.hidden && shown) history.back(); });
new ResizeObserver(() => document.documentElement.style.setProperty('--top', `${top.offsetHeight}px`)).observe(top);

// ---- it keeps itself fresh, but only while somebody can see it ----
const seen = () => !document.hidden && app.getClientRects().length > 0; let beat = 0, was = true;
setInterval(() => {
  const s = C.t0 ? Math.max(0, Math.floor((Date.now() - C.t0) / 1000)) : 0, el = $('#clock'); el.hidden = !C.t0; if (C.t0) el.innerHTML = `${ic('clock')}<span class="vh">This call: </span>${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  const on = seen(); if (on && !was && shown) { fill(); if (box.hidden) state(); if ($('#list', app)) { rows(); if (stale()) people(); } } was = on;      // back from another tab: the class may have moved there
  if (++beat % 15 || !shown || !on) return; fill(); if (stale() && $(beat % 60 ? '#city' : '#list,#city', app)) people(); if (beat % 60) return; if (box.hidden) state(); if ($('#list', app)) rows();      // the list must not get old while the page waits for a call
}, 1000);

async function start() {
  try {
    const [d, me] = await Promise.all([get('/api/onboard?cards=1', true), get('/api/auth?a=me', true).catch(() => null)]); for (const c of d.cards) K.set(c.k, c); F = SynFind.make(d.cards, d.rules); CALL = d.call || null; ME = me && me.name && !me.name.includes('@') ? me.name.split(/\s+/)[0] : ''; patterns();
  } catch (e) { K.clear(); app.innerHTML = `<section class="card open sorry"><div><h2>This did not work</h2><p>${esc(e.message)}</p><button type="button" class="btn pri">Try again</button></div></section>`; $('button', app).onclick = (x) => { x.stopPropagation(); app.innerHTML = '<div class="loading">Loading</div>'; start(); }; return; }
  $('#red span').innerHTML = lined(F.always.line, {}); route();
}
people(); rows(); start();
})();
