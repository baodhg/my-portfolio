from kit import Part, smooth_path

OPENING_WIDTH = 1.5
OPENING_HEIGHT = 1.3
FRAME = 0.028
FRAME_DEPTH = 0.07
POLE_HEIGHT = 2.95
ARM_REACH = 0.55
HEAD_HEIGHT = 2.86
STEEL = 'steel_painted_black'
TRIM = 'frame_bronze'
LINEN = 'curtain_linen'
CASSETTE_HEIGHT = 0.055
CASSETTE_DEPTH = 0.075
BLIND_DROP = 0.3
BLIND_FRONT = -FRAME_DEPTH / 2 - 0.012
FOLDS = 3
FOLD_HEIGHT = 0.034


def build_window(collection):
    frame = Part('window')
    middle = OPENING_HEIGHT / 2
    for direction in (-1, 1):
        frame.rounded_box((direction * (OPENING_WIDTH / 2 - FRAME / 2), 0.0, middle), (FRAME, FRAME_DEPTH, OPENING_HEIGHT), TRIM, radius=0.002, segments=2)
        frame.rounded_box((0.0, 0.0, middle + direction * (OPENING_HEIGHT / 2 - FRAME / 2)), (OPENING_WIDTH, FRAME_DEPTH, FRAME), TRIM, radius=0.002, segments=2)
    glass = Part('window_glass')
    glass.rounded_box((0.0, 0.02, middle), (OPENING_WIDTH - FRAME, 0.012, OPENING_HEIGHT - FRAME), 'glass_clear', radius=0.0005, segments=1)
    pane = glass.finish(collection)
    pane.visible_shadow = False
    return [frame.finish(collection), pane, build_blind(collection)]


def build_blind(collection):
    blind = Part('window_blind')
    width = OPENING_WIDTH - 0.03
    blind.rounded_box((0.0, BLIND_FRONT + 0.012, OPENING_HEIGHT + CASSETTE_HEIGHT / 2), (OPENING_WIDTH + 0.03, CASSETTE_DEPTH, CASSETTE_HEIGHT), TRIM, radius=0.008, segments=3)
    for side in (-1, 1):
        blind.rounded_box((side * (OPENING_WIDTH / 2 + 0.017), BLIND_FRONT + 0.012, OPENING_HEIGHT + CASSETTE_HEIGHT / 2), (0.006, CASSETTE_DEPTH + 0.006, CASSETTE_HEIGHT + 0.006), TRIM, radius=0.002, segments=2)
    low = OPENING_HEIGHT - BLIND_DROP
    stack = FOLDS * FOLD_HEIGHT * 0.8
    blind.rounded_box((0.0, BLIND_FRONT, (OPENING_HEIGHT + low + stack) / 2), (width, 0.003, OPENING_HEIGHT - low - stack), LINEN, radius=0.001, segments=1)
    for fold in range(FOLDS):
        blind.rounded_box((0.0, BLIND_FRONT - 0.004 - (FOLDS - 1 - fold) * 0.005, low + FOLD_HEIGHT / 2 + fold * FOLD_HEIGHT * 0.8), (width, 0.012 + (FOLDS - 1 - fold) * 0.008, FOLD_HEIGHT), LINEN, radius=0.005, segments=3)
    blind.rounded_box((0.0, BLIND_FRONT - 0.004 - (FOLDS - 1) * 0.005, low - 0.006), (width + 0.008, 0.016, 0.014), TRIM, radius=0.004, segments=3)
    return blind.finish(collection)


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
