# Betriebsprüfungen für RDO-56 und RDO-57

Basis ist Release `6f32213f`. Die Befehle laufen mit Bash auf dem jeweiligen Linux-Docker-Host vom Release-Checkout aus. Werte in `<…>` vor dem Kopieren durch bestätigte Live-Werte ersetzen.

## SSH- und Server-Checkliste

1. Vom Operator-Rechner aus eine Shell pro Ziel öffnen. Auf den Hosts werden Bash, Docker-Zugriff, Compose ab 2.24.4 und `jq` benötigt. Für den Mitschnitt sind `tshark` und `sudo nsenter` erforderlich, für den Restore GNU tar und `sudo`. Der Restore-Host und der Testclient benötigen `curl`.

   ```bash
   # Alpha
   ssh -t '<operator>@<alpha-ssh-host>' 'bash -l'
   # Staging in einem zweiten Terminal
   ssh -t '<operator>@<staging-ssh-host>' 'bash -l'
   ```

2. Auf dem jeweiligen Host die dortige geschützte Env-Datei (Modus 0600, außerhalb des Checkouts) nach [Vorlage](../../.env.alpha.example) befüllen. Die folgende Auswahl enthält die Alpha-Compose-Werte für diese Prüfungen. `DATABASE_URL=pglite` und `PGLITE_DATA_DIR=/var/lib/rdo-accounts` kommen bereits aus Compose.

   ```dotenv
   PUBLIC_ORIGIN=https://<oeffentliche-domain-mit-port-falls-abweichend>
   ACCOUNT_SESSION_KEY=<bestehender-base64-schluessel-aus-dem-secret-store>
   RDO_ALPHA_ACCOUNT_VOLUME=<volume-name-oder-staging-platzhalter>
   RDO_ALPHA_PROXY_PORT=<tatsaechlicher-loopback-port>
   RDO_INITIAL_OWNER_PASSWORD=
   ```

   Auf Alpha das tatsächlich vorgesehene externe Volume und den vorhandenen Alpha-Schlüssel verwenden. Für den Staging-Restore einen eigenen freien Proxy-Port und die zum Snapshot passende Schlüsselversion einsetzen. `RDO_ALPHA_ACCOUNT_VOLUME` wird dort für die Compose-Interpolation befüllt. Der Restore-Override verwendet den frischen Bind-Mount. Die Testkontopasswörter über den vorgesehenen Zugang beziehen.

3. In jeder SSH-Shell mit deren Projekt und Env-Datei vorbereiten. Die Funktion `alpha` bezeichnet in den Prüfblöcken das jeweils ausgewählte Ziel.

   ```bash
   cd '<absoluter-pfad-zum-release-checkout>' || exit 1
   CHECK_PROJECT='<tatsaechlicher-alpha-oder-staging-compose-projektname>'
   CHECK_ENV='/<pfad>/alpha-oder-staging.env'
   test -r "$CHECK_ENV" || exit 1
   unset PUBLIC_ORIGIN ACCOUNT_SESSION_KEY RDO_ALPHA_ACCOUNT_VOLUME \
     RDO_ALPHA_PROXY_PORT RDO_INITIAL_OWNER_PASSWORD
   alpha() {
     docker compose -p "$CHECK_PROJECT" --env-file "$CHECK_ENV" \
       -f infra/docker-compose.yml -f infra/docker-compose.alpha.yml "$@"
   }
   git rev-parse --short HEAD
   docker compose version
   alpha config --quiet || exit 1
   ```

