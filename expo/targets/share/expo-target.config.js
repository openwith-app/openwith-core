// The share extension (@bacons/apple-targets): bundle id <app>.share, shown in the share sheet under the app's name.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'share',
  name: config.name,
  frameworks: ['UIKit', 'UniformTypeIdentifiers', 'UserNotifications'],
  entitlements: { 'com.apple.security.application-groups': [`group.${config.ios.bundleIdentifier}`] },
});
