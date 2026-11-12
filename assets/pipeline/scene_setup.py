import math

import bpy
from mathutils import Matrix, Vector

import audio
import chair
import decor
import desk
import displays
import furniture
import neon
import pc_case
import peripherals
import props
import studio

CAMERA_TARGET = Vector((0.12, -0.28, 0.72))
CAMERA_DIRECTION = Vector((0.62, -1.0, 0.52))
CAMERA_DISTANCE = 7.4
CAMERA_LENS = 50
RESOLUTION = (1920, 1080)
TOP = desk.HEIGHT
MAT = TOP + 0.0042


def speakers_apart(collection):
    return audio.build_speakers(collection, spacing=1.02)


LAYOUT = [
    ('furniture', desk.build_desk, (0.0, 0.0, 0.0), 0.0),
    ('furniture', furniture.build_pedestal, (-0.33, 0.03, 0.0), 0.0),
    ('furniture', furniture.build_cable_tray, (0.0, 0.15, 0.6), 0.0),
    ('furniture', decor.build_rug, (0.05, -0.84, 0.0), 0.0),
    ('furniture', chair.build_chair, (0.12, -0.88, 0.008), math.pi - 0.38),
    ('furniture', decor.build_floor_lamp, (1.32, 0.52, 0.0), 2.2),
    ('furniture', decor.build_snake_plant, (-1.22, 0.05, 0.0), 0.0),
    ('furniture', pc_case.build_pc_case, (1.12, -0.04, 0.0), 0.25),
    ('furniture', neon.build_neon_sign, (0.0, 0.5, 0.98), 0.0),
    ('devices', displays.build_curved_monitor, (0.02, 0.12, TOP), 0.0),
    ('devices', displays.build_vertical_monitor, (-0.62, 0.1, TOP), 0.35),
    ('devices', displays.build_macbook, (0.6, -0.1, TOP), -0.32),
    ('devices', speakers_apart, (0.0, 0.26, TOP), 0.0),
    ('devices', peripherals.build_microphone, (-0.74, -0.05, TOP), 1.8),
    ('devices', peripherals.build_deskmat, (-0.04, -0.15, TOP), 0.0),
    ('devices', peripherals.build_mouse, (0.24, -0.17, MAT), 0.1),
    ('devices', props.build_books, (-0.62, -0.27, TOP), 0.25),
    ('devices', props.build_mug, (0.38, -0.02, MAT), 0.6),
    ('devices', props.build_notebook, (0.42, -0.27, TOP), -0.2),
    ('keyboard', peripherals.build_keyboard_graphite, (-0.1, -0.17, MAT), 0.0),
]


def place(collection, builder, location, yaw):
    built = builder(collection)
    matrix = Matrix.Translation(location) @ Matrix.Rotation(yaw, 4, 'Z')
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
    groups = {}
    for group, builder, location, yaw in LAYOUT:
        groups.setdefault(group, []).extend(place(collection, builder, location, yaw))
    lights = studio.light_scene(scene, collection, mode) if mode else []
    camera_data = bpy.data.cameras.new('camera')
    camera_data.lens = CAMERA_LENS
    camera_data.clip_end = 200
    camera = bpy.data.objects.new('camera', camera_data)
    camera.location = CAMERA_TARGET + CAMERA_DIRECTION.normalized() * CAMERA_DISTANCE
    studio.aim_at(camera, CAMERA_TARGET)
    collection.objects.link(camera)
    scene.camera = camera
    return {'scene': scene, 'backdrop': backdrop, 'groups': groups, 'lights': lights, 'camera': camera}


def render_scene(mode, path, samples=256, scale=100):
    scene = build_scene(mode)['scene']
    studio.use_cycles(scene, samples)
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_percentage = scale
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
