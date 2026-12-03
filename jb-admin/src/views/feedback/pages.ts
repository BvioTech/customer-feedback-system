export const feedbackPages = [
  { key: 'workbench', title: '工单总览' },
  { key: 'work', title: '我的待办' },
  { key: 'inbox', title: '一级收件箱' },
  { key: 'triage', title: '二级分析分流' },
  { key: 'reviews', title: '准入评估' },
  { key: 'tasks', title: '三级研发与测试' },
  { key: 'releases', title: '发布中心' },
  { key: 'deliveries', title: '验收与回访' },
  { key: 'reports', title: '运营看板' },
  { key: 'settings', title: '渠道与组织配置' }
] as const
export type FeedbackPage = (typeof feedbackPages)[number]['key']
