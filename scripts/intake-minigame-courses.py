"""Digitize read-only user course images; Python authoring dependencies: numpy, OpenCV.

Outputs only the reproducible course reference directory. Never changes source JPGs.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = Path('D:/Projects/RDO-RPG')
INTAKE = SOURCE_ROOT / 'docs/TEMP/User-Intake/Mini Game'
OUT = ROOT / 'data/reference/minigames/valentine-courses'

# Manually observed corridor midpoints, in original JPG pixels; start is snapped
# to the independently extracted red line. These are authored racing paths, not
# purported original road metadata. The yellow bounds remain separate evidence.
CENTERLINES = {
    1: [(916,1285),(951,1234),(967,1201),(965,1160),(946,1118),(883,1032),(834,959),(808,883),(792,828),(781,792),(738,787),(672,800),(586,816),(543,826),(527,851),(526,887),(551,946),(577,1007),(621,1098),(643,1175),(670,1272),(697,1297),(764,1334),(812,1359),(871,1336),(916,1285)],
    2: [(711,1020),(775,1020),(829,1020),(849,993),(823,945),(806,871),(778,807),(777,757),(778,721),(811,674),(870,602),(896,554),(915,485),(901,471),(859,483),(770,518),(742,574),(743,645),(696,675),(624,692),(543,702),(514,751),(508,782),(526,845),(557,913),(584,1016),(649,1028),(711,1020)],
    3: [(663,799),(602,809),(531,826),(513,873),(442,895),(370,912),(282,1000),(184,1099),(170,1171),(168,1258),(243,1289),(311,1322),(321,1395),(324,1435),(432,1431),(534,1422),(595,1407),(632,1348),(657,1310),(694,1304),(770,1333),(824,1356),(875,1343),(942,1260),(970,1225),(970,1160),(921,1088),(866,1017),(842,972),(819,893),(795,818),(778,783),(718,789),(663,799)],
    4: [(785,501),(730,518),(681,514),(632,532),(569,534),(527,590),(499,651),(489,704),(514,754),(517,812),(526,855),(486,883),(436,888),(399,900),(349,930),(305,968),(303,1038),(307,1057),(376,1101),(449,1123),(519,1134),(574,1128),(620,1118),(650,1081),(676,1035),(714,1008),(771,1016),(811,1013),(889,1008),(940,953),(939,877),(946,796),(949,720),(898,701),(851,675),(844,647),(891,588),(914,529),(915,485),(866,492),(785,501)],
    5: [(631,1112),(601,1055),(547,961),(540,914),(541,884),(474,875),(386,896),(340,883),(314,853),(313,763),(367,706),(376,588),(407,511),(496,510),(541,540),(610,478),(685,355),(693,246),(737,204),(807,207),(896,236),(923,269),(901,310),(917,386),(948,445),(925,491),(908,540),(905,601),(875,635),(818,676),(777,722),(790,777),(881,828),(941,903),(942,961),(899,1027),(906,1083),(968,1164),(979,1194),(971,1225),(930,1278),(892,1331),(815,1340),(711,1304),(672,1250),(665,1160),(631,1112)],
}

# Track 1's yellow stroke has discontinuities larger than the automatic closing
# tolerance. Its two line centres are explicitly measured instead of silently
# increasing the morphology radius or substituting a road layout.
TRACK_ONE_BOUNDS = {
    'outer': [(506,812),(755,763),(814,774),(810,842),(852,946),(995,1148),(995,1230),(895,1355),(811,1395),(649,1300),(619,1190),(601,1117),(562,1037),(497,890),(502,882),(506,812)],
    'inner': [(565,835),(735,807),(779,831),(817,974),(943,1157),(945,1214),(864,1316),(807,1325),(697,1247),(647,1080),(596,997),(555,886),(565,835)],
}

# Literal arrow shaft tail and arrowhead tip observed in each original image.
# Order follows component centroids from top to bottom, then left to right.
ARROWS = {
    1: [((542,928),(558,970)),((957,1137),(934,1096))],
    2: [((688,677),(639,684)),((810,895),(801,844)),((549,892),(563,939)),((625,1028),(677,1030))],
    3: [((468,886),(405,906)),((849,997),(832,944)),((972,1221),(972,1172)),((207,1269),(278,1303)),((664,1304),(729,1303))],
    4: [((893,492),(832,493)),((536,582),(515,628)),((582,603),(561,655)),((901,690),(849,671)),((429,880),(374,912)),((935,951),(936,891)),((513,1136),(574,1131))],
    5: [((603,477),(641,422)),((847,483),(797,505)),((914,508),(898,570)),((328,863),(316,807)),((939,942),(922,997)),((767,1330),(709,1301))],
}


def masks(image):
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    h, s, v = cv2.split(hsv)
    return {
        'red': np.uint8(((h < 8) | (h > 174)) & (s > 180) & (v > 150)) * 255,
        'yellow': np.uint8((h >= 24) & (h <= 36) & (s > 180) & (v > 190)) * 255,
        'green': np.uint8((h >= 43) & (h <= 88) & (s > 115) & (v > 110)) * 255,
        'blue': np.uint8((h >= 88) & (h <= 112) & (s > 150) & (v > 140)) * 255,
    }


def components(mask, minimum=8, maximum=100000):
    count, labels, stats, centroids = cv2.connectedComponentsWithStats(mask)
    return [{'label': i, 'area': int(stats[i, cv2.CC_STAT_AREA]),
             'box': stats[i, :4].tolist(), 'center': centroids[i].tolist(),
             'points': np.column_stack(np.where(labels == i)[::-1])}
            for i in range(1, count) if minimum <= stats[i, cv2.CC_STAT_AREA] <= maximum]


def explore():
    for folder, prefix, count in [('Valentine Kart', 'Strecke', 5), ('Valentine Golf', 'Loch', 19)]:
        for i in range(1, count + 1):
            image = cv2.imread(str(INTAKE / folder / f'{prefix} {i}.jpg'))
            result = {}
            for color, mask in masks(image).items():
                result[color] = [{k: value for k, value in c.items() if k != 'points'}
                                 for c in components(mask, minimum=20)]
            print(prefix, i, json.dumps(result))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def closed(points):
    points = np.asarray(points, dtype=float)
    if np.linalg.norm(points[0] - points[-1]) > .001:
        points = np.vstack([points, points[0]])
    return points


def world(point, matrix):
    x, z = matrix @ np.array([*point, 1.0])
    return {'x': round(float(x), 4), 'z': round(float(z), 4)}


def world_direction(vector, matrix):
    direction = matrix[:, :2] @ vector
    direction /= np.linalg.norm(direction)
    return {'x': round(float(direction[0]), 7), 'z': round(float(direction[1]), 7)}


def resample(points, spacing=10):
    points = closed(points)
    lengths = np.linalg.norm(np.diff(points, axis=0), axis=1)
    cumulative = np.concatenate([[0], np.cumsum(lengths)])
    distances = np.linspace(0, cumulative[-1], math.ceil(cumulative[-1] / spacing) + 1)
    return np.column_stack([np.interp(distances, cumulative, points[:, d]) for d in range(2)])


def verify_registration(image, reference, reference_features):
    assert image.shape == reference.shape, 'Source map dimensions changed'
    detector, reference_keypoints, reference_descriptors = reference_features
    keypoints, descriptors = detector.detectAndCompute(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), None)
    matches = cv2.BFMatcher().knnMatch(descriptors, reference_descriptors, k=2)
    good = [a for a, b in matches if a.distance < .65 * b.distance]
    a = np.float32([keypoints[m.queryIdx].pt for m in good])
    b = np.float32([reference_keypoints[m.trainIdx].pt for m in good])
    fitted, inliers = cv2.estimateAffine2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1)
    delta = np.linalg.norm(a[inliers[:, 0] == 1] - b[inliers[:, 0] == 1], axis=1)
    corners = np.array([[0,0,1],[1282,0,1],[0,1690,1],[1282,1690,1]])
    corner_error = float(np.max(np.linalg.norm(corners @ fitted.T - corners[:, :2], axis=1)))
    assert len(delta) >= 500 and corner_error < .1, 'Image is not the registered source pixel geometry'
    return {'method': 'SIFT feature matching, ratio 0.65, affine RANSAC 1px; identity checked on four image corners',
            'inlierFeatures': len(delta), 'medianIdentityDisplacementPixels': round(float(np.median(delta)), 5),
            'p95IdentityDisplacementPixels': round(float(np.quantile(delta, .95)), 5),
            'maxAffineCornerDisplacementPixels': round(corner_error, 5),
            'measuredImageToReferenceAffine': fitted.tolist(), 'adoptedImageToReferenceAffine': [[1,0,0],[0,1,0]]}


def stroke_middle(outer, inner):
    # Match opposite edges of each thin yellow stroke, then use their midpoint.
    a, b = outer[:,0,:].astype(float), inner[:,0,:].astype(float)
    nearest = ((a[:,None,:] - b[None,:,:]) ** 2).sum(axis=2).argmin(axis=1)
    middle = (a + b[nearest]) / 2
    return closed(cv2.approxPolyDP(np.float32(middle[:,None,:]), 1.5, True)[:,0,:])


def extract_bounds(mask, number):
    if number == 1:
        return [closed(TRACK_ONE_BOUNDS['outer']), closed(TRACK_ONE_BOUNDS['inner'])], 'manual centres of visible yellow boundary lines; original pixel vertices retained'
    repaired = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((11,11),np.uint8))
    contours, hierarchy = cv2.findContours(repaired, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    loops = []
    for i, contour in enumerate(contours):
        child = hierarchy[0,i,2]
        if child < 0 or cv2.contourArea(contour) < 5000:
            continue
        # Stroke shells have one immediate child whose enclosed area differs
        # only by the thin yellow stroke; inner map islands are separate shells.
        ratio = cv2.contourArea(contours[child]) / cv2.contourArea(contour)
        if ratio > .7:
            loops.append(stroke_middle(contour, contours[child]))
    loops.sort(key=lambda p: abs(cv2.contourArea(np.float32(p))), reverse=True)
    assert len(loops) == (3 if number == 5 else 2), f'Unexpected yellow loop topology for track {number}'
    return loops, 'HSV yellow mask; 11px morphological closing of short drawing gaps; midpoint of two stroke contours; closed RDP 1.5px'


def extract_line(component):
    points = component['points'].astype(float)
    center = points.mean(axis=0)
    _, _, vectors = np.linalg.svd(points - center, full_matrices=False)
    axis = vectors[0]
    projection = (points - center) @ axis
    return center, [center + axis * projection.min(), center + axis * projection.max()]


def round_pixels(points):
    return [[round(float(v), 3) for v in point] for point in points]


def source_record(path, image, registration):
    return {'path': path.relative_to(SOURCE_ROOT).as_posix(), 'sha256': sha(path),
            'width': image.shape[1], 'height': image.shape[0], 'registrationCheck': registration}


def write_svg(data):
    # Standalone vector diagnostics, never edits or re-encodes an input raster.
    output = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2800 900">',
              '<rect width="2800" height="900" fill="#171c21"/>',
              '<text x="20" y="28" font-size="20" fill="white">Valentine Kart: digitized yellow limits, authored cyan path, literal direction arrows</text>']
    for i, track in enumerate(data['tracks']):
        output.append(f'<g transform="translate({i*555+5},55) scale(.41)">')
        output.append(f'<text x="10" y="30" fill="white" font-size="44">{track["name"]}</text>')
        for loop in track['pixelGeometry']['boundaryLoops']:
            coordinates = ' '.join(f'{x},{y}' for x,y in loop)
            output.append(f'<polyline points="{coordinates}" stroke="#fff000" fill="none" stroke-width="6"/>')
        coordinates = ' '.join(f'{x},{y}' for x,y in track['pixelGeometry']['centerline'])
        output.append(f'<polyline points="{coordinates}" stroke="#39d3ff" fill="none" stroke-width="5"/>')
        for point in track['pixelGeometry']['pickups']:
            output.append(f'<rect x="{point[0]-8}" y="{point[1]-8}" width="16" height="16" fill="#3988ff"/>')
        for arrow in track['pixelGeometry']['boosts']:
            tail,tip = arrow['tail'], arrow['tip']
            output.append(f'<path d="M{tail[0]},{tail[1]} L{tip[0]},{tip[1]}" stroke="#32ce69" stroke-width="10"/>')
            output.append(f'<circle cx="{tip[0]}" cy="{tip[1]}" r="9" fill="#32ce69"/>')
        line = track['pixelGeometry']['startLine']
        output.append(f'<path d="M{line[0][0]},{line[0][1]} L{line[1][0]},{line[1][1]}" stroke="#f54b5d" stroke-width="9"/>')
        output.append('</g>')
    output.append('</svg>')
    (OUT / 'kart-geometry.svg').write_text('\n'.join(output), encoding='utf-8')


def validate(data, matrix):
    report = {'sourceImages':len(data['tracks'])+len(data['holes']), 'originalHashesUnchanged':True,
              'tracks':[], 'golfMarkersInsideMapBoundary':True,
              'limits':'Numeric annotation verification only; this does not prove terrain, collision or gameplay acceptance.'}
    expected_pickups = [4,7,9,15,9]
    for number,track in enumerate(data['tracks'],1):
        assert sha(SOURCE_ROOT / track['source']['path']) == track['source']['sha256']
        assert len(track['pickups']) == expected_pickups[number-1]
        assert track['centerline'][0] == track['centerline'][-1]
        assert track['centerline'][0] == {k:track['start'][k] for k in ('x','z')}
        loops = [np.float32(loop) for loop in track['pixelGeometry']['boundaryLoops']]
        dense_path = resample(track['pixelGeometry']['centerline'],spacing=1)
        min_margin = math.inf
        for point in dense_path:
            distances = [cv2.pointPolygonTest(loop,tuple(point),True) for loop in loops]
            margin = min(distances[0], *[-d for d in distances[1:]])
            min_margin = min(min_margin,margin)
            assert margin > 0, f'{track["name"]}: centerline crosses yellow limit at {point}'
        for point in track['pixelGeometry']['pickups'] + [b['center'] for b in track['pixelGeometry']['boosts']] + track['pixelGeometry']['checkpoints'] + track['pixelGeometry']['optionalBranchPoints']:
            distances = [cv2.pointPolygonTest(loop,tuple(point),True) for loop in loops]
            assert distances[0] > 0 and all(d < 0 for d in distances[1:])
        branch = np.array(track['pixelGeometry']['optionalBranchPoints'])
        for a,b in zip(branch,branch[1:]):
            for point in np.linspace(a,b,math.ceil(float(np.linalg.norm(b-a)))+1):
                distances = [cv2.pointPolygonTest(loop,tuple(point),True) for loop in loops]
                assert distances[0] > 0 and all(d < 0 for d in distances[1:])
        mask = masks(cv2.imread(str(SOURCE_ROOT / track['source']['path'])))['yellow']
        distance_to_yellow = cv2.distanceTransform(cv2.bitwise_not(mask),cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
        loop_reports = []
        for loop in loops:
            points = np.int32(resample(loop,spacing=1))
            error = distance_to_yellow[points[:,1],points[:,0]]
            loop_reports.append({'vertices':len(loop),'samples':len(points),
                'p95DistanceToOriginalYellowPixels':round(float(np.quantile(error,.95)),3),
                'maxDistanceToOriginalYellowPixels':round(float(error.max()),3)})
            assert float(np.quantile(error,.95)) <= 1 and float(error.max()) <= 5
        for boost in track['boosts']:
            assert abs(math.hypot(boost['direction']['x'],boost['direction']['z']) - 1) < 1e-5
        report['tracks'].append({'id':track['id'],'closedStartOnRedLine':True,
            'sourceCenterlineSegmentsInsideYellowCorridor':True,
            'denseCenterlineSamples':len(dense_path),'minimumCenterlineMarginPixels':round(min_margin,3),
            'pickupAndBoostCentersInsideCorridor':True,'checkpointsInsideCorridor':True,
            'boundaryLoops':loop_reports})
    boundary = np.float32([[p['x'],p['z']] for p in data['mapBoundary']])
    for hole in data['holes']:
        assert sha(SOURCE_ROOT / hole['source']['path']) == hole['source']['sha256']
        for kind in ('tee','cup'):
            assert cv2.pointPolygonTest(boundary,(hole[kind]['x'],hole[kind]['z']),True) > 0
    report['passed'] = True
    (OUT / 'validation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    return report


def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    boundary_path = ROOT / 'data/reference/valentine/playable-boundary.json'
    boundary = json.loads(boundary_path.read_text(encoding='utf-8'))
    reference_path = SOURCE_ROOT / 'docs/TEMP/User-Intake/Render Grenze/RenderGrenze.jpg'
    assert sha(reference_path) == boundary['imageSha256']
    reference = cv2.imread(str(reference_path))
    detector = cv2.SIFT_create(nfeatures=1200)
    reference_keypoints, reference_descriptors = detector.detectAndCompute(cv2.cvtColor(reference,cv2.COLOR_BGR2GRAY),None)
    features = (detector,reference_keypoints,reference_descriptors)
    matrix = np.array(boundary['registration']['matrix'])
    data = {
        'version': 1, 'id': 'valentine-user-courses-2026-10-28',
        'coordinateSpace': 'three-xz-metres', 'geometryKind': 'authored-gameplay',
        'heightPolicy': 'No elevation inferred from map pixels. Runtime must sample the existing support/terrain at x,z.',
        'mapBoundary': [{'x':float(p[0]),'z':float(p[1])} for p in boundary['polygon']],
        'registration': {'referenceImage': reference_path.relative_to(SOURCE_ROOT).as_posix(),
            'referenceImageSha256': sha(reference_path), 'referenceImageSize': boundary['imageSize'],
            'source': 'data/reference/valentine/playable-boundary.json#registration',
            'sourceSha256': sha(boundary_path), 'matrix': matrix.tolist(),
            'threeBasis': 'x=gameX; y=height; z=-gameY',
            'controlMaxErrorMetres': boundary['registration']['controlMaxErrorMetres'],
            'annotationMeasurementUncertaintyPixels': 4,
            'annotationAdditionalUncertaintyMetres': round(4*float(np.linalg.svd(matrix[:,:2],compute_uv=False).max()),3),
            'combinedConservativeUncertaintyMetres': round(boundary['registration']['controlMaxErrorMetres']+4*float(np.linalg.svd(matrix[:,:2],compute_uv=False).max()),3),
            'mapBoundaryUncertaintyMetres': boundary['uncertaintyMetres'],
            'limits': ['Existing map registration is approximate, not an original Rockstar GIS transform.',
                       'The thick red outer loop is the map boundary, never a start line.',
                       'Annotation marker extents are symbols, not physical cup or power-up sizes.',
                       'All original JPGs are read-only and retain their own SHA256.']},
        'tracks': [], 'holes': []}
    for number in range(1,6):
        path = INTAKE / 'Valentine Kart' / f'Strecke {number}.jpg'
        image = cv2.imread(str(path))
        color = masks(image)
        sources = source_record(path,image,verify_registration(image,reference,features))
        red = components(color['red'],minimum=150,maximum=2000)
        assert len(red) == 1, f'Start line count {number}'
        center, line = extract_line(red[0])
        centerline = np.array(CENTERLINES[number],dtype=float)
        centerline[0] = centerline[-1] = center
        loops, bounds_method = extract_bounds(color['yellow'],number)
        pickups = components(color['blue'],minimum=200,maximum=800)
        greens = components(color['green'],minimum=400,maximum=1200)
        assert len(greens) == len(ARROWS[number])
        boosts = []
        pixel_boosts = []
        for green,(tail,tip) in zip(greens,ARROWS[number]):
            tail,tip = np.array(tail),np.array(tip)
            position = np.array(green['center'])
            assert np.linalg.norm(position - (tail+tip)/2) < 10
            boosts.append({**world(position,matrix),'direction':world_direction(tip-tail,matrix)})
            pixel_boosts.append({'center':round_pixels([position])[0],'tail':tail.tolist(),'tip':tip.tolist()})
        sampled = resample(centerline)
        optional_branch = [[925,491],[872,480],[823,492],[780,513],[753,543],[742,590],[745,635],[777,693],[777,722]] if number == 5 else []
        shared_checkpoints = [(631,1112),(313,763),(693,246),(948,445),(790,777),(942,961),(815,1340)] if number == 5 else [centerline[i].tolist() for i in np.linspace(0,len(centerline)-2,5,dtype=int)]
        track = {'id':f'valentine-kart-{number}','name':f'Strecke {number}','source':sources,
            'closed':True,'branchFree':number == 5,
            'centerline':[world(p,matrix) for p in sampled],
            'boundaries':{'outer':[world(p,matrix) for p in loops[0]],'inner':[world(p,matrix) for p in loops[1]],
                          'additionalIslands':[[world(p,matrix) for p in loop] for loop in loops[2:]]},
            'boundaryLoops':[[world(p,matrix) for p in loop] for loop in loops],
            'start':{**world(center,matrix),'line':[world(p,matrix) for p in line],
                     'direction':world_direction(centerline[1]-center,matrix)},
            'pickups':[world(p['center'],matrix) for p in pickups], 'boosts':boosts,
            'checkpoints':[world(p,matrix) for p in shared_checkpoints],
            'optionalBranchPoints':[world(p,matrix) for p in optional_branch],
            'pixelGeometry':{'centerline':round_pixels(centerline),'boundaryLoops':[round_pixels(p) for p in loops],
                'start':round_pixels([center])[0],'startLine':round_pixels(line),
                'pickups':round_pixels([p['center'] for p in pickups]),'boosts':pixel_boosts,
                'checkpoints':round_pixels(shared_checkpoints),'optionalBranchPoints':optional_branch},
            'measurement':{'boundaries':bounds_method,'centerline':'manual corridor midpoint observations, straight interpolation, samples at at most 10px spacing',
                'pickups':'centroid of blue connected component; min200px excludes stray dots',
                'boosts':'green component centroid; manually observed literal shaft tail and arrow tip',
                'start':'PCA axis endpoints and centroid of short red component; thick outer map outline excluded by component size'},
        }
        if number == 5:
            track['topology'] = {'kind':'free-branch','commonLapCheckpoints':True,
                'description':'User confirmed the northern junction is freely selectable. Lap progression uses shared checkpoints, not a compulsory northern branch.',
                'optionalBranch':'Western side of the small northern island: diverges from the reference route at pixel925,491 and rejoins at pixel777,722. Literal arrows remain available on both branches.'}
        data['tracks'].append(track)
    for number in range(1,20):
        path = INTAKE / 'Valentine Golf' / f'Loch {number}.jpg'
        image = cv2.imread(str(path))
        color = masks(image)
        tees = components(color['green'],minimum=400,maximum=1000)
        cups = components(color['red'],minimum=150,maximum=1000)
        assert len(tees) == len(cups) == 1, f'Golf marker count {number}'
        tee,cup = tees[0]['center'],cups[0]['center']
        data['holes'].append({'id':f'valentine-golf-{number}','name':f'Loch {number}',
            'source':source_record(path,image,verify_registration(image,reference,features)),
            'tee':world(tee,matrix),'cup':world(cup,matrix),
            'pixelGeometry':{'tee':round_pixels([tee])[0],'cup':round_pixels([cup])[0]},
            'measurement':'centroids of green star and red circle stroke; stray red dots excluded by min150px component area'})
    (OUT / 'courses.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    write_svg(data)
    validation = validate(data,matrix)
    print(json.dumps({'tracks':len(data['tracks']),'holes':len(data['holes']),
        'pickups':[len(t['pickups']) for t in data['tracks']], 'boosts':[len(t['boosts']) for t in data['tracks']],
        'boundaryLoops':[len(t['boundaryLoops']) for t in data['tracks']],
        'minRegistrationInliers':min(s['source']['registrationCheck']['inlierFeatures'] for s in data['tracks']+data['holes']),
        'validationPassed':validation['passed'],'output':str(OUT / 'courses.json')},ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--explore',action='store_true',help='Print source color components without writing outputs')
    args = parser.parse_args()
    explore() if args.explore else generate()
