---
name: koa-server-module
description: 在 jbskeleton 的 koa-server 后端新增或修改业务模块时使用——建 Mongoose 模型、写 controller、挂接口、用 baseController 的默认 CRUD、处理分页与查询参数。涉及 src/package/、addModel、ctx.success/ctx.error、接口约定时都读它。
---

# koa-server 模块开发

后端在 `koa-server/`。一个「模块」= `src/package/<模块名>/` 一个文件夹，它同时决定了
**数据模型**和**接口前缀**。没有集中式的路由表，改路由就是改 controller 的导出对象。

## 1. 生成骨架

```bash
cd koa-server
yarn add-model --name=order --title=订单 --desc=订单管理
```

- 参数走 minimist，**必须带 `--`**（和前端 `code_generator.js` 相反）。
  用 npm 的话要写 `npm run add-model -- --name=order`。
- `--name` 就是文件夹名，也是接口前缀和前端 `basePage('order')` 里的字符串，用**小写单数**。
- 已存在同名文件夹会直接报错退出，不覆盖。
- 生成 `controller/index.js` + `model/index.js`，接上 5 个标准 CRUD。生成完就能用，
  但**必须回头改 model 的字段**——模板只给了 `title` / `desc`。

`service/` 目录是可选的，复杂逻辑（外部调用、多模型事务、导出）放这里，controller 只做参数校验和响应。

## 2. controller 的契约

```js
module.exports = {
  name: '订单',            // 实体名，会写进 Api 表，后台权限页面显示用
  description: '订单管理',  // 同上
  // key = '中文动作名@METHOD /路径'，动作名可省略（省略时框架按 method 自动取「列表/id查询/创建/更新/删除」）
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  'PUT /': update,
  'DEL /': del,
};
```

框架（`src/controller.js`）在启动时扫描 `src/package/*/controller/index.js`：

- **含 `/` 的 key 才当路由**，不含 `/` 的 key（`name`、`description`）当模块配置。
- **method 取 key 的前 4 个字符**。所以删除写 `DEL`，**不是 `DELETE`**；`PUT ` 后面那个空格不能少。
  合法开头只有 `GET `、`POST`、`PUT `、`DEL `，其它会被忽略并打 error 日志。
- 路径 = `/<文件夹名>` + key 里 method 之后的部分。文件夹名 `home` 特殊，前缀为空
  （所以 `/login`、`/register` 挂在 `home` 模块下）。
- 文件夹名以 **`-disable` 结尾的模块整个跳过不注册**。要临时关掉一个模块，重命名即可
  （现成的 `miniapp-disable` 就是这么关的）。
- 每个 key 都会被登记进 `Api` 集合（权限体系靠它，见 `jb-auth-permission`）。
  **改了路径之后**，旧记录会在下次启动时被标记 `deprecated: true`（只标记不删除，
  这样原来配好的 `auth` 和 `Right` 授权在路径改回来时还能复用），并且不再参与鉴权。

### 路由顺序有坑

koa-router 先注册先匹配。`'GET /:id'` 会吃掉 `'GET /stats'`，**具体路径必须写在 `/:id` 前面**：

```js
module.exports = {
  name: '订单',
  '统计@GET /stats': stats,   // ✅ 放前面
  'GET /': getAll,
  'GET /:id': getById,
};
```

### handler 写 null = 用默认实现

value 写 `null` 时框架自动接 `src/baseController.js` 的对应实现，此时
**`model/index.js` 必须存在**（框架把 model 传给 baseController）。
只有 `'GET /'` 和 `'GET /:id'` 两个 GET 会被自动接管，其它路径的 GET 写 null 等于没注册。

实践上更推荐生成器的写法——显式包一层，方便以后插逻辑：

```js
const baseController = require('../../../baseController');
async function getAll(ctx) { return baseController.baseGetAll(ctx, Model); }
```

`baseGetAll(ctx, Model, extendQuery)` 的第三个参数可以强行叠加查询条件，做数据隔离很好用：

```js
async function getAll(ctx) {
  // 非管理员只看自己的单
  const scope = ctx.user.role === 'admin' ? {} : { createdBy: ctx.user._id };
  return baseController.baseGetAll(ctx, Model, scope);
}
```

## 3. model 的契约

```js
const mongoose = require('../../../db');   // 注意：是项目自己的 db 模块，不是 mongoose 包

const { Schema } = mongoose;

const schema = new Schema({
  title: String,
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', autopopulate: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
}, {
  strict: false,                                              // 允许写入未声明字段
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
});

schema.plugin(require('mongoose-autopopulate'));

module.exports = mongoose.model('Order', schema);   // 模型名首字母大写
```

要点：

- `strict: false` 是全局风格，前端多传的字段会被原样存下。方便，但也意味着写错字段名不会报错。
- 关联字段标 `autopopulate: true` 就会自动带出整个关联文档（列表接口也会），
  数据量大时注意这是 N+1 的来源；不想自动带出就去掉，改由前端传 `populate=owner`。
- 需要人类可读的自增编号，参考 `src/package/account/model/index.js` 里的
  `mongoAutoId.hook(schema, { business: 'account', startsAt: 1000, step: 1 })`，
  它会维护一个 `id` 数字字段（前端列表默认就显示这个 `id` 列）。
- `basePost` / `basePut` 会自动填 `createdBy` / `updatedBy` = `ctx.user._id`，模型里声明这两个字段即可。

## 4. 默认 CRUD 的行为（前端对接必须知道）

