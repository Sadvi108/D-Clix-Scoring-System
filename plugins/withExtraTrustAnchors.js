// Android: trust the Sectigo Public Server Authentication Root R46 for this app, next to the
// system roots. The scoring server's certificate chain ends at R46, which Android only ships from
// version 14; older phones refuse the TLS connection and the app shows "No connection to the
// scoring server" while browsers (own root store) still work. Cleartext stays allowed for a
// server on the venue LAN, as before (expo-build-properties usesCleartextTraffic).
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const CERTS = [{ file: 'sectigo_r46.pem', raw: 'sectigo_r46' }];

const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
${CERTS.map((c) => `      <certificates src="@raw/${c.raw}" />`).join('\n')}
    </trust-anchors>
  </base-config>
</network-security-config>
`;

function withFiles(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const res = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
    fs.mkdirSync(path.join(res, 'raw'), { recursive: true });
    fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
    for (const c of CERTS) {
      fs.copyFileSync(path.join(__dirname, 'certs', c.file), path.join(res, 'raw', `${c.raw}.pem`));
    }
    fs.writeFileSync(path.join(res, 'xml', 'network_security_config.xml'), XML);
    return cfg;
  }]);
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return cfg;
  });
}

module.exports = function withExtraTrustAnchors(config) {
  return withManifest(withFiles(config));
};
