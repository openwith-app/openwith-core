import data from '../rulebook.json' with { type: 'json' };
import { type Expand, expandPattern } from './expand-pattern.ts';

export { type Expand, expandPattern } from './expand-pattern.ts';

export type Payload = Record<string, string>;
export interface Kind {
  required: string[];
  optional?: string[];
}
export interface Source {
  id: string;
  kind: string;
  pattern: string;
  examples: { input: string; expect: Payload }[];
}
export interface Target {
  id: string;
  name: string;
  kind: string;
  app?: string;
  web?: string;
  /** A built-in serializer (ADR 0012); such a target has no app or web link. */
  file?: 'gpx';
  docs: string;
}
export interface Rulebook {
  version: number;
  kinds: Record<string, Kind>;
  expand: Expand[];
  sources: Source[];
  targets: Target[];
}

export const SUPPORTED_VERSION = 1;
export const rulebook = data as Rulebook;
if (rulebook.version !== SUPPORTED_VERSION) throw new Error(`Rulebook version ${rulebook.version} is not supported`);

export const compile = (pattern: string) => new RegExp(pattern, 'i');
const sources = rulebook.sources.map((s) => [s, compile(s.pattern)] as const);
const expanders = rulebook.expand.map((e) => [e, compile(expandPattern(e))] as const);

function decode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

/** True for a short link: expand it on device (ADR 0014) and route each redirect. */
export const needsExpand = (url: string) => expanders.some(([, r]) => r.test(url.trim()));

/** True when a query key appears twice: apps read the first value, patterns may read the last. */
function repeatsKey(url: string): boolean {
  try {
    const keys = [...new URL(url).searchParams.keys()];
    return new Set(keys).size !== keys.length;
  } catch {
    return false;
  }
}

/**
 * Matches a source link to its source and reads the payload. Sources never overlap (rulebook.test.ts), so order is
 * irrelevant. A link that repeats a query key routes to nothing, so one link can't mean two places.
 */
export function route(url: string): { source: Source; payload: Payload } | null {
  if (repeatsKey(url.trim())) return null;
  for (const [source, re] of sources) {
    const m = re.exec(url.trim());
    if (!m) continue;
    const payload: Payload = {};
    for (const [k, v] of Object.entries(m.groups ?? {})) if (v) payload[k] = decode(v);
    if (Math.abs(Number(payload.lat)) > 90 || Math.abs(Number(payload.lng)) > 180) return null; // off the globe
    return { source, payload };
  }
  return null;
}

export const targetsFor = (kind: string) => rulebook.targets.filter((t) => t.kind === kind);

/** Fills {field} placeholders; values are always URI-component-encoded, absent ones render empty. */
export const render = (template: string, payload: Payload) =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(payload[k] ?? ''));

/** The URL scheme of a target's app template, e.g. "comgooglemaps". */
export const scheme = (t: Target) => t.app?.match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase();

/**
 * True when `target`'s app opens this short link itself (an Apple Maps link in Apple Maps, any kind),
 * so the wrapper can hand over the source link at once instead of waiting for Expand.
 */
export function opensAsIs(sourceLink: string, target: Target): boolean {
  const entry = expanders.find(([, r]) => r.test(sourceLink.trim()))?.[0];
  const home = entry?.opensIn && rulebook.targets.find((t) => t.id === entry.opensIn);
  return !!home && !!target.app && scheme(home) === scheme(target);
}
