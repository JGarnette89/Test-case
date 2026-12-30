"""THE GARAGE'S CARS FOR THE GAME (Jay, 22 December 2026: "Test build first", the eight American cars driven in a test build before Europe and Asia are built;
23 December: the eight European cars join them, then the eight Asian cars).

Builds each American, European and Asian car of hero_cars.py the way the game draws a player's car (three/actors.js, carmodels.js), into src/game/three/models/heroes.glb and heroes.glb.js:
  hero_<id>            the whole car, stock, with extras: size [length, height, width], head and tail [x, height, half-spread] (three's axes), sill, cabin, region, drop,
                       parts (the crash pieces) and ups (the upgrade objects);
  hero_<id>~core       the car without its crash pieces, and hero_<id>~<piece> for each piece, placed where it sits (bumpers, hood, boot, roof, doors, the stock spoiler as
                       "wing", the four wheels);
  hero_<id>+<slot>     what each upgrade adds, on its mount (CAR-DESIGN.md section 9): engine1 bigger exhaust tips (or a hood bulge), engine2 the blower's scoop through the hood
                       (big engines) or an intercooler behind the grille (small front engines) or engine-cover vents (mid engines), engine3 the race exhaust and vents;
                       brakes1 and brakes2 one wheel with its disc and caliper (the game puts it at each corner), brakes3 cooling ducts in the bumper; handling2 a lip and side skirts; handling3 a splitter, a wing
                       on posts and a diffuser (the game takes the stock spoiler off for it).
<id> is the car's id in cars.js. The engine bay is not exported: the game builds it in code (src/game/three/enginebay.js).
Usage: python export_heroes.py
"""
import os, sys, json, base64, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.argv = [sys.argv[0], "/tmp/hero-export"]
import bpy, bmesh
import hero_cars as H

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "src", "game", "three", "models", "heroes.glb")
# cars.js id -> the hero sheet it is drawn with
HEROES = {"hatch": "gust", "fastback": "squall", "stingray": "downburst", "wingedhatch": "gale",
          "cobra": "derecho", "hellcat": "hailstone", "gt": "thunderhead", "longtail": "supercell",
          "wagon": "grimsel", "estate": "julier", "quattro": "spluga", "bigbrake": "albula",
          "midengine": "furka", "countach": "gavia", "airbrake": "iseran", "mclarenf1": "bernina",
          "citycar": "kestrel", "miata": "hobby", "sportsedan": "merlin", "widebody": "lanner",
          "rx7": "laggar", "roadster": "peregrine", "supra": "barbary", "aero": "gyrfalcon"}
REGION = {hid: ("Europe" if hid in H.EUROPE else "Asia" if hid in H.ASIA else "America") for hid in HEROES.values()}
STOCK = {"engine": 0, "brakes": 0, "handling": 0}
DROP = 0.015    # m the body drops at Handling 1 and up, as the renders' race build [invented, for Jay: keeps the arch gap within the guide's 2 to 5 cm]


def ob_of(M, name):
    o = M.obj(sharp=30)
    o.name = name
    o.data.name = name
    return o


def recentre(o):
    """A crash piece's origin at its middle (the game throws it from there)."""
    me = o.data
    if not me.vertices:
        return
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    c = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2)
    for v in me.vertices:
        v.co.x -= c[0]; v.co.y -= c[1]; v.co.z -= c[2]
    o.location = c


def split_body(c):
    """The shell, cut into the core and the crash pieces (hero_cars.piece_of)."""
    M, groups = H.body(c, 0.0, split=True)
    M.bm.faces.ensure_lookup_table()
    out = {}
    for g in sorted(set(groups)):
        bm = M.bm.copy()
        bm.faces.ensure_lookup_table()
        drop = [f for i, f in enumerate(bm.faces) if groups[i] != g]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
        P = H.Mesh(f"{c['id']}_{g}")
        P.bm.free()
        P.bm, P.mats = bm, list(M.mats)
        out[g] = P
    return out


