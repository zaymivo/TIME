/* TIME LOCK by Zaymivo
   Date it. Shrink it. Show it.
   Plain JavaScript, no build step. Everything is saved on the viewer's own phone (localStorage). */
(() => {
'use strict';

const CFG = self.TIMELOCK_CONFIG || {};
const KEY = 'timelock.v1';
const PLEDGE = 'I will not waste my time';
const BANNED = /\b(some ?day|later|eventually|one day|tomorrow|kal)\b/i;
const LEVELS = [
  { n: 3, name: 'Spark', c: '#F5B83D' },
  { n: 7, name: 'Ignite', c: '#F26B2A' },
  { n: 21, name: 'Blaze', c: '#C8243B' },
  { n: 66, name: 'Forged', c: '#B9A6F2' },
  { n: 100, name: 'Timeless', c: '#3ED6C8' }
];
const PLACES = [['Home', 'home'], ['My desk', 'my desk'], ['Gym', 'the gym'], ['Library', 'the library'], ['College', 'college']];
const STEPS = ['Open the book', 'Read one page', 'Write one idea', 'Put my shoes on', 'Set up my desk', 'Do 5 push-ups'];
const TIMES = ['07:00', '09:00', '18:00', '21:00'];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* ---------------- state ---------------- */
function defaults() {
  return {
    v: 1, pledged: false, name: '', tasks: [], tomorrows: 0, focusMin: 0, seenVideo: '', levelSeen: 0,
    bannerSeen: '', installHidden: false, draft: null,
    settings: { nudge: '', remind: false, sound: true, haptics: true, clock: true }
  };
}
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const d = defaults();
      return { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) }, tasks: Array.isArray(raw.tasks) ? raw.tasks.filter(validTask) : [] };
    }
  } catch (e) {}
  return defaults();
}
function validTask(t) { return t && typeof t === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && /^\d{2}:\d{2}$/.test(t.time) && typeof t.what === 'string'; }
let S = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ---------------- dates (always local time) ---------------- */
const pad = n => String(n).padStart(2, '0');
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pkey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = pkey(k); d.setDate(d.getDate() + n); return dkey(d); };
const today = () => dkey(new Date());
const startOf = t => { const [h, m] = t.time.split(':').map(Number); const d = pkey(t.date); d.setHours(h, m, 0, 0); return d; };
const fmtDay = k => {
  const t = today();
  if (k === t) return 'today';
  if (k === addDays(t, 1)) return 'tomorrow';
  return pkey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
const fmtDayLong = k => pkey(k).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = hm => { const [h, m] = hm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const weekKey = k => { const d = pkey(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dkey(d); };
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const where = p => /^(at|in|on|near|inside)\b/i.test(p) ? p : 'at ' + p;
function dur(ms) {
  const s = Math.ceil(ms / 1000);
  if (s >= 172800) return `${Math.floor(s / 86400)}d ${Math.floor(s % 86400 / 3600)}h`;
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}
const secsLeftToday = () => { const n = new Date(), e = new Date(n); e.setHours(24, 0, 0, 0); return Math.max(0, Math.floor((e - n) / 1000)); };

/* ---------------- tasks + streak ---------------- */
const taskOn = k => S.tasks.find(t => t.date === k);
const byId = id => S.tasks.find(t => t.id === id);
const upcoming = () => S.tasks.filter(t => !t.doneAt && t.date >= today()).sort((a, b) => startOf(a) - startOf(b));

function streak() {
  const done = new Set(S.tasks.filter(t => t.doneAt).map(t => t.date));
  const missed = new Set(S.tasks.filter(t => !t.doneAt && t.date < today()).map(t => t.date));
  const T = today(), frozen = new Set(), used = new Set();
  let run = 0, best = 0;
  if (done.size) {
    const first = [...done].sort()[0];
    for (let k = first; k <= T; k = addDays(k, 1)) {
      if (done.has(k)) run++;
      else if (k === T) { /* today is still open */ }
      else if (run > 0 && !used.has(weekKey(k))) { used.add(weekKey(k)); frozen.add(k); }
      else run = 0;
      best = Math.max(best, run);
    }
  }
  const lvl = [...LEVELS].reverse().find(l => run >= l.n) || null;
  const next = LEVELS.find(l => run < l.n) || null;
  return { cur: run, best, done, missed, frozen, freezeReady: !used.has(weekKey(T)), lvl, next };
}

/* ---------------- sound + haptics (made in code, no files) ---------------- */
let AC = null;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function tone(f, d, type = 'sine', vol = .14, delay = 0) {
  if (!S.settings.sound) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .03);
}
function noise(d, vol, delay, freq) {
  if (!S.settings.sound) return; const a = ac(); if (!a) return;
  const t = a.currentTime + delay, b = a.createBuffer(1, Math.ceil(a.sampleRate * d), a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
const SFX = {
  tap() { tone(880, .05, 'sine', .05); },
  tick() { tone(2300, .025, 'square', .025); },
  clock(odd) { // mechanical tick-tock: a click of filtered noise plus a tiny wooden ping
    noise(.03, odd ? .28 : .34, 0, odd ? 2300 : 3300);
    tone(odd ? 1050 : 1350, .045, 'sine', .035);
  },
  lock() { noise(.09, .5, 0, 700); tone(120, .22, 'sine', .32); noise(.035, .35, .1, 3400); tone(2000, .05, 'square', .05, .1); },
  chime() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 1, 'sine', .11, i * .09)); },
  level() { [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 1.3, 'triangle', .09, i * .08)); },
  nope() { tone(190, .16, 'sawtooth', .06); tone(150, .22, 'sawtooth', .06, .11); },
  boom() { // deep hit when the clock starts: a falling sub tone, a dull thud and a high shimmer
    if (!S.settings.sound) return; const a = ac(); if (!a) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + 1.1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + 1.4);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.5);
    noise(.4, .35, 0, 260); tone(1568, 1.6, 'sine', .035, .06); tone(2093, 1.4, 'sine', .02, .12);
  },
  windup() { // a ratchet that starts fast and slows down, in step with the spinning hands
    let t = .05, i = 0;
    while (t < 2.7 && i < 70) {
      const k = t / 2.7;
      noise(.022, .16 + .14 * k, t, i % 2 ? 2400 : 3300); tone(i % 2 ? 1050 : 1350, .03, 'sine', .02 + .02 * k, t);
      t += .026 + .62 * k ** 2.4; i++;
    }
  },
  roll(k) { tone(1500 - 700 * k, .028, 'square', .016); }, // counter digits rolling
  land() { tone(98, .7, 'sine', .32); noise(.18, .22, 0, 420); tone(784, 1.2, 'sine', .07, .05); tone(1175, 1.1, 'sine', .04, .1); }
};
let audioOn = false;
function unlockAudio() {
  const a = ac(); if (!a) return;
  if (a.state === 'running') { markAudio(); return; }
  a.resume().then(markAudio).catch(() => {});
}
let hintDone = false; // the "Tap for sound" hint shows until the first tap anywhere
function markAudio() { audioOn = true; }
function endHint() { if (hintDone) return; hintDone = true; $$('.snd').forEach(b => b.classList.remove('hint')); }
addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
addEventListener('keydown', unlockAudio, { capture: true });
const ticking = () => S.settings.sound && S.settings.clock;
function sndBtn() {
  const on = ticking();
  return `<button class="snd${on && !hintDone ? ' hint' : ''}" data-act="clocksnd" aria-pressed="${on}" aria-label="${on ? 'Mute the clock' : 'Play the clock sound'}"><svg viewBox="0 0 24 24"><use href="${on ? '#i-sound' : '#i-mute'}"/></svg><span>Tap for sound</span></button>`;
}
function buzz(p) { if (S.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ---------------- small UI helpers ---------------- */
let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2800);
}
function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
function stamp(text, color) {
  const el = document.createElement('div'); el.className = 'stamp'; el.textContent = text;
  if (color) { el.style.color = color; el.style.borderColor = color; }
  document.body.append(el); setTimeout(() => el.remove(), 1800);
}
let sheetClose = null;
function openSheet(html, mount, onClose) {
  const sh = $('#sheet'), p = $('.panel', sh);
  p.innerHTML = html; sh.hidden = false; sheetClose = onClose || null;
  if (mount) mount(p);
  setTimeout(() => (p.querySelector('[autofocus]') || p).focus?.(), 60);
}
function closeSheet() {
  const sh = $('#sheet'); if (sh.hidden) return;
  sh.hidden = true; $('.panel', sh).innerHTML = '';
  const f = sheetClose; sheetClose = null; f && f();
}

/* confetti in the video's palette */
function confetti(n = 140) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#fx'), x = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  if (!x) return;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['#F5B83D', '#10B57A', '#3ED6C8', '#F26B2A', '#B9A6F2', '#F5F0E6', '#1F47E6'];
  const P = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 60, y: innerHeight * .42,
    vx: (Math.random() - .5) * 13, vy: -Math.random() * 15 - 4, r: Math.random() * 6 + 4,
    a: Math.random() * 6, va: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0], s: Math.random() < .3
  }));
  const t0 = performance.now();
  (function f(now) {
    const k = (now - t0) / 2600; x.clearRect(0, 0, innerWidth, innerHeight);
    if (k > 1) return;
    for (const p of P) {
      p.vy += .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.globalAlpha = 1 - k * k; x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c;
      if (p.s) { x.beginPath(); x.arc(0, 0, p.r / 2, 0, 7); x.fill(); } else x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      x.restore();
    }
    requestAnimationFrame(f);
  })(t0);
}

