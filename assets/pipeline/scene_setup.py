import math

import bpy
from mathutils import Matrix, Vector

import audio
import awards
import chair
import decor
import desk
import displays
import furniture
import github_wall
import laptop_stand
import mascot
import neon
import pc_case
import projector
import phone
import peripherals
import props
import studio
import window

CERTIFICATE_SCALE = 1.5
CAMERA_TARGET = Vector((-0.6, -0.35, 0.85))
CAMERA_DIRECTION = Vector((-0.62, -1.0, 0.52))
CAMERA_DISTANCE = 9.8
CAMERA_LENS = 50
RESOLUTION = (1920, 1080)
TOP = desk.HEIGHT
MAT = TOP + 0.0042
MASCOT_PREVIEW = (-0.28, -0.31, MAT)
PROJECTOR_STANDS = [(-1.28, -0.52), (-1.28, -0.82), (-1.28, -1.12)]


def speakers_apart(collection):
    return audio.build_speakers(collection, spacing=1.28)


def at(location, yaw=0.0):
    return Matrix.Translation(location) @ Matrix.Rotation(yaw, 4, 'Z')


STAND = at((0.43, -0.2, TOP), -0.75)
LAYOUT = [
    ('furniture', desk.build_desk, at((0.0, 0.0, 0.0))),
    ('furniture', furniture.build_pedestal, at((0.62, -1.13, 0.0), -math.pi / 2)),
    ('furniture', furniture.build_cable_tray, at((-0.4, 0.15, 0.6))),
    ('furniture', decor.build_rug, at((-0.36, -1.05, 0.0))),
    ('furniture', furniture.build_riser, at((-0.25, 0.145, TOP)) @ Matrix.Diagonal((0.8, 1.0, 1.0, 1.0))),
    ('furniture', chair.build_chair, at((-0.36, -1.05, 0.008), math.pi - 0.15)),
    ('furniture', decor.build_snake_plant, at((-1.85, 0.2, 0.0))),
    ('furniture', decor.build_snake_plant, at((2.35, 0.3, 0.0), 1.3)),
    ('furniture', pc_case.build_pc_case, at((0.58, -1.32, TOP), -math.pi / 2)),
    ('room', window.build_window, at((studio.WINDOW_CENTRE[0], studio.WINDOW_CENTRE[1], studio.WINDOW_CENTRE[2] - window.OPENING_HEIGHT / 2))),
    ('room', awards.build_certificate_wall, at((-0.86, studio.WALL_Y - 0.0126 * CERTIFICATE_SCALE, 1.5)) @ Matrix.Scale(CERTIFICATE_SCALE, 4)),
    ('devices', phone.build_iphone, at((-0.7, -0.3, MAT), 0.15)),
    ('furniture', neon.build_neon_sign, at((-0.05, studio.WALL_Y - neon.WALL_GAP, 1.52))),
    ('room', github_wall.build_github_wall, at((github_wall.LEFT + github_wall.WIDTH / 2, studio.WALL_Y - github_wall.WALL_GAP - github_wall.BACKER, github_wall.LOW))),
    ('devices', displays.build_curved_monitor, at((-0.25, 0.12, TOP))),
    ('devices', displays.build_vertical_monitor, at((-1.05, -0.01, TOP), 0.3)),
    ('devices', laptop_stand.build_laptop_stand, STAND),
    ('devices', displays.build_macbook, STAND @ laptop_stand.SEAT),
    ('devices', speakers_apart, at((-0.18, 0.2, TOP))),
    ('devices', peripherals.build_microphone, at((0.33, 0.26, TOP))),
    ('devices', peripherals.build_deskmat, at((-0.38, -0.175, TOP))),
    ('devices', peripherals.build_mouse, at((-0.1, -0.18, MAT), 0.1)),
    ('devices', props.build_books, at((0.62, -0.84, TOP), -math.pi / 2)),
    ('devices', props.build_mug, at((0.16, -0.06, TOP), -1.2)),
    ('devices', props.build_tumbler, at((-0.72, -0.04, MAT), 2.4)),
    ('devices', props.build_notebook, at((-1.02, -0.24, TOP), 0.2)),
    ('keyboard', peripherals.build_keyboard_graphite, at((-0.44, -0.18, MAT))),
]


def place(collection, builder, matrix):
    built = builder(collection)
    for ob in built:
        ob.matrix_world = matrix @ ob.matrix_basis
    return built


def build_scene(mode=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.render.resolution_x, scene.render.resolution_y = RESOLUTION
    collection = scene.collection
    backdrop = studio.build_backdrop(collection)
    walls, wall_lines = studio.build_walls(collection)
    groups = {}
    for group, builder, matrix in LAYOUT:
        groups.setdefault(group, []).extend(place(collection, builder, matrix))
    lights = studio.light_scene(scene, collection, mode) if mode else []
    camera_data = bpy.data.cameras.new('camera')
    camera_data.lens = CAMERA_LENS
    camera_data.clip_end = 200
    camera = bpy.data.objects.new('camera', camera_data)
    camera.location = CAMERA_TARGET + CAMERA_DIRECTION.normalized() * CAMERA_DISTANCE
    studio.aim_at(camera, CAMERA_TARGET)
    collection.objects.link(camera)
    scene.camera = camera
    return {'scene': scene, 'backdrop': backdrop, 'walls': walls, 'wall_lines': wall_lines, 'groups': groups, 'lights': lights, 'camera': camera}


def render_scene(mode, path, samples=256, scale=100):
    scene = build_scene(mode)['scene']
    place(scene.collection, mascot.build_mascot, at(MASCOT_PREVIEW, math.pi))
    for x, y in PROJECTOR_STANDS:
        place(scene.collection, projector.build_projector, at((x, y, TOP), -math.pi / 2))
    studio.use_cycles(scene, samples)
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_percentage = scale
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
