import math

import bpy
from mathutils import Matrix

import screens
from kit import Part, rounded_rect

WIDTH = 0.0776
LENGTH = 0.1607
THICKNESS = 0.00785
CORNER = 0.0122
GLASS_INSET = 0.0008
BEZEL = 0.0023
DISPLAY_CORNER = 0.0094
ISLAND = (0.0205, 0.0059)
ISLAND_TOP = 0.0018
PLATEAU = 0.0362
PLATEAU_MARGIN = 0.0034
PLATEAU_HEIGHT = 0.0012
LENS_RADIUS = 0.0079
LENS_HEIGHT = 0.0026
LENS_OFFSET = 0.0088
BUTTON_REACH = 0.00045
STEEL = 'phone_steel'
BACK = 'phone_back'
HOLE = 'plastic_matte_black'
SCREEN_PIXELS = (1290, 2796)
WALLPAPER = '#150b2b'
CARD = '#2b2145'
INK = '#ffffff'
SOFT = '#c9c2e0'
ORANGE = '#ff9f0a'
PINK = '#ff2d78'
GREEN = '#30d158'


def lock_screen(name='screen_phone', width=SCREEN_PIXELS[0], height=SCREEN_PIXELS[1]):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    board = screens.Board(width, height, WALLPAPER)
    glow = [('#241046', 1500, 900), ('#3a1560', 1820, 760), ('#6a1f7a', 2100, 640), ('#b02c7c', 2330, 520), ('#f0564e', 2520, 420), ('#ffa23a', 2680, 330)]
    for color, top, radius in glow:
        board.rect(-260, top, width + 520, height - top + radius, color, radius=radius)
    board.text(88, 52, '9:41', 44, INK, 'bold')
    for bar in range(4):
        board.rect(1010 + bar * 16, 84 - bar * 8, 11, 14 + bar * 8, INK, radius=3)
    board.text(1084, 54, '5G', 38, INK, 'bold')
    board.rect(1156, 58, 74, 36, SOFT, radius=11)
    board.rect(1160, 62, 52, 28, INK, radius=8)
    board.rect(1233, 69, 6, 14, SOFT, radius=3)
    board.rect(width / 2 - 360, 33, 720, 111, '#000000', radius=55.5)
    board.rect(width / 2 - 336, 51, 75, 75, PINK, radius=18)
    board.rect(width / 2 - 318, 69, 39, 39, '#ffd1e1', radius=19.5)
    levels = [26, 52, 38, 66, 44, 58, 30]
    for bar, level in enumerate(levels):
        board.rect(width / 2 + 212 + bar * 17, 88.5 - level / 2, 9, level, ORANGE, radius=4.5)
    board.text(width / 2 - 268, 214, 'Friday, 13 November', 62, INK, 'bold')
    board.text(width / 2 - 392, 330, '9:41', 380, INK, 'bold')
    for index, color in enumerate((GREEN, ORANGE, PINK)):
        x = 225 + index * 300
        board.rect(x, 760, 240, 240, CARD, radius=120)
        board.rect(x + 26, 786, 188, 188, color, radius=94)
        board.rect(x + 50, 810, 140, 140, CARD, radius=70)
    board.text(294, 850, '82%', 52, INK, 'bold')
    board.text(602, 850, '27°', 56, INK, 'bold')
    board.text(876, 852, '9.2k', 50, INK, 'bold')
    cards = [
        ('Claude Code', 'now', 'Tests pass: 38 of 38. Pushed to main.', '#d97757'),
        ('GitHub', '2m ago', 'baodhg/my-portfolio: feat: float the window', '#8b949e'),
        ('Calendar', '9:30', 'Portfolio review, bring the new scene', PINK),
    ]
    for index, (app, when, body, color) in enumerate(cards):
        y = 1560 + index * 250
        board.rect(60, y, width - 120, 218, CARD, radius=56)
        board.rect(96, y + 44, 96, 96, color, radius=24)
        board.text(226, y + 40, app, 46, INK, 'bold')
        board.text(width - 300, y + 46, when, 38, SOFT)
        board.text(226, y + 112, body, 40, SOFT)
    for x in (150, width - 150 - 150):
        board.rect(x, 2480, 150, 150, CARD, radius=75)
        board.rect(x + 50, 2530, 50, 50, INK, radius=14)
    board.rect(width / 2 - 210, 2742, 420, 15, INK, radius=7.5)
    return board.image(name)


