#!/usr/bin/env python3
"""
tools/process_ymap_assets.py
===================================================================
RDO-RPG Ground Truth YMAP & YTYP Processor & Obsidian Graph Generator
===================================================================
1. Reads all .ymap and .ymap.xml files from 'data/raw/ymap/' (Exterior + MILO anchors)
2. Reads all .ytyp and .ytyp.xml files from 'data/raw/ymap/' (Archetypes + Interior MILOs)
3. Resolves Joaat Hex Hashes (0x...) to human-readable names where known.
4. Calculates absolute world positions for all interior props inside MILO buildings.
5. Outputs:
   - 'data/needed_models_valentine.txt': clean categorized list of models to export from OpenIV (.ydr)
   - 'data/needed_textures_valentine.txt': clean sorted list of texture packages (.ytd)
   - 'data/valentine_placements.json': structured ground-truth placements (exterior + interior)
   - 'docs/Obsidian/RDO-RPG/World_Assets/': automated Markdown notes with Wikilinks for Obsidian Graph View!
"""

import os
import sys
import glob
import json
import re
import math
import xml.etree.ElementTree as ET
from typing import Dict, List, Any, Set, Tuple

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
YMAP_INPUT_DIR = os.path.join(PROJECT_ROOT, "data", "raw", "ymap")
MODELS_RAW_DIR = os.path.join(PROJECT_ROOT, "data", "raw", "models")
MODELS_GLB_DIR = os.path.join(PROJECT_ROOT, "data", "processed", "models_glb")
TEXTURES_RAW_DIR = os.path.join(PROJECT_ROOT, "data", "raw", "textures")

OUTPUT_MODELS_TXT = os.path.join(PROJECT_ROOT, "data", "needed_models_valentine.txt")
OUTPUT_TEXTURES_TXT = os.path.join(PROJECT_ROOT, "data", "needed_textures_valentine.txt")
OUTPUT_PLACEMENTS_JSON = os.path.join(PROJECT_ROOT, "data", "valentine_placements.json")
OBSIDIAN_ASSETS_DIR = os.path.join(PROJECT_ROOT, "docs", "Obsidian", "RDO-RPG", "World_Assets")

# Jean Röpke CRS Standards for Minimap & Three.js Alignment
CRS_SCALE = 0.01552
CRS_LAT_OFFSET = -63.6
CRS_LNG_OFFSET = 111.29

def game_to_leaflet(gx: float, gy: float) -> Tuple[float, float]:
    lat = round(CRS_SCALE * gy + CRS_LAT_OFFSET, 4)
    lng = round(CRS_SCALE * gx + CRS_LNG_OFFSET, 4)
    return lat, lng

def joaat(s: str) -> str:
    """Jenkins One-At-A-Time hash used by Rockstar Games (RAGE engine)."""
    h = 0
    for b in s.lower().encode("utf-8"):
        h = (h + b) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h = (h ^ (h >> 6)) & 0xffffffff
    h = (h + (h << 3)) & 0xffffffff
    h = (h ^ (h >> 11)) & 0xffffffff
    h = (h + (h << 15)) & 0xffffffff
    return f"0x{h:08x}"

def quat_rotate(q: List[float], v: List[float]) -> List[float]:
    """Rotate 3D vector v by quaternion q = [x, y, z, w]."""
    qx, qy, qz, qw = q
    vx, vy, vz = v
    t0 = 2.0 * (qy * vz - qz * vy)
    t1 = 2.0 * (qz * vx - qx * vz)
    t2 = 2.0 * (qx * vy - qy * vx)
    return [
        vx + qw * t0 + (qy * t2 - qz * t1),
        vy + qw * t1 + (qz * t0 - qx * t2),
        vz + qw * t2 + (qx * t1 - qy * t0)
    ]

def quat_mult(q1: List[float], q2: List[float]) -> List[float]:
    """Multiply two quaternions [x, y, z, w]."""
    x1, y1, z1, w1 = q1
    x2, y2, z2, w2 = q2
    return [
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2
    ]

