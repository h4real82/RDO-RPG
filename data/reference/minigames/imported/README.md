# Erhaltene Gemini-HTML-Exporte

Die vier Laufzeitkopien `archery.html`, `blackjack.html`, `boxing.html` und `duel.html` bewahren die vom Benutzer gelieferten Spiele einschließlich eigener Szenen, Menüs, Regeln, Physik und synthetisierter Audioausgabe. Quelle und SHA-256 stehen in `four-export-provenance.json`. Die Originaldateien unter `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game/` werden nur gelesen.

| Export | Erhaltener Spielinhalt | Eigenständiger Zustand |
| --- | --- | --- |
| Archery | Bogen-Duell mit Winkel, Kraft, Wind, Pfeilwahl, Gegner und Upgrades | Lebenspunkte, Munition und Export-Upgrades |
| Blackjack | 3D-Tisch, sechs Decks, S17, Blackjack 3:2, Split, Double Down, Versicherung und Strategieanzeige | Export-Bankroll startet mit $500 und ist dort zurücksetzbar |
| Boxing | Charakterwahl, Kampfsteuerung, Abwehr, Dead Eye, Ligen, Trophäen und Upgrades | Export startet mit $50; Fortschritt gilt für die geöffnete Sitzung |
| Duell | Artillerie-Duell mit Waffenwahl, Winkel, Kraft, Wind/Wetter und zerstörbarem Gelände | Export-eigene Munition und Rundenwerte |

Diese Angaben beschreiben den gelieferten Quellcode. Sie behaupten keine unabhängig validierte mathematisch optimale Blackjack-Strategie. Die vorhandenen Regeln werden nicht mit den älteren TypeScript-Regelmodulen vermischt. Der Host kennzeichnet die Exporte als eigenständige Übungsspiele; kein Einsatz, Gewinn oder Upgrade wird in `WalletService`, Profile oder die Serverökonomie übertragen. Ein erneutes Öffnen erzeugt eine neue Sitzung. Multiplayer-/Wallet-Anbindung wäre eine eigene geprüfte Implementierung.

## Einbettung und Sicherheitsänderungen

`createImportedGame(parent, {id, title, src})` aus `ImportedGameHost.ts` stellt den vorhandenen `LocalGame`-Vertrag bereit. Er verwendet ein Fenster füllendes Modal mit sichtbarer Schließen-Schaltfläche und `Escape`, Fokus-Rückgabe und einem Iframe mit `sandbox="allow-scripts"`. Nachrichten werden nur vom eigenen Child-Window akzeptiert. Schließen navigiert auf `about:blank` und entfernt den Iframe; dessen Animationsschleifen, Timer und Audio gehören ausschließlich diesem entfernten Kontext.

Das optionale `allowSameOrigin: true` ist für die separat geprüften lokalen Kart-/Golf-Kartenkopien vorgesehen, deren GLB-/Terrain-Zugriffe den lokalen Ursprung benötigen. Die vier hier dokumentierten Exporte benötigen diese Freigabe nicht. Es gibt keinen Wallet- oder sonstigen Elternfenster-API-Bridge.

Der Generator verändert gezielt Abhängigkeits-URLs und Event-Bindungen. Listener-Aufrufe werden über einen Helfer gebunden, der fehlende Targets prüft und synchrone wie asynchrone Callback-Fehler abfängt. Inline-Controls behalten ihren Originalausdruck mit Event-Prüfung und `try...catch`. `window.onload` wird entsprechend gebunden. Der zusätzliche Escape-Listener sendet lediglich die Schließen-Nachricht. Gameplay-Code, Balancing, Inhalte und Darstellung werden nicht neu entworfen.

## Lokale Abhängigkeiten

`apps/client/public/minigames/gemini/vendor/dependencies.json` dokumentiert Quellen, Hashes und Dateigrößen. Three.js bleibt für diese vier Exporte auf dem ursprünglichen r128 (MIT). Tailwind 3.4.17 (MIT) wird mit allen sechs Original-HTML-Dateien als Content kompiliert; beliebige Klassen und Breakpoints bleiben damit verfügbar. Es wird kein Tailwind-CDN-Skript zur Laufzeit benötigt.

Die ursprünglichen Google-Fonts-Familien bleiben erhalten. Ihre heruntergeladenen WOFF2-Schriften sind als Daten-URLs in den jeweiligen CSS-Dateien eingebettet, damit sie auch im Iframe mit opakem Ursprung funktionieren. Font Awesome 6.4.0 enthält seine ursprünglichen Lizenzhinweise; die modernen WOFF2-Faces sind eingebettet, doppelte TTF-Fallbackbytes entfallen. Die Original-URLs stehen im Abhängigkeitsmanifest. Externe Netzwerkanfragen sind für diese vier Spiele nicht erforderlich.

## Reproduktion und Prüfungen

```powershell
node scripts/prepare-gemini-minigames.mjs --dependencies
npx --yes tailwindcss@3.4.17 --input data/reference/minigames/imported/tailwind-input.css --content "D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game/**/*.html" --output apps/client/public/minigames/gemini/vendor/tailwind.css --minify
node scripts/prepare-gemini-minigames.mjs
node --test scripts/prepare-gemini-minigames.test.mjs
npx pnpm --filter @rdo-rpg/client test -- src/game/minigames/imported/ImportedGameHost.test.ts
npx pnpm -r build
```

Die Generatorprüfung verifiziert vorhandene Originaldateien gegen ihre Hashes, die reproduzierte Laufzeitkopie, gültiges JavaScript und lokale Laufzeitabhängigkeiten. Die Hostprüfung deckt Lifecycle, Fokus, Schließen, Absenderprüfung und Text-Escaping ab. Die DOM-Testumgebung lädt keine echten Iframes; Spiel-/Darstellungsabnahme benötigt zusätzlich einen echten Browser.
