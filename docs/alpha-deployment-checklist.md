# Alpha-Deployment-Checkliste

Diese Anleitung gilt für den Compose-Stack mit Caddy, Client und einem RDO-Server mit PGlite. Sie setzt einen TLS-Reverse-Proxy auf demselben Linux-Host voraus. Die Schritte für den Alpha-Host erst im freigegebenen Wartungsfenster ausführen. Die Erstabnahme und alle Schreibtests zunächst in einem isolierten Staging-Projekt mit eigenen Ports und eigenem Volume durchführen.

Die Befehle und Nachweisvorlagen für die offenen Betriebsprüfungen stehen im [Prüfprotokoll für RDO-56 und RDO-57](runbooks/alpha-betriebspruefungen.md).

## 1. Preflight und CI

- [ ] Release-SHA, Run-URL, Operator, Wartungsfenster und Rücklaufziel im Deployment-Protokoll festhalten. In GitHub Actions den Push-Lauf von `.github/workflows/docker-alpha-smoke.yml` auf genau diesem `main`-SHA prüfen.
- [ ] Im Smoke-Job sind Server-Image-Build und beide PGlite-Dateien `PG_VERSION` und `global/pg_control` bestätigt. Nach `docker restart` liefert `/health` 200. Die bestehende Sitzung und ein erneuter Login haben 200, ein falsches Passwort 401 und das zuvor zurückgestufte Admin-Konto 403. Bei Fehlern den betroffenen Schritt und die Serverlogs prüfen.
- [ ] Docker Compose ab v2.24.4 verwenden. Client und Server aus demselben Release-Commit mit dem passenden Valentine-Runtime-Paket prüfen. Die Anforderungen und den Browserpilot beschreibt das [Valentine-Release-Runbook](runbooks/valentine-release.md). Wo der Pilot zum Alpha-Umfang gehört, `node scripts/verify-valentine-release.mjs --pilot` am bereitgestellten Checkout ausführen. Der Client bindet das Hostverzeichnis `data/runtime` über seinen Runtime-Pfad im Image ein.
- [ ] Den Compose-Smoke im Staging mit dem unten definierten Aufruf durchführen. `config --quiet`, `build`, `up -d --wait --wait-timeout 120` und `ps` müssen erfolgreich sein. Am Staging-Container Neustart und Neuerstellung testen, anschließend dieselben Konten und Sitzungen prüfen. Den endgültigen getesteten Image-Satz inklusive Caddy sowie Image-IDs oder Registry-Digests und das passende Runtime-Paket festhalten und für den Rücklauf aufbewahren. Der CI-Smoke lädt sein Testimage nur auf dem GitHub-Runner.
- [ ] Der TLS-Proxy leitet die öffentliche Origin an Caddy auf `127.0.0.1:8080` weiter. Bei eigenem Port `RDO_ALPHA_PROXY_PORT` beide Konfigurationen abgleichen. Frontend, `/api/*`, `/health`, Colyseus-Matchmaking und tatsächlichen WebSocket-Upgrade über HTTPS am Staging-Ziel prüfen. Nur der Caddy-Port ist im Alpha-Compose-Modell an den Host gebunden.

Für die Header-Abnahme setzt der TLS-Proxy `X-Forwarded-Proto` und `X-Forwarded-For` aus der tatsächlichen Verbindung neu. Im Staging die von Caddy empfangene Peer-Adresse prüfen. Sie kann wegen des Docker-Netzes von der Host-Bindung `127.0.0.1` abweichen. Soll Caddy die Werte des TLS-Proxys übernehmen, nur diesen identifizierten Proxy als vertrauenswürdig konfigurieren. Am Backend `X-Forwarded-Proto: https` und die erwartete Client-IP-Kette über den vollständigen HTTPS-Pfad belegen. Express verwendet beim Auth-Limit `req.ip`. Falls die Client-IP dafür verwendet werden soll, die Express-Vertrauensgrenze separat anhand derselben gemessenen Kette abnehmen. Die Cookie-Abnahme bleibt separat und hängt von der HTTPS-Origin ab.

Der CI-Workflow prüft die gerenderten Compose-Portbindungen und erstellt ein separates externes Testvolume. Er vergleicht darauf die numerische UID/GID des laufenden `node`-Benutzers und Modus `0700` und legt als `node` eine Testdatei an. Auf dem Alpha-Host die Prüfung mit dem dort eingesetzten Image und Volume wiederholen.

Mit Bash vom Repo-Root aus arbeiten. Für Staging eigene Werte für Projekt, Env-Datei, Proxy-Port und Volume einsetzen.

```bash
ALPHA_ENV=/etc/rdo/alpha.env
ALPHA_PROJECT=rdo-alpha
alpha() {
  docker compose -p "$ALPHA_PROJECT" --env-file "$ALPHA_ENV" \
    -f infra/docker-compose.yml -f infra/docker-compose.alpha.yml "$@"
}
alpha config --quiet
```

