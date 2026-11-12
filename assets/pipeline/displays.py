import math

from mathutils import Matrix, Vector

from kit import Part, rounded_rect

CURVE_RADIUS = 1.8
CURVED_ARC = 0.81
CURVED_HEIGHT = 0.365
CURVED_THICKNESS = 0.022
CURVED_SCREEN_ARC = 0.797
CURVED_SCREEN_HEIGHT = 0.334
CURVED_CENTRE_Z = 0.365
CURVED_STATIONS = 48
ARM_POLE_Y = 0.19
ARM_POLE_HEIGHT = 0.3

PORTRAIT_WIDTH = 0.364
PORTRAIT_HEIGHT = 0.614
PORTRAIT_THICKNESS = 0.02
PORTRAIT_BEZEL = 0.006
PORTRAIT_LOW = 0.07

LAPTOP_WIDTH = 0.3126
LAPTOP_DEPTH = 0.2212
LAPTOP_BASE = 0.0105
LAPTOP_LID = 0.005
LAPTOP_OPEN = math.radians(110)
LAPTOP_CORNER = 0.011
KEY_PITCH = 0.019
ROW_PITCH = 0.0182
WELL_MARGIN = 0.014
KEY_GAP = 0.0028
TRACKPAD = (0.131, 0.08)
TRACKPAD_FRONT = 0.007
SCREEN_CORNER = 0.0075
NOTCH = (0.026, 0.0054)
NOTCH_CORNER = 0.0018
KEY_ROWS = [
    [1.5] + [1.0] * 12 + [1.0],
    [1.0] * 13 + [1.5],
    [1.5] + [1.0] * 13,
    [1.8] + [1.0] * 11 + [1.7],
    [2.3] + [1.0] * 10 + [2.2],
    [1.0, 1.0, 1.0, 1.25, 5.0, 1.25, 1.0, 1.0, 1.0, 1.0],
]
KEY_LABELS = [
    ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', ''],
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'delete'],
    ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
    ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'return'],
    ['shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'shift'],
    ['fn', 'ctrl', 'opt', 'cmd', '', 'cmd', 'opt', '<', '^', '>'],
]
LEGEND_SIZE = 0.0052
WORD_SIZE = 0.0027


def curved_point(angle, depth, z):
    return Vector(((CURVE_RADIUS + depth) * math.sin(angle), (CURVE_RADIUS + depth) * math.cos(angle) - CURVE_RADIUS, z))


def add_curved_panel(part):
    half = CURVED_ARC / 2 / CURVE_RADIUS
    section = rounded_rect(0.0, CURVED_CENTRE_Z, CURVED_THICKNESS / 2, CURVED_HEIGHT / 2, 0.006, corner=5)
    rings = []
    for station in range(CURVED_STATIONS + 1):
        angle = -half + 2 * half * station / CURVED_STATIONS
        rings.append([curved_point(angle, depth, z) for depth, z in section])
    part.loft(rings, lambda r, c: 'plastic_matte_black')
    screen_half = CURVED_SCREEN_ARC / 2 / CURVE_RADIUS
    low = CURVED_CENTRE_Z + 0.004 - CURVED_SCREEN_HEIGHT / 2
    high = low + CURVED_SCREEN_HEIGHT
    front = -CURVED_THICKNESS / 2 - 0.0004
    for station in range(CURVED_STATIONS):
        a0 = -screen_half + 2 * screen_half * station / CURVED_STATIONS
        a1 = -screen_half + 2 * screen_half * (station + 1) / CURVED_STATIONS
        middle = (a0 + a1) / 2
        u0, u1 = station / CURVED_STATIONS, (station + 1) / CURVED_STATIONS
        part.poly(
            [curved_point(a0, front, low), curved_point(a1, front, low), curved_point(a1, front, high), curved_point(a0, front, high)],
            'screen_wide',
            outward=(-math.sin(middle), -math.cos(middle), 0.0),
            uv=[(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)],
        )


