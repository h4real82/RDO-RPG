# Dashboard Migration & Cutover Runbook (`LiveOps` → `Dashboard`)

Status: **GitHub, Linear, Netcup CloudDNS & Host-Caddyfile umgestellt** (28.12.2026)

## 1. Kanonisches Naming
- Anzeigename: **`Dashboard`** (ersetzt `LiveOps` und `Live-Dashboard`)
- Subdomains: `dashboard-alpha.rdo-rpg.de`, `dashboard-staging.rdo-rpg.de`
- Pfade:
  - `apps/dashboard/` (Proxy-App, vormals `apps/liveops/`)
  - `infra/Dockerfile.dashboard`, `infra/docker-compose.dashboard.yml`
  - `infra/Caddyfile.dashboard-alpha`, `infra/Caddyfile.dashboard-staging`
  - `apps/client/src/app/AdminDashboard{,.test}.ts`
  - `apps/server/src/admin/DashboardHttp{,.test}.ts`, `DashboardActions.ts`
- Env-/Auth-Schlüssel:
  - `RDO_DASHBOARD_{ORIGIN,INTERNAL_KEY,WRITES,UPSTREAM,PORT,ALPHA_PORT,STAGING_PORT,ALPHA_OPERATOR_IPS}`
  - Cookie: `__Host-rdo_dashboard`
  - Header: `x-dashboard-service`
- Datenbank (`public.admin_audit_logs.tool_source`):
  - Vorwärts-Migration `apps/server/migrations/20261228230000_rename_live_ops_to_dashboard.sql` (`'live_ops'` → `'dashboard'`, Constraint idempotent aktualisiert).
  - Historische Migration `apps/server/migrations/20261118220000_admin_sys_rbac_and_management.sql` bleibt unverändert.

## 2. Portierte Dashboard M2–M4 & BX11-Module (`8cba816e`)
Mit dem Nachzieh-Port auf `origin/main` wurden folgende Module unter `Dashboard`-Naming integriert:
- `apps/server/src/admin/AppInsights{,.test}.ts`
- `apps/server/src/admin/DatabaseHealth{,.test}.ts` (inkl. `RDO_BACKUP_STATUS_FILE` / BX11)
- `apps/server/src/admin/ServiceHealth{,.test}.ts` (Probe für `PUBLIC_ORIGIN` & `RDO_DASHBOARD_ORIGIN`)
- `apps/server/migrations/20261216000000_moderation_reports.sql`
- Vollständige `apps/dashboard/dashboard.{html,js,css}`-Ansichten (`service-health`, `database-health`, `insights`, `audit`, Diagnose-Export `rdo-dashboard-diagnostics.{json,csv}`)
- Room-/Telemetry-Hooks in `WorldRoom.ts`, `HorseRaceRoom.ts`, `QuakeValentineRoom.ts`, `ServerTelemetry.ts`, `AccountMail.ts`, `DiscordActivityAdmission.ts`, `index.ts`

## 3. Externe Infrastruktur (Ist-Stand 28.12.2026)
- **Netcup CloudDNS (`rdo-rpg.de`):**
  - `dashboard-alpha` → `A` `94.249.229.43` (TTL `3600`, deployed)
  - `dashboard-staging` → `A` `94.249.229.43` (TTL `3600`, deployed)
  - `liveops-alpha` & `liveops-staging` entfernt (12 Zonen-Einträge gesamt).
- **VPS `rdo-alpha` (`94.249.229.43`) Host-Caddyfile (`/etc/caddy/Caddyfile`):**
  - `dashboard-staging.rdo-rpg.de` → `127.0.0.1:8181` (fail-closed Gate: HTTP `403` ohne Einladung/Session)
  - `dashboard-alpha.rdo-rpg.de` → `127.0.0.1:8180` (fail-closed Gate: HTTP `403` außerhalb Operator-IP)
  - Alte `liveops-staging`-/ `liveops-alpha`-Blöcke entfernt (`0` Treffer).
  - Backups: `/etc/caddy/Caddyfile.before-dashboard-rename-*` und `/etc/caddy/Caddyfile.before-remove-liveops-*`.

## 4. Bewusst beibehaltener Schutz vor Container-Rebuild (`am31-*`)
Die laufenden VPS-Server-Container nutzen Spezial-Images mit Online-Asset-Manager-Upload-Hooks:
- `rdo-alpha-server-1`: `rdo-alpha-server:am31-alpha-upload`
- `rdo-staging-server-1`: `rdo-staging-server:am31-staging-20261224-sso-origin-upload`
- Relevante Env-Flags: `RDO_ALPHA_ASSET_MANAGER`, `RDO_STAGING_ASSET_MANAGER`, `RDO_ASSET_UPLOAD_DIR`
- Die 6 kompilierten Dateien (`StagingGateHttp.js`, `AdminHttp.js`, `AdminStore.js`, `AssetUploadService.js`, `EditorAssetCatalog.js`, `VariantGeneration.js`) wurden lokal gesichert unter:
  `D:\Projects\RDO-RPG-Archive\am31-vps-backup-2026-12-28\am31-alpha-dist.tar.gz`

**Vor dem nächsten vollen Rebuild von `rdo-*-server-1` & `rdo-*-dashboard-1`:**
1. Original-Quellcode von `AssetUploadService.ts` + die 3 Hooks in `StagingGateHttp.ts`, `AdminHttp.ts`, `AdminStore.ts` auf `origin/main` übernehmen und testen.
2. `/etc/rdo/{alpha,staging}.env` bzw. Compose-Overrides auf `RDO_DASHBOARD_*` umstellen.
3. `server`, `client` und `dashboard` gemeinsam aus `origin/main` bauen, starten, Migration `'live_ops'` → `'dashboard'` prüfen und alte `rdo-*-liveops-1`-Container entfernen.

## 5. Linear-Zuordnung
- `P-RDO-10`: **`07 · Dashboard & Operations`**
- `P-RDO-9`: **`05 · Creator Tools (World-Editor, Asset-Manager & Dashboard)`**
