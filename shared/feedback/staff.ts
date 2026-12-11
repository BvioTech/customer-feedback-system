import { currentTier, eventTime, type Ticket } from "./prototype.ts";

export interface StaffMember {
  id: string;
  name: string;
  team: string;
  job: string;
  grade: string;
}

// Seed roster. The live roster lives in workspace state (`staff`), so teams and
// members are configured inside the workbench instead of being hardcoded here.
export const staff: StaffMember[] = [
  { id: "staff-001", name: "林悦", team: "渠道组", job: "客服专员", grade: "高级" },
  { id: "staff-002", name: "陈禾", team: "渠道组", job: "客服专员", grade: "中级" },
  { id: "staff-003", name: "张宁", team: "结算运营组", job: "运营专员", grade: "高级" },
  { id: "staff-004", name: "许安", team: "结算运营组", job: "运营专员", grade: "中级" },
  { id: "staff-005", name: "周扬", team: "业务运营组", job: "运营专员", grade: "高级" },
  { id: "staff-006", name: "宋岚", team: "业务运营组", job: "运营专员", grade: "中级" },
  { id: "staff-007", name: "李辰", team: "技术支持组", job: "支持工程师", grade: "高级" },
  { id: "staff-008", name: "赵青", team: "技术支持组", job: "支持工程师", grade: "中级" },
  { id: "staff-009", name: "何佳", team: "产品评估组", job: "产品负责人", grade: "高级" },
  { id: "staff-010", name: "吴桐", team: "研发组", job: "开发工程师", grade: "高级" },
  { id: "staff-011", name: "罗敏", team: "测试组", job: "测试工程师", grade: "高级" },
  { id: "staff-012", name: "孙昕", team: "发布组", job: "发布负责人", grade: "高级" },
  { id: "staff-013", name: "Charlie", team: "产品评估组", job: "产品经理", grade: "高级" },
];

export function defaultStaff(): StaffMember[] {
  return staff.map((person) => ({ ...person }));
}

export function members(team: string, job?: string, grade?: string, roster: StaffMember[] = staff) {
  return roster.filter(
    (s) =>
      s.team === team &&
      (!job || s.job === job) &&
      (!grade || grade === "不限" || s.grade === grade),
  );
}
// Preserve the original analysis teams and include the configured business intake team.
export function canGroupFeedback(name: string | undefined, intakeTeam: string, roster: StaffMember[] = staff) {
  return roster.some(s => s.name === name && ['业务运营组', '技术支持组', intakeTeam].includes(s.team))
}
export function assignable(ticket: Ticket, roster: StaffMember[] = staff) {
  const target = ticket.target;
  return target
    ? members(target.team, target.job, target.grade, roster)
    : members(ticket.team, undefined, undefined, roster);
}
export function assign(ticket: Ticket, member: string, operator: string, roster: StaffMember[] = staff) {
  if (
    ticket.awaitingInfo ||
    ticket.stage === "已结案" ||
    !assignable(ticket, roster).some((s) => s.name === member)
  )
    return false;
  const previous = ticket.target
    ? ticket.target.member || "部门队列"
    : ticket.owner;
  if (ticket.target) ticket.target.member = member;
  else ticket.owner = member;
  ticket.logs.push({
    at: eventTime(),
    tier: currentTier(ticket),
    action: "人员指派",
    actor: operator,
    detail:
      previous +
      " → " +
      member +
      " · " +
      (ticket.target?.team || ticket.team) +
      (ticket.target ? " ｜ 待本人接单，原经办人继续跟进" : ""),
  });
  return true;
}

export function operators(ticket: Ticket, label?: string, roster: StaffMember[] = staff) {
  if (ticket.awaitingInfo) {
    const name =
      label === "登记补充结果" ? ticket.awaitingInfo.collector : ticket.owner;
    return roster.filter((s) => s.name === name);
  }
  if (ticket.target)
    return assignable(ticket, roster).filter(
      (s) => !ticket.target?.member || s.name === ticket.target.member,
    );
  if (ticket.team === "渠道组" && ticket.owner === ticket.contactOwner)
    return roster.filter((s) => s.name === ticket.contactOwner);
  const pool = members(ticket.team, undefined, undefined, roster);
  return ticket.owner === ticket.team + "值班"
    ? pool
    : pool.filter((s) => s.name === ticket.owner);
}