# Built-in Dictionary of known Valentine building and MLO names
KNOWN_HASH_TO_NAME: Dict[str, str] = {
    "0x1c980cbe": "val_bank",
    "0x0e064189": "val_bank_lod",
    "0x6bd929a0": "val_bank_int_main",
    "0x5f177b3a": "val_carriagehouse_int",
    "0xcc6b70f1": "val_doctor_int",
    "0x64515c59": "val_gallows",
    "0xf7eed0b6": "val_gallows_lod",
    "0x9f5729f9": "val_genstore",
    "0x9b527830": "val_genstore_ext",
    "0xe6b5cea5": "val_gunsmith_ext",
    "0x0672cedc": "val_gunsmith_int_main",
    "0x66f10c46": "val_gunsmith_lod",
    "0xf4edb2c5": "val_hotel_ext",
    "0x7e4661d6": "val_hotel_int_main",
    "0xb37dfe56": "val_hotel_lod",
    "0x9e891eb4": "val_jail_int",
    "0xbc0a409e": "val_magiclantern_int",
    "0x32142114": "val_res_01_f_int",
    "0x4c624024": "val_res_a_int",
    "0x7078b8c7": "val_saloon2",
    "0xde51bb91": "val_saloon2_int",
    "0x136c55a0": "val_saloon2_lod",
    "0x7378fec9": "val_saloon_int",
    "0xe56deb03": "val_stable_int",
    "0x7e99420a": "val_trainstn_int"
}

# Generate candidate hash lookups dynamically
_prefixes = ['val_', 'p_val_', 's_val_', 'mp_val_', 'p_', 's_', 'w_', 'v_']
_roots = [
    'bank', 'hotel', 'saloon', 'saloon2', 'gunsmith', 'doctor', 'jail', 'trainstn', 'station', 'stable', 'stables',
    'barn', 'livery', 'liverybarn', 'genstore', 'generalstore', 'church', 'sheriff', 'cinema', 'theater', 'magiclantern',
    'carriage', 'carriagehouse', 'res_a', 'res_b', 'res_c', 'res_01', 'res_02', 'res_03', 'res_01_f', 'res_02_b',
    'butcher', 'blacksmith', 'auction', 'auctionyard', 'gallows', 'outhouse', 'windmill', 'watertower', 'tent',
    'corral', 'fence', 'boardwalk', 'sign', 'post', 'bench', 'lamp', 'light', 'lantern', 'barrel',
    'crate', 'wagon', 'cart', 'stagecoach', 'hitch', 'hitchingpost', 'water_trough', 'trough', 'chimney',
    'roof', 'steps', 'porch', 'door', 'window', 'awning', 'board', 'wood', 'debris', 'hay', 'coffin', 'grave',
    'manure', 'mud', 'track', 'rail', 'platform', 'stairs', 'clock', 'counter', 'bar', 'table', 'chair'
]
_suffixes = [
    '', '_lod', '_slod', '_slod2', '_slod3', '_slod4', '_int', '_ext', '_main', '_roof', '_steps', '_porch',
    '_door', '_door_01', '_door_02', '_door_l', '_door_r', '_col', '_shell', '_01', '_02', '_03', '_04', '_05',
    '_a', '_b', '_c', '_d', '_e', '_f', '_g', '_lod1', '_lod2', '_lod3', '_lod_01', '_lod_02', '_lod_03',
    '_01_lod', '_02_lod', '_03_lod', '_a_lod', '_b_lod', '_c_lod', '_int_main', '_ext_main', '_main_milo'
]
for _p in _prefixes:
    for _r in _roots:
        for _s in _suffixes:
            _w = f"{_p}{_r}{_s}"
            _h = joaat(_w)
            if _h not in KNOWN_HASH_TO_NAME:
                KNOWN_HASH_TO_NAME[_h] = _w

def resolve_model_name(hash_or_name: str) -> str:
    clean = hash_or_name.strip().lower()
    return KNOWN_HASH_TO_NAME.get(clean, clean)

