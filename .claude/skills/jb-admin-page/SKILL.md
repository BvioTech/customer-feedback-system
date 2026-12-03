---
name: jb-admin-page
description: 在 jbskeleton 的 jb-admin 后台新增或修改页面时使用——用 code_generator 生成页面骨架、注册路由和菜单、调后端接口、处理标签页与登录态。涉及 src/views、src/router、src/menu、@/plugin/request 时都读它。
---

# jb-admin 页面开发

前端在 `jb-admin/`。Vue 3 `<script setup>` + TypeScript + Vite + Element Plus，
列表页统一用 **fast-crud**（列和表单怎么配见 `fast-crud-columns`）。

## 0. 三件事先记住

1. **没有自动导入**。`vite.config.ts` 里并没有注册 `unplugin-auto-import` / `unplugin-vue-components`，
   这是有意保持的约定。`ref`、`computed`、`onMounted`、`ElMessage` 全都要显式 import。
   （Element Plus 组件本身是 `app.use(ElementPlus)` 全局注册的，可以直接用标签；
   图标来自 `@element-plus/icons-vue`，也要显式 import。）
2. **`@` 指向 `jb-admin/src`**。
3. **接口返回的就是业务数据**。`@/plugin/request` 的拦截器在 `code === 200` 时直接返回 `res.data`，
   非 200 会弹 ElMessage 并 reject。所以 `const list = await basePage('order', q)` 拿到的
   直接是 `{ items, totalNum, ... }`，没有外层包装。

## 1. 生成页面骨架

```bash
cd jb-admin
node code_generator.js name=order p=business
```

**参数不带 `--`**（写成 `--name=order` 会被静默忽略，然后报「请输入模型名称」）。
这一点和后端 `yarn add-model --name=` 正好相反。

| 参数 | 简写 | 含义 | 默认 |
|---|---|---|---|
| `name=` | `n=` | 模型名，也是接口路径（`basePage('order')`） | 必填 |
| `desc=` | `d=` | 页面标题 | 同 name |
| `filename=` | `f=` | 生成的文件夹名 | 同 name |
| `parent=` | `p=` | 上级目录（只支持一层） | 无 |
| `output=` | `o=` | 输出根目录 | `./src/views` |

生成 `src/views/<parent>/<filename>/` 三个文件：

- `OrderList.vue` — 列表页，套 `<fs-crud>`，`useFs({ createCrudOptions, context })`
- `crud.ts` — 列表的全部配置（请求 + 列定义），**日常改的都是这个文件**
- `OrderView.vue` — 详情页骨架，用 `props.id` 拉 `/order/:id`

目录已存在会直接抛错，不覆盖。文件名首字母自动大写。

## 2. 生成完必须手动补的三处

生成器**只产文件，不注册任何东西**。

### ① 路由 `src/router/routes.ts`

```ts
export const businessRoutes = [
  {
    path: '/business/orders',
    name: 'OrderList',                 // name 全局唯一，标签页和 keep-alive 靠它
    meta: { title: '订单管理', cache: true, auth: true },
    component: async () => await import('@/views/business/order/OrderList.vue')
  },
  {
    path: '/business/orders/:id',
    name: 'OrderView',                 // 要和 crud.ts 里 customView 按钮 push 的 name 一致
    props: true,                       // 详情页用 props.id 接参数，这个不能少
    meta: { title: '订单详情' },
    component: async () => await import('@/views/business/order/OrderView.vue')
  }
]

// 别忘了汇总
export const routes = [...homeRoutes, ...systemRoutes, ...exampleRoutes, ...businessRoutes]
```

路由多了就像 `router/example.ts` 那样单独开文件，再在 `routes.ts` 里 import 汇总。

- `meta.title` 会显示在标签页上；页面里 `pageStore.setTitle({ title })` 可以动态改。
- `meta.cache: true` 才会被 keep-alive 缓存。
- **`meta.auth: true` 才会被登录守卫拦**。现有示例路由都没写，等于不登录也能进——
  做真实项目时给业务路由都补上。

### ② 菜单 `src/menu/index.ts`

```ts
{
  title: '业务管理',
  icon: 'Goods',          // Element Plus 图标名，直接写字符串
  url: '/business/orders',
  module: 'business',
  child: [
    { title: '订单管理', url: '/business/orders', icon: 'List' },
  ],
},
```

