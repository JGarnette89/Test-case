"""THE GARAGE'S OWN CARS, built to CAR-DESIGN.md (Jay, 22 December 2026: "Keep refining the models. Work to create a clear design philosophy that encompasses all the details that
go into designing cars in real life. We do NOT want our models to look like shiny toys"; "Make sure to think about how the car actually works when designing it, where do the upgrades
attach to? Which visible parts may change (spoilers, customization)?").

Each car is built in the guide's order: its sheet (layout, proportion, the real car it is drawn from), the body's surfaces (one shell lofted through cross-sections, rounded by a
subdivision surface, creased at the shoulder and the sill), its graphics (glass with a black frame, pillars), its construction (panel gaps, a bumper line), face and tail (lamps with a
bezel, a reflector and a lens; a grille set back in its frame), details (handles, mirrors on stalks, wipers, plate recesses), and its MOUNTING POINTS (CAR-DESIGN.md section 9), where
every part that can change is built: engine_top, intake_front, intake_side, exhaust, hubs (wheels and brakes), stance, front_lip, sills, rear_deck, rear_valance.

Profiles are in centimetres from the tail (x 0 at the back, 450 at the front) and from the road; every number is [invented, for Jay].
Usage (Blender as a Python module): python hero_cars.py OUT_DIR [car id ...]
  renders OUT_DIR/<id>-stock.png, -stock-side.png, -stock-rear.png and OUT_DIR/<id>-race.png, -race-rear.png (every slot at race grade), and writes OUT_DIR/measure.json.
"""
import sys, math, json, os
import bpy, bmesh
from mathutils import Vector

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/hero"
ONLY = sys.argv[2:]
CM = 0.01
L, HWC = 450.0, 90.0       # the sim's car: length and half width, cm


def lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}


