import importlib
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import materials

OUT_DIR, *IDS = sys.argv[sys.argv.index('--') + 1:]

with open(os.path.join(HERE, '..', 'catalog.json'), encoding='utf-8') as handle:
    CATALOG = {item['id']: item for item in json.load(handle)['items']}


def export_item(item):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built = getattr(importlib.import_module(item['module']), item['builder'])(bpy.context.scene.collection)
    for ob in bpy.context.view_layer.objects:
        ob.select_set(ob in built)
    bpy.context.view_layer.objects.active = built[0]
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT_DIR, item['id'] + '.glb'),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_extras=True,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    print('EXPORTED', item['id'], len(built))


materials.DETAIL = False
os.makedirs(OUT_DIR, exist_ok=True)
for item_id in IDS:
    export_item(CATALOG[item_id])
