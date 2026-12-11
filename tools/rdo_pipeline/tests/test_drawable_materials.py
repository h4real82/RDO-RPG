import importlib.util
import struct

import pytest


def test_preview_metadata_maps_source_buckets_and_preserves_cpv_role():
    from rdo_pipeline.drawable_materials import material_preview_metadata
    assert material_preview_metadata({'hash': '0x512937b5', 'drawBucket': 0, 'constants': []})['rdo_alpha_mode'] == 'OPAQUE'
    assert material_preview_metadata({'hash': '0x512937b5', 'drawBucket': 3, 'constants': []})['rdo_alpha_mode'] == 'MASK'
    assert material_preview_metadata({'hash': '0xe0b4c573', 'drawBucket': 2, 'constants': []})['rdo_alpha_mode'] == 'BLEND'
    assert material_preview_metadata({'hash': '0xe5d7af85', 'drawBucket': 0, 'constants': []})['rdo_color_role'] == 'vertex-color'
    assert 'rdo_alpha_mode' not in material_preview_metadata({'hash': '0x00000001', 'drawBucket': 99, 'constants': []})


def test_ground_decal_preserves_its_actual_zero_albedo_write_opacity():
    from rdo_pipeline.drawable_materials import material_preview_metadata
    metadata = material_preview_metadata({'hash': '0xec8e6107', 'drawBucket': 2,
        'constants': [{'parameterHash': '0x0bc0cd58', 'bytes': '00000000'}]})
    assert metadata['rdo_decal_albedo_opacity'] == 0


def test_explicit_cc0_fallback_is_hashed_and_original_identity_stays_missing(tmp_path):
    from hashlib import sha256
    from rdo_pipeline.drawable_materials import explicit_fallback_plan
    fallback = tmp_path/'wood.png'; fallback.write_bytes(b'fixture texture')
    bindings = {'shaders': [{'hash': '0x512937b5', 'textures': [
        {'parameterHash': '0xc8e8c282', 'name': 'val_ew_woodplank13_ab'}]}]}
    config = {'val_ew_woodplank13_ab': {'file': str(fallback), 'sha256': sha256(fallback.read_bytes()).hexdigest(),
        'license': 'CC0-1.0', 'sourceUrl': 'https://polyhaven.com/a/weathered_brown_planks'}}
    plan = explicit_fallback_plan(bindings, {}, config)
    assert plan[0]['path'] == str(fallback)
    assert plan[0]['originalTexture'] == 'val_ew_woodplank13_ab'
    assert plan[0]['status'] == 'cc0-fallback-preview'
    assert explicit_fallback_plan(bindings, {'val_ew_woodplank13_ab': ['original.png']}, config)[0]['path'] is None
    fallback.write_bytes(b'changed')
    with pytest.raises(ValueError, match='fallback hash'):
        explicit_fallback_plan(bindings, {}, config)


def test_explicit_layer_zero_preview_never_uses_a_guessed_texture():
    from rdo_pipeline.drawable_materials import layer_zero_texture_plan
    bindings = {'shaders': [
        {'hash': '0x77d8ab27', 'textures': [{'parameterHash': '0x346394ea', 'name': 'wood'}]},
        {'hash': '0x00000001', 'textures': [{'parameterHash': '0x346394ea', 'name': 'wood'}]},
    ]}
    plan = layer_zero_texture_plan(bindings, {'wood': ['wood.png']})
    assert plan[0]['path'] == 'wood.png'
    assert plan[0]['status'] == 'source-layer0-only-preview'
    assert plan[1]['path'] is None
    assert layer_zero_texture_plan(bindings, {'wood': ['wood.png', 'other.png']})[0]['path'] is None


