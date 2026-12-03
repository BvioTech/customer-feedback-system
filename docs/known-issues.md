# 已知问题清单

脚手架自带的问题。**动相关模块前先看一眼，别把坑当成自己写错了。**

---

# 一、已修复

以下问题已经在代码里改掉了，列在这里是为了说明「为什么这段代码长这样」。
想看具体改了什么：`git log` / `git diff <优化前的 commit>`。

| # | 问题 | 修法 |
|---|---|---|
| 1 | **JWT 不验签**：`util/jwt.js` 用 `jwt.decode`，`secret` 参数被忽略，任何人都能造 token 冒充用户 | 改用 `jwt.verify`；删掉硬编码的默认密钥，`JWT_SECRET` 缺失时启动直接报错 |
| 2 | **`role: 'user'` 登不进后台**：登录处写死 `['admin','sale','vendor','stock','viewer']`，和 `Account.role` 的 enum 对不上 | 提成 `LOGIN_ALLOWED_ROLES = ['admin','user']` 常量，和模型 enum 对齐 |
| 3 | **`Role.permission` 形同虚设**：`const { permission = [] } = decoded.role` 对字符串解构永远得到 `[]` | `permissions-filter` 里按角色名查 `Role` 表取 permission |
| 4 | **单点登录是死代码**：`token-validate` 里一个 `if (true)` 把 Redis / Token 表校验挡在后面 | 重写该中间件，单点登录改为 `SINGLE_SESSION=true` 显式开启 |
| 5 | **`skipPaging` 参数无效**：`baseGetAll` 传了 9 个参数，`pageHelper` 只声明 8 个 | `pageHelper` 补上该参数，为 true 时不加 limit/skip |
| 6 | **重复键判断恒为真**：`if (error.message.indexOf('duplicate key error'))`，找不到返回 -1 也是 truthy，导致新增失败一律报「无法插入重复数据」 | 改成 `> -1` |
| 7 | **批量 PUT 不等写入完成**：`basePut` / `baseMultiUpdate` 在 `forEach` 里发请求且不 `await`，接口先于写入返回 | 改成 `await Promise.all(...)` |
| 8 | **`baseMultiUpdate` 过滤条件写错**：`updateMany(row._id, ...)` 第一个参数必须是对象 | 改成 `{ _id: row._id }` |
| 9 | **`Model.remove` 已废弃**（mongoose 6 弃用、7 移除） | 改用 `deleteMany` |
| 10 | **错误全被吞掉**：所有 catch 只回一句 `Invalid entity` | 非生产环境返回真实错误信息，生产环境仍回通用文案 |
| 11 | **登录 IP 存不进去**：写的是 `loginIP`，schema 里是 `loginIp`，`strict:false` 让它悄悄多存了个字段 | 统一成 `loginIp` |
| 12 | **鉴权中间件响应结构不统一**：401/403 直接写 `ctx.body = { code, msg }`，字段是 `msg` 不是 `message` | 统一走 `ctx.error()` |
| 13 | **`yarn build` 跑不通（其一）**：`components/__tests__/HelloWorld.spec.ts` 引用了不存在的组件 | 删掉该测试和其它 Vue 模板残留 |
| 14 | **`yarn build` 跑不通（其二）**：三个组件用不带 `lang="ts"` 的 `<script>`，vue-tsc 报 TS6504 | `tsconfig.app.json` 打开 `allowJs` |
| 15 | **`yarn build` 跑不通（其三）**：`OptionsInput.vue` 引用的 `@/libs/externalApi` 从来不存在 | 按组件的调用契约补上该模块 |
| 16 | **依赖没声明**：`axios` / `lodash` / `dayjs` / `@element-plus/icons-vue` 源码里直接用，却只靠传递依赖 | 写进 `package.json` |
| 17 | **过期的自动导入残留**：`auto-imports.d.ts`、`components.d.ts` 是没启用的插件留下的（还声明了已删除的组件） | 删除，并移除两个没用上的 unplugin 依赖 |
| 18 | **菜单点进去空白页**：角色管理 / 权限管理 / 系统设置三条路由没有 component | 补上角色管理页；权限管理 / 系统设置暂时移除路由和菜单 |
| 19 | **`Api` 表孤儿记录**：路径改名后旧记录留在库里干扰权限配置 | 启动时把没有对应路由的记录标记 `deprecated` 并排除出鉴权；只标记不删除，路径改回来自动恢复 |
| 20 | **角色有两套模型**：`Account.role` 的 enum、登录白名单、`Role` 表三处各说各话 | 统一到 `Role` 表：模型去掉 enum、删掉代码里的白名单、登录改查 `Role` 并新增 `canLoginAdmin` 字段；补上「角色管理」页面 |
| 21 | **`views/task` 是死代码**：调用后端根本不存在的 `/task` 接口，也没有路由和菜单引用它 | 删除 |
| 22 | **上个项目的业务枚举残留**：`taskStatusDict` / `taskTypeDict` / `financeStatusDict` / `stores/common.ts` / `getTaskTypeLabel`；代码生成器还在每个页面里塞一个没用的 `commonStore` | 一并清掉，生成器模板也改了 |
| 23 | **`accountDict` 永远返回空数组**：兜底请求那行被注释掉了 | 恢复：store 里没有数据时去拉一次 |
| 24 | **`PUT` / `DEL` 的 id 位置不一致**，写错就静默失败 | 两个方法都依次找 `body._id` → `body.id` → `:id` → `?id=`，找不到时明确报错 |
| 25 | **`util/pdfmake` 占 98MB**：包含 43MB 字体源文件、8MB source map 和没被引用的 min 版本（字体已经内嵌在 `vfs_fonts.js` 里） | 删掉冗余文件，98MB → 46MB（已验证中文 PDF 仍能正常生成） |
| 26 | **一条样式实际不生效**：`public.less` 里用了 Vue 2 的 `/deep/`，但这是全局样式没有 scoped 需要穿透，且会让 css 压缩器解析失败 | 去掉 `/deep/` |
| 27 | **首屏包偏大**：`xlsx` / `exceljs` / `vue-json-pretty` 混在页面 chunk 里 | `manualChunks` 拆成独立的懒加载 chunk：`tableView` 1058KB → 116KB，`LogList` 22KB → 6KB |

