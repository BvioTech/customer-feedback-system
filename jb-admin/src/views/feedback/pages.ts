export const feedbackPages = [
  {
    key: 'work',
    title: '我的待办',
    group: '日常工作',
    stage: '',
    hint: '查看需要我办理或接单的反馈'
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
    title: '登记与初筛',
    group: '反馈处理流程',
    stage: '一级',
    hint: '录入各渠道来件，决定直接处理或交业务核实'
  },
  {
    key: 'triage',
    title: '核实与分流',
    group: '反馈处理流程',
    stage: '二级',
    hint: '比对案例、核实原因，交专项协查或送评'
  },
  {
    key: 'reviews',
    title: '评估是否交研发',
    group: '反馈处理流程',
    stage: '二级',
    hint: '根据证据决定交研发、退回补证或由业务处理'
  },
  {
    key: 'tasks',
    title: '修复与测试',
    group: '反馈处理流程',
    stage: '三级',
    hint: '按批准的验收标准修改、复验或返修'
  },
  {
    key: 'releases',
    title: '登记发布',
    group: '反馈处理流程',
    stage: '三级',
    hint: '记录版本、生效范围和发布时间'
  },
  {
    key: 'deliveries',
    title: '发布结果确认',
    group: '反馈处理流程',
    stage: '三级',
    hint: '确认发布后的实际效果，已解决即可关闭，有问题直接退回研发'
  },
  {
    key: 'reports',
    title: '工单统计',
    group: '统计与流程',
    stage: '',
    hint: '按渠道和部门查看积压、超时和关闭情况'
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
