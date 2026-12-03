const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  name: String,
  leader: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
  },
  level: {
    type: Number,
    default: 0,
  },
  parent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  default: {
    type: Number,
    default: 0,
  },
  path: String,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    autopopulate: true,
  },
  updatedBy: {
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

module.exports = mongoose.model('Department', schema);
