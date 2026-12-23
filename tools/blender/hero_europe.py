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
    # GRIMSEL, from a 1984-91 Golf GTI. Recognized by: the short, upright two-box hatch with a thick C-pillar; twin round lamps each side, the outer one bigger, in a slim
    # grille with a red line along it; black bumpers that wrap round; a black rubbing strip along the side; a small spoiler at the roof's end. Front engine, front drive: a short
    # hood. Drawn 4.15 m long, centred in the sim's 4.5 m (the main chat, 23 December: at 4.5 m it read as a wagon).
    "grimsel": dict(
        id="grimsel", kind="hatch", layout="front", engine="small", drive="fwd", paint="#a8161d", wheel_color="#b3b6ba", length=415,
        top=[(0, 64), (2, 96), (14, 101), (30, 118), (50, 132), (66, 138), (84, 140), (190, 143), (240, 141), (290, 101), (350, 93), (406, 86), (412, 82), (415, 72)],
        belt=[(0, 92), (20, 95), (160, 95), (290, 93), (406, 86), (415, 80)],
        bottom=[(0, 30), (12, 19), (60, 16), (370, 16), (402, 20), (415, 28)],
        width=[(0, 0.93), (10, 0.975), (71, 0.985), (190, 0.975), (328, 0.985), (406, 0.965), (415, 0.93)],
        glass=(16, 66, 240, 290), side_glass=(110, 278), b_pillar=165, tumble=0.86, crown=2.5, waist=0.5, char=0.52, sill=0.2, strip="Satin", rocker="Satin",
        wheels=(71, 328), wheel_r=33, tire_w=21, rim_share=0.56, arch_gap=3.5, track=0.965, dish=2.0, spokes=8, spoke_w=0.18, lugs=4,
        doors=[164, 282], hood_gap=296, deck_gap=70,
        face=dict(grille=(70, 80), grille_w=0.36, head="round", head_z=75, head_r=(7.6, 5.6), head_y=(0.74, 0.49), bezel="Satin", bars=3, pin=True, lamp_seg=12),
        tail=dict(kind="blocks", z=82, h=13, y=(0.56, 0.93), frame="Satin"),
        bumper="black", bumper_z=(14, 25), mirror_shape="wedge", mirror_mat="Satin", mirror_r=3.0, handle_mat="Satin", fuel=(60, 84, 1),
        motor="i4", engine_x=360, engine_z=44, spoiler="lip", spoiler_mat="Satin", rear_deck=(62, 70), wing_h=6,
        exhausts=((-36, 3.0),), caliper="#2a2b2e",
    ),
    # JULIER, from a 1986-91 BMW E30 M3. Recognized by: low and wide on its box flares; a flat roof over a big, thin-pillared glasshouse and a low beltline; the nose leaning
    # forward, four round lamps in a dark full-width band; a short boot with a wing on it; cross-spoke wheels. Front engine, rear drive. Drawn 4.38 m long.
    "julier": dict(
        id="julier", kind="sedan", layout="front", engine="small", paint="#e4e1da", wheel_color="#c4c7cb", length=438,
        top=[(0, 72), (3, 92), (30, 95), (74, 96), (86, 98), (114, 126), (130, 133), (234, 133), (290, 95), (360, 90), (424, 87), (432, 83), (438, 74)],
        belt=[(0, 89), (60, 90), (200, 89), (282, 89), (424, 86), (438, 80)],
        bottom=[(0, 30), (14, 17), (60, 13.5), (400, 13.5), (426, 16), (438, 22)],
        width=[(0, 0.92), (12, 0.95), (97, 0.95), (200, 0.94), (359, 0.95), (428, 0.94), (438, 0.9)], flare={0: ("box", 4.6), 1: ("box", 4.6)},
        glass=(86, 126, 234, 290), side_glass=(100, 282), b_pillar=180, tumble=0.9, crown=1.5, waist=0.5, char=0.62, sill=0.2, shoulder_z=0.94, nose_lean=6,
        wheels=(97, 359), wheel_r=32, tire_w=24, rim_share=0.6, arch_gap=3.5, track=0.985, dish=2.5, spokes=9, spoke_w=0.07, mesh=True, lugs=4,
        doors=[182, 286], hood_gap=296, deck_gap=84,
        face=dict(grille=(58, 72), grille_w=0.40, head="round", head_z=65, head_r=(7.0, 7.0), head_y=(0.80, 0.58), bezel="Satin", bars=4, lamp_seg=10, panel=(56, 73, 0.95)),
        tail=dict(kind="blocks", z=82, h=12, y=(0.40, 0.94), louvres=2, frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(70, 84, 1),
        motor="i4", engine_x=372, engine_z=44, spoiler="wing", stock_wing_h=6, wing_chord=0.7, wing_plates=False, wing_post_y=0.55, rear_deck=(10, 20),
        exhausts=((-38, 3.0), (-30, 3.0)), caliper="#2a2b2e",
    ),
    # SPLUGA, from a 1980-91 Audi Quattro. Recognized by: standing tall on its wheels, a rally car's ride; slab sides with a crease high up and big box flares round
    # flat-topped arches; a long hood sloping down to a low nose that sits well ahead of the front wheels; an upright windscreen and a long rear window over a stubby boot;
    # flush rectangular lamps; a full-width ribbed tail lamp bar. A turbocharged five ahead of the front axle, four-wheel drive. Drawn 4.44 m long.
    "spluga": dict(
        id="spluga", kind="coupe", layout="front", engine="small", drive="awd", paint="#4b4e53", metallic=True, wheel_color="#aeb2b6", stock_ind="turbo", length=444,
        top=[(0, 72), (3, 93), (30, 96), (80, 97), (108, 100), (160, 126), (180, 133), (232, 134), (276, 98), (340, 92), (420, 84), (436, 80), (444, 70)],
        belt=[(0, 92), (60, 93), (200, 92), (276, 92), (420, 84), (444, 78)],
        bottom=[(0, 32), (14, 20), (60, 16), (400, 16), (430, 20), (444, 28)],
        width=[(0, 0.92), (12, 0.945), (78, 0.945), (200, 0.94), (336, 0.945), (430, 0.93), (444, 0.9)], flare={0: ("box", 5.0), 1: ("box", 5.0)}, arch="flat",
        glass=(108, 166, 232, 276), side_glass=(118, 268), b_pillar=186, tumble=0.8, crown=2.0, waist=0.5, char=0.7, sill=0.24, shoulder_z=0.96, rocker="Satin",
        wheels=(78, 336), wheel_r=32, tire_w=24, rim_share=0.58, arch_gap=3.5, track=0.983, dish=2.0, spokes=8, spoke_w=0.26, lugs=5,
        doors=[188, 272], hood_gap=282, deck_gap=106,
        face=dict(grille=(57, 67), grille_w=0.34, head="rect", rects=[(0.40, 0.62, 57, 67), (0.64, 0.92, 57, 67)], bars=4),
        tail=dict(kind="bar", z=82, h=12, y=0.93, louvres=3, mid=14),
        bumper="split", mirror_shape="wedge", mirror_mat="Satin", mirror_r=3.0, handle_mat="Satin", fuel=(60, 84, 1),
        motor="i5", engine_x=398, engine_z=42, spoiler="lip", spoiler_mat="Satin", rear_deck=(4, 14),
        exhausts=((-40, 3.6),), caliper="#2a2b2e",
    ),
    # ALBULA, from a 1990 Mercedes 190E 2.5-16 Evolution II. Recognized by: a compact four-door with a tall, upright glasshouse and a high boot; short overhangs; round flares
    # over all four wheels; grey cladding on the lower doors; wide flush lamps and a low slatted grille; ribbed tail lamps; the tall wing on fins over the boot; flat-faced
    # wheels. Front engine, rear drive. Drawn 4.45 m long.
    "albula": dict(
        id="albula", kind="sedan", layout="front", engine="small", paint="#232a36", metallic=True, wheel_color="#a9adb2", length=445,
        top=[(0, 80), (3, 100), (40, 103), (86, 104), (100, 108), (128, 136), (142, 138), (242, 138), (294, 99), (360, 95), (430, 88), (439, 82), (445, 72)],
        belt=[(0, 96), (60, 96), (200, 93), (290, 93), (430, 88), (445, 82)],
        bottom=[(0, 32), (14, 17), (60, 13), (400, 13), (432, 16), (445, 24)],
        width=[(0, 0.92), (12, 0.955), (101, 0.96), (200, 0.95), (372, 0.96), (434, 0.94), (445, 0.9)], flare={0: ("round", 3.0), 1: ("round", 3.0)},
        glass=(100, 134, 242, 294), side_glass=(108, 286), b_pillar=212, stock_lip=True, tumble=0.9, crown=2.0, waist=0.5, char=0.6, sill=0.2,
        rocker="Clad", clad_to=3, clad_color="#5b5f66",
        wheels=(101, 372), wheel_r=32, tire_w=26, rim_share=0.66, arch_gap=3.5, track=0.978, dish=1.5, spokes=12, spoke_w=0.06, hubcap=True, hubcap_mat="Alloy", lugs=0,
        doors=[132, 212, 290], hood_gap=300, deck_gap=98,
        face=dict(grille=(56, 72), grille_w=0.26, head="rect", rects=[(0.34, 0.92, 58, 70)], bars=2, vbars=(-0.5, 0, 0.5), grille_frame="Chrome"),
        tail=dict(kind="blocks", z=86, h=14, y=(0.38, 0.95), louvres=4, frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(64, 88, 1),
        motor="i4", engine_x=386, engine_z=44, spoiler="wing", stock_wing_h=18, wing_chord=1.1, wing_post_y=0.55, rear_deck=(4, 18),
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
