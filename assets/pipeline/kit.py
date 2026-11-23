import math

import bmesh
import bpy
from mathutils import Vector

import materials

SHARP_EDGE_DEGREES = 40


def bounds(objects):
    corners = [ob.matrix_world @ Vector(c) for ob in objects for c in ob.bound_box]
    lo = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    hi = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    return lo, hi


def rounded_rect(cx, cy, hw, hh, radius, corner=8):
    points = []
    centers = [(hw - radius, hh - radius, 0), (-hw + radius, hh - radius, 90), (-hw + radius, -hh + radius, 180), (hw - radius, -hh + radius, 270)]
    for ox, oy, start in centers:
        for i in range(corner + 1):
            a = math.radians(start + 90 * i / corner)
            points.append((cx + ox + radius * math.cos(a), cy + oy + radius * math.sin(a)))
    return points


def table_slopes(table):
    xs = [x for x, _ in table]
    ys = [y for _, y in table]
    deltas = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(len(table) - 1)]
    slopes = [deltas[0]] + [0.0] * (len(table) - 2) + [deltas[-1]]
    for i in range(1, len(table) - 1):
        if deltas[i - 1] * deltas[i] > 0:
            left = xs[i] - xs[i - 1]
            right = xs[i + 1] - xs[i]
            w1 = 2 * right + left
            w2 = right + 2 * left
            slopes[i] = (w1 + w2) / (w1 / deltas[i - 1] + w2 / deltas[i])
    return slopes


def smooth_table(table, x):
    if x <= table[0][0]:
        return table[0][1]
    if x >= table[-1][0]:
        return table[-1][1]
    slopes = table_slopes(table)
    for i, ((x0, y0), (x1, y1)) in enumerate(zip(table, table[1:])):
        if x <= x1:
            h = x1 - x0
            t = (x - x0) / h
            h00 = (1 + 2 * t) * (1 - t) ** 2
            h10 = t * (1 - t) ** 2
            h01 = t * t * (3 - 2 * t)
            h11 = t * t * (t - 1)
            return h00 * y0 + h10 * h * slopes[i] + h01 * y1 + h11 * h * slopes[i + 1]
    return table[-1][1]


def smooth_path(points, steps=8):
    points = [Vector(p) for p in points]
    padded = [points[0]] + points + [points[-1]]
    path = []
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        for step in range(steps):
            t = step / steps
            path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    path.append(points[-1])
    return path


def weight_normals_by_face_area(ob):
    modifier = ob.modifiers.new('weighted_normal', 'WEIGHTED_NORMAL')
    modifier.mode = 'FACE_AREA'
    modifier.weight = 50
    modifier.keep_sharp = True
    depsgraph = bpy.context.evaluated_depsgraph_get()
    depsgraph.update()
    weighted = bpy.data.meshes.new_from_object(ob.evaluated_get(depsgraph), depsgraph=depsgraph)
    ob.modifiers.remove(modifier)
    plain = ob.data
    name = plain.name
    ob.data = weighted
    bpy.data.meshes.remove(plain)
    weighted.name = name


