import math

from mathutils import Matrix

from kit import Part, smooth_path

OPENING_WIDTH = 1.0
OPENING_HEIGHT = 1.0
FRAME = 0.045
FRAME_DEPTH = 0.08
MULLION = 0.022
SILL_REACH = 0.07
BLIND_DROP = 0.46
SLAT_PITCH = 0.026
SLAT_WIDTH = 0.03
SLAT_TILT = math.radians(38)
BLIND_Y = -0.03
POLE_HEIGHT = 2.95
ARM_REACH = 0.55
HEAD_HEIGHT = 2.86
STEEL = 'steel_painted_black'
BLIND = 'plastic_matte_white'


def build_window(collection):
    frame = Part('window')
    middle = OPENING_HEIGHT / 2
    for direction in (-1, 1):
        frame.rounded_box((direction * (OPENING_WIDTH / 2 - FRAME / 2), 0.0, middle), (FRAME, FRAME_DEPTH, OPENING_HEIGHT), STEEL, radius=0.004, segments=2)
        frame.rounded_box((0.0, 0.0, middle + direction * (OPENING_HEIGHT / 2 - FRAME / 2)), (OPENING_WIDTH, FRAME_DEPTH, FRAME), STEEL, radius=0.004, segments=2)
    frame.rounded_box((0.0, 0.0, middle), (MULLION, FRAME_DEPTH * 0.7, OPENING_HEIGHT - FRAME), STEEL, radius=0.002, segments=1)
    frame.rounded_box((0.0, 0.0, middle), (OPENING_WIDTH - FRAME, FRAME_DEPTH * 0.7, MULLION), STEEL, radius=0.002, segments=1)
    frame.rounded_box((0.0, -FRAME_DEPTH / 2 - SILL_REACH / 2 + 0.01, 0.014), (OPENING_WIDTH + 0.1, SILL_REACH + 0.02, 0.028), 'laminate_white', radius=0.006, segments=3)
    span = OPENING_WIDTH - 2 * FRAME - 0.012
    top = OPENING_HEIGHT - FRAME
    count = int(BLIND_DROP / SLAT_PITCH)
    low = top - 0.04 - count * SLAT_PITCH
    frame.rounded_box((0.0, BLIND_Y, top - 0.012), (span, 0.034, 0.024), BLIND, radius=0.004, segments=2)
    for index in range(count):
        mark = frame.mark()
        frame.rounded_box((0.0, 0.0, 0.0), (span, SLAT_WIDTH, 0.0016), BLIND, radius=0.0006, segments=1)
        frame.transform_since(mark, Matrix.Translation((0.0, BLIND_Y, top - 0.04 - index * SLAT_PITCH)) @ Matrix.Rotation(SLAT_TILT, 4, 'X'))
    frame.rounded_box((0.0, BLIND_Y, low), (span, 0.03, 0.012), BLIND, radius=0.003, segments=2)
    for side in (-1, 1):
        frame.tube([(side * span * 0.36, BLIND_Y, top - 0.02), (side * span * 0.36, BLIND_Y, low)], 0.0009, BLIND, sides=6)
    glass = Part('window_glass')
    glass.rounded_box((0.0, 0.012, middle), (OPENING_WIDTH - FRAME, 0.006, OPENING_HEIGHT - FRAME), 'glass_clear', radius=0.0005, segments=1)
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
