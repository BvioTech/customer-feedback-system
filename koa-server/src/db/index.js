const mongoose = require('mongoose');
const log = require('../../util/log');

const { MONGO_URL } = process.env;

// 连接。mongoose 7 起 useNewUrlParser / useUnifiedTopology 已移除，不用再传
mongoose.connect(MONGO_URL);

// 连接成功
mongoose.connection.on('connected', () => {
  log.info('Mongoose connection open to ', process.env.MONGO_URL);
});

// 连接异常
mongoose.connection.on('error', (err) => {
  log.error(`Mongoose connection error: ${err}`);
});

// 断开连接
mongoose.connection.on('disconnected', () => {
  log.error('Mongoose connection disconnected');
});

module.exports = mongoose;