Status nach erteilter Lesefreigabe in der GitHub-Oberfläche oder mit der CLI prüfen.

```bash
gh run list -w docker-alpha-smoke.yml -b main -e push --commit "$RELEASE_SHA" \
  --json databaseId,headSha,status,conclusion,url
gh run watch "$RUN_ID" --exit-status
gh run view "$RUN_ID" --log
```

## 2. Secrets und Initial-Setup

- [ ] [`.env.alpha.example`](../.env.alpha.example) als Vorlage für eine Datei außerhalb des Checkouts verwenden. Zugriff auf Operator und Dienst beschränken, zum Beispiel Dateimodus 0600. Vor `alpha config --quiet` sicherstellen, dass gleichnamige exportierte Shell-Variablen die Datei nicht überschreiben.
- [ ] Mit `openssl rand -base64 32` den Session-Schlüssel und mit `openssl rand -hex 24` das Erstpasswort erzeugen. Die Werte direkt im Secret-Store oder in der geschützten Env-Datei speichern. Der Session-Schlüssel muss zu 32 Bytes dekodieren. Er bleibt über Updates stabil und wird separat von DB-Archiven gesichert.
- [ ] `PUBLIC_ORIGIN` entspricht exakt der Browser-Origin, etwa `https://alpha.example.com`, inklusive abweichendem Port und ohne Pfad oder abschließenden Schrägstrich.
- [ ] Bei einer Bestandsinstallation das tatsächlich unter `/var/lib/rdo-accounts` gemountete benannte Volume ermitteln und dessen Namen in `RDO_ALPHA_ACCOUNT_VOLUME` einsetzen. Für eine bestätigte Erstinstallation mit einem neuen Namen das Volume vorab explizit mit `docker volume create "$ACCOUNT_VOLUME"` anlegen. Das Alpha-Override verlangt den Namen und das Volume muss bereits existieren.
- [ ] Die Image-UID/GID mit `docker run --rm --entrypoint id "$SERVER_IMAGE"` prüfen. Im Staging den Schreibzugriff mit `alpha exec -T server sh -c 'id && test -w /var/lib/rdo-accounts'` belegen. Für ältere Volumes mit abweichender Eigentümerschaft die Rechteanpassung zuerst an einer restaurierten Kopie erproben und für Produktion gesondert freigeben. Eine Serverinstanz pro Volume betreiben.
- [ ] Auf dem nachweislich leeren Volume mit dem Bootstrap-Passwort starten und den vorgesehenen Owner `h4real82` prüfen. Bei bestehender Datenbank mit eingerichteten Konten und Owner bleibt `RDO_INITIAL_OWNER_PASSWORD` leer. Nach bestätigter Einrichtung das Erstpasswort aus der Laufzeitumgebung entfernen und beim nächsten freigegebenen Recreate den bestehenden Owner-Login erneut prüfen. Details enthält das [Konten-Runbook](runbooks/player-accounts.md).

## 3. Persistenz, Backup und Restore

- [ ] Vor geplantem Update oder Neustart Wartungsfenster und Schreibpause festlegen. Mount, bisherige Release-SHA und Image-IDs, Migrationsstand, Schlüsselreferenz und Zeitpunkt protokollieren. Geschütztes Backup-Verzeichnis außerhalb des Checkouts und ein geprüftes, per Digest festgelegtes Hilfsimage mit GNU tar bereitstellen.
- [ ] Den Server geordnet stoppen und die Beendigung prüfen. Bei erzwungenem Abbruch oder unklarem Shutdown den Vorgang klären, bevor das Archiv als konsistenter Rücklaufstand gilt. Einen Storage-Snapshot nur aus einem konsistenten, schreibfreien Datenstand erstellen.
- [ ] Vollständiges Volume inklusive WAL mit erhaltenen numerischen Eigentümern und Dateimodi sichern. Im Hilfscontainer das Quellvolume read-only mounten. Archivinhalt, SHA-256 und erfolgreiche externe, verschlüsselte Ablage dokumentieren.

```bash
# ACCOUNT_VOLUME, BACKUP_DIR und BACKUP_IMAGE vorher auf die geprüften Werte setzen.
: "${ACCOUNT_VOLUME:?}" "${BACKUP_DIR:?}" "${BACKUP_IMAGE:?}"
container_id=$(alpha ps -q server)
test -n "$container_id" || exit 1
mounted_volume=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/rdo-accounts"}}{{.Name}}{{end}}{{end}}' "$container_id")
test "$mounted_volume" = "$ACCOUNT_VOLUME" || exit 1

alpha stop -t 30 server || exit 1
docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' "$container_id"
# Erst nach bestätigtem geordnetem Shutdown archivieren.
archive="accounts-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
docker run --rm \
  --mount "type=volume,source=$ACCOUNT_VOLUME,target=/source,readonly" \
  --mount "type=bind,source=$BACKUP_DIR,target=/backup" \
  --entrypoint tar "$BACKUP_IMAGE" --numeric-owner -C /source -czf "/backup/$archive" . || exit 1
tar -tzf "$BACKUP_DIR/$archive" > /dev/null || exit 1
(cd "$BACKUP_DIR" && sha256sum "$archive" > "$archive.sha256")
```

