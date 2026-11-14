import math

import bpy
from mathutils import Vector

from kit import Part

FLOOR_RADIUS = 9.0
COVE_RADIUS = 7.0
WALL_TOP = 14.0
FLOOR_RINGS = [0.02, 0.2, 0.4, 0.6, 0.8, 1.0, 1.25, 1.5, 1.8, 2.2, 2.7, 3.3, 4.0, 5.0, 6.2, 7.5]
COVE_STEPS = 24
SEGMENTS = 96

WINDOW_CENTRE = (1.3, 0.735, 1.05)
WINDOW_SIZE = (1.6, 2.1)
WINDOW_BEAM_TARGET = (-0.5, -0.3, 0.74)


def behind_window(distance=0.3):
    centre = Vector(WINDOW_CENTRE)
    return tuple(centre - (Vector(WINDOW_BEAM_TARGET) - centre).normalized() * distance)


STREET_LAMP_COLOR = (1.0, 0.58, 0.22)
DAY = {
    'world_color': (0.80, 0.82, 0.86),
    'world_strength': 0.16,
    'lights': [
        {'name': 'key', 'location': (-3.0, -2.2, 7.6), 'target': (0.0, 0.0, 0.5), 'size': 3.6, 'watts_per_m2': 28.0, 'color': (1.0, 0.985, 0.96)},
        {'name': 'sun', 'location': behind_window(), 'target': WINDOW_BEAM_TARGET, 'rect': WINDOW_SIZE, 'spread_degrees': 4.0, 'watts': 420.0, 'color': (1.0, 0.86, 0.66)},
        {'name': 'top', 'location': (0.0, 0.5, 9.5), 'target': (0.0, 0.0, 0.0), 'size': 9.0, 'watts_per_m2': 6.0, 'color': (0.97, 0.98, 1.0)},
    ],
}
NIGHT = {
    'world_color': (0.10, 0.13, 0.22),
    'world_strength': 0.035,
    'lights': [
        {'name': 'moon', 'location': (3.5, 4.0, 8.0), 'target': (0.0, 0.0, 0.5), 'size': 6.0, 'watts_per_m2': 0.35, 'color': (0.62, 0.72, 1.0)},
        {'name': 'street', 'location': behind_window(), 'target': WINDOW_BEAM_TARGET, 'rect': WINDOW_SIZE, 'spread_degrees': 12.0, 'watts': 26.0, 'color': STREET_LAMP_COLOR},
    ],
}
MODES = {'day': DAY, 'night': NIGHT}


def build_backdrop(collection):
    part = Part('backdrop')
    profile = [(radius, 0.0, 'backdrop') for radius in FLOOR_RINGS] + [(FLOOR_RADIUS, 0.0, 'backdrop')]
    for step in range(1, COVE_STEPS + 1):
        angle = math.radians(90 * step / COVE_STEPS)
        profile.append((FLOOR_RADIUS + COVE_RADIUS * math.sin(angle), COVE_RADIUS - COVE_RADIUS * math.cos(angle), 'backdrop'))
    profile.append((FLOOR_RADIUS + COVE_RADIUS, WALL_TOP, 'backdrop'))
    part.revolve((0.0, 0.0, 0.0), 'z', profile, segments=SEGMENTS, cap=False)
    centre = [(0.02 * math.cos(2 * math.pi * i / SEGMENTS), 0.02 * math.sin(2 * math.pi * i / SEGMENTS), 0.0) for i in range(SEGMENTS)]
    part.poly(centre, 'backdrop', outward=(0, 0, 1))
    return part.finish(collection, facing=(0.0, 0.0, 3.0))


def aim_at(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()


def add_light(collection, spec):
    location, target = Vector(spec['location']), Vector(spec['target'])
    if 'rect' in spec:
        data = bpy.data.lights.new(spec['name'], 'AREA')
        data.shape = 'RECTANGLE'
        data.size, data.size_y = spec['rect']
        data.spread = math.radians(spec['spread_degrees'])
        data.energy = spec['watts']
    else:
        data = bpy.data.lights.new(spec['name'], 'AREA')
        data.shape = 'DISK'
        data.size = spec['size']
        data.energy = spec['watts_per_m2'] * (target - location).length_squared
    data.color = spec.get('color', (1.0, 1.0, 1.0))
    ob = bpy.data.objects.new(spec['name'], data)
    ob.location = location
    aim_at(ob, target)
    collection.objects.link(ob)
    return ob


def use_cycles(scene, samples, denoise=True, bounces=8):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = denoise
    scene.cycles.max_bounces = bounces
    scene.cycles.diffuse_bounces = bounces


def light_scene(scene, collection, mode):
    rig = MODES[mode]
    world = scene.world or bpy.data.worlds.new('World')
    world.use_nodes = True
    scene.world = world
    background = world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (*rig['world_color'], 1.0)
    background.inputs['Strength'].default_value = rig['world_strength']
    return [add_light(collection, spec) for spec in rig['lights']]


def clear_lights(lights):
    for ob in lights:
        data = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.lights.remove(data)
