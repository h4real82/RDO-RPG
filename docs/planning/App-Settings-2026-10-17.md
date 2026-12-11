# Einstellungen: Fähigkeiten statt Scheinoptionen

**Feedback18.10.2026:** Mauskamera/Klickbewegung/Rechtsklickkontext sind neue Fähigkeiten in H4R-86. Q/E-Konflikt mit bestehendem E-Interagieren auflösen; keine wirkungslose Sensitivität vor vorhandenem Yaw-Adapter. Zur Straße zurücksetzen H4R-84 ist eine geprüfte Spielaktion, kein gespeicherter Einstellungswert. Menüanimation H4R-85 muss reduced-motion tatsächlich beachten.

Stand 17.10.2026 · H4R-57 (Katalog), H4R-63 (Integration). „Vorhanden“ bedeutet eine aktuelle Codefähigkeit, nicht bereits eine fertige Einstellungsseite. Der DEV-Prototyp kann einen kleinen überprüften Teil früher anbieten.

Nachtrag derselben Sitzung: Die getrennte DEV-Probe H4R-59 bietet Textgröße,
reduzierte Menüanimationen und DPR-Cap bereits wirksam mit Speicherung/Reset an.
Die Matrix beschreibt weiterhin den Umfang der späteren Produktintegration H4R-63.
Messwerte und Fehlerfälle: [DEV-Abnahme](App-Concept-Validation-2026-10-17.md).

## Status und Speichergrenzen

**Adapter vorhanden:** Funktion ist im aktuellen Renderer/Input nachweisbar und lässt sich gezielt anbinden. **Neu nötig:** fachlich sinnvoll, braucht Implementierung/Tests. **Später:** abhängig von noch nicht vorhandener Technik. **Nicht passend:** als aktuelle Option weglassen. Keine Option wird durch bloßes Speichern einer Checkbox funktional.

Lokale Präferenzen gehören in einen versionierten, validierten Browser-Speicher. Sessionregeln kommen vom Server; Profil-/Charakterdaten über H4R-35. Eingetragene Medien-URLs oder private Join-Codes nicht automatisch geräteübergreifend speichern. Storagefehler ergeben nutzbare In-Memory-Defaults.

