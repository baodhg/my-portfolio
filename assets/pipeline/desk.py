import math

from mathutils import Matrix, Vector

from kit import Part

MAIN_HALF = 0.9
TOP_DEPTH = 0.75
RETURN_INNER = -0.2
RETURN_END = -1.65
WING_OUTER = 1.5
WING_INNER = 0.9
WING_END = -1.4
CURVE = 0.4
TOP_THICKNESS = 0.03
HEIGHT = 0.73
TOP_CORNER = 0.045
FOOT_LENGTH = 0.72
FOOT_WIDTH = 0.11
FOOT_TOP = 0.052
GLIDE_HEIGHT = 0.006
BRACKET_HEIGHT = 0.04
COLUMN_STAGES = [(0.085, 0.13, 0.4), (0.072, 0.115, 0.56), (0.06, 0.1, None)]
TOP_MATERIAL = 'laminate_white'
FRAME_MATERIAL = 'steel_painted_white'
ACCENT = 'plastic_matte_black'
LIGHT = 'led_pink'


def leg_at_origin(desk, side, bracket_low):
    x = 0.0
    desk.slab(x, 0, FOOT_WIDTH / 2, FOOT_LENGTH / 2, 0.02, [
        (GLIDE_HEIGHT, 0.006, FRAME_MATERIAL),
        (GLIDE_HEIGHT + 0.006, 0.0, FRAME_MATERIAL),
        (FOOT_TOP - 0.012, 0.0, FRAME_MATERIAL),
        (FOOT_TOP, 0.016, FRAME_MATERIAL),
    ], corner=8)
    for y in (-FOOT_LENGTH / 2 + 0.06, FOOT_LENGTH / 2 - 0.06):
        desk.revolve((x, y, 0.0), 'z', [
            (0.001, 0.0, 'rubber_black'),
            (0.026, 0.0, 'rubber_black'),
            (0.026, GLIDE_HEIGHT, 'rubber_black'),
            (0.001, GLIDE_HEIGHT, 'rubber_black'),
        ], segments=24)
        desk.rounded_box((x, y, FOOT_TOP - 0.004), (FOOT_WIDTH - 0.03, 0.05, 0.004), ACCENT, radius=0.001, segments=1)
    desk.slab(x, 0, 0.056, 0.12, 0.014, [
        (FOOT_TOP - 0.014, 0.0, FRAME_MATERIAL),
        (0.15, 0.0, FRAME_MATERIAL),
        (0.2, 0.012, FRAME_MATERIAL),
    ], corner=6)
    low = 0.19
    for width, depth, top in COLUMN_STAGES:
        high = bracket_low if top is None else top
        desk.rounded_box((x, 0.0, (low + high) / 2), (width, depth, high - low), FRAME_MATERIAL, radius=0.008, segments=4)
        desk.rounded_box((x, 0.0, low + 0.004), (width + 0.006, depth + 0.006, 0.008), ACCENT, radius=0.003, segments=2)
        low = high
    for direction in (-1, 1):
        desk.beam((x, direction * 0.31, FOOT_TOP - 0.006), (x, direction * 0.066, 0.33), 0.034, 0.05, FRAME_MATERIAL, radius=0.01)
        desk.beam((x, direction * 0.05, bracket_low - 0.1), (x, direction * 0.27, bracket_low + 0.012), 0.03, 0.04, FRAME_MATERIAL, radius=0.008)
    desk.rounded_box((x + side * 0.0575, 0.0, 0.118), (0.003, 0.15, 0.07), ACCENT, radius=0.001, segments=1)
    desk.rounded_box((x + side * 0.0437, 0.0, 0.3), (0.003, 0.014, 0.17), LIGHT, radius=0.001, segments=2)
    desk.rounded_box((x, 0.0, bracket_low + BRACKET_HEIGHT / 2), (0.07, 0.62, BRACKET_HEIGHT), FRAME_MATERIAL, radius=0.006, segments=3)


def add_leg(desk, x, y, turn, side, bracket_low):
    mark = desk.mark()
    leg_at_origin(desk, side, bracket_low)
    desk.transform_since(mark, Matrix.Translation((x, y, 0.0)) @ Matrix.Rotation(turn, 4, 'Z'))


def arc(cx, cy, radius, start, end, steps):
    return [(cx + radius * math.cos(math.radians(start + (end - start) * i / steps)), cy + radius * math.sin(math.radians(start + (end - start) * i / steps))) for i in range(steps + 1)]


