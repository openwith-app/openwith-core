# Contributing

Thanks for helping. Please read this first: it keeps reviews short.

**Setup:** Node 22.18 or newer, then `npm install`.

- **Open an issue before changing the engine** (`src/`, `expo/`), so we agree on the change before you write it.
  Rule changes can go straight to a pull request.
- **Rules** live in `rulebook/<domain>/apps/<app>.json`. Each new source needs matching and non-matching example URLs. Run
  `npm run rulebook` after editing. Released rule ids are never renamed or removed (`rulebook/published-ids.json`).
  A change to `expand` (which servers the app may contact, listed as plain `prefixes`) gets a privacy review.
- **Run `npm run check`** (Biome, types, tests) before you push; `npm run format` fixes style.
- **Use the words in [GLOSSARY.md](GLOSSARY.md)**; larger decisions get an ADR in `docs/adr/`.
- **Disagree with a decision?** Open an issue proposing an amendment to its ADR: ADRs record why, so the reasons
  are what to argue with. The privacy promises (ADR 0008, 0009, 0014) and no contributor code (ADR 0005) are the
  hardest to change.
- **AI tools are fine.** Say so in a sentence in the pull request description (not a generated-by footer or co-author
  trailer), and own the change: you can explain every line.
- Contributions are accepted under the [MIT license](LICENSE) (inbound = outbound). Merging is not guaranteed:
  a change has to fit the project's direction and be maintainable by one person.
- Be kind: [Code of Conduct](CODE_OF_CONDUCT.md).
