# Wrappers are thin; an app may serve one domain or several

A wrapper is a thin container: routing, Expand and hand-off live in the core, so wrappers differ only in their domain, name and look. The core must work both for one app per domain and for one app serving several domains, each with its own share extension (not built yet). So nothing in the core may assume an app has a single domain.
