import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_setup
import studio

LED_CLEARANCE = 0.07
FRAME_CLEARANCE = 0.08


def bounds(objects):
    corners = [ob.matrix_world @ Vector(corner) for ob in objects for corner in ob.bound_box]
    low = Vector(tuple(min(c[axis] for c in corners) for axis in range(3)))
    high = Vector(tuple(max(c[axis] for c in corners) for axis in range(3)))
    return low, high


def segment_distance(point, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (point - a).dot(ab) / ab.length_squared))
    return (point - (a + ab * t)).length


def rectangle_to_polyline(low, high, path):
    corners = [Vector((x, z)) for x in (low.x, high.x) for z in (low.z, high.z)]
    points = [Vector((studio.WALL_LEFT + s, z)) for s, z in path]
    edges = list(zip(points, points[1:]))
    nearest = min(segment_distance(corner, a, b) for corner in corners for a, b in edges)
    for a, b in edges:
        for step in range(51):
            p = a.lerp(b, step / 50)
            if low.x <= p.x <= high.x and low.z <= p.y <= high.z:
                return 0.0
    return nearest


def check_github_wall_hangs_clear_of_the_led_line_and_the_certificate():
    built = scene_setup.build_scene(None)
    bpy.context.view_layer.update()
    objects = [ob for ob in built['scene'].objects if ob.name.startswith('github_wall')]
    assert objects, 'github_wall is not placed'
    low, high = bounds(objects)
    print('GITHUB WALL', [round(v, 3) for v in low], [round(v, 3) for v in high])
    assert abs(high.y - studio.WALL_Y) <= 0.002, ('wall mount does not reach the back wall', high.y)
    led = rectangle_to_polyline(low, high, studio.LEFT_BACK_LINE) - studio.LED_WIDTH / 2
    print('LED CLEARANCE', round(led, 3))
    assert led >= LED_CLEARANCE, led
    frame_low, frame_high = bounds([ob for ob in built['scene'].objects if ob.name.startswith('certificate')])
    gap = frame_low.x - high.x if frame_low.x >= high.x else low.x - frame_high.x
    print('CERTIFICATE GAP', round(gap, 3))
    assert gap >= FRAME_CLEARANCE, gap
    camera = built['camera']
    for corner in [Vector((x, low.y, z)) for x in (low.x, high.x) for z in (low.z, high.z)]:
        view = world_to_camera_view(built['scene'], camera, corner)
        assert 0.0 < view.x < 1.0 and 0.0 < view.y < 1.0 and view.z > 0, ('panel corner leaves the main view', tuple(round(v, 3) for v in view))


for check in (check_github_wall_hangs_clear_of_the_led_line_and_the_certificate,):
    check()
    print('PASS', check.__name__)
