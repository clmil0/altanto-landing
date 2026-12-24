/* AlTanto — landing: historia con scroll, mini app del teléfono, bancos y privacidad. */

/* Pega aquí los enlaces de descarga. Mientras uno esté vacío, su botón avisa «Muy pronto» al tocarlo. */
const STORES = { ios: '', android: '' };

/* Reseñas que se muestran. Para publicar una real, agrégala aquí (de = 'App Store', 'Google Play' o 'Web').
   Las de ejemplo llevan la marca «Ejemplo»; en cuanto haya una real, se esconden solas y cambia el título. */
const REVIEWS = [
  { nombre: 'Camila', lugar: 'Lima', estrellas: 5, texto: 'Yapeo todo el día y a fin de mes no sabía en qué se me iba. Ahora abro la app y ya está anotado.', ejemplo: true },
  { nombre: 'Renzo', lugar: 'Trujillo', estrellas: 5, texto: 'Pagué la pizza y esta vez sí me devolvieron. Les recordó Tito, no yo.', ejemplo: true },
  { nombre: 'Julia', lugar: 'Arequipa', estrellas: 5, texto: 'Le corregí una vez lo de Uber y no lo volví a tocar.', ejemplo: true },
];
/* A dónde llega lo que escribe la gente. Con «envio» vacío se abre su correo hacia «correo»;
   con la dirección de un servicio de formularios que acepte JSON, se envía ahí sin salir de la página. */
const REVIEW_TO = { correo: 'josephalan444@gmail.com', envio: '' };

/* index.html pone ?v= a cada archivo. Aquí se pasa a los que se cargan después, para que un celular nunca junte
   un archivo nuevo con uno viejo de su memoria: así se rompía el 3D. */
const VER = new URL(import.meta.url).search;
const { createFlat, MOODS, SWAY } = await import('./flat.js' + VER);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ico = (n) => `<svg><use href="assets/icons.svg#${n}"/></svg>`;
const money = (n, d = 2) => 'S/ ' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

$$('[data-store]').forEach((a) => {
  const url = STORES[a.dataset.store];
  if (url) { a.href = url; return; }
  const label = a.lastChild, text = label.textContent;
  let back = 0;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    a.style.minWidth = a.offsetWidth + 'px';
    label.textContent = 'Muy pronto';
    clearTimeout(back);
    back = setTimeout(() => { label.textContent = text; }, 1800);
  });
});

if (!STORES.ios && !STORES.android) $('#soon').hidden = false;

/* ---------- guía: una cosa por sección parpadea siempre (la lista está en landing.css) ----------
   Todos los anillos usan el mismo reloj, así laten juntos aunque aparezcan en momentos distintos. */
addEventListener('animationstart', (e) => {
  if (e.animationName !== 'tap') return;
  e.target.getAnimations?.({ subtree: true }).forEach((a) => { if (a.animationName === 'tap') a.startTime = 0; });
}, true);

/* ---------- tema ---------- */
const themeBtn = $('#themeBtn');
const isDark = () => root.dataset.theme === 'dark';
function paintTheme() {
  themeBtn.innerHTML = ico(isDark() ? 'sun' : 'moon');
  themeBtn.setAttribute('aria-label', isDark() ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
}
/* Los dos juegos de colores salen del CSS. Al cambiar de tema se mezclan en vivo, con un solo reloj para el fondo,
   los textos, el teléfono, el velo 3D y las barras del navegador. No se usa View Transitions: Safari anima fotos
   de la página que no incluyen la pantalla del teléfono (está girada en 3D) ni lo que hay bajo sus barras. */
const PAL = {};
let live = {}, night = 0, themeRaf = 0;
(function readPalettes() {
  const rule = [...document.styleSheets].flatMap((s) => [...s.cssRules]).find((r) => r.selectorText === '[data-theme="dark"]');
  const names = [...rule.style].filter((n) => n.startsWith('--') && n !== '--night'), was = root.dataset.theme;
  for (const k of ['light', 'dark']) {
    root.dataset.theme = k;
    const css = getComputedStyle(root);
    PAL[k] = Object.fromEntries(names.map((n) => [n, css.getPropertyValue(n).trim()]));
  }
  if (was) root.dataset.theme = was; else delete root.dataset.theme;
})();
const rgba = (c) => {
  if (c[0] !== '#') { const n = c.match(/[\d.]+/g).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; }
  const h = c.length < 6 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
};
const blend = (a, b, k) => {
  const x = rgba(a), y = rgba(b), v = x.map((n, i) => n + (y[i] - n) * k);
  const c = v.slice(0, 3).map(Math.round).join(', ');
  return v[3] > .999 ? `rgb(${c})` : `rgba(${c}, ${v[3].toFixed(3)})`;
};
function setTheme(t) {
  const from = live, n0 = night, to = PAL[t], n1 = t === 'dark' ? 1 : 0, names = Object.keys(to);
  cancelAnimationFrame(themeRaf);
  root.dataset.theme = t;
  try { localStorage.setItem('altanto-theme', t); } catch { /* sin almacenamiento */ }
  paintTheme();
  const show = () => { readColors(); onScroll(true); veil(); };
  const end = () => {
    live = to; night = n1;
    [...names, '--night'].forEach((n) => root.style.removeProperty(n));
    show();
    root.classList.remove('theming');
  };
  if (reduced) return end();
  root.classList.add('theming');
  let t0 = 0;
  const step = (ms) => {
    t0 ||= ms;
    const x = Math.min((ms - t0) / 460, 1), k = x * x * (3 - 2 * x);
    if (x >= 1) return end();
    live = Object.fromEntries(names.map((n) => [n, blend(from[n], to[n], k)]));
    night = n0 + (n1 - n0) * k;
    names.forEach((n) => root.style.setProperty(n, live[n]));
    root.style.setProperty('--night', night.toFixed(3));
    show();
    themeRaf = requestAnimationFrame(step);
  };
  /* el primer cuadro repite los colores de antes, para que nada salte al cambiar el atributo */
  names.forEach((n) => root.style.setProperty(n, from[n]));
  root.style.setProperty('--night', n0);
  themeRaf = requestAnimationFrame(step);
}
themeBtn.addEventListener('click', () => setTheme(isDark() ? 'light' : 'dark'));

/* ---------- menú ---------- */
const menu = $('#menu');
$('#menuBtn').addEventListener('click', () => menu.showModal());
$('#menuClose').addEventListener('click', () => menu.close());
menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.close(); });

/* ---------- historia ---------- */
const story = $('#story'), stage = $('#stage'), halo = $('#halo'), wipe = $('#wipe'), screen = $('#screen'), poster = $('#poster');
let canvas = $('#gl');
const panels = $$('.panel'), scrs = $$('.scr'), top = $('#top'), endSec = $('#descargar'), endStage = $('#endStage');
const LAST = 4, SPAN = 1.3;                       // pantallas de scroll por capítulo
const DWELL = 1.05;                               // pantallas de más en el capítulo 1, para que lleguen los correos (suma en .story, landing.css)
let haloD = 800, barIdx = 0, glow = -1, said = -2, veilTop = [0, 0];
let scene = null, W = 0, H = 0, poses = [], active = -1, shown = -1, atEnd = false, mobile = false, t = 0;

let COLORS = [], pageBg = '', endBg = '', barColor = '';
const themeMeta = $('meta[name="theme-color"]');
function readColors() {
  pageBg = live['--bg']; endBg = live['--end'];
  COLORS = [0, 1, 2, 3, 4].map((i) => live['--c' + i]);
}

