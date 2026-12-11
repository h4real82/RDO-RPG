"""Render Smithfield's drink cutaways from the local cowboy, bar and drink GLBs.

Run from the repository root with Blender 3.2+ and ffmpeg on PATH:
  blender.exe -b --python-exit-code 1 --python scripts/render-saloon-drinks.py -- bottle_luebzer
  blender.exe -b --python-exit-code 1 --python scripts/render-saloon-drinks.py -- --missing
  blender.exe -b --python-exit-code 1 --python scripts/render-saloon-drinks.py -- bottle_luebzer --stills 1 13 40 75

The animations and cutaway staging are authored for gameplay. Source GLBs are
read-only. The optional --blend flag keeps an editable packed scene per drink.
"""

import argparse
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
from mathutils import Matrix, Quaternion, Vector


ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / 'data/runtime'
INTERIORS = RUNTIME / 'valentine/verified-scene/interiors'
SALOON = INTERIORS / 'smithfields-saloon'
DRINKS = RUNTIME / 'tripo/drinks'
OUTPUT = SALOON / 'drink-cinematics'
FPS = 24
FRAMES = 88
BAR_TOP = 0.938 * 1.10
UP = Vector((0, 0, 1))
RIGHT = Vector((1, 0, 0))

# Bottle model stem -> (held model stem, visible height in metres, local lip
# reference, grip height). None means the cowboy drinks directly from the bottle.
TUMBLER = ('glass_whiskey_tumbler', 0.105, (0, 0.033, 0.100), 0.052)
SHOT = ('glass_shot_kurze', 0.082, (0, 0.030, 0.078), 0.040)
DRINK = {
    'bottle_luebzer': (None, 0.268, (0, 0, 0.266), 0.160),
    'bottle_wikueler': (None, 0.268, (0, 0, 0.266), 0.160),
    'bottle_heineken': (None, 0.268, (0, 0, 0.266), 0.160),
    'bottle_paulaner': (None, 0.279, (0, 0, 0.277), 0.167),
    'bottle_jack_daniels': TUMBLER,
    'bottle_jim_beam': TUMBLER,
    'bottle_absinth': ('glass_absinth_flame', 0.182, (0, 0.038, 0.121), 0.075),
    'bottle_jaegermeister': SHOT,
    'bottle_mezcal': SHOT,
    'bottle_schnaps': SHOT,
    'canister_bleach': SHOT,
}


