"""Stage source-mask metadata only. Raw imports and live geometry stay unchanged."""
import argparse
import json
import hashlib
import sys
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools/rdo_pipeline/src'))
from rdo_pipeline.drawable_materials import decode_drawable_materials
from rdo_pipeline.model_visibility import annotate_glb

parser = argparse.ArgumentParser()
parser.add_argument('--source-root', type=Path, required=True)
parser.add_argument('--output', type=Path, default=ROOT / 'data/runtime/valentine/source-model-mask-staging/candidates')
parser.add_argument('--promote', action='store_true', help='Apply the completely validated metadata batch to generated live GLBs')
args = parser.parse_args()
config = json.loads((ROOT / 'data/reference/valentine/source-model-visibility.json').read_text())
args.output.mkdir(parents=True, exist_ok=True)
report = {'rule': config['rule'], 'assets': []}
for entry in config['assets']:
    raw = (args.source_root / entry['sourcePath']).read_bytes()
    source_hash = hashlib.sha256(raw).hexdigest()
    if source_hash != entry['sourceSha256']:
        raise ValueError('source hash changed: ' + entry['sourcePath'])
    bindings = decode_drawable_materials(raw)
    original = (ROOT / 'data/runtime/valentine/verified-scene' / entry['asset']).read_bytes()
    source = {'file': Path(entry['sourcePath']).name, 'sha256': source_hash}
    result, tail = annotate_glb(original, bindings, source)
    target = args.output / Path(entry['asset']).name
    target.write_bytes(result)
    report['assets'].append({**entry, 'candidate': str(target), 'models': bindings['models'],
                            'previousSha256': hashlib.sha256(original).hexdigest(),
                            'sha256': hashlib.sha256(result).hexdigest(),
                            'unchangedBinaryChunksSha256': hashlib.sha256(tail).hexdigest(),
                            'idempotent': annotate_glb(result, bindings, source)[0] == result})
(args.output.parent / 'model-mask-report.json').write_text(json.dumps(report, indent=2))
if args.promote:
    live = (ROOT / 'data/runtime/valentine/verified-scene').resolve()
    targets = []
    for entry in report['assets']:
        target = (live / entry['asset']).resolve()
        if not target.is_relative_to(live) or hashlib.sha256(target.read_bytes()).hexdigest() != entry['previousSha256']:
            raise ValueError('live asset changed or target escapes runtime')
        targets.append((entry, target))
    provenance_file = live / 'provenance.json'
    provenance = json.loads(provenance_file.read_text())
    indexed = {item['path']: item for item in provenance['assets']}
    for entry, target in targets:
        if entry['previousSha256'] == entry['sha256']:
            continue
        backup = live / 'asset-backups' / (entry['previousSha256'] + '.glb')
        backup.parent.mkdir(parents=True, exist_ok=True)
        if not backup.exists():
            shutil.copy2(target, backup)
        temporary = target.with_suffix('.glb.tmp')
        shutil.copy2(entry['candidate'], temporary)
        temporary.replace(target)
        indexed[entry['asset']] = {**indexed.get(entry['asset'], {}), 'path': entry['asset'], 'sha256': entry['sha256']}
    provenance['assets'] = [indexed[k] for k in sorted(indexed)]
    provenance_file.write_text(json.dumps(provenance, indent=2))
    (live / 'source-model-masks-report.json').write_text(json.dumps(report, indent=2))
print(json.dumps({'assets': len(report['assets']), 'idempotent': all(a['idempotent'] for a in report['assets'])}))
