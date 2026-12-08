const log = require('../../util/log');
const LogModel = require('../package/log/model');
const { processLogData } = require('../../util/logProcessor');

// convert size
function convertSize(size) {
  if (size < 1024) {
    return `${size}B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(2)}KB`;
  }
  if (size < 1024 * 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(2)}MB`;
  }
  return `${(size / 1024 / 1024 / 1024).toFixed(2)}GB`;
}

module.exports = async (ctx, next) => {
  ctx.util = {
    log,
  };

  // 记录开始时间
  ctx.startTime = new Date();

  const loginCallback = ctx.path === '/admin/login' || ctx.path === '/admin/login/';
  const requestUrl = loginCallback ? ctx.path : ctx.request.url;
  let text = `${ctx.state.ip} - [${ctx.request.method}] ${decodeURIComponent(
    requestUrl,
  )} `;
  const omitBody = loginCallback || ctx.path.startsWith('/feishu/') || ctx.path.startsWith('/feedback/')
    || /^\/(login|register|resetpwd|changepwd|parsetoken)\/?$/i.test(ctx.path);
  if (!omitBody && ctx.request.body && JSON.stringify(ctx.request.body) !== '{}') {
    const length = Buffer.byteLength(JSON.stringify(ctx.request.body));
    if (length < 200) {
      text += `- [${JSON.stringify(ctx.request.body)}]`;
    } else {
      text += `- [${JSON.stringify(ctx.request.body).slice(0, 100)}...]`;
    }
  }

  await next();

  const nowTime = new Date();
  const time = nowTime - ctx.startTime;
  let user = 'nobody';
  let role = 'none-role';
  if (ctx.user && ctx.user.username) user = ctx.user.username;
  if (ctx.user && ctx.user.role) role = ctx.user.role;
  if (ctx.header.username) user = ctx.header.username;
  if (role.title) role = role.title;
  const locale = ctx.headers.locale || 'None';
  const timezone = ctx.headers.timezone || 'None';
  // get response size
  const { length } = ctx.response;
  const appVersion = ctx.headers['app-version'] || 'None';
  const responseStatus = ctx.response.status;
  const responseMsg = ctx.response.msg || ctx.response.message || 'OK';
  const bodyMsg = ctx.body?.msg || ctx.body?.message || 'OK';

  if (ctx.response.status === 200) {
    log.info(
      `[${user}] [${role}] [${locale} - ${timezone}] [build:${appVersion}] - ${text} [${
        ctx.body.code || ctx.response.status
      }] ${bodyMsg} ${time}ms ${convertSize(length)} [${
        ctx.state.cache ? 'CACHED' : 'NON-CACHED'
      }] `,
    );
  } else {
    log.info(
      `[${user}] [${role}] [${locale} - ${timezone}] [build:${appVersion}] - ${text} [${ctx.response.status}] ${responseMsg} ${time}ms`,
    );
  }

  try {
    // 过滤掉不需要记录的请求
    const { url } = ctx.request;
    const shouldSkipLog = (
      // 跳过静态文件
      /\.(js|css|html|htm|jpg|jpeg|png|gif|svg|ico|pdf|woff|woff2|ttf|eot)$/i.test(url)
      // 跳过特定路径
      || url.startsWith('/apilog')
      || url.startsWith('/public/')
      // 跳过根路径
      || url === '/'
      // 跳过健康检查等
      || url === '/health'
      || url === '/ping'
    );

    if (shouldSkipLog) {
      return;
    }

    // 构造请求和响应对象供logProcessor处理
    const requestData = {
      method: ctx.request.method,
      url: requestUrl,
      query: loginCallback ? {} : ctx.request.query,
      body: omitBody ? undefined : ctx.request.body,
      headers: omitBody ? {} : ctx.request.headers,
      ip: ctx.state.ip,
      userAgent: ctx.request.get('User-Agent'),
      userInfo: ctx.userInfo || { username: user, role, _id: ctx.userId },
    };

    const responseData = {
      status: ctx.response.status,
      body: omitBody ? undefined : ctx.body,
      length: convertSize(length),
      cache: ctx.state.cache ? 'CACHED' : 'NON-CACHED',
    };

    // 使用简化的日志处理器
    const logData = processLogData(requestData, responseData, time);

    // 添加其他必要字段
    logData.msg = responseMsg;
    logData.locale = locale;
    logData.timezone = timezone;
    logData.appVersion = appVersion;
    logData.ip = ctx.state.ip;

    // 异步保存日志，避免阻塞请求
    const _log = new LogModel(logData);
    _log.save().catch((err) => {
      log.error('Failed to save api log:', err);
    });
  } catch (error) {
    log.error('Error processing log data:', error);
  }
};
