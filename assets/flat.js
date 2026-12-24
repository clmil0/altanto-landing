/* Versión ligera de la escena, sin WebGL. Se ve mientras baja el 3D y cuando el equipo no puede con él.
   Tiene la misma interfaz que scene.js, así que landing.js no distingue una de otra: Tito salta, cambia de ánimo y mira,
   el teléfono gira y los sobres vuelan. Aquí viven también los ánimos y los vaivenes, que usan las dos. */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* Cada emoción es una pose de cuerpo entero, como en la lámina de la app.
   l y r = aletas (ver WINGS, en scene.js) · mouth = boca · lid = párpado (0 abierto · 1 caído) · frown = ceño (+ molesto · − preocupado)
   lean = inclinación en grados (+ hacia la derecha de quien mira) · nod = cabeceo (+ hacia abajo) · squash = encogido
   kick = pata derecha en alto (0…1) · dull = ojos sin brillo */
export const MOODS = {
  calm:      { l: 'join', r: 'join', mouth: 0 },
  wave:      { l: 'side', r: 'high', mouth: .8, lean: -6, kick: .85 },
  happy:     { l: 'up', r: 'up', mouth: .8, lean: -6, nod: -.03, kick: .9 },
  celebrate: { l: 'high', r: 'high', mouth: .95, smile: 1, lean: -8, nod: -.05, kick: 1 },
  surprised: { l: 'out', r: 'up', mouth: .95, lean: -3, nod: -.07, squash: -.03 },
  curious:   { l: 'rest', r: 'chest', mouth: 0, lean: -5 },
  worried:   { l: 'side', r: 'chin', mouth: 0, lean: 2, nod: .04, squash: .025, lid: .3, frown: -.34, drop: 1 },
  angry:     { l: 'cross', r: 'under', mouth: 0, nod: .05, squash: .02, lid: .55, frown: .42, dull: 1 },
};


/* Vaivén de cada emoción, con los tiempos de la app. tau = segundos en la pose; t = reloj; q = destino de los resortes */
const wav = (t, period, shift = 0) => Math.sin(TAU * t / period + shift);
const phase = (t, period) => ((t / period) % 1 + 1) % 1;
const bump = (x, a, b) => (x > a && x < b ? Math.sin(Math.PI * (x - a) / (b - a)) : 0);
const soft = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
export const SWAY = {
  calm(q, tau, t) {
    q.squash += .014 * wav(t, 2.6); q.lean += 1.3 * wav(t, 6.8);
    q.wingL += 2 * wav(t, 2.6, 1); q.wingR += 2 * wav(t, 2.6, 1.6);
  },
  happy(q, tau, t) {
    const p = phase(t, .95);
    q.bodyY += 7 * Math.sin(Math.PI * p); q.squash += .03 * Math.cos(TAU * p);
    q.wingL += 7 * wav(t, .95, .6); q.wingR += 7 * wav(t, .95, 1.2);
    q.lean += 2.5 * wav(t, 1.9); q.footR += .4 * wav(t, .95);
  },
  worried(q, tau, t) {
    q.lean += 1.8 * wav(t, 2.4); q.squash += .012 * wav(t, 1.3);
    q.lookX += .7 * Math.tanh(3 * wav(t, 1.9)); q.wingR += 2 + 2.5 * wav(t, .5);
  },
  angry(q, tau, t) {                                            // golpea el piso y se infla con cada latido
    q.footL += bump(phase(t, .46), 0, .45);
    const puff = Math.exp(-phase(t, 1.15) * 6);
    q.squash -= .035 * puff; q.wingL -= 3 * puff; q.wingR -= 3 * puff;
    q.lookX += .25 * wav(t, .2) * bump(phase(t, 3.4), 0, .18);
  },
  surprised(q, tau, t) {
    if (tau < .4) q.bodyY += 24 * Math.sin(Math.PI * tau / .4);
    const fade = Math.exp(-tau * 1.3);
    q.bodyY += Math.sin(t * 40) * 1.2 * fade;
    q.wingL += Math.sin(t * 31) * 6 * fade + 2 * wav(t, 1.2); q.wingR += Math.cos(t * 31) * 6 * fade + 2 * wav(t, 1.2, 1);
    q.squash += .012 * wav(t, 1.2); q.beak += .05 * wav(t, 1.2);
  },
  curious(q, tau, t) {                                          // se ladea, se queda, y al otro lado
    const side = Math.tanh(2.6 * wav(tau, 5.4));
    q.lean += 2.6 * side; q.lookX += .5 * side;
    q.wingR += 2 + 2.5 * wav(t, .9); q.squash += .012 * wav(t, 2.4);
  },
  celebrate(q, tau) {                                           // se estira al subir y se aplasta al caer
    const p = phase(tau, .7);
    q.bodyY += 30 * bump(p, 0, .62); q.squash += -.05 * bump(p, 0, .3) + .1 * bump(p, .62, 1);
    q.wingL += 10 * wav(tau, .7, 1); q.wingR += 10 * wav(tau, .7, 1.6);
    q.lean += 4 * wav(tau, 1.4);
  },
  wave(q, tau, t) {                                             // cuatro vaivenes y un respiro con la aleta en alto
    const beat = .6, into = tau % 4.2, on = soft(into / .25) * soft((beat * 4 + .2 - into) / .35), off = 1 - on;
    const swing = .5 - .5 * Math.cos(TAU * into / beat);
    q.wingR += on * (4 + 21 * swing) + off * (3 + 2 * wav(t, 2.4));
    q.lean += on * (1.6 - 1.4 * Math.cos(TAU * into / (beat * 2))) + off * .8 * wav(t, 4.8);
    q.bodyY += 5 * on * Math.abs(Math.sin(Math.PI * into / beat));
    q.squash += .022 * on * Math.cos(TAU * into / beat) + .014 * off * wav(t, 2.4);
    q.wingL += 3 * on * swing + 1.5 * wav(t, 2.4, .8); q.footR += .35 * on * swing;
  },
};

