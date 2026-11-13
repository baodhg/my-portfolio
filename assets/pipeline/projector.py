import math

from mathutils import Matrix

from kit import Part

RADIUS = 0.047
HALF = 0.059
TILT = math.radians(22)
PIVOT = 0.088
WELL_RADIUS = 0.0225
WELL_FLOOR = -0.043
RING_RADIUS = 0.0292
RING_FRONT = -0.066
GLASS_Y = -0.05
GLASS_RADIUS = 0.0185
ARM_X = RADIUS + 0.0065
BASE_RADIUS = 0.043
BASE_TOP = 0.011
SHELL = 'aluminium_silver'
DARK = 'plastic_matte_black'
FACE = 'lens_glass'
GRILLE = 'fabric_light'
AIM = Matrix.Translation((0.0, 0.0, PIVOT)) @ Matrix.Rotation(-TILT, 4, 'X')


def barrel(part):
    part.revolve((0.0, 0.0, 0.0), 'y', [
        (0.001, WELL_FLOOR, DARK),
        (WELL_RADIUS, WELL_FLOOR, DARK),
        (WELL_RADIUS, -HALF, DARK),
        (0.0245, -HALF, FACE),
        (0.0425, -HALF, FACE),
        (0.0452, -HALF + 0.0006, SHELL),
        (RADIUS, -HALF + 0.003, SHELL),
        (RADIUS, -0.024, SHELL),
        (RADIUS - 0.0006, -0.023, GRILLE),
        (RADIUS - 0.0006, 0.037, GRILLE),
        (RADIUS, 0.038, SHELL),
        (RADIUS, HALF - 0.003, SHELL),
        (0.0445, HALF, SHELL),
        (0.041, HALF, DARK),
        (0.001, HALF, DARK),
    ], segments=72)
    for radius, depth in ((0.0212, -0.047), (0.0196, -0.0452)):
        part.revolve((0.0, 0.0, 0.0), 'y', [
            (radius - 0.0022, depth, FACE),
            (radius, depth, FACE),
            (radius, depth - 0.0022, FACE),
            (radius - 0.0022, depth - 0.0022, FACE),
        ], segments=48, cap=False)
    part.revolve((0.0, 0.0, 0.0), 'y', [
        (0.0238, -HALF, SHELL),
        (0.0238, RING_FRONT, SHELL),
        (0.0252, RING_FRONT - 0.0006, SHELL),
        (RING_RADIUS - 0.0008, RING_FRONT - 0.0006, SHELL),
        (RING_RADIUS, RING_FRONT, SHELL),
        (RING_RADIUS, -HALF, SHELL),
    ], segments=72, cap=False)
    ribs = 56
    for index in range(ribs):
        mark = part.mark()
        part.rounded_box((0.0, (RING_FRONT - HALF) / 2 - 0.0002, RING_RADIUS + 0.0002), (0.0013, 0.0052, 0.0008), SHELL, radius=0.0003, segments=1)
        part.transform_since(mark, Matrix.Rotation(2 * math.pi * index / ribs, 4, 'Y'))
    for x, z, radius in ((0.0345, 0.012, 0.0036), (0.0362, 0.0015, 0.0019), (-0.0352, 0.008, 0.0024)):
        part.revolve((x, -HALF - 0.0002, z), 'y', [
            (0.0003, 0.0, DARK),
            (radius, 0.0, DARK),
            (radius, -0.0005, 'lens_coating'),
            (0.0003, -0.0005, 'lens_coating'),
        ], segments=20)


def controls(part):
    top = RADIUS + 0.0001
    part.rounded_box((0.0, -0.04, top), (0.0026, 0.0026, 0.0008), 'plastic_matte_white', radius=0.0006, segments=2)
    for index, width in enumerate((0.006, 0.0022, 0.006, 0.0022)):
        mark = part.mark()
        part.rounded_box((0.0, -0.032, top - 0.0002), (width, 0.0022, 0.0006), DARK, radius=0.0003, segments=1)
        part.transform_since(mark, Matrix.Rotation((index - 1.5) * 0.24, 4, 'Y'))
    back = HALF + 0.0002
    part.rounded_box((-0.014, back, 0.004), (0.0145, 0.0012, 0.0052), FACE, radius=0.0006, segments=1)
    part.rounded_box((0.006, back, 0.004), (0.009, 0.0012, 0.0034), FACE, radius=0.0006, segments=2)
    part.rounded_box((0.02, back, 0.004), (0.009, 0.0012, 0.0034), FACE, radius=0.0006, segments=2)
    part.revolve((0.0, back, -0.014), 'y', [
        (0.0004, 0.0, SHELL),
        (0.0052, 0.0, SHELL),
        (0.0052, 0.0012, SHELL),
        (0.0004, 0.0012, SHELL),
    ], segments=28)
    for row in range(4):
        for column in range(9):
            part.rounded_box((-0.02 + column * 0.005, back - 0.0002, 0.018 + row * 0.0042), (0.0026, 0.0008, 0.0016), FACE, radius=0.0004, segments=1)


def stand(part):
    part.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, 'rubber_black'),
        (BASE_RADIUS - 0.003, 0.0, 'rubber_black'),
        (BASE_RADIUS - 0.002, 0.0022, 'rubber_black'),
        (BASE_RADIUS, 0.003, SHELL),
        (BASE_RADIUS, BASE_TOP - 0.0015, SHELL),
        (BASE_RADIUS - 0.0015, BASE_TOP, SHELL),
        (0.001, BASE_TOP, SHELL),
    ], segments=72)
    part.rounded_box((0.0, 0.0, BASE_TOP + 0.003), (2 * ARM_X + 0.006, 0.02, 0.006), SHELL, radius=0.0025, segments=3)
    for side in (-1, 1):
        x = side * ARM_X
        part.beam((x, 0.0, BASE_TOP + 0.002), (x, 0.0, PIVOT + 0.002), 0.006, 0.02, SHELL, radius=0.0025, up=(0.0, 1.0, 0.0))
        part.tube([(x - side * 0.0045, 0.0, PIVOT), (x + side * 0.0042, 0.0, PIVOT)], 0.0125, SHELL, sides=36)
        part.tube([(x + side * 0.004, 0.0, PIVOT), (x + side * 0.0052, 0.0, PIVOT)], 0.0085, DARK, sides=28)
        part.tube([(side * (RADIUS - 0.001), 0.0, PIVOT), (x - side * 0.003, 0.0, PIVOT)], 0.0075, DARK, sides=24)


def build_projector(collection):
    body = Part('projector')
    barrel(body)
    controls(body)
    body.transform_since(set(), AIM)
    stand(body)
    lens = Part('projector_lens')
    lens.revolve((0.0, GLASS_Y, 0.0), 'y', [
        (0.0004, -0.0048, 'projector_lens'),
        (0.008, -0.0041, 'projector_lens'),
        (0.014, -0.0022, 'projector_lens'),
        (GLASS_RADIUS, 0.0, 'projector_lens'),
        (GLASS_RADIUS, 0.002, 'projector_lens'),
        (0.0004, 0.002, 'projector_lens'),
    ], segments=56)
    lens.transform_since(set(), AIM)
    accent = Part('projector_accent')
    accent.revolve((0.0, -HALF, 0.0), 'y', [
        (0.0432, 0.0002, 'projector_accent'),
        (0.0432, -0.0007, 'projector_accent'),
        (0.0447, -0.0007, 'projector_accent'),
        (0.0447, 0.0002, 'projector_accent'),
    ], segments=72, cap=False)
    accent.transform_since(set(), AIM)
    return [body.finish(collection), lens.finish(collection), accent.finish(collection)]
