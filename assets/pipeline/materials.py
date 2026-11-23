import importlib

import bpy


def srgb(hex_code):
    value = hex_code.lstrip('#')
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


LIBRARY = {
    'backdrop': {'color': '#e4e5e8', 'roughness': 0.92, 'surface': 'plain'},
    'plastic_matte_white': {'color': '#eceded', 'roughness': 0.55, 'surface': 'satin'},
    'plastic_matte_black': {'color': '#1b1c1e', 'roughness': 0.5, 'surface': 'satin'},
    'plastic_gloss_black': {'color': '#0c0c0d', 'roughness': 0.12, 'coat': 0.4, 'surface': 'gloss'},
    'aluminium_silver': {'color': '#d5d7da', 'roughness': 0.34, 'metallic': 1.0, 'surface': 'anodised'},
    'aluminium_space_grey': {'color': '#5c5d61', 'roughness': 0.36, 'metallic': 1.0, 'surface': 'anodised'},
    'aluminium_anodised': {'color': '#d5d7da', 'roughness': 0.36, 'metallic': 1.0, 'surface': 'anodised'},
    'steel_painted_black': {'color': '#17181a', 'roughness': 0.42, 'surface': 'painted'},
    'steel_painted_white': {'color': '#e9eaeb', 'roughness': 0.4, 'surface': 'painted'},
    'steel_brushed': {'color': '#b9bbbf', 'roughness': 0.28, 'metallic': 1.0, 'surface': 'brushed'},
    'wood_walnut': {'color': '#4a3023', 'roughness': 0.48, 'surface': 'grain'},
    'laminate_black': {'color': '#202124', 'roughness': 0.38, 'surface': 'laminate'},
    'laminate_white': {'color': '#eeeeec', 'roughness': 0.36, 'surface': 'laminate'},
    'rubber_black': {'color': '#111112', 'roughness': 0.85, 'surface': 'satin'},
    'fabric_dark': {'color': '#232427', 'roughness': 0.95, 'sheen': 0.4, 'surface': 'woven'},
    'fabric_light': {'color': '#c9cbcf', 'roughness': 0.95, 'sheen': 0.4, 'surface': 'woven'},
    'curtain_linen': {'color': '#e4ddd0', 'roughness': 0.96, 'sheen': 0.5, 'surface': 'woven'},
    'fabric_grey': {'color': '#8b8e94', 'roughness': 0.96, 'sheen': 0.5, 'surface': 'pile'},
    'felt_grey': {'color': '#55575b', 'roughness': 1.0, 'sheen': 0.6, 'surface': 'woven'},
    'leather_black': {'color': '#161617', 'roughness': 0.5, 'coat': 0.15, 'surface': 'leather'},
    'glass_clear': {'color': '#ffffff', 'roughness': 0.02, 'transmission': 1.0, 'ior': 1.5, 'surface': 'plain'},
    'glass_screen': {'color': '#050506', 'roughness': 0.08, 'coat': 1.0, 'surface': 'gloss'},
    'glass_trackpad': {'color': '#c6c8cc', 'roughness': 0.2, 'metallic': 1.0, 'surface': 'satin'},
    'ceramic_white': {'color': '#efeeea', 'roughness': 0.22, 'coat': 0.3, 'surface': 'glaze'},
    'soil': {'color': '#2b221c', 'roughness': 1.0, 'surface': 'soil'},
    'leaf_green': {'color': '#35603a', 'roughness': 0.46, 'surface': 'leaf'},
    'leaf_edge': {'color': '#b9b25a', 'roughness': 0.5, 'surface': 'leaf'},
    'paper': {'color': '#efe9dc', 'roughness': 0.9, 'surface': 'pages'},
    'cover_navy': {'color': '#1f2b45', 'roughness': 0.8, 'surface': 'woven'},
    'cover_rust': {'color': '#9a4a2f', 'roughness': 0.8, 'surface': 'woven'},
    'cover_sand': {'color': '#cdbf9f', 'roughness': 0.8, 'surface': 'woven'},
    'projector_lens': {'color': '#1b2740', 'roughness': 0.04, 'coat': 1.0, 'surface': 'gloss'},
    'projector_accent': {'color': '#ff5c93', 'roughness': 0.45, 'surface': 'satin'},
    'lamp_sodium': {'color': '#f4e6cf', 'roughness': 0.35, 'surface': 'plain'},
    'frame_bronze': {'color': '#2a2521', 'roughness': 0.32, 'coat': 0.35, 'surface': 'satin'},
    'frame_gold': {'color': '#c8a046', 'roughness': 0.3, 'metallic': 1.0, 'surface': 'satin'},
    'mat_board': {'color': '#f2f0e9', 'roughness': 0.88, 'surface': 'plain'},
    'frame_backing': {'color': '#4d4136', 'roughness': 0.85, 'surface': 'plain'},
    'certificate_print': {'color': '#f6f0df', 'roughness': 0.7, 'surface': 'printed', 'screen': 'certificate', 'source': 'awards'},
    'mascot_body': {'color': '#c9400f', 'roughness': 0.55, 'surface': 'satin'},
    'mascot_eye': {'color': '#141110', 'roughness': 0.3, 'surface': 'plain'},
    'phone_steel': {'color': '#5a5263', 'roughness': 0.1, 'metallic': 1.0, 'surface': 'gloss'},
    'phone_back': {'color': '#4a4354', 'roughness': 0.46, 'coat': 0.25, 'surface': 'satin'},
    'phone_plateau': {'color': '#453e4f', 'roughness': 0.1, 'coat': 0.7, 'surface': 'gloss'},
    'phone_antenna': {'color': '#39343f', 'roughness': 0.5, 'surface': 'satin'},
    'lens_glass': {'color': '#06070b', 'roughness': 0.03, 'coat': 1.0, 'surface': 'gloss'},
    'lens_coating': {'color': '#0d1230', 'roughness': 0.06, 'coat': 1.0, 'surface': 'gloss'},
    'flash_lens': {'color': '#f1e8cf', 'roughness': 0.25, 'surface': 'plain'},
    'flash_orange': {'color': '#e8782a', 'roughness': 0.4, 'surface': 'plain'},
    'screen_phone': {'color': '#000000', 'roughness': 0.06, 'coat': 0.6, 'surface': 'screen', 'screen': 'phone', 'source': 'phone', 'strength': 1.6},
    'tumbler_pink': {'color': '#e79ab4', 'roughness': 0.38, 'surface': 'painted'},
    'tumbler_lid': {'color': '#f3eef0', 'roughness': 0.3, 'surface': 'satin'},
    'coffee': {'color': '#1c100a', 'roughness': 0.04, 'surface': 'gloss'},
    'key_black': {'color': '#17181a', 'roughness': 0.44, 'surface': 'satin'},
    'neon_pink': {'color': '#5a1830', 'roughness': 0.2, 'emission': ('#ff2d78', 15.0), 'surface': 'plain'},
    'trim_pink': {'color': '#e0245f', 'roughness': 0.55, 'surface': 'leather'},
    'key_glow': {'color': '#2a1118', 'roughness': 0.5, 'emission': ('#ff2d78', 5.0), 'surface': 'plain'},
    'glass_museum': {'color': '#ffffff', 'roughness': 0.02, 'transmission': 1.0, 'ior': 1.5, 'surface': 'plain'},
    'picture_lamp': {'color': '#fff1dd', 'roughness': 0.3, 'emission': ('#ffe0b4', 60.0), 'surface': 'plain'},
    'lamp_warm': {'color': '#fff1dd', 'roughness': 0.3, 'emission': ('#ffd6a0', 20.0), 'surface': 'plain'},
    'led_wall_cyan': {'color': '#d9f6ff', 'roughness': 0.3, 'emission': ('#35d6ff', 10.0), 'surface': 'plain'},
    'led_wall_pink': {'color': '#ffd9e6', 'roughness': 0.3, 'emission': ('#ff2d78', 10.0), 'surface': 'plain'},
    'wall_halo_cyan': {'color': '#d9f6ff', 'roughness': 0.3, 'emission': ('#35d6ff', 3.2), 'surface': 'plain'},
    'led_pink': {'color': '#ffd9e6', 'roughness': 0.3, 'emission': ('#ff2d78', 5.0), 'surface': 'plain'},
    'led_cyan': {'color': '#d9f6ff', 'roughness': 0.3, 'emission': ('#35d6ff', 5.0), 'surface': 'plain'},
    'keycap_white': {'color': '#ecebe6', 'roughness': 0.62, 'surface': 'satin'},
    'keycap_grey': {'color': '#8a8d93', 'roughness': 0.62, 'surface': 'satin'},
    'keycap_black': {'color': '#232427', 'roughness': 0.6, 'surface': 'satin'},
    'keycap_graphite': {'color': '#4a4b50', 'roughness': 0.6, 'surface': 'satin'},
    'keycap_charcoal': {'color': '#2c2d31', 'roughness': 0.6, 'surface': 'satin'},
    'keycap_blue_grey': {'color': '#8d9dba', 'roughness': 0.62, 'surface': 'satin'},
    'keycap_sage': {'color': '#86a884', 'roughness': 0.62, 'surface': 'satin'},
    'keycap_sky': {'color': '#a8c8dc', 'roughness': 0.62, 'surface': 'satin'},
    'keycap_navy': {'color': '#2a3150', 'roughness': 0.6, 'surface': 'satin'},
    'keycap_yellow': {'color': '#dd9a00', 'roughness': 0.6, 'surface': 'satin'},
    'case_periwinkle': {'color': '#a7b2da', 'roughness': 0.5, 'surface': 'satin'},
    'legend_lit': {'color': '#ffe3ec', 'roughness': 0.4, 'emission': ('#ff4f8f', 6.0), 'surface': 'plain'},
    'legend_ink': {'color': '#3b2a33', 'roughness': 0.5, 'emission': ('#ff4f8f', 0.22), 'surface': 'plain'},
    'legend_backlit': {'color': '#f4f6fa', 'roughness': 0.4, 'emission': ('#e8f0ff', 2.2), 'surface': 'plain'},
    'legend_dark': {'color': '#2a2b2e', 'roughness': 0.6, 'surface': 'plain'},
    'foam_black': {'color': '#141415', 'roughness': 1.0, 'surface': 'foam'},
    'deskmat_print': {'color': '#ecebe7', 'roughness': 0.92, 'sheen': 0.3, 'surface': 'printed', 'screen': 'topographic'},
    'legend_white': {'color': '#dfe1e4', 'roughness': 0.5, 'surface': 'plain'},
    'bezel_black': {'color': '#050506', 'roughness': 0.1, 'coat': 0.8, 'surface': 'gloss'},
    'emitter_off': {'color': '#f2f2f4', 'roughness': 0.3, 'surface': 'plain'},
    'lamp_diffuser': {'color': '#f4f4f1', 'roughness': 0.32, 'surface': 'plain'},
    'screen_off': {'color': '#07080a', 'roughness': 0.12, 'coat': 0.6, 'surface': 'gloss'},
    'screen_code': {'color': '#000000', 'roughness': 0.08, 'coat': 0.5, 'surface': 'screen', 'screen': 'video_editor', 'strength': 1.5},
    'screen_wide': {'color': '#000000', 'roughness': 0.34, 'specular': 0.08, 'surface': 'screen', 'screen': 'dashboard', 'strength': 2.4},
    'screen_tall': {'color': '#000000', 'roughness': 0.34, 'specular': 0.08, 'surface': 'screen', 'screen': 'terminal', 'strength': 2.4},
}