def merge(objs, name):
    """Several objects as one mesh (materials kept)."""
    objs = [o for o in objs if o is not None and len(o.data.polygons)]
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def lamp_places(c):
    """The glows' places (three's axes, metres): x along the car, height, half-spread."""
    f, t = c["face"], c["tail"]
    nw, tw = H.nose_w(c), H.HWC * H.curve(c["width"], 1)
    if f["head"] == "round":
        head = [H.L / 2, f["head_z"], f["head_y"][-1] * nw]
    elif f["head"] == "rect":
        y0, y1, z0, z1 = f["rects"][-1]
        head = [H.L / 2, (z0 + z1) / 2, (y0 + y1) / 2 * nw]
    else:
        xa, xb = f["head_x"]
        xm = (xa + xb) / 2
        w = H.HWC * H.curve(c["width"], xm)
        head = [xm - H.L / 2, H.surf_z(c, xm, 0.8 * w, 0.0), 0.8 * w]
    if t["kind"] == "bar":
        tail = [-H.L / 2, t["z"], 0.75 * t["y"] * tw]
    elif t["kind"] == "round":
        tail = [-H.L / 2, t["z"], t["y"][-1] * tw]
    else:
        tail = [-H.L / 2, t["z"], (t["y"][0] + t["y"][1]) / 2 * tw]
    head = [head[0] / 100 if f["head"] in ("band", "popup") else H.L / 200, head[1] / 100, head[2] / 100]
    tail = [-H.L / 200, tail[1] / 100, tail[2] / 100]
    return [round(v, 3) for v in head], [round(v, 3) for v in tail]


def build_one(gid, hid):
    c = H.CARS[hid]
    H.use_car(c)
    H.clear()
    H.setup_mats(c)
    name = f"hero_{gid}"
    pieces = split_body(c)
    core_objs = [ob_of(pieces.pop("core"), "tmp_core")]
    piece_obs = {g: ob_of(P, f"{name}~{g}") for g, P in pieces.items()}
    core_objs.append(H.arches(c, 0.0))
    d = H.details(c, 0.0)
    H.grille(d, c, 0.0, cooler=False)
    core_objs.append(d.obj(sharp=40))
    core_objs.append(H.parts(c, STOCK, 0.0, only={"top", "vents", "exhaust", "intakes", "louvres", "diffuser"}).obj(sharp=40))
    wing = H.parts(c, STOCK, 0.0, only={"deck"}).obj(sharp=40)
    if len(wing.data.polygons):
        wing.name = wing.data.name = f"{name}~wing"
        piece_obs["wing"] = wing
    else:
        bpy.data.objects.remove(wing)
    xr, xf = c["wheels"]
    for xw, end in ((xf, "f"), (xr, "r")):
        for s, side in ((1, "l"), (-1, "r")):
            w = H.wheel(c, xw, s, 0)
            w.name = w.data.name = f"{name}~wheel_{end}{side}"
            piece_obs[f"wheel_{end}{side}"] = w
    core = merge(core_objs, f"{name}~core")
    # the whole car: the core and every piece, as one mesh
    copies = []
    for o in [core] + list(piece_obs.values()):
        cp = o.copy(); cp.data = o.data.copy(); bpy.context.scene.collection.objects.link(cp); copies.append(cp)
    whole = merge(copies, name)
    for o in piece_obs.values():
        recentre(o)
    # the upgrades, each on its mount
    ups = {}
    def slot(nm, ups_, only, extra=None):
        M = H.parts(c, ups_, 0.0, only=only)
        if extra:
            extra(M)
        o = M.obj(sharp=40)
        if len(o.data.polygons):
            o.name = o.data.name = f"{name}+{nm}"
            ups[nm] = o
        else:
            bpy.data.objects.remove(o)
    front = c["layout"] == "front"
    if c["exhausts"]:
        slot("engine1", {"engine": 1, "brakes": 0, "handling": 0}, {"exhaust"})
    elif c.get("side_pipes"):
        def tips(M):
            """Engine 1 on a car with side exhausts: bigger tips at the pipes' rear ends."""
            xa, xb = c["side_pipes"]
            for s_ in (1, -1):
                w = H.HWC * H.curve(c["width"], (xa + xb) / 2)
                zp = H.curve(c["bottom"], (xa + xb) / 2) + 5
                H.tube_x(M, "Chrome", xa - 9, xa + 1, s_ * (w * 0.98 + 3.6), zp, 5.4, 4.6, seg=12, cap0=False, cap1=False)
                H.tube_x(M, "Gap", xa - 8.5, xa - 7.5, s_ * (w * 0.98 + 3.6), zp, 4.4, seg=12, cap0=True, cap1=False)
        slot("engine1", STOCK, set(), extra=tips)
    else:
        slot("engine1", {"engine": 1, "brakes": 0, "handling": 0}, {"top"})
    if c["engine"] == "big" and front:
        slot("engine2", {"engine": 2, "brakes": 0, "handling": 0}, {"top"})
    elif front:
        slot("engine2", {"engine": 2, "brakes": 0, "handling": 0}, set(), extra=lambda M: H.grille(M, c, 0.0, cooler=True))
    else:
        slot("engine2", {"engine": 3, "brakes": 0, "handling": 0}, {"vents"})
    slot("engine3", {"engine": 3, "brakes": 0, "handling": 0}, {"exhaust", "intakes"} | ({"vents"} if front else set()))
    for g in (1, 2):
        w = H.wheel(c, H.L / 2, 1, g)          # at the car's middle: the game moves it to each corner
        w.name = w.data.name = f"{name}+brakes{g}"
        ups[f"brakes{g}"] = w
    def ducts(M):
        """Brakes 3: cooling ducts in the front bumper's corners, with their slats."""
        nw = H.nose_w(c, H.L - 2)
        zb = H.curve(c["bottom"], H.L - 1)
        for s_ in (1, -1):
            ya, yb = sorted((s_ * 0.56 * nw, s_ * 0.8 * nw))
            H.box(M, "Gap", H.L - 0.6, H.L + 0.5, ya, yb, zb + 4, zb + 12)
            for j in range(3):
                H.box(M, "Satin", H.L + 0.4, H.L + 0.9, ya, yb, zb + 5 + j * 2.6, zb + 5.8 + j * 2.6)
    slot("brakes3", STOCK, set(), extra=ducts)
    slot("handling2", {"engine": 0, "brakes": 0, "handling": 2}, {"lip", "skirts"})
    slot("handling3", {"engine": 0, "brakes": 0, "handling": 3}, {"lip", "deck", "diffuser"})
    # the extras the game reads
    zs = [v.co.z for v in whole.data.vertices]
    head, tail = lamp_places(c)
    xr0, xr1, xf1, xf0 = c["glass"]
    sill = H.curve(c["bottom"], (xr + xf) / 2) / 100
    belt = H.curve(c["belt"], (xr1 + xf1) / 2) / 100
    roof = max(H.curve(c["top"], x) for x in range(0, 451, 2)) / 100
    whole["size"] = [4.5, round(max(zs), 3), 1.8]
    whole["length"] = round(c.get("drawn_length", H.L) / 100, 3)          # drawn length, bumper included: a small car is drawn shorter than the sim's 4.5 m, centred in it
    whole["head"], whole["tail"] = head, tail
    whole["sill"] = round(sill, 3)
    whole["cabin"] = [round((xr1 - H.L / 2) / 100, 3), round((xf1 - H.L / 2) / 100, 3), round(belt, 3), round(roof if not c.get("open") else belt, 3)]
    whole["region"] = REGION[hid]
    whole["drop"] = DROP
    whole["parts"] = sorted(piece_obs)
    whole["ups"] = sorted(ups)
    tris = sum(len(p.vertices) - 2 for p in whole.data.polygons)
    print(f"{name:20s} tris {tris:5d}  pieces {len(piece_obs)}  ups {sorted(ups)}")
    return [whole, core] + list(piece_obs.values()) + list(ups.values())