## 第三轮：逐接口巡检发现的（59 个接口全跑了一遍）

| # | 问题 | 修法 |
|---|---|---|
| 28 | **后台改别人的账号，改的却是自己**：`PUT /account` 挂的是「更新当前登录人资料」的逻辑，而且只认 nickname/avatar 等 Account 里根本没有的字段 —— 用户管理里编辑用户等于什么都没做 | 拆成两个端点：`PUT /account/mine` 改自己，`PUT /account` 给管理员改任意账号（并禁止明文写 password） |
| 29 | **顶部「修改密码」必然失败**：前端调的 `/insResetPWD` 后端不存在，字段名也对不上 | 改调 `/changePWD`，字段映射成 `currentPassword` / `newPassword`；账号框改为只读展示（后端按 token 改自己的密码） |
| 30 | **通知铃铛整个是坏的**：`NotificationDrawer` 调的 4 个 `/notification*` 接口后端根本没有 | 新增 `notification` 模块（模型 + 列表 / 未读数 / 单条已读 / 全部已读 / 发送 / 删除），只能看自己的通知 |
| 31 | **PDF 能力没有任何入口**：`form/service` 里的 `makePreview` / `makePDF` 没被任何 controller 引用，46MB 的 pdfmake 是死代码；前端「在线表格」导出按钮调的 `/doc/preview` 也不存在 | 新增 `POST /form/preview`（懒加载 pdfmake，不拖慢启动），前端改调它 |
| 32 | **form 的三个接口一调就崩**：都在调 `intercepters.authentication`，而这个函数从来没有被定义过 | 在 `util/intercepters.js` 里补上，支持 `throwError` 和 `requireType` |
| 33 | **`PUT /form` 新建版本必失败**：`module: module \|\| currentForm.module` 里的 `module` 没在解构列表里，指向的是 CommonJS 的 `module` 对象，存库时报 `cyclic dependency detected` | 从 body 里解构成 `formModule` |
| 34 | **`GET /form/:id` 比别的模块多包一层**：返回 `{ data: { data, versionList } }` | 拉平成「记录字段在顶层 + versionList」，与其它模块一致 |
| 35 | **单元格缺 `attributes` 时 PDF 生成直接崩**，报错还看不出是哪一格 | 解构给默认值 |
| 36 | **权限不足返回 401**：`intercepters.isAdmin` / `isMine` 抛的是 401，前端会当成「登录过期」把人直接踢回登录页 | 改成 403 |
| 37 | **`userByOwnOrAdminGetAll` 的降级分支永远走不到**：内部调 `isAdmin(ctx)` 用了会抛错的默认参数 | 传 `false` |
| 38 | **账号搜索搜不到**：`account.getAll` 的 `$or` 用的是 schema 里不存在的 `nickname` / `email` | 换成 `username` / `name` / `phone` |
| 39 | **fast-crud 公共列的人员下拉分页参数写错**：`/account?page=1`，后端认的是 `currentPage` | 改正 |
| 40 | **示例页每次进入都 404**：`tableView` 请求不存在的 `/group` | 去掉该请求并注明原因 |
| 41 | **`GalleryUpload.vue` 无人引用** | 删除 |
| 42 | **非管理员一登录就弹错误提示**：`dictStore` 在后台静默拉 `/account`（管理员专属），失败会弹 ElMessage | `request` 增加 `silent` 选项，这类可选数据失败时静默降级 |
| 43 | **用户表单里的角色是写死的**：`[admin, user]` 两项，「角色管理」里新建的角色在这里选不到 | 抽出 `roleDict`，实时从 `Role` 表取，value 用 `Role.name` |
| 44 | **`miniapp-disable` 引用了不存在的模型**：`mp_user/model`、`order/model` 对应的目录是空的（原项目里就是空的），这份参考实现一旦启用就崩 | 删掉两个空目录，在文件头写明启用前要先自建这两个模块 |
| 45 | **`right` / `token` / `api` 的几个文件开头有多余空行**，导致后端整体 `eslint` 跑不干净 | 清理；现在后端 `npx eslint src/ util/*.js` 是 0 error |

