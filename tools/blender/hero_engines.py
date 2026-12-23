"""THE ENGINES under the garage's cars (Jay, 22 December 2026: "Is there anything inside the engine bay? Not every car needs a unique engine bay, but something to show where the
turbo gets attached would be nice even if it's just for now a single engine for each of the different types (inline 4, V6, V8 etc)"). CAR-DESIGN.md section 9.

One engine for each type: inline 4, 5 and 6, V6, V8, V10, V12, flat 4 and 6, and a twin-rotor rotary. Each is built the way the real thing goes together: the block and its oil pan,
the cylinder heads and cam covers (one per bank on a V or a flat engine), the intake (a plenum and its runners, a throttle body at the front), and the exhaust (a header pipe from
each cylinder to a collector). The collector is where a turbo bolts on (its flange is there on a stock engine); a supercharger sits where the intake is (in the valley of a V, beside
the head of an inline engine). With the parts fitted:
  turbo   a turbine on the collector, its compressor beside it, a charge pipe forward to the intercooler, a downpipe; a V, flat or V12 gets one each side.
  blower  a Roots supercharger on the intake, driven by a pulley at the front, with a scoop on top.
Sizes are in centimetres [invented, for Jay]; x runs along the crank (front = +x), z up, the crank at (x0, y0, z0).
Helpers: tube (between any two points), obox (a box on any three axes), prism_y and prism_x (a profile drawn in one plane and pulled straight).
"""
import math
from mathutils import Vector

# ---------------------------------------------------------------- shapes

def _frame(d):
    d = d.normalized()
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    u = d.cross(up).normalized()
    return u, d.cross(u).normalized()


def tube(M, m, p0, p1, r0, r1=None, seg=12, caps=True, capm=None):
    p0, p1 = Vector(p0), Vector(p1)
    if (p1 - p0).length < 1e-6:
        return
    u, v = _frame(p1 - p0)
    r1 = r0 if r1 is None else r1
    angs = [2 * math.pi * k / seg for k in range(seg)]
    a = [M.v(*(p0 + r0 * (math.cos(t) * u + math.sin(t) * v))) for t in angs]
    b = [M.v(*(p1 + r1 * (math.cos(t) * u + math.sin(t) * v))) for t in angs]
    i = M.mi(m)
    for k in range(seg):
        M.bm.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]]).material_index = i
    if caps:
        M.bm.faces.new(list(reversed(a))).material_index = M.mi(capm or m)
        M.bm.faces.new(b).material_index = M.mi(capm or m)


def obox(M, m, c, ax, ay, az):
    """A box centred on c whose half sides are the vectors ax, ay, az."""
    c, ax, ay, az = Vector(c), Vector(ax), Vector(ay), Vector(az)
    v = [M.v(*(c + sx * ax + sy * ay + sz * az)) for sx, sy, sz in
         [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]]
    i = M.mi(m)
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        M.bm.faces.new([v[k] for k in f]).material_index = i


def ab(M, m, x, y, z, hx, hy, hz):
    obox(M, m, (x, y, z), (hx, 0, 0), (0, hy, 0), (0, 0, hz))


def prism_y(M, m, prof, y0, y1):
    """A profile of (x, z) points, pulled straight across from y0 to y1 (a wing, a splitter, a spoiler)."""
    a = [M.v(x, y0, z) for x, z in prof]
    b = [M.v(x, y1, z) for x, z in prof]
    i, n = M.mi(m), len(prof)
    M.bm.faces.new(list(reversed(a))).material_index = i
    M.bm.faces.new(b).material_index = i
    for k in range(n):
        M.bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]).material_index = i


def prism_x(M, m, prof, x0, x1):
    """A profile of (y, z) points, pulled straight along from x0 to x1 (a side skirt)."""
    a = [M.v(x0, y, z) for y, z in prof]
    b = [M.v(x1, y, z) for y, z in prof]
    i, n = M.mi(m), len(prof)
    M.bm.faces.new(list(reversed(a))).material_index = i
    M.bm.faces.new(b).material_index = i
    for k in range(n):
        M.bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]).material_index = i


# ---------------------------------------------------------------- the engines

