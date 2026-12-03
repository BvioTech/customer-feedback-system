const mongoose = require('mongoose');
const mongoAotuId = require('../../../middleware/mongoAutoId');

const {
  Schema,
} = mongoose;
const schema = new Schema({
  id: {
    type: Number,
    unique: true,
    index: true,
  },
  // 表单名称
  title: {
    type: String,
    required: true,
  },
  version: {
    type: Number,
    required: true,
    default: 1,
  },
  // 表单描述
  desc: String,
  // 业务分类 / 所属模块，创建和复制时都会带上，声明后才能作为查询条件
  type: String,
  module: String,
  form: { // 模板内容
    type: Object,
    default: {},
    select: false,
  },
  // 字段定义（结构自定，属于大对象，不建议用它做查询条件）
  fields: mongoose.Schema.Types.Mixed,
  isLatest: {
    type: Number,
    default: 1,
  },
  originalId: {
    type: String,
  },
  status: {
    type: String,
    default: 'active',
  },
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

mongoAotuId.hook(schema, {
  business: 'form',
  startsAt: 1000,
  step: 1,
});

module.exports = mongoose.model('Form', schema);
