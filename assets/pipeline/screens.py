import os
import re
import shutil
import tempfile

import bpy
import numpy

from kit import rounded_rect
from materials import srgb

PIXEL = 0.001
FONT_FILES = {
    'mono': 'C:/Windows/Fonts/consola.ttf',
    'sans': 'C:/Windows/Fonts/segoeui.ttf',
    'bold': 'C:/Windows/Fonts/segoeuib.ttf',
}
BACKGROUND = '#0d1117'
PANEL = '#161b22'
BORDER = '#262c36'
MUTED = '#6e7681'
TEXT = '#c9d1d9'
WHITE = '#ffffff'
ACCENT = '#ff2d78'
GREEN = '#7ee787'
BLUE = '#79c0ff'
TRAFFIC = ['#ff5f57', '#febc2e', '#28c840']
TOKEN_COLORS = {'keyword': '#ff7b72', 'string': '#a5d6ff', 'comment': '#8b949e', 'number': '#79c0ff', 'call': '#d2a8ff', 'plain': TEXT}
KEYWORDS = {'import', 'from', 'const', 'export', 'async', 'function', 'await', 'for', 'of', 'return', 'new', 'void'}
TOKEN = re.compile(r"(?P<comment>//.*)|(?P<string>'[^']*')|(?P<number>\b\d+(?:\.\d+)?\b)|(?P<word>[A-Za-z_]\w*)")
SOURCE = [
    "import { createStage } from './scene/stage';",
    "import { mountModeToggle } from './ui/modeToggle';",
    '',
    "const canvas = document.querySelector('#stage');",
    "const toggle = document.querySelector('#mode-toggle');",
    '',
    '// baodhg: a desk, built in code and lit by physics',
    "const NEON = '#ff2d78';",
    "const LIGHTS = ['screens', 'neon', 'case'];",
    '',
    'export async function boot(): Promise<void> {',
    '  const stage = await createStage(canvas);',
    '  mountModeToggle(toggle, stage.mode, stage.setMode);',
    '  for (const name of LIGHTS) {',
    '    stage.dim(name, 0.35);',
    '  }',
    '  toggle.hidden = false;',
    '}',
    '',
    'boot().catch((error) => {',
    '  console.error(error);',
    '});',
]
FILES = ['src', '  main.ts', '  scene', '    framing.ts', '    lightmapMaterial.ts', '    manifest.ts', '    stage.ts', '    transition.ts', '  ui', '    modeToggle.ts', 'assets', '  catalog.json', '  pipeline', '    bake.py', '    displays.py', '    kit.py', '    materials.py', '    screens.py', '    studio.py', 'index.html', 'package.json']
BUILD_LOG = [
    ('$ npm run assets', GREEN),
    ('BAKED backdrop-day 0.8657', TEXT),
    ('BAKED furniture-day 0.8867', TEXT),
    ('BAKED backdrop-night 0.0106', TEXT),
    ('BAKED furniture-night 0.0086', TEXT),
    ('EXPORTED a0744b0542ce', BLUE),
    ('$ npm test', GREEN),
    ('pass 14   fail 0', TEXT),
]
HISTORY = [
    'light the screens with real interfaces',
    'give every material surface detail',
    'add the curved monitor and the laptop',
    'start the object library',
    'keep lightmap tiles two margins apart',
    'harden the scene export and viewer',
    'show the baked studio on the web',
    'bake day and night lightmaps',
    'build the endless studio backdrop',
]


def load_font(kind):
    path = FONT_FILES[kind]
    return bpy.data.fonts.load(path, check_existing=True) if os.path.exists(path) else None


