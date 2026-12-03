const apiAccessConfig = require('../../config/apiAccessConfig');

const ApiModel = require('../package/api/model');
const RightModel = require('../package/right/model');
const RoleModel = require('../package/role/model');

/**
 * 取角色自带的权限集合。
 * token 里的 role 目前是字符串（Account.role 的枚举值），之前直接对字符串解构
 * `const { permission = [] } = decoded.role` 永远拿到空数组，Role.permission 形同虚设。
 */
async function getRolePermission(role) {
  if (!role) return [];
  if (typeof role === 'object') return role.permission || [];
  const doc = await RoleModel.findOne({ name: role });
  return (doc && doc.permission) || [];
}

function mapMethod(method) {
  switch (method) {
    case 'GET':
      return 'read';
    case 'POST':
      return 'create';
    case 'PUT':
      return 'update';
    case 'DEL':
      return 'delete';
    default:
      return 'none';
  }
}

module.exports = async (ctx, next) => {
  const { request, decoded } = ctx;
  const { url, method } = request;
  const bypass = apiAccessConfig.validateURLandMethod(ctx);
  if (bypass) {
    await next();
    return;
  }
  const model = url.split('?')[0].split('/')[1];
  const listedApis = await ApiModel
    .find({ model, method, deprecated: { $ne: true } })
    .sort({ index: 1 });
  if (!listedApis.length) {
    await next();
    return;
  }
  let api = null;
  listedApis.forEach((_api) => {
    const apiPath = _api.path.split('/');
    const pattern = apiPath.map((e) => (e.indexOf(':') === -1 ? e : '\\w*')).join('/');
    const regexp = new RegExp(`^${pattern}$`);
    if (regexp.test(url.split('?')[0])) api = _api;
  });
  if (!api) {
    await next();
    return;
  }
  // allow anonymous access
  if (api.auth === 0) {
    await next();
    return;
  }
  if (!decoded._id) {
    ctx.error(401, 'API Authentication Error');
    return;
  }
  // allow member access
  if (api.auth === 2) return await next();
  // need to check if the user has the right to access the api
  const right = await RightModel.find({ user: decoded._id, api: api._id });
  if (right.length) return await next();
  // check if the user has the default access
  const permission = await getRolePermission(decoded.role);
  const methodAlias = mapMethod(method);
  if (permission.find((e) => e === methodAlias)) return await next();
  ctx.error(403, 'Forbidden');
};
