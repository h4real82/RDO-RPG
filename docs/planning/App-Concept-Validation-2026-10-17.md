# DEV-App-Konzept: Abnahme vom 17.10.2026

Auftrag [H4R-59](https://linear.app/h4real82/issue/H4R-59), Planung [H4R-54](https://linear.app/h4real82/issue/H4R-54). Geprüft im bestehenden Restart-Worktree `codex/rdo-restart-foundation`, Basis `ff200263` mit bereits vorhandenem lokalen Map-Arbeitsstand. Kein Commit/Push oder Merge nach main. Standardvorschau, Inspector und Konzept verwenden dieselben lokalen Quellmodelle.

## Implementierter Umfang

- DEV-Einstieg `?view=app-concept`: Directory, Moduswahl, echtes Solo, Laden/Abbruch, Systemmenü, Settings, Anleitung, Aktivitätsplanung, Projektstand und Fehler-/Fallbackansicht.
- Ein Sessionbesitzer mit Ladegeneration, Readiness, Abbruch und einmaligem Dispose; alte erfolgreiche oder fehlgeschlagene Starts können eine neue Session nicht wiederbeleben oder entfernen.
- Menüs sperren lokale Bewegung und Kamerazoom, leeren gehaltene Bewegungstasten. Escape schließt den obersten POI-Dialog; explizites Systemmenü räumt ihn auf. Schließen ist per Tastatur erreichbar, Tab bleibt im Dialog, Fokus kehrt zum Spiel zurück.
- Drei wirksame lokale Einstellungen: Textgröße 100–150%, reduzierte DOM-Animationen, tatsächlicher Geräte-Pixelfaktor maximal 1/1.5/2. Versionierter Browser-Speicher, validierte Defaults und Reset; blockierter Speicher bleibt bedienbar.
- Keine neue Produktionsnavigation oder Implementierung von Multiplayer, Medien und Minigames. Keine Touch-Weltsteuerung, vollständige Karte oder Online-Abnahme behauptet.

## Frische Prüfungen

| Prüfung | Ergebnis / Evidenz |
| --- | --- |
| `npx pnpm --filter @rdo-rpg/client test` | **83 Tests in 21 Dateien bestanden**. Neue Vertrags-/Bootstrap-/Abbruch-/Settings-/Modaltests zuerst mit erwarteten Fehlern ausgeführt, danach grün. |
| `npx pnpm -r build` | **Exit 0**, Client/Server und gemeinsame Pakete. Bestehende Vite-Hinweise: CJS-API und Bundlegröße. |
| Hauptcheckout | Derselbe Pflicht-Build auch in `D:/Projects/RDO-RPG` mit **Exit 0**. Der neue App-Code liegt weiterhin im separaten Restart, die Planungsdokumente in beiden Checkouts. |
| `node scripts/e2e-app-concept.mjs http://127.0.0.1:4178` | **Exit 0**, zehn Sessionzyklen, keine unerwarteten JS-/HTTP-/Konsolenfehler. |
| Start/Cancel/Retry | Echte Quellszene und echter Startboden; Ladeabbruch mit absichtlich verspäteter alter Anfrage; absichtlicher Manifest-503 zeigt Fehlerseite ohne Canvas und erlaubt erfolgreichen Retry. Der injizierte 503 ist getrennt als erwarteter Fehler protokolliert. |
| Eingabe und Dialoge | WASD bewegt realen Spieler; Pause hält Position und Mausradzoom an; Wiederaufnahme reaktiviert keine alte D-Taste. Am bestehenden `valentine-sheriff`-POI: E → Tab/ShiftTab → Escape/Enter; auch mit extern verlagertem Fokus nur obersten Dialog schließen. |
| Tatsächliche Settings | Auf DPR-2-Gerät sinkt bei Cap 1 Canvasbreite von 2880 auf 1440 bei 1440 CSS-Pixeln. Text 125% ergibt 20px Basis; Reload erhält Wert, Reset funktioniert. |
| Mobil / Fallback | 390×844, 150% Text, kein horizontaler Überlauf; Aktivitäten und unbekannte Ansicht haben Rückweg. Desktop 1440×900. |
| Unabhängiges Review | Ein konkreter Modal-/Escape-/Tab-Befund wurde mit drei neuen Regressionstests behoben und im Browser geprüft. Nachprüfung ohne verbleibenden relevanten Befund im geänderten Umfang. |
| Linear-Abhängigkeiten | Frisch aus 61 Issues gelesen, keine Zyklen. Implementierung von Identität/Lobby blockiert ihre nachfolgende Foundation-Abnahme; keine umgekehrte Schleife. |
| Bestehende Einstiege | `node scripts/e2e-valentine-issues.mjs http://127.0.0.1:4178`: **Exit 0**. Inspector/Standardspiel identische 145 Quellplatzierungen, positive Transformdeterminanten, keine Fehler. Begrenzte vorhandene Straße `0062`, Punkte 12↔20, in beiden Richtungen mit aktiver Kollision bestanden. Keine Vollroutenabnahme daraus ableiten. |

Rohbericht und Screenshots lokal, absichtlich ignoriert:

```text
data/runtime/valentine/test-artifacts/app-concept/report.json
data/runtime/valentine/test-artifacts/app-concept/directory-desktop.png
data/runtime/valentine/test-artifacts/app-concept/solo-gameplay.png
data/runtime/valentine/test-artifacts/app-concept/system-menu.png
data/runtime/valentine/test-artifacts/app-concept/settings-desktop.png
data/runtime/valentine/test-artifacts/app-concept/startup-error.png
data/runtime/valentine/test-artifacts/app-concept/directory-mobile.png
data/runtime/valentine/test-artifacts/app-concept/settings-mobile.png
data/runtime/valentine/test-artifacts/app-concept/activities-mobile.png
```

Desktop-Menü, Systemmenü, mobile Einstellungen und echte Spielszene visuell geprüft. Die visuelle Stichhaltigkeit sämtlicher Gebäude, voller Rundweg und Serverphysik bleiben H4R-27–30. Das DEV-Konzept ist eine prüfbare Bedienungsprobe für die spätere produktive Integration H4R-60.

## Wiederholen

Aus dem Restart-Worktree erst Tests und Build ausführen, dann den lokalen Client starten und die Browserprüfung laufen lassen. Nicht während einer Vite-Browserprüfung neu bauen: Änderungen gemeinsamer Paketartefakte können HMR auslösen und den laufenden Testkontext neu laden.