/* Medidas que usa el scroll. Se toman una vez: leerlas en cada cuadro obligaba a recalcular la página entera. */
const spot = { story: 0, storyH: 0, banks: 0, priv: 0, plans: 0, voices: 0, end: 0, foot: 0, line: 34, cut: 0, vh: innerHeight };
function measure() {
  const y = scrollY, at = (el) => el.getBoundingClientRect().top + y;
  spot.story = at(story); spot.storyH = story.offsetHeight;
  spot.banks = at($('#bancos')); spot.priv = at($('#privacidad'));
  spot.plans = at($('#planes')); spot.voices = at($('#resenas'));
  spot.end = at(endSec); spot.foot = spot.end + endSec.offsetHeight;
  spot.line = parseFloat(getComputedStyle(root).getPropertyValue('--head')) / 2 || 34;
  spot.cut = top.offsetHeight - panels[0].offsetTop - heroTitle.offsetTop;
  spot.vh = innerHeight;
}

/* Todo se coloca en píxeles del escenario; la escena lo convierte a 3D. */
function layout() {
  /* el escenario sigue por detrás de la barra de Safari; Tito se para sobre lo que siempre se ve */
  W = stage.clientWidth; H = stage.clientHeight; haloD = halo.offsetWidth;
  const safe = Math.min(H, $('#probe').offsetHeight || H);
  mobile = !matchMedia('(min-width:900px),(min-width:640px) and (max-height:500px)').matches;
  for (const el of [panels[0], heroTitle, heroLead]) el.style.transform = el.style.maskImage = '';
  lifted = 0;
  $$('.anchor', story).forEach((a) => { const i = +a.dataset.ch; a.style.top = (i ? i * SPAN + (i > 1 ? DWELL + .12 : .25) : 0) * H + 'px'; });
  const RATIO = 4.045 / 1.95;
  const bottom = (el) => { let y = el.offsetHeight, n = el; while (n && n !== stage) { y += n.offsetTop; n = n.offsetParent; } return y; };
  poses = [];
  if (mobile) {
    /* franja de arriba: texto · centro: teléfono · abajo: Tito y su burbuja */
    const heroB = bottom($('.hero .lead')), ctaT = safe - 16 - $('.hero .row-btn').offsetHeight;
    const th0 = clamp(ctaT - heroB - 22, 120, W * .62), pw0 = Math.min(W * .58, th0 * 1.02), ph0 = pw0 * RATIO;
    poses[0] = {
      phone: { x: W * .29, y: ctaT - th0 * .97 + ph0 / 2, h: ph0, rx: .02, ry: .34, rz: .1, z: -1.6 },
      tito: { x: W * .665, y: ctaT - 12, h: th0, ry: -.14, z: .5 },
      halo: { x: W * .6, y: ctaT - th0 * .5, d: th0 * 1.1, dn: th0 * 1.5 },
    };
    const th = clamp(H * .16, 100, 190), dockL = Math.round(Math.max(14, W * .034) + th * 1.02);
    veilTop = [ctaT - 46, ...panels.slice(1).map((p) => safe - 16 - $('.dock', p).offsetHeight - 46)];
    stage.style.setProperty('--dock-l', dockL + 'px');
    for (let i = 1; i <= LAST; i++) {
      const topY = bottom($('.lead', panels[i])) + 18, w = Math.min(W * .82, Math.max(300, H * .5)), h = w * RATIO;
      poses[i] = {
        phone: { x: W / 2, y: topY + h / 2, h, rx: 0, ry: 0, rz: 0 },
        tito: { x: dockL - th * .56, y: safe - 16, h: th, ry: .16, z: 1.3 },
        halo: { x: W / 2, y: topY + w * .56, d: w * 1.42, dn: w * 1.72 },
      };
    }
  } else {
    const hb = bottom($('.hero h1'));
    const tall = H < 640;
    const ph = tall ? 640 : Math.min(H * .84, W * .56), pw = ph / RATIO;
    const cy = tall ? 84 + ph / 2 : H * .535;
    const th = Math.min((H - hb) * 1.02, W * .33);
    poses[0] = {
      phone: { x: W * .82, y: hb + Math.max(16, H * .03) + ph / 2, h: ph, rx: .03, ry: -.46, rz: -.1, z: -1.8 },
      tito: { x: W * .5, y: H * .975, h: th, ry: .12, z: .4 },
      halo: { x: W * .5, y: H * .975 - th * .48, d: th * 1.1, dn: th * 1.3 },
    };
    const room = W * .615 - panels[1].offsetLeft - panels[1].offsetWidth - 16;   // de noche, el disco no pisa el texto
    const side = (s, ry, i) => {
      const x = W / 2 + s * W * .115, h = Math.min(ph * .46, W * .2);
      poses[i] = {
        phone: { x, y: cy, h: ph, rx: 0, ry: ry * s, rz: 0 },
        tito: { x: x + s * (pw / 2 + h * .56), y: Math.min(cy + ph / 2, H - 18), h, ry: -.3 * s, z: .5 },
        halo: { x, y: cy, d: ph * 1.16, dn: Math.min(ph * 1.22, room / .32) },
      };
    };
    side(1, -.2, 1); side(1, -.13, 2); side(-1, -.13, 3); side(1, -.13, 4);
  }
  if (!reduced) poses.forEach((p, i) => { p.phone.ry += Math.PI * 2 * i; });
}

function lerpPose(i, e) {
  const a = poses[i], b = poses[Math.min(i + 1, LAST)];
  const m = (x, y) => Object.fromEntries(Object.keys(x).map((k) => [k, mix(x[k] || 0, y[k] || 0, e)]));
  const arc = Math.sin(e * Math.PI);
  const phone = m(a.phone, b.phone), tito = m(a.tito, b.tito);
  if (!reduced) {
    phone.z -= arc * 1.6;
    phone.rz += arc * .07;
    /* el teléfono gira solo: si Tito cambia de sitio, baja, se muda fuera de cuadro y vuelve a subir */
    if (e > 0 && (mobile || Math.abs(a.tito.x - b.tito.x) > W * .02)) {
      const here = e < .5 ? a.tito : b.tito, out = clamp(e < .5 ? e / .26 : (1 - e) / .17, 0, 1);
      Object.assign(tito, here, { y: here.y + (H - here.y + here.h * 1.25) * out * out * (3 - 2 * out) });
    }
  }
  return { phone, tito, halo: m(a.halo, b.halo) };
}

/* La portada responde desde el primer píxel: si no, parece que la página no baja. Los demás capítulos,
   que tienen algo que tocar, hacen una pausa corta antes de girar hacia el siguiente. */
function timeline(raw) {
  const i = Math.min(Math.floor(raw), LAST), f = raw - i, hold = i ? .18 : 0;
  const x = clamp((f - hold) / (.98 - hold), 0, 1), soft = x * x * (3 - 2 * x);
  return { i, e: i ? soft : mix(soft, x * (2 - x), .5) };
}

/* Safari en iPhone pinta la zona de su barra con el color del elemento fijo que toca el borde, y lo recuerda por
   elemento: si solo cambia el color, no se entera. Por eso cada color estrena una tira al pie del escenario. */
const touch = matchMedia('(hover:none)').matches;
let footColor = '', strip = null, stripColor = '';
function footStrip(color) {
  if (!touch || color === stripColor) return;
  stripColor = color;
  strip?.remove();
  strip = null;
  if (!color) return;
  strip = document.createElement('div');
  strip.className = 'foot-strip';
  strip.style.backgroundColor = color;
  stage.prepend(strip);
}

/* el texto de la portada sube con el dedo, como en cualquier página, y se esfuma al llegar al menú.
   En celular lo mueve el navegador (animation-timeline, en landing.css), sin pasar por aquí: así va pegado al dedo. */
