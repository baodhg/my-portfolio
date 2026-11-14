import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

OUT_DIR = sys.argv[sys.argv.index('--') + 1]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'view.json'), encoding='utf-8') as handle:
    VIEW = json.load(handle)
SAMPLES = int(os.environ.get('VIEW_SAMPLES', '96'))
PERCENT = int(os.environ.get('VIEW_PERCENT', '100'))
RESOLUTION = (4096, 2304)
LONGITUDE = math.radians(VIEW['longitudeDegrees'])
LATITUDE = tuple(math.radians(value) for value in VIEW['latitudeDegrees'])
RIVER_FAR = 360.0
HAZE_REACH = 9000.0
STREET = 62.0
BRIDGE_X = float(VIEW['bridgeX'])
ROAD_Y = float(VIEW['roadCentre'])
LAYERS = ('far', 'mid', 'near')
CABLE_HUES = [(1.0, 0.12, 0.5), (0.15, 0.35, 1.0)]
FEATURES = [
    ('setback', 60.0, 450.0, 46.0, 40.0, 212.0),
    ('chamfer', -330.0, 520.0, 44.0, 44.0, 220.0),
    ('twin', -215.0, 650.0, 40.0, 34.0, 172.0),
    ('round', 190.0, 480.0, 42.0, 42.0, 184.0),
    ('slab', 310.0, 590.0, 62.0, 24.0, 152.0),
    ('slab', -480.0, 650.0, 58.0, 22.0, 166.0),
    ('setback', 440.0, 700.0, 42.0, 38.0, 176.0),
    ('setback', -640.0, 520.0, 38.0, 36.0, 142.0),
    ('round', 600.0, 560.0, 36.0, 36.0, 128.0),
    ('chamfer', -30.0, 760.0, 38.0, 38.0, 158.0),
    ('bundle', -850.0, 1400.0, 72.0, 72.0, 420.0),
    ('setback', 1150.0, 2500.0, 74.0, 74.0, 440.0),
]
LOTUS = (-90.0, 480.0, 262.0)
BUNDLE_STEPS = ((0.64, 0.84, 0.7), (0.9, 1.0, 0.86), (0.72, 0.8, 0.62))


def hazed(tree, shader, haze, reach=HAZE_REACH):
    camera = tree.nodes.new('ShaderNodeCameraData')
    scale = tree.nodes.new('ShaderNodeMath')
    scale.operation = 'DIVIDE'
    scale.inputs[1].default_value = reach
    scale.use_clamp = True
    tree.links.new(camera.outputs['View Z Depth'], scale.inputs[0])
    fog = tree.nodes.new('ShaderNodeEmission')
    fog.inputs['Color'].default_value = (*haze, 1.0)
    mix = tree.nodes.new('ShaderNodeMixShader')
    tree.links.new(scale.outputs[0], mix.inputs['Fac'])
    tree.links.new(shader, mix.inputs[1])
    tree.links.new(fog.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], tree.nodes['Material Output'].inputs['Surface'])


def plain(name, color, roughness, haze, metallic=0.0, emission=None):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1.0)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if emission:
        shader.inputs['Emission Color'].default_value = (*emission[0], 1.0)
        shader.inputs['Emission Strength'].default_value = emission[1]
    hazed(tree, shader.outputs[0], haze)
    return material


def facade(name, glass, frame, haze, night, window, mortar=0.28, metal=0.85, lit=(0.94, 0.988), glow=(0.3, 1.3)):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    position = tree.nodes.new('ShaderNodeNewGeometry')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(position.outputs['Position'], split.inputs[0])
    along = tree.nodes.new('ShaderNodeMath')
    tree.links.new(split.outputs['X'], along.inputs[0])
    tree.links.new(split.outputs['Y'], along.inputs[1])
    join = tree.nodes.new('ShaderNodeCombineXYZ')
    tree.links.new(along.outputs[0], join.inputs['X'])
    tree.links.new(split.outputs['Z'], join.inputs['Y'])

    def bricks(first, second, joint, bias, scale=1.0):
        node = tree.nodes.new('ShaderNodeTexBrick')
        node.inputs['Scale'].default_value = scale
        node.inputs['Brick Width'].default_value = window[0]
        node.inputs['Row Height'].default_value = window[1]
        node.inputs['Mortar Size'].default_value = mortar
        node.inputs['Mortar Smooth'].default_value = 0.0
        node.inputs['Bias'].default_value = bias
        node.inputs['Color1'].default_value = (*first, 1.0)
        node.inputs['Color2'].default_value = (*second, 1.0)
        node.inputs['Mortar'].default_value = (*joint, 1.0)
        node.offset = 0.0
        tree.links.new(join.outputs[0], node.inputs['Vector'])
        return node

    panes = bricks(glass, tuple(c * 0.78 for c in glass), frame, 0.0)
    tree.links.new(panes.outputs['Color'], shader.inputs['Base Color'])
    rough = tree.nodes.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = 0.07
    rough.inputs['To Max'].default_value = 0.6
    tree.links.new(panes.outputs['Fac'], rough.inputs['Value'])
    tree.links.new(rough.outputs[0], shader.inputs['Roughness'])
    shine = tree.nodes.new('ShaderNodeMapRange')
    shine.inputs['To Min'].default_value = metal
    shine.inputs['To Max'].default_value = 0.0
    tree.links.new(panes.outputs['Fac'], shine.inputs['Value'])
    tree.links.new(shine.outputs[0], shader.inputs['Metallic'])
    if night:
        dark = (0.0, 0.0, 0.0)
        warm = bricks((1.0, 0.78, 0.48), dark, dark, lit[0])
        cool = bricks((0.6, 0.8, 1.0), dark, dark, lit[1], 1.37)
        both = tree.nodes.new('ShaderNodeMixRGB')
        both.blend_type = 'ADD'
        both.inputs['Fac'].default_value = 1.0
        tree.links.new(warm.outputs['Color'], both.inputs[1])
        tree.links.new(cool.outputs['Color'], both.inputs[2])
        info = tree.nodes.new('ShaderNodeObjectInfo')
        level = tree.nodes.new('ShaderNodeMapRange')
        level.inputs['To Min'].default_value = glow[0]
        level.inputs['To Max'].default_value = glow[1]
        tree.links.new(info.outputs['Random'], level.inputs['Value'])
        tree.links.new(both.outputs[0], shader.inputs['Emission Color'])
        tree.links.new(level.outputs[0], shader.inputs['Emission Strength'])
    hazed(tree, shader.outputs[0], haze)
    return material


def assign(ob, material):
    if not ob.data.materials:
        ob.data.materials.append(None)
    ob.material_slots[0].link = 'OBJECT'
    ob.material_slots[0].material = material


def unit_cube():
    mesh = bpy.data.meshes.new('block')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def unit_wedge():
    mesh = bpy.data.meshes.new('wedge')
    mesh.from_pydata(
        [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (-1, 0, 1), (1, 0, 1)],
        [],
        [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)],
    )
    mesh.update()
    return mesh


