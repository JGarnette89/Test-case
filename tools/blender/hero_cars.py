"""THE GARAGE'S OWN CARS (Jay, 22 December 2026: "For the vehicle models, I need much better quality than the current blender models which are really very basic. I want direct inspiration
from the vehicles coveted by car guys"). A first pass at the new way of building a car, shown to Jay before the twenty-four are built: one smooth body lofted through cross-sections along
its length and rounded by a subdivision surface, real wheels (a tyre with a rounded shoulder and a spoked rim), glass that follows the cabin, and each car's own lamps, grille and details.

Each car is drawn from a real one and copies none: its proportions and its signature details say what it is, its name and badges do not exist (cars.js).
Every body still fits the sim's car, 4.5 by 1.8 m. Profiles are in centimetres from the tail (x 0 at the back, 450 at the front) and from the road; every number is [invented, for Jay].
Usage (Blender as a Python module): python hero_cars.py OUT_DIR [car id ...]   renders OUT_DIR/<id>.png (front three-quarter) and OUT_DIR/<id>-side.png.
"""
import sys, math
import bpy, bmesh
from mathutils import Vector

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/hero"
ONLY = sys.argv[2:]
CM = 0.01
L, HWC = 450.0, 90.0       # length and half width, cm


def lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}


def mat(name, hexstr, metal=0.0, rough=0.5, coat=0.0, emit=None, strength=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(hexstr)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = 0.05
    if emit:
        p.inputs["Emission Color"].default_value = lin(emit)
        p.inputs["Emission Strength"].default_value = strength
    MATS[name] = m
    return m


def setup_mats():
    mat("Paint", "#d8d8d8", 0.35, 0.32, coat=1.0)
    mat("Glass", "#0e1620", 0.2, 0.05)
    mat("Dark", "#16181c", 0.1, 0.55)
    mat("Tire", "#121214", 0.0, 0.85)
    mat("Trim", "#c8ccd2", 1.0, 0.22)
    mat("Head", "#f4f1e8", 0.0, 0.15, emit="#fff4dc", strength=0.6)
    mat("Tail", "#6a0a0a", 0.0, 0.2, emit="#ff2a1a", strength=0.4)
    mat("Stripe", "#f4f2ec", 0.1, 0.35, coat=1.0)


def curve(pts, x):
    """A smooth value through the points (x, v): Catmull-Rom between them, flat past the ends."""
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        (x1, v1), (x2, v2) = pts[i], pts[i + 1]
        if x1 <= x <= x2:
            v0 = pts[i - 1][1] if i > 0 else v1
            v3 = pts[i + 2][1] if i + 2 < len(pts) else v2
            t = (x - x1) / (x2 - x1) if x2 > x1 else 0.0
            t2, t3 = t * t, t * t * t
            return 0.5 * ((2 * v1) + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3)
    return pts[-1][1]


class Mesh:
    def __init__(self, name):
        self.name, self.bm, self.mats = name, bmesh.new(), []

    def mi(self, m):
        m = MATS[m]
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def obj(self, subdiv=0):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self.bm.to_mesh(me)
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        if subdiv:
            mod = ob.modifiers.new("smooth", "SUBSURF")
            mod.levels = mod.render_levels = subdiv
        for p in me.polygons:
            p.use_smooth = True
        return ob


def body(c):
    """The shell: rings of 22 points (11 a side) at stations along x, closed at the nose and the tail, rounded by one level of subdivision surface. Creases hold the
    shoulder line and the sill sharp, so the car keeps its character lines; two points by the centre line carry the stripes as bands of the body itself."""
    M = Mesh(c["id"] + "_body")
    bm = M.bm
    paint, glass, dark, stripe = M.mi("Paint"), M.mi("Glass"), M.mi("Dark"), M.mi("Stripe")
    xr0, xr1, xf1, xf0 = c["glass"]          # rear glass's foot, roof's back, roof's front, windscreen's foot
    th = c.get("tumble", 0.72)
    crown = c.get("crown", 4.0)
    gap = c.get("arch_gap", 4.0)
    wheels = [(x, c["wheel_r"]) for x in c["wheels"]]
    xs = set([0.8, 3.0, 8.0, L - 8.0, L - 3.0, L - 0.8])
    xs |= {x for x in range(18, int(L) - 17, 22)}
    for xw, r in wheels:
        R = r + gap
        xs |= {xw - R - 1, xw - R * 0.6, xw, xw + R * 0.6, xw + R + 1}
    for x in (xr0, xr1, xf1, xf0):
        xs |= {x - 2, x + 2}
    xs = sorted(x for x in xs if 0 < x < L)
    # drop stations closer than 5 cm to the one before
    keep = []
    for x in xs:
        if not keep or x - keep[-1] >= 5:
            keep.append(x)
    xs = keep
    rings = []
    for x in xs:
        zt = curve(c["top"], x)
        zbelt = min(curve(c["belt"], x), zt - crown)
        zb = curve(c["bottom"], x)
        w = HWC * curve(c["width"], x)
        g = max(0.0, min(1.0, (zt - zbelt - crown) / 22.0))
        zsb = zb
        for xw, r in wheels:
            R = r + gap
            if abs(x - xw) < R:
                zsb = max(zsb, r + math.sqrt(R * R - (x - xw) ** 2))
        zsb = min(zsb, zbelt - 6)
        wr = th * w
        gy6 = (1 - g) * 0.72 * w + g * (wr + 0.16 * (0.94 * w - wr))
        gz6 = (1 - g) * (zt - 0.45 * crown) + g * (zbelt + 0.84 * (zt - zbelt))
        gy7 = (1 - g) * 0.42 * w + g * 0.84 * wr
        gz7 = (1 - g) * (zt - 0.12 * crown) + g * (zt - 1.2)
        p = [
            (0.0, zb),
            (0.80 * w, zb if zsb == zb else zsb),
            (0.975 * w, zsb + 0.10 * (zbelt - zsb)),
            (1.00 * w, zsb + 0.50 * (zbelt - zsb)),
            (0.99 * w, zbelt - 0.05 * (zbelt - zb)),
            (0.955 * w, zbelt),
            (gy6, gz6),
            (gy7, gz7),
            (min(22.0, 0.5 * gy7), zt - 0.03 * crown),
            (min(6.0, 0.2 * gy7), zt),
            (0.0, zt),
        ]
        ring = [bm.verts.new(((x - L / 2) * CM, y * CM, z * CM)) for y, z in p]
        ring += [bm.verts.new(((x - L / 2) * CM, -y * CM, z * CM)) for y, z in reversed(p[1:-1])]
        rings.append((x, g, ring))
    n = len(rings[0][2])
    half = (n + 2) // 2 - 1   # 10: the top centre's index
    crease = bm.edges.layers.float.get("crease_edge") or bm.edges.layers.float.new("crease_edge")
    stripes = c.get("stripes")
    for (xa, ga, a), (xb, gb, b) in zip(rings, rings[1:]):
        xm, gm = (xa + xb) / 2, min(ga, gb)
        for k in range(n):
            k1 = (k + 1) % n
            f = bm.faces.new([a[k], b[k], b[k1], a[k1]])
            band = k if k < half else n - 1 - k
            mi = paint
            if band == 0:
                mi = dark
            elif band in (5, 6) and gm > 0.55 and xr1 - 2 < xm < xf1 + 4 and not (c.get("b_pillar") and abs(xm - c["b_pillar"]) < 6):
                mi = glass
            elif band in (7, 8, 9) and gm > 0.4 and (xf1 < xm < xf0 or xr0 < xm < xr1):
                mi = glass
            elif band == 8 and stripes:
                mi = stripe
            f.material_index = mi
        for k in (2, 5):
            for kk in (k, n - k):
                e = bm.edges.get([a[kk], b[kk]])
                if e:
                    e[crease] = c.get("crease", 0.85) if k == 5 else 0.6
    for _, _, ring in (rings[0], rings[-1]):
        f = bm.faces.new(ring)
        f.material_index = paint
        for k in range(len(ring)):
            e = bm.edges.get([ring[k], ring[(k + 1) % len(ring)]])
            if e:
                e[crease] = 0.5
    return M.obj(subdiv=1)


def wheel(c, xw, side):
    """A tyre with rounded shoulders and a rim with spokes, standing at (xw, side)."""
    r, wt = c["wheel_r"], c.get("tyre_w", 24.0)
    inset = c.get("inset", 5.0)
    y0 = side * (HWC - inset)
    M = Mesh(f'{c["id"]}_wheel_{int(xw)}_{side}')
    bm = M.bm
    tyre, rim, dark = M.mi("Tire"), M.mi("Trim"), M.mi("Dark")
    seg = 20
    prof = [(0.70, -0.5), (0.93, -0.5), (1.0, -0.36), (1.0, 0.36), (0.93, 0.5), (0.70, 0.5)]   # (radius share, width share) round the tyre's section
    rings = []
    for rs, ws in prof:
        rings.append([bm.verts.new(((xw - L / 2 + rs * r * math.cos(2 * math.pi * k / seg)) * CM, (y0 + side * ws * wt - side * wt / 2) * CM, (r + rs * r * math.sin(2 * math.pi * k / seg)) * CM)) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]]).material_index = tyre
    # the rim: a dished face, a hub, spokes
    yo = y0 + side * (wt / 2 - wt) + side * (wt - 3)     # just inside the outer face
    rr = 0.70 * r
    outer = rings[-1] if side > 0 else rings[-1]
    hub_c = Vector(((xw - L / 2) * CM, (yo - side * 4) * CM, r * CM))
    dish = [bm.verts.new(((xw - L / 2 + 0.62 * r * math.cos(2 * math.pi * k / seg)) * CM, (yo - side * 2.5) * CM, (r + 0.62 * r * math.sin(2 * math.pi * k / seg)) * CM)) for k in range(seg)]
    for k in range(seg):
        bm.faces.new([outer[k], outer[(k + 1) % seg], dish[(k + 1) % seg], dish[k]]).material_index = rim
    hub = bm.verts.new(hub_c)
    for k in range(seg):
        bm.faces.new([dish[k], dish[(k + 1) % seg], hub]).material_index = dark
    spokes = c.get("spokes", 5)
    for s in range(spokes):
        a = 2 * math.pi * s / spokes + math.pi / 2
        ca, sa = math.cos(a), math.sin(a)
        wv = 0.11 * r
        pts = []
        for rad, half in ((0.12 * r, wv * 0.8), (0.60 * r, wv)):
            for sgn in (-1, 1):
                pts.append((xw - L / 2 + rad * ca - sgn * half * sa, r + rad * sa + sgn * half * ca))
        v = [bm.verts.new((px * CM, (yo - side * 1.0) * CM, pz * CM)) for px, pz in (pts[0], pts[1], pts[3], pts[2])]
        v2 = [bm.verts.new((px * CM, (yo - side * 3.5) * CM, pz * CM)) for px, pz in (pts[0], pts[1], pts[3], pts[2])]
        bm.faces.new(v).material_index = rim
        for k in range(4):
            bm.faces.new([v[k], v[(k + 1) % 4], v2[(k + 1) % 4], v2[k]]).material_index = rim
    cap = [bm.verts.new(((xw - L / 2 + 0.1 * r * math.cos(2 * math.pi * k / 10)) * CM, (yo - side * 0.5) * CM, (r + 0.1 * r * math.sin(2 * math.pi * k / 10)) * CM)) for k in range(10)]
    bm.faces.new(cap).material_index = rim
    # a dark disc behind, so the arch never shows through
    back = [bm.verts.new(((xw - L / 2 + 0.9 * r * math.cos(2 * math.pi * k / seg)) * CM, (y0 - side * wt * 0.45) * CM, (r + 0.9 * r * math.sin(2 * math.pi * k / seg)) * CM)) for k in range(seg)]
    bm.faces.new(back).material_index = dark
    return M.obj()


