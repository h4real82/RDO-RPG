"""Source bounding-box coverage; deliberately not a mesh-ground/walkability test."""
import itertools
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from .placements import _joaat, _rotation_xyz
from .terrain_placements import build_terrain_placements


def terrain_world_bounds(placement: dict, minimum: dict, maximum: dict) -> dict:
    corners = []
    r, s, p = (placement[key] for key in ('rotation', 'scale', 'position'))
    cx, cy, cz = (math.cos(r[a]) for a in 'xyz')
    sx, sy, sz = (math.sin(r[a]) for a in 'xyz')
    for gx, gy, gz in itertools.product(*[(minimum[a], maximum[a]) for a in 'xyz']):
        x, y, z = gx*s['x'], gz*s['y'], -gy*s['z']
        x, y = cz*x - sz*y, sz*x + cz*y
        x, z = cy*x + sy*z, -sy*x + cy*z
        y, z = cx*y - sx*z, sx*y + cx*z
        corners.append((x+p['x'], z+p['z']))
    if not all(math.isfinite(value) for point in corners for value in point):
        raise ValueError('non-finite terrain bounds')
    return {key: round(value, 6) for key, value in {
        'minX': min(v[0] for v in corners), 'maxX': max(v[0] for v in corners),
        'minZ': min(v[1] for v in corners), 'maxZ': max(v[1] for v in corners),
    }.items()}


def read_source_terrain_bounds(ymaps: list[Path], ytyps: list[Path], models: list[str]) -> list[dict]:
    archetypes = {}
    for path in sorted(ytyps):
        root = ET.parse(path).getroot()
        if root.tag != 'CMapTypes':
            raise ValueError(f'expected YTYP CMapTypes: {path.name}')
        for item in root.findall('./archetypes/Item'):
            key = item.findtext('name', '').strip().lower()
            if not key:
                continue
            lo, hi = item.find('bbMin'), item.find('bbMax')
            if lo is None or hi is None:
                continue
            bounds = tuple({a: float(node.attrib[a]) for a in 'xyz'} for node in (lo, hi))
            if any(bounds[0][a] > bounds[1][a] for a in 'xyz'):
                raise ValueError('inverted terrain bounds')
            if key in archetypes and archetypes[key][0] != bounds:
                raise ValueError(f'conflicting archetype bounds: {key}')
            archetypes[key] = (bounds, path.name)
    result = []
    for placement in build_terrain_placements(ymaps, models):
        name = Path(placement['asset']).stem
        if _joaat(name) not in archetypes:
            raise ValueError(f'source YTYP bounds missing: {name}')
        (lo, hi), source = archetypes[_joaat(name)]
        result.append({'model': name, 'sourceYmap': placement['source'], 'sourceYtyp': source,
                       'bounds': terrain_world_bounds(placement, lo, hi)})
    return result


def audit_terrain_bounds(tiles: list[dict], points: list[dict], exported: set[str]) -> dict:
    targets, findings = {}, []
    for point in points:
        if not all(math.isfinite(point[a]) for a in ('x', 'z')):
            raise ValueError('non-finite terrain checkpoint')
        covering = [tile for tile in tiles if tile['bounds']['minX'] <= point['x'] <= tile['bounds']['maxX']
                    and tile['bounds']['minZ'] <= point['z'] <= tile['bounds']['maxZ']]
        present = [tile for tile in covering if tile['model'] in exported]
        status = ('exported-bounds-only' if present else 'export-needed' if covering else 'source-bounds-missing')
        findings.append({**point, 'status': status, 'candidateModels': [tile['model'] for tile in covering]})
        if present:
            continue
        for tile in covering:
            target = targets.setdefault(tile['model'], {**tile, 'requiredBy': []})
            target['requiredBy'].append(point['id'])
    return {'version': 1, 'meshGroundVerified': False, 'points': findings,
            'exportTargets': [targets[key] for key in sorted(targets)]}


