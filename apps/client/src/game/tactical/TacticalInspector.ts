import type { TacticalPlayerPin } from '@rdo-rpg/shared';
import type { ResolvedAtlas } from './TacticalMapGeometry';
import type { TacticalActivityMarker } from './TacticalActivityLayer';
import type { TacticalNpcMarker } from './TacticalNpcLayer';
import { selectionKey, type TacticalIdentity } from './TacticalSelection';

export interface TacticalObject extends TacticalIdentity {
  label: string;
  detail: string;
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
    add({ kind: 'sector', entityId: id, label: name, detail: `${id} · ${name}` });
  }
  for (const ref of atlas.references) {
    if (!proxyIds.has(ref.referenceId)) continue;
    const label = `${ref.referenceId} · ${ref.label}`;
    const building = ref.building;
    const floors = building?.floors.map(floor => floor.label).join(', ');
    const entrances = ref.entrances.map(({ floorId }) => building?.floors.find(floor => floor.id === floorId)?.label ?? floorId);
    const offers = building && activities.filter(({ offer }) =>
      offer.anchorRef.kind === 'action' && offer.anchorRef.buildingId === building.id);
    const detail = ref.kind === 'placement' && !building ? 'Dekoration'
      : [`Geschosse: ${floors || 'unbekannt'}`, `Eingänge: ${entrances.join(', ') || 'unbekannt'}`,
        offers?.length ? offers.map(offer => activityDetail(offer, showEvents)).join(' / ') : 'Keine bekannte Aktivität'].join(' · ');
    add({ kind: 'building', entityId: ref.referenceId, label, detail: `${label} · ${detail}`,
      route: entrances.length ? { referenceId: ref.referenceId, label: ref.label + ' · Eingang' } : undefined });
  }
  for (const pin of players) {
    const label = pin.local ? 'Du' : `Spieler ${pin.id}`;
    add({ kind: 'player', entityId: pin.id, label, detail: label });
  }
  for (const { track, source } of npcs) {
    const label = `NPC ${track.npcId}`;
    const action = track.action === 'patrol' ? 'Patrouille' : 'Wache';
    add({ kind: 'npc', entityId: track.npcId, label, detail: `${label} · ${action} · ${source === 'room' ? 'Raum' : 'Lokal'}` });
  }
  for (const marker of activities) {
    const { offer, events } = marker;
    add({ kind: 'minigame', entityId: offer.id, label: offer.label, detail: activityDetail(marker, showEvents) });
    for (const event of events) {
      const kind = event.eventKind === 'minigame-round' ? 'Spielrunde' : 'Ortsereignis';
      const label = `${kind} · ${offer.label}`;
      add({ kind: 'event', entityId: event.id, label, detail: `${label} · aktiv` });
    }
  }
  return entries;
}
