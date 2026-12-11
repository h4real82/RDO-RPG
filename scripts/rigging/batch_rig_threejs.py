"""Batch-Rigger fuer Three.js-taugliche GLB-NPCs (headless, Blender 3.2.2).

Riggt jedes noch nicht geriggte GLB aus SOURCE_DIR mit einem Rigify-Human-Metarig,
bindet die Meshes per Bone-Heat-Autoweighting und exportiert eine Three.js-
kompatible GLB (Skin, max. 4 Weights pro Vertex).

Bindungs-Fallback-Kette (in dieser Reihenfolge):
  1. ARMATURE_AUTO        Bone-Heat auf dem Original-Mesh
  2. PROXY_TRANSFER       Heat auf dezimiertem Proxy + Data-Transfer zurueck
  3. DISTANCE_SKIN        KD-Tree-Distanzgewichtung (deterministisch, immer erfolgreich)
  4. ARMATURE_ENVELOPE    Blender-Envelopes
  5. RIGID                ein Bone, 100 % Gewicht (letzter Ausweg)

Aufruf mit dem gebuendelten Blender des Projekts:

  & 'D:\\Projects\\RDO-RPG\\apps\\tools\\Blender\\blender-3.2.2-windows-x64\\blender.exe' `
      --background --python-exit-code 1 `
      --python D:\\Projects\\RDO-RPG\\batch_rig_threejs.py `
      -- [--dir <pfad>] [--only <dateiname>] [--limit <n>] [--overwrite] `
         [--force-rig] [--dry-run] [--report <json-pfad>]

Hinweis zu den Rigify-Operatoren (wichtig fuer Blender 3.2.2):
  Rigify erzeugt seine Metarig-Operatoren dynamisch aus den Modulen in
  `scripts/addons/rigify/metarigs`. Diese Blender-Version liefert dort nur
  `human.py` aus, also existiert ausschliesslich
  `bpy.ops.object.armature_human_metarig_add`.
  `armature_basic_human_add` und `armature_basic_quadruped_add` gibt es in 3.2.2
  nicht, der Aufruf wuerde eine AttributeError werfen und lautlos auf
  `bpy.ops.object.armature_add()` (1 Bone) zurueckfallen. Das Skript prueft
  deshalb echte Fallback-Ketten und protokolliert, welcher Operator gegriffen hat.
"""

import json
import os
import sys
import time
import traceback

import bpy
import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

SOURCE_DIR = r"D:\Projects\RDO-RPG\data\runtime\NPC"
RIG_SUFFIX = "_rigged.glb"
DEFAULT_REPORT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "batch_rig_report.json")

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
    """Leert die Szene vollstaendig, damit 60-MB-Importe keinen Speicher stapeln."""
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


def enable_rigify():
    """Rigify aktivieren. Liefert True, wenn die Metarig-Operatoren nutzbar sind."""
    try:
        if "rigify" not in bpy.context.preferences.addons:
            bpy.ops.preferences.addon_enable(module="rigify")
    except Exception as exc:
        log("[WARN] Rigify konnte nicht aktiviert werden: %s" % exc)
    return "armature_human_metarig_add" in dir(bpy.ops.object)


def select_only(objects, active=None):
    """Defensive Auswahl: alles abwaehlen, dann die uebergebenen Objekte selektieren."""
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


def mesh_bounds(meshes):
    """Welt-Bounding-Box ueber alle Meshes."""
    xs, ys, zs = [], [], []
    for obj in meshes:
        matrix = obj.matrix_world
        for corner in obj.bound_box:
            world = matrix @ Vector(corner)
            xs.append(world.x)
            ys.append(world.y)
            zs.append(world.z)
    if not zs:
        return None
    return {
        "min_x": min(xs), "max_x": max(xs),
        "min_y": min(ys), "max_y": max(ys),
        "min_z": min(zs), "max_z": max(zs),
        "center_x": (min(xs) + max(xs)) / 2.0,
        "center_y": (min(ys) + max(ys)) / 2.0,
        "height": max(zs) - min(zs),
        "width": max(xs) - min(xs),
        "depth": max(ys) - min(ys),
    }


