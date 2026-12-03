---
name: jb-init-project
description: 用 jbskeleton 起一个新项目时使用——复制脚手架、改数据库名与端口、换 JWT 密钥、清掉示例代码、按需砍掉用不上的模块。用户说「基于这套脚手架做一个新项目 / 初始化项目」时读它。
---

# 从脚手架起新项目

## 1. 复制

```bash
# Windows PowerShell
robocopy D:\code\josley\jbskeleton D:\code\<新项目名> /E /XD node_modules dist .git logs cert tasks
```

`node_modules`、`dist`、`logs`、`.git` 都不要带过去。`docs/`、`.claude/`、`CLAUDE.md` 要带上——
它们是给后续 agent 的指引。

## 2. 改配置（这一步做不对后面全是坑）

### `koa-server/.env.development`

```bash
MONGO_URL=mongodb://127.0.0.1:27017/<新项目名>   # 必须独立库名，不要和别的项目共用
PORT=16000
JWT_SECRET=<随机长串>                            # 必填，没配服务启动会直接报错退出
```

生产环境把 `.env.example` 复制成 `.env` 再填。

### `jb-admin/.env.development`

```bash
VITE_APP_BASE_API = 'http://localhost:16000'     # 端口和后端 PORT 对上
VITE_APP_TITLE = '<项目名>'
VITE_APP_MOCK = false
```

`VITE_APP_BASE_URL` 默认 `/admin/`，对应后端 `app.js` 里挂的 `/admin` 静态目录
（`yarn build` 的产物放到 `koa-server/public/admin` 就能同域部署）。改了要两边一起改。

### 端口冲突

一台机器上跑多个项目时，后端 PORT 和前端 vite 端口都要错开。
前端端口在 `jb-admin/vite.config.ts` 里加 `server: { port: 5174 }`。

## 3. 装依赖

```bash
cd koa-server && yarn install
cd ../jb-admin && yarn install
```

Node 22+，用 yarn。装得慢就 `yarn config set registry https://registry.npmmirror.com/`。

## 4. 清掉示例代码

脚手架里带了一些上个项目的残留，**新项目应该删掉**，否则 agent 会照着错的样例写。

### 后端

| 路径 | 处理 |
|---|---|
| `src/package/miniapp-disable/` | 小程序登录 + 支付的参考实现，默认不注册。**启用前要先自己建 `mp_user` 和 `order` 模块**（它依赖的模型脚手架里没有）；不做小程序就整个删 |
| `src/package/form/` | 动态表单 + PDF 导出。不用就删，**同时删 `util/pdfmake/`（约 46MB，大头是中文字体）** |
| `src/openai/` | 不接 AI 就删 |
| `src/localization/` | 不做多语言可以留着不管，开销很小 |
| `cert/` | 空的微信支付证书占位。启用小程序支付前换成自己的 `apiclient_cert.p12`，用不到就删 |
| `src/package/dict/` `log/` `file/` `account/` `role/` `right/` `api/` `token/` `home/` | **保留**，是系统底座 |

### 前端

| 路径 | 处理 |
|---|---|
| `src/views/example/` + `src/router/example.ts` + 菜单里的「功能示例」 | 不用「在线表格」就删 |
| `src/dict/index.ts` | 把 `activityStatusDict` / `accountStatusDict` 之外的枚举换成本项目的 |
| `src/layout/components/AppMenu.vue` | 顶栏标题读 `VITE_APP_TITLE`，不用改死字符串 |
| `src/libs/externalApi.ts` | 只被「在线表格」的 API 选项功能用到，不用 JbExcel 就可以连组件一起删 |

删之前先 `grep` 一遍引用，别删出编译错误。

## 5. 定角色和初始账号

1. **角色集合**：`Role` 表是唯一来源，`Account.role` 存的是 `Role.name`，模型上没有 enum，代码里也没有角色白名单。
   加角色在后台「角色管理」新建即可。能不能进后台看 `canLoginAdmin`。
   接口权限在 `Role.permission`（`read`/`create`/`update`/`delete`）。
2. **默认管理员密码**：首次启动自动建 `admin` / `JbAdmin@2026`（`util/initDbData.js`，可用 `ADMIN_PASSWORD` 覆盖）。
   登录后立刻改密码；对外项目直接改这个初始值。

## 6. 起服务验证

```bash
cd koa-server && yarn dev      # 看到 "Server started at port ===> 16000" 和 Mongoose connected
cd jb-admin  && yarn dev       # 打开 http://localhost:5173/admin/
```

用 `admin` / `JbAdmin@2026` 登录，进「系统管理 → 用户管理」能出列表就算通了。

> 这两条命令是**给用户跑的**。agent 自己不要长跑 dev server；需要验证时让用户跑，
> 或者放后台并及时结束。

## 7. 收尾

- `git init` 并首次提交（`.gitignore` 已经排除了 `node_modules`、`dist`、`logs`、`.env`）
- 把 `CLAUDE.md` 顶部的项目名和一句话描述改成本项目的
- 在 `tasks/plan.md` 里写下第一版开发计划
- `docs/known-issues.md` 里已修的条目划掉，新发现的补上
