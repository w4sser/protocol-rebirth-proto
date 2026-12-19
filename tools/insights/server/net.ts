// Outbound HTTP for the integrations. Honors HTTPS_PROXY (corporate/agent proxies) via undici; Node's built-in
// fetch ignores proxy variables otherwise. Tokens are only ever sent from here, never to the browser.
import { EnvHttpProxyAgent, setGlobalDispatcher } from 'undici';

let configured = false;
export function configureNetwork(): void {
  if (configured) return;
  configured = true;
  if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy) {
    setGlobalDispatcher(new EnvHttpProxyAgent());
  }
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 20_000): Promise<Response> {
  configureNetwork();
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}
