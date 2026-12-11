"""Reproduce the user-outline registration. Authoring dependencies: Pillow, numpy.

Original image is read only. Outputs reference evidence and a generated TS contract.
Pixel landmarks are manual observations, with explicit uncertainty, not new placements.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent / 'rdo_pipeline/src'))
from rdo_pipeline.boundary_registration import fit_registration, transform_point


def contour(mask):
    """Trace directed pixel-cell edges; select the enclosing loop, discard holes."""
    edges = {}
    for y, x in zip(*np.nonzero(mask)):
        if y == 0 or not mask[y-1, x]: edges[(x, y)] = (x+1, y)
        if x == mask.shape[1]-1 or not mask[y, x+1]: edges[(x+1, y)] = (x+1, y+1)
        if y == mask.shape[0]-1 or not mask[y+1, x]: edges[(x+1, y+1)] = (x, y+1)
        if x == 0 or not mask[y, x-1]: edges[(x, y+1)] = (x, y)
    loops = []
    while edges:
        start = next(iter(edges)); point = start; loop = []
        while point in edges:
            loop.append(point); point = edges.pop(point)
        if point != start: raise ValueError('Open pixel contour')
        loops.append(loop)
    return max(loops, key=lambda p: abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))))


def simplify(points, tolerance):
    a, b = np.array(points[0]), np.array(points[-1])
    candidates = np.array(points)
    delta = b-a
    if np.dot(delta, delta) == 0: distances = np.linalg.norm(candidates-a, axis=1)
    else:
        fractions = np.clip(((candidates-a) @ delta)/np.dot(delta, delta), 0, 1)
        distances = np.linalg.norm(candidates - (a + fractions[:,None]*delta), axis=1)
    index = int(np.argmax(distances))
    if distances[index] <= tolerance: return [points[0], points[-1]]
    return simplify(points[:index+1], tolerance)[:-1]+simplify(points[index:], tolerance)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--image', type=Path, required=True)
    parser.add_argument('--anchors', type=Path, default=Path('data/reference/valentine/boundary-anchors.json'))
    parser.add_argument('--output', type=Path, default=Path('data/reference/valentine/playable-boundary.json'))
    parser.add_argument('--overlay', type=Path, default=Path('data/runtime/valentine/boundary/registration.png'))
    parser.add_argument('--scene-root', type=Path, default=Path('data/runtime/valentine/verified-scene'))
    args = parser.parse_args()
    inputs = json.loads(args.anchors.read_text(encoding='utf-8'))
    digest = hashlib.sha256(args.image.read_bytes()).hexdigest()
    if digest != inputs['imageSha256']: raise ValueError('Original image hash mismatch')
    manifest=json.loads((args.scene_root/'rdo_world_manifest.json').read_text(encoding='utf-8'))
    for anchor in [*inputs['anchors'],*inputs['controls']]:
        if hashlib.sha256((args.scene_root/anchor['asset']).read_bytes()).hexdigest()!=anchor['assetSha256']:
            raise ValueError('Landmark asset changed; remeasure rendered bounds')
        placement=next((p for p in manifest['placements'] if p['id']==anchor['placementId']),None)
        if placement is None or any(placement[k]!=v for k,v in anchor['placementTransform'].items()):
            raise ValueError('Landmark transform changed; remeasure rendered bounds')
    registration = fit_registration(inputs['anchors'], inputs['controls'], inputs['maxResidualMetres'])
    original = Image.open(args.image).convert('RGB')
    rgb = np.array(original).astype(np.int16)
    red = (rgb[:,:,0] > 170) & (rgb[:,:,0] > 1.6*rgb[:,:,1]) & (rgb[:,:,0] > 1.6*rgb[:,:,2])
    fill = Image.fromarray((red*255).astype(np.uint8)).copy()
    ImageDraw.floodfill(fill, (700, 800), 128)
    mask = np.array(fill)
    if mask[0,0] == 128 or (mask==128).sum()<original.width*original.height*.2:
        raise ValueError('Red outline is open or does not enclose the registered town')
    inner = contour(mask == 128)
    # Exterior fill removes disconnected red annotations, should any be added later.
    outside = Image.fromarray((mask > 0).astype(np.uint8)*255).copy()
    ImageDraw.floodfill(outside, (0, 0), 64)
    outer = contour(np.array(outside) == 255)
    inside_points = np.array(inner, dtype=float)
    midpoints, widths = [], []
    for point in outer[::3]:
        distances = np.sum((inside_points-point)**2, axis=1)
        nearest = int(np.argmin(distances))
        widths.append(float(math.sqrt(distances[nearest])))
        midpoints.append(tuple((inside_points[nearest]+point)/2))
    # Closed RDP, split at opposite point to avoid a degenerate baseline.
    half = len(midpoints)//2
    pixels = simplify(midpoints[:half+1], 1.5)[:-1] + simplify(midpoints[half:]+midpoints[:1], 1.5)[:-1]
    world = [[round(v, 4) for v in transform_point(registration['matrix'], p)] for p in pixels]
    scale = float(np.linalg.svd(np.array(registration['matrix'])[:,:2], compute_uv=False).max())
    result = {
        'version': 1, 'id': 'valentine-user-outline-2026-10-17',
        'coordinateSpace': 'three-xz-metres',
        'authority': 'user-marked project boundary; not a Rockstar boundary metadata export',
        'imageSha256': digest, 'imageSize': list(original.size),
        'anchorFile': args.anchors.as_posix(), 'registration': registration,
        'method': 'Red mask; midpoint of outer stroke and nearest inner contour; closed RDP 1.5 px',
        'strokeWidthPixelsMedian': round(float(np.median(widths)), 3),
        'strokeWidthPixels95': round(float(np.quantile(widths, .95)), 3),
        'uncertaintyMetres': round(float(np.quantile(widths, .95)/2)*scale + max(registration['controlErrorsMetres']) + 1.5*scale, 3),
        'pixelPolygon': pixels, 'polygon': world,
        'playerRadiusMetres': .25,
        'forestAccessible': False, 'renderClipped': False,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
    generated = Path('packages/world-contracts/src/valentine-boundary.ts')
    generated.write_text('// Generated by tools/register_valentine_boundary.py; provenance: '+args.output.as_posix()+'\n'
        +'export const VALENTINE_BOUNDARY = '+json.dumps({k:result[k] for k in ['id','coordinateSpace','polygon','playerRadiusMetres','uncertaintyMetres','imageSha256']}, indent=2)+' as const;\n', encoding='utf-8')
    draw = ImageDraw.Draw(original)
    draw.line(pixels+pixels[:1], fill=(0,255,255), width=3)
    for group, color in [('anchors', (0,180,255)), ('controls', (0,255,60))]:
        for item in inputs[group]:
            x,y = item['pixel']; draw.ellipse((x-5,y-5,x+5,y+5), outline=color, width=3)
            draw.text((x+7,y), item['model'], fill=color, stroke_width=1, stroke_fill=(0,0,0))
    args.overlay.parent.mkdir(parents=True, exist_ok=True)
    original.save(args.overlay)
    print(json.dumps({'vertices':len(world), 'registration':registration, 'uncertaintyMetres':result['uncertaintyMetres']}))


if __name__ == '__main__': main()

