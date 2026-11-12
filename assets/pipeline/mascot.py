from mathutils import Matrix

from kit import Part

BODY = (0.06, 0.036, 0.036)
LEG = (0.007, 0.03, 0.014)
LEGS = (-0.0245, -0.0125, 0.0125, 0.0245)
BODY_CENTRE = LEG[2] + BODY[2] / 2
ARM = (0.01, 0.016, 0.012)
FRONT = -BODY[1] / 2
EYE_X = 0.0135
EYE_Z = 0.005
FACES = ('idle', 'happy', 'wow', 'focus', 'sleepy', 'wink')
SHEET_PITCH = 0.1


def piece(collection, name, pivot, build):
    part = Part(name)
    build(part)
    ob = part.finish(collection)
    ob.location = pivot
    return ob


def body(part):
    part.rounded_box((0.0, 0.0, 0.0), BODY, 'mascot_body', radius=0.0012, segments=2)


def leg(part):
    part.rounded_box((0.0, 0.0, -LEG[2] / 2 + 0.001), (LEG[0], LEG[1], LEG[2] + 0.002), 'mascot_body', radius=0.0008, segments=2)


def arm(side):
    def build(part):
        part.rounded_box((side * (ARM[0] / 2 - 0.001), 0.0, 0.0), ARM, 'mascot_body', radius=0.0008, segments=2)
    return build


def bar(part, x, z, width, height, turn=0.0):
    mark = part.mark()
    part.rounded_box((0.0, -0.0004, 0.0), (width, 0.0008, height), 'mascot_eye', radius=0.0002, segments=1)
    part.transform_since(mark, Matrix.Translation((x, 0.0, z)) @ Matrix.Rotation(turn, 4, 'Y'))


def eye_idle(part, side):
    bar(part, 0.0, 0.0, 0.005, 0.009)


def eye_happy(part, side):
    for half in (-1, 1):
        bar(part, half * 0.0026, 0.0, 0.007, 0.0026, half * 0.6)


def eye_wow(part, side):
    bar(part, 0.0, 0.0, 0.009, 0.012)


def eye_focus(part, side):
    bar(part, 0.0, 0.0045, 0.005, 0.007)


def eye_sleepy(part, side):
    bar(part, 0.0, -0.002, 0.008, 0.0024)


def eye_wink(part, side):
    if side < 0:
        eye_idle(part, side)
    else:
        eye_sleepy(part, side)


EYES = {'idle': eye_idle, 'happy': eye_happy, 'wow': eye_wow, 'focus': eye_focus, 'sleepy': eye_sleepy, 'wink': eye_wink}


def add_face(collection, face, suffix=''):
    built = []
    for side, tag in ((-1, 'l'), (1, 'r')):
        ob = piece(collection, 'mascot_eye_{}_{}{}'.format(tag, face, suffix), (side * EYE_X, FRONT, BODY_CENTRE + EYE_Z), lambda part, side=side: EYES[face](part, side))
        ob['face'] = face
        built.append(ob)
    return built


def build_figure(collection, faces, suffix=''):
    built = [piece(collection, 'mascot' + suffix, (0.0, 0.0, BODY_CENTRE), body)]
    for index, x in enumerate(LEGS):
        built.append(piece(collection, 'mascot_leg_{}{}'.format(index, suffix), (x, 0.0, LEG[2]), leg))
    for side, tag in ((-1, 'l'), (1, 'r')):
        built.append(piece(collection, 'mascot_arm_{}{}'.format(tag, suffix), (side * BODY[0] / 2, 0.0, BODY_CENTRE - 0.004), arm(side)))
    for face in faces:
        built += add_face(collection, face, suffix)
    return built


def build_mascot(collection):
    built = build_figure(collection, FACES)
    for ob in built:
        ob.hide_render = ob.get('face', 'idle') != 'idle'
    return built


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