4. **Alpha · RDO-57.** Im Wartungsfenster den [Volume-Block](#rdo-57--volume-ownership-vor-dem-serverstart) mit der lokal bereitgestellten Server-Image-ID oder dem Digest ausführen. Sobald der freigegebene Alpha-Stack läuft, die [HTTPS-Prüfungen](#rdo-57--https-proxy-header-und-sitzungscookie) ausführen. Den öffentlichen HTTPS-Aufruf und den Login vom Testclient aus durchführen.
5. **Staging · RDO-56 und RDO-57.** Für den [Restore-Block](#rdo-56--restore-in-einen-frischen-staging-bind-mount) das Staging-Projekt und den Env-Pfad aus Schritt 3 übernehmen. Staging-Origin, Backup-Pfad und Archivname, Restore-Elternverzeichnis, passendes Server-Image sowie Testkonto und erwartete Profil-ID im Block einsetzen. Den Host-Proxy auf den Staging-Loopback-Port routen. Die HTTPS-Prüfung mit der Staging-Origin am laufenden Staging-Stack ausführen. Für einen separaten PostgreSQL-Restore zuerst Dienst, Zieldatenbank, Dump-Format und Pfad klären.

## Prüfprotokoll vom 12. Dezember 2026

Im Windows-Worktree auf `6f32213f` ausgeführt. Git Bash meldet für das lokale Caddyfile mit CRLF die SHA-256 `41099804663ab349ce64f594a3d338858f2fb0e067e5044d819ff195a89fc798`. Die eingecheckte LF-Fassung hat die SHA-256 `372deef1b2389cce70bf147cbce0502ac0868fbd5498b5a4bd148a0b6694ab32`. Der Vergleich mit der im Alpha-/Staging-Container gemounteten Datei steht aus.

| Prüfung | Status | Fehlende Eingaben für die Ausführung |
| --- | --- | --- |
| RDO-57 · Alpha-Volume | Offen, keine Live-Messung | Alpha-Linux-Host und freigegebener Shell-Zugang mit Docker-Rechten, tatsächliches Compose-Projekt und Host-Env-Datei, aufgelöster Volume-Name sowie ID oder Digest des bereitgestellten Server-Images |
| RDO-57 · TLS, Header und Cookies | Offen, keine Live-Messung | Alpha-/Staging-Hostzugang, reale öffentliche HTTPS-Origins und Loopback-Ports, Zugriff auf effektive TLS-Proxy-Konfiguration und Logs, Client-IP-Quelle und Hop-Reihenfolge, dem TLS-Proxy zugeordnete Container-Peer-IP sowie Alpha-Testkonto über den vorgesehenen Zugang |
| RDO-56 · PGlite-Restore | Offen, kein Restore gestartet | Staging-Linux-Host und Docker-Zugang, Projekt und Env-Datei mit Referenz auf die passende Session-Key-Version, Staging-Origin und Proxy-Port, kompatible Images, absolutes Archivverzeichnis und Dateiname samt Prüfsumme, freigegebenes Bind-Mount-Elternverzeichnis sowie restauriertes Testkonto mit erwarteter Profil-ID |
| RDO-56 · Separater PostgreSQL-Restore | Offen, Ziel und Artefakt ausstehend | Staging-Compose-Dienst, Zieldatenbank, Dump-Format und absoluter Dump-Pfad |

Auf dem Windows-Arbeitsplatz ist kein Docker-CLI verfügbar. Die lokalen Env-Dateien und ein verwendbarer Alpha-/Staging-Zugang fehlen. `127.0.0.1:8080` stammt aus Compose. Die in Linear verlinkte [CI-Evidenz](https://github.com/h4real82/RDO-RPG/actions/runs/48925228540) gilt für das Testvolume und den CI-Stack.

## RDO-57 · Volume-Ownership vor dem Serverstart

Gemessen wird das im [Alpha-Compose-Override](../../infra/docker-compose.alpha.yml) tatsächlich konfigurierte externe Volume. `volume-nocopy` unterbindet die Initialisierung aus dem Image bei der Messung. Bei einem neuen Volume kann die Verzeichniseigentümerschaft erst beim ersten gewöhnlichen Docker-Mount aus dem Image übernommen werden. Bei einem Fehlschlag die Vorbereitung vor dem Start klären.

```bash
(
  set -euo pipefail
  SERVER_IMAGE='<ID-oder-Digest-des-bereitgestellten-Alpha-Server-Images>'
  ACCOUNT_VOLUME=$(alpha config --format json | jq -er '
    . as $model | .services.server.volumes[]
    | select(.type == "volume" and .target == "/var/lib/rdo-accounts")
    | $model.volumes[.source] | select(.external == true) | .name | select(length > 0)')
  docker volume inspect "$ACCOUNT_VOLUME" >/dev/null
  test -z "$(docker ps -q --filter "volume=$ACCOUNT_VOLUME")"
  printf 'volume=%s image=%s\n' "$ACCOUNT_VOLUME" "$(docker image inspect -f '{{.Id}}' "$SERVER_IMAGE")"
  docker run --rm --pull never --network none --entrypoint sh \
    --mount "type=volume,source=$ACCOUNT_VOLUME,target=/var/lib/rdo-accounts,readonly,volume-nocopy" \
    "$SERVER_IMAGE" -eu -c '
      runtime="$(id -u):$(id -g)"
      ownership="$(stat -c "%u:%g:0%a" /var/lib/rdo-accounts)"
      printf "runtime=%s volume=%s\n" "$runtime" "$ownership"
      test "$runtime" = 1000:1000 && test "$ownership" = 1000:1000:0700
    '
)
```

## RDO-57 · HTTPS, Proxy-Header und Sitzungscookie

Der vorgeschaltete Host-Proxy terminiert TLS. Das Alpha-Override veröffentlicht Caddy nur auf `127.0.0.1:8080` (änderbar über `RDO_ALPHA_PROXY_PORT`), intern auf Port 80. Das [Caddyfile](../../infra/Caddyfile) setzt `auto_https off` und leitet `/health` und `/api/*` an `server:2567`. Der `Host`-Override gilt für den Client-Fallback. Der Backend-Proxy enthält keine `trusted_proxies`. Beim HTTP-Hop vom TLS-Proxy sind deshalb mit dem eingecheckten Stand `X-Forwarded-Proto: http` und die Peer-IP von Caddy in `X-Forwarded-For` zu erwarten. Das ergibt **FAIL für die Header-Abnahme**, auch wenn TLS und Cookies funktionieren. [Caddy reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

**Ausstehende Live-Eingaben für Alpha und Staging** sind die öffentliche HTTPS-Origin, der tatsächlich veröffentlichte Loopback-Port und die effektive TLS-Proxy-Konfiguration für `Host`, `X-Forwarded-Proto` und `X-Forwarded-For`. Zusätzlich die Herkunft der Client-IP und die Reihenfolge weiterer vertrauenswürdiger Hops aus der Proxy-Konfiguration oder dem Proxy-Log belegen. Die am Caddy-Container auf Port 80 gemessene Quell-IP dem konkreten Proxy eindeutig zuordnen. `127.0.0.1:8080` ist die Host-Bindung aus Compose. Die Quell-IP am Container wird separat gemessen.

1. Die effektive Konfiguration des TLS-Proxys auf dem Host mit öffentlicher Origin und Loopback-Port abgleichen. Der Proxy muss `Host` erhalten und eingehende Clientvorgaben für `X-Forwarded-Proto` und `X-Forwarded-For` durch Werte der vertrauenswürdigen Verbindung ersetzen. Proxy-Konfigurationsreferenz, veröffentlichte Caddy-Bindung und die beiden übereinstimmenden Caddyfile-Prüfsummen festhalten.

   ```bash
   alpha port caddy 80
   alpha exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   sha256sum infra/Caddyfile
   alpha exec -T caddy sha256sum /etc/caddy/Caddyfile
   ```

2. Den Mitschnitt zuerst im isolierten Staging und zur Alpha-Abnahme auf dem Alpha-Host starten. Die Funktion `alpha` muss auf das jeweils gemessene Projekt zeigen. `PROBE_ID` in beiden Terminals auf denselben eindeutigen Wert aus Buchstaben, Ziffern und Bindestrichen setzen. Die Ausgabe enthält die beiden HTTP-Hops, die Quell-IP und die Prüfheader dieses Requests. [TShark](https://www.wireshark.org/docs/man-pages/tshark.html)

   ```bash
   PROBE_ID='<eindeutige-pruef-id>'
   CADDY_PID=$(docker inspect -f '{{.State.Pid}}' "$(alpha ps -q caddy)")
   test "$CADDY_PID" -gt 0 &&
     sudo nsenter -t "$CADDY_PID" -n tshark -n -l -i any -a duration:45 \
       -f 'tcp dst port 80 or tcp dst port 2567' -d tcp.port==2567,http \
       -Y "http.request.method == \"GET\" && http.request.uri == \"/health?rdo_probe=$PROBE_ID\"" \
       -T fields -E 'aggregator=|' -e tcp.dstport -e ip.src -e ipv6.src \
       -e http.host -e http.x_forwarded_for -e http.request.line |
     awk -F '\t' '{
       printf "dst=%s peer=%s%s Host=%s X-Forwarded-For=%s\n", $1,$2,$3,$4,$5
       n=split($6, headers, "|")
       for (i=1; i<=n; i++)
         if (tolower(headers[i]) ~ /^x-forwarded-proto:/) print headers[i]
     }'
   ```

   Innerhalb der 45 Sekunden von einem separaten Testclient über die öffentliche HTTPS-Origin des jeweils gemessenen Ziels aufrufen.

   ```bash
   ORIGIN='https://<domain>'
   PROBE_ID='<dieselbe-pruef-id>'
   status=$(curl -q -fsS --max-time 10 -o /dev/null -w '%{http_code}' \
     -H 'X-Forwarded-Proto: http' -H 'X-Forwarded-For: 192.0.2.123' \
     "$ORIGIN/health?rdo_probe=$PROBE_ID") && test "$status" = 200 &&
     printf 'HTTPS /health=%s TLS-Zertifikatsprüfung=OK\n' "$status"
   ```

   Port `80` belegt den tatsächlich von Caddy gesehenen Proxy-Peer. An beiden Hops muss `Host` der öffentlichen Authority entsprechen und `X-Forwarded-Proto` muss `https` sein. `X-Forwarded-For` mit der Client-IP aus dem TLS-Proxy-Log und der vorgesehenen vertrauenswürdigen Hop-Kette vergleichen. `192.0.2.123` darf an keinem der beiden Hops auftreten. Ohne Mitschnitt beider Hops oder bekannte Client-IP bleibt der Nachweis offen.

3. Über die reale Alpha-HTTPS-Origin mit einem Testkonto anmelden. Im Netzwerk-Tab des Browsers für `POST /api/auth/login` Status 200 und für `rdo_session` in den Response-Cookies `Secure`, `HttpOnly`, `SameSite=Lax` und `Path=/api` belegen. Danach `GET /api/me` mit derselben Sitzung auf 200 prüfen. Nur die Attribute protokollieren. Der [Cookie-Code](../../apps/server/src/accounts/AccountHttp.ts) leitet `Secure` aus der vertrauenswürdigen HTTPS-Origin ab. Die Header-Messung am Backend bleibt separat erforderlich.

## RDO-56 · Restore in einen frischen Staging-Bind-Mount

Der Alpha-Stack erzwingt `DATABASE_URL=pglite`. Für diesen Test den physischen PGlite-Snapshot samt `.sha256` aus der [Deployment-Checkliste](../alpha-deployment-checklist.md#3-persistenz-backup-und-restore) verwenden. Ein logischer `pg_dump` braucht einen SQL-Restore in eine laufende Datenbank. [PostgreSQL pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html)

**Ausstehende Live-Eingaben für den separaten PostgreSQL-Restore** sind `<staging-compose-dienst>`, `<zieldatenbank>`, `<dump-format>` und `<absoluter-dump-pfad>`. Die [Kontendokumentation](player-accounts.md) belegt die Unterstützung eines separaten PostgreSQL-Servers über `DATABASE_URL`. Der Alpha-Stack liefert den PGlite-Restorepfad unten.

Ein frisches Staging-Compose-Projekt, eine geschützte Env-Datei mit passender Session-Key-Version, einen eigenen TLS-Endpunkt und einen eigenen freien `RDO_ALPHA_PROXY_PORT` bereitstellen. `RDO_ALPHA_ACCOUNT_VOLUME` in der Staging-Env auf einen Staging-Platzhalter setzen. Compose braucht ihn zur Interpolation der Alpha-Datei. Der Override ersetzt den Konten-Mount und die Deklaration des externen Volumes. Die passenden Server-, Client- und Caddy-Images müssen lokal vorliegen. Das Testkonto und seine erwartete Profil-ID müssen bereits im gesicherten Stand vorhanden sein. [Compose-Merge-Regeln](https://docs.docker.com/reference/compose-file/merge/)

```bash
(
  set +x
  set -euo pipefail
  umask 077
  STAGE_PROJECT='<neuer-staging-projektname>'
  STAGE_ENV='/<pfad>/staging.env'
  ORIGIN='https://<staging-domain>'
  BACKUP_DIR='/<pfad>/staging-backups'
  ARCHIVE='<accounts-zeitstempel.tar.gz>'
  RESTORE_PARENT='/<pfad>/staging-restore'
  export RESTORE_SERVER_IMAGE='<lokale-image-referenz-des-backup-release>'
  EXPECTED_PROFILE_ID='<profil-id-aus-dem-backup>'
  ACCOUNT_IDENTIFIER='<testkonto-aus-dem-backup>'

  test -z "$(docker ps -aq --filter "label=com.docker.compose.project=$STAGE_PROJECT")"
  (
    cd "$BACKUP_DIR"
    checksum=$(sha256sum -- "$ARCHIVE")
    test "$checksum" = "$(cat -- "$ARCHIVE.sha256")"
    printf 'Backup-SHA256=%s\n' "$checksum"
  )
  RESTORE_ROOT=$(realpath -e "$RESTORE_PARENT")
  RESTORE_DATA=$(mktemp -d "$RESTORE_ROOT/rdo-restore.XXXXXXXX")
  export RESTORE_DATA
  printf 'Staging-Bind-Mount=%s\n' "$RESTORE_DATA"
  scratch=$(mktemp -d)
  trap 'rm -f -- "$scratch/compose.yml" "$scratch/cookies"; rmdir -- "$scratch"' EXIT

  cat >"$scratch/compose.yml" <<'YAML'
services:
  server:
    image: ${RESTORE_SERVER_IMAGE:?}
    environment:
      RDO_INITIAL_OWNER_PASSWORD: ""
    volumes:
      - type: bind
        source: ${RESTORE_DATA:?}
        target: /var/lib/rdo-accounts
        bind:
          create_host_path: false
volumes: !override
  caddy_data: {}
  caddy_config: {}
YAML

  stage() {
    docker compose -p "$STAGE_PROJECT" --env-file "$STAGE_ENV" \
      -f infra/docker-compose.yml -f infra/docker-compose.alpha.yml \
      -f "$scratch/compose.yml" "$@"
  }

  stage config --format json | jq -e --arg dir "$RESTORE_DATA" --arg origin "$ORIGIN" '
    .services.server as $server
    | $server.environment.DATABASE_URL == "pglite"
      and $server.environment.PUBLIC_ORIGIN == $origin
      and $server.environment.RDO_INITIAL_OWNER_PASSWORD == ""
      and ([$server.volumes[] | select(.target == "/var/lib/rdo-accounts")]
      | length == 1 and .[0].type == "bind" and .[0].source == $dir)
  ' >/dev/null

  sudo tar --numeric-owner --same-owner --same-permissions \
    -xzf "$BACKUP_DIR/$ARCHIVE" -C "$RESTORE_DATA"
  sudo test -s "$RESTORE_DATA/PG_VERSION"
  sudo test -s "$RESTORE_DATA/global/pg_control"
  ownership=$(sudo stat -c '%u:%g:0%a' "$RESTORE_DATA")
  test "$ownership" = 1000:1000:0700
  printf 'snapshot=OK ownership=%s\n' "$ownership"

  stage up -d --no-build --pull never --wait --wait-timeout 120
  server_id=$(stage ps -q server)
  mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/rdo-accounts"}}{{.Type}} {{.Source}}{{end}}{{end}}' "$server_id")
  test "$mount" = "bind $RESTORE_DATA"
  docker inspect -f 'server_image={{.Image}}' "$server_id"
  printf 'Staging-Caddy-Listener=%s\n' "$(stage port caddy 80)"
  # Vor dem Aufruf muss der Staging-TLS-Proxy genau diesen Listener als Upstream verwenden.

  curl_https() { curl -q --proto '=https' -fsS --max-time 10 "$@"; }
  read -rsp 'Passwort für das restaurierte Testkonto: ' password
  printf '\n'
  login=$(printf '%s' "$password" |
    jq -Rs --arg identifier "$ACCOUNT_IDENTIFIER" '{identifier:$identifier,password:.}' |
    curl_https -o /dev/null -w '%{http_code}' -c "$scratch/cookies" \
      -H "Origin: $ORIGIN" -H 'X-RDO-Request: 1' -H 'Content-Type: application/json' \
      --data-binary @- "$ORIGIN/api/auth/login")
  unset password
  test "$login" = 200

  check_profile() {
    local response
    response=$(curl_https -b "$scratch/cookies" -w '\n%{http_code}' "$ORIGIN/api/me")
    test "${response##*$'\n'}" = 200
    printf '%s\n' "${response%$'\n'*}" |
      jq -e --arg id "$EXPECTED_PROFILE_ID" '.profile.id == $id' >/dev/null
    printf '/api/me=200 Profil-ID=bestätigt\n'
  }

  check_profile
  stage restart server
  test "$(stage ps -q server)" = "$server_id"
  health=$(curl_https --retry 20 --retry-all-errors --retry-delay 2 --retry-max-time 60 \
    -o /dev/null -w '%{http_code}' "$ORIGIN/health")
  test "$health" = 200
  printf 'nach Neustart /health=%s\n' "$health"
  check_profile
)
```

Staging-Container und Restore-Verzeichnis bleiben zur Nachprüfung verfügbar. Das temporäre Override und die lokale Cookie-Datei werden beim Verlassen des Prüfblocks entfernt.

## Kopiervorlagen für Linear

Nur gemessene Werte eintragen. Projekt, Release-SHA, UTC-Zeit und Status je Prüfung festhalten. Passwörter, Session-Keys und Cookie-Werte aus dem Ticket heraushalten.

```text
RDO-57 · Alpha-Volume · <PASS/FAIL/OFFEN>
UTC <…> | Release <SHA> | Server-Image <ID/Digest> | Volume <Name>
Vor Serverstart | Runtime-UID:GID <…> | Volume-UID:GID <…> | Modus <…>

RDO-57 · TLS/Proxy/Cookie · <PASS/FAIL/OFFEN je Teilprüfung>
UTC <…> | Release <SHA> | Proxy-Konfigurationsreferenz <…> | Caddyfile-SHA256 <…>
HTTPS-Origin <…> | Zertifikatsprüfung <…> | GET /health <Status> | Probe-ID <…>
An Caddy (80) | Peer <…> | Host <…> | X-Forwarded-Proto <…> | X-Forwarded-For <…>
Am Backend (2567) | Host <…> | X-Forwarded-Proto <…> | X-Forwarded-For <…>
Erwartete Client-IP/Kette <…> | Testwert am Backend verworfen <ja/nein>
Alpha-Login <Status> | rdo_session Secure <…> | HttpOnly <…> | SameSite <…> | Path <…> | GET /api/me <Status>

RDO-56 · Staging-Restore · <PASS/FAIL/OFFEN>
UTC <…> | Release <SHA> | Projekt <…> | Server-Image <ID/Digest>
Backup <Name> | verifizierter SHA-256 <…> | neuer Bind-Mount <…> | PGlite-Dateien/Rechte <…>
Vor Neustart /api/me <Status> | nach Neustart /health <Status> | /api/me <Status>
Erwartetes Profil und dieselbe Sitzung nach Neustart bestätigt <ja/nein>
```
