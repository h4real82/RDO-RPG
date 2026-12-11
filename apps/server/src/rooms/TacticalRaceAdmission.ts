import { randomBytes } from 'node:crypto';
import type { TacticalActivityProjection } from './TacticalActivityProjection';

interface Grant {
  projection: TacticalActivityProjection;
  eligible(): boolean;
  revoke(): void;
}

const grants = new Map<string, Grant>();

export class TacticalRaceAdmission {
  private readonly pending = new Map<string, Grant>();

  constructor(private readonly projection: TacticalActivityProjection) {}

  issue(memberId: string, eligible: () => boolean): string | undefined {
    if (!eligible()) return;
    this.revoke(memberId);
    const token = randomBytes(24).toString('base64url');
    const timeout = setTimeout(() => grant.revoke(), 15_000).unref();
    const grant: Grant = {
      projection: this.projection,
      eligible,
      revoke: () => {
        clearTimeout(timeout);
        grants.delete(token);
        this.pending.delete(memberId);
      },
    };
    grants.set(token, grant);
    this.pending.set(memberId, grant);
    return token;
  }

  revoke(memberId: string): void { this.pending.get(memberId)?.revoke(); }

  dispose(): void { for (const grant of this.pending.values()) grant.revoke(); }

  static consume(token: unknown, parent?: TacticalActivityProjection): TacticalActivityProjection | undefined {
    if (typeof token !== 'string') return;
    const grant = grants.get(token);
    if (!grant || (parent && grant.projection !== parent)) return;
    grant.revoke();
    if (grant.eligible()) return grant.projection;
  }
}
