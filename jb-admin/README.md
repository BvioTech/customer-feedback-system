# jb-admin

jbskeleton 的后台管理端：Vue 3 + Vite + TypeScript + Element Plus + fast-crud。

> 完整说明在仓库根目录：
> - 架构与目录 → [`../docs/architecture.md`](../docs/architecture.md)
> - 安装、运行、部署 → [`../docs/setup.md`](../docs/setup.md)
> - **已知问题** → [`../docs/known-issues.md`](../docs/known-issues.md)
> - 加页面的完整规则 → [`../.claude/skills/jb-admin-page/SKILL.md`](../.claude/skills/jb-admin-page/SKILL.md)
> - 列表页列配置 → [`../.claude/skills/fast-crud-columns/SKILL.md`](../.claude/skills/fast-crud-columns/SKILL.md)

## 命令

```bash
yarn install
yarn dev                                  # vite，默认 5173，访问 /admin/
yarn build                                # 类型检查 + 构建，产物在 dist/
yarn lint                                 # eslint --fix
yarn format                               # prettier
node code_generator.js name=order p=business   # 生成页面骨架（参数不带 --）
```

## 30 秒上手

一个列表页 = 三个文件 + 两处注册。

```
src/views/business/order/
├── OrderList.vue    # 列表页外壳，套 <fs-crud>
├── crud.ts          # 列、搜索、表单、请求 —— 日常改这里
└── OrderView.vue    # 详情页
```

生成器**不会注册任何东西**，还要手动补：

1. `src/router/routes.ts` 加路由（详情页记得 `props: true`），并加进 `routes` 汇总数组
2. `src/menu/index.ts` 加菜单，`url` 要和路由 `path` 完全一致

## 三个必须记住的点

- **不启用自动导入**：`vite.config.ts` 没有注册 unplugin，这是有意保持的约定。
  `ref`、`onMounted`、`ElMessage` 都要显式 import。
- **接口返回的就是业务数据**：axios 拦截器在 `code === 200` 时直接返回 `res.data`，
  非 200 会弹提示并 reject，调用处只写成功分支。
- **fast-crud 的公共配置在 `src/main.ts`**：分页参数映射、公共列、
  `basic` / `readonly` / `hidden` 三个列简写都在那里，页面里只写差异。

## 环境变量

`.env.development`（开发）/ `.env`（生产）：

| 变量 | 说明 |
|---|---|
| `VITE_APP_BASE_API` | 后端地址，要和 `koa-server` 的 `PORT` 对上；同域部署留空 |
| `VITE_APP_TITLE` | 浏览器标题 |
| `VITE_APP_BASE_URL` | 部署基础路径，默认 `/admin/` |
| `VITE_APP_MOCK` | `true` 时用 `admin/123456` 免后端登录，**提交前确认是 false** |
