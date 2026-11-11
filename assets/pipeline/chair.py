import math

from mathutils import Vector

from kit import Part, rounded_rect, smooth_table

SPOKES = 5
SPOKE_REACH = 0.33
WHEEL_RADIUS = 0.03
SEAT_CENTRE_Y = -0.02
SEAT_RINGS = [(0.44, 0.235, 0.235, 0.06), (0.455, 0.255, 0.25, 0.07), (0.5, 0.262, 0.256, 0.08), (0.535, 0.245, 0.242, 0.09), (0.547, 0.2, 0.2, 0.09)]
BACK_LOW = 0.52
BACK_HIGH = 1.34
BACK_Y = 0.2
BACK_RECLINE = math.tan(math.radians(8))
BACK_HALF_WIDTH = [(0.0, 0.19), (0.2, 0.225), (0.5, 0.25), (0.72, 0.275), (0.86, 0.25), (1.0, 0.16)]
BACK_THICKNESS = [(0.0, 0.09), (0.3, 0.1), (0.7, 0.085), (1.0, 0.06)]
BACK_STEPS = 18
UPHOLSTERY = 'leather_black'
FRAME = 'aluminium_silver'


def back_centre(z):
    return BACK_Y + (z - BACK_LOW) * BACK_RECLINE


def add_base(chair):
    hub = Vector((0.0, 0.0, 0.085))
    chair.tube([(0.0, 0.0, 0.06), (0.0, 0.0, 0.11)], 0.045, FRAME, sides=40)
    for spoke in range(SPOKES):
        angle = math.radians(90 + 360 * spoke / SPOKES)
        tip = Vector((SPOKE_REACH * math.cos(angle), SPOKE_REACH * math.sin(angle), 0.068))
        chair.beam(hub, tip, 0.05, 0.026, FRAME, radius=0.009)
        chair.tube([tip + Vector((0, 0, 0.012)), tip - Vector((0, 0, 0.02))], 0.011, 'plastic_matte_black', sides=20)
        for side in (-1, 1):
            chair.revolve((tip.x + side * 0.016, tip.y, WHEEL_RADIUS), 'x', [
                (0.008, -0.011, 'plastic_matte_black'),
                (WHEEL_RADIUS - 0.004, -0.011, 'rubber_black'),
                (WHEEL_RADIUS, -0.007, 'rubber_black'),
                (WHEEL_RADIUS, 0.007, 'rubber_black'),
                (WHEEL_RADIUS - 0.004, 0.011, 'rubber_black'),
                (0.008, 0.011, 'plastic_matte_black'),
            ], segments=36)
        chair.rounded_box((tip.x, tip.y, 0.052), (0.05, 0.05, 0.03), 'plastic_matte_black', radius=0.012, segments=4)


def add_seat(chair):
    rings = []
    for z, half_w, half_d, radius in SEAT_RINGS:
        rings.append([Vector((x, y, z)) for x, y in rounded_rect(0.0, SEAT_CENTRE_Y, half_w, half_d, radius, corner=6)])
    chair.loft(rings, lambda r, c: UPHOLSTERY, levels=1)


def add_backrest(chair):
    rings = []
    for step in range(BACK_STEPS + 1):
        t = step / BACK_STEPS
        z = BACK_LOW + (BACK_HIGH - BACK_LOW) * t
        half_w = smooth_table(BACK_HALF_WIDTH, t)
        half_t = smooth_table(BACK_THICKNESS, t) / 2
        outline = rounded_rect(0.0, back_centre(z), half_w, half_t, min(0.04, half_t * 0.9), corner=5)
        rings.append([Vector((x, y, z)) for x, y in outline])
    chair.loft(rings, lambda r, c: UPHOLSTERY, levels=1)


def add_pillow(chair, z, size):
    y = back_centre(z) - smooth_table(BACK_THICKNESS, (z - BACK_LOW) / (BACK_HIGH - BACK_LOW)) / 2 - size[1] * 0.42
    chair.rounded_box((0.0, y, z), size, UPHOLSTERY, radius=0.03, segments=6)
    chair.rounded_box((0.0, y + size[1] * 0.2, z), (size[0] + 0.12, 0.004, 0.03), 'fabric_dark', radius=0.001, segments=1)


def add_armrest(chair, side):
    x = side * 0.3
    chair.beam((side * 0.18, 0.03, 0.455), (x, 0.03, 0.47), 0.05, 0.02, 'plastic_matte_black', radius=0.006)
    chair.rounded_box((x, 0.03, 0.565), (0.036, 0.062, 0.2), 'plastic_matte_black', radius=0.01, segments=4)
    chair.rounded_box((x, 0.03, 0.668), (0.05, 0.08, 0.016), 'plastic_matte_black', radius=0.006, segments=3)
    chair.rounded_box((x, -0.025, 0.69), (0.086, 0.26, 0.03), 'rubber_black', radius=0.013, segments=5)


def build_chair(collection):
    chair = Part('chair')
    add_base(chair)
    chair.tube([(0.0, 0.0, 0.1), (0.0, 0.0, 0.27)], 0.03, 'plastic_matte_black', sides=40)
    chair.tube([(0.0, 0.0, 0.27), (0.0, 0.0, 0.41)], 0.022, 'steel_brushed', sides=40)
    chair.rounded_box((0.0, 0.02, 0.42), (0.2, 0.26, 0.04), 'plastic_matte_black', radius=0.012, segments=4)
    chair.tube([(0.1, 0.02, 0.415), (0.21, -0.02, 0.4)], 0.007, 'plastic_matte_black', sides=16)
    add_seat(chair)
    chair.beam((0.0, 0.13, 0.43), (0.0, back_centre(0.62) + 0.03, 0.62), 0.12, 0.03, 'plastic_matte_black', radius=0.01)
    add_backrest(chair)
    add_pillow(chair, 1.2, (0.26, 0.07, 0.14))
    add_pillow(chair, 0.69, (0.3, 0.075, 0.16))
    for side in (-1, 1):
        add_armrest(chair, side)
    return [chair.finish(collection)]
