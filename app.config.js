// Lets the web build be served from a sub-path (e.g. /vagabond) or from the
// root of a domain. Set EXPO_BASE_URL at build time; leave it unset for local
// dev and for tripfork.app.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    baseUrl: process.env.EXPO_BASE_URL || '',
  },
});
