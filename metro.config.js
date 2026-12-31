const { getDefaultConfig } = require('expo/metro-config');
const metroCfg = getDefaultConfig(__dirname);

metroCfg.resolver.assetExts.push('wasm');
metroCfg.resolver.unstable_enablePackageExports = true;
module.exports = metroCfg;