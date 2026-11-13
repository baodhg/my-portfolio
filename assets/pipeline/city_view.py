import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

OUT_DIR = sys.argv[sys.argv.index('--') + 1]
SAMPLES = int(os.environ.get('VIEW_SAMPLES', '96'))
RESOLUTION = (2400, 1600)
LONGITUDE = math.radians(75.0)
LATITUDE = (math.radians(-60.0), math.radians(40.0))
RIVER_FAR = 360.0
HAZE_REACH = 9000.0
CABLE_HUES = [(1.0, 0.2, 0.3), (1.0, 0.6, 0.15), (1.0, 0.9, 0.3), (0.3, 0.9, 0.6), (0.25, 0.6, 1.0), (0.7, 0.5, 1.0)]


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


def facade(name, glass, frame, haze, night, window=(3.2, 3.6)):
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

    def bricks(first, second, mortar, bias):
        node = tree.nodes.new('ShaderNodeTexBrick')
        node.inputs['Scale'].default_value = 1.0
        node.inputs['Brick Width'].default_value = window[0]
        node.inputs['Row Height'].default_value = window[1]
        node.inputs['Mortar Size'].default_value = 0.28
        node.inputs['Mortar Smooth'].default_value = 0.0
        node.inputs['Bias'].default_value = bias
        node.inputs['Color1'].default_value = (*first, 1.0)
        node.inputs['Color2'].default_value = (*second, 1.0)
        node.inputs['Mortar'].default_value = (*mortar, 1.0)
        node.offset = 0.0
        tree.links.new(join.outputs[0], node.inputs['Vector'])
        return node

    panes = bricks(glass, tuple(c * 0.78 for c in glass), frame, 0.0)
    tree.links.new(panes.outputs['Color'], shader.inputs['Base Color'])
    rough = tree.nodes.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = 0.07
    rough.inputs['To Max'].default_value = 0.55
    tree.links.new(panes.outputs['Fac'], rough.inputs['Value'])
    tree.links.new(rough.outputs[0], shader.inputs['Roughness'])
    shader.inputs['Metallic'].default_value = 0.85
    if night:
        lit = bricks((1.0, 0.78, 0.48), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), 0.72)
        cool = bricks((0.6, 0.8, 1.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), 0.92)
        cool.inputs['Scale'].default_value = 1.37
        both = tree.nodes.new('ShaderNodeMixRGB')
        both.blend_type = 'ADD'
        both.inputs['Fac'].default_value = 1.0
        tree.links.new(lit.outputs['Color'], both.inputs[1])
        tree.links.new(cool.outputs['Color'], both.inputs[2])
        info = tree.nodes.new('ShaderNodeObjectInfo')
        level = tree.nodes.new('ShaderNodeMapRange')
        level.inputs['To Min'].default_value = 0.6
        level.inputs['To Max'].default_value = 2.6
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


def box(collection, name, centre, size, material, mesh):
    ob = bpy.data.objects.new(name, mesh)
    ob.location = centre
    ob.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    assign(ob, material)
    collection.objects.link(ob)
    return ob


def rod(collection, start, end, radius, material):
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
    collection.objects.link(ob)
    return ob


def lofted(collection, name, rings, material):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    loops = []
    for centre, rx, ry, z in rings:
        loops.append([bm.verts.new((centre[0] + rx * math.cos(2 * math.pi * i / 40), centre[1] + ry * math.sin(2 * math.pi * i / 40), z)) for i in range(40)])
    for low, high in zip(loops, loops[1:]):
        for i in range(40):
            bm.faces.new([low[i], low[(i + 1) % 40], high[(i + 1) % 40], high[i]])
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    ob = bpy.data.objects.new(name, mesh)
    ob.active_material = material
    collection.objects.link(ob)
    return ob