DETAIL = True
SURFACES = {
    'plain': None,
    'gloss': {'smudge_scale': 4.0, 'smudge': 0.06},
    'anodised': {'grain_scale': 2600.0, 'bump': 0.035, 'smudge_scale': 7.0, 'smudge': 0.07},
    'brushed': {'grain_scale': 900.0, 'bump': 0.12, 'stretch': (1.0, 60.0, 1.0), 'smudge_scale': 6.0, 'smudge': 0.08},
    'satin': {'grain_scale': 1500.0, 'bump': 0.05, 'smudge_scale': 5.0, 'smudge': 0.12},
    'painted': {'grain_scale': 700.0, 'bump': 0.06, 'smudge_scale': 3.0, 'smudge': 0.07},
    'laminate': {'grain_scale': 2200.0, 'bump': 0.1, 'smudge_scale': 1.2, 'smudge': 0.035},
    'glaze': {'grain_scale': 60.0, 'bump': 0.02, 'smudge_scale': 3.0, 'smudge': 0.06, 'tint': 0.05, 'tint_scale': 9.0},
    'grain': {'grain_scale': 260.0, 'bump': 0.25, 'stretch': (1.0, 14.0, 14.0), 'smudge_scale': 4.0, 'smudge': 0.1, 'tint': 0.45, 'tint_scale': 26.0, 'tint_stretch': (1.0, 18.0, 18.0)},
    'woven': {'grain_scale': 4200.0, 'bump': 0.7, 'distance': 0.0006, 'smudge_scale': 12.0, 'smudge': 0.03, 'tint': 0.22, 'tint_scale': 2600.0},
    'pile': {'grain_scale': 420.0, 'bump': 1.0, 'distance': 0.006, 'smudge_scale': 12.0, 'smudge': 0.02, 'tint': 0.55, 'tint_scale': 120.0},
    'pages': {'grain_scale': 900.0, 'bump': 0.5, 'distance': 0.0006, 'stretch': (1.0, 1.0, 90.0), 'smudge_scale': 6.0, 'smudge': 0.03, 'tint': 0.14, 'tint_scale': 700.0, 'tint_stretch': (0.02, 0.02, 1.0)},
    'foam': {'grain_scale': 1600.0, 'bump': 1.0, 'distance': 0.0012, 'smudge_scale': 8.0, 'smudge': 0.0},
    'leather': {'grain_scale': 1400.0, 'bump': 0.16, 'distance': 0.0003, 'smudge_scale': 6.0, 'smudge': 0.12},
    'soil': {'grain_scale': 320.0, 'bump': 1.0, 'distance': 0.004, 'smudge_scale': 20.0, 'smudge': 0.0, 'tint': 0.5, 'tint_scale': 180.0},
    'leaf': {'grain_scale': 500.0, 'bump': 0.2, 'stretch': (6.0, 6.0, 1.0), 'smudge_scale': 9.0, 'smudge': 0.1, 'tint': 0.5, 'tint_scale': 34.0, 'tint_stretch': (0.3, 0.3, 3.0)},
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
    shader.inputs['Specular IOR Level'].default_value = spec.get('specular', 0.5)
    material.diffuse_color = color
    material.roughness = spec['roughness']
    material.use_backface_culling = spec['surface'] not in ('screen', 'printed') and not name.startswith('legend')
    if 'emission' in spec:
        shader.inputs['Emission Color'].default_value = (*srgb(spec['emission'][0]), 1.0)
        shader.inputs['Emission Strength'].default_value = spec['emission'][1]
    if spec['surface'] == 'screen':
        light_screen(material, spec)
    elif spec['surface'] == 'printed':
        print_surface(material, spec)
    elif DETAIL and SURFACES.get(spec['surface']) is not None:
        add_surface_detail(material, SURFACES[spec['surface']], spec['roughness'], color)
    return material


def noise(tree, coordinates, scale, detail, stretch=None):
    node = tree.nodes.new('ShaderNodeTexNoise')
    node.inputs['Scale'].default_value = scale
    node.inputs['Detail'].default_value = detail
    source = coordinates.outputs['Object']
    if stretch is not None:
        mapping = tree.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = stretch
        tree.links.new(source, mapping.inputs['Vector'])
        source = mapping.outputs['Vector']
    tree.links.new(source, node.inputs['Vector'])
    return node


def remap(tree, source, low, high):
    node = tree.nodes.new('ShaderNodeMapRange')
    node.inputs['From Min'].default_value = 0.3
    node.inputs['From Max'].default_value = 0.7
    node.inputs['To Min'].default_value = low
    node.inputs['To Max'].default_value = high
    tree.links.new(source.outputs['Fac'], node.inputs['Value'])
    return node


def add_surface_detail(material, surface, roughness, color):
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    coordinates = tree.nodes.new('ShaderNodeTexCoord')
    smudges = noise(tree, coordinates, surface['smudge_scale'], 4.0)
    spread = remap(tree, smudges, max(roughness - surface['smudge'], 0.02), min(roughness + surface['smudge'], 1.0))
    tree.links.new(spread.outputs['Result'], shader.inputs['Roughness'])
    if 'grain_scale' in surface:
        grain = noise(tree, coordinates, surface['grain_scale'], 2.0, surface.get('stretch'))
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = surface['bump']
        bump.inputs['Distance'].default_value = surface.get('distance', 0.0002)
        tree.links.new(grain.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    if 'tint' in surface:
        variation = noise(tree, coordinates, surface['tint_scale'], 3.0, surface.get('tint_stretch'))
        value = remap(tree, variation, 1.0 - surface['tint'], 1.0 + surface['tint'] * 0.35)
        shade = tree.nodes.new('ShaderNodeHueSaturation')
        shade.inputs['Color'].default_value = color
        tree.links.new(value.outputs['Result'], shade.inputs['Value'])
        tree.links.new(shade.outputs['Color'], shader.inputs['Base Color'])


def generator_for(spec):
    import screens
    if 'source' in spec:
        importlib.import_module(spec['source'])
    return screens.captured(spec['screen']) or screens.GENERATORS[spec['screen']]


def light_screen(material, spec):
    import screens
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    texture = tree.nodes.new('ShaderNodeTexImage')
    texture.image = generator_for(spec)()
    tree.links.new(texture.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = spec['strength']


def print_surface(material, spec):
    import screens
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    texture = tree.nodes.new('ShaderNodeTexImage')
    texture.image = generator_for(spec)()
    tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])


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
