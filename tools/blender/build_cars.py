"""Builds the fifteen Endless cars and three traffic bodies as one GLB, in three regions (Jay, 14 December 2026: "model each car after a real life counterpart,
without copying directly"; 22 December: "Instead of three brands, let's do regions. America, Europe and Asia", "Your picks" on the plan). The three made-up makes' looks carry on as
each region's styling cues (hw America, au Europe, rw Asia). Each body is drawn from a real car, never copied and never named in the game (cars.js REGIONS):
  America:  Economy Fiesta ST, GT Mustang EcoBoost, Tuner Mustang GT, Sports Corvette C8 (mid-engine), Hyper Ford GT.
  Europe:   Economy Golf, GT Golf GTI, Tuner M2, Sports 911 (rear-engine), Hyper McLaren P1.
  Asia:     Economy Civic hatch, GT WRX, Tuner Civic Type R, Sports GT-R (a closed coupe now, not the roadster), Hyper Lexus LFA (front-engine).
The make plan of 14 December, as region cues:

  America (Hartwell, the speed cars, American muscle):  a long hood with a raised spine, ONE wide stripe off-centre over hood, roof and deck, raked lamps, chevron tails, wings that grow with the tier.
  Europe (Aurenheim, the braking cars, German luxury):  upright cabins under a dark roof, the "horizon" chrome band all round the waist, stacked twin-bar lamps, big rims, red calipers from Tuner up.
  Asia (Rhenwerk, the handling cars, driver's cars): wheels at the corners, the "split", a black band down the centre line, lamp bars that stop short of it, flared arches from Tuner up.
  (Jay, 15 December: "Develop the brand identities further as you go, they need to be just a little more unique".)
  Traffic:  a Hartwell compact pickup, an Aurenheim compact van and a Rhenwerk crossover, beside the Economy and Sedan cars.

Every body fits the sim's car, 4.5 by 1.8 m (sim/traffic.js VEHICLES.car), so nothing the sim reads changes. Heights are the model's own (the game keeps them; actors.js).
Blender axes: +X forward, +Z up, +Y the left of travel (glTF export maps them to three's +x forward, +y up, +z right). Origin: the centre of the car on the road.
Each object carries extras the game reads: size [length, height, width] and the lamps' places (head and tail: x, height, half-spread) in three's axes.
Usage (Blender as a Python module, pip install bpy): python build_cars.py src/game/three/models/cars.glb [RENDER.png]
Writes OUT.glb and OUT.glb.js (the same bytes as base64, which the game imports).
Profiles are in centimetres from the tail (x 0 at the back, 450 at the front) and from the road, as on the brand plan page; every number in them is [invented, for Jay].
"""
import sys, math
import bpy, bmesh
from mathutils import Matrix, Vector

OUT = sys.argv[1]
RENDER = sys.argv[2] if len(sys.argv) > 2 else None
LEN, WID = 4.5, 1.8          # the sim's car [sim/traffic.js VEHICLES.car]
HW = WID / 2


def lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}
# Paint, Glass, Dark, Tire, Head and Tail are mapped to the game's own materials by name (actors.js); Trim, Stripe, Caliper and CaliperUp (the upgraded brakes' calipers) keep these colours.
SPEC = {
    "Paint": ("#f4f4f2", 0.25, 0.55), "Glass": ("#1b2632", 0.5, 0.15), "Dark": ("#23262d", 0.2, 0.6), "Tire": ("#141416", 0.0, 0.9),
    "Trim": ("#c9cdd3", 0.3, 0.35), "Stripe": ("#f6f4ee", 0.1, 0.5), "Caliper": ("#d8262c", 0.1, 0.5),
    "CaliperUp": ("#f2c31b", 0.15, 0.4),
    "Head": ("#fff1cf", 0.0, 0.4, "#ffd9a0", 1.0), "Tail": ("#4a0c0c", 0.0, 0.5, "#ff2a1a", 0.3),
}


