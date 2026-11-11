import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_setup

MODE, OUTPUT = sys.argv[sys.argv.index('--') + 1:]
scene_setup.render_scene(
    MODE,
    OUTPUT,
    samples=int(os.environ.get('SCENE_SAMPLES', '256')),
    scale=int(os.environ.get('SCENE_SCALE', '100')),
)