def unit_ball():
    mesh = bpy.data.meshes.new('ball')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return mesh


def crown_meshes():
    shape = random.Random(3)
    meshes = []
    for index in range(4):
        mesh = bpy.data.meshes.new('crown_{}'.format(index))
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        drift = Vector((shape.uniform(0.0, 40.0), shape.uniform(0.0, 40.0), shape.uniform(0.0, 40.0)))
        for vert in bm.verts:
            vert.co *= 1.0 + 0.3 * noise.noise(vert.co * 1.6 + drift) + 0.08 * noise.noise(vert.co * 5.0 + drift)
        bm.to_mesh(mesh)
        bm.free()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        meshes.append(mesh)
    return meshes


class Site:
    def __init__(self, collection):
        self.collection = collection
        self.cube = unit_cube()
        self.wedge = unit_wedge()
        self.crowns = crown_meshes()
        self.ball = unit_ball()
        self.layer = 'far'
        self.objects = []

    def place(self, name, mesh, location, scale, material, turn=0.0):
        ob = bpy.data.objects.new(name, mesh)
        ob.location = location
        ob.scale = scale
        ob.rotation_euler = (0.0, 0.0, turn)
        assign(ob, material)
        self.collection.objects.link(ob)
        ob['layer'] = self.layer
        self.objects.append(ob)
        return ob

    def block(self, x, y, low, high, width, depth, material):
        return self.place('block', self.cube, (x, y, (low + high) / 2), (width / 2, depth / 2, (high - low) / 2), material)

    def dot(self, x, y, z, size, material):
        ob = self.place('dot', self.ball, (x, y, z), (size, size, size), material)
        ob.visible_diffuse = False
        return ob

    def turn_since(self, start, centre, angle):
        pivot = Matrix.Translation((centre[0], centre[1], 0.0))
        spin = pivot @ Matrix.Rotation(angle, 4, 'Z') @ pivot.inverted()
        for ob in self.objects[start:]:
            ob.matrix_basis = spin @ ob.matrix_basis

    def roof(self, x, y, base, width, depth, rise, material, turn=0.0):
        return self.place('roof', self.wedge, (x, y, base), (width / 2, depth / 2, rise), material, turn)

    def prism(self, x, y, low, high, radius_x, radius_y, sides, material, top=1.0, turn=0.0, smooth=False):
        mesh = bpy.data.meshes.new('prism')
        ring = [(math.cos(turn + 2 * math.pi * i / sides), math.sin(turn + 2 * math.pi * i / sides)) for i in range(sides)]
        verts = [(radius_x * cx, radius_y * cy, 0.0) for cx, cy in ring] + [(radius_x * top * cx, radius_y * top * cy, high - low) for cx, cy in ring]
        faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
        faces.append(tuple(range(sides, 2 * sides)))
        faces.append(tuple(reversed(range(sides))))
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        if smooth:
            for polygon in list(mesh.polygons)[:sides]:
                polygon.use_smooth = True
        ob = bpy.data.objects.new('prism', mesh)
        ob.location = (x, y, low)
        ob.active_material = material
        self.collection.objects.link(ob)
        ob['layer'] = self.layer
        self.objects.append(ob)
        return ob

    def rod(self, start, end, radius, material):
        start, end = Vector(start), Vector(end)
        mesh = bpy.data.meshes.new('rod')
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=radius, radius2=radius, depth=(end - start).length)
        bm.to_mesh(mesh)
        bm.free()
        ob = bpy.data.objects.new('rod', mesh)
        ob.location = (start + end) / 2
        ob.rotation_euler = (end - start).to_track_quat('Z', 'Y').to_euler()
        ob.active_material = material
        self.collection.objects.link(ob)
        ob['layer'] = self.layer
        self.objects.append(ob)
        return ob

    def lofted(self, name, rings, material):
        mesh = bpy.data.meshes.new(name)
        bm = bmesh.new()
        loops = []
        for centre, rx, ry, z in rings:
            loops.append([bm.verts.new((centre[0] + rx * math.cos(2 * math.pi * i / 48), centre[1] + ry * math.sin(2 * math.pi * i / 48), z)) for i in range(48)])
        for low, high in zip(loops, loops[1:]):
            for i in range(48):
                bm.faces.new([low[i], low[(i + 1) % 48], high[(i + 1) % 48], high[i]])
        bm.faces.new(loops[-1])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        ob = bpy.data.objects.new(name, mesh)
        ob.active_material = material
        self.collection.objects.link(ob)
        ob['layer'] = self.layer
        self.objects.append(ob)
        return ob


