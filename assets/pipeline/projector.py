import math

from mathutils import Matrix

from kit import Part

ORB = 0.045
CENTRE = 0.071
TILT = math.radians(55)
EYE = 0.026
EYE_DEPTH = math.sqrt(ORB * ORB - EYE * EYE)
WELL = 0.0225
WELL_FLOOR = -0.029
GLASS_RADIUS = 0.0215
BASE_RADIUS = 0.05
CUP_TOP = 0.034
SHELL = 'ceramic_white'
TRIM = 'aluminium_silver'
DARK = 'plastic_matte_black'
FACE = 'lens_glass'
AIM = Matrix.Translation((0.0, 0.0, CENTRE)) @ Matrix.Rotation(-TILT, 4, 'X')


def orb(part):
    start = math.asin(EYE / ORB)
    steps = 40
    arc = [(ORB * math.sin(start + (math.pi - start) * step / steps), -ORB * math.cos(start + (math.pi - start) * step / steps), SHELL) for step in range(steps + 1)]
    arc[-1] = (0.0005, ORB, SHELL)
    part.revolve((0.0, 0.0, 0.0), 'y', [
        (0.0005, WELL_FLOOR, DARK),
        (WELL, WELL_FLOOR, DARK),
        (WELL, -EYE_DEPTH - 0.0012, FACE),
        (EYE - 0.0008, -EYE_DEPTH - 0.0012, TRIM),
        *arc,
    ], segments=72)
    for radius, depth in ((0.0205, -0.0318), (0.0185, -0.0304)):
        part.revolve((0.0, 0.0, 0.0), 'y', [
            (radius - 0.0018, depth, FACE),
            (radius, depth, FACE),
            (radius, depth - 0.0018, FACE),
            (radius - 0.0018, depth - 0.0018, FACE),
        ], segments=48, cap=False)
    part.revolve((0.0, 0.0, 0.0), 'y', [
        (ORB + 0.0003, 0.0085, TRIM),
        (ORB + 0.0009, 0.0092, TRIM),
        (ORB + 0.0009, 0.0108, TRIM),
        (ORB + 0.0003, 0.0115, TRIM),
    ], segments=72, cap=False)


def cradle(part):
    part.revolve((0.0, 0.0, 0.0), 'z', [
        (0.0005, 0.0, 'rubber_black'),
        (BASE_RADIUS - 0.004, 0.0, 'rubber_black'),
        (BASE_RADIUS - 0.002, 0.0018, 'rubber_black'),
        (BASE_RADIUS, 0.003, SHELL),
        (BASE_RADIUS, 0.0062, SHELL),
        (BASE_RADIUS - 0.002, 0.0086, SHELL),
        (0.036, 0.0105, SHELL),
        (0.029, 0.0145, SHELL),
        (0.0262, 0.022, SHELL),
        (0.0268, CUP_TOP - 0.001, SHELL),
        (0.0262, CUP_TOP, TRIM),
        (0.0246, CUP_TOP, TRIM),
        (0.0225, 0.027, DARK),
        (0.0005, 0.027, DARK),
    ], segments=72)
    part.revolve((0.0, 0.0, 0.0), 'z', [
        (0.0405, 0.0096, 'led_cyan'),
        (0.0445, 0.0087, 'led_cyan'),
        (0.0445, 0.0092, 'led_cyan'),
        (0.0405, 0.0101, 'led_cyan'),
    ], segments=72, cap=False)


def build_projector(collection):
    body = Part('projector')
    orb(body)
    body.transform_since(set(), AIM)
    cradle(body)
    lens = Part('projector_lens')
    lens.revolve((0.0, 0.0, 0.0), 'y', [
        (0.0004, -EYE_DEPTH - 0.0042, 'projector_lens'),
        (0.009, -EYE_DEPTH - 0.0034, 'projector_lens'),
        (0.016, -EYE_DEPTH - 0.0014, 'projector_lens'),
        (GLASS_RADIUS, -EYE_DEPTH + 0.0012, 'projector_lens'),
        (GLASS_RADIUS, -EYE_DEPTH + 0.003, 'projector_lens'),
        (0.0004, -EYE_DEPTH + 0.003, 'projector_lens'),
    ], segments=56)
    lens.transform_since(set(), AIM)
    accent = Part('projector_accent')
    accent.revolve((0.0, 0.0, 0.0), 'y', [
        (EYE - 0.0032, -EYE_DEPTH - 0.0012, 'projector_accent'),
        (EYE - 0.0032, -EYE_DEPTH - 0.0022, 'projector_accent'),
        (EYE - 0.0008, -EYE_DEPTH - 0.0022, 'projector_accent'),
        (EYE - 0.0008, -EYE_DEPTH - 0.0012, 'projector_accent'),
    ], segments=72, cap=False)
    accent.transform_since(set(), AIM)
    return [body.finish(collection), lens.finish(collection), accent.finish(collection)]
