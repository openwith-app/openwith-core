import { needsExpand, type Payload, render, route, type Source, type Target, targetsFor } from './rulebook.ts';

/** Longer links are ignored: no real map link comes close, and a huge one could stall the share extension. */
export const MAX_LINK_LENGTH = 8192;

/** The first http(s) link in shared text, without trailing punctuation; the share extension keeps the same (first-link.examples.json). */
export function firstLink(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s\uFEFF<>"'`]+/i)?.[0];
  if (!match) return null;
  let end = match.length; // a loop, not a regex: stripping a long run of punctuation stays linear
  while (end > 0 && TRAILING.includes(match[end - 1])) end--;
  const link = match.slice(0, end);
  return link.length <= MAX_LINK_LENGTH ? link : null;
}

/** Punctuation that ends a sentence rather than a link. */
export const TRAILING = '.,;:!?)]}';

/** A Magic Link: the source link rides in the fragment, which browsers never send to the server (ADR 0008). */
export const magicLink = (sourceLink: string, origin: string) => `${origin}/o#u=${encodeURIComponent(sourceLink)}`;

/** Reads a Magic Link (or just its #fragment) back into its source link; null without a #fragment or an http(s) link. */
export function readMagicLink(magic: string): string | null {
  if (!magic.includes('#')) return null; // a query reaches the server; only the fragment is private
  const hash = magic.slice(magic.indexOf('#') + 1);
  try {
    const link = new URLSearchParams(hash.replace(/\+/g, '%2B')).get('u');
    return link && /^https?:\/\//i.test(link) ? link : null;
  } catch {
    return null;
  }
}

export type Offers =
  | { kind: 'targets'; source: Source; payload: Payload; links: { target: Target; url: string; app: boolean }[] }
  | { kind: 'short' }
  | { kind: 'unknown' };

/**
 * What the Web fallback page offers for a source link (Q11): each target's web link, or its app link when it
 * has none; file targets are left out. Short links aren't expanded on the web: the page offers the original
 * link, Copy and the app instead.
 */
export function offers(sourceLink: string): Offers {
  const r = route(sourceLink);
  if (!r) return { kind: needsExpand(sourceLink) ? 'short' : 'unknown' };
  const links = targetsFor(r.source.kind).flatMap((target) => {
    const tpl = target.web ?? target.app;
    return tpl ? [{ target, url: render(tpl, r.payload), app: !target.web }] : [];
  });
  return { kind: 'targets', ...r, links };
}