def parse_xml_ytyp(filepath: str) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, List[Dict[str, Any]]], Set[str]]:
    """
    Parse openFormats / XML exported ytyp file:
    - Base archetypes (textures, physics, bb)
    - MLO definitions (contained entities with local coordinates)
    - All referenced texture dictionaries
    """
    archetypes: Dict[str, Dict[str, Any]] = {}
    mlo_defs: Dict[str, List[Dict[str, Any]]] = {}
    textures: Set[str] = set()

    try:
        tree = ET.parse(filepath)
        root = tree.getroot()
        items = root.findall(".//Item")
        
        for item in items:
            name_el = item.find("name")
            if name_el is None or not name_el.text:
                continue
            name = name_el.text.strip().lower()
            
            tex_el = item.find("textureDictionary")
            tex = tex_el.text.strip().lower() if tex_el is not None and tex_el.text else None
            if tex:
                textures.add(tex)
                
            phys_el = item.find("physicsDictionary")
            phys = phys_el.text.strip().lower() if phys_el is not None and phys_el.text else None
            
            bbmin_el = item.find("bbMin")
            bbmax_el = item.find("bbMax")
            bb_min = [float(bbmin_el.attrib.get(k, 0.0)) for k in ["x", "y", "z"]] if bbmin_el is not None else None
            bb_max = [float(bbmax_el.attrib.get(k, 0.0)) for k in ["x", "y", "z"]] if bbmax_el is not None else None
            
            archetypes[name] = {
                "textureDictionary": tex,
                "physicsDictionary": phys,
                "bbMin": bb_min,
                "bbMax": bb_max,
                "sourceFile": os.path.basename(filepath),
                "modelName": resolve_model_name(name)
            }

            # Check if this item is a CMloArchetypeDef containing interior entities
            if item.attrib.get("type") == "CMloArchetypeDef":
                interior_entities = []
                for ent_el in item.findall(".//entities/Item"):
                    arch_el = ent_el.find("archetypeName")
                    if arch_el is None or not arch_el.text:
                        continue
                    child_arch = arch_el.text.strip().lower()
                    pos_el = ent_el.find("position")
                    rot_el = ent_el.find("rotation")
                    c_pos = [float(pos_el.attrib.get(k, 0.0)) for k in ["x", "y", "z"]] if pos_el is not None else [0.0, 0.0, 0.0]
                    c_rot = [float(rot_el.attrib.get(k, 0.0)) for k in ["x", "y", "z", "w"]] if rot_el is not None else [0.0, 0.0, 0.0, 1.0]
                    s_xy_el = ent_el.find("scaleXY")
                    s_z_el = ent_el.find("scaleZ")
                    c_sxy = float(s_xy_el.attrib.get("value", 1.0)) if s_xy_el is not None and "value" in s_xy_el.attrib else 1.0
                    c_sz = float(s_z_el.attrib.get("value", 1.0)) if s_z_el is not None and "value" in s_z_el.attrib else 1.0

                    interior_entities.append({
                        "archetype": child_arch,
                        "modelName": resolve_model_name(child_arch),
                        "localPosition": c_pos,
                        "localRotation": c_rot,
                        "scale": [c_sxy, c_sxy, c_sz],
                        "sourceMlo": name
                    })
                mlo_defs[name] = interior_entities

    except Exception as e:
        print(f"⚠️ YTYP Parse Fehler bei {os.path.basename(filepath)}: {e}")
        
    return archetypes, mlo_defs, textures

