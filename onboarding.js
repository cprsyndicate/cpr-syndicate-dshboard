// The Onboarding tab: the course for new service reps (owner 2026-12-22: modules, "they can't complete the current module until they finish all the questions and read all the curriculum").
// This file only draws. Where somebody is, what is right and what opens next is decided by the server: cpr-syndicate-renewals /api/onboard.
// THIS REPO IS PUBLIC: no lesson, question, answer, price or team rule may ever stand in it, not even as an example. All of that comes from the server after sign-in.
// Addresses: #page/<k>  #video/<id>  #quiz/<module>  #test  #team  and nothing = the line. So Back and reload work.
(() => {
const app = document.getElementById('app'), live = document.getElementById('say'), big = document.getElementById('big'), API = `${window.SYN_API || ''}/api/onboard`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, more = '') => `<i class="i i-${n} ${more}"></i>`, lock = ic('lock'), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let S = null, at = 0, turn = 0, drawn = 0, note = '', from = null, keys = null; const opened = new Set();   // S = what the server said last (at = when) · turn: only the newest view may draw · drawn = when it was drawn · note = one yellow line for the next view · from = the page a link came from

// ---- the server ----
async function call(q, post) {
  let r, d = {};
  try {
    r = await fetch(API + q, { method: post ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000), headers: { authorization: 'Bearer session', ...(post && { 'content-type': 'application/json' }) }, body: post && JSON.stringify(post) });
    if (r.status !== 401) d = await r.json().catch(() => ({}));
  } catch { throw Object.assign(new Error('This did not work. Check your internet and try again.'), { d }); }
  if (r.status === 401) { synSignedOut(); return new Promise(() => {}); }   // the window goes to the sign-in page
  if (!r.ok || !d.ok) throw Object.assign(new Error(d.reason || 'This did not work. Try again in a minute.'), { code: r.status, d });
  return d;
}
const keep = (s) => { S = s; at = Date.now(); }, state = async (fresh) => { if (!S || fresh) keep(await call('')); return S; };

// ---- drawing ----
const typing = () => { try { return parent !== window && !!parent.document.activeElement?.closest('input,textarea,select'); } catch { return false; } };   // somebody types in the dashboard around this page: leave the cursor there
function show(html, still) {   // still = the same view again: the place on the page stays
  app.innerHTML = html; keys = null; if (still) return; drawn = performance.now(); window.scrollTo(0, 0); const h = app.querySelector('h2'); if (h) { h.tabIndex = -1; if (!typing()) h.focus({ preventScroll: true }); }
}
const say = (t) => { live.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => { live.textContent = ''; }, 2600); };
const yellow = () => { const n = note; note = ''; return n ? `<p class="note" role="alert">${esc(n)}</p>` : ''; };
const go = (h) => { if (location.hash.slice(1) === h) route(); else location.hash = h; }, home = (why) => { note = why; S = null; history.replaceState(null, '', '#'); route(); };   // home = to the line instead of this address, so Back goes to the page before
/** Loads and draws one view. Locked or gone: back to the line, with the reason. Everything else: the reason and "Try again" */
async function open(view) {
  const my = ++turn, slow = setTimeout(() => { if (my === turn) app.innerHTML = '<div class="loading">Loading</div>'; }, 350);
  try { await view(() => my === turn); } catch (e) {
    clearTimeout(slow); if (my !== turn) return; if (!e.code && !e.d) console.error(e);
    if ([403, 404, 409].includes(e.code) && location.hash.length > 1) return home(e.message);
    show(`<section class="card q"><h2>This did not work</h2><p class="what">${esc(e.message.replace(/^This did not work\. /, ''))}</p><div class="again"><button class="btn pri" id="retry">Try again</button></div></section>`); app.querySelector('#retry').onclick = () => open(view);
  } finally { clearTimeout(slow); }
}
/** A tap that saves something: the button waits, nothing is shown as done before the server said so. Not saved: the reason stands beside it and the button is back */
async function act(b, f, err = b.parentNode.querySelector('.err')) {
  if (b.disabled) return; const my = turn, words = b.textContent, long = setTimeout(() => { b.textContent = 'One moment'; }, 700); b.disabled = true; if (err) err.textContent = '';
  try { await f(); clearTimeout(long); } catch (e) {
    clearTimeout(long); b.textContent = words; if (my !== turn) return; if (e.d?.locked) { note = e.message; S = null; return go(''); } if (e.d?.changed) { note = e.message; S = null; return route(); }
    b.disabled = false; if (document.activeElement === document.body) b.focus({ preventScroll: true }); if (err) err.textContent = e.message; else say(e.message);
  }
}
/** the next thing in this module, else the line */
const after = (n) => { const p = S.modules[n - 1]?.parts; if (!p) return ''; const a = p.pages.find((x) => x.state !== 'done'), v = p.videos.find((x) => x.state !== 'done' && x.s !== 'Coming soon'); return a ? `page/${a.k}` : v ? `video/${v.id}` : p.quiz.state !== 'done' ? `quiz/${n}` : ''; };
const nextGo = (N = S.next) => ({ page: `page/${N.id}`, video: `video/${N.id}`, quiz: `quiz/${N.n}`, test: 'test' }[N.do] ?? '');

