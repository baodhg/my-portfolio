import math

from mathutils import Matrix

from kit import Part

TILT = math.radians(15)
TRAY = (0.27, 0.225, 0.005)
TRAY_CENTRE = 0.112
METAL = 'aluminium_anodised'
SEAT = Matrix.Translation((0.0, 0.0, TRAY_CENTRE)) @ Matrix.Rotation(TILT, 4, 'X') @ Matrix.Translation((0.0, 0.0, TRAY[2] / 2 + 0.0012))


def build_laptop_stand(collection):
    stand = Part('laptop_stand')
    stand.slab(0.0, 0.03, 0.115, 0.095, 0.03, [
        (0.0015, 0.002, METAL),
        (0.0035, 0.0, METAL),
        (0.0075, 0.0, METAL),
        (0.009, 0.0015, METAL),
    ], corner=10)
    for x in (-0.085, 0.085):
        for y in (-0.04, 0.1):
            stand.revolve((x, y, 0.0), 'z', [
                (0.001, 0.0, 'rubber_black'),
                (0.011, 0.0, 'rubber_black'),
                (0.011, 0.0018, 'rubber_black'),
                (0.001, 0.0018, 'rubber_black'),
            ], segments=20)
    stand.beam((0.0, 0.1, 0.006), (0.0, 0.07, 0.1), 0.085, 0.012, METAL, radius=0.004)
    stand.tube([(-0.052, 0.07, 0.1), (0.052, 0.07, 0.1)], 0.0105, METAL, sides=28)
    for x in (-0.056, 0.056):
        stand.tube([(x - 0.003, 0.07, 0.1), (x + 0.003, 0.07, 0.1)], 0.0125, 'plastic_matte_black', sides=28)
    mark = stand.mark()
    width, depth, thick = TRAY
    stand.slab(0.0, 0.0, width / 2, depth / 2, 0.02, [
        (-thick / 2, 0.0012, METAL),
        (-thick / 2 + 0.0012, 0.0, METAL),
        (thick / 2 - 0.0012, 0.0, METAL),
        (thick / 2, 0.0012, METAL),
    ], corner=8)
    for index in range(7):
        stand.rounded_box(((index - 3) * 0.03, 0.01, 0.0), (0.012, 0.13, thick + 0.0006), 'plastic_matte_black', radius=0.0002, segments=1)
    for x in (-0.095, 0.095):
        stand.rounded_box((x, -depth / 2 + 0.006, thick / 2 + 0.006), (0.03, 0.008, 0.016), METAL, radius=0.003, segments=3)
        stand.rounded_box((x, -depth / 2 + 0.011, thick / 2 + 0.0008), (0.026, 0.006, 0.0016), 'rubber_black', radius=0.0005, segments=1)
        for y in (-0.06, 0.07):
            stand.rounded_box((x, y, thick / 2 + 0.0006), (0.03, 0.012, 0.0012), 'rubber_black', radius=0.0004, segments=1)
    stand.transform_since(mark, Matrix.Translation((0.0, 0.0, TRAY_CENTRE)) @ Matrix.Rotation(TILT, 4, 'X'))
    return [stand.finish(collection)]