const heroTitle = $('.hero h1'), heroLead = $('.hero .lead'), nativeLift = CSS.supports('animation-timeline: scroll()');
let lifted = 0;
function liftHero(y) {
  if (y === lifted) return;
  lifted = y;
  if (mobile) {
    if (!nativeLift) for (const el of [heroTitle, heroLead]) el.style.transform = y ? `translate3d(0,${-y}px,0)` : '';
    return;
  }
  const cut = y + spot.cut;
  panels[0].style.transform = y ? `translateY(${-y}px)` : '';
  heroTitle.style.maskImage = y ? `linear-gradient(transparent ${cut}px,#000 ${cut + Math.min(y, 34)}px)` : '';
}

function onScroll(force) {
  if (!H) return;
  const y = scrollY - spot.story;
  const d = y / H - SPAN;                          // pantallas desde que el capítulo 1 está en su sitio
  const raw = d < 0 ? Math.max(y / H / SPAN, 0) : clamp(1 + Math.max(d - DWELL, 0) / SPAN, 1, LAST), { i, e } = reduced ? { i: Math.round(raw), e: 0 } : timeline(raw);
  scrollMails(d);
  if (!reduced) liftHero(i ? 0 : clamp(y, 0, H));
  const before = t;
  t = i + e;
  if (force || t !== before || shown < 0) {
    const pose = lerpPose(i, e);
    if (!atEnd) scene.setPose(pose.phone, pose.tito);
    /* el color del capítulo siguiente se abre en círculo desde el teléfono */
    const c = clamp((e - .08) / .56, 0, 1), next = COLORS[Math.min(i + 1, LAST)];
    const px = pose.phone.x, py = clamp(pose.phone.y, 0, H * .6), far = Math.hypot(Math.max(px, W - px), Math.max(py, H - py));
    stage.style.backgroundColor = c >= 1 ? next : COLORS[i];
    /* el color del pie cambia cuando el círculo llega hasta ahí */
    story.style.backgroundColor = footColor = c * far >= Math.hypot(W / 2 - px, H - py) ? next : COLORS[i];
    wipe.style.visibility = c > 0 && c < 1 ? 'visible' : 'hidden';
    wipe.style.backgroundColor = next;
    /* en táctil es un disco que crece en la GPU; recortar toda la pantalla obligaba a repintarla en cada cuadro */
    if (touch) wipe.style.transform = `translate3d(${px - 256}px,${py - 256}px,0) scale(${Math.max(c * far, .5) / 256})`;
    else wipe.style.clipPath = `circle(${c * far}px at ${px}px ${py}px)`;
    const { x: hx, y: hy, dn } = pose.halo, d = mix(pose.halo.d, dn, night);
    halo.style.transform = `translate(${hx - d / 2}px,${hy - d / 2}px) scale(${d / haloD})`;
    halo.style.transformOrigin = '0 0';
    halo.style.opacity = mix(clamp(t * 2 - 1, 0, 1), 1, night) * (1 - Math.sin(e * Math.PI) ** 2);
    if (glow !== Math.round(t)) halo.style.setProperty('--glow', `var(--g${glow = Math.round(t)})`);
    /* la cabecera cambia de color cuando el círculo ya la cubre */
    top.toggleAttribute('data-wipe', c > 0 && c < 1);
    barIdx = c * far >= py - 30 ? Math.min(i + 1, LAST) : i;
    /* el texto sale antes del giro y el siguiente entra cuando el teléfono ya llegó */
    say(reduced ? Math.round(t) : e < (i ? .1 : .3) ? i : e > .8 ? i + 1 : -1);
    const now = Math.round(t);
    if (now !== shown) { shown = now; enter(now); }
  }
  if (atEnd && spot.end - scrollY < spot.vh * .6) met = true;
  footStrip(y < spot.storyH - H ? footColor : '');
  tone();
}

