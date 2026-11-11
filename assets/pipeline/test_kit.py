import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import materials


def check_rounded_box_matches_requested_size():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    part = kit.Part('box')
    part.rounded_box((0.0, 0.0, 0.05), (0.4, 0.2, 0.1), 'plastic_matte_white', radius=0.01, segments=4)
    ob = part.finish(bpy.context.scene.collection)
    for axis, expected in enumerate((0.4, 0.2, 0.1)):
        assert abs(ob.dimensions[axis] - expected) < 0.0001, (axis, ob.dimensions[axis])


def check_rounded_box_is_closed():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    part = kit.Part('box')
    part.rounded_box((0.0, 0.0, 0.0), (0.3, 0.3, 0.3), 'plastic_matte_white', radius=0.02, segments=3)
    ob = part.finish(bpy.context.scene.collection)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    assert all(edge.is_manifold for edge in bm.edges)
    bm.free()


def check_loft_and_tube_use_named_materials():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    part = kit.Part('mixed')
    part.slab(0, 0, 0.2, 0.1, 0.02, [(0.0, 0.0, 'wood_walnut'), (0.02, 0.0, 'wood_walnut')], corner=8)
    part.tube([(0, 0, 0.1), (0, 0, 0.3), (0.1, 0, 0.4)], 0.01, 'steel_painted_black', sides=16)
    ob = part.finish(bpy.context.scene.collection)
    assert [slot.material.name for slot in ob.material_slots] == ['wood_walnut', 'steel_painted_black']
    assert {polygon.material_index for polygon in ob.data.polygons} == {0, 1}


def check_every_material_is_complete():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert len(materials.LIBRARY) >= 12
    for name in materials.LIBRARY:
        material = materials.get(name)
        shader = material.node_tree.nodes['Principled BSDF']
        for socket in ('Base Color', 'Roughness', 'Metallic'):
            assert socket in shader.inputs, (name, socket)
    assert materials.get('wood_walnut') is materials.get('wood_walnut')


for check in (
    check_rounded_box_matches_requested_size,
    check_rounded_box_is_closed,
    check_loft_and_tube_use_named_materials,
    check_every_material_is_complete,
):
    check()
    print('PASS', check.__name__)