// ---- the line ----
const steps = (n, p) => [...p.pages.map((x, i) => ({ k: `Page ${i + 1}`, t: x.t, s: x.s, st: x.state, go: `page/${x.k}` })), ...p.videos.map((x) => ({ k: 'Video', t: x.t, s: x.s, st: x.state, go: x.s === 'Coming soon' ? '' : `video/${x.id}` })), { k: p.quiz.t, t: '', s: p.quiz.state === 'later' && S.me.admin ? '' : p.quiz.s, st: p.quiz.state, lock: p.quiz.state === 'later' && !S.me.admin, go: p.quiz.state === 'later' && !S.me.admin ? '' : `quiz/${n}` }];
const tone = (st) => (st === 'done' ? ' done' : st === 'now' ? ' now' : '');
const dot = (st, x = '') => `<i class="d"${st === 'done' ? ' role="img" aria-label="Done"' : ''}>${x ? `<span${st === 'done' ? ' aria-hidden="true"' : ''}>${x}</span>` : ''}</i>`;
function parts(m, now) {
  return `<ol>${steps(m.n, m.parts).map((x) => { const on = now && x.st === 'now', w = x.t || x.k, b = `<b>${x.t || !x.go || on ? esc(x.k) : `<button class="tap" data-go="${x.go}">${esc(x.k)}</button>`}</b>`;
    return `<li class="r s${on || x.st === 'done' ? tone(x.st) : ''}"${on ? ' aria-current="step"' : ''}>${dot(x.st)}${b}<span class="t">${x.t ? (x.go ? `<button class="tap" data-go="${x.go}">${esc(x.t)}</button>` : esc(x.t)) : ''}</span><span class="st"><span>${esc(x.s)}${x.lock ? lock : ''}</span>${on ? `<button class="btn pri" data-go="${nextGo()}" aria-label="${esc(`${S.next.button}: ${w}`)}">${esc(S.next.button)}</button>` : ''}</span></li>`; }).join('')}</ol>`;
}
const fin = (m) => ['done', 'again'].includes(m?.state);   // again = finished, then something new came
const reached = (m) => ['done', 'now'].includes(steps(m.n, m.parts)[0].st);
function moduleRow(m) {
  const cur = S.open?.n === m.n, up = opened.has(m.n), prev = fin(S.modules[m.n - 2]) ? ' up' : '', done = fin(m), st = done ? 'done' : '';
  const s = m.state === 'locked' ? `${esc(m.lock)}${lock}` : `${esc(m.fresh || (done ? m.score :  `${many(m.pages, 'page')}, ${many(m.qs, 'question')}`))}`;
  if (cur) return `<li class="box${prev}"><div class="r top hit${reached(m) ? ' on' : ''}">${dot('', m.n)}<h3>${esc(m.t)}</h3><p class="mut">${esc(m.parts.rule)}</p>${S.next.again ? `<p class="note">${esc(S.next.again)}</p>` : ''}</div>${parts(m, true)}</li>`;
  if (m.state === 'locked') return `<li class="r">${dot('', m.n)}<b>${esc(m.t)}</b><span class="st">${s}</span></li>`;
  if (up) return `<li class="box${prev}${done ? ' ok' : ''}"><div class="r top${done ? ' done' : ''}">${dot(st, m.n)}<h3><button class="tap" data-open="${m.n}" aria-expanded="true">${esc(m.t)}</button></h3><p class="mut">${s}</p>${ic('down', 'chev up')}</div>${parts(m)}</li>`;
  return `<li class="r${tone(st)}">${dot(st, m.n)}<button class="tap" data-open="${m.n}" aria-expanded="false"><b>${esc(m.t)}</b></button><span class="st">${s}${ic('down', 'chev')}</span></li>`;
}
function testRow() {
  const T = S.test, N = S.next, cap = ic('cap'), hot = N.do === 'test', over = ['wait', 'talk', 'passed'].includes(T.state);
  if (hot || over) return `<li class="box${S.modules.every(fin) ? ' up' : ''}"><div class="r top${S.modules.every(fin) ? ' on' : ''}${T.state === 'passed' ? ' done' : ' hit'}">${dot(T.state === 'passed' ? 'done' : '', cap)}<h3>${esc(hot ? T.t : N.do === 'none' ? N.t : T.t)}</h3><p class="mut">${esc(hot || N.do === 'none' ? N.s : T.result?.s || T.s)}</p><div class="do">${hot ? `<button class="btn pri" data-go="test">${esc(N.button)}</button>` : `<button class="btn" data-go="test">See your result</button>`}</div></div></li>`;
  return `<li class="r">${dot('', cap)}<div>${T.state === 'locked' ? `<b>${esc(T.t)}</b>` : `<button class="tap" data-go="test"><b>${esc(T.t)}</b></button>`}<p class="mut">${T.state === 'running' ? `${T.answered} of ${T.of} answered. Your answers stay.` : esc(T.s)}</p></div><span class="st">${T.state === 'locked' ? `${esc(T.lock)}${lock}` : T.state === 'running' ? 'Go on' : 'Open'}</span></li>`;
}
const tabs = (on) => (S.me.admin ? `<div class="who"><div class="segctl" role="group" aria-label="What to see"><button class="segbtn${on ? '' : ' on'}" data-go=""${on ? '' : ' aria-current="page"'}>The course</button><button class="segbtn${on ? ' on' : ''}" data-go="team"${on ? ' aria-current="page"' : ''}>The team</button></div><span class="mut">${on ? 'Who is where in the course.' : 'You see everything. Reps get it step by step.'}</span></div>` : '');
function lineHtml() {
  const first = !S.done && S.next.do === 'page' && S.next.n === 1 && S.modules[0].parts?.pages.every((p) => p.state !== 'done');
  return `${tabs()}${yellow()}<h2>${!first ? esc(S.progress) : S.me.name.includes('@') ? 'Welcome' : `Hi ${esc(S.me.first)}, welcome`}</h2>${first ? `<p class="lead">${S.of} modules, then the final test. Start with module 1.</p>` : ''}<ol class="line">${S.modules.map(moduleRow).join('')}${testRow()}</ol>`;
}
const line = async (mine) => { await state(true); if (mine()) show(lineHtml()); };
/** something new is known while the line stands there: draw it again at the same place, the focus stays */
const redraw = () => { if (location.hash.length > 1 || !S || !app.querySelector('.line')) return; const f = document.activeElement, k = ['go', 'open'].find((x) => f?.dataset?.[x] !== undefined), v = k && f.dataset[k]; show(lineHtml(), true); if (k) app.querySelector(`.${f.classList[0]}[data-${k}="${v}"]`)?.focus({ preventScroll: true }); };

