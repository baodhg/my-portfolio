import math

import bpy
import numpy

import studio

BASE_UV = 'base'
LIGHTMAP_UV = 'lightmap'
POLAR_POWER = 0.42
POLAR_FILL = 0.49
MARGIN_PER_1024 = 6


def select_objects(objects):
    for ob in bpy.context.view_layer.objects:
        ob.select_set(ob in objects)
    bpy.context.view_layer.objects.active = objects[0]


def ensure_uv_layers(ob):
    layers = ob.data.uv_layers
    for name in (BASE_UV, LIGHTMAP_UV):
        if name not in layers:
            layers.new(name=name)
    layers.active = layers[LIGHTMAP_UV]
    for layer in layers:
        layer.active_render = layer.name == LIGHTMAP_UV
    return layers[LIGHTMAP_UV]


def bake_margin(size):
    return max(2, MARGIN_PER_1024 * size // 1024)


def tile_gap(size):
    return 2.5 * bake_margin(size) / size


def pack_tiles(areas, fill=0.86, minimum=0.08, gap=0.006, area_power=1.0):
    weights = {name: area ** area_power for name, area in areas.items()}
    total = sum(weights.values())
    sides = {name: max(minimum, math.sqrt(weight / total * fill)) for name, weight in weights.items()}
    order = sorted(sides, key=lambda name: -sides[name])
    scale = 1.0
    while True:
        tiles, x, y, row = {}, 0.0, 0.0, 0.0
        for name in order:
            side = min(sides[name] * scale, 1.0)
            if x + side > 1.0:
                x, y, row = 0.0, y + row + gap, 0.0
            tiles[name] = (x, y, side)
            x += side + gap
            row = max(row, side)
        if y + row <= 1.0:
            return tiles
        scale *= 0.96


def unwrap_into_tiles(objects, size, gutter_pixels=6, minimum=0.08, area_power=1.0):
    areas = {ob.name: sum(polygon.area for polygon in ob.data.polygons) for ob in objects}
    tiles = pack_tiles(areas, minimum=minimum, gap=tile_gap(size), area_power=area_power)
    for ob in objects:
        x0, y0, side = tiles[ob.name]
        layer = ensure_uv_layers(ob)
        select_objects([ob])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=gutter_pixels / (side * size), correct_aspect=True, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        layer = ob.data.uv_layers[LIGHTMAP_UV]
        for item in layer.data:
            item.uv = (x0 + item.uv[0] * side, y0 + item.uv[1] * side)
        mirror_into_base(ob)


def mirror_into_base(ob):
    if ob.data.get('authored_uv'):
        return
    layers = ob.data.uv_layers
    for source, target in zip(layers[LIGHTMAP_UV].data, layers[BASE_UV].data):
        target.uv = source.uv


def unwrap_polar(ob):
    layer = ensure_uv_layers(ob)
    mesh = ob.data
    reach = max(math.hypot(v.co.x, v.co.y) + v.co.z for v in mesh.vertices)
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        radius = math.hypot(co.x, co.y)
        spread = ((radius + co.z) / reach) ** POLAR_POWER * POLAR_FILL
        if radius < 1e-9:
            layer.data[loop.index].uv = (0.5, 0.5)
        else:
            layer.data[loop.index].uv = (0.5 + spread * co.x / radius, 0.5 + spread * co.y / radius)
    mirror_into_base(ob)


def new_image(name, size):
    image = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    return image


def attach_targets(objects, image):
    targets = []
    for material in {slot.material for ob in objects for slot in ob.material_slots if slot.material}:
        tree = material.node_tree
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        tree.nodes.active = node
        targets.append((tree, node))
    return targets


def detach_targets(targets):
    for tree, node in targets:
        tree.nodes.remove(node)


def configure(scene, samples):
    studio.use_cycles(scene, samples, denoise=False)
    settings = scene.render.bake
    settings.use_selected_to_active = False
    settings.use_clear = True
    settings.target = 'IMAGE_TEXTURES'


def bake_irradiance(objects, image):
    targets = attach_targets(objects, image)
    select_objects(objects)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=bake_margin(image.size[0]), use_clear=True)
    detach_targets(targets)


def image_mean(image):
    pixels = numpy.empty(image.size[0] * image.size[1] * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    return float(pixels.reshape(-1, 4)[:, :3].mean())


def denoise_to_exr(image, path):
    size = image.size[0]
    scene = bpy.data.scenes.new('denoise')
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Raw'
    tree = bpy.data.node_groups.new('denoise', 'CompositorNodeTree')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    source = tree.nodes.new('CompositorNodeImage')
    source.image = image
    denoise = tree.nodes.new('CompositorNodeDenoise')
    output = tree.nodes.new('NodeGroupOutput')
    tree.links.new(source.outputs['Image'], denoise.inputs['Image'])
    tree.links.new(denoise.outputs['Image'], output.inputs[0])
    scene.compositing_node_group = tree
    settings = scene.render.image_settings
    settings.file_format = 'OPEN_EXR'
    settings.color_mode = 'RGB'
    settings.color_depth = '16'
    settings.exr_codec = 'ZIP'
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=scene.name)
    bpy.data.scenes.remove(scene)
    bpy.data.node_groups.remove(tree)
