---
name: gameplay-mechanics-economy-loop
description: Architecture of minigames, QTE loops, WalletService betting idempotency, state transitions, and responsive Western game feel.
---

# Skill: Gameplay Mechanics, Minigames & Economy Loop

Dieser Skill definiert die Standards für die Entwicklung und Erweiterung interaktiver Minispiele, Transaktionen und Spielmechaniken in RDO-RPG.

---

## 1. Modulare Minispiel-Architektur

1. **Zweiteilige Trennung (Rules vs. Presentation)**:
   - Jedes Minispiel besteht aus zwei strikt getrennten Schichten:
     1. `*Rules.ts`: Reine, UI-unabhängige Spiellogik, State Machine und deterministische Mathematik (z. B. Kartendecks, QTE-Toleranzen, Flugkurven). Muss zu 100% ohne DOM oder Three.js unit-testbar sein.
     2. `definition.ts`: Erzeugt das UI-Tableau (`VenueDialog`), bindet DOM-Buttons, animiert Fortschrittsbalken und wickelt die UI-Events ab.
2. **Standard-Lifecycle über `MinigameHost`**:
   - Status-Sequenz: `idle` $\rightarrow$ `loading` $\rightarrow$ `active` $\rightarrow$ `leaving` $\rightarrow$ `closed`.
   - Das Spiel-Objekt muss ein Interface mit `open()`, `isOpen` und `dispose()` implementieren.

---

## 2. Economy & Wallet-Transaktionssicherheit

1. **Strikte Wetteinsatz-Phasen (`WalletService`)**:
   - **Phase 1: Reservierung (`reserveBet(amount)`)**:
     Prüft Guthaben vor Spielbeginn. Reicht der Kontostand nicht aus, wird die Runde gar nicht erst gestartet. Der Einsatz wird sofort vom HUD-Guthaben abgezogen.
   - **Phase 2: Abrechnung (`settlePot(winner)`)**:
     Bei Spielende wird der Pot gutgeschrieben:
     - Sieg: Auszahlung des Gewinns (z. B. $2\times$ Einsatz bei 1:1 Duellen, $2.5\times$ bei Blackjack).
     - Niederlage: Pot verbleibt bei der Bank / dem Haus.
     - Unentschieden / Push: Voller Einsatz wird zurückerstattet.
2. **Zero-Loss Disconnect-Schutz**:
   - Schließt der Spieler das Fenster vorzeitig oder bricht die Verbindung ab, MUSS im `dispose()` ein automatischer `refund()` aufgerufen werden, wenn die Runde noch nicht regulär beendet war. Kein Coin-Verlust durch UI-Fehler!

---

## 3. Western Game Feel ("Juice") & QTE-Mechaniken

1. **Spürbare Progression & Feedback**:
   - Balken (Stamina, Intoxikation, Bogenzug) nutzen dynamische Farbverläufe (Grün $\rightarrow$ Gelb $\rightarrow$ Rot/Pulsieren bei kritischen Werten).
   - Audio-visuelles Feedback: Bei Treffern (Bullseye, perfekter Schluck, Blackjack) sofort optische Akzente (z. B. Goldrahmen, Toast-Nachrichten, animierte Icons) setzen.
2. **Rhythmische QTE-Fenster**:
   - Schluck- oder Schlagmechaniken nutzen abgestufte Treffer-Fenster:
     - *Perfekt* ($\le 90$ ms): Maximaler Bonus, minimaler Ausdauerverbrauch.
     - *Gut* ($\le 220$ ms): Reguläre Werte.
     - *Verfehlt* ($> 220$ ms): Strafe (Hustenkrampf, Fehlschlag, doppelter Ausdauerabzug).
3. **Intoxikations-Verzögerung (Promille-Lag)**:
   - Mit steigendem Alkoholspiegel wird ein motorischer Input-Lag simuliert (z. B. $+50$ ms pro $20\%$ Intoxikation bis max. $450$ ms), um Trunkenheit mechanisch spürbar zu machen.

---

## 4. Checkliste für neue Aktivitäten

- [ ] Wurde das Minispiel in `data/reference/minigames/registry.json` und im `building.json`-Anchor registriert?
- [ ] Gibt es für jede Spielvariante eine `variants/*.json` mit `schemaVersion`, `minBet` und `rulesVersion`?
- [ ] Sind alle Geldbeträge über `WalletService` oder `formatCoins()` abgesichert?
- [ ] Existiert ein vollständiger Vitest-Test (`*.test.ts`) für das Regelwerk?

