"""Modela a Tito, el iPhone y los objetos de la landing, y los exporta a GLB.

Uso:  blender -b -P tools/blender/build_models.py -- assets/3d/altanto.glb [carpeta_renders]

Las medidas de Tito salen de la pose frontal de su lámina oficial
(AlTantoMascot/Tools/tito_poses.py, pose «angry»): 100 px de lámina = 1 unidad,
centro x = 188.5 y suelo y = 385. En Blender el frente es -Y; en el GLB, +Z.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(args[0])
RENDERS = os.path.abspath(args[1]) if len(args) > 1 else None
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = os.path.join(ROOT, 'tools/blender/Outfit-Bold.ttf')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
DEPTH = 0.92                     # el cuerpo es un poco más plano de frente a espalda


# ---------- utilidades ----------
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


MATS = {}
def mat(name, color, rough=.45, metal=0.0, image=None, emit=0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    MATS[name] = m
    return m


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = loc
    return o


def from_bm(name, bm, material, parent=None, loc=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth
    o.parent = parent
    o.location = loc
    return o


def ball(name, radii, material, parent=None, loc=(0, 0, 0), rot=None, deform=None, seg=(32, 18)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1)
    for v in bm.verts:
        if deform:
            v.co = Vector(deform(*v.co))
        v.co = Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]))
    o = from_bm(name, bm, material, parent, loc)
    if rot:
        o.rotation_euler = rot
    return o


def catmull(pts, n=10, closed=False):
    out, k = [], len(pts)
    rng = range(k if closed else k - 1)
    for i in rng:
        p = [pts[(i + j) % k] if closed else pts[min(max(i + j, 0), k - 1)] for j in (-1, 0, 1, 2)]
        for s in range(n):
            t = s / n
            out.append(tuple(.5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * t
                             + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * t * t
                             + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * t ** 3) for d in range(2)))
    if not closed:
        out.append(pts[-1])
    return out


def tube(name, pts, radius, material, parent=None, loc=(0, 0, 0)):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_endpoint_u = True
    sp.order_u = 3
    tmp = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.clear()
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    o.parent = parent
    o.location = loc
    return o


# ---------- Tito ----------
PROFILE = [(0, 3.26), (.34, 3.22), (.58, 3.12), (.80, 2.98), (.99, 2.79), (1.145, 2.52), (1.262, 2.25), (1.315, 1.98),
           (1.305, 1.76), (1.235, 1.55), (1.16, 1.36), (1.14, 1.15), (1.16, .92), (1.15, .68), (1.06, .44), (.87, .24),
           (.55, .1), (0, .05)]
PROF = catmull(PROFILE, 4)


def radius_at(z):
    for (r0, z0), (r1, z1) in zip(PROF, PROF[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / max(z0 - z1, 1e-6)
            return r0 + (r1 - r0) * t
    return 0


def surface(x, z, lift=0.0):
    """Punto y rotación sobre la cara frontal del cuerpo."""
    def y(xx, zz):
        r = radius_at(zz)
        return -math.sqrt(max(r * r - xx * xx, 1e-4)) * DEPTH
    e = .02
    p = Vector((x, y(x, z), z))
    dx = Vector((2 * e, y(x + e, z) - y(x - e, z), 0))
    dz = Vector((0, y(x, z + e) - y(x, z - e), 2 * e))
    n = dx.cross(dz).normalized()
    if n.y > 0:
        n = -n
    zaxis = dz.normalized()
    xaxis = zaxis.cross(-n).normalized() * -1
    if xaxis.x < 0:
        xaxis = -xaxis
    yaxis = zaxis.cross(xaxis)
    m = Matrix((xaxis, yaxis, zaxis)).transposed()
    return p + n * lift, m.to_euler()


HALF = [(0, 158.5), (.15, 143), (.34, 131), (.57, 127), (.78, 134), (.95, 151), (1.05, 173), (1.08, 195), (1.05, 214),
        (.96, 231), (.83, 245), (.73, 260), (.74, 282), (.80, 305), (.78, 328), (.68, 346), (.5, 360), (.25, 370), (0, 373)]


def paint(size=1024):
    """Cara y panza blancas proyectadas de frente; el resto, azul en degradado."""
    right = catmull(HALF, 12)
    poly = right + [(-x, y) for x, y in reversed(right[1:-1])]
    S = 2
    n = size * S
    xs = (np.arange(n) + .5) / n * 2.8 - 1.4
    zs = (np.arange(n) + .5) / n * 3.4
    ys = 385 - zs * 100
    mask = np.zeros((n, n), np.float32)
    px, py = np.array([p[0] for p in poly]), np.array([p[1] for p in poly])
    qx, qy = np.roll(px, -1), np.roll(py, -1)
    for j, yy in enumerate(ys):
        hit = (py > yy) != (qy > yy)
        if not hit.any():
            continue
        c = np.sort(px[hit] + (yy - py[hit]) / (qy[hit] - py[hit]) * (qx[hit] - px[hit]))
        for a, b in zip(c[::2], c[1::2]):
            mask[j, (xs >= a) & (xs <= b)] = 1
    X, Z = np.meshgrid(xs, zs)
    t = np.clip(Z / 3.3, 0, 1)[..., None]
    top, bot = np.array([0x0A, 0x3A, 0xBC]), np.array([0x06, 0x22, 0x92])
    blue = bot + (top - bot) * t
    a = math.radians(40)                               # brillo de la cabeza
    dx, dz = X + .80, Z - 2.72
    u, v = dx * math.cos(a) + dz * math.sin(a), -dx * math.sin(a) + dz * math.cos(a)
    shine = np.clip((1 - np.sqrt((u / .24) ** 2 + (v / .085) ** 2)) * 14, 0, 1)[..., None]
    blue = blue + (np.array([0x2F, 0x70, 0xFF]) - blue) * shine
    k = np.clip((1.05 - Z) / 1.0, 0, 1)[..., None]
    white = np.array([255, 255, 255]) + (np.array([0xD3, 0xDA, 0xFA]) - 255) * k
    m = mask[..., None]
    rgb = (blue * (1 - m) + white * m) / 255
    rgb = rgb.reshape(size, S, size, S, 3).mean((1, 3))
    px = np.ones((size, size, 4), np.float32)
    px[..., :3] = rgb
    img = bpy.data.images.new('tito_piel', size, size)
    img.pixels.foreach_set(px.ravel())
    img.file_format = 'PNG'
    img.pack()
    return img


def build_tito():
    skin = mat('TitoPiel', 'FFFFFF', .42, image=paint())
    blue = mat('TitoAzul', '0A38B6', .42)
    wingm = mat('TitoAleta', '082FA2', .42)
    ink = mat('TitoOjo', '061456', .12)
    white = mat('TitoBlanco', 'FFFFFF', .3)
    glint = mat('TitoReflejo', '205AE6', .3)
    pink = mat('TitoMejilla', 'FAA9BF', .6)
    orange = mat('TitoPico', 'FDB417', .38)
    foot = mat('TitoPata', 'FFAE12', .42)
    red = mat('TitoBoca', '8E1D0B', .6)
    tongue = mat('TitoLengua', 'FE787C', .45)

    root = empty('Tito')
    body = empty('TitoCuerpo', parent=root)

    # cuerpo: sólido de revolución
    bm = bmesh.new()
    seg = 72
    rings = []
    for r, z in PROF[1:-1]:
        rings.append([bm.verts.new((r * math.sin(a), -r * math.cos(a) * DEPTH, z))
                      for a in (2 * math.pi * i / seg for i in range(seg))])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    top, bot = bm.verts.new((0, 0, PROF[0][1])), bm.verts.new((0, 0, PROF[-1][1]))
    for i in range(seg):
        bm.faces.new((top, rings[0][(i + 1) % seg], rings[0][i]))
        bm.faces.new((bot, rings[-1][i], rings[-1][(i + 1) % seg]))
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        front = f.calc_center_median().y < 0
        for l in f.loops:
            x, _, z = l.vert.co
            l[uv].uv = ((x + 1.4) / 2.8 if front else .015, z / 3.4)
    from_bm('TitoTorso', bm, skin, body)

    # mechón y cola
    tuft = empty('TitoMechon', (0, 0, 3.12), body)
    lobe = lambda x, y, z: (x * (1 - .06 * z) + .12 * z * z, y, z)
    for i, (x, z, rx, rz, a) in enumerate([(-.25, .10, .18, .27, -30), (.0, .19, .20, .35, 6), (.27, .09, .17, .27, 46)]):
        ball(f'TitoPluma{i}', (rx, .15, rz), blue, tuft, (x, .02, z), (0, math.radians(a), 0), lobe, (24, 14))
    ball('TitoCola', (.26, .34, .17), blue, body, (0, 1.02, .42), (math.radians(28), 0, 0), seg=(24, 14))

    # aletas: el origen es el hombro
    def fin(x, y, z):
        w = .84 + .42 * max(-z, 0) ** 1.6 - .12 * max(z, 0)
        return (x * w, y * w, z)
    for s, side in ((-1, 'I'), (1, 'D')):
        sh = empty(f'TitoAleta{side}', (s * 1.0, -.14, 1.50), body)
        o = ball(f'TitoAletaMalla{side}', (.215, .37, .64), wingm, sh, (s * .10, 0, -.46), None, fin, (28, 18))
        o.rotation_euler = (0, math.radians(-s * 4), 0)

    # ojos, párpados y ojos felices
    for s, side in ((-1, 'I'), (1, 'D')):
        p, r = surface(s * .47, 1.95, -.012)
        eye = empty(f'TitoOjo{side}', p, body)
        eye.rotation_euler = r
        ball(f'TitoIris{side}', (.235, .062, .275), ink, eye)
        ball(f'TitoLuz{side}', (.092, .026, .10), white, eye, (.055, -.05, .105), seg=(20, 12))
        ball(f'TitoPunto{side}', (.045, .02, .045), glint, eye, (-.095, -.048, -.135), seg=(16, 10))

        lid = empty(f'TitoParpado{side}', p, body)
        lid.rotation_euler = r
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.01], context='VERTS')
        for v in bm.verts:
            v.co = Vector((v.co.x * .30, v.co.y * .088, v.co.z * .34))
        from_bm(f'TitoParpadoMalla{side}', bm, white, lid)
        tube(f'TitoCeja{side}', [(-.27, -.055, 0), (0, -.10, .012), (.27, -.055, 0)], .026, ink, lid)

        hp, hr = surface(s * .47, 1.93, .02)
        happy = empty(f'TitoFeliz{side}', hp, body)
        happy.rotation_euler = hr
        arc = [(math.cos(a) * .22, .02 - .03 * math.sin(a), math.sin(a) * .17 - .05) for a in np.linspace(math.pi * .97, math.pi * .03, 9)]
        tube(f'TitoArco{side}', arc, .044, ink, happy)

        cp, cr = surface(s * .80, 1.62, -.012)
        ck = ball(f'TitoMejilla{side}', (.165, .03, .125), pink, body, cp, seg=(24, 12))
        ck.rotation_euler = cr

    # pico: la mandíbula gira desde atrás
    bp, _ = surface(0, 1.66)
    beak = empty('TitoPico', (0, bp.y + .05, 1.66), body)
    taper = lambda x, y, z: (x * (1 - .42 * max(-y, 0) ** 1.4), y, z * (1 - .25 * max(-y, 0)))
    def half(top):
        def f(x, y, z):
            x, y, z = taper(x, y, z)
            flat = .16
            return (x, y, z if (z > 0) == top else z * flat)
        return f
    ball('TitoPicoArriba', (.31, .34, .185), orange, beak, (0, 0, .0), (math.radians(6), 0, 0), half(True))
    jaw = empty('TitoMandibula', (0, .05, -.005), beak)
    ball('TitoPicoAbajo', (.25, .32, .17), orange, jaw, (0, -.05, 0), None, half(False))
    ball('TitoLengua', (.16, .24, .06), tongue, jaw, (0, -.06, .03), seg=(20, 12))
    ball('TitoBoca', (.20, .10, .12), red, beak, (0, -.02, -.07), seg=(24, 14))

    for s, side in ((-1, 'I'), (1, 'D')):
        ft = empty(f'TitoPata{side}', (s * .58, -.36, .13), root)
        pad = lambda x, y, z: (x * (1 + .16 * -y), y, z * (1 - .3 * max(-y, 0)) if z > 0 else z * .75)
        ball(f'TitoPataMalla{side}', (.37, .50, .17), foot, ft, (0, -.14, 0), (0, 0, math.radians(s * 14)), pad, (28, 16))
    return root


# ---------- iPhone ----------
def rounded(w, h, r, n=14):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def slab(name, w, h, r, y0, y1, bevel, material, parent, loc=(0, 0, 0), steps=5):
    """Placa redondeada con el canto suavizado, de y0 (frente) a y1 (espalda)."""
    bm = bmesh.new()
    levels = [(bevel * (1 - math.sin(math.pi / 2 * i / steps)), y0 + bevel * (1 - math.cos(math.pi / 2 * i / steps))) for i in range(steps + 1)]
    levels += [(i, y1 - (y - y0)) for i, y in reversed(levels)]
    rings = [[bm.verts.new((x, y, z)) for x, z in rounded(w - 2 * i, h - 2 * i, max(r - i, .001))] for i, y in levels]
    k = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(k):
            bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    o = from_bm(name, bm, material, parent, loc)
    for p in o.data.polygons:
        if len(p.vertices) > 4:
            p.use_smooth = False
    return o


def build_phone():
    """Pantalla de 1.8 × 3.9 (390 × 845 pt): la página encaja su HTML en «Pantalla»."""
    W, H = 1.8, 1.8 * 844 / 390
    frame = mat('MarcoTitanio', 'C9643C', .3, .85)
    glass = mat('BiselNegro', '0B0807', .12)
    back = mat('Espalda', 'D6451B', .42, .1)
    lens = mat('Lente', '0A0A12', .05)
    root = empty('iPhone')
    slab('Marco', W + .15, H + .15, .335, -.105, .105, .045, frame, root)
    slab('Bisel', W + .085, H + .085, .30, -.112, -.09, .006, glass, root, steps=2)
    slab('EspaldaVidrio', W + .07, H + .07, .295, .09, .114, .008, back, root, steps=2)
    slab('Camaras', W * .92, .62, .22, .1, .165, .03, back, root, (0, 0, H / 2 - .42))
    for x, z in ((.62, .15), (.62, -.15), (.30, 0)):
        o = ball('Lente', (.135, .03, .135), lens, root, (x, .17, H / 2 - .42 + z), seg=(28, 12))
    for x, z, h in ((-(W + .15) / 2, .95, .2), (-(W + .15) / 2, .6, .34), (-(W + .15) / 2, .18, .34), ((W + .15) / 2, .5, .52)):
        slab('Boton', .035, h, .016, -.03, .03, .01, frame, root, (x, 0, z), steps=2)
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, -.1135, z)) for x, z in rounded(W, H, .255, 18)])
    from_bm('Pantalla', bm, mat('Pantalla', '1A1210', .4), root, smooth=False)
    return root


# ---------- objetos ----------
def build_coin():
    gold, deep = mat('Oro', 'FFB82E', .28, .55), mat('OroOscuro', 'F09A12', .34, .5)
    root = empty('Moneda')
    slab('MonedaCanto', 1, 1, .4999, -.08, .08, .03, gold, root)
    slab('MonedaCara', .80, .80, .3999, -.086, .086, .004, deep, root, steps=2)
    for s in (1, -1):
        cu = bpy.data.curves.new('S', 'FONT')
        cu.body, cu.size, cu.extrude, cu.bevel_depth = 'S/', .46, .012, .007
        cu.align_x, cu.align_y = 'CENTER', 'CENTER'
        cu.font = bpy.data.fonts.load(FONT, check_existing=True)
        cu.resolution_u = 4
        t = bpy.data.objects.new('S', cu)
        scene.collection.objects.link(t)
        me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(t)
        o = bpy.data.objects.new('MonedaTexto', me)
        scene.collection.objects.link(o)
        me.materials.clear()
        me.materials.append(gold)
        o.parent = root
        o.location = (0, -.092 * s, 0)
        o.rotation_euler = (math.pi / 2, 0, 0 if s > 0 else math.pi)
    return root


def build_envelope():
    paper, flap = mat('Papel', 'FFF7EC', .7), mat('Solapa', 'FFE3CB', .7)
    root = empty('Sobre')
    slab('SobreCuerpo', 1.3, .9, .1, -.05, .05, .03, paper, root)
    bm = bmesh.new()
    pts = catmull([(-.60, .40), (-.30, .16), (-.06, -.06), (.06, -.06), (.30, .16), (.60, .40)], 6)
    f = [bm.verts.new((x, -.074, z)) for x, z in pts]
    b = [bm.verts.new((x, -.045, z)) for x, z in pts]
    bm.faces.new(f)
    for i in range(len(f)):
        j = (i + 1) % len(f)
        bm.faces.new((f[i], f[j], b[j], b[i]))
    from_bm('SobreSolapa', bm, flap, root, smooth=False)
    slab('SobreSello', .36, .36, .1799, -.10, -.06, .015, mat('Sello', 'FFFFFF', .4), root, (0, 0, .0), steps=3)
    return root


def build_star():
    bm = bmesh.new()
    pts = []
    for i in range(8):
        a, r = math.pi / 4 * i, .5 if i % 2 == 0 else .19
        pts.append((r * math.sin(a), r * math.cos(a)))
    pts = [p for i, p in enumerate(pts)]
    ring = [bm.verts.new((x, 0, z)) for x, z in pts]
    for y in (-.13, .13):
        c = bm.verts.new((0, y, 0))
        for i in range(8):
            bm.faces.new((c, ring[i], ring[(i + 1) % 8]))
    root = empty('Estrella')
    from_bm('EstrellaMalla', bm, mat('Chispa', 'FFC233', .35), root, smooth=False)
    return root


def build_drop():
    root = empty('Gota')
    ball('GotaMalla', (.15, .13, .2), mat('Agua', '36A0F7', .15), root,
         deform=lambda x, y, z: (x * (1 - .55 * max(z, 0)), y * (1 - .55 * max(z, 0)), z * 1.25 if z > 0 else z), seg=(20, 14))
    return root


tito, phone, coin, env, star, drop = build_tito(), build_phone(), build_coin(), build_envelope(), build_star(), build_drop()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_animations=False, export_cameras=False, export_lights=False, export_image_format='AUTO')
print('GLB', os.path.getsize(OUT) // 1024, 'KB')

# ---------- renders (póster sin WebGL e imagen para compartir) ----------
if RENDERS:
    os.makedirs(RENDERS, exist_ok=True)
    N = bpy.data.objects
    for side in 'ID':
        for part in ('Parpado', 'Feliz'):
            for c in N[f'Tito{part}{side}'].children:
                c.hide_render = True
    for r in (coin, env, star, drop, phone):
        r.location.x += 50
    N['TitoAletaD'].rotation_euler = (0, math.radians(-128), math.radians(-20))
    N['TitoAletaI'].rotation_euler = (0, math.radians(22), 0)
    N['TitoMandibula'].rotation_euler = (math.radians(36), 0, 0)
    tito.rotation_euler = (0, 0, math.radians(8))
    N['TitoCuerpo'].rotation_euler = (0, math.radians(-4), 0)

    scene.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'METAL'
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        scene.cycles.device = 'GPU'
    except Exception as e:
        print('CPU', e)
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W')
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, .93, .87, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .75
    def area(loc, size, power, color):
        l = bpy.data.lights.new('L', 'AREA')
        l.size, l.energy, l.color = size, power, color
        o = N.new('L', l)
        scene.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area((-4, -5, 6), 4, 420, (1, .95, .9))
    area((5, -3, 3), 3, 130, (1, .8, .65))
    area((2, 5, 5), 3, 380, (.75, .85, 1))
    cam = bpy.data.cameras.new('C')
    cam.lens = 70
    co = N.new('C', cam)
    scene.collection.objects.link(co)
    co.location = (0, -11, 2.2)
    co.rotation_euler = (Vector((0.08, 0, 1.78)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    scene.render.resolution_x, scene.render.resolution_y = 900, 960
    scene.render.filepath = os.path.join(RENDERS, 'tito.png')
    bpy.ops.render.render(write_still=True)
