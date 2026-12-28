import { serverTelemetry } from '../admin/ServerTelemetry';

export type AccountMail = (address: string, purpose: 'email' | 'recovery', token: string) => Promise<void>;

export function createAccountMail(origin: string, env: NodeJS.ProcessEnv = process.env): AccountMail | undefined {
  const { RDO_MAIL_API_KEY: key, RDO_MAIL_FROM: from } = env;
  if (!key || !from || new URL(origin).protocol !== 'https:') return undefined;
  return async (address, purpose, token) => {
    const url = new URL('/', origin);
    url.hash = new URLSearchParams({ type: purpose, token_hash: token }).toString();
    const subject = purpose === 'email' ? 'RDO-RPG · E-Mail bestätigen' : 'RDO-RPG · Passwort zurücksetzen';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ from, to: [address], subject, text: subject + '\n\n' + url.href }),
      });
      serverTelemetry.recordMailAttempt('account', response.ok);
      if (!response.ok) throw new Error('mail_delivery_failed');
    } catch (error) {
      if (!(error instanceof Error && error.message === 'mail_delivery_failed')) {
        serverTelemetry.recordMailAttempt('account', false);
      }
      throw error;
    }
  };
}
