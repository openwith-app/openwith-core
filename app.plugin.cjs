// withOpenWith: the Expo config plugin for a wrapper (ADR 0002, ADR 0006, ADR 0007). In app.json:
//   "plugins": [["@openwith/core", { "kinds": ["place", "place-search"] }]]
// Adds the share extension (via @bacons/apple-targets), the App Group group.<bundle id> on both targets,
// and the wrapper's target schemes; fails the build above 25 LSApplicationQueriesSchemes in the final Info.plist.
const fs = require('node:fs');
const path = require('node:path');
const rulebook = require('./rulebook.json');

const CAP = 25;

function capped(schemes) {
  if (schemes.length > CAP)
    throw new Error(
      `[openwith] ${schemes.length} LSApplicationQueriesSchemes; iOS 27 honours at most ${CAP} (ADR 0007): ${schemes.join(', ')}`,
    );
  return schemes;
}

/** The schemes already declared, then each app scheme of the Rulebook's targets of these kinds, once. */
function querySchemes(existing, kinds) {
  const ours = rulebook.targets
    .filter((t) => kinds.includes(t.kind) && t.app)
    .map((t) => t.app.match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase())
    .filter(Boolean);
  return capped([...new Set([...existing, ...ours])]);
}

function withOpenWith(config, { kinds } = {}) {
  if (!Array.isArray(kinds) || kinds.length === 0) throw new Error('[openwith] withOpenWith needs { kinds: [...] }');
  const projectRoot = config._internal.projectRoot;
  // Peer dependencies resolve from the app, not from this package (a git or file: install has no node_modules of its own).
  const fromApp = (id) => require(require.resolve(id, { paths: [projectRoot] }));
  const { withEntitlementsPlist, withInfoPlist, withFinalizedMod } = fromApp('expo/config-plugins');
  const withTargetsDir = fromApp('@bacons/apple-targets/app.plugin');
  const group = `group.${config.ios.bundleIdentifier}`;

  config = withEntitlementsPlist(config, (c) => {
    const key = 'com.apple.security.application-groups';
    c.modResults[key] = [...new Set([...(c.modResults[key] ?? []), group])];
    return c;
  });
  config = withInfoPlist(config, (c) => {
    c.modResults.LSApplicationQueriesSchemes = querySchemes(c.modResults.LSApplicationQueriesSchemes ?? [], kinds);
    return c;
  });
  // Other plugins may add schemes after ours, so count what was actually written.
  config = withFinalizedMod(config, [
    'ios',
    (c) => {
      const plist = fromApp('@expo/plist').default;
      const file = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName, 'Info.plist');
      capped(plist.parse(fs.readFileSync(file, 'utf8')).LSApplicationQueriesSchemes ?? []);
      return c;
    },
  ]);
  return withTargetsDir(config, { root: path.relative(projectRoot, path.join(__dirname, 'expo/targets')) });
}

module.exports = withOpenWith;
module.exports.querySchemes = querySchemes;
