// 首页
export const homeRoutes = [
  {
    path: '/index',
    name: 'IndexView',
    meta: {
      title: '首页',
      cache: true
    },
    component: async () => await import('@/views/index/IndexView.vue')
  }
]

// 系统管理模块
export const systemRoutes = [
  {
    path: '/system/users',
    name: 'SystemUsers',
    meta: {
      title: '用户管理',
      cache: true
    },
    component: async () => await import('@/views/sys/user/UserList.vue')
  },
  {
    path: '/system/roles',
    name: 'SystemRoles',
    meta: {
      title: '角色管理',
      cache: true
    },
    component: async () => await import('@/views/sys/role/RoleList.vue')
  },
  {
    path: '/system/permissions',
    name: 'SystemPermissions',
    meta: {
      title: '权限管理',
      cache: true
    },
    component: async () => await import('@/views/sys/permission/PermissionList.vue')
  },
  // 「系统设置」还没有页面，也没有对应的后端模型。
  // 要补的话按 .claude/skills/jb-admin-page 的流程加。
  {
    path: '/system/dictionary',
    name: 'SystemDictionary',
    meta: {
      title: '字典管理',
      cache: true
    },
    component: async () => await import('@/views/sys/dict/DictList.vue')
  },
  {
    path: '/system/logs',
    name: 'SystemLogs',
    meta: {
      title: '系统日志',
      cache: true
    },
    component: async () => await import('@/views/sys/log/LogList.vue')
  }
]

// 汇总所有路由
export const routes = [
  ...homeRoutes,
  {
    path: '/feedback/workbench',
    name: 'FeedbackWorkbench',
    meta: { title: '反馈工作台', auth: true },
    component: () => import('@/views/feedback/FeedbackWorkbench.vue')
  },
  ...systemRoutes,
]