def mat(name, hexstr, metal=0.2, rough=0.6, emit=None, strength=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(hexstr)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if emit:
        p.inputs["Emission Color"].default_value = lin(emit)
        p.inputs["Emission Strength"].default_value = strength
    MATS[name] = m
    return m


class Part:
    """One bmesh per vehicle; every piece carries its material index, so a vehicle exports as one mesh (one draw call per material)."""

    def __init__(self, name):
        self.name, self.mats = name, []
        # THE PARTS THAT COME OFF (Jay, 16 December: "some body damage/lost parts on impact"; he picked "Built in Blender"): a damage car's pieces go into named
        # groups (bumpers, hood, wing, wheels); "" is the rest, the core. The car itself is exported whole as before; the core and each part are exported as well
        # (NAME~core, NAME~part), each part with its origin at its own centre, for the game to throw on a crash (three/actors.js).
        self.bms, self.group = {"": bmesh.new()}, ""
        # faces that are seen from one side only (a rim's face, a well's wall, a lip's visible faces): built facing out and left out of the normals' recalculation,
        # which can only orient a closed piece; they keep the car under its triangle budget (tools/verify-carmodels.mjs)
        self.fixed = set()

    @property
    def bm(self):
        return self.bms[self.group]

    def into(self, group, on=True):
        """Puts what follows into a named part (only on a damage car, `on`); into("") goes back to the core."""
        g = group if on else ""
        self.bms.setdefault(g, bmesh.new())
        self.group = g

    def mi(self, m):
        m = MATS[m]
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def hexa(self, m, c):
        """Eight corners: bottom 4 then top 4, each ring in the same winding."""
        bm, i = self.bm, self.mi(m)
        v = [bm.verts.new(p) for p in c]
        for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
            bm.faces.new([v[k] for k in f]).material_index = i

    def box(self, m, x0, x1, y0, y1, z0, z1):
        self.hexa(m, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])

    def both(self, m, x0, x1, y0, y1, z0, z1):
        self.box(m, x0, x1, y0, y1, z0, z1)
        self.box(m, x0, x1, -y1, -y0, z0, z1)

    def face(self, m, pts, out):
        """One face, seen from the side `out` points to only."""
        bm, i = self.bm, self.mi(m)
        v = [bm.verts.new(p) for p in pts]
        f = bm.faces.new(v)
        f.normal_update()
        if f.normal.dot(Vector(out)) < 0:
            f.normal_flip()
        f.material_index = i
        self.fixed.add(f)

    def disc(self, m, r, at, s, seg=10):
        """A flat disc standing in the xz plane at `at`, facing out to side s (a wheel's rim)."""
        x, y, z = at
        self.face(m, [(x + r * math.cos(2 * math.pi * k / seg), y, z + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)], (0, s, 0))

    def cyl(self, m, r, depth, at, seg=12):
        mx = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        before = set(self.bm.faces)
        bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=depth, matrix=mx)
        i = self.mi(m)
        for f in set(self.bm.faces) - before:
            f.material_index = i

    def loft(self, m, slices, z0, hw, ch, arches=()):
        """The lower body: a run of cross-sections along x (x, top z, width factor), each a hexagon with its upper corners chamfered by ch, from the sill z0 up.
        `arches` (hub x, hub z, radius) cut a wheel arch into the sill at each axle, across the body's width: four more sections an axle, at the arch's corners.
        Where a hood is too low over an arch (ARCH_ROOF; the hypercars' front wheels) the arch is not cut: between its feet the body narrows to just inside the tyres,
        and build() stands a fender there (fender()). Returns those arches and the top's height along x."""
        bm, i = self.bm, self.mi(m)

        def lerp(x, k):
            for (xa, *va), (xb, *vb) in zip(slices, slices[1:]):
                if xa <= x <= xb:
                    t = 0.0 if xb == xa else (x - xa) / (xb - xa)
                    return va[k] + (vb[k] - va[k]) * t
            return slices[0][1 + k] if x < slices[0][0] else slices[-1][1 + k]
        pods = set()
        for k, a in enumerate(arches):
            f0, _, _, f1 = arch_xs(a, z0)
            if any(lerp(x, 0) - arch_z(a, z0, x) < ARCH_ROOF for x in (f0 + (f1 - f0) * j / 40 for j in range(1, 40))):
                pods.add(k)
        xs = {x for x, _, _ in slices}
        for k, a in enumerate(arches):
            f0, h0, h1, f1 = arch_xs(a, z0)
            xs |= {f0, f0 + 1e-4, f1 - 1e-4, f1} if k in pods else {f0, h0, h1, f1}
        xs = sorted(x for x in xs if slices[0][0] <= x <= slices[-1][0])
        narrow = [(arch_xs(arches[k], z0)[0], arch_xs(arches[k], z0)[3]) for k in pods]
        rings = []
        for x in xs:
            z, wf = lerp(x, 0), lerp(x, 1)
            if any(f0 < x < f1 for f0, f1 in narrow):
                zs, w, c = z0, HW - POD + 0.005, 0.01
            else:
                zs = max([z0] + [arch_z(a, z0, x) for k, a in enumerate(arches) if k not in pods])
                w = hw * wf
                c = min(ch, (z - zs) * 0.4)
            pts = [(x, w, zs), (x, w, z - c), (x, w - c, z), (x, -(w - c), z), (x, -w, z - c), (x, -w, zs)]
            rings.append([bm.verts.new(p) for p in pts])
        for a, b in zip(rings, rings[1:]):
            for k in range(6):
                k1 = (k + 1) % 6
                bm.faces.new([a[k], b[k], b[k1], a[k1]]).material_index = i
        bm.faces.new(rings[0]).material_index = i
        bm.faces.new(list(reversed(rings[-1]))).material_index = i
        return pods, (lambda x: lerp(x, 0)), [x for x, _, _ in slices]

    def fender(self, m, a, sill, t, y0, y1, top, stations):
        """A fender over an arch the hood is too low for: a block from the arch up to the hood's height, or a band t thick over the arch where that is higher,
        from y0 to y1 out from the centre line, its ends a few millimetres into the body either side."""
        f0, h0, h1, f1 = arch_xs(a, sill)
        b = (a[0], a[1], a[2] + t)
        e0, e1 = f0 - 0.005, f1 + 0.005
        xs = sorted({e0, e1} | {x for x in stations if e0 < x < e1} | {x for x in arch_xs(b, sill) if e0 < x < e1})
        upper = [(x, max(top(x), arch_z(b, sill, x) if arch_xs(b, sill)[0] < x < arch_xs(b, sill)[3] else 0.0)) for x in reversed(xs)]
        ring = [(e0, sill), (h0, arch_z(a, sill, h0)), (h1, arch_z(a, sill, h1)), (e1, sill)] + upper
        bm, i = self.bm, self.mi(m)
        v0 = [bm.verts.new((x, y0, z)) for x, z in ring]
        v1 = [bm.verts.new((x, y1, z)) for x, z in ring]
        bm.faces.new(v0).material_index = i
        bm.faces.new(list(reversed(v1))).material_index = i
        n = len(ring)
        for k in range(n):
            k1 = (k + 1) % n
            bm.faces.new([v0[k], v0[k1], v1[k1], v1[k]]).material_index = i

    def lip(self, m, a, sill, t, y0, y1):
        """A flared arch's lip: a band t wide round the arch `a`, from y0 to y1 out from the centre line (y1 the outer face). It shows its outer face, its underside
        and its top edge; the faces against the body are left out."""
        inner = [(x, arch_z(a, sill, x) if k in (1, 2) else sill) for k, x in enumerate(arch_xs(a, sill))]
        b = (a[0], a[1], a[2] + t)
        outer = [(x, arch_z(b, sill, x) if k in (1, 2) else sill) for k, x in enumerate(arch_xs(b, sill))]
        s = 1 if y1 > y0 else -1
        self.face(m, [(x, y1, z) for x, z in inner + list(reversed(outer))], (0, s, 0))
        hx, hz = a[0], a[1]
        for line, sign in ((inner, -1), (outer, 1)):
            for (xa, za), (xb, zb) in zip(line, line[1:]):
                mx, mz = (xa + xb) / 2, (za + zb) / 2
                self.face(m, [(xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za)], (sign * (mx - hx), 0, sign * (mz - hz)))

    def strip(self, m, path, y0, y1, lift=0.012, side=None):
        """A thin band lying on a top profile (x, z points), from y0 to y1, mirrored unless one side is named."""
        for s in ((side,) if side else (1, -1)):
            for (xa, za), (xb, zb) in zip(path, path[1:]):
                self.hexa(m, [(xa, s * y0, za + lift), (xb, s * y0, zb + lift), (xb, s * y1, zb + lift), (xa, s * y1, za + lift),
                              (xa, s * y0, za + lift + 0.006), (xb, s * y0, zb + lift + 0.006), (xb, s * y1, zb + lift + 0.006), (xa, s * y1, za + lift + 0.006)])

    def finish(self, extras):
        for bm in self.bms.values():
            bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f not in self.fixed])
        # fitted to the sim's car exactly: mirrors, arches, bumpers and lamps stand a centimetre or two proud of the 4.5 by 1.8 m plan, so the whole is scaled back by about 1%
        # THE UPGRADE PARTS (groups named "+slotN") are not measured: the car is fitted by its own body, and the parts are moved with it and must then lie inside the same plan
        allv = [v for g, bm in self.bms.items() if not g.startswith("+") for v in bm.verts]
        xs = [v.co.x for v in allv]
        ys = [v.co.y for v in allv]
        sx, sy = LEN / (max(xs) - min(xs)), WID / (max(ys) - min(ys))
        cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
        for bm in self.bms.values():
            for v in bm.verts:
                v.co.x = (v.co.x - cx) * sx
                v.co.y = (v.co.y - cy) * sy
        for g, bm in self.bms.items():
            if g.startswith("+"):
                for v in bm.verts:
                    if abs(v.co.x) > LEN / 2 + 1e-4 or abs(v.co.y) > WID / 2 + 1e-4:
                        OUTSIDE.append(f"{self.name}{g} ({v.co.x:+.3f}, {v.co.y:+.3f})")
                        break

        def as_mesh(nm, bm):
            me = bpy.data.meshes.new(nm)
            bm.to_mesh(me)
            for m in self.mats:
                me.materials.append(m)
            return me

        # the whole car, as every car always was: the core and every part in one mesh
        whole = bmesh.new()
        for g, bm in self.bms.items():
            if g.startswith("+"):
                continue
            tmp = bpy.data.meshes.new("tmp")
            bm.to_mesh(tmp)
            whole.from_mesh(tmp)
            bpy.data.meshes.remove(tmp)
        me = as_mesh(self.name, whole)
        whole.free()
        ob = bpy.data.objects.new(self.name, me)
        parts = sorted(g for g in self.bms if g and not g.startswith("+"))
        ups = sorted(g[1:] for g in self.bms if g.startswith("+"))
        for k, v in extras.items():
            ob[k] = v
        if parts:
            ob["parts"] = parts
        if ups:
            ob["ups"] = ups
        bpy.context.scene.collection.objects.link(ob)
        # each upgrade part as its own object, NAME+slotN, in the car's own frame (origin at the car's centre on the road), for the game to add to the car (three/actors.js)
        for g in ups:
            uo = bpy.data.objects.new(f"{self.name}+{g}", as_mesh(f"{self.name}+{g}", self.bms["+" + g]))
            bpy.context.scene.collection.objects.link(uo)
            PART_OBS.append(uo)
        if parts:
            for g, bm in self.bms.items():
                if g.startswith("+"):
                    continue
                c = Vector((0, 0, 0))
                if g:
                    vs = [v.co for v in bm.verts]
                    c = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, (min(v.z for v in vs) + max(v.z for v in vs)) / 2))
                    for v in bm.verts:
                        v.co -= c
                po = bpy.data.objects.new(f"{self.name}~{g or 'core'}", as_mesh(f"{self.name}~{g or 'core'}", bm))
                po.location = c
                bpy.context.scene.collection.objects.link(po)
                PART_OBS.append(po)
        for bm in self.bms.values():
            bm.free()
        return ob