const navLinks = $$('.nav a');
let navCur = null, footSeen = null;
function tone() {
  const y = scrollY;
  let k = 'ink', solid = false, cur = '', sheet = pageBg;
  if (spot.end - y <= spot.line) { k = 'white'; cur = 'descargar'; }
  else if (spot.banks - y > spot.line) { k = ['ink', 'dark', 'white', 'white', 'dark'][barIdx]; cur = ['inicio', 'como', 'tito', 'metas', 'amigos'][shown]; }
  else {
    solid = true;
    const mid = y + spot.vh * .5, line = y + spot.line;
    cur = mid > spot.voices ? 'resenas' : mid > spot.plans ? 'planes' : mid > spot.priv ? 'privacidad' : '';
    sheet = line >= spot.voices ? COLORS[0] : line >= spot.plans ? COLORS[1] : pageBg;
  }
  if (top.dataset.tone !== k) top.dataset.tone = k;
  /* la barra superior de Safari toma este color */
  const bar = k === 'white' && cur === 'descargar' ? endBg : solid ? sheet : COLORS[barIdx] || pageBg;
  if (bar !== barColor) { barColor = bar; themeMeta.content = bar; top.style.setProperty('--bar', bar); }
  /* con el pie de página a la vista, lo que asoma por debajo es de su color */
  const foot = (spot.foot - y < spot.vh && live['--foot']) || bar;
  if (foot !== footSeen) document.body.style.backgroundColor = footSeen = foot;
  top.toggleAttribute('data-solid', solid);
  if (cur === navCur) return;
  navCur = cur;
  navLinks.forEach((a) => (a.hash === '#' + cur ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}

function say(i) {
  if (i === said) return;
  if (said === 1) scene.dropMail();
  said = i;
  veil();
  panels.forEach((p, k) => { p.classList.toggle('on', k === i); p.inert = k !== i; });
}

/* en celular, el pie del teléfono se funde con el fondo para que Tito y los controles se lean */
function veil() {
  const on = mobile && !atEnd && said >= 0;
  scene.setVeil(on ? COLORS[said] : null, on ? veilTop[said] : null);
}

function enter(i) {
  scrs.forEach((s, k) => { s.classList.toggle('on', k === i); s.inert = k !== i; });
  screen.dataset.s = i;
  $$('#tabs a').forEach((a) => (+a.dataset.t === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  if (active === i) return;
  active = i;
  if (i !== 1) scene.dropMail();
  if (atEnd) return;
  if (i === 0) scene.setMood('wave');
  if (i === 1) { scene.setMood('curious'); }
  if (i === 2) scene.setMood(step >= MOVES.length ? 'happy' : 'curious');
  if (i === 3) goals();
  if (i === 4) scene.setMood('happy');
}

/* ---------- pantalla 0 · Resumen ---------- */
const DAYS = [['Mié', 16, 62], ['Jue', 17, 78.5], ['Vie', 18, 131.2], ['Sáb', 19, 90], ['Dom', 20, 54.3], ['Lun', 21, 71.9], ['Mar', 22, 37]];
const bars = $('#bars');
bars.innerHTML = DAYS.map(([d, n, v], i) => `<button type="button" aria-pressed="${i === 6}" aria-label="${d} ${n}: ${money(v)}"><i style="--h:${Math.round(v / 131.2 * 100)}%"></i>${d}<b>${n}</b></button>`).join('');
bars.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const i = [...bars.children].indexOf(b), [d, n, v] = DAYS[i];
  [...bars.children].forEach((x) => x.setAttribute('aria-pressed', x === b));
  $('#dayAmt').textContent = money(v);
  $('#dayLbl').textContent = `${d} ${n} dic` + (i === 6 ? ' · Hoy' : '');
  scene.setMood(v > 85 ? 'worried' : 'happy', 1600);
});
$('#eye').addEventListener('click', (e) => {
  const on = screen.classList.toggle('masked');
  e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.innerHTML = ico(on ? 'eye-slash' : 'eye');
});

/* ---------- pantalla 1 · correos que se vuelven avisos ---------- */
const MAILS = [
  ['bbva', 'BBVA', 'Consumo DLC*WONG BENAVIDES', 'S/ 142.30 en Wong', 'Supermercado'],
  ['yape', 'Yape', 'Yapeo recibido de MARIA R.', 'María te pagó S/ 60.00', 'Pizza del viernes'],
  ['bcp', 'BCP', 'Consumo PAYU*UBER TRIP', 'S/ 18.90 en Uber', 'Transporte'],
  ['interbank', 'Interbank', 'Compra INKAFARMA SURCO', 'S/ 34.80 en Inkafarma', 'Salud'],
  ['plin', 'Plin', 'Plin enviado a DIEGO R.', 'S/ 25.00 a Diego', 'Comida'],
  ['scotiabank', 'Scotiabank', 'Consumo STARBUCKS LARCOMAR', 'S/ 12.50 en Starbucks', 'Comida'],
];
const notifs = $('#notifs');
function stackNotifs() {
  [...notifs.children].filter((n) => !n.classList.contains('out')).forEach((n, i) => {
    n.style.setProperty('--n', i);
    n.style.setProperty('--o', i > 3 ? 0 : 1);
    n.style.zIndex = 9 - i;
    if (i > 4) n.remove();
  });
}
const logoImg = (src) => `<img src="assets/${src}" alt="">`;
const mailHtml = ([logo, bank, raw, text, cat], noted) => (noted
  ? `${logoImg('icon-192.png')}<div><b>AlTanto<i>ahora</i></b><p>${text}</p><p>${cat} · lo anotó Tito</p></div>`
  : `${logoImg(`logos/${logo}.webp`)}<div><b>${bank}<i>correo</i></b><p>${raw}</p><p>Toca para ver el detalle</p></div>`);
function drop(m, noted = false) {
  const n = document.createElement('div');
  n.className = noted ? 'nt in' : 'nt raw in';
  n.innerHTML = mailHtml(m, noted);
  notifs.prepend(n);
  stackNotifs();
  return n;
}
/* el correo se da la vuelta y muestra lo que anotó AlTanto, o al revés */
function turn(n, m, noted) {
  n.noted = noted;
  n.classList.remove('in', 'flip');
  void n.offsetWidth;                              // reinicia la animación
  n.classList.add('flip');
  setTimeout(() => { n.classList.toggle('raw', !n.noted); n.innerHTML = mailHtml(m, n.noted); }, reduced ? 0 : 250);
}
function leave(n) {
  if (!n || n.classList.contains('out')) return;
  n.classList.remove('in', 'flip');
  n.classList.add('out');
  stackNotifs();
  setTimeout(() => n.remove(), reduced ? 0 : 400);
}
const feel = (mood, ms) => { if (shown === 1 && !atEnd) scene.setMood(mood, ms); };

/* Los tres primeros correos van con el scroll: llegan al bajar y se devuelven al subir.
   Cada uno empieza a volar en su punto (en pantallas desde que el capítulo está en su sitio) y tarda FLIGHT en llegar.
   p = 0 sin salir · 1 llegó · 1.35 AlTanto ya lo anotó */
const STARTS = [-.2, .16, .52], FLIGHT = .32;
const arrived = STARTS.map(() => ({ stage: 0, el: null }));
function scrollMails(d) {
  const to = STARTS.map((s) => clamp((d - s) / FLIGHT, 0, 1.4));
  scene.mailTo(to);
}
function paintMail(k, p) {
  const a = arrived[k], was = a.stage, s = p >= 1.35 ? 2 : p >= .97 ? 1 : 0;
  if (s === was) return;
  a.stage = s;
  if (!s) {
    leave(a.el); a.el = null;
    if (!k) [...notifs.children].forEach(leave);   // al volver al inicio se van también los que envió el botón
  } else if (!was) {
    a.el = drop(MAILS[k], s === 2);
    feel('surprised', 700);
  } else {
    turn(a.el, MAILS[k], s === 2);
    if (s === 2) feel('happy', 1300);
  }
}

/* el botón envía uno más, con su propio reloj */
let mailN = STARTS.length;
async function arrive() {
  const m = MAILS[mailN++ % MAILS.length], n = drop(m);
  feel('surprised', 700);
  await wait(1050);
  if (n.classList.contains('out')) return;
  turn(n, m, true);
  feel('happy', 1300);
}
const mail = () => scene.sendMail(arrive);
$('#mailBtn').addEventListener('click', mail);

/* ---------- pantalla 2 · clasificar ---------- */
const CATS = {
  Supermercado: ['shopping-cart', '#0F8586'], Comida: ['fork-knife', '#C77B12'], Transporte: ['car', '#2F7BE0'], Salud: ['first-aid-kit', '#CF4257'],
  Suscripciones: ['repeat', '#9B50C4'], Compras: ['shopping-bag', '#6E5FDB'], Casa: ['house', '#94714F'], Servicios: ['lightning', '#94760B'], Metas: ['target', '#CF3F16'],
};
const MOVES = [
  ['Wong', 142.3, 'DLC*WONG BENAVIDES LIMA', 'bbva', 'Supermercado', 'Hoy 9:38'],
  ['Uber', 18.9, 'PAYU*UBER TRIP', 'bcp', 'Transporte', 'Hoy 8:12'],
  ['Starbucks', 12.5, 'STARBUCKS LARCOMAR', 'scotiabank', 'Comida', 'Ayer 17:40'],
  ['Inkafarma', 34.8, 'INKAFARMA SURCO 0412', 'interbank', 'Salud', 'Ayer 12:05'],
  ['Netflix', 44.9, 'NETFLIX.COM 8665797172', 'bbva', 'Suscripciones', 'Lun 0:00'],
];
const deck = $('#deck'), suggest = $('#suggest'), grid = $('#grid'), hint = $('#classHint'), remember = $('#remember');
let step = 0, busy = false;
$('#prog').innerHTML = MOVES.map(() => '<i></i>').join('');
function drawDeck() {
  deck.innerHTML = MOVES.map(([n, v, raw, bank, , when]) => `<article class="mv"><header><img src="assets/logos/${bank}.webp" alt=""><div><b>${n}</b><span>${when}</span></div></header><strong>${money(v)}</strong><code>${raw}</code></article>`).join('');
  paintStep();
}
function paintStep() {
  const over = step >= MOVES.length;
  [...deck.children].forEach((c, i) => {
    c.classList.toggle('bye', i < step);
    c.style.setProperty('--n', clamp(i - step, 0, 3));
    c.setAttribute('aria-hidden', i !== step);
  });
  $$('#prog i').forEach((c, i) => c.classList.toggle('ok', i < step));
  $('#bolts').textContent = step;
  $('#classBody').hidden = over;
  $('#done').hidden = !over;
  if (over) return;
  const cat = MOVES[step][4], [ic, c] = CATS[cat];
  suggest.innerHTML = `<i class="ic" style="--c:${c}">${ico(ic)}</i>${cat}<span>sugerida</span>`;
  suggest.dataset.cat = cat;
  grid.innerHTML = Object.entries(CATS).filter(([k]) => k !== cat).slice(0, 8).map(([k, [i, col]]) => `<button type="button" data-cat="${k}"><i class="ic" style="--c:${col}">${ico(i)}</i>${k === 'Suscripciones' ? 'Suscrip.' : k === 'Supermercado' ? 'Súper' : k}</button>`).join('');
}
async function classify(cat, el) {
  if (busy || step >= MOVES.length) return;
  busy = true;
  const [name] = MOVES[step], keep = remember.getAttribute('aria-checked') === 'true';
  const focus = el.contains(document.activeElement);
  step++;
  paintStep();
  const left = MOVES.length - step;
  hint.textContent = !left ? 'Listo, todo quedó ordenado' : `${name} va a ${cat}${keep ? ' desde ahora' : ''} · ${left === 1 ? 'queda 1' : 'quedan ' + left}`;
  scene.setMood('celebrate', left ? 1100 : 2600);
  if (!left) scene.twirl();
  if (focus) (left ? suggest : $('#again')).focus({ preventScroll: true });
  await wait(320);
  busy = false;
}
suggest.addEventListener('click', () => classify(suggest.dataset.cat, suggest));
grid.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) classify(b.dataset.cat, b); });
remember.addEventListener('click', () => remember.setAttribute('aria-checked', remember.getAttribute('aria-checked') !== 'true'));
$('#again').addEventListener('click', () => { step = 0; paintStep(); hint.textContent = 'Toca una categoría en el teléfono'; scene.setMood('curious'); suggest.focus({ preventScroll: true }); });
drawDeck();