class Board:
    def __init__(self, width, height, color):
        self.width = width
        self.height = height
        self.scene = bpy.data.scenes.new('screen')
        self.depth = 0.0
        self.rect(0, 0, width, height, color)

    def place(self, ob, color):
        ob.color = (*srgb(color), 1.0)
        self.depth += 0.0005
        ob.location.z = self.depth
        self.scene.collection.objects.link(ob)

    def rect(self, x, y, w, h, color, radius=0):
        if radius > 0:
            outline = rounded_rect(x + w / 2, y + h / 2, w / 2, h / 2, min(radius, w / 2, h / 2), corner=6)
        else:
            outline = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        mesh = bpy.data.meshes.new('panel')
        mesh.from_pydata([(px * PIXEL, -py * PIXEL, 0.0) for px, py in outline], [], [list(range(len(outline)))])
        self.place(bpy.data.objects.new('panel', mesh), color)

    def text(self, x, y, body, size, color, kind='sans'):
        curve = bpy.data.curves.new('label', 'FONT')
        curve.body = body
        curve.size = size * PIXEL
        curve.align_x = 'LEFT'
        curve.align_y = 'TOP'
        font = load_font(kind)
        if font is not None:
            curve.font = font
        ob = bpy.data.objects.new('label', curve)
        ob.location = (x * PIXEL, -y * PIXEL, 0.0)
        self.place(ob, color)

    def code(self, x, y, line, size):
        layers = {}
        for match in TOKEN.finditer(line):
            kind = match.lastgroup
            if kind == 'word':
                word = match.group()
                kind = 'keyword' if word in KEYWORDS else 'call' if line[match.end():match.end() + 1] == '(' else 'plain'
            layers.setdefault(kind, []).append(match.span())
        covered = [False] * len(line)
        for kind, spans in layers.items():
            if kind == 'plain':
                continue
            chars = [' '] * len(line)
            for start, end in spans:
                chars[start:end] = line[start:end]
                covered[start:end] = [True] * (end - start)
            self.text(x, y, ''.join(chars), size, TOKEN_COLORS[kind], 'mono')
        rest = ''.join(' ' if covered[index] else char for index, char in enumerate(line))
        if rest.strip():
            self.text(x, y, rest, size, TOKEN_COLORS['plain'], 'mono')

    def window_bar(self, title):
        self.rect(0, 0, self.width, 40, PANEL)
        for index, color in enumerate(TRAFFIC):
            self.rect(16 + index * 22, 13, 14, 14, color, radius=7)
        self.text(self.width / 2 - len(title) * 3.6, 11, title, 15, MUTED)

    def image(self, name):
        scene = self.scene
        data = bpy.data.cameras.new('screen_camera')
        data.type = 'ORTHO'
        data.ortho_scale = max(self.width, self.height) * PIXEL
        camera = bpy.data.objects.new('screen_camera', data)
        camera.location = (self.width * PIXEL / 2, -self.height * PIXEL / 2, 10.0)
        scene.collection.objects.link(camera)
        scene.camera = camera
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.display.shading.light = 'FLAT'
        scene.display.shading.color_type = 'OBJECT'
        scene.display.render_aa = '16'
        scene.view_settings.view_transform = 'Standard'
        scene.render.resolution_x = self.width
        scene.render.resolution_y = self.height
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        folder = tempfile.mkdtemp()
        scene.render.filepath = os.path.join(folder, name + '.png')
        bpy.ops.render.render(write_still=True, scene=scene.name)
        image = bpy.data.images.load(scene.render.filepath)
        image.name = name
        image.pack()
        shutil.rmtree(folder, ignore_errors=True)
        for ob in list(scene.collection.objects):
            data_block = ob.data
            bpy.data.objects.remove(ob)
            if isinstance(data_block, bpy.types.Mesh):
                bpy.data.meshes.remove(data_block)
            elif isinstance(data_block, bpy.types.Curve):
                bpy.data.curves.remove(data_block)
            else:
                bpy.data.cameras.remove(data_block)
        bpy.data.scenes.remove(scene)
        return image


