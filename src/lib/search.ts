import type { Entry, MoodId, Plan, Todo } from '../types'
import { MOOD_BY_ID } from './moods'
import { collectPlanLogs, type PlanLogItem } from './planLogs'

const SYNONYMS: Record<string, string[]> = {
  难过: ['伤心', '低落', 'emo', '委屈', '不高兴', '郁闷'],
  开心: ['高兴', '快乐', '愉快', '幸福', '爽'],
  焦虑: ['紧张', '压力', '担心', '慌', '内耗'],
  累: ['疲惫', '疲劳', '困', '没力气'],
  生气: ['愤怒', '火大', '烦', '气死'],
  朋友: ['同学', '室友', '伙伴'],
  吃饭: ['午饭', '晚饭', '早饭', '食堂', '外卖'],
  学习: ['上课', '复习', '作业', '考试'],
  工作: ['项目', '任务', '加班', '实习'],
  睡觉: ['睡眠', '失眠', '熬夜', '困'],
  看书: ['读书', '阅读', '翻书'],
  锻炼: ['运动', '健身', '跑步', '训练'],
  自律: ['坚持', '习惯', '克制', '规律'],
  早睡: ['睡眠', '睡觉', '作息', '早起'],
  饮食: ['吃饭', '三餐', '健康饮食', '控制饮食'],
  视频: ['短视频', '刷视频', '抖音'],
}

export function expandTerms(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const terms = new Set<string>([q])
  for (const [key, values] of Object.entries(SYNONYMS)) {
    if (q.includes(key)) {
      terms.add(key)
      values.forEach((v) => terms.add(v))
    }
  }
  return [...terms].sort((a, b) => b.length - a.length)
}

export type SearchMedia = 'all' | 'audio' | 'place' | 'photo' | 'text'

export interface SearchFilters {
  mood?: MoodId | 'all'
  l1?: string | 'all'
  /** 专属词 / 事件关键词，参与事件优先级 */
  keyword?: string
  dateFrom?: string
  dateTo?: string
  /** 内容形态：语音 / 定位 / 图片 / 纯文字 */
  media?: SearchMedia
}

export function entryMediaKind(entry: Entry): Exclude<SearchMedia, 'all'> {
  if (entry.audio) return 'audio'
  if (entry.place) return 'place'
  if (entry.photos?.length) return 'photo'
  return 'text'
}

function mediaRank(media: Exclude<SearchMedia, 'all'>): number {
  // 内容形态只排最后一位：语音 > 定位 > 图片 > 纯文字
  if (media === 'audio') return 4
  if (media === 'place') return 3
  if (media === 'photo') return 2
  return 1
}

/** 一条结果的排序权重：心情 → 事件/专属词 → 时间 → 内容形态 */
export interface SearchRank {
  mood: number
  event: number
  date: number
  media: number
  tie: number
}

export function compareSearchRank(a: SearchRank, b: SearchRank): number {
  if (b.mood !== a.mood) return b.mood - a.mood
  if (b.event !== a.event) return b.event - a.event
  if (b.date !== a.date) return b.date - a.date
  if (b.media !== a.media) return b.media - a.media
  return b.tie - a.tie
}

