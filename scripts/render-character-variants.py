"""Headless Blender previews of the shipped variant GLBs."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def preview(job):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=job["glb"])
    scene = bpy.context.scene
    points = [obj.matrix_world @ Vector(vertex)
              for obj in scene.objects if obj.type == "MESH" for vertex in obj.bound_box]
    if not points:
        raise ValueError(f"No mesh in {job['glb']}")
    lo = Vector(tuple(min(point[axis] for point in points) for axis in range(3)))
    hi = Vector(tuple(max(point[axis] for point in points) for axis in range(3)))
    center = (lo + hi) / 2
    diameter = max(hi - lo)
    if not math.isfinite(diameter) or diameter < 1e-8:
        raise ValueError(f"Invalid mesh bounds in {job['glb']}")

    bpy.ops.object.camera_add(location=center + diameter * Vector((1.1, -3.2, 0.65)))
    camera = bpy.context.object
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = diameter * 1.24
    camera.data.clip_start = max(diameter * 0.001, 1e-6)
    camera.data.clip_end = max(diameter * 20, 1)
    scene.camera = camera

    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        surface = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        color = surface.inputs["Base Color"] if surface else None
        if color and color.is_linked and color.links[0].from_node.type == "TEX_IMAGE":
            material.node_tree.nodes.active = color.links[0].from_node

    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "TEXTURE"
    shading.background_type = "WORLD"
    shading.show_shadows = True
    shading.show_cavity = False
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = job["png"]
    bpy.ops.render.render(write_still=True)


for job in json.loads(Path(sys.argv[sys.argv.index("--") + 1]).read_text(encoding="utf-8")):
    preview(job)
