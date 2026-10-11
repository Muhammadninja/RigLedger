// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Redirect whatwg-fetch to a shim that re-exports the native fetch globals.
// Without this, @supabase/supabase-js loads the XHR-based polyfill which
// fails in React Native with "Network request failed".
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'whatwg-fetch': path.resolve(__dirname, 'shims/whatwg-fetch.js'),
};

module.exports = config;