def add_monitor_arm(part, head, pole_y):
    metal = 'aluminium_silver'
    joint = 'plastic_matte_black'
    part.revolve((0.0, pole_y, 0.0), 'z', [
        (0.001, 0.0, metal),
        (0.058, 0.0, metal),
        (0.06, 0.003, metal),
        (0.06, 0.011, metal),
        (0.056, 0.014, metal),
        (0.001, 0.014, metal),
    ], segments=48)
    part.tube([(0.0, pole_y, 0.012), (0.0, pole_y, ARM_POLE_HEIGHT)], 0.0175, metal, sides=40)
    shoulder = Vector((0.0, pole_y, ARM_POLE_HEIGHT - 0.05))
    elbow = Vector((-0.2, pole_y - 0.05, ARM_POLE_HEIGHT - 0.05))
    wrist = Vector((head.x, head.y + 0.075, head.z))
    part.tube([shoulder - Vector((0, 0, 0.03)), shoulder + Vector((0, 0, 0.03))], 0.026, joint, sides=40)
    part.beam(shoulder, elbow, 0.044, 0.03, metal, radius=0.008)
    part.tube([elbow - Vector((0, 0, 0.026)), elbow + Vector((0, 0, 0.05))], 0.024, joint, sides=40)
    upper_start = elbow + Vector((0, 0, 0.035))
    part.beam(upper_start, wrist, 0.05, 0.04, metal, radius=0.01)
    part.tube([wrist - Vector((0, 0, 0.03)), wrist + Vector((0, 0, 0.03))], 0.022, joint, sides=40)
    part.beam(wrist, Vector((head.x, head.y + 0.03, head.z)), 0.04, 0.04, joint, radius=0.008)
    part.tube([(head.x - 0.03, head.y + 0.03, head.z), (head.x + 0.03, head.y + 0.03, head.z)], 0.02, joint, sides=40)
    part.rounded_box((head.x, head.y + 0.006, head.z), (0.115, 0.008, 0.115), metal, radius=0.003, segments=2)


def build_curved_monitor(collection):
    monitor = Part('curved_monitor')
    add_curved_panel(monitor)
    back = CURVED_THICKNESS / 2
    monitor.rounded_box((0.0, back + 0.014, CURVED_CENTRE_Z), (0.38, 0.03, 0.23), 'plastic_matte_black', radius=0.012, segments=4)
    monitor.rounded_box((0.0, back - 0.004, CURVED_CENTRE_Z - CURVED_HEIGHT / 2 + 0.012), (0.05, 0.004, 0.004), 'aluminium_silver', radius=0.0015, segments=2)
    add_monitor_arm(monitor, Vector((0.0, back + 0.029, CURVED_CENTRE_Z)), ARM_POLE_Y)
    top = CURVED_CENTRE_Z + CURVED_HEIGHT / 2
    monitor.tube([(-0.23, -0.03, top + 0.02), (0.23, -0.03, top + 0.02)], 0.011, 'steel_painted_black', sides=28)
    monitor.rounded_box((0.0, -0.034, top + 0.0098), (0.42, 0.008, 0.002), 'lamp_warm', radius=0.0008, segments=1)
    monitor.rounded_box((0.0, 0.0, top + 0.011), (0.05, 0.05, 0.022), 'plastic_matte_black', radius=0.006, segments=3)
    monitor.rounded_box((0.0, 0.034, top - 0.012), (0.04, 0.03, 0.05), 'plastic_matte_black', radius=0.008, segments=3)
    monitor.rounded_box((CURVED_ARC / 2 - 0.05, -0.0565, CURVED_CENTRE_Z - CURVED_HEIGHT / 2 + 0.005), (0.006, 0.0006, 0.0014), 'led_cyan', radius=0.0002, segments=1)
    return [monitor.finish(collection)]


