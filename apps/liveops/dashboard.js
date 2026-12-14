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
  const metrics = ['uptime', 'memory', 'cpu'].map(el);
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
  let stopped = false;

  async function get(path) {
    if (stopped) return;
    const response = await fetch(path);
    if (response.status === 401 || response.status === 403) {
      stopped = true;
      clearTimeout(timer);
      users?.replaceChildren();
      for (const cell of metrics) if (cell) cell.textContent = '—';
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
      const values = [Math.floor(data.uptimeSeconds / 60) + ' min', Math.round(data.rssBytes / 1048576) + ' MiB',
        data.cpuPercent === null ? 'Nicht erhoben' : data.cpuPercent.toLocaleString('de-DE', {maximumFractionDigits: 1}) + ' %'];
      metrics.forEach((cell, index) => { if (cell) cell.textContent = values[index]; });
    } catch {
      for (const cell of metrics) if (cell) cell.textContent = 'Nicht verfügbar';
    } finally {
      if (!stopped) timer = setTimeout(updateMetrics, 10000);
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
  void updateMetrics();
  void updateUsers();
}