# THE DAMAGE CARS: the ones built with parts that come off. A test on the Economy hatch first (Jay, 16 December); after trying it he asked for "More parts, thrown farther"
# and "I'm looking for over the top", so every car has them, and more of them: bumpers, hood, boot, roof, doors, mirrors, the wing and all four wheels.
DAMAGE = "all"
PART_OBS = []
OUTSIDE = []   # upgrade parts that would stand outside the sim's car: the build fails on any


X = lambda cm: cm / 100 - LEN / 2   # plan centimetres from the tail -> metres from the centre
Z = lambda cm: cm / 100


def at_z(a, b, z):
    if (a[1] - z) * (b[1] - z) > 0 or a[1] == b[1]:
        return None
    t = (z - a[1]) / (b[1] - a[1])
    return a[0] + (b[0] - a[0]) * t


# THE WHEEL ARCHES (Jay, 18 December, after the showcase's close view: "you can see the wheels through the rest of the car"). The body used to run down to the sill over
# the wheels, so a wheel sat inside the paint and showed through it as a disc. Each axle now has an arch cut through the body, a half hexagon round the tyre (the low-poly
# look of the rest), its sides running down to the sill, and a dark well behind the tyres. GAP is the air between tyre and arch [invented, for Jay].
GAP = 0.025
ARCH_ROOF = 0.08    # the least body over an arch; less (the hypercars' low noses), and the arch gets a fender instead (loft()) [invented]
POD = 0.26          # such a fender's width, from just inside the tyre to the car's side [D: the tyre is 0.22 wide, 0.005 in from the side, so 0.26 clears it]
TAN60 = math.tan(math.radians(60))


def arch_xs(a, sill):
    """The arch's four corners along x: the foot at the sill, the top's two ends, the other foot."""
    xw, zc, rho = a
    h = rho * math.tan(math.radians(30))
    foot = rho / math.cos(math.radians(30)) + max(0.0, zc - sill) / TAN60
    return (xw - foot, xw - h, xw + h, xw + foot)


def arch_ext(a, sill, z):
    """How far either side of the hub the arch reaches at height z (0 above its top)."""
    xw, zc, rho = a
    f0, h0, h1, f1 = arch_xs(a, sill)
    top = zc + rho
    if z >= top:
        return 0.0
    return min(f1 - xw, (h1 - xw) + (top - z) / TAN60)


def arch_z(a, sill, x):
    """The arch's height over x (the sill outside it): a half hexagon about the hub that circumscribes a circle of radius rho, its slanted sides carried down to the sill."""
    xw, zc, rho = a
    f0, h0, h1, f1 = arch_xs(a, sill)
    dx = abs(x - xw)
    if dx >= f1 - xw:
        return sill
    top = zc + rho
    if dx <= h1 - xw:
        return top
    return top - (dx - (h1 - xw)) * TAN60


# brand, tier, then the side profile (cm): rh the sill, tail, deck, rr / rf the roof's back and front, cowl the windscreen's foot, nose, bump the front's top edge,
# wb the axles, wr the wheel radius; extras: wing [x, z, length, thickness, tilt deg], scoop, intakes, louvre, fin, open (a roadster), and the traffic bodies' own kinds.
CARS = {
    # America (Hartwell cues): speed
    "hatch":      dict(b="hw", t=0, rh=24, tail=95, deck=(10, 115), rr=(70, 145), rf=(235, 148), cowl=(300, 100), nose=(425, 88), bump=60, wb=(75, 375), wr=30, wing=(25, 146, 50, 4, 0)),
    "fastback":   dict(b="hw", t=1, rh=20, tail=85, deck=(30, 100), rr=(150, 135), rf=(215, 137), cowl=(270, 96), nose=(432, 85), bump=58, wb=(85, 360), wr=33),
    "wingedhatch": dict(b="hw", t=2, rh=18, tail=86, deck=(30, 98), rr=(140, 130), rf=(212, 132), cowl=(266, 94), nose=(436, 84), bump=55, wb=(85, 358), wr=33, wing=(0, 100, 30, 3, 0), scoop=1),
    "gt":         dict(b="hw", t=3, rh=15, tail=86, deck=(20, 98), rr=(185, 120), rf=(250, 122), cowl=(295, 88), nose=(445, 72), bump=48, wb=(90, 350), wr=34, wing=(0, 101, 35, 4, 0), intakes=1),
    "longtail":   dict(b="hw", t=4, rh=10, tail=80, deck=(20, 92), rr=(220, 112), rf=(285, 113), cowl=(335, 80), nose=(445, 58), bump=40, wb=(90, 360), wr=34, wing=(5, 104, 60, 6, 0), intakes=1),
    # Europe (Aurenheim cues): braking
    "wagon":      dict(b="au", t=0, rh=24, tail=98, deck=(8, 118), rr=(52, 150), rf=(250, 152), cowl=(316, 104), nose=(430, 90), bump=62, wb=(80, 375), wr=30),
    "estate":     dict(b="au", t=1, rh=20, tail=96, deck=(8, 115), rr=(50, 145), rf=(240, 147), cowl=(305, 102), nose=(436, 88), bump=58, wb=(80, 372), wr=32, wing=(30, 146, 40, 3, 0)),
    "bigbrake":   dict(b="au", t=2, rh=17, tail=92, deck=(55, 100), rr=(125, 130), rf=(230, 133), cowl=(290, 98), nose=(438, 84), bump=54, wb=(85, 365), wr=34),
    "midengine":  dict(b="au", t=3, rh=14, tail=84, deck=(15, 92), rr=(95, 126), rf=(212, 128), cowl=(266, 92), nose=(440, 74), bump=50, wb=(95, 355), wr=35, wing=(10, 96, 40, 4, 0)),
    "airbrake":   dict(b="au", t=4, rh=9, tail=88, deck=(15, 92), rr=(200, 114), rf=(270, 115), cowl=(320, 82), nose=(445, 55), bump=38, wb=(90, 360), wr=35, wing=(8, 112, 50, 5, 18), fin=1, intakes=1),
    # Asia (Rhenwerk cues): handling
    "citycar":    dict(b="rw", t=0, rh=22, tail=92, deck=(8, 112), rr=(45, 145), rf=(250, 147), cowl=(312, 104), nose=(440, 88), bump=62, wb=(60, 395), wr=30),
    "sportsedan": dict(b="rw", t=1, rh=18, tail=92, deck=(50, 102), rr=(120, 138), rf=(245, 140), cowl=(305, 100), nose=(440, 86), bump=56, wb=(70, 385), wr=32, wing=(10, 104, 35, 3, 0), scoop=1),
    "widebody":   dict(b="rw", t=2, rh=15, tail=90, deck=(10, 112), rr=(62, 140), rf=(240, 142), cowl=(300, 98), nose=(442, 82), bump=52, wb=(68, 388), wr=34, wing=(0, 122, 50, 4, 0)),
    "roadster":   dict(b="rw", t=3, rh=13, tail=88, deck=(35, 100), rr=(130, 132), rf=(225, 134), cowl=(285, 96), nose=(445, 78), bump=50, wb=(68, 388), wr=34, wing=(5, 106, 40, 4, 0)),
    "aero":       dict(b="rw", t=4, rh=10, tail=85, deck=(20, 92), rr=(110, 118), rf=(195, 120), cowl=(250, 86), nose=(446, 58), bump=38, wb=(70, 385), wr=34, louvre=1, intakes=1),
    # traffic bodies
    "pickup":     dict(b="hw", t=0, rh=26, tail=100, deck=(150, 104), rr=(162, 166), rf=(262, 166), cowl=(330, 112), nose=(440, 100), bump=72, wb=(80, 370), wr=32, bed=1),
    "van":        dict(b="au", t=0, rh=22, tail=72, deck=(2, 128), rr=(22, 182), rf=(330, 180), cowl=(398, 122), nose=(446, 98), bump=70, wb=(80, 375), wr=29),
    "crossover":  dict(b="rw", t=0, rh=30, tail=105, deck=(6, 128), rr=(45, 160), rf=(265, 162), cowl=(320, 118), nose=(440, 100), bump=70, wb=(70, 385), wr=34),
}
TRAFFIC_ONLY = ("pickup", "van", "crossover")


