const el = (id) => document.getElementById(id);
const notice = el('notice');
const post = (path, body) => fetch(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
  body: JSON.stringify(body),
});
const login = el('login');
if (login && notice) {
  login.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = login.querySelector('button');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      const response = await post('/auth/login', Object.fromEntries(new FormData(login)));
      if (response.ok) return location.reload();
      notice.textContent = response.status === 429 ? 'Zu viele Versuche. Bitte gleich erneut versuchen.'
        : response.status === 403 ? 'Dieses Konto hat keinen Dashboard-Zugang.'
          : response.status === 401 ? 'Anmeldedaten sind ungültig.' : 'Anmeldung gerade nicht verfügbar.';
    } catch {
      notice.textContent = 'Anmeldung gerade nicht verfügbar.';
    } finally { button.disabled = false; }
  });
} else {
  const metricIds = [
    'srv-tick-summary', 'srv-drift-summary', 'uptime', 'cpu', 'v8-heap', 'memory',
    'event-loop-lag', 'host-disk', 'host-ram', 'ws-connections', 'http-rates',
    'gauge-srv-val', 'gauge-srv-drift', 'ov-cpu', 'ov-rss', 'ov-drift',
  ];
  const users = el('users');
  const usersState = el('users-state');
  const previous = el('previous');
  const next = el('next');
  const search = el('search');
  const actionHeading = el('action-heading');
  const roomTicks = el('room-ticks');
  const roomTicksEmpty = el('room-ticks-empty');
  const roomsTickState = el('rooms-tick-state');
  const overviewRooms = el('overview-rooms');
  const overviewRoomsEmpty = el('overview-rooms-empty');
  const overviewSpList = el('overview-singleplayer-list');
  const overviewSpEmpty = el('overview-sp-empty');
  const overviewSpBadge = el('overview-sp-badge');
  const srvSpList = el('srv-singleplayer-list');
  const srvSpEmpty = el('srv-sp-empty');
  const srvSpState = el('srv-sp-state');
  const registrationsList = el('registrations-list');
  const registrationsEmpty = el('registrations-empty');
  const regCount = el('reg-count');
  const regResult = el('reg-result');
  const invitesPanel = el('staging-invites-panel');
  const invitesList = el('invites-list');
  const invitesEmpty = el('invites-empty');
  const inviteForm = el('invite-form');
  const inviteNote = el('invite-note');
  const inviteOutput = el('invite-output');
  const inviteUrl = el('invite-url');
  const inviteCopy = el('invite-copy');
  const inviteStatus = el('invite-status');
  const inviteMailForm = el('invite-mail-form');
  const inviteMailEmail = el('invite-mail-email');
  const inviteMailNote = el('invite-mail-note');
  const inviteMailSend = el('invite-mail-send');
  const inviteMailBadge = el('invite-mail-badge');
  const invitesOnlineBadge = el('invites-online-badge');
  const inspectorEmpty = el('inspector-empty');
  const inspectorBody = el('inspector-body');
  const inspectorClose = el('inspector-close');
  const inspectorSubtitle = el('inspector-subtitle');
  const inspectorKv = el('inspector-kv');
  const inspectorEditForm = el('inspector-edit-form');
  const editDisplayName = el('edit-display-name');
  const editEmail = el('edit-email');
  const editCoins = el('edit-coins');
  const editConfirmEmail = el('edit-confirm-email');
  const inspectorDeleteBox = el('inspector-delete-box');
  const deleteArmBtn = el('delete-arm-btn');
  const deleteConfirmWrap = el('delete-confirm-wrap');
  const deleteConfirmInput = el('delete-confirm-input');
  const deleteConfirmBtn = el('delete-confirm-btn');
  const deleteCancelBtn = el('delete-cancel-btn');
  const inspectorStatus = el('inspector-status');
  const inspectorJson = el('inspector-json');
  let selectedAccountId = null;
  let selectedAccountName = '';
  const viewTitles = {
    overview: 'COMMAND CENTER · ÜBERSICHT',
    'server-health': 'SERVER-HEALTH MODUL (SRV1–SRV4)',
    accounts: 'USER-MANAGEMENT (UM1–UM5)',
    'staging-access': 'STAGING-ZUGANG · MAGIC-LINKS & FREIGEGEBENE IPs',
  };
  let activeView = 'overview';
  let canOperate = false;
  let searchSequence = 0;
  let pendingAction = false;
  let page = 0;
  let query = '';
  let timer;
  let currentRole;
  let revisionPending = false;
  let stopped = false;

  const formatMiB = (bytes) => Math.round(bytes / 1048576) + ' MiB';
  const formatPct = (value) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  const formatMs = (value) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ms';
  const formatHz = (value) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Hz';
  const setText = (id, text) => { const node = el(id); if (node) node.textContent = text; };
  const setBar = (id, percent) => {
    const bar = el(id);
    if (bar) bar.style.width = Math.max(0, Math.min(100, percent)) + '%';
  };
  const setRing = (id, ratio) => {
    const ring = el(id);
    if (!ring) return;
    const circumference = 2 * Math.PI * 52;
    const clamped = Math.max(0.08, Math.min(1, ratio));
    ring.style.strokeDashoffset = String(circumference * (1 - clamped));
  };

  function setView(viewName) {
    const allowed = viewName === 'overview'
      || (canOperate && (viewName === 'server-health' || viewName === 'accounts'))
      || (currentRole === 'owner' && viewName === 'staging-access');
    activeView = allowed ? viewName : 'overview';
    setText('view-title', viewTitles[activeView] || viewTitles.overview);
    document.querySelectorAll('.view-pane').forEach((pane) => {
      if (pane.id === 'view-' + activeView) pane.removeAttribute('hidden-view');
      else pane.setAttribute('hidden-view', '');
    });
    document.querySelectorAll('.sidebar nav a[data-view]').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-view') === activeView);
    });
    if (activeView === 'staging-access' && currentRole === 'owner') {
      void updateStagingInvites();
    }
  }

  async function get(path) {
    if (stopped) return;
    const response = await fetch(path);
    if (response.status === 401 || response.status === 403) {
      stopped = true;
      clearTimeout(timer);
      el('workspace').hidden = true;
      users?.replaceChildren();
      for (const id of metricIds) setText(id, '—');
      roomTicks?.replaceChildren();
      overviewRooms?.replaceChildren();
      location.reload();
      return;
    }
    if (!response.ok) throw new Error('unavailable');
    return response.json();
  }

  function renderRoomsTables(rooms, targetHz) {
    roomTicks?.replaceChildren();
    overviewRooms?.replaceChildren();
    if (!rooms.length) {
      if (roomsTickState) roomsTickState.textContent = '0 RÄUME';
      if (roomTicksEmpty) roomTicksEmpty.hidden = false;
      if (overviewRoomsEmpty) overviewRoomsEmpty.hidden = false;
      return;
    }
    if (roomsTickState) roomsTickState.textContent = `${rooms.length} AKTIV · SOLL ${targetHz} HZ`;
    if (roomTicksEmpty) roomTicksEmpty.hidden = true;
    if (overviewRoomsEmpty) overviewRoomsEmpty.hidden = true;
    for (const room of rooms) {
      const soll = room.targetHz ? `${room.targetHz} Hz` : 'Ereignisgesteuert';
      const ist = room.tickRateHz !== null ? formatHz(room.tickRateHz) : 'Nicht erhoben';
      const drift = room.driftMs
        ? `${formatMs(room.driftMs.min)} / ${formatMs(room.driftMs.avg)} / ${formatMs(room.driftMs.max)} / ${formatMs(room.driftMs.p95)}`
        : 'Nicht erhoben';
      if (roomTicks) {
        const row = roomTicks.insertRow();
        for (const value of [`${room.roomName} (${room.roomId})`, String(room.clients), soll, ist, drift]) {
          row.insertCell().textContent = value;
        }
      }
      if (overviewRooms) {
        const row = overviewRooms.insertRow();
        for (const value of [room.roomId, room.roomName, String(room.clients), soll, `${ist} · ${drift}`]) {
          row.insertCell().textContent = value;
        }
      }
    }
  }

  async function updateMetrics() {
    try {
      const data = await get('/data/metrics');
      if (!data || stopped) return;
      setText('sample-time', 'STAND: ' + new Date(data.sampledAt).toLocaleTimeString('de-DE'));
      const proc = data.process ?? {};
      const rooms = Array.isArray(data.rooms) ? data.rooms : [];
      const targetHz = data.targetTickHz ?? 20;
      const tickRooms = rooms.filter((r) => r.tickRateHz !== null);
      const avgHz = tickRooms.length ? tickRooms.reduce((sum, r) => sum + r.tickRateHz, 0) / tickRooms.length : null;
      const maxP95 = tickRooms.length ? Math.max(...tickRooms.map((r) => r.driftMs?.p95 ?? 0)) : null;

      setText('gauge-srv-val', avgHz !== null ? formatHz(avgHz) : `${targetHz} Hz Soll`);
      setText('gauge-srv-drift', maxP95 !== null ? `DRIFT ${formatMs(maxP95)}` : '0 RÄUME');
      setRing('ring-srv', avgHz !== null ? Math.min(1, avgHz / targetHz) : 0.72);
      setText('srv-tick-summary', `${formatHz(targetHz)} (${formatMs(data.targetTickMs ?? 50)}) / ${avgHz !== null ? formatHz(avgHz) : 'Nicht erhoben'}`);
      const firstDrift = tickRooms[0]?.driftMs;
      setText('srv-drift-summary', firstDrift
        ? `${formatMs(firstDrift.min)} / ${formatMs(firstDrift.avg)} / ${formatMs(firstDrift.max)} / ${formatMs(firstDrift.p95)}`
        : 'Nicht erhoben');

      const uptimeMin = Math.floor((proc.uptimeSeconds ?? data.uptimeSeconds) / 60);
      setText('uptime', `${uptimeMin} min · ${proc.nodeVersion ?? 'Node —'}`);
      setText('ov-node-badge', proc.nodeVersion ? `Node ${proc.nodeVersion}` : 'Node —');

      if (data.cpuPercent === null || proc.cpuUserPercent === null || proc.cpuSystemPercent === null) {
        setText('cpu', 'Nicht erhoben');
        setText('ov-cpu', 'Nicht erhoben');
        setBar('bar-cpu', 0);
      } else {
        setText('cpu', `${formatPct(data.cpuPercent)} (User ${formatPct(proc.cpuUserPercent)} / Sys ${formatPct(proc.cpuSystemPercent)})`);
        setText('ov-cpu', formatPct(data.cpuPercent));
        setBar('bar-cpu', data.cpuPercent);
      }

      setText('v8-heap', typeof proc.heapUsedBytes === 'number' && typeof proc.heapTotalBytes === 'number'
        ? `${formatMiB(proc.heapUsedBytes)} / ${formatMiB(proc.heapTotalBytes)}` : 'Nicht erhoben');
      const rss = proc.rssBytes ?? data.rssBytes;
      setText('memory', `${formatMiB(rss)} / Ext ${formatMiB(proc.externalBytes ?? 0)}`);
      setText('ov-rss', formatMiB(rss));
      setBar('bar-rss', Math.min(100, (rss / (1024 * 1024 * 1024)) * 100));

      const lag = proc.eventLoopLagMs;
      setText('event-loop-lag', lag ? `${formatMs(lag.mean)} / ${formatMs(lag.p95)} / ${formatMs(lag.max)}` : 'Nicht erhoben');
      setText('ov-drift', maxP95 !== null ? `${formatMs(maxP95)} p95` : 'Nicht erhoben');
      setBar('bar-drift', maxP95 !== null ? Math.min(100, (maxP95 / 50) * 100) : 0);

      const disk = data.host?.disk;
      setText('host-disk', !disk ? 'Nicht erhoben'
        : disk.status === 'unreachable' ? `Nicht erreichbar (${disk.path})`
          : `${disk.usedPercent !== null ? formatPct(disk.usedPercent) : 'Nicht erhoben'} (${disk.path} · Frei ${formatMiB(disk.freeBytes ?? 0)})`);
      const containers = Object.entries(data.host?.containers ?? {}).map(([name, state]) => `${name}: ${state ?? 'N/E'}`).join(' · ');
      setText('host-ram', data.host?.ramBytes ? formatMiB(data.host.ramBytes) : `Nicht erhoben (${containers || 'Container: N/E'})`);

      const ws = data.network?.ws;
      setText('ws-connections', ws ? `${ws.openConnections} offen / ${ws.disconnects} Disc. / ${ws.reconnects} Rec.` : 'Nicht erhoben');
      const http = data.network?.http;
      setText('http-rates', !http ? 'Nicht erhoben'
        : http.totalRequests > 0
          ? `${formatPct(http.rate4xxPercent ?? 0)} / ${formatPct(http.rate5xxPercent ?? 0)} · 429: ${http.status429} (${http.totalRequests} Req)`
          : '0 Anfragen · 429: 0');

      renderRoomsTables(rooms, targetHz);
      renderSingleplayerTables(Array.isArray(data.singleplayer) ? data.singleplayer : []);
    } catch {
      for (const id of metricIds) setText(id, 'Nicht erreichbar');
      if (roomsTickState) roomsTickState.textContent = 'Nicht erreichbar';
    }
  }

  function renderSingleplayerTables(sessions) {
    overviewSpList?.replaceChildren();
    srvSpList?.replaceChildren();
    const label = `${sessions.length} AKTIV`;
    if (overviewSpBadge) overviewSpBadge.textContent = label;
    if (srvSpState) srvSpState.textContent = label;
    if (overviewSpEmpty) overviewSpEmpty.hidden = sessions.length > 0;
    if (srvSpEmpty) srvSpEmpty.hidden = sessions.length > 0;
    for (const s of sessions) {
      const started = new Date(s.startedAt).toLocaleTimeString('de-DE');
      const seen = new Date(s.lastSeenAt).toLocaleTimeString('de-DE');
      if (overviewSpList) {
        const row = overviewSpList.insertRow();
        for (const val of [s.displayName, s.sessionId.slice(0, 8), s.saveId ? s.saveId.slice(0, 8) : '—', s.state, started, seen]) {
          row.insertCell().textContent = val;
        }
      }
      if (srvSpList) {
        const row = srvSpList.insertRow();
        for (const val of [s.displayName, s.state, s.saveId ? s.saveId.slice(0, 8) : '—', seen]) {
          row.insertCell().textContent = val;
        }
      }
    }
  }

  function addActions(row, user) {
    const control = document.createElement('select');
    control.setAttribute('aria-label', 'Aktion für ' + user.name);
    const actions = [
      ['Aktion wählen', null],
      [user.banned ? 'Entsperren' : 'Sperren', { action: 'set_ban', value: !user.banned }],
      [user.muted ? 'Stummschaltung aufheben' : 'Stummschalten', { action: 'set_mute', value: !user.muted }],
      ['Sitzungen widerrufen', { action: 'force_logout' }],
      [user.owner ? 'Owner-Tag entziehen' : 'Owner-Tag vergeben', { action: 'set_owner', value: !user.owner }],
      ['Rolle Spieler', { action: 'set_role', value: 'user' }],
      ['Rolle Admin', { action: 'set_role', value: 'admin' }],
      ['Rolle Gamemaster', { action: 'set_role', value: 'gamemaster' }],
    ];
    for (const [label] of actions) control.add(new Option(label));
    control.addEventListener('change', async () => {
      const [label, payload] = actions[control.selectedIndex] ?? [];
      control.selectedIndex = 0;
      if (!payload || pendingAction || !confirm(label + ' · ' + user.name + '?')) return;
      pendingAction = control.disabled = true;
      if (notice) notice.textContent = '';
      try {
        const response = await post('/data/users/' + encodeURIComponent(user.id) + '/action', payload);
        if (!response.ok) throw new Error('mutation_failed');
        if (notice) notice.textContent = 'Aktion gespeichert.';
      } catch {
        if (notice) notice.textContent = 'Aktion konnte nicht bestätigt werden.';
      } finally {
        pendingAction = false;
        control.disabled = false;
        await updateUsers();
      }
    });
    const actionsCell = row.insertCell();
    actionsCell.className = 'row-actions';
    const inspectBtn = document.createElement('button');
    inspectBtn.type = 'button';
    inspectBtn.textContent = 'Inspektor';
    inspectBtn.addEventListener('click', () => { void loadAccountDetail(user.id); });
    actionsCell.append(inspectBtn, control);
  }

  function closeInspector() {
    selectedAccountId = null;
    selectedAccountName = '';
    if (inspectorEmpty) inspectorEmpty.hidden = false;
    if (inspectorBody) inspectorBody.hidden = true;
    if (inspectorClose) inspectorClose.hidden = true;
    if (inspectorSubtitle) inspectorSubtitle.textContent = 'KONTO AUSWÄHLEN FÜR VOLLDATEN & EDIT';
    if (deleteConfirmWrap) deleteConfirmWrap.hidden = true;
    if (deleteConfirmInput) deleteConfirmInput.value = '';
    if (inspectorStatus) inspectorStatus.textContent = '';
  }

  async function loadAccountDetail(accountId) {
    try {
      const data = await get('/data/users/' + encodeURIComponent(accountId));
      if (!data || stopped) return;
      const p = data.profile;
      selectedAccountId = p.account_id;
      selectedAccountName = p.display_name;
      if (inspectorEmpty) inspectorEmpty.hidden = true;
      if (inspectorBody) inspectorBody.hidden = false;
      if (inspectorClose) inspectorClose.hidden = false;
      if (inspectorSubtitle) inspectorSubtitle.textContent = `${p.display_name} · ${p.account_id}`;
      if (deleteConfirmWrap) deleteConfirmWrap.hidden = true;
      if (deleteConfirmInput) deleteConfirmInput.value = '';
      if (inspectorStatus) inspectorStatus.textContent = '';

      if (inspectorKv) {
        inspectorKv.replaceChildren();
        const rows = [
          ['Account ID', p.account_id],
          ['Anzeigename', p.display_name],
          ['E-Mail', data.credentials?.email ?? '—'],
          ['E-Mail bestätigt', data.credentials?.email_confirmed_at ? new Date(data.credentials.email_confirmed_at).toLocaleString('de-DE') : 'Offen'],
          ['Rolle / Owner', `${p.role} / is_owner=${Boolean(p.is_owner)}`],
          ['Status', p.is_banned ? 'Gesperrt' : p.is_muted ? 'Stummgeschaltet' : 'Freigegeben'],
          ['Discord', p.discord_id ? `${p.discord_name ?? ''} (${p.discord_id})` : 'Unverknüpft'],
          ['SP Wallet', `${data.wallets?.singleplayer ?? '0'} Coins`],
          ['MP Wallets', (data.wallets?.modes ?? []).map(m => `${m.mode}: ${m.balance}`).join(' · ') || 'Keine'],
          ['Character', data.character ? `${data.character.username} (${data.character.id.slice(0, 8)})` : 'Keiner'],
          ['Aktive Sessions', String((data.sessions ?? []).length)],
          ['Gameplay-Lease', data.lease ? `${data.lease.session_id} (bis ${new Date(data.lease.expires_at).toLocaleTimeString('de-DE')})` : 'Keiner'],
          ['Erstellt', new Date(p.created_at).toLocaleString('de-DE')],
        ];
        for (const [k, v] of rows) {
          const li = document.createElement('li');
          const span = document.createElement('span');
          span.textContent = k;
          const strong = document.createElement('strong');
          strong.textContent = String(v);
          li.append(span, strong);
          inspectorKv.append(li);
        }
      }
      const canEdit = Boolean(data.writable);
      if (inspectorEditForm) inspectorEditForm.hidden = !canEdit;
      if (inspectorDeleteBox) inspectorDeleteBox.hidden = !canEdit;
      if (editDisplayName) editDisplayName.value = p.display_name ?? '';
      if (editEmail) editEmail.value = data.credentials?.email ?? '';
      if (editCoins) editCoins.value = String(data.wallets?.singleplayer ?? '0');
      if (editConfirmEmail) editConfirmEmail.checked = false;
      if (inspectorJson) {
        inspectorJson.textContent = JSON.stringify({
          saves: data.saves ?? [],
          sessions: data.sessions ?? [],
          lease: data.lease ?? null,
          auditLogs: data.auditLogs ?? [],
        }, null, 2);
      }
    } catch {
      if (inspectorStatus) inspectorStatus.textContent = 'Kontodetails konnten nicht geladen werden.';
    }
  }

  async function updateRegistrations() {
    if (!registrationsList) return;
    try {
      const data = await get('/data/registrations');
      if (!data || stopped) return;
      const regs = data.registrations ?? [];
      registrationsList.replaceChildren();
      if (regCount) regCount.textContent = `${regs.length} OFFEN`;
      if (registrationsEmpty) registrationsEmpty.hidden = regs.length > 0;
      for (const r of regs) {
        const row = registrationsList.insertRow();
        row.insertCell().textContent = r.display_name;
        row.insertCell().textContent = r.email;
        row.insertCell().textContent = new Date(r.sent_at).toLocaleString('de-DE');
        row.insertCell().textContent = new Date(r.expires_at).toLocaleString('de-DE');
        const cell = row.insertCell();
        cell.className = 'row-actions';
        if (data.writable) {
          const actBtn = document.createElement('button');
          actBtn.type = 'button';
          actBtn.textContent = 'Aktivieren';
          actBtn.addEventListener('click', async () => {
            if (!confirm(`Registrierung ${r.email} direkt aktivieren?`)) return;
            try {
              const resp = await post('/data/registrations/activate', { emailNormalized: r.email_normalized });
              const resJson = await resp.json();
              if (!resp.ok) throw new Error(resJson.error || 'failed');
              if (regResult) regResult.textContent = `Aktiviert: ${resJson.email} · Temp-Passwort: ${resJson.temporaryPassword}`;
              await Promise.all([updateRegistrations(), updateUsers()]);
            } catch {
              if (regResult) regResult.textContent = 'Aktivierung fehlgeschlagen.';
            }
          });
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn-danger';
          delBtn.textContent = 'Verwerfen';
          delBtn.addEventListener('click', async () => {
            if (!confirm(`Offene Registrierung ${r.email} verwerfen?`)) return;
            try {
              const resp = await post('/data/registrations/delete', { emailNormalized: r.email_normalized });
              if (!resp.ok) throw new Error('failed');
              if (regResult) regResult.textContent = `Registrierung ${r.email} verworfen.`;
              await updateRegistrations();
            } catch {
              if (regResult) regResult.textContent = 'Verwerfen fehlgeschlagen.';
            }
          });
          cell.append(actBtn, delBtn);
        } else {
          cell.textContent = 'Read-Only';
        }
      }
    } catch { /* keep non-blocking */ }
  }

  async function updateStagingInvites() {
    if (!invitesPanel || !invitesList) return;
    if (currentRole !== 'owner') return;
    try {
      const data = await get('/data/staging-invites');
      if (!data || stopped) return;
      if (inviteMailBadge) {
        inviteMailBadge.textContent = data.mailConfigured ? 'RESEND AKTIV' : 'RESEND N/E';
      }
      if (inviteMailSend) {
        inviteMailSend.disabled = !data.mailConfigured || !data.writable;
      }
      const items = data.invites ?? [];
      const onlineCount = items.filter((inv) => inv.online).length;
      if (invitesOnlineBadge) invitesOnlineBadge.textContent = `${onlineCount} ONLINE`;
      invitesList.replaceChildren();
      if (invitesEmpty) invitesEmpty.hidden = items.length > 0;
      for (const inv of items) {
        const row = invitesList.insertRow();
        row.insertCell().textContent = inv.redeemed_ip ?? 'Noch offen';

        const stateCell = row.insertCell();
        const badge = document.createElement('span');
        if (inv.revoked_at) {
          badge.className = 'pill pill-magenta';
          badge.textContent = 'WIDERRUFEN';
        } else if (inv.online) {
          badge.className = 'pill pill-cyan';
          badge.textContent = 'ONLINE';
        } else if (inv.redeemed_at) {
          badge.className = 'pill pill-cobalt';
          badge.textContent = 'OFFLINE';
        } else if (new Date(inv.expires_at).getTime() <= Date.now()) {
          badge.className = 'pill pill-cobalt';
          badge.textContent = 'ABGELAUFEN';
        } else {
          badge.className = 'pill pill-cyan';
          badge.textContent = 'OFFEN';
        }
        stateCell.append(badge);

        row.insertCell().textContent = inv.note ? `${inv.note} (${inv.invite_id.slice(0, 8)})` : inv.invite_id.slice(0, 12);

        const insightsParts = [];
        if (inv.last_seen_at) insightsParts.push(`Aktiv: ${new Date(inv.last_seen_at).toLocaleString('de-DE')}`);
        else if (inv.redeemed_at) insightsParts.push(`Beitritt: ${new Date(inv.redeemed_at).toLocaleString('de-DE')}`);
        else insightsParts.push(`Erstellt: ${new Date(inv.created_at).toLocaleString('de-DE')}`);
        if (inv.user_agent) insightsParts.push(inv.user_agent.slice(0, 48));
        if (inv.email_sent_to) insightsParts.push(`Mail: ${inv.email_sent_to}`);
        row.insertCell().textContent = insightsParts.join(' · ');

        const actionCell = row.insertCell();
        actionCell.className = 'row-actions';
        if (inv.revoked_at) {
          actionCell.textContent = `Gesperrt (${new Date(inv.revoked_at).toLocaleTimeString('de-DE')})`;
        } else if (!data.writable) {
          actionCell.textContent = 'Read-Only';
        } else {
          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'btn-danger';
          removeBtn.textContent = 'Entfernen';

          const confirmWrap = document.createElement('span');
          confirmWrap.className = 'row-actions';
          confirmWrap.hidden = true;

          const yesBtn = document.createElement('button');
          yesBtn.type = 'button';
          yesBtn.className = 'btn-danger';
          yesBtn.textContent = 'Ja, entfernen';

          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.textContent = 'Abbrechen';

          removeBtn.addEventListener('click', () => {
            removeBtn.hidden = true;
            confirmWrap.hidden = false;
          });
          cancelBtn.addEventListener('click', () => {
            confirmWrap.hidden = true;
            removeBtn.hidden = false;
          });
          yesBtn.addEventListener('click', async () => {
            yesBtn.disabled = true;
            try {
              const resp = await post('/data/staging-invites/revoke', { inviteId: inv.invite_id, confirm: true });
              const resJson = await resp.json();
              if (!resp.ok) throw new Error(resJson.error || 'revoke_failed');
              if (inviteStatus) {
                inviteStatus.textContent = `Freigabe ${inv.redeemed_ip ?? inv.invite_id.slice(0, 8)} entfernt und blockiert.`;
              }
              await updateStagingInvites();
            } catch {
              yesBtn.disabled = false;
              if (inviteStatus) inviteStatus.textContent = 'Entfernen fehlgeschlagen.';
            }
          });
          confirmWrap.append(yesBtn, cancelBtn);
          actionCell.append(removeBtn, confirmWrap);
        }
      }
    } catch { /* keep non-blocking */ }
  }

  async function updateUsers() {
    if (!users || !usersState || !previous || !next) return;
    const sequence = ++searchSequence;
    previous.disabled = next.disabled = true;
    users.replaceChildren();
    usersState.textContent = 'Wird abgerufen …';
    try {
      const data = await get('/data/users?' + new URLSearchParams({ search: query, page: String(page) }));
      if (!data || stopped || sequence !== searchSequence) return;
      if (actionHeading) actionHeading.hidden = false;
      for (const user of data.users) {
        const row = users.insertRow();
        const emailText = user.email ? `${user.email}${user.emailConfirmed ? '' : ' (offen)'}` : '—';
        for (const value of [user.name, emailText, user.owner ? 'Owner' : user.role,
          user.banned ? 'Gesperrt' : user.muted ? 'Stummgeschaltet' : 'Freigegeben']) {
          row.insertCell().textContent = value;
        }
        if (data.writable) addActions(row, user);
        else {
          const cell = row.insertCell();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = 'Inspektor';
          btn.addEventListener('click', () => { void loadAccountDetail(user.id); });
          cell.append(btn);
        }
      }
      usersState.textContent = data.users.length ? 'Seite ' + (page + 1) : 'Keine Konten gefunden.';
      previous.disabled = page === 0;
      next.disabled = !data.more;
    } catch {
      if (sequence !== searchSequence) return;
      usersState.textContent = 'Konten konnten nicht geladen werden.';
      previous.disabled = page === 0;
    }
  }

  search?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try { query = String(new FormData(search).get('search') ?? ''); page = 0; await updateUsers(); }
    catch { if (usersState) usersState.textContent = 'Suche nicht verfügbar.'; }
  });
  for (const [button, step] of [[previous, -1], [next, 1]]) {
    button?.addEventListener('click', async () => {
      if (button.disabled) return;
      try { page += step; await updateUsers(); }
      catch { if (usersState) usersState.textContent = 'Seite nicht verfügbar.'; }
    });
  }
  el('logout')?.addEventListener('click', async () => {
    try { if ((await post('/auth/logout', {})).ok) return location.reload(); }
    catch {}
    if (notice) notice.textContent = 'Abmelden derzeit nicht möglich.';
  });
  const refresh = el('refresh');
  const interval = el('interval');
  const nav = el('navigation');
  const mobile = matchMedia('(width < 768px)');
  function syncNav() { nav.open = !mobile.matches; }
  syncNav();
  mobile.addEventListener('change', syncNav);
  nav.addEventListener('click', (event) => {
    try {
      const link = event.target instanceof Element ? event.target.closest('a[data-view]') : null;
      if (link) {
        event.preventDefault();
        const targetView = link.getAttribute('data-view') || 'overview';
        setView(targetView);
        history.replaceState(null, '', '#' + targetView);
        if (mobile.matches) nav.open = false;
      }
    } catch { /* Leave navigation available. */ }
  });

  async function checkSession() {
    try {
      const session = await get('/data/session');
      if (!session) return;
      if (currentRole && currentRole !== session.role) {
        stopped = true;
        clearTimeout(timer);
        el('workspace').hidden = true;
        location.reload();
        return;
      }
      const initial = !currentRole;
      currentRole = session.role;
      canOperate = Boolean(session.canViewOperations);
      setText('environment', 'ENV: ' + session.environment);
      setText('revision', session.revision ? session.revision.slice(0, 12) : 'Nicht erhoben');
      setText('adapter', 'ADAPTER :2568 Erreichbar');
      setText('access-mode', session.role + ' · ' + (session.writable ? 'Write-Mode' : 'Read-Only'));
      setText('role-pill', session.role.toUpperCase() + (session.role === 'owner' ? ' · is_owner=true' : ''));
      document.querySelectorAll('[data-operations]').forEach(node => { node.hidden = !canOperate; });
      document.querySelectorAll('[data-owner]').forEach(node => { node.hidden = session.role !== 'owner'; });
      el('database-panel').hidden = session.role !== 'owner';
      el('workspace').hidden = false;
      if (initial) {
        const hashView = location.hash.replace('#', '');
        setView(hashView || 'overview');
        if (canOperate) {
          void updateUsers();
          void updateRegistrations();
          if (currentRole === 'owner') void updateStagingInvites();
        }
      } else {
        setView(activeView);
      }
      return session;
    } catch {
      el('workspace').hidden = true;
      setText('adapter', 'ADAPTER :2568 Nicht erreichbar');
    }
  }

  async function updateOverview() {
    const ids = ['rooms', 'players', 'server-status', 'database-status'];
    try {
      const data = await get('/data/overview');
      if (!data) return;
      const count = value => data.roomProbeFailed ? 'Nicht erreichbar' : value ?? 'Nicht erhoben';
      setText('rooms', String(count(data.rooms)));
      setText('players', String(count(data.players)));
      setText('overview-mp-rooms', typeof data.multiplayerRooms === 'number'
        ? String(data.multiplayerRooms)
        : (data.roomProbeFailed ? 'Nicht erreichbar' : 'Nicht erhoben'));
      setText('overview-singleplayer', typeof data.singleplayer === 'number' ? String(data.singleplayer) : 'Nicht erhoben');
      setRing('ring-rooms', typeof data.rooms === 'number' ? Math.min(1, 0.25 + data.rooms * 0.15) : 0.2);
      setRing('ring-players', typeof data.players === 'number' ? Math.min(1, 0.25 + data.players * 0.05) : 0.2);
      setText('server-status', data.serverAvailable ? 'Erreichbar' : 'Nicht erhoben');
      setText('database-status', data.databaseAvailable === true ? 'Erreichbar'
        : data.databaseAvailable === false ? 'Nicht erreichbar' : 'Nicht erhoben');
      setRing('ring-db', data.databaseAvailable === true ? 0.85 : 0.2);
      setText('alerts-status', data.alerts === null || data.alerts === undefined ? 'Nicht erhoben' : String(data.alerts));
    } catch {
      for (const id of ids) setText(id, 'Nicht erreichbar');
    }
  }

  async function refreshNow() {
    if (revisionPending || stopped) return;
    revisionPending = true;
    clearTimeout(timer);
    try {
      const session = await checkSession();
      if (session) {
        await Promise.all([
          updateOverview(),
          session.canViewOperations && updateMetrics(),
          session.canViewOperations && activeView === 'accounts' && typeof updateRegistrations === 'function' && updateRegistrations(),
          session.role === 'owner' && activeView === 'staging-access' && updateStagingInvites(),
        ]);
      }
    } finally {
      revisionPending = false;
      if (!stopped && Number(interval.value)) timer = setTimeout(refreshNow, Number(interval.value));
    }
  }
  inspectorClose?.addEventListener('click', closeInspector);
  inspectorEditForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedAccountId) return;
    try {
      const payload = {
        action: 'update_profile',
        displayName: editDisplayName?.value ?? '',
        email: editEmail?.value ?? '',
        confirmEmail: Boolean(editConfirmEmail?.checked),
        coins: Number(editCoins?.value ?? 0),
      };
      const resp = await post('/data/users/' + encodeURIComponent(selectedAccountId) + '/action', payload);
      if (!resp.ok) throw new Error('save_failed');
      if (inspectorStatus) inspectorStatus.textContent = 'Änderungen gespeichert.';
      await Promise.all([loadAccountDetail(selectedAccountId), updateUsers()]);
    } catch {
      if (inspectorStatus) inspectorStatus.textContent = 'Speichern fehlgeschlagen.';
    }
  });
  deleteArmBtn?.addEventListener('click', () => {
    if (deleteConfirmWrap) deleteConfirmWrap.hidden = false;
    if (deleteConfirmInput) { deleteConfirmInput.value = ''; deleteConfirmInput.focus(); }
  });
  deleteCancelBtn?.addEventListener('click', () => {
    if (deleteConfirmWrap) deleteConfirmWrap.hidden = true;
    if (deleteConfirmInput) deleteConfirmInput.value = '';
  });
  deleteConfirmBtn?.addEventListener('click', async () => {
    if (!selectedAccountId) return;
    const confirmName = deleteConfirmInput?.value.trim() ?? '';
    if (!confirmName || confirmName !== selectedAccountName) {
      if (inspectorStatus) inspectorStatus.textContent = 'Zweitbestätigung stimmt nicht mit Anzeigenamen überein.';
      return;
    }
    try {
      const resp = await post('/data/users/' + encodeURIComponent(selectedAccountId) + '/action', {
        action: 'delete_account',
        confirmName,
      });
      if (!resp.ok) throw new Error('delete_failed');
      closeInspector();
      if (notice) notice.textContent = `Konto ${confirmName} gelöscht.`;
      await updateUsers();
    } catch {
      if (inspectorStatus) inspectorStatus.textContent = 'Konto konnte nicht gelöscht werden.';
    }
  });
  inviteForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const resp = await post('/data/staging-invites', { note: inviteNote?.value ?? '' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'invite_failed');
      if (inviteOutput) inviteOutput.hidden = false;
      if (inviteUrl) inviteUrl.value = data.url;
      if (inviteStatus) inviteStatus.textContent = `Magic-Link erstellt (gültig bis ${new Date(data.expiresAt).toLocaleTimeString('de-DE')}).`;
      if (inviteNote) inviteNote.value = '';
      await updateStagingInvites();
    } catch {
      if (inviteStatus) inviteStatus.textContent = 'Magic-Link konnte nicht erstellt werden.';
    }
  });
  inviteCopy?.addEventListener('click', async () => {
    if (!inviteUrl?.value) return;
    try {
      await navigator.clipboard.writeText(inviteUrl.value);
      if (inviteStatus) inviteStatus.textContent = 'Magic-Link in Zwischenablage kopiert.';
    } catch {
      inviteUrl.select();
    }
  });
  inviteMailForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = inviteMailEmail?.value.trim() ?? '';
    if (!email) return;
    try {
      const resp = await post('/data/staging-invites/send-mail', {
        email,
        note: inviteMailNote?.value ?? '',
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'mail_failed');
      if (inviteOutput) inviteOutput.hidden = false;
      if (inviteUrl) inviteUrl.value = data.url;
      if (inviteStatus) {
        inviteStatus.textContent = `Magic-Link per Resend an ${data.emailSentTo} gesendet (gültig bis ${new Date(data.expiresAt).toLocaleTimeString('de-DE')}).`;
      }
      if (inviteMailEmail) inviteMailEmail.value = '';
      if (inviteMailNote) inviteMailNote.value = '';
      await updateStagingInvites();
    } catch {
      if (inviteStatus) inviteStatus.textContent = 'E-Mail-Versand fehlgeschlagen (Resend-Konfiguration prüfen).';
    }
  });

  refresh.addEventListener('click', () => { void refreshNow(); });
  interval.addEventListener('change', () => {
    clearTimeout(timer);
    if (Number(interval.value)) void refreshNow();
  });
  setInterval(() => { if (!stopped && !revisionPending) void checkSession(); }, 5000);
  void refreshNow();
}