ENGINES = {
    "i4": dict(kind="inline", n=4, name="Inline 4"),
    "i5": dict(kind="inline", n=5, name="Inline 5"),
    "i6": dict(kind="inline", n=6, name="Inline 6"),
    "v6": dict(kind="v", n=6, bank=60, name="V6"),
    "v8": dict(kind="v", n=8, bank=90, name="V8"),
    "v10": dict(kind="v", n=10, bank=90, name="V10"),
    "v12": dict(kind="v", n=12, bank=60, name="V12"),
    "f4": dict(kind="flat", n=4, name="Flat 4"),
    "f6": dict(kind="flat", n=6, name="Flat 6"),
    "r2": dict(kind="rotary", n=2, name="Rotary"),
}


def turbo(M, T, side, fwd):
    """A turbo on its collector at T: turbine (exhaust in, hot side), compressor (cold side), air filter, the charge pipe forward to the intercooler at x = fwd, a downpipe."""
    T = Vector(T)
    tube(M, "Header", (T.x - 3.5, T.y, T.z), (T.x + 3.0, T.y, T.z), 6.2, seg=14)
    tube(M, "Alu", (T.x + 3.0, T.y, T.z), (T.x + 9.0, T.y, T.z), 7.4, 6.6, seg=14)
    tube(M, "Alu", (T.x + 9.0, T.y, T.z), (T.x + 12, T.y, T.z), 4.0, seg=12)
    tube(M, "Filter", (T.x + 12, T.y, T.z), (T.x + 20, T.y, T.z), 4.6, 6.2, seg=12)
    tube(M, "Alu", (T.x + 6, T.y + side * 4, T.z + 5), (T.x + 6, T.y + side * 4, T.z + 15), 2.8, seg=10)
    tube(M, "Alu", (T.x + 6, T.y + side * 4, T.z + 15), (fwd, T.y + side * 4, T.z + 15), 2.8, seg=10)
    tube(M, "Header", (T.x - 1, T.y, T.z - 5), (T.x - 4, T.y, T.z - 20), 3.0, seg=10)


def flange(M, T):
    """A stock engine's turbo flange on the collector: where the turbo bolts on."""
    T = Vector(T)
    ab(M, "Flange", T.x, T.y, T.z, 0.6, 3.8, 3.8)
    for dy in (-2.8, 2.8):
        for dz in (-2.8, 2.8):
            tube(M, "Alu", (T.x + 0.6, T.y + dy, T.z + dz), (T.x + 1.6, T.y + dy, T.z + dz), 0.55, seg=6)


def blower(M, x0, y0, z, length, width):
    """A Roots supercharger: the case with its ribs, the drive pulley and belt at the front, a scoop on top."""
    ab(M, "Alu", x0, y0, z, length / 2, width / 2, 5.5)
    for k in range(7):
        xx = x0 - length / 2 + 4 + k * (length - 8) / 6
        ab(M, "Alu", xx, y0, z + 5.5, 0.5, width / 2 - 1, 0.8)
    tube(M, "Satin", (x0 + length / 2, y0, z + 1), (x0 + length / 2 + 3, y0, z + 1), 6.5, seg=16)
    ab(M, "Satin", x0, y0, z + 9, 11, 9, 2.5)                                   # the scoop's base
    obox(M, "Chrome", (x0 + 1, y0, z + 15), (12, 0, 0), (0, 9, 0), (-1.8, 0, 4))  # the scoop, leaning back
    ab(M, "Gap", x0 + 12.6, y0, z + 15, 0.4, 7.5, 3)


