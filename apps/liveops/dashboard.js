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
  const metrics = ['uptime', 'memory', 'cpu', 'event-loop-lag', 'host-disk', 'ws-connections', 'http-rates'].map(el);
  const metricMetas = ['node-version', 'memory-detail', 'cpu-detail', 'event-loop-detail', 'host-disk-path', 'host-ram', 'container-status', 'ws-events', 'http-429'];
  const roomTicks = el('room-ticks');
  const roomsTickState = el('rooms-tick-state');
  const formatMiB = (bytes) => Math.round(bytes / 1048576) + ' MiB';
  const formatPct = (value) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  const formatMs = (value) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ms';
  const users = el('users');
  const usersState = el('users-state');
  const previous = el('previous');
  const next = el('next');
  const search = el('search');
  const actionHeading = el('action-heading');
  let searchSequence = 0;
  let pendingAction = false;
  let page = 0;
  let query = '';
  let timer;
  let currentRole;
  let revisionPending = false;
  let stopped = false;

  async function get(path) {
    if (stopped) return;
    const response = await fetch(path);
    if (response.status === 401 || response.status === 403) {
      stopped = true;
      clearTimeout(timer);
      el('workspace').hidden = true;
      users?.replaceChildren();
      for (const cell of metrics) if (cell) cell.textContent = '—';
      for (const id of metricMetas) if (el(id)) el(id).textContent = '—';
      roomTicks?.replaceChildren();
      location.reload();
      return;
    }
    if (!response.ok) throw new Error('unavailable');
    return response.json();
  }

  async function updateMetrics() {
    try {
      const data = await get('/data/metrics');
      if (!data || stopped) return;
      el('sample-time').textContent = 'Letzte Messung · ' + new Date(data.sampledAt).toLocaleTimeString('de-DE');
      const proc = data.process ?? {};
      el('uptime').textContent = Math.floor((proc.uptimeSeconds ?? data.uptimeSeconds) / 60) + ' min';
      el('node-version').textContent = proc.nodeVersion ? 'Node ' + proc.nodeVersion : 'Nicht erhoben';
      el('memory').textContent = formatMiB(proc.rssBytes ?? data.rssBytes);
      el('memory-detail').textContent = typeof proc.heapUsedBytes === 'number' && typeof proc.heapTotalBytes === 'number'
        ? `Heap ${formatMiB(proc.heapUsedBytes)} / ${formatMiB(proc.heapTotalBytes)} · Ext ${formatMiB(proc.externalBytes ?? 0)}`
        : 'Nicht erhoben';
      el('cpu').textContent = data.cpuPercent === null ? 'Nicht erhoben' : formatPct(data.cpuPercent);
      el('cpu-detail').textContent = proc.cpuUserPercent !== null && proc.cpuSystemPercent !== null
        ? `User ${formatPct(proc.cpuUserPercent)} · Sys ${formatPct(proc.cpuSystemPercent)}`
        : 'Nicht erhoben';
      const lag = proc.eventLoopLagMs;
      el('event-loop-lag').textContent = lag ? formatMs(lag.mean) : 'Nicht erhoben';
      el('event-loop-detail').textContent = lag ? `p95 ${formatMs(lag.p95)} · Max ${formatMs(lag.max)}` : 'Nicht erhoben';

      const disk = data.host?.disk;
      if (!disk) {
        el('host-disk').textContent = 'Nicht erhoben';
        el('host-disk-path').textContent = 'Kein PGlite-Pfad konfiguriert';
      } else if (disk.status === 'unreachable') {
        el('host-disk').textContent = 'Nicht erreichbar';
        el('host-disk-path').textContent = disk.path;
      } else {
        el('host-disk').textContent = disk.usedPercent !== null ? formatPct(disk.usedPercent) : 'Nicht erhoben';
        el('host-disk-path').textContent = `${disk.path} · Frei ${Math.round((disk.freeBytes ?? 0) / 1048576)} MiB`;
      }
      el('host-ram').textContent = data.host?.ramBytes === null || data.host?.ramBytes === undefined
        ? 'Nicht erhoben' : formatMiB(data.host.ramBytes);
      const containers = data.host?.containers ?? {};
      const containerEntries = Object.entries(containers).map(([name, state]) => `${name}: ${state ?? 'Nicht erhoben'}`);
      el('container-status').textContent = containerEntries.length ? containerEntries.join(' · ') : 'Nicht erhoben';

      const ws = data.network?.ws;
      el('ws-connections').textContent = ws ? String(ws.openConnections) + ' offen' : 'Nicht erhoben';
      el('ws-events').textContent = ws ? `Disconnects ${ws.disconnects} · Reconnects ${ws.reconnects}` : 'Nicht erhoben';
      const http = data.network?.http;
      if (!http) {
        el('http-rates').textContent = 'Nicht erhoben';
        el('http-429').textContent = 'Nicht erhoben';
      } else {
        el('http-rates').textContent = http.totalRequests > 0
          ? `${formatPct(http.rate4xxPercent ?? 0)} / ${formatPct(http.rate5xxPercent ?? 0)}`
          : '0 Anfragen';
        el('http-429').textContent = `4xx: ${http.status4xx} · 5xx: ${http.status5xx} · 429: ${http.status429}`;
      }

      if (roomTicks && roomsTickState) {
        roomTicks.replaceChildren();
        const rooms = Array.isArray(data.rooms) ? data.rooms : [];
        if (rooms.length === 0) {
          roomsTickState.textContent = 'Keine aktiven Räume.';
        } else {
          roomsTickState.textContent = `${rooms.length} aktive Räume · Sollwert ${data.targetTickHz ?? 20} Hz`;
          for (const room of rooms) {
            const row = roomTicks.insertRow();
            const soll = room.targetHz ? `${room.targetHz} Hz` : 'Ereignisgesteuert';
            const ist = room.tickRateHz !== null
              ? room.tickRateHz.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Hz'
              : 'Nicht erhoben';
            const drift = room.driftMs
              ? `${formatMs(room.driftMs.min)} / ${formatMs(room.driftMs.avg)} / ${formatMs(room.driftMs.max)} / ${formatMs(room.driftMs.p95)}`
              : 'Nicht erhoben';
            for (const value of [`${room.roomName} (${room.roomId})`, String(room.clients), soll, ist, drift]) {
              row.insertCell().textContent = value;
            }
          }
        }
      }
    } catch {
      for (const cell of metrics) if (cell) cell.textContent = 'Nicht erreichbar';
      for (const id of metricMetas) if (el(id)) el(id).textContent = 'Nicht erreichbar';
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
  nav.addEventListener('click', event => {
    try { if (mobile.matches && event.target instanceof Element && event.target.closest('a')) nav.open = false; }
    catch { /* Leave the navigation available. */ }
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
      el('environment').textContent = session.environment;
      el('revision').textContent = session.revision ? session.revision.slice(0, 12) : 'Revision nicht erhoben';
      el('adapter').textContent = 'Adapter erreichbar';
      el('access-mode').textContent = session.role + ' · ' + (session.writable ? 'Write-Mode' : 'Read-Only');
      document.querySelectorAll('[data-operations]').forEach(node => { node.hidden = !session.canViewOperations; });
      el('database-panel').hidden = session.role !== 'owner';
      el('workspace').hidden = false;
      if (initial && session.canViewOperations) void updateUsers();
      return session;
    } catch {
      el('workspace').hidden = true;
      el('adapter').textContent = 'Adapter nicht erreichbar';
    }
  }

  async function updateOverview() {
    const ids = ['rooms', 'players', 'server-status', 'database-status'];
    try {
      const data = await get('/data/overview');
      if (!data) return;
      const count = value => data.roomProbeFailed ? 'Nicht erreichbar' : value ?? 'Nicht erhoben';
      el('rooms').textContent = count(data.rooms);
      el('players').textContent = count(data.players);
      el('server-status').textContent = data.serverAvailable ? 'Erreichbar' : 'Nicht erhoben';
      el('database-status').textContent = data.databaseAvailable === true ? 'Erreichbar'
        : data.databaseAvailable === false ? 'Nicht erreichbar' : 'Nicht erhoben';
    } catch {
      for (const id of ids) el(id).textContent = 'Nicht erreichbar';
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
