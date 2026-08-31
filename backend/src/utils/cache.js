const NodeCache = require('node-cache');

// Standard TTL: 300 seconds (5 minutes), check expired every 60 seconds
const cache = new NodeCache({ stdTTL: 300, checkperiod: 60 });

function getCached(key) {
  return cache.get(key);
}

function setCached(key, data, ttl = 300) {
  return cache.set(key, data, ttl);
}

module.exports = {
  cache,
  getCached,
  setCached
};
