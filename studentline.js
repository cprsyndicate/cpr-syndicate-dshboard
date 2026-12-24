/* The 7-step line on a student card: where one paid class stands, and the six messages the team can send again.
   Design 1 "On the line" (2026-12-23). The server decides everything (cpr-syndicate-renewals: api/student.js, lib/student.js);
   this file draws it and sends the taps.
     SynLine.open(el, { list: [{ id, d, t, course, place, when, label }], i, name, send }, call, onLog)   call(method, data) -> the answer as an object. name = the name on the card. send = open the box of this message right away ('entry')
     SynLine.close()
     SynLine.toast(text, undo, long)   the small note at the bottom, also for the list of today (todaylist.js)      SynLine.calm()   takes the note away, but bad news (long) stays
   Gold button = helps most right now. White = can go out too. Grey words with a lock = not now, a tap says why. A tap on a circle = step done. */
window.SynLine = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n) => `<i class="i i-${n}" aria-hidden="true"></i>`, low = (t) => t[0].toLowerCase() + t.slice(1), up = (t) => t[0].toUpperCase() + t.slice(1), soft = (t) => (/^(GoHighLevel|[A-Z]{2})/.test(t) ? t : low(t));
  const time = (t) => esc(t).replace(/ ([AP]M)/g, '\u00a0$1');                    // "2:20" and "PM" stay together
  const AT = { booked: 'details', course: 'course', way: 'entry', class: 'zoom', waiver: 'waiver', card: 'card' };   // step of the line -> its message
  const phone = (p) => { const s = String(p || ''), d = s.replace(/\D/g, '').replace(/^1{1,2}(?=\d{10}$)/, ''); return d.length === 10 && !/\+\D*[02-9]/.test(s) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s; };
  const plain = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const verb = (m) => (m.first ? 'Send' : 'Resend'), NEW = '+';
  let S = null, tt, runs = 0, bad = false;                                         // bad = the last small note was bad news

  // ---- time: the class city first, then the time where you are ----
  const day = (ms, tz) => new Intl.DateTimeFormat('en-CA', { ...(tz ? { timeZone: tz } : {}), year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
  const fmt = (ms, tz, o) => new Intl.DateTimeFormat('en-US', { ...(tz ? { timeZone: tz } : {}), ...o }).format(ms).replace(/[\u202f\u00a0]/g, ' ');
  function when(c) {
    const now = Date.now(), t = { hour: 'numeric', minute: '2-digit' }, n = Math.round((Date.parse(day(c.start, c.tz)) - Date.parse(day(now, c.tz))) / 864e5);
    const d = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fmt(c.start, c.tz, { weekday: 'short', month: 'short', day: 'numeric', ...(day(c.start, c.tz).slice(0, 4) !== day(now, c.tz).slice(0, 4) ? { year: 'numeric' } : {}) });
    const here = fmt(c.start, null, t), same = here === fmt(c.start, c.tz, t) && day(c.start) === day(c.start, c.tz);
    return `${d}, ${time(fmt(c.start, c.tz, t))}${same ? '' : ` <span>(${day(c.start) === day(c.start, c.tz) ? '' : `${fmt(c.start, null, { month: 'short', day: 'numeric' })}, `}${time(here)} for you)</span>`}`;
  }

  // ---- the small note at the bottom ----
  const away = () => { try { return document.hidden || (!!window.frameElement && !window.frameElement.getClientRects().length); } catch { return document.hidden; } };   // another tab of the dashboard is open
  const hush = () => { const e = document.getElementById('slToast'); if (e) e.classList.remove('on'); };
  const calm = () => { if (!bad) hush(); };                                         // a box that opened by itself does not wipe away "the text did not go out"
  function toast(text, undo, long) {
    bad = !!long;
    let e = document.getElementById('slToast'); if (!e) { e = document.createElement('div'); e.id = 'slToast'; e.className = 'sl-toast'; e.setAttribute('role', 'status'); e.onclick = hush; document.body.appendChild(e); }
    e.textContent = text; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = () => { e.classList.remove('on'); undo(); }; e.appendChild(b); }
    const wait = () => { tt = long && away() ? setTimeout(wait, 1000) : setTimeout(() => (long && away() ? wait() : e.classList.remove('on')), long ? 12000 : undo ? 7000 : 4500); };   // long = bad news: it stays until she is back
    e.classList.add('on'); clearTimeout(tt); wait();
  }

  // ---- drawing ----
  const picker = () => (S.list.length < 2 ? '' : `<label class="sl-pick"><span>Class</span><select class="field" data-pick>${S.list.map((x, i) => `<option value="${i}"${i === S.i ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>`);
  const field = (label, name, v, more = '') => `<label class="f">${label}<input class="field" data-f="${name}" value="${esc(v)}" autocomplete="off" ${more}></label>`;

  function zoomBox() {
    const z = S.zoom, saved = S.g.zoom || [];
    return `<div class="sl-form">${saved.length ? `<label class="f wide">Instructor<select class="field" data-z><option value="">Pick a name</option>${saved.map((x) => `<option${x.name === z.pick ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="${NEW}"${z.pick === NEW ? ' selected' : ''}>Someone else</option></select></label>` : ''}
      ${!saved.length || z.pick === NEW ? field('Name of the instructor', 'name', z.name, 'maxlength="40"').replace('class="f"', 'class="f wide"') : ''}${field('Meeting ID', 'zid', z.zid, 'inputmode="numeric" maxlength="16"')}${field('Passcode', 'zpass', z.zpass, 'maxlength="20" autocapitalize="off" spellcheck="false"')}</div>`;
  }
  const fill = (t, f = (x) => x) => t.replace('[number]', () => f(S.zoom.zid.trim()) || '[number]').replace('[passcode]', () => f(S.zoom.zpass.trim()) || '[passcode]');
  const tick = (k, text, can, more = '') => `<div class="t"><label><input type="checkbox" data-how="${k}"${S.how[k] && can ? ' checked' : ''}${can ? '' : ' disabled'}> <span>${text}</span></label>${more}</div>`;

  /** The yellow box right under the step: who gets it, Send now, then the exact words. */
  function box(k) {
    const { student: st, texts } = S.g, m = S.g.msgs[k], tel = esc(phone(st.phone)), only = !texts && !S.busy;
    const text = !st.canText ? tick('text', st.phone ? `No text: ${tel} is not a US number` : 'No text: no phone number', false) : texts ? tick('text', `Text to ${tel}`, true) : `<div class="t"><span class="no">Text to ${tel}</span><button type="button" class="btn" data-copy>Copy the text</button></div>`;
    const mail = S.edit ? `${tick('email', 'Email, this time only to', true)}<input class="field to" type="email" data-f="to" value="${esc(S.to)}" placeholder="name@example.com" aria-label="Email address, this time only" autocomplete="off">` : tick('email', st.email ? `Email to ${esc(st.email)}` : 'No email address', !!st.email, '<button type="button" class="ln" data-edit>Change</button>');
    const btns = S.ask ? `${S.msg ? `<p class="bad" role="alert">${esc(S.msg)}</p>` : ''}<p class="q" role="alert">${esc(S.ask.map((x) => x.text).join(' '))}</p><div class="btns"><button type="button" class="btn pri" data-send="yes">Yes, send it</button>${S.how.text && S.how.email && S.ask.some((x) => x.k === 'night') ? '<button type="button" class="btn" data-send="mail">Only the email</button>' : ''}<button type="button" class="btn" data-cancel>Cancel</button></div>`
      : `${S.info ? `<p class="good" role="status">${esc(S.info)}</p>` : ''}${S.msg ? `<p class="bad" role="alert">${esc(S.msg)}</p>` : ''}<div class="btns">${S.half ? '' : `<button type="button" class="btn pri" data-send${S.busy ? ' disabled' : ''}>${S.busy ? 'Sending' : only ? 'Send the email' : 'Send now'}</button>`}${S.msg && S.paste ? '<button type="button" class="btn" data-copy>Copy the text</button>' : ''}<button type="button" class="btn" data-cancel${S.busy ? ' disabled' : ''}>${S.half ? 'Close' : 'Cancel'}</button></div>`;
    const note = k === 'entry' && S.g.room.note ? `<p class="note">${icon('warn')}<span><b>For you, not for the student:</b> ${esc(S.g.room.note)}</span></p>` : '';
    return `<div class="sl-ask" role="group" aria-label="${verb(m)}: ${esc(m.t)}">${text}${mail}${k === 'zoom' ? zoomBox() : ''}${note}${btns}
      ${st.canText ? `<div class="words" tabindex="0" aria-label="The words that go out">${esc(k === 'zoom' ? fill(m.text) : m.text)}</div>` : ''}
      <div class="more"><button type="button" class="ln" data-mail>See the email</button>${k === 'entry' ? '<button type="button" class="ln" data-room>Code changed? Fix it here</button>' : ''}</div></div>`;
  }
  /** The way into this room, for every student. */
  function roomBox() {
    const r = S.room, n = S.g.room;
    return `<div class="sl-ask" role="group" aria-label="How to get into ${esc(n.name)}"><h5>How to get into ${esc(n.name)}</h5><p>For every student of this room. Nothing goes out until you press Send now.</p>${n.moved ? `<p class="note">${icon('warn')}<span>The booking system has a new address for this room: ${esc(n.auto)}. The messages use it now. Before it was: ${esc(n.place)}</span></p>` : ''}
      <div class="sl-form">${field('Video link', 'video', r.video, 'inputmode="url" placeholder="https://youtu.be/..."').replace('class="f"', 'class="f wide"')}
      <div class="f wide">Codes${r.codes.map((c, i) => `<div class="code"><input class="field" data-c="${i}:l" value="${esc(c.l)}" placeholder="Door code" aria-label="Name of code ${i + 1}" maxlength="40"><input class="field" data-c="${i}:c" value="${esc(c.c)}" placeholder="1234" aria-label="Code ${i + 1}" maxlength="24" autocomplete="off"><button type="button" class="btn" data-less="${i}" aria-label="Remove ${esc(c.l || 'this code')}">${icon('x')}</button></div>`).join('')}<button type="button" class="btn" data-more>${icon('plus')}Add a code</button></div>
      <div class="t wide" data-oldrow${r.video.trim() && r.codes.some((c) => c.c.trim()) ? '' : ' hidden'}><label><input type="checkbox" data-old${r.old ? ' checked' : ''}> <span>The video shows an old code</span></label></div>
      <label class="f wide">Steps, one per line. They go out when there is no video<textarea class="field" data-f="steps" rows="4">${esc(r.steps)}</textarea></label>
      ${field('Address in the messages', 'place', r.place, `maxlength="160" placeholder="${esc(n.auto || '')}"`).replace('class="f"', 'class="f wide"')}
      ${field('Note for the team, students never see it', 'note', r.note, 'maxlength="300"').replace('class="f"', 'class="f wide"')}</div>
      ${S.msg ? `<p class="bad" role="alert">${esc(S.msg)}</p>` : ''}<div class="btns"><button type="button" class="btn pri" data-save${S.busy ? ' disabled' : ''}>${S.busy ? 'Saving' : 'Save'}</button><button type="button" class="btn" data-cancel${S.busy ? ' disabled' : ''}>Cancel</button></div>${n.at ? `<p class="ago">Last changed ${time(fmt(n.at, null, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${n.by ? `, by ${esc(n.by)}` : ''}</p>` : ''}</div>`;
  }

  function step(s) {
    const g = S.g, k = AT[s.k], m = k && g.msgs[k], open = S.open === k && !!k, fresh = !!S.fresh[k];
    if (s.none && !(m && m.ready && k === 'card')) return '';                       // a class from before the line: what nobody knows stays away
    const dot = s.tap ? `<button type="button" class="dot" ${s.wait ? `data-why="${esc(s.wait)}"` : `data-tap="${s.tap}" data-on="${s.on ? 0 : 1}"`} aria-pressed="${!!s.on}" aria-label="${esc(s.label)}: ${s.on ? 'done. Tap to open it again' : 'not done. Tap when it is done'}"></button>` : '<i class="dot"></i>';
    const head = (t, c = '') => `<b>${esc(s.label)}</b><span class="s${c}">${time(t)}</span>`, li = (h, c = '') => `<li class="${s.state}${c}" data-step="${s.k}">${dot}${h}</li>`;
    const go = (attr, main, words, x = '') => `<button type="button" class="btn go${main ? ' pri' : ''}" ${attr}${x}>${words}</button>`;
    if (!m) return li(head(s.text));                                                // Skills check has no message
    const text = k !== 'zoom' || !m.ready ? s.text : m.last === 'Not sent yet' ? 'Zoom link not sent yet' : /^Sent/.test(m.last) ? `Zoom link ${low(m.last)}` : m.last;
    if (m.ready) return li(`${head(text, fresh ? ' fresh' : '')}<button type="button" class="btn go${m.main && !S.open ? (fresh ? ' soft' : ' pri') : ''}" data-msg="${k}" aria-expanded="${open}"><span>${verb(m)} <span class="n">${k === 'zoom' ? esc(m.t) : esc(low(m.t))}</span></span></button>${open ? (S.room ? roomBox() : box(k)) : ''}`, ' live');
    if (m.mark) return li(head(text) + go('data-tap="card" data-on="1"', m.main && !S.open, 'Mark as sent'), ' live');
    if (m.fix) return li(`${head(text)}${go('data-room', false, '<span>Add <span class="n">how to get in</span></span>', ` aria-expanded="${open}"`)}${open ? roomBox() : ''}`, ' live');
    return li(`<button type="button" class="off" data-why="${esc(m.why)}" aria-disabled="true">${head(text)}<span class="k">${m.t === s.label ? '' : esc(m.t)}${icon('lock')}</span></button>`);
  }

  function spot() {
    const a = document.activeElement; if (!a || !S.el.contains(a)) return '';
    const k = ['data-pick', 'data-msg', 'data-tap', 'data-room', 'data-send', 'data-save', 'data-do'].find((n) => a.hasAttribute(n)), li = a.closest('li');
    return k ? `[${k}${a.getAttribute(k) ? `="${a.getAttribute(k)}"` : ''}]` : li && !a.closest('.sl-ask') ? `[data-step="${li.dataset.step}"] .${a.className.split(' ')[0]}` : '';
  }
  function draw(focus = spot()) {
    const g = S.g, x = S.list[S.i], el = S.el; el.setAttribute('aria-busy', String(!g && !S.err));
    const other = g && S.name && plain(g.student.name) !== plain(S.name) ? `<b>This class: ${esc(g.student.name)}</b><br>` : '';   // a parent books two children with one email
    const top = (a, b) => `${S.note ? `<p class="sl-other">${icon('warn')}<span>${esc(S.note)}</span></p>` : ''}<p class="cw">${other}${S.list.length < 2 ? `<b>${esc(a)}</b>, ${esc(x.place)}<br>` : ''}${b}</p>`;   // with two or more classes the list above names the class
    if (S.err) el.innerHTML = `${picker()}${top(x.course, esc(x.when))}<div class="sl-err"><p>${esc(S.err)}</p>${S.gone ? '' : '<button type="button" class="btn" data-again>Try again</button>'}</div>`;
    else if (!g) el.innerHTML = `${picker()}${top(x.course, esc(x.when))}<div class="sl-wait" role="status"><span>Loading the steps</span>${'<i></i>'.repeat(7)}</div>`;
    else {
      const done = g.steps.filter((s) => s.on).length, all = g.steps.every((s) => s.on), old = g.cls.old && g.cls.over;
      el.innerHTML = `${picker()}${top(g.cls.course, when(g.cls))}
        <h4 class="say">${g.need.map((t) => `<span>${esc(t)}</span>`).join(' ')}</h4>
        <ol class="sl${all ? ' all' : ''}" aria-label="${done} of 7 steps done">${g.steps.map(step).join('')}</ol>${all || old ? '' : '<p class="sl-hint">Tap a circle when a step is done.</p>'}`;
    }
    if (window.Certs) Certs.card(el, x.id, g && !S.err ? g.cls : null);                // the file of the online course stands in its step (certs.js)
    if (focus) { const e = el.querySelector(focus); if (e) { e.focus({ preventScroll: true }); if (e.matches('[data-send],[data-save]')) S.at = performance.now(); } }
  }

  // ---- talking to the server ----
  async function load(quiet) {
    const s = S, run = s.run, id = s.list[s.i].id, was = s.g; let g;
    try { g = await s.call('GET', { booking: id }, quiet); } catch (e) { g = { reason: e.message }; }
    if (S !== s || s.run !== run) return;                                           // another class or student is open by now
    const gone = !!(g && g.gone); if (quiet && !gone && (s.open || s.busy || s.g !== was || !g || !g.ok || (window.Certs && Certs.busy()))) return;   // someone is typing, or a tap was faster: look again in a minute
    if (!g || !g.ok) { if (gone) shut(); s.err = (g && g.reason) || 'This could not be loaded. Try again in a minute.'; s.gone = gone; if (!s.g && !gone && s.onLog) s.onLog([], null); return draw(); }   // null: no steps here, the page shows its own button again
    s.err = ''; take(g); if (s.send) wish(s.send);
  }
  /** The list of today asked for the box of one message. Only when it can still go out, and only while nobody does something else on the card. */
  function wish(k) { const m = S.g.msgs[k], a = document.activeElement; S.send = ''; if (!m || !m.ready || S.open || (a && !a.contains(S.el))) return; unfold(k); see(calm); const x = S.el.querySelector('.sl-ask'); x.tabIndex = -1; x.focus({ preventScroll: true }); }   // the keyboard stands on the box, not on Send now: one more Enter, or the space bar, must not send words that nobody read
  function take(g, focus) {
    const x = S.list[S.i], c = g.cls, f = (o) => fmt(c.start, c.tz, o), when = `${f({ month: 'short', day: 'numeric', year: 'numeric' })}, ${f({ hour: 'numeric', minute: '2-digit' })}`; Object.assign(x, { d: c.day, t: f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), place: c.place, when, label: `${x.who || ''}${x.course}, ${c.place}, ${when}` });   // moved meanwhile: the list at the top says the new day too
    S.g = g; if (S.onLog) S.onLog(g.sent, g); draw(focus);
  }
  const shut = () => { S.open = ''; S.ask = null; S.msg = S.info = ''; S.yes = []; S.room = null; S.edit = false; S.half = false; S.paste = false; };
  const lost = (r) => { shut(); S.err = r.reason; S.gone = true; draw(); };          // cancelled or not paid any more: no steps, no buttons
  /** Typed into the way in, not saved yet. */
  const dirty = () => {
    const r = S && S.room, n = r && S.g.room, codes = (x) => x.filter((c) => c.l.trim() || c.c.trim()).map((c) => `${c.l.trim()}=${c.c.trim()}`).join('|');
    return !!r && (!!r.touched || r.video.trim() !== n.video || r.note.trim() !== (n.note || '') || r.place.trim() !== (n.moved ? '' : n.place || '') || r.steps.trim() !== n.steps.join('\n') || codes(r.codes) !== codes(n.codes));
  };
  const unfold = (k) => { S.open = k; S.how = { text: true, email: true }; S.to = S.g.student.email; draw('[data-send]'); };
  function show(i, keep) { if (!keep) S.note = S.send = ''; S.i = i; S.run = ++runs; S.g = null; S.err = ''; S.fresh = {}; S.busy = false; shut(); draw(); load(); }

  async function tap(k, on, undo) {
    if (S.busy) return; const s = S, was = s.g.steps.find((x) => x.tap === k), run = s.run, first = s.g.student.first, here = k === 'passed' && on && !s.g.steps.find((x) => x.tap === 'here').on; s.busy = true;   // Skills check also marks In class: Undo takes both back
    let r; try { r = await s.call('POST', { action: 'step', booking: s.g.cls.id, step: k, on }); } catch (e) { r = { reason: e.message }; }
    if (S !== s || s.run !== run) { if (!r.ok) toast(`${first}: ${was.label} was not saved. ${r.reason || 'Try again.'}`, null, true); return; }
    s.busy = false;
    if (r.gone) return lost(r); if (!r.ok) { if (r.state) take(r.state); return toast(r.reason || 'Not saved. Try again.'); }
    if (s.open && !s.room && !r.msgs[s.open].ready) shut();                          // the message of this step is not needed any more
    take(r, `[data-tap="${k}"]`); const back = async () => { if (S !== s || s.run !== run) return; await tap(k, !on, true); if (here && S === s && s.run === run) await tap('here', false, true); };
    const now = r.steps.find((x) => x.tap === k); if (now && now.on !== on) return toast(`${was.label} was not saved. Tap the circle again.`);   // say only what the server says
    if (!undo) toast(on ? `${was.label}: done.` : `${was.label}: not done.`, back);
  }
  async function send(yes) {
    const s = S, k = s.open, m = s.g.msgs[k], first = s.g.student.first, how = ['text', 'email'].filter((x) => s.how[x] && (x === 'text' ? s.g.texts && s.g.student.canText : s.edit || s.g.student.email)), run = s.run;
    if (s.busy) return; if (!how.length) { s.msg = s.g.texts ? 'Pick text or email first.' : 'Tick the email first.'; return draw('[data-send]'); }
    if (s.edit && how.includes('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.to.trim())) { s.msg = s.to.trim() ? 'The email address does not look right.' : 'Type the email address, or take the tick off.'; return draw('[data-f="to"]'); }
    if (k === 'zoom') { const z = s.zoom, need = !z.name.trim() ? 'Who is the instructor?' : z.zid.replace(/\D/g, '').length < 9 ? 'The Meeting ID has 9 to 11 numbers.' : !z.zpass.trim() ? 'Type the passcode.' : /\s/.test(z.zpass.trim()) ? 'The passcode has no spaces. Type only the passcode.' : ''; if (need) { s.msg = need; return draw(z.name.trim() ? (z.zid.replace(/\D/g, '').length < 9 ? '[data-f="zid"]' : '[data-f="zpass"]') : '[data-z],[data-f="name"]'); } }
    if (yes && s.ask) s.yes = [...new Set([...s.yes, ...s.ask.map((x) => x.k)])];
    s.ask = null; s.msg = s.info = ''; s.half = s.paste = false; s.busy = true; draw();
    let r; try { r = await s.call('POST', { action: 'send', booking: s.g.cls.id, k, how, v: m.v, seen: m.at, yes: s.yes, ...(s.edit ? { to: s.to.trim() } : {}), ...(k === 'zoom' ? { zoom: { name: s.zoom.name, zid: s.zoom.zid, zpass: s.zoom.zpass } } : {}) }); }
    catch (e) { r = { reason: `${e.message} Open the student again and look at History before you send it again.`, cut: true }; }
    if (S !== s || s.run !== run) {                                                 // the card was closed, or shows another class by now: still say how it ended
      const no = how.filter((x) => !(r.done && r.done[x] && r.done[x].ok)), what = `${first}: ${m.said || m.t}`; if (!no.length) return toast(`${what} was sent.`);
      if (r.ask) return toast(`${what} did not go out. It needs a yes from you. Open the card again.`, null, true);
      const d = r.done || {}, dk = no.filter((x) => r.cut || (d[x] && d[x].unsure)), out = no.filter((x) => !dk.includes(x)), both = (l) => l.join(' and the ');   // dk = no clear answer, it may be out
      return toast([out.length && `${what}, the ${both(out)} did not go out. ${(d[out[0]] && d[out[0]].reason) || r.reason || ''}`, dk.length && `${out.length ? '' : `${what}: `}${out.length ? 'We' : 'we'} do not know if the ${both(dk)} went out. Open the card and look at History.`].filter(Boolean).join(' '), null, true);
    }
    s.busy = false; if (r.gone) return lost(r);
    if (r.ask) { s.ask = r.ask; draw('[data-send]'); return see(); }
    const d = r.done || {}, ok = how.filter((x) => d[x] && d[x].ok), no = how.filter((x) => d[x] && !d[x].ok), words = { text: 'text', email: 'email' };
    // the text did not go out: a landline or STOP = call. No clear answer = look first, never tick it again by ourselves. Everything else = try again or paste it by hand
    const tx = d.text && !d.text.ok ? d.text : null; s.paste = !!tx && !tx.unsure && !tx.call;
    if (!r.ok) { if (r.state) { s.g = r.state; if (s.onLog) s.onLog(s.g.sent, s.g); if (!s.g.msgs[k].ready) { shut(); take(s.g); return toast(r.reason); } } s.msg = r.reason || 'It did not go out. Try again.'; if (tx && tx.call) { s.how.text = false; s.half = !s.how.email; } draw('[data-send],[data-cancel]'); return see(); }
    s.fresh[k] = true;
    if (no.length) {                                                                // one went out, the other did not: say it, and offer only the other one again
      const w = no[0], x = d[w], more = !x.unsure && !x.call; s.how = { text: more && w === 'text', email: more && w === 'email' }; s.half = !more; s.yes = more ? r.yes || [] : [];
      s.msg = `${up(words[ok[0]])} sent. ${x.unsure ? `We do not know if the ${words[w]} went out. ${w === 'text' ? 'Look in GoHighLevel first.' : 'Ask the student first.'}` : `The ${words[w]} did not go out: ${soft(x.reason)}`}`; take(r, more ? '[data-send]' : '[data-cancel]'); return see();
    }
    shut(); s.how = { text: true, email: true }; take(r, `[data-msg="${k}"]`); const by = r.other ? (ok.length === 2 ? `, by text, and by email to ${r.to}` : ok[0] === 'email' ? `, by email to ${r.to}` : ', by text') : `, by ${ok.length === 2 ? 'text and email' : words[ok[0]]}`;
    toast(`${r.msgs[k].said} sent${r.other && ok[0] === 'email' ? '' : ` to ${first}`}${by}.${r.lost ? ' It could not be saved in History.' : ''}${r.zoomNew ? ` New Zoom numbers saved for ${r.zoomNew}.` : ''}`);
  }
  async function saveRoom() {
    const s = S, r = s.room, run = s.run; if (s.busy) return; s.busy = true; s.msg = ''; draw();
    let a; try { a = await s.call('POST', { action: 'room', booking: s.g.cls.id, rev: s.g.room.rev, room: { video: r.video, old: r.old, codes: r.codes, steps: r.steps.split('\n'), note: r.note, place: r.place } }); } catch (e) { a = { reason: e.message }; }
    if (S !== s || s.run !== run) return toast(a.ok ? `Saved for ${s.g.room.name}.` : `The way in for ${s.g.room.name} was not saved. ${a.reason || ''}`, null, !a.ok);
    s.busy = false; if (a.gone) return lost(a);
    if (a.late && a.state) { s.g = a.state; editRoom(); s.msg = 'A colleague just changed this room. What you typed was not saved. This is the new version.'; draw('[data-save]'); return see(); }
    if (!a.ok) { s.msg = a.reason || 'Not saved. Try again.'; draw('[data-save]'); return see(); }
    const codes = (x) => x.filter((c) => c.c.trim()).map((c) => c.c.trim()).join('|'), swapped = s.g.room.codes.length && codes(r.codes) !== codes(s.g.room.codes);
    const said = `Saved for ${a.room.name}.${swapped ? ' Who already got the old code today? Send it to them again.' : ''}`, more = a.msgs.entry.ready;
    s.room = null; s.msg = ''; s.info = more ? said : ''; if (!more) s.open = ''; take(a, '[data-send]'); if (more) see(); else toast(said);   // in the box, not on top of its button
  }
  const editRoom = () => { const r = S.g.room; S.open = 'entry'; S.ask = null; S.msg = S.info = ''; S.room = { video: r.video, old: !!r.old, note: r.note || '', place: r.moved ? '' : r.place || '', codes: r.codes.length ? r.codes.map((c) => ({ ...c })) : [{ l: '', c: '' }], steps: r.steps.join('\n') }; draw('[data-f="video"]'); };

  /** A code changed and the video is still the same one: it shows the old code. The tick sets itself until someone touches it. */
  function oldVideo() {
    const r = S.room, n = S.g.room, list = (x) => x.filter((c) => c.c.trim()).map((c) => c.c.trim()).join('|'), row = S.el.querySelector('[data-oldrow]');
    if (!r.touched) r.old = r.video.trim() === n.video && !!n.video && (n.old || (n.codes.length > 0 && list(r.codes) !== list(n.codes)));
    if (row) { row.hidden = !r.video.trim() || !r.codes.some((c) => c.c.trim()); row.querySelector('input').checked = r.old; }
  }
  async function copy() {
    const t = S.g.msgs[S.open].text, words = S.open === 'zoom' ? fill(t) : t; if (/\[(number|passcode)\]/.test(words)) { S.msg = 'Type the Meeting ID and the passcode first.'; return draw('[data-f="zid"]'); }
    let ok = false; try { await navigator.clipboard.writeText(words); ok = true; } catch { const a = document.createElement('textarea'); a.value = words; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { ok = document.execCommand('copy'); } catch {} a.remove(); }
    S.msg = ok ? '' : 'The browser did not let us copy. Select the words and copy them.'; S.info = ok ? `Copied. Paste it into your text to ${S.g.student.first} in GoHighLevel.` : ''; draw('[data-copy]'); if (!ok) return;   // in the box: a note at the bottom would lie on the next button
    const s = S, run = s.run, r = await s.call('POST', { action: 'copied', booking: s.g.cls.id, k: s.open }, true).catch(() => ({}));   // a colleague sees in History that this text is on its way
    if (S === s && s.run === run && r.ok && !s.busy) { const here = document.activeElement && document.activeElement.matches('[data-copy]'); if (here) take(r, '[data-copy]'); else { s.g = r; if (s.onLog) s.onLog(r.sent, r); } }
  }
  async function mail() {
    const s = S, k = s.open; let d = document.getElementById('slMail');
    if (!d) { d = document.createElement('dialog'); d.id = 'slMail'; d.className = 'sl-mail'; d.setAttribute('aria-labelledby', 'slMailT'); d.addEventListener('click', (e) => { if (e.detail < 2 && (e.target === d || e.target.closest('[data-x]'))) d.close(); }); d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.appendChild(d); }
    d.innerHTML = `<div class="h"><b id="slMailT">Loading the email</b><button type="button" class="btn" data-x>${icon('x')}Close</button></div>`; d.showModal(); const n = d.n = (d.n || 0) + 1;
    let r; try { r = await s.call('GET', { booking: s.g.cls.id, mail: k }); } catch (e) { r = { reason: e.message }; } if (!d.open || d.n !== n) return;                       // closed, or another email is asked for by now
    if (!r.ok) { d.querySelector('b').textContent = r.reason || 'The email could not be loaded.'; return; }
    d.querySelector('b').textContent = r.subject; const f = document.createElement('iframe'); f.title = 'The email'; f.setAttribute('sandbox', 'allow-same-origin'); f.onload = () => { try { f.style.height = `${f.contentDocument.documentElement.scrollHeight}px`; } catch {} };
    f.srcdoc = k === 'zoom' ? fill(r.html, esc) : r.html; d.appendChild(f);
  }

  // ---- taps ----
  function click(e) {
    const b = e.target.closest('button'); if (!b || !S || !S.el.contains(b)) return; const d = b.dataset, has = (n) => d[n] !== undefined;
    if (has('why')) { const c = S.list[S.i], late = b.className === 'off' && S.g.cls.over && ['booked', 'course'].includes(b.closest('li').dataset.step) && S.list.some((x) => `${x.d}${x.t}` > `${c.d}${c.t}`); return toast(late ? 'This class is over. Pick the next class at the top.' : d.why); }
    if (has('again')) return show(S.i);
    if (e.detail > 1 && ['msg', 'send', 'edit', 'cancel', 'room', 'mail', 'save'].some(has)) return;
    if (S.busy) return toast('One moment.');
    if (has('tap')) return tap(d.tap, d.on === '1');
    if (has('msg')) { const same = S.open === d.msg; shut(); if (same) return draw(`[data-msg="${d.msg}"]`); unfold(d.msg); return see(); }
    if (has('send')) { if (d.send === 'mail') S.how.text = false; return send(d.send === 'yes' || d.send === 'mail'); }
    if (has('cancel')) { const k = S.open; if (S.room && S.g.msgs.entry.ready) { S.room = null; S.msg = ''; return draw('[data-room]'); } shut(); return draw(`[data-msg="${k}"],[data-room]`); }
    if (has('edit')) { S.edit = true; S.how.email = true; draw('[data-f="to"]'); return S.el.querySelector('[data-f="to"]').select(); }   // typing replaces the old address
    if (has('copy')) return copy(); if (has('mail')) return mail(); if (has('save')) return saveRoom();
    if (has('room')) { editRoom(); return see(); }
    if (has('more')) { S.room.codes.push({ l: '', c: '' }); return draw(`[data-c="${S.room.codes.length - 1}:l"]`); }
    if (has('less')) { S.room.codes.splice(+d.less, 1); oldVideo(); return draw('[data-more]'); }
  }
  function see(off = hush) {
    off(); const x = S.el.querySelector('.sl-ask'), li = x && x.closest('li'), p = x && x.querySelector('.q,.bad'); if (p) { (p.nextElementSibling || p).scrollIntoView({ block: 'nearest' }); return p.scrollIntoView({ block: 'nearest' }); }
    if (li) li.scrollIntoView({ block: li.offsetHeight > innerHeight - 110 ? 'start' : 'nearest' });   // the whole box in view, or its top when it is longer than the screen
  }
  function input(e) {
    if (!S) return; const t = e.target, d = t.dataset;
    if (d.pick !== undefined) { if (e.type !== 'change') return; if (dirty() && !confirm('The new way in is not saved. Show the other class anyway?')) { t.value = String(S.i); return; } return show(+t.value); }
    if (d.how) { S.how[d.how] = t.checked; if (S.msg) { S.msg = ''; S.half = S.paste = false; draw(`[data-how="${d.how}"]`); } return; }
    if (d.old !== undefined) { S.room.old = t.checked; S.room.touched = true; return; }
    if (d.z !== undefined) { if (e.type !== 'change') return; const z = (S.g.zoom || []).find((x) => x.name === t.value); S.zoom = { pick: t.value, name: z ? z.name : '', zid: z ? z.zid : '', zpass: z ? z.zpass : '' }; S.msg = ''; return draw(t.value === NEW ? '[data-f="name"]' : '[data-z]'); }
    if (d.c) { const [i, k] = d.c.split(':'); S.room.codes[i][k] = t.value; return oldVideo(); }
    if (!d.f) return;
    if (d.f === 'to') S.to = t.value; else if (d.f === 'video' || d.f === 'steps' || d.f === 'note' || d.f === 'place') { S.room[d.f] = t.value; if (d.f === 'video') oldVideo(); }
    else { S.zoom[d.f] = t.value; const w = S.el.querySelector('.words'); if (w) w.textContent = fill(S.g.msgs.zoom.text); }
  }
  function key(e) {
    if (e.key !== 'Enter' || !S || !e.target.matches) return;
    if (e.repeat || (e.target.matches('[data-send],[data-save]') && performance.now() - S.at < 400)) return e.preventDefault();   // one press does one thing: a box that just opened is never sent by the same press
    if (e.target.matches && e.target.matches('.sl-form input,[data-f="to"]')) { e.preventDefault(); const b = S.el.querySelector('[data-save],[data-send]'); if (b) b.click(); }
  }
  document.addEventListener('keydown', (e) => {                                      // Escape closes only the yellow box, wherever the cursor stands
    const d = document.getElementById('slMail'); if (e.key !== 'Escape' || !S || !S.open || !S.el.isConnected || (d && d.open)) return;
    e.stopPropagation(); if (S.busy) return; if (dirty()) { S.msg = 'Not saved yet. Press Save, or Cancel to drop it.'; draw('[data-save]'); return see(); }
    const k = S.open; shut(); draw(`[data-msg="${k}"],[data-room]`);
  }, true);

  const fresh = () => { if (S && S.g && !document.hidden && !S.open && !S.busy && S.el.getClientRects().length) load(true); };   // a card that stays open keeps up with the clock, but not while another tab of the dashboard is in front
  setInterval(fresh, 60000); document.addEventListener('visibilitychange', fresh);
  return {
    toast, calm, now: () => (S ? S.list[S.i] : null), busy: () => !!(S && (S.open || S.busy)), unsaved: () => dirty(), look: () => { if (S && S.g) load(true); },   // for students.html: the class on the card, is someone at work in it, a new look now
    open(el, { list, i = 0, name = '', note = '', send = '' }, call, onLog) { S = { el, list, name, note, send, at: 0, call, onLog, i, run: 0, g: null, open: '', how: { text: true, email: true }, to: '', edit: false, zoom: { pick: '', name: '', zid: '', zpass: '' }, msg: '', info: '', ask: null, yes: [], fresh: {}, busy: false, half: false, paste: false, room: null, err: '' }; el.onclick = click; el.oninput = input; el.onchange = input; el.onkeydown = key; show(i, true); },
    close() { S = null; const t = document.getElementById('slToast'); if (t) t.classList.remove('on'); const d = document.getElementById('slMail'); if (d && d.open) d.close(); },
  };
})();