| Option | Default / Bereich als Vorschlag | Scope / Persistenz | Tatsächliche Fähigkeit und Umsetzung |
| --- | --- | --- | --- |
| UI-Textgröße | 100%, 100–150% | lokal / Browser | Neu nötig; CSS-Tokens und Umbruch prüfen. DEV kann Textskalierung echt umsetzen. |
| Animation reduzieren | Betriebssystemwert, optional aus/an | lokal / Browser | Neu nötig; DOM-Transitionen/Partikel tatsächlich reduzieren. Kamera-Sicherheits-/Occlusionfunktion bleibt erhalten. |
| Hoher Textkontrast | Standard / erhöht | lokal / Browser | Neu nötig; vollständige Tokenvariante, Fokus/disabled mitprüfen. |
| Sprache | Deutsch zunächst | lokal / Browser | Neue Inhalts-/Übersetzungsstruktur erforderlich; keine englische Schaltfläche ohne Textkatalog. |
| Untertitel/Textdialog | an, skalierbar | lokal / Browser | Später mit tatsächlichen Dialog-/Audioinhalten; Textchat ist keine Untertitelspur. |
| Sichtbare Tastenhinweise | an/aus | lokal / Browser | HUD vorhanden; gezielter Adapter neu nötig. Aktuelle Keymap anzeigen. |
| HUD-Dichte | kompakt / minimal | lokal / Browser | Neu nötig; Ort/Interaktionshinweis nie unauffindbar. DEV-Koordinaten getrennt. |
| Karte öffnen/minimieren | minimiert | lokal / Browser | Minimap-Projektion vorhanden; echte Panel-Steuerung neu nötig. |
| Kamera-Zoom | aktueller Standard, sichtbare Höhe 12–90 m | lokal / Browser | `OrthographicFollowCamera.adjustZoom/resetZoom` vorhanden. Sichere begrenzte Werte. |
| Kamera zurücksetzen | Aktion, kein gespeicherter Boolean | lokal / keines | Adapter vorhanden; Referenzkamera des Inspectors getrennt. |
| FOV | keine Option | — | Nicht passend zur aktuellen Orthografiekamera. Keine wirkungslose 60°–120°-Skala. |
| Mouse-Look/Sensitivität | nicht anzeigen | — | Aktuelle Kamera hat keinen freien First-/Third-Person-Look. Später nur mit entsprechendem Kameramodus. |
| Y-Achse invertieren | nicht anzeigen | — | Ohne Look-Achse nicht passend. |
| Renderauflösung / DPR-Cap | Standard min(Geräte-DPR,2); 1 / 1.5 / 2 | lokal / Browser | `WebGLRenderer.setPixelRatio` vorhanden; Adapter muss Canvas/Viewport und tatsächlichen Backbuffer messen. |
| Qualitätsprofil | nicht als pauschal Low/Ultra anbieten | — | Erst definierte messbare Kombinationen aus tatsächlich vorhandenen Parametern. |
| Anti-Aliasing | Konstruktorstandard an | lokal / ggf. Neustart | Renderer wird damit erzeugt; zur Änderung kontrollierter Neustart nötig. Kein Live-Schalter ohne neue Instanz. |
| Schattenqualität | nicht anzeigen | — | Keine aktuelle schaltbare Shadowmap-Pipeline nachgewiesen. Später. |
| Sichtweite / Chunk-Radius | später | lokal, serverneutral | Streaming vorhanden, aber sicht-/physikrelevante Mindestabdeckung; messen und sichere Untergrenze festlegen. |
| Texturqualität | später | lokal / Browser | Keine alternativen optimierten Texturpakete; nicht nur GPU-Filter umbenennen. |
| FPS-Limit | später; Vorschlag 30/60/unbegrenzt | lokal / Browser | Render-Scheduler neu nötig, Server-Simulation bleibt unabhängig. Hintergrundtab-Verhalten testen. |
| VSync / DLSS / Raytracing | nicht anbieten | — | Keine belegten steuerbaren Funktionen dieser Browser-App. |
| Vollbild | aus; Aktion an/aus | lokal / nicht garantiert persistent | Browser-/Discord-Capability und User-Gesture prüfen; angezeigter Zustand aus tatsächlicher Fullscreen-Änderung. |
| Bewegungsbelegung | WASD zunächst | lokal / Browser | Player-Eingabe vorhanden; zentrale umbelegbare Actionmap neu nötig. Konflikte und Reset prüfen. |
| Interaktion / Abbrechen | E / Escape | lokal / Browser | Aktuell vorhanden; Menü-/Textkontext hat Vorrang. |
| Touch-Weltsteuerung | nicht als fertig aktivierbar | lokal / Browser | Neues Eingabesystem nötig; mobile Menübedienung allein reicht nicht. |
| Gamepad | später / nicht verbunden | lokal / Browser | Kein geprüfter Gamepad-Adapter. Capability und Disconnect vor Anzeige aktiver Optionen. |
| Master-Mute | an bis Audio aktiv zugestimmt | lokal / Browser | Audio-Dienst neu nötig; alle eigenen Audiokanäle und erlaubte Player-Adapter konsistent stoppen/stummschalten. |
| Musik-/Umgebungs-/Effektlautstärke | 70 / 60 / 70%, 0–100 | lokal / Browser | Erst nach getrennten tatsächlichen Audiobussen. Keine Schieberegler ohne hörbare Quelle. |
| Fremde Medien zulassen | aus, je Anbieter/Session opt-in | lokal / Browser | H4R-70/76; Provider wird vor Request erkennbar, keine automatisch geladenen fremden Medien. |
| Kino-Lautstärke / lokal pausieren | lokal, 0–100 | lokal / Browser | Ändert nicht die Host-Zeitleiste. Wieder beitreten synchronisiert soweit Anbieter zulässt. |
| Proximity-Voice / Mikrofon | nicht anbieten | — | Discord-Voice ist nicht automatisch eigene räumliche Audioengine; eigener Dienst/Permissions/Moderation wäre separates Projekt. |
| Chatgröße / Benachrichtigungen | 100%, kompakt | lokal / Browser | Neuer Chat-/Notifications-Dienst nötig; Rate, Fokus und Screenreader berücksichtigen. |
| Sessionname / privat / Kapazität | tatsächliche Serverdefaults | Host / Server | Keine lokale Einstellung. Zugriff, harte Serverobergrenze und Join-Validierung. |
| Wetter / Tageszeit | servergeführte Vorgabe | Host, lokal nur Solo | Legacy-Messages existieren, aber keine durchgängige Quellszenen-Abnahme; erst Adapter + Rollen. |
| Friendly Fire / Einsatzregeln | nicht anbieten | Host / Server | Ohne Kampf-/Wirtschaftssystem nicht funktional; spätere Regelversionen. |
| Medienqueue / Getränkekarte | Host/Moderator | Session bzw. Community-Welt | Aktivitätsverwaltung statt persönlicher Einstellung; H4R-69/71/77. |
| Autosave | Status anzeigen; keine garantierte Cloud-Sicherung | Profil / Server | H4R-35 offen. Lokale Preference-Speicherung nicht als Spielstand-Autosave ausgeben. |
| Daten zurücksetzen | getrennte lokale Settings-Aktion | lokal / Browser | Keine implizite Löschung von Cloud-Spielständen/Erinnerungen; Defaults wiederherstellen. |
| FPS/Ping/Diagnostik | DEV oder optional echtes Messpanel | lokal / keines | Frames lokal messen, Ping erst bei echter Verbindung. Kein Demo-60FPS/24ms. |

## Vertrag und Verhalten

`SettingsV1` enthält nur unterstützte persistierbare Werte, Versionsnummer und sichere Defaults. Unbekannte Keys ignorieren, Werte clampen/validieren, kaputtes JSON verwerfen; Migration versionieren. Geräte-Capability ist flüchtig und wird nicht aus einem alten Save als wahr angenommen. Ein hoher DPR auf schwachem Gerät ist keine garantierte bessere Bildqualität.

Änderungen an lokalen UI-/Audiooptionen wirken unmittelbar und werden bestätigt; Render-Neustartoptionen erhalten „nach Neustart“, keine heimlichen Canvas-Neuerzeugungen. Bei gefährlich unlesbarer Textgröße muss Reset weiter erreichbar bleiben. In Multiplayer darf kein lokaler Graphics-Regler begehbaren Boden oder Serverkollision verändern.

## Erste umsetzbare Auswahl

DEV-Konzept: UI-Textgröße, Bewegungsreduktion und Render-DPR-Cap mit tatsächlicher Wirkung, Versionsspeicher/Reset. Audiooptionen bleiben erklärt inaktiv bis ein Audioadapter existiert. Danach Kamera-Zoom und kompakte Hinweise. Das ist bewusst kleiner als die komplette Matrix und reicht für eine ehrliche technische Probe.

Abnahme: Wert ändern → sichtbare/messtechnische Änderung, Reload → Wiederherstellung, kaputter/gesperrter Speicher → Defaults, Reset → Zustand konsistent, kleiner Viewport → alle Aktionen erreichbar. Keine Wirksamkeitsbehauptung nur aus einem erfolgreich geschriebenen LocalStorage-Key.
