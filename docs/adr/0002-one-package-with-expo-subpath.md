# One package, `@openwith/core`, with an `/expo` subpath

The pure TypeScript engine and Rulebook are the package root; the native module and the Expo config plugin (share extension target, scheme injection) sit under `@openwith/core/expo`. Static web pages import only the root. Split into separate packages only when a consumer needs the TypeScript without Expo.

## Amendment (2026-12-06): the config plugin is the package's `app.plugin.cjs`

Expo looks up a plugin as `<package>/app.plugin`, so wrappers list `["@openwith/core", { "kinds": [...] }]` and the plugin is `app.plugin.cjs` at the root (CommonJS, since Expo `require`s it). The share extension it adds lives in `expo/targets/share`; the runtime (`useSourceLink`, `takeSourceLink`) stays in `@openwith/core/expo`. Expo, `@bacons/apple-targets` (pinned) and `expo-notifications` are peer dependencies, resolved from the app.