def intake_x(c, arches, sill):
    """A mid-engined car's side intake starts just behind the rear arch, at the intake's foot."""
    return X(c["wb"][0]) + arch_ext(arches[0], sill, sill + 0.12) + 0.03


def vents_behind(c, arches, sill):
    """Brakes 3's three vents go just ahead of the front arch, or behind it where the nose is too short for them."""
    return X(c["wb"][1]) + arch_ext(arches[1], sill, sill + 0.12) + 0.03 + 0.15 > LEN / 2 - 0.12


def vent_x(c, arches, sill):
    e = arch_ext(arches[1], sill, sill + 0.12)
    xw = X(c["wb"][1])
    return arch_xs(arches[1], sill)[0] - 0.03 - 0.15 if vents_behind(c, arches, sill) else xw + e + 0.03


def build(name, c):
    P = Part(name)
    dmg = DAMAGE == "all" or name in DAMAGE
    brand, tier = c["b"], c["t"]
    flare = brand == "rw" and tier >= 2
    hw = HW - (0.05 if flare else 0.0)
    rh = Z(c["rh"])
    tail, deck, rr, rf, cowl, nose, bump = c["tail"], c["deck"], c["rr"], c["rf"], c["cowl"], c["nose"], c["bump"]
    belt = max(deck[1], cowl[1]) - 3
    if c.get("open"):
        belt = max(deck[1], cowl[1])
    a = at_z(deck, rr, belt) if deck[1] < belt else deck[0] + 4
    if a is None:
        a = deck[0] + 4
    d = at_z(rf, cowl, belt)
    if d is None:
        d = cowl[0] - 4
    # the lower body's top profile, tail to nose (cm), then as slices in metres with the ends pulled in for a rounded plan
    prof = [(0, tail)]
    if deck[1] < belt:
        prof.append(deck)
    prof += [(a, belt), (d, belt), cowl, nose, (450, bump)]
    prof = [p for k, p in enumerate(prof) if k == 0 or p[0] > prof[k - 1][0] + 0.5]
    n = len(prof)
    slices = [(X(x), Z(z), 0.9 if k == 0 else 0.88 if k == n - 1 else 0.97 if k in (1, n - 2) else 1.0) for k, (x, z) in enumerate(prof)]
    r = Z(c["wr"])
    arches = [(X(wx), r, r + GAP) for wx in c["wb"]]
    pods, top_at, stations = P.loft("Paint", slices, rh, hw, 0.09, arches)
    zb = Z(belt)
    if c.get("bed"):
        # the pickup: an open bed behind the cab, its floor dark
        P.box("Dark", X(4), X(146), -(hw - 0.08), hw - 0.08, Z(deck[1]) - 0.32, Z(deck[1]) + 0.005)
    # the cabin: a glass frustum from the belt to the roof, a painted roof on it, thin pillars
    if c.get("open"):
        # a roadster: a raked windscreen, a dark cockpit, two hoops behind the seats
        x0, x1 = X(d), X(rf[0])
        g = hw - 0.12
        P.hexa("Glass", [(x1 - 0.03, g, Z(rf[1])), (x0, g, zb), (x0, -g, zb), (x1 - 0.03, -g, Z(rf[1])),
                         (x1, g, Z(rf[1])), (x0 + 0.03, g, zb), (x0 + 0.03, -g, zb), (x1, -g, Z(rf[1]))])
        P.box("Dark", X(a + 20), x0 - 0.05, -(hw - 0.18), hw - 0.18, zb - 0.12, zb + 0.01)
        for s in (1, -1):
            P.box("Paint", X(a + 4), X(a + 26), s * 0.18, s * 0.52, zb, zb + 0.2)
            P.box("Dark", X(a + 26), X(a + 30), s * 0.2, s * 0.5, zb, zb + 0.28)
        cab_top = Z(rf[1])
    else:
        wb_, wt = hw - 0.05, hw - (0.18 if c["t"] < 3 else 0.2)
        if name == "van":
            wt = hw - 0.08
        P.hexa("Glass", [(X(a), wb_, zb), (X(d), wb_, zb), (X(d), -wb_, zb), (X(a), -wb_, zb),
                         (X(rr[0]), wt, Z(rr[1])), (X(rf[0]), wt, Z(rf[1])), (X(rf[0]), -wt, Z(rf[1])), (X(rr[0]), -wt, Z(rr[1]))])
        rz0, rz1 = Z(rr[1]), Z(rf[1])
        P.into("roof", dmg)   # the roof panel lies on the glass, so the cabin stays closed without it
        P.hexa("Dark" if brand == "au" else "Paint", [(X(rr[0]) - 0.03, wt + 0.02, rz0 - 0.01), (X(rf[0]) + 0.02, wt + 0.02, rz1 - 0.01), (X(rf[0]) + 0.02, -wt - 0.02, rz1 - 0.01), (X(rr[0]) - 0.03, -wt - 0.02, rz0 - 0.01),
                         (X(rr[0]) - 0.01, wt - 0.02, rz0 + 0.04), (X(rf[0]), wt - 0.02, rz1 + 0.04), (X(rf[0]), -wt + 0.02, rz1 + 0.04), (X(rr[0]) - 0.01, -wt + 0.02, rz0 + 0.04)])
        P.into("")
        # the B pillar, painted, at the cabin's middle
        xm = (X(a) + X(d)) / 2
        for s in (1, -1):
            yb, yt = s * (wb_ + 0.012), s * (wt + 0.012)
            zm = Z(rr[1] + (rf[1] - rr[1]) * 0.5) - 0.02
            P.hexa("Paint", [(xm - 0.05, yb, zb), (xm + 0.05, yb, zb), (xm + 0.05, yb - s * 0.02, zb), (xm - 0.05, yb - s * 0.02, zb),
                             (xm - 0.05, yt, zm), (xm + 0.05, yt, zm), (xm + 0.05, yt - s * 0.02, zm), (xm - 0.05, yt - s * 0.02, zm)])
        cab_top = max(Z(rr[1]), Z(rf[1])) + 0.04
    # the wheels: tyre and rim, each in its arch; Aurenheim's rims are larger; Rhenwerk's arches flare from Tuner up. (Aurenheim's red calipers from Tuner up sat inside the
    # tyre behind a solid rim and never showed, so they are gone; the upgraded brakes' open rims show their own.) An arch with too little body over it gets a fender (loft()).
    r = Z(c["wr"])
    for k, wx in enumerate(c["wb"]):
        x = X(wx)
        arch = arches[k]
        for s in (1, -1):
            P.into(f"wheel_{'f' if wx == c['wb'][1] else 'r'}{'l' if s == 1 else 'r'}", dmg)   # Blender's +y is the car's left
            P.cyl("Tire", r, 0.22, (x, s * (HW - 0.115), r), 12)
            rim = r * (0.68 if brand == "au" else 0.58)
            P.disc("Trim", rim, (x, s * (HW + 0.004), r), s, 10)
            P.into("")
            if k in pods:
                P.fender("Paint", arch, rh, 0.07, s * (HW - POD), s * (HW + 0.008), top_at, stations)
            elif flare:
                P.lip("Paint", arch, rh, 0.07, s * (hw - 0.01), s * HW)
        # the well behind the axle's tyres: a dark wall each side just inside them, so the arch shows a dark well and not the road through the car
        f0, _, _, f1 = arch_xs(arch, rh)
        for s in (1, -1):
            yw = s * (HW - 0.235)
            P.face("Dark", [(f0, yw, rh), (f1, yw, rh), (f1, yw, r + r + GAP), (f0, yw, r + r + GAP)], (0, s, 0))
    F, B = LEN / 2, -LEN / 2
    zt = Z(tail) - 0.14   # the tail lamps' height
    zh = Z(bump + (nose[1] - bump) * 0.45)   # the head lamps' height
    zh = min(zh, Z(bump) + 0.1)
    top = [(X(x), Z(z)) for x, z in prof]
    hood = [p for p in top if p[0] >= X(d) - 0.01]
    if brand == "hw":
        # HARTWELL'S SIGNATURES: a raised spine down the middle of the hood, ONE wide stripe set off to the driver's side over hood, roof and deck,
        # raked "fang" head lamps, and tail lamps whose inner ends drop in a chevron [invented, for Jay]
        for s in (1, -1):
            P.hexa("Head", [(F - 0.06, s * 0.42, zh - 0.02), (F + 0.01, s * 0.42, zh - 0.02), (F + 0.01, s * 0.8, zh + 0.0), (F - 0.06, s * 0.8, zh + 0.0),
                            (F - 0.06, s * 0.42, zh + 0.03), (F + 0.01, s * 0.42, zh + 0.03), (F + 0.01, s * 0.8, zh + 0.07), (F - 0.06, s * 0.8, zh + 0.07)])
            P.hexa("Tail", [(B - 0.01, s * 0.3, zt - 0.08), (B + 0.05, s * 0.3, zt - 0.08), (B + 0.05, s * 0.8, zt - 0.01), (B - 0.01, s * 0.8, zt - 0.01),
                            (B - 0.01, s * 0.3, zt - 0.03), (B + 0.05, s * 0.3, zt - 0.03), (B + 0.05, s * 0.8, zt + 0.05), (B - 0.01, s * 0.8, zt + 0.05)])
        P.box("Dark", F - 0.04, F + 0.012, -0.34, 0.34, zh - 0.2, zh - 0.02)
        if len(hood) >= 2:
            (h0x, h0z), (h1x, h1z) = hood[0], hood[-2]
            P.into("hood", dmg)
            P.hexa("Paint", [(h0x + 0.1, 0.09, h0z - 0.02), (h1x - 0.05, 0.09, h1z - 0.02), (h1x - 0.05, -0.09, h1z - 0.02), (h0x + 0.1, -0.09, h0z - 0.02),
                             (h0x + 0.1, 0.05, h0z + 0.05), (h1x - 0.05, 0.04, h1z + 0.01), (h1x - 0.05, -0.04, h1z + 0.01), (h0x + 0.1, -0.05, h0z + 0.05)])
            P.into("")
        if name != "pickup":
            P.strip("Stripe", top, 0.14, 0.32, side=1)
            if not c.get("open"):
                P.strip("Stripe", [(X(rr[0]), Z(rr[1]) + 0.04), (X(rf[0]), Z(rf[1]) + 0.04)], 0.14, 0.32, 0.006, side=1)
    elif brand == "au":
        # AURENHEIM'S SIGNATURES: the "horizon", one chrome band that wraps the whole car at the waist, front, sides and back; a dark roof on every model;
        # stacked twin-bar lamps front and back; big rims, red calipers from Tuner up [invented, for Jay]
        for k in (0, 1):
            dz = k * 0.06
            P.both("Head", F - 0.06, F + 0.01, 0.5, 0.8, zh - 0.02 + dz, zh + 0.02 + dz)
            P.both("Tail", B - 0.01, B + 0.05, 0.44, 0.82, zt - 0.05 + dz, zt - 0.01 + dz)
        P.box("Dark", F - 0.04, F + 0.012, -0.38, 0.38, zh - 0.17, zh + 0.07)
        zw = Z(min(tail, bump + 10)) - 0.04 if c.get("open") else zb - 0.04
        zw = min(zw, Z(tail) - 0.03, Z(bump) - 0.02)
        P.box("Trim", F - 0.004, F + 0.014, -(HW - 0.08), HW - 0.08, zw - 0.015, zw + 0.015)
        P.box("Trim", B - 0.014, B + 0.004, -(HW - 0.08), HW - 0.08, zw - 0.015, zw + 0.015)
        cuts = sorted((a_[0] - arch_ext(a_, rh, zw - 0.015) - 0.02, a_[0] + arch_ext(a_, rh, zw - 0.015) + 0.02) for a_ in arches if arch_ext(a_, rh, zw - 0.015) > 0)
        x0_ = B + 0.08
        for c0, c1 in cuts + [(F - 0.08, F)]:
            if c0 - x0_ > 0.05:
                for s in (1, -1):
                    # its face, top and underside only: it stands 4 mm proud, so its ends and its back show nothing
                    yi, yo = s * (HW - 0.006), s * (HW + 0.004)
                    P.face("Trim", [(x0_, yo, zw - 0.015), (c0, yo, zw - 0.015), (c0, yo, zw + 0.015), (x0_, yo, zw + 0.015)], (0, s, 0))
                    for zz, up in ((zw + 0.015, 1), (zw - 0.015, -1)):
                        P.face("Trim", [(x0_, yi, zz), (c0, yi, zz), (c0, yo, zz), (x0_, yo, zz)], (0, 0, up))
            x0_ = max(x0_, c1)
    else:
        # RHENWERK'S SIGNATURES: the "split", a black band down the car's centre line over hood, roof and deck; thin lamp bars that stop short of the middle,
        # front and back, so the split shows there too; flared arches from Tuner up [invented, for Jay]
        P.both("Head", F - 0.05, F + 0.01, 0.12, 0.8, zh + 0.01, zh + 0.045)
        P.box("Dark", F - 0.04, F + 0.012, -0.08, 0.08, zh - 0.18, zh + 0.1)
        P.both("Tail", B - 0.01, B + 0.05, 0.1, 0.84, zt, zt + 0.045)
        P.box("Dark", B - 0.012, B + 0.02, -0.08, 0.08, zt - 0.12, zt + 0.12)
        P.strip("Dark", top, -0.07, 0.07, side=1)
        if not c.get("open"):
            P.strip("Dark", [(X(rr[0]), Z(rr[1]) + 0.04), (X(rf[0]), Z(rf[1]) + 0.04)], -0.07, 0.07, 0.006, side=1)
    if dmg:
        # THE PARTS THAT COME OFF [invented, for Jay]: a bumper bar at each end in the body's paint, standing a couple of centimetres proud and wrapping the rounded corners;
        # a hood panel lying just on the hood (the body under it is painted the same, so it leaves no hole). The wheels and the wing are parts as they are.
        P.into("bumper_f")
        P.box("Paint", F - 0.10, F + 0.02, -(HW - 0.04), HW - 0.04, rh + 0.03, min(zh - 0.22, Z(bump) - 0.08))
        P.into("bumper_r")
        P.box("Paint", B - 0.02, B + 0.10, -(HW - 0.04), HW - 0.04, rh + 0.03, min(zt - 0.12, Z(tail) - 0.28))
        if len(hood) >= 3:
            P.into("hood")
            hood_w = HW - POD if 1 in pods else 0.7   # inside the front fenders, where there are fenders
            pts = hood[:-1]
            for (xa, za), (xb, zb_) in zip(pts, pts[1:]):
                P.hexa("Paint", [(xa, hood_w, za + 0.004), (xb, hood_w, zb_ + 0.004), (xb, -hood_w, zb_ + 0.004), (xa, -hood_w, za + 0.004),
                                 (xa, hood_w, za + 0.014), (xb, hood_w, zb_ + 0.014), (xb, -hood_w, zb_ + 0.014), (xa, -hood_w, za + 0.014)])
        # the boot lid, lying on the deck as the hood panel lies on the hood; the pickup's is its tailgate, between the tail lamps
        P.into("boot")
        if c.get("bed"):
            P.box("Paint", B - 0.015, B + 0.005, -0.28, 0.28, zt - 0.1, Z(deck[1]) - 0.02)
        else:
            back = [p for p in top if p[0] <= X(a) + 0.01]
            for (xa, za), (xb, zb_) in zip(back, back[1:]):
                P.hexa("Paint", [(xa + 0.02, 0.7, za + 0.004), (xb, 0.7, zb_ + 0.004), (xb, -0.7, zb_ + 0.004), (xa + 0.02, -0.7, za + 0.004),
                                 (xa + 0.02, 0.7, za + 0.014), (xb, 0.7, zb_ + 0.014), (xb, -0.7, zb_ + 0.014), (xa + 0.02, -0.7, za + 0.014)])
        # a door on each side between the wheels, standing a few millimetres proud; behind it, on the core, a dark opening that shows once it has gone
        dz0, dz1 = rh + 0.05, zb - 0.08
        dx0 = max(X(c["wb"][0]) + arch_ext(arches[0], rh, dz0) + 0.04, X(a) - 0.1)
        if c.get("intakes"):
            dx0 = max(dx0, intake_x(c, arches, rh) + 0.48)
        dx1 = min(X(c["wb"][1]) - arch_ext(arches[1], rh, dz0) - 0.04, X(d) + 0.1)
        if vents_behind(c, arches, rh):
            dx1 = min(dx1, vent_x(c, arches, rh) - 0.03)
        if dx1 - dx0 > 0.5 and dz1 - dz0 > 0.2:
            for s, sd in ((1, "l"), (-1, "r")):
                P.into(f"door_{sd}")
                P.box("Paint", dx0, dx1, s * (hw - 0.004), s * (hw + 0.008), dz0, dz1)
                P.into("")
                P.box("Dark", dx0 + 0.04, dx1 - 0.04, s * (hw - 0.002), s * (hw + 0.004), dz0 + 0.04, dz1 - 0.04)
        # a mirror on each side at the windscreen's foot, inside the car's width
        mx = X(d)
        for s, sd in ((1, "l"), (-1, "r")):
            P.into(f"mirror_{sd}")
            P.box("Paint", mx - 0.2, mx - 0.08, s * (hw - 0.14), s * (hw - 0.002), zb + 0.01, zb + 0.1)
        P.into("")
    # tier details
    if c.get("wing"):
        P.into("wing", dmg)
        wx, wz, wl, wt_, tilt = c["wing"]
        x0, x1, z0 = X(wx), X(wx + wl), Z(wz)
        k = math.tan(math.radians(tilt)) * (x1 - x0)
        P.hexa("Dark", [(x0, hw - 0.04, z0 + k), (x1, hw - 0.04, z0), (x1, -(hw - 0.04), z0), (x0, -(hw - 0.04), z0 + k),
                        (x0, hw - 0.04, z0 + k + Z(wt_)), (x1, hw - 0.04, z0 + Z(wt_)), (x1, -(hw - 0.04), z0 + Z(wt_)), (x0, -(hw - 0.04), z0 + k + Z(wt_))])
        base = Z(tail) if wx < 20 else Z(deck[1])
        if z0 > base + 0.03:
            sx = (x0 + x1) / 2
            P.both("Dark", sx - 0.03, sx + 0.03, 0.42, 0.47, base - 0.02, z0 + 0.01)
        P.into("")
    if c.get("scoop"):
        P.into("hood", dmg)
        hx0, hx1 = X(cowl[0]) + 0.25, X(cowl[0]) + 0.85
        hz = Z(cowl[1]) - 0.02
        P.hexa("Dark", [(hx0, 0.2, hz), (hx1, 0.2, hz - 0.04), (hx1, -0.2, hz - 0.04), (hx0, -0.2, hz),
                        (hx0, 0.2, hz + 0.08), (hx1, 0.2, hz - 0.02), (hx1, -0.2, hz - 0.02), (hx0, -0.2, hz + 0.08)])
        P.into("")
    if c.get("intakes"):
        # a side intake just ahead of the rear wheel, where a mid-mounted engine breathes
        ix = intake_x(c, arches, rh)
        P.both("Dark", ix, ix + 0.45, hw - 0.004, hw + 0.002, rh + 0.12, min(zb, Z(deck[1])) - 0.1)
    if c.get("louvre"):
        P.into("boot", dmg)
        for k in range(4):
            xx = X(30 + k * 26)
            P.box("Dark", xx, xx + 0.12, -0.55, 0.55, Z(deck[1]) + 0.01, Z(deck[1]) + 0.03)
        P.into("")
    if c.get("fin"):
        P.hexa("Paint", [(B + 0.15, 0.02, Z(deck[1]) - 0.02), (X(rr[0]), 0.02, Z(rr[1])), (X(rr[0]), -0.02, Z(rr[1])), (B + 0.15, -0.02, Z(deck[1]) - 0.02),
                         (B + 0.15, 0.02, Z(deck[1]) + 0.12), (X(rr[0]), 0.02, Z(rr[1]) + 0.04), (X(rr[0]), -0.02, Z(rr[1]) + 0.04), (B + 0.15, -0.02, Z(deck[1]) + 0.12)])
    if tier >= 3 and name not in TRAFFIC_ONLY:
        P.box("Dark", B - 0.005, B + 0.25, -0.6, 0.6, rh - 0.02, rh + 0.08)   # a diffuser under the tail
    height = round(max(cab_top, Z(tail)), 3)
    if c.get("wing"):
        height = round(max(height, Z(c["wing"][1] + c["wing"][3]) + math.tan(math.radians(c["wing"][4])) * Z(c["wing"][2])), 3)
    if name not in TRAFFIC_ONLY:
        upgrades(P, c, dict(F=F, B=B, hw=hw, rh=rh, zb=zb, r=r, top=top, hood=hood, a=a, d=d, cab_top=cab_top, arches=arches, pods=pods))
    lamp_head = [F, round(zh + 0.02, 3), 0.6]
    lamp_tail = [B, round(zt, 3), 0.6]
    return P.finish(dict(size=[LEN, height, WID], head=lamp_head, tail=lamp_tail, region={"hw": "America", "au": "Europe", "rw": "Asia"}[brand], sill=round(rh, 3), cabin=[round(X(a), 3), round(X(d), 3), round(zb, 3), round(cab_top, 3)]))