def box(M, m, x0, x1, y0, y1, z0, z1):
    bm, i = M.bm, M.mi(m)
    c = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    v = [bm.verts.new(((x - L / 2) * CM, y * CM, z * CM)) for x, y, z in c]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[k] for k in f]).material_index = i


def disc_x(M, m, x, y, z, r, seg=16, out=1):
    """A round lamp facing along x (out=1 forward, -1 back)."""
    bm, i = M.bm, M.mi(m)
    v = [bm.verts.new(((x - L / 2) * CM, (y + r * math.cos(2 * math.pi * k / seg)) * CM, (z + r * math.sin(2 * math.pi * k / seg)) * CM)) for k in range(seg)]
    f = bm.faces.new(v if out > 0 else list(reversed(v)))
    f.material_index = i


def details(c):
    """The face and the back: grille, lamps, bumpers' trim, and each car's own details (stripes, scoops, wings, exhausts, mirrors)."""
    M = Mesh(c["id"] + "_details")
    nose_z, tail_z = curve(c["top"], L - 1), curve(c["top"], 1)
    nw, tw = HWC * curve(c["width"], L - 1), HWC * curve(c["width"], 1)
    zb_f, zb_r = curve(c["bottom"], L - 1), curve(c["bottom"], 1)
    f = c["face"]
    # the grille: a dark panel across the nose
    gz0, gz1 = f["grille"]
    box(M, "Dark", L - 0.4, L + 0.35, -f["grille_w"] * nw, f["grille_w"] * nw, gz0, gz1)
    # headlamps
    for s in (1, -1):
        if f["head"] == "round":
            for dy in f.get("head_y", (0.62,)):
                disc_x(M, "Trim", L + 0.7, s * dy * nw, f["head_z"], f["head_r"] + 1.2)
                disc_x(M, "Head", L + 0.9, s * dy * nw, f["head_z"], f["head_r"])
        elif f["head"] == "slim":
            box(M, "Head", L - 1.5, L + 0.8, s * f["head_y0"] * nw, s * f["head_y1"] * nw, f["head_z"] - f["head_h"] / 2, f["head_z"] + f["head_h"] / 2)
        elif f["head"] == "popup":
            box(M, "Paint", L - 30, L - 6, s * 0.48 * nw, s * 0.86 * nw, nose_z - 0.5, nose_z + 1.5)
            box(M, "Head", L + 0.0, L + 0.8, s * 0.55 * nw, s * 0.85 * nw, f["head_z"] - 1.2, f["head_z"] + 1.2)
    # tail lamps
    t = c["tail"]
    for s in (1, -1):
        if t["kind"] == "bar":
            box(M, "Tail", -0.8, 1.0, s * 0.10 * tw, s * 0.92 * tw, t["z"] - t["h"] / 2, t["z"] + t["h"] / 2)
        elif t["kind"] == "round":
            for dy in t.get("y", (0.45, 0.75)):
                disc_x(M, "Tail", -0.9, s * dy * tw, t["z"], t["r"], out=-1)
        elif t["kind"] == "blocks":
            box(M, "Tail", -0.8, 1.0, s * 0.35 * tw, s * 0.92 * tw, t["z"] - t["h"] / 2, t["z"] + t["h"] / 2)
    # bumpers: a chrome or dark lip at each end
    bmat = c.get("bumper", "Trim")
    if bmat:
        box(M, bmat, L - 2.0, L + 1.4, -0.92 * nw, 0.92 * nw, zb_f + 6, zb_f + 11)
        box(M, bmat, -1.4, 2.0, -0.92 * tw, 0.92 * tw, zb_r + 6, zb_r + 11)
    # mirrors on the doors' front corner
    xm = c["glass"][3] - 14
    zm = min(curve(c["belt"], xm), curve(c["top"], xm) - c.get("crown", 4.0)) + 2
    wm = 0.94 * HWC * curve(c["width"], xm)
    for s in (1, -1):
        box(M, "Paint", xm - 2, xm + 2, s * (wm - 4), s * (wm + 4), zm, zm + 3)
        box(M, "Paint", xm - 6, xm + 2, s * (wm + 3), s * (wm + 10), zm + 1, zm + 8)
    # a hood scoop / bulge
    if c.get("scoop"):
        x0, x1, h = c["scoop"]
        z = curve(c["top"], (x0 + x1) / 2)
        box(M, "Paint", x0, x1, -18, 18, z - 2, z + h)
        box(M, "Dark", x1 - 1, x1 + 0.5, -15, 15, z + 1, z + h - 1)
    # a wing or a spoiler: (x0, x1, z, posts)
    if c.get("wing"):
        x0, x1, z, posts = c["wing"]
        box(M, "Dark" if posts else "Paint", x0, x1, -0.86 * tw, 0.86 * tw, z, z + 2.5)
        if posts:
            for s in (1, -1):
                box(M, "Dark", x0 + 3, x0 + 9, s * 0.55 * tw, s * 0.6 * tw, curve(c["top"], x0 + 6) - 2, z)
    # exhausts
    for y, r in c.get("exhausts", ()):
        disc_x(M, "Trim", -1.2, y, zb_r + 10, r, out=-1)
        disc_x(M, "Dark", -1.4, y, zb_r + 10, r * 0.7, out=-1)
    # side vents or intakes (mid-engine cars)
    if c.get("intakes"):
        x0, x1, z0, z1 = c["intakes"]
        for s in (1, -1):
            w = HWC * curve(c["width"], (x0 + x1) / 2)
            box(M, "Dark", x0, x1, s * (w - 3), s * (w + 0.6), z0, z1)
    return M.obj()