# ---------------------------------------------------------------------------
# Mesh-Vorbereitung
# ---------------------------------------------------------------------------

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
        # Instanzierte Meshes (z. B. "medieval knight") blockieren transform_apply.
        bpy.ops.object.make_single_user(object=True, obdata=True)
    except Exception as exc:
        log("[WARN] make_single_user fehlgeschlagen: %s" % exc)

    select_only(meshes)
    try:
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    except Exception as exc:
        log("[WARN] transform_apply fehlgeschlagen: %s" % exc)

    # Leere/Kameras/Lichter der Import-Hierarchie entfernen (sauberer Three.js-Export).
    leftovers = [obj for obj in bpy.context.scene.objects
                 if obj.type in {'EMPTY', 'LIGHT', 'CAMERA'}]
    if leftovers:
        try:
            select_only(leftovers)
            bpy.ops.object.delete()
        except Exception as exc:
            log("[WARN] Scaffolding-Objekte konnten nicht entfernt werden: %s" % exc)


def mesh_stats(meshes):
    return {
        "meshes": len(meshes),
        "vertices": sum(len(obj.data.vertices) for obj in meshes),
        "polygons": sum(len(obj.data.polygons) for obj in meshes),
        "materials": len({slot.material.name for obj in meshes
                          for slot in obj.material_slots if slot.material}),
    }


# ---------------------------------------------------------------------------
# Rig erzeugen und an das Mesh anpassen
# ---------------------------------------------------------------------------

HUMAN_RIG_OPERATORS = (
    "armature_human_metarig_add",
    "armature_basic_human_metarig_add",
    "armature_basic_human_add",
)
QUADRUPED_RIG_OPERATORS = (
    "armature_basic_quadruped_metarig_add",
    "armature_horse_metarig_add",
    "armature_wolf_metarig_add",
    "armature_basic_quadruped_add",
)


def is_horse(filename):
    lowered = filename.lower()
    return "horse" in lowered or "quad" in lowered


def call_rig_operator(candidates):
    """Probiert die Kandidaten der Reihe nach und liefert (operator, armature)."""
    available = dir(bpy.ops.object)
    for name in candidates:
        if name not in available:
            log("  [info] Operator object.%s in dieser Blender-Version nicht vorhanden" % name)
            continue
        try:
            getattr(bpy.ops.object, name)()
        except Exception as exc:
            log("  [warn] object.%s fehlgeschlagen: %s" % (name, exc))
            continue
        armature = bpy.context.view_layer.objects.active
        if armature and armature.type == 'ARMATURE':
            return name, armature
        log("  [warn] object.%s lieferte kein Armature-Objekt" % name)
    return "", None


def create_fallback_armature():
    """Letzter Ausweg: generisches Ein-Bone-Armature (Rigid-Bind)."""
    try:
        bpy.ops.object.armature_add()
    except Exception as exc:
        log("[WARN] armature_add fehlgeschlagen: %s" % exc)
        return None
    armature = bpy.context.view_layer.objects.active
    if armature and armature.type == 'ARMATURE':
        return armature
    return None


def rig_bounds(armature):
    """Bounding-Box des Rig-Skeletts in Weltkoordinaten (ohne depsgraph-Abhaengigkeit)."""
    bpy.context.view_layer.update()
    matrix = armature.matrix_world
    xs, ys, zs = [], [], []
    for bone in armature.data.bones:
        for point in (bone.head_local, bone.tail_local):
            world = matrix @ point
            xs.append(world.x)
            ys.append(world.y)
            zs.append(world.z)
    if not zs:
        return None
    return {
        "min_z": min(zs), "max_z": max(zs),
        "center_x": (min(xs) + max(xs)) / 2.0,
        "center_y": (min(ys) + max(ys)) / 2.0,
        "height": max(zs) - min(zs),
    }


