# H4R-29 / H4R-47 / H4R-86 / H4R-91 – spielbarer Nachtschnitt

Vom Benutzer autonom freigegeben: vereinfachte 2,5D-Geometrie statt 1:1-Rekonstruktion; L22 bleibt ausgenommen.

1. Bank als begrenzter Pilot: eigene markierte Spielgeometrie, Holzboden, breite Tür und Rampe. Original bleibt Kulisse/Verdeckung, seine Kollisions- und Bodenrolle wird für genau diese Platzierung ersetzt. Keine globale Freigabe aller Gebäude.
2. Maus: Linksklick prüft einen direkten vollständigen Laufweg vor Start, blockierte Ziele werden erklärt. Kein behauptetes Pathfinding. Rechtsklick öffnet verfügbare Aktionen; Rechtsziehen dreht. Q/E dreht, F interagiert; Bewegung folgt der Kamera. Modal, Blur und Recovery brechen Laufziele/Gesten ab.
3. Darts: sechs lokale Übungswürfe am Saloon, eigenes Zielscheibenregelwerk, keine Coins und kein Onlinezustand. Maus und Tastatur, Neustart, sichere Rückkehr.
4. Prüfung: reine Geometrie-/Bewegungs-/Gesten-/Spielregeltests, Pflicht-Build und anschließend serielle Browserprüfung. Breite Map-/Multiplayer-Abnahme bleibt offen.

Zwei unabhängige Hilfsmodule werden gemäß dispatching-parallel-agents getrennt bearbeitet; Runtime-Integration und Bankpilot liegen beim Hauptagenten. Keine gleichzeitigen GPU-Tests und Dateiänderungen.
