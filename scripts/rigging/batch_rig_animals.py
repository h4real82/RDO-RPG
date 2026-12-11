"""Batch-Rigger fuer Tier-/Quadruped-GLBs (headless, Blender 3.2.2).

Riggt alle noch nicht geriggten GLBs aus SOURCE_DIR mit einem parametrischen
Quadruped-Skelett, bindet die Meshes per Bone-Heat mit Fallback-Kette und
exportiert eine Three.js-kompatible GLB (Skin, max. 4 Weights pro Vertex).

Aufruf mit dem gebuendelten Blender des Projekts:

  & 'D:\\Projects\\RDO-RPG\\apps\\tools\\Blender\\blender-3.2.2-windows-x64\\blender.exe' `
      --background --python-exit-code 1 `
      --python D:\\Projects\\RDO-RPG\\batch_rig_animals.py `
      -- [--dir <pfad>] [--only <dateiname>] [--limit <n>] [--overwrite] `
         [--force-rig] [--dry-run] [--report <json-pfad>]

Warum ein eigenes Skelett statt Rigify (Blender 3.2.2):
  `bpy.ops.object.armature_basic_quadruped_add()` existiert in dieser Version
  NICHT. Rigify generiert seine Metarig-Operatoren aus den Modulen in
  `scripts/addons/rigify/metarigs`; dort liegt nur `human.py`, also gibt es nur
  `armature_human_metarig_add`. Der Aufruf waere mit AttributeError auf
  `object.armature_add()` (1 Bone) zurueckgefallen -> unbrauchbare Statue.
  Deshalb wird hier ein parametrisches Quadruped-Rig aus den Mesh-Massen gebaut
  (21 Bones, Namenskonvention wie die Tripo/UE-Rigs des Projekts:
  pelvis, spine_01..03, neck_01, head, tail_01/02, upperarm/lowerarm/hand_*,
  thigh/calf/foot_*).

Beobachtete Eigenheiten der Tiermodelle (Tripo-Exporte):
  * Heat-Weighting scheitert bei allen dichten Scan-Meshes (0 % Abdeckung).
    Fallback-Kette: AUTO -> DISTANCE_SKIN (KD-Tree) -> ENVELOPE -> RIGID.
  * `doberman dog`, `fluffy dog`, `wolf` bringen ein verwaistes Armature-Objekt
    OHNE Skin mit; solche Skelette werden entfernt, damit der Export keine
    leere Node enthaelt.
  * Der Elk traegt ein breites Geweih: die Koerperlaengsachse wird daher aus den
    Vertices unterhalb 65 % der Hoehe bestimmt, nicht aus der Bounding-Box.
"""

import json
import os
import sys
import time
import traceback
from array import array

import bpy
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

SOURCE_DIR = r"D:\Projects\RDO-RPG\data\runtime\Animals"
RIG_SUFFIX = "_rigged.glb"
DEFAULT_REPORT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              "batch_rig_animals_report.json")

# Manuelle Korrekturen fuer Tiere, deren Kopfende geometrisch nicht eindeutig ist
# (Kuppelform ohne erhoehten Hals). Schluessel = Teilstring des Dateinamens,
# Wert = 'min' | 'max'. Per CLI mit --head min|max global ueberschreibbar.
HEAD_OVERRIDES = {
    "hedgehog": "min",
}

LOG_LINES = []


def log(message=""):
    LOG_LINES.append(str(message))
    print(message, flush=True)


def log_exception(prefix, exc):
    log("%s: %s" % (prefix, exc))
    log(traceback.format_exc())


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    options = {
        "dir": SOURCE_DIR,
        "only": "",
        "limit": 0,
        "overwrite": False,
        "force_rig": False,
        "dry_run": False,
        "head": "auto",
        "report": DEFAULT_REPORT,
    }
    index = 0
    while index < len(argv):
        token = argv[index]
        if token == "--dir" and index + 1 < len(argv):
            options["dir"] = argv[index + 1]
            index += 2
            continue
        if token == "--only" and index + 1 < len(argv):
            options["only"] = argv[index + 1]
            index += 2
            continue
        if token == "--limit" and index + 1 < len(argv):
            options["limit"] = int(argv[index + 1])
            index += 2
            continue
        if token == "--report" and index + 1 < len(argv):
            options["report"] = argv[index + 1]
            index += 2
            continue
        if token == "--head" and index + 1 < len(argv):
            # Manueller Override fuer das Kopfende: auto | min | max
            options["head"] = argv[index + 1].lower()
            index += 2
            continue
        if token == "--overwrite":
            options["overwrite"] = True
        elif token == "--force-rig":
            options["force_rig"] = True
        elif token == "--dry-run":
            options["dry_run"] = True
        elif token.startswith("--"):
            log("[WARN] Unbekanntes Argument ignoriert: %s" % token)
        index += 1
    return options



# ---------------------------------------------------------------------------
# Szene
# ---------------------------------------------------------------------------