def engine(M, eid, x0, z0, ind="na", y0=0.0, fwd=None, cover="Cover", rear_turbos=False):
    """Build engine eid with its crank at (x0, y0, z0), front at +x. ind: 'na' (stock, with the turbo flange showing), 'turbo' or 'blower'. fwd: where the intercooler is (x).
    rear_turbos: the collectors are at the back of the exhaust (a mid- or rear-engine car, where the turbos hang behind the engine). Returns its mounting points: the
    collectors (where the turbos go) and the intake."""
    E = ENGINES[eid]
    n, kind = E["n"], E["kind"]
    mounts = {"collectors": [], "intake": None}
    if kind == "inline":
        p = 9.0
        Lb = n * p + 12
        xs, xe = x0 - Lb / 2, x0 + Lb / 2
        fwd = fwd if fwd is not None else xe + 20
        ab(M, "Block", x0, y0, z0 - 16, Lb / 2 - 2, 9, 5)                       # oil pan
        ab(M, "Block", x0, y0, z0, Lb / 2, 10, 12)                              # block
        ab(M, "Alu", x0, y0, z0 + 16, Lb / 2 - 1, 8.5, 4)                       # head
        ab(M, cover, x0, y0, z0 + 23, Lb / 2 - 3, 7.5, 3)                       # cam cover
        tube(M, "Satin", (xe, y0, z0 + 4), (xe + 2.5, y0, z0 + 4), 7, seg=16)    # crank pulley
        for i in range(n):
            xi = xs + 6 + p * (i + 0.5)
            ab(M, "Satin", xi, y0, z0 + 27, 2, 2.5, 1.5)                        # coil packs
            tube(M, "Alu", (xi, y0 - 8, z0 + 18), (xi, y0 - 17, z0 + 22), 2.2, seg=8)
            tube(M, "Header", (xi, y0 + 8, z0 + 15), (xi, y0 + 15, z0 + 10), 2.0, seg=8)
            tube(M, "Header", (xi, y0 + 15, z0 + 10), (x0 + Lb * 0.18, y0 + 18, z0 + 3), 2.0, seg=8)
        tube(M, "Alu", (xs + 4, y0 - 21, z0 + 22), (xe - 4, y0 - 21, z0 + 22), 5.5, seg=14)
        tube(M, "Satin", (xe - 4, y0 - 21, z0 + 22), (xe + 4, y0 - 21, z0 + 22), 3.6, seg=12)
        mounts["intake"] = (xe + 4, y0 - 21, z0 + 22)
        C = (x0 + Lb * 0.18 + 2, y0 + 21, z0 + 3)
        mounts["collectors"].append((C, 1))
        if ind == "blower":
            tube(M, "Alu", (xs + 8, y0 - 22, z0 + 33), (xe - 8, y0 - 22, z0 + 33), 6.5, seg=16)
            tube(M, "Satin", (xe - 8, y0 - 22, z0 + 33), (xe - 4, y0 - 22, z0 + 33), 5.5, seg=16)
            ab(M, "Alu", x0, y0 - 22, z0 + 27.5, Lb / 2 - 12, 4, 2)
    elif kind == "v":
        p = 10.0
        m = n // 2
        Lb = m * p + 16
        xs, xe = x0 - Lb / 2, x0 + Lb / 2
        fwd = fwd if fwd is not None else xe + 20
        h = math.radians(E["bank"] / 2)
        ab(M, "Block", x0, y0, z0 - 15, Lb / 2 - 2, 12, 5)
        ab(M, "Block", x0, y0, z0 - 2, Lb / 2, 10 + 9 * math.sin(h), 10)
        tube(M, "Satin", (xe, y0, z0 + 2), (xe + 2.5, y0, z0 + 2), 8, seg=16)
        O = Vector((x0, y0, z0))
        for s in (1, -1):
            d = Vector((0, s * math.sin(h), math.cos(h)))
            e = Vector((0, s * math.cos(h), -math.sin(h)))
            xoff = s * p / 4                                                       # the banks are staggered by half a cylinder
            obox(M, "Alu", O + d * 19 + Vector((xoff, 0, 0)), (Lb / 2 - 1, 0, 0), e * 9, d * 5)
            obox(M, cover, O + d * 26.5 + Vector((xoff, 0, 0)), (Lb / 2 - 3, 0, 0), e * 7.5, d * 2.6)
            log = None
            for i in range(m):
                xi = xs + 8 + p * (i + 0.5) + xoff
                a = O + d * 17 + e * 9 + Vector((xi - x0, 0, 0))
                b = a + e * 6 + Vector((0, 0, -5))
                tube(M, "Header", a, b, 2.1, seg=8)
                ab(M, "Satin", xi, (O + d * 29.5).y, (O + d * 29.5).z, 1.8, 1.8, 1.2)   # coil packs
                log = b
            ly, lz = log.y, log.z
            tube(M, "Header", (xs + 6, ly, lz), (xe - 4, ly, lz), 2.8, seg=10)
            C = (xs - 2, ly + s * 3, lz - 2) if rear_turbos else (xe - 2, ly + s * 3, lz - 2)
            mounts["collectors"].append((C, s))
            for i in range(m):                                                      # intake runners from the valley
                xi = xs + 8 + p * (i + 0.5) + xoff
                port = O + d * 21 - e * 7
                tube(M, "Alu", (xi, y0 + s * 6, z0 + 25), (xi, port.y, port.z), 2.2, seg=8)
        if ind == "blower":
            blower(M, x0, y0, z0 + 31, Lb - 14, 22)
            ab(M, "Alu", x0, y0, z0 + 25, Lb / 2 - 6, 8, 2.5)
        else:
            ab(M, "Alu", x0, y0, z0 + 25, Lb / 2 - 6, 8, 4.5)                     # plenum
            tube(M, "Satin", (xe - 6, y0, z0 + 25), (xe + 4, y0, z0 + 25), 4.5, seg=14)
        mounts["intake"] = (xe + 4, y0, z0 + 25)
    elif kind == "flat":
        p = 11.0
        m = n // 2
        Lb = m * p + 18
        xs, xe = x0 - Lb / 2, x0 + Lb / 2
        fwd = fwd if fwd is not None else xe + 20
        ab(M, "Block", x0, y0, z0, Lb / 2, 12, 11)
        tube(M, "Satin", (xe, y0, z0), (xe + 2.5, y0, z0), 7, seg=16)
        for s in (1, -1):
            ab(M, "Alu", x0, y0 + s * 18, z0, Lb / 2 - 2, 6, 9)
            ab(M, cover, x0, y0 + s * 25.5, z0, Lb / 2 - 4, 2.5, 8)
            for i in range(m):
                xi = xs + 9 + p * (i + 0.5)
                tube(M, "Alu", (xi, y0 + s * 10, z0 + 16), (xi, y0 + s * 18, z0 + 9), 2.2, seg=8)
                tube(M, "Header", (xi, y0 + s * 18, z0 - 9), (xi, y0 + s * 16, z0 - 16), 2.1, seg=8)
            tube(M, "Header", (xs + 4, y0 + s * 16, z0 - 16), (xe - 4, y0 + s * 16, z0 - 16), 2.8, seg=10)
            mounts["collectors"].append(((xs - 2, y0 + s * 14, z0 - 12), s))
        ab(M, "Alu", x0, y0, z0 + 17, Lb / 2 - 4, 10, 3.5)                          # plenum on top
        tube(M, "Satin", (xe - 6, y0, z0 + 17), (xe + 4, y0, z0 + 17), 4.5, seg=14)
        mounts["intake"] = (xe + 4, y0, z0 + 17)
        if ind == "blower":
            blower(M, x0, y0, z0 + 25, Lb - 16, 20)
    else:                                                                           # the rotary: two rotor housings back to back
        xs, xe = x0 - 14, x0 + 14
        fwd = fwd if fwd is not None else xe + 20
        for xa, xb in ((x0 - 12, x0 - 1), (x0 + 1, x0 + 12)):
            tube(M, "Alu", (xa, y0, z0), (xb, y0, z0), 15, seg=20)
        for xx in (x0 - 13, x0, x0 + 13):
            tube(M, "Block", (xx - 1, y0, z0), (xx + 1, y0, z0), 15.6, seg=20)
        tube(M, "Satin", (xe, y0, z0), (xe + 3, y0, z0), 7, seg=16)
        for xx in (x0 - 6.5, x0 + 6.5):
            tube(M, "Alu", (xx, y0 - 10, z0 + 10), (xx, y0 - 14, z0 + 22), 2.6, seg=10)
            tube(M, "Header", (xx, y0 + 14, z0 - 2), (x0, y0 + 22, z0 - 4), 2.6, seg=10)
        tube(M, "Alu", (xs, y0 - 14, z0 + 24), (xe, y0 - 14, z0 + 24), 5.5, seg=14)
        tube(M, "Satin", (xe, y0 - 14, z0 + 24), (xe + 6, y0 - 14, z0 + 24), 3.8, seg=12)
        mounts["intake"] = (xe + 6, y0 - 14, z0 + 24)
        mounts["collectors"].append(((x0 + 2, y0 + 26, z0 - 4), 1))
        if ind == "blower":
            tube(M, "Alu", (xs - 2, y0 - 16, z0 + 34), (xe - 2, y0 - 16, z0 + 34), 6.5, seg=16)
    cols = mounts["collectors"]
    if ind == "turbo":
        for C, s in cols:
            turbo(M, (C[0], C[1] + s * 3.5, C[2]), s, fwd)
    else:
        for C, _ in cols:
            flange(M, C)
    return mounts
