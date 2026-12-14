"""Builds the player's rig (tractor "rigcab" and "trailer") to src/sim/rig.js sizes and exports one GLB.

Blender axes: +X forward, +Z up, +Y the left of travel (glTF export maps Blender (x, y, z) to glTF (x, z, -y), so three's +z is the right of travel, as actors.js expects).
Each vehicle's origin is its centre on the road (x = 0 at the middle of its length, z = 0 at the road), as buildVehicle's boxes are.
Usage (Blender as a Python module, pip install bpy): python build_rig.py src/game/three/models/rig.glb [RENDER.png]
Writes OUT.glb and OUT.glb.js (the same bytes as base64, which the game imports).
"""
import sys, math
import bpy, bmesh
from mathutils import Matrix, Vector

OUT = sys.argv[1]
RENDER = sys.argv[2] if len(sys.argv) > 2 else None

RIG = dict(tractor=dict(length=6.5, width=2.6, height=3.6), trailer=dict(length=16.2, width=2.6, height=4.1, hitch=1.5, kingpin=1.0, axle=12.5))


def lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}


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


# The names the game maps (Paint, Glass, Dark, Tire take the game's own materials); the rest keep these colours.
mat("Paint", "#f4f4f2", 0.25, 0.55)
mat("Glass", "#1b2632", 0.5, 0.15)
mat("Dark", "#23262d", 0.2, 0.6)
mat("Tire", "#141416", 0.0, 0.9)
mat("Chrome", "#c9cdd3", 0.3, 0.35)   # low metalness: the game's stage has no environment map, so a mirror-metal part would draw near black
mat("Rim", "#a4a8ae", 0.3, 0.45)
mat("Box", "#f2f2ee", 0.05, 0.6)
mat("Skirt", "#4f535b", 0.2, 0.6)
mat("Marker", "#ffb020", 0.0, 0.5, "#ffb020", 1.5)
mat("RedMarker", "#ff2a1a", 0.0, 0.5, "#ff2a1a", 1.5)


