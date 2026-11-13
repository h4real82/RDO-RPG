"""Source-bounds acquisition audit for the complete registered polygon, not mesh proof."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent/'rdo_pipeline/src'))
from rdo_pipeline.terrain_coverage import read_sector_terrain_candidates


def inside(point, polygon):
    x,z=point; odd=False
    for a,b in zip(polygon,polygon[1:]+polygon[:1]):
        if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]: odd=not odd
    return odd


def overlaps(bounds,polygon):
    # Liang-Barsky clips each polygon edge against the source rectangle.
    x0,x1,z0,z1=(bounds[k] for k in ['minX','maxX','minZ','maxZ'])
    if any(x0<=x<=x1 and z0<=z<=z1 for x,z in polygon): return True
    if any(inside(p,polygon) for p in [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]): return True
    for a,b in zip(polygon,polygon[1:]+polygon[:1]):
        dx,dz=b[0]-a[0],b[1]-a[1]; lo,hi=0.,1.
        for p,q in [(-dx,a[0]-x0),(dx,x1-a[0]),(-dz,a[1]-z0),(dz,z1-a[1])]:
            if p==0:
                if q<0: break
                continue
            t=q/p
            if p<0: lo=max(lo,t)
            else: hi=min(hi,t)
            if lo>hi: break
        else:
            if lo<=hi:return True
    return False


def main():
    p=argparse.ArgumentParser(); p.add_argument('--raw-root',type=Path,required=True)
    p.add_argument('--output',type=Path,default=Path('data/runtime/valentine/boundary/source-coverage.json'))
    args=p.parse_args(); reference=Path('data/reference/valentine/playable-boundary.json')
    polygon=json.loads(reference.read_text())['polygon']
    metadata=args.raw_root/'terrain/jklm_07_10/metadata'
    maps=sorted(metadata.glob('*__strm_0_ymap.xml')); types=sorted(metadata.glob('*ytyp.xml'))
    names={path.name.removesuffix('.ydr.full') for path in args.raw_root.rglob('*.ydr.full')}
    candidates=read_sector_terrain_candidates(maps,types,names)
    relevant=[item for item in candidates if overlaps(item['bounds'],polygon)]
    manifest=json.loads(Path('data/runtime/valentine/verified-scene/rdo_world_manifest.json').read_text())
    runtime={Path(p['asset']).stem for p in manifest['placements'] if p['layer']=='terrain'}
    for item in relevant:
        item['runtimePresent']=item['modelName'] in runtime
        if item['archetypeHash']=='0x75dc7464':
            item['modelName']='l_09__hd_0_2_0'
            item['nameEvidence']=('Local original .ydr.full filename and JOAAT cross-check'
                                  if item['modelName'] in names else
                                  'User OpenIV screenshot, literal filename and JOAAT cross-check; file not delivered')
        item['flag']=None if item['runtimePresent'] else '[FLAG: Data Missing]'
        item['missing']='' if item['runtimePresent'] else ('visible drawable export' if item['modelName'] else 'original filename and visible drawable export')
    report={'scope':'All HD source terrain bounds intersecting user polygon, all available jklm sectors; bounds are not mesh-ground proof',
        'boundarySha256':hashlib.sha256(reference.read_bytes()).hexdigest(),
        'meshGroundVerified':False, 'mapsScanned':len(maps),'typesScanned':len(types),
        'relevantCount':len(relevant),'runtimeCount':sum(t['runtimePresent'] for t in relevant),
        'missingCount':sum(not t['runtimePresent'] for t in relevant),'tiles':relevant,
        'inputs':[{'path':path.as_posix(),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()} for path in [*maps,*types]]}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({key:report[key] for key in ['mapsScanned','typesScanned','relevantCount','runtimeCount','missingCount']}))


if __name__=='__main__':main()
