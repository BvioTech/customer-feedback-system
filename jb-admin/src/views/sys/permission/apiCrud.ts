import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseEdit, basePage } from '@/plugin/request/index'

/**
 * 接口清单（Api 表）。
 * 记录由后端启动时扫描 controller 自动登记，**不要手工新增或删除** ——
 * 手工加的记录不会对应任何路由，手工删的下次启动会重新生成、auth 也会回到默认值。
 * 这里只改 auth 等级。
 */
const pageRequest = (query: UserPageQuery) => basePage('api', query)
const editRequest = ({ form }: any) => baseEdit('api', form)

/** 和后端 permissions-filter 的判断一一对应 */
export const authDict = dict({
  data: [
    { value: 0, label: '匿名可访问', color: 'warning' },
    { value: 2, label: '登录即可', color: 'success' },
    { value: 1, label: '按人授权', color: 'danger' }
  ]
})

const methodDict = dict({
  data: [
    { value: 'GET', label: 'GET', color: 'success' },
    { value: 'POST', label: 'POST', color: 'primary' },
    { value: 'PUT', label: 'PUT', color: 'warning' },
    { value: 'DEL', label: 'DEL', color: 'danger' }
  ]
})

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: {
        pageRequest: (query: UserPageQuery) => pageRequest({ pageSize: 50, ...query }),
        editRequest
      },
      actionbar: {
        // 记录是后端自动登记的，不允许手工新增
        buttons: { add: { show: false } }
      },
      rowHandle: {
        width: 110,
        buttons: {
          edit: { show: true, text: '改权限' },
          view: { show: true },
          remove: { show: false }
        }
      },
      columns: {
        id: { hidden: true },
        model: {
          title: '模块',
          type: 'text',
          width: 110,
          basic: true,
          search: { show: true },
          form: { show: false }
        },
        name: {
          title: '模块名称',
          type: 'text',
          width: 120,
          readonly: true,
          basic: true
        },
        method: {
          title: '方法',
          type: 'dict-select',
          width: 90,
          basic: true,
          search: { show: true },
          dict: methodDict,
          form: { show: false }
        },
        path: {
          title: '路径',
          type: 'text',
          minWidth: 200,
          basic: true,
          search: { show: true },
          form: { show: false }
        },
        actionName: {
          title: '动作',
          type: 'text',
          width: 110,
          readonly: true,
          basic: true
        },
        auth: {
          title: '访问级别',
          type: 'dict-select',
          width: 120,
          basic: true,
          search: { show: true },
          dict: authDict,
          form: {
            rules: [{ required: true, message: '请选择访问级别', trigger: 'blur' }],
            helper: '「按人授权」的接口，还需要在「用户授权」标签里给具体用户开通'
          }
        },
        deprecated: {
          title: '状态',
          type: 'dict-select',
          width: 100,
          readonly: true,
          basic: true,
          dict: dict({
            data: [
              { value: false, label: '生效中', color: 'success' },
              { value: true, label: '已失效', color: 'info' }
            ]
          }),
          form: { show: false },
          column: {
            // 路由已经不存在的记录，留着只是为了保住原有的 auth 配置
            formatter: ({ value }) => (value ? '已失效' : '生效中')
          }
        }
      }
    }
  }
}