screens.GENERATORS['phone'] = lock_screen


def circle(part, x, y, z, radius, material, facing):
    part.poly([(px, py, z) for px, py in rounded_rect(x, y, radius, radius, radius, corner=8)], material, outward=(0, 0, facing))


def plug(part, center, axis, radius, material, depth=0.0002, segments=20):
    part.revolve(center, axis, [(radius, -depth, material), (radius, depth, material)], segments=segments)


def add_body(part):
    half_w, half_l = WIDTH / 2, LENGTH / 2
    part.slab(0, 0, half_w - GLASS_INSET, half_l - GLASS_INSET, CORNER - GLASS_INSET, [
        (0.0, 0.0004, BACK),
        (0.0003, 0.0, BACK),
        (0.001, 0.0, BACK),
    ], corner=12)
    part.slab(0, 0, half_w, half_l, CORNER, [
        (0.0005, 0.0007, STEEL),
        (0.0011, 0.0, STEEL),
        (THICKNESS - 0.0011, 0.0, STEEL),
        (THICKNESS - 0.0005, 0.0007, STEEL),
    ], corner=12)
    part.slab(0, 0, half_w - GLASS_INSET, half_l - GLASS_INSET, CORNER - GLASS_INSET, [
        (THICKNESS - 0.001, 0.0, 'bezel_black'),
        (THICKNESS - 0.0003, 0.0, 'bezel_black'),
        (THICKNESS, 0.0004, 'bezel_black'),
    ], corner=12)


def add_display(part):
    half_w = WIDTH / 2 - GLASS_INSET - BEZEL
    half_l = LENGTH / 2 - GLASS_INSET - BEZEL
    z = THICKNESS + 0.00003
    outline = rounded_rect(0.0, 0.0, half_w, half_l, DISPLAY_CORNER, corner=10)
    part.poly(
        [(x, y, z) for x, y in outline],
        'screen_phone',
        outward=(0, 0, 1),
        uv=[((x + half_w) / (2 * half_w), (y + half_l) / (2 * half_l)) for x, y in outline],
    )
    island_y = half_l - ISLAND_TOP - ISLAND[1] / 2
    pill = rounded_rect(0.0, island_y, ISLAND[0] / 2, ISLAND[1] / 2, ISLAND[1] / 2, corner=10)
    part.poly([(x, y, z + 0.00003) for x, y in pill], 'screen_off', outward=(0, 0, 1))
    circle(part, 0.0066, island_y, z + 0.00006, 0.0021, 'lens_glass', 1)
    circle(part, 0.0066, island_y, z + 0.00008, 0.0011, 'lens_coating', 1)
    circle(part, 0.0061, island_y + 0.0005, z + 0.0001, 0.00028, 'flash_lens', 1)
    circle(part, -0.0068, island_y, z + 0.00006, 0.0009, 'lens_coating', 1)
    part.rounded_box((0.0, LENGTH / 2 - GLASS_INSET - 0.0007, THICKNESS + 0.00002), (0.013, 0.0007, 0.0002), HOLE, radius=0.00008, segments=1)


def add_buttons(part):
    half_w, half_l, middle = WIDTH / 2, LENGTH / 2, THICKNESS / 2
    part.rounded_box((half_w + BUTTON_REACH / 2, half_l - 0.0495, middle), (BUTTON_REACH + 0.0006, 0.0165, 0.0031), STEEL, radius=0.0003, segments=2)
    part.rounded_box((-half_w - BUTTON_REACH / 2, half_l - 0.0312, middle), (BUTTON_REACH + 0.0006, 0.0058, 0.0027), STEEL, radius=0.0003, segments=2)
    part.rounded_box((-half_w - 0.00002, half_l - 0.0312, middle + 0.0006), (0.0002, 0.0034, 0.0007), 'flash_orange', radius=0.00005, segments=1)
    for offset in (0.0452, 0.0584):
        part.rounded_box((-half_w - BUTTON_REACH / 2, half_l - offset, middle), (BUTTON_REACH + 0.0006, 0.0102, 0.0031), STEEL, radius=0.0003, segments=2)
    part.rounded_box((half_w + 0.00001, -half_l + 0.049, middle), (0.00012, 0.0162, 0.0029), 'phone_antenna', radius=0.00004, segments=1)
    band = THICKNESS - 0.0022
    for side in (-1, 1):
        for y in (half_l - 0.0148, -half_l + 0.0148):
            part.rounded_box((side * half_w, y, middle), (0.00016, 0.0013, band), 'phone_antenna', radius=0.00004, segments=1)
    part.rounded_box((0.0214, half_l, middle), (0.0013, 0.00016, band), 'phone_antenna', radius=0.00004, segments=1)
    for x in (-0.0214, 0.0214):
        part.rounded_box((x, -half_l, middle), (0.0013, 0.00016, band), 'phone_antenna', radius=0.00004, segments=1)


