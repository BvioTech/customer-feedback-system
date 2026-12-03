import axios, { type AxiosRequestConfig } from 'axios'
import util from '../../libs/util'
import router from '../../router'
// import { useUserStore } from "../../stores/user";
import { ElMessage } from 'element-plus'

export interface Resp {
  code: number
  message: string
  data: unknown
  [key: string]: unknown
}

export interface PageResp<T> extends Resp {
  items: T[]
  totalNum: number
  currentPage: number
  pageSize: number
  isMore: number
}

/** 传 silent: true 时，请求失败不弹 ElMessage（用于后台静默拉取的可选数据） */
export interface RequestConfig extends AxiosRequestConfig {
  silent?: boolean
}

export interface PageQuery<R = Record<string, 1 | -1>> {
  currentPage?: number
  pageSize?: number
  sort?: R
  populate?: string | string[]
  [key: string]: unknown
}

export interface Model {
  _id?: string
  __v: string
  createdAt: Date
  updatedAt: Date
}

// 记录和显示错误
function errorLog(error: Error, silent = false) {
  // 打印到控制台
  if (process.env.NODE_ENV === 'development') {
    util.log.danger('>>>>>> Request Error >>>>>>')
    console.log(error)
  }
  if (error.message && !silent) {
    ElMessage.error({ message: error.message, showClose: true })
  }
}

function errorCreate(message: string, silent = false): void {
  const err = new Error(message)
  errorLog(err, silent)
  throw err
}

// axios.defaults.withCredentials = true

const service = axios.create({
  baseURL: import.meta.env.VITE_APP_BASE_API,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8'
  }
})

service.interceptors.request.use(
  (config) => {
    const token = util.cookies.get('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

service.interceptors.response.use(
  (response) => {
    const res = response.data
    const { code } = res
    const silent = !!(response.config as RequestConfig).silent
    switch (code) {
      case 200:
        return res.data
      case 401:
        util.cookies.remove('token')
        router.replace({
          path: '/login',
          query: {
            redirect: router.currentRoute.value.fullPath
          }
        })
        errorCreate('未登录或登录已过期，请重新登录')
        break
      case 403:
        errorCreate('您没有该操作权限', silent)
        break
      case 404:
        errorCreate('请求的资源不存在', silent)
        break
      case 500:
        errorCreate('请求错误', silent)
        break
      default:
        errorCreate(res.message || 'Error', silent)
    }
  },
  (error) => {
    if (error && error.response) {
      switch (error.response.status) {
        case 400:
          error.message = '请求错误'
          break
        case 401:
          util.cookies.remove('token')
          router.replace({
            path: '/login',
            query: {
              redirect: router.currentRoute.value.fullPath
            }
          })
          errorCreate('未登录或登录已过期，请重新登录')
          break
        case 403:
          error.message = '拒绝访问'
          break
        case 404:
          error.message = `请求地址出错: ${error.response.config.url}`
          break
        case 408:
          error.message = '请求超时'
          break
        case 500:
          error.message = '服务器内部错误'
          break
        case 501:
          error.message = '服务未实现'
          break
        case 502:
          error.message = '网关错误'
          break
        case 503:
          error.message = '服务不可用'
          break
        case 504:
          error.message = '网关超时'
          break
        case 505:
          error.message = 'HTTP版本不受支持'
          break
        default:
          break
      }
    }
    errorLog(error, !!(error.config as RequestConfig | undefined)?.silent)
    return Promise.reject(error)
  }
)

async function request(config: RequestConfig | string) {
  try {
    const res = await service.request(config as AxiosRequestConfig)
    return res as unknown as Resp;
  } catch (error: any) {
    return Promise.reject(error)
  }
}

export async function baseAdd(model: string, data: unknown) {
  return request({
    url: `/${model}`,
    method: 'post',
    data
  })
}

export async function baseEdit(model: string, data: unknown) {
  return request({
    url: `/${model}`,
    method: 'put',
    data
  })
}

export async function baseDel(model: string, id: string) {
  return request({
    url: `/${model}`,
    method: 'delete',
    params: { id }
  })
}

export async function baseGet(model: string, _id: string) {
  return request({
    url: `/${model}/${_id}`,
    method: 'get'
  })
}

export async function basePage(model: string, params: PageQuery) {
  return request({
    url: `/${model}`,
    method: 'get',
    params
  })
}

export default request
