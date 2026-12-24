/* "Certificates to check": the files of students that the software could not put on a student alone, in a box above the list of today, and the file in the step "Online course" on the student card (owner 2026-12-24, look 2 "Rows").
   The server decides whose a file can be and what the sentence says (cpr-syndicate-renewals: api/certs.js, lib/certs.js). This file draws it, keeps it fresh and sends the taps. students.html uses it:
     Certs.start(el, { ask, act, open, card, out, people })      el = the place of the box. null = a page without the box, only the student cards
        ask(query)        GET /api/certs -> the answer with its status      act(data)   POST /api/certs -> the same      out()   not signed in any more
        open(row, send)   opens the student card of this booking. send = the message whose box is open then              card()  is a student card open
        people()          the classes the search looks in: [{ id, name, course, place, d, t, find, tel }]. null = the customer list is still loading, false = it could not be loaded
     Certs.look()   ask now      Certs.fill()   the customer list is here      Certs.again(busy)   a student card was closed. busy = something was still going out
     Certs.waits(booking)   a file of this student waits in the box: what his row in the list of today says then. Else ''      Certs.show(booking)   goes to this file and opens it
     Certs.card(el, booking, cls)   studentline.js drew the steps of this class into el. cls = null: they are still on their way      Certs.busy()   somebody types or files something on the card
   No door, finder off, nothing waits: nothing is drawn and nothing is said, as if this file was not here.
   It stays calm like the list of today and with the same rules (todaylist.js, kit): files come, go and move only while nobody points at the box, types in it or has a file open. For one second after something moved, no button here takes a tap.
   It says "Filed" only when the server said yes. What a stranger wrote on a certificate can be anything: every word goes through esc. */
