import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import request, { baseAdd, baseDel, basePage } from '@/plugin/request/index'
import { accountDict } from '@/dict'

/**
 * 用户授权（Right 表）：给具体用户开通某个接口。
 * 只对「访问级别 = 按人授权」的接口有意义；匿名 / 登录即可的接口不需要在这里配。
 */
const pageRequest = (query: UserPageQuery) => basePage('right', query)
const addRequest = ({ form }: any) => baseAdd('right', form)
const delRequest = ({ row }: any) => baseDel('right', row._id)

/** 接口下拉：展示成 [方法] 路径 · 动作 */
const apiDict = dict({
  value: '_id',
  label: 'label',
  async getData() {
    const res: any = await request({ url: '/api', params: { pageSize: 500 }, silent: true })
    return (res?.items || [])
      .filter((item: any) => !item.deprecated)
      .map((item: any) => ({
        _id: item._id,
        label: `[${item.method}] ${item.path}${item.actionName ? ` · ${item.actionName}` : ''}`
      }))
  }
})

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: { pageRequest, addRequest, delRequest },
      actionbar: { buttons: { add: { show: true, text: '新增授权' } } },
      rowHandle: {
        width: 100,
        buttons: {
          // 授权只有「有」和「没有」，改不如删了重加
          edit: { show: false },
          view: { show: true },
          remove: { show: true }
        }
      },
      columns: {
        id: { hidden: true },
        user: {
          title: '用户',
          type: 'dict-select',
          minWidth: 140,
          basic: true,
          dict: accountDict,
          column: {
            // 后端对 user 开了 autopopulate，列表里拿到的是完整对象
            formatter: ({ row }: any) => row.user?.name || row.user?.username || '-'
          },
          form: { rules: [{ required: true, message: '请选择用户', trigger: 'blur' }] }
        },
        api: {
          title: '接口',
          type: 'dict-select',
          minWidth: 260,
          basic: true,
          dict: apiDict,
          column: {
            formatter: ({ row }: any) =>
              (row.api ? `[${row.api.method}] ${row.api.path}` : '-')
          },
          form: {
            rules: [{ required: true, message: '请选择接口', trigger: 'blur' }],
            helper: '只有「访问级别 = 按人授权」的接口才需要在这里开通'
          }
        },
        grantedBy: {
          title: '授权人',
          type: 'text',
          width: 110,
          readonly: true,
          column: {
            formatter: ({ row }: any) => row.grantedBy?.name || row.grantedBy?.username || '-'
          }
        },
        createdAt: {
          title: '授权时间',
          type: 'date',
          width: 110,
          readonly: true,
          column: { show: true }
        }
      }
    }
  }
}
