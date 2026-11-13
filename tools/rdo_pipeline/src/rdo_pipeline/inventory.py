from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path


@dataclass(frozen=True)
class AssetItem:
    path: str
    category: str
    sha256: str
    source_path: str | None = None
    size_bytes: int = 0


@dataclass(frozen=True)
class AssetInventory:
    items: tuple[AssetItem, ...]


def _category(path: Path) -> str:
    suffixes = ''.join(path.suffixes).lower()
    name = path.name.lower()
    if suffixes.endswith(('.ydr.full', '.yft.full')):
        return 'model'
    if suffixes.endswith(('.ydr.sys', '.ydr.gfx', '.ybn.sys', '.ybn.gfx')):
        return 'resource-fragment'
    if path.suffix.lower() == '.ybn' or suffixes.endswith('.ybn.full'):
        return 'collision'
    if path.suffix.lower() in {'.ydr', '.yft', '.glb'}:
        return 'model'
    if path.suffix.lower() in {'.ytd', '.dds', '.png', '.jpg', '.jpeg'}:
        return 'texture'
    if path.suffix.lower() == '.ymap' or name.endswith(('.ymap.xml', '_ymap.xml')):
        return 'ymap'
    if path.suffix.lower() == '.ytyp' or name.endswith(('.ytyp.xml', '_ytyp.xml')):
        return 'ytyp'
    return 'unknown'


def build_inventory(raw_root: Path, *, runtime_prefix: str = '') -> AssetInventory:
    root = raw_root.resolve()
    if not root.is_dir():
        raise ValueError(f'raw root is not a directory: {raw_root}')
    prefix = Path(runtime_prefix)
    if prefix.is_absolute() or '..' in prefix.parts:
        raise ValueError('runtime prefix must be a relative path without parent segments')
    items = []
    for source in sorted((path for path in root.rglob('*') if path.is_file()), key=lambda path: path.relative_to(root).as_posix()):
        relative = source.relative_to(root).as_posix()
        runtime_path = (prefix / relative).as_posix() if runtime_prefix else relative
        items.append(AssetItem(runtime_path, _category(source), sha256(source.read_bytes()).hexdigest(), relative,
                               source.stat().st_size))
    return AssetInventory(tuple(items))
