import random

import bpy
import numpy

from materials import srgb

BACKGROUND = '#0d1117'
PANEL = '#161b22'
BORDER = '#262c36'
MUTED = '#3d444d'
TEXT = '#c9d1d9'
SYNTAX = ['#ff7b72', '#79c0ff', '#d2a8ff', '#a5d6ff', '#7ee787', '#ffa657', '#c9d1d9', '#8b949e']
TRAFFIC = ['#ff5f57', '#febc2e', '#28c840']
ACCENT = '#ff2d78'


class Canvas:
    def __init__(self, width, height, color):
        self.width = width
        self.height = height
        self.pixels = numpy.empty((height, width, 4), dtype=numpy.float32)
        self.pixels[:, :] = (*srgb(color), 1.0)

    def rect(self, x, y, w, h, color, radius=0):
        x0, y0 = max(int(x), 0), max(int(y), 0)
        x1, y1 = min(int(x + w), self.width), min(int(y + h), self.height)
        if x1 <= x0 or y1 <= y0:
            return
        fill = numpy.array((*srgb(color), 1.0), dtype=numpy.float32)
        if radius <= 0:
            self.pixels[y0:y1, x0:x1] = fill
            return
        ys, xs = numpy.mgrid[y0:y1, x0:x1]
        dx = numpy.maximum(numpy.maximum(x0 + radius - xs, xs - (x1 - 1 - radius)), 0)
        dy = numpy.maximum(numpy.maximum(y0 + radius - ys, ys - (y1 - 1 - radius)), 0)
        inside = dx * dx + dy * dy <= radius * radius
        region = self.pixels[y0:y1, x0:x1]
        region[inside] = fill

    def image(self, name):
        image = bpy.data.images.new(name, self.width, self.height, alpha=False)
        image.pixels.foreach_set(numpy.ascontiguousarray(self.pixels[::-1]).reshape(-1))
        image.pack()
        return image


