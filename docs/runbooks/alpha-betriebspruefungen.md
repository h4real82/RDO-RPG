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
5. **Staging · RDO-56 und RDO-57.** Für den [Restore-Block](#rdo-56--restore-in-einen-frischen-staging-bind-mount) das Staging-Projekt und den Env-Pfad aus Schritt 3 übernehmen. Staging-Origin, Backup-Pfad und Archivname, Restore-Elternverzeichnis, passendes Server-Image sowie Testkonto und erwartete Profil-ID im Block einsetzen. Den Host-Proxy auf den Staging-Loopback-Port routen. Die HTTPS-Prüfung mit der Staging-Origin am laufenden Staging-Stack ausführen.

## Prüfprotokoll vom 12. Dezember 2026

Im Windows-Worktree auf `6f32213f` ausgeführt. Git Bash meldet für das lokale Caddyfile mit CRLF die SHA-256 `41099804663ab349ce64f594a3d338858f2fb0e067e5044d819ff195a89fc798`. Die eingecheckte LF-Fassung hat die SHA-256 `372deef1b2389cce70bf147cbce0502ac0868fbd5498b5a4bd148a0b6694ab32`. Der Vergleich mit der im Alpha-/Staging-Container gemounteten Datei steht aus.

Die Live-Prüfungen sind offen. Alpha und Staging wurden noch nicht bereitgestellt, daher liegen keine Messwerte von einem Zielhost oder Testclient vor. Die Bereitstellung folgt [RDO-58](https://linear.app/h4real82/issue/RDO-58).

| Prüfung | Status | Benötigter Live-Nachweis |
| --- | --- | --- |
| RDO-57 · Alpha-Volume | Offen | Volume und Server-Image, Runtime-UID:GID, Volume-UID:GID und Modus vor Serverstart |
| RDO-57 · HTTPS, Proxy-Header und Cookie | Offen | Zusammengehörige Messzeilen für `dst=80` und `dst=2567`, Zuordnung des TLS-Proxy-Peers an Port 80, erwartete Client-IP-Kette aus dem Proxy-Log, HTTPS-Status, Login-Status, Cookie-Attribute und `GET /api/me` |
| RDO-56 · PGlite-Restore | Offen | Verifizierte Archiv-Prüfsumme, frischer Staging-Bind-Mount, Snapshot-Dateien und Rechte, bestätigtes Profil sowie HTTP-Status vor und nach Server-Neustart mit derselben Sitzung |
| Separater PostgreSQL-Restore | Außerhalb des ersten Browser-Pilots | Bei späterer Freigabe Staging-Compose-Dienst, Zieldatenbank, Dump-Format und absoluten Dump-Pfad festlegen |

Die in Linear verlinkte [CI-Evidenz](https://github.com/h4real82/RDO-RPG/actions/runs/48925228540) gilt für das Testvolume und den CI-Stack.

## RDO-58 · Laufende Alpha-Images und Hosting-Freigabe

Den folgenden Block in Bash auf dem Zielhost ausführen. Für Staging `CHECK_PROJECT` auf `rdo-staging` setzen. `EXPECTED_RELEASE_SHA` aus dem freigegebenen Deployment-Protokoll übernehmen. Als Referenz dienen die dort für diese SHA belegten vollständigen Image-IDs oder die vollständigen `repo@sha256:…`-Digests. Bei lokalen Builds kann `RepoDigests` leer sein. Die aktuellen Dockerfiles setzen kein OCI-Revision-Label. In diesem Fall ist die Build-/Deployment-Aufzeichnung mit den vollständigen IDs für die Zuordnung erforderlich. Die aktuelle Checkout-SHA allein belegt die Herkunft laufender Images nicht.

```bash
(
  set -eu
  id
  docker_cmd=(docker)
  if ! docker info >/dev/null; then
    printf '%s\n' 'Docker-Zugriff fehlgeschlagen. Betreiber: sudo docker ps ausführen.' \
      'Bei ausdrücklich genehmigter Gruppenfreigabe: sudo usermod -aG docker rdoops' \
      'Danach SSH vollständig abmelden, neu anmelden und id sowie docker info wiederholen.'
    if [[ ${USE_SUDO_DOCKER:-0} != 1 ]]; then
      exit 1
    fi
    docker_cmd=(sudo docker)
    "${docker_cmd[@]}" info >/dev/null
  fi

  CHECK_PROJECT=rdo-alpha
  EXPECTED_RELEASE_SHA='<freigegebene-vollständige-Release-SHA>'
  [[ $EXPECTED_RELEASE_SHA =~ ^[0-9a-f]{40}$ ]] || {
    printf '%s\n' 'Die freigegebene 40-stellige Release-SHA einsetzen.' >&2
    exit 1
  }

  printf 'UTC=%s Host=%s Projekt=%s Soll-Release=%s\n' \
    "$(date -u +%FT%TZ)" "$(hostname)" "$CHECK_PROJECT" "$EXPECTED_RELEASE_SHA"
  project_filter="label=com.docker.compose.project=$CHECK_PROJECT"
  "${docker_cmd[@]}" ps --filter "$project_filter" \
    --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'

  result=0
  for service in server client caddy; do
    ids=$("${docker_cmd[@]}" ps -q --filter "$project_filter" \
      --filter "label=com.docker.compose.service=$service")
    if [[ -z $ids ]]; then
      printf '%s: kein laufender Container\n' "$service"
      result=1
      continue
    fi
    while IFS= read -r container; do
      image_id=$("${docker_cmd[@]}" container inspect --format '{{.Image}}' "$container")
      "${docker_cmd[@]}" container inspect --format '{{.Name}} {{.Image}} {{.State.Running}}' "$container"
      "${docker_cmd[@]}" image inspect --format 'RepoDigests={{json .RepoDigests}}' "$image_id"
      if [[ $service == caddy ]]; then
        continue
      fi
      revision=$("${docker_cmd[@]}" image inspect --format \
        '{{with .Config.Labels}}{{with index . "org.opencontainers.image.revision"}}{{.}}{{end}}{{end}}' "$image_id")
      case "$revision" in
        "$EXPECTED_RELEASE_SHA") printf 'OCI-Revision stimmt überein: %s\n' "$revision" ;;
        '') printf 'OCI-Revision fehlt: %s mit Build-Nachweis abgleichen\n' "$image_id" ;;
        *) printf 'OCI-Revision weicht ab: %s\n' "$revision"; result=1 ;;
      esac
    done <<< "$ids"
  done
  exit "$result"
)
```

Der Betreiber kann den Block mit `export USE_SUDO_DOCKER=1` in seiner autorisierten SSH-Sitzung ausführen. Bei Gruppenfreigabe hat die Docker-Gruppe Root-äquivalente Rechte. [Docker-Dokumentation](https://docs.docker.com/engine/install/linux-postinstall/)

Für den Linear-Nachweis die Ausgabe oben übernehmen und diesen Block ergänzen. Für jeden laufenden Dienst die gemessene ID oder den Digest mit dem freigegebenen Image-Satz vergleichen. Bei Abweichung oder fehlendem Beleg bleibt die Zuordnung offen. Die Archivprüfsumme identifiziert das abgelegte TAR. Die Deployment-Aufzeichnung muss zusätzlich belegen, welches Paket in die tatsächlich genutzten Runtime-Pfade entpackt wurde. Lokale Änderungen am ausgelieferten Runtime-Bestand samt Auswirkung dokumentieren.

```text
Release-Zuordnung (PASS/OFFEN/FAIL):
Server / Client: Soll-Release, Soll-ID oder Soll-Digest, Ist-Wert, Beleglink
Caddy: freigegebene ID oder freigegebener Digest, Ist-Wert, Beleglink
Runtime: Archivname, SHA-256, Beleg der Bereitstellung im aktiven Runtime-Pfad
Hosting-Freigabe (ERTEILT/OFFEN): freigebende Stelle, Datum, Beleglink,
  Archivname + SHA-256, freigegebene Umgebung und geschlossener Pilotumfang
```

### RDO-58 · Anbieter- und Deployment-Nachweise vom 13. Dezember 2026

| Prüfpunkt | Beobachtung und Quelle |
| --- | --- |
| VPS | IntraceX zeigt `rdo-alpha` als laufend, mit Debian 13, 2 vCPU, 8 GB RAM, 60 GB Datenträger und IPv4 `94.249.229.43`. [Serverübersicht](https://www.intracex.de/servers/175) |
| Netzfilter | Die IntraceX-Provider-Firewall steht auf „Aus“. Der Status der Firewall im Debian-Gast konnte im Anbieterpanel nicht geprüft werden. [Provider-Firewall](https://www.intracex.de/servers/175/firewall) |
| Domain und DNS | `rdo-rpg.de` ist im netcup-Konto registriert. Die Anzeige nennt 5,00 € bei 12 Monaten Mindestlaufzeit. Eine separate DNS-Abfrage lieferte für `alpha.rdo-rpg.de` und `staging.rdo-rpg.de` jeweils den A-Record `94.249.229.43`. [netcup-Domainübersicht](https://www.customercontrolpanel.de/domains.php) |
| Externes Backup | Hetzner zeigt `rdo-alpha-backup` als BX11 in Falkenstein. SSH-Support auf Port 23 und externe Erreichbarkeit sind aktiviert. Den erfolgreichen verschlüsselten BX11-Rundlauf und Restore dokumentiert der Betreiber in Linear. [Storage Box](https://console.hetzner.com/projects/17110038/storage-boxes/730399/overview) · [Betreiberbericht in RDO-58](https://linear.app/h4real82/issue/RDO-58) |
| Runtime-Archiv | Laut SSH-Nachweis entspricht die SHA-256 von `/home/rdoops/deploy/runtime.tar` dem Pilotarchiv `rdo45-valentine-pilot-runtime-v1.tar`: `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9`. Der Alpha-Checkout wurde separat als `7bd53fb14854dfd550152490e7c280687b172f5c` protokolliert. [Archivnachweis](https://linear.app/h4real82/issue/RDO-58#comment-71a15a29-a4b4-4c2d-b4f5-9a63e4222ceb) · [Betreiberbericht in RDO-58](https://linear.app/h4real82/issue/RDO-58) |

### RDO-58 · Laufende Alpha-Images

Betreiber-Ausgabe von `rdoops@rdo-alpha` für das Compose-Projekt `rdo-alpha`. Der Server war `healthy`, Client und Caddy waren `Up`. Docker-Abfrage über `sudo docker` erfolgreich.

| Dienst | Image-ID | Gemeldete RepoDigests |
| --- | --- | --- |
| Server | `sha256:2d835afe39311b974f32d3626323c71f3a9a2c10aee857bf453eb187dc75d08b` | `rdo-alpha-server@sha256:2d835afe39311b974f32d3626323c71f3a9a2c10aee857bf453eb187dc75d08b` |
| Client | `sha256:0f416ee315309517e3ab732c8332374f14a8571fc641716c1c2f4968c4e6d3e4` | `rdo-alpha-client@sha256:0f416ee315309517e3ab732c8332374f14a8571fc641716c1c2f4968c4e6d3e4`, `rdo-staging-client@sha256:0f416ee315309517e3ab732c8332374f14a8571fc641716c1c2f4968c4e6d3e4` |
| Caddy | `sha256:2e1d4592f1718bb47645da5a83a846fe19094f18e6c921fdf56d174f05c63213` | `caddy@sha256:2e1d4592f1718bb47645da5a83a846fe19094f18e6c921fdf56d174f05c63213` |

Server und Client haben dieselben IDs wie die in RDO-58 dem Staging-Preflight für `6dfd0443d31e18aa8531cf45b710f91fe3b12ef8` zugeordneten Images. Beim Alpha-Volume-Preflight wurde dieselbe Server-ID zusammen mit Checkout `36d2af6c08f92e23de876cdef27fac756b396794` protokolliert. Der später beobachtete Alpha-Checkout `7bd53fb14854dfd550152490e7c280687b172f5c` bleibt ein separater Befund.

Der aktive Runtime-Pfad, der vollständige Datei-Abgleich und die Betreiberfreigabe für den nach Image-IDs identifizierten Alpha-Stand sind unten dokumentiert. Die ursprüngliche Build-SHA der laufenden Server- und Client-Images bleibt unbelegt.

[Betreiber-Nachweis in RDO-58](https://linear.app/h4real82/issue/RDO-58#comment-941b8d80-79ec-41b7-bd28-2d41459ca9d6) · [Abnahmekriterien in F0DS-146](https://linear.app/h4real82/issue/F0DS-146)

### RDO-58 · Aktiver Runtime-Mount und HTTPS-Artefakte

Am 13. Dezember 2026 gegen 20:10 MEZ bestätigte die lesende SSH-Prüfung erneut VPS-Checkout `7bd53fb14854dfd550152490e7c280687b172f5c`. Das abgelegte `/home/rdoops/deploy/runtime.tar` wurde zuvor mit SHA-256 `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9` verifiziert. Die drei Image-IDs stehen im [Betreiberprotokoll oben](#rdo-58--laufende-alpha-images) und wurden dort dem laufenden Alpha-Stack zugeordnet.

Die Compose-Datei konfiguriert für den Client `../data/runtime:/app/data/runtime:ro`. Die Mount-Tabelle des laufenden Alpha-Clients (PID `42733`, Docker-Cgroup `b6da9c415463e660f19dd7405fdf97e2c5c2308c5ed2102cdd9bb7d30c29e73d`) enthält diese Zeile aus `/proc/42733/mountinfo`:

```text
759 747 8:1 /home/rdoops/deploy/rdo-rpg/data/runtime /app/data/runtime ro,relatime - ext4 /dev/sda1 rw,discard,errors=remount-ro
```

Der Client hatte die Container-IP `172.20.0.2`. Der Docker-Portproxy führte `127.0.0.1:8080` auf Alpha-Caddy `172.20.0.4:80` im selben Netz. Der Loopback-Healthcheck lieferte 200. Die Mount-Tabelle war ohne Root lesbar. Ein Zugriff auf den Container-Dateibaum über `/proc/42733/root` und auf den Docker-Socket wurde verweigert. `sudo -n` verlangte ein Passwort.

Alpha und Staging lieferten über HTTPS für `/health` und jedes der folgenden Artefakte HTTP 200. Die Antwortbytes jedes Artefakts waren zwischen den Umgebungen identisch.

| HTTP-Pfad | SHA-256 |
| --- | --- |
| `/runtime/valentine/verified-scene/rdo_world_manifest.json` | `5731516b137ab216742b61194eb0857f661b5d597056aff6bbe619b26e607ba7` |
| `/runtime/valentine/tactical/atlas.json` | `c791bd6f321037b12feae7000a8ba99de883ce4c32669211f9c70b1c9e6cc4b5` |
| `/runtime/valentine/tactical/routes.json` | `d4d377da803726e200ca7cab395e7a0a6ffa2ff5595bdfd8768c5168476b839c` |
| `/runtime/player-models/horses/horse-04/provenance.json` | `365aebe666fc687b073a77becf6dd77a12ca7f3773bf0a4e0866a44c6c4924f2` |

Manifest, Atlas und Wegegraph stimmen mit dem RDO-45-Releasekandidaten `a6070bf8` überein. Die Shire-Provenienz stimmt mit dem Bind-Mount-Quellpfad auf dem Host, dem zuvor im TAR gemessenen Eintrag und der [Pilot-Prüfsummenliste](https://github.com/h4real82/RDO-RPG/blob/6f32213f/infra/valentine-pilot-assets.sha256) überein. Damit sind der Mount und die geprüften Dateien belegt. Die Git-SHA der Images und die Hosting-Freigabe bleiben offen. [Messprotokoll in RDO-58](https://linear.app/h4real82/issue/RDO-58#comment-600357c6-0d52-4b2d-bd4b-326940f680c1)

### RDO-58 · Docker-Inspect und vollständiger Runtime-Abgleich

Der Betreiber-Inspect bestätigt für `rdo-alpha` alle drei zuvor protokollierten Image-IDs und RepoDigests. Bei Server, Client und Caddy meldet Docker für `org.opencontainers.image.revision` jeweils `<no value>`. [Docker-Inspect und Abgleich in Linear](https://linear.app/h4real82/issue/RDO-58#comment-8276df31-0e3e-47b0-ba72-a9e08347cf10)

| Container | Aktive Mounts laut Docker-Inspect |
| --- | --- |
| `rdo-alpha-server-1` | Volume `rdo-alpha-accounts` → `/var/lib/rdo-accounts` (rw), Bind-Mount `/home/rdoops/deploy/rdo-rpg/data/runtime/catalog` → `/app/data/runtime/catalog` (ro) |
| `rdo-alpha-client-1` | Bind-Mount `/home/rdoops/deploy/rdo-rpg/data/runtime` → `/app/data/runtime` (ro) |
| `rdo-alpha-caddy-1` | Bind-Mount `/home/rdoops/deploy/rdo-rpg/infra/Caddyfile` → `/etc/caddy/Caddyfile` (ro), eigene Volumes `rdo-alpha_caddy_config` und `rdo-alpha_caddy_data` unter `/config` und `/data` (rw) |

**Release-Zuordnung offen.** CI baute für `6f32213f` ausschließlich `rdo-alpha-smoke:local` und lud das Server-Image im Runner. Sein Konfigurationsdigest `sha256:a22cc34e4e7e078600c24b749e5b5030ddf84cb9e0daa3ab2000ae5a3a55bf72` und sein Manifestdigest `sha256:4e48ec4992c9a31393e1ea150d19b33bc5743e1053aa543bb300b5f047b86a9a` weichen von der dokumentierten Alpha-Server-ID und dem gemeldeten RepoDigest ab. Die Alpha-IDs für Server und Client stimmen mit dem Staging-Preflight auf `6dfd0443` überein. Für dieses Paar fehlt die Build-Aufzeichnung mit Eingabe-SHA und Ausgabe-ID. Der VPS-Checkout `7bd53fb1` belegt den Arbeitsbaum. [CI-Buildprotokoll](https://github.com/h4real82/RDO-RPG/actions/runs/48925228540/job/150473981721)

**Dateiabgleich vollständig.** Am 13. Dezember 2026 um 20:22 MEZ bestätigte die lesende SSH-Prüfung erneut `runtime.tar` mit SHA-256 `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9`. Alle 1.529 regulären Archivdateien mit insgesamt 3.821.379.080 Nutzbytes stimmen bei Größe und SHA-256 mit `/home/rdoops/deploy/rdo-rpg/data/runtime` überein. Der Mount-Quellpfad enthält insgesamt 1.532 Dateien. Die drei zusätzlichen Dateien `valentine/.gitkeep`, `valentine/pois.json` und `valentine/verified-scene/rdo_world_manifest.json` sind bytegleich mit den Git-Blobs aus `7bd53fb1`. Der Abgleich erfolgte ohne Entpacken auf den Host.

### RDO-58 · Freigabe und Alpha-Erstdeployment-Baseline

Der Betreiber hat am 13. Dezember 2026 im Chat ausdrücklich die Hosting- und Browser-Freigabe für den aktuell laufenden Stand des geschlossenen Alpha-Pilots erteilt. Die Freigabe bezieht sich auf folgende gemessene Baseline. [Freigabe-Gate F0DS-146](https://linear.app/h4real82/issue/F0DS-146)

| Bestandteil | Freigegebener Alpha-Stand |
| --- | --- |
| VPS-Checkout | `7bd53fb14854dfd550152490e7c280687b172f5c` |
| Runtime | `runtime.tar`, SHA-256 `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9`, alle 1.529 Archivdateien sowie die drei abgeglichenen Git-Blobs `valentine/.gitkeep`, `valentine/pois.json` und `valentine/verified-scene/rdo_world_manifest.json` |
| Server | `sha256:2d835afe39311b974f32d3626323c71f3a9a2c10aee857bf453eb187dc75d08b` |
| Client | `sha256:0f416ee315309517e3ab732c8332374f14a8571fc641716c1c2f4968c4e6d3e4` |
| Caddy | `sha256:2e1d4592f1718bb47645da5a83a846fe19094f18e6c921fdf56d174f05c63213` laut Betreiber-Inspect. In der Freigabenachricht fehlten zwei Hexzeichen. Maßgeblich ist der darin ausdrücklich bezeichnete laufende Alpha-Container. |

Der Betreiber akzeptiert die gemessenen Image-IDs als Erstdeployment-Baseline. Die ursprüngliche Build-SHA von Server und Client bleibt unbelegt. Der VPS-Checkout identifiziert die Quellen auf dem Host. [Abschluss und Betreiberfreigabe in RDO-58](https://linear.app/h4real82/issue/RDO-58#comment-93be4f50-cd2a-410e-be52-5850a59f8978) · [Docker-Inspect und vollständiger Datei-Abgleich](https://linear.app/h4real82/issue/RDO-58#comment-8276df31-0e3e-47b0-ba72-a9e08347cf10)

Für künftige Alpha-Builds setzt die [Compose-Alpha-Konfiguration](../../infra/docker-compose.alpha.yml) das OCI-Image-Label `org.opencontainers.image.revision` für Server und Client aus `RDO_IMAGE_REVISION`. Beim Release-Build die Variable mit `git rev-parse HEAD` aus dem sauberen Release-Checkout befüllen und die erzeugten Image-IDs zusammen mit der Revision protokollieren. Ohne gesetzte Variable bleibt das Label leer. Die laufende Baseline wurde für diese Ergänzung weder neu gebaut noch neu gestartet. [Docker Compose Build-Labels](https://docs.docker.com/reference/compose-file/build/#labels)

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

Für einen später separat freigegebenen PostgreSQL-Restore sind folgende Eingaben erforderlich: `<staging-compose-dienst>`, `<zieldatenbank>`, `<dump-format>` und `<absoluter-dump-pfad>`. Die [Kontendokumentation](player-accounts.md) belegt die Unterstützung eines separaten PostgreSQL-Servers über `DATABASE_URL`. Der Alpha-Stack liefert den PGlite-Restorepfad unten.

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

## RDO-59 · Geschütztes Staging prüfen

Der Host-Caddy für `staging.rdo-rpg.de` terminiert HTTPS und lässt nur die ausdrücklich zugelassenen Quelladressen zu. Die Regel gilt für den gesamten Hostnamen und greift vor dem Proxy zum Staging-Loopback-Port 8081. Der Alpha-Host verwendet einen separaten virtuellen Host und Loopback-Port. Die Hostregel wird vom Betreiber außerhalb des Compose-Repositories gepflegt.

### Prüfen nach Änderungen und Rücklauf

1. Einen zugelassenen Anschluss und einen separaten, nicht zugelassenen Testclient bestimmen. Auf beiden denselben Prüfstand der [Staging-Abnahme](../../scripts/verify-staging-gate.py) verwenden. Der Check benötigt Python 3 und prüft das öffentliche HTTPS-Ziel ohne Zugangsdaten.
2. Auf dem zugelassenen Anschluss `python3 scripts/verify-staging-gate.py allowed` ausführen. Auf dem nicht zugelassenen Testclient denselben Aufruf mit `denied` ausführen. Auf Windows kann `py -3` verwendet werden. Der positive Matchmaking-Check reserviert einen temporären Sitz in einem Gast-Raum. Der Upgrade-Check prüft HTTP 101 unabhängig vom Raumbeitritt. Einen echten Gast-Beitritt mit dem Spielclient zusätzlich belegen.
3. Für die geplante Öffnung Release-SHA, laufende Image-IDs oder Digests und freigegebenes Runtime-Paket anhand derselben Staging-Instanz belegen. Getrennte Compose-Projekte, Volumes und geschützte Env-Dateien prüfen. Zugangsdaten und Cookie-Werte aus dem Protokoll heraushalten. Die Betriebsbelege aus [RDO-56](https://linear.app/h4real82/issue/RDO-56) und die Proxy-, Header-, Cookie- und WSS-Belege aus [RDO-57](https://linear.app/h4real82/issue/RDO-57) zuordnen.
4. Vor einer später separat freigegebenen Öffnung die funktionierende geschlossene Host-Konfiguration und den Release-Stand sichern. Beim Rücklauf den geschlossenen Staging-VHost wiederherstellen, die vollständige Host-Caddy-Konfiguration validieren und neu laden. Danach beide Proben wiederholen. Die Abnahme zur Öffnung setzt zusätzlich die Ergebnisse für RDO-60 bis RDO-64 am selben Release voraus.

### Befund vom 13. Dezember 2026 um 20:49 MEZ

| Prüfung | Zugelassener Anschluss | Nicht zugelassener Client auf dem VPS |
| --- | --- | --- |
| Frontend, Health und Auth-Capabilities | 200 | 403 |
| Matchmaking-POST | 200 | 403 |
| WebSocket-Upgrade über HTTPS | 101 | 403 |

Ein separater Gast-Beitritt per Colyseus-SDK in `world_room` war erfolgreich. Der aktive Host-Caddy entsprach der von der Datei adaptierten Konfiguration. Die Datei hatte SHA-256 `c41e8034b2bb491627c0e3ea42f5a2d957499acdb618973c516754562eb8efa2`. Der bestehende Hostschutz deckt alle geprüften Wege ab. Eine Änderung am aktiven Proxy war daher nicht erforderlich.

Der VPS-Checkout meldete `7bd53fb1`. Das abgelegte Runtime-Archiv hatte SHA-256 `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9`. Diese beiden Messungen belegen weder die ursprüngliche Build-SHA der laufenden Staging-Images noch deren tatsächlich aktiven Runtime-Mount. Der SSH-Benutzer hat keinen Docker-Socket-Zugriff und kein passwortloses sudo. Die laufende Image-/Mount-Zuordnung, die komplette Host-/Cookie-/Secret-Abnahme und ein ausgeführter Rücklauf bleiben offen.

Der zugelassene Auth-API-Request lieferte `Cache-Control: no-store`. Die App spiegelte dabei den Test-Origin mit Credentials. CSP und Referrer-Policy waren in der entsprechenden Antwortkette teilweise doppelt vorhanden. Die App-seitige CORS- und Header-Härtung gehört zu [RDO-61](https://linear.app/h4real82/issue/RDO-61). Der vorgeschaltete Hostschutz sperrte die nicht zugelassene Route mit 403. [RDO-59](https://linear.app/h4real82/issue/RDO-59)

## RDO-65 · Geschütztes Staging mit Magic-Invite

### Kontofunktionen im geschlossenen Staging

Das Staging-Overlay aktiviert die E-Mail-Bestätigung und die Bot-Prüfung. In der geschützten Staging-Env-Datei `RDO_MAIL_API_KEY` und `RDO_MAIL_FROM` für einen verifizierten Absender sowie `RDO_TURNSTILE_SITE_KEY` und `RDO_TURNSTILE_SECRET` für den Staging-Host konfigurieren. Die App verweigert Registrierungen bei fehlender Bot-Prüfung oder Mailkonfiguration. Secrets, Bestätigungslinks und Cookies bleiben außerhalb des Protokolls. [Resend](https://resend.com/docs/api-reference/emails/send-email) · [Turnstile-Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

Bestandskonten und Owner behalten ihre bisherigen Zugangsdaten und Kontorechte. Neue Pending-Registrierungen haben keine Zugangsdaten, Sitzung oder Startbonus. Die Bestätigung setzt das Passwort und provisioniert das Konto einmalig. Registrierungslinks gelten eine Stunde, Pending-Daten 24 Stunden, Reset-Links 30 Minuten. Erneuter Mailversand ist frühestens nach zwei Minuten möglich. Der Cleanup läuft alle 15 Minuten und löscht abgelaufene Pending-Daten und Tokens. Reset widerruft bestehende Kontositzungen.

`RDO_APP_TRUSTED_PROXIES` mit der gemessenen exakten IP des unmittelbaren App-Proxys belegen. Falls die verifizierte Forwarded-Kette weitere Proxys enthält, jede tatsächlich vertrauenswürdige IP einzeln aufführen. Ohne verifizierten Peer ignoriert die Anwendung die Weiterleitungsheader für die IP-Budgets. `RDO_TRUSTED_ORIGINS` enthält nur die bestätigten Browser- und Discord-Origins. Discord-OAuth-Exchange und WSS akzeptieren den ausdrücklich erlaubten Activity-Origin. Der Exchange prüft weiterhin OAuth-Code und Activity-Mitgliedschaft. Browser-Login nutzt das HTTP-only-Cookie. Der JSON-Bearer bleibt für bestehende Clients ohne Browser-Fetch-Metadaten verfügbar.

| Gruppe | Pro Minute je IP | Pro Minute je Identität | Pro Minute je Serverprozess |
| --- | ---: | ---: | ---: |
| Registrierung, Resend, Reset (je Route) | 12 | 3 | 60 |
| Login | 40 | 8 | 200 |
| Bestätigung und Reset-Abschluss gemeinsam | 20 | 6 | 100 |
| Discord-Exchange | 40 | 8 | 200 |
| Matchmaking | 80 | – | 400 |
| Sonstige schreibende Konto-API | 30 | – | 400 |

Erschöpfte Budgets liefern 429 mit `Retry-After`. Registrierungsversuche scheitern bei Provider-Ausfall geschlossen. Für die Abnahme zwei Browser mit derselben Quell-IP, ein unabhängiges Postfach, einen bestehenden Owner und ein neues Testkonto verwenden. Geschlossene Zugangspolicy, HTTP und WSS, Session-Widerruf, abgelaufene und wiederverwendete Links sowie die Desktop- und Mobilansicht am selben Release prüfen.

### Ausrollen

1. Im Staging-Checkout das unten gezeigte Compose-Overlay ergänzen. Die bestehende geschützte Staging-Env-Datei (Modus `0600`) um `RDO_STAGING_INVITE_KEY` und `RDO_STAGING_COOKIE_KEY` ergänzen. Für jeden Schlüssel separat 32 zufällige Bytes in Standard-Base64 erzeugen, etwa mit `openssl rand -base64 32`. Die Schlüssel direkt in die geschützte Datei übernehmen. Das Konto-Secret `ACCOUNT_SESSION_KEY` gehört zur Spielanmeldung. Die Staging-Origin ist `https://staging.rdo-rpg.de`, der HTTP-Hop zum inneren Caddy bleibt auf `127.0.0.1:8081`.
2. Der Rücklauf ist auf dem VPS unter `/home/rdoops/rdo-staging-rollback/Caddyfile.before-magic-invite` gesichert. SHA-256 `c41e8034b2bb491627c0e3ea42f5a2d957499acdb618973c516754562eb8efa2`. Vor dem Umschalten die Live-Datei damit vergleichen. Falls seit der Sicherung Änderungen erfolgt sind, die aktuelle Konfiguration separat sichern und die Staging-Regel abgleichen.
3. Das Staging-Backend mit dem neuen Release ausrollen und im Loopback prüfen. `GET /api/staging-gate/invite` muss ohne Cookie 200 liefern, `GET /api/staging-gate/verify` 403. Die Migration speichert nur Kennung und Ablaufzeit eingelöster Invites. Ein atomarer Insert verhindert eine doppelte Einlösung und räumt abgelaufene Einträge auf.
4. Nur den Staging-VHost der vollständigen Host-Konfiguration durch [Caddyfile.staging-host](../../infra/Caddyfile.staging-host) ersetzen. Den vollständigen Kandidaten mit `sudo caddy validate --config <Kandidat> --adapter caddyfile` prüfen, installieren und mit `sudo systemctl reload caddy` laden. Die Staging-VHost-Konfiguration nutzt Caddy 2.11.9 auf dem Host. Sie lässt GET/POST am Einlösepfad passieren und verweigert direkten Zugriff auf die interne Prüfung. Alles andere durchläuft `forward_auth`, auch der WSS-Handshake. Token stehen im URL-Fragment und werden erst bei Bestätigung im POST-Body übertragen. Die Einlöseroute ist vom Access-Log ausgenommen. Debug- und Credential-Logging für diesen VHost deaktiviert lassen.

```bash
STAGE_ENV='/<pfad>/staging.env'
stage_gate() {
  sudo docker compose --env-file "$STAGE_ENV" --project-name rdo-staging \
    -f infra/docker-compose.yml -f infra/docker-compose.alpha.yml \
    -f infra/docker-compose.staging-gate.yml "$@"
}
stage_gate up -d --build --no-deps server
```

### Einladung und Widerruf

Im Staging-Checkout per SSH als berechtigter Operator ausführen. Der Befehl gibt einen 30 Minuten gültigen Einmal-Link aus. Ausgabe nur dem vorgesehenen Tester geben. Das Öffnen des Links allein verbraucht ihn nicht. Nach Bestätigung gilt die hostgebundene Freigabe sieben Tage, auch nach einem IP-Wechsel. Der Spiel-Login folgt separat.

```bash
stage_gate exec -T server node apps/server/dist/staging/IssueStagingInvite.js
```

Zum globalen Widerruf unbenutzter Links `RDO_STAGING_INVITE_KEY` ersetzen, für ausgegebene Cookies `RDO_STAGING_COOKIE_KEY`. Bei einem vollständigen Widerruf beide Schlüssel ersetzen und das Backend mit `stage_gate up -d --no-deps --force-recreate server` neu erstellen. Die Neuerstellung beendet auch offene Colyseus-Verbindungen. Bei Wiederherstellung eines älteren PGlite-Backups die Invite-Schlüssel vor Wiederöffnung ersetzen, da im Backup jüngere Einlösungen fehlen können.

### Abnahme und Rücklauf

Link- und Cookie-Dateien im geschützten Arbeitsverzeichnis des Testers ablegen und nach der Abnahme entfernen. `invite` prüft Vorschau, 303, Cookie-Attribute, Einmal-Nutzung und 200/101. Der Cookie-Export erzeugt eine neue Datei. Für `expired` einen unbenutzten Link mehr als 30 Minuten ab Ausstellung liegen lassen. Mit `expired --cookie-file <Datei>` ist auch ein seit mehr als sieben Tagen ausgestelltes Cookie prüfbar. Für `revoked` vor der Rotation ein gültiges Cookie und einen frischen unbenutzten Link sichern. Nach der Rotation die alten Werte sowie eine neue Einladung prüfen.

```bash
umask 077
python3 scripts/verify-staging-gate.py denied
python3 scripts/verify-staging-gate.py invite --invite-file invite.txt --cookie-out cookie.txt
python3 scripts/verify-staging-gate.py expired --invite-file expired.txt
python3 scripts/verify-staging-gate.py revoked --invite-file previous-key.txt --cookie-file cookie.txt
```

Für den IP-Wechsel vor der Rotation denselben Cookie in zwei Anschlüssen mit nachweislich unterschiedlichen öffentlichen Quelladressen mit `allowed --cookie-file cookie.txt` prüfen. Bei zwei lokal bindbaren Adressen kann `ip-change --cookie-file cookie.txt --source-address <A> --source-address <B>` beide Läufe ausführen. Unterschiedliche öffentliche Quelladressen im Host-Caddy belegen. Zusätzlich eine Einladung im echten Browser einlösen und einen Gast-Raum betreten. Im Protokoll nur Status, Zeit, Release und redigierte Attribute ablegen.

Für den Rücklauf den Staging-Block aus der Sicherung in die aktuelle vollständige Host-Datei übernehmen. Wenn der Rest der Konfiguration weiterhin identisch ist, kann der Operator die komplette Sicherung mit `sudo install -m 0644 /home/rdoops/rdo-staging-rollback/Caddyfile.before-magic-invite /etc/caddy/Caddyfile` zurückspielen. Vor dem Reload wie oben validieren. Anschließend den Staging-Server ohne `docker-compose.staging-gate.yml` per Compose neu erstellen, damit auch am zugelassenen Anschluss kein Invite mehr eingelöst werden kann. Die Legacy-Proben `allowed` am zugelassenen Anschluss und `denied` am gesperrten Anschluss ausführen. Der Einlösepfad soll am zugelassenen Anschluss 404 und am gesperrten Anschluss 403 liefern.

## Kopiervorlagen für Linear

Nur gemessene Werte eintragen. Projekt, Release-SHA, UTC-Zeit und Status je Prüfung festhalten. Im Cookie-Header den Wert als `rdo_session=<redacted>` wiedergeben. Passwörter, Schlüssel und `Authorization`-Header aus dem Ticket heraushalten.

```text
RDO-57 · Alpha-Volume · <PASS/FAIL/OFFEN>
UTC <…> | Release <SHA> | Server-Image <ID/Digest> | Volume <Name>
Vor Serverstart | Runtime-UID:GID <…> | Volume-UID:GID <…> | Modus <…>

RDO-57 · TLS/Proxy/Cookie · <PASS/FAIL/OFFEN je Teilprüfung>
UTC <…> | Release <SHA> | Proxy-Konfigurationsreferenz <…> | Caddyfile-SHA256 <…>
HTTPS-Origin <…> | Zertifikatsprüfung <…> | GET /health <Status> | Probe-ID <…>
An Caddy (80) | Peer <…> | Host <…> | X-Forwarded-Proto <…> | X-Forwarded-For <…>
Am Backend (2567) | Host <…> | X-Forwarded-Proto <…> | X-Forwarded-For <…>
Erwartete Client-IP/Kette <…> | Testwert an Port 80 / 2567 verworfen <ja/nein je Hop>
Alpha-Login <Status> | rdo_session=<redacted> | Secure <…> | HttpOnly <…> | SameSite <…> | Path <…> | GET /api/me <Status>

RDO-56 · Staging-Restore · <PASS/FAIL/OFFEN>
UTC <…> | Release <SHA> | Projekt <…> | Server-Image <ID/Digest>
Backup <Name> | verifizierter SHA-256 <…> | neuer Bind-Mount <…> | PGlite-Dateien/Rechte <…>
Vor Neustart /api/me <Status> | nach Neustart /health <Status> | /api/me <Status>
Erwartetes Profil und dieselbe Sitzung nach Neustart bestätigt <ja/nein>
```


## RDO-61 · Bot-Challenge-Ausfallpfad & Discord-Client-Ausnahme

- **Fail-Closed bei Turnstile-/Provider-Ausfall:** Ist `RDO_TURNSTILE_SECRET` konfiguriert und Cloudflare Turnstile nicht erreichbar, antwortet der Server bei öffentlichen Registrierungen/Resets defensiv mit HTTP `503` (kein offenes Bypass-Fallback) und loggt nur den Statuscode ohne Token- oder Secret-Werte. Bereits aktive, gültige Sitzungscookies (`rdo_session`) und bestehende Logins bleiben unter ihren regulären Rate-Limits nutzbar.
- **Eskalation & Betrieb:** Bei anhaltendem Provider-Ausfall prüft der Betreiber den Cloudflare-Status, informiert Tester über das geschlossene Staging-Gate und aktiviert erst nach Wiederherstellung bzw. expliziter Operator-Entscheidung vorübergehende Einmal-Einladungen (`RDO-65`).
- **Discord-Activity-Ausnahme:** Embedded Discord-Clients werden über den signierten Discord-Activity-Ticket-Exchange authentifiziert (nicht über Browser-Turnstile). Sie unterliegen weiterhin denselben Server-Rate-Limits (`429` + `Retry-After`) sowie den Origin-/WSS-Prüfungen und sind ausschließlich bei aktiver Discord-Capability freigeschaltet.