def build_vertical_monitor(collection):
    monitor = Part('vertical_monitor')
    centre_z = PORTRAIT_LOW + PORTRAIT_HEIGHT / 2
    monitor.rounded_box((0.0, 0.0, centre_z), (PORTRAIT_WIDTH, PORTRAIT_THICKNESS, PORTRAIT_HEIGHT), 'plastic_matte_black', radius=0.004, segments=3)
    front = -PORTRAIT_THICKNESS / 2 - 0.0004
    half_w = PORTRAIT_WIDTH / 2 - PORTRAIT_BEZEL
    low = PORTRAIT_LOW + PORTRAIT_BEZEL
    high = PORTRAIT_LOW + PORTRAIT_HEIGHT - PORTRAIT_BEZEL
    monitor.poly(
        [(-half_w, front, low), (half_w, front, low), (half_w, front, high), (-half_w, front, high)],
        'screen_tall',
        outward=(0, -1, 0),
        uv=[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
    )
    monitor.rounded_box((PORTRAIT_WIDTH / 2 - 0.03, front, PORTRAIT_LOW + 0.003), (0.006, 0.0006, 0.0014), 'led_cyan', radius=0.0002, segments=1)
    back = PORTRAIT_THICKNESS / 2
    monitor.rounded_box((0.0, back + 0.011, centre_z), (0.2, 0.024, 0.3), 'plastic_matte_black', radius=0.01, segments=4)
    monitor.rounded_box((0.0, back + 0.03, centre_z), (0.11, 0.014, 0.11), 'aluminium_silver', radius=0.004, segments=3)
    neck_y = back + 0.045
    monitor.rounded_box((0.0, neck_y, (centre_z + 0.06) / 2 + 0.004), (0.06, 0.016, centre_z + 0.05), 'aluminium_silver', radius=0.006, segments=3)
    monitor.slab(0.0, neck_y - 0.045, 0.12, 0.095, 0.03, [
        (0.0, 0.002, 'aluminium_silver'),
        (0.002, 0.0, 'aluminium_silver'),
        (0.008, 0.0, 'aluminium_silver'),
        (0.01, 0.002, 'aluminium_silver'),
    ], corner=10)
    return [monitor.finish(collection)]


def add_keyboard(part, top_z):
    well_width = 14.5 * KEY_PITCH
    well_depth = len(KEY_ROWS) * ROW_PITCH
    well_back = LAPTOP_DEPTH / 2 - WELL_MARGIN
    part.rounded_box((0.0, well_back - well_depth / 2, top_z + 0.0001), (well_width + 0.004, well_depth + 0.004, 0.0004), 'plastic_matte_black', radius=0.0001, segments=1)
    for row, widths in enumerate(KEY_ROWS):
        scale = 14.5 / sum(widths)
        y = well_back - (row + 0.5) * ROW_PITCH
        x = -well_width / 2
        for units, label in zip(widths, KEY_LABELS[row]):
            span = units * scale * KEY_PITCH
            part.rounded_box((x + span / 2, y, top_z + 0.0008), (span - KEY_GAP, ROW_PITCH - KEY_GAP, 0.001), 'key_black', radius=0.0004, segments=2)
            if label:
                size = LEGEND_SIZE if len(label) == 1 else WORD_SIZE
                part.text(label, Matrix.Translation((x + span / 2, y, top_z + 0.00135)), size, 'legend_backlit')
            x += span


def build_macbook(collection):
    laptop = Part('macbook')
    aluminium = 'aluminium_anodised'
    laptop.slab(0, 0, LAPTOP_WIDTH / 2, LAPTOP_DEPTH / 2, LAPTOP_CORNER, [
        (0.0, 0.004, aluminium),
        (0.0012, 0.0012, aluminium),
        (0.0035, 0.0, aluminium),
        (LAPTOP_BASE - 0.0008, 0.0, aluminium),
        (LAPTOP_BASE, 0.0008, aluminium),
    ], corner=10)
    add_keyboard(laptop, LAPTOP_BASE)
    well_centre = LAPTOP_DEPTH / 2 - WELL_MARGIN - len(KEY_ROWS) * ROW_PITCH / 2
    for side in (-1, 1):
        laptop.rounded_box((side * (14.5 * KEY_PITCH / 2 + 0.0105), well_centre, LAPTOP_BASE + 0.0001), (0.007, len(KEY_ROWS) * ROW_PITCH * 0.86, 0.0003), 'plastic_matte_black', radius=0.0001, segments=1)
    for side, ports in ((-1, [(0.085, 0.014), (0.062, 0.009), (0.045, 0.009)]), (1, [(0.085, 0.016), (0.058, 0.009), (0.03, 0.02)])):
        for y, span in ports:
            laptop.rounded_box((side * (LAPTOP_WIDTH / 2 - 0.0002), y, 0.0058), (0.0008, span, 0.0034), 'plastic_matte_black', radius=0.0003, segments=1)
    laptop.rounded_box((0.0, -LAPTOP_DEPTH / 2 + TRACKPAD_FRONT + TRACKPAD[1] / 2, LAPTOP_BASE + 0.0001), (TRACKPAD[0], TRACKPAD[1], 0.0004), 'glass_trackpad', radius=0.0001, segments=1)
    hinge = Vector((0.0, LAPTOP_DEPTH / 2 - 0.004, LAPTOP_BASE + 0.0045))
    mark = laptop.mark()
    laptop.slab(0, -LAPTOP_DEPTH / 2, LAPTOP_WIDTH / 2, LAPTOP_DEPTH / 2, LAPTOP_CORNER, [
        (0.0, 0.0006, aluminium),
        (0.0008, 0.0, aluminium),
        (LAPTOP_LID - 0.001, 0.0, aluminium),
        (LAPTOP_LID, 0.0012, aluminium),
    ], corner=10)
    inner = -0.0003
    bezel = 0.0035
    laptop.slab(0, -LAPTOP_DEPTH / 2, LAPTOP_WIDTH / 2 - 0.0012, LAPTOP_DEPTH / 2 - 0.0012, LAPTOP_CORNER - 0.001, [
        (inner, 0.0, 'bezel_black'),
        (0.0002, 0.0, 'bezel_black'),
    ], corner=10)
    half_w = LAPTOP_WIDTH / 2 - bezel - 0.0012
    near = -LAPTOP_DEPTH + bezel + 0.0012
    far = -0.011
    screen_z = inner - 0.0003
    outline = rounded_rect(0.0, (near + far) / 2, half_w, (far - near) / 2, SCREEN_CORNER, corner=6)
    laptop.poly(
        [(x, y, screen_z) for x, y in outline],
        'screen_code',
        outward=(0, 0, -1),
        uv=[((x + half_w) / (2 * half_w), (far - y) / (far - near)) for x, y in outline],
    )
    notch_z = screen_z - 0.0002
    notch = [(x, y) for x, y in rounded_rect(0.0, near, NOTCH[0] / 2, NOTCH[1], NOTCH_CORNER, corner=5) if y > near]
    notch += [(-NOTCH[0] / 2, near - 0.001), (NOTCH[0] / 2, near - 0.001)]
    laptop.poly([(x, y, notch_z) for x, y in notch], 'bezel_black', outward=(0, 0, -1))
    laptop.transform_since(mark, Matrix.Translation(hinge) @ Matrix.Rotation(-LAPTOP_OPEN, 4, 'X'))
    laptop.tube([(-LAPTOP_WIDTH / 2 + 0.03, hinge.y, hinge.z - 0.001), (LAPTOP_WIDTH / 2 - 0.03, hinge.y, hinge.z - 0.001)], 0.0042, 'plastic_matte_black', sides=24)
    return [laptop.finish(collection)]
