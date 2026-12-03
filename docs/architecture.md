# 架构说明

## 全景

```
┌────────────┐        ┌──────────────────────────────┐        ┌──────────┐
│  jb-admin  │        │          koa-server          │        │ MongoDB  │
│  Vue3+Vite │ ─────► │  Koa2 + Mongoose + JWT       │ ─────► │          │
│ Element+   │  HTTP  │  路由靠约定自动注册            │  ODM   └──────────┘
│ fast-crud  │ ◄───── │  {data, code, message}       │        ┌──────────┐
└────────────┘        └──────────────────────────────┘ ─────► │ Redis    │
      ▲                              ▲                        │（可选）   │
      │                              │                        └──────────┘
   管理员                      客户端 App（可选，自建目录）
```

- **koa-server**：唯一的数据出口。后台和客户端共用同一套 API。
- **jb-admin**：后台管理端，列表页由 fast-crud 驱动，配置化开发。
- **客户端**：Flutter / 小程序 / H5 / Electron，按项目需要另建平级目录，官方脚手架初始化。

## 后端

### 目录

```
koa-server/
├── app.js                    # 入口：装配中间件、启动、初始化数据、启动 jobs
├── config/
│   ├── apiAccessConfig.js    # 免鉴权路径白名单 / 黑名单
│   └── dataMap.js            # 查询参数保留字
├── src/
│   ├── controller.js         # 扫描 package/*/controller，自动注册路由
│   ├── baseController.js     # 默认 CRUD：baseGetAll/GetById/Post/Put/Del
│   ├── db/                   # Mongoose 连接（模块里 require('../../../db')）
│   ├── middleware/           # response / logger / auth-decode / token-validate /
│   │                         # permissions-filter / cacheQuery / arrayQueryFormat / mongoAutoId
│   ├── package/<模块>/        # 业务模块：controller/ model/ service/
│   │                         # 内置：home account role right api token dict log
│   │                         #       file notification department form
│   ├── jobs/                 # 导出 runOnStartup 的文件会在启动时自动执行
│   ├── redis/                # 配了 REDIS_URL 才启用；shouldCachePath 白名单缓存 GET
│   ├── openai/               # OpenAI / Azure OpenAI 封装
│   └── localization/         # i18n，按请求头 locale 切换
├── util/                     # jwt / cryptPWD / pageHelper / searchQueryFormat /
│                             # uploader（本地|COS|Azure）/ excel / addModel / pdfmake
└── public/                   # 静态资源；public/admin 放前端构建产物可同域部署
```

### 一个请求的生命周期

```
请求
 ├─ cors / koaBody / bodyParser        解析 body 与上传文件
 ├─ 取客户端 IP → ctx.state.ip
 ├─ logger                             计时 + 落库到 log 集合
 ├─ 错误兜底                            controller 里 throw 的错会变成 ctx.error(400, msg)
 ├─ ctx.state.redis
 ├─ i18n                               按 header 的 locale 设置 ctx.i18n
 ├─ /public、/admin 静态目录
 ├─ response                           挂上 ctx.success / ctx.error
 ├─ arrayQueryFormat                   把 a[]=1&a[]=2 归一成数组
 ├─ auth-decode                        Bearer token → ctx.user / ctx.decoded
 ├─ token-validate                     exp、账号存在性、status
 ├─ permissions-filter                 查 Api 表决定 放行 / 401 / 403
 ├─ cacheQuery                         白名单 GET 命中 Redis 直接返回
 └─ controller                         自动注册的业务路由
```

### 路由怎么来的

`src/controller.js` 启动时扫描 `src/package/*/controller/index.js`：

- 文件夹名 = URL 前缀（`home` 例外，前缀为空）
- 文件夹名以 `-disable` 结尾 → 整个跳过
- 导出对象里含 `/` 的 key 是路由：`'中文动作名@METHOD /path': handler`
- **method 取 key 的前 4 个字符**，所以是 `GET `、`POST`、`PUT `、`DEL `（不是 DELETE）
- handler 为 `null` → 自动接 `baseController` 的默认实现（要求同模块有 `model/index.js`）
- 每条路由都会登记进 `Api` 集合，供权限体系使用

### 数据契约

