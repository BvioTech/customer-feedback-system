module.exports = async (ctx, next) => {
  for (const i in ctx.query) {
    if (i.includes('[]')) {
      const prop = i.substring(0, i.length - 2);
      ctx.query[prop] = ctx.query[i];
    }
  }
  await next();
};
