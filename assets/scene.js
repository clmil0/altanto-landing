/* Escena 3D: Tito, el iPhone, los sobres y las monedas.
   El lienzo va encima del HTML. La «Pantalla» del modelo pinta transparente y deja ver
   (y tocar) la app en HTML que hay debajo, pero Tito sí puede taparla. */
import * as T from './vendor/three.js';

const V = 10;                                   // alto visible en unidades, en z = 0
const FOV = 24;
const DIST = V / 2 / Math.tan((FOV / 2) * Math.PI / 180);
const PHONE_H = 4.045, TITO_H = 3.72;
const SCREEN = { w: 1.8, h: 1.8 * 844 / 390, z: .1135 };
const TAU = Math.PI * 2;

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rand = (a, b) => a + Math.random() * (b - a);

/* alzar = ángulo de las aletas; boca, párpado (0 abierto · 1 caído), ceño (+ molesto · − preocupado) */
const MOODS = {
  calm:      { l: .16, r: .16, mouth: .05 },
  wave:      { l: .25, r: 2.2, mouth: .6, wave: 1, lean: .06 },
  happy:     { l: .75, r: .75, mouth: .55 },
  celebrate: { l: 2.35, r: 2.35, mouth: .75, smile: 1, hop: 1, flap: 1 },
  surprised: { l: 1.1, r: 1.1, mouth: .8, stretch: .035 },
  curious:   { l: .2, r: .95, mouth: .12, lean: -.13 },
  worried:   { l: .35, r: 1.15, mouth: .16, lid: .35, frown: -.34, lean: .07, drop: 1 },
  angry:     { l: .5, r: .5, mouth: .02, lid: .62, frown: .42, shake: 1 },
};

