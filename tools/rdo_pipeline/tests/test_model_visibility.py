import json
import struct
import pytest
from rdo_pipeline.model_visibility import annotate_model_masks, annotate_glb


def fixture():
    doc = {'asset': {'version': '2.0'}, 'nodes': [
        {'name': 'model0__lod_hi__test', 'children': [2]},
        {'name': 'model1__lod_hi__test', 'children': [3]}, {'mesh': 0}, {'mesh': 0}],
        'meshes': [{'primitives': [{'material': 0, 'attributes': {'POSITION': 0}}]}],
        'materials': [{'extras': {'rdo_shader_hash': '0xe5d7af85'}}],
        'accessors': [{'byteOffset': 0, 'count': 3}], 'bufferViews': [{'byteLength': 12}]}
    bindings = {'models': [{'lod': 0, 'model': 0, 'renderMask': 253},
                           {'lod': 0, 'model': 1, 'renderMask': 226}],
                'shaders': [{'hash': '0xe5d7af85'}],
                'geometries': [{'lod': 0, 'model': m, 'shader': 0} for m in (0, 1)]}
    return doc, bindings


def test_keeps_source_meshes_and_distinguishes_model_mask_from_shader_role():
    doc, bindings = fixture()
    result = annotate_model_masks(doc, bindings, {'sha256': 'verified'})
    assert [n['extras']['rdo_model_render_mask'] for n in result['nodes'][:2]] == [253, 226]
    assert 'extras' not in doc['nodes'][0]
    for key in ('meshes', 'accessors', 'bufferViews', 'materials'):
        assert result[key] == doc[key]


def test_rejects_unmatched_geometry_instead_of_guessing_a_proxy():
    doc, bindings = fixture()
    doc['meshes'][0]['primitives'].append({'material': 0})
    with pytest.raises(ValueError, match='mapping mismatch'):
        annotate_model_masks(doc, bindings, {})


def test_preserves_every_byte_after_the_json_chunk_and_is_idempotent():
    doc, bindings = fixture()
    payload = json.dumps(doc).encode(); payload += b' ' * (-len(payload) % 4)
    tail = struct.pack('<II', 12, 0x004e4942) + b'original BIN'
    raw = struct.pack('<III', 0x46546c67, 2, 20 + len(payload) + len(tail))
    raw += struct.pack('<II', len(payload), 0x4e4f534a) + payload + tail
    result, retained = annotate_glb(raw, bindings, {})
    assert retained == tail
    assert annotate_glb(result, bindings, {})[0] == result
