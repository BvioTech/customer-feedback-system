/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 *
 * 前端 src/components/NotificationDrawer.vue 一直在调这四个接口，
 * 但后端此前没有 notification 模块，通知铃铛整个是坏的。
 */
const Model = require('../model');
const baseController = require('../../../baseController');
const intercepters = require('../../../../util/intercepters');

/** 只能看自己的通知 */
function ownScope(ctx) {
  return { user: ctx.user._id };
}

/**
 * @api {get} /notification 我的通知列表
 * @apiQuery [currentPage]
 * @apiQuery [pageSize]
 * @apiQuery [status] unread | read
 * */
async function getAll(ctx) {
  await intercepters.authentication(ctx);
  return baseController.baseGetAll(ctx, Model, ownScope(ctx));
}

/**
 * @api {get} /notification/count/unread 未读数量
 * @apiSuccess {Number} count 未读条数
 * */
async function unreadCount(ctx) {
  await intercepters.authentication(ctx);
  const count = await Model.countDocuments({ ...ownScope(ctx), status: 'unread' });
  ctx.success({ count });
}

/**
 * @api {get} /notification/:id 通知详情
 * */
async function getById(ctx) {
  await intercepters.authentication(ctx);
  const record = await Model.findOne({ _id: ctx.params.id, ...ownScope(ctx) });
  if (!record) {
    ctx.error(404, '通知不存在');
    return;
  }
  ctx.success(record);
}

/**
 * @api {post} /notification 发送通知（管理员）
 * @apiBody {String|Array} user 接收人 id，传数组则群发
 * @apiBody {String} title
 * @apiBody {String} [content]
 * */
async function create(ctx) {
  intercepters.isAdmin(ctx);
  const { user, ...rest } = ctx.request.body;
  const receivers = Array.isArray(user) ? user : [user];
  if (!receivers.length || !receivers[0]) {
    ctx.error(400, '缺少接收人 user');
    return;
  }
  const docs = receivers.map((uid) => ({
    ...rest,
    user: uid,
    createdBy: ctx.user._id || null,
    updatedBy: ctx.user._id || null,
  }));
  const records = await Model.insertMany(docs);
  ctx.success(records);
}

/**
 * @api {put} /notification/read/all 全部标记已读
 * */
async function readAll(ctx) {
  await intercepters.authentication(ctx);
  const ret = await Model.updateMany(
    { ...ownScope(ctx), status: 'unread' },
    { status: 'read', readAt: new Date() },
  );
  ctx.success({ modified: ret.modifiedCount || 0 });
}

/**
 * @api {put} /notification/:id/read 标记单条已读
 * */
async function readOne(ctx) {
  await intercepters.authentication(ctx);
  const record = await Model.findOneAndUpdate(
    { _id: ctx.params.id, ...ownScope(ctx) },
    { status: 'read', readAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!record) {
    ctx.error(404, '通知不存在');
    return;
  }
  ctx.success(record);
}

/**
 * @api {delete} /notification 删除通知
 * */
async function del(ctx) {
  await intercepters.authentication(ctx);
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '通知',
  description: '站内通知',
  // 实体接口 [[name]:[method] [path]]: [Function]
  // 注意：具体路径必须写在 /:id 之前
  '未读数量@GET /count/unread': unreadCount,
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  '全部已读@PUT /read/all': readAll,
  '标记已读@PUT /:id/read': readOne,
  'DEL /': del,
};
