"""Attach audited native model masks without changing any mesh or BIN payload."""
from __future__ import annotations
import copy
import re
import json
import struct

LEVELS = {'hi': 0, 'med': 1, 'low': 2, 'vlow': 3}


def annotate_model_masks(document, bindings, source):
    result = copy.deepcopy(document)
    nodes, meshes = result.get('nodes', []), result.get('meshes', [])
    materials = result.get('materials', [])
    native = {(m['lod'], m['model']): m for m in bindings['models']}
    found = set()

    def shaders(index):
        node = nodes[index]
        values = []
        if 'mesh' in node:
            for primitive in meshes[node['mesh']]['primitives']:
                values.append(materials[primitive['material']]['extras']['rdo_shader_hash'])
        for child in node.get('children', []):
            values.extend(shaders(child))
        return values

    for index, node in enumerate(nodes):
        match = re.fullmatch(r'model(\d+)__lod_(hi|med|low|vlow)__(.+)', node.get('name', ''))
        if not match:
            continue
        key = (LEVELS[match[2]], int(match[1]))
        if key not in native or key in found:
            raise ValueError('unknown or duplicate source model node')
        expected = [bindings['shaders'][g['shader']]['hash'] for g in bindings['geometries']
                    if (g['lod'], g['model']) == key]
        if sorted(expected) != sorted(shaders(index)):
            raise ValueError('source model geometry/shader mapping mismatch')
        mask = native[key]['renderMask']
        if not isinstance(mask, int) or not 0 <= mask <= 255:
            raise ValueError('invalid source model mask')
        node.setdefault('extras', {}).update({
            'rdo_model_render_mask': mask,
            'rdo_source_model': {**source, 'lod': key[0], 'model': key[1]},
        })
        found.add(key)
    if found != set(native):
        raise ValueError('source/GLB model sets differ')
    return result


def annotate_glb(raw, bindings, source):
    if len(raw) < 20 or raw[:4] != b'glTF' or struct.unpack_from('<II', raw, 4) != (2, len(raw)):
        raise ValueError('invalid GLB header')
    length, kind = struct.unpack_from('<II', raw, 12)
    if kind != 0x4e4f534a or 20 + length > len(raw):
        raise ValueError('invalid GLB JSON chunk')
    document = json.loads(raw[20:20 + length])
    updated = annotate_model_masks(document, bindings, source)
    payload = json.dumps(updated, separators=(',', ':'), ensure_ascii=True).encode()
    payload += b' ' * (-len(payload) % 4)
    tail = raw[20 + length:]
    result = struct.pack('<III', 0x46546c67, 2, 20 + len(payload) + len(tail))
    result += struct.pack('<II', len(payload), kind) + payload + tail
    return result, tail
