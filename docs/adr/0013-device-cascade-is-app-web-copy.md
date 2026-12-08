# On device, the Fallback Cascade is app → web → copy

The Target Dispatcher tries the target's app link, then its web link, then copies the **source link** to the clipboard and says which app to paste it into. The Magic Link is not a cascade step: it exists to share a link with someone else, and the Web fallback page it opens is the cascade for people without the app.

An https link always opens (Safari exists), so for a target with a web link the steps after it never run. Copy is for app-only targets (e.g. Organic Maps) whose app is missing. Copying the source link, not the target's link, means the user can paste it anywhere, including back into OpenWith.

## Considered Options

- App → web → Magic Link → copy (the original ADR 0007): rejected; opening our own page on device adds a step that can only show the same choices again.
- Copy the target's rendered link: rejected; an `om://` link pasted into a browser or chat is useless.

## Consequences

- Amends ADR 0007 and the glossary's Fallback Cascade.
- `handOff` resolves to `'app' | 'web' | 'copy' | 'file'`, so the app can say what happened ("Copied. Paste it in Organic Maps").
