const sync = require('../package/feedback/feishu-sync');

// 入站：每 15 分钟把已登记多维表格的新记录建成工单；出站：30 秒一批把工单进度回写飞书。
// 需要 FEISHU_SYNC=on 才会启动，避免未配置写权限时反复报错。
module.exports.runOnStartup = function () {
  sync.start();
};
