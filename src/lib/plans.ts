import type { Plan, PlanFrequency, PlanLog, PlanLogStatus } from '../types'
import { dateKey, formatDotDate, pad2, parseKey } from './dates'

export const PLAN_COLORS = [
  '#F2C94C',
  '#F2994A',
  '#56CC9D',
  '#7FB3E8',
  '#B79CE0',
  '#E88A8A',
  '#8FCBB8',
  '#D6C7A8',
]

export const PLAN_WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
export const PLAN_DEFAULT_REMINDER_DAYS = [1, 3, 5]

export function addDays(key: string, delta: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + delta)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86400000)
}

export function planFrequency(plan: Plan): PlanFrequency {
  return plan.frequency === 'weekly' || plan.frequency === 'custom' ? plan.frequency : 'daily'
}

export function planMinutes(plan: Plan): number {
  return Math.max(0, Number(plan.minutes) || 0)
}

export function planWeeklyTarget(plan: Plan): number {
  return Math.min(7, Math.max(1, Number(plan.weeklyTarget) || 3))
}

export function planIntervalDays(plan: Plan): number {
  return Math.min(30, Math.max(2, Number(plan.intervalDays) || 2))
}

export function planReminderDays(plan: Plan): number[] {
  const source = Array.isArray(plan.reminderDays) ? plan.reminderDays : []
  const clean = [...new Set(source)]
    .map((value) => Math.round(Number(value)))
    .filter((value) => value >= 0 && value <= 6)
    .sort((a, b) => a - b)
  return clean.length > 0 ? clean : PLAN_DEFAULT_REMINDER_DAYS
}

export function planPages(plan: Plan): number {
  return Object.values(plan.logs).reduce((sum, value) => sum + (Number(value) || 0), 0)
}

/** 阅读计划按页还是按章记；旧计划没写单位时按页。 */
export function planReadingUnit(plan: Pick<Plan, 'kind' | 'unit'>): '页' | '章' {
  return plan.kind === 'reading' && plan.unit === '章' ? '章' : '页'
}

/** 取某天的完整计划记录；旧版只有数字打卡时，补成一条“做到”的记录。 */
export function planLogFor(plan: Plan, key: string): PlanLog | null {
  const record = plan.records?.[key]
  if (record && (record.status === 'done' || record.status === 'partial' || record.status === 'missed')) {
    return record
  }
  const value = Number(plan.logs[key] || 0)
  if (value <= 0) return null
  return {
    status: 'done',
    value,
    createdAt: 0,
    updatedAt: 0,
  }
}

export function planStatusOn(plan: Plan, key: string): PlanLogStatus | 'none' {
  return planLogFor(plan, key)?.status || 'none'
}

export function planDoneOn(plan: Plan, key: string): boolean {
  const record = plan.records?.[key]
  if (record && (record.status === 'done' || record.status === 'partial' || record.status === 'missed')) {
    return record.status === 'done'
  }
  return Number(plan.logs[key] || 0) >= Math.max(1, Number(plan.dailyTarget) || 1)
}

export function planPartialOn(plan: Plan, key: string): boolean {
  return plan.records?.[key]?.status === 'partial'
}

export function planTouchedOn(plan: Plan, key: string): boolean {
  const status = planStatusOn(plan, key)
  return status === 'done' || status === 'partial'
}

export function planDaysDone(plan: Plan): number {
  const keys = new Set([...Object.keys(plan.logs), ...Object.keys(plan.records || {})])
  return [...keys].filter((key) => planDoneOn(plan, key)).length
}

export interface PlanWindowStats {
  /** 统计窗口天数 */
  days: number
  /** 按频率和提醒日算出的应做次数 */
  expected: number
  /** 实际做到的次数（含非应做日补记） */
  done: number
  partial: number
  missed: number
  /** 有任意记录的天数 */
  recorded: number
  /** 做到 + 一部分折半，除以应做次数，最高 100 */
  rate: number
}

