from pathlib import Path
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo
from hashlib import sha256
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
MAIN = Path('D:/Projects/RDO-RPG')
RESTART = Path('C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG')
sys.path.insert(0, str(RESTART/'tools/rdo_pipeline/src'))
from rdo_pipeline.terrain_coverage import read_sector_terrain_candidates

inputs = {}
def read_snapshot(name, path):
    raw = path.read_bytes()
    inputs[name] = {'path': str(path), 'sha256': sha256(raw).hexdigest(), 'modified': datetime.fromtimestamp(path.stat().st_mtime,ZoneInfo('Europe/Berlin')).isoformat()}
    (HERE/'snapshots').mkdir(exist_ok=True)
    (HERE/'snapshots'/f'{name}.json').write_bytes(raw)
    return json.loads(raw.decode('utf-8-sig'))

manifest = read_snapshot('manifest', RESTART/'data/runtime/valentine/verified-scene/rdo_world_manifest.json')
report = read_snapshot('scene-report', RESTART/'data/runtime/valentine/verified-scene/scene-report.json')
browser = read_snapshot('browser', RESTART/'data/runtime/valentine/test-artifacts/issues-remediation/final-browser-acceptance.json')
terrain_check = read_snapshot('terrain-check',RESTART/'data/runtime/valentine/test-artifacts/terrain-gaps-2026-10-17/report.json')
intake = read_snapshot('terrain-intake',RESTART/'data/runtime/valentine/issues-analysis-2026-10-17/terrain-gap-intake.json')
old_gaps = read_snapshot('previous-gaps',MAIN/'docs/Valentine-Terrain-Restluecken-2026-10-17.json')
if len(manifest['placements']) != report['placementCount']:
    raise ValueError('Concurrent scene update: manifest/report counts differ; retry snapshot')
if browser['parity']['placements'] != len(manifest['placements']):
    raise ValueError('Browser acceptance belongs to another scene; do not label this scene tested')

placements = manifest['placements']
known = {Path(p['asset']).stem for p in placements if p['layer']=='terrain'}
metadata = MAIN/'data/raw/terrain/jklm_07_10/metadata'
tiles = read_sector_terrain_candidates([metadata/'l_09__strm_0_ymap.xml'],list(metadata.glob('*ytyp.xml')),known)
for path in [metadata/'l_09__strm_0_ymap.xml',*sorted(metadata.glob('*ytyp.xml'))]:
    inputs[str(path.relative_to(MAIN))]={'path':str(path),'sha256':sha256(path.read_bytes()).hexdigest()}
recent = {m['model'] for m in intake['models']}
for tile in tiles:
    tile['integrated']=tile.get('modelName') in known
    tile['recent']=tile.get('modelName') in recent
    tile['chunkId']=next((p['chunkId'] for p in placements if Path(p['asset']).stem==tile.get('modelName')),None)
    tile['requiredBy']=next((t['requiredBy'] for t in old_gaps['exportTargets'] if t['archetypeHash']==tile['archetypeHash']),[])

names={'-2:-4':('Nordwest / Geschäftszeile','Hauptstraße, Stall, nördliche Höfe'),'-1:-4':('Nordost / Kirche','Kirche, Friedhof, Wohnhaus D'),'-2:-3':('Südwest / Kino & Höfe','Kinozelt, Westhof, Tiergehege'),'-1:-3':('Südost / Bahnhof','Bahnhof, Auktionshof, Bahnzugang')}
chunks=[]
for chunk,(name,summary) in names.items():
    members=[p for p in placements if p['chunkId']==chunk]
    ix,iz=map(int,chunk.split(':'))
    chunks.append({'id':chunk,'name':name,'summary':summary,'counts':dict(Counter(p['layer'] for p in members)),'count':len(members),
       'bounds':{'minX':ix*250,'maxX':(ix+1)*250,'minY':-(iz+1)*250,'maxY':-iz*250},
       'terrain':[t for t in tiles if t['chunkId']==chunk],
       'status':'Lokal integriert und geprüft; Bereichsabnahme teilweise offen',
       'depends':['Quell-TRS und GLB','Terrain-Dreiecke und Texturen','Material-/Shader-Vorschau','Client-Kollision und Occlusion'],
       'open':['Vollständige Materialsicht','Gesamte Route / Zugänge','Dachüberhang-Messung','Server-Parität']})