def empty(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.rotation_mode = 'QUATERNION'
    return obj


def imported(path):
    if not path.is_file():
        raise FileNotFoundError(path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects = set(bpy.data.objects) - before
    pivot = empty(path.stem)
    for obj in objects:
        obj.animation_data_clear()
        if obj.parent not in objects:
            obj.parent = pivot
    bpy.context.view_layer.update()
    return pivot, objects


def bounds(objects):
    points = [obj.matrix_world @ Vector(corner) for obj in objects
              if obj.type == 'MESH' for corner in obj.bound_box]
    return tuple(Vector(f(v[i] for v in points) for i in range(3)) for f in (min, max))


def placed_prop(stem, height):
    asset, objects = imported(DRINKS / (stem + '.glb'))
    low, high = bounds(objects)
    scale = height / (high.z - low.z)
    asset.scale = (scale,) * 3
    asset.location = Vector((-(high.x + low.x) * scale / 2,
                             -(high.y + low.y) * scale / 2, -low.z * scale))
    anchor = empty(stem + ' anchor')
    asset.parent = anchor
    return anchor, objects


def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def area(name, location, target, energy, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    look_at(obj, target)


def stage(scene, camera_scale):
    counter, counter_objects = imported(SALOON / 'bar-v3.glb')
    # The source also has a tall service-side hutch. Keep the counter in this
    # cutaway so the hutch cannot occlude the action from the drinking camera.
    import bmesh

    for obj in counter_objects:
        if obj.type != 'MESH':
            continue
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(
            (obj.matrix_world @ v.co).z > 0.945 for v in f.verts)], context='FACES')
        bm.to_mesh(obj.data)
        bm.free()
    counter.rotation_quaternion = Quaternion(UP, math.pi / 2)
    counter.scale.z = 1.10
    counter.location = (0, -1.57, 0)

    boards = bpy.data.materials.new('Smithfield wood planks')
    boards.use_nodes = True
    nodes = boards.node_tree.nodes
    links = boards.node_tree.links
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(INTERIORS / 'authored-reference/textures/val_sal2_woodplank03_ab.png'))
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = 0.82
    tint = nodes.new('ShaderNodeMixRGB')
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1.0
    tint.inputs[2].default_value = (0.23, 0.145, 0.105, 1)
    links.new(tex.outputs['Color'], tint.inputs[1])
    links.new(tint.outputs[0], shader.inputs['Base Color'])

    countertop = boards.copy()
    countertop.name = 'Countertop wood finish'
    top_nodes = countertop.node_tree.nodes
    top_links = countertop.node_tree.links
    top_nodes.get('Principled BSDF').inputs['Roughness'].default_value = 0.48
    top_nodes.get('Mix').inputs[2].default_value = (0.40, 0.30, 0.23, 1)
    coords = top_nodes.new('ShaderNodeTexCoord')
    coords.object = counter
    mapping = top_nodes.new('ShaderNodeVectorMath')
    mapping.operation = 'MULTIPLY'
    mapping.inputs[1].default_value = (2.25, 0.48, 1)
    top_links.new(coords.outputs['Object'], mapping.inputs[0])
    top_links.new(mapping.outputs[0], top_nodes.get('Image Texture').inputs['Vector'])
    for obj in counter_objects:
        if obj.type != 'MESH':
            continue
        material_index = len(obj.data.materials)
        obj.data.materials.append(countertop)
        for face in obj.data.polygons:
            if 0.931 < (obj.matrix_world @ face.center).z < 0.943:
                face.material_index = material_index

    def panel(name, loc, rot, scale, repeat):
        bpy.ops.mesh.primitive_plane_add(size=2, location=loc, rotation=rot)
        obj = bpy.context.object
        obj.name = name
        obj.scale = scale
        for entry in obj.data.uv_layers.active.data:
            entry.uv.x *= repeat[0]
            entry.uv.y *= repeat[1]
        obj.data.materials.append(boards)

    panel('Saloon floor', (0, -1, 0), (0, 0, 0), (6, 6, 1), (6, 6))
    panel('Saloon plank wall', (0, 1.65, 1.65), (math.pi / 2, 0, 0), (6, 1.65, 1), (4, 2))
    panel('Saloon side wall', (2.55, -1.5, 1.65), (math.pi / 2, 0, -math.pi / 2), (4, 1.65, 1), (3, 2))
    area('Warm window key', (-2.5, -1.55, 3.5), (0, -0.13, 1.45), 365, 2.2, (1.0, 0.82, 0.64))
    area('Cool bounce', (1.5, -1.6, 2.0), (0, -0.2, 1.28), 155, 2.0, (0.63, 0.76, 1.0))
    area('Late sunlight edge', (1.0, 0.8, 2.8), (-0.2, 0, 1.43), 290, 1.6, (1.0, 0.52, 0.23))
    area('Counter highlight', (-0.75, -1.1, 2.1), (-0.25, -0.6, 1.2), 37, 0.7, (1, 0.81, 0.59))
    scene.world = bpy.data.worlds.new('Saloon ambient')
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get('Background')
    background.inputs['Color'].default_value = (0.23, 0.16, 0.12, 1)
    background.inputs['Strength'].default_value = 0.35

    data = bpy.data.cameras.new('Saloon cutaway lens')
    data.type = 'ORTHO'
    data.ortho_scale = camera_scale
    cam = bpy.data.objects.new('Saloon cutaway', data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (-2.45, -2.28, 1.99)
    look_at(cam, (-0.11, -0.19, 1.43))
    return cam


def bone(arm, name):
    return next(b for b in arm.pose.bones if b.name.split(':')[-1].split('_')[0] == name)


def local_pose_rotation(arm, joint, world_rotation):
    """Rotate in world axes while retaining the connected bone's local origin."""
    basis = (arm.matrix_world @ joint.matrix).to_quaternion()
    joint.rotation_quaternion = (joint.rotation_quaternion @ basis.inverted()
                                 @ world_rotation @ basis)
    bpy.context.view_layer.update()


def aim(arm, joint, world_direction):
    direction = (arm.matrix_world.to_3x3() @ (joint.tail - joint.head)).normalized()
    local_pose_rotation(arm, joint, direction.rotation_difference(world_direction.normalized()))


def wrist_rotation(forward, palm):
    y = forward.normalized()
    x = y.cross(palm).normalized()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed().to_quaternion()


def solve_arm(arm, upper, fore, wrist, target, rotation, pole):
    """An analytic two-link reach, with a stable outside elbow and no stretch."""
    transform = arm.matrix_world
    shoulder = transform @ upper.head
    a = (transform @ fore.head - shoulder).length
    b = (transform @ wrist.head - transform @ fore.head).length
    direction = (target - shoulder).normalized()
    distance = min((target - shoulder).length, a + b - 0.001)
    elbow_plane = pole - shoulder
    bend = (elbow_plane - direction * elbow_plane.dot(direction)).normalized()
    along = (a * a + distance * distance - b * b) / (2 * distance)
    elbow = shoulder + direction * along + bend * math.sqrt(max(0, a * a - along * along))
    aim(arm, upper, elbow - shoulder)
    aim(arm, fore, shoulder + direction * distance - elbow)
    current = (transform @ wrist.matrix).to_quaternion()
    local_pose_rotation(arm, wrist, rotation @ current.inverted())


def curve(frame, a, b):
    fraction = max(0, min(1, (frame - a) / (b - a)))
    return fraction * fraction * (3 - 2 * fraction)


def animate(scene, stem, cam):
    cow, objects = imported(RUNTIME / 'player-models/characters/cowboy-01/model.glb')
    arm = next(o for o in objects if o.type == 'ARMATURE')
    low, high = bounds(objects)
    scale = 1.88 / (high.z - low.z)
    cow.scale = (scale,) * 3
    cow.location.z = -low.z * scale
    initial_rotations = {}
    for joint in arm.pose.bones:
        quaternion = joint.matrix_basis.to_quaternion()
        joint.rotation_mode = 'QUATERNION'
        joint.rotation_quaternion = quaternion
        initial_rotations[joint.name] = quaternion
    bpy.context.view_layer.update()
    upper, fore, wrist = (bone(arm, 'Right' + name) for name in ('Arm', 'ForeArm', 'Hand'))
    upper_l, fore_l, wrist_l = (bone(arm, 'Left' + name) for name in ('Arm', 'ForeArm', 'Hand'))
    head, chest = bone(arm, 'Head'), bone(arm, 'Spine2')
    # Fixed to the head so the contact point follows nods and swallowing.
    lip_in_head = (arm.matrix_world @ head.matrix).inverted() @ Vector((0, -0.092, 1.603))
    fingers = [(bone(arm, 'RightHand' + finger + str(index)), index)
               for finger in ('Index', 'Middle', 'Ring') for index in (1, 2, 3)]
    thumbs = [bone(arm, 'RightHandThumb1'), bone(arm, 'RightHandThumb2')]
    held, height, lip, grip_height = DRINK[stem]
    beer = held is None
    vessel, prop_objects = placed_prop(held or stem, height)
    label = Quaternion(UP, 0.0)
    rest = Vector((-0.245, -0.510, BAR_TOP + 0.002))
    if not beer:
        bottle, _ = placed_prop(stem, 0.295 if stem != 'canister_bleach' else 0.34)
        bottle.location = (0.015, -0.74, BAR_TOP + 0.002)
        bottle.rotation_quaternion = label

    # The source absinthe mesh includes a solid green flame. It is split into a
    # separate render object so it can disappear before the rim meets the mouth.
    if held == 'glass_absinth_flame':
        split_absinthe_flame(scene, prop_objects)

    relaxed = Vector((-0.337, -0.19, 1.01))
    fixed_left = Vector((0.295, -0.31, 1.08))
    palm_base = wrist_rotation(Vector((0.74, -0.67, 0.05)), Vector((0.67, 0.74, 0)))
    neutral_cam = cam.location.copy()
    previous = {}
    animated = [upper, fore, wrist, upper_l, fore_l, wrist_l, head, chest,
                *[j for j, _ in fingers], *thumbs]

    def key_quaternion(obj, frame):
        q = obj.rotation_quaternion.copy()
        if obj.name in previous and q.dot(previous[obj.name]) < 0:
            q.negate()
        previous[obj.name] = q
        obj.rotation_quaternion = q
        obj.keyframe_insert('rotation_quaternion', frame=frame)

    for frame in range(1, FRAMES + 1):
        for joint in animated:
            joint.rotation_quaternion = initial_rotations[joint.name]
        bpy.context.view_layer.update()

        raise_vessel = curve(frame, 17, 34) - curve(frame, 53, 73)
        to_lips = curve(frame, 26, 37) - curve(frame, 50, 63)
        swallow = curve(frame, 34, 42) - curve(frame, 47, 57)
        release = curve(frame, 75, 86)
        grab = curve(frame, 5, 16) * (1 - release)
        finger_curl = curve(frame, 11, 18) * (1 - curve(frame, 72, 78))
        breath = math.sin(frame / FRAMES * math.tau)
        local_pose_rotation(arm, chest, Quaternion(RIGHT, math.radians(1.6 * breath + 4 * grab - 5 * swallow)))
        local_pose_rotation(arm, head, Quaternion(RIGHT, math.radians(6 * grab - 24 * swallow - 4 * to_lips)))
        mouth = arm.matrix_world @ head.matrix @ lip_in_head

        # Position from lip contact, then derive the hand from the vessel's grip
        # reference. Both stay locked to the same rigid transform while held.
        angle = (-(104 if beer else 66) * to_lips - 9 * swallow)
        tilt = Quaternion(RIGHT, math.radians(angle))
        lip_point = Vector(lip)
        sip_origin = mouth - tilt @ lip_point
        lift = 0.094 * math.sin(math.pi * raise_vessel) + 0.06 * raise_vessel
        transit = rest + Vector((0.04 * raise_vessel, 0.06 * raise_vessel, lift))
        origin = transit.lerp(sip_origin, to_lips)
        vessel.location = origin
        vessel.rotation_quaternion = tilt @ label
        vessel.keyframe_insert('location', frame=frame)
        key_quaternion(vessel, frame)

        grip = origin + tilt @ Vector((0, 0, grip_height))
        hold_rot = tilt @ palm_base
        hand_goal = grip - hold_rot @ Vector((0, 0.106, 0.028 if beer else 0.038))
        approach = relaxed.lerp(hand_goal, grab)
        approach.z += 0.052 * math.sin(math.pi * grab)
        repose = wrist_rotation(Vector((0.30, -0.86, -0.38)), Vector((0.94, 0.2, 0)))
        solve_arm(arm, upper, fore, wrist, approach, repose.slerp(hold_rot, grab),
                  Vector((-0.59, 0.045, 1.08)))

        left_target = fixed_left + Vector((0, 0.014 * breath, 0.010 * breath))
        solve_arm(arm, upper_l, fore_l, wrist_l, left_target,
                  wrist_rotation(Vector((-0.27, -0.91, -0.08)), Vector((0, 0, -1))),
                  Vector((0.61, 0.0, 1.08)))
        for joint, index in fingers:
            # Local X faces the thumb. The third phalanx has a different rest
            # axis in this Mixamo source and is left in the bind orientation.
            amount = {1: 58, 2: 53, 3: 0}[index]
            joint.rotation_quaternion = initial_rotations[joint.name] @ Quaternion(RIGHT, math.radians(10 + amount * finger_curl if index != 3 else 0))
        for index, joint in enumerate(thumbs):
            joint.rotation_quaternion = initial_rotations[joint.name] @ Quaternion(RIGHT, math.radians(-finger_curl * (19 - 7 * index)))

        for joint in animated:
            key_quaternion(joint, frame)

        cam.location = neutral_cam.lerp(Vector((-2.46, -2.10, 1.93)), 0.55 * raise_vessel)
        look_at(cam, (-0.11, -0.19, 1.43 + 0.028 * raise_vessel))
        cam.keyframe_insert('location', frame=frame)
        cam.keyframe_insert('rotation_euler', frame=frame)

    for obj in scene.objects:
        if obj.animation_data and obj.animation_data.action:
            for fcurve in obj.animation_data.action.fcurves:
                for point in fcurve.keyframe_points:
                    point.interpolation = 'LINEAR'


def split_absinthe_flame(scene, objects):
    import bmesh

    bpy.context.view_layer.update()
    for obj in objects:
        if obj.type != 'MESH':
            continue
        def cut(mesh, remove_high):
            bm = bmesh.new()
            bm.from_mesh(mesh)
            to_world = obj.matrix_world.copy()
            drop = [face for face in bm.faces
                    if ((to_world @ face.calc_center_median()).z > 0.123) == remove_high]
            bmesh.ops.delete(bm, geom=drop, context='FACES')
            bm.to_mesh(mesh)
            bm.free()

        flame = obj.copy()
        flame.data = obj.data.copy()
        flame.name = 'Absinthe flame'
        scene.collection.objects.link(flame)
        cut(flame.data, False)
        cut(obj.data, True)
        flame.hide_render = False
        flame.keyframe_insert('hide_render', frame=1)
        flame.hide_render = True
        flame.keyframe_insert('hide_render', frame=24)


def render(stem, args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 640
    scene.render.resolution_y = 360
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.frame_start = 1
    scene.frame_end = FRAMES
    scene.eevee.taa_render_samples = 12
    scene.eevee.use_gtao = True
    scene.eevee.gtao_distance = 0.22
    scene.eevee.gtao_factor = 1.22
    scene.eevee.shadow_cube_size = '1024'
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'Medium High Contrast'
    scene.view_settings.exposure = 0.10
    cam = stage(scene, 1.92)
    animate(scene, stem, cam)
    if args.blend:
        scene.frame_set(1)
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(args.output / (stem + '.blend')))
    if args.stills:
        scene.render.image_settings.file_format = 'PNG'
        for frame in args.stills:
            scene.frame_set(frame)
            scene.render.filepath = str(args.output / f'{stem}-{frame:03}.png')
            bpy.ops.render.render(write_still=True)
        return

    scene.render.image_settings.file_format = 'FFMPEG'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.ffmpeg.ffmpeg_preset = 'GOOD'
    with tempfile.TemporaryDirectory(prefix='rdo-drink-') as scratch:
        scene.render.filepath = str(Path(scratch) / 'render-')
        bpy.ops.render.render(animation=True)
        video, = Path(scratch).glob('*.mp4')
        target = args.output / (stem + '.mp4')
        pending = args.output / (stem + '.rendering.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-c', 'copy',
                        '-movflags', '+faststart', str(pending)], check=True)
        pending.replace(target)
        print('RENDERED', target, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('drinks', nargs='*', metavar='BOTTLE_STEM')
    parser.add_argument('--output', type=Path, default=OUTPUT)
    parser.add_argument('--stills', nargs='+', type=int, metavar='FRAME')
    parser.add_argument('--missing', action='store_true', help='Skip already rendered MP4s')
    parser.add_argument('--blend', action='store_true', help='Also save editable Blender scenes')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    unknown = set(args.drinks) - DRINK.keys()
    if unknown:
        parser.error(f'unknown bottle stems: {", ".join(sorted(unknown))}')
    args.output = args.output.resolve()
    args.output.mkdir(parents=True, exist_ok=True)
    for stem in args.drinks or DRINK:
        if args.missing and (args.output / (stem + '.mp4')).is_file():
            continue
        render(stem, args)


if __name__ == '__main__':
    main()
