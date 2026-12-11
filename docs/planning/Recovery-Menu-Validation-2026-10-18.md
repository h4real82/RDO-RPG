# Straßenrücksetzung und Menü – lokale Abnahme

Stand 18.10.2026, Europe/Berlin. Benutzerfreigabe der Feedback-Auswertung umgesetzt für [H4R-84](https://linear.app/h4real82/issue/H4R-84) und [H4R-85](https://linear.app/h4real82/issue/H4R-85). Aktiver Code: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`, Branch `codex/rdo-restart-foundation`. Main erhält diese Dokumentation, keine Übernahme der Restart-Runtime.

Im normalen lokalen Build unter [Valentine öffnen](http://127.0.0.1:4180/) nach Neuladen: Solo-Vorschau starten → Escape oder Menü → **Zur Straße zurücksetzen** → Fortsetzen.

## Ergebnis und Quellen

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| H4R-84: sichere Befreiung | Pausiertes Systemmenü der lokalen Solo-Szene | Original-Straßenpunkte aus `ground-truth-traces.json`, `road_new_hanover.json`; belegter Spawn `valentine:road:0059#18` | P1 | Letzten sicheren Originalpunkt merken, dann geprüften Spawn als Fallback; vor Anwendung vollständig laden und aktuelle Boden-/Kapsel-/Grenz-/Ausgangsprüfung durchführen. |
| Fehlerhaft geladenes Hindernis | Gesamte Zielnachbarschaft aus neun Chunks | Aktueller WorldChunkManager / Originalmanifest | P1 | Fehlgeschlagene Platzierungen erfassen; Recovery ohne vollständige Umgebung verweigern. Gültiger Boden allein reicht nicht. |
| Diagnose und alter Input | Runtime und Sessionwechsel | SourceTraversal, AppSessionController | P1 | Blockiergrund/Start/Ziel und vorhandenen Mesh-Treffer für DEV-Reproduktion kopieren. Gehaltene Bewegung löschen; doppelte Requests serialisieren und verspätete Ergebnisse nach Leave verwerfen. |
| H4R-85: Menüfeedback | Directory, Unterseiten, Systemmenü | Gewählter Stitch-Screen `3685448016174192a49f29d4d05186f2` | P1 | Exakter dreiteiliger Header, bewegtes warmes Licht/Partikel, halbtransparente Blurflächen; Dekoration ohne Pointerzugriff. |
| Nicht verfügbares Hintergrundoriginal | Menü-Dekoration | Alter Stitch-Bildlink HTTP403, [FLAG: Data Missing] | P3 | Vorhandene Projektillustrationen und CSS-Holzatmosphäre; keine pixelgenaue Bildtreue behauptet. Optionaler Originalexport blockiert keine Funktion. |

Die Zielhöhe stammt aus geladenen Bodendreiecken, keine geschätzte Straßenhöhe. In der Browserprobe: X −310.1441, Y 116.6460919869765, Z −788.7001. Straßenbreite wird nicht aus Traces erfunden. Boundingboxen dienen nur als Vorfilter für die Dreieckskörperprüfung. Bestehende Bewegungskollision und Quellenplatzierungen bleiben unverändert.

## Frische Validierung

- 97/97 Clienttests in 23 Dateien. Bodenlücke, Stufe/Wand, konkaver Rand, Kapselkontakt, Fallback, kein gültiges Ziel, Cancel/Doppelrequest und Sessionadapter geprüft.
- Review-P2 mit RED→GREEN behoben: Terrain lädt, Hindernis scheitert → echte WorldChunkManager→RoadRecovery-Kette verweigert Anwendung. Kein automatischer Retry pro Frame.
- DEV-Recovery: zwei Browserfälle ohne unerwartete Fehler; kontrolliert ungültige Position → diagnostizierte Grenzblockade → Menü/Reset → echte Bodenhöhe → Weiterlaufen mit Kollision. Alte gehaltene Taste bewegt nach Reset nicht weiter.
- Normale Produktion: drei Start/Leave-Zyklen, tatsächlicher Menü-Reset, genau ein aktives Canvas bzw. null nach Leave; keine veröffentlichten DEV-APIs.
- Zehn vollständige DEV-Lifecycle-Zyklen einschließlich verspätetem Load, Abbruch, neuer Session, Fehler/Retry, POI-Menü und wirksamen Einstellungen bestanden. Dieser Lauf lag unmittelbar vor dem reinen Ladevollständigkeits-Fix; gezielte Recovery-, Produktions- und zwölf Input-Guard-Fälle danach erneut bestanden.
- Menü: exakter Header, zwei tatsächlich laufende CSS-Animationen, Blur12px und Panel-Alpha0.72; Einstellung und Betriebssystempräferenz stoppen Animationen. Desktop1440 sowie1024/390 bei150% Text, sichtbarer Solo-Fokus und Touch-Zielgrößen bestanden. Desktop/Reset/Mobilbilder gesichtet.
- Unabhängige Prüfung: 31/31 fokussierte Tests, Pflicht-Build Exit0, keine offenen Befunde nach dem Fix.
- `npx pnpm -r build` in Restart und Main Exit0. Bekannte CJS-/Bundlegrößenwarnungen; keine neue Abhängigkeit.

Rohberichte liegen lokal unter `data/runtime/valentine/test-artifacts/`: `road-recovery/review-green-report.json`, `frontier-feedback/production-report.json`, `frontier-shell/recovery-final-report.json`, `frontier-layout/recovery-final-report.json`, `input-guards/recovery-final-report.json`, `app-concept/report.json`, `recovery-menu/client-tests.json`. Kompakter gehashter Index: [Evidenz](evidence/recovery-menu-2026-10-18.json).

## Grenzen und nächster Sprint

Die kontrollierte ungültige DEV-Position reproduziert nicht die unbekannte ursprüngliche Festhäng-Stelle des Benutzers. Recovery ist eine Befreiungsfunktion; H4R-29/28/30 bleiben für Ursachen, fehlendes Terrain und volle Route offen. Online-/Rennen-Recovery muss später servergeführt werden. Keine Coins, Rundenbelohnungen oder Netzwerkaktionen werden hier erzeugt.

Manifest unverändert:150 Platzierungen,25 Terrain-Tiles, SHA256 `4823c2651fb5715573fa3582807734f07abf36186113731a77a99cc7def43be8`. Originalfeedback unverändert: `956e1098d1929d2b354140bca01fa52b459fc16e0fbac307bfd36ba738280f90`. Rohassets, Datenbank, Discord-Portal und Git-Veröffentlichung bleiben außerhalb dieses Schritts.

1. H4R-29/32: konkrete Blockierstellen und Verdeckung/Etagenansicht an echten Quellobjekten beheben.
2. H4R-86: Klickbewegung, Rechtsklick/Drag und Kamera-/Interaktionskonflikte angehen.
3. Identität/Persistenz/private Lobby und H4R-87/88 vor persistentem Coin-Poker. 100 Coins gelten pro neuer Valentine-Session, keine Wiederholung bei Reconnect/Reload derselben Session.
4. Poker für2–3 Personen, danach Bar/Musik und Video; Innenräume und zusätzliche Spiele bleiben eigene Abnahmen.

[Deine genaue optionale Nebenaufgabenliste](../Valentine-Nebenaufgaben-2026-10-17.md). Keine neue Pflichtlieferung und kein weiterer OpenIV-Export nötig.

