"""THE GARAGE'S OWN CARS, built to CAR-DESIGN.md (Jay, 22 December 2026: "Keep refining the models. Work to create a clear design philosophy that encompasses all the details that
go into designing cars in real life. We do NOT want our models to look like shiny toys"; "Make sure to think about how the car actually works when designing it, where do the upgrades
attach to? Which visible parts may change (spoilers, customization)?").

Jay, later that day: "modern design draws mostly hard angles. The jelly car looks like it belongs to CGI from 30 years ago", and asked for the engine bay, one engine per type,
showing where the turbo attaches (hero_engines.py).

Each car is built in the guide's order: its sheet (layout, proportion, the real car it is drawn from), the body's surfaces (one shell lofted through hard cross-sections: flat
panels meeting at a sill line, a character line, a shoulder and a belt edge, no smoothing; the renders add a half-centimetre bevel on hard edges), arch lips, its graphics (glass with a black frame, pillars), its construction (panel gaps, a bumper line), face and tail (lamps with a
bezel, a reflector and a lens; a grille set back in its frame), details (handles, mirrors on stalks, wipers, plate recesses), and its MOUNTING POINTS (CAR-DESIGN.md section 9), where
every part that can change is built: engine_top, intake_front, intake_side, exhaust, hubs (wheels and brakes), stance, front_lip, sills, rear_deck, rear_valance.

Profiles are in centimetres from the tail (x 0 at the back, 450 at the front) and from the road; every number is [invented, for Jay].
Usage (Blender as a Python module): python hero_cars.py OUT_DIR [car id ...]
  renders OUT_DIR/<id>-stock.png, -stock-side.png, -stock-rear.png, OUT_DIR/<id>-race.png, -race-rear.png (every slot at race grade), OUT_DIR/<id>-bay-stock.png and
  -bay-race.png (the lid off, the engine stock and with its race parts), OUT_DIR/engines.png (every engine type, turbos fitted), and writes OUT_DIR/measure.json.
"""
import sys, math, json, os
import bpy, bmesh
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hero_engines import ENGINES, engine, tube, obox, ab, prism_y, prism_x

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/hero"
ONLY = sys.argv[2:]
CM = 0.01
L, HWC = 450.0, 90.0       # the sim's car: length and half width, cm. L is the drawn length of the car being built (use_car): 450 unless a sheet sets "length"


def use_car(c):
    """Set the drawn length for this car. A small car (the hot hatch) is drawn shorter than the sim's 4.5 m, centred in it, so its proportions stay its own
    (the main chat, 23 December: the hatch drawn 4.5 m long read as a wagon)."""
    global L
    L = float(c.get("length", 450.0))


def lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}
EXPORT = False      # set by export_heroes.py: shapes as counted, plain materials for a phone


def mat(name, hexstr, metal=0.0, rough=0.5, coat=0.0, coat_rough=0.08, emit=None, strength=0.0, clear=0.0):
    if EXPORT and name in ("Paint", "Glass", "Tire", "Head", "Tail") and bpy.data.materials.get(name):
        MATS[name] = bpy.data.materials[name]                 # the game swaps these by name, so every car shares one of each
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(hexstr)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if EXPORT:
        coat, clear = 0.0, 0.0
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = coat_rough
    if clear:
        p.inputs["Transmission Weight"].default_value = clear          # a lens you see through to the reflector behind it
        p.inputs["IOR"].default_value = 1.49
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
    mat("Glass", "#0b1118", 0.0, 0.12)                        # a touch of roughness: a flat pane would catch the key light's whole disc as a white sliver
    mat("Chrome", "#d8dade", 1.0, 0.12)
    mat("Alloy", c.get("wheel_color", "#9ea3a8"), 1.0, 0.32)
    mat("Tire", "#232325", 0.0, 0.88)
    mat("Disc", "#6d6f72", 1.0, 0.42)
    mat("Caliper", c.get("caliper", "#3a3c40"), 0.0, 0.45)
    mat("CaliperRace", "#c8241f", 0.0, 0.4)
    mat("Reflector", "#c9ccd1", 1.0, 0.18)
    mat("Lens", "#f4f6f8", 0.0, 0.02, clear=1.0)
    mat("Smoked", "#4a525c", 0.0, 0.04, clear=0.85)
    mat("Reservoir", "#e6e1d2", 0.0, 0.35, clear=0.5)
    mat("LampGlass", "#151a20", 0.3, 0.06)
    mat("Leather", c.get("leather", "#3a2a22"), 0.0, 0.7)
    mat("Screen", "#c7d3dc", 0.0, 0.02, clear=1.0)
    mat("Head", "#f6f2e6", 0.0, 0.2, emit="#fff1d6", strength=1.2)
    mat("Tail", "#5a0707", 0.0, 0.25, emit="#ff2416", strength=0.5)
    mat("Amber", "#c77a12", 0.0, 0.3, emit="#ff9a1a", strength=0.3)
    mat("Pin", c.get("pin_color", "#b3121a"), 0.0, 0.4)
    mat("Clad", c.get("clad_color", "#3b3e43"), 0.0, 0.62)
    mat("Cooler", "#8e9296", 1.0, 0.35)
    # the engine bay
    mat("Alu", "#a6aab0", 1.0, 0.38)
    mat("Block", "#3b3d41", 0.4, 0.6)
    mat("Header", "#5f5247", 0.8, 0.55)
    mat("Cover", c.get("cover", "#1f2023"), 0.2 if c.get("cover") else 0.0, 0.62)
    mat("Filter", "#8f1d1b", 0.0, 0.9)
    mat("Flange", "#c9a75a", 1.0, 0.3)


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


# ---------------------------------------------------------------- the lower body: each car's own arches, flares and section (CAR-DESIGN.md section 3)
# Jay, 23 December (via the main chat): the lower bodies and arches looked alike on every car. Each sheet can now set:
#   arch     the opening's shape: "round" (a circle), "flat" (a flattened top, the eighties box cars), "trap" (straight sides and a flat top, the wedge supercars)
#   flare    {0: (kind, cm), 1: (kind, cm)} for the rear (0) and front (1) wheels: "box", a flat-topped panel standing out round the arch with crisp ramps (the rally
#            coupes, the box-flared sedans), or "round", a hip that swells into the shoulder (the roadsters, the rear-engine coupe)
#   sill, rocker_y, shoulder_y, shoulder_z   where the sill line, the rocker, the shoulder sit in the section (shares of the side's height and of the half width)
#   valley   [(x, cm)]: how far the hood or the rear deck's middle sits below the fender tops (the mid- and rear-engine cars' raised fenders)

def arch_ext(c):
    """Half the arch opening's length along the car."""
    R = c["wheel_r"] + c["arch_gap"]
    return R * {"round": 1.0, "flat": 1.12, "trap": 1.1}[c.get("arch", "round")]


def arch_corners(c):
    """Where a flat or straight-sided opening's top corners are, from the hub (cm along x), to put a section on each."""
    R, E = c["wheel_r"] + c["arch_gap"], arch_ext(c)
    shape = c.get("arch", "round")
    if shape == "flat":
        return [math.sqrt(E * E - R * R)]
    if shape == "trap":
        return [E - R / 1.9]
    return []


def arch_h(c, dx):
    """The opening's edge above the hub at dx from it, or None outside the opening. Every shape keeps the arch gap at its top."""
    R, E = c["wheel_r"] + c["arch_gap"], arch_ext(c)
    if abs(dx) >= E:
        return None
    shape = c.get("arch", "round")
    if shape == "flat":
        return min(R, math.sqrt(E * E - dx * dx))
    if shape == "trap":
        return min(R, 1.9 * (E - abs(dx)))
    return math.sqrt(R * R - dx * dx)


def flare_at(c, x):
    """The flares' extra half width at x (cm), (box share, round share)."""
    box_w = round_w = 0.0
    for i, xw in enumerate(c["wheels"]):
        f = (c.get("flare") or {}).get(i)
        if not f:
            continue
        kind, w = f
        dx = abs(x - xw)
        if kind == "box":
            e = arch_ext(c) + 9
            box_w = max(box_w, w * max(0.0, min(1.0, (e + 4 - dx) / 4)))
        else:
            span = arch_ext(c) + 30
            if dx < span:
                round_w = max(round_w, w * math.cos(0.5 * math.pi * dx / span) ** 2)
    return box_w, round_w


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

    def obj(self, sharp=None, bevel=0.0, smooth=True):
        """The finished object. sharp: edges whose faces meet at more than this many degrees are hard (shading smooth across the rest); bevel: those edges are rounded
        by this many centimetres, so a hard edge catches a thin line of light as a real panel's does."""
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        if sharp is not None:
            self.bm.normal_update()
            lim = math.radians(sharp)
            for e in self.bm.edges:
                lf = e.link_faces
                if len(lf) == 2 and lf[0].normal.length > 0 and lf[1].normal.length > 0 and lf[0].normal.angle(lf[1].normal, 0.0) > lim:
                    e.smooth = False
        self.bm.to_mesh(me)
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for p in me.polygons:
            p.use_smooth = smooth
        if bevel and not EXPORT:
            mod = ob.modifiers.new("edges", "BEVEL")
            mod.width = bevel * CM
            mod.segments = 2
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(sharp or 35)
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
    """Where the body's sections stand along its length: every 14 cm, closer round the wheel arches (every 15 degrees of the arch), at the glass's edges and on both
    sides of every panel gap."""
    xr0, xr1, xf1, xf0 = c["glass"]
    xs = {0.6, 2.5, 6.0, L - 6.0, L - 2.5, L - 0.6}
    st_ = c.get("step", 15)
    xs |= {float(x) for x in range(st_, int(L) - st_ + 1, st_)}                 # every 15 cm (14 before the rebuild's bumpers and frames needed the triangles)
    for xw in c["wheels"]:
        E = arch_ext(c)
        corners = arch_corners(c)
        if c.get("arch", "round") == "trap":
            xs |= {xw, xw + E, xw - E}                                # straight sides: the corners and the ends are enough
        else:
            xs |= {xw + E * math.cos(math.radians(a)) for a in range(0, 181, 15) if not corners or abs(E * math.cos(math.radians(a))) > corners[0] + 2}
            if corners:
                xs.add(xw)
        xs |= {xw - E - 1.5, xw + E + 1.5}
        xs |= {xw + s * d for d in arch_corners(c) for s in (1, -1)}
        for i, f in (c.get("flare") or {}).items():
            if f and f[0] == "box" and c["wheels"][i] == xw:
                e = arch_ext(c) + 9
                xs |= {xw + s * d for d in (e, e + 4) for s in (1, -1)}      # the flare's crisp ramps
    for x in (xr0, xr1, xf1, xf0):
        xs |= {x - 1.5, x + 1.5}
    if c.get("scoop"):
        sx0, sx1, _ = c["scoop"]
        xs |= {sx0 + (sx1 - sx0) * k / 8 for k in range(9)} | {sx1 + 0.5}
    if c.get("open"):
        xs |= {c["open"][0] - 0.4, c["open"][0] + 0.4, c["open"][1] - 0.4, c["open"][1] + 0.4}
    gaps = []
    for x in c["doors"] + [c["hood_gap"], c["deck_gap"]]:
        gaps.append(x)
        xs |= {x - 0.45, x + 0.45}
    xs = sorted(x for x in xs if 0 < x < L)
    keep = []
    for x in xs:
        if not keep or x - keep[-1] >= 0.6:
            keep.append(x)
    return keep, gaps


