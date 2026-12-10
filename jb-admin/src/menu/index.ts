import { feedbackPages } from '@/views/feedback/pages'
import { markRaw, type Component } from 'vue'
import { List, Tickets, MessageBox, Connection, Stamp, SetUp, Promotion, Finished, DataAnalysis, Setting } from '@element-plus/icons-vue'
export const feedbackIcons = { workbench: List, work: Tickets, inbox: MessageBox, triage: Connection, reviews: Stamp, tasks: SetUp, releases: Promotion, deliveries: Finished, reports: DataAnalysis, insights: DataAnalysis, management: Setting, settings: Setting }
export const menu: Array<MenuItem> = [
  {
    title: '首页',
    url: '/index',
    icon: 'House',
  },
  {
    title: '反馈工作台',
    url: '/feedback/workbench',
    icon: 'Document',
    module: 'feedback',
    child: feedbackPages.map(p => ({ title: p.title, url: '/feedback/' + p.key, icon: markRaw(feedbackIcons[p.key]) })),
  },
  {
    title: '系统管理',
    icon: 'Setting',
    url: '/system/users',
    module: 'system',
    // 只有 admin 能看到这一组（后端 /account 也只允许管理员访问）
    roles: ['admin'],
    child: [
      {
        title: '用户管理',
        url: '/system/users',
        icon: 'User',
      },
      {
        title: '角色管理',
        url: '/system/roles',
        icon: 'UserFilled',
      },
      {
        title: '权限管理',
        url: '/system/permissions',
        icon: 'Key',
      },
      {
        title: '字典管理',
        url: '/system/dictionary',
        icon: 'Notebook',
      },
      {
        title: '系统日志',
        url: '/system/logs',
        icon: 'Document',
      },
    ],
  },
];

export interface MenuItem {
  title: string;
  url?: string;
  icon?: string | Component;
  child?: MenuItem[];
  disabled?: boolean;
  module?: string;
  /**
   * 允许看到该菜单项的角色名（对应 Role.name）。
   * 不写 = 所有登录用户可见。父项被过滤掉时，其子项一并隐藏；
   * 子项全被过滤掉的父项也会自动隐藏。
   */
  roles?: string[];
}
