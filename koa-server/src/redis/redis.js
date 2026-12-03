const REDIS = require('ioredis');
const logger = require('../../util/log');

function uuid() {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// single instance redis class
class Redis {
  constructor({ key_prefix } = {}) {
    this.key_prefix = key_prefix || '';
  }

  getInstance() {
    if (this.instance == null) {
      if (!process.env.REDIS_URL) this.instance = false;
      else {
        try {
          this.redis = new REDIS(process.env.REDIS_URL);
          this.instance = this;
          logger.info('redis connect success');
        } catch (error) {
          this.instance = false;
        }
      }
    }
    return this.instance;
  }

  async get(key) {
    return this.redis.get(`[${this.key_prefix}]${key}`);
  }

  async set(key, value, expire) {
    if (expire) return this.redis.set(`[${this.key_prefix}]${key}`, value, 'EX', expire);
    return this.redis.set(`[${this.key_prefix}]${key}`, value);
  }

  async del(key) {
    return this.redis.del(`[${this.key_prefix}]${key}`);
  }

  async locker(lock) {
    const lockKey = `lock:${lock}`;
    const id = uuid();
    const _lock = await this.redis.set(lockKey, id, 'EX', 300, 'NX');
    return _lock === 'OK' ? id : false;
  }

  async unlocker(lock, id) {
    const lockKey = `lock:${lock}`;
    const _lock = await this.redis.get(lockKey);
    if (_lock === id) {
      await this.redis.del(lockKey);
    }
    return _lock === id;
  }
}

module.exports = Redis;
