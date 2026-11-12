import math

from mathutils import Matrix, Vector

from kit import Part, rounded_rect, smooth_path, smooth_table

UNIT = 0.01905
BOARD_UNITS = 16
BOARD_WIDTH = 0.323
BOARD_DEPTH = 0.143
CASE_HEIGHT = 0.021
TYPING_ANGLE = math.radians(5)
CAP_GAP = 0.0012
ROW_HEIGHTS = [0.0098, 0.009, 0.0082, 0.0078, 0.0082, 0.0086]
KNOB_UNITS = 2
DARK, LIGHT = 'legend_ink', 'legend_lit'
SCHEMES = {
    'ice': {
        'case': 'plastic_matte_white', 'band': 'keycap_grey', 'knob': 'aluminium_silver',
        'tones': {'w': ('keycap_white', DARK), 'g': ('keycap_grey', LIGHT), 'k': ('keycap_black', LIGHT), 's': ('keycap_white', DARK)},
    },
    'graphite': {
        'case': 'plastic_matte_black', 'band': 'keycap_graphite', 'knob': 'steel_painted_black',
        'tones': {'w': ('keycap_graphite', LIGHT), 'g': ('keycap_charcoal', LIGHT), 'k': ('keycap_grey', DARK), 's': ('keycap_charcoal', LIGHT)},
    },
    'sage': {
        'case': 'case_periwinkle', 'band': 'keycap_white', 'knob': 'aluminium_silver',
        'tones': {'w': ('keycap_white', DARK), 'g': ('keycap_blue_grey', LIGHT), 'k': ('keycap_sage', LIGHT), 's': ('keycap_sage', LIGHT)},
    },
    'sky': {
        'case': 'plastic_matte_white', 'band': 'keycap_sky', 'knob': 'aluminium_silver',
        'tones': {'w': ('keycap_white', DARK), 'g': ('keycap_sky', DARK), 'k': ('keycap_navy', LIGHT), 's': ('keycap_navy', LIGHT)},
    },
    'bee': {
        'case': 'plastic_matte_black', 'band': 'keycap_yellow', 'knob': 'steel_painted_black',
        'tones': {'w': ('keycap_navy', LIGHT), 'g': ('keycap_charcoal', LIGHT), 'k': ('keycap_yellow', DARK), 's': ('keycap_yellow', DARK)},
    },
}
KEY_ROWS = [
    [('esc', 1, 'k')] + [('F{}'.format(n), 1, 'g' if 5 <= n <= 8 else 'w') for n in range(1, 13)] + [('del', 1, 'g')],
    [(c, 1, 'w') for c in '`1234567890-='] + [('back', 2, 'g'), ('home', 1, 'g')],
    [('tab', 1.5, 'g')] + [(c, 1, 'w') for c in 'QWERTYUIOP[]'] + [('\\', 1.5, 'w'), ('pgup', 1, 'g')],
    [('caps', 1.75, 'g')] + [(c, 1, 'w') for c in "ASDFGHJKL;'"] + [('enter', 2.25, 'k'), ('pgdn', 1, 'g')],
    [('shift', 2.25, 'g')] + [(c, 1, 'w') for c in 'ZXCVBNM,./'] + [('shift', 1.75, 'g'), ('^', 1, 'k'), ('end', 1, 'g')],
    [('ctrl', 1.25, 'g'), ('win', 1.25, 'g'), ('alt', 1.25, 'g'), ('', 6.25, 's'), ('alt', 1, 'g'), ('fn', 1, 'g'), ('ctrl', 1, 'g'), ('<', 1, 'k'), ('v', 1, 'k'), ('>', 1, 'k')],
]
MAT_WIDTH = 0.9
MAT_DEPTH = 0.4
MAT_THICKNESS = 0.004
MOUSE_LENGTH = 0.125
MOUSE_WIDTH = [(0.0, 0.01), (0.04, 0.034), (0.12, 0.054), (0.4, 0.064), (0.72, 0.06), (0.92, 0.05), (0.98, 0.036), (1.0, 0.014)]
MOUSE_HEIGHT = [(0.0, 0.004), (0.05, 0.018), (0.18, 0.033), (0.42, 0.04), (0.7, 0.032), (0.9, 0.02), (0.97, 0.012), (1.0, 0.004)]
MOUSE_STATIONS = 72
MOUSE_AROUND = 28
MOUSE_LIFT = 0.0006
MIC_RADIUS = 0.027


