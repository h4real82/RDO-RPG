# H4R-109 Pferde-Animationsinventar

Stand: 2026-11-13, Runtime-GLBs im aktiven Checkout.

## Ergebnis

Die acht Runtime-Pferde sind jeweils knapp 2.09 MB groß und enthalten laut GLB-JSON je neun Meshes/Primitives, eine Textur und genau einen Animationsclip. Dieser Clip heißt bei allen Varianten `metarigAction.003` und enthält 158 Kanäle. Sein Name belegt weder Schritt, Trab, Galopp noch eine andere Gangart. Der bestehende `selectHorseGaitClip` verwirft ihn deshalb bewusst.

| Variante | GLB-Größe | Knoten | Meshes / Primitives | Clips / Kanäle |
| --- | ---: | ---: | ---: | ---: |
| horse-01 | 2,088,520 B | 88 | 9 / 9 | 1 / 158 |
| horse-02 | 2,088,668 B | 89 | 9 / 9 | 1 / 158 |
| horse-03 | 2,088,668 B | 89 | 9 / 9 | 1 / 158 |
| horse-04 | 2,088,664 B | 89 | 9 / 9 | 1 / 158 |
| horse-05 | 2,088,660 B | 89 | 9 / 9 | 1 / 158 |
| horse-06 | 2,088,696 B | 89 | 9 / 9 | 1 / 158 |
| horse-07 | 2,088,684 B | 89 | 9 / 9 | 1 / 158 |
| horse-08 | 2,088,688 B | 89 | 9 / 9 | 1 / 158 |

## Herkunft und Methode

`data/reference/player-models/sources.json` führt horse-01 auf „Animated Rigged Horse With Saddle“ von Ayan (Sketchfab), CC BY 4.0, zurück. Der dort dokumentierte SHA-256 des Original-GLB ist `173695209a0ef603ade8f7840944f5b20c9a3d7b3df4127567210b05d202e985`; horse-01 ist laut Register unverändert bis auf den Runtime-Dateinamen. horse-02 bis horse-08 sind registrierte Varianten dieser Quelle.

Die Messung las pro Datei den JSON-Chunk des GLB-Containers aus und zählte dessen `nodes`, `meshes`, `primitives`, `animations` und `animations[].channels`. Dateigrößen stammen direkt aus den Runtime-Dateien unter `data/runtime/player-models/horses/horse-01..08/model.glb`. Das ist eine Containerinventur, keine Prüfung der visuellen Gangart, des Bodenkontakts oder der tatsächlichen Texturauflösung.

## Konsequenz für die Abnahme

Die acht Farb-/Skalierungsvarianten liefern keine separat benannten Gangarten. Die Horse-Race-Ansicht darf den generischen Clip nicht als Galopp ausgeben; ein echter Gangartzyklus und sichtbarer Hufkontakt bleiben offen. Für die Bewegungsauswahl braucht es einen geprüften, passend benannten Runtime-Clip oder eine separate visuell validierte Animation.
