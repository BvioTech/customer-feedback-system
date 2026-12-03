

import { createApp } from 'vue'
import { createPinia } from 'pinia'

const pinia = createPinia()

import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import 'dayjs/locale/zh-cn'
// calender
import VCalendar from 'v-calendar'
import 'v-calendar/style.css'

import App from './App.vue'
import router from './router'

import './assets/styles/main.css'
import './assets/styles/base.less'
import './assets/styles/feedback-controls.css'

// 引入fast-crud
import {
  FastCrud,
  type FsSetupOptions,
  dict,
  useTypes,
  type ColumnCompositionProps
} from '@fast-crud/fast-crud'
import { useColumns, type MergeColumnPlugin } from '@fast-crud/fast-crud'

import '@fast-crud/fast-crud/dist/style.css'
import _ from 'lodash'
// element
import ui from '@fast-crud/ui-element'

import { usePageStore } from './stores/page'
import { useUserStore } from './stores/user'

import { routes } from './router/routes'

import request from './plugin/request/index'

const app = createApp(App)
app.use(pinia)

const fastCrudOption: FsSetupOptions = {
  // @ts-expect-error fast-crud 的类型定义与实际配置对不上
  commonOptions() {
    return {
      request: {
        transformQuery: ({ page, form, sort }) => {
          const order = sort == null ? {} : { orderProp: sort.prop, orderAsc: sort.asc }
          //改造成你的后端所能接受的参数结构
          return { currentPage: page!.currentPage, pageSize: page!.pageSize, ...form, ...order }
        },
        transformRes: ({ res }) => {
          if (Array.isArray(res)) {
            return {
              records: res,
              total: res.length
            }
          }
          return {
            currentPage: res.currentPage || 1,
            pageSize: res.pageSize || 20,
            total: res.totalNum || 0,
            records: res.items || []
          }
        }
      },
      columns: {
        id: {
          title: '编号',
          type: 'text',
          search: { show: true },
          column: {
            align: 'center',
            order: 0
          },
          form: {
            show: false
          }
        },
        createdBy: {
          title: '创建人',
          type: 'dict-select',
          search: { show: false },
          column: {
            align: 'center',
            width: 90,
            sortable: 'custom',
            order: 2,
            show: false
          },
          dict: dict({
            url: '/account?currentPage=1&pageSize=1000',
          }),
          readonly: true,
        },
        updatedBy: {
          title: '更新人',
          type: 'dict-select',
          column: {
            align: 'center',
            width: 90,
            sortable: 'custom',
            order: 2,
            show: false
          },
          dict: dict({
            url: '/account?currentPage=1&pageSize=1000',
          }),
          readonly: true,
        },
        createdAt: {
          title: '创建时间',
          type: 'date',
          search: { show: false },
          column: {
            align: 'center',
            width: 100,
            sortable: 'custom',
            order: 2,
            show: false
          },
          readonly: true
        },
        updatedAt: {
          title: '更新时间',
          type: 'date',
          search: { show: false },
          column: {
            align: 'center',
            width: 100,
            sortable: 'custom',
            order: 2,
            show: false
          },
          readonly: true
        }
      },
      form: {
        wrapper: {
          is: 'el-drawer',
          direction: 'rtl',
          'append-to-body': true
        },
        labelWidth: 'auto',
        col: { span: 24 },
        size: 'default',
        labelPosition: 'top'
      },
      viewForm: {
        wrapper: {
          is: 'el-dialog'
        },
        col: { span: 12 }
      },
      table: {
        rowKey: '_id',
        pagination: false,
        size: 'small',
        stripe: false,
      },
      pagination: {
        size: 'small'
      },
      rowHandle: {
        width: 140,
        align: 'center',
        fixed: 'right',
        buttons: {
          edit: { show: true },
          remove: { show: true },
          view: { show: false }
        },
        dropdown: {
          more: {
            text: '更多',
            icon: null,
            size: 'small'
          }
        }
      },
      settings: {
        viewFormUseCellComponent: false
      }
    }
  }
}

app
  .use(router)
  .use(ElementPlus, { size: 'small', locale: zhCn })
  .use(ui)
  .use(FastCrud, {
    ...fastCrudOption,
    async dictRequest(dict: any) {
      return await request({ url: dict.url }).then((res: any) => {
        return res.items.map((item: any) => {
          return { value: item._id, label: item.title || item.name }
        })
      })
    }
  })
  .use(VCalendar, {
    componentPrefix: 'vc' // Use <vc-calendar /> instead of <v-calendar />
  })
  .mount('#app')

// fast-crud 自动染色
const { getType } = useTypes()
const selectType = getType('dict-select')
selectType.column.component.color = 'auto'
// fast-crud 合并列配置
const { registerMergeColumnPlugin } = useColumns()
// 基础配置
registerMergeColumnPlugin({
  name: 'basic-plugin',
  order: 1,
  handle: (columnProps: ColumnCompositionProps = {}, crudOptions: any = {}) => {
    if (columnProps.basic) {
      _.merge(columnProps, {
        column: { align: 'center', resizable: true, sortable: 'custom' },
        viewForm: { show: true },
        search: { show: true }
      })
    }
    if (columnProps.width) {
      columnProps.column = {
        ...columnProps.column,
        width: columnProps.width
      }
    }
    if (columnProps.minWidth) {
      columnProps.column = {
        ...columnProps.column,
        minWidth: columnProps.minWidth
      }
    }
    return columnProps
  }
})
// 只读
registerMergeColumnPlugin({
  name: 'readonly-plugin',
  order: 1,
  handle: (columnProps: ColumnCompositionProps = {}, crudOptions: any = {}) => {
    if (columnProps.readonly) {
      _.merge(columnProps, {
        form: { show: false },
        viewForm: { show: true }
      })
    }
    return columnProps
  }
})
// 完全隐藏
registerMergeColumnPlugin({
  name: 'hidden-plugin',
  order: 1,
  handle: (columnProps: ColumnCompositionProps = {}, crudOptions: any = {}) => {
    if (columnProps.hidden) {
      _.merge(columnProps, {
        column: { show: false },
        form: { show: false },
        viewForm: { show: false },
        search: { show: false }
      })
    }
    return columnProps
  }
})

const pageStore = usePageStore()
pageStore.init(routes)
pageStore.openedLoad()
const userStore = useUserStore()
userStore.load()
