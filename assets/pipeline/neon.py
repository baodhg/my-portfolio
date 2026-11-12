from kit import Part, smooth_path

X_HEIGHT = 0.11
SLANT = 0.22
TUBE = 0.0075
SIGN_LOW = 1.05
PANEL_MARGIN = 0.075
PANEL_THICKNESS = 0.006
BOWL = [(0.55, 0.9), (0.3, 1.0), (0.05, 0.75), (0.0, 0.4), (0.12, 0.08), (0.35, 0.03), (0.58, 0.35)]
SCRIPT = [
    (0.98, [(-0.12, 0.1), (0.1, 0.9), (0.18, 1.7), (0.1, 2.0), (0.0, 1.6), (0.0, 0.4), (0.1, 0.05), (0.35, 0.0), (0.6, 0.25), (0.62, 0.6), (0.45, 0.85), (0.25, 0.75), (0.5, 0.75)]),
    (1.02, BOWL + [(0.62, 0.95), (0.62, 0.35), (0.7, 0.08)]),
    (1.02, [(0.5, 0.95), (0.25, 1.0), (0.03, 0.7), (0.03, 0.3), (0.25, 0.02), (0.5, 0.1), (0.62, 0.45), (0.55, 0.85), (0.4, 0.98), (0.6, 0.85)]),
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
    path = smooth_path([((x - (low_x + high_x) / 2) * X_HEIGHT, tube_y, baseline + z * X_HEIGHT) for x, z in outline], steps=6)
    sign.tube(path, TUBE, 'neon_pink', sides=14)
    for index in range(0, len(path), 24):
        point = path[index]
        sign.tube([(point.x, tube_y + TUBE * 0.6, point.z), (point.x, -PANEL_THICKNESS / 2, point.z)], 0.003, 'steel_brushed', sides=10)
    sign.slab_y(0.0, panel_z, panel_w / 2, panel_h / 2, 0.03, [
        (-PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
        (-PANEL_THICKNESS / 2 + 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2 - 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
    ], corner=8)
    for side in (-1, 1):
        x = side * (panel_w / 2 - 0.045)
        sign.tube([(x, 0.014, 0.012), (x, 0.014, SIGN_LOW + panel_h - 0.03)], 0.009, 'steel_painted_black', sides=24)
        sign.revolve((x, 0.014, 0.0), 'z', [
            (0.001, 0.0, 'steel_painted_black'),
            (0.085, 0.0, 'steel_painted_black'),
            (0.09, 0.004, 'steel_painted_black'),
            (0.09, 0.01, 'steel_painted_black'),
            (0.084, 0.014, 'steel_painted_black'),
            (0.001, 0.014, 'steel_painted_black'),
        ], segments=48)
        for z in (SIGN_LOW + 0.04, SIGN_LOW + panel_h - 0.04):
            sign.tube([(x, -PANEL_THICKNESS / 2 - 0.004, z), (x, 0.024, z)], 0.006, 'steel_brushed', sides=16)
    start = path[0]
    post_x = -panel_w / 2 + 0.045
    cable = smooth_path([start, (start.x - 0.02, 0.0, start.z - 0.06), (post_x, 0.03, SIGN_LOW - 0.15), (post_x, 0.03, 0.4), (post_x, 0.035, 0.12), (post_x - 0.005, 0.06, 0.03), (post_x - 0.03, 0.14, 0.018)], steps=6)
    sign.tube(cable, 0.003, 'rubber_black', sides=10)
    return [sign.finish(collection)]