def unit_cube():
    mesh = bpy.data.meshes.new('block')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def build(mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    night = mode == 'night'
    scene = bpy.context.scene
    collection = scene.collection
    rng = random.Random(81)
    haze = (0.03, 0.04, 0.09) if night else (0.62, 0.74, 0.88)
    cube = unit_cube()
    glasses = [(0.2, 0.34, 0.5), (0.28, 0.4, 0.48), (0.14, 0.24, 0.38), (0.4, 0.45, 0.5), (0.2, 0.32, 0.36), (0.5, 0.42, 0.32)]
    frames = [(0.75, 0.77, 0.8), (0.2, 0.22, 0.25), (0.55, 0.52, 0.48)]
    facades = [facade('facade_{}'.format(index), glass, frames[index % 3], haze, night, (2.6 + index * 0.35, 3.3 + (index % 2) * 0.5)) for index, glass in enumerate(glasses)]
    concrete = plain('concrete', (0.62, 0.62, 0.6), 0.8, haze)

    water = bpy.data.materials.new('river')
    water.use_nodes = True
    surface = water.node_tree.nodes['Principled BSDF']
    surface.inputs['Base Color'].default_value = (0.02, 0.03, 0.05, 1.0) if night else (0.12, 0.16, 0.13, 1.0)
    surface.inputs['Roughness'].default_value = 0.06
    noise = water.node_tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.06
    noise.inputs['Detail'].default_value = 6.0
    bump = water.node_tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.3
    bump.inputs['Distance'].default_value = 1.0
    water.node_tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    water.node_tree.links.new(bump.outputs[0], surface.inputs['Normal'])
    hazed(water.node_tree, surface.outputs[0], haze)
    box(collection, 'river', (0.0, RIVER_FAR / 2, -1.0), (9000.0, RIVER_FAR, 2.0), water, cube)
    ground = plain('ground', (0.03, 0.035, 0.04) if night else (0.33, 0.36, 0.32), 0.9, haze)
    box(collection, 'far_bank', (0.0, RIVER_FAR + 3000.0, 0.0), (9000.0, 6000.0, 3.0), ground, cube)
    lawn = plain('lawn', (0.02, 0.04, 0.025) if night else (0.16, 0.3, 0.12), 0.9, haze)
    box(collection, 'near_bank', (0.0, -400.0, 0.5), (9000.0, 800.0, 3.0), lawn, cube)
    promenade = plain('promenade', (0.1, 0.1, 0.11) if night else (0.6, 0.58, 0.54), 0.7, haze)
    box(collection, 'walk', (0.0, -14.0, 1.2), (9000.0, 16.0, 2.0), promenade, cube)

    leaf = plain('leaf', (0.015, 0.03, 0.02) if night else (0.1, 0.24, 0.08), 0.85, haze)
    crown = bpy.data.meshes.new('crown')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    bm.to_mesh(crown)
    bm.free()
    for _ in range(420):
        tree = bpy.data.objects.new('tree', crown)
        size = rng.uniform(5.0, 10.0)
        tree.location = (rng.uniform(-700.0, 700.0), rng.uniform(-330.0, -30.0), 2.0 + size * 0.8)
        tree.scale = (size, size, size * rng.uniform(0.8, 1.2))
        assign(tree, leaf)
        collection.objects.link(tree)
    for _ in range(260):
        tree = bpy.data.objects.new('tree', crown)
        size = rng.uniform(5.0, 9.0)
        tree.location = (rng.uniform(-1600.0, 1600.0), RIVER_FAR + rng.uniform(8.0, 40.0), 2.0 + size * 0.8)
        tree.scale = (size, size, size)
        assign(tree, leaf)
        collection.objects.link(tree)

    lamp = plain('lamp', (1.0, 0.8, 0.5), 0.4, haze, emission=((1.0, 0.72, 0.4), 60.0 if night else 0.0))
    if night:
        for index in range(90):
            x = -900.0 + index * 20.0
            box(collection, 'lamp', (x, -8.0, 7.0), (0.7, 0.7, 0.7), lamp, cube)
            box(collection, 'lamp', (x * 1.8, RIVER_FAR + 6.0, 6.0), (0.9, 0.9, 0.9), lamp, cube)

    def tower(x, y, width, depth, height, material=None):
        chosen = material or rng.choice(facades)
        box(collection, 'tower', (x, y, height / 2), (width, depth, height), chosen, cube)
        if height > 70 and rng.random() < 0.6:
            box(collection, 'crown', (x, y, height + 3.0), (width * 0.6, depth * 0.6, 6.0), concrete, cube)

    for _ in range(950):
        x = rng.uniform(-1900.0, 1900.0)
        y = RIVER_FAR + rng.uniform(60.0, 2600.0)
        core = math.exp(-((x + 80.0) / 420.0) ** 2) * math.exp(-((y - RIVER_FAR - 420.0) / 520.0) ** 2)
        height = rng.uniform(12.0, 45.0) + core * rng.uniform(40.0, 210.0) * rng.random() ** 0.6
        tower(x, y, rng.uniform(18.0, 46.0), rng.uniform(18.0, 46.0), height)
    for x, y, height in [(-330.0, 520.0, 206.0), (-180.0, 610.0, 165.0), (130.0, 470.0, 195.0), (260.0, 560.0, 150.0), (-470.0, 640.0, 170.0), (420.0, 700.0, 160.0), (-640.0, 520.0, 130.0)]:
        tower(x, y, rng.uniform(34.0, 46.0), rng.uniform(30.0, 42.0), height)
    tapered = facades[0]
    lofted(collection, 'bank_tower', [((40.0, 430.0), 30.0, 22.0, 0.0), ((40.0, 430.0), 28.0, 21.0, 120.0), ((40.0, 430.0), 22.0, 17.0, 190.0), ((40.0, 430.0), 14.0, 11.0, 206.0)], tapered)

    lotus = facades[2]
    rings = []
    for step in range(25):
        share = step / 24
        z = 262.0 * share
        swell = 1.0 + 0.16 * math.sin(math.pi * min(1.0, share / 0.75))
        tip = 1.0 if share < 0.72 else 1.0 - 0.8 * ((share - 0.72) / 0.28) ** 1.4
        rings.append(((-90.0, 480.0), 27.0 * swell * tip, 21.0 * swell * tip, z))
    lofted(collection, 'lotus_tower', rings, lotus)
    lofted(collection, 'helipad', [((-58.0, 468.0), 17.0, 17.0, 189.0), ((-58.0, 468.0), 17.0, 17.0, 192.0)], concrete)
    rod(collection, (-90.0, 480.0, 262.0), (-90.0, 480.0, 300.0), 0.7, concrete)
    beacon = plain('beacon', (1.0, 0.1, 0.1), 0.4, haze, emission=((1.0, 0.08, 0.1), 400.0 if night else 0.0))
    box(collection, 'beacon', (-90.0, 480.0, 301.0), (2.4, 2.4, 2.4), beacon, cube)

    tall = facades[1]
    for width, height in ((70.0, 210.0), (56.0, 300.0), (42.0, 370.0), (28.0, 425.0), (14.0, 461.0)):
        box(collection, 'supertall', (1150.0, 2500.0, height / 2), (width, width, height), tall, cube)
    rod(collection, (1150.0, 2500.0, 461.0), (1150.0, 2500.0, 520.0), 1.2, concrete)

    steel = plain('bridge', (0.9, 0.9, 0.9), 0.4, haze)
    span = -175.0
    box(collection, 'deck', (span, RIVER_FAR / 2, 16.0), (24.0, RIVER_FAR + 160.0, 2.4), steel, cube)
    for y in (40.0, 140.0, 300.0):
        box(collection, 'pier', (span, y, 7.0), (8.0, 8.0, 16.0), concrete, cube)
    foot, top = Vector((span, 150.0, 16.0)), Vector((span, 208.0, 128.0))
    rod(collection, foot, top, 3.4, steel)
    for index in range(16):
        anchor = Vector((span, 20.0 + index * 8.0 if index < 12 else 240.0 + (index - 12) * 24.0, 17.5))
        hook = foot.lerp(top, 0.45 + 0.55 * (index % 12) / 11)
        hue = CABLE_HUES[index % len(CABLE_HUES)]
        cable = plain('cable_{}'.format(index), (0.9, 0.9, 0.9), 0.4, haze, emission=(hue, 14.0 if night else 0.0))
        rod(collection, anchor, hook, 0.5 if night else 0.28, cable)

    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    scene.world = world
    background = world.node_tree.nodes['Background']
    if night:
        background.inputs['Color'].default_value = (0.02, 0.03, 0.09, 1.0)
        background.inputs['Strength'].default_value = 0.6
    else:
        sky = world.node_tree.nodes.new('ShaderNodeTexSky')
        for name, value in (('sun_elevation', math.radians(34.0)), ('sun_rotation', math.radians(215.0)), ('air_density', 1.6), ('dust_density', 3.0), ('aerosol_density', 3.0)):
            if hasattr(sky, name):
                setattr(sky, name, value)
        coords = world.node_tree.nodes.new('ShaderNodeTexCoord')
        stretch = world.node_tree.nodes.new('ShaderNodeMapping')
        stretch.inputs['Scale'].default_value = (1.0, 1.0, 4.5)
        puffs = world.node_tree.nodes.new('ShaderNodeTexNoise')
        puffs.inputs['Scale'].default_value = 2.2
        puffs.inputs['Detail'].default_value = 9.0
        puffs.inputs['Roughness'].default_value = 0.62
        cover = world.node_tree.nodes.new('ShaderNodeValToRGB')
        cover.color_ramp.elements[0].position = 0.5
        cover.color_ramp.elements[1].position = 0.72
        cover.color_ramp.elements[1].color = (0.85, 0.85, 0.85, 1.0)
        clouds = world.node_tree.nodes.new('ShaderNodeMixRGB')
        clouds.inputs[2].default_value = (9.0, 9.0, 9.4, 1.0)
        world.node_tree.links.new(coords.outputs['Generated'], stretch.inputs['Vector'])
        world.node_tree.links.new(stretch.outputs[0], puffs.inputs['Vector'])
        world.node_tree.links.new(puffs.outputs['Fac'], cover.inputs['Fac'])
        world.node_tree.links.new(cover.outputs['Color'], clouds.inputs['Fac'])
        world.node_tree.links.new(sky.outputs['Color'], clouds.inputs[1])
        world.node_tree.links.new(clouds.outputs[0], background.inputs['Color'])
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
    camera.location = (-60.0, -230.0, 96.0)
    camera.rotation_euler = (math.pi / 2, 0.0, 0.0)
    collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = SAMPLES * (2 if night else 1)
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = RESOLUTION
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0.4 if night else -0.5
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 90
    scene.render.filepath = os.path.join(OUT_DIR, mode + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', mode)


os.makedirs(OUT_DIR, exist_ok=True)
for each in ('day', 'night'):
    build(each)