// ---- beside a page, a video, the questions: the small line of this module ----
function side(n, key) {
  const m = S.modules[n - 1], nx = S.modules[n]; if (!m?.parts) return '<div class="side"></div>';
  return `<nav class="side" aria-label="This module"><button class="btn" data-go="">${ic('left')}<span>All modules</span></button><ol class="line mini"><li class="r top hit${steps(n, m.parts)[0].st === 'done' || steps(n, m.parts)[0].go === key ? ' on' : ''}">${dot('', n)}<b><span class="ph">Module ${n}: </span>${esc(m.t)}</b></li>${steps(n, m.parts).map((x) => { const on = x.go === key; return `<li class="r s${on ? ' now' : x.st === 'done' ? ' done' : ''}"${on ? ' aria-current="step"' : ''}>${dot(on ? '' : x.st)}<b>${on || !x.go ? esc(x.k) : `<button class="tap" data-go="${x.go}">${esc(x.k)}</button>`}</b></li>`; }).join('')}${nx && nx.state === 'locked' ? `<li class="r last">${dot('', nx.n)}<b>${esc(nx.t)}</b><span class="st">${esc(nx.lock)}${lock}</span></li>` : ''}</ol></nav>`;
}
const frame = (n, key, inner, cls = '') => `<div class="two">${side(n, key)}<section class="card q ${cls}">${yellow()}${inner}</section></div>`;