class Part:
    """One bmesh per vehicle; every piece carries its material index, so a vehicle exports as one mesh (one draw call per material)."""

    def __init__(self, name):
        self.name, self.bm, self.mats = name, bmesh.new(), []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def hexa(self, m, c):
        """Eight corners: bottom 4 then top 4, each ring in the same winding."""
        bm, i = self.bm, self.mi(m)
        v = [bm.verts.new(p) for p in c]
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for f in faces:
            bm.faces.new([v[k] for k in f]).material_index = i

    def box(self, m, x0, x1, y0, y1, z0, z1):
        self.hexa(m, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])

    def cbox(self, m, x0, x1, hw, z0, z1):
        self.box(m, x0, x1, -hw, hw, z0, z1)

    def both(self, m, x0, x1, y0, y1, z0, z1):
        """A box and its mirror across the centre line (y0, y1 on the left, positive)."""
        self.box(m, x0, x1, y0, y1, z0, z1)
        self.box(m, x0, x1, -y1, -y0, z0, z1)

    def prism(self, m, prof, hw):
        """A profile in (x, z), extruded across the width from -hw to +hw."""
        bm, i = self.bm, self.mi(m)
        L = [bm.verts.new((x, hw, z)) for x, z in prof]
        R = [bm.verts.new((x, -hw, z)) for x, z in prof]
        bm.faces.new(L).material_index = i
        bm.faces.new(list(reversed(R))).material_index = i
        n = len(prof)
        for k in range(n):
            a, b = k, (k + 1) % n
            bm.faces.new([R[a], R[b], L[b], L[a]]).material_index = i

    def cyl(self, m, r, depth, at, axis="y", seg=12):
        mx = Matrix.Translation(Vector(at))
        if axis == "y":
            mx = mx @ Matrix.Rotation(math.pi / 2, 4, "X")
        elif axis == "x":
            mx = mx @ Matrix.Rotation(math.pi / 2, 4, "Y")
        before = set(self.bm.faces)
        bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=depth, matrix=mx)
        i = self.mi(m)
        for f in set(self.bm.faces) - before:
            f.material_index = i

    def wheel(self, x, r, yc, w, dual=False):
        for s in (1, -1):
            self.cyl(MATS["Tire"], r, w, (x, s * yc, r), "y", 12)
            self.cyl(MATS["Rim"], r * 0.55, 0.02, (x, s * (yc + w / 2 + 0.005), r), "y", 10)

    def finish(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def tractor():
    T = RIG["tractor"]
    L, W, H = T["length"], T["width"], T["height"]
    F, B, hw = L / 2, -L / 2, W / 2           # front 3.25, back -3.25, half width 1.3
    P = Part("rigcab")
    M = MATS
    # chassis rails, from the back to under the hood
    P.both(M["Dark"], B, 1.7, 0.32, 0.52, 0.55, 0.85)
    P.cbox(M["Dark"], B, B + 0.15, 0.9, 0.5, 0.85)            # rear cross member
    # fifth wheel, centred on the hitch (rig.js hitchBack: 1.75 m behind the centre)
    hx = -(L / 2 - RIG["trailer"]["hitch"])
    P.cbox(M["Dark"], hx - 0.6, hx + 0.6, 0.85, 0.85, 1.05)
    # hood: narrower at the nose, sloping down to the front
    P.hexa(M["Paint"], [(1.6, 1.05, 0.75), (3.18, 0.95, 0.75), (3.18, -0.95, 0.75), (1.6, -1.05, 0.75),
                        (1.6, 0.95, 2.05), (3.1, 0.8, 1.85), (3.1, -0.8, 1.85), (1.6, -0.95, 2.05)])
    # grille on the nose, following its slope
    P.hexa(M["Chrome"], [(3.17, 0.62, 0.88), (3.21, 0.62, 0.88), (3.21, -0.62, 0.88), (3.17, -0.62, 0.88),
                         (3.1, 0.55, 1.78), (3.14, 0.55, 1.78), (3.14, -0.55, 1.78), (3.1, -0.55, 1.78)])
    # front fenders, over the front wheels, out to the full width
    for s in (1, -1):
        y0, y1 = s * 0.95, s * (hw - 0.03)
        P.hexa(M["Paint"], [(1.55, y0, 0.78), (3.12, y0, 0.78), (3.12, y1, 0.9), (1.55, y1, 0.78),
                            (1.55, y0, 1.32), (3.12, y0, 1.18), (3.12, y1, 1.12), (1.55, y1, 1.3)])
    # bumper
    P.cbox(M["Chrome"], 3.0, F, hw - 0.08, 0.42, 0.78)
    # cab and sleeper in one profile: windshield slope, roof, fairing up to the full height
    prof = [(-1.45, 0.9), (1.75, 0.9), (1.75, 2.05), (1.15, 3.0), (-0.2, 3.05), (-0.95, H - 0.05), (-1.45, H - 0.05)]
    P.prism(M["Paint"], prof, hw - 0.05)
    # windshield: a thin plate just outside the slope
    nx, nz = 0.846, 0.534
    o = 0.015
    a0, a1 = (1.72, 2.12), (1.2, 2.93)
    def off(p, k):
        return (p[0] + nx * k, p[1] + nz * k)
    q0, q1 = off(a0, o), off(a1, o)
    r0, r1 = off(a0, o + 0.02), off(a1, o + 0.02)
    gy = hw - 0.18
    P.hexa(M["Glass"], [(q0[0], gy, q0[1]), (r0[0], gy, r0[1]), (r0[0], -gy, r0[1]), (q0[0], -gy, q0[1]),
                        (q1[0], gy, q1[1]), (r1[0], gy, r1[1]), (r1[0], -gy, r1[1]), (q1[0], -gy, q1[1])])
    # side windows
    for s in (1, -1):
        y0, y1 = s * (hw - 0.05), s * (hw - 0.02)
        P.hexa(M["Glass"], [(0.25, y0, 2.15), (1.6, y0, 2.15), (1.6, y1, 2.15), (0.25, y1, 2.15),
                            (0.25, y0, 2.85), (1.22, y0, 2.85), (1.22, y1, 2.85), (0.25, y1, 2.85)])
    # mirrors on short arms, inside the width
    P.both(M["Dark"], 1.5, 1.62, hw - 0.06, hw, 1.95, 2.65)
    # roof marker lamps
    for k in range(5):
        y = -0.6 + k * 0.3
        P.box(M["Marker"], 1.0, 1.12, y - 0.06, y + 0.06, 3.0, 3.07)
    # fuel tanks either side under the cab
    for s in (1, -1):
        P.cyl(M["Chrome"], 0.3, 1.6, (0.35, s * 0.98, 0.62), "x", 12)
    # steps under the doors
    P.both(M["Dark"], 1.0, 1.5, 0.9, hw - 0.05, 0.5, 0.58)
    # exhaust stacks behind the sleeper, up to the full height
    for s in (1, -1):
        P.cyl(M["Chrome"], 0.08, H - 1.0, (-1.55, s * 1.08, 1.0 + (H - 1.0) / 2), "z", 8)
    # quarter fenders over the tandem
    for x0, x1 in ((-1.85, -0.65), (-3.15, -1.95)):
        P.both(M["Dark"], x0, x1, 0.62, hw - 0.02, 1.04, 1.1)
    # mud flaps
    P.both(M["Dark"], B + 0.02, B + 0.08, 0.72, hw - 0.05, 0.22, 0.95)
    # wheels (axles where buildVehicle puts them): front single, two rear duals
    P.wheel(F - 1.0, 0.5, hw - 0.17, 0.3)
    P.wheel(B + 0.7, 0.5, hw - 0.3, 0.56)
    P.wheel(B + 2.0, 0.5, hw - 0.3, 0.56)
    return P.finish()


def trailer():
    T = RIG["trailer"]
    L, W, H = T["length"], T["width"], T["height"]
    F, B, hw = L / 2, -L / 2, W / 2
    P = Part("trailer")
    M = MATS
    deck = 1.25
    # the van body
    P.cbox(M["Box"], B + 0.05, F, hw - 0.01, deck, H - 0.08)
    # top and bottom rails, aluminium
    P.cbox(M["Rim"], B, F, hw, H - 0.08, H)
    P.cbox(M["Rim"], B, F, hw, deck - 0.1, deck + 0.05)
    # rear doors: two panels with a dark gap, posts at the corners
    for s in (1, -1):
        P.box(M["Box"], B, B + 0.05, s * 0.02, s * (hw - 0.1), deck + 0.05, H - 0.08)
        P.box(M["Rim"], B, B + 0.06, s * (hw - 0.1), s * hw, deck - 0.1, H)
    P.cbox(M["Dark"], B + 0.01, B + 0.05, 0.02, deck + 0.05, H - 0.08)
    # a stripe in the cab's paint along each side
    P.both(M["Paint"], B + 0.3, F - 0.3, hw - 0.02, hw, deck + 0.3, deck + 0.55)
    # side skirts between the landing gear and the tandem
    P.both(M["Skirt"], -4.7, 4.4, hw - 0.06, hw - 0.03, 0.5, deck - 0.1)
    # sub-frame and slider under the tandem
    P.cbox(M["Dark"], B + 0.5, B + 3.3, 0.5, 0.9, deck - 0.1)
    # landing gear legs and feet, about 2 m behind the kingpin
    lg = F - 2.6
    P.both(M["Dark"], lg - 0.07, lg + 0.07, 0.8, 0.94, 0.28, deck - 0.1)
    P.both(M["Dark"], lg - 0.18, lg + 0.18, 0.72, 1.02, 0.2, 0.28)
    P.cbox(M["Dark"], lg - 0.05, lg + 0.05, 0.94, 0.7, 0.8)
    # rear under-ride guard
    P.cbox(M["Dark"], B + 0.05, B + 0.2, hw - 0.2, 0.45, 0.62)
    P.both(M["Dark"], B + 0.2, B + 0.32, 0.6, 0.72, 0.62, deck - 0.1)
    # mud flaps behind the tandem
    P.both(M["Dark"], B + 0.38, B + 0.44, 0.72, hw - 0.05, 0.22, 0.95)
    # amber side markers and red rear corner markers
    for x in (F - 0.3, 2.8, -2.5, B + 0.4):
        P.both(M["Marker"], x - 0.08, x + 0.08, hw - 0.005, hw + 0.0, deck + 0.08, deck + 0.18)
    P.both(M["RedMarker"], B - 0.0, B + 0.02, hw - 0.25, hw - 0.12, H - 0.25, H - 0.15)
    # tandem axles where buildVehicle puts them
    P.wheel(B + 1.2, 0.5, hw - 0.3, 0.56)
    P.wheel(B + 2.5, 0.5, hw - 0.3, 0.56)
    return P.finish()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    for name, args in list(SPEC.items()):
        mat(name, *args)
    cab, tr = tractor(), trailer()
    tris = {}
    for ob in (cab, tr):
        me = ob.data
        me.calc_loop_triangles()
        tris[ob.name] = len(me.loop_triangles)
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        print(ob.name, "tris", tris[ob.name], "x", round(min(v.x for v in bb), 3), round(max(v.x for v in bb), 3),
              "y", round(min(v.y for v in bb), 3), round(max(v.y for v in bb), 3), "z", round(min(v.z for v in bb), 3), round(max(v.z for v in bb), 3))
    for ob in bpy.context.scene.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials="EXPORT", export_cameras=False, export_lights=False,
                              export_extras=False)
    print("wrote", OUT)
    # the same bytes as a JS module (rig.glb.js beside it), so every build of the game takes the model with no asset config and no fetch
    import base64
    with open(OUT, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    with open(OUT + ".js", "w") as f:
        f.write("/* GENERATED by tools/blender/build_rig.py from rig.glb beside it: the model's bytes, base64. Do not edit; run the script again. */\n")
        f.write('export default "' + b64 + '";\n')
    print("wrote", OUT + ".js")
    if RENDER:
        render(cab, tr)


SPEC = {
    "Paint": ("#f4f4f2", 0.25, 0.55), "Glass": ("#1b2632", 0.5, 0.15), "Dark": ("#23262d", 0.2, 0.6), "Tire": ("#141416", 0.0, 0.9),
    "Chrome": ("#c9cdd3", 0.3, 0.35), "Rim": ("#a4a8ae", 0.3, 0.45), "Box": ("#f2f2ee", 0.05, 0.6), "Skirt": ("#4f535b", 0.2, 0.6),
    "Marker": ("#ffb020", 0.0, 0.5, "#ffb020", 1.5), "RedMarker": ("#ff2a1a", 0.0, 0.5, "#ff2a1a", 1.5),
}


TIMES = {   # [sky colour, sky strength, sun energy, sun elevation in degrees]: a rough stand-in for the game's day, dusk and night, for the preview only
    "day": ("#a9c4dd", 0.9, 4.0, 50), "dusk": ("#c98a6a", 0.35, 1.6, 8), "night": ("#0b1026", 0.08, 0.0, -10),
}


def setup(cab, tr):
    sc = bpy.context.scene
    T = RIG["trailer"]
    tr.location.x = -((RIG["tractor"]["length"] / 2 - T["hitch"]) + (T["length"] / 2 - T["kingpin"]))
    MATS["Paint"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#c8322b")   # the truck's own paint in cars.js
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(mat("Ground", "#5c6168", 0.0, 0.9))
    sun = bpy.data.lights.new("sun", "SUN")
    sun.angle = math.radians(3)
    so = bpy.data.objects.new("sun", sun)
    sc.collection.objects.link(so)
    lamp = bpy.data.lights.new("head", "SPOT")   # the cab's head lamps at night, so the preview is not black
    lamp.spot_size = math.radians(70)
    lo = bpy.data.objects.new("head", lamp)
    lo.location = (3.4, 0, 1.0)
    lo.rotation_euler = (0, math.radians(95), 0)
    sc.collection.objects.link(lo)
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    sc.world = w
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.view_settings.view_transform = "Standard"
    return sc, so, lamp, w, co


def light(sc, so, lamp, w, time):
    sky, k, e, el = TIMES[time]
    w.node_tree.nodes["Background"].inputs["Color"].default_value = lin(sky)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = k
    so.data.energy = e
    so.rotation_euler = (math.radians(90 - max(el, 1)), 0, math.radians(-35))
    lamp.energy = 0 if time == "day" else 3000


def aim(co, at, to, lens):
    co.data.lens = lens
    co.location = at
    co.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


def render(cab, tr):
    """RENDER.png: a 3/4 front view by day. RENDER-pixel.png: day, dusk and night from a lane-change glance's angle, rendered small and cut to 32 levels a channel with hard pixels,
    a rough stand-in for Night Raster (the game's own pass also dithers, hazes and outlines)."""
    import numpy as np
    sc, so, lamp, w, co = setup(cab, tr)
    light(sc, so, lamp, w, "day")
    aim(co, (11.0, -14.0, 5.5), (-6.5, 0.0, 1.4), 30)
    sc.cycles.samples = 48
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    sc.render.filepath = RENDER
    bpy.ops.render.render(write_still=True)
    print("rendered", RENDER)
    small = (240, 135)
    rows = []
    aim(co, (-34.0, -9.0, 9.0), (-4.0, 0.0, 1.6), 32)
    sc.cycles.samples = 24
    sc.render.resolution_x, sc.render.resolution_y = small
    for time in ("day", "dusk", "night"):
        light(sc, so, lamp, w, time)
        f = RENDER.replace(".png", f"-{time}.png")
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(f)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(small[1], small[0], 4)
        px[..., :3] = np.round(px[..., :3] * 31) / 31
        rows.append(px)
        bpy.data.images.remove(img)
    full = np.concatenate(rows[::-1], axis=0)   # Blender images run bottom-up: night at the bottom, day on top
    full = full.repeat(4, axis=0).repeat(4, axis=1)
    out = bpy.data.images.new("pixel", full.shape[1], full.shape[0])
    out.pixels = full.ravel()
    out.filepath_raw = RENDER.replace(".png", "-pixel.png")
    out.file_format = "PNG"
    out.save()
    print("rendered", out.filepath_raw)


if __name__ == "__main__":
    main()
