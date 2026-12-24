// Turns the plain sections in index.html into a book.
// Laptop and tablet: two pages open, scrolling turns them.
// Phone: one page at a time, a swipe turns it.
// Very short or zoomed-in screens and print keep the plain page.
(() => {
  'use strict';
  const TURN = 560; // pixels of scroll per page turn on a laptop
  const root = document.documentElement, source = document.getElementById('source');
  const contents = document.getElementById('contents'), opening = document.getElementById('opening'), name = document.getElementById('name');
  const chapters = [...source.querySelectorAll('.chapter')];
  const parts = [contents, opening, ...chapters], names = parts.map((p) => p.id);
  const figures = new Map(chapters.map((c) => [c, c.querySelector('figure')]));
  const title = (k) => k === 0 ? 'Cover' : k === 1 ? 'Contents' : k === 2 ? 'Opening' : chapters[k - 3].querySelector('h2').textContent;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => calmQuery.matches;
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // page numbers in the contents, once a chapter is written (remove data-tbd)
  chapters.forEach((c, i) => { const s = contents.querySelector('a[href="#' + c.id + '"] .pg'); if (s && !('tbd' in c.dataset)) s.textContent = i * 2 + 3; });

  let mode = 'flat', T = 0, END = 0, sheets = [], frame = 0, autoTimer = 0, place = 0, said = 0, geo = {}, ui = {};

  // "place" is where the reader is, whatever the screen:
  // 0 cover, 1 contents, 2 opening, 3 and up the chapters.
  // A phone shows the opening first, then the contents.
  const swap = (k) => k === 1 ? 2 : k === 2 ? 1 : k;
  const toTurn = (k) => mode === 'wide' ? (k < 2 ? k : k - 1) : swap(k);
  const toPlace = (t) => mode === 'wide' ? (t < 2 ? t : t + 1) : swap(t);

  function measure() {
    const w = root.clientWidth, h = window.innerHeight;
    if (w > 760) { const z = Math.min(1.35, (w - 56) / 1016, (h - 100) / 664); return { mode: z < 0.6 ? 'flat' : 'wide', w, h, z }; }
    const z = Math.min(1.5, (w - 30) / 346, (h - 72) / 580);
    return { mode: z < 0.68 ? 'flat' : 'narrow', w, h, z };
  }

  // ---- building ----
  function face(cls, node, folio) {
    const f = el('div', 'face ' + cls); if (node) f.append(node);
    if (folio) f.append(el('p', 'folio', String(folio)));
    f.append(el('div', 'shade')); return f;
  }
  function cover() {
    const b = el('button', '', el('span', 'inkd', 'Saadnama')); b.type = 'button'; b.setAttribute('aria-label', 'Saadnama. Open the book'); b.onclick = () => go(1, true);
    return face('cover', b);
  }
  function build() {
    parts.forEach((p) => { p.removeAttribute('id'); }); // so the browser never scrolls pages by itself
    opening.classList.add('opening'); contents.prepend(name); // in the book the name heads the contents
    const toc = el('div', 'in toc', contents), intro = el('div', 'in', opening), folio = (i) => i * 2 + 3, list = [];
    if (mode === 'wide') {
      const photo = (i) => figures.get(chapters[i]) ? face('back', el('div', 'in', figures.get(chapters[i]))) : face('back'); // no photo: an empty page
      const text = (i) => face('front', el('div', 'in', chapters[i]), folio(i));
      const photos = chapters.map((_, i) => photo(i));
      list.push([cover(), face('back', toc)], [face('front', intro, 1), photos[0]]);
      chapters.forEach((_, i) => list.push([text(i), photos[i + 1] || face('back blank')]));
    } else {
      list.push([cover()], [face('front', intro, 1)], [face('front', toc)]);
      chapters.forEach((c, i) => list.push([face('front', el('div', 'in', c), folio(i))]));
      list.forEach((s) => s.push(face('back blank')));
    }
    END = list.length - 1;
    sheets = list.map(([front, back]) => ({ node: el('div', 'sheet', front, back), front, back, shades: [front, back].map((f) => f.querySelector('.shade')) }));
    const button = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.onclick = fn; return b; };
    ui.left = el('div', 'board l'); ui.under = el('div', 'under');
    ui.book = el('div', '', el('div', 'board r'), ui.left, ui.under, el('div', 'block'), ...sheets.map((s) => s.node)); ui.book.id = 'book';
    ui.controls = el('div', 'controls', button('back', () => turn(Math.round(T) - 1)), button('contents', () => go(1, true)), button('next', () => turn(Math.round(T) + 1)));
    ui.live = el('p', 'sr'); ui.live.setAttribute('aria-live', 'polite');
    ui.stage = el('div', '', ui.book, ui.controls); ui.stage.id = 'stage';
    ui.long = el('div', '', ui.stage);
    ui.scroller = el('div', '', ui.long); ui.scroller.id = 'scroller';
    ui.scroller.addEventListener('scroll', () => { if (mode === 'wide') { T = Math.min(END, ui.scroller.scrollTop / TURN); draw(); settled(); } });
    ui.desk = el('main', '', ui.scroller, ui.live); ui.desk.id = 'desk'; ui.desk.setAttribute('aria-label', 'Saadnama, a book by Saad Hassan');
    document.body.append(ui.desk);
    root.classList.add('booked', mode);
  }
  function unbuild() {
    cancelAnimationFrame(frame); clearTimeout(autoTimer);
    chapters.forEach((c) => { const f = figures.get(c); if (f) c.querySelector('h2').after(f); });
    parts.forEach((p, i) => { p.id = names[i]; }); source.append(name, opening, contents, ...chapters);
    opening.classList.remove('opening'); root.classList.remove('booked', 'wide', 'narrow');
    if (ui.desk) ui.desk.remove(); ui = {}; sheets = [];
  }

  // Phones can enlarge text on their own. Shrink a page's text until it fits,
  // and if that takes too much, show the plain page, which has room for any size.
  let bigText = 0;
  function fit() {
    let least = 1;
    ui.book.querySelectorAll('.in').forEach((page) => {
      const s = getComputedStyle(page), room = page.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom), child = page.firstElementChild;
      const lines = [...page.querySelectorAll('.dots')]; // every line keeps a few dots
      const over = () => child.scrollHeight > room + 1 || child.scrollWidth > child.clientWidth + 1 || lines.some((d) => d.parentNode.clientWidth - d.offsetLeft < 20);
      let k = 1; page.style.removeProperty('--k');
      while (over() && k > 0.6) { k -= 0.02; page.style.setProperty('--k', k.toFixed(2)); }
      least = Math.min(least, k);
    });
    return least;
  }

  function layout(force) {
    const m = force || measure(); if (bigText === m.w) m.mode = 'flat';
    if (m.mode !== mode) { if (mode !== 'flat') unbuild(); mode = m.mode; if (mode === 'flat') { geo = m; return; } build(); T = toTurn(place); arm(); }
    if (mode === 'flat') return;
    geo = m; const { w, h, z } = m;
    ui.stage.style.height = h + 'px';
    if (mode === 'wide') {
      ui.long.style.height = h + END * TURN + 'px'; ui.book.style.top = Math.max(14, (h - 44 - 650 * z) / 2) + 'px';
      if (Math.abs(ui.scroller.scrollTop - T * TURN) > 1) ui.scroller.scrollTop = T * TURN;
    } else {
      const tall = Math.min(610, (h - 72) / z);
      ui.long.style.height = h + 'px'; ui.book.style.height = tall + 'px'; ui.book.style.left = Math.max(16, (w - 354 * z) / 2 + 4) + 'px';
      ui.book.style.top = 14 + Math.max(0, (h - 72 - tall * z) / 2) + 'px'; ui.book.style.transform = 'scale(' + z + ')';
    }
    if (fit() < 0.7) { bigText = w; return layout(); }
    draw();
  }

  // ---- drawing one moment of the book ----
  function draw() {
    const wide = mode === 'wide', n = Math.min(END - (wide ? 1 : 0), Math.floor(T));
    const flip = (i) => {
      if (i >= END) return 0; if (!wide) return clamp(T - i, 0, 1);
      const f = clamp((T - i - 0.12) / 0.76, 0, 1), e = f * f * (3 - 2 * f); return calm() ? Math.round(e) : e;
    };
    sheets.forEach((s, i) => {
      const e = flip(i), front = e < 0.5 && (i === n || i === n + 1), back = e >= 0.5 && (i === n || (wide && i === n - 1));
      const show = front || back, st = s.node.style;
      st.visibility = show ? 'visible' : 'hidden'; s.front.style.visibility = front ? 'visible' : 'hidden'; s.back.style.visibility = back ? 'visible' : 'hidden';
      if (!show) return;
      st.transform = 'rotateY(' + -180 * e + 'deg)'; st.zIndex = e < 0.5 ? 40 - i : 40 + i;
      const dark = Math.sin(e * Math.PI) * 0.22; s.shades.forEach((x) => { x.style.opacity = dark; });
    });
    ui.left.style.visibility = flip(0) >= 0.5 ? 'visible' : 'hidden'; ui.under.style.visibility = T >= 1 ? 'visible' : 'hidden';
    if (wide) ui.book.style.transform = 'scale(' + geo.z + ') translateX(' + -250 * (1 - flip(0)) + 'px)';
  }

  // ---- moving ----
  function animate(to, ms, step, done) {
    cancelAnimationFrame(frame); const t0 = performance.now(), from = step.from;
    const run = (t) => { const f = clamp((t - t0) / ms, 0, 1); step(f < 1 ? from + (to - from) * (1 - Math.pow(1 - f, 3)) : to); if (f < 1) frame = requestAnimationFrame(run); else if (done) done(); };
    frame = requestAnimationFrame(run);
  }
  function turn(to, ms, done) {
    to = clamp(to, 0, END); const wide = mode === 'wide';
    const put = (v) => { T = v; if (wide) ui.scroller.scrollTop = v * TURN; draw(); };
    const end = () => { settled(true); if (done) done(); };
    if (calm()) { cancelAnimationFrame(frame); put(to); return end(); }
    // a jump of several pages lands beside the target, then turns one leaf
    put.from = Math.abs(to - T) > 1 ? to - Math.sign(to - T) : T;
    animate(to, ms || (wide ? 900 : 700), put, end);
  }
  function go(k, focus) {
    turn(toTurn(k), 0, () => { if (!focus || mode === 'flat') return; place = k; remember(); const p = parts[k - 1], h = p && (p.querySelector('h1, h2') || p); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } });
  }
  let settleTimer = 0;
  function settled(now) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (mode === 'flat' || Math.abs(T - Math.round(T)) > 0.15) return;
      const k = toPlace(Math.round(T)); if (toTurn(place) !== Math.round(T)) place = k;
      if (said !== k) { said = k; ui.live.textContent = title(k); } remember();
    }, now ? 0 : 200);
  }
  // the address follows the reader, so any chapter can be shared as a link
  function remember() {
    const hash = place > 2 ? '#' + names[place - 1] : ''; if (location.hash === hash && history.state && history.state.place === place) return;
    try { history.replaceState({ place }, '', location.pathname + location.search + hash); } catch (e) { /* opened from a file */ }
  }
  const fromHash = () => names.indexOf(decodeURIComponent(location.hash.slice(1))) + 1;

  // ---- what the reader does ----
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || mode === 'flat' || e.metaKey || e.ctrlKey) return;
    const k = names.indexOf(a.getAttribute('href').slice(1)) + 1; if (!k) return;
    e.preventDefault(); try { history.pushState({ place: k }, '', a.getAttribute('href')); } catch (x) { /* opened from a file */ } go(k, true);
  });
  window.addEventListener('popstate', (e) => { if (mode === 'flat') return; go((e.state && e.state.place) || fromHash() || 2); });

  // the cover opens by itself once, unless the reader does something first
  let touched = false;
  function arm() { clearTimeout(autoTimer); if (!touched && place === 0) autoTimer = setTimeout(() => { if (mode !== 'flat' && T === 0) turn(1, 1500); }, 1100); }
  const halt = () => { touched = true; clearTimeout(autoTimer); if (mode === 'wide') cancelAnimationFrame(frame); };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((k) => window.addEventListener(k, halt, { passive: true, capture: true }));

  window.addEventListener('keydown', (e) => {
    if (mode === 'flat' || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (d) { e.preventDefault(); turn(Math.round(T) + d); } else if (e.key === 'Home') go(1); else if (e.key === 'End') turn(END);
  });

  // phone: swipe left or up for the next page, right or down for the one before
  let drag = null, moved = false;
  const zoomed = () => window.visualViewport && window.visualViewport.scale > 1.05;
  window.addEventListener('pointerdown', (e) => {
    moved = false; if (mode !== 'narrow' || e.pointerType === 'mouse') return;
    if (!e.isPrimary) { if (drag) { drag = null; turn(Math.round(T), 300); } return; }
    if (zoomed()) return;
    cancelAnimationFrame(frame); drag = { x: e.clientX, y: e.clientY, at: T, from: Math.round(T), time: e.timeStamp, by: 0 };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    const x = drag.x - e.clientX, y = drag.y - e.clientY, m = Math.abs(x) > Math.abs(y) ? x : y;
    if (!moved && Math.abs(m) < 8) return;
    moved = true; drag.by = m; if (calm()) return;
    T = clamp(clamp(drag.at + m / (geo.w * 0.8), drag.from - 1, drag.from + 1), 0, END); draw();
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return; const { by, from, time } = drag; drag = null;
    const quick = Math.abs(by) / Math.max(1, e.timeStamp - time) > 0.35 && Math.abs(by) > 24, on = moved && (quick || Math.abs(by) > geo.w * 0.22);
    if (moved || T % 1) turn(from + (on ? Math.sign(by) : 0), 420);
  });
  window.addEventListener('pointercancel', () => { if (drag) { const f = drag.from; drag = null; turn(f, 300); } });
  window.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (ui.desk) ui.desk.style.touchAction = zoomed() ? 'auto' : ''; });

  // narrow window with a mouse wheel: one page per scroll
  let sum = 0, last = 0, lock = false;
  window.addEventListener('wheel', (e) => {
    if (mode !== 'narrow' || e.ctrlKey) return;
    const gap = e.timeStamp - last; last = e.timeStamp; if (gap > 160) { sum = 0; lock = false; } if (lock) return;
    sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(sum) > 30) { lock = true; turn(Math.round(T) + Math.sign(sum)); }
  }, { passive: true });

  window.addEventListener('resize', () => { if (!printing) layout(); });
  let printing = false;
  window.addEventListener('beforeprint', () => { printing = true; layout({ mode: 'flat' }); });
  window.addEventListener('afterprint', () => { printing = false; layout(); });

  // ---- open ----
  const back = history.state && Math.max(2, history.state.place); // a reload never skips the opening
  place = fromHash() || back || 0; said = place;
  layout();
  if (document.fonts) document.fonts.ready.then(() => { if (mode !== 'flat') layout(); });
})();
