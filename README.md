# 客户反馈闭环系统

本项目基于 jbskeleton 的 Koa2、MongoDB、Vue 3 和 Element Plus。系统仅供内部员工使用，统一入口为 /admin/。员工网页通过 Koa API 保存工单、附件、流转记录和业务配置。

## 项目文档

| 文件 | 内容 |
| --- | --- |
| [飞书反馈导入](docs/飞书反馈导入.md) | 云文档、知识库链接和多维表格的来源管理、预览、材料与建单规则 |
| [系统设计](docs/系统设计.md) | 客服建单、产品评审、研发处理与留痕 |
| [前端设计](docs/前端设计.md) | 单一员工工作台、按角色导航、页面动作与联调验收 |
| [页面清单](docs/页面清单.md) | 业务入口、共用工单详情、每页的使用者和操作 |
| [工单工作台交互调研](docs/工单工作台交互调研.md) | 五款产品的实际操作、来源及对本系统的设计取舍 |
| [后端设计](docs/后端设计.md) | Koa 业务接口、动作准入、状态变化和通知 |
| [数据库设计](docs/数据库设计.md) | MongoDB 集合、索引、原子写入与并发恢复 |
| [开发计划](docs/开发计划.md) | 10 个模块、8 周里程碑和验收条件 |
| [任务清单](tasks/plan.md) | 按周与模块勾选开发、测试及验收事项 |
| [当前进度](tasks/current.md) | 完成情况和下一批任务 |
| [开发记录](tasks/history.md) | 初始化、验证结果和开发决策 |

## 反馈业务

首次打开工作台时工单列表为空，系统提供四个初始渠道。客服登记反馈和附件后，系统自动交产品评审。产品批准后由研发处理并关闭，也可写明原因直接关闭。已保存的工单可跨浏览器和账号查看。登录管理员可在「业务管理」中导入此浏览器中旧版的渠道和标签配置。

已接入的接口、MongoDB 集合、账号绑定和测试命令见[运行说明](docs/反馈服务.md)。[页面清单](docs/页面清单.md)列出各流程入口。

## 本机启动

MongoDB 使用本机 27017 端口和 customer_feedback_system 数据库。在项目根目录的两个终端中分别运行 `.\start-backend.bat` 和 `.\start-frontend.bat`。后台入口为 http://localhost:5181/admin/ ，API 为 http://localhost:16021 。首次启动将创建 admin 账号，本机初始密码在 koa-server/.env.development 的 ADMIN_PASSWORD。

## 在新的工作目录安装

使用 Node 24.15.0 和 Yarn 1。在 koa-server 与 jb-admin 分别执行 `yarn install --frozen-lockfile`。从 koa-server/.env.example 创建 koa-server/.env.development，为 JWT_SECRET 和 ADMIN_PASSWORD 分别设置随机值。启动本机 MongoDB 后可以分别运行 `yarn dev`。

Windows 启动脚本优先选用 .tools 下的项目级 Node，其他机器可以使用系统安装的兼容版本。Docker Compose 使用根目录 .env 并默认映射 8086 端口，配置字段见 .env.example。后端接口巡检使用 `yarn smoke`，前端类型检查及构建使用 `yarn build`。

## 生产自动发布

推送到 `main` 后，CI 构建并验证镜像，发布到 ECR，再将已发布镜像的固定 digest 和应用提交 SHA 写入 `BvioTech/violoop-terraform-infra` 的 `main` 分支、`argocd/manifests/customer-feedback-system-prod/kustomization.yaml`。Argo CD 的 `customer-feedback-system` 应用随后自动同步。PR 只验证，`v*` 标签只发布镜像；已被新提交取代的构建不会更新生产清单。

仓库需配置 Actions Secret `HELM_REPO_TOKEN`，授予它对 `BvioTech/violoop-terraform-infra` 的 Contents 读写权限。AWS 的区域、OIDC 角色和 ECR 仓库继续使用现有的 `AWS_REGION`、`AWS_ROLE_ARN`、`ECR_REPOSITORY` 变量。首次启用前应准备好 Vault 密钥；生产清单不保存密钥明文。
