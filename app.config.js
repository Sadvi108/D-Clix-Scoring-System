// APP_VARIANT=uat builds the UAT-labelled app: "D-CLIX SportScore UAT" with its own app ID and
// link scheme, so it installs next to the main app instead of replacing it, and the UAT server as its
// default. Without it, the main app (app.json) with the live server as its default.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'uat') return { ...config, extra: { ...config.extra, variant: 'live' } };
  return {
    ...config,
    extra: { ...config.extra, variant: 'uat' },
    name: `${config.name} UAT`,
    scheme: `${config.scheme}-uat`,
    ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.uat` },
    android: { ...config.android, package: `${config.android.package}.uat` },
  };
};
