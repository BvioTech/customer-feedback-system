const { decodeToken } = require('../../util/jwt');

module.exports = async (ctx, next) => {
  const admins = process.env.ADMINS ? process.env.ADMINS.split(',') : [];
  const { authorization } = ctx.headers;
  let decoded = {};
  let user = {};
  if (authorization) {
    const token = authorization.substring(7);
    decoded = decodeToken(token) || {};
    user = decoded;
  }
  ctx.decoded = decoded;
  ctx.user = user;
  ctx.user.isAdmin = admins.includes(user.username);
  ctx.user.role = user.role || 'user';
  await next();
};
