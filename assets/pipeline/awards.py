import math

import bpy
from mathutils import Matrix, Vector

import screens
from kit import Part

SHEET = (0.297, 0.21)
SHEET_COVER = 0.003
MAT_WIDTH = 0.028
RABBET = 0.004
MOULDING = 0.035
DEPTH_FRONT = 0.014
DEPTH_BACK = 0.012
LEAN = math.radians(9)
BEAD_RADIUS = 0.0021
BEAD_PITCH = 0.0075
BEAD_INSET = 0.0305
HINGE_HEIGHT = 0.2
LEG_LENGTH = 0.218
LEG_WIDTH = 0.05
RING_RADIUS = 0.0065
GOLD = 'frame_gold'
LAMP_REACH = 0.07
LAMP_RISE = 0.03
LAMP_SPAN = 0.24
LAMP_RADIUS = 0.009
LAMP_SKIRT = 0.007
PROFILE = [
    (0.0, DEPTH_BACK),
    (0.0, -0.003),
    (0.0025, -0.0095),
    (0.007, -0.0132),
    (0.0115, -DEPTH_FRONT),
    (0.0155, -0.0128),
    (0.0185, -0.0085),
    (0.022, -0.0066),
    (0.0262, -0.0072),
    (0.0282, -0.0096),
    (0.0328, -0.0096),
    (0.0345, -0.0072),
    (MOULDING, -0.003),
    (MOULDING, 0.004),
    (0.03, 0.004),
    (0.03, DEPTH_BACK),
    (0.0, DEPTH_BACK),
]
PAPER = '#cfc5a6'
INK = '#0c1020'
GILT = '#b8923a'
SEAL = '#a23a2e'
HEADLINE = '#8c1d14'
NAVY = '#2f4a7a'
MAROON = '#5e1a14'
WATERMARK = '#c6bb9a'
LOTUS = '#d9788f'
SHEET_PIXELS = (1980, 1400)
GLYPH_WIDTH = {'upper': 0.7, 'lower': 0.5, 'space': 0.28, 'other': 0.5}

screens.FONT_FILES.setdefault('serif', 'C:/Windows/Fonts/georgia.ttf')
screens.FONT_FILES.setdefault('serif_bold', 'C:/Windows/Fonts/georgiab.ttf')
screens.FONT_FILES.setdefault('script', 'C:/Windows/Fonts/segoesc.ttf')
screens.FONT_FILES.setdefault('viet_bold', 'C:/Windows/Fonts/timesbd.ttf')
screens.FONT_FILES.setdefault('viet_italic', 'C:/Windows/Fonts/timesi.ttf')


def text_width(body, size):
    total = 0.0
    for char in body:
        kind = 'space' if char == ' ' else 'upper' if char.isupper() else 'lower' if char.islower() else 'other'
        total += GLYPH_WIDTH[kind] * size
    return total


def centred(board, y, body, size, color, kind):
    board.text(board.width / 2 - text_width(body, size) / 2, y, body, size, color, kind)


def disc(board, x, y, radius, color):
    board.rect(x - radius, y - radius, 2 * radius, 2 * radius, color, radius=radius)


def rosette(board, x, y, radius):
    petals = 16
    for index in range(petals):
        angle = 2 * math.pi * index / petals
        disc(board, x + radius * math.cos(angle), y + radius * math.sin(angle), radius * 0.2, GILT)
    disc(board, x, y, radius, GILT)
    disc(board, x, y, radius * 0.84, SEAL)
    disc(board, x, y, radius * 0.6, GILT)
    disc(board, x, y, radius * 0.5, SEAL)
    disc(board, x, y, radius * 0.16, PAPER)