export function entryRank(
  entry: Entry,
  query: string,
  filters: SearchFilters = {},
): SearchRank | null {
  const terms = expandTerms(query)
  const moodFilter = filters.mood || 'all'
  const l1Filter = filters.l1 || 'all'
  const keyword = (filters.keyword || '').trim().toLowerCase()
  const mediaFilter = filters.media || 'all'
  const dateFrom = filters.dateFrom || ''
  const dateTo = filters.dateTo || ''

  if (moodFilter !== 'all' && entry.mood !== moodFilter) return null
  if (l1Filter !== 'all' && entry.category.l1 !== l1Filter) return null
  if (dateFrom && entry.date < dateFrom) return null
  if (dateTo && entry.date > dateTo) return null
  const media = entryMediaKind(entry)
  if (mediaFilter !== 'all' && media !== mediaFilter) return null

  const moodLabel = MOOD_BY_ID[entry.mood]?.label || ''
  const bodyHay = [entry.text, entry.note || '', entry.progress || ''].join(' ').toLowerCase()
  const tagHay = [entry.category.l1, entry.category.l2 || ''].join(' ').toLowerCase()
  const keywordMatch = Boolean(keyword && bodyHay.includes(keyword))
  if (keyword && !keywordMatch) return null

  let eventScore = 0
  for (const term of terms) {
    if (tagHay.includes(term)) eventScore += term.length * 4
    if (bodyHay.includes(term)) eventScore += term.length
  }
  if (keywordMatch) eventScore += 40

  const moodByQuery =
    Boolean(moodLabel) && terms.some((term) => term.length > 0 && moodLabel.includes(term))
  if (terms.length > 0 && eventScore === 0 && !moodByQuery) return null

  // 心情永远是第一优先级：指定心情 > 搜索命中心情 > 有心情记录 > 没有心情。
  const moodScore = moodFilter !== 'all' ? 4 : moodByQuery ? 3 : entry.mood ? 2 : 1

  return {
    mood: moodScore,
    event: eventScore,
    date: Number(entry.date.replace(/-/g, '')) || 0,
    media: mediaRank(media),
    tie: entry.createdAt,
  }
}

export function searchEntries(
  entries: Entry[],
  query: string,
  filters: SearchFilters = {},
): Entry[] {
  const scored = entries
    .map((entry) => ({ entry, rank: entryRank(entry, query, filters) }))
    .filter((row): row is { entry: Entry; rank: SearchRank } => row.rank !== null)

  scored.sort((a, b) => compareSearchRank(a.rank, b.rank))
  return scored.map((row) => row.entry)
}

/** 计划每日记录也像日记一样参与搜索；优先级同样是心情 → 事件 → 时间 → 内容形态。 */
export function planLogRank(
  item: PlanLogItem,
  query: string,
  filters: SearchFilters = {},
): SearchRank | null {
  const terms = expandTerms(query)
  const moodFilter = filters.mood || 'all'
  const keyword = (filters.keyword || '').trim().toLowerCase()
  const media = filters.media || 'all'
  const dateFrom = filters.dateFrom || ''
  const dateTo = filters.dateTo || ''
  if (media !== 'all' && media !== 'text') return null
  if (moodFilter !== 'all' && item.log.mood !== moodFilter) return null
  if (dateFrom && item.date < dateFrom) return null
  if (dateTo && item.date > dateTo) return null

  const moodLabel = item.log.mood ? MOOD_BY_ID[item.log.mood]?.label || '' : ''
  const tagHay = [
    item.plan.tag || '',
    item.plan.tagDomain || '',
    item.plan.tagDetail || '',
    item.plan.tagGoal || '',
  ]
    .join(' ')
    .toLowerCase()
  const bodyHay = [item.plan.title, item.log.note || ''].join(' ').toLowerCase()
  const keywordMatch = Boolean(keyword && `${tagHay} ${bodyHay}`.includes(keyword))
  if (keyword && !keywordMatch) return null

  let eventScore = 0
  for (const term of terms) {
    if (tagHay.includes(term)) eventScore += term.length * 4
    if (bodyHay.includes(term)) eventScore += term.length
  }
  if (keywordMatch) eventScore += 40

  const moodByQuery =
    Boolean(moodLabel) && terms.some((term) => term.length > 0 && moodLabel.includes(term))
  if (terms.length > 0 && eventScore === 0 && !moodByQuery) return null

  // 与日记共用同一套心情优先级：指定心情 > 搜索命中心情 > 有心情记录 > 没有心情。
  const moodScore = moodFilter !== 'all' ? 4 : moodByQuery ? 3 : item.log.mood ? 2 : 1

  return {
    mood: moodScore,
    event: eventScore,
    date: Number(item.date.replace(/-/g, '')) || 0,
    media: 1,
    tie: item.log.updatedAt || item.log.createdAt,
  }
}

export function searchPlanLogs(
  plans: Plan[],
  query: string,
  filters: SearchFilters = {},
): PlanLogItem[] {
  const scored = collectPlanLogs(plans)
    .map((item) => ({ item, rank: planLogRank(item, query, filters) }))
    .filter((row): row is { item: PlanLogItem; rank: SearchRank } => row.rank !== null)

  scored.sort((a, b) => compareSearchRank(a.rank, b.rank))
  return scored.map((row) => row.item)
}

