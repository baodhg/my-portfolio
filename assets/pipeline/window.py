from kit import Part, smooth_path

WALL_WIDTH = 2.6
WALL_HEIGHT = 2.6
WALL_THICKNESS = 0.14
OPENING_WIDTH = 1.5
OPENING_HEIGHT = 1.35
SILL_HEIGHT = 0.9
FRAME = 0.045
FRAME_DEPTH = 0.08
MULLION = 0.024
SILL_REACH = 0.07
POLE_HEIGHT = 2.95
ARM_REACH = 0.55
HEAD_HEIGHT = 2.86
WALL = 'wall_paint'
STEEL = 'steel_painted_black'


def build_window_wall(collection):
    wall = Part('window_wall')
    side = (WALL_WIDTH - OPENING_WIDTH) / 2
    top = SILL_HEIGHT + OPENING_HEIGHT
    for direction in (-1, 1):
        wall.rounded_box((direction * (OPENING_WIDTH / 2 + side / 2), 0.0, WALL_HEIGHT / 2), (side, WALL_THICKNESS, WALL_HEIGHT), WALL, radius=0.002, segments=1)
    wall.rounded_box((0.0, 0.0, SILL_HEIGHT / 2), (OPENING_WIDTH, WALL_THICKNESS, SILL_HEIGHT), WALL, radius=0.002, segments=1)
    wall.rounded_box((0.0, 0.0, (top + WALL_HEIGHT) / 2), (OPENING_WIDTH, WALL_THICKNESS, WALL_HEIGHT - top), WALL, radius=0.002, segments=1)
    middle = SILL_HEIGHT + OPENING_HEIGHT / 2
    for direction in (-1, 1):
        wall.rounded_box((direction * (OPENING_WIDTH / 2 - FRAME / 2), 0.0, middle), (FRAME, FRAME_DEPTH, OPENING_HEIGHT), STEEL, radius=0.003, segments=2)
        wall.rounded_box((0.0, 0.0, middle + direction * (OPENING_HEIGHT / 2 - FRAME / 2)), (OPENING_WIDTH, FRAME_DEPTH, FRAME), STEEL, radius=0.003, segments=2)
        wall.rounded_box((direction * OPENING_WIDTH / 6, 0.0, middle), (MULLION, FRAME_DEPTH * 0.7, OPENING_HEIGHT - FRAME), STEEL, radius=0.002, segments=1)
    wall.rounded_box((0.0, 0.0, middle + OPENING_HEIGHT * 0.18), (OPENING_WIDTH - FRAME, FRAME_DEPTH * 0.7, MULLION), STEEL, radius=0.002, segments=1)
    wall.rounded_box((0.0, -WALL_THICKNESS / 2 - SILL_REACH / 2 + 0.01, SILL_HEIGHT - 0.012), (OPENING_WIDTH + 0.12, SILL_REACH + 0.02, 0.028), 'laminate_white', radius=0.006, segments=3)
    glass = Part('window_wall_glass')
    glass.rounded_box((0.0, 0.012, middle), (OPENING_WIDTH - FRAME, 0.006, OPENING_HEIGHT - FRAME), 'glass_clear', radius=0.0005, segments=1)
    pane = glass.finish(collection)
    pane.visible_shadow = False
    return [wall.finish(collection), pane]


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