# THE UPGRADES THAT SHOW (Jay, 7 December: "they upgrade visually ... so the player can see their progress"; 17 December, approving the showcase plan: three slots, three levels,
# every level a part you can see, in each make's own style). Each level is its own object, NAME+slotN, in the car's own frame; the game shows a slot's levels up to the one bought
# (three/actors.js). Handling 1 is the lower stance, which is the game's (it lowers the body on its wheels), so it has no part here. Brakes 1 and 2 are each one left wheel at the car's
# origin, which the game copies to the four stock wheels' places (mirrored on the right) in place of the stock wheels; Handling 3's wing takes the place of a stock wing. Every part stays inside the 4.5 by 1.8 m plan (finish() fails the build otherwise). [invented, for Jay]
def zat(prof, x):
    """The top profile's height at x (metres, the car's frame)."""
    for (xa, za), (xb, zb) in zip(prof, prof[1:]):
        if xa <= x <= xb:
            return za + (zb - za) * ((x - xa) / (xb - xa) if xb > xa else 0)
    return prof[0][1] if x < prof[0][0] else prof[-1][1]


def cylx(P, m, r, length, at, seg=12):
    """A cylinder along the car's length (an exhaust tip)."""
    mx = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    before = set(P.bm.faces)
    bmesh.ops.create_cone(P.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length, matrix=mx)
    i = P.mi(m)
    for f in set(P.bm.faces) - before:
        f.material_index = i


