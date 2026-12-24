// Turns the plain sections in index.html into a book.
// Laptop and tablet: two pages open, scrolling turns them.
// Phone: one page at a time, a swipe turns it.
// Very short or zoomed-in screens and print keep the plain page.
(() => {
  'use strict';
  const TURN = 560; // pixels of scroll per page turn on a laptop
  const root = document.documentElement, source = document.getElementById('source');
  const contents = document.getElementById('contents'), opening = document.getElementById('opening'), elsewhere = document.getElementById('elsewhere');
  const chapters = [...source.querySelectorAll('.chapter')].filter((c) => c !== elsewhere);
  const parts = [opening, elsewhere, contents, ...chapters], names = parts.map((p) => p.id);
  const figures = new Map(chapters.map((c) => [c, c.querySelector('figure')]));
  const title = (k) => k === 0 ? 'Cover' : parts[k - 1].querySelector('h1, h2').textContent;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => calmQuery.matches;
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const folio = (i) => i * 2 + 6; // a chapter's photo is on the left page, its text on the right
  // page numbers in the contents, once a chapter is written (remove data-tbd)
  chapters.forEach((c, i) => { const s = contents.querySelector('a[href="#' + c.id + '"] .pg'); if (s && !('tbd' in c.dataset)) s.textContent = folio(i); });

  let mode = 'flat', T = 0, END = 0, sheets = [], frame = 0, autoTimer = 0, place = 0, said = 0, geo = {}, ui = {};

  // "place" is where the reader is, whatever the screen:
  // 0 cover, 1 opening, 2 elsewhere, 3 contents, 4 and up the chapters.
  const toTurn = (k) => mode === 'wide' ? (k < 2 ? k : k - 1) : k;
  const toPlace = (t) => mode === 'wide' ? (t < 2 ? t : t + 1) : t;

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
    opening.classList.add('opening');
    const toc = el('div', 'in toc', contents), intro = el('div', 'in', opening), links = el('div', 'in', elsewhere), list = [];
    if (mode === 'wide') {
      const photo = (i) => figures.get(chapters[i]) ? face('back', el('div', 'in', figures.get(chapters[i]))) : face('back'); // no photo: an empty page
      const text = (i) => face('front', el('div', 'in', chapters[i]), folio(i));
      const photos = chapters.map((_, i) => photo(i));
      list.push([cover(), face('back', intro, 1)], [face('front', links, 2), face('back', toc, 3)], [face('front'), photos[0] || face('back blank')]);
      chapters.forEach((_, i) => list.push([text(i), photos[i + 1] || face('back blank')]));
    } else {
      list.push([cover()], [face('front', intro, 1)], [face('front', links, 2)], [face('front', toc, 3)]);
      chapters.forEach((c, i) => list.push([face('front', el('div', 'in', c), folio(i))]));
      list.forEach((s) => s.push(face('back blank')));
    }
    END = list.length - 1;
    sheets = list.map(([front, back]) => ({ node: el('div', 'sheet', front, back), front, back, shades: [front, back].map((f) => f.querySelector('.shade')) }));
    const button = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.onclick = fn; return b; };
    ui.left = el('div', 'board l'); ui.under = el('div', 'under');
    ui.book = el('div', '', el('div', 'board r'), ui.left, ui.under, el('div', 'block'), ...sheets.map((s) => s.node), ui.fallR = el('div', 'fall r'), ui.fallL = el('div', 'fall l')); ui.book.id = 'book';
    ui.controls = el('div', 'controls', button('back', () => turn(Math.round(T) - 1)), button('contents', () => go(3, true)), button('next', () => turn(Math.round(T) + 1)), soundButton());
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
    parts.forEach((p, i) => { p.id = names[i]; }); source.append(...parts);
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

  // ---- a sheet of paper bends as it turns ----
  // While it is in the air, the sheet is shown as narrow strips that follow a curve.
  const smooth = (x) => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
  function leafOf(s) {
    if (s.leaf) return s.leaf;
    const W = ui.book.clientWidth, count = mode === 'wide' ? 16 : 12, sw = W / count, strips = [];
    const half = (page, cls, left) => {
      const copy = page.cloneNode(true), dark = el('div', 'dark'), h = el('div', cls, copy, dark);
      copy.removeAttribute('style'); copy.style.width = W + 'px'; copy.style.left = left + 'px'; return [h, dark];
    };
    for (let k = 0; k < count; k++) {
      const [f, fd] = half(s.front, 'half', -k * sw), [b, bd] = half(s.back, 'half over', -(W - (k + 1) * sw - 1));
      const n = el('div', 'strip', f, b); n.style.width = sw + 1 + 'px'; strips.push({ n, fd, bd });
    }
    const node = el('div', 'leaf', ...strips.map((x) => x.n)); node.inert = true; node.setAttribute('aria-hidden', 'true'); ui.book.append(node);
    return (s.leaf = { node, strips, sw });
  }
  function bend(s, e) {
    const { node, strips, sw } = leafOf(s), lead = 0.5; let x = 0, z = 0;
    const angle = (u) => Math.PI * smooth(e * (1 + lead) - lead * (1 - u)); // the outer edge leads
    const tone = (v) => 'rgba(43,39,37,' + v.toFixed(3) + ')', front = (u) => tone(0.34 * (1 - Math.max(0, Math.cos(angle(u))))), over = (u) => tone(0.2 * (1 - Math.max(0, -Math.cos(angle(u)))));
    node.style.display = 'block';
    strips.forEach((p, k) => {
      const a = angle((k + 0.5) / strips.length), u0 = k / strips.length, u1 = (k + 1) / strips.length;
      p.n.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,' + z.toFixed(2) + 'px) rotateY(' + -a.toFixed(4) + 'rad)';
      p.fd.style.background = 'linear-gradient(90deg,' + front(u0) + ',' + front(u1) + ')'; p.bd.style.background = 'linear-gradient(270deg,' + over(u0) + ',' + over(u1) + ')';
      x += Math.cos(a) * sw; z += Math.sin(a) * sw;
    });
  }
  const dropLeaves = () => sheets.forEach((s) => { if (s.leaf) { s.leaf.node.remove(); s.leaf = null; } });
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 300));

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
    dropLeaves(); if (fit() < 0.7) { bigText = w; return layout(); }
    draw(); if (!calm()) later(() => { if (mode !== 'flat') sheets.forEach((s, i) => { if (i && i < END) leafOf(s); }); });
  }

  // ---- drawing one moment of the book ----
  function draw() {
    const wide = mode === 'wide', n = Math.min(END - (wide ? 1 : 0), Math.floor(T));
    const flip = (i) => {
      if (i >= END) return 0; if (!wide) return clamp(T - i, 0, 1);
      const f = clamp((T - i - 0.12) / 0.76, 0, 1), e = f * f * (3 - 2 * f); return calm() ? Math.round(e) : e;
    };
    let up = 0; // how far the sheet in the air has turned
    sheets.forEach((s, i) => {
      const e = flip(i), front = e < 0.5 && (i === n || i === n + 1), back = e >= 0.5 && (i === n || (wide && i === n - 1));
      const air = i > 0 && e > 0.001 && e < 0.999 && !calm(); if (air) { bend(s, e); up = e; } else if (s.leaf) s.leaf.node.style.display = 'none';
      if (i && !moving && wide && s.e !== undefined && (s.e < 0.5) !== (e < 0.5)) rustle(0.15); // scrolled past upright: the page will turn
      if (air && e > 0.04 && e < 0.96) s.up = true; else if (s.up && (e < 0.03 || e > 0.97)) { s.up = false; hush(); } // the page has landed
      s.e = e;
      const show = !air && (front || back), st = s.node.style;
      st.visibility = show ? 'visible' : 'hidden'; s.front.style.visibility = show && front ? 'visible' : 'hidden'; s.back.style.visibility = show && back ? 'visible' : 'hidden';
      if (!show) return;
      st.transform = 'rotateY(' + -180 * e + 'deg)'; st.zIndex = e < 0.5 ? 40 - i : 40 + i;
      const dark = Math.sin(e * Math.PI) * 0.22; s.shades.forEach((x) => { x.style.opacity = dark; });
    });
    ui.fallR.style.opacity = up && (1 - up) * Math.min(1, up * 4); ui.fallL.style.opacity = up && up * Math.min(1, (1 - up) * 4);
    ui.left.style.visibility = flip(0) >= 0.5 ? 'visible' : 'hidden'; ui.under.style.visibility = T >= 1 ? 'visible' : 'hidden';
    if (wide) ui.book.style.transform = 'scale(' + geo.z + ') translateX(' + -250 * (1 - flip(0)) + 'px)';
  }

  // ---- moving ----
  let moving = false;
  function animate(to, ms, step, done, ease) {
    cancelAnimationFrame(frame); moving = true; const t0 = performance.now(), from = step.from;
    const run = (t) => { const f = clamp((t - t0) / ms, 0, 1); step(f < 1 ? from + (to - from) * ease(f) : to); if (f < 1) frame = requestAnimationFrame(run); else { moving = false; if (done) done(); } };
    frame = requestAnimationFrame(run);
  }
  function turn(to, ms, done) {
    to = clamp(to, 0, END); const wide = mode === 'wide';
    const put = (v) => { T = v; if (wide) ui.scroller.scrollTop = v * TURN; draw(); };
    const end = () => { settled(true); if (done) done(); };
    if (calm()) { cancelAnimationFrame(frame); put(to); return end(); }
    // a jump of several pages lands beside the target, then turns one leaf
    put.from = Math.abs(to - T) > 1 ? to - Math.sign(to - T) : T;
    if (Math.abs(to - T) > 0.5 && Math.min(to, to > T ? to - 1 : to) > 0) rustle(0, wide ? 0.13 : 0.04); // the cover (sheet 0) is silent
    // a tap turns the page at a steady pace, letting go of a swipe carries on from the finger
    const ease = ms ? (f) => 1 - Math.pow(1 - f, 3) : wide ? (f) => f : (f) => f * f * (3 - 2 * f);
    animate(to, ms || (wide ? 1100 : 850), put, end, ease);
  }
  function go(k, focus) {
    turn(toTurn(k), 0, () => { if (!focus || mode === 'flat') return; place = k; remember(); const p = parts[k - 1], h = p && (p.querySelector('h1, h2') || p); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } });
  }
  let settleTimer = 0;
  function settled(now) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (mode === 'flat') return;
      if (mode === 'wide' && !moving && !holding && Math.abs(T - Math.round(T)) > 0.02) return turn(Math.round(T), 450); // no page stays in the air
      if (Math.abs(T - Math.round(T)) > 0.15) return;
      const k = toPlace(Math.round(T)); if (toTurn(place) !== Math.round(T)) place = k;
      if (said !== k) { said = k; ui.live.textContent = title(k); } remember();
    }, now ? 0 : 200);
  }
  // the address follows the reader, so any chapter can be shared as a link
  function remember() {
    const hash = place > 1 ? '#' + names[place - 1] : ''; if (location.hash === hash && history.state && history.state.place === place) return;
    try { history.replaceState({ place }, '', location.pathname + location.search + hash); } catch (e) { /* opened from a file */ }
  }
  const fromHash = () => names.indexOf(decodeURIComponent(location.hash.slice(1))) + 1;

  // ---- what the reader does ----
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || mode === 'flat' || e.metaKey || e.ctrlKey) return;
    const k = names.indexOf(a.getAttribute('href').slice(1)) + 1; if (!k) return;
    e.preventDefault(); try { history.pushState({ place: k }, '', a.getAttribute('href')); } catch (x) { /* opened from a file */ } go(k, true);
  });
  window.addEventListener('popstate', (e) => { if (mode === 'flat') return; go((e.state && e.state.place) || fromHash() || 1); });

  // the cover opens by itself once, unless the reader does something first
  let touched = false;
  function arm() { clearTimeout(autoTimer); if (!touched && place === 0) autoTimer = setTimeout(() => { if (mode !== 'flat' && T === 0) turn(1, 1500); }, 1100); }
  const halt = () => { touched = true; clearTimeout(autoTimer); if (mode === 'wide') { cancelAnimationFrame(frame); moving = false; } };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((k) => window.addEventListener(k, halt, { passive: true, capture: true }));

  let holding = false;
  ['touchstart', 'pointerdown'].forEach((k) => window.addEventListener(k, () => { holding = true; }, { passive: true }));
  ['touchend', 'touchcancel', 'pointerup'].forEach((k) => window.addEventListener(k, () => { holding = false; if (mode === 'wide') settled(); }, { passive: true }));

  // ---- the sound of a page, off until the reader turns it on ----
  // Browsers only allow sound after a tap, click or key.
  let audio = null, clips = [], files = [], muted = true, missed = 0, lastPlayed = 0, lastClip = -1, playing = null;
  try { muted = localStorage.getItem('ooo-sound') !== 'on'; } catch (e) { /* storage is blocked */ }
  const load = () => { if (!files.length && /^http/.test(location.protocol)) files = [1, 2, 3, 4].map((n) => fetch('sounds/flip-' + n + '.mp3').then((r) => r.arrayBuffer()).catch(() => null)); };
  if (!muted) later(load);
  function rustle(skip = 0, wait = 0) { // seconds into the clip, seconds before it starts
    const now = performance.now(); if (muted || now - lastPlayed < 220) return;
    if (!audio || audio.state !== 'running' || !clips.length) { missed = now; return; }
    lastPlayed = now; const src = audio.createBufferSource(), vol = audio.createGain();
    let n = Math.floor(Math.random() * clips.length); if (n === lastClip && clips.length > 1) n = (n + 1) % clips.length; lastClip = n; // never the same one twice in a row
    src.buffer = clips[n]; src.playbackRate.value = 1 + Math.random() * 0.08; vol.gain.value = 0.5;
    src.connect(vol).connect(audio.destination); hush(); src.start(audio.currentTime + wait, skip); playing = { src, vol, from: audio.currentTime + wait };
  }
  // the sound ends with the turn: a very short fade once the page lies flat
  function hush() {
    missed = 0; if (!playing) return; const { src, vol, from } = playing, t = Math.max(audio.currentTime, from + 0.25); playing = null;
    vol.gain.setValueAtTime(0.5, t); vol.gain.linearRampToValueAtTime(0, t + 0.09); src.stop(t + 0.1);
  }
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || muted) return; load(); if (!files.length) return;
    if (!audio) { audio = new AC(); files.forEach((f) => f.then((d) => d && audio.decodeAudioData(d, (c) => { clips.push(c); if (performance.now() - missed < 500) rustle(); }, () => {}))); }
    if (audio.state !== 'running') audio.resume().then(() => { if (performance.now() - missed < 500) rustle(); }).catch(() => {});
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach((k) => window.addEventListener(k, unlock, { passive: true, capture: true }));
  function soundButton() {
    const b = el('button', 'sound'); b.type = 'button'; b.setAttribute('aria-label', 'Page sound');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z"/><path class="on" d="M15.500 9.200c1.500 1.600 1.500 4 0 5.600M18 6.800c2.900 2.900 2.900 7.500 0 10.400"/><path class="off" d="M16 9.700l4.600 4.600M20.600 9.700L16 14.300"/></svg>';
    const show = () => b.setAttribute('aria-pressed', String(!muted)); show();
    b.onclick = () => { muted = !muted; try { localStorage.setItem('ooo-sound', muted ? 'off' : 'on'); } catch (e) { /* storage is blocked */ } show(); if (!muted) { unlock(); rustle(); } };
    return b;
  }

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
    const to = clamp(from + (on ? Math.sign(by) : 0), 0, END);
    if (to !== from && Math.min(to, from) > 0 && !calm()) rustle(Math.abs(T - from) * 0.25); // only when the page really turns
    if (moved || T % 1) turn(to, 520);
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
  const back = history.state && history.state.place;
  place = fromHash() || back || 0; said = place;
  layout();
  if (document.fonts) document.fonts.ready.then(() => { if (mode !== 'flat') layout(); });
})();
