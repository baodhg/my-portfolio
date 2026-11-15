import math

from mathutils import Vector

from kit import Part, smooth_table

SPOKES = 5
SPOKE_REACH = 0.33
WHEEL_RADIUS = 0.03
ACROSS = 24
BACK_LOW = 0.5
BACK_HIGH = 1.36
BACK_Y = 0.2
BACK_RECLINE = math.tan(math.radians(9))
BACK_STEPS = 48
BACK_HALF_WIDTH = [(0.0, 0.2), (0.14, 0.24), (0.34, 0.228), (0.52, 0.232), (0.68, 0.282), (0.8, 0.278), (0.9, 0.215), (0.97, 0.15), (1.0, 0.1)]
BACK_BOLSTER = [(0.0, 0.05), (0.2, 0.085), (0.45, 0.06), (0.7, 0.075), (0.88, 0.04), (1.0, 0.01)]
BACK_THICKNESS = [(0.0, 0.085), (0.4, 0.08), (0.8, 0.065), (1.0, 0.04)]
SEAT_FRONT = -0.29
SEAT_BACK = 0.22
SEAT_STEPS = 32
SEAT_HALF_WIDTH = [(0.0, 0.19), (0.1, 0.245), (0.75, 0.258), (1.0, 0.225)]
SEAT_TOP = [(0.0, 0.495), (0.1, 0.548), (0.5, 0.542), (1.0, 0.535)]
SEAT_BOLSTER = [(0.0, 0.012), (0.2, 0.05), (0.8, 0.055), (1.0, 0.03)]
SEAT_LOW = 0.445
TRIM_AT = 0.7
QUILT_STEPS = 24
UPHOLSTERY = 'leather_black'
TRIM = 'trim_pink'
PIPING = 'led_cyan'
FRAME = 'aluminium_silver'


def back_centre(z):
    return BACK_Y + (z - BACK_LOW) * BACK_RECLINE


def back_front(t, u):
    z = BACK_LOW + (BACK_HIGH - BACK_LOW) * t
    x = smooth_table(BACK_HALF_WIDTH, t) * u
    y = back_centre(z) - smooth_table(BACK_THICKNESS, t) / 2 - smooth_table(BACK_BOLSTER, t) * abs(u) ** 3
    return Vector((x, y, z))


def seat_top(t, u):
    y = SEAT_FRONT + (SEAT_BACK - SEAT_FRONT) * t
    x = smooth_table(SEAT_HALF_WIDTH, t) * u
    z = smooth_table(SEAT_TOP, t) + smooth_table(SEAT_BOLSTER, t) * abs(u) ** 3
    return Vector((x, y, z))


def shell_ring(surface, t, offset):
    face = [surface(t, -1.0 + 2.0 * step / ACROSS) for step in range(ACROSS + 1)]
    return face + [point + offset(point, t) for point in reversed(face)]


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


def add_backrest(chair):
    rings = [
        shell_ring(back_front, step / BACK_STEPS, lambda point, t: Vector((0.0, smooth_table(BACK_THICKNESS, t) + smooth_table(BACK_BOLSTER, t) * abs(point.x / max(smooth_table(BACK_HALF_WIDTH, t), 1e-6)) ** 3, 0.0)))
        for step in range(BACK_STEPS + 1)
    ]
    chair.loft(rings, lambda r, c: UPHOLSTERY, levels=1)
    for side in (-1, 1):
        path = [back_front(0.04 + 0.92 * step / 30, side * TRIM_AT) + Vector((0.0, -0.0025, 0.0)) for step in range(31)]
        chair.tube(path, 0.0045, PIPING, sides=10)
        belt = back_front(0.8, side * 0.36)
        chair.rounded_box((belt.x, belt.y - 0.001, belt.z), (0.075, 0.005, 0.034), 'plastic_matte_black', radius=0.002, segments=2)


