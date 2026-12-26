# Agenten-Workflow für RDO-RPG

Linear führt Status, Zuständigkeit, Blocker und Abnahme. Git führt Regeln, technische Verträge und Revisionen. Obsidian bleibt Wissensquelle. Das [Teamdokument in Linear](https://linear.app/h4real82/document/active-tooling-and-pipeline-registry-ssot-14a59b5f22b3) verweist auf diese Datei. Das [Issue-Template](LINEAR-ISSUE-TEMPLATE.md) und die [Modell- und Profilmatrix](models-registry.json) pflegen ihre Daten jeweils einmal. Spiel- und Anlagenregeln stehen in [AGENTS.md](../../AGENTS.md). Die technische Übergabe beschreibt das [Handoff-Runbook](../runbooks/agent-handoff.md).

## Auftrag und Profil

| Auftrag | Profil |
| --- | --- |
| Neue Verträge oder Migration über Systemgrenzen | plan-architecture |
| Gameplay-/UI-Änderung mit vorhandenem System | plan-feature |
| Freigegebener Multi-File-Fix für State, Kollision, Reconnect oder Migration | act-crosscutting |
| Verifizierte Zielliste und klarer Test | act-bounded |
| Begrenzter Auftrag mit mehreren abhängigen Änderungen, Cline Thinking-Smoke bestanden | act-deepseek-pro |
| Lesender Audit oder bestätigter Doku-/Linear-Nachtrag | audit-readonly bzw. act-docs |
| UI, Map, Mount, Hufe und Render abnehmen | verify-visual |
| Visuelle Konzeptprüfung in Antigravity | plan-visual-review |
| Geprüfter Bake, Validator oder Kataloglauf | act-asset-pipeline |

`node scripts/verify-agent-registry.mjs --matrix` zeigt Tool, Modell, Aufwand, Modus, Rolle und Fallback. `--start <profil> <RDO-ID>` erzeugt die Startzeile. Vor Arbeit genau eine Rolle nennen. Die fachliche Spezialisierung kann das Issue präzisieren. Plan liest und klärt. Act setzt einen freigegebenen Auftrag um. Sicht- und Abschlussprüfung mit Schreibschritten läuft in Act. Falls ein Profil fehlt, den belegten Fallback wählen und die tatsächliche Auswahl dokumentieren. Unklare Voraussetzungen oder Scopewechsel führen zurück zu Plan. Mehr Aufwand setzt einen konkreten offenen Konflikt voraus. Bei „Sehr hoch“ die native Einstellung im tatsächlichen Profil bestätigen.

**Geschwindigkeit bleibt Standard.** Der 1,5×-Schalter bleibt für Routinearbeit, Audit, Planung, Abnahme, Batchläufe und Hintergrundprüfungen aus. Er ist für einen konkret zeitkritischen Einzellauf erlaubt, wenn der Benutzer den höheren Kontingentverbrauch dafür ausdrücklich akzeptiert und die Oberfläche ihn anbietet. Nach diesem Lauf zurück auf Standard.

## Pre-Flight

1. RDO-Issue, Status, Abhängigkeiten, Scope und freigegebenen Auftrag öffnen. Ähnliche Issues suchen. Bestehende Aufgaben, Labels und Beziehungen wiederverwenden. Fehlende Daten konkret ans Issue schreiben.
2. Checkout, Branch, HEAD, bereits offene Dateien und Besitz prüfen. Für neue Schreibarbeit aus einem gemischten Checkout isolieren. Vorhandene Fremdänderungen erhalten. Nur eindeutig zugeordnete Hunks übernehmen. Der Handoff ist kooperativ. Git-/Gemini-Zuständigkeit gemäß Runbook prüfen. Cline arbeitet in einem reservierten, Codex-owned Checkout mit genau einem Schreiber.
3. `node scripts/agent-workflow.mjs preflight <auftrag.json>` prüft Worktree, Basis-SHA, Schreiber und Profil. Der Auftrag enthält issue, team, checkout, branch, baseSha, profile, tool, model, effort, mode, role und approval. Die Auswahl im UI vorab selbst bestätigen. Die CLI kann sie nur gegen den Auftrag abgleichen.
4. Existierende Pfade, Call-Sites, Verträge und physische Assets mit gezielten Suchen belegen. Nur freigegebene Zielpfade und Verhalten bearbeiten. Fehlende Voraussetzungen benennen. Fantasie-Code, ungefragte Refactorings und Zusatzfeatures liegen außerhalb des Auftrags. Patch und Nachweise auf das Issue begrenzen.

## DeepSeek und Cline

Cline erhält pro Issue einen kurzen englischen Ausführungsabschnitt mit verifizierten Lese- und Zielpfaden, zu erhaltendem Verhalten und prüfbarer Abnahme. Gezielt editieren und kurz Dateien, Test-/Build-Ergebnis und Revision melden. Server-seitige Suche, URL- und Datei-Tools aus dem [November-Release](https://api-docs.deepseek.com/news/news261113/) sind unabhängig von lokalen Cline-Tools. Nur benötigte Tools aktivieren und keine Secrets in externe Tools übertragen.

Bei Chat Completions mit Thinking und Tools muss derselbe Client vorheriges `reasoning_content` über Folge-Turns erhalten. Bei einem Fehler den Provider-Roundtrip prüfen. Übergaben und öffentliche Belege enthalten nur Ergebnisse und Entscheidungen. Thinking für die gewählte Route im tatsächlichen Cline-Profil mit einem lesenden Zwei-Turn-Smoke prüfen. [Thinking-Spezifikation](https://api-docs.deepseek.com/guides/thinking_mode/)

## Post-Flight

1. Scope und Diff prüfen, aufgabenbezogene Tests dokumentieren und jeden Agentenauftrag mit `npx pnpm -r build` abschließen. Lokale Runtime, Plattform-Fixture und Live-Abnahme im Ergebnis eindeutig benennen. Nur die geprüften Pfade committen. Vor temporärer Auslagerung Quellen, physische Zielpfade, Hashes und Rückweg prüfen.
2. Sichtbare Änderungen an UI, Karte, Spiel oder 3D benötigen einen geöffneten, aussagekräftigen Screenshot, Render oder Vergleich im zuständigen Issue. Für Hufe Ansicht, Gangart und Methode bezeichnen. Für intern gebliebene Arbeit einen technischen Beleg mit kurzer Begründung liefern. Andere Issues können direkt zum selben Beleg verlinken.
3. `node scripts/agent-workflow.mjs close <abschluss.json> --check` prüft Basis-SHA, Ergebnis-SHA, Issue-Zuordnung, Ergebnis, Prüfbericht und Sichtbeleg. Das Datenformat steht am Anfang des Skripts. Für Linear zuerst Commit/Belege zurücklesen, danach Done setzen und Status erneut lesen. Bei unklarer Antwort erst lesen, fehlende Schritte idempotent fortsetzen. Linear-UI-Statuswechsel bleiben technisch möglich. `audit <abschluss.json> ...` prüft bereitgestellte Belegpakete lesend. Bei Ausfall Belegpaket lokal bereitstellen und Status offen lassen.

## Modellpflege

Alle 14 Tage oder beim Toolwechsel die eine JSON-Datei prüfen. `node scripts/verify-agent-registry.mjs --check` validiert die Matrix, Alias/Referenzen und lokale Versionshinweise. `--sources` prüft die verlinkten Quellen auf Erreichbarkeit. Anbieterankündigungen und tatsächliche Auswahl im verbundenen Konto vergleichen. DeepSeek-Modellliste nur über einen bereits autorisierten Provider abfragen. Fehler belassen den letzten bestätigten Stand. Nur belegte Updates übernehmen, Prüftag mitführen und bei Versionswechsel einen kleinen Referenzlauf machen. GUI-Zugriff und Kontingent bleiben getrennte Beobachtungen. Der Check läuft außerhalb des App-Builds.
