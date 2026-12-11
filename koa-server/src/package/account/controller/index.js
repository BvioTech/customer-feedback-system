/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
const path = require('path');
const dayjs = require('dayjs');
const XLSX = require('xlsx');
// 引入表对象
const Model = require('../model');
// 查询条件格式化
const searchQueryFormat = require('../../../../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../../../../util/pageHelper');
const intercepters = require('../../../../util/intercepters');

const { baseGetAll, baseGetById } = require('../../../baseController');
const baseController = require('../../../baseController');

async function getAll(ctx) {
  intercepters.isAdmin(ctx);
  const { search } = ctx.query;
  const pattern = {};
  if (search) {
    // 字段要和 Account schema 对得上，否则永远搜不到（原来写的是 nickname / email）
    pattern.$or = [
      { username: { $regex: search, $options: 'i' } },
      { name: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
    ];
  }
  await baseGetAll(ctx, Model, pattern);
}

async function getById(ctx) {
  intercepters.isAdmin(ctx);
  return baseGetById(ctx, Model);
}

async function getSelfInfo(ctx) {
  const { user } = ctx;
  const { _id } = user;
  const { timezone } = ctx.query;

  // 获取今日分析计数统计
  const today = new Date();
  if (timezone) {
    // 根据时区调整日期
    const tzOffset = parseInt(timezone, 10);
    today.setHours(today.getHours() + tzOffset);
  }

  // 更新用户最后活跃时间
  await Model.findByIdAndUpdate(_id, { lastActiveDate: new Date() }, { returnDocument: 'after' });

  const _new_userinfo = await Model.findById(_id);

  ctx.success({
    ..._new_userinfo.toObject(),
  });
}

/**
 * 更新「自己」的资料。
 * 注意：这个逻辑原本挂在 `PUT /` 上，导致后台用户管理编辑别人时改的是管理员自己的记录，
 * 现在拆到 `PUT /mine`，`PUT /` 交给管理员用。
 */
async function updateSelf(ctx) {
  const { _id } = ctx.user;
  const allowed = ['name', 'nickname', 'avatar', 'phone', 'gender', 'age', 'birthday'];
  const data = {};
  allowed.forEach((key) => {
    const value = ctx.request.body[key];
    if (value === undefined || value === null || value === '') return;
    data[key] = value;
  });
  if (!Object.keys(data).length) {
    ctx.error(400, '没有需要更新的字段');
    return;
  }
  const result = await Model.findByIdAndUpdate(_id, data, { returnDocument: 'after' });
  ctx.success(result);
}

/** 管理员更新任意账号 */
async function update(ctx) {
  intercepters.isAdmin(ctx);
  // 密码只能走 /resetPwd 或 /changePWD，避免明文直接写进库
  delete ctx.request.body.password;
  delete ctx.request.body.confirmPassword;
  const rows = Array.isArray(ctx.request.body) ? ctx.request.body : [ctx.request.body];
  if (rows.some(row => row.feedbackStaffId != null)) {
    const roster = require('../../feedback/roster');
    const storage = require('../../feedback/storage');
    const staffIds = roster.rosterOf(await storage.read()).map(person => person.id);
    if (rows.some(row => row.feedbackStaffId && !staffIds.includes(row.feedbackStaffId))) {
      return ctx.error(400, '请选择名册中的工单经办人员');
    }
  }
  return baseController.basePut(ctx, Model);
}

async function deleteById(ctx) {
  intercepters.isAdmin(ctx);
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '系统账号',
  description: '系统账号',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  '我的信息@GET /mine': getSelfInfo,
  'GET /:id': getById,
  '更新我的信息@PUT /mine': updateSelf,
  'PUT /': update,
  'DEL /': deleteById,
};
