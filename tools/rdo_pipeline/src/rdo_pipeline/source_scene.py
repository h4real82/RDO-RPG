"""Assemble a reproducible exterior scene without modifying exported inputs."""
from __future__ import annotations

from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path, PurePosixPath
import re
import shutil

from .manifest import _atomic_json, _chunk_id
from .material_preview import read_glb_metadata
from .placements import _rotation_xyz
from .world_state import select_world_state


# These are the actual audio-volume drawables observed in the original preview,
# not a substring rule that would also remove real lamp/pole geometry.
_AUDIO_VOLUMES = {
    'val_audioemitter', 'val_audioemitterprox2', 'val_audioemitterprox3',
    'val_03_audioproxy', 'val_04_audioproxy', 'val_05_audioproxy2',
}
_ROAD_DECAL = re.compile(r'^val_03_road_d_\d{2}[a-h]?$')
_UNVERIFIED_STATE_VARIANTS = {'val_gravenames_ipl', 'val_01_aucgate1m_open'}


def _hash(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _inside(root: Path, relative: str) -> Path:
    part = PurePosixPath(relative)
    if part.is_absolute() or '..' in part.parts or '\\' in relative or ':' in relative:
        raise ValueError(f'unsafe relative path: {relative}')
    path = (root / relative).resolve()
    if root.resolve() not in path.parents:
        raise ValueError(f'path escapes source root: {relative}')
    return path


def _vector(value, length: int) -> list[float]:
    if not isinstance(value, list) or len(value) != length:
        raise ValueError('incomplete source transform')
    if not all(type(n) in (int, float) and math.isfinite(n) for n in value):
        raise ValueError('non-finite source transform')
    return value


def _root_placement(model: str, record: dict) -> dict:
    x, y, z = _vector(record.get('position'), 3)
    quaternion = _vector(record.get('rotation'), 4)
    sx, sy, sz = _vector(record.get('scale'), 3)
    if min(sx, sy, sz) <= 0 or abs(sx - sy) > 1e-7 or sum(n*n for n in quaternion) < 1e-12:
        raise ValueError('invalid source transform scale/quaternion')
    if not record.get('sourceFile') or type(record.get('entityIndex')) is not int:
        raise ValueError('incomplete source transform identity')
    return {
        'asset': f'models/valentine/{model}.glb',
        'position': {'x': x, 'y': z, 'z': -y},
        'rotation': _rotation_xyz(quaternion),
        'scale': {'x': sx, 'y': sz, 'z': sy},
        'layer': 'terrain' if re.match(r'^l_\d+__hd_', model) else 'buildings',
        'lod': 0, 'interior': False,
    }


def _key(placement: dict) -> str:
    return json.dumps({k: placement[k] for k in ('asset', 'position', 'rotation', 'scale', 'lod')},
                      sort_keys=True, separators=(',', ':'))


def _roles(placement: dict, metadata: dict) -> dict:
    result = dict(placement)
    model = PurePosixPath(placement['asset']).stem
    tags = set(placement.get('tags', [])) | {'exterior', 'source-verified'}
    shaders = {m.get('extras', {}).get('rdo_shader_hash') for m in metadata.get('materials', [])}
    if _ROAD_DECAL.fullmatch(model):
        result['layer'] = 'roadsAndRails'
        tags |= {'role:decal', 'collision:none', 'occlusion:none'}
    elif shaders and shaders <= {'0x00b1ecac'}:
        tags |= {'role:emissive-detail', 'collision:none', 'occlusion:none'}
    elif model == 'val_07_pigpen_shad':
        tags |= {'role:shadow-detail', 'collision:none', 'occlusion:none'}
    elif result['layer'] == 'terrain':
        tags |= {'role:terrain', 'collision:none', 'occlusion:none'}
    elif shaders and shaders <= {'0xec8e6107', '0xe0b4c573'}:
        tags |= {'role:decal', 'collision:none', 'occlusion:none'}
    result['tags'] = sorted(tags)
    return result


def _asset_path(base_root: Path, placement: dict, material_root: Path | None,
                overlay_root: Path | None, terrain_root: Path | None = None) -> Path:
    model = PurePosixPath(placement['asset']).stem
    original = _inside(base_root, placement['asset'])
    if placement['layer'] == 'terrain':
        if not original.is_file() and terrain_root is not None:
            return _inside(terrain_root.resolve(), f'{model}.glb')
        return original
    asset = _inside(base_root, f'textured-assets/{model}.glb')
    for preview_root in (material_root, overlay_root):
        if preview_root is not None:
            improved = _inside(preview_root.resolve(), f'{model}.glb')
            if improved.is_file():
                asset = improved
    return asset if asset.is_file() else original


def assemble_source_scene(base_root: Path, audit_path: Path, raw_root: Path, runtime_root: Path,
                          *, material_root: Path | None = None, overlay_root: Path | None = None,
                          terrain_root: Path | None = None) -> dict:
    """Validate the complete batch before promoting the manifest; raw data stays read-only.

    This is an exterior assembly, not an entity-set activation engine. Only HD and
    ORPHANHD root entities are considered; MLO children and unknown placements
    remain in the unresolved report. All included GLB dependencies are copied.
    """
    base_root, raw_root, runtime_root = (p.resolve() for p in (base_root, raw_root, runtime_root))
    if any(runtime_root == p or p in runtime_root.parents for p in (base_root, raw_root)):
        raise ValueError('output must be separate from source input trees')
    manifest_path = base_root / 'rdo_world_manifest.json'
    original = json.loads(manifest_path.read_text(encoding='utf-8'))
    audit = json.loads(audit_path.read_text(encoding='utf-8'))
    if audit.get('coordinateSpace') != 'original-game-xyz' or not isinstance(audit.get('models'), list):
        raise ValueError('invalid source audit')
    for item in audit.get('inputs', []):
        source = _inside(raw_root, item['path'])
        if not source.is_file() or _hash(source) != item['sha256']:
            raise ValueError(f'source hash mismatch: {item["path"]}')

    candidates = [dict(p) for p in original['placements']]
    sources: dict[str, list[dict]] = {
        _key(p): [{'baseManifest': str(manifest_path), 'placementId': p['id']}]
        for p in candidates
    }
    unresolved = []
    replaced_transforms = []
    for model in audit['models']:
        name = model['model']
        if not re.fullmatch(r'[a-z0-9_-]+', name):
            raise ValueError('unsafe model name')
        if model.get('ambiguousEntities'):
            raise ValueError(f'ambiguous source identity: {name}')
        if name in _UNVERIFIED_STATE_VARIANTS:
            unresolved.append({'model': name, 'reason': 'world-state-activation-unverified'})
            continue
        if model.get('status') != 'source-placement-found':
            unresolved.append({'model': name, 'reason': model.get('status', 'missing-source')})
            continue
        exports = model.get('fullExports', [])
        if not exports:
            unresolved.append({'model': name, 'reason': 'raw-resource-missing'})
            continue
        for item in exports:
            source = _inside(raw_root, item['path'])
            if not source.is_file() or _hash(source) != item['sha256']:
                raise ValueError(f'resource hash mismatch: {item["path"]}')
        records = [r for r in model.get('worldPlacements', [])
                   if r.get('lodLevel') in ('LODTYPES_DEPTH_HD', 'LODTYPES_DEPTH_ORPHANHD')]
        authoritative = [_root_placement(name, r) for r in records]
        valid_keys = {_key(p) for p in authoritative}
        obsolete = [p for p in candidates if p['asset'] == f'models/valentine/{name}.glb'
                    and 'authored-gameplay' not in p.get('tags', []) and valid_keys and _key(p) not in valid_keys]
        # A source audit supersedes a guessed legacy TRS, rather than rendering
        # both. Preserve the one existing identity for registry consumers.
        legacy_ids = {p['id'] for p in obsolete if p.get('id')}
        if len(valid_keys) == 1 and len(legacy_ids) == 1:
            authoritative[0]['id'] = next(iter(legacy_ids))
        for old in obsolete:
            candidates.remove(old)
            sources.pop(_key(old), None)
            replaced_transforms.append({'placement': old, 'reason': 'superseded-by-audited-source-transform'})
        for record, placement in zip(records, authoritative):
            if record.get('lodLevel') not in ('LODTYPES_DEPTH_HD', 'LODTYPES_DEPTH_ORPHANHD'):
                continue
            key = _key(placement)
            if key not in sources:
                candidates.append(placement)
                sources[key] = []
            if record not in sources[key]:
                sources[key].append(record)

    # A legacy generated manifest had assigned lod=0 even to original LOD/SLOD
    # roots. Rendering those together with the HD scene creates duplicate
    # interior shells/impostors. Use the actual audited source LOD, not names.
    hd_levels = {'LODTYPES_DEPTH_HD', 'LODTYPES_DEPTH_ORPHANHD'}
    coarse = {m['model'] for m in audit['models'] if m.get('worldPlacements')
              and all(s.get('lodLevel') not in hd_levels for s in m['worldPlacements'])}
    source_excluded = replaced_transforms + [{'placement': p, 'reason': 'source-coarse-lod-in-hd-scene'}
                       for p in candidates if PurePosixPath(p['asset']).stem in coarse]
    candidates = [p for p in candidates if PurePosixPath(p['asset']).stem not in coarse]
    source_excluded.extend({'placement': p, 'reason': 'world-state-activation-unverified'}
                           for p in candidates if PurePosixPath(p['asset']).stem in _UNVERIFIED_STATE_VARIANTS)
    candidates = [p for p in candidates if PurePosixPath(p['asset']).stem not in _UNVERIFIED_STATE_VARIANTS]
    # An _em_hd name is a check signal only. Preserve the additive geometry
    # only with both original HD placement and the actual pure emissive shader.
    additive = set()
    for p in candidates:
        name = PurePosixPath(p['asset']).stem
        if not name.endswith('_em_hd') or not any('sourceFile' in s for s in sources[_key(p)]):
            continue
        asset = _asset_path(base_root, p, material_root, overlay_root, terrain_root)
        if asset.is_file():
            metadata = read_glb_metadata(asset.read_bytes())
            shaders = {m.get('extras', {}).get('rdo_shader_hash') for m in metadata.get('materials', [])}
            if shaders == {'0x00b1ecac'}:
                additive.add(name)
    filtered = select_world_state(candidates, additive_models=frozenset(additive))
    excluded = source_excluded + list(filtered.excluded)
    copy_plan: dict[str, Path] = {}
    planned, evidence = [], []
    seen = set()
    for candidate in filtered.accepted:
        model = PurePosixPath(candidate['asset']).stem
        if model in _AUDIO_VOLUMES:
            excluded.append({'placement': candidate, 'reason': 'verified-audio-volume-helper'})
            continue
        key = _key(candidate)
        if key in seen:
            continue
        seen.add(key)
        relative = candidate['asset']
        _inside(runtime_root, relative)
        # Existing terrain GLBs include the verified four-layer metadata. Do not
        # replace them with a diffuse-only staged model.
        asset = _asset_path(base_root, candidate, material_root, overlay_root, terrain_root)
        if not asset.is_file():
            unresolved.append({'model': model, 'reason': 'runtime-glb-missing', 'sources': sources[key]})
            continue
        metadata = read_glb_metadata(asset.read_bytes())
        for image in metadata.get('images', []):
            uri = image.get('uri')
            if not uri or uri.startswith('data:'):
                continue
            dependency = _inside(asset.parent, uri)
            if not dependency.is_file():
                raise ValueError(f'missing external texture: {uri}')
            destination = (PurePosixPath(relative).parent / uri).as_posix()
            _inside(runtime_root, destination)
            if destination in copy_plan and _hash(copy_plan[destination]) != _hash(dependency):
                raise ValueError(f'conflicting texture: {destination}')
            copy_plan[destination] = dependency
        for material in metadata.get('materials', []):
            extras = material.get('extras', {})
            for param in ['rdo_terrain_lookup', *(f'rdo_terrain_layer{i}' for i in range(4))]:
                if param not in extras:
                    continue
                texture = str(extras[param])
                if PurePosixPath(texture).name != texture:
                    raise ValueError('unsafe terrain texture')
                dependency_root = (terrain_root.resolve() if candidate['layer'] == 'terrain'
                                   and terrain_root is not None and asset != _inside(base_root, relative) else base_root)
                dependency = _inside(dependency_root, f'textures/terrain/{texture}')
                if not dependency.is_file():
                    raise ValueError(f'missing terrain texture: {texture}')
                destination = f'textures/terrain/{texture}'
                if destination in copy_plan and _hash(copy_plan[destination]) != _hash(dependency):
                    raise ValueError(f'conflicting terrain texture: {texture}')
                copy_plan[destination] = dependency
        copy_plan[relative] = asset
        placement = _roles(candidate, metadata)
        placement['tags'] = sorted(set(placement['tags']) | {
            'source:root-ymap' if any('sourceFile' in s for s in sources[key]) else 'source:base-manifest'
        })
        if not any('sourceFile' in s for s in sources[key]):
            placement['tags'].remove('source-verified')
        placement.pop('source', None)
        placement.pop('interior', None)
        placement['id'] = candidate.get('id', f'source:{sha256(key.encode()).hexdigest()[:16]}')
        placement['chunkId'] = _chunk_id(placement['position'])
        planned.append(placement)
        evidence.append({'id': placement['id'], 'asset': relative, 'sources': sources[key],
                         'glbSource': str(asset), 'glbSha256': _hash(asset),
                         'materialStatusCounts': dict(Counter(m.get('extras', {}).get('rdo_material_status', 'unmarked')
                                                             for m in metadata.get('materials', [])))})

    manifest = {'version': 1, 'world': 'valentine', 'placements': sorted(planned, key=lambda p: p['id'])}
    included = {PurePosixPath(p['asset']).stem for p in planned}
    resolved_references = included | {m.get('hash', '') for m in audit['models'] if m['model'] in included}
    missing_path = base_root / 'missing-models.json'
    original_missing = json.loads(missing_path.read_text()).get('missingModels', []) if missing_path.exists() else []
    missing = [name for name in original_missing if name not in resolved_references]
    report = {'version': 1, 'scope': 'hd-exterior', 'coordinateSpace': 'three-right-handed-xz-negative-y',
              'baseManifestSha256': _hash(manifest_path), 'sourceAuditSha256': _hash(audit_path),
              'placementCount': len(planned), 'layerCounts': dict(Counter(p['layer'] for p in planned)),
              'placements': sorted(evidence, key=lambda p: p['id']), 'excluded': excluded, 'unresolved': unresolved}
    runtime_root.mkdir(parents=True, exist_ok=True)
    for relative, source in sorted(copy_plan.items()):
        target = _inside(runtime_root, relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists() or _hash(target) != _hash(source):
            shutil.copy2(source, target)
    _atomic_json(runtime_root / 'scene-report.json', report)
    _atomic_json(runtime_root / 'missing-models.json', {'version': 1, 'missingModels': missing,
                 'scope': 'Unresolved references from the preserved base coverage, minus integrated sources; not a building count'})
    _atomic_json(runtime_root / 'provenance.json', {
        'assets': [{'path': name, 'sha256': _hash(source)} for name, source in sorted(copy_plan.items())],
        'placementInputs': [{'path': str(manifest_path), 'sha256': _hash(manifest_path)},
                            {'path': str(audit_path.resolve()), 'sha256': _hash(audit_path)}],
    })
    _atomic_json(runtime_root / 'rdo_world_manifest.json', manifest)
    return report
