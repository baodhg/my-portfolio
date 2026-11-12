import os
import shutil
import sys
import tempfile

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_setup

FLOOR_POINTS = [(0.14, 0.3), (0.94, 0.3)]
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


def render_and_measure(mode, points):
    folder = tempfile.mkdtemp()
    try:
        path = os.path.join(folder, mode + '.png')
        scene_setup.render_scene(mode, path, samples=24, scale=25)
        image = bpy.data.images.load(path)
        return [luminance_at(image, u, v) for u, v in points]
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def check_day_backdrop_is_bright_near_the_desk_and_falls_off():
    values = render_and_measure('day', FLOOR_POINTS + CORNER_POINTS)
    floor, corners = values[:2], values[2:]
    print('FLOOR', [round(v, 3) for v in floor], 'CORNERS', [round(v, 3) for v in corners])
    for value in floor:
        assert 0.80 <= value <= 0.88, value
    assert max(corners) < min(floor) - 0.03, (corners, floor)


def check_night_backdrop_is_dark():
    floor = render_and_measure('night', FLOOR_POINTS)
    print('NIGHT FLOOR', [round(v, 3) for v in floor])
    assert max(floor) < 0.4 and min(floor) < 0.2, floor


for check in (check_day_backdrop_is_bright_near_the_desk_and_falls_off, check_night_backdrop_is_dark):
    check()
    print('PASS', check.__name__)
