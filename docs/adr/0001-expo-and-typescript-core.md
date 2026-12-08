# Expo/React Native wrappers with a TypeScript core

Wrappers are built on Expo/React Native, as OpenWith Music is, and all routing logic is TypeScript. One regex engine (JavaScript) then runs the Rulebook on both device and web, so there is no Swift/TS rule implementation to keep in sync. Swift is limited to Share Sheet capture, App Group storage and opening URLs.

## Considered Options

- Native SwiftUI wrappers with a Swift Package: rejected; every source and template would need two implementations that can silently disagree, and Music has no Swift routing code to extract.

_Amended 2026-12-06: the share extension also sends one warm-up request for a listed short link (ADR 0014); it reads no answer, so routing stays in TypeScript._