def section(c, x, drop):
    """The half section at x (y, z), from the centre underneath, round the side and the cabin, to the centre on top (CAR-DESIGN.md section 3): flat panels meeting at
    crisp lines. P2 rocker, P3 sill line, P4 the lower door (set in a little), P5 the character line (the widest point), P6 the shoulder, P7 the belt edge, P8 the glass's foot,
    P9 the glass's top, P10 the roof's edge, P11 to P13 the roof."""
    zt = curve(c["top"], x) - drop
    zbelt = min(curve(c["belt"], x) - drop, zt - c["crown"])
    zb = curve(c["bottom"], x) - drop
    w = HWC * curve(c["width"], x)
    g = max(0.0, min(1.0, (zt - zbelt - c["crown"]) / 22.0))
    zsb = zb
    for xw in c["wheels"]:
        ah = arch_h(c, x - xw)
        if ah is not None:
            zsb = max(zsb, c["wheel_r"] - drop + ah)
    zsb = min(zsb, zbelt - 6)
    fb, fr = flare_at(c, x)
    fl = fb + fr                                                   # the flares stand out from the rocker to the character line; a round hip carries on into the shoulder
    v = curve(c["valley"], x) * max(0.0, 1.0 - g / 0.5) if c.get("valley") else 0.0
    h = zbelt - zsb
    ch = c.get("char", 0.6)
    wr = c["tumble"] * w
    gy6 = (1 - g) * 0.74 * w + g * (wr + 0.16 * (0.94 * w - wr))
    gz6 = (1 - g) * (zt - 0.45 * c["crown"]) + g * (zbelt + 0.84 * (zt - zbelt))
    gy7 = (1 - g) * 0.44 * w + g * 0.84 * wr
    gz7 = (1 - g) * (zt - 0.12 * c["crown"]) + g * (zt - 1.2)
    tuck = c.get("tuck", 0.90)
    d = 0.0
    if c.get("scoop"):
        sx0, sx1, depth = c["scoop"]
        if sx0 < x < sx1:
            d = depth * ((x - sx0) / (sx1 - sx0)) ** 0.8               # the side is pressed in, deepest at the scoop's sharp front edge
    xr0_, xr1_, xf1_, xf0_ = c["glass"]
    zt_mid = zt - c.get("bubble", 0.0) * max(0.0, min(1.0, (x - xr1_) / 12.0, (xf1_ - x) / 12.0))   # the double bubble is the roof's alone: a hollow down the screen would mirror the hood
    S = c.get("side")
    if S:
        # THE CAR'S OWN SIDE (Jay, 23 December: "Build their own sides"): the section from the rocker to the belt drawn from the car's own profile, each point a share of the
        # half width and a height between the sill's foot and the belt, so where its creases stand, how far each stands out, the tumble under the sill and the shoulder's ledge
        # are its reference's; `rise` lifts the character line and the shoulder along the length (a hip line kicking up over the rear wheel)
        pr = S["pts"]
        dz = curve(S["rise"], x) if S.get("rise") else 0.0
        def pz(i, f):
            return zsb + min(0.995, max(0.0, f + (dz if i in (3, 4) else 0.0))) * h
        fx = (fl, fl, fl, fl, 0.25 * fb + fr)
        side_pts = [(pr[i][0] * w + fx[i] - (0.3 * d if i else 0.0), pz(i, pr[i][1])) for i in range(5)]
        side_pts[0] = (side_pts[0][0], zsb + 1.2)
        y7 = S.get("belt_y", 0.955) * w + 0.4 * fr
        return [
            (0.0, zb),
            (tuck * w, zb if zsb == zb else zsb),
            *side_pts,
            (y7, zbelt),
            (y7 - 0.015 * w + 0.3 * fr * 0 , zbelt + 0.5),
            (gy6, gz6),
            (gy7, gz7 - 0.6 * v),
            (min(22.0, 0.5 * gy7), zt - 0.03 * c["crown"] - v),
            (min(6.0, 0.2 * gy7), zt - v),
            (0.0, zt_mid - v),
        ], g
    sl = c.get("sill", 0.16)
    return [
        (0.0, zb),
        (tuck * w, zb if zsb == zb else zsb),
        (c.get("rocker_y", 0.972) * w + fl, zsb + 1.2),
        (0.986 * w - 0.3 * d + fl, zsb + sl * h),
        (c.get("scallop", 0.974) * w - d + fl, zsb + (ch - sl) * h if ch - sl > sl + 0.05 else zsb + (sl + 0.05) * h),
        (1.00 * w - 0.8 * d + fl, zsb + ch * h),
        (c.get("shoulder_y", 0.984) * w - 0.15 * d + 0.25 * fb + fr, zsb + c.get("shoulder_z", 0.93) * h),
        (0.955 * w + 0.4 * fr, zbelt),
        (0.94 * w + 0.3 * fr, zbelt + 0.5),
        (gy6, gz6),
        (gy7, gz7 - 0.6 * v),
        (min(22.0, 0.5 * gy7), zt - 0.03 * c["crown"] - v),
        (min(6.0, 0.2 * gy7), zt - v),
        (0.0, zt_mid - v),
    ], g


def side_y(c, x, z, drop):
    """How far out the body's side is at height z (cm), from its section (the points from the rocker to the belt)."""
    p, _ = section(c, x, drop)
    pts = p[2:8]
    for (ya, za), (yb, zb) in zip(pts, pts[1:]):
        if min(za, zb) <= z <= max(za, zb) and zb != za:
            return ya + (yb - ya) * (z - za) / (zb - za)
    lo = min(pts, key=lambda q: q[1])
    return lo[0] if z < lo[1] else max(y for y, _ in pts)          # under the side (an arch's edge, where the side starts at the opening): the rocker's, not the widest point's


def surf_z(c, x, y, drop):
    """The height of the body's upper surface at (x, y), from its section (the points from the shoulder to the centre)."""
    p, _ = section(c, x, drop)
    top = p[6:]
    y = abs(y)
    for (ya, za), (yb, zb) in zip(top, top[1:]):
        if yb <= y <= ya:
            return za + (zb - za) * (ya - y) / (ya - yb) if ya > yb else za
    return top[-1][1] if y < top[-1][0] else top[0][1]


def piece_of(c, xm, band, k, n, gm):
    """Which crash piece a face of the shell belongs to (three/actors.js shedOf): the bumpers at the ends, the doors, the hood, the boot lid, the roof; the rest is the core."""
    side = "l" if k < 13 else "r"                               # the first half of a ring is +y, the car's left
    xr0, xr1, xf1, xf0 = c["glass"]
    if xm > L - 12:
        return "bumper_f"
    if xm < 12:
        return "bumper_r"
    if c["doors"][0] + 0.5 < xm < c["doors"][-1] - 0.5 and 2 <= band <= 8:
        return "door_" + side
    if c["hood_gap"] + 0.5 < xm < L - 6 and band >= 8:
        return "hood"
    if 6 < xm < c["deck_gap"] - 0.5 and band >= 8:
        return "boot"
    if gm > 0.55 and xr1 < xm < xf1 and band >= 9 and not c.get("open"):
        return "roof"
    return "core"


def body(c, drop, bay=None, split=False):
    """The shell (CAR-DESIGN.md sections 3, 4 and 6): rings of 26 points at stations along x, closed at the nose and the tail. No smoothing: flat panels, and every edge
    sharper than 30 degrees, and the sill, character and belt lines, are hard, with a small bevel. The frame round the glass and the panel gaps are bands of the shell itself.
    bay: an x range whose top panel (the hood, or a mid-engine car's engine cover) is left off, to show the engine."""
    M = Mesh(c["id"] + "_body")
    paint, glass, satin, gap, under, stripe = (M.mi(m) for m in ("Paint", "Glass", "Satin", "Gap", "Under", "Stripe"))
    clad = M.mi(c.get("rocker", "Paint"))
    xr0, xr1, xf1, xf0 = c["glass"]
    sg0, sg1 = c["side_glass"]
    xs, gaps = stations(c)
    groups = []
    rings = []
    lean = c.get("nose_lean", 0.0)
    for x in xs:
        p, g = section(c, x, drop)
        if lean and x > L - 14:
            zb_, zt_ = p[0][1], max(z for _, z in p)
            f_ = (x - (L - 14)) / 14
            p = [(y, z) for y, z in p]
            xx = [x - lean * f_ * max(0.0, 1.0 - (z - zb_) / max(1.0, 0.75 * (zt_ - zb_))) for y, z in p]
            ring = [M.v(xx[i], y, z) for i, (y, z) in enumerate(p)] + [M.v(xx[len(p) - 1 - j - 1], -y, z) for j, (y, z) in enumerate(reversed(p[1:-1]))]
        else:
            ring = [M.v(x, y, z) for y, z in p] + [M.v(x, -y, z) for y, z in reversed(p[1:-1])]
        rings.append((x, g, ring))
    n = len(rings[0][2])
    hood = (c["hood_gap"], L - 6)
    deck = (6, c["deck_gap"])
    for (xa, ga, a), (xb, gb, b) in zip(rings, rings[1:]):
        xm, gm = (xa + xb) / 2, min(ga, gb)
        at_gap = any(abs(xm - x) < 0.5 for x in gaps)
        door_gap = any(abs(xm - x) < 0.5 for x in c["doors"])
        cabin = gm > 0.55 and xr1 - 2 < xm < xf1 + 4
        side = gm > 0.3 and sg0 < xm < sg1                    # where the greenhouse is still shallow the side glass would lie almost flat and catch the sky as a white sliver
        lid = hood[0] < xm < hood[1] or deck[0] < xm < deck[1]
        f_ = c["face"]
        lamp = f_["head"] == "band" and f_["head_x"][0] < xm < f_["head_x"][1] and gm < 0.3
        scoop = c.get("scoop") and c["scoop"][0] + 0.12 * (c["scoop"][1] - c["scoop"][0]) < xm < c["scoop"][1]
        cockpit = c.get("open") and c["open"][0] < xm < c["open"][1]
        for k in range(n):
            band = k if k < 13 else n - 1 - k
            if bay and band >= 8 and bay[0] < xm < bay[1]:
                continue
            if cockpit and band >= 8:
                continue
            if bay and band == 0 and bay[0] < xm < bay[1] and a[1].co.z > (curve(c["bottom"], xm) - drop) * CM + 0.02:
                continue                                         # over a wheel, the shell's underside would hump up through the bay's floor; the inner fenders stand in for it
            k1 = (k + 1) % n
            f = M.bm.faces.new([a[k], b[k], b[k1], a[k1]])
            if split:
                groups.append(piece_of(c, xm, band, k, n, gm))
            mi = paint
            if band <= 1:
                mi = under
            elif lamp and band in (7, 8):
                mi = M.mi("Head") if band == 7 else M.mi("LampGlass")
            elif scoop and band in (3, 4):
                mi = gap
            elif door_gap and 2 <= band <= 6:
                mi = gap
            elif band == 2 or (c.get("clad_to") and band <= c["clad_to"] and not (door_gap and band <= 6)):
                mi = clad
            elif c.get("strip") and band == 4 and not door_gap and all(abs(xm - xw) > arch_ext(c) + 1 for xw in c["wheels"]):
                mi = M.mi(c["strip"])                                # a rubbing strip along the side, below the character line
            elif band == 7:
                mi = satin if side else gap if lid else paint
            elif band == 8 and side:
                sail = gm < 0.75 and xm > (xr1 + xf1) / 2                 # the mirror's sail: a shallow pane here would lie nearly flat and catch the sky as a white sliver
                mi = satin if (sail or (c.get("b_pillar") and abs(xm - c["b_pillar"]) < 4)) else glass
            elif band >= 9 and gm > 0.04 and (xf1 < xm < xf0 or xr0 < xm < xr1):
                mi = paint if (c.get("split") and band == 12 and xr0 < xm < xr1) else glass   # the screen runs down to the hood's edge: no painted bar across the driver's view
            elif at_gap and not door_gap and band >= 7 and gm < 0.4:
                mi = gap
            elif c.get("roof_mat") and band >= 9 and gm > 0.55 and xr1 - 4 < xm < xf1 + 4:
                mi = M.mi(c["roof_mat"])                              # a roof in black, so the cab reads as a glass canopy
            elif band == 11 and c.get("stripes"):
                mi = stripe
            f.material_index = mi
        for k in (c.get("side") or {}).get("hard", (3, 5, 7)):
            for kk in (k, n - k):
                e = M.bm.edges.get([a[kk], b[kk]])
                if e:
                    e.smooth = False
    M.bm.faces.new(rings[0][2]).material_index = M.mi(c.get("tail_cap", "Paint"))
    M.bm.faces.new(rings[-1][2]).material_index = paint
    if split:
        return M, groups + ["bumper_r", "bumper_f"]
    return M.obj(sharp=30, bevel=0.5)


# ---------------------------------------------------------------- wheels and brakes (mount: hubs)

def arches(c, drop):
    """The wheel arches' lips (CAR-DESIGN.md section 2): a crisp return round each opening, standing a little proud of the side, so the opening reads as cut, not melted."""
    M = Mesh(c["id"] + "_arches")
    E = arch_ext(c)
    zc = c["wheel_r"] - drop
    lip = c.get("lip", 2.6)
    dxs = sorted({E * math.cos(math.radians(a)) for a in range(4, 177, 8)} | {s_ * d for d in arch_corners(c) for s_ in (1, -1)}, reverse=True)
    prof = [(dx, arch_h(c, dx)) for dx in dxs]
    for xw in c["wheels"]:
        for s in (1, -1):
            outer, inner, back = [], [], []
            for k, (dx, hh) in enumerate(prof):
                (ax, az), (bx, bz) = prof[max(0, k - 1)], prof[min(len(prof) - 1, k + 1)]
                tx, tz = bx - ax, bz - az
                ln = math.hypot(tx, tz) or 1.0
                nx, nz = tz / ln, -tx / ln                               # away from the hub
                if nx * dx + nz * hh < 0:
                    nx, nz = -nx, -nz
                x = xw + dx
                wl = side_y(c, x, zc + hh, drop) + 0.4                   # the lip hugs the side at its own height (set from the sill line, it stood off the fender in a pale slab)
                outer.append(M.v(x + lip * nx, s * wl, zc + hh + lip * nz))
                inner.append(M.v(x - 0.2 * nx, s * (wl + 0.6 * abs(nz)), zc + hh - 0.2 * nz))   # proud along the top; down the arch's front and back ends it lies flush,
                # since a lip standing out there faced forward and caught the light as a pale tab ahead of the wheel
                back.append(M.v(x - 0.2 * nx, s * (wl - 4), zc + hh - 0.2 * nz))
            for k in range(len(outer) - 1):
                M.bm.faces.new([outer[k], outer[k + 1], inner[k + 1], inner[k]]).material_index = M.mi(c.get("arch_mat", "Paint"))
                M.bm.faces.new([inner[k], inner[k + 1], back[k + 1], back[k]]).material_index = M.mi("Under")
    return M.obj(sharp=30)


