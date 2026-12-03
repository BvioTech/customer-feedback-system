module.exports = function (obj = {}) {
  return async (ctx, next) => {
    const keys = Object.keys(obj);
    keys.forEach((key) => {
      ctx.state[key] = obj[key];
    });
    await next();
  };
};