class Part:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.slot_layer = self.bm.faces.layers.int.new('slot')
        self.bm.faces.layers.int.new('pin')
        self.slot_layer = self.bm.faces.layers.int['slot']
        self.pin_layer = self.bm.faces.layers.int['pin']
        self.pins = []
        self.uv_layer = self.bm.loops.layers.uv.new('base')
        self.authored_uv = False
        self.slots = []

    def slot(self, material):
        if material not in self.slots:
            self.slots.append(material)
        return self.slots.index(material)

    def _tag(self, faces, material, smooth=True):
        index = self.slot(material)
        for face in faces:
            face[self.slot_layer] = index
            face.smooth = smooth

    def poly(self, points, material, outward=None, uv=None):
        face = self.bm.faces.new([self.bm.verts.new(p) for p in points])
        self._tag([face], material, smooth=False)
        if uv is not None:
            self.authored_uv = True
            for loop, coordinate in zip(face.loops, uv):
                loop[self.uv_layer].uv = coordinate
        if outward is not None:
            self.pins.append(Vector(outward))
            face[self.pin_layer] = len(self.pins)
            face.normal_update()
            if face.normal.dot(Vector(outward)) < 0:
                bmesh.ops.reverse_faces(self.bm, faces=[face])

    def text(self, body, matrix, size, material):
        curve = bpy.data.curves.new('legend', 'FONT')
        curve.body = body
        curve.size = size
        curve.align_x = 'CENTER'
        curve.align_y = 'CENTER'
        ob = bpy.data.objects.new('legend', curve)
        bpy.context.scene.collection.objects.link(ob)
        depsgraph = bpy.context.evaluated_depsgraph_get()
        depsgraph.update()
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(depsgraph), depsgraph=depsgraph)
        mark = self.mark()
        before = set(self.bm.faces)
        self.bm.from_mesh(mesh)
        self._tag([face for face in self.bm.faces if face not in before], material, smooth=False)
        self.transform_since(mark, matrix)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(curve)
        bpy.data.meshes.remove(mesh)

    def mark(self):
        return set(self.bm.verts)

    def deform_since(self, mark, move):
        for vert in self.bm.verts:
            if vert not in mark:
                vert.co = move(vert.co)

    def transform_since(self, mark, matrix):
        for vert in self.bm.verts:
            if vert not in mark:
                vert.co = matrix @ vert.co

    def beam(self, start, end, width, height, material, radius=0.004, up=(0.0, 0.0, 1.0)):
        start, end = Vector(start), Vector(end)
        axis = (end - start).normalized()
        side = axis.cross(Vector(up))
        if side.length < 1e-6:
            side = Vector((1.0, 0.0, 0.0))
        side.normalize()
        lift = side.cross(axis).normalized()
        section = rounded_rect(0, 0, width / 2, height / 2, radius, corner=4)
        rings = [[point + side * u + lift * v for u, v in section] for point in (start, end)]
        self.loft(rings, lambda r, c: material)

    def cage(self, verts, faces, face_materials, levels=0, creases=None, smooth=True):
        indices = [self.slot(material) for material in face_materials]
        mesh = bpy.data.meshes.new('cage')
        mesh.from_pydata([tuple(v) for v in verts], [], faces)
        for _ in range(max(indices) + 1):
            mesh.materials.append(None)
        for polygon, index in zip(mesh.polygons, indices):
            polygon.material_index = index
        mesh.update()
        result = mesh
        ob = None
        if levels > 0:
            ob = bpy.data.objects.new('cage', mesh)
            bpy.context.scene.collection.objects.link(ob)
            if creases:
                attribute = mesh.attributes.new('crease_edge', 'FLOAT', 'EDGE')
                lookup = {tuple(sorted(e.vertices)): e.index for e in mesh.edges}
                for pair, value in creases.items():
                    index = lookup.get(tuple(sorted(pair)))
                    if index is not None:
                        attribute.data[index].value = value
            modifier = ob.modifiers.new('sub', 'SUBSURF')
            modifier.levels = levels
            modifier.render_levels = levels
            depsgraph = bpy.context.evaluated_depsgraph_get()
            depsgraph.update()
            result = bpy.data.meshes.new_from_object(ob.evaluated_get(depsgraph), depsgraph=depsgraph)
        before = set(self.bm.faces)
        self.bm.from_mesh(result)
        for face in self.bm.faces:
            if face not in before:
                face[self.slot_layer] = face.material_index
                face.smooth = smooth
        if ob is not None:
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(result)
        bpy.data.meshes.remove(mesh)

    def loft(self, rings, material_of, levels=0, closed=True, cap=True, smooth=True):
        verts, faces, face_materials = [], [], []
        width = len(rings[0])
        for ring in rings:
            verts.extend(ring)
        columns = width if closed else width - 1
        for r in range(len(rings) - 1):
            for c in range(columns):
                n = (c + 1) % width
                faces.append([r * width + c, r * width + n, (r + 1) * width + n, (r + 1) * width + c])
                face_materials.append(material_of(r, c))
        if cap and closed:
            faces.append(list(reversed(range(width))))
            face_materials.append(material_of(0, 0))
            last = (len(rings) - 1) * width
            faces.append([last + c for c in range(width)])
            face_materials.append(material_of(len(rings) - 2, 0))
        self.cage(verts, faces, face_materials, levels=levels, smooth=smooth)

    def slab(self, cx, cy, hw, hh, radius, layers, corner=8):
        rings = []
        for z, inset, _ in layers:
            rings.append([Vector((x, y, z)) for x, y in rounded_rect(cx, cy, hw - inset, hh - inset, max(radius - inset, 0.0005), corner)])
        self.loft(rings, lambda r, c: layers[r][2])

    def slab_y(self, cx, cz, hw, hh, radius, layers, corner=8):
        rings = []
        for y, inset, _ in layers:
            points = rounded_rect(cx, cz, hw - inset, hh - inset, max(radius - inset, 0.0005), corner)
            rings.append([Vector((x, y, z)) for x, z in reversed(points)])
        self.loft(rings, lambda r, c: layers[r][2])

    def revolve(self, center, axis, profile, segments=48, cap=True):
        center = Vector(center)
        sign = -1 if axis == 'y' else 1

        def point(radius, along, i):
            a = sign * 2 * math.pi * i / segments
            c, s = radius * math.cos(a), radius * math.sin(a)
            if axis == 'z':
                return center + Vector((c, s, along))
            if axis == 'y':
                return center + Vector((c, along, s))
            return center + Vector((along, c, s))

        rings = [[point(radius, along, i) for i in range(segments)] for radius, along, _ in profile]
        self.loft(rings, lambda r, c: profile[r][2], cap=cap)

    def tube(self, points, radius, material, sides=16, closed=False):
        points = [Vector(p) for p in points]
        rings = []
        count = len(points)
        side = None
        for i, point in enumerate(points):
            if closed:
                tangent = points[(i + 1) % count] - points[i - 1]
            else:
                tangent = points[min(i + 1, count - 1)] - points[max(i - 1, 0)]
            tangent.normalize()
            if side is None:
                helper = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((1, 0, 0))
                side = tangent.cross(helper).normalized()
            else:
                side = (side - tangent * side.dot(tangent)).normalized()
            up = side.cross(tangent).normalized()
            rings.append([
                point + (side * math.cos(2 * math.pi * s / sides) + up * math.sin(2 * math.pi * s / sides)) * radius
                for s in range(sides)
            ])
        if closed:
            rings.append(rings[0])
        verts, faces = [], []
        for ring in rings:
            verts.extend(ring)
        for r in range(len(rings) - 1):
            for s in range(sides):
                n = (s + 1) % sides
                faces.append([r * sides + s, (r + 1) * sides + s, (r + 1) * sides + n, r * sides + n])
        if not closed:
            faces.append(list(range(sides)))
            last = (len(rings) - 1) * sides
            faces.append(list(reversed([last + s for s in range(sides)])))
        self.cage(verts, faces, [material] * len(faces))

    def rounded_box(self, center, size, material, radius=0.005, segments=4):
        before = set(self.bm.faces)
        geom = bmesh.ops.create_cube(self.bm, size=1.0)
        for v in geom['verts']:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        edges = list({e for v in geom['verts'] for e in v.link_edges})
        bmesh.ops.bevel(self.bm, geom=edges, offset=radius, segments=segments, affect='EDGES', profile=0.5)
        created = [f for f in self.bm.faces if f not in before]
        for v in {v for f in created for v in f.verts}:
            v.co += Vector(center)
        self._tag(created, material)

    def finish(self, collection, facing=None):
        for face in self.bm.faces:
            face.material_index = face[self.slot_layer]
        self.bm.faces.layers.int.remove(self.slot_layer)
        for layer in [layer for layer in self.bm.loops.layers.uv.values() if layer.name != 'base']:
            self.bm.loops.layers.uv.remove(layer)
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        face_islands_outward(self.bm)
        self.bm.normal_update()
        pin = self.bm.faces.layers.int['pin']
        strays = [face for face in self.bm.faces if face[pin] and face.normal.dot(self.pins[face[pin] - 1]) < 0]
        if strays:
            bmesh.ops.reverse_faces(self.bm, faces=strays)
        self.bm.faces.layers.int.remove(self.bm.faces.layers.int['pin'])
        if facing is not None:
            viewpoint = Vector(facing)
            away = [face for face in self.bm.faces if face.normal.dot(viewpoint - face.calc_center_median()) < 0]
            bmesh.ops.reverse_faces(self.bm, faces=away)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.set_sharp_from_angle(angle=math.radians(SHARP_EDGE_DEGREES))
        for name in self.slots:
            mesh.materials.append(materials.get(name))
        ob = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(ob)
        weight_normals_by_face_area(ob)
        ob.data['authored_uv'] = self.authored_uv
        return ob