def add_seat(chair):
    rings = [
        shell_ring(seat_top, step / SEAT_STEPS, lambda point, t: Vector((0.0, 0.0, SEAT_LOW + 0.03 * (1.0 - min(t / 0.12, 1.0)) - point.z)))
        for step in range(SEAT_STEPS + 1)
    ]
    chair.loft(rings, lambda r, c: UPHOLSTERY, levels=1)
    for side in (-1, 1):
        path = [seat_top(0.06 + 0.9 * step / 20, side * TRIM_AT) + Vector((0.0, 0.0, 0.0025)) for step in range(21)]
        chair.tube(path, 0.0045, PIPING, sides=10)


def add_quilting(chair, surface, low, high, reach, lines, lift):
    span = high - low
    for direction in (-1, 1):
        for line in range(-lines, lines + 1):
            start = line / lines * reach * 2
            path = []
            for step in range(QUILT_STEPS + 1):
                t = low + span * step / QUILT_STEPS
                u = start + direction * reach * 2 * (step / QUILT_STEPS - 0.5)
                if abs(u) <= reach:
                    path.append(surface(t, u) + lift)
            if len(path) > 2:
                chair.tube(path, 0.0011, TRIM, sides=6)


def add_pillow(chair, t, size):
    anchor = back_front(t, 0.0)
    chair.rounded_box((0.0, anchor.y - size[1] * 0.42, anchor.z), size, UPHOLSTERY, radius=0.03, segments=6)
    chair.rounded_box((0.0, anchor.y - size[1] * 0.2, anchor.z), (size[0] + 0.1, 0.004, 0.03), 'fabric_dark', radius=0.001, segments=1)
    chair.tube([(-size[0] * 0.32, anchor.y - size[1] * 0.93, anchor.z), (size[0] * 0.32, anchor.y - size[1] * 0.93, anchor.z)], 0.003, TRIM, sides=8)


def add_armrest(chair, side):
    x = side * 0.31
    chair.beam((side * 0.18, 0.03, 0.455), (x, 0.03, 0.47), 0.05, 0.02, 'plastic_matte_black', radius=0.006)
    chair.rounded_box((x, 0.03, 0.57), (0.036, 0.062, 0.21), 'plastic_matte_black', radius=0.01, segments=4)
    chair.rounded_box((x, 0.03, 0.678), (0.05, 0.08, 0.016), 'plastic_matte_black', radius=0.006, segments=3)
    chair.rounded_box((x, -0.025, 0.7), (0.086, 0.26, 0.03), 'rubber_black', radius=0.013, segments=5)


def build_chair(collection):
    chair = Part('chair')
    add_base(chair)
    chair.tube([(0.0, 0.0, 0.1), (0.0, 0.0, 0.27)], 0.03, 'plastic_matte_black', sides=40)
    chair.tube([(0.0, 0.0, 0.27), (0.0, 0.0, 0.41)], 0.022, 'steel_brushed', sides=40)
    chair.rounded_box((0.0, 0.02, 0.425), (0.2, 0.26, 0.04), 'plastic_matte_black', radius=0.012, segments=4)
    chair.tube([(0.1, 0.02, 0.415), (0.21, -0.02, 0.4)], 0.007, 'plastic_matte_black', sides=16)
    add_seat(chair)
    chair.beam((0.0, 0.13, 0.435), (0.0, back_centre(0.62) + 0.045, 0.62), 0.12, 0.03, 'plastic_matte_black', radius=0.01)
    add_backrest(chair)
    add_quilting(chair, back_front, 0.3, 0.72, 0.52, 4, Vector((0.0, -0.0012, 0.0)))
    add_quilting(chair, seat_top, 0.2, 0.86, 0.52, 4, Vector((0.0, 0.0, 0.0012)))
    add_pillow(chair, 0.83, (0.25, 0.07, 0.13))
    add_pillow(chair, 0.2, (0.3, 0.075, 0.16))
    for side in (-1, 1):
        add_armrest(chair, side)
    return [chair.finish(collection)]
