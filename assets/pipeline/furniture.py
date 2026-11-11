from kit import Part

PEDESTAL_WIDTH = 0.4
PEDESTAL_DEPTH = 0.5
PEDESTAL_HEIGHT = 0.56
CASTOR_HEIGHT = 0.05
WHEEL_RADIUS = 0.022
FRONT_THICKNESS = 0.018
HANDLE_REACH = 0.028
FRONT_REVEAL = 0.004
FRONT_GAP = 0.003
DRAWER_SHARES = (0.118, 0.118, 0.26)
BODY_MATERIAL = 'steel_painted_white'
HANDLE_MATERIAL = 'steel_brushed'


RISER_WIDTH = 1.0
RISER_DEPTH = 0.22
RISER_HEIGHT = 0.09
RISER_TOP = 0.018
RISER_PAD = 0.002
TRAY_WIDTH = 0.9
TRAY_DEPTH = 0.12
TRAY_HEIGHT = 0.08
TRAY_SHEET = 0.002


def build_riser(collection):
    riser = Part('riser')
    top_low = RISER_HEIGHT - RISER_TOP
    riser.slab(0, 0, RISER_WIDTH / 2, RISER_DEPTH / 2, 0.014, [
        (top_low, 0.0015, 'laminate_white'),
        (top_low + 0.0015, 0.0, 'laminate_white'),
        (RISER_HEIGHT - 0.0015, 0.0, 'laminate_white'),
        (RISER_HEIGHT, 0.0015, 'laminate_white'),
    ], corner=10)
    leg_height = top_low - RISER_PAD
    for side in (-1, 1):
        x = side * (RISER_WIDTH / 2 - 0.085)
        riser.rounded_box((x, 0.0, RISER_PAD + leg_height / 2), (0.03, RISER_DEPTH - 0.03, leg_height), 'steel_painted_black', radius=0.004, segments=3)
        for y in (-RISER_DEPTH / 2 + 0.035, RISER_DEPTH / 2 - 0.035):
            riser.revolve((x, y, 0.0), 'z', [
                (0.001, 0.0, 'felt_grey'),
                (0.011, 0.0, 'felt_grey'),
                (0.011, RISER_PAD, 'felt_grey'),
                (0.001, RISER_PAD, 'felt_grey'),
            ], segments=20)
    return [riser.finish(collection)]


def build_cable_tray(collection):
    tray = Part('cable_tray')
    material = 'steel_painted_black'
    half = TRAY_WIDTH / 2
    back_y = TRAY_DEPTH / 2 - TRAY_SHEET / 2
    front_y = -TRAY_DEPTH / 2 + TRAY_SHEET / 2
    lip = 0.038
    tray.rounded_box((0.0, 0.0, TRAY_SHEET / 2), (TRAY_WIDTH, TRAY_DEPTH, TRAY_SHEET), material, radius=0.0008, segments=1)
    tray.rounded_box((0.0, back_y, TRAY_HEIGHT / 2), (TRAY_WIDTH, TRAY_SHEET, TRAY_HEIGHT), material, radius=0.0008, segments=1)
    tray.rounded_box((0.0, front_y, lip / 2), (TRAY_WIDTH, TRAY_SHEET, lip), material, radius=0.0008, segments=1)
    for side in (-1, 1):
        tray.rounded_box((side * (half - TRAY_SHEET / 2), 0.0, lip / 2), (TRAY_SHEET, TRAY_DEPTH, lip), material, radius=0.0008, segments=1)
        for x in (side * 0.18, side * 0.36):
            tray.rounded_box((x, back_y - 0.016, TRAY_HEIGHT - TRAY_SHEET / 2), (0.05, 0.034, TRAY_SHEET), material, radius=0.0008, segments=1)
            tray.revolve((x, back_y - 0.02, TRAY_HEIGHT - TRAY_SHEET - 0.003), 'z', [
                (0.001, 0.0, 'steel_brushed'),
                (0.005, 0.0, 'steel_brushed'),
                (0.005, 0.003, 'steel_brushed'),
                (0.001, 0.003, 'steel_brushed'),
            ], segments=16)
    return [tray.finish(collection)]


