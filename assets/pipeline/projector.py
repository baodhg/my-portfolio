from mascot import piece

BODY = (0.1, 0.082, 0.068)
FOOT = (0.028, 0.05, 0.02)
FOOT_X = 0.029
BODY_LOW = FOOT[2] - 0.002
BODY_CENTRE = BODY_LOW + BODY[2] / 2
BODY_TOP = BODY_LOW + BODY[2]
FRONT = -BODY[1] / 2
LENS_HEIGHT = BODY_CENTRE + 0.004
BARREL_RADIUS = 0.024
RING_RADIUS = 0.0272
GLASS_RADIUS = 0.0175
BARREL_REACH = 0.022
GLASS_SEAT = 0.015
ARM = (0.012, 0.016, 0.014)
BAND_HEIGHT = 0.009
BAND_Z = BODY_LOW + 0.012
SHELL = 'plastic_matte_white'
DARK = 'plastic_matte_black'


def body(part):
    part.rounded_box((0.0, 0.0, BODY_CENTRE), BODY, SHELL, radius=0.009, segments=4)
    for side in (-1, 1):
        part.rounded_box((side * FOOT_X, 0.0, FOOT[2] / 2), FOOT, 'rubber_black', radius=0.004, segments=3)
        part.rounded_box((side * (BODY[0] / 2 + ARM[0] / 2 - 0.002), 0.004, BODY_CENTRE - 0.006), ARM, SHELL, radius=0.003, segments=2)
        for slat in range(3):
            part.rounded_box((side * 0.04, FRONT - 0.0003, BODY_CENTRE - 0.002 - slat * 0.0046), (0.012, 0.0014, 0.0022), DARK, radius=0.0005, segments=1)
        for slat in range(5):
            part.rounded_box((side * 0.024, 0.018 - slat * 0.007, BODY_TOP + 0.0002), (0.022, 0.003, 0.0012), DARK, radius=0.0005, segments=1)
    part.revolve((0.0, FRONT + 0.002, LENS_HEIGHT), 'y', [
        (0.001, 0.0, DARK),
        (BARREL_RADIUS + 0.004, 0.0, DARK),
        (BARREL_RADIUS + 0.004, -0.005, DARK),
        (BARREL_RADIUS, -0.006, DARK),
        (BARREL_RADIUS, -0.011, DARK),
        (RING_RADIUS, -0.012, 'aluminium_anodised'),
        (RING_RADIUS, -0.019, 'aluminium_anodised'),
        (BARREL_RADIUS, -0.02, DARK),
        (BARREL_RADIUS - 0.002, -BARREL_REACH, DARK),
        (GLASS_RADIUS + 0.002, -BARREL_REACH, DARK),
        (GLASS_RADIUS, -GLASS_SEAT, DARK),
        (0.001, -GLASS_SEAT, DARK),
    ], segments=48)
    part.rounded_box((0.037, FRONT - 0.0004, BODY_TOP - 0.012), (0.005, 0.0014, 0.005), 'led_cyan', radius=0.001, segments=2)
    part.rounded_box((-0.037, FRONT - 0.0004, BODY_TOP - 0.012), (0.009, 0.0014, 0.004), DARK, radius=0.001, segments=2)
    part.tube([(-0.022, 0.006, BODY_TOP - 0.002), (-0.02, 0.006, BODY_TOP + 0.012), (0.0, 0.006, BODY_TOP + 0.017), (0.02, 0.006, BODY_TOP + 0.012), (0.022, 0.006, BODY_TOP - 0.002)], 0.0038, DARK, sides=12)


def lens(part):
    part.revolve((0.0, 0.0, 0.0), 'y', [
        (GLASS_RADIUS, 0.0, 'projector_lens'),
        (GLASS_RADIUS, -0.001, 'projector_lens'),
        (GLASS_RADIUS * 0.86, -0.0035, 'projector_lens'),
        (GLASS_RADIUS * 0.6, -0.0056, 'projector_lens'),
        (GLASS_RADIUS * 0.3, -0.0068, 'projector_lens'),
        (0.0005, -0.0072, 'projector_lens'),
    ], segments=48)


def accent(part):
    part.rounded_box((0.0, 0.0, BAND_Z), (BODY[0] + 0.0016, BODY[1] + 0.0016, BAND_HEIGHT), 'projector_accent', radius=0.0095, segments=4)


def build_projector(collection):
    return [
        piece(collection, 'projector', (0.0, 0.0, 0.0), body),
        piece(collection, 'projector_lens', (0.0, FRONT + 0.002 - GLASS_SEAT, LENS_HEIGHT), lens),
        piece(collection, 'projector_accent', (0.0, 0.0, 0.0), accent),
    ]
