import { resolveLogicManagerUrl } from '../app/AdminViews';

export interface LogicManagerContext {
  targetId: string;
  buildingId?: string | null;
  floorId?: string | null;
  roomId?: string | null;
  entityId?: string | null;
  assetSlug?: string | null;
}

export interface LogicManagerLaunchResult {
  url: string;
  implemented: boolean;
  message: string;
  context: LogicManagerContext;
}

/**
 * Prepared bridge for the upcoming standalone Logic-Manager (RDO-25 / RDO-43).
 * Does not create a back-link between module windows.
 */
export function buildLogicManagerContext(context: LogicManagerContext): LogicManagerLaunchResult {
  const url = resolveLogicManagerUrl({
    targetId: context.targetId,
    buildingId: context.buildingId ?? undefined,
    floorId: context.floorId ?? undefined,
    roomId: context.roomId ?? undefined,
    entityId: context.entityId ?? undefined,
    assetSlug: context.assetSlug ?? undefined,
  });

  const parts = [`target=${context.targetId}`];
  if (context.buildingId) parts.push(`building=${context.buildingId}`);
  if (context.floorId) parts.push(`floor=${context.floorId}`);
  if (context.roomId) parts.push(`room=${context.roomId}`);
  if (context.entityId) parts.push(`entity=${context.entityId}`);
  if (context.assetSlug) parts.push(`asset=${context.assetSlug}`);

  return {
    url,
    implemented: false,
    message: `Logic-Manager folgt separat (RDO-25 / RDO-43). Kontext vorbereitet: ${parts.join(' · ')}`,
    context,
  };
}
