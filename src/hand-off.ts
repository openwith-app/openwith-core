import { type Payload, render, type Target } from './rulebook.ts';

export interface File {
  name: string;
  type: string;
  content: string;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A place name from a shared link, safe for XML and a file name: no control, noncharacter or bidi-override
 * characters (invalid XML, or a file name that shows a fake extension), no leading dots, at most 100 characters.
 */
const clean = (name = '') =>
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters is the point
  Array.from(name.replace(/[\u0000-\u001f\u007f-\u009f\ufffe\uffff\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^\.+/, ''))
    .slice(0, 100)
    .join('');

/** One GPX 1.1 waypoint for a place. */
export function gpx({ lat, lng, name: raw }: Payload): File {
  const name = clean(raw);
  const label = name ? `<name>${xml(name)}</name>` : '';
  return {
    name: `${(name || 'Place').replace(/[/\\:]/g, '-')}.gpx`,
    type: 'application/gpx+xml',
    content:
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="OpenWith" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      `  <wpt lat="${xml(lat)}" lon="${xml(lng)}">${label}</wpt>\n` +
      '</gpx>\n',
  };
}

/** Built-in serializers a `file` target may name (ADR 0012), with the payload kinds each can write. */
export const files: Record<'gpx', { kinds: string[]; write: (payload: Payload) => File }> = {
  gpx: { kinds: ['place'], write: gpx },
};

export type HandedOff = 'app' | 'web' | 'copy' | 'file';

/**
 * Hands one payload to one target, walking the device Fallback Cascade (ADR 0013): the app, then its web
 * link, then copying the source link. A file target is written and shared instead (ADR 0012).
 * `open` resolves false (or throws) when nothing opened the URL.
 */
export async function handOff(
  target: Target,
  payload: Payload,
  sourceLink: string,
  open: (url: string) => Promise<boolean>,
  copy: (text: string) => Promise<void>,
  shareFile: (file: File) => Promise<void>,
): Promise<HandedOff> {
  if (target.file) {
    await shareFile(files[target.file].write(payload));
    return 'file';
  }
  const tryOpen = (tpl?: string) => (tpl ? open(render(tpl, payload)).catch(() => false) : false);
  if (await tryOpen(target.app)) return 'app';
  if (await tryOpen(target.web)) return 'web';
  await copy(sourceLink);
  return 'copy';
}
