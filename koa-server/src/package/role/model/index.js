const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  // 角色名，Account.role 存的就是这个值
  name: { type: String, unique: true },
  title: String,
  // 接口权限：read / create / update / delete，对应 GET / POST / PUT / DEL
  permission: [String],
  // 是否允许登录后台管理端
  canLoginAdmin: {
    type: Boolean,
    default: true,
  },
  default: {
    type: Number,
    default: 0,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Role', schema);