菜单是静态数组，不从后端拉。`url` 必须和路由 `path` 完全对上，否则侧边栏高亮不了。
详情页这类不该出现在菜单里的，只加路由不加菜单。

### ③ `crud.ts` 里的列定义

生成的模板只有 `id/uuid/status/createdAt/updatedAt/createdBy/updatedBy` 几个公共列，
业务字段要自己加，字段名和后端 schema 一一对应。写法见 `fast-crud-columns`。

## 3. 调接口

```ts
import request, { baseAdd, baseDel, baseEdit, baseGet, basePage } from '@/plugin/request'

basePage('order', { currentPage: 1, pageSize: 20, status: 'active' })  // GET  /order
baseGet('order', id)                                                   // GET  /order/:id
baseAdd('order', form)                                                 // POST /order
baseEdit('order', { _id, ...form })                                    // PUT  /order   （_id 在 body）
baseDel('order', id)                                                   // DELETE /order?id=xxx

// 非 CRUD 的自定义接口用 request
await request({ url: '/order/stats', method: 'get', params: { month } })
```

- token 由拦截器从 cookie 取出、自动加 `Authorization: Bearer xxx`，不要自己拼。
- 401 会自动清 cookie 并跳 `/login`；403/404/500 会弹提示。所以调用处**不需要写通用错误提示**，
  只处理业务上的成功分支即可（需要静默失败时自己 `.catch(() => {})`）。
- 超时 10 秒。导出、AI 生成这类慢接口要单独传 `timeout`。

## 4. 布局 / 标签页 / 登录态

- 全局布局 `src/layout/AppLayout.vue`（顶栏 + 侧边菜单 + 多标签页），业务页面都渲染在它的 `<router-view>` 里。
- `usePageStore()`：`open()` 由路由守卫自动调，`setTitle({ title })` 改当前标签标题。
  打开过的标签会按用户持久化到 localStorage，**改了路由 `name` 之后旧标签会失效被清掉**，属正常。
- `useUserStore()`：`requestLogin(username, password)`、`requestLogout()`、`userInfo`、`token`。
  登录信息存 cookie，`main.ts` 启动时 `load()` 恢复。
- `useDictStore()`：登录后自动拉一次 `/dict` 和 `/account`，页面里用 `getDict(type)` /
  `getDictLabel(value)` / `getAccountLabel(id)`，不要每个页面各拉一遍。
- `VITE_APP_MOCK=true` 时 `admin/123456` 可以不连后端直接进系统，只用于后端没起来时调样式，
  **提交前确认是 false**。

## 5. 菜单按角色过滤

菜单项支持 `roles`，不写 = 所有登录用户可见；子项被过滤光的父项会自动隐藏：

```ts
{
  title: '系统管理', icon: 'Setting', url: '/system/users', module: 'system',
  roles: ['admin'],          // 只有 admin 能看到这一组
  child: [ /* ... */ ],
}
```

过滤在 `src/stores/layout.ts` 里做，按 `useUserStore().role`（对应后端 `Role.name`）。
按钮级权限用 `useUserStore().isAdmin` 或自己比 `role`：

```vue
<el-button v-if="userStore.isAdmin" @click="onDelete">删除</el-button>
```

**菜单只管看得见看不见，真正的拦截在后端**（见 `jb-auth-permission`）。

## 6. 自定义组件

放 `src/components/`，PascalCase，名词开头，用的时候显式 import。现成的：

| 组件 | 用途 |
|---|---|
| `JbUpload/JbUpload.vue` | 文件/图片上传，对接后端 `POST /file`（必须登录） |
| `JbExcel/JbExcel.vue` | 在线表格编辑 |
| `NotificationDrawer.vue` | 通知抽屉 |

业务逻辑不要写在组件里，放 store 或页面。

## 7. 自检清单

- [ ] `node code_generator.js name=xxx`，参数没带 `--`
- [ ] 路由已加进 `routes.ts` 的 `routes` 汇总数组，`name` 唯一
- [ ] 详情路由带了 `props: true` 和 `:id`
- [ ] 菜单 `url` 和路由 `path` 一致
- [ ] 需要登录的路由 `meta.auth = true`
- [ ] 所有 `ref`/`onMounted`/`ElMessage` 都显式 import 了
- [ ] `crud.ts` 里的 model 字符串 = 后端 `src/package/` 文件夹名
- [ ] 没有把通用错误提示重复写一遍