def certificate(name='print_certificate'):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    width, height = SHEET_PIXELS
    board = screens.Board(width, height, PAPER)
    board.rect(36, 36, width - 72, height - 72, GILT)
    board.rect(50, 50, width - 100, height - 100, PAPER)
    board.rect(64, 64, width - 128, height - 128, NAVY)
    board.rect(68, 68, width - 136, height - 136, PAPER)
    band = 30
    for row in (84, height - 84 - band):
        count = (width - 220) // 44
        for index in range(count):
            x = 110 + index * 44
            board.rect(x, row, 34, band, GILT if index % 2 == 0 else NAVY, radius=8)
            board.rect(x + 11, row + 9, 12, 12, PAPER, radius=6)
    for column in (84, width - 84 - band):
        count = (height - 300) // 44
        for index in range(count):
            y = 150 + index * 44
            board.rect(column, y, band, 34, NAVY if index % 2 == 0 else GILT, radius=8)
            board.rect(column + 9, y + 11, 12, 12, PAPER, radius=6)
    for x in (84, width - 84 - 50):
        for y in (84, height - 84 - 50):
            board.rect(x, y, 50, 50, SEAL, radius=10)
            board.rect(x + 13, y + 13, 24, 24, PAPER, radius=12)
    for ring, tone in enumerate((WATERMARK, PAPER, WATERMARK, PAPER, WATERMARK, PAPER)):
        disc(board, width / 2, 800, 330 - ring * 52, tone)
    rosette(board, width / 2, 206, 58)
    disc(board, width / 2, 206, 16, GILT)
    centred(board, 286, 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 40, MAROON, 'viet_bold')
    centred(board, 338, 'Độc lập - Tự do - Hạnh phúc', 38, MAROON, 'viet_bold')
    board.rect(width / 2 - 190, 386, 380, 3, MAROON)
    centred(board, 418, 'CHỦ TỊCH ỦY BAN NHÂN DÂN PHƯỜNG TĂNG NHƠN PHÚ', 50, MAROON, 'viet_bold')
    centred(board, 484, 'Tặng', 50, MAROON, 'viet_italic')
    centred(board, 530, 'GIẤY KHEN', 230, HEADLINE, 'viet_bold')
    centred(board, 790, 'Em Đỗ Hoàng Gia Bảo', 110, INK, 'viet_bold')
    centred(board, 925, 'Sinh viên Trường Đại học FPT', 46, INK, 'viet_italic')
    centred(board, 985, 'Đã tích cực hỗ trợ xây dựng Ứng dụng SOS Khu phố Tăng Nhơn Phú', 44, INK, 'viet_italic')
    board.text(1010, 1050, 'Tăng Nhơn Phú, ngày 06 tháng 01 năm 2026', 36, INK, 'viet_italic')
    board.text(1250, 1096, 'KT. CHỦ TỊCH', 38, MAROON, 'viet_bold')
    board.text(1236, 1138, 'PHÓ CHỦ TỊCH', 38, MAROON, 'viet_bold')
    board.text(150, 1172, 'Quyết định: 06/QĐ-UBND ngày 06/01/2026', 28, INK, 'viet_italic')
    for petal, shift in enumerate((-34, -17, 0, 17, 34)):
        board.rect(width / 2 + shift - 13, 1206 - (22 if petal == 2 else 10 if petal in (1, 3) else 0), 26, 52, LOTUS, radius=13)
    board.rect(width / 2 - 60, 1250, 120, 8, GILT, radius=4)
    return board.image(name)


screens.GENERATORS['certificate'] = certificate


def ring_at(half_w, half_h, centre_z, inset, y):
    w, h = half_w - inset, half_h - inset
    return [Vector((-w, y, centre_z - h)), Vector((w, y, centre_z - h)), Vector((w, y, centre_z + h)), Vector((-w, y, centre_z + h))]


def bead_centres(half_w, half_h, centre_z):
    w, h = half_w - BEAD_INSET, half_h - BEAD_INSET
    corners = [(-w, -h), (w, -h), (w, h), (-w, h)]
    centres = []
    for index, (x0, z0) in enumerate(corners):
        x1, z1 = corners[(index + 1) % 4]
        length = math.hypot(x1 - x0, z1 - z0)
        count = int(round(length / BEAD_PITCH))
        for step in range(count):
            share = step / count
            centres.append((x0 + (x1 - x0) * share, centre_z + z0 + (z1 - z0) * share))
    return centres


def add_picture_light(frame, top):
    head = Vector((0.0, -LAMP_REACH, top + LAMP_RISE))
    frame.rounded_box((0.0, 0.006, top + 0.006), (0.05, 0.008, 0.016), GOLD, radius=0.002, segments=2)
    frame.tube([Vector((0.0, 0.006, top + 0.008)), Vector((0.0, 0.004, top + LAMP_RISE * 0.8)), Vector((0.0, -LAMP_REACH * 0.45, top + LAMP_RISE + 0.012)), head + Vector((0.0, 0.0, LAMP_RADIUS * 0.6))], 0.003, GOLD, sides=10)
    frame.revolve((0.0, head.y, head.z), 'x', [
        (0.0005, -LAMP_SPAN / 2, GOLD),
        (LAMP_RADIUS, -LAMP_SPAN / 2, GOLD),
        (LAMP_RADIUS, LAMP_SPAN / 2, GOLD),
        (0.0005, LAMP_SPAN / 2, GOLD),
    ], segments=24)
    frame.rounded_box((0.0, head.y + 0.003, head.z - LAMP_RADIUS - 0.0004), (LAMP_SPAN - 0.02, 0.008, 0.0016), 'picture_lamp', radius=0.0005, segments=1)
    frame.rounded_box((0.0, head.y + 0.0085, head.z - LAMP_RADIUS - LAMP_SKIRT / 2 + 0.002), (LAMP_SPAN, 0.001, LAMP_SKIRT + 0.004), GOLD, radius=0.0003, segments=1)


