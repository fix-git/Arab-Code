// Webpack resolves built-in modules before ordinary aliases. Replace the exact
// import in the two pinned redirect builders before Webpack resolves it.
module.exports = function oauthURL(source) {
  const marker = "const url = require('url');";
  if (source.split(marker).length !== 2) {
    throw new Error("OAuth redirect implementation changed. Review the URL adapter.");
  }
  const adapter = require.resolve("../lib/auth/oauth-redirect.ts");
  return source.replace(marker, () => "const url = require(" + JSON.stringify(adapter) + ");");
};
