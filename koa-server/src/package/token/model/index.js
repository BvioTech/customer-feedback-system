const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  value: String,
  // 原来拼成了 expierdAt，而 home/controller 和 token-validate 用的都是 expiredAt，
  // 声明的这个字段一直是空的
  expiredAt: Date,
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    autopopulate: true,
  },
}, {
  strict: false,
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Token', schema);