- [ ] Restore in einem neuen Volume und separaten Compose-Projekt mit einem zur Sicherung passenden Image ausführen. `sha256sum -c` vor dem Entpacken prüfen. Für den Restore-Stack separat auf die passende Session-Key-Version zugreifen, Bootstrap-Passwort leer lassen und eigene Ports wählen. Im restaurierten Volume müssen beide PGlite-Dateien vorhanden sein. Erreichbarkeit, Migrationsstand, Konto, Rolle und eine gültige Testsitzung prüfen.

```bash
# RESTORE_VOLUME muss neu sein und sich von ACCOUNT_VOLUME unterscheiden.
: "${RESTORE_VOLUME:?}"
test "$RESTORE_VOLUME" != "$ACCOUNT_VOLUME" || exit 1
if docker volume inspect "$RESTORE_VOLUME" >/dev/null 2>&1; then
  printf '%s\n' 'Restore-Volume existiert bereits.' >&2
  exit 1
fi
(cd "$BACKUP_DIR" && sha256sum -c "$archive.sha256") || exit 1
docker volume create "$RESTORE_VOLUME" || exit 1
docker run --rm \
  --mount "type=volume,source=$RESTORE_VOLUME,target=/restore" \
  --mount "type=bind,source=$BACKUP_DIR,target=/backup,readonly" \
  --entrypoint tar "$BACKUP_IMAGE" --numeric-owner --same-owner --same-permissions \
  -C /restore -xzf "/backup/$archive"
```

## 4. Zugriff und Rollen

- [ ] Über die Alpha-HTTPS-Origin mit dem Initial-Owner anmelden und das Owner-Flag sowie `GET /api/me` prüfen. Ein falsches Passwort ergibt 401. Logout und erneuten Login prüfen.
- [ ] Einem dedizierten Testkonto als Owner Admin geben. Mit der Testsitzung liefert `GET /api/admin/status` 200. Admin entziehen und mit derselben Sitzung 403 prüfen. Reale Rollenänderungen und den Testerfolg ohne Zugangsdaten protokollieren.
- [ ] In den Browser-Entwicklertools prüfen, dass `rdo_session` über HTTPS mit `Secure`, `HttpOnly`, `SameSite=Lax` und `Path=/api` gesetzt wird. Keine Cookie-Werte in Screenshots oder Logs aufnehmen. Wenn Discord Activity separat freigegeben ist, die dortige Cookie-Variante aus dem Konten-Runbook abnehmen.

## 5. Betrieb und Rollback

- [ ] Nach Start `alpha ps` und `alpha logs --tail=100 server caddy client` prüfen. Außen `curl --fail --max-time 5 https://<alpha-domain>/health` und innen den Docker-Healthstatus überwachen. Alarm bei wiederholten Health-Fehlern, DB-/Migrationsfehlern oder auffälligen Neustarts einrichten. Ein laufender Container kann unhealthy sein, ohne dass `unless-stopped` ihn neu startet.
- [ ] Das letzte nachweislich lauffähige Release samt Client-/Server-/Caddy-Images, Release-Checkout, Proxy-Konfiguration, Runtime-Paket, Schlüsselreferenz und kompatiblem DB-Stand vorab verfügbar halten. `8c5c7661` ist erst nach einem erfolgreichen Rücklauftest ein gültiges Rücklaufziel. Sonst den letzten geprüften Folge-Tag verwenden.
- [ ] Bei fehlgeschlagenem Go-live zuerst Traffic und weitere Schreibzugriffe sperren. Falls der neue Stand eine Schemaänderung vorgenommen hat, den passenden Vorabstand in ein separates Volume restaurieren. Post-Snapshot-Änderungen vor der Umschaltentscheidung erfassen. Das bisherige Volume und die Logs für Analyse und gegebenenfalls Datenübernahme erhalten.
- [ ] Rücklauf erst nach Betriebsfreigabe. Vom Checkout des geprüften Release die zugehörigen Images bereitstellen, das geprüfte Volume und den zugehörigen Schlüssel referenzieren und mit `alpha up -d --no-build --pull never --wait` starten. Für ältere Releases ohne Alpha-Override die für dieses Release aufbewahrte Compose-Aufrufkonfiguration verwenden. Vor Wiederfreigabe des Traffics Health, Login, Rolle und Browserpfad bestätigen.