def top_outline():
    front, back, r = -TOP_DEPTH / 2, TOP_DEPTH / 2, TOP_CORNER
    points = arc(WING_INNER - CURVE, front - CURVE, CURVE, 90, 0, 28)
    points += arc(WING_INNER + r, WING_END + r, r, 180, 270, 6)
    points += arc(WING_OUTER - r, WING_END + r, r, 270, 360, 6)
    points += arc(WING_OUTER - r, back - r, r, 0, 90, 6)
    points += arc(-MAIN_HALF + r, back - r, r, 90, 180, 6)
    points += arc(-MAIN_HALF + r, RETURN_END + r, r, 180, 270, 6)
    points += arc(RETURN_INNER - r, RETURN_END + r, r, 270, 360, 6)
    points += arc(RETURN_INNER + CURVE, front - CURVE, CURVE, 180, 90, 28)
    return points


def inner_edge(offset):
    front = -TOP_DEPTH / 2
    path = [(WING_INNER + offset, WING_END + 0.1)]
    path += arc(WING_INNER - CURVE, front - CURVE, CURVE + offset, 0, 90, 28)
    path += [point for point in reversed(arc(RETURN_INNER + CURVE, front - CURVE, CURVE + offset, 180, 90, 28))]
    path.append((RETURN_INNER - offset, RETURN_END + 0.1))
    return path


def build_desk(collection):
    desk = Part('desk')
    top_low = HEIGHT - TOP_THICKNESS
    outline = top_outline()
    layers = [(top_low, TOP_MATERIAL), (top_low + 0.007, LIGHT), (top_low + 0.012, ACCENT), (HEIGHT - 0.007, TOP_MATERIAL), (HEIGHT, TOP_MATERIAL)]
    desk.loft([[Vector((x, y, z)) for x, y in outline] for z, _ in layers], lambda r, c: layers[r][1], smooth=False)
    bracket_low = top_low - BRACKET_HEIGHT
    add_leg(desk, 1.2, 0.0, 0.0, 1, bracket_low)
    add_leg(desk, 1.2, -1.17, math.pi / 2, 1, bracket_low)
    desk.rounded_box((1.2, -0.6, top_low - 0.022), (0.07, 1.0, 0.044), FRAME_MATERIAL, radius=0.006, segments=3)
    add_leg(desk, -0.55, 0.0, 0.0, -1, bracket_low)
    add_leg(desk, -0.53, -1.42, math.pi / 2, -1, bracket_low)
    desk.rounded_box((0.325, 0.2, top_low - 0.022), (1.75, 0.07, 0.044), FRAME_MATERIAL, radius=0.006, segments=3)
    desk.rounded_box((-0.76, -0.71, top_low - 0.022), (0.07, 1.36, 0.044), FRAME_MATERIAL, radius=0.006, segments=3)
    desk.rounded_box((0.065, 0.275, 0.5), (1.14, 0.012, 0.3), FRAME_MATERIAL, radius=0.004, segments=2)
    for index in range(13):
        desk.rounded_box((0.065 + (index - 6) * 0.08, 0.2686, 0.5), (0.03, 0.0012, 0.21), ACCENT, radius=0.0004, segments=1)
    desk.rounded_box((0.065, 0.268, 0.338), (1.07, 0.004, 0.008), LIGHT, radius=0.0015, segments=2)
    desk.tube([(x, y, top_low - 0.005) for x, y in inner_edge(0.03)], 0.0045, LIGHT, sides=10)
    desk.rounded_box((0.25, 0.12, top_low - 0.022), (0.28, 0.11, 0.044), ACCENT, radius=0.006, segments=3)
    keypad = 0.35
    desk.rounded_box((keypad, -TOP_DEPTH / 2 + 0.036, top_low - 0.013), (0.16, 0.064, 0.026), ACCENT, radius=0.005, segments=3)
    keypad_front = -TOP_DEPTH / 2 + 0.0035
    desk.rounded_box((keypad - 0.05, keypad_front, top_low - 0.013), (0.034, 0.0012, 0.011), 'led_cyan', radius=0.0004, segments=1)
    for index in range(4):
        desk.rounded_box((keypad - 0.014 + index * 0.021, keypad_front, top_low - 0.013), (0.013, 0.0016, 0.011), 'keycap_grey', radius=0.0006, segments=2)
    hook = WING_OUTER - 0.055
    desk.rounded_box((hook, -0.2, top_low - 0.03), (0.018, 0.03, 0.06), ACCENT, radius=0.004, segments=2)
    desk.rounded_box((hook, -0.215, top_low - 0.064), (0.018, 0.1, 0.012), ACCENT, radius=0.004, segments=2)
    desk.rounded_box((hook, -0.262, top_low - 0.054), (0.018, 0.01, 0.03), ACCENT, radius=0.003, segments=2)
    for x in (-0.4, 0.6):
        desk.revolve((x, TOP_DEPTH / 2 - 0.085, HEIGHT), 'z', [
            (0.001, 0.0004, ACCENT),
            (0.024, 0.0004, ACCENT),
            (0.031, 0.0, ACCENT),
        ], segments=40)
    desk.deform_since(set(), lambda co: Vector((-co.x, co.y, co.z)))
    return [desk.finish(collection)]
