"""THE REBUILD (Jay, 23 December 2026: "do another pass over all cars ... Either lean into inspiration from real cars and sharpen the look, or find a unique look ...
No halfway, pick the best route." The route taken: each car follows its real inspiration closely, under our own names, with no badges).

Applied over the sheets in hero_cars.py, hero_europe.py and hero_asia.py:
  - proportions: where a car's wheelbase and overhangs had drifted from its reference, its lengths are remapped (remap: the overhangs and the wheelbase each stretched
    on their own, every length-wise number on the sheet moved with them). Reference wheelbases and lengths [D] are the makers' published figures; a car longer than the
    sim's 4.5 m keeps its proportions as far as the sim allows.
  - the face: a bumper of its own standing proud of the nose, intakes, fog and turn lamps set in it, lamp units in the corners where the reference has them, the hood's
    leading edge over a grille (hero_cars.fascia).
  - the side windows framed (chrome on the older cars, black on the newer)."""

CURVES = ("top", "belt", "bottom", "width", "valley")


def remap(c, length=None, wb=None):
    """Move every length-wise number on the sheet: the rear overhang, the wheelbase and the front overhang each stretched on its own to the new figures (cm)."""
    L0 = c.get("length", 450.0)
    w0, w1 = c["wheels"]
    L1 = length or L0
    wb1 = wb or (w1 - w0)
    oh0 = L0 - (w1 - w0)
    r1 = w0 * (L1 - wb1) / oh0                                      # the overhangs keep their share of the total
    a, b = r1, r1 + wb1

    def m(x):
        if x <= w0:
            return x * a / w0
        if x <= w1:
            return a + (x - w0) * (b - a) / (w1 - w0)
        return b + (x - w1) * (L1 - b) / (L0 - w1)

    def r(x):
        return round(m(x), 1)
    for k in CURVES:
        if c.get(k):
            c[k] = [(r(x), v) for x, v in c[k]]
    for k in ("glass", "side_glass", "wheels", "open", "louvres", "rear_deck"):
        if c.get(k):
            c[k] = tuple(r(x) for x in c[k])
    for k in ("b_pillar", "hood_gap", "deck_gap", "engine_x", "vents_x"):
        if c.get(k):
            c[k] = r(c[k])
    c["doors"] = [r(x) for x in c["doors"]]
    for k in ("scoop", "cowl", "side_pipes", "intakes"):
        if c.get(k):
            c[k] = (r(c[k][0]), r(c[k][1])) + tuple(c[k][2:])
    for k in ("nacas", "air_boxes"):
        if c.get(k):
            c[k] = [(r(v[0]), r(v[1])) + tuple(v[2:]) for v in c[k]]
    for k in ("gills", "fuel"):
        if c.get(k):
            c[k] = (r(c[k][0]),) + tuple(c[k][1:])
    f = c["face"]
    if f.get("head_x"):
        f["head_x"] = (r(f["head_x"][0]), r(f["head_x"][1]))
    if f.get("head_xp"):
        f["head_xp"] = r(f["head_xp"])
    c["length"] = L1


def _b(z, out=3.5, wrap=20, cx=6, cy=4, bevel=1.5, lean=0, mat="Paint", **kw):
    d = dict(z=z, out=out, wrap=wrap, cx=cx, cy=cy, bevel=bevel, lean=abs(lean), mat=mat)      # the face's foot is set back by lean, so it looks down and holds a shadow
                                                                                            # (the top set back instead, it caught the sky and read as a pale panel stuck on)
    d.update(kw)
    return d


def _p(z, out=1.5, wrap=8, cx=3, cy=2, bevel=0.0, lean=0, mat="Paint"):
    return dict(z=z, out=out, wrap=wrap, cx=cx, cy=cy, bevel=bevel, lean=lean, mat=mat)