def onhood(P, m, top, x0, x1, y0, y1, dz0, dz1):
    """A box that follows the body's top from x0 to x1, from dz0 to dz1 above it."""
    z0, z1 = zat(top, x0), zat(top, x1)
    P.hexa(m, [(x0, y0, z0 + dz0), (x1, y0, z1 + dz0), (x1, y1, z1 + dz0), (x0, y1, z0 + dz0),
               (x0, y0, z0 + dz1), (x1, y0, z1 + dz1), (x1, y1, z1 + dz1), (x0, y1, z0 + dz1)])


def flat(P, m, x, zc, s, y0, y1, pts):
    """A plate standing in the wheel's plane (x, z around the hub at x, zc), from y0 to y1 out from the centre line on side s; pts four (along, up) offsets."""
    P.hexa(m, [(x + px, s * y0, zc + pz) for px, pz in pts] + [(x + px, s * y1, zc + pz) for px, pz in pts])


def wheelset(P, c, r, big):
    """The upgraded brakes' wheel: the stock tyre, an open spoked rim (bigger at level 2) over a dark disc, a yellow caliper showing through it. ONE wheel, the left front's
    shape with its hub at x 0, which the game puts in the place of each of the four stock wheels (three/actors.js; the right side's mirrored): four copies here would
    more than double the file."""
    brand = c["b"]
    rimr = r * (0.8 if big else (0.68 if brand == "au" else 0.6))
    n = 10 if big else 5
    for x in (0.0,):
        for s in (1,):
            # the tyre stops short of the rim's face, so the disc and the caliper show between the spokes
            P.cyl("Tire", r, 0.185, (x, s * (HW - 0.1325), r), 12)
            P.cyl("Dark", rimr * 0.97, 0.008, (x, s * (HW - 0.034), r), 16)
            kc = 1.25 if big else 1.0
            flat(P, "CaliperUp", x, r, s, HW - 0.03, HW - 0.016, [(-0.11 * kc, rimr * 0.28), (-0.03 * kc, rimr * 0.28), (-0.03 * kc, rimr * 0.78), (-0.11 * kc, rimr * 0.78)])
            seg = 12
            for k in range(seg):
                a0, a1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
                ri, ro = rimr * 0.84, rimr
                flat(P, "Trim", x, r, s, HW - 0.014, HW + 0.004, [(ri * math.cos(a0), ri * math.sin(a0)), (ro * math.cos(a0), ro * math.sin(a0)), (ro * math.cos(a1), ro * math.sin(a1)), (ri * math.cos(a1), ri * math.sin(a1))])
            w = rimr * (0.07 if big else 0.1)
            for k in range(n):
                a = 2 * math.pi * k / n + math.pi / 2
                ca, sa, pa, qa = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
                r0, r1 = rimr * 0.16, rimr * 0.86
                flat(P, "Trim", x, r, s, HW - 0.01, HW + 0.002, [(r0 * ca - w * pa, r0 * sa - w * qa), (r1 * ca - w * pa, r1 * sa - w * qa), (r1 * ca + w * pa, r1 * sa + w * qa), (r0 * ca + w * pa, r0 * sa + w * qa)])
            P.cyl("Trim", rimr * 0.2, 0.014, (x, s * (HW - 0.004), r), 10)