landmark_names={'val_01_trainstn_ext':'Bahnhof','val_05_church_ext':'Kirche','val_saloon2':'Keane’s Saloon','val_genstore_ext':'General Store','val_03_stable_ext':'Stall','val_07_magiclantern_ext':'Kinozelt','val_07_resf_ext':'Westhof','val_05_res_d':'Wohnhaus D','val_05_res_e':'Wohnhaus E','val_01_aucyard_stables':'Auktionshof'}
landmarks=[{'model':Path(p['asset']).stem,'label':landmark_names[Path(p['asset']).stem],'x':p['position']['x'],'y':-p['position']['z'],'height':p['position']['y'],'chunk':p['chunkId']} for p in placements if Path(p['asset']).stem in landmark_names]
state={'capturedAt':datetime.now(ZoneInfo('Europe/Berlin')).isoformat(),'scope':'Local working-tree snapshot, not a committed-map or complete gameplay acceptance',
   'placements':len(placements),'layers':dict(Counter(p['layer'] for p in placements)),'sourceTiles':len(tiles),'integratedTiles':len(known),
   'newTiles':len(recent),'chunks':chunks,'tiles':tiles,'landmarks':landmarks,'inputs':inputs,
   'linear':json.loads((HERE/'linear-status.json').read_text()),'browser':{'timestamp':browser['timestamp'],'accepted':browser['accepted'],'errors':browser['errors'],'routes':browser['routes']},
   'terrainCheck':{'passed':terrain_check['passed'],'checkpoints':len(terrain_check['checkpoints']),'timestamp':terrain_check['timestamp']},
   'remainingSourceTilesAreNotAnExportRequest':True,'finalRequestedPerimeterRegistered':False,
   'coordinateSpace':'gameX east, gameY north; Three=[gameX,elevation,-gameY]',
   'workingTreeChangedPaths':subprocess.check_output(['git','status','--short'],cwd=RESTART,text=True).splitlines()}
(HERE/'evidence.json').write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf-8')

def source(path,line,end): return [{'path':path,'line':line,'end_line':end}]
chunk_sources=source('apps/client/src/game/world/WorldChunkManager.ts',17,22)+source('packages/world-contracts/src/constants.ts',1,1)
components=[
 {'id':'sources','type':'external','label':'Quellbestand','sublabel':'Originale + Quell-TRS','tag':'nachgewiesen','pos':[40,40],'size':[220,80],'sources':source('tools/rdo_pipeline/src/rdo_pipeline/inventory.py',32,46)},
 {'id':'assets','type':'backend','label':'GLB + Materialien','sublabel':'Texturen / Shader-Vorschau','tag':'teilweise','pos':[440,40],'size':[220,80],'sources':source('apps/client/src/game/world/ModelAssetCache.ts',12,40)},
 {'id':'manifest','type':'database','label':'Gemeinsames Manifest','sublabel':f'{len(placements)} Platzierungen / 20 Terrain','tag':'lokal integriert','pos':[840,40],'size':[230,80],'sources':source('packages/world-contracts/src/manifest.ts',13,29)},
 {'id':'streaming','type':'backend','label':'Chunk-Streaming','sublabel':'250 m / 3 × 3 Nachbarschaft','tag':'umgesetzt','pos':[505,230],'size':[230,80],'sources':source('apps/client/src/game/world/WorldChunkManager.ts',47,64)+source('apps/client/src/game/world/WorldChunkManager.ts',78,86)}]
for chunk,pos in zip(chunks,[[40,440],[350,440],[660,440],[970,440]]):
    label={'-2:-4':'NW · Geschäftszeile','-1:-4':'NO · Kirche','-2:-3':'SW · Kino & Höfe','-1:-3':'SO · Bahnhof'}[chunk['id']]
    components.append({'id':'chunk_'+chunk['id'].replace('-','m').replace(':','_'),'type':'frontend','label':label,'sublabel':f"{chunk['count']} Instanzen / {chunk['counts']['terrain']} Terrain",'tag':'lokal geprüft · Teilabnahme','pos':pos,'size':[220,84],'sources':chunk_sources})