def fit_rig(armature, bounds):
    """Rig uniform auf Mesh-Hoehe skalieren und an Fuesse/Koerpermitte ausrichten."""
    rig = rig_bounds(armature)
    if rig is None or bounds is None or rig["height"] <= 1e-6 or bounds["height"] <= 1e-6:
        log("  [warn] Rig-/Mesh-Hoehe nicht bestimmbar, Skalierung uebersprungen")
        return 1.0

    scale = bounds["height"] / rig["height"]
    armature.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    armature.location = (
        bounds["center_x"] - rig["center_x"] * scale,
        bounds["center_y"] - rig["center_y"] * scale,
        bounds["min_z"] - rig["min_z"] * scale,
    )
    try:
        select_only([armature], armature)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    except Exception as exc:
        log("[WARN] transform_apply auf Rig fehlgeschlagen: %s" % exc)
    bpy.context.view_layer.update()
    log("  [info] Rig skaliert mit Faktor %.5f (Rig %.3f -> Mesh %.3f)"
        % (scale, rig["height"], bounds["height"]))
    return scale


def mark_deform_bones(armature):
    for bone in armature.data.bones:
        bone.use_deform = True


# ---------------------------------------------------------------------------
# Bindung
# ---------------------------------------------------------------------------

def clear_binding(meshes):
    """Bestehende Armature-Modifier / Vertex-Gruppen entfernen, damit Fallbacks greifen."""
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
    """Stichprobe: Anteil der Vertices mit mindestens einer Gewichtung."""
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


def ensure_rigid_bone(armature, bounds):
    """Stellt sicher, dass das Rig mindestens einen Bone hat; liefert dessen Namen."""
    if armature.data.bones:
        return armature.data.bones[0].name
    select_only([armature], armature)
    try:
        bpy.ops.object.mode_set(mode='EDIT')
        edit_bones = armature.data.edit_bones
        bone = edit_bones.new("Root")
        bone.head = (bounds["center_x"], bounds["center_y"], bounds["min_z"])
        bone.tail = (bounds["center_x"], bounds["center_y"], bounds["max_z"])
        bpy.ops.object.mode_set(mode='OBJECT')
    except Exception as exc:
        log("[WARN] Rigid-Bone konnte nicht erzeugt werden: %s" % exc)
        if armature.data.edit_bones and bpy.context.object.mode != 'OBJECT':
            bpy.ops.object.mode_set(mode='OBJECT')
        return armature.data.bones[0].name if armature.data.bones else ""
    return armature.data.bones[0].name


def bind_rigid(armature, meshes, bounds):
    """Letzter Fallback: 100 % Gewicht auf einen Bone (Mesh folgt dem Rig starr)."""
    bone_name = ensure_rigid_bone(armature, bounds)
    if not bone_name:
        return ""
    for obj in meshes:
        count = len(obj.data.vertices)
        if count == 0:
            continue
        group = obj.vertex_groups.new(name=bone_name)
        group.add(list(range(count)), 1.0, 'REPLACE')
        obj.parent = armature
        obj.matrix_parent_inverse = armature.matrix_world.inverted()
        modifier = obj.modifiers.new(name="Armature", type='ARMATURE')
        modifier.object = armature
    return bone_name


def attach_armature(armature, meshes):
    """Meshes an das Rig haengen, ohne Gewichte neu zu berechnen."""
    for obj in meshes:
        obj.parent = armature
        obj.matrix_parent_inverse = armature.matrix_world.inverted()
        has_modifier = any(mod.type == 'ARMATURE' and mod.object == armature
                           for mod in obj.modifiers)
        if not has_modifier:
            modifier = obj.modifiers.new(name="Armature", type='ARMATURE')
            modifier.object = armature


def make_skin_proxy(obj, bounds, target_faces=18000):
    """Dupliziert das Mesh, dezimiert es und schweisst Doppelpunkte an.

    Bone-Heat scheitert auf dichten Scan-Meshes; auf dem aufgeraeumten Proxy
    findet es meist eine Loesung, deren Gewichte per Data-Transfer zurueckfliessen.
    """
    proxy = obj.copy()
    proxy.data = obj.data.copy()
    proxy.name = obj.name + "_skinproxy"
    bpy.context.scene.collection.objects.link(proxy)

    faces = max(1, len(proxy.data.polygons))
    ratio = min(1.0, float(target_faces) / float(faces))
    if ratio < 1.0:
        select_only([proxy], proxy)
        modifier = proxy.modifiers.new(name="SkinProxyDecimate", type='DECIMATE')
        modifier.decimate_type = 'COLLAPSE'
        modifier.ratio = ratio
        try:
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        except Exception as exc:
            log("  [warn] Decimate auf Proxy fehlgeschlagen: %s" % exc)
            proxy.modifiers.remove(modifier)

    merge_distance = max(1e-5, bounds["height"] * 0.0005)
    try:
        mesh = bmesh.new()
        mesh.from_mesh(proxy.data)
        bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=merge_distance)
        mesh.to_mesh(proxy.data)
        mesh.free()
        proxy.data.update()
    except Exception as exc:
        log("  [warn] remove_doubles auf Proxy fehlgeschlagen: %s" % exc)

    log("  [info] Skin-Proxy fuer %s: %d Faces -> %d Faces"
        % (obj.name, faces, len(proxy.data.polygons)))
    return proxy


