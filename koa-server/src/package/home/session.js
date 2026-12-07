const Account = require('../account/model');
const Role = require('../role/model');
const Token = require('../token/model');
const jwt = require('../../../util/jwt');

function getIp(ctx) {
  // get ip
  let ip = ctx.request.headers['x-forwarded-for'] || ctx.request.headers['x-real-ip'];
  // get ip from header
  if (!ip) {
    ip = ctx.request.ip;
  }
  // convert ip
  if (ip.indexOf('::ffff:') === 0) {
    ip = ip.substr(7);
  }
  return ip;
}

module.exports = async function createSession(ctx, account) {
  if (account.status === 'pending') {
    ctx.error(400, '账号等待审核中，请联系管理员');
    return;
  }
  if (account.status === 'inactive') {
    ctx.error(400, '账号已停用');
    return;
  }
  // 能不能登录后台由 Role 表说了算，不再维护一份硬编码白名单
  const roleRecord = await Role.findOne({ name: account.role });
  if (!roleRecord) {
    ctx.error(400, `账号角色 "${account.role}" 未在角色表中定义`);
    return;
  }
  if (roleRecord.canLoginAdmin === false) {
    ctx.error(400, '该角色不允许登录后台');
    return;
  }
  const token = jwt.genToken({
    username: account.username,
    name: account.name,
    _id: account._id,
    role: account.role,
  });
  const ip = getIp(ctx);
  const obj = await Account.findByIdAndUpdate(account._id, {
    loginDate: new Date(),
    loginIp: ip,
    loginSource: 'web',
  }, { returnDocument: 'after' });
  // store token on redis
  if (ctx.state.redis) {
    const { redis } = ctx.state;
    const key = `__user_token__${account._id}`;
    await redis.set(key, token, 60 * 60 * 24 * 30);
  }
  // store token on db
  await Token.deleteMany({
    user: account._id,
  });
  const tokenModel = new Token({
    value: token,
    user: account._id,
    expiredAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
  });
  await tokenModel.save();
  ctx.success({
    ...obj.toObject(),
    token,
  });
};
