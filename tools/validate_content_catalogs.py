"""Validate editable planning catalogs; this does not validate gameplay geometry."""
from __future__ import annotations

import json
import re
from pathlib import Path


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def read_json(path: Path) -> dict:
    value = json.loads(path.read_text(encoding="utf-8"))
    require(isinstance(value, dict), f"Expected object: {path}")
    return value


def referenced_file(base: Path, relative: str) -> Path:
    require(isinstance(relative, str) and bool(relative), "Missing file reference")
    path = (base / relative).resolve()
    require(path.is_relative_to(base.resolve()), f"Reference escapes catalog: {relative}")
    require(path.is_file(), f"Missing referenced file: {relative}")
    return path


def load_catalog(base: Path, collection: str) -> dict[str, dict]:
    index = read_json(base / "registry.json")
    require(index.get("schemaVersion") == 1, f"Unsupported registry version: {base}")
    records: dict[str, dict] = {}
    files: set[Path] = set()
    for reference in index[collection]:
        key = reference["id"]
        require(isinstance(key, str) and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key) is not None, f"Invalid ID: {key}")
        require(key not in records, f"Duplicate ID: {key}")
        path = referenced_file(base, reference["file"])
        require(path not in files, f"Duplicate definition file: {path}")
        record = read_json(path)
        require(record.get("schemaVersion") == 1 and record.get("id") == key, f"Definition ID/version mismatch: {key}")
        record["_folder"] = path.parent
        records[key] = record
        files.add(path)
    return records


def validate(root: Path) -> tuple[int, int, int]:
    buildings = load_catalog(root / "data/reference/valentine/buildings", "buildings")
    games = load_catalog(root / "data/reference/minigames", "games")
    inventory = read_json(root / "data/reference/valentine/interior-rollout-inventory.json")
    expected = {p["placementId"] for p in inventory["placements"] if p["classification"] != "supporting-placement"}
    actual: set[str] = set()
    variants: set[tuple[str, str]] = set()
    for game in games.values():
        require(game["implementationStatus"] in {"planned", "local-prototype", "implemented"}, f"Invalid game status: {game['id']}")
        require(not game["implementedModes"] or game["implementationStatus"] != "planned", f"Planned game claims implementation: {game['id']}")
        for reference in game["variants"]:
            variant = read_json(referenced_file(game["_folder"], reference["file"]))
            key = (game["id"], reference["id"])
            require(key not in variants, f"Duplicate variant: {key}")
            require(variant.get("id") == key[1] and variant.get("gameId") == key[0], f"Variant identity mismatch: {key}")
            require(variant.get("rulesVersion") == game["rulesVersion"], f"Variant rules version mismatch: {key}")
            variants.add(key)
    strategy = {"confirmed-open": "recognizable-adaptation", "confirmed-closed": "blank-wood", "unknown": "provisional-wood"}
    for building in buildings.values():
        key = building["id"]
        access = building["originalAccess"]
        require(access["status"] in strategy, f"Invalid original access: {key}")
        require(building["interior"]["policy"] == strategy[access["status"]], f"Interior policy contradicts original access: {key}")
        require(access["status"] == "unknown" or bool(access["evidenceRefs"]), f"Confirmed original access lacks evidence: {key}")
        require(access["status"] != "confirmed-open" or bool(building["interior"]["recognitionFeatures"]), f"Open original lacks recognition features: {key}")
        for evidence in access["evidenceRefs"]:
            referenced_file(root, evidence["path"])
        for source in building["sourcePlacementIds"]:
            require(source not in actual, f"Source assigned to two building records: {source}")
            actual.add(source)
        for action in building["actions"]:
            if "gameId" in action:
                require(action["gameId"] in games, f"Unknown game binding: {key}/{action['id']}")
                require((action["gameId"], action["variantId"]) in variants, f"Unknown variant binding: {key}/{action['id']}")
    require(actual == expected, f"Building source coverage differs: missing={expected-actual}, extra={actual-expected}")
    return len(buildings), len(games), len(variants)


if __name__ == "__main__":
    try:
        counts = validate(Path(__file__).resolve().parents[1])
    except (ValueError, KeyError, TypeError, OSError, json.JSONDecodeError) as error:
        raise SystemExit(f"Catalog validation failed: {error}") from error
    print(f"Catalogs valid: {counts[0]} building records, {counts[1]} games, {counts[2]} variants. Runtime wiring/geometry not verified.")
