# The Rulebook is data only, and examples are its tests

Rules are JSON: ECMAScript regexes with named groups (`i` flag only) and templates with `{field}` placeholders that are always URI-component-encoded. No filters until a real target needs one, and never contributor code. Every source carries `examples: [{input, expect}]`; CI fails a source whose examples don't match, and any example that matches more than one source, so sources never overlap and file order never matters. Tier 2 resolvers (server or platform APIs) are code, not rules.

## Considered Options

- Template filters or a JS hook: rejected; a schema that describes logic grows into a programming language, and running contributor code breaks the trust the open core exists to earn.
- First-match-wins ordering: rejected; contributors could break each other's rules by placement.

## Amendment (2026-12-07): one file per app

Rules live in `rulebook/<domain>/apps/<app>.json` (that app's `expand`, `sources` and `targets`); `rulebook/<domain>/domain.json` holds the domain's kinds and app order, which sets target order, and `rulebook/index.json` the version and domain order (domains: ADR 0004). `npm run rulebook` joins them into `rulebook.json`, the file wrappers and web pages import; a test fails if it is stale. Rule PRs then touch one small file and rarely conflict. Ids are public API: wrappers store them as defaults, so `rulebook/published-ids.json` lists every released id and a test fails if one disappears.
