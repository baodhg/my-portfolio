from kit import Part, smooth_path

OPENING_WIDTH = 1.6
OPENING_HEIGHT = 2.1
FRAME = 0.075
FRAME_DEPTH = 0.22
MULLION = 0.03
COLUMNS = 3
ROWS = 3
POLE_HEIGHT = 2.95
ARM_REACH = 0.55
HEAD_HEIGHT = 2.86
STEEL = 'steel_painted_black'


def build_window(collection):
    frame = Part('window')
    middle = OPENING_HEIGHT / 2
    for direction in (-1, 1):
        frame.rounded_box((direction * (OPENING_WIDTH / 2 - FRAME / 2), 0.0, middle), (FRAME, FRAME_DEPTH, OPENING_HEIGHT), STEEL, radius=0.004, segments=2)
        frame.rounded_box((0.0, 0.0, middle + direction * (OPENING_HEIGHT / 2 - FRAME / 2)), (OPENING_WIDTH, FRAME_DEPTH, FRAME), STEEL, radius=0.004, segments=2)
    for column in range(1, COLUMNS):
        x = -OPENING_WIDTH / 2 + OPENING_WIDTH * column / COLUMNS
        frame.rounded_box((x, 0.0, middle), (MULLION, 0.06, OPENING_HEIGHT - FRAME), STEEL, radius=0.002, segments=1)
    for row in range(1, ROWS):
        z = OPENING_HEIGHT * row / ROWS
        frame.rounded_box((0.0, 0.0, z), (OPENING_WIDTH - FRAME, 0.06, MULLION), STEEL, radius=0.002, segments=1)
    frame.rounded_box((0.0, -0.03, 0.02), (OPENING_WIDTH + 0.16, FRAME_DEPTH + 0.12, 0.04), STEEL, radius=0.006, segments=2)
    frame.rounded_box((0.0, 0.0, OPENING_HEIGHT + 0.02), (OPENING_WIDTH + 0.08, FRAME_DEPTH + 0.04, 0.04), STEEL, radius=0.006, segments=2)
    glass = Part('window_glass')
    glass.rounded_box((0.0, 0.05, middle), (OPENING_WIDTH - FRAME, 0.006, OPENING_HEIGHT - FRAME), 'glass_clear', radius=0.0005, segments=1)
    pane = glass.finish(collection)
    pane.visible_shadow = False
    return [frame.finish(collection), pane]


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