def wheel(c, xw, side, brake_grade):
    """CAR-DESIGN.md section 7: a tire with a rounded shoulder and its era's sidewall, a rim with a barrel and spokes standing off it, lug nuts, and behind the spokes the brake:
    a disc and a caliper that grow with the brake parts. The wheel stays where it is; lowering moves the body down over it."""
    r, wt, rim_share = c["wheel_r"], c["tire_w"], c["rim_share"]
    y_out = side * (HWC * c.get("track", 0.97))
    M = Mesh(f'{c["id"]}_wheel_{int(xw)}_{"l" if side > 0 else "r"}')
    seg = 20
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
    if c.get("mesh"):
        for s in range(n_sp):
            a = 2 * math.pi * (s + 0.5) / n_sp + math.pi / 2
            ca_, sa_ = math.cos(a), math.sin(a)
            quad = []
            for rad, half in ((hub_r * 1.3, sw * rr * 0.5), (0.95 * rr, sw * rr * 0.45)):
                for sg in (-1, 1):
                    quad.append((xw + rad * ca_ - sg * half * sa_ + 0.25 * rad * sa_, r + rad * sa_ + sg * half * ca_ - 0.25 * rad * ca_))
            quad = [quad[0], quad[1], quad[3], quad[2]]
            front = [M.v(px, yf - side * 1.4, pz) for px, pz in quad]
            M.bm.faces.new(front).material_index = alloy
    if c.get("hubcap"):
        tube(M, c.get("hubcap_mat", "Chrome"), (xw, yf - side * 1.0, r), (xw, yf - side * 2.2, r), 0.82 * rr, 0.62 * rr, seg=18)
    if c.get("spinner"):
        for k in range(2):
            a = math.pi / 2 * k + math.pi / 4
            obox(M, "Chrome", (xw, yf - side * 2.5, r), (math.cos(a) * 0.42 * rr, 0, math.sin(a) * 0.42 * rr), (0, 0.8, 0), (-math.sin(a) * 1.0, 0, math.cos(a) * 1.0))
    for s in range(c.get("lugs", 5)):
        a = 2 * math.pi * s / c.get("lugs", 5)
        lx, lz = xw + 0.12 * rr * math.cos(a), r + 0.12 * rr * math.sin(a)
        box(M, "Chrome", lx - 0.7, lx + 0.7, min(yf - side * 0.9, yf - side * 1.8), max(yf - side * 0.9, yf - side * 1.8), lz - 0.7, lz + 0.7)
    return M.obj(smooth=True)


# ---------------------------------------------------------------- face, tail and details

def nose_w(c, x=None):
    return HWC * curve(c["width"], L - 1 if x is None else x)


