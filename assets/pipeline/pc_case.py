import math

from mathutils import Matrix

from kit import Part

WIDTH = 0.23
DEPTH = 0.45
HEIGHT = 0.48
FOOT = 0.02
SHROUD = 0.09
ROOF = 0.02
GLASS = 0.004
SHELL = 'steel_painted_white'
LINER = 'plastic_matte_black'
FAN_RADIUS = 0.058
BLADES = 9
SIGNATURE = 'baodhg'
FACE_RIGHT = Matrix(((0.0, 0.0, 1.0, 0.0), (1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0)))


def ring_profile(inner, outer, low, high, material):
    return [(inner, low, material), (outer, low, material), (outer, high, material), (inner, high, material), (inner, low, material)]


def add_fan(part, x, y, z, light):
    part.revolve((x, y, z), 'z', ring_profile(FAN_RADIUS - 0.006, FAN_RADIUS, 0.0, 0.022, light), segments=40, cap=False)
    part.revolve((x, y, z + 0.003), 'z', [
        (0.001, 0.0, 'plastic_matte_white'),
        (0.018, 0.0, 'plastic_matte_white'),
        (0.018, 0.016, 'plastic_matte_white'),
        (0.001, 0.016, 'plastic_matte_white'),
    ], segments=24)
    for blade in range(BLADES):
        mark = part.mark()
        part.rounded_box((0.0, 0.0, 0.0), (0.034, 0.02, 0.0016), 'plastic_matte_white', radius=0.0006, segments=1)
        spin = Matrix.Rotation(2 * math.pi * blade / BLADES, 4, 'Z')
        part.transform_since(mark, Matrix.Translation((x, y, z + 0.011)) @ spin @ Matrix.Translation((0.035, 0.0, 0.0)) @ Matrix.Rotation(0.5, 4, 'X'))


def add_interior(case, floor, ceiling):
    wall = -(WIDTH / 2 - 0.012)
    window = ceiling - floor
    case.rounded_box((wall + 0.001, 0.0, floor + window / 2), (0.002, DEPTH - 0.05, window - 0.004), LINER, radius=0.0005, segments=1)
    case.rounded_box((0.0, DEPTH / 2 - 0.022, floor + window / 2), (WIDTH - 0.03, 0.002, window - 0.004), LINER, radius=0.0005, segments=1)
    case.rounded_box((wall + 0.005, 0.03, floor + 0.165), (0.004, 0.3, 0.3), LINER, radius=0.001, segments=1)
    case.rounded_box((wall + 0.03, 0.07, floor + 0.235), (0.05, 0.075, 0.075), 'plastic_matte_white', radius=0.008, segments=3)
    case.revolve((wall + 0.056, 0.07, floor + 0.235), 'x', ring_profile(0.022, 0.03, 0.0, 0.003, 'led_cyan'), segments=40, cap=False)
    for index in range(2):
        y = -0.03 - index * 0.016
        case.rounded_box((wall + 0.024, y, floor + 0.235), (0.036, 0.007, 0.13), 'plastic_matte_white', radius=0.0015, segments=2)
        case.rounded_box((wall + 0.044, y, floor + 0.235), (0.005, 0.0074, 0.124), 'led_pink', radius=0.0015, segments=2)
    case.rounded_box((wall + 0.062, 0.0, floor + 0.1), (0.115, 0.3, 0.046), 'plastic_matte_white', radius=0.008, segments=3)
    case.rounded_box((wall + 0.121, 0.0, floor + 0.1), (0.004, 0.26, 0.007), 'led_cyan', radius=0.0015, segments=2)
    case.rounded_box((wall + 0.008, -DEPTH / 2 + 0.028, floor + 0.17), (0.009, 0.009, 0.32), 'led_pink', radius=0.003, segments=3)
    for y in (-0.135, 0.0, 0.135):
        add_fan(case, 0.012, y, floor + 0.004, 'led_pink')
    for y in (-0.075, 0.075):
        add_fan(case, 0.012, y, ceiling - 0.03, 'led_cyan')


def build_pc_case(collection):
    case = Part('pc_case')
    half_w, half_d = WIDTH / 2, DEPTH / 2
    for x in (-half_w + 0.03, half_w - 0.03):
        for y in (-half_d + 0.045, half_d - 0.045):
            case.rounded_box((x, y, FOOT / 2), (0.03, 0.05, FOOT), 'rubber_black', radius=0.006, segments=3)
    floor = FOOT + SHROUD
    ceiling = HEIGHT - ROOF
    window = ceiling - floor
    case.rounded_box((0.0, 0.0, FOOT + SHROUD / 2), (WIDTH, DEPTH, SHROUD), SHELL, radius=0.006, segments=3)
    case.rounded_box((0.0, 0.0, HEIGHT - ROOF / 2), (WIDTH, DEPTH, ROOF), SHELL, radius=0.006, segments=3)
    case.rounded_box((0.0, half_d - 0.01, floor + window / 2), (WIDTH, 0.02, window), SHELL, radius=0.004, segments=2)
    case.rounded_box((-half_w + 0.005, 0.0, floor + window / 2), (0.01, DEPTH, window), SHELL, radius=0.003, segments=2)
    case.rounded_box((half_w - GLASS / 2, -0.008, floor + window / 2), (GLASS, DEPTH - 0.016, window), 'glass_clear', radius=0.001, segments=1)
    case.rounded_box((0.004, -half_d + GLASS / 2, floor + window / 2), (WIDTH - 0.008, GLASS, window), 'glass_clear', radius=0.001, segments=1)
    add_interior(case, floor, ceiling)
    case.text(SIGNATURE, Matrix.Translation((half_w + 0.0004, -0.02, FOOT + SHROUD / 2)) @ FACE_RIGHT, 0.04, 'led_pink')
    case.rounded_box((-half_w + 0.04, -half_d + 0.05, HEIGHT + 0.0015), (0.012, 0.012, 0.003), 'plastic_matte_black', radius=0.002, segments=2)
    for index in range(3):
        case.rounded_box((-half_w + 0.04, -half_d + 0.085 + index * 0.022, HEIGHT + 0.0006), (0.014, 0.007, 0.0012), 'plastic_matte_black', radius=0.0005, segments=1)
    return [case.finish(collection)]
