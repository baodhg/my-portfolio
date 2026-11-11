import bpy
from mathutils import Vector

import desk
import studio

CAMERA_TARGET = Vector((0.0, 0.0, 0.62))
CAMERA_DIRECTION = Vector((0.62, -1.0, 0.6))
CAMERA_DISTANCE = 7.6
CAMERA_LENS = 50
RESOLUTION = (1920, 1080)


def build_scene(mode=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.render.resolution_x, scene.render.resolution_y = RESOLUTION
    collection = scene.collection
    backdrop = studio.build_backdrop(collection)
    furniture = desk.build_desk(collection)
    lights = studio.light_scene(scene, collection, mode) if mode else []
    camera_data = bpy.data.cameras.new('camera')
    camera_data.lens = CAMERA_LENS
    camera_data.clip_end = 200
    camera = bpy.data.objects.new('camera', camera_data)
    camera.location = CAMERA_TARGET + CAMERA_DIRECTION.normalized() * CAMERA_DISTANCE
    camera.rotation_euler = (CAMERA_TARGET - camera.location).to_track_quat('-Z', 'Y').to_euler()
    collection.objects.link(camera)
    scene.camera = camera
    return {'scene': scene, 'backdrop': backdrop, 'furniture': furniture, 'lights': lights, 'camera': camera}


def render_scene(mode, path, samples=256, scale=100):
    scene = build_scene(mode)['scene']
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_percentage = scale
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
