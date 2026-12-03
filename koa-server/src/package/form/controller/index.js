/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
// 引入表对象
const mongoose = require('mongoose');
const Model = require('../model');
// 查询条件格式化
const searchQueryFormat = require('../../../../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../../../../util/pageHelper');

const baseController = require('../../../baseController');

const intercepters = require('../../../../util/intercepters');

/**
 * @api {get} /form 获取form列表
 * @apiName getAll
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiQuery [currentPage]
 * @apiQuery [pageSize]
 *
 * */
async function getAll(ctx) {
  ctx.request.query.isLatest = 1;
  return baseController.baseGetAll(ctx, Model);
}

/**
 * @api {get} /form/:id 获取form详情
 * @apiName getById
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiParam {String} id form id
 * */
async function getById(ctx) {
  const { id } = ctx.params;

  // 获取当前表单
  const currentForm = await Model.findOne({ _id: new mongoose.Types.ObjectId(id) })
    .populate('updatedBy')
    .select('+form');
  if (!currentForm) {
    ctx.throw(404, '表单不存在');
  }

  // 获取原始ID
  const originalId = currentForm.originalId || currentForm._id;

  // 查询所有版本记录
  const versionList = await Model.find({
    $or: [{ _id: originalId }, { originalId }],
  })
    .populate('updatedBy')
    .sort({ createdAt: -1 })
    .select('-form')
    .lean();

  // 和其它模块保持一致：记录字段放在顶层，版本列表作为附加字段
  ctx.success({
    ...currentForm.toObject(),
    versionList,
  });
}

/**
 * @api {post} /form/preview 生成表单预览 PDF
 * @apiName preview
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiBody {Array}  tBody 表格内容
 * @apiBody {String} [orientation] portrait | landscape | auto
 * @apiSuccess {String} data 相对路径，形如 `tmp/xxx.pdf`，用 /public/<path> 访问
 *
 * 说明：service 里的 PDF 能力此前没有任何入口，前端「在线表格」的导出按钮
 * 调的是不存在的 /doc/preview。这里补上端点，前端同步改为调用它。
 * */
async function preview(ctx) {
  await intercepters.authentication(ctx);
  const {
    tBody = [], orientation = 'portrait', outline = false, data = {},
  } = ctx.request.body;
  if (!Array.isArray(tBody) || !tBody.length) {
    ctx.error(400, 'tBody 不能为空');
    return;
  }
  // pdfmake 有 46MB，只在真正要出 PDF 时才加载，不拖慢服务启动
  // eslint-disable-next-line global-require
  const formService = require('../service');
  const filePath = await formService.makePreview(tBody, orientation, outline, data);
  ctx.success(filePath);
}

/**
 * @api {post} /form 创建form
 * @apiName create
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiBody {String} title form 标题
 * */
async function create(ctx) {
  await intercepters.authentication(ctx, {
    requireType: 'manager',
  });
  return baseController.basePost(ctx, Model);
}

/**
 * @api {put} /form 更新form
 * @apiName update
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiBody {String} _id form id
 * @apiBody {Array} checklist 检查项列表
 * @apiBody {Object} form 表单数据
 * @apiBody {String} version 版本号
 * */
async function update(ctx) {
  let user = await intercepters.authentication(ctx, {
    throwError: false,
  });
  if (!user) user = ctx.user;
  const {
    _id,
    form,
    version,
    title,
    fields,
    status,
    // module 必须从 body 里解构出来。之前漏了，下面 `module || currentForm.module`
    // 拿到的是 CommonJS 的 module 对象，存进文档会报 "cyclic dependency detected"
    module: formModule,
  } = ctx.request.body;

  // 查找当前表单
  const currentForm = await Model.findOne({ _id });
  if (!currentForm) {
    ctx.throw(404, '表单不存在');
  }

  // 调用方没传 version 时按「原地更新」处理。
  // 原来直接拿 undefined 去比，必然不等于当前版本 -> 走新建版本分支 ->
  // 存进一条 version 为 undefined 的记录（mongoose 9 起会直接校验失败）
  const nextVersion = version === undefined || version === null ? currentForm.version : version;

  // 如果版本号不同，创建新记录
  if (nextVersion !== currentForm.version) {
    // 将旧记录标记为历史版本，仅限当前表单版本族
    const rootId = currentForm.originalId || currentForm._id;
    await Model.updateMany(
      { $or: [{ originalId: rootId }, { _id: rootId }] },
      { $set: { isLatest: 0 } },
    );

    // 创建新记录
    const newForm = new Model({
      title: title || currentForm.title,
      module: formModule || currentForm.module,
      status: status || currentForm.status,
      type: currentForm.type,
      fields,
      form,
      version: nextVersion,
      isLatest: 1,
      originalId: currentForm.originalId || currentForm._id, // 保存原始表单ID，确保为 ObjectId
      createdBy: user ? user._id : null,
      updatedBy: user ? user._id : null,
    });

    await newForm.save();
    ctx.success(newForm);
  } else {
    // 版本号相同，直接更新
    await Model.updateOne(
      { _id },
      {
        $set: {
          title,
          form,
          fields,
          status,
        },
      },
    );

    ctx.success(currentForm);
  }
}