/* ---------------- the clock ---------------- */
const RAD = Math.PI / 180;
const pt = (a, r) => [+(r * Math.sin(a * RAD)).toFixed(2), +(-r * Math.cos(a * RAD)).toFixed(2)];
const dialAngle = d => ((d.getHours() % 12) * 60 + d.getMinutes() + d.getSeconds() / 60) / 720 * 360;
function clockSVG(id, task, spin) {
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0, [x1, y1] = pt(i * 6, big ? 86 : 90), [x2, y2] = pt(i * 6, 96);
    ticks += `<line class="tick${big ? ' big' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  const nums = [12, 3, 6, 9].map((n, i) => { const [x, y] = pt(i * 90, 74); return `<text x="${x}" y="${y + 3}" text-anchor="middle">${n}</text>`; }).join('');
  let pin = '';
  if (task) {
    const [x, y] = pt(dialAngle(startOf(task)), 100);
    pin = `<g class="lockpin" transform="translate(${x} ${y})"><circle r="9" fill="#10B57A" stroke="#0A0D1A" stroke-width="3"/><path d="M-2.6 -1v-1.6a2.6 2.6 0 0 1 5.2 0V-1" fill="none" stroke="#04150E" stroke-width="1.5"/><rect x="-3.6" y="-1.4" width="7.2" height="5" rx="1.4" fill="#04150E"/></g>`;
  }
  return `<svg class="clock" data-clock="${id}" ${spin ? `data-spin="${Date.now()}"` : ''} ${task ? `data-task="${task.id}"` : ''} viewBox="-112 -112 224 224" style="--ac:#10B57A" role="img" aria-label="Clock">
    <circle r="104" fill="rgba(255,255,255,.035)" stroke="rgba(255,255,255,.1)"/>
    <circle r="64" fill="none" stroke="rgba(255,255,255,.05)"/>
    ${ticks}${nums}
    <path class="arc" id="${id}-arc" d="" stroke="#10B57A" stroke-width="5" opacity=".9"/>
    ${pin}
    <line class="hand" id="${id}-h" x1="0" y1="8" x2="0" y2="-52" stroke="#F5F0E6" stroke-width="6"/>
    <line class="hand" id="${id}-m" x1="0" y1="10" x2="0" y2="-80" stroke="#F5F0E6" stroke-width="3.6"/>
    <line class="hand" id="${id}-s" x1="0" y1="18" x2="0" y2="-90" stroke="#F5B83D" stroke-width="1.6"/>
    <circle r="5.5" fill="#F5B83D"/><circle r="2" fill="#0A0D1A"/>
  </svg>`;
}
let clockRaf = 0;
function clockLoop() {
  cancelAnimationFrame(clockRaf);
  let lastSec = -1;
  const f = () => {
    const clocks = $$('svg[data-clock]');
    if (!clocks.length) return;
    const sec = new Date().getSeconds();
    if (sec !== lastSec) {
      const spinning = clocks.some(c => c.dataset.spin && Date.now() - +c.dataset.spin < 2800);
      if (lastSec !== -1 && !spinning && audioOn && ticking() && $('#focus').hidden && document.visibilityState === 'visible') SFX.clock(sec % 2);
      lastSec = sec;
    }
    for (const c of clocks) {
      const id = c.dataset.clock;
      let n = new Date();
      if (c.dataset.spin) { // spins fast, then settles on the real time
        const e = (Date.now() - +c.dataset.spin) / 1000;
        n = new Date(n.getTime() - 43200e3 * 3 * Math.exp(-e * 1.4));
      }
      const s = n.getSeconds() + n.getMilliseconds() / 1000, m = n.getMinutes() + s / 60, h = (n.getHours() % 12) + m / 60;
      $(`#${id}-s`, c)?.setAttribute('transform', `rotate(${s * 6})`);
      $(`#${id}-m`, c)?.setAttribute('transform', `rotate(${m * 6})`);
      $(`#${id}-h`, c)?.setAttribute('transform', `rotate(${h * 30})`);
    }
    clockRaf = requestAnimationFrame(f);
  };
  f();
}
function updateArc() {
  for (const c of $$('svg[data-clock][data-task]')) {
    const t = byId(c.dataset.task), arc = $(`#${c.dataset.clock}-arc`, c);
    if (!t || !arc) continue;
    const now = new Date(), diff = (startOf(t) - now) / 60000;
    if (t.doneAt || diff <= 0 || diff > 720) { arc.setAttribute('d', ''); continue; }
    const a0 = dialAngle(now), a1 = a0 + diff / 720 * 360, [x0, y0] = pt(a0, 100), [x1, y1] = pt(a1, 100);
    arc.setAttribute('d', `M${x0} ${y0}A100 100 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`);
  }
}