/** 近 N 天的长期一致性：不是只看今天，也不是拿“没记录”当失败。 */
export function planWindowStats(plan: Plan, today = dateKey(), days = 28): PlanWindowStats {
  const size = Math.max(1, Math.round(days))
  const boundary = addDays(today, -(size - 1))
  const start = plan.startDate > boundary ? plan.startDate : boundary
  const empty: PlanWindowStats = {
    days: size,
    expected: 0,
    done: 0,
    partial: 0,
    missed: 0,
    recorded: 0,
    rate: 0,
  }
  if (start > today) return empty

  let expected = 0
  let done = 0
  let partial = 0
  let missed = 0
  let recorded = 0
  let cursor = start
  while (cursor <= today) {
    if (planDueOnDate(plan, cursor)) expected += 1
    const status = planStatusOn(plan, cursor)
    if (status === 'done') done += 1
    else if (status === 'partial') partial += 1
    else if (status === 'missed') missed += 1
    if (status !== 'none') recorded += 1
    cursor = addDays(cursor, 1)
  }

  const rate =
    expected > 0
      ? Math.min(100, Math.round(((done + partial * 0.5) / expected) * 100))
      : done > 0
        ? 100
        : 0

  return { days: size, expected, done, partial, missed, recorded, rate }
}

/** 历史上最长连续做到的天数；断一天不清零累计，只中断这一段。 */
export function planLongestStreak(plan: Plan): number {
  const doneKeys = [...new Set([...Object.keys(plan.logs), ...Object.keys(plan.records || {})])]
    .filter((key) => planDoneOn(plan, key))
    .sort()
  let best = 0
  let run = 0
  let previous = ''
  for (const key of doneKeys) {
    run = previous && daysBetween(previous, key) === 1 ? run + 1 : 1
    if (run > best) best = run
    previous = key
  }
  return best
}

export function planDoneToday(plan: Plan, today = dateKey()): boolean {
  return planDoneOn(plan, today)
}

export function planComplete(plan: Plan): boolean {
  if (!plan.total) return false
  return planPages(plan) >= plan.total
}

export function planPercent(plan: Plan, today = dateKey()): number {
  if (plan.total) {
    return Math.max(0, Math.min(100, Math.round((planPages(plan) / plan.total) * 100)))
  }
  if (planFrequency(plan) === 'weekly') {
    return Math.max(
      0,
      Math.min(100, Math.round((planWeekCount(plan, today) / planWeeklyTarget(plan)) * 100)),
    )
  }
  return 0
}

export function planStreak(plan: Plan, today = dateKey()): number {
  let cursor = today
  if (!planDoneOn(plan, cursor)) cursor = addDays(cursor, -1)
  let count = 0
  while (planDoneOn(plan, cursor)) {
    count += 1
    cursor = addDays(cursor, -1)
  }
  return count
}

export function planWeek(
  plan: Plan,
  today = dateKey(),
  days = 7,
): { key: string; label: string; done: boolean; partial: boolean }[] {
  const result: { key: string; label: string; done: boolean; partial: boolean }[] = []
  const start = addDays(today, -(days - 1))
  for (let i = 0; i < days; i++) {
    const key = addDays(start, i)
    const d = parseKey(key)
    const status = planStatusOn(plan, key)
    result.push({
      key,
      label: PLAN_WEEKDAYS[d.getDay()],
      done: status === 'done',
      partial: status === 'partial',
    })
  }
  return result
}

export function planWeekCount(plan: Plan, today = dateKey()): number {
  const d = parseKey(today)
  const weekStart = addDays(today, -d.getDay())
  let count = 0
  for (let i = 0; i < 7; i++) {
    if (planDoneOn(plan, addDays(weekStart, i))) count += 1
  }
  return count
}

export function planWeeklyDoneOn(plan: Plan, key: string): boolean {
  return planFrequency(plan) === 'weekly' && planWeekCount(plan, key) >= planWeeklyTarget(plan)
}

export function planWeeklyDone(plan: Plan, today = dateKey()): boolean {
  return planWeeklyDoneOn(plan, today)
}

export function planExpectedDays(plan: Plan): number {
  if (plan.kind !== 'reading' || !plan.total) return 0
  return Math.max(1, Math.ceil(plan.total / Math.max(1, plan.dailyTarget)))
}

export function planExpectedSessions(plan: Plan): number {
  if (plan.kind !== 'reading' || !plan.total) return 0
  return Math.max(1, Math.ceil(plan.total / Math.max(1, plan.dailyTarget)))
}

