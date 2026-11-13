import {
  SessionRole,
  ChatMessagePayload,
  ModerationReportPayload,
  validateChatMessage,
  checkChatRateLimit,
  VOICE_PLATFORM_POLICY
} from '@rdo-rpg/shared';

export interface ChatMessageDisplay extends ChatMessagePayload {
  id: string;
  sender: string;
  senderRole: string;
  senderSessionId: string;
  message: string;
  timestamp: number;
}

export class ChatController {
  private localSessionId: string;
  private localUsername: string;
  private currentRole: SessionRole = SessionRole.MEMBER;
  private messages: ChatMessageDisplay[] = [];
  private blockedUsers: Set<string> = new Set();
  private sentTimestamps: number[] = [];
  private onSendMessageCallback?: (payload: { message: string }) => void;
  private onModerationActionCallback?: (action: string, payload: any) => void;

  constructor(localSessionId: string, localUsername: string) {
    this.localSessionId = localSessionId;
    this.localUsername = localUsername;
  }

  public setRole(role: SessionRole) {
    this.currentRole = role;
  }

  public getRole(): SessionRole {
    return this.currentRole;
  }

  public setSendMessageCallback(cb: (payload: { message: string }) => void) {
    this.onSendMessageCallback = cb;
  }

  public setModerationCallback(cb: (action: string, payload: any) => void) {
    this.onModerationActionCallback = cb;
  }

  public blockUser(sessionId: string): void {
    this.blockedUsers.add(sessionId);
  }

  public unblockUser(sessionId: string): void {
    this.blockedUsers.delete(sessionId);
  }

  public isUserBlocked(sessionId: string): boolean {
    return this.blockedUsers.has(sessionId);
  }

  public receiveMessage(msg: ChatMessageDisplay): boolean {
    if (this.blockedUsers.has(msg.senderSessionId)) {
      return false; // Suppress blocked user's messages locally
    }
    this.messages.push(msg);
    if (this.messages.length > 100) {
      this.messages.shift();
    }
    return true;
  }

  public removeMessage(messageId: string): boolean {
    const idx = this.messages.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      this.messages.splice(idx, 1);
      return true;
    }
    return false;
  }

  public getMessages(): readonly ChatMessageDisplay[] {
    return this.messages;
  }

  public sendMessage(text: string): { success: boolean; error?: string } {
    try {
      const validation = validateChatMessage(text);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      const rateCheck = checkChatRateLimit(this.sentTimestamps);
      this.sentTimestamps = rateCheck.activeTimestamps;

      if (!rateCheck.allowed) {
        return { success: false, error: `Rate limited. Retry in ${Math.ceil(rateCheck.retryAfterMs / 1000)}s.` };
      }

      if (this.onSendMessageCallback) {
        this.onSendMessageCallback({ message: validation.sanitized });
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: 'Internal chat error' };
    }
  }

  public deleteMessage(messageId: string): boolean {
    if (this.currentRole === SessionRole.HOST || this.currentRole === SessionRole.MODERATOR) {
      this.onModerationActionCallback?.('delete_chat_message', { messageId });
      return true;
    }
    // Check if own message
    const msg = this.messages.find((m) => m.id === messageId);
    if (msg && msg.senderSessionId === this.localSessionId) {
      this.onModerationActionCallback?.('delete_chat_message', { messageId });
      return true;
    }
    return false;
  }

  public mutePlayer(targetSessionId: string, durationSeconds = 3600): boolean {
    if (this.currentRole === SessionRole.HOST || this.currentRole === SessionRole.MODERATOR) {
      this.onModerationActionCallback?.('mute_player', { targetSessionId, durationSeconds });
      return true;
    }
    return false;
  }

  public unmutePlayer(targetSessionId: string): boolean {
    if (this.currentRole === SessionRole.HOST || this.currentRole === SessionRole.MODERATOR) {
      this.onModerationActionCallback?.('unmute_player', { targetSessionId });
      return true;
    }
    return false;
  }

  public kickPlayer(targetSessionId: string, reason = 'Kicked by moderator'): boolean {
    if (this.currentRole === SessionRole.HOST || this.currentRole === SessionRole.MODERATOR) {
      this.onModerationActionCallback?.('kick_player', { targetSessionId, reason });
      return true;
    }
    return false;
  }

  public reportPlayer(targetSessionId: string, reason: string, details?: string): boolean {
    if (!targetSessionId || !reason) return false;
    this.onModerationActionCallback?.('report_player', { targetSessionId, reason, details });
    return true;
  }

  public getVoicePlatformStatus() {
    return VOICE_PLATFORM_POLICY;
  }

  /**
   * Safely creates a DOM element representing a chat message with defensive escaping.
   * Uses textContent exclusively to guarantee zero XSS injection.
   */
  public renderMessageElement(msg: ChatMessageDisplay): HTMLElement {
    const row = document.createElement('div');
    row.className = 'chat-message-row';
    row.dataset.messageId = msg.id;

    const roleBadge = document.createElement('span');
    roleBadge.className = `chat-role-badge chat-role-${msg.senderRole}`;
    if (msg.senderRole === SessionRole.HOST) {
      roleBadge.textContent = '👑 [Host] ';
    } else if (msg.senderRole === SessionRole.MODERATOR) {
      roleBadge.textContent = '🛡️ [Mod] ';
    } else {
      roleBadge.textContent = '';
    }

    const senderSpan = document.createElement('span');
    senderSpan.className = 'chat-sender';
    senderSpan.textContent = `${msg.sender}: `;

    const contentSpan = document.createElement('span');
    contentSpan.className = 'chat-content';
    contentSpan.textContent = msg.message; // Safe DOM textContent, no innerHTML

    row.appendChild(roleBadge);
    row.appendChild(senderSpan);
    row.appendChild(contentSpan);

    return row;
  }
}

