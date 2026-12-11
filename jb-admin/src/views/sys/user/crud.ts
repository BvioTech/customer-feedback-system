import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'
import request from '@/plugin/request/index'
import { defaultStaff } from '../../../../../shared/feedback/staff.ts'
import { accountStatusDict, roleDict } from '@/dict'
import { ElMessageBox, ElMessage } from 'element-plus'

const pageRequest = (query: UserPageQuery) => {
  return basePage('account', query)
}

const staffDict = dict({
  data: defaultStaff().map(person => ({ value: person.id, label: person.name + ' · ' + person.team }))
})
// 名册以后端为准，取到后刷新下拉选项。
function refreshStaffDict() {
  request({ url: '/feedback/staff', silent: true })
    .then((rows: any) => {
      if (!Array.isArray(rows)) return
      ;(staffDict as any).data = rows.map((person: any) => ({
        value: person.id,
        label: person.name + ' · ' + person.team
      }))
    })
    .catch(() => {})
}

const addRequest = async ({ form }: any) => {
  const res: any = await request({
    url: '/register',
    method: 'post',
    data: form
  })
  // 没填密码时后端会随机生成一个，这里必须显示出来，否则谁都不知道初始密码是什么
  if (res?.password) {
    ElMessageBox.alert(`初始密码：${res.password}`, '账号创建成功', {
      confirmButtonText: '我记下了',
      type: 'success'
    })
  }
  return res
}

const editRequest = ({ form }: any) => {
  return baseEdit('account', form)
}

const delRequest = ({ row }: any) => {
  throw new Error('delRequest not implemented')
}

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  refreshStaffDict()
  const { getFormRef, getFormData } = crudExpose
  const validatePass1 = async (rule: any, value: string) => {
    if (value === '') {
      throw new Error('请输入密码')
    }
    if (getFormData().confirmPassword !== '') {
      const formRef = getFormRef().getFormRef()
      const validateFields = formRef.validateFields || formRef.validateField
      validateFields(['confirmPassword'])
    }
  }
  const validatePass2 = async (rule: any, value: string) => {
    if (value !== getFormData().password) {
      throw new Error('两次输入密码不一致!')
    }
  }
  return {
    crudOptions: {
      // 自定义crudOptions配置
      request: {
        pageRequest: (query: UserPageQuery) => {
          return pageRequest({ ...query })
        },
        addRequest,
        editRequest,
        delRequest
      },
      rowHandle: {
        buttons: {
          edit: { show: true, dropdown: true },
          remove: { show: false },
          view: { show: true },
          resetPWD: {
            dropdown: true,
            type: 'primary',
            text: '重置密码',
            size: 'small',
            click: ({ row }) => {
              ElMessageBox.confirm('确定要重置密码吗?', '提示', {
                type: 'warning'
              })
                .then(() => {
                  request({
                    url: '/resetPwd',
                    method: 'post',
                    data: { _id: row._id }
                  }).then(() => {
                    ElMessage.success('重置成功')
                  })
                })
                .catch(() => {})
            }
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
            resizable: true,
            width: 80,
            sortable: 'custom'
          }
        },
        uuid: {
          title: '账号代码',
          type: 'text',
          search: { show: true },
          readonly: true,
          width: 120,
          basic: true
        },
        feedbackStaffId: {
          title: '工单经办人员',
          type: 'dict-select',
          // 名册在工单工作台的「业务管理 → 团队与名册」里维护，这里先渲染种子值，
          // 再用接口返回的实时名册覆盖，避免新增成员后下拉里看不到。
          dict: staffDict,
          form: { component: { clearable: true } }
        },
        username: {
          title: '账号',
          type: 'text',
          width: 120,
          readonly: true,
          basic: true,
          search: { show: true },
          addForm: {
            disabled: false,
            show: true,
            rules: [{ required: true, message: '请选择角色', trigger: 'blur' }]
          },
          column: {
            formatter: ({ row }) => {
              return row.username
            }
          },
        },
        name: {
          title: '姓名',
          type: 'text',
          basic: true,
          addForm: {
            rules: [{ required: true, message: '请输入姓名', trigger: 'blur' }]
          }
        },
        phone: {
          title: '手机号',
          type: 'text',
          width: 130,
          basic: true,
          search: { show: true },
          form: {
            rules: [
              { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' }
            ],
            helper: '不填账号时，手机号会被用作登录账号'
          }
        },
        role: {
          title: '角色',
          type: 'dict-select',
          width: 120,
          basic: true,
          dict: roleDict,
          addForm: {
            rules: [{ required: true, message: '请选择角色', trigger: 'blur' }]
          },
          form: {
            value: 'user'
          }
        },
        password: {
          title: '密码',
          type: 'text',
          readonly: true,
          hidden: true,
          basic: true,
          addForm: {
            disabled: false,
            show: true,
          },
          form: {
            helper: '留空则自动生成一个随机密码，创建后会弹出来',
          }
        },
        confirmPassword: {
          title: '确认密码',
          type: 'text',
          readonly: true,
          hidden: true,
          basic: true,
          addForm: {
            disabled: false,
            show: true,
            rules: [
              { validator: validatePass2, trigger: 'blur' }
            ]
          }
        },
        // canRegister: {
        //   title: '激活状态',
        //   type: 'dict-select',
        //   width: 120,
        //   basic: true,
        //   readonly: true,
        //   dict: dict({
        //     data: [
        //       { value: false, label: '已激活', color: 'success' },
        //       { value: true, label: '未激活', color: 'info' }
        //     ]
        //   }),
        // },
        loginSource: {
          title: '登录来源',
          type: 'dict-select',
          basic: true,
          readonly: true,
          width: 120,
          dict: dict({
            data: [
              { value: 'web', label: '网页端' },
              { value: 'miniapp', label: '小程序' },
            ]
          })
        },
        loginIp: {
          title: '登录IP',
          type: 'text',
          basic: true,
          readonly: true,
          width: 120
        },
        loginDate: {
          title: '登录时间',
          type: 'datetime',
          readonly: true,
          basic: true
        },
        status: {
          title: '状态',
          type: 'dict-select',
          width: 80,
          basic: true,
          dict: accountStatusDict,
          form: {
            value: 'active'
          }
        },
        createdAt: {
          title: '注册时间',
          type: 'datetime',
          width: 140,
          readonly: true,
          basic: true,
          column: {
            show: true,
          }
        },
        updatedBy: {
          column: {
            show: true
          }
        },
        updatedAt: {
          type: 'datetime',
          width: 140,
          column: {
            show: true
          }
        }
      }
    }
  }
}