/* ---------- pantalla 3 · Metas ---------- */
const spend = $('#spend'), days = $('#days');
const PERIODS = [
  { left: 'Te queda hoy', over: 'Te pasaste hoy', plan: 85, base: 0 },
  { left: 'Te queda esta semana', over: 'Te pasaste esta semana', plan: 595, base: 72 },
  { left: 'Te queda en diciembre', over: 'Te pasaste en diciembre', plan: 2635, base: 1805 },
];
const REDS = [5, 12, 18, 19];
let period = 0;
days.innerHTML = Array.from({ length: 28 }, (_, i) => `<i class="${i + 1 > 22 ? 'f' : i + 1 === 22 ? 'now' : REDS.includes(i + 1) ? 'r' : ''}">${i + 1}</i>`).join('');
function goals() {
  const v = +spend.value, p = PERIODS[period], used = p.base + v, left = p.plan - used, today = 85 - v;
  spend.parentElement.style.setProperty('--p', (v / 150) * 100 + '%');
  spend.parentElement.style.setProperty('--k', v / 150);
  $('#spendOut').textContent = 'S/ ' + v;
  $('#goalLbl').textContent = left < 0 ? p.over : p.left;
  $('#goalAmt').textContent = money(Math.abs(left), 0);
  $('#goalSpent').textContent = 'Gastado ' + money(used, 0);
  $('#goalPlan').textContent = 'Plan ' + money(p.plan, 0);
  $('#goalBar').style.transform = `scaleX(${clamp(used / p.plan, 0, 1)})`;
  const m = today < 0 ? 'angry' : today < 22 ? 'worried' : 'calm';
  $('.goal').dataset.m = m;
  $('#goalSay').textContent = { calm: 'Vas bien: hoy cierras en verde.', worried: 'Ojo, ya casi llegas a tu límite de hoy.', angry: `Hoy te pasas. Mañana te tocarían S/ ${Math.max(0, Math.round(85 + today / 9))}.` }[m];
  const now = $('.now', days);
  now.classList.toggle('r', today < 0);
  $('#greenCount').textContent = `${21 - REDS.length + (today >= 0 ? 1 : 0)} de 22`;
  if (shown === 3 && !atEnd) scene.setMood(m === 'calm' && v < 30 ? 'happy' : m);
}
spend.addEventListener('input', goals);
$('#seg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const all = $$('#seg button');
  period = all.indexOf(b);
  all.forEach((x) => x.setAttribute('aria-pressed', x === b));
  goals();
});
goals();

