import type { Plan, PlanLog, PlanLogStatus } from '../types'
import { planLogFor } from './plans'

export const PLAN_LOG_STATUS_LABELS: Record<PlanLogStatus, string> = {
  done: '做到了',
  partial: '做了一部分',
  missed: '今天没做到',
}

export interface PlanLogItem {
  /** 一个计划在同一天只有一条记录 */
  id: string
  plan: Plan
  date: string
  log: PlanLog
}

/** 把新旧两种计划打卡统一成可展示、可搜索的每日记录，按日期倒序。 */
export function collectPlanLogs(plans: Plan[]): PlanLogItem[] {
  const items: PlanLogItem[] = []
  for (const plan of plans) {
    const keys = new Set([...Object.keys(plan.logs), ...Object.keys(plan.records || {})])
    for (const date of keys) {
      const log = planLogFor(plan, date)
      if (!log) continue
      items.push({ id: `${plan.id}:${date}`, plan, date, log })
    }
  }
  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date)
    return (b.log.updatedAt || b.log.createdAt) - (a.log.updatedAt || a.log.createdAt)
  })
}

export function planLogsBetween(plans: Plan[], from: string, to: string): PlanLogItem[] {
  return collectPlanLogs(plans).filter((item) => item.date >= from && item.date <= to)
}

export function planLogStatusLabel(status: PlanLogStatus | 'none'): string {
  if (status === 'done') return PLAN_LOG_STATUS_LABELS.done
  if (status === 'partial') return PLAN_LOG_STATUS_LABELS.partial
  if (status === 'missed') return PLAN_LOG_STATUS_LABELS.missed
  return '今天还没记录'
}

export function planLogValueLabel(item: PlanLogItem): string {
  const unit = item.plan.kind === 'reading' ? (item.plan.unit === '章' ? '章' : '页') : item.plan.unit || '次'
  if (item.log.status === 'missed') return '0 ' + unit
  if (item.log.value > 0) return `${item.log.value} ${unit}`
  return ''
}
