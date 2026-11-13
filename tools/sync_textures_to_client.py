#!/usr/bin/env python3
"""
tools/sync_textures_to_client.py
===================================================================
RDO-RPG Texture Sync & Manifest Pipeline
===================================================================
1. Scans 'data/raw/textures/' for exported RDR2 textures (.png / .dds).
2. Supports folders OR flat exported textures with RDR2 suffixes:
   - Albedo / Diffuse: _ab, _al, _dr, _d
   - Normal Map: _nm, _n, _norm
   - Material / Mask / Roughness: _ma, _mb, _s, _r
3. Groups textures by model / building into:
   'apps/client/public/assets/textures/models/<model_id>/'
4. Generates 'apps/client/public/assets/textures/models/texture_manifest.json'
   for the Three.js ValentineModelLoader.
"""

import os
import sys
import shutil
import json
from typing import Dict, Any, List

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW_TEXTURES_DIR = os.path.join(PROJECT_ROOT, "data", "raw", "textures")
CLIENT_TEXTURES_DIR = os.path.join(PROJECT_ROOT, "apps", "client", "public", "assets", "textures", "models")
MANIFEST_PATH = os.path.join(CLIENT_TEXTURES_DIR, "texture_manifest.json")

# Model Prefix Mapping for Valentine Town Assets
PREFIX_MAP = [
    ("val_bank", "val_bank"),
    ("val_hotel", "val_hotel_ext"),
    ("val_htl", "val_hotel_ext"),
    ("val_saloon2", "val_saloon2"),
    ("val_sal2", "val_saloon2"),
    ("val_saloon", "val_saloon2"),
    ("val_sal_", "val_saloon2"),
    ("val_gunsmith", "val_gunsmith_ext"),
    ("val_gun_", "val_gunsmith_ext"),
    ("val_genstore", "val_genstore_ext"),
    ("val_gen_", "val_genstore_ext"),
    ("val_genst_", "val_genstore_ext"),
    ("val_doc_", "val_03_doctor_ext"),
    ("val_doctor", "val_03_doctor_ext"),
    ("val_dr_", "val_03_doctor_ext"),
    ("val_jail", "val_03_jail_ext"),
    ("val_shrffhs", "val_03_jail_ext"),
    ("val_trainstn", "val_01_trainstn_ext"),
    ("val_freight", "val_freightstn"),
    ("val_gallows", "val_gallows"),
    ("val_lawoffice", "val_lawoffice_ext"),
    ("val_stable", "val_stable"),
    ("val_magic", "val_magiclantern_int"),
    ("val_carriage", "val_carriagehouse_int"),
    ("val_res_", "val_res_a"),
    ("val_restaurant", "val_restaurant_01"),
    ("val_01_", "val_01_shippingstand"),
    ("val_03_", "val_03_doctor_ext"),
]

def determine_target_model(filename: str) -> str:
    lower = filename.lower()
    for prefix, target in PREFIX_MAP:
        if lower.startswith(prefix):
            return target
    # Fallback to general town textures if with val_ prefix
    if lower.startswith("val_"):
        parts = lower.split("_")
        return f"val_{parts[1]}" if len(parts) > 1 else "valentine_shared"
    return "props_shared"

def classify_texture(filename: str) -> str:
    lower = filename.lower()
    base, _ = os.path.splitext(lower)
    if base.endswith("_nm") or base.endswith("_n") or "_norm" in base or "normal" in base:
        return "normal"
    elif base.endswith("_ma") or base.endswith("_mb") or base.endswith("_s") or base.endswith("_r") or "rough" in base or "spec" in base:
        return "roughness"
    else:
        return "diffuse"

def main():
    print("=" * 60)
    print("🎨 RDO-RPG TEXTURE SYNC & MANIFEST PIPELINE")
    print("=" * 60)

    os.makedirs(CLIENT_TEXTURES_DIR, exist_ok=True)
    manifest: Dict[str, Dict[str, str]] = {}

    if not os.path.exists(RAW_TEXTURES_DIR):
        print(f"❌ Ordner '{RAW_TEXTURES_DIR}' existiert nicht.")
        sys.exit(1)

    entries = os.listdir(RAW_TEXTURES_DIR)
    images = [e for e in entries if e.lower().endswith((".png", ".jpg", ".webp", ".dds"))]
    subdirs = [e for e in entries if os.path.isdir(os.path.join(RAW_TEXTURES_DIR, e))]

    print(f"📂 Gefundene Dateien: {len(images)} Bilder, {len(subdirs)} Unterordner.")

    synced_count = 0

    # 1. Process Subdirectories (if any)
    for folder in subdirs:
        folder_path = os.path.join(RAW_TEXTURES_DIR, folder)
        target_model = determine_target_model(folder)
        target_dir = os.path.join(CLIENT_TEXTURES_DIR, target_model)
        os.makedirs(target_dir, exist_ok=True)

        for f in os.listdir(folder_path):
            if f.lower().endswith((".png", ".jpg", ".webp", ".dds")):
                src = os.path.join(folder_path, f)
                dst = os.path.join(target_dir, f)
                shutil.copy2(src, dst)
                synced_count += 1

                tex_type = classify_texture(f)
                web_url = f"/assets/textures/models/{target_model}/{f}"
                if target_model not in manifest:
                    manifest[target_model] = {}
                if tex_type not in manifest[target_model] or tex_type == "diffuse":
                    manifest[target_model][tex_type] = web_url

    # 2. Process Flat Images
    # Prioritize val_ files for performance and target buildings
    val_images = [img for img in images if img.lower().startswith("val_")]
    other_images = [img for img in images if not img.lower().startswith("val_")]

    print(f"🎯 Verarbeite {len(val_images)} Valentine-Kerntexturen...")

    for img in val_images:
        target_model = determine_target_model(img)
        target_dir = os.path.join(CLIENT_TEXTURES_DIR, target_model)
        os.makedirs(target_dir, exist_ok=True)

        src = os.path.join(RAW_TEXTURES_DIR, img)
        dst = os.path.join(target_dir, img)
        shutil.copy2(src, dst)
        synced_count += 1

        tex_type = classify_texture(img)
        web_url = f"/assets/textures/models/{target_model}/{img}"
        if target_model not in manifest:
            manifest[target_model] = {}
        # Set primary diffuse if not already set or prefer clean diffuse over decals
        if tex_type not in manifest[target_model]:
            manifest[target_model][tex_type] = web_url
        elif tex_type == "diffuse" and ("_ab" in img or "_al" in img) and "_decal" not in img:
            manifest[target_model]["diffuse"] = web_url

    # Also map aliases for registered model names
    aliases = {
        "val_saloon_smithfields": "val_saloon2",
        "val_saints_hotel_bank": "val_hotel_ext",
        "val_general_store": "val_genstore_ext",
        "val_gunsmith": "val_gunsmith_ext",
        "val_doctor_clinic": "val_03_doctor_ext",
        "val_sheriff_office": "val_03_jail_ext",
        "val_trainstn": "val_01_trainstn_ext",
    }
    for alias, target in aliases.items():
        if target in manifest and alias not in manifest:
            manifest[alias] = manifest[target]

    # Save manifest
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print("-" * 60)
    print(f"✅ SYNCHRONISATION ERFOLGREICH!")
    print(f"   - Kopierte Texturen: {synced_count}")
    print(f"   - Registrierte Gebäude im Manifest: {len(manifest)}")
    print(f"   - Manifest: {MANIFEST_PATH}")
    print("=" * 60)

if __name__ == "__main__":
    main()
