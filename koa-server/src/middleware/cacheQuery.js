const shouldCachePath = require('../redis/shouldCachePath');

module.exports = async (ctx, next) => {
  const {
    query,
    params,
  } = ctx.request;
  const {
    redis,
  } = ctx.state;
  if (!redis) return await next();
  ctx.state.cache = false;
  // only cache GET request
  if (ctx.request.method !== 'GET') return await next();
  // only cache in production
  // if (process.env.NODE_ENV !== 'production') return await next();
  // only cache in whitelist
  const cacheEx = shouldCachePath[ctx.request.path];
  if (!cacheEx) return await next();
  // only cache when no cache-control
  if (ctx.request.headers['cache-control']) return await next();
  if (query.t) return await next();
  // get cache key
  const key = `__cache_query__${ctx.path}${JSON.stringify(query)}${JSON.stringify(params)}`;
  // get cache
  const value = await redis.get(key);
  if (value) {
    ctx.body = JSON.parse(value);
    ctx.status = 200;
    ctx.state.cache = true;
    return;
  }
  await next();
  if (ctx.status === 200) {
    await redis.set(key, JSON.stringify(ctx.body), cacheEx);
  }
};