def lamps(M, c, drop):
    f, t = c["face"], c["tail"]
    nw, tw = nose_w(c), HWC * curve(c["width"], 1)
    if f.get("panel") and not (c.get("fascia") and not c["fascia"].get("heads")):
        z0p, z1p, yp = f["panel"]                                  # a dark band across the nose that the lamps and the grille sit in
        box(M, "Satin", L - 0.6, L + 0.4, -yp * nw, yp * nw, z0p - drop, z1p - drop)
    for s in (1, -1):
        if c.get("fascia") and f["head"] != "popup" and not c["fascia"].get("heads"):
            continue                                                # the lamps are in the fascia's corner units
        if f["head"] == "round":
            xl = f.get("head_xp", L)                                    # the lamps' faces: at the nose, or set back on the fender tops
            sg = f.get("lamp_seg", 16)
            for i, dy in enumerate(f["head_y"]):
                r = f["head_r"][i] if isinstance(f["head_r"], (list, tuple)) else f["head_r"]
                y, z = s * dy * (HWC * curve(c["width"], xl - 1) if xl < L else nw), f["head_z"] - drop
                tube_x(M, f.get("bezel", "Chrome"), xl - 1.5 - f.get("pod", 0), xl + 0.9, y, z, r + 1.4, r + 1.1, seg=sg, cap0=False, cap1=False)
                tube_x(M, "Reflector", xl - 2.5, xl + 0.2, y, z, r, r * 0.95, seg=sg, cap0=True, cap1=False)
                tube_x(M, "Head", xl - 0.6, xl + 0.5, y, z, r * 0.42, seg=10 if sg < 16 else 12)
                tube_x(M, "Lens", xl + 0.5, xl + 0.7, y, z, r * 0.98, seg=sg, cap0=False, cap1=True)
        elif f["head"] == "slim":
            # a lamp laid flush into the top of the front fender: a strip of faces that follows the body's own section, a satin bezel round a clear lens
            xa, xb = f["head_x"]
            n_seg = max(2, int((xb - xa) // 3))
            ys = (f["head_y0"], f["head_y0"] + 0.04, f["head_y1"] - 0.04, f["head_y1"])
            rows = []
            for k in range(n_seg + 1):
                xx = xa + (xb - xa) * k / n_seg
                w = HWC * curve(c["width"], xx)
                rows.append([M.v(xx, s * yy * w, surf_z(c, xx, yy * w, drop) + 0.15) for yy in ys])
            for k in range(n_seg):
                for j in range(3):
                    quad = [rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]]
                    mid = 0.2 < k / n_seg < 0.8
                    M.bm.faces.new(quad).material_index = M.mi("Head" if j == 0 else "Smoked" if j == 1 else "Satin")
            for k in (0.35, 0.6):
                xx = xa + (xb - xa) * k
                w = HWC * curve(c["width"], xx)
                yy = (f["head_y0"] + f["head_y1"]) / 2 * w
                tube_x(M, "Reflector", xx - 2, xx + 2, s * yy, surf_z(c, xx, yy, drop) - 0.4, 2.2, seg=12, cap0=False, cap1=True)
        elif f["head"] == "rect":
            for y0, y1, z0, z1 in f["rects"]:
                ya, yb = sorted((s * y0 * nw, s * y1 * nw))
                za, zb = z0 - drop, z1 - drop
                box(M, "Satin", L - 1.2, L + 0.6, ya - 1, yb + 1, za - 1, zb + 1)
                box(M, "Reflector", L - 0.6, L + 0.7, ya, yb, za, zb)
                tube_x(M, "Head", L + 0.6, L + 1.0, (ya + yb) / 2, (za + zb) / 2, min(yb - ya, zb - za) * 0.25, seg=10)
                box(M, "Lens", L + 1.0, L + 1.4, ya, yb, za, zb)
        elif f["head"] == "popup":
            xa, xb = f["head_x"]
            for xx0, xx1 in ((xa, xb),):
                w = HWC * curve(c["width"], (xx0 + xx1) / 2)
                ya, yb = sorted((s * f["head_y0"] * w, s * f["head_y1"] * w))
                # the seams round each lamp's door, laid on the surface in short pieces so they follow its slope
                nseg = max(2, int((xx1 - xx0) // 7))
                for k in range(nseg):
                    xa_, xb_ = xx0 + (xx1 - xx0) * k / nseg, xx0 + (xx1 - xx0) * (k + 1) / nseg
                    for yy in (ya, yb):
                        za_, zb_ = surf_z(c, xa_, yy, drop), surf_z(c, xb_, yy, drop)
                        prism_y(M, "Gap", [(xa_, za_ - 0.4), (xb_, zb_ - 0.4), (xb_, zb_ + 0.12), (xa_, za_ + 0.12)], yy - 0.2, yy + 0.2)
                for xx in (xx0, xx1):
                    for k in range(2):
                        y_a, y_b = ya + (yb - ya) * k / 2, ya + (yb - ya) * (k + 1) / 2
                        za_, zb_ = surf_z(c, xx, y_a, drop), surf_z(c, xx, y_b, drop)
                        prism_x(M, "Gap", [(y_a, za_ - 0.4), (y_b, zb_ - 0.4), (y_b, zb_ + 0.12), (y_a, za_ + 0.12)], xx - 0.2, xx + 0.2)
        if f.get("park") and not (c.get("fascia") and not c["fascia"].get("heads")):
            # slim parking and turn lamps in the nose, below the main lamps: amber outboard, clear inboard
            zp, y0, y1 = f["park"]
            ya, yb = sorted((s * y0 * nw, s * y1 * nw))
            ym = (ya + yb) / 2
            box(M, "Satin", L - 0.8, L + 0.5, ya - 0.6, yb + 0.6, zp - drop - 2.6, zp - drop + 2.6)
            box(M, "Amber", L - 0.4, L + 0.8, *(sorted((ym, s * y1 * nw))), zp - drop - 1.8, zp - drop + 1.8)
            box(M, "Lens", L - 0.4, L + 0.8, *(sorted((s * y0 * nw, ym))), zp - drop - 1.8, zp - drop + 1.8)
        if f.get("halo") and f["head"] == "round":
            for dy in f["head_y"]:
                y, z, r = s * dy * nw, f["head_z"] - drop, f["head_r"]
                tube_x(M, "Head", L + 0.6, L + 0.9, y, z, r * 0.78, r * 0.78, seg=16, cap0=False, cap1=False)
        if c.get("markers"):
            box(M, "Amber", L - 16, L - 9, s * (nw - 0.5), s * (nw + 0.4), f["head_z"] - drop - 6, f["head_z"] - drop - 3)
    for s in (1, -1):
        if t["kind"] == "blocks":
            y0, y1 = t["y"]
            box(M, t.get("frame", "Chrome"), -0.9, 0.9, s * (y0 * tw - 0.8), s * (y1 * tw + 0.8), t["z"] - drop - t["h"] / 2 - 0.8, t["z"] - drop + t["h"] / 2 + 0.8)
            for k in range(2):
                ya, yb = y0 + (y1 - y0) * k / 2, y0 + (y1 - y0) * (k + 1) / 2
                box(M, "Tail", -1.2, 0.5, s * (ya * tw + 0.6), s * (yb * tw - 0.6), t["z"] - drop - t["h"] / 2, t["z"] - drop + t["h"] / 2)
            for k in range(t.get("louvres", 0)):
                zz = t["z"] - drop - t["h"] / 2 + t["h"] * (k + 1) / (t["louvres"] + 1)
                box(M, "Satin", -1.6, -1.0, s * (y0 * tw), s * (y1 * tw), zz - 0.35, zz + 0.35)
        elif t["kind"] == "bar":
            if s > 0:
                y1 = t["y"] * tw
                box(M, "Satin", -0.9, 0.9, -y1 - 0.8, y1 + 0.8, t["z"] - drop - t["h"] / 2 - 0.8, t["z"] - drop + t["h"] / 2 + 0.8)
                box(M, "Tail", -1.2, 0.5, -y1, y1, t["z"] - drop - t["h"] / 2, t["z"] - drop + t["h"] / 2)
                box(M, "Satin", -1.4, 0.4, -t.get("mid", 8), t.get("mid", 8), t["z"] - drop - t["h"] / 2, t["z"] - drop + t["h"] / 2)
                for k in range(t.get("louvres", 0)):
                    zz = t["z"] - drop - t["h"] / 2 + t["h"] * (k + 1) / (t["louvres"] + 1)
                    box(M, "Satin", -1.6, -1.0, -y1, y1, zz - 0.3, zz + 0.3)
        elif t["kind"] == "round":
            for dy in t["y"]:
                y, z, r = s * dy * tw, t["z"] - drop, t["r"]
                tube_x(M, "Satin", -1.2, 1.2, y, z, r + 1.2, seg=16, cap0=False, cap1=False)
                tube_x(M, "Tail", -1.0, 0.8, y, z, r, seg=16, cap0=True, cap1=False)
                tube_x(M, "Lens", -1.4, -1.0, y, z, r * 0.4, seg=10, cap0=True, cap1=False)


def zloft(M, rows, mat_of):
    """A solid lofted up through z: rows of (z, [(x, y), ...]), each a closed outline seen from above with the same number of points. mat_of(edge, row) names the
    material of the side face along that edge between that row and the next; the bottom and top caps take mat_of(None, 0) and mat_of(None, -1)."""
    vs = [[M.v(x, y, z) for x, y in pts] for z, pts in rows]
    n = len(vs[0])
    for j in range(len(vs) - 1):
        for i in range(n):
            M.bm.faces.new([vs[j][i], vs[j][(i + 1) % n], vs[j + 1][(i + 1) % n], vs[j + 1][i]]).material_index = M.mi(mat_of(i, j))
    M.bm.faces.new(list(reversed(vs[0]))).material_index = M.mi(mat_of(None, 0))
    M.bm.faces.new(vs[-1]).material_index = M.mi(mat_of(None, -1))


_ST = {}


def body_hw(c, x, z, drop):
    """The body's half width at length x and height z (cm), clamped to the side between the rocker and the belt, as the mesh has it: straight between its sections
    (the smooth curve stood up to 2.5 cm off the mesh between two far-apart sections at the nose, and a bumper laid on it showed as a slab ahead of the wheel)."""
    def at(x_):
        p, _ = section(c, x_, drop)
        zs = [q[1] for q in p[2:8]]
        return side_y(c, x_, max(min(zs), min(max(zs), z)), drop)
    key = (c["id"], L)
    if key not in _ST:
        _ST[key] = sorted(stations(c)[0])
    xs = _ST[key]
    for xa, xb in zip(xs, xs[1:]):
        if xa <= x <= xb and xb - xa > 1e-6:
            t = (x - xa) / (xb - xa)
            return at(xa) * (1 - t) + at(xb) * t
    return at(x)


def fascia(M, c, drop):
    """THE FRONT WITH DEPTH (Jay, 23 December: no more flat noses with lamps stuck on). The body's nose is the back wall; in front of it stand a bumper of its own,
    proud of the nose and wrapping round the corners, lamp units set into the corners that turn round onto the fenders, and between them the grille and the lower
    intake, which so read as openings set back behind the pieces round them. Every piece is lofted from outlines that follow the body's own width at each height."""
    F = c["fascia"]
    def piece(z0, z1, out, wrap, cx, cy, bev, y_in=None, mats=None, lean=0.0, sink=False):
        mats = mats or {}
        rows = []
        zs = [(z0, bev), (z0 + bev, 0.0), (z1 - bev, 0.0), (z1, bev)] if bev else [(z0, 0.0), (z1, 0.0)]
        wrap = min(wrap, L - (c["wheels"][1] + arch_ext(c) + 14))    # the wrap stops well short of the wheel arch and its lip: run into it, it broke through the arch's lip
        for z, inset in zs:
            zz = z - drop
            xf = L + out - inset - lean * (z1 - z) / max(1.0, z1 - z0)          # the foot set back: the face looks down and holds a shadow
            xb = L - wrap
            def off_(x_):                                              # how far this row lies under the side's rocker or over its belt at x_: there the body
                zs_ = [q[1] for q in section(c, x_, drop)[0][2:8]]   # tucks in, so the bumper's back end tucks in with it (left out, it showed as a chip)
                return 1.3 * max(0.0, min(zs_) - zz, zz - max(zs_))
            hb, hf = body_hw(c, xb, zz, drop) + (-0.8 - inset * 0.8 if sink else 0.6) - off_(xb), body_hw(c, L - 1.5, zz, drop) + 0.35 - inset * 0.6
            # a body-colour bumper's back end sinks into the fender, so it blends with no edge to stand off; a lamp unit or a black bumper keeps its edge, standing proud
            # the side follows the body's own width between the wrap's end and the corner, so the fender never pokes through it (a straight side let it, in jagged patches)
            xc_ = min(xf - cx, L - 1.5)
            mids = [(xb + (xc_ - xb) * t_, body_hw(c, xb + (xc_ - xb) * t_, zz, drop) + o_ - off_(xb + (xc_ - xb) * t_) * (1 - t_)) for t_, o_ in ((0.4, 0.1 if sink else 0.6), (0.75, 0.5), (0.93, 0.5))] if xc_ - xb > 6 else []
            # dense near the corner, where the nose rounds in fastest: with the last point well back, the side's chord ran inside the fender and the bumper's
            # side showed as a lone tab, fender, then its face
            if y_in is None:
                pts = [(xb, -hb)] + [(x_, -h_) for x_, h_ in mids] + [(xf - cx, -hf), (xf, -(hf - cy)), (xf, hf - cy), (xf - cx, hf)] + [(x_, h_) for x_, h_ in reversed(mids)] + [(xb, hb)]
            else:
                yi = y_in * hf
                pts = [(xb, yi), (xf, yi), (xf, hf - cy), (xf - cx, hf)] + [(x_, h_) for x_, h_ in reversed(mids)] + [(xb, hb)]
            rows.append((zz, pts))
        return rows
    b = F.get("bumper")
    if b:
        m = b.get("mat", "Paint")
        sk_ = b.get("sink", m == "Paint")
        wr_ = b.get("wrap", 22) if not sk_ else min(b.get("wrap", 22), b.get("cx", 6) + 1.5 + b.get("out", 4))   # a body-colour bumper turns the corner and stops:
        # carried back along the fender it read as a pale slab standing off it; a black or chrome one wraps on to the arch, as on its reference
        zl = piece(b["z"][0], b["z"][1], b.get("out", 4), wr_, b.get("cx", 6), b.get("cy", 4), b.get("bevel", 1.5), lean=b.get("lean", 0), sink=sk_)
        zloft(M, zl, lambda e, j: m)
        if b.get("lip"):
            zlip = piece(b["z"][0] - 2.5, b["z"][0], b.get("out", 4) + 1.5, 10, 8, 6, 0.0)
            zloft(M, zlip, lambda e, j: b["lip"])
        for it in ([b["intake"]] if b.get("intake") else []) + list(b.get("slots", ())):
            # the lower intake: a dark opening across the bumper's face, with a lip round it standing a little proud
            # an opening in the bumper's face (y0 0: one across the middle; else a pair, one each side), a lip round it standing a little proud, bars across it
            y0, y1, z0, z1 = it[:4]
            nb_ = it[4] if len(it) > 4 else 0
            xf = L + b.get("out", 4) - b.get("lean", 0) * (b["z"][1] - (z0 + z1) / 2) / max(1.0, b["z"][1] - b["z"][0])
            for ya_, yb_ in ([(-y1, y1)] if y0 == 0 else [(y0, y1), (-y1, -y0)]):
                box(M, "Gap", xf - 0.4, xf + 0.15, ya_, yb_, z0 - drop, z1 - drop)
                fm_ = b.get("intake_frame", "Satin")
                box(M, fm_, xf - 0.3, xf + 0.9, ya_ - 1.0, yb_ + 1.0, z1 - drop, z1 - drop + 1.0)
                box(M, fm_, xf - 0.3, xf + 0.9, ya_ - 1.0, yb_ + 1.0, z0 - drop - 1.0, z0 - drop)
                for k in range(nb_):
                    zz = z0 + (z1 - z0) * (k + 1) / (nb_ + 1) - drop
                    box(M, "Satin", xf - 0.3, xf + 0.4, ya_, yb_, zz - 0.4, zz + 0.4)
        for fy, fz, fr in b.get("fogs", ()):
            xf = L + b.get("out", 4) - b.get("lean", 0) * (b["z"][1] - fz) / max(1.0, b["z"][1] - b["z"][0])
            for s_ in (1, -1):
                fs_ = b.get("fog_seg", 8)
                tube_x(M, "Satin", xf - 0.5, xf + 0.6, s_ * fy, fz - drop, fr + 1.0, seg=fs_, cap0=False, cap1=False)
                tube_x(M, "Lens", xf - 0.3, xf + 0.4, s_ * fy, fz - drop, fr, seg=fs_, cap0=False, cap1=True)
        for ty, tz, th, tw_ in b.get("turns", ()):
            xf = L + b.get("out", 4) - b.get("lean", 0) * (b["z"][1] - tz) / max(1.0, b["z"][1] - b["z"][0])
            for s_ in (1, -1):
                box(M, "Amber", xf - 0.4, xf + 0.5, *sorted((s_ * ty, s_ * (ty + tw_))), tz - drop - th / 2, tz - drop + th / 2)
    for pc in F.get("pieces", ()):
        # any other panel of the face standing proud: the hood's leading edge over the grille, a valance, a splitter
        zl = piece(pc["z"][0], pc["z"][1], pc.get("out", 1.5), pc.get("wrap", 8), pc.get("cx", 3), pc.get("cy", 2), pc.get("bevel", 0.6), lean=pc.get("lean", 0))
        zloft(M, zl, lambda e, j, m=pc.get("mat", "Paint"): m)
    lp = F.get("lamps")
    if lp:
        # a lamp unit in each corner: a clear lens over the front and round the corner onto the fender, a dark housing behind it, the lamp's reflectors inside
        for s_ in (1, -1):
            rows = piece(lp["z"][0], lp["z"][1], lp.get("out", 1.5), lp.get("wrap", 12), lp.get("cx", 6), lp.get("cy", 3), lp.get("bevel", 0.8), y_in=lp["y_in"], sink=True)
            # the unit's back end sinks into the fender: standing proud, its dark back wall showed as a broken line on the fender
            rows = [(z, [(x, s_ * y) for x, y in pts]) for z, pts in rows]
            zloft(M, rows, lambda e, j: (lp.get("face", "Head") if e == 1 and 0 < j < len(rows) - 2 else lp.get("lens", "LampGlass")) if e in (1, 2, 3) else lp.get("housing", "Satin"))   # the lit face between the bevels
            zc = (lp["z"][0] + lp["z"][1]) / 2 - drop
            hf = body_hw(c, L - 1.5, zc, drop)
            for k, (fy, fr) in enumerate(lp.get("pods", ())):
                tube_x(M, "Reflector", L + lp.get("out", 1.5) - 3.2, L + lp.get("out", 1.5) - 0.7, s_ * fy * hf, zc, fr, seg=12, cap0=False, cap1=True)
            if lp.get("amber"):
                ya = lp["amber"]
                box(M, "Amber", L + lp.get("out", 1.5) - lp.get("cx", 6) - 1.0, L + lp.get("out", 1.5) - 0.8, *sorted((s_ * (hf - lp.get("cy", 3) - 0.3), s_ * (hf - lp.get("cy", 3) - ya))), lp["z"][0] - drop + 1.0, lp["z"][1] - drop - 1.0)
    for ty, tz, th, tw_ in F.get("turns_body", ()):
        for s_ in (1, -1):
            box(M, "Amber", L - 0.3, L + 0.5, *sorted((s_ * ty, s_ * (ty + tw_))), tz - drop - th / 2, tz - drop + th / 2)
    nz = F.get("nose_line")
    if nz:
        # the hood's shut line across the nose, and the edge of the panel under it standing a little proud
        for z_ in (nz,):
            box(M, "Gap", L - 0.3, L + 0.35, -body_hw(c, L - 1.5, z_ - drop, drop) * 0.97, body_hw(c, L - 1.5, z_ - drop, drop) * 0.97, z_ - drop - 0.25, z_ - drop + 0.25)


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
    if f.get("pin"):
        box(M, "Pin", L - 0.4, L + 0.9, -gw - 1.2, gw + 1.2, z0 + 0.15, z0 + 0.75)        # the thin coloured line along the grille's foot


def details(c, drop):
    M = Mesh(c["id"] + "_details")
    zbf, zbr = curve(c["bottom"], L - 1) - drop, curve(c["bottom"], 1) - drop
    nw, tw = nose_w(c), HWC * curve(c["width"], 1)
    xr0, xr1, xf1, xf0 = c["glass"]
    if c.get("fascia"):
        fascia(M, c, drop)
        fb = c["fascia"].get("bumper")
        if fb and fb.get("plate", True):
            pzf = fb.get("plate_z", (fb["z"][0] + fb["z"][1]) / 2)
            xfp = L + fb.get("out", 4) - fb.get("lean", 0) * (fb["z"][1] - pzf) / max(1.0, fb["z"][1] - fb["z"][0])
            box(M, "Satin", xfp - 0.3, xfp + 0.5, -15, 15, pzf - drop - 6, pzf - drop + 6)
    if c.get("bumper") == "chrome":
        if not c.get("fascia"):
            box(M, "Chrome", L - 3, L + 1.6, -0.94 * nw, 0.94 * nw, zbf + 9, zbf + 14)
        if not c.get("fascia"):
            both(M, "Chrome", L - 14, L - 2, 0.86 * nw, 0.95 * nw, zbf + 9, zbf + 14)
        if not c.get("fascia"):
            box(M, "Gap", L - 1.0, L + 0.3, -0.55 * nw, 0.55 * nw, zbf + 3, zbf + 7)             # the valance's air slot
        box(M, "Chrome", -1.6, 3, -0.94 * tw, 0.94 * tw, zbr + 12, zbr + 17)
        both(M, "Chrome", 2, 14, 0.86 * tw, 0.95 * tw, zbr + 12, zbr + 17)
    elif c.get("bumper") == "black":
        # eighties bumpers: a black bar across each end that wraps round the corners, a split line where it meets the body
        zb0, zb1 = c.get("bumper_z", (16, 27))
        if not c.get("fascia"):
            box(M, "Satin", L - 3, L + 2.4, -0.96 * nw, 0.96 * nw, zbf + zb0, zbf + zb1)
        if not c.get("fascia"):
            both(M, "Satin", L - 20, L - 2, 0.93 * nw, 0.995 * nw, zbf + zb0, zbf + zb1)
        box(M, "Satin", -2.4, 3, -0.96 * tw, 0.96 * tw, zbr + zb0 + 4, zbr + zb1 + 4)
        both(M, "Satin", 2, 20, 0.93 * tw, 0.995 * tw, zbr + zb0 + 4, zbr + zb1 + 4)
        if not c.get("fascia"):
            box(M, "Gap", L - 1.0, L + 0.3, -0.6 * nw, 0.6 * nw, zbf + 4, zbf + 9)               # the air dam's slot
    elif c.get("bumper") == "corners":
        if not c.get("fascia"):
            both(M, "Chrome", L - 10, L + 1.2, 0.5 * nw, 0.96 * nw, zbf + 9, zbf + 12.5)
        both(M, "Chrome", -1.2, 10, 0.5 * tw, 0.96 * tw, zbr + 10, zbr + 13.5)
    else:
        if not c.get("fascia"):
            box(M, "Gap", L - 0.5, L + 0.25, -0.9 * nw, 0.9 * nw, zbf + 16, zbf + 16.5)
        box(M, "Gap", -0.25, 0.5, -0.9 * tw, 0.9 * tw, zbr + 20, zbr + 20.5)
    pz = c.get("plate_z", (curve(c["bottom"], L - 1) + 20, curve(c["bottom"], 1) + 24))
    if not c.get("fascia"):
        box(M, "Satin", L - 0.4, L + 0.4, -15, 15, pz[0] - drop - 7, pz[0] - drop + 7)
    box(M, "Satin", -0.4, 0.4, -15, 15, pz[1] - drop - 7, pz[1] - drop + 7)
    lamps(M, c, drop)
    if c.get("side_pipes"):
        xa, xb = c["side_pipes"]
        for s in (1, -1):
            w = HWC * curve(c["width"], (xa + xb) / 2)
            zp = curve(c["bottom"], (xa + xb) / 2) - drop + 5
            tube_x(M, "Chrome", xa, xb, s * (w * 0.98 + 3.6), zp, 4.2, seg=12, cap0=True, cap1=True, capm="Gap")
            prism_y(M, "Satin", [(xa + 12, zp + 3.0), (xb - 12, zp + 3.0), (xb - 14, zp + 5.2), (xa + 14, zp + 5.2)], *sorted((s * (w * 0.98 + 1.2), s * (w * 0.98 + 6.4))))
    if c.get("gills"):
        xg, ng = c["gills"]
        for s in (1, -1):
            for k in range(ng):
                xx = xg - k * 6.5
                p, _ = section(c, xx, drop)
                ya, za, zb = p[5][0], p[3][1] + 4, p[6][1] - 3
                prism_y(M, "Gap", [(xx - 1.4, za), (xx + 0.6, za), (xx + 3.4, zb), (xx + 1.4, zb)], *sorted((s * (ya - 3), s * (ya + 0.35))))
    if c.get("open"):
        xa, xb = c["open"]
        w = HWC * curve(c["width"], (xa + xb) / 2)
        zt_ = curve(c["belt"], (xa + xb) / 2) - drop
        zf_ = curve(c["bottom"], (xa + xb) / 2) - drop + 4
        ab(M, "Under", (xa + xb) / 2, 0, zf_, (xb - xa) / 2, 0.84 * w, 0.6)
        for s in (1, -1):
            ab(M, "Leather", (xa + xb) / 2, s * 0.86 * w, (zf_ + zt_) / 2, (xb - xa) / 2, 0.6, (zt_ - zf_) / 2)
            ys_ = s * 0.4 * w
            prism_y(M, "Leather", [(xa + 8, zf_ + 2), (xa + 40, zf_ + 2), (xa + 40, zf_ + 12), (xa + 14, zf_ + 12)], ys_ - 18, ys_ + 18)        # the seat's cushion
            prism_y(M, "Leather", [(xa + 6, zf_ + 10), (xa + 14, zf_ + 12), (xa + 9, zf_ + 52), (xa + 1, zf_ + 50)], ys_ - 17, ys_ + 17)       # its back
        ab(M, "Leather", xa + 1, 0, (zf_ + zt_) / 2, 1.2, 0.86 * w, (zt_ - zf_) / 2)
        ab(M, "Satin", xb - 6, 0, zt_ - 6, 6, 0.84 * w, 5)                                                               # the dash
        for k in range(12):                                                                                               # the steering wheel's rim
            a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
            cw = Vector((xb - 22, 0.4 * w, zt_ + 4))
            tilt = math.radians(24)
            pt = lambda a: cw + Vector((-math.sin(tilt) * 18 * math.sin(a), 18 * math.cos(a), math.cos(tilt) * 18 * math.sin(a)))
            tube(M, "Leather", pt(a0), pt(a1), 1.3, seg=5, caps=False)
        tube(M, "Alu", (xb - 22, 0.4 * w, zt_ + 4), (xb - 8, 0.4 * w, zt_ - 2), 1.2, seg=8)
        zs_, hs_ = zt_ - 0.5, c.get("screen_h", 30)
        prism_y(M, "Screen", [(xb + 1.2, zs_), (xb + 2.0, zs_), (xb - 12, zs_ + hs_), (xb - 12.8, zs_ + hs_)], -0.76 * w, 0.76 * w)
        prism_y(M, "Chrome", [(xb - 12, zs_ + hs_), (xb - 12.8, zs_ + hs_), (xb - 13.2, zs_ + hs_ + 1.4), (xb - 11.6, zs_ + hs_ + 1.4)], -0.77 * w, 0.77 * w)
        for s in (1, -1):
            prism_y(M, "Chrome", [(xb + 2.6, zs_ - 2), (xb + 0.6, zs_ - 2), (xb - 12.8, zs_ + hs_ + 1.4), (xb - 11.4, zs_ + hs_ + 1.4)], *sorted((s * 0.76 * w, s * 0.79 * w)))
    for xa, xb, zc_, hh in c.get("nacas", ()):
        # a NACA duct: a flush inlet that opens out toward the back, its floor ramping in; laid on the side in two pieces so it follows the panel
        for s in (1, -1):
            for k in range(2):
                xa_, xb_ = xa + (xb - xa) * k / 2, xa + (xb - xa) * (k + 1) / 2
                ys = side_y(c, (xa_ + xb_) / 2, zc_ - drop, drop)
                fa, fb_ = 0.18 + 0.82 * (1 - k / 2), 0.18 + 0.82 * (1 - (k + 1) / 2)     # the front (higher x) is narrow
                za0, za1 = zc_ - drop - hh * fb_ / 2, zc_ - drop + hh * fb_ / 2
                zb0, zb1 = zc_ - drop - hh * fa / 2, zc_ - drop + hh * fa / 2
                prism_y(M, "Gap", [(xa_, zb0), (xb_, za0), (xb_, za1), (xa_, zb1)], *sorted((s * (ys - 0.4), s * (ys + 0.35))))
                prism_y(M, "Satin", [(xa_, zb1), (xb_, za1), (xb_, za1 + 0.5), (xa_, zb1 + 0.5)], *sorted((s * (ys - 0.2), s * (ys + 0.45))))
    for xa, xb, yc, hw, hh, mouth in c.get("air_boxes", ()):
        # an air box standing up off the body (a roof snorkel, the wedge supercars' boxes over the rear fenders), its mouth facing forward, dark inside
        for s in ((1, -1) if yc else (1,)):
            zb_ = min(surf_z(c, xa, s * yc, drop), surf_z(c, xb, s * yc, drop)) - 1.0
            zt_ = max(surf_z(c, xa, s * yc, drop), surf_z(c, xb, s * yc, drop)) + hh
            prism_y(M, "Paint", [(xa, zb_), (xb, zb_), (xb, zt_), (xa + (xb - xa) * 0.35, zt_), (xa, zb_ + (zt_ - zb_) * 0.45)], s * yc - hw, s * yc + hw)
            prism_y(M, "Gap", [(xb - 0.6, zt_ - mouth - 0.2), (xb + 0.2, zt_ - mouth - 0.2), (xb + 0.2, zt_ - 1.0), (xb - 0.6, zt_ - 1.0)], s * yc - hw + 1.2, s * yc + hw - 1.2)
            for k in range(1, 3):
                yy = s * yc - hw + 2 * hw * k / 3
                prism_y(M, "Satin", [(xb - 0.8, zt_ - mouth - 0.2), (xb + 0.3, zt_ - mouth - 0.2), (xb + 0.3, zt_ - 1.0), (xb - 0.8, zt_ - 1.0)], yy - 0.3, yy + 0.3)
    xm = xf0 - c.get("mirror_back", 16)
    zm = min(curve(c["belt"], xm), curve(c["top"], xm) - c["crown"]) - drop + 2
    wm = 0.94 * HWC * curve(c["width"], xm)
    for s in (1, -1):
        mm = c.get("mirror_mat", "Paint")
        mr = c.get("mirror_r", 3.6)
        hy, hz = s * (wm + 6 + mr), zm + 3.5 + mr * 0.5                              # the housing's centre
        ab(M, "Satin", xm, s * (wm + 0.5), zm, 2.4, 1.2, 1.2)                          # the base on the door
        tube(M, mm, (xm, s * (wm + 0.5), zm + 0.5), (xm - 2, hy - s * mr * 0.6, hz - mr * 0.4), 1.0, seg=8)
        if c.get("mirror_shape") == "wedge":
            prism_y(M, mm, [(xm - 4.5, hz - mr), (xm + 2.5, hz - mr * 0.6), (xm + 2.5, hz + mr * 0.5), (xm - 4.5, hz + mr)], min(hy - s * mr * 1.4, hy + s * mr * 1.4), max(hy - s * mr * 1.4, hy + s * mr * 1.4))
            prism_y(M, "Glass", [(xm - 4.8, hz - mr * 0.85), (xm - 4.5, hz - mr * 0.85), (xm - 4.5, hz + mr * 0.85), (xm - 4.8, hz + mr * 0.85)], min(hy - s * mr * 1.25, hy + s * mr * 1.25), max(hy - s * mr * 1.25, hy + s * mr * 1.25))
        else:
            tube_x(M, mm, xm - 5, xm + 1.5, hy, hz, mr, mr * 0.55, seg=14, cap0=False, cap1=True)
            tube_x(M, "Glass", xm - 5.3, xm - 5, hy, hz, mr * 0.9, seg=14, cap0=True, cap1=False)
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
    # THE A-PILLARS (Jay, 23 December: nothing may cross the driver's view): one thin straight post each side along the screen's edge, from the hood to the roof
    pr_ = c.get("pillar_r", 1.6)
    for s in ((1, -1) if not c.get("open") else ()):
        pts_ = []
        for k in range(4):
            xx = xf0 - 1.0 - (xf0 - xf1 - 1.0) * k / 3
            p, _ = section(c, xx, drop)
            pts_.append(Vector((xx, s * (p[9][0] + 0.1), p[9][1] + 0.1)))
        for a_, b_ in zip(pts_, pts_[1:]):
            tube(M, c.get("pillar_mat", "Paint"), tuple(a_), tuple(b_), pr_, seg=4, caps=False)      # laid along the screen's edge, so it sits on it
    if c.get("dlo"):
        # the side windows' own frame: a thin trim along the glass's top edge and down its ends (chrome on the old cars, black on the newer)
        sg0, sg1 = c["side_glass"]
        xs_ = [sg0 + (sg1 - sg0) * k / 12 for k in range(13)]
        rows = []
        for xx in xs_:
            p, gg = section(c, xx, drop)
            if gg < 0.3:
                rows.append(None)
                continue
            (y8, z8), (y9, z9) = p[8], p[9]
            t0 = 1.0 - c.get("dlo_w", 1.6) / max(1.0, math.hypot(y9 - y8, z9 - z8))
            ya, za = y8 + (y9 - y8) * t0, z8 + (z9 - z8) * t0
            rows.append(((ya + 0.25, za), (y9 + 0.25, z9 + 0.1)))
        for s in (1, -1):
            for ra, rb, xa_, xb_ in zip(rows, rows[1:], xs_, xs_[1:]):
                if ra and rb:
                    q = [M.v(xa_, s * ra[0][0], ra[0][1]), M.v(xb_, s * rb[0][0], rb[0][1]), M.v(xb_, s * rb[1][0], rb[1][1]), M.v(xa_, s * ra[1][0], ra[1][1])]
                    M.bm.faces.new(q).material_index = M.mi(c["dlo"])
            for k, xx in ((0, None), (len(rows) - 1, None)):
                r = rows[k]
                if not r:
                    continue
                p, _ = section(c, xs_[k], drop)
                (y8, z8) = p[8]
                xe = xs_[k] + (1.4 if k == 0 else -1.4)
                q = [M.v(xs_[k], s * (y8 + 0.25), z8), M.v(xe, s * (y8 + 0.25), z8), M.v(xe, s * (r[1][0] + 0.25), r[1][1]), M.v(xs_[k], s * (r[1][0] + 0.25), r[1][1])]
                M.bm.faces.new(q).material_index = M.mi(c["dlo"])
    zw = curve(c["top"], xf0 - 2) - drop + 0.4
    for yy in (-12, 30):
        box(M, "Satin", xf0 - 3, xf0 - 1.5, yy - 22, yy + 22, zw, zw + 0.8)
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
        xe = c.get("vents_x", 40)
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


def parts(c, ups, drop, open_bay=False, only=None):
    """Every part that can change on the outside, built on its mount for the grade fitted (ups: engine, brakes, handling, 0 to 3); stock parts where nothing replaces them.
    Each is drawn as a section and pulled straight (a wing's airfoil, a splitter's wedge, a skirt's profile), then its edges bevelled."""
    M = Mesh(c["id"] + "_parts")
    want = lambda part: only is None or part in only           # top, vents, exhaust, intakes, louvres, lip, skirts, deck, diffuser
    mnt = mounts(c)
    e, h = ups["engine"], ups["handling"]
    blown = e >= 2 and c["engine"] == "big"
    xe, _, ze = mnt["engine_top"]
    stock_top = c.get("engine_stock")
    if (open_bay and c["layout"] == "front") or not want("top"):
        pass                                                    # the hood is off: nothing sits on it
    elif blown and c["layout"] == "front":
        # the blower's scoop comes through the hood: a trim ring where it passes
        zh = surf_z(c, c["engine_x"], 0, drop)
        xb = c["engine_x"]
        ab(M, "Satin", xb, 0, zh + 0.2, 14, 11, 0.6)
        ab(M, "Alu", xb, 0, zh + 2.5, 11, 9, 2.0)                          # the blower's case top, through the hood
        prism_y(M, "Chrome", [(xb - 12, zh + 4.5), (xb + 12, zh + 4.5), (xb + 12, zh + 12), (xb - 9, zh + 13.5)], -8.5, 8.5)     # its scoop
        ab(M, "Gap", xb + 12.2, 0, zh + 8.6, 0.3, 7, 3.2)
    elif stock_top == "cowl" or (e >= 1 and c["layout"] == "front"):
        x0, x1, hh = c.get("cowl", (xe - 40, xe + 30, 4))
        z = surf_z(c, (x0 + x1) / 2, 0, drop) - 0.5
        if c.get("cowl_front"):
            prism_y(M, "Paint", [(x0, z), (x1, z), (x1, z + hh - 0.6), (x1 - 4, z + hh), (x0 + 22, z + hh)], -c.get("cowl_w", 17), c.get("cowl_w", 17))
            ab(M, "Gap", x1 - 0.2, 0, z + hh / 2, 0.4, c.get("cowl_w", 17) - 3, hh / 2 - 0.8)
        else:
            prism_y(M, "Paint", [(x0, z), (x1, z), (x1 - 22, z + hh), (x0 + 4, z + hh), (x0, z + hh - 0.6)], -c.get("cowl_w", 17), c.get("cowl_w", 17))
            if c.get("cowl_mouth", True):
                ab(M, "Gap", x0 + 0.2, 0, z + hh / 2, 0.4, c.get("cowl_w", 17) - 3, hh / 2 - 0.8)
    if (e >= 3 or stock_top == "vents") and not (open_bay and c["layout"] == "front") and want("vents"):
        for s in (1, -1):
            for k in range(5):
                xx = (xe if c["layout"] == "front" else c.get("vents_x", L - 40)) + (k - 2) * 6
                zz = surf_z(c, xx, 30, drop)
                prism_y(M, "Satin", [(xx - 2.2, zz - 0.3), (xx + 2.2, zz - 0.3), (xx + 1.0, zz + 0.9), (xx - 2.2, zz + 0.4)], min(s * 20, s * 40), max(s * 20, s * 40))
    zx = mnt["exhaust"][2] - drop
    if not want("exhaust"):
        pass
    elif e >= 3:
        for y in (-7, 7):
            tube_x(M, "Chrome", -2.5, 6, y, zx + 4, 5.5, seg=16, cap0=False, cap1=False)
            tube_x(M, "Gap", -2.0, -1.0, y, zx + 4, 4.6, seg=16, cap0=True, cap1=False)
    else:
        rr = 1.25 if e >= 1 else 1.0
        for y, r in c["exhausts"]:
            tube_x(M, "Chrome", -2.0, 6, y, zx, r * rr, seg=16, cap0=False, cap1=False)
            tube_x(M, "Gap", -1.6, -0.8, y, zx, r * rr * 0.8, seg=16, cap0=True, cap1=False)
    if c.get("intakes") and want("intakes"):
        # intake_side: one deep recess cut into the side, its mouth a trapezoid that narrows toward the back, with strakes across it
        x0, x1, z0, z1 = c["intakes"]
        if e >= 3:
            x0 -= 6
            z1 += 4
        xm_ = (x0 + x1) / 2
        ys = (section(c, xm_, drop)[0][5][0] - 0.4) if not c.get("intake_flush") else side_y(c, xm_, (z0 + z1) / 2 - drop, drop) - 0.5
        mouth = [(x0, z0 - drop + 6), (x1, z0 - drop), (x1, z1 - drop), (x0, z1 - drop - 4)]      # bottom-rear, bottom-front, top-front, top-rear

        def at(xx, lo_edge):
            (xa, za), (xb, zb) = (mouth[0], mouth[1]) if lo_edge else (mouth[3], mouth[2])
            return za + (zb - za) * (xx - xa) / (xb - xa)
        for s in (1, -1):
            rng = lambda a, b: (min(s * a, s * b), max(s * a, s * b))
            prism_y(M, "Gap", mouth, *rng(ys - 12, ys + 0.2))
            for k in range(4):                                                   # the frame round the mouth, standing a little proud
                (ax, az), (bx, bz) = mouth[k], mouth[(k + 1) % 4]
                dx, dz = bx - ax, bz - az
                ln = math.hypot(dx, dz)
                nx, nz = dz / ln * 1.3, -dx / ln * 1.3
                prism_y(M, "Satin", [(ax, az), (bx, bz), (bx + nx, bz + nz), (ax + nx, az + nz)], *rng(ys - 0.6, ys + 0.9))
            for t in (0.36, 0.68):                                               # vanes inside it, from its floor to its roof
                xv = x0 + (x1 - x0) * t
                zl, zh = at(xv, True), at(xv, False)
                prism_y(M, "Satin", [(xv - 0.5, zl), (xv + 0.5, zl), (xv + 0.5, zh), (xv - 0.5, zh)], *rng(ys - 7, ys - 0.2))
    if c.get("louvres") and not open_bay and want("louvres"):
        x0, x1 = c["louvres"]
        for k in range(int((x1 - x0) // 9)):
            xx = x0 + 4 + k * 9
            w = HWC * curve(c["width"], xx)
            zz = surf_z(c, xx, 0.3 * w, drop)
            prism_y(M, "Satin", [(xx - 2.0, zz - 0.4), (xx + 2.0, zz - 0.4), (xx + 0.6, zz + 1.0), (xx - 1.6, zz + 0.9)], -0.42 * w, 0.42 * w)
    # front_lip: a lip (handling 1-2), a splitter on stays (handling 3)
    zf = mnt["front_lip"][2] - drop
    nw = nose_w(c, L - 6)
    if not want("lip"):
        pass
    elif h >= 3:
        prism_y(M, "Satin", [(L - 26, zf - 1.6), (L + 4, zf - 1.6), (L + 4, zf - 0.6), (L - 26, zf + 0.2)], -0.95 * nw, 0.95 * nw)
        for y in (-0.6 * nw, 0.6 * nw):
            ab(M, "Satin", L + 3, y, zf + 2, 0.4, 0.4, 3.5)
    elif h >= 1 or c.get("stock_lip"):
        prism_y(M, "Satin", [(L - 10, zf + 0.6), (L + 3, zf - 1.4), (L + 3.4, zf - 0.6), (L - 4, zf + 1.4)], -0.86 * nw, 0.86 * nw)
    # sills: side skirts (handling 2 and up), drawn as a profile with a lip that turns out at the bottom
    if h >= 2 and want("skirts"):
        xa, xb, zs = mnt["sills"]
        R = c["wheel_r"] + c["arch_gap"]
        segs = 8
        for s in (1, -1):
            for k in range(segs):
                xx0 = xa + R + 3 + k * (xb - xa - 2 * R - 6) / segs
                xx1 = xa + R + 3 + (k + 1) * (xb - xa - 2 * R - 6) / segs
                w = section(c, (xx0 + xx1) / 2, drop)[0][3][0]
                z = zs - drop
                prof = [(w - 4, z - 2.5), (w + 1.8, z - 2.5), (w + 2.0, z - 1.0), (w + 0.6, z + 4.5), (w - 4, z + 4.5)]
                prism_x(M, "Satin", [(s * y, zz) for y, zz in prof] if s > 0 else [(s * y, zz) for y, zz in reversed(prof)], xx0, xx1)
    # rear_deck: the stock spoiler, a ducktail (handling 2), a wing with an airfoil section on posts, with end plates (handling 3)
    x0, x1 = c["rear_deck"]
    zd = surf_z(c, x0 + 4, 0, drop)
    tw = HWC * curve(c["width"], x0 + 4)
    stock_wing = c.get("spoiler") in ("wing", "bridge")
    if not want("deck"):
        pass
    elif h >= 3 or stock_wing:
        race = h >= 3
        kind = "posts" if race or c["spoiler"] == "wing" else "bridge"
        m_ = "Satin" if race else c.get("wing_mat", "Paint")
        wz = zd + (c.get("wing_h", 22) if race else c.get("stock_wing_h", 14))
        ch_ = 1.0 if race else c.get("wing_chord", 0.85)
        fx = lambda u: x0 - 2.5 + (u + 2.5) * ch_
        foil = [(fx(22), wz + 0.9), (fx(19), wz + 2.4), (fx(12), wz + 2.9), (fx(2), wz + 2.0), (fx(-2.5), wz + 1.4), (fx(-2.5), wz + 0.4), (fx(6), wz - 0.2), (fx(16), wz - 0.1)]
        span = 0.88 * tw if kind == "posts" else 0.97 * tw
        prism_y(M, m_, foil, -span, span)
        if race:
            ab(M, "Satin", x0 - 2.2, 0, wz + 2.4, 0.3, 0.88 * tw, 1.0)              # the gurney flap
        for s in (1, -1):
            rng = lambda a, b: (min(s * a, s * b), max(s * a, s * b))
            if kind == "posts":
                if race or c.get("wing_plates", True):
                    plate = [(fx(-5), wz - 6), (fx(24), wz - 3), (fx(24), wz + 5), (fx(-5), wz + 6)]
                    prism_y(M, m_, plate, *rng(span, span + 1.0))
                if race:
                    post = [(x0 + 8, zd - 1), (x0 + 15, zd - 1), (x0 + 13, wz), (x0 + 6, wz)]
                    prism_y(M, "Satin", post, *rng(0.46 * tw, 0.46 * tw + 1.4))
                else:
                    # a stock wing's posts are body-coloured fins rooted in the deck, wide at the foot, so the wing reads as part of the car
                    yp = c.get("wing_post_y", 0.5) * tw
                    zf_ = surf_z(c, fx(10), yp, drop) - 2.0
                    post = [(fx(-1), zf_), (fx(22), zf_), (fx(16), wz + 0.5), (fx(4), wz + 1.5)]
                    prism_y(M, m_, post, *rng(yp, yp + 2.6))
            else:
                # the wing's ends come down into the rear fenders as their own panels
                zs_ = surf_z(c, x0 + 12, 0.9 * tw, drop) - 1.5
                prism_y(M, m_, [(fx(-3), zs_), (fx(26), zs_), (fx(24), wz + 1.0), (fx(-3), wz + 3.0)], *rng(span - 3.5, span))
    elif h >= 2 or c.get("spoiler") == "ducktail":
        prism_y(M, c.get("spoiler_mat", "Paint"), [(x1 + 16, zd - 0.6), (x1 + 16, zd + 0.2), (x0 + 1, zd + 6.5), (x0, zd + 6), (x0, zd - 0.6)], -0.9 * tw, 0.9 * tw)
    elif c.get("spoiler") == "lip":
        prism_y(M, c.get("spoiler_mat", "Paint"), [(x1 + 6, zd - 0.6), (x1 + 6, zd + 0.2), (x0 + 0.8, zd + 3.2), (x0, zd + 3.0), (x0, zd - 0.6)], -0.86 * tw, 0.86 * tw)
    # rear_valance: a diffuser (handling 3, or the car's own): a plate at the floor and fins
    zr = curve(c["bottom"], 24) - drop
    if (h >= 3 or c.get("diffuser")) and want("diffuser"):
        rw = HWC * curve(c["width"], 3)
        prism_y(M, "Satin", [(-1.5, zr + 6), (26, zr - 0.5), (26, zr + 0.5), (-1.5, zr + 7)], -0.75 * rw, 0.75 * rw)
        for k in range(6):
            yy = -0.6 * rw + k * 0.24 * rw
            prism_y(M, "Satin", [(-1.5, zr + 6.5), (26, zr), (26, zr + 2), (-1.5, zr + 15)], yy - 0.4, yy + 0.4)
    return M


# ---------------------------------------------------------------- the cars' sheets (CAR-DESIGN.md section 12)
def bay(c, ups, drop):
    """The engine bay with its lid off (CAR-DESIGN.md section 9): the engine on its mounts, with the turbo flange (stock), the turbos or the blower (fitted parts), and round it
    the bay itself: the floor, the inner fenders and strut towers, the firewall, and in front of a front engine the radiator."""
    M = Mesh(c["id"] + "_bay")
    blown = ups["engine"] >= 2 and c["engine"] == "big"
    turbo = ups["engine"] >= 2 and c["engine"] == "small"
    ind = c.get("stock_ind") or ("blower" if blown else "turbo" if turbo else "na")     # a car boosted from the factory keeps its own kind
    front = c["layout"] == "front"
    x0, x1 = (c["hood_gap"], L - 8) if front else (8, c["deck_gap"])
    xm = (x0 + x1) / 2
    w = HWC * min(curve(c["width"], x0 + 4), curve(c["width"], x1 - 4))
    zf = curve(c["bottom"], xm) - drop + 4
    zt = min(curve(c["belt"], x0), curve(c["belt"], x1)) - drop - 3
    ab(M, "Under", xm, 0, zf, (x1 - x0) / 2, 0.84 * w, 0.6)
    for s in (1, -1):
        ab(M, "Under", xm, s * 0.84 * w, (zf + zt) / 2, (x1 - x0) / 2, 0.8, (zt - zf) / 2)
        xs = c["wheels"][1] if front else c["wheels"][0]
        tube(M, "Block", (xs, s * 0.72 * w, zt - 26), (xs, s * 0.72 * w, zt - 1), 5.5, seg=14)
        tube(M, "Alu", (xs, s * 0.72 * w, zt - 1), (xs, s * 0.72 * w, zt + 0.2), 2.6, seg=10)
        for k in range(3):
            a = 2 * math.pi * k / 3
            tube(M, "Alu", (xs + 3.8 * math.cos(a), s * 0.72 * w + 3.8 * math.sin(a), zt - 1), (xs + 3.8 * math.cos(a), s * 0.72 * w + 3.8 * math.sin(a), zt + 0.6), 0.5, seg=6)
    R = c["wheel_r"] + c["arch_gap"] + 1.0
    for xw in c["wheels"]:
        if x0 < xw < x1:
            for s in (1, -1):                                      # the wheel tubs: the inner fenders round each wheel
                tube(M, "Under", (xw, s * 0.56 * w, c["wheel_r"] - drop), (xw, s * 0.85 * w, c["wheel_r"] - drop), R, seg=18)
    wall = x0 if front else x1
    ab(M, "Under", wall, 0, (zf + zt + 6) / 2, 0.8, 0.86 * w, (zt + 6 - zf) / 2)
    if front:
        ab(M, "Cooler", L - 15, 0, (zf + zt) / 2 + 2, 1.5, 0.58 * w, (zt - zf) / 2 - 3)
        ab(M, "Satin", L - 13, 0, zt - 1, 1.0, 0.62 * w, 1.2)
        obox(M, "Satin", (x0 + 18, -0.6 * w, zt - 12), (8, 0, 0), (0, 6, 0), (0, 0, 9))     # the battery, its terminals
        for dx, m in ((-4.5, "Tail"), (4.5, "Alu")):
            tube(M, m, (x0 + 18 + dx, -0.6 * w + 3, zt - 3), (x0 + 18 + dx, -0.6 * w + 3, zt - 1.2), 1.0, seg=8)
        obox(M, "Satin", (x0 + 14, 0.58 * w, zt - 8), (7, 0, 0), (0, 6, 0), (0, 0, 6))      # the fuse box, its lid's seam
        ab(M, "Gap", x0 + 14, 0.58 * w, zt - 4.5, 7.05, 6.05, 0.25)
        tube(M, "Reservoir", (L - 34, 0.62 * w, zt - 16), (L - 34, 0.62 * w, zt - 3), 4.5, seg=14)   # the coolant tank, its cap
        tube(M, "Satin", (L - 34, 0.62 * w, zt - 3), (L - 34, 0.62 * w, zt - 1.5), 2.2, seg=10)
        tube(M, "Alu", (x0 + 1, -0.32 * w, zt - 10), (x0 + 13, -0.32 * w, zt - 10), 2.6, seg=10)          # the brake master cylinder
        tube(M, "Reservoir", (x0 + 6, -0.32 * w, zt - 8), (x0 + 6, -0.32 * w, zt - 3), 3.0, seg=10)
    else:
        ab(M, "Under", x0, 0, (zf + zt) / 2, 0.8, 0.86 * w, (zt - zf) / 2)
        tube(M, "Reservoir", (x1 - 16, 0.55 * w, zt - 14), (x1 - 16, 0.55 * w, zt - 3), 4.5, seg=14)     # the coolant tank, its cap
        tube(M, "Satin", (x1 - 16, 0.55 * w, zt - 3), (x1 - 16, 0.55 * w, zt - 1.5), 2.2, seg=10)
    engine(M, c["motor"], c["engine_x"], c["engine_z"] - drop, ind=ind, fwd=(L - 17) if front else c["engine_x"] + 10, cover=c.get("cover_mat", "Cover"), rear_turbos=not front)
    return M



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
        glass=(100, 150, 238, 292), side_glass=(132, 282), tumble=0.82, crown=4.0, waist=0.46, sill=0.18, shoulder_y=0.976,
        wheels=(88, 362), wheel_r=32, tire_w=24, rim_share=0.56, arch_gap=3.5, track=0.97, dish=3.0, spokes=5, spoke_w=0.22, lugs=5,
        doors=[152, 282], hood_gap=296, deck_gap=96,
        face=dict(grille=(58, 80), grille_w=0.93, head="round", head_z=70, head_r=7.5, head_y=(0.70,), bars=5, vbars=(-0.5, 0, 0.5), grille_frame="Chrome"),
        tail=dict(kind="blocks", z=78, h=10, y=(0.30, 0.86)),
        bumper="chrome", markers=True, mirror_mat="Chrome", mirror_r=3.4, char=0.58,
        motor="v8", engine_x=368, engine_z=42, cover="#a32a1d", fuel=(30, 80, -1), stripes=True,
        engine_stock="cowl", cowl=(322, 400, 3.5), spoiler="lip", rear_deck=(0, 12),
        exhausts=((-38, 3.6), (38, 3.6)), caliper="#2a2b2e",
    ),
    # SUPERCELL, from a 2005 Ford GT. Recognized by: the cab pushed forward and the long rear deck; the big side intakes behind the doors; the hood's vents over the radiator;
    # slim lamps swept up the front fenders; four round tail lamps over a diffuser; centre exhausts; twin stripes. Mid engine, rear drive. Roof 112, sill 11, 19-inch wheels
    # on low tires, a ten-spoke. Character line: the shoulder rising from the door to the rear haunch.
    "supercell": dict(
        id="supercell", kind="supercar", layout="mid", engine="small", paint="#1b4796", metallic=True, stripe_color="#e9e7e0", wheel_color="#b9bdc2",
        top=[(0, 72), (2, 97), (7, 95), (50, 100), (120, 104), (175, 109), (215, 112), (262, 108), (312, 86), (390, 74), (440, 64), (450, 50)],
        belt=[(0, 92), (50, 95), (175, 90), (300, 76), (400, 70), (450, 58)],
        bottom=[(0, 22), (16, 13), (60, 11), (400, 11), (434, 13), (450, 20)],
        width=[(0, 0.88), (20, 0.95), (90, 0.965), (200, 0.955), (310, 0.985), (420, 0.955), (450, 0.82)], flare={0: ("round", 3.2)},
        valley=[(0, 1.5), (150, 1.5), (166, 0), (318, 0), (334, 2.5), (440, 2.5), (450, 1.5)],
        glass=(168, 192, 262, 316), side_glass=(176, 304), tumble=0.74, crown=3.0, waist=0.42, tuck=0.84,
        wheels=(80, 360), wheel_r=33, tire_w=28, rim_share=0.72, arch_gap=3.5, track=0.97, dish=2.5, spokes=10, spoke_w=0.09, lugs=5,
        doors=[178, 300], hood_gap=330, deck_gap=160,
        face=dict(grille=(22, 34), grille_w=0.55, head="band", head_z=48, head_x=(L - 40, L - 6), bars=3),
        tail=dict(kind="round", z=80, r=6.2, y=(0.60, 0.82)),
        bumper="split", stripes=True, fuel=(150, 92, 1), mirror_shape="wedge", mirror_r=3.0, char=0.52, scallop=0.965,
        motor="v8", engine_x=112, engine_z=36,
        engine_stock="vents", vents_x=L - 42, scoop=(118, 176, 9.0), tail_cap="Satin", louvres=(60, 158), spoiler=None, rear_deck=(2, 18), diffuser=True,
        exhausts=((-7, 4.8), (7, 4.8)), caliper="#3a3c40",
    ),
    # GUST, from a 1987-93 Fox-body Mustang 5.0 hatchback. Recognized by: the upright, boxy eighties shape; flush square headlamps beside a slot of a grille; the hatch's long
    # sloping rear glass; black lower cladding; louvred tail lamps; a hood bulge over the V8. Front engine, rear drive. Roof 132, sill 14, 15-inch wheels, a turbine-style rim.
    "gust": dict(
        id="gust", kind="muscle", layout="front", engine="big", paint="#e4e2dc", wheel_color="#a9adb2",
        top=[(0, 62), (3, 92), (25, 97), (45, 100), (110, 118), (170, 131), (250, 132), (268, 124), (300, 97), (380, 92), (440, 88), (450, 82)],
        belt=[(0, 92), (60, 95), (170, 92), (300, 90), (440, 86), (450, 82)],
        bottom=[(0, 28), (14, 17), (60, 14), (400, 14), (436, 18), (450, 26)],
        width=[(0, 0.92), (12, 0.97), (95, 0.99), (160, 0.98), (250, 0.975), (360, 0.985), (440, 0.95), (450, 0.9)],
        glass=(45, 170, 250, 300), side_glass=(150, 292), tumble=0.82, crown=3.0, waist=0.5, char=0.55, arch="flat", sill=0.2,
        wheels=(95, 362), wheel_r=31, tire_w=23, rim_share=0.55, arch_gap=3.5, track=0.97, dish=3.0, spokes=5, spoke_w=0.26, lugs=4,
        doors=[175, 296], hood_gap=308, deck_gap=40,
        face=dict(grille=(54, 60), grille_w=0.5, head="rect", rects=[(0.42, 0.86, 64, 75)], bars=1),
        tail=dict(kind="blocks", z=80, h=14, y=(0.35, 0.9), louvres=3),
        bumper="split", rocker="Satin", mirror_mat="Satin", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(40, 78, -1),
        engine_stock="cowl", cowl=(322, 400, 2.5), cowl_mouth=False, spoiler="lip", rear_deck=(2, 14),
        exhausts=((-40, 3.2), (40, 3.2)), caliper="#2a2b2e", motor="v8", engine_x=372, engine_z=40,
    ),
    # SQUALL, from a 1987 Buick Grand National. Recognized by: the formal, square coupe roof with an upright rear window; all black; quad square headlamps either side of a
    # grille of vertical bars; a power bulge on the hood; a turbocharged V6 from the factory. Front engine, rear drive. Roof 136, sill 15, 16-inch mesh-look wheels.
    "squall": dict(
        id="squall", kind="coupe", layout="front", engine="small", paint="#141518", metallic=True, wheel_color="#c9ccd0", stock_ind="turbo",
        top=[(0, 72), (3, 92), (60, 96), (105, 97), (120, 104), (150, 134), (250, 136), (268, 128), (300, 99), (380, 96), (440, 93), (450, 86)],
        belt=[(0, 94), (80, 96), (200, 94), (300, 93), (440, 90), (450, 86)],
        bottom=[(0, 32), (14, 18), (60, 15), (400, 15), (436, 19), (450, 28)],
        width=[(0, 0.93), (12, 0.97), (90, 0.98), (200, 0.975), (360, 0.98), (440, 0.95), (450, 0.91)],
        glass=(108, 150, 252, 300), side_glass=(132, 292), tumble=0.86, crown=2.5, waist=0.5, char=0.5, arch="flat", sill=0.19, shoulder_z=0.9,
        wheels=(90, 360), wheel_r=33, tire_w=24, rim_share=0.58, arch_gap=3.5, track=0.97, dish=2.5, spokes=14, spoke_w=0.07, lugs=5,
        doors=[158, 296], hood_gap=306, deck_gap=104,
        face=dict(grille=(54, 78), grille_w=0.34, head="rect", rects=[(0.42, 0.62, 64, 73), (0.64, 0.86, 64, 73)], bars=0,
                  vbars=(-0.85, -0.6, -0.35, -0.1, 0.1, 0.35, 0.6, 0.85), grille_frame="Chrome"),
        tail=dict(kind="blocks", z=78, h=12, y=(0.2, 0.92), louvres=2),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(36, 80, -1),
        engine_stock="cowl", cowl=(330, 410, 3.0), cowl_mouth=False, cowl_w=20, spoiler=None, rear_deck=(2, 14),
        exhausts=((-38, 3.0), (38, 3.0)), caliper="#2a2b2e", motor="v6", engine_x=378, engine_z=40,
    ),
    # DOWNBURST, from a 1963 Corvette Sting Ray split-window coupe. Recognized by: the long, pointed nose with its lamps hidden under pop-up doors; the fastback with its rear
    # window split by a spine; the sharp crease round the body's middle; the vents behind the front wheels; four round tail lamps; chrome blades at the corners; hubcaps.
    # Front engine, rear drive. Roof 124, sill 13, 15-inch wheels.
    "downburst": dict(
        id="downburst", kind="sports", layout="front", engine="big", paint="#8ea3b6", metallic=True, wheel_color="#a9adb2",
        top=[(0, 60), (3, 80), (20, 86), (50, 90), (90, 98), (150, 118), (190, 124), (225, 123), (245, 114), (280, 90), (380, 84), (428, 76), (444, 66), (450, 58)],
        belt=[(0, 80), (60, 85), (150, 84), (280, 84), (440, 74), (450, 66)],
        bottom=[(0, 26), (14, 16), (60, 13), (400, 13), (436, 17), (450, 30)],
        width=[(0, 0.86), (20, 0.94), (88, 0.975), (170, 0.95), (260, 0.94), (352, 0.975), (430, 0.9), (450, 0.78)], flare={0: ("round", 1.5), 1: ("round", 1.5)},
        valley=[(0, 0), (280, 0), (296, 2.5), (420, 3.0), (450, 2.0)],
        glass=(80, 190, 226, 280), side_glass=(160, 272), tumble=0.78, crown=3.0, waist=0.5, char=0.56, scallop=0.965, split=True,
        wheels=(88, 352), wheel_r=31, tire_w=22, rim_share=0.58, arch_gap=3.5, track=0.97, dish=2.0, spokes=6, spoke_w=0.12, lugs=5, hubcap=True,
        doors=[165, 278], hood_gap=284, deck_gap=60,
        face=dict(grille=(24, 34), grille_w=0.62, head="popup", head_x=(L - 50, L - 22), head_y0=0.42, head_y1=0.78, head_z=60, bars=2, grille_frame="Chrome"),
        tail=dict(kind="round", z=66, r=5.2, y=(0.52, 0.75)),
        bumper="corners", gills=(318, 2), mirror_mat="Chrome", mirror_r=3.0,
        engine_stock="vents", spoiler=None, rear_deck=(2, 14),
        exhausts=((-30, 2.8), (30, 2.8)), caliper="#2a2b2e", motor="v8", engine_x=372, engine_z=36,
    ),
    # DERECHO, from a Shelby Cobra 427 roadster. Recognized by: no roof, a low windscreen in a chrome frame and the cockpit open behind it; huge hips over the rear wheels and a
    # pinched waist; the oval mouth with round lamps above it; side exhausts along the sills; a forward-facing hood scoop; knock-off wheels; Le Mans stripes. Front engine set
    # back behind the front axle, rear drive. Screen top 112, sill 12.
    "derecho": dict(
        id="derecho", kind="roadster", layout="front", engine="big", paint="#1c3557", stripes=True, stripe_color="#eae8e2", wheel_color="#b8bcc0",
        top=[(0, 58), (4, 76), (40, 84), (100, 88), (150, 86), (250, 86), (270, 84), (345, 84), (420, 78), (445, 70), (450, 64)],
        belt=[(0, 72), (100, 82), (200, 79), (345, 80), (450, 62)],
        bottom=[(0, 26), (14, 15), (60, 12), (400, 12), (436, 15), (450, 24)],
        width=[(0, 0.86), (30, 0.93), (100, 0.96), (165, 0.87), (230, 0.87), (345, 0.965), (420, 0.91), (450, 0.78)], flare={0: ("round", 3.6), 1: ("round", 3.2)},
        glass=(150, 150, 250, 250), side_glass=(0, 0), tumble=0.8, crown=3.0, waist=0.5, char=0.58, open=(152, 250), screen_h=33,
        wheels=(100, 345), wheel_r=30, tire_w=26, rim_share=0.6, arch_gap=3.5, track=0.97, dish=3.0, spokes=6, spoke_w=0.12, lugs=0, spinner=True,
        doors=[160, 245], hood_gap=262, deck_gap=120,
        face=dict(grille=(30, 52), grille_w=0.42, head="round", head_z=66, head_r=7.0, head_y=(0.72,), bars=3, grille_frame="Chrome"),
        tail=dict(kind="round", z=62, r=4.5, y=(0.55, 0.72)),
        bumper="chrome", side_pipes=(140, 305), mirror_mat="Chrome", mirror_r=3.0, mirror_back=-4,
        engine_stock="cowl", cowl=(300, 362, 4.0), cowl_front=True, cowl_w=14, spoiler=None, rear_deck=(2, 14),
        exhausts=(), caliper="#2a2b2e", motor="v8", engine_x=318, engine_z=36,
    ),
    # HAILSTONE, from a Dodge Challenger SRT Hellcat. Recognized by: the long, square modern-retro body; four round lamps with lit rings sunk in a full-width grille; a
    # forward-facing scoop on the hood; a full-width tail lamp bar; big dark wheels. A supercharged V8 from the factory. Front engine, rear drive. Roof 143, sill 14, 20-inch wheels.
    "hailstone": dict(
        id="hailstone", kind="modern_muscle", layout="front", engine="big", paint="#3e2457", metallic=True, wheel_color="#2b2c2f", stock_ind="blower",
        top=[(0, 74), (3, 98), (40, 102), (98, 103), (112, 108), (150, 140), (250, 143), (272, 134), (302, 104), (380, 100), (440, 98), (450, 92)],
        belt=[(0, 100), (80, 102), (200, 100), (300, 99), (440, 97), (450, 92)],
        bottom=[(0, 32), (14, 18), (60, 14), (400, 14), (436, 18), (450, 28)],
        width=[(0, 0.94), (12, 0.98), (88, 1.0), (180, 0.985), (260, 0.98), (368, 1.0), (440, 0.97), (450, 0.93)],
        glass=(112, 150, 250, 302), side_glass=(132, 294), tumble=0.84, crown=3.5, waist=0.5, char=0.52, sill=0.2, rocker="Satin", shoulder_z=0.9,
        wheels=(88, 368), wheel_r=35, tire_w=26, rim_share=0.66, arch_gap=3.5, track=0.97, dish=2.0, spokes=10, spoke_w=0.1, lugs=5,
        doors=[160, 298], hood_gap=308, deck_gap=100,
        face=dict(grille=(66, 92), grille_w=0.94, head="round", head_z=80, head_r=6.0, head_y=(0.66, 0.84), halo=True, bars=5, vbars=(-0.6, -0.3, 0, 0.3, 0.6)),
        tail=dict(kind="bar", z=86, h=9, y=0.92),
        bumper="split", mirror_shape="wedge", mirror_r=3.2, handle_mat="Satin", fuel=(60, 96, 1),
        engine_stock="cowl", cowl=(330, 400, 3.5), cowl_front=True, cowl_w=12, spoiler="lip", rear_deck=(2, 14),
        exhausts=((-42, 4.2), (42, 4.2)), caliper="#c8241f", motor="v8", engine_x=372, engine_z=44,
    ),
    # THUNDERHEAD, from a 1996 Dodge Viper GTS. Recognized by: a very long, low hood and the cab set far back; the double-bubble roof; gills behind the front wheels; vents in
    # the hood; lamps set into the fenders' tops; an oval mouth; a ducktail; wide three-spoke wheels. A V10 set behind the front axle, rear drive. Roof 121, sill 12, 18-inch wheels.
    "thunderhead": dict(
        id="thunderhead", kind="sports", layout="front", engine="big", paint="#a51c1f", wheel_color="#b8bcc1",
        top=[(0, 72), (4, 90), (30, 94), (70, 96), (100, 100), (150, 117), (190, 122), (225, 121), (245, 113), (290, 86), (360, 80), (420, 73), (442, 64), (450, 55)],
        belt=[(0, 90), (60, 92), (150, 88), (290, 82), (420, 72), (450, 58)],
        bottom=[(0, 24), (14, 14), (60, 12), (400, 12), (436, 16), (450, 27)],
        width=[(0, 0.92), (20, 0.96), (82, 0.975), (160, 0.94), (260, 0.95), (350, 1.0), (430, 0.92), (450, 0.8)], flare={0: ("round", 2.4)},
        valley=[(0, 0), (292, 0), (308, 3.0), (430, 3.0), (450, 2.0)],
        glass=(100, 150, 226, 290), side_glass=(140, 282), tumble=0.76, crown=3.0, waist=0.5, char=0.5, bubble=1.8,
        wheels=(82, 350), wheel_r=33, tire_w=30, rim_share=0.64, arch_gap=3.5, track=0.97, dish=3.0, spokes=3, spoke_w=0.32, lugs=6,
        doors=[158, 284], hood_gap=296, deck_gap=92,
        face=dict(grille=(22, 40), grille_w=0.5, head="band", head_z=56, head_x=(L - 34, L - 8), bars=3),
        tail=dict(kind="blocks", z=80, h=8, y=(0.55, 0.88)),
        bumper="split", gills=(312, 3), mirror_shape="wedge", mirror_r=3.0,
        engine_stock="vents", spoiler="ducktail", rear_deck=(2, 14),
        exhausts=((-10, 3.6), (10, 3.6)), caliper="#3a3c40", motor="v10", engine_x=340, engine_z=34,
    ),
}


from hero_europe import EUROPE
from hero_asia import ASIA
CARS.update(EUROPE)
CARS.update(ASIA)
from hero_rebuild import REBUILD
for _k, _f in REBUILD.items():
    _f(CARS[_k])


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def build(c, ups, open_bay=False):
    use_car(c)
    drop = (0, 0.5, 1.0, 1.5)[ups["handling"]]      # stance: lowered by the suspension parts, cm [invented, for Jay]
    setup_mats(c)
    bay_x = None
    if open_bay:
        bay_x = (c["hood_gap"] + 0.5, L - 6) if c["layout"] == "front" else (6, c["deck_gap"] - 0.5)
    objs = [body(c, drop, bay=bay_x), arches(c, drop)]
    d = details(c, drop)
    grille(d, c, drop, cooler=ups["engine"] >= 2 and c["engine"] == "small" and c["layout"] == "front")
    objs.append(d.obj(sharp=40, bevel=0.3))
    objs.append(parts(c, ups, drop, open_bay).obj(sharp=40, bevel=0.3))
    objs += [wheel(c, xw, s, ups["brakes"]) for xw in c["wheels"] for s in (1, -1)]
    inner = bay(c, ups, drop).obj(sharp=40, bevel=0.25)       # the engine and its bay: seen with the lid off and in the garage, not counted in the car's budget
    return objs, drop, inner


def measure(c, objs, drop):
    """CAR-DESIGN.md section 2's numbers, as built (tools/verify-hero.mjs holds them)."""
    # the triangles the game will draw: the shapes as built, before the small bevel the renders add to catch the light on hard edges
    tris = sum(len(p.vertices) - 2 for ob in objs for p in ob.data.polygons)
    xd = (c["doors"][0] + c["doors"][-1]) / 2
    roof = max(curve(c["top"], x) for x in range(0, 451, 2)) - drop
    if c.get("open"):
        roof = curve(c["belt"], c["open"][1]) - drop + c.get("screen_h", 30)
    shoulder = curve(c["belt"], xd) - drop
    sill = curve(c["bottom"], xd) - drop
    return {"tris": tris, "tire_d": 2 * c["wheel_r"], "shoulder": round(shoulder, 1), "roof": round(roof, 1), "ride": round(sill, 1),
            "wheel_to_shoulder": round(2 * c["wheel_r"] / shoulder, 3), "greenhouse": round((roof - shoulder) / (roof - sill), 3),
            "arch_gap": round(c["arch_gap"] - drop, 1), "tire_inset": round(max(HWC * curve(c["width"], x) + sum(flare_at(c, x)) for x in c["wheels"]) - HWC * c.get("track", 0.97), 1),
            "kind": c["kind"], "layout": c["layout"], "drive": c.get("drive", "rwd"), "dash_to_axle": round(c["wheels"][1] - c["glass"][3], 1),
            "dash_share": round((c["wheels"][1] - c["glass"][3]) / (c["wheels"][1] - c["wheels"][0]), 3)}


def stage(fl="#5d6066"):
    sc = bpy.context.scene
    floor = bpy.data.meshes.new("floor")
    bmf = bmesh.new()
    bmesh.ops.create_grid(bmf, x_segments=1, y_segments=1, size=60)
    bmf.to_mesh(floor)
    fo = bpy.data.objects.new("floor", floor)
    sc.collection.objects.link(fo)
    floor.materials.append(mat("Floor", fl, 0.0, 0.78))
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
    sc.cycles.samples = int(os.environ.get("SAMPLES", 64))
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x, sc.render.resolution_y = 1400, 860
    return cam, co


def shoot(cam, co, path, at, target, lens):
    cam.lens = lens
    co.location = at
    co.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("rendered", path)


def render(c, name):
    """CAR-DESIGN.md section 10: a longer lens from farther back, about eye height. A bay view looks down into the open engine bay."""
    cam, co = stage()
    car = (0, 0, 0.58)
    if name.startswith("bay"):
        t = Vector(((c["engine_x"] - L / 2) * CM, 0, (c["engine_z"] + 14) * CM))
        off = Vector((2.9, -3.0, 2.9)) if c["layout"] == "front" else Vector((-3.4, -1.9, 3.7))
        shoot(cam, co, f"{OUT}/{c['id']}-{name}.png", tuple(t + off), tuple(t), 50)
        return
    shots = (("", (9.6, -8.0, 1.45), 80), ("-side", (0.0, -13.5, 0.85), 85), ("-rear", (-9.4, -7.6, 1.9), 80))
    if os.environ.get("SHOTS") == "quick":
        shots = (shots[0], shots[2])
    if os.environ.get("SHOTS") == "proof":
        xr0, xr1, xf1, xf0 = c["glass"]
        ex = xf1 - 0.25 * (xf1 - xr1)
        ez = curve(c["top"], ex) - 16
        eye = ((ex - L / 2) * CM, 0.36, ez * CM)
        ahead = (eye[0] + 6.0, 0.36, eye[2] - 0.55)
        shots = (shots[0], shots[1])
        for suffix, at, lens in shots:
            shoot(cam, co, f"{OUT}/{c['id']}-{name}{suffix}.png", at, car, lens)
        g_ = MATS.get("Glass") or bpy.data.materials.get("Glass")
        if g_:
            g_.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.08   # see out through the glass, as the driver does
        shoot(cam, co, f"{OUT}/{c['id']}-{name}-eye.png", eye, ahead, 18)
        return
    if name == "race":
        shots = (("", (9.6, -8.0, 1.45), 80), ("-rear", (-9.4, -7.6, 1.9), 80))
        if os.environ.get("SHOTS") == "light":
            shots = shots[:1]
    for suffix, at, lens in shots:
        shoot(cam, co, f"{OUT}/{c['id']}-{name}{suffix}.png", at, car, lens)


def lineup():
    """Every engine type in a row, each with its turbos fitted and its own name: where the turbo goes on each."""
    clear()
    setup_mats({"paint": "#888888"})
    mat("Label", "#f2f2f2", 0.0, 0.5)
    ids = list(ENGINES)
    for k, eid in enumerate(ids):
        gx, gy = (k % 3 - 1) * 1.5, (1 - k // 3) * 1.4
        M = Mesh("engine_" + eid)
        engine(M, eid, gx * 100 + L / 2, 34, ind="turbo", y0=gy * 100)
        M.obj(sharp=40, bevel=0.25)
        cu = bpy.data.curves.new("label_" + eid, "FONT")
        cu.body = ENGINES[eid]["name"]
        cu.size = 0.13
        cu.align_x = "CENTER"
        ob = bpy.data.objects.new("label_" + eid, cu)
        ob.location = (gx, gy - 0.5, 0.002)
        ob.data.materials.append(MATS["Label"])
        bpy.context.scene.collection.objects.link(ob)
    cam, co = stage("#55585d")
    shoot(cam, co, f"{OUT}/engines.png", (1.0, -4.2, 5.6), (0, -0.05, 0.0), 30)


def main():
    os.makedirs(OUT, exist_ok=True)
    out = {}
    for cid, c in CARS.items():
        if ONLY and cid not in ONLY:
            continue
        for name, ups, open_bay in (("stock", {"engine": 0, "brakes": 0, "handling": 0}, False), ("race", {"engine": 3, "brakes": 3, "handling": 3}, False),
                                     ("bay-stock", {"engine": 0, "brakes": 0, "handling": 0}, True), ("bay-race", {"engine": 3, "brakes": 3, "handling": 3}, True)):
            clear()
            objs, drop, inner = build(c, ups, open_bay)
            if not open_bay:
                m = measure(c, objs, drop)
                out[f"{cid}-{name}"] = m
                print(cid, name, json.dumps(m))
            if os.environ.get("SHOTS") == "none" or (os.environ.get("SHOTS") in ("quick", "stock", "proof") and name != "stock"):
                continue                                    # measure only, no renders (quick: the stock car alone)
            if not (os.environ.get("SHOTS") == "light" and name == "bay-race"):
                render(c, name)
    if (not ONLY or "engines" in ONLY) and os.environ.get("SHOTS") != "none":
        lineup()
    if out:
        old = {}
        if os.path.exists(f"{OUT}/measure.json"):
            with open(f"{OUT}/measure.json") as f:
                old = json.load(f)
        old.update(out)
        with open(f"{OUT}/measure.json", "w") as f:
            json.dump(dict(sorted(old.items())), f, indent=1)


if __name__ == "__main__":
    main()
