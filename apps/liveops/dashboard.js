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
  const viewTitles = {
    overview: 'COMMAND CENTER · ÜBERSICHT',
    'server-health': 'SERVER-HEALTH MODUL (SRV1–SRV4)',
    accounts: 'USER-MANAGEMENT (UM1–UM5)',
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
    const allowed = viewName === 'overview' || (canOperate && (viewName === 'server-health' || viewName === 'accounts'));
    activeView = allowed ? viewName : 'overview';
    setText('view-title', viewTitles[activeView] || viewTitles.overview);
    document.querySelectorAll('.view-pane').forEach((pane) => {
      if (pane.id === 'view-' + activeView) pane.removeAttribute('hidden-view');
      else pane.setAttribute('hidden-view', '');
    });
    document.querySelectorAll('.sidebar nav a[data-view]').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-view') === activeView);
    });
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
      setText('gauge-srv-drift', maxP95 !== null ? `Drift p95: ${formatMs(maxP95)}` : '0 aktive Tick-Räume');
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
    } catch {
      for (const id of metricIds) setText(id, 'Nicht erreichbar');
      if (roomsTickState) roomsTickState.textContent = 'Nicht erreichbar';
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
    row.insertCell().append(control);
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
      if (actionHeading) actionHeading.hidden = !data.writable;
      for (const user of data.users) {
        const row = users.insertRow();
        for (const value of [user.name, user.owner ? 'Owner' : user.role,
          user.banned ? 'Gesperrt' : user.muted ? 'Stummgeschaltet' : 'Freigegeben']) {
          row.insertCell().textContent = value;
        }
        if (data.writable) addActions(row, user);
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
      el('database-panel').hidden = session.role !== 'owner';
      el('workspace').hidden = false;
      if (initial) {
        const hashView = location.hash.replace('#', '');
        setView(hashView || 'overview');
        if (canOperate) void updateUsers();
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
        await Promise.all([updateOverview(), session.canViewOperations && updateMetrics()]);
      }
    } finally {
      revisionPending = false;
      if (!stopped && Number(interval.value)) timer = setTimeout(refreshNow, Number(interval.value));
    }
  }
  refresh.addEventListener('click', () => { void refreshNow(); });
  interval.addEventListener('change', () => {
    clearTimeout(timer);
    if (Number(interval.value)) void refreshNow();
  });
  setInterval(() => { if (!stopped && !revisionPending) void checkSession(); }, 5000);
  void refreshNow();
}
