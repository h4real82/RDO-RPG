import importlib
import pytest
from rdo_pipeline.placements import _joaat


def fixture(root, *, room_to=0, corners='0 0 0\n1 0 0\n1 0 2\n0 0 2'):
    (root/'ymap').mkdir()
    (root/'models').mkdir()
    (root/'models/bank_shell.ydr.full').write_bytes(b'original')
    transform='<position x="10" y="20" z="30"/><rotation x="0" y="0" z="0" w="1"/><scaleXY value="1"/><scaleZ value="1"/>'
    child='<Item type="CEntityDef"><archetypeName>'+_joaat('bank_shell')+'</archetypeName>'+transform+'</Item>'
    (root/'ymap/val_bank_int_ytyp.xml').write_text(f'''<CMapTypes><archetypes>
      <Item type="CMloArchetypeDef"><name>bank_mlo</name><entities>{child}</entities>
      <rooms><Item><name>limbo</name><bbMin x="0" y="0" z="0"/><bbMax x="1" y="1" z="2"/></Item></rooms>
      <portals><Item><roomFrom value="0"/><roomTo value="{room_to}"/><flags value="72"/>
      <corners>{corners}</corners></Item></portals><entitySets><Item><name>closed</name><entities>{child}</entities></Item></entitySets>
      </Item></archetypes></CMapTypes>''')
    (root/'ymap/val_bank_ymap.xml').write_text(f'''<CMapData><entities>
      <Item type="CMloInstanceDef"><archetypeName>bank_mlo</archetypeName>{transform}</Item>
      </entities></CMapData>''')


def audit(root):
    return importlib.import_module('rdo_pipeline.interior_sources').audit_interior_sources(root)


def test_source_anchor_members_and_portals_are_evidence_not_passage_or_floor(tmp_path):
    # pytest supplies tmp_path; unknown names/hashes must never become fabricated export requests.
    fixture(tmp_path)
    before={p:p.read_bytes() for p in tmp_path.rglob('*') if p.is_file()}
    report=audit(tmp_path); item=report['interiors'][0]
    assert item['anchors'][0]['position']==[10,20,30]
    assert item['baseEntities'][0]['resource']['name']=='bank_shell'
    assert item['baseEntities'][0]['resource']['exports'][0]['sha256']
    assert len(item['entitySets'])==1 and not item['entitySets'][0]['activated']
    assert item['portals'][0]['passability']=='unverified'
    assert item['rooms'][0]['floorFootprint']=='[FLAG: Data Missing]'
    assert report['runtimeModified'] is False
    assert all(p.read_bytes()==content for p,content in before.items())


@pytest.mark.parametrize('room_to,corners',[(5,'0 0 0\n1 0 0\n1 0 2\n0 0 2'),(0,'nan 0 0\n1 0 0\n1 0 2\n0 0 2'),(0,'0 0 0')])
def test_invalid_portal_data_stops_audit(tmp_path,room_to,corners):
    fixture(tmp_path,room_to=room_to,corners=corners)
    with pytest.raises(ValueError):audit(tmp_path)


def test_unresolved_child_hash_stays_data_missing(tmp_path):
    fixture(tmp_path)
    (tmp_path/'models/bank_shell.ydr.full').unlink()
    resource=audit(tmp_path)['interiors'][0]['baseEntities'][0]['resource']
    assert resource['name'] is None
    assert resource['status']=='[FLAG: Data Missing]'
    assert resource['exports']==[]
