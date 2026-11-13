import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake
import export

OUT_DIR = sys.argv[sys.argv.index('--') + 1]


def check_tiles_never_overlap():
    tiles = bake.pack_tiles({'a': 4.0, 'b': 1.0, 'c': 0.3, 'd': 0.02, 'e': 2.5})
    boxes = list(tiles.values())
    for i, (x0, y0, s0) in enumerate(boxes):
        assert x0 >= 0 and y0 >= 0 and x0 + s0 <= 1.0001 and y0 + s0 <= 1.0001
        for x1, y1, s1 in boxes[i + 1:]:
            assert x0 + s0 <= x1 or x1 + s1 <= x0 or y0 + s0 <= y1 or y1 + s1 <= y0


def check_tiles_stay_two_bake_margins_apart():
    areas = {'a': 4.0, 'b': 1.0, 'c': 0.3, 'd': 0.02, 'e': 2.5}
    for size in (128, 1024, 2048):
        clearance = 2 * bake.bake_margin(size) / size
        boxes = list(bake.pack_tiles(areas, gap=bake.tile_gap(size)).values())
        for i, (x0, y0, s0) in enumerate(boxes):
            for x1, y1, s1 in boxes[i + 1:]:
                apart = max(x1 - (x0 + s0), x0 - (x1 + s1), y1 - (y0 + s0), y0 - (y1 + s1))
                assert apart >= clearance - 1e-9, (size, apart, clearance)


SELF_LIT = ('devices',)


def check_preview_bake_is_lit_and_exported():
    result = export.build_assets(OUT_DIR, preview=True)
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        assert [layer.name for layer in ob.data.uv_layers] == [bake.BASE_UV, bake.LIGHTMAP_UV], ob.name
        for item in ob.data.uv_layers[bake.LIGHTMAP_UV].data:
            assert -0.0001 <= item.uv[0] <= 1.0001 and -0.0001 <= item.uv[1] <= 1.0001, (ob.name, tuple(item.uv))
    means = result['means']
    print('MEANS', {key: round(value, 4) for key, value in means.items()})
    for atlas in ('backdrop', 'furniture', 'room', 'devices', 'keyboard'):
        assert means[atlas + '-day'] > 0.01, means
        assert atlas in SELF_LIT or means[atlas + '-night'] < means[atlas + '-day'], means
        for mode in ('day', 'night'):
            assert os.path.exists(os.path.join(OUT_DIR, '{}-{}.exr'.format(atlas, mode))), (atlas, mode)
    assert means['backdrop-night'] < means['backdrop-day'] * 0.2, means
    for name in ('scene.glb', 'scene.json'):
        assert os.path.exists(os.path.join(OUT_DIR, name)), name


for check in (check_tiles_never_overlap, check_tiles_stay_two_bake_margins_apart, check_preview_bake_is_lit_and_exported):
    check()
    print('PASS', check.__name__)