/* ---------------- router ---------------- */
let tab = 'today';
const VIEWS = { today: vToday, plan: vPlan, you: vYou };
let renderedDay = today();
function go(t, keepScroll) {
  if (!VIEWS[t]) t = 'today';
  tab = t; document.body.dataset.tab = t;
  $$('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.go === t ? 'page' : 'false'));
  render();
  if (!keepScroll) scrollTo({ top: 0 });
}
function render() {
  renderedDay = today();
  $('#view').innerHTML = VIEWS[tab]();
  if (tab === 'plan') mountPlan();
  if (tab === 'you') mountYou();
  tick(); clockLoop();
}

/* ---------------- TODAY ---------------- */
function greet() { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function vToday() {
  const st = streak(), T = today(), t = taskOn(T), nxt = upcoming()[0];
  const shown = t && !t.doneAt ? t : (!t ? nxt : null);
  const passed = t && !t.doneAt && startOf(t) <= new Date();
  const title = !t ? (nxt ? 'Next lock is set.' : 'Nothing locked yet.') : t.doneAt ? 'You showed up.' : passed ? 'It\u2019s time.' : 'Locked in.';
  let h = `<section><p class="sub">${greet()}${S.name ? ', ' + esc(S.name) : ''} · ${esc(fmtDayLong(T))}</p><h1 class="h">${title}</h1></section>`;
  h += yesterdayBanner(st);
  if (!t || !t.doneAt) h += `<section class="clockwrap">${clockSVG('ck', shown)}${sndBtn()}</section><section class="count" data-count="${shown ? shown.id : ''}"></section>`;

  if (t && t.doneAt) {
    const tm = taskOn(addDays(T, 1));
    h += `<section class="card glow" style="--g1:var(--emerald);--g2:var(--gold)">
      <div class="done-badge"><svg><use href="#i-check"/></svg>Done today</div>
      <div class="task">${esc(t.what)}</div>
      <p class="quote">Time didn\u2019t speed up today. You gave it something to remember.</p>
      <div style="margin-top:16px">${tm
        ? `<div class="banner r1"><svg><use href="#i-lock"/></svg><span>Tomorrow is locked: <b>${esc(tm.what)}</b> at ${esc(fmtTime(tm.time))}.</span></div>`
        : `<button class="btn em block" data-act="again" data-id="${t.id}"><svg><use href="#i-lock"/></svg>Lock the same for tomorrow</button>`}</div>
    </section>`;
  } else if (t) {
    h += `<section class="card glow">
      <span class="rule r1">Rule 1 · Date it</span>
      <div class="task">${esc(t.what)}</div>
      <div class="facts"><span class="fact">${esc(cap1(fmtDay(t.date)))}</span><span class="fact">${esc(fmtTime(t.time))}</span><span class="fact">${esc(where(t.place))}</span></div>
      <div class="step"><small>Rule 2 · First 2 minutes</small><b>${esc(t.step)}</b></div>
      <div style="display:grid;gap:10px">
        <button class="btn tq block" data-act="start" data-id="${t.id}"><svg><use href="#i-play"/></svg>Start 2 minutes</button>
        <button class="btn pri block" data-act="done" data-id="${t.id}"><svg><use href="#i-check"/></svg>I did it</button>
        <div class="row"><button class="btn sm grow" data-act="showit" data-id="${t.id}"><svg><use href="#i-img"/></svg>Show it</button><button class="btn sm ghost grow" data-act="move" data-id="${t.id}">Move to tomorrow</button></div>
      </div>
    </section>`;
  } else {
    h += `<section class="card empty">
      <p class="quote">\u201cSomeday\u201d is not a day of the week.</p>
      <p class="sub" style="margin:10px 0 16px">${nxt ? `Your next lock: <b>${esc(nxt.what)}</b>, ${esc(fmtDay(nxt.date))} at ${esc(fmtTime(nxt.time))}. Lock something small for today too.` : 'Pick one thing. Give it a day, a time and a place.'}</p>
      <button class="btn pri block" data-act="goplan"><svg><use href="#i-lock"/></svg>Lock a task for today</button>
    </section>`;
  }

  h += streakCard(st);
  h += videoCard(true);
  h += installCard();
  return h;
}
function yesterdayBanner(st) {
  const y = addDays(today(), -1);
  if (S.bannerSeen === y || !st.missed.has(y)) return '';
  const fr = st.frozen.has(y);
  return `<div class="banner ${fr ? 'rv' : 'rc'}"><svg><use href="${fr ? '#i-snow' : '#i-flame'}"/></svg><span class="grow">${fr
    ? 'Yesterday slipped. Your weekly streak freeze saved your streak.'
    : 'Yesterday\u2019s lock slipped and the streak reset. Today is a new day one.'}</span><button class="btn sm ghost" data-act="hidebanner" aria-label="Hide">OK</button></div>`;
}
function streakCard(st) {
  const nx = st.next, prev = st.lvl ? st.lvl.n : 0;
  const pct = nx ? Math.round((st.cur - prev) / (nx.n - prev) * 100) : 100;
  return `<section class="card" data-act="goyou" role="button" tabindex="0" aria-label="Open your streak">
    <div class="streakpill"><svg><use href="#i-flame-solid"/></svg><div class="grow"><div class="n">${st.cur}</div><div class="t">day streak${st.lvl ? ` · ${st.lvl.name}` : ''}</div></div>
    <span class="rule ${st.freezeReady ? 'rv' : 'rc'}"><svg width="14" height="14"><use href="#i-snow"/></svg>${st.freezeReady ? 'Freeze ready' : 'Freeze used'}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="note">${nx ? `${nx.n - st.cur} more day${nx.n - st.cur === 1 ? '' : 's'} to ${nx.name}` : 'Timeless. You don\u2019t need reminding.'}</p>
  </section>`;
}
function channelLink() {
  const u = (CFG.channelUrl || '').trim();
  return /^https:\/\//.test(u) ? u + (u.includes('?') ? '&' : '?') + 'sub_confirmation=1' : '';
}

/* ---------------- new videos + push alerts ----------------
   latest.json is written every hour by the GitHub Action in .github/workflows/latest-video.yml,
   which reads the channel's public YouTube feed. Push alerts go out through OneSignal once
   oneSignalAppId is set in config.js and the REST key is saved as a GitHub secret. */
let VID = (CFG.latestVideo && CFG.latestVideo.id) ? { ...CFG.latestVideo } : {};
const ytId = v => /^[\w-]{11}$/.test(v.id || '') ? v.id : '';
async function fetchLatest() {
  const urls = [CFG.latestUrl, 'latest.json'].filter(Boolean);
  for (const u of urls) {
    try {
      const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' });
      if (!r.ok) continue;
      const d = await r.json();
      if (!d || !d.id || !d.title) continue;
      const fresh = { id: String(d.id), title: String(d.title).slice(0, 140), url: /^https:\/\/(www\.)?youtube\.com\//.test(d.url || '') ? d.url : '' };
      const changed = fresh.id !== VID.id;
      VID = fresh;
      if (!S.vidBase) { S.vidBase = fresh.id; save(); }
      else if (S.vidBase !== fresh.id) {
        S.vidBase = fresh.id; save();
        // the push service already alerts closed phones; this covers people who only allowed TIME LOCK's own reminders
        if (!pushReady && S.settings.remind && canNotify() && Notification.permission === 'granted') notify(`New from ${CFG.channelName || 'Zaymivo'}`, fresh.title, 'video-' + fresh.id);
      }
      if (changed && (tab === 'today' || tab === 'you') && $('#gate').hidden && $('#sheet').hidden) render();
      return;
    } catch (e) {}
  }
}
let pushReady = false, pushOn = false;
function initPush() {
  const id = (CFG.oneSignalAppId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  OneSignalDeferred.push(async OS => {
    try {
      const scope = new URL('./', location.href).pathname;
      await OS.init({ appId: id, serviceWorkerPath: new URL('sw.js', location.href).pathname.slice(1), serviceWorkerParam: { scope }, notifyButton: { enable: false } });
      pushReady = true; pushOn = !!OS.User.PushSubscription.optedIn;
      OS.User.PushSubscription.addEventListener('change', () => { pushOn = !!OS.User.PushSubscription.optedIn; if (tab !== 'plan') render(); });
      if (tab !== 'plan') render();
    } catch (e) {}
  });
  const sc = document.createElement('script'); sc.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; sc.defer = true; document.head.append(sc);
}
async function turnOnAlerts() {
  if (isIOS() && !standalone()) {
    openSheet(`<span class="rule rg">Upload alerts</span><h2>On iPhone, add TIME LOCK to your Home Screen first.</h2>
      <ol class="how"><li>Open this page in Safari.</li><li>Tap the Share button, then \u201cAdd to Home Screen\u201d.</li><li>Open TIME LOCK from the new icon and tap \u201cTurn on alerts\u201d again.</li></ol>
      <div class="acts"><button class="btn pri" data-close>Got it</button></div>`);
    return;
  }
  if (!pushReady || !window.OneSignal) { const sub = channelLink(); if (sub) window.open(sub, '_blank', 'noopener'); return; }
  try {
    await OneSignal.Notifications.requestPermission();
    if (OneSignal.Notifications.permission) { await OneSignal.User.PushSubscription.optIn(); pushOn = true; SFX.chime(); toast('Alerts on. You\u2019ll hear about every new video.'); }
    else toast('Alerts are blocked in your browser settings');
  } catch (e) { toast('Couldn\u2019t turn on alerts here'); }
  render();
}
function videoCard(dismissable) {
  const v = VID;
  if (!v.id || !v.title) return '';
  if (dismissable && S.seenVideo === v.id) return '';
  const url = /^https:\/\//.test(v.url || '') ? v.url : '';
  const sub = channelLink(), yid = ytId(v);
  const thumb = yid ? `style="background:url('https://i.ytimg.com/vi/${yid}/mqdefault.jpg') center/cover"` : '';
  const pushBtn = pushReady
    ? (pushOn ? `<button class="btn sm grow" disabled><svg><use href="#i-check"/></svg>Alerts on</button>`
              : `<button class="btn sm sun grow" data-act="alerts"><svg><use href="#i-bell"/></svg>Turn on alerts</button>`)
    : (sub ? `<a class="btn sm sun grow" href="${esc(sub)}" target="_blank" rel="noopener"><svg><use href="#i-bell"/></svg>Get upload alerts</a>` : '');
  return `<section class="card">
    <div class="label" style="color:var(--sunset)"><svg width="18" height="18"><use href="#i-bell"/></svg>New from ${esc(CFG.channelName || 'Zaymivo')}${dismissable ? `<span class="grow"></span><button class="btn sm ghost" style="min-height:32px;padding:0 8px" data-act="seenvideo" aria-label="Hide">Hide</button>` : ''}</div>
    <div class="yt">${url ? `<a class="thumb" ${thumb} href="${esc(url)}" target="_blank" rel="noopener" aria-label="Watch"><svg><use href="#i-play"/></svg></a>` : `<span class="thumb" ${thumb}><svg><use href="#i-play"/></svg></span>`}
      <div><b>${esc(v.title)}</b><p class="sub" style="font-size:14px">${url ? 'Watch it, then lock your next task.' : 'Video link coming soon.'}</p></div></div>
    <div class="row" style="margin-top:14px">
      ${url ? `<a class="btn sm grow" href="${esc(url)}" target="_blank" rel="noopener"><svg><use href="#i-play"/></svg>Watch</a>` : ''}
      ${pushBtn}
    </div>
    <p class="note">${pushReady ? `Turn on alerts and your phone pings you the moment a new video is up, even with TIME LOCK closed.${sub ? ` Or <a href="${esc(sub)}" target="_blank" rel="noopener" style="color:var(--mute)">subscribe on YouTube</a>.` : ''}` : 'Upload alerts come from YouTube: subscribe, tap the bell and pick \u201cAll\u201d.'}</p>
  </section>`;
}
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab !== 'plan') render(); });
function installCard() {
  if (standalone() || S.installHidden || (!installEvt && !isIOS())) return '';
  return `<div class="banner rg"><svg><use href="#i-mark"/></svg><span class="grow"><b>Put TIME LOCK on your home screen.</b><br>It opens like an app${isIOS() ? ' and can send reminders' : ''}.</span>
    <button class="btn sm pri" data-act="install">Add</button></div>`;
}

/* ---------------- PLAN ---------------- */
function freshDraft() {
  const n = new Date(), T = today();
  const d = !taskOn(T) && n.getHours() < 21 ? T : addDays(T, 1);
  const hr = d === T ? Math.min(23, n.getHours() + 1) : 7;
  return { what: '', date: d, time: `${pad(hr)}:00`, place: '', step: '' };
}
function D() { if (!S.draft) S.draft = freshDraft(); if (S.draft.date < today()) S.draft.date = today(); return S.draft; }
function vPlan() {
  const d = D(), T = today(), list = upcoming();
  const dayChips = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const k = addDays(T, i), lbl = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : pkey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
    const busy = taskOn(k);
    return `<button class="chip" data-act="pick" data-f="date" data-v="${k}" aria-pressed="${d.date === k}"${busy ? ' style="opacity:.55"' : ''}>${esc(lbl)}${busy ? ' \u2022' : ''}</button>`;
  }).join('');
  return `<section><span class="rule r1">Rule 1 · Date it</span><h1 class="h">Lock a task.</h1><p class="sub">No \u201csomeday\u201d. A day, a time, a place.</p></section>
  <section class="card glow" style="margin-top:16px"><p class="sentence" id="sent"></p></section>
  <section style="--c:var(--emerald)">
    <div class="field"><label class="label" for="f-what">I will\u2026</label><input id="f-what" maxlength="70" autocomplete="off" placeholder="study chemistry, chapter 4" value="${esc(d.what)}"><div class="err" id="w-what"></div></div>
    <div class="field"><div class="label">On this day</div><div class="chips">${dayChips}
      <button class="chip banned" data-act="someday" aria-label="Someday is banned">Someday</button></div>
      <input type="date" id="f-date" style="margin-top:10px" min="${T}" max="${addDays(T, 365)}" value="${esc(d.date)}" aria-label="Pick a day"></div>
    <div class="field"><label class="label" for="f-time">At this time</label><input type="time" id="f-time" value="${esc(d.time)}">
      <div class="chips" style="margin-top:10px">${TIMES.map(t => `<button class="chip" data-act="pick" data-f="time" data-v="${t}" aria-pressed="${d.time === t}">${esc(fmtTime(t))}</button>`).join('')}</div></div>
    <div class="field"><label class="label" for="f-place">In this place</label><input id="f-place" maxlength="40" autocomplete="off" placeholder="my desk" value="${esc(d.place)}">
      <div class="chips" style="margin-top:10px">${PLACES.map(([l, v]) => `<button class="chip" data-act="pick" data-f="place" data-v="${esc(v)}" aria-pressed="${d.place === v}">${esc(l)}</button>`).join('')}</div></div>
  </section>
  <section class="card" style="margin-top:22px;--c:var(--turq)">
    <span class="rule r2">Rule 2 · Shrink it</span>
    <p style="margin:10px 0 2px;font-weight:600">Make the first step so small it\u2019s almost embarrassing.</p>
    <p class="note" style="margin:0 0 12px">Two minutes. Starting is the hardest part.</p>
    <input id="f-step" maxlength="60" autocomplete="off" placeholder="read one page" value="${esc(d.step)}" aria-label="Your 2-minute first step">
    <div class="chips" style="margin-top:10px">${STEPS.map(s => `<button class="chip" style="--c:var(--turq)" data-act="pick" data-f="step" data-v="${esc(s.toLowerCase())}" aria-pressed="${d.step === s.toLowerCase()}">${esc(s)}</button>`).join('')}</div>
  </section>
  <div class="err" id="f-err" role="alert"></div>
  <button class="holdbtn" id="lockbtn" aria-label="Hold to lock this task"><i class="fill"></i><svg viewBox="0 0 24 24"><use href="#i-lock"/></svg><span>Hold to lock</span></button>
  <p class="note" style="text-align:center">Press and hold. A lock is a promise to yourself.</p>
  ${list.length ? `<section class="card list" style="margin-top:22px"><div class="label">Your locks</div>${list.map(t => {
    const dd = pkey(t.date);
    return `<div class="item"><div class="when"><small>${esc(dd.toLocaleDateString(undefined, { month: 'short' }))}</small><b>${dd.getDate()}</b></div>
      <div class="grow"><div class="what">${esc(t.what)}</div><div class="meta">${esc(cap1(fmtDay(t.date)))} · ${esc(fmtTime(t.time))} · ${esc(where(t.place))}</div></div>
      <button class="btn sm" data-act="showit" data-id="${t.id}" aria-label="Show it"><svg><use href="#i-img"/></svg></button>
      <button class="btn sm ghost" data-act="unlock" data-id="${t.id}" aria-label="Unlock">\u2715</button></div>`;
  }).join('')}</section>` : ''}`;
}
function sentence() {
  const d = D(), b = '<span class="blank"></span>';
  const day = d.date ? (d.date === today() ? 'today' : d.date === addDays(today(), 1) ? 'tomorrow' : 'on ' + fmtDayLong(d.date)) : b;
  return `I will ${d.what.trim() ? `<em>${esc(d.what.trim())}</em>` : b}, <em>${esc(day)}</em>, at ${d.time ? `<em>${esc(fmtTime(d.time))}</em>` : b}, ${d.place.trim() ? `<em>${esc(where(d.place.trim()))}</em>` : 'at ' + b}.`;
}
function mountPlan() {
  const d = D(), upd = () => { $('#sent').innerHTML = sentence(); save(); };
  upd();
  const bind = (id, f) => $(id).addEventListener('input', e => {
    d[f] = e.target.value;
    if (f === 'what') $('#w-what').textContent = BANNED.test(d.what) ? 'That word is banned here. Put the real day below.' : '';
    if (f === 'date' || f === 'time' || f === 'place' || f === 'step') $$(`.chip[data-f="${f}"]`).forEach(c => c.setAttribute('aria-pressed', c.dataset.v === d[f]));
    upd();
  });
  bind('#f-what', 'what'); bind('#f-date', 'date'); bind('#f-time', 'time'); bind('#f-place', 'place'); bind('#f-step', 'step');

  const btn = $('#lockbtn'), fill = $('.fill', btn);
  let raf = 0, t0 = 0, armed = false;
  const reset = () => { cancelAnimationFrame(raf); armed = false; fill.style.transition = 'transform .25s'; fill.style.transform = 'scaleX(0)'; };
  btn.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    if (!checkDraft()) return;
    ac(); armed = true; t0 = performance.now(); fill.style.transition = 'none'; buzz(10);
    let lastQ = 0;
    const f = now => {
      if (!armed) return;
      const k = Math.min(1, (now - t0) / 900); fill.style.transform = `scaleX(${k})`;
      const q = Math.floor(k * 4); if (q > lastQ) { lastQ = q; SFX.tick(); buzz(8); }
      if (k >= 1) { armed = false; doLock(); return; }
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, () => { if (armed) { reset(); toast('Keep holding to lock it'); } }));
  btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (checkDraft()) doLock(); } });
}
function checkDraft() {
  const d = D(), err = $('#f-err'); let m = '';
  const T = today();
  if (d.what.trim().length < 2) m = 'Write what you will do.';
  else if (!d.date) m = 'Pick a day. \u201cSomeday\u201d doesn\u2019t count.';
  else if (d.date < T) m = 'That day already passed.';
  else if (!d.time) m = 'Pick a time.';
  else if (d.date === T && startOf(d) <= new Date()) m = 'That time already passed today. Pick a later time.';
  else if (!d.place.trim()) m = 'Pick a place. Where will you do it?';
  else if (!d.step.trim()) m = 'Shrink it: write your 2-minute first step.';
  else { const ex = taskOn(d.date); if (ex && ex.doneAt) m = 'You already showed up that day. Pick another day.'; }
  err.textContent = m;
  if (m) { shake($('#lockbtn')); SFX.nope(); buzz([40, 30, 40]); return false; }
  return true;
}
function doLock(force) {
  const d = D(), ex = taskOn(d.date);
  if (ex && !force) {
    const btn = $('#lockbtn .fill'); if (btn) btn.style.transform = 'scaleX(0)';
    openSheet(`<span class="rule rc">One day, one lock</span><h2>${esc(cap1(fmtDay(d.date)))} is already locked.</h2>
      <p class="sub">\u201c${esc(ex.what)}\u201d at ${esc(fmtTime(ex.time))}. Replacing it counts as one \u201ctomorrow\u201d on your record.</p>
      <div class="acts"><button class="btn pri" data-close>Keep the old lock</button><button class="btn ghost" data-act="replace">Replace it</button></div>`);
    return;
  }
  if (ex) { S.tasks = S.tasks.filter(t => t !== ex); S.tomorrows++; }
  const t = { id: uid(), what: d.what.trim(), date: d.date, time: d.time, place: d.place.trim(), step: d.step.trim(), createdAt: Date.now() };
  S.tasks.push(t); S.draft = null; save();
  SFX.lock(); buzz([20, 40, 90]); stamp('LOCKED', '#10B57A');
  schedule();
  render();
  setTimeout(() => showIt(t.id, true), 700);
}

