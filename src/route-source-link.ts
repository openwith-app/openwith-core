import { needsExpand, type Payload, route, type Source, type Target, targetsFor } from './rulebook.ts';

/** The slice of fetch that Expand needs: `expo/fetch` on device, a fake in tests. */
export type Fetch = (
  url: string,
  init: { method: 'GET'; redirect: 'manual'; credentials: 'omit'; headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ status: number; headers: { get(name: string): string | null } }>;

export type Routed = { ok: true; source: Source; payload: Payload; targets: Target[] } | { ok: false; reason: 'unknown' | 'unreachable' };

// ADR 0014 (amended): a new Apple short link can take ~6 s once. The wrapper says "Still loading…"
// with "Open original link" from 3 s (STILL_LOADING_MS), so these limits only end a request that is really stuck.
export const STILL_LOADING_MS = 3000;
const PER_REQUEST_MS = 8000;
const TOTAL_MS = 10000;
export const USER_AGENT = 'OpenWith/0.1 (+https://github.com/openwith-app/openwith-core)';

/**
 * Routes a source link; a short link listed in the Rulebook is expanded first (ADR 0014):
 * each redirect's Location is routed, and requested only if it is itself a listed short link.
 */
export async function routeSourceLink(sourceLink: string, fetch: Fetch): Promise<Routed> {
  let url = sourceLink.trim();
  const deadline = Date.now() + TOTAL_MS;
  for (let requests = 0; ; requests++) {
    const r = route(url);
    if (r) return { ok: true, ...r, targets: targetsFor(r.source.kind) };
    if (!needsExpand(url) || requests === 3) return { ok: false, reason: 'unknown' };
    const next = await redirect(url, fetch, Math.min(PER_REQUEST_MS, deadline - Date.now()));
    if (!next) return { ok: false, reason: 'unreachable' };
    url = consentContinue(next) ?? next;
  }
}

async function redirect(url: string, fetch: Fetch, ms: number): Promise<string | null> {
  if (ms <= 0) return null;
  const https = url.replace(/^http:/i, 'https:');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    const aborted = new Promise<never>((_, reject) => abort.signal.addEventListener('abort', () => reject(new Error('timeout'))));
    const request = fetch(https, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT },
      signal: abort.signal,
    });
    request.catch(() => {}); // a late failure after the timeout is not an unhandled rejection
    const res = await Promise.race([request, aborted]);
    const location = res.headers.get('location');
    if (res.status < 300 || res.status > 399 || !location) return null;
    return /^https?:\/\//i.test(location) ? location : new URL(location, https).href;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Google's EU consent wall (consent.google.com, .de, .co.uk, .com.br…) wraps the real link in `continue=`; route that, never the wall (ADR 0014). */
function consentContinue(url: string): string | null {
  try {
    const u = new URL(url);
    return /^consent\.google\.(?:[a-z]{2}|com(?:\.[a-z]{2})?|co\.[a-z]{2})$/i.test(u.hostname) ? u.searchParams.get('continue') : null;
  } catch {
    return null;
  }
}
