import math

from mathutils import Matrix

from kit import Part

CABINET = (0.13, 0.155, 0.2)
SPACING = 0.34
TILT = math.radians(7)
STAND_HEIGHT = 0.03
SHELL = 'plastic_matte_white'


def ring(inner, outer, low, high, material):
    return [(inner, low, material), (outer, low, material), (outer, high, material), (inner, high, material), (inner, low, material)]


def add_speaker(part, x, powered):
    width, depth, height = CABINET
    front = -depth / 2
    mark = part.mark()
    part.rounded_box((0.0, 0.0, height / 2), CABINET, SHELL, radius=0.012, segments=5)
    part.rounded_box((0.0, front - 0.001, height / 2), (width - 0.014, 0.003, height - 0.014), SHELL, radius=0.008, segments=3)
    woofer = (0.0, front - 0.002, 0.075)
    part.revolve(woofer, 'y', ring(0.05, 0.054, -0.002, 0.002, 'steel_brushed'), segments=56, cap=False)
    part.revolve(woofer, 'y', [
        (0.05, -0.001, 'rubber_black'),
        (0.046, -0.006, 'rubber_black'),
        (0.04, -0.002, 'rubber_black'),
        (0.038, -0.0012, 'plastic_matte_black'),
        (0.016, -0.0012, 'plastic_matte_black'),
        (0.015, -0.003, 'plastic_gloss_black'),
        (0.008, -0.006, 'plastic_gloss_black'),
        (0.0005, -0.007, 'plastic_gloss_black'),
        (0.0005, 0.004, 'plastic_matte_black'),
        (0.05, 0.004, 'plastic_matte_black'),
        (0.05, -0.001, 'rubber_black'),
    ], segments=56, cap=False)
    tweeter = (0.0, front - 0.002, 0.155)
    part.revolve(tweeter, 'y', ring(0.02, 0.023, -0.0015, 0.002, 'steel_brushed'), segments=40, cap=False)
    part.revolve(tweeter, 'y', [
        (0.02, -0.001, 'plastic_matte_black'),
        (0.013, -0.0012, 'plastic_matte_black'),
        (0.012, -0.002, 'aluminium_silver'),
        (0.007, -0.005, 'aluminium_silver'),
        (0.0005, -0.006, 'aluminium_silver'),
        (0.0005, 0.004, 'plastic_matte_black'),
        (0.02, 0.004, 'plastic_matte_black'),
        (0.02, -0.001, 'plastic_matte_black'),
    ], segments=40, cap=False)
    part.rounded_box((0.0, front - 0.003, 0.018), (0.06, 0.002, 0.008), 'plastic_matte_black', radius=0.0008, segments=2)
    part.rounded_box((width / 2 - 0.016, front - 0.003, 0.018), (0.004, 0.0015, 0.004), 'led_cyan', radius=0.0008, segments=2)
    if powered:
        part.revolve((-width / 2 + 0.02, front - 0.002, 0.018), 'y', [
            (0.0005, -0.011, 'aluminium_silver'),
            (0.008, -0.011, 'aluminium_silver'),
            (0.009, -0.009, 'aluminium_silver'),
            (0.009, 0.0, 'aluminium_silver'),
            (0.0005, 0.0, 'aluminium_silver'),
        ], segments=32)
    part.revolve((0.0, depth / 2, 0.14), 'y', [
        (0.0005, 0.001, 'plastic_matte_black'),
        (0.022, 0.001, 'plastic_matte_black'),
        (0.022, -0.004, 'plastic_matte_black'),
        (0.0005, -0.004, 'plastic_matte_black'),
    ], segments=32)
    lift = STAND_HEIGHT + math.sin(TILT) * depth / 2
    part.transform_since(mark, Matrix.Translation((x, 0.0, lift)) @ Matrix.Rotation(TILT, 4, 'X'))
    part.slab(x, 0.0, width / 2 - 0.012, depth / 2 - 0.01, 0.012, [
        (0.0, 0.003, 'plastic_matte_black'),
        (0.003, 0.0, 'plastic_matte_black'),
        (0.008, 0.0, 'plastic_matte_black'),
    ], corner=6)
    part.rounded_box((x, 0.012, 0.022), (0.05, 0.06, 0.03), 'plastic_matte_black', radius=0.006, segments=3)
    part.rounded_box((x, -depth / 2 + 0.03, 0.02), (width - 0.04, 0.014, 0.026), 'rubber_black', radius=0.005, segments=3)


def build_speakers(collection, spacing=SPACING):
    speakers = Part('speakers')
    add_speaker(speakers, -spacing / 2, True)
    add_speaker(speakers, spacing / 2, False)
    return [speakers.finish(collection)]
