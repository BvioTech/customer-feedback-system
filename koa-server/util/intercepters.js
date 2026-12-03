const admins = process.env.ADMINS ? process.env.ADMINS.split(',') : [];
function isAdmin(ctx, throwError = true) {
  if (ctx.user.role === 'admin') {
    return true;
  }
  if (admins.includes(ctx.user.username)) {
    return true;
  }
  // 这里原来抛 401，会让前端把「无权限」当成「登录过期」，直接把人踢回登录页。
  // 权限不足应该是 403。
  if (throwError) ctx.throw(403, '需要管理员权限');
  return false;
}
async function isMine(ctx, model, field = 'createdBy', _id = '') {
  const { user } = ctx;
  if (!_id) {
    _id = ctx.params.id || ctx.request.body._id;
  }
  const item = await model.findById(_id);
  if (!item) {
    ctx.throw(404);
  }
  if (item[field].toString() !== user._id.toString()) {
    ctx.throw(403, '只能操作自己的数据');
  }
}
async function userByOwnOrAdminGetAll(ctx, field = 'user') {
  // 这里必须传 false：默认参数会在非管理员时直接抛 403，下面的降级分支永远走不到
  const _isAdmin = isAdmin(ctx, false);
  const { user } = ctx;
  if (!_isAdmin) {
    ctx.query[field] = user._id;
  }
  if (!user.role) {
    ctx.throw(401);
  }
}
/**
 * 取当前登录用户（auth-decode 已经把 token 解到 ctx.user 上）。
 * form 模块一直在调这个函数，但它此前并不存在，三个接口一调就抛
 * `intercepters.authentication is not a function`。
 *
 * @param {Boolean} throwError 未登录 / 角色不符时是否抛错，默认 true
 * @param {String}  requireType 需要的角色名（对应 Role.name），admin 始终放行
 * @returns 登录用户对象；不满足条件且 throwError=false 时返回 null
 */
async function authentication(ctx, { throwError = true, requireType = '' } = {}) {
  const { user } = ctx;
  if (!user || !user._id) {
    if (throwError) ctx.throw(401, '请先登录');
    return null;
  }
  if (requireType && user.role !== requireType && !isAdmin(ctx, false)) {
    if (throwError) ctx.throw(403, `需要 ${requireType} 角色`);
    return null;
  }
  return user;
}

function isLogin(ctx) {
  if (!ctx.user) {
    ctx.throw(401);
  }
}
module.exports = {
  authentication,
  isAdmin,
  isMine,
  userByOwnOrAdminGetAll,
  isLogin,
};
