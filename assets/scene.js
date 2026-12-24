/* Escena 3D: Tito, el iPhone, los sobres y las monedas.
   El lienzo va encima del HTML. La «Pantalla» del modelo pinta transparente y deja ver
   (y tocar) la app en HTML que hay debajo, pero Tito sí puede taparla. */
import * as T from './vendor/three.js';

const V = 10;                                   // alto visible en unidades, en z = 0
const FOV = 24;
const DIST = V / 2 / Math.tan((FOV / 2) * Math.PI / 180);
const PHONE_H = 4.039, TITO_H = 3.72;
const SCREEN = { w: 1.8, h: 1.8 * 844 / 390, z: .12374 };
const TAU = Math.PI * 2;

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rand = (a, b) => a + Math.random() * (b - a);

/* Cada emoción es una pose de cuerpo entero, como en la lámina de la app.
   l y r = aletas (ver WINGS) · mouth = boca · lid = párpado (0 abierto · 1 caído) · frown = ceño (+ molesto · − preocupado)
   lean = inclinación en grados (+ hacia la derecha de quien mira) · nod = cabeceo (+ hacia abajo) · squash = encogido
   kick = pata derecha en alto (0…1) · dull = ojos sin brillo */
const MOODS = {
  calm:      { l: 'join', r: 'join', mouth: 0 },
  wave:      { l: 'side', r: 'high', mouth: .8, lean: -6, kick: .85 },
  happy:     { l: 'up', r: 'up', mouth: .8, lean: -6, nod: -.03, kick: .9 },
  celebrate: { l: 'high', r: 'high', mouth: .95, smile: 1, lean: -8, nod: -.05, kick: 1 },
  surprised: { l: 'out', r: 'up', mouth: .95, lean: -3, nod: -.07, squash: -.03 },
  curious:   { l: 'rest', r: 'chest', mouth: 0, lean: -5 },
  worried:   { l: 'side', r: 'chin', mouth: 0, lean: 2, nod: .04, squash: .025, lid: .3, frown: -.34, drop: 1 },
  angry:     { l: 'cross', r: 'under', mouth: 0, nod: .05, squash: .02, lid: .55, frown: .42, dull: 1 },
};

/* Resortes de la app (TitoAnimator): [rapidez en rad/s, amortiguación]. Lo pesado llega firme; lo blando rebota.
   Van en sus unidades: grados y puntos de lámina (100 = 1 unidad de la escena). */
const SPRINGS = {
  bodyY: [24, .5], squash: [22, .4], lean: [12, .6], nod: [12, .6], tuft: [13, .34], wingL: [14, .42], wingR: [14, .42],
  lookX: [18, .75], lookY: [18, .75], beak: [22, .5], footL: [26, .6], footR: [26, .6], kick: [15, .5], lid: [22, .75], frown: [22, .75], arms: [15, .6],
};

