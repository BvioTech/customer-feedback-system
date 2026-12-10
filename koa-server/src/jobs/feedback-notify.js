const notify = require('../package/feedback/notify');

// 每 30 秒投递一批站内通知与飞书私信，每小时扫描一次临期工单。
// 开关在「业务管理 → 提醒设置」里控制，没有对应账号的提醒会自动跳过。
module.exports.runOnStartup = function () {
  notify.start();
};
