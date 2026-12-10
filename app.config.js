// APP_VARIANT=uat builds the UAT-labelled app: "D-CLIX SportScore UAT" with its own app ID and
// link scheme, so it installs next to the main app instead of replacing it. Without it, app.json as is.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'uat') return config;
  return {
    ...config,
    name: `${config.name} UAT`,
    scheme: `${config.scheme}-uat`,
    ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.uat` },
    android: { ...config.android, package: `${config.android.package}.uat` },
  };
};
