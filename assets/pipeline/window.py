from kit import Part, smooth_path

OPENING_WIDTH = 1.6
OPENING_HEIGHT = 2.1
FRAME = 0.028
FRAME_DEPTH = 0.2
WALL_DEPTH = 0.24
WALL_HEIGHT = 2.75
WALL_LEFT = 3.5
WALL_RIGHT = 1.2
SKIRTING = 0.09
POLE_HEIGHT = 2.95
ARM_REACH = 0.55
HEAD_HEIGHT = 2.86
STEEL = 'steel_painted_black'
TRIM = 'frame_bronze'
PLASTER = 'plaster_white'


def build_window(collection):
    frame = Part('window')
    middle = OPENING_HEIGHT / 2
    for direction in (-1, 1):
        frame.rounded_box((direction * (OPENING_WIDTH / 2 - FRAME / 2), 0.0, middle), (FRAME, FRAME_DEPTH, OPENING_HEIGHT), TRIM, radius=0.002, segments=2)
        frame.rounded_box((0.0, 0.0, middle + direction * (OPENING_HEIGHT / 2 - FRAME / 2)), (OPENING_WIDTH, FRAME_DEPTH, FRAME), TRIM, radius=0.002, segments=2)
    glass = Part('window_glass')
    glass.rounded_box((0.0, 0.03, middle), (OPENING_WIDTH - FRAME, 0.012, OPENING_HEIGHT - FRAME), 'glass_clear', radius=0.0005, segments=1)
    pane = glass.finish(collection)
    pane.visible_shadow = False
    return [frame.finish(collection), pane]


def build_feature_wall(collection):
    wall = Part('feature_wall')
    half = OPENING_WIDTH / 2
    left = -half - (WALL_LEFT - half)
    right = half + (WALL_RIGHT - half)
    front = -WALL_DEPTH / 2
    back = WALL_DEPTH / 2
    outline = [(left, 0.0), (-half, 0.0), (-half, OPENING_HEIGHT), (half, OPENING_HEIGHT), (half, 0.0), (right, 0.0), (right, WALL_HEIGHT), (left, WALL_HEIGHT)]
    wall.poly([(x, front, z) for x, z in outline], PLASTER, outward=(0.0, -1.0, 0.0))
    wall.poly([(x, back, z) for x, z in outline], PLASTER, outward=(0.0, 1.0, 0.0))
    for (x1, z1), (x2, z2), outward in (
        ((left, 0.0), (left, WALL_HEIGHT), (-1.0, 0.0, 0.0)),
        ((right, 0.0), (right, WALL_HEIGHT), (1.0, 0.0, 0.0)),
        ((left, WALL_HEIGHT), (right, WALL_HEIGHT), (0.0, 0.0, 1.0)),
        ((-half, 0.0), (-half, OPENING_HEIGHT), (1.0, 0.0, 0.0)),
        ((half, 0.0), (half, OPENING_HEIGHT), (-1.0, 0.0, 0.0)),
        ((-half, OPENING_HEIGHT), (half, OPENING_HEIGHT), (0.0, 0.0, -1.0)),
    ):
        wall.poly([(x1, front, z1), (x2, front, z2), (x2, back, z2), (x1, back, z1)], PLASTER, outward=outward)
    for start, end in ((left, -half), (half, right)):
        wall.rounded_box(((start + end) / 2, front - 0.006, SKIRTING / 2), (end - start, 0.012, SKIRTING), PLASTER, radius=0.002, segments=2)
    return [wall.finish(collection)]


def build_street_lamp(collection):
    lamp = Part('street_lamp')
    lamp.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, STEEL),
        (0.11, 0.0, STEEL),
        (0.11, 0.03, STEEL),
        (0.06, 0.09, STEEL),
        (0.05, 0.6, STEEL),
        (0.04, POLE_HEIGHT - 0.2, STEEL),
        (0.001, POLE_HEIGHT - 0.2, STEEL),
    ], segments=28)
    arm = smooth_path([(0.0, 0.0, POLE_HEIGHT - 0.25), (-0.04, 0.0, POLE_HEIGHT - 0.02), (-0.22, 0.0, POLE_HEIGHT + 0.04), (-ARM_REACH + 0.08, 0.0, HEAD_HEIGHT + 0.06)], steps=8)
    lamp.tube(arm, 0.028, STEEL, sides=14)
    lamp.rounded_box((-ARM_REACH, 0.0, HEAD_HEIGHT + 0.045), (0.36, 0.16, 0.07), STEEL, radius=0.02, segments=4)
    lamp.rounded_box((-ARM_REACH, 0.0, HEAD_HEIGHT + 0.006), (0.28, 0.11, 0.012), 'lamp_sodium', radius=0.004, segments=2)
    return [lamp.finish(collection)]
