# Sources and targets joined by payload kind

The Rulebook does not hold source→target pairs. A source turns a source link into a typed payload (e.g. `place {lat, lng, name?}`) via named regex captures; a target declares which payload kind it accepts and a URL template. Adding a target makes it reachable from every source of that kind: N+M rules instead of N×M.

## Amendment (2026-12-08): domains own kinds

Kinds are grouped into domains (`maps`: `place`, `place-search`); a wrapper serves one or more (ADR 0011). A domain is a folder, `rulebook/<domain>/`, with its kinds and app order in `domain.json` and one file per app in `apps/`; each kind belongs to exactly one domain, and the build fails otherwise. A new domain is data, not engine code: its kinds, sources and targets, unless it needs a new file format (ADR 0012) or has to read a page (ADR 0003). Propose one in an issue first: its kinds become public names.
