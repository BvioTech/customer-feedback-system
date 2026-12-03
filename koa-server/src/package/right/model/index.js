const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  api: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Api',
    autopopulate: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    autopopulate: true,
  },
  grantedBy: {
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

module.exports = mongoose.model('Right', schema);
