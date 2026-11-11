import importlib
import json
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import materials

with open(os.path.join(HERE, '..', 'catalog.json'), encoding='utf-8') as handle:
    CATALOG = json.load(handle)['items']


def bounds_size(objects):
    corners = [ob.matrix_world @ Vector(corner) for ob in objects for corner in ob.bound_box]
    return [max(c[axis] for c in corners) - min(c[axis] for c in corners) for axis in range(3)], min(c.z for c in corners)


def check_item(item):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built = getattr(importlib.import_module(item['module']), item['builder'])(bpy.context.scene.collection)
    bpy.context.view_layer.update()
    assert built, item['id']
    assert built[0].name == item['id'], (item['id'], built[0].name)
    size, floor = bounds_size(built)
    for axis, expected in enumerate(item['size']):
        assert abs(size[axis] - expected) <= item['tolerance'], (item['id'], axis, round(size[axis], 4), expected)
    assert abs(floor) <= 0.001, (item['id'], 'does not rest on z=0', floor)
    used = set()
    for ob in built:
        for slot in ob.material_slots:
            assert slot.material.name in materials.LIBRARY, (item['id'], slot.material.name)
            used.add(slot.material.name)
        assert len(ob.data.polygons) > 0, item['id']
    flat = sorted(name for name in used if 'surface' not in materials.LIBRARY[name])
    assert not flat, (item['id'], 'materials without surface detail', flat)
    if item['group'] == 'displays':
        assert any(materials.LIBRARY[name]['surface'] == 'screen' for name in used), (item['id'], 'has no lit screen')


ids = [item['id'] for item in CATALOG]
assert len(ids) == len(set(ids)), 'catalog ids must be unique'
for entry in CATALOG:
    check_item(entry)
    print('PASS', entry['id'])
