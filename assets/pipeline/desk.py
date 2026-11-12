from kit import Part

TOP_WIDTH = 1.6
SIDE_WIDTH = 1.2
TOP_DEPTH = 0.75
TOP_THICKNESS = 0.03
HEIGHT = 0.73
TOP_CORNER = 0.045
LEG_INSET = 0.2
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


def add_leg(desk, x, side, bracket_low):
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


def build_desk(collection, name='desk', width=TOP_WIDTH):
    desk = Part(name)
    half = width / 2
    leg_x = half - LEG_INSET
    top_low = HEIGHT - TOP_THICKNESS
    desk.slab(0, 0, half, TOP_DEPTH / 2, TOP_CORNER, [
        (top_low, 0.004, TOP_MATERIAL),
        (top_low + 0.007, 0.0, ACCENT),
        (HEIGHT - 0.007, 0.0, TOP_MATERIAL),
        (HEIGHT, 0.004, TOP_MATERIAL),
    ], corner=14)
    bracket_low = top_low - BRACKET_HEIGHT
    for side in (-1, 1):
        add_leg(desk, side * leg_x, side, bracket_low)
    desk.rounded_box((0.0, 0.2, top_low - 0.022), (2 * leg_x - 0.06, 0.07, 0.044), FRAME_MATERIAL, radius=0.006, segments=3)
    panel = 2 * leg_x - 0.09
    desk.rounded_box((0.0, 0.275, 0.5), (panel, 0.012, 0.3), FRAME_MATERIAL, radius=0.004, segments=2)
    slots = int((panel - 0.2) / 0.08)
    for index in range(slots + 1):
        desk.rounded_box(((index - slots / 2) * 0.08, 0.2686, 0.5), (0.03, 0.0012, 0.21), ACCENT, radius=0.0004, segments=1)
    desk.rounded_box((0.0, 0.268, 0.338), (panel - 0.07, 0.004, 0.008), LIGHT, radius=0.0015, segments=2)
    desk.rounded_box((0.0, -TOP_DEPTH / 2 + 0.03, top_low - 0.004), (width - 0.24, 0.012, 0.008), LIGHT, radius=0.002, segments=2)
    desk.rounded_box((leg_x * 0.37, 0.12, top_low - 0.022), (0.28, 0.11, 0.044), ACCENT, radius=0.006, segments=3)
    keypad = leg_x - 0.04
    desk.rounded_box((keypad, -TOP_DEPTH / 2 + 0.036, top_low - 0.013), (0.16, 0.064, 0.026), ACCENT, radius=0.005, segments=3)
    keypad_front = -TOP_DEPTH / 2 + 0.0035
    desk.rounded_box((keypad - 0.05, keypad_front, top_low - 0.013), (0.034, 0.0012, 0.011), 'led_cyan', radius=0.0004, segments=1)
    for index in range(4):
        desk.rounded_box((keypad - 0.014 + index * 0.021, keypad_front, top_low - 0.013), (0.013, 0.0016, 0.011), 'keycap_grey', radius=0.0006, segments=2)
    hook = -half + 0.055
    desk.rounded_box((hook, -0.2, top_low - 0.03), (0.018, 0.03, 0.06), ACCENT, radius=0.004, segments=2)
    desk.rounded_box((hook, -0.215, top_low - 0.064), (0.018, 0.1, 0.012), ACCENT, radius=0.004, segments=2)
    desk.rounded_box((hook, -0.262, top_low - 0.054), (0.018, 0.01, 0.03), ACCENT, radius=0.003, segments=2)
    for x in (-leg_x + 0.1, leg_x - 0.1):
        desk.revolve((x, TOP_DEPTH / 2 - 0.085, HEIGHT), 'z', [
            (0.001, 0.0004, ACCENT),
            (0.024, 0.0004, ACCENT),
            (0.031, 0.0, ACCENT),
        ], segments=40)
        desk.revolve((x + 0.008, TOP_DEPTH / 2 - 0.085, HEIGHT), 'z', [
            (0.001, 0.0006, 'rubber_black'),
            (0.011, 0.0006, 'rubber_black'),
            (0.011, 0.0004, 'rubber_black'),
        ], segments=24)
    return [desk.finish(collection)]


def build_side_desk(collection):
    return build_desk(collection, 'side_desk', SIDE_WIDTH)
