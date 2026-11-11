from kit import Part, smooth_path

X_HEIGHT = 0.11
ADVANCE = 1.08
TUBE = 0.0075
SIGN_LOW = 1.05
PANEL_MARGIN = 0.07
PANEL_THICKNESS = 0.006
BOWL = [(0.7, 0.72), (0.5, 0.98), (0.2, 0.9), (0.0, 0.5), (0.2, 0.08), (0.5, 0.02), (0.7, 0.3)]
LETTERS = {
    'b': [[(0.0, 2.0), (0.0, 1.0), (0.0, 0.0)], [(0.0, 0.55), (0.22, 0.95), (0.5, 0.92), (0.7, 0.5), (0.5, 0.06), (0.22, 0.03), (0.0, 0.4)]],
    'a': [BOWL, [(0.7, 1.0), (0.7, 0.5), (0.72, 0.14), (0.88, 0.0)]],
    'o': [[(0.36, 1.0), (0.1, 0.86), (0.0, 0.5), (0.1, 0.14), (0.36, 0.0), (0.62, 0.14), (0.72, 0.5), (0.62, 0.86), (0.36, 1.0)]],
    'd': [BOWL, [(0.7, 2.0), (0.7, 1.0), (0.72, 0.14), (0.88, 0.0)]],
    'h': [[(0.0, 2.0), (0.0, 1.0), (0.0, 0.0)], [(0.0, 0.6), (0.22, 0.95), (0.48, 0.95), (0.66, 0.7), (0.66, 0.3), (0.66, 0.0)]],
    'g': [BOWL, [(0.7, 1.0), (0.7, 0.2), (0.7, -0.5), (0.5, -0.85), (0.22, -0.85), (0.05, -0.62)]],
}
WORD = 'baodhg'


def build_neon_sign(collection):
    sign = Part('neon_sign')
    width = (len(WORD) - 1) * ADVANCE * X_HEIGHT + 0.88 * X_HEIGHT
    left = -width / 2
    baseline = SIGN_LOW + PANEL_MARGIN + 0.85 * X_HEIGHT
    tube_y = -PANEL_THICKNESS / 2 - 0.016
    for index, letter in enumerate(WORD):
        origin = left + index * ADVANCE * X_HEIGHT
        for stroke in LETTERS[letter]:
            path = smooth_path([(origin + x * X_HEIGHT, tube_y, baseline + z * X_HEIGHT) for x, z in stroke], steps=7)
            sign.tube(path, TUBE, 'neon_pink', sides=14)
            for end in (path[0], path[-1]):
                sign.tube([end, (end.x, -PANEL_THICKNESS / 2, end.z)], 0.004, 'steel_brushed', sides=12)
    panel_w = width + 2 * PANEL_MARGIN
    panel_h = 2.85 * X_HEIGHT + 2 * PANEL_MARGIN
    panel_z = SIGN_LOW + panel_h / 2
    sign.slab_y(0.0, panel_z, panel_w / 2, panel_h / 2, 0.03, [
        (-PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
        (-PANEL_THICKNESS / 2 + 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2 - 0.001, 0.0, 'glass_clear'),
        (PANEL_THICKNESS / 2, 0.001, 'glass_clear'),
    ], corner=8)
    for side in (-1, 1):
        x = side * (panel_w / 2 - 0.05)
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
    cable = smooth_path([(left, tube_y, baseline - 0.05), (left - 0.03, 0.0, SIGN_LOW - 0.03), (-panel_w / 2 + 0.05, 0.03, SIGN_LOW - 0.2), (-panel_w / 2 + 0.05, 0.03, 0.3), (-panel_w / 2 + 0.05, 0.035, 0.12), (-panel_w / 2 + 0.045, 0.06, 0.03), (-panel_w / 2 + 0.02, 0.14, 0.018)], steps=6)
    sign.tube(cable, 0.003, 'rubber_black', sides=10)
    return [sign.finish(collection)]
