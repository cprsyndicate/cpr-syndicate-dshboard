/* The list of today: one line per student, in the order the classes really start (owner 2026-12-23, design 1 "Journey lines").
   The server decides what a row says (cpr-syndicate-renewals: api/today.js, lib/today.js). This file draws it, keeps it fresh and sends the taps on the circles. students.html?view=today uses it:
     TodayList.start(el, { ask, save, open, more, old, seen, card, out })
        ask(booking)      GET /api/today, '' = everybody, else one student -> the answer with its status      save(data)   POST /api/student -> the answer
        open(row, send)   opens the student card at this class. send = the message whose box is open then     card()   is a student card open      out()   not signed in any more
        more(day)         the students of Rancho Cucamonga on this day, from the customer list. null = that list could not be loaded
        old()             the old box "Today's classes", for when there is no list
        seen(rows)        the rows of today, for the number tiles. null = there is no list
     TodayList.look()   ask now      TodayList.fill()   the customer list is here      TodayList.again(id, busy)   a student card was closed. busy = something was still going out
     TodayList.room(place)   the way in of this place was saved on a card: everybody who has class there is read anew
   It stays calm: words, circles and buttons change in their place. Rows come, go and move only with the look once a minute, and only while nobody points at them.
   It says nothing that may not be true any more: without an answer for 3 minutes the words and the yellow buttons go away until the next one. */