def build(mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    night = mode == 'night'
    scene = bpy.context.scene
    site = Site(scene.collection)
    rng = random.Random(81)
    extras = random.Random(7)
    sparks = random.Random(11)
    haze = (0.03, 0.026, 0.03) if night else (0.56, 0.7, 0.88)

    def glow(hue, strength):
        return (hue, strength if night else 0.0)

    curtain = [
        facade('curtain_{}'.format(index), glass, frame, haze, night, (2.4 + index * 0.3, 3.6 + (index % 2) * 0.4), mortar=0.22)
        for index, (glass, frame) in enumerate([
            ((0.16, 0.3, 0.46), (0.7, 0.72, 0.75)),
            ((0.22, 0.36, 0.44), (0.18, 0.2, 0.23)),
            ((0.1, 0.2, 0.34), (0.55, 0.57, 0.6)),
            ((0.3, 0.38, 0.44), (0.82, 0.82, 0.8)),
            ((0.14, 0.28, 0.32), (0.25, 0.27, 0.3)),
            ((0.42, 0.34, 0.24), (0.5, 0.44, 0.36)),
        ])
    ]
    ribbon = [
        facade('ribbon_{}'.format(index), (0.08, 0.12, 0.16), tuple(c * 0.62 for c in wall), haze, night, (36.0, 3.4), mortar=1.25, metal=0.6, lit=(0.8, 0.96), glow=(0.25, 0.9))
        for index, wall in enumerate([(0.78, 0.77, 0.74), (0.66, 0.62, 0.56), (0.84, 0.84, 0.86)])
    ]
    punched = [
        facade('punched_{}'.format(index), (0.07, 0.09, 0.11), tuple(c * 0.56 for c in wall), haze, night, (3.0, 3.3), mortar=1.2, metal=0.4, lit=(0.78, 0.95), glow=(0.25, 0.8))
        for index, wall in enumerate([(0.86, 0.72, 0.5), (0.8, 0.78, 0.72), (0.56, 0.7, 0.78), (0.82, 0.5, 0.36), (0.66, 0.66, 0.64), (0.9, 0.78, 0.52)])
    ]
    concrete = plain('concrete', (0.6, 0.6, 0.58), 0.8, haze)
    dark = plain('dark', (0.06, 0.065, 0.07), 0.5, haze)
    stone = plain('stone', (0.7, 0.66, 0.6), 0.75, haze)
    tile = plain('tile', (0.42, 0.15, 0.09), 0.8, haze)
    garden = plain('garden', (0.012, 0.02, 0.012) if night else (0.08, 0.2, 0.06), 0.9, haze)
    bark = plain('bark', (0.02, 0.016, 0.012) if night else (0.16, 0.11, 0.07), 0.9, haze)
    crown_light = plain('crown_light', (0.9, 0.86, 0.78), 0.5, haze, emission=glow((1.0, 0.8, 0.5), 14.0))
    beacon = plain('beacon', (1.0, 0.1, 0.1), 0.4, haze, emission=glow((1.0, 0.08, 0.1), 400.0))
    leds = [plain('led_{}'.format(index), (0.5, 0.5, 0.5), 0.5, haze, emission=glow(hue, 9.0)) for index, hue in enumerate([(0.1, 0.9, 0.8), (1.0, 0.1, 0.15), (0.15, 0.35, 1.0), (1.0, 0.2, 0.7), (1.0, 0.75, 0.3)])]
    flags = [plain('flag_{}'.format(index), (0.5, 0.5, 0.5), 0.5, haze, emission=(hue, 1.8)) for index, hue in enumerate([(0.1, 0.25, 1.0), (1.0, 0.08, 0.12), (0.9, 0.9, 1.0)])]
    street = [plain('street_{}'.format(index), (0.5, 0.5, 0.5), 0.5, haze, emission=(hue, 16.0)) for index, hue in enumerate([(1.0, 0.7, 0.35), (1.0, 0.6, 0.3), (1.0, 0.82, 0.55), (1.0, 0.75, 0.4), (0.3, 0.8, 1.0), (1.0, 0.3, 0.6)])]
    hotel = plain('hotel', (0.62, 0.54, 0.4), 0.7, haze, emission=glow((1.0, 0.55, 0.18), 0.3))
    hull = plain('hull', (0.1, 0.1, 0.1) if night else (0.9, 0.9, 0.88), 0.25, haze, emission=glow((1.0, 0.85, 0.7), 0.25))
    navy = plain('navy', (0.01, 0.015, 0.03) if night else (0.03, 0.06, 0.14), 0.25, haze)
    teak = plain('teak', (0.03, 0.02, 0.012) if night else (0.42, 0.27, 0.14), 0.6, haze)
    pool = plain('pool', (0.02, 0.2, 0.3) if night else (0.05, 0.45, 0.6), 0.08, haze, emission=glow((0.1, 0.8, 1.0), 2.5))
    panel = plain('panel', (0.02, 0.03, 0.07), 0.2, haze, metallic=0.6)
    cabin = plain('cabin', (0.03, 0.04, 0.05), 0.12, haze, emission=glow((1.0, 0.72, 0.4), 4.0))
    marking_far = plain('marking_far', (0.03, 0.03, 0.03) if night else (0.7, 0.7, 0.66), 0.6, haze)
    pavement = plain('pavement', (0.05, 0.05, 0.05) if night else (0.46, 0.45, 0.42), 0.8, haze)
    foam = plain('foam', (0.04, 0.05, 0.06) if night else (0.34, 0.42, 0.4), 0.35, haze)
    distant = plain('distant', (0.03, 0.03, 0.04) if night else (0.36, 0.4, 0.46), 0.8, haze, emission=glow((1.0, 0.8, 0.55), 0.012))
    flora = random.Random(5)
    foliage = [plain('foliage_{}'.format(index), (0.012, 0.02, 0.012) if night else tone, 0.9, haze) for index, tone in enumerate([(0.06, 0.2, 0.05), (0.1, 0.24, 0.06), (0.05, 0.14, 0.07), (0.14, 0.24, 0.07), (0.07, 0.17, 0.04)])]
    leaves = [plain('leaf_{}'.format(index), (0.01, 0.018, 0.012) if night else tone, 0.9, haze) for index, tone in enumerate([(0.05, 0.16, 0.04), (0.08, 0.2, 0.05), (0.04, 0.12, 0.05), (0.11, 0.2, 0.06)])]

    water = bpy.data.materials.new('river')
    water.use_nodes = True
    surface = water.node_tree.nodes['Principled BSDF']
    surface.inputs['Base Color'].default_value = (0.02, 0.03, 0.05, 1.0) if night else (0.12, 0.16, 0.13, 1.0)
    surface.inputs['Roughness'].default_value = 0.06
    ripple = water.node_tree.nodes.new('ShaderNodeTexNoise')
    ripple.inputs['Scale'].default_value = 0.06
    ripple.inputs['Detail'].default_value = 6.0
    bump = water.node_tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.6 if night else 0.5
    bump.inputs['Distance'].default_value = 1.0
    water.node_tree.links.new(ripple.outputs['Fac'], bump.inputs['Height'])
    water.node_tree.links.new(bump.outputs[0], surface.inputs['Normal'])
    hazed(water.node_tree, surface.outputs[0], haze)
    site.block(0.0, (RIVER_FAR - 420.0) / 2, -2.0, 0.0, 9000.0, RIVER_FAR + 420.0, water)
    asphalt = plain('asphalt', (0.02, 0.02, 0.022) if night else (0.13, 0.13, 0.14), 0.9, haze)
    site.block(0.0, RIVER_FAR + 3000.0, -1.5, 1.5, 9000.0, 6000.0, asphalt)
    site.block(0.0, RIVER_FAR + 3.0, -1.5, 3.2, 9000.0, 6.0, stone)
    site.block(0.0, RIVER_FAR + 22.0, 1.5, 2.0, 9000.0, 30.0, stone)
    site.layer = 'near'
    lawn = plain('lawn', (0.02, 0.04, 0.025) if night else (0.14, 0.27, 0.1), 0.9, haze)
    site.block(0.0, -400.0, -1.0, 2.0, 9000.0, 800.0, lawn)
    promenade = plain('promenade', (0.1, 0.1, 0.11) if night else (0.56, 0.54, 0.5), 0.7, haze)
    site.block(0.0, -20.0, 0.2, 2.2, 9000.0, 28.0, promenade)
    site.block(0.0, -3.0, 0.2, 3.4, 9000.0, 1.2, stone)

    def tree(x, y, base, size):
        site.block(x, y, base, base + size * 0.7, size * 0.12, size * 0.12, bark)
        tone = rng.choice(leaves)
        for _ in range(3):
            radius = size * rng.uniform(0.45, 0.7)
            site.place('leafage', rng.choice(site.crowns), (x + rng.uniform(-0.45, 0.45) * size, y + rng.uniform(-0.45, 0.45) * size, base + size * rng.uniform(0.7, 1.15)), (radius, radius, radius * rng.uniform(0.75, 1.0)), tone, rng.uniform(0.0, 6.28))
        for _ in range(3):
            radius = size * flora.uniform(0.3, 0.5)
            site.place('leafage', flora.choice(site.crowns), (x + flora.uniform(-0.6, 0.6) * size, y + flora.uniform(-0.6, 0.6) * size, base + size * flora.uniform(0.75, 1.3)), (radius, radius, radius * flora.uniform(0.7, 1.0)), flora.choice(foliage), flora.uniform(0.0, 6.28))

    for index in range(380):
        x = -900.0 + index * 4.74 + rng.uniform(-1.5, 1.5)
        if abs(x - BRIDGE_X) < 16.0:
            x += 34.0
        tree(x, (-24.0, -29.0, -34.0)[index % 3] + rng.uniform(-1.0, 1.0), 2.0, rng.uniform(5.0, 8.5))
    site.layer = 'far'
    for index in range(150):
        tree(-1800.0 + index * 24.0 + rng.uniform(-4.0, 4.0), RIVER_FAR + rng.uniform(14.0, 30.0), 2.0, rng.uniform(6.0, 9.0))

    def crest(x, y, top, width, depth, lit):
        site.block(x, y, top, top + 1.4, width + 1.6, depth + 1.6, crown_light if lit else concrete)
        site.block(x, y, top + 1.4, top + 5.5, width * 0.34, depth * 0.34, concrete)

    def strips(x, y, width, depth, top, hue):
        if night:
            for edge in (-1.0, 1.0):
                site.block(x + edge * width / 2, y - depth / 2, 0.0, top, 1.4, 1.4, hue)

    def podium(x, y, width, depth, material):
        site.block(x, y, 0.0, 17.0, width * 1.5, depth * 1.45, material)
        site.block(x, y, 17.0, 18.0, width * 1.5 + 1.2, depth * 1.45 + 1.2, concrete)
        site.block(x, y - depth * 0.5, 18.0, 18.6, width * 1.2, depth * 0.3, garden)

    def setback(x, y, width, depth, height, material, lit, striped, hue):
        podium(x, y, width, depth, rng.choice(punched))
        for share, low, high in ((1.0, 0.0, 0.56), (0.82, 0.56, 0.78), (0.62, 0.78, 0.92), (0.4, 0.92, 1.0)):
            site.block(x, y, low * height, high * height, width * share, depth * share, material)
            site.block(x, y, high * height, high * height + 1.5, width * share + 2.0, depth * share + 2.0, crown_light if lit and share < 1.0 else concrete)
            for fin in range(5):
                site.block(x + (fin - 2) * width * share * 0.22, y - depth * share / 2 - 0.5, low * height, high * height + 3.0, 0.9, 1.0, concrete)
        site.rod((x, y, height), (x, y, height * 1.17), max(0.6, width * 0.02), concrete)
        site.block(x, y, height * 1.17, height * 1.17 + 2.0, 2.0, 2.0, beacon)
        if striped:
            strips(x, y, width, depth, height * 0.56, hue)

    def slab(x, y, width, depth, height, material, lit, striped, hue):
        podium(x, y, width * 0.8, depth * 1.6, rng.choice(punched))
        site.block(x, y, 0.0, height, width, depth, material)
        site.block(x, y - depth / 2 - 0.3, 0.0, height + 7.0, width * 0.13, 1.4, dark)
        level = 22.0
        while level < height - 4.0:
            for side in (-1.0, 1.0):
                site.block(x + side * width * 0.29, y - depth / 2 - 1.0, level, level + 0.5, width * 0.3, 2.2, concrete)
            level += 7.0
        for side in (-1.0, 1.0):
            site.block(x + side * (width / 2 - 0.6), y, height, height + 8.0, 1.2, depth, concrete)
        site.block(x, y, height + 7.0, height + 8.0, width, depth, crown_light if lit else concrete)
        if striped:
            strips(x, y, width, depth, height, hue)

    def round_tower(x, y, width, depth, height, material, lit, striped, hue):
        radius = width / 2
        site.prism(x, y, 0.0, 14.0, radius * 1.5, radius * 1.5, 32, rng.choice(punched), smooth=True)
        site.prism(x, y, 0.0, height * 0.9, radius, radius, 36, material, smooth=True)
        level = 30.0
        while level < height * 0.9:
            site.prism(x, y, level, level + 1.0, radius + 0.7, radius + 0.7, 36, concrete, smooth=True)
            level += 24.0
        site.prism(x, y, height * 0.9, height, radius, radius, 36, material, top=0.62, smooth=True)
        site.prism(x, y, height, height + 3.5, radius * 0.6, radius * 0.6, 24, crown_light if lit else concrete, smooth=True)
        site.rod((x, y, height + 3.5), (x, y, height + 22.0), 0.5, concrete)
        if striped and night:
            site.prism(x, y, height * 0.9 - 2.0, height * 0.9, radius + 0.9, radius + 0.9, 36, hue, smooth=True)

    def chamfer(x, y, width, depth, height, material, lit, striped, hue):
        radius = width * 0.6
        turn = math.pi / 8
        site.block(x, y, 0.0, 16.0, width * 1.5, depth * 1.5, rng.choice(punched))
        site.prism(x, y, 0.0, height * 0.8, radius, radius, 8, material, turn=turn)
        level = 40.0
        while level < height * 0.8:
            site.prism(x, y, level, level + 1.2, radius + 0.8, radius + 0.8, 8, concrete, turn=turn)
            level += 32.0
        site.prism(x, y, height * 0.8, height, radius, radius, 8, material, top=0.36, turn=turn)
        site.prism(x, y, height, height + 5.0, radius * 0.34, radius * 0.34, 8, crown_light if lit else concrete, turn=turn)
        site.rod((x, y, height + 5.0), (x, y, height * 1.14), 0.7, concrete)
        site.block(x, y, height * 1.14, height * 1.14 + 2.0, 2.0, 2.0, beacon)
        if striped and night:
            site.prism(x, y, height * 0.8 - 2.0, height * 0.8, radius + 1.0, radius + 1.0, 8, hue, turn=turn)

    def twin(x, y, width, depth, height, material, lit, striped, hue):
        site.block(x, y, 0.0, 20.0, width * 2.6, depth * 1.5, rng.choice(punched))
        site.block(x, y, 20.0, 21.0, width * 2.6 + 1.2, depth * 1.5 + 1.2, concrete)
        for side, share in ((-1.0, 1.0), (1.0, 0.9)):
            centre = x + side * width * 0.72
            site.block(centre, y, 0.0, height * share, width * 0.86, depth, material)
            crest(centre, y, height * share, width * 0.86, depth, lit)
            if striped:
                strips(centre, y, width * 0.86, depth, height * share, hue)
        site.block(x, y, height * 0.6, height * 0.65, width * 0.7, depth * 0.5, dark)

    def bundle(x, y, width, depth, height, material, lit, striped, hue):
        cell = width / 3
        site.block(x, y, 0.0, 22.0, width * 1.5, depth * 1.5, rng.choice(punched))
        for row, shares in enumerate(BUNDLE_STEPS):
            for column, share in enumerate(shares):
                tube = flags[(row + column) % 3] if night and share > 0.7 else material
                site.block(x + (column - 1) * cell, y + (row - 1) * cell, 0.0, height * share, cell - 0.8, cell - 0.8, tube)
                site.block(x + (column - 1) * cell, y + (row - 1) * cell, height * share, height * share + 1.4, cell * 0.8, cell * 0.8, concrete)
        site.rod((x, y, height), (x, y, height * 1.13), 1.2, concrete)
        site.block(x, y, height * 1.13, height * 1.13 + 2.5, 2.5, 2.5, beacon)

    kinds = {'setback': setback, 'slab': slab, 'round': round_tower, 'chamfer': chamfer, 'twin': twin, 'bundle': bundle}

    def tall(kind, x, y, width, depth, height):
        material, lit, striped, hue = rng.choice(curtain), rng.random() < 0.6, rng.random() < 0.35, rng.choice(leds)
        kinds[kind](x, y, width, depth, height, material, lit, striped, hue)

    def middle(x, y, width, depth, height, near):
        material = rng.choice(curtain + ribbon + ribbon + punched)
        lit, stepped, tank = rng.random() < 0.25, rng.random() < 0.4, rng.random() < 0.5
        base = rng.choice(punched)
        if not near:
            site.block(x, y, 0.0, height, width, depth, material)
            site.block(x, y, height, height + 1.0, width + 1.2, depth + 1.2, concrete)
            site.block(x + width * 0.15, y, height + 1.0, height + 4.0, width * 0.35, depth * 0.4, concrete)
            return
        if stepped:
            site.block(x, y, 0.0, 12.0, width * 1.25, depth * 1.25, base)
            site.block(x, y, 0.0, height * 0.8, width, depth, material)
            site.block(x, y, height * 0.8, height, width * 0.7, depth * 0.7, material)
            crest(x, y, height, width * 0.7, depth * 0.7, lit)
        else:
            site.block(x, y, 0.0, height, width, depth, material)
            site.block(x, y, height, height + 1.2, width + 1.4, depth + 1.4, crown_light if lit else concrete)
            site.block(x + width * 0.2, y, height + 1.2, height + 4.6, width * 0.3, depth * 0.4, concrete)
        if tank:
            site.prism(x - width * 0.25, y, height + 1.2, height + 5.0, 2.2, 2.2, 12, concrete, smooth=True)

    def low(x, y, width, depth, height, near):
        wall = rng.choice(punched)
        pitched, halves = rng.random() < 0.55, rng.random() < 0.5
        if not near:
            site.block(x, y, 0.0, height, width, depth, wall)
            if pitched:
                site.roof(x, y, height, width + 1.0, depth + 1.0, 4.0, tile)
            else:
                site.block(x, y, height, height + 0.9, width + 0.8, depth + 0.8, concrete)
            return
        parts = ((-0.26, 0.48), (0.26, 0.48)) if halves else ((0.0, 1.0),)
        for offset, share in parts:
            rise = height * (1.0 if offset <= 0.0 else 0.78)
            site.block(x + offset * width, y, 0.0, rise, width * share, depth, wall)
            if pitched:
                site.roof(x + offset * width, y, rise, width * share + 1.0, depth + 1.0, 3.2, tile)
            else:
                site.block(x + offset * width, y, rise, rise + 0.9, width * share + 0.8, depth + 0.8, concrete)

    for kind, x, y, width, depth, height in FEATURES:
        tall(kind, x, y, width, depth, height)

    rings = []
    for step in range(33):
        share = step / 32
        swell = 1.0 + 0.16 * math.sin(math.pi * min(1.0, share / 0.75))
        tip = 1.0 if share < 0.72 else 1.0 - 0.8 * ((share - 0.72) / 0.28) ** 1.4
        rings.append(((LOTUS[0], LOTUS[1]), 27.0 * swell * tip, 21.0 * swell * tip, LOTUS[2] * share))
    site.lofted('lotus_tower', rings, curtain[2])
    for step in range(4, 23, 3):
        centre, rx, ry, z = rings[step]
        site.prism(centre[0], centre[1], z, z + 1.0, rx + 0.6, ry + 0.6, 48, concrete, smooth=True)
    site.block(LOTUS[0], LOTUS[1], 0.0, 15.0, 80.0, 62.0, punched[1])
    site.prism(LOTUS[0] + 34.0, LOTUS[1] - 14.0, 188.0, 190.5, 17.0, 17.0, 32, concrete, smooth=True)
    site.block(LOTUS[0] + 22.0, LOTUS[1] - 9.0, 184.0, 188.0, 22.0, 6.0, concrete)
    site.rod((LOTUS[0], LOTUS[1], LOTUS[2]), (LOTUS[0], LOTUS[1], LOTUS[2] + 40.0), 0.7, concrete)
    site.block(LOTUS[0], LOTUS[1], LOTUS[2] + 40.0, LOTUS[2] + 42.0, 2.4, 2.4, beacon)

    taken = [(x, y, max(width, depth)) for _, x, y, width, depth, _ in FEATURES] + [(LOTUS[0], LOTUS[1], 80.0)]
    columns = int(3800.0 / STREET)
    for row in range(40):
        y = RIVER_FAR + 150.0 + row * STREET
        near = row < 14
        for column in range(columns):
            x = -1900.0 + column * STREET
            width, depth = rng.uniform(30.0, 48.0), rng.uniform(30.0, 48.0)
            core = math.exp(-((x + 80.0) / 420.0) ** 2) * math.exp(-((y - RIVER_FAR - 420.0) / 520.0) ** 2)
            second = math.exp(-((x + 850.0) / 300.0) ** 2) * math.exp(-((y - 1400.0) / 300.0) ** 2)
            height = rng.uniform(10.0, 36.0) + core * rng.uniform(40.0, 190.0) * rng.random() ** 0.6 + second * rng.uniform(20.0, 130.0)
            kind, keep = rng.choice(('setback', 'slab', 'round', 'chamfer', 'setback', 'slab')), rng.random() < 0.9
            if not keep or column % 7 == 3 or row % 6 == 4 or abs(x - BRIDGE_X) < 34.0:
                continue
            if any(abs(x - fx) < 40.0 + reach and abs(y - fy) < 40.0 + reach for fx, fy, reach in taken):
                continue
            site.block(x, y, 1.5, 1.75, width + 9.0, depth + 9.0, pavement)
            if height > 96.0 and near:
                tall(kind, x, y, width * 0.85, depth * 0.5 if kind == 'slab' else depth * 0.85, height)
            elif height > 30.0:
                middle(x, y, width, depth, height, near)
            else:
                low(x, y, width, depth, height, near)

    backdrop = random.Random(41)
    for _ in range(900):
        x, y = backdrop.uniform(-7500.0, 7500.0), 2700.0 + 5600.0 * backdrop.random() ** 1.6
        width, height = backdrop.uniform(40.0, 110.0), backdrop.uniform(30.0, 90.0) + 150.0 * backdrop.random() ** 4
        site.block(x, y, 0.0, height, width, width * backdrop.uniform(0.6, 1.2), distant)
    for column in range(columns):
        if column % 7 != 3:
            continue
        x = -1900.0 + column * STREET
        site.block(x, RIVER_FAR + 1300.0, 1.5, 1.58, 0.6, 2300.0, marking_far)
        for step in range(28):
            for edge in (-13.0, 13.0):
                tree(x + edge, RIVER_FAR + 130.0 + step * 31.0, 1.5, flora.uniform(5.0, 8.0))
    for row in range(40):
        if row % 6 == 4:
            site.block(0.0, RIVER_FAR + 150.0 + row * STREET, 1.5, 1.58, 3800.0, 0.6, marking_far)

    site.layer = 'near'
    shore = random.Random(23)
    steel = plain('bridge', (0.9, 0.9, 0.9), 0.4, haze)
    marking = plain('marking', (0.02, 0.02, 0.02) if night else (0.8, 0.8, 0.78), 0.6, haze)
    timber = plain('timber', (0.03, 0.022, 0.016) if night else (0.3, 0.2, 0.12), 0.8, haze)

    site.block(0.0, ROAD_Y, 0.2, 2.1, 9000.0, 18.0, asphalt)
    site.block(0.0, ROAD_Y, 0.2, 2.4, 9000.0, 1.2, stone)
    site.block(0.0, -63.0, 0.2, 2.3, 9000.0, 6.0, promenade)
    site.block(0.0, -235.0, 0.2, 2.05, 9000.0, 338.0, asphalt)
    for index in range(210):
        for lane in ((VIEW['roadLanes'][0] + VIEW['roadLanes'][1]) / 2, (VIEW['roadLanes'][2] + VIEW['roadLanes'][3]) / 2):
            site.block(-940.0 + index * 9.0, lane, 2.1, 2.13, 3.0, 0.22, marking)
    for index in range(64):
        site.block(-945.0 + index * 30.0, ROAD_Y, 2.4, 8.0, 0.18, 0.18, concrete)
        site.block(-945.0 + index * 30.0, ROAD_Y, 7.85, 8.0, 0.25, 3.6, concrete)
    site.layer = 'mid'
    site.block(BRIDGE_X, -240.0, 14.8, 17.2, 24.0, 320.0, steel)
    for edge in (-12.0, 12.0):
        site.block(BRIDGE_X + edge, -240.0, 17.2, 18.4, 0.5, 320.0, steel)
    for y in (-30.0, -90.0, -150.0, -210.0, -270.0, -330.0):
        site.block(BRIDGE_X, y, 0.0, 14.8, 7.0, 4.0, concrete)
    site.layer = 'near'
    for x in (-420.0, 150.0, 520.0):
        site.block(x, 9.0, 0.6, 1.2, 5.0, 22.0, timber)
        site.block(x, 21.0, 0.6, 1.2, 26.0, 5.0, timber)
        for post in (-11.0, 0.0, 11.0):
            site.block(x + post, 21.0, -1.0, 2.2, 0.6, 0.6, timber)
    def yacht(x, y, length, heading, shell, turn=0.0, cruising=False):
        first = len(site.objects)
        beam = length * 0.2
        deck = length * 0.075
        half = length / 2
        site.lofted('hull', [((x - heading * half * 0.1, y), half * 0.8, beam * 0.3, -0.5), ((x - heading * half * 0.04, y), half * 0.93, beam * 0.45, deck * 0.5), ((x, y), half, beam * 0.5, deck)], shell)
        site.prism(x, y, deck, deck + 0.12, half * 0.96, beam * 0.46, 40, teak)
        site.prism(x, y, deck + 0.1, deck + 0.9, half * 0.985, beam * 0.49, 40, hull, smooth=True)
        site.prism(x, y, deck + 0.12, deck + 1.0, half * 0.955, beam * 0.455, 40, teak)
        low_z = deck
        for level, (reach, girth, aft) in enumerate(((0.62, 0.4, 0.2), (0.44, 0.34, 0.26), (0.26, 0.27, 0.3))):
            if level == 2 and length < 50.0:
                break
            rise = deck * 0.62
            centre = x - heading * half * aft
            site.lofted('deck', [((centre, y), half * reach, beam * girth, low_z), ((centre - heading * half * 0.03, y), half * reach * 0.94, beam * girth * 0.96, low_z + rise)], hull)
            site.prism(centre - heading * half * 0.012, y, low_z + rise * 0.3, low_z + rise * 0.74, half * reach * 0.985, beam * girth * 1.0, 40, cabin, smooth=True)
            site.prism(centre - heading * half * 0.06, y, low_z + rise, low_z + rise + 0.25, half * reach * 1.1, beam * girth * 1.08, 40, hull, smooth=True)
            low_z += rise + 0.25
        mast = x - heading * half * 0.3
        site.rod((mast, y, low_z), (mast, y, low_z + deck * 0.9), length * 0.006, hull)
        site.block(mast, y, low_z + deck * 0.45, low_z + deck * 0.5, length * 0.05, beam * 0.5, hull)
        site.prism(mast + heading * half * 0.08, y, low_z, low_z + deck * 0.3, deck * 0.22, deck * 0.22, 16, hull, top=0.6, smooth=True)
        site.block(x - heading * half * 0.86, y, deck * 0.25, deck * 0.32, length * 0.08, beam * 0.7, teak)
        if cruising:
            for reach, girth, tone in ((1.1, 0.75, foam), (0.45, 0.42, hull)):
                wake = site.prism(x - heading * half * (1.0 + reach), y, 0.02, 0.06, half * reach, beam * girth, 3, tone, turn=0.0 if heading > 0.0 else math.pi)
                wake.visible_shadow = False
        if night:
            site.prism(x, y, 0.02, 0.1, half * 1.03, beam * 0.62, 40, leds[2], smooth=True)
            site.dot(mast, y, low_z + deck * 0.9 + 0.3, 0.6, street[2])
        site.turn_since(first, (x, y), turn)

    def villa(x, y, width, depth, height):
        wall = shore.choice(punched)
        if shore.random() < 0.35:
            main = width * 0.6
            site.block(x - width * 0.2, y, 0.0, height, main, depth, wall)
            site.block(x - width * 0.2, y, height, height + 0.4, main + 1.4, depth + 1.4, stone)
            site.roof(x - width * 0.2, y, height + 0.4, main + 0.8, depth + 0.8, 3.6, tile)
            site.block(x + width * 0.3, y + depth * 0.12, 0.0, height * 0.7, width * 0.4, depth * 0.7, wall)
            site.block(x + width * 0.3, y + depth * 0.12, height * 0.7, height * 0.7 + 0.4, width * 0.4 + 1.2, depth * 0.7 + 1.2, stone)
            site.roof(x + width * 0.3, y + depth * 0.12, height * 0.7 + 0.4, depth * 0.7 + 0.6, width * 0.4 + 0.6, 2.8, tile, turn=math.pi / 2)
            site.block(x + width * 0.3, y - depth * 0.32, 0.0, 2.6, width * 0.36, depth * 0.2, teak)
            site.block(x - width * 0.1, y - depth * 0.1, height + 0.4, height + 4.4, 1.2, 1.2, stone)
            return
        wing = shore.uniform(0.5, 0.7)
        side = shore.choice((-1.0, 1.0))
        top = height
        site.block(x, y, 0.0, top, width, depth, wall)
        for edge in (-1.0, 1.0):
            site.block(x, y + edge * (depth / 2 - 0.3), top, top + 1.1, width, 0.6, stone)
            site.block(x + edge * (width / 2 - 0.3), y, top, top + 1.1, 0.6, depth, stone)
        site.block(x, y, top, top + 0.15, width - 1.2, depth - 1.2, teak if shore.random() < 0.5 else promenade)
        upper = x + side * width * (1.0 - wing) / 2
        site.block(upper, y, top, top + 4.0, width * wing * 0.8, depth * 0.62, shore.choice(curtain))
        site.block(upper, y, top + 4.0, top + 4.4, width * wing * 0.8 + 2.4, depth * 0.62 + 2.4, concrete)
        terrace = x - side * width * wing * 0.42
        feature = shore.random()
        if feature < 0.45:
            site.block(terrace, y - depth * 0.12, top + 0.15, top + 0.5, width * (1.0 - wing) * 0.9, depth * 0.3, stone)
            site.block(terrace, y - depth * 0.12, top + 0.5, top + 0.56, width * (1.0 - wing) * 0.9 - 1.0, depth * 0.3 - 1.0, pool)
            for bed in range(3):
                site.block(terrace - 2.0 + bed * 2.2, y + depth * 0.22, top + 0.15, top + 0.6, 1.6, 3.4, hull)
        elif feature < 0.8:
            site.block(terrace, y, top + 0.15, top + 0.7, width * (1.0 - wing) * 0.8, depth * 0.7, garden)
            for _ in range(3):
                tree(terrace + shore.uniform(-0.3, 0.3) * width * (1.0 - wing), y + shore.uniform(-0.3, 0.3) * depth, top + 0.5, shore.uniform(2.6, 4.0))
        else:
            for row in range(3):
                for column in range(4):
                    site.block(terrace - 3.6 + column * 2.4, y - depth * 0.2 + row * depth * 0.2, top + 0.7, top + 0.85, 2.1, depth * 0.15, panel)
        for unit in range(2):
            site.block(upper - 3.0 + unit * 3.4, y + depth * 0.1, top + 4.4, top + 5.5, 2.4, 2.4, concrete)

    for row, y in enumerate((-100.0, -156.0, -212.0, -268.0)):
        for column in range(34):
            x = -960.0 + column * 58.0 + shore.uniform(-3.0, 3.0)
            width, depth = shore.uniform(34.0, 46.0), shore.uniform(28.0, 38.0)
            height = shore.uniform(8.0, 14.0) if row == 0 else shore.uniform(12.0, 20.0 + row * 12.0)
            park = shore.random() < 0.14
            if abs(x - BRIDGE_X) < 44.0 or (abs(x - 60.0) < 70.0 and row > 1):
                continue
            site.block(x, y, 0.2, 2.3, width + 8.0, depth + 8.0, garden if park else promenade)
            if park:
                for _ in range(7):
                    tree(x + shore.uniform(-0.45, 0.45) * width, y + shore.uniform(-0.45, 0.45) * depth, 2.3, shore.uniform(5.0, 9.0))
            elif height > 24.0:
                middle(x, y, width, depth, height, True)
            else:
                villa(x, y, width, depth, height)

    site.layer = 'far'
    for _ in range(16):
        x, width, height = extras.uniform(-1500.0, 1500.0), extras.uniform(60.0, 110.0), extras.uniform(16.0, 28.0)
        if abs(x - BRIDGE_X) < 90.0:
            continue
        y = RIVER_FAR + 80.0
        site.block(x, y, 0.0, height, width, 30.0, hotel)
        site.roof(x, y, height, width + 2.0, 32.0, 6.0, tile)
        for bay in range(int(width / 9.0)):
            site.block(x - width / 2 + 4.5 + bay * 9.0, y - 15.6, 0.0, height, 1.2, 1.2, stone)
    site.layer = 'mid'
    for index in range(8):
        x, y, length = extras.uniform(-700.0, 700.0), extras.uniform(110.0, 330.0), extras.uniform(20.0, 38.0)
        yacht(x, y, length * 1.3, 1.0 if x > 0.0 else -1.0, navy if length > 32.0 else hull, turn=backdrop.uniform(-0.9, 0.9), cruising=index % 3 == 0)
    yacht(250.0, 120.0, 82.0, -1.0, hull, turn=0.12, cruising=True)
    yacht(-60.0, 70.0, 58.0, 1.0, navy, turn=-0.35)
    site.layer = 'far'
    if night:
        lamp = plain('lamp', (1.0, 0.8, 0.5), 0.4, haze, emission=((1.0, 0.72, 0.4), 25.0))
        site.layer = 'near'
        for index in range(90):
            site.dot(-900.0 + index * 20.0, -8.0, 7.0, 0.8, lamp)
        for index in range(64):
            for side in (-1.6, 1.6):
                site.dot(-945.0 + index * 30.0, ROAD_Y + side, 7.7, 0.7, lamp)
        for row in (-100.0, -156.0, -212.0, -268.0):
            for index in range(140):
                site.dot(-960.0 + index * 14.0 + shore.uniform(-3.0, 3.0), row + shore.choice((-24.0, 24.0)) + shore.uniform(-2.0, 2.0), 4.6, 0.6, lamp)
        site.layer = 'far'
        for index in range(90):
            site.dot((-900.0 + index * 20.0) * 1.8, RIVER_FAR + 8.0, 6.0, 0.9, lamp)
        for _ in range(2600):
            size = sparks.uniform(1.0, 2.2)
            x, y, z = sparks.uniform(-2200.0, 2200.0), RIVER_FAR + 4.0 + 1500.0 * sparks.random() ** 2, sparks.uniform(3.0, 16.0)
            site.dot(x, y, z, size, sparks.choice(street))
        site.layer = 'mid'
        for index in range(46):
            for edge in (-12.5, 12.5):
                site.dot(BRIDGE_X + edge, -60.0 + index * 11.0, 18.0, 0.9, leds[2])

    site.layer = 'mid'
    pylon = plain('pylon', (0.92, 0.92, 0.92), 0.4, haze, emission=glow((1.0, 0.1, 0.5), 5.0))
    site.block(BRIDGE_X, RIVER_FAR / 2, 14.8, 17.2, 24.0, RIVER_FAR + 160.0, steel)
    for edge in (-12.0, 12.0):
        site.block(BRIDGE_X + edge, RIVER_FAR / 2, 17.2, 18.4, 0.5, RIVER_FAR + 160.0, steel)
    for y in (40.0, 140.0, 300.0):
        site.block(BRIDGE_X, y, -1.0, 14.8, 9.0, 7.0, concrete)
        site.block(BRIDGE_X, y, -1.0, 2.0, 16.0, 12.0, concrete)
    foot, top = Vector((BRIDGE_X, 150.0, 16.0)), Vector((BRIDGE_X, 208.0, 128.0))
    site.rod(foot, top, 3.4, pylon)
    site.rod(top, top + (top - foot).normalized() * 8.0, 1.6, pylon)
    cables = [plain('cable_{}'.format(index), (0.95, 0.95, 0.95), 0.4, haze, emission=glow(hue, 7.0)) for index, hue in enumerate(CABLE_HUES)]
    for plane in (-10.5, 10.5):
        for index in range(13):
            hook = foot.lerp(top, 1.0 - 0.65 * index / 12)
            site.rod(Vector((BRIDGE_X + plane, -24.0 + index * 12.5, 17.5)), hook, 0.5, cables[index % len(cables)])
        for index in range(6):
            hook = foot.lerp(top, 0.45 + 0.55 * index / 5)
            site.rod(Vector((BRIDGE_X + plane, 234.0 + index * 20.0, 17.5)), hook, 0.5, cables[index % len(cables)])
    site.layer = 'far'

    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    scene.world = world
    nodes, links = world.node_tree.nodes, world.node_tree.links
    background = nodes['Background']
    coords = nodes.new('ShaderNodeTexCoord')
    if night:
        split = nodes.new('ShaderNodeSeparateXYZ')
        rise = nodes.new('ShaderNodeMapRange')
        rise.inputs['From Min'].default_value = 0.0
        rise.inputs['From Max'].default_value = 0.7
        rise.interpolation_type = 'SMOOTHERSTEP'
        dusk = nodes.new('ShaderNodeMixRGB')
        dusk.inputs[1].default_value = (0.05, 0.032, 0.026, 1.0)
        dusk.inputs[2].default_value = (0.004, 0.005, 0.012, 1.0)
        links.new(coords.outputs['Generated'], split.inputs[0])
        links.new(split.outputs['Z'], rise.inputs['Value'])
        links.new(rise.outputs[0], dusk.inputs['Fac'])
        squash = nodes.new('ShaderNodeMapping')
        squash.inputs['Scale'].default_value = (1.0, 1.0, 3.0)
        billow = nodes.new('ShaderNodeTexNoise')
        billow.inputs['Scale'].default_value = 3.4
        billow.inputs['Detail'].default_value = 8.0
        billow.inputs['Roughness'].default_value = 0.6
        patch = nodes.new('ShaderNodeValToRGB')
        patch.color_ramp.elements[0].position = 0.48
        patch.color_ramp.elements[1].position = 0.74
        patch.color_ramp.elements[1].color = (0.06, 0.045, 0.04, 1.0)
        overcast = nodes.new('ShaderNodeMixRGB')
        overcast.blend_type = 'ADD'
        overcast.inputs['Fac'].default_value = 1.0
        links.new(coords.outputs['Generated'], squash.inputs['Vector'])
        links.new(squash.outputs[0], billow.inputs['Vector'])
        links.new(billow.outputs['Fac'], patch.inputs['Fac'])
        links.new(dusk.outputs[0], overcast.inputs[1])
        links.new(patch.outputs['Color'], overcast.inputs[2])
        links.new(overcast.outputs[0], background.inputs['Color'])
        background.inputs['Strength'].default_value = 1.0
    else:
        sky = nodes.new('ShaderNodeTexSky')
        for name, value in (('sun_elevation', math.radians(34.0)), ('sun_rotation', math.radians(215.0)), ('air_density', 1.6), ('dust_density', 3.0), ('aerosol_density', 3.0)):
            if hasattr(sky, name):
                setattr(sky, name, value)
        stretch = nodes.new('ShaderNodeMapping')
        stretch.inputs['Scale'].default_value = (1.0, 1.0, 2.4)
        puffs = nodes.new('ShaderNodeTexNoise')
        puffs.inputs['Scale'].default_value = 3.6
        puffs.inputs['Detail'].default_value = 9.0
        puffs.inputs['Roughness'].default_value = 0.62
        cover = nodes.new('ShaderNodeValToRGB')
        cover.color_ramp.elements[0].position = 0.55
        cover.color_ramp.elements[1].position = 0.7
        cover.color_ramp.elements[1].color = (0.85, 0.85, 0.85, 1.0)
        clouds = nodes.new('ShaderNodeMixRGB')
        clouds.inputs[2].default_value = (4.0, 4.0, 4.2, 1.0)
        links.new(coords.outputs['Generated'], stretch.inputs['Vector'])
        links.new(stretch.outputs[0], puffs.inputs['Vector'])
        links.new(puffs.outputs['Fac'], cover.inputs['Fac'])
        links.new(cover.outputs['Color'], clouds.inputs['Fac'])
        links.new(sky.outputs['Color'], clouds.inputs[1])
        links.new(clouds.outputs[0], background.inputs['Color'])
        background.inputs['Strength'].default_value = 0.3

    data = bpy.data.cameras.new('camera')
    data.type = 'PANO'
    for holder in (data, getattr(data, 'cycles', None)):
        if holder is not None and hasattr(holder, 'panorama_type'):
            holder.panorama_type = 'EQUIRECTANGULAR'
            holder.longitude_min, holder.longitude_max = -LONGITUDE, LONGITUDE
            holder.latitude_min, holder.latitude_max = LATITUDE
    data.clip_end = 20000
    camera = bpy.data.objects.new('camera', data)
    camera.location = tuple(VIEW['eye'])
    camera.rotation_euler = (math.pi / 2, 0.0, 0.0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = SAMPLES * (2 if night else 1)
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = RESOLUTION
    scene.render.resolution_percentage = PERCENT
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.4 if night else -2.0
    if not night:
        try:
            scene.view_settings.look = 'AgX - Medium High Contrast'
        except TypeError:
            pass
    scene.render.image_settings.quality = 90
    for layer in os.environ.get('VIEW_LAYERS', ','.join(LAYERS)).split(','):
        for ob in site.objects:
            ob.visible_camera = ob['layer'] == layer or (layer == 'near' and ob['layer'] == 'mid')
            ob.is_holdout = layer == 'near' and ob['layer'] == 'mid'
            ob.hide_render = layer == 'far' and ob['layer'] == 'near'
        scene.render.film_transparent = layer != 'far'
        scene.render.image_settings.file_format = 'JPEG' if layer == 'far' else 'WEBP'
        scene.render.image_settings.color_mode = 'RGB' if layer == 'far' else 'RGBA'
        scene.render.filepath = os.path.join(OUT_DIR, mode + '.jpg' if layer == 'far' else '{}-{}.webp'.format(mode, layer))
        bpy.ops.render.render(write_still=True)
        print('RENDERED', mode, layer, len(scene.collection.objects))


os.makedirs(OUT_DIR, exist_ok=True)
for each in os.environ.get('VIEW_MODES', 'day,night').split(','):
    build(each)
