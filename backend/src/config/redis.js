const Redis = require('ioredis');

let client = null;
let isReady = false;
let warnedOnce = false;

function initRedis() {
  const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy(times) {
      if (times > 2) return null;
      return Math.min(times * 200, 1000);
    }
  });

  client.on('ready', () => {
    isReady = true;
    console.log('Redis connected');
  });

  client.on('error', (err) => {
    isReady = false;
    if (!warnedOnce) {
      warnedOnce = true;
      console.warn(`Redis unavailable (${err.message}), running without cache`);
    }
  });

  client.on('end', () => {
    isReady = false;
  });
}

async function getCache(key) {
  if (!isReady || !client) return null;
  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function setCache(key, value, ttlSeconds = 120) {
  if (!isReady || !client) return;
  try {
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // ignore cache write failure
  }
}

async function invalidateByPrefix(prefix) {
  if (!isReady || !client) return;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // ignore cache invalidation failure
  }
}

function getRedisStatus() {
  return isReady ? 'connected' : 'fallback';
}

module.exports = {
  initRedis,
  getCache,
  setCache,
  invalidateByPrefix,
  getRedisStatus
};