/* ---------------- RULE 3: SHOW IT ---------------- */
function showIt(id, fresh) {
  const t = byId(id); if (!t) return;
  const on = S.settings.remind && canNotify() && Notification.permission === 'granted';
  openSheet(`<span class="rule r3">Rule 3 · Show it</span>
    <h2>${fresh ? 'Locked. Now put it where you can\u2019t escape it.' : 'Put it where you can\u2019t escape it.'}</h2>
    <p class="quote" style="font-size:17px">A plan nobody sees is a plan that dies.</p>
    <div class="big3">
      <button data-act="wall" data-id="${t.id}"><svg><use href="#i-img"/></svg><span><b>Lock-screen wallpaper</b><small>Your plan on the screen you see 100 times a day</small></span></button>
      <a class="btn" style="justify-content:flex-start;gap:14px;min-height:64px;padding:14px 16px;border-radius:18px;font-weight:400;text-align:left" href="${esc(gcalUrl(t))}" target="_blank" rel="noopener"><svg style="width:26px;height:26px;color:var(--sunset)"><use href="#i-cal"/></svg><span><b style="font-weight:700">Add to Google Calendar</b><small style="display:block;color:var(--faint);font-size:13px">Reminds you on time, on any phone</small></span></a>
      <button data-act="ics" data-id="${t.id}"><svg><use href="#i-cal"/></svg><span><b>Apple or other calendar</b><small>Calendar file with alarms 10 minutes before and on time</small></span></button>
      <button data-act="remind" class="${on ? 'on' : ''}"><svg><use href="#i-bell"/></svg><span><b>${on ? 'Reminders are on' : 'Turn on reminders'}</b><small>${on ? 'Alerts 10 minutes before and on time' : 'Alerts from TIME LOCK on this phone'}</small></span></button>
    </div>
    <div class="acts"><button class="btn pri" data-close>Done</button></div>`);
}
function gcalUrl(t) {
  const s = startOf(t), e = new Date(s.getTime() + 30 * 60e3);
  const f = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `\ud83d\udd12 ${t.what}`, dates: `${f(s)}/${f(e)}`,
    details: `First 2 minutes: ${t.step}\n\nDate it. Shrink it. Show it.\nLocked with TIME LOCK by ${CFG.channelName || 'Zaymivo'}.`, location: t.place });
  try { p.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) {}
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
function ics(t) {
  const s = startOf(t), e = new Date(s.getTime() + 30 * 60e3);
  const f = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const x = v => String(v).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const st = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zaymivo//TIME LOCK//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${t.id}@timelock`, `DTSTAMP:${st}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`, `SUMMARY:${x('LOCKED: ' + t.what)}`,
    `DESCRIPTION:${x(`First 2 minutes: ${t.step}\nDate it. Shrink it. Show it.`)}`, `LOCATION:${x(t.place)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${x('In 10 minutes: ' + t.what)}`, 'TRIGGER:-PT10M', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${x('It\'s time: ' + t.what)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}

/* reminders: shown by this phone while TIME LOCK is open or in the background (no server) */
const canNotify = () => 'Notification' in window;
let timers = [];
function schedule() {
  timers.forEach(clearTimeout); timers = [];
  if (!(S.settings.remind && canNotify() && Notification.permission === 'granted')) return;
  const now = Date.now(), H36 = 36 * 3600e3;
  for (const t of upcoming()) {
    const s = startOf(t).getTime();
    [[s - 10 * 60e3, `In 10 minutes: ${t.what}`, `First step: ${t.step}`, t.id + '-10'], [s, `It\u2019s time: ${t.what}`, `Just 2 minutes. ${cap1(t.step)}.`, t.id]]
      .forEach(([at, title, body, tag]) => { const d = at - now; if (d > 0 && d < H36) timers.push(setTimeout(() => notify(title, body, tag), d)); });
  }
  if (S.settings.nudge && /^\d{2}:\d{2}$/.test(S.settings.nudge)) {
    const [h, m] = S.settings.nudge.split(':').map(Number), n = new Date(); n.setHours(h, m, 0, 0);
    if (n.getTime() <= now) n.setDate(n.getDate() + 1);
    timers.push(setTimeout(() => {
      const t = taskOn(today());
      notify(t ? `Today: ${t.what}` : 'Nothing locked today', t ? `${fmtTime(t.time)}, ${where(t.place)}. First step: ${t.step}.` : '\u201cSomeday\u201d is not a day of the week. Lock one thing.', 'nudge');
      schedule();
    }, n.getTime() - now));
  }
}
async function notify(title, body, tag) {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const opt = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: [80, 40, 80], data: { url: './?go=today', tl: 1 } };
    if (reg) await reg.showNotification(title, opt); else new Notification(title, opt);
  } catch (e) {}
}
async function toggleRemind(fromSettings) {
  if (S.settings.remind && canNotify() && Notification.permission === 'granted') {
    S.settings.remind = false; save(); schedule(); toast('Reminders off');
  } else if (!canNotify()) {
    openSheet(`<span class="rule r3">Reminders</span><h2>${isIOS() ? 'On iPhone, add TIME LOCK to your Home Screen first.' : 'This browser can\u2019t show reminders.'}</h2>
      ${isIOS() ? `<ol class="how"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Tap \u201cAdd to Home Screen\u201d.</li><li>Open TIME LOCK from your Home Screen and turn reminders on.</li></ol>` : ''}
      <p class="sub" style="margin-top:12px">The calendar works on every phone right now, with alarms built in.</p>
      <div class="acts"><button class="btn pri" data-close>Got it</button></div>`);
    return;
  } else {
    let p = Notification.permission;
    if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) {} }
    if (p === 'granted') {
      S.settings.remind = true; save(); schedule();
      notify('Reminders are on', 'TIME LOCK will ping you 10 minutes before and on time.', 'hello');
      toast('Reminders on');
    } else { S.settings.remind = false; save(); toast('Notifications are blocked. Use the calendar instead.'); }
  }
  if (!fromSettings && !$('#sheet').hidden) { const id = $('#sheet [data-act="wall"]')?.dataset.id; if (id) showIt(id); }
  if (tab === 'you') render();
}

