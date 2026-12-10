const sync = require('../package/feedback/feishu-sync');

// 入站：每 15 分钟把已登记多维表格的新记录建成工单；出站：30 秒一批把工单进度回写飞书。
// 是否同步由「业务管理 → 飞书来源」里的同步开关决定，不再依赖环境变量。
module.exports.runOnStartup = function () {
  sync.start();
};