def bind_proxy_transfer(armature, meshes, bounds):
    """Heat-Weighting auf dezimierten Proxies, Gewichte per Data-Transfer zurueck."""
    proxies = []
    pairs = []
    try:
        for obj in meshes:
            if len(obj.data.vertices) < 2000:
                continue
            proxy = make_skin_proxy(obj, bounds)
            proxies.append(proxy)
            pairs.append((obj, proxy))
        if not pairs:
            return 0.0

        select_only(proxies + [armature], armature)
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        proxy_coverage, checked, assigned = weight_coverage(proxies, 200)
        log("  [info] Proxy-Heat-Abdeckung: %.1f %% (%d/%d)"
            % (proxy_coverage * 100.0, assigned, checked))
        if proxy_coverage < 0.80:
            log("  [warn] Proxy-Heat unbrauchbar, Transfer uebersprungen")
            return 0.0

        for original, proxy in pairs:
            modifier = original.modifiers.new(name="WeightTransfer", type='DATA_TRANSFER')
            modifier.object = proxy
            modifier.use_vert_data = True
            modifier.data_types_verts = {'VGROUP_WEIGHTS'}
            modifier.vert_mapping = 'POLYINTERP_NEAREST'
            modifier.layers_vgroup_select_src = 'ALL'
            modifier.layers_vgroup_select_dst = 'NAME'
            select_only([original], original)
            try:
                bpy.ops.object.datalayout_transfer(modifier=modifier.name)
                bpy.ops.object.modifier_apply(modifier=modifier.name)
            except Exception as exc:
                log("  [warn] Weight-Transfer fehlgeschlagen fuer %s: %s"
                    % (original.name, exc))
                if modifier.name in [m.name for m in original.modifiers]:
                    original.modifiers.remove(modifier)
    finally:
        for proxy in proxies:
            try:
                bpy.data.objects.remove(proxy, do_unlink=True)
            except Exception:
                pass

    for obj in meshes:
        for modifier in [m for m in obj.modifiers if m.type == 'ARMATURE']:
            obj.modifiers.remove(modifier)
        obj.parent = None
    attach_armature(armature, meshes)
    coverage, checked, assigned = weight_coverage(meshes)
    log("  [info] Transfer-Abdeckung: %.1f %% (%d/%d)"
        % (coverage * 100.0, assigned, checked))
    return coverage


BODY_BONE_KEYWORDS = (
    "root", "pelvis", "hip", "spine", "chest", "waist", "neck", "head",
    "shoulder", "clavicle", "upper_arm", "upperarm", "forearm", "lowerarm",
    "hand", "thigh", "calf", "shin", "foot", "toe", "ball", "breast",
)


def skin_bone_names(armature):
    """Nur Koerper-Bones fuer das Distanz-Skinning (keine Gesichts-/Fingerknochen)."""
    names = []
    for bone in armature.data.bones:
        lowered = bone.name.lower()
        if any(keyword in lowered for keyword in BODY_BONE_KEYWORDS):
            names.append(bone.name)
    if not names:
        names = [bone.name for bone in armature.data.bones]
    return names


def bind_distance_skin(armature, meshes, bounds, max_influences=4, quantize=200):
    """Deterministisches Skin-Fallback: Gewicht aus Abstand zu Bone-Segmenten.

    Bone-Heat und Envelope versagen auf dichten, nicht-manifold Scan-Meshes.
    Hier werden die Koerper-Bones in Punkte abgetastet, ein KD-Tree gebaut und
    jedem Vertex die naechsten Bone-Punkte als normalisierte Gewichte zugewiesen.
    """
    bone_names = skin_bone_names(armature)
    if not bone_names:
        return 0.0

    matrix = armature.matrix_world
    spacing = max(0.005, bounds["height"] * 0.02)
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
                normalized = weight / total
                quantized = int(round(normalized * quantize))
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


