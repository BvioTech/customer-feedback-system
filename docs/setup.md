# 安装与运行

## 环境要求

- Node.js **22+**（Node 20 已于 2026-04 EOL；@azure/storage-blob 等依赖也已要求 22+）。推荐用 nvm 管理
- yarn：`npm install -g yarn`
- MongoDB（本地装或用远程实例都行）
- Redis：**可选**，配了才启用 token 缓存和 GET 缓存

## 一键初始化

```powershell
# Windows
.\init.ps1
```
```bash
# macOS / Linux / WSL
chmod +x init.sh && ./init.sh
```

脚本会：检查 Node 版本 → 交互式问项目名/端口/数据库 → 写两个 `.env.development`
→ 安装前后端依赖 → 生成启动脚本。

## 手动初始化

```bash
# 1. 后端
cd koa-server
cp .env.development .env.development.bak   # 想留底的话
#   编辑 .env.development：MONGO_URL 换成本项目独立库名、PORT、JWT_SECRET 换随机串
yarn install

# 2. 前端
cd ../jb-admin
#   编辑 .env.development：VITE_APP_BASE_API 端口和后端对上
yarn install
```

## 启动

分两个终端跑：

```bash
cd koa-server && yarn dev     # 看到 Server started at port ===> 16000
cd jb-admin   && yarn dev     # http://localhost:5173/admin/
```

首次启动后端会自动建：

- 角色 `admin`（全权限）和 `default`
- 账号 **`admin` / `JbAdmin@2026`** ← 登录后立刻改密码。启动前设 `ADMIN_PASSWORD` 可换成别的

## 部署（Docker 一体化，已验证）

前端构建产物打进后端镜像的 `public/admin`，一个容器同时提供 API 和后台，另起一个 mongo 容器。

```bash
cp .env.example .env          # 填 JWT_SECRET，没填 up 会直接报错退出
docker compose up -d --build
# 打开 http://localhost:${APP_PORT}/admin/   默认 8080
```

`.env`（给 compose 用的，和 `koa-server/.env.development` 不是一回事）：

| 变量 | 说明 |
|---|---|
| `APP_PORT` | 宿主机端口，默认 8080 |
| `DB_NAME` | 数据库名，每个项目用独立的 |
| `JWT_SECRET` | **必填**，随机长串。`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ADMINS` | 超级管理员用户名，逗号分隔 |
| `SINGLE_SESSION` | 单点登录开关 |
| `NPM_REGISTRY` | 构建时用的 npm 源，默认国内源 |

数据卷：`uploads`（上传文件）、`logs`、`mongodata`。
**上传目录不能挂在 `/app/public`** —— 那会把镜像里的 `public/admin`（前端产物）盖掉，
所以容器里用 `UPLOAD_DIR=/app/data/upload`，`app.js` 会把它一并挂到 `/public` 下对外提供。

常用命令：

```bash
docker compose logs -f app        # 看日志
docker compose up -d --build      # 改完代码重新发布
docker compose down               # 停止（数据卷保留）
docker compose down -v            # 连数据一起删
```

### 网络受限时

国内网络下构建可能卡在拉基础镜像或装依赖，两处都能绕：

```bash
# 1. 拉不到 docker.io 的基础镜像：先通过镜像源拉下来打上本地 tag
docker pull docker.m.daocloud.io/library/node:22-alpine
docker tag  docker.m.daocloud.io/library/node:22-alpine node:22-alpine
docker pull docker.m.daocloud.io/library/node:22-slim
docker tag  docker.m.daocloud.io/library/node:22-slim  node:22-slim

# 2. npm 源：默认已经是 registry.npmmirror.com，要换官方源
docker compose build --build-arg NPM_REGISTRY=https://registry.yarnpkg.com
```

> 后端镜像用的是 Debian slim 而不是 alpine：`sharp` 在 glibc 上有官方预编译产物，
> alpine（musl）则可能要现场编译。密码哈希已经从 `bcrypt`（原生模块）换成
> `bcryptjs`（纯 JS），所以工具链依赖已经比以前轻很多。

## 不用 Docker 的话

```bash
cd jb-admin && yarn build                 # 产物在 dist/
cp -r dist/* ../koa-server/public/admin/
cd ../koa-server
npm i -g pm2                              # pm2 没有写进依赖，要全局装
yarn start                                # 读 .env，NODE_ENV=production
```

同域部署时把 `jb-admin/.env` 的 `VITE_APP_BASE_API` 留空即可。

## 排查

| 现象 | 处理 |
|---|---|
| 启动报 `JWT_SECRET 未配置` | `.env` / `.env.development` 里必须有 `JWT_SECRET`，随便填个随机长串 |
| `Mongoose connection error` | MongoDB 没起，或 `MONGO_URL` 写错 |
| 前端请求全 404 | `VITE_APP_BASE_API` 的端口和后端 `PORT` 不一致 |
| 登录提示角色未定义或不允许进后台 | 角色在 `Role` 表，`canLoginAdmin` 为 false 就不能登录。见 `jb-auth-permission` skill 第 5 节 |
| 登录后马上又跳回登录页 | `JWT_SECRET` 改过，旧 token 全部失效，重新登录即可 |
| 登录提示「密码过于简单」 | 弱口令黑名单，换个密码 |
| 接口 400 | 开发环境的 message 就是真实错误；完整堆栈在 `koa-server/logs/` 或终端 |
| 页面白屏、控制台报 `ref is not defined` | 本项目没启用自动导入，补 `import { ref } from 'vue'` |
| 端口被占用 | `netstat -ano \| findstr :16000`（Win）/ `lsof -i :16000` |
| 依赖装不上 | `yarn config set registry https://registry.npmmirror.com/` 后重试 |
| 装完还是缺包 | 删 `node_modules` 和 `yarn.lock` 重装 |

## 多项目并存

一台机器跑多个基于本脚手架的项目时，**三样东西必须错开**：

1. MongoDB 库名（`MONGO_URL` 结尾）
2. 后端 `PORT`
3. 前端 vite 端口（`vite.config.ts` 里加 `server: { port: 5174 }`）