def fixture_drawable():
    data = bytearray(1024)
    def pointer(offset, target):
        struct.pack_into('<Q', data, offset, 0x50000000 | target)
    pointer(16, 0x100)
    pointer(0x110, 0x140)
    struct.pack_into('<H', data, 0x118, 1)
    pointer(0x140, 0x180)
    struct.pack_into('<I', data, 0x180, 0x12345678)
    pointer(0x190, 0x240)
    pointer(0x1a0, 0x200)
    data[0x201] = 1
    struct.pack_into('<I', data, 0x204, 1)
    struct.pack_into('<II', data, 0x208, 0xc8e8c282, 0)
    pointer(0x240, 0x280)
    pointer(0x2a8, 0x300)
    data[0x300:0x30b] = b'fixture_al\0'
    pointer(80, 0x340)
    pointer(0x340, 0x360)
    struct.pack_into('<H', data, 0x348, 1)
    pointer(0x360, 0x380)
    struct.pack_into('<H', data, 0x390, 2)
    pointer(0x3a0, 0x3c0)
    struct.pack_into('<H', data, 0x3b6, 2)
    return data


def decoder():
    assert importlib.util.find_spec('rdo_pipeline.drawable_materials') is not None
    from rdo_pipeline.drawable_materials import decode_drawable_materials
    return decode_drawable_materials


def test_decodes_exact_geometry_shader_texture_parameter_binding():
    result = decoder()(fixture_drawable())
    assert result['shaders'] == [{'hash': '0x12345678', 'constants': [], 'drawBucket': 0, 'drawBucketMask': 0, 'textures': [
        {'parameterHash': '0xc8e8c282', 'slot': 0, 'name': 'fixture_al'},
    ]}]
    assert result['geometries'] == [
        {'lod': 0, 'model': 0, 'geometry': 0, 'shader': 0},
        {'lod': 0, 'model': 0, 'geometry': 1, 'shader': 0},
    ]


def test_reads_model_render_mask_separately_from_shader_bucket():
    data = fixture_drawable()
    data[0x380 + 52] = 0xe0
    result = decoder()(data)
    assert result.get('models') == [{'lod': 0, 'model': 0, 'renderMask': 224}]


def constant_fixture():
    data = fixture_drawable()
    data[0x200] = 1
    struct.pack_into('<Q', data, 0x188, 0x50000260)
    struct.pack_into('<Q', data, 0x260, 0x500002c0)
    struct.pack_into('<I', data, 0x204, 2)
    struct.pack_into('<II', data, 0x210, 0x1234abcd, 3 | (4 << 8) | (16 << 20))
    struct.pack_into('<4f', data, 0x2c4, 1, 2, 3, 0)
    return data


def test_preserves_constant_buffer_bytes_and_parameter_identity():
    shader = decoder()(constant_fixture())['shaders'][0]
    assert shader.get('constants') == [{
        'parameterHash': '0x1234abcd', 'buffer': 0, 'offset': 4,
        'bytes': '0000803f000000400000404000000000',
    }]


def test_rejects_constant_buffer_index_outside_table():
    data = constant_fixture()
    struct.pack_into('<I', data, 0x214, 3 | (1 << 2) | (16 << 20))
    with pytest.raises(ValueError, match='constant buffer index'):
        decoder()(data)


def test_rejects_constant_bytes_outside_resource():
    data = constant_fixture()
    struct.pack_into('<I', data, 0x214, 3 | (4095 << 8) | (16 << 20))
    with pytest.raises(ValueError, match='constant bytes'):
        decoder()(data)


def test_rejects_out_of_bounds_resource_pointer():
    data = fixture_drawable()
    struct.pack_into('<Q', data, 16, 0x50002000)
    with pytest.raises(ValueError, match='bounds'):
        decoder()(data)


def test_preserves_rdr3_shader_render_bucket_without_inventing_visibility():
    data = fixture_drawable()
    data[0x180 + 57] = 7
    struct.pack_into('<I', data, 0x180 + 60, 0xff80)
    shader = decoder()(data)['shaders'][0]
    assert shader.get('drawBucket') == 7
    assert shader.get('drawBucketMask') == 0xff80


def test_rejects_geometry_shader_index_outside_shader_table():
    data = fixture_drawable()
    struct.pack_into('<H', data, 0x3c0, 1)
    with pytest.raises(ValueError, match='shader index'):
        decoder()(data)


