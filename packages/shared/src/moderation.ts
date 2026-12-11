import {
  SessionRole,
  MAX_CHAT_MESSAGE_LENGTH,
  CHAT_RATE_LIMIT_WINDOW_MS,
  CHAT_RATE_LIMIT_MAX_MESSAGES
} from './constants.js';

/**
 * Strips HTML tags and escapes special HTML entities to strictly prevent XSS / HTML injection.
 */
export function sanitizeChatMessage(raw: string): string {
  if (typeof raw !== 'string') return '';
  // 1. Strip all HTML/XML tags
  const stripped = raw.replace(/<[^>]*>/g, '');
  // 2. Escape HTML entities
  const escaped = stripped
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  // 3. Remove non-printable control characters
  const cleaned = escaped.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  // 4. Trim and slice to maximum length
  return cleaned.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
}

export interface ChatValidationResult {
  valid: boolean;
  sanitized: string;
  error?: 'EMPTY_MESSAGE' | 'MESSAGE_TOO_LONG' | 'INVALID_FORMAT';
}

export function validateChatMessage(raw: unknown): ChatValidationResult {
  if (typeof raw !== 'string') {
    return { valid: false, sanitized: '', error: 'INVALID_FORMAT' };
  }
  const sanitized = sanitizeChatMessage(raw);
  if (!sanitized) {
    return { valid: false, sanitized: '', error: 'EMPTY_MESSAGE' };
  }
  if (raw.length > MAX_CHAT_MESSAGE_LENGTH * 4) {
    return { valid: false, sanitized, error: 'MESSAGE_TOO_LONG' };
  }
  return { valid: true, sanitized };
}

export interface RateLimitCheckResult {
  allowed: boolean;
  activeTimestamps: number[];
  retryAfterMs: number;
}

/**
 * Sliding window rate limit check.
 */
export function checkChatRateLimit(
  timestamps: number[],
  windowMs = CHAT_RATE_LIMIT_WINDOW_MS,
  maxCount = CHAT_RATE_LIMIT_MAX_MESSAGES,
  now = Date.now()
): RateLimitCheckResult {
  const cutoff = now - windowMs;
  const activeTimestamps = timestamps.filter((t) => t > cutoff);

  if (activeTimestamps.length >= maxCount) {
    const oldestInWindow = activeTimestamps[0];
    const retryAfterMs = Math.max(0, oldestInWindow + windowMs - now);
    return {
      allowed: false,
      activeTimestamps,
      retryAfterMs
    };
  }

  activeTimestamps.push(now);
  return {
    allowed: true,
    activeTimestamps,
    retryAfterMs: 0
  };
}

export type ModerationActionType =
  | 'promote'
  | 'demote'
  | 'transfer_host'
  | 'mute'
  | 'unmute'
  | 'kick'
  | 'delete_message'
  | 'report';

/**
 * Verifies if an actor with actorRole can perform a moderation action on a target with targetRole.
 */
export function canPerformModerationAction(
  actorRole: string,
  targetRole: string,
  action: ModerationActionType,
  isOwnContent = false
): boolean {
  if (action === 'report') {
    return true; // Any connected client can file a moderation report
  }

  if (action === 'delete_message' && isOwnContent) {
    return true; // Authors can delete their own messages
  }

  if (actorRole === SessionRole.HOST) {
    // Host has full room authority
    return true;
  }

  if (actorRole === SessionRole.MODERATOR) {
    // Moderators cannot manage host role or promote/demote other moderators
    if (action === 'transfer_host' || action === 'promote' || action === 'demote') {
      return false;
    }
    // Moderators cannot moderate the Host or peer Moderators
    if (targetRole === SessionRole.HOST || targetRole === SessionRole.MODERATOR) {
      return false;
    }
    // Moderators can mute, unmute, kick, or delete messages of regular Members
    return true;
  }

  // Regular members have no moderation privileges
  return false;
}

/**
 * Architectural platform boundary documentation and capabilities for voice vs text chat.
 */
export const VOICE_PLATFORM_POLICY = {
  mode: 'platform_discord_voice',
  inEngineProximityVoiceSupported: false,
  status: 'Discord voice is handled externally via Discord platform channels/Activity RPC. Engine proximity voice is out of scope for Valentine S2 and subject to separate later feasibility study.',
  maxChatLength: MAX_CHAT_MESSAGE_LENGTH,
  rateLimitMaxMessages: CHAT_RATE_LIMIT_MAX_MESSAGES,
  rateLimitWindowMs: CHAT_RATE_LIMIT_WINDOW_MS
} as const;

