import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'
import { activityStatusDict } from '@/dict'

const pageRequest = (query: UserPageQuery) => {
  return basePage('dict', query)
}

const addRequest = ({ form }: any) => {
  return baseAdd('dict', form)
}

const editRequest = ({ form }: any) => {
  return baseEdit('dict', form)
}

const delRequest = ({ row }: any) => {
  return baseDel('dict', row._id)
}

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      // 自定义crudOptions配置
      request: {
        pageRequest: (query: UserPageQuery) => {
          return pageRequest({...query, needPage: 1})
        },
        addRequest,
        editRequest,
        delRequest
      },
      rowHandle: {
        width: 180,
        buttons: {
          edit: { show: true },
          remove: { show: true },
          view: { show: true }
        }
      },
      columns: {
        id: {
          hidden: true
        },
        label: {
          title: '标签',
          type: 'text',
          basic: true,
          search: { show: true }
        },
        value: {
          title: '值',
          type: 'text',
          basic: true,
          search: { show: true }
        },
        status: {
          title: '状态',
          type: 'dict-select',
          width: 80,
          basic: true,
          dict: activityStatusDict,
          search: { show: true },
          form: {
            value: 'active',
          }
        },
        type: {
          title: '类型',
          type: 'dict-select',
          width: 80,
          basic: true,
          search: { show: true },
          dict: dict({
            data: [
              { label: '通用', value: 'common' },
              { label: '单据状态', value: 'billStatus' },
              { label: '活动状态', value: 'activityStatus' },
            ]
          })
        },
        order: {
          title: '排序',
          type: 'number',
          width: 60,
          basic: true,
          form: {
            value: 0,
            helper: '同一个分类下，数字越小越靠前'
          }
        },
        description: {
          title: '描述',
          type: 'textarea',
          basic: true,
          search: { show: true },
          form: {
            col: {
              span: 24
            }
          }
        },
        createdAt: {
          column: {
            show: true
          }
        },
        updatedAt: {
          column: {
            show: true
          }
        },
        createdBy: {
          column: {
            show: true
          }
        },
        updatedBy: {
          column: {
            show: true
          }
        },
      }
    }
  }
}
