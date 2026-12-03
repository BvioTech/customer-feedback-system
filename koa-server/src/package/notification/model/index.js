const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  // 接收人
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    index: true,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  content: String,
  // 业务分类，前端按需要染色/分组，取值自定
  type: {
    type: String,
    default: 'system',
  },
  status: {
    type: String,
    enum: ['unread', 'read'],
    default: 'unread',
    index: true,
  },
  readAt: Date,
  // 点击通知要跳转到的前端路径，可空
  link: String,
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

module.exports = mongoose.model('Notification', schema);