## 第四轮：补齐 schema 里缺失的字段

代码在读写、但模型里没声明的字段，靠 `strict: false` 存着能跑，代价是
**它们不能作为查询条件**（`searchQueryFormat` 只处理 schema 里声明过的路径），
而且从模型上看不出数据的真实形状。

| # | 问题 | 修法 |
|---|---|---|
| 46 | **`Token.expierdAt` 拼错了**：代码里用的一直是 `expiredAt`，声明的那个字段永远是空的 | 改名为 `expiredAt`（`SINGLE_SESSION` 的过期查询依赖它） |
| 47 | **后台新建用户必然失败**：`register` 硬性要求 `phone`，而用户管理的表单里根本没有手机号字段 | 改为「账号和手机号至少填一个」；用户管理补上手机号列（并修掉 `$or` 里 `phone` 为 undefined 时会匹配所有文档的写法） |
| 48 | **「登录IP」列一直是空的**：前端列名写的是 `loginIP`，schema 里是 `loginIp` | 改正列名 |
| 49 | **`Account` 缺 6 个字段**：`nickname` `avatar` `gender` `age` `birthday` `lastActiveDate`（`PUT /account/mine` 和 `GET /account/mine` 一直在写），外加常用的 `email` | 补进 schema，现在可以按它们查询 |
| 50 | **`Api` 缺 `name` / `description`**：`recordMappingApi` 一直在写，权限页面要靠它们展示模块名 | 补进 schema |
| 51 | **`Form` 缺 `desc` `type` `module` `fields`**：创建、更新、复制三处都在读写 | 补进 schema，`type` / `module` 现在可作为筛选条件 |

