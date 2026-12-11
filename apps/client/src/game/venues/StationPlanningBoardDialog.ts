import { VenueDialog, text } from './VenueDialog';
import { FOOT_KEYS } from '../input/FootControls';
import { LocalAccountStore } from '../economy/LocalAccountStore';
import { EditorAccessController } from '../../app/EditorAccessController';
import type { EditorApplication, EditorRole } from '@rdo-rpg/shared';

export interface StationPlanningBoardOptions {
  onChanged?: () => void;
  fetchFn?: typeof fetch;
}

export class StationPlanningBoardDialog {
  private dialog?: VenueDialog;
  private currentTab: 'apply' | 'admin' = 'apply';
  private fetchFn: typeof fetch;

  public static readonly POI_POSITION = { x: -175.5, y: 112.95, z: -635.0 };
  public static readonly INTERACTION_RADIUS = 2.2;

  constructor(private options: StationPlanningBoardOptions = {}) {
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  public static isWithinProximity(
    playerPos: { x: number; y: number; z: number },
    boardPos = StationPlanningBoardDialog.POI_POSITION,
    radius = StationPlanningBoardDialog.INTERACTION_RADIUS
  ): boolean {
    if (!playerPos || typeof playerPos.x !== 'number' || typeof playerPos.z !== 'number') return false;
    const dx = playerPos.x - boardPos.x;
    const dz = playerPos.z - boardPos.z;
    return Math.hypot(dx, dz) <= radius;
  }

  public open(parent: HTMLElement, initialTab: 'apply' | 'admin' = 'apply'): VenueDialog {
    this.currentTab = initialTab;
    const dialog = new VenueDialog(parent, '🏛️ Valentine Stadtplanungstafel · Bahnhof');
    this.dialog = dialog;
    dialog.panel.dataset.venue = 'station_planning_board';

    const editorAccess = EditorAccessController.getShared();
    const isAdmin = ['application_admin', 'server_admin', 'owner'].includes(editorAccess.highestRole);

    const render = () => {
      dialog.content.replaceChildren();

      // Top Tabs
      const tabRow = document.createElement('div');
      tabRow.className = 'rdo-venue__bar-tabs station-board-tabs';
      dialog.content.append(tabRow);

      const applyTabBtn = document.createElement('button');
      applyTabBtn.type = 'button';
      applyTabBtn.className = `rdo-venue__bar-tab ${this.currentTab === 'apply' ? 'active' : ''}`;
      applyTabBtn.innerHTML = '📜 Baumeister-Warteliste';
      applyTabBtn.dataset.tab = 'apply';
      applyTabBtn.addEventListener('click', () => {
        try {
          this.currentTab = 'apply';
          render();
        } catch (err) {
          console.error('[StationPlanningBoard] Tab switch error:', err);
        }
      });
      tabRow.append(applyTabBtn);

      if (isAdmin) {
        const adminTabBtn = document.createElement('button');
        adminTabBtn.type = 'button';
        adminTabBtn.className = `rdo-venue__bar-tab ${this.currentTab === 'admin' ? 'active' : ''}`;
        adminTabBtn.innerHTML = '⚖️ Bauamt-Verwaltung (Admin)';
        adminTabBtn.dataset.tab = 'admin';
        adminTabBtn.addEventListener('click', () => {
          try {
            this.currentTab = 'admin';
            render();
          } catch (err) {
            console.error('[StationPlanningBoard] Tab switch error:', err);
          }
        });
        tabRow.append(adminTabBtn);
      }

      // Tab Content
      const contentBox = document.createElement('div');
      contentBox.className = 'station-board-content';
      dialog.content.append(contentBox);

      if (this.currentTab === 'apply') {
        this.renderApplyTab(contentBox, dialog);
      } else if (isAdmin) {
        this.renderAdminTab(contentBox, dialog);
      }
    };

    render();
    return dialog;
  }

  private renderApplyTab(container: HTMLElement, dialog: VenueDialog) {
    const profile = LocalAccountStore.getProfile();
    const isLoggedIn = profile && profile.id && profile.id !== 'guest-unauthenticated';

    const box = document.createElement('div');
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '14px';
    container.append(box);

    const desc = document.createElement('p');
    desc.style.fontSize = '13px';
    desc.style.color = '#c5b8a5';
    desc.style.lineHeight = '1.5';
    desc.style.margin = '0';
    desc.textContent =
      'Trage dich in die offizielle Planungsliste von Valentine ein, um eine Baugenehmigung als Dekorateur oder Baumeister für Gebäude und Innenräume zu beantragen.';
    box.append(desc);

    if (!isLoggedIn) {
      const loginNotice = document.createElement('div');
      loginNotice.style.background = 'rgba(212, 175, 55, 0.08)';
      loginNotice.style.border = '1px solid rgba(212, 175, 55, 0.3)';
      loginNotice.style.borderRadius = '6px';
      loginNotice.style.padding = '14px 18px';
      loginNotice.innerHTML = `
        <div style="font-weight:700; color:#ebdcb9; margin-bottom:6px;">Anmeldung erforderlich</div>
        <div style="font-size:12.5px; color:#d1c7b7;">Für den Eintrag in die Stadtplanungstafel benötigst du einen registrierten Outlaw-Account.</div>
      `;
      box.append(loginNotice);

      const loginBtn = dialog.button('Jetzt Anmelden', () => {
        try {
          const authBtn = document.querySelector<HTMLElement>('[data-action="auth"]');
          if (authBtn) authBtn.click();
          else alert('Bitte melde dich über das Hauptmenü an.');
        } catch (err) {
          console.error('[StationPlanningBoard] Login button error:', err);
        }
      }, box);
      loginBtn.className = 'rdo-venue__order-btn';
      return;
    }

    // Application Form
    const form = document.createElement('form');
    form.className = 'station-board-form';
    form.style.display = 'flex';
    form.style.flexDirection = 'column';
    form.style.gap = '12px';
    box.append(form);

    // 1. Role Select
    const roleRow = document.createElement('div');
    roleRow.innerHTML = `
      <label style="display:block; font-size:12px; font-weight:700; color:#ebdcb9; margin-bottom:4px;">
        Gewünschte Rolle:
      </label>
      <select name="requestedRole" class="station-board-select" style="width:100%; padding:8px 10px; background:#1e1a16; border:1px solid rgba(212,175,55,0.4); color:#ebdcb9; border-radius:4px;">
        <option value="decorator">Dekorateur (Inneneinrichtung & Möbel)</option>
        <option value="modeler">Baumeister (Architektur & 3D-Geometrie)</option>
      </select>
    `;
    form.append(roleRow);

    // 2. Target Select
    const targetRow = document.createElement('div');
    targetRow.innerHTML = `
      <label style="display:block; font-size:12px; font-weight:700; color:#ebdcb9; margin-bottom:4px;">
        Zielgebiet / Gebäude:
      </label>
      <select name="targetId" class="station-board-select" style="width:100%; padding:8px 10px; background:#1e1a16; border:1px solid rgba(212,175,55,0.4); color:#ebdcb9; border-radius:4px;">
        <option value="valentine:hotel:upper">Saints Hotel - Obergeschoss (Gästezimmer & Flure)</option>
        <option value="valentine:saloon:ground">Smithfield’s Saloon - Erdgeschoss (Gastraum)</option>
        <option value="valentine:bank:ground">Valentine Bank - Schalterraum & Tresor</option>
      </select>
    `;
    form.append(targetRow);

    // 3. Motivation Textarea
    const motivationRow = document.createElement('div');
    const textarea = document.createElement('textarea');
    textarea.name = 'motivation';
    textarea.rows = 4;
    textarea.placeholder = 'Beschreibe kurz deine Erfahrung und was du in Valentine gestalten möchtest...';
    textarea.style.width = '100%';
    textarea.style.padding = '8px 10px';
    textarea.style.background = '#1e1a16';
    textarea.style.border = '1px solid rgba(212,175,55,0.4)';
    textarea.style.color = '#ebdcb9';
    textarea.style.borderRadius = '4px';
    textarea.style.resize = 'vertical';
    textarea.style.boxSizing = 'border-box';

    const charCounter = document.createElement('div');
    charCounter.style.fontSize = '11px';
    charCounter.style.color = '#a09485';
    charCounter.style.marginTop = '4px';
    charCounter.textContent = 'Mindestens 10 Zeichen · 0 Zeichen eingegeben';

    textarea.addEventListener('input', () => {
      try {
        const len = textarea.value.trim().length;
        charCounter.textContent = `Mindestens 10 Zeichen · ${len} Zeichen eingegeben`;
        if (len >= 10) {
          charCounter.style.color = '#8bc34a';
        } else {
          charCounter.style.color = '#a09485';
        }
      } catch (err) {
        console.error('[StationPlanningBoard] Textarea input error:', err);
      }
    });

    motivationRow.innerHTML = `
      <label style="display:block; font-size:12px; font-weight:700; color:#ebdcb9; margin-bottom:4px;">
        Motivation (Pflichtfeld):
      </label>
    `;
    motivationRow.append(textarea, charCounter);
    form.append(motivationRow);

    // 4. Portfolio URLs
    const portfolioRow = document.createElement('div');
    portfolioRow.innerHTML = `
      <label style="display:block; font-size:12px; font-weight:700; color:#ebdcb9; margin-bottom:4px;">
        Portfolio-Link (optional):
      </label>
      <input type="url" name="portfolioUrl" placeholder="https://..." style="width:100%; padding:8px 10px; background:#1e1a16; border:1px solid rgba(212,175,55,0.4); color:#ebdcb9; border-radius:4px; box-sizing:border-box;" />
    `;
    form.append(portfolioRow);

    // Submit Button: Exact text "JOY IN WAITLIST"
    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.dataset.action = 'joy-in-waitlist';
    submitBtn.className = 'station-board-joy-btn rdo-venue__order-btn';
    submitBtn.innerHTML = '★ JOY IN WAITLIST ★';
    submitBtn.style.fontFamily = "'Cinzel', serif";
    submitBtn.style.fontWeight = '700';
    submitBtn.style.fontSize = '14px';
    submitBtn.style.padding = '10px 16px';
    submitBtn.style.marginTop = '8px';

    submitBtn.addEventListener('click', async () => {
      try {
        const role = (form.querySelector('[name="requestedRole"]') as HTMLSelectElement)?.value ?? 'decorator';
        const targetId = (form.querySelector('[name="requestedTarget"]') as HTMLSelectElement)?.value ?? 'valentine:hotel:upper';
        const motivation = textarea.value.trim();
        const portfolioUrl = (form.querySelector('[name="portfolioUrl"]') as HTMLInputElement)?.value.trim();

        if (motivation.length < 10) {
          dialog.status.textContent = 'Bitte gib eine Motivation mit mindestens 10 Zeichen ein.';
          textarea.focus();
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Wird eingetragen...';

        const portfolioUrls = portfolioUrl ? [portfolioUrl] : [];
        const res = await this.fetchFn('/api/editor/applications', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-RDO-Request': '1',
            Origin: window.location.origin,
          },
          body: JSON.stringify({
            requestedRole: role,
            targetId,
            motivation,
            portfolioUrls,
          }),
        });

        if (res.ok) {
          form.replaceChildren();
          const successBox = document.createElement('div');
          successBox.style.background = 'rgba(76, 175, 80, 0.15)';
          successBox.style.border = '1px solid #4caf50';
          successBox.style.borderRadius = '6px';
          successBox.style.padding = '16px';
          successBox.style.textAlign = 'center';
          successBox.innerHTML = `
            <div style="font-size:24px; margin-bottom:8px;">📜</div>
            <div style="font-family:'Cinzel',serif; font-size:16px; font-weight:700; color:#ebdcb9; margin-bottom:6px;">
              Bewerbung eingereicht!
            </div>
            <div style="font-size:13px; color:#d1c7b7; line-height:1.5;">
              Status: <b>In Prüfung (pending)</b>.<br />
              Der Stadtrat und das Valentine Bauamt werden deinen Antrag prüfen.
            </div>
          `;
          form.append(successBox);
          dialog.status.textContent = 'Erfolgreich in die Stadtplanungstafel eingetragen.';
          this.options.onChanged?.();
        } else {
          const errData = await res.json().catch(() => ({}));
          dialog.status.textContent = `Fehler: ${errData?.error?.message ?? res.statusText}`;
          submitBtn.disabled = false;
          submitBtn.innerHTML = '★ JOY IN WAITLIST ★';
        }
      } catch (err) {
        console.error('[StationPlanningBoard] Submit error:', err);
        dialog.status.textContent = 'Bewerbung konnte nicht gesendet werden.';
        submitBtn.disabled = false;
        submitBtn.innerHTML = '★ JOY IN WAITLIST ★';
      }
    });

    form.append(submitBtn);
  }

