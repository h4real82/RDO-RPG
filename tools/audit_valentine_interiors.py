"""Produce a source-evidence report without changing raw data or runtime manifests."""
import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / 'rdo_pipeline/src'))
from rdo_pipeline.interior_sources import audit_interior_sources


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw-root', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    output, raw = args.output.resolve(), args.raw_root.resolve()
    if output == raw or raw in output.parents:
        parser.error('output must be outside the raw source tree')
    if output.exists():
        parser.error('output already exists; choose a fresh evidence path')
    report = audit_interior_sources(raw)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report['summary']))


if __name__ == '__main__':
    main()
