const Token = require('../package/token/model');
const User = require('../package/account/model');

// 单点登录：设为 true 时同一账号只有最近一次登录签发的 token 有效。
// 校验优先走 Redis（登录时写的 __user_token__<id>），没配 Redis 则查 Token 表。
const singleSession = process.env.SINGLE_SESSION === 'true';

module.exports = async (ctx, next) => {
  const { authorization } = ctx.headers;
  // 没带 token 的请求直接放行，由 permissions-filter 决定该接口是否允许匿名访问
  if (!authorization) return next();

  const token = authorization.substring(7);
  const { user } = ctx;

  // 签名不合法时 auth-decode 已经把 ctx.user 置成 {}，这里 exp 取不到直接拒
  const { exp } = user;
  if (!exp || exp <= Date.now() / 1000) {
    ctx.error(401, 'Login expired, please login again');
    return;
  }

  const account = await User.findById(user._id);
  if (!account) {
    ctx.error(401, 'Account not found');
    return;
  }
  if (account.status === 'inactive') {
    ctx.error(401, 'Account disabled');
    return;
  }

  if (singleSession) {
    let valid = false;
    if (ctx.state.redis) {
      const cached = await ctx.state.redis.get(`__user_token__${user._id}`);
      valid = !!cached && cached === token;
    } else {
      const record = await Token.findOne({
        value: token,
        expiredAt: { $gt: new Date() },
      });
      valid = !!record;
    }
    if (!valid) {
      ctx.error(401, 'Logged in elsewhere, please login again');
      return;
    }
  }

  await next();
};