/** 回顾页和搜索结果共用同一套排序器；没有搜索词时心情同分，时间自然排在最前。 */
export function sortEntriesBySearchPriority(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => {
    const rankA = entryRank(a, '', {})
    const rankB = entryRank(b, '', {})
    if (!rankA || !rankB) return 0
    return compareSearchRank(rankA, rankB)
  })
}

/** 计划记录与日记、复盘共用同一套“心情 → 事件 → 时间 → 内容形态”排序。 */
export function sortPlanLogsBySearchPriority(items: PlanLogItem[]): PlanLogItem[] {
  return [...items].sort((a, b) => {
    const rankA = planLogRank(a, '', {})
    const rankB = planLogRank(b, '', {})
    if (!rankA || !rankB) return 0
    return compareSearchRank(rankA, rankB)
  })
}

export function snippet(text: string, terms: string[], around = 34): string {  if (!text) return ''
  if (terms.length === 0) {
    return text.length > around * 2 ? text.slice(0, around * 2) + '…' : text
  }
  const lower = text.toLowerCase()
  let pos = -1
  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (pos === -1 || idx < pos)) pos = idx
  }
  if (pos === -1) {
    return text.length > around * 2 ? text.slice(0, around * 2) + '…' : text
  }
  const start = Math.max(0, pos - around)
  const end = Math.min(text.length, pos + around)
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}

/** 待办搜索：只按关键词（标题 + 备注）匹配，可选按截止日期区间过滤 */
export function todoRank(
  todo: Todo,
  query: string,
  filters: { dateFrom?: string; dateTo?: string; media?: SearchMedia } = {},
): SearchRank | null {
  const terms = expandTerms(query)
  const dateFrom = filters.dateFrom || ''
  const dateTo = filters.dateTo || ''
  const media = filters.media || 'all'
  if (media !== 'all' && media !== 'text') return null
  if (dateFrom && (!todo.dueDate || todo.dueDate < dateFrom)) return null
  if (dateTo && (!todo.dueDate || todo.dueDate > dateTo)) return null

  const hay = [todo.title, todo.note || ''].join(' ').toLowerCase()
  let eventScore = 0
  for (const term of terms) {
    if (hay.includes(term)) eventScore += term.length
  }
  if (terms.length > 0 && eventScore === 0) return null

  return {
    mood: 2,
    event: eventScore,
    date: todo.dueDate ? Number(todo.dueDate.replace(/-/g, '')) || 0 : 0,
    media: 1,
    tie: todo.done ? 0 : 1,
  }
}

export function searchTodos(
  todos: Todo[],
  query: string,
  filters: { dateFrom?: string; dateTo?: string; media?: SearchMedia } = {},
): Todo[] {
  const terms = expandTerms(query)
  const dateFrom = filters.dateFrom || ''
  const dateTo = filters.dateTo || ''
  const media = filters.media || 'all'
  if (media !== 'all' && media !== 'text') return []
  const scored: { todo: Todo; score: number }[] = []

  for (const todo of todos) {
    if (dateFrom) {
      if (!todo.dueDate || todo.dueDate < dateFrom) continue
    }
    if (dateTo) {
      if (!todo.dueDate || todo.dueDate > dateTo) continue
    }

    if (terms.length === 0) {
      scored.push({ todo, score: 0 })
      continue
    }

    const hay = [todo.title, todo.note || ''].join(' ').toLowerCase()
    let score = 0
    for (const term of terms) {
      if (hay.includes(term)) score += term.length
    }
    if (score > 0) scored.push({ todo, score })
  }

  scored.sort((a, b) => {
    if (a.todo.done !== b.todo.done) return a.todo.done ? 1 : -1
    if (b.score !== a.score) return b.score - a.score
    return (a.todo.dueDate || '9999-12-31').localeCompare(b.todo.dueDate || '9999-12-31')
  })

  return scored.map((s) => s.todo)
}
