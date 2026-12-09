const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

if (process.env.NODE_ENV === 'production') {
  dotenv.config({ path: path.join(__dirname, '.env') });
} else if (process.env.NODE_ENV === 'compose') {
  dotenv.config({ path: path.join(__dirname, '.env.compose') });
} else {
  dotenv.config({ path: path.join(__dirname, '.env.development') });
}

const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
// koa-body 6 起改为具名导出
const { koaBody } = require('koa-body');
const koaStatic = require('koa-static');
const koaMount = require('koa-mount');
const cors = require('@koa/cors');
const Redis = require('./src/redis/redis');
const controller = require('./src/controller');
const response = require('./src/middleware/response');
const arrayQueryFormat = require('./src/middleware/arrayQueryFormat');
const authDecode = require('./src/middleware/auth-decode');
const tokenValidate = require('./src/middleware/token-validate');
const permissionsFilter = require('./src/middleware/permissions-filter');
const log = require('./util/log');
const logger = require('./src/middleware/logger');
const initDbData = require('./util/initDbData');
const state = require('./src/middleware/state');
const cacheQuery = require('./src/middleware/cacheQuery');
const jobs = require('./src/jobs');
const i18n = require('./src/localization');

const app = new Koa();

const port = process.env.PORT || 16000;

const redis = new Redis().getInstance();

// The listener opens only after database initialization. Keep routine probes
// out of the business authentication and request logging middleware.
app.use((ctx, next) => {
  if (ctx.method !== 'GET' || ctx.path !== '/healthz') return next();
  ctx.set('Cache-Control', 'no-store');
  ctx.body = { status: 'ok' };
});

// Middlevare
app.use(cors());

// koa body
const defaultBody = koaBody({
    multipart: true,
    parsedMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    formidable: {
      maxFileSize: 1000 * 1024 * 1024, // 设置上传文件大小最大限制
    },
  });
// Private feedback uploads are parsed by their authenticated controller.
app.use((ctx, next) => ctx.path.startsWith('/feedback/') ? next() : defaultBody(ctx, next));

// body parser
app.use(
  bodyParser({
    formLimit: '5mb',
    jsonLimit: '5mb',
  }),
);

// set ip to ctx.state.ip
app.use(async (ctx, next) => {
  const forwardedFor = ctx.request.header['x-forwarded-for'];
  let clientIp = forwardedFor ? forwardedFor.split(',')[0] : ctx.request.ip;
  if (!clientIp) {
    clientIp = ctx.request.socket.remoteAddress || ctx.request.connection.remoteAddress;
  }
  if (clientIp.indexOf('::ffff:') === 0) {
    clientIp = clientIp.substr(7);
  }
  if (clientIp === '::1') {
    clientIp = '127.0.0.1';
  }
  ctx.state.ip = clientIp;
  await next();
});

// logger
app.use(logger);

// error handler
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    let status = 400;
    let message = err;
    if (err instanceof Error) {
      console.log('Error:', err);
      message = err.message || '服务器错误';
    }
    if (!err) {
      message = '服务器错误';
    } else if (err.status) {
      status = err.status;
    }
    ctx.error(status, message);
  }
});

// ctx.state
app.use(state({ redis }));

// set locale
app.use(async (ctx, next) => {
  const { locale = 'en' } = ctx.headers;
  i18n.setLocale(locale);
  ctx.i18n = i18n;
  ctx.set('Content-Language', locale);
  await next();
});

// static file
const publicDir = path.join(__dirname, './public');
app.use(koaMount('/public', koaStatic(publicDir)));

// 上传目录被 UPLOAD_DIR 指到别处时（容器部署挂数据卷），也要能通过 /public 访问到。
// koa-static 找不到文件会往下走，所以两个目录可以叠加挂载。
const uploadDir = process.env.UPLOAD_DIR;
if (uploadDir && path.resolve(uploadDir) !== path.resolve(publicDir)) {
  app.use(koaMount('/public', koaStatic(uploadDir)));
}

// 后台管理端是单页应用：/admin/system/users 这类深链接在磁盘上没有对应文件，
// koa-static 会放行到最后变成 404 —— 也就是生产环境下刷新页面必挂。
// 这里把「/admin 下、没有扩展名、最终 404」的 GET 请求回落到 index.html，交给前端路由。
const adminIndex = path.join(publicDir, 'admin', 'index.html');
app.use(async (ctx, next) => {
  await next();
  if (
    ctx.status === 404
    && ctx.method === 'GET'
    && ctx.path.startsWith('/admin')
    && !path.extname(ctx.path)
    && fs.existsSync(adminIndex)
  ) {
    ctx.type = 'html';
    ctx.body = fs.createReadStream(adminIndex);
  }
});

// 后台管理端构建产物
app.use(koaMount('/admin', koaStatic(path.join(publicDir, 'admin'))));

// format response
app.use(response);

// format query
app.use(arrayQueryFormat);

// decode token
app.use(authDecode);

// single token validate
app.use(tokenValidate);

// permissions filter
app.use(permissionsFilter);

// cache query
app.use(cacheQuery);

// controller
app.use(controller());

initDbData().then(() => {
  jobs();
  app.listen(port);
  log.info(`Server started at port ===> ${port}`);
}).catch(error => {
  log.error('Startup failed: ' + error.message);
  process.exit(1);
});
