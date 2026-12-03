const dayjs = require('dayjs');
const Model = require('../model');

function translateMethod(method) {
  switch (method) {
    case 'GET':
      return '查询';
    case 'POST':
      return '新增';
    case 'PUT':
      return '修改';
    case 'DELETE':
      return '删除';
    default:
      return '请求';
  }
}

function translateModel(model) {
  switch (model) {
    case '':
      return '基础接口';
    case 'account':
      return '账号';
    case 'customer':
      return '客户';
    case 'dict':
      return '字典';
    case 'log':
      return '日志';
    case 'role':
      return '角色';
    case 'task':
      return '任务';
    default:
      return `数据表${model}`;
  }
}

function describeModifys(obj = {}, originData = {}) {
  const result = [];
  for (const key in obj) {
    // eslint-disable-next-line no-continue
    if (key === '_id' || key === 'createdAt' || key === 'updatedAt' || key === 'updatedBy') continue;

    const element = obj[key];
    if (element !== originData[key]) {
      if (element.toString().endsWith('000Z')) {
        const date = dayjs(element).format('YYYY-MM-DD HH:mm:ss');
        result.push(`${key} 由 ${originData[key]} 修改为 ${date}`);
      } else if (element instanceof Array) {
        result.push(`${key} 由 ${originData[key]} 修改为 ${element.join(',')}`);
      } else {
        result.push(`${key} 由 ${originData[key]} 修改为 ${element}`);
      }
    }
  }
  return result;
}

module.exports = {
  // create log
  async createLog(ctx, {
    title, content, detail, action, model, modelId, data,
  } = {}, auth = true) {
    const fileName = ctx.url.split('?')[0].split('/')[1];
    if (!model) model = fileName;
    const modelName = translateModel(model);
    const body = ctx.request.body || {};
    const query = ctx.query || {};
    if (!modelId) modelId = body._id || body.id || '';
    if (!action) action = translateMethod(ctx.method);
    console.log('action', action, ctx.method);
    const user = ctx.user._id ? ctx.user._id : null;
    if (!user && auth) ctx.throw(401, '请先登录');
    let { ip } = ctx.request;
    if (ip.startsWith('::ffff:')) ip = ip.substring(7);
    const log = {
      title,
      content,
      detail,
      action,
      model,
      modelId,
      modelName,
      user,
      auth: auth ? 1 : 0,
      body: JSON.stringify(body),
      query: JSON.stringify(query),
      data,
      ip,
    };
    await Model.create(log);
    return log;
  },
  describeModifys,
};
