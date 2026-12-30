// Lets the web build be served from a sub-path (GitHub Pages project URL,
// e.g. /vagabond) or from the root of a custom domain. Set EXPO_BASE_URL at
// build time; leave it unset for local dev and custom domains.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    baseUrl: process.env.EXPO_BASE_URL || '',
  },
});
