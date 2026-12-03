---
name: fast-crud-columns
description: 配置 jb-admin 列表页 crud.ts 时使用——列定义、搜索项、增改表单、字典下拉、行按钮、工具栏按钮，以及本项目在 main.ts 里对 fast-crud 做的全局定制（basic/readonly/hidden 简写、分页参数映射）。改任何 views/**/crud.ts 之前读它。
---

# fast-crud 列配置（本项目定制版）

`jb-admin` 的列表页全部用 [fast-crud](http://fast-crud.docmirror.cn/) 驱动，
一个页面的行为几乎都写在它的 `crud.ts` 里。`main.ts` 已经做了不少全局配置，
**先看下面这些默认值，别在每个页面里重复写**。

## 1. main.ts 已经全局配好的部分

### 请求已经对接好后端

```ts
transformQuery: ({ page, form, sort }) => ({ currentPage, pageSize, ...form, orderProp, orderAsc })
transformRes:   ({ res }) => ({ currentPage, pageSize, total: res.totalNum, records: res.items })
```

所以 `pageRequest` 里**直接 `return basePage('order', query)` 就行**，
不用管分页参数改名、不用自己取 `items`。

### 已经预置的公共列

`id`（编号，可搜索）、`createdBy` / `updatedBy`（人员下拉，只读，默认列隐藏）、
`createdAt` / `updatedAt`（日期，只读，默认列隐藏）。
页面里想让它们显示，只要写：

```ts
createdAt: { column: { show: true } },
```

### 已经预置的行为

- 表格 `rowKey: '_id'`（Mongo 的 `_id`），尺寸 small，表格内分页关闭、用外层分页器
- 新增/编辑表单是**右侧抽屉**（`el-drawer`），查看是弹窗（`el-dialog`）
- 行操作默认 `edit` + `remove`，`view` 关闭；宽 140，右侧固定
- `dict-select` 类型自动染色
- `dictRequest`：`dict({ url: '/xxx' })` 会自动请求并映射成 `{ value: item._id, label: item.title || item.name }`

## 2. 本项目独有的三个列简写

`main.ts` 注册了三个 mergeColumnPlugin，**优先用简写，别手写整段 column 配置**：

| 简写 | 等价于 |
|---|---|
| `basic: true` | 列居中 + 可调宽 + 可排序，且在查看表单和搜索栏里显示 |
| `readonly: true` | 增改表单里隐藏，查看表单里显示 |
| `hidden: true` | 列表、表单、查看、搜索全隐藏 |
| `width: 80` | 等价于 `column: { width: 80 }` |
| `minWidth: 120` | 等价于 `column: { minWidth: 120 }` |

```ts
uuid: { title: '任务号', type: 'text', basic: true, readonly: true, width: 120 },
id:   { hidden: true },
```

## 3. 一个列的完整结构

```ts
columns: {
  status: {
    title: '状态',                    // 表头 / 表单 label
    type: 'dict-select',              // 决定用什么控件渲染
    width: 80,
    basic: true,
    dict: dictByType('billStatus'),   // 字典，见下节
    search: { show: true },           // 搜索栏
    column: {                         // 只影响表格列
      show: true,
      align: 'center',
      sortable: 'custom',             // 走后端排序（orderProp/orderAsc）
      order: 0,                       // 列顺序，越小越靠前
      formatter: ({ value, row }) => value ?? '-',
    },
    form: {                           // 增改表单共用
      value: 'active',                // 默认值
      rules: [{ required: true, message: '请选择状态', trigger: 'blur' }],
      component: { placeholder: '请选择' },
    },
    addForm: { show: true },          // 只影响新增
    editForm: { disabled: true },     // 只影响编辑
    viewForm: { show: true },         // 只影响查看
  },
}
```

常用 `type`：`text`、`textarea`、`number`、`dict-select`、`dict-radio`、`dict-switch`、
`date`、`datetime`、`time`、`file-uploader`、`image-uploader`。
`column`/`form`/`search` 三段是**互相独立**的，改表格宽度不会影响表单。

## 4. 字典

三种来源，按场景选：

```ts
import { dict } from '@fast-crud/fast-crud'
import { dictByType, accountDict, activityStatusDict } from '@/dict'

// ① 写死的枚举，只在本页面用
type: { title: '类型', type: 'dict-select', dict: dict({
  data: [{ value: 'delivery', label: '发货' }, { value: 'return', label: '退货' }]
})},

// ② 后端 dict 表维护的字典（管理员可在「字典管理」里改），推荐
status: { title: '状态', type: 'dict-select', dict: dictByType('billStatus') },

// ③ 关联另一张表，走接口
owner: { title: '负责人', type: 'dict-select', dict: dict({ url: '/account?pageSize=1000' }) },
```

- 复用的枚举（状态、类型）加到 `src/dict/index.ts` 里，不要在多个 crud.ts 里各写一份。
- `dictByType(type)` 读的是 `useDictStore().dicts`，登录后统一拉一次，页面里**不会**重复请求。
- `dict({ data: [...] })` 支持 `color: 'success' | 'warning' | 'info' | 'danger'` 控制标签颜色。

## 5. 按钮

```ts
actionbar: {                          // 表格上方工具栏
  buttons: {
    add: { show: true },
    export: { text: '导出', click: () => { /* ... */ } },
  }
},
rowHandle: {
  width: 180,
  buttons: {
    edit:   { show: true },
    remove: { show: true },
    view:   { show: true },
    // 自定义按钮：key 随便起
    customView: {
      text: '查看', type: 'primary', size: 'small',
      dropdown: true,                                  // 收进「更多」下拉
      click: ({ row }) => context.router.push({ name: 'OrderView', params: { id: row._id } })
    },
  }
},
```

`context` 是 `XxxList.vue` 里 `useFs({ createCrudOptions, context })` 传进来的对象，
生成器默认传了 `router`。要在 crud.ts 里用别的东西（store、页面上的 ref），加进 context 传下去。

## 6. 增删改查请求

```ts
const pageRequest = (query: UserPageQuery) => basePage('order', query)
const addRequest  = ({ form }: any)       => baseAdd('order', form)
const editRequest = ({ form }: any)       => baseEdit('order', form)      // form 里必须带 _id
const delRequest  = ({ row }: any)        => baseDel('order', row._id)
```

- 想给列表固定加条件，在 `pageRequest` 里合并：`basePage('order', { ...query, type: context.type })`
- 某个操作不允许，把按钮 `show: false` 关掉，别留一个会抛错的空实现
- 新增走别的接口（比如用户走 `/register`）就直接在 `addRequest` 里写 `request({...})`

## 7. 页面里常用的 crudExpose

```ts
const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context })

crudExpose.doRefresh()                     // 重新拉列表（onMounted 里必须调一次）
crudExpose.openAdd({})                     // 打开新增抽屉
crudExpose.openEdit({ row })               // 打开编辑
crudExpose.getSelectedRows()               // 多选选中的行
crudExpose.getSearchFormData()             // 当前搜索条件（导出时用得上）
```

## 8. 排查

| 现象 | 原因 |
|---|---|
| 列表空白但接口有数据 | `transformRes` 认的是 `items`/`totalNum`，确认后端走的是 `baseGetAll` |
| 搜索条件不生效 | 后端只对 **schema 里声明过的字段**建条件，去 model 里补声明 |
| 排序点了没反应 | 要 `column.sortable: 'custom'`，且后端字段名和列 key 一致 |
| 编辑保存报错 | `editRequest` 的 form 必须带 `_id`（后端按 body 的 `_id` 更新） |
| 删除没反应 | 后端 `DEL` 的 id 在 query 上，用 `baseDel(model, row._id)` 别自己拼 body |
| 下拉是空的 | `dict({url})` 的返回被映射成 `title || name`，后端字段不叫这两个就得自己写 `getData` |
