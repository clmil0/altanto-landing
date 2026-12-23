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
| `assets/3d/altanto.glb` | Modelos exportados desde Blender |
| `assets/legal.css` | Estilo de Privacidad, Términos y Soporte |

**Enlaces de descarga:** pégalos en `STORES`, al inicio de `assets/landing.js`.
Mientras uno esté vacío, su botón avisa «Muy pronto» al tocarlo.

**Colores por sección:** `--c0` a `--c4` en `assets/landing.css` son el fondo de cada capítulo; en oscuro, `--g0` a `--g4` son su disco de luz.

Sin WebGL se muestra a Tito y el teléfono en 2D, y con «Reducir movimiento» no hay giros ni animaciones.

## Regenerar los modelos

Tito se modela por código con las medidas de su lámina oficial:

```bash
blender -b -P tools/blender/build_models.py -- /tmp/altanto.glb /tmp/renders
npx @gltf-transform/cli optimize /tmp/altanto.glb assets/3d/altanto.glb --compress quantize --texture-compress webp \
  --join false --flatten false --instance false --palette false --simplify false
```

`assets/vendor/three.js` es three.js 0.188 recortado con esbuild a lo que usa `scene.js`.