def add_keycap(part, x, y, width, depth, low, height, material):
    rings = []
    for lift, inset, radius in ((0.0, 0.0, 0.0012), (height * 0.55, 0.0011, 0.0018), (height * 0.93, 0.0024, 0.0026), (height, 0.0032, 0.0022)):
        outline = rounded_rect(x, y, width / 2 - inset, depth / 2 - inset * 0.8, radius, corner=3)
        rings.append([Vector((px, py, low + lift)) for px, py in outline])
    part.loft(rings, lambda r, c: material)


def build_keyboard(collection, name, scheme):
    board = Part(name)
    case = scheme['case']
    mark = board.mark()
    board.slab(0, 0, BOARD_WIDTH / 2, BOARD_DEPTH / 2, 0.012, [
        (0.0, 0.004, case),
        (0.004, 0.0, case),
        (CASE_HEIGHT - 0.002, 0.0, case),
        (CASE_HEIGHT, 0.002, case),
    ], corner=8)
    plate_w = BOARD_UNITS * UNIT + 0.002
    plate_d = len(KEY_ROWS) * UNIT + 0.002
    board.rounded_box((0.0, 0.0, CASE_HEIGHT + 0.0002), (plate_w, plate_d, 0.0006), 'key_glow', radius=0.0002, segments=1)
    board.rounded_box((-0.09, BOARD_DEPTH / 2 - 0.001, 0.012), (0.012, 0.004, 0.0048), 'plastic_matte_black', radius=0.0015, segments=2)
    for side in (-1, 1):
        board.rounded_box((side * (BOARD_WIDTH / 2 - 0.0004), 0.0, 0.0105), (0.0012, BOARD_DEPTH - 0.04, 0.003), scheme['band'], radius=0.0004, segments=1)
    stem = CASE_HEIGHT + 0.0035
    back = len(KEY_ROWS) * UNIT / 2
    left = -BOARD_UNITS * UNIT / 2
    front = -BOARD_DEPTH / 2
    slope = math.tan(TYPING_ANGLE)

    def tilt(co):
        return Vector((co.x, co.y, co.z + (co.y - front) * slope * min(co.z / 0.004, 1.0)))

    keys_built = []
    for row, keys in enumerate(KEY_ROWS):
        y = back - (row + 0.5) * UNIT
        x = left + (KNOB_UNITS * UNIT if row == 0 else 0.0)
        for column, (label, units, tone) in enumerate(keys):
            span = units * UNIT
            cap, legend = scheme['tones'][tone]
            key = Part('{}_key_{}_{}'.format(name, row, column))
            add_keycap(key, x + span / 2, y, span - CAP_GAP, UNIT - CAP_GAP, stem, ROW_HEIGHTS[row], cap)
            if label:
                size = 0.0056 if len(label) == 1 else 0.003
                key.text(label, Matrix.Translation((x + span / 2, y, stem + ROW_HEIGHTS[row] + 0.00006)), size, legend)
            key.deform_since(set(), tilt)
            ob = key.finish(collection)
            ob['key'] = label.lower() if label else 'space'
            keys_built.append(ob)
            x += span
    board.revolve((left + KNOB_UNITS * UNIT / 2, back - UNIT / 2, CASE_HEIGHT), 'z', [
        (0.001, 0.0, scheme['knob']),
        (0.0125, 0.0, scheme['knob']),
        (0.0125, 0.0115, scheme['knob']),
        (0.0112, 0.013, scheme['knob']),
        (0.001, 0.013, scheme['knob']),
    ], segments=40)
    board.deform_since(mark, tilt)
    return [board.finish(collection)] + keys_built


def build_keyboard_ice(collection):
    return build_keyboard(collection, 'keyboard_ice', SCHEMES['ice'])


def build_keyboard_graphite(collection):
    return build_keyboard(collection, 'keyboard_graphite', SCHEMES['graphite'])


def build_keyboard_sage(collection):
    return build_keyboard(collection, 'keyboard_sage', SCHEMES['sage'])


