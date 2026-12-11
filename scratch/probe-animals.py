"""Sonde: Geometrie-Profile der Tiermodelle (Längsachse, Kopf-/Schwanz-Ende).

Usage:
  blender.exe --background --python scratch/probe-animals.py
"""
import os
import sys

import bpy
from mathutils import Vector

SOURCE_DIR = r"D:\Projects\RDO-RPG\data\runtime\Animals"
SLICES = 10


def profile(vertices, axis_index, start, end):
    span = (end - start) or 1.0
    buckets = [[0.0, 0.0, 0.0] for _ in range(SLICES)]
    for co in vertices:
        index = int((co[axis_index] - start) / span * SLICES)
        index = min(SLICES - 1, max(0, index))
        bucket = buckets[index]
        bucket[0] = max(bucket[0], co.z)
        bucket[1] += 1.0
        bucket[2] = max(bucket[2], abs(co.x if axis_index == 1 else co.y))
    return buckets


files = sorted(name for name in os.listdir(SOURCE_DIR) if name.lower().endswith(".glb"))
for name in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.gltf(filepath=os.path.join(SOURCE_DIR, name))
    except Exception as exc:
        print("PROBE_FAILED %s %s" % (name, exc))
        continue

    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    if not meshes:
        print("PROBE_NOMESH %s" % name)
        continue

    # Transforms backen, sonst sind bound_box-Werte je Objekt unterschiedlich skaliert.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    try:
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    except Exception:
        pass

    world = []
    for obj in meshes:
        matrix = obj.matrix_world
        for vertex in obj.data.vertices:
            world.append(matrix @ vertex.co)

    xs = [co.x for co in world]
    ys = [co.y for co in world]
    zs = [co.z for co in world]
    size_x, size_y, size_z = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
    armatures = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']

    print("\nPROBE %s verts=%d meshes=%d armatures=%d" % (name, len(world), len(meshes), len(armatures)))
    print("  size x=%.3f y=%.3f z=%.3f  (laengste horizontale Achse: %s)"
          % (size_x, size_y, size_z, 'Y' if size_y >= size_x else 'X'))

    axis = 1 if size_y >= size_x else 0
    start, end = (min(ys), max(ys)) if axis == 1 else (min(xs), max(xs))
    buckets = profile(world, axis, start, end)
    top = " ".join("%.2f" % bucket[0] for bucket in buckets)
    width = " ".join("%.2f" % bucket[2] for bucket in buckets)
    print("  %s maxZ je Slice: %s" % ('Y' if axis == 1 else 'X', top))
    print("  %s maxQuer je Slice: %s" % ('Y' if axis == 1 else 'X', width))
