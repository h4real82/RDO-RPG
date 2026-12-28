import type { TacticalPlayerPin } from '@rdo-rpg/shared';
import type { ResolvedAtlas } from './TacticalMapGeometry';
import type { TacticalActivityMarker } from './TacticalActivityLayer';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import { selectionKey, type TacticalIdentity } from './TacticalSelection';

export interface TacticalObject extends TacticalIdentity {
  label: string;
  detail: string;
  badge?: string;
  route?: { referenceId: string; label: string };
}

export function activityDetail({ offer, status, personal, events }: TacticalActivityMarker, showEvents: boolean): string {
  const parts = [offer.label];
  if (offer.catalogAvailable) parts.push('Spielangebot');
  parts.push({
    inProgress: 'Runde läuft im Raum', available: 'Raum-Lobby verfügbar',
    unavailable: 'Raum nicht verfügbar', unknown: 'Raumstatus unbekannt',
  }[status]);
  if (personal) parts.push('Dein Spiel ist geöffnet');
  if (showEvents && events.length) parts.push('Aktives Raumereignis');
  return parts.join(' · ');
}

export function buildInspectorObjects(
  atlas: ResolvedAtlas,
  proxyIds: ReadonlySet<string>,
  players: readonly TacticalPlayerPin[],
  npcs: readonly TacticalNpcMarker[],
  activities: readonly TacticalActivityMarker[],
  showEvents: boolean,
): Map<string, TacticalObject> {
  const entries = new Map<string, TacticalObject>();
  const add = (entry: TacticalObject) => entries.set(selectionKey(entry), entry);
  for (const { id, name } of atlas.sectors) {
    add({ kind: 'sector', entityId: id, label: name, detail: `${id} · ${name}`, badge: 'Sektor' });
  }
  for (const ref of atlas.references) {
    if (!proxyIds.has(ref.referenceId)) continue;
    const label = `${ref.referenceId} · ${ref.label}`;
    const building = ref.building;
    const floors = building?.floors.map(floor => floor.label).join(', ');
    const entrances = ref.entrances.map(({ floorId }) => building?.floors.find(floor => floor.id === floorId)?.label ?? floorId);
    const offers = building && activities.filter(({ offer }) =>
      offer.anchorRef.kind === 'action' && offer.anchorRef.buildingId === building.id);
    const syncTag = ref.syncState === 'transformed' ? 'Geändert (Editor/Profil)' : undefined;
    const detail = ref.kind === 'placement' && !building ? 'Dekoration'
      : [
          `Geschosse: ${floors || 'unbekannt'}`,
          `Eingänge: ${entrances.join(', ') || 'unbekannt'}`,
          offers?.length ? offers.map(offer => activityDetail(offer, showEvents)).join(' / ') : 'Keine bekannte Aktivität',
          syncTag,
        ].filter(Boolean).join(' · ');
    add({
      kind: 'building',
      entityId: ref.referenceId,
      label,
      detail: `${label} · ${detail}`,
      badge: ref.syncState === 'transformed' ? 'Synchronisiert' : 'Gebäude',
      route: entrances.length ? { referenceId: ref.referenceId, label: `${ref.label} · Eingang` } : undefined,
    });
  }
  for (const obj of atlas.dynamicWorld?.editorObjects ?? []) {
    const label = obj.label;
    add({
      kind: 'editorObject',
      entityId: obj.id,
      label,
      badge: 'Editor',
      detail: `${label} · World-Editor (${obj.syncState === 'added' ? 'neu' : 'aktualisiert'}) · ${obj.targetId} · ${obj.position.x.toFixed(1)}, ${obj.position.z.toFixed(1)}`,
    });
  }
  for (const room of atlas.dynamicWorld?.rooms ?? []) {
    const label = room.name;
    add({
      kind: 'room',
      entityId: `${room.targetId}:${room.id}`,
      label,
      badge: 'Raum',
      detail: `${label} · Raum (${room.category}) · ${room.buildingId ?? room.targetId} / ${room.floorId}`,
    });
  }
  for (const pin of players) {
    const label = pin.local ? 'Du' : `Spieler ${pin.id}`;
    add({ kind: 'player', entityId: pin.id, label, detail: label, badge: pin.local ? 'Du' : 'Spieler' });
  }
  for (const { track, source } of npcs) {
    const label = `NPC ${track.npcId}`;
    const action = track.action === 'patrol' ? 'Patrouille' : 'Wache';
    add({
      kind: 'npc',
      entityId: track.npcId,
      label,
      badge: action,
      detail: `${label} · ${action} · ${source === 'room' ? 'Raum' : 'Lokal'}`,
    });
  }
  for (const marker of activities) {
    const { offer, events } = marker;
    add({ kind: 'minigame', entityId: offer.id, label: offer.label, badge: 'Minigame', detail: activityDetail(marker, showEvents) });
    for (const event of events) {
      const kind = event.eventKind === 'minigame-round' ? 'Spielrunde' : 'Ortsereignis';
      const label = `${kind} · ${offer.label}`;
      add({ kind: 'event', entityId: event.id, label, badge: 'Ereignis', detail: `${label} · aktiv` });
    }
  }
  return entries;
}

export function filterInspectorObjects(
  objects: readonly TacticalObject[],
  query: string,
): TacticalObject[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...objects];
  return objects.filter(item =>
    item.label.toLowerCase().includes(needle)
    || item.detail.toLowerCase().includes(needle)
    || (item.badge?.toLowerCase().includes(needle) ?? false));
}
