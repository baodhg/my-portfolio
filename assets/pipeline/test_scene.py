import os
import sys
import tempfile

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import desk
import scene_setup

FLOOR_POINTS = [(0.22, 0.3), (0.78, 0.3)]
CORNER_POINTS = [(0.03, 0.96), (0.97, 0.96)]


def luminance_at(image, u, v, half=4):
    width, height = image.size
    pixels = image.pixels[:]
    cx, cy = int(u * (width - 1)), int(v * (height - 1))
    total, count = 0.0, 0
    for y in range(max(cy - half, 0), min(cy + half + 1, height)):
        for x in range(max(cx - half, 0), min(cx + half + 1, width)):
            i = (y * width + x) * 4
            total += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
            count += 1
    return total / count


def check_desk_matches_real_dimensions():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    built = desk.build_desk(bpy.context.scene.collection)
    bpy.context.view_layer.update()
    size = built[0].dimensions
    for axis, expected in enumerate((1.6, 0.75, 0.73)):
        assert abs(size[axis] - expected) < 0.001, (axis, size[axis])


def check_day_backdrop_is_bright_near_the_desk_and_falls_off():
    path = os.path.join(tempfile.mkdtemp(), 'day.png')
    scene_setup.render_scene('day', path, samples=24, scale=25)
    image = bpy.data.images.load(path)
    floor = [luminance_at(image, u, v) for u, v in FLOOR_POINTS]
    corners = [luminance_at(image, u, v) for u, v in CORNER_POINTS]
    print('FLOOR', [round(v, 3) for v in floor], 'CORNERS', [round(v, 3) for v in corners])
    for value in floor:
        assert 0.80 <= value <= 0.88, value
    assert max(corners) < min(floor) - 0.03, (corners, floor)


def check_night_backdrop_is_dark():
    path = os.path.join(tempfile.mkdtemp(), 'night.png')
    scene_setup.render_scene('night', path, samples=24, scale=25)
    image = bpy.data.images.load(path)
    floor = [luminance_at(image, u, v) for u, v in FLOOR_POINTS]
    print('NIGHT FLOOR', [round(v, 3) for v in floor])
    assert max(floor) < 0.2, floor


for check in (
    check_desk_matches_real_dimensions,
    check_day_backdrop_is_bright_near_the_desk_and_falls_off,
    check_night_backdrop_is_dark,
):
    check()
    print('PASS', check.__name__)
