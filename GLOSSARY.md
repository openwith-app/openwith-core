# OpenWith Core

The open-source core behind the OpenWith suite: it turns a link the user shares into a hand-off to an app or file of their choosing, on their device, with no OpenWith account.

## Links and rules

**Source link**:
The link a user shares into OpenWith, as it came from the app that trapped it.
_Avoid_: input URL, incoming link

**Payload**:
What a source link means, independent of any app: a place, a song, an article.
_Avoid_: data, entity, item

**Payload kind**:
The type of a payload (e.g. `place`), which is the only thing sources and targets agree on.
_Avoid_: content type, category

**Place search**:
The payload kind `place-search {query}`: a name and address with no coordinates, which the target app has to search for. Less exact than a `place`, and the chooser says so ("Search for…").
_Avoid_: fuzzy place, address lookup

**Source**:
A rule that recognises one family of source links and reads a payload out of them.
_Avoid_: parser, matcher, input rule

**Target**:
A rule describing one app or file format that can receive a payload of a given kind.
_Avoid_: destination, output, handler

**Rulebook**:
The shared, versioned collection of every source and target.
_Avoid_: config, rules file, registry

**Domain**:
A group of payload kinds and their rules, such as `maps` (`place` and `place-search`). A wrapper serves one or more domains. Each kind belongs to exactly one domain; its rules live in `rulebook/<domain>/`.
_Avoid_: category, vertical, app (an app is a source or target)

**Example**:
A source link paired with the payload it must yield; every source carries its examples.
_Avoid_: fixture, test case

**Short link**:
A source link that holds no payload itself and only redirects to one that does.
_Avoid_: shortened URL, redirect link

**Expand**:
Reading a short link's redirects, one at a time, until one routes to a source, without reading any page. Only short links listed in the Rulebook are ever requested.
_Avoid_: unshorten, resolve

## Tiers

**Stateless Router**:
A Tier 1 utility: every payload is read from the source link itself, never from a fetched page or file. It keeps no history and no server state; it may remember a default target.
_Avoid_: link converter, redirector

**Payload Resolver**:
A Tier 2 utility: the payload must be fetched before it can be handed off.
_Avoid_: importer, scraper, converter

**Canonical Manifest**:
The single normalised form a Payload Resolver turns any multi-item payload into before handing it off.
_Avoid_: export format, intermediate representation

## Hand-off

**Capture**:
Receiving a source link from the Share Sheet and keeping it for the app; capture never opens anything.
_Avoid_: import, intake

**Router**:
The part that matches a source link to a source and lists the targets that accept its payload.
_Avoid_: resolver, dispatcher

**Target Dispatcher**:
The part that hands one payload to one chosen target, walking the fallback cascade.
_Avoid_: opener, launcher

**Fallback Cascade**:
The ordered ways of reaching a target, each tried only when the one before fails. On device: the app itself, the target's web link, then copying the source link. On the Web fallback page: the web link, an app button for app-only targets, and Copy.
_Avoid_: fallback chain, retry

**Default target**:
The target a user chose to always use for a payload kind, so the chooser is skipped.
_Avoid_: preferred app, favourite

**Zero-Auth Handoff**:
A hand-off that needs no OpenWith account and no sign-in registered by OpenWith. A key the user brings for their own server is allowed and never leaves the device.
_Avoid_: no-login, anonymous mode

**Magic Link**:
A source link wrapped in an OpenWith web address, so anyone can open it in any browser, or in the app when installed.
_Avoid_: share link, deep link, landing page

**Web fallback page**:
The page a Magic Link opens when the app is not installed, offering every target that accepts the payload.
_Avoid_: landing page, web app

## Distribution

**Wrapper**:
An app built on the core that serves one or more domains, each behind its own Share Sheet entry.
_Avoid_: client, shell, skin

**Suite**:
All OpenWith wrappers and their web fallback pages, published under one developer.
_Avoid_: network, family, portfolio
