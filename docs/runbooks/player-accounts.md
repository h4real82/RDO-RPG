# Spielerprofile und Anmeldung in der Browser-Alpha

## Betrieb

Client und Server aus demselben Release-Commit starten. Der Browser erreicht die API unter `/api` über dieselbe Origin. `PUBLIC_ORIGIN` enthält die vollständige Browser-Origin inklusive Schema und gegebenenfalls Port. Compose verwendet standardmäßig http://127.0.0.1 am Caddy-Port 80. Für eine veröffentlichte Alpha die konkrete HTTPS-Origin setzen. Bei einer separaten Vite-Vorschau verweist `RDO_API_TARGET` auf den zugehörigen Server.

Compose startet mit `DATABASE_URL=pglite` und speichert das Konto-Schema im Volume `account_data` unter `/var/lib/rdo-accounts`. Bei einem nativen Start dasselbe ausdrücklich vorgesehene `PGLITE_DATA_DIR` verwenden. Relative Pfade werden zum jeweiligen Git-Checkout aufgelöst. `DATABASE_URL=postgresql://…` wählt einen separaten PostgreSQL-Server. Eine URL samt Datenbanknamen identifiziert einen eigenen Kontobestand. Für PostgreSQL benötigt das Serverkonto Eigentümerrechte für die Anwendungsobjekte. `DATABASE_URL=memory` dient flüchtigen Tests.

- `ACCOUNT_SESSION_KEY` enthält einen stabilen, Base64-kodierten Schlüssel mit 32 Zufallsbytes. Den Schlüssel serverseitig im Secret-Store hinterlegen. Ein Schlüsselwechsel macht zuvor ausgestellte Sitzungen unlesbar.
- `RDO_INITIAL_OWNER_PASSWORD` richtet das vorgesehene Owner-Konto einmalig auf einer leeren Alpha-Datenbank ein. Verwende 12 bis 128 Zeichen. Ein vorhandener Hash oder bereits geänderte Rollen werden beim nächsten Start beibehalten. In einer bereits verwendeten Datenbank mit anderem Owner-Konto bleibt die Variable leer.
- Die Alpha legt bei der Registrierung ein lokales scrypt-Konto an und meldet es unmittelbar an. Die Selbstbedienung für vergessene Passwörter ist deaktiviert. Die Passwortänderung im angemeldeten Profil bleibt verfügbar und widerruft alle Sitzungen des Kontos.
- Browser-Sitzungen verwenden ein HttpOnly-Cookie. Bei HTTPS ist es Secure. „Angemeldet bleiben“ erlaubt 30 Tage Inaktivität bis zu einer absoluten Laufzeit von 90 Tagen. Ohne Auswahl endet die serverseitige Sitzung nach spätestens 12 Stunden. Ein Neustart mit demselben Datenbestand und Sitzungsschlüssel erhält die Sitzung.
- Admin- und Editor-Endpunkte lesen Kontorollen und Editor-Zuweisungen serverseitig. Dashboard und Ads erfordern zusätzlich das Owner-Attribut. Gastvorschau und Einladungen verleihen keine Admin-Rechte.

## Migration und Abnahme

Beim Start werden die nummerierten SQL-Dateien unter `apps/server/migrations` in Dateinamen-Reihenfolge innerhalb einer gesperrten Transaktion verarbeitet. `public.rdo_schema_migrations` enthält die erfolgreich angewendeten Versionen. Das Konto-Schema muss bereit sein, bevor `/health` erreichbar wird. Vor einem Update den zum Deployment gehörenden Datenträger konsistent sichern. Eine alte, providergebundene Identität ohne native Zugangsdaten benötigt eine geprüfte Übernahme. Geänderte DB-Pfade und leere Volumes haben einen eigenen Kontobestand.

Vom Repo-Root ausführen.

```powershell
npx pnpm -r build
pnpm --filter @rdo-rpg/server exec tsx --test src/accounts/AlphaAuth.test.ts
node scripts/e2e-player-accounts.mjs
```

Die Integrationstests starten den echten Server im Produktionsmodus mit einem frischen PGlite-Verzeichnis und einem Bestand vor Einführung der Migrationstabelle. Sie prüfen Konto-ID, Scrypt-Login, Sitzung, Rollen, Sperrung, Migration und Wiederanlauf. Der Browserlauf startet den kompilierten Server und die gebaute Oberfläche auf lokalen Ports. Für die Visuals können die Frontier-UI-Dateien aus dem [Valentine-Pilotpaket](valentine-release.md) bereitgestellt werden. `RDO_ACCOUNT_EVIDENCE_DIR` bestimmt den Screenshot-Ordner.

Der Livetest vom 10.12.2026 verwendete zwei Worktrees. Die Antwort `invalid_credentials` aus diesem Stand ließ sich mit einem fehlenden lokalen Zugang oder einem abweichenden Passwort auslösen. Der Report enthält keine Abfrage des damals verwendeten Kontobestands. Die beiden erhaltenen älteren PGlite-Kopien ließen sich nicht öffnen. Der genaue historische DB-Inhalt bleibt daher offen.
