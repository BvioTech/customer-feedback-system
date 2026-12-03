const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  path: String,
  method: String,
  // 所属模块名
  model: String,
  // 动作名，来自 controller 里 '动作名@GET /xxx' 的前缀
  actionName: String,
  // 模块的 name / description，来自 controller 导出对象里的同名字段。
  // 这两个 recordMappingApi 一直在写，之前没声明
  name: String,
  description: String,
  role: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Role',
    autopopulate: true,
  },
  index: {
    default: 0,
    type: Number,
  },
  auth: {
    type: Number,
    default: 2, // 0: no auth, 1: auth, 2: anonymous
  },
  // 启动扫描时如果这条记录对应的路由已经不存在了，就标记为 true。
  // 只标记不删除：模块被临时 -disable 或路径改回来时，之前配好的 auth / Right 不会丢。
  deprecated: {
    type: Boolean,
    default: false,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Api', schema);