def read_sector_terrain_candidates(ymaps: list[Path], ytyps: list[Path], known_models: set[str]) -> list[dict]:
    """Read HD terrain-sector entities even where their original filename is unknown.

    A hash is a lookup identity, never an inferred OpenIV filename. Bounds are
    source candidates only; actual exported triangles are validated separately.
    """
    known = {_joaat(name): name for name in known_models}
    types = {}
    for path in sorted(ytyps):
        root = ET.parse(path).getroot()
        if root.tag != 'CMapTypes':
            raise ValueError('expected terrain YTYP')
        for item in root.findall('./archetypes/Item'):
            key = item.findtext('name', '').strip().lower()
            minimum, maximum = item.find('bbMin'), item.find('bbMax')
            if not key or minimum is None or maximum is None:
                continue
            bounds = [{a: float(node.attrib[a]) for a in 'xyz'} for node in (minimum, maximum)]
            if not all(math.isfinite(value) for b in bounds for value in b.values()):
                raise ValueError('non-finite terrain bounds')
            if any(bounds[0][a] > bounds[1][a] for a in 'xyz'):
                raise ValueError('inverted terrain bounds')
            if key in types and types[key][0] != bounds:
                raise ValueError(f'conflicting terrain archetype bounds: {key}')
            types[key] = (bounds, path.name)
    result = []
    for path in sorted(ymaps):
        root = ET.parse(path).getroot()
        if root.tag != 'CMapData':
            raise ValueError('expected terrain YMAP')
        for index, item in enumerate(root.findall('./entities/Item')):
            if item.get('type') != 'CEntityDef' or item.findtext('lodLevel', '').strip() != 'LODTYPES_DEPTH_HD':
                continue
            key = item.findtext('archetypeName', '').strip().lower()
            if key not in types:
                continue
            def vector(tag, axes):
                node = item.find(tag)
                if node is None:
                    raise ValueError('incomplete terrain transform')
                values = [float(node.attrib[a]) for a in axes]
                if not all(math.isfinite(value) for value in values):
                    raise ValueError('non-finite terrain transform')
                return values
            x, y, z = vector('position', 'xyz')
            rotation = vector('rotation', 'xyzw')
            xy, sz = vector('scaleXY', ['value'])[0], vector('scaleZ', ['value'])[0]
            if min(xy, sz) <= 0:
                raise ValueError('invalid terrain scale')
            placement = {'position': {'x': x, 'y': z, 'z': -y}, 'rotation': _rotation_xyz(rotation),
                         'scale': {'x': xy, 'y': sz, 'z': xy}}
            bounds, source_type = types[key]
            result.append({'archetypeHash': key, 'modelName': known.get(key),
                           'resourcePresent': key in known, 'sourceYmap': path.name,
                           'entityIndex': index, 'sourceYtyp': source_type,
                           'gamePosition': [x, y, z], 'gameRotation': rotation, 'gameScale': [xy, xy, sz],
                           'bounds': terrain_world_bounds(placement, *bounds)})
    return result


def build_sector_gap_report(candidates: list[dict], points: list[dict]) -> dict:
    findings, targets = [], {}
    for point in points:
        if not all(math.isfinite(point[a]) for a in ('x', 'z')):
            raise ValueError('non-finite terrain checkpoint')
        covering = [t for t in candidates if t['bounds']['minX'] <= point['x'] <= t['bounds']['maxX']
                    and t['bounds']['minZ'] <= point['z'] <= t['bounds']['maxZ']]
        present = any(t['resourcePresent'] for t in covering)
        findings.append({**point, 'status': 'exported-bounds-only' if present else
                         'export-needed' if covering else 'source-bounds-missing',
                         'candidateHashes': [t['archetypeHash'] for t in covering]})
        if present:
            continue
        for tile in covering:
            target = targets.setdefault(tile['archetypeHash'], {**tile, 'requiredBy': []})
            target['requiredBy'].append(point['id'])
    return {'version': 1, 'meshGroundVerified': False,
            'filenamePolicy': 'Unknown original filenames stay null; lookup hashes are not export filenames.',
            'points': findings, 'exportTargets': [targets[k] for k in sorted(targets)]}