/* ---------------- images: wallpaper + share card ---------------- */
async function fontsReady() {
  try { await Promise.all(['900 40px "Inter Display"', '700 40px "Inter Display"', '400 20px Inter', '600 20px Inter', '700 20px Inter', 'italic 20px Caladea'].map(f => document.fonts.load(f))); } catch (e) {}
}
const FLAME = 'M12 22c-4.1 0-7-2.8-7-6.6 0-3.3 2.3-5.4 3.6-7.4.4 1.7 1.4 2.9 2.6 3.3C11 7.7 12.3 4.6 15 2.5c.1 3.6 4 6.3 4 11.3C19 18.6 16 22 12 22Z';
const FLAME_IN = 'M12 21c-2 0-3.4-1.3-3.4-3.2 0-1.9 1.6-3 2.4-4.6.6 1.6 1.5 1.9 2.2 1.6.1-1 .6-1.9 1.3-2.5.3 2 1.9 3 1.9 5.3 0 1.9-1.6 3.4-4.4 3.4Z';
function sky(x, W, H, spots) {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0A0D1A'); g.addColorStop(1, '#111640');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [cx, cy, r, c, a] of spots) {
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); rg.addColorStop(1, c + '00');
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
  }
}
function flame(x, cx, cy, size) {
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24);
  const g = x.createLinearGradient(0, 22, 0, 2); g.addColorStop(0, '#C8243B'); g.addColorStop(.45, '#F26B2A'); g.addColorStop(1, '#F5B83D');
  x.shadowColor = '#F26B2A'; x.shadowBlur = size * .18;
  x.fillStyle = g; x.fill(new Path2D(FLAME)); x.shadowBlur = 0;
  x.fillStyle = 'rgba(255,227,163,.85)'; x.fill(new Path2D(FLAME_IN)); x.restore();
}
function padlock(x, cx, cy, s) {
  x.save(); x.translate(cx - s / 2, cy - s / 2); x.scale(s / 64, s / 64);
  x.strokeStyle = '#F5B83D'; x.lineWidth = 6; x.lineCap = 'round';
  x.beginPath(); x.moveTo(20, 28); x.lineTo(20, 21); x.arc(32, 21, 12, Math.PI, 0); x.lineTo(44, 28); x.stroke();
  x.fillStyle = '#F5B83D'; x.beginPath(); x.roundRect ? x.roundRect(9, 26, 46, 34, 12) : x.rect(9, 26, 46, 34); x.fill();
  x.fillStyle = '#0A0D1A'; x.beginPath(); x.arc(32, 43, 11, 0, 7); x.fill();
  x.strokeStyle = '#F5F0E6'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(32, 43); x.lineTo(32, 36.5); x.moveTo(32, 43); x.lineTo(37, 46); x.stroke();
  x.restore();
}
function lines(x, text, maxW) {
  const words = String(text).split(/\s+/), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
function fit(x, text, maxW, weight, size, fam) {
  do { x.font = `${weight} ${size}px ${fam}`; size -= 2; } while (x.measureText(text).width > maxW && size > 20);
}
function track(x, text, px, y, spacing, align = 'left') {
  const keep = x.textAlign; x.textAlign = 'left';
  const w = [...text].reduce((a, ch) => a + x.measureText(ch).width + spacing, -spacing);
  let cx = align === 'center' ? px - w / 2 : px;
  for (const ch of text) { x.fillText(ch, cx, y); cx += x.measureText(ch).width + spacing; }
  x.textAlign = keep;
}
async function wallpaper(t) {
  await fontsReady();
  const W = 1080, H = 2340, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  sky(x, W, H, [[160, 760, 760, '#10B57A', .38], [960, 1420, 640, '#F5B83D', .22], [260, 2150, 700, '#F26B2A', .28], [980, 300, 520, '#1F47E6', .3]]);
  // faint clock ring with the lock time
  x.save(); x.translate(W / 2, 1420); x.strokeStyle = 'rgba(245,240,230,.07)'; x.lineWidth = 3;
  x.beginPath(); x.arc(0, 0, 470, 0, 7); x.stroke();
  for (let i = 0; i < 60; i++) { const a = i * 6 * RAD, r0 = i % 5 ? 448 : 425; x.lineWidth = i % 5 ? 2 : 5; x.beginPath(); x.moveTo(r0 * Math.sin(a), -r0 * Math.cos(a)); x.lineTo(470 * Math.sin(a), -470 * Math.cos(a)); x.stroke(); }
  const la = dialAngle(startOf(t)) * RAD; x.strokeStyle = 'rgba(16,181,122,.35)'; x.lineWidth = 10; x.lineCap = 'round';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(380 * Math.sin(la), -380 * Math.cos(la)); x.stroke(); x.restore();

  const L = 96, MW = W - L * 2; let y = 960;
  padlock(x, L + 26, y - 14, 60);
  x.fillStyle = '#F5B83D'; x.font = '700 34px Inter'; x.textBaseline = 'middle'; track(x, 'LOCKED', L + 74, y - 12, 10);
  x.textBaseline = 'alphabetic';
  let fs = 118; x.font = `900 ${fs}px "Inter Display"`; let ls = lines(x, t.what, MW);
  while (ls.length > 3 && fs > 70) { fs -= 8; x.font = `900 ${fs}px "Inter Display"`; ls = lines(x, t.what, MW); }
  ls = ls.slice(0, 4); y += 70 + fs * .82;
  x.fillStyle = '#F5F0E6'; for (const l of ls) { x.fillText(l, L, y); y += fs * 1.04; }
  y += 30; x.font = '700 50px "Inter Display"'; x.fillStyle = '#5BE0AE';
  x.fillText(`${cap1(fmtDayLong(t.date))}`, L, y); y += 64;
  const tl = `${fmtTime(t.time)} \u00b7 ${where(t.place)}`; fit(x, tl, MW, 700, 50, '"Inter Display"'); x.fillText(tl, L, y); y += 70;
  // first step box
  x.font = '600 44px Inter'; const sl = lines(x, cap1(t.step), MW - 70).slice(0, 2); const bh = 96 + sl.length * 56;
  x.save(); x.setLineDash([16, 12]); x.strokeStyle = 'rgba(62,214,200,.8)'; x.lineWidth = 3; x.fillStyle = 'rgba(62,214,200,.1)';
  x.beginPath(); x.roundRect ? x.roundRect(L, y, MW, bh, 30) : x.rect(L, y, MW, bh); x.fill(); x.stroke(); x.restore();
  x.fillStyle = '#3ED6C8'; x.font = '700 28px Inter'; track(x, 'FIRST 2 MINUTES', L + 36, y + 54, 4);
  x.fillStyle = '#F5F0E6'; x.font = '600 44px Inter'; sl.forEach((l, i) => x.fillText(l, L + 36, y + 112 + i * 56));
  const st = streak();
  if (st.cur > 0) { y += bh + 70; flame(x, L + 26, y - 14, 56); x.fillStyle = '#F5F0E6'; x.font = '700 38px Inter'; x.fillText(`${st.cur}-day streak. Don\u2019t break it.`, L + 70, y); }
  x.textAlign = 'center'; x.fillStyle = 'rgba(245,240,230,.7)'; x.font = 'italic 46px Caladea'; x.fillText('Date it. Shrink it. Show it.', W / 2, 2080);
  x.fillStyle = 'rgba(245,240,230,.42)'; x.font = '700 24px Inter'; track(x, `TIME LOCK \u00b7 ${(CFG.channelName || 'Zaymivo').toUpperCase()}`, W / 2, 2140, 8, 'center');
  return c;
}
async function shareCard() {
  await fontsReady();
  const st = streak(), W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  sky(x, W, H, [[540, 650, 720, '#F26B2A', .42], [80, 1500, 700, '#6B3FD6', .38], [1040, 1300, 560, '#F5B83D', .2]]);
  padlock(x, 470, 190, 64); x.fillStyle = '#F5F0E6'; x.font = '900 40px "Inter Display"'; x.textBaseline = 'middle'; track(x, 'TIME LOCK', 520, 192, 8); x.textBaseline = 'alphabetic';
  flame(x, W / 2, 640, 430);
  x.textAlign = 'center'; x.fillStyle = '#F5F0E6'; x.font = '900 280px "Inter Display"'; x.fillText(String(st.cur), W / 2, 1150);
  x.fillStyle = '#F5B83D'; x.font = '700 44px Inter'; track(x, st.cur === 1 ? 'DAY ON TIME' : 'DAYS ON TIME', W / 2, 1230, 10, 'center');
  if (st.lvl) { x.fillStyle = st.lvl.c; x.font = '900 52px "Inter Display"'; x.fillText(`Level: ${st.lvl.name}`, W / 2, 1320); }
  // last 28 days
  const T = today(), sz = 50, gap = 12, x0 = W / 2 - (14 * sz + 13 * gap) / 2;
  for (let i = 0; i < 28; i++) {
    const k = addDays(T, i - 27), col = i % 14, row = i / 14 | 0, px = x0 + col * (sz + gap), py = 1390 + row * (sz + gap);
    x.fillStyle = st.done.has(k) ? '#10B57A' : st.frozen.has(k) ? '#B9A6F2' : 'rgba(255,255,255,.09)';
    x.beginPath(); x.roundRect ? x.roundRect(px, py, sz, sz, 10) : x.rect(px, py, sz, sz); x.fill();
  }
  x.fillStyle = '#F5F0E6'; x.font = 'italic 62px Caladea'; x.fillText('I stopped saying \u201ctomorrow\u201d.', W / 2, 1640);
  x.fillStyle = 'rgba(245,240,230,.55)'; x.font = '600 32px Inter'; x.fillText(`TIME LOCK by ${CFG.channelName || 'Zaymivo'} \u00b7 Date it. Shrink it. Show it.`, W / 2, 1780);
  return c;
}
async function imageSheet(canvas, name, title, how, shareText) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (!blob) { toast('Could not make the image'); return; }
  const url = URL.createObjectURL(blob);
  openSheet(`<h2>${esc(title)}</h2>
    <img class="preview" src="${url}" alt="${esc(title)}">
    <p class="note" style="text-align:center">Or press and hold the image to save it.</p>
    ${how ? `<ol class="how">${how.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    <div class="acts"><button class="btn pri" id="saveimg"><svg><use href="#i-share"/></svg>Save or share</button><button class="btn ghost" data-close>Close</button></div>`,
  p => $('#saveimg', p).addEventListener('click', async () => {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'TIME LOCK', text: shareText || '' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { download(blob, name); toast('Saved to your downloads'); } catch (e) { toast('Press and hold the image to save it'); }
  }), () => URL.revokeObjectURL(url));
}

/* ---------------- FOCUS: the 2-minute start ---------------- */
let F = null, wake = null;
function startFocus(id, mins) {
  const t = byId(id); if (!t) return;
  ac();
  F = { id, mins, t0: Date.now(), end: Date.now() + mins * 60e3, lastSec: -1, finished: false };
  const el = $('#focus'); el.hidden = false; el.classList.toggle('long', mins > 2);
  const C = 2 * Math.PI * 46;
  el.innerHTML = `<span class="rule ${mins > 2 ? 'rv' : 'r2'}">${mins > 2 ? `Deep focus · ${mins} min` : 'Rule 2 · Just 2 minutes'}</span>
    <p class="what">${esc(mins > 2 ? t.what : cap1(t.step))}</p>
    <div class="ringwrap"><svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5"/>
      <circle id="fr" cx="50" cy="50" r="46" fill="none" stroke="${mins > 2 ? '#B9A6F2' : '#3ED6C8'}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
      <div class="t"><b id="ft">${mins}:00</b><small>${mins > 2 ? 'Phone down. Eyes on it.' : 'Starting is the hardest part.'}</small></div></div>
    <div class="acts"><button class="btn ghost" data-act="stopfocus">Stop</button></div>`;
  try { navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); } catch (e) {}
  buzz(30);
  const loop = () => {
    if (!F || F.finished) return;
    const left = Math.max(0, F.end - Date.now()), k = 1 - left / (F.mins * 60e3);
    const r = $('#fr'); if (r) r.setAttribute('stroke-dashoffset', String(C * k));
    const s = Math.ceil(left / 1000); $('#ft') && ($('#ft').textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`);
    if (F.mins === 2 && s !== F.lastSec) { F.lastSec = s; if (s > 0 && document.visibilityState === 'visible') SFX.tick(); }
    if (left <= 0) return finishFocus();
    requestAnimationFrame(loop);
  };
  F.timer = setTimeout(() => finishFocus(), mins * 60e3 + 50);
  requestAnimationFrame(loop);
}
function creditFocus() {
  if (!F || F.credited) return;
  F.credited = true; S.focusMin += Math.max(0, Math.round((Math.min(Date.now(), F.end) - F.t0) / 60000)); save();
}
function finishFocus() {
  if (!F || F.finished) return;
  F.finished = true; clearTimeout(F.timer); creditFocus();
  SFX.chime(); buzz([60, 50, 60, 50, 140]);
  if (document.visibilityState !== 'visible') notify(F.mins === 2 ? 'Two minutes done' : 'Focus session done', F.mins === 2 ? 'You started. That was the hardest part.' : 'Mark today done in TIME LOCK.', 'focus');
  const t = byId(F.id), el = $('#focus');
  el.innerHTML = F.mins === 2
    ? `<span class="rule r2">2 minutes done</span><h1 class="h" style="font-size:44px">You started.</h1><p class="sub">That was the hardest part. You\u2019re already moving.</p>
       <div class="acts"><button class="btn tq" data-act="longfocus" data-id="${F.id}" data-m="25">Keep going · 25 min</button><button class="btn" data-act="longfocus" data-id="${F.id}" data-m="50">Go deep · 50 min</button>
       ${t && !t.doneAt && t.date === today() ? `<button class="btn pri" data-act="done" data-id="${F.id}"><svg><use href="#i-check"/></svg>I did it for today</button>` : ''}<button class="btn ghost" data-act="closefocus">Close</button></div>`
    : `<span class="rule rv">Session complete</span><h1 class="h" style="font-size:44px">${F.mins} minutes. Yours.</h1><p class="sub">Nobody can take these back from you.</p>
       <div class="acts">${t && !t.doneAt && t.date === today() ? `<button class="btn pri" data-act="done" data-id="${F.id}"><svg><use href="#i-check"/></svg>I did it for today</button>` : ''}<button class="btn ghost" data-act="closefocus">Close</button></div>`;
}
function closeFocus() {
  if (F && !F.finished) { clearTimeout(F.timer); creditFocus(); }
  F = null; $('#focus').hidden = true; $('#focus').innerHTML = '';
  try { wake?.release(); } catch (e) {} wake = null;
}

