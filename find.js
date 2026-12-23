// The card search of the Call Screen. Everybody can open this file, so it only knows HOW to search. The cards, their words and all rules come from the
// server after the sign-in (api/onboard.js, GET ?cards=1). Never write one of them in here, not even as an example.
// The rules are made and tried out in find.py of the course folder. test/find.test.mjs proves that this file gives the same cards.
//   const find = SynFind.make(cards, rules);     once, when the cards are there. Throws when the rules are missing. Then show all cards without a search
//   find.rank(text)      what the caller says -> [{ k, t }, ...]: the best cards, the best one first, never more than 3
//                        nothing typed yet: [] (show the 8 main cards)
//                        no card fits: the first 3 of find.nothing, and .found of the list is false
//   find.guess(text)     the same as rank, but when no card fits it looks once more: one letter of a word may be missing, too much, swapped or (in longer words) another one.
//                        Then .guess of the list is true: say "maybe". The red line's card always stays in such a list, because the word we do not know may be the important one
//   find.nothing         all cards to show when no card fits, in this order
//   find.always          the red line: { line, card, ... }. It must stand on the screen all the time, whatever is typed, also without a search
(function (root) {
  'use strict';
  const LONG = 2000;      // nobody types more letters. Of a longer text (a whole mail) only the beginning and the end are read, so the page can never hang
  const gone = /['`\u00b4\u2018\u2019\u02bc\u0300-\u036f\u00c0-\u024f]/;      // the sign in "can't", and letters with an accent: away without a space
  const some = (list, s) => list.some((x) => x.test(s)), words = (s) => s.split(' ').filter(Boolean), card = ({ k, t }) => ({ k, t });

  function make(cards, rules) {
    const common = new Set(rules.common), notEnd = new Set(rules.other), notStart = new Set(rules.false), red = rules.always.card;
    const typing = rules.typing.map(([wrong, right]) => [new RegExp(`\\b(?:${wrong})\\b`, 'g'), right]), anyTyping = new RegExp(`\\b(?:${rules.typing.map((x) => x[0]).join('|')})\\b`);
    const harmless = rules.harmless.map((x) => new RegExp(x, 'g')), later = new RegExp(rules.later), hurt = rules.hurt.map((x) => new RegExp(x)), danger = rules.danger.map((x) => new RegExp(x));

    /** Small letters, every sign is a space (a comma without a space after it must not glue two words), typing mistakes repaired. Letter by letter, because a curly quote leaves a "wide" text behind, and the browser would have to make every pattern again for it (25 ms) */
    function norm(text) {
      let s = ''; for (const c of text.toLowerCase()) s += (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '$' ? c : gone.test(c) ? '' : ' ';
      s = words(s).join(' ').replace(/\bcan ?not\b/g, 'cant').replace(/ies\b/g, 'y'); if (anyTyping.test(s)) for (const [wrong, right] of typing) s = s.replace(wrong, right);
      return words(s);
    }
    /** Is b, a word of the caller, the word a of the card? A word start of 4 letters is enough, but not with every ending */
    const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) ? !notEnd.has(a.slice(b.length)) : b.startsWith(a) && !notStart.has(b)));
    /** The words without the harmless phrases. Is somebody in danger? Is it about now? */
    function safety(said) {
      let s = said.join(' '); for (const x of harmless) s = s.replace(x, ' . ');
      s = words(s).join(' '); const now = !later.test(s);
      return { left: words(s), inDanger: (now && some(hurt, s)) || some(danger, s), now };
    }
    /** One text, ready for all cards. Every word of a card is looked up only once */
    function ready(list) { const own = [...new Set(list)], known = new Map(); return { line: ` ${list.join(' ')} `, has: (w) => { if (!known.has(w)) known.set(w, own.some((y) => same(w, y))); return known.get(w); } }; }

    // the cards are taken apart here, once, not in every search
    const all = cards.map(({ k, t, words: list }) => ({ k, t, phrases: [...list, t].map((w) => {
      const p = norm(w), real = p.filter((x) => !common.has(x)), n = real.length;
      return { line: ` ${p.join(' ')} `, long: p.length > 2, real, worth: Math.sqrt(n * n * n) };      // n ** 1.5, but the same to the last digit in Python and in every browser. Or two equal cards could change places
    }) }));
    const nothing = rules['nothing found'].map((k) => all.find((c) => c.k === k)).filter(Boolean);
    const answer = (list, found, guess = false) => Object.defineProperties(list.slice(0, 3).map(card), { found: { value: found }, guess: { value: guess } });

    function rank(text) {
      let s = typeof text === 'string' ? text : ''; if (!s.trim()) return answer([], false);
      if (s.length > LONG) s = `${s.slice(0, LONG / 2)} ${s.slice(-LONG / 2)}`;
      const said = norm(s), { left, inDanger, now } = safety(said), whole = ready(said), calm = ready(left), res = [];
      for (const c of all) {
        const { line, has } = c.k === red ? calm : whole; let best = 0, total = 0, part = 0;
        for (const p of c.phrases) {
          const n = p.real.length, hit = p.real.filter(has).length; let v = 0;
          if (!n) v = p.long && line.includes(p.line) ? 2 : 0; else if (hit === n) v = p.worth + (line.includes(p.line) ? 1 : 0); else part = Math.max(part, hit / n);
          best = Math.max(best, v); total += v;
        }
        if (best || part || (inDanger && c.k === red)) res.push({ c, v: best ? best + total * .15 : part * .9 });
      }
      res.sort((a, b) => b.v - a.v || (a.c.k < b.c.k ? 1 : -1));
      // safety first: where does the card of the red line stand?
      const i = res.findIndex((x) => x.c.k === red), move = (to) => { const [x] = res.splice(i, 1); res.splice(to, 0, x); };
      if (i >= 0 && inDanger) move(0); else if (i > 2 && res[i].v >= 1) move(2); else if (i === 0 && !now && res.length > 1) move(1);
      return answer(res.length ? res.map((x) => x.c) : nothing, res.length > 0);
    }

    const known = [...new Set(all.flatMap((c) => c.phrases.flatMap((p) => p.line.split(' '))))].filter((w) => w.length > 3);
    /** one letter apart? The first letter is always right. Words of 3 letters: only a letter that is missing. Words of 4 letters: not another letter, or "fine" would be "find" */
    function slip(a, b) {
      if (a.length < 3 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || (a.length < 4 && b.length < 4)) return false;
      let i = 0, j = 0; while (i < a.length && a[i] === b[i]) i++; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
      const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j); return x.length + y.length === 1 || (x.length === 1 && y.length === 1 && a.length > 4) || (x.length === 2 && x[0] === y[1] && x[1] === y[0]);
    }
    function guess(text) {
      const r = rank(text); if (r.found || typeof text !== 'string' || text.length > LONG) return r;
      const said = norm(text), other = said.map((w) => (known.includes(w) ? [] : known.filter((x) => slip(w, x)).slice(0, 5))); let best = null, inDanger = false;
      for (let i = 0; i < said.length; i++) for (const x of other[i]) { const a = rank(said.map((w, n) => (n === i ? x : other[n][0] || w)).join(' ')); if (a.found) { best = best || a; inDanger = inDanger || a[0].k === red; } }      // every word it may be, one after the other
      if (!best) return r; const rest = best.filter((x) => x.k !== red).slice(0, 2), one = all.find((c) => c.k === red); return answer(one ? (inDanger ? [one, ...rest] : [...rest, one]) : rest, true, true);
    }

    // A browser makes a pattern when it is used first. That would cost 80 ms while the first words are typed. Here it costs 20 ms, before anybody types
    const warm = all.flatMap((c) => c.phrases.map((p) => p.line)).join('').slice(0, LONG); for (let n = 0; n < 2; n++) for (const x of [anyTyping, ...harmless, later, ...hurt, ...danger]) warm.search(x);
    return { rank, guess, nothing: nothing.map(card), always: rules.always };
  }
  root.SynFind = { make };
})(typeof window === 'undefined' ? globalThis : window);