def test_diffuse_plan_uses_parameter_hash_and_rejects_ambiguous_files():
    from rdo_pipeline import drawable_materials
    assert callable(getattr(drawable_materials, 'diffuse_texture_plan', None))
    bindings = {'shaders': [
        {'hash': '0x12345678', 'textures': [{'parameterHash': '0xc8e8c282', 'slot': 0, 'name': 'wall_al'}]},
        {'hash': '0x12345678', 'textures': [{'parameterHash': '0x00000001', 'slot': 0, 'name': 'wall_al'}]},
    ]}
    plan = drawable_materials.diffuse_texture_plan(bindings, {'wall_al': ['wall.png']})
    assert plan[0]['path'] == 'wall.png'
    assert plan[1]['path'] is None
    ambiguous = drawable_materials.diffuse_texture_plan(bindings, {'wall_al': ['one.png', 'two.png']})
    assert ambiguous[0]['path'] is None
    assert ambiguous[0]['reason'] == 'ambiguous-texture'


def test_terrain_plan_resolves_exact_lookup_and_four_diffuse_layers():
    from rdo_pipeline.drawable_materials import terrain_texture_plan
    bindings = {'shaders': [{'hash': '0x770b903e', 'textures': [
        {'parameterHash': '0xc075f9b6', 'slot': 0, 'name': 'l_09_c'},
        {'parameterHash': '0xce7b968e', 'slot': 1, 'name': 'dirt_abte'},
        {'parameterHash': '0xd883aa9e', 'slot': 2, 'name': 'grass_abte'},
        {'parameterHash': '0x32b9df09', 'slot': 3, 'name': 'mud_abte'},
        {'parameterHash': '0x3d10f3b7', 'slot': 4, 'name': 'straw_abte'},
    ]}]}
    textures = {name: [f'{name}.png'] for name in
                ('l_09_c', 'dirt_abte', 'grass_abte', 'mud_abte', 'straw_abte')}

    assert terrain_texture_plan(bindings, textures) == [{
        'shaderHash': '0x770b903e',
        'lookup': 'l_09_c.png',
        'layers': ['dirt_abte.png', 'grass_abte.png', 'mud_abte.png', 'straw_abte.png'],
        'reason': None,
    }]


def test_terrain_plan_rejects_missing_or_ambiguous_exact_references():
    from rdo_pipeline.drawable_materials import terrain_texture_plan
    bindings = {'shaders': [{'hash': '0x770b903e', 'textures': [
        {'parameterHash': '0xc075f9b6', 'slot': 0, 'name': 'lookup'},
        {'parameterHash': '0xce7b968e', 'slot': 1, 'name': 'layer0'},
        {'parameterHash': '0xd883aa9e', 'slot': 2, 'name': 'layer1'},
        {'parameterHash': '0x32b9df09', 'slot': 3, 'name': 'layer2'},
        {'parameterHash': '0x3d10f3b7', 'slot': 4, 'name': 'layer3'},
    ]}]}
    plan = terrain_texture_plan(bindings, {
        'lookup': ['lookup.png'], 'layer0': ['layer0.png'],
        'layer1': ['one.png', 'two.png'], 'layer2': ['layer2.png'],
    })

    assert plan[0]['lookup'] is None
    assert plan[0]['layers'] == []
    assert plan[0]['reason'] == 'unresolved-terrain-texture'


def test_terrain_plan_prefers_the_single_manifest_hd_package_candidate():
    from rdo_pipeline.drawable_materials import terrain_texture_plan
    bindings = {'shaders': [{'hash': '0x770b903e', 'textures': [
        {'parameterHash': '0xc075f9b6', 'slot': 0, 'name': 'lookup'},
        {'parameterHash': '0xce7b968e', 'slot': 1, 'name': 'layer0'},
        {'parameterHash': '0xd883aa9e', 'slot': 2, 'name': 'layer1'},
        {'parameterHash': '0x32b9df09', 'slot': 3, 'name': 'layer2'},
        {'parameterHash': '0x3d10f3b7', 'slot': 4, 'name': 'layer3'},
    ]}]}
    textures = {'lookup': ['l_09_base/lookup.png']}
    for index in range(4):
        textures[f'layer{index}'] = [
            f'heartlands1_l09/layer{index}.png',
            f'heartlands1_l09+hi/layer{index}.png',
        ]

    plan = terrain_texture_plan(bindings, textures)

    assert plan[0]['reason'] is None
    assert plan[0]['layers'] == [f'heartlands1_l09+hi/layer{index}.png' for index in range(4)]


