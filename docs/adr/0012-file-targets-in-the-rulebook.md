# File formats are Targets, written by built-in serializers

A Target may name a file format (`"file": "gpx"`) instead of URL templates. The engine ships one serializer per format, written in TypeScript and reviewed like any core code; the Rulebook only picks one. This keeps ADR 0005's rule (no contributor code) while letting a place reach apps with no URL scheme, such as hiking and GPS apps, through the iOS share sheet. A `file` target accepts only payload kinds its serializer supports (`gpx`: `place`; never `place-search`). A serializer treats payload text as hostile: the GPX place name loses control and bidi-override characters and leading dots, and is capped at 100 characters.

## Considered Options

- .gpx as a wrapper feature outside the Rulebook: rejected; every wrapper would re-implement it, and the chooser would need a second kind of row that the Rulebook can't describe.
- XML templates with `{field}` placeholders: rejected; templates are URI-encoded (ADR 0005) and XML needs XML escaping, so a template language would grow filters.

## Consequences

- Schema change, so a major version bump (ADR 0009), done before anything ships.
- The device sends the file through the share sheet; the Web fallback page doesn't offer it yet.
