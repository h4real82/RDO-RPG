# Valentine-Live-Test · RDO-30

## Abschluss- und Übergabenotiz

- **Code-Stand** `codex/rdo-5-shire-rigify` bei `3a45b9ac`. Der Commit sichert die geprüften Änderungen an der Taktikkarte im gemischten Arbeitsbaum.
- **Umgesetzt** Der profilgebundene Atlas umfasst A–D und 35 Referenzen, davon sieben mit offener Zuordnung. Sieben Bauwerke haben acht detaillierte Dach- oder Veranda-Proxys. Sechs vermessene Schattenbäume erscheinen bei kompatiblem Weltprofil als Wireframes im Briefing. Die Kompaktkarte blendet sie aus. Gebäudeauswahl und Abwahl steuern Goldkontur und räumlichen Marker.
- **Verifiziert** Monorepo-Build, zwei Generatortests und 19 Clienttests. Der bisherige Browsernachweis umfasst Desktop und ein Touch-Iframe mit 486 × 610 CSS-Pixeln. Bäume wurden dort auf Desktop gesondert geprüft. Übersicht, Detail und Kontrollbild stehen unter den Ressourcen in Linear. Der frühere exakte Kameravergleich wich unter D3D11 um rund `2 × 10⁻¹² m` ab. Der Smoke-Test erlaubt jetzt ein Epsilon von `1 × 10⁻⁸ m` für die Distanz der Kamerapositionen. Der vollständige D3D11-Smoke bestand auf Desktop und im Touch-Iframe. [RDO-30](https://linear.app/h4real82/issue/RDO-30/taktikkarte-1-valentine-topografie-und-referenzkatalog)
- **Offen bei RDO-30** Belegte Felspositionen und Wireframes, weitere belegte Dach- und Verandasilhouetten sowie der gezielte Browsernachweis der Bäume beim Weltprofilwechsel. RDO-30 bleibt In Progress.
- **Separate Admin-Abnahme** Echter lokaler Admin-Login, Rollen-Negativtest und Live-Freigabe samt Rücknahme der Outdoor-Lampe bleiben offen. [RDO-23](https://linear.app/h4real82/issue/RDO-23/lokale-assets-prufen-und-fur-den-world-editor-freigeben)

## Testumgebung

- **Datum und prüfende Person** …
- **Checkout, Branch, HEAD und Stand lokaler Änderungen** …
- **Browser, Betriebssystem, GPU und ANGLE-Backend** …
- **Gerät, Eingabe, Viewport in CSS-Pixeln und Pixeldichte** …
- **Weltprofil A mit Dekoration, Profil-ID und Revision** …
- **Weltprofil B ohne kompatible Dekoration, Profil-ID und Revision** …
- **Ablage für Screenshots, Logs und Repro-Schritte** …

Pro Testpunkt genau einen Status markieren. Bei Abweichungen Profil, Gerät und Repro-Schritte erfassen. Bei „Nicht prüfbar“ die fehlende Quelle, Berechtigung oder Testumgebung nennen.

### 01 · Regulärer Einstieg und Valentine-Briefing

Über „Neues Einzelspiel“ mit Profil A starten. Kompaktkarte und Briefing öffnen. Gelände, Hauptstraßen, Höhenkonturen, Sektoren A–D sowie die Schalter für Sektoren und Gebäude prüfen.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 02 · Sechs Schattenbäume im Briefing

Die sechs grünen Wireframes zählen (`native-shade-0`, `-1`, `-3`, `-4`, `-6`, `-7`). Bei Kirche und Bahnhof heranzoomen. Stamm, Krone, Bodenkontakt und Lage prüfen. Übersicht und Detail festhalten.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 03 · Wechsel zwischen Briefing und Kompaktkarte

Das Briefing mehrmals schließen und öffnen. Bäume und räumlicher Auswahlmarker erscheinen nur im Briefing. Auf Darstellungsreste achten.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 04 · Gebäudeauswahl und Abwahl

`1 · Bahnhof` wählen, zu `8 · Kirche` wechseln und auf freier Kartenfläche abwählen. Label, Goldkontur und Marker in Übersicht und Nahansicht prüfen.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 05 · Weltprofilwechsel A → B → A

Mit Auswahl und sechs Bäumen starten. Die Sitzung verlassen und Profil B ohne kompatible Dekoration laden. Alte Auswahl, Marker und Bäume sind ausgeblendet. In Profil A zurückkehren und alle sechs Bäume erneut prüfen. Revision und Screenshot für jeden Schritt erfassen.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 06 · Desktop mit Maus und Tastatur

Öffnen, Escape, Fokus-Rückgabe, Mausrad-Zoom, Ziehen und Zoomschaltflächen prüfen. Bei offenem Briefing Spieltasten betätigen. Figur und Spielkamera bleiben stabil. Nach dem Schließen reagiert die Spielsteuerung wieder.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 07 · Schmale Ansicht mit Touch

Bei etwa 486 × 610 CSS-Pixeln und möglichst auf einem realen Touch-Gerät öffnen, verschieben, per Pinch oder Schaltflächen zoomen, auswählen und abwählen. Treffer, Lesbarkeit und Überlagerungen protokollieren.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 08 · Renderer, reduzierte Bewegung und Wiederherstellung

Normale und reduzierte Bewegung vergleichen. Radar und Datenpartikel folgen der Einstellung. Karte, Bäume und Auswahl bleiben lesbar. Wenn möglich kontrollierten WebGL-Kontextverlust, Hinweis und Wiederherstellung prüfen.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 09 · D3D11 und Kamerastabilität

Desktop-Eingabe unter ANGLE/D3D11 wiederholen. Auf sichtbare Kameradrift und Eingabedurchgriff achten. Bei Testabweichung beide Vektoren, Delta und sichtbaren Befund erfassen. Der frühere exakte Vergleich wich um rund 2 × 10⁻¹² m ab.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 10 · Dach- und Verandasilhouetten

Bahnhof, Güterbahnhof, Keanes Saloon, Kirche, Bank, Saints Hotel und Smithfields Saloon schräg betrachten. Dachform, Veranden und Überlagerungen prüfen. Beim Hotel beide Teilgeometrien prüfen. Weitere Lücken mit Referenz-ID und Blickrichtung notieren.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 11 · Felspositionen und offene Kartenreferenzen

Felsquelle und Weltposition prüfen. Solange sie fehlen, den Felsnachweis als „Nicht prüfbar“ festhalten. Referenzen stichprobenartig prüfen. `22 · Kinozelt` bleibt eigenständig, `L22` bleibt ausgeschlossen und offene Referenzen haben keine erfundenen Anker.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

### 12 · RDO-23 · Admin-Abnahme

Mit echtem lokalem Admin-Konto den Asset-Manager am regulären Einstieg öffnen. Mit normalem Konto die Sperre der Admin- und Freigabeaktionen prüfen. Als Admin die Outdoor-Lampe abgleichen, freigeben, die Wirkung prüfen und die Freigabe zurücknehmen. Ergebnis in RDO-23 erfassen.

**Status**

- [ ] Bestanden
- [ ] Teilweise
- [ ] Fehlgeschlagen
- [ ] Nicht prüfbar

**Live-Test-Bewertung / Beobachtung:** …

**Notizen / Bug- oder Issue-Referenz:** …

## Gesamtbewertung Live-Test

- **Ergebnis und wichtigste Beobachtungen** …
- **Offene oder nicht prüfbare Punkte** …
- **Screenshots, Logs und Issue-Links** …

## Freigabe-/Abschlussentscheidung

- [ ] RDO-30 vollständig abgenommen
- [ ] RDO-30 teilweise abgenommen, Ticket bleibt offen
- [ ] Freigabe zurückgestellt
- **Begründung, prüfende Person und Datum** …
- **Separate Entscheidung zu RDO-23** …

## Nächste Schritte

| Offener Punkt | Zuständig | Nächster Schritt | Benötigter Nachweis |
| --- | --- | --- | --- |
| … | … | … | … |
