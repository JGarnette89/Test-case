"""THE EUROPEAN CARS' SHEETS for hero_cars.py (Jay, 23 December 2026, on the American cars: "Look good ... we can move on"; the main chat: give each car its own lower body
and arches, unlike the American eight). Same keys as the American sheets in hero_cars.py, plus the lower-body ones its top describes (arch, flare, sill, rocker_y,
shoulder_y, shoulder_z, valley) and:
  strip, clad_to, clad_color   a rubbing strip along the side (band 4), cladding from the rocker up to a band (the planked sedan)
  bumper "black"               eighties black bumpers that wrap round the corners
  face: head_r a list (one radius per lamp), head_xp (round lamps set back on the fender tops), bezel, pod, park (slim parking lamps), pin (a coloured line on the grille)
  tail bar: louvres, mid; nacas, air_boxes, intakes; spoiler "wing" (on posts) or "bridge" (between the rear fenders), stock_wing_h, wing_chord, wing_mat, spoiler_mat
  mesh (cross-spoke wheels), hubcap_mat; drive (fwd, rwd, awd)
Each is drawn from a car "coveted by car guys" (Jay), never named or copied in the game: the names are invented, the shapes are the car's type and era, not its exact lines.
Sizes are cm on the sim's 4.5 m car [invented, for Jay], so a car shorter than 4.5 m in life is drawn a little longer, with its proportions kept.
"""
L = 450.0

