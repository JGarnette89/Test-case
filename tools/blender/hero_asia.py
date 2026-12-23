"""THE ASIAN CARS' SHEETS for hero_cars.py (Jay, 23 December 2026: "Start Asia", after the refined European cars). Same keys as the American and European sheets (see
hero_europe.py's top), plus roof_mat (a roof in black, the glass-canopy look) and stock_lip (a black lip under the nose from the factory).

Asia's character, against America's muscle and Europe's boxes: lighter, lower bodies with longer cabins and slimmer pillars (the main chat, 23 December: the European eighties
cars' small cabins on deep bodies read like pickups), more tumblehome, crisp lines; pop-up lamps on the eighties and nineties sports cars, gold wheels on the rally coupe.
No two share a silhouette: a wedge liftback, a roadster, a tall rally sedan, a blistered coupe, a bubble-roofed low coupe, a square coupe with four round tail lamps, a long-nosed
coupe with a hoop wing, a cab-forward mid-engine car with a black canopy.
Each is drawn from a car "coveted by car guys" (Jay), never named or copied in the game: the names are invented, the shapes are the car's type and era, not its exact lines.
Sizes are cm along each car's own drawn length [invented, for Jay].
"""

ASIA = {
    # KESTREL, from a 1983-87 Toyota AE86 Trueno liftback. Recognized by: a light wedge with pop-up lamps; a long sloping liftback glass to a short tail; the black lower
    # body under a crisp waist line (the two-tone); wide tail lamps across the back. A small four in front, rear drive. Drawn 4.2 m long.
    "kestrel": dict(
        id="kestrel", kind="coupe", layout="front", engine="small", paint="#ece9e2", wheel_color="#a7abb0", length=420,
        top=[(0, 66), (3, 88), (16, 92), (36, 100), (80, 118), (112, 129), (132, 133), (210, 133), (232, 130), (276, 90), (340, 85), (406, 79), (416, 73), (420, 64)],
        belt=[(0, 86), (40, 88), (200, 86), (276, 86), (406, 80), (420, 72)],
        bottom=[(0, 28), (12, 18), (60, 14), (380, 14), (408, 18), (420, 26)],
        width=[(0, 0.90), (10, 0.94), (92, 0.95), (200, 0.94), (332, 0.95), (408, 0.93), (420, 0.88)],
        glass=(30, 128, 232, 276), side_glass=(64, 270), b_pillar=170, tumble=0.8, crown=2.5, waist=0.5, char=0.56, sill=0.2,
        rocker="Clad", clad_to=4, clad_color="#1f2023",
        wheels=(92, 332), wheel_r=30, tire_w=20, rim_share=0.58, arch_gap=3.5, track=0.935, dish=2.0, spokes=8, spoke_w=0.14, lugs=4,
        doors=[166, 282], hood_gap=288, deck_gap=132,
        face=dict(grille=(40, 48), grille_w=0.5, head="popup", head_x=(360, 390), head_y0=0.46, head_y1=0.84, head_z=70, bars=2, park=(56, 0.6, 0.93)),
        tail=dict(kind="blocks", z=80, h=10, y=(0.34, 0.94), frame="Satin"),
        bumper="black", bumper_z=(14, 24), mirror_shape="wedge", mirror_mat="Satin", mirror_r=2.8, handle_mat="Satin", fuel=(64, 80, 1),
        motor="i4", engine_x=365, engine_z=44, spoiler="lip", spoiler_mat="Satin", rear_deck=(28, 36), wing_h=6,
        exhausts=((-34, 3.0),), caliper="#2a2b2e",
    ),
    # HOBBY, from a 1989-97 Mazda MX-5 (the first one). Recognized by: a small, soft roadster, open behind a low windscreen; pop-up lamps over an oval mouth; round hips over
    # both wheels; a slim tail with wide lamps; seven-spoke wheels. A four in front, rear drive. Drawn 4.0 m long.
    "hobby": dict(
        id="hobby", kind="roadster", layout="front", engine="small", paint="#1f4f8f", wheel_color="#b3b6ba", length=400,
        top=[(0, 64), (3, 80), (30, 84), (100, 86), (150, 84), (236, 84), (300, 82), (370, 78), (392, 72), (400, 62)],
        belt=[(0, 74), (100, 82), (200, 80), (320, 80), (400, 62)],
        bottom=[(0, 24), (12, 15), (60, 12), (360, 12), (390, 15), (400, 22)],
        width=[(0, 0.86), (20, 0.92), (91, 0.94), (180, 0.92), (260, 0.92), (320, 0.94), (388, 0.9), (400, 0.8)], flare={0: ("round", 2.0), 1: ("round", 1.6)},
        glass=(150, 150, 236, 236), side_glass=(0, 0), tumble=0.8, crown=3.0, waist=0.5, char=0.55, open=(150, 236), screen_h=34,
        wheels=(91, 320), wheel_r=29, tire_w=20, rim_share=0.6, arch_gap=3.5, track=0.955, dish=1.5, spokes=7, spoke_w=0.22, lugs=4,
        doors=[158, 242], hood_gap=250, deck_gap=120,
        face=dict(grille=(30, 42), grille_w=0.40, head="popup", head_x=(344, 370), head_y0=0.44, head_y1=0.80, head_z=62, bars=1, park=(44, 0.62, 0.9)),
        tail=dict(kind="blocks", z=68, h=9, y=(0.50, 0.92), frame="Satin"),
        bumper="split", mirror_mat="Paint", mirror_r=3.0, mirror_back=-4, handle_mat="Satin",
        motor="i4", engine_x=350, engine_z=38, spoiler=None, rear_deck=(2, 14),
        exhausts=((-30, 2.8),), caliper="#2a2b2e",
    ),
    # MERLIN, from a 1999 Mitsubishi Lancer Evolution VI. Recognized by: a tall four-door rally sedan with a long glasshouse; a big mouth in the front bumper under slanted
    # lamps; vents in the hood; bulged fenders; a two-tier wing with end plates on the boot. A turbocharged four, four-wheel drive. Drawn 4.45 m long.
    "merlin": dict(
        id="merlin", kind="rally_sedan", layout="front", engine="small", drive="awd", paint="#d8d9d6", wheel_color="#c8cacd", stock_ind="turbo", length=445,
        top=[(0, 80), (3, 98), (30, 101), (80, 102), (92, 108), (112, 138), (128, 142), (246, 142), (298, 98), (360, 94), (430, 88), (440, 82), (445, 72)],
        belt=[(0, 96), (60, 96), (200, 94), (298, 94), (430, 89), (445, 82)],
        bottom=[(0, 32), (14, 19), (60, 15), (400, 15), (430, 19), (445, 26)],
        width=[(0, 0.92), (12, 0.95), (102, 0.955), (200, 0.95), (358, 0.955), (432, 0.94), (445, 0.9)], flare={0: ("box", 2.4), 1: ("box", 2.4)},
        glass=(92, 124, 246, 298), side_glass=(102, 288), b_pillar=214, tumble=0.84, crown=2.0, waist=0.5, char=0.58, sill=0.2, rocker="Satin",
        wheels=(102, 358), wheel_r=33, tire_w=24, rim_share=0.64, arch_gap=3.5, track=0.978, dish=2.0, spokes=10, spoke_w=0.12, lugs=5,
        doors=[134, 214, 292], hood_gap=302, deck_gap=90,
        face=dict(grille=(36, 56), grille_w=0.62, head="rect", rects=[(0.42, 0.90, 62, 70)], bars=3, park=(40, 0.7, 0.92)),
        tail=dict(kind="blocks", z=86, h=12, y=(0.50, 0.94), frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(66, 88, 1),
        motor="i4", engine_x=388, engine_z=44, engine_stock="vents", spoiler="wing", stock_wing_h=12, wing_chord=1.0, rear_deck=(6, 18),
        exhausts=((-36, 4.0),), caliper="#c8241f",
    ),
    # LANNER, from a 1998 Subaru Impreza 22B. Recognized by: a two-door coupe on big round blistered fenders over all four wheels; a forward-facing scoop on the hood; a
    # tall wing on posts; gold wheels; a deep blue. A turbocharged flat four, four-wheel drive. Drawn 4.4 m long.
    "lanner": dict(
        id="lanner", kind="coupe", layout="front", engine="small", drive="awd", paint="#1b2f6e", metallic=True, wheel_color="#b99a4e", stock_ind="turbo", length=440,
        top=[(0, 76), (3, 96), (30, 99), (70, 100), (84, 104), (130, 128), (160, 134), (236, 134), (290, 96), (350, 92), (426, 86), (434, 80), (440, 70)],
        belt=[(0, 92), (60, 92), (200, 90), (290, 90), (426, 86), (440, 80)],
        bottom=[(0, 32), (14, 19), (60, 15), (400, 15), (428, 19), (440, 27)],
        width=[(0, 0.9), (12, 0.94), (93, 0.94), (200, 0.93), (350, 0.94), (430, 0.92), (440, 0.88)], flare={0: ("round", 5.2), 1: ("round", 5.2)},
        glass=(84, 158, 236, 290), side_glass=(130, 280), b_pillar=192, tumble=0.84, crown=2.5, waist=0.5, char=0.56, sill=0.2,
        wheels=(93, 350), wheel_r=33, tire_w=25, rim_share=0.62, arch_gap=3.5, track=0.981, dish=2.0, spokes=6, spoke_w=0.16, lugs=5,
        doors=[194, 284], hood_gap=296, deck_gap=82,
        face=dict(grille=(54, 64), grille_w=0.28, head="rect", rects=[(0.44, 0.90, 62, 70)], bars=2, park=(42, 0.62, 0.9)),
        tail=dict(kind="blocks", z=84, h=10, y=(0.50, 0.94), frame="Satin"),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(66, 86, 1),
        motor="f4", engine_x=380, engine_z=36, engine_stock="cowl", cowl=(330, 380, 4.5), cowl_front=True, cowl_w=16,
        spoiler="wing", stock_wing_h=16, wing_chord=1.0, rear_deck=(6, 18),
        exhausts=((-40, 4.0),), caliper="#c8b02a",
    ),
    # LAGGAR, from a 1992-2002 Mazda RX-7 (FD). Recognized by: low and smooth, round hips over both wheels, the fenders standing above the hood; a double-bubble roof over a
    # long rear glass; pop-up lamps over an oval mouth; round tail lamps; a hoop wing. A twin-turbo rotary set behind the front axle, rear drive. Drawn 4.3 m long.
    "laggar": dict(
        id="laggar", kind="sports", layout="front", engine="small", paint="#b31a1f", wheel_color="#b9bcc0", stock_ind="turbo", length=430,
        top=[(0, 62), (3, 82), (20, 88), (60, 96), (104, 112), (150, 122), (180, 124), (220, 122), (272, 88), (340, 80), (410, 72), (424, 64), (430, 56)],
        valley=[(0, 1.5), (90, 1.5), (110, 0), (270, 0), (286, 2.5), (410, 3.0), (430, 2.0)],
        belt=[(0, 78), (80, 82), (200, 80), (272, 80), (410, 70), (430, 58)],
        bottom=[(0, 24), (14, 14), (60, 12), (380, 12), (414, 15), (430, 22)],
        width=[(0, 0.86), (16, 0.93), (103, 0.95), (200, 0.90), (290, 0.92), (346, 0.95), (414, 0.9), (430, 0.8)], flare={0: ("round", 3.5), 1: ("round", 3.5)},
        glass=(80, 160, 222, 272), side_glass=(150, 262), tumble=0.72, crown=4.0, waist=0.5, char=0.5, sill=0.16, bubble=1.5,
        wheels=(103, 346), wheel_r=32, tire_w=25, rim_share=0.64, arch_gap=3.5, track=0.972, dish=2.0, spokes=5, spoke_w=0.18, lugs=5,
        doors=[160, 266], hood_gap=278, deck_gap=162,
        face=dict(grille=(22, 36), grille_w=0.50, head="popup", head_x=(368, 394), head_y0=0.46, head_y1=0.84, head_z=62, bars=2, park=(40, 0.56, 0.9)),
        tail=dict(kind="round", z=72, r=5.5, y=(0.62, 0.82)),
        bumper="split", mirror_shape="wedge", mirror_r=2.8, handle_mat="Satin", fuel=(70, 76, 1),
        motor="r2", engine_x=320, engine_z=32, spoiler="bridge", stock_wing_h=7, wing_chord=0.8, rear_deck=(4, 18),
        exhausts=((-12, 3.6), (12, 3.6)), caliper="#3a3c40",
    ),
    # PEREGRINE, from a 1999-2002 Nissan Skyline GT-R (R34). Recognized by: a square, aggressive coupe with a long cabin; flat-topped arches with box flares; slanted lamps
    # and a big bumper mouth; four round tail lamps; a wing on posts; six-spoke wheels. A twin-turbo straight six, four-wheel drive. Drawn 4.5 m long.
    "peregrine": dict(
        id="peregrine", kind="coupe", layout="front", engine="small", drive="awd", paint="#2d5bb8", metallic=True, wheel_color="#5a5d62", stock_ind="turbo",
        top=[(0, 80), (3, 100), (30, 103), (96, 104), (110, 108), (140, 132), (156, 135), (236, 135), (286, 96), (360, 90), (436, 82), (444, 76), (450, 66)],
        belt=[(0, 94), (60, 94), (200, 89), (286, 89), (436, 82), (450, 76)],
        bottom=[(0, 31), (14, 18), (60, 14), (410, 14), (438, 18), (450, 26)],
        width=[(0, 0.92), (12, 0.95), (100, 0.955), (200, 0.945), (361, 0.955), (438, 0.94), (450, 0.9)], flare={0: ("box", 3.0), 1: ("box", 3.0)}, arch="flat",
        glass=(110, 146, 236, 286), side_glass=(118, 276), b_pillar=188, tumble=0.82, crown=2.0, waist=0.5, char=0.6, sill=0.2, shoulder_z=0.92, stock_lip=True,
        wheels=(100, 361), wheel_r=33, tire_w=26, rim_share=0.64, arch_gap=3.5, track=0.972, dish=2.0, spokes=6, spoke_w=0.2, lugs=5,
        doors=[190, 280], hood_gap=290, deck_gap=106,
        face=dict(grille=(50, 60), grille_w=0.30, head="rect", rects=[(0.46, 0.92, 58, 66)], bars=2, park=(34, 0.3, 0.86)),
        tail=dict(kind="round", z=84, r=6.5, y=(0.56, 0.80)),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(66, 86, 1),
        motor="i6", engine_x=380, engine_z=40, spoiler="wing", stock_wing_h=10, wing_chord=0.9, rear_deck=(6, 18),
        exhausts=((-38, 4.4),), caliper="#c8b02a",
    ),
    # BARBARY, from a 1993-2002 Toyota Supra (the fourth one). Recognized by: a long nose and a short, rounded cabin set back; round hips; low lamps swept into the nose's
    # corners; two big round tail lamps each side; the tall hoop wing over the boot. A twin-turbo straight six, rear drive. Drawn 4.5 m long.
    "barbary": dict(
        id="barbary", kind="sports", layout="front", engine="small", paint="#c4421c", wheel_color="#c2c5c9", stock_ind="turbo",
        top=[(0, 72), (3, 92), (20, 96), (60, 100), (110, 110), (150, 124), (184, 127), (222, 124), (276, 90), (350, 82), (430, 72), (444, 64), (450, 56)],
        valley=[(0, 0), (270, 0), (286, 2.0), (430, 2.5), (450, 1.5)],
        belt=[(0, 86), (80, 88), (200, 84), (276, 82), (430, 70), (450, 60)],
        bottom=[(0, 26), (14, 15), (60, 12), (410, 12), (438, 16), (450, 24)],
        width=[(0, 0.88), (16, 0.94), (96, 0.96), (200, 0.92), (300, 0.93), (350, 0.955), (436, 0.9), (450, 0.8)], flare={0: ("round", 3.2), 1: ("round", 2.5)},
        glass=(110, 160, 222, 276), side_glass=(150, 266), tumble=0.74, crown=3.5, waist=0.5, char=0.52, sill=0.17,
        wheels=(96, 350), wheel_r=33, tire_w=26, rim_share=0.66, arch_gap=3.5, track=0.979, dish=2.0, spokes=5, spoke_w=0.12, lugs=5,
        doors=[156, 270], hood_gap=280, deck_gap=108,
        face=dict(grille=(26, 40), grille_w=0.46, head="rect", rects=[(0.50, 0.66, 54, 60), (0.68, 0.90, 54, 60)], bars=2, park=(34, 0.62, 0.9)),
        tail=dict(kind="round", z=80, r=7.0, y=(0.60, 0.82)),
        bumper="split", mirror_shape="wedge", mirror_r=3.0, handle_mat="Satin", fuel=(70, 82, 1),
        motor="i6", engine_x=380, engine_z=36, spoiler="bridge", stock_wing_h=16, wing_chord=0.9, rear_deck=(4, 18),
        exhausts=((-36, 4.2),), caliper="#c8241f",
    ),
    # GYRFALCON, from a 1990-2005 Honda NSX. Recognized by: a cab set far forward under a black roof, so the glass reads as one canopy; a long, flat tail with the lamps in
    # one bar across it and the spoiler running between the rear fenders above it; pop-up lamps; intakes behind the doors. A V6 behind the cab, rear drive. Drawn 4.4 m long.
    "gyrfalcon": dict(
        id="gyrfalcon", kind="supercar", layout="mid", engine="small", paint="#a8a9ab", metallic=True, wheel_color="#c2c5c9", length=440,
        top=[(0, 76), (3, 92), (20, 96), (80, 98), (150, 104), (176, 112), (200, 116), (238, 114), (294, 82), (360, 74), (420, 66), (434, 60), (440, 50)],
        valley=[(0, 2.0), (140, 2.0), (156, 0), (292, 0), (308, 2.0), (420, 2.0), (440, 1.0)],
        belt=[(0, 86), (150, 88), (200, 84), (294, 78), (380, 70), (430, 60), (440, 52)],
        bottom=[(0, 22), (14, 13), (60, 11), (400, 11), (428, 14), (440, 20)],
        width=[(0, 0.9), (16, 0.95), (83, 0.96), (200, 0.93), (300, 0.94), (336, 0.96), (428, 0.92), (440, 0.84)], flare={0: ("round", 2.0)},
        glass=(156, 190, 244, 294), side_glass=(196, 286), tumble=0.72, crown=3.0, waist=0.5, char=0.5, sill=0.16, roof_mat="Satin",
        wheels=(83, 336), wheel_r=32, tire_w=26, rim_share=0.64, arch_gap=3.5, track=0.96, dish=2.0, spokes=7, spoke_w=0.16, lugs=5,
        doors=[192, 290], hood_gap=300, deck_gap=160,
        face=dict(grille=(24, 34), grille_w=0.50, head="popup", head_x=(384, 410), head_y0=0.46, head_y1=0.84, head_z=56, bars=2, park=(38, 0.6, 0.9)),
        tail=dict(kind="bar", z=80, h=8, y=0.94, mid=2), tail_cap="Satin",
        bumper="split", mirror_shape="wedge", mirror_r=2.8, handle_mat="Satin",
        intakes=(160, 190, 52, 66), intake_flush=True,
        motor="v6", engine_x=120, engine_z=34, engine_stock="vents", vents_x=70, spoiler="bridge", stock_wing_h=4, wing_chord=0.7, rear_deck=(2, 16),
        exhausts=((-28, 3.4), (28, 3.4)), caliper="#3a3c40",
    ),
}