def gale(c):
    # 1969 Camaro (wheelbase 2.74 m [D]): the grille set deep under the hood's beak, a thin chrome bumper split round it, turn lamps in the valance
    # its own side: the body tucks under at the sill, is widest just above the middle, and a sharp shoulder ledge runs the length, kicking up into a hip over the rear wheel
    c["side"] = dict(pts=[(0.92, 0.0), (0.955, 0.16), (0.985, 0.38), (1.0, 0.62), (1.0, 0.80)], belt_y=0.925, hard=(3, 5, 6, 7),
                     rise=[(0, 0.10), (70, 0.10), (130, 0.0), (450, 0.0)])
    c["rim_share"] = 0.52                                               # 14-inch wheels on tall tyres
    c["lip"] = 2.0
    c["dlo"] = "Chrome"
    c["fascia"] = dict(heads=True, bumper=_b((35, 41), out=4.0, wrap=10, cx=4, cy=5, bevel=1.0, mat="Chrome", plate=False),
                       pieces=[_p((26, 35), out=0.3, wrap=4, bevel=0.0), _p((80, 86), out=3.0, wrap=8, cx=4, bevel=0.8)],
                       turns_body=((40, 31, 3.0, 12),))


def supercell(c):
    # 2005 Ford GT: a wide mouth low in the nose, brake ducts either side of it, the lamps on the fender tops
    c["step"] = 16                                                      # sections every 16 cm: the race build inside the phone's budget
    c["dlo"] = "Satin"
    c["fascia"] = dict(bumper=_b((20, 40), out=2.5, wrap=24, cx=12, cy=9, bevel=2.0, lean=4, plate=False, intake=(0, 30, 22, 36, 2), slots=((40, 52, 24, 32),)))


def gust(c):
    # 1987-93 Mustang GT hatch (wheelbase 2.55 m [D]): flush aero lamps beside a slot, a body-colour bumper with fog lamps and an air dam
    remap(c, wb=255)
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((34, 52), out=3.5, cx=6, cy=4, lean=2, plate=False, intake=(0, 34, 38, 44, 1), fogs=((50, 41, 3.0),)),
                       pieces=[_p((80, 83), out=1.2)])


def squall(c):
    # 1987 Grand National: square quad lamps either side of a grille of upright bars, a black bumper with slots
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((36, 50), out=4.0, cx=5, cy=3, bevel=1.2, mat="Satin", plate=False, intake=(0, 36, 39, 44, 0)),
                       pieces=[_p((84, 87), out=1.5)])


def downburst(c):
    # 1963 Sting Ray (wheelbase 2.49 m [D]): a long pointed nose, chrome blades at the corners
    remap(c, wb=249)
    c["dlo"] = "Chrome"


def derecho(c):
    # Cobra 427 (wheelbase 2.29 m [D], 3.96 m long): short and wide, the oval mouth
    remap(c, length=420, wb=229)


def hailstone(c):
    # Challenger SRT Hellcat: quad round lamps in a full-width grille, a deep lower fascia with a big intake and a splitter
    c["dlo"] = "Satin"
    c["face"]["lamp_seg"] = 10                                          # four round lamps: fewer sides keep the race build inside the phone's budget
    c["fascia"] = dict(heads=True, bumper=_b((30, 62), out=3.0, cx=6, cy=4, lean=3, lip="Satin", plate=False, intake=(0, 44, 36, 52, 1), slots=((48, 62, 38, 48),)),
                       pieces=[_p((90, 93), out=1.5)])


def thunderhead(c):
    # 1996 Viper GTS (wheelbase 2.44 m [D]): a very long hood over a wide low mouth, round fog lamps in the corners
    remap(c, wb=244)
    c["dlo"] = "Satin"
    c["fascia"] = dict(bumper=_b((27, 46), out=2.5, wrap=24, cx=12, cy=8, bevel=2.0, lean=4, plate=False, intake=(0, 28, 30, 42, 1), fogs=((44, 36, 3.0),)))