def code_line(canvas, rng, x, y, height, limit):
    cursor = x + rng.choice([0, 0, 1, 1, 2, 3]) * 28
    for _ in range(rng.randint(1, 6)):
        width = rng.randint(22, 150)
        if cursor + width > limit:
            break
        canvas.rect(cursor, y, width, height, rng.choice(SYNTAX), radius=height // 2)
        cursor += width + 12


def code_editor(name='screen_code_editor', width=1512, height=982):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    rng = random.Random(21)
    canvas = Canvas(width, height, BACKGROUND)
    canvas.rect(0, 0, width, 38, PANEL)
    for index, color in enumerate(TRAFFIC):
        canvas.rect(16 + index * 22, 12, 14, 14, color, radius=7)
    canvas.rect(width // 2 - 150, 10, 300, 18, BORDER, radius=9)
    sidebar = 250
    canvas.rect(0, 38, sidebar, height - 38, PANEL)
    canvas.rect(sidebar, 38, 1, height - 38, BORDER)
    canvas.rect(18, 58, 110, 10, MUTED, radius=5)
    for row in range(22):
        indent = rng.choice([0, 0, 18, 18, 36])
        tone = TEXT if row == 6 else MUTED
        if row == 6:
            canvas.rect(0, 84 + row * 26 - 6, sidebar, 24, BORDER)
            canvas.rect(0, 84 + row * 26 - 6, 3, 24, ACCENT)
        canvas.rect(20 + indent, 84 + row * 26, rng.randint(60, 170), 10, tone, radius=5)
    tab_y = 38
    canvas.rect(sidebar + 1, tab_y, width - sidebar, 34, PANEL)
    for index, span in enumerate((150, 130, 170)):
        x = sidebar + 1 + sum((150, 130, 170)[:index]) + index
        canvas.rect(x, tab_y, span, 34, BACKGROUND if index == 0 else PANEL)
        canvas.rect(x + 16, tab_y + 12, span - 50, 10, TEXT if index == 0 else MUTED, radius=5)
        if index == 0:
            canvas.rect(x, tab_y, span, 2, ACCENT)
    terminal_top = height - 250
    line_x = sidebar + 70
    minimap = width - 110
    for row in range((terminal_top - 96) // 24):
        y = 92 + row * 24
        canvas.rect(sidebar + 24, y, 22, 10, MUTED, radius=5)
        if rng.random() > 0.12:
            code_line(canvas, rng, line_x, y, 10, minimap - 30)
    canvas.rect(minimap, 72, 110, terminal_top - 72, PANEL)
    for row in range((terminal_top - 90) // 5):
        if rng.random() > 0.2:
            canvas.rect(minimap + 10 + rng.choice([0, 6, 12]), 80 + row * 5, rng.randint(12, 80), 2, rng.choice(SYNTAX))
    canvas.rect(sidebar + 1, terminal_top, width - sidebar, 1, BORDER)
    canvas.rect(sidebar + 1, terminal_top + 1, width - sidebar, height - terminal_top - 25, '#0a0d12')
    canvas.rect(sidebar + 24, terminal_top + 14, 80, 10, TEXT, radius=5)
    canvas.rect(sidebar + 24, terminal_top + 30, 80, 2, ACCENT)
    for row in range(7):
        y = terminal_top + 52 + row * 24
        canvas.rect(sidebar + 24, y, 14, 10, '#7ee787', radius=5)
        canvas.rect(sidebar + 48, y, rng.randint(120, 520), 10, TEXT if row % 3 else '#7ee787', radius=5)
    canvas.rect(0, height - 24, width, 24, ACCENT)
    canvas.rect(14, height - 17, 90, 10, '#ffffff', radius=5)
    canvas.rect(width - 220, height - 17, 200, 10, '#ffffff', radius=5)
    return canvas.image(name)


def dashboard(name='screen_dashboard', width=1720, height=720):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    rng = random.Random(8)
    canvas = Canvas(width, height, '#0b0c10')
    canvas.rect(0, 0, width, 44, PANEL)
    for index, color in enumerate(TRAFFIC):
        canvas.rect(18 + index * 22, 15, 14, 14, color, radius=7)
    canvas.rect(110, 8, 240, 36, '#0b0c10', radius=8)
    canvas.rect(126, 21, 150, 10, TEXT, radius=5)
    canvas.rect(width // 2 - 260, 11, 520, 22, BORDER, radius=11)
    canvas.rect(90, 110, 520, 46, '#ffffff', radius=10)
    canvas.rect(90, 172, 380, 46, ACCENT, radius=10)
    for row in range(3):
        canvas.rect(90, 252 + row * 24, rng.randint(360, 560), 10, MUTED, radius=5)
    canvas.rect(90, 350, 150, 44, ACCENT, radius=22)
    canvas.rect(256, 350, 150, 44, BORDER, radius=22)
    card_w, card_h, gap = 300, 210, 26
    for column in range(3):
        for row in range(2):
            x = 720 + column * (card_w + gap)
            y = 96 + row * (card_h + gap)
            canvas.rect(x, y, card_w, card_h, PANEL, radius=16)
            canvas.rect(x + 16, y + 16, card_w - 32, 110, rng.choice(['#1f2a44', '#2b1f3d', '#12303a', '#3a1f2a']), radius=10)
            canvas.rect(x + 34, y + 44, rng.randint(80, 180), 50, rng.choice(SYNTAX[:6]), radius=8)
            canvas.rect(x + 16, y + 144, rng.randint(120, 220), 12, TEXT, radius=6)
            canvas.rect(x + 16, y + 170, rng.randint(160, 260), 9, MUTED, radius=4)
    canvas.rect(90, 470, 540, 190, PANEL, radius=16)
    for bar in range(18):
        height_px = rng.randint(20, 140)
        canvas.rect(112 + bar * 28, 640 - height_px, 16, height_px, ACCENT if bar % 5 == 0 else '#79c0ff', radius=4)
    canvas.rect(720, 590, 952, 70, PANEL, radius=16)
    for chip in range(7):
        canvas.rect(744 + chip * 130, 612, 104, 26, BORDER, radius=13)
    return canvas.image(name)


def terminal(name='screen_terminal', width=720, height=1216):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    rng = random.Random(3)
    canvas = Canvas(width, height, '#0a0d12')
    canvas.rect(0, 0, width, 40, PANEL)
    for index, color in enumerate(TRAFFIC):
        canvas.rect(16 + index * 22, 13, 14, 14, color, radius=7)
    canvas.rect(width // 2 - 90, 15, 180, 10, MUTED, radius=5)
    y = 66
    while y < height - 300:
        canvas.rect(24, y, 14, 10, '#7ee787', radius=5)
        canvas.rect(48, y, rng.randint(90, 320), 10, TEXT, radius=5)
        y += 26
        for _ in range(rng.randint(1, 5)):
            canvas.rect(48, y, rng.randint(140, 560), 10, rng.choice([MUTED, MUTED, '#79c0ff', '#ffa657', '#7ee787']), radius=5)
            y += 22
        y += 10
    canvas.rect(0, height - 290, width, 1, BORDER)
    canvas.rect(24, height - 268, 120, 10, TEXT, radius=5)
    lanes = ['#ff2d78', '#79c0ff', '#7ee787']
    for row in range(9):
        cy = height - 236 + row * 24
        lane = rng.randrange(3)
        for index, color in enumerate(lanes):
            canvas.rect(34 + index * 22, cy - 6, 3, 24, color)
        canvas.rect(28 + lane * 22, cy, 14, 14, lanes[lane], radius=7)
        canvas.rect(110, cy + 2, rng.randint(160, 480), 10, TEXT if row == 0 else MUTED, radius=5)
    return canvas.image(name)


GENERATORS = {'code_editor': code_editor, 'dashboard': dashboard, 'terminal': terminal}
