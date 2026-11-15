import hashlib
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake
import materials
import scene_setup
import studio

MODES = ['day', 'night']
SAMPLES = int(os.environ.get('BAKE_SAMPLES', '128'))
NIGHT_SAMPLE_FACTOR = int(os.environ.get('BAKE_NIGHT_FACTOR', '6'))
NIGHT_INDIRECT_CLAMP = 3.0
GROUP_SIZES = {'furniture': 2048, 'devices': 2048, 'keyboard': 512, 'room': 1024}
PREVIEW_SIZE = 128
PREVIEW_SAMPLES = 8


def atlases_of(built):
    atlases = [
        {'name': 'backdrop', 'objects': [built['backdrop']], 'size': 1024, 'unwrap': 'polar'},
        {'name': 'walls', 'objects': [built['walls']], 'riders': [built['wall_lines']], 'size': 2048, 'unwrap': 'walls'},
    ]
    for name, objects in built['groups'].items():
        atlases.append({'name': name, 'objects': objects, 'size': GROUP_SIZES[name], 'unwrap': 'tiles'})
    return atlases


def three_position(vector):
    return [round(vector.x, 5), round(vector.z, 5), round(-vector.y, 5)]


def file_digest(paths):
    digest = hashlib.sha256()
    for path in sorted(paths):
        with open(path, 'rb') as handle:
            digest.update(handle.read())
    return digest.hexdigest()[:12]


def build_assets(out_dir, preview=False):
    os.makedirs(out_dir, exist_ok=True)
    materials.DETAIL = False
    built = scene_setup.build_scene()
    scene = built['scene']
    atlases = atlases_of(built)
    for atlas in atlases:
        if preview:
            atlas['size'] = PREVIEW_SIZE
        if atlas['unwrap'] == 'polar':
            for ob in atlas['objects']:
                bake.unwrap_polar(ob)
        elif atlas['unwrap'] == 'walls':
            for ob in atlas['objects']:
                bake.unwrap_walls(ob, atlas['size'])
            for ob in atlas['riders']:
                bake.unwrap_walls(ob, atlas['size'], pinned=True)
        else:
            bake.unwrap_into_tiles(atlas['objects'], atlas['size'])
    bake.configure(scene, PREVIEW_SAMPLES if preview else SAMPLES)
    means, written = {}, []
    for atlas in atlases:
        atlas['maps'] = {}
    for mode in MODES:
        lights = studio.light_scene(scene, scene.collection, mode)
        dim = mode == 'night' and not preview
        scene.cycles.samples = (PREVIEW_SAMPLES if preview else SAMPLES) * (NIGHT_SAMPLE_FACTOR if dim else 1)
        scene.cycles.sample_clamp_indirect = NIGHT_INDIRECT_CLAMP if dim else 0.0
        for atlas in atlases:
            key = '{}-{}'.format(atlas['name'], mode)
            image = bake.new_image(key, atlas['size'])
            bake.bake_irradiance(atlas['objects'], image)
            means[key] = bake.image_mean(image)
            path = os.path.join(out_dir, key + '.exr')
            bake.denoise_to_exr(image, path)
            if atlas['unwrap'] != 'tiles' and dim:
                bake.load_pixels(image, path)
                bake.calm_dim_light(image)
                bake.denoise_to_exr(image, path, denoise=False)
            if atlas['unwrap'] == 'tiles':
                if 'guides' not in atlas:
                    atlas['guides'] = bake.bake_guides(scene, atlas['objects'], atlas['size'])
                bake.load_pixels(image, path)
                bake.smooth_over_surface(image, atlas['guides'], bake.bake_margin(atlas['size']))
                bake.denoise_to_exr(image, path, denoise=False)
            written.append(path)
            atlas['maps'][mode] = key + '.exr'
            print('BAKED', key, round(means[key], 4))
        studio.clear_lights(lights)
    meshes = [ob for atlas in atlases for ob in atlas['objects'] + atlas.get('riders', [])]
    for ob in meshes:
        for layer in ob.data.uv_layers:
            layer.active_render = layer.name == bake.BASE_UV
    bake.select_objects(meshes)
    glb = os.path.join(out_dir, 'scene.glb')
    bpy.ops.export_scene.gltf(
        filepath=glb,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_extras=True,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    written.append(glb)
    camera = built['camera']
    aspect = scene.render.resolution_y / scene.render.resolution_x
    manifest = {
        'version': file_digest(written),
        'preview': preview,
        'model': 'scene.glb',
        'modes': MODES,
        'atlases': [{'name': atlas['name'], 'objects': [ob.name for ob in atlas['objects'] + atlas.get('riders', [])], 'maps': atlas['maps']} for atlas in atlases],
        'sources': [],
        'camera': {
            'position': three_position(camera.location),
            'target': three_position(scene_setup.CAMERA_TARGET),
            'verticalFov': round(math.degrees(2 * math.atan(camera.data.sensor_width * 0.5 * aspect / camera.data.lens)), 4),
        },
    }
    with open(os.path.join(out_dir, 'scene.json'), 'w', encoding='utf-8') as handle:
        json.dump(manifest, handle, indent=2)
        handle.write('\n')
    print('EXPORTED', manifest['version'])
    return {'means': means, 'manifest': manifest}


if __name__ == '__main__':
    build_assets(sys.argv[sys.argv.index('--') + 1], preview=os.environ.get('BAKE_PREVIEW') == '1')
