# AlTanto — Landing

Página de presentación de AlTanto. Se publica con GitHub Pages desde `main`, sin compilación.

```bash
python3 -m http.server 4173
```

## Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Textos, secciones y la mini app que se ve dentro del teléfono |
| `assets/landing.css` | Colores, tipografía y adaptación a celular, tablet y escritorio |
| `assets/landing.js` | Scroll, demo interactiva, bancos y privacidad |
| `assets/scene.js` | Escena 3D (three.js): Tito, iPhone, sobres y monedas |
| `assets/flat.js` | Versión ligera de la escena, sin WebGL, y los ánimos de Tito que usan las dos |
| `assets/3d/altanto.glb` | Modelos exportados desde Blender |
| `assets/legal.css` | Estilo de Privacidad, Términos y Soporte |

**Enlaces de descarga:** pégalos en `STORES`, al inicio de `assets/landing.js`.
Mientras uno esté vacío, su botón avisa «Muy pronto» al tocarlo.

**Colores por sección:** `--c0` a `--c4` en `assets/landing.css` son el fondo de cada capítulo; en oscuro, `--g0` a `--g4` son su disco de luz.

**Cambio de tema:** `setTheme` en `assets/landing.js` mezcla en vivo todos los colores de `[data-theme="dark"]`. Un color nuevo se
declara en los dos temas del CSS y ya entra en el fundido. No usar View Transitions: en Safari hacía parpadear el teléfono y las barras.

**Al publicar, cambia la versión.** `index.html` pone `?v=` a cada archivo para que ningún celular mezcle archivos nuevos con viejos
(Cloudflare los guarda 4 horas; así se rompía el 3D). Con esto se cambia en todos a la vez:

```bash
sed -i '' "s/?v=2[0-9a-z]*/?v=$(date +%Y%m%d%H%M)/g" index.html
```

**Reseñas:** están en `REVIEWS`, al inicio de `assets/landing.js`. Agrega ahí las reales; las de ejemplo se esconden solas en cuanto hay una.
`REVIEW_TO` dice a dónde llega lo que escribe la gente: a un correo o, si pones `envio`, a un servicio de formularios que acepte JSON.

**Planes:** los precios y las funciones están escritos en `index.html` (`#planes`). Salen de `AlTanto.storekit` y del código de la app.

**3D y versión ligera:** `assets/scene.js` es la escena 3D y `assets/flat.js`, su versión sin WebGL, con la misma interfaz. La ligera se ve mientras
baja el 3D y cuando el equipo no puede con él. Si iOS quita la memoria gráfica (al cambiar de app), la página pasa a la ligera y vuelve al 3D sola.
La escena mide su ritmo y baja la nitidez si va lenta (`QUALITY` y `govern`). Abre la página con `?debug` para ver en pantalla si va en 3D o en 2D y por qué.

`assets/tito/` son láminas de la escena 3D: una por ánimo (960 × 920, pies en 480,880 y 760 de alto; `call(false)` para que no salga con el filo encendido) y el marco del iPhone.
Si cambian Tito o el teléfono, hay que rehacerlas. Con «Reducir movimiento» no hay giros ni animaciones.

## Regenerar los modelos

Tito se modela por código con las medidas de su lámina oficial, y el iPhone 17 Pro, con sus medidas reales en milímetros:

```bash
blender -b -P tools/blender/build_models.py -- /tmp/altanto.glb
npx @gltf-transform/cli optimize /tmp/altanto.glb assets/3d/altanto.glb --compress quantize --texture-compress webp \
  --join false --flatten false --instance false --palette false --simplify false
```

Los colores y las poses de Tito no están en el modelo: se ajustan en `assets/scene.js` (`paint` y `WINGS`) y en `assets/flat.js` (`MOODS`),
con los mismos tonos que la app. El movimiento (`SPRINGS` en `scene.js` y `SWAY` en `flat.js`) sale de `TitoAnimator.swift`. `assets/tito.webp` y `assets/og.jpg` son capturas de esa escena; si cambia Tito, hay que
rehacerlas. Con `?debug` en la dirección, la escena queda en `window.__scene`, y `noShadow: true` en la pose de Tito
quita la sombra para recortarlo.

`assets/vendor/three.js` es three.js 0.188 recortado con esbuild a lo que usa `scene.js`. Si lo vuelves a recortar, sube el `?v=188`
en `index.html` y en la primera línea de código de `scene.js`.