## 第五轮：部署与前端实测

部署方案此前从没被验证过 —— 我写在文档里的那套是照着 Dockerfile 推的，实际上整条链路是断的。
这一轮把它跑通，并用 Playwright 对**部署出来的真实环境**点了一遍（18 项断言全通过）。

| # | 问题 | 修法 |
|---|---|---|
| 52 | **Docker 部署根本起不来**：`CMD ["npm","run","compose"]` 指向一个不存在的 script，容器起来即退，配合 `restart: unless-stopped` 无限重启 | 重写为仓库根目录的三阶段 `Dockerfile` + `docker-compose.yml`，直接 `node app.js` |
| 53 | **干净环境 `yarn install` 必失败**：两个 `yarn.lock` 里 1500+ 条 `resolved` 指向 `r.cnpmjs.org` / `r2.cnpmjs.org`，后者证书已过期。本机没暴露是因为 `node_modules` 已存在 | 统一换成 `registry.npmmirror.com`（路径格式一致，integrity 不变） |
| 54 | **生产环境刷新页面必挂**：`/admin/system/users` 这类深链接磁盘上没有文件，`koa-static` 放行到最后变成 404 | `app.js` 加 SPA 回落：`/admin` 下、无扩展名、最终 404 的 GET 回落到 `index.html` |
| 55 | **数据卷会盖掉前端产物**：上传文件直接落在 `public/` 下，挂 `/app/public` 就把 `public/admin` 盖没了 | 上传根目录改为 `UPLOAD_DIR` 可配置，容器里指向独立数据卷并一并挂到 `/public` |
| 56 | **JWT_SECRET 会被打进镜像**：原 `.dockerignore` 没排除 `.env*` | 显式排除所有 `.env*`（只放行前端构建要用的 `jb-admin/.env`，里面只有 VITE_ 公开变量）；配置一律由 compose 注入 |
| 57 | **`VITE_APP_MOCK=false` 关不掉 mock**：Vite 注入的是字符串，`'false'` 恒为真。后果是真实登录也弹「登录成功 (模拟数据)」，**而且跳过了 `dictStore.initValues()`** —— 所有 `dictByType()` 都是空的 | 显式比较 `=== 'true'`；提示只在真的走了 mock 分支时出现，字典初始化不再受它影响 |
| 58 | **「修改密码」和通知铃铛没有入口**：`changeUserPwd`、`NotificationDrawer`、`Bell` 都写了/import 了，模板里一个都没渲染，下拉菜单只有「退出登录」 | 补上铃铛（带未读角标）和下拉里的「修改密码」 |
| 59 | **`@vueuse/core` 没声明**：`SideMenu.vue` 在用，只靠传递依赖 | 写进 `package.json` |
| 60 | **菜单不按权限过滤**：所有登录用户看到同样的菜单，非管理员点进去就是 403 | `MenuItem.roles` + 按角色过滤，子项被过滤光的父项自动隐藏；`userStore.isAdmin` 作为按钮级权限的约定入口 |
| 61 | **权限管理页缺失**：`Api` / `Right` 只能直接改库 | 新增「权限管理」页（接口清单改访问级别 + 用户授权两个标签） |
| 62 | **`build-docker.js` / `koa-server/Dockerfile` / `koa-server/docker-compose.yml` 与新方案冲突** | 删除，统一到根目录那套 |

## 第六轮：依赖升级 + bcryptjs

把两端依赖全部升到最新，并把 `bcrypt`（原生模块）换成 `bcryptjs`（纯 JS）。
升级过程中被暴露出来的问题：

