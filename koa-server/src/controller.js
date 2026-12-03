/* eslint-disable */
const fs = require("fs");
// koa-router 已废弃（npm 上标记 deprecated），官方维护的是 @koa/router
const Router = require("@koa/router");

const router = new Router();
const {
  baseGetAll,
  baseGetById,
  basePost,
  basePut,
  baseDel,
} = require("./baseController");
const { recordMappingApi, pruneOrphanApis } = require("../src/package/api/service");
const log = require('../util/log');

function formatActionName(actionName, method, url) {
  if (actionName) return actionName;
  if (method === 'GET') {
    if (url === "GET /:id") return 'id查询';
    else return '列表';
  }
  if (method === 'POST') return '创建';
  if (method === 'PUT') return '更新';
  if (method === 'DEL') return '删除';
}

// 本轮启动登记到 Api 表的所有路由，注册完之后用来找出库里的孤儿记录
const apiRecordTasks = [];

function addMapping(router, mapping, prefix = "", model = null, f = "", config = {}) {
  let index = 0;
  const {name = f, description = ''} = config;
  for (const key in mapping) {
    const keyArr = key.split('@');
    let url = key;
    let actionName = '';
    if (keyArr.length === 2) {
      url = keyArr[1];
      actionName = keyArr[0];
    }
    let path = (prefix + url.substring(4).trimStart()).trimStart();
    // 去掉结尾的斜杠：@koa/router 15（path-to-regexp 8）对结尾斜杠是严格匹配的，
    // 注册成 '/account/' 的话请求 /account 会 404。根路径 '/' 保持原样。
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    const method = url.substring(0, 4).trimEnd();
    actionName = formatActionName(actionName, method, url);
    apiRecordTasks.push(
      recordMappingApi({ path, method, model: model ? f : "", index, actionName, name, description })
    );
    index += 1;
    switch (method) {
      case "GET":
        if (!mapping[key]) {
          if (url === "GET /") {
            router.get(path, async (ctx, next) => baseGetAll(ctx, model, next));
            log.debug(`Auto register [baseGetAll]: GET ${path}`);
          } else if (url === "GET /:id") {
            router.get(path, async (ctx, next) => baseGetById(ctx, model, next));
            log.debug(`Auto register [baseGetById]: GET ${path}`);
          }
        } else {
          router.get(path, mapping[key]);
          log.debug(`register URL mapping: GET ${path}`);
        }
        break;

      case "POST":
        if (!mapping[key]) {
          router.post(path, async (ctx, next) => basePost(ctx, model, next));
          log.debug(`Auto register [basePost]: POST ${path}`);
        } else {
          router.post(path, mapping[key]);
          log.debug(`register URL mapping: POST ${path}`);
        }
        break;
      case "PUT":
        if (!mapping[key]) {
          router.put(path, async (ctx, next) => basePut(ctx, model, next));
          log.debug(`Auto register [basePut]: POST ${path}`);
        } else {
          router.put(path, mapping[key]);
          log.debug(`register URL mapping: PUT ${path}`);
        }
        break;

      case "DEL":
        if (!mapping[key]) {
          router.del(path, async (ctx, next) => baseDel(ctx, model, next));
          log.debug(`Auto register [baseDel]: POST ${path}`);
        } else {
          router.del(path, mapping[key]);
          log.debug(`register URL mapping: DEL ${path}`);
        }
        break;

      default:
        log.error(`invalid API=> [${method}]: ${key}`);
        break;
    }
  }
}

function addController(router) {
  const basePath = `${__dirname}/package`;
  const files = fs.readdirSync(basePath);
  for (const f of files) {
    const filePath = `${basePath}/${f}`;
    if (
      fs.statSync(filePath).isDirectory() &&
      fs.existsSync(`${filePath}/controller/index.js`) &&
      !f.endsWith("-disable")
    ) {
      let filename = `/${f}`;
      if (filename === "/home") filename = "";
      log.debug(`process controller: /${f}...`);
      let model = null;
      if (fs.existsSync(`${filePath}/model/index.js`)) {
        model = require(`${filePath}/model/index.js`);
      }
      let contents = require(`${filePath}/controller/index.js`);
      const mapping = {}
      const config = {}
      for (let i in contents) {
        if (i.includes('/')) mapping[i] = contents[i];
        else config[i] = contents[i];
      }
      addMapping(router, mapping, filename, model, f, config);
    }
  }
}
module.exports = () => {
  // 扫描 /src/package下带有controller的文件夹，自动注册controller/index.js 里导出的路由。
  addController(router);
  // 登记完成后，把库里已经没有对应路由的 Api 记录标记为 deprecated。
  // 不阻塞路由返回，失败也只是记日志，不影响服务启动。
  Promise.all(apiRecordTasks)
    .then((keys) => pruneOrphanApis(keys.filter(Boolean)))
    .catch((e) => log.error(`Api 表清理失败: ${e.message}`));
  return router.routes();
};