def main():
    H.EXPORT = True
    bpy.ops.wm.read_factory_settings(use_empty=True)
    keep = []
    for gid, hid in HEROES.items():
        obs = build_one(gid, hid)
        # park this car's objects in their own collection, so the next car's clear() leaves them
        col = bpy.data.collections.new(f"car_{gid}")
        bpy.context.scene.collection.children.link(col)
        for o in obs:
            for cl in list(o.users_collection):
                cl.objects.unlink(o)
            col.objects.link(o)
        keep.append(col)
        H.clear = clear_loose
    bpy.ops.object.select_all(action="DESELECT")
    for col in keep:
        for o in col.objects:
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_materials="EXPORT", export_cameras=False, export_lights=False, export_extras=True)
    with open(OUT, "rb") as f:
        raw = f.read()
    with open(OUT + ".js", "w") as f:
        f.write("/* GENERATED by tools/blender/export_heroes.py from heroes.glb beside it: the garage's cars' bytes, base64. Do not edit; run the script again. */\n")
        f.write("export default \"" + base64.b64encode(raw).decode("ascii") + "\";\n")
    print("wrote", OUT, len(raw), "bytes")


def clear_loose():
    """Between cars: remove the objects in the scene's own collection (the cars already built live in their own collections); materials stay, renamed per car."""
    for ob in list(bpy.context.scene.collection.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


if __name__ == "__main__":
    main()
