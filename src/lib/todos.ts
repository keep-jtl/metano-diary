import type { Todo } from '../types'
import { dateKey, formatCn, parseKey, weekdayCn } from './dates'

export interface TodoGroups {
  today: Todo[]
  upcoming: Todo[]
  anytime: Todo[]
  done: Todo[]
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/

/** 读取旧数据或导入备份时，把缺字段、空标题的待办整理成可编辑的安全值。 */
export function normalizeTodo(todo: Todo): Todo {
  const title = String(todo.title || '').trim().slice(0, 60)
  return {
    ...todo,
    title,
    note: todo.note ? String(todo.note).trim().slice(0, 200) : undefined,
    dueDate: DATE_RE.test(String(todo.dueDate || '')) ? todo.dueDate : undefined,
    dueTime: TIME_RE.test(String(todo.dueTime || '')) ? todo.dueTime : undefined,
    reminder: Boolean(todo.reminder && todo.dueDate),
    done: Boolean(todo.done),
    completedAt: todo.completedAt || undefined,
    createdAt: Number(todo.createdAt) || Date.now(),
    updatedAt: Number(todo.updatedAt) || Date.now(),
  }
}

/** 未完成的排前面；有日期的按日期时间升序，没日期的放最后。 */
export function todoSort(a: Todo, b: Todo): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  if (a.done && b.done) return (b.completedAt || b.updatedAt) - (a.completedAt || a.updatedAt)
  const ad = a.dueDate || '9999-12-31'
  const bd = b.dueDate || '9999-12-31'
  if (ad !== bd) return ad.localeCompare(bd)
  const at = a.dueTime || '23:59'
  const bt = b.dueTime || '23:59'
  return at.localeCompare(bt) || a.createdAt - b.createdAt
}

export function todoDateTime(todo: Todo): Date | null {
  if (!todo.dueDate) return null
  const [year, month, day] = todo.dueDate.split('-').map(Number)
  let hour = 9
  let minute = 0
  if (todo.dueTime) {
    const [h, m] = todo.dueTime.split(':').map(Number)
    hour = h
    minute = m
  }
  return new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0)
}

export function todoIsOverdue(todo: Todo, today: string): boolean {
  return Boolean(!todo.done && todo.dueDate && todo.dueDate < today)
}

export function todoDueLabel(todo: Todo, today: string): string {
  if (todo.done) return '已完成'
  if (!todo.dueDate) return '随时'
  const due = todo.dueDate
  const time = todo.dueTime || ''
  if (due < today) {
    const diff = Math.round((parseKey(today).getTime() - parseKey(due).getTime()) / 86400000)
    return `已逾期 ${diff} 天${time ? ` · ${time}` : ''}`
  }
  if (due === today) return `今天${time ? ` ${time}` : ''}`
  const tomorrow = new Date(parseKey(today))
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (due === dateKey(tomorrow)) return `明天${time ? ` ${time}` : ''}`
  const after = new Date(parseKey(today))
  after.setDate(after.getDate() + 2)
  if (due === dateKey(after)) return `后天${time ? ` ${time}` : ''}`
  const diffDays = Math.round((parseKey(due).getTime() - parseKey(today).getTime()) / 86400000)
  if (diffDays > 2 && diffDays < 7) return `${weekdayCn(due)}${time ? ` ${time}` : ''}`
  return `${formatCn(due)}${time ? ` ${time}` : ''}`
}

export function todoReminderLabel(todo: Todo): string {
  if (!todo.dueDate || !todo.reminder) return '不提醒'
  return todo.dueTime ? `当天 ${todo.dueTime}` : '当天 09:00'
}

/** 今天包括已逾期；接下来是明天以后；没定日子单独一组。 */
export function groupTodos(todos: Todo[], today: string): TodoGroups {
  const open = todos.filter((todo) => !todo.done).sort(todoSort)
  return {
    today: open.filter((todo) => Boolean(todo.dueDate && todo.dueDate <= today)),
    upcoming: open.filter((todo) => Boolean(todo.dueDate && todo.dueDate > today)),
    anytime: open.filter((todo) => !todo.dueDate),
    done: todos.filter((todo) => todo.done).sort(todoSort).slice(0, 30),
  }
}

export function todoDateWithOffset(today: string, days: number): string {
  const date = parseKey(today)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}