/* las mismas medidas de scene.js, en píxeles: 10 unidades = el alto de la pantalla */
const DIST = 5 / Math.tan(12 * Math.PI / 180), PHONE_H = 4.039, SCREEN_H = 1.8 * 844 / 390, TITO_H = 3.72;
const SHEET = { w: 960, h: 920, x: 480, foot: 880, tall: 760 };      // las láminas de assets/tito: pies en (480, 880) y 760 de alto
const SPRINGS = { bodyY: [24, .5], squash: [22, .4], lean: [12, .6] };
const STILL = { bodyY: 0, squash: 0, lean: 0, nod: 0, tuft: 0, wingL: 0, wingR: 0, lookX: 0, lookY: 0, beak: 0, footL: 0, footR: 0 };

export function createFlat({ screen, shell, poster, veil, reduced, onMail, base = 'assets/' }) {
  let W = 1, H = 1, time = 0, last = 0, raf = 0, running = false, visible = false, off = false;
  let mood = 'wave', back = null, until = 0, shown = 'wave', since = 0, swapAt = 0, spin = 0, spinTo = 0;
  const goal = { phone: null, tito: null }, live = { phone: null, tito: null };
  const now = { bodyY: 0, squash: 0, lean: 0 }, vel = { ...now }, look = { x: 0, y: 0, tx: 0, ty: 0, calm: 0 };

  /* una lámina por ánimo, sacada del Tito 3D; mientras una no llega, se queda la anterior */
  const g = poster.getContext('2d'), sheets = {};
  const draw = () => { const i = sheets[shown]; if (i) { g.clearRect(0, 0, SHEET.w, SHEET.h); g.drawImage(i, 0, 0, SHEET.w, SHEET.h); } };
  const load = (name) => (sheets[name] !== undefined ? 0 : (sheets[name] = null, (async () => {
    const i = new Image();
    i.src = `${base}tito/${name}.webp`;
    try { await i.decode(); sheets[name] = i; if (name === shown) draw(); } catch { delete sheets[name]; }
  })()));
  load('wave');

  const box = () => poster.parentElement;
  const node = (cls, html = '') => { const e = document.createElement('div'); e.className = 'fly ' + cls; e.innerHTML = html; e.setAttribute('aria-hidden', 'true'); return e; };
  const mails = ['bbva', 'yape', 'bcp'].map((n, i) => {
    const el = node('fly-mail', `<img src="${base}logos/${n}.webp" alt="">`);
    el.style.visibility = 'hidden';
    box().append(el);
    return { i, el, p: 0, to: 0, side: i % 2 ? -1 : 1, spin: [1.3, -1.1, .8][i] };
  });

  function follow(k, dt) {
    const to = goal[k];
    if (!to) return null;
    if (!live[k] || reduced) return (live[k] = { ...to });
    for (const n in to) if (typeof to[n] === 'number') live[k][n] = damp(live[k][n] ?? to[n], to[n], 9, dt);
    return live[k];
  }
  function swap() {
    shown = mood; since = time; swapAt = 0;
    load(shown); draw();
    if (!reduced) { vel.squash -= 1.3; vel.bodyY += 110; }
  }
  function guide(o, p) { if (p !== o.p) { o.p = p; onMail?.(o.i, p); } }
  function fly(o, t) {                                            // la curva de scene.js
    const L = live.phone, e = t * t * (3 - 2 * t), i = 1 - e, u = H / 10, s = L.h / u / PHONE_H, small = W < 900;
    const a = small ? [W / 2 + o.side * (W / 2 + .8 * u), H / 2 + 1.6 * u] : [W + 1.2 * u, H / 2 - [2.6, .9, 3.4][o.i] * u];
    const c = small ? [W / 2 + o.side * W * .34, H / 2 + .1 * u] : [L.x + 1.9 * u, H / 2 - 3.1 * u], b = [L.x, L.y - .95 * s * u];
    const at = (n) => i * i * a[n] + 2 * i * e * c[n] + e * e * b[n], k = (small ? .62 : .95 + .5 * i) * s * clamp((1 - t) / .22, 0, 1);
    o.el.style.transform = `translate3d(${at(0)}px,${at(1)}px,0) translate(-50%,-50%) rotate(${-i * o.spin}rad) scale(${Math.max(k, .001) * H / 844})`;
  }

  function step(dt) {
    if (off) return;
    time += dt;
    look.x = damp(look.x, look.tx, 5, dt); look.y = damp(look.y, look.ty, 5, dt);
    const p = follow('phone', dt), t = follow('tito', dt), f = reduced ? 0 : 1 - look.calm;
    if (p) {
      const near = DIST / (DIST - (p.z || 0)), bob = reduced ? 0 : -Math.sin(time * 1.1) * .0035 * H;
      const x = W / 2 + (p.x - W / 2) * near, y = H / 2 + (p.y - H / 2) * near + bob, s = p.h * near * (SCREEN_H / PHONE_H) / 844;
      const pose = `translate3d(${x}px,${y}px,0) perspective(${DIST / 10 * H}px) rotateX(${look.y * .07 * f - p.rx}rad) rotateY(${p.ry + look.x * .13 * f}rad) rotateZ(${-p.rz}rad) scale3d(${s},${s},${s}) translate3d(-195px,-422px,`;
      shell.style.transform = pose + '0)';
      screen.style.transform = pose + '27px)';                    // el vidrio va al frente del marco
    }
    if (until && time > until) { mood = back || 'calm'; back = null; until = 0; }
    if (mood === shown) swapAt = 0; else if (reduced) swap(); else swapAt ||= time + .085;
    if (swapAt && time >= swapAt) swap();
    if (!reduced) {
      const q = { ...STILL };
      if (swapAt) q.squash = .2; else SWAY[shown](q, time - since, time);
      const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
      for (const n in SPRINGS) {
        const [w, z] = SPRINGS[n];
        for (let i = 0; i < steps; i++) { vel[n] += (w * w * (q[n] - now[n]) - 2 * z * w * vel[n]) * h; now[n] += vel[n] * h; }
      }
    }
    if (spinTo) { spin = damp(spin, spinTo, 5, dt); if (spinTo - spin < .02) spin = spinTo = 0; }
    if (t) {
      const k = t.h / SHEET.tall, up = now.bodyY / 100 * t.h / TITO_H;
      poster.style.transform = `translate3d(${t.x - SHEET.x}px,${t.y - SHEET.foot - up}px,0) rotate(${now.lean + look.x * 3}deg) scale(${k * (1 + now.squash * .55) * Math.cos(spin)},${k * (1 - now.squash)})`;
    }
    poster.style.visibility = t ? '' : 'hidden';
    for (const o of mails) {
      guide(o, reduced || !p || Math.abs(o.to - o.p) < .004 ? o.to : damp(o.p, o.to, 12, dt));
      const on = !reduced && p && o.p > 0 && o.p < 1;
      o.el.style.visibility = on ? '' : 'hidden';
      if (on) fly(o, o.p);
    }
  }
  function frame(ms) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = clamp((ms - last) / 1000, .001, .05);
    last = ms;
    step(dt);
  }
  function run(on) {
    visible = on;
    const should = on && !off && !document.hidden;
    if (!should) { running = false; cancelAnimationFrame(raf); return; }
    if (running) return;
    running = true; last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => run(visible));

  /* monedas, estrellas y sobres sueltos: solo mueven transform y opacity */
  function toss(cls, from, dx, dy, ms, { html, fall = 0, done, delay = 0 } = {}) {
    const e = node(cls, html);
    box().append(e);
    const at = (x, y, r, s) => `translate3d(${from.x + x}px,${from.y + y}px,0) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
    e.animate([
      { transform: at(0, 0, 0, .2), opacity: 0 }, { transform: at(dx * .1, dy * .3, 40, .8), opacity: 1, offset: .08, easing: 'ease-out' },
      { transform: at(dx * .6, dy, 200, 1), opacity: 1, offset: .42, easing: 'ease-in' }, { transform: at(dx, fall, 420, .9), opacity: 0 },
    ], { duration: ms, delay, fill: 'backwards' }).finished.then(() => { e.remove(); done?.(); }, () => e.remove());
  }
  const chest = () => ({ x: live.tito.x, y: live.tito.y - live.tito.h * .55 });
  const coin = '<b>S/</b>';

  return {
    flat: true, step, run,
    /* se aparta cuando entra el 3D y vuelve si hace falta */
    hide() { off = true; run(false); mails.forEach((o) => { o.el.style.visibility = 'hidden'; }); },
    show(all) { off = false; if (all) Object.keys(MOODS).forEach(load); },
    get mood() { return mood; },
    get live() { return live; },
    resize(w, h) { W = w; H = h; },
    snap() { live.phone = live.tito = null; },
    setPose(p, t) { goal.phone = p; goal.tito = t; },
    lookAt(x, y, calm = 0) { look.tx = x; look.ty = y; look.calm = calm; },
    mailTo(to) { mails.forEach((o, i) => { o.to = to[i]; }); },
    dropMail() { mails.forEach((o) => { guide(o, o.to); o.el.style.visibility = 'hidden'; }); },
    sendMail(done) {
      if (reduced || !live.phone || off) { done?.(); return; }
      toss('fly-mail', { x: W + 40, y: H * .62 }, live.phone.x - W - 40, -H * .14, 850, { html: `<img src="${base}logos/interbank.webp" alt="">`, fall: live.phone.y - H * .7, done });
    },
    setMood(name, ms) {
      if (!MOODS[name]) return;
      if (ms) { back = back ?? mood; until = time + ms / 1000; } else { back = null; until = 0; }
      if (name === 'celebrate' && !reduced && !off && live.tito) for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU;
        toss('fly-star', chest(), Math.cos(a) * live.tito.h * .75, Math.sin(a) * live.tito.h * .5 - 30, 950 + i * 25, { fall: Math.sin(a) * live.tito.h * .4 + 60 });
      }
      mood = name;
    },
    payCoin(done) {
      if (reduced || !live.phone || !live.tito || off) { done?.(); return; }
      const a = live.phone, b = chest();
      toss('fly-coin', { x: a.x, y: a.y }, b.x - a.x, -H * .12, 950, { html: coin, fall: b.y - a.y, done });
    },
    rainCoins(n = 8) {
      if (reduced || !live.tito || off) return;
      for (let i = 0; i < n; i++) toss('fly-coin', chest(), (Math.random() - .5) * live.tito.h * 1.7, -live.tito.h * (.35 + Math.random() * .4), 1200 + Math.random() * 700, { html: coin, fall: live.tito.h * .5, delay: Math.random() * 250 });
    },
    call(on) { document.documentElement.classList.toggle('call', on); },   // sin 3D late un halo detrás de Tito (landing.css)
    twirl() { if (!reduced && !spinTo) { spin = 0; spinTo = TAU; } },
    hitTito(x, y) { const t = live.tito; return !!t && ((x - t.x) / (t.h * .376)) ** 2 + ((y - t.y + t.h * .5) / (t.h * .5)) ** 2 <= 1; },
    setVeil(color, top) {
      veil.style.opacity = top == null ? 0 : 1;
      if (top != null) { veil.style.setProperty('--v', color); veil.style.height = H - top + 'px'; }
    },
  };
}