export async function createScene({ canvas, base = 'assets/', reduced = false, onScreen }) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, 4, 60);
  camera.position.z = DIST;

  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .42;
  pm.dispose();
  const key = new T.DirectionalLight(0xfffaf4, 1.8);
  key.position.set(-5, 8, 9);
  const rim = new T.DirectionalLight(0xffffff, 1.6);
  rim.position.set(6, 4, -7);
  scene.add(key, rim, new T.HemisphereLight(0xffffff, 0xffd9c2, .5));

  const loader = new T.TextureLoader();
  const tex = (url) => new Promise((ok) => loader.load(base + url, (t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => ok(null)));
  const [gltf, badge, ...logos] = await Promise.all([
    new T.GLTFLoader().loadAsync(base + '3d/altanto.glb'),
    tex('icon-192.png'),
    ...['bcp', 'bbva', 'interbank', 'yape', 'plin', 'scotiabank'].map((n) => tex(`logos/${n}.webp`)),
  ]);
  const parts = {};
  gltf.scene.traverse((o) => { parts[o.name] ??= o; });
  const N = (name) => parts[name];

  for (const n of ['TitoTorso', 'TitoPluma0', 'TitoAletaMallaI']) {   // azul más profundo, menos reflejo
    const m = N(n).material;
    m.roughness = .56; m.envMapIntensity = .5;
  }

  const lidMat = N('TitoParpadoMallaI').material.clone();
  lidMat.roughness = 1; lidMat.envMapIntensity = .7;
  for (const n of ['TitoParpadoMallaI', 'TitoParpadoMallaD']) { N(n).material = lidMat; N(n).scale.multiplyScalar(.9); }

  /* sombra de contacto */
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const g2 = sc.getContext('2d');
  const gr = g2.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(30,12,4,.55)'); gr.addColorStop(.55, 'rgba(30,12,4,.2)'); gr.addColorStop(1, 'rgba(30,12,4,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
  const shadowTex = new T.CanvasTexture(sc);

  /* ---------- iPhone ---------- */
  const phone = new T.Group();
  const phoneModel = N('iPhone');
  phone.add(phoneModel);
  const pane = N('Pantalla');
  pane.material = new T.MeshBasicMaterial({ color: 0, opacity: 0, blending: T.NoBlending });
  if (badge) {
    const b = new T.Mesh(new T.CircleGeometry(.34, 48), new T.MeshStandardMaterial({ map: badge, roughness: .4 }));
    b.rotation.y = Math.PI;
    b.position.set(0, -.1, -.1165);
    phoneModel.add(b);
  }
  scene.add(phone);

  /* ---------- Tito ---------- */
  const tito = new T.Group();
  const titoModel = N('Tito');
  tito.add(titoModel);
  const shadow = new T.Mesh(new T.PlaneGeometry(3.5, 1.15), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.position.set(0, .03, .1);
  shadow.renderOrder = -1;
  tito.add(shadow);
  scene.add(tito);
  const P = {
    body: N('TitoCuerpo'), l: N('TitoAletaI'), r: N('TitoAletaD'), jaw: N('TitoMandibula'), tuft: N('TitoMechon'),
    eyes: [N('TitoOjoI'), N('TitoOjoD')], lids: [N('TitoParpadoI'), N('TitoParpadoD')], smiles: [N('TitoFelizI'), N('TitoFelizD')],
    feet: [N('TitoPataI'), N('TitoPataD')],
  };
  const home = new Map([...P.eyes, ...P.lids].map((o) => [o, { p: o.position.clone(), q: o.quaternion.clone() }]));
  const lidEuler = P.lids.map((o) => o.rotation.clone());

  /* velo: funde el pie del teléfono con el color de la sección, por detrás de Tito y de los controles */
  const vc = document.createElement('canvas');
  vc.width = 4; vc.height = 128;
  const v2 = vc.getContext('2d'), vg = v2.createLinearGradient(0, 0, 0, 128);
  vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(.5, 'rgba(255,255,255,.92)'); vg.addColorStop(.62, '#fff'); vg.addColorStop(1, '#fff');
  v2.fillStyle = vg; v2.fillRect(0, 0, 4, 128);
  const veil = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(vc), transparent: true, opacity: 0, depthWrite: false }));
  veil.position.z = .6;
  veil.visible = false;
  scene.add(veil);
  const fog = { top: 0, on: false };

  /* ---------- piscinas de objetos ---------- */
  const pool = (name, n, dress) => Array.from({ length: n }, (_, i) => {
    const m = N(name).clone(true);
    m.position.set(0, 0, 0);
    m.visible = false;
    dress?.(m, i);
    scene.add(m);
    return { m, on: false };
  });
  const envelopes = pool('Sobre', 9, (m, i) => {
    const t = logos[i % logos.length];
    if (!t) return;
    const d = new T.Mesh(new T.CircleGeometry(.155, 32), new T.MeshStandardMaterial({ map: t, roughness: .5 }));
    d.position.z = .1025;
    m.add(d);
  });
  const coins = pool('Moneda', 16);
  const stars = pool('Estrella', 12);
  const drop = N('Gota').clone(true);
  drop.position.set(0, 0, 0);
  drop.visible = false;
  tito.add(drop);

  /* ---------- estado ---------- */
  let W = 1, H = 1, u = 1, time = 0, last = 0, running = false, visible = true;
  let mood = 'wave', moodBack = null, moodUntil = 0, blinkAt = 2, hop = 0, spin = 0, spinTo = 0;
  const cur = { l: .2, r: .2, mouth: 0, lid: 0, frown: 0, lean: 0, stretch: 0, smile: 0, yaw: 0, pitch: 0, tiltX: 0, tiltY: 0 };
  const look = { x: 0, y: 0, tx: 0, ty: 0, calm: 0 };
  const pose = { phone: null, tito: null };
  const live = { phone: null, tito: null };
  const wx = (x) => (x - W / 2) * u, wy = (y) => (H / 2 - y) * u;

  function resize(w, h) {
    W = w; H = h; u = V / H;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* pantalla HTML → matrix3d con la misma cámara */
  const m1 = new T.Matrix4(), mS = new T.Matrix4(), mV = new T.Matrix4(), v3 = new T.Vector3(), n3 = new T.Vector3();
  mS.set(SCREEN.w / 390, 0, 0, -SCREEN.w / 2, 0, -SCREEN.h / 844, 0, SCREEN.h / 2, 0, 0, 1, SCREEN.z, 0, 0, 0, 1);
  let lastCss = '';
  function syncScreen() {
    if (!onScreen) return;
    phoneModel.updateWorldMatrix(true, false);
    n3.set(0, 0, 1).transformDirection(phoneModel.matrixWorld);
    v3.setFromMatrixPosition(phoneModel.matrixWorld);
    const facing = n3.dot(camera.position.clone().sub(v3).normalize()) > .02 && phone.visible;
    mV.set(W / 2, 0, 0, W / 2, 0, -H / 2, 0, H / 2, 0, 0, 1, 0, 0, 0, 0, 1);
    m1.copy(mV).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(phoneModel.matrixWorld).multiply(mS);
    const css = facing ? `matrix3d(${m1.elements.map((e) => +e.toFixed(6)).join(',')})` : '';
    if (css !== lastCss) { lastCss = css; onScreen(css); }
  }

  /* ---------- gestos ---------- */
  function setMood(name, ms) {
    if (!MOODS[name]) return;
    if (ms) { moodBack = moodBack ?? mood; moodUntil = time + ms / 1000; }
    else { moodBack = null; moodUntil = 0; }
    if (name === 'celebrate' && !reduced) { hop = 1; burst(); }
    if (name === 'surprised' && !reduced) hop = Math.max(hop, .5);
    mood = name;
  }
  function burst() {
    if (!live.tito) return;
    const s = live.tito.s;
    stars.forEach((o, i) => {
      const a = (i / stars.length) * TAU + rand(-.2, .2);
      Object.assign(o, {
        on: true, t: 0, life: rand(.8, 1.25), x: tito.position.x, y: tito.position.y + 2.1 * s, z: tito.position.z + .3,
        vx: Math.cos(a) * rand(3, 5.2) * s, vy: (Math.sin(a) * 3.6 + 2) * s, s: rand(.35, .8) * s, w: rand(-4, 4),
      });
    });
  }
  function sendMail(done) {
    const o = envelopes.find((e) => !e.on);
    if (!o || reduced || !live.phone) { done?.(); return; }
    const narrow = W < 900, side = narrow && Math.random() < .5 ? -1 : 1;   // en escritorio, el texto está a la izquierda
    Object.assign(o, {
      on: true, t: 0, life: rand(1.25, 1.6), done, spin: rand(-1.6, 1.6),
      a: narrow ? [side * (W * u * .5 + .8), rand(-2.4, -.6), 2.4] : [W * u * .5 + 1.2, rand(.6, 3.6), rand(.8, 2.4)],
      c: narrow ? [side * W * u * .34, rand(-.6, .4), 3] : [phone.position.x + rand(1.2, 2.6), rand(2.4, 3.8), 3.2],
    });
  }
  /* al salir del capítulo, los sobres en vuelo se esfuman */
  function dropMail() {
    for (const o of envelopes) if (o.on) { o.on = false; o.m.visible = false; o.done = null; }
  }
  function payCoin(done) {
    const o = coins.find((e) => !e.on);
    if (!o || reduced || !live.phone || !live.tito) { done?.(); return; }
    Object.assign(o, { on: true, mode: 'pay', t: 0, life: .95, done, s: .5 * live.phone.s });
  }
  function rainCoins(n = 10) {
    if (reduced) return;
    coins.filter((c) => !c.on).slice(0, n).forEach((o) => {
      const s = live.tito ? live.tito.s : .6;
      Object.assign(o, {
        on: true, mode: 'fall', t: -rand(0, .5), life: 3.4, bounced: 0, s: rand(.42, .7) * s * 1.2,
        x: tito.position.x + rand(-.5, .5) * s, y: tito.position.y + 2.2 * s, z: -1.5 * s, vx: rand(-2.6, 2.6) * s, vy: rand(5.2, 7) * Math.sqrt(s), vz: rand(1.2, 2.6) * s, r: rand(0, TAU), w: rand(3, 8),
      });
    });
  }

  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function hitTito(x, y) {
    if (!tito.visible) return false;
    ray.setFromCamera(ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    return ray.intersectObject(titoModel, true).length > 0;
  }

  /* ---------- cuadro ---------- */
  function place(dt) {
    const p = pose.phone, t = pose.tito;
    const k = reduced ? 1e3 : 9;
    if (p) {
      const s = (p.h * u) / PHONE_H;
      const L = live.phone ??= { x: wx(p.x), y: wy(p.y), z: p.z || 0, rx: p.rx, ry: p.ry, rz: p.rz, s };
      L.x = damp(L.x, wx(p.x), k, dt); L.y = damp(L.y, wy(p.y), k, dt); L.z = damp(L.z, p.z || 0, k, dt);
      L.rx = damp(L.rx, p.rx, k, dt); L.ry = damp(L.ry, p.ry, k, dt); L.rz = damp(L.rz, p.rz, k, dt); L.s = damp(L.s, s, k, dt);
      const float = reduced ? 0 : Math.sin(time * 1.1) * .035;
      phone.position.set(L.x, L.y + float, L.z);
      phone.rotation.set(L.rx + cur.tiltX, L.ry + cur.tiltY, L.rz);
      phone.scale.setScalar(L.s);
    }
    phone.visible = !!p;
    if (t) {
      const near = 1 - (t.z || 0) / DIST, s = (t.h * u * near) / TITO_H, X = wx(t.x) * near, Y = wy(t.y) * near;
      const L = live.tito ??= { x: X, y: Y, z: t.z || 0, ry: t.ry, s };
      L.x = damp(L.x, X, k, dt); L.y = damp(L.y, Y, k * 1.5, dt); L.z = damp(L.z, t.z || 0, k, dt);
      L.ry = damp(L.ry, t.ry, k, dt); L.s = damp(L.s, s, k, dt);
      tito.position.set(L.x, L.y, L.z);
      tito.scale.setScalar(L.s);
    }
    tito.visible = !!t;
  }

  function animateTito(dt) {
    if (moodUntil && time > moodUntil) { mood = moodBack || 'calm'; moodBack = null; moodUntil = 0; }
    const m = MOODS[mood], k = reduced ? 1e3 : 10;
    const osc = reduced ? 0 : 1;
    const wave = m.wave ? Math.sin(time * 9) * .28 * osc : 0;
    const flap = m.flap ? Math.sin(time * 16) * .22 * osc : 0;
    cur.l = damp(cur.l, m.l + flap, k * 1.4, dt);
    cur.r = damp(cur.r, m.r + wave + flap, k * 1.4, dt);
    cur.mouth = damp(cur.mouth, m.mouth, k * 1.3, dt);
    cur.lid = damp(cur.lid, m.lid || 0, k, dt);
    cur.frown = damp(cur.frown, m.frown || 0, k, dt);
    cur.lean = damp(cur.lean, m.lean || 0, k * .7, dt);
    cur.stretch = damp(cur.stretch, m.stretch || 0, k, dt);
    cur.smile = m.smile ? 1 : 0;

    look.x = damp(look.x, look.tx, 6, dt); look.y = damp(look.y, look.ty, 6, dt);
    if (live.tito) {
      cur.yaw = damp(cur.yaw, live.tito.ry + clamp(look.x - live.tito.x * .22, -1, 1) * .42, 6, dt);
      cur.pitch = damp(cur.pitch, clamp(-look.y, -1, 1) * .13, 6, dt);
    }

    const breathe = Math.sin(time * 2.1) * .012 * osc;
    hop = Math.max(0, hop - dt * 1.55);
    const jump = hop > 0 ? Math.abs(Math.sin((1 - hop) * Math.PI * 2)) * .55 * hop : 0;
    if (spinTo) { spin = damp(spin, spinTo, 5, dt); if (spinTo - spin < .02) spin = spinTo = 0; }
    const shake = m.shake ? Math.sin(time * 26) * .012 * osc : 0;
    titoModel.position.y = jump;
    titoModel.rotation.set(0, cur.yaw + spin, 0);
    P.body.rotation.set(cur.pitch, 0, -cur.lean + shake + Math.sin(time * 1.3) * .012 * osc);
    const sq = cur.stretch + breathe + jump * .06;
    P.body.scale.set(1 - sq * .5, 1 + sq, 1 - sq * .5);
    P.l.rotation.set(-.12 * cur.l, 0, -cur.l);
    P.r.rotation.set(-.12 * cur.r, 0, cur.r);
    P.jaw.rotation.x = cur.mouth * .85;
    P.tuft.rotation.z = Math.sin(time * 2.4) * .035 * osc - look.x * .05;
    P.feet.forEach((f, i) => { f.rotation.x = jump * .5; f.position.y = .13 + (i ? 0 : jump * .06); });
    shadow.scale.setScalar(1 - jump * .5);
    shadow.material.opacity = 1 - jump * .9;

    /* ojos: parpadeo, mirada, párpados */
    if (time > blinkAt) blinkAt = time + rand(2.2, 5.2);
    const bl = blinkAt - time;
    const since = reduced ? 1 : Math.abs(bl - .09) / .09;
    const blink = since < 1 ? .08 + .92 * since : 1;
    P.eyes.forEach((e, i) => {
      const h = home.get(e);
      e.visible = !cur.smile;
      e.position.set(h.p.x + look.x * .045, h.p.y + look.y * .04, h.p.z - Math.abs(look.x) * .008);
      e.scale.y = blink * (1 + (m.mouth > .7 && !m.lid ? .06 : 0));
      const lid = P.lids[i], lh = home.get(lid), sgn = i ? 1 : -1;
      lid.visible = !cur.smile && cur.lid > .04;
      lid.position.set(lh.p.x, lh.p.y + .30 - cur.lid * .34, lh.p.z + .004);
      lid.rotation.copy(lidEuler[i]);
      lid.rotateZ(sgn * cur.frown);
      P.smiles[i].visible = !!cur.smile;
    });

    drop.visible = !!m.drop;
    if (m.drop) {
      const f = (time * .7) % 1;
      drop.position.set(1.12, 2.95 - f * .55, .55);
      drop.scale.setScalar(Math.sin(Math.min(f * 1.25, 1) * Math.PI) * 1.05);
    }
  }

  function animateBits(dt) {
    for (const o of envelopes) {
      o.m.visible = o.on;
      if (!o.on) continue;
      o.t += dt / o.life;
      const t = Math.min(o.t, 1), e = t * t * (3 - 2 * t), i = 1 - e;
      const b = [phone.position.x, phone.position.y + .95 * phone.scale.x, phone.position.z + .5 * phone.scale.x];
      o.m.position.set(...[0, 1, 2].map((d) => i * i * o.a[d] + 2 * i * e * o.c[d] + e * e * b[d]));
      const out = clamp((1 - t) / .22, 0, 1);
      o.m.scale.setScalar(Math.max(.001, (W < 900 ? .62 : .95 + .5 * i) * phone.scale.x * out));
      o.m.rotation.set(i * .7, i * o.spin * 1.6, i * o.spin);
      if (o.t >= 1) { o.on = false; o.m.visible = false; o.done?.(); o.done = null; }
    }
    for (const o of coins) {
      o.t += o.on ? dt : 0;
      o.m.visible = o.on && o.t > 0;
      if (!o.on || o.t <= 0) continue;
      if (o.mode === 'pay') {
        const t = Math.min(o.t / o.life, 1), e = t * t * (3 - 2 * t);
        const ax = phone.position.x, ay = phone.position.y + .3 * phone.scale.y, bx = tito.position.x, by = tito.position.y + 1.7 * tito.scale.y;
        o.m.position.set(ax + (bx - ax) * e, ay + (by - ay) * e + Math.sin(t * Math.PI) * 1.5, 1.3);
        o.m.rotation.set(0, t * 13, .2);
        o.m.scale.setScalar(o.s * Math.sin(Math.min(1, t * 1.02) * Math.PI * .94 + .1) + .001);
        if (t >= 1) { o.on = false; o.m.visible = false; o.done?.(); o.done = null; }
      } else {
        o.vy -= 15 * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.w * dt;
        if (Math.abs(o.x - tito.position.x) > 1.25 * tito.scale.x || o.vy < 0) o.z += (o.vz || 0) * dt * (Math.abs(o.x - tito.position.x) > 1.25 * tito.scale.x ? 1 : 0);
        const floor = tito.position.y + o.s * .5;
        if (o.y < floor && o.vy < 0) { o.y = floor; o.vy *= -.48; o.w *= .6; o.vx *= .8; }
        o.m.position.set(o.x, o.y, o.z);
        o.m.rotation.set(.1, o.r, .25);
        o.m.scale.setScalar(o.s * clamp(Math.min(o.t / .2, (o.life - o.t) / .35), .001, 1));
        if (o.t > o.life) { o.on = false; o.m.visible = false; }
      }
    }
    for (const o of stars) {
      o.m.visible = o.on;
      if (!o.on) continue;
      o.t += dt / o.life;
      o.vy -= 5 * dt;
      o.x += o.vx * dt * (1 - o.t * .6); o.y += o.vy * dt; o.z += dt * .5;
      o.m.position.set(o.x, o.y, o.z);
      o.m.rotation.set(0, o.t * 3, o.t * o.w);
      o.m.scale.setScalar(Math.max(.001, o.s * Math.sin(Math.min(o.t, 1) * Math.PI)));
      if (o.t >= 1) { o.on = false; o.m.visible = false; }
    }
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    step(dt);
  }
  function step(dt) {
    time += dt;
    const f = 1 - look.calm;
    cur.tiltY = damp(cur.tiltY, reduced ? 0 : look.tx * .13 * f, 5, dt);
    cur.tiltX = damp(cur.tiltX, reduced ? 0 : -look.ty * .07 * f, 5, dt);
    place(dt);
    animateTito(dt);
    animateBits(dt);
    const vm = veil.material;
    vm.opacity = damp(vm.opacity, fog.on ? 1 : 0, reduced ? 1e3 : fog.on ? 9 : 16, dt);
    veil.visible = vm.opacity > .01;
    if (veil.visible) {
      const near = 1 - veil.position.z / DIST, h = (H - fog.top) * u * near;
      veil.scale.set(W * u * 1.02, h, 1);
      veil.position.y = -V / 2 * near + h / 2;
    }
    renderer.render(scene, camera);
    syncScreen();
  }
  function run(on) {
    visible = on;
    const should = visible && !document.hidden;
    if (should && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    if (!should) running = false;
  }
  document.addEventListener('visibilitychange', () => run(visible));

  return {
    resize, run, setMood, sendMail, dropMail, payCoin, rainCoins, hitTito, step,
    get mood() { return mood; },
    get live() { return live; },
    /* top en px; sin top, el velo se retira */
    setVeil(color, top) { fog.on = top != null; if (fog.on) { fog.top = top; veil.material.color.set(color); } },
    setPose(phonePose, titoPose) { pose.phone = phonePose; pose.tito = titoPose; },
    snap() { live.phone = null; live.tito = null; },
    twirl() { if (!reduced && !spinTo) { spin = 0; spinTo = TAU; } },
    /* x, y en −1…1; calm = 1 deja el teléfono quieto mientras lo tocas */
    lookAt(x, y, calm = 0) { look.tx = x; look.ty = y; look.calm = calm; },
  };
}