# THE SAMPLE: two of America's eight, to settle the look with Jay before the rest.
CARS = {
    # Gale: drawn from a '69 Camaro. Long hood, short deck, a sharp crease along the hips, round lamps set in a full-width grille, a cowl-induction bulge, stripes, a lip spoiler.
    "gale": dict(
        id="gale", paint="#e8742a",
        top=[(0, 60), (5, 90), (40, 96), (100, 98), (122, 110), (150, 126), (205, 128), (238, 116), (270, 98), (360, 95), (430, 93), (447, 91), (450, 86)],
        belt=[(0, 90), (40, 95), (130, 93), (260, 91), (440, 90), (450, 86)],
        bottom=[(0, 30), (20, 22), (430, 21), (450, 28)],
        width=[(0, 0.90), (15, 0.96), (82, 1.0), (150, 0.97), (250, 0.955), (362, 0.985), (430, 0.95), (450, 0.88)],
        glass=(112, 150, 205, 262), tumble=0.74, crown=4.0,
        wheels=(82, 362), wheel_r=33, tyre_w=26, spokes=5,
        face=dict(grille=(60, 80), grille_w=0.92, head="round", head_z=70, head_r=7, head_y=(0.66,)),
        tail=dict(kind="blocks", z=80, h=11),
        stripes=True, scoop=(300, 380, 4), wing=(0, 14, 99, False), exhausts=((-34, 4.5), (34, 4.5)),
    ),
    # Supercell: drawn from a Ford GT. Mid-engine, a cab set forward, long flying buttresses and a tail cut off square, lamps swept back, big side intakes, round tail lamps, a centre stripe pair.
    "supercell": dict(
        id="supercell", paint="#2f63c8",
        top=[(0, 70), (6, 96), (60, 102), (120, 106), (175, 112), (215, 114), (265, 110), (315, 86), (390, 74), (440, 64), (450, 48)],
        belt=[(0, 96), (60, 100), (175, 96), (300, 82), (400, 72), (450, 60)],
        bottom=[(0, 22), (20, 12), (430, 11), (450, 22)],
        width=[(0, 0.93), (20, 0.99), (110, 1.0), (200, 0.97), (300, 0.985), (420, 0.95), (450, 0.80)],
        glass=(165, 190, 262, 315), tumble=0.62, crown=3.0,
        wheels=(78, 362), wheel_r=34, tyre_w=28, spokes=10,
        face=dict(grille=(20, 32), grille_w=0.55, head="slim", head_z=40, head_h=4, head_y0=0.50, head_y1=0.86),
        tail=dict(kind="round", z=78, r=6.5, y=(0.62, 0.82)),
        stripes=True, intakes=(120, 175, 36, 70), wing=(2, 22, 104, False), exhausts=((-12, 5.5), (12, 5.5)), bumper=None,
    ),
}


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


