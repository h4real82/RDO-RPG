"""Smoke-Test: deformiert der erzeugte Skin plausibel? (Restpose vs. Arm-Pose)

Usage:
  blender.exe --background --python scratch/verify-rig-pose.py -- <src.glb> <outdir>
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
print('VERIFY_BOUNDS h=%.3f cx=%.3f cy=%.3f' % (height, center_x, center_y))

# --- Gewichts-Diagnose -----------------------------------------------------
worst = 0.0
unnormalized = 0
for obj in meshes:
    for vertex in obj.data.vertices[:20000]:
        total = sum(group.weight for group in vertex.groups)
        if abs(total - 1.0) > 0.02:
            unnormalized += 1
        worst = max(worst, abs(total - 1.0))
print('VERIFY_WEIGHTS max_deviation=%.4f unnormalized=%d' % (worst, unnormalized))

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.film_transparent = True
scene.render.resolution_x = 360
scene.render.resolution_y = 460

cam_data = bpy.data.cameras.new('VERIFY')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = height * 1.15
cam = bpy.data.objects.new('VERIFY', cam_data)
scene.collection.objects.link(cam)
cam.location = (center_x, center_y - height * 3.0, min_z + height * 0.5)
cam.rotation_euler = Euler((math.radians(90), 0, 0), 'XYZ')
scene.camera = cam

sun = bpy.data.objects.new('SUN', bpy.data.lights.new('SUN', 'SUN'))
sun.data.energy = 4.0
sun.rotation_euler = Euler((math.radians(55), math.radians(10), math.radians(25)), 'XYZ')
scene.collection.objects.link(sun)


def render(path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('VERIFY_RENDER', path)


render(os.path.join(outdir, 'rest.png'))

posed = 0
for bone in armature.pose.bones:
    key = bone.name.lower().replace('_', '').replace('.', '')
    if key in ('upperarml', 'upperarmleft', 'leftupperarm'):
        bone.rotation_mode = 'XYZ'
        bone.rotation_euler = Euler((0.0, 0.0, math.radians(55)), 'XYZ')
        posed += 1
if posed == 0:
    for bone in armature.pose.bones:
        if 'arm' in bone.name.lower():
            bone.rotation_mode = 'XYZ'
            bone.rotation_euler = Euler((0.0, 0.0, math.radians(55)), 'XYZ')
            posed += 1
            break
print('VERIFY_POSED_BONES', posed)
bpy.context.view_layer.update()
render(os.path.join(outdir, 'posed.png'))