components += [
 {'id':'viewgate','type':'backend','label':'Dach / Occlusion','sublabel':'Messung + Sichtabnahme','tag':'offen / teilweise','pos':[40,660],'size':[220,80],'sources':source('apps/client/src/game/player/OcclusionController.ts',16,63)},
 {'id':'acceptance','type':'frontend','label':'Vollständige Freigabe','sublabel':'Kernroute + Bereichsabnahme','tag':'noch offen','pos':[505,660],'size':[230,80],'sources':source('scripts/e2e-route-check.mjs',90,118)},
 {'id':'server','type':'backend','label':'Server-Kollision','sublabel':'Legacy-Pixel-AABBs','tag':'Parität fehlt','pos':[970,660],'size':[220,80],'sources':source('apps/server/src/rooms/WorldRoom.ts',222,253)}]
connections=[{'id':'raw-assets','from':'sources','to':'assets','label':'aufbereiten'}, {'id':'asset-manifest','from':'assets','to':'manifest','label':'referenzieren'}, {'id':'load-manifest','from':'manifest','to':'streaming','label':'verteilen'}]
for chunk in chunks:
    cid='chunk_'+chunk['id'].replace('-','m').replace(':','_')
    connections += [{'id':'load-'+cid,'from':'streaming','to':cid,'label':'laden'}, {'id':'check-'+cid,'from':cid,'to':'acceptance','label':'prüfen'}]
connections += [{'id':'view-acceptance','from':'viewgate','to':'acceptance','label':'benötigt'}, {'id':'server-acceptance','from':'server','to':'acceptance','label':'benötigt'}]
cards=[{'dot':'emerald','title':'Lokaler Status · 17.10.2026','items':[f'{len(placements)} Platzierungen, {len(known)} Terrain-Tiles; davon 6 neu integriert.',f"Browser: {browser['parity']['placements']} identische IDs, keine Fehler. Neue Terrainprüfung: {len(terrain_check['checkpoints'])} Punkte.",'Build-/Spielabnahme sind getrennte Gates. Keine vollständige Kartenfreigabe.']},
 {'dot':'amber','title':'Was jeder Bereich benötigt','items':['Passende Terrain-Geometrie und Texturen; originale Asset-Platzierungen.','Darauf: Materialrollen, Kollision, Bodenhöhe und Kamera-Occlusion.','Die Karte daneben zeigt Tile-Bounds und Quellanker, keine begehbare Navmesh.']},
 {'dot':'rose','title':'Offene Abhängigkeiten','items':['Weitere Materialfehler / native Shadersemantik.','Vollständige Kernroute, Dachmessung und Client-/Server-Parität.','64 HD-Entities sind Metadatenbestand: 44 nicht integrierte sind kein pauschaler Exportauftrag.']},
 {'dot':'slate','title':'Evidenzgrenze','items':['Aktuelle Statuszahlen: lokaler Snapshot evidence.json und kopierte Prüfberichte.','Code-Quellenlinks belegen nur die stabile Struktur am Commit ff200263.','Uncommittete Runtime-/Pipelineänderungen sind nicht als Git-HEAD-Inhalt behauptet.','Der endgültige gewünschte Kartenrand ist noch nicht registriert.']}]
candidate={'schema_version':1,'diagram_type':'architecture','meta':{'title':'Valentine · Renderbereiche und Abhängigkeiten','locale':'de','translations':json.loads(Path('C:/Users/h4rea/.agents/skills/archify/examples/locales/de.json').read_text(encoding='utf-8')),
 'output':str((HERE/'abhaengigkeiten.html').relative_to(MAIN)).replace('\\','/'),'quality_profile':'showcase',
 'repository':{'url':'https://github.com/h4real82/RDO-RPG.git','revision':'ff200263f49728b3d829750643e5cf33daac086e','link_mode':'local-only'},
 'legend':{'entries':{'frontend':{'label':'Renderbereich / Ergebnis'},'backend':{'label':'Aufbereitung / Laufzeit / Prüfung'},'database':{'label':'Dateibasierte Szenendaten'},'external':{'label':'Originalquellen'}}}},
 'components':components,'connections':connections,'cards':cards}
(HERE/'candidate.json').write_text(json.dumps(candidate,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'placements':len(placements),'integratedTiles':len(known),'sourceTiles':len(tiles),'chunks':[(c['id'],c['count']) for c in chunks],'candidate':str(HERE/'candidate.json')}))