/* ---------------- done + levels ---------------- */
function markDone(id) {
  const t = byId(id); if (!t || t.doneAt) return;
  if (t.date !== today()) { toast('You can only finish today\u2019s lock.'); return; }
  const before = streak().cur;
  t.doneAt = Date.now(); save();
  closeFocus(); closeSheet();
  SFX.chime(); buzz([30, 60, 30, 60, 160]); stamp('ON TIME'); confetti();
  const st = streak();
  if (st.lvl && st.lvl.n > (S.levelSeen || 0) && st.cur > before) {
    S.levelSeen = st.lvl.n; save();
    setTimeout(() => {
      SFX.level(); confetti(220);
      openSheet(`<div style="text-align:center"><svg style="width:96px;height:96px"><use href="#i-flame-solid"/></svg>
        <span class="rule" style="--c:${st.lvl.c};margin-top:8px">New level</span><h2 style="font-size:44px;margin-top:10px;color:${st.lvl.c}">${esc(st.lvl.name)}</h2>
        <p class="sub">${st.cur} days on time. ${st.cur >= 66 ? 'This isn\u2019t a streak any more. It\u2019s who you are.' : 'Your future self just stopped being a stranger.'}</p></div>
        <div class="acts"><button class="btn sun" data-act="sharecard"><svg><use href="#i-share"/></svg>Share my streak</button><button class="btn ghost" data-close>Keep going</button></div>`);
    }, 1500);
  }
  render();
}

