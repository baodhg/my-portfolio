import importlib
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import materials
import studio

MODULE, BUILDER, OUT_DIR = sys.argv[sys.argv.index('--') + 1:]
SAMPLES = int(os.environ.get('PREVIEW_SAMPLES', '160'))
SCALE = int(os.environ.get('PREVIEW_SCALE', '100'))
SHAPE_VIEWS = {'front': (0, -1, 0.35), 'back': (0, 1, 0.35), 'side': (1, 0.15, 0.3), 'iso': (0.9, -0.9, 0.55)}
BEAUTY_VIEW = (0.75, -1.0, 0.5)
FRAME_MARGIN = 1.08
BEAUTY_FSTOP = 5.6
NIGHT_LIGHT = 0.014
NIGHT_WORLD = 0.004
VIEWS = os.environ.get('PREVIEW_VIEWS', 'shape,beauty,night').split(',')
KEY_WATTS_PER_M2 = 30.0
FILL_WATTS_PER_M2 = 4.0
RIM_WATTS_PER_M2 = 12.0


def bounds(objects):
    corners = [ob.matrix_world @ Vector(c) for ob in objects for c in ob.bound_box]
    lo = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    hi = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    return lo, hi


def aim(scene, camera, centre, direction, sphere_radius):
    aspect = scene.render.resolution_y / scene.render.resolution_x
    half_angle = math.atan(camera.data.sensor_width * 0.5 * min(aspect, 1.0) / camera.data.lens)
    distance = sphere_radius / math.sin(half_angle) * FRAME_MARGIN
    camera.location = centre + Vector(direction).normalized() * distance
    studio.aim_at(camera, centre)


def render(scene, name):
    scene.render.filepath = os.path.join(OUT_DIR, '{}-{}.png'.format(BUILDER, name))
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


def area_light(collection, name, location, target, size, watts_per_m2):
    return studio.add_light(collection, {'name': name, 'location': location, 'target': target, 'size': size, 'watts_per_m2': watts_per_m2})


def glows(objects):
    for ob in objects:
        for slot in ob.material_slots:
            shader = slot.material.node_tree.nodes['Principled BSDF']
            if shader.inputs['Emission Strength'].default_value > 0:
                return True
    return False


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    collection = scene.collection
    built = getattr(importlib.import_module(MODULE), BUILDER)(collection)
    bpy.context.view_layer.update()
    lo, hi = bounds(built)
    size = hi - lo
    centre = (lo + hi) / 2
    triangles = sum(len(p.vertices) - 2 for ob in built for p in ob.data.polygons)
    print('SIZE', round(size.x, 4), round(size.y, 4), round(size.z, 4), 'tris', triangles)

    camera_data = bpy.data.cameras.new('camera')
    camera_data.lens = 70
    camera = bpy.data.objects.new('camera', camera_data)
    collection.objects.link(camera)
    scene.camera = camera
    sphere_radius = size.length / 2
    camera_data.clip_start = sphere_radius * 0.05
    camera_data.clip_end = sphere_radius * 200

    world = bpy.data.worlds.new('World')
    world.use_nodes = True
    scene.world = world
    scene.render.resolution_percentage = SCALE
    scene.view_settings.view_transform = 'Standard'

    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.show_shadows = False
    scene.render.resolution_x = 900
    scene.render.resolution_y = 760
    for name, direction in SHAPE_VIEWS.items():
        if 'shape' in VIEWS:
            aim(scene, camera, centre, direction, sphere_radius)
            render(scene, name)

    extent = max(size) * 12
    floor = bpy.data.meshes.new('floor')
    floor.from_pydata([(-extent, -extent, lo.z), (extent, -extent, lo.z), (extent, extent, lo.z), (-extent, extent, lo.z)], [], [[0, 1, 2, 3]])
    floor.materials.append(materials.get('backdrop'))
    collection.objects.link(bpy.data.objects.new('floor', floor))
    reach = max(size) * 2.4
    lights = [
        area_light(collection, 'key', centre + Vector((-reach, -reach * 0.6, reach * 1.3)), centre, reach * 0.7, KEY_WATTS_PER_M2),
        area_light(collection, 'fill', centre + Vector((reach * 1.2, -reach, reach * 0.5)), centre, reach * 1.6, FILL_WATTS_PER_M2),
        area_light(collection, 'rim', centre + Vector((reach * 0.3, reach * 1.4, reach)), centre, reach, RIM_WATTS_PER_M2),
    ]
    background = world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (0.78, 0.79, 0.82, 1.0)
    background.inputs['Strength'].default_value = 0.12

    studio.use_cycles(scene, SAMPLES)
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1100
    aim(scene, camera, centre, BEAUTY_VIEW, sphere_radius)
    camera_data.dof.use_dof = True
    camera_data.dof.focus_distance = (camera.location - centre).length
    camera_data.dof.aperture_fstop = BEAUTY_FSTOP
    if 'beauty' in VIEWS:
        render(scene, 'beauty')
    if 'night' in VIEWS and glows(built):
        for light in lights:
            light.data.energy *= NIGHT_LIGHT
        background.inputs['Strength'].default_value = NIGHT_WORLD
        render(scene, 'night')


main()
