"""
Lowers the arms of an un-rigged statue mesh (T-pose -> A-pose) without a skeleton.

The bank clerk model has no skin and auto-rigging produced broken deformation, so
the arms are bent geometrically: every vertex beyond the shoulder joint is rotated
around the shoulder pivot, with a short blend zone for a soft shoulder.

Usage:
  blender.exe --background --python scripts/bend-npc-arms-blender.py -- <src.glb> <dst.glb> [preview.png] [angle_deg]
"""
import sys
import math
import bpy
import bmesh
from mathutils import Euler, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
preview = argv[2] if len(argv) > 2 and argv[2] != '-' else ''
angle_deg = float(argv[3]) if len(argv) > 3 else 68.0
D = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('NO_MESH')

xs, ys, zs = [], [], []
for obj in meshes:
    for corner in obj.bound_box:
        world = obj.matrix_world @ Vector(corner)
        xs.append(world.x); ys.append(world.y); zs.append(world.z)
min_z, max_z = min(zs), max(zs)
h = max_z - min_z
center_x = (min(xs) + max(xs)) / 2

# Shoulder joint: a T-pose arm starts where the torso ends, roughly 10 % of the
# height away from the centre line, at about 82 % of the body height.
shoulder_x = center_x + 0.11 * h
pivot_z = min_z + 0.82 * h
blend = 0.05 * h
waist_z = min_z + 0.60 * h
print('BOUNDS h=%.3f minz=%.3f cx=%.3f shoulder=%.3f' % (h, min_z, center_x, shoulder_x))

rotated = 0
for obj in meshes:
    matrix = obj.matrix_world.copy()
    inverse = matrix.inverted()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for vert in bm.verts:
        world = matrix @ vert.co
        if world.z < waist_z:
            continue
        side = 1.0 if world.x >= center_x else -1.0
        distance = abs(world.x - center_x)
        if distance <= 0.11 * h - blend:
            continue
        t = min(1.0, (distance - (0.11 * h - blend)) / (2 * blend))
        if t <= 0.0:
            continue
        angle = -D(angle_deg) * t * side
        dx = world.x - center_x - side * 0.11 * h
        dz = world.z - pivot_z
        # Rotate around the forward axis: the arm swings down towards the hip.
        cos_a, sin_a = math.cos(angle), math.sin(angle)
        new_dx = dx * cos_a - dz * sin_a
        new_dz = dx * sin_a + dz * cos_a
        world.x = center_x + side * 0.11 * h + new_dx
        world.z = pivot_z + new_dz
        vert.co = inverse @ world
        rotated += 1
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
print('ROTATED_VERTS', rotated)


def render_preview(path):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.resolution_x = 320
    scene.render.resolution_y = 400
    scene.render.filepath = path
    cam_data = bpy.data.cameras.new('PREVIEW')
    cam_data.lens = 60
    cam = bpy.data.objects.new('PREVIEW', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (center_x - h * 0.55, min(ys) - h * 1.9, min_z + h * 0.62)
    cam.rotation_euler = Euler((D(87), 0, D(-16)), 'XYZ')
    scene.camera = cam
    sun = bpy.data.objects.new('SUN', bpy.data.lights.new('SUN', 'SUN'))
    sun.data.energy = 4.0
    sun.rotation_euler = Euler((D(50), D(12), D(30)), 'XYZ')
    scene.collection.objects.link(sun)
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', path)


if preview:
    render_preview(preview)

bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    use_selection=False,
    export_apply=False,
    export_animations=False,
    export_yup=True,
)
print('EXPORTED', dst)