def upgrades(P, c, k):
    brand = c["b"]
    F, B, hw, rh, zb, r, top, hood = k["F"], k["B"], k["hw"], k["rh"], k["zb"], k["r"], k["top"], k["hood"]
    cowl, rr, rf, deck = c["cowl"], c["rr"], c["rf"], c["deck"]
    hx0 = X(cowl[0]) + 0.3
    # ENGINE 1, ON THE HOOD: Hartwell a supercharger through it (its whine is in sound.js), Aurenheim twin turbo vents, Rhenwerk a carbon hood
    P.into("+engine1")
    if brand == "hw":
        zc = zat(top, hx0 + 0.2)
        P.box("Trim", hx0, hx0 + 0.4, -0.17, 0.17, zc - 0.05, zc + 0.12)
        P.box("Dark", hx0 + 0.02, hx0 + 0.38, -0.18, 0.18, zc + 0.03, zc + 0.05)
        P.box("Dark", hx0 + 0.05, hx0 + 0.35, -0.13, 0.13, zc + 0.12, zc + 0.21)
        P.box("Trim", hx0 + 0.33, hx0 + 0.36, -0.12, 0.12, zc + 0.13, zc + 0.2)
    elif brand == "au":
        for s in (1, -1):
            onhood(P, "Paint", top, hx0, hx0 + 0.42, s * 0.2, s * 0.46, 0.0, 0.05)
            onhood(P, "Dark", top, hx0 + 0.36, hx0 + 0.43, s * 0.23, s * 0.43, 0.005, 0.045)
    else:
        pts = [p for p in hood if p[0] < F - 0.15]
        carbon_w = HW - POD - 0.005 if 1 in k["pods"] else 0.66
        for (xa, za), (xb, zb_) in zip(pts, pts[1:]):
            P.hexa("Dark", [(xa + 0.04, carbon_w, za + 0.016), (xb, carbon_w, zb_ + 0.016), (xb, -carbon_w, zb_ + 0.016), (xa + 0.04, -carbon_w, za + 0.016),
                            (xa + 0.04, carbon_w, za + 0.024), (xb, carbon_w, zb_ + 0.024), (xb, -carbon_w, zb_ + 0.024), (xa + 0.04, -carbon_w, za + 0.024)])
        for s in (1, -1):
            onhood(P, "Trim", top, hx0, hx0 + 0.3, s * 0.3, s * 0.5, 0.024, 0.045)
    # ENGINE 2, THE EXHAUST: Hartwell four round tips, Aurenheim two wide ones, Rhenwerk one big centre tip in its black split
    P.into("+engine2")
    ze = rh + 0.07
    if brand == "hw":
        for y in (0.42, 0.58, -0.42, -0.58):
            cylx(P, "Trim", 0.045, 0.13, (B + 0.055, y, ze), 12)
            cylx(P, "Dark", 0.032, 0.012, (B - 0.004, y, ze), 12)
    elif brand == "au":
        for s in (1, -1):
            P.box("Trim", B - 0.01, B + 0.1, s * 0.38, s * 0.62, ze - 0.035, ze + 0.035)
            P.box("Dark", B - 0.012, B, s * 0.4, s * 0.6, ze - 0.022, ze + 0.022)
    else:
        zr = rh + 0.13
        cylx(P, "Trim", 0.075, 0.13, (B + 0.055, 0, zr), 14)
        cylx(P, "Dark", 0.058, 0.012, (B - 0.004, 0, zr), 14)
    # ENGINE 3, AN AIR SCOOP: on the roof, where the chase camera sees it; on the open roadster, an airbox between the hoops behind the seats
    P.into("+engine3")
    if c.get("open"):
        x0, x1 = X(k["a"] + 2), X(k["a"] + 30)
        P.box("Paint", x0, x1, -0.17, 0.17, zb - 0.02, zb + 0.24)
        P.box("Dark", x1 - 0.02, x1 + 0.004, -0.13, 0.13, zb + 0.1, zb + 0.22)
    else:
        x1 = X(rf[0]) - 0.12
        x0 = x1 - 0.5
        za = Z(rr[1]) + (Z(rf[1]) - Z(rr[1])) * (x0 - X(rr[0])) / max(1e-6, X(rf[0]) - X(rr[0])) + 0.04
        zf = Z(rr[1]) + (Z(rf[1]) - Z(rr[1])) * (x1 - X(rr[0])) / max(1e-6, X(rf[0]) - X(rr[0])) + 0.04
        P.hexa("Paint", [(x0, 0.17, za - 0.01), (x1, 0.17, zf - 0.01), (x1, -0.17, zf - 0.01), (x0, -0.17, za - 0.01),
                         (x0, 0.15, za + 0.04), (x1, 0.15, zf + 0.14), (x1, -0.15, zf + 0.14), (x0, -0.15, za + 0.04)])
        P.box("Dark", x1 - 0.015, x1 + 0.004, -0.12, 0.12, zf + 0.02, zf + 0.12)
    # BRAKES 1 AND 2: a wheel in place of the stock wheels; BRAKES 3: cooling ducts in the front corners and vents behind the front wheels' arches
    P.into("+brakes1")
    wheelset(P, c, r, False)
    P.into("+brakes2")
    wheelset(P, c, r, True)
    P.into("+brakes3")
    zd = rh + 0.06
    for s in (1, -1):
        P.box("Dark", F - 0.03, F + 0.004, s * 0.5, s * 0.78, zd, zd + 0.11)
        for j in range(3):
            P.box("Trim", F - 0.004, F + 0.006, s * 0.5, s * 0.78, zd + 0.02 + j * 0.035, zd + 0.03 + j * 0.035)
        xv = vent_x(c, k["arches"], rh)
        for j in range(3):
            P.box("Dark", xv + j * 0.06, xv + j * 0.06 + 0.03, s * (hw - 0.004), s * (hw + 0.002), rh + 0.12, rh + 0.26)
    # HANDLING 2: a front splitter and side skirts, close to the road (the lower stance of Handling 1 takes them closer)
    P.into("+handling2")
    P.box("Dark", F - 0.2, F + 0.004, -(HW - 0.06), HW - 0.06, rh - 0.03, rh - 0.005)
    xs0, xs1 = X(c["wb"][0]) + arch_ext(k["arches"][0], rh, rh + 0.06) + 0.02, X(c["wb"][1]) - arch_ext(k["arches"][1], rh, rh + 0.06) - 0.02
    P.both("Dark", xs0, xs1, hw - 0.035, hw - 0.002, rh - 0.03, rh + 0.06)
    # HANDLING 3: a tall rear wing on two struts, with end plates; it takes the place of a stock wing
    P.into("+handling3")
    x0, x1 = B + 0.06, B + 0.5
    base = max(zat(top, x0), zat(top, x1))
    z0 = base + 0.3
    span = hw - 0.07
    P.hexa("Dark", [(x0, span, z0 + 0.04), (x1, span, z0), (x1, -span, z0), (x0, -span, z0 + 0.04),
                    (x0, span, z0 + 0.085), (x1, span, z0 + 0.045), (x1, -span, z0 + 0.045), (x0, -span, z0 + 0.085)])
    P.both("Dark", x0 - 0.03, x1 + 0.02, span - 0.02, span + 0.01, z0 - 0.08, z0 + 0.12)
    xm = (x0 + x1) / 2
    for s in (1, -1):
        P.box("Dark", xm - 0.04, xm + 0.04, s * 0.4, s * 0.46, zat(top, xm) - 0.02, z0 + 0.01)
    P.into("")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    PART_OBS.clear()
    for name, args in SPEC.items():
        mat(name, *args)
    obs = []
    for name, c in CARS.items():
        ob = build(name, c)
        me = ob.data
        me.calc_loop_triangles()
        bb = [ob.matrix_world @ Vector(v) for v in ob.bound_box]
        print(f"{name:12s} tris {len(me.loop_triangles):5d}  x {min(v.x for v in bb):+.3f} {max(v.x for v in bb):+.3f}  y {min(v.y for v in bb):+.3f} {max(v.y for v in bb):+.3f}  z {min(v.z for v in bb):.3f} {max(v.z for v in bb):.3f}")
        obs.append(ob)
    for ob in obs + PART_OBS:
        ob.select_set(True)
    print("parts", ", ".join(o.name for o in PART_OBS))
    if OUTSIDE:
        raise SystemExit("upgrade parts outside the car's 4.5 by 1.8 m plan: " + ", ".join(OUTSIDE))
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials="EXPORT", export_cameras=False, export_lights=False,
                              export_extras=True)
    print("wrote", OUT)
    import base64
    with open(OUT, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    with open(OUT + ".js", "w") as f:
        f.write("/* GENERATED by tools/blender/build_cars.py from cars.glb beside it: the models' bytes, base64. Do not edit; run the script again. */\n")
        f.write('export default "' + b64 + '";\n')
    print("wrote", OUT + ".js")
    if RENDER:
        render(obs)


# the preview's paints: the cars' own (src/game/cars.js TIERS paint, by lead: speed, braking, handling) and three traffic colours
PAINT = {"hw": ["#f2d45c", "#8fc2ee", "#7fd29a", "#f08a8a", "#c9a0ee"], "au": ["#d9b52e", "#4f95d8", "#3fae67", "#d63a3a", "#8a3ad6"], "rw": ["#b38f12", "#2a64a8", "#1f7d46", "#9c1f1f", "#5a1f9c"]}
TRAFFIC_PAINT = {"pickup": "#c9b98a", "van": "#8d939a", "crossover": "#8e1b22"}


def render(obs):
    """RENDER.png: the fifteen in a showroom grid (rows Hartwell, Aurenheim, Rhenwerk; columns Economy to Hyper) and the three traffic bodies, from a high rear three-quarter, as the chase camera sees them; RENDER-front.png from the front."""
    sc = bpy.context.scene
    for ob in obs:
        c = CARS[ob.name]
        paint = TRAFFIC_PAINT.get(ob.name) or PAINT[c["b"]][c["t"]]
        m = MATS["Paint"].copy()
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin(paint)
        for k, s in enumerate(ob.data.materials):
            if s == MATS["Paint"]:
                ob.data.materials[k] = m
        row = {"hw": 0, "au": 1, "rw": 2}[c["b"]]
        if ob.name in TRAFFIC_ONLY:
            row, col = 3, 1 + TRAFFIC_ONLY.index(ob.name)
        else:
            col = c["t"]
        ob.location = (-row * 6.0, (col - 2) * 3.0, 0)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(mat("Ground", "#5c6168", 0.0, 0.9))
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 4.0
    sun.angle = math.radians(3)
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = (math.radians(40), 0, math.radians(-35))
    sc.collection.objects.link(so)
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = lin("#a9c4dd")
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    sc.world = w
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 32
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    for f, at, to, lens in ((RENDER, (-34.0, 12.0, 15.0), (-9.0, 0.0, 0.5), 34), (RENDER.replace(".png", "-front.png"), (16.0, -12.0, 11.0), (-9.0, 0.0, 0.5), 34)):
        cam.lens = lens
        co.location = at
        co.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        print("rendered", f)


if __name__ == "__main__":
    main()