// ---- a page to read ----
const page = (k) => async (mine) => {
  const [, d] = await Promise.all([state(), call(`?page=${encodeURIComponent(k)}`)]); if (!mine()) return;
  const back = from?.to === k ? from : null;
  show(frame(d.n, `page/${k}`, `${back ? `<button class="lnk up" data-go="page/${esc(back.k)}">${ic('left')}Back to "${esc(back.t)}"</button>` : ''}<p class="mut">Page ${d.no} of ${d.of}</p><h2>${esc(d.t)}</h2><div class="txt">${d.html}</div><div class="again">${d.done ? '<button class="btn" data-go="">Back to all modules</button>' : '<button class="btn pri" id="read">I read this</button>'}<span class="err" role="alert"></span></div>`));
  dress(app.querySelector('.txt'), d); const b = app.querySelector('#read');
  if (b) b.onclick = () => act(b, async () => { const r = await call('', { do: 'read', id: d.k, mark: d.mark }); keep(r.state); say('Saved'); if (mine()) go(after(d.n)); else redraw(); });
};
/** the lesson comes as finished HTML from our own server. Here it gets: Copy at a text message, big pictures, links between pages, names for the cells of wide tables on phones */
function dress(box, d) {
  for (const x of box.querySelectorAll('.bub')) { const t = x.textContent; x.insertAdjacentHTML('afterend', '<button class="btn sm cp">Copy</button>'); x.nextSibling.onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); } say(ok ? 'Copied' : 'Please mark the text and copy it.'); }; }
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), long = []; while (w.nextNode()) if (/https?:\/\/\S{20}/.test(w.currentNode.data)) long.push(w.currentNode);
  for (const t of long) { const f = document.createDocumentFragment(); t.data.split(/(?<=[^:/]\/)/).forEach((x, i) => { if (i) f.append(document.createElement('wbr')); f.append(x); }); t.replaceWith(f); }   // a long address breaks after a slash
  for (const a of box.querySelectorAll('a.ref')) { a.href = `#page/${a.dataset.page}`; a.onclick = () => { from = { k: d.k, t: d.t, to: a.dataset.page }; }; }
  for (const i of box.querySelectorAll('figure img')) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Bigger: ${i.alt}`); i.replaceWith(b); b.append(i); b.onclick = () => { big.querySelector('img').src = i.src; big.querySelector('img').alt = i.alt; big.showModal(); }; }
  for (const t of box.querySelectorAll('table')) { const rows = [...t.rows], h = rows[0] && rows[0].querySelector('th') ? [...rows[0].cells].map((c) => c.textContent) : null; if (!h || h.length < 3) continue; t.classList.add('wide'); if (!t.tHead) rows[0].classList.add('head'); for (const r of rows.slice(1)) [...r.cells].forEach((c, i) => { c.dataset.l = h[i] || ''; }); }
}

// ---- a video. The first time it can't be skipped (the server counts the time too) ----
const video = (id) => async (mine) => {
  const [, d] = await Promise.all([state(), call(`?video=${encodeURIComponent(id)}`)]); if (!mine()) return;
  show(frame(d.n, `video/${id}`, `<p class="mut">Video</p><h2>${esc(d.t)}</h2><div class="film${d.done ? '' : ' own'}"><video playsinline preload="metadata"${d.done ? ' controls' : ''} src="${esc(d.url)}"></video></div>${d.done ? '' : `<div class="ctl"><button class="btn" id="play">Play</button><button class="btn" id="b10">Back 10 s</button><button class="btn" id="mute">Sound off</button><button class="btn" id="full">Full screen</button><div class="bar"><i></i></div><span class="left"></span></div>`}<div class="again">${d.done ? '<button class="btn" data-go="">Back to all modules</button>' : '<button class="btn pri" id="end" hidden>Go on</button><span class="mut" id="hint">Watch it to the end once. Then you can go on.</span>'}<span class="err" role="alert"></span></div>`));
  const $ = (s) => app.querySelector(s), v = $('video'), err = $('.err'); let far = 0, pos = 0, saved = false, asking = false, renew = 0;
  /** the link is good for 2 hours: get a new one and go on at the same second */
  const load = async (on) => { const t = pos; try { v.src = (await call(`?video=${encodeURIComponent(id)}`)).url; v.currentTime = t; err.textContent = ''; if (on) v.play().catch(() => {}); } catch (e) { err.textContent = e.message; } };
  v.onerror = () => { if (renew++ > 2 || !mine()) { err.textContent = 'The video does not load. Try again in a minute.'; return; } load(!v.paused); };
  if (d.done) { v.ontimeupdate = () => { pos = v.currentTime; }; return; }
  const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  /** the server counts from the first tap on Play. This tap was not saved: try it again while the film runs */
  const begin = async () => { if (saved || asking || !mine()) return; asking = true; try { await call('', { do: 'watch', id: d.id, mark: d.mark }); saved = true; if (mine()) err.textContent = ''; } catch (e) { if (!mine()) return; if (e.d?.changed) { note = e.message; return route(); } err.textContent = e.message; setTimeout(begin, 4000); } asking = false; };
  const seen = async () => {
    const b = $('#end'); b.disabled = true;
    try { const r = await call('', { do: 'seen', id: d.id, mark: d.mark }); keep(r.state); if (!mine()) return redraw(); err.textContent = ''; b.textContent = 'Go on'; b.onclick = () => go(after(d.n)); say('Saved'); } catch (e) { if (!mine()) return; if (e.d?.changed) { note = e.message; return route(); } err.textContent = e.message; b.textContent = 'Save it again'; b.onclick = seen; }
    $('#hint').hidden = true; b.hidden = false; b.disabled = false; b.focus();
  };
  v.ontimeupdate = () => { if (!v.error) pos = v.currentTime; if (!v.seeking) far = Math.max(far, v.currentTime); $('.bar i').style.width = `${v.duration ? 100 * v.currentTime / v.duration : 0}%`; $('.left').textContent = v.duration ? `${time(v.duration - v.currentTime)} left` : ''; };
  v.onseeking = () => { if (v.currentTime > far + 1) v.currentTime = far; }; v.onratechange = () => { if (v.playbackRate > 1) v.playbackRate = 1; };
  v.onplay = () => { $('#play').textContent = 'Pause'; begin(); }; v.onpause = () => { $('#play').textContent = 'Play'; }; v.onended = seen;
  $('#play').onclick = () => { if (v.error) { renew = 0; return load(true); } return v.paused ? v.play().catch(() => {}) : v.pause(); }; $('#b10').onclick = () => { v.currentTime = Math.max(0, v.currentTime - 10); }; $('#mute').onclick = (e) => { v.muted = !v.muted; e.target.textContent = v.muted ? 'Sound on' : 'Sound off'; }; $('#full').onclick = () => (v.requestFullscreen ? v.requestFullscreen() : v.webkitEnterFullscreen?.());
};

// ---- the questions of a module: a wrong one comes back until it is right ----
function moduleDone(n) {
  const m = S.modules[n - 1], N = S.next, to = nextGo();
  show(frame(n, `quiz/${n}`, `<p class="mut">All questions right</p><h2>Module ${n} is done</h2><p class="what">${esc(m.score)}.${N.do === 'test' ? ' The final test is open now.' : ''}</p><div class="again">${to ? `<button class="btn pri" data-go="${to}">${N.do === 'test' ? 'Go to the final test' : N.n && N.n !== n ? `Go to module ${N.n}` : 'Go on'}</button>` : ''}<button class="btn" data-go="">All modules</button></div>`));
}
const quiz = (n) => async (mine) => {
  const [, d] = await Promise.all([state(), call(`?quiz=${encodeURIComponent(n)}`)]); if (!mine()) return; if (d.finished || !d.now) { await state(true); if (!mine()) return; } if (!d.now) return moduleDone(+n);
  const x = d.now; show(frame(d.n, `quiz/${d.n}`, `<p class="mut">Question ${x.no} of ${d.of}</p><h2 class="ask">${esc(x.q)}</h2><ul class="opts">${x.options.map((o) => `<li><button class="opt" data-i="${esc(o.i)}"><span>${esc(o.t)}</span></button></li>`).join('')}</ul><div class="again"><span class="err" role="alert"></span></div>`));
  const all = [...app.querySelectorAll('.opt')], foot = app.querySelector('.again'); let busy = false;
  const tap = async (b) => {
    if (busy) return; busy = true; b.classList.add('on'); all.forEach((o) => { o.disabled = true; }); foot.querySelector('.err').textContent = ''; let r;
    try { r = await call('', { do: 'answer', id: x.id, pick: b.dataset.i }); } catch (e) { if (!mine()) return; if (e.d?.changed || e.code === 409) { note = e.message; return route(); } busy = false; b.classList.remove('on'); all.forEach((o) => { o.disabled = false; }); foot.querySelector('.err').textContent = e.message; b.focus(); return; }
    if (!mine()) return; keep(r.state); const li = b.parentNode, last = r.right && !['now', 'later'].includes(S.modules[d.n - 1].parts?.quiz.state), done = last && S.modules[d.n - 1].state === 'done';
    li.className = r.right ? 'good' : 'bad'; li.parentNode.classList.add('over'); b.insertAdjacentHTML('afterbegin', ic(r.right ? 'check' : 'x')); b.lastElementChild.insertAdjacentHTML('beforeend', `<span class="why" id="why"><b>${r.right ? 'Right.' : 'Not that one.'}</b> ${esc(r.why)}</span>`);
    foot.innerHTML = `<button class="btn pri" id="on" aria-describedby="why">${!r.right ? 'Try again' : last ? 'Go on' : 'Next question'}</button>${r.right ? '' : `<button class="lnk" id="see">Read "${esc(r.page.t)}" again</button>`}<span class="mut">${r.right ? '' : 'The question comes back until it is right.'}</span>`;
    live.textContent = ''; const on = foot.querySelector('#on'), see = foot.querySelector('#see'); on.onclick = () => (done ? moduleDone(d.n) : last ? go('') : open(quiz(n))); on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest' }); if (see) see.onclick = () => { go(`page/${r.page.k}`); };
  };
  all.forEach((b) => { b.onclick = () => tap(b); }); keys = (e) => { const b = all[+e.key - 1]; if (b && !busy) tap(b); };
};

// ---- the final test ----
function resultHtml() {
  const R = S.test.result, T = S.test.state, hot = T === 'ready' || T === 'running'; if (!R) return '';
  const wrong = R.pass ? (R.wrong || []) : [];
  return `<p class="mut">${esc(S.test.t)}</p><h2>${R.pass ? 'You passed the final test' : 'Not passed yet'}</h2><p class="what">${esc(R.s)}</p>${R.hard?.length ? `<h3>These must be right next time</h3><ul class="plain">${R.hard.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${!R.pass && R.read?.length ? `<h3>Read these pages again</h3><ul class="plain">${R.read.map((x) => `<li><button class="lnk" data-go="page/${esc(x.k)}">${esc(x.t)}</button></li>`).join('')}</ul>` : ''}${wrong.length ? `<h3>These were wrong</h3><ul class="plain">${wrong.map((x) => `<li>${esc(x.q)}<small>Right answer: <b>${esc(x.right)}</b> ${esc(x.why)}</small></li>`).join('')}</ul>` : ''}<div class="again">${hot ? '<button class="btn pri" id="start">Try the test again</button>' : ''}<button class="btn" data-go="">All modules</button><span class="mut">${T === 'wait' ? 'You can try again tomorrow.' : T === 'talk' ? 'Talk with a manager. Then you get one more try.' : ''}</span><span class="err" role="alert"></span></div>`;
}
const one = (inner) => `<div class="two"><nav class="side" aria-label="The course"><button class="btn" data-go="">${ic('left')}<span>All modules</span></button></nav><section class="card q">${yellow()}${inner}</section></div>`;
const starts = () => { const b = app.querySelector('#start'); if (b) b.onclick = () => act(b, async () => { const my = turn; await call('', { do: 'test-start' }); await state(true); if (my === turn) open(test); else redraw(); }); };
const test = async (mine) => {
  await state(true); if (!mine()) return; const T = S.test;
  if (T.state === 'running') return exam(mine);
  if (T.state === 'locked') return home(`The final test: ${T.lock.charAt(0).toLowerCase()}${T.lock.slice(1)}.`);
  if (T.result) { show(one(resultHtml())); return starts(); }
  show(one(`<p class="mut">${esc(T.t)}</p><h2>${esc(T.s)}</h2><ul class="plain"><li>You can change an answer until you hand in the test.</li><li>You can stop and go on later. Your answers stay.</li><li>Not passed? You can try again the next day.</li></ul><div class="again"><button class="btn pri" id="start">Start the final test</button>${S.me.admin ? '<button class="btn" id="look">Only look at the questions</button>' : ''}<span class="err" role="alert"></span></div>`)); starts();
  const l = app.querySelector('#look'); if (l) l.onclick = () => act(l, async () => { const d = await call('?test=1'); if (mine()) show(one(`<p class="mut">For Admins</p><h2>All ${d.of} questions of the test</h2><ul class="plain">${d.list.map((x) => `<li>${esc(x.q)}${x.options.map((o) => `<small>${esc(o.t)}</small>`).join('')}</li>`).join('')}</ul>`)); });
};
/** Every answer goes out at once and quietly, one request per question: when it is back and another answer is marked by now, that one goes out too. Not saved: it is tried again
 *  until it works, also while the person looks at something else. What stands on the screen goes along when the test is handed in, so nothing is lost */
