# Fallback Cascade uses `open()`, not `canOpenURL`

The Target Dispatcher walks the Fallback Cascade with `UIApplication.open`, which needs no `LSApplicationQueriesSchemes` entry. Apps built with the iOS 27 SDK may declare at most 25 entries, counted across the whole merged Info.plist (other plugins' schemes included), and only the first 25 are honoured; `canOpenURL` is deprecated from iOS 27. The config plugin declares only the wrapper's own target schemes, used solely to hide uninstalled apps in the chooser, and the build fails above 25 entries in the merged Info.plist. On the web, installed apps can't be detected, so the Web fallback page offers every target plus Copy.

The cascade's steps are in ADR 0013.

## Consequences

- If `canOpenURL` is removed, or a wrapper has more targets than fit, the chooser falls back to "My apps": the user ticks the apps they use once, and the chooser shows those. Planned, not built.

_Amended 2026-12-06: the cap was 50 (iOS 15–26); the Magic Link step left the device cascade (ADR 0013)._