window.TodayList = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MIN = 60000, HM = { hour: 'numeric', minute: '2-digit' }, OFF = 'The steps could not be loaded. Trying again in a minute.', SOON = 'No answer just now. Trying again.', LATER = 'No answer just now. Trying again in a minute.', LA = 'America/Los_Angeles';
  const CLOCKS = [['New York', 'America/New_York'], ['Houston', 'America/Chicago'], ['Tempe', 'America/Phoenix'], ['Los Angeles', LA]];
  const FILTERS = [['all', 'All', () => true], ['you', 'Needs you', (r) => !!r.level, 'Nobody needs you right now.'], ['live', 'Class now', (r) => r.part === 'now', 'No class is running now.'], ['done', 'Done', (r) => r.done, 'Nobody is done yet.']];
  let S = null, shy;
  /** The small note of the card. It comes up over the lowest row: in its first moment it takes no taps, so a finger that is on its way to a button there does not press Undo. */
  function note(...a) { if (!window.SynLine) return; SynLine.toast(...a); const e = document.getElementById('slToast'); e.style.pointerEvents = 'none'; clearTimeout(shy); shy = setTimeout(() => { e.style.pointerEvents = ''; }, 400); }

  // ---- time: the city of the class first, then the time where you are ----
  const cut = new Map(), fmt = (ms, tz, o, lang = 'en-US') => { const k = lang + tz + JSON.stringify(o); if (!cut.has(k)) cut.set(k, new Intl.DateTimeFormat(lang, { ...(tz ? { timeZone: tz } : {}), ...o })); return cut.get(k).format(ms).replace(/[\u202f\u00a0]/g, ' '); };
  const day = (ms, tz) => fmt(ms, tz, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA'), now = () => Date.now() + S.ahead;   // ahead: the clock of the server against the clock of this computer
  /** The clock on the wall of a city -> the real moment. A class without a time stands at the end of the day. */
  const moment = (d, t, tz) => { const want = Date.parse(`${d}T${t || '23:59'}Z`); let x = want; for (let i = 0; i < 3; i++) x += want - Date.parse(`${day(x, tz)}T${fmt(x, tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}Z`); return x; };
  function when(r) {
    const d = day(r.start, r.tz), mine = day(r.start, ''), n = Math.round((Date.parse(d) - Date.parse(day(now(), r.tz))) / 864e5), city = fmt(r.start, r.tz, HM), here = fmt(r.start, '', HM), short = { month: 'short', day: 'numeric' };
    const other = !n ? '' : n === -1 ? 'Yesterday' : n === 1 ? 'Tomorrow' : fmt(r.start, r.tz, { weekday: 'short', ...short });
    return `${other ? `<i>${other}</i>` : ''}<b>${r.t ? city : 'Today'}</b><span>${esc(r.place)}</span>${!r.t || (here === city && mine === d) ? '' : `<span>${mine === d ? '' : `${fmt(r.start, '', short)}, `}${`${here} for you`.replace(/ /g, '\u00a0')}</span>`}`;
  }

  // ---- drawing ----
  const whole = (r) => r.done && r.steps.every((s) => s.on || s.k === 'way');         // the e-card is out and no step is open. Directions does not count after the class
  /** No answer for minutes, the computer slept for example: what a row said may not be true any more, and nobody may send something because of it. The circles stay, without the red. */
  const aged = (r) => (!S.stale || !r.line || r.done || now() - r.seen < 3 * MIN ? r : { ...r, level: '', go: null, say: '', steps: r.steps.map((s) => (s.state === 'late' ? { ...s, state: '' } : s)) });
  function step(r, s) {
    const said = s.on ? 'done' : 'not done', name = `<span class="n">${esc(s.label).replace(/^(.{5,}) /, '$1 <br>')}</span>`;   // "Online course" and "Skills check" may stand in two lines, "In class" never
    return `<li class="${s.state}${(S.busy.get(r.id) || []).includes(s.tap) ? ' wait' : ''}">${s.tap ? `<button type="button" class="c" data-tap="${esc(s.tap)}" aria-label="${esc(s.label)}, ${said}"${s.wait && !s.on ? ' aria-disabled="true"' : ''}>${name}</button>` : `<span class="c">${name}<span class="tl-vh">, ${said}</span></span>`}</li>`;
  }
  function row(x) {
    const r = aged(x), name = esc(r.name), up = r.go && r.go.k === 'course' && window.Certs ? Certs.waits(r.id) : '', go = up ? { t: 'Look at it' } : r.go, say = up || r.say, word = S.opening === r.id ? 'Opening' : go ? go.t : 'Open', n = r.steps.length;   // up = a file of this student waits in the box above (certs.js): nobody asks for what is here already
    return `<li class="tl-row ${r.level}${whole(r) ? ' fin' : ''}${n ? '' : ' bare'}" data-id="${esc(r.id)}"><div class="tl-t">${when(r)}</div><div class="tl-who"><button type="button" data-go="" data-open="${esc(r.email)}" data-d="${esc(r.d)}" data-t="${esc(r.t)}" aria-label="Open ${name}">${name}</button><span>${esc(r.course)}</span></div>`
      + `<ol class="tl-line" role="list"${n ? ` aria-label="${r.steps.filter((s) => s.on).length} of ${n} steps done"` : ' hidden'}>${r.steps.map((s) => step(r, s)).join('')}</ol><p class="tl-say">${say ? `<span>${esc(say).replace(/\. (?=\S)/g, '.</span> <span>')}</span>` : ''}</p>`   // a line breaks between two sentences, not in the middle of one
      + `<div class="tl-b"><button type="button" class="btn${go ? ' pri' : ''}" ${up ? 'data-up=""' : go && go.mark ? 'data-mark=""' : `data-go="${esc(go ? go.k : '')}"`} aria-label="${esc(word)}${go ? ',' : ''} ${name}">${esc(word)}</button></div></li>`;
  }
  const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
  /** Makes the old piece look like the new one but keeps it, so the keyboard, the pointer and the open card still find it. */
  function same(a, b) {
    if (a.nodeName !== b.nodeName) return a.replaceWith(b); if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
    for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) a.removeAttribute(x.name); for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    const p = [...a.childNodes], q = [...b.childNodes]; q.forEach((n, i) => (p[i] ? same(p[i], n) : a.appendChild(n))); p.slice(q.length).forEach((n) => n.remove());
  }
  const put = (li, r) => { const html = row(r); if (li.was !== html) { li.was = html; same(li, make(html)); } return li; }, words = (e, t) => { if (e && e.textContent !== t) e.textContent = t; }, hide = (e, x) => { if (e.hidden !== x) e.hidden = x; };
  const $ = (q) => S.el.querySelector(q), rows = () => [...S.el.querySelectorAll('.tl-row')], draw = (id) => { const li = rows().find((x) => x.dataset.id === id), r = S.rows.get(id); if (li && r) put(li, r); };
  const frame = () => { S.was = ''; S.el.innerHTML = `<section class="tlist" aria-labelledby="tlTitle"><p class="tl-miss" role="status" hidden>Students of Rancho Cucamonga could not be loaded. Press Refresh to try again.</p><div class="tl-h"><div><h2 id="tlTitle">Today's students</h2><p class="tl-clock">${CLOCKS.map(([c]) => `<span>${c} <i></i></span>`).join(', ')}</p></div>
    <div class="tl-f" role="group" aria-label="Show">${FILTERS.map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${k === S.filter}">${t} <i></i></button>`).join('')}</div></div>
    <p class="tl-red" hidden></p><div class="tl-pin"><span class="tl-sign"></span></div>
    <div class="tl-key">${[['done', 'Done'], ['now', 'Now'], ['late', 'Urgent'], ['', 'Later']].map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}<span>Tap a circle when a step is done.</span></div>
    <ul class="tl-list">${'<li class="tl-soon" aria-hidden="true"><i></i><i></i><i></i><i></i></li>'.repeat(5)}</ul><div class="tl-old" hidden><p><span></span> <button type="button" class="btn sm" data-old=""></button></p><ul class="tl-list"></ul></div><span class="tl-vh" role="status">Loading the students</span></section>`; };

  const here = (r) => r && !r.gone, today = () => [...S.ids.map((id) => S.rows.get(id)), ...S.more].filter(here).sort((x, y) => x.start - y.start), before = () => S.old.map((id) => S.rows.get(id)).filter(here).sort((x, y) => x.start - y.start), fits = (r) => FILTERS.find((f) => f[0] === S.filter)[2](r);
  /** The clocks and the line "Now" go on every minute. The line is not shown while it stands at a wrong place, because the rows may not move just then. */
  function minute() {
    const t = now(), e = $('.tl-now'), next = e && e.nextElementSibling && S.rows.get(e.nextElementSibling.dataset.id); $('.tl-clock').querySelectorAll('i').forEach((x, i) => words(x, fmt(t, CLOCKS[i][1], HM)));
    if (e) { words(e.firstChild, `Now, ${fmt(t, '', HM)}`); e.classList.toggle('off', !!next && next.start < t - 70000); }
  }
  function numbers() {
    const all = today(), n = before().filter((r) => !r.done).length, b = $('[data-old]'); for (const [k, , f] of FILTERS) { const x = $(`[data-f="${k}"]`); words(x.querySelector('i'), String(all.filter(f).length)); x.setAttribute('aria-pressed', String(k === S.filter)); }
    words($('.tl-old p span'), `${n} student${n === 1 ? '' : 's'} from the last 3 days ${n === 1 ? 'is' : 'are'} not finished`); words(b, `${S.open ? 'Hide' : 'Show'} them`); b.setAttribute('aria-expanded', String(S.open)); S.how.seen(all);
  }
  /** Who is urgent, in one line at the top: a tap goes to the row. calm = the rows may move. Else the line keeps its room, also when nobody is red any more. */
  function urgent(calm) {
    const p = $('.tl-red'), high = p.offsetHeight, a = S.stale ? [] : today().filter((r) => r.level === 'late'), html = a.length ? `<b>${a.length} urgent:</b> ${a.slice(0, 3).map((r) => `<button type="button" data-red="${esc(r.id)}" aria-label="Go to ${esc(r.name)}">${esc(r.name)}</button>`).join(' ')}${a.length > 3 ? ` and ${a.length - 3} more` : ''}` : '';
    if (html || (calm && !S.stale)) hide(p, !html); if (p.was !== html) { p.was = html; const q = make(`<p class="tl-red">${html}</p>`); q.hidden = p.hidden; same(p, q); }
    p.style.minHeight = calm && !S.stale ? '' : `${high}px`;
  }
  /** Somebody points at the rows or below them, scrolls, has a finger on the screen, stands in the rows with the keyboard, or has a card open: no row may come, go or move.
      A mouse that did not move for 10 minutes has no hand on it: a page that is always open must not stand still. And who closed a card with Escape and took the mouse again does not stand in the rows any more. */
  const under = (e) => S.mouse !== null && S.mouse >= e.getBoundingClientRect().top, onList = () => under($('.tl-list')), rolling = () => Date.now() - S.finger < 10000 || Date.now() - S.rolled < 1000;
  const held = (e = $('.tl-list'), at = $('.tl-list :focus-visible,.tl-old :focus-visible')) => rolling() || S.how.card() || (Date.now() - S.moved < 10 * MIN && under(e)) || (S.typed > S.moved && Date.now() - S.typed < 10 * MIN && !!at);
  /** The rows that fit the filter, by time. Between what has started and what comes stands the line "Now". */
  function arrange() {
    const t = now(), have = new Map(rows().map((li) => [li.dataset.id, li])), node = (r) => put(have.get(r.id) || make('<li></li>'), r), all = today(), show = all.filter(fits), next = show.findIndex((r) => r.start > t), list = show.map(node), old = before(), at = document.activeElement;
    const lay = (ul, x) => { const keep = new Set(x); for (const li of [...ul.children]) if (!keep.has(li)) li.remove(); x.forEach((li, i) => { if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null); }); };
    if (next >= 0) list.splice(next, 0, $('.tl-now') || make('<li class="tl-now"><span></span></li>'));
    lay($('.tl-list'), list.length ? list : [make(`<li class="tl-none">${all.length ? FILTERS.find((f) => f[0] === S.filter)[3] : 'No classes today.'}</li>`)]); lay($('.tl-old .tl-list'), S.open ? old.map(node) : []); hide($('.tl-old'), !old.length); $('.tlist').classList.toggle('nobody', !all.length);
    if (at !== document.activeElement && at.isConnected) at.focus({ preventScroll: true });   // a button that was moved keeps the keyboard
    urgent(true);
  }
  /** Goes to the row of one student, also when the filter hides it or the row could not come in yet. */
  function show(id) {
    const find = () => rows().find((x) => x.dataset.id === id); if (!find()) { if (!fits(S.rows.get(id))) S.filter = 'all'; arrange(); numbers(); minute(); }
    const li = find(); if (!li) return; const b = li.getBoundingClientRect(); if (b.top < 80 || b.bottom > innerHeight - 90) li.scrollIntoView({ block: 'center', behavior: 'instant' }); li.querySelector('button').focus({ preventScroll: true });
  }
  /** Draws, and what you look at stays where it is: the row under the pointer, or the first whole row on the screen when you are further down. Without a pointer, when a row on the screen leaves: the one below it. */
  function still(work) {
    const box = (li) => li.getBoundingClientRect(), all = new Map(rows().map((li) => [li, box(li)])), seen = (b) => b.bottom > 0 && b.top < innerHeight, on = [...all].filter(([, b]) => seen(b)), first = (f) => on.findIndex(f), mouse = onList(), at = first(([, b]) => b.bottom > S.mouse);
    let i = mouse ? (at < 0 ? on.length - 1 : at) : box($('.tl-list')).top < 0 ? Math.max(0, first(([, b]) => b.top >= 0)) : -1;
    work(); const left = mouse ? -1 : first(([li]) => !li.isConnected); if (left >= 0) i = left;
    const hit = i < 0 ? null : [...on.slice(i), ...on.slice(0, i).reverse()].find(([li]) => li.isConnected), d = hit ? box(hit[0]).top - hit[1].top : 0; if (Math.abs(d) > 1) window.scrollBy(0, d); S.drew = Date.now();
    const went = rows().filter((li) => { const b = box(li), was = all.get(li); return seen(b) && (!was || Math.abs(was.top - b.top) > 30); }); if (went.length) { S.deaf = went; S.until = Date.now() + 500; }   // these rows are new, or stand at another place now: a finger that is on its way there means somebody else
  }
  /** One row changed: only that row, the line of the urgent ones and the numbers are drawn. */
  function redraw(id) { if (S.mode !== 'ok') return; still(() => { draw(id); urgent(); }); numbers(); }
  /** Shows what we know now. first = there was no list on the screen before */
  function paint(first) {
    if (S.mode === 'off') { const html = `<div class="tl-off"><p role="status">${OFF}</p>${S.how.old()}</div>`; if (S.was !== html) S.el.innerHTML = S.was = html; return S.how.seen(null); }
    if (S.mode === 'wait') return; S.due = !first && rolling(); if (S.due) return; const d = day(now(), LA), other = d !== S.day; S.day = d;                  // the page moves under a finger: a second later. A new day: everybody of yesterday goes
    still(() => { for (const li of rows()) put(li, S.rows.get(li.dataset.id)); hide($('.tl-miss'), !S.short); if (first || other || !held()) arrange(); else urgent(); });
    const on = new Set(rows().map((li) => li.dataset.id)), n = today().filter((r) => fits(r) && !on.has(r.id)).length, sign = S.fails || (n ? `Show ${n} new student${n === 1 ? '' : 's'}` : '');   // the pointer rests on the list: nobody may be overlooked
    if ($('.tl-sign').textContent !== sign) $('.tl-sign').innerHTML = n && !S.fails ? `<button type="button" data-new="">${sign}</button>` : sign; numbers(); minute();
  }

  // ---- talking to the server ----
  function more() { const x = S.how.more(day(now(), LA)); S.short = !x; S.more = (x || []).filter((r) => !S.ids.includes(r.id)).map((r) => ({ ...r, tz: LA, start: moment(r.d, r.t, LA), steps: [], part: '', level: '', go: null, done: false, seen: 0, say: 'Rancho Cucamonga has its own booking system.' })); for (const r of S.more) S.rows.set(r.id, r); }
  async function look() {
    const s = S, run = s.run = (s.run || 0) + 1; if (Date.now() - s.asked > 3 * MIN) s.down = 0; s.asked = s.since = Date.now();                              // since = we wait for an answer. Nobody asked for minutes (the computer slept): the time without an answer counts from here
    let a; try { a = await s.how.ask(''); } catch { a = {}; } if (S !== s || s.run !== run) return; s.since = 0;
    if (!a.ok || !Array.isArray(a.rows)) {
      const t = Date.now(), door = a.status === 401; s.down ||= t; s.stale = t - s.good > 3 * MIN; if (s.mode === 'wait' || t - s.down > 110000) s.mode = 'off';   // the rows we have stay for two looks, then they are too old to be true
      if (door) { s.no ||= t; if (t - s.no > 61000 && !s.how.card()) return s.how.out(); }                                                                    // the server says "not signed in" for a minute after one hiccup of its storage: only when it says so a minute later too, it is true. And never throw somebody out of what they type on the card
      const soon = s.stale && s.mode === 'ok' && !door; s.asked = door ? t + 3000 : soon ? t - MIN + 5000 : s.asked; s.fails = soon ? SOON : LATER; return paint();   // rows without words do not wait a minute
    }
    const first = s.mode !== 'ok', old = a.before || [], wins = (r, x) => !x || (!s.busy.has(r.id) && r.seen >= x.seen && (r.line || !x.line || r.seen - x.seen > 3 * MIN)); s.ahead = a.now - Date.now(); s.good = Date.now(); s.fails = ''; s.stale = false; s.down = s.no = 0;
    for (const r of [...a.rows, ...old]) if (wins(r, s.rows.get(r.id))) s.rows.set(r.id, r);                                                                // an answer from before the last tap never wins, and one hiccup does not take the circles away
    // half an answer (partial) does not make the days before shorter: who we knew stays for 10 minutes. And we ask again as soon as the server reads anew (its memory: 15 seconds)
    s.ids = a.rows.map((r) => r.id); s.old = [...new Set([...old.map((r) => r.id), ...(a.partial ? s.old.filter((id) => !s.ids.includes(id) && now() - s.rows.get(id).seen < 10 * MIN) : [])])].filter((id) => !s.rows.get(id).done); s.half = !!a.partial && !s.half; if (s.half) s.asked = Date.now() - MIN + 16000;
    if (s.mode === 'off') frame(); s.mode = 'ok'; words($('.tlist > .tl-vh'), ''); more(); paint(first); if (first || a.partial) return;
    for (const li of rows()) { const id = li.dataset.id, r = s.rows.get(id); if (r.seen && !r.done && !r.gone && !s.ids.includes(id) && !s.old.includes(id)) missing(id); }
  }
  /** Not in the answer any more, but the row may not leave just now: moved, cancelled, or finished by a colleague. We ask which: old words must not make somebody send something. */
  async function missing(id) {
    const s = S, good = await one(id), r = s.rows.get(id); if (S !== s || r.gone || (good && r.d <= day(now(), r.tz))) return;
    s.rows.set(id, { ...r, level: '', go: null, say: good ? 'This class was moved.' : '' }); redraw(id);
  }
  /** One student, read anew: after a tap, and when the card was closed. false = no answer */
  async function one(id) {
    const s = S, n = (s.asks.get(id) || 0) + 1; if (s.mode !== 'ok' || !s.rows.has(id) || s.busy.has(id) || s.more.some((r) => r.id === id)) return true; s.asks.set(id, n); let a; try { a = await s.how.ask(id); } catch { a = {}; }
    const x = s.rows.get(id); if (S !== s || s.asks.get(id) !== n) return true;                                                                             // a tap or a newer question came in between
    if (a.gone) s.rows.set(id, { ...x, steps: [], line: false, level: '', part: '', go: null, done: false, say: a.reason, gone: true, seen: now() + 15000 }); else if (a.ok && a.row) s.rows.set(id, a.row); else return false;
    redraw(id); return true;
  }
  /** A tap on a circle. The next tap on the same student waits until this one is saved: a quick hand loses nothing. */
  function tap(id, k, on, undo) {
    const s = S, line = s.busy.get(id) || []; if (line.includes(k)) return note('One moment.');
    const n = ++s.taps, run = (s.turn.get(id) || Promise.resolve()).catch(() => 0).then(() => S === s && save(id, k, on, undo, n)); s.turn.set(id, run); s.busy.set(id, [...line, k]);
    s.asks.set(id, (s.asks.get(id) || 0) + 1); s.tapped = Date.now(); draw(id); return run;
  }
  /** Saves it, and says so in the words of the card, with the name in front. n = the number of this tap. */
  async function save(id, k, on, undo, n) {
    const s = S, r = s.rows.get(id), of = (x) => ((x && x.steps) || []).find((y) => y.tap === k), was = of(r), both = k === 'passed' && on && r.steps.some((x) => x.tap === 'here' && !x.on);   // Skills check also marks In class: Undo takes both back
    let a = { gone: true, reason: r.say }; if (was) try { a = await s.how.save({ action: 'step', booking: id, step: k, on }); } catch (e) { a = { reason: e.message }; }   // no circles any more: the tap before this one heard that the booking is cancelled
    if (S !== s) return; const rest = s.busy.get(id).filter((x) => x !== k), g = a.ok ? a : a.state, x = s.rows.get(id); if (rest.length) s.busy.set(id, rest); else s.busy.delete(id); s.tapped = Date.now();
    if (g && g.steps) { const z = { ...x, steps: g.steps.map((y) => ({ ...y, tap: y.tap || '', wait: y.wait || '', state: !y.on && x.steps.some((v) => v.k === y.k && v.state === 'late') ? 'late' : y.state })), seen: now() + 15000, done: g.steps.some((y) => y.k === 'card' && y.on) }; s.rows.set(id, z.done ? { ...z, level: '', go: null, say: whole(z) ? 'All done.' : '' } : z); }   // the circle turns at once, the words follow (the card does not know red: a red circle stays until the row is read). + 15 seconds: so old may the list of the server be
    redraw(id); const sure = a.ok || a.state || a.gone || /sign in/.test(a.reason);                                                                           // else the line was cut, or our side had trouble after it was saved: nobody knows
    if (!rest.length) one(id).then((good) => { const y = s.rows.get(id); if (!good && a.ok && !y.done) { s.rows.set(id, { ...y, level: '', go: null, say: '' }); redraw(id); } });   // no answer: better no words than old words
    if (!sure) setTimeout(() => S === s && one(id), 5000);
    const is = of(g), last = n >= s.noted, back = async () => { await tap(id, k, !on, true); if (both) await tap(id, 'here', false, true); }; s.noted = Math.max(n, s.noted);
    if (a.gone || a.state) return note(`${r.name}: ${a.reason}`, null, !!a.gone);
    if (!sure) return note(`${r.name}: no clear answer. We do not know if ${was.label} was saved.`, null, true);
    if (!a.ok || (is && is.on !== on)) return note(`${r.name}: ${was.label} was not saved. ${a.ok ? 'Tap the circle again.' : a.reason}`, null, !a.ok);           // say only what the server says
    if (!undo && last) note(`${r.name}, ${was.label}: ${on ? 'done' : 'not done'}.`, back);                                                                  // a late answer does not take the place of a newer note: Undo is always about the last tap
  }
  async function open(r, send) {
    const s = S, last = s.opening; s.from = s.opening = r.id || ''; if (last) draw(last); draw(r.id); try { await s.how.open(r, send); } finally { if (s.opening === r.id) { s.opening = ''; draw(r.id); } }
  }

  // ---- taps ----
  function click(e) {
    const hit = (q) => e.target.closest(q), b = hit('button'), li = hit('.tl-row'), r = li && S.rows.get(li.dataset.id), d = b ? b.dataset : {}, again = b && e.detail > 1 && b === S.hit; S.hit = b; if (again || (e.detail && S.deaf.includes(li) && Date.now() < S.until)) return;   // the second click of a double click must not take the first one back. deaf: this row just moved under the finger
    if (d.f || d.old === '') { if (d.f) S.filter = d.f; else S.open = !S.open; arrange(); numbers(); return minute(); }
    if (d.red) return show(d.red);
    if (d.new === '') { const on = new Set(rows()); arrange(); numbers(); minute(); words($('.tl-sign'), ''); const x = rows().find((y) => !on.has(y)); return x && show(x.dataset.id); }
    if (!r) { const a = hit('a[data-open]'); if (a) { e.preventDefault(); open({ name: a.textContent, email: a.dataset.open, d: a.dataset.d, t: a.dataset.t }, ''); } return; }
    if (d.tap) { const s = r.steps.find((x) => x.tap === d.tap); if (!s.wait || s.on) return tap(r.id, d.tap, !s.on); S.noted = ++S.taps; return note(s.wait); }
    if (d.mark === '') return tap(r.id, 'card', true); if (d.up === '') return Certs.show(r.id);
    if (b || (hit('.tl-t,.tl-who,.tl-say') && !String(getSelection()))) open(r, d.go || '');
  }

  // ---- staying fresh ----
  const away = () => { try { return document.hidden || (!!window.frameElement && !window.frameElement.getClientRects().length); } catch { return document.hidden; } };   // another tab of the dashboard is open
  function tick() {
    if (!S) return; if (away()) { S.out = true; return; } const back = S.out, age = Date.now() - S.asked; S.out = false; if (S.mode !== 'off') minute();
    if (S.mode === 'ok' && !S.stale && S.since && Date.now() - S.since > 2000 && Date.now() - S.good > 3 * MIN) { S.stale = true; S.fails = SOON; paint(); } else if (S.due) paint();   // the first answer after a sleep is slow: the old words do not wait for it
    if ((age >= MIN && Date.now() - S.tapped > 8000) || (back && age > 3000)) look();                                                                         // not in the first seconds after a tap: the row and its Undo stay together
  }
  setInterval(tick, 1000); document.addEventListener('visibilitychange', tick);
  const on = (names, f) => names.split(' ').forEach((n) => addEventListener(n, (e) => S && f(e), { passive: true }));
  on('pointermove', (e) => { S.moved = Date.now(); S.mouse = e.pointerType === 'touch' || (e.target.closest && e.target.closest('.topbar')) ? null : e.clientY; }); document.documentElement.addEventListener('pointerleave', () => { if (S) S.mouse = null; });
  on('touchstart touchmove touchend touchcancel', (e) => { S.finger = e.touches.length ? Date.now() : 0; }); on('scroll', () => { if (Date.now() - S.drew > 150) S.rolled = Date.now(); }); on('keydown', () => { S.typed = Date.now(); });   // right after drawing, the list itself moves the page a little to keep its place: that is no finger, new words do not wait for it
  on('online', () => { if (S.fails || S.mode === 'off') { S.asked = 0; tick(); } });                                                                         // the internet is back

  return {
    start(el, how) { S = { el, how, mode: 'wait', rows: new Map(), ids: [], old: [], more: [], filter: 'all', open: false, busy: new Map(), asks: new Map(), turn: new Map(), ahead: 0, asked: 0, since: 0, good: 0, down: 0, no: 0, taps: 0, noted: 0, tapped: 0, drew: 0, rolled: 0, moved: 0, typed: 0, deaf: [], until: 0, day: '', fails: '', stale: false, half: false, short: false, mouse: null, finger: 0, opening: '', from: '' }; el.onclick = click; frame(); minute(); return look(); },
    look: () => S && look(), fill() { if (S) { if (S.mode === 'ok') more(); paint(); } },
    again(id, busy) { if (!S) return; const ids = [...new Set([id, S.from])].filter((x) => S.rows.has(x)); S.from = ''; ids.forEach(one); if (busy) setTimeout(() => ids.forEach(one), 6000); },   // a message that was just going out stands in the answer a little later
    room(place) { if (S) for (const id of S.ids) { const r = S.rows.get(id); if (r.place === place && r.part !== 'over') one(id); } },
    kit: { esc, fmt, day, make, same, note, away, MIN, HM, now: () => (S ? now() : Date.now()), rolling: () => !!S && rolling(), held: (e) => !!S && S.mode !== 'wait' && held(e, e.querySelector(':focus-visible')), still: (work) => (S && S.mode === 'ok' ? still(work) : work()) },   // the box above the list (certs.js) draws, waits and keeps the place in the same way
  };
})();