def add_castor(part, x, y):
    part.rounded_box((x, y, CASTOR_HEIGHT - 0.002), (0.046, 0.046, 0.004), 'steel_brushed', radius=0.0015, segments=2)
    part.revolve((x, y, 0.03), 'z', [
        (0.001, 0.0, 'plastic_matte_black'),
        (0.013, 0.0, 'plastic_matte_black'),
        (0.015, 0.003, 'plastic_matte_black'),
        (0.015, 0.016, 'plastic_matte_black'),
        (0.001, 0.016, 'plastic_matte_black'),
    ], segments=24)
    part.rounded_box((x, y + 0.01, 0.027), (0.012, 0.03, 0.022), 'plastic_matte_black', radius=0.003, segments=2)
    for side in (-1, 1):
        part.revolve((x + side * 0.014, y + 0.014, WHEEL_RADIUS), 'x', [
            (0.005, -0.007, 'plastic_matte_black'),
            (WHEEL_RADIUS - 0.003, -0.007, 'rubber_black'),
            (WHEEL_RADIUS, -0.004, 'rubber_black'),
            (WHEEL_RADIUS, 0.004, 'rubber_black'),
            (WHEEL_RADIUS - 0.003, 0.007, 'rubber_black'),
            (0.005, 0.007, 'plastic_matte_black'),
        ], segments=32)


def add_drawer_front(part, low, high, front_y):
    centre_y = front_y + FRONT_THICKNESS / 2
    part.rounded_box((0.0, centre_y, (low + high) / 2), (PEDESTAL_WIDTH - 2 * FRONT_GAP, FRONT_THICKNESS, high - low), BODY_MATERIAL, radius=0.003, segments=3)
    handle_z = high - 0.032
    bar_y = front_y - HANDLE_REACH + 0.005
    part.rounded_box((0.0, bar_y, handle_z), (0.16, 0.01, 0.012), HANDLE_MATERIAL, radius=0.003, segments=3)
    for side in (-1, 1):
        part.rounded_box((side * 0.064, front_y - (HANDLE_REACH - 0.01) / 2, handle_z), (0.01, HANDLE_REACH - 0.01, 0.01), HANDLE_MATERIAL, radius=0.002, segments=2)


def build_pedestal(collection):
    pedestal = Part('pedestal')
    front_y = -PEDESTAL_DEPTH / 2 + HANDLE_REACH
    body_front = front_y + FRONT_THICKNESS
    body_depth = PEDESTAL_DEPTH / 2 - body_front
    body_height = PEDESTAL_HEIGHT - CASTOR_HEIGHT
    pedestal.rounded_box(
        (0.0, body_front + body_depth / 2, CASTOR_HEIGHT + body_height / 2),
        (PEDESTAL_WIDTH, body_depth, body_height),
        BODY_MATERIAL,
        radius=0.004,
        segments=3,
    )
    high = PEDESTAL_HEIGHT - FRONT_REVEAL
    for share in DRAWER_SHARES:
        low = high - share
        add_drawer_front(pedestal, low, high, front_y)
        high = low - FRONT_GAP
    pedestal.revolve((0.15, front_y, PEDESTAL_HEIGHT - 0.03), 'y', [
        (0.001, -0.003, 'steel_brushed'),
        (0.008, -0.003, 'steel_brushed'),
        (0.009, -0.002, 'steel_brushed'),
        (0.009, 0.0, 'steel_brushed'),
    ], segments=24)
    for x in (-0.155, 0.155):
        for y in (body_front + 0.05, PEDESTAL_DEPTH / 2 - 0.06):
            add_castor(pedestal, x, y)
    return [pedestal.finish(collection)]
