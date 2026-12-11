# Präzise Zuarbeit – Saloon / Bank – 19.10.2026

## Musik-Zuarbeit – erledigt

Die vier YouTube-/Mixcloud-/SoundCloud-/Suno-Links sind geliefert und in die Klaviersteuerung aufgenommen. **Du brauchst keine MP3-Adresse bereitzustellen.** Mixcloud und SoundCloud spielen ab. Suno konnte zunächst abgespielt werden, lieferte beim erneuten Test aber eine gesperrte Audioquelle; der Original-Sharelink bleibt als Ausweichweg erhalten. Das konkrete YouTube-Video ist vom Anbieter für die Einbettung gesperrt (150); im Spiel gibt es dafür einen sichtbaren Fehler mit Link zu YouTube. Einzelheiten: `docs/planning/Musik-Anbieter-Test-2026-10-19.md`.

Optional: Gewünschte Getränkenamen und kurze Beschreibungen notieren. Die lokale Testkarte enthält weiterhin Bier/Whiskey/Kaffee/Wasser. Kein weiterer Exportauftrag.

## Damit die Bank mit echten Kontodaten arbeitet

Der Kontodienst ist aktuell nicht konfiguriert (`accounts: false`). Die vollständige bestehende Anleitung liegt unter `docs/runbooks/player-accounts.md` im Restart. Dort sind Registrierung, Mailbestätigung, SQL-Kette und Prüfungen beschrieben.

Serverseitig benötigt werden `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, `ACCOUNT_SESSION_KEY` sowie `PUBLIC_ORIGIN=http://127.0.0.1:4180` für diese Vorschau. Ziel ist eine ignorierte `apps/server/.env` im **Restart-Worktree** oder der Server-Secret-Store; die Werte nicht in Feedback.md/Git oder in den Chat schreiben. Vor dem Live-Anwenden der bereits vorbereiteten Kontenmigration müssen Live-Schema und Historie frisch abgeglichen werden. Die Bank braucht keine zusätzliche eigene Migration. Ein zufälliger Sitzungsschlüssel wird lokal erzeugt, nicht bei jedem Neustart gewechselt.

Optional fachlich vorbereiten: Welche Gegenstände soll die Bank später ankaufen, und zu welchen Spiel-Coinpreisen? Der erste technische Katalog nimmt nur `potion_red` für vorläufig 25 Coins pro Stück. Andere Typen werden nicht automatisch bepreist.

## OpenIV

**Für diesen Funktionsschritt ist kein weiterer Export erforderlich.** Bereits gelieferte Dateien bleiben erledigt. Originalnamen für NPCs/Bankschalter sind ungeklärt `[FLAG: Data Missing]`; daraus entsteht ausdrücklich kein Exportauftrag. Eigene vereinfachte NPCs und ein mit vorhandenen Original-Holztexturen belegter eigener Bankschalter sind eingebaut.