  private renderAdminTab(container: HTMLElement, dialog: VenueDialog) {
    const box = document.createElement('div');
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '14px';
    container.append(box);

    const title = document.createElement('div');
    title.style.fontFamily = "'Cinzel', serif";
    title.style.fontSize = '14px';
    title.style.fontWeight = '700';
    title.style.color = '#ebdcb9';
    title.textContent = 'Offene Baumeister-Bewerbungen (Bauamt)';
    box.append(title);

    const tableContainer = document.createElement('div');
    tableContainer.className = 'station-admin-table-container';
    box.append(tableContainer);

    const loadApplications = async () => {
      tableContainer.innerHTML = '<div style="color:#a09485; font-size:12px;">Lade Anträge...</div>';
      try {
        const res = await this.fetchFn('/api/editor/applications?status=pending', {
          credentials: 'same-origin',
        });
        if (!res.ok) {
          tableContainer.innerHTML = '<div style="color:#f44336; font-size:12px;">Fehler beim Laden der Bewerbungen.</div>';
          return;
        }

        const data = await res.json() as { applications: EditorApplication[]; total: number };
        const apps = data.applications ?? [];

        if (apps.length === 0) {
          tableContainer.innerHTML = '<div style="color:#a09485; font-size:13px; padding:12px;">Keine offenen Bewerbungen vorhanden.</div>';
          return;
        }

        const table = document.createElement('table');
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        table.style.fontSize = '12px';
        table.innerHTML = `
          <thead>
            <tr style="border-bottom:1px solid rgba(212,175,55,0.3); text-align:left; color:#ebdcb9;">
              <th style="padding:6px;">Bewerber</th>
              <th style="padding:6px;">Rolle</th>
              <th style="padding:6px;">Motivation</th>
              <th style="padding:6px;">Aktionen</th>
            </tr>
          </thead>
          <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody')!;

        for (const app of apps) {
          const row = document.createElement('tr');
          row.style.borderBottom = '1px solid rgba(255,255,255,0.06)';

          const userCell = document.createElement('td');
          userCell.style.padding = '8px 6px';
          userCell.textContent = app.displayName;

          const roleCell = document.createElement('td');
          roleCell.style.padding = '8px 6px';
          roleCell.textContent = app.requestedRole === 'modeler' ? 'Baumeister' : 'Dekorateur';

          const motCell = document.createElement('td');
          motCell.style.padding = '8px 6px';
          motCell.style.maxWidth = '200px';
          motCell.style.overflow = 'hidden';
          motCell.style.textOverflow = 'ellipsis';
          motCell.style.whiteSpace = 'nowrap';
          motCell.title = app.motivation;
          motCell.textContent = app.motivation;

          const actionCell = document.createElement('td');
          actionCell.style.padding = '8px 6px';

          const acceptBtn = document.createElement('button');
          acceptBtn.type = 'button';
          acceptBtn.textContent = 'Genehmigen';
          acceptBtn.className = 'station-admin-action-btn';
          acceptBtn.style.padding = '4px 8px';
          acceptBtn.style.marginRight = '6px';
          acceptBtn.style.background = 'rgba(76,175,80,0.25)';
          acceptBtn.style.border = '1px solid #4caf50';
          acceptBtn.style.color = '#c8e6c9';
          acceptBtn.style.borderRadius = '3px';
          acceptBtn.style.cursor = 'pointer';

          const declineBtn = document.createElement('button');
          declineBtn.type = 'button';
          declineBtn.textContent = 'Ablehnen';
          declineBtn.className = 'station-admin-action-btn';
          declineBtn.style.padding = '4px 8px';
          declineBtn.style.background = 'rgba(244,67,54,0.25)';
          declineBtn.style.border = '1px solid #f44336';
          declineBtn.style.color = '#ffcdd2';
          declineBtn.style.borderRadius = '3px';
          declineBtn.style.cursor = 'pointer';

          const handleDecision = async (decision: 'accepted' | 'declined') => {
            try {
              acceptBtn.disabled = true;
              declineBtn.disabled = true;

              const decRes = await this.fetchFn(`/api/editor/applications/${app.id}/decision`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                  'Content-Type': 'application/json',
                  'X-RDO-Request': '1',
                  Origin: window.location.origin,
                },
                body: JSON.stringify({
                  decision,
                  reviewComment: `Entschieden durch Valentine Bauamt (${decision})`,
                  assignedRole: decision === 'accepted' ? app.requestedRole : undefined,
                }),
              });

              if (decRes.ok) {
                dialog.status.textContent = `Bewerbung für ${app.displayName} wurde ${decision === 'accepted' ? 'genehmigt' : 'abgelehnt'}.`;
                await loadApplications();
              } else if (decRes.status === 409) {
                // CAS Race Condition Trapped!
                const errData = await decRes.json().catch(() => ({}));
                dialog.status.textContent =
                  errData?.error?.message ??
                  'Diese Bewerbung wurde soeben von einem anderen Administrator entschieden.';
                await loadApplications(); // Refresh list immediately!
              } else {
                const errData = await decRes.json().catch(() => ({}));
                dialog.status.textContent = `Fehler: ${errData?.error?.message ?? decRes.statusText}`;
                acceptBtn.disabled = false;
                declineBtn.disabled = false;
              }
            } catch (err) {
              console.error('[StationPlanningBoard] Decision error:', err);
              dialog.status.textContent = 'Entscheidung konnte nicht übertragen werden.';
              acceptBtn.disabled = false;
              declineBtn.disabled = false;
            }
          };

          acceptBtn.addEventListener('click', () => void handleDecision('accepted'));
          declineBtn.addEventListener('click', () => void handleDecision('declined'));

          actionCell.append(acceptBtn, declineBtn);
          row.append(userCell, roleCell, motCell, actionCell);
          tbody.append(row);
        }

        tableContainer.replaceChildren(table);
      } catch (err) {
        console.error('[StationPlanningBoard] Load error:', err);
        tableContainer.innerHTML = '<div style="color:#f44336; font-size:12px;">Verbindungsfehler.</div>';
      }
    };

    void loadApplications();
  }

  public handleKey(event: KeyboardEvent, playerPosition?: { x: number; y: number; z: number }): boolean {
    try {
      if (!event || typeof event.key !== 'string' || event.defaultPrevented || event.isComposing) return false;
      const key = event.key.toLowerCase();
      if (key !== FOOT_KEYS.interact && key !== 'e') return false;

      if (playerPosition && !StationPlanningBoardDialog.isWithinProximity(playerPosition)) {
        return false;
      }

      event.preventDefault?.();
      return true;
    } catch (err) {
      console.error('[StationPlanningBoard] handleKey error:', err);
      return false;
    }
  }

  public close(): void {
    try {
      this.dialog?.close();
      this.dialog = undefined;
    } catch (err) {
      console.error('[StationPlanningBoard] Close error:', err);
    }
  }
}
