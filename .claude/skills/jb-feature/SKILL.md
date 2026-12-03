---
name: jb-feature
description: 在 jbskeleton 上做一个完整业务功能的端到端流程——从需求澄清、写 tasks/plan.md、后端建模与接口、到后台页面与菜单、权限收尾和验收。用户说「加一个 XX 模块 / 做一个 XX 管理 / 我要做一个 XX 系统」时先读它。
---

# 做一个完整功能

一个业务功能在这套脚手架里的标准形态：

```
后端 src/package/<name>/{model,controller}  →  API /<name>
前端 src/views/<parent>/<name>/{XxxList.vue,crud.ts,XxxView.vue}  →  路由 + 菜单
```

## 第 0 步：先问清楚，再动手

用户只给了一句话（「做个订单管理」）时，**先确认这几件事再写代码**，一次问完：

1. 这个实体有哪些字段？哪些必填？哪些是枚举/字典？哪些关联到人或别的实体？
2. 列表要能按什么搜索、按什么排序？
3. 谁能看、谁能改？要不要「只看自己的数据」？
4. 除了增删改查，还有什么动作（审核、导出、状态流转）？

问题不影响前面几步的，就先做能做的，边做边确认。用户说「你看着办」就按常规默认值定，
把假设写进 `tasks/plan.md` 里，别停下来。

## 第 1 步：写计划

看 `tasks/plan.md`。没有就建一份，用清单表格，**按依赖顺序排**：

```markdown
# 订单管理

| # | ✓ | 任务 | 优先级 | 依赖 |
|---|---|------|--------|------|
| 1 | [ ] | 后端：order 模块（model 字段 + 默认 CRUD） | 高 | |
| 2 | [ ] | 后端：GET /order/stats 统计接口 | 中 | 1 |
| 3 | [ ] | 前端：订单列表页 + crud 列配置 | 高 | 1 |
| 4 | [ ] | 前端：注册路由与菜单 | 高 | 3 |
| 5 | [ ] | 前端：订单详情页 | 中 | 3 |
| 6 | [ ] | 权限：非管理员只看自己的订单 | 中 | 1,3 |

## 已确认的前提
- 状态枚举：待确认 / 已发货 / 已完成 / 已取消，走 dict 表 type=orderStatus
```

**一次只做一件事**，做完一项立刻打勾、更新 `tasks/current.md`、追加 `tasks/history.md`。

## 第 2 步：后端先行

细节读 `koa-server-module`。顺序：

```bash
cd koa-server
yarn add-model --name=order --title=订单 --desc=订单管理
```

1. 改 `src/package/order/model/index.js`，把字段定义全（**要搜索的字段必须显式声明类型**）。
2. `controller/index.js` 里默认 CRUD 就够用的就不动；有额外动作再加 key，
   注意具体路径写在 `'GET /:id'` 之前，删除用 `DEL`。
3. 需要数据隔离，在 `getAll` 里用 `baseGetAll(ctx, Model, extendQuery)` 加条件。

后端做完，**先确认接口通了再写前端**。不要为此长跑 `yarn dev`，用现成的冒烟测试：

```bash
cd koa-server && yarn smoke
```

它会在临时端口 + 临时库上把服务完整跑一遍（登录、鉴权、分页、增删改），跑完自动退出并删库，
不会干扰用户已经开着的 dev 服务。需要验证你新加的接口，就往 `util/smokeTest.js` 里加一条 check。

用户已经开着服务时，也可以直接打一次性请求：

```bash
curl -s "http://localhost:16000/order?pageSize=1" -H "Authorization: Bearer <token>"
```

## 第 3 步：前端页面

细节读 `jb-admin-page` 和 `fast-crud-columns`。

```bash
cd jb-admin
node code_generator.js name=order p=business     # 参数不带 --
```

然后**三件事一个都不能漏**：

1. `src/router/routes.ts` 加路由（列表 + 详情，详情要 `props: true`），并加进 `routes` 汇总
2. `src/menu/index.ts` 加菜单，`url` 和路由 `path` 对齐
3. `crud.ts` 里把业务列补齐，字段名和后端 schema 一一对应

枚举优先落到后端 `dict` 表 + 前端 `dictByType('orderStatus')`，
只在本页用的一次性枚举才写 `dict({ data: [...] })`。

## 第 4 步：权限收尾

细节读 `jb-auth-permission`。新接口重启后会自动进 `Api` 表，默认「登录即可访问」。

- 要公开 → `Api.auth = 0` 或加进 `config/apiAccessConfig.js`
- 要按人授权 → `Api.auth = 1` + `Right` 记录
- 要行级隔离 → 在 controller 里加 `extendQuery`
- 前端业务路由记得 `meta.auth = true`

## 第 5 步：交付前对一遍

- [ ] 后端文件夹名 = 接口前缀 = 前端 `basePage('xxx')` 的字符串
- [ ] schema 里声明了所有要搜索/排序的字段
- [ ] 路由和菜单都注册了，`name` 全局唯一
- [ ] 前端所有 `ref` / `onMounted` / `ElMessage` 都显式 import 了（本项目**没有**自动导入）
- [ ] 新增/编辑/删除三个请求都试过（编辑要带 `_id`，删除 id 走 query）
- [ ] `tasks/plan.md` 打勾了，`current.md`、`history.md` 更新了
- [ ] 没有留下长跑的 dev 进程

## 客户端 App（可选的第三部分）

后台之外还要面向终端用户的应用时，**新建一个平级目录**，用官方脚手架初始化，
共用同一套 `koa-server` API：

```
my_project/
├── koa-server/
├── jb-admin/
└── my_app/        # flutter create / vite create / 小程序原生 / electron-vite
```

选型跟随用户要求；没说就按场景推荐（移动端 Flutter、投放页 Vue+Vite、
微信生态小程序、桌面 Electron），确认后再动手。
接口约定和后台完全一致：`{ data, code, message }` + `Bearer` token。
