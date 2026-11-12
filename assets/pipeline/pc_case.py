import math

from mathutils import Matrix, Vector

from kit import Part, smooth_path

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


def add_fan_frame(part, x, y, z, light):
    part.revolve((x, y, z), 'z', ring_profile(FAN_RADIUS - 0.006, FAN_RADIUS, 0.0, 0.022, light), segments=40, cap=False)
    for angle in (45, 135, 225, 315):
        reach = Matrix.Rotation(math.radians(angle), 4, 'Z') @ Vector((FAN_RADIUS - 0.004, 0.0, 0.0))
        part.beam((x, y, z + 0.002), (x + reach.x, y + reach.y, z + 0.002), 0.004, 0.002, 'plastic_matte_white', radius=0.0008)


def build_rotor(collection, name, location):
    rotor = Part(name)
    rotor.revolve((0.0, 0.0, 0.003), 'z', [
        (0.001, 0.0, 'plastic_matte_white'),
        (0.018, 0.0, 'plastic_matte_white'),
        (0.018, 0.016, 'plastic_matte_white'),
        (0.001, 0.016, 'plastic_matte_white'),
    ], segments=24)
    for blade in range(BLADES):
        mark = rotor.mark()
        rotor.rounded_box((0.0, 0.0, 0.0), (0.034, 0.02, 0.0016), 'plastic_matte_white', radius=0.0006, segments=1)
        spin = Matrix.Rotation(2 * math.pi * blade / BLADES, 4, 'Z')
        rotor.transform_since(mark, Matrix.Translation((0.0, 0.0, 0.011)) @ spin @ Matrix.Translation((0.035, 0.0, 0.0)) @ Matrix.Rotation(0.5, 4, 'X'))
    ob = rotor.finish(collection)
    ob.location = location
    return ob


def add_components(case, wall, floor, ceiling):
    grey = 'aluminium_space_grey'
    case.rounded_box((wall + 0.016, 0.07, floor + 0.287), (0.022, 0.09, 0.02), grey, radius=0.003, segments=2)
    case.rounded_box((wall + 0.016, 0.125, floor + 0.235), (0.022, 0.02, 0.08), grey, radius=0.003, segments=2)
    case.rounded_box((wall + 0.01, 0.045, floor + 0.165), (0.006, 0.11, 0.024), grey, radius=0.002, segments=2)
    for fin in range(7):
        case.rounded_box((wall + 0.028, 0.034 + fin * 0.012, floor + 0.287), (0.003, 0.004, 0.018), 'plastic_matte_black', radius=0.0008, segments=1)
    case.rounded_box((wall + 0.062, 0.0, floor + 0.1245), (0.112, 0.296, 0.003), grey, radius=0.001, segments=1)
    case.tube([(wall + 0.105, -0.13, floor + 0.001), (wall + 0.105, -0.13, floor + 0.077)], 0.004, 'steel_brushed', sides=16)
    case.rounded_box((0.012, 0.0, ceiling - 0.012), (0.125, 0.3, 0.02), 'steel_painted_black', radius=0.003, segments=2)
    for offset in (-0.012, 0.012):
        case.tube(smooth_path([(wall + 0.058, 0.06 + offset, floor + 0.245), (wall + 0.11, 0.03 + offset, floor + 0.262), (wall + 0.125, -0.005 + offset, floor + 0.305), (wall + 0.1, -0.03 + offset, ceiling - 0.024)]), 0.0065, 'rubber_black', sides=14)
    case.rounded_box((wall + 0.012, -0.125, floor + 0.2), (0.012, 0.012, 0.05), 'plastic_matte_black', radius=0.002, segments=2)
    case.rounded_box((wall + 0.003, -0.184, floor + 0.194), (0.003, 0.016, 0.052), 'rubber_black', radius=0.001, segments=1)
    for strand in range(6):
        z = floor + 0.181 + strand * 0.0072
        case.tube(smooth_path([(wall + 0.018, -0.125, z), (wall + 0.05, -0.128, z - 0.004), (wall + 0.057, -0.156, z - 0.008), (wall + 0.032, -0.179, z - 0.007), (wall + 0.004, -0.184, z - 0.005)]), 0.003, 'plastic_matte_white', sides=10)
    case.rounded_box((wall + 0.1, -0.097, floor + 0.129), (0.014, 0.03, 0.008), 'plastic_matte_black', radius=0.002, segments=2)
    case.rounded_box((wall + 0.003, -0.136, floor + 0.15), (0.003, 0.034, 0.012), 'rubber_black', radius=0.001, segments=1)
    for strand in range(4):
        y = -0.086 - strand * 0.0072
        case.tube(smooth_path([(wall + 0.1, y, floor + 0.132), (wall + 0.109, y - 0.004, floor + 0.158), (wall + 0.086, y - 0.016, floor + 0.172), (wall + 0.04, y - 0.03, floor + 0.164), (wall + 0.004, y - 0.036, floor + 0.151)]), 0.003, 'plastic_matte_white', sides=10)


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
    add_components(case, wall, floor, ceiling)
    fans = [(0.012, y, floor + 0.004, 'led_pink') for y in (-0.135, 0.0, 0.135)]
    fans += [(0.012, y, ceiling - 0.046, 'led_cyan') for y in (-0.075, 0.075)]
    for x, y, z, light in fans:
        add_fan_frame(case, x, y, z, light)
    return [(x, y, z) for x, y, z, _ in fans]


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
    rotors = add_interior(case, floor, ceiling)
    case.text(SIGNATURE, Matrix.Translation((half_w + 0.0004, -0.06, FOOT + SHROUD / 2)) @ FACE_RIGHT, 0.04, 'led_pink')
    for slot in range(9):
        case.rounded_box((half_w + 0.0002, 0.09 + slot * 0.012, FOOT + SHROUD / 2), (0.0008, 0.005, 0.05), 'plastic_matte_black', radius=0.0002, segments=1)
    case.rounded_box((0.02, 0.03, HEIGHT + 0.0003), (0.13, 0.3, 0.0008), 'plastic_matte_black', radius=0.0002, segments=1)
    button = (-half_w + 0.04, -half_d + 0.05)
    case.rounded_box((button[0], button[1], HEIGHT + 0.0015), (0.012, 0.012, 0.003), 'plastic_matte_black', radius=0.002, segments=2)
    case.revolve((button[0], button[1], HEIGHT), 'z', ring_profile(0.0085, 0.0105, 0.0, 0.0012, 'led_cyan'), segments=32, cap=False)
    for index in range(3):
        case.rounded_box((-half_w + 0.04, -half_d + 0.085 + index * 0.022, HEIGHT + 0.0006), (0.014, 0.007, 0.0012), 'plastic_matte_black', radius=0.0005, segments=1)
    built = [case.finish(collection)]
    for index, location in enumerate(rotors):
        built.append(build_rotor(collection, 'pc_case_rotor_{}'.format(index), location))
    return built
