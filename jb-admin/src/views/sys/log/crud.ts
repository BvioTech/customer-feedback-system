import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'
import { dictByType } from '@/dict'

const pageRequest = (query: UserPageQuery) => {
  return basePage('log', query)
}

const addRequest = ({ form }: any) => {
  return baseAdd('log', form)
}

const editRequest = ({ form }: any) => {
  return baseEdit('log', form)
}

const delRequest = ({ row }: any) => {
  return baseDel('log', row._id)
}

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: {
        pageRequest: (query: UserPageQuery) => {
          return pageRequest({...query, type: context.type})
        },
        addRequest,
        editRequest,
        delRequest
      },
      actionbar: {
        buttons: {
          add: { show: false }
        }
      },
      rowHandle: {
        show: false
      },
      columns: {
        id: {
          hidden: true
        },
        ip: {
          title: 'IP地址',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 130
          }
        },
        method: {
          title: '请求方法',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 100
          }
        },
        url: {
          title: '请求路径',
          type: 'text',
          basic: true,
          search: { show: true },
        },
        user_id: {
          title: '用户',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 120
          }
        },
        role: {
          title: '角色',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 100
          }
        },
        locale: {
          title: '语言',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 100
          }
        },
        timezone: {
          title: '时区',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 100
          }
        },
        appVersion: {
          title: '应用版本',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 120
          }
        },
        status: {
          title: '状态码',
          type: 'number',
          basic: true,
          search: { show: true },
          column: {
            width: 100
          }
        },
        msg: {
          title: '响应消息',
          type: 'text',
          basic: true,
          search: { show: true },
          column: {
            width: 200
          } 
        },
        time: {
          title: '响应时间(ms)',
          type: 'number',
          basic: true,
          search: { show: true },
          column: {
            width: 120
          }
        },
        length: {
          title: '响应大小',
          type: 'number',
          basic: true,
          search: { show: true },
          column: {
            width: 100,
            formatter: ({ value }) => {
              if(value < 1024) {
                return `${value}B`
              } else if(value < 1024 * 1024) {
                return `${(value/1024).toFixed(2)}KB`
              } else {
                return `${(value/1024/1024).toFixed(2)}MB`
              }
            }
          }
        },
        cache: {
          title: '缓存',
          type: 'dict-radio',
          basic: true,
          search: { show: true },
          dict: dict({
            data: [
              { value: true, label: '是' },
              { value: false, label: '否' }
            ]
          }),
          column: {
            width: 80
          }
        },
        body: {
          title: '请求体',
          type: 'text',
          basic: true,
          form: {
            show: false
          },
          column: {
            show: false
          }
        },
        query: {
          title: '请求参数',
          type: 'text',
          form: {
            show: false
          },
          column: {
            show: false
          }
        },
        response: {
          title: '响应内容',
          type: 'text',
          form: {
            show: false
          },
          column: {
            show: false
          }
        },
        createdAt: {
          title: '创建时间',
          type: 'datetime',
          column: {
            width: 180
          }
        }
      }
    }
  }
}