def grimsel(c):
    # Golf GTI Mk2: a black grille band with a big and a small round lamp each side, black wrap-round bumpers and air dam
    # its own side: a flat slab from sill to belt, barely tumbling in, one soft crease at the middle and a crisp belt
    c["side"] = dict(pts=[(0.975, 0.0), (0.985, 0.20), (0.99, 0.40), (0.995, 0.58), (0.99, 0.90)], belt_y=0.975, hard=(3, 7))
    c["wheel_r"], c["rim_share"], c["tire_w"] = 32.5, 0.55, 19              # 14-inch rims on tall 185/60 tyres: a small car's wheels, as big as the guide allows
    c["lip"] = 1.6
    c["dlo"] = "Satin"
    c["face"]["panel"] = (67, 81, 0.97)
    c["fascia"] = dict(heads=True, bumper=_b((40, 52), out=4.0, wrap=22, cx=3, cy=2, bevel=1.2, mat="Satin", plate_z=46),
                       pieces=[_p((30, 40), out=0.6, wrap=12, cx=4, cy=3, bevel=0.4, lean=1, mat="Satin"), _p((81, 84), out=1.4, wrap=6)])


def julier(c):
    # E30 M3: quad round lamps in a black panel, a body-colour bumper with an air dam and slots
    c["dlo"] = "Satin"
    c["face"]["lamp_seg"] = 8
    c["fascia"] = dict(heads=True, bumper=_b((30, 48), out=4.0, cx=5, cy=3, lean=3, plate=False, intake=(0, 28, 32, 39, 0)),
                       pieces=[_p((73, 76), out=1.5)])


def spluga(c):
    # Ur-quattro: rectangular lamps under glass beside a grille, a black bumper with a slot
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((30, 44), out=4.0, cx=4, cy=3, bevel=1.2, mat="Satin", plate=False, intake=(0, 30, 32, 38, 0)),
                       pieces=[_p((69, 72), out=1.3)])


def albula(c):
    # 190E 2.5-16 Evolution II: wide rectangular lamps, a small chrome-framed grille, a deep front spoiler with big intakes
    c["dlo"] = "Satin"
    # the bumper wraps back over the grey lower cladding and stands on it as a panel of its own (sunk into the body, its edge against the grey went ragged)
    c["fascia"] = dict(heads=True, bumper=_b((24, 52), out=4.0, cx=7, cy=5, lean=3, lip="Satin", plate=False, intake=(0, 30, 30, 40, 1), slots=((40, 56, 32, 40),), sink=False),
                       pieces=[_p((72, 75), out=1.3)])


def furka(c):
    # 964 Turbo (wheelbase 2.27 m, 4.25 m long [D]): lamps standing up in the fender tops, a bumper with long turn lamps and black intakes
    remap(c, length=430, wb=230)
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((24, 46), out=3.5, cx=10, cy=6, lean=3, plate=False, intake=(0, 26, 28, 34, 0), slots=((34, 50, 28, 34),),
                                             turns=((30, 40, 3.0, 20),)))


def gavia(c):
    # Countach (wheelbase 2.45 m, 4.14 m long [D]): a wedge nose with pop-up lamps, a black chin spoiler
    remap(c, length=420, wb=248)
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((20, 32), out=3.0, cx=10, cy=6, lean=2, mat="Satin", plate=False))


def iseran(c):
    # F40 (wheelbase 2.45 m, 4.36 m long [D]): a wide low mouth with a mesh, lamps behind clear covers in the corners, a black lip
    remap(c, length=440, wb=245)
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((20, 34), out=2.0, cx=10, cy=6, lean=2, lip="Satin", plate=False, intake=(0, 40, 22, 30, 3)))


def bernina(c):
    # McLaren F1 (wheelbase 2.72 m, 4.29 m long [D]): a small oval mouth in the middle, slim lamps in the corners
    remap(c, length=435, wb=272)
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((20, 40), out=2.5, cx=12, cy=8, lean=3, plate=False, intake=(0, 22, 26, 36, 1), slots=((34, 46, 26, 32),)))


def kestrel(c):
    # AE86 Trueno: pop-up lamps, a black bumper that wraps round with turn lamps in it
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((38, 50), out=4.0, wrap=22, cx=4, cy=3, bevel=1.2, mat="Satin", plate=False, intake=(0, 26, 40, 43, 0), turns=((44, 44, 3, 12),)))


