import { feedbackPages, feedbackPage } from '@/views/feedback/pages'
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
  { path: '/feedback/triage', redirect: '/feedback/reviews' },
  { path: '/feedback/releases', redirect: '/feedback/tasks' },
  { path: '/feedback/deliveries', redirect: '/feedback/tasks' },
  { path: '/feedback/channels', redirect: { path: '/feedback/management', query: { tab: 'channels' } } },
  { path: '/feedback/management', name: 'Feedback_management', meta: {key: 'Feedback_management', title: '业务管理', auth: true}, component: () => import('@/views/feedback/BusinessManagement.vue') },
  { path: '/feedback/insights', name: 'Feedback_insights', meta: {title: '数据分析', auth: true, section: 'insights'}, component: () => import('@/views/feedback/AgentInsights.vue') },
  ...feedbackPages.filter(p => p.key !== 'workbench' && p.key !== 'management' && p.key !== 'insights').map(p => ({
    path: '/feedback/' + p.key, name: 'Feedback_' + p.key,
    meta: {title: p.title, auth: true, section: p.key},
    component: () => import('@/views/feedback/FeedbackWorkbench.vue')
  })),
  {
    path: '/feedback/tickets/new', name: 'FeedbackTicketCreate',
    meta: {title: '新建工单', auth: true},
    component: () => import('@/views/feedback/TicketCreate.vue')
  },
  {
    path: '/feedback/tickets/:id', name: 'FeedbackTicket',
    meta: {title: '反馈详情', auth: true},
    component: () => import('@/views/feedback/FeedbackWorkbench.vue')
  },
  {
    path: '/feedback/workbench',
    name: 'FeedbackWorkbench',
    meta: { title: feedbackPage('workbench').title, auth: true },
    component: () => import('@/views/feedback/FeedbackWorkbench.vue')
  },
  ...systemRoutes,
]
