// Shim for native builds: return native globals instead of XHR-based polyfill.
// whatwg-fetch's UMD would override global.fetch with XHR which fails in React Native.
exports.fetch = global.fetch;
exports.Headers = global.Headers;
exports.Request = global.Request;
exports.Response = global.Response;
