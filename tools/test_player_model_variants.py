"""Local asset acceptance: run after create-player-model-variants.py.

Ignored GLBs are optional in a clean source checkout; these checks never generate substitutes.
"""
import hashlib, importlib.util, json, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('player_model_variants',Path(__file__).with_name('create-player-model-variants.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
GLB,ROOT=module.GLB,module.ROOT


@unittest.skipUnless((ROOT/'data/runtime/player-models/characters/cowboy-08/model.glb').exists(),'local roster assets not present')
class PlayerModelVariants(unittest.TestCase):
    def test_sixteen_distinct_self_contained_models_preserve_rigs(self):
        hashes=[]
        for kind,prefix in [('characters','cowboy'),('horses','horse')]:
            for i in range(1,9):
                path=ROOT/f'data/runtime/player-models/{kind}/{prefix}-{i:02}/model.glb'
                model=GLB(path);hashes.append(hashlib.sha256(path.read_bytes()).hexdigest())
                self.assertEqual(len(model.doc['skins']),1)
                self.assertTrue(model.doc['meshes'])
                self.assertFalse(model.doc.get('extensionsRequired'))
                self.assertTrue(all('uri' not in image for image in model.doc['images']))
                for mesh in model.doc['meshes']:
                    for primitive in mesh['primitives']:
                        positions=model.accessor(primitive['attributes']['POSITION'])
                        indices=model.accessor(primitive['indices']).ravel()
                        self.assertLess(int(indices.max()),len(positions))
                        self.assertEqual(len(indices)%3,0)
                        self.assertIn('WEIGHTS_0',primitive['attributes'])
        self.assertEqual(len(set(hashes)),16)

    def test_two_hatless_variants_remove_only_hat_faces_and_preserve_skin(self):
        base=GLB(ROOT/'data/runtime/player-models/characters/cowboy-01/model.glb')
        primitive=base.doc['meshes'][0]['primitives'][0]
        original_faces=len(base.accessor(primitive['indices']))//3
        for index in [6,7]:
            model=GLB(ROOT/f'data/runtime/player-models/characters/cowboy-{index:02}/model.glb')
            current=model.doc['meshes'][0]['primitives'][0]
            self.assertEqual(len(model.accessor(current['indices']))//3,original_faces-814)
            self.assertEqual(model.doc['skins'],base.doc['skins'])
            # Head/skin positions have not been cut or replaced; only index references changed.
            self.assertTrue((model.accessor(current['attributes']['POSITION'])==base.accessor(primitive['attributes']['POSITION'])).all())

    def test_originals_match_preserved_source_hashes(self):
        for kind,id in [('characters','cowboy-01'),('horses','horse-01')]:
            folder=ROOT/'data/raw/player-models'/kind/id
            meta=json.loads((folder/'provenance.json').read_text(encoding='utf-8'))
            self.assertEqual(hashlib.sha256((folder/meta['sourceFilename']).read_bytes()).hexdigest(),meta['sha256'])
            self.assertEqual(hashlib.sha256((ROOT/'data/runtime/player-models'/kind/id/'model.glb').read_bytes()).hexdigest(),meta['sha256'])


if __name__=='__main__':unittest.main()