```jsonc
// 成功
{ "data": { ... }, "code": 200, "message": undefined }
// 失败（HTTP 状态码仍然是 200）
{ "data": null, "code": 400, "message": "库存不足" }
// 鉴权中间件的 401/403 也走 ctx.error，字段是 message
{ "data": null, "code": 401, "message": "Login expired, please login again" }
```

列表：

```jsonc
{ "items": [...], "currentPage": 1, "pageSize": 10, "totalNum": 42, "isMore": 1 }
```

## 前端

### 目录

```
jb-admin/
├── code_generator.js         # 生成页面骨架（参数不带 --）
├── vite.config.ts            # 别名 @ → src；base 取 VITE_APP_BASE_URL
├── src/
│   ├── main.ts               # 全局装配：Element Plus、fast-crud 全局配置、列简写插件
│   ├── router/               # routes.ts 汇总所有路由；index.ts 里是守卫
│   ├── menu/index.ts         # 静态侧边菜单，url 要和路由 path 对齐
│   ├── layout/               # AppLayout（顶栏 + 侧边菜单 + 多标签页）
│   ├── views/                # 页面：XxxList.vue + crud.ts + XxxView.vue
│   ├── stores/               # Pinia：user / page / dict / layout / common
│   ├── plugin/request/       # axios 实例 + 拦截器 + baseAdd/baseEdit/baseDel/baseGet/basePage
│   ├── dict/index.ts         # 全局字典定义
│   ├── components/           # JbUpload / JbExcel / NotificationDrawer
│   └── libs/                 # cookies / localStorage(lowdb) / log 等工具
```

### 关键约定

- **没有自动导入**（见 `docs/known-issues.md` 第 6 条），一切显式 import。
- axios 拦截器在 `code === 200` 时**直接返回 `res.data`**，非 200 弹 ElMessage 并 reject。
  调用处只写成功分支。
- token 存 cookie，请求自动加 `Authorization: Bearer`；401 自动跳登录。
- 多标签页由 `usePageStore` 管理，靠路由 `name` 识别，按用户持久化到 localStorage。
- fast-crud 的分页参数映射、公共列、`basic`/`readonly`/`hidden` 简写都在 `main.ts` 里，
  页面的 `crud.ts` 只写差异部分。

## 环境与端口

| | 默认值 | 配置位置 |
|---|---|---|
| 后端端口 | 16000 | `koa-server/.env.development` 的 `PORT` |
| 前端端口 | 5173 | vite 默认，可在 `vite.config.ts` 加 `server.port` |
| 前端访问后端 | `http://localhost:16000` | `jb-admin/.env.development` 的 `VITE_APP_BASE_API` |
| 数据库 | `mongodb://127.0.0.1:27017/jbskeleton` | `koa-server/.env.development` 的 `MONGO_URL` |
| 前端 base 路径 | `/admin/` | `VITE_APP_BASE_URL`，对应后端挂的 `/admin` 静态目录 |

后端按 `NODE_ENV` 选配置文件：`production` → `.env`，`compose` → `.env.compose`，其它 → `.env.development`。

## 部署

一体化 Docker 镜像（根目录 `Dockerfile` 三阶段）：

```
1. admin-builder  node:22-alpine   yarn install + yarn build  ->  dist/
2. server-deps    node:22-slim     yarn install --production  ->  node_modules/
3. runtime        node:22-slim     koa-server/ + dist -> public/admin
                                   CMD ["node", "app.js"]
```

`docker-compose.yml` 起 app + mongo 两个服务，配置全部由 compose 的 `environment` 注入
（镜像里不带任何 `.env` 文件，`.dockerignore` 显式排除）。

两个部署相关的实现细节：

- **SPA 回落**：`/admin/system/users` 这类深链接在磁盘上没有对应文件，`koa-static` 会放行到
  最后变成 404 —— 也就是刷新页面必挂。`app.js` 里对「`/admin` 下、无扩展名、最终 404」的
  GET 请求回落到 `index.html`，交给前端路由。
- **上传目录**：上传文件默认直接落在 `public/` 下，数据卷如果挂 `/app/public` 会盖掉
  `public/admin`。容器里用 `UPLOAD_DIR` 指到独立数据卷，`app.js` 把它一并挂到 `/public`。

详细步骤和网络受限时的绕法见 [setup.md](setup.md)。