def code_editor(name='screen_code_editor', width=1512, height=982):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    board = Board(width, height, BACKGROUND)
    board.window_bar('main.ts - my-portfolio')
    sidebar = 250
    board.rect(0, 40, sidebar, height - 40, PANEL)
    board.rect(sidebar, 40, 1, height - 40, BORDER)
    board.text(18, 54, 'EXPLORER', 12, MUTED)
    for row, entry in enumerate(FILES):
        y = 82 + row * 25
        active = entry.strip() == 'main.ts'
        if active:
            board.rect(0, y - 4, sidebar, 25, BORDER)
            board.rect(0, y - 4, 3, 25, ACCENT)
        board.text(18 + (len(entry) - len(entry.lstrip())) * 8, y, entry.strip(), 15, WHITE if active else TEXT if '.' not in entry else MUTED)
    board.rect(sidebar + 1, 40, width - sidebar, 36, PANEL)
    tab_x = sidebar + 1
    for index, tab in enumerate(('main.ts', 'stage.ts', 'kit.py')):
        span = 150
        if index == 0:
            board.rect(tab_x, 40, span, 36, BACKGROUND)
            board.rect(tab_x, 40, span, 2, ACCENT)
        board.text(tab_x + 18, 50, tab, 15, WHITE if index == 0 else MUTED)
        tab_x += span + 1
    terminal_top = height - 196
    for row, line in enumerate(SOURCE):
        y = 92 + row * 31
        board.text(sidebar + 22, y, '{:>2}'.format(row + 1), 22, '#484f58', 'mono')
        board.code(sidebar + 76, y, line, 22)
    board.rect(sidebar + 1, terminal_top, width - sidebar, 1, BORDER)
    board.rect(sidebar + 1, terminal_top + 1, width - sidebar, height - terminal_top - 27, '#0a0d12')
    board.text(sidebar + 24, terminal_top + 12, 'TERMINAL', 12, TEXT)
    board.rect(sidebar + 24, terminal_top + 30, 62, 2, ACCENT)
    for row, (line, color) in enumerate(BUILD_LOG[:5]):
        board.text(sidebar + 24, terminal_top + 42 + row * 25, line, 18, color, 'mono')
    board.rect(0, height - 26, width, 26, ACCENT)
    board.text(14, height - 22, 'main', 13, WHITE)
    board.text(width - 300, height - 22, 'Ln 12, Col 3    UTF-8    TypeScript', 13, WHITE)
    return board.image(name)


