import math

from mathutils import Matrix

from kit import Part, smooth_path

BOOKS = [
    {'size': (0.24, 0.17, 0.03), 'cover': 'cover_navy', 'turn': 0.0, 'shift': (0.0, 0.0), 'title': 'LIGHT & SHADOW', 'author': 'a field guide', 'ink': 'legend_white'},
    {'size': (0.215, 0.152, 0.024), 'cover': 'cover_rust', 'turn': math.radians(7), 'shift': (-0.004, 0.006), 'title': 'TYPOGRAPHY', 'author': 'notes and rules', 'ink': 'legend_white'},
    {'size': (0.19, 0.135, 0.018), 'cover': 'cover_sand', 'turn': math.radians(-5), 'shift': (0.006, -0.004), 'title': 'BUILT IN CODE', 'author': 'baodhg', 'ink': 'legend_dark'},
]
SPINE = Matrix(((0.0, 0.0, -1.0, 0.0), (-1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0)))
BOARD = 0.0022
MUG_RADIUS = 0.041
MUG_HEIGHT = 0.095
MUG_WALL = 0.0042
NOTEBOOK = (0.148, 0.21, 0.014)


def add_book(part, book, low):
    width, depth, height = book['size']
    mark = part.mark()
    for z in (BOARD / 2, height - BOARD / 2):
        part.rounded_box((0.0, 0.0, z), (width, depth, BOARD), book['cover'], radius=0.001, segments=2)
    part.rounded_box((-width / 2 + BOARD / 2, 0.0, height / 2), (BOARD, depth, height), book['cover'], radius=0.001, segments=2)
    part.rounded_box((0.002, 0.0, height / 2), (width - 0.008, depth - 0.008, height - 2 * BOARD), 'paper', radius=0.0008, segments=1)
    part.text(book['title'], Matrix.Translation((0.0, 0.012, height + 0.0002)), 0.013, book['ink'])
    part.text(book['author'], Matrix.Translation((0.0, -0.014, height + 0.0002)), 0.006, book['ink'])
    part.text(book['title'], Matrix.Translation((-width / 2 - 0.0002, 0.0, height / 2)) @ SPINE, min(0.011, height * 0.42), book['ink'])
    part.transform_since(mark, Matrix.Translation((book['shift'][0], book['shift'][1], low)) @ Matrix.Rotation(book['turn'], 4, 'Z'))


def build_books(collection):
    books = Part('books')
    low = 0.0
    for book in BOOKS:
        add_book(books, book, low)
        low += book['size'][2]
    return [books.finish(collection)]


def build_mug(collection):
    mug = Part('mug')
    inner = MUG_RADIUS - MUG_WALL
    mug.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, 'ceramic_white'),
        (MUG_RADIUS - 0.004, 0.0, 'ceramic_white'),
        (MUG_RADIUS, 0.004, 'ceramic_white'),
        (MUG_RADIUS, MUG_HEIGHT - 0.002, 'ceramic_white'),
        (MUG_RADIUS - MUG_WALL / 2, MUG_HEIGHT, 'ceramic_white'),
        (inner, MUG_HEIGHT - 0.002, 'ceramic_white'),
        (inner, MUG_HEIGHT - 0.018, 'coffee'),
        (0.001, MUG_HEIGHT - 0.018, 'coffee'),
    ], segments=64)
    handle = [
        (MUG_RADIUS - 0.003, 0.0, 0.074),
        (MUG_RADIUS + 0.018, 0.0, 0.077),
        (MUG_RADIUS + 0.03, 0.0, 0.058),
        (MUG_RADIUS + 0.027, 0.0, 0.034),
        (MUG_RADIUS + 0.012, 0.0, 0.021),
        (MUG_RADIUS - 0.003, 0.0, 0.024),
    ]
    mug.tube(smooth_path(handle, steps=6), 0.0058, 'ceramic_white', sides=14)
    return [mug.finish(collection)]