def parse_xml_ymap(filepath: str) -> List[Dict[str, Any]]:
    """Parse openFormats / XML exported ymap."""
    entities = []
    try:
        tree = ET.parse(filepath)
        root = tree.getroot()
        
        items = root.findall(".//Item[@type='CEntityDef']")
        if not items:
            items = root.findall(".//Item[@type='CMloInstanceDef']")
        if not items:
            items = root.findall(".//Item")
        
        for item in items:
            archetype_el = item.find("archetypeName")
            if archetype_el is None or not archetype_el.text:
                continue
            
            archetype_name = archetype_el.text.strip().lower()
            
            # Position
            pos_el = item.find("position")
            pos = [0.0, 0.0, 0.0]
            if pos_el is not None:
                pos = [
                    float(pos_el.attrib.get("x", 0.0)),
                    float(pos_el.attrib.get("y", 0.0)),
                    float(pos_el.attrib.get("z", 0.0))
                ]
                
            # Rotation
            rot_el = item.find("rotation")
            rot = [0.0, 0.0, 0.0, 1.0]
            if rot_el is not None:
                rot = [
                    float(rot_el.attrib.get("x", 0.0)),
                    float(rot_el.attrib.get("y", 0.0)),
                    float(rot_el.attrib.get("z", 0.0)),
                    float(rot_el.attrib.get("w", 1.0))
                ]
                
            # Scale
            scale_xy_el = item.find("scaleXY")
            scale_z_el = item.find("scaleZ")
            s_xy = float(scale_xy_el.attrib.get("value", 1.0)) if scale_xy_el is not None and "value" in scale_xy_el.attrib else 1.0
            s_z = float(scale_z_el.attrib.get("value", 1.0)) if scale_z_el is not None and "value" in scale_z_el.attrib else 1.0
            
            is_mlo = item.attrib.get("type") == "CMloInstanceDef" or archetype_name in KNOWN_HASH_TO_NAME
            
            entities.append({
                "archetype": archetype_name,
                "modelName": resolve_model_name(archetype_name),
                "position": pos,
                "rotation": rot,
                "scale": [s_xy, s_xy, s_z],
                "sourceFile": os.path.basename(filepath),
                "isMloInstance": is_mlo,
                "isInterior": False
            })
    except Exception as e:
        print(f"⚠️ XML Parse Fehler bei {os.path.basename(filepath)}: {e}")
        
    return entities

def parse_regex_fallback(filepath: str) -> List[Dict[str, Any]]:
    """Regex fallback for malformed or semi-structured XML/text."""
    entities = []
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
            
        archetype_matches = re.finditer(r'<archetypeName>\s*([^<\s]+)\s*</archetypeName>', content)
        for m in archetype_matches:
            name = m.group(1).strip().lower()
            entities.append({
                "archetype": name,
                "modelName": resolve_model_name(name),
                "position": [0.0, 0.0, 0.0],
                "rotation": [0.0, 0.0, 0.0, 1.0],
                "scale": [1.0, 1.0, 1.0],
                "sourceFile": os.path.basename(filepath),
                "isMloInstance": False,
                "isInterior": False
            })
    except Exception as e:
        print(f"⚠️ Regex Parse Fehler bei {os.path.basename(filepath)}: {e}")
    return entities