def mat(name, hexstr, metal=0.0, rough=0.5, coat=0.0, coat_rough=0.08, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(hexstr)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = coat_rough
    if emit:
        p.inputs["Emission Color"].default_value = lin(emit)
        p.inputs["Emission Strength"].default_value = strength
    MATS[name] = m
    return m


def setup_mats(c):
    """CAR-DESIGN.md section 8: each surface its own finish. Paint reflects but is not a mirror; trim is satin; rubber is matte and not pure black; chrome only where the era used it."""
    MATS.clear()
    metallic = c.get("metallic", False)
    mat("Paint", c["paint"], 0.55 if metallic else 0.0, 0.38 if metallic else 0.42, coat=0.55, coat_rough=0.12)
    mat("Stripe", c.get("stripe_color", "#ece9e1"), 0.0, 0.42, coat=0.55, coat_rough=0.12)
    mat("Satin", "#1d1f22", 0.0, 0.55)
    mat("Gap", "#08090a", 0.0, 0.8)
    mat("Under", "#141516", 0.0, 0.9)
    mat("Glass", "#0b1118", 0.0, 0.04)
    mat("Chrome", "#d8dade", 1.0, 0.12)
    mat("Alloy", c.get("wheel_color", "#9ea3a8"), 1.0, 0.32)
    mat("Tire", "#232325", 0.0, 0.88)
    mat("Disc", "#6d6f72", 1.0, 0.42)
    mat("Caliper", c.get("caliper", "#3a3c40"), 0.0, 0.45)
    mat("CaliperRace", "#c8241f", 0.0, 0.4)
    mat("Reflector", "#c9ccd1", 1.0, 0.18)
    mat("Lens", "#e8eef4", 0.0, 0.02)
    mat("Head", "#f6f2e6", 0.0, 0.2, emit="#fff1d6", strength=1.2)
    mat("Tail", "#5a0707", 0.0, 0.25, emit="#ff2416", strength=0.5)
    mat("Amber", "#c77a12", 0.0, 0.3, emit="#ff9a1a", strength=0.3)
    mat("Cooler", "#8e9296", 1.0, 0.35)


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
            return 0.5 * ((2 * v1) + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t * t + (-v0 + 3 * v1 - 3 * v2 + v3) * t * t * t)
    return pts[-1][1]


class Mesh:
    def __init__(self, name):
        self.name, self.bm, self.mats = name, bmesh.new(), []

    def mi(self, m):
        m = MATS[m]
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def v(self, x, y, z):
        return self.bm.verts.new(((x - L / 2) * CM, y * CM, z * CM))

    def obj(self, subdiv=0, smooth=True):
        me = bpy.data.meshes.new(self.name)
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
            p.use_smooth = smooth
        return ob


def box(M, m, x0, x1, y0, y1, z0, z1):
    v = [M.v(*p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    i = M.mi(m)
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        M.bm.faces.new([v[k] for k in f]).material_index = i


def both(M, m, x0, x1, y0, y1, z0, z1):
    box(M, m, x0, x1, y0, y1, z0, z1)
    box(M, m, x0, x1, -y1, -y0, z0, z1)


def ring_x(M, x, y, z, r, seg):
    return [M.v(x, y + r * math.cos(2 * math.pi * k / seg), z + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]


def tube_x(M, m, x0, x1, y, z, r0, r1=None, seg=12, cap0=True, cap1=True, capm=None):
    """A round tube along x (a lamp's housing, an exhaust tip, a reflector's cup)."""
    a, b = ring_x(M, x0, y, z, r0, seg), ring_x(M, x1, y, z, r1 if r1 is not None else r0, seg)
    i = M.mi(m)
    for k in range(seg):
        M.bm.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]]).material_index = i
    if cap0:
        M.bm.faces.new(list(reversed(a))).material_index = M.mi(capm or m)
    if cap1:
        M.bm.faces.new(b).material_index = M.mi(capm or m)


# ---------------------------------------------------------------- the body

def stations(c):
    xr0, xr1, xf1, xf0 = c["glass"]
    xs = {0.8, 3.0, 8.0, L - 8.0, L - 3.0, L - 0.8}
    xs |= {x for x in range(18, int(L) - 17, 30)}
    for xw in c["wheels"]:
        R = c["wheel_r"] + c["arch_gap"]
        xs |= {xw - R - 1, xw - R * 0.62, xw - R * 0.25, xw + R * 0.25, xw + R * 0.62, xw + R + 1}
    for x in (xr0, xr1, xf1, xf0):
        xs |= {x - 2, x + 2}
    gaps = []
    for x in c["doors"] + [c["hood_gap"], c["deck_gap"]]:
        gaps.append(x)
        xs |= {x - 0.45, x + 0.45, x - 5, x + 5}
    xs = sorted(x for x in xs if 0 < x < L)
    keep = []
    for x in xs:
        if not keep or x - keep[-1] >= 0.8:
            keep.append(x)
    return keep, gaps


def section(c, x, drop):
    """The half section at x (y, z), from the centre underneath, round the side and the cabin, to the centre on top: CAR-DESIGN.md section 3."""
    zt = curve(c["top"], x) - drop
    zbelt = min(curve(c["belt"], x) - drop, zt - c["crown"])
    zb = curve(c["bottom"], x) - drop
    w = HWC * curve(c["width"], x)
    g = max(0.0, min(1.0, (zt - zbelt - c["crown"]) / 22.0))
    zsb = zb
    for xw in c["wheels"]:
        R = c["wheel_r"] + c["arch_gap"]
        if abs(x - xw) < R:
            zsb = max(zsb, c["wheel_r"] - drop + math.sqrt(R * R - (x - xw) ** 2))
    zsb = min(zsb, zbelt - 6)
    wr = c["tumble"] * w
    gy6 = (1 - g) * 0.74 * w + g * (wr + 0.16 * (0.94 * w - wr))
    gz6 = (1 - g) * (zt - 0.45 * c["crown"]) + g * (zbelt + 0.84 * (zt - zbelt))
    gy7 = (1 - g) * 0.44 * w + g * 0.84 * wr
    gz7 = (1 - g) * (zt - 0.12 * c["crown"]) + g * (zt - 1.2)
    tuck = c.get("tuck", 0.90)
    return [
        (0.0, zb),
        (tuck * w, zb if zsb == zb else zsb),
        (0.99 * w, zsb + 0.05 * (zbelt - zsb)),
        (1.00 * w, zsb + c.get("waist", 0.50) * (zbelt - zsb)),
        (0.99 * w, zbelt - 0.05 * (zbelt - zb)),
        (0.955 * w, zbelt),
        (0.94 * w, zbelt + 0.5),
        (gy6, gz6),
        (gy7, gz7),
        (min(22.0, 0.5 * gy7), zt - 0.03 * c["crown"]),
        (min(6.0, 0.2 * gy7), zt),
        (0.0, zt),
    ], g


def surf_z(c, x, y, drop):
    """The height of the body's upper surface at (x, y), from its section (the points from the shoulder to the centre)."""
    p, _ = section(c, x, drop)
    top = p[5:]
    y = abs(y)
    for (ya, za), (yb, zb) in zip(top, top[1:]):
        if yb <= y <= ya:
            return za + (zb - za) * (ya - y) / (ya - yb) if ya > yb else za
    return top[-1][1] if y < top[-1][0] else top[0][1]


def body(c, drop):
    """The shell (CAR-DESIGN.md sections 3, 4 and 6): rings of 22 points at stations along x, closed at the nose and the tail, one level of subdivision surface. Creases keep the
    shoulder and the sill crisp; the frame round the glass and the panel gaps (doors, hood, deck) are bands of the shell itself."""
    M = Mesh(c["id"] + "_body")
    paint, glass, satin, gap, under, stripe = (M.mi(m) for m in ("Paint", "Glass", "Satin", "Gap", "Under", "Stripe"))
    xr0, xr1, xf1, xf0 = c["glass"]
    xs, gaps = stations(c)
    rings = []
    for x in xs:
        p, g = section(c, x, drop)
        ring = [M.v(x, y, z) for y, z in p] + [M.v(x, -y, z) for y, z in reversed(p[1:-1])]
        rings.append((x, g, ring))
    n = len(rings[0][2])
    half = 11
    crease = M.bm.edges.layers.float.get("crease_edge") or M.bm.edges.layers.float.new("crease_edge")
    hood = (c["hood_gap"], L - 6)
    deck = (6, c["deck_gap"])
    for (xa, ga, a), (xb, gb, b) in zip(rings, rings[1:]):
        xm, gm = (xa + xb) / 2, min(ga, gb)
        at_gap = any(abs(xm - x) < 0.5 for x in gaps)
        door_gap = any(abs(xm - x) < 0.5 for x in c["doors"])
        for k in range(n):
            k1 = (k + 1) % n
            f = M.bm.faces.new([a[k], b[k], b[k1], a[k1]])
            band = k if k < half else n - 1 - k
            mi = paint
            cabin = gm > 0.55 and xr1 - 2 < xm < xf1 + 4
            sg0, sg1 = c["side_glass"]
            side = gm > 0.35 and sg0 < xm < sg1
            if band == 0:
                mi = under
            elif band == 6 and side:
                mi = satin if (c.get("b_pillar") and abs(xm - c["b_pillar"]) < 4) else glass
            elif band in (8, 9, 10) and gm > 0.4 and (xf1 < xm < xf0 or xr0 < xm < xr1):
                mi = glass
            elif band == 5 and side:
                mi = satin
            elif band == 5 and (hood[0] < xm < hood[1] or deck[0] < xm < deck[1]):
                mi = gap
            elif door_gap and 1 <= band <= 4:
                mi = gap
            elif at_gap and not door_gap and band >= 6 and gm < 0.4:
                mi = gap
            elif band == 9 and c.get("stripes"):
                mi = stripe
            f.material_index = mi
        for k, cr in ((1, 0.8), (2, c.get("sill_crease", 0.7)), (5, c.get("shoulder_crease", 0.9)), (6, 0.6)):
            for kk in (k, n - k):
                e = M.bm.edges.get([a[kk], b[kk]])
                if e:
                    e[crease] = cr
    for _, _, ring in (rings[0], rings[-1]):
        f = M.bm.faces.new(ring)
        f.material_index = paint
        for k in range(len(ring)):
            e = M.bm.edges.get([ring[k], ring[(k + 1) % len(ring)]])
            if e:
                e[crease] = c.get("end_crease", 0.85)
    return M.obj(subdiv=1)


# ---------------------------------------------------------------- wheels and brakes (mount: hubs)

def wheel(c, xw, side, brake_grade):
    """CAR-DESIGN.md section 7: a tire with a rounded shoulder and its era's sidewall, a rim with a barrel and spokes standing off it, lug nuts, and behind the spokes the brake:
    a disc and a caliper that grow with the brake parts. The wheel stays where it is; lowering moves the body down over it."""
    r, wt, rim_share = c["wheel_r"], c["tire_w"], c["rim_share"]
    y_out = side * (HWC * c.get("track", 0.97))
    M = Mesh(f'{c["id"]}_wheel_{int(xw)}_{"l" if side > 0 else "r"}')
    seg = 22
    tire, alloy, dark = M.mi("Tire"), M.mi("Alloy"), M.mi("Under")
    prof = [(rim_share, 0.0), (rim_share + 0.55 * (1 - rim_share), 0.06), (0.96, 0.12), (1.0, 0.28), (1.0, 0.72), (0.96, 0.88), (rim_share + 0.55 * (1 - rim_share), 0.94), (rim_share, 1.0)]

    def pt(rs, ws, k):
        a = 2 * math.pi * k / seg
        return M.v(xw + rs * r * math.cos(a), y_out - side * ws * wt, r + rs * r * math.sin(a))
    rings = [[pt(rs, ws, k) for k in range(seg)] for rs, ws in prof]
    for a_, b_ in zip(rings, rings[1:]):
        for k in range(seg):
            M.bm.faces.new([a_[k], a_[(k + 1) % seg], b_[(k + 1) % seg], b_[k]]).material_index = tire
    rr = rim_share * r
    dish = c.get("dish", 4.0)

    def circ(rad, y):
        return [M.v(xw + rad * math.cos(2 * math.pi * k / seg), y, r + rad * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    lip, barrel, deep = circ(rr, y_out - side * 0.5), circ(0.93 * rr, y_out - side * dish), circ(0.93 * rr, y_out - side * (wt - 2))
    for k in range(seg):
        k1 = (k + 1) % seg
        M.bm.faces.new([rings[0][k], rings[0][k1], lip[k1], lip[k]]).material_index = alloy
        M.bm.faces.new([lip[k], lip[k1], barrel[k1], barrel[k]]).material_index = alloy
        M.bm.faces.new([barrel[k], barrel[k1], deep[k1], deep[k]]).material_index = dark
    M.bm.faces.new(deep).material_index = dark
    disc_r = rr * (0.70 + 0.07 * brake_grade)
    yd = y_out - side * (dish + 2.5)
    M.bm.faces.new([M.v(xw + disc_r * math.cos(2 * math.pi * k / 18), yd, r + disc_r * math.sin(2 * math.pi * k / 18)) for k in range(18)]).material_index = M.mi("Disc")
    ca = math.radians(c.get("caliper_at", 20))
    cal_m = "CaliperRace" if brake_grade >= 2 else "Caliper"
    cr = disc_r * 0.92
    cx, cz = xw + cr * math.cos(ca), r + cr * math.sin(ca)
    ch = 0.18 * disc_r + 1.5 * brake_grade
    box(M, cal_m, cx - ch, cx + ch, min(yd, yd - side * 3.5), max(yd, yd - side * 3.5), cz - 0.6 * ch, cz + 0.6 * ch)
    yf = y_out - side * dish * 0.5
    hub_r = 0.20 * rr
    M.bm.faces.new([M.v(xw + hub_r * math.cos(2 * math.pi * k / 12), yf - side * 0.8, r + hub_r * math.sin(2 * math.pi * k / 12)) for k in range(12)]).material_index = alloy
    n_sp, sw = c.get("spokes", 5), c.get("spoke_w", 0.16)
    for s in range(n_sp):
        a = 2 * math.pi * s / n_sp + math.pi / 2
        ca_, sa_ = math.cos(a), math.sin(a)
        quad = []
        for rad, half in ((hub_r * 0.9, sw * rr * 0.55), (0.95 * rr, sw * rr * 0.5)):
            for sg in (-1, 1):
                quad.append((xw + rad * ca_ - sg * half * sa_, r + rad * sa_ + sg * half * ca_))
        quad = [quad[0], quad[1], quad[3], quad[2]]
        front = [M.v(px, yf - side * (0.8 if i < 2 else 0.0), pz) for i, (px, pz) in enumerate(quad)]
        back = [M.v(px, yf - side * 3.0, pz) for px, pz in quad]
        M.bm.faces.new(front).material_index = alloy
        for k in range(4):
            M.bm.faces.new([front[k], front[(k + 1) % 4], back[(k + 1) % 4], back[k]]).material_index = alloy
    for s in range(c.get("lugs", 5)):
        a = 2 * math.pi * s / c.get("lugs", 5)
        lx, lz = xw + 0.12 * rr * math.cos(a), r + 0.12 * rr * math.sin(a)
        box(M, "Chrome", lx - 0.7, lx + 0.7, min(yf - side * 0.9, yf - side * 1.8), max(yf - side * 0.9, yf - side * 1.8), lz - 0.7, lz + 0.7)
    return M.obj(smooth=True)


# ---------------------------------------------------------------- face, tail and details

def nose_w(c, x=L - 1):
    return HWC * curve(c["width"], x)


def lamps(M, c, drop):
    f, t = c["face"], c["tail"]
    nw, tw = nose_w(c), HWC * curve(c["width"], 1)
    for s in (1, -1):
        if f["head"] == "round":
            for dy in f["head_y"]:
                y, z, r = s * dy * nw, f["head_z"] - drop, f["head_r"]
                tube_x(M, "Chrome", L - 1.5, L + 0.9, y, z, r + 1.4, r + 1.1, seg=16, cap0=False, cap1=False)
                tube_x(M, "Reflector", L - 2.5, L + 0.2, y, z, r, r * 0.95, seg=16, cap0=True, cap1=False)
                tube_x(M, "Head", L - 0.6, L + 0.5, y, z, r * 0.42, seg=12)
                tube_x(M, "Lens", L + 0.5, L + 0.7, y, z, r * 0.98, seg=16, cap0=False, cap1=True)
        elif f["head"] == "slim":
            # a lamp laid flush into the top of the front fender: a strip of faces that follows the body's own section, a satin bezel round a clear lens
            xa, xb = f["head_x"]
            n_seg = max(2, int((xb - xa) // 3))
            ys = (f["head_y0"], f["head_y0"] + 0.04, f["head_y1"] - 0.04, f["head_y1"])
            rows = []
            for k in range(n_seg + 1):
                xx = xa + (xb - xa) * k / n_seg
                w = HWC * curve(c["width"], xx)
                rows.append([M.v(xx, s * yy * w, surf_z(c, xx, yy * w, drop) + 0.7) for yy in ys])
            for k in range(n_seg):
                for j in range(3):
                    quad = [rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]]
                    mid = 0.2 < k / n_seg < 0.8
                    M.bm.faces.new(quad).material_index = M.mi("Satin" if j != 1 else ("Lens" if mid else "Head"))
            for k in (0.35, 0.6):
                xx = xa + (xb - xa) * k
                w = HWC * curve(c["width"], xx)
                yy = (f["head_y0"] + f["head_y1"]) / 2 * w
                tube_x(M, "Reflector", xx - 2, xx + 2, s * yy, surf_z(c, xx, yy, drop) - 0.4, 2.2, seg=12, cap0=False, cap1=True)
        if c.get("markers"):
            box(M, "Amber", L - 16, L - 9, s * (nw - 0.5), s * (nw + 0.4), f["head_z"] - drop - 6, f["head_z"] - drop - 3)
    for s in (1, -1):
        if t["kind"] == "blocks":
            y0, y1 = t["y"]
            box(M, "Chrome", -0.9, 0.9, s * (y0 * tw - 0.8), s * (y1 * tw + 0.8), t["z"] - drop - t["h"] / 2 - 0.8, t["z"] - drop + t["h"] / 2 + 0.8)
            for k in range(2):
                ya, yb = y0 + (y1 - y0) * k / 2, y0 + (y1 - y0) * (k + 1) / 2
                box(M, "Tail", -1.2, 0.5, s * (ya * tw + 0.6), s * (yb * tw - 0.6), t["z"] - drop - t["h"] / 2, t["z"] - drop + t["h"] / 2)
        elif t["kind"] == "round":
            for dy in t["y"]:
                y, z, r = s * dy * tw, t["z"] - drop, t["r"]
                tube_x(M, "Satin", -1.2, 1.2, y, z, r + 1.2, seg=16, cap0=False, cap1=False)
                tube_x(M, "Tail", -1.0, 0.8, y, z, r, seg=16, cap0=True, cap1=False)
                tube_x(M, "Lens", -1.4, -1.0, y, z, r * 0.4, seg=10, cap0=True, cap1=False)


def grille(M, c, drop, cooler):
    """The grille: a frame, set back, with bars; through it, a turbo's intercooler (mount intake_front)."""
    f = c["face"]
    nw = nose_w(c)
    z0, z1 = f["grille"]
    z0, z1 = z0 - drop, z1 - drop
    gw = f["grille_w"] * nw
    fm = f.get("grille_frame", "Satin")
    box(M, fm, L - 0.5, L + 0.7, -gw - 1.2, gw + 1.2, z1, z1 + 1.2)
    box(M, fm, L - 0.5, L + 0.7, -gw - 1.2, gw + 1.2, z0 - 1.2, z0)
    box(M, "Gap", L - 3.5, L - 2.5, -gw, gw, z0, z1)
    if cooler:
        for k in range(8):
            zz = z0 + (z1 - z0) * (k + 0.5) / 8
            box(M, "Cooler", L - 3.0, L - 2.2, -gw * 0.85, gw * 0.85, zz - 0.35, zz + 0.35)
    nb = f.get("bars", 4)
    for k in range(nb):
        zz = z0 + (z1 - z0) * (k + 1) / (nb + 1)
        box(M, f.get("bar_mat", "Satin"), L - 1.4, L + 0.2, -gw, gw, zz - 0.45, zz + 0.45)
    for yy in f.get("vbars", ()):
        box(M, f.get("bar_mat", "Satin"), L - 1.4, L + 0.2, yy * gw - 0.5, yy * gw + 0.5, z0, z1)


def details(c, drop):
    M = Mesh(c["id"] + "_details")
    zbf, zbr = curve(c["bottom"], L - 1) - drop, curve(c["bottom"], 1) - drop
    nw, tw = nose_w(c), HWC * curve(c["width"], 1)
    xr0, xr1, xf1, xf0 = c["glass"]
    if c.get("bumper") == "chrome":
        box(M, "Chrome", L - 3, L + 1.6, -0.94 * nw, 0.94 * nw, zbf + 9, zbf + 14)
        both(M, "Chrome", L - 14, L - 2, 0.86 * nw, 0.95 * nw, zbf + 9, zbf + 14)
        box(M, "Chrome", -1.6, 3, -0.94 * tw, 0.94 * tw, zbr + 12, zbr + 17)
        both(M, "Chrome", 2, 14, 0.86 * tw, 0.95 * tw, zbr + 12, zbr + 17)
    else:
        box(M, "Gap", L - 0.5, L + 0.25, -0.9 * nw, 0.9 * nw, zbf + 16, zbf + 16.5)
        box(M, "Gap", -0.25, 0.5, -0.9 * tw, 0.9 * tw, zbr + 20, zbr + 20.5)
    pz = c.get("plate_z", (curve(c["bottom"], L - 1) + 20, curve(c["bottom"], 1) + 24))
    box(M, "Satin", L - 0.4, L + 0.4, -15, 15, pz[0] - drop - 7, pz[0] - drop + 7)
    box(M, "Satin", -0.4, 0.4, -15, 15, pz[1] - drop - 7, pz[1] - drop + 7)
    lamps(M, c, drop)
    xm = xf0 - c.get("mirror_back", 16)
    zm = min(curve(c["belt"], xm), curve(c["top"], xm) - c["crown"]) - drop + 2
    wm = 0.94 * HWC * curve(c["width"], xm)
    for s in (1, -1):
        mm = c.get("mirror_mat", "Paint")
        box(M, "Satin", xm - 2, xm + 2, min(s * (wm - 2), s * (wm + 4)), max(s * (wm - 2), s * (wm + 4)), zm - 0.5, zm + 1)
        box(M, mm, xm - 1.2, xm + 1.2, min(s * (wm + 1), s * (wm + 5)), max(s * (wm + 1), s * (wm + 5)), zm, zm + 3)
        mr = c.get("mirror_r", 3.6)
        tube_x(M, mm, xm - 6, xm + 0.5, s * (wm + 5 + mr * 0.6), zm + 3 + mr * 0.7, mr * 0.92, mr * 0.65, seg=12, cap0=False, cap1=True)
        tube_x(M, "Glass", xm - 6.4, xm - 6, s * (wm + 5 + mr * 0.6), zm + 3 + mr * 0.7, mr * 0.85, seg=12, cap0=True, cap1=False)
    xd = c["doors"]
    for s in (1, -1):
        xh = xd[0] + 10
        wh = HWC * curve(c["width"], xh) * 0.99
        zh = curve(c["belt"], xh) - drop - 7
        box(M, c.get("handle_mat", "Chrome"), xh - 5, xh + 5, min(s * (wh - 0.2), s * (wh + 0.6)), max(s * (wh - 0.2), s * (wh + 0.6)), zh - 0.9, zh + 0.9)
    if c.get("fuel"):
        xfu, zfu, sfu = c["fuel"]
        wf = HWC * curve(c["width"], xfu) * 0.99
        box(M, "Gap", xfu - 4, xfu + 4, min(sfu * (wf - 0.1), sfu * (wf + 0.25)), max(sfu * (wf - 0.1), sfu * (wf + 0.25)), zfu - drop - 4, zfu - drop + 4)
    zw = curve(c["top"], xf0 - 2) - drop + 0.4
    for yy in (-12, 30):
        box(M, "Satin", xf0 - 3, xf0 - 1.5, yy - 22, yy + 22, zw, zw + 0.8)
    if c.get("antenna"):
        xa = c["antenna"]
        za = curve(c["top"], xa) - drop
        wa = 0.8 * HWC * curve(c["width"], xa)
        box(M, "Chrome", xa - 0.2, xa + 0.2, wa - 0.2, wa + 0.2, za, za + 70)
    return M


# ---------------------------------------------------------------- the parts on their mounts (CAR-DESIGN.md section 9)

def mounts(c):
    """Where each part attaches, measured from the car's own lines (cm, stock height)."""
    xr0, xr1, xf1, xf0 = c["glass"]
    if c["layout"] == "front":
        xe = (xf0 + L) / 2
    elif c["layout"] == "mid":
        xe = (c["deck_gap"] + xr0) / 2
    else:
        xe = 30
    return {
        "engine_top": (xe, 0, curve(c["top"], xe)),
        "intake_front": (L, 0, sum(c["face"]["grille"]) / 2),
        "exhaust": (0, 0, curve(c["bottom"], 1) + 9),
        "front_lip": (L, 0, curve(c["bottom"], L - 1)),
        "sills": (c["wheels"][0], c["wheels"][1], curve(c["bottom"], (c["wheels"][0] + c["wheels"][1]) / 2)),
        "rear_deck": (c["rear_deck"][0], 0, curve(c["top"], c["rear_deck"][0])),
        "rear_valance": (0, 0, curve(c["bottom"], 1)),
        "hubs": [(x, c["wheel_r"]) for x in c["wheels"]],
    }


def parts(c, ups, drop):
    """Every part that can change, built on its mount for the grade fitted (ups: engine, brakes, handling, 0 to 3); stock parts where nothing replaces them."""
    M = Mesh(c["id"] + "_parts")
    mnt = mounts(c)
    e, h = ups["engine"], ups["handling"]
    xe, _, ze = mnt["engine_top"]
    ze -= drop
    stock_top = c.get("engine_stock")
    if e >= 2 and c["engine"] == "big" and c["layout"] == "front":
        box(M, "Chrome", xe - 12, xe + 12, -14, 14, ze - 1, ze + 10)
        box(M, "Satin", xe - 8, xe + 8, -10, 10, ze + 10, ze + 16)
        box(M, "Gap", xe + 7.8, xe + 8.4, -8, 8, ze + 11, ze + 15)
    elif stock_top == "cowl" or (e >= 1 and c["layout"] == "front"):
        x0, x1, hh = c.get("cowl", (xe - 40, xe + 30, 4))
        z = curve(c["top"], (x0 + x1) / 2) - drop
        box(M, "Paint", x0, x1, -17, 17, z - 2, z + hh)
        box(M, "Satin", x0 - 0.6, x0 + 0.4, -14, 14, z, z + hh - 1)
    if e >= 3 or stock_top == "vents":
        for s in (1, -1):
            for k in range(5):
                xx = (xe if c["layout"] == "front" else c.get("vents_x", L - 40)) + (k - 2) * 6
                zz = curve(c["top"], xx) - drop
                box(M, "Satin", xx - 2, xx + 2, min(s * 20, s * 40), max(s * 20, s * 40), zz - 0.2, zz + 0.6)
    zx = mnt["exhaust"][2] - drop
    if e >= 3:
        for y in (-7, 7):
            tube_x(M, "Chrome", -2.5, 6, y, zx + 4, 5.5, seg=14, cap0=True, cap1=False, capm="Gap")
    else:
        rr = 1.25 if e >= 1 else 1.0
        for y, r in c["exhausts"]:
            tube_x(M, "Chrome", -2.0, 6, y, zx, r * rr, seg=14, cap0=False, cap1=False)
            tube_x(M, "Gap", -1.6, -0.8, y, zx, r * rr * 0.75, seg=12, cap0=True, cap1=False)
    if c.get("intakes"):
        x0, x1, z0, z1 = c["intakes"]
        if e >= 3:
            x0 -= 6
            z1 += 4
        for s in (1, -1):
            for k in range(int((x1 - x0) // 4)):
                xa = x0 + k * 4
                w = HWC * curve(c["width"], xa + 2)
                t = k / max(1, (x1 - x0) // 4 - 1)
                za, zb = z0 - drop + 6 * t, z1 - drop - 4 * t
                box(M, "Gap", xa, xa + 4, min(s * (w - 10), s * (w + 0.4)), max(s * (w - 10), s * (w + 0.4)), za, zb)
                box(M, "Satin", xa, xa + 4, min(s * (w - 0.5), s * (w + 1.0)), max(s * (w - 0.5), s * (w + 1.0)), zb, zb + 1.2)
            w = HWC * curve(c["width"], x1)
            box(M, "Satin", x1, x1 + 1.5, min(s * (w - 1), s * (w + 1.0)), max(s * (w - 1), s * (w + 1.0)), z0 - drop + 6, z1 - drop - 4)
    if c.get("louvres"):
        x0, x1 = c["louvres"]
        for k in range(int((x1 - x0) // 7)):
            xx = x0 + 3 + k * 7
            w = HWC * curve(c["width"], xx)
            zz = curve(c["top"], xx) - drop
            box(M, "Satin", xx - 1.6, xx + 1.6, -0.42 * w, 0.42 * w, zz - 0.4, zz + 0.9)
    zf = mnt["front_lip"][2] - drop
    nw = nose_w(c, L - 6)
    if h >= 3:
        box(M, "Satin", L - 30, L + 6, -0.95 * nw, 0.95 * nw, zf - 1.5, zf)
    elif h >= 1:
        box(M, "Satin", L - 12, L + 2.5, -0.85 * nw, 0.85 * nw, zf - 1.2, zf + 0.4)
    if h >= 2:
        xa, xb, zs = mnt["sills"]
        R = c["wheel_r"] + c["arch_gap"]
        for s in (1, -1):
            for k in range(8):
                xx0 = xa + R + 2 + k * (xb - xa - 2 * R - 4) / 8
                xx1 = xa + R + 2 + (k + 1) * (xb - xa - 2 * R - 4) / 8
                w = HWC * curve(c["width"], (xx0 + xx1) / 2)
                box(M, "Satin", xx0, xx1, min(s * (w * 0.94), s * (w + 1.2)), max(s * (w * 0.94), s * (w + 1.2)), zs - drop - 2, zs - drop + 6)
    x0, x1 = c["rear_deck"]
    zd = curve(c["top"], x0 + 2) - drop
    tw = HWC * curve(c["width"], x0 + 4)
    if h >= 3:
        wz = zd + c.get("wing_h", 24)
        box(M, "Satin", x0 - 2, x0 + 22, -0.9 * tw, 0.9 * tw, wz, wz + 2.2)
        both(M, "Satin", x0 - 4, x0 + 24, 0.9 * tw, 0.9 * tw + 1.2, wz - 6, wz + 6)
        for s in (1, -1):
            box(M, "Satin", x0 + 6, x0 + 14, min(s * 0.48 * tw, s * (0.48 * tw + 1.6)), max(s * 0.48 * tw, s * (0.48 * tw + 1.6)), zd - 1, wz)
    elif h >= 2 or c.get("spoiler") == "ducktail":
        box(M, "Paint", x0, x1, -0.9 * tw, 0.9 * tw, zd - 1, zd + 6)
    elif c.get("spoiler") == "lip":
        box(M, "Paint", x0, x1, -0.86 * tw, 0.86 * tw, zd - 0.5, zd + 3)
    zr = curve(c["bottom"], 24) - drop
    if h >= 3 or c.get("diffuser"):
        rw = HWC * curve(c["width"], 3)
        box(M, "Satin", -1.5, 26, -0.75 * rw, 0.75 * rw, zr - 0.5, zr + 0.5)
        for k in range(6):
            yy = -0.6 * rw + k * 0.24 * rw
            box(M, "Satin", -1.5, 26, yy - 0.5, yy + 0.5, zr, zr + 9)
    return M


# ---------------------------------------------------------------- the cars' sheets (CAR-DESIGN.md section 12)

CARS = {
    # GALE, from a 1969 Camaro. Recognized by: the long hood and short deck; the hips over the rear wheels and the pinch at the doors; round lamps sunk in a full-width
    # grille; the cowl-induction bulge, the stripes, the lip spoiler, chrome bumpers. Front engine, rear drive: a long dash-to-axle. Roof 129, sill 17, 15-inch wheels on tall
    # 60-series tires, a Rally-style five-spoke. Character line: the sharp shoulder from the front fender to the tail.
    "gale": dict(
        id="gale", kind="muscle", layout="front", engine="big", paint="#b8471a", stripe_color="#ebe7dc", wheel_color="#a7abb0",
        top=[(0, 58), (4, 86), (40, 91), (88, 93), (100, 96), (124, 114), (150, 128), (195, 131), (238, 127), (266, 112), (292, 96), (360, 93), (430, 91), (447, 89), (450, 84)],
        belt=[(0, 88), (40, 92), (130, 90), (260, 88), (440, 88), (450, 84)],
        bottom=[(0, 30), (16, 18), (60, 15), (400, 15), (434, 18), (450, 26)],
        width=[(0, 0.90), (14, 0.955), (82, 1.0), (150, 0.972), (250, 0.958), (362, 0.982), (432, 0.955), (450, 0.89)],
        glass=(100, 150, 238, 292), side_glass=(132, 282), tumble=0.82, crown=4.0, waist=0.46,
        wheels=(88, 362), wheel_r=32, tire_w=24, rim_share=0.56, arch_gap=3.5, track=0.97, dish=3.0, spokes=5, spoke_w=0.22, lugs=5,
        doors=[152, 282], hood_gap=296, deck_gap=96,
        face=dict(grille=(58, 80), grille_w=0.93, head="round", head_z=70, head_r=7.5, head_y=(0.70,), bars=5, vbars=(-0.5, 0, 0.5), grille_frame="Chrome"),
        tail=dict(kind="blocks", z=78, h=10, y=(0.30, 0.86)),
        bumper="chrome", markers=True, antenna=345, mirror_mat="Chrome", mirror_r=3.4, fuel=(30, 80, -1), stripes=True,
        engine_stock="cowl", cowl=(322, 400, 3.5), spoiler="lip", rear_deck=(0, 12),
        exhausts=((-38, 3.6), (38, 3.6)), caliper="#2a2b2e",
    ),
    # SUPERCELL, from a 2005 Ford GT. Recognized by: the cab pushed forward and the long rear deck; the big side intakes behind the doors; the hood's vents over the radiator;
    # slim lamps swept up the front fenders; four round tail lamps over a diffuser; centre exhausts; twin stripes. Mid engine, rear drive. Roof 112, sill 11, 19-inch wheels
    # on low tires, a ten-spoke. Character line: the shoulder rising from the door to the rear haunch.
    "supercell": dict(
        id="supercell", kind="supercar", layout="mid", engine="small", paint="#1b4796", metallic=True, stripe_color="#e9e7e0", wheel_color="#b9bdc2",
        top=[(0, 70), (4, 94), (50, 100), (120, 104), (175, 109), (215, 112), (262, 108), (312, 86), (390, 74), (440, 64), (450, 50)],
        belt=[(0, 92), (50, 95), (175, 90), (300, 76), (400, 70), (450, 58)],
        bottom=[(0, 22), (16, 13), (60, 11), (400, 11), (434, 13), (450, 20)],
        width=[(0, 0.93), (20, 0.99), (90, 1.0), (200, 0.965), (310, 0.985), (420, 0.955), (450, 0.82)],
        glass=(168, 192, 262, 316), side_glass=(176, 304), tumble=0.74, crown=3.0, waist=0.42, tuck=0.84,
        wheels=(80, 360), wheel_r=33, tire_w=28, rim_share=0.72, arch_gap=3.5, track=0.97, dish=2.5, spokes=10, spoke_w=0.09, lugs=5,
        doors=[178, 300], hood_gap=330, deck_gap=160,
        face=dict(grille=(22, 34), grille_w=0.55, head="slim", head_z=48, head_y0=0.52, head_y1=0.90, head_x=(L - 40, L - 4), bars=3),
        tail=dict(kind="round", z=80, r=6.2, y=(0.60, 0.82)),
        bumper="split", stripes=True, fuel=(150, 92, 1),
        engine_stock="vents", vents_x=L - 42, intakes=(118, 174, 32, 72), louvres=(60, 158), spoiler=None, rear_deck=(2, 18), diffuser=True,
        exhausts=((-7, 4.8), (7, 4.8)), caliper="#3a3c40",
    ),
}


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def build(c, ups):
    drop = (0, 0.5, 1.0, 1.5)[ups["handling"]]      # stance: lowered by the suspension parts, cm [invented, for Jay]
    setup_mats(c)
    objs = [body(c, drop)]
    d = details(c, drop)
    grille(d, c, drop, cooler=ups["engine"] >= 2 and c["engine"] == "small" and c["layout"] == "front")
    objs.append(d.obj(smooth=False))
    objs.append(parts(c, ups, drop).obj(smooth=False))
    objs += [wheel(c, xw, s, ups["brakes"]) for xw in c["wheels"] for s in (1, -1)]
    return objs, drop


def measure(c, objs, drop):
    """CAR-DESIGN.md section 2's numbers, as built (tools/verify-hero.mjs holds them)."""
    dg = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for ob in objs:
        me = ob.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        ob.evaluated_get(dg).to_mesh_clear()
    xd = (c["doors"][0] + c["doors"][1]) / 2
    roof = max(curve(c["top"], x) for x in range(0, 451, 2)) - drop
    shoulder = curve(c["belt"], xd) - drop
    sill = curve(c["bottom"], xd) - drop
    return {"tris": tris, "tire_d": 2 * c["wheel_r"], "shoulder": round(shoulder, 1), "roof": round(roof, 1), "ride": round(sill, 1),
            "wheel_to_shoulder": round(2 * c["wheel_r"] / shoulder, 3), "greenhouse": round((roof - shoulder) / (roof - sill), 3),
            "arch_gap": round(c["arch_gap"] - drop, 1), "tire_inset": round(HWC * max(curve(c["width"], x) for x in c["wheels"]) - HWC * c.get("track", 0.97), 1),
            "kind": c["kind"], "layout": c["layout"], "dash_to_axle": round(c["wheels"][1] - c["glass"][3], 1),
            "dash_share": round((c["wheels"][1] - c["glass"][3]) / (c["wheels"][1] - c["wheels"][0]), 3)}


def render(c, name):
    sc = bpy.context.scene
    floor = bpy.data.meshes.new("floor")
    bmf = bmesh.new()
    bmesh.ops.create_grid(bmf, x_segments=1, y_segments=1, size=60)
    bmf.to_mesh(floor)
    fo = bpy.data.objects.new("floor", floor)
    sc.collection.objects.link(fo)
    floor.materials.append(mat("Floor", "#5d6066", 0.0, 0.78))
    for nm, energy, rot, ang in (("key", 3.2, (52, 0, -35), 12), ("fill", 1.0, (70, 0, 150), 25)):
        sun = bpy.data.lights.new(nm, "SUN")
        sun.energy = energy
        sun.angle = math.radians(ang)
        so = bpy.data.objects.new(nm, sun)
        so.rotation_euler = tuple(math.radians(a) for a in rot)
        sc.collection.objects.link(so)
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = lin("#b4c0cc")
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    sc.world = w
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 64
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x, sc.render.resolution_y = 1400, 860
    shots = (("", (9.6, -8.0, 1.45), 80), ("-side", (0.0, -13.5, 0.85), 85), ("-rear", (-9.4, -7.6, 1.9), 80))
    if name == "race":
        shots = (("", (9.6, -8.0, 1.45), 80), ("-rear", (-9.4, -7.6, 1.9), 80))
    for suffix, at, lens in shots:
        cam.lens = lens
        co.location = at
        co.rotation_euler = (Vector((0, 0, 0.58)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{OUT}/{c['id']}-{name}{suffix}.png"
        bpy.ops.render.render(write_still=True)
        print("rendered", sc.render.filepath)


def main():
    os.makedirs(OUT, exist_ok=True)
    out = {}
    for cid, c in CARS.items():
        if ONLY and cid not in ONLY:
            continue
        for name, ups in (("stock", {"engine": 0, "brakes": 0, "handling": 0}), ("race", {"engine": 3, "brakes": 3, "handling": 3})):
            clear()
            objs, drop = build(c, ups)
            m = measure(c, objs, drop)
            out[f"{cid}-{name}"] = m
            print(cid, name, json.dumps(m))
            render(c, name)
    with open(f"{OUT}/measure.json", "w") as f:
        json.dump(out, f, indent=1)


if __name__ == "__main__":
    main()
