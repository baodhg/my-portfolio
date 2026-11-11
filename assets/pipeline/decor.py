import math
import random

from mathutils import Vector

from kit import Part, smooth_table

RUG_WIDTH = 1.4
RUG_DEPTH = 1.0
RUG_THICKNESS = 0.008
LAMP_HEIGHT = 1.6
LAMP_BASE_RADIUS = 0.11
LAMP_BASE_HEIGHT = 0.02
PLANT_HEIGHT = 0.9
POT_HEIGHT = 0.27
POT_RADIUS = 0.15
LEAF_COUNT = 17
LEAF_WIDTH = [(0.0, 0.5), (0.12, 0.9), (0.4, 1.0), (0.7, 0.82), (0.9, 0.45), (1.0, 0.06)]
LEAF_SECTION = [(-1.0, 1.0), (-0.55, 0.42), (0.0, 0.0), (0.55, 0.42), (1.0, 1.0)]
LEAF_STEPS = 14


def build_rug(collection):
    rug = Part('rug')
    rug.slab(0, 0, RUG_WIDTH / 2, RUG_DEPTH / 2, 0.07, [
        (0.0, 0.004, 'felt_grey'),
        (0.002, 0.0, 'felt_grey'),
        (RUG_THICKNESS - 0.003, 0.0, 'fabric_grey'),
        (RUG_THICKNESS, 0.004, 'fabric_grey'),
    ], corner=14)
    return [rug.finish(collection)]


def build_floor_lamp(collection):
    lamp = Part('floor_lamp')
    lamp.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, 'steel_painted_black'),
        (LAMP_BASE_RADIUS - 0.004, 0.0, 'steel_painted_black'),
        (LAMP_BASE_RADIUS, 0.004, 'steel_painted_black'),
        (LAMP_BASE_RADIUS, LAMP_BASE_HEIGHT - 0.005, 'steel_painted_black'),
        (LAMP_BASE_RADIUS - 0.005, LAMP_BASE_HEIGHT, 'steel_painted_black'),
        (0.001, LAMP_BASE_HEIGHT, 'steel_painted_black'),
    ], segments=64)
    lamp.revolve((0.0, 0.0, LAMP_BASE_HEIGHT), 'z', [
        (0.001, 0.0, 'steel_painted_black'),
        (0.02, 0.0, 'steel_painted_black'),
        (0.017, 0.022, 'steel_painted_black'),
        (0.001, 0.022, 'steel_painted_black'),
    ], segments=32)
    post_low = LAMP_BASE_HEIGHT + 0.018
    post_height = LAMP_HEIGHT - post_low
    lamp.rounded_box((0.0, 0.004, post_low + post_height / 2), (0.024, 0.014, post_height), 'steel_painted_black', radius=0.004, segments=3)
    diffuser_low = post_low + 0.07
    diffuser_height = post_height - 0.09
    lamp.rounded_box((0.0, -0.005, diffuser_low + diffuser_height / 2), (0.018, 0.012, diffuser_height), 'lamp_diffuser', radius=0.0055, segments=5)
    lamp.rounded_box((0.0, 0.013, 0.32), (0.018, 0.006, 0.05), 'plastic_matte_black', radius=0.002, segments=2)
    return [lamp.finish(collection)]


def leaf_rings(base, angle, lean, length, width, twist, thickness=0.0022):
    outward = Vector((math.cos(angle), math.sin(angle), 0.0))
    across = Vector((-math.sin(angle), math.cos(angle), 0.0))
    rings = []
    for step in range(LEAF_STEPS + 1):
        t = step / LEAF_STEPS
        centre = base + Vector((0.0, 0.0, 1.0)) * (length * t) + outward * (lean * length * t * t)
        roll = twist * t
        side = across * math.cos(roll) + outward * math.sin(roll)
        front = outward * math.cos(roll) - across * math.sin(roll)
        half = width * smooth_table(LEAF_WIDTH, t) / 2
        cup = half * 0.34
        face = [centre + side * (half * u) + front * (cup * v) for u, v in LEAF_SECTION]
        back = [point - front * thickness for point in reversed(face)]
        rings.append(face + back)
    return rings


def build_snake_plant(collection):
    plant = Part('snake_plant')
    plant.revolve((0.0, 0.0, 0.0), 'z', [
        (0.001, 0.0, 'ceramic_white'),
        (POT_RADIUS * 0.72, 0.0, 'ceramic_white'),
        (POT_RADIUS * 0.76, 0.006, 'ceramic_white'),
        (POT_RADIUS * 0.94, POT_HEIGHT * 0.6, 'ceramic_white'),
        (POT_RADIUS, POT_HEIGHT - 0.006, 'ceramic_white'),
        (POT_RADIUS - 0.003, POT_HEIGHT, 'ceramic_white'),
        (POT_RADIUS - 0.012, POT_HEIGHT - 0.004, 'ceramic_white'),
        (POT_RADIUS - 0.014, POT_HEIGHT - 0.03, 'soil'),
        (0.001, POT_HEIGHT - 0.026, 'soil'),
    ], segments=64)
    rng = random.Random(7)
    tallest = PLANT_HEIGHT - (POT_HEIGHT - 0.03)
    for index in range(LEAF_COUNT):
        ring = index / LEAF_COUNT
        angle = index * 2.399963 + rng.uniform(-0.25, 0.25)
        spread = 0.012 + 0.085 * math.sqrt(ring)
        base = Vector((math.cos(angle) * spread, math.sin(angle) * spread, POT_HEIGHT - 0.03))
        length = tallest if index == 0 else tallest * (1.0 - 0.5 * ring) * rng.uniform(0.86, 1.0)
        lean = 0.0 if index == 0 else rng.uniform(0.04, 0.2) * (0.5 + ring)
        rings = leaf_rings(base, angle, lean, length, rng.uniform(0.055, 0.075), rng.uniform(-0.5, 0.5))
        edge = len(LEAF_SECTION) - 1
        plant.loft(rings, lambda r, c, edge=edge: 'leaf_edge' if c in (edge, 2 * edge + 1) else 'leaf_green', levels=1)
    return [plant.finish(collection)]