def generate_obsidian_notes(entities: List[Dict[str, Any]], unique_models: Set[str], ytyp_data: Dict[str, Dict[str, Any]], unique_textures: Set[str]):
    """Generates interlinked Markdown notes in docs/Obsidian/RDO-RPG/World_Assets/"""
    os.makedirs(OBSIDIAN_ASSETS_DIR, exist_ok=True)
    
    # Collect texture to models mapping
    tex_to_models: Dict[str, List[str]] = {t: [] for t in unique_textures}
    for arch in unique_models:
        meta = ytyp_data.get(arch)
        if meta and meta.get("textureDictionary"):
            tex_dict = meta["textureDictionary"]
            if tex_dict not in tex_to_models:
                tex_to_models[tex_dict] = []
            tex_to_models[tex_dict].append(arch)
            
    # 1. Zone Master Note
    zone_note_path = os.path.join(OBSIDIAN_ASSETS_DIR, "Zone_Valentine.md")
    
    # Sort models by clear name if known
    sorted_models = sorted(list(unique_models), key=lambda x: (not resolve_model_name(x).startswith("val_"), resolve_model_name(x)))
    model_links = "\n".join([f"- [[ARCH_{m}|{resolve_model_name(m)}]] (`{m}`)" for m in sorted_models[:150]])
    if len(sorted_models) > 150:
        model_links += f"\n- ... *und {len(sorted_models) - 150} weitere Archetypen*"
        
    tex_links = "\n".join([f"- [[TEX_{t}|Textur: {t}]] ({len(tex_to_models[t])} Modelle)" for t in sorted(tex_to_models.keys())])
    
    zone_content = f"""---
title: "Zone Valentine Ground Truth"
type: zone
region: new_hanover
tags:
  - rdo/zone
  - rdo/zone/valentine
  - rdo/ground-truth
updated: 2026-10-07
total_models: {len(unique_models)}
total_textures: {len(unique_textures)}
total_instances: {len(entities)}
---

# 🤠 Zone Valentine: Ground Truth Asset Graph

Zentraler Knotenpunkt für alle aus OpenIV extrahierten Valentine-Assets (Modelle, Texturen & Placements).

## 📊 Metriken
- **Einzigartige Modell-Archetypen (YDR):** `{len(unique_models)}`
- **Erkannte Textur-Wörterbücher (YTD):** `{len(unique_textures)}`
- **Gesamte platzierte Instanzen (YMAP + MILO Interior):** `{len(entities)}`
- **CRS-Zentrum:** X: `-300.0`, Y: `750.0` (Three.js Welt-Z: `750.0`)

---

## 🎨 Zugehörige Textur-Archive (YTD / PNG)
{tex_links if tex_links else "*Keine Textur-Zuordnungen gefunden*"}

---

## 🏛️ Wichtigste Modell-Archetypen (YDR / GLB)
{model_links}

---

## 🔗 Verknüpfte Hubs & Navigation
- [[docs/Obsidian/Index|🏠 Vault Index]]
- [[docs/Obsidian/RDO-RPG/Planung/Kanban_Board|🎮 Entwicklungs-Kanban]]
- [[docs/Obsidian/Externe_Tasks/Planung/Kanban_Externe_Tasks|🛠️ Tooling-Kanban]]
- [[docs/Obsidian/Antigravity/Planung/Kanban_Prompts|📝 Prompt-Kanban]]
"""
    with open(zone_note_path, "w", encoding="utf-8") as f:
        f.write(zone_content)
        
    # 2. Individual Texture Dictionary Notes
    for tex_dict in sorted(unique_textures):
        models = tex_to_models.get(tex_dict, [])
        tex_note_name = f"TEX_{tex_dict}.md"
        tex_note_path = os.path.join(OBSIDIAN_ASSETS_DIR, tex_note_name)
        
        # Check if texture is exported
        has_png = False
        tex_dir_check = os.path.join(TEXTURES_RAW_DIR, tex_dict)
        if os.path.exists(tex_dir_check) or os.path.exists(os.path.join(TEXTURES_RAW_DIR, f"{tex_dict}.png")):
            has_png = True
            tex_status = "✅ PNGs vorhanden"
        else:
            tex_status = "🔴 Export aus OpenIV ausstehend (.ytd)"
            
        m_links = "\n".join([f"- [[ARCH_{m}|{resolve_model_name(m)}]] (`{m}`)" for m in sorted(models)]) if models else "*Wird von internen Sub-Archetypen genutzt*"
        
        tex_content = f"""---
title: "Texture: {tex_dict}"
type: asset/texture
texture_dict: "{tex_dict}"
zone: "[[Zone_Valentine|Valentine]]"
tags:
  - rdo/asset/texture
  - rdo/zone/valentine
models_count: {len(models)}
status: "{'ready' if has_png else 'needed'}"
updated: 2026-10-07
---

# 🎨 Textur-Archiv: `{tex_dict}` (.ytd)

- **Übergeordnete Zone:** [[Zone_Valentine|Valentine]]
- **Status:** {tex_status}
- **Verwendet von `{len(models)}` Modell-Archetypen**

---

## 🏛️ Verknüpfte Modelle
{m_links}
"""
        with open(tex_note_path, "w", encoding="utf-8") as f:
            f.write(tex_content)

    # Group entities by archetype
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for ent in entities:
        arch = ent["archetype"]
        if arch not in grouped:
            grouped[arch] = []
        grouped[arch].append(ent)
        
    # 3. Individual Model Archetype Notes (Generate for top archetypes and known buildings)
    for arch in sorted_models[:200]:
        clean_name = resolve_model_name(arch)
        note_name = f"ARCH_{arch}.md"
        note_path = os.path.join(OBSIDIAN_ASSETS_DIR, note_name)
        
        ydr_exists = os.path.exists(os.path.join(MODELS_RAW_DIR, f"{arch}.ydr")) or os.path.exists(os.path.join(MODELS_RAW_DIR, f"{clean_name}.ydr"))
        glb_exists = os.path.exists(os.path.join(MODELS_GLB_DIR, f"{arch}.glb")) or os.path.exists(os.path.join(MODELS_GLB_DIR, f"{clean_name}.glb"))
        
        if glb_exists:
            status_text = "✅ Fertig konvertiert (`.glb` aktiv)"
            status_tag = "converted"
        elif ydr_exists:
            status_text = "⏳ `.ydr` vorhanden (Wartet auf Blender-Konvertierung)"
            status_tag = "ydr_ready"
        else:
            status_text = "🔴 Export aus OpenIV ausstehend"
            status_tag = "needed"
            
        instances = grouped.get(arch, [])
        sample_rows = []
        for i, inst in enumerate(instances[:5]):
            px, py, pz = inst["position"]
            qx, qy, qz, qw = inst["rotation"]
            lat, lng = game_to_leaflet(px, py)
            origin_tag = f"Interior ({inst.get('sourceMlo', 'MILO')})" if inst.get("isInterior") else inst['sourceFile']
            sample_rows.append(f"| `{origin_tag}` | `[{px:.2f}, {py:.2f}, {pz:.2f}]` | `[{lat}, {lng}]` | `[{qx:.3f}, {qy:.3f}, {qz:.3f}, {qw:.3f}]` |")
            
        table_str = "\n".join(sample_rows) if sample_rows else "| - | Keine Positionsdaten | - | - |"
        if len(instances) > 5:
            table_str += f"\n| ... | *+{len(instances) - 5} weitere Instanzen auf der Map* | - | - |"
            
        meta = ytyp_data.get(arch, {})
        tex_dict = meta.get("textureDictionary")
        tex_ref = f"[[TEX_{tex_dict}|{tex_dict}]]" if tex_dict else "*Keine Angabe*"
        bb_min = meta.get("bbMin")
        bb_max = meta.get("bbMax")
        dim_str = f"Min: `{bb_min}`, Max: `{bb_max}`" if bb_min and bb_max else "*Keine BoundingBox definiert*"

        arch_content = f"""---
title: "Archetype: {clean_name}"
type: asset/model
archetype: "{arch}"
clean_name: "{clean_name}"
zone: "[[Zone_Valentine|Valentine]]"
tags:
  - rdo/asset/model
  - rdo/zone/valentine
  - rdo/status/{status_tag}
instances: {len(instances)}
status: "{status_tag}"
updated: 2026-10-07
---

# 🏛️ Modell: `{clean_name}` (`{arch}`)

- **Zone:** [[Zone_Valentine|Valentine]]
- **Klartext-Name:** `{clean_name}`
- **Joaat Hash:** `{arch}`
- **Status:** {status_text}
- **Instanzen in YMAP/Interior:** `{len(instances)}`
- **Zugehörige Textur (.ytd):** {tex_ref}
- **Dimensionen:** {dim_str}

---

## 📍 Platzierungen (Ground Truth Koordinaten)
| Quelle | Game Position [X, Y, Z] | Leaflet CRS [Lat, Lng] | Rotation [QX, QY, QZ, QW] |
|---|---|---|---|
{table_str}

---

## 🔗 Verknüpfungen (Obsidian Graph View)
- **Übergeordnete Zone:** [[Zone_Valentine|Valentine]]
- **Textur-Paket:** {tex_ref}
- **Roh-Modell (OpenIV):** `data/raw/models/{clean_name}.ydr`
- **Engine-Mesh:** `data/processed/models_glb/{clean_name}.glb`
"""
        with open(note_path, "w", encoding="utf-8") as f:
            f.write(arch_content)

