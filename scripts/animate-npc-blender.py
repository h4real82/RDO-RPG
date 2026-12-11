"""
Bakes a looping idle animation for a rigged NPC and exports it as a clip.

Replaces the frozen-statue look: the model gets the role pose (arms down) plus a
seamless 4 s idle loop (breathing, weight shift, slow head turn). The clip is
exported inside the GLB, so the client can drive it with an AnimationMixer.

Usage:
  blender.exe --background --python scripts/animate-npc-blender.py -- <src.glb> <dst.glb> <pose> [frames]
"""
import sys
import math
import bpy
from mathutils import Euler, Quaternion, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, pose = argv[0], argv[1], argv[2]
frames = int(argv[3]) if len(argv) > 3 else 121
D = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

armatures = [o for o in bpy.data.objects if o.type == 'ARMATURE']
if not armatures:
    raise SystemExit('POSE_SKIPPED: no armature')
armature = armatures[0]
armature.data.pose_position = 'POSE'
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = frames
bpy.context.view_layer.update()


def find(*needles):
    return [b for b in armature.pose.bones if any(n in b.name.lower() for n in needles)]


def aim(bone, direction):
    """Points the bone's Y axis along `direction` (armature space)."""
    target = Vector(direction).normalized()
    current = (bone.matrix.to_3x3() @ Vector((0.0, 1.0, 0.0))).normalized()
    delta = current.rotation_difference(target)
    basis = bone.matrix.to_3x3()
    local = (basis.inverted() @ delta.to_matrix() @ basis).to_quaternion()
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = bone.rotation_quaternion @ local
    bpy.context.view_layer.update()


# --- role pose -------------------------------------------------------------
for bone in find('upperarm'):
    aim(bone, (0.0, 0.0, -1.0))
for bone in find('forearm', 'lowerarm'):
    aim(bone, (0.0, -0.75, -0.85) if pose == 'barkeeper' else (0.0, -0.15, -1.0))
print('POSED_BONES', len(find('upperarm')) + len(find('forearm', 'lowerarm')))

# Remember the posed rotations as the animation baseline.
base = {}
for bone in armature.pose.bones:
    bone.rotation_mode = 'QUATERNION'
    base[bone.name] = bone.rotation_quaternion.copy()


def key(bone_name, frame, x=0.0, y=0.0, z=0.0):
    bone = armature.pose.bones.get(bone_name)
    if not bone:
        return False
    delta = Euler((D(x), D(y), D(z)), 'XYZ').to_quaternion()
    bone.rotation_quaternion = base[bone_name] @ delta
    bone.keyframe_insert('rotation_quaternion', frame=frame)
    bone.rotation_quaternion = base[bone_name]
    return True


def pick(*needles):
    bones = find(*needles)
    return bones[0].name if bones else None


spine = pick('spine_02', 'spine02', 'spine_01', 'spine01')
chest = pick('spine_03', 'spine03', 'chest')
neck = pick('neck')
head = pick('head')
clavicle_l = pick('clavicle_l', 'l_clavicle')
clavicle_r = pick('clavicle_r', 'r_clavicle')
print('RIG', {'spine': spine, 'chest': chest, 'neck': neck, 'head': head})

# Loop keyframes: first and last frame identical so the clip cycles seamlessly.
keys = [1, 31, 61, 91, frames]
for index, frame in enumerate(keys):
    phase = index / (len(keys) - 1)          # 0 .. 1
    breath = math.sin(phase * 2 * math.pi)   # in and out once
    sway = math.sin(phase * 2 * math.pi)
    glance = math.sin(phase * 2 * math.pi)

    key(spine, frame, x=1.4 * breath, z=0.6 * sway)
    if chest:
        key(chest, frame, x=0.9 * breath)
    if neck:
        key(neck, frame, x=-0.5 * breath, y=3.0 * glance)
    if head:
        key(head, frame, x=-0.8 * breath, y=6.0 * glance, z=0.8 * sway)
    # Tiny shoulder lift keeps the silhouette alive without an arm swing.
    if clavicle_l:
        key(clavicle_l, frame, x=0.7 * breath)
    if clavicle_r:
        key(clavicle_r, frame, x=0.7 * breath)

# Keep the posed arms constant across the clip.
for bone in find('upperarm') + find('forearm', 'lowerarm'):
    for frame in (1, frames):
        bone.keyframe_insert('rotation_quaternion', frame=frame)

action = armature.animation_data.action
action.name = 'Idle'
action.use_fake_user = True
print('ACTION', action.name, 'frames', frames, 'fcurves', len(action.fcurves))

bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    use_selection=False,
    export_apply=False,
    export_animations=True,
    export_frame_range=True,
    export_yup=True,
)
print('EXPORTED', dst)
