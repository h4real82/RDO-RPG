import type { AccountCapabilities } from '@rdo-rpg/shared';

type Turnstile = {
  render(host: HTMLElement, options: { sitekey: string; action: string }): string;
  remove(id: string): void;
};
const provider = () => (window as Window & { turnstile?: Turnstile }).turnstile;
let loading: Promise<Turnstile> | undefined;

function load(): Promise<Turnstile> {
  const ready = provider();
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      script.remove();
      reject(new Error('challenge_unavailable'));
    };
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      const api = provider();
      if (api) resolve(api);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error: unknown) => { loading = undefined; throw error; });
  return loading;
}

export function registrationChallengeField(capabilities: AccountCapabilities): string {
  if (!capabilities.challengeRequired) return '';
  return capabilities.challengeSiteKey ? '<div data-registration-challenge></div>'
    : '<p role="status">Die Sicherheitsprüfung ist derzeit nicht verfügbar.</p>';
}

export function mountRegistrationChallenge(root: HTMLElement, siteKey: string | undefined): () => void {
  const hosts = Array.from(root.querySelectorAll<HTMLElement>('[data-registration-challenge]'));
  let disposed = false;
  const widgets: Array<{ api: Turnstile; id: string }> = [];
  if (siteKey && hosts.length) {
    void load().then(api => {
      for (const host of hosts) {
        if (disposed || !host.isConnected) continue;
        const id = api.render(host, { sitekey: siteKey, action: 'registration' });
        widgets.push({ api, id });
      }
    }).catch(() => {
      if (disposed) return;
      for (const host of hosts) host.textContent = 'Sicherheitsprüfung konnte nicht geladen werden.';
    });
  }
  return () => {
    disposed = true;
    for (const { api, id } of widgets) {
      try { api.remove(id); } catch { /* The provider may already have removed the widget. */ }
    }
  };
}