/* ---------- pantalla 4 · Amigos ---------- */
const PEOPLE = [['María', 'Tiene AlTanto', 'Yape', '#E3DAFB', '#53349F'], ['Diego', 'Tiene AlTanto', 'Plin', '#CFE6FF', '#134E8C'], ['Lucía', 'Por WhatsApp', 'Yape', '#FBD8C9', '#8E2E0E']];
const debts = $('#debts'), debtHint = $('#debtHint');
let owed = 180, owedShown = 180, raf = 0;
function drawDebts() {
  debts.innerHTML = PEOPLE.map(([n, s, , c, k]) => `<div class="li"><i class="ic" style="--c:${c};color:${k}">${n.slice(0, 2).toUpperCase()}</i><div><b>${n} · S/ 60</b><span>${s}</span></div><button class="act" type="button" data-s="0" aria-label="Recordar a ${n}">Recordar</button></div>`).join('');
}
function countOwed() {
  cancelAnimationFrame(raf);
  const from = owedShown, t0 = performance.now(), dur = reduced ? 1 : 700;
  const tick = (now) => {
    const x = clamp((now - t0) / dur, 0, 1);
    owedShown = mix(from, owed, 1 - (1 - x) ** 3);
    const [a, b] = owedShown.toFixed(2).split('.');
    $('#owed').innerHTML = `S/ ${a}<small>.${b}</small>`;
    if (x < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
debts.addEventListener('click', async (e) => {
  const b = e.target.closest('.act'); if (!b || b.dataset.s !== '0') return;
  const row = b.closest('.li'), [n, , via] = PEOPLE[[...debts.children].indexOf(row)];
  b.dataset.s = 1; b.textContent = 'Avisado'; b.setAttribute('aria-label', `${n}: avisado`);
  debtHint.textContent = `Le recordamos a ${n}`;
  scene.setMood('curious', 1100);
  await wait(1200);
  if (!row.isConnected) return;
  b.dataset.s = 2; b.textContent = 'Pagado'; b.setAttribute('aria-label', `${n}: pagado`);
  $('span', row).textContent = `Te pagó por ${via}`;
  owed -= 60; countOwed();
  debtHint.textContent = owed ? `${n} te pagó S/ 60` : 'Todos te devolvieron';
  const joy = () => { if (shown === 4) scene.setMood('celebrate', owed ? 1100 : 2600); };
  scene.payCoin(joy);
  if (!owed) $('#debtAgain').hidden = false;
});
$('#debtAgain').addEventListener('click', (e) => { owed = 180; drawDebts(); countOwed(); e.currentTarget.hidden = true; debtHint.textContent = 'Toca «Recordar» en el teléfono'; });
drawDebts();

/* ---------- mirada, inclinación y toque a Tito ---------- */
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
let lastMove = 0;
function aim(x, y, calm) {
  lastMove = performance.now();
  const box = (atEnd ? endStage : stage).getBoundingClientRect();
  scene.lookAt(clamp(((x - box.left) / box.width) * 2 - 1, -1, 1), clamp(((y - box.top) / box.height) * 2 - 1, -1, 1), calm);
}
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') aim(e.clientX, e.clientY, e.target.closest?.('#screen') ? 1 : 0); }, { passive: true });
/* en celular, Tito y el teléfono siguen al dedo, también mientras se desliza */
for (const el of [story, endSec]) {
  for (const n of ['touchstart', 'touchmove']) el.addEventListener(n, (e) => aim(e.touches[0].clientX, e.touches[0].clientY, e.target.closest('#screen') ? .5 : 0), { passive: true });
  for (const n of ['touchend', 'touchcancel']) el.addEventListener(n, () => scene.lookAt(0, 0, 1), { passive: true });
}
setInterval(() => {                                // sin mouse, Tito mira la app o a quien lo visita
  if (document.hidden || performance.now() - lastMove < 2500) return;
  const toPhone = !atEnd && shown > 0 && Math.random() < .6;
  const side = mobile ? .35 : shown === 3 ? .7 : -.7;
  scene.lookAt(toPhone ? side : (Math.random() - .5) * .8, toPhone ? (mobile ? -.7 : 0) : (Math.random() - .5) * .4, 1);
}, 1800);
const buzz = () => { if (!reduced && touch) navigator.vibrate?.(10); };       // Android; Safari no lo tiene
const POKES = ['celebrate', 'surprised', 'happy'];
let pokes = 0;
/* Tito va por delante del teléfono: si el toque cae sobre él, es suyo y no del botón que tapa */
stage.addEventListener('click', (e) => {
  if (!e.detail || e.target.closest('.panel')) return;          // detail 0 = teclado
  const b = stage.getBoundingClientRect();
  if (!scene.hitTito(e.clientX - b.left, e.clientY - b.top)) return;
  e.preventDefault(); e.stopPropagation();
  scene.setMood(POKES[pokes++ % POKES.length], 1300);
  if (pokes % 3 === 0) scene.twirl();
  buzz();
}, true);
if (fine) stage.addEventListener('pointermove', (e) => {
  if (e.target.closest('.panel :is(button,a,input)')) return;
  const b = stage.getBoundingClientRect();
  stage.style.cursor = scene.hitTito(e.clientX - b.left, e.clientY - b.top) ? 'pointer' : '';
}, { passive: true });

/* ---------- cierre: el mismo lienzo se muda al final ---------- */
function endPose() {
  const w = endStage.clientWidth, h = endStage.clientHeight;
  if (mobile) {
    const row = $('.end-copy .row-btn'), lead = $('.end-copy .lead'), top = lead.offsetTop + lead.offsetHeight, foot = row.offsetTop - 22;
    return { w, h, tito: { x: w / 2, y: foot, h: clamp(foot - top - 58, 150, w * .86), ry: 0, z: 0 } };
  }
  return { w, h, tito: { x: w * .79, y: h * .94, h: Math.min(h * .72, w * .4), ry: -.16, z: 0 } };
}
function endGlow({ x, y, h }) {
  endStage.style.setProperty('--ex', x + 'px'); endStage.style.setProperty('--ey', y - h * .47 + 'px'); endStage.style.setProperty('--ed', h * 1.42 + 'px');
}
/* al final, Tito se resalta solo la primera vez que llegas y hasta que lo tocas */
let calling = true, met = false;
function toEnd(on) {
  if (on === atEnd) return;
  atEnd = on;
  if (!on && met) calling = false;
  scene.call(on && calling);
  (on ? endStage : stage).append(poster, canvas);
  veil();
  if (on) {
    const p = endPose();
    endGlow(p.tito);
    scene.resize(p.w, p.h); scene.snap(); scene.setPose(null, p.tito); scene.step(.001); scene.setMood('wave'); scene.rainCoins(9);
  } else {
    scene.resize(W, H); scene.snap();
    active = shown = -1;
    onScroll(true);
    scene.step(.001);                                           // cambiar de tamaño borra el lienzo: se pinta antes de que se vea
  }
}
endSec.addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  calling = false; scene.call(false);
  buzz();
  scene.setMood('celebrate', 1300); scene.rainCoins(8);
});
let seeStory = true, seeEnd = false;
const io = new IntersectionObserver((es) => {
  es.forEach((e) => { if (e.target === story) seeStory = e.isIntersecting; else seeEnd = e.isIntersecting; });
  if (seeEnd !== seeStory) toEnd(seeEnd);
  scene.run(seeStory || seeEnd);
}, { rootMargin: '25% 0px' });                                 // un poco antes de que se vean
io.observe(story); io.observe(endSec);

/* ---------- bancos: monedas con física ---------- */
(function pit() {
  const box = $('#pit'), names = ['bcp', 'bbva', 'interbank', 'yape', 'plin', 'scotiabank', 'pichincha', 'falabella', 'efectiva', 'compartamos'];
  const make = (n) => { const c = document.createElement('i'), i = new Image(); c.className = 'coin'; i.src = `assets/logos/${n}.webp`; i.alt = ''; i.draggable = false; c.append(i); box.append(c); return c; };
  if (reduced) { box.classList.add('still'); names.forEach(make); return; }
  let bw = 0, bh = 0, on = false, balls = [], awake = 0;
  const mouse = { x: -999, y: -999, vx: 0, vy: 0 };
  const size = () => {
    bw = box.clientWidth; bh = box.clientHeight;
    const count = bw < 600 ? 14 : 20, R = Math.sqrt((bw * bh * .36) / (count * Math.PI));
    if (balls.length !== count) {
      box.textContent = '';
      balls = Array.from({ length: count }, (_, i) => ({ el: make(names[i % names.length]), k: .74 + ((i * 37) % 50) / 100, x: bw * ((i * .618) % 1), y: -120 - i * 74, vx: 0, vy: 0, a: 0, va: 0 }));
    }
    balls.forEach((b) => { b.r = Math.min(R * b.k, 92); b.el.style.width = b.el.style.height = b.r * 2 + 'px'; });
    wake();
  };
  let before = 0, owe = 0;
  const wake = () => { awake = 240; if (on && !box.busy) { box.busy = true; before = 0; requestAnimationFrame(tick); } };
  /* la física avanza a 60 pasos por segundo, vaya como vaya la pantalla: ni a cámara lenta ni al doble */
  function tick(ms) {
    if (!on || awake <= 0) { box.busy = false; return; }
    requestAnimationFrame(tick);
    owe = Math.min(owe + (before ? (ms - before) * .06 : 1), 3);
    before = ms;
    if (owe < .9) return;
    while (owe >= .9) { advance(); owe -= 1; }
    for (const b of balls) b.el.style.transform = `translate(${b.x - b.r}px,${b.y - b.r}px) rotate(${b.a}rad)`;
  }
  function advance() {
    let energy = 0;
    for (let s = 0; s < 2; s++) {
      for (const b of balls) {
        b.vy += .42; b.x += b.vx * .5; b.y += b.vy * .5;
        const dx = b.x - mouse.x, dy = b.y - mouse.y, d = Math.hypot(dx, dy) || 1, reach = b.r + 26;
        if (d < reach) { b.vx += (dx / d) * 1.5 + mouse.vx * .1; b.vy += (dy / d) * 1.5 + mouse.vy * .1; }
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .45; }
        if (b.x > bw - b.r) { b.x = bw - b.r; b.vx = -Math.abs(b.vx) * .45; }
        if (b.y > bh - b.r - 6) { b.y = bh - b.r - 6; b.vy *= -.38; b.vx *= .97; b.va = b.vx / b.r; }
      }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, m = a.r + b.r;
        if (d >= m) continue;
        const nx = dx / d, ny = dy / d, p = (m - d) * .5, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        if (v < 0) { const q = v * .68; a.vx += nx * q; a.vy += ny * q; b.vx -= nx * q; b.vy -= ny * q; }
      }
    }
    for (const b of balls) {
      b.vx = clamp(b.vx * .992, -26, 26); b.vy = clamp(b.vy * .996, -30, 30); b.va *= .97; b.a += b.va;
      energy += Math.abs(b.vx) + Math.abs(b.vy);
    }
    mouse.vx *= .8; mouse.vy *= .8;
    awake = energy > balls.length * .9 ? 90 : awake - 1;
  }
  box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; mouse.vx = clamp(x - mouse.x, -20, 20); mouse.vy = clamp(y - mouse.y, -20, 20); mouse.x = x; mouse.y = y; wake(); });
  const off = () => { mouse.x = mouse.y = -999; };
  box.addEventListener('pointerleave', off); box.addEventListener('pointercancel', off);
  box.addEventListener('pointerdown', (e) => {
    const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    balls.forEach((b) => { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 260); b.vx += (dx / d) * f * 16; b.vy += (dy / d) * f * 10 - f * 16; });
    if (e.pointerType !== 'mouse') setTimeout(off, 60);
    wake();
  });
  new ResizeObserver(size).observe(box);
  new IntersectionObserver(([e]) => { on = e.isIntersecting; box.classList.toggle('near', on); wake(); }, { threshold: .15 }).observe(box);
})();

