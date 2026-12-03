// agenda 6 是完全重写的版本：存储后端拆成了独立包，构造参数从 { db: {...} }
// 换成 { backend: new MongoBackend({...}) }，任务处理器也不再有 done 回调（返回 Promise 即可）。
const { Agenda } = require('agenda');
const { MongoBackend } = require('@agendajs/mongo-backend');
const log = require('../../util/log');

const logger = log.log4js.getLogger('jobs');

const { MONGO_URL, MONGO_URL_AGENDA } = process.env;

// 默认和业务共用一个库；要隔离就单独配 MONGO_URL_AGENDA
const url = MONGO_URL_AGENDA || MONGO_URL;

const agenda = new Agenda({
  backend: new MongoBackend({ address: url, collection: 'jobs' }),
});

// 示例任务：照这个样子 define，然后用 agenda.every / schedule / now 去排期
agenda.define('test', async (job) => {
  const { data } = job.attrs;
  logger.log('test =====', data);
});

module.exports = agenda;

// jobs/index.js 会在启动时调用它
module.exports.runOnStartup = async () => {
  try {
    await agenda.start();
    logger.log('Agenda is ready');
  } catch (error) {
    logger.error(`Agenda 启动失败: ${error.message}`);
  }
};
