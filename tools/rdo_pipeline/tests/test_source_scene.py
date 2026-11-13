import json
import struct
from hashlib import sha256
from pathlib import Path

import pytest

from rdo_pipeline.source_scene import assemble_source_scene


def glb(path: Path, *, images=(), materials=()):
    document = {'asset': {'version': '2.0'}, 'scenes': [{'nodes': []}], 'scene': 0,
                'images': list(images), 'materials': list(materials)}
    data = json.dumps(document).encode()
    data += b' ' * (-len(data) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack('<5I', 0x46546C67, 2, 20 + len(data), len(data), 0x4E4F534A) + data)


def setup(tmp_path):
    base, raw, output = (tmp_path / name for name in ('base', 'raw', 'out'))
    base.mkdir(); raw.mkdir()
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': []}))
    source = raw / 'sector_ymap.xml'; source.write_text('<CMapData/>')
    resource = raw / 'station.ydr.full'; resource.write_bytes(b'original resource')
    record = {'sourceFile': source.name, 'entityIndex': 22, 'position': [-177, 633, 119],
              'rotation': [0, 0, 0, 1], 'scale': [1, 1, 1], 'lodLevel': 'LODTYPES_DEPTH_HD'}
    report = {'coordinateSpace': 'original-game-xyz', 'inputs': [
        {'path': source.name, 'sha256': sha256(source.read_bytes()).hexdigest()}],
        'models': [{'model': 'val_01_trainstn_ext', 'status': 'source-placement-found',
                    'ambiguousEntities': [], 'worldPlacements': [record],
                    'fullExports': [{'path': resource.name, 'sha256': sha256(resource.read_bytes()).hexdigest()}]}]}
    audit = tmp_path / 'audit.json'; audit.write_text(json.dumps(report))
    glb(base / 'textured-assets/val_01_trainstn_ext.glb')
    return base, raw, output, audit, report


def test_integrates_exact_source_trs_and_preserves_input(tmp_path):
    base, raw, output, audit, _ = setup(tmp_path)
    before = (base / 'rdo_world_manifest.json').read_bytes()
    result = assemble_source_scene(base, audit, raw, output)
    manifest = json.loads((output / 'rdo_world_manifest.json').read_text())
    placement = manifest['placements'][0]
    assert placement['position'] == {'x': -177, 'y': 119, 'z': -633}
    assert placement['scale'] == {'x': 1, 'y': 1, 'z': 1}
    assert placement['chunkId'] == '-1:-3'
    assert (output / placement['asset']).is_file()
    assert result['placementCount'] == 1
    assert result['placements'][0]['sources'][0]['sourceFile'] == 'sector_ymap.xml'
    assert (base / 'rdo_world_manifest.json').read_bytes() == before


