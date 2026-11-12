from kit import Part

TOP_WIDTH = 1.6
TOP_DEPTH = 0.75
TOP_THICKNESS = 0.025
HEIGHT = 0.73
TOP_CORNER = 0.03
TOP_CHAMFER = 0.002
LEG_X = 0.6
FOOT_LENGTH = 0.7
FOOT_WIDTH = 0.08
FOOT_HEIGHT = 0.03
GLIDE_HEIGHT = 0.006
BRACKET_HEIGHT = 0.03
COLUMN_STAGES = [(0.05, 0.08, 0.30), (0.044, 0.074, 0.52), (0.038, 0.068, None)]
TOP_MATERIAL = 'laminate_black'
FRAME_MATERIAL = 'steel_painted_black'


def build_desk(collection):
    desk = Part('desk')
    top_low = HEIGHT - TOP_THICKNESS
    desk.slab(0, 0, TOP_WIDTH / 2, TOP_DEPTH / 2, TOP_CORNER, [
        (top_low, TOP_CHAMFER, TOP_MATERIAL),
        (top_low + TOP_CHAMFER, 0.0, TOP_MATERIAL),
        (HEIGHT - TOP_CHAMFER, 0.0, TOP_MATERIAL),
        (HEIGHT, TOP_CHAMFER, TOP_MATERIAL),
    ], corner=12)
    bracket_low = top_low - BRACKET_HEIGHT
    foot_top = GLIDE_HEIGHT + FOOT_HEIGHT
    for side in (-1, 1):
        x = side * LEG_X
        desk.slab(x, 0, FOOT_WIDTH / 2, FOOT_LENGTH / 2, 0.012, [
            (GLIDE_HEIGHT, 0.003, FRAME_MATERIAL),
            (GLIDE_HEIGHT + 0.003, 0.0, FRAME_MATERIAL),
            (foot_top - 0.003, 0.0, FRAME_MATERIAL),
            (foot_top, 0.003, FRAME_MATERIAL),
        ], corner=6)
        for y in (-FOOT_LENGTH / 2 + 0.05, FOOT_LENGTH / 2 - 0.05):
            desk.revolve((x, y, 0.0), 'z', [
                (0.001, 0.0, 'rubber_black'),
                (0.02, 0.0, 'rubber_black'),
                (0.02, GLIDE_HEIGHT, 'rubber_black'),
                (0.001, GLIDE_HEIGHT, 'rubber_black'),
            ], segments=24)
        low = foot_top
        for width, depth, top in COLUMN_STAGES:
            high = bracket_low if top is None else top
            desk.rounded_box((x, 0.0, (low + high) / 2), (width, depth, high - low), FRAME_MATERIAL, radius=0.004, segments=3)
            low = high
        desk.rounded_box((x, 0.0, bracket_low + BRACKET_HEIGHT / 2), (0.05, 0.58, BRACKET_HEIGHT), FRAME_MATERIAL, radius=0.003, segments=2)
    desk.rounded_box((0.0, 0.09, bracket_low + BRACKET_HEIGHT / 2), (2 * LEG_X - 0.05, 0.06, BRACKET_HEIGHT), FRAME_MATERIAL, radius=0.003, segments=2)
    desk.rounded_box((0.22, 0.17, top_low - 0.018), (0.26, 0.1, 0.036), 'plastic_matte_black', radius=0.004, segments=3)
    desk.rounded_box((0.56, -TOP_DEPTH / 2 + 0.032, top_low - 0.011), (0.15, 0.06, 0.022), 'plastic_matte_black', radius=0.004, segments=3)
    keypad_front = -TOP_DEPTH / 2 + 0.0025
    desk.rounded_box((0.515, keypad_front, top_low - 0.011), (0.03, 0.0012, 0.009), 'led_cyan', radius=0.0004, segments=1)
    for index in range(4):
        desk.rounded_box((0.548 + index * 0.02, keypad_front, top_low - 0.011), (0.012, 0.0016, 0.009), 'keycap_grey', radius=0.0006, segments=2)
    for x in (-0.5, 0.5):
        desk.revolve((x, TOP_DEPTH / 2 - 0.085, HEIGHT), 'z', [
            (0.001, 0.0004, 'plastic_matte_black'),
            (0.024, 0.0004, 'plastic_matte_black'),
            (0.031, 0.0, 'plastic_matte_black'),
        ], segments=40)
        desk.revolve((x + 0.008, TOP_DEPTH / 2 - 0.085, HEIGHT), 'z', [
            (0.001, 0.0006, 'rubber_black'),
            (0.011, 0.0006, 'rubber_black'),
            (0.011, 0.0004, 'rubber_black'),
        ], segments=24)
    return [desk.finish(collection)]
