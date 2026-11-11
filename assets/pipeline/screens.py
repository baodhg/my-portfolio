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


GENERATORS = {'code_editor': code_editor}
