# OpenWith™ Core

Links get trapped in the app that made them: a Google Maps link opens Google Maps, an Apple Maps link opens Apple
Maps. OpenWith Core reads a shared link, works out what it means (a place, a search), and hands it to the app the
user picks, on their device, with no account and no server.

It is the open part of the OpenWith apps: the routing engine, the Rulebook of link formats, and the Expo share
extension. Apps built on it are separate, closed-source wrappers.

The core is not tied to maps. Rules are grouped into domains, each with its own payload kinds, in
`rulebook/<domain>/` (today only `maps`: `place` and `place-search`). A new domain is data, not engine code, as long as
its links can be read without fetching a page ([ADR 0004](docs/adr/0004-sources-and-targets-joined-by-payload-kind.md)).

## Install

Not on npm yet. Pin a release tag:

```sh
npm install github:openwith-app/openwith-core#v0.1.0
```

The package ships TypeScript source: use it through a bundler (Metro, esbuild, Vite), not from plain Node.

## Example

```ts
import { offers } from '@openwith/core';

const o = offers('https://maps.apple.com/?ll=37.8199,-122.4786&q=Golden+Gate+Bridge');
if (o.kind === 'targets') {
  for (const { target, url } of o.links) console.log(target.name, url);
}
// Apple Maps https://maps.apple.com/?ll=37.8199,-122.4786&q=Golden%20Gate%20Bridge
// Google Maps https://www.google.com/maps/search/?api=1&query=37.8199,-122.4786
// …
```

On a device, `routeSourceLink(link, fetch)` also expands listed short links (ADR 0014), and `handOff()` opens the
app, falls back to the web link, or copies the link (ADR 0013). Expo apps add the share extension with the config
plugin: `["@openwith/core", { "kinds": ["place", "place-search"] }]`.

Words used here have one meaning each: see [GLOSSARY.md](GLOSSARY.md). Decisions and their reasons:
[docs/adr/](docs/adr/).

## Non-goals

- No server, accounts, analytics or remote Rulebook: rules ship inside each app build (ADR 0008, ADR 0009).
- No scraping or link lookups beyond the listed short-link hosts (ADR 0014).
- No Android yet. iOS only for now; Android is welcome: open an issue first, since capture works differently there.

## Stability

0.x: the API and the Rulebook schema may change in any minor release (strict SemVer, ADR 0009). Rule ids are
stable once released: they are deprecated, never renamed or removed.

## Contributing

Rule requests and bug reports are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Issues get a first reply within
7 days.

## How this is built

Built with an AI coding assistant. Every change is reviewed by the maintainer, tested in CI, and decisions are
recorded in `docs/adr/`.

## License

[MIT](LICENSE), for the code and the Rulebook. "OpenWith" is a trademark: see [TRADEMARKS.md](TRADEMARKS.md).
