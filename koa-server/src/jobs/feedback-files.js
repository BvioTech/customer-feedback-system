const { reapAttachments } = require('../package/feedback/storage');
const log = require('../../util/log');
module.exports.runOnStartup = function () {
  async function run() {
    try {
      await reapAttachments();
    } catch (err) {
      log.error('Feedback attachment cleanup: ' + err.message);
    } finally {
      setTimeout(run, 3600000).unref();
    }
  }
  setTimeout(run, 3600000).unref();
};