window.Certs = ((T) => {
  if (!T) return undefined;                                                        // todaylist.js did not load
  const { esc, fmt, day, make, same, note, away, MIN, HM } = T, SHORT = { month: 'short', day: 'numeric' }, FULL = { ...SHORT, year: 'numeric' }, WEEK = { weekday: 'short', ...SHORT };
  const NONE = 'Could not be read', LOST = 'No answer. Check the internet and try again.', GONE = 'This file does not wait any more.', DRY = 'Test run. Only look, nothing is saved.', KNOWN = 'syn_certs', LA = 'America/Los_Angeles';
  const WORD = { yes: 'Yes, file it', same: 'Same person, file it', pick: 'Pick one', ask: 'Ask for the certificate', find: 'Find the student', look: 'Look at it' };
  const CAME = { text: 'Text', text2: 'Text', mail: 'Email', form: 'Waiver' }, SITE = { 'elearning.heart.org': 'American Heart', 'www.redcross.org': 'the Red Cross' };
  const F = new Map();                                                             // every file: its link, its picture, what fits and what not
  let how = null, S = null, C = null, P = null, none = 0, out = false;             // S = the box on Today, C = the step on the card, P = the classes for the search, none = when the server said that there is no such door
  const host = (more) => ({ box: null, dry: false, list: [], done: new Map(), o: null, busy: '', until: 0, hand: 0, hit: null, check: '', copied: '', run: 0, asked: 0, ...more });   // o = the open file. busy = the button the server works on. hand = when she tapped here. check = the file whose number is looked up just now

  // ---- words ----
  const icon = (n, says) => `<i class="i i-${n}" ${says ? `role="img" aria-label="${says}"` : 'aria-hidden="true"'}></i>`, count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, uniq = (a, f) => [...new Set(a.map(f))], first = (b) => b.name.trim().split(/\s+/)[0] || 'Student';
  const at = (d, t, o) => { const ms = Date.parse(`${d}T${t || '12:00'}Z`); return ms ? fmt(ms, 'UTC', o) : ''; }, hour = (b) => (b.time ? at(b.day, b.time, HM) : '');                             // a day and a time as they stand on the clock of the class
  const date = (b) => (b.tz && ['Yesterday', 'Today', 'Tomorrow'][Math.round((Date.parse(b.day) - Date.parse(day(T.now(), b.tz))) / 864e5) + 1]) || at(b.day, '', WEEK);
  const ago = (ms) => { const m = Math.floor((T.now() - ms) / MIN), n = m < 60 ? m : Math.floor(m / (m < 1440 ? 60 : 1440)); return m < 1 ? 'just now' : `${count(n, m < 60 ? 'minute' : m < 1440 ? 'hour' : 'day')} ago`; };
  const from = (r) => String(r.sender || '').replace(/^\.{3}(\d{4})$/, 'a phone ending in $1'), came = (r) => `${CAME[r.src] || 'Text'}, ${ago(r.at)}`;
  /** The bookings a row is about: nobody, the first one, or all of them when a person has to pick. */
  const about = (r) => (r.case === 'find' ? [] : r.case === 'pick' ? r.maybe : r.maybe.slice(0, 1)), name = (r) => { const n = uniq(about(r), (b) => b.name); return (n.length === 1 ? n[0] : r.read.name) || 'No name'; };
  const flat = (w) => w.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(), plain = (t) => t.normalize('NFD').replace(/[\p{M}'\u2018\u2019`]/gu, '').toLowerCase().trim();
  /** With b: the words of the name on the certificate that this booking does not have are marked. */
  function mark(t, r, b) {
    const n = r.read.name, i = b && n ? t.toLowerCase().indexOf(n.toLowerCase()) : -1; if (i < 0) return esc(t); const has = b.name.split(/\s+/).map(flat);
    return esc(t.slice(0, i)) + t.slice(i, i + n.length).split(/(\s+)/).map((w) => (flat(w) && !has.includes(flat(w)) ? `<mark>${esc(w)}</mark>` : esc(w))).join('') + esc(t.slice(i + n.length));
  }
  const say = (t, r, b) => t.replace(/([\p{L})]{2}[.?]) (?=[\p{Lu}\d])/gu, '$1\n').split('\n').map((x) => `<span>${mark(x, r, b)}</span>`).join(' ');         // a line breaks between two sentences, not in the middle of one
  const safe = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || (x.protocol === 'http:' && x.origin === location.origin) ? x.href : ''; } catch { return ''; } }, site = (c) => { try { const u = new URL(c.url); return u.protocol === 'https:' && SITE[u.hostname] ? { url: u.href, name: SITE[u.hostname] } : null; } catch { return null; } };
  const file = (id) => { if (!F.has(id)) F.set(id, { url: '', at: 0, tried: 0, src: '', state: '', tries: 0, run: 0, look: null }); return F.get(id); };

  // ---- drawing: one row ----
  const piece = (id, kind, html, r = null, more = '') => ({ id, kind, r, html: `<div class="ct-${kind}${more}" role="listitem" tabindex="-1" data-id="${esc(id)}">${html}</div>` });
  /** key = what a tap does, and with which booking. While the server works on it the button says so. */
  function btn(h, id, key, text, look = 'btn', who = '', html = '') {
    const on = h.busy === `${id} ${key}`, t = on ? (key.startsWith('put ') ? 'Filing' : 'One moment') : text;
    return `<button type="button" class="${look}" data-do="${esc(key)}"${who ? ` aria-label="${esc(`${t}, ${who}`)}"` : ''}${on ? ' aria-disabled="true"' : ''}>${!html || (on && look !== 'ct-hit') ? esc(t) : html}</button>`;
  }
  const when = (r) => { const a = about(r), [b] = a, city = uniq(a, (x) => x.city), n = +(/^\d+(?= students)/.exec(r.why) || [])[0] || uniq(a, (x) => x.name).length; return `<div class="ct-when">${!b ? '<strong class="grey">No class</strong>' : a.length > 1 ? `<strong>${n > 1 ? `${n} students` : `${a.length} classes`}</strong>` : `<strong${r.soon ? ' class="near"' : ''}>${date(b)}</strong>${b.time ? `<span>${hour(b)}</span>` : ''}`}${city.length === 1 ? `<span>${esc(city[0])}</span>` : ''}</div>`; };
  const who = (r) => `<div class="ct-who"><h3>${esc(name(r))}</h3><span>${came(r)}</span><p>${esc(about(r).length ? uniq(about(r), (b) => b.course).join(', ') : r.sender ? `From ${from(r)}` : '')}</p></div>`;
  /** The small picture: a drawn page, and over it the real file when it is there. */
  const paper = (x) => { const f = file(x.id); return `<span>${icon('file')}${x.kind === 'pdf' ? 'PDF' : x.kind ? 'Photo' : 'No file'}</span>${f.src && x.kind !== 'pdf' && f.state !== 'bad' ? `<img src="${esc(f.src)}" alt="" data-img="${esc(x.id)}"${f.state ? ' class="on"' : ''}>` : ''}`; };
  function picks(h, r) {
    const many = uniq(r.maybe, (b) => b.name).length > 1, city = uniq(r.maybe, (b) => b.city).length > 1, says = (b) => (many ? [b.name, date(b)] : [date(b), hour(b)]), twice = uniq(r.maybe, (b) => says(b).join()).length < r.maybe.length;   // twice = two buttons would say the same
    const all = r.maybe.map((b) => { const [x, z] = says(b); return [x, [z, (twice || !z) && b.course, (twice || city || !z) && b.city].filter(Boolean).join(', '), b]; });
    return all.map(([x, y, b], i) => { const like = all.filter((a) => a[0] === x && a[1] === y), t = like.length > 1 ? `${y}, booking ${like.indexOf(all[i]) + 1}` : y; return btn(h, r.id, `put ${b.booking}`, `${x} ${t}`, 'btn', '', `<strong>${esc(x)}</strong><span>${esc(t)}</span>`); }).join('');   // booked two times
  }
  const acts = (h, r, gold) => (r.case === 'pick' && !h.dry ? picks(h, r) : btn(h, r.id, h.dry ? 'open act' : { yes: 1, same: 1 }[r.case] ? `put ${r.maybe[0].booking}` : r.case === 'ask' ? 'ask' : 'open act', h.dry ? WORD.look : WORD[r.case], gold ? 'btn pri' : 'btn', name(r)));
  const row = (h, r, gold) => piece(r.id, 'row', `${when(r)}<button type="button" class="ct-pic" data-do="open pic" aria-label="Look at the file of ${esc(name(r))}">${paper(r)}</button>${who(r)}<p class="ct-say">${say(r.why, r, r.case === 'same' && r.maybe[0])}</p>`
    + `<button type="button" class="ct-more" data-do="open more" aria-label="Look closer at the file of ${esc(name(r))}">${icon('down')}</button><div class="ct-act${r.case === 'pick' && r.maybe.length > 1 && !h.dry ? ' two' : ''}">${acts(h, r, gold)}</div>`, r, r.fits ? '' : ' ask');
  const small = (h, r) => piece(r.id, 'line', `${file(r.id).src && r.kind !== 'pdf' ? `<img src="${esc(file(r.id).src)}" alt="" data-img="${esc(r.id)}" hidden>` : ''}<button type="button" data-do="open line">${when(r)}<strong>${esc(name(r))}</strong><span class="ct-say">${r.asked ? esc(`${r.asked.by} asked ${ago(r.asked.at)}.`) : say(r.why, r, r.case === 'same' && r.maybe[0])}</span>${icon('down')}</button>`, r, r.asked ? ' asked' : '');
  const done = (h, id, d) => piece(id, 'done', `${icon('check')}<span>${esc(d.t)}</span>${btn(h, id, d.back, 'Undo', 'link')}`, d.r);
  const bar = (id, text, key, does, on) => piece(id, 'bar', `<span>${text}</span><button type="button" class="btn" data-do="${key}" aria-expanded="${!!on}">${does}</button>`);

  // ---- drawing: the open file ----
  function big(h, r) {
    const f = file(r.id), to = `href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"`, pdf = r.kind === 'pdf', page = pdf && h === S && innerWidth > 700 && navigator.pdfViewerEnabled;   // not on the card: it is drawn anew with every step, and a page in a page would load again each time
    if (!r.kind) return `<div class="ct-big paper"><span>${icon('file')}There is no file here.</span></div>`;
    if (f.state === 'bad') return `<div class="ct-big paper"><p role="status">This file could not be opened.</p>${btn(h, r.id, 'again', 'Try again')}${r.kind === 'heic' && f.url ? `<a class="link" ${to}>Open it on this computer</a>` : ''}</div>`;   // heic: a photo from an iPhone, most browsers can't show it
    if (!f.url || (!pdf && !f.w)) return `<div class="ct-big paper${pdf ? '' : ' wait'}${page ? ' pdf' : ''}"><span>${icon('file')}Loading</span>${f.url ? `<img src="${esc(f.src)}" alt="" data-img="${esc(r.id)}">` : ''}</div>`;   // how high it is, we know when it is here
    if (pdf) return `<div class="ct-big ${page ? 'pdf' : 'paper'}">${page ? `<iframe src="${esc(f.src)}#toolbar=0&amp;navpanes=0&amp;view=Fit" title="The file"></iframe>` : `<span>${icon('file')}PDF</span>`}<a class="${page ? 'link' : 'btn'}" ${to}>Open the PDF${page ? icon('out') : ''}</a></div>`;
    return `<a class="ct-big" ${to} aria-label="Open the file in a new tab"><img src="${esc(f.src)}" alt="" data-img="${esc(r.id)}" width="${f.w}" height="${f.h}" style="width:${Math.min(f.w, Math.round(560 * f.w / f.h))}px"></a>`;
  }
  /** What stands on the certificate and what in the booking: [what, left, right, does it fit]. undefined = the software can't say it. */
  function compare(r, bs, l) {
    const by = bs.map((b) => (l.by && l.by[b.booking]) || {}), fit = (k) => (!by.length ? undefined : by.every((x) => x[k]) ? true : by.every((x) => x[k] === false) ? false : undefined), all = (g) => uniq(bs, g).map(esc).join('<br>'), { read } = r, nm = r.case === 'same' && bs[0] === r.maybe[0] ? false : fit('name'), num = fit('number'), sent = fit('sender'), way = by[0] && by[0].same;
    const sender = ['Sent by', esc(from(r).replace(/^a phone/, 'A phone')) || 'Not known', sent ? `The same ${way || 'phone or email'}` : sent === false ? 'Another phone or email' : '', sent];
    return !{ aha: 1, redcross: 1 }[read.what] ? [sender] : [['Name', read.name ? mark(read.name, r, bs.length === 1 && nm === false && bs[0]) : NONE, all((b) => b.name), nm], ['Course', esc(read.course) || NONE, all((b) => b.course), fit('course')],
      ['Finished', read.date ? at(read.date, '', FULL) : NONE, all((b) => `Class is ${at(b.day, '', SHORT)}`), fit('date')],
      ['Number', esc(read.number) || NONE, num === false ? 'Used before' : l.checked ? esc(`Checked by ${l.checked.by}`) : num ? 'Not used before' : '', num === false ? false : l.checked ? true : num], sender];
  }
  const cell = ([k, a, b, fits]) => `<div class="ct-c${fits === false ? ' no' : ''}"><span>${k}${fits === false ? ' <em>Look here</em>' : ''}</span><div>${a}</div><div>${b}</div>${fits ? icon('check', 'fits') : ''}</div>`;
  /** The search for the right student. Nothing typed: who else the software thought of, but not the one she just said no to. */
  function search(h, r) {
    const { q, found } = h.o, no = (found ? [found] : about(r)).map((b) => b.booking), all = P || (P = how.people()), typed = q.trim().length > 1, num = q.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''), w = plain(q).split(/\s+/), tel = num.length > 3 && !/[a-z@]/i.test(q), today = day(T.now(), LA), near = (x) => (x.d >= today ? x.d + x.t : `9${1e8 - +x.d.replace(/-/g, '')}`);   // the next classes first, then the last ones
    const hit = (!typed ? r.maybe.filter((b) => !no.includes(b.booking)).map((b) => ({ id: b.booking, name: b.name, course: b.course, place: b.city, d: b.day, t: b.time })) : (all || []).filter((x) => (tel ? x.tel.includes(num) : w.every((y) => plain(x.find).includes(y)))).sort((x, y) => (near(x) < near(y) ? -1 : 1)));
    const says = all === null ? 'The customer list is still loading.' : all === false ? 'The customer list could not be loaded. Press Refresh to try again.' : typed && !hit.length ? 'Nobody found. Try the phone number or the email.' : hit.length > 8 ? 'These are 8 of more. Type more letters.' : q.trim().length === 1 ? 'Type one more letter.' : '';
    return `<div class="ct-find"><p class="ct-from">On the certificate: <strong>${esc(r.read.name || 'no name')}</strong>.${r.sender ? ` From ${esc(from(r))}.` : ''}</p><input class="field" type="search" data-do="q" placeholder="Name, phone or email" aria-label="Find the student: name, phone or email" autocomplete="off" spellcheck="false">${!typed && hit.length ? '<p>It could be:</p>' : ''}${hit.slice(0, 8).map((x) => btn(h, r.id, `pick ${x.id}`, `${x.name}, ${x.course}, ${x.place}, ${at(x.d, '', WEEK)}`, 'ct-hit', '', `<strong>${esc(x.name)}</strong><span>${esc(`${x.course}, ${x.place}`)}</span><span>${at(x.d, x.t, WEEK)}${x.t ? `, ${at(x.d, x.t, HM)}` : ''}</span>`)).join('')}<p role="status">${says}</p></div>`;
  }
  /** What she needs to look the number up at American Heart or at the Red Cross. */
  function part(h, id, c, by) {
    const s = site(c); if (!s || h.check !== id) return '';
    return `<div class="ct-part" role="group" aria-label="Check the number"><dl>${c.fields.map((x, i) => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd>${btn(h, id, `copy ${i}`, h.copied === `${id} ${i}` ? 'Copied' : 'Copy', 'btn', x.label)}</div>`).join('')}</dl><p><a class="link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Open the page of ${s.name}${icon('out')}</a>${by ? `<span>${icon('check')}${esc(`Checked by ${by}`)}</span>` : h.dry ? '' : btn(h, id, 'checked', 'The number is right')}</p></div>`;
  }
  function choices(h, r) {
    const o = h.o, b = o.found || r.maybe[0], is = (b && ((file(r.id).look || {}).by || {})[b.booking]) || {}, put = (text, gold) => (r.kind && b ? btn(h, r.id, `put ${b.booking}`, text, gold ? 'btn pri' : 'btn') : ''), has = / has a certificate already\.$/.test(r.why), blind = file(r.id).state === 'bad', ask = (gold) => (b && !o.found && !has ? btn(h, r.id, 'ask', WORD.ask, gold ? 'btn pri' : 'btn') : '');
    const main = o.find ? '' : o.found ? put(`Yes, file it for ${first(b)}`, is.name && is.course && is.date) : r.case === 'pick' ? picks(h, r) : r.case === 'ask' ? ask(!r.asked) + put('File it anyway') : r.case === 'look' ? (blind ? ask(!r.asked) + (r.kind === 'heic' ? put(`File it for ${first(b)}`) : '') : (b ? put(`File it for ${first(b)}`) : '') + ask()) : put(WORD[r.case], true);
    const side = o.find ? (about(r).length ? btn(h, r.id, 'back', 'Back') : '') : r.kind ? btn(h, r.id, 'find', o.found && !o.found.why ? 'Another one' : 'Somebody else') : '';
    return `<div class="ct-do">${main ? `<div class="ct-main${r.case === 'pick' && !o.found && r.maybe.length > 1 ? ' two' : ''}">${main}</div>` : ''}<div class="ct-side">${side}${btn(h, r.id, 'no', has ? 'Take it off the list' : 'Not a certificate')}</div></div>`;
  }
  /** One file is open: the whole picture, the certificate beside the booking, and what she can do. What does not fit stands on top. */
  function sheet(h, r) {
    const { find, found } = h.o, f = file(r.id), l = f.look || {}, bs = found ? [found] : about(r), all = compare(r, bs, l), bad = all.filter((x) => x[3] === false), c = site(l.check), card = h === C, fits = !found && { yes: 1, same: 1 }[r.case];
    const text = found ? found.why || '' : h.o.back && /^A person took/.test(r.why) ? '' : card || !fits || r.read.note ? r.why : '', hd = all.length > 1 ? '<div class="ct-c hd"><span></span><div>On the certificate</div><div>In the booking</div></div>' : '', is = found && !found.why ? `<p class="ct-is"><strong>${esc(found.name)}</strong> ${esc([found.course, found.city, date(found), hour(found)].filter(Boolean).join(', '))}</p>` : '';
    return piece(r.id, 'open', `<div class="ct-top">${card ? `<div class="ct-who"><h3>${r.case === 'ask' ? 'A file came in.' : 'A certificate came in.'}</h3><span>${came(r)}</span></div>` : when(r) + who(r)}<button type="button" class="btn" data-do="close">Close${icon('down')}</button></div>`
      + `<div class="ct-body">${big(h, r)}<div class="ct-cmp">${text || r.asked ? `<p class="ct-say">${say(text, r, r.case === 'same' && bs[0])}${r.asked ? ` <span>${esc(`${r.asked.by} asked for a new file ${ago(r.asked.at)}.`)}</span>` : ''}</p>` : ''}${find ? search(h, r) : `${is}${bad.length ? hd + bad.map(cell).join('') : ''}`}</div>`
      + `<div class="ct-rest">${find ? '' : (bad.length ? '' : hd) + all.filter((x) => x[3] !== false).map(cell).join('')}</div>${h.dry ? '' : choices(h, r)}${c ? `<button type="button" class="link ct-chk" data-do="check" aria-expanded="${h.check === r.id}">Check the number at ${c.name}${icon('down')}</button>` : ''}${part(h, r.id, l.check, l.checked && l.checked.by)}</div>`, r);
  }

  // ---- drawing: the box, and the step on the card ----
  /** The pieces in their order. A file keeps its piece. When it turns into something else (a row, the open file, a line) that is drawn anew, so the keyboard never stands on another button than before. */
  function lay(h, list) {
    const { box } = h, does = (r) => r.case + (r.maybe || []).map((b) => b.booking + b.sign), have = new Map([...box.children].map((e) => [e.dataset.id, e])), keep = new Set(list.map((x) => x.id)); for (const [id, e] of have) if (!keep.has(id)) e.remove();
    list.forEach(({ id, kind, html, r }, i) => {
      const e = have.get(id) || document.createElement('div'); if (e.was !== html) { if (e.kind !== kind) e.textContent = ''; e.was = html; e.kind = kind; same(e, make(html)); } if (e.r && r && does(e.r) !== does(r)) h.until = Date.now() + 1000; e.r = r;   // r = the row as she sees it: a tap means this one. Its buttons do something else now: no tap for a second
      if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
    });
  }
  /** Draws, and what she looks at stays where it is: the piece she just tapped (id), or the first whole thing on the screen when the page is scrolled. In the open file that is one of its parts: the photo above can get higher when it is here. */
  function still(h, work, id) {
    const box = (e) => e.getBoundingClientRect(), parts = (e) => (e.kind === 'open' ? [e, ...e.querySelectorAll('.ct-cmp>*,.ct-do,.ct-rest>*,.ct-chk')] : [e]), on = () => (h.box ? [...h.box.children] : []), was = new Map(on().map((e) => [e, box(e)])), mine = on().find((e) => e.dataset.id === id && !(id === '+all' && S.all)), deep = h === S && box(h.el).top < 0;
    const see = (mine ? [mine] : deep ? [...[...was.keys()].flatMap(parts), ...document.querySelectorAll('.tl-h,.tl-row')].filter((e) => box(e).top >= 0 && box(e).top < innerHeight) : []).map((e) => [e, box(e).top]), run = () => { work(); const x = see.find(([e]) => e.isConnected), d = x ? box(x[0]).top - x[1] : 0; if (h === S && Math.abs(d) > 1) window.scrollBy(0, d); };
    if (h === S) T.still(run); else run();
    if (on().length !== was.size || on().some((e) => { const a = was.get(e), b = box(e); return !a || Math.abs(a.top - b.top) > 8 || Math.abs(a.height - b.height) > 8; })) h.until = Date.now() + 1000;
  }
  const few = () => (innerWidth < 701 ? 1 : 3);                                    // so many rows stand there before "Show 4 more": the students of today must stay near
  const waiting = () => S.ids.filter((id) => !S.done.has(id));
  function pieces() {
    const s = S, wait = waiting(), on = s.o && s.o.id, top = s.all ? wait : wait.slice(0, few()), show = s.ids.filter((id) => s.done.has(id) || top.includes(id) || id === on), rest = wait.filter((id) => !show.includes(id)).length, r = (id) => (id === on ? s.o.r : s.rows.get(id)), n = uniq(s.asks, (id) => (r(id).maybe[0] || r(id)).booking).length;
    return [...show.map((id) => (s.done.has(id) ? done(s, id, s.done.get(id)) : id === on ? sheet(s, r(id)) : on ? small(s, r(id)) : row(s, r(id), id === wait[0] && !s.dry))),
      ...(rest || (s.all && wait.length > few()) ? [piece('+all', 'line', `<button type="button" class="one" data-do="all" aria-expanded="${s.all}"><strong>${rest ? `Show ${rest} more` : 'Show less'}</strong>${icon('down')}</button>`, null, rest ? '' : ' up')] : []),
      ...(s.more && !rest ? [piece('+more', 'done', `<span>And ${s.more} more. They come when these are done.</span>`)] : []),
      ...(n ? [bar('+asks', `${count(n, 'student')} ${n === 1 ? 'was' : 'were'} asked for a new file.`, 'asks', `${s.some ? 'Hide' : 'Show'} ${s.asks.length === 1 ? 'it' : 'them'}`, s.some)] : []), ...(s.some || s.asks.includes(on) ? s.asks.map((id) => (id === on ? sheet(s, r(id)) : small(s, r(id)))) : [])];
  }
  function head() {
    const s = S, n = waiting().length + s.more, tip = s.dry ? DRY : n && !s.o ? 'Something wrong? Tap the picture.' : '';
    return `<div class="tl-h"${s.ids.length || s.more ? '' : ' hidden'}><div><h2>Certificates to check</h2><p class="tl-clock"><span>${n ? `${count(n, 'file')} ${n === 1 ? 'needs' : 'need'} your eyes.` : 'All done.'}</span>${tip ? ` <span>${tip}</span>` : ''}</p></div>${s.auto && !s.dry ? `<p class="ct-auto">${icon('check')}<span>${count(s.auto, 'other')} ${s.auto === 1 ? 'was filed by itself' : 'were filed by themselves'} in the last 24 hours.</span></p>` : ''}</div>`;
  }
  /** Who stands where. free = nobody is at work in the box: everything may come, go and move. Else only what she had in her own hand: somebody was faster, or the student was just asked. */
  function sort(free) {
    const s = S, is = new Map(s.list.map((r) => [r.id, r])), old = s.ids, ids = (f) => s.list.filter((r) => f(r) && !s.done.has(r.id)).map((r) => r.id); for (const r of s.list) s.rows.set(r.id, r);
    if (free) {
      for (const [id, d] of s.done) if (Date.now() - d.at > MIN) s.done.delete(id);
      s.ids = ids((r) => !r.asked); s.asks = ids((r) => r.asked); old.forEach((id, i) => { if (s.done.has(id)) s.ids.splice(s.ids.indexOf(old.slice(0, i).reverse().find((x) => s.ids.includes(x))) + 1, 0, id); });   // a green line stays behind the file it stood behind
      if (waiting().length <= few()) s.all = false; if (!s.asks.length) s.some = false;
    } else for (const id of s.mine) { const r = is.get(id); if (!s.done.has(id) && (!r || r.asked)) { s.ids = s.ids.filter((x) => x !== id); s.asks = [...s.asks.filter((x) => x !== id), ...(r ? [id] : [])]; } }
    s.mine = new Set(); if (s.o && !s.ids.includes(s.o.id) && !s.asks.includes(s.o.id)) s.o = null;
  }
  /** Nobody is at work in the box or points at it or at the list below. When it is far above the screen, nothing that she sees can move. On a phone nobody points: there the last tap counts for 10 seconds. */
  const calm = () => !S.o && !S.busy && Date.now() - S.hand > 10000 && (S.el.getBoundingClientRect().bottom < 0 ? !T.rolling() && !how.card() : !T.held(S.el));
  /** Shows what we know now. id = the file she just tapped: that is drawn at once. now = what she waits for is here. Everything else waits for a calm moment. */
  function paint(id, now) {
    const s = S; if (!s || !(s.on || s.bad)) return; const free = calm(), was = s.box; s.late = (!id && !now && T.rolling()) || (!free && !was); if (s.late) return;                // the page moves under a finger, or the box is not here yet and she points at the list: a moment later
    s.due = !free; still(s, () => {
      if (!s.on) { s.box = null; const p = '<p class="ct-lost" role="status">The certificates could not be loaded. Trying again in a minute.</p>'; if (s.el.innerHTML !== p) s.el.innerHTML = p; return; }
      sort(free); if (!s.ids.length && !s.asks.length && !s.more && (free || !was)) { s.box = null; if (s.el.firstChild) s.el.textContent = ''; return; }
      if (!was) { s.el.innerHTML = '<section class="ct-box" aria-label="Certificates to check"><div></div><div class="ct-l" role="list"></div></section>'; s.box = s.el.querySelector('.ct-l'); }
      const e = s.box.previousElementSibling, html = head(); if (e.was !== html) { e.was = html; same(e, make(html)); } lay(s, pieces());
    }, id); after(s);
    const told = s.dry ? '' : waiting().map((x) => s.rows.get(x)).map((r) => r.case + r.maybe.map((b) => b.booking)).join(); if (told !== s.told) { s.told = told; window.TodayList.fill(); }          // the rows of these students in the list below say "Look above"
  }
  /** The step "Online course" on the card. */
  function paintCard() {
    const c = C; if (!c) return; const on = c.o && c.o.id, wait = c.list.filter((r) => !c.done.has(r.id)), files = c.files.filter((y) => (c.done.get(y.id) || {}).back !== 'refile'), [x, ...rest] = [...files].sort((p, q) => (q.id === c.pick) - (p.id === c.pick) || q.at - p.at), high = c.node.offsetHeight;
    still(c, () => lay(c, [...(c.dry && (wait.length || x) ? [piece('+dry', 'dry', DRY)] : []), ...[...c.done].filter(([id]) => !files.some((y) => y.id === id)).map(([id, d]) => done(c, id, d)), ...wait.map((r) => (r.id === on ? sheet(c, c.o.r) : piece(r.id, 'line', `<button type="button" data-do="open line"><strong>${r.case === 'ask' ? 'A file came in.' : 'A certificate came in.'}</strong><span class="ct-say">${esc(r.why)}</span>${icon('down')}</button>`, r))), ...(x ? [filed(c, x)] : []), ...rest.map((y) => piece(y.id, 'line', `<button type="button" data-do="other"><strong>Another file</strong><span class="ct-say">${esc([y.read.course, y.read.date && at(y.read.date, '', FULL)].filter(Boolean).join(', '))}</span>${icon('down')}</button>`, y))]));
    hang(high); after(c);
  }
  /** A file that hangs on the booking. */
  function filed(c, x) {
    const f = file(x.id), { read } = x, to = `href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"`, l = c.link && c.link.id === x.id ? c.link : null, till = l && fmt(l.until - MIN, (c.cls && c.cls.tz) || '', SHORT), by = (x.checked && x.checked.by) || '', d = c.done.get(x.id);
    return piece(x.id, 'file', `${d ? done(c, x.id, d).html : ''}<a class="ct-pic" ${f.url ? to : ''} aria-label="Open the file">${paper(x)}</a><p><strong>Online certificate</strong>${read.course ? `<span>${esc(read.course)}</span>` : ''}${read.date ? `<span>Finished ${at(read.date, '', FULL)}</span>` : ''}<span>Came ${{ mail: 'by email', form: 'with the waiver' }[x.src] || 'by text'}, ${fmt(x.at, '', SHORT)}, ${fmt(x.at, '', HM)}</span><span>${esc(x.by === 'Software' ? 'Filed by itself' : `Filed by ${x.by}`)}${by ? esc(`, number checked by ${by}`) : ''}</span></p>`
      + `<div class="ct-btns">${f.url ? `<a class="btn" ${to}>Open</a>` : btn(c, x.id, 'again', 'Open')}${c.dry ? '' : btn(c, x.id, 'link', 'Link for the instructor')}</div>${!l ? '' : `<p class="ct-link" role="status">${l.ok ? `${icon('check')}Copied.` : 'Copy this link by hand.'} It works until ${till}.</p>${l.ok ? '' : `<input class="field" readonly data-do="url" aria-label="Link for the instructor" value="${esc(l.url)}">`}`}`
      + `<div class="ct-links">${site(read.check) ? `<button type="button" class="link" data-do="check" aria-expanded="${c.check === x.id}">Check the number</button>` : ''}${c.dry ? '' : btn(c, x.id, 'wrong', 'Wrong file', 'ct-quiet')}</div>${part(c, x.id, read.check, by)}`, x);
  }
  /** Puts the piece under the words of its step. When it comes later than the steps, or gets higher: what she looks at below stays, and for half a second the whole line takes no taps. It never comes in while the box of a message is open. */
  function hang(high) {
    const c = C, { node, el } = c, li = el.querySelector('[data-step="course"]'), old = node.isConnected; if (!c.box.children.length) return node.remove(); if (!li) return;
    if (!old && high !== undefined && SynLine.busy()) return; const next = li.nextElementSibling, d = el.closest('.drawer'), y = next && next.getBoundingClientRect().top; if (li.lastElementChild !== node) li.append(node);
    if (high === undefined || (old && Math.abs(node.offsetHeight - high) < 8)) return;
    if (d && next && y < 60) d.scrollTop += next.getBoundingClientRect().top - y; el.style.pointerEvents = 'none'; clearTimeout(c.shy); c.shy = setTimeout(() => { el.style.pointerEvents = ''; }, 500);
  }
  /** After drawing: the pictures of the rows on the screen, what was typed, and the keyboard. */
  function after(h) {
    if (!h.box) return; for (const e of h.box.children) if (e.r && e.r.kind && { row: 1, line: 1, file: 1, open: 1 }[e.kind] && !file(e.r.id).url) { eyes.unobserve(e); eyes.observe(e); }
    const q = h.box.querySelector('[data-do="q"]'); if (q && q !== document.activeElement) q.value = h.o.q; if (!h.focus) return;
    const e = h.focus.map((x) => h.box.querySelector(x)).find(Boolean); h.focus = ''; if (e) e.focus({ preventScroll: true });
  }
  const draw = (h, id) => (h === S ? paint(id) : h === C && paintCard()), both = (id) => { const o = S && S.o, now = !!o && o.id === id && o.y === scrollY; paint('', now); if (C && C.node.isConnected) paintCard(); if (now && !S.o.find) bring(S, id); };   // something about this file is here. now = it is open, and she did not scroll since her tap: her buttons stay on the screen also when the photo makes the file higher

  // ---- the files: a link is good for 5 minutes ----
  const eyes = new IntersectionObserver((all) => all.forEach((x) => { const f = file(x.target.dataset.id); if (x.isIntersecting && !f.url && Date.now() - f.tried > MIN / 2) need(x.target.dataset.id); }), { rootMargin: '200px' });   // the picture comes when its row is on the screen
  /** A new link, and what the software says about the file. booking = beside this one. */
  async function need(id, booking) {
    const f = file(id), run = ++f.run; f.tried = Date.now(); let a; try { a = await how.ask({ file: id, ...(booking && { booking }) }); } catch { a = {}; } const url = a.ok && safe(a.url); if (url && a.look) f.look = { ...a.look, by: { ...(f.look && f.look.by), ...a.look.by } };   // two answers on their way: each one is about other bookings
    if (run !== f.run) return a; if (url) { f.at = Date.now(); f.url = url; if (!f.src || f.state === 'bad') { f.src = url; f.state = ''; } } else if (!f.src && !booking) f.state = 'bad';
    both(id); return a;
  }
  /** A picture that can't be loaded gets one new link, not more. */
  function seen(e) {
    const i = e.target, id = i.dataset && i.dataset.img, f = id && file(id); if (!f || i.getAttribute('src') !== f.src) return;
    if (e.type === 'load') { f.tries = 0; if (f.state && f.w) return; i.className = 'on'; f.state = 'ok'; f.w = i.naturalWidth; f.h = i.naturalHeight; return both(id); }
    if (f.url !== f.src) { f.src = f.url; return both(id); } f.state = 'bad'; if (f.tries++) return both(id); need(id);
  }

  // ---- talking to the server ----
  const clean = (r) => ({ ...r, why: String(r.why || ''), read: { name: '', ...r.read }, maybe: r.maybe || [], case: WORD[r.case] && ((r.maybe || []).length || r.case === 'find') ? r.case : 'look' });
  const known = (x) => { try { if (x !== undefined) { if (x) localStorage.setItem(KNOWN, '1'); else localStorage.removeItem(KNOWN); } return !!localStorage.getItem(KNOWN); } catch { return false; } };
  /** id = she had this file in her hand: it may move at once. */
  async function look(id) {
    const s = S; if (!s) return; if (id) s.want.add(id); const run = ++s.run; s.asked = Date.now(); let a; try { a = await how.ask({}); } catch { a = {}; } if (S !== s || s.run !== run) return;
    const good = a.ok && Array.isArray(a.list), gone = a.status === 404; none = gone ? Date.now() : 0;
    if (!good && !gone) { if (a.status !== 401) s.down++; s.bad = !s.on && s.down > 1 && known(); return paint(); }                                          // the first time nothing. Then one quiet line, but only when this browser has seen the box before
    s.on = good ? a.on : 'gone'; s.dry = a.on === 'dry'; s.list = good ? a.list.map(clean) : []; s.more = a.more || 0; s.auto = a.auto || 0; s.down = 0; s.bad = false; known(good && a.on !== 'off' && a.on !== 'probe');
    for (const [k, d] of s.done) if (s.asked > d.at + 10000 && s.list.some((r) => r.id === k)) s.done.delete(k);                                            // a colleague took it back
    s.mine = s.want; s.want = new Set(); const now = s.o && s.mine.has(s.o.id) && s.list.find((r) => r.id === s.o.id); if (now) { s.o.r = now; s.o.found = null; need(now.id); } paint(id);
  }
  /** The files of the class on the card. */
  async function hear() {
    const c = C, run = ++c.run; if (none && Date.now() - none < 30 * MIN) return; c.asked = Date.now(); let a; try { a = await how.ask({ booking: c.id }); } catch { a = {}; } if (C !== c || c.run !== run) return; if (a.status === 404) none = Date.now(); if (!a.ok) return;
    c.dry = a.on === 'dry'; c.list = (a.wait || []).map(clean).sort((x, y) => !!y.fits - !!x.fits); c.files = a.files || []; const w = c.list.filter((r) => !c.done.has(r.id)); if (c.o && !w.some((r) => r.id === c.o.id)) c.o = null; if (w.length && !c.o && !c.shut) begin(c, w[0]); paintCard();
  }
  const why = (a) => (a.reason && a.status !== 503 ? a.reason : a.ok ? GONE : LOST);   // ok, but no word about the booking: somebody else decided about this file
  /** A tap goes to the server. null = it was not saved, and she knows why. */
  async function send(h, id, data) {
    let a; try { a = await how.act({ ...data, id }); } catch { a = {}; } if (a.ok) return a;
    if (a.status === 401) { how.out(); return null; } note(why(a), null, true); if (a.status === 409) h.done.delete(id); news(h, id); return null;
  }
  const news = (h, id) => { if (h === C) hear(); look(id); };
  /** It is saved (a = the answer): one green line in its place, and the circle of the student turns. */
  function end(h, id, r, t, back, to, a) {
    h.done.set(id, { t, back, to, r, at: Date.now(), was: (a.state || {}).at }); if (h.o && h.o.id === id) h.o = null; here(h, id, ''); if (!h.el.isConnected || !h.el.getClientRects().length) note(t); news(h, id); circle(to);
  }
  const circle = (to) => { if (!to) return; window.TodayList.again(to); if (C && window.SynLine) SynLine.look(); };

  // ---- what a tap does. A promise = the server is asked: the button says so, and all others wait ----
  /** The file is open now. On the card it stands beside the booking of the card, also when the software thought of another one first. */
  function begin(h, r, way = 'more') {
    const mine = h === C && r.case !== 'pick' && r.maybe.find((b) => b.booking === C.id), found = mine && (r.case === 'find' || mine !== r.maybe[0]) ? mine : null, f = file(r.id);
    h.o = { id: r.id, r, way, q: '', found, find: !h.dry && !!r.kind && !found && !about(r).length }; h.check = ''; if (!r.kind) return;
    for (const x of Object.values((f.look || {}).by || {})) if (x.number) delete x.number; need(r.id);   // "Not used before" can be old: a colleague may have filed the same number since then
  }
  /** The keyboard goes to this place of the file, and the file comes into view. The first place that is there counts. */
  const here = (h, id, ...at) => { h.see = true; h.focus = at.map((x) => `[data-id="${CSS.escape(id)}"]${x}`); }, field = ' [data-do="q"]';
  const DO = {
    open(h, id, r, way) { begin(h, r, way); here(h, id, h.o.find ? field : ''); },
    close(h, id) { const w = h.o.way; h.o = null; h.shut = true; here(h, id, ...[w, 'more', 'line'].map((x) => ` [data-do="open ${x}"]`)); },
    async put(h, id, r, to) { const b = [h.o && h.o.id === id && h.o.found, ...r.maybe].find((x) => x && x.booking === to), is = ((file(id).look || {}).by || {})[to] || {}, a = await send(h, id, { do: 'put', booking: to, sign: b.sign, used: is.number === false }); if (a) end(h, id, r, `Filed. ${first(b)}'s online course is done.`, 'undo', to, a); },
    async no(h, id, r) { const a = await send(h, id, { do: 'no' }); if (a) end(h, id, r, 'Taken off the list.', 'undo', '', a); },
    async undo(h, id, r) {
      const d = h.done.get(id); if (!(await send(h, id, { do: 'undo', at: d.was }))) return; await (h === C ? (look(), hear()) : look()); h.done.delete(id); circle(d.to);
      const now = h.list.find((x) => x.id === id) || r; if (h === S) { S.rows.set(id, now); if (now.asked) return; } begin(h, now); h.o.back = true; here(h, id, h.o.find ? field : '');
    },
    async wrong(h, id, r) { const a = await send(h, id, { do: 'undo', booking: C.id }); if (a) end(h, id, r, 'Taken off. It waits in Certificates to check.', 'refile', C.id, a); },
    async refile(h, id) {                                                          // Undo after "Wrong file"
      const { to } = h.done.get(id), a = await need(id, to), b = a.look && a.look.booking; if (!b) { if (a.ok) h.done.delete(id); note(why(a), null, true); return news(h, id); }
      if (!(await send(h, id, { do: 'put', booking: to, sign: b.sign }))) return; h.done.delete(id); here(h, id, ''); await hear(); look(); circle(to);
    },
    ask(h, id, r) {
      const b = r.maybe[0]; if (h === C) { const x = C.el.querySelector('[data-step="course"] :is([data-msg],.off)'); if (x) x.click(); return undefined; }
      S.from = id; return how.open({ id: b.booking, name: b.name, email: '?', d: b.day, t: b.time }, 'course');
    },
    find(h, id) { h.o.find = true; here(h, id, field); }, back(h, id) { h.o.find = false; here(h, id, ' [data-do="find"]'); },
    async pick(h, id, r, to) { const a = await need(id, to), b = a.look && a.look.booking; if (!b) { note(why(a), null, true); if (a.ok) news(h, id); return; } if (h.o) { h.o.found = b; h.o.find = false; here(h, id, ''); } },
    check(h, id) { h.check = h.check === id ? '' : id; h.copied = ''; h.see = !!h.check; }, async checked(h, id) { if (!(await send(h, id, { do: 'checked' }))) return; if (h === C) await hear(); await need(id); h.check = ''; here(h, id, ' [data-do="check"]'); },
    async copy(h, id, r, i) { const c = (file(id).look || {}).check || r.read.check; h.copied = (await copy(c.fields[+i].value)) ? `${id} ${i}` : ''; if (!h.copied) note('The browser did not let us copy. Select the words and copy them.'); },
    async link(h, id) { const a = await send(h, id, { do: 'link', booking: C.id }), url = a && safe(a.url); if (url) h.link = { id, url, until: a.until, ok: await copy(url) }; },
    async again(h, id) { const f = file(id); Object.assign(f, { src: '', state: '', tries: 0 }); await need(id); }, other(h, id) { h.pick = id; },
    all() { S.all = !S.all; }, asks() { S.some = !S.some; }, q() {}, url(h, id, r, x, b) { b.select(); },
  };
  function fin(h, id) { h.busy = ''; draw(h, id); if (h.see) bring(h, id); h.see = false; }
  /** The whole file comes into view, or its top when it is higher than the screen. The search field on a phone: the keyboard takes the lower half of the screen. */
  function bring(h, id) {
    const e = h.box && [...h.box.children].find((x) => x.dataset.id === id), go = (x, block) => x.scrollIntoView({ block, behavior: 'instant' }); if (!e) return; const part = e.querySelector('.ct-part'), q = innerWidth < 701 && e.querySelector('.ct-find');
    if (part) go(part, 'nearest'); else { go(e, e.offsetHeight > innerHeight - 110 ? 'start' : 'nearest'); if (q && q.getBoundingClientRect().top > innerHeight / 2) go(q, 'start'); } if (h.o) h.o.y = scrollY;
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
  function click(e) {
    const h = C && C.node.contains(e.target) ? C : S; if (!h) return; h.hand = Date.now(); if (h === C) e.stopPropagation(); const b = e.target.closest('[data-do],a'), li = [...h.box.children].find((x) => x.contains(e.target)); if (!li) return;
    const again = b && e.detail > 1 && b === h.hit, words = !b && li.kind === 'row' && e.target.closest('.ct-when,.ct-who,.ct-say') && !String(getSelection()); h.hit = b; if ((!b && !words) || (b && b.nodeName === 'INPUT' && b.dataset.do === 'q')) return;
    if (again || (e.detail && Date.now() < h.until)) return e.preventDefault(); if (h.busy) { e.preventDefault(); return note('One moment.'); }                 // the second tap of a double tap, or something just moved under the finger
    if (b && b.nodeName === 'A') return; const id = li.dataset.id, key = b ? b.dataset.do : 'open more', [what, x] = key.split(' '), job = DO[what](h, id, li.r, x, b);
    if (!job) return fin(h, id); h.busy = `${id} ${key}`; draw(h, id); job.catch(() => 0).then(() => fin(h, id));
  }
  const type = (e) => { const h = C && C.node.contains(e.target) ? C : S; if (e.target.dataset.do !== 'q' || !h.o) return; h.o.q = e.target.value; draw(h, h.o.id); h.until = Math.min(h.until, Date.now() + 400); };   // what comes under the field while she types is what she waits for
  function wire(el) { el.onclick = click; el.oninput = type; el.addEventListener('load', seen, true); el.addEventListener('error', seen, true); el.onkeydown = (e) => { if (e.key !== 'Enter' || e.target.dataset.do !== 'q') return; e.preventDefault(); const x = el.querySelectorAll('.ct-hit'); if (x.length === 1 && !e.repeat) x[0].click(); }; }
  document.addEventListener('keydown', (e) => {                                      // Escape closes the open file. On the card only the search, then the card itself
    if (e.key !== 'Escape' || !how) return; const h = how.card() ? C : S; if (!h || !h.o || h.busy || (h === C && !(h.o.find && about(h.o.r).length && h.node.contains(document.activeElement)))) return;
    e.stopPropagation(); const { id } = h.o; DO[h === C ? 'back' : 'close'](h, id); fin(h, id);
  }, true);

  // ---- staying fresh ----
  function tick() {
    if (S && !S.el.isConnected) S = null; if (!how) return; if (away()) { out = true; return; } const back = out, on = C && C.el.getClientRects().length ? [C.o && C.o.id, ...C.files.map((x) => x.id)] : []; out = false;
    for (const id of [S && S.o && S.o.id, ...on]) { const f = id && file(id); if (f && f.url && Date.now() - f.at > 4 * MIN && Date.now() - f.tried > MIN / 2) need(id); }                        // a tap on the picture opens the file: that link must be good
    if (!S) return; const age = Date.now() - S.asked; if (S.late || (S.due && calm())) paint(); if (none ? age > 30 * MIN : age >= MIN || (back && age > 3000)) look();
  }
  setInterval(tick, 1000); document.addEventListener('visibilitychange', tick); addEventListener('online', () => { if (S && S.down) look(); });

  return {
    start(el, h) { how = h; S = el && host({ el, on: '', bad: false, rows: new Map(), ids: [], asks: [], more: 0, auto: 0, all: false, some: false, down: 0, due: false, late: false, mine: new Set(), want: new Set(), from: '', told: '' }); if (el) { wire(el); look(); } },
    look: () => look(), again(busy) { const id = S && S.from; if (!S) return; S.from = ''; if (none) return; look(id); if (busy) setTimeout(() => look(id), 6000); },                       // a message that was just going out: the server knows it a little later
    fill() { P = null; for (const h of [S, C]) if (h && h.o && h.o.find) draw(h, h.o.id); },
    waits(id) { const r = S && S.box && !S.dry && waiting().map((x) => S.rows.get(x)).find((x) => x.case !== 'find' && x.maybe.some((b) => b.booking === id)); return !r ? '' : `${r.case === 'ask' ? 'A file' : 'A certificate'} came in. Look above.`; },
    show(id) { const r = waiting().map((x) => S.rows.get(x)).find((x) => x.case !== 'find' && x.maybe.some((b) => b.booking === id)); if (!r) return void window.TodayList.fill(); if (S.busy) return void note('One moment.'); DO.open(S, r.id, r, 'more'); fin(S, r.id); },
    card(el, id, cls) {
      if (!how || !id) return; if (!C || C.el !== el || C.id !== id) { C = host({ el, id, cls, node: make('<div class="ct-card"><div class="ct-l" role="list"></div></div>'), files: [], link: null, pick: '', shut: !!S && !!S.from, shy: 0 }); C.box = C.node.firstElementChild; wire(C.node); hear(); } else if (cls && !C.busy && Date.now() - C.asked > 50000) hear();
      C.cls = cls || C.cls; hang();
    },
    busy: () => !!C && C.node.isConnected && (!!C.busy || (document.activeElement.dataset.do === 'q' && C.node.contains(document.activeElement))),
  };
})(window.TodayList && TodayList.kit);
