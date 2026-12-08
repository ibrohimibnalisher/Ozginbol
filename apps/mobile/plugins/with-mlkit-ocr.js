// Ask Google Play services to download the on-device text recognition model
// when the app is installed, so the first label photo works offline at once.
// expo-camera already declares this key with "barcode_ui", so both models are
// listed here and this value replaces the library's one in the merged manifest.
const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

const KEY = "com.google.mlkit.vision.DEPENDENCIES";

module.exports = function withMlkitOcr(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = { ...manifest.$, "xmlns:tools": "http://schemas.android.com/tools" };
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, KEY, "ocr,barcode_ui");
    const item = app["meta-data"].find((m) => m.$["android:name"] === KEY);
    item.$["tools:replace"] = "android:value";
    return cfg;
  });
};