def face_islands_outward(bm):
    bm.normal_update()
    seen = set()
    for seed in bm.faces:
        if seed in seen:
            continue
        island = [seed]
        seen.add(seed)
        for face in island:
            for edge in face.edges:
                for other in edge.link_faces:
                    if other not in seen:
                        seen.add(other)
                        island.append(other)
        area = sum(face.calc_area() for face in island)
        if area <= 0.0:
            continue
        centroid = sum((face.calc_center_median() * face.calc_area() for face in island), Vector()) / area
        outward = sum((face.calc_center_median() - centroid).dot(face.normal) * face.calc_area() for face in island)
        if outward < -1e-9 * area:
            bmesh.ops.reverse_faces(bm, faces=island)


def sample_part(collection):
    part = Part('sample_part')
    part.slab(0, 0, 0.2, 0.12, 0.03, [
        (0.0, 0.004, 'wood_walnut'),
        (0.004, 0.0, 'wood_walnut'),
        (0.026, 0.0, 'wood_walnut'),
        (0.03, 0.004, 'wood_walnut'),
    ])
    part.rounded_box((-0.09, 0.0, 0.08), (0.1, 0.1, 0.1), 'plastic_matte_white', radius=0.012, segments=6)
    part.revolve((0.07, 0.0, 0.03), 'z', [(0.0, 0.0, 'aluminium_silver'), (0.05, 0.0, 'aluminium_silver'), (0.05, 0.09, 'aluminium_silver'), (0.0, 0.09, 'aluminium_silver')])
    part.tube([(0.07, 0.0, 0.12), (0.07, 0.0, 0.2), (0.0, 0.0, 0.24)], 0.008, 'steel_painted_black')
    return [part.finish(collection)]