def main():
    print("=" * 60)
    print("🚀 RDO-RPG YMAP & YTYP ASSET EXTRACTION PIPELINE")
    print("=" * 60)
    
    files = glob.glob(os.path.join(YMAP_INPUT_DIR, "*.*"))
    ymap_files = [f for f in files if (f.endswith(".ymap") or f.endswith(".xml") or ".ymap" in f) and "ytyp" not in f.lower() and not f.endswith(".txt")]
    ytyp_files = [f for f in files if "ytyp" in f.lower() and f.endswith(".xml")]
    
    print(f"📂 Gefundene YMAP-Dateien ({len(ymap_files)})")
    print(f"📂 Gefundene YTYP-Dateien ({len(ytyp_files)})")
    
    # 1. Parse YTYP Archetype Definitions and MLO Interior Containers
    ytyp_data: Dict[str, Dict[str, Any]] = {}
    mlo_definitions: Dict[str, List[Dict[str, Any]]] = {}
    ytyp_textures: Set[str] = set()
    
    for yf in ytyp_files:
        archs, mlos, texs = parse_xml_ytyp(yf)
        ytyp_data.update(archs)
        mlo_definitions.update(mlos)
        ytyp_textures.update(texs)
        
    print(f"🧩 Archetypen in YTYP definiert: {len(ytyp_data)}")
    print(f"🏢 Begehbare MLO-Interieurs erkannt: {len(mlo_definitions)} Gebäude")
    print(f"🎨 Textur-Wörterbücher in YTYP: {len(ytyp_textures)}")
    
    # 2. Parse YMAP Placements (Exterior & MLO instance anchors)
    exterior_entities: List[Dict[str, Any]] = []
    mlo_world_instances: Dict[str, Dict[str, Any]] = {}
    unique_models: Set[str] = set()
    
    for f in ymap_files:
        ents = parse_xml_ymap(f)
        if not ents:
            ents = parse_regex_fallback(f)
        for e in ents:
            exterior_entities.append(e)
            unique_models.add(e["archetype"])
            # Track MLO instances for world transformation of interior props
            if e["archetype"] in mlo_definitions:
                mlo_world_instances[e["archetype"]] = e

    print(f"✅ Extrahierte Außenbereich-Entitäten: {len(exterior_entities)}")
    print(f"🏢 Im YMAP verankerte MLO-Gebäude: {len(mlo_world_instances)}")

    # 3. Resolve Interior Props to Absolute World Coordinates
    interior_entities: List[Dict[str, Any]] = []
    for mlo_name, mlo_anchor in mlo_world_instances.items():
        mlo_pos = mlo_anchor["position"]
        mlo_rot = mlo_anchor["rotation"]
        child_props = mlo_definitions.get(mlo_name, [])
        
        for cp in child_props:
            # Transform local prop position & rotation to world space
            world_pos = quat_rotate(mlo_rot, cp["localPosition"])
            world_pos = [
                round(mlo_pos[0] + world_pos[0], 4),
                round(mlo_pos[1] + world_pos[1], 4),
                round(mlo_pos[2] + world_pos[2], 4)
            ]
            world_rot = [round(x, 6) for x in quat_mult(mlo_rot, cp["localRotation"])]
            
            ent_record = {
                "archetype": cp["archetype"],
                "modelName": cp["modelName"],
                "position": world_pos,
                "rotation": world_rot,
                "scale": cp["scale"],
                "sourceFile": mlo_anchor["sourceFile"],
                "sourceMlo": resolve_model_name(mlo_name),
                "isMloInstance": False,
                "isInterior": True
            }
            interior_entities.append(ent_record)
            unique_models.add(cp["archetype"])
            
    print(f"🛋️ Extrahierte Interior-Möbel & Props: {len(interior_entities)}")
    
    all_entities = exterior_entities + interior_entities
    print(f"🌟 Gesamte platzierte Objekte in Valentine: {len(all_entities)}")
    print(f"🎯 Einzigartige Modell-Archetypen insgesamt: {len(unique_models)}")

    # 4. Collect Textures
    all_textures = set(ytyp_textures)
    for m in unique_models:
        meta = ytyp_data.get(m)
        if meta and meta.get("textureDictionary"):
            all_textures.add(meta["textureDictionary"])
    print(f"🎨 Gesamte erkannte Textur-Wörterbücher (.ytd): {len(all_textures)}")

    # 5. Write needed_models_valentine.txt (Structured & Categorized)
    primary_buildings = []
    other_models = []
    
    for m in sorted(list(unique_models)):
        clean = resolve_model_name(m)
        if clean.startswith("val_") or clean in KNOWN_HASH_TO_NAME.values():
            primary_buildings.append(f"{clean} (.ydr) [{m}]")
        else:
            other_models.append(f"{clean} (.ydr) [{m}]")

    with open(OUTPUT_MODELS_TXT, "w", encoding="utf-8") as f:
        f.write("# ===================================================================\n")
        f.write("# 🏛️ RDO-RPG VALENTINE 3D-MODELLE EINKAUFSLISTE (OpenIV Export)\n")
        f.write(f"# Gesamte einzigartige Modelle: {len(unique_models)}\n")
        f.write("# Zielordner in OpenIV Export: D:\\Projects\\RDO-RPG\\data\\raw\\models\\\n")
        f.write("# ===================================================================\n\n")
        f.write("# -------------------------------------------------------------------\n")
        f.write("# KATEGORIE 1: PRIMÄRE GEBÄUDE & MILO-INTERIEURS (Höchste Priorität)\n")
        f.write("# -------------------------------------------------------------------\n")
        f.write("\n".join(primary_buildings) + "\n\n")
        f.write("# -------------------------------------------------------------------\n")
        f.write("# KATEGORIE 2: PROPS, MÖBEL, ZÄUNE & DEKORATION\n")
        f.write("# -------------------------------------------------------------------\n")
        f.write("\n".join(other_models) + "\n")
        
    print(f"📝 Einkaufsliste Modelle gespeichert: {OUTPUT_MODELS_TXT}")

    # 6. Write needed_textures_valentine.txt
    sorted_textures = sorted(list(all_textures))
    with open(OUTPUT_TEXTURES_TXT, "w", encoding="utf-8") as f:
        f.write("# ===================================================================\n")
        f.write("# 🎨 RDO-RPG VALENTINE TEXTUR-WÖRTERBÜCHER (YTD) EINKAUFSLISTE\n")
        f.write(f"# Gesamte Textur-Archive: {len(sorted_textures)}\n")
        f.write("# Zielordner in OpenIV Export: D:\\Projects\\RDO-RPG\\data\\raw\\textures\\\n")
        f.write("# ===================================================================\n\n")
        f.write("\n".join(sorted_textures) + "\n")
    print(f"🎨 Einkaufsliste Texturen (.ytd) gespeichert: {OUTPUT_TEXTURES_TXT}")

    # 7. Write placements JSON
    with open(OUTPUT_PLACEMENTS_JSON, "w", encoding="utf-8") as f:
        json.dump({
            "region": "valentine",
            "exteriorEntityCount": len(exterior_entities),
            "interiorEntityCount": len(interior_entities),
            "totalEntityCount": len(all_entities),
            "uniqueModelsCount": len(unique_models),
            "uniqueTexturesCount": len(all_textures),
            "entities": all_entities
        }, f, indent=2)
    print(f"📍 Placements JSON gespeichert: {OUTPUT_PLACEMENTS_JSON}")

    # 8. Generate Obsidian Graph Notes
    generate_obsidian_notes(all_entities, unique_models, ytyp_data, all_textures)
    print(f"🕸️ Obsidian Asset Graph Notizen generiert in: {OBSIDIAN_ASSETS_DIR}")
    print("=" * 60)
    print("FERTIG! Graph, Placements und Einkaufslisten sind auf dem neuesten Stand.")

if __name__ == "__main__":
    main()