const out = new Map(), bad = (id) => !!out.get(id)?.bad, anyBad = () => [...out.values()].some((x) => x.bad); let told = () => {};   // out = question -> { no, pick } that is not saved yet · told = the test on the screen hears of it
async function send(id, n = 0) {
  const x = out.get(id); if (!x || x.busy) return; clearTimeout(x.t); x.busy = true; const pick = x.pick; let e = null;
  try { await call('', { do: 'test-answer', no: x.no, id, pick }); } catch (y) { e = y; }
  x.busy = false; if (out.get(id) !== x) return; if (e && (e.d?.changed || e.code === 409)) { out.clear(); return told(e); }   // the words have changed, or this test is over
  if (e) { x.bad = true; x.t = setTimeout(() => send(id, n + 1), 2000 * Math.min(n + 1, 6)); } else if (x.pick !== pick) send(id); else out.delete(id);
  told();
}
window.addEventListener('beforeunload', (e) => { if (anyBad()) e.preventDefault(); });
async function exam(mine) {
  const d = await call('?test=1'); if (!mine()) return; for (const [id, x] of out) if (x.no !== d.no) out.delete(id);
  const L = d.list, picks = Object.fromEntries(L.map((x) => [x.id, out.get(x.id)?.pick || x.pick])); let i = L.findIndex((x) => !picks[x.id]); if (i < 0) i = L.length;
  told = (e) => { if (!mine()) return; if (e) { note = e.message; return route(); } nums(); };
  const save = (id) => { const x = out.get(id); if (x) x.pick = picks[id]; else out.set(id, { no: d.no, pick: picks[id] }); send(id); };
  const nums = () => {   // the 40 boxes are drawn once for every view. After that only their colors change, so no click and no focus gets lost
    const box = app.querySelector('.nums'), m = app.querySelector('.pair .mut'); if (!box) return; if (!box.children.length) box.innerHTML = L.map((x, k) => `<button data-q="${k}">${k + 1}</button>`).join('');
    L.forEach((x, k) => { const b = box.children[k]; b.className = `${bad(x.id) ? 'w' : picks[x.id] ? 'a' : ''}${k === i ? ' n' : ''}`; b.setAttribute('aria-label', `Question ${k + 1}, ${bad(x.id) ? 'not saved yet' : picks[x.id] ? 'answered' : 'open'}`); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    if (m) { const w = anyBad(), t = w ? 'Not saved yet. Stay on this page.' : 'You can stop and go on later.'; m.classList.toggle('w', w); if (m.textContent !== t) m.textContent = t; }
  };
  let grid = false; const draw = () => {
    const x = L[i], left = L.map((q, k) => [q, k]).filter(([q]) => !picks[q.id]);
    if (x) show(one(`<div class="nums${grid ? ' open' : ''}" id="nums" role="group" aria-label="All questions"></div><p class="mut qno">Question ${i + 1} of ${L.length}<button class="lnk ph" id="all" aria-expanded="${grid}" aria-controls="nums">${grid ? 'Hide the numbers' : 'All questions'}</button></p><h2 class="ask">${esc(x.q)}</h2><ul class="opts">${x.options.map((o) => `<li><button class="opt${picks[x.id] === o.i ? ' on' : ''}" data-i="${esc(o.i)}" aria-pressed="${picks[x.id] === o.i}"><span>${esc(o.t)}</span></button></li>`).join('')}</ul><div class="again pair">${i ? '<button class="btn" id="prev">Back</button>' : ''}<button class="btn pri" id="nxt">${i === L.length - 1 ? 'Finish' : 'Next'}</button><span class="mut" role="status">You can stop and go on later.</span></div>`));
    else show(one(`<div class="nums open" role="group" aria-label="All questions"></div><p class="mut">${esc(S.test.t)}</p><h2>${left.length ? `${left.length === 1 ? '1 question is' : `${left.length} questions are`} still open` : `All ${L.length} questions are answered`}</h2><p class="what">${left.length ? 'Tap a number to go there.' : 'You can still look at every answer. After you hand it in, you can\'t change it.'}</p>${left.length ? `<div class="again"><button class="btn pri" id="first">Go to question ${left[0][1] + 1}</button></div>` : `<div class="again"><button class="btn pri" id="end">Hand in the test</button><button class="btn" id="prev">Back</button><span class="err" role="alert"></span></div>`}`));
    nums(); const $ = (s) => app.querySelector(s), move = (k) => { i = k; draw(); };
    app.querySelector('.nums').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { grid = false; move(+b.dataset.q); } };
    if ($('#all')) $('#all').onclick = () => { grid = !grid; $('.nums').classList.toggle('open', grid); $('#all').textContent = grid ? 'Hide the numbers' : 'All questions'; $('#all').setAttribute('aria-expanded', grid); };
    const opts = [...app.querySelectorAll('.opt')], tap = (b) => { picks[x.id] = b.dataset.i; opts.forEach((o) => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on); }); nums(); save(x.id); };
    opts.forEach((b) => { b.onclick = () => tap(b); }); if (x) keys = (e) => { const b = opts[+e.key - 1]; if (b) tap(b); };
    if ($('#prev')) $('#prev').onclick = () => move(i - 1); if ($('#nxt')) $('#nxt').onclick = () => move(i + 1);
    if ($('#first')) $('#first').onclick = () => move(left[0][1]);
    if ($('#end')) $('#end').onclick = () => act($('#end'), async () => { const r = await call('', { do: 'test-end', no: d.no, picks }); out.clear(); keep(r.state); if (mine()) open(test); else redraw(); });
  };
  draw();
}