def hobby(c):
    # NA Miata: pop-up lamps, an oval mouth in a smooth bumper, turn lamps in its corners
    c["fascia"] = dict(heads=True, bumper=_b((22, 44), out=3.0, cx=12, cy=8, lean=4, plate_z=32, intake=(0, 22, 28, 36, 0), turns=((38, 40, 2.5, 12),)))


def merlin(c):
    # Lancer Evolution VI: a huge lower intake, big fog lamps, the plate off to one side
    # a sloping rear window over a shorter boot, so it reads as a sedan and not a pickup
    c["top"] = [(0, 80), (3, 98), (30, 101), (72, 102), (84, 107), (118, 136), (132, 142), (246, 142), (298, 98), (360, 94), (430, 88), (440, 82), (445, 72)]
    c["glass"] = (84, 128, 246, 298)
    c["deck_gap"] = 80
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((26, 58), out=4.0, cx=6, cy=4, lean=2, lip="Satin", plate=False, intake=(0, 34, 34, 50, 1), fogs=((52, 40, 4.0),), fog_seg=6),
                       pieces=[_p((71, 74), out=1.3)])


def lanner(c):
    # Impreza 22B: round fog lamps in the bumper, a mouth under the plate, a lip
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((27, 50), out=4.0, cx=6, cy=4, lean=2, lip="Satin", plate=False, intake=(0, 30, 32, 42, 1), fogs=((50, 37, 4.0),)),
                       pieces=[_p((69, 72), out=1.3)])


def laggar(c):
    # RX-7 (FD): a low, pointed nose between front fenders that stand up as humps; bubble roof; a smooth bumper with a wide mouth
    c["top"] = [(0, 62), (3, 82), (20, 88), (60, 96), (104, 112), (150, 122), (180, 124), (220, 122), (272, 86), (340, 77), (395, 69), (418, 61), (430, 50)]
    c["belt"] = [(0, 78), (80, 82), (200, 80), (272, 79), (395, 67), (430, 52)]
    c["width"] = [(0, 0.86), (16, 0.93), (103, 0.95), (200, 0.90), (290, 0.92), (346, 0.95), (395, 0.91), (418, 0.84), (430, 0.72)]
    c["valley"] = [(0, 2.0), (90, 2.0), (110, 0), (270, 0), (286, 3.5), (360, 6.0), (410, 5.0), (430, 2.5)]
    c["bubble"] = 2.5
    c["dlo"] = "Satin"
    c["nose_lean"] = 6
    c["face"]["grille"] = (30, 34)
    c["face"]["head_z"] = 57
    c["fascia"] = dict(bumper=_b((22, 44), out=3.0, wrap=26, cx=13, cy=9, bevel=2.5, lean=7, lip="Satin", plate=False, intake_frame="Gap",
                                 intake=(0, 28, 27, 39, 1), slots=((40, 52, 28, 36),), fogs=((46, 32, 2.8),), turns=((30, 41, 2.0, 14),)))


def peregrine(c):
    # Skyline GT-R (R34): a big intake in the middle of the bumper, two more beside it, a lip
    # its own side: upright and square, the lower body set in under a sharp shoulder high up, the shoulder kicking up over the rear wheel
    c["side"] = dict(pts=[(0.94, 0.0), (0.955, 0.12), (0.955, 0.40), (1.0, 0.56), (1.0, 0.88)], belt_y=0.95, hard=(3, 4, 5, 6, 7),
                     rise=[(0, 0.05), (90, 0.05), (140, 0.0), (450, 0.0)])
    c["rim_share"] = 0.70                                               # 18-inch wheels on low tyres
    c["lip"] = 3.2
    # the coupe's rear window laid down over a short boot, as on the reference (it stood upright over a long deck and read as a pickup)
    c["top"] = [(0, 80), (3, 100), (30, 103), (80, 105), (92, 107), (148, 133), (160, 135), (236, 135), (286, 96), (360, 90), (436, 82), (444, 76), (450, 66)]
    c["glass"] = (92, 150, 236, 286)
    c["side_glass"] = (126, 276)
    c["deck_gap"] = 88
    c["step"] = 16                                                      # sections every 16 cm: the race build inside the phone's budget
    c["dlo"] = "Satin"
    c["face"].pop("park", None)                                         # the turn lamps go in the bumper's side openings' place: the race build's budget
    c["fascia"] = dict(heads=True, bumper=_b((26, 52), out=4.0, cx=6, cy=4, lean=2, plate=False, intake=(0, 32, 33, 46, 0),
                                             turns=((46, 40, 2.5, 12),)))


