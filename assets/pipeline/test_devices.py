import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import displays

SCREEN_ASPECT = 1512 / 982


def screen_faces(objects, material_name):
    faces = []
    for ob in objects:
        for poly in ob.data.polygons:
            slot = ob.material_slots[poly.material_index] if poly.material_index < len(ob.material_slots) else None
            if slot and slot.material and slot.material.name == material_name:
                faces.append([ob.matrix_world @ ob.data.vertices[i].co for i in poly.vertices])
    return faces


def check_macbook_glass_matches_the_real_display():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built = displays.build_macbook(bpy.context.scene.collection)
    bpy.context.view_layer.update()
    faces = screen_faces(built, 'screen_code')
    assert len(faces) == 1, len(faces)
    points = faces[0]
    centre = sum(points, Vector()) / len(points)
    normal = (points[1] - points[0]).cross(points[2] - points[0]).normalized()
    up = Vector((0.0, 0.0, 1.0))
    across = up.cross(normal).normalized() if abs(normal.dot(up)) < 0.99 else Vector((1.0, 0.0, 0.0))
    upward = normal.cross(across).normalized()
    xs = [(p - centre).dot(across) for p in points]
    ys = [(p - centre).dot(upward) for p in points]
    width, height = max(xs) - min(xs), max(ys) - min(ys)
    aspect = max(width, height) / min(width, height)
    print('MACBOOK GLASS', round(width, 4), round(height, 4), round(aspect, 4))
    assert abs(aspect - SCREEN_ASPECT) / SCREEN_ASPECT <= 0.001, aspect
    bottom = [(x, y) for x, y in zip(xs, ys) if abs(y - min(ys)) < 1e-5]
    assert len(bottom) == 2, ('bottom corners must be square, not rounded', len(bottom))
    assert {round(x, 4) for x, _ in bottom} == {round(min(xs), 4), round(max(xs), 4)}, bottom
    top = [(x, y) for x, y in zip(xs, ys) if abs(y - max(ys)) < 1e-5]
    assert len(top) >= 2 and all(min(xs) + 0.005 < x < max(xs) - 0.005 for x, _ in top), ('top corners must be rounded', top)


for check in (check_macbook_glass_matches_the_real_display,):
    check()
    print('PASS', check.__name__)
