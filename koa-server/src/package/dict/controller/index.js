/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
// 引入表对象
const Model = require('../model');
// 查询条件格式化
const searchQueryFormat = require('../../../../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../../../../util/pageHelper');

const baseController = require('../../../baseController');

/**
 * @api {get} /dict 获取字典列表
 * @apiName getAll
 * @apiGroup dict
 * @apiVersion 1.0.0
 *
 * @apiQuery [currentPage]
 * @apiQuery [pageSize]
 *
 * */
async function getAll(ctx) {
  const { needPage = 0 } = ctx.query;
  if (needPage) {
    return baseController.baseGetAll(ctx);
  }
  const query = searchQueryFormat(ctx, Model);
  const result = await Model.find({ ...query, status: 'active' }).sort({
    type: 1, order: 1,
  });
  ctx.success(result);
}

/**
 * @api {get} /dict/:id 获取字典详情
 * @apiName getById
 * @apiGroup dict
 * @apiVersion 1.0.0
 *
 * @apiParam {String} id 字典 id
 * */
async function getById(ctx) {
  return baseController.baseGetById(ctx, Model);
}

/**
 * @api {post} /dict 创建字典
 * @apiName create
 * @apiGroup dict
 * @apiVersion 1.0.0
 *
 * @apiBody {String} title 字典 标题
 * */
async function create(ctx) {
  return baseController.basePost(ctx, Model);
}

/**
 * @api {put} /dict 更新字典
 * @apiName update
 * @apiGroup dict
 * @apiVersion 1.0.0
 *
 * @apiBody {String} _id 字典 id
 * */
async function update(ctx) {
  return baseController.basePut(ctx, Model);
}

/**
 * @api {del} /dict 删除字典
 * @apiName del
 * @apiGroup dict
 * @apiVersion 1.0.0
 *
 * @apiBody {String} id 字典 id
 * */
async function del(ctx) {
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '字典',
  description: '',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  'PUT /': update,
  'DEL /': del,
};