| # | 问题 | 修法 |
|---|---|---|
| 63 | **`mongoAutoId` 的 pre-save 钩子同时用了 `async` 和 `next`**：mongoose 7 起 async 钩子不再接收 `next`，一保存就报 `next is not a function` | 改成纯 async（靠 Promise 表达成败） |
| 64 | **`PUT /form` 不传 version 时写入 `version: undefined`**：原来拿 undefined 去比必然不等于当前版本，直接走「新建版本」分支。mongoose 9 的校验更严，这才暴露出来 | 不传时按「原地更新」处理 |
| 65 | **`mongoose.Types.ObjectId(id)` 少了 `new`**（2 处）：mongoose 7 起必须 new 调用 | 补上 |
| 66 | **`useNewUrlParser` 连接选项已被移除** | 删掉 |
| 67 | **路由注册带结尾斜杠**：`@koa/router` 15（path-to-regexp 8）对结尾斜杠严格匹配，注册成 `/account/` 会让 `/account` 404 | 注册时统一去掉结尾斜杠，和 `Api` 表的规范化保持一致 |
| 68 | **`util/auth.js` / `util/accessValidation.js` 是坏死文件**：CJS `require` 混 ESM `export default`，一旦被 require 就是 SyntaxError；逻辑也是废的（`validateRole` 永远返回假值，`accessValidation` 读的是早就不用的 `ctx.headers.token`）；且无人引用 | 删除 |
| 69 | **`Cell.vue` 的两处 `@click.native`**：Vue 3 已移除 `.native` 修饰符，这两个 radio 的点击处理**一直不会触发** | 改成 `@click` |
| 70 | **`main.ts` 里一条多余的 `@ts-ignore`**：换成 `@ts-expect-error` 后被 TS 指出「下一行本来就没错」 | 删掉 |
| 71 | **4 个从未被引用的依赖**：`koa-jwt` / `node-xlsx` / `wechat-pay-v3` / `wechatpay-node-v3` | 移除 |
| 72 | **`@vueuse/core` 只靠传递依赖**（上一轮已补）、`vuedraggable` 与 `v-calendar` 的 `latest` 指向 Vue 2 版本 | 两者改用 `next` tag（分别是 4.x / 3.x） |
| 73 | **`findOneAndUpdate` 的 `new: true` 选项已废弃**（mongoose 9 每次启动都警告） | 7 处改成 `returnDocument: 'after'` |

### 升级中做的取舍

- **Node 基线 20 → 22**：Node 20 已于 2026-04 EOL，且 `@azure/storage-blob` 最新版要求 `>=22`。
  Dockerfile、init 脚本、两个 `package.json` 的 `engines` 都已同步。
- **TypeScript 固定在 5.9，没上 7**：TS 7 是 Go 重写版，包结构变了，`vue-tsc` 3 还读不了它的
  `./lib/tsc` 子路径。等 Vue 工具链跟上再升。
- **agenda 5 → 6 是重写级改动**：v6 把存储后端拆成了独立包，构造参数从 `{ db }` 变成
  `{ backend: new MongoBackend(...) }`，任务处理器也不再有 `done` 回调。
  已按新 API 改写并加装 `@agendajs/mongo-backend`。
- **Vite 4 → 8 换成了 Rolldown 打包器**：`manualChunks` 只接受函数形式了。
  好处很明显：构建从 13 秒降到 0.8 秒，入口 chunk 从 1576KB 降到 1051KB。
- **ESLint 8 → 10 需要迁移到 flat config**（.eslintrc 已被移除）。
  后端用官方 `FlatCompat` 把 `airbnb-base` 原样桥接进来，规则集和升级前完全一致；
  前端的 `@vue/eslint-config-typescript` 14 比 12 严了一档，把 `no-explicit-any` 和
  `no-unused-vars` 调回原来的力度（fast-crud 的回调签名里 `any` 是惯用写法）。