def add_bottom_edge(part):
    y, middle = -LENGTH / 2, THICKNESS / 2
    part.rounded_box((0.0, y, middle), (0.0086, 0.0005, 0.0019), HOLE, radius=0.0002, segments=3)
    for side in (-1, 1):
        plug(part, (side * 0.0068, y, middle), 'y', 0.00075, 'phone_antenna', depth=0.00014)
        plug(part, (side * 0.0068, y, middle), 'y', 0.00032, HOLE, depth=0.0002, segments=10)
    for hole in range(5):
        plug(part, (0.0116 + hole * 0.0024, y, middle), 'y', 0.00072, HOLE)
    for hole in range(4):
        plug(part, (-0.0116 - hole * 0.0024, y, middle), 'y', 0.00072, HOLE)


def add_camera(part):
    centre_x = WIDTH / 2 - PLATEAU_MARGIN - PLATEAU / 2
    centre_y = LENGTH / 2 - PLATEAU_MARGIN - PLATEAU / 2
    part.slab(centre_x, centre_y, PLATEAU / 2, PLATEAU / 2, 0.0104, [
        (-PLATEAU_HEIGHT, 0.0012, 'phone_plateau'),
        (-PLATEAU_HEIGHT + 0.0005, 0.0003, 'phone_plateau'),
        (-0.0002, 0.0, 'phone_plateau'),
        (0.0004, 0.0, 'phone_plateau'),
    ], corner=10)
    low = -PLATEAU_HEIGHT
    tip = low - LENS_HEIGHT
    for across, along in ((LENS_OFFSET, LENS_OFFSET), (LENS_OFFSET, -LENS_OFFSET), (-LENS_OFFSET, 0.0)):
        part.revolve((centre_x + across, centre_y + along, 0.0), 'z', [
            (LENS_RADIUS, low + 0.0003, STEEL),
            (LENS_RADIUS, tip + 0.0004, STEEL),
            (LENS_RADIUS - 0.0005, tip, STEEL),
            (LENS_RADIUS - 0.0013, tip, STEEL),
            (LENS_RADIUS - 0.0015, tip + 0.0004, 'plastic_gloss_black'),
            (0.0046, tip + 0.0007, 'plastic_gloss_black'),
            (0.0044, tip + 0.0006, 'lens_glass'),
            (0.0022, tip + 0.0006, 'lens_coating'),
            (0.0001, tip + 0.0006, 'lens_coating'),
        ], segments=48)
    plug(part, (centre_x - 0.0108, centre_y + 0.0114, low), 'z', 0.0027, 'flash_lens', depth=0.00025, segments=28)
    plug(part, (centre_x - 0.0108, centre_y + 0.0114, low - 0.0001), 'z', 0.0012, 'flash_orange', depth=0.0002, segments=20)
    plug(part, (centre_x - 0.0108, centre_y - 0.0114, low), 'z', 0.0025, 'lens_glass', depth=0.00025, segments=28)
    plug(part, (centre_x - 0.0006, centre_y, low), 'z', 0.0005, HOLE, depth=0.0002, segments=12)


def rest_on_surface(part):
    reach = LENGTH / 2 - PLATEAU_MARGIN - PLATEAU / 2 + LENGTH / 2
    tilt = Matrix.Rotation(math.atan((PLATEAU_HEIGHT + LENS_HEIGHT) / reach), 4, 'X')
    part.transform_since(set(), tilt)
    lowest = min(vert.co.z for vert in part.bm.verts)
    part.transform_since(set(), Matrix.Translation((0.0, 0.0, -lowest)))


def build_iphone(collection):
    phone = Part('iphone')
    add_body(phone)
    add_display(phone)
    add_buttons(phone)
    add_bottom_edge(phone)
    add_camera(phone)
    rest_on_surface(phone)
    return [phone.finish(collection)]
