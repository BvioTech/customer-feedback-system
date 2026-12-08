import type { Stage } from './prototype.ts'

export type TimedStage = Exclude<Stage, '已结案'> | '待补充'
export const stageHours: Record<TimedStage, number> = {
  一线初筛: 4, 待接单: 1, 业务分流: 4, 专项核实: 8, 待评估: 8, 研发修改: 48,
  测试复验: 16, 待发布: 8, 待确认发布结果: 8, 结果回传: 8, 渠道回访: 24, 待补充: 1
}
export const branches = ['提交产品评估', '登记处理办法', '请二级专项协查', '转业务处置', '交付已验证修复'] as const
export const handoffStages = ['一线初筛', '业务分流'] as const
export type HandoffStage = typeof handoffStages[number]
export interface WorkflowPolicy {
  version: number
  updatedAt: string
  updatedBy: string
  hours: Record<TimedStage, number>
  warningMinutes: number
  disabledBranches: string[]
  handoffs: Record<HandoffStage, { team: string; grade: string; expectedOutcome: string }>
}
export function defaultWorkflow(): WorkflowPolicy {
  return {
    version: 1, updatedAt: '', updatedBy: '', hours: { ...stageHours }, warningMinutes: 120,
    disabledBranches: [],
    handoffs: {
      一线初筛: { team: '业务运营组', grade: '不限', expectedOutcome: '核实业务场景并给出处理结论' },
      业务分流: { team: '技术支持组', grade: '不限', expectedOutcome: '核实专项证据并给出复现结论' }
    }
  }
}
export function deadlineFor(policy: WorkflowPolicy, stage: TimedStage, start = Date.now()) {
  return start + policy.hours[stage] * 3600000
}
