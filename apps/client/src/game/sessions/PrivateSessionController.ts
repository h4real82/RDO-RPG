import { SessionRole } from '@rdo-rpg/shared';

export type PrivateSessionStatus =
  | 'idle'
  | 'creating'
  | 'joining'
  | 'in_lobby'
  | 'full'
  | 'locked'
  | 'invalid_code'
  | 'disconnected'
  | 'error';

export interface PrivateSessionMember {
  sessionId: string;
  username: string;
  role: SessionRole;
}

export interface PrivateSessionStateInfo {
  inviteCode: string;
  capacity: number;
  activeCount: number;
  isLocked: boolean;
  role: SessionRole;
  status: PrivateSessionStatus;
  errorMessage?: string;
  members: PrivateSessionMember[];
}

export class PrivateSessionController {
  private status: PrivateSessionStatus = 'idle';
  private inviteCode: string = '';
  private capacity: number = 4;
  private isLocked: boolean = false;
  private localRole: SessionRole = SessionRole.MEMBER;
  private localSessionId: string = '';
  private members: Map<string, PrivateSessionMember> = new Map();
  private errorMessage?: string;
  private onStateChangeCallback?: (state: PrivateSessionStateInfo) => void;

  constructor(localSessionId: string) {
    this.localSessionId = localSessionId;
  }

  public onStateChange(cb: (state: PrivateSessionStateInfo) => void) {
    this.onStateChangeCallback = cb;
  }

  public getState(): PrivateSessionStateInfo {
    return {
      inviteCode: this.inviteCode,
      capacity: this.capacity,
      activeCount: this.members.size,
      isLocked: this.isLocked,
      role: this.localRole,
      status: this.status,
      errorMessage: this.errorMessage,
      members: Array.from(this.members.values())
    };
  }

  private notify() {
    this.onStateChangeCallback?.(this.getState());
  }

  public handleSessionCreated(inviteCode: string, capacity = 4) {
    this.inviteCode = inviteCode;
    this.capacity = capacity;
    this.isLocked = false;
    this.localRole = SessionRole.HOST;
    this.status = 'in_lobby';
    this.errorMessage = undefined;
    this.notify();
  }

  public handleSessionJoined(info: {
    inviteCode: string;
    capacity: number;
    isLocked: boolean;
    role: SessionRole;
    hostSessionId: string;
  }) {
    this.inviteCode = info.inviteCode;
    this.capacity = info.capacity;
    this.isLocked = info.isLocked;
    this.localRole = info.role;
    this.status = 'in_lobby';
    this.errorMessage = undefined;
    this.notify();
  }

  public handleJoinError(errorCode: string) {
    switch (errorCode) {
      case 'ROOM_FULL':
        this.status = 'full';
        this.errorMessage = 'Der Raum ist voll. Maximale Kapazität erreicht.';
        break;
      case 'ROOM_LOCKED':
        this.status = 'locked';
        this.errorMessage = 'Die private Sitzung wurde vom Host gesperrt.';
        break;
      case 'INVALID_INVITE_CODE':
        this.status = 'invalid_code';
        this.errorMessage = 'Ungültiger Einladungscode. Bitte Code prüfen.';
        break;
      default:
        this.status = 'error';
        this.errorMessage = `Verbindungsfehler: ${errorCode}`;
        break;
    }
    this.notify();
  }

  public handleMemberJoined(member: PrivateSessionMember) {
    this.members.set(member.sessionId, member);
    this.notify();
  }

  public handleMemberLeft(sessionId: string) {
    this.members.delete(sessionId);
    this.notify();
  }

  public handleLockChanged(isLocked: boolean) {
    this.isLocked = isLocked;
    this.notify();
  }

  public handleCapacityChanged(capacity: number) {
    this.capacity = capacity;
    this.notify();
  }

  public handleRoleChanged(sessionId: string, newRole: SessionRole) {
    const member = this.members.get(sessionId);
    if (member) {
      member.role = newRole;
    }
    if (sessionId === this.localSessionId) {
      this.localRole = newRole;
    }
    this.notify();
  }

  public leave() {
    this.status = 'idle';
    this.inviteCode = '';
    this.members.clear();
    this.errorMessage = undefined;
    this.notify();
  }
}

