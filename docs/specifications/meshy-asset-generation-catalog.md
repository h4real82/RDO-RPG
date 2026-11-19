# Meshy.ai 3D Western Asset-Generierung & Standard (RDO-RPG)

## 1. Meshy.ai API als alleiniger 3D-Asset-Standard
Die 3D-Generierung für das RDO-RPG-Projekt erfolgt **ausschließlich über die Meshy.ai API** und die integrierten MCP-Tools. Browser-basierte Tripo-Workflows und ungetestete Smart-Mesh-Auto-Rigs sind vollständig abgelöst.

### Meshy.ai API & MCP Tooling:
- **`meshy_text_to_3d` / `meshy_image_to_3d`**: Direkte Erzeugung hochauflösender GLB-Modelle mit PBR-Materialien (Albedo, Normal, Roughness/Metallic).
- **`meshy_remesh` & `meshy_retexture`**: Topologie-Optimierung (Quad/Tri-Mesh) und PBR-UV-Unwrapping.
- **`meshy_rig`**: Standardisiertes humanoides Skelett-Rigging (21+ Humanoid Bones nach Mixamo/UE-Standard) unter vollständiger Vermeidung von Rigging-Fehlern á la `smart-mesh`.
- **`meshy_animate` / `meshy_text_to_motion`**: Saubere Skelettanimationen (Idle, Walk, Run, Action-Sequenzen) ohne Vertices-Kollaps an Schultern, Hüfte oder Knien.

---

## 2. Visueller Stil & Qualitätskriterien
- **Referenz-Standard**: Ausrichtung an den freigegebenen Modellen in `data/reference/3D modelle/New gens` (z. B. *Running Leather Fashion Girl - Meshy Rigged & Animated.glb*, *Hotel Lobby woman v2.glb*).
- **Realistischer Western-Look**: Texturen mit photorealistischem Albedo-Charakter, subtiler Abnutzung (Patina, Leder-Körnung, Staub, verwittertes Holz, geöltes Metall). Keine untexturierte Blockoptik, kein übertriebener Low-Poly-Comic-Look.
- **Topologie & Rigging-Guardrails**:
  - Manifold-Geometrie ohne invertierte Normalen oder offene Kanten.
  - Kein Vertices-Pinching an Gelenken (Rigging-Kollaps).
  - Maximale Texturauflösung: 2048x2048 WebGL-optimiert (JPEG/WebP-Kompression für Albedo, PNG für Normal-Maps).
  - Polycount-Budget: < 75.000 Dreiecke pro Charakter/Fahrzeug, < 25.000 Dreiecke pro Requisit/Prop.

---

## 3. Asset-Pipeline & Governance
1. **Raw Stage (`data/raw/meshy/`)**: Speicherung des unmodifizierten Meshy-API-Generierungsergebnisses.
2. **Optimization Stage (`scripts/prepare-runtime-3d-asset.mjs`)**: Bereinigung über gltf-transform (Weld, Prune, Dedup, Resample, Meshopt-Kompression).
3. **Production Stage (`apps/client/public/`)**: Erst nach erfolgreicher Integration und visueller Prüfung wird das Asset in den aktiven Client-Pfad überführt (Asset-First-Prinzip).
