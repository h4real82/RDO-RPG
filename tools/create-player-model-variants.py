"""Derive local CC-BY GLBs; preserve source meshes, rigs and texture detail.

Requires numpy and Pillow. No network, paid generation or executable asset content.
"""
from pathlib import Path
import copy, hashlib, io, json, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'data/reference/player-models/variants.json'


class GLB:
    def __init__(self, path):
        data = path.read_bytes()
        assert struct.unpack_from('<II', data) == (0x46546C67, 2)
        n, kind = struct.unpack_from('<II', data, 12)
        assert kind == 0x4E4F534A
        self.doc = json.loads(data[20:20+n])
        size, kind = struct.unpack_from('<II', data, 20+n)
        assert kind == 0x004E4942
        self.bin = bytearray(data[28+n:28+n+size])

    def accessor(self, index):
        a = self.doc['accessors'][index]; v = self.doc['bufferViews'][a['bufferView']]
        dtype = np.dtype({5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']])
        count = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.ndarray((a['count'], count), dtype=dtype, buffer=self.bin,
            offset=v.get('byteOffset',0)+a.get('byteOffset',0),
            strides=(v.get('byteStride',count*dtype.itemsize),dtype.itemsize)).copy()

    def blob(self, data):
        self.bin += bytes((-len(self.bin)) % 4)
        index = len(self.doc['bufferViews'])
        self.doc['bufferViews'].append({'buffer':0,'byteOffset':len(self.bin),'byteLength':len(data)})
        self.bin += data
        return index

    def replace_accessor(self, index, values):
        a = self.doc['accessors'][index]
        a['bufferView'] = self.blob(values.tobytes()); a.pop('byteOffset',None)
        a['count'] = len(values)
        a['min'] = values.min(axis=0).tolist(); a['max'] = values.max(axis=0).tolist()

    def write(self, path):
        # Remove replaced texture/attribute buffers, while retaining all skin and animation accessors.
        assert not any('sparse' in a for a in self.doc['accessors'])
        used = {a['bufferView'] for a in self.doc['accessors'] if 'bufferView' in a}
        used.update(i['bufferView'] for i in self.doc.get('images',[]) if 'bufferView' in i)
        old = bytes(self.bin); views=[]; mapping={}; packed=bytearray()
        for index in sorted(used):
            view=copy.deepcopy(self.doc['bufferViews'][index]);offset=view.get('byteOffset',0)
            packed += bytes((-len(packed))%4);view['byteOffset']=len(packed)
            packed += old[offset:offset+view['byteLength']]
            mapping[index]=len(views);views.append(view)
        for item in self.doc['accessors']+self.doc.get('images',[]):
            if 'bufferView' in item:item['bufferView']=mapping[item['bufferView']]
        self.doc['bufferViews']=views;self.bin=packed
        self.doc['buffers'][0]['byteLength'] = len(self.bin)
        doc = json.dumps(self.doc,separators=(',',':')).encode()
        doc += b' ' * ((-len(doc)) % 4)
        binary = bytes(self.bin) + bytes((-len(self.bin)) % 4)
        data = struct.pack('<IIIII',0x46546C67,2,28+len(doc)+len(binary),len(doc),0x4E4F534A)
        data += doc + struct.pack('<II',len(binary),0x004E4942) + binary
        path.parent.mkdir(parents=True,exist_ok=True); path.write_bytes(data)
        return hashlib.sha256(data).hexdigest()


def components(positions, indices):
    # Weld positional seams solely for identifying disconnected garment parts.
    _, welded = np.unique(np.round(positions,4),axis=0,return_inverse=True)
    parents = list(range(int(welded.max())+1))
    def find(x):
        while parents[x] != x:
            parents[x] = parents[parents[x]]; x = parents[x]
        return x
    for triangle in welded[indices]:
        root = find(int(triangle[0]))
        for other in triangle[1:]: parents[find(int(other))] = root
    roots = np.array([find(int(x)) for x in welded])
    groups = roots[indices[:,0]]
    parts = []
    for group in np.unique(groups):
        faces = groups == group; vertices = positions[indices[faces].ravel()]
        parts.append((faces,vertices.min(0),vertices.max(0),int(faces.sum())))
    return parts


def cowboy_regions(glb):
    primitive = glb.doc['meshes'][0]['primitives'][0]
    positions = glb.accessor(primitive['attributes']['POSITION'])
    indices = glb.accessor(primitive['indices']).ravel().reshape(-1,3)
    regions = {}
    for faces, low, high, count in components(positions,indices):
        if low[1]>160 and high[1]>180 and count>500: regions['hat'] = faces
        if low[1]>90 and high[1]>150 and high[1]<157 and count>1000: regions['shirt'] = faces
        if low[1]>0 and low[1]<10 and high[1]>100 and count>1000: regions['pants'] = faces
    assert set(regions)=={'hat','shirt','pants'}, 'Source changed: garment regions must be reviewed'
    assert int(regions['hat'].sum()) == 814, 'Hat component changed; never cut by a guessed height'
    return primitive, positions, indices, regions


def recolor_cowboy(glb, recipe):
    primitive, positions, indices, regions = cowboy_regions(glb)
    uv = glb.accessor(primitive['attributes']['TEXCOORD_0'])
    image_ref = glb.doc['images'][0]; view = glb.doc['bufferViews'][image_ref['bufferView']]
    start = view.get('byteOffset',0)
    image = Image.open(io.BytesIO(bytes(glb.bin[start:start+view['byteLength']]))).convert('RGB')
    pixels = np.asarray(image).astype(np.float32)
    for region, color in recipe['colors'].items():
        mask = Image.new('L',image.size); draw = ImageDraw.Draw(mask)
        for triangle in indices[regions[region]]:
            draw.polygon([(float(uv[i,0]*(image.width-1)),float(uv[i,1]*(image.height-1))) for i in triangle],fill=255)
        weight = np.asarray(mask.filter(ImageFilter.GaussianBlur(.35))).astype(np.float32)/255
        luminance = pixels @ np.array([.2126,.7152,.0722])
        mean = max(20,float(luminance[weight>.5].mean()))
        target = np.array(color,dtype=np.float32)
        tinted = np.clip(target[None,None,:]*(luminance[:,:,None]/mean),0,255)
        pixels = pixels*(1-weight[:,:,None])+tinted*weight[:,:,None]
    output = io.BytesIO(); Image.fromarray(np.clip(pixels,0,255).astype('uint8')).save(output,format='PNG')
    image_ref['bufferView'] = glb.blob(output.getvalue()); image_ref['mimeType']='image/png'
    if recipe.get('hat') == 'none':
        # Drop only the verified disconnected hat component. Preserve head/hair.
        filtered = indices[~regions['hat']].reshape(-1,1)
        glb.replace_accessor(primitive['indices'],filtered)
    elif recipe.get('hat') == 'wide':
        vertices = np.unique(indices[regions['hat']]); positions[vertices,0]*=1.16;positions[vertices,2]*=1.12
        glb.replace_accessor(primitive['attributes']['POSITION'],positions)
        normals = glb.accessor(primitive['attributes']['NORMAL'])
        normals[vertices,0]/=1.16; normals[vertices,2]/=1.12
        normals[vertices] /= np.maximum(np.linalg.norm(normals[vertices],axis=1,keepdims=True),1e-8)
        glb.replace_accessor(primitive['attributes']['NORMAL'],normals)


def derive(kind, recipe):
    source_id = 'cowboy-01' if kind=='characters' else 'horse-01'
    raw = ROOT/'data/raw/player-models'/kind/source_id
    provenance = json.loads((raw/'provenance.json').read_text(encoding='utf-8'))
    source = raw/provenance['sourceFilename']
    assert hashlib.sha256(source.read_bytes()).hexdigest()==provenance['sha256']
    glb=GLB(source)
    if kind=='characters': recolor_cowboy(glb,recipe)
    else:
        # Source materials 0/1 are saddle and trim, 2 is the horse coat; preserve eyes/bridle.
        for index,key in [(0,'saddle'),(1,'trim'),(2,'coat')]:
            rgb = np.array(recipe['colors'][key],dtype=float)/255
            linear = np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
            glb.doc['materials'][index]['pbrMetallicRoughness']['baseColorFactor'] = linear.tolist()+[1]
    old_roots=glb.doc['scenes'][glb.doc.get('scene',0)]['nodes']
    glb.doc['nodes'].append({'name':f"authored-variant-{recipe['id']}",'children':old_roots,'scale':recipe['scale']})
    glb.doc['scenes'][glb.doc.get('scene',0)]['nodes']=[len(glb.doc['nodes'])-1]
    glb.doc['asset']['extras']={'variant':recipe['id'],'derivedFrom':provenance['source'],'license':provenance['licenseUrl'],'changes':recipe}
    target=ROOT/'data/runtime/player-models'/kind/recipe['id']
    if (target/'model.glb').exists():
        assert (target/'provenance.json').exists(), 'Refusing to overwrite an untracked local model'
        previous=json.loads((target/'provenance.json').read_text(encoding='utf-8'))
        assert previous.get('derivedFrom')==source_id, 'Refusing to overwrite another source'
    digest=glb.write(target/'model.glb')
    meta={**provenance,'id':recipe['id'],'title':recipe['label'],'derivedFrom':source_id,'sha256':digest,'modifications':recipe,'recipe':'data/reference/player-models/variants.json'}
    (target/'provenance.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
    authored=ROOT/'data/raw/player-models'/kind/recipe['id'];authored.mkdir(parents=True,exist_ok=True)
    (authored/'recipe.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
    return {'id':recipe['id'],'sha256':digest,'bytes':(target/'model.glb').stat().st_size}


if __name__=='__main__':
    catalog=json.loads(CATALOG.read_text(encoding='utf-8'))
    for kind in ['characters','horses']:
        for recipe in catalog[kind]: print(json.dumps(derive(kind,recipe)))
