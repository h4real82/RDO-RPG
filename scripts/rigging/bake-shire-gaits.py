"""Bake the fitted Rigify Shire, then split its sampled timeline into runtime clips."""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


FPS = 48
GAITS = {
    "Walk": (1.5, .72, .09, (0, .5, .25, .75)),
    "Trot": (2.1, .54, .16, (0, .5, .5, 0)),
    "Canter": (2.7, .49, .23, (0, .31, .48, .10)),
    "Gallop": (3.3, .41, .30, (0, .18, .49, .32)),
}
SOCKETS = {
    "mount_seat": ("DEF-spine.004", (0, .04, 1.4006)),
    "rein_left": ("DEF-jaw", (.115, -.80, 1.26)),
    "rein_right": ("DEF-jaw", (-.115, -.80, 1.26)),
}


def split_timeline(output, ranges, timeline_end):
    blob = output.read_bytes()
    size, = struct.unpack_from("<I", blob, 12)
    gltf = json.loads(blob[20:20 + size])
    binary = bytearray(blob[28 + size:])
    views = gltf["bufferViews"]
    accessors = gltf["accessors"]
    timeline, = gltf["animations"]
    source_samplers = timeline["samplers"]
    if any(accessors[sampler["input"]]["count"] != timeline_end + 1 for sampler in source_samplers):
        raise RuntimeError("The Blender timeline must contain every sampled frame")
    if not SOCKETS.keys() <= {node.get("name") for node in gltf["nodes"]}:
        raise RuntimeError("The Blender export lost a contact socket")
    gltf["animations"] = []
    for name, (start, end) in ranges.items():
        count = end - start + 1
        times = struct.pack(f"<{count}f", *(frame / FPS for frame in range(count)))
        time_view = len(views)
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(times)})
        binary.extend(times)
        time_accessor = len(accessors)
        accessors.append({"bufferView": time_view, "componentType": 5126, "count": count,
                          "type": "SCALAR", "min": [0], "max": [(count - 1) / FPS]})
        samplers = []
        for sampler in source_samplers:
            source = accessors[sampler["output"]]
            if source["componentType"] != 5126 or source["count"] != timeline_end + 1:
                raise RuntimeError("Expected sampled float animation output")
            components = {"VEC3": 3, "VEC4": 4}[source["type"]]
            view = views[source["bufferView"]]
            stride = view.get("byteStride", components * 4)
            output_accessor = len(accessors)
            accessors.append({"bufferView": source["bufferView"], "componentType": 5126, "count": count,
                              "type": source["type"], "byteOffset": source.get("byteOffset", 0) + start * stride})
            samplers.append({"input": time_accessor, "output": output_accessor, "interpolation": "LINEAR"})
        gltf["animations"].append({"name": name, "channels": timeline["channels"], "samplers": samplers})
    gltf["buffers"][0]["byteLength"] = len(binary)
    encoded = json.dumps(gltf, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    header = struct.pack("<4sIIII", b"glTF", 2, 28 + len(encoded) + len(binary), len(encoded), 0x4E4F534A)
    output.write_bytes(header + encoded + struct.pack("<II", len(binary), 0x004E4942) + binary)


def main():
    source, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
    if source.resolve() == output.resolve() or output.suffix.lower() != ".glb":
        raise ValueError("Use a separate .glb output path")
    bpy.ops.wm.open_mainfile(filepath=str(source), use_scripts=False)
    rig = bpy.data.objects["Shire - Rigify control rig"]
    mesh = bpy.data.objects["Shire - Rigify"]
    scene = bpy.context.scene
    scene.render.fps = FPS
    rig.animation_data_clear()

    feet = [rig.pose.bones[name] for name in ("forefoot_ik.L", "forefoot_ik.R", "hind_foot_ik.L", "hind_foot_ik.R")]
    bases = [control.bone.matrix_local.to_3x3().inverted() for control in feet]
    height = max(v.co.z for v in mesh.data.vertices) - min(v.co.z for v in mesh.data.vertices)
    scale = height / 2.05
    for control in feet:
        control.location = (0, 0, 0)
        control.keyframe_insert(data_path="location", frame=0, group=control.name)
    bpy.context.view_layer.update()

    # Preserve the measured four-foot cycles of the pilot, including their sample boundaries.
    ranges = {}
    start = 1
    for name, (stride, duty, clearance, offsets) in GAITS.items():
        for frame in range(FPS + 1):
            for control, basis, offset in zip(feet, bases, offsets):
                phase = (frame / FPS + offset) % 1
                swing = max(0, (phase - duty) / (1 - duty))
                advance = stride * (duty / 2 - phase + swing * swing * (3 - 2 * swing))
                lift = clearance * math.sin(math.pi * swing) ** 2
                control.location = basis @ Vector((0, -advance * scale, lift * scale))
                control.keyframe_insert(data_path="location", frame=start + frame, group=control.name)
        ranges[name] = (start, start + FPS)
        start += FPS + 1

    head, tail = (rig.pose.bones[name] for name in ("head", "tail.001"))
    head_base = head.bone.matrix_local.to_3x3().inverted()
    tail_base = tail.bone.matrix_local.to_3x3().inverted()
    for control in (head, tail):
        control.rotation_mode = "XYZ"
        control.rotation_euler = (0, 0, 0)
        for frame in (0, start - 1):
            control.keyframe_insert(data_path="rotation_euler", frame=frame, group=control.name)

    durations = {"Idle": FPS * 3, **dict.fromkeys(("Mount", "Dismount", "Paw", "Tail", "Waste"), FPS)}
    for name, frames in durations.items():
        for frame in range(frames + 1):
            phase = frame / frames
            pulse = math.sin(math.pi * phase) ** 2
            pitch, tail_yaw, tail_pitch = 0, 0, 0
            for control in feet:
                control.location = (0, 0, 0)
            if name == "Paw":
                lift = .14 * math.sin(phase * math.tau) ** 2 * pulse
                feet[0].location = bases[0] @ Vector((0, -.05 * pulse * scale, lift * scale))
            elif name == "Mount":
                pitch = .095 * pulse
            elif name == "Dismount":
                pitch = -.075 * pulse
            elif name == "Idle":
                pitch = .023 * math.sin(phase * math.tau)
                tail_yaw = .022 * math.sin(phase * math.tau)
            elif name == "Tail":
                tail_yaw = .55 * math.sin(phase * math.tau * 2) * pulse
            else:
                tail_pitch = .45 * pulse
            head.rotation_euler = head_base @ Vector((pitch, 0, 0))
            tail.rotation_euler = tail_base @ Vector((tail_pitch, 0, tail_yaw))
            for control in feet:
                control.keyframe_insert(data_path="location", frame=start + frame, group=control.name)
            for control in (head, tail):
                control.keyframe_insert(data_path="rotation_euler", frame=start + frame, group=control.name)
        ranges[name] = (start, start + frames)
        start += frames + 1

    scene.frame_start, scene.frame_end = 0, start - 1
    scene.frame_set(0)
    bpy.context.view_layer.update()
    sockets = []
    for name, (parent, position) in SOCKETS.items():
        socket = bpy.data.objects.new(name, None)
        scene.collection.objects.link(socket)
        socket.parent = rig
        socket.parent_type = "BONE"
        socket.parent_bone = parent
        socket.matrix_world = Matrix.Translation(Vector(position))
        sockets.append(socket)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in [rig, mesh, *sockets]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(output), use_selection=True, export_def_bones=True, export_force_sampling=True,
        export_animation_mode="ACTIVE_ACTIONS", export_optimize_animation_size=False,
        export_frame_range=True, export_negative_frame="SLIDE",
    )
    split_timeline(output, ranges, scene.frame_end)
    print(json.dumps({"clips": sorted(ranges), "sockets": sorted(SOCKETS), "blender": bpy.app.version_string}))


if __name__ == "__main__":
    main()
