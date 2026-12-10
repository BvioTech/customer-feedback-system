export const feedbackPages = [
  {
    key: 'work',
    title: '我的待办',
    group: '日常工作',
    stage: '',
    hint: '查看需要我办理的反馈'
  },
  {
    key: 'workbench',
    title: '全部工单',
    group: '日常工作',
    stage: '',
    hint: '跨部门查找和跟踪所有反馈'
  },
  {
    key: 'inbox',
    title: '客服建单',
    group: '反馈处理流程',
    stage: '一级',
    hint: '录入反馈和附件，提交后自动交产品评审'
  },
  {
    key: 'reviews',
    title: '产品评审',
    group: '反馈处理流程',
    stage: '二级',
    hint: '决定交给研发或说明原因后关闭'
  },
  {
    key: 'tasks',
    title: '研发处理',
    group: '反馈处理流程',
    stage: '三级',
    hint: '按产品要求处理，记录结果并关闭'
  },
  {
    key: 'reports',
    title: '工单统计',
    group: '统计与流程',
    stage: '',
    hint: '按渠道和部门查看积压、超时和关闭情况'
  },
  {
    key: 'insights',
    title: '数据分析',
    group: '统计与流程',
    stage: '',
    hint: '用对话的方式问数据，回答带工单编号'
  },
  {
    key: 'management',
    title: '业务管理',
    group: '管理',
    stage: '',
    hint: '管理三级流程、办理时效、三端版本和渠道跟进人'
  },
  {
    key: 'settings',
    title: '办理流程',
    group: '统计与流程',
    stage: '',
    hint: '查看各环节的责任团队、办理时限和关闭条件'
  }
] as const
export type FeedbackPage = (typeof feedbackPages)[number]['key']
export function feedbackPage(key: FeedbackPage) {
  return feedbackPages.find((p) => p.key === key)!
}