def build_frame(collection, name, mounted):
    frame = Part(name)
    opening = (SHEET[0] - 2 * SHEET_COVER, SHEET[1] - 2 * SHEET_COVER)
    mat = (opening[0] + 2 * MAT_WIDTH, opening[1] + 2 * MAT_WIDTH)
    half_w = mat[0] / 2 - RABBET + MOULDING
    half_h = mat[1] / 2 - RABBET + MOULDING
    centre_z = half_h
    frame.loft([ring_at(half_w, half_h, centre_z, inset, y) for inset, y in PROFILE], lambda r, c: GOLD, cap=False)
    for x, z in bead_centres(half_w, half_h, centre_z):
        frame.revolve((x, -0.0094, z), 'y', [
            (BEAD_RADIUS, 0.0, GOLD),
            (BEAD_RADIUS * 0.8, -BEAD_RADIUS * 0.62, GOLD),
            (BEAD_RADIUS * 0.3, -BEAD_RADIUS, GOLD),
        ], segments=8)
    frame.loft([
        ring_at(mat[0] / 2, mat[1] / 2, centre_z, 0.0, 0.003),
        ring_at(mat[0] / 2, mat[1] / 2, centre_z, 0.0, 0.0),
        ring_at(opening[0] / 2, opening[1] / 2, centre_z, 0.0, 0.0),
        ring_at(opening[0] / 2, opening[1] / 2, centre_z, -0.0016, 0.0018),
    ], lambda r, c: 'mat_board', cap=False, smooth=False)
    sheet_y = 0.002
    frame.poly(
        [(-SHEET[0] / 2, sheet_y, centre_z - SHEET[1] / 2), (SHEET[0] / 2, sheet_y, centre_z - SHEET[1] / 2), (SHEET[0] / 2, sheet_y, centre_z + SHEET[1] / 2), (-SHEET[0] / 2, sheet_y, centre_z + SHEET[1] / 2)],
        'certificate_print',
        outward=(0, -1, 0),
        uv=[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
    )
    frame.rounded_box((0.0, 0.0075, centre_z), (mat[0] + 0.006, 0.007, mat[1] + 0.006), 'frame_backing', radius=0.001, segments=1)
    for side in (-1, 1):
        for z in (centre_z - half_h * 0.55, centre_z + half_h * 0.55):
            frame.rounded_box((side * (mat[0] / 2 - 0.004), DEPTH_BACK - 0.0002, z), (0.02, 0.0016, 0.008), 'steel_brushed', radius=0.0006, segments=1)
        centre = Vector((side * half_w * 0.55, 0.004, 2 * half_h + RING_RADIUS * 0.72))
        frame.rounded_box((centre.x, 0.004, 2 * half_h + 0.0008), (0.012, 0.007, 0.0026), GOLD, radius=0.0008, segments=1)
        circle = [centre + Vector((RING_RADIUS * math.cos(2 * math.pi * i / 20), 0.0, RING_RADIUS * math.sin(2 * math.pi * i / 20))) for i in range(20)]
        frame.tube(circle, 0.0011, GOLD, sides=8, closed=True)
    glass = Part(name + '_glass')
    glass.rounded_box((0.0, -0.0018, centre_z), (mat[0] - 0.002, 0.002, mat[1] - 0.002), 'glass_museum', radius=0.0004, segments=1)
    if mounted:
        add_picture_light(frame, 2 * half_h)
    if not mounted:
        hinge = Vector((0.0, DEPTH_BACK + 0.004, HINGE_HEIGHT))
        frame.rounded_box((0.0, DEPTH_BACK + 0.0012, HINGE_HEIGHT), (LEG_WIDTH + 0.016, 0.0024, 0.026), 'steel_brushed', radius=0.0008, segments=1)
        frame.tube([hinge - Vector((LEG_WIDTH / 2 + 0.004, 0.0, 0.0)), hinge + Vector((LEG_WIDTH / 2 + 0.004, 0.0, 0.0))], 0.003, 'steel_brushed', sides=10)
        lean = Matrix.Rotation(-LEAN, 4, 'X') @ Matrix.Translation((0.0, -DEPTH_BACK, 0.0))
        frame.transform_since(set(), lean)
        glass.transform_since(set(), lean)
        top = lean @ hinge
        reach = math.sqrt(LEG_LENGTH ** 2 - top.z ** 2)
        foot = Vector((0.0, top.y + reach, 0.0))
        axis = (foot - top).normalized()
        frame.beam(top, foot - axis * 0.004, LEG_WIDTH, 0.004, 'frame_backing', radius=0.0015, up=(0.0, 1.0, 0.0))
        frame.rounded_box((0.0, foot.y - 0.003, 0.002), (LEG_WIDTH, 0.012, 0.004), 'rubber_black', radius=0.0015, segments=2)
    pane = glass.finish(collection)
    pane.visible_shadow = False
    return [frame.finish(collection), pane]


def build_certificate_frame(collection):
    return build_frame(collection, 'certificate_frame', False)


def build_certificate_wall(collection):
    return build_frame(collection, 'certificate_wall', True)