def build_notebook(collection):
    notebook = Part('notebook')
    width, depth, height = NOTEBOOK
    notebook.slab(0, 0, width / 2, depth / 2, 0.006, [
        (0.0, 0.001, 'leather_black'),
        (0.001, 0.0, 'leather_black'),
        (0.0024, 0.0, 'leather_black'),
    ], corner=6)
    notebook.rounded_box((0.0015, 0.0, height / 2), (width - 0.006, depth - 0.006, height - 0.0048), 'paper', radius=0.0008, segments=1)
    notebook.slab(0, 0, width / 2, depth / 2, 0.006, [
        (height - 0.0024, 0.0, 'leather_black'),
        (height - 0.001, 0.0, 'leather_black'),
        (height, 0.001, 'leather_black'),
    ], corner=6)
    notebook.rounded_box((-width / 2 + 0.0012, 0.0, height / 2), (0.0024, depth - 0.004, height), 'leather_black', radius=0.001, segments=2)
    notebook.rounded_box((width / 2 - 0.022, 0.0, height / 2), (0.007, depth + 0.0012, height + 0.0012), 'fabric_dark', radius=0.0005, segments=1)
    pen_z = height + 0.0052
    notebook.tube([(-0.035, -0.07, pen_z), (0.012, 0.052, pen_z)], 0.0052, 'aluminium_anodised', sides=20)
    notebook.tube([(0.012, 0.052, pen_z), (0.0165, 0.064, pen_z)], 0.0036, 'steel_brushed', sides=16)
    notebook.tube([(-0.035, -0.07, pen_z), (-0.0385, -0.079, pen_z)], 0.0054, 'plastic_matte_black', sides=20)
    return [notebook.finish(collection)]


def build_tumbler(collection):
    tumbler = Part('tumbler')
    tumbler.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, 'steel_brushed'),
        (0.031, 0.0, 'steel_brushed'),
        (0.034, 0.003, 'steel_brushed'),
        (0.0345, 0.012, 'tumbler_pink'),
        (0.036, 0.075, 'tumbler_pink'),
        (0.044, 0.095, 'tumbler_pink'),
        (0.046, 0.19, 'tumbler_pink'),
        (0.0455, 0.196, 'steel_brushed'),
        (0.044, 0.199, 'steel_brushed'),
        (0.001, 0.199, 'coffee'),
    ], segments=72)
    tumbler.revolve((0.0, 0.0, 0.196), 'z', [
        (0.001, 0.0, 'tumbler_lid'),
        (0.0475, 0.0, 'tumbler_lid'),
        (0.0485, 0.002, 'tumbler_lid'),
        (0.0485, 0.011, 'tumbler_lid'),
        (0.046, 0.015, 'tumbler_lid'),
        (0.03, 0.0165, 'tumbler_lid'),
        (0.001, 0.0165, 'tumbler_lid'),
    ], segments=72)
    tumbler.rounded_box((0.0, -0.028, 0.2135), (0.024, 0.014, 0.004), 'tumbler_pink', radius=0.0015, segments=2)
    tumbler.revolve((0.012, 0.014, 0.2125), 'z', [
        (0.001, 0.0, 'plastic_matte_black'),
        (0.0062, 0.0, 'plastic_matte_black'),
        (0.0062, 0.0012, 'plastic_matte_black'),
        (0.001, 0.0012, 'plastic_matte_black'),
    ], segments=20)
    straw = smooth_path([(0.012, 0.014, 0.05), (0.012, 0.014, 0.2), (0.013, 0.016, 0.262), (0.02, 0.03, 0.288), (0.03, 0.05, 0.3)], steps=6)
    tumbler.tube(straw, 0.0042, 'steel_brushed', sides=16)
    tumbler.tube(straw[-4:], 0.0052, 'tumbler_pink', sides=16)
    grip = [(0.044, 0.0, 0.165), (0.066, 0.0, 0.172), (0.082, 0.0, 0.155), (0.084, 0.0, 0.12), (0.076, 0.0, 0.09), (0.052, 0.0, 0.082), (0.04, 0.0, 0.09)]
    tumbler.tube(smooth_path(grip, steps=6), 0.0075, 'tumbler_pink', sides=16)
    return [tumbler.finish(collection)]