/**
 * @api {post} /form/:id/copy 复制表单
 * @apiName copy
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiParam {String} id 要复制的表单ID
 * */
async function copy(ctx) {
  let user = await intercepters.authentication(ctx, {
    throwError: false,
  });
  if (!user) user = ctx.user;

  const { id } = ctx.params;

  // 获取要复制的表单
  const originalForm = await Model.findOne({ _id: new mongoose.Types.ObjectId(id) })
    .select('+form')
    .lean(); // 使用lean()获取纯JS对象，避免Mongoose对象的副作用
  if (!originalForm) {
    ctx.throw(404, '要复制的表单不存在');
  }

  // 创建新的表单数据，明确排除可能冲突的字段
  const newFormData = {
    title: `${originalForm.title} - 副本`,
    desc: originalForm.desc,
    status: originalForm.status,
    type: originalForm.type,
    form: originalForm.form,
    fields: originalForm.fields,
    version: 1, // 新表单从版本1开始
    isLatest: 1,
    createdBy: user ? user._id : null,
    updatedBy: user ? user._id : null,
  };

  // 明确删除可能存在的冲突字段，确保不会意外复制
  delete newFormData.id;
  delete newFormData._id;
  delete newFormData.__v;
  delete newFormData.originalId;
  delete newFormData.createdAt;
  delete newFormData.updatedAt;

  // 调试：检查newFormData是否还包含id字段
  console.log('复制前的数据检查:', {
    title: newFormData.title,
    hasId: 'id' in newFormData,
    hasMongoId: '_id' in newFormData,
    dataKeys: Object.keys(newFormData),
  });

  try {
    // 创建新表单，让改进后的mongoAutoId中间件处理ID生成
    const newForm = new Model(newFormData);

    // 强制确保没有id字段，让中间件生成
    if (newForm.id !== undefined) {
      newForm.id = undefined;
      newForm.unset('id');
    }

    // 调试：检查Model实例的状态
    console.log('保存前的Model状态:', {
      isNew: newForm.isNew,
      hasIdField: newForm.id !== undefined,
      idValue: newForm.id,
    });

    await newForm.save();

    console.log('保存后的ID:', newForm.id);
    await newForm.save();

    ctx.success(newForm);
  } catch (error) {
    // 如果还是ID重复错误，记录错误并重试
    if (error.code === 11000 && error.keyPattern && error.keyPattern.id) {
      console.error('ID冲突错误，即使使用了改进的ID生成:', error.keyValue);

      // 最后的备用方案：重试一次
      try {
        const retryForm = new Model(newFormData);
        await retryForm.save();
        ctx.success(retryForm);
      } catch (retryError) {
        console.error('重试也失败:', retryError);
        ctx.throw(500, '复制表单失败，请稍后重试');
      }
    } else {
      throw error;
    }
  }
}

/**
 * @api {del} /form 删除form
 * @apiName del
 * @apiGroup form
 * @apiVersion 1.0.0
 *
 * @apiBody {String} id form id
 * */
async function del(ctx) {
  intercepters.isAdmin(ctx);
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '表单模板',
  description: '动态表单模板与 PDF 导出',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  '生成预览PDF@POST /preview': preview,
  'POST /:id/copy': copy,
  'PUT /': update,
  'DEL /': del,
};
