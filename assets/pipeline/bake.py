import math

import bpy
import numpy
from mathutils import Vector

import studio

BASE_UV = 'base'
LIGHTMAP_UV = 'lightmap'
POLAR_POWER = 0.42
POLAR_FILL = 0.49
MARGIN_PER_1024 = 6
ISLAND_ANGLE = 66
SMOOTH_RADIUS = 4
SMOOTH_REACH = 0.012
SMOOTH_FACING = 0.8
CALM_RADIUS_PER_1024 = 14
CALM_STRIDE_PER_1024 = 2
CALM_CONTRAST = 0.3
CALM_FLOOR = 1e-4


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
        bpy.ops.uv.smart_project(angle_limit=math.radians(ISLAND_ANGLE), island_margin=gutter_pixels / (side * size), correct_aspect=True, scale_to_bounds=True)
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
    spots = []
    for vertex in mesh.vertices:
        co = vertex.co
        radius = math.hypot(co.x, co.y)
        spread = ((radius + co.z) / reach) ** POLAR_POWER
        spots.append((0.0, 0.0) if radius < 1e-9 else (spread * co.x / radius, spread * co.y / radius))
    lows = [min(spot[axis] for spot in spots) for axis in (0, 1)]
    spans = [max(spot[axis] for spot in spots) - lows[axis] for axis in (0, 1)]
    for loop in mesh.loops:
        spot = spots[loop.vertex_index]
        layer.data[loop.index].uv = tuple(0.5 - POLAR_FILL + 2 * POLAR_FILL * (spot[axis] - lows[axis]) / spans[axis] for axis in (0, 1))
    mirror_into_base(ob)


def unwrap_walls(ob, size, pinned=False):
    layer = ensure_uv_layers(ob)
    mesh = ob.data
    runs = studio.wall_runs()
    gap = tile_gap(size)
    band = (1.0 - gap * (len(runs) + 1)) / len(runs)
    for polygon in mesh.polygons:
        row = max(range(len(runs)), key=lambda index: abs(polygon.normal.dot(runs[index][1].cross(Vector((0.0, 0.0, 1.0))))))
        origin, along, length = runs[row]
        for loop_index in polygon.loop_indices:
            co = polygon.center if pinned else mesh.vertices[mesh.loops[loop_index].vertex_index].co
            u = gap + (1.0 - 2 * gap) * (co - origin).dot(along) / length
            v = gap + row * (band + gap) + band * co.z / studio.WALL_HEIGHT
            layer.data[loop_index].uv = (u, v)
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


def read_pixels(image):
    size = image.size[0]
    pixels = numpy.empty(size * size * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(size, size, 4)


def bake_guides(scene, objects, size):
    samples = scene.cycles.samples
    scene.cycles.samples = 1
    image = new_image('guide', size)
    targets = attach_targets(objects, image)
    select_objects(objects)
    bpy.ops.object.bake(type='POSITION', margin=0, use_clear=True)
    position = read_pixels(image)[:, :, :3].copy()
    bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=0, use_clear=True)
    encoded = read_pixels(image)[:, :, :3]
    covered = encoded.sum(axis=2) > 0.0
    normal = encoded * 2.0 - 1.0
    detach_targets(targets)
    bpy.data.images.remove(image)
    scene.cycles.samples = samples
    return position, normal, covered


def smooth_over_surface(image, guides, margin):
    position, normal, covered = guides
    pixels = read_pixels(image)
    light = pixels[:, :, :3]
    total = numpy.zeros_like(light)
    weight = numpy.zeros(light.shape[:2], dtype=numpy.float32)
    for dy in range(-SMOOTH_RADIUS, SMOOTH_RADIUS + 1):
        for dx in range(-SMOOTH_RADIUS, SMOOTH_RADIUS + 1):
            shift = lambda grid: numpy.roll(grid, (dy, dx), axis=(0, 1))
            apart = ((position - shift(position)) ** 2).sum(axis=2)
            facing = (normal * shift(normal)).sum(axis=2) > SMOOTH_FACING
            share = numpy.exp(-apart / (2.0 * SMOOTH_REACH ** 2)) * facing * shift(covered)
            total += shift(light) * share[:, :, None]
            weight += share
    settled = covered & (weight > 0.0)
    light[settled] = total[settled] / weight[settled, None]
    filled = covered.copy()
    for _ in range(margin):
        spread = numpy.zeros_like(light)
        count = numpy.zeros(light.shape[:2], dtype=numpy.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            near = numpy.roll(filled, (dy, dx), axis=(0, 1))
            spread += numpy.roll(light, (dy, dx), axis=(0, 1)) * near[:, :, None]
            count += near
        grow = ~filled & (count > 0.0)
        light[grow] = spread[grow] / count[grow, None]
        filled |= grow
    image.pixels.foreach_set(pixels.reshape(-1))


def calm_dim_light(image):
    pixels = read_pixels(image)
    light = pixels[:, :, :3]
    level = numpy.log(light.mean(axis=2) + CALM_FLOOR)
    total = numpy.zeros_like(light)
    weight = numpy.zeros(level.shape, dtype=numpy.float32)
    radius = CALM_RADIUS_PER_1024 * image.size[0] // 1024
    stride = CALM_STRIDE_PER_1024 * image.size[0] // 1024
    for dy in range(-radius, radius + 1, stride):
        for dx in range(-radius, radius + 1, stride):
            if dy * dy + dx * dx > radius * radius:
                continue
            near = numpy.roll(light, (dy, dx), axis=(0, 1))
            share = numpy.exp(-((numpy.roll(level, (dy, dx), axis=(0, 1)) - level) ** 2) / (2.0 * CALM_CONTRAST ** 2)).astype(numpy.float32)
            total += near * share[:, :, None]
            weight += share
    light[:] = total / weight[:, :, None]
    image.pixels.foreach_set(pixels.reshape(-1))


def image_mean(image):
    pixels = numpy.empty(image.size[0] * image.size[1] * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    return float(pixels.reshape(-1, 4)[:, :3].mean())


def load_pixels(image, path):
    source = bpy.data.images.load(path)
    size = image.size[0]
    loaded = numpy.empty(size * size * source.channels, dtype=numpy.float32)
    source.pixels.foreach_get(loaded)
    pixels = read_pixels(image)
    pixels[:, :, :3] = loaded.reshape(size, size, source.channels)[:, :, :3]
    image.pixels.foreach_set(pixels.reshape(-1))
    bpy.data.images.remove(source)


def denoise_to_exr(image, path, denoise=True):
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
    output = tree.nodes.new('NodeGroupOutput')
    if denoise:
        cleaner = tree.nodes.new('CompositorNodeDenoise')
        tree.links.new(source.outputs['Image'], cleaner.inputs['Image'])
        tree.links.new(cleaner.outputs['Image'], output.inputs[0])
    else:
        tree.links.new(source.outputs['Image'], output.inputs[0])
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
