import math

from mathutils import Matrix

from kit import Part

BODY = (0.056, 0.036, 0.034)
BODY_CENTRE = 0.033
LEG = (0.009, 0.024, 0.016)
LEGS = [(-0.02, 0.0), (-0.007, 0.0), (0.007, 0.0), (0.02, 0.0)]
ARM = (0.012, 0.012, 0.01)
EAR = (0.012, 0.01, 0.008)
FRONT = -BODY[1] / 2
EYE_X = 0.013
EYE_Z = 0.004
INK = 'mascot_eye'
FACES = ('idle', 'happy', 'wow', 'focus', 'sleepy', 'wink')
SHEET_PITCH = 0.085


def piece(collection, name, pivot, build):
    part = Part(name)
    build(part)
    ob = part.finish(collection)
    ob.location = pivot
    return ob


def body(part):
    part.rounded_box((0.0, 0.0, 0.0), BODY, 'mascot_body', radius=0.0022, segments=3)
    for side in (-1, 1):
        part.rounded_box((side * 0.021, FRONT - 0.0003, -0.007), (0.007, 0.001, 0.0035), 'mascot_cheek', radius=0.0004, segments=1)


def leg(part):
    part.rounded_box((0.0, 0.0, -LEG[2] / 2), LEG, 'mascot_body', radius=0.0012, segments=2)


def arm(side):
    def build(part):
        part.rounded_box((side * ARM[0] / 2, 0.0, 0.0), ARM, 'mascot_body', radius=0.0012, segments=2)
    return build


def ear(side):
    def build(part):
        mark = part.mark()
        part.rounded_box((0.0, 0.0, EAR[2] / 2), EAR, 'mascot_dark', radius=0.0012, segments=2)
        part.transform_since(mark, Matrix.Rotation(side * -0.5, 4, 'Y'))
    return build


def bar(part, x, z, width, height, turn=0.0):
    mark = part.mark()
    part.rounded_box((0.0, -0.0006, 0.0), (width, 0.0012, height), INK, radius=0.0004, segments=1)
    part.transform_since(mark, Matrix.Translation((x, 0.0, z)) @ Matrix.Rotation(turn, 4, 'Y'))


def eye_idle(part, side):
    bar(part, 0.0, 0.0, 0.006, 0.011)


def eye_happy(part, side):
    for half in (-1, 1):
        bar(part, half * 0.0028, 0.0, 0.0075, 0.0028, half * 0.6)


def eye_wow(part, side):
    bar(part, 0.0, 0.0, 0.0105, 0.0125)
    mark = part.mark()
    part.rounded_box((0.002, -0.0015, 0.003), (0.003, 0.0008, 0.003), 'mascot_cheek', radius=0.0003, segments=1)
    part.transform_since(mark, Matrix.Identity(4))


def eye_focus(part, side):
    bar(part, 0.0, 0.0045, 0.007, 0.008)
    bar(part, side * 0.0005, 0.0115, 0.01, 0.002, side * 0.3)


def eye_sleepy(part, side):
    bar(part, 0.0, -0.002, 0.009, 0.0026)


def eye_wink(part, side):
    if side < 0:
        eye_idle(part, side)
    else:
        eye_happy(part, side)


EYES = {'idle': eye_idle, 'happy': eye_happy, 'wow': eye_wow, 'focus': eye_focus, 'sleepy': eye_sleepy, 'wink': eye_wink}
MOUTHS = {
    'idle': lambda part: bar(part, 0.0, 0.0, 0.006, 0.002),
    'happy': lambda part: [bar(part, half * 0.003, 0.0, 0.007, 0.002, half * -0.5) for half in (-1, 1)],
    'wow': lambda part: bar(part, 0.0, -0.001, 0.005, 0.006),
    'focus': lambda part: bar(part, 0.0, 0.0, 0.004, 0.002),
    'sleepy': lambda part: bar(part, 0.0, 0.0, 0.004, 0.0035),
    'wink': lambda part: [bar(part, half * 0.003, 0.0, 0.007, 0.002, half * -0.5) for half in (-1, 1)],
}


def antenna(part):
    part.tube([(0.0, 0.0, 0.0), (0.0, 0.0, 0.012)], 0.0013, 'mascot_dark', sides=8)
    part.rounded_box((0.0, 0.0, 0.0155), (0.007, 0.007, 0.007), 'led_pink', radius=0.0012, segments=2)


def add_face(collection, face, suffix=''):
    built = []
    for side, tag in ((-1, 'l'), (1, 'r')):
        ob = piece(collection, 'mascot_eye_{}_{}{}'.format(tag, face, suffix), (side * EYE_X, FRONT, BODY_CENTRE + EYE_Z), lambda part, side=side: EYES[face](part, side))
        ob['face'] = face
        built.append(ob)
    mouth = piece(collection, 'mascot_mouth_{}{}'.format(face, suffix), (0.0, FRONT, BODY_CENTRE - 0.008), MOUTHS[face])
    mouth['face'] = face
    built.append(mouth)
    return built


def build_figure(collection, faces, suffix=''):
    built = [piece(collection, 'mascot' + suffix, (0.0, 0.0, BODY_CENTRE), body)]
    for index, (x, y) in enumerate(LEGS):
        built.append(piece(collection, 'mascot_leg_{}{}'.format(index, suffix), (x, y, LEG[2]), leg))
    for side, tag in ((-1, 'l'), (1, 'r')):
        built.append(piece(collection, 'mascot_arm_{}{}'.format(tag, suffix), (side * BODY[0] / 2, 0.0, BODY_CENTRE - 0.002), arm(side)))
        built.append(piece(collection, 'mascot_ear_{}{}'.format(tag, suffix), (side * 0.017, 0.0, BODY_CENTRE + BODY[2] / 2 - 0.001), ear(side)))
    built.append(piece(collection, 'mascot_antenna' + suffix, (0.0, 0.0, BODY_CENTRE + BODY[2] / 2), antenna))
    for face in faces:
        built += add_face(collection, face, suffix)
    return built


def build_mascot(collection):
    return build_figure(collection, ('idle',))


def build_mascot_faces(collection):
    built = []
    for index, face in enumerate(FACES):
        figure = build_figure(collection, (face,), '_' + face)
        shift = (index - (len(FACES) - 1) / 2) * SHEET_PITCH
        for ob in figure:
            ob.location.x += shift
        built += figure
    built[0].name = 'mascot_faces'
    return built