/* ---------------- YOU ---------------- */
function vYou() {
  const st = streak(), T = today(), nx = st.next, prev = st.lvl ? st.lvl.n : 0;
  const pct = nx ? Math.round((st.cur - prev) / (nx.n - prev) * 100) : 100;
  // heat map: 18 weeks, Monday rows first
  const startK = addDays(weekKey(T), -17 * 7); let heat = '';
  for (let i = 0; i < 18 * 7; i++) {
    const k = addDays(startK, i);
    const cls = k > T ? 'x' : st.done.has(k) ? 'd' : st.frozen.has(k) ? 'f' : st.missed.has(k) ? 'm' : '';
    heat += `<i class="${cls}${k === T ? ' t' : ''}" title="${esc(k)}"></i>`;
  }
  // year grid
  const Y = Math.max(2027, new Date().getFullYear()), y0 = `${Y}-01-01`, weeks = Array(52).fill(0);
  for (const k of st.done) if (k.startsWith(Y + '-')) weeks[Math.min(51, Math.floor((pkey(k) - pkey(y0)) / 864e5 / 7))]++;
  const curW = T.startsWith(Y + '-') ? Math.min(51, Math.floor((pkey(T) - pkey(y0)) / 864e5 / 7)) : -1;
  const lit = weeks.filter(Boolean).length, before = T < y0 ? Math.round((pkey(y0) - pkey(T)) / 864e5) : 0;
  const year = weeks.map((n, i) => `<i class="${n ? 'lit' : ''}${i === curW ? ' cur' : ''}" style="--k:${(.35 + .65 * n / 7).toFixed(2)}" title="Week ${i + 1}: ${n} day${n === 1 ? '' : 's'}"></i>`).join('');
  const s = S.settings;
  const remOn = s.remind && canNotify() && Notification.permission === 'granted';
  return `<section><p class="sub">${S.name ? esc(S.name) + ', this' : 'This'} is your record.</p><h1 class="h">You.</h1></section>
  <section class="card glow" style="margin-top:14px">
    <div class="hero"><svg><use href="#i-flame-solid"/></svg><div><div class="n">${st.cur}</div><div class="sub">day streak${st.lvl ? ` · <b style="color:${st.lvl.c}">${st.lvl.name}</b>` : ''}</div></div></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="note">${nx ? `${nx.n - st.cur} more day${nx.n - st.cur === 1 ? '' : 's'} to ${nx.name}.` : 'Every level unlocked.'} ${st.freezeReady ? 'Your streak freeze is ready: one missed day this week won\u2019t reset you.' : 'Freeze used this week. It comes back on Monday.'}</p>
    <div class="ladder">${LEVELS.map(l => `<div class="${st.cur >= l.n || st.best >= l.n ? 'on' : ''}" style="--c:${l.c}"><b>${l.n}</b>${l.name}</div>`).join('')}</div>
  </section>
  <section class="stats">
    <div class="stat"><b>${st.best}</b><small>Best streak</small></div>
    <div class="stat"><b>${st.done.size}</b><small>Days you showed up</small></div>
    <div class="stat"><b>${S.focusMin}</b><small>Focus minutes</small></div>
    <div class="stat bad"><b>${S.tomorrows}</b><small>\u201cTomorrows\u201d said</small></div>
  </section>
  <section class="card"><div class="label">Last 18 weeks</div><div class="heat">${heat}</div>
    <div class="legend"><span style="--c:var(--emerald)">Showed up</span><span style="--c:var(--lav)">Freeze</span><span style="--c:rgba(200,36,59,.6)">Slipped</span></div></section>
  <section class="card"><div class="row"><div class="grow"><div class="label" style="margin:0">Your year</div><div class="yearnum">${Y}</div></div>
    <div style="text-align:right"><b style="font:900 30px var(--disp)">${lit}</b><span class="sub">/52</span><div class="note" style="margin:0">weeks lit</div></div></div>
    <div class="year" style="margin-top:14px">${year}</div>
    <p class="note">${before ? `${Y} starts in ${before} day${before === 1 ? '' : 's'}. Every day you show up before then is your warm-up.` : 'A week lights up when you show up in it. The more days, the brighter it gets.'}</p></section>
  <button class="btn sun block" data-act="sharecard" style="margin-bottom:14px"><svg><use href="#i-share"/></svg>Share my streak</button>
  ${videoCard(false)}
  <section class="card"><div class="label">The three rules</div><div class="rules3">
    <div style="--c:var(--emerald)"><b>1</b><span><strong>Date it.</strong><small>I will do this, on this day, at this time, in this place.</small></span></div>
    <div style="--c:var(--turq)"><b>2</b><span><strong>Shrink it.</strong><small>A first step so small it\u2019s almost embarrassing. Two minutes.</small></span></div>
    <div style="--c:var(--sunset)"><b>3</b><span><strong>Show it.</strong><small>A plan nobody sees is a plan that dies.</small></span></div>
  </div></section>
  <details class="card"><summary>Settings</summary>
    <div class="field" style="margin-top:12px"><label class="label" for="s-name">Your name (optional)</label><input id="s-name" maxlength="24" autocomplete="off" value="${esc(S.name)}" placeholder="What should TIME LOCK call you?"></div>
    <div style="margin-top:10px">
      <div class="toggle"><span><b>Reminders</b><small>10 minutes before and on time, from this phone</small></span><button class="sw" role="switch" aria-checked="${remOn}" data-act="remindset" aria-label="Reminders"></button></div>
      <div class="toggle"><span><b>Morning nudge</b><small>A daily check-in at a time you pick</small></span><input type="time" id="s-nudge" value="${esc(s.nudge)}" style="width:132px;min-height:44px" aria-label="Morning nudge time"></div>
      <div class="toggle"><span><b>Clock ticking</b><small>The clock ticks while it's on screen</small></span><button class="sw" role="switch" aria-checked="${s.clock}" data-act="set" data-k="clock" aria-label="Clock ticking"></button></div>
      <div class="toggle"><span><b>Sounds</b><small>All sounds: ticks, the lock click, chimes</small></span><button class="sw" role="switch" aria-checked="${s.sound}" data-act="set" data-k="sound" aria-label="Sounds"></button></div>
      <div class="toggle"><span><b>Vibration</b><small>On Android phones</small></span><button class="sw" role="switch" aria-checked="${s.haptics}" data-act="set" data-k="haptics" aria-label="Vibration"></button></div>
    </div>
    <p class="note">Phone reminders work while TIME LOCK is open or in the background. For alarms that never miss, add each lock to your calendar.</p>
    <div class="row wrap" style="margin-top:14px">
      ${!standalone() && (installEvt || isIOS()) ? '<button class="btn sm" data-act="install">Add to home screen</button>' : ''}
      <button class="btn sm" data-act="backup">Back up</button>
      <label class="btn sm" for="s-import" style="cursor:pointer">Restore</label><input type="file" id="s-import" accept="application/json,.json" hidden>
      <button class="btn sm ghost" data-act="reset" style="color:#FF7A8C">Erase everything</button>
    </div>
  </details>
  <p class="foot">Made by ${esc(CFG.channelName || 'Zaymivo')}. No sign-up. Everything stays on this phone.<br>If you care about time, time will care about you.</p>`;
}
function mountYou() {
  $('#s-name')?.addEventListener('input', e => { S.name = e.target.value.trim().slice(0, 24); save(); });
  $('#s-nudge')?.addEventListener('change', async e => {
    S.settings.nudge = e.target.value; save();
    if (S.settings.nudge && !(S.settings.remind && canNotify() && Notification.permission === 'granted')) await toggleRemind(true);
    schedule(); if (S.settings.nudge) toast(`Morning nudge at ${fmtTime(S.settings.nudge)}`);
  });
  $('#s-import')?.addEventListener('change', async e => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      if (!raw || !Array.isArray(raw.tasks)) throw new Error('bad');
      const d = defaults();
      S = { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) }, tasks: raw.tasks.filter(validTask) };
      save(); schedule(); toast('Restored'); render();
    } catch (err) { toast('That file isn\u2019t a TIME LOCK backup'); }
  });
}

/* ---------------- FIRST OPEN: the pledge ---------------- */
/* opening splash: phones only allow sound after a tap, so the first tap starts the clock */
function splash(next) {
  const g = $('#gate'); g.hidden = false; g.classList.add('splash');
  g.innerHTML = `<button class="tapzone" data-act="begin" data-next="${next}" aria-label="Tap to start the clock">
    <span class="ring"><svg viewBox="0 0 64 64"><use href="#i-mark"/></svg></span>
    <span class="tl">TIME LOCK</span>
    <span class="tap">Tap to start the clock</span>
    <span class="hint2"><svg viewBox="0 0 24 24"><use href="#i-sound"/></svg>Sound on</span></button>`;
}
function gate(step = 1) {
  $('#gate').classList.remove('splash');
  const g = $('#gate'); g.hidden = false;
  if (step === 1) {
    g.innerHTML = `<div class="inner"><div class="clockwrap">${clockSVG('gk', null, true).replace('class="clock"', 'class="clock bigclock"')}${sndBtn()}</div>
      <p class="sub" id="gpre">Every day, you get</p><div class="sec" id="gsec">86,400</div><h1 style="margin-top:6px">seconds.</h1>
      <p class="sub">Same as everyone. You can\u2019t save them. You can\u2019t buy more.</p>
      <button class="btn pri block" style="margin-top:26px" data-act="gate2">Use them</button></div>`;
    clockLoop();
    let n = 86400; const t0 = performance.now();
    let lastRoll = 0;
    const f = now => {
      const el = $('#gsec'); if (!el) return;
      const k = Math.min(1, (now - t0) / 1800);
      n = Math.round(86400 - (86400 - secsLeftToday()) * (1 - (1 - k) ** 3)); el.textContent = n.toLocaleString();
      if (k < 1 && now - lastRoll > 45 + 120 * k * k) { lastRoll = now; if (audioOn) SFX.roll(k); }
      if (k < 1) requestAnimationFrame(f);
      else {
        el.dataset.live = '1'; el.classList.add('landed'); el.nextElementSibling.textContent = 'seconds left today.'; $('#gpre').textContent = 'Right now, you have';
        if (audioOn) SFX.land(); buzz([20, 30, 60]);
      }
    };
    requestAnimationFrame(f);
  } else if (step === 2) {
    g.innerHTML = `<div class="inner"><span class="rule rg">Before you start</span>
      <p class="sub" style="margin-top:14px">Type this to unlock TIME LOCK.</p>
      <div class="pledge" id="pl" aria-hidden="true"></div>
      <input id="gin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type it here" aria-label="Type: ${PLEDGE}" style="--c:var(--gold)">
      <p class="note">A promise you typed is harder to break than one you thought.</p></div>`;
    const inp = $('#gin'), pl = $('#pl');
    const draw = () => {
      const v = inp.value.replace(/\s+/g, ' ').replace(/^\s/, ''), tgt = PLEDGE;
      let i = 0; while (i < v.length && i < tgt.length && v[i].toLowerCase() === tgt[i].toLowerCase()) i++;
      const bad = v.length > i;
      pl.innerHTML = `<span class="ok">${esc(tgt.slice(0, i))}</span>${bad ? `<span class="no">${esc(tgt.slice(i, i + 1))}</span>` : '<span class="caret"></span>'}<span class="rest">${esc(tgt.slice(i + (bad ? 1 : 0)))}</span>`;
      if (bad) { SFX.nope(); buzz(30); }
      else if (v.length) SFX.tap();
      if (!bad && i === tgt.length) unlocked();
    };
    inp.addEventListener('input', draw); draw(); setTimeout(() => inp.focus(), 300);
  } else {
    g.innerHTML = `<div class="inner"><span class="rule rg">Three rules</span><h1 style="margin:14px 0 18px">Each one fixes a mistake.</h1>
      <div class="rules3" style="text-align:left">
        <div style="--c:var(--emerald)"><b>1</b><span><strong>Date it.</strong><small>No \u201csomeday\u201d. A day, a time, a place.</small></span></div>
        <div style="--c:var(--turq)"><b>2</b><span><strong>Shrink it.</strong><small>Make the first step two minutes long.</small></span></div>
        <div style="--c:var(--sunset)"><b>3</b><span><strong>Show it.</strong><small>Put the plan where you can\u2019t escape it.</small></span></div></div>
      <div class="field" style="text-align:left"><label class="label" for="gname">What should TIME LOCK call you? (optional)</label><input id="gname" maxlength="24" autocomplete="off" placeholder="Your name" style="--c:var(--gold)"></div>
      <button class="btn pri block" style="margin-top:20px" data-act="gatedone"><svg><use href="#i-lock"/></svg>Lock my first task</button></div>`;
  }
}
function unlocked() {
  const inp = $('#gin'); if (!inp || inp.disabled) return;
  inp.disabled = true; inp.blur();
  SFX.lock(); buzz([20, 40, 120]);
  $('#pl').insertAdjacentHTML('afterend', `<div class="unlock" id="ul"><svg viewBox="0 0 88 96"><g class="shackle"><path d="M26 40V28a18 18 0 0 1 36 0v12" fill="none" stroke="#F5B83D" stroke-width="8" stroke-linecap="round"/></g><rect x="12" y="38" width="64" height="50" rx="16" fill="#F5B83D"/><circle cx="44" cy="63" r="14" fill="#0A0D1A"/><path d="M44 63v-8M44 63l6 4" stroke="#F5F0E6" stroke-width="3" stroke-linecap="round"/></svg></div>`);
  setTimeout(() => { $('#ul')?.classList.add('open'); SFX.chime(); confetti(90); }, 350);
  setTimeout(() => gate(3), 1700);
}

