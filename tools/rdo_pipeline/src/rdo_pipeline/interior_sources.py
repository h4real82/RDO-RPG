"""Read-only MLO intake. Room boxes and visibility portals are not walkable floors/doors."""
from collections import defaultdict
from hashlib import sha256
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

from .placement_recovery import _key, _transform
from .placements import read_mlo_archetypes


MISSING = '[FLAG: Data Missing]'


def audit_interior_sources(raw_root: Path) -> dict:
    root = raw_root.resolve()
    if not root.is_dir():
        raise ValueError('raw root must exist')
    ytyps = sorted((root / 'ymap').glob('val*_ytyp.xml'))
    definitions = read_mlo_archetypes(ytyps)
    inputs, nodes, bindings, anchors = {}, {}, defaultdict(set), defaultdict(list)

    def read(path):
        data = path.read_bytes()
        relative = path.relative_to(root).as_posix()
        inputs[relative] = {'path': relative, 'sha256': sha256(data).hexdigest()}
        return ET.fromstring(data), relative

    def vector(node, tag):
        element = node.find(tag)
        if element is None:
            raise ValueError(f'missing {tag}')
        values = [float(element.attrib[a]) for a in 'xyz']
        if not all(math.isfinite(v) for v in values):
            raise ValueError(f'non-finite {tag}')
        return values

    for path in ytyps:
        document, relative = read(path)
        for index, node in enumerate(document.findall('./archetypes/Item')):
            name = node.findtext('name', '').strip()
            if not name:
                continue
            if node.get('type') == 'CMloArchetypeDef':
                nodes[_key(name)] = (node, relative, index)
            elif node.findtext('assetType') == 'ASSET_TYPE_DRAWABLE' and node.findtext('assetName'):
                bindings[_key(name)].add(_key(node.findtext('assetName')))
    for path in sorted((root / 'ymap').glob('val*_ymap.xml')):
        document = ET.parse(path).getroot()
        matching = [(i, n) for i, n in enumerate(document.findall('./entities/Item'))
                    if n.get('type') == 'CMloInstanceDef' and _key(n.findtext('archetypeName', '')) in nodes]
        if not matching:
            continue
        _, relative = read(path)
        for index, node in matching:
            anchors[_key(node.findtext('archetypeName'))].append({
                **_transform(node), 'sourceFile': relative, 'entityIndex': index,
                'defaultEntitySetsRaw': node.findtext('defaultEntitySets', '').strip(),
            })

    exports, names = defaultdict(list), defaultdict(set)
    for path in sorted(root.rglob('*.ydr.full')):
        name = path.name[:-len('.ydr.full')]
        if re.fullmatch(r'[a-z0-9_-]+', name) and not re.fullmatch(r'0x[0-9a-fA-F]{8}', name):
            names[_key(name)].add(name)
            exports[name].append(path)
    resources = {}

    def resource(name):
        key = _key(name)
        if key in resources:
            return resources[key]
        targets = bindings.get(key) or {key}
        candidates = set().union(*(names[t] for t in targets))
        # Multiple alias targets are ambiguous even if only one happens to be exported.
        resolved = next(iter(candidates)) if len(targets) == 1 and len(candidates) == 1 else None
        evidence = []
        for path in exports[resolved] if resolved else []:
            relative = path.relative_to(root).as_posix()
            evidence.append({'path': relative, 'sha256': sha256(path.read_bytes()).hexdigest()})
        resources[key] = {'lookupHash': key, 'name': resolved, 'exports': evidence,
                          'status': 'local-original-export-found' if resolved else MISSING,
                          'archivePath': MISSING}
        return resources[key]

    interiors = []
    for key, (node, relative, index) in sorted(nodes.items()):
        definition = next(v for k, v in definitions.items() if _key(k) == key)
        rooms = []
        for room in node.findall('./rooms/Item'):
            low, high = vector(room, 'bbMin'), vector(room, 'bbMax')
            if any(a > b for a, b in zip(low, high)):
                raise ValueError('inverted room bounds')
            rooms.append({'name': room.findtext('name'), 'bbMin': low, 'bbMax': high,
                          'floorId': room.find('floorId').get('value') if room.find('floorId') is not None else None,
                          'floorFootprint': MISSING})
        portals = []
        for portal_index, portal in enumerate(node.findall('./portals/Item')):
            room_from, room_to = (int(portal.find(tag).get('value')) for tag in ['roomFrom', 'roomTo'])
            values = [float(v) for v in portal.findtext('corners', '').split()]
            if len(values) != 12 or not all(math.isfinite(v) for v in values):
                raise ValueError('portal requires four finite corners')
            if not all(0 <= i < len(rooms) for i in [room_from, room_to]):
                raise ValueError('invalid portal room index')
            portals.append({'index': portal_index, 'roomFrom': room_from, 'roomTo': room_to,
                            'flagsRaw': portal.find('flags').get('value') if portal.find('flags') is not None else None,
                            'corners': [values[i:i+3] for i in range(0, 12, 3)], 'passability': 'unverified'})

        def members(entities):
            return [{**entity, 'resource': resource(entity['modelName'])} for entity in entities]

        interiors.append({'archetype': key, 'sourceFile': relative, 'archetypeIndex': index,
                          'anchors': anchors[key], 'rooms': rooms, 'portals': portals,
                          'baseEntities': members(definition['entities']),
                          'entitySets': [{'name': s['name'], 'activated': False, 'entities': members(s['entities'])}
                                         for s in definition['entitySets']],
                          'floorMeshValidation': MISSING, 'runtimeInteriorAcceptance': 'not-established'})
    return {'version': 1, 'coordinateSpace': 'original-game-xyz-local-unless-anchor',
            'runtimeModified': False, 'interiors': interiors, 'inputs': list(inputs.values()),
            'summary': {'interiors': len(interiors), 'anchors': sum(len(i['anchors']) for i in interiors),
                        'rooms': sum(len(i['rooms']) for i in interiors),
                        'portals': sum(len(i['portals']) for i in interiors),
                        'uniqueResourceReferences': len(resources),
                        'resolvedLocalResources': sum(v['name'] is not None for v in resources.values())},
            'limitations': ['Room bounds are not floor footprints.', 'Visibility portals do not prove passable doors.',
                            'Entity sets are recorded, never activated.', 'No export request or runtime integration.']}
