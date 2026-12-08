# Expand contacts only short-link hosts listed in the Rulebook

On device, Expand requests a URL only if it matches an `expand` entry, at most 3 requests per source link. Each redirect's `Location` is read, never its body, and routed against `sources`; a `Location` that isn't itself a listed short link is read but never requested. So the `expand` list is the complete list of servers OpenWith ever contacts, and it is public.

Live tests of 16 map services (2026-12-06) found every short link puts everything readable in its first redirect; going further only reaches consent walls, cookies and full pages, never more coordinates. Following any host would let a link's author log every OpenWith user who opens it, and could reach devices on the user's own network.

## Considered Options

- One request only: rejected; Mapy's short link takes two, and a fix would need code, not a rule.
- Up to 5 hops to any host: rejected; the Rulebook can't read an unknown host's URL anyway, so it adds exposure and no conversions.
- Reading the page (as GeoShare does): rejected; it breaks ADR 0003 and the privacy promise.

## Consequences

- Requests: GET (some hosts 404 a HEAD), `redirect: 'manual'` (Expo SDK 54+), `credentials: 'omit'`, no Referer, an honest user agent, https only, time-limited (see the amendment below). Any other answer means "unreachable", with no retry.
- A `Location` to a Google consent host (`consent.google.` + a country domain: `.com`, `.de`, `.co.uk`, `.com.br`; not look-alikes such as `consent.google.evil.com`) is not requested; its `continue=` parameter is routed instead. If an EU test shows the short-link host itself serving the consent page, the fallback is one fixed "reject all" consent cookie for Google short links only, with a `privacy-review` issue and a privacy-policy line.
- Adding an `expand` entry needs `privacy-review`; each entry names its hosts as literal `prefixes` (a host, optionally with a fixed path) plus a `path` regex, and the engine builds `^https?://<prefix>/(?:<path>)`, so an entry can't match any other host (it replaced a test that read hosts out of hand-written patterns, which a top-level `|` got around).
- Links that only a page can resolve (Naver, Kakao, Baidu, 2GIS, Apple place-ID-only links) are unsupported in Tier 1.

## Amendment (2026-12-06): slow first requests

A new `maps.apple/p/…` link often takes ~6 s on its first request and ~30 ms after (measured on 19 links, still warm an hour later). An app that looks hung is a dead app, so:

- **Warm at capture.** The share extension sends the same first request as soon as it saves the link (listed patterns only, https, no cookies, no redirect followed, the same User-Agent) and ignores the answer. The wait overlaps with the user reading and tapping the notification. A request cut off early still warmed its link in a test. `npm run rulebook` writes the patterns into the extension's Info.plist.
- **Same-app shortcut.** An `expand` entry may name `opensIn`, the target whose app opens the short link as it is; when the user's choice is that app, the wrapper hands over the source link at once (`opensAsIs`).
- **Slow isn't failure.** From 3 s the wrapper says "Still loading…" and offers "Open original link". Requests now end at 8 s each, 10 s in all, and only then report unreachable.
