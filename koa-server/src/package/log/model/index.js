const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

// 简化的API日志模型 - 保留完整数据
const schema = new Schema({
  // 核心字段 - 经常查询，必须存储
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    index: true, // 添加索引用于用户查询
  },
  user: {
    type: String,
    index: true, // 用户名查询索引
  },
  method: {
    type: String,
    enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'],
    index: true, // 请求方法查询索引
  },
  url: {
    type: String,
    required: true,
    index: true, // URL查询索引
  },
  status: {
    type: Number,
    required: true,
    index: true, // 状态码查询索引
  },
  time: {
    type: Number,
    required: true,
  },

  // 元数据字段
  requestAt: {
    type: Date,
    default: Date.now,
    index: true, // 时间查询索引，支持按时间范围查询
    expires: 14 * 24 * 60 * 60, // 14天TTL (14 * 24 * 60 * 60)
  },
  level: {
    type: String,
    enum: ['info', 'warn', 'error'],
    default: 'info',
    index: true, // 日志级别索引
  },

  // 完整数据存储
  body: {
    type: Schema.Types.Mixed, // 保留完整的请求body
    select: false, // 默认不查询，减少数据传输
  },
  response: {
    type: Schema.Types.Mixed, // 保留完整的响应数据
    select: false, // 默认不查询，减少数据传输
  },
  query: {
    type: Schema.Types.Mixed, // 查询参数
    select: false, // 默认不查询，减少数据传输
  },
  headers: {
    type: Schema.Types.Mixed, // 请求头
    select: false, // 默认不查询，减少数据传输
  },

  ip: String,

  // 其他必要字段
  msg: {
    type: String,
  },
  length: {
    type: String,
  },
  cache: {
    type: String,
  },
  role: {
    type: String,
  },
  locale: {
    type: String,
  },
  timezone: {
    type: String,
  },
  appVersion: {
    type: String,
  },
}, {
  timestamps: true, // 自动添加 createdAt 和 updatedAt
  collection: 'logs',
});

// 基础索引 - 针对常见查询场景
schema.index({ user_id: 1, requestAt: -1 }); // 用户日志时间倒序
schema.index({ method: 1, url: 1, requestAt: -1 }); // API接口监控
schema.index({ status: 1, requestAt: -1 }); // 错误日志查询
schema.index({ level: 1, requestAt: -1 }); // 日志级别查询
schema.index({ requestAt: -1 }); // 时间倒序查询

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Log', schema);
