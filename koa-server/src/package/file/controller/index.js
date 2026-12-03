const AzureService = require('../../../../util/uploader/azureService');
const Uploader = require('../../../../util/uploader');
const Model = require('../model');
const log = require('../../../../util/log');

async function upload(ctx, next) {
  const { file } = ctx.request.files;
  const { isImg, type = 'local' } = ctx.query;
  const uploader = new Uploader({ file });
  if (isImg) {
    const isValidImg = uploader.isAssetTypeInImage();
    if (!isValidImg) {
      ctx.error(400, 'Image only');
      return;
    }
  }
  let fileValue = '';
  if (type === 'local') {
    const result = await uploader.exec().catch((err) => {
      log.error(err);
      ctx.error(400, err);
    });
    fileValue = result.fileValue;
    ctx.success(fileValue);
  } else if (type === 'cos') {
    fileValue = await uploader.cosUpload().catch((err) => {
      log.error(err);
      ctx.error(400, err);
    });
    ctx.success(fileValue);
  } else if (type === 'azure') {
    fileValue = await uploader.azureUpload().catch((err) => {
      log.error(err);
      ctx.error(400, err);
    });
    ctx.success(fileValue);
  }
  const model = new Model({
    fileName: file.name,
    fileValue,
    user: ctx.user._id,
  });
  model.save();
}

async function getByKey(ctx, next) {
  const { key } = ctx.query;
  const azureService = new AzureService();
  const exist = await azureService.checkExist(key);
  if (!exist) {
    ctx.error(404, 'File not found');
    return;
  }
  const url = await azureService.getPublicUrl(key);
  ctx.success(url);
}

module.exports = {
  // 实体描述
  name: '文件资源',
  description: '文件资源',
  // 实体接口 [[name]:[method] [path]]: [Function]
  '查询@GET /': getByKey,
  '上传@POST /': upload,
};
