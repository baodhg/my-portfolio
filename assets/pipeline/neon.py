from mathutils import Vector

from kit import Part, smooth_path

X_HEIGHT = 0.11
SLANT = 0.22
TUBE = 0.006
STEPS = 14
RELAX_PASSES = 10
CROSSING_GAP = 30
LIFT_BLUR = 8
LIFT = 2.4 * TUBE
SIGN_LOW = 0.42
WALL_GAP = 0.022
PANEL_MARGIN = 0.075
PANEL_THICKNESS = 0.006
BOWL = [(0.55, 0.9), (0.3, 1.0), (0.05, 0.75), (0.0, 0.4), (0.12, 0.08), (0.35, 0.03), (0.58, 0.35)]
SCRIPT = [
    (0.98, [(-0.12, 0.1), (0.1, 0.9), (0.18, 1.7), (0.1, 2.0), (0.0, 1.6), (0.0, 0.4), (0.1, 0.05), (0.35, 0.0), (0.6, 0.25), (0.62, 0.6), (0.45, 0.85), (0.25, 0.75), (0.5, 0.75)]),
    (1.14, BOWL + [(0.62, 0.95), (0.62, 0.35), (0.7, 0.08)]),
    (1.1, [(0.5, 0.95), (0.25, 1.0), (0.03, 0.7), (0.03, 0.3), (0.25, 0.02), (0.5, 0.1), (0.62, 0.45), (0.55, 0.85), (0.4, 0.98), (0.6, 0.85)]),
    (1.02, BOWL + [(0.64, 1.2), (0.66, 2.0), (0.64, 1.2), (0.62, 0.35), (0.7, 0.08)]),
    (1.02, [(0.1, 0.9), (0.2, 1.7), (0.12, 2.0), (0.02, 1.6), (0.0, 0.5), (0.0, 0.0), (0.02, 0.5), (0.2, 0.9), (0.42, 0.95), (0.55, 0.7), (0.56, 0.25), (0.66, 0.05)]),
    (1.02, BOWL + [(0.62, 0.95), (0.62, 0.0), (0.58, -0.6), (0.4, -0.88), (0.15, -0.8), (0.1, -0.5), (0.4, -0.15), (0.85, 0.15)]),
]


def script_points():
    points, cursor = [], 0.0
    for advance, stroke in SCRIPT:
        points.extend((cursor + x + SLANT * z, z) for x, z in stroke)
        cursor += advance
    return points


def relax(path, passes=RELAX_PASSES):
    points = [point.copy() for point in path]
    for _ in range(passes):
        points = [points[0]] + [(points[i - 1] + points[i] * 2 + points[i + 1]) / 4 for i in range(1, len(points) - 1)] + [points[-1]]
    return points


def crossing_lift(path):
    reach = (2.3 * TUBE) ** 2
    raised = [0.0] * len(path)
    for index, point in enumerate(path):
        for earlier in range(0, index - CROSSING_GAP):
            other = path[earlier]
            if (point.x - other.x) ** 2 + (point.z - other.z) ** 2 < reach:
                raised[index] = 1.0
                break
    for _ in range(LIFT_BLUR):
        raised = [max(raised[max(i - 1, 0)], raised[i], raised[min(i + 1, len(raised) - 1)]) for i in range(len(raised))]
    for _ in range(LIFT_BLUR * 3):
        raised = [(raised[max(i - 1, 0)] + raised[i] * 2 + raised[min(i + 1, len(raised) - 1)]) / 4 for i in range(len(raised))]
    return raised


def build_neon_sign(collection):
    sign = Part('neon_sign')
    outline = script_points()
    low_x = min(x for x, _ in outline)
    high_x = max(x for x, _ in outline)
    low_z = min(z for _, z in outline)
    high_z = max(z for _, z in outline)
    width = (high_x - low_x) * X_HEIGHT
    panel_w = width + 2 * PANEL_MARGIN
    panel_h = (high_z - low_z) * X_HEIGHT + 2 * PANEL_MARGIN
    panel_z = SIGN_LOW + panel_h / 2
    baseline = SIGN_LOW + PANEL_MARGIN - low_z * X_HEIGHT
    tube_y = -PANEL_THICKNESS / 2 - 0.016
    flat = relax(smooth_path([((x - (low_x + high_x) / 2) * X_HEIGHT, tube_y, baseline + z * X_HEIGHT) for x, z in outline], steps=STEPS))
    lift = crossing_lift(flat)
    path = [Vector((point.x, tube_y - lift[index] * LIFT, point.z)) for index, point in enumerate(flat)]
    sign.tube(path, TUBE, 'neon_pink', sides=20)
    for index in range(STEPS * 2, len(path) - STEPS, STEPS * 5):
        if lift[index] < 0.05:
            point = path[index]
            sign.tube([(point.x, tube_y + TUBE * 0.6, point.z), (point.x, -PANEL_THICKNESS / 2, point.z)], 0.0025, 'glass_clear', sides=10)
    sign.slab_y(0.0, panel_z, panel_w / 2, panel_h / 2, 0.03, [
        (-PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
        (-PANEL_THICKNESS / 2 + 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2 - 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
    ], corner=8)
    for side in (-1, 1):
        x = side * (panel_w / 2 - 0.03)
        for z in (SIGN_LOW + 0.03, SIGN_LOW + panel_h - 0.03):
            sign.tube([(x, -PANEL_THICKNESS / 2 - 0.005, z), (x, WALL_GAP, z)], 0.007, 'steel_brushed', sides=20)
            sign.tube([(x, -PANEL_THICKNESS / 2 - 0.008, z), (x, -PANEL_THICKNESS / 2 - 0.004, z)], 0.0095, 'steel_brushed', sides=24)
    start = path[0]
    drop_x = -panel_w / 2 + 0.06
    cable = smooth_path([start, (start.x - 0.015, -0.006, start.z - 0.05), (drop_x, 0.006, SIGN_LOW - 0.02), (drop_x, WALL_GAP - 0.004, SIGN_LOW - 0.12), (drop_x, WALL_GAP - 0.004, 0.06), (drop_x, WALL_GAP - 0.004, 0.0)], steps=6)
    sign.tube(cable, 0.003, 'rubber_black', sides=10)
    sign.rounded_box((drop_x, WALL_GAP - 0.006, SIGN_LOW - 0.2), (0.016, 0.012, 0.045), 'plastic_matte_black', radius=0.004, segments=3)
    return [sign.finish(collection)]
