import bpy


def srgb(hex_code):
    value = hex_code.lstrip('#')
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


LIBRARY = {
    'backdrop': {'color': '#e4e5e8', 'roughness': 0.92},
    'plastic_matte_white': {'color': '#eceded', 'roughness': 0.55},
    'plastic_matte_black': {'color': '#1b1c1e', 'roughness': 0.5},
    'plastic_gloss_black': {'color': '#0c0c0d', 'roughness': 0.12, 'coat': 0.4},
    'aluminium_silver': {'color': '#d5d7da', 'roughness': 0.34, 'metallic': 1.0},
    'aluminium_space_grey': {'color': '#5c5d61', 'roughness': 0.36, 'metallic': 1.0},
    'steel_painted_black': {'color': '#17181a', 'roughness': 0.42},
    'steel_painted_white': {'color': '#e9eaeb', 'roughness': 0.4},
    'steel_brushed': {'color': '#b9bbbf', 'roughness': 0.28, 'metallic': 1.0},
    'wood_walnut': {'color': '#4a3023', 'roughness': 0.48},
    'laminate_black': {'color': '#202124', 'roughness': 0.38},
    'rubber_black': {'color': '#111112', 'roughness': 0.85},
    'fabric_dark': {'color': '#232427', 'roughness': 0.95, 'sheen': 0.4},
    'fabric_light': {'color': '#c9cbcf', 'roughness': 0.95, 'sheen': 0.4},
    'leather_black': {'color': '#161617', 'roughness': 0.5, 'coat': 0.15},
    'glass_clear': {'color': '#ffffff', 'roughness': 0.02, 'transmission': 1.0, 'ior': 1.5},
    'glass_screen': {'color': '#050506', 'roughness': 0.08, 'coat': 1.0},
    'emitter_off': {'color': '#f2f2f4', 'roughness': 0.3},
    'laminate_white': {'color': '#eeeeec', 'roughness': 0.36},
    'felt_grey': {'color': '#55575b', 'roughness': 1.0, 'sheen': 0.6},
    'ceramic_white': {'color': '#efeeea', 'roughness': 0.22, 'coat': 0.3},
    'soil': {'color': '#2b221c', 'roughness': 1.0},
    'leaf_green': {'color': '#35603a', 'roughness': 0.46},
    'leaf_edge': {'color': '#b9b25a', 'roughness': 0.5},
    'fabric_grey': {'color': '#8b8e94', 'roughness': 0.96, 'sheen': 0.5},
    'lamp_diffuser': {'color': '#f4f4f1', 'roughness': 0.32},
    'screen_off': {'color': '#07080a', 'roughness': 0.12, 'coat': 0.6},
    'glass_trackpad': {'color': '#c6c8cc', 'roughness': 0.2, 'metallic': 1.0, 'surface': 'satin'},
    'aluminium_anodised': {'color': '#d5d7da', 'roughness': 0.36, 'metallic': 1.0, 'surface': 'anodised'},
    'key_black': {'color': '#17181a', 'roughness': 0.44, 'surface': 'satin'},
    'bezel_black': {'color': '#050506', 'roughness': 0.1, 'coat': 0.8},
    'screen_code': {'color': '#000000', 'roughness': 0.08, 'coat': 0.5, 'surface': 'screen', 'screen': 'code_editor', 'strength': 1.5},
}


def get(name):
    material = bpy.data.materials.get(name)
    if material is not None:
        return material
    spec = LIBRARY[name]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    color = (*srgb(spec['color']), 1.0)
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Roughness'].default_value = spec['roughness']
    shader.inputs['Metallic'].default_value = spec.get('metallic', 0.0)
    shader.inputs['IOR'].default_value = spec.get('ior', 1.5)
    shader.inputs['Transmission Weight'].default_value = spec.get('transmission', 0.0)
    shader.inputs['Coat Weight'].default_value = spec.get('coat', 0.0)
    shader.inputs['Sheen Weight'].default_value = spec.get('sheen', 0.0)
    material.diffuse_color = color
    material.roughness = spec['roughness']
    material.use_backface_culling = True
    surface = spec.get('surface')
    if surface == 'screen':
        light_screen(material, spec)
    elif surface is not None:
        add_surface_detail(material, SURFACES[surface], spec['roughness'])
    return material


SURFACES = {
    'anodised': {'grain_scale': 2600.0, 'bump': 0.035, 'smudge_scale': 7.0, 'smudge': 0.07},
    'satin': {'grain_scale': 1500.0, 'bump': 0.05, 'smudge_scale': 5.0, 'smudge': 0.12},
    'painted': {'grain_scale': 900.0, 'bump': 0.03, 'smudge_scale': 3.0, 'smudge': 0.06},
    'woven': {'grain_scale': 5200.0, 'bump': 0.5, 'smudge_scale': 12.0, 'smudge': 0.04},
}


def noise(tree, coordinates, scale, detail):
    node = tree.nodes.new('ShaderNodeTexNoise')
    node.inputs['Scale'].default_value = scale
    node.inputs['Detail'].default_value = detail
    tree.links.new(coordinates.outputs['Object'], node.inputs['Vector'])
    return node


def add_surface_detail(material, surface, roughness):
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    coordinates = tree.nodes.new('ShaderNodeTexCoord')
    smudges = noise(tree, coordinates, surface['smudge_scale'], 4.0)
    spread = tree.nodes.new('ShaderNodeMapRange')
    spread.inputs['From Min'].default_value = 0.3
    spread.inputs['From Max'].default_value = 0.7
    spread.inputs['To Min'].default_value = max(roughness - surface['smudge'], 0.02)
    spread.inputs['To Max'].default_value = min(roughness + surface['smudge'], 1.0)
    tree.links.new(smudges.outputs['Fac'], spread.inputs['Value'])
    tree.links.new(spread.outputs['Result'], shader.inputs['Roughness'])
    grain = noise(tree, coordinates, surface['grain_scale'], 2.0)
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = surface['bump']
    bump.inputs['Distance'].default_value = 0.0002
    tree.links.new(grain.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])


def light_screen(material, spec):
    import screens
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    texture = tree.nodes.new('ShaderNodeTexImage')
    texture.image = screens.GENERATORS[spec['screen']]()
    tree.links.new(texture.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = spec['strength']


def emitter(name, hex_code, strength):
    material = bpy.data.materials.get(name)
    if material is None:
        material = get_copy('emitter_off', name)
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = (*srgb(hex_code), 1.0)
    shader.inputs['Emission Strength'].default_value = strength
    return material


def get_copy(source, name):
    material = get(source).copy()
    material.name = name
    return material
