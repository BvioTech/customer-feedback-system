const mongoose = require('../../../db');
const mongoAutoId = require('../../../middleware/mongoAutoId');

function timeRelatedId() {
  const date = new Date();
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  // T + YYMMDD + random(1000, 9999)
  return `U${`${year}`.substring(2, 4)}${month > 10 ? month : `0${month}`}${day > 10 ? day : `0${day}`}${Math.floor(Math.random() * 9000) + 1000}`;
}

const {
  Schema,
} = mongoose;

const schema = new Schema({
  id: {
    type: Number,
    unique: true,
    index: true,
  },
  uuid: {
    type: String,
    unique: true,
    index: true,
    default: () => timeRelatedId(),
  },
  feedbackStaffId: { type: String, enum: ['', ...require('../../../../../shared/feedback/staff.ts').staff.map(person => person.id)] },
  feishuIdentity: { type: String, unique: true, sparse: true, immutable: true },
  openid: {
    type: String,
    default: '',
  },
  name: String,
  // 以下几个字段 PUT /account/mine 一直在写，之前没声明，
  // 靠 strict:false 存着 —— 后果是它们不能作为查询条件（searchQueryFormat 只认已声明字段）
  nickname: String,
  avatar: String,
  gender: {
    type: String,
    enum: ['male', 'female', 'other', ''],
    default: '',
  },
  age: Number,
  birthday: Date,
  email: String,
  // GET /account/mine 每次访问都会刷新
  lastActiveDate: Date,
  username: {
    type: String,
    unique: true,
    dropDups: true,
  },
  phone: String,
  password: { type: String, select: false },
  // 角色名，对应 Role 表的 name。
  // 这里刻意不写 enum：角色由 Role 表定义，写死枚举会变成第二处需要同步维护的地方。
  role: {
    type: String,
    default: 'user',
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  loginSource: {
    type: String,
    enum: ['web', 'miniapp'],
  },
  loginDate: Date,
  loginIp: String,
  status: {
    type: String,
    default: 'active',
    enum: ['pending', 'active', 'inactive'],
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

mongoAutoId.hook(schema, {
  business: 'account',
  startsAt: 1000,
  step: 1,
});

module.exports = mongoose.model('Account', schema);
