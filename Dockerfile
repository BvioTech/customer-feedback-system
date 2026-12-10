# jbskeleton 一体化镜像：前端构建产物打进后端的 public/admin，一个容器同时提供 API 和后台
#
#   docker compose build
#   docker compose up -d
#
# 构建上下文是仓库根目录（需要同时访问 jb-admin 和 koa-server）。
#
# 默认走国内 npm 源：官方源在国内网络下经常连不上，或者因为宿主机时钟导致
# 证书校验失败（报 certificate has expired）。要用官方源：
#   docker compose build --build-arg NPM_REGISTRY=https://registry.yarnpkg.com

# ---------- 1. 构建后台管理端 ----------
FROM node:22-alpine AS admin-builder
ARG NPM_REGISTRY=https://registry.npmmirror.com
WORKDIR /build

# 先只拷依赖清单，让 yarn install 这层能命中缓存
COPY jb-admin/package.json jb-admin/yarn.lock ./
RUN yarn config set registry "$NPM_REGISTRY" && yarn install --frozen-lockfile --network-timeout 600000

COPY shared/ /shared/
COPY jb-admin/ ./
# 走 .env（production）：VITE_APP_BASE_API 为空 => 同源相对路径
#                        VITE_APP_BASE_URL=/admin/ => 与下面的静态挂载对应
RUN yarn build

# ---------- 2. 安装后端依赖 ----------
# 这一段刻意用 Debian slim 而不是 alpine：
# bcrypt / sharp 在 glibc 上有官方预编译产物，装上就能用；
# alpine 是 musl，两个包都得现场编译，要先 apk add python3 make g++ —— 既慢又多一个
# 「apk 源必须可达」的前提。运行阶段必须和这里同一套 libc，所以下面也用 slim。
FROM node:22-slim AS server-deps
ARG NPM_REGISTRY=https://registry.npmmirror.com
WORKDIR /deps

COPY koa-server/package.json koa-server/yarn.lock ./
# 内部 agent SDK 以本地 tarball 形式安装，必须先于 yarn install 拷进来
COPY koa-server/vendor ./vendor
RUN yarn config set registry "$NPM_REGISTRY" && yarn install --frozen-lockfile --production --network-timeout 600000

# ---------- 3. 运行 ----------
FROM node:22-slim
WORKDIR /app

# app.js 据此读取 .env.compose；本镜像不带 env 文件，配置一律由容器环境变量注入
ENV NODE_ENV=compose

# 编译好的依赖直接搬过来，运行镜像里不留编译工具链
COPY --from=server-deps /deps/node_modules ./node_modules
COPY shared/ /shared/
COPY koa-server/ ./
COPY --from=admin-builder /build/dist ./public/admin

# 上传目录挂数据卷。不能挂 /app/public —— 那会把上面的 public/admin 盖掉
ENV UPLOAD_DIR=/app/data/upload
RUN mkdir -p /app/data/upload /app/logs

EXPOSE 80

# 容器编排负责重启，不需要 pm2 再包一层
CMD ["node", "app.js"]
