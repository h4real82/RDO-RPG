# Valentine UNO · gelieferter 3D-Export

H4R-106, Benutzerlieferung vom 29.10.2026. Original: `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game/Valentine UNO/outlaw_uno_3d_rdr2_western_edition.html`. Original unverändert; Hash und reproduzierbare Runtimekopie in `import-provenance.json`.

Der bestehende Einstieg `color-cards/western-uno` lädt jetzt `/minigames/gemini/uno.html` über den isolierten ImportedGameHost. Saloon, Materialien, Kartenanimationen, Syntheseaudio, Eingaben und Regeln stammen aus der Lieferung. Ein Mensch spielt gegen drei lokale Bots. Projekt-Wallet, Serverregeln und private Mehrspielersessions sind nicht angebunden; die bestehende rulesVersion bezeichnet den Projektvertrag, keine bestätigte Regelgleichheit mit diesem Export.

Anpassungen betreffen ausschließlich lokale Abhängigkeiten, defensive Ereignisbehandlung und das Escape-Schließprotokoll. Die benötigten originalen Cinzel-, Rye- und Playfair-Display-Fontfaces werden aus bereits vorhandenen Vendor-Dateien übernommen; UNO erhält eigenes Tailwind-CSS. Bestehende Runtimekopien und gemeinsame Styles der übrigen Spiele bleiben erhalten.

Reproduktion im Restart-Checkout:

1. `node scripts/prepare-gemini-minigames.mjs --uno --dependencies`
2. Den dokumentierten Tailwind-Befehl aus `dependencies.json` ausführen.
3. `node --test scripts/prepare-gemini-minigames.test.mjs`
4. Registry-/Host-Tests und `npx pnpm -r build`.

Die Originalregeln werden durch diese Übernahme nicht als freigegebene Projekt-Mehrspielerregeln ausgegeben. Vollständige Runden-/Balanceabnahme und grafische Benutzerabnahme bleiben offen.
