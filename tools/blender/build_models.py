"""Modela a Tito, el iPhone y los objetos de la landing, y los exporta a GLB.

Uso:  blender -b -P tools/blender/build_models.py -- assets/3d/altanto.glb

Las medidas de Tito salen de la pose frontal de su lámina oficial
(AlTantoMascot/Tools/tito_poses.py, pose «angry»): 100 px de lámina = 1 unidad,
centro x = 188.5 y suelo y = 385. En Blender el frente es -Y; en el GLB, +Z.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(args[0])
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = os.path.join(ROOT, 'tools/blender/Outfit-Bold.ttf')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def depth(z):
    """El cuerpo es un poco más plano de frente a espalda; la cabeza es redonda, para que no se afine de tres cuartos."""
    t = min(max((z - 1.5) / 1.1, 0), 1)
    return .92 + .08 * t * t * (3 - 2 * t)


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
# de la cabeza para arriba, el ancho es el de las poses de tres cuartos («love» y «wave»), más redondas que «angry»
PROFILE = [(0, 3.265), (.30, 3.238), (.55, 3.17), (.77, 3.065), (.955, 2.92), (1.10, 2.735), (1.215, 2.51), (1.29, 2.24), (1.318, 1.98),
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
        return -math.sqrt(max(r * r - xx * xx, 1e-4)) * depth(zz)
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
    top, bot = np.array([0x0C, 0x41, 0xC0]), np.array([0x08, 0x28, 0x9E])
    blue = bot + (top - bot) * t
    a = math.radians(40)                               # brillo de la cabeza
    dx, dz = X + .80, Z - 2.72
    u, v = dx * math.cos(a) + dz * math.sin(a), -dx * math.sin(a) + dz * math.cos(a)
    shine = np.clip((1 - np.sqrt((u / .24) ** 2 + (v / .085) ** 2)) * 14, 0, 1)[..., None]
    blue = blue + (np.array([0x27, 0x6A, 0xFE]) - blue) * shine
    k = np.clip((1.05 - Z) / 1.0, 0, 1)[..., None]
    white = np.array([255, 255, 255]) + (np.array([0xD9, 0xDE, 0xFA]) - 255) * k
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


def join(objs, name):
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_basis)
        bm.from_mesh(me)
        bpy.data.objects.remove(o)
    return bm


# contorno del mechón en la lámina (pose «love»), en px de su celda; la coronilla cae en (207, 54.4)
TUFT = """145 88 139.5 84.5 135.6 80.5 132.3 75.2 130.9 69 132.6 63 135.6 57.3 139 52.2 143.1 47.8 148.2 44.6 153.9 43.3 159.3 46.3
161.5 51.9 162 54 162.5 52 163.8 45.9 165.3 39.9 167.4 34.3 170.4 28.8 174 23.8 178.5 19.7 183.9 16.2 189.2 14.2 195.1 15 200.5 18.6
203.1 24.5 203.7 27.8 204.1 29.8 205.5 28.6 210 24.7 214.9 21.5 221 19.2 227.1 18.2 233.2 19.3 238.5 22.3 241.1 27.6 241.2 34
239.1 39.6 237.1 43.3 236.2 44.9 238 44.4 244 42.8 250 42 256.3 42.8 262.4 44.8 267.7 48.4 271.7 53.3 270.6 59.5 267.3 64.2 264.3 69
260.4 73.9 256 77.4 250.9 79.7 245 81.1 239.2 81.9 232.9 82.4 226.3 82.8 215.1 83.2 203.1 83.8 190.6 85.2 179.4 87 168.4 88.7 156.2 89.7"""


def inflated(name, poly, material, parent, step=.022, flat=.85):
    """Infla un contorno: esferas en su eje medio, tan anchas como quepan. De frente, la silueta es la del dibujo."""
    A = np.array(poly)
    B = np.roll(A, -1, 0)
    xs, zs = (np.arange(A[:, k].min(), A[:, k].max(), step) for k in (0, 1))
    D = np.zeros((len(xs), len(zs)))
    for i, x in enumerate(xs):
        for j, z in enumerate(zs):
            hit = (A[:, 1] > z) != (B[:, 1] > z)
            if (x < A[hit, 0] + (z - A[hit, 1]) / (B[hit, 1] - A[hit, 1]) * (B[hit, 0] - A[hit, 0])).sum() % 2:
                e, q = B - A, np.array([x, z]) - A
                t = np.clip((q * e).sum(1) / (e * e).sum(1), 0, 1)
                D[i, j] = np.hypot(*(q - e * t[:, None]).T).min()
    balls = []
    for i in range(1, len(xs) - 1):
        for j in range(1, len(zs) - 1):
            d = D[i, j]
            inner = max((D[i + a, j + b] - d) / math.hypot(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b)
            if d > .03 and inner < step * .8:
                balls.append(ball('tmp', (d, d * flat, d), material, None, (xs[i], 0, zs[j]), seg=(24, 14)))
    o = from_bm(name, join(balls, name), material, parent)
    for kind, opts in (('REMESH', dict(mode='VOXEL', voxel_size=.018)), ('SMOOTH', dict(factor=.5, iterations=6)), ('DECIMATE', dict(ratio=.12))):
        m = o.modifiers.new(kind, kind)
        for k, v in opts.items():
            setattr(m, k, v)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me
    for f in me.polygons:
        f.use_smooth = True
    return o


def gem(name, radii, top, material, parent, loc=(0, 0, 0), p=1.45):
    """Octaedro de cantos suaves: de frente es el rombo del pico. top: mitad de arriba, de abajo o (None) entero."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1)
    for v in bm.verts:
        d = v.co.normalized()
        r = sum(abs(c) ** p for c in d) ** (-1 / p)
        z = d.z * r
        if top is not None and (z > 0) != top:
            z = 0
        v.co = Vector((d.x * r * radii[0], d.y * r * radii[1], z * radii[2]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return from_bm(name, bm, material, parent, loc)


WING = 1.30                      # largo de la aleta
JOINTS = (0, .36, .68, 1)


def wing(side, loc, material, parent):
    """Cuelga hacia abajo con la cara ancha al frente. Los huesos Hueso{side}0-2 van del hombro a la punta."""
    bm = bmesh.new()
    rings, n, seg = [], 30, 28
    for i in range(1, n):
        s = .5 - .5 * math.cos(math.pi * i / n)
        oval = max(1 - abs(2 * s - 1) ** 2.5, 0) ** .5
        a, b = (.315 + .06 * math.sin(math.pi * min(s * 1.05, 1))) * oval, .165 * oval
        rings.append([bm.verts.new((a * math.cos(t), b * math.sin(t), .16 - s * (WING + .28))) for t in (2 * math.pi * j / seg for j in range(seg))])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(seg):
            bm.faces.new((r0[j], r0[(j + 1) % seg], r1[(j + 1) % seg], r1[j]))
    for ring, z in ((rings[0], .16), (rings[-1], -.12 - WING)):
        c = bm.verts.new((0, 0, z))
        for j in range(seg):
            bm.faces.new((c, ring[j], ring[(j + 1) % seg]))
    o = from_bm(f'TitoAletaMalla{side}', bm, material)

    arm = bpy.data.armatures.new(f'TitoAleta{side}')
    rig = bpy.data.objects.new(f'TitoAleta{side}', arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    last = None
    for i in range(3):
        e = arm.edit_bones.new(f'Hueso{side}{i}')
        e.head, e.tail = (0, 0, -JOINTS[i] * WING), (0, 0, -JOINTS[i + 1] * WING)
        e.parent, e.use_connect = last, False
        last = e
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.parent, rig.location = parent, loc
    o.parent = rig
    step = lambda x, c: min(max((x - c) / .30 + .5, 0), 1)
    soft = lambda x: x * x * (3 - 2 * x)
    groups = [o.vertex_groups.new(name=f'Hueso{side}{i}') for i in range(3)]
    for v in o.data.vertices:
        s = -v.co.z / WING
        k1, k2 = soft(step(s, JOINTS[1])), soft(step(s, JOINTS[2]))
        for g, w in zip(groups, (1 - k1, k1 * (1 - k2), k1 * k2)):
            if w > 1e-3:
                g.add([v.index], w, 'REPLACE')
    m = o.modifiers.new('Huesos', 'ARMATURE')
    m.object = rig
    return rig


def build_tito():
    skin = mat('TitoPiel', 'FFFFFF', .42, image=paint())
    blue = mat('TitoAzul', '0C41C0', .42)
    wingm = mat('TitoAleta', '0A35AF', .42)
    ink = mat('TitoOjo', '021351', .12)
    white = mat('TitoBlanco', 'FFFFFF', .3)
    glint = mat('TitoReflejo', '205AE6', .3)
    pink = mat('TitoMejilla', 'FAA9BF', .6)
    orange = mat('TitoPico', 'FDB417', .38)
    foot = mat('TitoPata', 'FFB61A', .42)
    red = mat('TitoBoca', '9D250E', .6)
    tongue = mat('TitoLengua', 'FE787C', .45)

    root = empty('Tito')
    body = empty('TitoCuerpo', parent=root)

    # cuerpo: sólido de revolución
    bm = bmesh.new()
    seg = 72
    rings = []
    for r, z in PROF[1:-1]:
        rings.append([bm.verts.new((r * math.sin(a), -r * math.cos(a) * depth(z), z))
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

    # mechón: el de la lámina, inflado
    tuft = empty('TitoMechon', (0, 0, 3.05), body)
    n = [float(v) for v in TUFT.split()]
    inflated('TitoPluma', catmull([((x - 207) * .01036, 3.26 + (54.4 - y) * .01036 - 3.05) for x, y in zip(n[::2], n[1::2])], 4, True), blue, tuft)
    ball('TitoCola', (.26, .34, .17), blue, body, (0, 1.02, .42), (math.radians(28), 0, 0), seg=(24, 14))

    # aletas: hoja ancha con tres huesos, para doblarse y abrazar la panza
    for s, side in ((-1, 'I'), (1, 'D')):
        wing(side, (s * .90, -.24, 1.26), wingm, body)

    # ojos, párpados y ojos felices
    for s, side in ((-1, 'I'), (1, 'D')):
        p, r = surface(s * .47, 1.95, -.012)
        eye = empty(f'TitoOjo{side}', p, body)
        eye.rotation_euler = r
        ball(f'TitoIris{side}', (.262, .062, .288), ink, eye, seg=(56, 28))
        ball(f'TitoLuz{side}', (.098, .026, .104), white, eye, (.062, -.05, .11), seg=(36, 14))
        ball(f'TitoPunto{side}', (.045, .02, .045), glint, eye, (-.095, -.048, -.135), seg=(16, 10))

        lid = empty(f'TitoParpado{side}', p, body)
        lid.rotation_euler = r
        tube(f'TitoCeja{side}', [(-.27, -.06, .0), (0, -.10, .012), (.27, -.06, .0)], .043, ink, lid)

        hp, hr = surface(s * .47, 1.93, .02)
        happy = empty(f'TitoFeliz{side}', hp, body)
        happy.rotation_euler = hr
        arc = [(math.cos(a) * .22, .02 - .03 * math.sin(a), math.sin(a) * .17 - .05) for a in np.linspace(math.pi * .97, math.pi * .03, 9)]
        tube(f'TitoArco{side}', arc, .044, ink, happy)

        cp, cr = surface(s * .80, 1.62, -.012)
        ck = ball(f'TitoMejilla{side}', (.165, .03, .125), pink, body, cp, seg=(24, 12))
        ck.rotation_euler = cr

    # pico: rombo redondeado; la mandíbula gira desde atrás y enseña la boca
    bp, _ = surface(0, 1.66)
    beak = empty('TitoPico', (0, bp.y + .06, 1.64), body)
    gem('TitoPicoArriba', (.30, .36, .215), True, orange, beak)
    gem('TitoComisura', (.294, .356, .024), None, mat('TitoComisura', 'E08408', .5), beak)
    jaw = empty('TitoMandibula', (0, .03, -.012), beak)
    gem('TitoPicoAbajo', (.275, .345, .185), False, orange, jaw, (0, -.03, 0))
    gem('TitoBoca', (.215, .275, .012), None, red, jaw, (0, -.03, .002))
    ball('TitoLengua', (.125, .13, .035), tongue, jaw, (0, -.135, .012), seg=(20, 12))
    ball('TitoGarganta', (.215, .10, .13), red, beak, (0, -.03, -.05), seg=(24, 14))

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


MM = 1.8 / 66.6                  # la pantalla del iPhone 17 Pro mide 66.6 mm de ancho y aquí 1.8


def loft(name, levels, material, parent, loc=(0, 0, 0), n=18):
    """Une contornos redondeados [(ancho, alto, radio, y)] de adentro hacia afuera y tapa el último."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for x, z in rounded(w, h, r, n)] for w, h, r, y in levels]
    k = len(rings[0])
    for p, q in zip(rings, rings[1:]):
        for i in range(k):
            bm.faces.new((p[i], p[(i + 1) % k], q[(i + 1) % k], q[i]))
    bm.faces.new(rings[-1])
    o = from_bm(name, bm, material, parent, loc)
    for f in o.data.polygons:
        if len(f.vertices) > 4:
            f.use_smooth = False
    return o


def turned(name, profile, material, parent, loc, seg=48):
    """Pieza de torno alrededor del eje que sale de la espalda: perfil [(radio, altura)]."""
    bm = bmesh.new()
    rings = [[bm.verts.new((max(r, 1e-4) * math.cos(a), y, max(r, 1e-4) * math.sin(a))) for a in (2 * math.pi * i / seg for i in range(seg))] for r, y in profile]
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]))
    return from_bm(name, bm, material, parent, loc)


def build_phone():
    """iPhone 17 Pro con sus medidas reales (71.9 × 150 × 8.75 mm): cuerpo de aluminio de una pieza, meseta de cámaras
    de lado a lado y vidrio trasero embutido. La página encaja su HTML en «Pantalla» (1.8 de ancho, 390 × 844 pt)."""
    W, H = 1.8, 1.8 * 844 / 390
    BW, BH, D = 71.9 * MM, H + (71.9 - 66.6) * MM, 8.75 * MM / 2
    alu = mat('Aluminio', 'DB6430', .42, .30)
    glass = mat('BiselNegro', '060505', .10)
    back = mat('VidrioTrasero', 'E2703A', .36, 0)
    seam = mat('Junta', 'A9481C', .6)
    ring = mat('AroLente', 'E67A44', .22, .55)
    black = mat('LenteNegro', '08080B', .07)
    barrel = mat('LenteTubo', '1B1B22', .35, .3)
    iris = mat('LenteAzul', '10163A', .05)
    band = mat('Antena', 'A84E25', .6)
    root = empty('iPhone')
    X = lambda mm: (mm - 71.9 / 2) * MM          # mm desde la izquierda, visto por delante
    Z = lambda mm: BH / 2 - mm * MM              # mm desde arriba

    slab('Marco', BW, BH, .345, -D, D, .062, alu, root, steps=9)
    slab('Bisel', W + .072, H + .072, .306, -D - .0045, -D + .02, .005, glass, root, steps=2)

    # vidrio trasero embutido, con su junta
    gw, gh, gz = 64 * MM, (150 - 49.6 - 3.7) * MM, Z(49.6) - (150 - 49.6 - 3.7) * MM / 2
    slab('JuntaVidrio', gw + .012, gh + .012, .226, D - .02, D + .0012, .001, seam, root, (0, 0, gz), steps=1)
    slab('EspaldaVidrio', gw, gh, .22, D - .02, D + .0045, .003, back, root, (0, 0, gz), steps=2)

    # meseta: nace del cuerpo con una curva suave y termina en un canto redondeado
    pw, ph, up = 63.6 * MM, 38.6 * MM, .072
    lv = []
    for i in range(13):
        t = i / 12
        rise = t * t * (3 - 2 * t)
        lip = .050 * (1 - t) ** 1.7
        lv.append((pw + 2 * lip, ph + 2 * lip, .285 + lip, D - .004 + (up + .004) * rise))
    lv.append((pw - .02, ph - .02, .275, D + up + .001))
    loft('Camaras', lv, alu, root, (0, 0, Z(4.5) - ph / 2))

    top = D + up
    # el teléfono visto por detrás tiene los lentes a la izquierda: aquí, x positiva
    for mx, mz in ((13.4, 13.7), (13.4, 33.3), (32.1, 23.5)):
        at = (-X(mx), top, Z(mz))
        r = 8.05 * MM
        turned('AroLente', [(r + .012, -.004), (r + .004, .010), (r, .030), (r - .006, .043), (r - .016, .047), (r - .026, .044), (r - .028, .034)], ring, root, at)
        turned('VidrioLente', [(r - .026, .036), (r - .034, .041), (.128, .0425), (.122, .040)], black, root, at)
        turned('TuboLente', [(.124, .041), (.112, .030), (.110, .024), (.094, .024), (.090, .016), (.074, .016)], barrel, root, at)
        turned('CristalLente', [(.076, .015), (.066, .026), (.048, .033), (.026, .037), (0, .038)], iris, root, at)
        turned('FondoLente', [(.040, .0345), (.026, .0385), (0, .0395)], black, root, at, 32)
    fx = -X(58.3)
    turned('Flash', [(3.35 * MM, -.002), (3.35 * MM, .004), (3.1 * MM, .006), (0, .006)], mat('FlashBlanco', 'EFE6D6', .35), root, (fx, top, Z(13.7)), 36)
    turned('FlashCentro', [(1.7 * MM, .0062), (1.5 * MM, .0085), (0, .0095)], mat('FlashAmbar', 'FFE7B0', .25), root, (fx, top, Z(13.7)), 28)
    turned('Lidar', [(3.35 * MM, -.002), (3.35 * MM, .004), (3.1 * MM, .006), (0, .006)], black, root, (fx, top, Z(33.8)), 36)
    turned('Microfono', [(.5 * MM, .0015), (0, .0015)], black, root, (fx, top, Z(23.7)), 14)

    # botones: acción, volumen y, al otro lado, encendido y control de cámara (al ras)
    def button(side, mm, length, width=3.0, out=.55):
        h = length * MM
        o = slab('Boton', width * MM, h, width * MM / 2.01, -out * MM, .02, .008, alu, root, (side * BW / 2, 0, Z(mm)), steps=3)
        o.rotation_euler = (0, 0, side * math.pi / 2)
    button(-1, 34.6, 6.4); button(-1, 48.4, 10.6); button(-1, 62.7, 10.6)
    button(1, 55.6, 17.6); button(1, 99, 13.2, 3.4, .12)

    # líneas de antena: tiras finas que siguen el canto
    bev = .062
    edge = [(bev * (1 - math.sin(a)), -D + bev * (1 - math.cos(a))) for a in (math.pi / 2 * i / 8 for i in range(9))]
    edge += [(i, -y) for i, y in reversed(edge)]
    def strip(pts):
        bm = bmesh.new()
        rows = [[bm.verts.new(p) for p in pair] for pair in pts]
        for p, q in zip(rows, rows[1:]):
            bm.faces.new((p[0], p[1], q[1], q[0]))
        return bm
    e, hb = .0015, .6 * MM
    for side in (-1, 1):
        for mm in (15.8, 134.4):
            from_bm('Antena', strip([[(side * (BW / 2 - i + e), y * 1.004, Z(mm) + d) for d in (-hb, hb)] for i, y in edge]), band, root)

    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, -D - .0055, z)) for x, z in rounded(W, H, .272, 18)])
    from_bm('Pantalla', bm, mat('Pantalla', '1A1210', .4), root, smooth=False)
    print('PANTALLA_Z', D + .0055, 'ALTO', BH, 'BADGE', D + .0045, gz)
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
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_skins=True,
                          export_animations=False, export_cameras=False, export_lights=False, export_image_format='AUTO')
print('GLB', os.path.getsize(OUT) // 1024, 'KB')