def test_terrain_plan_accepts_openiv_sanitized_local_hi_folder():
    from rdo_pipeline.drawable_materials import terrain_texture_plan
    bindings = {'shaders': [{'hash': '0x770b903e', 'textures': [
        {'parameterHash': '0xc075f9b6', 'slot': 0, 'name': 'lookup'},
        {'parameterHash': '0xce7b968e', 'slot': 1, 'name': 'layer0'},
        {'parameterHash': '0xd883aa9e', 'slot': 2, 'name': 'layer1'},
        {'parameterHash': '0x32b9df09', 'slot': 3, 'name': 'layer2'},
        {'parameterHash': '0x3d10f3b7', 'slot': 4, 'name': 'layer3'},
    ]}]}
    textures = {'lookup': ['l_09_base/lookup.png']}
    for index in range(4):
        textures[f'layer{index}'] = [f'l_09_base/layer{index}.png', f'l_09_hi/layer{index}.png']

    assert terrain_texture_plan(bindings, textures)[0]['layers'] == [
        f'l_09_hi/layer{index}.png' for index in range(4)
    ]


def test_terrain_material_metadata_uses_portable_staged_texture_names():
    from rdo_pipeline.drawable_materials import terrain_material_metadata
    plan = {
        'shaderHash': '0x770b903e',
        'lookup': r'D:\raw\l_09_c.png',
        'layers': [f'/raw/layer{index}.png' for index in range(4)],
        'reason': None,
    }

    assert terrain_material_metadata(plan) == {
        'rdo_material_status': 'terrain-four-layer-preview',
        'rdo_terrain_lookup': 'l_09_c.png',
        'rdo_terrain_layer0': 'layer0.png',
        'rdo_terrain_layer1': 'layer1.png',
        'rdo_terrain_layer2': 'layer2.png',
        'rdo_terrain_layer3': 'layer3.png',
    }


def test_terrain_uv_constants_are_decoded_and_carried_to_material_metadata():
    from rdo_pipeline.drawable_materials import decode_terrain_uv_parameters, terrain_material_metadata
    shader = {'constants': [
        {'parameterHash': '0xc8ccec64', 'bytes': struct.pack('<4f', 128, 128, 128, 0).hex()},
        {'parameterHash': '0x724bed95', 'bytes': struct.pack('<4f', 1, 1, 2, 1).hex()},
    ]}
    parameters = decode_terrain_uv_parameters(shader)
    assert parameters == {'uvScaleBias': [128.0, 128.0, 128.0, 0.0], 'uvSet': [1, 1, 2, 1]}
    metadata = terrain_material_metadata({'lookup': 'lookup.png', 'layers': ['a.png']*4,
                                          'reason': None, **parameters})
    assert metadata['rdo_terrain_uv_scale_bias'] == [128.0, 128.0, 128.0, 0.0]
    assert metadata['rdo_terrain_uv_set'] == [1, 1, 2, 1]


@pytest.mark.parametrize('hashed,values', [
    ('0xc8ccec64', [128, float('nan'), 0, 0]),
    ('0x724bed95', [1, 1, 4, 1]),
])
def test_invalid_terrain_uv_constants_are_rejected(hashed, values):
    from rdo_pipeline.drawable_materials import decode_terrain_uv_parameters
    with pytest.raises(ValueError):
        decode_terrain_uv_parameters({'constants': [
            {'parameterHash': hashed, 'bytes': struct.pack('<4f', *values).hex()},
        ]})
