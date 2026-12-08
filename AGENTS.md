# OpenWith Core

Open-source core behind the OpenWith suite. Start with `GLOSSARY.md` (use its terms exactly) and `docs/adr/`.

## Layout

- `src/`: the engine (routing, Expand, hand-off, Magic Links); tests sit next to the code (`*.test.ts`).
- `rulebook/<domain>/apps/<app>.json`: the rules, grouped by domain (`maps`), each with examples; `npm run rulebook` builds `rulebook.json` and the share extension's `Info.plist`.
- `expo/`: the app side (`useSourceLink`, capture) and the iOS share extension (`expo/targets/share`); `app.plugin.cjs` is the config plugin.
- `scripts/`: the Rulebook build. `docs/adr/`: decisions.

## Tasks

- **GitHub Issues are the only task list.** Every to-do, bug, rule request and roadmap item is an issue. A follow-up found while working becomes an issue at once.
- **Issues are public:** write them public-safe (no tester names, device details, numbers or private links).
- **Labels:** GitHub's defaults, plus `rule` (Rulebook change), `privacy-review` (contacts a server or changes `expand`), `owner` (owner's to-dos), `later` (parked).
- **Milestones:** one per release, named `<product> X.Y.Z` (strict SemVer, start low: `core 0.1.0`, `maps 0.1.0`); tags `vX.Y.Z`. App build numbers stay out of the name. A release's batch is its milestone.

## Rules

- **Gate:** `npm run check` (Biome + tests) must pass; CI runs it on every pull request. `npm run format` fixes style.
- **Rule changes:** edit `rulebook/<domain>/apps/<app>.json`, then `npm run rulebook`. Never rename or remove a released id (`rulebook/published-ids.json`).
- **Merges:** squash only; the PR title (plain, imperative) is the commit message.
- No generated-by footers or co-author trailers in commits or PRs.
- Docs change in the same commit as the code they describe.
- `docs/private/` is gitignored and never published.
