"""Read-only world-transform comparison against exported CMapData.

Reference convention: Sollumz_RDR ymapimport.py and CodeWalker YmapFile.cs
invert CEntityDef orientation. No model identity is inferred from a hash.
"""
import json, math, sys
from collections import defaultdict
from pathlib import Path
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).parent/'rdo_pipeline/src'))
from rdo_pipeline.placements import _joaat

def mm(a,b):return [[sum(a[i][k]*b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]
def expected(q):
 x,y,z,w=q;n=math.sqrt(sum(v*v for v in q));x,y,z,w=-x/n,-y/n,-z/n,w/n
 r=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
 b=[[1,0,0],[0,0,1],[0,-1,0]];return mm(mm(b,r),list(map(list,zip(*b))))
def actual(r):
 x,y,z=(r[k] for k in 'xyz');cx,cy,cz=map(math.cos,[x,y,z]);sx,sy,sz=map(math.sin,[x,y,z])
 return mm(mm([[1,0,0],[0,cx,-sx],[0,sx,cx]],[[cy,0,sy],[0,1,0],[-sy,0,cy]]),[[cz,-sz,0],[sz,cz,0],[0,0,1]])
def audit(raw,scene):
 entities=defaultdict(list);maps=0
 for p in raw.rglob('*.xml'):
  try:root=ET.parse(p).getroot()
  except ET.ParseError:continue
  if root.tag!='CMapData':continue
  maps+=1
  for e in root.findall('./entities/Item'):
   if e.get('type')!='CEntityDef':continue
   name=e.findtext('archetypeName','').lower();pos=e.find('position');rot=e.find('rotation')
   if pos is None or rot is None:continue
   entities[name].append({'source':str(p),'position':[float(pos.get(k)) for k in 'xyz'],'q':[float(rot.get(k)) for k in 'xyzw'],'scale':[float(e.find('scaleXY').get('value','1')) if e.find('scaleXY') is not None else 1,float(e.find('scaleZ').get('value','1')) if e.find('scaleZ') is not None else 1,float(e.find('scaleXY').get('value','1')) if e.find('scaleXY') is not None else 1]})
 manifest=json.loads((scene/'rdo_world_manifest.json').read_text(encoding='utf-8'));rows=[];missing=[]
 for p in manifest['placements']:
  if p['asset'].startswith('models/authored/'):continue
  name=Path(p['asset']).stem;matches=entities.get(name,[])+entities.get(_joaat(name),[])
  if not matches:missing.append({'asset':p['asset'],'reason':'no direct CEntityDef match; may be MLO-derived/base evidence'});continue
  x,y,z=(p['position'][k] for k in 'xyz')
  match=min(matches,key=lambda m:(m['position'][0]-x)**2+(m['position'][2]-y)**2+(-m['position'][1]-z)**2)
  a=actual(p['rotation']);b=expected(match['q']);distance=math.dist([x,y,z],[match['position'][0],match['position'][2],-match['position'][1]])
  rows.append({'id':p['id'],'asset':p['asset'],'source':match['source'],'positionError':distance,'rotationMatrixError':max(abs(a[i][j]-b[i][j]) for i in range(3) for j in range(3)),'scaleError':max(abs(p['scale'][k]-match['scale'][i]) for i,k in enumerate('xyz'))})
 return {'maps':maps,'matched':rows,'unmatched':missing,'deviations':[r for r in rows if r['positionError']>.01 or r['rotationMatrixError']>1e-5 or r['scaleError']>1e-6]}
if __name__=='__main__':
 root=Path(__file__).resolve().parent.parent;out=root/'data/runtime/valentine/world-data-audit-2026-10-24';out.mkdir(parents=True,exist_ok=True)
 r=audit(Path('D:/Projects/RDO-RPG/data/raw'),root/'data/runtime/valentine/verified-scene');(out/'transforms.json').write_text(json.dumps(r,indent=2),encoding='utf-8')
 print(json.dumps({'maps':r['maps'],'matched':len(r['matched']),'unmatched':len(r['unmatched']),'deviations':r['deviations'][:8]}))
