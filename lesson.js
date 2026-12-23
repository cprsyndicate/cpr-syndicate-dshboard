// The text of one page of the rep manual. It comes as finished HTML from our own server, never from this public repo.
// Two pages use it: the course (onboarding.js) and the guides of the Call Screen (callscreen.js). The looks: lesson.css.
//   SynLesson.dress(box, say, ref)   say(text) = the small note of the page    ref(a, k) = what a link to page k does
//   SynLesson.open()  SynLesson.close()   the big picture
window.SynLesson = (() => {
  let big = null;
  function show(img) {
    if (!big) {
      big = document.createElement('dialog'); big.id = 'big'; big.setAttribute('aria-label', 'Picture'); big.innerHTML = '<button type="button" class="btn ic" aria-label="Close"><i class="i i-x"></i></button><img alt="">'; document.body.append(big);
      big.addEventListener('click', (e) => { if (e.target === big || e.target.closest('button')) big.close(); });
      big.addEventListener('keydown', (e) => { if (e.key === 'Tab') e.preventDefault(); });   // Close is the only button in there
    }
    const i = big.querySelector('img'); i.src = img.src; i.alt = img.alt; big.showModal();
  }
  /** Copy at a text message, big pictures, links between pages, names for the cells of wide tables on phones */
  function dress(box, say, ref) {
    for (const x of box.querySelectorAll('.bub')) { const t = x.textContent; x.insertAdjacentHTML('afterend', '<button type="button" class="btn sm cp">Copy</button>'); x.nextSibling.onclick = async () => say(await copy(t) ? 'Copied' : 'Please mark the text and copy it.'); }
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), long = []; while (w.nextNode()) if (/https?:\/\/\S{20}/.test(w.currentNode.data)) long.push(w.currentNode);
    for (const t of long) { const f = document.createDocumentFragment(); t.data.replace(/([^:/]\/)/g, '$1\u0001').split('\u0001').forEach((x, i) => { if (i) f.append(document.createElement('wbr')); f.append(x); }); t.replaceWith(f); }   // a long address breaks after a slash
    for (const a of box.querySelectorAll('a.ref')) ref(a, a.dataset.page);
    for (const i of box.querySelectorAll('figure img')) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Bigger: ${i.alt}`); i.replaceWith(b); b.append(i); b.onclick = () => show(i); }
    for (const t of box.querySelectorAll('table')) { const rows = [...t.rows], h = rows[0] && rows[0].querySelector('th') ? [...rows[0].cells].map((c) => c.textContent) : null; if (!h || h.length < 3) continue; t.classList.add('wide'); if (!t.tHead) rows[0].classList.add('head'); for (const r of rows.slice(1)) [...r.cells].forEach((c, i) => { c.dataset.l = h[i] || ''; }); }
  }
  /** true = the words are in the clipboard */
  async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed here */ } a.remove(); return ok; } }
  return { dress, copy, open: () => !!(big && big.open), close: () => { if (big && big.open) big.close(); } };
})();
