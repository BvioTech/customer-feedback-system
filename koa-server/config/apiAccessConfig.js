// 配置不需要token验证的接口路径
const accepts = {
  GET: ['/feishu/config'],
  // /register、/file 必须登录。register 只允许 admin，文件上传不能匿名。
  POST: ['/login', '/feishu/session'],
  PUT: [],
  DELETE: [],
};
const deny = {
  GET: ['/right', '/token'],
  POST: [],
  PUT: [],
  DELETE: [],
};
module.exports = {
  validateURLandMethod(ctx) {
    let pass = false;
    const requestUrl = ctx.path.split('?')[0].split('#')[0];
    if (accepts[ctx.method]) {
      const urls = accepts[ctx.method];
      if (urls[0] === 'all pass') {
        pass = true;
      }
      urls.forEach((url) => {
        if (url === requestUrl) {
          pass = true;
        }
      });
    }
    if (deny[ctx.method]) {
      const urls = deny[ctx.method];
      urls.forEach((url) => {
        if (url === requestUrl) {
          pass = false;
        }
      });
    }
    return pass;
  },
};