def clean_scene():
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        return True
    except Exception as exc:
        log_exception("[WARN] read_factory_settings fehlgeschlagen", exc)
    try:
        if bpy.context.object and bpy.context.object.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        for obj in list(bpy.context.scene.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
        return True
    except Exception as exc:
        log_exception("[WARN] Manuelles Leeren fehlgeschlagen", exc)
        return False


def select_only(objects, active=None):
    if not objects:
        return None
    try:
        bpy.ops.object.select_all(action='DESELECT')
    except Exception:
        for obj in bpy.context.scene.objects:
            obj.select_set(False)
    for obj in objects:
        try:
            obj.select_set(True)
        except Exception as exc:
            log("[WARN] select_set fehlgeschlagen fuer %s: %s" % (obj.name, exc))
    target = active if active is not None else objects[0]
    try:
        bpy.context.view_layer.objects.active = target
    except Exception as exc:
        log("[WARN] active_object setzen fehlgeschlagen: %s" % exc)
        return None
    return target


def drop_stray_armatures():
    """Entfernt Armature-Objekte ohne Skin (Tripo-Export-Artefakt)."""
    dropped = []
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    for armature in [obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE']:
        skinned = any(mod.type == 'ARMATURE' and mod.object == armature
                      for obj in meshes for mod in obj.modifiers)
        if skinned:
            continue
        dropped.append(armature.name)
        bpy.data.objects.remove(armature, do_unlink=True)
    if dropped:
        log("  [info] Verwaiste Armature ohne Skin entfernt: %s" % ", ".join(dropped))
    return dropped


def prepare_meshes(meshes):
    """Eltern loesen, Einzel-Nutzer-Daten herstellen, Transforms backen."""
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        try:
            bpy.ops.object.mode_set(mode='OBJECT')
        except Exception as exc:
            log("[WARN] mode_set(OBJECT) fehlgeschlagen: %s" % exc)

    select_only(meshes)
    try:
        bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    except Exception as exc:
        for obj in meshes:
            if obj.parent:
                keep = obj.matrix_world.copy()
                obj.parent = None
                obj.matrix_world = keep
        log("[WARN] parent_clear Fallback genutzt: %s" % exc)

    select_only(meshes)
    try:
        bpy.ops.object.make_single_user(object=True, obdata=True)
    except Exception as exc:
        log("[WARN] make_single_user fehlgeschlagen: %s" % exc)

    select_only(meshes)
    try:
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    except Exception as exc:
        log("[WARN] transform_apply fehlgeschlagen: %s" % exc)

    leftovers = [obj for obj in bpy.context.scene.objects
                 if obj.type in {'EMPTY', 'LIGHT', 'CAMERA'}]
    if leftovers:
        try:
            select_only(leftovers)
            bpy.ops.object.delete()
        except Exception as exc:
            log("[WARN] Scaffolding-Objekte konnten nicht entfernt werden: %s" % exc)


# ---------------------------------------------------------------------------
# Geometrie-Analyse (Koerperachse, Kopfende, Rueckenhoehe)
# ---------------------------------------------------------------------------

SLICE_COUNT = 12
BODY_FRACTION = 0.65


def collect_points(meshes):
    """Alle Weltkoordinaten speicherschonend in float-Arrays sammeln."""
    xs = array("f")
    ys = array("f")
    zs = array("f")
    for obj in meshes:
        matrix = obj.matrix_world
        flat = matrix == Matrix.Identity(4)
        for vertex in obj.data.vertices:
            co = vertex.co if flat else matrix @ vertex.co
            xs.append(co.x)
            ys.append(co.y)
            zs.append(co.z)
    return xs, ys, zs


def analyze_geometry(meshes):
    """Bestimmt Koerperlaengsachse, Kopfende, Rueckenhoehe und Koerperbreite.

    Die Laengsachse wird aus den Vertices unterhalb von 65 % der Hoehe bestimmt,
    damit breite Aufbauten (z. B. das Geweih des Elk) sie nicht verfaelschen.
    """
    xs, ys, zs = collect_points(meshes)
    total = len(zs)
    if total == 0:
        return None

    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    height = max_z - min_z
    if height <= 1e-6:
        return None

    lower_limit = min_z + BODY_FRACTION * height
    low_min_x, low_max_x = max_x, min_x
    low_min_y, low_max_y = max_y, min_y
    low_count = 0
    for index in range(total):
        if zs[index] > lower_limit:
            continue
        low_count += 1
        x = xs[index]
        y = ys[index]
        if x < low_min_x:
            low_min_x = x
        if x > low_max_x:
            low_max_x = x
        if y < low_min_y:
            low_min_y = y
        if y > low_max_y:
            low_max_y = y
    if low_count == 0:
        low_min_x, low_max_x, low_min_y, low_max_y = min_x, max_x, min_y, max_y

    extent_x = low_max_x - low_min_x
    extent_y = low_max_y - low_min_y
    body_axis = "Y" if extent_y >= extent_x else "X"
    lateral_axis = "X" if body_axis == "Y" else "Y"
    body_width = extent_x if body_axis == "Y" else extent_y
    lateral_values = xs if body_axis == "Y" else ys

    axis_values = ys if body_axis == "Y" else xs
    axis_min = min(axis_values)
    axis_max = max(axis_values)
    span = axis_max - axis_min
    if span <= 1e-6:
        return None

    tops = [min_z for _ in range(SLICE_COUNT)]
    slice_zs = [array("f") for _ in range(SLICE_COUNT)]
    slice_lat_min = [max_x if body_axis == "Y" else max_y for _ in range(SLICE_COUNT)]
    slice_lat_max = [min_x if body_axis == "Y" else min_y for _ in range(SLICE_COUNT)]
    for index in range(total):
        bucket = int((axis_values[index] - axis_min) / span * SLICE_COUNT)
        if bucket < 0:
            bucket = 0
        elif bucket >= SLICE_COUNT:
            bucket = SLICE_COUNT - 1
        z = zs[index]
        if z > tops[bucket]:
            tops[bucket] = z
        slice_zs[bucket].append(z)
        lateral = lateral_values[index]
        if lateral < slice_lat_min[bucket]:
            slice_lat_min[bucket] = lateral
        if lateral > slice_lat_max[bucket]:
            slice_lat_max[bucket] = lateral

    def percentile(values, quantile):
        """Robuste Hoehe je Slice: Maxima werden von Geweihen/Ohren verfaelscht."""
        if not values:
            return None
        ordered = sorted(values)
        position = int(quantile * (len(ordered) - 1))
        return ordered[position]

    tops_p90 = [percentile(values, 0.90) if values else None for values in slice_zs]
    tops_p75 = [percentile(values, 0.75) if values else None for values in slice_zs]
    slice_area = [((max(tops[index], min_z) - min(slice_zs[index]))
                   * (slice_lat_max[index] - slice_lat_min[index]))
                  for index in range(SLICE_COUNT) if slice_zs[index]]
    if len(slice_area) < SLICE_COUNT:
        slice_area = [0.0] * SLICE_COUNT

    def pick(values, fallback):
        usable = [value for value in values if value is not None]
        return max(usable) if usable else fallback

    back_z = pick(tops_p90[SLICE_COUNT // 3:-(SLICE_COUNT // 3)], min_z)

    # Kopfende bestimmen:
    #   1. Ein Ende ragt ueber den Ruecken hinaus -> das ist der Kopf (Hals/Kopf/Nacken).
    #   2. Kein Ende ragt hinaus (Kuppelform, z. B. Igel) -> Kopf ist das NIEDRIGERE
    #      Ende, weil die Schnauze tiefer liegt als das Hinterteil.
    end_top_min = max(tops[:3])
    end_top_max = max(tops[-3:])
    back_reference = back_z
    if end_top_max >= back_reference and end_top_max >= end_top_min:
        head_at_max = True
    elif end_top_min >= back_reference:
        head_at_max = False
    else:
        head_at_max = end_top_max < end_top_min
    head_slices = tops_p90[-3:] if head_at_max else tops_p90[:3]
    head_top = pick(head_slices, back_z)

    return {
        "vertices": total,
        "min_x": min_x, "max_x": max_x,
        "min_y": min_y, "max_y": max_y,
        "min_z": min_z, "max_z": max_z,
        "height": height,
        "body_axis": body_axis,
        "lateral_axis": lateral_axis,
        "body_width": body_width,
        "axis_min": axis_min,
        "axis_max": axis_max,
        "length": span,
        "head_at_max": head_at_max,
        "back_z": back_z,
        "head_top": max(head_top, back_z),
        "tops": [round(value, 3) for value in tops],
        "tops_p75": [round(value, 3) if value is not None else None for value in tops_p75],
        "_points": (xs, ys, zs),
    }


def leg_column_span(geometry, t, side, half_axis_ratio=0.12):
    """Echte Hoehenspanne der Beinsaeule nahe (t, Seite) aus den Mesh-Vertices.

    Ein rein parametrisches Bein schneidet bei nicht stehenden Posen (z. B. dem
    galoppierenden Pferd) durch die Luft. Deshalb werden die Bones an die
    tatsaechlich vorhandene Geometriesaeule gelegt.
    """
    points = geometry.get("_points")
    if not points:
        return None
    xs, ys, zs = points
    total = len(zs)
    if total == 0:
        return None

    body_axis = geometry["body_axis"]
    axis_values = ys if body_axis == "Y" else xs
    lateral_values = xs if body_axis == "Y" else ys
    direction = 1.0 if geometry["head_at_max"] else -1.0
    rear = geometry["axis_min"] if geometry["head_at_max"] else geometry["axis_max"]
    span = geometry["length"]
    width = max(geometry["body_width"],
                (geometry["back_z"] - geometry["min_z"]) * 0.2)

    target_axis = rear + direction * (t * span)
    target_lateral = side * width * 0.25
    half_axis = half_axis_ratio * span
    half_lateral = max(0.02, width * 0.22)

    step = max(1, total // 80000)
    low = None
    high = None
    hits = 0
    for index in range(0, total, step):
        if abs(axis_values[index] - target_axis) > half_axis:
            continue
        if abs(lateral_values[index] - target_lateral) > half_lateral:
            continue
        hits += 1
        z = zs[index]
        if low is None or z < low:
            low = z
        if high is None or z > high:
            high = z
    if hits < 20 or low is None or high is None:
        return None
    return low, high, hits


# ---------------------------------------------------------------------------
# Parametrisches Quadruped-Rig
# ---------------------------------------------------------------------------

def build_quadruped_rig(geometry):
    """Baut ein 21-Bone-Quadruped-Skelett aus den gemessenen Mesh-Massen.

    Namenskonvention wie die Tripo/UE-Rigs des Projekts, damit vorhandene
    Animations-/Pose-Skripte die Bones wiederfinden.
    """
    ground = geometry["min_z"]
    back_z = max(geometry["back_z"], ground + 0.2 * geometry["height"])
    top_z = max(geometry.get("head_top") or geometry["max_z"], back_z)
    torso = back_z - ground
    if torso <= 1e-6:
        return None, []

    axis = geometry["body_axis"]
    head_at_max = geometry["head_at_max"]
    direction = 1.0 if head_at_max else -1.0
    rear = geometry["axis_min"] if head_at_max else geometry["axis_max"]
    length = geometry["length"]
    width = max(geometry["body_width"], torso * 0.2)

    def point(t, z, side=0.0):
        """Punkt bei Parameter t (0 = Heck, 1 = Kopf), Hoehe z, seitlicher Versatz."""
        along = rear + direction * (t * length)
        offset = side * width * 0.25
        if axis == "Y":
            return Vector((offset, along, z))
        return Vector((along, offset, z))

    joint_z = ground + 0.58 * torso       # Schulter/Huefte
    knee_z = ground + 0.34 * torso
    ankle_z = ground + 0.14 * torso
    spine_z = ground + 0.72 * torso
    hoof_z = ground + 0.01 * torso
    head_z = back_z + 0.92 * (top_z - back_z)
    neck_z = back_z + 0.45 * (top_z - back_z)

    specs = [
        ("root", point(0.30, ground), point(0.30, ground + 0.30 * torso), None),
        ("pelvis", point(0.22, spine_z), point(0.40, spine_z), "root"),
        ("spine_01", point(0.40, spine_z), point(0.54, spine_z), "pelvis"),
        ("spine_02", point(0.54, spine_z), point(0.66, spine_z), "spine_01"),
        ("spine_03", point(0.66, spine_z), point(0.79, spine_z), "spine_02"),
        ("neck_01", point(0.79, back_z), point(0.90, neck_z), "spine_03"),
        ("head", point(0.90, neck_z), point(0.985, head_z), "neck_01"),
        ("tail_01", point(0.22, spine_z), point(0.07, spine_z - 0.22 * torso), "pelvis"),
        ("tail_02", point(0.07, spine_z - 0.22 * torso),
         point(-0.05, spine_z - 0.42 * torso), "tail_01"),
    ]

    def leg_bones(upper, lower, end, t, side, parent):
        """Beinkette; folgt der echten Geometriesaeule, sonst parametrisch."""
        suffix = "l" if side > 0 else "r"
        span = leg_column_span(geometry, t, side)
        if span is not None:
            low, high = span[0], span[1]
            top = min(high, spine_z)
            bottom = max(low, ground)
            if (top - bottom) > 0.25 * torso:
                mid1 = bottom + 0.62 * (top - bottom)
                mid2 = bottom + 0.30 * (top - bottom)
                log("  [info] Beinsaeule %s%s: z %.3f..%.3f (%d Treffer)"
                    % (upper, suffix, bottom, top, span[2]))
            else:
                top, mid1, mid2, bottom = joint_z, knee_z, ankle_z, hoof_z
        else:
            top, mid1, mid2, bottom = joint_z, knee_z, ankle_z, hoof_z
        return [
            (upper + "_" + suffix, point(t, top, side), point(t, mid1, side), parent),
            (lower + "_" + suffix, point(t, mid1, side), point(t, mid2, side),
             upper + "_" + suffix),
            (end + "_" + suffix, point(t, mid2, side), point(t, bottom, side),
             lower + "_" + suffix),
        ]

    for _suffix, side in (("l", 1.0), ("r", -1.0)):
        specs.extend(leg_bones("upperarm", "lowerarm", "hand", 0.72, side, "spine_03"))
        specs.extend(leg_bones("thigh", "calf", "foot", 0.24, side, "pelvis"))

    try:
        bpy.ops.object.armature_add()
    except Exception as exc:
        log("[WARN] armature_add fehlgeschlagen: %s" % exc)
        return None, []

    armature = bpy.context.view_layer.objects.active
    if armature is None or armature.type != 'ARMATURE':
        return None, []

    armature.name = "Armature_Animal"
    armature.data.name = "Armature_Animal"
    select_only([armature], armature)

    created = {}
    try:
        bpy.ops.object.mode_set(mode='EDIT')
        edit_bones = armature.data.edit_bones
        for bone in list(edit_bones):
            edit_bones.remove(bone)
        for name, head, tail, parent in specs:
            bone = edit_bones.new(name)
            bone.head = head
            bone.tail = tail
            bone.use_deform = True
            if parent and parent in created:
                bone.parent = created[parent]
            created[bone.name] = bone
        bpy.ops.object.mode_set(mode='OBJECT')
    except Exception as exc:
        log_exception("[ERROR] Skelett-Aufbau fehlgeschlagen", exc)
        if bpy.context.object and bpy.context.object.mode != 'OBJECT':
            try:
                bpy.ops.object.mode_set(mode='OBJECT')
            except Exception:
                pass
        return armature, list(created)

    for bone in armature.data.bones:
        bone.use_deform = True
    return armature, [bone.name for bone in armature.data.bones]


# ---------------------------------------------------------------------------
# Bindung
# ---------------------------------------------------------------------------

def attach_armature(armature, meshes):
    for obj in meshes:
        obj.parent = armature
        obj.matrix_parent_inverse = armature.matrix_world.inverted()
        has_modifier = any(mod.type == 'ARMATURE' and mod.object == armature
                           for mod in obj.modifiers)
        if not has_modifier:
            modifier = obj.modifiers.new(name="Armature", type='ARMATURE')
            modifier.object = armature


def clear_binding(meshes):
    for obj in meshes:
        for modifier in [m for m in obj.modifiers if m.type == 'ARMATURE']:
            try:
                obj.modifiers.remove(modifier)
            except Exception:
                pass
        for group in list(obj.vertex_groups):
            try:
                obj.vertex_groups.remove(group)
            except Exception:
                pass
        obj.parent = None


def weight_coverage(meshes, samples_per_mesh=400):
    checked = 0
    assigned = 0
    for obj in meshes:
        vertices = obj.data.vertices
        count = len(vertices)
        if count == 0:
            continue
        step = max(1, count // samples_per_mesh)
        for index in range(0, count, step):
            checked += 1
            if len(vertices[index].groups) > 0:
                assigned += 1
    ratio = (assigned / checked) if checked else 0.0
    return ratio, checked, assigned


def ensure_rigid_bone(armature, geometry):
    if armature.data.bones:
        return armature.data.bones[0].name
    select_only([armature], armature)
    try:
        bpy.ops.object.mode_set(mode='EDIT')
        bones = armature.data.edit_bones
        bone = bones.new("root")
        center = Vector(((geometry["min_x"] + geometry["max_x"]) / 2.0,
                         (geometry["min_y"] + geometry["max_y"]) / 2.0,
                         geometry["min_z"]))
        bone.head = center
        bone.tail = center + Vector((0.0, 0.0, geometry["height"]))
        bpy.ops.object.mode_set(mode='OBJECT')
    except Exception as exc:
        log("[WARN] Rigid-Bone konnte nicht erzeugt werden: %s" % exc)
        if bpy.context.object and bpy.context.object.mode != 'OBJECT':
            try:
                bpy.ops.object.mode_set(mode='OBJECT')
            except Exception:
                pass
        return armature.data.bones[0].name if armature.data.bones else ""
    return armature.data.bones[0].name


def bind_rigid(armature, meshes, geometry):
    bone_name = ensure_rigid_bone(armature, geometry)
    if not bone_name:
        return ""
    for obj in meshes:
        count = len(obj.data.vertices)
        if count == 0:
            continue
        group = obj.vertex_groups.new(name=bone_name)
        group.add(list(range(count)), 1.0, 'REPLACE')
    attach_armature(armature, meshes)
    return bone_name


def bind_distance_skin(armature, meshes, geometry, max_influences=4, quantize=200):
    """Gewicht aus Abstand zu den Bone-Segmenten (deterministisch, immer erfolgreich).

    Bone-Heat scheitert auf den dichten Tripo-Scan-Meshes (0 % Abdeckung); diese
    KD-Tree-Variante tastet die Bones ab und gewichtet jeden Vertex nach den
    naechsten Bone-Punkten.
    """
    bone_names = [bone.name for bone in armature.data.bones if bone.use_deform]
    if not bone_names:
        return 0.0

    matrix = armature.matrix_world
    spacing = max(0.004, geometry["height"] * 0.02)
    samples = []
    for name in bone_names:
        bone = armature.data.bones.get(name)
        if bone is None:
            continue
        head = matrix @ bone.head_local
        tail = matrix @ bone.tail_local
        steps = max(1, int((tail - head).length / spacing))
        for step in range(steps + 1):
            samples.append((head.lerp(tail, float(step) / steps), name))
    if not samples:
        return 0.0
    log("  [info] Distanz-Skinning: %d Bones, %d Sample-Punkte"
        % (len(bone_names), len(samples)))

    tree = KDTree(len(samples))
    for index, (position, _name) in enumerate(samples):
        tree.insert(position, index)
    tree.balance()

    for obj in meshes:
        vertices = obj.data.vertices
        if len(vertices) == 0:
            continue
        world = obj.matrix_world
        buckets = {}
        for vertex in vertices:
            hits = tree.find_n(world @ vertex.co, max_influences)
            total = 0.0
            weights = []
            for _position, sample_index, distance in hits:
                weight = 1.0 / (distance * distance + 1e-6)
                weights.append((samples[sample_index][1], weight))
                total += weight
            if total <= 0.0:
                continue
            for name, weight in weights:
                quantized = int(round((weight / total) * quantize))
                if quantized <= 0:
                    continue
                buckets.setdefault((name, quantized), []).append(vertex.index)
        for (name, quantized), indices in buckets.items():
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add(indices, quantized / float(quantize), 'REPLACE')
        log("  [info] Distanz-Skinning %s: %d Vertex-Buckets, %d Vertex-Gruppen"
            % (obj.name, len(buckets), len(obj.vertex_groups)))

    attach_armature(armature, meshes)
    coverage, checked, assigned = weight_coverage(meshes)
    log("  [info] Distanz-Abdeckung: %.1f %% (%d/%d)"
        % (coverage * 100.0, assigned, checked))
    return coverage


def bind_meshes(armature, meshes, geometry):
    """Bindet die Meshes mit Fallback-Kette. Liefert (Methode, Coverage, Versuche)."""
    attempts = []

    # 1) Bone-Heat auf dem Original-Mesh
    clear_binding(meshes)
    select_only(meshes + [armature], armature)
    try:
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        coverage, checked, assigned = weight_coverage(meshes)
        attempts.append("AUTO(%.0f%% %d/%d)" % (coverage * 100.0, assigned, checked))
        if coverage >= 0.90:
            return "ARMATURE_AUTO", coverage, attempts
        log("  [warn] Bone-Heat unvollstaendig: %.1f %% abgedeckt" % (coverage * 100.0))
    except Exception as exc:
        log("  [warn] Auto-Weighting fehlgeschlagen: %s" % exc)
        attempts.append("AUTO(failed)")

    # 2) Deterministisches Distanz-Skinning
    clear_binding(meshes)
    try:
        coverage = bind_distance_skin(armature, meshes, geometry)
        attempts.append("DISTANCE(%.0f%%)" % (coverage * 100.0))
        if coverage >= 0.90:
            return "DISTANCE_SKIN", coverage, attempts
    except Exception as exc:
        log("[WARN] Distanz-Skinning fehlgeschlagen: %s" % exc)
        attempts.append("DISTANCE(failed)")

    # 3) Envelope-Weighting
    clear_binding(meshes)
    select_only(meshes + [armature], armature)
    try:
        bpy.ops.object.parent_set(type='ARMATURE_ENVELOPE')
        coverage, checked, assigned = weight_coverage(meshes)
        attempts.append("ENVELOPE(%.0f%% %d/%d)" % (coverage * 100.0, assigned, checked))
        if coverage >= 0.90:
            return "ARMATURE_ENVELOPE", coverage, attempts
        log("  [warn] Envelope-Weighting unvollstaendig: %.1f %% abgedeckt"
            % (coverage * 100.0))
    except Exception as exc:
        log("  [warn] Envelope-Weighting fehlgeschlagen: %s" % exc)
        attempts.append("ENVELOPE(failed)")

    # 4) Rigid-Bind als letzter Ausweg
    clear_binding(meshes)
    bone_name = bind_rigid(armature, meshes, geometry)
    coverage, checked, assigned = weight_coverage(meshes)
    attempts.append("RIGID(%.0f%% %d/%d)" % (coverage * 100.0, assigned, checked))
    return "RIGID:%s" % bone_name, coverage, attempts


# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------

def export_glb(output_path):
    """Three.js-Export: Skin ja, maximal 4 Influences pro Vertex."""
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format='GLB',
        use_selection=False,
        export_skins=True,
        export_def_bones=True,
        export_all_influences=False,
        export_animations=True,
        export_apply=False,
        export_yup=True,
    )


def glb_summary(path):
    summary = {"bytes": 0, "skins": 0, "joints": 0, "animations": 0, "meshes": 0}
    try:
        summary["bytes"] = os.path.getsize(path)
        with open(path, "rb") as handle:
            header = handle.read(12)
            if len(header) < 12:
                return summary
            length = int.from_bytes(handle.read(4), "little")
            _ = handle.read(4)  # Chunk-Typ (JSON)
            payload = handle.read(length)
        data = json.loads(payload.decode("utf-8"))
        skins = data.get("skins") or []
        summary["skins"] = len(skins)
        summary["joints"] = sum(len(skin.get("joints", [])) for skin in skins)
        summary["animations"] = len(data.get("animations") or [])
        summary["meshes"] = len(data.get("meshes") or [])
    except Exception as exc:
        log("[WARN] GLB-Validierung fehlgeschlagen fuer %s: %s" % (path, exc))
    return summary


def build_output_name(filename):
    stem = filename[:-4] if filename.lower().endswith(".glb") else filename
    return stem + RIG_SUFFIX


def scene_has_skin():
    armatures = [obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE']
    if not armatures:
        return False
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        has_modifier = any(mod.type == 'ARMATURE' for mod in obj.modifiers)
        if has_modifier and len(obj.vertex_groups) > 0:
            return True
    return False


# ---------------------------------------------------------------------------
# Einzeldatei
# ---------------------------------------------------------------------------

def process_animal(filepath, options):
    filename = os.path.basename(filepath)
    directory = os.path.dirname(filepath)
    output_path = os.path.join(directory, build_output_name(filename))
    record = {
        "file": filename,
        "status": "",
        "output": "",
        "bind_method": "",
        "weights": 0.0,
        "bones": 0,
        "vertices": 0,
        "meshes": 0,
        "body_axis": "",
        "head_at_max": None,
        "height": 0.0,
        "length": 0.0,
        "seconds": 0.0,
        "error": "",
    }

    if filename.lower().endswith(RIG_SUFFIX):
        record["status"] = "SKIP_SUFFIX"
        return record

    if os.path.exists(output_path) and not options["overwrite"]:
        record["status"] = "SKIP_EXISTS"
        record["output"] = output_path
        return record

    started = time.time()
    log("\n[START] Verarbeite Tier: %s" % filename)
    try:
        clean_scene()
        try:
            bpy.ops.import_scene.gltf(filepath=filepath)
        except Exception as exc:
            record["status"] = "FAILED_IMPORT"
            record["error"] = "%s: %s" % (type(exc).__name__, exc)
            log_exception("[ERROR] Import fehlgeschlagen", exc)
            return record

        drop_stray_armatures()
        meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        if not meshes:
            record["status"] = "FAILED_NO_MESH"
            log("[WARN] Keine Meshes in %s" % filename)
            return record

        if scene_has_skin() and not options["force_rig"]:
            record["status"] = "SKIP_ALREADY_RIGGED"
            record["meshes"] = len(meshes)
            record["vertices"] = sum(len(obj.data.vertices) for obj in meshes)
            log("  [info] Bereits geriggt (Skelett + Vertex-Gruppen), uebersprungen. "
                "Mit --force-rig neu riggen.")
            return record

        prepare_meshes(meshes)
        meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        if not meshes:
            record["status"] = "FAILED_NO_MESH"
            log("[WARN] Nach der Vorbereitung sind keine Meshes uebrig")
            return record

        geometry = analyze_geometry(meshes)
        if geometry is None:
            record["status"] = "FAILED_NO_GEOMETRY"
            log("[WARN] Geometrie nicht auswertbar")
            return record

        override = options.get("head", "auto")
        if override == "auto":
            lowered = filename.lower()
            for keyword, value in HEAD_OVERRIDES.items():
                if keyword in lowered:
                    override = value
                    break
        if override in ("min", "max"):
            geometry["head_at_max"] = (override == "max")
            log("  [info] Kopfende manuell auf %s gesetzt (%s)"
                % (override, "--head" if options.get("head", "auto") != "auto"
                   else "HEAD_OVERRIDES"))

        record.update({
            "meshes": len(meshes),
            "vertices": geometry["vertices"],
            "body_axis": geometry["body_axis"],
            "head_at_max": geometry["head_at_max"],
            "height": round(geometry["height"], 4),
            "length": round(geometry["length"], 4),
        })
        log("  [info] %d Mesh(es), %d Vertices, Achse=%s (Kopf bei %s), "
            "Hoehe %.3f, Laenge %.3f, Breite %.3f, Ruecken %.3f, Kopftop %.3f"
            % (len(meshes), geometry["vertices"], geometry["body_axis"],
               "max" if geometry["head_at_max"] else "min",
               geometry["height"], geometry["length"],
               geometry["body_width"], geometry["back_z"], geometry["head_top"]))
        log("  [info] Hoehenprofil je Slice (max): %s" % geometry["tops"])
        log("  [info] Hoehenprofil je Slice (p75): %s" % geometry["tops_p75"])

        armature, bone_names = build_quadruped_rig(geometry)
        if armature is None:
            record["status"] = "FAILED_NO_ARMATURE"
            log("[WARN] Skelett konnte nicht gebaut werden")
            return record
        log("  [info] Quadruped-Rig: %d Bones (%s)"
            % (len(armature.data.bones), ", ".join(bone_names[:7]) + ", ..."))

        bind_method, coverage, attempts = bind_meshes(armature, meshes, geometry)
        record["bind_method"] = bind_method
        record["weights"] = round(coverage, 4)
        record["bones"] = len(armature.data.bones)
        log("  [info] Bind-Methode: %s (Versuche: %s), Abdeckung %.1f %%"
            % (bind_method, " -> ".join(attempts) or "n/a", coverage * 100.0))

        export_glb(output_path)
        details = glb_summary(output_path)
        record["output"] = output_path
        record["glb"] = details
        if details["bytes"] <= 0:
            record["status"] = "FAILED_EMPTY_EXPORT"
            return record
        if details["skins"] <= 0:
            record["status"] = "FAILED_NO_SKIN_IN_GLB"
            log("[WARN] Export ohne Skin geschrieben: %s" % output_path)
            return record

        record["status"] = "OK"
        log("  [DONE] %s (%d Skins, %d Joints, %d KB)"
            % (output_path, details["skins"], details["joints"],
               details["bytes"] // 1024))
    except Exception as exc:
        record["status"] = "FAILED"
        record["error"] = "%s: %s" % (type(exc).__name__, exc)
        log_exception("[ERROR] %s fehlgeschlagen" % filename, exc)
    finally:
        record["seconds"] = round(time.time() - started, 2)
    return record




# ---------------------------------------------------------------------------
# Batch-Lauf
# ---------------------------------------------------------------------------

def collect_files(options):
    directory = options["dir"]
    if not os.path.isdir(directory):
        log("[ERROR] Quellordner fehlt: %s" % directory)
        return []
    files = sorted(name for name in os.listdir(directory)
                   if name.lower().endswith(".glb")
                   and not name.lower().endswith(RIG_SUFFIX))
    if options["only"]:
        wanted = options["only"].lower()
        files = [name for name in files if wanted in name.lower()]
    if options["limit"] > 0:
        files = files[:options["limit"]]
    return files


def summarize(records):
    summary = {}
    for record in records:
        summary[record["status"]] = summary.get(record["status"], 0) + 1
    return summary


def write_report(report_path, records, options):
    payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "source_dir": options["dir"],
        "rig_suffix": RIG_SUFFIX,
        "rig": "parametric quadruped, 21 bones (pelvis/spine_01..03/neck_01/head/"
               "tail_01..02/upperarm|lowerarm|hand_l|r/thigh|calf|foot_l|r)",
        "records": records,
        "summary": summarize(records),
    }
    try:
        directory = os.path.dirname(os.path.abspath(report_path))
        if directory and not os.path.isdir(directory):
            os.makedirs(directory, exist_ok=True)
        with open(report_path, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, indent=2, ensure_ascii=False)
        log("\n[REPORT] %s" % report_path)
    except Exception as exc:
        log_exception("[WARN] Report konnte nicht geschrieben werden", exc)


def print_summary(records):
    ok = [record for record in records if record["status"] == "OK"]
    log("\n" + "=" * 78)
    log("ZUSAMMENFASSUNG")
    log("=" * 78)
    for record in records:
        detail = record["status"]
        if record["status"] == "OK":
            detail += " | %s | %d Bones | %.1f %% Weights | Achse %s (Kopf %s) | %.1fs" % (
                record["bind_method"], record["bones"], record["weights"] * 100.0,
                record["body_axis"], "max" if record["head_at_max"] else "min",
                record["seconds"])
        elif record["error"]:
            detail += " | %s" % record["error"]
        elif record["seconds"]:
            detail += " | %.1fs" % record["seconds"]
        log("  %-34s %s" % (record["file"][:34], detail))

    log("")
    log("Erfolgreich geriggt (%d):" % len(ok))
    if not ok:
        log("  - keine")
    for record in ok:
        log("  - %s" % os.path.basename(record["output"]))
    log("")
    log("Status-Verteilung: %s" % json.dumps(summarize(records), ensure_ascii=False))


def run(options):
    files = collect_files(options)
    log("[INFO] Quellordner: %s" % options["dir"])
    log("[INFO] Gefundene ungeriggte Tier-Modelle: %d" % len(files))
    for name in files:
        log("  - %s" % name)

    if options["dry_run"]:
        log("[DRY-RUN] Kein Rigging ausgefuehrt.")
        return 0
    if not files:
        return 0

    records = []
    total_started = time.time()
    for name in files:
        records.append(process_animal(os.path.join(options["dir"], name), options))

    print_summary(records)
    write_report(options["report"], records, options)
    log("[TIME] Gesamtdauer %.1f s" % (time.time() - total_started))

    failures = [record for record in records if record["status"].startswith("FAILED")]
    return 1 if failures else 0


def main():
    options = parse_args()
    try:
        return run(options)
    except Exception as exc:
        log_exception("[FATAL]", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())

