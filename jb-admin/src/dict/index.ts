import { dict } from '@fast-crud/fast-crud'
import { useDictStore } from '@/stores/dict'
import request from '@/plugin/request'

const dictStore = useDictStore()

/**
 * 角色下拉：实时从 Role 表取。
 * value 用的是 Role.name —— Account.role 存的就是这个字符串，
 * 不要在前端写死角色列表，否则「角色管理」里新建的角色在用户表单里选不到。
 */
export const roleDict = dict({
  value: 'name',
  label: 'title',
  async getData() {
    const res: any = await request({ url: '/role', params: { pageSize: 200 }, silent: true })
    return (res?.items || []).map((item: any) => ({
      name: item.name,
      title: item.title || item.name
    }))
  }
})

/** 人员下拉：登录后由 dictStore 统一拉一次，这里只在还没拉到时兜底请求 */
export const accountDict = dict({
  value: '_id',
  label: 'name',
  async getData() {
    const data = dictStore.accounts
    if (!data.length) {
      return await dictStore.fetchAccounts()
    }
    return data
  }
})

/** 通用「启用 / 禁用」 */
export const activityStatusDict = dict({
  data: [
    { value: 'active', label: '启用', color: 'success' },
    { value: 'inactive', label: '禁用', color: 'info' }
  ]
})

/** 账号状态，对应后端 Account.status */
export const accountStatusDict = dict({
  data: [
    { value: 'pending', label: '待审核', color: 'warning' },
    { value: 'active', label: '活动', color: 'success' },
    { value: 'inactive', label: '停用', color: 'info' }
  ]
})

/**
 * 从后端 dict 表按 type 取字典。
 * 业务枚举优先用这个（管理员可在「字典管理」里维护），不要在各个 crud.ts 里各写一份。
 */
export const dictByType = (type: string) =>
  dict({
    data: dictStore.getDict(type)
  })
