import json,struct,math,collections
from pathlib import Path
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'data/runtime/valentine/verified-scene/rdo_world_manifest.json').read_text())
for placement in manifest['placements']:
 if not placement['asset'].endswith(('val_bank.glb','val_03_saloon_ext.glb')):continue
 raw=(root/'data/runtime/valentine/verified-scene'/placement['asset']).read_bytes();length=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+length]);binary=raw[28+length:]
 def read(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];count={'SCALAR':1,'VEC3':3}[a['type']];fmt={5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']];size=struct.calcsize(fmt)*count
  return [struct.unpack_from('<'+fmt*count,binary,v.get('byteOffset',0)+a.get('byteOffset',0)+k*v.get('byteStride',size)) for k in range(a['count'])]
 planes=collections.defaultdict(float)
 for mesh in g['meshes']:
  for primitive in mesh['primitives']:
   if 'e5d7af85' in g['materials'][primitive['material']]['name']:continue
   vertices=read(primitive['attributes']['POSITION']);indices=[i[0] for i in read(primitive['indices'])]
   for i in range(0,len(indices)-2,3):
    a,b,c=[vertices[indices[i+k]] for k in range(3)];v=[b[k]-a[k] for k in range(3)];w=[c[k]-a[k] for k in range(3)];n=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]];area=math.sqrt(sum(x*x for x in n));y=(a[1]+b[1]+c[1])/3+placement['position']['y']
    if area<.01 or not 117.8<y<121 or abs(n[1]/area)>.05 or max(a[1],b[1],c[1])-min(a[1],b[1],c[1])<1:continue
    angle=math.atan2(n[0],n[2])%math.pi;offset=math.sin(angle)*a[0]+math.cos(angle)*a[2];planes[(round(math.degrees(angle),1),round(offset/.05)*.05)]+=area/2
 print(placement['asset'],sorted(planes.items(),key=lambda item:-item[1])[:12])