/* Vaivén de cada emoción, con los tiempos de la app. tau = segundos en la pose; t = reloj; q = destino de los resortes */
const wav = (t, period, shift = 0) => Math.sin(TAU * t / period + shift);
const phase = (t, period) => ((t / period) % 1 + 1) % 1;
const bump = (x, a, b) => (x > a && x < b ? Math.sin(Math.PI * (x - a) / (b - a)) : 0);
const soft = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const SWAY = {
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

/* Poses de las aletas, sacadas de la lámina de la app. Se dan para la derecha; la izquierda es su espejo.
   from = hombro y hug = tres puntos (dos dobleces y la punta) sobre el cuerpo [giro desde el frente en grados, altura, separación]: la aleta lo abraza.
   aim = hacia dónde va cada hueso [x, y, z] y «face», hacia dónde mira su cara ancha.
   size = escala, cuando la pose la muestra más corta · turn = cuántos grados puede cerrarse y abrirse. */
const WINGS = {
  join:  { turn: [-2, 3.5], from: [54, 1.18, -.08], hug: [[30, 1.06, .18], [7, .90, .22], [-14, .76, .19]] },
  cross: { turn: [-2, 3.5], from: [54, 1.12, -.02], hug: [[28, 1.12, .32], [0, 1.08, .44], [-28, 1.02, .40]] },
  under: { turn: [-2, 3.5], from: [54, 1.12, -.06], hug: [[28, 1.12, .19], [2, 1.10, .22], [-22, 1.06, .18]] },
  side:  { turn: [-5, 12], size: .84, from: [64, 1.20, -.05], hug: [[48, .98, .17], [34, .78, .20], [20, .62, .18]] },
  chest: { turn: [-1, 5], from: [56, 1.10, -.06], hug: [[34, 1.14, .18], [12, 1.20, .23], [-8, 1.28, .21]] },
  chin:  { turn: [-1, 5], size: .84, from: [54, .84, -.04], hug: [[44, 1.08, .20], [36, 1.32, .23], [27, 1.52, .26]] },
  rest:  { turn: [-3, 8], size: .8, aim: [[.42, -.9, .1], [.2, -1, .08], [-.02, -1, .05]], face: [.55, .1, .85] },
  out:   { turn: [-3, 18], size: .92, aim: [[.92, .02, .2], [.95, .12, .15], [.95, .26, .1]], face: [0, .1, 1] },
  up:    { turn: [-3, 18], size: .92, aim: [[.85, .35, .12], [.72, .72, .08], [.45, .92, .04]], face: [0, 0, 1] },
  high:  { turn: [-3, 30], size: .95, aim: [[.72, .6, .1], [.5, .86, .06], [.18, 1, .02]], face: [0, 0, 1] },
};

/* Pinta solo lo que Tito usa: textura, normal y recorte. El sombreador completo de three.js calculaba luces y
   reflejos que aquí se descartan, y tardaba más en compilar. */
const TITO_FRAG = `
uniform vec3 diffuse; uniform float opacity; varying vec3 vViewPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <normal_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  #include <clipping_planes_fragment>
  #include <map_fragment>
  #include <normal_fragment_begin>
  vec3 outgoingLight;
  #include <opaque_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* Nitidez del lienzo, de mejor a más liviana. Si el equipo no llega, baja un escalón (ver «govern»). */
const QUALITY = [1, .8, .62, .48];
const weak = (navigator.deviceMemory || 8) <= 4;   // no se miran los núcleos: Safari declara menos de los que tiene

/* onSlow: ni con la nitidez mínima se mueve bien (por ejemplo, un navegador sin aceleración gráfica) */
export async function createScene({ canvas, base = 'assets/', reduced = false, onScreen, onSlow, onMail }) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, 4, 60);
  camera.position.z = DIST;

  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new T.RoomEnvironment(), .04, .1, 100, { size: 128 }).texture;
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

  /* Tito se pinta como en la app: color plano de la lámina, una sombra suave y el filo oscuro de sus trazos.
     No usa las luces de la escena, que le lavaban el azul. */
  const bodyInv = { value: new T.Matrix4() };
  const vec = (hex) => { const n = parseInt(hex, 16), f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return new T.Vector3(f(n >> 16), f((n >> 8) & 255), f(n & 255)); };
  const tap = { value: 0 }, TAP = vec('ffc233');               // en el cierre, donde Tito es lo que se toca, su filo late con los anillos (landing.css)
  const TOP = vec('0c41c0'), LOW = vec('08289e');
  function paint(names, { rim = '020f5c', edge = 0, coat = false, shade = .3, sheen = 0, glow = 0 } = {}) {
    const m = N(names[0]).material.clone();
    m.customProgramCacheKey = () => `tito${coat}${glow}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { bodyInv, uTap: tap, uTapColor: { value: TAP }, uTop: { value: TOP }, uLow: { value: LOW }, uRim: { value: vec(rim) }, uK: { value: new T.Vector3(edge, shade, sheen) } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 bodyInv; varying float vTall;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTall = (bodyInv * modelMatrix * vec4(transformed, 1.)).y;');
      sh.fragmentShader = TITO_FRAG.replace('#include <common>', '#include <common>\nuniform vec3 uTop, uLow, uRim, uK, uTapColor; uniform float uTap; varying float vTall;')
        .replace('#include <opaque_fragment>', `
          vec3 ink = ${coat ? 'mix(uLow, uTop, clamp(vTall / 3.3, 0., 1.))' : 'diffuseColor.rgb'};
          vec3 nV = normalize(normal), eV = normalize(vViewPosition);
          float lit = dot(nV, normalize(vec3(-.42, .72, .62)));
          vec3 dim = mix(vec3(.46, .5, .74), vec3(.80, .83, .97), smoothstep(.1, .8, ink.r));
          ink *= mix(vec3(1.), dim, uK.y * (1. - smoothstep(-.75, .35, lit)) * 2.);
          ink = mix(ink, uRim, uK.x * smoothstep(.38, .92, 1. - abs(dot(nV, eV))));
          ink += uK.z * pow(max(lit, 0.), 9.) * vec3(.35, .5, 1.);
          ${glow ? 'ink = mix(ink, uTapColor, uTap * smoothstep(.5, .85, 1. - abs(dot(nV, eV))));' : ''}
          outgoingLight = ink;
          #include <opaque_fragment>`);
    };
    for (const n of names) N(n).material = m;
    return m;
  }
  const both = (n) => [n + 'I', n + 'D'];
  paint(['TitoTorso'], { shade: .34, glow: 1 });
  paint(['TitoPluma'], { coat: true, shade: .1, glow: 1 });             // sin filo: es la misma mancha azul que la cabeza
  paint(['TitoCola'], { coat: true, shade: .34, edge: .3 });
  paint(both('TitoAletaMalla'), { coat: true, shade: .34, sheen: .02, edge: .95, glow: 1 });
  paint([...both('TitoCeja'), ...both('TitoArco')], { shade: 0 });
  paint(both('TitoMejilla'), { shade: 0 });
  /* el párpado no es una pieza: un plano recorta el ojo justo bajo la ceja, como en el dibujo */
  renderer.localClippingEnabled = true;
  const cuts = ['I', 'D'].map((side) => {
    const plane = { normal: new T.Vector3(0, 1, 0), constant: 1e3 };
    for (const n of ['TitoIris', 'TitoLuz', 'TitoPunto']) paint([n + side], { shade: 0 }).clippingPlanes = [plane];
    return plane;
  });
  paint(['TitoPicoArriba', 'TitoPicoAbajo'], { rim: 'e08408', edge: .7, shade: .1 });
  for (const n of ['TitoComisura', 'TitoLengua']) paint([n], { shade: 0 });
  paint(['TitoBoca', 'TitoGarganta'], { shade: 0 });
  paint(both('TitoPataMalla'), { rim: 'f7930f', edge: .9, shade: .12 });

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
    const b = new T.Mesh(new T.CircleGeometry(.29, 64), new T.MeshBasicMaterial({ map: badge }));
    b.rotation.y = Math.PI;
    b.position.set(0, -.628, -.1245);                          // al centro del vidrio trasero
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
    body: N('TitoCuerpo'), jaw: N('TitoMandibula'), throat: N('TitoGarganta'), tuft: N('TitoMechon'),
    eyes: [N('TitoOjoI'), N('TitoOjoD')], lids: [N('TitoParpadoI'), N('TitoParpadoD')], smiles: [N('TitoFelizI'), N('TitoFelizD')],
    feet: [N('TitoPataI'), N('TitoPataD')], glints: ['I', 'D'].map((n) => [N('TitoLuz' + n), N('TitoPunto' + n)]),
  };
  const home = new Map([...P.eyes, ...P.lids].map((o) => [o, { p: o.position.clone(), q: o.quaternion.clone() }]));
  const throatScale = P.throat.scale.clone(), jawY = P.jaw.position.y;
  const lidEuler = P.lids.map((o) => o.rotation.clone());

  /* aletas: cada hueso guarda su giro respecto al cuerpo; los objetivos salen de WINGS */
  const Quat = tito.quaternion.constructor;
  titoModel.updateWorldMatrix(true, true);
  const relative = (o, q = new Quat()) => { q.identity(); for (let e = o; e && e !== P.body; e = e.parent) q.premultiply(e.quaternion); return q; };
  const BODY_R = 1.15, DEPTH = .92, BONES = [.47, .42, .41];
  function wingPose(name, s) {
    const w = WINGS[name], up = new T.Vector3(), side = new T.Vector3(), face = new T.Vector3(), m = new T.Matrix4();
    const at = ([deg, y, out]) => { const a = deg * Math.PI / 180; return new T.Vector3(Math.sin(a) * (BODY_R + out), y, Math.cos(a) * (BODY_R * DEPTH + out)); };
    const joint = w.from ? at(w.from) : N('TitoAletaD').position.clone();   // cada hueso apunta al siguiente punto desde donde quedó el anterior
    const shift = joint.clone().sub(N('TitoAletaD').position);
    shift.x *= s;
    const turns = [0, 1, 2].map((i) => {
      if (w.hug) {
        const q = at(w.hug[i]), a = Math.atan2((joint.x + q.x) / 2, (joint.z + q.z) / 2);
        up.subVectors(joint, q).normalize(); face.set(Math.sin(a), 0, Math.cos(a));
        joint.addScaledVector(up, -BONES[i] * (w.size || 1));
      } else { up.set(...w.aim[i]).negate(); face.set(...w.face); }
      up.x *= s; face.x *= s;
      up.normalize();
      side.crossVectors(up, face).normalize();
      face.crossVectors(side, up);
      return new Quat().setFromRotationMatrix(m.makeBasis(side, up, face));
    });
    return { turns, shift, size: w.size || 1, turn: w.turn, free: !w.hug };
  }
  const wings = [['I', -1], ['D', 1]].map(([n, s]) => {
    const bones = [0, 1, 2].map((i) => N(`Hueso${n}${i}`));
    N(`TitoAletaMalla${n}`).frustumCulled = false;
    const poses = Object.fromEntries(Object.keys(WINGS).map((k) => [k, wingPose(k, s)]));
    const first = poses[MOODS.wave[s < 0 ? 'l' : 'r']];               // nace saludando, sin pasar por otra pose
    return { s, bones, poses, rest: bones.map((b) => relative(b)), base: relative(bones[0].parent).invert(), root: bones[0].position.clone(), to: first, now: first.turns.map((q) => q.clone()), was: first.turns.map((q) => q.clone()), shift: first.shift.clone(), shift0: first.shift.clone(), size: first.size, size0: first.size };
  });
  const qa = new Quat(), qb = new Quat(), zAxis = new T.Vector3(0, 0, 1);
  /* la pose nueva parte de donde haya quedado la aleta */
  function aimWing(w, name) {
    w.to = w.poses[name];
    w.now.forEach((q, i) => w.was[i].copy(q));
    w.shift0.copy(w.shift); w.size0 = w.size;
  }
  /* k = avance hacia la pose (pasa de 1 al rebotar) · swing abre hacia afuera · trail = la punta que llega tarde, en grados */
  function moveWing(w, k, swing, trail) {
    const over = w.to.free ? Math.max(k - 1, 0) * 45 : 0, e = 1 - Math.abs(1 - clamp(k, 0, 2));
    const turn = (clamp(swing, ...w.to.turn) + over) * Math.PI / 180, late = trail * Math.PI / 180;
    qb.copy(w.base);
    w.shift.lerpVectors(w.shift0, w.to.shift, e);
    w.size = w.size0 + (w.to.size - w.size0) * e;
    w.bones[0].scale.setScalar(w.size);
    w.bones[0].position.copy(w.shift).applyQuaternion(w.base).add(w.root);
    w.bones.forEach((b, i) => {
      w.now[i].copy(w.was[i]).slerp(w.to.turns[i], e);
      qa.setFromAxisAngle(zAxis, -w.s * (turn * [.6, .95, 1][i] + late * [0, .4, 1][i])).multiply(w.now[i]).multiply(w.rest[i]);
      b.quaternion.copy(qb).multiply(qa);
      qb.copy(qa).invert();
    });
  }

  /* velo: funde el pie del teléfono con el color de la sección, por detrás de Tito y de los controles */
  const vc = document.createElement('canvas');
  vc.width = 4; vc.height = 128;
  const v2 = vc.getContext('2d'), vg = v2.createLinearGradient(0, 0, 0, 128);
  vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(.5, 'rgba(255,255,255,.92)'); vg.addColorStop(.62, '#fff'); vg.addColorStop(1, '#fff');
  v2.fillStyle = vg; v2.fillRect(0, 0, 4, 128);
  const veil = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(vc), opacity: 0, depthWrite: false, depthTest: false,
    blending: 5, blendSrc: 204, blendDst: 205, blendSrcAlpha: 201, blendDstAlpha: 205 }));   // la mezcla normal, pero en la tanda de los opacos
  /* se pinta después del teléfono y antes que el resto: así lo cubre entero aunque gire y se asome por delante */
  veil.renderOrder = 1;
  tito.traverse((o) => { if (o !== shadow) o.renderOrder = 2; });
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
    m.traverse((o) => { o.renderOrder = 2; });
    scene.add(m);
    return { m, on: false };
  });
  const envelopes = pool('Sobre', 9, (m, i) => {
    const t = logos[[1, 3, 0, 2, 4, 5][i % logos.length]];        // en el orden en que llegan los correos (MAILS, landing.js)
    if (!t) return;
    const d = new T.Mesh(new T.CircleGeometry(.155, 32), new T.MeshStandardMaterial({ map: t, roughness: .5 }));
    d.position.z = .1025;
    m.add(d);
  });
  const guided = envelopes.splice(0, 3).map((o, i) => ({ ...o, i, p: 0, to: 0, spin: [1.3, -1.1, .8][i] }));   // estos vuelan con el scroll
  const coins = pool('Moneda', 16);
  const stars = pool('Estrella', 12);
  const drop = N('Gota').clone(true);
  drop.position.set(0, 0, 0);
  drop.visible = false;
  tito.add(drop);

  /* ---------- estado ---------- */
  let level = weak ? 1 : 0;
  let W = 1, H = 1, u = 1, time = 0, last = 0, running = false, visible = true;
  let mood = 'wave', moodBack = null, moodUntil = 0, spin = 0, spinTo = 0;
  let shown = 'wave', since = 0, swapAt = 0, blinkStart = -10, blinkTwice = false, nextBlink = 2;
  const cur = { yaw: 0, pitch: 0, tiltX: 0, tiltY: 0 };
  const look = { x: 0, y: 0, tx: 0, ty: 0, calm: 0, at: 0, gx: 0, gy: 0, until: 0, next: 3 };
  const now = {}, vel = {}, goal = {};
  for (const n in SPRINGS) now[n] = vel[n] = 0;
  now.arms = 1;
  const pose = { phone: null, tito: null };
  const live = { phone: null, tito: null };
  const wx = (x) => (x - W / 2) * u, wy = (y) => (H / 2 - y) * u;

  function resize(w, h) {
    W = w; H = h; u = V / H;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75) * QUALITY[level]);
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
    if (name === 'celebrate' && !reduced) burst();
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
  /* los tres primeros: p va de 0 (sin salir) a 1 (llegó) y un poco más; avisa a la app en cada paso */
  function guide(o, p) {
    if (p === o.p) return;
    o.p = p;
    onMail?.(o.i, p);
  }
  /* al salir del capítulo, los sobres en vuelo se esfuman y los del scroll quedan donde les toca */
  function dropMail() {
    for (const o of guided) { guide(o, o.to); o.m.visible = false; }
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

  /* Tito, para el mouse y el dedo, es un óvalo: probar sus miles de triángulos en cada movimiento era lento */
  const ray = new T.Raycaster(), ndc = new T.Vector2(), inv = new T.Matrix4(), OVAL = new T.Vector3(1.4, 1.85, 1.2);
  function hitTito(x, y) {
    if (!tito.visible) return false;
    ray.setFromCamera(ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    const { origin: o, direction: d } = ray.ray.applyMatrix4(inv.copy(titoModel.matrixWorld).invert());
    o.y -= OVAL.y;
    o.divide(OVAL); d.divide(OVAL);
    const b = o.dot(d);
    return b * b >= d.dot(d) * (o.dot(o) - 1);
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
    shadow.visible = !t?.noShadow;
  }

  /* cambia el dibujo: sale estirándose, y lo blando acusa el tirón */
  function swap() {
    shown = mood; since = time; swapAt = 0;
    aimWing(wings[0], MOODS[shown].l); aimWing(wings[1], MOODS[shown].r);
    now.arms = 0; vel.arms = 4;
    vel.squash -= 1.3; vel.bodyY += 110; vel.tuft += 35;
    blinkStart = -10; nextBlink = time + rand(1.4, 3.4);
  }
  const lidAt = (x) => { const k = x / .17; return k < 0 || k >= 1 ? 1 : k < .38 ? 1 - k / .38 : (k - .38) / .62; };

  function animateTito(dt) {
    if (moodUntil && time > moodUntil) { mood = moodBack || 'calm'; moodBack = null; moodUntil = 0; }
    if (mood !== shown) {                                       // anticipación: se encoge un instante antes de cambiar
      if (reduced) swap(); else if (!swapAt) swapAt = time + .085;
    } else swapAt = 0;
    if (swapAt && time >= swapAt) swap();
    const m = MOODS[shown], q = goal;

    /* destino = pose + vaivén + mirada + arrastre */
    for (const n in SPRINGS) q[n] = 0;
    Object.assign(q, { arms: 1, beak: m.mouth, lid: m.lid || 0, frown: m.frown || 0, lean: m.lean || 0, nod: m.nod || 0, squash: m.squash || 0, kick: m.kick || 0 });
    if (swapAt) q.squash += .2; else if (!reduced) SWAY[shown](q, time - since, time);
    if (!reduced && time - look.at > 2.5 && time > look.next) {  // sin cursor, mira por su cuenta
      look.gx = rand(-.8, .8); look.gy = rand(-.4, .4);
      look.until = time + rand(.9, 1.8); look.next = look.until + rand(1.8, 4.8);
    }
    const glance = time < look.until && time - look.at > 2.5;
    const lx = clamp(look.tx + (glance ? look.gx : 0), -1, 1), ly = clamp(look.ty + (glance ? look.gy : 0), -1, 1);
    q.lookX += lx; q.lookY += ly;
    if (!reduced) {
      q.tuft += -vel.lean * .3 - vel.bodyY * .035 - vel.squash * 7;
      q.wingL += -vel.bodyY * .04 + vel.lean * .2 - vel.squash * 4;
      q.wingR += -vel.bodyY * .04 - vel.lean * .2 - vel.squash * 4;
    }
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (const n in SPRINGS) {
      const [w, z] = SPRINGS[n];
      if (reduced) { now[n] = q[n]; vel[n] = 0; continue; }
      for (let i = 0; i < steps; i++) { vel[n] += (w * w * (q[n] - now[n]) - 2 * z * w * vel[n]) * h; now[n] += vel[n] * h; }
    }

    look.x = damp(look.x, lx, 6, dt); look.y = damp(look.y, ly, 6, dt);
    if (live.tito) {
      cur.yaw = damp(cur.yaw, live.tito.ry + clamp(look.x - live.tito.x * .22, -1, 1) * .42, 6, dt);
      cur.pitch = damp(cur.pitch, look.y * .13, 6, dt);
    }
    if (spinTo) { spin = damp(spin, spinTo, 5, dt); if (spinTo - spin < .02) spin = spinTo = 0; }

    /* cuerpo: anclado en las patas; se ve un poco desde arriba y se ladea hacia donde mira, como en la lámina */
    const up = now.bodyY / 100, side = Math.tanh(cur.yaw * 4), rad = Math.PI / 180;
    titoModel.position.y = up + .04;
    titoModel.rotation.set(.1, cur.yaw + spin, 0);
    P.body.rotation.set(cur.pitch + now.nod, 0, -now.lean * rad + side * .045);
    P.body.scale.set(1 + now.squash * .55, 1 - now.squash, 1 + now.squash * .55);
    const late = (v) => clamp(-v * .07, -14, 14);
    moveWing(wings[0], now.arms, now.wingL, late(vel.wingL));
    moveWing(wings[1], now.arms, now.wingR, late(vel.wingR));
    const open = Math.max(0, now.beak);
    P.jaw.rotation.x = open * 1.3;
    P.jaw.scale.z = 1 + open * .5;                             // abierto, el pico de la lámina es más alto que ancho
    P.jaw.position.y = jawY + open * .09;                      // sube un poco al abrir, para no dejar rendija
    P.throat.scale.copy(throatScale).multiplyScalar(clamp(open * 2.4, .001, .9));
    P.tuft.rotation.z = -clamp(now.tuft, -9, 9) * rad - look.x * .05;

    /* patas: la punta sube girando en el talón; la que patea sube con el cuerpo y enseña la planta */
    P.feet.forEach((f, i) => {
      const s = i ? 1 : -1, tap = (i ? now.footR : now.footL) * .26, k = i ? now.kick : 0;
      f.rotation.set(-tap - k * 1.45, 0, -s * k * .8, 'ZXY');
      f.scale.set(1 - k * .26, 1, 1 + k * .06);
      f.position.set(s * (.58 + k * .20), .13 + .36 * Math.sin(Math.max(tap, 0)) * (1 - k) + k * .22, .36 + k * .42);
    });
    shadow.scale.setScalar(1 - up * .5);
    shadow.material.opacity = clamp(1 - up * .9, 0, 1);

    /* ojos: parpadeo, mirada, párpados */
    if (!reduced && time >= nextBlink) { blinkStart = time; blinkTwice = Math.random() < .2; nextBlink = time + rand(2.4, 5.6); }
    const blink = .08 + .92 * lidAt(time - blinkStart) * (blinkTwice ? lidAt(time - blinkStart - .24) : 1);
    P.eyes.forEach((e, i) => {
      const o = home.get(e);
      e.visible = !m.smile;
      e.position.set(o.p.x + now.lookX * .045, o.p.y - now.lookY * .04, o.p.z - Math.abs(now.lookX) * .008);
      e.scale.set(1 + (1 - blink) * .06, blink * (shown === 'surprised' ? 1.06 : 1), 1);
      for (const g of P.glints[i]) g.visible = !m.dull;
      const lid = P.lids[i], lh = home.get(lid), sgn = i ? 1 : -1;
      lid.visible = !m.smile && now.lid > .04;
      lid.position.set(lh.p.x + now.lookX * .045, lh.p.y + .30 - now.lid * .34 - now.lookY * .04, lh.p.z + .004);
      lid.rotation.copy(lidEuler[i]);
      lid.rotateZ(sgn * now.frown);
      P.smiles[i].visible = !!m.smile;
    });

    drop.visible = !!m.drop;
    if (m.drop) {
      const f = reduced ? .35 : ((time - since) * .7) % 1;
      drop.position.set(1.12, 2.95 - f * .55, .55);
      drop.scale.setScalar(Math.sin(Math.min(f * 1.25, 1) * Math.PI) * 1.05 + .001);
    }
  }

  /* t = avance del sobre, de fuera de la pantalla al teléfono */
  function fly(o, t) {
    const e = t * t * (3 - 2 * t), i = 1 - e;
    const b = [phone.position.x, phone.position.y + .95 * phone.scale.x, phone.position.z + .5 * phone.scale.x];
    o.m.position.set(...[0, 1, 2].map((d) => i * i * o.a[d] + 2 * i * e * o.c[d] + e * e * b[d]));
    const out = clamp((1 - t) / .22, 0, 1);
    o.m.scale.setScalar(Math.max(.001, (W < 900 ? .62 : .95 + .5 * i) * phone.scale.x * out));
    o.m.rotation.set(i * .7, i * o.spin * 1.6, i * o.spin);
  }
  function animateBits(dt) {
    for (const o of guided) {
      const p = reduced || !live.phone || Math.abs(o.to - o.p) < .004 ? o.to : damp(o.p, o.to, 12, dt);
      guide(o, p);
      o.m.visible = !reduced && !!live.phone && p > 0 && p < 1;
      if (!o.m.visible) continue;
      const side = o.i % 2 ? -1 : 1, w = W * u * .5;
      if (W < 900) { o.a = [side * (w + .8), -1.6, 2.4]; o.c = [side * w * .68, -.1, 3]; }
      else { o.a = [w + 1.2, [2.6, .9, 3.4][o.i], 1.6]; o.c = [phone.position.x + 1.9, 3.1, 3.2]; }
      fly(o, p);
    }
    for (const o of envelopes) {
      o.m.visible = o.on;
      if (!o.on) continue;
      o.t += dt / o.life;
      fly(o, Math.min(o.t, 1));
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

  /* Mide el ritmo real por tramos de ~0,7 s. Si va lento, primero prueba unos cuadros sin dibujar: si el ritmo sigue igual,
     el freno no es el 3D (el ahorro de batería del iPhone, por ejemplo, fija 30 cuadros) y la nitidez no se toca.
     Si sí es el 3D, baja la nitidez escalón por escalón. */
  const pace = { gaps: [], total: 0, skip: 12, slow: 21, mean: 0, rest: 0, tested: false, done: false };
  const again = () => { pace.gaps = []; pace.total = 0; };
  function govern(gap) {
    if (pace.done) return;
    if (gap > 1000) { again(); return; }                        // venía de otra pestaña
    if (pace.skip > 0) { pace.skip--; return; }
    pace.gaps.push(gap); pace.total += gap;
    if (pace.rest) {
      if (--pace.rest) return;
      const free = pace.gaps.slice(1).sort((a, b) => a - b)[2];  // el primero aún arrastra el dibujo anterior
      again();
      if (free > pace.mean * .8) pace.slow = pace.mean * 1.3; else lower();
      return;
    }
    if (pace.total < 700 || pace.gaps.length < 6) return;
    pace.mean = (pace.total - Math.max(...pace.gaps)) / (pace.gaps.length - 1);   // sin el peor: un tirón suelto no cuenta
    again();
    if (pace.mean < pace.slow) return;
    if (pace.tested) lower(); else { pace.tested = true; pace.rest = 6; }
  }
  function lower() {
    const least = QUALITY.length - 1;
    if (level === least) {
      pace.done = true;
      if (pace.mean > 55) onSlow?.();
      return;
    }
    level = pace.mean > 70 ? least : level + 1;
    pace.skip = 4;
    resize(W, H);
  }

  let tick = 0, busy = 0;
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (tick) govern(now - tick);
    tick = now;
    if (!running || pace.rest) return;
    /* en reposo bastan 60 cuadros aunque la pantalla dé 120, y sin animaciones, muchos menos */
    if (now > busy && now - last < (reduced ? 100 : 10)) return;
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
    tito.updateWorldMatrix(true, true);
    bodyInv.value.copy(P.body.matrixWorld).invert();
    cuts.forEach((c, i) => {
      const lid = P.lids[i];
      c.constant = 1e3;
      if (!lid.visible) return;
      c.normal.set(0, -1, 0).transformDirection(lid.matrixWorld);
      c.constant = -c.normal.dot(v3.setFromMatrixPosition(lid.matrixWorld));
    });
    tap.value = pose.phone ? 0 : reduced ? .5 : .5 - .5 * Math.cos(TAU * performance.now() / 1400);
    renderer.render(scene, camera);
    syncScreen();
  }
  function run(on) {
    visible = on;
    const should = visible && !document.hidden;
    if (should && !running) { running = true; tick = 0; last = performance.now(); requestAnimationFrame(frame); }
    if (!should) running = false;
  }
  document.addEventListener('visibilitychange', () => run(visible));

  /* los sombreadores se compilan aparte, sin congelar la página, y ninguno queda para el primer sobre o la primera moneda */
  await renderer.compileAsync(scene, camera);

  return {
    mailTo(to) { busy = performance.now() + 500; guided.forEach((o, i) => { o.to = to[i]; }); },
    resize, run, setMood, sendMail, dropMail, payCoin, rainCoins, hitTito, step,
    get mood() { return mood; },
    get quality() { return QUALITY[level]; },
    get live() { return live; },
    /* top en px; sin top, el velo se retira */
    setVeil(color, top) { fog.on = top != null; if (fog.on) { fog.top = top; veil.material.color.set(color); } },
    setPose(phonePose, titoPose) { pose.phone = phonePose; pose.tito = titoPose; busy = performance.now() + 500; },
    snap() { live.phone = null; live.tito = null; },
    twirl() { if (!reduced && !spinTo) { spin = 0; spinTo = TAU; } },
    /* x, y en −1…1; calm = 1 deja el teléfono quieto mientras lo tocas */
    lookAt(x, y, calm = 0) { look.tx = x; look.ty = y; look.calm = calm; look.at = time; },
  };
}