// ---- the team, for Admins ----
const team = async (mine) => {
  await state(); if (!S.me.admin) return home('Only for Admins.'); const { team: T } = await call('?team=1'); if (!mine()) return;
  const on = T.filter((x) => x.lastAt), off = T.filter((x) => !x.lastAt), TEST = { running: 'Started the final test, not finished', wait: 'Test not passed, tries again tomorrow', talk: 'Test not passed: talk with them', passed: 'Passed the final test' };
  const where = (x) => [TEST[x.test.state], x.now ? `Module ${x.now.n}: ${x.now.t}` : x.test.state === 'ready' ? 'The final test is open' : ''].filter(Boolean).join('. '), ball = (x, n) => (x.now?.n === n ? 'h' : fin({ state: x.mods[n - 1] }) ? 'y' : '');   // a finished module that came back: gold in the middle of the green ones
  const rep = (x, i) => `<div><button class="rep" aria-expanded="false" data-rep="${i}"><b>${esc(x.name)}${x.active ? '' : ' (no longer on the team)'}</b><span class="dots" role="img" aria-label="${x.done} of ${x.of} modules done">${Array.from({ length: x.of }, (_, k) => `<i class="${ball(x, k + 1)}"></i>`).join('')}</span><span class="mut at">${esc(where(x))}<br>${x.first ? `${x.first.right} of ${x.first.of} right on the first try. ` : ''}<span class="nw">Last here: ${esc(x.last)}</span></span>${ic('down')}</button><div class="more" hidden></div></div>`;
  show(`${tabs(true)}${yellow()}<h2>${on.length ? `${many(on.length, 'person', 'people')} in the course`.replace('persons', 'people') : 'Nobody has started yet'}</h2>${on.length ? `<div class="card team">${on.map(rep).join('')}</div>` : '<p class="lead">As soon as somebody reads the first page, you see them here.</p>'}${off.length ? `<p class="lead" style="margin-top:18px">Not started: ${esc(off.filter((x) => x.active).map((x) => x.name).join(', '))}</p>` : ''}`);
  for (const b of app.querySelectorAll('[data-rep]')) b.onclick = () => { const x = on[+b.dataset.rep], m = b.nextSibling, up = m.hidden; b.setAttribute('aria-expanded', up); m.hidden = !up; if (up && !m.innerHTML) details(x, m); };
  function details(x, m) {
    const n = x.locked[0] || 0;
    m.innerHTML = `${x.hand.length ? `<p class="mut">Opened by hand: module ${x.hand.join(', ')}</p>` : ''}${x.tries.length ? `<h3>Final test</h3><ul class="plain">${x.tries.map((t) => `<li>Try ${t.no}: ${t.right} of ${t.of} right, ${t.pass ? 'passed' : 'not passed'}</li>`).join('')}</ul>` : ''}${x.testMissed?.length ? `<h3>Wrong in the last test</h3><ul class="plain">${x.testMissed.map((q) => `<li>${esc(q.q)}${q.key ? ' (one of the most important ones)' : ''}</li>`).join('')}</ul>` : ''}${x.missed.length ? `<h3>Wrong on the first try</h3><ul class="plain">${x.missed.map((q) => `<li>${esc(q.q)} <span class="mut">Module ${q.n}</span></li>`).join('')}</ul>` : '<h3>No question was wrong on the first try</h3>'}<div class="again">${x.test.state === 'talk' ? '<button class="btn pri" data-more>Give one more try</button>' : ''}${n ? `<button class="btn" data-n="${n}">Open module ${n} now</button>` : ''}<span class="err" role="alert"></span></div>`;
    const more = m.querySelector('[data-more]'), op = m.querySelector('[data-n]');
    if (more) more.onclick = () => act(more, async () => { await call('', { do: 'more', email: x.email }); say('Saved'); open(team); });
    if (op) op.onclick = () => { if (!op.dataset.sure) { op.dataset.sure = 1; op.textContent = `Open module ${n} before module ${n - 1} is done? Tap again`; drawn = performance.now(); return; } act(op, async () => { await call('', { do: 'open', email: x.email, n }); say('Saved'); open(team); }); };
  }
};