/* ---------------- actions (one click handler for everything) ---------------- */
const ACT = {
  goplan: () => go('plan'),
  goyou: () => go('you'),
  pick: el => {
    const d = D(), f = el.dataset.f; d[f] = el.dataset.v; save(); SFX.tap();
    const inp = $('#f-' + f); if (inp) inp.value = d[f];
    $$(`.chip[data-f="${f}"]`).forEach(c => c.setAttribute('aria-pressed', c.dataset.v === d[f]));
    $('#sent').innerHTML = sentence();
  },
  clocksnd: el => {
    if (ticking() && !hintDone) { endHint(); unlockAudio(); SFX.clock(0); toast('Clock sound on'); return; }
    const on = !ticking();
    S.settings.clock = on; if (on) S.settings.sound = true; save();
    unlockAudio(); if (on) SFX.clock(0);
    el.outerHTML = sndBtn(); toast(on ? 'Clock sound on' : 'Clock muted');
  },
  someday: el => { shake(el); SFX.nope(); buzz([40, 30, 40]); toast('\u201cSomeday\u201d is not a day of the week.'); },
  start: el => startFocus(el.dataset.id, 2),
  longfocus: el => startFocus(el.dataset.id, +el.dataset.m),
  stopfocus: () => { closeFocus(); toast('Stopped. The clock didn\u2019t.'); },
  closefocus: () => { closeFocus(); render(); },
  done: el => markDone(el.dataset.id),
  showit: el => showIt(el.dataset.id),
  wall: async el => {
    const t = byId(el.dataset.id); if (!t) return;
    const c = await wallpaper(t);
    imageSheet(c, `timelock-${t.date}.png`, 'Your lock-screen wallpaper', isIOS()
      ? ['Tap Save or share, then Save Image.', 'Open Photos, open the image, tap Share.', 'Tap Use as Wallpaper and set it on your Lock Screen.']
      : ['Tap Save or share to save the image.', 'Open it in Photos or Gallery.', 'Tap \u22ee, then Use as or Set as wallpaper, then Lock screen.']);
  },
  ics: el => { const t = byId(el.dataset.id); if (!t) return; download(new Blob([ics(t)], { type: 'text/calendar' }), `timelock-${t.date}.ics`); toast('Calendar file saved. Open it to add the event.'); },
  remind: () => toggleRemind(false),
  remindset: () => toggleRemind(true),
  set: el => { const k = el.dataset.k; S.settings[k] = !S.settings[k]; save(); el.setAttribute('aria-checked', S.settings[k]); if (k === 'haptics') buzz(30); if (k === 'sound') SFX.tap(); },
  move: el => {
    const t = byId(el.dataset.id); if (!t) return;
    SFX.nope();
    openSheet(`<span class="rule rc">That\u2019s a \u201ctomorrow\u201d</span><h2>Tomorrow is the most expensive word in the world.</h2>
      <p class="sub">It costs nothing to say. Moving this lock adds one to your \u201ctomorrows\u201d count. You could do just the 2-minute step instead.</p>
      <div class="acts"><button class="btn tq" data-act="start" data-id="${t.id}"><svg><use href="#i-play"/></svg>Do just 2 minutes</button>
      <button class="btn ghost" data-act="moveok" data-id="${t.id}">Move it anyway</button></div>`);
  },
  moveok: el => {
    const t = byId(el.dataset.id); if (!t) return;
    S.tasks = S.tasks.filter(x => x !== t); S.tomorrows++;
    S.draft = { what: t.what, date: addDays(today(), 1), time: t.time, place: t.place, step: t.step }; save();
    closeSheet(); schedule(); go('plan'); toast('Moved. Hold to lock it for tomorrow.');
  },
  again: el => {
    const t = byId(el.dataset.id); if (!t) return;
    S.draft = { what: t.what, date: addDays(today(), 1), time: t.time, place: t.place, step: t.step }; save();
    go('plan'); toast('Same lock, tomorrow. Hold to lock it.');
  },
  unlock: el => {
    const t = byId(el.dataset.id); if (!t) return;
    if (Date.now() - (t.createdAt || 0) < 10 * 60e3) { S.tasks = S.tasks.filter(x => x !== t); save(); schedule(); render(); toast('Unlocked'); return; }
    openSheet(`<span class="rule rc">Unlock?</span><h2>Unlocking is a \u201ctomorrow\u201d.</h2><p class="sub">\u201c${esc(t.what)}\u201d goes, and your \u201ctomorrows\u201d count goes up by one.</p>
      <div class="acts"><button class="btn pri" data-close>Keep the lock</button><button class="btn ghost" data-act="unlockok" data-id="${t.id}">Unlock it</button></div>`);
  },
  unlockok: el => { S.tasks = S.tasks.filter(x => x.id !== el.dataset.id); S.tomorrows++; save(); closeSheet(); schedule(); render(); },
  replace: () => { closeSheet(); doLock(true); },
  hidebanner: () => { S.bannerSeen = addDays(today(), -1); save(); render(); },
  seenvideo: () => { S.seenVideo = (CFG.latestVideo || {}).id || ''; save(); render(); },
  sharecard: async () => {
    const st = streak(), c = await shareCard();
    imageSheet(c, `timelock-streak-${st.cur}.png`, 'Your streak card', null, `${st.cur} days on time with TIME LOCK by ${CFG.channelName || 'Zaymivo'}.`);
  },
  install: async () => {
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; render(); return; }
    openSheet(`<span class="rule rg">Home Screen</span><h2>Add TIME LOCK to your Home Screen</h2>
      <ol class="how">${isIOS() ? '<li>Open this page in Safari.</li><li>Tap the Share button at the bottom.</li><li>Scroll and tap \u201cAdd to Home Screen\u201d.</li><li>Tap Add. Open TIME LOCK from the new icon.</li>'
        : '<li>Open the browser menu (\u22ee).</li><li>Tap \u201cAdd to Home screen\u201d or \u201cInstall app\u201d.</li>'}</ol>
      <div class="acts"><button class="btn pri" data-close>Got it</button><button class="btn ghost" data-act="hideinstall">Don\u2019t show again</button></div>`);
  },
  alerts: () => turnOnAlerts(),
  hideinstall: () => { S.installHidden = true; save(); closeSheet(); render(); },
  backup: async () => {
    const data = JSON.stringify(S, null, 1), blob = new Blob([data], { type: 'application/json' });
    try { download(blob, `timelock-backup-${today()}.json`); toast('Backup saved. Keep it somewhere safe.'); }
    catch (e) { try { await navigator.clipboard.writeText(data); toast('Backup copied'); } catch (e2) { toast('Could not save a backup here'); } }
  },
  reset: () => openSheet(`<span class="rule rc">Erase</span><h2>Erase everything?</h2><p class="sub">Your locks, streak and history are deleted from this phone. This can\u2019t be undone.</p>
    <div class="acts"><button class="btn pri" data-close>Keep my data</button><button class="btn ghost" style="color:#FF7A8C" data-act="resetok">Erase everything</button></div>`),
  resetok: () => { try { localStorage.removeItem(KEY); } catch (e) {} S = defaults(); closeSheet(); schedule(); splash('gate'); },
  begin: el => {
    unlockAudio(); endHint(); buzz([10, 40, 30]);
    SFX.boom();
    if (el.dataset.next === 'gate') { gate(1); SFX.windup(); return; }
    const g = $('#gate'); g.hidden = true; g.innerHTML = ''; g.classList.remove('splash');
    render();
    const c = $('svg[data-clock]'); if (c) { c.dataset.spin = String(Date.now()); SFX.windup(); }
  },
  gate2: () => { ac(); SFX.tap(); gate(2); },
  gatedone: () => {
    S.name = ($('#gname')?.value || '').trim().slice(0, 24); S.pledged = true; save();
    try { navigator.storage?.persist?.(); } catch (e) {}
    $('#gate').hidden = true; $('#gate').innerHTML = ''; go('plan');
  }
};
document.addEventListener('click', e => {
  if (!hintDone && !e.target.closest('.snd')) endHint();
  if (e.target.closest('[data-close]')) { closeSheet(); return; }
  const tb = e.target.closest('#tabs button'); if (tb) { SFX.tap(); buzz(8); go(tb.dataset.go); return; }
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) { if (el.tagName !== 'A') e.preventDefault(); ACT[el.dataset.act](el, e); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSheet(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]')) { e.preventDefault(); ACT[e.target.dataset.act]?.(e.target, e); }
});

/* ---------------- the 1-second heartbeat ---------------- */
function tick() {
  const n = secsLeftToday(); $('#secsN').textContent = n.toLocaleString();
  const gs = $('#gsec[data-live]'); if (gs) gs.textContent = n.toLocaleString();
  if (today() !== renderedDay && $('#gate').hidden && $('#sheet').hidden && $('#focus').hidden) { render(); return; }
  updateArc();
  const el = $('[data-count]'); if (!el) return;
  const t = byId(el.dataset.count);
  if (!t) { el.innerHTML = `<div class="cap">Lock a task and the clock starts.</div>`; return; }
  const diff = startOf(t) - Date.now();
  if (diff > 0) {
    el.classList.remove('now');
    el.innerHTML = `<div class="big">${dur(diff)}</div><div class="cap">until ${t.date === today() ? '' : esc(fmtDay(t.date)) + ' at '}${esc(fmtTime(t.time))} · ${esc(t.what)}</div>`;
  } else {
    el.classList.add('now');
    el.innerHTML = `<div class="big">Now.</div><div class="cap">Locked for ${esc(fmtTime(t.time))}. Two minutes is all it takes.</div>`;
  }
}
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { schedule(); tick(); clockLoop(); } });

/* ---------------- boot ---------------- */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  // when a new version takes over, reload once so the new files show (not on the very first visit)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSW || reloaded || !$('#focus').hidden || !$('#sheet').hidden) return;
    reloaded = true; location.reload();
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
const q = new URLSearchParams(location.search).get('go');
go(q || (S.pledged && !upcoming().length && !taskOn(today()) ? 'plan' : 'today'));
if (!S.pledged) splash('gate');
else if (ticking()) splash('app'); // returning: one tap starts the clock with sound (mute the clock to skip this)
schedule();
initPush();
fetchLatest();
setInterval(fetchLatest, 30 * 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fetchLatest(); });
})();
