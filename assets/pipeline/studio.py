import math

import bmesh
import bpy
from mathutils import Vector

from kit import Part

WALL_Y = 0.62
WALL_LEFT = -4.0
WALL_RIGHT = 4.2
WALL_HEIGHT = 6.0
WING_LENGTH = 16.0
WING_SPLAY = math.radians(35)
WALL_ROWS = [0.0, 0.3, 0.6, 0.922, 1.26, 1.6, 1.94, 2.278, 2.7, 3.2, 3.8, 4.4, 5.2, WALL_HEIGHT]
FLOOR_RINGS = [0.01, 0.02, 0.04, 0.07, 0.1, 0.14, 0.19, 0.25, 0.32, 0.4, 0.5, 0.62, 0.76, 0.88, 1.0]
BACK_STEP = 0.25
WING_STEP = 0.5
FRONT_STEPS = 24
LED_WIDTH = 0.03
LED_PROUD = 0.005
SKIRTING = (0.05, 0.078)
SEAM_X = -0.6
LEFT_LINE = [(0.0, 1.1), (3.0, 1.1), (5.6, 4.2), (WING_LENGTH, 4.2)]
LEFT_BACK_LINE = [(0.0, 1.1), (1.2, 1.1), (2.7, 3.9), (2.7, WALL_HEIGHT)]
RIGHT_LINE = [(0.0, 1.4), (2.5, 1.4), (5.0, 4.4), (WING_LENGTH, 4.4)]
RIGHT_BACK_LINE = [(0.0, 1.4), (0.6, 1.4), (1.5, 3.2), (1.5, WALL_HEIGHT)]

WINDOW_CENTRE = (1.3, 0.6, 1.6)
WINDOW_SIZE = (1.5, 1.3)
WINDOW_BEAM_TARGET = (-0.5, -0.3, 0.74)


def behind_window(distance=0.3):
    centre = Vector(WINDOW_CENTRE)
    return tuple(centre - (Vector(WINDOW_BEAM_TARGET) - centre).normalized() * distance)


STREET_LAMP_COLOR = (1.0, 0.58, 0.22)
PICTURE_LAMP_GLOW = 60.0
DAY = {
    'world_color': (0.80, 0.82, 0.86),
    'world_strength': 0.16,
    'glow': {'picture_lamp': 0.0},
    'lights': [
        {'name': 'key', 'location': (-3.0, -2.2, 7.6), 'target': (0.0, 0.0, 0.5), 'size': 3.6, 'watts_per_m2': 28.0, 'color': (1.0, 0.985, 0.96)},
        {'name': 'sun', 'location': behind_window(), 'target': WINDOW_BEAM_TARGET, 'rect': WINDOW_SIZE, 'spread_degrees': 4.0, 'watts': 420.0, 'color': (1.0, 0.86, 0.66)},
        {'name': 'skylight', 'location': (-5.2, -3.4, 2.9), 'target': (-2.6, WALL_Y, 1.2), 'rect': (1.3, 1.5), 'spread_degrees': 7.0, 'watts': 110.0, 'color': (1.0, 0.9, 0.74)},
        {'name': 'top', 'location': (0.0, 0.5, 9.5), 'target': (0.0, 0.0, 0.0), 'size': 9.0, 'watts_per_m2': 6.0, 'color': (0.97, 0.98, 1.0)},
    ],
}
NIGHT = {
    'world_color': (0.10, 0.13, 0.22),
    'world_strength': 0.035,
    'glow': {'picture_lamp': PICTURE_LAMP_GLOW},
    'lights': [
        {'name': 'moon', 'location': (3.5, 4.0, 8.0), 'target': (0.0, 0.0, 0.5), 'size': 6.0, 'watts_per_m2': 0.35, 'color': (0.62, 0.72, 1.0)},
        {'name': 'street', 'location': behind_window(), 'target': WINDOW_BEAM_TARGET, 'rect': WINDOW_SIZE, 'spread_degrees': 12.0, 'watts': 26.0, 'color': STREET_LAMP_COLOR},
    ],
}
MODES = {'day': DAY, 'night': NIGHT}


def window_hole(frame=0.028):
    half_w, half_h = WINDOW_SIZE[0] / 2 + frame, WINDOW_SIZE[1] / 2 + frame
    return WINDOW_CENTRE[0] - half_w, WINDOW_CENTRE[0] + half_w, WINDOW_CENTRE[2] - half_h, WINDOW_CENTRE[2] + half_h


def steps_between(start, end, step):
    count = max(1, int(round((end - start).length / step)))
    return [start.lerp(end, index / count) for index in range(count + 1)]


def wall_between(part, columns, skip=None):
    for left, right in zip(columns, columns[1:]):
        for low, high in zip(WALL_ROWS, WALL_ROWS[1:]):
            if skip is not None and skip((left.x + right.x) / 2, (low + high) / 2):
                continue
            part.poly([(left.x, left.y, low), (right.x, right.y, low), (right.x, right.y, high), (left.x, left.y, high)], 'backdrop')