| key | 实现 | 说明 |
|---|---|---|
| `GET /` | `baseGetAll` | 分页列表，返回 `{ items, currentPage, pageSize, totalNum, isMore }` |
| `GET /:id` | `baseGetById` | 单条，支持 `?populate=a,b` |
| `POST /` | `basePost` | body 传**数组**则批量插入，返回条数 |
| `PUT /` | `basePut` | 按 **body 里的 `_id`** 更新；传数组则批量 |
| `DEL /` | `baseDel` | 按 **query 参数 `id`** 删除，支持 `?id=a,b,c` 或数组 |

id 放哪都行：`PUT` / `DEL` 都会依次找 `body._id` → `body.id` → `:id` 路径参数 → `?id=`。
习惯写法是 `PUT` 放 body、`DEL` 放 query，跟着写就不会错；找不到 id 时会明确报错而不是静默失败。

### 列表支持的 query 参数

| 参数 | 作用 |
|---|---|
| `currentPage` / `pageSize` | 分页，默认 1 / 10 |
| `orderProp` + `orderAsc` | 单字段排序，`orderAsc='true'` 升序；含 `.` 时只取第一段 |
| `orderBy` | JSON 字符串，多字段排序。都不传时默认 `{ sort_weight: 1, createdAt: -1 }` |
| `populate` | 逗号分隔或数组，按需展开关联 |
| `dateRange` | 长度 2 的数组，按 `createdAt` 区间过滤 |
| 任意 schema 字段 | 见下面的自动条件转换 |

`util/searchQueryFormat.js` 把普通 query 转成 Mongo 条件，规则按**字段在 schema 里声明的类型**走：

- String → `$regex` 不区分大小写模糊匹配
- Number / ObjectId → 等值
- Date → `$gte`
- Array → `$in`
- Boolean → `=== 'true'`
- `createdAt` / `updatedAt` 传单个日期 → 自动扩成当天 00:00 ~ 次日 00:00

**只有在 schema 里声明过的字段才会被当查询条件**。`strict: false` 让没声明的字段也能存进去，
但它们搜不了、排不了序，而且从模型上看不出数据的真实形状 —— 这个脚手架历史上就因此
积了一批"隐形字段"（见 `docs/known-issues.md` 第四轮）。

**规矩：controller 里写进去的字段，都要在 model 里声明。** 只有确实是自由结构的大对象
（表单内容、快照这类）才留给 `strict: false`。

`config/dataMap.js` 的 `queryMap` 是保留字黑名单。

## 5. 响应与错误

```js
ctx.success(data);              // -> { data, code: 200, message: undefined }
ctx.error(400, '库存不足');      // -> { data: null, code: 400, message: '库存不足' }
```

- **HTTP 状态码始终是 200**，业务状态在 body 的 `code` 里。前端拦截器认的是这个 `code`。
- controller 里 `throw new Error('xxx')` 会被 app.js 的兜底中间件转成 `ctx.error(400, 'xxx')`。
- 401 / 403 也走 `ctx.error()`，字段是 `message`，不是旧的 `msg`。
- `baseController` 的 catch 在**非生产环境**会把真实错误信息回给调用方
  （生产环境仍然只回 `Invalid entity` 之类的通用文案）。完整堆栈在 `koa-server/logs/`
  和 `yarn dev` 的终端输出里。

## 6. 现成的能力，别重复造

| 模块 / 文件 | 干什么 |
|---|---|
| `src/package/home` | `/login` `/register` `/resetPwd` `/changePWD` `/parseToken` |
| `src/package/account` | 系统账号 |
| `src/package/role` `right` `api` | 角色 / 授权 / 接口清单，见 `jb-auth-permission` |
| `src/package/dict` | 数据字典，前端 `dictByType('xxx')` 直接消费 |
| `src/package/notification` | 站内通知，对应前端顶栏的通知抽屉 |
| `src/package/log` | 请求日志，`src/middleware/logger.js` 自动落库 |
| `src/package/file` | 上传，`POST /file`，必须登录。`?type=local\|cos\|azure` |
| `src/package/form` | 动态表单；`POST /form/preview` 出 PDF（懒加载内联的 `util/pdfmake`） |
| `src/jobs/` | 放定时/启动任务，导出 `runOnStartup` 会在启动时自动执行 |
| `src/openai/` | OpenAI / Azure OpenAI。`createClient()` 按 `USE_AZURE=true` 选择，不配置密钥就不要调用。代理读 `HTTPS_PROXY` / `HTTP_PROXY` |
| `src/localization/` | i18n，按请求头 `locale` 切换，`ctx.i18n` |
| `util/excel.js` | Excel 导入导出 |
| `util/uploader/` | 本地 / COS / Azure 三种存储 |
| `src/redis/` | 配了 `REDIS_URL` 才启用；`shouldCachePath.js` 白名单里的 GET 会被缓存 |

## 7. 自检清单

改完一个模块，逐条对：

- [ ] 文件夹名 = 接口前缀 = 前端调用时的 model 字符串，三处一致
- [ ] `model/index.js` 里 `require('../../../db')`，最后 `mongoose.model('Xxx', schema)`
- [ ] controller 里读写的字段都在 schema 里声明了（不只是要搜索的）
- [ ] 需要人工排序的列表，schema 里声明了 `sort_weight: Number`
      —— `baseGetAll` 默认按 `{ sort_weight: 1, createdAt: -1 }` 排序，没声明这个字段等于只按时间倒序
- [ ] 具体路径写在 `'GET /:id'` 之前
- [ ] 删除用 `DEL` 不是 `DELETE`
- [ ] 新接口的默认权限是「需要登录」，要匿名访问见 `jb-auth-permission`
- [ ] 不需要的模块用 `-disable` 后缀关掉，不要删代码