EUROPE = {
    # GRIMSEL, from a 1984-91 Golf GTI. Recognized by: the upright two-box hatch with a thick C-pillar; twin round lamps each side, the outer one bigger, in a slim grille with
    # a red line along it; black bumpers that wrap round; a black rubbing strip along the side; a small spoiler at the roof's end. Front engine, front drive: a short hood.
    "grimsel": dict(
        id="grimsel", kind="hatch", layout="front", engine="small", drive="fwd", paint="#a8161d", wheel_color="#b3b6ba",
        top=[(0, 64), (2, 96), (16, 101), (30, 116), (48, 134), (64, 142), (84, 143), (200, 143), (262, 141), (316, 101), (380, 93), (440, 86), (447, 82), (450, 72)],
        belt=[(0, 92), (20, 95), (170, 95), (316, 93), (440, 86), (450, 80)],
        bottom=[(0, 30), (12, 19), (60, 16), (400, 16), (436, 20), (450, 28)],
        width=[(0, 0.93), (10, 0.975), (80, 0.985), (200, 0.975), (358, 0.985), (440, 0.965), (450, 0.93)],
        glass=(18, 62, 262, 316), side_glass=(98, 302), b_pillar=180, tumble=0.86, crown=2.5, waist=0.5, char=0.52, sill=0.2, strip="Satin", rocker="Satin",
        wheels=(80, 358), wheel_r=33, tire_w=21, rim_share=0.56, arch_gap=3.5, track=0.965, dish=2.0, spokes=8, spoke_w=0.18, lugs=4,
        doors=[178, 306], hood_gap=322, deck_gap=66,
        face=dict(grille=(70, 80), grille_w=0.36, head="round", head_z=75, head_r=(7.6, 5.6), head_y=(0.74, 0.49), bezel="Satin", bars=3, pin=True, lamp_seg=12),
        tail=dict(kind="blocks", z=82, h=13, y=(0.56, 0.93), frame="Satin"),
        bumper="black", bumper_z=(14, 25), mirror_shape="wedge", mirror_mat="Satin", mirror_r=3.0, handle_mat="Satin", fuel=(64, 84, 1),
        motor="i4", engine_x=388, engine_z=44, spoiler="lip", spoiler_mat="Satin", rear_deck=(58, 66), wing_h=6,
        exhausts=((-36, 3.0),), caliper="#2a2b2e",
    ),
    # JULIER, from a 1986-91 BMW E30 M3. Recognized by: the crisp three-box two-door with a big glasshouse; the nose leaning forward; four round lamps in a full-width
    # slatted grille; box flares round all four arches; a wing on the boot lid; cross-spoke wheels. Front engine, rear drive.
    "julier": dict(
        id="julier", kind="sedan", layout="front", engine="small", paint="#e4e1da", wheel_color="#c4c7cb",
        top=[(0, 74), (3, 94), (40, 97), (100, 98), (124, 100), (158, 132), (178, 137), (240, 137), (292, 97), (380, 92), (440, 86), (447, 80), (450, 70)],
        belt=[(0, 92), (60, 94), (200, 92), (292, 92), (440, 86), (450, 80)],
        bottom=[(0, 32), (14, 18), (60, 14), (400, 14), (436, 18), (450, 26)],
        width=[(0, 0.92), (12, 0.955), (104, 0.955), (200, 0.945), (370, 0.955), (440, 0.94), (450, 0.9)], flare={0: ("box", 3.6), 1: ("box", 3.6)},
        glass=(124, 162, 240, 292), side_glass=(136, 282), b_pillar=196, tumble=0.84, crown=2.5, waist=0.5, char=0.6, sill=0.18, shoulder_z=0.94,
        wheels=(104, 370), wheel_r=32, tire_w=24, rim_share=0.6, arch_gap=3.5, track=0.978, dish=2.5, spokes=10, spoke_w=0.07, mesh=True, lugs=4,
        doors=[198, 288], hood_gap=296, deck_gap=122,
        face=dict(grille=(59, 73), grille_w=0.40, head="round", head_z=66, head_r=(7.2, 7.2), head_y=(0.80, 0.58), bezel="Satin", bars=4, lamp_seg=12, panel=(57, 75, 0.95)),
        tail=dict(kind="blocks", z=84, h=12, y=(0.40, 0.94), louvres=2, frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(70, 86, 1),
        motor="i4", engine_x=386, engine_z=44, spoiler="wing", stock_wing_h=6, wing_chord=0.7, wing_plates=False, rear_deck=(12, 22),
        exhausts=((-38, 3.0), (-30, 3.0)), caliper="#2a2b2e",
    ),
    # SPLUGA, from a 1980-91 Audi Quattro. Recognized by: the square coupe with a long, sloping rear window; box flares standing out round flat-topped arches; flush
    # rectangular lamps beside a wide slatted grille; a black rubber lip on the boot; a full-width ribbed tail lamp bar. A turbocharged five set ahead of the front axle, four-wheel drive.
    "spluga": dict(
        id="spluga", kind="coupe", layout="front", engine="small", drive="awd", paint="#4b4e53", metallic=True, wheel_color="#aeb2b6", stock_ind="turbo",
        top=[(0, 72), (3, 92), (40, 95), (100, 97), (118, 100), (166, 130), (184, 136), (238, 136), (288, 96), (380, 91), (440, 86), (447, 80), (450, 70)],
        belt=[(0, 90), (60, 92), (200, 90), (288, 90), (440, 85), (450, 80)],
        bottom=[(0, 30), (14, 18), (60, 15), (400, 15), (436, 19), (450, 27)],
        width=[(0, 0.92), (12, 0.95), (88, 0.95), (200, 0.94), (346, 0.95), (440, 0.935), (450, 0.9)], flare={0: ("box", 4.4), 1: ("box", 4.4)}, arch="flat",
        glass=(118, 170, 238, 288), side_glass=(126, 280), b_pillar=192, tumble=0.85, crown=2.5, waist=0.5, char=0.56, sill=0.2, rocker="Satin",
        wheels=(88, 346), wheel_r=32, tire_w=24, rim_share=0.58, arch_gap=3.5, track=0.982, dish=2.0, spokes=8, spoke_w=0.26, lugs=5,
        doors=[194, 286], hood_gap=294, deck_gap=116,
        face=dict(grille=(60, 72), grille_w=0.34, head="rect", rects=[(0.40, 0.62, 61, 71), (0.64, 0.92, 61, 71)], bars=4),
        tail=dict(kind="bar", z=82, h=12, y=0.93, louvres=3, mid=14),
        bumper="split", mirror_shape="wedge", mirror_mat="Satin", mirror_r=3.0, handle_mat="Satin", fuel=(60, 84, 1),
        motor="i5", engine_x=398, engine_z=42, spoiler="lip", spoiler_mat="Satin", rear_deck=(4, 14),
        exhausts=((-40, 3.6),), caliper="#2a2b2e",
    ),
    # ALBULA, from a 1990 Mercedes 190E 2.5-16 Evolution II. Recognized by: the compact four-door sedan; round flares over all four wheels; grey cladding on the lower doors;
    # wide flush lamps and a low slatted grille; ribbed tail lamps; the tall wing on posts over the boot; flat-faced wheels. Front engine, rear drive.
    "albula": dict(
        id="albula", kind="sedan", layout="front", engine="small", paint="#232a36", metallic=True, wheel_color="#a9adb2",
        top=[(0, 76), (3, 96), (40, 99), (100, 100), (118, 102), (152, 131), (170, 136), (240, 136), (296, 98), (380, 93), (440, 87), (447, 80), (450, 70)],
        belt=[(0, 94), (60, 95), (200, 93), (296, 93), (440, 87), (450, 80)],
        bottom=[(0, 30), (14, 17), (60, 14), (400, 14), (436, 17), (450, 24)],
        width=[(0, 0.92), (12, 0.955), (100, 0.96), (200, 0.95), (371, 0.96), (440, 0.94), (450, 0.9)], flare={0: ("round", 3.0), 1: ("round", 3.0)},
        glass=(118, 156, 240, 296), side_glass=(124, 286), b_pillar=222, tumble=0.85, crown=2.5, waist=0.5, char=0.6, sill=0.2,
        rocker="Clad", clad_to=3, clad_color="#5b5f66",
        wheels=(100, 371), wheel_r=32, tire_w=26, rim_share=0.66, arch_gap=3.5, track=0.978, dish=1.5, spokes=12, spoke_w=0.06, hubcap=True, hubcap_mat="Alloy", lugs=0,
        doors=[146, 222, 290], hood_gap=300, deck_gap=116,
        face=dict(grille=(58, 74), grille_w=0.30, head="rect", rects=[(0.38, 0.92, 60, 72)], bars=2, vbars=(-0.5, 0, 0.5)),
        tail=dict(kind="blocks", z=84, h=14, y=(0.38, 0.95), louvres=4, frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(64, 88, 1),
        motor="i4", engine_x=388, engine_z=44, spoiler="wing", stock_wing_h=18, wing_chord=1.1, rear_deck=(4, 18),
        exhausts=((-38, 3.2), (-30, 3.2)), caliper="#2a2b2e",
    ),
    # FURKA, from an air-cooled Porsche 911 (the 1989-98 cars). Recognized by: the roof falling in one line to the tail; round lamps standing on the front fenders' tops,
    # the hood sunk between them; wide rear hips; a full-width tail lamp bar; the ducktail; a grille on the engine lid; five-spoke wheels. A flat six behind the rear axle.
    "furka": dict(
        id="furka", kind="sports", layout="rear", engine="small", paint="#b9bcc0", metallic=True, wheel_color="#b8bbbf",
        top=[(0, 62), (3, 80), (14, 86), (60, 95), (110, 106), (178, 124), (205, 128), (232, 124), (289, 90), (330, 82), (410, 78), (434, 77), (442, 72), (447, 64), (450, 56)],
        valley=[(0, 2.5), (100, 3.0), (160, 0), (290, 0), (310, 4.0), (420, 6.0), (440, 6.0), (450, 3)],
        belt=[(0, 74), (60, 80), (150, 84), (289, 84), (420, 74), (450, 62)],
        bottom=[(0, 26), (14, 15), (60, 13), (400, 13), (436, 16), (450, 24)],
        width=[(0, 0.88), (20, 0.93), (111, 0.94), (200, 0.89), (300, 0.92), (352, 0.95), (430, 0.91), (450, 0.80)], flare={0: ("round", 4.6), 1: ("round", 2.2)},
        glass=(110, 178, 232, 289), side_glass=(132, 282), b_pillar=170, tumble=0.80, crown=3.0, waist=0.5, char=0.55, sill=0.17, scallop=0.97,
        wheels=(111, 352), wheel_r=32, tire_w=26, rim_share=0.6, arch_gap=3.5, track=0.97, dish=2.5, spokes=5, spoke_w=0.34, lugs=5,
        doors=[166, 288], hood_gap=294, deck_gap=106,
        face=dict(grille=(30, 40), grille_w=0.40, head="round", head_xp=L - 1, head_z=64, head_r=7.6, head_y=(0.70,), bezel="Paint", pod=14, bars=2, park=(44, 0.56, 0.86)),
        tail=dict(kind="bar", z=70, h=8, y=0.92, mid=12),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, mirror_back=14, handle_mat="Satin", fuel=(320, 78, 1),
        motor="f6", engine_x=58, engine_z=30, vents_x=50, spoiler="ducktail", rear_deck=(2, 16), louvres=(28, 96),
        exhausts=((-30, 3.4), (30, 3.4)), caliper="#2a2b2e",
    ),
    # GAVIA, from a Lamborghini Countach (the 1978-88 cars). Recognized by: the wedge, nose to tail; the windscreen running on from the hood; arches with straight sides and a
    # flat top, with flares round them; a duct in each door; the air boxes standing over the rear fenders behind the side windows; pop-up lamps; the big wing; a V12 behind the cab.
    "gavia": dict(
        id="gavia", kind="supercar", layout="mid", engine="big", paint="#e7e3d6", wheel_color="#c5c8cc",
        top=[(0, 70), (3, 84), (40, 88), (100, 92), (140, 96), (160, 104), (190, 108), (212, 107), (300, 80), (380, 70), (430, 62), (445, 56), (450, 48)],
        valley=[(0, 2), (130, 2.5), (150, 0), (298, 0), (310, 1.5), (440, 2), (450, 1)],
        belt=[(0, 80), (140, 82), (300, 74), (380, 66), (440, 56), (450, 50)],
        bottom=[(0, 22), (14, 12), (60, 10), (400, 10), (436, 13), (450, 20)],
        width=[(0, 0.90), (16, 0.95), (77, 0.955), (170, 0.93), (260, 0.93), (343, 0.955), (420, 0.93), (450, 0.84)], flare={0: ("box", 3.6), 1: ("box", 2.4)}, arch="trap",
        glass=(140, 160, 212, 300), side_glass=(160, 292), b_pillar=232, tumble=0.70, crown=2.5, waist=0.5, char=0.5, sill=0.2, scallop=0.97,
        wheels=(77, 343), wheel_r=32, tire_w=30, rim_share=0.62, arch_gap=3.5, track=0.978, dish=1.2, spokes=5, spoke_w=0.42, lugs=5,
        doors=[200, 302], hood_gap=308, deck_gap=150,
        face=dict(grille=(30, 40), grille_w=0.5, head="popup", head_x=(L - 60, L - 28), head_y0=0.46, head_y1=0.86, head_z=60, bars=2, park=(46, 0.56, 0.90)),
        tail=dict(kind="blocks", z=66, h=12, y=(0.50, 0.90)), tail_cap="Satin",
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin",
        nacas=[(256, 296, 50, 10)], air_boxes=[(100, 150, 64, 13, 9, 7)], louvres=(40, 136),
        motor="v12", engine_x=112, engine_z=34, engine_stock="vents", vents_x=60, spoiler="wing", stock_wing_h=18, wing_chord=1.2, rear_deck=(6, 18),
        exhausts=((-24, 3.0), (-14, 3.0), (14, 3.0), (24, 3.0)), caliper="#3a3c40",
    ),
    # ISERAN, from a 1987 Ferrari F40. Recognized by: the low nose with slot lamps; the cab pushed forward; louvres over the engine; ducts in the doors and an intake in each
    # rear fender; the wing that runs between the rear fenders as one piece with them; four round tail lamps in a black tail; three exhausts in the middle. A twin-turbo V8.
    "iseran": dict(
        id="iseran", kind="supercar", layout="mid", engine="big", paint="#b5121b", wheel_color="#c2c5c9", stock_ind="turbo",
        top=[(0, 74), (3, 94), (20, 99), (60, 102), (120, 104), (176, 112), (214, 114), (236, 110), (308, 81), (380, 72), (430, 64), (445, 58), (450, 50)],
        valley=[(0, 3), (110, 3.5), (140, 0), (304, 0), (320, 2.5), (440, 3), (450, 2)],
        belt=[(0, 84), (120, 86), (200, 82), (304, 76), (380, 68), (440, 60), (450, 52)],
        bottom=[(0, 22), (14, 13), (60, 10), (400, 10), (436, 13), (450, 20)],
        width=[(0, 0.90), (16, 0.95), (99, 0.955), (180, 0.93), (270, 0.94), (352, 0.975), (430, 0.93), (450, 0.84)], flare={0: ("round", 3.4)},
        glass=(120, 190, 236, 308), side_glass=(200, 298), tumble=0.74, crown=2.5, waist=0.5, char=0.52, sill=0.18,
        wheels=(99, 352), wheel_r=33, tire_w=30, rim_share=0.66, arch_gap=3.5, track=0.975, dish=2.0, spokes=5, spoke_w=0.2, lugs=0,
        doors=[196, 302], hood_gap=314, deck_gap=192,
        face=dict(grille=(22, 34), grille_w=0.5, head="rect", rects=[(0.52, 0.62, 40, 47), (0.64, 0.90, 40, 47)], bars=3),
        tail=dict(kind="round", z=76, r=6.0, y=(0.56, 0.80)), tail_cap="Satin",
        bumper="split", mirror_shape="wedge", mirror_r=2.8, handle_mat="Satin",
        nacas=[(256, 294, 58, 9), (148, 190, 62, 11)], louvres=(124, 186),
        motor="v8", engine_x=128, engine_z=36, engine_stock="vents", vents_x=60, spoiler="bridge", stock_wing_h=9, wing_chord=1.0, rear_deck=(4, 20),
        exhausts=((-9, 3.4), (0, 3.4), (9, 3.4)), caliper="#c8241f",
    ),
    # BERNINA, from a 1992 McLaren F1. Recognized by: a smooth, rounded cab set forward under a big curved windscreen; the snorkel on the roof; intakes behind the long doors;
    # small slim lamps at the nose's corners; a slim tail in a black panel with one exhaust in the middle. A V12 behind the cab, rear drive.
    "bernina": dict(
        id="bernina", kind="supercar", layout="mid", engine="big", paint="#c8661c", metallic=True, wheel_color="#9fa4aa",
        top=[(0, 70), (3, 86), (30, 90), (90, 96), (150, 104), (186, 112), (214, 114), (250, 111), (330, 80), (400, 70), (436, 62), (446, 56), (450, 48)],
        valley=[(0, 2), (140, 2.5), (160, 0), (326, 0), (340, 2), (440, 2.5), (450, 1.5)],
        belt=[(0, 80), (120, 84), (200, 82), (330, 76), (400, 66), (440, 58), (450, 50)],
        bottom=[(0, 22), (14, 13), (60, 10), (400, 10), (436, 13), (450, 20)],
        width=[(0, 0.88), (16, 0.94), (93, 0.97), (190, 0.95), (300, 0.955), (378, 0.975), (430, 0.93), (450, 0.84)],
        glass=(156, 186, 250, 330), side_glass=(206, 322), tumble=0.72, crown=3.0, waist=0.5, char=0.5, sill=0.16,
        wheels=(93, 378), wheel_r=33, tire_w=28, rim_share=0.66, arch_gap=3.5, track=0.96, dish=2.5, spokes=6, spoke_w=0.13, lugs=0,
        doors=[202, 332], hood_gap=338, deck_gap=188,
        face=dict(grille=(28, 42), grille_w=0.34, head="rect", rects=[(0.60, 0.88, 45, 51)], bars=2),
        tail=dict(kind="blocks", z=68, h=7, y=(0.56, 0.88)), tail_cap="Satin",
        bumper="split", mirror_shape="wedge", mirror_r=2.6, mirror_back=12, handle_mat="Satin",
        air_boxes=[(186, 236, 0, 8, 4.5, 3.5)], intakes=(152, 196, 50, 68), intake_flush=True, louvres=(40, 150),
        motor="v12", engine_x=140, engine_z=34, engine_stock="vents", vents_x=70, spoiler="lip", rear_deck=(4, 14),
        exhausts=((0, 5.2),), caliper="#3a3c40",
    ),
}
