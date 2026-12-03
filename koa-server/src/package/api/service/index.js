const Model = require('../model');
const log = require('../../../../util/log');

/** 去掉结尾的斜杠，保证登记和比对用的是同一种写法 */
function normalizePath(path) {
  const lastIndex = path.lastIndexOf('/');
  if (lastIndex === path.length - 1) return path.substring(0, path.length - 1);
  return path;
}

/** 一条路由在 Api 表里的唯一标识 */
function apiKey(method, path) {
  return `${method} ${normalizePath(path)}`;
}

/**
 * 登记一条路由到 Api 表（启动时由 src/controller.js 调用）。
 * @returns 该路由的 key，供 pruneOrphanApis 比对；参数不合法时返回 null
 */
async function recordMappingApi({
  path, method, model, index = 0, actionName, name, description,
} = {}) {
  if (!path || !method) return null;
  const normalized = normalizePath(path);
  const record = await Model.findOne({ path: normalized, method });
  if (!record) {
    await new Model({
      path: normalized,
      method,
      model,
      index,
      name,
      description,
      actionName,
      auth: normalized.indexOf('login') !== -1 ? 0 : 2,
    }).save();
  } else {
    const patch = {};
    if (record.name !== name) patch.name = name;
    if (record.actionName !== actionName) patch.actionName = actionName;
    if (record.description !== description) patch.description = description;
    // 之前被标记过、这次又注册回来了，取消标记
    if (record.deprecated) patch.deprecated = false;
    if (Object.keys(patch).length) {
      await Model.findByIdAndUpdate(record._id, patch).exec();
    }
  }
  return apiKey(method, normalized);
}

/**
 * 把库里已经没有对应路由的 Api 记录标记为 deprecated。
 * 路径改名、模块被 -disable 之后，旧记录会留在库里干扰权限配置，这里统一标出来。
 * 只标记不删除 —— Right 表引用着这些 id，删了会留下悬空授权。
 */
async function pruneOrphanApis(registeredKeys = []) {
  const alive = new Set(registeredKeys);
  const all = await Model.find({}, 'path method deprecated');

  const orphanIds = [];
  const revivedIds = [];
  all.forEach((api) => {
    const isAlive = alive.has(apiKey(api.method, api.path));
    if (!isAlive && !api.deprecated) orphanIds.push(api._id);
    if (isAlive && api.deprecated) revivedIds.push(api._id);
  });

  if (orphanIds.length) {
    await Model.updateMany({ _id: { $in: orphanIds } }, { deprecated: true });
    log.warn(`Api 表有 ${orphanIds.length} 条记录已无对应路由，已标记 deprecated（不会再参与鉴权）`);
  }
  if (revivedIds.length) {
    await Model.updateMany({ _id: { $in: revivedIds } }, { deprecated: false });
    log.info(`Api 表有 ${revivedIds.length} 条记录恢复注册，已取消 deprecated 标记`);
  }
  return { deprecated: orphanIds.length, revived: revivedIds.length };
}

module.exports = {
  recordMappingApi,
  pruneOrphanApis,
  normalizePath,
};