def test_replaces_legacy_transform_without_duplicate_identity(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    wrong = {'id': 'legacy-station', 'asset': 'models/valentine/val_01_trainstn_ext.glb',
             'position': {'x': -175, 'y': 115, 'z': -631}, 'rotation': {'x': 0, 'y': 0, 'z': 0},
             'scale': {'x': 1, 'y': 1, 'z': 1}, 'layer': 'buildings', 'chunkId': '-1:-3', 'lod': 0}
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': [wrong]}))
    glb(base / wrong['asset'])
    assemble_source_scene(base, audit, raw, output)
    placements = json.loads((output / 'rdo_world_manifest.json').read_text())['placements']
    assert len(placements) == 1
    assert placements[0]['id'] == 'legacy-station'
    assert placements[0]['position'] == {'x': -177, 'y': 119, 'z': -633}


def test_deduplicates_identical_transforms_but_preserves_source_copies(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    record = report['models'][0]['worldPlacements'][0]
    report['models'][0]['worldPlacements'].append({**record, 'entityIndex': 23})
    audit.write_text(json.dumps(report))
    result = assemble_source_scene(base, audit, raw, output)
    assert result['placementCount'] == 1
    assert len(result['placements'][0]['sources']) == 2


def test_never_promotes_ambiguous_or_archetype_only_models(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    report['models'][0]['status'] = 'archetype-only'
    report['models'][0]['worldPlacements'] = []
    audit.write_text(json.dumps(report))
    result = assemble_source_scene(base, audit, raw, output)
    assert result['placementCount'] == 0
    assert result['unresolved'][0]['model'] == 'val_01_trainstn_ext'
    report['models'][0]['status'] = 'source-placement-found'
    report['models'][0]['ambiguousEntities'] = [{'entityIndex': 22}]
    audit.write_text(json.dumps(report))
    with pytest.raises(ValueError, match='ambiguous'):
        assemble_source_scene(base, audit, raw, output)


@pytest.mark.parametrize('field,value', [('position', [1, 2]), ('rotation', [0, 0, 0, 0]), ('scale', [1, -1, 1])])
def test_rejects_incomplete_or_reflecting_source_transforms(tmp_path, field, value):
    base, raw, output, audit, report = setup(tmp_path)
    report['models'][0]['worldPlacements'][0][field] = value
    audit.write_text(json.dumps(report))
    with pytest.raises(ValueError, match='transform'):
        assemble_source_scene(base, audit, raw, output)
    assert not (output / 'rdo_world_manifest.json').exists()


def test_rejects_changed_raw_input_and_does_not_write_manifest(tmp_path):
    base, raw, output, audit, _ = setup(tmp_path)
    (raw / 'sector_ymap.xml').write_text('changed')
    with pytest.raises(ValueError, match='hash'):
        assemble_source_scene(base, audit, raw, output)
    assert not (output / 'rdo_world_manifest.json').exists()


def test_checks_external_texture_before_promoting_any_output(tmp_path):
    base, raw, output, audit, _ = setup(tmp_path)
    glb(base / 'textured-assets/val_01_trainstn_ext.glb', images=[{'uri': 'textures/missing.png'}])
    with pytest.raises(ValueError, match='texture'):
        assemble_source_scene(base, audit, raw, output)
    assert not (output / 'rdo_world_manifest.json').exists()


def test_copies_external_texture_with_its_relative_model_path(tmp_path):
    base, raw, output, audit, _ = setup(tmp_path)
    glb(base / 'textured-assets/val_01_trainstn_ext.glb', images=[{'uri': 'textures/wood.png'}])
    texture = base / 'textured-assets/textures/wood.png'
    texture.parent.mkdir(); texture.write_bytes(b'png fixture')
    assemble_source_scene(base, audit, raw, output)
    assert (output / 'models/valentine/textures/wood.png').read_bytes() == b'png fixture'


def test_classifies_ground_decals_without_inventing_obstacle_geometry(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    p = {'id': 'road', 'asset': 'models/valentine/val_03_road_d_11.glb',
         'position': {'x': 0, 'y': 1, 'z': 0}, 'rotation': {'x': 0, 'y': 0, 'z': 0},
         'scale': {'x': 1, 'y': 1, 'z': 1}, 'layer': 'buildings', 'chunkId': '0:0', 'lod': 0}
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': [p]}))
    glb(base / p['asset'])
    assemble_source_scene(base, audit, raw, output)
    manifest = json.loads((output / 'rdo_world_manifest.json').read_text())
    road = next(p for p in manifest['placements'] if p['id'] == 'road')
    assert road['layer'] == 'roadsAndRails'
    assert 'collision:none' in road['tags']
    assert 'occlusion:none' in road['tags']


def test_refuses_output_within_input_tree(tmp_path):
    base, raw, _, audit, _ = setup(tmp_path)
    with pytest.raises(ValueError, match='output'):
        assemble_source_scene(base, audit, raw, base / 'output')


def test_requires_explicit_state_for_optional_gate_and_ipl_variants(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    report['models'][0]['model'] = 'val_gravenames_ipl'
    glb(base / 'textured-assets/val_gravenames_ipl.glb')
    audit.write_text(json.dumps(report))
    result = assemble_source_scene(base, audit, raw, output)
    assert result['placementCount'] == 0
    assert result['unresolved'][0]['reason'] == 'world-state-activation-unverified'


def test_publishes_honest_missing_reference_count_and_source_tags(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    report['models'][0]['hash'] = '0xbfef411a'
    audit.write_text(json.dumps(report))
    (base / 'missing-models.json').write_text(json.dumps({'missingModels': ['0xbfef411a', '0x12345678']}))
    assemble_source_scene(base, audit, raw, output)
    missing = json.loads((output / 'missing-models.json').read_text())
    assert missing['missingModels'] == ['0x12345678']
    manifest = json.loads((output / 'rdo_world_manifest.json').read_text())
    assert 'source:root-ymap' in manifest['placements'][0]['tags']


def test_near_scene_does_not_render_audited_coarse_source_roots_as_hd(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    model = report['models'][0]
    model['model'] = 'val_bank_int_lod'
    model['worldPlacements'][0]['lodLevel'] = 'LODTYPES_DEPTH_LOD'
    glb(base / 'textured-assets/val_bank_int_lod.glb')
    p = {'id': 'coarse', 'asset': 'models/valentine/val_bank_int_lod.glb',
         'position': {'x': -177, 'y': 119, 'z': -633}, 'rotation': {'x': 0, 'y': 0, 'z': 0},
         'scale': {'x': 1, 'y': 1, 'z': 1}, 'layer': 'buildings', 'chunkId': '-1:-3', 'lod': 0}
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': [p]}))
    audit.write_text(json.dumps(report))
    result = assemble_source_scene(base, audit, raw, output)
    assert result['placementCount'] == 0
    assert result['excluded'][0]['reason'] == 'source-coarse-lod-in-hd-scene'


def test_retains_source_hd_emissive_detail_beside_its_exterior(tmp_path):
    base, raw, output, audit, report = setup(tmp_path)
    model = report['models'][0]
    model['model'] = 'val_03_doctor_ext'
    report['models'].append({**model, 'model': 'val_03_doctor_ext_em_hd'})
    glb(base / 'textured-assets/val_03_doctor_ext.glb')
    glb(base / 'textured-assets/val_03_doctor_ext_em_hd.glb',
        materials=[{'extras': {'rdo_shader_hash': '0x00b1ecac'}}])
    audit.write_text(json.dumps(report))
    result = assemble_source_scene(base, audit, raw, output)
    assert result['placementCount'] == 2
    manifest = json.loads((output / 'rdo_world_manifest.json').read_text())
    detail = next(p for p in manifest['placements'] if '_em_hd.glb' in p['asset'])
    assert 'role:emissive-detail' in detail['tags']
    assert 'collision:none' in detail['tags']


def test_unknown_states_in_preserved_base_cannot_bypass_activation_guard(tmp_path):
    base, raw, output, audit, _ = setup(tmp_path)
    p = {'id': 'optional', 'asset': 'models/valentine/val_gravenames_ipl.glb',
         'position': {'x': 0, 'y': 1, 'z': 0}, 'rotation': {'x': 0, 'y': 0, 'z': 0},
         'scale': {'x': 1, 'y': 1, 'z': 1}, 'layer': 'buildings', 'chunkId': '0:0', 'lod': 0}
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': [p]}))
    glb(base / p['asset'])
    result = assemble_source_scene(base, audit, raw, output)
    manifest = json.loads((output / 'rdo_world_manifest.json').read_text())
    assert all(item['id'] != 'optional' for item in manifest['placements'])
    assert any(item['reason'] == 'world-state-activation-unverified' for item in result['excluded'])


@pytest.mark.parametrize('nested', [False, True])
def test_adds_new_source_terrain_with_dependencies_and_preserves_existing_terrain(tmp_path, nested):
    base, raw, output, audit, report = setup(tmp_path)
    model = report['models'][0]
    model['model'] = 'l_09__hd_0_-2_-3'
    audit.write_text(json.dumps(report))
    terrain = (base if nested else tmp_path) / 'terrain-preview'
    glb(terrain / 'l_09__hd_0_-2_-3.glb', materials=[{'extras': {'rdo_terrain_layer0': 'mud.png'}}])
    texture = terrain / 'textures/terrain/mud.png'; texture.parent.mkdir(parents=True); texture.write_bytes(b'source texture')
    existing = {'id': 'existing-terrain', 'asset': 'models/valentine/l_09__hd_0_0_0.glb',
                'position': {'x': 0, 'y': 1, 'z': 0}, 'rotation': {'x': 0, 'y': 0, 'z': 0},
                'scale': {'x': 1, 'y': 1, 'z': 1}, 'layer': 'terrain', 'chunkId': '0:0', 'lod': 0}
    glb(base / existing['asset'])
    original = (base / existing['asset']).read_bytes()
    glb(terrain / 'l_09__hd_0_0_0.glb', images=[{'uri': 'not-a-valid-override.png'}])
    (base / 'rdo_world_manifest.json').write_text(json.dumps({'version': 1, 'world': 'valentine', 'placements': [existing]}))
    result = assemble_source_scene(base, audit, raw, output, terrain_root=terrain)
    assert result['placementCount'] == 2
    assert result['layerCounts'] == {'terrain': 2}
    assert (output / 'textures/terrain/mud.png').read_bytes() == b'source texture'
    assert (output / existing['asset']).read_bytes() == original
