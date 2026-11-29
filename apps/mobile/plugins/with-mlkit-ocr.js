// Ask Google Play services to download the on-device text recognition model
// when the app is installed, so the first label photo works offline at once.
const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

module.exports = function withMlkitOcr(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, "com.google.mlkit.vision.DEPENDENCIES", "ocr");
    return cfg;
  });
};