def led_line(part, origin, along, inward, path, material):
    for (s0, z0), (s1, z1) in zip(path, path[1:]):
        run = Vector((s1 - s0, z1 - z0)).normalized()
        across = Vector((-run.y, run.x)) * LED_WIDTH / 2
        corners = [(s0 - across.x, z0 - across.y), (s1 - across.x, z1 - across.y), (s1 + across.x, z1 + across.y), (s0 + across.x, z0 + across.y)]
        part.poly([tuple(origin + along * s + inward * LED_PROUD + Vector((0.0, 0.0, z))) for s, z in corners], material)


def room_corners():
    left, right = Vector((WALL_LEFT, WALL_Y, 0.0)), Vector((WALL_RIGHT, WALL_Y, 0.0))
    left_way = Vector((-math.cos(WING_SPLAY), -math.sin(WING_SPLAY), 0.0))
    right_way = Vector((math.cos(WING_SPLAY), -math.sin(WING_SPLAY), 0.0))
    return left, right, left_way, right_way


def wall_runs():
    left, right, left_way, right_way = room_corners()
    return [
        (left + left_way * WING_LENGTH, -left_way, WING_LENGTH),
        (left, Vector((1.0, 0.0, 0.0)), WALL_RIGHT - WALL_LEFT),
        (right, right_way, WING_LENGTH),
    ]


def back_columns():
    x0, x1, _, _ = window_hole()
    stops = sorted({round(WALL_LEFT + BACK_STEP * index, 4) for index in range(int((WALL_RIGHT - WALL_LEFT) / BACK_STEP) + 1)} | {x0, x1, WALL_RIGHT})
    return [Vector((x, WALL_Y, 0.0)) for x in stops]


def build_backdrop(collection):
    part = Part('backdrop')
    left, right, left_way, right_way = room_corners()
    left_end, right_end = left + left_way * WING_LENGTH, right + right_way * WING_LENGTH
    left_wing = steps_between(left_end, left, WING_STEP)
    right_wing = steps_between(right, right_end, WING_STEP)
    front = steps_between(right_end, left_end, (right_end - left_end).length / FRONT_STEPS)
    rim = left_wing + back_columns()[1:] + right_wing[1:] + front[1:]
    for here, there in zip(rim, rim[1:]):
        part.poly([(0.0, 0.0, 0.0), tuple(here * FLOOR_RINGS[0]), tuple(there * FLOOR_RINGS[0])], 'backdrop')
        for near, far in zip(FLOOR_RINGS, FLOOR_RINGS[1:]):
            part.poly([tuple(here * near), tuple(here * far), tuple(there * far), tuple(there * near)], 'backdrop')
    bmesh.ops.remove_doubles(part.bm, verts=list(part.bm.verts), dist=1e-5)
    return part.finish(collection, facing=(0.0, 0.0, 1.0))


def build_walls(collection):
    walls = Part('walls')
    left, right, left_way, right_way = room_corners()
    x0, x1, z0, z1 = window_hole()
    wall_between(walls, steps_between(left + left_way * WING_LENGTH, left, WING_STEP))
    wall_between(walls, back_columns(), skip=lambda x, z: x0 < x < x1 and z0 < z < z1)
    wall_between(walls, steps_between(right, right + right_way * WING_LENGTH, WING_STEP))
    bmesh.ops.remove_doubles(walls.bm, verts=list(walls.bm.verts), dist=1e-5)
    lines = Part('wall_lines')
    inward_left = Vector((math.sin(WING_SPLAY), -math.cos(WING_SPLAY), 0.0))
    inward_right = Vector((-math.sin(WING_SPLAY), -math.cos(WING_SPLAY), 0.0))
    inward_back = Vector((0.0, -1.0, 0.0))
    skirt = lambda length: [(0.0, sum(SKIRTING) / 2), (length, sum(SKIRTING) / 2)]
    led_line(lines, left, left_way, inward_left, LEFT_LINE, 'led_wall_cyan')
    led_line(lines, left, left_way, inward_left, skirt(WING_LENGTH), 'led_wall_cyan')
    led_line(lines, right, right_way, inward_right, RIGHT_LINE, 'led_wall_pink')
    led_line(lines, right, right_way, inward_right, skirt(WING_LENGTH), 'led_wall_pink')
    led_line(lines, left, Vector((1.0, 0.0, 0.0)), inward_back, LEFT_BACK_LINE, 'led_wall_cyan')
    led_line(lines, left, Vector((1.0, 0.0, 0.0)), inward_back, skirt(SEAM_X - WALL_LEFT), 'led_wall_cyan')
    led_line(lines, right, Vector((-1.0, 0.0, 0.0)), inward_back, RIGHT_BACK_LINE, 'led_wall_pink')
    led_line(lines, right, Vector((-1.0, 0.0, 0.0)), inward_back, skirt(WALL_RIGHT - SEAM_X), 'led_wall_pink')
    return walls.finish(collection, facing=(0.0, -2.0, 1.5)), lines.finish(collection, facing=(0.0, -2.0, 1.5))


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
    for name, strength in rig['glow'].items():
        material = bpy.data.materials.get(name)
        if material is not None:
            for node in material.node_tree.nodes:
                if node.type == 'BSDF_PRINCIPLED':
                    node.inputs['Emission Strength'].default_value = strength
    return [add_light(collection, spec) for spec in rig['lights']]


def clear_lights(lights):
    for ob in lights:
        data = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.lights.remove(data)
