# Stitch-Menü: visuelle Nachbesserung 19.10.2026

H4R-85 erneut In Progress nach Benutzerfeedback; Referenz projects/13198547175565752607/screens/361503569235164707 mit MCP frisch abgerufen.

Ursachen: CSS-Streifen ersetzten den Saloon; subtile Licht-/Punktanimation lag hinter starkem Panelblur. Die Charakterroute zeigte nur Kontenkarten bzw. Anmeldung statt des Customizers. Der gerettete Stitch-HTML enthält die Originalbilder eingebettet; diese sind jetzt unverändert unter apps/client/public/frontier vorhanden, mit SHA256/Quelle in provenance.json. Keine externen Modell-/Texturpakete hinzugefügt.

Umgesetzt: Originalsaloon als Hintergrund, deutlichere animierte Lichtüberlagerung und vorhandene Glutbewegung, transparentere Panels. Charakterverzeichnis mit Namens-/Figur-/Pferdebereichen, Porträt und Registrierungsstatus. Sichtbar bei Gast und Providerausfall. Figuren-/Pferdeplätze sind als geplant beschriftete Vorschauflächen; keine behauptete Auswahl, Stats oder Spielwerte. Echte Konten-/Inventar-/Buchungsdaten und Aktionen bleiben erhalten. Kein neues Authschema und kein Live-Deployment.

Validierung am gebauten lokalen Preview http://127.0.0.1:4180/:
- scripts/e2e-stitch-style.mjs: Originalbild HTTP200; Partikeltransform nach Zeit tatsächlich verändert; Porträt geladen; 16 geplante Plätze; OS Reduced Motion beendet Animation; mobile390px ohne Seitenüberlauf; Providerausfall ohne Fakeguthaben.
- scripts/e2e-player-accounts.mjs: alle fünf bisherigen Kontoflows bestanden, Kontoantworten bewusst simuliert.
- Sichtprüfung der Desktop-Menü- und Charakter-Screenshots. Bilder liegen ignoriert in data/runtime/valentine/account-evidence/stitch-*.png.
- Clienttests und Pflicht-Workspace-Build frisch ausführen; Ergebnis im Linear-Abschlusskommentar.

Restgrenze: strukturelle Annäherung an die gewählte Vorlage, keine vollständige Spielmodell-/Pferdekonfiguration oder echte Statistik. Benutzer hat als Live-Adresse erneut nur die Stitch-Referenz angegeben; geprüft wurde deshalb der bekannte lokale Produktionspreview, kein unbekanntes öffentliches Deployment. H4R-85 bleibt bis Benutzerabnahme offen. Die frühere Aussage, das Originalbild sei nicht verfügbar, gilt für diesen geretteten Screen nicht mehr.