def bind_meshes(armature, meshes, bounds):
    """Bindet die Meshes mit Fallback-Kette. Liefert (Methode, Coverage, Versuche)."""
    attempts = []

    # 1) Bone-Heat-Autoweighting auf dem Original-Mesh
    heat_coverage = 0.0
    clear_binding(meshes)
    select_only(meshes + [armature], armature)
    try:
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        coverage, checked, assigned = weight_coverage(meshes)
        heat_coverage = coverage
        attempts.append("AUTO(%.0f%% %d/%d)" % (coverage * 100.0, assigned, checked))
        if coverage >= 0.90:
            return "ARMATURE_AUTO", coverage, attempts
        log("  [warn] Bone-Heat-Autoweighting unvollstaendig: %.1f %% abgedeckt"
            % (coverage * 100.0))
    except Exception as exc:
        log("  [warn] Auto-Weighting fehlgeschlagen: %s" % exc)
        attempts.append("AUTO(failed)")

    # 2) Heat auf dezimiertem Proxy + Weight-Transfer auf das Original.
    #    Nur sinnvoll, wenn Heat ueberhaupt Loesungen fand: bei 0 % scheitert
    #    der Proxy-Heat auf denselben (nur groeberen) Oberflaechen ebenfalls.
    if heat_coverage > 0.0:
        clear_binding(meshes)
        try:
            coverage = bind_proxy_transfer(armature, meshes, bounds)
            attempts.append("PROXY(%.0f%%)" % (coverage * 100.0))
            if coverage >= 0.90:
                return "PROXY_TRANSFER", coverage, attempts
        except Exception as exc:
            log("[WARN] Proxy-Transfer fehlgeschlagen: %s" % exc)
            attempts.append("PROXY(failed)")
    else:
        log("  [info] Heat lieferte 0 % - Proxy-Transfer uebersprungen")

    # 3) Deterministisches Distanz-Skinning (KD-Tree)
    clear_binding(meshes)
    try:
        coverage = bind_distance_skin(armature, meshes, bounds)
        attempts.append("DISTANCE(%.0f%%)" % (coverage * 100.0))
        if coverage >= 0.90:
            return "DISTANCE_SKIN", coverage, attempts
    except Exception as exc:
        log("[WARN] Distanz-Skinning fehlgeschlagen: %s" % exc)
        attempts.append("DISTANCE(failed)")

    # 4) Envelope-Weighting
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

    # 5) Rigid-Bind als letzter Ausweg
    clear_binding(meshes)
    bone_name = bind_rigid(armature, meshes, bounds)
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
    """Liest den JSON-Chunk einer GLB und liefert Skin-/Node-Kennzahlen."""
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


