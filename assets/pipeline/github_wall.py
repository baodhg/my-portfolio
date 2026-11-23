from kit import Part

WIDTH = 1.09
HEIGHT = 0.40
BACKER = 0.01
WALL_GAP = 0.04
CORNER = 0.004
STANDOFF_INSET = 0.022
HALO_INSET = 0.05
LEFT = -2.36
LOW = 1.32


def build_github_wall(collection):
    mount = Part('github_wall')
    mount.rounded_box((0.0, BACKER / 2, HEIGHT / 2), (WIDTH, BACKER, HEIGHT), 'steel_painted_black', radius=CORNER, segments=3)
    for side in (-1, 1):
        for z in (STANDOFF_INSET, HEIGHT - STANDOFF_INSET):
            x = side * (WIDTH / 2 - STANDOFF_INSET)
            mount.tube([(x, -0.004, z), (x, BACKER + WALL_GAP, z)], 0.007, 'steel_brushed', sides=20)
            mount.tube([(x, -0.007, z), (x, -0.003, z)], 0.0095, 'steel_brushed', sides=24)
    back = BACKER + 0.0015
    mount.poly([
        (-WIDTH / 2 + HALO_INSET, back, HALO_INSET),
        (WIDTH / 2 - HALO_INSET, back, HALO_INSET),
        (WIDTH / 2 - HALO_INSET, back, HEIGHT - HALO_INSET),
        (-WIDTH / 2 + HALO_INSET, back, HEIGHT - HALO_INSET),
    ], 'wall_halo_cyan', outward=(0.0, 1.0, 0.0))
    return [mount.finish(collection)]