def barbary(c):
    # Supra (A80): lamp units in the corners, three round lamps under a clear cover each side, a wide mouth, round fog lamps low
    c["dlo"] = "Satin"
    c["fascia"] = dict(bumper=_b((24, 50), out=3.0, cx=12, cy=8, lean=4, plate=False, intake=(0, 30, 28, 40, 0), fogs=((50, 34, 3.2),)),
                       lamps=dict(z=(51, 59), y_in=0.48, out=1.5, wrap=11, cx=9, cy=5, pods=((0.6, 2.6), (0.72, 2.6), (0.84, 2.4))))


def gyrfalcon(c):
    # NSX (NA1): pop-up lamps, a low nose with turn lamps and a slot for the radiator
    c["dlo"] = "Satin"
    c["fascia"] = dict(heads=True, bumper=_b((20, 36), out=2.5, cx=12, cy=8, lean=3, plate=False, intake=(0, 32, 22, 30, 1), turns=((34, 33, 2.5, 14),)))


# EACH CAR'S OWN SIDE (Jay, 23 December: "Build their own sides"): its section from rocker to shoulder (share of the half width, height between the sill's foot and the
# belt), where the belt's edge stands, which of its creases are sharp, a line rising over the rear wheel, its arch lips and its rims' share of the wheel, after its reference.
SIDES = {
    "supercell": dict(pts=[(0.92, 0.0), (0.95, 0.15), (0.98, 0.38), (1.0, 0.60), (0.99, 0.82)], belt_y=0.94, hard=(3, 5, 7), rise=[(0, 0.08), (90, 0.08), (160, 0.0), (450, 0.0)], rim=0.66),
    "gust": dict(pts=[(0.97, 0.0), (0.98, 0.16), (0.985, 0.40), (0.995, 0.60), (0.99, 0.88)], belt_y=0.97, hard=(3, 5, 7), rim=0.60),
    "squall": dict(pts=[(0.96, 0.0), (0.975, 0.14), (0.99, 0.40), (1.0, 0.66), (0.995, 0.90)], belt_y=0.965, hard=(3, 5, 7), rim=0.60),
    "downburst": dict(pts=[(0.90, 0.0), (0.93, 0.15), (0.97, 0.35), (1.0, 0.55), (0.95, 0.85)], belt_y=0.92, hard=(5,), lip=1.8, rim=0.50),
    "derecho": dict(pts=[(0.90, 0.0), (0.94, 0.18), (0.98, 0.40), (1.0, 0.62), (0.97, 0.88)], belt_y=0.92, hard=(), lip=1.5, rim=0.55),
    "hailstone": dict(pts=[(0.95, 0.0), (0.97, 0.12), (0.985, 0.36), (1.0, 0.62), (1.0, 0.86)], belt_y=0.94, hard=(3, 5, 6, 7), rise=[(0, 0.05), (90, 0.05), (150, 0.0), (450, 0.0)], rim=0.72),
    "thunderhead": dict(pts=[(0.92, 0.0), (0.95, 0.16), (0.98, 0.38), (1.0, 0.58), (0.98, 0.84)], belt_y=0.93, hard=(3,), rim=0.66),
    "julier": dict(pts=[(0.96, 0.0), (0.975, 0.14), (0.985, 0.38), (0.99, 0.62), (1.0, 0.86)], belt_y=0.965, hard=(3, 6, 7), rim=0.60),
    "spluga": dict(pts=[(0.965, 0.0), (0.98, 0.14), (0.985, 0.42), (0.99, 0.66), (0.99, 0.90)], belt_y=0.97, hard=(3, 5, 7), rim=0.60),
    "albula": dict(pts=[(0.95, 0.0), (0.97, 0.20), (0.99, 0.42), (1.0, 0.60), (0.99, 0.86)], belt_y=0.955, hard=(3, 4, 7), rim=0.64),
    "furka": dict(pts=[(0.90, 0.0), (0.94, 0.16), (0.98, 0.38), (1.0, 0.58), (0.97, 0.86)], belt_y=0.93, hard=(), lip=1.6, rim=0.62),
    "gavia": dict(pts=[(0.93, 0.0), (0.96, 0.12), (0.99, 0.35), (1.0, 0.60), (0.97, 0.90)], belt_y=0.92, hard=(3, 4, 5, 6, 7), rim=0.60),
    "iseran": dict(pts=[(0.93, 0.0), (0.96, 0.12), (0.985, 0.36), (1.0, 0.62), (0.985, 0.88)], belt_y=0.93, hard=(3, 5, 7), rim=0.62),
    "bernina": dict(pts=[(0.91, 0.0), (0.95, 0.15), (0.985, 0.40), (1.0, 0.62), (0.98, 0.86)], belt_y=0.93, hard=(7,), rim=0.60),
    "kestrel": dict(pts=[(0.96, 0.0), (0.975, 0.15), (0.985, 0.42), (0.995, 0.62), (0.99, 0.88)], belt_y=0.97, hard=(3, 5, 7), rim=0.55),
    "hobby": dict(pts=[(0.92, 0.0), (0.95, 0.16), (0.98, 0.40), (1.0, 0.62), (0.97, 0.86)], belt_y=0.93, hard=(7,), rim=0.55),
    "merlin": dict(pts=[(0.95, 0.0), (0.97, 0.14), (0.985, 0.40), (0.995, 0.62), (1.0, 0.86)], belt_y=0.96, hard=(3, 6, 7), rim=0.64),
    "lanner": dict(pts=[(0.94, 0.0), (0.965, 0.14), (0.985, 0.40), (1.0, 0.60), (0.99, 0.86)], belt_y=0.95, hard=(3, 7), rim=0.62),
    "laggar": dict(pts=[(0.90, 0.0), (0.93, 0.16), (0.96, 0.40), (0.99, 0.60), (0.97, 0.82)], belt_y=0.92, hard=(), rim=0.62),
    "barbary": dict(pts=[(0.91, 0.0), (0.945, 0.15), (0.98, 0.38), (1.0, 0.60), (0.98, 0.84)], belt_y=0.93, hard=(7,), rim=0.64),
    "gyrfalcon": dict(pts=[(0.93, 0.0), (0.96, 0.12), (0.985, 0.36), (1.0, 0.58), (0.98, 0.85)], belt_y=0.93, hard=(3, 5, 7), rim=0.60),
}


def _sides(c):
    S = SIDES.get(c["id"])
    if not S:
        return
    S = dict(S)
    if "lip" in S:
        c["lip"] = S.pop("lip")
    if "rim" in S:
        c["rim_share"] = S.pop("rim")
    c["side"] = S


def _fit(f):
    """The bumper stands proud of the nose by its `out`: the body is drawn that much shorter (the front overhang gives it up), so the car's whole length,
    bumper included, stays the sheet's length and inside the sim's box."""
    def g(c):
        f(c)
        _sides(c)
        b = (c.get("fascia") or {}).get("bumper")
        if b:
            L0 = c.get("length", 450.0)
            remap(c, length=L0 - b.get("out", 3.5))
            c["length"] = L0 - b.get("out", 3.5)
            c["drawn_length"] = L0
    g.__name__ = f.__name__
    return g


REBUILD = {f.__name__: _fit(f) for f in (gale, supercell, gust, squall, downburst, derecho, hailstone, thunderhead, grimsel, julier, spluga, albula, furka, gavia, iseran,
                                   bernina, kestrel, hobby, merlin, lanner, laggar, peregrine, barbary, gyrfalcon)}
