const mongoose = require('../../../db');

const {
  Schema,
} = mongoose;

const schema = new Schema({
  fileValue: String,
  fileName: String,
  fileType: String,
  url: String,
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    autopopulate: true,
  },
  mp_user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Mp_user',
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

module.exports = mongoose.model('file', schema);
