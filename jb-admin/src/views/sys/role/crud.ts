import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'

const pageRequest = (query: UserPageQuery) => basePage('role', query)
const addRequest = ({ form }: any) => baseAdd('role', form)
const editRequest = ({ form }: any) => baseEdit('role', form)
const delRequest = ({ row }: any) => baseDel('role', row._id)

/** 接口权限动作，和后端 permissions-filter 里 mapMethod 的映射一一对应 */
const permissionDict = dict({
  data: [
    { value: 'read', label: '查询 (GET)', color: 'success' },
    { value: 'create', label: '新增 (POST)', color: 'primary' },
    { value: 'update', label: '修改 (PUT)', color: 'warning' },
    { value: 'delete', label: '删除 (DEL)', color: 'danger' }
  ]
})

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: { pageRequest, addRequest, editRequest, delRequest },
      rowHandle: {
        width: 160,
        buttons: {
          edit: { show: true },
          view: { show: true },
          // 内置角色（default=1）不允许删除，删掉会导致账号登录时找不到角色
          remove: {
            show: true,
            disabled: ({ row }: any) => row.default === 1
          }
        }
      },
      columns: {
        id: { hidden: true },
        name: {
          title: '角色名',
          type: 'text',
          basic: true,
          width: 140,
          search: { show: true },
          form: {
            rules: [
              { required: true, message: '请输入角色名', trigger: 'blur' },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: '只能用小写字母、数字、下划线，且以字母开头',
                trigger: 'blur'
              }
            ],
            helper: '账号表 role 字段存的就是这个值，建好后不要随意改名'
          },
          editForm: { disabled: true }
        },
        title: {
          title: '显示名称',
          type: 'text',
          basic: true,
          width: 140,
          form: { rules: [{ required: true, message: '请输入显示名称', trigger: 'blur' }] }
        },
        permission: {
          title: '接口权限',
          type: 'dict-select',
          minWidth: 220,
          basic: true,
          dict: permissionDict,
          form: {
            component: { multiple: true, clearable: true },
            helper: '仅对 Api 表中 auth=1 的接口生效；auth=0 匿名可访问，auth=2 登录即可访问'
          }
        },
        canLoginAdmin: {
          title: '可登录后台',
          type: 'dict-switch',
          width: 110,
          basic: true,
          dict: dict({
            data: [
              { value: true, label: '允许', color: 'success' },
              { value: false, label: '禁止', color: 'info' }
            ]
          }),
          form: { value: true }
        },
        default: {
          title: '内置',
          type: 'dict-select',
          width: 80,
          readonly: true,
          dict: dict({
            data: [
              { value: 1, label: '内置', color: 'info' },
              { value: 0, label: '自建', color: 'success' }
            ]
          })
        },
        createdAt: { column: { show: true } }
      }
    }
  }
}