/* ---------- privacidad: tu correo contra lo que ve AlTanto ---------- */
(function inbox() {
  const rows = [
    ['A', '#7A6BE0', 'Aerolínea', 'Tu check-in ya está abierto'],
    ['bbva', '', 'BBVA', 'Consumo con tu tarjeta de débito', 'S/ 142.30'],
    ['M', '#CF4257', 'Mamá', 'Fotos del almuerzo del domingo'],
    ['yape', '', 'Yape', 'Te yapearon', 'S/ 60.00'],
    ['T', '#0F8586', 'Trabajo', 'Acta de la reunión de equipo'],
    ['interbank', '', 'Interbank', 'Compra en Inkafarma', 'S/ 34.80'],
    ['C', '#94714F', 'Clínica', 'Resultados de tus exámenes'],
  ];
  const list = $('#inbox'), seg = $('#inboxSeg');
  list.innerHTML = rows.map(([k, c, a, b, v]) => `<li class="${v ? 'bk' : ''}">${v ? `<img src="assets/logos/${k}.webp" alt="">` : `<i style="--c:${c}">${k}</i>`}<div><b>${a}</b><span>${b}</span></div>${v ? `<em>${v}</em>` : ''}</li>`).join('');
  const show = (seen) => {
    list.classList.toggle('seen', seen);
    $$('li:not(.bk)', list).forEach((li) => li.setAttribute('aria-hidden', seen));
    $$('button', seg).forEach((b, i) => b.setAttribute('aria-pressed', !!i === seen));
  };
  let touched = false;
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { touched = true; show(b === seg.lastElementChild); } });
  const once = new IntersectionObserver(([e]) => { if (e.isIntersecting) { once.disconnect(); setTimeout(() => touched || show(true), 1100); } }, { threshold: .6 });
  once.observe(list);
})();

/* ---------- planes: el plan lo elige el CSS (:has); aquí solo baja el papel, tanto como creció ---------- */
const nearIo = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('near', e.isIntersecting)));
nearIo.observe($('#planes')); nearIo.observe($('#resenas'));
(function printer() {
  const paper = $('#ticket');
  let h = 0;
  new ResizeObserver(() => { h = paper.offsetHeight; }).observe(paper);
  $('#planPick').addEventListener('change', () => {
    buzz();
    if (reduced) return;
    const feed = Math.max(paper.offsetHeight - h, 44);
    paper.animate([{ transform: `translateY(${-feed}px)` }, { transform: 'none' }], { duration: clamp(feed * 1.6, 280, 620), easing: 'cubic-bezier(.22,.8,.2,1)' });
  });
})();

