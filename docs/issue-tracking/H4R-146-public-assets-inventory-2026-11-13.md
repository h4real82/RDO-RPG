# H4R-146: Statische Client-Dateien, Erstinventur

Stand: 2026-11-13, Checkout `codex/valentine-livefeedback-access`, vor diesem Dokument bei `9408e879`.

## Umfang und Methode

Gezählt wurden alle regulären Dateien unter `apps/client/public` mit PowerShell `Get-ChildItem -File -Recurse`. Der Ordner wird von Vite als statischer Clientbestand behandelt. Die Zählung prüft weder tatsächliche Browserabrufe noch Lizenz-, Herkunfts- oder Rechtebelege.

| Endung | Dateien | Entscheidung für externe Alpha |
| --- | ---: | --- |
| `.ytd` | 4.589 | Ausschließen: Rechte und Zweck der statischen Auslieferung ungeklärt |
| `.glb` | 483 | Ausschließen: Dateiweise Herkunfts- und Weitergaberechte ungeklärt |
| `.png` | 937 | Ausschließen: Herkunft und Weitergaberechte ungeklärt |
| `.css` | 10 | Prüfen: Drittanbieter-Code, Fonts und eingebettete Ressourcen nicht abgeglichen |
| `.html` | 7 | Prüfen: Einbettungen und referenzierte Ressourcen nicht abgeglichen |
| `.jpg` | 3 | Ausschließen bis Bildherkunft und Weitergaberechte belegt sind |
| `.js` | 2 | Prüfen: Drittanbieter-Code und eingebettete Ressourcen nicht abgeglichen |
| `.json` | 4 | Prüfen: Inhalt und mögliche interne Daten nicht abgeglichen |
| `.md` | 1 | Prüfen: öffentliche Auslieferung ist für diesen Dateityp nicht begründet |
| **Gesamt** | **6.036** | **Keine Datei in dieser Erstinventur freigegeben** |

Top-Level-Verteilung: `assets/` 6.011, `frontier/` 3, `minigames/` 21 und `models/` 1. Innerhalb `assets/models/` liegen 481 GLB-Dateien. Die Zählung lässt keine Aussage zu einzelnen Rechten oder zur tatsächlichen Runtime-Nutzung zu.

## Auslieferungsgrenze und Entscheidung

`apps/client/vite.config.ts` bindet mehrere `data/runtime`-Verzeichnisse nur über lokale Vite-Server- und Preview-Middleware ein. Das ist kein Produktions-Allowlist-Gate. Vite kopiert zugleich den Inhalt von `apps/client/public` in den Build. Damit wäre die gesamte statische Public-Fläche Teil des Auslieferungskandidaten, auch wenn eine Datei im sichtbaren Spielpfad nicht verwendet wird.

Dieser Bestand ist nicht als freigabefähiges Alpha-Paket zu behandeln. Keine der 6.036 Dateien wird durch diese Zählung freigegeben. Insbesondere sind Dateiendung, Ordnername und Vorkommen im Repository kein Beleg für Herkunft oder Browser-Weitergaberecht. Diese Inventur entfernt oder verändert keine Runtime-Dateien und macht keine rechtliche Einordnung einzelner Assets.

## Noch offene Abnahme

- Einzeldatei-Manifest mit SHA-256, Herkunft, Rechtebeleg, Attribution und Entscheidung erstellen; ungeklärte Einträge ausgeschlossen lassen.
- Eigenständiges Alpha-Paket mit stabiler Versionskennung und expliziter Allowlist bauen.
- Gebautes Paket und vollständigen Browser-Netzwerkverkehr gegeneinander prüfen; Rohdaten-, Referenz- und historische Runtime-Ausweichpfade ausschließen.
- Sichtprüfung und externe Freigabe für den tatsächlich ausgelieferten Build dokumentieren.

### Build-Asset-Audit (2026-11-13)

`node scripts/verify-h4r-146-release-assets.mjs` prüft jede Datei in `apps/client/dist` gegen das SHA-256-Manifest und lässt ausschließlich Einträge mit `decision: include` passieren. Der Prüfer erzeugt `H4R-146-build-asset-audit-2026-11-13.json` und liefert bei Abweichungen Exit-Code 1.

Der aktuelle Produktionsbuild enthält 6.067 Dateien. Der Audit meldet 6.036 Dateien als nicht freigegeben und 31 Build-Dateien ohne Manifest-Eintrag; `releaseReady` ist `false`. Das belegt, dass der aktuelle Build kein freigabefähiges Alpha-Paket ist. Der Audit ist ein nachgelagerter Prüfschritt, keine Runtime-Allowlist und keine Begrenzung der HTTP-Auslieferung.

**Status dieses Schritts:** Public-Bestand, Datei-Hashes und tatsächlicher Build-Abgleich sind dokumentiert; Herkunfts-/Rechtenachweise, Allowlist-Implementierung, Request-Abgleich und Sichtprüfung bleiben offen. H4R-146 bleibt In Progress.
