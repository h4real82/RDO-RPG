import test from 'node:test';
import assert from 'node:assert/strict';
import { DiscordActivityAdmission } from './DiscordActivityAdmission';

const activityId = 'i-123-gc-456-789';
const config = { applicationId: '123', botToken: 'test-bot' };

test('Discord admission uses verified Activity participants and exchanges an opaque single-use ticket', async () => {
  const lookup: typeof fetch = async (input, init) => {
    const authorization = new Headers(init?.headers).get('authorization');
    if (String(input).endsWith('/users/@me')) {
      assert.equal(authorization, 'Bearer test-user');
      return Response.json({ id: '456', username: 'Valentine' });
    }
    assert.ok(String(input).endsWith('/applications/123/activity-instances/' + activityId));
    assert.equal(authorization, 'Bot test-bot');
    return Response.json({ application_id: '123', instance_id: activityId, users: ['456'] });
  };
  const admission = new DiscordActivityAdmission(lookup);
  const ticket = await admission.issue(config, activityId, 'test-user');
  assert.ok(ticket);
  assert.equal(admission.consume(ticket, 'another-instance'), undefined);
  assert.deepEqual(admission.consume(ticket, activityId), { id: '456', username: 'Valentine' });
  assert.equal(admission.consume(ticket, activityId), undefined);
});

test('Discord admission rejects a valid user outside the Activity', async () => {
  const admission = new DiscordActivityAdmission(async input => Response.json(String(input).endsWith('/users/@me')
    ? { id: '456', username: 'Valentine' }
    : { application_id: '123', instance_id: activityId, users: ['789'] }));
  assert.equal(await admission.issue(config, activityId, 'test-user'), undefined);
});