export function planTargetDate(plan: Plan): string {
  if (plan.kind !== 'reading') return ''
  return formatDotDate(addDays(plan.startDate, planExpectedDays(plan) - 1))
}

export function planSubtitle(plan: Plan): string {
  if (plan.kind === 'reading') {
    const unit = planReadingUnit(plan)
    if (planFrequency(plan) === 'daily') {
      return `每天 ${plan.dailyTarget} ${unit} · 预计 ${planExpectedDays(plan)} 天读完`
    }
    return `每次 ${plan.dailyTarget} ${unit} · 预计 ${planExpectedSessions(plan)} 次读完`
  }

  const preset = plan.preset || 'other'
  if (preset === 'early') {
    const base = `${plan.sleepTime || '23:00'} 前睡 · ${plan.wakeTime || '07:00'} 前起`
    if (planFrequency(plan) === 'weekly') return `每周 ${planWeeklyTarget(plan)} 次 · ${base}`
    if (planFrequency(plan) === 'custom') return `每 ${planIntervalDays(plan)} 天一次 · ${base}`
    return `每天 ${base}`
  }
  if (preset === 'fitness' || preset === 'discipline') {
    const reps = Math.max(0, Number(plan.reps) || 0)
    if (!reps && plan.unit === '次' && planMinutes(plan) > 0) {
      return `每天做到 ${planMinutes(plan)} 分钟`
    }
    const base = `${plan.dailyTarget} 组${reps > 0 ? ` · 每组 ${reps} 个` : ''}`
    if (planFrequency(plan) === 'weekly') return `每周 ${planWeeklyTarget(plan)} 次 · 每次 ${base}`
    if (planFrequency(plan) === 'custom') return `每 ${planIntervalDays(plan)} 天一次 · 每次 ${base}`
    return `每天 ${base}`
  }
  if (preset === 'diet') {
    const base = `${plan.dailyTarget} 餐${plan.fullness ? ` · 每餐 ${plan.fullness}` : ''}`
    if (planFrequency(plan) === 'weekly') return `每周 ${planWeeklyTarget(plan)} 次 · 每次 ${base}`
    if (planFrequency(plan) === 'custom') return `每 ${planIntervalDays(plan)} 天一次 · 每次 ${base}`
    return `每天 ${base}`
  }

  const unit = plan.unit || '次'
  const target = Math.max(1, Number(plan.dailyTarget) || 1)
  const base = [
    `${target} ${unit}`,
    ...(plan.slots?.length ? [plan.slots.join(' / ')] : []),
    ...(plan.slots?.length ? [] : [plan.tagDomain, plan.tagDetail]),
    ...(plan.slots?.length ? [] : [plan.tagGoal ? `目标：${plan.tagGoal}` : undefined]),
  ]
    .filter(Boolean)
    .join(' · ')
  if (planFrequency(plan) === 'weekly') return `每周 ${planWeeklyTarget(plan)} 次 · 每次 ${base}`
  if (planFrequency(plan) === 'custom') return `每 ${planIntervalDays(plan)} 天一次 · 每次 ${base}`
  return `每天 ${base}`
}

export function planReminderDaysLabel(plan: Plan): string {
  return planReminderDays(plan).map((day) => PLAN_WEEKDAYS[day]).join('、')
}

export function planReminderLabel(plan: Plan): string {
  if (!plan.reminderEnabled) return '提醒关着'
  const freq = planFrequency(plan)
  if (freq === 'weekly') return `每周${planReminderDaysLabel(plan)} ${plan.reminderTime}`
  if (freq === 'custom') return `每 ${planIntervalDays(plan)} 天 ${plan.reminderTime}`
  return `每天 ${plan.reminderTime}`
}

export function planDueOnDate(plan: Plan, key: string): boolean {
  const freq = planFrequency(plan)
  if (freq === 'daily') return true
  if (freq === 'weekly') return planReminderDays(plan).includes(parseKey(key).getDay())
  const offset = daysBetween(plan.startDate, key)
  return offset >= 0 && offset % planIntervalDays(plan) === 0
}