/* ---------- reseñas ---------- */
(function voices() {
  const real = REVIEWS.filter((v) => !v.ejemplo), list = real.length ? real : REVIEWS;
  const tag = (name, text) => { const e = document.createElement(name); e.textContent = text; return e; };   // siempre como texto: lo escribe la gente
  $('#voices').append(...list.map((v) => {
    const li = document.createElement('li'), fig = document.createElement('figure'), quote = document.createElement('blockquote'), stars = document.createElement('span'), by = document.createElement('figcaption');
    stars.className = 'stars';
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${v.estrellas} de 5 estrellas`);
    stars.innerHTML = [1, 2, 3, 4, 5].map((n) => `<svg${n > v.estrellas ? ' class="no"' : ''}><use href="#star"/></svg>`).join('');
    quote.append(stars, tag('p', v.texto));
    by.append(tag('b', v.nombre), ` ${v.lugar || ''} `);
    if (v.ejemplo || v.de) by.append(tag('em', v.ejemplo ? 'Ejemplo' : v.de));
    fig.append(quote, by); li.append(fig);
    return li;
  }));
  if (real.length) {
    $('#resenasT').textContent = 'Lo que dicen quienes ya la usan.';
    $('#voicesLead').textContent = 'Las publicamos con las estrellas que nos pusieron.';
  }
})();
(function rate() {
  const ASK = ['¿Qué salió mal?', '¿Qué fue lo que más te molestó?', '¿Qué le falta?', '¿Qué la haría de cinco?', '¿Qué es lo que más te sirve?'];
  const form = $('#rate'), row = $('#rateRow'), more = $('#rateMore'), msg = $('#rateMsg'), copy = $('#rateCopy'), send = $('#rateSend'), stars = $$('input', row);
  if (REVIEW_TO.envio) { $('#rateSendT').textContent = 'Enviar reseña'; msg.textContent = 'La leemos antes de publicarla.'; }
  const paint = () => {
    const n = stars.findIndex((s) => s.checked) + 1;
    more.hidden = !n;
    if (!n) return;
    form.style.setProperty('--s', n);
    $('#rateAsk').textContent = ASK[n - 1];
  };
  paint();
  row.addEventListener('change', () => { buzz(); paint(); });

  /* también se puede pasar el pulgar por encima; un toque simple lo resuelve el botón nativo */
  let x0 = null, y0 = 0;
  row.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  row.addEventListener('pointermove', (e) => {
    if (x0 === null || Math.abs(e.clientX - x0) < Math.max(8, Math.abs(e.clientY - y0) * 1.5)) return;   // en diagonal, es scroll
    const r = row.getBoundingClientRect(), star = stars[clamp(Math.floor((e.clientX - r.left) / r.width * 5), 0, 4)];
    if (star.checked) return;
    star.checked = true;
    buzz(); paint();
  });
  ['pointerup', 'pointercancel'].forEach((n) => addEventListener(n, () => { x0 = null; }));

  const data = () => {
    const d = new FormData(form);
    return { estrellas: +d.get('estrellas'), comentario: d.get('comentario').trim(), nombre: d.get('nombre').trim(), publicar: d.has('publicar') };
  };
  const letter = () => {
    const d = data();
    return [`${d.estrellas} de 5 estrellas`, '', d.comentario, '', `Nombre: ${d.nombre || '(sin nombre)'}`, `Pueden mostrarla en la página: ${d.publicar ? 'sí' : 'no'}`].join('\r\n');
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!REVIEW_TO.envio) {
      location.href = `mailto:${REVIEW_TO.correo}?subject=${encodeURIComponent('Reseña de AlTanto')}&body=${encodeURIComponent(letter())}`;
      msg.textContent = 'El mensaje va escrito en tu correo: solo falta que lo envíes.';
      copy.hidden = false;
      return;
    }
    send.disabled = true;
    msg.textContent = 'Enviando…';
    try {
      const res = await fetch(REVIEW_TO.envio, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data()) });
      if (!res.ok) throw new Error(res.status);
      msg.textContent = 'Gracias, ya nos llegó. La leemos antes de publicarla.';
      $('#rateText').value = '';
    } catch {
      msg.textContent = `No pudimos enviarla. Cópiala y mándala a ${REVIEW_TO.correo}.`;
      copy.hidden = false;
    }
    send.disabled = false;
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(letter());
      msg.textContent = `Copiado. Pégalo en un correo para ${REVIEW_TO.correo}`;
    } catch { msg.textContent = `Escríbenos a ${REVIEW_TO.correo}`; }
  });

  $('#rateText').addEventListener('input', (e) => e.target.setCustomValidity(e.target.value.trim() ? '' : 'Cuéntanos algo, aunque sea corto.'));

  $$('[data-review]').forEach((a) => {
    const url = STORES[a.dataset.review];
    if (!url) return;
    a.href = url + (a.dataset.review === 'ios' ? (url.includes('?') ? '&' : '?') + 'action=write-review' : '');
    a.hidden = $('#rateStores').hidden = false;
  });
})();

/* ---------- arranque ---------- */
function relayout() {
  /* al girar el celular la historia cambia de alto: se vuelve al mismo punto, no a otra sección */
  const h0 = H, at = h0 ? (scrollY - spot.story) / h0 : 0, inside = h0 && at > 0 && scrollY < spot.story + spot.storyH - h0;
  layout();
  measure();
  if (inside && Math.abs(H - h0) > h0 * .2) scrollTo({ top: spot.story + at * H, behavior: 'instant' });
  if (atEnd) { const p = endPose(); endGlow(p.tito); scene.resize(p.w, p.h); scene.setPose(null, p.tito); }
  else scene.resize(W, H);
  onScroll(true);
  veil();
}
/* los enlaces #seccion se resuelven cuando los capítulos ya tienen su sitio */
let userMoved = false;
['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach((n) => addEventListener(n, () => { userMoved = true; }, { once: true, passive: true }));
function toHash() {
  const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (el && !userMoved) el.scrollIntoView({ behavior: 'instant' });
}
/* mientras baja el 3D se ve la versión ligera, en las mismas posiciones y con las mismas reacciones */
const flat2d = createFlat({ screen, shell: $('#shell'), poster, veil: $('#flatVeil'), reduced, onMail: paintMail });
scene = flat2d;
stage.classList.add('flat'); screen.classList.add('show');
live = PAL[isDark() ? 'dark' : 'light']; night = isDark() ? 1 : 0;
readColors(); paintTheme(); relayout(); toHash();
scene.snap(); scene.step(.001); scene.run(true);
addEventListener('scroll', () => onScroll(), { passive: true });
new ResizeObserver(relayout).observe(stage);
new ResizeObserver(() => { measure(); tone(); }).observe(document.body);
addEventListener('resize', () => { spot.vh = innerHeight; }, { passive: true });
document.fonts?.ready.then(() => { relayout(); toHash(); });

/* Con ?debug, un panel dice en pantalla si va en 3D o en 2D y por qué: para revisarlo en un celular sin cables. */
const DEBUG = new URLSearchParams(location.search).has('debug'), diary = [];
let hud = null;
function note(msg) {
  diary.push(`${(performance.now() / 1000).toFixed(1)}s ${msg}`);
  root.dataset.last3d = msg;
  if (!DEBUG) return;
  if (!hud) {
    hud = document.createElement('pre');
    hud.className = 'hud';
    document.body.append(hud);
    addEventListener('error', (e) => note('error: ' + e.message));
    addEventListener('unhandledrejection', (e) => note('promesa: ' + e.reason));
    document.addEventListener('visibilitychange', () => note(document.hidden ? 'oculta' : 'visible'));
    setInterval(paintHud, 1000);
  }
  paintHud();
}
function paintHud() {
  hud.textContent = [`${VER || 'sin versión'} · ${scene.flat ? '2D' : '3D'} · fallos ${fails}/${LIMIT}`,
    scene.flat ? '' : `nitidez ${scene.quality} · ${scene.pace.toFixed(0)} ms · ${canvas.width}×${canvas.height}`, ...diary.slice(-8)].filter(Boolean).join('\n');
}

/* El 3D entra cuando está listo y, si se cae, se levanta solo. iOS quita la memoria gráfica al cambiar de app:
   primero se espera a que la devuelva; si no llega en 4 s, se estrena otro lienzo.
   Tras 3 fallos seguidos sigue en 2D y lo intenta una vez por minuto, o en cuanto vuelve la red: nunca se rinde del todo. */
const LIMIT = 3;
let turn3d = 0, fails = 0, flaps = 0, since3d = 0, kept = null, backTimer = 0, steady = 0;
const whenVisible = () => new Promise((ok) => {
  if (!document.hidden) { ok(); return; }
  const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); } };
  document.addEventListener('visibilitychange', f);
});
async function boot() {
  const mine = ++turn3d;
  let s = null;
  note('arranque');
  try {
    const { createScene } = await import(`./scene.js${VER}${fails ? (VER ? '&' : '?') + 'r=' + fails : ''}`);
    await whenVisible();                                        // en segundo plano, iOS no da memoria gráfica
    if (mine !== turn3d) return;
    s = await createScene({
      canvas, reduced, motion: { MOODS, SWAY }, version: VER, onMail: paintMail, onLost, onBack,
      onSlow: () => { ++turn3d; drop3d('demasiado lento'); goFlat(true); },
      onScreen(css) { screen.classList.toggle('show', !!css); if (css) screen.style.transform = css; },
    });
    if (mine !== turn3d) { s.dispose(); return; }
    kept = s;
    adopt(s);
    note('3D listo');
  } catch (err) {
    if (s && s !== kept) s.dispose();
    if (mine === turn3d) retry(err);
  }
}
function adopt(s) {
  flat2d.hide();
  scene = s;
  stage.classList.remove('flat'); endStage.classList.remove('flat');
  poster.style.visibility = '';
  take();
  root.classList.add('ready');
  since3d = performance.now();
  clearTimeout(steady);
  steady = setTimeout(() => { fails = 0; }, 15000);
  if (DEBUG) window.__scene = scene;
}
/* la escena que entra toma el lugar exacto de la que sale */
function take() {
  relayout(); scene.snap(); scene.dropMail();
  const i = active; active = -1; enter(Math.max(0, i)); veil();
  if (atEnd) scene.setMood('wave');
  scene.call(atEnd && calling);
  scene.step(.016);
  scene.run(seeStory || seeEnd);
}
function goFlat(all) {
  if (!scene.flat) scene.run(false);
  root.classList.remove('ready');
  stage.classList.add('flat'); endStage.classList.add('flat'); screen.classList.add('show');
  scene = flat2d;
  scene.show(all);
  take();
}
function drop3d(why) { clearTimeout(backTimer); clearTimeout(steady); kept?.dispose(); kept = null; note(why); }
async function onLost() {
  clearTimeout(steady);
  flaps = performance.now() - since3d < 15000 ? flaps + 1 : 0;
  goFlat();
  note('el equipo quitó la memoria gráfica');
  const mine = turn3d;
  await whenVisible();
  clearTimeout(backTimer);
  const giveUp = () => { if (mine === turn3d && scene.flat) retry(new Error('la memoria gráfica no volvió')); };
  /* si ya volvió y solo está calentando, se le da más tiempo */
  backTimer = setTimeout(() => { if (kept && !kept.gl.isContextLost()) backTimer = setTimeout(giveUp, 6500); else giveUp(); }, 4000);
}
function onBack() {
  if (!kept || !scene.flat) return;
  clearTimeout(backTimer);
  if (flaps > LIMIT) { flaps = 0; fails = LIMIT; retry(new Error('el 3D no se sostiene')); return; }
  try { adopt(kept); note('memoria gráfica recuperada'); } catch (e) { retry(e); }
}
function retry(err) {
  drop3d(`${err.name}: ${err.message}`);
  console.warn('AlTanto: sin 3D por ahora.', err);
  const mine = ++turn3d, last = ++fails > LIMIT;
  goFlat(last);
  if (last) note('2D por ahora');
  const old = canvas;
  canvas = old.cloneNode(false);                                // un lienzo que perdió su memoria no sirve para empezar de nuevo
  old.replaceWith(canvas);
  old.width = old.height = 0;
  const go = () => { if (mine === turn3d) boot(); };
  setTimeout(go, last ? 60000 : 800 * 2 ** (fails - 1));
  if (last) addEventListener('online', go, { once: true });
}
boot();