def render(c, objs):
    sc = bpy.context.scene
    paint = MATS["Paint"].copy()
    paint.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin(c["paint"])
    for ob in objs:
        for k, m in enumerate(ob.data.materials):
            if m == MATS["Paint"]:
                ob.data.materials[k] = paint
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(mat("Floor", "#2a2d33", 0.0, 0.35))
    for name, energy, rot in (("key", 3.5, (50, 0, -40)), ("fill", 1.2, (65, 0, 140))):
        sun = bpy.data.lights.new(name, "SUN")
        sun.energy = energy
        sun.angle = math.radians(8)
        so = bpy.data.objects.new(name, sun)
        so.rotation_euler = tuple(math.radians(a) for a in rot)
        sc.collection.objects.link(so)
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = lin("#9fb3c8")
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
    sc.world = w
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 48
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900
    for suffix, at, lens in (("", (6.2, -4.6, 1.9), 50), ("-side", (0.0, -9.5, 1.1), 55), ("-rear", (-6.0, -4.2, 2.6), 50)):
        cam.lens = lens
        co.location = at
        co.rotation_euler = (Vector((0, 0, 0.55)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{OUT}/{c['id']}{suffix}.png"
        bpy.ops.render.render(write_still=True)
        print("rendered", sc.render.filepath)


def main():
    import os
    os.makedirs(OUT, exist_ok=True)
    for cid, c in CARS.items():
        if ONLY and cid not in ONLY:
            continue
        clear()
        MATS.clear()
        setup_mats()
        objs = [body(c), details(c)] + [wheel(c, xw, s) for xw in c["wheels"] for s in (1, -1)]
        tris = 0
        dg = bpy.context.evaluated_depsgraph_get()
        for ob in objs:
            me = ob.evaluated_get(dg).to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            ob.evaluated_get(dg).to_mesh_clear()
        print(cid, "triangles", tris)
        render(c, objs)


if __name__ == "__main__":
    main()
