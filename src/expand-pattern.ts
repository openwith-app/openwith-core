// No Rulebook import: npm run rulebook uses this before rulebook.json is rebuilt.
export interface Expand {
  id: string;
  /** Literal host, optionally with a fixed path (`goo.gl/maps`): the only servers this entry lets the app contact. */
  prefixes: string[];
  /** A regex for the rest of the path, after the prefix and its `/`. */
  path: string;
  /** The target whose app opens this short link as it is, so Expand can be skipped. */
  opensIn?: string;
  examples: string[];
}

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The pattern for an expand entry, built so it can match no host but its prefixes (ADR 0014): each prefix is
 * literal and the path stays inside its own group, so it must be a valid regex on its own.
 */
export function expandPattern({ id, prefixes, path }: Expand): string {
  for (const p of prefixes)
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[\w.~-]+)*$/i.test(p)) throw new Error(`${id}: prefix "${p}" must be a literal host[/path]`);
  try {
    new RegExp(path);
  } catch {
    throw new Error(`${id}: path must be a regex on its own`);
  }
  const host = prefixes.length === 1 ? literal(prefixes[0]) : `(?:${prefixes.map(literal).join('|')})`;
  return `^https?://${host}/(?:${path})`;
}
