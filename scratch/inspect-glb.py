"""GLB-Struktur-Check ohne Blender-Szene: skins/joints/animations je Datei."""
import json
import os
import sys

DIRECTORIES = ([sys.argv[sys.argv.index("--") + 1:]] if "--" in sys.argv
               else [r"D:\Projects\RDO-RPG\data\runtime\Animals"])


def inspect(path):
    with open(path, "rb") as handle:
        header = handle.read(12)
        if len(header) < 12:
            return None
        length = int.from_bytes(handle.read(4), "little")
        handle.read(4)
        data = json.loads(handle.read(length).decode("utf-8"))
    skins = data.get("skins") or []
    nodes = data.get("nodes") or []
    skinned_nodes = [node.get("name") for node in nodes if "skin" in node]
    groups = set()
    for mesh in data.get("meshes") or []:
        for primitive in mesh.get("primitives") or []:
            for key in (primitive.get("attributes") or {}):
                if key.startswith("JOINTS") or key.startswith("WEIGHTS"):
                    groups.add(key)
    return {
        "skins": len(skins),
        "joints": [len(skin.get("joints") or []) for skin in skins],
        "animations": len(data.get("animations") or []),
        "nodes": len(nodes),
        "skinned_nodes": skinned_nodes,
        "skin_attributes": sorted(groups),
        "bytes": os.path.getsize(path),
    }


for directory in DIRECTORIES:
    for name in sorted(os.listdir(directory)):
        if not name.lower().endswith(".glb"):
            continue
        info = inspect(os.path.join(directory, name))
        print("%-34s %s" % (name, json.dumps(info, ensure_ascii=False)))