## 由此带来的两个行为变化

- **`JWT_SECRET` 现在是必填**。没配的话服务启动就抛错退出（以前会静默使用一个公开的默认密钥）。
  `.env.development` 里已经有默认值；生产环境记得在 `.env` 里配。
- **老 token 全部失效**。改用 `verify` 之后，用旧密钥签发或伪造的 token 一律 401，需要重新登录。

---

# 二、仍然存在

## 🟡 1. `util/pdfmake` 仍占 46MB

冗余文件已经清掉，剩下的大头是 `vfs_fonts.js`（43.7MB，中文字体的 base64 内嵌数据）和
`pdfmake.js`（2.9MB）。这是「PDF 里要能写中文」的必要成本。
**不做动态表单 / PDF 导出的话，删掉 `src/package/form/` 和 `util/pdfmake/` 就能全部省掉。**

> 注意：git 历史里还留着优化前那 98MB。介意仓库体积的话，分发时按
> `jb-init-project` 的做法用 robocopy 排除 `.git`，或者 `rm -rf .git && git init` 重开。

## 🟢 2. 系统设置页还没有

`Api` / `Right` 已经有「权限管理」页了。系统设置页没做，也没有对应的后端模型 ——
真要做的话得先想清楚「设置」存什么，`dict` 表其实已经能覆盖大部分配置项。

## 🟡 3. 角色用名字而不是 ObjectId 关联

`Account.role` 存的是 `Role.name` 字符串（自然键），不是 `ObjectId` 引用。
好处是 `ctx.user.role === 'admin'` 这类判断到处都能直接用、token 里也不用带整个角色对象；
代价是**角色改名会让已有账号失联**（所以「角色管理」页把 `name` 设成了创建后不可编辑）。
要做严格 RBAC 的话，把 `Account.role` 改成 `ObjectId + ref: 'Role' + autopopulate`，
同时改 `login` 的 `genToken` payload 和所有比较角色字符串的地方。

## 🟢 4. 示例代码

保留了两处，都是有用的参考，不是残留：

- 前端 `src/views/example/`：「在线表格」(JbExcel) 的功能演示
- 后端 `src/package/*-disable/`：小程序登录、会员、订单的参考实现，默认不注册

起新项目时按 `jb-init-project` skill 决定留不留。

## 🟢 5. 前端不启用自动导入

`vite.config.ts` 没有注册 `unplugin-auto-import` / `unplugin-vue-components`，
**这是有意保持的约定**：显式 import 对人和 agent 都更好读。
所有 `ref`、`onMounted`、`ElMessage`、图标都要显式 import。

## 🟢 6. 表单解析器会执行管理员写的代码

`src/libs/externalApi.ts` 的 `parseApiResponse` 用 `new Function` 执行「在线表格」里
管理员填写的解析器代码。信任级别 = 能进后台配表单的人。
不要把不受信任来源的解析器代码存进库里。

## 🟡 7. 在线表格的单元格组件还有旧写法

`.native` 修饰符已经改掉（见第 69 条）。`src/components/JbExcel/Cell/Cell.vue` 仍是示例级代码：
直接改 props（`vue/no-mutating-props`），还有一处 `v-else-if` 被前面的条件盖住、永远执行不到。

功能上目前正常（`yarn build` 和 `yarn e2e` 都过），但真要改这个文件之前建议先把这几条理顺。
后端 `npx eslint src/ util/*.js` 是 0 error。

## 🟢 8. 入口 chunk 仍偏大

升级到 Vite 8 之后入口从 1576KB 降到约 1051KB，剩下的主要是 element-plus + fast-crud，
它们在首屏布局里就要用到，拆出去也一样得下载。
刻意没有再拆 —— fast-crud 的 `ui-element` 包着 element-plus，硬拆容易踩初始化顺序问题。
真要优化，方向是 element-plus 按需引入。