// ---- where to ----
function route() {
  if (big.open) big.close(); let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address: the line */ } const [a, b = ''] = h.split('/'); if (a !== 'page') from = null;
  open(a === 'page' && b ? page(b) : a === 'video' && b ? video(b) : a === 'quiz' && b ? quiz(b) : a === 'test' ? test : a === 'team' ? team : line);
}
app.addEventListener('click', (e) => { if (performance.now() - drawn < 350) { e.preventDefault(); e.stopPropagation(); } }, true);   // the second of two quick taps would hit what nobody has seen yet
app.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'), o = e.target.closest('[data-open]'); if (g) return go(g.dataset.go);
  if (o) { const n = +o.dataset.open; opened.has(n) ? opened.delete(n) : opened.add(n); show(lineHtml(), true); drawn = performance.now(); app.querySelector(`[data-open="${n}"]`)?.focus({ preventScroll: true }); }
});
document.addEventListener('keydown', (e) => { if (keys && /^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && !big.open) keys(e); });
big.addEventListener('click', (e) => { if (e.target === big || e.target.closest('button')) big.close(); });
big.addEventListener('keydown', (e) => { if (e.key === 'Tab') e.preventDefault(); });   // Close is the only button in there
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash.length < 2 && S && Date.now() - at > 60000) { const my = turn; state(true).then(() => { if (my === turn) redraw(); }).catch(() => {}); } });   // back on this tab after a while: the line is fresh again
route();
})();