def build_keyboard_sky(collection):
    return build_keyboard(collection, 'keyboard_sky', SCHEMES['sky'])


def build_keyboard_bee(collection):
    return build_keyboard(collection, 'keyboard_bee', SCHEMES['bee'])


def build_deskmat(collection):
    mat = Part('deskmat')
    mat.slab(0, 0, MAT_WIDTH / 2, MAT_DEPTH / 2, 0.006, [
        (0.0, 0.0012, 'rubber_black'),
        (0.0012, 0.0, 'rubber_black'),
        (MAT_THICKNESS - 0.0008, 0.0, 'fabric_dark'),
        (MAT_THICKNESS, 0.0012, 'fabric_dark'),
    ], corner=8)
    half_w, half_d = MAT_WIDTH / 2 - 0.004, MAT_DEPTH / 2 - 0.004
    top = MAT_THICKNESS + 0.00015
    mat.poly(
        [(-half_w, -half_d, top), (half_w, -half_d, top), (half_w, half_d, top), (-half_w, half_d, top)],
        'deskmat_print',
        outward=(0, 0, 1),
        uv=[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
    )
    stitch = rounded_rect(0.0, 0.0, MAT_WIDTH / 2 - 0.0022, MAT_DEPTH / 2 - 0.0022, 0.0045, corner=8)
    mat.tube([(x, y, MAT_THICKNESS - 0.0003) for x, y in stitch], 0.0009, 'fabric_dark', sides=6, closed=True)
    return [mat.finish(collection)]


def mouse_ring(t):
    y = -MOUSE_LENGTH / 2 + MOUSE_LENGTH * t
    half = smooth_table(MOUSE_WIDTH, t) / 2
    height = smooth_table(MOUSE_HEIGHT, t)
    ring = []
    for step in range(MOUSE_AROUND + 1):
        angle = math.pi * step / MOUSE_AROUND
        c, s = math.cos(angle), math.sin(angle)
        ring.append(Vector((half * math.copysign(abs(c) ** 0.8, c), y, MOUSE_LIFT +height * abs(s) ** 0.62)))
    return ring


def build_mouse(collection):
    mouse = Part('mouse')
    rings = [mouse_ring(0.5 - 0.5 * math.cos(math.pi * station / MOUSE_STATIONS)) for station in range(MOUSE_STATIONS + 1)]
    mouse.loft(rings, lambda r, c: 'plastic_matte_white')
    wheel_t = 0.76
    wheel_y = -MOUSE_LENGTH / 2 + MOUSE_LENGTH * wheel_t
    wheel_z = smooth_table(MOUSE_HEIGHT, wheel_t) - 0.0075
    mouse.rounded_box((0.0, wheel_y, wheel_z + 0.002), (0.0105, 0.03, 0.008), 'plastic_matte_black', radius=0.003, segments=3)
    mouse.revolve((0.0, wheel_y, wheel_z), 'x', [
        (0.004, -0.0036, 'rubber_black'),
        (0.0105, -0.0036, 'rubber_black'),
        (0.0115, -0.002, 'rubber_black'),
        (0.0115, 0.002, 'rubber_black'),
        (0.0105, 0.0036, 'rubber_black'),
        (0.004, 0.0036, 'rubber_black'),
    ], segments=32)
    seam = Vector((0.0, 0.0, 0.0003))
    centre = [mouse_ring(0.86 + 0.09 * step / 8)[MOUSE_AROUND // 2] + seam for step in range(9)]
    mouse.tube(centre, 0.0006, 'plastic_matte_black', sides=6)
    mouse.tube([point + seam for point in mouse_ring(0.5)[2:MOUSE_AROUND - 1]], 0.0006, 'plastic_matte_black', sides=6)
    for column in (5, MOUSE_AROUND - 5):
        mouse.tube([mouse_ring(0.5 + 0.38 * step / 14)[column] + seam for step in range(15)], 0.0006, 'plastic_matte_black', sides=6)
    mouse.tube([point + seam for point in mouse_ring(0.12)[9:MOUSE_AROUND - 8]], 0.0014, 'led_pink', sides=8)
    for index, t in enumerate((0.42, 0.58)):
        y = -MOUSE_LENGTH / 2 + MOUSE_LENGTH * t
        half = smooth_table(MOUSE_WIDTH, t) / 2
        mouse.rounded_box((-half + 0.0012, y, 0.019), (0.004, 0.017, 0.0065), 'keycap_grey', radius=0.0018, segments=3)
    mouse.rounded_box((0.0, -MOUSE_LENGTH / 2 + MOUSE_LENGTH * 0.6, MOUSE_LIFT + smooth_table(MOUSE_HEIGHT, 0.6) - 0.0004), (0.006, 0.01, 0.0016), 'plastic_matte_black', radius=0.0006, segments=2)
    return [mouse.finish(collection)]


def build_microphone(collection):
    mic = Part('microphone')
    metal = 'steel_painted_black'
    mic.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, metal),
        (0.047, 0.0, metal),
        (0.05, 0.003, metal),
        (0.05, 0.012, metal),
        (0.046, 0.016, metal),
        (0.001, 0.016, metal),
    ], segments=48)
    mic.tube([(0.0, 0.0, 0.014), (0.0, 0.0, 0.16)], 0.014, metal, sides=32)
    shoulder = Vector((0.0, 0.0, 0.14))
    elbow = Vector((-0.02, -0.2, 0.66))
    wrist = Vector((-0.36, -0.34, 0.34))
    for joint, radius in ((shoulder, 0.022), (elbow, 0.019), (wrist, 0.016)):
        mic.tube([joint - Vector((0, 0, 0.022)), joint + Vector((0, 0, 0.022))], radius, 'plastic_matte_black', sides=32)
    mic.beam(shoulder, elbow, 0.03, 0.024, metal, radius=0.007)
    mic.beam(elbow, wrist, 0.028, 0.022, metal, radius=0.007)
    head = wrist + Vector((0.0, 0.0, -0.06))
    mic.tube([wrist, head], 0.007, metal, sides=20)
    body_back = head + Vector((0.0, 0.07, -0.012))
    body_front = head + Vector((0.0, -0.075, -0.012))
    mic.tube([body_back, body_front], MIC_RADIUS, metal, sides=40)
    mic.tube([head + Vector((-MIC_RADIUS - 0.006, 0.0, -0.012)), head + Vector((MIC_RADIUS + 0.006, 0.0, -0.012))], 0.006, 'steel_brushed', sides=20)
    for side in (-1, 1):
        mic.beam(head + Vector((side * (MIC_RADIUS + 0.004), 0.0, -0.012)), head + Vector((side * (MIC_RADIUS + 0.004), 0.0, 0.0)), 0.012, 0.004, metal, radius=0.0015, up=(1.0, 0.0, 0.0))
    foam_centre = body_front + Vector((0.0, -0.03, 0.0))
    mic.revolve(foam_centre, 'y', [
        (0.004, -0.045, 'foam_black'),
        (0.022, -0.04, 'foam_black'),
        (0.032, -0.026, 'foam_black'),
        (0.035, 0.0, 'foam_black'),
        (0.035, 0.03, 'foam_black'),
        (0.031, 0.036, 'foam_black'),
        (0.004, 0.036, 'foam_black'),
    ], segments=40)
    ring = [(MIC_RADIUS, 0.0, 'led_pink'), (MIC_RADIUS + 0.0016, 0.0, 'led_pink'), (MIC_RADIUS + 0.0016, 0.005, 'led_pink'), (MIC_RADIUS, 0.005, 'led_pink'), (MIC_RADIUS, 0.0, 'led_pink')]
    mic.revolve(body_front + Vector((0.0, 0.012, 0.0)), 'y', ring, segments=40, cap=False)
    mic.revolve(body_back, 'y', [
        (0.001, 0.0, 'plastic_matte_black'),
        (0.012, 0.0, 'plastic_matte_black'),
        (0.012, 0.008, 'plastic_matte_black'),
        (0.001, 0.008, 'plastic_matte_black'),
    ], segments=24)
    cable = smooth_path([body_back, body_back + Vector((0.0, 0.03, 0.01)), wrist + Vector((0.01, 0.03, 0.03)), wrist + Vector((0.02, 0.0, 0.012))], steps=6)
    mic.tube(cable, 0.003, 'rubber_black', sides=10)
    return [mic.finish(collection)]
