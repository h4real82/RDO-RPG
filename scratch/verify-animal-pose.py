"""Smoke-Test fuer die Tier-Rigs: deformieren die Bones plausibel? (Seitenansicht)

Usage:
  blender.exe --background --python scratch/verify-animal-pose.py -- <src.glb> <outdir>
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, outdir = argv[0], argv[1]
os.makedirs(outdir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

armatures = [o for o in bpy.data.objects if o.type == 'ARMATURE']
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if not armatures or not meshes:
    raise SystemExit('VERIFY_FAILED: no armature or mesh')
armature = armatures[0]

xs, ys, zs = [], [], []
for obj in meshes:
    for corner in obj.bound_box:
        world = obj.matrix_world @ Vector(corner)
        xs.append(world.x)
        ys.append(world.y)
        zs.append(world.z)
min_z, max_z = min(zs), max(zs)
height = max_z - min_z
center_x = (min(xs) + max(xs)) / 2.0
center_y = (min(ys) + max(ys)) / 2.0
length = max(ys) - min(ys)
print('VERIFY_BOUNDS h=%.3f len=%.3f cx=%.3f cy=%.3f' % (height, length, center_x, center_y))

worst = 0.0
unnormalized = 0
for obj in meshes:
    for vertex in obj.data.vertices[:20000]:
        total = sum(group.weight for group in vertex.groups)
        if abs(total - 1.0) > 0.02:
            unnormalized += 1
        worst = max(worst, abs(total - 1.0))
print('VERIFY_WEIGHTS max_deviation=%.4f unnormalized=%d' % (worst, unnormalized))

# Knochen-Enden pruefen: liegt der Kopf-Bone am Kopf (Seite mit dem hoechsten Punkt)?
for name in ('head', 'neck_01', 'tail_01', 'upperarm_l', 'thigh_l'):
    bone = armature.data.bones.get(name)
    if bone:
        head = armature.matrix_world @ bone.head_local
        tail = armature.matrix_world @ bone.tail_local
        print('VERIFY_BONE %-12s head=(%.3f, %.3f, %.3f) tail=(%.3f, %.3f, %.3f)'
              % (name, head.x, head.y, head.z, tail.x, tail.y, tail.z))

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.film_transparent = True
scene.render.resolution_x = 480
scene.render.resolution_y = 340

cam_data = bpy.data.cameras.new('VERIFY')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = max(length, height) * 1.25
cam = bpy.data.objects.new('VERIFY', cam_data)
scene.collection.objects.link(cam)

# Seitenansicht: Kamera senkrecht zur laengeren horizontalen Achse (Koerperachse).
size_x = max(xs) - min(xs)
size_y = max(ys) - min(ys)
if size_x >= size_y:
    cam.location = (center_x, center_y - max(size_x, size_y) * 3.0, min_z + height * 0.5)
    cam.rotation_euler = Euler((math.radians(90), 0.0, 0.0), 'XYZ')
else:
    cam.location = (center_x - max(size_x, size_y) * 3.0, center_y, min_z + height * 0.5)
    cam.rotation_euler = Euler((math.radians(90), 0.0, math.radians(-90)), 'XYZ')
scene.camera = cam

sun = bpy.data.objects.new('SUN', bpy.data.lights.new('SUN', 'SUN'))
sun.data.energy = 4.0
sun.rotation_euler = Euler((math.radians(55), math.radians(10), math.radians(-35)), 'XYZ')
scene.collection.objects.link(sun)


def render(path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('VERIFY_RENDER', path)


render(os.path.join(outdir, 'rest.png'))

posed = []
for name, rotation in (('neck_01', (0.0, 0.0, math.radians(35))),
                       ('upperarm_l', (math.radians(35), 0.0, 0.0)),
                       ('thigh_l', (math.radians(-30), 0.0, 0.0))):
    bone = armature.pose.bones.get(name)
    if bone is None:
        continue
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler = Euler(rotation, 'XYZ')
    posed.append(name)
print('VERIFY_POSED_BONES', posed)
bpy.context.view_layer.update()
render(os.path.join(outdir, 'posed.png'))
