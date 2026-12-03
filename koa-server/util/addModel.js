const fs = require('fs');
const path = require('path');
const argv = require('minimist')(process.argv.splice(2));
const log = require('./log');
const common = require('./common');

let modelName = argv.n || argv.name;
console.log(argv);
modelName = modelName.trim();
const entityName = argv.t || argv.title;
const entityDescription = argv.d || argv.desc;
const controllerTemplate = `/*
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
 * @api {get} /${modelName} 获取${entityName || modelName}列表
 * @apiName getAll
 * @apiGroup ${modelName}
 * @apiVersion 1.0.0
 * 
 * @apiQuery [currentPage]
 * @apiQuery [pageSize]
 * 
 * */
async function getAll(ctx) {
  return baseController.baseGetAll(ctx, Model);
}

/**
 * @api {get} /${modelName}/:id 获取${entityName || modelName}详情
 * @apiName getById
 * @apiGroup ${modelName}
 * @apiVersion 1.0.0
 * 
 * @apiParam {String} id ${entityName || modelName} id
 * */
async function getById(ctx) {
  return baseController.baseGetById(ctx, Model);
}

/**
 * @api {post} /${modelName} 创建${entityName || modelName}
 * @apiName create
 * @apiGroup ${modelName}
 * @apiVersion 1.0.0
 * 
 * @apiBody {String} title ${entityName || modelName} 标题
 * */
async function create(ctx) {
  return baseController.basePost(ctx, Model);
}

/**
 * @api {put} /${modelName} 更新${entityName || modelName}
 * @apiName update
 * @apiGroup ${modelName}
 * @apiVersion 1.0.0
 * 
 * @apiBody {String} _id ${entityName || modelName} id
 * */
async function update(ctx) {
  return baseController.basePut(ctx, Model);
}

/**
 * @api {del} /${modelName} 删除${entityName || modelName}
 * @apiName del
 * @apiGroup ${modelName}
 * @apiVersion 1.0.0
 * 
 * @apiBody {String} id ${entityName || modelName} id
 * */
async function del(ctx) {
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '${entityName || modelName}',
  description: '${entityDescription || ''}',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  'PUT /': update,
  'DEL /': del,
};
`;

const modelTemplate = `const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  title: String,
  desc: String,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('${common.capitalize(modelName)}', schema);
`;

function exec() {
  const packagePath = path.join(__dirname, '../src/package', modelName);
  const controllerPath = path.join(packagePath, 'controller');
  const modelPath = path.join(packagePath, 'model');
  const status = fs.existsSync(packagePath);
  if (status) {
    log.warn(`ERROR => Model ${modelName} already exists`);
    return;
  }
  fs.mkdirSync(packagePath);
  fs.mkdirSync(controllerPath);
  fs.mkdirSync(modelPath);
  fs.writeFileSync(path.join(controllerPath, 'index.js'), controllerTemplate);
  fs.writeFileSync(path.join(modelPath, 'index.js'), modelTemplate);
  log.info(`Successfully created model ${modelName}`);
}

exec();