def scene_is_rigged():
    """True, wenn der Import bereits ein Skelett mit gewichteten Meshes enthaelt."""
    armatures = [obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE']
    if not armatures:
        return False
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        has_modifier = any(mod.type == 'ARMATURE' for mod in obj.modifiers)
        if has_modifier and len(obj.vertex_groups) > 0:
            return True
    return any(len(obj.vertex_groups) > 0
               for obj in bpy.context.scene.objects if obj.type == 'MESH')


# ---------------------------------------------------------------------------
# Einzeldatei
# ---------------------------------------------------------------------------

def process_file(filepath, options):
    filename = os.path.basename(filepath)
    directory = os.path.dirname(filepath)
    output_path = os.path.join(directory, build_output_name(filename))
    record = {
        "file": filename,
        "status": "",
        "output": "",
        "rig_operator": "",
        "bind_method": "",
        "weights": 0.0,
        "bones": 0,
        "vertices": 0,
        "meshes": 0,
        "height": 0.0,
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
    log("\n[START] Verarbeite: %s" % filename)
    try:
        clean_scene()
        if not enable_rigify():
            log("  [info] Rigify-Metarig-Operatoren nicht verfuegbar, Fallback-Kette aktiv")

        bpy.ops.import_scene.gltf(filepath=filepath)

        meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        if not meshes:
            record["status"] = "FAILED_NO_MESH"
            log("[WARN] Keine Meshes gefunden in %s" % filename)
            return record

        if scene_is_rigged() and not options["force_rig"]:
            record["status"] = "SKIP_ALREADY_RIGGED"
            record["meshes"] = len(meshes)
            record["vertices"] = sum(len(obj.data.vertices) for obj in meshes)
            record["bones"] = sum(len(obj.data.bones)
                                  for obj in bpy.context.scene.objects
                                  if obj.type == 'ARMATURE')
            log("  [info] Bereits geriggt (Skelett + Vertex-Gruppen vorhanden), "
                "uebersprungen. Mit --force-rig neu riggen.")
            return record

        prepare_meshes(meshes)
        meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        if not meshes:
            record["status"] = "FAILED_NO_MESH"
            log("[WARN] Nach der Vorbereitung sind keine Meshes uebrig")
            return record

        bounds = mesh_bounds(meshes)
        if bounds is None:
            record["status"] = "FAILED_NO_BOUNDS"
            log("[WARN] Keine Bounding-Box ermittelbar")
            return record

        stats = mesh_stats(meshes)
        record.update({
            "meshes": stats["meshes"],
            "vertices": stats["vertices"],
            "height": round(bounds["height"], 4),
        })
        log("  [info] %d Mesh(es), %d Vertices, Hoehe %.3f, Breite %.3f, Tiefe %.3f"
            % (stats["meshes"], stats["vertices"], bounds["height"],
               bounds["width"], bounds["depth"]))

        candidates = QUADRUPED_RIG_OPERATORS if is_horse(filename) else HUMAN_RIG_OPERATORS
        operator_name, armature = call_rig_operator(candidates)
        if armature is None:
            log("  [warn] Kein Metarig-Operator erfolgreich, nutze generisches Armature")
            armature = create_fallback_armature()
            operator_name = "armature_add(fallback)"
        if armature is None:
            record["status"] = "FAILED_NO_ARMATURE"
            return record

        armature.name = "Armature_Root"
        armature.data.name = "Armature_Root"
        record["rig_operator"] = operator_name
        mark_deform_bones(armature)
        fit_rig(armature, bounds)

        bind_method, coverage, attempts = bind_meshes(armature, meshes, bounds)
        record["bind_method"] = bind_method
        record["weights"] = round(coverage, 4)
        record["bones"] = len(armature.data.bones)
        log("  [info] Bind-Methode: %s (Versuche: %s), Bones: %d, Abdeckung %.1f %%"
            % (bind_method, " -> ".join(attempts) or "n/a",
               len(armature.data.bones), coverage * 100.0))

        if not armature.data.bones:
            record["status"] = "FAILED_NO_BONES"
            return record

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
            % (output_path, details["skins"], details["joints"], details["bytes"] // 1024))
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


def write_report(report_path, records, options):
    payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "source_dir": options["dir"],
        "rig_suffix": RIG_SUFFIX,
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


def summarize(records):
    summary = {}
    for record in records:
        summary[record["status"]] = summary.get(record["status"], 0) + 1
    return summary


def print_summary(records):
    ok = [record for record in records if record["status"] == "OK"]
    log("\n" + "=" * 78)
    log("ZUSAMMENFASSUNG")
    log("=" * 78)
    for record in records:
        detail = record["status"]
        if record["status"] == "OK":
            detail += " | %s | %s | %d Bones | %.1f %% Weights | %.1fs" % (
                record["rig_operator"], record["bind_method"],
                record["bones"], record["weights"] * 100.0, record["seconds"])
        elif record["error"]:
            detail += " | %s" % record["error"]
        elif record["seconds"]:
            detail += " | %.1fs" % record["seconds"]
        log("  %-50s %s" % (record["file"][:50], detail))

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
    log("[INFO] Gefundene ungeriggte GLBs: %d" % len(files))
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
        records.append(process_file(os.path.join(options["dir"], name), options))

    print_summary(records)
    write_report(options["report"], records, options)
    log("[TIME] Gesamtdauer %.1f s" % (time.time() - total_started))

    failures = [record for record in records
                if record["status"].startswith("FAILED")]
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

