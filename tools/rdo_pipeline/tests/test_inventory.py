from __future__ import annotations

import hashlib
from pathlib import Path

from rdo_pipeline.inventory import build_inventory


def test_inventory_is_sorted_hashed_and_explicit_about_unknown_files(tmp_path: Path) -> None:
    raw = tmp_path / 'raw'
    (raw / 'z').mkdir(parents=True)
    (raw / 'a').mkdir()
    (raw / 'z' / 'model.ydr').write_bytes(b'model')
    (raw / 'a' / 'texture.ytd').write_bytes(b'texture')
    (raw / 'a' / 'valentine.ymap.xml').write_bytes(b'ymap')
    (raw / 'a' / 'notes.bin').write_bytes(b'unknown')

    before = sorted(raw.rglob('*'), key=lambda path: path.as_posix())
    inventory = build_inventory(raw)

    assert [item.path for item in inventory.items] == [
        'a/notes.bin',
        'a/texture.ytd',
        'a/valentine.ymap.xml',
        'z/model.ydr',
    ]
    assert [item.category for item in inventory.items] == ['unknown', 'texture', 'ymap', 'model']
    assert inventory.items[3].sha256 == hashlib.sha256(b'model').hexdigest()
    assert sorted(raw.rglob('*'), key=lambda path: path.as_posix()) == before


def test_inventory_can_assign_a_runtime_prefix_without_renaming_sources(tmp_path: Path) -> None:
    raw = tmp_path / 'exports'
    raw.mkdir()
    (raw / 'saloon.glb').write_bytes(b'model')

    inventory = build_inventory(raw, runtime_prefix='models/valentine')

    assert inventory.items[0].path == 'models/valentine/saloon.glb'
    assert inventory.items[0].source_path == 'saloon.glb'


def test_inventory_recognizes_openiv_resources_inside_rpf_directories(tmp_path: Path) -> None:
    raw = tmp_path / 'raw'
    sector = raw / 'val_03_.rpf'
    sector.mkdir(parents=True)
    files = {'house.ydr.full': 'model', 'house.ybn': 'collision',
             'sector_ymap.xml': 'ymap', 'sector_ytyp.xml': 'ytyp',
             'wood.png': 'texture', 'house.ydr.sys': 'resource-fragment'}
    for name in files:
        (sector / name).write_bytes(name.encode())
    inventory = build_inventory(raw)
    assert {Path(item.path).name: item.category for item in inventory.items} == files
    assert all(item.size_bytes > 0 for item in inventory.items)
