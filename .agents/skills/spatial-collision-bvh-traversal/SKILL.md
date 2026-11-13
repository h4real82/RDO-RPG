---
name: spatial-collision-bvh-traversal
description: Architecture and algorithms for 2.5D/3D collision detection, three-mesh-bvh acceleration, terrain elevation clamping, and building entrance routing.
---

# Skill: Spatial Collision, BVH & Traversal Architecture

Dieser Skill legt die Regeln für performante, deterministische Kollisionsabfragen und Bewegungstraversierung in der 2.5D-Welt fest.

---

## 1. BVH-Beschleunigung (`three-mesh-bvh`)

1. **Statisches Mesh-BVH**:
   - Alle physischen Hindernisse (Gebäudewände, Zäune, Kisten, Theken) und Terrainböden müssen beim Laden mit `computeBoundsTree()` indiziert werden.
   - Raycasting und Sphere-Casting gegen statische Szenerie MUSS über die BVH-Erweiterung (`raycast(raycaster, intersects)`) laufen, um lineare $O(N)$-Geometrie-Scans auf $O(\log N)$ zu reduzieren.
2. **Kollisions-Rollen (`PlacementRoles`)**:
   - `support`: Bodenflächen (Terrain oder Verandaböden), auf denen der Spieler stehen kann.
   - `obstacle`: Vertikale Wände, Barrieren und Möbel, die horizontale Bewegung blockieren.
   - `occluder`: Visuelle Sichtblocker für Kamera-Raycasts.

---

## 2. Traversal & Höhenabtastung (`SourceTraversal`)

1. **Zweistufige Bewegungskontrolle**:
   - **Schritt 1: Horizontale Validierung**: Liegt der Zielpunkt innerhalb der Ortsgrenzen (`VALENTINE_BOUNDARY`) und schneidet der Bewegungsvektor `(from -> to)` kein statisches Kollisionsobjekt (`collision.checkSphere(...)`)?
   - **Schritt 2: Vertikale Anpassung (Surface Clamping)**: Die Höhe $Y$ des Spielers wird über `ground.heightAt(x, z, referenceY)` bestimmt. Liegt der Höhenunterschied über der maximalen Steigung (z. B. $> 0.65$ m pro Schritt), wird der Schritt als Klippe/Absturz verworfen.
2. **Deterministic Fallbacks & Recovery**:
   - Verlässt der Spieler versehentlich den Kollisionsbereich (z. B. durch Ladeverzögerungen oder extreme Glitches), greift `RoadRecovery`: Automatische Rückstellung auf den letzten sicheren Straßen-Messpunkt (`lastSafeTarget`).

---

## 3. Gebäude-Eingänge & Innenraum-Übergänge (`SpatialContext`)

1. **Geometrischer Kontrakt für Türen & Rampen**:
   - Jede spielbare Gebäude-Definition in `data/reference/valentine/buildings/` muss folgende Raum-Invariante erfüllen:
     $$\text{rampStart} - \text{front} \times \text{frontDirection} > 0$$
   - Die Veranda-Rampe muss kontinuierlich von Geländehöhe (`rampLow`) auf Verandahöhe (`floorY`) ansteigen.
   - Die Türöffnung (`doorX \pm \text{doorWidth}/2`) muss zwingend innerhalb der Gebäudebreite liegen.
2. **Pick-Entrance Logik**:
   - Klickt der Spieler auf ein Gebäude von außen, sucht `pickEntrance()` den nächstgelegenen validierten Verandapunkt vor der Türschwelle, statt blind gegen die Außenwand zu laufen.
3. **Indoor / Outdoor Umschaltung**:
   - `SpatialContextResolver` schaltet den Modus um:
     - `outdoor`: Volle Laufgeschwindigkeit, Standardkamera.
     - `approach`: Übergangszone (Veranda/Treppe), Kamera zoomt sanft heran.
     - `indoor`: Innenraum-Drosselung (kein Sprinten), Wände werden semitransparent geschaltet, Ausstiegshinweis (`↗ Draußen`) wird aktiv.

---

## 4. Regeln für Kollisions-Code

- [ ] Niemals unbegrenzte Raycasts ohne Distanzlimit (`maxDistance = 30`) durchführen.
- [ ] Kollisionsabfragen in der Animationsschleife dürfen KEINE temporären `THREE.Vector3` instanziieren (Wiederverwendung statischer Scratch-Vektoren).
- [ ] Jede neue Gebäude-Aktion (Tresen, Spieltisch, Kamin) muss eine gültige `interactionPosition` besitzen, die auf belegtem Boden liegt.

