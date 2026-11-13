// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChatController, ChatMessageDisplay } from './ChatController';
import { SessionRole, MAX_CHAT_MESSAGE_LENGTH, sanitizeChatMessage } from '@rdo-rpg/shared';

describe('ChatController & Moderation (H4R-65)', () => {
  let controller: ChatController;

  beforeEach(() => {
    controller = new ChatController('client_arthur', 'ArthurMorgan');
  });

  it('initializes with default MEMBER role and empty history', () => {
    expect(controller.getRole()).toBe(SessionRole.MEMBER);
    expect(controller.getMessages()).toHaveLength(0);
  });

  it('sanitizes and strips malicious HTML and script tags to prevent XSS', () => {
    const raw = '<script>alert("pwned")</script>Hello <b>Valentine</b>!';
    const sanitized = sanitizeChatMessage(raw);

    expect(sanitized).not.toContain('<script>');
    expect(sanitized).not.toContain('</script>');
    expect(sanitized).not.toContain('<b>');
    expect(sanitized).toContain('alert(&quot;pwned&quot;)Hello Valentine!');
  });

  it('caps message length strictly at MAX_CHAT_MESSAGE_LENGTH (250 chars)', () => {
    const longMessage = 'A'.repeat(300);
    const sanitized = sanitizeChatMessage(longMessage);
    expect(sanitized.length).toBe(MAX_CHAT_MESSAGE_LENGTH);
  });

  it('rejects empty or whitespace-only messages', () => {
    const sendCb = vi.fn();
    controller.setSendMessageCallback(sendCb);

    const res1 = controller.sendMessage('   ');
    expect(res1.success).toBe(false);
    expect(res1.error).toBe('EMPTY_MESSAGE');
    expect(sendCb).not.toHaveBeenCalled();
  });

  it('enforces rate limiting at 5 messages per window', () => {
    const sendCb = vi.fn();
    controller.setSendMessageCallback(sendCb);

    for (let i = 0; i < 5; i++) {
      const res = controller.sendMessage(`Message ${i + 1}`);
      expect(res.success).toBe(true);
    }

    // 6th message should be blocked by client rate limit
    const res6 = controller.sendMessage('Spam message 6');
    expect(res6.success).toBe(false);
    expect(res6.error).toMatch(/Rate limited/);
    expect(sendCb).toHaveBeenCalledTimes(5);
  });

  it('suppresses messages from locally blocked users', () => {
    controller.blockUser('troll_session_123');
    expect(controller.isUserBlocked('troll_session_123')).toBe(true);

    const msgBlocked: ChatMessageDisplay = {
      id: 'msg_1',
      sender: 'TrollOutlaw',
      senderRole: SessionRole.MEMBER,
      senderSessionId: 'troll_session_123',
      message: 'Annoying spam',
      timestamp: Date.now()
    };

    const accepted1 = controller.receiveMessage(msgBlocked);
    expect(accepted1).toBe(false);
    expect(controller.getMessages()).toHaveLength(0);

    const msgFriend: ChatMessageDisplay = {
      id: 'msg_2',
      sender: 'Dutch',
      senderRole: SessionRole.HOST,
      senderSessionId: 'dutch_session_456',
      message: 'I have a plan!',
      timestamp: Date.now()
    };

    const accepted2 = controller.receiveMessage(msgFriend);
    expect(accepted2).toBe(true);
    expect(controller.getMessages()).toHaveLength(1);
  });

  it('renders DOM elements safely using textContent, zero unescaped HTML', () => {
    const msg: ChatMessageDisplay = {
      id: 'msg_xss',
      sender: 'Hacker',
      senderRole: SessionRole.MEMBER,
      senderSessionId: 'hacker_1',
      message: '<img src=x onerror=alert(1)>',
      timestamp: Date.now()
    };

    const el = controller.renderMessageElement(msg);
    expect(el.className).toBe('chat-message-row');
    const content = el.querySelector('.chat-content');
    expect(content).not.toBeNull();
    expect(content!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(el.querySelector('img')).toBeNull(); // No actual img element created!
  });

  it('permits Host and Moderator to execute moderation actions, disallows regular Member', () => {
    const modCb = vi.fn();
    controller.setModerationCallback(modCb);

    // As regular member:
    expect(controller.mutePlayer('bad_player')).toBe(false);
    expect(controller.kickPlayer('bad_player')).toBe(false);
    expect(controller.deleteMessage('msg_other')).toBe(false);
    expect(modCb).not.toHaveBeenCalled();

    // Promote to Moderator:
    controller.setRole(SessionRole.MODERATOR);
    expect(controller.mutePlayer('bad_player', 1800)).toBe(true);
    expect(modCb).toHaveBeenCalledWith('mute_player', { targetSessionId: 'bad_player', durationSeconds: 1800 });

    expect(controller.kickPlayer('bad_player', 'Griefing')).toBe(true);
    expect(modCb).toHaveBeenCalledWith('kick_player', { targetSessionId: 'bad_player', reason: 'Griefing' });

    expect(controller.deleteMessage('msg_bad')).toBe(true);
    expect(modCb).toHaveBeenCalledWith('delete_chat_message', { messageId: 'msg_bad' });
  });

  it('allows any member to submit a moderation report', () => {
    const modCb = vi.fn();
    controller.setModerationCallback(modCb);

    const res = controller.reportPlayer('griefer_99', 'Harassment', 'Constantly griefing at the saloon');
    expect(res).toBe(true);
    expect(modCb).toHaveBeenCalledWith('report_player', {
      targetSessionId: 'griefer_99',
      reason: 'Harassment',
      details: 'Constantly griefing at the saloon'
    });
  });

  it('specifies Discord platform voice boundary and rejects in-engine raw voice', () => {
    const policy = controller.getVoicePlatformStatus();
    expect(policy.mode).toBe('platform_discord_voice');
    expect(policy.inEngineProximityVoiceSupported).toBe(false);
    expect(policy.maxChatLength).toBe(250);
  });
});