def dashboard(name='screen_dashboard', width=1720, height=720):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    board = Board(width, height, '#0b0c10')
    board.rect(0, 0, width, 46, PANEL)
    for index, color in enumerate(TRAFFIC):
        board.rect(18 + index * 22, 16, 14, 14, color, radius=7)
    board.rect(110, 8, 220, 38, '#0b0c10', radius=8)
    board.text(128, 17, 'baodhg', 15, TEXT)
    board.rect(width / 2 - 260, 11, 520, 24, BORDER, radius=12)
    board.text(width / 2 - 60, 15, 'localhost:5173', 14, MUTED)
    board.text(90, 96, 'baodhg', 96, WHITE, 'bold')
    board.text(94, 212, 'A workspace built in code,', 30, TEXT)
    board.text(94, 250, 'lit by physics.', 30, ACCENT)
    board.rect(94, 318, 150, 46, ACCENT, radius=23)
    board.text(132, 330, 'Projects', 18, WHITE, 'bold')
    board.rect(260, 318, 150, 46, BORDER, radius=23)
    board.text(302, 330, 'Contact', 18, TEXT)
    card_w, card_h, gap = 300, 214, 26
    tints = ['#1f2a44', '#2b1f3d', '#12303a', '#3a1f2a', '#2a2f1c', '#1c2a2f']
    marks = [BLUE, '#d2a8ff', GREEN, ACCENT, '#ffa657', BLUE]
    for index in range(6):
        x = 720 + (index % 3) * (card_w + gap)
        y = 90 + (index // 3) * (card_h + gap)
        board.rect(x, y, card_w, card_h, PANEL, radius=16)
        board.rect(x + 16, y + 16, card_w - 32, 112, tints[index], radius=10)
        board.rect(x + 36, y + 44, 96 + index * 14, 56, marks[index], radius=10)
        board.text(x + 16, y + 142, 'Project {:02d}'.format(index + 1), 19, WHITE, 'bold')
        board.text(x + 16, y + 172, 'Case study', 14, MUTED)
    board.rect(90, 440, 540, 216, PANEL, radius=16)
    board.text(112, 456, 'Commits this year', 16, TEXT)
    heights = [34, 58, 22, 80, 46, 96, 70, 30, 112, 64, 88, 40, 120, 76, 52, 100, 60, 132]
    for bar, value in enumerate(heights):
        board.rect(112 + bar * 28, 636 - value, 16, value, ACCENT if bar % 5 == 0 else BLUE, radius=4)
    board.rect(720, 590, 952, 66, PANEL, radius=16)
    chip_x = 742
    for chip in ('three.js', 'Blender', 'TypeScript', 'Vite', 'Cycles', 'GLSL', 'Python'):
        span = 34 + len(chip) * 9
        board.rect(chip_x, 610, span, 28, BORDER, radius=14)
        board.text(chip_x + 16, 616, chip, 14, TEXT)
        chip_x += span + 14
    return board.image(name)


def terminal(name='screen_terminal', width=720, height=1216):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    board = Board(width, height, '#0a0d12')
    board.window_bar('zsh - my-portfolio')
    y = 62
    blocks = [
        ('npm run gallery', ['SIZE 1.6 0.75 0.73 tris 3432', 'SIZE 0.4 0.5 0.56 tris 7000', 'SIZE 0.808 0.306 0.548 tris 4540', 'SIZE 0.3126 0.297 0.2226 tris 9456', 'RENDERED beauty']),
        ('npm run assets', [line for line, _ in BUILD_LOG[1:6]]),
        ('npm test', ['ok  modelling kit builds closed parts', 'ok  every catalogue item is real size', 'ok  preview bake exports the scene', 'ok  shader blends day and night', 'pass 14   fail 0']),
        ('npm run build', ['vite v8.3.8 building for production', 'transforming modules', 'dist/index.html           1.92 kB', 'dist/assets/index.js    612.40 kB', 'built in 227ms']),
        ('git status', ['On branch main', 'nothing to commit, working tree clean']),
        ('git push', ['To github.com:baodhg/my-portfolio.git', '   145385d..cf147c9  main -> main']),
    ]
    for command, output in blocks:
        board.text(24, y, '$', 17, GREEN, 'mono')
        board.text(46, y, command, 17, WHITE, 'mono')
        y += 28
        for line in output:
            board.text(46, y, line, 16, GREEN if line.startswith('ok') else BLUE if line.startswith(('EXPORTED', 'RENDERED')) else MUTED, 'mono')
            y += 24
        y += 16
    board.rect(0, height - 300, width, 1, BORDER)
    board.text(24, height - 284, 'git log --oneline', 15, TEXT, 'mono')
    lanes = [ACCENT, BLUE, GREEN]
    for row, title in enumerate(HISTORY):
        cy = height - 250 + row * 26
        for index, color in enumerate(lanes):
            board.rect(34 + index * 22, cy - 6, 3, 26, color)
        lane = (row * 2) % 3
        board.rect(28 + lane * 22, cy, 14, 14, lanes[lane], radius=7)
        board.text(110, cy - 2, title, 15, WHITE if row == 0 else MUTED, 'mono')
    return board.image(name)


def topographic(name='print_topographic', width=1800, height=800):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    ys, xs = numpy.mgrid[0:height, 0:width].astype(numpy.float32)
    u, v = xs / width, ys / height
    field = (
        numpy.sin(u * 5.1 + 0.6) * numpy.cos(v * 3.7 - 0.4)
        + 0.55 * numpy.sin(u * 11.3 - v * 6.9 + 1.7)
        + 0.35 * numpy.cos(u * 3.2 + v * 13.1)
        + 0.2 * numpy.sin((u - 0.4) * (v - 0.6) * 60.0)
    )
    band = numpy.abs((field * 5.5) % 1.0 - 0.5)
    slope = numpy.hypot(*numpy.gradient(field * 5.5)) + 1e-6
    line = numpy.clip(1.6 - band / slope, 0.0, 1.0)
    paper = numpy.array(srgb('#ecebe7'), dtype=numpy.float32)
    ink = numpy.array(srgb('#8d9096'), dtype=numpy.float32)
    pixels = numpy.ones((height, width, 4), dtype=numpy.float32)
    pixels[:, :, :3] = paper + (ink - paper) * line[:, :, None]
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.pixels.foreach_set(pixels.reshape(-1))
    image.pack()
    return image


GENERATORS = {'code_editor': code_editor, 'dashboard': dashboard, 'terminal': terminal, 'topographic': topographic}
