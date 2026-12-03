// 可选 IP 封禁。默认不启用。
// 需要时在环境变量里写 BAN_IPS=1.2.3.4,5.6.7.8，并在 app.js 里挂上本中间件。
// 不要在这里写死某个项目的公网地址。

function bannedIps() {
  return (process.env.BAN_IPS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

module.exports = async (ctx, next) => {
  const list = bannedIps();
  if (!list.length) {
    await next();
    return;
  }
  let ip = ctx.request.headers['x-forwarded-for'] || ctx.request.headers['x-real-ip'];
  if (!ip) ip = ctx.request.ip;
  if (ip.indexOf('::ffff:') === 0) ip = ip.substr(7);
  if (ip === '::1') ip = 'localhost';
  const parts = String(ip).split(',').map((item) => item.trim());
  if (list.some((item) => parts.includes(item))) {
    ctx.error(403, 'Forbidden');
    return;
  }
  await next();
};
